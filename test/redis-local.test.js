'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {randomBytes}=require('node:crypto');

// Exercita serialização real do SDK contra um dublê HTTP de Redis REST.
// Não substitui prova do Lua, limites ou persistência no provedor.
test('Redis REST local: par exclusivo, ativação, sessão, escrita condicional e indisponibilidade',async t=>{
  let snapshot=null,backup=null,mode='normal';
  const attempts=new Map();
  function command(parts){
    const [op,key,...args]=parts;
    switch(op.toUpperCase()){
      case 'GET': return mode==='invalid'?'estado ilegível':snapshot;
      case 'SET': if(!backup)backup=args[0];return 'OK';
      case 'EVAL':{
        const [,target,before,after]=args;
        if(target.startsWith('cmv:auth:')){
          attempts.set(target,(attempts.get(target)||0)+1);
          return attempts.get(target);
        }
        if(target!=='cmv:db'||(snapshot??'')!==before||mode==='conflict')return 0;
        snapshot=after;return 1;
      }
      default:return null;
    }
  }
  const redis=http.createServer(async(req,res)=>{
    let raw='';
    for await(const chunk of req)raw+=chunk;
    const payload=JSON.parse(raw);
    const reply=cmd=>{
      const result=command(cmd);
      return {result:typeof result==='string'&&req.headers['upstash-encoding']==='base64'?Buffer.from(result).toString('base64'):result};
    };
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify(Array.isArray(payload[0])?payload.map(reply):reply(payload)));
  });
  const listen=async server=>{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
    return 'http://127.0.0.1:'+server.address().port;
  };
  process.env.VERCEL_ENV='production';
  process.env.STUDIO_REDIS_URL=await listen(redis);
  process.env.STUDIO_REDIS_TOKEN=randomBytes(12).toString('hex');
  delete process.env.STUDIO_SETUP_CODE;
  const base=await listen(http.createServer(require('../src/server')));
  let cookie;
  async function request(path,body){
    const response=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)});
    const token=response.headers.get('set-cookie');
    if(token)cookie=token.split(';')[0];
    return response;
  }
  const senha=randomBytes(16).toString('hex');
  assert.equal((await request('auth/setup',{senha})).status,503);
  const codigo=process.env.STUDIO_SETUP_CODE=randomBytes(24).toString('hex');
  assert.equal((await request('auth/setup',{senha,codigo})).status,200);
  assert.ok(snapshot);assert.ok(backup);assert.equal(JSON.parse(backup).dados.settings,undefined);
  assert.equal((await (await request('auth/status')).json()).autenticado,true);
  const opening={data:'2026-12-20',fundo:'10'};
  mode='conflict';
  assert.equal((await request('operacao/turnos',opening)).status,409);
  assert.equal(JSON.parse(snapshot).operacao,undefined);
  mode='normal';
  assert.equal((await request('operacao/turnos',opening)).status,200);
  assert.equal(JSON.parse(snapshot).operacao.turnos.length,1);
  mode='invalid';
  assert.equal((await request('auth/status')).status,503);
  assert.equal(JSON.parse(snapshot).operacao.turnos.length,1);
});
