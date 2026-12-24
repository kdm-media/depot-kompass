"use strict";
// ------------------------------------------------------------ 0.91: Broker-Verbindungen (NUR LESEN) - Abgleich Broker gegen App
// 0.91: Broker-Integrationen mit automatischer Erkennung, welcher Broker es ist und was er liefert.
// Grundsaetze: nur offizielle, oeffentlich dokumentierte Schnittstellen; nur Lese-Schluessel; kein Handel, keine Auszahlung.
// Schluessel liegen verschluesselt im Tresor (wie die KI-Schluessel) und gehen nur an den jeweiligen Broker - signiert wird
// in Java (Android) bzw. im Desktop-Server, die Oberflaeche sieht den Schluessel nach dem Speichern nie wieder.
// Ergebnis ist ein ABGLEICH: Stueckzahlen und Guthaben beim Broker gegen die App. Es wird nichts gebucht - so kann
// kein ausgedachter Einstand die Rechnung verfaelschen. Fehlendes kommt wie bisher ueber den Import (CSV/PDF).

const BROKER = {
  trading212: { name: "Trading 212", dienst: "brokertrading", konto: /trading ?212|t212/i, felder: ["API-Schlüssel", "API-Secret (nur bei neuen Schlüsseln)"],
    liefert: "Aktien und ETFs (Stück, Ø Kaufkurs), Guthaben", recht: "Schlüssel mit Leserechten für Portfolio und Konto" },
  kraken: { name: "Kraken", dienst: "brokerkraken", konto: /kraken/i, felder: ["API Key", "Private Key"],
    liefert: "Coins und Euro-Guthaben (Stück)", recht: "nur „Query Funds“ ankreuzen – nichts zum Handeln oder Abheben" },
  binance: { name: "Binance", dienst: "brokerbinance", konto: /binance/i, felder: ["API Key", "Secret Key"],
    liefert: "Coins und Guthaben (Stück, frei + gesperrt)", recht: "nur „Enable Reading“ – Handel und Abheben aus" },
  bitpanda: { name: "Bitpanda", dienst: "brokerbitpanda", konto: /bitpanda/i, felder: ["API-Schlüssel"],
    liefert: "Krypto, Aktien, ETFs, Metalle (Stück), Euro-Guthaben", recht: "nur Leserechte (Guthaben/Wallets)" },
  // 0.131: Bitunix Futures – offene Positionen und Guthaben, nur Anzeige (kein Abgleich: die App bucht Perps erst nach dem Schliessen)
  bitunix: { name: "Bitunix", dienst: "brokerbitunix", konto: /bitunix/i, felder: ["API Key", "Secret Key"],
    liefert: "Futures: offene und geschlossene Positionen, Guthaben in USDT", recht: "nur Lesen – Handel und Auszahlung aus" },
  alpaca: { name: "Alpaca", dienst: "brokeralpaca", konto: /alpaca/i, felder: ["Key ID", "Secret Key"],
    liefert: "US-Aktien und ETFs (Stück, Ø Kaufkurs), Guthaben in Dollar", recht: "Schlüssel aus dem Dashboard (Paper-Schlüssel beginnen mit PK)" },
};
// Bewusst ohne Verbindung - mit Grund und dem Weg, der stattdessen geht
const BROKER_OHNE = [
  ["Trade Republic", "keine offizielle Schnittstelle – Import der Transaktionen (CSV) oder Abrechnungen (PDF)"],
  ["Scalable Capital", "keine offizielle Schnittstelle – Import Broker-Transactions.csv oder PDF"],
  ["comdirect", "Schnittstelle verlangt bei jeder Anmeldung eine TAN – die App löst nie selbst eine TAN aus; Import per CSV/PDF"],
  ["Interactive Brokers", "braucht ein eigenes Gateway-Programm auf dem Rechner – Import per Flex-Query (CSV)"],
  ["Coinbase", "neue Schlüssel nur mit eigenem Signaturverfahren – Import per CSV"],
];

/** Automatische Erkennung am Aufbau der Schluessel (nichts wird dafuer gesendet). Mehrere Treffer: Reihenfolge nach Wahrscheinlichkeit. */
function brokerErkennen(key, secret) {
  const k = String(key || "").trim(), s = String(secret || "").trim(), r = [];
  const b64 = (x) => /^[A-Za-z0-9+/]+={0,2}$/.test(x);
  if (/^(AK|PK)[A-Z0-9]{14,24}$/.test(k) && s.length >= 30) r.push("alpaca");
  if (b64(k) && k.length >= 50 && k.length <= 60 && b64(s) && s.length >= 80 && s.length <= 92) r.push("kraken");
  if (/^[A-Za-z0-9]{64}$/.test(k) && /^[A-Za-z0-9]{64}$/.test(s)) r.push("binance");
  if (/^[a-f0-9]{32}$/i.test(k) && /^[a-f0-9]{32}$/i.test(s)) r.push("bitunix", "trading212");   // Aufbau nicht amtlich beschrieben -> immer bestaetigen lassen
  if (!s && k.length >= 60 && /^[A-Za-z0-9._-]+$/.test(k)) r.push("bitpanda");
  if (!r.length && k.length >= 20 && k.length <= 64 && /^[A-Za-z0-9_-]+$/.test(k) && (!s || /^[A-Za-z0-9_+/=-]{20,80}$/.test(s))) r.push("trading212");
  // Bei mehreren Treffern: Broker, zu dem es schon ein Depot gibt, nach vorn
  const namen = Object.values(S.depots || {}).map((d) => d.name || "").join(" | ");
  return r.sort((a, b) => BROKER[b].konto.test(namen) - BROKER[a].konto.test(namen));
}

const brokerEnde = (id) => { const d = BROKER[id]?.dienst; return !d ? "" : APP ? APP.schluesselEnde(d) : (localStorage.getItem("test-schluessel-" + d) || "").slice(-4); };
const brokerVerbunden = () => Object.keys(BROKER).filter((id) => brokerEnde(id));

function brokerSpeichern(id, key, secret) {
  const b = BROKER[id];
  if (!b) return meldung("Bitte einen Broker wählen.");
  if (!key) return meldung("Bitte den Schlüssel einfügen.");
  if (b.felder.length > 1 && id !== "trading212" && !secret) return meldung("Bitte auch den zweiten Schlüssel (Secret) einfügen.");
  const wert = secret ? key + "\n" + secret : key;
  const ok = APP ? APP.schluesselSetzen(b.dienst, wert) : (localStorage.setItem("test-schluessel-" + b.dienst, wert), true);
  meldung(ok ? "Verbindung gespeichert – nur lesen." : "Speichern fehlgeschlagen.");
  ui.brokerErkannt = null;
  zeichnen();
}

/** Antwort des Brokers in eine einheitliche Liste: { posten: [{ code, name, stueck, art, ticker }], cash: [{ waehrung, betrag }], fehler } */
function brokerAuswerten(broker, j) {
  const aus = { posten: [], cash: [], fehler: "" };
  if (!j) { aus.fehler = "Keine Verbindung."; return aus; }
  if (j.error) { aus.fehler = j.error.message || "Fehler"; return aus; }
  const teil = (n) => { const t = j.teile?.[n]; if (!t) return null;
    if (t.status >= 400) { aus.fehler ||= `${BROKER[broker].name} meldet ${t.status}${t.status === 401 || t.status === 403 ? " – Schlüssel falsch oder ohne Leserecht" : ""}.`; return null; }
    try { return JSON.parse(t.roh); } catch { aus.fehler ||= "Antwort nicht lesbar."; return null; } };
  const zahlP = (x) => { const n = parseFloat(x); return isFinite(n) ? n : 0; };
  const FIAT = ["EUR", "USD", "GBP", "CHF"], STABLE = ["USDT", "USDC", "EURC"];
  if (broker === "kraken") {
    const b = teil("bestand");
    if (b?.error?.length) aus.fehler = "Kraken: " + b.error.join(", ");
    for (const [a, v] of Object.entries(b?.result || {})) {
      const st = zahlP(v); if (!(st > 1e-12)) continue;
      if (istEuro(a)) { aus.cash.push({ waehrung: "EUR", betrag: st }); continue; }
      const c = krakenName(a);
      if (FIAT.includes(c.code) || /^Z(USD|GBP|CHF)$/.test(a)) { aus.cash.push({ waehrung: c.code.replace(/^Z/, ""), betrag: st }); continue; }
      aus.posten.push({ code: c.code, name: c.name, stueck: st, art: "Krypto" });
    }
  } else if (broker === "binance") {
    for (const x of teil("bestand")?.balances || []) {
      const st = zahlP(x.free) + zahlP(x.locked); if (!(st > 1e-12)) continue;
      const code = String(x.asset || "").toUpperCase().replace(/^LD/, "");   // LD… = Simple Earn (gleicher Coin)
      if (FIAT.includes(code) || STABLE.includes(code)) aus.cash.push({ waehrung: code, betrag: st });
      else aus.posten.push({ code, name: KRYPTO_NAMEN[code] || code, stueck: st, art: "Krypto" });
    }
  } else if (broker === "bitpanda") {
    const wallets = [];
    const lauf = (o) => { if (!o || typeof o !== "object") return;
      if (Array.isArray(o)) return o.forEach(lauf);
      const a = o.attributes;
      if (a && a.cryptocoin_symbol != null && a.balance != null) wallets.push(a);
      for (const v of Object.values(o)) if (v && typeof v === "object") lauf(v); };
    lauf(teil("bestand"));
    for (const w of wallets) {
      const st = zahlP(w.balance); if (!(st > 1e-12)) continue;
      const code = String(w.cryptocoin_symbol).toUpperCase();
      const posten = aus.posten.find((p) => p.code === code);
      if (posten) posten.stueck += st; else aus.posten.push({ code, name: KRYPTO_NAMEN[code] || w.name || code, stueck: st, art: "Krypto" });
    }
    for (const f of teil("cash")?.data || []) { const st = zahlP(f.attributes?.balance); if (st > 1e-9) aus.cash.push({ waehrung: String(f.attributes.fiat_symbol || "EUR"), betrag: st }); }
  } else if (broker === "trading212") {
    const info = teil("konto"), waehrung = info?.currencyCode || "EUR";
    for (const x of teil("bestand") || []) {
      const st = zahlP(x.quantity); if (!(st > 1e-12)) continue;
      const tk = String(x.ticker || "");
      const sym = tk.replace(/_(US_)?EQ$/, "").replace(/[a-z]$/, "");
      aus.posten.push({ code: sym, ticker: sym, name: sym, stueck: st, art: "Aktie", kaufkurs: zahlP(x.averagePrice) || null });
    }
    const c = teil("cash"); if (c && c.free != null) aus.cash.push({ waehrung, betrag: zahlP(c.free) });
  } else if (broker === "bitunix") {
    // Fehler kommen bei Bitunix mit HTTP 200 und eigenem code
    const daten = (n) => { const x = teil(n); if (!x) return null; if (Number(x.code) !== 0) { aus.fehler ||= bitunixFehler(x); return null; } return x.data; };
    const k = daten("konto"), p = daten("positionen");
    if (k) for (const x of Array.isArray(k) ? k : [k]) { const w = String(x.marginCoin || "USDT");
      aus.cash.push({ waehrung: w, betrag: zahlP(x.available), name: "Frei verfügbar" }, { waehrung: w, betrag: zahlP(x.margin), name: "Margin in Positionen" });
      if (zahlP(x.frozen) > 0) aus.cash.push({ waehrung: w, betrag: zahlP(x.frozen), name: "In offenen Orders" }); }
    if (Array.isArray(p)) { aus.perps = [];
      for (const x of p) { const st = zahlP(x.qty); if (!(st > 0)) continue;
        aus.perps.push({ id: String(x.positionId || ""), symbol: String(x.symbol || "").toUpperCase(), short: /^(SHORT|SELL)$/i.test(x.side), stueck: st, hebel: zahlP(x.leverage) || null,
          einstieg: zahlP(x.avgOpenPrice) || null, liq: zahlP(x.liqPrice) > 0 ? zahlP(x.liqPrice) : null, offen: x.unrealizedPNL == null || x.unrealizedPNL === "" ? null : zahlP(x.unrealizedPNL) }); } }
    // 0.136: geschlossene Positionen (bis 1.000, 100 je Seite). Fehlt das Recht dafuer, bleibt der Rest trotzdem gueltig.
    if (j.teile?.historie0) { const alt = aus.fehler, l = []; let ok = true;
      for (let n = 0; n < 10 && j.teile["historie" + n]; n++) { const h = daten("historie" + n); if (!h) { ok = false; break; } l.push(...(Array.isArray(h) ? h : h.positionList || [])); }
      if (!ok) aus.historieFehler = aus.fehler; aus.fehler = alt;
      const offen = new Set((aus.perps || []).map((p) => p.id).filter(Boolean)), da = new Set();
      aus.historie = bitunixHistorie(l.filter((x) => { const id = String(x?.positionId || ""); if (offen.has(id) || (id && da.has(id))) return false; da.add(id); return true; })); }
    return aus;
  } else if (broker === "alpaca") {
    for (const x of teil("bestand") || []) {
      const st = zahlP(x.qty); if (!(Math.abs(st) > 1e-12)) continue;
      const sym = String(x.symbol || "");
      aus.posten.push({ code: sym, ticker: sym, name: sym, stueck: st, art: x.asset_class === "crypto" ? "Krypto" : "Aktie", kaufkurs: zahlP(x.avg_entry_price) || null, waehrung: "USD" });
    }
    const k = teil("konto"); if (k && k.cash != null) aus.cash.push({ waehrung: k.currency || "USD", betrag: zahlP(k.cash) });
  }
  if (!aus.fehler && !aus.posten.length && !aus.cash.length) aus.fehler = "Der Broker meldet keinen Bestand.";
  return aus;
}

function bitunixFehler(x) {
  const c = Number(x.code);
  return ({ 403: "Bitunix: Dem Schlüssel fehlt das Leserecht.", 10003: "Bitunix: Der Schlüssel fehlt.", 10004: "Bitunix: Der Schlüssel ist auf andere IP-Adressen beschränkt.",
    10005: "Bitunix: Zu viele Abfragen – bitte kurz warten.", 10006: "Bitunix: Zu viele Abfragen – bitte kurz warten.", 10007: "Bitunix: Schlüssel oder Secret stimmt nicht.",
    10011: "Bitunix: Die Uhrzeit auf diesem Gerät geht falsch." })[c] || `Bitunix meldet Fehler ${isFinite(c) ? c : "?"}.`;
}

/** Passendes Depot vorschlagen: Name passt zum Broker, sonst das offene. */
function brokerDepotVorschlag(broker) {
  const e = Object.entries(S.depots || {}).find(([, d]) => BROKER[broker].konto.test(d.name || ""));
  return e ? e[0] : (Object.keys(S.depots || {}).find((id) => S.depots[id] === D) || Object.keys(S.depots || {})[0] || "");
}

/** Abgleich Broker gegen Depot: je Wert Stueck beim Broker / in der App und Ergebnis. */
function brokerAbgleich(aus, depotId) {
  const d = S.depots?.[depotId]; if (!d) return null;
  const offen = D; let liste, c;
  try { D = d; liste = positionen().liste; c = cash(); } finally { D = offen; }
  const norm = (x) => String(x || "").toUpperCase().replace(/[-.](EUR|USD|DE|F|US|L|PA|AS)$/, "").replace(/[^A-Z0-9]/g, "");
  const genutzt = new Set(), zeilen = [];
  for (const p of aus.posten) {
    const code = norm(p.code);
    const app = liste.find((x) => !genutzt.has(x.id) && [x.inst.isin, x.id, x.inst.ticker, x.inst.symbol].some((y) => y && norm(y) === code))
             || liste.find((x) => !genutzt.has(x.id) && norm(x.name) === norm(p.name));
    if (app) genutzt.add(app.id);
    const diff = app ? p.stueck - app.stueck : null;
    const gleich = app && Math.abs(diff) <= Math.max(1e-8, 1e-6 * Math.abs(p.stueck));
    zeilen.push({ name: app ? app.name : p.name, code: p.code, broker: p.stueck, app: app ? app.stueck : null, diff, status: !app ? "fehlt" : gleich ? "gleich" : "abweichend" });
  }
  for (const x of liste) if (!genutzt.has(x.id) && (aus.posten.length || !aus.fehler))
    zeilen.push({ name: x.name, code: x.inst.ticker || x.inst.isin || "", broker: null, app: x.stueck, diff: null, status: "nurApp" });
  const eurB = aus.cash.filter((k) => k.waehrung === "EUR").reduce((s, k) => s + k.betrag, 0);
  const cashZeile = aus.cash.some((k) => k.waehrung === "EUR") ? { broker: eurB, app: c ? c.betrag : null, diff: c ? eurB - c.betrag : null,
    status: !c ? "fehlt" : Math.abs(eurB - c.betrag) < 0.005 ? "gleich" : "abweichend" } : null;
  const rest = aus.cash.filter((k) => k.waehrung !== "EUR");
  return { depot: d.name, zeilen, cash: cashZeile, fremd: rest,
           ok: zeilen.every((z) => z.status === "gleich") && (!cashZeile || cashZeile.status === "gleich") };
}

async function brokerAbgleichen(broker) {
  if (!APP || !APP.brokerAbruf) { meldung("Die Verbindung geht nur in der App (Android oder Desktop)."); return; }
  if (typeof sicherheitStatus === "function" && sicherheitStatus().netzAus) { meldung("Internet ist in der App ausgeschaltet."); return; }
  (ui.brokerLaeuft ||= {})[broker] = true; zeichnen();
  const nr = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
  const roh = await new Promise((ok) => { kursWarten[nr] = ok; APP.brokerAbruf(broker, nr); setTimeout(() => window.kursAntwort(nr, ""), 45000); });
  let j = roh && typeof roh === "object" ? roh : null;
  if (typeof roh === "string" && roh) { try { j = JSON.parse(roh); } catch { j = { error: { message: "Antwort nicht lesbar" } }; } }
  const aus = brokerAuswerten(broker, j);
  const depot = (ui.brokerDepot ||= {})[broker] || brokerDepotVorschlag(broker);
  ui.brokerDepot[broker] = depot;
  if (broker === "bitunix" && S.depots[depot] && !aus.fehler) { S.depots[depot].perp = { zeit: new Date().toISOString(), cash: aus.cash, perps: aus.perps || [] }; sichern(); }   // 0.136: offene Positionen in der Uebersicht
  (ui.brokerErgebnis ||= {})[broker] = { aus, zeit: new Date().toLocaleTimeString(LOC_DATUM(), { hour: "2-digit", minute: "2-digit" }) };
  delete ui.brokerLaeuft[broker]; zeichnen();
}

const brokerStk = (x) => ui.verdeckt ? "•••" : x == null ? "–" : fZahl.format(x);
const brokerGeld = (x, w) => ui.verdeckt ? ZU : x == null ? "–" : w && w !== "EUR" ? fZahl.format(rund(x, 2)) + " " + w : eurFix(x);
const BROKER_STATUS = { gleich: ["🟢", "stimmt"], abweichend: ["🟡", "abweichend"], fehlt: ["🔴", "fehlt in der App"], nurApp: ["⚪", "nur in der App"] };

/** 0.131: Bitunix nur anzeigen - offene Perps und Guthaben. Kein Abgleich und keine Buchung. */
function bitunixKarte(e) {
  const kurs = (x) => x == null ? "–" : new Intl.NumberFormat(LOC_DATUM(), { maximumSignificantDigits: 8 }).format(x);
  const z = (l, u, r) => `<div class="zeile" style="grid-template-columns:minmax(0,1fr) auto"><span style="min-width:0">${l}${u}</span><span class="rechts">${r}</span></div>`;
  return `
    <p class="klein"><span>Stand:</span> <span data-kein-tr>${esc(e.zeit)}</span></p>
    ${e.aus.fehler ? `<p class="ampel unklar"><span>🟡</span> <span>${esc(e.aus.fehler)}</span></p>` : ""}
    <div class="liste">${e.aus.cash.map((k) => z(`<span class="titel">${esc(k.name)}</span>`, "", `<b data-kein-tr>${brokerGeld(k.betrag, k.waehrung)}</b>`)).join("")}
    ${(e.aus.perps || []).map((p) => z(`<span class="titel" data-kein-tr>${esc(p.symbol)} ${p.short ? "Short" : "Long"}${p.hebel ? " " + fZahl.format(p.hebel) + "×" : ""}</span>`,
      `<span class="unter"><span>Menge</span> <span data-kein-tr>${brokerStk(p.stueck)}</span> · <span>Einstieg</span> <span data-kein-tr>${kurs(p.einstieg)}</span></span>
       <span class="unter"><span>Liquidation</span> <span data-kein-tr>${kurs(p.liq)}</span></span>`,
      `<span>Offenes Ergebnis</span><b data-kein-tr>${brokerGeld(p.offen, "USDT")}</b>`)).join("")}</div>
    ${e.aus.perps && !e.aus.perps.length ? `<p class="klein">Keine offene Futures-Position.</p>` : ""}
    ${bitunixNeuHinweis(e)}
    <p class="klein">Offenes Ergebnis so, wie Bitunix es meldet, ohne Kosten für das Schließen. Geschlossene Positionen bucht die App erst, wenn du sie in der Vorschau übernimmst.</p>`;
}

function brokerErgebnisKarte(broker) {
  const e = (ui.brokerErgebnis || {})[broker];
  if (!e) return "";
  if (e.aus.fehler && !e.aus.posten.length && !e.aus.cash.length) return `<p class="ampel falsch"><span>🔴</span> ${esc(e.aus.fehler)}</p>`;
  if (broker === "bitunix") return bitunixKarte(e);
  const depots = Object.entries(S.depots || {}).filter(([, d]) => d.rolle !== "beobachtet");
  const did = ui.brokerDepot?.[broker];
  const a = brokerAbgleich(e.aus, did);
  if (!a) return `<p class="klein">Kein Depot zum Vergleichen – erst ein Depot anlegen oder importieren.</p>`;
  const zeile = (z) => `<div class="zeile" style="grid-template-columns:minmax(0,1fr) auto">
      <span style="min-width:0"><span class="titel"><span data-kein-tr>${esc(z.name)}</span></span>
        <span class="unter">${BROKER_STATUS[z.status][0]} <span>${BROKER_STATUS[z.status][1]}</span></span></span>
      <span class="rechts"><span><span>Broker</span> <b data-kein-tr>${brokerStk(z.broker)}</b></span><span><span>App</span> <span data-kein-tr>${brokerStk(z.app)}</span></span></span></div>`;
  return `
    <label>Vergleichen mit Depot<select data-broker-depot="${broker}">${depots.map(([id, d]) => `<option value="${esc(id)}" ${id === did ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>
    <p class="ampel ${a.ok ? "ok" : "unklar"}"><span>${a.ok ? "🟢" : "🟡"}</span> ${a.ok ? "Alles stimmt mit dem Broker überein." : "Es gibt Abweichungen – Details unten."} <span class="klein" data-kein-tr>(${esc(e.zeit)})</span></p>
    ${e.aus.fehler ? `<p class="ampel unklar"><span>🟡</span> ${esc(e.aus.fehler)}</p>` : ""}
    <div class="liste">${a.zeilen.map(zeile).join("")}
    ${a.cash ? `<div class="zeile" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="titel">Guthaben (Euro)</span>
        <span class="unter">${BROKER_STATUS[a.cash.status][0]} <span>${BROKER_STATUS[a.cash.status][1]}</span></span></span>
        <span class="rechts"><span><span>Broker</span> <b data-kein-tr>${brokerGeld(a.cash.broker)}</b></span><span><span>App</span> <span data-kein-tr>${brokerGeld(a.cash.app)}</span></span></span></div>` : ""}
    ${a.fremd.map((k) => `<div class="zeile" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="titel">Guthaben</span><span class="unter" data-kein-tr>${esc(k.waehrung)}</span></span>
        <span class="rechts"><b data-kein-tr>${brokerGeld(k.betrag, k.waehrung)}</b></span></div>`).join("")}</div>
    <p class="klein">Abweichung? Meist fehlt ein Kauf, Verkauf oder eine Gebühr in der App – den aktuellen Export des Brokers importieren (⬆️ Import). Die Verbindung bucht selbst nichts.</p>`;
}

function brokerSeite() {
  const verbunden = brokerVerbunden(), erk = ui.brokerErkannt;
  const wahl = erk?.wahl || "";
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>Broker-Verbindungen</span></h2>
    <p class="klein">Nur lesen: Die App holt auf Knopfdruck Bestand und Guthaben bei deinem Broker und vergleicht sie mit deinen Zahlen. Sie kann damit nicht handeln, nichts abheben und nichts ändern. Der Schlüssel bleibt verschlüsselt auf dem Gerät und geht nur an diesen einen Broker.</p>
    ${verbunden.map((id) => `
      <section class="karte formular" style="margin-top:10px">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
          <b data-kein-tr>${esc(BROKER[id].name)}</b><span class="status aktiv"><span>verbunden</span> <span data-kein-tr>…${esc(brokerEnde(id))}</span></span></div>
        <p class="klein" style="margin:0"><span>Liefert:</span> <span>${BROKER[id].liefert}</span></p>
        <div class="knoepfe" style="margin-top:0">
          <button class="knopf haupt" type="button" data-broker-abgleich="${id}" ${(ui.brokerLaeuft || {})[id] ? "disabled" : ""}>${(ui.brokerLaeuft || {})[id] ? "⏳ wird geholt …" : "🔄 Abgleichen"}</button>
          <button class="knopf gefahr" type="button" data-broker-weg="${id}">Trennen</button></div>
        ${brokerErgebnisKarte(id)}${S.depots[ui.brokerDepot?.[id]] && !ui.brokerErgebnis?.[id]?.aus?.fehler ? tagebuchKarte([ui.brokerDepot[id]]) : ""}
      </section>`).join("")}
    <h2>Broker verbinden</h2>
    <form class="karte formular" id="broker-form">
      <p class="klein" style="margin:0">Schlüssel beim Broker erzeugen – <b>nur mit Leserechten</b> – und hier einfügen. Die App erkennt am Aufbau, von welchem Broker er ist.</p>
      <input name="key" type="password" autocomplete="off" placeholder="Schlüssel (API Key) einfügen" value="">
      <input name="secret" type="password" autocomplete="off" placeholder="Zweiter Schlüssel (Secret / Private Key), falls vorhanden" value="">
      ${erk ? `<p class="ampel ${erk.treffer.length ? "ok" : "unklar"}"><span>${erk.treffer.length ? "🟢" : "🟡"}</span> ${erk.treffer.length ? `<span>Erkannt:</span> <b data-kein-tr>${esc(erk.treffer.map((t) => BROKER[t].name).join(" / "))}</b>` : "Nicht eindeutig erkannt – bitte den Broker wählen."}</p>` : ""}
      <label>Broker<select name="broker"><option value="">– automatisch erkennen –</option>${Object.entries(BROKER).map(([id, b]) => `<option value="${id}" ${wahl === id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>
      ${wahl ? `<p class="klein" style="margin:0"><span>Liefert:</span> <span>${BROKER[wahl].liefert}</span> · <span>Rechte:</span> <span>${BROKER[wahl].recht}</span></p>` : ""}
      <div class="knoepfe" style="margin-top:0"><button class="knopf" type="button" data-broker-erkennen>🔍 Erkennen</button><button class="knopf haupt" type="submit">Speichern</button></div>
    </form>
    <h2>Was jeder Broker liefert</h2>
    <section class="karte liste">${Object.entries(BROKER).map(([, b]) => `<div class="zeile" style="grid-template-columns:minmax(0,1fr)"><span style="min-width:0">
      <span class="titel" data-kein-tr>${esc(b.name)}</span><span class="unter">${b.liefert}</span><span class="unter">${b.recht}</span></span></div>`).join("")}</section>
    <h2>Ohne Verbindung</h2>
    <section class="karte liste">${BROKER_OHNE.map(([n, t]) => `<div class="zeile" style="grid-template-columns:minmax(0,1fr)"><span style="min-width:0">
      <span class="titel" data-kein-tr>${esc(n)}</span><span class="unter">${t}</span></span></div>`).join("")}</section>
    ${legende(["Abgleich nur auf Knopfdruck und nur, wenn Internet erlaubt ist – im Hintergrund fragt die App keinen Broker ab.",
      "Geprüft werden Stückzahlen und Guthaben. Kaufkurse und Gewinne rechnet die App weiter aus deinen Buchungen – so wie dein Broker.",
      "Trennen löscht den Schlüssel auf dem Gerät. Beim Broker kannst du ihn zusätzlich jederzeit sperren."], "ℹ️ So funktioniert die Verbindung")}`;
}

document.addEventListener("click", (ev) => {
  let x;
  if ((x = ev.target.closest?.("[data-broker-erkennen]"))) {
    const f = document.getElementById("broker-form"); if (!f) return;
    const d = new FormData(f), treffer = brokerErkennen(d.get("key"), d.get("secret"));
    ui.brokerErkannt = { treffer, wahl: treffer[0] || String(d.get("broker") || "") };
    const k = d.get("key"), s = d.get("secret");
    zeichnen();
    const g = document.getElementById("broker-form");   // eingegebene Schluessel nach dem Neuzeichnen zurueck (nur im Formular, nie im Stand)
    if (g) { g.elements.key.value = k; g.elements.secret.value = s; }
    return;
  }
  if ((x = ev.target.closest?.("[data-broker-abgleich]"))) return brokerAbgleichen(x.dataset.brokerAbgleich);
  if ((x = ev.target.closest?.("[data-broker-weg]"))) {
    const id = x.dataset.brokerWeg;
    if (!confirm("Verbindung trennen und Schlüssel auf diesem Gerät löschen?")) return;
    const d = BROKER[id].dienst;
    if (APP) APP.schluesselSetzen(d, ""); else localStorage.removeItem("test-schluessel-" + d);
    if (ui.brokerErgebnis) delete ui.brokerErgebnis[id];
    meldung("Verbindung getrennt."); zeichnen();
  }
});
document.addEventListener("change", (ev) => {
  const s = ev.target.dataset?.brokerDepot;
  if (s) { (ui.brokerDepot ||= {})[s] = ev.target.value; zeichnen(); }
});
document.addEventListener("submit", (ev) => {
  if (ev.target.id !== "broker-form") return;
  ev.preventDefault();
  const d = new FormData(ev.target), key = String(d.get("key") || "").trim(), secret = String(d.get("secret") || "").trim();
  let id = String(d.get("broker") || "");
  if (!id) { const t = brokerErkennen(key, secret); if (t.length !== 1) { ui.brokerErkannt = { treffer: t, wahl: t[0] || "" }; zeichnen(); return meldung(t.length ? "Bitte den Broker bestätigen." : "Nicht erkannt – bitte den Broker wählen."); } id = t[0]; }
  brokerSpeichern(id, key, secret);
});

// ------------------------------------------------------------ 0.136 (Meldung 24.12.2026): Futures-Konto - Verlauf, Einzahlung, offene Positionen, Direktabruf
/** Antwort "get_history_positions" in die Zeilen der Bitunix-Datei uebersetzen, damit beide Wege dieselbe Rechnung nehmen.
 *  Ob realizedPNL Gebuehr und Funding schon enthaelt, wird an allen Positionen zusammen gegen Kurs x Menge geprueft. */
function bitunixHistorie(liste) {
  const n = (x) => { const z = parseFloat(x); return isFinite(z) ? z : 0; }, iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
  const l = liste.filter((x) => x && /^[A-Z0-9]+?(USDT|USDC|USD)$/i.test(x.symbol || "") && n(x.entryPrice) > 0 && n(x.closePrice) > 0 && n(x.maxQty) > 0 && +x.ctime > 0 && +x.mtime > 0).map((x) => {
    const short = /^(SHORT|SELL)$/i.test(x.side), kurs = (short ? -1 : 1) * (n(x.closePrice) - n(x.entryPrice)) * n(x.maxQty);
    return { x, short, kurs, kosten: n(x.funding) - Math.abs(n(x.fee)), real: n(x.realizedPNL) };
  });
  const ab = (f) => l.reduce((a, p) => a + Math.abs(p.real - f(p)), 0), ohneKosten = ab((p) => p.kurs) < ab((p) => p.kurs + p.kosten);
  return l.map(({ x, short, kosten, real }) => { const netto = ohneKosten ? real + kosten : real, sym = x.symbol.toUpperCase();
    return { futures: `${sym} ${short ? "Short" : "Long"}·${String(x.marginMode || "").toUpperCase()}`, "opening time": iso(+x.ctime), "average entry price": String(x.entryPrice), "average closing price": String(x.closePrice),
      "closed amount": `${x.maxQty} ${sym.replace(/(USDT|USDC|USD)$/, "")}`, "position pnl": (netto - kosten).toFixed(10), "realized pnl": netto.toFixed(10), "funding fees": String(x.funding || 0), "position fee": String(Math.abs(n(x.fee))), "closed time": iso(+x.mtime) }; });
}
const BX_REF = /^bx:([^:·]+)[^:]*:(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ):(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ):.*:([kv])$/;
/** Dieselbe Position aus Datei und Direktabruf: Coin, Richtung, Oeffnen und Schliessen gleich (2 Sekunden Spielraum; auch bei ganz verschobener Zeitzone). */
function bitunixRefsAngleichen(neu, depot) {
  const teil = (r) => { const m = String(r || "").match(BX_REF); return m && { was: m[1].trim(), auf: Date.parse(m[2]), zu: Date.parse(m[3]), art: m[4] }; };
  const da = depot.buchungen.map((b) => ({ ref: b.ref, t: teil(b.ref) })).filter((x) => x.t); if (!da.length) return;
  for (const b of neu) { const t = teil(b.ref); if (!t) continue;
    const g = da.find(({ t: a }) => { if (a.was !== t.was || a.art !== t.art) return false; const o = a.auf - t.auf, c = a.zu - t.zu, q = Math.round(o / 9e5) * 9e5;
      return Math.abs(o - c) <= 2500 && Math.abs(o - q) <= 2000 && Math.abs(q) <= 14 * 36e5; });
    if (g) b.ref = g.ref; }
}
/** Neue geschlossene Positionen gegenueber dem Depot: Zahl fuer den Hinweis und fertige Vorschau. */
function bitunixVorschau(historie, depotId) {
  if (!historie?.length) return null;
  const d = S.depots[depotId], buchungen = [], hinweis = bitunixPositionen(historie, buchungen);
  const konto = d?.buchungen.find((b) => b.ohneBezug && b.konto)?.konto || "Bitunix";
  const v = { format: "Bitunix – Futures-Positionen", konto, buchungen, hinweis, ziel: depotId, zielGewaehlt: true, datei: "" };
  vorschauPruefen(v); v.neu = v.buchungen.filter((b) => !b.ueberspringen || (b.fx && !b.fx.umgerechnet)).length / 2;
  return v;
}
function bitunixNeuHinweis(e) {
  if (e.aus.historieFehler) return `<p class="ampel unklar"><span>🟡</span> <span>Geschlossene Positionen konnte die App nicht holen:</span> <span>${esc(e.aus.historieFehler)}</span></p>`;
  if (!e.aus.historie) return "";
  const v = bitunixVorschau(e.aus.historie, ui.brokerDepot?.bitunix), n = v?.neu || 0;
  return n ? `<button class="knopf haupt" type="button" data-bx-neu="1" style="width:100%;margin-top:10px">📥 ${anzahl(n, "neue geschlossene Position", "neue geschlossene Positionen")} ansehen</button>`
           : `<p class="klein">Alle geschlossenen Positionen sind schon im Depot.</p>`;
}
const bitunixHolenKnopf = () => `<button class="knopf${D.perp || D.buchungen.length ? "" : " haupt"}" type="button" data-bx-holen="1" style="width:100%"${ui.brokerLaeuft?.bitunix ? " disabled" : ""}>${ui.brokerLaeuft?.bitunix ? "⏳ wird geholt …" : brokerEnde("bitunix") ? "🔄 Von Bitunix holen (nur lesen)" : "🔌 Mit Bitunix verbinden (nur lesen)"}</button>`;
const bitunixHolenKarte = () => `<section class="karte"><p style="margin-top:0">Ohne Datei geht es auch: Die App holt offene und geschlossene Positionen direkt bei Bitunix. Dafür reicht ein Schlüssel, der nur lesen darf.</p>${bitunixHolenKnopf()}</section>`;

/** Kontoverlauf Trade fuer Trade. Ein- und Auszahlungen sind kein Gewinn; Prozent nur, wenn vorher Geld auf dem Konto war. */
function hebelVerlauf(d) {
  const ms = (tag, uhr) => new Date(`${tag}T${uhr}`).getTime(), konten = new Set(d.buchungen.filter((b) => b.ohneBezug).map((b) => b.konto || ""));
  const ev = hebelTrades(d).map((t) => ({ t: (t.zeit && Date.parse(t.zeit)) || ms(t.datum, "23:59"), d: t.netto, trade: true }));
  for (const b of d.buchungen) if (KONTO_TYPEN.has(b.typ) && b.datum && konten.has(b.konto || "")) ev.push({ t: ms(b.datum, "00:00"), d: kassenDelta(b), fluss: b.typ === "einzahlung" || b.typ === "auszahlung" });
  ev.sort((a, b) => a.t - b.t || !!b.fluss - !!a.fluss);
  let wert = 0, einsatz = 0, index = 1, prozent = true, serie = 0, serieMax = 0; const p = [];
  for (const e of ev) {
    if (e.fluss) einsatz += e.d; else { if (wert > 1e-9) index *= Math.max(0, (wert + e.d) / wert); else prozent = false; }
    if (e.trade) { serie = e.d < 0 ? serie + 1 : 0; serieMax = Math.max(serieMax, serie); }
    wert += e.d; p.push({ t: e.t, wert, einsatz, index });
  }
  const tr = ev.filter((e) => e.trade).map((e) => e.d), plus = tr.filter((x) => x > 0), minus = tr.filter((x) => x < 0), sum = (l) => l.reduce((a, x) => a + x, 0);
  const dd = maxDrawdown([1, ...p.map((x) => x.index)], [0, ...p.map((x) => x.wert)], [0, ...p.map((x) => x.einsatz)]);
  return { p, einsatz, wert, netto: wert - einsatz, ddE: dd.ddE, ddP: prozent && p.length ? dd.ddP * 100 : null, serie: serieMax,
           schnittPlus: plus.length ? sum(plus) / plus.length : null, schnittMinus: minus.length ? sum(minus) / minus.length : null, faktor: minus.length ? sum(plus) / -sum(minus) : null, mitGeld: ev.some((e) => e.fluss && e.d > 0) };
}
function hebelVerlaufChart(d) {
  const v = hebelVerlauf(d), p = v.p; if (!p.length) return "";
  const Br = 300, H = 90, t0 = p[0].t, t1 = p.at(-1).t, basis = v.mitGeld ? v.einsatz : 0, w = [...p.map((x) => x.wert), basis], min = Math.min(...w), max = Math.max(...w), sp = max - min || 1;
  const x = (t) => ((t1 > t0 ? (t - t0) / (t1 - t0) : 1) * Br).toFixed(1), y = (z) => (H - 4 - (z - min) / sp * (H - 8)).toFixed(1);
  const pkt = p.flatMap((q, i) => i ? [`${x(q.t)},${y(p[i - 1].wert)}`, `${x(q.t)},${y(q.wert)}`] : [`0,${y(v.mitGeld ? q.wert : 0)}`, `${x(q.t)},${y(q.wert)}`]).join(" "), farbe = v.netto >= 0 ? "var(--plus)" : "var(--minus)";
  const ez = eingezahlt([Object.keys(S.depots).find((id) => S.depots[id] === d)]);
  return `<div class="wertchart" id="hebel-verlauf">
      <svg viewBox="0 0 ${Br} ${H}" width="100%" height="130" preserveAspectRatio="none" role="img" aria-label="Verlauf nach jedem geschlossenen Trade">
        <polygon points="0,${H} ${pkt} ${Br},${H}" fill="${farbe}" fill-opacity=".12"/>
        <line x1="0" x2="${Br}" y1="${y(basis)}" y2="${y(basis)}" stroke="var(--leise)" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>
        <polyline points="${pkt}" fill="none" stroke="${farbe}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
      <div class="klein" style="display:flex;justify-content:space-between"><span data-kein-tr>${datum(isoLokal(new Date(t0)))}</span><span data-kein-tr>${datum(isoLokal(new Date(t1)))}</span></div>
      <div class="kennzahlen">
        ${einzahlKachel(ez)}
        <div><small>Gewinn/Verlust</small><b class="${vz(v.netto)}-t">${eurVz(v.netto)}</b>${v.mitGeld && ez.ein > 0 ? `<small>${pct(v.netto / ez.ein * 100)}</small>` : ""}</div>
        <div><small>Max. Drawdown</small><b class="minus-t">${eur(v.ddE)}</b>${v.ddP != null ? `<small>${ant(v.ddP)}</small>` : ""}</div>
        <div><small>Ø Gewinn je Trade</small><b class="plus-t">${v.schnittPlus == null ? "–" : eurVz(v.schnittPlus)}</b></div>
        <div><small>Ø Verlust je Trade</small><b class="minus-t">${v.schnittMinus == null ? "–" : eurVz(v.schnittMinus)}</b></div>
        <div><small>Gewinne ÷ Verluste</small><b>${v.faktor == null ? "–" : fPct.format(rund(v.faktor, 2))}</b></div>
        <div><small>Längste Verlustserie</small><b>${v.serie}</b><small>Trades</small></div>
      </div>
      <p class="klein" style="margin:4px 0 0">Die Linie springt mit jedem geschlossenen Trade, nach Gebühren und Funding. Gestrichelt: dein eingezahltes Geld. Offene Positionen stehen darunter und zählen hier noch nicht mit.</p>
      <button class="knopf" type="button" data-bx-tage="1" style="width:100%;margin-top:6px">📅 Gewinn und Verlust je Tag</button></div>`;
}
/** 0.137: offene Positionen aus Bildern - eine Zeile (auch in der Vorschau) und die Karte in der Übersicht. */
function bildPosZeile(p, knopf = "") {
  const kurs = (x) => x == null ? "–" : new Intl.NumberFormat(LOC_DATUM(), { maximumSignificantDigits: 8 }).format(x), rest = p.rest ?? p.stueck;
  return `<div class="zeile" style="grid-template-columns:auto minmax(0,1fr) auto"><span class="mono">${p.short ? "📉" : "📈"}</span>
    <span style="min-width:0"><span class="titel"><span data-kein-tr>${esc(p.symbol)} ${p.short ? "Short" : "Long"}${p.hebel ? " " + fZahl.format(p.hebel) + "×" : ""}</span> <span class="marke-status st-neu">offen</span></span>
      <span class="unter"><span>Menge</span> <span data-kein-tr>${brokerStk(rest)}</span> · <span>Einstieg</span> <span data-kein-tr>${kurs(p.einstieg)}</span></span>
      ${rest < p.stueck ? `<span class="unter"><span>Schon geschlossen:</span> <span data-kein-tr>${brokerStk(rund(p.stueck - rest, 8))}</span></span>` : ""}
      <span class="unter"><span>Liquidation</span> <span data-kein-tr>${kurs(p.liq)}</span></span></span>
    <span class="rechts"><b class="${vz(p.offen || 0)}-t" data-kein-tr>${p.offen == null ? "–" : brokerGeld(p.offen, p.w)}</b>${knopf}</span></div>`;
}
function bildPosKarte(titel = true) {
  const l = bildPositionen().filter((p) => p.rest); if (!l.length) return "";
  const wann = (p) => new Date(p.zeit).toLocaleString(LOC_DATUM(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }), zeiten = [...new Set(l.map(wann))];
  return `<h2>${titel ? "Offene Positionen aus Bildern" : "Aus Bildern"} <span>${l.length}</span></h2>
    <section class="karte" id="bild-positionen"><div class="liste">${l.map((p) => bildPosZeile(p, `<button class="knopf klein" type="button" data-bild-pos="${esc(p.id)}">Entfernen</button>`)).join("")}</div>
      <p class="klein" style="margin-bottom:0"><span>Stand vom Bild:</span> <span data-kein-tr>${esc(zeiten.join(", "))}</span> · <span>Das Ergebnis läuft nicht mit und zählt nicht zum Vermögen. Ein neues Bild ersetzt den alten Stand. Liest du den geschlossenen Trade ein, verschwindet die Zeile von selbst.</span></p></section>`;
}
document.addEventListener("click", (ev) => {
  const k = ev.target.closest?.("[data-bild-pos]"); if (!k) return;
  if (!confirm("Diese offene Position aus der App entfernen? Bei deinem Broker ändert sich nichts.")) return;
  D.offenBild = (D.offenBild || []).filter((p) => p.id !== k.dataset.bildPos); if (!D.offenBild.length) delete D.offenBild; sichern(); zeichnen();
});
/** Offene Positionen vom letzten Abruf, Einzahlung nachtragen, Direktabruf. */
function futuresKonto() {
  const k = D.perp, kurs = (x) => x == null ? "–" : new Intl.NumberFormat(LOC_DATUM(), { maximumSignificantDigits: 8 }).format(x), hebel = D.buchungen.filter((b) => b.ohneBezug);
  const bitunix = k || (D.offenBild || []).some((p) => p.boerse === "Bitunix") || hebel.some((b) => /bitunix/i.test(b.konto || "")) || BROKER.bitunix.konto.test(D.name || "");
  const geld = hebel.length && !D.buchungen.some((b) => b.typ === "einzahlung"), erster = hebel.map((b) => b.datum).filter(Boolean).sort()[0] || heute();
  const summe = (k?.perps || []).reduce((a, p) => a + (p.offen || 0), 0);
  return `${k ? `<h2>Offene Positionen <span>${k.perps.length}</span></h2>
    <section class="karte"><div class="liste">${k.perps.map((p) => `<div class="zeile" style="grid-template-columns:auto minmax(0,1fr) auto"><span class="mono">${p.short ? "📉" : "📈"}</span>
      <span style="min-width:0"><span class="titel" data-kein-tr>${esc(p.symbol)} ${p.short ? "Short" : "Long"}${p.hebel ? " " + fZahl.format(p.hebel) + "×" : ""}</span>
        <span class="unter"><span>Menge</span> <span data-kein-tr>${brokerStk(p.stueck)}</span> · <span>Einstieg</span> <span data-kein-tr>${kurs(p.einstieg)}</span></span><span class="unter"><span>Liquidation</span> <span data-kein-tr>${kurs(p.liq)}</span></span></span>
      <span class="rechts"><b class="${vz(p.offen || 0)}-t" data-kein-tr>${brokerGeld(p.offen, "USDT")}</b></span></div>`).join("") || `<p class="klein">Keine offene Futures-Position.</p>`}
      ${k.perps.length > 1 ? `<div class="zeile" style="grid-template-columns:minmax(0,1fr) auto"><span class="titel">Offenes Ergebnis zusammen</span><span class="rechts"><b class="${vz(summe)}-t" data-kein-tr>${brokerGeld(summe, "USDT")}</b></span></div>` : ""}
      ${k.cash.map((c) => `<div class="zeile" style="grid-template-columns:minmax(0,1fr) auto"><span class="titel">${esc(c.name || "Guthaben")}</span><span class="rechts"><b data-kein-tr>${brokerGeld(c.betrag, c.waehrung)}</b></span></div>`).join("")}</div>
      <p class="klein"><span>Stand:</span> <span data-kein-tr>${esc(new Date(k.zeit).toLocaleString(LOC_DATUM(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}</span> · <span>Der Stand ändert sich nur, wenn du ihn neu holst.</span></p>${bitunixHolenKnopf()}</section>`
    : bitunix ? `<section class="karte">${bitunixHolenKnopf()}<p class="klein" style="margin-bottom:0">Holt offene Positionen und neue geschlossene Trades. Die Exportdatei von Bitunix enthält keine offenen Positionen, ein Bild davon kannst du aber einlesen.</p></section>` : ""}
    ${bildPosKarte(!k)}
    ${geld ? `<h2>Wie viel hast du eingezahlt?</h2><form class="karte formular" id="hebel-einzahlung">
      <p class="klein" style="margin:0">${D.startgeld ? "Startguthaben laut Datei. Mit „Einzahlung speichern“ zeigt die App Kontostand, Prozent und Drawdown." : "Bitunix verrät der App keine Einzahlungen. Trag sie einmal ein, dann zeigt sie Kontostand, Prozent und Drawdown."}</p>
      <div class="zwei"><label>Betrag<input name="betrag" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${D.startgeld ? esc(String(D.startgeld.betrag).replace(".", ",")) : ""}" required></label>
        <label>Währung<select name="w"><option value="EUR">EUR</option><option value="USDT"${D.startgeld?.w === "USDT" ? " selected" : ""}>USDT</option><option value="USDC">USDC</option></select></label></div>
      <label>Tag der Einzahlung<input name="datum" type="date" max="${heute()}" value="${D.startgeld?.datum || erster}" required></label>
      <button class="knopf haupt" type="submit">Einzahlung speichern</button></form>` : ""}`;
}
async function hebelEinzahlung(form) {
  const f = form.elements, betrag = zahl(f.betrag.value), w = f.w.value, tag = f.datum.value, d = D;
  if (!(betrag > 0)) return meldung("Bitte einen Betrag über 0 eintragen."); if (!tag || tag > heute()) return meldung("Bitte einen Tag bis heute wählen.");
  let eurBetrag = betrag, notiz = "";
  if (w !== "EUR") {
    if (!APP?.tageskurse) return meldung("Umrechnen geht nur in der App."); if (netzGesperrt()) return; meldung("Lade Tageskurse …");
    const [k, vom] = kursAmTag(tagesSchluss(await kursHolen(w + "-EUR", "tageskurse", tag)), tag);
    if (!(k > 0)) return meldung("Kein Tageskurs gefunden. Bitte den Betrag in Euro eintragen.");
    eurBetrag = rund(betrag * k, 2); notiz = `${fZahl.format(betrag)} ${w} × ${fZahl.format(rund(k, 6))} € (Tagesschluss ${datum(vom)}, Yahoo)`;
  }
  const konto = d.buchungen.find((b) => b.ohneBezug)?.konto || "Bitunix";
  d.buchungen.push({ nr: d.buchungen.reduce((m, b) => Math.max(m, b.nr || 0), 0) + 1, typ: "einzahlung", datum: tag, instrument: "", konto, betrag: eurBetrag, gebuehr: 0, steuer: 0, notiz, quelle: "von Hand" });
  sichern(); zeichnen(); meldung("Einzahlung gespeichert.");
}
async function bitunixHolen() {
  if (!brokerEnde("bitunix")) return zeige("broker");
  const ziel = S.aktiv; (ui.brokerDepot ||= {}).bitunix = ziel;
  await brokerAbgleichen("bitunix");
  const a = ui.brokerErgebnis?.bitunix?.aus; if (!a) return;
  if (a.fehler) return meldung(a.fehler);
  bitunixNeuAnsehen(true);
}
function bitunixNeuAnsehen(leise) {
  const a = ui.brokerErgebnis?.bitunix?.aus, v = bitunixVorschau(a?.historie, ui.brokerDepot?.bitunix);
  if (!v?.neu) return meldung(a?.historieFehler ? "Offene Positionen sind da, geschlossene konnte die App nicht holen." : "Stand geholt, keine neuen geschlossenen Positionen.");
  ui.importSchlange = null; ui.seite = "daten"; ui.vorschau = v; zeichnen(); scrollTo(0, 0);
}
document.addEventListener("click", (ev) => {
  if (ev.target.closest?.("[data-bx-holen]")) return void bitunixHolen();
  if (ev.target.closest?.("[data-bx-tage]")) { ui.kalArt = "gv"; ui.gvMonat = null; zeige("kalender"); return void scrollTo(0, 0); }
  if (ev.target.closest?.("[data-bx-neu]")) return void bitunixNeuAnsehen();
});
document.addEventListener("submit", (ev) => { if (ev.target.id === "hebel-einzahlung") { ev.preventDefault(); hebelEinzahlung(ev.target); } });
