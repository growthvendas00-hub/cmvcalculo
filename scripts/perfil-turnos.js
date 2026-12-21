'use strict';
// Ensaio sintético apenas do cálculo e da dimensão de um conjunto de fechamentos.
// Sem conexão de rede, sem commitar a unidade de trabalho.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {performance}=require('node:perf_hooks');
for(const key of ['STUDIO_REDIS_URL','STUDIO_REDIS_TOKEN','VERCEL_ENV','VERCEL','KV_REST_API_URL','KV_REST_API_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN'])delete process.env[key];
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-perfil-'));
process.env.CMV_DATA_DIR=dir;
const tx=require('../src/core/transaction'),op=require('../src/core/operacao');
tx.run(()=>{
  const db={turnos:[],modelos:[],folhas:[],canais:['Loja']};
  for(let n=1;n<=365;n++){
    const sale={status:'confirmado',bruto:50000,frete:0,cartao:50000,plataforma:0,taxa:0,taxa_pagamento:500};
    const shift={id:'t'+n,data:new Date(Date.UTC(2025,0,n)).toISOString().slice(0,10),nome:'Noite',fundo:0,vendas:{Loja:sale},
      despesas:[{id:'d'+n,nome:'Serviço',tipo:'variavel',valor:600}],entregas:[],fixos:0,estimativa:null,
      caixa:[{tipo:'pagamento',origem:'pix',referencia:'d'+n,valor:600}],
      liquidacoes:[{origem:'t'+n,canal:'Loja',meio:'cartao',valor:49500}],fechamentos:[]};
    db.turnos.push(shift);
    const result=op.calculate(shift,db);
    assert.equal(result.receber,0);assert.equal(result.pagar,0);
    assert.equal(result.flow,48900);
    const snapshot=op.closingSnapshot(result,shift);
    assert.equal(snapshot.receivables.length,1);
    assert.equal(snapshot.payables.length,1);
    shift.fechamentos.push({resultado:snapshot});
    if([90,365].includes(n)){
      const durations=[];
      for(let k=0;k<30;k++){
        const start=performance.now();
        op.calculate(shift,db);
        durations.push(performance.now()-start);
      }
      durations.sort((a,b)=>a-b);
      console.log(n+' turnos • p95 de calculate '+durations[28].toFixed(2)+' ms • JSON '+Buffer.byteLength(JSON.stringify(db))+' bytes');
    }
  }
}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
