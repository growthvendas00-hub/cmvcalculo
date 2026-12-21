'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const a=require('../public/js/analise');

test('prévia do canal mostra falta, excesso, taxa inválida e dinheiro em custódia',()=>{
  const sale={bruto:'100',pix:'90',desconto:'2,30',frete:'2.30'};
  assert.equal(a.checkChannel(sale).diff,1000);
  assert.equal(a.checkChannel({...sale,entregador:'10'}).diff,0);
  assert.equal(a.checkChannel({...sale,cartao:'11'}).diff,-100);
  assert.ok(a.checkChannel({...sale,taxa:'1'}).error);
  assert.ok(a.checkChannel({...sale,bruto:'1,234'}).error);
});

test('reposição arredonda pacotes e calcula preço sem alterar saldos',()=>{
  const i={unidade_base:'g',estoque_atual:10000,estoque_minimo:12000,custo_base:.03};
  const list=a.replenish([i,{...i,estoque_minimo:0}],()=>1000);
  assert.equal(list.length,1);
  assert.equal(list[0].packs,2);
  assert.equal(list[0].estimate,6000);
  assert.equal(a.replenish([i],()=>1500)[0].packs,2);
  assert.equal(a.replenish([{...i,receita:true}],()=>1500)[0].packs,null);
  assert.deepEqual(a.purchase(i,'1,5',1000,'49,50'),{price:3300,previous:3000,pct:10});
  assert.equal(a.purchase(i,'0',1,'0'),null);
  assert.equal(a.purchase({...i,custo_base:null},'1',1,'1').pct,null);
  assert.equal(i.estoque_atual,10000);
});

const product={nome:'Smash',id:'s',qtd:10,insumos:450,embalagem:100,preco:2000,
  componentes:[{id:'blend',base:'g',nome:'Blend',consumo:1500,custo:.03}]};
const result={complete:true,mix:{completo:true,itens:[product]},sources:[
  {ingrediente_id:'blend',tipo:'perda',quantidade:100,valor:300},
  {ingrediente_id:'blend',tipo:'contagem',quantidade:1500,valor:4500},
  {ingrediente_id:'caixa',tipo:'consumo',quantidade:1,valor:60,base:'un',nome:'Caixa'}],
  composition:{vendas:{Loja:{status:'confirmado',bruto:10000,frete:500,desconto:100,estorno:200,tributo:300,taxa:600,taxa_pagamento:100},
    Outro:{status:'sem_movimento'}},ajustes_taxa:[{canal:'Loja',valor:-50}]}};

test('desvio separa perdas conhecidas, interno e item fora do mix. Parcial não gera falso desvio',()=>{
  const [meat,box]=a.variance(result);
  assert.equal(meat.delta,300);assert.equal(meat.residual,0);assert.equal(meat.loss,100);
  assert.equal(box.expected,0);assert.equal(box.internal,1);assert.equal(box.delta,60);
  assert.deepEqual(a.variance({...result,complete:false}),[]);
  assert.deepEqual(a.variance({...result,mix:{completo:false}}),[]);
});

test('ponte usa taxas do período. Cardápio usa versões históricas e só mix completo',()=>{
  const mixed={...result,mix:{completo:true,itens:[{...product,preco:1900}]}};
  const data=a.period([result,mixed,{...result,mix:null}]);
  assert.equal(data.samples,2);assert.equal(data.units,20);assert.equal(data.products[0].margin,28000);
  assert.equal(data.products[0].perUnit,1400);assert.equal(data.channels.length,1);
  assert.equal(data.channels[0].net,9250*3);
  assert.deepEqual(a.period([]).products,[]);
});
