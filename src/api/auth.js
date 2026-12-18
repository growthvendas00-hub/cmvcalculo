'use strict';

// ═══════════════════════════════════════════════════════════════
// ROTAS DE AUTENTICAÇÃO  (montadas em /api/auth)
//   GET  /status   → estado (configurado? autenticado?)
//   POST /setup    → primeiro acesso: cria a senha
//   POST /login    → entra
//   POST /logout   → sai
//   POST /senha    → troca a senha (precisa estar logado)
// ═══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const auth = require('../core/auth');

const MIN_SENHA = 8;
const attempts=new Map();
function attempt(req,res,next){
  const now=Date.now(), id=req.ip;
  if(attempts.size>1000) for(const [key,value] of attempts)if(value.until<now)attempts.delete(key);
  const prior=attempts.get(id);const record=prior&&prior.until>now?prior:{count:0,until:now+60000};
  if(record.count>=10)return res.status(429).json({erro:'Muitas tentativas. Aguarde um minuto.'});
  record.count++;attempts.set(id,record);next();
}

// IMPORTANTE: definir o cookie SEMPRE antes do res.json (no modo KV o envio
// do corpo é assíncrono, mas o header já fica preparado de forma síncrona).
function logar(req, res, body, actor) {
  const token = auth.criarToken(actor);
  res.setHeader('Set-Cookie', auth.cookieSessao(token, auth.isHttps(req)));
  return res.json(body);
}

router.get('/status', (req, res) => {
  res.json({ configurado: auth.configurado(), autenticado: auth.autenticado(req), ator: auth.ator(req) });
});

router.post('/setup', (req, res) => {
  if (auth.configurado()) return res.status(409).json({ erro: 'Senha já configurada. Use o login.' });
  const senha = (req.body && req.body.senha) || '';
  if (typeof senha !== 'string' || senha.length < MIN_SENHA || senha.length > 128) {
    return res.status(400).json({ erro: `A senha deve ter ao menos ${MIN_SENHA} caracteres.` });
  }
  auth.definirSenha(senha, req.body.nome || 'Gestor');
  return logar(req, res, { ok: true, mensagem: 'Senha criada. Bem-vindo!' });
});

router.post('/login', attempt, (req, res) => {
  if (!auth.configurado()) return res.status(409).json({ erro: 'Ainda não há senha. Crie uma no primeiro acesso.' });
  const senha = (req.body && req.body.senha) || '';
  const actor = typeof senha === 'string' && senha.length <= 128 ? auth.login(String(req.body.nome || '').trim(), senha) : null;
  if (!actor) return res.status(401).json({ erro: 'Usuário ou senha incorretos.' });
  return logar(req, res, { ok: true, ator: actor }, actor);
});

router.post('/logout', (req, res) => {
  res.setHeader('Set-Cookie', auth.cookieLogout(auth.isHttps(req)));
  res.json({ ok: true });
});

router.post('/senha', (req, res) => {
  // Esta rota está em /api/auth (fora do gate), então protegemos aqui.
  if (auth.ator(req)?.role !== 'gestor') return res.status(401).json({ erro: 'Faça login para trocar a senha.' });
  const atual = (req.body && req.body.senha_atual) || '';
  const nova = (req.body && req.body.senha_nova) || '';
  if (!auth.verificarSenha(atual)) return res.status(401).json({ erro: 'Senha atual incorreta.' });
  if (typeof nova !== 'string' || nova.length < MIN_SENHA || nova.length > 128) {
    return res.status(400).json({ erro: `A nova senha deve ter ao menos ${MIN_SENHA} caracteres.` });
  }
  auth.definirSenha(nova);
  auth.rotacionarSegredo();          // derruba outras sessões
  return logar(req, res, { ok: true, mensagem: 'Senha alterada.' }); // renova a sessão atual
});

router.get('/usuarios',(req,res)=>{
  if(auth.ator(req)?.role!=='gestor') return res.status(403).json({erro:'Acesso reservado ao gestor.'});
  res.json(auth.listarUsuarios());
});
router.post('/usuarios',(req,res)=>{
  if(auth.ator(req)?.role!=='gestor') return res.status(403).json({erro:'Acesso reservado ao gestor.'});
  const result=auth.criarUsuario(req.body);
  res.status(result.erro?400:201).json(result);
});
router.delete('/usuarios/:id',(req,res)=>{
  if(auth.ator(req)?.role!=='gestor') return res.status(403).json({erro:'Acesso reservado ao gestor.'});
  if(!auth.desativarUsuario(req.params.id)) return res.status(404).json({erro:'Usuário não encontrado.'});
  res.json({ok:true});
});
module.exports = router;
