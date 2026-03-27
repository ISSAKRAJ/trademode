'use strict';

const fmt  = n => Number(Math.abs(n).toFixed(2)).toLocaleString('en-IN');
const fmtK = n => {
  if (!n||n===0) return '—';
  if (n>=1e7) return (n/1e7).toFixed(2)+'Cr';
  if (n>=1e5) return (n/1e5).toFixed(2)+'L';
  if (n>=1e3) return (n/1e3).toFixed(1)+'K';
  return n.toFixed(0);
};
const $   = id => document.getElementById(id);
const val = id => $(id).value.trim();

function showErr(id, msg) { const e=$(id); if(!e)return; e.textContent='⚠ '+msg; e.style.display='block'; }
function hideErr(id)       { const e=$(id); if(e) e.style.display='none'; }
function storageGet(k,def,cb){ try{chrome.storage.local.get({[k]:def},d=>cb(d[k]));}catch(e){cb(def);} }
function storageSet(obj,cb){ try{chrome.storage.local.set(obj,cb||function(){});}catch(e){if(cb)cb();} }

// Crypto ticker → CoinGecko ID map
const CRYPTO_MAP = {
  'BTC':'bitcoin','ETH':'ethereum','SOL':'solana','BNB':'binancecoin',
  'XRP':'ripple','ADA':'cardano','DOGE':'dogecoin','MATIC':'matic-network',
  'DOT':'polkadot','AVAX':'avalanche-2','LINK':'chainlink','LTC':'litecoin',
  'SHIB':'shiba-inu','TRX':'tron','UNI':'uniswap','ATOM':'cosmos'
};

function normalizeCrypto(sym) {
  const up = sym.toUpperCase().replace('-USDT','').replace('-INR','').replace('-USD','');
  return CRYPTO_MAP[up] || sym.toLowerCase();
}

// Ask background to fetch (bypasses CORS)
function bgFetch(msg) {
  return new Promise((res, rej) => {
    if (typeof chrome === 'undefined' || !chrome.runtime) {
      rej(new Error('Open this via the Chrome extension icon in toolbar — not directly in browser.'));
      return;
    }
    chrome.runtime.sendMessage(msg, resp => {
      if (chrome.runtime.lastError) { rej(new Error(chrome.runtime.lastError.message)); return; }
      if (!resp) { rej(new Error('Background not responding. Go to chrome://extensions and click Refresh on TradeMode.')); return; }
      if (!resp.ok) rej(new Error(resp.error));
      else res(resp.data || resp);
    });
  });
}

// ─── TABS ──────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));
    tab.classList.add('active');
    $('panel-'+tab.dataset.tab).classList.add('active');
  });
});

// ════════════════════════════════════
// CHART
// ════════════════════════════════════
let chartSymbol='', chartType='stock', liveTimer=null;
let currentInterval='5m', currentRange='1d';

document.querySelectorAll('.ibtn').forEach(btn => {
  btn.addEventListener('click', ()=>{
    document.querySelectorAll('.ibtn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    currentInterval=btn.dataset.interval;
    currentRange=btn.dataset.range;
    if(chartSymbol) loadChart(chartSymbol,chartType);
  });
});

$('c-load').addEventListener('click', ()=>{
  const sym=val('c-symbol'), type=val('c-type');
  if(!sym){ showErr('chart-err','Enter a symbol first.'); return; }
  hideErr('chart-err');
  const normalized = type==='crypto' ? normalizeCrypto(sym) : sym;
  chartSymbol=normalized; chartType=type;
  $('c-symbol').value = normalized;
  loadChart(normalized,type);
});

function setPlaceholder(msg, isError){
  $('chart-placeholder').innerHTML='<span style="font-size:10px;color:'+(isError?'var(--red)':'var(--dim)')+'">'+msg+'</span>';
  $('chart-placeholder').style.display='flex';
  $('chart-canvas').style.display='none';
  $('chart-info').style.display='none';
  $('chart-stats').style.display='none';
}

async function loadChart(sym, type){
  setPlaceholder('⏳ Fetching '+sym.toUpperCase()+'...');
  if(liveTimer){ clearInterval(liveTimer); liveTimer=null; }
  try {
    const { prices, times, meta } = await bgFetch({
      type: 'FETCH_CHART',
      symbol: sym,
      assetType: type,
      interval: currentInterval,
      range: currentRange
    });
    drawChart(prices, times, meta);
    liveTimer = setInterval(()=>loadChart(chartSymbol,chartType), 60000);
  } catch(e) {
    setPlaceholder(e.message, true);
    showErr('chart-err', e.message);
  }
}

function drawChart(prices, times, meta){
  const canvas=$('chart-canvas');
  const ctx=canvas.getContext('2d');
  const W=canvas.width, H=canvas.height;
  ctx.clearRect(0,0,W,H);

  const min=Math.min(...prices), max=Math.max(...prices);
  const range=max-min||1;
  const pad={t:12,b:24,l:8,r:58};
  const iW=W-pad.l-pad.r, iH=H-pad.t-pad.b;
  const isUp=prices[prices.length-1]>=prices[0];
  const lineColor=isUp?'#00ff88':'#ff3360';
  const cx=i=>pad.l+(i/(prices.length-1))*iW;
  const cy=p=>pad.t+(1-(p-min)/range)*iH;

  // grid
  ctx.strokeStyle='#1c2030'; ctx.lineWidth=1;
  for(let i=0;i<4;i++){
    const y=pad.t+(i/3)*iH;
    ctx.beginPath(); ctx.moveTo(pad.l,y); ctx.lineTo(W-pad.r,y); ctx.stroke();
    const pv=max-(i/3)*range;
    ctx.fillStyle='#55607a'; ctx.font='8.5px monospace'; ctx.textAlign='left';
    ctx.fillText(pv>=1000?pv.toFixed(0):pv.toFixed(2), W-pad.r+4, y+3);
  }

  // fill
  const grad=ctx.createLinearGradient(0,pad.t,0,pad.t+iH);
  grad.addColorStop(0,isUp?'rgba(0,255,136,0.18)':'rgba(255,51,96,0.18)');
  grad.addColorStop(1,'rgba(0,0,0,0)');
  ctx.beginPath();
  ctx.moveTo(cx(0),cy(prices[0]));
  prices.forEach((p,i)=>ctx.lineTo(cx(i),cy(p)));
  ctx.lineTo(cx(prices.length-1),pad.t+iH);
  ctx.lineTo(cx(0),pad.t+iH);
  ctx.closePath(); ctx.fillStyle=grad; ctx.fill();

  // line
  ctx.beginPath(); ctx.strokeStyle=lineColor; ctx.lineWidth=1.8; ctx.lineJoin='round';
  ctx.moveTo(cx(0),cy(prices[0]));
  prices.forEach((p,i)=>ctx.lineTo(cx(i),cy(p)));
  ctx.stroke();

  // dashed current price
  const curY=cy(meta.price);
  ctx.beginPath(); ctx.setLineDash([3,4]);
  ctx.strokeStyle=isUp?'rgba(0,255,136,0.45)':'rgba(255,51,96,0.45)';
  ctx.lineWidth=1; ctx.moveTo(pad.l,curY); ctx.lineTo(W-pad.r,curY); ctx.stroke();
  ctx.setLineDash([]);

  // dot
  ctx.beginPath(); ctx.arc(cx(prices.length-1),cy(prices[prices.length-1]),4,0,Math.PI*2);
  ctx.fillStyle=lineColor; ctx.fill();

  // time labels
  if(times.length){
    ctx.fillStyle='#55607a'; ctx.font='8px monospace'; ctx.textAlign='center';
    [0,Math.floor(prices.length/2),prices.length-1].forEach(i=>{
      if(!times[i]) return;
      const d=new Date(times[i]);
      const lbl=currentInterval==='1d'
        ?d.toLocaleDateString('en-IN',{day:'2-digit',month:'short'})
        :d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:false});
      ctx.fillText(lbl,cx(i),H-6);
    });
  }

  $('chart-placeholder').style.display='none';
  $('chart-canvas').style.display='block';
  $('chart-info').style.display='flex';
  $('c-price').textContent='₹'+fmt(meta.price);
  const ch=meta.change||0;
  const chEl=$('c-change');
  chEl.textContent=(ch>=0?'▲ +':'▼ ')+Math.abs(ch).toFixed(2)+'%';
  chEl.style.color=ch>=0?'var(--green)':'var(--red)';
  $('c-sym-label').textContent=meta.symbol;
  $('c-updated').textContent='Updated '+new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
  $('chart-stats').style.display='grid';
  $('cs-open').textContent=meta.open?'₹'+fmt(meta.open):'—';
  $('cs-high').textContent=meta.high?'₹'+fmt(meta.high):'—';
  $('cs-low').textContent =meta.low ?'₹'+fmt(meta.low) :'—';
  $('cs-vol').textContent =meta.vol ?fmtK(meta.vol)    :'—';
}

// ════════════════════════════════════
// ALERTS
// ════════════════════════════════════
$('alert-btn').addEventListener('click', ()=>{
  hideErr('alert-err');
  const sym=val('a-symbol'), type=val('a-type');
  const price=parseFloat(val('a-price')), cond=val('a-cond');
  if(!sym)                  { showErr('alert-err','Enter a symbol.'); return; }
  if(!price||isNaN(price))  { showErr('alert-err','Enter a target price.'); return; }
  const normalSym = type==='crypto' ? normalizeCrypto(sym) : sym.toUpperCase();
  const obj={
    symbol:normalSym,
    coinId:type==='crypto'?normalSym:null,
    type, targetPrice:price, condition:cond,
    triggered:false, currentPrice:null, prevPrice:null,
    created:new Date().toLocaleDateString('en-IN')
  };
  storageGet('alerts',[],alerts=>{ alerts.push(obj); storageSet({alerts},renderAlerts); });
  $('a-symbol').value=''; $('a-price').value='';
  setTimeout(refreshAlertPrices, 500);
});

function renderAlerts(){
  storageGet('alerts',[],alerts=>{
    const list=$('alert-list');
    if(!alerts.length){ list.innerHTML='<div class="empty">NO ALERTS SET</div>'; return; }
    list.innerHTML=alerts.map((a,i)=>{
      const near=a.currentPrice&&Math.abs(a.currentPrice-a.targetPrice)/a.targetPrice<0.01;
      const up=a.currentPrice&&a.prevPrice&&a.currentPrice>a.prevPrice;
      const dn=a.currentPrice&&a.prevPrice&&a.currentPrice<a.prevPrice;
      const pct=a.currentPrice&&a.prevPrice?Math.abs((a.currentPrice-a.prevPrice)/a.prevPrice*100).toFixed(2):null;
      let pill='';
      if(up) pill='<span class="price-pill pill-up">▲ +'+pct+'%</span>';
      else if(dn) pill='<span class="price-pill pill-down">▼ -'+pct+'%</span>';
      return(
        '<div class="aitem '+(a.triggered?'hit':near?'near':'')+'">' +
          '<div style="flex:1">' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
              '<span class="asym">'+a.symbol.toUpperCase()+'</span>' +
              (a.triggered?'<span style="font-size:9px;color:var(--green)">✓ HIT</span>':pill) +
              (near&&!a.triggered?'<span style="font-size:9px;color:var(--amber)">⚡ NEAR</span>':'') +
            '</div>' +
            '<div class="ameta">'+(a.condition==='above'?'↑ Alert ≥':'↓ Alert ≤')+
              ' <span class="aprice">₹'+fmt(a.targetPrice)+'</span>'+
              (a.currentPrice?' · Now: <b style="color:var(--text)">₹'+fmt(a.currentPrice)+'</b>':' · <span style="color:var(--dim)">fetching...</span>')+
            '</div>' +
          '</div>' +
          '<button class="btn btn-danger" data-idx="'+i+'">✕</button>' +
        '</div>'
      );
    }).join('');
    list.querySelectorAll('[data-idx]').forEach(btn=>
      btn.addEventListener('click',()=>
        storageGet('alerts',[],alerts=>{ alerts.splice(+btn.dataset.idx,1); storageSet({alerts},renderAlerts); })
      )
    );
  });
}

async function refreshAlertPrices(){
  storageGet('alerts',[],async alerts=>{
    if(!alerts.length) return;
    let changed=false;
    for(const a of alerts){
      if(a.triggered) continue;
      try{
        const resp = await bgFetch({ type:'FETCH_PRICE', symbol:a.symbol, assetType:a.type, coinId:a.coinId });
        if(resp.price){ a.prevPrice=a.currentPrice; a.currentPrice=resp.price; changed=true; }
      }catch(e){}
    }
    if(changed) storageSet({alerts},renderAlerts);
  });
}
setInterval(refreshAlertPrices, 30000);
refreshAlertPrices();

// ════════════════════════════════════
// CALCULATOR
// ════════════════════════════════════
$('calc-btn').addEventListener('click', ()=>{
  hideErr('calc-err');
  const capital=parseFloat(val('capital'));
  const riskPct=parseFloat(val('risk-pct'))||2;
  const entry=parseFloat(val('entry'));
  const sl=parseFloat(val('stoploss'));
  const target=parseFloat(val('target'));
  if(!capital||isNaN(capital)){ showErr('calc-err','Enter Capital.'); return; }
  if(!entry||isNaN(entry))    { showErr('calc-err','Enter Entry Price.'); return; }
  if(!sl||isNaN(sl))          { showErr('calc-err','Enter Stop Loss.'); return; }
  if(sl>=entry)               { showErr('calc-err','Stop Loss must be BELOW Entry.'); return; }
  const riskAmt=(capital*riskPct)/100;
  const slDist=entry-sl;
  const slPct=((slDist/entry)*100).toFixed(2);
  const qty=Math.floor(riskAmt/slDist);
  const maxRisk=qty*slDist, invested=qty*entry;
  $('r-qty').textContent=qty+' units';
  $('r-risk').textContent='₹'+fmt(maxRisk);
  $('r-invested').textContent='₹'+fmt(invested);
  $('r-sldist').textContent='₹'+fmt(slDist)+' ('+slPct+'%)';
  if(target&&!isNaN(target)&&target>entry){
    const profit=qty*(target-entry);
    const rr=((target-entry)/slDist).toFixed(2);
    $('r-profit').textContent='₹'+fmt(profit);
    $('r-rr').textContent='1 : '+rr;
    $('r-rr').className='rval '+(rr>=2?'green':rr>=1?'amber':'red');
  } else { $('r-profit').textContent='—'; $('r-rr').textContent='—'; }
  $('calc-result').classList.remove('hidden');
});

// ════════════════════════════════════
// JOURNAL
// ════════════════════════════════════
$('log-btn').addEventListener('click',()=>{
  hideErr('journal-err');
  const symbol=val('j-symbol').toUpperCase();
  const type=val('j-type');
  const entry=parseFloat(val('j-entry'));
  const exit=parseFloat(val('j-exit'));
  const qty=parseFloat(val('j-qty'));
  const notes=val('j-notes');
  if(!symbol)            { showErr('journal-err','Enter a symbol.'); return; }
  if(!entry||!exit||!qty){ showErr('journal-err','Fill Entry, Exit, Qty.'); return; }
  const pnl=type==='BUY'?(exit-entry)*qty:(entry-exit)*qty;
  const trade={symbol,type,entry,exit,qty,notes,pnl,
    date:new Date().toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'2-digit'})};
  storageGet('trades',[],trades=>{ trades.unshift(trade); storageSet({trades},renderJournal); });
  ['j-symbol','j-entry','j-exit','j-qty','j-notes'].forEach(id=>$(id).value='');
});

function renderJournal(){
  storageGet('trades',[],trades=>{
    const list=$('journal-list');
    if(!trades.length){
      list.innerHTML='<div class="empty">NO TRADES LOGGED YET</div>';
      $('j-total').textContent='₹0'; $('j-total').className='v';
      $('j-wins').textContent='0'; $('j-losses').textContent='0'; return;
    }
    const total=trades.reduce((s,t)=>s+t.pnl,0);
    const wins=trades.filter(t=>t.pnl>0).length;
    const losses=trades.filter(t=>t.pnl<=0).length;
    const tEl=$('j-total');
    tEl.textContent=(total>=0?'+':'-')+'₹'+fmt(total);
    tEl.className='v '+(total>=0?'green':'red');
    $('j-wins').textContent=wins; $('j-losses').textContent=losses;
    list.innerHTML=trades.map((t,i)=>
      '<div class="tcard">'+
        '<div>'+
          '<span class="tsym">'+t.symbol+'</span>'+
          ' <span class="badge-'+t.type.toLowerCase()+'">'+t.type+'</span>'+
          '<div class="tmeta">'+t.date+' · '+t.qty+' @ ₹'+fmt(t.entry)+' → ₹'+fmt(t.exit)+'</div>'+
          (t.notes?'<div class="tmeta" style="color:#44506a">'+t.notes+'</div>':'')+
        '</div>'+
        '<div style="text-align:right">'+
          '<div class="tpnl '+(t.pnl>=0?'green':'red')+'">'+(t.pnl>=0?'+':'-')+'₹'+fmt(t.pnl)+'</div>'+
          '<button class="btn btn-danger" data-idx="'+i+'" style="margin-top:4px">✕</button>'+
        '</div>'+
      '</div>'
    ).join('');
    list.querySelectorAll('[data-idx]').forEach(btn=>
      btn.addEventListener('click',()=>
        storageGet('trades',[],trades=>{ trades.splice(+btn.dataset.idx,1); storageSet({trades},renderJournal); })
      )
    );
  });
}

renderJournal();
renderAlerts();