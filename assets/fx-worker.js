// GoldSMC FX feed: Cloudflare Worker.
// Returns price, day change, high, low and a small price line for the Forex board tiles.
// Source: Yahoo Finance chart data (unofficial, delayed, no key needed). Cached for 60 seconds.
const SYMS = [
  ["EURUSD=X", "EUR/USD", 4], ["GBPUSD=X", "GBP/USD", 4], ["USDJPY=X", "USD/JPY", 2], ["CL=F", "Crude oil WTI", 2],
  ["USDCAD=X", "USD/CAD", 4], ["USDCHF=X", "USD/CHF", 4], ["AUDUSD=X", "AUD/USD", 4], ["GC=F", "Gold (futures)", 2],
  ["NZDUSD=X", "NZD/USD", 4], ["EURGBP=X", "EUR/GBP", 4], ["GBPJPY=X", "GBP/JPY", 2], ["BTC-USD", "BTC/USD", 2]
];
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "*" };
const json = (obj, status, maxAge) => new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "public, max-age=" + maxAge } });

async function one([sym, label, dp]) {
  try {
    const res = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?interval=5m&range=1d", { headers: { "User-Agent": "Mozilla/5.0 (compatible; GoldSMC-feed)" } });
    if (!res.ok) return null;
    const r = (await res.json()).chart.result[0], m = r.meta, q = r.indicators.quote[0];
    const closes = (q.close || []).filter(v => v != null); if (!closes.length) return null;
    const highs = (q.high || []).filter(v => v != null), lows = (q.low || []).filter(v => v != null);
    const price = m.regularMarketPrice != null ? m.regularMarketPrice : closes[closes.length - 1];
    const prev = m.chartPreviousClose != null ? m.chartPreviousClose : m.previousClose;
    const high = m.regularMarketDayHigh != null ? m.regularMarketDayHigh : Math.max(...highs);
    const low = m.regularMarketDayLow != null ? m.regularMarketDayLow : Math.min(...lows);
    const step = Math.max(1, Math.ceil(closes.length / 90));
    const spark = closes.filter((_, i) => i % step === 0 || i === closes.length - 1);
    const chg = prev ? price - prev : 0;
    return { sym, label, dp, price, prev, chg, pct: prev ? (chg / prev) * 100 : 0, high, low, spark };
  } catch (e) { return null; }
}

export default {
  async fetch(req, env, ctx) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    if (url.pathname !== "/fx") return new Response("GoldSMC FX feed. Use /fx", { headers: CORS });
    const cache = caches.default, key = new Request(url.origin + "/fx");
    const hit = await cache.match(key); if (hit) return hit;
    const items = (await Promise.all(SYMS.map(one))).filter(Boolean);
    if (!items.length) return json({ error: "No data from the source right now." }, 502, 0);
    const out = json({ t: Date.now(), source: "Yahoo Finance (delayed)", items }, 200, 60);
    ctx.waitUntil(cache.put(key, out.clone())); return out;
  }
};
