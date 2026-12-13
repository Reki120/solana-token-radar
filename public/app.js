'use strict';
/* Solana Token Radar — front end.
   Talks only to our own server (/api/*). No API keys here, ever.
   Wallet features are strictly read-only: we may ask a wallet extension
   "what is your public address?", and we never request a signature. */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let COINS = [];
let DEMO = false;
let filter = 'all';

/* ---------- plain-English helpers ---------- */
const money = (v) => {
  if (v == null || !isFinite(v)) return '—';
  if (v >= 1000) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (v >= 1) return '$' + v.toFixed(2);
  if (v >= 0.01) return '$' + v.toFixed(4);
  return '$' + Number(v.toPrecision(3)).toString();
};
const big = (v) => {
  if (v == null || !isFinite(v)) return '—';
  const units = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [n, u] of units) if (Math.abs(v) >= n) return '$' + (v / n).toFixed(v / n >= 100 ? 0 : 1) + u;
  return money(v);
};
const pct = (v) => (v == null || !isFinite(v) ? '—' : (v > 0 ? '▲ +' : v < 0 ? '▼ ' : '') + v.toFixed(2) + '%');
const cls = (v) => (v > 0.05 ? 'up' : v < -0.05 ? 'down' : 'flat');

/** Honest, simple risk label from size + how violently the price moves. */
function risk(c) {
  const move = Math.max(Math.abs(c.price_change_percentage_24h || 0), Math.abs(c.price_change_percentage_7d_in_currency || 0) / 2.2);
  const mcap = c.market_cap || 0;
  let score = move * 4 + (mcap < 1e8 ? 34 : mcap < 5e8 ? 22 : mcap < 2e9 ? 12 : mcap < 1e10 ? 5 : 0);
  if ((c.tags || []).includes('Meme') || /meme|dog|cat|bonk|fart|trump|melania/i.test(c.name)) score += 16;
  score = Math.max(4, Math.min(98, Math.round(score)));
  if (score < 26) return { score, label: 'Calmer', color: '#14f195', note: 'big and steadier — still crypto, still risky' };
  if (score < 48) return { score, label: 'Bumpy', color: '#19c3e6', note: 'normal crypto ups and downs' };
  if (score < 72) return { score, label: 'Wild', color: '#ffc24b', note: 'can swing hard in a single day' };
  return { score, label: 'Rollercoaster', color: '#ff5c7a', note: 'hype-driven; only money you can lose' };
}

/** The sentence a beginner actually needs. */
function whatItMeans(c) {
  const d = c.price_change_percentage_24h || 0, w = c.price_change_percentage_7d_in_currency || 0;
  const name = c.symbol.toUpperCase();
  const size = (c.market_cap || 0) > 5e9 ? 'one of the giants of Solana' : (c.market_cap || 0) > 7e8 ? 'a well-established Solana token' : (c.market_cap || 0) > 1.5e8 ? 'a mid-sized token' : 'a small token, so a few big traders can move its price';
  let move;
  if (d >= 10) move = `${name} jumped ${d.toFixed(1)}% in one day. Exciting — but jumps like this often cool off fast, so chasing it now is the riskiest move.`;
  else if (d >= 3) move = `${name} is up a healthy ${d.toFixed(1)}% today${w > 8 ? ` and ${w.toFixed(0)}% this week, so the trend has been friendly` : ''}.`;
  else if (d > -3) move = `${name} is having a quiet day (${d >= 0 ? '+' : ''}${d.toFixed(1)}%). Quiet is normal — most days in crypto look like this.`;
  else if (d > -10) move = `${name} slipped ${Math.abs(d).toFixed(1)}% today. Dips are routine here; they are not automatically a bargain or a disaster.`;
  else move = `${name} fell hard today (${d.toFixed(1)}%). That usually means hype faded or a big holder sold. Beginners should watch, not catch falling knives.`;
  return `${move} It is ${size}.`;
}

const HUES = [[20,241,149],[153,69,255],[25,195,230],[255,194,75],[255,92,160],[110,231,183],[167,139,250]];
function avatar(c, size = 46) {
  if (c.image) return `<span class="avatar" style="width:${size}px;height:${size}px"><img src="${esc(c.image)}" alt="" loading="lazy"></span>`;
  const [r, g, b] = HUES[[...c.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % HUES.length];
  return `<span class="avatar" style="width:${size}px;height:${size}px;background:linear-gradient(140deg,rgb(${r},${g},${b}),rgba(${r},${g},${b},.45))">${esc(c.symbol.slice(0, 4).toUpperCase())}</span>`;
}

function sparkSvg(prices, positive) {
  if (!prices || prices.length < 2) return '';
  const w = 320, h = 56, min = Math.min(...prices), max = Math.max(...prices), span = max - min || 1;
  const pts = prices.map((p, i) => [(i / (prices.length - 1)) * w, h - 5 - ((p - min) / span) * (h - 12)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const color = positive ? '#14f195' : '#ff5c7a';
  const gid = 'g' + Math.random().toString(36).slice(2, 8);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${color}" stop-opacity=".32"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="${line} L${w} ${h} L0 ${h} Z" fill="url(#${gid})"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="3" fill="${color}"/></svg>`;
}

/* ---------- radar ---------- */
function card(c) {
  const r = risk(c), d = c.price_change_percentage_24h;
  return `<button class="card" data-id="${esc(c.id)}">
    <div class="card-top">${avatar(c)}
      <div><h3>${esc(c.name)}</h3><span class="ticker">${esc(c.symbol)} · #${c.market_cap_rank ?? '—'}</span></div>
      <div class="price"><b>${money(c.current_price)}</b><span class="change ${cls(d)}">${pct(d)} <small style="color:var(--faint)">24h</small></span></div>
    </div>
    ${sparkSvg(c.sparkline_in_7d?.price, (c.price_change_percentage_7d_in_currency || 0) >= 0)}
    <div class="means"><b>What this means</b>${esc(whatItMeans(c))}</div>
    <div class="facts">
      <div><span>Size (mkt cap)</span><b>${big(c.market_cap)}</b></div>
      <div><span>Traded in 24h</span><b>${big(c.total_volume)}</b></div>
      <div><span>This week</span><b class="${cls(c.price_change_percentage_7d_in_currency)}">${pct(c.price_change_percentage_7d_in_currency)}</b></div>
    </div>
    <div class="risk"><span class="risk-label" style="color:${r.color}">${r.label}</span>
      <span class="meter"><i style="width:${r.score}%;background:linear-gradient(90deg,#14f195,${r.color})"></i></span>
      <small>${r.note}</small></div>
  </button>`;
}

function render() {
  const q = $('#search').value.trim().toLowerCase();
  const sort = $('#sort').value;
  let list = COINS.filter((c) => !q || c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q) || c.id.includes(q));
  if (filter === 'rising') list = list.filter((c) => (c.price_change_percentage_24h || 0) > 0.5);
  if (filter === 'falling') list = list.filter((c) => (c.price_change_percentage_24h || 0) < -0.5);
  if (filter === 'calmer') list = list.filter((c) => risk(c).score < 48);
  if (filter === 'wild') list = list.filter((c) => risk(c).score >= 62);
  const by = {
    mcap: (a, b) => (b.market_cap || 0) - (a.market_cap || 0),
    gainers: (a, b) => (b.price_change_percentage_24h || 0) - (a.price_change_percentage_24h || 0),
    losers: (a, b) => (a.price_change_percentage_24h || 0) - (b.price_change_percentage_24h || 0),
    volume: (a, b) => (b.total_volume || 0) - (a.total_volume || 0),
    week: (a, b) => (b.price_change_percentage_7d_in_currency || 0) - (a.price_change_percentage_7d_in_currency || 0),
  };
  list = [...list].sort(by[sort]);
  $('#grid').innerHTML = list.map(card).join('');
  $('#empty').hidden = list.length > 0;
  $$('#grid .card').forEach((el) => el.addEventListener('click', () => openToken(el.dataset.id)));
}

function hero() {
  const sol = COINS.find((c) => c.id === 'solana') || COINS[0];
  const up = COINS.filter((c) => (c.price_change_percentage_24h || 0) > 0).length;
  const mood = up / COINS.length;
  const moodText = mood > 0.68 ? 'Mostly green' : mood > 0.45 ? 'Mixed day' : 'Mostly red';
  const top = [...COINS].sort((a, b) => (b.price_change_percentage_24h || 0) - (a.price_change_percentage_24h || 0))[0];
  $('#heroStats').innerHTML = `
    <div class="stat"><span>SOL right now</span><b>${money(sol.current_price)} <small class="${cls(sol.price_change_percentage_24h)}" style="font-size:13px">${pct(sol.price_change_percentage_24h)}</small></b></div>
    <div class="stat"><span>Solana mood</span><b class="${mood > 0.45 ? 'up' : 'down'}">${moodText}</b></div>
    <div class="stat"><span>Tokens rising</span><b>${up} of ${COINS.length}</b></div>
    <div class="stat"><span>Fastest mover</span><b>${esc(top.symbol.toUpperCase())} <small class="up" style="font-size:13px">${pct(top.price_change_percentage_24h)}</small></b></div>`;
  // Plot the loudest movers on the dial: angle = rank, distance = move size.
  const movers = [...COINS].sort((a, b) => Math.abs(b.price_change_percentage_24h || 0) - Math.abs(a.price_change_percentage_24h || 0)).slice(0, 8);
  $('#dialBlips').innerHTML = movers.map((c, i) => {
    const angle = (i / movers.length) * Math.PI * 2 + 0.5;
    const dist = 16 + Math.min(30, Math.abs(c.price_change_percentage_24h || 0) * 1.9);
    return `<span class="dial-blip ${(c.price_change_percentage_24h || 0) < 0 ? 'down' : ''}"
      style="left:${50 + Math.cos(angle) * dist}%;top:${50 + Math.sin(angle) * dist}%"><i></i><span>${esc(c.symbol.toUpperCase())}</span></span>`;
  }).join('');
}

async function loadRadar() {
  const data = await (await fetch('/api/radar')).json();
  if (data.error) throw new Error(data.error);
  COINS = data.coins; DEMO = data.demo;
  $('#demoBanner').hidden = !DEMO;
  $('#modePill').classList.toggle('live', !DEMO);
  $('#modeText').textContent = DEMO ? 'Demo data' : 'Live · CoinGecko';
  $('#updated').textContent = `${DEMO ? 'Sample snapshot' : 'Updated'} ${new Date(data.updatedAt).toLocaleTimeString()} · ${COINS.length} Solana ecosystem tokens · data by CoinGecko · tap any card for the full story`;
  hero(); render();
}

async function loadTrending() {
  try {
    const data = await (await fetch('/api/trending')).json();
    $('#trendRow').innerHTML = (data.coins || []).slice(0, 10).map((c, i) => {
      const change = c.data?.price_change_percentage_24h?.usd;
      const known = COINS.find((x) => x.id === c.id);
      return `<button class="trend" data-id="${esc(c.id)}"><span class="rank">#${i + 1}</span>
        ${avatar({ ...c, image: c.thumb || c.small || known?.image }, 38)}
        <span><b>${esc(c.name)}</b><small>${esc((c.symbol || '').toUpperCase())}${change != null ? ` · <span class="${cls(change)}">${pct(change)}</span>` : ''}</small></span></button>`;
    }).join('') || '<p class="hint">Trending is unavailable right now.</p>';
    $$('#trendRow .trend').forEach((el) => el.addEventListener('click', () => openToken(el.dataset.id)));
  } catch { $('#trendRow').innerHTML = '<p class="hint">Trending is unavailable right now.</p>'; }
}

/* ---------- token detail ---------- */
let chartDays = 7, currentId = null;
async function openToken(id) {
  currentId = id; chartDays = 7;
  $('#overlay').hidden = false; document.body.style.overflow = 'hidden';
  $('#sheetBody').innerHTML = '<p class="hint">Tuning the radar…</p>';
  try {
    const [{ token: t }, chart] = await Promise.all([
      fetch(`/api/token/${encodeURIComponent(id)}`).then((r) => r.json()),
      fetch(`/api/token/${encodeURIComponent(id)}/chart?days=7`).then((r) => r.json()),
    ]);
    if (!t) throw new Error('Token not found');
    const c = COINS.find((x) => x.id === id) || {
      id, name: t.name, symbol: t.symbol, market_cap: t.market_data?.market_cap?.usd,
      price_change_percentage_24h: t.market_data?.price_change_percentage_24h,
      price_change_percentage_7d_in_currency: t.market_data?.price_change_percentage_7d, tags: [],
    };
    const m = t.market_data || {}, r = risk(c);
    const blurb = (t.description?.en || c.blurb || '').replace(/<[^>]+>/g, '').split('. ').slice(0, 3).join('. ').trim();
    $('#sheetBody').innerHTML = `
      <div class="card-top">${avatar({ ...c, image: t.image?.large || c.image }, 58)}
        <div><h2 id="sheetTitle">${esc(t.name)}</h2><span class="ticker">${esc(t.symbol)} · Solana ecosystem · rank #${t.market_cap_rank ?? '—'}</span></div>
        <div class="price"><b style="font-size:24px">${money(m.current_price?.usd)}</b>
        <span class="change ${cls(m.price_change_percentage_24h)}">${pct(m.price_change_percentage_24h)} today</span></div>
      </div>
      <div class="tags">${(t.categories || []).filter(Boolean).slice(0, 5).map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</div>
      <p class="blurb">${esc(blurb || 'No plain-English description is available for this token yet — which is itself a reason for beginners to be careful.')}</p>
      <div class="means"><b>What this means today</b>${esc(whatItMeans(c))}</div>
      <div class="range-tabs">${[1, 7, 30].map((d) => `<button class="chip ${d === 7 ? 'active' : ''}" data-days="${d}">${d === 1 ? '24 hours' : d + ' days'}</button>`).join('')}</div>
      <canvas id="chart" width="1400" height="460"></canvas>
      <div class="detail-grid">
        <div class="stat"><span>Size (market cap)</span><b>${big(m.market_cap?.usd)}</b><p>Price × all coins. Bigger usually means steadier.</p></div>
        <div class="stat"><span>Traded in 24h</span><b>${big(m.total_volume?.usd)}</b><p>How much changed hands. Low volume = hard to sell.</p></div>
        <div class="stat"><span>Today’s range</span><b>${money(m.low_24h?.usd)} – ${money(m.high_24h?.usd)}</b><p>The lowest and highest price in 24 hours.</p></div>
        <div class="stat"><span>All-time high</span><b>${money(m.ath?.usd)}</b><p>The most it ever cost. Far below it is not automatically “cheap”.</p></div>
        <div class="stat"><span>This week</span><b class="${cls(m.price_change_percentage_7d)}">${pct(m.price_change_percentage_7d)}</b><p>Seven days tells a calmer story than one.</p></div>
        <div class="stat"><span>This month</span><b class="${cls(m.price_change_percentage_30d)}">${pct(m.price_change_percentage_30d)}</b><p>Thirty days shows the real direction.</p></div>
      </div>
      <div class="verdict"><b>Beginner verdict — ${r.label}.</b> ${esc(
        r.score < 26 ? 'Among the steadier names on Solana, but “steady for crypto” still means double-digit swings happen. Small amounts, long horizons, no borrowed money.'
        : r.score < 48 ? 'A real project with normal crypto bumpiness. Understand what it does before owning any, and expect red weeks.'
        : r.score < 72 ? 'This one moves hard and fast. If a 30% drop overnight would ruin your week, it is not for you yet.'
        : 'Hype is driving this price. People do make money here, and many more quietly lose it. Treat it like a lottery ticket, never like savings.')}</div>
      <p class="attribution">Market data by <a href="https://www.coingecko.com/en/coins/${esc(id)}" target="_blank" rel="noopener">CoinGecko</a>${DEMO ? ' · demo snapshot shown' : ''} · Education, not financial advice.</p>`;
    drawChart(chart.prices || []);
    $$('.range-tabs .chip').forEach((b) => b.addEventListener('click', async () => {
      $$('.range-tabs .chip').forEach((x) => x.classList.remove('active')); b.classList.add('active');
      const data = await (await fetch(`/api/token/${encodeURIComponent(currentId)}/chart?days=${b.dataset.days}`)).json();
      drawChart(data.prices || []);
    }));
  } catch (e) {
    $('#sheetBody').innerHTML = `<div class="notice error">Could not load this token (${esc(e.message)}). Close this and try another card.</div>`;
  }
}

function drawChart(prices) {
  const cv = $('#chart'); if (!cv || prices.length < 2) return;
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, pad = 26;
  const vals = prices.map((p) => p[1]), min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const up = vals.at(-1) >= vals[0], color = up ? '#14f195' : '#ff5c7a';
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(147,161,187,.13)'; ctx.lineWidth = 1;
  ctx.fillStyle = '#64738f'; ctx.font = '22px Inter, system-ui';
  for (let i = 0; i <= 4; i++) {
    const y = pad + ((H - pad * 2) / 4) * i;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    ctx.fillText(money(max - (span / 4) * i), 6, y - 8);
  }
  const X = (i) => (i / (prices.length - 1)) * W;
  const Y = (v) => pad + (1 - (v - min) / span) * (H - pad * 2);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, up ? 'rgba(20,241,149,.30)' : 'rgba(255,92,122,.30)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.beginPath(); prices.forEach((p, i) => (i ? ctx.lineTo(X(i), Y(p[1])) : ctx.moveTo(X(i), Y(p[1]))));
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
  ctx.beginPath(); prices.forEach((p, i) => (i ? ctx.lineTo(X(i), Y(p[1])) : ctx.moveTo(X(i), Y(p[1]))));
  ctx.strokeStyle = color; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(X(prices.length - 1) - 4, Y(vals.at(-1)), 7, 0, 7); ctx.fillStyle = color; ctx.fill();
  const d0 = new Date(prices[0][0]), d1 = new Date(prices.at(-1)[0]);
  ctx.fillStyle = '#64738f';
  ctx.fillText(d0.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), 6, H - 4);
  const label = d1.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  ctx.fillText(label, W - ctx.measureText(label).width - 6, H - 4);
}

function closeSheet() { $('#overlay').hidden = true; document.body.style.overflow = ''; }
$('#sheetClose').addEventListener('click', closeSheet);
$('#overlay').addEventListener('click', (e) => { if (e.target.id === 'overlay') closeSheet(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

/* ---------- learn ---------- */
const LESSONS = [
  ['◎', 'What is Solana, really?', 'Solana is a very fast, very cheap public computer. Thousands of apps — exchanges, games, payment tools — run on it, and SOL is the coin you spend in tiny amounts to use them. Tokens are assets created by those apps.', 'Think of Solana as the shopping mall, SOL as the parking fee, and tokens as the shops inside.'],
  ['◍', 'Price is the least important number', 'A $0.00003 coin is not “cheaper” than a $200 coin. What matters is market cap: price multiplied by how many coins exist. A trillion coins at a tiny price can already be enormous.', 'BONK looks almost free per coin, yet the whole thing is worth billions. It cannot “just reach $1”.'],
  ['≋', 'Market cap = size of the boat', 'Big boats rock gently; tiny boats flip in small waves. Tokens under about $150M can be pushed around by a handful of traders, which is why our risk meter watches size as much as movement.', 'SOL at $100B+ moving 4% is news. A $40M meme moving 40% is Tuesday.'],
  ['⇄', 'Volume tells you if you can leave', 'Volume is how much was traded in 24 hours. High volume means buyers are around when you want to sell. Low volume can trap you: the price on screen is not a price anyone will pay.', 'Before buying anything, ask: “Who buys this from me later, and how many of them are there?”'],
  ['▲', 'Green candles are not a promise', 'Prices rise because the last buyer paid more — nothing deeper. After a huge jump, early buyers often sell to excited newcomers. That hand-off is where beginners lose the most money.', 'If a token is up 30% today, the good entry was yesterday. Watching is a valid move.'],
  ['☺', 'Meme coins, honestly', 'Meme coins have no product; the joke and the community are the asset. A few become cultural fixtures, most fade to near zero. They are entertainment with a price chart.', 'Budget meme coins like concert tickets: money spent for fun, not money invested.'],
  ['⬢', 'Wallets and the secret phrase', 'A wallet app holds your keys. The 12–24 word secret phrase IS the money — anyone who sees it owns everything, forever, with no refunds. Real apps never ask for it on a website.', 'This radar only reads public addresses. If any site asks for your phrase, close the tab.'],
  ['✦', 'A calm beginner plan', 'Learn first, start tiny, prefer the big established names, spread across a few, and check prices weekly instead of hourly. Boredom is a feature: excitement is usually someone selling you something.', 'Your first goal is not profit. It is still being here, wiser, in six months.'],
];
$('#learnGrid').innerHTML = LESSONS.map(([i, t, p, e]) =>
  `<article class="learn"><div class="icon">${i}</div><h3>${t}</h3><p>${p}</p><div class="example">${e}</div></article>`).join('');

/* ---------- wallet (read-only) ---------- */
async function showWallet(address) {
  const box = $('#walletResult');
  box.innerHTML = '<div class="notice info">Asking Solana mainnet what this wallet holds…</div>';
  try {
    const w = await (await fetch(`/api/wallet/${encodeURIComponent(address.trim())}`)).json();
    if (w.error) throw new Error(w.error);
    const solPrice = COINS.find((c) => c.id === 'solana')?.current_price;
    const usd = solPrice ? w.sol * solPrice : null;
    const known = w.tokens.filter((t) => t.symbol), unknown = w.tokens.length - known.length;
    box.innerHTML = `<div class="wallet-card">
      <span class="pill">Read-only</span>
      <p class="addr" style="margin-top:12px">${esc(w.address)}</p>
      <div class="balance">
        <div class="big">${w.sol.toLocaleString('en-US', { maximumFractionDigits: 4 })} <small>SOL</small></div>
        <p>${usd != null ? `About <strong style="color:var(--text)">${big(usd)}</strong> at the current CoinGecko price. ` : ''}
        ${w.sol === 0 ? 'This wallet holds no SOL yet — every Solana wallet starts empty until someone sends it funds.' :
          w.sol < 0.05 ? 'A small amount, but plenty for hundreds of Solana transactions — fees here cost fractions of a cent.' :
          'SOL pays the tiny network fees for everything this wallet does.'}</p>
      </div>
      ${w.tokens.length ? `<div class="token-list">${w.tokens.map((t) => `
        <div class="token-row">${avatar({ id: t.mint, symbol: t.symbol || '?', image: null }, 38)}
          <div><b>${esc(t.name || 'Unknown token')}</b> ${t.symbol ? `<span class="pill">${esc(t.symbol)}</span>` : '<span class="pill unknown">unverified</span>'}
          <small>${esc(t.mint)}</small></div>
          <span class="amt">${Number(t.amount).toLocaleString('en-US', { maximumFractionDigits: 4 })}</span>
        </div>`).join('')}</div>
        ${unknown ? `<p class="hint" style="margin-top:16px">${unknown} token${unknown > 1 ? 's are' : ' is'} marked <strong>unverified</strong>. Anyone can create a Solana token in minutes, and scam tokens are often airdropped to strangers. Unknown tokens are usually best ignored — never visit a website printed in a token’s name.</p>` : ''}`
      : '<p class="hint" style="margin-top:16px">No SPL tokens in this wallet — just SOL. Clean and simple.</p>'}
    </div>`;
  } catch (e) {
    box.innerHTML = `<div class="notice error">${esc(e.message)} Check the address and try again — Solana addresses are 32–44 characters and never contain 0, O, I or l.</div>`;
  }
}

$('#walletForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#walletInput').value.trim(); if (v) showWallet(v); });
$('#demoAddr').addEventListener('click', () => {
  const a = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
  $('#walletInput').value = a; showWallet(a);
});
$('#connectBtn').addEventListener('click', async () => {
  const provider = window.phantom?.solana || window.solflare || window.solana;
  if (!provider) {
    $('#walletResult').innerHTML = `<div class="notice info"><strong style="color:var(--text)">No Solana wallet extension found in this browser.</strong><br>
      That is fine — paste any public address above instead. If you want a wallet of your own, Phantom and Solflare are the two most common; install only from their official sites, and write the secret phrase on paper, never in a screenshot.</div>`;
    return;
  }
  try {
    // Ask only for the public address. No signature, no transaction, ever.
    const res = await provider.connect();
    const address = (res?.publicKey || provider.publicKey)?.toString();
    if (!address) throw new Error('Wallet did not return an address.');
    $('#walletInput').value = address;
    $('#connectBtn').textContent = 'Connected ✓';
    showWallet(address);
  } catch {
    $('#walletResult').innerHTML = '<div class="notice info">Connection was cancelled in the wallet. Nothing was shared — you can paste a public address instead.</div>';
  }
});

/* ---------- navigation & boot ---------- */
$$('.nav-btn').forEach((b) => b.addEventListener('click', () => {
  $$('.nav-btn').forEach((x) => x.classList.toggle('active', x === b));
  ['radar', 'learn', 'wallet'].forEach((v) => { $('#view-' + v).hidden = v !== b.dataset.view; });
  scrollTo({ top: 0, behavior: 'smooth' });
}));
$('#search').addEventListener('input', render);
$('#sort').addEventListener('change', render);
$$('#filterChips .chip').forEach((b) => b.addEventListener('click', () => {
  filter = b.dataset.filter;
  $$('#filterChips .chip').forEach((x) => x.classList.toggle('active', x === b));
  render();
}));

loadRadar()
  .then(loadTrending)
  .then(() => {
    // Deep links: #learn, #wallet, #token/bonk — handy for sharing and demos.
    const h = location.hash.slice(1);
    if (h.startsWith('token/')) openToken(h.slice(6));
    else if (['learn', 'wallet'].includes(h)) $(`.nav-btn[data-view="${h}"]`).click();
  })
  .catch((e) => { $('#grid').innerHTML = `<div class="notice error">The radar could not reach its server (${esc(e.message)}). Is <code>node server.js</code> still running?</div>`; });
setInterval(() => { if (!document.hidden && !DEMO) loadRadar().catch(() => {}); }, 120000);
