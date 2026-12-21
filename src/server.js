const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3001;
app.disable('x-powered-by');
app.use((req,res,next)=>{
  res.set({
    'X-Content-Type-Options':'nosniff',
    'X-Frame-Options':'DENY',
    'Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; connect-src 'self'",
    'Permissions-Policy':'camera=(), microphone=(), geolocation=()'
  });
  next();
});

app.set('trust proxy', 1); // honra x-forwarded-proto (Vercel) p/ cookie Secure

// Captura o corpo cru (necessário para validar a assinatura HMAC do WhatsApp).
// limit 8mb: backups de restauração podem ser maiores que o padrão (100kb).
app.use(express.json({
  limit: '8mb',
  verify: (req, res, buf) => { req.rawBody = buf; },
}));
app.use(express.static(path.join(__dirname, '..', 'public')));

const storage = require('./core/storage');

const tx = require('./core/transaction');
app.use('/api', (req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.get('origin')){
    try{if(new URL(req.get('origin')).host!==req.get('host'))return res.status(403).json({erro:'Origem da operação inválida.'});}catch{return res.status(403).json({erro:'Origem da operação inválida.'});}
  }
  next();
});
app.use('/api', tx.middleware);

// ─── Gate de autenticação ───────────────────────────────────────
// Roda DEPOIS do hydrate (precisa das settings carregadas). Libera as
// rotas de auth e o webhook do WhatsApp (a Meta precisa alcançá-lo).
const auth = require('./core/auth');
app.use('/api', (req, res, next) => {
  // Libera SÓ o que a Meta precisa alcançar sem cookie: a verificação (GET) e o
  // recebimento (POST) do webhook, ambos em /webhook/whatsapp exato, e as rotas
  // de auth. O simulador (/webhook/whatsapp/test) e o log ficam protegidos —
  // senão qualquer um poderia injetar lançamentos sem login.
  if (req.path.startsWith('/auth/')) return next();
  if (req.path.startsWith('/webhook/whatsapp')) return res.status(410).json({ erro: 'Lançamentos por WhatsApp estão suspensos nesta versão.' });
  req.actor = auth.ator(req);
  if (req.actor) {
    tx.current().actor=req.actor;
    if (req.actor.role !== 'gestor' && !/^\/operacao(?:\/|$)/.test(req.path)) return res.status(403).json({ erro: 'Ação reservada ao gestor.' });
    return next();
  }
  return res.status(401).json({ erro: 'Não autenticado.' });
});

app.use('/api/auth', require('./api/auth'));
app.use('/api', tx.idempotency);
app.use('/api/operacao', require('./api/operacao'));
// O turno operacional é o escritor oficial de fatos físicos e financeiros.
app.use('/api',(req,res,next)=>{
  if(['GET','HEAD','OPTIONS'].includes(req.method))return next();
  const active=(storage.lerOperacao().turnos||[]).some(t=>t.status==='aberto');
  if(!active)return next();
  const p=req.path.toLowerCase().replace(/\/+$/,'');
  if(p==='/backup/restaurar')return res.status(409).json({erro:'Encerre o turno e exporte uma cópia antes de restaurar.'});
  const stock= /^\/estoque\/(movimento|contagem)$/.test(p)||/^\/preparos\/[^/]+\/producao$/.test(p)||/^\/ingredientes\/[^/]+\/converter-uso$/.test(p);
  const purchase=p==='/ingredientes'&&req.method==='POST'&&req.body.lancar_estoque!==false;
  const oldCash=p==='/caixa'||p.startsWith('/caixa/');
  if(stock||purchase||oldCash||p==='/auditoria/corrigir')return res.status(409).json({erro:'Há um turno aberto. Registre o fato em Recebimentos, Folhas ou Financeiro para vincular ao fechamento.'});
  next();
});

const routes = require('./api/routes');
app.use('/api', routes);

// Webhook do WhatsApp (fica sob /api para herdar o carregamento do banco KV)
// A escrita externa permanece suspensa até validação do canal.

// Rota de API não encontrada → responde JSON (não a página). Evita que um
// fetch para um endpoint errado receba HTML e quebre o JSON.parse no front.
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota de API não encontrada.' }));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if(!err.status)console.error('Erro interno na requisição.');
  if(err.type==='entity.parse.failed')return res.status(400).json({erro:'JSON inválido.'});
  res.status(err.status || 500).json({ erro: err.status ? err.message : 'Não foi possível concluir a operação.' });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// No Vercel o módulo é exportado; localmente ouvimos a porta
if (require.main === module && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`\n  ╔══════════════════════════════════════╗`);
    console.log(`  ║     CMV STUDIO — Iniciado            ║`);
    console.log(`  ║  Acesse: http://localhost:${PORT}       ║`);
    console.log(`  ╚══════════════════════════════════════╝\n`);
  });
}

module.exports = app;
