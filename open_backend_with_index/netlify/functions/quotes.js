const DEFAULTS = ["OPEN", "LX", "BEST", "LCID", "META", "2222.SR", "KULR", "SNTG", "IONQ", "BBIG", "GNS"];
const CORS = {"content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS"};
export default async (req) => {
  if (req.method === 'OPTIONS') return new Response('', { headers: CORS });
  const url = new URL(req.url);
  const symbols = (url.searchParams.get('symbols') || '').split(',').map(s=>s.trim()).filter(Boolean);
  const list = symbols.length ? symbols : DEFAULTS;
  const out = {};
  const fKey = process.env.FINNHUB_KEY;
  if (fKey) { try {
    await Promise.all(list.map(async sym => {
      if (out[sym]) return;
      const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(sym)}&token=${fKey}`);
      if (r.ok) { const j = await r.json(); if (j && typeof j.c === 'number' && j.c > 0) out[sym] = {price:j.c, changePct:j.dp ?? null, src:'finnhub'}; }
    }));
  } catch(e){} }
  const avKey = process.env.ALPHA_VANTAGE_KEY;
  if (avKey) { try {
    await Promise.all(list.map(async sym => {
      if (out[sym]) return;
      const r = await fetch(`https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(sym)}&apikey=${avKey}`);
      if (r.ok) { const j = await r.json(); const g = j && j['Global Quote']; const price = g ? parseFloat(g['05. price']) : null;
        const changePct = g ? parseFloat((g['10. change percent']||'').replace('%','')) : null; if (price) out[sym] = {price, changePct, src:'alphavantage'}; }
    }));
  } catch(e){} }
  try {
    const missing = list.filter(s=> !out[s]);
    if (missing.length) {
      const endpoint = 'https://query1.finance.yahoo.com/v7/finance/quote?symbols=' + encodeURIComponent(missing.join(','));
      const r = await fetch('https://cors.isomorphic-git.org/' + endpoint);
      if (r.ok) { const j = await r.json();
        (j?.quoteResponse?.result||[]).forEach(row=>{ const p = row.regularMarketPrice ?? row.postMarketPrice ?? row.preMarketPrice;
          const ch = row.regularMarketChangePercent ?? null; if (p != null) out[row.symbol] = {price:p, changePct:ch, src:'yahoo'}; });
      }
    }
  } catch(e){}
  list.forEach(sym=>{ if(!out[sym]) out[sym] = {price:null, changePct:null, src:'none'}; });
  return new Response(JSON.stringify({symbols:list, quotes: out, ts: Date.now()}), { headers: CORS });
};