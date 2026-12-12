# Solana Token Radar ◎

**Which Solana tokens are moving — and what does it actually mean?**

Most crypto dashboards are built for traders who already speak the language.
Solana Token Radar is built for the person opening one for the first time.
It takes live CoinGecko market data for the Solana ecosystem and translates
every number into plain English: what moved, why that size of move matters,
how big the token really is, and an honest risk label — *Calmer, Bumpy,
Wild,* or *Rollercoaster* — instead of hype.

Built for the **Long Tail hackathon** (CoinGecko × Superteam), Consumer Apps
track. The track asks: *could someone new to crypto use it without help?*
That question is the whole design.

## What it does

- **Radar** — Solana ecosystem tokens with price, 1h/24h/7d change, market
  cap, 24h volume and a 7-day sparkline. A live dial plots the loudest
  movers; a mood indicator says whether Solana is having a green or red day.
- **“What this means” on every card** — a generated plain-English sentence,
  e.g. *“FARTCOIN jumped 15.4% in one day. Exciting — but jumps like this
  often cool off fast, so chasing it now is the riskiest move.”*
- **Honest risk meter** — combines token size, recent volatility and
  meme-coin detection into one simple label with a one-line explanation.
- **Trending searches** — what people are looking up on CoinGecko right now,
  with the caveat that attention is not quality.
- **Token detail** — description, categories, 24h/7d/30d chart, market cap,
  volume, daily range and all-time high, each with a “why this matters” note,
  plus a beginner verdict.
- **Learn in 2 minutes** — eight short lessons (market cap vs price, volume,
  meme coins, secret phrases…) with concrete Solana examples.
- **My wallet (read-only)** — connect Phantom/Solflare or paste any public
  address to see SOL and SPL token balances from Solana mainnet, with
  unverified-token scam warnings. It never requests a signature.
- Search, filters (rising / falling / calmer / wild) and sorting throughout.

## Run it

Zero dependencies. Node.js 18+ is the only requirement.

```bash
node server.js          # or: npm start
# open http://localhost:4173
```

That already works: with no API key configured, the server runs in
**demo-data mode** (see below).

For live CoinGecko data:

```bash
cp .env.example .env
# edit .env and set COINGECKO_API_KEY=your_key_here
node server.js
```

Optional environment variables: `PORT` (default `4173`),
`COINGECKO_API_BASE` (default `https://pro-api.coingecko.com/api/v3`),
`SOLANA_RPC_URL` (default `https://api.mainnet-beta.solana.com`).

### Live demo & cold start

The public demo runs on Render's free tier. Free instances sleep after
~15 minutes without traffic, so the **first visit after a quiet spell can
take ~30–60 seconds** while the server wakes up — that is the host waking,
not the app being down. Refresh once after a minute if the page looks stuck;
every visit after that is instant. (Deploying it yourself: `render.yaml`
is a ready-made Render Blueprint — set `COINGECKO_API_KEY` as a secret env
var in Render's dashboard; it is never committed.)

## How CoinGecko API is used

CoinGecko data is the product, not a decoration: the radar, dial, mood
indicator, trending row, sparklines, detail charts, risk meter and every
“What this means” sentence are computed from it.

All calls are made **server-side** by `server.js` against the Pro API base
`https://pro-api.coingecko.com/api/v3`, authenticated with the
`x-cg-pro-api-key` header read from the `COINGECKO_API_KEY` environment
variable. The browser only calls this app’s own `/api/*` routes, so the key
never reaches the front end, the repo, or the logs.

| CoinGecko endpoint | Used for | Cache |
| --- | --- | --- |
| `GET /coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=60&sparkline=true&price_change_percentage=1h,24h,7d` | The whole radar: prices, changes, market cap, volume, 7d sparklines | 90 s |
| `GET /search/trending` | “What people are searching for right now” | 5 min |
| `GET /coins/{id}` | Token detail: description, categories, ATH, supply, ranges | 5 min |
| `GET /coins/{id}/market_chart?vs_currency=usd&days=1\|7\|30` | Detail price chart | 5 min |

Responses are cached in memory (with stale-on-error fallback) to respect
rate limits and keep the UI instant; the front end refreshes live data every
two minutes. CoinGecko is attributed in the hero, under the radar grid, on
every token detail view, and in the footer, per the CoinGecko attribution
guide. Market data provided by [CoinGecko](https://www.coingecko.com).

### Demo-data mode

If `COINGECKO_API_KEY` is unset, `lib/demo.js` serves a realistic,
deterministic snapshot of 24 Solana tokens in exactly the CoinGecko response
shapes. Every API response is flagged `demo: true`, the UI shows a prominent
“Demo data” banner and pill, and nothing pretends to be live. This means
judges and contributors can run the complete app with zero setup, and the
same code path serves real data the moment a key is present.

## Solana integration

Real, and deliberately read-only:

- **Wallet connect** via the injected Phantom / Solflare provider
  (`window.phantom.solana`, `window.solflare`, `window.solana`). The app asks
  only for the public address — it never requests a signature and never
  builds a transaction.
- **Paste-any-address** mode, so the feature works with no extension at all.
- Balances are read from Solana mainnet JSON-RPC
  (`https://api.mainnet-beta.solana.com`, configurable): `getBalance` for SOL
  and `getTokenAccountsByOwner` for both the classic SPL Token program and
  Token-2022. Well-known mints (USDC, USDT, BONK, JUP, WIF, RAY, PYTH, mSOL,
  JitoSOL) are named; everything else is labelled **unverified** with a
  scam-token warning, because anyone can mint a Solana token in minutes.
- The SOL balance is valued using the live CoinGecko SOL price, tying the
  on-chain and market halves together.

## Architecture

```
browser ── /api/radar, /api/trending, /api/token/:id, /api/wallet/:address ──▶ server.js
                                                                                  ├─▶ CoinGecko Pro API (key in env header)
                                                                                  └─▶ Solana mainnet RPC (read-only)
```

- `server.js` — zero-dependency Node HTTP server: static files, CoinGecko
  proxy with caching, Solana RPC proxy, `.env` loader.
- `lib/demo.js` — labelled demo dataset in CoinGecko response shapes.
- `public/` — vanilla JS single-page app (`index.html`, `styles.css`,
  `app.js`). No framework, no build step, no tracking.

## Safety & honesty

- The API key exists only in a server environment variable. `.env` is
  git-ignored; `.env.example` contains a placeholder only.
- No signatures, no transactions, no custody, no secret phrases — ever.
- No buy/sell calls. Risk labels and verdicts are educational heuristics,
  and the app says so on every screen. **Not financial advice.**
