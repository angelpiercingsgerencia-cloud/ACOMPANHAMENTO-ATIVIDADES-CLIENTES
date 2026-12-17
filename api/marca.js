import { ensure, q } from '../lib/db.js';
import { exigirLogin, semCache } from '../lib/auth.js';

export default async function handler(req, res) {
  semCache(res);
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });
  if (!exigirLogin(req, res)) return;
  const { k, s } = req.body || {};
  if (typeof k !== 'string' || !k || k.length > 300 || !(s === null || s === 'sol' || s === 'ok'))
    return res.status(400).json({ erro: 'Marcação inválida.' });
  try {
    await ensure();
    if (s === null) await q('DELETE FROM marcas WHERE k = $1', [k]);
    else await q(`INSERT INTO marcas (k, s, em) VALUES ($1, $2, $3)
                  ON CONFLICT (k) DO UPDATE SET s = EXCLUDED.s, em = EXCLUDED.em`, [k, s, Date.now()]);
    res.status(200).json({ ok: true });
  } catch (e) {
    res.status(500).json({ erro: e.message || 'Não consegui salvar.' });
  }
}
