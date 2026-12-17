/* Leitura de exportações de pedidos de venda (PDF ou planilha) e cálculo de inatividade */
(function (g) {
  const DT = /^(\d{2})\/(\d{2})\/(\d{4})/;

  function num(s) {
    if (typeof s === 'number') return s;
    s = String(s ?? '').trim().replace(/R\$|\s/g, '');
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
    const v = parseFloat(s);
    return isFinite(v) ? v : NaN;
  }

  function isoFromBR(s) {
    const m = String(s).trim().match(DT);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
  }

  // Itens de texto de uma página do PDF ({str,x,y}) -> pedidos
  function ordersFromPdfItems(items, out) {
    const its = items.filter(i => i.str && i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    let cur = null;
    for (const i of its) {
      if (!cur || Math.abs(cur.y - i.y) > 2) { cur = { y: i.y, cells: [] }; rows.push(cur); }
      cur.cells.push(i);
    }
    let last = null;
    for (const r of rows) {
      r.cells.sort((a, b) => a.x - b.x);
      const c = r.cells.map(i => i.str.trim());
      if (/^\d{3,8}$/.test(c[0]) && DT.test(c[1] || '')) {
        const k = DT.test(c[2] || '') ? 3 : 2;
        const v = num(c[c.length - 1]);
        if (c.length < k + 3 || !isFinite(v)) { last = null; continue; }
        last = [+c[0], isoFromBR(c[1]), c.slice(k, c.length - 2).join(' '), c[c.length - 2], v];
        out.push(last);
      } else if (last && c.length === 1 && r.cells[0].x > 120 && r.cells[0].x < 420 && !/valor total/i.test(c[0])) {
        last[2] += ' ' + c[0];
      } else last = null;
    }
    return out;
  }

  // Linhas de planilha (array de arrays) -> pedidos
  function ordersFromSheetRows(rows) {
    const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    let h = -1, col = {};
    for (let i = 0; i < Math.min(rows.length, 30); i++) {
      const r = rows[i].map(norm);
      const f = re => r.findIndex(x => re.test(x));
      const cli = f(/^(cliente|nome( do cliente| contato)?|contato)$/), dat = f(/^data( do pedido| da venda| de emissao| pedido)?$/);
      if (cli >= 0 && dat >= 0) {
        h = i;
        col = {
          n: f(/^(n[ºo°.]*( do)? pedido|numero( do pedido)?|n[ºo°]|pedido|id)$/),
          d: dat, c: cli,
          s: f(/^(situacao|status|situacao do pedido)$/),
          v: f(/^(total|valor total|total do pedido|valor)$/)
        };
        break;
      }
    }
    if (h < 0) throw new Error('Não achei as colunas de Data e Cliente na planilha.');
    const out = [];
    for (const r of rows.slice(h + 1)) {
      const c = String(r[col.c] ?? '').trim();
      let d = r[col.d];
      if (d instanceof Date) d = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      else if (typeof d === 'number') d = new Date(Math.round((d - 25569) * 864e5)).toISOString().slice(0, 10);
      else d = isoFromBR(d) || (/^\d{4}-\d{2}-\d{2}/.test(String(d)) ? String(d).slice(0, 10) : null);
      if (!c || !d) continue;
      const n = col.n >= 0 ? parseInt(String(r[col.n]).replace(/\D/g, ''), 10) : NaN;
      const v = col.v >= 0 ? num(r[col.v]) : 0;
      out.push([isFinite(n) ? n : 'p' + d + c, d, c, col.s >= 0 ? String(r[col.s] ?? '').trim() : '', isFinite(v) ? v : 0]);
    }
    return out;
  }

  // Chave do cliente: sem prefixo de CNPJ (ex.: "22.808.442 "), sem acento, minúsculas
  function clientKey(name) {
    return String(name).replace(/^\d{2}\.\d{3}\.\d{3}\s+/, '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // pedidos -> clientes {k,nome,ultima,primeira,pedidos,total,lista}
  function aggregate(orders, opts) {
    const skip = new Set(opts.excluir || []), min = opts.minValor ?? 1, until = opts.ate || '9999';
    const m = new Map();
    for (const o of orders) {
      const [, d, c, s, v] = o;
      if (skip.has(s) || v < min || d > until) continue;
      const k = opts.keyOf ? opts.keyOf(c) : clientKey(c);
      let x = m.get(k);
      if (!x) { x = { k, nome: c, ultima: d, primeira: d, pedidos: 0, total: 0, lista: [] }; m.set(k, x); }
      x.pedidos++; x.total += v; x.lista.push(o);
      if (d >= x.ultima) { x.ultima = d; x.nome = c.replace(/^\d{2}\.\d{3}\.\d{3}\s+/, ''); }
      if (d < x.primeira) x.primeira = d;
    }
    return [...m.values()];
  }

  g.Inativos = { num, isoFromBR, ordersFromPdfItems, ordersFromSheetRows, clientKey, aggregate };
  if (typeof module !== 'undefined') module.exports = g.Inativos;
})(typeof window !== 'undefined' ? window : globalThis);
