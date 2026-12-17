import { senhaConfere, abrirSessao, semCache } from '../lib/auth.js';

export default async function handler(req, res) {
  semCache(res);
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });
  if (!process.env.APP_PASSWORD) return res.status(500).json({ erro: 'Configure a variável APP_PASSWORD na Vercel.' });
  const senha = String(req.body?.senha ?? '');
  if (senha && senhaConfere(senha)) {
    abrirSessao(res);
    return res.status(200).json({ ok: true });
  }
  await new Promise(r => setTimeout(r, 700));
  res.status(401).json({ erro: 'Senha incorreta.' });
}
