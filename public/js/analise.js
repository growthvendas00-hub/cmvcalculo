'use strict';

// Projeções somente para leitura. Dinheiro em centavos, exceto custo_base (R$/g, ml ou un).
const Analise = (() => {
  function cents(raw) {
    const text=String(raw??'').trim().replace(',','.');
    if(!text)return 0;
    if(!/^\d{1,10}(\.\d{1,2})?$/.test(text))return null;
    const [int,dec='']=text.split('.');
    return Number(int)*100+Number(dec.padEnd(2,'0'));
  }

  function checkChannel(fields) {
    const read=name=>cents(fields[name]);
    const values=['bruto','frete','desconto','estorno','dinheiro','pix','cartao','plataforma','entregador','taxa','taxa_pagamento','cupom_plataforma'].map(read);
    if(values.includes(null))return {error:'Use valores positivos com até duas casas decimais.'};
    const [items,freight,discount,refund,cash,pix,card,platform,courier,fee,cardFee,coupon]=values;
    const charged=items+freight-discount-refund;
    const methods=cash+pix+card+platform+courier;
    if(charged<0||coupon>charged)return {error:'Revise os descontos, estornos e subsídios.'};
    if(fee>platform||cardFee>card)return {error:'Taxa maior que o recebível correspondente.'};
    return {charged,methods,diff:charged-methods};
  }

  function purchase(item,qty,unitFactor,total){
    const value=cents(total),q=String(qty).trim().replace(',','.');
    if(!item || !value || !/^\d{1,10}(\.\d{1,3})?$/.test(q)||!(Number(q)*unitFactor>0))return null;
    const price=value/(Number(q)*unitFactor);
    const previous=item.custo_base*100;
    const factor=item.unidade_base==='un'?1:1000;
    return {price:Math.round(price*factor),previous:previous>0?Math.round(previous*factor):null,
      pct:previous>0?Math.round((price/previous-1)*1000)/10:null};
  }

  function replenish(items,packageSize){
    return items.map(i=>{
      const gap=Math.round((Number(i.estoque_minimo||0)-Number(i.estoque_atual||0))*1000)/1000;
      const size=!i.receita&&packageSize(i.embalagem);
      const packs=size>0?Math.ceil(gap/size):null;
      const quantity=packs?packs*size:gap;
      return {...i,gap,packs,estimate:i.custo_base>0?Math.round(quantity*i.custo_base*100):null};
    }).filter(i=>i.gap>0).sort((a,b)=>(b.estimate||0)-(a.estimate||0));
  }

  function variance(result) {
    if(!result.complete||!result.mix?.completo)return [];
    const grouped=new Map();
    function get(id,nome,base){
      if(!grouped.has(id))grouped.set(id,{nome,base,expected:0,measured:0,loss:0,internal:0,cost:0,actual:0});
      return grouped.get(id);
    }
    for(const product of result.mix.itens)for(const part of product.componentes){
      const row=get(part.id,part.nome,part.base);
      row.expected+=part.consumo;
      row.cost+=part.consumo*part.custo*100;
    }
    for(const entry of result.sources){
      const row=get(entry.ingrediente_id,entry.nome,entry.base);
      row.measured+=entry.quantidade;
      row.actual+=entry.valor;
      if(entry.tipo==='perda')row.loss+=entry.quantidade;
      if(entry.tipo==='consumo')row.internal+=entry.quantidade;
    }
    return [...grouped.values()].map(row=>({...row,
      residual:Math.round((row.measured-row.expected-row.loss-row.internal)*1000)/1000,
      delta:row.actual-Math.round(row.cost)
    })).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
  }

  function period(entries){
    const channels=new Map(), products=new Map();
    let samples=0,units=0;
    for(const day of entries){
      const group=name=>{
        if(!channels.has(name))channels.set(name,{name,gross:0,deductions:0,fees:0,adjustments:0,count:0,estimated:0});
        return channels.get(name);
      };
      for(const [name,v] of Object.entries(day.composition.vendas)){
        if(v.status!=='confirmado')continue;
        const c=group(name);
        c.count++;
        c.gross+=v.bruto+v.frete;
        c.deductions+=v.desconto+v.estorno+v.tributo;
        c.fees+=v.taxa+v.taxa_pagamento;
        if(v.taxa_estimada)c.estimated++;
      }
      for(const a of day.composition.ajustes_taxa||[])group(a.canal).adjustments+=a.valor;
      if(!day.mix?.completo)continue;
      samples++;
      for(const p of day.mix.itens){
        const item=products.get(p.id)||{name:p.nome,qty:0,sales:0,cost:0};
        units+=p.qtd;
        item.qty+=p.qtd;
        item.sales+=p.qtd*p.preco;
        item.cost+=p.qtd*(p.insumos+p.embalagem);
        products.set(p.id,item);
      }
    }
    return {samples,units,channels:[...channels.values()].map(c=>({...c,net:c.gross-c.deductions-c.fees-c.adjustments})),
      products:[...products.values()].map(p=>({...p,share:(p.qty/units*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%',
        margin:p.sales-p.cost,perUnit:Math.round((p.sales-p.cost)/p.qty)})).sort((a,b)=>b.margin-a.margin)};
  }
  return {checkChannel,purchase,replenish,variance,period};
})();
if(typeof module!=='undefined')module.exports=Analise;
