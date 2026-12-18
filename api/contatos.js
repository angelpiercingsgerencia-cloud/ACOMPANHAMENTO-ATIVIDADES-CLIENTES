// Liga os nomes de cliente dos pedidos aos cadastros de contato
export const chave = nome => String(nome ?? '').replace(/^\d{2}\.\d{3}\.\d{3}\s+/, '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const dig = s => String(s ?? '').replace(/\D/g, '');
const ativo = s => /^a/i.test(String(s ?? '').trim());

function nota(c) {
  return [(c.celular ? 1 : 0) + (c.fone ? 1 : 0), c.vendedor ? 1 : 0, dig(c.doc) ? 1 : 0, ativo(c.situacao) ? 1 : 0];
}
function melhor(a, b) {
  const x = nota(a), y = nota(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i] ? a : b;
  return Number(a.id) <= Number(b.id) ? a : b;
}

// contatos: linhas do banco; nomesClientes: Set de chaves de cliente presentes nos pedidos
export function mapaContatos(contatos, nomesClientes) {
  const porDoc = new Map();
  for (const c of contatos) {
    const d = dig(c.doc);
    if (d.length === 11 || d.length === 14) {
      const cur = porDoc.get(d);
      if (cur == null || Number(c.id) < cur) porDoc.set(d, Number(c.id));
    }
  }
  const porNome = new Map();
  for (const c of contatos) {
    for (const n of new Set([c.nome, c.fantasia].filter(Boolean).map(chave))) {
      if (!n || !nomesClientes.has(n)) continue;
      if (!porNome.has(n)) porNome.set(n, []);
      porNome.get(n).push(c);
    }
  }
  const out = {};
  for (const [k, lista] of porNome) {
    const b = lista.reduce(melhor);
    const d = dig(b.doc);
    const docs = new Set(lista.map(c => dig(c.doc)).filter(Boolean));
    const e = {
      t: (b.celular || b.fone || '').trim(),
      v: (b.vendedor || '').trim(),
      l: [b.cidade, b.uf].map(x => (x || '').trim()).filter(Boolean).join(' - '),
      g: String((d.length === 11 || d.length === 14) ? porDoc.get(d) : b.id),
    };
    if (b.celular && b.fone && dig(b.celular) !== dig(b.fone)) e.t2 = b.fone.trim();
    if (docs.size > 1) e.m = 1;
    if (/^e/i.test(String(b.situacao ?? '').trim())) e.x = 1; // cadastro excluído no Tiny
    for (const x of Object.keys(e)) if (e[x] === '' || e[x] == null) delete e[x];
    out[k] = e;
  }
  return out;
}
