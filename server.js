'use strict';
/**
 * Solana Token Radar — zero-dependency Node.js server.
 *
 * Why a server at all? The CoinGecko API key must stay secret. The browser
 * only ever talks to THIS server; this server adds the key (from the
 * COINGECKO_API_KEY environment variable) and calls CoinGecko. The key is
 * never sent to the browser, never logged, and never in the repo.
 *
 * No key set? The server serves clearly-labelled demo data instead, so the
 * app runs end-to-end with `node server.js` and no setup at all.
 *
 * CoinGecko endpoints used (Pro API, https://pro-api.coingecko.com/api/v3):
 *   GET /coins/markets?category=solana-ecosystem&sparkline=true&...
 *   GET /search/trending
 *   GET /coins/{id}
 *   GET /coins/{id}/market_chart
 * Solana integration (read-only): JSON-RPC getBalance + getTokenAccountsByOwner
 * against a public Solana RPC. No transactions are ever built or signed.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { demoCoins, demoTrending, demoDetail, demoChart } = require('./lib/demo');

// Tiny .env loader (no dependency). Real environment variables win.
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/i);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* no .env file — demo mode */ }

const PORT = Number(process.env.PORT || 4173);
const CG_KEY = (process.env.COINGECKO_API_KEY || '').trim();
const CG_BASE = (process.env.COINGECKO_API_BASE || 'https://pro-api.coingecko.com/api/v3').replace(/\/$/, '');
const SOLANA_RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const DEMO = !CG_KEY;
const PUBLIC = path.join(__dirname, 'public');

/* ---------------- cache (respect rate limits, feel instant) ------------- */
const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  try {
    const value = await fn();
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch (err) {
    if (hit) return hit.value; // stale beats broken
    throw err;
  }
}

/* ---------------- CoinGecko ---------------------------------------------- */
async function coingecko(pathname, params = {}) {
  const url = new URL(CG_BASE + pathname);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, v);
  const res = await fetch(url, {
    headers: { accept: 'application/json', 'x-cg-pro-api-key': CG_KEY },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    // Never echo the request (it carries the key in a header) — status only.
    throw Object.assign(new Error(`CoinGecko responded ${res.status}`), { status: res.status === 429 ? 429 : 502 });
  }
  return res.json();
}

const strip = ({ _blurb, _tags, ...c }) => ({ ...c, blurb: _blurb || null, tags: _tags || [] });

async function radar() {
  if (DEMO) return { demo: true, updatedAt: new Date().toISOString(), coins: demoCoins().map(strip) };
  const coins = await cached('radar', 90_000, () =>
    coingecko('/coins/markets', {
      vs_currency: 'usd', category: 'solana-ecosystem', order: 'market_cap_desc',
      per_page: 60, page: 1, sparkline: true, price_change_percentage: '1h,24h,7d',
    }));
  return { demo: false, updatedAt: new Date().toISOString(), coins: coins.map(strip) };
}

async function trending() {
  if (DEMO) return { demo: true, coins: demoTrending() };
  const data = await cached('trending', 5 * 60_000, () => coingecko('/search/trending'));
  return { demo: false, coins: (data.coins || []).map((c) => c.item) };
}

async function tokenDetail(id) {
  if (DEMO) {
    const d = demoDetail(id);
    if (!d) throw Object.assign(new Error('Token not found'), { status: 404 });
    return { demo: true, token: d };
  }
  const token = await cached(`coin:${id}`, 5 * 60_000, () =>
    coingecko(`/coins/${encodeURIComponent(id)}`, {
      localization: false, tickers: false, market_data: true,
      community_data: false, developer_data: false, sparkline: false,
    }));
  return { demo: false, token };
}

async function tokenChart(id, days) {
  const d = [1, 7, 30].includes(days) ? days : 7;
  if (DEMO) {
    const c = demoChart(id, d);
    if (!c) throw Object.assign(new Error('Token not found'), { status: 404 });
    return { demo: true, days: d, ...c };
  }
  const chart = await cached(`chart:${id}:${d}`, 5 * 60_000, () =>
    coingecko(`/coins/${encodeURIComponent(id)}/market_chart`, { vs_currency: 'usd', days: d }));
  return { demo: false, days: d, ...chart };
}

/* ---------------- Solana (read-only) ------------------------------------- */
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
// A few mints beginners are most likely to hold, so the wallet view can say
// "USDC" instead of a 44-character address. Unknown mints stay honest.
const KNOWN_MINTS = {
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': { symbol: 'USDC', name: 'USD Coin (stable, ≈ $1)' },
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB': { symbol: 'USDT', name: 'Tether (stable, ≈ $1)' },
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263': { symbol: 'BONK', name: 'Bonk' },
  'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN': { symbol: 'JUP', name: 'Jupiter' },
  'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm': { symbol: 'WIF', name: 'dogwifhat' },
  '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R': { symbol: 'RAY', name: 'Raydium' },
  'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3': { symbol: 'PYTH', name: 'Pyth Network' },
  'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So': { symbol: 'mSOL', name: 'Marinade staked SOL' },
  'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn': { symbol: 'JitoSOL', name: 'Jito staked SOL' },
};

async function rpc(method, params) {
  let res;
  try {
    res = await fetch(SOLANA_RPC, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw Object.assign(new Error('Could not reach the Solana network from this server. Try again in a moment.'), { status: 502 });
  }
  const json = await res.json();
  if (json.error) throw Object.assign(new Error(json.error.message || 'Solana RPC error'), { status: 502 });
  return json.result;
}

async function wallet(address) {
  if (!BASE58.test(address)) throw Object.assign(new Error('That does not look like a Solana address.'), { status: 400 });
  return cached(`wallet:${address}`, 30_000, async () => {
    const [balance, classic, t2022] = await Promise.all([
      rpc('getBalance', [address]),
      rpc('getTokenAccountsByOwner', [address, { programId: TOKEN_PROGRAM }, { encoding: 'jsonParsed' }]),
      rpc('getTokenAccountsByOwner', [address, { programId: TOKEN_2022 }, { encoding: 'jsonParsed' }]).catch(() => ({ value: [] })),
    ]);
    const tokens = [...(classic.value || []), ...(t2022.value || [])]
      .map((a) => a.account.data.parsed.info)
      .filter((i) => Number(i.tokenAmount.uiAmount) > 0)
      .map((i) => ({
        mint: i.mint,
        amount: i.tokenAmount.uiAmount,
        decimals: i.tokenAmount.decimals,
        ...(KNOWN_MINTS[i.mint] || { symbol: null, name: null }),
      }))
      .sort((a, b) => (b.symbol ? 1 : 0) - (a.symbol ? 1 : 0) || b.amount - a.amount)
      .slice(0, 60);
    return { address, sol: balance.value / 1e9, tokens, readOnly: true };
  });
}

/* ---------------- HTTP --------------------------------------------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': type.startsWith('application/json') ? 'no-store' : 'public, max-age=300', 'x-content-type-options': 'nosniff' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = decodeURIComponent(url.pathname);
  try {
    if (p === '/api/status') return send(res, 200, { ok: true, demo: DEMO, dataSource: DEMO ? 'demo' : 'CoinGecko Pro API', solanaRpc: SOLANA_RPC });
    if (p === '/api/radar') return send(res, 200, await radar());
    if (p === '/api/trending') return send(res, 200, await trending());
    let m;
    if ((m = p.match(/^\/api\/token\/([\w-]+)\/chart$/))) return send(res, 200, await tokenChart(m[1], Number(url.searchParams.get('days') || 7)));
    if ((m = p.match(/^\/api\/token\/([\w-]+)$/))) return send(res, 200, await tokenDetail(m[1]));
    if ((m = p.match(/^\/api\/wallet\/([\w]+)$/))) return send(res, 200, await wallet(m[1]));
    if (p.startsWith('/api/')) return send(res, 404, { error: 'Unknown API route' });

    const file = p === '/' ? 'index.html' : p.slice(1);
    const full = path.normalize(path.join(PUBLIC, file));
    if (!full.startsWith(PUBLIC) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      return send(res, 200, fs.readFileSync(path.join(PUBLIC, 'index.html')), MIME['.html']); // SPA fallback
    }
    return send(res, 200, fs.readFileSync(full), MIME[path.extname(full)] || 'application/octet-stream');
  } catch (err) {
    return send(res, err.status || 500, { error: err.status ? err.message : 'Something went wrong on the server.' });
  }
});

server.listen(PORT, () => {
  console.log(`Solana Token Radar → http://localhost:${PORT}`);
  console.log(DEMO ? 'Mode: DEMO DATA (set COINGECKO_API_KEY in .env for live CoinGecko data)' : 'Mode: LIVE CoinGecko Pro API (key loaded from environment)');
});
