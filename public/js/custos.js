'use strict';
// Valores em centavos, percentuais em pontos-base. Simular não lança estoque ou caixa.
const Custos = {
  simular({preco, desconto, insumos, embalagem, extras, fixos, taxa, imposto, meta, margem, unidades}) {
    if (![preco,desconto,insumos,embalagem,extras,fixos,taxa,imposto,meta,margem,unidades]
        .every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000)
        || preco<=desconto || !unidades || !meta || meta>10000 || taxa+imposto>=10000 || margem>=10000)
      throw Error('Confira preço, desconto, quantidades e percentuais. O preço após desconto deve ser positivo.');
    const venda=preco-desconto, cmv=insumos+embalagem;
    const comissao=Math.round(venda*taxa/10000), tributos=Math.round(venda*imposto/10000);
    const contribuicao=venda-cmv-extras-comissao-tributos;
    const saldo=contribuicao-fixos;
    const precoCMV=desconto+Math.ceil(cmv*10000/meta);
    const livre=10000-taxa-imposto-margem;
    let precoMargem=livre>0 ? desconto+Math.max(1,Math.ceil((cmv+extras)*10000/livre)) : null;
    if (livre>0) {
      const atinge=v=>v-cmv-extras-Math.round(v*taxa/10000)-Math.round(v*imposto/10000)>=v*margem/10000;
      if (!atinge(precoMargem-desconto)) precoMargem=desconto+Math.ceil((cmv+extras+1)*10000/livre);
    }
    if(!Number.isSafeInteger(saldo*unidades))throw Error('Volume fora do limite.');
    return {venda,cmv,comissao,tributos,contribuicao,saldo,precoCMV,precoMargem,
      percentual:cmv*100/venda,margemReal:contribuicao*100/venda,projecao:saldo*unidades};
  }
};
if(typeof module!=='undefined')module.exports=Custos;
