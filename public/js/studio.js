'use strict';
const Studio = {
  get active(){return Operacao.state?.turno?.status==='aberto';},
  get manager(){return Operacao.state?.ator?.role==='gestor';},
  menu(open) {
    document.body.classList.toggle('menu-open',open);
    document.querySelector('#veil').hidden=!open;
    document.querySelector('#menu-toggle').setAttribute('aria-expanded',String(open));
    if(open)document.querySelector('.tab.active')?.focus();
  },
  highlight(btn) {
    this.menu(false);
    for(const tab of document.querySelectorAll('.tab')){
      tab.classList.toggle('active',tab===btn);
      if(tab===btn)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');
    }
    document.querySelector('#section-name').textContent=btn.querySelector('span').textContent;
    const section=document.getElementById('tab-'+btn.dataset.tab);
    document.querySelectorAll('.tab-content').forEach(t=>t.classList.toggle('active',t===section));
    window.scrollTo({top:0,behavior:'instant'});
    section.getAnimations().forEach(a=>a.cancel());
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches)
      section.animate([{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:155});
  },
  legacy(name){document.querySelector('.tab[data-tab="'+name+'"]').click();},
  async refresh(){
    const tab=document.querySelector('.tab.active');
    if(!tab||Operacao.busy)return;
    if(Operacao.sheet||Operacao.model){if(!confirm('Voltar à lista e atualizar os dados?'))return;Operacao.sheet=Operacao.model=null;}
    await Operacao.load();
    if(tab.matches('.active')&&!tab.dataset.screen)tab.click();
  },
  sync(){
    const s=Operacao.state,stock=s.estoque;
    const groups=['Carnes','Pães','Queijos','Hortifruti','Molhos','Embalagens','Bebidas','Outros',...s.ingredientes.map(i=>i.categoria).filter(Boolean)];
    document.querySelector('#stock-categories').replaceChildren(...Array.from(new Set(groups),c=>new Option(c,c)));
    for(const [selector,n] of [['[data-tab=estoque]',stock?.lista_compras.length],['[data-screen=fechar]',this.active?s.resultado?.pending.length:0]]){
      const btn=document.querySelector(selector);
      if(n)btn.dataset.count=n;else delete btn.dataset.count;
    }
    document.querySelector('#old-cash-add').hidden=this.active;
    document.querySelector('#op-user').title='Conectado como '+Operacao.state.ator.nome;
    document.querySelector('#ni-estoque').closest('label').hidden=this.active;
  },
  inventoryBar(){
    const o=Operacao,r=o.state.resultado;
    if(!o.ingredients.length)return this.manager?'<div class="guide"><strong>Cadastre ingredientes para iniciar as contagens.</strong>'+o.button('Ir para ingredientes','legacy:ingredientes')+'</div>':'';
    if(!this.active)return '';
    return '<div class="guide"><div><strong>Inventário do turno · '+r.coverage.count+' de '+r.coverage.total+' itens cobertos</strong><p>Publique a abertura antes das entradas e baixas. Faça a contagem final após o último movimento. Cada folha reúne até 150 itens.</p></div><div class="op-actions">'+o.button('Contar abertura','inventory:abertura',true)+o.button('Contagem final','inventory:contagem')+'</div></div>';
  },
  stockTools(){
    const sel=document.querySelector('#stock-group'),value=sel.value;
    const groups=Operacao.ingredients.map(i=>i.categoria).filter(Boolean);
    sel.replaceChildren(new Option('Todas as categorias',''),...Array.from(new Set(groups),c=>new Option(c,c)));
    if(groups.includes(value))sel.value=value;
    this.filter();
  },
  filter(){
    const search=document.querySelector('#stock-search').value.trim().toLowerCase();
    const category=document.querySelector('#stock-group').value, status=document.querySelector('#stock-state').value;
    const byId=new Map(Operacao.ingredients.map(i=>[i.id,i]));
    let count=0;
    document.querySelectorAll('#lista-estoque tr[data-id]').forEach((row,n)=>{
      const i=_estoqueItens[n];
      row.hidden=!i.nome.toLowerCase().includes(search)||(category&&byId.get(i.id)?.categoria!==category)||
        (status&&(status==='preco'?i.tem_preco:i.situacao!==status));
      if(!row.hidden)count++;
    });
    document.querySelector('#stock-count').textContent=count+' de '+_estoqueItens.length+' itens';
  },
  async inventory(tipo,item){
    const o=Operacao;
    const f=await o.request('POST','/operacao/turnos/'+o.state.turno.id+'/inventario',{tipo,item});
    o.go('folhas');o.sheet=f;await o.load('folhas');
  },
  async routeStock(id,kind){
    const i=Operacao.ingredients.find(x=>x.id===id);
    if(kind==='entrada'&&i?.receita)return Operacao.execute(()=>this.inventory('producao',id));
    const purchase=kind==='entrada';
    await Operacao.go(purchase?'receber':'folhas');
    const sel=document.querySelector('[data-form='+(purchase?'receive':'exception')+'] [name=ingrediente_id]');
    if(!sel)return;
    sel.value=id;sel.dispatchEvent(new Event('change',{bubbles:true}));
    sel.form.elements.quantidade.focus();
  },
  home(){
    const o=Operacao,s=o.state, stock=s.estoque,items=o.ingredients, r=s.resultado;
    if(!stock)return '';
    const steps=[
      ['Ingredientes e preços',items.length>0&&items.every(i=>i.custo_base>0),'ingredientes',items.length+' cadastrados'],
      ['Saldos e mínimos',stock.ja_fez_contagem&&items.some(i=>i.estoque_minimo>0),'estoque',stock.ja_fez_contagem?'Revisar mínimos':'Fazer inventário'],
      ['Fichas técnicas',s.fichas.some(f=>f.status==='confirmado'),'fichas',s.fichas.length+' produtos'],
      ['Folha da cozinha',s.modelos.length>0,'folhas',s.modelos.length+' modelos']
    ];
    const done=steps.filter(x=>x[1]).length;
    const onboard=done<steps.length&&!s.historico.length;
    const link=(label,action,info,flag)=>'<button class="step" data-action="'+action+'"><i class="'+(flag?'good':'')+'">'+(flag?'✓':'→')+'</i><b>'+label+'</b><small>'+info+'</small></button>';
    const missing=items.filter(i=>!(i.custo_base>0)).length;
    const low=stock.itens_abaixo_minimo,zero=stock.itens_zerados;
    const ok=items.length-zero-low;
    const alert=items.length?'<div class="stock-overview"><div class="op-between"><h3>Estoque</h3>'+o.button('Ver estoque','legacy:estoque',true)+'</div><strong class="stock-value">'+Fmt.moeda(stock.valor_total_estoque)+'</strong><p class="op-muted">Saldo valorizado'+(missing?' · parcial':'')+'</p><div class="segments"><i style="flex:'+ok+'"></i><i style="flex:'+low+'"></i><i style="flex:'+zero+'"></i></div><div class="legend"><span>'+ok+' disponíveis</span><span>'+low+' no limite</span><span>'+zero+' zerados</span></div>'+
      (missing?'<button class="warn" data-action="legacy:ingredientes">'+missing+' sem preço · Corrigir →</button>':'')+
      stock.lista_compras.slice(0,3).map(i=>'<button class="shortage" data-action="restock:'+o.escape(i.id)+'">'+o.escape(i.nome)+'<b>'+fmtQtd(i.estoque_exibicao,i.unidade_exibicao)+' →</b></button>').join('')+'</div>':
      '<div class="start-art"><div><h3>Cadastre a cozinha</h3><p>Comece com pão, blend, queijo e embalagens. Use a lista padrão ou cadastre seus próprios itens.</p>'+o.button('Adicionar ingredientes','legacy:ingredientes')+'</div><img src="burger.svg" alt=""></div>';
    return '<div class="welcome">'+(onboard?'<div class="steps"><div class="op-between"><h3>Primeiros passos</h3><b>'+done+' / 4</b></div>'+steps.map(([label,ok,id,info])=>link(label,(id==='folhas'?'go:':'legacy:')+id,info,ok)).join('')+'</div>':
      '<div class="steps"><h3>Custos do cardápio</h3>'+link('Calculadora CMV','go:cmv','Simular preços e taxas')+link('Real × teórico','go:mix',r?.mix?.completo?'Mix informado':'Comparar vendas')+link('Fichas técnicas','legacy:fichas',s.fichas.length+' produtos')+'</div>')+alert+'</div>';
  },
  units(scope,reset=false){
    const field=k=>scope.querySelector('[name="'+k+'"]');
    const type=field('tipo')?.value;
    const row=scope.matches('.op-model-row'),prod=row&&type==='producao',cost=row&&['entrega','despesa'].includes(type);
    const sel=field('ingrediente_id'),unit=field('unidade');
    if(row){
      field('nome').closest('label').hidden=!cost;
      sel.closest('label').hidden=cost;
      unit.closest('label').hidden=cost||prod;
      for(const option of sel.options)if(option.value){
        option.disabled=prod&&!Operacao.ingredients.find(i=>i.id===option.value)?.receita;
      }
      if(sel.selectedOptions[0]?.disabled)sel.value='';
    }
    const id=sel?.value||Operacao.state.turno?.despesas?.find(x=>x.id===field('referencia')?.value)?.ingrediente_id;
    const i=Operacao.ingredients.find(i=>i.id===id);
    const previous=unit.value;
    unit.innerHTML=i?opcoesUnidadeIng(i,reset?null:previous):'<option value="">Escolha o item</option>';
    unit.disabled=!i;
    if(sel)sel.required=!cost;
    const hint=scope.querySelector('.receive-hint');
    if(hint){
      const counted=Operacao.state.folhas.some(f=>f.status==='publicada'&&f.modelo.linhas.some(l=>l.ingrediente_id===id&&l.tipo==='abertura'&&f.valores[l.id]?.status==='confirmado'));
      hint.classList.toggle('warn',!!i&&!counted);
      hint.textContent=i?'Saldo atual · '+fmtQtd(i.estoque_atual||0,i.unidade_base)+(i.embalagem?' · 1 '+i.embalagem.nome+' = '+i.embalagem.conteudo+' '+i.embalagem.unidade:'')+
        (counted?'':' · Sem abertura. Antes da primeira entrada, conte este item em Estoque, inclusive se o saldo for zero. Sem a abertura, o CMV ficará parcial.'):'';
    }
    if(field('origem_folha'))field('origem_folha').closest('label').hidden=type!=='ajuste_retroativo';
  },
  options(form){
    const e=form.elements;
    if(e.pago){e.conta.closest('label').hidden=!e.pago.checked;return;}
    if(form.dataset.form!=='cash')return;
    const type=e.tipo.value, transfer=type==='transferencia', add=type==='suprimento';
    e.origem.disabled=add;e.origem.closest('label').hidden=add;
    e.destino.disabled=!(add||transfer);e.destino.closest('label').hidden=e.destino.disabled;
    for(const opt of e.destino.options)opt.disabled=!opt.value||(transfer&&opt.value===e.origem.value)||(add&&opt.value==='entregador');
    if(e.destino.selectedOptions[0]?.disabled)e.destino.value=[...e.destino.options].find(x=>!x.disabled)?.value||'';
    const driver=!add&&(e.origem.value==='entregador'||(transfer&&e.destino.value==='entregador'));
    const ref=e.referencia,was=ref.value,r=Operacao.state.resultado;
    ref.disabled=!driver&&type!=='pagamento';ref.closest('label').hidden=ref.disabled;
    ref.required=!ref.disabled;
    const records=driver?r.courierAccounts:r.payables.filter(x=>x.saldo>0);
    ref.replaceChildren(new Option(records.length?'Selecione':driver?'Registre um entregador':'Sem obrigações em aberto',''),...records.map(i=>new Option([i.nome,i.fornecedor,i.documento,i.data].filter(Boolean).join(' · ')+' · '+Operacao.money(i.saldo),i.id)));
    if(records.some(i=>i.id===was))ref.value=was;
  },
  hydrate(){
    const purchase=document.querySelector('[data-form=receive]');
    document.querySelectorAll('.op-model-row,[data-form=receive],[data-form=return],[data-form=exception]').forEach(f=>this.units(f,!f.matches(".op-model-row")));
    if(purchase&&purchase.elements.ingrediente_id.options.length===1){
      purchase.elements.ingrediente_id.options[0].text='Nenhum item cadastrado';
      const hint=purchase.querySelector('.receive-hint');
      hint.textContent=this.manager?'Cadastre o primeiro item no formulário acima.':'Solicite o cadastro de um item ao gestor.';
      hint.classList.add('warn');
    }
    document.querySelectorAll('[data-form=cash],[data-form=receive]').forEach(f=>this.options(f));
    for(const el of document.querySelectorAll('#ops-root select[name=lote],#ops-root select[name=registro],[data-form=return] select[name=referencia]')){
      el.required=true;
      if(el.options.length===1){
        el.form.hidden=true;
        el.form.insertAdjacentHTML('afterend','<p class="op-muted">Nenhum lançamento disponível para esta ação.</p>');
      }
    }
    if(Operacao.screen==='cmv')this.calculate();
    const group=document.querySelector('[data-form=expense] select[name=categoria]');
    if(group&&this.manager)group.add(new Option('+ Criar categoria…','__criar__'));
  },
  calculator(){
    const o=Operacao, f=o.state.fichas.find(i=>i.id===this.product);
    const field=(k,l,v='')=>o.input(k,l,v,'inputmode="decimal" placeholder="0,00"');
    const list=o.select('produto','Produto do cardápio',[['','Simulação livre'],...o.state.fichas.map(f=>[f.id,f.nome+(f.status==='confirmado'?'':' · rascunho')])],this.product);
    const body='<form id="sim" class="op-form">'+CustoCompleto.toggle()+'<div class="op-grid two">'+list+field('preco','Preço de venda (R$)',f?.preco_venda)+
      (f?'<div class="op-field"><span>Insumos da ficha</span><strong id="recipe-value"></strong></div>':field('insumos','Insumos por unidade (R$)'))+
      field('embalagem','Embalagem adicional (R$)',f?.custo_embalagem)+field('taxa','Comissão + cartão (%)')+field('imposto','Impostos (%)')+
      field('desconto','Desconto da loja (R$)')+field('extras','Entrega e extras (R$)')+
      field('meta','Meta de CMV (%)',f?.meta_cmv??CmvScore.META)+field('margem','Contribuição desejada (%)','25')+
      field('fixos','Fixos por produto (R$)')+field('unidades','Unidades projetadas','1')+
      '</div>'+CustoCompleto.fields()+'<p class="op-muted">Taxas sobre a venda após desconto. As metas são exemplos editáveis. Use embalagem adicional só se ela estiver fora dos ingredientes. A simulação não altera a ficha.</p><div class="op-actions">'+o.button('Nova ficha','new-recipe')+o.button('Limpar','clear-calc',true)+'</div></form>';
    return '<div class="calculator">'+o.panel('Preço e custos',body+CmvScore.legenda())+'<div id="simulation" aria-live="polite"></div></div><div id="ingredients-cost"></div>';
  },
  calculate(){
    const form=document.querySelector('#sim');if(!form)return;
    const o=Operacao, f=o.state.fichas.find(i=>i.id===form.elements.produto.value);
    const output=document.querySelector('#simulation'),breakdown=document.querySelector('#ingredients-cost');
    breakdown.innerHTML='';
    try{
      const full=CustoCompleto.read(form);
      const data={};
      for(const [k,v] of new FormData(form)){
        if(k==='produto')continue;
        const raw=v.trim().replace(',','.');
        if(raw&&!/^\d{1,9}(\.\d{1,2})?$/.test(raw))throw Error('Informe números positivos, com até duas casas decimais.');
        data[k]=k==='unidades'?Number(raw):Math.round(Number(raw)*100);
      }
      if(f){
        let precise=0;
        if(!f.ingredientes.length)throw Error('Inclua ingredientes na ficha.');
        const rows=f.ingredientes.map(row=>{
          const i=o.ingredients.find(i=>i.id===row.ingrediente_id);
          if(!i?.custo_base||!(row.quantidade>0))throw Error('Verifique a quantidade e o preço de '+(i?.nome||'um item removido')+'.');
          const q=row.quantidade*(row.fator_correcao||1),cost=q*i.custo_base;
          precise+=cost;
          return {nome:i.nome,uso:fmtQtd(q,i.unidade_base),cost:Math.round(cost*100),cap:Math.floor((i.estoque_atual||0)/q)};
        });
        data.insumos=Math.round((precise+Number.EPSILON)*100);
        document.querySelector('#recipe-value').textContent=o.money(data.insumos);
        breakdown.innerHTML=o.panel('Custo por ingrediente',o.table(rows.sort((a,b)=>b.cost-a.cost),[['nome','Ingrediente'],['uso','Uso com correção'],['cost','Custo','money'],['cap','Porções disponíveis']]),'Capacidade por insumo, considerando o saldo atual e sem reservar produtos.');
      }else if(!form.elements.insumos.value)throw Error('Escolha uma ficha ou informe o custo dos insumos para simular.');
      const v=full?Custos.detalhar(data,full.rateio,full.meta):Custos.simular(data);
      const pct=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
      const bad=v.percentual>data.meta/100;
      const rows=[['Venda após desconto',v.venda],['CMV com embalagem',v.cmv],['Taxas e impostos',v.comissao+v.tributos],['Entrega e extras',data.extras],['Contribuição · '+pct(v.margemReal),v.contribuicao]];
      if(full)rows.push(['Contas por unidade',full.rateio.porUnidade],['Custo completo',v.custoCompleto],['Saldo por unidade · '+pct(v.percentualFinal),v.saldo]);
      else rows.push(['Após rateio unitário',v.saldo]);
      rows.push(['Projeção · '+data.unidades+' un',v.projecao]);
      const suggested=full?v.precoSugerido:v.precoMargem==null?null:Math.max(v.precoCMV,v.precoMargem);
      const negative=full?v.percentualFinal<0:v.saldo<0;
      const score=CmvScore.avaliar({percentual:v.percentual,meta:data.meta/100,custo:v.cmv/100});
      output.innerHTML=CmvScore.html({...score,preco_meta:v.precoCMV/100})+
        (v.contribuicao<=0?'<p class="warn">A contribuição está zerada ou negativa após taxas e extras. Um CMV dentro da meta não cobre esse problema.</p>':'')+
        (v.margemReal<data.margem/100?'<p class="warn">Contribuição de '+pct(v.margemReal)+' abaixo da meta de '+pct(data.margem/100)+'. Confira taxas, descontos e entrega.</p>':'')+
        '<section class="quote"><div class="op-between"><div><p>CMV por unidade</p><strong>'+pct(v.percentual)+'</strong><p>'+(bad?'Acima da meta':'Dentro da meta')+'</p></div><div class="ring" style="--progress:'+Math.min(100,v.percentual)+'%;--fill:'+(bad?'#ffa56b':'#a4eaab')+'">'+o.money(v.cmv)+'</div></div><dl>'+rows.map(([l,n])=>'<div><dt>'+l+'</dt><dd>'+o.money(n)+'</dd></div>').join('')+'</dl>'+
        '<p>'+(full?'Preço sugerido com despesas':'Preço para atingir as duas metas')+'</p><strong>'+(suggested==null?'Inviável':o.money(suggested))+'</strong>'+
        '<p>Por CMV · '+o.money(v.precoCMV)+' &nbsp; Por contribuição · '+o.money(v.precoMargem)+'</p>'+
        (full?'<p>Por margem final · '+o.money(v.precoFinal)+'</p><p>Para cobrir os custos · '+o.money(v.precoEquilibrio)+'</p>':'')+'</section>'+
        (negative||suggested==null?'<p class="warn">Revise o preço, os custos ou as metas. '+(negative?'Saldo negativo após rateio.':'Taxas e margem somam 100% ou mais.')+'</p>':'');
    }catch(e){output.innerHTML='<div class="start-art"><div><h3>Simulação</h3><p>'+o.escape(e.message)+'</p></div><img src="burger.svg" alt=""></div>';}
  },
  compare(r){
    const o=Operacao,m=r?.mix;
    if(!m?.itens.length)return '';
    const full=m.completo&&r.complete;
    const groups=new Map();
    for(const row of m.itens)for(const i of row.componentes){
      const g=groups.get(i.id)||{nome:i.nome,base:i.base,q:0,id:i.id};g.q+=i.consumo;groups.set(i.id,g);
    }
    const rows=[...groups.values()].map(i=>{
      const entries=r.sources.filter(e=>e.ingrediente_id===i.id);
      const real=entries.reduce((n,e)=>n+e.quantidade,0);
      return {nome:i.nome,expected:fmtQtd(i.q,i.base),real:r.complete?fmtQtd(real,i.base):'—',diff:full?fmtQtd(real-i.q,i.base):'—'};
    });
    return o.panel('Consumo real × teórico','<div class="op-total">Insumos previstos <b>'+o.money(m.insumos)+'</b> · Medidos <b>'+o.money(r.complete?r.medido:null)+'</b> · Diferença <b>'+o.money(full?r.medido-m.insumos:null)+'</b></div>'+
      '<p class="op-muted">Embalagem extra da ficha · '+o.money(m.embalagem)+' fora do comparativo. Venda a preço de ficha · '+o.money(m.venda)+'. Custos de compra, perdas, consumo interno e itens fora da ficha também afetam a diferença.</p>'+
      (!full?'<p class="warn">Comparação parcial. Confira o mix, a abertura, a contagem final e o estoque no fechamento.</p>':
        (r.medido>m.insumos?'<p class="warn">Consumo acima da ficha · '+o.money(r.medido-m.insumos)+' a mais. Perdas já incluídas no consumo · '+o.money(r.loss)+'.</p>':''))+
      o.table(rows,[['nome','Item da ficha'],['expected','Previsto'],['real','Medido'],['diff','Diferença']])+Conferencia.deviation(r)+
      '<details><summary>Vendas por produto</summary>'+o.table(m.itens,[['nome','Produto'],['qtd','Vendidos'],['insumos','Insumos / un','money'],['embalagem','Embalagem / un','money']])+'</details>');
  },
  mix(){
    const o=Operacao,s=o.state,prior=s.turno?.mix;
    const forms=s.fichas.filter(f=>f.status==='confirmado');
    let body=this.compare(s.resultado);
    if(!forms.length)return body+o.panel('Comece pelas fichas',o.button('Ver fichas técnicas','legacy:fichas'),'Confirme ao menos uma receita para comparar o consumo.');
    if(!this.active)return body+o.panel('Vendas por produto',o.button('Ir para Hoje','go:hoje'),'Abra um turno para lançar as quantidades vendidas.');
    const fields=forms.map(f=>o.input('mix-'+f.id,f.nome,prior?.itens.find(i=>i.id===f.id)?.qtd||'','inputmode="numeric" placeholder="0"')).join('');
    return body+o.panel('Quantidades vendidas',o.form('mix','<div class="op-grid three">'+fields+'</div><label class="op-check"><input type="checkbox" name="completo" '+(prior?.completo?'checked':'')+'> Todas as unidades vendidas estão representadas</label>','Salvar quantidades'),'Some os canais, sem cancelamentos. Salvar substitui as quantidades do turno usando as fichas atuais. Não altera saldos nem faturamento.');
  }
};
document.querySelector('#menu-toggle').onclick=()=>Studio.menu(true);
document.querySelector('#menu-close').onclick=document.querySelector('#veil').onclick=()=>Studio.menu(false);
document.querySelector('#refresh').onclick=()=>Studio.refresh();
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('menu-open')){Studio.menu(false);document.querySelector('#menu-toggle').focus();}});
document.addEventListener('input',e=>{
  if(e.target.closest('#sim')&&e.target.name!=='produto')Studio.calculate();
  if(e.target.closest('.stock-tools'))Studio.filter();
});
document.addEventListener('change',e=>{
  const field=e.target;
  if(field.name==='categoria'&&field.value==='__criar__'){
    const name=prompt('Nome da categoria de despesa')?.trim();
    field.selectedIndex=0;
    if(name)Operacao.execute(async()=>{
      const updated=await Operacao.request('POST','/operacao/config',{categoria:name});
      Operacao.state.categorias=updated.categorias;
      field.add(new Option(name,name,true,true),field.options.length-1);
      UI.toast('Categoria criada.');
    },field);
    return;
  }
  if(field.closest('#sim')&&field.name==='produto'){CustoCompleto.changeProduct(field);return;}
  const scope=field.closest('.op-model-row,[data-form=receive],[data-form=return],[data-form=exception]');
  if(scope&&['ingrediente_id','referencia','tipo'].includes(field.name))Studio.units(scope,true);
  if(field.closest('[data-form=cash],[data-form=receive]')&&['pago','tipo','origem','destino'].includes(field.name))Studio.options(field.form);
});
document.addEventListener('submit',e=>{if(e.target.id==='sim')e.preventDefault();});
