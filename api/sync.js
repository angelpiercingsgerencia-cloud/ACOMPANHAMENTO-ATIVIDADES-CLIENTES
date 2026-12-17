import { ensure, getEstado, setEstado, upsertPedidos, upsertContatos } from '../lib/db.js';
import { tiny, LimiteTiny, pedidoDaApi, contatoDaApi, brDe } from '../lib/tiny.js';
import { logado, ehCron, semCache } from '../lib/auth.js';

const ORCAMENTO_MS = 45000;
const dormir = ms => new Promise(r => setTimeout(r, ms));
const mesSP = d => brDe(d).split('/').reverse().slice(0, 2).join('-'); // AAAA-MM
const proxMes = m => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
const mesesEntre = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1) + 1; };

function resumo(st, done) {
  if (!st) return { done: true, msg: 'Ainda não sincronizado.', fracao: 0 };
  const p = st.pagina || 1, np = st.np || 0, pag = np ? ` (página ${p} de ${np})` : '';
  let msg = 'Sincronizado.', fracao = 1;
  if (st.etapa === 'pedidos' && st.modo === 'carga') {
    const tot = Math.max(1, mesesEntre(st.inicio, mesSP(new Date())));
    const feito = Math.min(tot, mesesEntre(st.inicio, st.mes) - 1);
    msg = `Buscando pedidos de ${st.mes.slice(5)}/${st.mes.slice(0, 4)}${pag}…`;
    fracao = 0.8 * (feito + (np ? (p - 1) / np : 0)) / tot;
  } else if (st.etapa === 'pedidos') {
    msg = `Buscando pedidos novos ou alterados${pag}…`;
    fracao = 0.5 * (np ? (p - 1) / np : 0);
  } else if (st.etapa === 'contatos') {
    msg = `Buscando contatos${pag}…`;
    const base = st.modo === 'carga' ? 0.8 : 0.5;
    fracao = base + (1 - base) * (np ? (p - 1) / np : 0);
  }
  return { done, etapa: st.etapa, modo: st.modo, msg, fracao, processados: st.n || 0,
    ultimoOk: st.ultimoOk || null, cargaFeita: !!st.cargaFeita, contatosErro: st.contatosErro || null };
}

export async function passo({ novo = false, refazer = false } = {}) {
  const t0 = Date.now();
  let st = await getEstado('sync');
  const agora = new Date();

  if (!st || st.etapa === 'ok' || refazer) {
    if (!novo && !refazer) return resumo(st, true);
    const inicio = String(process.env.SYNC_DESDE || '2026-01-01').slice(0, 7);
    if (!st || !st.cargaFeita || refazer) {
      st = { etapa: 'pedidos', modo: 'carga', inicio, mes: inicio, pagina: 1, marco: agora.toISOString(),
        cargaFeita: false, ultimoOk: st?.ultimoOk || null, n: 0 };
    } else {
      st = { ...st, etapa: 'pedidos', modo: 'inc', pagina: 1, np: 0, n: 0, erro: null, contatosErro: null,
        desde: new Date(Date.parse(st.ultimoOk) - 2 * 864e5).toISOString(), marco: agora.toISOString() };
    }
    await setEstado('sync', st);
  }

  const pausa = Math.max(0, Number(process.env.TINY_PAUSA_MS ?? 1200));
  const concluir = () => {
    st.etapa = 'ok'; st.ultimoOk = st.marco; st.erro = null;
    if (st.modo === 'carga') st.cargaFeita = true;
  };
  let primeira = true;
  try {
    while (st.etapa !== 'ok' && Date.now() - t0 < ORCAMENTO_MS) {
      if (!primeira) await dormir(pausa);
      primeira = false;

      if (st.etapa === 'pedidos') {
        let params;
        if (st.modo === 'carga') {
          if (st.mes > mesSP(new Date())) { st.etapa = 'contatos'; st.pagina = 1; st.np = 0; await setEstado('sync', st); continue; }
          const [y, m] = st.mes.split('-').map(Number), mm = String(m).padStart(2, '0');
          const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
          params = { dataInicial: `01/${mm}/${y}`, dataFinal: `${ultimo}/${mm}/${y}`, pagina: st.pagina, sort: 'ASC' };
        } else {
          params = { dataAtualizacao: brDe(new Date(st.desde), true), pagina: st.pagina };
        }
        const ret = await tiny('pedidos.pesquisa.php', params);
        const rows = (ret.pedidos || []).map(pedidoDaApi).filter(Boolean);
        await upsertPedidos(rows);
        st.n = (st.n || 0) + rows.length;
        st.np = Number(ret.numero_paginas) || 0;
        if (st.pagina < st.np) st.pagina++;
        else if (st.modo === 'carga') { st.mes = proxMes(st.mes); st.pagina = 1; st.np = 0; }
        else { st.etapa = 'contatos'; st.pagina = 1; st.np = 0; }
      } else if (st.etapa === 'contatos') {
        try {
          const params = { pesquisa: '', pagina: st.pagina };
          if (st.modo === 'inc') params.dataMinimaAtualizacao = brDe(new Date(st.desde), true);
          const ret = await tiny('contatos.pesquisa.php', params);
          await upsertContatos((ret.contatos || []).map(contatoDaApi).filter(Boolean));
          st.np = Number(ret.numero_paginas) || 0;
          if (st.pagina < st.np) st.pagina++;
          else concluir();
        } catch (e) {
          if (e instanceof LimiteTiny) throw e;
          st.contatosErro = e.message;
          concluir();
        }
      }
      await setEstado('sync', st);
    }
  } catch (e) {
    if (e instanceof LimiteTiny) {
      await setEstado('sync', st);
      return { ...resumo(st, false), espera: 60, msg: 'O Tiny pediu uma pausa por excesso de acessos.' };
    }
    st.erro = e.message;
    await setEstado('sync', st);
    throw e;
  }
  return resumo(st, st.etapa === 'ok');
}

export default async function handler(req, res) {
  semCache(res);
  const cron = ehCron(req);
  if (!cron && !logado(req)) return res.status(401).json({ erro: 'Faça login.' });
  try {
    await ensure();
    const r = await passo({ novo: cron || req.query?.novo === '1', refazer: !cron && req.query?.refazer === '1' });
    res.status(200).json(r);
  } catch (e) {
    res.status(500).json({ erro: e.message || 'Erro na sincronização.' });
  }
}
