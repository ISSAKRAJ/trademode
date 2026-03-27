// TradeMode - Background Service Worker
// All network fetches happen here (bypasses CORS)

// ─── PRICE ALERTS (every 60s) ──────────────────────────
chrome.alarms.create('checkPrices', { periodInMinutes: 1 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'checkPrices') return;
  const { alerts = [] } = await chrome.storage.local.get({ alerts: [] });
  if (!alerts.length) return;
  let changed = false;
  for (const a of alerts) {
    if (a.triggered) continue;
    try {
      const price = await fetchPrice(a.symbol, a.type, a.coinId);
      if (!price) continue;
      a.prevPrice    = a.currentPrice;
      a.currentPrice = price;
      changed        = true;
      const hit = a.condition === 'above' ? price >= a.targetPrice : price <= a.targetPrice;
      if (hit) {
        a.triggered = true;
        chrome.notifications.create('alert-' + Date.now(), {
          type: 'basic',
          iconUrl: 'icons/icon48.png',
          title: 'TradeMode: ' + a.symbol.toUpperCase(),
          message: 'Price ' + (a.condition === 'above' ? 'hit ↑' : 'dropped ↓') +
                   ' ₹' + Number(price).toLocaleString('en-IN') +
                   ' (Target: ₹' + Number(a.targetPrice).toLocaleString('en-IN') + ')'
        });
      }
    } catch(e) { console.warn('[BG] alert fetch failed', a.symbol, e.message); }
  }
  if (changed) chrome.storage.local.set({ alerts });
});

// ─── FETCH PRICE HELPER ───────────────────────────────
async function fetchPrice(symbol, type, coinId) {
  if (type === 'crypto') {
    const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=inr`);
    const j = await r.json();
    return j[coinId]?.inr || null;
  } else {
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1m&range=1d`);
    const j = await r.json();
    return j?.chart?.result?.[0]?.meta?.regularMarketPrice || null;
  }
}

// ─── FETCH CHART DATA ─────────────────────────────────
async function fetchChartData(symbol, type, interval, range) {
  if (type === 'crypto') {
    const id = symbol.toLowerCase().trim();
    const daysMap = { '5m':'1', '15m':'1', '1h':'7', '1d':'180' };
    const days = daysMap[interval] || '1';

    const [r1, r2] = await Promise.all([
      fetch(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=inr&days=${days}`),
      fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=inr&include_24hr_change=true&include_24hr_vol=true`)
    ]);

    if (!r1.ok) throw new Error(`Coin "${id}" not found. Use CoinGecko ID (bitcoin, ethereum, solana, matic-network)`);
    const j1 = await r1.json();
    const j2 = await r2.json();
    const pts = j1.prices || [];
    if (!pts.length) throw new Error('No price data returned for ' + id);

    const step = Math.max(1, Math.floor(pts.length / 80));
    const prices = [], times = [];
    pts.forEach((p, i) => { if (i % step === 0) { times.push(p[0]); prices.push(p[1]); } });

    const info = j2[id] || {};
    return {
      prices, times,
      meta: {
        price:  info.inr || prices[prices.length - 1],
        change: info.inr_24h_change || 0,
        open:   prices[0],
        high:   Math.max(...prices),
        low:    Math.min(...prices),
        vol:    info.inr_24h_vol || null,
        symbol: id.toUpperCase()
      }
    };

  } else {
    const ticker = symbol.toUpperCase().trim();
    // try query1 first, fallback to query2
    let r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&range=${range}`);
    if (!r.ok) {
      r = await fetch(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&range=${range}`);
    }
    if (!r.ok) throw new Error(`Yahoo returned ${r.status}. Use format: RELIANCE.NS, TCS.NS, INFY.NS, NIFTY50=F`);

    const j = await r.json();
    const err = j?.chart?.error?.description;
    if (err) throw new Error(err + ' — Try: RELIANCE.NS or TCS.NS');

    const result = j?.chart?.result?.[0];
    if (!result) throw new Error('No data. Format: RELIANCE.NS (NSE) or RELIANCE.BO (BSE)');

    const ts     = result.timestamp || [];
    const closes = result.indicators?.quote?.[0]?.close || [];
    if (!ts.length) throw new Error('Empty chart data. Market may be closed — try 1D interval.');

    const step = Math.max(1, Math.floor(ts.length / 80));
    const prices = [], times = [];
    ts.forEach((t, i) => {
      if (i % step === 0 && closes[i] != null) {
        times.push(t * 1000);
        prices.push(closes[i]);
      }
    });

    if (prices.length < 2) throw new Error('Too few data points. Try 1D interval or check market hours.');

    const m = result.meta;
    const prev = m.chartPreviousClose || m.previousClose;
    return {
      prices, times,
      meta: {
        price:  m.regularMarketPrice,
        open:   m.regularMarketOpen || prices[0],
        high:   m.regularMarketDayHigh,
        low:    m.regularMarketDayLow,
        vol:    m.regularMarketVolume,
        change: prev ? ((m.regularMarketPrice - prev) / prev * 100) : 0,
        symbol: m.symbol || ticker
      }
    };
  }
}

// ─── MESSAGE HANDLER (from popup) ────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'FETCH_CHART') {
    fetchChartData(msg.symbol, msg.assetType, msg.interval, msg.range)
      .then(data => sendResponse({ ok: true, data }))
      .catch(e  => sendResponse({ ok: false, error: e.message }));
    return true; // keep channel open for async
  }
  if (msg.type === 'FETCH_PRICE') {
    fetchPrice(msg.symbol, msg.assetType, msg.coinId)
      .then(price => sendResponse({ ok: true, price }))
      .catch(e    => sendResponse({ ok: false, error: e.message }));
    return true;
  }
});