'use strict';
for(const key of ['STUDIO_REDIS_URL','STUDIO_REDIS_TOKEN','STUDIO_SETUP_CODE','VERCEL_ENV'])delete process.env[key];
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-teste-'));
process.env.CMV_DATA_DIR=dir;
delete process.env.VERCEL;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
const tx=require('../src/core/transaction');
const storage=require('../src/core/storage');
const units=require('../src/core/units');
const estoque=require('../src/core/estoque');
const cmv=require('../src/core/cmv');
const preparos=require('../src/core/preparos');
const op=require('../src/core/operacao');
const backup=require('../src/core/backup');
const app=require('../src/server');
const manager={id:'gestor',nome:'Gestor',role:'gestor'};
const kitchen={id:'k',nome:'Cozinha',role:'cozinha'};
const day='2026-12-17';
let server,url,cookie;
test.before(async()=>{
  server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.on('listening',resolve));
  url='http://127.0.0.1:'+server.address().port+'/api';
});
test.after(async()=>{await new Promise(resolve=>server.close(resolve));fs.rmSync(dir,{recursive:true,force:true});});
async function http(method,relative,body,key,auth=cookie){
  const r=await fetch(url+relative,{method,headers:{'Content-Type':'application/json',...(auth?{Cookie:auth}:{}),...(key?{'Idempotency-Key':key}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
function seed(){
  storage.salvarIngrediente({id:'pao',nome:'Pão',unidade_base:'un',estoque_atual:0,custo_base:2});
  storage.salvarIngrediente({id:'carne',nome:'Carne',unidade_base:'g',estoque_atual:0,custo_base:0.02});
}
test('caracterização: unidades, embalagem e ficha',async()=>{
  assert.equal(units.converterParaBase(2,'emb','g',{nome:'lata',conteudo:340,unidade:'g'}),680);
  assert.equal(units.converterParaBase(1,'emb','g',{conteudo:1,unidade:'L'}),null);
  await tx.run(()=>{seed();const r=cmv.calcularCMV({ingredientes:[{ingrediente_id:'pao',quantidade:1},{ingrediente_id:'carne',quantidade:100}],preco_venda:20,custo_embalagem:1});assert.equal(r.custo_total,5);assert.equal(r.cmv_percentual,25);});
});
test('saída excessiva e contagem inválida não alteram saldo',async()=>{
  await tx.run(()=>{
    estoque.aplicarMovimento({ingrediente_id:'pao',tipo:'entrada',quantidade:2,unidade:'un'});
    assert.ok(estoque.aplicarMovimento({ingrediente_id:'pao',tipo:'saida',quantidade:5,unidade:'un'}).erro);
    const n=storage.listarMovimentos().length;
    assert.ok(estoque.registrarContagem({itens:[{ingrediente_id:'pao',contado:7,unidade:'un'},{ingrediente_id:'carne',contado:1,unidade:'L'}]}).erro);
    assert.equal(storage.buscarIngredientePorId('pao').estoque_atual,2);
    assert.equal(storage.listarMovimentos().length,n);
    assert.ok(estoque.registrarContagem({itens:[{ingrediente_id:'pao',contado:'',unidade:'un'}]}).erro);
  });
});
test('transação rejeitada e concorrência não perdem gravação',async()=>{
  await assert.rejects(tx.run(()=>{storage.salvarIngrediente({id:'x',nome:'X'});throw Error('falha');}));
  await tx.run(()=>assert.equal(storage.buscarIngredientePorId('x'),null));
  let release;const gate=new Promise(r=>release=r);
  const first=tx.run(async()=>{storage.salvarIngrediente({id:'x',nome:'X'});await gate;});
  await new Promise(r=>setImmediate(r));
  await tx.run(()=>storage.salvarIngrediente({id:'y',nome:'Y'}));
  release();await assert.rejects(first,/outra sessão|concorrente/);
  await tx.run(()=>{assert.equal(storage.buscarIngredientePorId('x'),null);assert.equal(storage.buscarIngredientePorId('y').nome,'Y');storage.deletarIngrediente('y');});
});
test('produção valida saldo e transfere custo em vez de consumir duas vezes',async()=>{
  await tx.run(()=>{
    const recipe={itens:[{ingrediente_id:'carne',quantidade:100}],rendimento_base:80};
    const p={id:'preparo',nome:'Preparo',unidade_base:'g',estoque_atual:0,custo_base:0.025,receita:recipe};
    storage.salvarIngrediente(p);assert.ok(preparos.registrarProducao(p,1).erro);
    estoque.aplicarMovimento({ingrediente_id:'carne',tipo:'entrada',quantidade:100,unidade:'g'});
    const r=preparos.registrarProducao(p,1);assert.equal(r.baixas.length,1);assert.equal(r.ingrediente.estoque_atual,80);
    assert.equal(r.entrada.natureza,'transformacao');
    estoque.aplicarMovimento({ingrediente_id:'preparo',tipo:'saida',quantidade:40,unidade:'g'});
    assert.equal(storage.buscarIngredientePorId('preparo').estoque_atual,40);
  });
});
test('API: login, papéis e duplicidade de comando',async()=>{
  const setup=await http('POST','/auth/setup',{senha:'senha-ficticia-123'},undefined,null);
  assert.equal(setup.status,200);cookie=setup.cookie;
  const user=await http('POST','/auth/usuarios',{nome:'Cozinheiro',role:'cozinha',senha:'cozinha-ficticia'});
  assert.equal(user.status,201);
  const login=await http('POST','/auth/login',{nome:'Cozinheiro',senha:'cozinha-ficticia'},undefined,null);
  assert.equal(login.status,200);
  assert.equal((await http('POST','/operacao/turnos',{data:day,fundo:'100'},undefined,login.cookie)).status,403);
  assert.equal((await http('GET','/backup/exportar',undefined,undefined,login.cookie)).status,403);
  const body={data:day,nome:'Noite',fundo:'100'};
  const a=await http('POST','/operacao/turnos',body,'abrir-turno-1');
  const b=await http('POST','/operacao/turnos',body,'abrir-turno-1');
  assert.equal(a.status,200);assert.equal(b.body.id,a.body.id);
  assert.equal((await http('POST','/operacao/turnos',{...body,fundo:'200'},'abrir-turno-1')).status,409);
});
let turnId, sheetId;
test('turno integrado: folha, compra a prazo, vendas, entrega, caixa, publicação',async()=>{
  const state=await http('GET','/operacao/');turnId=state.body.turno.id;
  // Estoque restante do ensaio de preparo é contado na abertura.
  const template=await http('POST','/operacao/modelos',{nome:'Abertura',linhas:[{tipo:'abertura',ingrediente_id:'pao',unidade:'un'},{tipo:'abertura',ingrediente_id:'carne',unidade:'g'},{tipo:'abertura',ingrediente_id:'preparo',unidade:'g'}]});
  assert.equal(template.status,200);
  const gen=await http('POST','/operacao/folhas',{turno_id:turnId,modelo_id:template.body.id});
  const vals=Object.fromEntries(gen.body.modelo.linhas.map((r,i)=>[r.id,{status:'confirmado',valor:['2','0','40'][i]}]));
  const draft=await http('PUT','/operacao/folhas/'+gen.body.id,{versao:0,valores:vals});assert.equal(draft.status,200);
  assert.equal((await http('POST','/operacao/folhas/'+gen.body.id+'/publicar',{versao:draft.body.versao})).status,200);
  const purchase=await http('POST','/operacao/turnos/'+turnId+'/recebimentos',{ingrediente_id:'pao',quantidade:'8',unidade:'un',valor:'16',fornecedor:'Fornecedor teste',documento:'N-1',pago:false});
  assert.equal(purchase.status,200);
  const end=await http('POST','/operacao/modelos',{nome:'Fim',linhas:[{tipo:'perda',ingrediente_id:'pao',unidade:'un'},{tipo:'contagem',ingrediente_id:'pao',unidade:'un'},{tipo:'contagem',ingrediente_id:'carne',unidade:'g'},{tipo:'contagem',ingrediente_id:'preparo',unidade:'g'}]});
  const f=await http('POST','/operacao/folhas',{turno_id:turnId,modelo_id:end.body.id});sheetId=f.body.id;
  const empty=await http('POST','/operacao/folhas/'+sheetId+'/publicar',{versao:0});assert.equal(empty.status,400);
  const values=Object.fromEntries(f.body.modelo.linhas.map((r,i)=>[r.id,{status:'confirmado',valor:['1','4','0','40'][i],motivo:'teste'}]));
  const d=await http('PUT','/operacao/folhas/'+sheetId,{versao:0,valores:values});assert.equal(d.status,200);
  assert.equal((await http('POST','/operacao/folhas/'+sheetId+'/publicar',{versao:d.body.versao})).status,200);
  assert.equal((await http('POST','/operacao/folhas/'+sheetId+'/publicar',{versao:d.body.versao})).status,200);
  await tx.run(()=>assert.equal(storage.buscarIngredientePorId('pao').estoque_atual,4));
  const route='/operacao/turnos/'+turnId;
  const sale={status:'confirmado',fonte:'relatório teste',exclusivo:true,zeros_confirmados:true,bruto:'100',desconto:'5',estorno:'5',taxa:'10',tributo:'5',dinheiro:'30',pix:'20',plataforma:'40'};
  assert.equal((await http('PUT',route+'/vendas/'+encodeURIComponent('Anota Aí'),sale)).status,200);
  for(const ch of ['iFood','Chef Mio'])assert.equal((await http('PUT',route+'/vendas/'+encodeURIComponent(ch),{status:'sem_movimento',fonte:'zero confirmado'})).status,200);
  const del=await http('POST',route+'/entregas',{nome:'Moto teste',corridas:'3',por_corrida:'5',diaria:'5'});assert.equal(del.body.valor,2000);
  assert.equal((await http('POST',route+'/caixa',{tipo:'pagamento',origem:'dinheiro',referencia:del.body.id,valor:'10',motivo:'Adiantamento'})).status,200);
  assert.equal((await http('POST',route+'/caixa',{tipo:'retirada',origem:'dinheiro',valor:'20',motivo:'Sangria'})).status,200);
  const revision=(await http('GET','/operacao/')).body.revisao;
  const review=await http('PUT',route+'/conferencia',{revisao:revision,contado:'100',fixos:'5',estoque_completo:true,despesas_conferidas:true,entregas_conferidas:true,despesa_financeira_confirmada:true});assert.equal(review.status,200);
  const view=(await http('GET','/operacao/')).body.resultado;
  assert.equal(view.bruto,10000);assert.equal(view.liquido,8500);assert.equal(view.medido,1200);assert.equal(view.loss,200);assert.equal(view.cmv,1200);assert.equal(view.variaveis,3000);assert.equal(view.margem,4300);assert.equal(view.operacional,3800);assert.equal(view.drawer,10000);assert.equal(view.diff,0);assert.equal(view.receber,3000);assert.equal(view.pagar,2600);
  const closing=await http('POST',route+'/fechar',{revisao:revision+1});assert.equal(closing.status,200);assert.equal(closing.body.provisorio,false);assert.equal(closing.body.resultado.operacional,3800);
  assert.equal((await http('POST',route+'/fechar',{})).body.id,closing.body.id);
  assert.equal((await http('POST',route+'/despesas',{nome:'Tardia',categoria:'Outros',tipo:'variavel',valor:'1'})).status,409);
});
test('repasse parcial em turno seguinte mantém resultado histórico e saldo a receber',async()=>{
  const opened=await http('POST','/operacao/turnos',{data:'2026-12-18',nome:'Noite',fundo:'0'});
  const route='/operacao/turnos/'+opened.body.id;
  const settlement=await http('POST',route+'/liquidacoes',{origem:turnId,canal:'Anota Aí',meio:'plataforma',valor:'20',referencia:'extrato n1'});
  assert.equal(settlement.status,200);
  const view=(await http('GET','/operacao/')).body;
  assert.equal(view.resultado.receber,1000);assert.equal(view.resultado.flow,2000);
  assert.equal(view.historico[0].resultado.operacional,3800);assert.equal(view.historico[0].nome,'Noite');assert.equal(view.historico[0].id,turnId);
  assert.equal((await http('POST','/operacao/turnos/'+turnId+'/reabrir',{motivo:'Teste'})).status,400);
});
test('exportação verificável, backup inválido recusado e restauração ensaiada',async()=>{
  const packet=(await http('GET','/backup/exportar')).body;
  assert.equal((await http('POST','/backup/restaurar',packet)).status,409);
  const {turno,revisao}= (await http('GET','/operacao/')).body;
  const base='/operacao/turnos/'+turno.id;
  assert.equal((await http('PUT',base+'/conferencia',{revisao})).status,200);
  assert.equal((await http('POST',base+'/fechar',{revisao:revisao+1,provisorio:true,motivo:'Teste de restauração'})).status,200);
  assert.equal(packet.versao,2);assert.ok(packet.checksum);assert.equal(packet.dados.settings,undefined);
  const bad=structuredClone(packet);bad.dados.ingredientes=[];
  assert.equal((await http('POST','/backup/restaurar',bad)).status,400);
  const ok=await http('POST','/backup/restaurar',packet);assert.equal(ok.status,200);assert.ok(ok.body.backup_anterior);
  const reloaded=(await http('GET','/operacao/')).body;assert.equal(reloaded.historico[0].resultado.operacional,3800);
});


test('lote parcialmente inválido, retificação rastreável, conflito de rascunho',async()=>{
  const state=(await http('GET','/operacao/')).body,id=state.turno.id;
  const m=(await http('POST','/operacao/modelos',{nome:'Teste de retificação',frequencia:'periodica',linhas:[{tipo:'abertura',ingrediente_id:'pao',unidade:'un'},{tipo:'perda',ingrediente_id:'carne',unidade:'g'}]})).body;
  const f=(await http('POST','/operacao/folhas',{turno_id:id,modelo_id:m.id})).body;
  const make=(first,second)=>Object.fromEntries(f.modelo.linhas.map((r,i)=>[r.id,{status:'confirmado',valor:i?second:first}]));
  const a=await http('PUT','/operacao/folhas/'+f.id,{versao:0,valores:make('0','1000')});assert.equal(a.status,200);
  assert.equal((await http('PUT','/operacao/folhas/'+f.id,{versao:0,valores:make('4','0')})).status,409);
  const failed=await http('POST','/operacao/folhas/'+f.id+'/publicar',{versao:a.body.versao});assert.equal(failed.status,400);
  await tx.run(()=>assert.equal(storage.buscarIngredientePorId('pao').estoque_atual,4));
  const b=await http('PUT','/operacao/folhas/'+f.id,{versao:a.body.versao,valores:make('4','0')});
  const published=await http('POST','/operacao/folhas/'+f.id+'/publicar',{versao:b.body.versao});assert.equal(published.status,200);
  const correction=await http('POST','/operacao/folhas/'+f.id+'/retificar',{motivo:'Erro de leitura'});
  assert.equal(correction.status,200);assert.equal(correction.body.publicacoes[0].retificacao.motivo,'Erro de leitura');
  const corrected=await http('PUT','/operacao/folhas/'+f.id,{versao:correction.body.versao,valores:make('3','0')});
  const republished=await http('POST','/operacao/folhas/'+f.id+'/publicar',{versao:corrected.body.versao});
  assert.equal(republished.status,200);assert.equal(republished.body.publicacoes.length,2);
  await tx.run(()=>assert.equal(storage.buscarIngredientePorId('pao').estoque_atual,3));
});
test('taxa efetiva substitui valor e diferença de repasse permanece explícita',async()=>{
  const t=(await http('GET','/operacao/')).body.turno;
  const result=await http('POST','/operacao/turnos/'+t.id+'/liquidacoes',{origem:turnId,canal:'Anota Aí',meio:'plataforma',valor:'7',alocado:'8',taxa_real:'12',motivo_taxa:'Extrato final',motivo:'Diferença em análise',referencia:'Extrato 2'});
  assert.equal(result.status,200);assert.equal(result.body.diferenca,-100);
  const state=(await http('GET','/operacao/')).body;
  assert.equal(state.resultado.receber,0);assert.equal(state.resultado.fees,200);
  assert.ok(state.resultado.pending.includes('Repasse com divergência registrada'));
  assert.equal(state.historico[0].resultado.fees,1000);
  const base='/operacao/turnos/'+t.id;
  assert.equal((await http('PUT',base+'/conferencia',{revisao:state.revisao})).status,200);
  const resultClose=await http('POST',base+'/fechar',{revisao:state.revisao+1});
  assert.equal(resultClose.status,400);
});
test('falha de persistência não retorna confirmação e estado corrompido bloqueia escrita',async()=>{
  const t=(await http('GET','/operacao/')).body.turno;
  const file=path.join(dir,'.writer.lock');
  fs.writeFileSync(file,'simulação');
  try {
    const r=await http('POST','/operacao/turnos/'+t.id+'/despesas',{nome:'Falha',categoria:'Outros',tipo:'variavel',valor:'1'},'falha-escrita-01');
    assert.equal(r.status,409);
  }finally{fs.unlinkSync(file);}
  assert.equal((await http('GET','/operacao/')).body.turno.despesas.some(e=>e.nome==='Falha'),false);
  const stateFile=path.join(dir,'state.json'),valid=fs.readFileSync(stateFile);
  fs.writeFileSync(stateFile,'corrompido');
  try {assert.equal((await http('GET','/operacao/')).status,503);}
  finally{fs.writeFileSync(stateFile,valid);}
});

test('custo médio mantém centavos após várias baixas fracionadas',async()=>{
  await tx.run(()=>{
    storage.salvarIngrediente({id:'centavos',nome:'Teste centavos',unidade_base:'un',estoque_atual:0,custo_base:1/3});
    const received=estoque.aplicarMovimento({ingrediente_id:'centavos',tipo:'entrada',quantidade:3,unidade:'un',valor_evento_centavos:100});
    assert.equal(received.ingrediente.estoque_valor_centavos,100);
    const moves=[1,2,3].map(()=>estoque.aplicarMovimento({ingrediente_id:'centavos',tipo:'saida',quantidade:1,unidade:'un'}));
    assert.equal(moves.reduce((sum,r)=>sum-r.movimento.valor_movimento_centavos,0),100);
    assert.equal(moves[2].ingrediente.estoque_valor_centavos,0);
  });
});
test('entregador: custódia, pagamento com retenção e transferência para caixa',async()=>{
  const turn=(await http('GET','/operacao/')).body.turno;
  const base='/operacao/turnos/'+turn.id;
  const sale=await http('PUT',base+'/vendas/'+encodeURIComponent('Chef Mio'),{status:'confirmado',fonte:'Relatório',exclusivo:true,zeros_confirmados:true,bruto:'50',entregador:'50'});
  assert.equal(sale.status,200);
  const driver=await http('POST',base+'/entregas',{nome:'Motorista custódia',corridas:'1',por_corrida:'10',custodia:'50'});
  assert.equal(driver.status,200);
  const retain=await http('POST',base+'/caixa',{tipo:'pagamento',origem:'entregador',referencia:driver.body.id,valor:'10',motivo:'Retenção autorizada'});assert.equal(retain.status,200);
  const handoff=await http('POST',base+'/caixa',{tipo:'transferencia',origem:'entregador',destino:'dinheiro',referencia:driver.body.id,valor:'40',motivo:'Prestação de contas'});assert.equal(handoff.status,200);
  const summary=(await http('GET','/operacao/')).body.resultado;
  assert.equal(summary.transit,0);assert.equal(summary.drawer,4000);
  assert.equal(summary.courierAccounts.find(c=>c.id===driver.body.id).saldo,0);
  assert.equal(summary.payables.find(c=>c.id===driver.body.id).saldo,0);
});
test('compra paga e devolução com reembolso não alteram despesa variável',async()=>{
  const turn=(await http('GET','/operacao/')).body.turno,base='/operacao/turnos/'+turn.id;
  const before=(await http('GET','/operacao/')).body.resultado;
  const bought=await http('POST',base+'/recebimentos',{ingrediente_id:'pao',quantidade:'2',unidade:'un',valor:'4',fornecedor:'Fornecedor',documento:'Reembolso teste',pago:true,conta:'dinheiro'});
  assert.equal(bought.status,200);
  const returned=await http('POST',base+'/devolucoes',{referencia:bought.body.id,quantidade:'1',unidade:'un',motivo:'Devolução conferida',conta_reembolso:'dinheiro'});
  assert.equal(returned.status,200);
  const after=(await http('GET','/operacao/')).body.resultado;
  assert.equal(after.drawer,before.drawer-200);assert.equal(after.variaveis,before.variaveis);
  assert.equal(after.payables.find(p=>p.id===bought.body.id).saldo,0);
});

test('simulador mantém rateio e comissão fora do CMV e verifica preço mínimo',()=>{
  const {simular}=require('../public/js/custos');
  const body={preco:2200,desconto:200,insumos:450,embalagem:100,extras:100,fixos:200,taxa:1500,imposto:500,meta:3000,margem:2500,unidades:10};
  const v=simular(body);
  assert.equal(v.cmv,550);assert.equal(v.percentual,27.5);
  assert.equal(v.contribuicao,950);assert.equal(v.projecao,7500);assert.equal(v.precoCMV,2034);
  assert.equal(simular({...body,margem:8000}).precoMargem,null);
  assert.throws(()=>simular({...body,desconto:2200}));
  assert.throws(()=>simular({...body,unidades:0.5}));
});
test('custo completo substitui fixos manuais, preserva o CMV e cobre a meta após despesas',()=>{
  const c=require('../public/js/custos');
  const d={preco:2200,desconto:200,insumos:450,embalagem:100,extras:100,fixos:999,taxa:1500,imposto:500,meta:3000,margem:2500,unidades:10};
  const rateio=c.ratear([300000,150000,50000],1000);
  assert.equal(rateio.porUnidade,500);
  const v=c.detalhar(d,rateio,2000);
  assert.equal(v.percentual,27.5);assert.equal(v.contribuicao,950);
  assert.equal(v.custoCompleto,1550);assert.equal(v.saldo,450);
  assert.equal(v.percentualFinal,22.5);assert.equal(v.projecao,4500);
  assert.equal(v.precoEquilibrio,1638);assert.equal(v.precoSugerido,2118);
  assert.equal(c.detalhar(d,rateio,8000).precoSugerido,null);
  assert.equal(c.simular(d).saldo,-49);
});
test('rateio valida o volume, aceita despesas opcionais e preserva a fração na projeção',()=>{
  const c=require('../public/js/custos');
  const d={preco:1000,desconto:0,insumos:500,embalagem:0,extras:0,taxa:0,imposto:0,meta:5000,margem:0,unidades:3};
  assert.equal(c.detalhar(d,c.ratear([100],3),0).projecao,1400);
  assert.equal(c.detalhar(d,c.ratear([],3),0).saldo,500);
  for(const q of [0,-1,1.2,Infinity])assert.throws(()=>c.ratear([10],q));
  assert.throws(()=>c.ratear([-1],1));
  assert.throws(()=>c.detalhar(d,c.ratear([10],1),10000));
});
test('mix preserva a ficha original, evita baixa dupla e rejeita versão vencida',async()=>{
  await tx.run(()=>{
    storage.salvarOperacao({});
    seed();
    const f={id:'ficha-mix',nome:'Smash',status:'confirmado',preco_venda:20,custo_embalagem:1,incluir_rateio:true,ingredientes:[{ingrediente_id:'pao',quantidade:1},{ingrediente_id:'carne',quantidade:150}]};
    storage.salvarFicha(f);
    const t=op.open({nome:'Mix',data:day,fundo:0},manager);
    const body={versao:0,itens:[{id:f.id,qtd:'5'}],completo:true};
    assert.throws(()=>op.mix(body,kitchen,t.id));
    assert.throws(()=>op.mix({...body,itens:[...body.itens,...body.itens]},manager,t.id));
    const n=storage.listarMovimentos().length;
    const mix=op.mix(body,manager,t.id);
    assert.equal(mix.insumos,2500);assert.equal(mix.embalagem,500);
    assert.equal(mix.itens[0].componentes[1].consumo,750);
    assert.throws(()=>op.mix(body,manager,t.id));
    storage.salvarIngrediente({...storage.buscarIngredientePorId('pao'),custo_base:4});
    const result=op.overview(manager).resultado;
    assert.equal(result.bruto,0);assert.equal(result.mix.insumos,2500);
    assert.equal(storage.listarMovimentos().length,n);assert.equal(result.complete,false);
  });
});
test('inventário avulso reaproveita rascunho e exige confirmação antes de movimentar',async()=>{
  await tx.run(()=>{
    storage.salvarOperacao({});seed();
    const t=op.open({nome:'Inventário',data:day,fundo:0},manager);
    const body={tipo:'abertura'},n=storage.listarMovimentos().length;
    const f=op.inventory(body,manager,t.id);
    assert.equal(op.inventory(body,manager,t.id).id,f.id);
    assert.equal(storage.listarMovimentos().length,n);
    assert.throws(()=>op.publishSheet(f.id,{versao:0},manager));
    assert.throws(()=>op.inventory(body,kitchen,t.id));
    assert.throws(()=>op.inventory({tipo:'producao',item:'pao'},manager,t.id));
  });
});
