'use strict';

const Conferencia = {
  mount(){
    const root=document.getElementById('ops-root');
    for(const form of root.querySelectorAll('[data-form=expense],[data-form=delivery],[data-form=receive]')){
      const grid=form.querySelector('.op-grid');
      grid.insertAdjacentHTML('beforeend',Operacao.input('vencimento','Vencimento (opcional)','','type="date"'));
    }
    const sheet=root.querySelector('[data-form=sheet]');
    if(sheet && !sheet.querySelector('fieldset').disabled){
      sheet.insertAdjacentHTML('afterbegin','<div class="check-progress"><strong role="status"></strong><label><input type="checkbox" id="only-missing"> Só pendentes</label></div>');
      this.progress(sheet);
    }
    for(const form of root.querySelectorAll('[data-form=channel],[data-form=receive]')){
      const target=form.querySelector('.op-channel-values')||form;
      const output=document.createElement('p');
      output.className='check-note';
      output.setAttribute('role','status');
      target.insertBefore(output,target.querySelector(':scope > .op-check, :scope > .op-actions'));
      this.preview(form);
    }
    const close=root.querySelector('[data-form=close]');
    if(close){
      const {turno,revisao}=Operacao.state;
      if(turno.revisao_conferida!==revisao)this.requireReview(close);
    }
  },

  requireReview(form){
    if(!form||form.querySelector('.check-note'))return;
    form.querySelector('button[type=submit]').disabled=true;
    form.insertAdjacentHTML('afterbegin','<p role="status" class="check-note attention">Confira os valores e salve a conferência antes de publicar.</p>');
  },

  progress(form){
    const rows=[...form.querySelectorAll('[data-line]')];
    const filter=form.querySelector('#only-missing');
    if(!filter)return;
    let count=0,review=0;
    for(const row of rows){
      const status=row.querySelector('[name=status]').value;
      const empty=!row.querySelector('[name=valor]').value.trim();
      const missing=status==='pendente'||(empty&&status!=='nao_contado');
      if(missing)count++;
      else if(status!=='confirmado')review++;
      // Manter a linha ativa enquanto a pessoa ainda digita.
      row.hidden=filter.checked&&!missing&&!row.contains(document.activeElement);
      row.classList.toggle('check-missing',missing);
    }
    form.querySelector('.check-progress strong').textContent=count+' pendente(s) de '+rows.length+(review?' · '+review+' sem confirmação':'');
    if(!count&&filter.checked){
      filter.checked=false;
      rows.forEach(row=>row.hidden=false);
    }
  },

  preview(form){
    const box=form.querySelector('.check-note');
    if(!box)return;
    const fields=Operacao.read(form),money=Operacao.money;
    let message='',attention=false;
    if(form.dataset.form==='channel'){
      const v=Analise.checkChannel(fields);
      attention=!!v.error||v.diff!==0;
      message=v.error||('Cobrado '+money(v.charged)+' · Meios '+money(v.methods)+' · '+
        (v.diff>0?'Faltam '+money(v.diff):v.diff<0?'Excedem '+money(-v.diff):'Valores coincidem')+'. Prévia com vazios a zero.');
    }else{
      form.elements.vencimento.disabled=!!fields.pago;
      form.elements.vencimento.closest('label').hidden=!!fields.pago;
      const i=Operacao.ingredients.find(x=>x.id===fields.ingrediente_id);
      const scale=fields.unidade==='emb'?conteudoBaseEmb(i?.embalagem):UNIDADES[fields.unidade]?.fator;
      const quote=Analise.purchase(i,fields.quantidade,scale,fields.valor);
      if(quote){
        const un=EXIBICAO[i.unidade_base].un;
        attention=quote.pct>0;
        message='Novo custo '+money(quote.price)+'/'+un+(quote.pct===null?' · Primeiro preço':
          ' · Referência '+money(quote.previous)+'/'+un+' · '+(quote.pct>0?'+':'')+quote.pct.toLocaleString('pt-BR')+'%');
      }
    }
    box.textContent=message;
    box.hidden=!message;
    box.classList.toggle('attention',attention);
  },

  agenda(result,full=false){
    if(!result)return '';
    const o=Operacao,today=o.date();
    const unpaid=(result.payables||[]).filter(x=>x.saldo>0);
    const due=unpaid.filter(x=>x.vencimento&&x.vencimento<=today);
    if(!full&&!due.length)return '';
    const rows=(full?unpaid:due).sort((a,b)=>(a.vencimento||'9999').localeCompare(b.vencimento||'9999'));
    const total=due.reduce((sum,e)=>sum+e.saldo,0);
    const alert=due.length?'<p class="check-note attention">'+due.length+' com vencimento até hoje · '+o.money(total)+'</p>':'';
    return o.panel(full?'Obrigações em aberto':'Vencimentos para conferir',alert+(rows.length?rows.map(e=>{
      const date=e.vencimento?o.fmtDate(e.vencimento):'Sem vencimento';
      const status=e.vencimento<today&&e.vencimento?'Vencido · ':e.vencimento===today?'Hoje · ':'';
      const name=[e.nome,e.fornecedor,e.documento].filter(Boolean).join(' · ');
      return '<div class="op-list-row"><div><strong>'+o.escape(name)+'</strong><p>'+o.escape(status+date)+' · Origem '+o.fmtDate(e.data)+
        ' · Saldo '+o.money(e.saldo)+' de '+o.money(e.valor)+'</p></div>'+
        (Studio.active?o.button('Preparar pagamento','payable:'+e.id,true):'')+'</div>';
    }).join(''):'<p class="op-muted">Não há obrigações em aberto.</p>'),'O vencimento serve para organizar a agenda. Confirme o pagamento somente depois de pagar.');
  },

  focusPayment(id){
    const form=document.querySelector('[data-form=cash]');
    const entry=Operacao.state.resultado?.payables.find(e=>e.id===id&&e.saldo>0);
    if(!form||!entry)throw Error('Saldo indisponível. Atualize o painel.');
    if(form.dataset.edited&&!confirm('Substituir o movimento de caixa ainda não salvo?'))return;
    form.reset();
    form.elements.tipo.value='pagamento';
    Studio.options(form);
    form.elements.referencia.value=id;
    form.elements.valor.value=Operacao.amount(entry.saldo);
    form.elements.motivo.value=('Pagamento · '+entry.nome).slice(0,160);
    form.dataset.edited='true';
    form.elements.origem.focus();
    form.scrollIntoView({block:'center'});
  },

  shopping(items){
    const o=Operacao;
    const list=Analise.replenish(items,conteudoBaseEmb);
    if(!list.length)return '';
    return o.panel('Reposição até o mínimo',list.map(i=>{
      const ex=EXIBICAO[i.unidade_base];
      const gap=fmtQtd(i.gap/ex.fator,ex.un);
      const packs=i.packs?' · '+i.packs+' × '+o.escape(i.embalagem.nome||'pacote'):'';
      return '<div class="op-list-row"><div><strong>'+o.escape(i.nome)+'</strong><p>Faltam '+gap+packs+
        (i.estimate==null?' · Sem preço':' · ≈ '+o.money(i.estimate))+'</p></div>'+
        (Studio.active?o.button(i.receita?'Produzir':'Receber','restock:'+i.id,true):o.button('Ver estoque','legacy:estoque',true))+'</div>';
    }).join(''),'Baseado no saldo registrado. Confira antes de comprar. Pacotes inteiros, preço de referência e nenhum pedido automático.');
  },

  deviation(r){
    const rows=Analise.variance(r);
    if(!rows.length)return '';
    const items=rows.map(i=>{
      const format=n=>i.base?fmtQtd(n,i.base):'—';
      return {nome:i.nome+(i.expected===0?' · Fora da ficha':''),loss:format(i.loss),internal:format(i.internal),
        residual:format(i.residual),delta:i.delta};
    });
    return '<details class="op-investigate"><summary>Investigar desvios por item</summary>'+
      '<p class="op-muted">Saldo a explicar = medido − previsto − perdas − consumo interno. O desvio em reais compara todo o consumo com o custo previsto e inclui diferença de preços. Pode haver centavos de arredondamento. Confira ajustes, porções e embalagens antes de atribuir uma perda.</p>'+
      Operacao.table(items,[['nome','Insumo'],['loss','Perdas'],['internal','Interno'],['residual','A explicar'],['delta','Desvio total','money']])+'</details>';
  },

  period(entries){
    if(!entries.length)return '';
    const o=Operacao, data=Analise.period(entries);
    const count=entries.filter(e=>e.status==='Provisório').length;
    const notice=count?'<p class="check-note attention">Inclui '+count+' fechamento(s) provisório(s). Confira as pendências antes de usar os totais.</p>':'';
    const bridge=o.table(data.channels,[['name','Canal'],['gross','Bruto','money'],['deductions','Deduções','money'],['fees','Taxas','money'],['adjustments','Ajustes','money'],['net','Após taxas','money'],['estimated','Taxas provisórias (turnos)']]);
    const menu=data.samples?o.table(data.products,[['name','Produto'],['qty','Unidades'],['share','Mix'],['sales','Venda de ficha','money'],['cost','Custo','money'],['perUnit','Margem / un','money'],['margin','Margem total','money']]):
      '<p class="op-muted">Para comparar produtos, salve um mix completo em Real × teórico antes do fechamento.</p>';
    return notice+o.panel('Da venda ao valor após taxas',bridge,'Somente canais confirmados e ajustes registrados no período, inclusive de vendas anteriores. Deduz descontos da loja, estornos, tributos e taxas. Ainda faltam CMV, entregas e demais despesas.')+
      (Studio.manager?o.panel('Cardápio · volume e margem bruta teórica',menu,
        data.samples+' de '+entries.length+' turno(s) com mix completo · '+data.units+' unidades. Preço de ficha menos insumos e embalagem na data do mix. Sem descontos, taxas ou fixos.'):'');
  }
};

function updateChecks(e){
  const form=e.target.closest('#ops-root form[data-form]');
  if(!form)return;
  const type=form.dataset.form;
  if(type==='sheet')Conferencia.progress(form);
  if(type==='review')Conferencia.requireReview(document.querySelector('[data-form=close]'));
  if(type==='receive'||type==='channel')Conferencia.preview(form);
  if(['channel','cash','expense','delivery','settle','receive','return'].includes(type))form.dataset.edited='true';
}
document.addEventListener('input',updateChecks);
document.addEventListener('change',updateChecks);
document.addEventListener('focusin',e=>{
  const sheet=e.target.closest('form[data-form=sheet]');
  if(sheet)Conferencia.progress(sheet);
});
