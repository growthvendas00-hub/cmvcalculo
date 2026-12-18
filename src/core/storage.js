'use strict';
const path = require('node:path');
const tx = require('./transaction');
const DATA_DIR = tx.directory;
const KV_ATIVO = !!tx.redis;
const INGREDIENTES_FILE  = path.join(DATA_DIR, 'ingredientes.json');
const FICHAS_FILE        = path.join(DATA_DIR, 'fichas.json');
const CUSTOS_FILE        = path.join(DATA_DIR, 'custos_fixos.json');
const FORNECEDORES_FILE  = path.join(DATA_DIR, 'fornecedores.json');
const MOVIMENTOS_FILE    = path.join(DATA_DIR, 'movimentos_estoque.json');
const CONTAGENS_FILE     = path.join(DATA_DIR, 'contagens.json');
const CAIXA_FILE         = path.join(DATA_DIR, 'caixa.json');
const WHATS_LOG_FILE     = path.join(DATA_DIR, 'whatsapp_log.json');
const SETTINGS_FILE      = path.join(DATA_DIR, 'settings.json');


function lerJSON(file, padrao) { return tx.get(path.basename(file, '.json'), padrao); }
function salvarJSON(file, dados) { tx.set(path.basename(file, '.json'), dados); }
const COLECOES = {
  ingredientes:       { file: INGREDIENTES_FILE, padrao: [] },
  fichas:             { file: FICHAS_FILE,        padrao: [] },
  custos_fixos:       { file: CUSTOS_FILE,        padrao: { meses: [] } },
  fornecedores:       { file: FORNECEDORES_FILE,  padrao: [] },
  movimentos_estoque: { file: MOVIMENTOS_FILE,    padrao: [] },
  contagens:          { file: CONTAGENS_FILE,     padrao: { contagens: [] } },
  caixa:              { file: CAIXA_FILE,          padrao: { lancamentos: [] } },
  auditoria_comandos: { file: path.join(DATA_DIR, 'auditoria_comandos.json'), padrao: [] },
  operacao: { file: path.join(DATA_DIR, 'operacao.json'), padrao: {} },
  whatsapp_log:       { file: WHATS_LOG_FILE,     padrao: [] },
};


function exportarBanco() {
  return Object.fromEntries(Object.entries(COLECOES).map(([name,c])=>[name,lerJSON(c.file,c.padrao)]));
}
function importarBanco(dados) {
  let count = 0;
  for (const [name,c] of Object.entries(COLECOES)) if (Object.hasOwn(dados,name)) { salvarJSON(c.file,dados[name]); count++; }
  return count;
}
function backupKV(){ return tx.backup('manual-' + Date.now()); }
function backupDiarioKV(){ return tx.dailyBackup(); }
function backupDiarioLocal(){ return tx.dailyBackup(); }
function backupPreRestauracaoLocal(){ return tx.backup('pre-restauracao-' + Date.now()); }
function listarBackupsKV(){ return tx.listKVBackups(); }
function infoBackupLocal(){ return tx.infoLocal(); }
function lerOperacao(){ return tx.get('operacao', {}); }
function salvarOperacao(value){ tx.set('operacao', value); }
function listarIngredientes() {
  return lerJSON(INGREDIENTES_FILE, []);
}

function buscarIngredientePorId(id) {
  return listarIngredientes().find(i => i.id === id) || null;
}

function buscarIngredientePorNome(nome) {
  const alvo = nome.trim().toLowerCase();
  return listarIngredientes().find(i => i.nome.toLowerCase() === alvo) || null;
}

function salvarIngrediente(ingrediente) {
  const lista = listarIngredientes();
  const idx = lista.findIndex(i => i.id === ingrediente.id);
  if (idx >= 0) lista[idx] = ingrediente;
  else lista.push(ingrediente);
  salvarJSON(INGREDIENTES_FILE, lista);
}

function deletarIngrediente(id) {
  salvarJSON(INGREDIENTES_FILE, listarIngredientes().filter(i => i.id !== id));
}

// ─── Fichas Técnicas ──────────────────────────────────────────────────────────

function listarFichas() {
  return lerJSON(FICHAS_FILE, []);
}

function buscarFichaPorId(id) {
  return listarFichas().find(f => f.id === id) || null;
}

function salvarFicha(ficha) {
  const lista = listarFichas();
  const idx = lista.findIndex(f => f.id === ficha.id);
  if (idx >= 0) lista[idx] = ficha;
  else lista.push(ficha);
  salvarJSON(FICHAS_FILE, lista);
}

function salvarTodasFichas(fichas) {
  salvarJSON(FICHAS_FILE, fichas);
}

function deletarFicha(id) {
  salvarJSON(FICHAS_FILE, listarFichas().filter(f => f.id !== id));
}

// ─── Custos Fixos Mensais ─────────────────────────────────────────────────────
// Estrutura: { meses: [ { id, competencia:"2026-06", aluguel, energia, ... } ] }

function listarMeses() {
  const dados = lerJSON(CUSTOS_FILE, { meses: [] });
  const meses = Array.isArray(dados.meses) ? dados.meses : [];
  // ordena do mais recente para o mais antigo
  return meses.slice().sort((a, b) => (b.competencia || '').localeCompare(a.competencia || ''));
}

function buscarMesPorId(id) {
  return listarMeses().find(m => m.id === id) || null;
}

function buscarMesPorCompetencia(competencia) {
  return listarMeses().find(m => m.competencia === competencia) || null;
}

function salvarMes(mes) {
  const meses = listarMeses();
  const idx = meses.findIndex(m => m.id === mes.id);
  if (idx >= 0) meses[idx] = mes;
  else meses.push(mes);
  salvarJSON(CUSTOS_FILE, { meses });
}

function deletarMes(id) {
  salvarJSON(CUSTOS_FILE, { meses: listarMeses().filter(m => m.id !== id) });
}

// Mês mais recente cadastrado (usado como base para o rateio das fichas)
function mesMaisRecente() {
  const meses = listarMeses();
  return meses.length ? meses[0] : null;
}

// ─── Fornecedores (lista de contatos) ─────────────────────────────────────────

function listarFornecedores() {
  return lerJSON(FORNECEDORES_FILE, []);
}

// Salva fornecedor se for novo (case-insensitive). Retorna a lista atualizada.
function registrarFornecedor(nome) {
  if (!nome || !nome.trim()) return listarFornecedores();
  const limpo = nome.trim();
  const lista = listarFornecedores();
  if (!lista.some(f => f.toLowerCase() === limpo.toLowerCase())) {
    lista.push(limpo);
    lista.sort((a, b) => a.localeCompare(b, 'pt-BR'));
    salvarJSON(FORNECEDORES_FILE, lista);
  }
  return listarFornecedores();
}

// ─── Movimentações de Estoque (histórico de entradas/saídas/ajustes) ──────────

function listarMovimentos() {
  return lerJSON(MOVIMENTOS_FILE, []);
}

function listarMovimentosPorIngrediente(ingrediente_id) {
  return listarMovimentos()
    .filter(m => m.ingrediente_id === ingrediente_id)
    .sort((a, b) => new Date(b.data) - new Date(a.data));
}

function salvarMovimento(mov) {
  if(tx.current().actor) mov.ator ||= tx.current().actor.id;
  const lista = listarMovimentos();
  lista.push(mov);
  salvarJSON(MOVIMENTOS_FILE, lista);
}

// Substitui toda a coleção de movimentos (usado pela limpeza de órfãos da auditoria)
function salvarTodosMovimentos(lista) {
  salvarJSON(MOVIMENTOS_FILE, Array.isArray(lista) ? lista : []);
}

// ─── Contagens de Estoque (inventário inicial + conferências diárias) ─────────

function listarContagens() {
  const dados = lerJSON(CONTAGENS_FILE, { contagens: [] });
  const lista = Array.isArray(dados.contagens) ? dados.contagens : [];
  return lista.slice().sort((a, b) => new Date(b.data) - new Date(a.data));
}

function salvarContagem(contagem) {
  const lista = listarContagens();
  lista.push(contagem);
  salvarJSON(CONTAGENS_FILE, { contagens: lista });
}

function ultimaContagem() {
  const lista = listarContagens();
  return lista.length ? lista[0] : null;
}

// ─── Caixa Diário (entradas e saídas por dia) ─────────────────────────────────
// Estrutura: { lancamentos: [ { id, data:"2026-06-01", tipo, categoria, descricao, valor } ] }

function listarLancamentos() {
  const dados = lerJSON(CAIXA_FILE, { lancamentos: [] });
  return Array.isArray(dados.lancamentos) ? dados.lancamentos : [];
}

function buscarLancamentoPorId(id) {
  return listarLancamentos().find(l => l.id === id) || null;
}

function salvarLancamento(lanc) {
  if(tx.current().actor) lanc.ator ||= tx.current().actor.id;
  const lista = listarLancamentos();
  const idx = lista.findIndex(l => l.id === lanc.id);
  if (idx >= 0) lista[idx] = lanc;
  else lista.push(lanc);
  salvarJSON(CAIXA_FILE, { lancamentos: lista });
}

function deletarLancamento(id) {
  salvarJSON(CAIXA_FILE, { lancamentos: listarLancamentos().filter(l => l.id !== id) });
}

// ─── Log de mensagens do WhatsApp ─────────────────────────────────────────────

function listarWhatsappLog() {
  const lista = lerJSON(WHATS_LOG_FILE, []);
  return Array.isArray(lista) ? lista : [];
}

function salvarWhatsappLog(entrada) {
  const lista = listarWhatsappLog();
  lista.unshift(entrada);              // mais recente primeiro
  salvarJSON(WHATS_LOG_FILE, lista.slice(0, 200)); // mantém os últimos 200
}

// ─── Configurações do sistema (senha, segredo de sessão, etc.) ────────────────

function lerSettings() {
  const s = lerJSON(SETTINGS_FILE, {});
  return s && typeof s === 'object' ? s : {};
}

function salvarSettings(obj) {
  salvarJSON(SETTINGS_FILE, obj || {});
}

module.exports = {
  KV_ATIVO,
  lerOperacao,
  salvarOperacao,
  backupKV,
  backupDiarioKV,
  listarBackupsKV,
  exportarBanco,
  importarBanco,
  backupDiarioLocal,
  backupPreRestauracaoLocal,
  infoBackupLocal,
  listarIngredientes,
  buscarIngredientePorId,
  buscarIngredientePorNome,
  salvarIngrediente,
  deletarIngrediente,
  listarMovimentos,
  listarMovimentosPorIngrediente,
  salvarMovimento,
  salvarTodosMovimentos,
  listarContagens,
  salvarContagem,
  ultimaContagem,
  listarLancamentos,
  buscarLancamentoPorId,
  salvarLancamento,
  deletarLancamento,
  listarWhatsappLog,
  salvarWhatsappLog,
  lerSettings,
  salvarSettings,
  listarFichas,
  buscarFichaPorId,
  salvarFicha,
  salvarTodasFichas,
  deletarFicha,
  listarMeses,
  buscarMesPorId,
  buscarMesPorCompetencia,
  salvarMes,
  deletarMes,
  mesMaisRecente,
  listarFornecedores,
  registrarFornecedor,
};
