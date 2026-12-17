import { fecharSessao, semCache } from '../lib/auth.js';

export default function handler(req, res) {
  semCache(res);
  fecharSessao(res);
  res.status(200).json({ ok: true });
}
