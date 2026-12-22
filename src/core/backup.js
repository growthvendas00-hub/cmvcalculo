'use strict';

// ═══════════════════════════════════════════════════════════════
// BACKUP / SEGURANÇA DOS DADOS
// ───────────────────────────────────────────────────────────────
// "Não podemos perder o banco de dados de forma nenhuma."
// Este módulo dá a rede de segurança que falta:
//   • exportar()  → pacote JSON com TUDO (menos credenciais) p/ baixar
//   • restaurar() → repõe o banco a partir de um pacote (valida antes,
//                   e guarda o estado atual antes de sobrescrever)
//   • info()      → estado da persistência + backups existentes
//
// Backups automáticos diários e escrita atômica ficam no storage.js.
// Aqui cuidamos do export/import manual (cópia fora do servidor).
// ═══════════════════════════════════════════════════════════════

const storage = require('./storage');

const VERSAO = 2;
const { createHash } = require('node:crypto');
function checksum(data) { return createHash('sha256').update(JSON.stringify(data)).digest('hex'); }

function exportar() {
  const dados = storage.exportarBanco();
  return {
    checksum: checksum(dados),
    app: 'cmv-studio',
    versao: VERSAO,
    exportado_em: new Date().toISOString(),
    modo: storage.KV_ATIVO ? 'kv' : 'local',
    dados, // settings NÃO entra (sem senha no arquivo)
  };
}

// Forma esperada de cada coleção — barra a importação de lixo que apagaria tudo.
const FORMA = {
  ingredientes: 'array', fichas: 'array', fornecedores: 'array',
  movimentos_estoque: 'array', whatsapp_log: 'array',
  auditoria_comandos: 'array', operacao: 'object', custos_fixos: 'meses', contagens: 'contagens', caixa: 'lancamentos',
};
function tipoOk(nome, val) {
  switch (FORMA[nome]) {
    case 'object': return val && typeof val === 'object' && !Array.isArray(val);
    case 'array': return Array.isArray(val);
    case 'meses': return val && typeof val === 'object' && Array.isArray(val.meses);
    case 'contagens': return val && typeof val === 'object' && Array.isArray(val.contagens);
    case 'lancamentos': return val && typeof val === 'object' && Array.isArray(val.lancamentos);
    default: return false;
  }
}

function validar(pacote) {
  if (!pacote || typeof pacote !== 'object') return { ok: false, erro: 'Arquivo de backup inválido.' };
  // aceita o pacote completo ({versao, dados}) ou o bloco "dados" cru
  const dados = (pacote.dados && typeof pacote.dados === 'object')
    ? pacote.dados
    : (pacote.ingredientes !== undefined ? pacote : null);
  if (!dados) return { ok: false, erro: 'Backup sem o bloco "dados".' };
  const presentes = Object.keys(FORMA).filter(n => dados[n] !== undefined);
  if (pacote.checksum && pacote.checksum !== checksum(dados)) return { ok: false, erro: 'Checksum inválido.' };
  if (presentes.length < Object.keys(FORMA).length - (dados.operacao === undefined ? 1 : 0) - (dados.auditoria_comandos === undefined ? 1 : 0)) return { ok: false, erro: 'Backup incompleto.' };
  if (!presentes.length) return { ok: false, erro: 'Backup não contém nenhuma coleção reconhecida.' };
  for (const n of presentes) {
    if (!tipoOk(n, dados[n])) return { ok: false, erro: `Coleção "${n}" com formato inválido no backup.` };
  }
  if(dados.ingredientes.some(i=>!i||typeof i.id!=='string'||typeof i.nome!=='string')||dados.fichas.some(f=>!f||typeof f.id!=='string'))return {ok:false,erro:'Registros inválidos no backup.'};
  const ids = new Set(dados.ingredientes.map(i => i.id));
  if (ids.size !== dados.ingredientes.length || ids.has(undefined)) return { ok: false, erro: 'Ingredientes duplicados ou sem ID.' };
  if (dados.fichas.some(f => !Array.isArray(f.ingredientes) || f.ingredientes.some(i => !ids.has(i.ingrediente_id)))) return { ok: false, erro: 'Ficha com referência inválida.' };
  if (dados.ingredientes.some(i => i.receita && (!Array.isArray(i.receita.itens) || i.receita.itens.some(c => !ids.has(c.ingrediente_id))))) return { ok: false, erro: 'Preparo com referência inválida.' };
  if(dados.operacao){
    const op=dados.operacao;
    for(const name of ['turnos','modelos','folhas','entregadores','pessoas','audit']){
      if(op[name]!==undefined&&!Array.isArray(op[name]))return {ok:false,erro:'Coleção operacional inválida: '+name};
    }
    const turnIds=new Set((op.turnos||[]).map(t=>t?.id));
    const people=op.pessoas||[],personIds=new Set(people.map(p=>p?.id));
    if(personIds.size!==people.length||people.some(p=>!p||typeof p.id!=='string'||!p.nome||!['funcionario','motoboy'].includes(p.tipo)||typeof p.ativo!=='boolean'||!Number.isSafeInteger(p.versao)||p.versao<1||!['diaria','por_corrida','por_km','garantia'].every(k=>Number.isSafeInteger(p[k])&&p[k]>=0)))return {ok:false,erro:'Cadastro de equipe inválido no backup.'};
    if((op.turnos||[]).some(t=>[...(t.despesas||[]),...(t.entregas||[])].some(e=>e.pessoa_id&&!personIds.has(e.pessoa_id))))return {ok:false,erro:'Serviço sem pessoa de origem no backup.'};
    const sheetIds=new Set((op.folhas||[]).map(f=>f?.id));
    if(turnIds.has(undefined)||sheetIds.has(undefined)||turnIds.size!==(op.turnos||[]).length||sheetIds.size!==(op.folhas||[]).length)return {ok:false,erro:'IDs operacionais inválidos ou duplicados.'};
    if((op.turnos||[]).some(t=>!t.vendas||!Array.isArray(t.despesas)||!Array.isArray(t.entregas)||!Array.isArray(t.caixa)||!Array.isArray(t.liquidacoes)||!Array.isArray(t.fechamentos)))return {ok:false,erro:'Turno incompleto no backup.'};
    if((op.folhas||[]).some(f=>!turnIds.has(f.turno_id)||!Array.isArray(f.modelo?.linhas)||!Array.isArray(f.publicacoes)))return {ok:false,erro:'Folha com relação operacional inválida.'};
  }
  if (!dados.operacao && Object.keys(storage.lerOperacao()).length) return { ok:false, erro:'Este backup antigo não contém os turnos da operação atual.' };
  return { ok: true, dados, presentes };
}

async function restaurar(pacote) {
  const v = validar(pacote);
  if (!v.ok) return { erro: v.erro };
  // Antes de sobrescrever, guarda o estado atual (rede de segurança extra) —
  // sempre, num arquivo dedicado, para permitir desfazer uma restauração ruim.
  let backup_anterior = null;
  try {
    backup_anterior = storage.KV_ATIVO ? await storage.backupKV() : await storage.backupPreRestauracaoLocal();
  } catch { return { erro: 'Não foi possível gerar o backup anterior à restauração.' }; }
  if (!backup_anterior) return { erro: 'Backup anterior indisponível.' };
  const n = storage.importarBanco(v.dados);
  const tx=require('./transaction'), receipts=tx.get('_receipts',{});
  for(const value of Object.values(receipts))value.invalidated=true;
  tx.set('_receipts',receipts);
  return { ok: true, colecoes_restauradas: n, presentes: v.presentes, backup_anterior };
}

function info() {
  const dados = storage.exportarBanco();
  const contagens = {};
  for (const [nome, val] of Object.entries(dados)) {
    if (Array.isArray(val)) contagens[nome] = val.length;
    else if (val && Array.isArray(val.meses)) contagens[nome] = val.meses.length;
    else if (val && Array.isArray(val.contagens)) contagens[nome] = val.contagens.length;
    else if (val && Array.isArray(val.lancamentos)) contagens[nome] = val.lancamentos.length;
    else contagens[nome] = 0;
  }
  return {
    modo: storage.KV_ATIVO ? 'kv' : 'local',
    kv_ativo: storage.KV_ATIVO,
    na_vercel: !!process.env.VERCEL,
    contagens,
    local: storage.infoBackupLocal(),
  };
}

module.exports = { exportar, validar, restaurar, info, VERSAO };
