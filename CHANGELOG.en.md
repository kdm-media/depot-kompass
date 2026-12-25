# Changes – Depot-Kompass

All versions are **alpha** (test phase). Newest first.

## 0.142 – 2026-12-25 – Tax record across all portfolios
- 📄 Tax record across all your own portfolios: every sale on its own with purchase date, sale date, holding period, proceeds, costs and result. To print or as a list, under More → Tax overview. If a purchase record is missing or something may have been imported twice, the line says so.

## 0.141 – 2026-12-25 – Sounds that audibly rise or fall
- ⬆⬇ Hear whether it rises or falls: ten new sounds clearly go up or down. Without your own choice the sound rises when the price rises and falls when it falls. There is also a wah-wah guitar.
- 🗣 Voice after the sound: if you like, a voice says for example “Bitcoin is rising”. It is stored in the app, nothing goes online. Turn it on in the alarm settings.
- 🔔 “Break + retest” alarms from the Chart Analyst now also appear in the alarm list. You can change them in the chart.
- 🖼 Pictures from the Chart Analyst: draw lines and zones on your PC and put the picture into the app with 📱. Here you find it with the matching asset and under Notes, on your phone too.

## 0.140 – 2026-12-25 – Same alarms and sounds on all devices
- 🔔 Same alarms everywhere: an alarm applies on your phone, in the desktop app and in the connected Chart Analyst. If you change or delete it on one device, the others follow. Zones, “move in %” and euro alarms on coins stay in the app.
- 🎵 A sound for each event: price rises, price falls, take-profit and stop-loss sound different. Choose them once in the alarm settings and they apply on all connected devices. There are also seven new sounds.

## 0.138 – 2026-12-24 – Open positions from images, stop or liquidation
- 📸 Open futures position from an image: the app remembers size, entry, leverage, liquidation and open result, marked “open”. A new image replaces the old one. When you import the closed trade later, the line disappears by itself.
- 🛑 Stop or liquidation: in the leverage calculator, a table shows for each stake what the stop costs, what a liquidation costs and what is left after the stop. You also see from which leverage the liquidation comes before the stop.
- 📊 Indices in points: Nasdaq 100, S&P 500 and other indices are now shown in points instead of euros in the watchlist. Existing alerts stay as they are.
- 📋 Closed leveraged trades now also show entry and exit in the list.

## 0.136 – 24 Dec 2026 – Futures account, documents, pictures in notes
- 📐 Knock-out for index products fixed: with names like “Long 24.047,7378 Pt.” the app took the 100 from “Nasdaq 100” as the barrier and showed 1.00× leverage. Knock-out, leverage and break-even are now correct.
- 🧪 Practice trades from Chart Analyst: you can import the CSV export of the practice account. It gets its own portfolio with history, fees and hit rate and does not count towards your assets.
- 📓 Trading diary: for futures and every connected broker you see hit rate, trades per day and, for each trade, entry, exit and time. The hit rate in the calendar now counts trades instead of days.
- 📥 Bitunix import in one step: one button converts to euros and imports the trades. Before, it said “import 0” if you missed the conversion step, and the portfolio stayed empty.
- 📈 Futures portfolio with history: the overview now shows a curve after each closed trade, the largest decline (drawdown), average win and loss, the ratio of wins to losses and the longest losing streak.
- 💶 Add your deposit: enter once how much you deposited – in euros, USDT or USDC. Then you also see balance and percentages.
- 🔄 Fetch directly from Bitunix (read-only): with a read-only key the app fetches open positions and new closed trades at the tap of a button. Trades already booked are not counted twice, even if they came from a file.
- 📅 Daily results in the calendar: a futures-only portfolio opens the calendar directly with profit and loss per day.
- 📁 Documents: under More you can store tax certificates, account statements and contracts, sorted by year and type. Everything stays on your devices; phone and desktop sync in your own Wi-Fi. Deleted items stay in the trash for 30 days.
- 📝 Pictures into notes: after “Share as picture” you can also save the picture as a note with one tap. On the desktop you can paste pictures with Ctrl+V.

## 0.135 – 24 Dec 2026 – Connect phone and desktop
- 🔗 Connect phone and desktop: under More → “Connect to desktop”, phone and desktop app share the same portfolios, bookings, alerts, notes and watchlist. This works only in your own Wi-Fi, encrypted and without an account. If you changed something on both devices, the app asks which state should apply. The other one is kept first.
- 💾 One backup for app and chart: if the desktop app is connected to Chart Analyst, its backup also contains drawings, indicators and practice accounts from the chart.
- 📈 Open Bitunix positions in the chart (desktop only, off by default): under More → Connections you can let the connected Chart Analyst show entry, size, leverage and liquidation of your open futures. Read only, the key stays in the app.
- ⏱️ App lock at your choice: the PIN can now also be asked again only after 30 minutes, 1 hour or 4 hours.
- 🪙 Crypto ETPs in the watchlist: exchange-traded crypto products are no longer mixed up with the coin itself. The app corrects existing entries on its own.

## 0.133 – 23.12.2026 – Futures portfolio and pictures with fees
- ⚖️ Futures portfolio shown correctly: a portfolio with only leveraged trades now shows the result after fees, the result before fees, the fees including funding and the hit rate. All closed trades are listed below. Tiles that were always 0 there are gone.
- 🖼️ Import futures pictures: from a picture of closed positions the app reads quantity, entry, exit, fees and funding. It books only if the numbers add up – otherwise it tells you what is missing. If you load the full file later, it replaces the pictures.
- 🧾 Tax overview and percentages: leveraged trades now have their own row and no longer count as “ETF, ETC, fund”. For leveraged trades the app no longer shows percentages without a meaningful basis.
- 🎤 Calendar: your own dates can now also be an “investor day” or “analyst day”.

## 0.132 – 23 Dec 2026 – Leveraged trades shown correctly
- 🧮 Leveraged trades shown correctly: the account now shows the result of your leveraged trades. The cumulative sum of all trades no longer counts as “Bought” and “Sold”, because that is not deposited money.
- 📈 Performance of new accounts with leveraged trades: gains and losses from the first week after the deposit now count. Before, a plus could be shown there despite a loss.
- 🛡️ Unknown files: the app no longer suggests quantities such as “0.005 XAUT” as an amount of money when assigning columns. If you pick such a column anyway, it tells you.

## 0.131 – 23 Dec 2026 – Connect Bitunix (read only)
- 🔌 Connect Bitunix (read only): under More → Broker connections, the app shows your open futures positions at Bitunix at the tap of a button – with quantity, leverage, entry, liquidation and open result – and your balance in USDT. Use a read-only key for this, without trading and withdrawals. The app books nothing from it; closed positions still come in through the import.

## 0.130 – 23 Dec 2026 – Deposited instead of invested
- 💶 Deposited instead of invested: the overview now only shows money you really deposited. Before, without booked deposits, the app calculated purchases minus sales – so a loss could look like invested money. If no deposit is booked, you see a dash.
- 📉 Profit for young portfolios: in the first three weeks, an account with booked deposits showed “Profit €0” even if there were losses. Now the deposit counts as the start. Profit in % refers to the deposited amount if it is fully booked.

## 0.129 – 23 Dec 2026 – Bitunix import
- 📥 Bitunix import: load your closed leveraged trades from Bitunix. Use the “Futures Positions History” export there; the ZIP file works directly. Each position counts with its result after all fees and funding, on the day it was closed and converted to euros. Duplicate rows in the file count only once.
- 🖼️ Bitunix profit card: if you add the picture of a position, the app reads coin, direction, leverage and result. Nothing is booked from it because the card does not show the quantity – the app tells you which export you need.
- 📦 ZIP with CSV: if a ZIP file contains CSV files, the app now reads them directly. Before, you had to unpack them first.

## 0.128 – 22 Dec 2026 – Connection to Chart Analyst (desktop)
- 🔗 Connection to Chart Analyst (desktop only): under More → Connections you link the app to the Depot-Kompass Chart Analyst – with its own API key and only inside your own network. Chart Analyst only sees the name, ticker, ISIN and type of your assets, no quantities and no amounts. While the app is locked, it gets nothing.
- 📈 Open in chart (desktop only): on an asset’s detail page, a button opens it directly in Chart Analyst.

## 0.127 – 17 Dec 2026 – Faster search, notes linked to products
- 📝 Notes linked to a product: when you create a note, you now choose which product it belongs to – from your portfolios, your watchlist or via search. You can also do this later for existing notes.
- 🔎 Suggestions while typing: in the leverage calculator, the watchlist and notes, matching assets appear after just two letters. You no longer need to tap “Search” for that.
- 🏦 Broker first, then its products: in the leverage calculator, offers are now listed under their broker, for example Kraken with perp and spot. The certificate search names the chosen broker above the results.
- 🎯 Take-profit on the correct side: when you switch between long and short, take-profit and stop-loss now move along. For long, take-profit is above the entry, for short below it. If a value does not fit, the app tells you and does not draw it as profit.
- 🎯 More precise leverage calculator: for Hyperliquid (HYPE) and SUI the app now uses the coin's maintenance margin, even without price history. For perps it now says that funding is not included.

## 0.126 – 16 Dec 2026 – Leveraged products with correct price and leverage
- 📈 Leveraged products with the current bid price: profit and loss now use the price at which you could sell – like your broker. Until now an old price or your own purchase price could remain, so only the fee showed up as a loss. If a price is missing, the app now says so. The trade image shows price and time.
- 🎚️ Mini futures calculated correctly: the number in the name is the knock-out barrier, not the strike. Leverage, entry and break-even now use the actual strike.
- 📅 The profit calendar explains the day: tap a day to see separately what came from the price and what from fees. If you bought something on the same day, it says that a purchase only counts once it is sold.

## 0.125 – 16 Dec 2026 – Certificates with chart, entry and leverage over time
- 🎯 Certificates with a chart: for knock-outs and turbos, “📍 My trade” now reliably shows the chart of the underlying. Until now it stayed empty for some products (for example on Anthropic, NVIDIA or SpaceX) because the app did not recognise the underlying. It now fetches missing details itself, even if the symbol was wrong.
- 📍 Your entry in the underlying: a line shows where the underlying stood when you bought – calculated from your purchase price and the strike. If the knock-out is far away, it appears as a label at the edge so the candles stay large.
- 🎚️ Leverage over time: below the chart you can see how the leverage has changed since your entry – also in the shared image.

## 0.124 – 16 Dec 2026 – Numbers read correctly, backups better protected
- 📸 Holdings from a screenshot: amounts with exactly three digits after the decimal comma (for example 2,125) were read as 2125, which led to huge gains. This is fixed. Crypto holdings that were read incorrectly are corrected when the app opens, with a note in the transaction.
- 🔢 Numbers with commas and dots: the same check now covers every route – screenshots, CSV files and Kraken PDFs, whatever the broker. The app looks at the whole file to tell whether the comma or the dot is the decimal mark. If a value is still off by a factor of about a thousand, it warns you.
- 🔑 Your own data services now also work for leveraged products with shortened names: for some Trade Republic products (for example on SpaceX) the app did not know the ticker of the underlying. That is why there was no data and no chart despite valid keys.
- 🔎 Find the ticker yourself: if the ticker is missing, search for it right in the “🔑 Your own data services” card and tap the matching security. This also works for European stocks that are additionally traded in the US.
- 🖼️ Trade picture tidied up: the unclear note “own levels” at the bottom is gone, and the dates below the chart no longer overlap.
- 🔑 API keys reordered: the keys for prices and data are at the top. AI is optional – it is at the bottom, folded up, where you choose your provider.
- 🔐 Backups better protected: on request the app generates a strong password with 32 random characters. New passwords need at least 20 characters, and guessing passwords takes three times as long for new backups. The encryption (AES-256) is, as things stand today, also considered secure against quantum computers. Old backups can still be opened.

## 0.122 – 16 Dec 2026 – Your own data services, AI draws in the chart
- 🔑 Your own data services: with a free key from Finnhub, Twelve Data, Financial Modeling Prep or Alpha Vantage you get extra details for US stocks – earnings date, headlines, key figures, revenue, profit and debt. The links to the keys are under ⚙️ → API keys. Data is only loaded when you tap, and only the ticker symbol is sent.
- ⏰ Before or after the market: with a Finnhub key, the earnings date shows whether results come before or after trading instead of “time open” – if the service knows.
- 🤖 AI draws in the chart: in “📍 My trade”, your AI can draw important price levels as dashed lines, with a short reason. Tap + to adopt a level as your own line. Only the ticker and the candles are sent – no quantity, no amounts. Only if you have switched the AI on.

## 0.121 – 16 Dec 2026 – Total risk, automatic lines, liquidation zones
- 🛑 Total risk on the overview: what you lose if all your stops are hit – in euros and in % of the portfolio value. Also per position, which leveraged products have no stop and how much money has no stop at all. You set the stop in “📍 My trade” as before.
- 📐 Lines and patterns in the chart: the app draws support, resistance, double tops and double bottoms automatically – in “📍 My trade”, in the leverage calculator and in notes. Tap “Lines & patterns” to hide them. Calculated only from the candles shown, not a forecast.
- 💥 Liquidation zones in the leverage calculator: for perps, a table shows the price at which long and short positions are liquidated for each leverage. Optionally also as lines in the chart.
- 🕯️ 15m, 1h, 4h and 1D candles now also in the leverage calculator and in notes with a chart.
- 🎚️ Leverage up to 200× on Bitunix: for Bitunix, the slider in the leverage calculator now goes up to the coin’s maximum – BTC and ETH up to 200×, SOL and XRP up to 100×. The coin’s own maintenance margin is used, e.g. 0.3 % for BTC.

## 0.120 – 16 Dec 2026 – Quarterly results: the catch, outlook, warning
- 📊 Quarterly results with “the catch”: after the results, the calendar card shows right away what was not good – missed estimate, revenue or profit below last year, negative free cash flow, lowered estimates. Below it: the analysts’ outlook for the next quarters and financial years.
- ⏰ Earnings warning: if a holding reports within the next 7 days, it is shown at the top of the overview. Leveraged products come first – with the distance to the knock-out.

## 0.119 – 15 Dec 2026 – Trade image with all details, error log
- 📷 Share a trade as an image: it now shows profit/loss in %, average cost and break-even with currency, a price axis, dates at the buy and sell arrows, the latest buys and sells with price, high and low, period, candle type, time of data and source. No quantities or amounts are included, and “Hide amounts” also applies to the image.
- 🐞 Error log: switching on an alert no longer logs an error while Android is still asking for permission. Importing screenshots no longer logs a false error (DK-99) either. Hints such as “The PINs do not match” no longer count as technical errors.

## 0.117 – 14 Dec 2026 – Holdings screenshot import
- 📸 Screenshots of a holdings overview can now be imported – for all brokers and portfolio types (Kraken, Scalable, Trade Republic, comdirect, Smartbroker+, Bitvavo …), offline via text recognition: the app reads quantity, value and buy price, cost basis or profit/loss for each asset, works out the cost basis and takes over the euro balance. Only assets not yet in the portfolio are added.

## 0.115 – 13 Dec 2026 – Realised losses, max. drawdown, realised in % on cost basis
- 📉 Realised losses are now visible: the “Realised” tile shows the total of all losing sales below the result – in euros and in % on cost basis.
- 📊 New below the performance chart: “Max. drawdown” – the largest decline in the selected period, in euros and in %. Deposits and withdrawals are excluded.
- 📊 Realised now shows “% on cost basis” – like dividends, so both percentages are comparable. Previously it showed the return on the sold cost basis, which was tiny with lots of day trading.

## 0.113 – 13 Dec 2026 – “What’s new” with the big points only
- ✨ “What’s new” tidied up: after an update this card now shows only the big points of the new version – all details are on the website under “Changes”.

## 0.112 – 13 Dec 2026 – Candle/line charts, Hyperliquid per coin, dollar alerts, image as note, weekend fix
- 🕯️ Charts: choose candles or line – the choice applies to all price charts and is remembered. The line now works in every interval (15m, 1h, 4h, 1D), 1Y and 5Y show candles too (bundled into weeks or 4 weeks). Loaded prices refresh themselves when shown (intraday after 2 minutes, daily prices after 15 minutes), with “As of hh:mm” below the chart.
- 🎯 Hyperliquid per coin: the leverage calculator uses the coin’s maintenance margin (half the initial margin at maximum leverage) – BTC up to 40× (1.25 %), ETH 25× (2 %), SOL and XRP 20× (2.5 %), HYPE and many others 10× (5 %), as of 13.12.2026. Before, 2.5 % applied to all.
- 💵 Alerts in euro or US dollar: for “price below/above”, zone and step alerts you choose the currency of the levels. A dollar alert is checked against the dollar price (euro price × EUR/USD from the last refresh) – shown are $, the euro amount and the distance in %. Also applies to background notifications.
- 📅 Weekend fix: the notification “±x % since the last close” now comes only once per trading day – no longer again on Saturday and Sunday with the same Friday move.
- 🖼️ Image as note: send a chart image (e.g. with a drawn double top, entry, take profit and knock-out) via “Share” → Depot-Kompass and choose “Save as note” – or tap “Attach image” in a note. The image is stored downsized, is included in the backup and can be shared again. Order screenshots can still be read as before.
- 📤 Dollar alerts can be shared and pasted as text (“unter 54 $”).

## 0.110 – 2026-12-12 – Alerts grouped by portfolio, robust password pasting
- 🔑 Importing a backup: spaces or a line break copied along with the password no longer cause a failure.
- 🏷️ A position without a security name no longer shows an empty row but “Security without name”.
- 🔔 Alerts are now grouped by origin: one block per portfolio and for the watchlist, and each alert shows its portfolio or “Watchlist” as a tag.
- 🛠️ Adding a backup: alerts of the new portfolios are now always included – even when the same backup is imported a second time (the second portfolio is then called “… (Sicherung 12.12.) 2”). Underlying alerts point to the new portfolio.

## 0.109 – 12.12.2026 – Import a backup without losing data
- 🗂️ A complete backup (.dksafe) no longer overwrites anything by itself: the default is now **“Add”** – the portfolios from the backup are added as new portfolios (name with “Sicherung” and date), watchlist, alerts, notes and assets are added. “Replace everything” only on explicit request, e.g. when moving to a new phone.
- 📲 Open .dksafe directly from Telegram, Signal or the files app: tap the file (“Open with”) or “Share” → Depot-Kompass.
- 📖 The import page now has its own section “Import backup” with all steps. Note: it asks for the backup password (at least 14 characters), not the 6-digit app PIN.

## 0.108 – 12 Dec 2026 – Step alert: step by step to your entry
- 🔔 New alert type “step alert”: it notifies from a start price and then at every step closer to your target – first in coarse steps (e.g. every 0.5 %), from a second price in fine steps (e.g. every 0.1 %).
- 🎯 Example: target 100, start 103, coarse 0.5 % down to 101, then 0.1 % → notifications at 103 · 102.50 · 102 · 101.50 · 101 · 100.90 … 100.10 · 100. Works from above and from below.
- 🔕 Intermediate steps ring once, the target like a normal alert. Only a new, closer step is notified – no repeats when the price jitters around a step. If the price moves back beyond the start, the alert is armed again. The form shows all steps beforehand.
- 📤 Step alerts can be shared and pasted as text like all alerts.

## 0.106 – 12 Dec 2026 – Earnings with time of day
- 🕘 Calendar: quarterly results now show whether they come pre-market, during market hours or after hours – with the time in German time (CET/CEST) and New York time.
- 📞 If known, the time of the conference call is shown too; estimated dates are marked “date estimated”.
- ℹ️ The time appears after the next price update.

## 0.104 – 12 Dec 2026 – Cleaned-up package, privacy check at build time
- 🧹 Smaller app file: old internal backup copies are no longer inside the app package.
- 🔒 Every new version is automatically checked for private data before it is released.
- ✅ Everything from 0.103 stays: percentages for every amount, stocknear as main source.

## 0.103 – 11 Dec 2026 – Percentages for every amount, stocknear as main source
- 📊 Percentages everywhere: every amount now also shows its percentage – in the overview, the account, the calendar and profit calendar, tax, the detail page and all calculators and notes (e.g. buying more, taking profits, tranches, leverage).
- 🔢 Good to know: with “Hide numbers” the percentages stay hidden as before.
- ⭐ Useful websites: stocknear is now at the top as the main source for US stocks and funds.

## 0.102 – 10 Dec 2026 – Checks from every minute, own headline interval, WAV sounds, sharing from Signal, “More” reordered
- ⏱️ Notifications: prices and alarms can now be checked every 1, 5, 15, 30 or 45 minutes (previously hourly at most). At 1 and 5 minutes the app shows a note about data and battery.
- 📰 Headlines have their own interval – set it right under News. They need much more data than prices.
- 🎵 Your own alarm sounds: besides MP3 also WAV, M4A, OGG – up to 8 MB.
- 📤 Sharing from Signal and other apps: Depot-Kompass now shows up in the share list for all files.
- 🔁 Alarm sound on loop: short sounds (e.g. a 1-second siren) repeat until you press “Alarm off”, swipe the notification away or open it – 5 minutes at most. Can be switched off in the alarm settings.
- 📈 Tapping an alarm opens the asset’s chart right away and fetches current prices.
- 🗂️ “More” reordered: portfolios, transactions, tax, assets, notifications, API keys, brokers at the top – report a bug and credits at the bottom.

## 0.101 – 9 Dec 2026 – Alarm settings with your own sounds, quarterly results at a tap, watchlist import
- 🔔 Alarm settings in Settings: volume, vibration (off, light, normal, strong), default sound and your own sounds – “🎵 Add MP3” (up to 5, max. 2 MB each, stay on the phone only). All alarms are there too: on/off, edit, delete, new.
- 📊 Quarterly results are out: the notification opens the figures directly (earnings per share vs. estimate, revenue, profit). The overview shows a note for holdings whose results came out in the last few days.
- 📥 Watchlist import: tables with columns like “Symbol;Name;Group;Type” now arrive completely – with ticker, name and type (stock, ETF, crypto, commodity). Before, only the first entry of such files was taken over.

## 0.100 – 7 Dec 2026 – Watchlist calendar with heatmap, AI “point of interest”, Nasdaq 23/5, fixes
- 🛠️ “📍 My trade”: switching from line to candles now also works when loading fails once (e.g. briefly no connection) – with a note and “🔄 Reload”. If a single day lacks an opening price, it still shows candles.
- 🇺🇸 Stocks from an ISIN import (e.g. Trade Republic, NVIDIA as NVD.DE) now also get the options market and overnight session: the app looks up the US symbol (NVDA) once and converts overnight prices to euro.
- 🌃 Nasdaq 23/5 done right: overnight session 9 pm–4 am New York (3–10 am CET), 8–9 pm is a break. “Nasdaq now” shows the current session and the times in your time zone. For leveraged products the box shows the latest Nasdaq overnight price at night instead of “no price”.
- 📅 New watchlist calendar: heatmap with equal-size tiles (green/red by today's move, current price and % vs. previous close, 🌃 overnight price at night), month calendar with quarterly results, ex-dividend and payment dates, and insights per security (next results, last surprise, analyst target, P/E).
- 🔎 AI question “Point of interest”: what is in focus right now? From headlines, watchlist and dates the AI suggests securities and themes to research – with source and risks, no buy recommendation.
- 🗓️ Profit calendar: “Best day” only for a profit day; the day number on coloured fields is easier to read.

## 0.99 – 7 Dec 2026 – Candles 15m/1h/4h/1D, Nasdaq overnight session, options market
- 🕯️ “📍 My trade” with candles: on the detail page of every position choose 15m, 1h, 4h or 1D – with volume, pre- and after-hours, swipeable when there are many candles. The app builds 4-hour candles from hourly candles. The line is still available.
- 🌙 Nasdaq now trades almost around the clock (23/5, overnight session 9 pm–4 am New York time). For US stocks, 15m, 1h and 4h show the overnight session as hollow candles (Nasdaq minute prices, no volume). The app remembers every night it has loaded once.
- 🎲 Options market on the detail page of US stocks, US ETFs, BTC and ETH (for turbos and knock-outs the underlying): calls vs. puts by open contracts, put/call ratio, max pain, expected move until the next expiry and the strikes with the most calls and puts – public data from Nasdaq or Deribit, only on demand.

## 0.98 – 6 Dec 2026 – Trade chart in the profit calendar, credits reorganised
- 📈 Profit calendar: tap a day → “📈 Chart” next to each sale shows the whole trade with ▲ entry and ▼ exit, candles and volume. With trade times (Trade Republic export) from 1 hour before to 1 hour after in 5-minute candles, time window selectable. Trades imported earlier get their time the next time you read in the export.
- 💜 Credits reorganised: team, inspiration, useful websites, third-party components & data, support.
- 🧾 Tax overview: clearly marked as an approximate overview without guarantee.

## 0.97 – 6 Dec 2026 – Small code clean-up
- 🧹 Small code clean-up, otherwise like 0.96.

## 0.96 – 6 Dec 2026 – Useful websites for research
- 🔎 New: “Useful websites” for your own research – heatmaps, Fear & Greed, prices, dates, key figures, ETFs and regulatory filings. Found under More, in Settings and in the credits.
- ⭐ Shoutout to stocknest.app: compare stocks, DCF valuation and screener – free, no login.

## 0.95 – 5 Dec 2026 – Bug fix: underlying and leverage for all leveraged products
- 🎯 Leveraged products now show the underlying even when Trade Republic doesn't provide it – taken from the Onvista name (e.g. “Space Exploration Technologies Long 48.85 $”), in the list, heatmap and detail page. Turbos that arrived as “certificate” are now correctly called “knock-out”.
- 📐 Detail page of a leveraged product: “Leverage at purchase” (with purchase date) and “Leverage today” are shown at the top. If Onvista doesn't know the ratio, it is derived from price and distance (marked with *).
- ✎ Under “Product details” you can enter the underlying's name by hand (e.g. “SpaceX”) – it then takes priority over everything else.

## 0.94 – 5 Dec 2026 – Bug fix: leveraged products with underlying and purchase leverage, note charts up to date
- 🎯 Trade Republic leveraged products now show the underlying in the name (e.g. “NVIDIA Long 105.5 $”) and the leverage at purchase – calculated exactly from knock-out, ratio (Onvista), your cost basis and the exchange rate on the purchase day. Next to it: today's leverage.
- 🔄 Notes: “Update prices” now also refreshes saved calculations and note charts – current price and the candles of the chosen period with high and low. If the price source misses a day, it is filled from hourly prices (e.g. the Bitcoin drop on 4 Dec).
- 🐞 Error log: “Image saved” is no longer reported as an error (was counted as DK-99).

## 0.93 – 4 Dec 2026 – Position chart “My trade”: entry, knock-out, your own exit points
- 📍 Position chart “My trade” in every position: prices from the entry of the current trade (day trading: old, closed rounds don't count), ▲ buy and ▼ sell on the exact day, average cost and break-even as lines, high/low in the period.
- 🎯 Leveraged products (e.g. a turbo on NVIDIA): chart of the underlying with knock-out barrier and break-even.
- 👆 Tapping the chart sets your own exit points (target, partial sale, stop) – with profit/loss at that price and reward : risk. Save as alerts (also in the background, for certificates on the underlying) and share as image or text.

## 0.92 – 4 Dec 2026 – Bug fix: cash after IPO subscription, calendar total
- 💶 Trade Republic import: shares from a subscription (IPO) are now booked correctly – the prepayment and the refund are no longer a withdrawal and a deposit but the purchase itself. The cash balance is now right (it was deducted twice before). Subscriptions already imported are repaired automatically when opening.
- 🎯 Profit calendar: hit rate, profit and loss days also over the whole history (“total”), not only for the month.
- 👆 Profit calendar: tap a day to see which sale makes it up (units, price, cost basis, costs). Open purchases – e.g. a running certificate – only count once they are sold.

## 0.91 – 3 Dec 2026 – Security update / hotfix: prices as at your broker
- 🛡️ Security update / hotfix: prices now come from your broker's exchange – default LS Exchange (Trade Republic, trading until 11 pm), bid price as at the broker. Until now they came via Yahoo from Xetra or Frankfurt, so “since purchase” was sometimes several percentage points off (up to 4.5 in testing). Choose another exchange under Import → Load from the internet (gettex, Tradegate, Xetra or Yahoo as before).
- 🔔 Background alerts check with the same exchange price as the app – price levels, zones and % alerts no longer trigger on a different price.
- 🎯 Trade Republic import: turbos and knock-outs (e.g. “Long 105,5 $”) are recognised as leveraged products and get the issuer's bid – already imported ones are switched on the next update.
- ℹ️ The position detail now shows where the price comes from (exchange, bid/last price, time).
- 🔊 Alerts with their own sound: besides the sound per asset, each single alert can now get its own sound (e.g. stop different from target). Assets without a Yahoo ticker but with an ISIN (price from the exchange) are now also checked in the background – with sound.
- 🔌 Broker connections (read only) for Trading 212, Kraken, Binance, Bitpanda and Alpaca: paste a key – the app recognises from its format which broker it belongs to and shows what it provides. At the push of a button, units and cash at the broker are compared with the app. No trading, no withdrawals, nothing is booked.

## 0.90 – 1 Dec 2026 – Savings plans, stock split, chart levels, tablet
- 🎯 Bought leveraged products (knock-out, turbo, mini future): the price is now the issuer's bid (Onvista), plus leverage, knock-out with distance, underlying, ratio and calculated value. Break-even including fees as a price of the underlying and the move needed in %. Pre-market and after hours: calculated certificate value, P/L and whether break-even is already reached. All details can be corrected by hand.
- ⚡ Ad hoc in English: with the app in English, ad hoc announcements are also searched in English sources – the same announcement still arrives only once.
- ✂️ Stock split as a booking type: enter the ratio (e.g. 4:1 or 1:10) – the number of shares is converted on the split day, the cost basis stays the same.
- 🔁 Savings plans: create them under More → Bookings (rate, day of month). Each execution arrives as a suggestion and is only booked after you confirm it with the price. The broker export replaces it later automatically.
- 🐞 Error notice: if there were technical errors since last time, the overview shows a notice with “View report”. Nothing is ever sent automatically.
- 📐 Chart levels suggestion: in the detail of a stock or ETF the app calculates support, resistance and moving averages from the one-year chart – only levels, no forecast.
- 📱 Tablet, foldable and landscape: wider view on large screens, compact bar in landscape, freely resizable window without restarting the app.
- 🖥️ Desktop: update with one command (aktualisieren.sh or aktualisieren.ps1 in the desktop folder).

## 0.89 – 1 Dec 2026 – Calculator currencies, Binance, ad hoc
- 💱 Calculators in Swiss franc, pound, Canadian dollar and USDT: now use their own symbol and their own rate to the euro instead of working as dollar.
- 📥 Binance import: buys and sells against USDT/USDC can be converted to euros with one tap (daily rate of the trading day, only on request).
- ⚡ Ad hoc announcements: at most 3 per check, the rest arrives as one summary. The same announcement from two sources arrives only once.
- 🔔 Ad hoc subscription: holdings without a ticker show “search ticker first” instead of a tick box that never reports anything.
- 🧮 Leverage calculator: the slider shows 1.01 instead of 1 – the value that is actually used.

## 0.88 – 1 Dec 2026 – Bug fixes
- 🌍 Dividend month correct in English: the dividend calendar now translates the month in every month (“Dividends December” instead of a German rest).
- 📰 News from all your own portfolios: news and ad-hoc subscriptions now use holdings from all your own portfolios, not just the open one. Watched portfolios stay out (except the open one).

## 0.87 – 24 Nov 2026 – Bug fixes
- 🔢 Calculators: values from a position are no longer taken over ×1000 in English, average cost and price keep all digits (also DOGE, SHIB); “0.005” stays 0.005.
- 🙈 “Hide amounts”: stake, max. loss and order fee in the leverage calculator are masked, prices in the tiles follow “hide prices”; leverage notes now store only prices and percentages.
- 🔔 Notifications: watched portfolios no longer trigger alerts, no duplicate alerts after clean-up, tiny prices with enough digits, alarm sounds stay correct.
- 📞 Emergency and helpline numbers open the phone dialer.
- 🧮 Leverage calculator remembers spot/leverage again after a restart.
- 🖥️ Desktop: PIN brake also applies when removing the lock, locking only with a valid session.
- 🌍 English: footer in the leverage calculator (spot, certificate in another currency) translated.
- 📱 Phone: sound picker and comparison table no longer break names in the middle of a word.

## 0.86 – 23 Nov 2026 – Text corrections
- 🧹 Minor text corrections in “What's new” and in the credits.

## 0.85 – 23 Nov 2026 – Crypto pair, spot choice, news without spam, ad hoc announcements
- 🪙 Leverage calculator: choose “Leverage & derivatives” or “Spot (no leverage)” right at the top – now also spot directly at your broker (stock, ETF, crypto). Your choice is kept for new calculations.
- 💱 Choose the crypto pair: after searching, tap e.g. XRP/EUR, XRP/USD or XRP/CHF – price, chart and calculator currency follow the pair.
- 🔔 News notifications without spam: switch them on/off right on the News page, for your own portfolio only or with the watchlist, at most 1–10 notifications per check, the rest as one summary.
- ⚡ Ad hoc announcements: subscribe per holding under News. “Load news” then searches for them separately, and with notifications your phone also alerts you in the background. New filter “⚡ Ad hoc”.

## 0.84 – 23 Nov 2026 – Chart without leverage, Onvista link, news filters, desktop security
- **Leverage calculator:** price chart also without entry/leverage; KO products with at least leverage 1.01 (with leverage 1 the knock-out was at 0).
- **Certificate finder:** “Onvista ↗” link to the data sheet for every result.
- **News:** filters “My portfolio” and “Watched”; market sentiment now sits with the news.
- **Desktop (security):** PIN wrapper with scrypt (old ones are converted on unlock), home network only with an app PIN and a separate session per browser, own RSS sources only to public https addresses, tighter limits for requests and backup files. After the correct PIN the app opens right away (before only after reloading).

## 0.83 – 23 Nov 2026 – Check for update
- **🔄 Check for update:** under *More → About the app*, the app asks GitHub for the newest version only when you press the button (one fixed address, respects “internet off”). If a newer version exists, it shows how to update: on the phone via Obtainium or the new APK, on the PC in the `desktop` folder with `git pull` or a new ZIP and `docker compose up -d --build` – your data is kept. Nothing is installed automatically.
- **Privacy page:** “Report a bug” points to the Discord ticket.

## 0.81 – 23 Nov 2026 – Contact only via Discord ticket
- **🎫 Discord ticket only:** questions, bugs and wishes exclusively via a ticket on our Discord server. The app no longer opens e-mail (also blocked technically). Please report security issues confidentially via ticket or privately on GitHub (*Security → Report a vulnerability*).

## 0.80 – 23 Nov 2026 – Tranches: buy now or wait for a limit? · Alarm sounds per asset
- **🔊 Alarm sounds per asset:** under *Watchlist → Alarms* every asset with a ticker can get its own sound (8 self-made sounds: two-tone high/low, triple beep, bell, rising, falling, knocking, short siren) – saved and playable in advance. On Android every sound has its own notification channel; if several assets trigger at once, the sounds come one after another (about 2 s apart), so you can tell by ear which asset is calling. No new permission needed.
- **⚖️ Choose the buy price:** in the tranche calculator *market price* (as before) or *own price (limit order)*. A (fixed budget) and B (target entry) use the chosen buy price; value and profit stay at the current price.
- **New comparison “Buy now or wait for a limit?”:** scenario A (now at the current price) and B (your limit) side by side, optionally with a 2nd tranche at a lower limit – per scenario additional capital, new position, total invested, new average and change. Plus the average difference, more units for the same money and the capital needed to reach the target average (now vs. limit) and a bar chart. Note: a limit only fills if the price falls there.

## 0.79 – 23 Nov 2026 – AI only visible on request
- **✨ AI hidden by default:** without the switch there is no AI button in the bottom bar and no AI tile under *More* – nothing is ever sent. Switch it on under *Settings → Add-on modules → AI summary*, then “AI” appears in the bottom bar. If you already had AI on, it stays on.

## 0.78 – 23 Nov 2026 – Crypto market, Binance import, dollar display
- **📊 Crypto market in the detail view:** for crypto assets, at the tap of a button: long/short (share of accounts) and open interest from Kraken Futures and Binance Futures, funding from Kraken – public market data without an account, then saved offline.
- **📐 Fibonacci from the 4h chart:** last high and low of the past 20 days (Kraken, spot against euro), lines at 23.6 / 38.2 / 50 / 61.8 / 78.6 % in the chart. Plus **suggested levels – you decide:** pivot (24 h), R1/S1, next support and next resistance. Calculated values, not a signal.
- **📥 Binance import:** trade history (new and old format), spot against euro only; other pairs are visibly skipped, fees in BNB kept as a note. To try it without an account: `testdaten/einzelne_beispiele/25a_binance_handelsverlauf.csv` and `25b_binance_alt.csv`.
- **💵 Portfolio display in US dollars (settings):** values, gains and prices optionally in dollars – display only, calculations and storage stay in euro (EUR/USD rate from the last update). The calculators keep their own currency.
- **🌡️ Market mood:** link to the CNN Fear & Greed Index for stocks (CNN does not allow apps to fetch it, so only the link).
- **🖥️ Desktop (Docker):** note that images and exports end up in the browser's download folder; reachable on your home network or via your own VPN with a `.env` file (never 0.0.0.0, no router port).

## 0.77 – 23 Nov 2026 – Spot, new exchanges, hide amounts in the chart
- **🪙 Spot without leverage:** Kraken, Bitvavo, Binance and Bitunix. No knock-out, buying only; fee per side as a default (lowest tier, as of 23 Nov 2026) and editable. This lets you calculate e.g. BTC/CAD.
- **📈 New perps:** Binance Futures (USDⓈ-M) and Bitunix Futures, maintenance margin and fee as editable defaults with a “check with your broker” note.
- **💱 Currency in the leverage calculator:** EUR, USD, CAD, CHF, GBP, USDT, USDC for stake, profit and loss. The search suggests the currency of the result.
- **👁️ Hide amounts:** now also applies to the second line in the chart (grey dots instead of euros) and to the quantity. Percentages stay visible.
- **🕘 Time axis:** four dates below the chart, high and low as a dot with date; the text says “high … on …, low … on …” (also in the position chart).
- **🕯️ Candles with volume:** the chart shows candles (wicks) with volume below; new week view **1W** (hourly candles), 5Y with years, 6M/1Y with months. Price scale on the left, entry can be dragged like SL and TP.
- **💱 Calculator currency (settings):** EUR, USD, CAD, CHF, GBP, USDT as default for all calculators; still switchable in each calculator. The portfolio stays in euro.
- **🙈 Hide amounts + prices:** the leverage chart then also hides the prices (marks, scale, high/low) – only percentages remain.

## 0.76 – 22 Nov 2026 – Scam warning
- **⚠️ Beware of scammers:** a clear notice under *Report a bug* and *Security & backup*: the team never asks for your seed phrase (recovery words), passwords, PIN, two-factor codes or ID photos and never contacts you first – contact only through the Discord server (ticket). The “Please do NOT send” list now also names the seed phrase.

## 0.75 – 22 Nov 2026 – Calendar: distributions, interest, staking
- **📅 Calendar:** distributions of ETFs/funds are shown as “distribution”, plus new **interest** on your account (🏦) and **staking/reward income** (🪙, crypto, units) on the day it is credited. The euro totals “dividends” stay as before.

## 0.74 – 22 Nov 2026 – Discount certificate
- **🎯 Discount certificate** in the derivatives calculator: underlying price, cap, price per certificate, ratio, expiry. Result at expiry: discount in %, break-even (downside buffer), maximum return (sideways return) in € and %, result at take profit, time to expiry; chart with cap and break-even.
- **Mini future explained:** no expiry, can be sold at the current price at any time – unlike a future with a fixed expiry date.

## 0.73 – 22 Nov 2026 – Search by type, options and more derivatives
- **🔎 Search the underlying by type:** All · Index · Share · ETF · Crypto · Commodity at the top. The main indices (Nasdaq 100, Nasdaq Composite, S&P 500, DAX 40, Euro Stoxx 50 …) and commodities (gold, silver, oil, natural gas, copper) appear clearly named at the top. Every result shows its type.
- **🎯 Product types re-ordered:** knock-out certificate/turbo first (a new calculator starts with it), then mini future, factor certificate, perps – products without expiry first, then warrant, option and future (with expiry). Old notes stay unchanged.
- **📐 Warrants and options (buying):** call or put, strike, price or premium, ratio or contract size, expiry. Result at expiry (intrinsic value): break-even, result at take profit in € and %, maximum loss = premium + fees, time to expiry, chart with strike and break-even. Time value before expiry is honestly stated as not calculated.
- **Factor certificate** (simplified, with a note on the daily reset and path dependency) and **future** (with expiry, enter margin and fees yourself).

## 0.72 – 22 Nov 2026 – Cleaned up for release
- Same features as 0.71. Internal backup copies are no longer inside the app package, texts and comments cleaned up.

## 0.71 – 22 Nov 2026 – Period in the position chart too
- **📈 Position size calculator:** pick a security under “check volatility” and the position chart gets the same 1M · 3M · 6M · 1Y · 5Y buttons as the leverage chart, with date range, high and low below. The volatility calculation stays on weekly prices.

## 0.70 – 22 Nov 2026 – Leverage chart with period, image is saved
- **📈 Period in the leverage chart:** buttons 1M · 3M · 6M · 1Y · 5Y. Up to 1 year daily prices, 5 years weekly prices – loaded only on tap. Below the chart: date range, high and low of the period (for support zones). Offline the saved weekly prices stay, and the text says so.
- **📷 Share as image also saves:** the PNG is also stored in **Pictures › Depot-Kompass** (Android 10+, no permission) – handy on Android systems whose share menu has no “save to files”.
- **🎫 Contact via Discord ticket:** contact, bug reports and the error log point to a ticket on our Discord (“copy error codes” instead of e-mail).
- **Position size calculator:** “stop” is now called stop-loss.

## 0.69 – 22 Nov 2026 – New leverage calculator: stop-loss from max. loss, certificate finder
- **🎯 Stop-loss from your max. loss:** enter the stake (what the certificates cost) and the max. loss in euros – the calculator works out the matching stop-loss price, draws it and compares 1×, 1.5× and 2× (e.g. 50 / 75 / 100 €). Example: Bitcoin 42,000, leverage 5, €500, max. €50 → stop-loss 41,160 (−2 %). If an entered stop-loss does not fit the max. loss, you get a notice with “apply”.
- **Certificates calculated like the real thing:** value per certificate = (price − strike) × ratio; leverage from the **strike**. New: strike, price per certificate (ask), ratio, spread, order fee in €, financing % p.a. with holding period, **quantity** (whole certificates). Mini future: knock-out barrier separate from the strike, residual value after knock-out.
- **“Stop” is now stop-loss, “target” take-profit.** Tiles: entry, leverage, stop-loss, take-profit, knock-out, profit and loss **in euros and percent**, reward : risk, quantity, costs.
- **Chart:** at every mark underlying % and product % with euros – updates at once when the leverage changes. Stop-loss and take-profit can be dragged with your finger.
- **🔍 Certificate finder:** choose a broker (Trade Republic, Scalable, Smartbroker+, comdirect …), long/short, target leverage ± range – real knock-outs or mini futures from Onvista with WKN/ISIN, issuer, leverage, knock-out, strike, bid/ask. “apply” fills the calculator, “copy WKN” for your broker's search. Only on tap, cached for 10 minutes.
- **📷 Share as image:** chart, tiles, entry condition and note as PNG – in the calculator and in every saved analysis. New field **entry condition** (e.g. “only once a bottom is in sight”).
- **Notes:** calculators as tabs at the top (📝 notes · ⚖️ position size · 📉 tranches · 💰 taking profits · 🎯 derivatives), saved notes always below. Knock-out terms explained in more detail.
- **↔️ Move a position to another portfolio** (in the position) and move loose documents. Export ZIP: watched portfolios in their own folder.
- **📥 Import a watchlist:** paste a list, CSV/text/HTML file or “add all holdings of a portfolio to the watchlist”.
- **HTML import:** saved bank/broker pages – the largest table is read.
- **⚖️ Position size calculator with leverage:** stake (margin), knock-out approx., loss and profit in € and % (of the stake), warning when the knock-out comes before the stop-loss.
- **📉 Plan several tranches:** up to 5 entries with price and amount – average cost, total position, total capital, profit/loss now and at target.
- **Chart: current price** as a line with “to entry x %” – also on the image.
- **🎯 Leveraged products** straight from every position and watchlist item (calculator and finder prefilled).
- **Portfolio type** per portfolio: long-term, swing trading, day trading, private assets.
- **Read an old portfolio summary (HTML):** holdings with quantity, ticker, account and ISIN – or all items as a watchlist.
- Desktop (Docker): certificate finder, market mood, share image (download) and copy now work there too.

## 0.68 – 20 Nov 2026 – Derivatives: knock-out, mini future, perp
- **🎯 New “Derivatives” tab** under Notes: the leverage calculator with chart, now with **underlying search** (name, ISIN, WKN) – the current price is taken as entry and the price history appears in the chart (e.g. Bitcoin 57,000 at 3× → knock-out 38,000).
- **Product types** clearly labelled: knock-out certificate, mini future (open end), perp – Kraken Futures (EU retail at most 10×, warning above), perp – Hyperliquid, custom values.
- **Knock-out per product sheet:** for certificates and mini futures you can enter the product WKN/ISIN and the issuer's real knock-out – the calculator uses it and derives the leverage when the leverage field is empty.
- **New asset types** in transactions and watchlist: knock-out, mini future, perp (knock-outs and mini futures get prices via Onvista like certificates).

## 0.67 – 20 Nov 2026 – Broker fees in the position size calculator
- **⚖️ Choose your broker:** In the position size calculator under “include fees”, pick a broker – fixed fees in euros per order are included automatically: Trade Republic €1; Smartbroker+ via gettex: stocks/ETF €0 from €500 (otherwise €1), certificates UniCredit €0 from €500 (otherwise €4), Goldman Sachs €2 from €500 (otherwise €4), other issuers €4. A notice appears below €500. Your own fee in % still works. Exchange fees and spread are not included.
- **⚖️ Set position size:** Besides “loss in €” and “loss in %” there is now “set position size” (e.g. €250 or €500) – the calculator shows the loss at the stop including fees.
- **✨ What's new:** After every update a card with the news appears once at the top of the overview (if you skipped versions, everything since the last one you saw).

## 0.66 – 20 Nov 2026 – Market sentiment & help
- **🌡️ Market sentiment on the overview:** matching your portfolio – crypto with the Crypto Fear & Greed Index (alternative.me), stocks with the VIX (official Cboe volatility index, “fear gauge”). Loads only when you tap, then saved offline. Note: many see fear as a sell signal – yet that is often where the opportunities are; greed is more of a warning sign. Not investment advice.
- **💜 When things get hard:** help contacts (TelefonSeelsorge in Germany 0800 111 0 111 · 0800 111 0 222 · 116 123, free, anonymous, around the clock; emergency 112) at the bottom of “More” and in market sentiment when fear is extreme.

## 0.65 – 19 Nov 2026 – Position size relative to your whole portfolio
- **⚖️ Share of total portfolio:** The position size calculator now automatically shows what percentage of your entire portfolio (all your own portfolios incl. cash) the planned position would be – no need to enter your capital. From 20 % a concentration-risk notice appears. Calculation only, not investment advice.
- Find it under Notes → ⚖️ Position size calculator or directly in any position via “⚖️ Position size”.

## 0.64 – 18 Nov 2026 – earnings results & notification history
- **📊 Earnings result as a notification:** on the earnings day and up to 4 days after, the app checks whether the results are out and reports earnings per share against the estimate, e.g. "Results are out: EPS 2.61 · expected 2.49 · beat (+4.8 %)". Applies to holdings and watchlist values with an earnings date; own switch "Earnings result".
- **🕘 Notification history:** under ⚙️ → More → 🔔 you find every alert of the last 90 days, including dismissed ones – with time, value and text. Plus a **check log**: when Android last checked, how many values and how many alerts. Stored encrypted on the phone only, with "Delete history".
- **Check more often:** interval now from **1 hour** (previously from 6). New: **move since the last check** (e.g. from 3 %) – in addition to the move since the previous close. Honest note stays: Android decides the exact time itself.
- **Watchlist earnings in the calendar:** dates and results of watchlist values now appear in the calendar marked "Watchlist" (previously only holdings); tap to see the result.
- Not included yet: summary of the earnings call (needs a source for the transcript – being checked).

## 0.63 – 17 Nov 2026 – security update
- **Lock screen:** notifications no longer show any content on a locked phone (no names, prices or marks) – only "New notice – unlock to view".
- **Stronger passwords:** backup password now at least 14 characters, sharing a portfolio at least 12 – with letters and numbers, no repetitions. The ZIP export requires a backup password of at least 14 characters because the ZIP format derives its key only weakly.
- **Crafted files:** files over 50 MB are not read; overlong lines and fields in CSV files are truncated (a crafted file could previously freeze the app for seconds); PDFs have a total decompression limit.
- **CSV export:** text that would run as a formula in Excel/LibreOffice (=, +, -, @) is neutralised.
- **Verified:** a new automated attack test injects HTML into every field (portfolios, securities, notes, watchlist, alerts, news, AI answers, physical assets) and checks every page – foreign text never turns into HTML. Plus a test with broken and crafted files.
- New: `SECURITY.md` – how to report vulnerabilities privately.

## 0.62 – 17 Nov 2026
- **🔔 Alerts as their own tab in the watchlist** (Watchlist → “🔔 Alerts”): any number of alerts per asset, each with its own name – e.g. “buy zone”, “stop”, “target 1”, “top-up 2”. Four types: **price falls below**, **price rises above**, **zone from–to** (notifies as soon as the price enters the zone) and **move in %** since set (e.g. −10 %). Assets from the watchlist and all your own portfolios can be chosen.
- The list shows price, distance (“−4.6 % to go”) and “reached” for each alert; each can be switched on and off. Every watchlist entry and every position lists its alerts with “+ Alert for this asset”.
- Previous buy/sell marks and “alert below/above” from 0.61 are turned into named alerts automatically; the old fields are gone.
- Notification with the alert's name (“🔔 Rheinmetall – buy zone”). Android still only checks every few hours; assets without a Yahoo ticker are only checked by the app.
- **Share and paste alerts** as plain text (deliberately unencrypted, only asset, ticker, name and price marks – no amounts): “📤 Share all” or single in the alert, “📥 Paste alerts” in the tab. One line per alert, e.g. `Bitcoin | BTC-EUR | Kaufzone | zone 54.000 bis 56.000`. Missing assets are added to the watchlist automatically, duplicates are detected.
- Credits: “no Google Play services, no trackers – Google News and Gemini only on request” (previously the misleading “no Google services”).

## 0.61 – 17 Nov 2026
- **🔔 Price alerts as notifications:** buy and sell marks from the watchlist now also notify you on your phone when the price reaches them – not only the next time you open the app. New on every position: **alert below / alert above** (e.g. a stop, top-up or target mark). Prices in dollars, pounds etc. are converted to euros as in the app. Each mark notifies once and is armed again as soon as the price has left it.
- Separate switch “Price alerts (marks)” under ⚙️ → More → 🔔 Notifications. Honest note: Android only checks in the background every few hours – no second-by-second alarm like in a trading app.

## 0.60 – 17 Nov 2026
- **Notifications work again:** the new error log showed the cause – Android requires the permission "view network state" (ACCESS_NETWORK_STATE) for the background check "only with internet". It was missing; now it is declared (normal permission, no prompt, only reads "network yes/no").
- The error log recognises missing permissions as its own error code (DK-09).
- Position list: percentage, amount and "break-even" are cleanly separated again (they ran together with large fonts).

## 0.59 – 17 Nov 2026
- **Note from −35 %:** from about −35 % it takes more than +54 % to get back to zero. The break-even card then explains that some people close the position and reopen if needed to limit the loss – with a note on offsetting losses. No recommendation.
- **Credits: new section "💡 Inspiration"** – thanks to r/mauerstrassenwetten and Claude (Anthropic) as source of inspiration and coding helper.
- **🐞 Error log** (More → Error log): collects technical errors – notifications, crashes, script errors, error messages –, groups identical errors, shows error codes (DK-01 … DK-99) with known causes and sends them by e-mail on request – you see the mail first. Runs fully locally, no amounts (numbers are replaced by #), stays on your phone until you share it.
- **Notifications after "Refresh":** the background check was re-registered with Android on every save – Android limits that. Now only when something changes; a rejection by Android is detected and logged.
- **Desktop version (Docker):** now shows the same version number as the app automatically; step-by-step guide for Windows and macOS.

## 0.58 – 17 Nov 2026
- **German tax dates in the calendar** (no guarantee, can be switched off in settings): advance lump sum in early January, tax return deadline 31 July, check tax exemption order 1 Dec, request loss certificate by 15 Dec.
- **Note for large losses:** from −50 % the break-even card explains that realised losses can be offset against gains for tax purposes – calculation and note only, no recommendation.
- **Notifications:** if setup fails, the app now shows the reason. A damaged key in Android's key store is recreated automatically. New button "Open Android settings" if the phone blocks notifications, and a note if the background check is not scheduled.

## 0.57 – 17 Nov 2026
- **Leverage calculator shows the real knock-out:** at 10× the liquidation is not 10 % away but closer because of maintenance margin and fees (about 7.6–7.7 % on Kraken Futures). The calculator deducts both and shows "−7.59 % instead of −10 %". Profit and loss at stop and target are now after fees.
- **Choose your broker:** Kraken Futures (EU), Hyperliquid, knock-out certificate (Trade Republic, Scalable, Smartbroker …) or custom values for maintenance margin and fee. Warning if a leverage would eat the whole stake right away.

## 0.56 – 17 Nov 2026
- The average-down calculator is now called **"Buy in tranches"** – for a relaxed average price. All texts, buttons and explanations adjusted.

## 0.55 – 17 Nov 2026
- **Break-even always visible:** every position in the list shows "to break-even +X %" (in the red) or "buffer −X %" (in profit), after fees. Inside the position: its own figure plus a worked example – what it takes to get back to zero (with target price), or what a 20 % pullback means for you – and the table "loss and required rise" (−50 % needs +100 %). Only arithmetic, no recommendation.
- **Better search:** ISIN and WKN are now resolved via Onvista and end up at the Xetra or Frankfurt listing in euros – previously often London/Milan in dollars or pounds. Xetra-Gold, iShares Core DAX, ETCs (via Stuttgart) and stocks by WKN are now found. The watchlist results show the euro listing first; wrong hits by WKN on foreign exchanges are excluded. Tested with 53 real ETFs, ETCs and stocks.
- **Crypto without a euro pair** (e.g. NEAR, HYPE, SUI) now gets a price via the dollar listing, converted to euros.

## 0.54 – 16 Nov 2026
- English: percentages in the calculator charts without a stray dot ("+100 %" instead of "+100. %").
- Store images and store texts brought up to date.

## 0.53 – 16 Nov 2026
- **Update button at the top:** "Update prices & data" now sits as 🔄 next to the settings button (⚙️) – reachable from every page. The button under Import stays.
- **Dollar in the calculators:** position size, average-down and take-profit can be switched to dollars. With the rate "1 € = … $" (remembered on "update prices" or entered by hand) the main figures are also shown in euros.
- **In short:** a fold-out explanation in each of the four calculators, a legend on the notes page and an explanation of buy and sell marks in the watchlist.

## 0.52 – 16 Nov 2026
- **Save calculator plans as notes:** position size, average-down and take-profit now have "save as note (with chart)". The note shows chart and figures and can be reopened with "open and edit in calculator".
- Position size and take profit show a chart with marks (entry, stop, target, or cost basis and selling steps).
- **Key status light:** after saving an API key the app checks it – 🟢 valid, 🔴 invalid or wrong row, 🟡 cannot be checked. Swapped keys are recognised by their format even without internet.

## 0.51 – 16 Nov 2026
- **Take profit by amount:** instead of a percentage you enter how many euros you want to take out. The calculator shows the number of units, the profit in it and what keeps running. Button "use cost basis as amount"; for stocks also the figure for whole units. Share in % is still possible.

## 0.50 – 16 Nov 2026
- **Position size calculator:** entry, stop and maximum loss (in € or % of capital) give the number of units and the position size. Table "same risk, different stop distance", reward-to-risk ratio, long/short, hint on the typical weekly move.
- **Take-profit calculator:** sell only a part, in up to four steps – proceeds and profit per step, rest, "cost basis back" and down to which price the rest is covered.
- **Average-down calculator:** new cost basis for a fixed budget, budget needed for a target cost basis, exit scenarios with break-even, "take out the cost basis" with a runner. Optional fees, warning for a disproportionately large top-up. Pure what-if – the saved position is never changed.

## 0.49 – 15 Nov 2026
- **Screenshot import for all brokers:** order screenshots from Scalable Capital, Smartbroker+, Revolut, Kraken, Bitvavo, OKX and others are recognised (buy/sell, name, ISIN, quantity, price, fee, amount, date) – offline, with a cross-check. Trade Republic as before.
- **Securities statements as PDF** (one statement per buy/sell): Scalable Capital (incl. savings plans), Smartbroker+ / DAB BNP Paribas (with taxes), Trade Republic, Revolut and older Baader Bank statements – go into the right portfolio, cross-checked against the final amount.
- More robust text recognition: "O" instead of "0" in ISINs is corrected via the check digit, English numbers like "€60,000.00" are read correctly.

## 0.48 – 15 Nov 2026
- **Credits & support** as its own page (⚙️ → More, below "Report a bug") instead of in the middle of "About the app".
- Analyst firm ratings shown in German in the German version (e.g. "Übergewichten" instead of "Overweight").

## 0.47 – 15 Nov 2026
- **Analysts:** new card in a security's detail view with average price target, median, range, distance to the current price, number of analysts, consensus and buy/hold/sell distribution – plus the latest ratings by analyst firms with old and new price target (source Yahoo Finance, loaded with "Update prices & data").
- **AI:** new question "Analysts & price targets"; analyst data is included in all single-security questions.
- **Backups are now called `.dksafe`.** Older backups are recognised by their content and can still be restored.
- **New signing key** (publisher "Depot-Kompass"): the app has to be reinstalled once – create a backup first, uninstall the old app, install the new one, restore the backup.
- Internal names unified; "About the app" only names Depot-Kompass.
- **Share a portfolio encrypted** (✏️ Edit portfolio → 🔐): a single portfolio as `.dksafe` with its own password – via the share menu or saved as a file. Included: securities, transactions, cash; no notes, originals or keys.
- **Import a shared portfolio:** it is added as a new (observed) portfolio or deliberately replaces an existing one – all other data stays unchanged.
- **"Share → Depot-Kompass":** send backups, screenshots, PDFs and CSV files from any app straight to Depot-Kompass – they go into the normal import (with an active PIN only after unlocking).

## 0.46 – 15 Nov 2026
- **AI as a chat:** a real conversation with answer window and **follow-up questions**; conversations stay encrypted on the phone (history, at most 30, deletable one by one), can be saved as a note.
- **Four AI providers with your own key:** OpenRouter (free models too), **Anthropic (Claude)**, **OpenAI (ChatGPT)**, **Google (Gemini)** – model list per provider. A Claude/ChatGPT subscription cannot be connected, only API keys.
- **"Examples" tab** with ready-made questions, e.g. "Analyse earnings" ("The Nvidia earnings are out – analyse them fully"), "Opportunities & risks of a security", "Put headlines in context", plus quick questions.
- **Earnings in the AI:** single-security questions include public quarterly figures (EPS vs. estimate, revenue and profit per quarter, P/E, dates, headlines).
- **New master prompt:** a personal stock analyst who takes a clear, reasoned position (scenarios, opportunities, risks) instead of dodging – the decision stays with you.
- **Positions:** notice when prices are missing or older than 24 hours, with "Allow internet" and "API keys" buttons.
- **Donation addresses** (Bitcoin, Monero, Ethereum, Solana, Tron, Stellar, Hyperliquid) with copy button and "only send on the network named".
- Backup note no longer names a specific password manager.
- **Notifications** (⚙️ → More → 🔔, off by default, internet only): strong price moves (threshold selectable), earnings today/tomorrow, new headlines. Android checks every few hours in the background – no server, no Google services; the list of securities is stored encrypted on the phone. New permission: notifications.
- **English:** numbers and dates in English format (1,234.56 € · 15/11/2026); the AI preview, instruction and master prompt are in English.
- **Desktop version (alpha)** for Linux, Windows and macOS via Docker: the same interface in the browser, local at 127.0.0.1, encrypted, `.dksafe` interchangeable.
- **Test data folder** to try the app without your own broker (6 brokers, 2 years, all invented).
- Note "Community server on Discord – coming soon".

## 0.45 – 14 Nov 2026
- **New name: Depot-Kompass.**
- **New package name `app.depotkompass`:** the app has to be reinstalled once. Create a `.dksafe` backup or the ZIP export in the old version first and restore it in the new app – old backups and exports are still recognised.
- **Credits:** all third-party components used (Tesseract OCR, Apache-2.0) and data sources (Yahoo Finance, Onvista, Google News, OpenRouter).
- **Support:** section for anonymous donations with a copy button (addresses follow with the release).
- English translation for credits and support.
- Security review before publishing: no keys, passwords or keystores in the code or history; ignore list (.gitignore) extended.
- Preparation for F-Droid and IzzyOnDroid: store texts, icon and screenshots in German and English; no Google or Play services.
- README in German and English.

## 0.44 – 13 Nov 2026
- **Keep originals:** every imported file (CSV, PDF, screenshot) stays in the app (encrypted with the app PIN); "Re-import from original".
- **Export everything as an encrypted ZIP** (AES-256, backup password): data + all originals sorted by portfolio – open on a PC with 7-Zip; restore in the app.

## 0.43 – 13 Nov 2026
- Long/short detected for certificates (name, screenshot, Onvista) and selectable in the position.
- Calendar: tap earnings → result per share (actual/expected, surprise) with "Update"; past dates stay visible.
- Bug fixed: certificates turned into "stock" when editing the position.

## 0.42 – 13 Nov 2026
- **Read screenshots:** choose a screenshot of an executed Trade Republic order (buy/sell) – text recognition runs entirely on the phone, without internet. Cross-check quantity × price ± costs = total.
- The full export later replaces the screenshot bookings automatically (no duplicates).
- **Certificates, warrants, bonds:** enter by hand with ISIN or WKN; "Update prices & data" fetches their price from Onvista.

## 0.41 – 13 Nov 2026
- Language only under ⚙️ → Settings (German by default).
- Import buttons are called "CSV or PDF file".
- **Manage imports:** ⚙️ → Bookings → Imports: move a whole import to another portfolio or undo it; move single bookings.

## 0.40 – 13 Nov 2026
- Introduction and PIN screen in English too.
- Privacy page: note about the mail button.

## 0.39 – 12 Nov 2026
- Switching back from English to German fixed (bottom bar stayed English).

## 0.38 – 11 Nov 2026
- **English** as second language (all pages, messages, prompts; the AI answers in the matching language).
- **Calendar:** buys 🛒 and sells 🏷️ per day and security, can be switched off.
- Calendar: no upcoming ex-dates for securities no longer held.
- **Fingerprint removed** – private financial data only with PIN (it caused a crash during setup).

## 0.37 – 11 Nov 2026
- ✨ AI as its own button in the bottom bar.
- Contact address and "Report a bug" by mail; "alpha" label.
- Bottom bar shortened cleanly with large font.

## 0.36 – 11 Nov 2026
- The AI only receives name, type, entry price and long/short (shares in % only on request).
- New vector logo, sharp at any size.

## 0.35 – 11 Nov 2026
- **AI questions about the portfolio:** portfolio check, positions in the red, take profits?, sell a position and rebalance, own question – preview of the text sent.
- **Switch portfolio/person** on overview, positions, calendar and AI: ‹ › or swipe.
- "About the app" with credits.

## 0.32 – 0.34 – 11 Nov 2026
- **PDF import** for statements from Trade Republic, Revolut, Smartbroker+, Scalable, Sparkasse and other banks; Kraken (account statement, monthly statement, ledger, holdings, purchase receipt).
- **Cross-check** in the preview: does the balance match the statement?
- Duplicate bookings from different exports are detected.

## 0.31 – 11 Nov 2026
- First PDF import (own reader, offline, no third-party library): Kraken account statement and PDF tables.

## 0.30 – 8 Nov 2026
- Full run: every button on every page tested automatically, calendar test.
- Calendar and "Upcoming" respect the person selection.

## 0.28 – 0.29 – 8 Nov 2026
- **Leverage and position-size calculator** with chart (entry, knock-out, stop, target), can be saved as a note.

## 0.24 – 0.27 – 8 Nov 2026
- Chart appears for every portfolio type; periods 1W to All.
- Kraken app "Activities"; transfers (e.g. challenges) as a loss.
- **Any CSV** via "Map columns", including account statements.
- **People/household**, **tax overview**, starting holdings calculated backwards.

## 0.16 – 0.23 – 7 Nov 2026
- Encryption with app PIN, encrypted backup `.dksafe`, internet can be switched off.
- Physical assets, settings (design, hide amounts), own news sources.
- Overview across all portfolios with value history.

## 0.1 – 0.15 – 7 Nov 2026
- Import Trade Republic, Scalable, Smartbroker+, Kraken, Bitvavo, OKX, holdings list.
- Several portfolios, cash, calendar (dividends, ex-dates, earnings, holding periods), positions, heatmap, watchlist, notes, news.
