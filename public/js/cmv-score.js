'use strict';
// Indicador gerencial compartilhado pelo navegador e servidor. Não altera custos.
const CmvScore = (() => {
  const META = 30;
  const pct = n => n.toLocaleString('pt-BR', {maximumFractionDigits:2})+'%';
  const money = n => n.toLocaleString('pt-BR', {style:'currency',currency:'BRL'});
  function avaliar({percentual, meta=META, custo, completo=true}={}) {
    if (!Number.isFinite(meta) || meta<=0 || meta>=100 || !completo || !Number.isFinite(percentual) || percentual<=0)
      return {valido:false,score:null,classe:'neutro',indicador:'Dados a revisar'};
    percentual=Number(percentual.toFixed(2));
    if(percentual<=0)return {valido:false,score:null,classe:'neutro',indicador:'Dados a revisar'};
    const gap=Number((percentual-meta).toFixed(2));
    const classe=percentual>=100||percentual>meta+5?'alerta':percentual>meta?'atencao':'saudavel';
    return {valido:true,percentual,meta,gap,classe,
      score:percentual>=100?0:Math.min(100,Math.floor((meta/percentual*100)+1e-9)),
      indicador:percentual>=100?'CMV consome toda a venda':classe==='alerta'?'Acima da faixa':classe==='atencao'?'Atenção à meta':'Dentro da meta',
      preco_meta:Number.isFinite(custo)&&custo>0?Math.ceil((custo*10000/meta)-1e-8)/100:null,
      baixo:percentual<15};
  }
  function legenda() {
    return '<details class="cmv-help"><summary>Como interpretar o score e as faixas</summary><p>A meta inicial de 30% é uma referência editável. Até a meta, o indicador fica verde. Até 5 pontos percentuais acima, atenção. Acima disso, alerta. A partir de 100%, o CMV consome toda a venda.</p><p>Score = meta ÷ CMV × 100, limitado a 100. A partir de 100% de CMV, o score é zero. É um indicador de aderência à meta, sem garantia de lucro. Confirme porções, rendimentos e embalagem. CMV muito baixo também pode indicar custo faltante.</p><p>CMV da ficha (%) = (insumos + embalagem) ÷ preço de venda × 100. Taxas, impostos, entregas e fixos precisam ser avaliados separadamente na calculadora. Na simulação, o preço descontado é a base. No resultado diário, o denominador é a receita líquida e a cobertura precisa estar completa.</p></details>';
  }
  function html(s, compact=false) {
    if(!s?.valido)return '<div class="cmv-score cmv-score-neutro"><strong>Score pendente</strong><span>Revise ingredientes, custos, preço e meta.</span></div>';
    const distance=s.gap>0?pct(s.gap).replace('%',' p.p.')+' acima da meta':s.gap===0?'Na meta':pct(-s.gap).replace('%',' p.p.')+' abaixo da meta';
    return '<div class="cmv-score cmv-score-'+s.classe+'"><div class="cmv-score-head"><div><span class="cmv-score-kicker">Score de CMV</span><strong>'+s.score+'<small>/100</small></strong></div><b>'+s.indicador+'</b></div><div class="cmv-score-track" role="meter" aria-label="Aderência à meta de CMV" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+s.score+'"><i style="width:'+s.score+'%"></i></div><div class="cmv-score-facts"><span>CMV <b>'+pct(s.percentual)+'</b></span><span>Meta <b>'+pct(s.meta)+'</b></span></div><p>'+distance+'</p>'+
      (!compact&&s.preco_meta!=null?'<p>Preço para a meta de CMV <b>'+money(s.preco_meta)+'</b></p>':'')+
      (s.baixo?'<p>CMV abaixo de 15%. Confira custos e porções antes de considerar o resultado favorável.</p>':'')+
      (!compact?'<small>Dentro da meta de CMV não significa lucro. Confira contribuição e despesas.</small>':'')+'</div>';
  }
  return {META,avaliar,html,legenda};
})();
if(typeof module!=='undefined')module.exports=CmvScore;
