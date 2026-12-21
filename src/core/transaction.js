'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { AsyncLocalStorage } = require('node:async_hooks');

const directory = path.resolve(process.env.CMV_DATA_DIR || path.join(__dirname, '../../data'));
const snapshot = path.join(directory, 'state.json');
const context = new AsyncLocalStorage();
const key = 'cmv:db';
// Nunca combinar a URL de um provedor com a credencial de outro.
const dedicated = process.env.VERCEL_ENV==='production' || process.env.STUDIO_REDIS_URL || process.env.STUDIO_REDIS_TOKEN;
const legacy = process.env.KV_REST_API_URL || process.env.KV_REST_API_TOKEN;
const url = dedicated ? process.env.STUDIO_REDIS_URL : legacy ? process.env.KV_REST_API_URL : process.env.UPSTASH_REDIS_REST_URL;
const token = dedicated ? process.env.STUDIO_REDIS_TOKEN : legacy ? process.env.KV_REST_API_TOKEN : process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new (require('@upstash/redis').Redis)({ url, token, automaticDeserialization: false }) : null;

function error(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function readJson(file, missing) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); }
  catch (err) { if (err.code === 'ENOENT') return missing; throw err; }
}
function atomicWrite(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.' + crypto.randomUUID() + '.tmp';
  let fd;
  try {
    fd = fs.openSync(temp, 'wx', 0o600);
    fs.writeFileSync(fd, JSON.stringify(value));
    fs.fsyncSync(fd);
    fs.closeSync(fd); fd = undefined;
    fs.renameSync(temp, file);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}
function validateState(db) {
  const defaults={ingredientes:'array',fichas:'array',fornecedores:'array',movimentos_estoque:'array',whatsapp_log:'array',custos_fixos:'meses',contagens:'contagens',caixa:'lancamentos',operacao:'object',settings:'object'};
  for(const [name,kind] of Object.entries(defaults)){
    if(!Object.hasOwn(db,name))continue;
    const v=db[name];
    const ok=kind==='array'?Array.isArray(v):kind==='object'?v&&typeof v==='object'&&!Array.isArray(v):v&&Array.isArray(v[kind]);
    if(!ok)throw error('Coleção inválida: '+name+'.',503);
  }
  return db;
}
async function load() {
  if (redis) {
    const raw = await redis.get(key);
    const db = raw == null ? {} : JSON.parse(raw);
    if (!db || typeof db !== 'object' || Array.isArray(db)) throw error('Estado inválido no KV.', 503);
    return { db:validateState(db), raw };
  }
  if (process.env.VERCEL || dedicated || url || token) throw error('Armazenamento durável não configurado.', 503);
  const db = readJson(snapshot, null);
  if (db !== null) {
    if (!db || typeof db !== 'object' || !Number.isSafeInteger(db._revision)) throw error('Snapshot inválido.', 503);
    return { db:validateState(db) };
  }
  const legacy = {};
  for (const name of ['ingredientes','fichas','custos_fixos','fornecedores','movimentos_estoque','contagens','caixa','whatsapp_log','settings']) {
    const value = readJson(path.join(directory, name + '.json'), undefined);
    if (value !== undefined) legacy[name] = value;
  }
  return { db: validateState(legacy) };
}
function current() {
  const value = context.getStore();
  if (!value) throw new Error('Operação fora da unidade de trabalho.');
  return value;
}
function get(name, fallback) {
  return structuredClone(current().db[name] ?? fallback);
}
function set(name, value) {
  const tx = current();
  tx.db[name] = structuredClone(value);
  tx.dirty = true;
}
function lockLocal(callback) {
  fs.mkdirSync(directory, { recursive: true });
  // O lock cobre apenas a comparação e o rename, sem chamadas de rede.
  const lock = path.join(directory, '.writer.lock');
  let fd;
  try { fd = fs.openSync(lock, 'wx'); }
  catch (err) { if (err.code === 'EEXIST') throw error('Escrita concorrente ou interrompida. Confira o estado antes de tentar novamente.', 409); throw err; }
  try {
    fs.writeFileSync(fd, String(process.pid));
    return callback();
  } finally { fs.closeSync(fd); fs.unlinkSync(lock); }
}
async function commit(tx) {
  if (!tx.dirty) return;
  const revision = (tx.original._revision || 0) + 1;
  tx.db._revision = revision;
  if (redis) {
    const script = "local v=redis.call('GET',KEYS[1]); if (v or '')~=ARGV[1] then return 0 end; redis.call('SET',KEYS[1],ARGV[2]); return 1";
    const result = await redis.eval(script, [key], [tx.raw ?? '', JSON.stringify(tx.db)]);
    if (Number(result) !== 1) throw error('Dados alterados em outra sessão. Atualize e tente novamente.', 409);
  } else {
    lockLocal(() => {
      const previous = readJson(snapshot, null);
      if ((previous?._revision || 0) !== (tx.original._revision || 0)) throw error('Dados alterados em outra sessão. Atualize e tente novamente.', 409);
      atomicWrite(snapshot, tx.db);
    });
  }
}
async function run(callback) {
  const source = await load();
  const tx = { ...source, original: structuredClone(source.db), dirty: false };
  return context.run(tx, async () => {
    const result = await callback();
    await commit(tx);
    return result;
  });
}
async function middleware(req, res, next) {
  try {
    const source = await load();
    const tx = { ...source, original: structuredClone(source.db), dirty: false };
    context.run(tx, () => {
      const json = res.json.bind(res);
      let finishing = false;
      res.json = body => {
        if (finishing) return res;
        finishing = true;
        (async () => {
          try {
            if (res.statusCode < 400) {
              if(tx.dirty&&tx.actor){
                const audit=get('auditoria_comandos',[]);
                audit.push({id:crypto.randomUUID(),at:new Date().toISOString(),ator:tx.actor.id,role:tx.actor.role,metodo:req.method,rota:req.path,revisao:(tx.original._revision||0)+1});
                set('auditoria_comandos',audit);
              }
              if (tx.receipt && tx.dirty) {
                const receipts = get('_receipts', {});
                receipts[tx.receipt.id] = { fingerprint: tx.receipt.fingerprint, body, status: res.statusCode };
                set('_receipts', receipts);
              }
              await commit(tx);
              if (tx.dirty) {
                try { await dailyBackup(tx.db); } catch { console.error('Backup diário indisponível.'); }
              }
            }
            json(body);
          } catch (e) {
            console.error('Gravação não confirmada.');
            res.removeHeader('Set-Cookie');
            res.status(e.status || 503);
            json({ erro: e.status ? e.message : 'Não foi possível confirmar a gravação. Tente novamente com a mesma operação.' });
          }
        })();
        return res;
      };
      next();
    });
  } catch (e) {
    console.error('Falha de leitura do armazenamento.');
    res.status(e.status || 503).json({ erro: 'Armazenamento indisponível ou inválido. Nenhuma operação foi registrada.' });
  }
}
function idempotency(req, res, next) {
  if (['GET','HEAD','OPTIONS'].includes(req.method) || req.path.startsWith('/auth/')) return next();
  const requestKey = req.get('Idempotency-Key');
  if (!requestKey) return next(); // compatibilidade com entradas antigas; folhas/turnos também têm chaves de domínio
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(requestKey)) return res.status(400).json({ erro: 'Chave de operação inválida.' });
  const id = (req.actor?.id || 'externo') + ':' + requestKey;
  const fingerprint = crypto.createHash('sha256').update(req.method + req.originalUrl + JSON.stringify(req.body ?? null)).digest('hex');
  const receipt = get('_receipts', {})[id];
  if (receipt) {
    if(receipt.invalidated)return res.status(409).json({erro:'Operação anterior à restauração. Confira o estado antes de reenviar.'});
    if (receipt.fingerprint !== fingerprint) return res.status(409).json({ erro: 'Chave reutilizada com outro conteúdo.' });
    return res.status(receipt.status).json(receipt.body);
  }
  current().receipt = { id, fingerprint };
  next();
}
function backupData(db = current().db) {
  const copy = structuredClone(db);
  delete copy.settings; delete copy._receipts;
  const defaults={ingredientes:[],fichas:[],fornecedores:[],movimentos_estoque:[],whatsapp_log:[],auditoria_comandos:[],custos_fixos:{meses:[]},contagens:{contagens:[]},caixa:{lancamentos:[]},operacao:{}};
  return {...defaults,...copy};
}
async function backup(name, db = current().db, once = false) {
  const value = backupData(db);
  const payload = { app: 'cmv-studio', versao: 2, exportado_em: new Date().toISOString(), checksum:crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex'), dados: value };
  if (redis) {
    const target = key + ':bak:' + name;
    await redis.set(target, JSON.stringify(payload), once ? { nx: true } : {});
    return target;
  }
  const target = path.join(directory, 'backups', 'backup-' + name + '.json');
  if (!once || !fs.existsSync(target)) atomicWrite(target, payload);
  return target;
}
async function dailyBackup(db) {
  const date = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  return backup(date, db, true);
}
async function listKVBackups() {
  return redis ? (await redis.keys(key + ':bak:*')).sort().reverse() : [];
}
function infoLocal() {
  const dir = path.join(directory, 'backups');
  return { modo: redis ? 'kv' : 'local', backups: fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().reverse().map(f => ({arquivo:f, tamanho:fs.statSync(path.join(dir,f)).size, data:fs.statSync(path.join(dir,f)).mtime.toISOString()})) : [] };
}

module.exports = { directory, redis, get, set, current, run, middleware, idempotency, backup, dailyBackup, listKVBackups, infoLocal, error };

