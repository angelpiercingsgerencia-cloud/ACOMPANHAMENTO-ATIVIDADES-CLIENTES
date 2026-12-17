import { ensure, q, getEstado } from '../lib/db.js';
import { exigirLogin, semCache } from '../lib/auth.js';
import { chave, mapaContatos } from '../lib/contatos.js';

export default async function handler(req, res) {
  semCache(res);
  if (!exigirLogin(req, res)) return;
  try {
    await ensure();
    const [ped, cont, marc, st] = await Promise.all([
      q(`SELECT COALESCE(numero, id) AS n, to_char(data, 'YYYY-MM-DD') AS d, cliente, situacao, valor::float8 AS v, vendedor
         FROM pedidos ORDER BY data DESC, n DESC`),
      q('SELECT id, nome, fantasia, doc, fone, celular, cidade, uf, vendedor, situacao FROM contatos'),
      q('SELECT k, s, em FROM marcas'),
      getEstado('sync'),
    ]);
    const pedidos = ped.map(r => [Number(r.n), r.d, r.cliente, r.situacao || '', Number(r.v), r.vendedor || '']);
    const nomes = new Set(pedidos.map(p => chave(p[2])));
    const contatos = cont.length ? mapaContatos(cont, nomes) : {};
    const marcas = {};
    for (const m of marc) marcas[m.k] = { s: m.s, em: Number(m.em) };
    res.status(200).json({
      pedidos, contatos, marcas, totalContatos: cont.length,
      sync: st && { etapa: st.etapa, modo: st.modo, ultimoOk: st.ultimoOk || null, cargaFeita: !!st.cargaFeita,
        contatosErro: st.contatosErro || null, erro: st.erro || null },
    });
  } catch (e) {
    res.status(500).json({ erro: e.message || 'Não consegui ler os dados.' });
  }
}
