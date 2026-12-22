'use strict';

const { randomUUID } = require('node:crypto');
const storage = require('./storage');
const units = require('./units');
const estoque = require('./estoque');
const preparos = require('./preparos');
const Remuneracao = require('../../public/js/remuneracao');
const { error, current } = require('./transaction');
const currentRevision = () => current().original._revision || 0;
const normalizedKey = value => String(value??'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
const physicalOnly = model => model.linhas.every(row=>!['despesa','entrega'].includes(row.tipo));
function checkRevision(body){
  check(body.revisao===currentRevision(),'Os dados mudaram. Atualize o painel e confira os valores antes de continuar.',409);
}

const channels = ['Anota Aí', 'iFood', 'Chef Mio'];
const accounts = ['dinheiro','pix','entregador','banco'];
const kinds = ['abertura','producao','perda','consumo','contagem','despesa','entrega'];
const categories = ['Embalagens extras','Insumos operacionais','Energia','Água','Gás','Aluguel','Funcionários','Manutenção','Outros'];
const iso = () => new Date().toISOString();
const fail = (message, status) => { throw error(message,status); };
const check = (condition,message,status) => { if (!condition) fail(message,status); };
const label = (value, name='Descrição') => { const text=String(value??'').trim(); check(text.length>0 && text.length<=160,name+' obrigatório (até 160 caracteres).'); return text; };
function money(value, name='Valor', optional=false) {
  if (optional && (value === '' || value == null)) return null;
  const text=String(value??'').trim().replace(',', '.');
  check(/^\d{1,10}(\.\d{1,2})?$/.test(text),name+': informe reais com até 2 decimais.');
  const [integer,decimal='']=text.split('.');
  return Number(integer)*100+Number(decimal.padEnd(2,'0'));
}
function quantity(value,name='Quantidade') {
  const text=String(value??'').trim().replace(',', '.');
  check(/^\d{1,10}(\.\d{1,3})?$/.test(text),name+': informe até 3 decimais.');
  return Number(text);
}
function data() {
  return {turnos:[],modelos:[],folhas:[],entregadores:[],pessoas:[],canais:channels,categorias:categories, ...storage.lerOperacao()};
}
function save(db, actor, action, target) {
  db.audit ||= [];
  db.audit.push({id:randomUUID(),at:iso(),actor:actor.id,nome:actor.nome,action,target});
  storage.salvarOperacao(db);
}
function allow(actor, roles=['gestor','fechador']) { check(actor && roles.includes(actor.role),'Acesso não permitido.',403); }
function getTurn(db,id) { const t=db.turnos.find(t=>t.id===id); check(t,'Turno não encontrado.',404); return t; }
function opened(db,id) { const t=getTurn(db,id); check(t.status==='aberto','Turno publicado. Solicite revisão ao gestor.',409); return t; }
function item(id) { const ing=storage.buscarIngredientePorId(id); check(ing,'Ingrediente inexistente.',404); return ing; }
function validDate(s) {
  check(/^\d{4}-\d{2}-\d{2}$/.test(s||'') && !Number.isNaN(Date.parse(s+'T12:00:00Z')) && new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s,'Data operacional inválida.');
  return s;
}
function dueDate(body){
  if(!body.vencimento)return null;
  check(typeof body.vencimento==='string','Vencimento inválido.');
  return validDate(body.vencimento);
}
function fixedForDay(db,day) {
  const cfg=db.fixos_mensais?.[day.slice(0,7)];
  if(!cfg||!cfg.dias.includes(day))return null;
  const base=Math.floor(cfg.total/cfg.dias.length);
  return base+(cfg.dias.indexOf(day)<cfg.total%cfg.dias.length?1:0);
}
function open(body, actor) {
  allow(actor);
  const db=data(), day=validDate(body.data), name=label(body.nome||'Noite','Turno');
  const existing=db.turnos.find(t=>t.data===day && normalizedKey(t.nome)===normalizedKey(name));
  if(existing){
    check(existing.status==='aberto'&&existing.fundo===money(body.fundo,'Fundo inicial'),'Turno já cadastrado. Confira o nome, a data e o fundo.',409);
    return existing;
  }
  check(!db.turnos.some(t=>t.status==='aberto'),'Finalize o turno aberto antes de abrir outro.',409);
  const previousTransit=db.turnos.reduce((sum,x)=>sum+Object.values(x.vendas).reduce((n,v)=>n+(v.status==='confirmado'?(v.entregador||0):0),0)+x.caixa.reduce((n,c)=>n+(c.tipo==='transferencia'&&c.destino==='entregador'?c.valor:0)-(c.origem==='entregador'?c.valor:0),0),0);
  const t={abertura_transito:previousTransit,id:randomUUID(),data:day,nome:name,status:'aberto',responsavel:actor.nome,aberto_em:iso(),fundo:money(body.fundo,'Fundo inicial'),vendas:{},despesas:[],entregas:[],caixa:[],liquidacoes:[],fechamentos:[],estimativa:null,fixos:fixedForDay(db,day),canais_esperados:[...db.canais],modelos_esperados:db.modelos.filter(m=>m.frequencia==='diaria').map(m=>({id:m.id,nome:m.nome,versao:m.versao})),ajustes_taxa:[],contado:null};
  t.equipe_controle=true;t.equipe_conferida=false;
  db.turnos.push(t); save(db,actor,'abrir',t.id); return t;
}
function template(body,actor,id) {
  allow(actor,['gestor']);
  const db=data(), old=db.modelos.find(m=>m.id===id);
  check(!id||old,'Modelo não encontrado.',404);
  check(Array.isArray(body.linhas)&&body.linhas.length>0 && body.linhas.length<=150,'Inclua de 1 a 150 linhas.');
  const seen=new Set();
  const lines=body.linhas.map((row,index)=>{
    check(kinds.includes(row.tipo),'Tipo de linha inválido.');
    const physical=['abertura','contagem','perda','consumo','producao'].includes(row.tipo);
    let ing=physical?item(row.ingrediente_id):null;
    let unit=row.tipo==='producao'?'levas':physical?(row.unidade||ing.unidade_base):row.tipo==='despesa'?'R$':'corridas';
    if(physical&&row.tipo!=='producao') check(units.converterParaBase(1,unit,ing.unidade_base,ing.embalagem)!==null,'Unidade incompatível.');
    if(row.tipo==='producao') check(preparos.ehPreparo(ing),'Selecione um preparo.');
    const unique=row.tipo+':'+(ing?.id||row.nome);
    check(!seen.has(unique),'Linha duplicada. Consolide a quantidade.');seen.add(unique);
    return {id:randomUUID(),ordem:index+1,tipo:row.tipo,ingrediente_id:ing?.id||null,nome:ing?.nome||label(row.nome,'Linha'),unidade:unit,unidade_base:ing?.unidade_base,embalagem:ing?.embalagem,receita:row.tipo==='producao'?ing.receita:undefined};
  });
  const m={id:old?.id||randomUUID(),versao:(old?.versao||0)+1,nome:label(body.nome,'Modelo'),setor:label(body.setor||'Cozinha','Setor'),finalidade:String(body.finalidade||'').slice(0,240),instrucoes:String(body.instrucoes||'').slice(0,300),frequencia:body.frequencia==='periodica'?'periodica':'diaria',linhas:lines};
  if(old) db.modelos[db.modelos.indexOf(old)]=m; else db.modelos.push(m);
  save(db,actor,'modelo',m.id);return m;
}
function generate(body,actor) {
  allow(actor,['gestor','fechador','cozinha']);
  const db=data(),t=opened(db,body.turno_id),m=db.modelos.find(m=>m.id===body.modelo_id);
  check(m,'Modelo não encontrado.',404);
  if(actor.role==='cozinha')check(physicalOnly(m),'Modelo reservado ao fechamento.',403);
  const old=db.folhas.find(f=>f.turno_id===t.id&&f.modelo_id===m.id&&f.status!=='cancelada');
  if(old&&actor.role==='cozinha')check(physicalOnly(old.modelo),'Folha reservada ao fechamento.',403);
  if(old) return old;
  const f={id:randomUUID(),turno_id:t.id,modelo_id:m.id,data:t.data,turno:t.nome,modelo:structuredClone(m),status:'rascunho',versao:0,valores:{},publicacoes:[]};
  db.folhas.push(f);save(db,actor,'gerar_folha',f.id);return f;
}
// Folha avulsa. Compartilha as regras de rascunho, publicação e retificação.
function inventory(body,actor,id) {
  allow(actor);
  const db=data(),t=opened(db,id),tipo=body.tipo;
  check(['abertura','contagem','producao'].includes(tipo),'Etapa de inventário inválida.');
  const prod=tipo==='producao';
  const sheets=db.folhas.filter(f=>f.turno_id===id&&f.status!=='cancelada');
  const existing=sheets.find(f=>f.avulsa===tipo&&f.status==='rascunho'&&(!prod||f.modelo.linhas[0].ingrediente_id===body.item));
  if(existing)return existing;
  const counted=new Set(sheets.filter(f=>f.status==='publicada').flatMap(f=>f.modelo.linhas
    .filter(l=>l.tipo===tipo && f.valores[l.id]?.status==='confirmado').map(l=>l.ingrediente_id)));
  const moved=new Set(storage.listarMovimentos().filter(m=>m.turno_id===id).map(m=>m.ingrediente_id));
  const items=storage.listarIngredientes().filter(i=>prod?i.id===body.item&&i.receita:
    !counted.has(i.id)&&(tipo!=='abertura'||!moved.has(i.id))).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  check(items.length,prod?'Selecione um preparo.':'Nenhum item elegível. Confira as folhas e as movimentações deste turno.');
  const modelo={id:randomUUID(),versao:1,nome:prod?'Produção · '+items[0].nome:tipo==='abertura'?'Inventário de abertura':'Contagem final',
    setor:'Estoque',instrucoes:prod?'Registre as levas e o rendimento total.':'Conte o saldo físico. Escreva 0 para itens zerados.',
    linhas:items.slice(0,150).map((i,n)=>({id:randomUUID(),ordem:n+1,tipo,ingrediente_id:i.id,nome:i.nome,
      unidade:prod?'levas':units.UNIDADE_EXIBICAO[i.unidade_base].unidade,unidade_base:i.unidade_base,
      ...(prod?{receita:i.receita}:{})}))};
  const f={id:randomUUID(),avulsa:tipo,modelo_id:modelo.id,data:t.data,turno:t.nome,turno_id:id,modelo,status:'rascunho',versao:0,valores:{},publicacoes:[]};
  db.folhas.push(f);save(db,actor,'inventario',f.id);return f;
}

// O mix é referência para o consumo. Não duplica receita nem baixa saldo contado.
function mix(body,actor,id){
  allow(actor,['gestor']);
  const db=data(),t=opened(db,id),cmv=require('./cmv');
  check((t.mix?.versao||0)===body.versao,'O detalhamento mudou. Atualize o painel.',409);
  check(Array.isArray(body.itens)&&body.itens.length<=1000,'Lista inválida.');
  const seen=new Set();
  const itens=body.itens.map(row=>{
    const f=storage.buscarFichaPorId(row.id);
    check(f?.status==='confirmado'&&!seen.has(row.id),'Use uma vez cada ficha confirmada.');
    seen.add(row.id);
    const qtd=quantity(row.qtd);
    check(qtd>0&&Number.isInteger(qtd)&&qtd<=100000,'Informe unidades inteiras de 1 a 100.000.');
    const c=cmv.calcularCMV(f);
    check(c.valido,'Corrija o preço ou os insumos da ficha '+f.nome+'.');
    return {id:f.id,nome:f.nome,qtd,insumos:Math.round(c.custo_total_insumos*100),
      embalagem:Math.round(c.custo_embalagem*100),preco:Math.round(c.preco_venda*100),
      componentes:c.detalhamento.map(d=>({id:d.ingrediente_id,nome:d.nome,base:d.unidade_base,
        consumo:d.quantidade_usada*d.fator_correcao*qtd,custo:d.custo_base}))};
  });
  const total=k=>itens.reduce((n,i)=>n+i.qtd*i[k],0);
  check(['insumos','embalagem','preco'].every(k=>Number.isSafeInteger(total(k))),'Custo acima do limite.');
  if(t.mix){t.historico_mix||=[];t.historico_mix.push(t.mix);}
  t.mix={itens,versao:body.versao+1,actor:actor.id,at:iso(),completo:itens.length>0&&body.completo===true,
    insumos:total('insumos'),embalagem:total('embalagem'),venda:total('preco')};
  save(db,actor,'mix_vendas',t.id);return t.mix;
}

function cancelSheet(id,body,actor) {
  allow(actor,['gestor']);const db=data(),f=getSheet(db,id);opened(db,f.turno_id);
  check(f.status==='rascunho','Somente uma folha em rascunho pode ser cancelada.');
  f.status='cancelada';f.cancelamento={motivo:label(body.motivo),at:iso(),actor:actor.id};save(db,actor,'cancelar_folha',id);return f;
}
function getSheet(db,id){const f=db.folhas.find(f=>f.id===id);check(f,'Folha não encontrada.',404);return f;}
function draft(id,body,actor) {
  allow(actor,['gestor','fechador','cozinha']);
  const db=data(),f=getSheet(db,id);opened(db,f.turno_id);
  if(actor.role==='cozinha')check(physicalOnly(f.modelo),'Folha reservada ao fechamento.',403);
  check(f.status==='rascunho','A folha já foi publicada.',409);
  check(body.versao===f.versao,'Rascunho atualizado em outra sessão.',409);
  const values={};
  for(const row of f.modelo.linhas) {
    const v=body.valores?.[row.id]; if(!v) continue;
    check(['confirmado','nao_contado','estimado','pendente'].includes(v.status),'Estado de linha inválido.');
    const status=v.status;
    if(['nao_contado','pendente'].includes(status)){values[row.id]={status,motivo:String(v.motivo||'').slice(0,160)};continue;}
    const value=row.tipo==='despesa'?money(v.valor):quantity(v.valor);
    const normalized={status,valor:String(v.valor),motivo:String(v.motivo||'').slice(0,160)};
    if(row.tipo==='producao'&&value>0) normalized.rendimento=v.rendimento===''||v.rendimento==null?null:quantity(v.rendimento);
    if(row.tipo==='entrega') { normalized.diaria=money(v.diaria||'0');normalized.por_corrida=money(v.por_corrida||'0');normalized.adicional=money(v.adicional||'0');normalized.custodia=money(v.custodia||'0');check(Number.isInteger(value),'Corridas devem ser inteiras.'); }
    values[row.id]=normalized;
  }
  f.valores=values;f.versao++;save(db,actor,'rascunho',id);return f;
}
function publishSheet(id,body,actor) {
  allow(actor);
  const db=data(),f=getSheet(db,id),t=opened(db,f.turno_id);
  if(f.status==='publicada')return f;
  check(f.status==='rascunho','Folha cancelada. Gere outra instância.');
  check(body.versao===f.versao,'Revise o rascunho atual.',409);
  const rows=f.modelo.linhas;
  check(rows.every(r=>f.valores[r.id]&&f.valores[r.id].status!=='pendente'),'Resolva todas as linhas pendentes.');
  const effects=[],startMovs=new Set(storage.listarMovimentos().map(m=>m.id));
  // Abertura, produção, perdas e contagem final têm ordem física.
  for(const kind of kinds) for(const row of rows.filter(r=>r.tipo===kind)) {
    const v=f.valores[row.id]; if(v.status!=='confirmado')continue;
    const q=kind==='despesa'?money(v.valor):quantity(v.valor);
    let result;
    if(['abertura','contagem','perda','consumo','producao'].includes(kind)) {
      const ing=item(row.ingrediente_id);
      if(q>0&&kind==='abertura')check(Number(ing.custo_base)>0,'Cadastre o preço de '+ing.nome+' em Ingredientes antes de publicar o saldo inicial.');
      check(ing.unidade_base===row.unidade_base && (row.unidade!=='emb'||JSON.stringify(ing.embalagem)===JSON.stringify(row.embalagem)),'Unidade alterada desde a emissão da folha.');
      if(kind==='abertura') check(!storage.listarMovimentos().some(m=>m.ingrediente_id===ing.id&&m.data>=t.aberto_em&&m.folha_id!==id),'Conte a abertura antes das movimentações deste item.');
      if(kind==='producao') {
        check(JSON.stringify(ing.receita)===JSON.stringify(row.receita),'Receita alterada após impressão. Gere novo modelo.');
        if(q===0)continue;
        result=preparos.registrarProducao(ing,q,{rendimentoBase:v.rendimento==null?undefined:v.rendimento,turno_id:t.id,folha_id:id});
      } else if(kind==='perda'||kind==='consumo') {
        if(q===0)continue;
        result=estoque.aplicarMovimento({ingrediente_id:ing.id,tipo:'saida',quantidade:q,unidade:row.unidade,natureza:kind,motivo:v.motivo||(kind==='perda'?'Descarte':'Consumo interno / adicional'),turno_id:t.id,folha_id:id});
      } else {
        const other=db.folhas.some(x=>x.id!==id&&x.turno_id===t.id&&x.status==='publicada'&&x.modelo.linhas.some(r=>r.tipo===kind&&r.ingrediente_id===ing.id&&x.valores[r.id]?.status==='confirmado'));
        check(!other,'Este item já foi contado nesta etapa do turno.');
        result=estoque.registrarContagem({itens:[{ingrediente_id:ing.id,contado:q,unidade:row.unidade}],tipo:kind==='abertura'?'inicial':'diaria',turno_id:t.id,folha_id:id});
      }
      check(!result.erro,result.erro);
      const count=result.contagem?.detalhe?.[0];
      effects.push({linha:row.id,tipo:kind,id:result.movimento?.id||result.entrada?.id||result.contagem?.id,
        ...(count?{saldo_anterior:count.sistema_exibicao,saldo_contado:count.contado_exibicao,diferenca:count.diferenca_exibicao,unidade:count.unidade_exibicao}:{})});
    } else if(kind==='despesa' && q>0) {
      const expense={id:randomUUID(),nome:row.nome,categoria:row.nome,tipo:'variavel',valor:q,folha_id:id,actor:actor.id,paid:0};t.despesas.push(expense);effects.push({linha:row.id,tipo:kind,id:expense.id});
    } else if(kind==='entrega') {
      const driver=driverFor(db,row.nome);check(!t.entregas.some(e=>e.entregador_id===driver.id),'Entregador já registrado neste turno.');
      const service={id:randomUUID(),entregador_id:driver.id,custodia:v.custodia||0,nome:driver.nome,corridas:q,diaria:v.diaria,por_corrida:v.por_corrida,adicional:v.adicional,valor:v.diaria+q*v.por_corrida+v.adicional,folha_id:id,actor:actor.id};t.entregas.push(service);effects.push({linha:row.id,tipo:kind,id:service.id});
    }
  }
  const moves=storage.listarMovimentos().filter(m=>!startMovs.has(m.id)).map(m=>m.id);
  f.publicacoes.push({versao:f.versao,valores:structuredClone(f.valores),efeitos:effects,movimentos:moves,at:iso(),actor:actor.id});
  f.status='publicada';save(db,actor,'publicar_folha',id);return f;
}
function rectifySheet(id,body,actor) {
  allow(actor,['gestor']);const db=data(),f=getSheet(db,id),t=opened(db,f.turno_id);
  check(f.status==='publicada','Folha ainda em rascunho.');
  const reason=label(body.motivo,'Motivo'),last=f.publicacoes.at(-1),all=storage.listarMovimentos();
  const moves=all.filter(m=>last.movimentos.includes(m.id));
  // Reverter em ordem inversa, somente quando não há movimentos dependentes.
  const ids=new Set(moves.map(m=>m.id));
  for(const m of moves){const index=all.findIndex(v=>v.id===m.id);check(!all.slice(index+1).some(v=>v.ingrediente_id===m.ingrediente_id&&!ids.has(v.id)),'Há movimentações posteriores neste item. Corrija por ajuste autorizado.');}
  check(!t.caixa.some(c=>last.efeitos.some(e=>e.id===c.referencia)),'Há pagamentos vinculados. Revise a obrigação antes de retificar.');
  for(const m of moves.slice().reverse()){
    const r=estoque.aplicarMovimento({ingrediente_id:m.ingrediente_id,tipo:'ajuste',quantidade:m.estoque_antes,unidade:m.unidade_base,natureza:'retificacao',motivo:reason,turno_id:t.id,folha_id:id,custo_base_evento:m.custo_base,estoque_valor_destino_centavos:m.estoque_valor_antes_centavos});
    check(!r.erro,r.erro);
    const ing=r.ingrediente;
    if(Number.isFinite(m.custo_estoque_antes)){ing.custo_estoque_base=m.custo_estoque_antes;storage.salvarIngrediente(ing);}
  }
  const effectIds=new Set(last.efeitos.map(e=>e.id));
  t.despesas=t.despesas.filter(e=>!effectIds.has(e.id));t.entregas=t.entregas.filter(e=>!effectIds.has(e.id));
  last.retificacao={at:iso(),actor:actor.id,motivo:reason};f.status='rascunho';f.versao++;
  save(db,actor,'retificar_folha',id);return f;
}
function config(body,actor) {
  allow(actor,['gestor']);const db=data();
  check(body.canal||body.categoria||body.competencia,'Informe um canal ou uma categoria.');
  if(body.canal){const name=label(body.canal);check(!db.canais.includes(name),'Canal já existe.');check(!Object.hasOwn(Object.prototype,name),'Nome de canal reservado.');db.canais.push(name);
    const t=db.turnos.find(t=>t.status==='aberto');if(t?.canais_esperados)t.canais_esperados.push(name);}
  if(body.categoria){const name=label(body.categoria);check(!db.categorias.includes(name),'Categoria já existe.');db.categorias.push(name);}
  if(body.competencia){
    check(/^\d{4}-\d{2}$/.test(body.competencia),'Competência inválida.');
    const year=Number(body.competencia.slice(0,4)),month=Number(body.competencia.slice(5,7));
    check(month>=1&&month<=12,'Mês inválido.');
    const count=new Date(Date.UTC(year,month,0)).getUTCDate();
    const allDays=Array.from({length:count},(_,i)=>body.competencia+'-'+String(i+1).padStart(2,'0'));
    const days=body.dias?String(body.dias).split(',').map(d=>body.competencia+'-'+String(Number(d.trim())).padStart(2,'0')):allDays;
    check(days.length&&new Set(days).size===days.length&&days.every(d=>allDays.includes(d)),'Dias de apropriação inválidos.');
    db.fixos_mensais||={};
    const legacy=storage.buscarMesPorCompetencia(body.competencia);
    const amount=body.total_fixo===''||body.total_fixo==null
      ? (legacy?require('./cmv').CATEGORIAS_FIXAS.reduce((sum,c)=>sum+Math.round((Number(legacy[c])||0)*100),0):null)
      : money(body.total_fixo,'Total mensal');
    check(amount!==null,'Informe o total mensal ou cadastre os custos fixos da competência.');
    db.fixos_mensais[body.competencia]={total:amount,dias:days.sort(),at:iso(),actor:actor.id,fonte:body.total_fixo===''||body.total_fixo==null?'Custos Fixos':'Total informado'};
  }
  save(db,actor,'configurar','operacao');return {canais:db.canais,categorias:db.categorias};
}
function channel(body,actor,id,name) {
  allow(actor);const db=data(),t=opened(db,id);check(db.canais.includes(name),'Canal inválido.');
  const state=body.status;check(['confirmado','sem_movimento','pendente'].includes(state),'Estado do canal inválido.');
  let v={status:state,actor:actor.id,at:iso(),fonte:String(body.fonte||'').slice(0,200)};
  if(state==='confirmado'){
    check(body.exclusivo===true,'Confirme origem exclusiva, sem pedidos de outro canal.');
    const fields=['bruto','frete','desconto','estorno','cupom_plataforma','taxa','taxa_pagamento','tributo','dinheiro','pix','cartao','plataforma','entregador'];
    check(body.zeros_confirmados===true||fields.every(f=>body[f]!==undefined&&body[f]!==''),'Confirme se campos vazios representam zero após conferir o relatório.');
    v.zeros_confirmados=true;
    for(const field of ['bruto','frete','desconto','estorno','cupom_plataforma','taxa','taxa_pagamento','tributo','dinheiro','pix','cartao','plataforma','entregador'])v[field]=money(body[field]??'0',field);
    v.taxa_estimada=!!body.taxa_estimada;
    v.fonte=label(v.fonte,'Referência do relatório');
    v.cobrado=v.bruto+v.frete-v.desconto-v.estorno;check(v.cobrado>=0,'Descontos/estornos excedem a venda.');
    check(v.cupom_plataforma<=v.cobrado,'Cupom de parceiro excede a venda.');
    check(v.dinheiro+v.pix+v.cartao+v.plataforma+v.entregador===v.cobrado,'Soma dos meios deve coincidir com o cobrado, incluindo o subsídio da plataforma.');
    check(v.taxa<=v.plataforma && v.taxa_pagamento<=v.cartao,'Taxas retidas excedem o recebível correspondente.');
    // Bruto exclui cancelamentos antes da conclusão. Taxas de repasse são retidas uma vez.
    v.cancelamentos=money(body.cancelamentos??'0');v.exclusivo=true;
  }
  if(state==='sem_movimento')v.fonte=label(v.fonte,'Referência de zero confirmado');
  if(t.vendas[name]) { t.historico_vendas ||= [];t.historico_vendas.push({canal:name,...t.vendas[name]}); }
  check(!db.turnos.some(x=>x.liquidacoes.some(l=>l.origem===id&&l.canal===name)||(x.ajustes_taxa||[]).some(a=>a.origem===id&&a.canal===name)),'Há liquidações vinculadas a este canal.');
  t.vendas[name]=v;save(db,actor,'vendas',id+'/'+name);return v;
}
function receive(body,actor,id) {
  allow(actor);const db=data(),t=opened(db,id),ing=item(body.ingrediente_id);
  check(!preparos.ehPreparo(ing),'Preparo é produzido na casa.');
  const amount=money(body.valor,'Total da compra'),q=quantity(body.quantidade),unit=body.unidade||ing.unidade_base;
  const base=units.converterParaBase(q,unit,ing.unidade_base,ing.embalagem);
  check(amount>0&&base>0&&Number.isFinite(base),'Compra ou unidade inválida.');
  const fornecedor=label(body.fornecedor,'Fornecedor'),documento=label(body.documento,'Referência do recebimento');
  const duplicate=db.turnos.some(x=>x.despesas.some(e=>e.tipo==='compra'&&e.ingrediente_id===ing.id&&normalizedKey(e.fornecedor)===normalizedKey(fornecedor)&&normalizedKey(e.documento)===normalizedKey(documento)));
  check(!duplicate,'Recebimento já registrado para este item e referência.',409);
  const old=Number(ing.estoque_atual||0),oldCost=Number(ing.custo_estoque_base??ing.custo_base??0),newCost=amount/100/base;
  check(!old||oldCost>0,'Estoque inicial sem custo. Corrija o cadastro.');
  ing.estoque_valor_centavos=estoque.valorEstoque(ing);
  ing.custo_base=newCost;
  ing.historico||=[];ing.historico.push({data:iso(),fornecedor,documento,quantidade_comprada:q,unidade_compra:unit,valor_total:amount/100,custo_base:newCost});
  storage.salvarIngrediente(ing);storage.registrarFornecedor(fornecedor);
  const result=estoque.aplicarMovimento({ingrediente_id:ing.id,tipo:'entrada',quantidade:q,unidade:unit,natureza:'compra',motivo:fornecedor+' — '+documento,turno_id:id,custo_base_evento:newCost,valor_evento_centavos:amount});
  check(!result.erro,result.erro);
  require('./cmv').propagarPreco(ing.id);preparos.recalcularPreparosComIngrediente(ing.id);
  const e={id:randomUUID(),nome:'Compra: '+ing.nome,fornecedor,documento,ingrediente_id:ing.id,quantidade_base:base,categoria:'Estoque',tipo:'compra',valor:amount,actor:actor.id,at:iso(),movimento_id:result.movimento.id,custo_compra:newCost,vencimento:body.pago?null:dueDate(body)};t.despesas.push(e);
  if(body.pago){check(body.pago===true&&['dinheiro','pix','banco'].includes(body.conta),'Conta de pagamento inválida.');t.caixa.push({id:randomUUID(),tipo:'pagamento',origem:body.conta,valor:amount,referencia:e.id,motivo:'Pagamento da compra',actor:actor.id,at:iso()});}
  save(db,actor,'recebimento',e.id);return e;
}
function returnPurchase(body,actor,id) {
  allow(actor);const db=data(),t=opened(db,id),source=t.despesas.find(e=>e.id===body.referencia&&e.tipo==='compra');
  check(source,'Escolha uma compra deste turno.');
  const ing=item(source.ingrediente_id),q=quantity(body.quantidade),base=units.converterParaBase(q,body.unidade||ing.unidade_base,ing.unidade_base,ing.embalagem);
  const returned=source.devolucoes||[],prior=returned.reduce((s,r)=>s+r.quantidade_base,0);
  check(base>0 && base<=source.quantidade_base-prior && base<=Number(ing.estoque_atual),'Quantidade de devolução inválida.');
  const value=base===source.quantidade_base-prior?source.valor:Math.min(source.valor,Math.round(base*source.custo_compra*100)),paid=t.caixa.filter(c=>c.referencia===source.id).reduce((s,c)=>s+(c.tipo==='pagamento'?c.valor:c.tipo==='reembolso'?-c.valor:0),0);
  const refund=Math.max(0,paid-(source.valor-value));
  if(refund)check(['dinheiro','pix','banco'].includes(body.conta_reembolso),'Informe a conta que recebeu o reembolso referente à compra já paga.');
  check(estoque.valorEstoque(ing)!==null&&estoque.valorEstoque(ing)>=value,'Valoração incompatível para devolução.');
  const r=estoque.aplicarMovimento({ingrediente_id:ing.id,tipo:'saida',quantidade:q,unidade:body.unidade||ing.unidade_base,natureza:'devolucao',motivo:label(body.motivo),turno_id:id,custo_base_evento:source.custo_compra,valor_evento_centavos:value});
  check(!r.erro,r.erro);
  source.valor-=value;
  if(refund)t.caixa.push({id:randomUUID(),tipo:'reembolso',origem:null,destino:body.conta_reembolso,valor:refund,referencia:source.id,motivo:'Reembolso de devolução',actor:actor.id,at:iso()});
  source.devolucoes=[...returned,{id:r.movimento.id,quantidade_base:base,valor:value,motivo:body.motivo}];save(db,actor,'devolucao',source.id);return source;
}
function expense(body,actor,id) {
  allow(actor);const db=data(),t=opened(db,id);check(db.categorias.includes(body.categoria),'Categoria inválida.');
  check(['variavel','operacional','financeira','fixo'].includes(body.tipo),'Natureza inválida. Registre compras em Recebimentos.');
  const e={id:randomUUID(),nome:label(body.nome),categoria:body.categoria,tipo:body.tipo,valor:money(body.valor),actor:actor.id,at:iso()};check(e.valor>0,'Informe um valor positivo.');
  e.vencimento=dueDate(body);
  t.despesas.push(e);save(db,actor,'despesa',e.id);return e;
}
function driverFor(db,name){
  const normalized=label(name,'Entregador');
  let driver=db.entregadores.find(d=>normalizedKey(d.nome)===normalizedKey(normalized));
  if(!driver){driver={id:randomUUID(),nome:normalized};db.entregadores.push(driver);}
  return driver;
}
function payQuote(body){try{return Remuneracao.ler(body);}catch(e){fail(e.message,400);}}
function person(body,actor,id){
  allow(actor,['gestor']);const db=data(),old=id?db.pessoas.find(p=>p.id===id):null;
  check(!id||old,'Pessoa não encontrada.',404);
  if(old)check(body.versao===old.versao,'Cadastro alterado. Atualize antes de salvar.',409);
  const nome=label(body.nome,'Nome'),tipo=body.tipo;
  check(['funcionario','motoboy'].includes(tipo),'Selecione funcionário ou motoboy.');
  check(!db.pessoas.some(p=>p.id!==id&&normalizedKey(p.nome)===normalizedKey(nome)),'Pessoa já cadastrada. Edite o cadastro existente.',409);
  const rates=payQuote({...body,corridas:'0',km:'0',adicional:'0'});
  check(tipo==='motoboy'||(rates.por_corrida===0&&rates.por_km===0&&rates.garantia===0),'Funcionário usa diária e adicional. Valores por entrega, km e garantia são de motoboy.');
  if(old&&old.tipo!==tipo)check(!db.turnos.some(t=>t.despesas.some(e=>e.pessoa_id===old.id)||t.entregas.some(e=>e.pessoa_id===old.id||e.entregador_id===old.entregador_id)),'Pessoa possui histórico. Preserve o tipo do cadastro.',409);
  const p={id:old?.id||randomUUID(),versao:(old?.versao||0)+1,nome,tipo,funcao:label(body.funcao||(tipo==='motoboy'?'Entrega':'Cozinha'),'Função'),ativo:body.ativo!==false,diaria:rates.diaria,por_corrida:rates.por_corrida,por_km:rates.por_km,garantia:rates.garantia,at:iso()};
  if(tipo==='motoboy'){
    const existing=old?.entregador_id?db.entregadores.find(d=>d.id===old.entregador_id):null;
    const collision=db.entregadores.find(d=>normalizedKey(d.nome)===normalizedKey(nome)&&d.id!==existing?.id);
    check(!existing||!collision,'Nome já pertence a outro entregador.',409);
    const driver=existing||driverFor(db,nome);driver.nome=nome;p.entregador_id=driver.id;
  }
  if(old)db.pessoas=db.pessoas.map(x=>x.id===id?p:x);else db.pessoas.push(p);
  save(db,actor,'cadastro_equipe',p.id);return p;
}
function addDelivery(db,t,body,actor,p){
  const q=payQuote(body),driver=p?db.entregadores.find(d=>d.id===p.entregador_id):driverFor(db,body.nome);
  check(driver,'Cadastro do entregador indisponível.');
  check(!t.entregas.some(e=>e.entregador_id===driver.id||normalizedKey(e.nome)===normalizedKey(driver.nome)),'Entregador já registrado neste turno. Corrija o registro existente.',409);
  // Também bloqueia cadastrar por nome um motoboy já escalado pelo cadastro.
  const linked=p||db.pessoas.find(x=>x.entregador_id===driver.id);
  const d={...q,id:randomUUID(),entregador_id:driver.id,pessoa_id:linked?.id,nome:driver.nome,funcao:p?.funcao||'Entrega',pessoa_versao:p?.versao,observacao:String(body.observacao||'').slice(0,300),custodia:money(body.custodia||'0'),actor:actor.id,at:iso(),vencimento:dueDate(body)};
  check(d.valor>0||d.custodia>0,'Informe o custo do serviço ou o dinheiro em custódia.');
  t.entregas.push(d);return d;
}
function teamService(body,actor,id){
  allow(actor);const db=data(),t=opened(db,id),p=db.pessoas.find(p=>p.id===body.pessoa_id);
  check(p?.ativo,'Selecione uma pessoa ativa.');
  check(body.pessoa_versao===p.versao,'O combinado desta pessoa mudou. Atualize e confira os valores.',409);
  check(!t.despesas.some(e=>e.pessoa_id===p.id)&&!t.entregas.some(e=>e.pessoa_id===p.id),'Pessoa já registrada neste turno.',409);
  const q=payQuote(body);let result;
  if(['diaria','por_corrida','por_km','garantia'].some(k=>q[k]!==p[k]))label(body.observacao,'Explique o combinado diferente do cadastro');
  if(p.tipo==='motoboy')result=addDelivery(db,t,body,actor,p);
  else{
    check(q.corridas===0&&q.km_milesimos===0&&q.por_corrida===0&&q.por_km===0&&q.garantia===0,'Funcionário usa diária e adicional.');
    check(q.valor>0,'Informe a diária ou adicional deste serviço.');
    result={...q,id:randomUUID(),pessoa_id:p.id,pessoa_versao:p.versao,nome:p.nome,funcao:p.funcao,categoria:'Funcionários',tipo:'variavel',origem:'equipe',valor:q.valor,observacao:String(body.observacao||'').slice(0,300),actor:actor.id,at:iso(),vencimento:dueDate(body)};
    t.despesas.push(result);
  }
  t.equipe_conferida=false;save(db,actor,'equipe_no_turno',result.id);return result;
}
function delivery(body,actor,id){
  allow(actor);const db=data(),t=opened(db,id),d=addDelivery(db,t,body,actor);
  t.equipe_conferida=false;save(db,actor,'entrega',d.id);return d;
}
function cash(body,actor,id) {
  allow(actor);const db=data(),t=opened(db,id);
  const type=body.tipo, amount=money(body.valor);check(amount>0,'Informe um valor positivo.');
  check(['suprimento','retirada','transferencia','pagamento'].includes(type),'Tipo de movimento inválido.');
  const c={id:randomUUID(),tipo:type,valor:amount,origem:body.origem,destino:body.destino,referencia:body.referencia||null,motivo:label(body.motivo),actor:actor.id,at:iso()};
  if(type!=='suprimento')check(accounts.includes(c.origem),'Conta de origem inválida.');
  if(type==='suprimento') {check(accounts.includes(c.destino)&&c.destino!=='entregador','Conta de destino inválida.');c.origem=null;}
  if(type==='transferencia')check(accounts.includes(c.destino)&&c.destino!==c.origem,'Conta de destino inválida.');
  if(c.origem==='entregador'||(c.tipo==='transferencia'&&c.destino==='entregador')){
    const assigned=db.turnos.flatMap(x=>x.entregas).find(e=>e.id===c.referencia);
    check(assigned,'Selecione o entregador que está prestando contas.');
    const accounted=db.turnos.flatMap(x=>x.caixa).filter(e=>e.referencia===assigned.id).reduce((sum,e)=>sum+(e.origem==='entregador'?e.valor:0)-(e.tipo==='transferencia'&&e.destino==='entregador'?e.valor:0),0);
    if(c.origem==='entregador')check(amount+accounted<=(assigned.custodia||0),'Valor excede o dinheiro informado com o entregador.');
  }
  if(type==='pagamento'){
    const obligation=db.turnos.flatMap(x=>[...x.despesas,...x.entregas]).find(e=>e.id===c.referencia);
    check(obligation,'Selecione a obrigação que está pagando.');
    const paid=db.turnos.flatMap(x=>x.caixa).filter(e=>e.referencia===c.referencia).reduce((a,e)=>a+(e.tipo==='pagamento'?e.valor:e.tipo==='reembolso'?-e.valor:0),0);
    check(paid+amount<=obligation.valor,'Pagamento excede o saldo da obrigação.');
  }
  t.caixa.push(c);save(db,actor,'caixa',c.id);return c;
}
function settle(body,actor,id){
  allow(actor);const db=data(),t=opened(db,id),origin=getTurn(db,body.origem);
  const sale=origin.vendas[body.canal];check(sale?.status==='confirmado','Venda de origem indisponível.');
  check(['cartao','plataforma'].includes(body.meio),'Meio não conciliável.');
  const oldFee=body.meio==='cartao'?sale.taxa_pagamento:sale.taxa;
  const base=body.meio==='cartao'?sale.cartao:sale.plataforma;
  const priorAdjustments=db.turnos.flatMap(x=>x.ajustes_taxa||[]).filter(a=>a.origem===origin.id&&a.canal===body.canal&&a.meio===body.meio);
  let fee=priorAdjustments.at(-1)?.taxa_real??oldFee;
  if(body.taxa_real!==undefined && body.taxa_real!==''){
    const real=money(body.taxa_real,'Taxa efetiva');check(real<=base,'Taxa maior que o recebível.');
    t.ajustes_taxa||=[];t.ajustes_taxa.push({id:randomUUID(),origem:origin.id,canal:body.canal,meio:body.meio,taxa_real:real,valor:real-fee,motivo:label(body.motivo_taxa,'Motivo da taxa efetiva'),actor:actor.id,at:iso()});fee=real;
  }
  const expected=base-fee;
  const prior=db.turnos.flatMap(x=>x.liquidacoes).filter(l=>l.origem===origin.id&&l.canal===body.canal&&l.meio===body.meio).reduce((a,l)=>a+(l.alocado??l.valor),0);
  const amount=money(body.valor);
  const allocated=body.alocado==null||body.alocado===''?amount:money(body.alocado,'Previsto baixado');
  check(amount>=0&&allocated>0&&prior+allocated<=expected,'Valor baixado excede o saldo previsto.');
  const difference=amount-allocated;
  const l={id:randomUUID(),origem:origin.id,canal:body.canal,meio:body.meio,valor:amount,alocado:allocated,diferenca:difference,motivo:difference?label(body.motivo,'Motivo da divergência'):null,referencia:label(body.referencia),actor:actor.id,at:iso()};
  t.liquidacoes.push(l);save(db,actor,'liquidacao',l.id);return l;
}
function stockException(body,actor,id) {
  allow(actor);const db=data(),t=opened(db,id),ing=item(body.ingrediente_id);
  const kind=body.tipo;check(['perda','consumo','ajuste_retroativo','ajuste'].includes(kind),'Tipo de ocorrência inválido.');
  if(kind.includes('ajuste'))allow(actor,['gestor']);
  if(kind==='ajuste_retroativo')check(db.folhas.some(f=>f.id===body.origem_folha&&f.status==='publicada'),'Referencie a folha original publicada.');
  const reason=label(body.motivo,'Motivo');
  const r=estoque.aplicarMovimento({ingrediente_id:ing.id,tipo:kind.includes('ajuste')?'ajuste':'saida',quantidade:quantity(body.quantidade),unidade:body.unidade||ing.unidade_base,natureza:kind,motivo:reason,turno_id:t.id});
  check(!r.erro,r.erro);
  if(kind==='ajuste_retroativo'){const list=storage.listarMovimentos();const m=list.find(m=>m.id===r.movimento.id);m.origem_folha=body.origem_folha;storage.salvarTodosMovimentos(list);}
  save(db,actor,'ocorrencia_estoque',r.movimento.id);return r.movimento;
}
function voidFinance(body,actor,id) {
  allow(actor,['gestor']);const db=data(),t=opened(db,id),collection=body.colecao;
  check(['despesas','entregas','caixa','liquidacoes'].includes(collection),'Coleção inválida.');
  const entry=t[collection].find(e=>e.id===body.registro_id);check(entry,'Registro não encontrado.');
  check(!entry.folha_id,'Retifique na folha original.');
  check(!['compra','reembolso'].includes(entry.tipo),'Use devolução ou correção de estoque para compras.');
  if(['despesas','entregas'].includes(collection))check(!db.turnos.some(x=>x.caixa.some(c=>c.referencia===entry.id)),'Estorne os movimentos vinculados primeiro.');
  if(collection==='liquidacoes')check(!(t.ajustes_taxa||[]).some(a=>a.origem===entry.origem&&a.canal===entry.canal&&a.meio===entry.meio),'Liquidação com ajuste de taxa exige conciliação do lote.');
  t.retificacoes_financeiras||=[];
  t.retificacoes_financeiras.push({id:randomUUID(),colecao:collection,original:structuredClone(entry),motivo:label(body.motivo),actor:actor.id,at:iso()});
  t[collection]=t[collection].filter(e=>e.id!==entry.id);
  if(collection==='entregas'||entry.origem==='equipe')t.equipe_conferida=false;
  save(db,actor,'retificacao_financeira',entry.id);return {ok:true};
}
function review(body,actor,id){
  allow(actor);const db=data(),t=opened(db,id);
  checkRevision(body);
  t.revisao_conferida=currentRevision()+1;
  t.contado=money(body.contado,'Caixa físico',true);t.justificativa=String(body.justificativa||'').slice(0,300);
  t.estimativa=money(body.estimativa,'Estimativa restante',true);
  t.fixos=money(body.fixos,'Fixos apropriados',true);t.despesa_financeira_confirmada=!!body.despesa_financeira_confirmada;
  t.estoque_completo=!!body.estoque_completo;t.despesas_conferidas=!!body.despesas_conferidas;t.entregas_conferidas=!!body.entregas_conferidas;t.equipe_conferida=body.equipe_conferida===true;
  save(db,actor,'conferencia',id);return t;
}
function calculate(t,db) {
  const pending=[], sources=[],sales=Object.entries(t.vendas).filter(([,v])=>v.status==='confirmado');
  for(const name of (t.canais_esperados||db.canais)) if(!t.vendas[name]||t.vendas[name].status==='pendente')pending.push('Vendas: '+name);
  for(const [name,v] of sales) if(v.taxa_estimada)pending.push('Taxa provisionada: '+name);
  const sum=field=>sales.reduce((s,[,v])=>s+(v[field]||0),0);
  const bruto=sum('bruto')+sum('frete'),liquido=bruto-sum('desconto')-sum('estorno')-sum('tributo');
  const sheets=db.folhas.filter(f=>f.turno_id===t.id&&f.status!=='cancelada');
  for(const m of (t.modelos_esperados||db.modelos.filter(m=>m.frequencia==='diaria'))) if(!sheets.some(f=>f.modelo_id===m.id&&f.status==='publicada'))pending.push('Folha: '+m.nome);
  for(const f of sheets.filter(f=>f.status!=='publicada')) if(!pending.includes('Folha: '+f.modelo.nome))pending.push('Folha: '+f.modelo.nome);
  for(const f of sheets.filter(f=>f.status==='publicada')){const missed=f.modelo.linhas.filter(r=>f.valores[r.id]?.status!=='confirmado');if(missed.length)pending.push(f.modelo.nome+': '+missed.length+' linha(s) não conferidas ou estimadas');}
  const validSheetRows=sheets.filter(f=>f.status==='publicada').flatMap(f=>f.modelo.linhas.filter(r=>f.valores[r.id]?.status==='confirmado'));
  const initial=new Set(validSheetRows.filter(r=>r.tipo==='abertura').map(r=>r.ingrediente_id));
  const end=new Set(validSheetRows.filter(r=>r.tipo==='contagem').map(r=>r.ingrediente_id));
  const ingredients=storage.listarIngredientes();
  const matched=ingredients.filter(i=>initial.has(i.id)&&end.has(i.id)&&Number(i.custo_base)>0&&estoque.valorEstoque(i)!==null);
  const activeMoves=storage.listarMovimentos().filter(m=>{
    if(m.turno_id!==t.id && !(m.data>=t.aberto_em && (!t.fechado_em||m.data<=t.fechado_em)))return false;
    if(m.natureza==='retificacao')return false;
    if(m.folha_id){const f=sheets.find(f=>f.id===m.folha_id);if(f&&!f.publicacoes.filter(p=>!p.retificacao).some(p=>p.movimentos.includes(m.id)))return false;}
    return true;
  });
  const lastByItem=new Map(activeMoves.map(m=>[m.ingrediente_id,m]));
  const reliable=matched.filter(i=>{
    const last=lastByItem.get(i.id);
    return last?.tipo==='contagem'&&last.natureza==='contagem';
  });
  const measuredIds=new Set(reliable.map(i=>i.id));
  let measured=0, known=0, loss=0;
  for(const m of activeMoves){
    if(['transformacao','inventario_abertura','compra','devolucao'].includes(m.natureza))continue;
    const q=m.tipo==='saida'?Number(m.quantidade_base):(m.tipo==='contagem'||m.tipo==='ajuste')?-Number(m.quantidade_base):0;
    if(!q)continue;
    const cost=Number(m.custo_base);
    if(m.natureza==='ajuste_retroativo')pending.push('Ajuste retroativo de estoque: '+m.ingrediente_nome);
    if(m.tipo==='contagem'&&q<0)pending.push('Sobra acima do previsto: '+m.ingrediente_nome);
    if(q&&(m.valor_movimento_centavos===null || (m.valor_movimento_centavos===undefined&&!(cost>0)))){pending.push('Movimento sem custo: '+m.ingrediente_nome);continue;}
    const value=Number.isSafeInteger(m.valor_movimento_centavos)?-m.valor_movimento_centavos:(Math.round(q*cost*100)||0);
    if(measuredIds.has(m.ingrediente_id))measured+=value;else known+=value;
    if(m.natureza==='perda')loss+=value;
    if(q)sources.push({id:m.id,ingrediente_id:m.ingrediente_id,base:m.unidade_base,quantidade:q,nome:m.ingrediente_nome,valor:value,tipo:m.natureza||m.tipo,motivo:m.motivo,medido:measuredIds.has(m.ingrediente_id)});
  }
  if(reliable.length!==ingredients.length || !ingredients.length || !t.estoque_completo)pending.push('Cobertura do CMV incompleta');
  if(measured<0||known<0)pending.push('Divergência positiva de estoque: conferir entradas');
  const complete=reliable.length===ingredients.length&&ingredients.length>0&&t.estoque_completo&&!pending.some(x=>x.startsWith('Movimento sem custo')||x.startsWith('Divergência positiva')||x.startsWith('Sobra acima'));
  const cmv=complete?measured:(t.estimativa===null?null:measured+known+t.estimativa);
  const expenseTotal=kind=>t.despesas.filter(e=>e.tipo===kind).reduce((s,e)=>s+e.valor,0);
  const deliveryCost=t.entregas.reduce((s,e)=>s+e.valor,0),fees=sum('taxa')+sum('taxa_pagamento')+(t.ajustes_taxa||[]).reduce((s,a)=>s+a.valor,0);
  const variaveis=fees+deliveryCost+expenseTotal('variavel');
  const margem=cmv===null?null:liquido-cmv-variaveis;
  if(t.fixos===null)pending.push('Custos fixos apropriados');
  if(!t.despesas_conferidas)pending.push('Despesas não conferidas');
  if(!t.entregas_conferidas)pending.push('Entregadores não conferidos');
  if(t.equipe_controle&&db.pessoas?.length&&!t.equipe_conferida)pending.push('Equipe e diárias não conferidas');
  const operacional=margem===null||t.fixos===null?null:margem-t.fixos-expenseTotal('operacional');
  const final=operacional===null||!t.despesa_financeira_confirmada?null:operacional-expenseTotal('financeira');
  if(!t.despesa_financeira_confirmada)pending.push('Resultado final: despesas financeiras/tributos finais não confirmados');
  let drawer=t.fundo+sum('dinheiro'),transit=(t.abertura_transito||0)+sum('entregador'),flow=sum('dinheiro')+sum('pix')+sum('entregador');
  const balance={dinheiro:drawer,pix:sum('pix'),cartao:0,plataforma:0,entregador:transit,banco:0};
  for(const c of t.caixa){
    if(!['suprimento','reembolso'].includes(c.tipo))balance[c.origem]-=c.valor;
    if(['suprimento','transferencia','reembolso'].includes(c.tipo))balance[c.destino]+=c.valor;
    if(['suprimento','reembolso'].includes(c.tipo))flow+=c.valor;else if(c.tipo!=='transferencia')flow-=c.valor;
  }
  for(const l of t.liquidacoes){balance.banco+=l.valor;flow+=l.valor;}
  drawer=balance.dinheiro;transit=balance.entregador;
  const diff=t.contado===null?null:t.contado-drawer;
  if(drawer<0)pending.push('Caixa esperado negativo');
  if(diff===null)pending.push('Caixa físico não contado');
  else if(diff!==0&&!t.justificativa)pending.push('Justificar diferença de caixa');
  if(transit!==0)pending.push('Dinheiro em trânsito com entregadores');
  // Índices efêmeros. Preservar a ordem dos eventos para escolher a última taxa.
  const cashById=new Map(),feesByLot=new Map(),paidByLot=new Map();
  const lot=(turn,channel,method)=>JSON.stringify([turn,channel,method]);
  for(const shift of db.turnos){
    for(const movement of shift.caixa){
      if(!movement.referencia)continue;
      if(!cashById.has(movement.referencia))cashById.set(movement.referencia,[]);
      cashById.get(movement.referencia).push(movement);
    }
    for(const a of shift.ajustes_taxa||[])feesByLot.set(lot(a.origem,a.canal,a.meio),a);
    for(const entry of shift.liquidacoes){
      const key=lot(entry.origem,entry.canal,entry.meio);
      paidByLot.set(key,(paidByLot.get(key)||0)+(entry.alocado??entry.valor));
    }
  }
  const courierAccounts=db.turnos.flatMap(origin=>origin.entregas.map(e=>{
    const recebidos=e.custodia||0;
    const transfers=cashById.get(e.id)||[];
    const suprimentos=transfers.filter(c=>c.tipo==='transferencia'&&c.destino==='entregador').reduce((sum,c)=>sum+c.valor,0);
    const accounted=transfers.filter(c=>c.origem==='entregador').reduce((sum,c)=>sum+c.valor,0);
    return {id:e.id,data:origin.data,nome:e.nome,recebidos,suprimentos,prestado:accounted,saldo:recebidos+suprimentos-accounted};
  }));
  if(t.entregas.reduce((sum,e)=>sum+(e.custodia||0),0)!==sum('entregador'))pending.push('Dinheiro das vendas com entregadores não coincide com a distribuição individual');
  if(t.liquidacoes.some(l=>l.diferenca))pending.push('Repasse com divergência registrada');
  const received=t.liquidacoes.reduce((s,l)=>s+l.valor,0)+sum('dinheiro')+sum('pix')+sum('entregador');
  const receivables=db.turnos.flatMap(origin=>Object.entries(origin.vendas).filter(([,v])=>v.status==='confirmado').flatMap(([name,v])=>['cartao','plataforma'].map(meio=>{
    const adjustment=feesByLot.get(lot(origin.id,name,meio));
    const previsto=(meio==='cartao'?v.cartao:v.plataforma)-(adjustment?.taxa_real??(meio==='cartao'?v.taxa_pagamento:v.taxa));
    const baixado=paidByLot.get(lot(origin.id,name,meio))||0;
    return {turno_id:origin.id,data:origin.data,canal:name,meio,previsto,baixado,saldo:previsto-baixado};
  }))).filter(x=>x.previsto>0);
  const payables=db.turnos.flatMap(origin=>[...origin.despesas,...origin.entregas].map(e=>({id:e.id,data:origin.data,nome:e.nome,vencimento:e.vencimento||null,documento:e.documento,fornecedor:e.fornecedor,valor:e.valor,saldo:e.valor-(cashById.get(e.id)||[]).reduce((s,c)=>s+(c.tipo==='pagamento'?c.valor:c.tipo==='reembolso'?-c.valor:0),0)})));
  const teamRows=[...t.despesas.filter(e=>e.origem==='equipe').map(e=>({...e,papel:'Funcionário',colecao:'despesas'})),...t.entregas.map(e=>({...e,papel:'Motoboy',colecao:'entregas'}))].map(e=>{
    const pago=(cashById.get(e.id)||[]).filter(c=>c.tipo==='pagamento').reduce((s,c)=>s+c.valor,0);
    return {...e,pago,saldo:e.valor-pago};
  });
  const staffCost=t.despesas.filter(e=>e.origem==='equipe').reduce((s,e)=>s+e.valor,0);
  const teamCost=staffCost+deliveryCost;
  const custo_funcionar=cmv===null||t.fixos===null?null:cmv+variaveis+t.fixos+expenseTotal('operacional')+expenseTotal('financeira')+sum('tributo');
  const repeated=db.turnos.filter(x=>x.id!==t.id&&x.data===t.data).flatMap(x=>[...x.despesas,...x.entregas]);
  const teamWarnings=teamRows.filter(e=>e.diaria>0&&repeated.some(p=>p.diaria>0&&((e.pessoa_id&&p.pessoa_id===e.pessoa_id)||(e.entregador_id&&e.entregador_id===p.entregador_id)))).map(e=>'Conferir diária em mais de um turno nesta data: '+e.nome);
  return {mix:t.mix||null,bruto,liquido,cmv,medido:measured,consumo_registrado:known,estimativa:t.estimativa,coverage:{count:reliable.length,total:ingredients.length},complete,loss,fees,deliveryCost,staffCost,teamCost,teamRows,teamWarnings,custo_funcionar,variaveis,margem,fixos:t.fixos,operacional,final,drawer,contado:t.contado,diff,transit,flow,received,courierAccounts,receivables,payables,receber:receivables.reduce((s,r)=>s+r.saldo,0),pagar:payables.reduce((s,r)=>s+r.saldo,0),balance,pending:[...new Set(pending)],sources,composition:{vendas:t.vendas,despesas:t.despesas,entregas:t.entregas,caixa:t.caixa,liquidacoes:t.liquidacoes,ajustes_taxa:t.ajustes_taxa||[]}};
}
// O razão completo permanece em cada turno de origem. Um novo fechamento
// conserva contas em aberto e os títulos envolvidos no próprio expediente.
function closingSnapshot(summary,shift){
  const touched=new Set([...shift.despesas,...shift.entregas].map(entry=>entry.id));
  for(const c of shift.caixa)if(c.referencia)touched.add(c.referencia);
  const touchedLots=new Set([...shift.liquidacoes,...(shift.ajustes_taxa||[])]
    .map(e=>JSON.stringify([e.origem,e.canal,e.meio])));
  const keepAccount=e=>e.saldo!==0||touched.has(e.id);
  return structuredClone({...summary,
    payables:summary.payables.filter(keepAccount),
    courierAccounts:summary.courierAccounts.filter(keepAccount),
    receivables:summary.receivables.filter(e=>e.saldo!==0||e.turno_id===shift.id||
      touchedLots.has(JSON.stringify([e.turno_id,e.canal,e.meio])))
  });
}
function close(body,actor,id){
  allow(actor);const db=data(),t=getTurn(db,id);
  if(t.status==='publicado') return t.fechamentos.at(-1);
  checkRevision(body);
  check(t.revisao_conferida===currentRevision(),'Salve a conferência novamente após a última alteração.',409);
  const summary=calculate(t,db);
  if(summary.pending.length){allow(actor,['gestor']);check(body.provisorio===true,'Existem pendências. Solicite publicação provisória ao gestor.');label(body.motivo,'Motivo do fechamento provisório');}
  const revision={id:randomUUID(),versao:t.fechamentos.length+1,at:iso(),actor:actor.id,nome:actor.nome,provisorio:summary.pending.length>0,motivo:String(body.motivo||''),resultado:closingSnapshot(summary,t)};
  t.fechamentos.push(revision);t.fechado_em=revision.at;t.status='publicado';save(db,actor,'fechar',id);return revision;
}
function reopen(body,actor,id){
  allow(actor,['gestor']);const db=data(),t=getTurn(db,id);check(t.status==='publicado','Turno ainda aberto.');
  check(!db.turnos.some(x=>x.id!==id&&x.aberto_em>t.aberto_em),'Existem turnos posteriores. A correção exige análise de impacto cronológica.');
  check(!storage.listarMovimentos().some(m=>m.data>t.fechado_em&&m.turno_id!==id),'Há movimentos posteriores. Corrija pelo próximo turno com referência ao original.');
  t.status='aberto';t.reaberturas||=[];t.reaberturas.push({at:iso(),actor:actor.id,motivo:label(body.motivo,'Motivo')});delete t.fechado_em;
  save(db,actor,'reabrir',id);return t;
}
function overview(actor){
  allow(actor,['gestor','fechador','cozinha']);const db=data();
  const t=db.turnos.find(t=>t.status==='aberto')||db.turnos.at(-1)||null;
  const results=db.turnos.filter(x=>x.status==='publicado'&&x.fechamentos.length).map(x=>{const revision=x.fechamentos.at(-1);return {...revision,id:x.id,fechamento_id:revision.id,data:x.data,nome:x.nome,responsavel:revision.nome,revisoes:x.fechamentos.slice(0,-1)};});
  const ingredientes=storage.listarIngredientes().map(({id,nome,unidade_base,estoque_atual,embalagem,receita,custo_base,categoria,estoque_minimo})=>
    ({id,nome,unidade_base,estoque_atual,embalagem,receita:!!receita,categoria,estoque_minimo,...(actor.role==='cozinha'?{}:{custo_base})}));
  if(actor.role==='cozinha')return {ingredientes,turno:t?{id:t.id,data:t.data,nome:t.nome,status:t.status}:null,modelos:db.modelos.filter(physicalOnly),folhas:db.folhas.filter(f=>f.turno_id===t?.id&&physicalOnly(f.modelo)),ator:actor};
  const fichas=actor.role==='gestor'?storage.listarFichas().map(({cmv_cache,...f})=>f):[];
  return {ingredientes,fichas,pessoas:db.pessoas,fornecedores:storage.listarFornecedores(),estoque:actor.role==='gestor'?estoque.panorama():undefined,turno:t,fixos_mensais:db.fixos_mensais||{},entregadores:db.entregadores,modelos:db.modelos,folhas:db.folhas.filter(f=>f.turno_id===t?.id),canais:db.canais,categorias:db.categorias,resultado:t?(t.status==='publicado'?t.fechamentos.at(-1).resultado:calculate(t,db)):null,historico:results,auditoria:actor.role==='gestor'?(db.audit||[]).slice(-100).reverse():undefined,ator:actor};
}
module.exports={person,teamService,closingSnapshot,mix,inventory,voidFinance,receive,returnPurchase,stockException,cancelSheet,open,template,generate,draft,publishSheet,rectifySheet,config,channel,expense,delivery,cash,settle,review,close,reopen,overview,money,quantity,calculate};

