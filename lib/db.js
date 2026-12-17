import { neon } from '@neondatabase/serverless';

let _q = null;
let _ready = null;

// Executa uma consulta com parâmetros $1, $2… e devolve as linhas
export async function q(text, params = []) {
  if (!_q) {
    if (globalThis.__TEST_QUERY) _q = globalThis.__TEST_QUERY;
    else {
      const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
      if (!url) throw new Error('Banco de dados não configurado: ligue o Neon na Vercel (variável DATABASE_URL).');
      const sql = neon(url);
      _q = (t, p) => sql.query(t, p);
    }
  }
  return _q(text, params);
}

// Cria as tabelas na primeira vez
export function ensure() {
  if (!_ready) {
    _ready = (async () => {
      await q(`CREATE TABLE IF NOT EXISTS pedidos (
        id BIGINT PRIMARY KEY,
        numero BIGINT,
        data DATE NOT NULL,
        cliente TEXT NOT NULL,
        valor NUMERIC(14,2) NOT NULL DEFAULT 0,
        situacao TEXT,
        vendedor TEXT,
        atualizado TIMESTAMPTZ NOT NULL DEFAULT now())`);
      await q(`CREATE INDEX IF NOT EXISTS pedidos_data ON pedidos (data)`);
      await q(`CREATE TABLE IF NOT EXISTS contatos (
        id BIGINT PRIMARY KEY,
        nome TEXT, fantasia TEXT, doc TEXT, fone TEXT, celular TEXT,
        cidade TEXT, uf TEXT, vendedor TEXT, situacao TEXT,
        atualizado TIMESTAMPTZ NOT NULL DEFAULT now())`);
      await q(`CREATE TABLE IF NOT EXISTS marcas (
        k TEXT PRIMARY KEY, s TEXT NOT NULL, em BIGINT NOT NULL)`);
      await q(`CREATE TABLE IF NOT EXISTS estado (
        chave TEXT PRIMARY KEY, valor JSONB NOT NULL)`);
    })().catch(e => { _ready = null; throw e; });
  }
  return _ready;
}

export async function getEstado(chave) {
  const r = await q('SELECT valor FROM estado WHERE chave = $1', [chave]);
  return r[0]?.valor ?? null;
}

export async function setEstado(chave, valor) {
  await q(`INSERT INTO estado (chave, valor) VALUES ($1, $2::jsonb)
           ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [chave, JSON.stringify(valor)]);
}

const s = v => (v == null ? '' : String(v).trim());

// Grava pedidos: [{id, numero, data(AAAA-MM-DD), cliente, valor, situacao, vendedor}]
export async function upsertPedidos(rows) {
  if (!rows.length) return;
  await q(`INSERT INTO pedidos (id, numero, data, cliente, valor, situacao, vendedor, atualizado)
    SELECT a, b, c, d, e, f, g, now()
    FROM unnest($1::bigint[], $2::bigint[], $3::date[], $4::text[], $5::numeric[], $6::text[], $7::text[]) AS t(a, b, c, d, e, f, g)
    ON CONFLICT (id) DO UPDATE SET numero = EXCLUDED.numero, data = EXCLUDED.data, cliente = EXCLUDED.cliente,
      valor = EXCLUDED.valor, situacao = EXCLUDED.situacao, vendedor = EXCLUDED.vendedor, atualizado = now()`,
    [rows.map(r => r.id), rows.map(r => r.numero), rows.map(r => r.data), rows.map(r => s(r.cliente)),
     rows.map(r => r.valor), rows.map(r => s(r.situacao)), rows.map(r => s(r.vendedor))]);
}

// Grava contatos; campos vazios não apagam o que já existe (ex.: celular vindo da planilha)
export async function upsertContatos(rows) {
  if (!rows.length) return;
  const cols = ['nome', 'fantasia', 'doc', 'fone', 'celular', 'cidade', 'uf', 'vendedor', 'situacao'];
  await q(`INSERT INTO contatos (id, ${cols.join(', ')}, atualizado)
    SELECT a, b, c, d, e, f, g, h, i, j, now()
    FROM unnest($1::bigint[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[])
      AS t(a, b, c, d, e, f, g, h, i, j)
    ON CONFLICT (id) DO UPDATE SET ${cols.map(c => `${c} = COALESCE(NULLIF(EXCLUDED.${c}, ''), contatos.${c})`).join(', ')}, atualizado = now()`,
    [rows.map(r => r.id), ...cols.map(c => rows.map(r => s(r[c])))]);
}
