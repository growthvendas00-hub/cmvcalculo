'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomBytes}=require('node:crypto');
for(const key of ['STUDIO_REDIS_URL','STUDIO_REDIS_TOKEN','VERCEL_ENV','VERCEL','KV_REST_API_URL','KV_REST_API_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN'])delete process.env[key];
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-isolamento-'));
process.env.CMV_DATA_DIR=dir;
const code=process.env.STUDIO_SETUP_CODE=randomBytes(24).toString('hex');
const app=require('../src/server');
let server,base,admin;
test.before(async()=>{
  server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  base='http://127.0.0.1:'+server.address().port+'/api';
});
test.after(async()=>{
  await new Promise(resolve=>server.close(resolve));
  fs.rmSync(dir,{recursive:true,force:true});
});
async function send(path,body,cookie=admin,method=body?'POST':'GET',key){
  const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:JSON.stringify(body)});
  return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
test('fechamento conserva saldos em aberto, liquidações e títulos do dia sem copiar baixas antigas',()=>{
  const {closingSnapshot}=require('../src/core/operacao');
  const original={pagar:10,receber:20,payables:[{id:'old',saldo:0},{id:'unpaid',saldo:10},{id:'today',saldo:0},{id:'paid',saldo:0}],
    courierAccounts:[{id:'driver',saldo:2},{id:'other',saldo:0}],
    receivables:[{turno_id:'old',saldo:0},{turno_id:'open',saldo:20},{turno_id:'paid',canal:'Canal',meio:'cartao',saldo:0}]};
  const copy=closingSnapshot(original,{id:'turno',despesas:[{id:'today'}],entregas:[],caixa:[{referencia:'paid'}],
    liquidacoes:[{origem:'paid',canal:'Canal',meio:'cartao'}]});
  assert.deepEqual(copy.payables.map(e=>e.id),['unpaid','today','paid']);
  assert.deepEqual(copy.receivables.map(e=>e.turno_id),['open','paid']);
  assert.equal(copy.courierAccounts.length,1);
  assert.equal(copy.receber,20);assert.equal(copy.pagar,10);
  assert.equal(original.payables.length,4);
});
const status=async()=> (await send('/operacao/')).data;
test('ativação protegida, único gestor e tela pública sem segredo',async()=>{
  const report=await send('/auth/status');
  assert.equal(report.data.setupProtegido,true);
  assert.ok(!JSON.stringify(report.data).includes(code));
  const setup={senha:randomBytes(12).toString('hex')};
  assert.equal((await send('/operacao/')).status,401);
  assert.equal((await send('/auth/setup',setup)).status,403);
  assert.equal((await send('/auth/setup',{...setup,codigo:'invalido'})).status,403);
  const done=await send('/auth/setup',{...setup,codigo:code});
  assert.equal(done.status,200);admin=done.cookie;
  assert.equal((await send('/auth/setup',{...setup,codigo:code})).status,409);
  const snapshot=fs.readFileSync(path.join(dir,'state.json'),'utf8');
  assert.ok(!snapshot.includes(code)&&!snapshot.includes(setup.senha));
});
test('cozinha não lê custos, nem gera ou altera uma folha financeira por ID. Desativação revoga sessão',async()=>{
  const access={nome:'Equipe A',role:'cozinha',senha:randomBytes(12).toString('hex')};
  const user=await send('/auth/usuarios',access);
  const {cookie}=await send('/auth/login',access);
  const turn=(await send('/operacao/turnos',{nome:'Noite',data:'2026-12-21',fundo:10})).data;
  const model=(await send('/operacao/modelos',{nome:'Contas',linhas:[{tipo:'despesa',nome:'Frete'}]})).data;
  const payload={modelo_id:model.id,turno_id:turn.id};
  const sheet=(await send('/operacao/folhas',payload)).data;
  assert.equal((await send('/ingredientes',undefined,cookie)).status,403);
  const view=(await send('/operacao/',undefined,cookie)).data;
  assert.deepEqual(view.modelos,[]);assert.deepEqual(view.folhas,[]);assert.equal(view.resultado,undefined);
  assert.equal((await send('/operacao/folhas',payload,cookie)).status,403);
  assert.equal((await send('/operacao/folhas/'+sheet.id,{versao:0},cookie,'PUT')).status,403);
  assert.equal((await send('/auth/usuarios/'+user.data.id,{},admin,'DELETE')).status,200);
  assert.equal((await send('/operacao/',undefined,cookie)).status,401);
  assert.equal((await send('/BACKUP/restaurar/',{})).status,409);
  assert.equal((await send('/Estoque/movimento/',{})).status,409);
});
test('nota repetida, inclusive caixa e espaços, não duplica saldo. Compra sem vínculo é recusada',async()=>{
  const item=(await send('/ingredientes/pendente',{nome:'Pão',unidade_base:'un'})).data.ingrediente;
  const route='/operacao/turnos/'+(await status()).turno.id;
  const input={ingrediente_id:item.id,quantidade:'10',valor:'20',unidade:'un',documento:'NF 12',fornecedor:'Teste'};
  assert.equal((await send(route+'/recebimentos',{...input,vencimento:'2026-02-30'})).status,400);
  assert.equal((await status()).ingredientes[0].estoque_atual||0,0);
  input.vencimento='2026-12-22';
  const first=await send(route+'/recebimentos',input,admin,'POST','repetir-compra');
  assert.equal((await status()).resultado.payables[0].vencimento,input.vencimento);
  assert.equal(first.status,200);
  assert.equal((await send(route+'/recebimentos',input,admin,'POST','repetir-compra')).data.id,first.data.id);
  assert.equal((await send(route+'/recebimentos',{...input,documento:'nf   12',fornecedor:' TESTE '})).status,409);
  assert.equal((await send(route+'/despesas',{tipo:'compra',categoria:'Outros',nome:'Compra',valor:10})).status,400);
  assert.equal((await status()).ingredientes[0].estoque_atual,10);
});
test('duas sessões, publicação bloqueada, reabertura e republicação deixam uma revisão vigente',async()=>{
  const view=await status(),route='/operacao/turnos/'+view.turno.id;
  const review=revisao=>send(route+'/conferencia',{revisao},admin,'PUT');
  const close=revisao=>send(route+'/fechar',{revisao,provisorio:true,motivo:'Cobertura incompleta'});
  assert.equal((await review(view.revisao)).status,200);
  const confirmed=(await status()).revisao;
  assert.equal((await send(route+'/despesas',{tipo:'variavel',nome:'Extra',categoria:'Outros',valor:'10'})).status,200);
  assert.equal((await close(confirmed)).status,409);
  assert.equal((await review(confirmed)).status,409);
  assert.equal((await close((await status()).revisao)).status,409);
  await review((await status()).revisao);
  assert.equal((await close((await status()).revisao)).status,200);
  assert.equal((await status()).historico.length,1);
  assert.equal((await send('/operacao/turnos',{nome:' noite ',data:view.turno.data,fundo:10})).status,409);
  assert.equal((await send(route+'/reabrir',{motivo:'Nova conferência'})).status,200);
  assert.equal((await status()).historico.length,0);
  await review((await status()).revisao);
  assert.equal((await close((await status()).revisao)).status,200);
  const history=(await status()).historico;
  assert.equal(history.length,1);assert.equal(history[0].revisoes.length,1);
});
