const DEFAULTS = ["OPEN", "LX", "BEST", "LCID", "META", "2222.SR"];
const CORS = {"content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS"};
const NAME_MAP = {
  "OPEN":"Opendoor","LX":"LexinFintech","BEST":"BEST Inc","LCID":"Lucid Group","META":"Meta Platforms","2222.SR":"Saudi Aramco"
};
function parseGoogleRss(xml){
  const items = []; const rxItem = /<item>([\s\S]*?)<\/item>/g; let m;
  while ((m = rxItem.exec(xml))){
    const block = m[1];
    const title = (block.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/) || [,''])[1] || (block.match(/<title>(.*?)<\/title>/)||[,''])[1];
    const link = (block.match(/<link>(.*?)<\/link>/)||[,''])[1];
    const pub = (block.match(/<pubDate>(.*?)<\/pubDate>/)||[,''])[1];
    items.push({title, link, publishedAt: pub});
  } return items.slice(0, 20);
}
export default async (req) => {
  if (req.method === 'OPTIONS') return new Response('', { headers: CORS });
  const url = new URL(req.url);
  const symbols = (url.searchParams.get('symbols') || '').split(',').map(s=>s.trim()).filter(Boolean);
  const list = symbols.length ? symbols : DEFAULTS;
  const all = []; const apiKey = process.env.NEWSAPI_KEY;
  if (apiKey) { try {
    const qTerms = list.map(s=> NAME_MAP[s] ? `"${NAME_MAP[s]}" OR "${s}"` : `"${s}"`).join(' OR ');
    const r = await fetch(`https://newsapi.org/v2/everything?q=${encodeURIComponent(qTerms)}&language=en&sortBy=publishedAt&pageSize=50`, { headers: { 'X-Api-Key': apiKey } });
    if (r.ok) { const j = await r.json(); (j.articles||[]).forEach(a=> all.push({title:a.title, source:a.source?.name, url:a.url, publishedAt:a.publishedAt})); }
  } catch(e){} }
  try { await Promise.all(list.map(async s=>{
    const q = NAME_MAP[s] ? `${NAME_MAP[s]} OR ${s}` : s;
    const r = await fetch(`https://cors.isomorphic-git.org/https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`);
    if (r.ok) { const xml = await r.text(); const items = parseGoogleRss(xml).map(i=>({title:i.title, source:'Google News', url:i.link, publishedAt:i.publishedAt, symbol:s}));
      all.push(...items); }
  })); } catch(e){}
  const seen = new Set();
  const dedup = all.filter(a=>{const k=(a.title||'').toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true;}).sort((a,b)=> new Date(b.publishedAt)-new Date(a.publishedAt)).slice(0,60);
  return new Response(JSON.stringify({symbols:list, news: dedup, ts: Date.now()}), { headers: CORS });
};