// API v2 do Tiny / Olist ERP (token da tela "Integração com API do ERP")
const BASE = process.env.TINY_BASE_URL || 'https://api.tiny.com.br/api2/';

export class LimiteTiny extends Error {}

export async function tiny(metodo, params = {}) {
  const token = process.env.TINY_TOKEN;
  if (!token) throw new Error('TINY_TOKEN não configurado na Vercel.');
  const body = new URLSearchParams({ token, formato: 'json' });
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) body.set(k, String(v));
  let r;
  try {
    r = await fetch(BASE + metodo, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(25000),
    });
  } catch (e) {
    throw new Error('Não consegui falar com a API do Tiny: ' + (e.message || e));
  }
  if (r.status === 429) throw new LimiteTiny('Limite de acessos à API do Tiny atingido.');
  const j = await r.json().catch(() => null);
  const ret = j?.retorno;
  if (!ret) throw new Error(`Resposta inesperada da API do Tiny (HTTP ${r.status}).`);
  if (String(ret.status).toUpperCase() === 'OK') return ret;
  const cod = String(ret.codigo_erro ?? '');
  const msg = (ret.erros || []).map(e => e?.erro || e).filter(Boolean).join('; ') || 'erro desconhecido';
  // 20 = a consulta não retornou registros
  if (cod === '20' || /n[ãa]o retornou registros/i.test(msg)) return { ...ret, vazio: true, numero_paginas: 0 };
  // 6 = API bloqueada por excesso de acessos
  if (cod === '6' || /bloquead|excedid|limite/i.test(msg)) throw new LimiteTiny('Limite de acessos à API do Tiny atingido: ' + msg);
  throw new Error(`Tiny respondeu com erro${cod ? ' ' + cod : ''}: ${msg}`);
}

// dd/mm/aaaa -> aaaa-mm-dd
export function isoDe(br) {
  const m = String(br || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

// Date -> dd/mm/aaaa (com hora opcional) no fuso de São Paulo
export function brDe(date, comHora = false) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(date).map(x => [x.type, x.value]));
  const d = `${p.day}/${p.month}/${p.year}`;
  return comHora ? `${d} ${p.hour === '24' ? '00' : p.hour}:${p.minute}:${p.second}` : d;
}

export function numero(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').trim();
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

export function pedidoDaApi(item) {
  const p = item?.pedido || item;
  const data = isoDe(p.data_pedido);
  if (!p?.id || !data) return null;
  return {
    id: Number(p.id),
    numero: Number(String(p.numero ?? '').replace(/\D/g, '')) || null,
    data,
    cliente: p.nome || '',
    valor: numero(p.valor),
    situacao: p.situacao || '',
    vendedor: p.nome_vendedor || '',
  };
}

export function contatoDaApi(item) {
  const c = item?.contato || item;
  if (!c?.id) return null;
  return {
    id: Number(c.id),
    nome: c.nome, fantasia: c.fantasia, doc: c.cpf_cnpj,
    fone: c.fone, celular: c.celular,
    cidade: c.cidade, uf: c.uf,
    vendedor: c.nome_vendedor, situacao: c.situacao,
  };
}
