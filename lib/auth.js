import crypto from 'node:crypto';

const DIAS = 30;

function chave() {
  return crypto.createHash('sha256')
    .update('clientes-inativos:' + (process.env.APP_PASSWORD || '') + ':' + (process.env.SESSION_SECRET || ''))
    .digest();
}

function assinar(exp) {
  return exp + '.' + crypto.createHmac('sha256', chave()).update(String(exp)).digest('base64url');
}

function igual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function senhaConfere(senha) {
  const certa = process.env.APP_PASSWORD;
  if (!certa) return false;
  const h = v => crypto.createHash('sha256').update(String(v)).digest();
  return crypto.timingSafeEqual(h(senha), h(certa));
}

export function logado(req) {
  if (!process.env.APP_PASSWORD) return false;
  const c = (req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith('sess='));
  if (!c) return false;
  const v = decodeURIComponent(c.slice(5));
  const exp = v.split('.')[0];
  if (!/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  return igual(v, assinar(exp));
}

export function ehCron(req) {
  const s = process.env.CRON_SECRET;
  return !!s && igual(req.headers.authorization || '', `Bearer ${s}`);
}

export function abrirSessao(res) {
  const exp = Date.now() + DIAS * 864e5;
  res.setHeader('Set-Cookie', `sess=${encodeURIComponent(assinar(exp))}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DIAS * 86400}`);
}

export function fecharSessao(res) {
  res.setHeader('Set-Cookie', 'sess=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
}

// Responde 401 e devolve false quando não há sessão
export function exigirLogin(req, res) {
  if (logado(req)) return true;
  res.status(401).json({ erro: 'Faça login.' });
  return false;
}

export function semCache(res) {
  res.setHeader('Cache-Control', 'no-store');
}
