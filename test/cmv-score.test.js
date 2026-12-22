'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const score=require('../public/js/cmv-score');
const custos=require('../public/js/custos');
test('faixas usam a meta, os limites exatos e pontos percentuais',()=>{
  for(const [percentual,classe,value] of [[25,'saudavel',100],[30,'saudavel',100],[30.01,'atencao',99],[35,'atencao',85],[35.01,'alerta',85],[40,'alerta',75],[100,'alerta',0],[120,'alerta',0]]){
    const s=score.avaliar({percentual});assert.equal(s.classe,classe);assert.equal(s.score,value);
  }
  assert.equal(score.avaliar({percentual:36,meta:36}).classe,'saudavel');
  assert.equal(score.avaliar({percentual:41,meta:36}).classe,'atencao');
  assert.equal(score.avaliar({percentual:41.01,meta:36}).classe,'alerta');
  assert.equal(score.avaliar({percentual:30.004}).classe,'saudavel');
  assert.equal(score.avaliar({percentual:40}).gap,10);
});
test('dados ausentes, custo zero, meta inválida e cobertura parcial não recebem aprovação',()=>{
  for(const input of [{},{percentual:0},{percentual:-1},{percentual:NaN},{percentual:Infinity},{percentual:30,meta:0},{percentual:30,meta:100},{percentual:30,meta:'30'},{percentual:30,completo:false}]){
    assert.equal(score.avaliar(input).valido,false);
    assert.equal(score.avaliar(input).score,null);
  }
  assert.equal(score.avaliar({percentual:10}).baixo,true);
  assert.match(score.html(score.avaliar({percentual:10})),/custos e porções/);
});
test('preço para meta arredonda para cima e não altera valores da simulação',()=>{
  const s=score.avaliar({percentual:40,custo:10,meta:30});
  assert.equal(s.preco_meta,33.34);
  const d={preco:2000,desconto:200,insumos:450,embalagem:50,extras:900,fixos:100,taxa:3000,imposto:0,meta:3000,margem:2500,unidades:1};
  const snapshot=structuredClone(d),v=custos.simular(d);
  assert.equal(v.percentual,500*100/1800);
  assert.equal(score.avaliar({percentual:v.percentual}).classe,'saudavel');
  assert.ok(v.contribuicao<0);
  assert.deepEqual(d,snapshot);
});

// API e persistência em pasta descartável. Nenhuma conexão com a produção.
for(const k of ['STUDIO_REDIS_URL','STUDIO_REDIS_TOKEN','STUDIO_SETUP_CODE','VERCEL_ENV','VERCEL','KV_REST_API_URL','KV_REST_API_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN'])delete process.env[k];
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-score-'));
process.env.CMV_DATA_DIR=dir;
const app=require('../src/server');
test('meta por produto persiste, valida e não muda o custo ou a confirmação',async()=>{
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port+'/api';let cookie;
  const api=async(method,route,body)=>{
    const response=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
    if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];
    return {status:response.status,body:await response.json()};
  };
  try{
    assert.equal((await api('POST','/auth/setup',{senha:'teste-score-local'})).status,200);
    const item=(await api('POST','/ingredientes/pendente',{nome:'Item de teste',unidade_base:'un'})).body.ingrediente;
    const tx=require('../src/core/transaction'),storage=require('../src/core/storage');
    await tx.run(()=>{const i=storage.buscarIngredientePorId(item.id);i.custo_base=10;storage.salvarIngrediente(i);});
    const body={nome:'Produto teste',preco_venda:25,custo_embalagem:0,ingredientes:[{ingrediente_id:item.id,quantidade:1,fator_correcao:1}],meta_cmv:40};
    for(const invalid of [0,-1,100,'',null]){
      if(invalid===null)continue;
      assert.equal((await api('POST','/fichas',{...body,meta_cmv:invalid})).status,400);
    }
    const saved=await api('POST','/fichas',body);assert.equal(saved.status,201);const id=saved.body.ficha.id;
    const confirmed=await api('POST','/fichas/'+id+'/confirmar',{});
    assert.equal(confirmed.body.cmv.custo_total,10);assert.equal(confirmed.body.cmv.cmv_percentual,40);
    assert.equal(confirmed.body.cmv.avaliacao.score,100);
    assert.equal((await api('GET','/fichas/'+id)).body.meta_cmv,40);
    const {meta_cmv,...legacyUpdate}=body;
    assert.equal((await api('PUT','/fichas/'+id,legacyUpdate)).body.ficha.meta_cmv,40);
    assert.equal((await api('POST','/fichas/'+id+'/confirmar',{})).status,200);
    assert.equal((await api('GET','/relatorio')).body.relatorio[0].cmv.avaliacao.meta,40);
    assert.equal((await api('GET','/fichas')).body[0].cmv_cache.avaliacao.meta,40);
  }finally{await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}
});
