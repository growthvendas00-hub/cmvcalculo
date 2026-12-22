'use strict';
for(const key of ['STUDIO_REDIS_URL','STUDIO_REDIS_TOKEN','STUDIO_SETUP_CODE','VERCEL_ENV'])delete process.env[key];
// Jornada com banco descartável. As ações externas ficam sem envio.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.STUDIO_PLAYWRIGHT||'playwright');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-browser-'));process.env.CMV_DATA_DIR=dir;
for(const key of ['VERCEL','KV_REST_API_URL','KV_REST_API_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN'])delete process.env[key];
const app=require('../src/server');
const out=process.env.STUDIO_SCREENSHOTS||path.join(dir,'screenshots');
(async()=>{let server,browser;try{
fs.mkdirSync(out,{recursive:true});
server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const url='http://127.0.0.1:'+server.address().port;
browser=await chromium.launch({...(process.env.STUDIO_CHROME?{executablePath:process.env.STUDIO_CHROME}:{}),headless:true});
const page=await browser.newPage({viewport:{width:1440,height:960},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto(url);await page.locator('#setup-senha').fill('teste-local-seguro');await page.locator('#setup-senha2').fill('teste-local-seguro');await page.locator('#gate-setup button').click();
await page.getByRole('heading',{name:'Abrir turno'}).waitFor();
page.setDefaultTimeout(7500);
page.on('pageerror',e=>console.error('Erro de página',e));
page.on('response',r=>{if(r.status()>=400)console.error('HTTP',r.status(),r.url());});
page.on('dialog',d=>d.accept('Revisão de teste'));
const loc=x=>page.locator(x),click=x=>loc(x).first().click(),fill=(x,v)=>loc(x).first().fill(v);
const select=(x,v)=>loc(x).first().selectOption(v);
const done=async()=>{await page.waitForFunction(()=>!Operacao.busy&&!document.querySelector('#ops-root[aria-busy]'));const error=loc('.op-inline-error');if(await error.count())throw Error(await error.first().textContent());};
const nav=async id=>{
  await done();
  if(await loc('#menu-toggle').isVisible())await click('#menu-toggle');
  await click('.tab[data-screen="'+id+'"],.tab[data-tab="'+id+'"]');
  await done();
};
const form=async(type,fields={})=>{
  const target='[data-form="'+type+'"] ';
  for(const [key,v] of Object.entries(fields)){
    const field=loc(target+'[name="'+key+'"]').first();
    if(typeof v==='boolean')await field.setChecked(v);
    else if(await field.evaluate(e=>e.tagName==='SELECT'))await field.selectOption(v);
    else await field.fill(v);
  }
  await click(target+'button[type=submit]');await done();
};
const snap=async name=>{await page.waitForTimeout(220);await page.screenshot({path:path.join(out,name+'.png')});};
const width=async w=>page.setViewportSize({width:w,height:900});
await snap('studio-start');
// Reprodução da dica ilegível do mês, com contraste e interação por teclado/toque.
await nav('custos');await click('[onclick="CustosFixos.abrirNovoMes()"]');
const help=loc('#form-mes .dica-icone').first();
await help.hover();await loc('#tooltip:not(.hidden)').waitFor();
assert.match(await loc('#tooltip').innerText(),/mês/i);
const contrast=await loc('#tooltip').evaluate(el=>{
  const c=getComputedStyle(el),parse=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);
  const lum=s=>parse(s).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
  const a=lum(c.color),b=lum(c.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
});
assert.ok(contrast>=4.5,'Contraste mínimo AA da dica');await snap('studio-tooltip-desktop');
await help.focus();await loc('#tooltip:not(.hidden)').waitFor();await page.keyboard.press('Escape');await loc('#tooltip').waitFor({state:'hidden'});
await width(390);await help.click();await loc('#tooltip:not(.hidden)').waitFor();
const bounds=await loc('#tooltip').boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=390);
await snap('studio-tooltip-mobile');await page.keyboard.press('Escape');
await click('#modal-mes .modal-close');await width(1440);await nav('hoje');
await click('[data-action="legacy:ingredientes"]');
await click('[onclick="IngPadrao.abrirModal()"]');await click('#modal-padrao .modal-close');
await click('[onclick="Ingredientes.abrirNovo()"]');
await fill('#compra-nome','Blend artesanal');await fill('#compra-categoria','Carnes');
await select('#compra-unidade','kg');await fill('#compra-quantidade','10');await fill('#compra-valor','300');
await click('#form-compra button[type=submit]');
await loc('#lista-ingredientes strong').first().waitFor();
await click('#lista-ingredientes button:has-text("Editar")');
await loc('#editar-ing-tem-emb').check();await fill('#editar-emb-nome','Saco');await fill('#editar-emb-conteudo','1000');
await select('#editar-emb-unidade','g');await click('#form-editar-ing button[type=submit]');
await loc('#modal-editar-ing').waitFor({state:'hidden'});
await nav('estoque');await loc('#lista-estoque tr[data-id]').waitFor();
await fill('#stock-search','zzz');assert.equal(await loc('#lista-estoque tr:visible').count(),0);
await fill('#stock-search','Blend');await select('#stock-group','Carnes');await select('#stock-state','ok');
await click('#lista-estoque button:has-text("Mínimo")');await fill('#minimo-quantidade','12');await select('#minimo-unidade','kg');
await click('#form-minimo button[type=submit]');
await page.waitForFunction(()=>Operacao.state.estoque.itens_abaixo_minimo===1);
await select('#stock-state','baixo');await snap('studio-stock');
await nav('fichas');await click('[onclick="UI.abrirModalFicha()"]');
await fill('#ficha-nome','Smash');await fill('#ficha-preco','20');await fill('#ficha-embalagem','1');
await click('#modal-ficha .btn-add');await select('.ing-select',{index:2});await fill('.ing-qtd','150');
await click('#form-ficha [value=confirmar]');await loc('#modal-cmv').waitFor();await click('#modal-cmv .modal-close');
assert.match(await loc('#lista-fichas').innerText(),/Score de CMV/);
await select('#fichas-score-filter','pendentes');assert.equal(await loc('#lista-fichas .ficha-card:visible').count(),0);
await select('#fichas-score-filter','all');
await loc('#lista-fichas button:has-text("Editar")').first().click();
await fill('#ficha-meta-cmv','25');assert.match(await loc('#fl-score').innerText(),/Atenção à meta/);
await click('#form-ficha [value=confirmar]');await loc('#modal-cmv').waitFor();
assert.match(await loc('#modal-cmv').innerText(),/Meta\s+25%/);await click('#modal-cmv .modal-close');
await select('#fichas-score-filter','pendentes');assert.equal(await loc('#lista-fichas .ficha-card:visible').count(),1);
await select('#fichas-score-filter','all');
await nav('cmv');await select('#sim select',{index:1});await fill('#sim [name=taxa]','15');await fill('#sim [name=imposto]','5');
assert.match(await loc('#simulation').innerText(),/27,5%/);await snap('studio-calculator');
assert.equal(await loc('#sim [name=meta]').inputValue(),'25');
await fill('#sim [name=meta]','30');
assert.match(await loc('#simulation .cmv-score').innerText(),/Dentro da meta/);
await fill('#sim [name=extras]','20');assert.match(await loc('#simulation').innerText(),/contribuição está zerada ou negativa/);
await fill('#sim [name=extras]','0');
const full=loc('#full-mode'), manual=loc('#sim [name=fixos]');
assert.equal(await full.isChecked(),false);
await manual.fill('2,50');
await page.evaluate(()=>API.post('/custos-fixos',{competencia:'2026-11',energia:1500,aluguel:3000,vendas_mes:1000}));
await full.check();
assert.equal(await manual.isVisible(),false);
assert.match(await loc('#simulation').innerText(),/quantidade mensal/);
await select('#full-month',{index:1});await click('#full-copy');
assert.equal(await loc('[data-full=volume]').inputValue(),'1000');
assert.equal(await loc('[data-full=energia]').inputValue(),'1500,00');
await fill('[data-full=energia]','1.500,00');
await fill('[data-full=alvo]','20');
await click('#full-more');await fill('.extra-cost input[type=text]','Contabilidade');
await fill('[data-full=adicional]','500');
assert.match(await loc('.full-summary').innerText(),/5,00/);
assert.match(await loc('#simulation').innerText(),/14,50/);
assert.match(await loc('#simulation').innerText(),/27,5%/);
assert.match(await loc('#simulation').innerText(),/5,50/);
await snap('studio-custo-completo');
await width(390);await click('[data-jump=full-fields]');
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
await snap('studio-custo-completo-mobile');
await click('[data-jump=simulation]');
assert.equal(await page.evaluate(()=>document.activeElement.id),'simulation');
await select('#sim [name=produto]',{index:0});
await select('#sim [name=produto]',{index:1});
assert.equal(await full.isChecked(),true);
assert.equal(await loc('[data-full=adicional]').inputValue(),'500');
await click('.extra-cost button');
assert.match(await loc('.full-summary').innerText(),/4,50/);
await fill('[data-full=volume]','0');assert.match(await loc('#simulation').innerText(),/quantidade mensal/);
await full.uncheck();
assert.equal(await manual.inputValue(),'2,50');
assert.match(await loc('#simulation').innerText(),/8,00/);
assert.equal(await page.evaluate(async()=>(await API.get('/custos-fixos')).meses[0].vendas_mes),1000);
await click('[data-action=clear-calc]');assert.equal(await full.isChecked(),false);
await select('#sim [name=produto]',{index:1});
await page.evaluate(()=>window.scrollTo(0,0));
await width(390);await snap('studio-calculator-mobile');await click('#menu-toggle');await snap('studio-nav');await click('#menu-close');await width(1360);
await nav('hoje');await page.getByRole('heading',{name:'Reposição até o mínimo'}).waitFor();
assert.match(await loc('#ops-root').innerText(),/2 × Saco/);
await form('open',{fundo:'100'});
const count=async (tipo,qty)=>{
  await nav('estoque');await click('#inventory-actions [data-action="inventory:'+tipo+'"]');await done();
  const fields=loc('[data-form=sheet] [name=valor]');assert.equal(await fields.count(),qty.length);
  for(const [n,q] of qty.entries())await fields.nth(n).fill(q);
  await click('[data-action=publish]');await done();await loc('[data-action=rectify]').waitFor();
};
await count('abertura',['10']);
await nav('receber');
const receive='[data-form=receive] ';
await select(receive+'[name=ingrediente_id]',{index:1});
await fill(receive+'[name=quantidade]','1');await fill(receive+'[name=valor]','33');
assert.match(await loc(receive+'.check-note').innerText(),/\+10%/);
assert.deepEqual(await loc(receive+'[name=unidade] option').evaluateAll(a=>a.map(e=>e.value)),['emb','kg','g']);
await form('receive',{quantidade:'1',unidade:'emb',valor:'30',fornecedor:'Frigorífico',documento:'NF 123',pago:true,conta:'pix'});
await form('return',{referencia:{index:1},quantidade:'500',unidade:'g',motivo:'Avaria',conta_reembolso:'pix'});
await click('#quick-add summary');await form('quick',{nome:'Caixa kraft',categoria:'Descartáveis',unidade_base:'un',pacote:'Fardo',conteudo:'50'});
assert.deepEqual(await loc(receive+'[name=unidade] option').evaluateAll(a=>a.map(e=>e.value)),['emb','un']);
await snap('studio-receive');await count('abertura',['0']);await nav('receber');
await form('receive',{ingrediente_id:{label:'Caixa kraft'},quantidade:'1',unidade:'emb',valor:'50',fornecedor:'Papel',documento:'04',vencimento:'2025-01-01'});
await nav('hoje');
await page.getByRole('heading',{name:'Vencimentos para conferir'}).waitFor();
await click('[data-action^="payable:"]');await done();
assert.match(await loc('[data-form=cash] [name=referencia] option:checked').innerText(),/Papel/);
assert.equal(await loc('[data-form=cash] [name=valor]').inputValue(),'50.00');
assert.equal(await page.evaluate(()=>Operacao.state.resultado.pagar),5000);
await form('cash',{origem:'pix',valor:'10'});
assert.equal(await page.evaluate(()=>Operacao.state.resultado.pagar),4000);
assert.match(await loc('#ops-root').innerText(),/Vencido.*40,00/);
await nav('estoque');await click('#lista-estoque button:has-text("Baixa")');
await form('exception',{tipo:'perda',quantidade:'100',unidade:'g',motivo:'Quebra'});
await nav('mix');await fill('[data-form=mix] input[inputmode=numeric]','10');await form('mix',{completo:true});
await count('contagem',['8,9','50']);
await nav('financeiro');await form('delivery',{nome:'José',corridas:'5',por_corrida:'4'});
await select('[data-form=expense] [name=categoria]','__criar__');await done();
assert.equal(await loc('[data-form=expense] [name=categoria]').inputValue(),'Revisão de teste');
await form('expense',{nome:'Motobag',categoria:'Outros',valor:'12'});
await form('cash',{tipo:'pagamento',origem:'dinheiro',referencia:{index:1},valor:'1',motivo:'Parcial'});
await form('cash',{tipo:'suprimento',destino:'dinheiro',valor:'2',motivo:'Troco'});
await form('config',{canal:'Balcão',categoria:'Logística'});
await loc('[data-channel="Balcão"]').waitFor({state:'attached'});
await nav('fechar');await form('review',{estoque_completo:true});
await nav('mix');await snap('studio-mix');
await click('.op-investigate summary');assert.match(await loc('.op-investigate').innerText(),/100 g/);
await snap('studio-desvios');
assert.equal(await page.evaluate(()=>Operacao.state.resultado.medido),4800);
assert.equal(await page.evaluate(()=>Operacao.state.resultado.mix.insumos),4500);
const daily=await page.evaluate(()=>API.get('/estoque/consumo?data='+Operacao.date()));
assert.equal(daily.valor_total,48,'Devolução não é consumo');
await nav('relatorios');
const timing=await page.evaluate(()=>{
  const start=performance.now();
  document.querySelector('[data-screen=usuarios]').click();
  return {ms:performance.now()-start,heading:document.querySelector('#ops-root h2').textContent};
});
assert.equal(timing.heading,'Equipe');console.log('Resultados → Equipe, atualização síncrona do DOM (ms)',timing.ms);
await nav('usuarios');await loc('#team-accesses summary').first().click();await form('user',{nome:'Turno teste',role:'fechador',senha:'teste-local-unico'});await loc('#team-accesses summary').first().click();await click('#op-users [data-action^=disable]');await done();
await loc('#op-users :text("Desativado")').waitFor();
const tabs=await loc('.tab').evaluateAll(a=>a.map(e=>e.dataset.screen||e.dataset.tab));
const inventory=new Set(), exercised=new Set();
for(const w of [1360,390]){
  await width(w);
  for(const tab of tabs){
    await nav(tab);await page.waitForTimeout(160);
    const audit=await page.evaluate(()=>{
      const section=document.querySelector('.tab-content.active');
      const closed=[...section.querySelectorAll('details:not([open])')];
      for(const d of closed)d.open=true;
      const controls=[...section.querySelectorAll('button,input,summary,select')].filter(e=>e.getClientRects().length&&!e.disabled);
      const invalid=controls.filter(e=>e.tagName==='BUTTON'&&!e.form&&!e.onclick&&!e.dataset.action).map(e=>e.outerHTML.slice(0,140));
      const checked=[];
      for(const e of document.querySelectorAll('[onclick],[oninput],[onchange],[onsubmit]')){
        for(const attr of ['onclick','oninput','onchange','onsubmit']){
          const code=e.getAttribute(attr);if(!code)continue;
          const fn=code.match(/^([A-Z]\w*\.\w+)\(/)?.[1];
          if(fn&&typeof (0,eval)(fn)!=='function')invalid.push(fn);
        }
      }
      // Exercita hit testing sem enviar WhatsApp, restaurar backup nem apagar dados.
      for(const e of controls){
        if(e.tagName==='BUTTON'||e.tagName==='SUMMARY'){
          e.scrollIntoView({block:'center',behavior:'instant'});
          const r=e.getBoundingClientRect(),top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          if(!e.contains(top))invalid.push('Obstruído: '+e.textContent.slice(0,50));
        }
        if(e.tagName==='SELECT'&&e.options.length){
          const initial=e.value;
          for(const option of e.options){
            if(option.disabled)continue;
            e.value=option.value;
            if(e.value!==option.value)invalid.push(e.name||e.id);
            checked.push((e.name||e.id)+':'+option.value);
          }
          e.value=initial;
        }
      }
      for(const d of closed)d.open=false;
      window.scrollTo({top:0,behavior:'instant'});
      return {overflow:document.documentElement.scrollWidth>innerWidth,checked,controls:controls.map(e=>e.id||e.dataset.action||e.getAttribute('onclick')||e.name||e.textContent.trim().slice(0,32)),invalid};
    });
    if(audit.overflow||audit.invalid.length)errors.push([w,tab,audit.invalid,audit.overflow]);
    audit.controls.forEach(x=>inventory.add(tab+':'+x));
    audit.checked.forEach(x=>exercised.add(tab+':'+x));
    if(w===390&&['estoque','receber','hoje','fichas'].includes(tab))await snap('studio-'+tab+'-mobile');
  }
}
console.log(tabs.length,'telas em duas larguras,',inventory.size,'controles visíveis únicos,',exercised.size,'opções testadas.');
assert.equal(errors.length,0,JSON.stringify(errors));
console.log('OK: compra, edição, mínimo, filtros, ficha, CMV, abertura, recebimento, devolução, novo pacote, perda, mix, contagem final, despesas, caixa, canal e equipe.');
}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1});
