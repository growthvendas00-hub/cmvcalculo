'use strict';

const Operacao = {
  state: null,
  ingredients: [],
  sheet: null,
  model: null,
  screen: 'hoje',
  draftKey(f){return 'sheet:'+this.state.ator.id+':'+f.id+':'+f.versao;},
  newKey() { return Array.from(crypto.getRandomValues(new Uint8Array(16)), n=>n.toString(16).padStart(2,'0')).join(''); },
  escape(value) { return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
  money(value) { return value==null?'—':(value/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}); },
  amount(value) { return value==null?'':(value/100).toFixed(2); },
  date() { return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); },
  fmtDate(s) { return s?.split('-').reverse().join('/')||''; },
  input(name,label,value='',options='') { return '<label class="op-field"><span>'+this.escape(label)+'</span><input name="'+name+'" value="'+this.escape(value)+'" '+options+'></label>'; },
  select(name,label,values,selected='') {
    return '<label class="op-field"><span>'+this.escape(label)+'</span><select name="'+name+'">'+values.map(v=>{const [id,text]=Array.isArray(v)?v:[v,v];return '<option value="'+this.escape(id)+'" '+(id===selected?'selected':'')+'>'+this.escape(text)+'</option>';}).join('')+'</select></label>';
  },
  button(text,action,secondary=false) { return '<button type="button" class="'+(secondary?'btn-secondary':'btn-primary')+'" data-action="'+this.escape(action)+'">'+this.escape(text)+'</button>'; },
  form(type,body,text='Salvar') { return '<form class="op-form" data-form="'+type+'">'+body+'<div class="op-actions"><button type="submit" class="btn-primary">'+text+'</button></div></form>'; },
  panel(title,body,description='') { return '<section class="op-panel"><div class="op-panel-title"><h3>'+this.escape(title)+'</h3>'+(description?'<p>'+this.escape(description)+'</p>':'')+'</div>'+body+'</section>'; },
  async request(method,path,body) {
    const payload=JSON.stringify(body??null);
    let hash=2166136261;for(const c of method+path+payload)hash=Math.imul(hash^c.charCodeAt(0),16777619);
    const fingerprint=method+path+':'+(hash>>>0);
    let id;
    if(method!=='GET'&&!path.startsWith('/auth/')) { id=sessionStorage.getItem('ops-key:'+fingerprint)||Operacao.newKey();sessionStorage.setItem('ops-key:'+fingerprint,id); }
    const response=await fetch('/api'+path,{method,headers:{'Content-Type':'application/json',...(id?{'Idempotency-Key':id}:{})},...(method==='GET'?{}:{body:payload})});
    const result=await response.json();
    if(response.status===401){ Auth.exigirLogin(); throw new Error('Sessão expirada.'); }
    if(!response.ok){ if(response.status<500)sessionStorage.removeItem('ops-key:'+fingerprint); throw new Error(result.erro||'Não foi possível concluir.'); }
    if(id)sessionStorage.removeItem('ops-key:'+fingerprint);return result;
  },
  async load(screen=this.screen) {
    const version=this.version=(this.version||0)+1;
    this.screen=screen;
    const root=document.getElementById('ops-root'); if(!root)return;
    root.setAttribute('aria-busy','true');
    try {
      const state=await this.request('GET','/operacao/');
      if(this.version!==version)return;
      // Em estação compartilhada, a troca de usuário em outra aba invalida a tela antiga.
      if(this.state?.ator&&this.state.ator.id!==state.ator.id){location.reload();return;}
      this.state=state;this.ingredients=state.ingredientes;this.stale=false;this.loadedAt=Date.now();
      const actor=this.state.ator;
      Status.set(true);
      Studio.sync();
      document.getElementById('op-user').textContent=actor.nome.toLowerCase()===actor.role?actor.nome:actor.nome+' · '+actor.role;
      document.querySelectorAll('[data-gestor]').forEach(el=>el.hidden=actor.role!=='gestor');
      document.querySelectorAll('[data-fechador]').forEach(el=>el.hidden=actor.role==='cozinha');
      document.getElementById('btn-senha').hidden=actor.role!=='gestor';
      if(actor.role==='cozinha'&&!['hoje','folhas'].includes(this.screen))this.screen='hoje';
      this.render();
    }catch(e){ if(this.version!==version)return;this.stale=true;root.innerHTML='<div class="op-notice error" role="alert">'+this.escape(e.message)+'</div>'+this.button('Tentar novamente','reload'); }
    finally{if(this.version===version)root.removeAttribute('aria-busy');}
  },
  go(screen) {
    this.screen=screen;this.sheet=null;this.model=null;
    const target=document.querySelector('.tab[data-screen="'+screen+'"]');
    Studio.highlight(target);
    if(this.state&&!this.stale&&Date.now()-this.loadedAt<60000&&screen!=='fechar')this.render();
    else{
      document.querySelector('#ops-root').innerHTML='<h2>'+this.escape(target.querySelector('span').textContent)+'</h2><p>Atualizando dados…</p>';
      return this.load(screen);
    }
  },
  render() {
    const {turno:t,ator,resultado:r}=this.state;
    const heading={cmv:'Calculadora de CMV',mix:'Real × teórico',hoje:'Hoje',folhas:'Folhas operacionais',receber:'Compras e recebimentos',financeiro:'Financeiro',fechar:'Fechamento',relatorios:'Resultados e histórico',usuarios:'Equipe'}[this.screen];
    let content='<div class="op-page-heading"><div><div class="op-kicker">STUDIOBURGUER / '+this.escape(heading||'Operação').toUpperCase()+'</div><h2>'+this.escape(heading)+'</h2><p>'+ (t?this.fmtDate(t.data)+' · '+this.escape(t.nome)+' · '+(t.status==='aberto'?'Em andamento':'Publicado'):'Organize o expediente em um turno.')+'</p></div>'+(t?'<span class="op-status '+(t.status==='aberto'?'live':'done')+'"><i></i>'+ (t.status==='aberto'?'Turno aberto':'Turno encerrado')+'</span>':'')+'</div>';
    if(this.screen==='cmv')content+=Studio.calculator();
    else if(this.screen==='mix')content+=Studio.mix();
    else if(this.screen==='usuarios') content+=this.users();
    else if(this.screen==='relatorios') content+=this.reports();
    else if(this.screen==='folhas') content+=(!this.model&&!this.sheet&&ator.role!=='cozinha'?Studio.inventoryBar():'')+this.sheets();
    else if(this.screen==='hoje')content+=Studio.home()+this.home()+Conferencia.agenda(r)+(Studio.manager?Conferencia.shopping(this.ingredients):'');
    else if(!t||t.status!=='aberto')content+=this.panel('Turno necessário','<p class="op-muted">Abra um turno para registrar novos fatos.</p>'+this.button('Ir para Hoje','go:hoje'));
    else if(this.screen==='receber')content+=this.receiving();
    else if(this.screen==='financeiro')content+=this.financial();
    else if(this.screen==='fechar')content+=this.closing();
    document.getElementById('ops-root').innerHTML=content;
    Studio.hydrate();
    Conferencia.mount();
    Equipe.mount();
    if(this.screen==='usuarios')this.loadUsers();
  },
  home() {
    const {turno:t,resultado:r,ator}=this.state;
    if(!t||t.status==='publicado')return (t&&r?this.metrics(r):'')+(ator.role==='cozinha'?this.panel('Aguardando abertura','<p>O responsável pelo fechamento abre o turno.</p>'):this.panel('Abrir turno',this.form('open','<div class="op-grid three">'+this.input('data','Data operacional',this.date(),'type="date" required')+this.input('nome','Nome do turno','Noite','required')+this.input('fundo','Fundo contado (R$)','','inputmode="decimal" required placeholder="0,00"')+'</div>','Abrir turno')));
    let tasks=[['Folhas de trabalho','Imprimir, transcrever e publicar as contagens.','folhas']];
    if(ator.role!=='cozinha') tasks.push(['Compras e recebimentos','Entrada física, valor e pagamento.','receber'],['Financeiro','Canais, entregadores, despesas e contas.','financeiro'],['Fechamento','Conferir pendências e publicar resultado.','fechar']);
    return (r?this.metrics(r):'')+'<div class="op-work"><div><h3>Ações do turno</h3><div class="op-task-list">'+tasks.map(([name,desc,target])=>'<button type="button" class="op-task" data-action="go:'+target+'"><span><strong>'+name+'</strong><small>'+desc+'</small></span><b>›</b></button>').join('')+'</div></div><div><h3>Pendências '+(r?'('+r.pending.length+')':'')+'</h3>'+this.pending(r)+'</div></div>';
  },
  metrics(r) {
    const entries=[['Receita informada',r.bruto],[r.complete?'CMV medido':r.cmv==null?'CMV pendente':'CMV estimado',r.cmv],['Margem de contribuição',r.margem],[r.pending?.length?'Resultado operacional parcial':'Resultado operacional',r.operacional]];
    return '<div class="op-metrics">'+entries.map(([name,value])=>'<div><span>'+this.escape(name)+'</span><strong class="'+(value<0?'op-neg':'')+'">'+this.money(value)+'</strong></div>').join('')+'</div>';
  },
  pending(r) {
    if(!r)return '<p class="op-muted">Acompanhe as folhas do turno na área da cozinha.</p>';
    return r.pending.length?'<ul class="op-pending">'+r.pending.map(s=>{
      const dest=/^(Vendas|Taxa|Dinheiro em trânsito)/.test(s)?'financeiro':/^(Folha|Cobertura|Movimento|Sobra)/.test(s)?'folhas':'fechar';
      return '<li><i></i>'+(dest===this.screen?this.escape(s):'<button data-action="go:'+dest+'">'+this.escape(s)+' <b>→</b></button>')+'</li>';
    }).join('')+'</ul>':'<p class="op-muted">Nenhuma pendência financeira identificada nesta visão.</p>';
  },
  sheets() {
    const {turno:t,modelos,folhas,ator}=this.state;
    if(this.sheet)return this.sheetForm(this.sheet);
    if(this.model)return this.modelForm(this.model);
    let html='<div class="op-panel-title op-between"><h3>Modelos de trabalho</h3>'+(ator.role==='gestor'?this.button('+ Novo modelo','model:new'):'')+'</div>';
    html+=modelos.length?'<div class="op-list">'+modelos.map(m=>'<article class="op-list-row"><div><strong>'+this.escape(m.nome)+'</strong><p>'+this.escape(m.setor)+' · '+m.linhas.length+' linha(s) · versão '+m.versao+' · '+this.escape(m.frequencia)+'</p></div><div class="op-actions">'+(ator.role==='gestor'?this.button('Editar','model:'+m.id,true):'')+(t?.status==='aberto'?this.button('Gerar folha','generate:'+m.id):'')+'</div></article>').join('')+'</div>':'<div class="op-empty"><strong>Sem modelos cadastrados</strong><p>Monte uma folha com os itens reais da cozinha, na ordem da bancada.</p></div>';
    html+='<h3 class="op-spaced">Folhas do turno</h3>';
    html+=folhas.length?'<div class="op-list">'+folhas.map(f=>'<article class="op-list-row"><div><strong>'+this.escape(f.modelo.nome)+'</strong><p>'+this.escape(f.status)+' · '+this.escape(f.id.slice(0,8))+'</p></div><div class="op-actions">'+this.button('Abrir','sheet:'+f.id,true)+'</div></article>').join('')+'</div>':'<p class="op-muted">Nenhuma folha emitida para este turno.</p>';
    if(t?.status==='aberto'&&ator.role!=='cozinha')html+=this.panel('Ocorrência avulsa',this.form('exception','<div class="op-grid three">'+this.select('tipo','Tipo', [['perda','Perda'],['consumo','Consumo interno / extra'],...(ator.role==='gestor'?[['ajuste','Ajuste de saldo'],['ajuste_retroativo','Ajuste retroativo']]:[])])+this.select('ingrediente_id','Item',[['','Selecione'],...this.ingredients.map(i=>[i.id,i.nome])])+this.input('quantidade','Quantidade (saldo final em ajuste)','','inputmode="decimal" required')+this.select('unidade','Unidade',['un','g','kg','ml','L',['emb','Embalagem']])+this.input('motivo','Motivo obrigatório','','required')+this.input('origem_folha','ID da folha original (retroativo)')+'</div>','Registrar ocorrência'),'Use apenas para fatos que ainda não constam de uma folha.');
    return html;
  },
  modelForm(m) {
    const rows=m.linhas?.length?m.linhas:[{tipo:'contagem',unidade:'un'}];
    return this.panel(m.id?'Editar modelo':'Novo modelo', '<form class="op-form" data-form="model"><div class="op-grid three">'+this.input('nome','Nome',m.nome,'required')+this.input('setor','Setor',m.setor||'Cozinha','required')+this.select('frequencia','Frequência',[['diaria','Diária'],['periodica','Periódica']],m.frequencia||'diaria')+this.input('finalidade','Finalidade',m.finalidade)+this.input('instrucoes','Instruções curtas',m.instrucoes)+'</div><div id="model-lines" class="op-model-lines">'+rows.map((r,i)=>this.modelRow(r,i)).join('')+'</div>'+this.button('+ Linha','add-row',true)+'<div class="op-actions"><button class="btn-primary">Salvar modelo</button>'+this.button('Voltar','reset',true)+'</div></form>','Selecione ingredientes já existentes. Arranje as linhas na ordem do percurso.');
  },
  modelRow(row,index) {
    const types=[['abertura','Contagem de abertura'],['contagem','Contagem final'],['perda','Perda / descarte'],['consumo','Consumo interno / extra'],['producao','Produção'],['despesa','Despesa'],['entrega','Entregador']];
    return '<div class="op-model-row"><span class="op-row-number">'+(index+1)+'</span>'+this.select('tipo','Atividade',types,row.tipo||'contagem')+this.select('ingrediente_id','Item',[['','Selecionar'],...this.ingredients.map(i=>[i.id,i.nome])],row.ingrediente_id||'')+this.select('unidade','Unidade',[['','Automática'],'un','kg','g','L','ml',['emb','Embalagem'],['levas','Levas']],row.unidade||'')+this.input('nome','Nome (despesa/entrega)',row.ingrediente_id?'':row.nome||'')+'<div class="op-row-buttons">'+this.button('↑','up-row',true)+this.button('↓','down-row',true)+this.button('Remover','remove-row',true)+'</div></div>';
  },
  types(type){return {abertura:'Abertura',contagem:'Contagem final',perda:'Perda',consumo:'Consumo / extra',producao:'Produção',despesa:'Despesa',entrega:'Entregas'}[type];},
  sheetForm(f) {
    const draftKey=this.draftKey(f);
    let local={};try{local=JSON.parse(sessionStorage.getItem(draftKey)||localStorage.getItem(draftKey)||'{}')}catch{}
    const values=f.status==='rascunho'?{...f.valores,...local}:f.valores;
    const locked=f.status!=='rascunho', canPublish=this.state.ator.role!=='cozinha';
    const rows=f.modelo.linhas.map(r=>{
      const v=values[r.id]||{};
      const unit=r.unidade==='emb'?(r.embalagem?.nome||'embalagem'):r.unidade;
      const val=v.valor??'';
      const result=f.publicacoes?.at(-1)?.efeitos?.find(e=>e.linha===r.id);
      const ing=this.ingredients.find(i=>i.id===r.ingrediente_id);
      let expected='';
      if(['abertura','contagem'].includes(r.tipo)&&ing&&val!==''){const factor=r.unidade==='emb'?conteudoBaseEmb(r.embalagem):(UNIDADES[r.unidade]?.fator||1);const prior=(Number(ing.estoque_atual)||0)/factor;expected='Saldo atual: '+prior.toLocaleString('pt-BR',{maximumFractionDigits:3})+' · diferença: '+(Number(String(val).replace(',','.'))-prior).toLocaleString('pt-BR',{maximumFractionDigits:3})+' '+unit;}
      if(locked&&result?.diferenca!==undefined)expected='Diferença na publicação: '+result.diferenca+' '+result.unidade;
      return '<div class="op-sheet-row" data-line="'+r.id+'"><div class="op-sheet-label"><span>'+r.ordem+' · '+this.types(r.tipo)+'</span><strong>'+this.escape(r.nome)+'</strong><small>'+this.escape(unit)+'</small><small class="op-difference">'+this.escape(expected)+'</small></div><div class="op-sheet-fields">'+this.select('status','Estado',[['pendente','Pendente'],['confirmado','Conferido'],['nao_contado','Não contado'],['estimado','Estimado']],v.status||'pendente')+this.input('valor','Quantidade / valor',val,'inputmode="decimal" placeholder="—"')+(r.tipo==='producao'?this.input('rendimento','Rendimento real ('+r.unidade_base+')',v.rendimento??'','inputmode="decimal" placeholder="Padrão"'):'')+(r.tipo==='entrega'?this.input('diaria','Diária (R$)',(local[r.id]?v.diaria:this.amount(v.diaria)),'inputmode="decimal"')+this.input('por_corrida','Por corrida (R$)',(local[r.id]?v.por_corrida:this.amount(v.por_corrida)),'inputmode="decimal"')+this.input('adicional','Adicional (R$)',(local[r.id]?v.adicional:this.amount(v.adicional)),'inputmode="decimal"')+this.input('custodia','Dinheiro recebido dos clientes',(local[r.id]?v.custodia:this.amount(v.custodia)),'inputmode="decimal"'):'')+this.input('motivo','Motivo / observação',v.motivo||'')+'</div></div>';
    }).join('');
    return this.panel(f.modelo.nome,'<div class="op-sheet-meta"><div><strong>'+this.escape(f.modelo.setor)+'</strong><p>'+this.fmtDate(f.data)+' · '+this.escape(f.turno)+' · '+this.escape(f.id)+' · modelo v'+f.modelo.versao+'</p></div>'+this.button('Imprimir / PDF','print',true)+'</div><p class="op-muted">'+this.escape(f.modelo.instrucoes||'Preencha o que foi efetivamente conferido. Campos em branco permanecem pendentes.')+'</p><form class="op-form" data-form="sheet"><fieldset '+(locked?'disabled':'')+' class="op-no-border">'+rows+'</fieldset><div class="op-actions">'+(!locked?'<button class="btn-primary">Salvar rascunho</button>':'')+(!locked&&canPublish?this.button('Salvar e publicar','publish'):'')+(f.status==='publicada'&&this.state.ator.role==='gestor'?this.button('Retificar folha','rectify',true):'')+(!locked&&this.state.ator.role==='gestor'?this.button('Cancelar rascunho','cancel-sheet',true):'')+this.button('Voltar','reset',true)+'</div></form>');
  },
  printSheet() {
    const f=this.sheet;if(!f)return;
    const root=document.getElementById('op-print');
    root.innerHTML='<h1>StudioBurguer · '+this.escape(f.modelo.nome)+'</h1><p>'+this.fmtDate(f.data)+' · '+this.escape(f.turno)+' · '+this.escape(f.modelo.setor)+' · versão '+f.modelo.versao+'</p><p>ID '+this.escape(f.id)+'</p><p>'+this.escape(f.modelo.instrucoes||'Anote os valores conferidos. Zero deve ser escrito como 0.')+'</p><table><thead><tr><th>Nº</th><th>Atividade / item</th><th>Unidade</th><th>Valor</th><th>Observações</th></tr></thead><tbody>'+f.modelo.linhas.map(r=>'<tr><td>'+r.ordem+'</td><td>'+this.types(r.tipo)+' · '+this.escape(r.nome)+'</td><td>'+this.escape(r.unidade==='emb'?r.embalagem?.nome||'emb':r.unidade)+'</td><td></td><td>'+ (r.tipo==='producao'?'Rendimento ('+this.escape(r.unidade_base)+'): ______ ':r.tipo==='entrega'?'Diária: ____ / corrida: ____ / adicional: ____ / dinheiro clientes: ____':'')+'</td></tr>').join('')+'</tbody></table><p class="op-sign">Responsável: _____________________________________</p>';
    window.print();
  },
  receiving() {
    const t=this.state.turno;
    const itemOptions=[['','Selecione'],...this.ingredients.filter(i=>!i.receita).map(i=>[i.id,i.nome])];
    const unitOptions=['un','kg','g','L','ml',['emb','Embalagem']];
    const quick=Studio.manager?'<details class="op-panel" id="quick-add" '+(itemOptions.length===1?'open':'')+'><summary>+ Cadastrar item ou embalagem</summary>'+this.form('quick','<div class="op-grid three">'+this.input('nome','Nome do item','','required')+this.input('categoria','Categoria','','list="stock-categories" placeholder="Escolha ou digite"')+this.select('unidade_base','Como o item será usado?',[['g','Peso · kg ou g'],['ml','Volume · L ou ml'],['un','Unidades']])+this.input('pacote','Nome do pacote (opcional)','','placeholder="Fardo, saco, caixa…"')+this.input('conteudo','Conteúdo por pacote em g, ml ou un','','inputmode="decimal"')+'</div>','Cadastrar e selecionar')+'</details>':'';
    return quick+this.panel('Novo recebimento',this.form('receive','<p class="receive-hint op-muted"></p><div class="op-grid three">'+this.select('ingrediente_id','Ingrediente / embalagem',itemOptions)+this.input('quantidade','Quantidade','','inputmode="decimal" required')+this.select('unidade','Unidade',unitOptions)+this.input('valor','Valor total (R$)','','inputmode="decimal" required')+this.input('fornecedor','Fornecedor','','required list="purchase-suppliers"')+'<datalist id="purchase-suppliers">'+(this.state.fornecedores||[]).map(n=>'<option value="'+this.escape(n)+'"></option>').join('')+'</datalist>'+this.input('documento','Nota / referência','','required')+this.select('conta','Conta se pago',[['dinheiro','Dinheiro'],['banco','Banco'],['pix','Pix']])+'<label class="op-check"><input type="checkbox" name="pago"> Pago no recebimento</label></div>','Registrar recebimento'),'A compra entra no estoque e gera uma obrigação. Se paga, a obrigação é baixada no mesmo lançamento.')+this.panel('Recebimentos neste turno',this.table(t.despesas.filter(e=>e.tipo==='compra'),[['nome','Item'],['fornecedor','Fornecedor'],['documento','Referência'],['valor','Valor','money']]))+this.panel('Devolução a fornecedor',this.form('return','<div class="op-grid three">'+this.select('referencia','Compra',[['','Selecione'],...t.despesas.filter(e=>e.tipo==='compra').map(e=>[e.id,e.nome+' · '+e.documento+' · '+this.money(e.valor)])])+this.input('quantidade','Quantidade','','inputmode="decimal" required')+this.select('unidade','Unidade',unitOptions)+this.input('motivo','Motivo','','required')+this.select('conta_reembolso','Conta do reembolso (se pago)',[['','Não se aplica'],'dinheiro','pix','banco'])+'</div>','Registrar devolução'));
  },
  financial() {
    const {turno:t,resultado:r,canais,categorias}=this.state;
    const firstPending=canais.find(name=>!t.vendas[name]||t.vendas[name].status==='pendente');
    const sales=canais.map(name=>{
      const v=t.vendas[name]||{},a=f=>this.amount(v[f]);
      const field=(f,l)=>this.input(f,l,a(f),'inputmode="decimal" placeholder="0,00"');
      const advanced=[['frete','Frete próprio'],['desconto','Desconto da loja'],['estorno','Estornos'],['cupom_plataforma','Cupom pago pelo canal'],['cancelamentos','Cancelados (fora do bruto)'],['taxa_pagamento','Taxa retida do cartão'],['tributo','Tributos sobre venda'],['entregador','Dinheiro com entregador']];
      return '<details class="op-channel" '+(name===firstPending?'open':'')+'><summary><strong>'+this.escape(name)+'</strong><span>'+this.escape(v.status||'Pendente')+' · '+this.money(v.bruto)+'</span></summary>'+
        '<form class="op-form" data-form="channel" data-channel="'+this.escape(name)+'"><div class="op-grid two">'+
        this.select('status','Situação',[['confirmado','Com vendas'],['sem_movimento','Sem movimento'],['pendente','Pendente']],v.status||'confirmado')+
        this.input('fonte','Relatório / período',v.fonte||'')+'</div>'+
        '<div class="op-channel-values" '+(v.status&&v.status!=='confirmado'?'hidden':'')+'><div class="op-grid three">'+
        field('bruto','Itens vendidos (R$)')+field('taxa','Taxa retida da plataforma')+field('dinheiro','Dinheiro na loja')+field('pix','Pix recebido')+field('cartao','Cartão a receber')+field('plataforma','Plataforma a receber')+'</div>'+
        '<details class="op-extra" '+(advanced.some(([f])=>v[f])?'open':'')+'><summary>Descontos, frete, tributos e outros ajustes</summary><div class="op-grid three">'+advanced.map(([f,l])=>field(f,l)).join('')+'</div></details>'+
        '<label class="op-check"><input type="checkbox" name="taxa_estimada" '+(v.taxa_estimada?'checked':'')+'> Taxa provisionada</label>'+
        '<label class="op-check"><input type="checkbox" name="exclusivo" '+(v.exclusivo?'checked':'')+'> Origem exclusiva, sem sobreposição</label>'+
        '<label class="op-check"><input type="checkbox" name="zeros_confirmados" '+(v.zeros_confirmados?'checked':'')+'> Campos vazios são zeros conferidos</label></div>'+
        '<button class="btn-primary">Salvar canal</button></form></details>';
    }).join('');
    const obligations=r.payables.filter(e=>e.saldo>0);
    const acct=['dinheiro','pix','entregador','banco'];
    return Equipe.day()+this.panel('Vendas por canal',sales,'Informe o bruto sem pedidos cancelados e os meios de cobrança após desconto e estorno. Cupons financiados pelo canal integram o recebível do canal.')+
      this.panel('Entregadores',this.form('delivery','<div class="op-grid three">'+this.input('nome','Nome','','required list="op-drivers"')+'<datalist id="op-drivers">'+(this.state.entregadores||[]).map(d=>'<option value="'+this.escape(d.nome)+'"></option>').join('')+'</datalist>'+this.input('corridas','Corridas','','inputmode="numeric"')+this.input('diaria','Diária (R$)','','inputmode="decimal"')+this.input('por_corrida','Por corrida (R$)','','inputmode="decimal"')+this.input('adicional','Adicional (R$)','','inputmode="decimal"')+this.input('custodia','Dinheiro recebido dos clientes','','inputmode="decimal"')+'</div>','Registrar entregador')+this.table(t.entregas,[['nome','Entregador'],['corridas','Corridas'],['valor','Devido','money'],['custodia','Com o entregador','money']])+this.table(r.courierAccounts||[],[['nome','Prestação de contas'],['recebidos','Clientes','money'],['suprimentos','Troco / suprimento','money'],['prestado','Prestado','money'],['saldo','Saldo','money']]))+
      this.panel('Despesas e custos',this.form('expense','<div class="op-grid three">'+this.input('nome','Descrição','','required')+this.select('categoria','Categoria',categorias)+this.select('tipo','Natureza',[['variavel','Variável'],['operacional','Despesa operacional'],['financeira','Financeira / tributos finais'],['fixo','Fixo (obrigação)']])+this.input('valor','Valor (R$)','','inputmode="decimal" required')+'</div>','Registrar despesa')+this.table(t.despesas,[['nome','Descrição'],['tipo','Natureza'],['valor','Valor','money']]))+
      this.panel('Caixa e pagamentos',this.form('cash','<div class="op-grid three">'+this.select('tipo','Movimento',[['pagamento','Pagar obrigação'],['suprimento','Suprimento'],['retirada','Sangria / retirada'],['transferencia','Transferência / acerto']])+this.select('origem','Sai de',acct)+this.select('destino','Entra em',[['','Não se aplica'],...acct])+this.select('referencia','Obrigação / entregador', [['','Selecionar'],...obligations.map(o=>[o.id,o.nome+' · '+this.money(o.saldo)]),...(r.courierAccounts||[]).filter(c=>c.saldo>0&&!obligations.some(o=>o.id===c.id)).map(c=>[c.id,c.nome+' · trânsito '+this.money(c.saldo)])])+this.input('valor','Valor (R$)','','inputmode="decimal" required')+this.input('motivo','Motivo','','required')+'</div>','Registrar movimento')+this.table(t.caixa,[['tipo','Movimento'],['motivo','Motivo'],['valor','Valor','money']])+'<div class="op-total">Caixa esperado <b>'+this.money(r.drawer)+'</b> · Em trânsito <b>'+this.money(r.transit)+'</b></div>')+
      this.panel('Recebíveis e conciliação',this.form('settle','<div class="op-grid three">'+this.select('lote','Lote em aberto',[['','Selecione'],...r.receivables.filter(e=>e.saldo>0).map(e=>[JSON.stringify([e.turno_id,e.canal,e.meio]),e.data+' · '+e.canal+' · '+e.meio+' · '+this.money(e.saldo)])])+this.input('valor','Valor recebido','','inputmode="decimal" required')+this.input('referencia','Referência do extrato','','required')+this.input('alocado','Previsto baixado (se diferente)','','inputmode="decimal"')+this.input('motivo','Motivo da diferença')+this.input('taxa_real','Taxa efetiva (se corrigida)','','inputmode="decimal"')+this.input('motivo_taxa','Motivo da correção da taxa')+'</div>','Confirmar recebimento')+this.table(r.receivables,[['data','Data'],['canal','Canal'],['meio','Meio'],['previsto','Previsto','money'],['saldo','Em aberto','money']]))+
      Conferencia.agenda(r,true)+
      (this.state.ator.role==='gestor'?this.panel('Retificação financeira',this.form('void-finance','<div class="op-grid two">'+this.select('registro','Registro a retificar',[['','Selecione'],...['despesas','entregas','caixa','liquidacoes'].flatMap(c=>t[c].filter(e=>!e.folha_id&&e.tipo!=='compra').map(e=>[JSON.stringify([c,e.id]),(e.nome||e.motivo||e.referencia||c)+' · '+this.money(e.valor)]))])+this.input('motivo','Motivo','','required')+'</div>','Retificar registro'))+this.panel('Configurações',this.form('config','<div class="op-grid two">'+this.input('canal','Adicionar canal')+this.input('categoria','Adicionar categoria')+'</div>')+this.form('config','<div class="op-grid three">'+this.input('competencia','Mês de apropriação',this.date().slice(0,7),'type="month"')+this.input('total_fixo','Total mensal (vazio usa Custos Fixos)','','inputmode="decimal"')+this.input('dias','Dias de operação (vazio = calendário)','','placeholder="1, 2, 3..."')+'</div>','Definir apropriação')):'');
  },
  table(rows,columns) {
    if(!rows?.length)return '<p class="op-muted op-table-empty">Nenhum registro.</p>';
    return '<div class="op-table-wrap"><table class="op-table"><thead><tr>'+columns.map(([,label,type])=>'<th class="'+(type==='money'?'number':'')+'">'+this.escape(label)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+columns.map(([key,label,type])=>'<td data-label="'+this.escape(label)+'" class="'+(type==='money'?'number':'')+'">'+this.escape(type==='money'?this.money(row[key]):row[key]??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  },
  closing() {
    const {turno:t,resultado:r}=this.state;
    return this.metrics(r)+'<div class="op-work"><div>'+this.panel('Checklist do turno',this.pending(r)+'<div class="op-actions">'+this.button('Folhas','go:folhas',true)+this.button('Financeiro','go:financeiro',true)+'</div>')+'</div><div>'+this.panel('Conferência',this.form('review','<div class="op-grid two">'+this.input('contado','Dinheiro contado (R$)',this.amount(t.contado),'inputmode="decimal"')+this.input('estimativa','Estimativa adicional de CMV (R$)',this.amount(t.estimativa),'inputmode="decimal"')+this.input('fixos','Fixos apropriados (R$)',this.amount(t.fixos),'inputmode="decimal"')+this.input('justificativa','Justificativa da diferença',t.justificativa||'')+'</div>'+[['estoque_completo','Entradas e estoque conferidos'],['despesas_conferidas','Despesas conferidas'],['entregas_conferidas','Entregadores conferidos'],['despesa_financeira_confirmada','Financeiras e tributos finais conferidos']].map(([k,l])=>'<label class="op-check"><input type="checkbox" name="'+k+'" '+(t[k]?'checked':'')+'>'+l+'</label>').join(''),'Salvar conferência'))+'</div></div>'+this.summary(r)+this.panel('Publicar fechamento',this.form('close', '<p class="op-muted">O resultado ficará registrado em uma revisão. A cobertura e as pendências viajarão junto com os valores.</p>'+(this.state.ator.role==='gestor'?'<label class="op-check"><input type="checkbox" name="provisorio"> Publicar provisório com pendências</label>'+this.input('motivo','Motivo da publicação provisória') : ''),'Publicar fechamento'));
  },
  summary(r) {
    const rows=[['Receita bruta',r.bruto],['Receita líquida',r.liquido],['CMV medido',r.medido],['Consumo registrado fora da cobertura',r.consumo_registrado],['Estimativa adicional',r.estimativa],['CMV total',r.cmv],['Perdas registradas (já no CMV)',r.loss],['Taxas (já nos variáveis)',r.fees],['Entregadores (já nos variáveis)',r.deliveryCost],['Custos variáveis',r.variaveis],['Margem de contribuição',r.margem],['Fixos apropriados',r.fixos],['Resultado operacional',r.operacional],['Resultado final estimado',r.final],['Caixa esperado',r.drawer],['Caixa contado',r.contado],['Diferença',r.diff],['Fluxo de caixa do turno',r.flow],['Recebido (incl. em trânsito)',r.received],['Recebíveis',r.receber],['Obrigações em aberto',r.pagar]];
    return Equipe.costs(r)+Equipe.summary(r)+Studio.compare(r)+this.panel('Composição do resultado','<p class="op-muted">Cobertura física: '+r.coverage.count+' de '+r.coverage.total+' itens. '+(r.complete?'Contagem de abertura e final disponíveis.':'CMV integral ainda não medido.')+'</p><dl class="op-ledger">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+this.money(v)+'</dd></div>').join('')+'</dl><details><summary>Registros de consumo</summary>'+this.table(r.sources,[['nome','Item'],['tipo','Tipo'],['valor','Valor','money']])+'</details><details><summary>Registros financeiros</summary><h4>Vendas</h4>'+this.table(Object.entries(r.composition.vendas).map(([canal,v])=>({canal,...v})),[['canal','Canal'],['status','Estado'],['fonte','Fonte'],['bruto','Bruto','money'],['taxa','Taxa','money']])+'<h4>Despesas</h4>'+this.table(r.composition.despesas,[['nome','Descrição'],['valor','Valor','money']])+'<h4>Entregadores</h4>'+this.table(r.composition.entregas,[['nome','Nome'],['valor','Valor','money']])+'</details>');
  },
  reports() {
    const {historico=[],turno:t,ator,auditoria=[]}=this.state;
    const filter=this.reportFilter||'30';
    const date=new Date(this.date()+'T12:00:00');
    if(filter==='week')date.setDate(date.getDate()-((date.getDay()+6)%7));
    else if(filter==='month')date.setDate(1);
    else if(filter!=='all')date.setDate(date.getDate()-Number(filter)+1);
    const start=date.toISOString().slice(0,10);
    const today=new Date(this.date()+'T12:00:00');
    const periodDays=Math.round((today-date)/86400000)+1;
    const priorStart=new Date(date);priorStart.setDate(priorStart.getDate()-periodDays);
    const previous=filter==='all'?[]:historico.filter(h=>h.data>=priorStart.toISOString().slice(0,10)&&h.data<start);
    const entries=historico.filter(h=>filter==='all'||(h.data>=start&&h.data<=this.date())).map(h=>({id:h.id,data:h.data,nome:h.nome,versao:h.versao,revisoes:h.revisoes,status:h.provisorio?'Provisório':'Publicado',...h.resultado}));
    const total=key=>entries.reduce((n,r)=>n+(r[key]??0),0);
    const known=key=>entries.every(r=>r[key]!=null)?total(key):null;
    const prev=key=>previous.length&&previous.every(r=>r.resultado[key]!=null)?previous.reduce((n,r)=>n+r.resultado[key],0):null;
    const aggregate={bruto:total('bruto'),cmv:known('cmv'),margem:known('margem'),operacional:known('operacional'),complete:entries.every(r=>r.complete),pending:entries.filter(r=>r.status==='Provisório')};
    const costs=Object.create(null),channels=Object.create(null),losses=Object.create(null);
    for(const day of entries){
      for(const [name,v] of Object.entries(day.composition.vendas))if(v.status==='confirmado')channels[name]=(channels[name]||0)+v.bruto+v.frete;
      for(const e of day.composition.despesas.filter(e=>['variavel','operacional','financeira'].includes(e.tipo)))costs[e.categoria]=(costs[e.categoria]||0)+e.valor;
      costs['Taxas']=(costs['Taxas']||0)+day.fees;costs['Entregadores']=(costs['Entregadores']||0)+day.deliveryCost;
      for(const e of day.sources.filter(e=>e.tipo==='perda')){const key=e.nome+' · '+(e.motivo||'Descarte');losses[key]=(losses[key]||0)+e.valor;}
    }
    const bars=(values)=>{const rows=Object.entries(values).filter(([,v])=>v!==0).sort((a,b)=>b[1]-a[1]);const max=Math.max(1,...rows.map(([,v])=>Math.abs(v)));return rows.length?'<div class="op-bars">'+rows.map(([k,v])=>'<div class="op-bar"><div><span>'+this.escape(k)+'</span><strong>'+this.money(v)+'</strong></div><div class="op-bar-track"><i style="width:'+Math.min(100,Math.abs(v)/max*100)+'%"></i></div></div>').join('')+'</div>':'<p class="op-muted">Sem registros no período.</p>';};
    const percentage=(a,b)=>a!=null&&b>0?(a/b*100).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%':'—';
    return '<div class="op-between"><span class="op-muted">'+entries.length+' fechamento(s) · '+aggregate.pending.length+' provisório(s)</span><label class="op-field"><span>Período</span><select id="op-report-period"><option value="1" '+(filter==='1'?'selected':'')+'>Hoje</option><option value="week" '+(filter==='week'?'selected':'')+'>Semana atual</option><option value="month" '+(filter==='month'?'selected':'')+'>Mês atual</option><option value="7" '+(filter==='7'?'selected':'')+'>7 dias</option><option value="30" '+(filter==='30'?'selected':'')+'>30 dias</option><option value="all" '+(filter==='all'?'selected':'')+'>Todo o histórico</option></select></label></div>'+
      (entries.length?this.metrics(aggregate)+'<div class="op-total">CMV sobre receita líquida <b>'+percentage(known('cmv'),total('liquido'))+'</b> · Margem de contribuição <b>'+percentage(known('margem'),total('liquido'))+'</b></div>':'')+
      (entries.length&&entries.some(r=>r.custo_funcionar!==undefined)?'<div class="op-total">Custo para operar no período <b>'+this.money(known('custo_funcionar'))+'</b> · Equipe <b>'+this.money(known('teamCost'))+'</b></div><p class="op-muted">Soma dos turnos selecionados. Dados incompletos ou anteriores ao indicador deixam o total pendente. A equipe já integra o custo de operar.</p>':'')+
      '<div class="op-work">'+this.panel('Faturamento por canal',bars(channels))+this.panel('Custos e despesas por categoria',bars(costs))+'</div>'+this.panel('Perdas por item e motivo',bars(losses))+(filter!=='all'?this.panel('Comparação de períodos equivalentes',this.table([['bruto','Receita bruta'],['cmv','CMV'],['operacional','Resultado operacional']].map(([key,nome])=>({nome,atual:entries.length?known(key):null,anterior:prev(key)})),[['nome','Indicador'],['atual','Período atual','money'],['anterior','Período anterior','money']]),'Fechamentos no período atual: '+entries.length+' · anterior de mesma duração: '+previous.length):'')+
      Conferencia.period(entries)+
      this.panel('Fechamentos publicados',this.table(entries,[['data','Data'],['nome','Turno'],['status','Situação'],['bruto','Receita','money'],['cmv','CMV','money'],['operacional','Resultado','money'],['diff','Diferença','money']]))+
      entries.map(h=>'<details class="op-panel"><summary>'+this.fmtDate(h.data)+' · '+this.escape(h.nome)+' · versão '+h.versao+'</summary>'+this.summary(h)+(h.revisoes||[]).map(r=>'<details><summary>Revisão anterior '+r.versao+' · '+this.escape(r.at)+'</summary>'+this.summary(r.resultado)+'</details>').join('')+'</details>').join('')+
      (t?.status==='publicado'&&ator.role==='gestor'?this.form('reopen',this.input('motivo','Motivo da reabertura','','required'),'Reabrir último turno'):'')+(ator.role==='gestor'?this.panel('Trilha operacional',this.table(auditoria.map(a=>({...a,at:new Date(a.at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})})),[['at','Data e hora'],['nome','Responsável'],['action','Ação'],['target','Referência']])):'');
  },
  users() { return Equipe.page()+'<details id="team-accesses" class="op-panel"><summary>Acessos ao painel — opcional, somente se outra pessoa for usar o sistema</summary>'+this.panel('Acessos ao painel',this.form('user','<p class="op-muted">Este formulário cria login. O cadastro de funcionário ou motoboy acima não cria acesso ao sistema.</p><div class="op-grid three">'+this.input('nome','Nome','','required')+this.select('role','Função',[['cozinha','Cozinha'],['fechador','Fechador']])+this.input('senha','Senha','','type="password" minlength="8" required autocomplete="new-password"')+'</div>','Criar acesso')+'<div id="op-users"></div>')+'</details>'; },
  async loadUsers(){try{const u=await this.request('GET','/auth/usuarios');const box=document.getElementById('op-users');if(!box)return;box.innerHTML=u.map(x=>'<div class="op-list-row"><span>'+this.escape(x.nome)+' · '+this.escape(x.role)+'</span>'+(x.ativo?this.button('Desativar','disable:'+x.id,true):'<span>Desativado</span>')+'</div>').join('');}catch(e){UI.toast(e.message,'erro');}},
  read(form) {
    const result=Object.fromEntries(new FormData(form));for(const box of form.querySelectorAll('input[type=checkbox]'))result[box.name]=box.checked;return result;
  },
  readSheet(form) {
    const values={};for(const line of form.querySelectorAll('[data-line]')){
      const fields=Object.fromEntries([...line.querySelectorAll('input,select')].map(e=>[e.name,e.value]));

      values[line.dataset.line]=fields;
    }return values;
  },
  async saveSheet(publish=false) {
    const form=document.querySelector('[data-form=sheet]'),f=this.sheet;
    const values=this.readSheet(form),version=f.versao;
    const r=await this.request('PUT','/operacao/folhas/'+f.id,{versao:version,valores:values});
    try{sessionStorage.removeItem(this.draftKey(f));localStorage.removeItem(this.draftKey(f));}catch{}this.sheet=r;
    if(publish) this.sheet=await this.request('POST','/operacao/folhas/'+f.id+'/publicar',{versao:r.versao});
    await this.load('folhas');UI.toast(publish?'Folha publicada.':'Rascunho salvo.');
  },
  async action(action,button) {
    const [kind,id]=action.split(':'); const t=this.state?.turno;
    if(kind==='go')return this.go(id);
    if(kind==='payable'){
      if(this.screen!=='financeiro')await this.go('financeiro');
      return Conferencia.focusPayment(id);
    }
    if(kind==='legacy')return Studio.legacy(id);
    if(kind==='inventory')return Studio.inventory(id);
    if(kind==='restock')return Studio.active?Studio.routeStock(id,'entrada'):Studio.legacy('estoque');
    if(kind==='new-recipe') {Studio.legacy('fichas');return UI.abrirModalFicha();}
    if(kind==='clear-calc'){Studio.product='';return this.render();}
    if(kind==='reload')return this.load();
    if(kind==='reset'){this.model=null;this.sheet=null;return this.render();}
    if(kind==='person-edit'){Equipe.editId=id==='new'?null:id;this.render();document.querySelector('[data-form=person]')?.scrollIntoView({block:'start'});return;}
    if(kind==='team-void'){
      const [colecao,registro_id]=id.split('/'),motivo=prompt('Motivo da retificação do serviço');if(!motivo?.trim())return;
      await this.request('POST','/operacao/turnos/'+t.id+'/retificar-financeiro',{colecao,registro_id,motivo});return this.load();
    }
    if(kind==='model'){this.model=id==='new'?{}:this.state.modelos.find(m=>m.id===id);return this.render();}
    if(kind==='sheet'){this.sheet=this.state.folhas.find(f=>f.id===id);return this.render();}
    if(kind==='add-row'){const list=document.getElementById('model-lines');list.insertAdjacentHTML('beforeend',this.modelRow({},list.children.length));Studio.units(list.lastElementChild);return;}
    if(['remove-row','up-row','down-row'].includes(kind)){
      const row=button.closest('.op-model-row'),parent=row.parentElement;
      if(kind==='remove-row')row.remove();else if(kind==='up-row'&&row.previousElementSibling)parent.insertBefore(row,row.previousElementSibling);else if(kind==='down-row'&&row.nextElementSibling)parent.insertBefore(row.nextElementSibling,row);
      [...parent.children].forEach((e,i)=>e.querySelector('.op-row-number').textContent=i+1);return;
    }
    if(kind==='print')return this.printSheet();
    if(kind==='generate'){this.sheet=await this.request('POST','/operacao/folhas',{turno_id:t.id,modelo_id:id});return this.load('folhas');}
    if(kind==='publish')return this.saveSheet(true);
    if(kind==='cancel-sheet'){const reason=prompt('Motivo do cancelamento');if(!reason)return;await this.request('POST','/operacao/folhas/'+this.sheet.id+'/cancelar',{motivo:reason});this.sheet=null;return this.load('folhas');}
    if(kind==='rectify'){const reason=prompt('Motivo da retificação');if(!reason)return;this.sheet=await this.request('POST','/operacao/folhas/'+this.sheet.id+'/retificar',{motivo:reason});return this.load('folhas');}
    if(kind==='disable'){if(!confirm('Desativar este acesso da equipe?'))return;await this.request('DELETE','/auth/usuarios/'+id,{});return this.loadUsers();}
  },
  async submit(form) {
    const type=form.dataset.form,body=this.read(form),base='/operacao/turnos/'+this.state.turno?.id;
    let path,method='POST';
    if(type==='sheet')return this.saveSheet();
    const otherEdits=[...document.querySelectorAll('#ops-root form[data-edited]')].some(other=>other!==form);
    if(type!=='quick'&&otherEdits&&!confirm('Há outro formulário em edição. Salvar este e descartar os outros dados ainda não enviados?'))return;
    if(type==='quick'){
      const created=await this.request('POST','/ingredientes/pendente',body);
      const form=document.querySelector('[data-form=receive]');
      this.ingredients.push(created.ingrediente);this.stale=true;
      form.elements.ingrediente_id.add(new Option(created.ingrediente.nome,created.ingrediente.id,true,true));
      Studio.units(form,true);Conferencia.preview(form);document.querySelector('#quick-add').open=false;
      document.querySelector('[data-form=quick]').reset();form.elements.quantidade.focus();
      UI.toast('Item cadastrado. Registre o recebimento para dar entrada.');return;
    }
    if(type==='mix'){
      path=base+'/mix';method='PUT';
      body.itens=this.state.fichas.filter(f=>body['mix-'+f.id]&&body['mix-'+f.id]!=='0').map(f=>({id:f.id,qtd:body['mix-'+f.id]}));
      body.versao=this.state.turno.mix?.versao||0;
      if(!body.itens.length&&!confirm('Salvar sem produtos vendidos neste turno?'))return;
    }else if(type==='model'){
      body.nome=form.querySelector('.op-grid [name=nome]').value;
      body.linhas=[...form.querySelectorAll('.op-model-row')].map(row=>Object.fromEntries([...row.querySelectorAll('input,select')].map(e=>[e.name,e.value])));
      path='/operacao/modelos'+(this.model.id?'/'+this.model.id:'');method=this.model.id?'PUT':'POST';
    }else if(type==='open')path='/operacao/turnos';
    else if(type==='person'){
      const p=(this.state.pessoas||[]).find(p=>p.id===Equipe.editId);
      path='/operacao/pessoas'+(p?'/'+p.id:'');method=p?'PUT':'POST';if(p)body.versao=p.versao;
    }
    else if(type==='team-service'){
      const p=(this.state.pessoas||[]).find(p=>p.id===body.pessoa_id);
      if(!p)throw Error('Selecione quem trabalhou.');
      path=base+'/equipe';body.pessoa_versao=p.versao;
    }
    else if(type==='user')path='/auth/usuarios';
    else if(type==='config')path='/operacao/config';
    else if(type==='channel'){path=base+'/vendas/'+encodeURIComponent(form.dataset.channel);method='PUT';for(const k of Object.keys(body))if(body[k]===''&&k!=='fonte')delete body[k];}
    else if(type==='expense')path=base+'/despesas';
    else if(type==='delivery')path=base+'/entregas';
    else if(type==='cash')path=base+'/caixa';
    else if(type==='receive')path=base+'/recebimentos';
    else if(type==='exception')path=base+'/ocorrencias';
    else if(type==='return')path=base+'/devolucoes';
    else if(type==='settle'){path=base+'/liquidacoes';[body.origem,body.canal,body.meio]=JSON.parse(body.lote);}
    else if(type==='void-finance'){path=base+'/retificar-financeiro';[body.colecao,body.registro_id]=JSON.parse(body.registro);}
    else if(type==='review'){path=base+'/conferencia';method='PUT';body.revisao=this.state.revisao;}
    else if(type==='close'){path=base+'/fechar';body.revisao=this.state.revisao;}
    else if(type==='reopen')path=base+'/reabrir';
    else return;
    await this.request(method,path,body);
    if(type==='person')Equipe.editId=null;
    this.model=null;this.sheet=null;
    if(type==='close'){this.stale=true;return this.go('relatorios');}
    await this.load();UI.toast('Registro salvo.');
  },
  async execute(fn,element) {
    if(this.busy)return;
    const navigation=/^(go|legacy|new-recipe|clear-calc|restock)(:|$)/.test(element?.dataset.action||'');
    this.busy=!navigation;
    element?.closest('form')?.querySelector('.op-inline-error')?.remove();
    element?.setAttribute('disabled','');
    try{await fn();}catch(e){UI.toast(e.message||'Não foi possível concluir.','erro');const form=element?.closest('form');if(form){let box=form.querySelector('.op-inline-error');if(!box){box=document.createElement('p');box.className='op-inline-error';box.setAttribute('role','alert');form.append(box);}box.textContent=e.message;}}
    finally{if(!navigation)this.busy=false;element?.removeAttribute('disabled');}
  }
};
document.addEventListener('click',e=>{
  const nav=e.target.closest('[data-screen]');if(nav){if(Operacao.busy)return UI.toast('Aguarde o salvamento.','aviso');Operacao.go(nav.dataset.screen);return;}
  const btn=e.target.closest('#ops-root [data-action],#inventory-actions [data-action]');if(btn){e.preventDefault();Operacao.execute(()=>Operacao.action(btn.dataset.action,btn),btn);}
});
document.addEventListener('submit',e=>{const form=e.target.closest('#ops-root form[data-form]');if(form){e.preventDefault();Operacao.execute(()=>Operacao.submit(form),e.submitter);}});
document.addEventListener('input',e=>{
  const f=e.target.closest('[data-form=sheet]');if(!f||!Operacao.sheet||Operacao.sheet.status!=='rascunho')return;
  const row=e.target.closest('[data-line]');if(e.target.name==='valor'&&e.target.value!==''){
    if(row.querySelector('[name=status]').value==='pendente')row.querySelector('[name=status]').value='confirmado';
    const line=Operacao.sheet.modelo.linhas.find(l=>l.id===row.dataset.line),ing=Operacao.ingredients.find(i=>i.id===line?.ingrediente_id);
    if(ing&&['abertura','contagem'].includes(line.tipo)){
      const factor=line.unidade==='emb'?conteudoBaseEmb(line.embalagem):(UNIDADES[line.unidade]?.fator||1),value=Number(e.target.value.replace(',','.'));
      const prior=(Number(ing.estoque_atual)||0)/factor;
      row.querySelector('.op-difference').textContent='Saldo atual: '+prior.toLocaleString('pt-BR',{maximumFractionDigits:3})+' · diferença: '+(value-prior).toLocaleString('pt-BR',{maximumFractionDigits:3});
    }
  }
  try{sessionStorage.setItem(Operacao.draftKey(Operacao.sheet),JSON.stringify(Operacao.readSheet(f)));}catch{}
});
document.addEventListener('change',e=>{if(e.target.name==='status'&&e.target.closest('[data-form=channel]'))e.target.closest('form').querySelector('.op-channel-values').hidden=e.target.value!=='confirmado';if(e.target.id==='op-report-period'){Operacao.reportFilter=e.target.value;Operacao.render();}});
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.closest('[data-form=sheet]')&&e.target.matches('input')){e.preventDefault();const fields=[...document.querySelectorAll('[data-form=sheet] [data-line]:not([hidden]) input[name=valor]')];const index=fields.indexOf(e.target);if(index>=0)fields[index+1]?.focus();}
});

