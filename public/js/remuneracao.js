'use strict';
// Fórmula comum da remuneração por turno. Valores monetários em centavos.
const Remuneracao=(()=>{
  function decimal(value,places,name){
    const text=String(value??'0').trim().replace(',','.');
    if(!new RegExp('^\\d{1,7}(\\.\\d{1,'+places+'})?$').test(text))throw Error('Confira '+name+'. Use até '+places+' casas decimais e valores não negativos.');
    const [a,b='']=text.split('.');return Number(a)*10**places+Number(b.padEnd(places,'0'));
  }
  function calcular(d){
    const keys=['diaria','por_corrida','por_km','garantia','adicional','corridas','km_milesimos'];
    if(!keys.every(k=>Number.isSafeInteger(d[k])&&d[k]>=0))throw Error('Remuneração inválida.');
    const valor_km=Number((BigInt(d.km_milesimos)*BigInt(d.por_km)+500n)/1000n);
    const valor_corridas=d.corridas*d.por_corrida;
    const base=d.diaria+valor_corridas+valor_km;
    const complemento=Math.max(0,d.garantia-base),valor=base+complemento+d.adicional;
    if(![valor_km,valor_corridas,base,valor].every(Number.isSafeInteger)||valor>1000000000000)throw Error('Remuneração acima do limite.');
    return {...d,km:d.km_milesimos/1000,valor_km,valor_corridas,complemento,valor};
  }
  function ler(body={}){
    const d={};for(const k of ['diaria','por_corrida','por_km','garantia','adicional'])d[k]=decimal(body[k]||'0',2,k);
    const raw=String(body.corridas||'0').trim();
    if(!/^\d{1,7}$/.test(raw))throw Error('Informe entregas em unidades inteiras.');
    d.corridas=Number(raw);d.km_milesimos=decimal(body.km||'0',3,'quilometragem');return calcular(d);
  }
  return {ler,calcular};
})();
if(typeof module!=='undefined')module.exports=Remuneracao;
