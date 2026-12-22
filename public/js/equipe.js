'use strict';
const Equipe={
  editId:null,
  input(k,label,value=''){return Operacao.input(k,label,value,'inputmode="decimal" placeholder="0,00"');},
  rates(p={}){
    const o=Operacao,m=k=>p[k]==null?'':o.amount(p[k]);
    return this.input('diaria','Diária por turno (R$)',m('diaria'))+
      '<div data-moto>'+this.input('por_corrida','Por entrega (R$)',m('por_corrida'))+'</div>'+
      '<div data-moto>'+this.input('por_km','Por km (R$)',m('por_km'))+'</div>'+
      '<div data-moto>'+this.input('garantia','Mínimo garantido (R$)',m('garantia'))+'</div>';
  },
  personForm(){
    const o=Operacao,p=(o.state.pessoas||[]).find(p=>p.id===this.editId)||{};
    return o.panel(p.id?'Editar pessoa e valores padrão':'Cadastrar funcionário ou motoboy',
      o.form('person','<p class="op-muted">Cadastro operacional. Não cria acesso ao painel e não pede senha. Alterar os valores padrão afeta somente os próximos registros.</p><div class="op-grid three">'+o.input('nome','Nome',p.nome||'','required maxlength="160"')+o.select('tipo','Tipo',[['funcionario','Funcionário'],['motoboy','Motoboy']],p.tipo||'funcionario')+o.input('funcao','Função',p.funcao||'')+this.rates(p)+'</div><label class="op-check"><input type="checkbox" name="ativo" '+(p.ativo!==false?'checked':'')+'> Disponível para os próximos turnos</label>',p.id?'Salvar pessoa':'Cadastrar pessoa')+(p.id?o.button('Cancelar edição','person-edit:new',true):''));
  },
  page(){
    const o=Operacao,people=o.state.pessoas||[];
    return '<p class="op-muted">Registre quem trabalhou e quanto custou. Funcionários e motoboys não precisam usar o sistema.</p>'+this.day()+this.personForm()+
      o.panel('Pessoas cadastradas',people.length?people.map(p=>'<div class="op-list-row"><div><strong>'+o.escape(p.nome)+'</strong><p>'+o.escape(p.funcao)+' · '+(p.tipo==='motoboy'?'Motoboy':'Funcionário')+' · '+(p.ativo?'Ativo':'Inativo')+'</p><small>Diária '+o.money(p.diaria)+(p.tipo==='motoboy'?' · entrega '+o.money(p.por_corrida)+' · km '+o.money(p.por_km)+' · mínimo '+o.money(p.garantia):'')+'</small></div>'+o.button('Editar','person-edit:'+p.id,true)+'</div>').join(''):'<p class="op-muted">Cadastre as pessoas uma vez e selecione quem trabalhou em cada turno.</p>');
  },
  day(){
    const o=Operacao,t=o.state.turno,people=o.state.pessoas||[],r=o.state.resultado;
    let body=this.summary(r,true);
    if(!t||t.status!=='aberto')return body+o.panel('Equipe do dia','<p class="op-muted">Abra o turno em Hoje para registrar os serviços. O cadastro de pessoas pode ser feito antes.</p>');
    const available=people.filter(p=>p.ativo&&!t.despesas.some(e=>e.pessoa_id===p.id)&&!t.entregas.some(e=>e.pessoa_id===p.id||(p.entregador_id&&e.entregador_id===p.entregador_id)));
    if(!available.length)return body+o.panel('Quem trabalhou neste turno?',people.length?'<p class="op-muted">Todas as pessoas ativas já estão registradas neste turno. Para corrigir, use a retificação do registro existente.</p>':'<p class="op-muted">Cadastre primeiro os funcionários e motoboys na aba Equipe.</p>');
    return body+o.panel('Registrar trabalho no turno',o.form('team-service','<div class="op-grid three">'+o.select('pessoa_id','Quem trabalhou?',[['','Selecione'],...available.map(p=>[p.id,p.nome+' · '+p.funcao])])+this.rates()+'<div data-moto>'+o.input('corridas','Entregas realizadas','','inputmode="numeric"')+'</div><div data-moto>'+this.input('km','Quilômetros no turno')+'</div>'+this.input('adicional','Adicional do dia (R$)')+'<div data-moto>'+this.input('custodia','Dinheiro de clientes com o motoboy (R$)')+'</div>'+o.input('observacao','Observação / combinado diferente')+o.input('vencimento','Vencimento (opcional)','','type="date"')+'</div><p class="equipe-preview check-note" role="status"></p><p class="op-muted">Motoboy = diária + entregas × tarifa + km × tarifa. O mínimo garante esse subtotal e o adicional entra depois. Use zero nas parcelas que não se aplicam. A diária é por turno. Em mais de um turno no dia, confira para não repeti-la.</p>','Registrar trabalho no turno'));
  },
  summary(r,actions=false){
    if(!r?.teamRows)return '';
    const o=Operacao,rows=r.teamRows;
    const staff=rows.filter(e=>e.papel==='Funcionário').length,motos=rows.length-staff;
    const paid=rows.reduce((s,e)=>s+e.pago,0),due=rows.reduce((s,e)=>s+e.saldo,0);
    return o.panel('Equipe neste turno','<div class="equipe-totals"><div><span>Funcionários</span><strong>'+staff+'</strong></div><div><span>Motoboys</span><strong>'+motos+'</strong></div><div><span>Custo total</span><strong>'+o.money(r.teamCost)+'</strong></div><div><span>Já pago</span><strong>'+o.money(paid)+'</strong></div><div><span>A pagar</span><strong>'+o.money(due)+'</strong></div></div>'+
      (rows.length?rows.map(e=>'<div class="equipe-line"><div><strong>'+o.escape(e.nome)+'</strong><p>'+o.escape(e.funcao||e.papel)+' · '+o.escape(e.papel)+'</p><small>Diária '+o.money(e.diaria||0)+(e.papel==='Motoboy'?' + '+(e.corridas||0)+' entregas × '+o.money(e.por_corrida||0)+' + '+(e.km||0).toLocaleString('pt-BR')+' km × '+o.money(e.por_km||0)+(e.complemento?' + complemento '+o.money(e.complemento):''):'')+' + adicional '+o.money(e.adicional||0)+'</small></div><div><b>'+o.money(e.valor)+'</b><p>Pago '+o.money(e.pago)+' · falta '+o.money(e.saldo)+'</p>'+(actions&&Studio.active&&e.saldo>0?o.button('Pagar','payable:'+e.id,true):'')+(actions&&Studio.active&&Studio.manager&&!e.folha_id?o.button('Retificar','team-void:'+e.colecao+'/'+e.id,true):'')+'</div></div>').join(''):'<p class="op-muted">Ninguém registrado neste turno ainda.</p>')+
      (r.teamWarnings||[]).map(text=>'<p class="warn">'+o.escape(text)+'</p>').join('')+
      '<p class="op-muted">O custo entra uma vez nos variáveis. Pagar reduz o caixa e a dívida, sem criar outra despesa. Não repita diárias em Despesas nem no salário mensal rateado. Valores e pagamentos são os apurados nesta revisão do fechamento.</p>');
  },
  costs(r){
    if(!r||r.custo_funcionar===undefined)return '';
    const o=Operacao,partial=r.pending?.length||!r.complete;
    return o.panel('Custo para operar neste turno','<div class="op-total">'+(partial?'Custo parcial / estimado':'Custo apurado')+' <b>'+o.money(r.custo_funcionar)+'</b></div><p class="op-muted">CMV + custos variáveis (incluindo equipe e taxas) + despesas operacionais + fixos apropriados + despesas financeiras e tributos. Compras de estoque e pagamentos de dívidas não são somados novamente. Descontos e estornos reduzem a receita.</p><p>Funcionários <b>'+o.money(r.staffCost)+'</b> · Motoboys <b>'+o.money(r.deliveryCost)+'</b> · Ambos já incluídos nos variáveis.</p>'+(r.custo_funcionar==null?'<p class="warn">Complete o CMV e os fixos para apurar o total.</p>':''));
  },
  mount(){
    const root=document.getElementById('ops-root');
    const person=root.querySelector('[data-form=person]');if(person)this.mode(person,person.elements.tipo.value==='motoboy');
    const service=root.querySelector('[data-form=team-service]');if(service)this.mode(service,false);
    const driver=root.querySelector('[data-form=delivery]');
    if(driver&&!driver.elements.km){driver.querySelector('.op-grid').insertAdjacentHTML('beforeend',this.input('km','Quilômetros no turno')+this.input('por_km','Por km (R$)')+this.input('garantia','Mínimo garantido (R$)'));}
    const review=root.querySelector('[data-form=review]');
    if(review)review.querySelector('.op-actions').insertAdjacentHTML('beforebegin','<label class="op-check"><input type="checkbox" name="equipe_conferida" '+(Operacao.state.turno.equipe_conferida?'checked':'')+'> Equipe e diárias conferidas (inclusive quem não trabalhou)</label>');
    for(const f of root.querySelectorAll('[data-form=team-service],[data-form=delivery]'))this.preview(f);
  },
  mode(form,moto){for(const box of form.querySelectorAll('[data-moto]')){box.hidden=!moto;for(const f of box.querySelectorAll('input,select'))f.disabled=!moto;}},
  select(form){
    const p=(Operacao.state.pessoas||[]).find(p=>p.id===form.elements.pessoa_id.value);
    for(const k of ['corridas','km','adicional','custodia','observacao','vencimento'])form.elements[k].value='';
    this.mode(form,p?.tipo==='motoboy');
    for(const k of ['diaria','por_corrida','por_km','garantia'])form.elements[k].value=p?Operacao.amount(p[k]):'';
    this.preview(form);
  },
  preview(form){
    let box=form.querySelector('.equipe-preview');
    if(!box){box=document.createElement('p');box.className='equipe-preview check-note';box.setAttribute('role','status');form.append(box);}
    try{
      if(form.dataset.form==='team-service'&&!form.elements.pessoa_id.value){box.textContent='Selecione quem trabalhou para conferir o combinado.';return;}
      const q=Remuneracao.ler(Operacao.read(form));
      const p=(Operacao.state.pessoas||[]).find(p=>p.id===form.elements.pessoa_id?.value);
      const changed=p&&['diaria','por_corrida','por_km','garantia'].some(k=>q[k]!==p[k]);
      box.textContent='Custo do serviço · '+Operacao.money(q.valor)+(q.complemento?' · Complemento do mínimo '+Operacao.money(q.complemento):'')+'. Pagamento registrado separadamente.'+(changed?' Explique na observação o combinado diferente do cadastro.':'');
      box.classList.remove('attention');
    }catch(e){box.textContent=e.message;box.classList.add('attention');}
  }
};
document.addEventListener('change',e=>{
  const f=e.target.closest('[data-form=person],[data-form=team-service]');if(!f)return;
  if(e.target.name==='tipo')Equipe.mode(f,e.target.value==='motoboy');
  if(e.target.name==='pessoa_id')Equipe.select(f);
});
document.addEventListener('input',e=>{const f=e.target.closest('[data-form=team-service],[data-form=delivery]');if(f)Equipe.preview(f);});
