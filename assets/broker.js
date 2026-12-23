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
    liefert: "Futures: offene Positionen und Guthaben in USDT", recht: "nur Lesen – Handel und Auszahlung aus" },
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
        aus.perps.push({ symbol: String(x.symbol || "").toUpperCase(), short: /^(SHORT|SELL)$/i.test(x.side), stueck: st, hebel: zahlP(x.leverage) || null,
          einstieg: zahlP(x.avgOpenPrice) || null, liq: zahlP(x.liqPrice) > 0 ? zahlP(x.liqPrice) : null, offen: x.unrealizedPNL == null || x.unrealizedPNL === "" ? null : zahlP(x.unrealizedPNL) }); } }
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
    <p class="klein">Nur Anzeige – die App bucht daraus nichts. Offenes Ergebnis so, wie Bitunix es meldet, ohne Kosten für das Schließen. Geschlossene Positionen kommen über den Import (Futures Positions History).</p>`;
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
        ${brokerErgebnisKarte(id)}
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
