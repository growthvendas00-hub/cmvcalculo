'use strict';
// Valores em centavos, percentuais em pontos-base. Simular não lança estoque ou caixa.
const Custos = {
  // O denominador é o volume da loja inteira. Mantenha a fração até o fim da projeção.
  ratear(contas,volume) {
    if(!Number.isSafeInteger(volume)||volume<1||volume>10000000)
      throw Error('Informe a quantidade mensal de produtos da loja em unidades inteiras.');
    if(!contas.every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Confira os valores mensais.');
    const total=contas.reduce((s,n)=>s+n,0);
    if(!Number.isSafeInteger(total)||total>1000000000)throw Error('Total mensal acima do limite.');
    return {total,volume,porUnidade:Math.round(total/volume)};
  },
  detalhar(d,rateio,metaFinal) {
    if(!Number.isSafeInteger(metaFinal)||metaFinal<0||metaFinal>=10000)
      throw Error('A margem após despesas deve ficar entre 0 e 99,99%.');
    const v=Custos.simular({...d,fixos:rateio.porUnidade});
    const {total,volume}=rateio;
    const custoDireto=v.cmv+d.extras;
    const custoCompleto=custoDireto+v.comissao+v.tributos+rateio.porUnidade;
    const saldo=v.contribuicao-total/volume;
    // Arredondar o rateio por unidade antes de multiplicar pode criar centavos fictícios.
    const parcela=Number((BigInt(total)*BigInt(d.unidades)*2n+BigInt(volume))/(2n*BigInt(volume)));
    const projecao=v.contribuicao*d.unidades-parcela;
    if(!Number.isSafeInteger(v.contribuicao*d.unidades)||!Number.isSafeInteger(projecao))
      throw Error('Volume fora do limite.');
    // O preço sugerido precisa suportar também os arredondamentos separados das duas taxas.
    function precoPara(meta,piso=1,conferirContribuicao=false) {
      const livre=10000-d.taxa-d.imposto-meta;
      if(livre<=0)return null;
      const custo=BigInt(custoDireto)*BigInt(volume)+BigInt(total);
      const teto=n=>Number((n*10000n+BigInt(livre)*BigInt(volume)-1n)/(BigInt(livre)*BigInt(volume)));
      let p=Math.max(piso,teto(custo));
      for(let i=0;i<16;i++,p++){
        const taxa=bps=>(BigInt(p)*BigInt(bps)+5000n)/10000n;
        const liquido=BigInt(p)-taxa(d.taxa)-taxa(d.imposto);
        const atinge=(liquido*BigInt(volume)-custo)*10000n>=BigInt(p)*BigInt(meta)*BigInt(volume);
        const atendeMargem=(liquido-BigInt(custoDireto))*10000n>=BigInt(p)*BigInt(d.margem);
        if(atinge&&(!conferirContribuicao||atendeMargem))return d.desconto+p;
      }
      // Com margem quase igual à receita disponível, use um centavo de folga nas taxas.
      const folga=conferirContribuicao?Math.ceil((custoDireto+1)*10000/(10000-d.taxa-d.imposto-d.margem)):0;
      return d.desconto+Math.max(piso,folga,teto(custo+BigInt(volume)));
    }
    const precoFinal=precoPara(metaFinal);
    const precoSugerido=precoFinal==null||v.precoMargem==null?null:
      precoPara(metaFinal,Math.max(v.precoCMV,v.precoMargem,precoFinal)-d.desconto,true);
    return {...v,projecao,custoCompleto,percentualFinal:100*saldo/v.venda,
      precoEquilibrio:precoPara(0),precoFinal,precoSugerido};
  },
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
