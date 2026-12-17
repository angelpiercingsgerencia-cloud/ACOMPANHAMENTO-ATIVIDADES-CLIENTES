import { ensure, upsertContatos } from '../lib/db.js';
import { exigirLogin, semCache } from '../lib/auth.js';

// Importação de contatos exportados do Tiny em planilha (complementa a API: celular, vendedor)
export default async function handler(req, res) {
  semCache(res);
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });
  if (!exigirLogin(req, res)) return;
  const linhas = Array.isArray(req.body?.linhas) ? req.body.linhas : null;
  if (!linhas || linhas.length > 3000) return res.status(400).json({ erro: 'Envie até 3.000 contatos por vez.' });
  const rows = linhas
    .map(l => ({ ...l, id: Number(l?.id) }))
    .filter(l => Number.isSafeInteger(l.id) && l.id > 0);
  try {
    await ensure();
    await upsertContatos(rows);
    res.status(200).json({ ok: true, gravados: rows.length });
  } catch (e) {
    res.status(500).json({ erro: e.message || 'Não consegui gravar os contatos.' });
  }
}
