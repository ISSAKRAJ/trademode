# TradeEdge AI — Chrome Extension

AI-powered trading assistant for Indian (NSE/BSE) and Crypto markets.

## Features
- **CALC** — Risk & position size calculator (qty, max risk, R:R ratio)
- **JOURNAL** — Trade log with P&L tracking (persists in Chrome storage)
- **ALERTS** — Real-time price alerts via Yahoo Finance + CoinGecko APIs
- **AI** — Claude AI trade setup analysis (requires Anthropic API key)

---

## How to Install (Chrome)

1. Open Chrome → go to `chrome://extensions`
2. Enable **Developer Mode** (top right toggle)
3. Click **Load unpacked**
4. Select this folder (`tradeedge-extension/`)
5. Extension icon appears in toolbar — click to open

---

## How to Use

### CALC Tab
- Enter Capital, Risk %, Entry, Stop Loss, Target → Click Calculate
- Shows position size, max risk, profit potential, R:R ratio

### JOURNAL Tab
- Log each trade with Entry/Exit/Qty
- Auto-calculates P&L (handles both long and short)
- All trades persist in Chrome's local storage

### ALERTS Tab
- NSE/BSE stocks: use Yahoo Finance format → `RELIANCE.NS`, `TCS.NS`, `INFY.NS`
- BSE format: `RELIANCE.BO`
- Crypto: use CoinGecko IDs → `bitcoin`, `ethereum`, `solana`, `matic-network`
- Background script checks every 60 seconds — Chrome must remain open

### AI Tab
1. Get your Anthropic API key from → https://console.anthropic.com
2. Paste it in the API KEY field → click SAVE
3. Enter symbol/timeframe and describe your setup
4. Click Analyze — Claude will return VERDICT, ANALYSIS, KEY LEVELS, RISK, SUGGESTION

---

## File Structure
```
tradeedge-extension/
├── manifest.json     ← Extension config (Manifest V3)
├── popup.html        ← Main UI with all 4 tabs (CSS + JS inline)
├── background.js     ← Service worker for price alerts
└── README.md
```

> Note: No icons folder needed for testing. Chrome will use a default icon.
> For production, add 16x16, 48x48, 128x128 PNG icons in an `icons/` folder
> and add `"default_icon"` to `manifest.json`.
