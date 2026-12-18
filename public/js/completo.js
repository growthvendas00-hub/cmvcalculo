'use strict';

// Simulação local. Ler um mês copia os valores para a tela sem editar o cadastro mensal.
const CustoCompleto = {
  campos:{
    aluguel:'Aluguel',energia:'Energia elétrica',agua:'Água',gas:'Gás',
    salarios:'Equipe e encargos',internet:'Internet',marketing:'Marketing',
    manutencao:'Manutenção',outros:'Outros custos fixos'
  },
  toggle(){
    return `<label class="full-toggle">
      <span><b>Custo completo</b><small>Incluir aluguel, energia e outras contas</small></span>
      <input type="checkbox" id="full-mode" role="switch" aria-controls="full-fields">
    </label>
    <div id="full-jumps" hidden>
      <button type="button" data-jump="full-fields">Despesas mensais ↓</button>
      <button type="button" data-jump="simulation">Ver resultado ↓</button>
    </div>`;
  },
  field(id,label,value='',numeric=false){
    return `<label class="op-field"><span>${label}</span>
      <input data-full="${id}" inputmode="${numeric?'numeric':'decimal'}" value="${value}" placeholder="${numeric?'Ex. 1500':'0,00'}"></label>`;
  },
  fields(){
    return `<fieldset id="full-fields" disabled hidden>
      <legend>Despesas mensais da loja</legend>
      <p class="op-muted">Considere todos os produtos vendidos no mês. Cada unidade recebe a mesma parcela. Deixe em branco o que não se aplica.</p>
      <div class="source-row">
        <label class="op-field"><span>Usar valores de Custos fixos</span>
          <select id="full-month"><option value="">Digitar manualmente</option></select>
        </label>
        <button type="button" id="full-copy" class="btn-secondary" disabled>Importar mês</button>
      </div>
      <p id="full-note" class="op-muted" role="status"></p>
      <div class="op-grid two">
        ${this.field('volume','Produtos vendidos no mês','',true)}
        ${this.field('alvo','Margem após despesas (%)','0')}
      </div>
      <div class="full-summary" role="status"></div>
      <div class="op-grid two">${Object.entries(this.campos).map(([id,label])=>this.field(id,label+' (R$)')).join('')}</div>
      <div id="full-extra"></div>
      <button type="button" class="btn-secondary" id="full-more">+ Outra despesa mensal</button>
      <p class="op-muted">O rateio substitui os fixos manuais por produto. Não repita gastos já incluídos na ficha, nas taxas ou nos extras. Esta simulação não altera o fechamento.</p>
    </fieldset>`;
  },
  async months(box){
    if(box.dataset.loaded)return;
    box.dataset.loaded='true';
    const select=box.querySelector('#full-month'),note=box.querySelector('#full-note');
    note.textContent='Consultando meses salvos…';
    try{
      const {meses}=await API.get('/custos-fixos');
      if(!box.isConnected)return;
      for(const m of meses){
        const option=new Option(Fmt.competencia(m.competencia),m.id);
        option.mes=m;
        select.add(option);
      }
      note.textContent=meses.length?'A importação substitui os valores mensais desta simulação.':'Sem meses cadastrados. Preencha abaixo ou salve um mês em Custos fixos.';
    }catch{
      delete box.dataset.loaded;
      note.textContent='Não foi possível carregar os meses. Você pode preencher os valores manualmente.';
    }
  },
  activate(form){
    const on=form.querySelector('#full-mode').checked,box=form.querySelector('#full-fields');
    box.hidden=box.disabled=!on;
    form.querySelector('#full-jumps').hidden=!on;
    const manual=form.elements.fixos;
    manual.disabled=on;
    manual.closest('label').hidden=on;
    if(on)this.months(box);
  },
  add(box){
    const row=document.createElement('div');
    row.className='extra-cost';
    row.innerHTML=`<label class="op-field"><span>Despesa</span><input type="text" maxlength="60" placeholder="Ex. Contabilidade"></label>
      ${this.field('adicional','Mensal (R$)')}
      <button type="button" class="btn-secondary" aria-label="Remover despesa">×</button>`;
    box.querySelector('#full-extra').append(row);
    row.querySelector('button').onclick=()=>{row.remove();Studio.calculate();};
    row.querySelector('input').focus();
  },
  copy(box){
    const month=box.querySelector('#full-month').selectedOptions[0]?.mes;
    if(!month)return;
    const input=k=>box.querySelector('[data-full="'+k+'"]');
    const dirty=Object.keys(this.campos).some(k=>input(k).value)||input('volume').value||box.querySelector('.extra-cost');
    if(dirty&&!confirm('Substituir despesas e volume pelos dados do mês selecionado?'))return;
    box.querySelector('#full-extra').replaceChildren();
    for(const k of Object.keys(this.campos))input(k).value=month[k]?Number(month[k]).toFixed(2).replace('.',','):'';
    input('volume').value=month.vendas_mes||'';
    box.querySelector('#full-note').textContent=Fmt.competencia(month.competencia)+' importado. Ajustes aqui valem só para a simulação.';
    Studio.calculate();
  },
  read(form){
    const box=form.querySelector('#full-fields');
    if(box.disabled)return null;
    const summary=box.querySelector('.full-summary');
    try{
      const fields=Array.from(box.querySelectorAll('[data-full]'));
      const parse=el=>{
        const raw=el.value.trim();
        const value=(/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(raw)?raw.replaceAll('.',''):raw).replace(',','.');
        if(value&&!/^\d{1,9}(\.\d{1,2})?$/.test(value))throw Error('Confira os valores. Use até duas casas decimais.');
        return Math.round(Number(value)*100);
      };
      const contas=fields.filter(e=>!['alvo','volume'].includes(e.dataset.full)).map(parse);
      const raw=fields.find(e=>e.dataset.full==='volume').value.trim();
      const rateio=Custos.ratear(contas,/^\d+$/.test(raw)?Number(raw):0);
      const meta=parse(fields.find(e=>e.dataset.full==='alvo'));
      summary.innerHTML='<span>Por mês <b>'+Operacao.money(rateio.total)+'</b></span><span>Por produto <b>'+Operacao.money(rateio.porUnidade)+'</b></span>';
      return {rateio,meta};
    }catch(e){summary.textContent=e.message;throw e;}
  },
  // A troca de ficha reutiliza o mesmo conjunto de contas, inclusive valores ainda em edição.
  changeProduct(field){
    const form=field.form, box=form.querySelector('#full-fields'),on=form.querySelector('#full-mode').checked;
    const keep=['taxa','imposto','extras','margem','meta','unidades','fixos'].map(k=>[k,form.elements[k].value]);
    Studio.product=field.value;
    Operacao.render();
    const next=document.querySelector('#sim');
    next.querySelector('#full-fields').replaceWith(box);
    if(on){
      next.querySelector('#full-mode').checked=true;
      for(const [k,v] of keep)next.elements[k].value=v;
      this.activate(next);
      Studio.calculate();
    }
  }
};
document.addEventListener('change',e=>{
  const field=e.target;
  if(field.id==='full-mode'){CustoCompleto.activate(field.form);Studio.calculate();}
  if(field.id==='full-month')field.form.querySelector('#full-copy').disabled=!field.value;
});
document.addEventListener('click',e=>{
  if(e.target.closest('#full-jumps [data-jump]')){
    const dest=document.getElementById(e.target.dataset.jump);
    dest.tabIndex=-1;
    dest.focus({preventScroll:true});
    dest.scrollIntoView({block:'start'});
  }
  if(e.target.id==='full-more')CustoCompleto.add(e.target.closest('fieldset'));
  if(e.target.id==='full-copy')CustoCompleto.copy(e.target.closest('fieldset'));
});
