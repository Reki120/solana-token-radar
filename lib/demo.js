'use strict';
/**
 * Demo data for Solana Token Radar.
 *
 * Used ONLY when COINGECKO_API_KEY is not set, so anyone (including judges)
 * can run the app end-to-end with zero setup. Every API response built from
 * this file is flagged `demo: true` and the UI shows a clear "Demo data"
 * banner. Numbers below are plausible snapshots, not live prices.
 */

// Deterministic pseudo-random generator so demo charts look the same on
// every run (no flickering numbers between reloads).
function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function sparkline(seed, endPrice, driftPct, points = 42) {
  const rand = seeded(seed);
  const start = endPrice / (1 + driftPct / 100);
  const out = [];
  let v = start;
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    const target = start + (endPrice - start) * t;
    v = target * (1 + (rand() - 0.5) * 0.045) ;
    out.push(Number(v.toPrecision(8)));
  }
  out[points - 1] = endPrice;
  return out;
}

// id, symbol, name, price, 1h%, 24h%, 7d%, marketCap, volume24h, blurb, tags
const RAW = [
  ['solana','sol','Solana',214.38,0.42,3.84,11.2,116400000000,4820000000,'The main coin of the Solana network. Every app and token on Solana needs SOL to pay tiny network fees, a bit like fuel for a car.',['Layer 1','Smart contracts']],
  ['jupiter-exchange-solana','jup','Jupiter',0.8421,0.81,6.42,18.6,1180000000,164000000,'A price-comparison engine for swapping tokens on Solana. It checks many exchanges at once and picks the best deal for you.',['DEX aggregator','DeFi']],
  ['bonk','bonk','Bonk',0.00003184,1.24,9.17,24.3,2490000000,312000000,'A dog-themed meme coin that was given away free to the Solana community. Its price moves mostly on hype and community mood.',['Meme','Community']],
  ['dogwifcoin','wif','dogwifhat',2.184,-0.36,4.05,9.8,2180000000,286000000,'A meme coin featuring a dog wearing a pink hat. No product behind it — people buy it because the meme is popular.',['Meme']],
  ['raydium','ray','Raydium',5.412,0.55,5.28,14.1,1420000000,98000000,'One of the biggest token exchanges on Solana. New coins often start trading here first.',['DEX','DeFi']],
  ['pyth-network','pyth','Pyth Network',0.3184,0.18,2.14,6.4,1150000000,54000000,'A price-feed service. Apps use Pyth to know the real-world price of crypto, stocks and currencies, updated many times per second.',['Oracle','Data']],
  ['jito-governance-token','jto','Jito',3.126,-0.22,1.86,4.9,1010000000,47000000,'Helps Solana run faster and lets people earn rewards by locking up SOL (staking) while still keeping a tradable token.',['Staking','Infrastructure']],
  ['render-token','render','Render',7.842,0.64,4.72,12.8,4020000000,188000000,'A marketplace for spare GPU power. Artists and AI projects rent graphics cards from people around the world.',['AI','GPU']],
  ['helium','hnt','Helium',6.284,0.11,1.42,3.6,1080000000,21000000,'A people-powered wireless network. Households run small hotspots and earn HNT for providing coverage.',['DePIN','Wireless']],
  ['popcat','popcat','Popcat',0.9842,1.62,12.84,31.5,964000000,142000000,'A meme coin based on the famous clicking-cat internet meme. Fun, volatile, and driven by social media attention.',['Meme']],
  ['drift-protocol','drift','Drift Protocol',1.248,0.38,3.16,8.2,328000000,18000000,'A trading platform on Solana for perpetual futures — a way experienced traders bet on prices going up or down.',['DeFi','Derivatives']],
  ['kamino','kmno','Kamino',0.1428,0.26,2.68,7.1,186000000,9200000,'An automated savings-and-loans app. It manages deposits for you so you do not have to watch positions all day.',['DeFi','Lending']],
  ['orca','orca','Orca',3.684,-0.14,2.04,5.3,214000000,7600000,'A friendly, simple token exchange on Solana that focuses on being easy for everyday users.',['DEX','DeFi']],
  ['cat-in-a-dogs-world','mew','cat in a dogs world',0.008412,0.94,7.36,16.9,742000000,68000000,'A cat meme coin in a market full of dog coins — that contrast is the whole joke, and the whole pitch.',['Meme']],
  ['fartcoin','fartcoin','Fartcoin',1.184,2.08,15.42,38.7,1184000000,196000000,'A joke meme coin invented in an AI chat. A good example of how fast meme prices can rise — and fall.',['Meme','AI']],
  ['magic-eden','me','Magic Eden',4.286,0.31,2.92,6.8,524000000,34000000,'The best-known NFT marketplace that started on Solana, now also a wallet and token trading app.',['NFT','Marketplace']],
  ['tensor','tnsr','Tensor',0.4862,-0.28,1.18,2.4,168000000,5400000,'A fast NFT trading platform built for active traders, with charts and pro tools.',['NFT']],
  ['marinade','mnde','Marinade',0.1284,0.09,0.84,2.1,54000000,1200000,'Lets you stake SOL and get mSOL back, so your money keeps earning while you can still use it in other apps.',['Staking','DeFi']],
  ['io','io','io.net',2.842,0.72,5.64,13.4,386000000,42000000,'Pools idle GPUs from data centers and home miners into one big cloud for AI work.',['AI','GPU','DePIN']],
  ['grass','grass','Grass',2.184,0.44,3.48,9.6,528000000,38000000,'Pays you for sharing unused internet bandwidth, which AI companies use to collect public web data.',['DePIN','AI']],
  ['sonic-svm','sonic','Sonic SVM',0.3842,1.08,8.24,19.8,128000000,26000000,'A gaming-focused extension of Solana that aims for the speed games need.',['Gaming','Layer 2']],
  ['zerebro','zerebro','Zerebro',0.0842,1.86,13.62,29.4,84200000,31000000,'A token around an autonomous AI artist that posts music and art online by itself.',['AI','Meme']],
  ['official-trump','trump','Official Trump',14.84,-0.52,-2.84,-6.2,2968000000,412000000,'A celebrity meme coin launched on Solana. Prices react to news headlines more than to any product.',['Meme','Politics']],
  ['melania-meme','melania','Melania Meme',0.6842,-0.31,-1.64,-4.8,102000000,18000000,'Another headline-driven meme coin on Solana. High attention, high volatility.',['Meme','Politics']],
];

function demoCoins() {
  return RAW.map((r, i) => {
    const [id, symbol, name, price, h1, h24, d7, mcap, vol, blurb, tags] = r;
    return {
      id, symbol, name,
      image: null,
      current_price: price,
      market_cap: mcap,
      market_cap_rank: i + 1,
      total_volume: vol,
      price_change_percentage_1h_in_currency: h1,
      price_change_percentage_24h: h24,
      price_change_percentage_24h_in_currency: h24,
      price_change_percentage_7d_in_currency: d7,
      high_24h: Number((price * 1.038).toPrecision(8)),
      low_24h: Number((price * 0.961).toPrecision(8)),
      ath: Number((price * (1.6 + (i % 5) * 0.35)).toPrecision(8)),
      circulating_supply: Math.round(mcap / price),
      sparkline_in_7d: { price: sparkline(1000 + i * 137, price, d7) },
      _blurb: blurb,
      _tags: tags,
      last_updated: new Date().toISOString(),
    };
  });
}

function demoTrending() {
  const coins = demoCoins();
  const pick = ['fartcoin','popcat','bonk','zerebro','jupiter-exchange-solana','sonic-svm','cat-in-a-dogs-world'];
  return pick.map((id, i) => {
    const c = coins.find((x) => x.id === id);
    return { id: c.id, symbol: c.symbol, name: c.name, thumb: null, market_cap_rank: c.market_cap_rank, score: i, price_btc: null, data: { price: c.current_price, price_change_percentage_24h: { usd: c.price_change_percentage_24h } } };
  });
}

function demoDetail(id) {
  const c = demoCoins().find((x) => x.id === id);
  if (!c) return null;
  return {
    id: c.id, symbol: c.symbol, name: c.name,
    description: { en: c._blurb },
    categories: ['Solana Ecosystem', ...c._tags],
    links: { homepage: [], twitter_screen_name: null },
    image: { large: null },
    market_cap_rank: c.market_cap_rank,
    market_data: {
      current_price: { usd: c.current_price },
      market_cap: { usd: c.market_cap },
      total_volume: { usd: c.total_volume },
      high_24h: { usd: c.high_24h },
      low_24h: { usd: c.low_24h },
      ath: { usd: c.ath },
      circulating_supply: c.circulating_supply,
      price_change_percentage_24h: c.price_change_percentage_24h,
      price_change_percentage_7d: c.price_change_percentage_7d_in_currency,
      price_change_percentage_30d: Number((c.price_change_percentage_7d_in_currency * 1.8).toFixed(2)),
    },
  };
}

function demoChart(id, days = 7) {
  const c = demoCoins().find((x) => x.id === id);
  if (!c) return null;
  const points = days <= 1 ? 48 : days <= 7 ? 84 : 90;
  const drift = days <= 1 ? c.price_change_percentage_24h : days <= 7 ? c.price_change_percentage_7d_in_currency : c.price_change_percentage_7d_in_currency * 1.8;
  const prices = sparkline(5000 + id.length * 311 + days, c.current_price, drift, points);
  const now = Date.now();
  const step = (days * 24 * 3600 * 1000) / (points - 1);
  return {
    prices: prices.map((p, i) => [Math.round(now - days * 24 * 3600 * 1000 + i * step), p]),
    market_caps: prices.map((p, i) => [Math.round(now - days * 24 * 3600 * 1000 + i * step), p * c.circulating_supply]),
    total_volumes: prices.map((p, i) => [Math.round(now - days * 24 * 3600 * 1000 + i * step), c.total_volume * (0.7 + ((i * 37) % 10) / 16)]),
  };
}

module.exports = { demoCoins, demoTrending, demoDetail, demoChart };
