// Depot-Kompass - Watchlist, Notiz-Datenbank, API-Schluessel, KI.
// Wird VOR app.js geladen; alle Funktionen hier laufen erst auf Abruf und
// nutzen dann S, D, ui und die Helfer aus app.js.
"use strict";

// ------------------------------------------------------------ Watchlist
// Liegt depotuebergreifend in S.watchlist: beobachten, ohne zu besitzen.
const WATCH_ARTEN = ["Aktie", "ETF", "Zertifikat", "Knock-out", "Mini-Future", "Optionsschein", "Perp", "Anleihe", "Krypto", "Rohstoff", "Index", "Sonstiges"];

function watchlistSeite() {
  const nAlarme = alarme().length;
  const reiter = `<div class="reiter" style="margin:8px 0 0">
      <button data-watch-reiter="werte" class="${!["alarme", "kalender"].includes(ui.watchReiter) ? "aktiv" : ""}">Werte</button>
      <button data-watch-reiter="kalender" class="${ui.watchReiter === "kalender" ? "aktiv" : ""}">📅 Kalender</button>
      <button data-watch-reiter="alarme" class="${ui.watchReiter === "alarme" ? "aktiv" : ""}">🔔 Alarme${nAlarme ? ` (${nAlarme})` : ""}</button></div>`;
  if (ui.watchReiter === "alarme") return `${posReiter()}${reiter}${alarmSeite()}`;
  if (ui.watchReiter === "kalender") return `${posReiter()}${reiter}${watchKalenderSeite()}`;
  const liste = [...(S.watchlist || [])].sort((a, b) => (a.name || "").localeCompare(b.name || "", "de"));
  const signale = liste.filter((w) => watchSignal(w)).length;
  return `${posReiter()}${reiter}
    <h2>Watchlist <span>${liste.length}${signale ? ` · <span class="warn-t">${signale} mit Alarm</span>` : ""}</span></h2>
    <section class="karte liste">${liste.map(watchZeile).join("") ||
      `<p class="klein" style="margin:8px">Noch leer. Unten rechts auf + tippen und Aktien, ETFs, Zertifikate (WKN/ISIN) oder Krypto eintragen.</p>`}</section>
    <p class="klein">Zertifikate ohne Kurs: Kurs von Hand eintragen.</p>
    ${watchImportKarte()}
    <button class="fab" data-watch="neu" aria-label="Zur Watchlist hinzufügen">+</button>`;
}

// ------------------------------------------------------------ 0.100 (Wunsch 07.12.): Watchlist-Kalender
// Heatmap: gleich grosse Kacheln (nur beobachten, keine Gewichtung), Farbe = heutiger Tagesverlauf, darauf der aktuelle Kurs (Stand der
// letzten Abfrage) und die Veraenderung zum Vortag in %. Nachts bei US-Werten zusaetzlich 🌃 Nachtsitzung (Nasdaq, Veraenderung in USD).
// Darunter Monatskalender mit Quartalszahlen (Earnings), Ex-Dividende und Zahltag und je Wert die wichtigsten Infos (Insights).
/** Tagesveraenderung in % (Kurs gegen Vortagesschluss derselben Quelle) oder null. */
const watchTagPct = (w) => w.kurs > 0 && w.kursVortag > 0 ? (w.kurs / w.kursVortag - 1) * 100 : null;
/** Nachtsitzung: { pct, kurs, zeit } aus dem letzten Nasdaq-Abruf (nur, wenn hoechstens 2 Std. alt). */
function watchNacht(w) {
  const n = w.nacht;
  return n && Date.now() / 1000 - n.zeit < 2 * 3600 ? n : null;
}
/** 0.137: Indizes haben keinen Preis in Euro - angezeigt werden Punkte. Gespeichert bleibt der Euro-Kurs, damit bestehende Alarme unverändert gelten. */
const istKursIndex = (w) => /^\^/.test(w?.ticker || "");
const kursPunkte = (w) => {
  if (!istKursIndex(w) || !(w.kurs > 0) || !(w.faktorEUR > 0)) return kursE(w.kurs);
  return verstecktAuch("kurse") ? ZU : new Intl.NumberFormat(LOC(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(w.kurs / w.faktorEUR) + "\u00a0" + (sprache() === "en" ? "pts" : "Pkt.");
};
function watchKachel(w) {
  const p = watchTagPct(w), n = watchNacht(w);
  return `<button class="kachel" data-watch="${esc(w.id)}" style="background:${heatmapFarbe(p == null ? null : Math.max(-30, Math.min(30, p * 6)))}">
    <b>${esc(w.name)}</b><span class="gross">${w.kurs != null ? kursPunkte(w) : "kein Kurs"}</span>
    <span>${p == null ? "–" : pct(p)}</span>${n ? `<span class="nachtwert" title="Nachtsitzung Nasdaq">🌃 ${pct(n.pct)}</span>` : ""}</button>`;
}
/** Watchlist-Termine eines Monats: { "JJJJ-MM-TT": [{ w, art }] } */
function watchTermine(m) {
  const t = {};
  const dazu = (d, w, art) => { if (d && d.startsWith(m)) (t[d] ||= []).push({ w, art }); };
  for (const w of S.watchlist || []) {
    const x = w.termine || {};
    for (const d of new Set([...(x.earnings || []), ...(x.earningsGewesen || [])])) dazu(d, w, "Earnings");
    dazu(x.exDividende, w, "Ex-Dividende"); dazu(x.zahltag, w, "Dividende");
  }
  return t;
}
const WATCH_SYMBOL = { Earnings: "📊", "Ex-Dividende": "✂️", Dividende: "💶" };
function watchKalenderSeite() {
  const liste = [...(S.watchlist || [])].sort((a, b) => (a.name || "").localeCompare(b.name || "", "de"));
  if (!liste.length) return `<section class="karte"><p class="klein" style="margin:0">Noch keine Werte auf der Watchlist. Im Reiter „Werte“ unten rechts auf + tippen.</p></section>`;
  const stand = S.einstellungen?.letzterAbruf ? new Date(S.einstellungen.letzterAbruf) : null;
  const ab = typeof usAbschnitt === "function" ? usAbschnitt(Date.now()) : null;
  const usWerte = liste.filter((w) => watchUsSymbol(w));
  const m = ui.watchMonat || heute().slice(0, 7), [j, mo] = m.split("-").map(Number);
  const erster = new Date(Date.UTC(j, mo - 1, 1)), anzahl = new Date(Date.UTC(j, mo, 0)).getUTCDate(), versatz = (erster.getUTCDay() + 6) % 7;
  const termine = watchTermine(m), zellen = [];
  for (let k = 0; k < versatz; k++) zellen.push(`<div class="gvtag leer"></div>`);
  for (let d = 1; d <= anzahl; d++) {
    const iso = `${m}-${String(d).padStart(2, "0")}`, x = termine[iso];
    zellen.push(`<${x ? `button type="button" data-watchtag="${iso}"` : "div"} class="gvtag ${x ? "kaltag watchtag" : ""} ${iso === heute() ? "heute" : ""} ${iso === ui.watchTag ? "gewaehlt" : ""}">
      <small>${d}</small>${x ? `<span>${[...new Set(x.map((e) => WATCH_SYMBOL[e.art]))].join("")}</span><b>${esc(kuerzel(x[0].w.name))}${x.length > 1 ? " +" + (x.length - 1) : ""}</b>` : ""}</${x ? "button" : "div"}>`);
  }
  const nachbar = (d) => new Date(Date.UTC(j, mo - 1 + d, 1)).toISOString().slice(0, 7);
  const mon = new Date(Date.UTC(j, mo - 1, 15)).toLocaleDateString(LOC_DATUM(), { month: "long", year: "numeric" });
  const tag = ui.watchTag && termine[ui.watchTag] ? ui.watchTag : null;
  return `
    <h2>🟩 Heatmap heute <span class="klein">${stand ? `<span>Stand</span> ${stand.toLocaleTimeString(LOC_DATUM(), { hour: "2-digit", minute: "2-digit" })}` : "<span>noch nicht aktualisiert</span>"}</span></h2>
    <p class="klein" style="margin:0 2px 8px"><span>Farbe = heutiger Tagesverlauf gegen den Vortagesschluss (grün plus, rot minus) · alle Kacheln gleich groß</span>${ab ? ` · 🇺🇸 <span>Nasdaq jetzt</span>: <span>${ab.name}</span>` : ""}</p>
    <div class="heatraster watchheat">${liste.map(watchKachel).join("")}</div>
    <div class="knoepfe" style="margin-top:8px"><button class="knopf" data-los="kurse">🔄 Kurse aktualisieren</button>
      ${usWerte.length && ab && (ab.art === "nacht" || ab.art === "pause") ? `<button class="knopf" data-los="watch-nacht">🌃 Nachtkurse laden (${usWerte.length})</button>` : ""}</div>
    <h2>📅 Termine der Watchlist</h2>
    <section class="karte">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <button class="knopf klein" data-watchmonat="${nachbar(-1)}">‹</button><b>${mon}</b><button class="knopf klein" data-watchmonat="${nachbar(1)}">›</button></div>
      <div class="gvkopf">${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((x) => `<small>${x}</small>`).join("")}</div>
      <div class="gvraster">${zellen.join("")}</div>
      <p class="klein" style="margin:6px 0 0">📊 <span>Quartalszahlen</span> · ✂️ <span>Ex-Dividende</span> · 💶 <span>Zahltag</span> · <span>Termine laut Yahoo, ohne Gewähr.</span></p>
      ${tag ? `<div class="gvdetail"><b>${datum(tag)}</b><table class="tabelle">${termine[tag].map((e) => `<tr><td>${WATCH_SYMBOL[e.art]} ${esc(e.w.name)}</td><td><span>${e.art === "Earnings" ? "Quartalszahlen" : e.art === "Dividende" ? "Zahltag" : e.art}</span></td></tr>`).join("")}</table></div>` : ""}
    </section>
    <h2>💡 Insights</h2>
    <section class="karte liste">${liste.map(watchInsight).join("")}</section>
    <p class="klein">Nur Beobachtung, keine Anlageberatung. Kurse und Kennzahlen: Yahoo (Stand der letzten Abfrage), Nachtsitzung: Nasdaq.</p>`;
}
/** Kurz-Infos je Wert aus den gespeicherten Daten: naechste Quartalszahlen, letzte Ueberraschung, Analysten-Kursziel, KGV, Alarme. */
function watchInsight(w) {
  const t = w.termine || {}, h = heute(), z = [];
  const naechst = (t.earnings || []).filter((d) => d >= h).sort()[0];
  if (naechst) { const tage = Math.round((Date.parse(naechst) - Date.parse(h)) / 864e5); z.push(`📊 <span>Quartalszahlen</span> ${datum(naechst)} (<span>${tage === 0 ? "heute" : tage === 1 ? "morgen" : "in " + tage + " Tagen"}</span>)`); }
  const q = (t.quartale || []).filter((x) => x.eps != null).at(-1);
  if (q && q.ueberraschung != null) z.push(`${q.ueberraschung >= 0 ? "✅" : "⚠️"} <span>Letzte Zahlen</span> ${q.quartal || ""}: <span class="${vz(q.ueberraschung)}-t">${pct(q.ueberraschung * 100)}</span> <span>gegen Erwartung</span>`);
  const an = t.analysten;
  if (an?.mittel > 0 && w.kurs > 0 && w.faktorEUR > 0) { const abst = (an.mittel * w.faktorEUR / w.kurs - 1) * 100;
    z.push(`🎯 <span>Kursziel Analysten Ø</span> <span class="${vz(abst)}-t">${pct(abst)}</span>${an.anzahl ? ` (${an.anzahl})` : ""}`); }
  if (t.kgv > 0) z.push(`<span>KGV</span> ${fZahl.format(rund(t.kgv, 1))}${t.kgvErwartet > 0 ? ` · <span>erwartet</span> ${fZahl.format(rund(t.kgvErwartet, 1))}` : ""}`);
  const al = alarme().filter((a) => a.bezug === "w:" + w.id && a.an !== false).length;
  if (al) z.push(`🔔 <span>${al} Alarme</span>${watchSignal(w) ? ` · <span class="warn-t">${esc(watchSignal(w))}</span>` : ""}`);
  const p = watchTagPct(w);
  return `<button class="zeile" data-watch="${esc(w.id)}" style="grid-template-columns:minmax(0,1fr) auto">
    <span style="min-width:0"><span class="titel">${esc(w.name)}</span><span class="unter">${z.join(" · ") || "<span>Noch keine Kennzahlen – „Kurse aktualisieren“ lädt Termine und Zahlen.</span>"}</span></span>
    <span class="rechts"><b>${w.kurs != null ? kursPunkte(w) : "–"}</b><span class="${vz(p)}-t">${p == null ? "" : pct(p)}</span></span></button>`;
}
/** US-Kuerzel eines Watchlist-Werts fuer die Nachtsitzung (Ticker selbst oder per ISIN gefunden). */
function watchUsSymbol(w) {
  if (typeof nasdaqSymbol !== "function") return null;
  return nasdaqSymbol(w, w.ticker) || (w.usTicker ? nasdaqSymbol(w, w.usTicker) : null);
}
/** Nachtkurse (Nasdaq-Minuten) fuer alle US-Werte der Watchlist holen - nur auf Knopfdruck. */
async function watchNachtLaden() {
  if (!APP?.optionen) return meldung("Nachtkurse gibt es nur in der App.");
  const l = (S.watchlist || []).filter((w) => watchUsSymbol(w));
  let ok = 0;
  for (const w of l) {
    const n = watchUsSymbol(w);
    meldung(`Nachtkurse ${ok + 1}/${l.length} …`);
    let j = await optionenHolen("nacht_" + n.klasse, n.sym);
    if (!Array.isArray(j?.data?.chart)) j = await optionenHolen("nacht_" + (n.klasse === "e" ? "s" : "e"), n.sym);
    const r = watchNachtAus(j);
    if (r) { w.nacht = r; ok++; }
  }
  sichern(); zeichnen();
  meldung(ok ? `${ok} Nachtkurse geladen (Nasdaq).` : "Gerade keine Nachtkurse (Nachtsitzung 21–4 Uhr New York).");
}
/** Aus der Nasdaq-Antwort: letzter Nacht-Minutenkurs und Veraenderung zum letzten Schluss (netChange). */
function watchNachtAus(j) {
  const d = j?.data, m = nasdaqMinuten(j).filter((x) => istNacht(x[0])), l = m.at(-1);
  if (!l) return null;
  const last = optZahl(d?.lastSalePrice), chg = optZahl(d?.netChange);
  const schluss = last > 0 && chg != null ? last - chg : null;
  return schluss > 0 ? { kurs: l[1], zeit: l[0], pct: (l[1] / schluss - 1) * 100, schluss } : null;
}

function watchSignal(w) {
  if (w.kurs == null) return "";
  const l = alarmeErreicht("w:" + w.id);
  return l.length ? "🔔 " + l.map((a) => a.name).join(", ") : "";
}

function watchZeile(w) {
  const seit = w.kurs != null && w.kursStart ? (w.kurs / w.kursStart - 1) * 100 : null;
  const sig = watchSignal(w);
  return `
    <button class="zeile" data-watch="${esc(w.id)}">
      <span class="mono">${w.art === "Krypto" ? "₿" : esc(kuerzel(w.name))}</span>
      <span style="min-width:0">
        <span class="titel">${esc(w.name)}${sig ? `<span class="marke-status st-pruefen" data-kein-tr>${esc(sig)}</span>` : ""}</span>
        <span class="unter">${esc(w.art)} · ${esc(w.kennung || w.ticker || "")}${w.ticker && w.ticker !== w.kennung ? " → " + esc(w.ticker) : ""}${
          !w.ticker && !w.kursHand ? ' · <span class="warn-t">Ticker wählen</span>' : ""}</span>
      </span>
      <span class="rechts">${minichart(w)}<b>${w.kurs != null ? kursPunkte(w) : "kein Kurs"}</b>
        ${(() => { const tp = watchTagPct(w); return tp != null ? `<span class="${vz(tp)}-t klein">${pct(tp)} heute</span>` : ""; })()}
        <span class="${vz(seit)}-t">${seit != null ? pct(seit) + " seit Aufnahme" : ""}</span></span>
    </button>`;
}

function watchFormular() {
  const neu = ui.watch === "neu";
  const w = neu ? (ui.watchEntwurf || { art: "Aktie" }) : (S.watchlist || []).find((x) => x.id === ui.watch) || {};
  const z = (x) => x != null ? String(x).replace(".", ",") : "";
  return `
    <h2><button class="knopf klein" data-los="zurueck">‹ Zurück</button><span>${neu ? "Zur Watchlist" : esc(w.name)}</span></h2>
    ${!neu ? `<section class="karte">${minichart(w, 300, 90, true)}</section>` : ""}
    ${!neu && w.termine ? quartalsTabelle(w) : ""}
    <form class="karte formular" id="watch-form" style="margin-top:10px">
      <label>Name<input name="name" value="${esc(w.name || "")}" placeholder="z. B. Siemens, Bitcoin, Turbo auf DAX" required></label>
      <div class="zwei">
        <label>WKN, ISIN oder Ticker<input name="kennung" value="${esc(w.kennung || "")}" placeholder="z. B. 723610, DE0007236101, SIE.DE, BTC" autocapitalize="characters"></label>
        <label>Art<select name="art">${WATCH_ARTEN.map((a) => `<option ${w.art === a ? "selected" : ""}>${a}</option>`).join("")}</select></label>
      </div>
      <div id="watch-vorschlag"></div>
      <p class="klein" style="margin:0">🔔 Alarme (Marken, Zonen, Bewegung in %) für diesen Wert stellst du unten unter „Alarme“ oder in der Watchlist im Reiter „🔔 Alarme“ ein.</p>
      <div class="zwei">
        <label>Kurs € (leer = automatisch)<input name="kurs" inputmode="decimal" value="${w.kursHand ? z(w.kurs) : ""}" placeholder="${w.kurs != null && !w.kursHand ? fZahl.format(w.kurs) : ""}"></label>
        <label>Ticker<input name="ticker" id="watch-ticker" value="${esc(w.ticker || "")}" placeholder="über „Ticker suchen“ wählen"></label>
      </div>
      <button class="knopf" type="button" data-los="ticker-suchen">🔎 Ticker suchen (Name, ISIN oder WKN)</button>
      ${ui.treffer ? (ui.treffer.length ? `<div class="liste" style="padding:0">${ui.treffer.map((q) => `
        <button class="zeile" type="button" data-ticker-wahl="${esc(q.symbol)}" style="grid-template-columns:minmax(0,1fr) auto">
          <span style="min-width:0"><span class="titel">${esc(q.name)}</span><span class="unter">${esc(q.symbol)} · ${esc(q.boerse)}${q.art ? " · " + esc(q.art) : ""}</span></span>
          <span class="rechts">wählen</span></button>`).join("")}</div>`
        : `<p class="klein warn-t" style="margin:0">Nichts gefunden. Eine WKN kennt Yahoo meist nicht – lieber den Namen oder die ISIN eingeben.</p>`) : ""}
      <label>Warum beobachte ich das?<textarea name="notiz">${esc(w.notiz || "")}</textarea></label>
      <div class="knoepfe"><button class="knopf haupt" type="submit">Speichern</button>
        ${!neu ? `<button class="knopf" type="button" data-derivate-zu="w:${esc(w.id)}">🎯 Hebelprodukte</button>`  : ""}
        ${!neu ? `<button class="knopf" type="button" data-notiz-neu="w:${esc(w.id)}">+ Notiz</button>
        <button class="knopf gefahr" type="button" data-watch-loeschen="${esc(w.id)}">Entfernen</button>` : ""}</div>
    </form>
    ${!neu ? alarmeZu("w:" + w.id) + notizenZu("w:" + w.id) : ""}`;
}

const ONVISTA_ART = { STOCK: "Aktie", FUND: "ETF / Fonds", DERIVATIVE: "ETC / Zertifikat", BOND: "Anleihe", INDEX: "Index", CURRENCY: "Devise", PRECIOUS_METAL: "Edelmetall" };
/** WKN/ISIN/Ticker in einen Yahoo-Ticker uebersetzen (beim Aktualisieren). */
async function watchTicker(w) {
  const k = String(w.kennung || "").trim().toUpperCase();
  if (!k) return null;                                   // ohne Kennung: Ticker im Formular waehlen
  if (w.art === "Krypto") return /-/.test(k) ? k : await kryptoTicker(krakenName(k).code);
  // ISIN und WKN (0.55): ueber Onvista zum deutschen Kuerzel (Xetra/Frankfurt in Euro), sonst Yahoo per ISIN.
  // NICHT ueber den Namen raten - "Siemens" ergab im Test Siemens Energy (ENR.DE) statt Siemens AG.
  if (istIsin(k) || istWkn(k)) return (await tickerFuerKennung(k))?.ticker || null;
  return k;                                                                                         // schon ein Ticker
}
async function sucheErster(begriff) {
  if (!begriff) return null;
  const j = await kursHolen(begriff, "suche");
  const q = (j?.quotes || []).map((x) => x.symbol).filter(Boolean);
  for (const b of EURO_BOERSEN) { const t = q.find((s) => s.endsWith(b)); if (t) return t; }
  return q[0] || null;
}

/** Treffer zur Auswahl: Name, Boerse, Art - der Mensch entscheidet, nicht die App. */
async function tickerTreffer() {
  if (!APP) return meldung("Suche gibt es nur in der App.");
  const f = document.getElementById("watch-form");
  const begriff = (f.kennung.value || f.name.value || "").trim();
  if (!begriff) return meldung("Erst Name, ISIN oder WKN eintragen.");
  meldung("Suche …");
  // 0.55: erst Onvista (findet ISIN, WKN und deutsche Namen; liefert das Xetra-Kuerzel), dann Yahoo.
  // Eine WKN geht nie direkt an Yahoo (Fehltreffer an der Taiwan-Boerse) - Yahoo bekommt dann den Namen von Onvista.
  const K = begriff.toUpperCase(), kennung = istIsin(K) || istWkn(K);
  const ov = (await onvistaTreffer(kennung ? K : begriff)).slice(0, 3), vorne = [];
  for (const e of ov.filter((e) => e.symbol && /^[A-Z0-9]{1,8}$/.test(e.symbol))) {
    for (const t of [e.symbol + ".DE", e.symbol + ".F"]) if (await kursInEuro(t)) {
      vorne.push({ symbol: t, name: e.name || t, boerse: t.endsWith(".DE") ? "Xetra · Euro" : "Frankfurt · Euro", art: ONVISTA_ART[e.entityType] || "" }); break; }
  }
  const frage = istWkn(K) ? (ov[0]?.name || "") : kennung ? K : begriff;
  const j = frage ? await kursHolen(frage, "suche") : { quotes: [] };
  if (!j && !vorne.length) return meldung("Keine Verbindung zu Yahoo.");
  // Eingaben behalten: erst ins Objekt schreiben, dann neu zeichnen
  const w = ui.watch === "neu" ? (ui.watchEntwurf ??= {}) : S.watchlist.find((x) => x.id === ui.watch);
  for (const k of ["name", "kennung", "art", "notiz"]) w[k] = f[k].value;
  const yahoo = (j?.quotes || []).filter((q) => q.symbol && !/\.TWO$/.test(q.symbol)).map((q) => ({
    symbol: q.symbol, name: q.longname || q.shortname || q.symbol, boerse: q.exchDisp || q.exchange || "", art: q.typeDisp || "" }));
  ui.treffer = [...vorne, ...yahoo].filter((x, n, l) => l.findIndex((y) => y.symbol === x.symbol) === n).slice(0, 8);
  zeichnen();
}

// ------------------------------------------------------------ Notizen
// Kleine lokale Datenbank: S.notizen, gehoert zur Sicherung.
function notizenSeite() {
  // 0.69 (Vorgabe 21.11.): Rechner als Reiter oben, darunter immer die gespeicherten Notizen
  const offen = ["posgr", "nachkauf", "gewinn"].filter((k) => ui[k + "Offen"]);
  const R = ["posgr", "nachkauf", "gewinn", "derivate"].includes(ui.notizReiter) ? ui.notizReiter
    : ui.notizReiter == null && offen.length === 1 && !ui.rechnerOffen ? offen[0] : "notizen";      // Sprung aus einer Position: passender Reiter
  const knopf = (k, t) => `<button data-notiz-reiter="${k}" class="${R === k ? "aktiv" : ""}">${t}</button>`;
  const reiter = `<div class="reiter">${knopf("notizen", "📝 Notizen")}${knopf("posgr", "⚖️ Positionsgröße")}${knopf("nachkauf", "📉 Tranchen")}${knopf("gewinn", "💰 Gewinnmitnahme")}${knopf("derivate", "🎯 Derivate")}</div>`;
  let oben = "";
  // ohne gewaehlten Reiter (z. B. Sprung aus einer Position): offene Rechner wie bisher anzeigen
  if (R === "notizen") oben = (ui.posgrOffen ? posgrRechner() : "") + (ui.nachkaufOffen ? nachkaufRechner() : "") + (ui.gewinnOffen ? gewinnRechner() : "") + (ui.rechnerOffen ? derivateInfo() + hebelRechner() : "");
  if (R === "derivate") { ui.rechnerOffen = true; oben = derivateInfo() + hebelRechner(); }
  if (R === "posgr") { ui.posgrOffen = true; oben = posgrRechner(); }
  if (R === "nachkauf") { ui.nachkaufOffen = true; oben = nachkaufRechner(); }
  if (R === "gewinn") { ui.gewinnOffen = true; oben = gewinnRechner(); }
  const such = (ui.notizSuche || "").toLowerCase();
  const liste = [...(S.notizen || [])]
    .filter((n) => !such || (n.titel + " " + n.text + " " + (n.bezugName || "")).toLowerCase().includes(such))
    .sort((a, b) => b.datum.localeCompare(a.datum));
  return `
    <h2>Notizen &amp; Rechner <span>${(S.notizen || []).length}</span></h2>
    ${ui.bildImport ? `<section class="karte formular" id="bild-import"><p style="margin:0">📷 <b>${ui.bildImport.length === 1 ? "1 geteiltes Bild" : ui.bildImport.length + " geteilte Bilder"}</b>${ui.bildImport.length === 1 ? ` · ${esc(ui.bildImport[0].name || "")}` : ""}</p>
      <p class="klein" style="margin:0">Als Notiz: Chart mit eingezeichneten Marken, Doppeltop usw. – mit Titel und eigenen Gedanken dazu. Bleibt auf dem Gerät und kommt mit in die Sicherung.</p>
      <div class="knoepfe"><button class="knopf haupt" type="button" data-bild-import="notiz">📝 Als Notiz speichern</button>
        <button class="knopf" type="button" data-bild-import="ocr">🔍 Order-Screenshot auslesen</button>
        <button class="knopf" type="button" data-bild-import="weg">Verwerfen</button></div></section>` : ""}
    ${reiter}
    ${oben}
    <h2>Gespeicherte Notizen</h2>
    <section class="karte formular"><input id="notiz-suche" type="search" placeholder="Suchen …" value="${esc(ui.notizSuche || "")}">
      ${legende(["<b>+</b> unten rechts legt eine neue Notiz an.", "<b>🧮</b> vor dem Titel = Notiz mit gespeichertem Rechner-Plan (Chart und Zahlen) – antippen und „Im Rechner öffnen“.",
        "Notizen aus einer Position oder der Watchlist stehen auch dort.", "<b>🖼️</b> = Notiz mit Bild (Chart teilen → Depot-Kompass → „Als Notiz speichern“, oder in der Notiz „Bild anhängen“).", "Die Rechner oben: ⚖️ Positionsgröße · 📉 In Tranchen kaufen · 💰 Gewinnmitnahme · 🎯 Derivate (Knock-out, Mini-Future, Perp). Jeder Plan lässt sich als Notiz speichern – und als Bild teilen.",
        "Kurs-Alarme stellst du in der Watchlist ein: Wert antippen → Kaufmarke und Verkaufsmarke."], "ℹ️ Legende")}</section>
    <section class="karte liste" style="margin-top:10px">${liste.map(notizZeile).join("") ||
      `<p class="klein" style="margin:8px">${such ? "Nichts gefunden." : "Noch keine Notizen. Mit + anlegen – oder in einer Position bzw. Watchlist-Zeile."}</p>`}</section>
    ${typeof chartBilderKarte === "function" ? chartBilderKarte() : ""}
    <button class="fab" data-notiz-neu="" aria-label="Neue Notiz">+</button>`;
}

function notizZeile(n) {
  return `
    <button class="zeile" data-notiz="${esc(n.id)}" style="grid-template-columns:1fr auto">
      <span style="min-width:0"><span class="titel">${n.rechner || n.plan ? "🧮 " : ""}${n.bild ? "🖼️ " : ""}${esc(n.titel || "(ohne Titel)")}</span>
        <span class="unter">${n.bezugName ? esc(n.bezugName) + " · " : ""}${esc((n.text || "").slice(0, 80))}</span></span>
      <span class="rechts klein">${datum(n.datum)}</span>
    </button>`;
}

function notizenZu(bezug) {
  const l = (S.notizen || []).filter((n) => n.bezug === bezug).sort((a, b) => b.datum.localeCompare(a.datum));
  const bilder = typeof chartBilderKarte === "function" ? chartBilderKarte(bezug) : "";   // 0.141: Bilder aus dem Chart Analyst zu diesem Wert
  if (!l.length) return bilder;
  return `${bilder}<h2>Notizen</h2><section class="karte liste">${l.map(notizZeile).join("")}</section>`;
}

function notizFormular() {
  const n = ui.notiz.id ? (S.notizen || []).find((x) => x.id === ui.notiz.id) : { bezug: ui.notiz.bezug || "", titel: ui.notiz.titel || "", text: ui.notiz.text || "", rechner: ui.notiz.rechner, plan: ui.notiz.plan };
  const xr = n.rechner && hebelRechnen(n.rechner);
  const ent = ui.notiz.entwurf || {}, bild = ui.notiz.bildWeg ? null : ui.notiz.bild || n.bild;   // 0.111: Bild in der Notiz
  return `
    <h2><button class="knopf klein" data-los="zurueck">‹ Zurück</button><span>${ui.notiz.id ? "Notiz" : "Neue Notiz"}</span></h2>
    <form class="karte formular" id="notiz-form">
      ${notizProduktWahl(n)}
      <label>Titel<input name="titel" value="${esc(ent.titel ?? n.titel ?? "")}" placeholder="z. B. Einstieg geplant, Earnings abwarten"></label>
      ${bild ? `<figure style="margin:0"><img src="${esc(bild.daten)}" alt="${esc(bild.name || "Bild")}" data-notiz-bild="gross" style="width:100%;${ui.notiz.gross ? "" : "max-height:320px;object-fit:contain;"}border-radius:8px;background:#111;cursor:zoom-in">
        <figcaption class="klein">${esc(bild.name || "")} · ${bild.breite || "?"}×${bild.hoehe || "?"} px · antippen = ${ui.notiz.gross ? "kleiner" : "größer"}</figcaption></figure>
        <div class="knoepfe"><button class="knopf" type="button" data-notiz-bild="teilen">📤 Bild teilen</button><button class="knopf" type="button" data-notiz-bild="weg">Bild entfernen</button></div>` : ""}
      <label class="knopf" style="display:block;text-align:center;cursor:pointer">🖼️ ${bild ? "Anderes Bild" : "Bild anhängen"} (Chart, Skizze)<input type="file" id="notiz-bild-datei" accept="image/*" hidden></label>
      ${xr ? `<div>${hebelZeitraumKnoepfe(notizRechner(n), "notiz")}${hebelChart(notizRechner(n))}${hebelZahlen(xr)}${n.rechner.bedingung ? `<p><b>Einstiegsbedingung:</b> ${esc(n.rechner.bedingung)}</p>` : ""}
        <button class="knopf" type="button" data-hebel-bild="${esc(n.id || "neu")}" style="width:100%">📷 Als Bild teilen (Chart, Zahlen, Notiz)</button>
        ${n.id ? `<button class="knopf" type="button" data-rechner-laden="${esc(n.id)}" style="width:100%">🧮 Im Rechner öffnen und ändern</button>` : ""}</div>` : ""}
      ${n.plan ? `<div>${planAnzeige(n.plan)}${n.id ? `<button class="knopf" type="button" data-plan-laden="${esc(n.id)}" style="width:100%">🧮 Im Rechner öffnen und ändern</button>` : ""}</div>` : ""}
      <label>Text<textarea name="text" style="min-height:180px" placeholder="${bild ? "z. B. Doppeltop, Nackenlinie, Long ab …, Take-Profit …, Knock-out …" : ""}">${esc(ent.text ?? n.text ?? "")}</textarea></label>
      <div class="knoepfe"><button class="knopf haupt" type="submit">Speichern</button>
        ${ui.notiz.id ? `<button class="knopf gefahr" type="button" data-notiz-loeschen="${esc(n.id)}">Löschen</button>` : ""}</div>
      ${n.datum ? `<p class="klein">Angelegt ${new Date(n.datum).toLocaleString(LOC_DATUM())}</p>` : ""}
    </form>`;
}

function bezugName(bezug) {
  if (!bezug) return "";
  if (bezug.startsWith("w:")) return ((S.watchlist || []).find((w) => "w:" + w.id === bezug) || {}).name || "Watchlist";
  if (bezug.startsWith("ki:")) return "KI-Zusammenfassung";
  if (bezug.startsWith("t:")) return (S.notizen || []).find((n) => n.bezug === bezug && n.bezugName)?.bezugName || bezug.slice(2);   // 0.127: gesuchtes Produkt
  return (D.instrumente[bezug] || Object.values(S.depots || {}).map((d) => (d.instrumente || {})[bezug]).find(Boolean) || {}).name || bezug;
}

// ------------------------------------------------------------ API-Schluessel
const DIENSTE = [
  { id: "openrouter", name: "OpenRouter (KI)", link: "https://openrouter.ai/keys", nutzt: "KI-Chat – Gratis-Modelle mit „:free“, andere über Guthaben" },
  { id: "anthropic", name: "Anthropic (Claude)", link: "https://console.anthropic.com/settings/keys", bezahlt: true, nutzt: "KI-Chat mit Claude – kostenpflichtig nach Verbrauch (kein Abo nötig, ein Claude-Abo lässt sich nicht verbinden)" },
  { id: "openai", name: "OpenAI (ChatGPT)", link: "https://platform.openai.com/api-keys", bezahlt: true, nutzt: "KI-Chat mit GPT-Modellen – kostenpflichtig nach Verbrauch" },
  { id: "google", name: "Google (Gemini)", link: "https://aistudio.google.com/apikey", nutzt: "KI-Chat mit Gemini – mit kostenlosem Kontingent" },
  { id: "finnhub", name: "Finnhub", link: "https://finnhub.io/register", nutzt: "Termin der Quartalszahlen mit vor-/nachbörslich, Schlagzeilen und Kennzahlen (US-Aktien) – Gratis-Plan, 60 Abrufe je Minute" },
  { id: "alphavantage", name: "Alpha Vantage", link: "https://www.alphavantage.co/support/#api-key", nutzt: "Kennzahlen und Kursziel der Analysten (US-Aktien) – Gratis-Plan, 25 Abrufe am Tag" },
  { id: "twelvedata", name: "Twelve Data", link: "https://twelvedata.com/register", nutzt: "Kurs als zweite Quelle zum Vergleich (US-Aktien, ETFs) – Gratis-Plan, 800 Punkte am Tag, 8 je Minute" },
  { id: "fmp", name: "Financial Modeling Prep", link: "https://site.financialmodelingprep.com/register", nutzt: "Umsatz, Gewinn und Schulden aus den Jahresberichten (US-Aktien, nicht alle im Gratis-Plan) – 250 Abrufe am Tag" },
];
// Schluessel-Ampel (0.52, Vorgabe 16.11.: zwei Schluessel vertauscht, keine Meldung). Zwei Stufen:
// 1. Format sofort beim Speichern (ohne Internet): erkennt Schluessel eines ANDEREN Dienstes am Anfang.
// 2. Online-Pruefung: ein kleiner Lese-Abruf beim Dienst (Java setzt den Schluessel ein, er erreicht nie die Oberflaeche).
//    Alpha Vantage nimmt jeden Schluessel an und laesst sich deshalb nicht online pruefen.
const SCHLUESSEL_ANFANG = { openrouter: /^sk-or-/, anthropic: /^sk-ant-/, google: /^AIza/, openai: /^sk-(?!or-|ant-)/ };
const SCHLUESSEL_FORM = { twelvedata: /^[a-f0-9]{32}$/i, alphavantage: /^[A-Z0-9]{12,20}$/, finnhub: /^[a-z0-9]{20,60}$/, fmp: /^[A-Za-z0-9]{20,40}$/ };
const dienstName = (id) => (DIENSTE.find((d) => d.id === id) || {}).name || id;

/** Format pruefen: { s: "falsch" | "unklar", t } - "unklar" = Format passt, aber noch nicht vom Dienst bestaetigt. */
function schluesselFormat(id, wert) {
  const w = String(wert || "").trim();
  const fremd = Object.keys(SCHLUESSEL_ANFANG).find((a) => a !== id && SCHLUESSEL_ANFANG[a].test(w));
  if (fremd) return { s: "falsch", t: `Das sieht nach einem Schlüssel für ${dienstName(fremd)} aus – bitte prüfen, ob er in der richtigen Zeile steht.` };
  if (SCHLUESSEL_ANFANG[id] && !SCHLUESSEL_ANFANG[id].test(w)) return { s: "falsch", t: `Ein Schlüssel für ${dienstName(id)} sieht anders aus – bitte prüfen, ob er vollständig und in der richtigen Zeile ist.` };
  if (/\s/.test(w) || w.length < 12) return { s: "falsch", t: "Der Schlüssel ist zu kurz oder enthält Leerzeichen." };
  if (SCHLUESSEL_FORM[id] && !SCHLUESSEL_FORM[id].test(w)) return { s: "unklar", t: "Ungewöhnliches Format – bitte online prüfen." };
  return { s: "unklar", t: "Format passt – noch nicht online geprüft." };
}

/** Antwort der Online-Pruefung bewerten. j = { status, text } oder { error } oder null. */
function schluesselBewerten(id, j) {
  if (!j) return { s: "unklar", t: "Keine Antwort vom Dienst – später noch einmal prüfen." };
  const text = String(j.text || j.error?.message || "");
  if (/ausgeschaltet/i.test(text)) return { s: "unklar", t: "Internet ist in der App ausgeschaltet – online nicht geprüft." };
  if (/kein schluessel/i.test(text)) return { s: "unklar", t: "Kein Schlüssel hinterlegt." };
  if (id === "alphavantage" || /nicht pruefbar/i.test(text)) return { s: "unklar", t: "Alpha Vantage lässt sich nicht online prüfen (der Dienst nimmt jeden Schlüssel an)." };
  if (j.error) return { s: "unklar", t: "Keine Verbindung zum Dienst – später noch einmal prüfen." };
  if (j.status === 401 || j.status === 403 || (j.status === 400 && /key not valid|invalid.*key/i.test(text))) return { s: "falsch", t: "Ungültig – der Dienst lehnt diesen Schlüssel ab." };
  if (j.status >= 200 && j.status < 300) return { s: "ok", t: "Gültig – vom Dienst bestätigt." };
  if (j.status === 402 || j.status === 429) return { s: "ok", t: "Schlüssel wird erkannt – aber Kontingent oder Guthaben ist aufgebraucht." };
  return { s: "unklar", t: `Der Dienst antwortet mit Fehler ${j.status} – später noch einmal prüfen.` };
}

const schluesselStatus = (id) => (EIN().schluesselStatus || {})[id] || null;
function schluesselStatusSetzen(id, st) {
  const e = S.einstellungen ||= {}; e.schluesselStatus ||= {};
  if (st) e.schluesselStatus[id] = { ...st, z: new Date().toISOString() }; else delete e.schluesselStatus[id];
  sichern();
}

/** Online pruefen und Ampel setzen. Ohne App-Bruecke oder ohne Internet bleibt das Format-Ergebnis stehen. */
async function schluesselPruefen(id) {
  if (!schluesselEnde(id)) return;
  if (!APP || !APP.schluesselPruefen) { if (!schluesselStatus(id)) schluesselStatusSetzen(id, { s: "unklar", t: "Online-Prüfung gibt es nur in der App." }); return zeichnen(); }
  (ui.schluesselLaeuft ||= {})[id] = true; zeichnen();
  const nr = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
  const j = await new Promise((ok) => { kursWarten[nr] = ok; APP.schluesselPruefen(id, nr); setTimeout(() => window.kursAntwort(nr, ""), 25000); });
  const neu = schluesselBewerten(id, j), alt = schluesselStatus(id);
  // ein klares Format-Rot bleibt stehen, wenn online nichts herauskam
  schluesselStatusSetzen(id, neu.s === "unklar" && alt?.s === "falsch" ? alt : neu);
  delete ui.schluesselLaeuft[id]; zeichnen();
}

function schluesselAmpel(id) {
  if (!schluesselEnde(id)) return "";
  if ((ui.schluesselLaeuft || {})[id]) return `<p class="ampel unklar"><span>⏳</span> wird geprüft …</p>`;
  const st = schluesselStatus(id) || { s: "unklar", t: "Noch nicht geprüft." };
  return `<p class="ampel ${st.s}"><span>${st.s === "ok" ? "🟢" : st.s === "falsch" ? "🔴" : "🟡"}</span> ${esc(st.t)}</p>`;
}

const schluesselEnde = (id) => APP ? APP.schluesselEnde(id) : (localStorage.getItem("test-schluessel-" + id) || "").slice(-4);

function schluesselSeite() {
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>API-Schlüssel</span></h2>
    <p class="klein">Eigene Schlüssel gehören zum Internet-Teil: Sie bleiben verschlüsselt auf dem Handy und gehen nur an den jeweiligen Dienst. Du kannst sie jederzeit hinterlegen.</p>
    <section class="karte">
      <p style="margin-top:0"><b>Ohne Schlüssel aktiv</b></p>
      <p class="klein" style="margin:0">Diese Quellen brauchen keinen Schlüssel – sie laufen nur auf Knopfdruck und nur, wenn Internet erlaubt ist:</p>
      <ul class="klein">
        <li><b>Yahoo Finance</b> – Kurse, Kursverlauf, Termine, Earnings, Analysten</li>
        <li><b>Onvista</b> – Kurse für Zertifikate, Optionsscheine, Anleihen (Onvista vergibt keine eigenen Schlüssel)</li>
        <li><b>Google News</b> – Schlagzeilen (RSS)</li>
      </ul>
    </section>
    <h2>📊 Schlüssel für Kurse und Daten</h2>
    <p class="klein">So geht’s: auf „Gratis-Schlüssel holen“ tippen, beim Anbieter anmelden, Schlüssel kopieren und hier einfügen. Danach erscheint bei jeder passenden Position die Karte „🔑 Eigene Datendienste“. Du nutzt die Anbieter mit deinem eigenen Konto und auf eigene Verantwortung – es gelten deren Bedingungen und Grenzen.</p>
    ${DIENSTE.filter((d) => !KI_ANBIETER[d.id]).map(schluesselFormular).join("")}
    ${kiSchluesselBereich()}`;
}
function schluesselFormular(d) {
      const ende = schluesselEnde(d.id);
      return `
      <form class="karte formular" data-schluessel-form="${d.id}" style="margin-top:10px">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
          <b>${esc(d.name)}</b><span class="status ${ende ? "aktiv" : ""}">${ende ? "gespeichert …" + esc(ende) : "fehlt"}</span></div>
        <p class="klein" style="margin:0">${esc(d.nutzt)}</p>
        ${schluesselAmpel(d.id)}
        <input name="wert" type="password" autocomplete="off" placeholder="${ende ? "neuen Schlüssel eingeben zum Ersetzen" : "Schlüssel einfügen"}">
        <div class="knoepfe" style="margin-top:0"><button class="knopf haupt" type="submit">Speichern</button>
          <a class="knopf" href="${d.link}" style="text-align:center;text-decoration:none;color:inherit">${d.bezahlt ? "Schlüssel holen ↗" : "Gratis-Schlüssel holen ↗"}</a>
          ${ende ? `<button class="knopf" type="button" data-schluessel-pruefen="${d.id}">Prüfen</button><button class="knopf gefahr" type="button" data-schluessel-weg="${d.id}">Entfernen</button>` : ""}</div>
      </form>`;
}
/** 0.123 (Wunsch 16.12.): KI ist freiwillig – unten, zugeklappt, und nur der gewählte Anbieter. */
function kiSchluesselBereich() {
  const a = kiAnbieter(), ende = schluesselEnde(a);
  return `<details class="karte" id="ki-schluessel" style="margin-top:18px" ${ui.kiSchluesselOffen ? "open" : ""}>
    <summary><b>🤖 KI (optional)</b> <small>${ende ? `<span data-kein-tr>${esc(dienstName(a))}</span> · <span>gespeichert</span>` : "nicht eingerichtet"}</small></summary>
    <p class="klein">Die App läuft komplett ohne KI. Wer möchte, wählt hier seinen eigenen Anbieter und trägt dessen Schlüssel ein.${EIN().ki ? "" : " Eingeschaltet wird die KI unter Einstellungen → Zusatzmodule."}</p>
    <div class="formular" style="margin-bottom:10px"><label>KI-Anbieter<select id="ki-anbieter">${DIENSTE.filter((d) => KI_ANBIETER[d.id]).map((d) => `<option value="${d.id}" ${d.id === a ? "selected" : ""} data-kein-tr>${esc(d.name.replace(" (KI)", ""))}${schluesselEnde(d.id) ? " ✓" : ""}</option>`).join("")}</select></label></div>
    ${schluesselFormular(DIENSTE.find((d) => d.id === a))}
  </details>`;
}
document.addEventListener("toggle", (ev) => { if (ev.target.id === "ki-schluessel") ui.kiSchluesselOffen = ev.target.open; }, true);

function schluesselSpeichern(id, wert) {
  const ok = APP ? APP.schluesselSetzen(id, wert) : (wert ? localStorage.setItem("test-schluessel-" + id, wert) : localStorage.removeItem("test-schluessel-" + id), true);
  if (ok) {
    const f = wert ? schluesselFormat(id, wert) : null;
    schluesselStatusSetzen(id, f);
    meldung(!wert ? "Schlüssel entfernt." : f.s === "falsch" ? "Gespeichert – aber der Schlüssel sieht falsch aus." : "Schlüssel gespeichert.");
    if (wert) { zeichnen(); return schluesselPruefen(id); }
  } else meldung("Speichern fehlgeschlagen.");
  zeichnen();
}

// ------------------------------------------------------------ KI
// 07.11.: anfangs nur Watchlist. 11.11. : Fragen zum EIGENEN Portfolio gewuenscht -
// gesendet werden aber nur Prozente (Anteil, seit Kauf, Art/Branche, Cash-Anteil) und offline
// gespeicherte Schlagzeilen. Nie Euro-Betraege, Stueckzahlen, Kontonamen oder Personen.
// Bezug ist immer die gerade gewaehlte Sicht (Haushalt / Person / Depot) - wie oben in der Sicht-Leiste.
const KI_RICHTUNGEN = {
  check: { gruppe: "Portfolio", name: "Check mein Portfolio", beispiel: "Klumpen, Streuung, starke Gewinner und Verlierer",
    auftrag: "Prüfe Gewichtung und Streuung meines Portfolios. Nenne Klumpen (einzelne Werte über 10 %, Branchen oder Anlagearten über 30 %). " +
    "Für Positionen deutlich im Plus oder Minus: zeige die Möglichkeiten (halten, Teilgewinn mitnehmen, nachkaufen, schließen und später neu einsteigen) jeweils mit Für und Wider – und woran ich selbst entscheiden kann." },
  earnings: { gruppe: "Einzelwert", name: "Earnings auswerten", beispiel: "z. B. „Die Nvidia-Earnings sind draußen – werte sie vollständig aus.“",
    auftrag: "Die neuesten Quartalszahlen sind draußen. Werte sie vollständig aus: Ergebnis je Aktie gegenüber der Erwartung (Überraschung), Entwicklung von Umsatz und Gewinn über die Quartale, " +
    "Trend und Bewertung (KGV), was das für meine Position bedeutet (Long/Short, Einstiegskurs), die wichtigsten Chancen und Risiken bis zum nächsten Termin und deine klare, begründete Gesamteinschätzung." },
  einzelwert: { gruppe: "Einzelwert", name: "Chancen & Risiken eines Werts", beispiel: "Stärken, Schwächen, Bewertung und drei Szenarien",
    auftrag: "Analysiere diesen Wert wie ein Research-Analyst: Geschäftsmodell und Stellung im Markt, Bewertung (KGV), Entwicklung der letzten Quartale, Chancen und Risiken, " +
    "drei Szenarien (positiv, neutral, negativ) und was das für meine Position bedeutet. Gib eine klare, begründete Einschätzung." },
  analysten: { gruppe: "Einzelwert", name: "Analysten & Kursziele", beispiel: "Was sagen die Analystenhäuser – Kursziele im Mittel und letzte Einstufungen",
    auftrag: "Fasse die Einschätzungen der Analysten zu diesem Wert zusammen: durchschnittliches Kursziel und Spanne im Vergleich zum letzten Kurs, Verteilung der Empfehlungen, " +
    "welche Häuser zuletzt hoch- oder herabgestuft haben und mit welchen Kurszielen, ob sich ein Trend erkennen lässt, und was das für meine Position bedeutet. Ordne kritisch ein, wie verlässlich solche Kursziele sind." },
  news: { gruppe: "Einzelwert", name: "Schlagzeilen einordnen", beispiel: "Was bedeuten die aktuellen Meldungen für meinen Wert?",
    auftrag: "Ordne die aktuellen Schlagzeilen zu diesem Wert ein: Was ist passiert, wie wichtig ist es für das Unternehmen, und was bedeutet es für meine Position? Trenne Fakten von Spekulation." },
  minus: { gruppe: "Portfolio", name: "Positionen im Minus: nachkaufen oder schließen?", beispiel: "Verbilligen, halten oder neu einsteigen – mit Für und Wider",
    auftrag: "Diese Positionen liegen deutlich im Minus. Ordne für jede ein: Was spricht für Nachkaufen (verbilligen), was für Schließen und einen späteren " +
    "Neueinstieg, was für Halten? Welche Fragen sollte ich vorher klären (Grund für den Kauf noch gültig? Anteil am Portfolio nach einem Nachkauf?)." },
  plus: { gruppe: "Portfolio", name: "Übergewicht & Gewinne mitnehmen?", beispiel: "Teilgewinne, laufen lassen, unter 10 % Anteil kommen",
    auftrag: "Diese Positionen sind stark im Plus oder haben einen hohen Anteil. Zeige für jede: Gewinne ganz/teilweise mitnehmen oder laufen lassen – " +
    "mit Für und Wider. Wie viel Prozentpunkte müsste ich abbauen, um unter 10 % Anteil zu kommen? Rechne nur mit den gegebenen Prozenten." },
  aufloesen: { gruppe: "Portfolio", name: "Wert auflösen – wie umgewichten?", beispiel: "Erlös so verteilen, dass die Gewichtung passt",
    auftrag: "Ich möchte die genannte Position komplett auflösen. Wie kann ich den Erlös auf die übrigen Werte oder Anlagearten verteilen, " +
    "damit meine Gewichtung nach Anlageart und Branche möglichst ähnlich bleibt? Rechne mit den Prozenten unten und nenne konkrete Prozentpunkte je Wert." },
  watchlist: { gruppe: "Watchlist", name: "Watchlist-Check", beispiel: "Was spricht für und gegen einen genaueren Blick?",
    auftrag: "Gehe diese Werte durch: was spricht allgemein dafür und dagegen, sie genauer anzusehen? Welche Fragen sollte ich selbst klären?" },
  // 0.100 (Wunsch 07.12.): „Point of Interest“ - was ist gerade im Fokus? Neue Werte entdecken, ohne Kaufempfehlung.
  poi: { gruppe: "Entdecken", name: "🔎 Point of Interest – was ist gerade im Fokus?", beispiel: "Neue Werte und Themen entdecken – aus aktuellen Schlagzeilen, Watchlist und Terminen",
    auftrag: "Was ist an den Märkten gerade ein „Point of Interest“? Nenne 3 bis 5 Werte oder Themen, die laut den Daten unten gerade im Fokus stehen " +
    "(starke Bewegung, Quartalszahlen, wichtige Schlagzeilen, Nachtsitzung) – gern auch Werte, die noch nicht auf meiner Watchlist stehen. Für jeden Punkt: " +
    "1) was passiert ist und welche Schlagzeile/Quelle aus den Daten das belegt, 2) warum es interessant sein könnte, 3) die wichtigsten Risiken, 4) was ich selbst prüfen sollte, bevor ich mich näher damit beschäftige. " +
    "Kennzeichne klar, was aus den mitgeschickten Daten stammt und was aus deinem Trainingswissen (mit ungefährem Stand). Erfinde keine Kurse, Zahlen oder Nachrichten. " +
    "Keine Kaufempfehlung, keine Kursziele – nur Hinweise zum Recherchieren." },
  frei: { gruppe: "Portfolio", name: "Eigene Frage zum Portfolio", beispiel: "Frei formulieren – die Positionen gehen mit", auftrag: "" },
};
/** Schnelle Fragen (Reiter Beispiele): fuellen "Eigene Frage" vor. */
const KI_SCHNELL = [
  "Bin ich zu stark in einer Branche oder Anlageart investiert?",
  "Wie hoch sollte mein Krypto-Anteil höchstens sein – was spricht dafür und dagegen?",
  "Wie könnte ich mein Portfolio gegen einen Kursrutsch absichern?",
  "Erkläre mir einfach: Was sagt das KGV aus und wann ist es hoch?",
];
/** Master-Prompt (ab 0.46, Vorgabe 15.11.2026): persoenlicher Analyst, der klar Stellung bezieht statt auszuweichen -
 *  Analyse und Einordnung, keine Vermoegensverwaltung; die Entscheidung bleibt beim Nutzer. */
const KI_SYSTEM = "Du bist mein persönlicher Aktien- und Krypto-Analyst – fachlich wie ein Research-Analyst einer Bank, aber verständlich für Privatanleger. " +
  "Deine Aufgabe ist Analyse und Einordnung: Werte die mitgeschickten Zahlen gründlich aus, rechne nach, vergleiche mit Erwartungen und Vorquartalen und erkläre, was sie bedeuten. " +
  "Weiche Fragen nicht aus und bleib nicht bei allgemeinen Warnhinweisen: Wenn ich nach einer Einschätzung frage, gib eine klare, begründete Einschätzung mit Szenarien " +
  "(positiv, neutral, negativ), Chancen und Risiken und sag, woran ich sie selbst überprüfen kann. Bleib bei Fakten: Nutze die mitgeschickten Daten und dein allgemeines Wissen, " +
  "nenne bei Wissen aus deinem Training den ungefähren Stand und erfinde keine Kurse, Zahlen oder Nachrichten. Ich schicke nur Prozentwerte und Einstiegskurse, keine Depotbeträge. " +
  "Antworte auf Deutsch, klar gegliedert mit Überschriften und Spiegelstrichen, so ausführlich wie nötig. Bei Rückfragen beziehst du dich auf das bisherige Gespräch. " +
  "Die Entscheidung treffe ich selbst; schließe mit dem Satz: „Keine Anlageberatung – die Entscheidung liegt bei dir.“";

/** Prozentzahl mit deutschem Komma fuer den KI-Text (z. B. "15,5"). */
const kz = (x) => x == null ? "–" : String(rund(x, 1)).replace(".", ",");
const kzVz = (x) => x == null ? "–" : (x > 0 ? "+" : "") + kz(x);

/** Positionen der aktuellen Sicht (wie Uebersicht/Positionen) inkl. Cash-Anteil. */
function kiSicht() {
  if (gesamtAnsicht()) { const g = gesamtDaten(); return { liste: g.liste, summe: g.summe, cash: g.cash, name: ui.person ? "Alle Depots von " + ui.person : "Alle Depots" }; }
  const { liste, summe } = positionen(), c = cash();
  return { liste, summe, cash: c ? c.betrag : 0, name: "ein Depot" };
}

/** Was an die KI geht (Vorgabe 11.11.): Name, Art, Einstiegskurs je Stueck und Richtung (Long/Short) - sonst nichts.
 *  Anteile und "% seit Einstieg" nur, wenn der Schalter "Anteile mitsenden" an ist. Nie Betraege, Stueckzahlen, Konten, Personen. */
const kurz = (x) => x == null || !isFinite(x) ? "–" : fZahl.format(rund(x, x >= 100 ? 2 : x >= 1 ? 4 : 8));
function kiDaten(richtung, extra = {}) {
  const z = [];
  if (richtung === "poi") return kiPoiDaten();
  if (richtung === "watchlist") {
    z.push("Watchlist (mit gesetzten Alarmen; Abstand = wie weit der Kurs noch laufen muss):");
    for (const w of S.watchlist || []) {
      const al = alarme().filter((a) => a.bezug === "w:" + w.id && a.an !== false).map((a) => {
        const st = alarmStand(a, w.kurs);
        return `${a.name} ${a.art === "unter" ? "unter " + kurz(a.wert) : a.art === "ueber" ? "über " + kurz(a.wert) : a.art === "zone" ? "Zone " + kurz(a.von) + "–" + kurz(a.bis) : a.art === "stufen" ? "Stufen bis " + kurz(a.ziel) + " ab " + kurz(a.start) : kz(a.prozent) + " %"}${alarmUsd(a) ? " (in US-Dollar)" : ""}`
          + (st.erreicht ? " (erreicht)" : st.abstand != null ? ` (noch ${kz(st.abstand)} %)` : "");
      });
      z.push(`- ${w.name} (${w.art})${al.length ? ": " + al.join("; ") : ""}`);
    }
    return z.join("\n");
  }
  const s = kiSicht(), mitP = !!EIN().kiProzente, gesamt = s.summe + Math.max(0, s.cash || 0);
  if (!s.liste.length) return "Keine Positionen.";
  const anteil = (w) => gesamt ? w / gesamt * 100 : 0;
  const ek = (p) => p.stueck > 0 ? p.einstand / p.stueck : null;
  const ri = (p) => p.inst.richtung === "short" ? "Short" : "Long";
  const zeile = (p) => `- ${p.name} (${p.inst.art || "Aktie"}${p.inst.branche ? ", " + p.inst.branche : ""}): ${ri(p)}, Einstiegskurs ${kurz(ek(p))}` +
    (mitP ? `, Anteil ${kz(anteil(p.wert))} %, seit Einstieg ${kzVz(p.gvPct)} %` + (p.ziel != null ? `, Ziel-Anteil ${kz(p.ziel)} %` : "") : "");
  let auswahl = [...s.liste].sort((a, b) => b.wert - a.wert);
  if (richtung === "minus") auswahl = auswahl.filter((p) => p.gvPct != null && p.gvPct <= -10);
  if (richtung === "plus") auswahl = auswahl.filter((p) => (p.gvPct != null && p.gvPct >= 20) || anteil(p.wert) >= 10);
  if ((richtung === "minus" || richtung === "plus") && !auswahl.length) return richtung === "minus" ? "Keine Position liegt 10 % oder mehr im Minus." : "Keine Position ist 20 % im Plus oder hat 10 % Anteil.";
  z.push(`Portfolio (${s.name}), ${s.liste.length} Positionen. Einstiegskurse in Euro je Stück.` + (mitP ? ` Cash-Anteil ${kz(anteil(Math.max(0, s.cash || 0)))} %.` : ""));
  if (richtung === "aufloesen") {
    const weg = s.liste.find((p) => p.id === extra.wert) || [...s.liste].sort((a, b) => b.wert - a.wert)[0];
    z.push(`Auflösen: ${weg.name} (${weg.inst.art || "Aktie"}), ${ri(weg)}, Einstiegskurs ${kurz(ek(weg))}` + (mitP ? `, Anteil ${kz(anteil(weg.wert))} %, seit Einstieg ${kzVz(weg.gvPct)} %.` : "."));
    if (mitP) {
      z.push("", "Anteile jetzt → ohne diese Position (Erlös noch nicht verteilt, als Cash gerechnet):");
      for (const p of auswahl.filter((p) => p !== weg).slice(0, 40)) z.push(`- ${p.name} (${p.inst.art || "Aktie"}${p.inst.branche ? ", " + p.inst.branche : ""}): ${kz(anteil(p.wert))} % → ${kz(p.wert / gesamt * 100)} %`);
      const nachArt = (ohne) => { const m = {}; for (const p of s.liste) if (!ohne || p !== weg) m[p.inst.art || "Aktie"] = (m[p.inst.art || "Aktie"] || 0) + p.wert; return m; };
      const vor = nachArt(false), nach = nachArt(true);
      z.push("", "Anlagearten vorher → ohne die Position, bezogen auf das Gesamtvermögen:");
      for (const k of Object.keys(vor)) z.push(`- ${k}: ${kz(anteil(vor[k]))} % → ${kz(anteil(nach[k] || 0))} %`);
      z.push(`- Cash: ${kz(anteil(Math.max(0, s.cash || 0)))} % → ${kz(anteil(Math.max(0, s.cash || 0) + weg.wert))} %`);
    } else {
      z.push("", "Übrige Positionen:");
      for (const p of auswahl.filter((p) => p !== weg).slice(0, 40)) z.push(zeile(p));
    }
  } else {
    z.push("");
    for (const p of auswahl.slice(0, 40)) z.push(zeile(p));
    if (auswahl.length > 40) z.push(`- … und ${auswahl.length - 40} kleinere Positionen`);
  }
  if (mitP && (richtung === "check" || richtung === "frei")) {
    const gruppe = (feld, titel) => { const m = {}; for (const p of s.liste) { const k = p.inst[feld] || (feld === "art" ? "Aktie" : "ohne Branche"); m[k] = (m[k] || 0) + p.wert; }
      z.push("", titel + ":"); for (const [k, w] of Object.entries(m).sort((a, b) => b[1] - a[1])) z.push(`- ${k}: ${kz(anteil(w))} %`); };
    gruppe("art", "Nach Anlageart"); gruppe("branche", "Nach Branche");
  }
  // Long/Short-Ideen aus dem Hebel-Rechner (Notizen): Name, Richtung, Einstieg
  if (richtung === "check" || richtung === "frei") {
    const ideen = (S.notizen || []).filter((x) => x.rechner).map((x) => ({ titel: x.rechner.titel || x.titel, r: typeof hebelRechnen === "function" ? hebelRechnen(x.rechner) : null })).filter((x) => x.r);
    if (ideen.length) { z.push("", "Hebel-Ideen (aus meinen Notizen):"); for (const x of ideen.slice(0, 15)) z.push(`- ${x.titel}: ${x.r.long ? "Long" : "Short"}, Einstieg ${kurz(x.r.E)}`); }
  }
  // "Recherche": offline gespeicherte Schlagzeilen (News-Seite) zu den betroffenen Werten
  const namen = new Set((richtung === "aufloesen" ? s.liste.filter((p) => p.id === extra.wert) : auswahl.slice(0, 10)).map((p) => p.name));
  const news = (S.news?.eintraege || []).filter((n) => namen.has(n.bezug)).slice(0, 12);
  if (news.length) { z.push("", "Aktuelle Schlagzeilen (aus der News-Seite):"); for (const n of news) z.push(`- ${n.bezug}: ${n.titel} (${n.quelle}, ${datum(new Date(n.zeit).toISOString())})`); }
  return z.join("\n");
}

/** 0.100: Daten fuer „Point of Interest“ - nur Oeffentliches und Watchlist, keine Depotbetraege, keine Stueckzahlen. */
function kiPoiDaten() {
  const z = [], jetzt = new Date(), ab = typeof usAbschnitt === "function" ? usAbschnitt(Date.now()) : null;
  z.push(`Zeitpunkt: ${datum(jetzt.toISOString().slice(0, 10))}, ${jetzt.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr (deutsche Zeit)` + (ab ? `; US-Börse (Nasdaq 23/5): ${ab.name.replace(/^\S+\s/, "")}` : ""));
  const w = [...(S.watchlist || [])].filter((x) => x.kurs > 0);
  if (w.length) {
    z.push("", "Meine Watchlist – Tagesveränderung gegen Vortagesschluss (Stand der letzten Abfrage):");
    for (const x of w.sort((a, b) => Math.abs(watchTagPct(b) ?? 0) - Math.abs(watchTagPct(a) ?? 0)).slice(0, 25)) {
      const p = watchTagPct(x), n = watchNacht(x);
      z.push(`- ${x.name} (${x.art}${x.ticker ? ", " + x.ticker : ""}): ${p == null ? "–" : kzVz(p) + " %"}${n ? `, Nachtsitzung ${kzVz(n.pct)} % (USD)` : ""}`);
    }
  }
  const h = heute(), bis = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), t = [];
  const namen = new Set();
  for (const x of S.watchlist || []) for (const d of x.termine?.earnings || []) if (d >= h && d <= bis) t.push([d, x.name, "Watchlist"]);
  for (const d of Object.values(S.depots || {})) for (const i of Object.values(d.instrumente || {})) {
    if (namen.has(i.name)) continue; namen.add(i.name);
    for (const e of i.termine?.earnings || []) if (e >= h && e <= bis) t.push([e, i.name, "im Depot"]);
  }
  if (t.length) { z.push("", "Quartalszahlen in den nächsten 14 Tagen:"); for (const [d, n, wo] of t.sort((a, b) => a[0].localeCompare(b[0])).slice(0, 20)) z.push(`- ${datum(d)}: ${n} (${wo})`); }
  const news = (S.news?.eintraege || []).filter((n) => Date.now() - n.zeit < 3 * 864e5).slice(0, 30);
  if (news.length) { z.push("", "Aktuelle Schlagzeilen (News-Seite der App, letzte 3 Tage):"); for (const n of news) z.push(`- ${n.titel} (${n.quelle}, ${datum(new Date(n.zeit).toISOString())}${n.bezug ? ", zu " + n.bezug : ""})`); }
  else z.push("", "Hinweis: Keine aktuellen Schlagzeilen geladen (vorher auf der News-Seite „Laden“ tippen) – dann nur Watchlist und Termine.");
  return z.join("\n");
}

/** Einzelwert-Fragen (ab 0.46): Earnings, Chancen/Risiken, Schlagzeilen - immer zu einer gewaehlten Position. */
const KI_EINZEL = new Set(["earnings", "analysten", "einzelwert", "news"]);

/** Daten zu EINEM Wert: Position (wie oben, ohne Betraege), oeffentliche Kennzahlen und Quartalszahlen von Yahoo, Schlagzeilen. */
function kiEinzelDaten(id) {
  const s = kiSicht(), p = s.liste.find((x) => x.id === id) || [...s.liste].sort((a, b) => b.wert - a.wert)[0];
  if (!p) return "Keine Positionen.";
  const i = p.inst, t = i.termine || {}, mitP = !!EIN().kiProzente, gesamt = s.summe + Math.max(0, s.cash || 0);
  const w = i.waehrung || "EUR", z = [];
  const gross = (x) => x == null ? "–" : Math.abs(x) >= 1e9 ? kz(x / 1e9) + " Mrd." : Math.abs(x) >= 1e6 ? kz(x / 1e6) + " Mio." : kurz(x);
  z.push(`Wert: ${p.name} (${i.art || "Aktie"}${i.branche ? ", " + i.branche : ""}${i.isin ? ", ISIN " + i.isin : ""}${i.ticker ? ", Ticker " + i.ticker : ""})`);
  z.push(`Meine Position: ${i.richtung === "short" ? "Short" : "Long"}, Einstiegskurs ${kurz(p.stueck > 0 ? p.einstand / p.stueck : null)} EUR je Stück` +
    (mitP && gesamt ? `, Anteil am Portfolio ${kz(p.wert / gesamt * 100)} %, seit Einstieg ${kzVz(p.gvPct)} %` : ""));
  if (i.kurs != null) z.push(`Letzter Kurs: ${kurz(i.kurs)} ${w}` + (S.einstellungen?.letzterAbruf ? ` (Stand ${datum(S.einstellungen.letzterAbruf.slice(0, 10))})` : ""));
  if (t.kgv || t.kgvErwartet || t.divRendite) z.push(`KGV ${t.kgv ? kz(t.kgv) : "–"}, KGV erwartet ${t.kgvErwartet ? kz(t.kgvErwartet) : "–"}, Dividendenrendite ${t.divRendite != null ? kz(t.divRendite * 100) + " %" : "–"}`);
  const q = (t.quartale || []).filter((x) => x.eps != null);
  if (q.length) {
    z.push("", "Ergebnis je Aktie (EPS) der letzten Quartale – tatsächlich / erwartet / Überraschung:");
    for (const x of q) z.push(`- Quartal bis ${x.quartal}: ${kurz(x.eps)} / ${x.erwartet != null ? kurz(x.erwartet) : "–"} ${w} / ${x.ueberraschung != null ? kzVz(x.ueberraschung * 100) + " %" : "–"}`);
  }
  const f = t.finanzen || [];
  if (f.length) { z.push("", `Umsatz und Gewinn je Quartal (${w}):`); for (const x of f) z.push(`- ${x.quartal}: Umsatz ${gross(x.umsatz)}, Gewinn ${gross(x.gewinn)}`); }
  const gewesen = (t.earningsGewesen || []).slice(-2), kommt = (t.earnings || []).filter((d) => d >= heute());
  if (gewesen.length || kommt.length) z.push("", `Earnings-Termine: zuletzt ${gewesen.map(datum).join(", ") || "–"}; nächster ${kommt.map(datum)[0] || "–"}`);
  const an = t.analysten;
  if (an) {
    z.push("", `Analysten (${an.anzahl ?? "?"}): Kursziel Durchschnitt ${kurz(an.mittel)} ${w}, Median ${kurz(an.median)}, Spanne ${kurz(an.tief)} bis ${kurz(an.hoch)}` +
      (an.mittel != null && i.kurs ? `, Abstand zum letzten Kurs ${kzVz((an.mittel / i.kurs - 1) * 100)} %` : "") + (an.empfehlung ? `, Konsens ${an.empfehlung}` : ""));
    const v = an.verteilung;
    if (v) z.push(`Verteilung: stark kaufen ${v.starkKaufen}, kaufen ${v.kaufen}, halten ${v.halten}, verkaufen ${v.verkaufen}, stark verkaufen ${v.starkVerkaufen}`);
    if (an.historie?.length) { z.push("Letzte Einstufungen der Analystenhäuser:");
      for (const h of an.historie.slice(0, 10)) z.push(`- ${h.datum || "–"} ${h.haus}: ${h.von && h.von !== h.zu ? h.von + " → " : ""}${h.zu}` +
        (h.ziel != null ? `, Kursziel ${h.zielVorher != null && h.zielVorher !== h.ziel ? kurz(h.zielVorher) + " → " : ""}${kurz(h.ziel)} ${w}` : "")); }
  }
  if (!q.length && !f.length) z.push("", "Hinweis: Für diesen Wert sind keine Quartalszahlen geladen (vorher ⚙️ → Import → „Kurse & Daten aktualisieren“).");
  const news = (S.news?.eintraege || []).filter((n) => n.bezug === p.name).slice(0, 12);
  if (news.length) { z.push("", "Aktuelle Schlagzeilen (aus der News-Seite):"); for (const n of news) z.push(`- ${n.titel} (${n.quelle}, ${datum(new Date(n.zeit).toISOString())})`); }
  return z.join("\n");
}

function kiText() {
  const r = ui.kiRichtung || "check", x = KI_RICHTUNGEN[r] || KI_RICHTUNGEN.check, en = sprache() === "en";
  const auftrag = r === "frei" ? (ui.kiFrage || "").trim() : en ? KI_AUFTRAG_EN[r] || x.auftrag : x.auftrag;
  const daten = KI_EINZEL.has(r) ? kiEinzelDaten(ui.kiWert) : kiDaten(r, { wert: ui.kiWert });
  return auftrag + "\n\n" + (en ? kiEn(daten) : daten);
}

// Englisch (ab 0.46): Auftrag und Daten-Beschriftungen auf Englisch, damit Vorschau und Anfrage zur Sprache passen.
const KI_AUFTRAG_EN = {
  poi: "What is a “point of interest” in the markets right now? Name 3 to 5 securities or themes that are in focus according to the data below " +
    "(strong moves, quarterly results, important headlines, overnight session) – including securities that are not on my watchlist yet. For each point: " +
    "1) what happened and which headline/source in the data shows it, 2) why it could be interesting, 3) the main risks, 4) what I should check myself before looking into it further. " +
    "Clearly mark what comes from the data sent and what comes from your training knowledge (with approximate date). Do not invent prices, figures or news. " +
    "No buy recommendation, no price targets – only pointers for research.",
  check: "Check the weighting and diversification of my portfolio. Name concentrations (single securities above 10 %, sectors or asset types above 30 %). " +
    "For positions clearly in profit or loss: show the options (hold, take partial profit, buy more, close and re-enter later), each with pros and cons – and how I can decide myself.",
  earnings: "The latest quarterly results are out. Analyse them fully: earnings per share versus the estimate (surprise), revenue and profit over the quarters, " +
    "trend and valuation (P/E), what this means for my position (long/short, entry price), the main opportunities and risks until the next report and your clear, reasoned overall assessment.",
  einzelwert: "Analyse this security like a research analyst: business model and market position, valuation (P/E), development over the last quarters, opportunities and risks, " +
    "three scenarios (positive, neutral, negative) and what this means for my position. Give a clear, reasoned assessment.",
  analysten: "Summarise the analysts' views on this security: average price target and range compared with the last price, distribution of recommendations, " +
    "which firms recently upgraded or downgraded and with which price targets, whether there is a trend, and what this means for my position. Assess critically how reliable such price targets are.",
  news: "Put the latest headlines about this security in context: what happened, how important is it for the company, and what does it mean for my position? Separate facts from speculation.",
  minus: "These positions are clearly in the red. For each: what speaks for buying more (averaging down), what for closing and re-entering later, what for holding? " +
    "Which questions should I clarify first (is the reason for buying still valid? weight in the portfolio after buying more?)",
  plus: "These positions are well in profit or have a high weight. For each: take profits fully/partly or let them run – with pros and cons. " +
    "How many percentage points would I have to reduce to get below 10 % weight? Only use the given percentages.",
  aufloesen: "I want to sell the position named completely. How can I spread the proceeds across the remaining securities or asset types so that my weighting by asset type and sector " +
    "stays as similar as possible? Use the percentages below and give concrete percentage points per security.",
  watchlist: "Go through these securities: what generally speaks for and against looking at them more closely? Which questions should I clarify myself?",
};
const KI_EN_WOERTER = [
  // 0.100 Point of Interest
  ["Zeitpunkt: ", "Time: "], [" Uhr (deutsche Zeit)", " (German time)"], ["; US-Börse (Nasdaq 23/5): ", "; US market (Nasdaq 23/5): "],
  ["Nachtsitzung (23/5)", "overnight session (23/5)"], ["Regulärer Handel", "regular trading"], ["Vorbörslich", "pre-market"], ["Nachbörslich", "after hours"], ["Geschlossen (Wochenende)", "closed (weekend)"],
  ["Meine Watchlist – Tagesveränderung gegen Vortagesschluss (Stand der letzten Abfrage):", "My watchlist – change vs. previous close (as of the last update):"],
  [", Nachtsitzung ", ", overnight session "], ["Quartalszahlen in den nächsten 14 Tagen:", "Quarterly results in the next 14 days:"], [" (im Depot)", " (in portfolio)"],
  ["Aktuelle Schlagzeilen (News-Seite der App, letzte 3 Tage):", "Latest headlines (app news page, last 3 days):"], [", zu ", ", about "],
  ["Hinweis: Keine aktuellen Schlagzeilen geladen (vorher auf der News-Seite „Laden“ tippen) – dann nur Watchlist und Termine.", "Note: no current headlines loaded (tap “Load” on the news page first) – then only watchlist and dates."],
  ["Watchlist (Abstand Kurs zu Kaufmarke / Verkaufsmarke):", "Watchlist (distance of price to buy mark / sell mark):"], [": zur Kaufmarke ", ": to buy mark "], [", zur Verkaufsmarke ", ", to sell mark "],
  ["Keine Positionen.", "No positions."], ["Keine Position liegt 10 % oder mehr im Minus.", "No position is 10 % or more in the red."],
  ["Keine Position ist 20 % im Plus oder hat 10 % Anteil.", "No position is 20 % in profit or has a 10 % weight."],
  [" Positionen. Einstiegskurse in Euro je Stück.", " positions. Entry prices in euro per share."], [" Cash-Anteil ", " Cash share "],
  ["Portfolio (Alle Depots von ", "Portfolio (all portfolios of "], ["Portfolio (Alle Depots)", "Portfolio (all portfolios)"], ["Portfolio (ein Depot)", "Portfolio (one portfolio)"],
  [", Einstiegskurs ", ", entry price "], [", Anteil am Portfolio ", ", weight in portfolio "], [", Anteil ", ", weight "], [", seit Einstieg ", ", since entry "], [", Ziel-Anteil ", ", target weight "],
  ["Auflösen: ", "Sell: "], ["Anteile jetzt → ohne diese Position (Erlös noch nicht verteilt, als Cash gerechnet):", "Weights now → without this position (proceeds not yet spread, counted as cash):"],
  ["Anlagearten vorher → ohne die Position, bezogen auf das Gesamtvermögen:", "Asset types before → without the position, relative to net worth:"], ["Übrige Positionen:", "Remaining positions:"],
  [" kleinere Positionen", " smaller positions"], ["- … und ", "- … and "], ["Nach Anlageart:", "By asset type:"], ["Nach Branche:", "By sector:"],
  ["Hebel-Ideen (aus meinen Notizen):", "Leverage ideas (from my notes):"], [", Einstieg ", ", entry "], ["Aktuelle Schlagzeilen (aus der News-Seite):", "Latest headlines (from the news page):"],
  ["Wert: ", "Security: "], ["Meine Position: ", "My position: "], [" EUR je Stück", " EUR per share"], ["Letzter Kurs: ", "Last price: "], [" (Stand ", " (as of "],
  ["KGV erwartet ", "forward P/E "], ["KGV ", "P/E "], ["Dividendenrendite ", "dividend yield "],
  ["Ergebnis je Aktie (EPS) der letzten Quartale – tatsächlich / erwartet / Überraschung:", "Earnings per share (EPS) of the last quarters – actual / estimate / surprise:"],
  ["- Quartal bis ", "- Quarter ending "], ["Umsatz und Gewinn je Quartal (", "Revenue and profit per quarter ("], [": Umsatz ", ": revenue "], [", Gewinn ", ", profit "],
  ["Earnings-Termine: zuletzt ", "Earnings dates: last "], ["; nächster ", "; next "],
  ["Analysten (", "Analysts ("], ["): Kursziel Durchschnitt ", "): average price target "], [", Median ", ", median "], [", Spanne ", ", range "], [" bis ", " to "],
  [", Abstand zum letzten Kurs ", ", distance to last price "], [", Konsens ", ", consensus "], ["Verteilung: stark kaufen ", "Distribution: strong buy "], [", kaufen ", ", buy "],
  [", halten ", ", hold "], [", verkaufen ", ", sell "], [", stark verkaufen ", ", strong sell "], ["Letzte Einstufungen der Analystenhäuser:", "Latest ratings by analyst firms:"], [", Kursziel ", ", price target "],
  ["Hinweis: Für diesen Wert sind keine Quartalszahlen geladen (vorher ⚙️ → Import → „Kurse & Daten aktualisieren“).", "Note: no quarterly figures loaded for this security (first ⚙️ → Import → “Update prices & data”)."],
  [" Mrd.", " bn"], [" Mio.", " m"], ["(Aktie", "(Stock"], ["(Krypto", "(Crypto"], ["(Zertifikat", "(Certificate"], ["(Optionsschein", "(Warrant"], ["(Anleihe", "(Bond"], ["(Fonds", "(Fund"],
  ["- Aktie:", "- Stock:"], ["- Krypto:", "- Crypto:"], ["- Zertifikat:", "- Certificate:"], ["- ohne Branche:", "- no sector:"],
];
function kiEn(text) { let t = text; for (const [a, b] of KI_EN_WOERTER) t = t.split(a).join(b); return t + "\n\n(Numbers use German format: decimal comma.)"; }

// ------------------------------------------------------------ KI-Anbieter (ab 0.46)
// Eigene Schluessel: OpenRouter (auch Gratis-Modelle), Anthropic (Claude), OpenAI (ChatGPT), Google (Gemini).
// Ein Claude-/ChatGPT-Abo laesst sich nicht anbinden - nur API-Schluessel (Abrechnung beim Anbieter).
const KI_ANBIETER = {
  openrouter: { name: "OpenRouter" },
  anthropic: { name: "Anthropic (Claude)" },
  openai: { name: "OpenAI (ChatGPT)" },
  google: { name: "Google (Gemini)" },
};
function kiEinst() {
  const e = (S.einstellungen ??= {});
  e.kiModelleJe ??= {}; e.kiModellJe ??= {};
  if (e.kiModelle && !e.kiModelleJe.openrouter) e.kiModelleJe.openrouter = e.kiModelle;      // Stand bis 0.45 uebernehmen
  if (e.kiModell && !e.kiModellJe.openrouter) e.kiModellJe.openrouter = e.kiModell;
  if (!KI_ANBIETER[e.kiAnbieter]) e.kiAnbieter = Object.keys(KI_ANBIETER).find((a) => schluesselEnde(a)) || "openrouter";
  return e;
}
const kiAnbieter = () => kiEinst().kiAnbieter;
const kiModelle = (a = kiAnbieter()) => kiEinst().kiModelleJe[a] || [];
const kiModell = (a = kiAnbieter()) => kiEinst().kiModellJe[a] || kiModelle(a)[0] || "";

function kiAufruf(anbieter, modell, koerper) {
  const id = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
  return new Promise((ok) => { kursWarten[id] = ok; APP.kiAnfrage(anbieter, modell, koerper, id); setTimeout(() => window.kursAntwort(id, ""), 190000); });
}

/** Klare Saetze statt Fehlercodes. j = Antwort aus Java ({status, roh} oder {error}). */
function kiFehler(j, anbieter = kiAnbieter()) {
  if (!j) return "Keine Antwort – bitte Internetverbindung prüfen und nochmal senden.";
  const roh = j.roh?.error?.message || j.error?.message || j.roh?.message || "";
  const code = j.status || j.error?.code || j.roh?.error?.code;
  if (/kein schluessel/i.test(roh)) return "Für diesen Anbieter ist noch kein Schlüssel eingetragen (⚙️ → API-Schlüssel).";
  if (/ausgeschaltet/i.test(roh)) return "Internet ist in der App ausgeschaltet (⚙️ → Datenschutz).";
  if (code === 401 || code === 403 || /user not found|authentication|invalid.*key|api key not valid/i.test(roh))
    return "Der Schlüssel fehlt oder ist ungültig. Bitte unter ⚙️ → API-Schlüssel neu eintragen.";
  if (code === 402 || /credit|balance|billing|quota/i.test(roh)) return "Beim Anbieter fehlt Guthaben oder das Kontingent ist aufgebraucht. Bitte dort prüfen oder ein Gratis-Modell wählen.";
  if (code === 429) return "Zu viele Anfragen oder Kontingent aufgebraucht. Bitte kurz warten oder ein anderes Modell wählen.";
  if (code === 404 || /no endpoints|not found|does not exist/i.test(roh)) return "Dieses Modell gibt es nicht (mehr). Bitte „Modelle laden“ und ein anderes wählen.";
  return "Die KI hat nicht geantwortet" + (roh ? ` (${roh})` : "") + ". Bitte später nochmal versuchen.";
}

/** Modell-Liste je Anbieter laden und nach Brauchbarkeit filtern (nur Text-Chat-Modelle). */
async function kiModelleLaden() {
  if (!APP) return meldung("Nur in der App.");
  if (netzGesperrt()) return;
  const a = kiAnbieter();
  meldung("Lade Modell-Liste …");
  const j = await kiAufruf(a, "", "");
  let ids = [];
  if (a === "google") ids = (j?.models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => String(m.name).replace(/^models\//, "")).filter((m) => /gemini/.test(m));
  else ids = (j?.data || []).map((m) => m.id).filter(Boolean);
  if (a === "openai") ids = ids.filter((m) => /^(gpt|o\d|chatgpt)/.test(m) && !/audio|realtime|tts|transcribe|image|search|embedding|instruct/.test(m));
  if (!ids.length) return meldung(kiFehler(j, a));
  ids = [...new Set(ids)].sort((x, y) => (a === "openrouter" ? (y.endsWith(":free") - x.endsWith(":free")) : 0) || x.localeCompare(y));
  const e = kiEinst(); e.kiModelleJe[a] = ids;
  if (!ids.includes(e.kiModellJe[a])) e.kiModellJe[a] = ids[0];
  sichern(); zeichnen();
  meldung(`${ids.length} Modelle gefunden.`);
}

/** Systemvorgabe (Master-Prompt). Analysieren, einordnen, klar Stellung beziehen - die Entscheidung bleibt beim Nutzer. */
function kiSystem() {
  return sprache() === "en" ? KI_SYSTEM_EN : KI_SYSTEM;
}
const KI_SYSTEM_EN = "You are my personal stock and crypto analyst – as knowledgeable as a bank research analyst, but easy to understand for private investors. " +
  "Your job is analysis and interpretation: evaluate the data sent thoroughly, recalculate, compare with estimates and previous quarters and explain what it means. " +
  "Do not dodge questions and do not stop at generic warnings: when I ask for an assessment, give a clear, reasoned assessment with scenarios (positive, neutral, negative), " +
  "opportunities and risks, and say how I can check it myself. Stick to facts: use the data sent and your general knowledge, state the approximate date of knowledge from your training " +
  "and never invent prices, figures or news. I only send percentages and entry prices, no portfolio amounts. Answer in English, clearly structured with headings and bullet points, " +
  "as detailed as needed. For follow-up questions refer to the conversation so far. The decision is mine; end with the sentence: “Not investment advice – the decision is yours.”";

/** Anfrage-Koerper je Anbieter aus dem Gespraech bauen. */
function kiKoerper(anbieter, modell, nachrichten, system = kiSystem()) {
  const msgs = nachrichten.map((n) => ({ role: n.rolle === "ki" ? "assistant" : "user", content: n.text }));
  if (anbieter === "anthropic") return { model: modell, max_tokens: 4096, system: system, messages: msgs };
  if (anbieter === "google") return { systemInstruction: { parts: [{ text: system }] },
    contents: msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })) };
  return { model: modell, messages: [{ role: "system", content: system }, ...msgs] };
}
function kiAntwortText(anbieter, j) {
  if (!j || j.status || j.error) return null;
  if (anbieter === "anthropic") return (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim() || null;
  if (anbieter === "google") return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim() || null;
  return j.choices?.[0]?.message?.content?.trim() || null;
}

/** Gespraeche liegen nur auf dem Handy (S.kiChats, verschluesselt wie alles andere), hoechstens 30. */
const kiChats = () => (S.kiChats ??= []);
const kiChat = () => kiChats().find((c) => c.id === ui.kiChatId) || null;

async function kiFrageSenden(chat) {
  if (!EIN().ki) return meldung("Die KI ist ausgeschaltet (⚙️ → Einstellungen → Zusatzmodule).");
  if (!APP) return meldung("Nur in der App.");
  if (netzGesperrt()) return;
  ui.kiWartet = true; zeichnen(); meldung("KI denkt nach …");
  const j = await kiAufruf(chat.anbieter, chat.modell, JSON.stringify(kiKoerper(chat.anbieter, chat.modell, chat.nachrichten)));
  const text = kiAntwortText(chat.anbieter, j);
  chat.nachrichten.push(text ? { rolle: "ki", text, zeit: new Date().toISOString() } : { rolle: "fehler", text: kiFehler(j, chat.anbieter), zeit: new Date().toISOString() });
  ui.kiWartet = false; sichern(); zeichnen();
}

/** Erste Frage: neues Gespraech mit den Daten (genau der Text aus der Vorschau). */
async function kiSenden() {
  const a = kiAnbieter(), m = kiModell(a), r = ui.kiRichtung || "check";
  if (!schluesselEnde(a)) return meldung("Bitte erst einen Schlüssel eintragen (⚙️ → API-Schlüssel).");
  if (!m) return meldung("Bitte erst „Modelle laden“ und ein Modell wählen.");
  if (r === "frei" && (ui.kiFrage || "").trim().length < 4) return meldung("Bitte erst eine Frage eintippen.");
  const x = KI_RICHTUNGEN[r] || KI_RICHTUNGEN.check;
  const wert = KI_EINZEL.has(r) || r === "aufloesen" ? (kiSicht().liste.find((p) => p.id === ui.kiWert)?.name || "") : "";
  const chat = { id: neueId("k"), titel: (r === "frei" ? (ui.kiFrage || "").trim().slice(0, 60) : tr(x.name)) + (wert ? " · " + wert : ""),
    anbieter: a, modell: m, erstellt: new Date().toISOString(), nachrichten: [{ rolle: "nutzer", text: kiText(), zeit: new Date().toISOString(), daten: true }] };
  kiChats().unshift(chat); S.kiChats = kiChats().slice(0, 30);
  ui.kiChatId = chat.id; ui.kiReiter = "chat";
  await kiFrageSenden(chat);
}

/** Rueckfrage im laufenden Gespraech (geht mit dem bisherigen Verlauf an denselben Anbieter). */
async function kiRueckfrage() {
  const chat = kiChat(), t = (document.getElementById("ki-rueck")?.value || ui.kiRueck || "").trim();
  if (!chat) return;
  if (t.length < 2) return meldung("Bitte erst eine Rückfrage eintippen.");
  chat.nachrichten = chat.nachrichten.filter((n) => n.rolle !== "fehler");
  chat.nachrichten.push({ rolle: "nutzer", text: t, zeit: new Date().toISOString() });
  ui.kiRueck = "";
  await kiFrageSenden(chat);
}

/** Antworten lesbar machen: nur **fett** und Ueberschriften (#), alles andere bleibt Text. */
function kiMd(text) {
  return esc(text).split("\n").map((z) => /^#{1,4}\s/.test(z) ? `<b>${z.replace(/^#{1,4}\s/, "")}</b>` : z.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")).join("\n");
}

function kiAnbieterKarte() {
  const a = kiAnbieter(), modelle = kiModelle(a), m = kiModell(a), ende = schluesselEnde(a);
  return `<section class="karte formular">
      <label>Anbieter<select id="ki-anbieter">${Object.entries(KI_ANBIETER).map(([k, x]) =>
        `<option value="${k}" ${k === a ? "selected" : ""}>${esc(x.name)}${schluesselEnde(k) ? " ✓" : ""}</option>`).join("")}</select></label>
      ${ende ? "" : `<button class="knopf haupt" data-ziel="schluessel" type="button">🔑 Schlüssel eintragen</button>`}
      <label>Modell<select id="ki-modell">${modelle.length ? modelle.map((x) => `<option ${x === m ? "selected" : ""}>${esc(x)}</option>`).join("")
        : `<option value="">– erst Liste laden –</option>`}</select></label>
      <button class="knopf" data-los="ki-modelle" type="button">Modelle laden</button>
      <p class="klein" style="margin:0">${a === "openrouter" ? "Modelle mit „:free“ sind kostenlos. Andere kosten Guthaben bei OpenRouter." : "Abrechnung nach Verbrauch über deinen eigenen Schlüssel beim Anbieter."}</p>
    </section>`;
}

function kiReiter() {
  const r = ui.kiReiter || "chat";
  return `<div class="reiter" style="margin:0 0 8px">
      <button data-ki-reiter="chat" class="${r === "chat" ? "aktiv" : ""}">💬 Chat</button>
      <button data-ki-reiter="beispiele" class="${r === "beispiele" ? "aktiv" : ""}">💡 Beispiele</button>
      <button data-ki-reiter="verlauf" class="${r === "verlauf" ? "aktiv" : ""}">🗂️ Verlauf</button></div>`;
}

function kiBeispieleSeite() {
  const gruppen = {};
  for (const [k, x] of Object.entries(KI_RICHTUNGEN)) (gruppen[x.gruppe] ??= []).push([k, x]);
  return Object.entries(gruppen).map(([g, liste]) => `<h2>${esc(g)}</h2><section class="karte liste">${liste.map(([k, x]) =>
    `<button class="zeile" data-ki-beispiel="${k}" style="grid-template-columns:minmax(0,1fr) auto">
       <span style="min-width:0"><span class="titel">${esc(x.name)}</span><span class="unter">${esc(x.beispiel)}</span></span><span class="rechts">›</span></button>`).join("")}</section>`).join("") +
    `<h2>Schnelle Fragen</h2><section class="karte liste">${KI_SCHNELL.map((f, n) =>
    `<button class="zeile" data-ki-schnell="${n}" style="grid-template-columns:minmax(0,1fr) auto"><span class="titel">${esc(f)}</span><span class="rechts">›</span></button>`).join("")}</section>`;
}

function kiVerlaufSeite() {
  const liste = kiChats();
  return `<section class="karte liste">${liste.map((c) => `
      <div class="zeile" style="grid-template-columns:minmax(0,1fr) auto auto;gap:6px">
        <button class="knopf klein" data-ki-chat="${esc(c.id)}" style="text-align:left;min-width:0" data-kein-tr><span class="titel">${esc(c.titel)}</span></button>
        <span class="klein" data-kein-tr>${esc(datum(c.erstellt.slice(0, 10)))}</span>
        <button class="knopf klein gefahr" data-ki-chat-weg="${esc(c.id)}" aria-label="Löschen">🗑️</button></div>`).join("")
      || `<p class="klein" style="margin:8px">Noch keine Gespräche.</p>`}</section>
    <p class="klein">Gespräche liegen nur auf diesem Handy (verschlüsselt, in der Sicherung enthalten). Es werden höchstens 30 aufgehoben.</p>`;
}

function kiChatSeite() {
  const chat = kiChat();
  if (chat) return `
    <section class="karte">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
        <b data-kein-tr style="min-width:0;overflow-wrap:anywhere">${esc(chat.titel)}</b>
        <button class="knopf klein" data-los="ki-neu">+ Neu</button></div>
      <p class="klein" style="margin:4px 0 0" data-kein-tr>${esc(KI_ANBIETER[chat.anbieter]?.name || chat.anbieter)} · ${esc(chat.modell)}</p></section>
    ${chat.nachrichten.map((n) => n.rolle === "nutzer" ? (n.daten
      ? `<section class="karte ki-du"><details><summary class="klein">Deine Frage mit den gesendeten Daten anzeigen</summary><pre style="white-space:pre-wrap;font:13px/1.45 system-ui;margin:6px 0 0">${esc(n.text)}</pre></details></section>`
      : `<section class="karte ki-du"><div style="white-space:pre-wrap" data-kein-tr>${esc(n.text)}</div></section>`)
      : n.rolle === "ki" ? `<section class="karte ki-antwort"><div style="white-space:pre-wrap" data-kein-tr>${kiMd(n.text)}</div></section>`
      : `<section class="karte" style="border-color:var(--warn)"><p style="margin:0">${esc(n.text)}</p></section>`).join("")}
    ${ui.kiWartet ? `<p class="klein">KI denkt nach …</p>` : ""}
    <section class="karte formular">
      <label>Rückfrage<textarea id="ki-rueck" rows="3" placeholder="z. B. Erkläre den letzten Punkt genauer.">${esc(ui.kiRueck || "")}</textarea></label>
      <div class="knoepfe"><button class="knopf haupt" data-los="ki-rueck" ${ui.kiWartet ? "disabled" : ""}>Senden</button>
        ${chat.nachrichten.some((n) => n.rolle === "ki") ? `<button class="knopf" data-los="ki-notiz">Als Notiz speichern</button>` : ""}</div>
      <p class="klein" style="margin:0">Rückfragen gehen mit dem bisherigen Gespräch an denselben Anbieter – keine weiteren Depotdaten.</p></section>`;
  const r = ui.kiRichtung || "check", s = kiSicht(), text = kiText(), a = kiAnbieter();
  const bereit = schluesselEnde(a) && kiModell(a) && (r !== "frei" || (ui.kiFrage || "").trim().length > 3);
  return `
    ${r !== "watchlist" && r !== "poi" ? sichtLeiste() : ""}
    <section class="karte formular">
      <label>Frage<select id="ki-richtung">${Object.entries(KI_RICHTUNGEN).map(([k, x]) => `<option value="${k}" ${r === k ? "selected" : ""}>${x.name}</option>`).join("")}</select></label>
      ${r === "aufloesen" || KI_EINZEL.has(r) ? `<label>Welcher Wert?<select id="ki-wert">${[...s.liste].sort((x, y) => y.wert - x.wert).map((p) =>
        `<option value="${esc(p.id)}" ${ui.kiWert === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("") || `<option value="">– keine Positionen –</option>`}</select></label>` : ""}
      ${r === "frei" ? `<label>Deine Frage<textarea id="ki-frage" rows="3" placeholder="z. B. Bin ich zu stark in Tech? Was wäre ein ausgewogener Anteil Krypto?">${esc(ui.kiFrage || "")}</textarea></label>` : ""}
    </section>
    <h2>Das wird gesendet <span class="klein" data-kein-tr>→ ${esc(KI_ANBIETER[a].name)}</span></h2>
    <section class="karte"><pre style="white-space:pre-wrap;font:13px/1.45 system-ui;margin:0">${esc(text)}</pre>
      <label style="display:flex;gap:10px;align-items:center;margin:8px 0"><input type="checkbox" id="ki-prozente" ${EIN().kiProzente ? "checked" : ""} style="width:22px;height:22px">
        <span class="klein">Anteile und „% seit Einstieg“ mitsenden (für Fragen zur Gewichtung nötig)</span></label>
      <p class="klein">Gesendet: Name, Art, Einstiegskurs je Stück, Long/Short${EIN().kiProzente ? ", Anteile in %" : ""}; bei Einzelwerten zusätzlich öffentliche Kennzahlen und Quartalszahlen. Nie Euro-Beträge des Depots, Stückzahlen, Konten oder Personen.</p>
      <button class="knopf haupt" data-los="ki-senden" style="width:100%" ${bereit && !ui.kiWartet ? "" : "disabled"}>Senden</button></section>`;
}

function kiSeite() {
  if (!EIN().ki) return `
    <h2>✨ KI-Fragen</h2>
    <section class="karte"><p style="margin-top:0">Stell Fragen zu deinem Portfolio und zu einzelnen Werten – im Chat mit Rückfragen. Beispiele: „Check mein Portfolio“, „Earnings auswerten“, „Positionen im Minus: nachkaufen oder schließen?“.</p>
      <p class="klein">Du nutzt deinen eigenen Schlüssel: OpenRouter (auch Gratis-Modelle), Anthropic (Claude), OpenAI (ChatGPT) oder Google (Gemini).</p>
      <p class="klein">Gesendet werden nur Name, Art, Einstiegskurs und Long/Short – keine Euro-Beträge, keine Stückzahlen, keine Konten. Du siehst vor dem Senden genau, was rausgeht. Die KI ist gerade aus, es wird nichts gesendet.</p>
      <button class="knopf haupt" data-los="ki-an" style="width:100%">KI einschalten</button>
      <button class="knopf" data-ziel="schluessel" style="width:100%;margin-top:8px">🔑 API-Schlüssel</button></section>`;
  const reiter = ui.kiReiter || "chat";
  return `
    <h2>✨ KI-Fragen</h2>
    ${kiReiter()}
    ${reiter === "beispiele" ? kiBeispieleSeite() : reiter === "verlauf" ? kiVerlaufSeite() : kiAnbieterKarte() + kiChatSeite()}
    <p class="klein">Antworten stammen von einer KI und sind keine Anlageberatung. Die KI kennt nur die mitgeschickten Daten und ihr allgemeines Wissen.</p>`;
}

// ------------------------------------------------------------ News
// Nachrichten zu den eigenen Werten: Yahoo (englisch) + Google News (deutsch).
// Nur auf Knopfdruck; die letzten Meldungen bleiben offline gespeichert (S.news).
// Gesucht wird ueber den NAMEN - Yahoo kennt deutsche Ticker wie RHM.DE fuer
// News nicht (Test 07.11.2026). ETFs/Fonds werden ausgelassen: dort kommt nur Rauschen.

function newsBegriff(name) {
  return String(name).replace(/\(.*?\)/g, " ").replace(/\b(AG|SE|Inc\.?|Ltd\.?|Corp\.?|plc|N\.V\.|S\.A\.|Co\.?|Holding|Group|Aktiengesellschaft)\b/gi, " ")
    .replace(/[,.]+/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 3).join(" ");
}

/** 0.88 (Bugliste Z4): Werte aus ALLEN eigenen Depots (wie wachterWerte), dazu wie bisher das offene Depot
 *  (auch wenn beobachtet); Reihenfolge nach Wert ueber alle Depots zusammen. */
function newsZiele() {
  const ziele = new Map(), wert = new Map(), offen = D;
  try {
    for (const d of new Set([offen, ...Object.values(S.depots || {}).filter((x) => x.rolle !== "beobachtet")])) {
      if (!d) continue;
      D = d;
      for (const p of positionen().liste) {
        if (!["Aktie", "Krypto"].includes(p.inst.art || "Aktie")) continue;
        const b = newsBegriff(p.name);
        if (!ziele.has(b)) ziele.set(b, { name: p.name, ticker: p.inst.ticker || "" });
        wert.set(b, (wert.get(b) || 0) + (+p.wert || 0));
      }
    }
  } finally { D = offen; }
  const sortiert = new Map([...ziele.entries()].sort((a, b) => wert.get(b[0]) - wert.get(a[0])));
  ziele.clear(); for (const [k, v] of sortiert) ziele.set(k, v);
  for (const w of S.watchlist || [])
    if (["Aktie", "Krypto"].includes(w.art)) ziele.set(newsBegriff(w.name), { name: w.name, ticker: w.ticker || "" });
  return [...ziele.entries()].slice(0, 20);
}

/** Passt die Meldung wirklich zum Wert? Nur wenn Name oder Ticker in der
 *  Ueberschrift steht - Yahoo markiert Apple sonst auch bei "Booking vs.
 *  DoorDash" (Test 07.11.2026). */
function newsPasst(titel, begriff, ticker) {
  const wort = begriff.split(" ").find((w) => w.length >= 4) || begriff;
  const basis = (ticker || "").split(/[.-]/)[0];
  const ganz = (w) => new RegExp("(^|[^\\p{L}])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^\\p{L}]|$)", "iu").test(titel);
  return ganz(wort) || (basis.length >= 2 && new RegExp("\\b" + basis + "\\b").test(titel));
}

/** RSS- oder Atom-Text -> [{titel, link, zeit}] */
function rssEintraege(text) {
  if (typeof text !== "string" || !/<(rss|feed|rdf)/i.test(text)) return [];
  const xml = new DOMParser().parseFromString(text, "text/xml");
  return [...xml.querySelectorAll("item, entry")].slice(0, 40).map((it) => {
    const l = it.querySelector("link");
    return { titel: (it.querySelector("title")?.textContent || "").trim(),
             link: (l?.getAttribute("href") || l?.textContent || "").trim(),
             zeit: Date.parse(it.querySelector("pubDate, published, updated, date")?.textContent || "") || 0 };
  }).filter((x) => x.titel);
}

/** Eigene Quelle auswerten: alles, oder nur Meldungen zu den eigenen Werten. */
function eigeneQuelleAuswerten(q, text, ziele) {
  const aus = [];
  for (const x of rssEintraege(text)) {
    if (q.alle) { aus.push({ ...x, quelle: q.name, bezug: q.name, sprache: "de", eigen: true }); continue; }
    const z = ziele.find(([begriff, w]) => newsPasst(x.titel, begriff, w.ticker));
    if (z) aus.push({ ...x, quelle: q.name, bezug: z[1].name, sprache: "de", eigen: true });
  }
  return aus;
}

async function newsLaden() {
  if (!APP) return meldung("News gibt es nur in der App.");
  if (netzGesperrt()) return;
  const ziele = newsZiele(), e = S.einstellungen || {}, quellen = (e.newsQuellen || []).filter((q) => q.an !== false);
  if (!ziele.length && !quellen.some((q) => q.alle)) return meldung("Keine Aktien oder Kryptowerte im Depot oder auf der Watchlist."); 
  const holen = (art, begriff) => new Promise((ok) => {
    const id = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
    kursWarten[id] = ok; APP[art](begriff, id); setTimeout(() => window.kursAntwort(id, ""), 20000);
  });
  const neu = [];
  for (const q of quellen) {
    meldung(`Lade ${q.name} …`);
    neu.push(...eigeneQuelleAuswerten(q, await holen("rss", q.url), ziele));
  }
  let k = 0, keineVerbindung = 0;
  const mitYahoo = e.newsYahoo !== false, mitGoogle = e.newsGoogle !== false;
  for (const [begriff, z] of mitYahoo || mitGoogle ? ziele : []) {
    meldung(`Lade News ${++k}/${ziele.length} …`);
    const y = mitYahoo ? await holen("yahooNews", begriff) : {};
    if (y == null) keineVerbindung++;
    for (const n of y?.news || [])
      if (n.title && newsPasst(n.title, begriff, z.ticker))
        neu.push({ titel: n.title, quelle: n.publisher || "Yahoo", zeit: (n.providerPublishTime || 0) * 1000, link: n.link, bezug: z.name, sprache: "en" });
    const g = mitGoogle ? await holen("googleNews", begriff) : "";
    if (g == null) keineVerbindung++;
    if (typeof g === "string" && g.includes("<rss")) {
      const xml = new DOMParser().parseFromString(g, "text/xml");
      for (const it of [...xml.querySelectorAll("item")].slice(0, 8)) {
        const quelle = it.querySelector("source")?.textContent || "Google News";
        const titel = (it.querySelector("title")?.textContent || "").replace(new RegExp(" - " + quelle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"), "");
        neu.push({ titel, quelle, zeit: Date.parse(it.querySelector("pubDate")?.textContent || "") || 0,
                   link: it.querySelector("link")?.textContent || "", bezug: z.name, sprache: "de" });
      }
    }
    if (k === 1 && keineVerbindung === (mitYahoo ? 1 : 0) + (mitGoogle ? 1 : 0)) return meldung("Keine Verbindung – News konnten nicht geladen werden.");
  }
  // 0.85 (Loop 4.4): abonnierte Werte extra nach Ad-hoc-Meldungen durchsuchen - Treffer nur mit passender Ueberschrift
  const abo = adhocAbo();
  for (const [begriff, z] of mitGoogle ? ziele.filter(([, w]) => abo.has(w.name)) : []) {
    meldung("Lade Ad-hoc-Meldungen …");
    // 0.90 (F6): bei Englisch zusaetzlich englische Quellen - Doppelte fallen unten ueber den Titel-Schluessel raus
    for (const [hl, q] of adhocSuchen(begriff)) {
      const g = await holen("rss", "https://news.google.com/rss/search?" + hl + "&q=" + encodeURIComponent(q));
      for (const x of rssEintraege(g)) if (ADHOC_RE.test(x.titel)) neu.push({ ...x, quelle: "Google News", bezug: z.name, sprache: hl.startsWith("hl=en") ? "en" : "de", adhoc: true });
    }
  }
  // Doppelte Titel raus, neueste zuerst, hoechstens 200 behalten
  const gesehen = new Set(), alle = [];
  for (const n of [...neu, ...(S.news?.eintraege || [])].sort((a, b) => b.zeit - a.zeit)) {
    const key = n.titel.toLowerCase().replace(/\W+/g, "").slice(0, 80);
    if (!n.link || gesehen.has(key)) continue;
    gesehen.add(key); if (ADHOC_RE.test(n.titel)) n.adhoc = true; alle.push(n);
  }
  S.news = { stand: new Date().toISOString(), eintraege: alle.slice(0, 200) };
  sichern(); zeichnen();
  meldung(`${neu.length} Meldungen geladen.`);
}

function newsListe(eintraege) {
  return eintraege.map((n) => `
    <a class="zeile news" href="${esc(/^https?:\/\//i.test(n.link) ? n.link : "#")}" style="grid-template-columns:minmax(0,1fr);text-decoration:none;color:inherit">
      <span style="min-width:0"><span class="titel">${esc(n.titel)}</span>
        <span class="unter">${n.adhoc ? "⚡ " : ""}${esc(n.bezug)} · ${esc(n.quelle)} · ${n.zeit ? new Date(n.zeit).toLocaleString(LOC_DATUM(), { dateStyle: "short", timeStyle: "short" }) : ""}${n.sprache === "en" ? " · EN" : ""}</span></span>
    </a>`).join("");
}

// 0.84 (Verbesserungs-Loop 4.2): News nach Portfolio - eigene Depots / beobachtete Depots + Watchlist
function newsGruppen() {
  const eigen = new Set(), beob = new Set(), vorher = D;
  try {
    for (const d of Object.values(S.depots || {})) {
      D = d;
      const ziel = d.rolle === "beobachtet" ? beob : eigen;
      for (const p of positionen().liste) ziel.add(p.name);
    }
  } catch { /* ohne Depots */ } finally { D = vorher; }
  for (const w of S.watchlist || []) beob.add(w.name);
  return { eigen, beob };
}

function newsSeite() {
  const alle = S.news?.eintraege || [];
  const filter = ui.newsFilter || "";
  const bezuege = [...new Set(alle.map((n) => n.bezug))];
  const gr = newsGruppen();
  const passt = (n) => !filter || (filter === "#eigen#" ? gr.eigen.has(n.bezug) : filter === "#beob#" ? gr.beob.has(n.bezug) : filter === "#adhoc#" ? !!n.adhoc : n.bezug === filter);
  const liste = alle.filter(passt).slice(0, 80);
  let stimmung = "";
  try { stimmung = typeof stimmungKarte === "function" ? stimmungKarte(wertverlauf(eigeneDepots()), gesamtDaten().liste) : ""; } catch { stimmung = ""; }   // 0.84: aus der Übersicht hierher
  return `
    <h2>News</h2>
    <section class="karte">
      <button class="knopf haupt" data-los="news-laden" style="width:100%">News laden</button>
      <p class="klein" style="margin-bottom:0">${S.news?.stand ? `Stand ${new Date(S.news.stand).toLocaleString(LOC_DATUM(), { dateStyle: "short", timeStyle: "short" })} · offline gespeichert` : "Noch nichts geladen."}
        Für deine Aktien und Kryptowerte (Depot + Watchlist) aus Google News, Yahoo und deinen eigenen Quellen (unten). Antippen öffnet den Artikel im Browser.</p>
    </section>
    ${alle.length ? `<div class="reiter" style="margin:12px 0 0"><button data-newsfilter="" class="${!filter ? "aktiv" : ""}">Alle</button>${alle.some((n) => gr.eigen.has(n.bezug)) ? `<button data-newsfilter="#eigen#" class="${filter === "#eigen#" ? "aktiv" : ""}">💼 Mein Portfolio</button>` : ""}${alle.some((n) => gr.beob.has(n.bezug)) ? `<button data-newsfilter="#beob#" class="${filter === "#beob#" ? "aktiv" : ""}">👁 Beobachtet</button>` : ""}${alle.some((n) => n.adhoc) ? `<button data-newsfilter="#adhoc#" class="${filter === "#adhoc#" ? "aktiv" : ""}">⚡ Ad-hoc</button>` : ""}</div>` : ""}
    ${bezuege.length > 1 ? `<div class="reiter" style="margin:6px 0 0">${bezuege.map((b) =>
      `<button data-newsfilter="${esc(b)}" class="${filter === b ? "aktiv" : ""}">${esc(b)}</button>`).join("")}</div>` : ""}
    <section class="karte liste" style="margin-top:10px">${newsListe(liste) || `<p class="klein" style="margin:8px">Keine Meldungen.</p>`}</section>
    ${stimmung}
    ${newsHinweisKarte()}
    ${newsQuellenKarte()}
`;
}

// 0.85 (Verbesserungs-Loop 4.3/4.4): Benachrichtigung fuer Schlagzeilen direkt hier an/aus, Ad-hoc-Meldungen je Wert abonnieren
function newsHinweisKarte() {
  const h = hinweise(), abo = adhocAbo(), ziele = newsZiele(), app = !!(APP && APP.wachterSetzen);
  const zeile = (inhalt, input) => `<label class="zeile" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer"><span style="min-width:0">${inhalt}</span>${input}</label>`;
  return `
    ${app ? `<section class="karte liste" style="margin-top:10px">
      ${zeile(`<span class="titel">🔔 Benachrichtigung bei neuen Schlagzeilen</span><span class="unter">ab Werk aus · Sammel-Meldung statt Spam</span>`,
        `<input type="checkbox" id="hinweis-news" ${h.news ? "checked" : ""} style="width:26px;height:26px">`)}
      ${h.news ? `<div class="formular" style="padding:8px"><label>Schlagzeilen prüfen etwa alle<select id="hinweis-newsminuten">${minutenOptionen(NEWS_MINUTEN, h.newsMinuten)}</select></label>
        <p class="klein" style="margin:0">Kurse und Alarme: alle ${minutenText(pruefMinuten(h))} (⚙️ Benachrichtigungen). Schlagzeilen nie öfter als die Kurse.</p></div>` : ""}
      ${!h.an ? `<p class="klein warn-t" style="margin:8px">Benachrichtigungen sind insgesamt aus.</p><button class="knopf" data-ziel="hinweise" style="width:100%">🔔 Benachrichtigungen einrichten</button>` : ""}
    </section>` : ""}
    <details class="karte" style="margin-top:10px" ${abo.size ? "open" : ""}><summary><b>⚡ Ad-hoc-Meldungen abonnieren</b></summary>
      <p class="klein">Pflichtmitteilungen der Firmen (Ad-hoc, Insiderinformation). Abonnierte Werte durchsucht „News laden“ extra danach – mit Benachrichtigungen meldet sich das Handy auch im Hintergrund. Gezählt werden nur Überschriften, die nach Ad-hoc aussehen.</p>
      ${ziele.length ? `<div class="liste">${ziele.map(([, z]) => z.ticker ? zeile(`<span class="titel">${esc(z.name)}</span>`,
        `<input type="checkbox" data-adhoc="${esc(z.name)}" ${abo.has(z.name) ? "checked" : ""} style="width:26px;height:26px">`)
        /* 0.89 (F5): ohne Ticker prueft der Waechter den Wert nie - kein stilles Abo, sondern Hinweis */
        : `<div class="zeile" style="grid-template-columns:minmax(0,1fr) auto"><span class="titel" style="min-width:0">${esc(z.name)}</span><span class="klein warn-t">erst Ticker suchen</span></div>`).join("")}</div>`
        : `<p class="klein">Keine Aktien oder Kryptowerte im Depot oder auf der Watchlist.</p>`}
    </details>`;
}
document.addEventListener("change", (ev) => {
  const n = ev.target.dataset?.adhoc;
  if (n == null) return;
  const e = S.einstellungen ||= {}, s = new Set(e.adhocAbo || []);
  if (ev.target.checked) s.add(n); else s.delete(n);
  e.adhocAbo = [...s]; sichern(); wachterSpaeter();
  meldung(ev.target.checked ? "Ad-hoc-Meldungen abonniert." : "Ad-hoc-Abo beendet.");
});

/** Fuer die Detailseite einer Position: die letzten Meldungen aus dem Speicher. */
function newsZu(name) {
  const l = (S.news?.eintraege || []).filter((n) => n.bezug === name).slice(0, 5);
  return l.length ? `<h2>News</h2><section class="karte liste">${newsListe(l)}</section>` : "";
}

// ------------------------------------------------------------ Sicherheit & Sicherung
// Nur lokal (Vorgabe 07.11.2026): verschluesselte Datei in einem Ordner auf dem
// Handy. Passwort liegt verschluesselt im Android-Keystore, damit die App beim
// Verlassen automatisch sichern kann. Zum Wiederherstellen braucht man es selbst.

function sicherheitStatus() {
  if (!APP || !APP.sicherheitStatus) return { sperre: false, schutz: false, geraetGesichert: false, passwort: false, ordner: null, letzte: 0, datei: "" };
  try { return JSON.parse(APP.sicherheitStatus()); } catch { return {}; }
}

/** Schalter "Internet ganz aus" (Mehr → Datenschutz). Java sperrt zusaetzlich selbst. */
function netzGesperrt() {
  if (!sicherheitStatus().netzAus) return false;
  meldung("Internet ist in der App ausgeschaltet – ⚙️ → Datenschutz.");
  return true;
}

function sicherheitSeite() {
  const st = sicherheitStatus();
  const alt = st.letzte ? (Date.now() - st.letzte) / 864e5 : null;
  const schalter = (id, an, titel, text, gesperrt) => `
    <label class="zeile" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer">
      <span style="min-width:0"><span class="titel">${titel}</span><span class="unter">${text}</span></span>
      <input type="checkbox" data-schalter="${id}" ${an ? "checked" : ""} ${gesperrt ? "disabled" : ""} style="width:26px;height:26px"></label>`;
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>Sicherheit &amp; Sicherung</span></h2>
    ${betrugHinweis()}
    <h2>App-Sperre mit 6-stelliger PIN</h2>
    <section class="karte">
      <p style="margin-top:0">${st.pin ? "🔒 <b>An.</b> Deine Daten sind mit der PIN verschlüsselt." : "Aus. Mit PIN werden alle Daten in der App verschlüsselt."}</p>
      <p class="klein warn-t"><b>Wichtig: PIN weg = Daten weg.</b> Es gibt keine Hintertür. Darum unten die Sicherung einrichten – die hat ihr eigenes Passwort und rettet dich.</p>
      <form class="formular" id="pin-form">
        <label>${st.pin ? "Neue PIN" : "PIN festlegen"} (6 Ziffern)<input name="p1" type="password" inputmode="numeric" pattern="\\d{6}" maxlength="6" autocomplete="off"></label>
        <label>PIN wiederholen<input name="p2" type="password" inputmode="numeric" pattern="\\d{6}" maxlength="6" autocomplete="off"></label>
        <button class="knopf haupt" type="submit">${st.pin ? "PIN ändern" : "Sperre einschalten"}</button>
      </form>
      ${st.pin ? `
      <div class="liste" style="padding:0;margin-top:10px">
      </div>
      <form class="formular" id="pin-aus-form" style="margin-top:10px">
        <label>Sperre ausschalten – aktuelle PIN<input name="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label>
        <button class="knopf gefahr" type="submit">Sperre aus (Daten wieder unverschlüsselt)</button>
      </form>` : ""}
    </section>
    <h2>Bildschirm</h2>
    <section class="karte liste">
      ${schalter("schutz", st.schutz, "Bildschirmschutz", "App-Übersicht und Screenshots zeigen nur Schwarz. Zum Screenshot-Schicken kurz ausschalten.")}
    </section>
    <h2>Automatische Sicherung (nur auf dem Handy)</h2>
    <section class="karte">
      <p style="margin-top:0" class="${alt == null || alt > 14 ? "warn-t" : ""}">${st.letzte ? `Letzte Sicherung: ${new Date(st.letzte).toLocaleString(LOC_DATUM(), { dateStyle: "short", timeStyle: "short" })}<br><span class="klein">${esc(st.datei)}</span>${st.chart === "ja" ? `<br><span class="klein">Mit dem Stand aus dem Chart Analyst.</span>` : st.chart === "nein" ? `<br><span class="klein warn-t">Ohne Chart-Stand: Der Chart Analyst war nicht erreichbar.</span>` : ""}` : "Noch keine Sicherung."}</p>
      <form class="formular" id="pw-form">
        <label>${st.passwort ? "Sicherungs-Passwort ändern" : "1. Sicherungs-Passwort festlegen"}<input name="pw1" type="password" autocomplete="new-password" minlength="20" placeholder="mindestens 20 Zeichen, eigenes Passwort"></label>
        <label>Passwort wiederholen<input name="pw2" type="password" autocomplete="new-password"></label>
        <button class="knopf" type="button" data-pw-neu>🎲 Starkes Passwort erzeugen</button>
        <p class="klein" data-pw-hinweis hidden style="margin:0"><b>Jetzt aufschreiben oder im Passwort-Manager speichern.</b> Danach zeigt die App es nicht mehr an.</p>
        <button class="knopf" type="submit">${st.passwort ? "Passwort ändern" : "Passwort speichern"}</button>
      </form>
      <p class="klein"><b>Gut aufbewahren</b> (z. B. in einem Passwort-Manager): Ohne Passwort lässt sich keine Sicherung wiederherstellen.</p>
      <p class="klein">Deine Sicherung ist mit AES-256 verschlüsselt. Das gilt nach heutigem Stand auch gegen Quantencomputer als sicher. Entscheidend ist ein langes, zufälliges Passwort. Ein neues Passwort gilt für neue Sicherungen – ältere Dateien öffnest du weiter mit dem alten.</p>
      <div class="knoepfe">
        <button class="knopf" data-los="ordner-waehlen">${st.ordner ? "Ordner: " + esc(st.ordner) : "2. Ordner wählen"}</button>
        <button class="knopf haupt" data-los="jetzt-sichern" ${st.passwort && st.ordner ? "" : "disabled"}>Jetzt sichern</button>
      </div>
      <p class="klein">Danach sichert die App automatisch beim Verlassen, wenn sich etwas geändert hat, und behält die letzten 10 Dateien. Tipp: einen Ordner wie „Dokumente/Depot-Kompass-Sicherung“ anlegen. Gegen Verlust des Handys die Datei ab und zu per Kabel auf PC oder USB-Stick kopieren. Die automatische Sicherung enthält alle Daten, aber nicht die Original-Dokumente – die stecken im ZIP-Export (⚙️ → Import → „Alles exportieren“).</p>
    </section>
    <h2>Wiederherstellen</h2>
    <section class="karte">
      <label class="knopf haupt" style="display:block;text-align:center;cursor:pointer">📂 Sicherung oder geteiltes Depot einlesen<input type="file" id="import-datei" accept=".dksafe,.zip,application/octet-stream,application/zip,application/json,.json,.csv,.pdf,image/*,text/*" hidden></label>
      <p class="klein" style="margin-bottom:0">Wähle die <b>.dksafe</b>-Datei (oder die verschlüsselte ZIP). Die App fragt nach dem Passwort. Bei einer Vollsicherung fragt die App: <b>hinzufügen</b> (empfohlen, deine Daten bleiben) oder alles ersetzen. Ein geteiltes Depot wird nur hinzugefügt. Tipp: Dateien lassen sich auch aus jeder App mit „Teilen → Depot-Kompass“ oder „Öffnen mit → Depot-Kompass“ schicken (z. B. aus Telegram).</p>
    </section>`;
}

/** Passwort-Abfrage fuer .dksafe-Dateien (eigene Seite statt prompt(), Eingabe verdeckt). */
function entsperrSeite() {
  return `
    <h2><button class="knopf klein" data-los="wiederherstellen-weg">‹ Abbrechen</button><span>Sicherung öffnen</span></h2>
    <form class="karte formular" id="wiederherstellen-form">
      <p style="margin:0">${ui.wiederherstellen.zip ? `Verschlüsselte ZIP „${esc(ui.wiederherstellen.name || "")}“ – Daten und Original-Dokumente.` : `Verschlüsselte Sicherung vom ${esc(String(ui.wiederherstellen.erstellt || "?").replace(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d).*$/, "$3.$2.$1, $4:$5"))}.`}</p>
      <label>Passwort<input name="pw" type="password" autocomplete="current-password" required></label>
      <button class="knopf haupt" type="submit">Entschlüsseln und laden</button>
      <p class="klein">Geteiltes Depot: wird hinzugefügt, nichts anderes wird verändert.</p>
      <p class="klein">Vollsicherung: Danach wählst du, ob sie hinzugefügt wird (empfohlen) oder alles ersetzt. Verschlüsselte CSV: kommt wie ein normaler Import in die Vorschau.</p>
      <p class="klein" style="margin-bottom:0">Gefragt ist das <b>Sicherungs-Passwort</b> (das beim Sichern festgelegte), nicht die 6-stellige App-PIN.</p>
    </form>`;
}

// ------------------------------------------------------------ 0.109: Vollsicherung hinzufügen statt ersetzen
// Wunsch Team 12.12.: beim Einlesen einer kompletten Sicherung nichts verlieren - Standard ist "als neue Depots
// hinzufügen". Ersetzen nur noch auf ausdrücklichen Wunsch (mit Rückfrage).
function sicherungHinzufuegen(neu) {
  const tag = new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
  const idMap = {};
  let nDep = 0, nBu = 0;
  for (const [alt, d] of Object.entries(neu.depots || {})) {
    const leer = !Object.keys(d.instrumente || {}).length && !(d.buchungen || []).length && d.cash == null;
    if (leer) continue;
    const id = neueId("d"); idMap[alt] = id;
    // 0.110: Name eindeutig halten (dieselbe Sicherung zweimal -> "… (Sicherung 12.12.) 2"), sonst sind Depots und Alarm-Gruppen nicht unterscheidbar
    const basis = `${d.name || "Depot"} (Sicherung ${tag})`, namen = new Set(Object.values(S.depots).map((x) => x.name));
    let name = basis; for (let k = 2; namen.has(name); k++) name = `${basis} ${k}`;
    S.depots[id] = Object.assign({}, d, { name });
    nDep++; nBu += (d.buchungen || []).length;
  }
  const ids = (l) => new Set((l || []).map((x) => x.id).filter(Boolean));
  const dazu = (feld, umbau) => {
    const da = ids(S[feld]); let n = 0;
    for (const x of neu[feld] || []) {
      if (x && x.id && da.has(x.id)) continue;
      const y = umbau ? umbau(x) : x;
      if (!y) continue;
      (S[feld] ??= []).push(y); n++;
    }
    return n;
  };
  const nW = dazu("watchlist");
  // 0.110: Alarme der neuen Depots (Position "p:" und Basiswert "b:") immer als Kopie mit neuer ID dazu -
  // vorher fiel ein Alarm weg, wenn seine ID schon da war (z. B. dieselbe Sicherung zweimal eingelesen), und "b:" zeigte aufs alte Depot.
  let nA = 0;
  for (const a of neu.alarme || []) {
    const m = /^([pb]):([^:]+):(.*)$/.exec(a?.bezug || "");
    if (!m || !idMap[m[2]]) continue;
    (S.alarme ??= []).push(Object.assign({}, a, { id: neueId("a"), bezug: `${m[1]}:${idMap[m[2]]}:${m[3]}` })); nA++;
  }
  nA += dazu("alarme", (a) => /^[pb]:/.test(a.bezug || "") ? null : a);
  const nN = dazu("notizen") + dazu("eigeneTermine");
  const nS = dazu("sachwerte");
  dazu("originale", (o) => o.depot && !idMap[o.depot] ? null : Object.assign({}, o, o.depot ? { depot: idMap[o.depot] } : {}));
  dazu("dokumente"); dazu("kiChats");
  return { nDep, nBu, nW, nA, nN, nS };
}

// 0.134: Eine Sicherung kann den Stand des Chart Analyst mitbringen (Schluessel "chart"). Er gehoert nie in die Depotdaten.
function vollsicherungAus(roh) {
  const { chart, ...rest } = roh, gut = chart && chart.art === "dkca-staende" && Array.isArray(chart.geraete) && chart.geraete.length ? chart : null;
  return { stand: alsGesamtstand(rest), chart: gut };
}
function chartZurueck(chart) {
  if (!chart) return "";
  if (!APP?.chartStandGeben) return " Den Chart-Stand kannst du am Desktop zurückgeben: dort dieselbe Datei einlesen.";
  const r = String(APP.chartStandGeben(JSON.stringify(chart)) || "");
  return r.startsWith("ok:") ? " Der Chart-Stand liegt im Chart Analyst bereit und fragt dort beim nächsten Öffnen nach." : ` Der Chart-Stand kam nicht an: ${r || "keine Antwort"}. Verbindung prüfen und die Datei noch einmal einlesen.`;
}

function vollsicherungSeite() {
  const v = ui.vollsicherung, s = v.stand || {};
  const dep = Object.values(s.depots || {}).filter((d) => Object.keys(d.instrumente || {}).length || (d.buchungen || []).length || d.cash != null);
  const nBu = dep.reduce((x, d) => x + (d.buchungen || []).length, 0);
  const n = (l) => (l || []).length;
  return `
    <h2><button class="knopf klein" data-los="voll-weg">‹ Abbrechen</button><span>Sicherung einlesen</span></h2>
    <section class="karte">
      <p style="margin:0"><b>Inhalt der Sicherung:</b></p>
      <ul class="klein" style="margin:4px 0 12px;padding-left:18px">
        <li>Depots: ${dep.length}</li><li>Buchungen: ${nBu}</li><li>Watchlist-Werte: ${n(s.watchlist)}</li><li>Alarme: ${n(s.alarme)}</li><li>Notizen: ${n(s.notizen)}</li>${v.chart ? `<li>Chart Analyst: ${n(v.chart.geraete)} ${n(v.chart.geraete) === 1 ? "Gerät" : "Geräte"} (Zeichnungen, Indikatoren, Übungskonten)</li>` : ""}
      </ul>${v.chart ? `<button class="knopf" data-los="voll-chart" style="width:100%">📈 Nur den Chart-Stand zurückgeben</button><p class="klein">Bei den beiden Knöpfen darunter geht der Chart-Stand mit.</p>` : ""}
      <button class="knopf haupt" data-los="voll-hinzu" style="width:100%">➕ Hinzufügen (empfohlen)</button>
      <p class="klein">Die Depots aus der Sicherung kommen als <b>neue Depots</b> dazu (Name mit „Sicherung“ und Datum). Watchlist, Alarme, Notizen und Sachwerte werden ergänzt. <b>Deine jetzigen Daten bleiben unverändert.</b> Doppelte Depots kannst du danach in Ruhe löschen.</p>
      <button class="knopf gefahr" data-los="voll-ersetzen" style="width:100%">♻️ Alles ersetzen</button>
      <p class="klein" style="margin-bottom:0">Nur für einen Umzug auf ein neues Handy: Alle Daten in der App werden durch die Sicherung ersetzt. Was nur in der App steht, ist danach weg.</p>
    </section>`;
}

document.addEventListener("click", (ev) => {
  const x = ev.target.closest("[data-los]");
  if (!x || !ui.vollsicherung) return;
  const los = x.dataset.los;
  if (los === "voll-weg") { ui.vollsicherung = null; return zeichnen(); }
  if (los === "voll-chart") { const t = chartZurueck(ui.vollsicherung.chart).trim(); ui.vollsicherung = null; meldung(t); return zeichnen(); }
  if (los === "voll-hinzu") {
    const r = sicherungHinzufuegen(ui.vollsicherung.stand), dazu = chartZurueck(ui.vollsicherung.chart); ui.vollsicherung = null; sichern();
    meldung(`Hinzugefügt: ${r.nDep} Depots, ${r.nBu} Buchungen, ${r.nW} Watchlist-Werte, ${r.nA} Alarme. Deine bisherigen Daten sind unverändert.${dazu}`);
    return zeige("uebersicht");
  }
  if (los === "voll-ersetzen") {
    if (!confirm("Wirklich ALLE Daten in der App durch die Sicherung ersetzen? Was nur in der App steht, ist danach weg.")) return;
    const dazu = chartZurueck(ui.vollsicherung.chart);
    const vorher = S; S = ui.vollsicherung.stand; ui.vollsicherung = null; oeffnen(S.aktiv); alarmeErsetzt(vorher); sichern();
    meldung("Sicherung wiederhergestellt – alle Daten ersetzt." + dazu); return zeige("uebersicht");
  }
});

// ------------------------------------------------------------ PIN-Feld
function pinSeite() {
  const st = sicherheitStatus();
  const punkte = Array.from({ length: 6 }, (_, k) => `<i class="${k < (ui.pin || "").length ? "voll" : ""}"></i>`).join("");
  const taste = (x) => `<button class="pintaste" data-pin="${x}">${x === "weg" ? "⌫" : x}</button>`;
  return `
    <section class="pinfeld">
      <img src="${location.pathname.includes("/tests/") ? "../assets/" : ""}logo.svg" alt="" style="display:block;width:88px;height:88px;margin:0 auto">
      <h1>Depot-Kompass</h1>
      <p class="klein">${esc(ui.pinMeldung || "App-PIN eingeben")}</p>
      <div class="pinpunkte">${punkte}</div>
      <div class="pintasten">${["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "weg"]
        .map((x) => x ? taste(x) : "<span></span>").join("")}</div>
      <button class="abmelden" data-los="pin-vergessen">PIN vergessen?</button>
    </section>`;
}

window.entsperrt = () => { ui.gesperrt = false; ui.pin = ""; ui.pinMeldung = ""; ui.pinBereit = false; laden(); zeichnen(); geteiltVerarbeiten(); zielVerarbeiten(); };

function pinTaste(x) {
  ui.pin = x === "weg" ? (ui.pin || "").slice(0, -1) : ((ui.pin || "") + x).slice(0, 6);
  if (ui.pin.length === 6) {
    const r = APP ? APP.pinPruefen(ui.pin) : "ok";
    ui.pin = "";
    if (r === "ok") return;                                   // Java meldet window.entsperrt()
    ui.pinMeldung = r.startsWith("warten:") ? `Zu viele Fehlversuche – bitte ${r.slice(7)} Sekunden warten.`
      : `Falsche PIN – noch ${r.slice(7)} Versuche bis zur Wartezeit.`;
  }
  zeichnen();
}

window.ordnerGewaehlt = (ok) => { meldung(ok ? "Ordner gespeichert." : "Kein Ordner gewählt."); zeichnen(); };

// ------------------------------------------------------------ Einfuehrung
// Beim ersten Start: 1. Hinweis (keine Anlageberatung), 2. Kurzanleitung.
// Spaeter unter Mehr → „Hinweis & Anleitung“ wieder aufrufbar.
const EINFUEHRUNG_STAND = 2;            // erhoehen, wenn sich der Text wesentlich aendert

function einfuehrungSeite() {
  if (ui.einfuehrung === 3) return einfuehrungPin();
  if (ui.einfuehrung === 1) return `
    <section class="karte" style="margin-top:12px">
      <h1 style="margin:0 0 10px;font-size:22px">Willkommen</h1>
      <p>Depot-Kompass bringt deine Depots, dein Cash und deine Sachwerte an einen Ort – auf deinem Handy, ohne Konto, ohne Werbung, ohne Tracking.</p>
      <p><b>Keine Anlageberatung.</b> Die App rechnet nur mit deinen Daten. Kurse und Termine aus dem Internet können verspätet oder falsch sein. Deine Entscheidungen triffst du selbst.</p>
      <button class="knopf haupt" data-einf="2" style="width:100%">Weiter</button>
    </section>`;
  return `
    <section class="karte" style="margin-top:12px">
      <h1 style="margin:0 0 10px;font-size:22px">Wie möchtest du starten?</h1>
      <div class="karte" style="margin:0 0 10px;background:var(--karte-2)">
        <b>📴 Ganz offline</b>
        <p class="klein" style="margin:6px 0 0">Alles läuft mit deinen importierten Dateien: Depots, Gewinn/Verlust, Dividenden, Kalender, Sachwerte, Notizen. Nichts verlässt das Handy.</p>
      </div>
      <div class="karte" style="margin:0;background:var(--karte-2)">
        <b>🌐 Mit Internet</b>
        <p class="klein" style="margin:6px 0 0">Zusätzlich holt die App auf Knopfdruck aktuelle Kurse, Charts, Dividenden- und Earnings-Termine und News für deine Werte. Dabei wird nur abgefragt, <b>welche</b> Werte – keine Stückzahlen, keine Beträge, keine Kontodaten. Eigene API-Schlüssel (optional) gehören auch zu diesem Teil.</p>
      </div>
      <p class="klein">Du kannst das jederzeit unter ⚙️ → Datenschutz umstellen.</p>
      <div class="knoepfe"><button class="knopf" data-einf="${pinFehlt() ? 3 : "fertig"}" data-netz-start="aus">📴 Offline starten</button>
        <button class="knopf haupt" data-einf="${pinFehlt() ? 3 : "fertig"}" data-netz-start="an">🌐 Mit Internet starten</button></div>
    </section>`;
}

/** Erster Start: App-PIN gleich festlegen (Vorgabe 07.11.: ohne PIN fehlte die Abfrage beim Oeffnen). */
const pinFehlt = () => !!(APP && APP.sicherheitStatus) && !sicherheitStatus().pin;

function einfuehrungPin() {
  return `
    <section class="karte" style="margin-top:12px">
      <h1 style="margin:0 0 10px;font-size:22px">🔒 Deine App-PIN</h1>
      <p>Mit einer 6-stelligen PIN werden alle Daten in der App verschlüsselt. Beim Öffnen fragt die App danach. Entsperren per Fingerabdruck gibt es bewusst nicht – private Finanzdaten nur mit PIN.</p>
      <p class="klein warn-t"><b>Wichtig:</b> PIN vergessen = Daten weg. Es gibt keine Hintertür. Eine verschlüsselte Sicherung mit eigenem Passwort schützt davor.</p>
      <form class="formular" id="pin-form">
        <label>PIN (6 Ziffern)<input name="p1" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required></label>
        <label>PIN wiederholen<input name="p2" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required></label>
        <button class="knopf haupt" type="submit" style="width:100%">PIN festlegen</button>
      </form>
      <button class="knopf" data-einf="fertig" style="width:100%;margin-top:10px">Ohne PIN weiter (nicht empfohlen)</button>
    </section>`;
}

// ------------------------------------------------------------ Mehr
// 0.102 (Wunsch 10.12.): Reihenfolge – oben Depots, Buchungen, Steuer, Sachwerte, Benachrichtigungen, API-Schlüssel, Broker; unten Fehler melden und Credits
function mehrSeite() {
  const k = (ziel, symbol, titel, text) => `
    <button class="zeile" data-ziel="${ziel}"><span class="mono">${symbol}</span>
      <span style="min-width:0"><span class="titel">${titel}</span><span class="unter">${text}</span></span><span class="rechts">›</span></button>`;
  return `
    <h2>Mehr</h2>
    <section class="karte liste">
      ${k("depots", "🗂️", "Depots verwalten", "alle Depots als Liste, Cash je Depot, anlegen")}
      ${k("buchungen", "📄", "Buchungen", `${D.buchungen.length} im Depot ${esc(D.name)}`)}
      ${k("steuer", "🧾", "Steuer-Übersicht", "Gewinne je Jahr, Aktien-Topf, Krypto-Haltefrist, Freibeträge")}
      ${k("sachwerte", "📦", "Sachwerte", `${anzahl((S.sachwerte || []).length, "Eintrag", "Einträge")} · Kamera, Laptop, Auto, Gold …`)}
      ${k("hinweise", "🔔", "Benachrichtigungen", EIN().hinweise?.an ? "an · Kurse, Earnings, Schlagzeilen" : "aus · nur mit Internet")}
      ${k("schluessel", "🔑", "API-Schlüssel", "Kurse und Daten (Finnhub, Twelve Data …), KI freiwillig")}
      ${k("broker", "🔌", "Broker-Verbindungen", "Bestand beim Broker mit der App abgleichen – nur lesen")}
      ${k("dokumente", "📁", "Dokumente", "Steuer, Kontoauszüge, Verträge – nur auf deinen Geräten")}
      ${APP?.handyAbruf ? k("handy", "🔗", "Mit Desktop verbinden", "Depots, Alarme und Watchlist im eigenen WLAN abgleichen") : ""}
      ${k("daten", "⬆️", "Import, Kurse &amp; Sichern", "Dateien einlesen, Daten aus dem Internet, Sicherung")}
      ${k("einstellungen", "⚙️", "Einstellungen", "Alarme, Sprache, Design hell/dunkel, Verstecken, Kalender, Startseite")}
      ${EIN().ki ? k("ki", "✨", "KI-Fragen zum Portfolio", "Chat mit Rückfragen, Earnings, Beispiele · nur Name, Einstieg, Long/Short an deinen KI-Anbieter") : ""}
      ${k("sicherheit", "🔒", "Sicherheit &amp; Sicherung", "App-Sperre, Bildschirmschutz, verschlüsselte Sicherung")}
      ${k("datenschutz", "🛡️", "Datenschutz", "was die App wann sendet")}
      <button class="zeile" data-einf="1"><span class="mono">ℹ️</span>
        <span style="min-width:0"><span class="titel">Hinweis &amp; Anleitung</span><span class="unter">keine Anlageberatung · so funktioniert die App</span></span><span class="rechts">›</span></button>
      ${k("webseiten", "🔎", "Nützliche Webseiten", "Heatmaps, Marktstimmung, Kurse, Termine, ETFs – Links für die Recherche")}
      <a class="zeile" href="https://depot-kompass-chart.pages.dev/" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:inherit"><span class="mono">📈</span>
        <span style="min-width:0"><span class="titel">Chart Analyst</span><span class="unter">Bald für alle verfügbar · Testversion ansehen</span></span><span class="rechts">›</span></a>
      ${k("fehlerprotokoll", "🐞", "Fehlerprotokoll", "technische Fehler sammeln, auswerten und teilen – ohne Beträge")}
      ${k("feedback", "🐞", "Fehler melden (Alpha)", "Discord-Ticket – was du schicken sollst und was nicht")}
      ${k("unterstuetzen", "💜", "Credits & Unterstützen", "Wer und was dahintersteckt – und wie du das Projekt unterstützen kannst")}
    </section>
    <h2>Über die App</h2>
    <section class="karte">
      <img src="${location.pathname.includes("/tests/") ? "../assets/" : ""}logo.svg" alt="" class="ueber-logo">
      <p style="margin-top:0;text-align:center"><b>Depot-Kompass</b> · Version ${esc(appVersion())} · Alpha</p>
      <p class="klein" style="text-align:center">Diese App ist in der <b>Alpha-Phase</b>. Fällt dir ein Fehler auf oder hast du eine Idee? Öffne auf unserem Discord ein Ticket:<br>
        <a href="${DISCORD}" style="overflow-wrap:anywhere">discord.gg/wFvFpeKpm</a></p>
      <p class="klein" style="text-align:center">⚠️ Wir schreiben dich nie von uns aus privat an und fragen nie nach Geld oder Zugangsdaten.</p>
      <p class="klein">Idee, Tests &amp; Gestaltung: <b>Depot-Kompass-Team</b><br>
        Ohne Werbung, ohne Tracking, ohne Konto. Keine Anlageberatung.</p>
      <button class="knopf" data-ziel="unterstuetzen" style="width:100%">💜 Credits &amp; Unterstützen</button>
      <button class="knopf" data-los="update-suchen" style="width:100%;margin-top:8px">🔄 Nach Update suchen</button>
      <div id="update-ergebnis">${updateErgebnis()}</div>
    </section>
    <h2>Wenn es schwer wird</h2>
    ${hilfeKasten()}`;
}

/** Hilfe-Kasten (ab 0.66, Wunsch Team 20.11.): TelefonSeelsorge – immer auf „Mehr“, bei extremer Angst auch in der Marktstimmung.
 *  Nummern laut telefonseelsorge.de (geprüft 20.11.2026). Links als tel:, damit man direkt anrufen kann. */
function hilfeKasten() {
  return `<section class="karte" style="border-left:4px solid #39d98a">
      <p style="margin-top:0">Verluste können richtig wehtun – finanziell und im Kopf. Du bist nicht allein. Reden hilft.</p>
      <p><b>TelefonSeelsorge</b> (Deutschland) – kostenlos, anonym, Tag und Nacht:<br>
        <a href="tel:08001110111">0800 111 0 111</a> · <a href="tel:08001110222">0800 111 0 222</a> · <a href="tel:116123">116 123</a><br>
        <span class="klein">Chat &amp; Mail: <a href="https://www.telefonseelsorge.de">telefonseelsorge.de</a></span></p>
      <p class="klein">Akute Gefahr: Notruf <a href="tel:112">112</a>. In anderen Ländern: <a href="https://findahelpline.com">findahelpline.com</a></p>
      <p class="klein" style="margin-bottom:0">Und für den Markt: keine Entscheidung in Panik, Hebel raus, Pausen sind erlaubt.</p>
    </section>`;
}

/** Spenden (ab 0.45, Adressen 14.11.2026, Pruefsummen kontrolliert). Leere Eintraege erscheinen nicht. */
const SPENDEN = [
  { id: "hype", name: "Hyperliquid", wert: "0x8Df090f2176bF76270dE12Bbe9E5B811Cf5b18B4" },
  { id: "btc", name: "Bitcoin (BTC)", wert: "bc1qxkw0k556x9qdr5hqjf7lfkdktjx0masdvs98cp" },
  { id: "xmr", name: "Monero (XMR)", wert: "47WpTbRSA4UAA3Rx2iZcBqMfP8bMwKhF6BYio31umvJQ2zMNNn7GCJQSAYySHvkAcDKvSJ8DDMcSdeKWrA8ULQ1BA1E2aqc" },
  { id: "eth", name: "Ethereum (ETH · MetaMask)", wert: "0x51234446Cb2DF9860D2C65B96F240d3bdFAe696F" },
  { id: "sol", name: "Solana (SOL)", wert: "BCjbXmmMD976EjQkn4tMwP71W6EDMu5z7exGWLVGZF8Q" },
  { id: "trx", name: "Tron (TRX)", wert: "TJ3oMWqVES94LgR1MZs3eLCGAS5i2jpE4o" },
  { id: "xlm", name: "Stellar (XLM)", wert: "GD5PG25W25JIQU4VR4WXZURUGU2VIYSYBIBAJX7VUWCRGW76RPRLYG4P" },
];
function spendenZeilen() {
  const da = SPENDEN.filter((s) => s.wert);
  if (!da.length) return `<button class="knopf" style="width:100%" disabled>☕ Spenden-Möglichkeiten folgen zum Release</button>`;
  // Lesbar (Vorgabe 15.11.): Name + Kopier-Knopf oben, Adresse darunter in voller Breite, Festbreitenschrift, in Vierergruppen.
  // Kopiert wird immer die Original-Adresse ohne Leerzeichen.
  const gruppen = (a) => esc(a).replace(/(.{4})(?=.)/g, "$1 ");
  return da.map((s) => `
      <div class="spende">
        <div class="spende-kopf"><b>${esc(s.name)}</b><button class="knopf klein" data-kopieren="${esc(s.wert)}">📋 Kopieren</button></div>
        <code class="spende-adresse" data-kein-tr>${gruppen(s.wert)}</code>
      </div>`).join("");
}
document.addEventListener("click", (ev) => {
  const x = ev.target.closest("[data-kopieren]");
  if (!x) return;
  const text = x.dataset.kopieren;
  try {
    if (APP && APP.kopieren) APP.kopieren(text);
    else navigator.clipboard.writeText(text);
    meldung("In die Zwischenablage kopiert.");
  } catch (e) { meldung("Kopieren ging nicht – bitte von Hand markieren."); }
});

function datenschutzSeite() {
  const aus = sicherheitStatus().netzAus;
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>Datenschutz</span></h2>
    <section class="karte">
      <p style="margin-top:0"><b>📴 Offline</b> – deine Daten bleiben auf diesem Handy. Kein Konto, keine Werbung, kein Tracking, kein Google-Backup. Die App braucht keine Kontakte, keinen Standort und keine Kamera.</p>
    </section>
    <h2>🌐 Internet</h2>
    <section class="karte liste">
      <label class="zeile" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer">
        <span style="min-width:0"><span class="titel">Internet-Abrufe erlauben</span><span class="unter">${aus ? "Aus – die App geht nie ins Netz." : "An – nur wenn du einen Knopf drückst."}</span></span>
        <input type="checkbox" data-schalter="netz" ${aus ? "" : "checked"} style="width:26px;height:26px"></label>
    </section>
    <section class="karte">
      <p style="margin-top:0">Wenn an, fragt die App auf Knopfdruck ab, <b>welche</b> Werte du hast – nie Stückzahlen, Beträge oder Kontodaten:</p>
      <ul class="klein" style="padding-left:18px;margin:0">
        <li><b>Kurse &amp; Daten aktualisieren:</b> Yahoo Finance (Kurse, Charts, Dividenden, Earnings).</li>
        <li><b>Zertifikate, Optionsscheine, Anleihen:</b> Onvista (Kurs per ISIN/WKN), ebenfalls nur beim Aktualisieren.</li>
        <li><b>News laden:</b> Google News, Yahoo und deine eigenen Quellen.</li>
        <li><b>Marktdaten im Detail eines Werts:</b> Krypto-Markt (Kraken, Binance), Optionsmarkt und Nachtsitzung (Nasdaq, Deribit) – nur das Kürzel des Werts (z. B. NVDA, BTC), nur auf Knopfdruck bzw. beim Laden der Kerzen.</li>   <!-- 0.99 -->
        <li><b>Nach Update suchen:</b> fragt bei GitHub nur die Nummer der neuesten Version ab – nur wenn du den Knopf drückst.</li>
        <li><b>Mit Desktop verbinden:</b> nur wenn du es einrichtest. Dann gehen deine Depotdaten verschlüsselt an deine eigene Desktop-App im selben WLAN, nie ins Internet.</li>
        <li><b>Links</b> (Artikel, Schlüssel holen) öffnen im Browser.</li>
        <li><b>API-Schlüssel</b> (⚙️ → API-Schlüssel) gehen nur an den jeweiligen Dienst.</li>
        <li><b>Fehler melden:</b> nur über ein Ticket auf unserem Discord – was du dort schreibst, entscheidest du selbst.</li>
        ${EIN().ki ? `<li><b>KI (Zusatzmodul, an):</b> der angezeigte Text an den gewählten Anbieter (OpenRouter, Anthropic, OpenAI oder Google), mit deinem Schlüssel – Namen, Einstiegskurse, Long/Short, Schlagzeilen, bei Einzelwerten öffentliche Quartalszahlen (Anteile nur auf Wunsch), nie Depotbeträge oder Stückzahlen. Rückfragen senden das bisherige Gespräch mit.</li>` : ""}
        ${hinweise().an ? `<li><b>Benachrichtigungen (an):</b> alle paar Stunden im Hintergrund öffentliche Kurse (Yahoo) zu deinen Tickern und Schlagzeilen (Google News) zu den Namen deiner Werte – nie Beträge, Stückzahlen oder Konten.</li>` : ""}
      </ul>
      <p class="klein" style="margin-bottom:0">Die Dienste sehen dabei deine IP-Adresse.</p>
    </section>
    <h2>🔒 Schutz</h2>
    <section class="karte">
      <ul class="klein" style="padding-left:18px;margin:0">
        <li>Nur verschlüsselte Verbindungen (HTTPS).</li>
        <li>Mit App-PIN sind alle Daten verschlüsselt und an dieses Handy gebunden.</li>
        <li>Sicherungen und Exporte nur verschlüsselt, mit deinem eigenen Passwort.</li>
      </ul>
    </section>`;
}

// ------------------------------------------------------------ Ereignisse
document.addEventListener("click", (e) => {
  const t = (s) => e.target.closest(s);
  let x;
  if ((x = t("[data-pin]"))) return pinTaste(x.dataset.pin);
  if ((x = t('[data-los="pin-vergessen"]'))) {
    if (!confirm("PIN vergessen? Dann werden ALLE Daten in der App gelöscht – Depots, Watchlist, Notizen, Schlüssel. Das lässt sich nicht rückgängig machen.")) return;
    if (!confirm("Wirklich alles löschen? Wiederherstellen geht danach nur mit einer .dksafe-Sicherung und deren Passwort.")) return;
    APP?.allesLoeschen?.(); return;
  }
  if ((x = t("[data-einf]"))) {
    if (x.dataset.einf === "fertig") {
      if (x.dataset.netzStart && APP && APP.netzSetzen) APP.netzSetzen(x.dataset.netzStart === "aus");
      (S.einstellungen ??= {}).einfuehrung = EINFUEHRUNG_STAND; ui.einfuehrung = null; sichern();
      zeige(D.buchungen.length ? "uebersicht" : "daten");
      return geteiltVerarbeiten();
    }
    if (x.dataset.netzStart && APP && APP.netzSetzen) APP.netzSetzen(x.dataset.netzStart === "aus");
    ui.einfuehrung = +x.dataset.einf; zeichnen(); return scrollTo(0, 0);
  }
  if ((x = t("[data-newsfilter]"))) { ui.newsFilter = x.dataset.newsfilter; return zeichnen(); }
  if ((x = t("[data-watch]"))) { ui.watch = x.dataset.watch; ui.treffer = null; ui.watchEntwurf = null; zeichnen(); return scrollTo(0, 0); }
  if ((x = t("[data-watch-loeschen]"))) {
    if (!confirm("Von der Watchlist entfernen?")) return;
    S.watchlist = S.watchlist.filter((w) => w.id !== x.dataset.watchLoeschen); S.alarme = alarme().filter((a) => a.bezug !== "w:" + x.dataset.watchLoeschen); ui.watch = null; sichern(); return zeichnen();
  }
  if ((x = t("[data-notiz-neu]"))) { ui.notiz = { bezug: x.dataset.notizNeu }; zeichnen(); return scrollTo(0, 0); }
  if ((x = t("[data-notiz]"))) { ui.notiz = { id: x.dataset.notiz }; zeichnen(); return scrollTo(0, 0); }
  if ((x = t("[data-notiz-loeschen]"))) {
    if (!confirm("Notiz löschen?")) return;
    S.notizen = S.notizen.filter((n) => n.id !== x.dataset.notizLoeschen); ui.notiz = null; sichern(); return zeichnen();
  }
  if ((x = t("[data-schluessel-pruefen]"))) return schluesselPruefen(x.dataset.schluesselPruefen);
  if ((x = t("[data-schluessel-weg]"))) { if (confirm("Schlüssel entfernen?")) schluesselSpeichern(x.dataset.schluesselWeg, ""); return; }
  if ((x = t("[data-ticker-wahl]"))) {
    document.getElementById("watch-ticker").value = x.dataset.tickerWahl;
    ui.treffer = null;
    const f = document.getElementById("watch-form"); f.requestSubmit(); return;
  }
  if ((x = t("[data-watchmonat]"))) { ui.watchMonat = x.dataset.watchmonat; ui.watchTag = null; return zeichnen(); }   // 0.100 Watchlist-Kalender
  if ((x = t("[data-watchtag]"))) { ui.watchTag = ui.watchTag === x.dataset.watchtag ? null : x.dataset.watchtag; return zeichnen(); }
  if ((x = t("[data-los]"))) {
    if (x.dataset.los === "watch-nacht") return watchNachtLaden();
    if (x.dataset.los === "ticker-suchen") return tickerTreffer();
    if (x.dataset.los === "news-laden") return newsLaden();
    if (x.dataset.los === "stimmung-laden") return stimmungLaden();
    if (x.dataset.los === "update-suchen") return updateSuchen();
    if (x.dataset.los === "krypto-markt") return kryptoMarktLaden(x.dataset.id);
    if (x.dataset.los === "options-markt") return optionsMarktLaden(x.dataset.id);   // 0.99
    if (x.dataset.los === "neu-gelesen") { (S.einstellungen ||= {}).neuGesehen = appVersion(); sichern(); return zeichnen(); }
    if (x.dataset.los === "ordner-waehlen") return APP ? APP.ordnerWaehlen() : meldung("Nur in der App.");
    if (x.dataset.los === "jetzt-sichern") {
      const r = APP ? APP.jetztSichern() : "Nur in der App.";
      const cs = APP?.sicherheitStatus ? (() => { try { const q = APP.sicherheitStatus(); return (typeof q === "string" ? JSON.parse(q) : q)?.chart; } catch { return ""; } })() : "";
      meldung(r.startsWith("ok:") ? "Gesichert: " + r.slice(3) + (cs === "ja" ? " (mit Chart-Stand)" : cs === "nein" ? " (ohne Chart-Stand, Chart Analyst nicht erreichbar)" : "") : "Sicherung fehlgeschlagen: " + r); return zeichnen();
    }
    if (x.dataset.los === "wiederherstellen-weg") { ui.wiederherstellen = null; return zeichnen(); }
    if (x.dataset.los === "ki-modelle") return kiModelleLaden();
    if (x.dataset.los === "ki-senden") return kiSenden();
    if (x.dataset.los === "ki-an") { (S.einstellungen ??= {}).ki = true; sichern(); meldung("KI eingeschaltet – es wird erst beim Senden etwas übertragen."); return zeichnen(); }
    if (x.dataset.los === "ki-rueck") return kiRueckfrage();
    if (x.dataset.los === "ki-neu") { ui.kiChatId = null; ui.kiRueck = ""; return zeichnen(); }
    if (x.dataset.los === "ki-notiz") {
      const chat = kiChat(); if (!chat) return;
      const text = chat.nachrichten.filter((n) => n.rolle !== "fehler").map((n) => n.rolle === "ki" ? n.text : "Frage: " + (n.daten ? chat.titel : n.text)).join("\n\n");
      (S.notizen ??= []).push({ id: neueId("n"), datum: new Date().toISOString(), bezug: "ki:" + S.aktiv,
        bezugName: "KI · " + (KI_ANBIETER[chat.anbieter]?.name || chat.anbieter), titel: chat.titel + " " + datum(heute()), text });
      sichern(); meldung("Als Notiz gespeichert.");
    }
  }
});

document.addEventListener("change", (e) => {
  const sch = e.target.dataset?.schalter;
  if (sch && APP) {
    if (sch === "schutz") APP.schutzSetzen(e.target.checked);
    if (sch === "netz") { APP.netzSetzen(!e.target.checked); wachterAbgleich(); }
    meldung(e.target.checked ? "Eingeschaltet." : "Ausgeschaltet.");
    return zeichnen();
  }
  if (e.target.id === "ki-richtung") { ui.kiRichtung = e.target.value; ui.kiAntwort = null;
    if (KI_EINZEL.has(ui.kiRichtung) && !kiSicht().liste.some((p) => p.id === ui.kiWert))
      ui.kiWert = ([...kiSicht().liste].sort((a, b) => b.wert - a.wert).find((p) => (p.inst.art || "Aktie") === "Aktie") || {}).id;
    return zeichnen(); }
  if (e.target.id === "ki-wert") { ui.kiWert = e.target.value; ui.kiAntwort = null; return zeichnen(); }
  if (e.target.id === "ki-frage") { ui.kiFrage = e.target.value; return zeichnen(); }
  if (e.target.id === "ki-prozente") { (S.einstellungen ??= {}).kiProzente = e.target.checked; ui.kiAntwort = null; sichern(); return zeichnen(); }
  if (e.target.id === "ki-modell") { kiEinst().kiModellJe[kiAnbieter()] = e.target.value; sichern(); return zeichnen(); }
  if (e.target.id === "ki-anbieter") { kiEinst().kiAnbieter = e.target.value; sichern(); return zeichnen(); }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "notiz-suche") {
    ui.notizSuche = e.target.value;
    const pos = e.target.selectionStart;
    zeichnen();
    const f = document.getElementById("notiz-suche"); f.focus(); f.setSelectionRange(pos, pos);
  }
});

document.addEventListener("submit", (e) => {
  const f = new FormData(e.target);
  if (e.target.id === "watch-form") {
    e.preventDefault();
    const neu = ui.watch === "neu";
    const w = neu ? { id: neueId("w"), aufgenommen: heute() } : S.watchlist.find((x) => x.id === ui.watch);
    const kennung = String(f.get("kennung") || "").trim().toUpperCase();
    if (!neu && kennung !== (w.kennung || "")) { w.ticker = ""; w.verlauf = null; w.termine = null; w.kursStart = null; }
    Object.assign(w, { name: String(f.get("name")).trim(), kennung, art: f.get("art"), notiz: String(f.get("notiz") || "").trim() });
    const tk = String(f.get("ticker") || "").trim();
    if (tk) w.ticker = tk;
    const kurs = zahl(f.get("kurs"));
    if (kurs != null) { w.kurs = kurs; w.kursHand = true; w.kursStart ??= kurs; } else if (w.kursHand) { w.kursHand = false; }
    if (neu) { (S.watchlist ??= []).push(w); ui.watchEntwurf = null; }
    ui.treffer = null;
    ui.watch = neu ? null : w.id;
    sichern(); meldung(neu ? "Zur Watchlist hinzugefügt – Kurs kommt mit „Kurse & Daten aktualisieren“." : "Gespeichert.");
    return zeichnen();
  }
  if (e.target.id === "pin-form") {
    e.preventDefault();
    const a = String(f.get("p1") || ""), b = String(f.get("p2") || "");
    if (!/^\d{6}$/.test(a)) return meldung("Die PIN muss genau 6 Ziffern haben.");
    if (a !== b) return meldung("Die PINs sind nicht gleich.");
    const ok = APP ? APP.pinSetzen(a) : false;
    meldung(ok ? "PIN gespeichert – Daten sind jetzt verschlüsselt." : "PIN konnte nicht gespeichert werden.");
    if (ok && ui.einfuehrung) {          // aus der Einfuehrung: fertig, weiter zur Sicherung
      (S.einstellungen ??= {}).einfuehrung = EINFUEHRUNG_STAND; ui.einfuehrung = null; sichern();
      meldung("PIN gespeichert. Hier kannst du noch die Sicherung einrichten."); return zeige("sicherheit");
    }
    if (ok) sichern();
    return zeichnen();
  }
  if (e.target.id === "pin-aus-form") {
    e.preventDefault();
    if (!confirm("App-Sperre ausschalten? Die Daten liegen dann wieder unverschlüsselt in der App.")) return;
    const ok = APP ? APP.sperreAufheben(String(f.get("pin") || "")) : false;
    meldung(ok ? "Sperre aus." : "Falsche PIN."); return zeichnen();
  }
  if (e.target.id === "pw-form") {
    e.preventDefault();
    const a = String(f.get("pw1") || ""), b = String(f.get("pw2") || "");
    if (a.length < 20) return meldung("Mindestens 20 Zeichen.");
    if (!passwortStark(a)) return meldung("Zu einfach – bitte Buchstaben und Zahlen mischen, keine Wiederholungen.");
    if (a !== b) return meldung("Die Passwörter sind nicht gleich.");
    const ok = APP ? APP.schluesselSetzen("sicherung", a) : false;
    meldung(ok ? "Passwort gespeichert." : "Nur in der App möglich."); return zeichnen();
  }
  if (e.target.id === "wiederherstellen-form") {
    e.preventDefault();
    if (ui.wiederherstellen.zip) {
      if (!APP?.zipLesen) return meldung("Nur in der App möglich.");
      let r = {};
      const pwRoh = String(f.get("pw") || "");   // 0.110: beim Kopieren rutschen oft Leerzeichen/Zeilenumbruch mit
      try { r = JSON.parse(APP.zipLesen(ui.wiederherstellen.zip, pwRoh)); } catch { r = { fehler: "nicht lesbar" }; }
      if (r.fehler === "passwort" && pwRoh.trim() !== pwRoh) { try { r = JSON.parse(APP.zipLesen(ui.wiederherstellen.zip, pwRoh.trim())); } catch { r = { fehler: "nicht lesbar" }; } }
      if (r.fehler) return meldung(r.fehler === "passwort" ? "Falsches Passwort." : r.fehler === "beschaedigt" ? "Die ZIP ist beschädigt oder verändert." : "ZIP nicht lesbar: " + r.fehler);
      ui.wiederherstellen = null;
      if (r.originale) meldung(`${r.originale} Originale entpackt.`);
      ui.vollsicherung = vollsicherungAus(JSON.parse(r.daten)); return zeichnen();
    }
    const pwRoh = String(f.get("pw") || "");   // 0.110: erst genau, dann ohne Rand-Leerzeichen/Zeilenumbruch
    const json = APP ? (APP.entschluesseln(ui.wiederherstellen.text, pwRoh) || (pwRoh.trim() !== pwRoh ? APP.entschluesseln(ui.wiederherstellen.text, pwRoh.trim()) : "")) : "";
    if (!json) return meldung("Falsches Passwort oder beschädigte Datei. Gefragt ist das Sicherungs-Passwort (das beim Sichern festgelegte), nicht die App-PIN.");
    ui.wiederherstellen = null;
    if (!/^\s*\{/.test(json)) {             // verschluesselter CSV-Export -> normaler Import mit Vorschau
      try { ui.seite = "daten"; ui.vorschau = erkennen(json, "export.csv"); } catch (err) { meldung(err.message); }
      return zeichnen();
    }
    let inhalt = null; try { inhalt = JSON.parse(json); } catch { /* unten */ }
    if (inhalt && inhalt.depotKompassDepot && inhalt.depot) {          // ein einzelnes geteiltes Depot -> hinzufuegen statt ersetzen
      ui.depotEmpfang = { depot: inhalt.depot, erstellt: inhalt.erstellt || "" }; return zeichnen();
    }
    ui.vollsicherung = vollsicherungAus(inhalt || {}); return zeichnen();
  }
  if (e.target.id === "notiz-form") {
    e.preventDefault();
    const n = ui.notiz.id ? S.notizen.find((x) => x.id === ui.notiz.id)
      : ((S.notizen ??= []).push({ id: neueId("n"), datum: new Date().toISOString(), bezug: ui.notiz.bezug || "" }), S.notizen.at(-1));
    n.titel = String(f.get("titel") || "").trim(); n.text = String(f.get("text") || "").trim();
    if (ui.notiz.rechner) n.rechner = ui.notiz.rechner;          // Hebel-Rechnung mit speichern (Chart in der Notiz)
    if (ui.notiz.plan) n.plan = ui.notiz.plan;                   // Rechner-Plan (Positionsgroesse, Nachkauf, Gewinnmitnahme) mit speichern
    if (ui.notiz.bildWeg) delete n.bild; else if (ui.notiz.bild) n.bild = ui.notiz.bild;   // 0.111: Bild in der Notiz
    if (ui.notiz.produkt) { n.bezug = ui.notiz.produkt.bezug; n.bezugName = ui.notiz.produkt.name; }   // 0.127
    else n.bezugName = bezugName(n.bezug) || n.bezugName || "";
    n.geaendert = new Date().toISOString();
    ui.notiz = null; sichern(); meldung("Notiz gespeichert."); return zeichnen();
  }
  if (e.target.dataset.schluesselForm) {
    e.preventDefault();
    const wert = String(f.get("wert") || "").trim();
    if (wert) schluesselSpeichern(e.target.dataset.schluesselForm, wert);
  }
});

// ------------------------------------------------------------ Sachwerte (0.16)
// Vermoegen ausserhalb der Depots: Kamera, Laptop, Auto, Gold im Tresor ...
// Wert = von Hand geschaetzt, sonst Kaufpreis mit jaehrlichem Wertverlust.
// Zaehlt im Gesamtvermoegen (Depots-Seite), nie im Depot-Chart.
const SACH_ARTEN = { Technik: 25, Fahrzeug: 15, "Möbel & Haushalt": 10, "Edelmetall (physisch)": 0, "Uhren & Schmuck": 0,
                     Sammlung: 0, Immobilie: 0, "Forderung / Darlehen": 0, Sonstiges: 0 };

function sachwertWert(x) {
  if (x.wert != null) return x.wert;
  const jahre = x.kaufdatum ? Math.max(0, (Date.now() - new Date(x.kaufdatum + "T12:00")) / (365.25 * 864e5)) : 0;
  return Math.max(0, (x.kaufpreis || 0) * Math.pow(1 - (x.verlust || 0) / 100, jahre));
}

function sachwerteSumme() { return (S.sachwerte || []).reduce((s, x) => s + sachwertWert(x), 0); }

function sachwerteSeite() {
  const l = S.sachwerte || [], summe = sachwerteSumme();
  const x = ui.sachwert === "neu" ? { art: "Technik", verlust: SACH_ARTEN.Technik } : l.find((y) => y.id === ui.sachwert);
  const jeArt = {};
  for (const y of l) jeArt[y.art] = (jeArt[y.art] || 0) + sachwertWert(y);
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>Sachwerte</span></h2>
    <section class="karte gesamt">
      <div class="label">Sachwerte zusammen (geschätzt)</div>
      <div class="zahl">${eur(summe)}</div>
      ${Object.entries(jeArt).sort((a, b) => b[1] - a[1]).map(([a, w]) => `<div class="klein">${esc(a)}: ${eur(w)} · ${ant(summe ? w / summe * 100 : 0)}</div>`).join("")}
      <p class="klein">Geschätzte Werte – zählen im Gesamtvermögen mit.</p>
    </section>
    ${x ? `
    <form class="karte formular" id="sachwert-form">
      <label>Was<input name="name" value="${esc(x.name || "")}" required placeholder="z. B. Kamera, Laptop, Auto"></label>
      <div class="zwei"><label>Art<select name="art" id="sachwert-art">${Object.keys(SACH_ARTEN).map((a) => `<option ${x.art === a ? "selected" : ""}>${esc(a)}</option>`).join("")}</select></label>
        <label>Gekauft am<input name="kaufdatum" type="date" value="${esc(x.kaufdatum || "")}"></label></div>
      <div class="zwei"><label>Kaufpreis €<input name="kaufpreis" inputmode="decimal" value="${x.kaufpreis != null ? String(x.kaufpreis).replace(".", ",") : ""}"></label>
        <label>Wertverlust % pro Jahr<input name="verlust" id="sachwert-verlust" inputmode="decimal" value="${x.verlust != null ? String(x.verlust).replace(".", ",") : ""}"></label></div>
      <label>Heutiger Wert € (leer = aus Kaufpreis und Wertverlust)<input name="wert" inputmode="decimal" value="${x.wert != null ? String(x.wert).replace(".", ",") : ""}"></label>
      <label>Notiz<input name="notiz" value="${esc(x.notiz || "")}" placeholder="z. B. Seriennummer, Rechnung im Ordner …"></label>
      <div class="knoepfe"><button class="knopf haupt" type="submit">Speichern</button>
        <button class="knopf" type="button" data-sachwert-weg="1">Abbrechen</button>
        ${ui.sachwert !== "neu" ? `<button class="knopf gefahr" type="button" data-sachwert-loeschen="${esc(x.id)}">Löschen</button>` : ""}</div>
    </form>` : ""}
    <section class="karte liste">
      ${l.length ? [...l].sort((a, b) => sachwertWert(b) - sachwertWert(a)).map((y) => `
        <button class="zeile" data-sachwert="${esc(y.id)}">
          <span class="mono">${{ Technik: "💻", Fahrzeug: "🚗", "Edelmetall (physisch)": "🪙", "Uhren & Schmuck": "⌚", Immobilie: "🏠", Sammlung: "🗃️" }[y.art] || "📦"}</span>
          <span style="min-width:0"><span class="titel">${esc(y.name)}</span>
            <span class="unter">${esc(y.art)}${y.kaufdatum ? " · seit " + datum(y.kaufdatum) : ""}${y.wert == null && y.verlust ? ` · −${fPct.format(y.verlust)} %/Jahr` : y.wert != null ? " · Wert von Hand" : ""}</span></span>
          <span class="rechts"><b>${eur(sachwertWert(y))}</b>${y.kaufpreis ? `<span class="klein">Kauf ${eur(y.kaufpreis, true)} · <span class="${vz(sachwertWert(y) - y.kaufpreis)}-t">${pctAbst(sachwertWert(y), +y.kaufpreis)}</span></span>` : ""}</span>
        </button>`).join("") : `<p class="klein" style="margin:8px">Noch nichts eingetragen. Unten rechts auf <b>+</b>.</p>`}
    </section>
    <button class="fab" data-sachwert="neu" aria-label="Sachwert eintragen">+</button>`;
}

document.addEventListener("click", (e) => {
  const t = (s) => e.target.closest(s);
  let x;
  if ((x = t("[data-sachwert]"))) {
    ui.sachwert = x.dataset.sachwert; ui.plus = null;
    if (x.dataset.zielSeite) ui.seite = x.dataset.zielSeite;
    zeichnen(); return scrollTo(0, 0);
  }
  if (t("[data-kal-alle]")) ui.kalenderAlle = true;          // "Kalender ›" aus der Gesamtuebersicht
  if (t("[data-sachwert-weg]")) { ui.sachwert = null; return zeichnen(); }
  if ((x = t("[data-sachwert-loeschen]"))) {
    if (!confirm("Diesen Sachwert löschen?")) return;
    S.sachwerte = (S.sachwerte || []).filter((y) => y.id !== x.dataset.sachwertLoeschen); ui.sachwert = null; sichern(); return zeichnen();
  }
});
document.addEventListener("change", (e) => {
  // Art gewaehlt -> ueblichen Wertverlust vorschlagen (bleibt aenderbar)
  if (e.target.id === "sachwert-art") document.getElementById("sachwert-verlust").value = String(SACH_ARTEN[e.target.value] ?? 0);
});
document.addEventListener("submit", (e) => {
  if (e.target.id !== "sachwert-form") return;
  e.preventDefault();
  const f = new FormData(e.target);
  const neu = ui.sachwert === "neu";
  const x = neu ? { id: neueId("s") } : (S.sachwerte || []).find((y) => y.id === ui.sachwert);
  Object.assign(x, { name: String(f.get("name") || "").trim(), art: f.get("art"), kaufdatum: f.get("kaufdatum") || "",
                     kaufpreis: zahl(f.get("kaufpreis")), verlust: zahl(f.get("verlust")), wert: zahl(f.get("wert")),
                     notiz: String(f.get("notiz") || "").trim() });
  if (neu) (S.sachwerte ??= []).push(x);
  ui.sachwert = null; sichern(); meldung("Gespeichert."); zeichnen();
});

// ------------------------------------------------------------ Einstellungen (0.17)
// Jeder stellt die App fuer sich ein. Gespeichert in S.einstellungen (mit PIN verschluesselt);
// nur das Design zusaetzlich im Browser-Speicher, damit schon das PIN-Feld passt.
const KAL_ARTEN = { Dividende: "💶 Dividenden (erhalten, Zahltag)", "Ex-Dividende": "✂️ Ex-Tage mit Berechtigung", Earnings: "📊 Earnings (Quartalszahlen)",
                    "Haltefrist endet": "⏳ Haltefrist Krypto", Kauf: "🛒 Käufe", Verkauf: "🏷️ Verkäufe", Steuertermin: "🧾 Steuertermine (ohne Gewähr)", eigen: "📌 eigene Termine" };

function einstellungenSeite() {
  const e = S.einstellungen ||= {};
  const wahl = (name, aktuell, optionen) => `<div class="reiter" style="flex-wrap:wrap">${Object.entries(optionen).map(([w, t]) =>
    `<button type="button" data-einst="${name}" data-wert="${w}" class="${String(aktuell) === w ? "aktiv" : ""}">${t}</button>`).join("")}</div>`;
  const sperre = APP && APP.sicherheitStatus ? sicherheitStatus().sperreNach : null;
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>Einstellungen</span></h2>
    <h2>🌐 Sprache / Language</h2>
    <section class="karte">${wahl("sprache", sprache(), SPRACHEN)}
      <p class="klein">Weitere Sprachen folgen. Zahlen und Daten bleiben vorerst im deutschen Format.</p></section>
    <h2>🔔 Alarme</h2>
    <section class="karte"><button class="knopf haupt" data-ziel="alarmeinst" style="width:100%">🔔 Alarm-Einstellungen</button>
      <p class="klein">Lautstärke, Vibration, eigene Töne (MP3, WAV …) und alle ${alarme().length} Alarme an einem Ort verwalten.</p></section>
    <h2>Design</h2>
    <section class="karte">${wahl("design", e.design || "system", { system: "wie Handy", hell: "☀️ hell", dunkel: "🌙 dunkel", schwarz: "⚫ schwarz (OLED)" })}
</section>
    <h2>Verstecken (Auge oben rechts)</h2>
    <section class="karte">${wahl("verstecken", e.verstecken || "betraege", { betraege: "nur Beträge", kurse: "+ Kurse", alles: "alles" })}
      <ul class="klein" style="padding-left:18px;margin:10px 0 0">
        <li><b>nur Beträge:</b> Positionsgrößen und dein ganzes Kapital werden ausgeblendet – du siehst alles nur in Prozent, dazu Kaufkurs und Kurs.</li>
        <li><b>+ Kurse:</b> nur noch Prozent.</li>
        <li><b>alles:</b> auch die Prozente.</li></ul></section>
    <h2>Kalender</h2>
    <section class="karte liste">
      ${Object.entries(KAL_ARTEN).map(([k, t]) => `<label class="zeile" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer">
        <span class="titel">${t}</span><input type="checkbox" data-kalart-ein="${esc(k)}" ${(e.kalAus || {})[k] ? "" : "checked"} style="width:24px;height:24px"></label>`).join("")}
    </section>
    <section class="karte">${wahl("kalTage", e.kalTage || 365, { 30: "30 Tage", 90: "3 Monate", 180: "6 Monate", 365: "12 Monate" })}
      <p class="klein">So weit schaut der Kalender voraus.</p></section>
    <h2>Depot-Anzeige</h2>
    <section class="karte">${wahl("anzeigeWaehrung", e.anzeigeWaehrung || "EUR", { EUR: "€ Euro", USD: "$ Dollar" })}
      <p class="klein">Zeigt Werte, Gewinne und Kurse im Depot in US-Dollar – umgerechnet mit dem Kurs EUR/USD vom letzten Aktualisieren. Gerechnet, gespeichert und eingegeben wird weiter in Euro. Die Rechner haben ihre eigene Währung (unten).</p>
      ${e.anzeigeWaehrung === "USD" ? (e.eurUsd?.kurs > 0 ? `<p class="klein">1 € = <b>${fZahl.format(rund(e.eurUsd.kurs, 4))}</b> $ · Stand <b>${esc(datum(e.eurUsd.datum))}</b></p>` : `<p class="klein warn-t">Noch kein Kurs EUR/USD – einmal „Kurse &amp; Daten aktualisieren“ tippen. Bis dahin bleibt die Anzeige in Euro.</p>`) : ""}</section>
    <h2>Währung der Rechner</h2>
    <section class="karte">${wahl("rechnerWaehrung", e.rechnerWaehrung || "EUR", { EUR: "€ Euro", USD: "$ Dollar", CAD: "CA$ Kanada", CHF: "CHF", GBP: "£ Pfund", USDT: "USDT" })}
      <p class="klein">Damit starten die Rechner (Hebel, Positionsgröße, Tranchen, Gewinnmitnahme). Im Rechner selbst kannst du sie jederzeit umstellen. Fremdwährungen rechnen mit eigenem Zeichen; den Kurs zum Euro holt „Kurse & Daten aktualisieren“ oder du trägst ihn im Rechner ein. Dein Depot bleibt in Euro.</p></section>
    <h2>Hebel-Rechner</h2>
    <section class="karte">${wahl("maxHebel", e.maxHebel || 10, { 5: "bis 5×", 10: "bis 10×", 20: "bis 20×", 50: "bis 50×", 100: "bis 100×", 200: "bis 200×" })}
      <p class="klein">So weit geht der Schieberegler, bei Bitunix immer bis zum Höchsthebel des Coins. Höherer Hebel = Knock-out rückt sehr nah an den Einstieg.</p></section>
    <h2>Zusatzmodule</h2>
    <section class="karte liste">
      <label class="zeile" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer">
        <span style="min-width:0"><span class="titel">✨ KI-Zusammenfassung</span><span class="unter">Aus (Standard) = KI ist komplett ausgeblendet und nichts wird gesendet. An = unten in der Leiste erscheint „KI“: KI-Chat zu Portfolio, Einzelwerten und Watchlist über deinen Anbieter (eigener Schlüssel) – nur Name, Einstiegskurs, Long/Short (Anteile nur auf Wunsch), nie Depotbeträge, Stückzahlen oder Konten, nur auf Knopfdruck.</span></span>
        <input type="checkbox" data-modul="ki" ${e.ki ? "checked" : ""} style="width:24px;height:24px"></label>
    </section>
    <h2>Start</h2>
    <section class="karte">${wahl("startseite", e.startseite || "uebersicht", { uebersicht: "Übersicht", positionen: "Positionen", kalender: "Kalender", news: "News" })}
      <p class="klein">Welche Seite beim Öffnen kommt.</p></section>
    ${sperre != null ? `<h2>App-Sperre</h2>
    <section class="karte">${wahl("sperreNach", String(sperre), { 0: "sofort", 60: "nach 1 Min.", 300: "nach 5 Min.", 900: "nach 15 Min.", 1800: "nach 30 Min.", 3600: "nach 1 Stunde", 14400: "nach 4 Stunden" })}
      <p class="klein">Wann nach dem Verlassen wieder die PIN kommt.</p></section>` : ""}
    <h2>🔎 Recherche</h2>
    <section class="karte"><button class="knopf" data-ziel="webseiten" style="width:100%">🔎 Nützliche Webseiten</button>
      <p class="klein">Heatmaps, Marktstimmung, Kurse, Termine, ETFs – mit Shoutout an stocknest.app.</p></section>`;
}

document.addEventListener("click", (ev) => {
  const x = ev.target.closest("[data-einst]");
  if (!x) return;
  const e = S.einstellungen ||= {}, k = x.dataset.einst, w = x.dataset.wert;
  if (k === "sperreNach") { if (APP && APP.sperreNachSetzen) APP.sperreNachSetzen(+w); return zeichnen(); }
  e[k] = k === "kalTage" || k === "maxHebel" ? +w : w;
  if (k === "design") designAnwenden();
  sichern(); zeichnen();
  if (k === "kursBoerse" && typeof wachterAbgleich === "function") wachterAbgleich();   // 0.91: Hintergrund-Alarme mit derselben Boerse
});
document.addEventListener("change", (ev) => {
  const m = ev.target.dataset?.modul;
  if (m) { (S.einstellungen ||= {})[m] = ev.target.checked; sichern(); return zeichnen(); }
  const k = ev.target.dataset?.kalartEin;
  if (k == null) return;
  const e = S.einstellungen ||= {};
  (e.kalAus ||= {})[k] = !ev.target.checked;
  sichern();
});

// ------------------------------------------------------------ Hebel-Rechner (0.28: mit Chart, 0.69: neu aufgebaut)
// Marken (Einstieg, Knock-out, Stop-Loss, Take-Profit) als Linien, Hebel per Schieberegler, Risiko mit/ohne Stop-Loss.
// 0.57: Vorgaben je Broker. Kraken Futures EU-Privatkunde: Anfangsmarge 10 % (max. 10x), wirksame Schwelle ca. 2,5 %,
//   Taker 0,05 %. Hyperliquid: Wartungsmarge 2,5 %, Taker 0,045 %.
// 0.69 (Testlogbuch 0.68, Vorgabe 21.11.2026):
//  - Zertifikat/Mini-Future als echtes Produkt: Wert je Zertifikat = (Kurs - Basispreis) x Bezugsverhaeltnis (Short umgekehrt),
//    Hebel = Einstieg / Abstand zum BASISPREIS. Mini-Future: Schwelle (Knock-out) liegt vor dem Basispreis, danach Restwert.
//  - Einsatz = was die Zertifikate kosten -> Stueckzahl (ganze Stueck). Kosten: Ordergebuehr in Euro je Order,
//    Spread (Brief - Geld), Finanzierung % p. a. ueber die Haltedauer (verschiebt Basispreis und Schwelle).
//  - "Stop" heisst Stop-Loss (= Position schliessen, Rest mitnehmen). Max.-Verlust in Euro -> Stop-Loss-Kurs (numerisch).
//  - Ergebnisse immer in Euro und Prozent. Ohne Einsatz rechnet der Rechner auf 100 Euro (nur Prozent sichtbar).
// 0.73 (Wunsch 22.11.): Knock-out-Zertifikat zuerst (meistgenutzt), Produkte ohne feste Laufzeit vor denen mit Laufzeit,
// dazu Faktor-Zertifikat, Optionsschein, Option und Future. Alte Notizen ohne "broker" bleiben Kraken-Perp (wie bisher).
// 0.111 (Wunsch 13.12., Fallbeispiel SOL): Hyperliquid je Coin. Wartungsmarge = halbe Anfangsmarge beim hoechsten Hebel = 1 / (2 x max).
// Hoechster Hebel (kleinste Stufe) aus der oeffentlichen Hyperliquid-API (POST api.hyperliquid.xyz/info, type "meta"), Stand 13.12.2026.
const HL_MAX_HEBEL = { BTC: 40, ETH: 25, SOL: 20, XRP: 20, HYPE: 10, DOGE: 10, SUI: 10, AVAX: 10, LINK: 10, ADA: 10, BNB: 10, LTC: 10 };
// 0.121 (Wunsch 16.12.): Bitunix je Coin – hoechster Hebel und Wartungsmarge % der kleinsten Stufe aus der oeffentlichen Bitunix-API
// (GET fapi.bitunix.com/api/v1/futures/position/get_position_tiers), Stand 16.12.2026. Groessere Positionen: weniger Hebel, mehr Marge.
const BITUNIX_HEBEL = { BTC: [200, 0.3], ETH: [200, 0.3], SOL: [100, 0.5], XRP: [100, 0.5], HYPE: [75, 0.65], DOGE: [75, 0.5], SUI: [75, 0.65], AVAX: [75, 0.6], LINK: [75, 0.6], ADA: [75, 0.5], BNB: [75, 0.6], LTC: [75, 0.6] };
function bitunixCoin(r) { const s = perpCoin(r), b = BITUNIX_HEBEL[s]; return b ? { coin: s, max: b[0], wartung: b[1], boerse: "Bitunix" } : null; }
/** Wie weit der Schieberegler geht: Einstellung, bei Bitunix bis zum hoechsten Hebel des Coins. */
const hebelReglerMax = (r) => Math.max(EIN().maxHebel || 10, hebelBroker(r).key === "bitunix" ? bitunixCoin(r)?.max || 200 : 0);
function perpCoin(r) {
  const b = typeof hebelBasis === "function" ? hebelBasis(r || {}) || (r?.basis === "frei" ? r.basisFrei : null) : null;   // 0.127: auch ohne Kursverlauf
  let s = String(b?.ticker || b?.symbol || r?.coin || "").toUpperCase().split(/[-\/ ]/)[0].replace(/(USDT|USDC|USD|EUR|CAD)$/, "");
  if (s === "XBT") s = "BTC";
  const ohne = s.replace(/\d{3,}$/, "");            // 0.127: Yahoo nennt manche Coins mit Nummer (HYPE32196, SUI20947) – sonst fehlt die Marge je Coin
  return HL_MAX_HEBEL[ohne] || BITUNIX_HEBEL[ohne] ? ohne : s;
}
function hlCoin(r) { const s = perpCoin(r); return HL_MAX_HEBEL[s] ? { coin: s, max: HL_MAX_HEBEL[s], boerse: "Hyperliquid" } : null; }
const HEBEL_BROKER = [
  { key: "zertifikat", name: "Knock-out-Zertifikat / Turbo (Trade Republic, Scalable, Smartbroker …)", wartung: 0, gebuehr: 0, produkt: true },
  { key: "minifuture", name: "Mini-Future (open end)", wartung: 0, gebuehr: 0, produkt: true },
  { key: "faktor", name: "Faktor-Zertifikat (open end, fester Tageshebel)", wartung: 0, gebuehr: 0 },
  { key: "kraken", name: "Perp – Kraken Futures (open end, EU höchstens 10×)", wartung: 2.5, gebuehr: 0.05, max: 10 },
  { key: "hyperliquid", name: "Perp – Hyperliquid (open end)", wartung: 2.5, gebuehr: 0.045 },
  // 0.77: weitere Boersen. Werte = Vorgaben fuer die kleinste Stufe (Stand 23.11.2026), im Rechner aenderbar – beim Broker pruefen.
  { key: "binance", name: "Perp – Binance Futures (USDⓈ-M, open end)", wartung: 0.4, gebuehr: 0.05, anpassbar: true },
  { key: "bitunix", name: "Perp – Bitunix Futures (open end)", wartung: 0.5, gebuehr: 0.06, anpassbar: true },
  // 0.85 (Loop 3.2): Spot direkt beim Broker (Aktie, ETF, Krypto) - Gebuehr als Vorgabe 0 %, im Rechner aenderbar
  { key: "spot_broker", name: "Spot – direkt beim Broker (Aktie, ETF, Krypto · Trade Republic, Scalable …)", wartung: 0, gebuehr: 0, spot: true },
  { key: "kraken_spot", name: "Spot – Kraken (ohne Hebel, z. B. BTC/EUR, BTC/CAD)", wartung: 0, gebuehr: 0.4, spot: true },
  { key: "bitvavo", name: "Spot – Bitvavo (ohne Hebel)", wartung: 0, gebuehr: 0.25, spot: true },
  { key: "binance_spot", name: "Spot – Binance (ohne Hebel)", wartung: 0, gebuehr: 0.1, spot: true },
  { key: "bitunix_spot", name: "Spot – Bitunix (ohne Hebel)", wartung: 0, gebuehr: 0.1, spot: true },
  { key: "discount", name: "Discount-Zertifikat (mit Laufzeit, Abschlag + Cap)", option: true, discount: true },
  { key: "optionsschein", name: "Optionsschein (mit Laufzeit)", option: true },
  { key: "option", name: "Option (Börse, mit Laufzeit, Kontrakt)", option: true },
  { key: "future", name: "Future (mit Laufzeit, z. B. Eurex/CME)", wartung: null, gebuehr: null, eigeneWerte: true },
  { key: "eigen", name: "Eigene Werte", wartung: null, gebuehr: null, eigeneWerte: true },
];
const hebelBroker = (r) => HEBEL_BROKER.find((b) => b.key === (r && r.broker)) || HEBEL_BROKER.find((b) => b.key === "kraken");
const HEBEL_WARTUNG = 2.5, HEBEL_GEBUEHR = 0.05;
const HEBEL_WAEHRUNGEN = ["EUR", "USD", "CAD", "CHF", "GBP", "USDT", "USDC"];
let HW = "EUR";
const hwStandard = () => HEBEL_WAEHRUNGEN.includes(EIN().rechnerWaehrung) ? EIN().rechnerWaehrung : "EUR";
const hwSetzen = (r) => { HW = HEBEL_WAEHRUNGEN.includes(r && r.waehrung) ? r.waehrung : hwStandard(); return HW; };
const hwSym = () => ({ EUR: "€", USD: "$", CAD: "CA$", CHF: "CHF", GBP: "£" })[HW] || HW;
const hFmt = (v, st = 2) => HW === "EUR" ? (st ? fEur : fEur0).format(v) : fmt({ minimumFractionDigits: st, maximumFractionDigits: st }).format(v) + "\u00a0" + hwSym();
const hFmt0 = (v) => hFmt(v, 0);
const hGeld = (v, ganz) => HW === "EUR" ? eurFix(v, ganz) : ui.verdeckt ? "•••••\u00a0" + hwSym() : v == null || isNaN(v) ? "–" : hFmt(v, ganz ? 0 : 2);
const hGeldVz = (v) => HW === "EUR" ? eurVzFix(v) : ui.verdeckt ? "•••••\u00a0" + hwSym() : v == null ? "–" : (v > 0 ? "+" : "") + hFmt(v);
const hStk = (v, t = "") => ui.verdeckt ? "•••" : fZahl.format(rund(v, 4)) + t;   // 0.77: Stueckzahl bei „Betraege aus“ verbergen   // Vorgaben in % fuer "Eigene Werte" mit leeren Feldern

// ------------------------------------------------------------ 0.73: Optionsschein / Option (Kauf von Call oder Put)
// Gerechnet wird der Wert AM VERFALL (innerer Wert). Vor dem Verfall kommt Zeitwert dazu (Volatilitaet, Restlaufzeit) -
// den kennt nur der Emittent bzw. die Boerse; das steht ehrlich im Hinweis. Verkauf von Optionen (Stillhalter) rechnen wir nicht.
//   Optionsschein: Preis je Schein, Wert am Verfall = innerer Wert x Bezugsverhaeltnis.
//   Option:        Praemie je Aktie, Kontrakt = Kontraktgroesse (meist 100) Aktien.
function optionRechnen(r) {
  const br = hebelBroker(r), E = zahl(r.einstieg), B = zahl(r.basispreis), P = zahl(r.preis), Z = zahl(r.ziel);
  if (!(E > 0) || !(B > 0) || !(P > 0)) return null;
  const disc = !!br.discount, call = disc || r.richtung !== "short", vz = call ? 1 : -1, istOption = br.key === "option";
  const mul = istOption ? (zahl(r.kontrakt) > 0 ? zahl(r.kontrakt) : 100) : (zahl(r.bv) > 0 ? zahl(r.bv) : 1);
  const U = istOption ? P * mul : P;                                     // Preis je Stueck (Schein bzw. Kontrakt)
  const einsatz = zahl(r.einsatz) > 0 ? zahl(r.einsatz) : null, geb = Math.max(0, zahl(r.ordergebuehr) || 0);
  let n = einsatz ? Math.floor(einsatz / U + 1e-9) : 100 / U, stueckZuWenig = false;
  if (einsatz && n < 1) { n = einsatz / U; stueckZuWenig = true; }
  const investiert = n * U, gebW = einsatz ? geb : 0;
  const innerer = (x) => Math.max(0, vz * (x - B));
  // Discount: am Verfall Basiswert bis hoechstens Cap (B), mal Bezugsverhaeltnis
  const wertJe = (x) => disc ? Math.max(0, Math.min(x, B)) : innerer(x);
  const ergebnis = (x) => { const w = n * wertJe(x) * mul; return w - investiert - gebW - (w > 0 ? gebW : 0); };
  const inPct = (e) => e / (investiert + gebW) * 100;
  const be = disc ? (U + 2 * gebW / Math.max(n, 1e-9)) / mul                // Discount: Break-even = Preis / Bezugsverhaeltnis
    : B + vz * (U + 2 * gebW / Math.max(n, 1e-9)) / mul;                   // Break-even am Verfall (mit Gebuehren)
  const verfall = String(r.verfall || "").slice(0, 10), tage = /^\d{4}-\d{2}-\d{2}$/.test(verfall) ? Math.round((new Date(verfall) - new Date(heute())) / 864e5) : null;
  const gEur = Z > 0 ? ergebnis(Z) : null, maxVerlust = investiert + gebW;
  return {
    option: true, discount: disc, rabatt: disc ? (1 - U / (E * mul)) * 100 : null, maxErtragEur: disc && einsatz ? ergebnis(B) : null,
    maxErtrag: disc ? inPct(ergebnis(B)) : null, puffer: disc ? (be / E - 1) * 100 : null,
    broker: br.key, istOption, call, long: call, E, B, P, U, mul, Z, n, stueckZuWenig, investiert, einsatz, geb: gebW, be, tage, verfall,
    H: E * mul / U, innen: innerer(E) * mul, imGeld: innerer(E) > 0, beAbstand: (be / E - 1) * 100, bpAbstand: (B / E - 1) * 100,
    zielAbstand: Z > 0 ? (Z / E - 1) * 100 : null, gewinnEur: einsatz && gEur != null ? gEur : null, gewinn: gEur != null ? inPct(gEur) : null,
    maxVerlust: einsatz ? maxVerlust : null, crv: gEur > 0 ? gEur / maxVerlust : null, ohneStop: true, S: null, ko: B,
    ergebnisBei: ergebnis, inPct, r,
  };
}

// 0.89 (F7): Regler steht auf 1, gerechnet wird mind. 1,01 - Anzeige zeigt, womit gerechnet wird.
function hebelAnzeige(v) { const h = zahl(v); return (h < 1.01 ? "1.01" : String(v)).replace(".", ","); }
function hebelRechnen(r) {
  r = r || {};
  hwSetzen(r);
  if (hebelBroker(r).option) return optionRechnen(r);
  const E = zahl(r.einstieg), Sein = zahl(r.stop), Z = zahl(r.ziel), einsatz = zahl(r.einsatz) > 0 ? zahl(r.einsatz) : null, maxV = zahl(r.maxverlust) > 0 ? zahl(r.maxverlust) : null;
  const br = hebelBroker(r), prod = !!br.produkt, eigen = !!br.eigeneWerte, spot = !!br.spot, anp = !!(br.anpassbar || br.spot);
  const long = spot || r.richtung !== "short", vz = long ? 1 : -1;     // Spot: nur kaufen
  if (!(E > 0)) return null;
  const vor = (x) => (long ? x < E : x > E);                 // Basispreis/Schwelle muessen auf der Verlustseite liegen
  // 0.84 (Verbesserungs-Loop 1.2): Hebel 1 heisst Knock-out bei 0 - KO-Linie und KO-Produkte verschwanden. Mindesthebel 1,01.
  const hebelEingabe = zahl(r.hebel) > 0 && zahl(r.hebel) < 1.01 ? 1.01 : zahl(r.hebel);
  let H = spot ? 1 : hebelEingabe, ko, B = null, koAusProdukt = false, m = 0, f = 0, d, hlInfo = null;
  if (prod) {
    const koFix = zahl(r.koFix), bpIn = zahl(r.basispreis);
    if ((koFix > 0 && !vor(koFix)) || (bpIn > 0 && !vor(bpIn))) return null;
    let K = koFix > 0 ? koFix : null;
    B = bpIn > 0 ? bpIn : null;
    koAusProdukt = !!(K || B);
    if (!B && K) {
      if (br.key === "minifuture" && H >= 1) { const bh = E * (1 - vz / H); B = long ? Math.min(bh, K) : Math.max(bh, K); }
      else B = K;                                              // Turbo: Knock-out = Basispreis
    }
    if (!B) { if (!(H >= 1)) return null; B = E * (1 - vz / H); }
    if (!K || (long ? K < B : K > B)) K = B;                   // Schwelle nie hinter dem Basispreis
    if (br.key === "zertifikat") K = B;
    H = E / Math.abs(E - B);
    ko = K; d = Math.abs(1 - ko / E);
  } else {
    if (!(H >= 1)) return null;
    // Liquidation, wenn Einsatz - Verlust - Gebuehr Eroeffnen - Gebuehr Schliessen = Wartungsmarge (bezogen auf das Volumen):
    //   long: d = (1/H - 2f - m) / (1 - f - m)   short: d = (1/H - 2f - m) / (1 + f + m)
    const leer = (w) => w == null || String(w).trim() === "";
    const wert = (feld, vorgabe, eigenVorgabe) => eigen ? (leer(r[feld]) ? eigenVorgabe : zahl(r[feld]) || 0) : anp && !leer(r[feld]) ? zahl(r[feld]) || 0 : vorgabe;
    m = spot ? 0 : Math.min(50, Math.max(0, wert("wartung", br.wartung, HEBEL_WARTUNG))) / 100;
    f = Math.min(5, Math.max(0, wert("gebuehr", br.gebuehr, HEBEL_GEBUEHR))) / 100;
    if (br.key === "hyperliquid") { hlInfo = hlCoin(r); if (hlInfo) m = 0.5 / hlInfo.max; }   // 0.111: je Coin
    if (br.key === "bitunix") { hlInfo = bitunixCoin(r); if (hlInfo && leer(r.wartung)) m = hlInfo.wartung / 100; }   // 0.121: je Coin, eigene Eingabe geht vor
    if (spot) { d = 1; ko = 0; }                                  // Spot: kein Knock-out, schlimmstenfalls faellt der Kurs auf 0
    else {
      d = Math.max(0, (1 / H - 2 * f - m) / (long ? 1 - f - m : 1 + f + m));
      ko = long ? E * (1 - d) : E * (1 + d);
    }
  }
  // --- Produkt-Kosten (nur Zertifikat/Mini-Future)
  let bv = prod ? zahl(r.bv) : null, preis = prod ? zahl(r.preis) : null, spread = prod ? Math.max(0, zahl(r.spread) || 0) : 0;
  const geb = prod ? Math.max(0, zahl(r.ordergebuehr) || 0) : 0, fin = prod ? zahl(r.finanzierung) || 0 : 0, tage = prod ? Math.max(0, zahl(r.tage) || 0) : 0;
  let aufgeld = 0, bvAbgeleitet = false;
  const abst0 = prod ? Math.abs(E - B) : 0;
  if (prod) {
    if (!(bv > 0) && preis > 0) { bv = (preis - spread / 2) / abst0; bvAbgeleitet = true; }
    else if (bv > 0 && preis > 0) aufgeld = preis - spread / 2 - abst0 * bv;
  }
  const bvBekannt = prod && bv > 0;
  const spreadIgnoriert = prod && !bvBekannt && spread > 0;
  if (prod && !bvBekannt) { bv = 1; spread = 0; }
  const fakt = prod ? fin / 100 * tage / 365 : 0;
  const Bt = prod ? B * (1 + vz * fakt) : null, Kt = prod ? ko * (1 + vz * fakt) : ko;
  const hinterKo = (x) => (long ? x <= Kt : x >= Kt);
  // Kauf: Brief je Zertifikat; Stueck = ganze Zertifikate fuer den Einsatz
  const kauf = prod ? abst0 * bv + aufgeld + spread / 2 : null;
  let n = null, investiert, stueckZuWenig = false, gebIgnoriert = false;
  if (prod) {
    if (bvBekannt && einsatz) { n = Math.floor(einsatz / kauf + 1e-9); if (n < 1) { n = einsatz / kauf; stueckZuWenig = true; } }
    else n = (einsatz || 100) / kauf;
    investiert = n * kauf;
    if (!einsatz && geb > 0) gebIgnoriert = true;
  } else investiert = einsatz || 100;
  const gebW = gebIgnoriert ? 0 : geb;
  // Perp: Produkt in % vom Einsatz bei Basiswert x, nach Gebuehren; am/hinter dem KO ist alles weg
  const wirkung = (x) => hinterKo(x) ? -100 : Math.max(-100, H * (vz * (x / E - 1) - f - f * x / E) * 100);
  // Ergebnis in Euro (auf den Einsatz bzw. 100 Euro) beim Ausstieg zum Basiswert x
  const ergebnis = (x) => {
    if (!prod) return investiert * wirkung(x) / 100;
    if (hinterKo(x)) return n * Math.max(0, vz * (Kt - Bt) * bv) - investiert - gebW;   // Knock-out: Restwert, kein Verkauf
    return n * Math.max(0, vz * (x - Bt) * bv + aufgeld - spread / 2) - investiert - 2 * gebW;
  };
  const inPct = (e) => e / investiert * 100;
  const eurSichtbar = !!einsatz;
  // --- Stop-Loss aus dem Max.-Verlust (Bisektion zwischen Einstieg und Knock-out; Ergebnis faellt monoton)
  let stopAusMax = null, maxZuKlein = false, maxUeberKo = false;
  const stopFuer = (mv) => {
    if (!(mv > 0) || !einsatz) return { s: null };
    const eps = Math.abs(E - Kt) * 1e-9;
    if (ergebnis(E) <= -mv) return { s: null, zuKlein: true };
    if (ergebnis(Kt + vz * eps) >= -mv) return { s: null, ueberKo: true };
    let a = E, b = Kt + vz * eps;
    for (let i = 0; i < 200; i++) { const mid = (a + b) / 2; if (ergebnis(mid) > -mv) a = mid; else b = mid; }
    return { s: (a + b) / 2 };
  };
  if (maxV && einsatz) { const s = stopFuer(maxV); stopAusMax = s.s; maxZuKlein = !!s.zuKlein; maxUeberKo = !!s.ueberKo; }
  const ohneStop = !!r.ohneStop;
  const stopAuto = !ohneStop && !(Sein > 0) && stopAusMax != null;
  const S = ohneStop ? null : Sein > 0 ? Sein : stopAuto ? stopAusMax : null;
  const vEur = S > 0 ? ergebnis(S) : null, gEur = Z > 0 ? ergebnis(Z) : null;
  const v = vEur != null ? inPct(vEur) : null, g = gEur != null ? inPct(gEur) : null;
  const koEur = ergebnis(Kt);
  const risikoEur0 = S > 0 ? -vEur : -koEur;                     // ohne Stop-Loss: Verlust bis zum Knock-out
  const risikoPct = Math.max(0, inPct(risikoEur0));
  // Passt der eingetragene Stop-Loss zum Max.-Verlust?
  let passt = null;
  if (Sein > 0 && !ohneStop && maxV && einsatz && vEur != null) passt = -vEur > maxV * 1.005 ? "zuweit" : -vEur < maxV * 0.8 ? "enger" : "ok";
  // Vergleich mehrerer Risikobetraege (z. B. 50 / 75 / 100 Euro)
  const vergleich = maxV && einsatz ? [1, 1.5, 2].map((k) => {
    const mv = rund(maxV * k, 2), s = stopFuer(mv).s;
    const gw = s != null && gEur != null ? gEur : null;
    return { max: mv, stop: s, abstand: s != null ? (s / E - 1) * 100 : null, crv: s != null && gw > 0 ? gw / mv : null };
  }) : [];
  const stueckFuerMax = (st) => (bvBekannt && kauf > 0 && st > 0 ? Math.floor(st / kauf + 1e-9) : null);
  const einsatzFuerMax = maxV && risikoPct > 0 ? maxV / (risikoPct / 100) : null;
  const ret = {
    spot, anpassbar: anp, waehrung: HW, koAusProdukt, hebelZuHoch: (hlInfo?.max || br.max) && H > (hlInfo?.max || br.max) ? (hlInfo?.max || br.max) : null, hl: hlInfo, E, H, hebelEingabe, S, Z, long, ko, koSpaeter: Kt, B, Bt, broker: br.key, produkt: prod,
    wartung: m * 100, gebuehr: f * 100, koOhne: (long ? -100 : 100) / H, koSofort: !prod && d <= 0,
    koAbstand: (ko / E - 1) * 100, bpAbstand: prod ? (B / E - 1) * 100 : null, stopAbstand: S > 0 ? (S / E - 1) * 100 : null, zielAbstand: Z > 0 ? (Z / E - 1) * 100 : null,
    verlust: v, gewinn: g, crv: gEur > 0 && risikoEur0 > 0 ? gEur / risikoEur0 : null,
    ohneStop: ohneStop || !(S > 0), stopAuto, stopAusMax, maxV, maxZuKlein, maxUeberKo, passt, vergleich,
    risikoPct, risikoEur: eurSichtbar ? risikoEur0 : null, koEur: eurSichtbar ? koEur : null, koPct: inPct(koEur),
    verlustEur: eurSichtbar && vEur != null ? vEur : null, gewinnEur: eurSichtbar && gEur != null ? gEur : null,
    einsatz, einsatzFuerMax, stueckFuerMax: einsatzFuerMax ? stueckFuerMax(einsatzFuerMax) : null,
    stueck: bvBekannt && einsatz ? n : null, stueckZuWenig, kauf: bvBekannt ? kauf : null, investiert: eurSichtbar ? investiert : null,
    bv: bvBekannt ? bv : null, bvAbgeleitet, aufgeld, spread, spreadIgnoriert, geb, gebIgnoriert, fin, tage,
    kostenEur: prod && eurSichtbar ? (bvBekannt ? n * spread : 0) + 2 * geb : null,
    stopHinterKo: S > 0 && hinterKo(S),
    zielFalsch: Z > 0 && vz * (Z - E) <= 0,                      // 0.127: Long unter bzw. Short ueber dem Einstieg
  };
  ret.ergebnisBei = ergebnis; ret.inPct = inPct; ret.r = r;
  return ret;
}

/** Kursverlauf des gewaehlten Basiswerts (Depot oder Watchlist), in seiner Waehrung. */
function hebelBasisListe() {
  const l = [];
  for (const [did, d] of Object.entries(S.depots))
    for (const [iid, i] of Object.entries(d.instrumente)) if ((i.verlauf?.punkte || []).length > 5 && !l.some((x) => x.name === i.name)) l.push({ key: "d:" + did + ":" + iid, name: i.name || iid, punkte: i.verlauf.punkte, ticker: i.ticker || "" });
  for (const w of S.watchlist || []) if ((w.verlauf?.punkte || []).length > 5) l.push({ key: "w:" + w.id, name: w.name, punkte: w.verlauf.punkte, ticker: w.ticker || "" });
  return l;
}
const hebelBasis = (r) => hebelBasisListe().find((b) => b.key === r.basis) || (r.basis === "frei" && r.basisFrei?.punkte?.length > 1 ? r.basisFrei : null);

// ------------------------------------------------------------ 0.70: Zeitraum im Hebel-Chart (Wunsch: laengerer Zeitstrahl fuer Support-Zonen)
// Bis 1 Jahr Tageskurse, 5 Jahre Wochenkurse. Abruf nur auf Knopfdruck, danach im Speicher (bis die App neu startet).
// Ohne Verbindung/Ticker: die gespeicherten Wochenkurse (1 Jahr) - der Text unter dem Chart sagt ehrlich, was zu sehen ist.
const HEBEL_ZEITRAEUME = { "1w": ["1W", 2], "1m": ["1M", 5], "3m": ["3M", 14], "6m": ["6M", 26], "1j": ["1J", 53], "5j": ["5J", 9999] };
const hebelZeitraum = (r) => HEBEL_ZEITRAEUME[r?.zeitraum] ? r.zeitraum : "6m";
const hebelTag = (d) => typeof d === "number" ? new Date(d * 1000).toISOString().slice(0, 10) : String(d || "").slice(0, 10);
const hebelTagKurz = (d) => { const t = hebelTag(d); return t.length === 10 ? `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(2, 4)}` : ""; };
// 0.111 (Kritik 13.12.): Darstellung frei waehlbar - Kerzen oder Linie, gilt fuer alle Kurs-Charts und wird gemerkt.
const chartModell = () => S.einstellungen?.chartModell === "linie" ? "linie" : "kerzen";
function chartModellSetzen(m) { (S.einstellungen ||= {}).chartModell = m === "linie" ? "linie" : "kerzen"; sichern(); }
const chartModellKnoepfe = () => `<div class="reiter zeitraum chart-modell" style="margin:0 0 4px">${[["kerzen", "🕯️ Kerzen"], ["linie", "📈 Linie"]].map(([k, t]) =>
  `<button type="button" data-chart-modell="${k}" class="${chartModell() === k ? "aktiv" : ""}">${t}</button>`).join("")}</div>`;
/** 0.111: so lange gelten geladene Kurse als aktuell - danach laedt die App beim Anzeigen still nach (vorher: bis zum Neustart). */
const chartFrischMs = (z, intra) => intra ? 120e3 : z === "1w" ? 300e3 : z === "5j" ? 6 * 3600e3 : 900e3;
const chartUhr = (ms) => new Date(ms).toLocaleTimeString(LOC_DATUM(), { hour: "2-digit", minute: "2-digit" });
/** 0.111: Kerzen [Zeit, Schluss, Eroeffnung, Hoch, Tief, Volumen] buendeln: "woche" (ab Montag), "monat" oder je g Kerzen (Zahl).
 *  Eroeffnung der ersten, Schluss der letzten, Hoch/Tief/Volumen ueber alle - so bleiben auch 1J und 5J Kerzen statt Strichen. */
function kerzenZusammen(P, art) {
  const schl = (d, i) => { if (typeof art === "number") return Math.floor(i / art); const t = String(d).slice(0, 10);
    if (art === "monat") return t.slice(0, 7) + "-01";
    const x = new Date(t + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10); };
  const aus = []; let lk = null;
  P.forEach((p, i) => { const k = schl(p[0], i), l = aus.at(-1);
    if (l && lk === k) { l[1] = p[1]; if (p[3] > l[3]) l[3] = p[3]; if (p[4] < l[4]) l[4] = p[4]; if (p[5] != null) l[5] = (l[5] || 0) + p[5]; }
    else { aus.push([typeof art === "number" ? p[0] : k, p[1], p[2], p[3], p[4], p[5] ?? null]); lk = k; } });
  return aus;
}
function hebelKurse(r, basis) {
  const z = hebelZeitraum(r), tk = basis?.ticker || basis?.symbol || "";
  // 0.121: 15m/1h/4h - dieselben geladenen Kerzen wie „Mein Trade“, gezeigt werden die letzten 120
  const kk = tk && tradeIntraday(r?.kerze) ? ui.tradeVerlauf?.[tradeSchluessel(tk, TRADE_KERZEN[r.kerze][4], r.kerze)] : null;
  if (Array.isArray(kk) && kk.length > 1) return { punkte: kk.slice(-120), z: "k" + r.kerze, art: { "15m": "15-Min.-Kerzen", "1h": "Stundenkerzen", "4h": "4-Std.-Kerzen" }[r.kerze] };
  const geladen = tk && ui.hebelVerlauf?.[tk + "|" + z];
  if (geladen?.length > 1) return { punkte: geladen, z, art: z === "5j" ? "Wochenkurse" : "Tageskurse" };
  return { punkte: basis ? basis.punkte.slice(-HEBEL_ZEITRAEUME[z][1]) : [], z, art: "Wochenkurse, gespeichert" };
}
function zeitraumHolen(ticker, z) {
  if (!APP || !APP.chartZeitraum) return Promise.resolve(null);
  return new Promise((ok) => {
    const id = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
    kursWarten[id] = ok;
    APP.chartZeitraum(ticker, z, id);
    setTimeout(() => window.kursAntwort(id, ""), 20000);
  });
}
/** 0.111: neu laden, wenn noch nichts geladen ist oder der Stand aelter als chartFrischMs ist (Fehlschlag: erst nach 60 s wieder). */
function hebelNeuLaden(key) {
  if (ui.hebelLaedt?.[key]) return false;
  const f = ui.hebelFehl?.[key]; if (f && Date.now() - f < 60e3) return false;
  if (!ui.hebelVerlauf?.[key]) return true;
  const st = ui.hebelStand?.[key];
  return st > 0 && Date.now() - st > chartFrischMs(key.split("|").pop(), false);
}
async function hebelZeitraumLaden(r, still = false, auffrischen = false) {
  const basis = hebelBasis(r), tk = basis?.ticker || basis?.symbol || "", z = hebelZeitraum(r), key = tk + "|" + z;
  ui.hebelVerlauf ||= {};
  if (!tk || (ui.hebelVerlauf[key] && !auffrischen) || ui.hebelLaedt?.[key]) return;
  (ui.hebelLaedt ||= {})[key] = true;
  try { await hebelZeitraumLadenKern(tk, z, key, auffrischen); }
  catch (e) { (ui.hebelFehl ||= {})[key] = Date.now(); }
  finally { delete ui.hebelLaedt[key]; }
  if (!still) zeichnen();
}
async function hebelZeitraumLadenKern(tk, z, key, leise) {
  if (!leise) meldung("Lade Kurse …");
  const v = (await zeitraumHolen(tk, z))?.chart?.result?.[0];
  const q0 = v?.indicators?.quote?.[0] || {}, ts = v?.timestamp || [], c = q0.close || [];
  // 0.77: [Datum, Schluss, Eroeffnung, Hoch, Tief, Volumen] - fuer Kerzen und Volumen (1W mit Uhrzeit)
  const p = ts.map((x, n) => [new Date(x * 1000).toISOString().slice(0, z === "1w" ? 16 : 10), c[n], q0.open?.[n] ?? null, q0.high?.[n] ?? null, q0.low?.[n] ?? null, q0.volume?.[n] ?? null]).filter((q) => q[1] != null);
  // 0.94: Yahoo liefert manchmal leere Tageskerzen (BTC 04.12.26: Tag leer, Tief 41.800 nur in den Stundenkerzen) - fehlende
  // der letzten Tage aus den Stundenkerzen zusammensetzen: Eroeffnung der ersten, Schluss der letzten Stunde, Hoch/Tief/Volumen ueber alle.
  if (z !== "1w" && z !== "5j" && c.slice(-5).some((x) => x == null)) {
    const h = (await zeitraumHolen(tk, "1w"))?.chart?.result?.[0], hq = h?.indicators?.quote?.[0] || {}, tage = {};
    (h?.timestamp || []).forEach((x, n) => {
      if (hq.close?.[n] == null) return;
      const t = new Date(x * 1000).toISOString().slice(0, 10), k = tage[t], hi = hq.high?.[n] ?? null, lo = hq.low?.[n] ?? null;
      if (!k) { tage[t] = [t, hq.close[n], hq.open?.[n] ?? null, hi, lo, hq.volume?.[n] ?? null]; return; }
      k[1] = hq.close[n];
      if (hi != null && (k[3] == null || hi > k[3])) k[3] = hi;
      if (lo != null && (k[4] == null || lo < k[4])) k[4] = lo;
      if (hq.volume?.[n] != null) k[5] = (k[5] || 0) + hq.volume[n];
    });
    const da = new Set(p.map((q) => q[0]));
    for (const k of Object.values(tage)) if (!da.has(k[0])) p.push(k);
    p.sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0);
  }
  if (p.length > 1) { ui.hebelVerlauf[key] = p; (ui.hebelStand ||= {})[key] = Date.now(); delete ui.hebelFehl?.[key]; }
  else { (ui.hebelFehl ||= {})[key] = Date.now(); if (!leise) meldung("Keine Kurse für diesen Zeitraum – es bleiben die gespeicherten Wochenkurse."); }
}
function hebelZeitraumKnoepfe(r, ziel = "rechner") {
  const b = hebelBasis(r);
  if (!b) return "";
  const z = hebelZeitraum(r), tk = b.ticker || b.symbol || "", key = tk + "|" + z, kannLaden = !!(APP && APP.chartZeitraum && tk);
  // 0.121: Kerzen-Leiste 15m/1h/4h/1D auch hier (nicht bei der Positionsgröße: dort nur Linie). Notiz: lädt erst nach einem Tipp.
  const mitK = ziel !== "posgr" && kannLaden, k = mitK && tradeIntraday(r.kerze) ? r.kerze : "1d", intra = tradeIntraday(k), still = ziel === "notiz" && !Object.keys(ui.notizChart || {}).length;
  const kz = intra ? TRADE_KERZEN[k][4] : "", kKey = intra ? tradeSchluessel(tk, kz, k) : "", kG = intra ? ui.tradeVerlauf?.[kKey] : null, st = intra ? ui.tradeStand?.[kKey] : ui.hebelStand?.[key];
  if (intra) { if (tradeNeuLaden(kG, kKey, kz, k) && !ui.tradeLaedt?.[kKey]) setTimeout(() => tradeLaden(tk, kz, k), 0); }
  else if (kannLaden && !still && hebelNeuLaden(key)) setTimeout(() => hebelZeitraumLaden(r, false, true), 0);
  const stand = st ? `<span class="klein chart-stand" style="align-self:center">Stand ${chartUhr(st)}</span>` : "";
  return `<div style="margin:6px 0 2px">${chartModellKnoepfe()}${ziel !== "posgr" ? chartZonenKnopf() : ""}</div>${mitK ? `<div class="reiter zeitraum hebel-kerzen" style="margin:0 0 4px">⏱️ ${Object.entries(TRADE_KERZEN).map(([q, [t]]) =>
    `<button type="button" data-hebel-kerze="${q}" data-zeitraum-ziel="${ziel}" class="${k === q ? "aktiv" : ""}">${t}</button>`).join("")}</div>` : ""}${intra
    ? `<p class="klein" style="margin:0 0 2px"><span>${tradeFehlschlag(kG) ? "Kerzen konnten nicht geladen werden – neuer Versuch in 30 Sekunden." : kG === "leer" ? "Für diesen Wert liefert die Kursquelle keine solchen Kerzen." : kG ? "Die letzten Kerzen (höchstens 120)" : "Kerzen werden geladen …"}</span> ${stand}</p>`
    : `<div class="reiter zeitraum" style="margin:0 0 2px">${Object.entries(HEBEL_ZEITRAEUME).map(([q, [t]]) =>
    `<button type="button" data-hebel-zeitraum="${q}" data-zeitraum-ziel="${ziel}" class="${z === q ? "aktiv" : ""}">${t}</button>`).join("")}${stand}</div>`}`;
}
/** Text unter dem Chart: Name, Datum von–bis, Art der Kurse, Hoch/Tief (gleicher Wortlaut wie im Hebel-Chart, Englisch per Muster). */
function zeitraumText(basis, zk) {
  const k = zk.punkte.map((p) => p[1]);
  if (!basis || k.length < 2) return "";
  const hs = zk.punkte.map((p) => p[3] > 0 ? p[3] : p[1]), ts = zk.punkte.map((p) => p[4] > 0 ? p[4] : p[1]);
  const hi = Math.max(...hs), lo = Math.min(...ts), wann = (l, v) => hebelTagKurz(zk.punkte[l.indexOf(v)][0]);
  return `<p class="klein" style="margin:2px 0 0">Linie: ${esc(basis.name)}, ${hebelTagKurz(zk.punkte[0][0])} – ${hebelTagKurz(zk.punkte.at(-1)[0])} (${zk.art}, ${k.length} Kurse) · Hoch ${hebelKurzV(hi)} am ${wann(hs, hi)} · Tief ${hebelKurzV(lo)} am ${wann(ts, lo)}.</p>`;
}

/** Aktueller Kurs: aus der Suche (r.kursJetzt), sonst letzter Punkt des gewaehlten Verlaufs. */
function hebelJetzt(r, basis) {
  if (zahl(r.kursJetzt) > 0) return zahl(r.kursJetzt);
  const b = basis || hebelBasisListe().find((x) => x.key === r.basis) || (r.basis === "frei" ? r.basisFrei : null);
  const p = b?.punkte?.at(-1)?.[1];
  return p > 0 ? p : null;
}
const hebelKurz = (v) => fZahl.format(rund(v, v >= 1000 ? 0 : v >= 100 ? 1 : v >= 1 ? 2 : 4));
// 0.77: bei „Beträge aus“ Stufe „+ Kurse“ auch die Kurse im Hebel-Chart verbergen (Prozente bleiben)
const hebelKurzV = (v) => typeof verstecktAuch === "function" && verstecktAuch("kurse") ? "•••" : hebelKurz(v);
const hebelPctKurz = (p) => (p > 0 ? "+" : "") + fPct.format(rund(p, 1)).replace(/[.,]?0+$/, "") + " %";

/** Der Chart: Kursverlauf (wenn vorhanden) + Marken mit Verlust-/Gewinnzone. Zweite Zeile je Marke: Produkt in % und Euro. */
function hebelChart(r, skala) {
  let x = hebelRechnen(r || {});
  const basis = hebelBasis(r || {});
  // 0.111: Kerzen oder Linie nach Wahl; mehr als 130 Kerzen werden gebuendelt (1J -> Kalenderwochen, 5J -> je 4 Wochenkerzen, 1W -> je 2 Std.).
  // Gegenpruefung 13.12.: Monate aus Wochenkursen wichen bis 20 % von echten Monatskerzen ab (Woche ueber den Monatswechsel), deshalb 4 Wochen, exakt.
  const zk = hebelKurse(r || {}, basis), P0 = zk.punkte, wahlK = chartModell() === "kerzen";
  const ohlc0 = P0.length > 1 && P0.every((p) => p[2] > 0 && p[3] > 0 && p[4] > 0), intra0 = String(P0[0]?.[0] || "").length > 10;
  const buendel = wahlK && ohlc0 && P0.length > 130 ? (intra0 ? Math.ceil(P0.length / 120) : zk.z === "5j" ? 4 : "woche") : null;
  const P = buendel ? kerzenZusammen(P0, buendel) : P0, kurse = P.map((p) => p[1]);
  // 0.84 (Verbesserungs-Loop 1.1): ohne Einstieg/Hebel trotzdem den Kurs-Chart zeigen - nur mit der Jetzt-Linie
  if (!x) {
    const j0 = hebelJetzt(r || {}, basis);
    if (kurse.length < 2 && !(j0 > 0)) return "";
    x = { nurKurs: true, spot: true, ohneStop: true, E: j0 > 0 ? j0 : kurse.at(-1) };
    skala = null;
  }
  // 0.77: Kerzen, wenn Eroeffnung/Hoch/Tief geladen sind (bis 130 Kerzen, sonst zu duenn -> Linie); Volumen unten
  const ohlc = P.length > 1 && P.every((p) => p[2] > 0 && p[3] > 0 && p[4] > 0), kerzen = ohlc && wahlK && P.length <= 130;
  const hochs = ohlc ? P.map((p) => p[3]) : kurse, tiefs = ohlc ? P.map((p) => p[4]) : kurse;
  const hoch = kurse.length > 1 ? Math.max(...hochs) : null, tief = kurse.length > 1 ? Math.min(...tiefs) : null;
  // 0.69: aktueller Kurs (aus der Suche bzw. letzter Punkt des Verlaufs) - zeigt, wie weit es noch bis zum Einstieg ist
  const jetzt = hebelJetzt(r, basis);
  const marken = (x.nurKurs ? [["Jetzt", jetzt > 0 ? jetzt : x.E, "var(--akzent)"]] : (x.discount
    ? [["Take-Profit", x.Z, "var(--plus)"], ["Cap", x.B, "var(--akzent)"], ["Einstieg", x.E, "var(--text)"], ["Break-even", x.be, "var(--warn)"]]
    : x.option
    ? [["Take-Profit", x.Z, "var(--plus)"], ["Einstieg", x.E, "var(--text)"], ["Break-even", x.be, "var(--warn)"], ["Basispreis", x.B, "var(--minus)"]]
    : [["Take-Profit", x.zielFalsch ? null : x.Z, "var(--plus)"], ["Einstieg", x.E, "var(--text)"], ["Stop-Loss", x.ohneStop ? null : x.S, "var(--warn)"], ["Knock-out", x.ko, "var(--minus)"]])
    .concat([["Jetzt", jetzt && Math.abs(jetzt / x.E - 1) > 0.0005 ? jetzt : null, "var(--akzent)"]])).filter((m) => m[1] > 0);
  const alle = [...marken.map((m) => m[1]), ...hochs, ...tiefs];
  let lo = Math.min(...alle), hi = Math.max(...alle), pad = (hi - lo) * 0.08 || hi * 0.05;
  if (skala) ({ lo, hi, pad } = skala);                         // beim Ziehen bleibt die Skala fest
  const B = 340, H = 210, L = 196, X0 = 32, y = (v) => (H - 10 - (v - (lo - pad)) / (hi - lo + 2 * pad) * (H - 20));
  const kurz = { "Knock-out": "KO", Einstieg: "Einstieg", "Stop-Loss": "SL", "Take-Profit": "TP", Jetzt: "Jetzt", "Break-even": "BE", Basispreis: "Basispreis", Cap: "Cap" };
  const zeile2 = (t, v) => {
    if (t === "Cap") return "darüber kein Mehrgewinn";
    if (t === "Einstieg" && x.discount) return `Abschlag ${fPct.format(rund(x.rabatt, 1))} %`;
    if (t === "Einstieg") return x.option ? (x.call ? "Call" : "Put") + (x.imGeld ? " · im Geld" : " · aus dem Geld") : `Hebel ${fPct.format(rund(x.H, 2)).replace(/[.,]?0+$/, "")}×`;
    if (t === "Basispreis" && x.option) return x.call ? "darunter wertlos am Verfall" : "darüber wertlos am Verfall";
    if (t === "Jetzt" && x.nurKurs) return "aktueller Kurs";
    if (t === "Jetzt") return `bis Einstieg ${hebelPctKurz((x.E / v - 1) * 100)}`;
    const e = x.ergebnisBei(v), p = x.inPct(e);
    return `${hebelPctKurz(p)}${x.einsatz ? " · " + (ui.verdeckt ? '<tspan fill="var(--leise)">•••</tspan>' : (e > 0 ? "+" : "") + hFmt0(e)) : ""}`;
  };
  const zone = (a, b, farbe) => `<rect x="${X0}" width="${L - X0}" y="${Math.min(y(a), y(b)).toFixed(1)}" height="${Math.abs(y(a) - y(b)).toFixed(1)}" fill="${farbe}" fill-opacity=".13"/>`;
  // Labels nicht uebereinander: mindestens 22 px Abstand (zwei Zeilen)
  const lab = marken.map((m) => ({ m, yy: y(m[1]) })).sort((a2, b2) => a2.yy - b2.yy);
  for (let k = 1; k < lab.length; k++) if (lab[k].yy - lab[k - 1].yy < 22) lab[k].yy = lab[k - 1].yy + 22;
  const ziehbar = (t) => t === "Stop-Loss" || t === "Take-Profit" || t === "Einstieg";
  // 0.77: Zeitachse je Zeitraum (5J: Jahre, 6M/1J: Monate, 1W: Tage, sonst 4 Daten) + Hoch/Tief als Punkt mit Datum
  const nK = kurse.length, xK = (i) => X0 + i / Math.max(1, nK - 1) * (L - X0), zz = zk.z;
  const tag = (i) => String(P[i][0]);
  const wechsel = (n) => P.map((_, i) => i).filter((i) => i > 0 && tag(i).slice(0, n) !== tag(i - 1).slice(0, n));
  const monat = (i) => new Date(tag(i).slice(0, 10) + "T12:00:00").toLocaleDateString(LOC_DATUM(), { month: "short" }).replace(".", "");
  const uhr = (i) => new Date(tag(i) + ":00Z").toLocaleTimeString(LOC_DATUM(), { hour: "2-digit", minute: "2-digit" });
  let striche = nK < 2 ? [] : zz[0] === "k" ? [0, Math.round((nK - 1) / 3), Math.round(2 * (nK - 1) / 3), nK - 1].filter((i, k, a2) => a2.indexOf(i) === k).map((i) => [i, zz === "k15m" ? uhr(i) : hebelTagKurz(P[i][0]).slice(0, 6)]) : zz === "5j" ? wechsel(4).map((i) => [i, tag(i).slice(2, 4)])
    : zz === "1j" || zz === "6m" ? wechsel(7).map((i) => [i, monat(i)])
    : zz === "1w" ? wechsel(10).map((i) => [i, tag(i).slice(8, 10) + "." + tag(i).slice(5, 7) + "."])
    : [0, Math.round((nK - 1) / 3), Math.round(2 * (nK - 1) / 3), nK - 1].filter((i, k, a2) => a2.indexOf(i) === k).map((i) => [i, hebelTagKurz(P[i][0])]);
  striche = striche.filter((st, k, a2) => k === 0 || xK(st[0]) - xK(a2[k - 1][0]) >= (zz === "1m" || zz === "3m" ? 40 : 15));
  const datum = nK > 1 ? striche.map(([i, t]) => {
      const xx = xK(i), anker = xx < X0 + 14 ? "start" : xx > L - 14 ? "end" : "middle";
      return `<line x1="${xx.toFixed(1)}" x2="${xx.toFixed(1)}" y1="${H - 2}" y2="${H + 1}" stroke="var(--leise)"/><text x="${xx.toFixed(1)}" y="${H + 9}" font-size="8" fill="var(--leise)" text-anchor="${anker}">${t}</text>`; }).join("")
    + [[hochs.indexOf(hoch), hoch, -4], [tiefs.indexOf(tief), tief, 9]].map(([i, v, dy]) => `<circle cx="${xK(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.2" fill="var(--leise)"/>
      <text x="${Math.min(Math.max(xK(i), X0 + 14), L - 14).toFixed(1)}" y="${(y(v) + dy).toFixed(1)}" font-size="7.5" fill="var(--leise)" text-anchor="middle">${hebelTagKurz(P[i][0]).slice(0, 5)}</text>`).join("") : "";
  // 0.77: Preisskala links (runde Werte) mit feinen Linien
  const skalaLinks = (() => {
    const u = lo - pad, o = hi + pad, roh = (o - u) / 5; if (!(roh > 0)) return "";
    const e10 = Math.pow(10, Math.floor(Math.log10(roh))), st = [1, 2, 2.5, 5, 10].map((k) => k * e10).find((k) => k >= roh);
    const w = []; for (let v = Math.ceil(u / st) * st; v <= o && w.length < 8; v += st) w.push(v);
    return w.map((v) => `<line x1="${X0}" x2="${L}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--linie)" stroke-opacity=".55" stroke-width=".6"/>
      <text x="${X0 - 2}" y="${(y(v) + 2.6).toFixed(1)}" font-size="7.5" fill="var(--leise)" text-anchor="end">${hebelKurzV(v)}</text>`).join("");
  })();
  // 0.77: Kerzen + Volumen (Volumen unten, hoechstens 28 px hoch)
  const vols = P.map((p) => p[5] > 0 ? p[5] : 0), vMax = Math.max(0, ...vols);
  const bw = Math.max(1, (L - X0) / Math.max(1, nK) * 0.65);
  const volumen = nK > 1 && vMax > 0 ? P.map((p, i) => { const hh = vols[i] / vMax * 28; return hh > 0 ? `<rect x="${(xK(i) - bw / 2).toFixed(1)}" width="${bw.toFixed(1)}" y="${(H - 10 - hh).toFixed(1)}" height="${hh.toFixed(1)}" fill="${!ohlc || p[1] >= p[2] ? "var(--plus)" : "var(--minus)"}" fill-opacity=".28"/>` : ""; }).join("") : "";
  const verlauf = nK < 2 ? "" : kerzen ? P.map((p, i) => { const xx = xK(i).toFixed(1), auf = p[1] >= p[2], fa = auf ? "var(--plus)" : "var(--minus)";
      return `<line x1="${xx}" x2="${xx}" y1="${y(p[3]).toFixed(1)}" y2="${y(p[4]).toFixed(1)}" stroke="${fa}" stroke-width=".9"/><rect x="${(xK(i) - bw / 2).toFixed(1)}" width="${bw.toFixed(1)}" y="${y(Math.max(p[1], p[2])).toFixed(1)}" height="${Math.max(0.8, Math.abs(y(p[1]) - y(p[2]))).toFixed(1)}" fill="${fa}"/>`; }).join("")
    : `<polyline points="${kurse.map((k, i) => `${xK(i).toFixed(1)},${y(k).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--akzent)" stroke-width="1.6"/>`;
  // 0.121: automatische Linien und Muster, Liquidationszonen (nur im sichtbaren Bereich, die Skala bleibt)
  const auto = chartZonenAn() && nK > 1 ? kerzenMarken(P, jetzt) : null, feld = { x: xK, y, x0: X0, x1: L, lo: lo - pad, hi: hi + pad, kurs: hebelKurzV };
  return `<svg viewBox="0 0 ${B} ${Math.max(H + (datum ? 12 : 0), (lab.at(-1)?.yy || 0) + 16)}" width="100%" aria-label="Hebel-Chart mit Marken" class="hebelchart" style="touch-action:none"
      data-lo="${lo}" data-hi="${hi}" data-pad="${pad}" data-h="${H}" data-kerzen="${kerzen ? 1 : 0}" data-volumen="${volumen ? 1 : 0}">
    ${x.discount ? zone(x.be, lo - pad, "var(--minus)") + zone(x.be, x.B, "var(--plus)") : x.option ? zone(x.B, x.be, "var(--minus)") + (x.Z > 0 && (x.call ? x.Z > x.be : x.Z < x.be) ? zone(x.be, x.Z, "var(--plus)") : "") : (x.spot && (x.ohneStop || !(x.S > 0)) ? "" : zone(x.E, x.ohneStop || !(x.S > 0) ? x.ko : x.S, "var(--minus)")) + (x.Z > 0 && !x.zielFalsch ? zone(x.E, x.Z, "var(--plus)") : "")}
    ${skalaLinks}${volumen}${verlauf}${kerzenMarkenSvg(auto, feld)}${liqSvg(x, r || {}, feld)}
    ${marken.map(([t, v, f]) => `<line x1="${X0}" x2="${L}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="${f}" stroke-width="${t === "Einstieg" ? 1.6 : ziehbar(t) ? 2.2 : 1.3}" ${t === "Stop-Loss" ? 'stroke-dasharray="5 3"' : t === "Jetzt" ? 'stroke-dasharray="2 3"' : ""} data-marke="${t}"/>`).join("")}
    ${jetzt > 0 ? `<circle cx="${L}" cy="${y(jetzt).toFixed(1)}" r="3.5" fill="var(--akzent)"/>` : ""}
    ${lab.map(({ m: [t, v, f], yy }) => `<text x="${L + 5}" y="${(yy + 1).toFixed(1)}" font-size="10" fill="${f}">${kurz[t]} ${hebelKurzV(v)}${t !== "Einstieg" && t !== "Jetzt" ? " (" + hebelPctKurz((v / x.E - 1) * 100) + ")" : ""}</text>
      <text x="${L + 5}" y="${(yy + 12).toFixed(1)}" font-size="8.5" fill="${f}" fill-opacity=".85">${zeile2(t, v)}</text>`).join("")}
    ${datum}
  </svg>${basis && kurse.length > 1 ? zeitraumText(basis, zk) + kerzenMarkenText(auto, P, hebelKurzV) : ""}
  ${buendel && kerzen ? `<p class="klein" style="margin:2px 0 0">${buendel === 4 && zk.z === "5j" ? "🕯️ 4-Wochen-Kerzen, aus den Wochenkursen gebündelt." : buendel === "woche" ? "🕯️ Wochenkerzen, aus den Tageskursen gebündelt." : "🕯️ Kerzen gebündelt, damit sie lesbar bleiben."}</p>` : ""}
  ${x.nurKurs ? `<p class="klein" style="margin:2px 0 0">Kurs des Basiswerts. Mit Einstieg und Hebel erscheinen Einstieg, Stop-Loss, Take-Profit und Knock-out im Chart.</p>`
    : x.discount ? `<p class="klein" style="margin:2px 0 0">Oben: Kurs des Basiswerts (Abstand in %). Darunter: was dein Discount-Zertifikat AM VERFALL bringt (mit Gebühren). Über dem Cap bleibt der Ertrag gleich. TP lässt sich mit dem Finger verschieben.</p>`
    : x.option ? `<p class="klein" style="margin:2px 0 0">Oben: Kurs des Basiswerts (Abstand in %). Darunter: was dein ${x.istOption ? "Options-Kontrakt" : "Optionsschein"} AM VERFALL wert ist (nur innerer Wert, mit Gebühren). Vorher kommt Zeitwert dazu. TP lässt sich mit dem Finger verschieben.</p>`
    : `<p class="klein" style="margin:2px 0 0">Oben: Kurs des Basiswerts (Abstand in %). Darunter: was das für dein Produkt heißt (mit Hebel und Kosten)${x.einsatz ? "" : " – mit Einsatz auch in Euro"}. Einstieg, SL und TP lassen sich mit dem Finger verschieben.</p>`}`;
}

/** Kacheln (auch fuer das Bild): [Titel, Wert, Unterzeile, Klasse] */
function discountKacheln(x) {
  const z = (v) => verstecktAuch("kurse") ? "•••" : fZahl.format(rund(v, v >= 100 ? 2 : 4));   // 0.87 Bugliste 11
  const k = [
    ["Basiswert jetzt", z(x.E), "Discount – günstiger als direkt kaufen", ""],
    ["Cap (Höchstbetrag)", z(x.B), `${pct(x.bpAbstand)} · darüber kein Mehrgewinn`, ""],
    ["Abschlag (Discount)", fPct.format(rund(x.rabatt, 2)) + " %", "gegenüber dem Basiswert", "plus-t"],
    ["Break-even am Verfall", z(x.be), `Puffer ${pct(x.puffer)} Basiswert`, "warn-t"],
    ["Preis je Zertifikat", hGeld(x.U), `Bezugsverhältnis ${fZahl.format(x.mul)}`, ""],
    ["Höchster Ertrag", `${x.maxErtragEur != null ? hGeldVz(x.maxErtragEur) + " · " : ""}${pct(x.maxErtrag)}`, "wenn der Basiswert am Verfall auf/über dem Cap steht", "plus-t"],
    ["Take-Profit", x.Z ? z(x.Z) : "–", x.Z ? `${pct(x.zielAbstand)} Basiswert` : "Ziel eintragen", x.Z ? "plus-t" : ""],
    ["Ergebnis am Take-Profit", x.gewinn != null ? `${x.gewinnEur != null ? hGeldVz(x.gewinnEur) + " · " : ""}${pct(x.gewinn)}` : "–", "am Verfall", x.gewinn > 0 ? "plus-t" : x.gewinn < 0 ? "minus-t" : ""],
    ["Höchster Verlust", x.maxVerlust != null ? hGeldVz(-x.maxVerlust) + " · −100 %" : "−100 %", "nur wenn der Basiswert auf 0 fällt", "minus-t"],
  ];
  if (x.einsatz) k.push(["Stückzahl", hStk(x.n), `= ${hGeld(x.investiert)}`, ""]);
  if (x.tage != null) k.push(["Restlaufzeit", x.tage >= 0 ? `${fZahl.format(x.tage)} Tage` : "abgelaufen", x.verfall, ""]);
  return k;
}

function optionKacheln(x) {
  if (x.discount) return discountKacheln(x);
  const z = (v) => verstecktAuch("kurse") ? "•••" : fZahl.format(rund(v, v >= 100 ? 2 : 4));   // 0.87 Bugliste 11
  const k = [
    ["Basiswert jetzt", z(x.E), x.call ? "Call – gewinnt, wenn er steigt" : "Put – gewinnt, wenn er fällt", ""],
    ["Basispreis", z(x.B), `${pct(x.bpAbstand)} · ${x.imGeld ? "im Geld" : "aus dem Geld"}`, ""],
    ["Break-even am Verfall", z(x.be), `${pct(x.beAbstand)} Basiswert nötig`, "warn-t"],
    [x.istOption ? "Prämie je Kontrakt" : "Preis je Schein", hGeld(x.U), (x.istOption ? `${fZahl.format(x.mul)} × ${hFmt(x.P)}` : `Bezugsverhältnis ${fZahl.format(x.mul)}`) + (x.E > 0 && x.mul > 0 ? ` · ${antVon(x.U, x.E * x.mul)} vom Basiswert` : ""), ""],
    ["Take-Profit", x.Z ? z(x.Z) : "–", x.Z ? `${pct(x.zielAbstand)} Basiswert` : "Ziel eintragen", x.Z ? "plus-t" : ""],
    ["Ergebnis am Take-Profit", x.gewinn != null ? `${x.gewinnEur != null ? hGeldVz(x.gewinnEur) + " · " : ""}${pct(x.gewinn)}` : "–", "am Verfall", x.gewinn > 0 ? "plus-t" : x.gewinn < 0 ? "minus-t" : ""],
    ["Höchster Verlust", x.maxVerlust != null ? hGeldVz(-x.maxVerlust) + " · −100 %" : "−100 %", "Prämie + Gebühren – mehr nicht", "minus-t"],
    ["Chance : Risiko", x.crv ? fPct.format(x.crv) + " : 1" : "–", "am Verfall", ""],
  ];
  if (x.einsatz) k.push([x.istOption ? "Kontrakte" : "Stückzahl", hStk(x.n), `= ${hGeld(x.investiert)}`, ""]);
  if (x.tage != null) k.push(["Restlaufzeit", x.tage >= 0 ? `${fZahl.format(x.tage)} Tage` : "abgelaufen", x.verfall, x.tage < 30 ? "warn-t" : ""]);
  return k;
}

/** Kacheln (auch fuer das Bild): [Titel, Wert, Unterzeile, Klasse] */
function hebelKacheln(x) {
  if (x.option) return optionKacheln(x);
  const z = (v) => verstecktAuch("kurse") ? "•••" : fZahl.format(rund(v, v >= 100 ? 2 : 4));   // 0.87 Bugliste 11
  const eurPct = (e, p) => `${e != null ? hGeldVz(e) + " · " : ""}${pct(p)}`;
  const j = hebelJetzt(x.r || {});
  const k = [
    ["Einstieg", z(x.E), j ? `Jetzt ${z(j)} · bis Einstieg ${pct((x.E / j - 1) * 100)}` : "Basiswert", ""],
    x.spot ? ["Hebel", "1× (Spot)", "ohne Hebel, kein Knock-out", ""] : ["Hebel", fPct.format(rund(x.H, 2)) + "×", x.produkt ? (x.koAusProdukt ? "aus dem Basispreis laut Produkt" : "Basispreis " + z(x.B)) : x.long ? "Long" : "Short", ""],
    ["Stop-Loss", x.ohneStop ? "ohne" : z(x.S), x.ohneStop ? (x.spot ? "Risiko: bis der Kurs auf 0 fällt" : "Risiko: alles bis zum Knock-out") : `${pct(x.stopAbstand)} Basiswert${x.stopAuto ? " · aus deinem Max.-Verlust" : ""}`, x.ohneStop ? "" : "warn-t"],
    ["Take-Profit", x.Z ? z(x.Z) : "–", x.zielFalsch ? "liegt auf der falschen Seite" : x.Z ? `${pct(x.zielAbstand)} Basiswert` : "Gewinnziel eintragen", x.zielFalsch ? "warn-t" : x.Z ? "plus-t" : ""],
    x.spot ? ["Gebühr je Seite", fPct.format(rund(x.gebuehr, 3)) + " %", "Vorgabe – beim Broker prüfen", ""] : [x.koAusProdukt ? "Knock-out laut Produkt" : x.broker === "faktor" ? "Totalverlust-Grenze (vereinfacht)" : "Knock-out ca.", z(x.ko), `${pct(x.koAbstand)} entfernt`, "minus-t"],
    ["Gewinn am Take-Profit", x.gewinn != null && !x.zielFalsch ? eurPct(x.gewinnEur, x.gewinn) : "–", "Produkt", "plus-t"],
    ["Verlust am Stop-Loss", !x.ohneStop && x.verlust != null ? eurPct(x.verlustEur, x.verlust) : x.risikoEur != null ? hGeldVz(-x.risikoEur) + " · " + pct(-x.risikoPct) : pct(-x.risikoPct), !x.ohneStop ? "Produkt" : x.spot ? "bis auf 0" : "bis zum Knock-out", "minus-t"],
    ["Chance : Risiko", x.crv ? fPct.format(x.crv) + " : 1" : "–", "", ""],
  ];
  if (x.stueck != null) k.push(["Stückzahl", hStk(x.stueck, " Stück"), `je ${verstecktAuch("kurse") ? "•••" : hFmt(x.kauf)} = ${hGeld(x.investiert)}${x.bvAbgeleitet ? " · Bezugsverhältnis aus dem Preis" : ""}`, ""]);
  if (x.kostenEur) k.push(["Kosten", hGeld(x.kostenEur), `Spread + Ordergebühren (Kauf und Verkauf)${x.investiert > 0 ? " · " + antVon(x.kostenEur, x.investiert) + " vom Einsatz" : ""}`, ""]);
  if (x.einsatzFuerMax != null && !x.ohneStop && !x.stopAuto) k.push(["Einsatz für deinen Max.-Verlust", hGeld(x.einsatzFuerMax), (x.stueckFuerMax != null && !ui.verdeckt ? "= " + fZahl.format(x.stueckFuerMax) + " Stück" : "") + (x.investiert > 0 ? " · " + antVon(x.einsatzFuerMax, x.investiert) + " deines Einsatzes" : ""), ""]);
  return k;
}

function hebelZahlen(x) {
  const z = (v) => verstecktAuch("kurse") ? "•••" : fZahl.format(rund(v, v >= 100 ? 2 : 4));   // 0.87 Bugliste 11
  const hin = [];
  if (x.option) {
    if (x.stueckZuWenig) hin.push(x.istOption ? "Der Einsatz reicht nicht für einen ganzen Kontrakt." : "Der Einsatz reicht nicht für einen ganzen Schein.");
    if (x.tage != null && x.tage < 30) hin.push("Weniger als 30 Tage bis zum Verfall: Der Zeitwert schmilzt jetzt besonders schnell.");
    if (!x.imGeld && !x.discount) hin.push(`Aus dem Geld: Bleibt der Basiswert bis zum Verfall ${x.call ? "unter" : "über"} dem Basispreis, ist alles weg.`);
    if (x.discount && x.E > x.B) hin.push("Der Basiswert steht schon über dem Cap: mehr als der höchste Ertrag ist nicht drin.");
    return `<div class="kennzahlen">${optionKacheln(x).map(([t, w, u, c]) => `<div><small>${t}</small><b class="${c}">${w}</b>${u ? `<small>${u}</small>` : ""}</div>`).join("")}</div>
      ${hin.map((h) => `<p class="warn-t klein">${h}</p>`).join("")}`;
  }
  if (x.koSofort) hin.push("Bei diesem Hebel fressen Wartungsmarge und Gebühren den ganzen Einsatz – die Position wäre sofort weg.");
  if (x.zielFalsch) hin.push(x.long ? "Der Take-Profit liegt unter dem Einstieg. Bei Long muss er darüber liegen – so wäre es ein Verlust." : "Der Take-Profit liegt über dem Einstieg. Bei Short muss er darunter liegen – so wäre es ein Verlust.");
  if (x.stopHinterKo) hin.push("Der Stop-Loss liegt hinter dem Knock-out – vorher wäre schon alles weg.");
  if (x.anpassbar && !x.spot) hin.push("Wartungsmarge und Gebühr sind Vorgaben für die kleinste Stufe – die genauen Werte zeigt die Börse (Margin-Stufen, Gebührenseite). In der EU sind manche Perps für Privatkunden nicht erhältlich.");
  if (/^Perp/.test(HEBEL_BROKER.find((b) => b.key === x.broker)?.name || "")) hin.push("Nicht eingerechnet: Funding – die laufende Zahlung bei Perps. Sie wird auf die ganze Position berechnet, also Einsatz × Hebel. Bei langer Haltedauer kann sie viel vom Einsatz kosten und die Liquidation näher rücken.");   // 0.127
  if (!x.spot && !x.produkt && x.H > 1 && x.ko === x.E) hin.push("⚠ Mit diesem Hebel bleibt nach Gebühr und Wartungsmarge nichts übrig: Die Position wäre sofort liquidiert.");
  else if (!x.spot && !x.produkt && x.H >= 50) hin.push("⚠ Sehr hoher Hebel: Schon eine ganz normale Kursbewegung kann den ganzen Einsatz kosten.");
  if (x.hebelZuHoch) hin.push(x.hl ? `${x.hl.boerse} erlaubt bei ${x.hl.coin} höchstens ${x.hebelZuHoch}× Hebel.` : `Kraken Futures erlaubt EU-Privatkunden höchstens ${x.hebelZuHoch}× Hebel.`);
  if (x.maxV && !x.einsatz) hin.push("Für den Stop-Loss aus deinem Max.-Verlust fehlt noch der Einsatz (was du für das Produkt bezahlst).");
  if (x.maxZuKlein) hin.push("Dein Max.-Verlust ist kleiner als Spread und Gebühren – schon direkt nach dem Kauf wärst du darüber.");
  if (x.maxUeberKo) hin.push("Dein Max.-Verlust ist größer als alles, was du bis zum Knock-out verlieren kannst – ein Stop-Loss ist dafür nicht nötig.");
  if (x.passt === "zuweit") hin.push(`Dein Stop-Loss passt nicht zum Max.-Verlust: dort verlierst du ${hGeld(-x.verlustEur)} statt höchstens ${hGeld(x.maxV)}.`);
  if (x.stueckZuWenig) hin.push("Der Einsatz reicht nicht für ein ganzes Zertifikat.");
  if (x.spreadIgnoriert) hin.push("Der Spread zählt erst mit Bezugsverhältnis oder Preis je Zertifikat.");
  if (x.gebIgnoriert) hin.push("Die Ordergebühr zählt erst mit Einsatz.");
  const vorschlag = x.stopAusMax != null && !x.stopAuto && Math.abs(x.stopAusMax - (x.S || 0)) / x.E > 0.0005
    ? `<div class="karte" style="margin:8px 0;padding:8px"><span>Stop-Loss für ${hGeld(x.maxV)} Max.-Verlust:</span> <b>${z(x.stopAusMax)}</b> <span>(${pct((x.stopAusMax / x.E - 1) * 100)} Basiswert)</span>
       <button class="knopf klein" type="button" data-rechner-stop-uebernehmen="${x.stopAusMax}">übernehmen</button></div>` : "";
  const vgl = x.vergleich.filter((w) => w.stop != null).length > 1 ? `<details class="legende" open><summary>Risiko vergleichen</summary>
      <table class="tabelle"><tr><th>Max.-Verlust</th><th>Stop-Loss</th><th>Abstand</th><th>Chance : Risiko</th></tr>
      ${x.vergleich.map((w) => `<tr><td>${hGeld(w.max)}</td><td>${w.stop != null ? z(w.stop) : "–"}</td><td>${w.abstand != null ? pct(w.abstand) : "–"}</td><td>${w.crv ? fPct.format(w.crv) + " : 1" : "–"}</td></tr>`).join("")}</table></details>` : "";
  return `
    <div class="kennzahlen">${hebelKacheln(x).map(([t, w, u, c]) => `<div><small>${t}</small><b class="${c}">${w}</b>${u ? `<small>${u}</small>` : ""}</div>`).join("")}</div>
    ${hin.map((h) => `<p class="warn-t klein">${h}</p>`).join("")}${vorschlag}${vgl}`;
}

function hebelErgebnis() {
  const r = ui.rechner || {}, x = hebelRechnen(r);
  if (!x) return `${hebelZeitraumKnoepfe(r)}${hebelChart(r)}` + (hebelBroker(r).option ? `<p class="klein" style="margin:8px 0 0">Basiswert-Kurs, Basispreis und Preis (Prämie) eintragen.</p>`
    : `<p class="klein" style="margin:8px 0 0">Einstieg und Hebel (oder Basispreis/Knock-out laut Produkt) eintragen.</p>`);   // 0.84: Chart auch ohne Hebel
  if (x.discount) return `${hebelZeitraumKnoepfe(r)}${hebelChart(r, ui.hebelSkala)}${hebelZahlen(x)}
    <p class="klein">Discount-Zertifikat: gerechnet wird der Wert am Verfall – Basiswert bis höchstens zum Cap, mal Bezugsverhältnis. Du kaufst mit Abschlag (Puffer nach unten), dafür ist der Gewinn beim Cap gedeckelt. Vor dem Verfall schwankt der Preis mit Volatilität und Restlaufzeit. Kein Knock-out, aber Emittentenrisiko. Keine Anlageberatung.</p>
    <button class="knopf" type="button" data-hebel-bild="rechner" style="width:100%">📷 Als Bild teilen (Chart + Zahlen)</button>`;
  if (x.option) return `${hebelZeitraumKnoepfe(r)}${hebelChart(r, ui.hebelSkala)}${hebelZahlen(x)}
    <p class="klein">${x.istOption ? "Option" : "Optionsschein"}: gerechnet wird nur der Wert am Verfall (innerer Wert). Vor dem Verfall hängt der Preis zusätzlich von Volatilität und Restlaufzeit ab (Zeitwert) – den echten Preis zeigt der Emittent bzw. die Börse. Verlieren kannst du höchstens, was du bezahlt hast. Optionen verkaufen (Stillhalter) rechnet die App nicht. Keine Anlageberatung.</p>
    <button class="knopf" type="button" data-hebel-bild="rechner" style="width:100%">📷 Als Bild teilen (Chart + Zahlen)</button>`;
  const faktorHinweis = x.broker === "faktor" ? "Faktor-Zertifikat vereinfacht wie ein fester Hebel: Der Emittent stellt den Hebel täglich neu ein – bei Seitwärts- und Zickzack-Kursen verlierst du dadurch zusätzlich (Pfadabhängigkeit). Statt Knock-out schützt meist eine Reset-Schwelle vor dem Totalverlust an einem Tag." : "";
  const kosten = x.produkt
    ? `Zertifikat: Wert = Abstand Kurs ↔ Basispreis × Bezugsverhältnis. Ordergebühr ${fZahl.format(rund(x.geb, 2))} ${hwSym()} je Order, Spread ${fZahl.format(x.spread)} ${hwSym()}, Finanzierung ${fPct.format(x.fin)} % p. a. über ${fZahl.format(x.tage)} Tage${x.tage ? ` (Knock-out dann ca. ${fZahl.format(rund(x.koSpaeter, 2))})` : ""}.`
    : x.spot ? `Spot ohne Hebel: Gebühr ${fPct.format(rund(x.gebuehr, 3))} % je Seite (Vorgabe, beim Broker prüfen). Kein Knock-out – im schlimmsten Fall fällt der Kurs auf 0. Beträge in ${x.waehrung}.`
    : `Knock-out nach Wartungsmarge ${fPct.format(x.wartung)} % und Gebühr ${fPct.format(x.gebuehr)} % je Seite: ${pct(x.koAbstand)} statt ${pct(x.koOhne)} (reine Rechnung 1/Hebel).`;
  return `${hebelZeitraumKnoepfe(r)}${hebelChart(r, ui.hebelSkala)}${hebelZahlen(x)}${x.zielFalsch && 2 * x.E > x.Z ? `<button class="knopf" type="button" data-rechner-ziel-drehen style="width:100%">↕️ Take-Profit auf die richtige Seite setzen</button>` : ""}${stopLiqKarte(x)}${liqKarte(x, r)}
    ${faktorHinweis ? `<p class="klein warn-t">${faktorHinweis}</p>` : ""}<p class="klein">${kosten} Ein Stop-Loss ist kein garantierter Preis: bei Kurslücken oder schnellen Bewegungen kann der Verlust größer sein. Den echten Knock-out zeigt der Emittent bzw. die Börse. Keine Anlageberatung.</p>
    <button class="knopf" type="button" data-hebel-bild="rechner" style="width:100%">📷 Als Bild teilen (Chart + Zahlen)</button>`;
}

function hebelRechner() {
  const r = ui.rechner ||= { richtung: "long" };   // 0.87: broker erst aus der gemerkten Wahl (Bugliste 6)
  if (!r.broker && !r.einstieg && !r.titel && !r.basisFrei) r.broker = EIN().rechnerMarkt === "spot" ? "spot_broker" : "zertifikat";   // 0.85: letzte Wahl Hebel/Spot
  hwSetzen(r);
  if (!ui.rechnerOffen) return `<section class="karte"><button class="knopf" data-rechner-auf="1" style="width:100%">🧮 Hebel-Rechner mit Chart (Knock-out, Stop-Loss, Take-Profit)</button></section>`;
  const f = (n, t, ph) => `<label>${HW === "EUR" ? t : t.replace(/€/g, hwSym())}<input data-rechner="${n}" inputmode="decimal" value="${esc(r[n] || "")}" placeholder="${ph}"${["einsatz", "maxverlust", "ordergebuehr"].includes(n) ? rechnerGeheim() : ""}></label>`;   // 0.87 Bugliste 8
  const basen = hebelBasisListe(), br = hebelBroker(r);
  return `
    <section class="karte formular">
      <div style="display:flex;justify-content:space-between;align-items:center"><b>🧮 Hebel-Rechner</b>
        <button class="knopf klein" data-rechner-auf="0">schließen</button></div>
      ${legende(["<b>Hebel</b> 5 heißt: bewegt sich der Basiswert 1 %, bewegt sich dein Produkt etwa 5 %. Der Hebel ändert sich mit dem Kurs.",
        "<b>Basispreis</b> = daran rechnet der Emittent den Wert: Wert je Zertifikat = (Kurs − Basispreis) × Bezugsverhältnis (bei Short umgekehrt).",
        "<b>Knock-out</b> = bei diesem Kurs endet das Produkt. Beim Turbo ist dann alles weg, beim Mini-Future gibt es oft noch einen Restwert.",
        "<b>Bezugsverhältnis</b> 0,01 heißt: ein Zertifikat steht für 1/100 des Basiswerts. Steht im Produktblatt und beim Broker.",
        "<b>Spread</b> = Unterschied zwischen Kaufkurs (Brief) und Verkaufskurs (Geld) – kostet dich beim Ein- und Ausstieg.",
        "<b>Finanzierung</b> = Kosten des Emittenten, verschieben Basispreis und Knock-out jeden Tag ein Stück zu deinem Nachteil.",
        "<b>Wartungsmarge</b> (Perp) = Rest, den die Börse behält – deshalb liegt der Knock-out bei 10× nicht 10 %, sondern etwa 7,5–8 % entfernt.",
        "<b>Stop-Loss</b> = dein Ausstieg: Position wird geschlossen, du nimmst den Rest mit – vor dem Knock-out.", "<b>Take-Profit</b> = dein Gewinnziel.",
        "<b>Max.-Verlust</b>: trag ein, wie viel Euro du höchstens verlieren willst – der Rechner zeigt den passenden Stop-Loss-Kurs.",
        "<b>Chance : Risiko</b> 2 : 1 heißt: doppelt so viel Gewinn am Take-Profit wie Verlust am Stop-Loss.",
        "Im Chart: grün = Take-Profit, gestrichelt = Stop-Loss, rot = Knock-out. Kurslücken können den Stop-Loss überspringen."], "ℹ️ Begriffe erklärt")}
      <label>Name<input data-rechner="titel" value="${esc(r.titel || "")}" placeholder="z. B. Bitcoin Boden long"></label>
      <div class="reiter"><button type="button" data-rechner-markt="hebel" class="${br.spot ? "" : "aktiv"}">⚡ Hebel & Derivate</button><button type="button" data-rechner-markt="spot" class="${br.spot ? "aktiv" : ""}">🪙 Spot (ohne Hebel)</button></div>
      <label>Broker und Produkt<select data-rechner-broker>${brokerGruppen().map(([g, l]) => `<optgroup label="${esc(g)}">${l.map((b) => `<option value="${b.key}" ${br.key === b.key ? "selected" : ""}>${esc(b.text)}</option>`).join("")}</optgroup>`).join("")}</select></label>
      <label>Währung für Einsatz und Ergebnis<select data-rechner-waehrung>${HEBEL_WAEHRUNGEN.map((w) => `<option value="${w}" ${HW === w ? "selected" : ""}>${w}</option>`).join("")}</select></label>
      ${br.discount || br.spot ? "" : `<div class="reiter"><button type="button" data-rechner-richtung="long" class="${r.richtung !== "short" ? "aktiv" : ""}">${br.option ? "Call (steigt)" : "Long"}</button>
        <button type="button" data-rechner-richtung="short" class="${r.richtung === "short" ? "aktiv" : ""}">${br.option ? "Put (fällt)" : "Short"}</button></div>`}
      <div class="reiter zeitraum" style="margin:2px 0 0">${SUCH_ARTEN.map(([k, t]) => `<button type="button" data-rechner-suchart="${k}" class="${(r.sucheArt || "alle") === k ? "aktiv" : ""}">${t}</button>`).join("")}</div>
      <div class="zwei"><label>Basiswert suchen (Name, ISIN, WKN)<input data-rechner="suche" value="${esc(r.suche || "")}" placeholder="z. B. Bitcoin, Nvidia, DAX"></label>
        <button class="knopf" type="button" data-rechner-suchen="1" style="align-self:end">🔎 Suchen</button></div>
      <div id="rechner-vorschlag">${(ui.rechnerTreffer || []).length ? `<div class="karte liste" style="margin:0">${ui.rechnerTreffer.map((t, i) => `<button type="button" class="zeile" data-rechner-treffer="${i}" style="grid-template-columns:1fr auto">
        <span><span class="titel">${esc(t.name)}</span><span class="unter">${t.artDe ? `<b>${esc(t.artDe)}</b> · ` : ""}${esc(t.symbol)}${t.boerse ? " · " + esc(t.boerse) : ""}${!t.artDe && t.art ? " · " + esc(t.art) : ""}</span></span><span class="rechts">›</span></button>`).join("")}</div>` : ""}</div>
      ${r.basisFrei ? `<p class="klein" style="margin:0"><span>Basiswert:</span> <b>${esc(r.basisFrei.name)}</b> <span>${esc(r.basisFrei.symbol)}${r.basisFrei.waehrung ? " · " + esc(r.basisFrei.waehrung) : ""}</span>${r.kursAktuell ? `<br><span>Aktueller Kurs:</span> <b>${verstecktAuch("kurse") ? "•••" : esc(r.kursAktuell)}</b>${r.kursDatum ? ` <span>(${esc(datum(r.kursDatum))})</span>` : ""}` : ""}<br><span>Einstieg selbst ändern, z. B. wenn du erst tiefer kaufen willst.</span></p>` : ""}
      ${r.basisFrei && hebelKryptoPaar(r.basisFrei.symbol) ? `<div class="reiter zeitraum" style="margin:2px 0 0"><span class="klein" style="align-self:center">Paar:</span>${KRYPTO_PAARE.map((q) =>
        `<button type="button" data-rechner-paar="${q}" class="${hebelKryptoPaar(r.basisFrei.symbol)[1] === q ? "aktiv" : ""}">${esc(hebelKryptoPaar(r.basisFrei.symbol)[0])}/${q}</button>`).join("")}</div>` : ""}
      ${basen.length || r.basisFrei ? `<label>Kursverlauf im Chart (optional)<select data-rechner-basis><option value="">– nur Marken –</option>${r.basisFrei ? `<option value="frei" ${r.basis === "frei" ? "selected" : ""}>🔎 ${esc(r.basisFrei.name)}</option>` : ""}${basen.map((b) =>
        `<option value="${esc(b.key)}" ${r.basis === b.key ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>` : ""}
      ${br.discount ? `<div class="zwei">${f("einstieg", "Basiswert-Kurs jetzt", "z. B. 180")}${f("basispreis", "Cap (Höchstbetrag)", "z. B. 190")}</div>
      <div class="zwei">${f("preis", "Preis je Zertifikat € (Brief)", "z. B. 16,20")}${f("bv", "Bezugsverhältnis", "z. B. 0,1")}</div>
      <div class="zwei"><label>Verfall<input type="date" data-rechner="verfall" value="${esc(r.verfall || "")}"></label>${f("ziel", "Take-Profit (Basiswert)", "optional")}</div>
      <div class="zwei">${f("einsatz", "Einsatz € (was du bezahlst)", "z. B. 1000")}${f("ordergebuehr", "Ordergebühr € je Order", "z. B. 1")}</div>
      <p class="klein" style="margin:0">Discount-Zertifikat: du kaufst den Basiswert mit Abschlag, der Ertrag ist beim Cap gedeckelt. Mit Laufzeit – Preis, Cap und Bezugsverhältnis stehen im Produktblatt.</p>`
      : br.option ? `<div class="zwei">${f("einstieg", "Basiswert-Kurs jetzt", "z. B. 180")}${f("basispreis", "Basispreis (Strike)", "z. B. 200")}</div>
      <div class="zwei">${br.key === "option" ? f("preis", "Prämie je Aktie €", "z. B. 4,20") + f("kontrakt", "Kontraktgröße", "100") : f("preis", "Preis je Schein € (Brief)", "z. B. 0,85") + f("bv", "Bezugsverhältnis", "z. B. 0,1")}</div>
      <div class="zwei"><label>Verfall<input type="date" data-rechner="verfall" value="${esc(r.verfall || "")}"></label>${f("ziel", "Take-Profit (Basiswert)", "optional")}</div>
      <div class="zwei">${f("einsatz", "Einsatz € (was du bezahlst)", "z. B. 300")}${f("ordergebuehr", "Ordergebühr € je Order", "z. B. 1")}</div>
      <p class="klein" style="margin:0">${br.key === "option" ? "Option: an der Börse (z. B. Eurex), 1 Kontrakt = meist 100 Aktien. Prämie je Aktie steht beim Broker." : "Optionsschein: vom Emittenten, Preis und Bezugsverhältnis stehen im Produktblatt."} Mit Laufzeit – am Verfall zählt nur der innere Wert.</p>`
      : `
      <div class="zwei">${f("einstieg", br.spot ? "Kaufkurs" : "Einstieg (Basiswert)", "z. B. 42.000")}${br.spot ? f("gebuehr", "Gebühr % je Seite", fZahl.format(br.gebuehr)) : f("hebel", br.produkt ? "Hebel (leer = aus Basispreis)" : "Hebel", "z. B. 5")}</div>
      ${br.spot ? "" : `<label><span>Hebel ziehen: <b id="hebel-wert">${esc(hebelAnzeige(r.hebel))}</b>×</span><input type="range" min="1" max="${hebelReglerMax(r)}" step="${hebelReglerMax(r) > 50 ? 1 : 0.5}" data-rechner="hebel" value="${esc(String(zahl(r.hebel) || 1))}" style="width:100%"></label>`}
      ${br.produkt ? `<div class="zwei">${f("basispreis", "Basispreis laut Produkt (optional)", "z. B. 33.600")}${f("koFix", br.key === "minifuture" ? "Knock-out-Schwelle laut Produkt (optional)" : "Knock-out laut Produktblatt (optional)", "z. B. 34.500")}</div>` : ""}
      <div class="zwei">${f("stop", "Stop-Loss (leer = aus Max.-Verlust)", "optional")}${f("ziel", "Take-Profit", "optional")}</div>
      <div class="reiter"><button type="button" data-rechner-stop="mit" class="${r.ohneStop ? "" : "aktiv"}">mit Stop-Loss</button>
        <button type="button" data-rechner-stop="ohne" class="${r.ohneStop ? "aktiv" : ""}">${br.spot ? "ohne Stop-Loss" : "ohne Stop-Loss (bis Knock-out)"}</button></div>
      <div class="zwei">${f("einsatz", br.produkt ? "Einsatz € (was die Zertifikate kosten)" : br.spot ? "Einsatz € (was du kaufst)" : "Einsatz € (Marge)", "z. B. 500")}${f("maxverlust", "Max. Verlust €", "z. B. 50")}</div>
      ${br.eigeneWerte ? `<div class="zwei">${f("wartung", "Wartungsmarge %", fZahl.format(HEBEL_WARTUNG))}${f("gebuehr", "Gebühr % je Seite", fZahl.format(HEBEL_GEBUEHR))}</div>
      ${br.key === "future" ? `<div class="zwei"><label>Verfall (optional)<input type="date" data-rechner="verfall" value="${esc(r.verfall || "")}"></label><span></span></div>
      <p class="klein" style="margin:0">Future: mit Laufzeit – vor dem Verfall musst du ihn schließen oder in den nächsten Monat rollen (kostet). Margin und Gebühren stehen bei deiner Börse bzw. deinem Broker.</p>` : ""}
      <p class="klein" style="margin:0">Leer = Vorgabe ${fZahl.format(HEBEL_WARTUNG)} % / ${fZahl.format(HEBEL_GEBUEHR)} %. Die genauen Werte stehen bei deiner Börse (Margin- und Gebührenseite).</p>`
        : br.produkt ? `<details class="legende" ${r.produkt || r.bv || r.preis ? "open" : ""}><summary>Produktdaten und Kosten (aus dem Produktblatt / Broker)</summary>
      <div class="zwei">${f("produkt", "Produkt (WKN/ISIN, optional)", "z. B. aus dem Broker")}${f("preis", "Preis je Zertifikat € (Brief)", "z. B. 8,42")}</div>
      <div class="zwei">${f("bv", "Bezugsverhältnis", "z. B. 0,01")}${f("spread", "Spread € (Brief − Geld)", "z. B. 0,01")}</div>
      <div class="zwei">${f("ordergebuehr", "Ordergebühr € je Order", "z. B. 1")}${f("finanzierung", "Finanzierung % p. a.", "z. B. 5")}</div>
      <div class="zwei">${f("tage", "Haltedauer Tage", "z. B. 10")}<span></span></div>
      <p class="klein" style="margin:0">${br.key === "minifuture" ? "Mini-Future: ohne Laufzeit (anders als ein Future) – du kannst jederzeit zum aktuellen Kurs verkaufen, es gibt keinen Verfall. Knock-out-Schwelle und Basispreis werden täglich um die Finanzierungskosten angepasst." : "Knock-out-Zertifikat (Turbo): Knock-out = Basispreis, der Hebel ändert sich mit dem Kurs."} Preis je Zertifikat reicht – das Bezugsverhältnis rechnet der Rechner dann selbst (auch bei Dollar-Basiswerten).</p></details>`
        : br.spot ? `<p class="klein" style="margin:0">Spot: du kaufst den Basiswert direkt, ohne Hebel und ohne Knock-out. Leer = Vorgabe ${fZahl.format(br.gebuehr)} % Gebühr (Taker, kleinste Stufe, Stand 23.11.2026) – beim Broker prüfen. Kurs und Einsatz in der Währung des Paares eintragen, z. B. BTC/CAD in CAD.</p>`
        : br.anpassbar ? `<div class="zwei">${f("wartung", "Wartungsmarge %", fZahl.format((br.key === "bitunix" && bitunixCoin(r)?.wartung) || br.wartung))}${f("gebuehr", "Gebühr % je Seite", fZahl.format(br.gebuehr))}</div>
      ${br.key === "bitunix" && bitunixCoin(r) ? (() => { const c = bitunixCoin(r); return `<p class="klein" style="margin:0">Bitunix ${c.coin}: höchstens ${c.max}×, Wartungsmarge ${fZahl.format(c.wartung)} % (kleinste Stufe, Stand 16.12.2026), Gebühr-Vorgabe ${fZahl.format(br.gebuehr)} % je Seite. Bei größeren Positionen sinkt der Höchsthebel und die Marge steigt.</p>`; })() : `
      <p class="klein" style="margin:0">Leer = Vorgabe ${fZahl.format(br.wartung)} % / ${fZahl.format(br.gebuehr)} % (kleinste Stufe, Stand 23.11.2026). Den genauen Liquidationspreis zeigt ${esc(br.name.replace(/ \(.*\)$/, "").replace(/^Perp – /, ""))} beim Eröffnen.</p>`}`
        : br.key === "faktor" ? `<p class="klein" style="margin:0">Faktor-Zertifikat: ohne Laufzeit, fester Hebel je Tag (z. B. Faktor 3). Kein klassischer Knock-out – der Rechner zeigt die rechnerische Totalverlust-Grenze ohne Tages-Reset.</p>`
        : br.key === "hyperliquid" ? (() => { const hl = hlCoin(r); return `<p class="klein" style="margin:0">${hl ? `Hyperliquid ${hl.coin}: höchstens ${hl.max}×, Liquidation bei ${fPct.format(rund(50 / hl.max, 2))} % Wartungsmarge (= halbe Anfangsmarge beim höchsten Hebel), Gebühr 0,045 % je Seite (Taker) – Stand 13.12.2026. Den genauen Liquidationspreis zeigt Hyperliquid beim Eröffnen.` : "Hyperliquid: Coin nicht erkannt – Vorgabe 2,5 % Wartungsmarge (wie SOL bis 20×), Gebühr 0,045 % je Seite. Den genauen Liquidationspreis zeigt Hyperliquid beim Eröffnen."}</p>`; })()
        : `<p class="klein" style="margin:0">Vorgabe: Liquidation bei ${fZahl.format(br.wartung)} % Restmarge, Gebühr ${fZahl.format(br.gebuehr)} % je Seite. Den genauen Liquidationspreis zeigt ${esc(br.name.replace(/ \(.*\)$/, "").replace(/^Perp – /, ""))} beim Eröffnen. Andere Werte: „Eigene Werte“ wählen.</p>`}`}
      <label>Einstiegsbedingung (optional)<textarea data-rechner="bedingung" rows="2" placeholder="z. B. erst wenn ein Boden in Sicht ist, nicht im freien Fall · Retracement abwarten">${esc(r.bedingung || "")}</textarea></label>
      <div id="rechner-ergebnis">${hebelErgebnis()}</div>
      <button class="knopf haupt" data-rechner-notiz="1">Als Notiz speichern (mit Chart)</button>
    </section>
    ${br.produkt ? zertFinder() : ""}`;
}

const hebelFeldText = (v) => String(rund(v, v >= 100 ? 2 : v >= 1 ? 4 : 6)).replace(".", ",");
document.addEventListener("input", (ev) => {
  const n = ev.target.dataset?.rechner;
  if (!n) return;
  (ui.rechner ||= {})[n] = ev.target.value;
  if (n === "suche") return vorschlagStarten("rechner", ev.target.value);          // 0.127
  if (n === "hebel") {                      // Schieberegler und Zahlenfeld gleich halten
    document.querySelectorAll('[data-rechner="hebel"]').forEach((el) => { if (el !== ev.target) el.value = ev.target.type === "range" ? String(ev.target.value).replace(".", ",") : String(zahl(ev.target.value) || 1); });
    const w = document.getElementById("hebel-wert"); if (w) w.textContent = hebelAnzeige(ev.target.value);
  }
  const el = document.getElementById("rechner-ergebnis");
  if (el) { el.innerHTML = hebelErgebnis(); uebersetzeDom(el); }     // nur Ergebnis neu, Eingabe behaelt den Fokus
});
document.addEventListener("change", (ev) => {
  if (ev.target.dataset?.rechnerBroker != null) {
    const r = ui.rechner ||= {}, alt = hebelBroker(r); r[alt.spot ? "brokerSpot" : "brokerHebel"] = alt.key; r.broker = ev.target.value;
    const spot = !!hebelBroker(r).spot; r[spot ? "brokerSpot" : "brokerHebel"] = r.broker;       // 0.127: die Liste zeigt Hebel und Spot zusammen
    if ((EIN().rechnerMarkt === "spot") !== spot) { (S.einstellungen ||= {}).rechnerMarkt = spot ? "spot" : "hebel"; sichern(); }
    return zeichnen();
  }
  if (ev.target.dataset?.rechnerWaehrung != null) { (ui.rechner ||= {}).waehrung = ev.target.value; return zeichnen(); }
  if (ev.target.dataset?.rechnerBasis == null) return;
  (ui.rechner ||= {}).basis = ev.target.value; const el = document.getElementById("rechner-ergebnis"); el.innerHTML = hebelErgebnis(); uebersetzeDom(el);
});

/** 0.127 (Meldung 17.12.): Nach dem Wechsel Long/Short Take-Profit und Stop-Loss am Einstieg spiegeln – gleicher Abstand, andere Seite. */
function rechnerSeiten(r) {
  const E = zahl(r.einstieg), vz = r.richtung === "short" ? -1 : 1; if (!(E > 0)) return;
  for (const [f, seite] of [["ziel", vz], ["stop", -vz]]) {
    const v = zahl(r[f]); if (!(v > 0) || seite * (v - E) > 0) continue;      // leer oder schon richtig
    const neu = 2 * E - v; r[f] = neu > 0 ? hebelFeldText(neu) : "";
    if (!(neu > 0) && f === "ziel") meldung("Take-Profit gelöscht: Auf der anderen Seite läge er unter 0. Bitte neu eintragen.");
  }
}
// 0.69: Stop-Loss / Take-Profit im Chart mit dem Finger ziehen - Skala bleibt waehrend des Ziehens fest
let hebelZug = null;
document.addEventListener("pointerdown", (ev) => {
  const svg = ev.target.closest?.("#rechner-ergebnis svg.hebelchart");
  if (!svg || !ui.rechner) return;
  const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse());
  let best = null;
  for (const l of svg.querySelectorAll("line[data-marke]")) {
    const t = l.dataset.marke; if (t !== "Stop-Loss" && t !== "Take-Profit" && t !== "Einstieg") continue;
    const dy = Math.abs(+l.getAttribute("y1") - p.y); if (dy < 14 && (!best || dy < best.dy)) best = { t, dy };
  }
  if (!best) return;
  ui.hebelSkala = { lo: +svg.dataset.lo, hi: +svg.dataset.hi, pad: +svg.dataset.pad };
  hebelZug = { feld: best.t === "Stop-Loss" ? "stop" : best.t === "Einstieg" ? "einstieg" : "ziel", h: +svg.dataset.h };
  ev.preventDefault();
});
document.addEventListener("pointermove", (ev) => {
  if (!hebelZug) return;
  const svg = document.querySelector("#rechner-ergebnis svg.hebelchart"); if (!svg) return;
  const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse()), s = ui.hebelSkala, H = hebelZug.h;
  const v = (s.lo - s.pad) + (H - 10 - p.y) / (H - 20) * (s.hi - s.lo + 2 * s.pad);
  if (!(v > 0)) return;
  // 0.127: beim Ziehen bleiben Take-Profit und Einstieg auf der richtigen Seite
  { const r = ui.rechner, br = hebelBroker(r), vz = !br.spot && r.richtung === "short" ? -1 : 1, E = zahl(r.einstieg), Z = zahl(r.ziel);
    if (!br.option && !br.discount && ((hebelZug.feld === "ziel" && E > 0 && vz * (v - E) <= 0) || (hebelZug.feld === "einstieg" && Z > 0 && vz * (Z - E) > 0 && vz * (Z - v) <= 0))) return ev.preventDefault(); }
  ui.rechner[hebelZug.feld] = hebelFeldText(v);
  if (hebelZug.feld === "stop") ui.rechner.ohneStop = false;
  const f = document.querySelector(`input[data-rechner="${hebelZug.feld}"]`); if (f) f.value = ui.rechner[hebelZug.feld];
  const el = document.getElementById("rechner-ergebnis"); el.innerHTML = hebelErgebnis(); uebersetzeDom(el);
  ev.preventDefault();
}, { passive: false });
document.addEventListener("pointerup", () => {
  if (!hebelZug) return;
  hebelZug = null; ui.hebelSkala = null;
  const el = document.getElementById("rechner-ergebnis"); if (el) { el.innerHTML = hebelErgebnis(); uebersetzeDom(el); }
});

/** 0.68: Basiswert im Hebel-Rechner suchen (wie Watchlist: erst Onvista, dann Yahoo) – der Mensch wählt aus. */
// ------------------------------------------------------------ 0.73: Suche nach Art (Wunsch 22.11.: "Nasdaq" fand nur einen Green Index)
// Yahoo liefert je Treffer quoteType. Dazu feste Listen der wichtigsten Indizes und Rohstoffe (offline, sofort, eindeutig benannt).
const SUCH_ARTEN = [["alle", "Alle"], ["index", "Index"], ["aktie", "Aktie"], ["etf", "ETF"], ["krypto", "Krypto"], ["rohstoff", "Rohstoff"]];
const SUCH_TYP = { INDEX: "index", EQUITY: "aktie", ETF: "etf", MUTUALFUND: "etf", CRYPTOCURRENCY: "krypto", FUTURE: "rohstoff" };
const SUCH_TYP_DE = { index: "Index", aktie: "Aktie", etf: "ETF/Fonds", krypto: "Krypto", rohstoff: "Rohstoff (Future)" };
const FESTE_BASISWERTE = [
  ["^NDX", "Nasdaq 100", "index", "nasdaq 100 ndx us tech 100"], ["^IXIC", "Nasdaq Composite", "index", "nasdaq composite"],
  ["^GSPC", "S&P 500", "index", "s&p 500 sp500 spx"], ["^DJI", "Dow Jones Industrial", "index", "dow jones dji"],
  ["^RUT", "Russell 2000", "index", "russell 2000"], ["^GDAXI", "DAX 40", "index", "dax 40 germany"], ["^MDAXI", "MDAX", "index", "mdax"],
  ["^TECDAX", "TecDAX", "index", "tecdax"], ["^STOXX50E", "Euro Stoxx 50", "index", "euro stoxx 50 eurostoxx"], ["^FTSE", "FTSE 100", "index", "ftse 100 london"],
  ["^N225", "Nikkei 225", "index", "nikkei 225 japan"], ["^HSI", "Hang Seng", "index", "hang seng hongkong"], ["^FCHI", "CAC 40", "index", "cac 40 frankreich"],
  ["^VIX", "VIX (Volatilität)", "index", "vix volatilität angst"],
  ["GC=F", "Gold (Future)", "rohstoff", "gold"], ["SI=F", "Silber (Future)", "rohstoff", "silber silver"], ["BZ=F", "Öl Brent (Future)", "rohstoff", "öl oel brent oil"],
  ["CL=F", "Öl WTI (Future)", "rohstoff", "öl oel wti crude oil"], ["NG=F", "Erdgas (Future)", "rohstoff", "erdgas gas natural"],
  // 0.127 (Wunsch 17.12.): die bekanntesten Coins sofort beim Tippen, ohne Internet
  ["BTC-EUR", "Bitcoin", "krypto", "bitcoin btc"], ["ETH-EUR", "Ethereum", "krypto", "ethereum ether eth"], ["SOL-EUR", "Solana", "krypto", "solana sol"],
  ["XRP-EUR", "XRP (Ripple)", "krypto", "xrp ripple"], ["HYPE32196-USD", "Hyperliquid (HYPE)", "krypto", "hyperliquid hype"],
  ["HG=F", "Kupfer (Future)", "rohstoff", "kupfer copper"], ["PL=F", "Platin (Future)", "rohstoff", "platin platinum"],
];
function festeTreffer(begriff, art) {
  const b = String(begriff || "").toLowerCase().trim();
  if (b.length < 2) return [];
  return FESTE_BASISWERTE.filter(([sym, name, a, w]) => (art === "alle" || art === a) && (w.includes(b) || name.toLowerCase().includes(b) || sym.toLowerCase() === b))
    .map(([symbol, name, a]) => ({ symbol, name, boerse: "", art: "", artDe: SUCH_TYP_DE[a], typ: a }));
}

const onvistaBasen = (l) => l.filter((e) => e.entityType && e.entityType !== "DERIVATIVE" && e.entityType !== "FUND" && e.entityValue)
  .map((e) => ({ typ: e.entityType, wert: String(e.entityValue), name: e.tinyName || e.name || "" }));
async function hebelBasisSuchen() {
  if (!APP) return meldung("Suche gibt es nur in der App.");
  if (netzGesperrt()) return;
  const begriff = String(ui.rechner?.suche || "").trim();
  if (!begriff) return meldung("Erst Name, ISIN oder WKN eintragen.");
  vorschlagStop(); meldung("Suche …");
  const K = begriff.toUpperCase(), kennung = istIsin(K) || istWkn(K);
  const ov = (await onvistaTreffer(kennung ? K : begriff)).slice(0, 5);
  ui.finderBasen = onvistaBasen(ov);
  if (ui.rechner && ui.finderBasen.length && !(ui.rechner.ovBasis && ui.finderBasen.some((b) => b.wert === ui.rechner.ovBasis.wert))) ui.rechner.ovBasis = ui.finderBasen[0];
  const frage = istWkn(K) ? (ov[0]?.name || "") : kennung ? K : begriff;
  const j = frage ? await kursHolen(frage, "suche") : { quotes: [] };
  const art = ui.rechner?.sucheArt || "alle";
  const yahoo = (j?.quotes || []).filter((q) => q.symbol && !/\.TWO$/.test(q.symbol))
    .map((q) => { const typ = SUCH_TYP[q.quoteType] || ""; return { symbol: q.symbol, name: q.longname || q.shortname || q.symbol, boerse: q.exchDisp || q.exchange || "", art: q.typeDisp || "", artDe: SUCH_TYP_DE[typ] || "", typ }; })
    .filter((t) => art === "alle" || t.typ === art)
    .sort((a, b) => (a.typ === "krypto" && b.typ === "krypto" ? (/-EUR$/.test(b.symbol) - /-EUR$/.test(a.symbol)) : 0));
  const fest = festeTreffer(begriff, art), schon = new Set(fest.map((t) => t.symbol));
  ui.rechnerTreffer = [...fest, ...yahoo.filter((t) => !schon.has(t.symbol))].slice(0, 8);
  if (!ui.rechnerTreffer.length) meldung(!j ? "Keine Verbindung." : art === "alle" ? "Nichts gefunden." : "Nichts gefunden – andere Art wählen oder „Alle“.");
  zeichnen();
}
async function hebelBasisWaehlen(i, opt) {
  const t = (ui.rechnerTreffer || [])[i];
  if (!t) return;
  meldung("Lade Kurs …");
  const v = (await kursHolen(t.symbol, "verlauf"))?.chart?.result?.[0];
  const ts = v?.timestamp || [], c = v?.indicators?.quote?.[0]?.close || [];
  const punkte = ts.map((x, n) => [new Date(x * 1000).toISOString().slice(0, 10), c[n]]).filter((p) => p[1] != null);   // 0.70: ganzes Jahr behalten (Zeitraum-Knoepfe)
  const kurs = v?.meta?.regularMarketPrice ?? punkte.at(-1)?.[1];
  // 0.90: Paarwechsel (z. B. XRP/CAD), den Yahoo nicht kennt - altes Paar und alte Waehrung behalten statt alten Kurs in neuer Waehrung
  if (opt?.nurMitKurs && !(kurs > 0)) { opt.zurueck?.(); ui.rechnerTreffer = null; zeichnen(); return meldung("Für dieses Paar gibt es keinen Kurs – das bisherige Paar bleibt."); }
  const r = ui.rechner ||= { richtung: "long" };
  if (t.live) {                                     // 0.127: aus den Vorschlägen gewählt – Onvista-Basiswert erst jetzt holen, nicht bei jedem Buchstaben
    r.suche = t.name; r.ovBasis = null; ui.finderBasen = [];
    if (hebelBroker(r).produkt) ui.finderBasen = onvistaBasen((await onvistaTreffer(String(t.name).replace(/\s*\(.*\)$|\s+(EUR|USD)$/g, ""))).slice(0, 5));
  }
  // 0.127: Take-Profit und Stop-Loss vom vorigen Basiswert passen nicht zum neuen. Nur anderes Waehrungspaar: mit umrechnen.
  if (r.basisFrei?.symbol && r.basisFrei.symbol !== t.symbol) {
    const k = opt?.nurMitKurs && kurs > 0 && +r.kursJetzt > 0 ? kurs / +r.kursJetzt : null;
    for (const f of ["ziel", "stop"]) { const v0 = zahl(r[f]); r[f] = k && v0 > 0 ? hebelFeldText(v0 * k) : ""; }
  }
  r.basisFrei = { name: t.name, symbol: t.symbol, waehrung: v?.meta?.currency || "", punkte }; r.basis = "frei";
  if (!r.waehrung && !EIN().rechnerWaehrung && HEBEL_WAEHRUNGEN.includes(String(v?.meta?.currency || "").toUpperCase())) r.waehrung = String(v.meta.currency).toUpperCase();
  if (kurs > 0) { r.einstieg = hebelFeldText(kurs); r.kursJetzt = kurs; r.kursAktuell = r.einstieg + (v?.meta?.currency ? " " + v.meta.currency : ""); r.kursDatum = heute(); }
  if (!r.titel) r.titel = t.name;
  // passender Onvista-Basiswert fuer den Zertifikate-Finder (gleicher Name zuerst)
  const fb = ui.finderBasen || [], nm = (s) => String(s || "").toLowerCase().split(/[\s(]/)[0];
  const ovb = fb.find((b) => nm(b.name) === nm(t.name)) || fb[0];
  if (ovb && !r.ovBasis) r.ovBasis = ovb;
  ui.rechnerTreffer = null; zeichnen();
  if (hebelZeitraum(r) !== "6m") hebelZeitraumLaden(r);       // gewaehlter laengerer/kuerzerer Zeitraum bleibt
  meldung(kurs > 0 ? "Kurs als Einstieg übernommen." : "Kein Kurs gefunden – Einstieg selbst eintragen.");
}

// 0.85 (Verbesserungs-Loop 3.1): Krypto-Paar waehlbar (z. B. XRP/EUR oder XRP/USD) - Kurs, Chart und Rechner-Waehrung folgen dem Paar
const KRYPTO_PAARE = ["EUR", "USD", "CAD", "CHF", "GBP"];
const hebelKryptoPaar = (sym) => { const m = /^([A-Z0-9]{2,12})-(EUR|USD|CAD|CHF|GBP)$/.exec(String(sym || "")); return m ? [m[1], m[2]] : null; };
document.addEventListener("click", (ev) => {
  const b = ev.target.closest?.("[data-rechner-paar]"), r = ui.rechner;
  if (!b || !r?.basisFrei) return;
  const p = hebelKryptoPaar(r.basisFrei.symbol), q = b.dataset.rechnerPaar;
  if (!p || p[1] === q) return;
  const altW = r.waehrung;
  r.waehrung = HEBEL_WAEHRUNGEN.includes(q) ? q : r.waehrung;
  ui.rechnerTreffer = [{ symbol: p[0] + "-" + q, name: String(r.basisFrei.name || p[0]).replace(/\b(EUR|USD|CAD|CHF|GBP)\b/, q), typ: "krypto" }];
  hebelBasisWaehlen(0, { nurMitKurs: true, zurueck: () => { r.waehrung = altW; } });
});
// 0.85 (Verbesserungs-Loop 3.2): Hebel oder Spot direkt waehlen, die Wahl bleibt fuer neue Rechnungen
document.addEventListener("click", (ev) => {
  const m = ev.target.closest?.("[data-rechner-markt]");
  if (!m) return;
  const r = ui.rechner ||= {}, spot = m.dataset.rechnerMarkt === "spot", br = hebelBroker(r);
  (S.einstellungen ||= {}).rechnerMarkt = spot ? "spot" : "hebel"; sichern();
  if (!!br.spot === spot) return zeichnen();
  r[spot ? "brokerHebel" : "brokerSpot"] = br.key;
  r.broker = r[spot ? "brokerSpot" : "brokerHebel"] || (spot ? "spot_broker" : "zertifikat");
  zeichnen();
});

/** Text fuer die Notiz aus der Rechnung. 0.87 (Bugliste 7): nur Kurse, Prozente und Hebel - keine Beträge und Stückzahlen im Text.
 *  Die stehen im gespeicherten Rechner und folgen dort der Rechner-Währung und „Beträge aus“. */
function hebelNotizText(r, x) {
  const z = (v) => v ? fZahl.format(rund(v, 4)) : "–";
  if (x.discount) return `Discount-Zertifikat${r.produkt ? " · " + r.produkt : ""}${x.verfall ? " · Verfall " + x.verfall : ""}\n` +
    `Basiswert ${z(x.E)} · Cap ${z(x.B)} (${pct(x.bpAbstand)}) · Abschlag ${fPct.format(rund(x.rabatt, 2))} % · Break-even ${z(x.be)} (${pct(x.puffer)})\n` +
    `höchster Ertrag ${pct(x.maxErtrag)}${x.Z ? ` · Take-Profit ${z(x.Z)} → ${pct(x.gewinn)}` : ""}`;
  if (x.option) return `${x.istOption ? "Option" : "Optionsschein"} · ${x.call ? "Call" : "Put"}${r.produkt ? " · " + r.produkt : ""}${x.verfall ? " · Verfall " + x.verfall : ""}\n` +
    `Basiswert ${z(x.E)} · Basispreis ${z(x.B)} (${pct(x.bpAbstand)}) · Break-even am Verfall ${z(x.be)} (${pct(x.beAbstand)})\n` +
    `${x.istOption ? "Prämie je Kontrakt" : "Preis je Schein"} ${z(x.U)}${x.E > 0 && x.mul > 0 ? " (" + antVon(x.U, x.E * x.mul) + " vom Basiswert)" : ""} · höchster Verlust 100 %\n` +
    `${x.Z ? `Take-Profit ${z(x.Z)} → ${pct(x.gewinn)} am Verfall` : "kein Take-Profit"}`;
  return `${x.long ? "Long" : "Short"} · Hebel ${fPct.format(rund(x.H, 2))}×${r.produkt ? " · " + r.produkt : ""}\n` +
    `Einstieg ${z(x.E)} · Knock-out ${z(x.ko)} (${pct(x.koAbstand)})\n` +
    `${x.ohneStop ? "ohne Stop-Loss – Risiko bis zum Knock-out" : `Stop-Loss ${z(x.S)} → ${pct(x.verlust)}`}` +
    ` · Take-Profit ${z(x.Z)}${x.gewinn != null ? ` → ${pct(x.gewinn)}` : ""}` +
    `${x.crv ? "\nChance : Risiko " + fPct.format(x.crv) + " : 1" : ""}${r.bedingung ? "\nEinstiegsbedingung: " + r.bedingung : ""}\n(vereinfachte Rechnung, keine Anlageberatung)`;
}

document.addEventListener("click", (ev) => {
  const t = (s) => ev.target.closest(s);
  let x;
  if (t("[data-rechner-suchen]")) return hebelBasisSuchen();
  if ((x = t("[data-rechner-treffer]"))) { vorschlagStop(); return hebelBasisWaehlen(+x.dataset.rechnerTreffer); }
  if ((x = t("[data-rechner-auf]"))) { ui.rechnerOffen = x.dataset.rechnerAuf === "1"; return zeichnen(); }
  if ((x = t("[data-rechner-suchart]"))) { (ui.rechner ||= {}).sucheArt = x.dataset.rechnerSuchart; if (ui.rechner.suche) return hebelBasisSuchen(); return zeichnen(); }
  if ((x = t("[data-rechner-richtung]"))) {
    const r = ui.rechner ||= {}; ui.finderListe = null;
    if ((r.richtung === "short") !== (x.dataset.rechnerRichtung === "short")) { r.richtung = x.dataset.rechnerRichtung; rechnerSeiten(r); }
    return zeichnen();
  }
  if (t("[data-rechner-ziel-drehen]")) { const r = ui.rechner || {}, E = zahl(r.einstieg), Z = zahl(r.ziel); if (2 * E - Z > 0) r.ziel = hebelFeldText(2 * E - Z); return zeichnen(); }
  if ((x = t("[data-rechner-stop]"))) { (ui.rechner ||= {}).ohneStop = x.dataset.rechnerStop === "ohne"; return zeichnen(); }
  if ((x = t("[data-chart-modell]"))) { chartModellSetzen(x.dataset.chartModell); notizEntwurfMerken(); return zeichnen(); }   // 0.111
  if ((x = t("[data-hebel-zeitraum]"))) {
    const r = hebelChartZiel(x.dataset.zeitraumZiel), n = x.dataset.zeitraumZiel === "notiz" ? (S.notizen || []).find((y) => y.id === ui.notizChartId) : null;
    r.zeitraum = x.dataset.hebelZeitraum; notizEntwurfMerken(); zeichnen(); hebelZeitraumLaden(n ? notizRechner(n) : r); return;
  }
  if ((x = t("[data-rechner-stop-uebernehmen]"))) { (ui.rechner ||= {}).stop = hebelFeldText(+x.dataset.rechnerStopUebernehmen); ui.rechner.ohneStop = false; return zeichnen(); }
  if ((x = t("[data-hebel-bild]"))) {
    const k = x.dataset.hebelBild, n = k === "rechner" ? null : k === "neu" ? ui.notiz : (S.notizen || []).find((y) => y.id === k);
    const txt = document.querySelector('#notiz-form textarea[name="text"]')?.value;
    if (n && txt != null) return hebelBildTeilen(n.rechner, document.querySelector('#notiz-form input[name="titel"]')?.value || n.titel, txt);
    return hebelBildTeilen(n ? n.rechner : ui.rechner, n ? n.titel : (ui.rechner?.titel || ""), n ? n.text : "");
  }
  if ((x = t("[data-rechner-laden]"))) {
    const n = (S.notizen || []).find((y) => y.id === x.dataset.rechnerLaden);
    if (n?.rechner) { ui.rechner = { ...n.rechner }; ui.rechnerOffen = true; ui.notizReiter = "derivate"; ui.notiz = null; zeichnen(); return scrollTo(0, 0); }
  }
  if (t("[data-rechner-notiz]")) {
    const r = hebelRechnen(ui.rechner || {});
    if (!r) return meldung("Erst Einstieg und Hebel eintragen.");
    const z = (v) => v ? fZahl.format(rund(v, 4)) : "–";
    ui.notiz = { bezug: "", produkt: ui.rechner.basisFrei?.symbol ? { bezug: "t:" + ui.rechner.basisFrei.symbol, name: ui.rechner.basisFrei.name } : null, rechner: { ...ui.rechner, gespeichertAm: new Date().toISOString() }, titel: ui.rechner.titel || `Hebel ${r.long ? "Long" : "Short"} ${z(r.E)}`, text: hebelNotizText(ui.rechner, r) };
    zeichnen(); return scrollTo(0, 0);
  }
});

// ------------------------------------------------------------ 0.69: Analyse als Bild (PNG) teilen
/** SVG mit aufgeloesten Farben (CSS-Variablen) fuer das Bild. */
function svgMitFarben(svg) {
  const cs = getComputedStyle(document.documentElement);
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  return new XMLSerializer().serializeToString(svg).replace(/var\((--[a-z-]+)\)/g, (_, v) => cs.getPropertyValue(v).trim() || "#888");
}
async function hebelBildTeilen(r, titel, text) {
  const x = r && hebelRechnen(r);
  if (!x) return meldung("Erst Einstieg und Hebel eintragen.");
  try {
    const cs = getComputedStyle(document.documentElement), farbe = (v, s) => cs.getPropertyValue(v).trim() || s;
    const hg = farbe("--grund", "#ffffff"), tx = farbe("--text", "#111111"), leise = farbe("--leise", "#666666");
    const box = document.createElement("div"); box.innerHTML = hebelChart(r); const svg = box.querySelector("svg");
    const W = 1080, P = 48, bild = new Image();
    const vb = svg.viewBox.baseVal, chartH = Math.round((W - 2 * P) * vb.height / vb.width);
    svg.setAttribute("width", W - 2 * P); svg.setAttribute("height", chartH);
    await new Promise((ok, nein) => { bild.onload = ok; bild.onerror = nein; bild.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgMitFarben(svg)); });
    const kacheln = hebelKacheln(x).map(([t, w, u]) => [tr(t), tr(w), tr(u)]);
    const c = document.createElement("canvas"), g = c.getContext("2d");
    // Text auf Breite kuerzen bzw. umbrechen (Messung mit der echten Schrift)
    const kurz = (t, w, font) => { g.font = font; t = String(t); if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; };
    const umbruch = (t, w, font) => { g.font = font; const aus = []; let z = ""; for (const wort of String(t).split(" ")) { const n = z ? z + " " + wort : wort; if (g.measureText(n).width > w && z) { aus.push(z); z = wort; } else z = n; } if (z) aus.push(z); return aus; };
    const FN = "22px sans-serif", FB = "24px sans-serif", breit = W - 2 * P;
    const notiz = String(text || "").split("\n").filter((z) => z && !/^Einstiegsbedingung:|^Entry condition:/.test(z)).flatMap((z) => umbruch(z, breit, FN)).slice(0, 18);
    const bed = r.bedingung ? umbruch(String(r.bedingung), breit, FB).slice(0, 4) : [];
    const zeilenH = 30, kH = Math.ceil(kacheln.length / 2) * 96, nH = (notiz.length + (bed.length ? bed.length + 1 : 0)) * zeilenH;
    c.width = W; c.height = P + 70 + chartH + 30 + kH + (nH ? nH + 40 : 0) + 90;
    g.fillStyle = hg; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = tx; g.fillText(kurz(titel || tr("Hebel-Rechner"), breit, "bold 40px sans-serif"), P, P + 30);
    g.fillStyle = leise;
    g.fillText(kurz(`${tr(x.discount ? "Discount" : x.option ? (x.call ? "Call" : "Put") : x.long ? "Long" : "Short")} · ${tr(hebelBroker(r).name).replace(/ \(.*\)$/, "")}${r.produkt ? " · " + r.produkt : ""} · ${new Date().toLocaleString(LOC_DATUM(), { dateStyle: "short", timeStyle: "short" })}`, breit, "24px sans-serif"), P, P + 64);
    let yy = P + 84; g.drawImage(bild, P, yy, W - 2 * P, chartH); yy += chartH + 30;
    const sp = (W - 2 * P) / 2;
    kacheln.forEach(([t, w, u], i) => {
      const xx = P + (i % 2) * sp, y0 = yy + Math.floor(i / 2) * 96;
      g.fillStyle = leise; g.fillText(kurz(t, sp - 16, "22px sans-serif"), xx, y0 + 22);
      g.fillStyle = tx; g.fillText(kurz(w, sp - 16, "bold 30px sans-serif"), xx, y0 + 56);
      g.fillStyle = leise; g.fillText(kurz(u, sp - 16, "19px sans-serif"), xx, y0 + 82);
    });
    yy += kH + 20;
    if (bed.length) { g.fillStyle = tx; g.font = "bold 24px sans-serif"; g.fillText(tr("Einstiegsbedingung:"), P, yy + 22); yy += zeilenH; g.font = FB; for (const z of bed) { g.fillText(z, P, yy + 22); yy += zeilenH; } }
    g.fillStyle = tx; g.font = FN; for (const z of notiz) { g.fillText(z, P, yy + 22); yy += zeilenH; }
    g.fillStyle = leise; g.font = "20px sans-serif"; g.fillText(tr("Depot-Kompass · vereinfachte Rechnung · keine Anlageberatung"), P, c.height - 36);
    const b64 = c.toDataURL("image/png").split(",")[1];
    const name = `depot-kompass-${String(titel || "analyse").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "analyse"}-${heute()}.png`;
    bildNotizAnbieten(name, b64, titel || tr("Hebel-Rechner"));
    if (APP && APP.teilen) {
      // 0.70: Bild zusaetzlich in „Bilder/Depot-Kompass“ speichern (manche Android-Systeme haben kein „In Dateien speichern“ im Teilen-Menue)
      const gespeichert = APP.bildSpeichern ? APP.bildSpeichern(name, b64) : false;
      if (!APP.teilen(name, "image/png", b64, true)) meldung(gespeichert ? "Teilen ging nicht – Bild liegt in Bilder › Depot-Kompass." : "Teilen ging nicht.");
      else if (gespeichert) meldung("Bild gespeichert: Bilder › Depot-Kompass");
      return;
    }
    const a = document.createElement("a"); a.href = "data:image/png;base64," + b64; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    window.__letztesBild = { name, laenge: b64.length };
  } catch (e) { meldung("Bild ging nicht: " + (e?.message || e)); }
}

// ------------------------------------------------------------ 0.69: Zertifikate-Finder (echte Produktdaten von Onvista)
// Onvista-Derivatefinder (api.onvista.de/api/v1/derivatives/finder/configuration_query), Broker-IDs aus dessen
// Filterliste (Stand 21.11.2026). Nur auf Knopfdruck, Ergebnis 10 Minuten zwischengespeichert (Onvista nicht ueberlasten).
const FINDER_BROKER = [["", "alle Broker"], ["8260", "Trade Republic"], ["8458", "Scalable Capital"], ["8460", "Smartbroker+"], ["8", "comdirect"], ["2", "Consorsbank"],
  ["4", "ING"], ["8261", "DKB"], ["3", "flatex"], ["243", "DEGIRO"], ["5", "DB maxblue"], ["6", "S Broker"], ["8461", "1822direkt"], ["8689", "justTRADE"],
  ["298", "tradegate.direct"], ["166", "Traders Place"], ["266", "Joe Broker"], ["8459", "Finanzen invest"], ["7", "Targobank"]];
const finderCache = {};
function finderAnfrage(r) {
  const H0 = zahl(r.finderHebel) || zahl(r.hebel), H = H0 > 0 && H0 < 1.01 ? 1.01 : H0, sp = zahl(r.finderSpanne) > 0 ? zahl(r.finderSpanne) : 0.1;   // 0.84: mind. 1,01
  if (!(H >= 1)) return null;
  const p = [["entitySubType", "KNOCKOUT_CERTIFICATE"], ["idExerciseRight", r.richtung === "short" ? "1" : "2"],
    ["gearingAskRange", `${rund(Math.max(1.01, H - sp), 3)};${rund(Math.max(H + sp, 1.01 + sp), 3)}`], ["feature", r.broker === "minifuture" ? "STOP_LOSS" : "STANDARD"]];
  if (r.finderBroker) p.push(["brokerId", r.finderBroker]);
  return { H, sp, q: p.map(([k, v]) => k + "=" + v).join("&") + "&" };
}
function zertFinder() {
  const r = ui.rechner || {}, a = finderAnfrage(r), liste = ui.finderListe;
  const f = (n, t, ph) => `<label>${t}<input data-rechner="${n}" inputmode="decimal" value="${esc(r[n] || "")}" placeholder="${ph}"></label>`;
  return `<section class="karte formular" id="zertfinder">
    <b>🔍 Passende Zertifikate finden</b>
    <p class="klein" style="margin:0"><span>${r.broker === "minifuture" ? "Sucht echte Mini-Futures (Knock-out mit Stop-Loss-Schwelle) bei Onvista" : "Sucht echte Knock-out-Zertifikate (Turbos) bei Onvista"}</span> · <b>${r.richtung === "short" ? "Short" : "Long"}</b> · <span>mit deinem Hebel ± Spanne und beim gewählten Broker handelbar. Danach WKN beim Broker eingeben.</span></p>
    <label>Broker<select data-finder-broker>${FINDER_BROKER.map(([id, n]) => `<option value="${id}" ${String(r.finderBroker || "") === id ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
    <div class="zwei">${f("finderHebel", "Wunsch-Hebel", r.hebel || "z. B. 3")}${f("finderSpanne", "Spanne ±", "0,1")}</div>
    ${(ui.finderBasen || []).length ? `<label>Basiswert bei Onvista<select data-finder-basis>${ui.finderBasen.map((b, i) => `<option value="${i}" ${r.ovBasis && r.ovBasis.wert === b.wert ? "selected" : ""}>${esc(b.name)} (${esc(b.typ)})</option>`).join("")}</select></label>`
      : r.ovBasis ? `<p class="klein" style="margin:0"><span>Basiswert bei Onvista:</span> <b>${esc(r.ovBasis.name)}</b></p>` : `<p class="klein" style="margin:0">Erst oben den Basiswert suchen.</p>`}
    <button class="knopf haupt" type="button" data-finder-suchen="1" ${a && r.ovBasis ? "" : "disabled"}>🔍 Zertifikate suchen</button>
    ${liste ? liste.fehler ? `<p class="warn-t klein">${esc(liste.fehler)}</p>` : `
      <p style="margin:0" data-finder-kopf>🏦 <b>${esc(FINDER_BROKER.find(([id]) => id === String(r.finderBroker || ""))?.[1] || "alle Broker")}</b></p>
      <p class="klein" style="margin:0">${liste.gesamt} Treffer bei Onvista, die ${liste.l.length} mit dem Hebel am nächsten an ${fZahl.format(liste.H)}× · Stand ${esc(liste.zeit)}</p>
      <div class="liste">${liste.l.map((p, i) => `<div class="zeile" style="grid-template-columns:1fr auto;gap:6px">
        <span style="min-width:0"><span class="titel">${esc(p.wkn)} · ${esc(p.emittent)}</span>
          <span class="unter">Hebel ${fPct.format(p.hebel)}× · KO ${fZahl.format(p.ko)}${p.bp && Math.abs(p.bp - p.ko) > 1e-9 ? " · Basispreis " + fZahl.format(p.bp) : ""} · BV ${fZahl.format(p.bv)}</span>
          <span class="unter">Geld ${p.geld != null ? fEur.format(p.geld) : "–"} · Brief ${p.brief != null ? fEur.format(p.brief) : "–"}${p.spreadPct != null ? " · Spread " + fPct.format(p.spreadPct) + " %" : ""} · ${p.openEnd ? "Open End" : p.laufzeit ? "bis " + esc(datum(p.laufzeit)) : ""}${p.quanto ? " · währungsgesichert" : ""}</span>
          <span class="unter">${esc(p.isin)}</span></span>
        <span style="display:grid;gap:4px"><button class="knopf klein" type="button" data-finder-nehmen="${i}">übernehmen</button><button class="knopf klein" type="button" data-finder-kopieren="${i}">WKN kopieren</button>${p.url ? `<a class="knopf klein" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" style="text-align:center;text-decoration:none;color:inherit">Onvista ↗</a>` : ""}</span></div>`).join("") || `<p class="klein">Nichts in dieser Spanne – Spanne vergrößern oder „alle Broker“.</p>`}</div>` : ""}
    <p class="klein" style="margin:0">Daten von Onvista, ohne Gewähr. Ob dein Broker das Produkt gerade handelt, siehst du dort nach Eingabe der WKN. Keine Anlageberatung.</p>
  </section>`;
}
async function finderSuchen() {
  const r = ui.rechner || {}, a = finderAnfrage(r);
  if (!a || !r.ovBasis) return meldung("Erst Basiswert und Hebel eintragen.");
  if (!APP?.onvistaFinder) return meldung("Der Zertifikate-Finder braucht die App ab Version 0.69.");
  if (netzGesperrt()) return;
  const key = [r.ovBasis.typ, r.ovBasis.wert, a.q].join("|"), alt = finderCache[key];
  let j = alt && Date.now() - alt.t < 600000 ? alt.j : null;
  if (!j) {
    meldung("Suche Zertifikate …");
    j = await new Promise((ok) => { const id = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, ""); kursWarten[id] = ok; APP.onvistaFinder(r.ovBasis.typ, r.ovBasis.wert, a.q, id); setTimeout(() => window.kursAntwort(id, ""), 25000); });
    if (j && Array.isArray(j.list)) finderCache[key] = { t: Date.now(), j };
  }
  if (!j || !Array.isArray(j.list)) { ui.finderListe = { fehler: "Keine Antwort von Onvista – später noch einmal versuchen." }; return zeichnen(); }
  const l = j.list.map((e) => ({
    wkn: e.instrument?.wkn || "", isin: e.instrument?.isin || "",
    // 0.84 (Verbesserungs-Loop 2.1): Datenblatt bei Onvista - nur echte onvista.de-Adressen
    url: /^https:\/\/www\.onvista\.de\/[A-Za-z0-9\/._-]{1,200}$/.test(e.instrument?.urls?.WEBSITE || "") ? e.instrument.urls.WEBSITE : "", emittent: e.issuer?.name || "", hebel: +e.gearingAsk || 0, ko: +e.knockOutAbs || 0, bp: +e.strikeAbs || 0,
    bv: +e.coverRatio || 0, geld: e.quote?.bid ?? null, brief: e.quote?.ask ?? null, openEnd: !!e.openEnded, laufzeit: (e.dateMaturity || "").slice(0, 10), quanto: !!e.quanto,
    spreadPct: e.quote?.ask > 0 && e.quote?.bid > 0 ? (e.quote.ask - e.quote.bid) / e.quote.ask * 100 : null,
  })).filter((p) => p.wkn && p.hebel > 0 && p.ko > 0).sort((p, q) => Math.abs(p.hebel - a.H) - Math.abs(q.hebel - a.H) || (p.spreadPct ?? 99) - (q.spreadPct ?? 99)).slice(0, 12);
  ui.finderListe = { l, gesamt: j.total ?? l.length, H: a.H, zeit: new Date().toLocaleTimeString(LOC_DATUM(), { hour: "2-digit", minute: "2-digit" }) };
  meldung(l.length ? `${l.length} passende Zertifikate.` : "Nichts gefunden.");
  zeichnen();
}
document.addEventListener("change", (ev) => {
  if (ev.target.dataset?.finderBroker != null) { (ui.rechner ||= {}).finderBroker = ev.target.value; ui.finderListe = null; return zeichnen(); }
  if (ev.target.dataset?.finderBasis != null) { (ui.rechner ||= {}).ovBasis = (ui.finderBasen || [])[+ev.target.value] || null; ui.finderListe = null; return zeichnen(); }
});
document.addEventListener("click", (ev) => {
  const t = (s) => ev.target.closest(s);
  let x;
  if (t("[data-finder-suchen]")) return finderSuchen();
  if ((x = t("[data-finder-nehmen]"))) {
    const p = ui.finderListe?.l?.[+x.dataset.finderNehmen], r = ui.rechner; if (!p || !r) return;
    Object.assign(r, { produkt: p.wkn, koFix: hebelFeldText(p.ko), basispreis: hebelFeldText(p.bp || p.ko), hebel: "", bv: "", preis: p.brief != null ? String(p.brief).replace(".", ",") : "",
      spread: p.brief != null && p.geld != null ? String(rund(p.brief - p.geld, 4)).replace(".", ",") : "" });
    meldung(`${p.wkn} übernommen – Hebel, Knock-out und Preis kommen jetzt aus dem Produkt.`); zeichnen(); return scrollTo(0, 0);
  }
  if ((x = t("[data-finder-kopieren]"))) {
    const p = ui.finderListe?.l?.[+x.dataset.finderKopieren]; if (!p) return;
    if (APP && APP.kopieren) APP.kopieren(p.wkn); else navigator.clipboard?.writeText(p.wkn).catch(() => {});
    meldung(`WKN ${p.wkn} kopiert – beim Broker in die Suche einfügen.`);
  }
});

// ------------------------------------------------------------ Eigene News-Quellen (0.17)
// Jeder liest anders: Regionalzeitung, Branchenblatt, Blog ... als RSS/Atom-Feed.
function newsQuellenKarte() {
  const e = S.einstellungen ||= {}, l = e.newsQuellen || [];
  const sch = (attr, an, titel, unter) => `<label class="zeile" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer">
      <span style="min-width:0"><span class="titel">${titel}</span><span class="unter">${unter}</span></span>
      <input type="checkbox" ${attr} ${an ? "checked" : ""} style="width:24px;height:24px"></label>`;
  return `
    <h2>Quellen</h2>
    <section class="karte liste">
      ${sch('data-newsquelle-std="newsGoogle"', e.newsGoogle !== false, "Google News", "deutsch · sucht nach deinen Werten")}
      ${sch('data-newsquelle-std="newsYahoo"', e.newsYahoo !== false, "Yahoo Finance", "englisch · sucht nach deinen Werten")}
      ${l.map((q) => `<div class="zeile" style="grid-template-columns:minmax(0,1fr) auto auto;gap:8px">
        <span style="min-width:0"><span class="titel">${esc(q.name)}</span><span class="unter" style="overflow-wrap:anywhere">${q.alle ? "alle Meldungen" : "nur zu meinen Werten"} · ${esc(q.url)}</span></span>
        <input type="checkbox" data-newsquelle-an="${esc(q.id)}" ${q.an !== false ? "checked" : ""} style="width:24px;height:24px" aria-label="an/aus">
        <button class="knopf klein" data-newsquelle-weg="${esc(q.id)}" aria-label="entfernen">✕</button></div>`).join("")}
    </section>
    <form class="karte formular" id="newsquelle-form">
      <b>Eigene Quelle hinzufügen (RSS/Atom-Feed)</b>
      <label>Name<input name="name" required maxlength="40" placeholder="z. B. Regionalzeitung"></label>
      <label>Feed-Adresse (https://…)<input name="url" required type="url" inputmode="url" placeholder="https://…/rss"></label>
      <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="alle" style="width:22px;height:22px"> alle Meldungen (nicht nur zu meinen Werten)</label>
      <button class="knopf" type="submit">Hinzufügen</button>
      <p class="klein" style="margin:0">Tipp: Viele Zeitungen haben unten auf der Seite „RSS“. Nur https-Adressen.</p>
    </form>`;
}

document.addEventListener("change", (ev) => {
  const e = S.einstellungen ||= {}, t = ev.target;
  if (t.dataset?.newsquelleStd) { e[t.dataset.newsquelleStd] = t.checked; sichern(); return; }
  if (t.dataset?.newsquelleAn) { const q = (e.newsQuellen || []).find((x) => x.id === t.dataset.newsquelleAn); if (q) { q.an = t.checked; sichern(); } }
});
document.addEventListener("click", (ev) => {
  const x = ev.target.closest("[data-newsquelle-weg]");
  if (!x) return;
  const e = S.einstellungen ||= {};
  e.newsQuellen = (e.newsQuellen || []).filter((q) => q.id !== x.dataset.newsquelleWeg); sichern(); zeichnen();
});
document.addEventListener("submit", (ev) => {
  if (ev.target.id !== "newsquelle-form") return;
  ev.preventDefault();
  const f = new FormData(ev.target), url = String(f.get("url") || "").trim();
  if (!/^https:\/\/[^\s]+$/i.test(url)) return meldung("Bitte eine https://-Adresse eintragen.");
  const e = S.einstellungen ||= {};
  (e.newsQuellen ||= []).push({ id: neueId("q"), name: String(f.get("name") || "").trim().slice(0, 40), url, alle: !!f.get("alle"), an: true });
  sichern(); meldung("Quelle hinzugefügt – „News laden“ holt sie mit."); zeichnen();
});

/** 0.63 (Sicherheit): Mindestanforderung an Passwoerter fuer Sicherungen/Exporte - Buchstaben + Ziffern (oder sehr lang),
 *  mindestens 6 verschiedene Zeichen, keine reinen Wiederholungen/Folgen. */
function passwortStark(p) {
  p = String(p || "");
  if (new Set(p).size < 6) return false;
  if (/^(.+)\1+$/.test(p)) return false;                                  // abcabcabc
  if (/0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf/i.test(p) && p.length < 20) return false;
  return (/[a-zäöüß]/i.test(p) && /\d/.test(p)) || p.length >= 20;
}

/** 0.124 (Wunsch 16.12.): 32 zufällige Zeichen aus 31 (ohne i, l, o, 0, 1) = rund 158 Bit; in Vierergruppen zum Abschreiben. */
function passwortErzeugen() {
  const z = "abcdefghjkmnpqrstuvwxyz23456789", aus = [];
  while (aus.length < 32) for (const b of crypto.getRandomValues(new Uint8Array(64))) if (b < 248 && aus.length < 32) aus.push(z[b % 31]);   // 248 = 8 × 31: jedes Zeichen gleich wahrscheinlich
  return aus.join("").match(/.{4}/g).join("-");
}
document.addEventListener("click", (ev) => {
  const k = ev.target.closest?.("[data-pw-neu]"); if (!k) return;
  const form = k.closest("form"), p = passwortErzeugen();
  for (const n of form.querySelectorAll('[name="pw"],[name="pw1"],[name="pw2"]')) { n.value = p; n.type = "text"; }
  const h = form.querySelector("[data-pw-hinweis]"); if (h) h.hidden = false;
});

// ------------------------------------------------------------ Beta: Version + Fehler melden
const appVersion = () => (APP && APP.version ? APP.version() : "") || "Test";
// 0.69/0.70 (Vorgabe 21.11.): Kontakt nur noch ueber ein Discord-Ticket (Scam-Schutz) - keine E-Mail mehr in der App
const DISCORD = "https://discord.gg/wFvFpeKpm";

/** 0.76: Warnung vor Betrügern (Seed-Phrase, falscher Support) – in „Fehler melden“ und „Sicherheit“. */
function betrugHinweis() {
  return `
    <section class="karte" style="border:2px solid var(--minus)">
      <p style="margin-top:0"><b class="minus-t">⚠️ Vorsicht vor Betrügern</b></p>
      <ul class="klein" style="padding-left:18px;margin-bottom:6px">
        <li>Niemand vom Depot-Kompass-Team fragt dich jemals nach deiner Seed-Phrase (Wiederherstellungs-Wörter), Passwörtern, PIN, Zwei-Faktor-Codes oder Ausweisfotos.</li>
        <li>Unser Team schreibt dich nie von sich aus an – nicht per Direktnachricht, Mail, Telefon oder SMS.</li>
        <li>Kontakt gibt es nur über unseren Discord-Server (Ticket). Wer dich anders anschreibt und sich als Team ausgibt, ist ein Betrüger.</li>
      </ul>
      <p class="klein" style="margin-bottom:0">Die App braucht keine Zugangsdaten zu Broker oder Wallet – passt auf eure Daten auf!</p>
    </section>`;
}

function feedbackSeite() {
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>Fehler melden (Alpha)</span></h2>
    <section class="karte">
      <p style="margin-top:0">Danke fürs Testen! Du hast <b>Version ${esc(appVersion())}</b>.</p>
      <p>Diese App ist in der <b>Alpha-Phase</b>. Sollte dir ein Fehler auffallen oder sonst etwas: öffne auf unserem Discord ein Ticket – dort antwortet nur das Team.</p>
      <a class="knopf haupt" href="${DISCORD}" style="display:block;text-align:center;text-decoration:none;overflow-wrap:anywhere;white-space:normal">💬 Discord-Ticket öffnen<br><span class="klein" style="overflow-wrap:anywhere">discord.gg/wFvFpeKpm</span></a>
      <p><b>Bitte schicke:</b></p>
      <ul class="klein" style="padding-left:18px">
        <li>die Versionsnummer (steht oben),</li>
        <li>was du gemacht hast und was passiert ist – Schritt für Schritt,</li>
        <li>einen Screenshot: vorher oben das Auge antippen (Beträge aus) und unter ⚙️ → Sicherheit den Bildschirmschutz kurz ausschalten,</li>
        <li>bei Import-Problemen: welcher Broker und welche Export-Art (z. B. „Kraken-App → Aktivitäten“).</li>
      </ul>
      <p><b>Bitte NICHT schicken:</b></p>
      <ul class="klein" style="padding-left:18px">
        <li>deine CSV-Dateien, Kontoauszüge oder Sicherungen,</li>
        <li>Screenshots mit Beträgen, Stückzahlen oder Kontonummern,</li>
        <li>PIN, Sicherungs-Passwort oder API-Schlüssel,</li>
        <li>deine Seed-Phrase (Wiederherstellungs-Wörter) – niemals, an niemanden.</li>
      </ul>
      <p class="klein" style="margin-bottom:0">Die App selbst sendet nichts – es gibt keine Fehlerberichte im Hintergrund.</p>
    </section>${betrugHinweis()}`;
}

// ------------------------------------------------------------ KI-Chat: Reiter, Beispiele, Verlauf (ab 0.46)
document.addEventListener("click", (ev) => {
  const t = (s) => ev.target.closest(s);
  let x;
  if ((x = t("[data-ki-reiter]"))) { ui.kiReiter = x.dataset.kiReiter; return zeichnen(); }
  if ((x = t("[data-ki-beispiel]"))) {
    const r = x.dataset.kiBeispiel; ui.kiRichtung = r; ui.kiChatId = null; ui.kiReiter = "chat";
    if (KI_EINZEL.has(r) && !kiSicht().liste.some((p) => p.id === ui.kiWert))
      ui.kiWert = ([...kiSicht().liste].sort((a, b) => b.wert - a.wert).find((p) => (p.inst.art || "Aktie") === "Aktie") || {}).id;
    zeichnen(); return scrollTo(0, 0);
  }
  if ((x = t("[data-ki-schnell]"))) { ui.kiRichtung = "frei"; ui.kiFrage = tr(KI_SCHNELL[+x.dataset.kiSchnell] || ""); ui.kiChatId = null; ui.kiReiter = "chat"; zeichnen(); return scrollTo(0, 0); }
  if ((x = t("[data-ki-chat]"))) { ui.kiChatId = x.dataset.kiChat; ui.kiReiter = "chat"; zeichnen(); return scrollTo(0, 0); }
  if ((x = t("[data-ki-chat-weg]"))) {
    if (!confirm("Dieses Gespräch löschen?")) return;
    S.kiChats = kiChats().filter((c) => c.id !== x.dataset.kiChatWeg); if (ui.kiChatId === x.dataset.kiChatWeg) ui.kiChatId = null;
    sichern(); return zeichnen();
  }
});
document.addEventListener("input", (ev) => { if (ev.target.id === "ki-rueck") ui.kiRueck = ev.target.value; });

// ------------------------------------------------------------ Benachrichtigungen (ab 0.46, nur online, ab Werk aus)
// Android prueft alle paar Stunden im Hintergrund (Java: Wachter). Uebergeben werden nur Namen, Ticker und Termine -
// verschluesselt im App-Speicher. Keine Betraege, Stueckzahlen oder Konten.
const HINWEIS_STD = { an: false, kurse: true, schwelle: 5, earnings: true, ergebnisse: true, news: false, marken: true, stunden: 12, schwelleLauf: 0,
  newsMax: 3, newsUmfang: "portfolio", adhoc: true, newsMinuten: 60 };   // 0.85: Schlagzeilen hoechstens newsMax je Pruefung, Rest als Sammel-Meldung
// 0.85 (Verbesserungs-Loop 4.4): Ad-hoc-Meldungen je Wert abonnieren (Namen in S.einstellungen.adhocAbo)
const ADHOC_RE = /ad[- ]?hoc|insiderinformation|inside information/i;
/** 0.90 (F6): Ad-hoc-Suchen je Sprache - Deutsch immer, bei Englisch zusaetzlich englische Quellen. */
function adhocSuchen(begriff) {
  const l = [["hl=de&gl=DE&ceid=DE:de", `"${begriff}" (ad-hoc OR "ad hoc" OR Insiderinformation)`]];
  if (typeof sprache === "function" && sprache() === "en") l.push(["hl=en-US&gl=US&ceid=US:en", `"${begriff}" ("ad hoc" OR "inside information")`]);
  return l;
}
const adhocAbo = () => new Set(EIN().adhocAbo || []);
const hinweise = () => ({ ...HINWEIS_STD, ...(EIN().hinweise || {}) });
// 0.102 (Wunsch 10.12.): Pruefen ab 1 Minute statt ab 1 Stunde. Alte Einstellung "stunden" gilt weiter, bis man neu waehlt.
// Unter 15 Min. plant die App jede Pruefung einzeln (Android-Minimum fuer Wiederholungen = 15 Min.).
const PRUEF_MINUTEN = [1, 5, 15, 30, 45, 60, 180, 360, 720, 1440];
const NEWS_MINUTEN = [15, 30, 60, 180, 360, 720];
const pruefMinuten = (h = hinweise()) => Math.max(1, Math.min(1440, +h.minuten || (+h.stunden || 12) * 60));
const minutenText = (m) => m < 60 ? `${m} Min.` : m === 60 ? "1 Std." : `${m / 60} Std.`;
const minutenOptionen = (werte, wahl) => werte.map((w) => `<option value="${w}" ${+wahl === w ? "selected" : ""}>${minutenText(w)}</option>`).join("");
// Grobe Datenmenge je Pruefung (gemessen 10.12.2026): Kurs-Abfrage ca. 2 KB je Wert, Schlagzeilen-Suche ca. 130 KB je Wert.
function datenSchaetzung(h = hinweise()) {
  const n = Math.max(1, wachterWerte().length), m = pruefMinuten(h), nm = Math.max(m, +h.newsMinuten || 60);
  const kurse = n * 2 * (1440 / m) / 1024, news = h.news ? n * 130 * (1440 / nm) / 1024 : 0;
  return { n, kurse, news };
}
function pruefHinweis(h = hinweise()) {
  const m = pruefMinuten(h);
  if (m > 5) return m < 60 ? `<p class="klein" style="margin:0">Häufiges Prüfen braucht etwas mehr Akku und Daten.</p>` : "";
  const d = datenSchaetzung(h), mb = (x) => fZahl.format(rund(x, x < 10 ? 1 : 0));
  return `<p class="klein warn-t" style="margin:0">⚠️ Alle ${minutenText(m)} prüfen kann <b>sehr viel Datenvolumen</b> und Akku verbrauchen – grob ${mb(d.kurse)} MB am Tag für ${d.n} Werte${d.news ? `, dazu ${mb(d.news)} MB für Schlagzeilen` : ""}. Die kostenlosen Datenquellen können bei so häufigem Abruf zeitweise sperren; API-Schlüssel müssten dafür eventuell auf einen kostenpflichtigen Tarif umgestellt werden. Android kann einzelne Prüfungen im Stromsparmodus verschieben.</p>`;
}

/** Alle Werte aus allen Depots (mit Bestand) und der Watchlist - Name, Ticker, kommende Earnings - plus (0.62) alle
 *  eingeschalteten Alarme mit Yahoo-Ticker oder (0.91) ISIN als "marken": { id, name, art: unter|ueber|zone|prozent, wert, von, bis, prozent, basis, text }. */
/** Datum (JJJJ-MM-TT) vor n Tagen. */
function vorTagen(n) { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

function wachterWerte() {
  const m = new Map(), offen = D;
  try {
    for (const d of Object.values(S.depots || {})) {
      if (d.rolle === "beobachtet") continue;   // 0.87: Feld heisst rolle (Bugliste 4)
      D = d;
      for (const p of positionen().liste) {
        const i = p.inst || {};
        if (!i.ticker && !(i.termine?.earnings || []).length) continue;
        m.set(i.ticker || p.name, { name: p.name, ticker: i.ticker || "", earnings: [...new Set([...(i.termine?.earningsGewesen || []), ...(i.termine?.earnings || [])].filter((x) => x >= vorTagen(4)))].sort().slice(0, 6),
          suche: typeof newsBegriff === "function" ? newsBegriff(p.name) : p.name, news: !["ETF", "Fonds"].includes(i.art), marken: [] });
      }
    }
  } finally { D = offen; }
  for (const w of S.watchlist || []) if (w.ticker && !w.kursHand && !m.has(w.ticker))
    m.set(w.ticker, { name: w.name, ticker: w.ticker, suche: newsBegriff(w.name), news: hinweise().newsUmfang === "alle", marken: [],
      earnings: [...new Set([...(w.termine?.earningsGewesen || []), ...(w.termine?.earnings || [])].filter((x) => x >= vorTagen(4)))].sort().slice(0, 6) });
  for (const a of alarme()) {
    if (a.an === false) continue;
    const w = alarmWert(a.bezug);
    if (!w || !w.kennung) continue;
    const e = m.get(w.kennung) || { name: w.name, ticker: w.ticker, earnings: [], suche: newsBegriff(w.name), news: false, marken: [] };
    if (w.isin && !e.isin) { e.isin = w.isin; e.oart = w.oart; }
    const mk = { id: a.id, name: a.name, art: a.art, wert: a.wert, von: a.von, bis: a.bis, prozent: a.prozent, basis: a.basis, text: tr(alarmBedingung(a, true)),
      ziel: a.ziel, start: a.start, feinAb: a.feinAb, grob: a.grob, fein: a.fein };   // 0.107: Stufen-Alarm
    if (alarmUsd(a)) mk.waehrung = "USD";   // 0.111: Waechter rechnet Euro-Kurs in $ um
    { const s = typeof alarmAnsage === "function" ? alarmAnsage(a, alarmBasis(a.bezug)) : ""; if (s) mk.ansage = s; }   // 0.141: „Bitcoin steigt“ nach dem Ton
    { const t = alarmTonFuer(a, w.kennung); if (t) mk.ton = t; }   // 0.139: eigener Ton, Take-Profit/Stop-Loss, Wert, steigt/faellt – die Regel steht in alarmgleich.js
    e.marken.push(mk);
    m.set(w.kennung, e);
  }
  // 0.91: ISIN + Onvista-Art mitgeben -> Hintergrund prueft Alarme mit dem Kurs der Broker-Boerse (wie in der App), Yahoo nur als Ersatz
  { const je = {};
    for (const d of Object.values(S.depots || {})) for (const i of Object.values(d.instrumente || {})) if (i.ticker && istIsin(i.isin) && ["STOCK", "FUND"].includes(i.onvistaArt)) je[i.ticker] ??= i;
    for (const w of S.watchlist || []) if (w.ticker && istIsin(w.isin) && ["STOCK", "FUND"].includes(w.onvistaArt)) je[w.ticker] ??= w;
    for (const w of m.values()) { const i = je[w.ticker]; if (i) { w.isin = i.isin; w.oart = i.onvistaArt; } } }
  // 0.85: Ad-hoc nur fuer abonnierte Werte
  const abo = adhocAbo();
  for (const w of m.values()) w.adhoc = abo.has(w.name);
  // 0.80: eigener Ton je Wert (Ticker) - Android spielt ihn ueber einen eigenen Benachrichtigungs-Kanal
  const toene = EIN().alarmToene || {};
  for (const w of m.values()) { const k = w.ticker || (w.isin ? "ISIN:" + w.isin : ""); w.ton = tonGueltig(toene[k]); }
  // Werte mit Alarmen zuerst, damit sie bei mehr als 60 Werten sicher geprueft werden
  return [...m.values()].sort((a, b) => (b.marken.length > 0 || b.adhoc) - (a.marken.length > 0 || a.adhoc)).slice(0, 60);
}

function wachterAbgleich() {
  if (!APP || !APP.wachterSetzen) return;
  const h = hinweise();
  if (!h.an || sicherheitStatus().netzAus) { APP.wachterSetzen(""); return; }
  const ok = APP.wachterSetzen(JSON.stringify({ boerse: kursBoerseCodes(), stunden: Math.max(1, Math.round(pruefMinuten(h) / 60)), minuten: pruefMinuten(h), newsMinuten: +h.newsMinuten || 60, schwelle: h.schwelle, schwelleLauf: h.schwelleLauf, kurse: h.kurse, earnings: h.earnings, ergebnisse: h.ergebnisse, news: h.news, newsMax: h.newsMax, adhoc: h.adhoc, marken: h.marken, sprache: sprache(),
    klang: { lautstaerke: alarmKlang().lautstaerke, vibration: alarmKlang().vibration, standardTon: tonGueltig(alarmKlang().standardTon), wiederholen: !!alarmKlang().wiederholen, ausText: tr("Alarm aus") },
    texte: { kanal: tr("Depot-Kompass – Hinweise"), toene: ALARM_TOENE.map((t) => tr(t)), earningsHeute: tr("Earnings heute"), earningsMorgen: tr("Earnings morgen"), seitGestern: tr("seit dem letzten Schlusskurs"),
      eineSchlagzeile: tr("1 neue Schlagzeile"), schlagzeilen: tr("%d neue Schlagzeilen"), weitereNews: tr("Neue Schlagzeilen zu %d weiteren Werten – in der App unter News"), adhoc: tr("Ad-hoc-Meldung"), weitereAdhoc: tr("Ad-hoc-Meldungen zu %d weiteren Werten – in der App unter News"),
      kursJetzt: tr("Kurs jetzt"), entsperren: tr("Neuer Hinweis – zum Ansehen entsperren"),
      zahlenDa: tr("Zahlen sind da"), quartalDa: tr("Quartalszahlen sind da"), ansehen: tr("antippen zum Ansehen"), erwartet: tr("erwartet"), beat: tr("über Erwartung"), miss: tr("unter Erwartung"), seitPruefung: tr("seit der letzten Prüfung"), stufe: tr("Stufe"), bisZiel: tr("bis Ziel"), zielErreicht: tr("Ziel erreicht") },
    werte: wachterWerte() }));
  if (!ok) {
    let grund = ""; try { grund = APP.wachterFehler ? APP.wachterFehler() : ""; } catch { /* alte Fassung */ }
    meldung(grund === "netzAus" ? "Benachrichtigungen brauchen Internet – in der App ist es aus (⚙️ → Datenschutz)."
      : "Benachrichtigungen konnten nicht eingerichtet werden." + (grund ? " Grund: " + grund : ""));
  }
}
let wachterTimer = null;
function wachterSpaeter() { if (!hinweise().an) return; clearTimeout(wachterTimer); wachterTimer = setTimeout(wachterAbgleich, 3000); }

function hinweiseSeite() {
  const h = hinweise(), aus = sicherheitStatus().netzAus;
  let st = { erlaubt: true, geplant: false };
  try { if (APP && APP.wachterStatus) st = JSON.parse(APP.wachterStatus()); } catch { /* Test im Browser */ }
  const opt = (werte, wahl, einheit) => werte.map((w) => `<option value="${w}" ${+wahl === w ? "selected" : ""}>${w} ${einheit}</option>`).join("");
  const zeile = (id, titel, unter, an) => `<label class="zeile" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer">
      <span style="min-width:0"><span class="titel">${titel}</span><span class="unter">${unter}</span></span>
      <input type="checkbox" id="${id}" ${an ? "checked" : ""} ${aus ? "disabled" : ""} style="width:26px;height:26px"></label>`;
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>🔔 Benachrichtigungen</span></h2>
    <section class="karte">
      <p style="margin-top:0">Die App kann dich auf dem Handy erinnern: an deine Kurs-Marken, an Earnings-Termine, an starke Kursbewegungen und an neue Schlagzeilen zu deinen Werten.</p>
      <p class="klein">Ehrlich gesagt: Android prüft im Hintergrund nur etwa so oft, wie du unten einstellst (1 Minute bis 24 Stunden) – manchmal später (Akku). Das ist kein Sekunden-Alarm wie in einer Trading-App – für schnelle Stops nutze die Order beim Broker.</p>
      <p class="klein">Das geht nur mit Internet: Android startet die Prüfung alle paar Stunden im Hintergrund. Abgefragt werden nur öffentliche Kurse und Schlagzeilen zu den Namen deiner Werte – nie Beträge, Stückzahlen oder Konten. Die Liste der Werte liegt verschlüsselt auf dem Handy.</p>
      ${aus ? `<p class="klein warn-t">Internet ist in der App aus – im Offline-Modus gibt es keine Benachrichtigungen.</p>
        <button class="knopf" data-ziel="datenschutz" style="width:100%">🌐 Internet erlauben</button>` : ""}
    </section>
    <section class="karte liste">
      ${zeile("hinweis-an", "Benachrichtigungen an", "ab Werk aus", h.an && !aus)}
      ${zeile("hinweis-kurse", "Starke Kursbewegung", "Veränderung seit dem letzten Schlusskurs", h.kurse)}
      ${zeile("hinweis-marken", "Alarme", "deine Alarme (⚙️ Einstellungen → 🔔 Alarm-Einstellungen): Marken, Zonen, Bewegung in %", h.marken)}
      ${zeile("hinweis-earnings", "Earnings heute oder morgen", "Termine aus „Kurse & Daten aktualisieren“", h.earnings)}
      ${zeile("hinweis-ergebnisse", "Earnings-Ergebnis", "sobald die Zahlen da sind: Gewinn je Aktie gegen Erwartung", h.ergebnisse)}
      ${zeile("hinweis-news", "Neue Schlagzeilen", "Google News, Suche nach dem Namen (ohne ETFs)", h.news)}
      ${zeile("hinweis-adhoc", "Ad-hoc-Meldungen", "nur für Werte, die du unter News → ⚡ abonniert hast", h.adhoc)}
    </section>
    <section class="karte formular">
      <label>Kursbewegung ab<select id="hinweis-schwelle" ${aus ? "disabled" : ""}>${opt([3, 5, 8, 10, 15], h.schwelle, "%")}</select></label>
      <label>Bewegung seit der letzten Prüfung ab<select id="hinweis-schwellelauf" ${aus ? "disabled" : ""}><option value="0" ${!h.schwelleLauf ? "selected" : ""}>aus</option>${opt([2, 3, 5], h.schwelleLauf, "%")}</select></label>
      <label>Schlagzeilen für<select id="hinweis-newsumfang" ${aus ? "disabled" : ""}><option value="portfolio" ${h.newsUmfang !== "alle" ? "selected" : ""}>Mein Portfolio</option><option value="alle" ${h.newsUmfang === "alle" ? "selected" : ""}>Portfolio und Watchlist</option></select></label>
      <label>Schlagzeilen-Meldungen je Prüfung höchstens<select id="hinweis-newsmax" ${aus ? "disabled" : ""}>${[1, 3, 5, 10].map((w) => `<option value="${w}" ${+h.newsMax === w ? "selected" : ""}>${w}</option>`).join("")}</select></label>
      <p class="klein" style="margin:0">Gibt es zu mehr Werten neue Schlagzeilen, kommt dafür nur eine Sammel-Meldung.</p>
      <label>Kurse und Alarme prüfen etwa alle<select id="hinweis-minuten" ${aus ? "disabled" : ""}>${minutenOptionen(PRUEF_MINUTEN, pruefMinuten(h))}</select></label>
      ${pruefHinweis(h)}
      <label>Schlagzeilen prüfen etwa alle<select id="hinweis-newsminuten" ${aus ? "disabled" : ""}>${minutenOptionen(NEWS_MINUTEN, h.newsMinuten)}</select></label>
      <p class="klein" style="margin:0">Schlagzeilen brauchen viel mehr Daten als Kurse – deshalb ein eigener Takt (nie öfter als die Kurse).</p>
      <p class="klein" style="margin:0">Android legt den genauen Zeitpunkt selbst fest (Akku sparen). Es werden höchstens 60 Werte geprüft.</p>
    </section>
    ${h.an && !aus ? `<section class="karte">
      <p class="klein" style="margin-top:0">${st.erlaubt ? "✓ Vom Handy erlaubt" : "⚠️ Vom Handy nicht erlaubt – bitte in den Android-Einstellungen der App Benachrichtigungen erlauben."}</p>
      ${!st.erlaubt ? `<button class="knopf" data-los="hinweis-einstellungen" style="width:100%;margin-bottom:8px">⚙️ Android-Einstellungen öffnen</button>` : ""}
      ${h.an && !aus && !st.geplant ? `<p class="klein warn-t" style="margin-top:0">⚠️ Die Hintergrund-Prüfung ist nicht eingeplant. Schalte Benachrichtigungen einmal aus und wieder an – kommt dann eine Meldung mit „Grund“, schick sie uns.</p>` : ""}
      <p class="klein">${st.geplant ? "✓ Prüfung ist eingeplant" : "Prüfung noch nicht eingeplant"}</p>
      <button class="knopf" data-los="hinweis-test" style="width:100%">🔔 Test-Benachrichtigung</button></section>` : ""}
    ${verlaufKarte()}`;
}

document.addEventListener("change", (e) => {
  const id = e.target.id;
  if (!/^hinweis-/.test(id)) return;
  const h = (S.einstellungen ??= {}).hinweise = hinweise();
  if (id === "hinweis-an") h.an = e.target.checked;
  if (id === "hinweis-kurse") h.kurse = e.target.checked;
  if (id === "hinweis-earnings") h.earnings = e.target.checked;
  if (id === "hinweis-news") h.news = e.target.checked;
  if (id === "hinweis-adhoc") h.adhoc = e.target.checked;
  if (id === "hinweis-newsumfang") h.newsUmfang = e.target.value === "alle" ? "alle" : "portfolio";
  if (id === "hinweis-newsmax") h.newsMax = +e.target.value || 3;
  if (id === "hinweis-marken") h.marken = e.target.checked;
  if (id === "hinweis-schwelle") h.schwelle = +e.target.value;
  if (id === "hinweis-minuten") {
    h.minuten = +e.target.value || 60;
    if (h.minuten <= 5) meldung(`⚠️ Alle ${minutenText(h.minuten)} prüfen: braucht viel Datenvolumen und Akku – Hinweis unten beachten.`);
  }
  if (id === "hinweis-newsminuten") h.newsMinuten = +e.target.value || 60;
  if (id === "hinweis-ergebnisse") h.ergebnisse = e.target.checked;
  if (id === "hinweis-schwellelauf") h.schwelleLauf = +e.target.value;
  sichern(); wachterAbgleich();
  if (id === "hinweis-an") meldung(h.an ? "Benachrichtigungen eingeschaltet." : "Benachrichtigungen ausgeschaltet.");
  zeichnen();
});
document.addEventListener("click", (ev) => {
  if (ev.target.closest('[data-los="hinweis-einstellungen"]')) { if (APP && APP.benachrichtigungEinstellungen) APP.benachrichtigungEinstellungen(); else meldung("Nur in der App."); return; }
  if (!ev.target.closest('[data-los="hinweis-test"]')) return;
  if (!APP || !APP.wachterTest) return meldung("Nur in der App.");
  APP.wachterTest(tr("Depot-Kompass – Hinweise"), "📊 Depot-Kompass", tr("So sieht eine Benachrichtigung aus."));
});

// ------------------------------------------------------------ 0.64: Benachrichtigungsverlauf + Pruefprotokoll
// Kommt verschluesselt aus dem Wachter (verlauf.bin). Zeigt jede Meldung (auch weggewischte) und jede Hintergrund-Pruefung.
const VERLAUF_ART = { alarm: "🔔", kurs: "📈", earnings: "📅", ergebnis: "📊", news: "📰", adhoc: "⚡" };
function verlaufDaten() {
  try { if (APP && APP.wachterVerlauf) return JSON.parse(APP.wachterVerlauf()); } catch { /* alte Fassung */ }
  return window.__verlaufTest || { eintraege: [], laeufe: [] };
}
function verlaufKarte() {
  const v = verlaufDaten(), e = v.eintraege || [], l = v.laeufe || [];
  const zeit = (t) => new Date(t).toLocaleString(sprache() === "en" ? "en-GB" : "de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const offen = ui.verlaufAlle ? e : e.slice(0, 20);
  return `<section class="karte">
      <h3 style="margin-top:0">${tr("🕘 Verlauf")}</h3>
      <p class="klein" style="margin-top:0">${tr("Jede Meldung der letzten 90 Tage – auch weggewischte. Liegt verschlüsselt nur auf diesem Handy.")}</p>
      ${e.length ? `<div class="liste">${offen.map((x) => `<div class="zeile" style="grid-template-columns:auto minmax(0,1fr)"><span>${VERLAUF_ART[x.art] || "🔔"}</span>
        <span style="min-width:0"><span class="titel">${esc(x.titel || "")}</span><span class="unter">${esc(zeit(x.t))} · ${esc(x.text || "")}</span></span></div>`).join("")}</div>
        ${e.length > 20 && !ui.verlaufAlle ? `<button class="knopf klein" data-los="verlauf-alle">${tr("Alle anzeigen")} (${e.length})</button>` : ""}`
        : `<p class="klein">${tr("Noch keine Meldungen.")}</p>`}
      <h3>${tr("Prüfprotokoll")}</h3>
      <p class="klein" style="margin-top:0">${tr("Wann Android zuletzt geprüft hat – so siehst du, ob ein Alarm zur richtigen Zeit kam.")}</p>
      ${l.length ? `<div class="klein">${l.slice(0, 10).map((x) => `${esc(zeit(x.t))} · ${x.werte} ${tr("Werte geprüft")} · ${x.meldungen} ${tr("Meldungen")}${x.fehler ? ` · ${x.fehler} ${tr("ohne Antwort")}` : ""}`).join("<br>")}</div>`
        : `<p class="klein">${tr("Noch keine Prüfung gelaufen.")}</p>`}
      ${e.length || l.length ? `<button class="knopf" data-los="verlauf-leeren" style="width:100%;margin-top:10px">${tr("🗑️ Verlauf löschen")}</button>` : ""}
    </section>`;
}
document.addEventListener("click", (ev) => {
  if (ev.target.closest('[data-los="verlauf-alle"]')) { ui.verlaufAlle = true; zeichnen(); return; }
  if (!ev.target.closest('[data-los="verlauf-leeren"]')) return;
  if (!confirm(tr("Verlauf und Prüfprotokoll löschen?"))) return;
  try { if (APP && APP.wachterVerlaufLeeren) APP.wachterVerlaufLeeren(); } catch { /* alte Fassung */ }
  window.__verlaufTest = { eintraege: [], laeufe: [] };
  meldung(tr("Verlauf gelöscht.")); zeichnen();
});

// ------------------------------------------------------------ Depot verschluesselt teilen / empfangen (ab 0.47)
// Ein einzelnes Depot als .dksafe mit eigenem Passwort - z. B. damit jemand anderes es als "beobachtet" einliest.
// Enthalten: Name, Wertpapiere, Buchungen, Cash. Nicht enthalten: Notizen, Originale, Schluessel, andere Depots.
function depotTeilenKarte(id) {
  const d = S.depots[id];
  if (!d) return "";
  return `
    <form class="karte formular" id="depot-teilen-form" data-id="${esc(id)}">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b style="min-width:0;overflow-wrap:anywhere">🔐 Depot verschlüsselt teilen</b><button class="knopf klein" type="button" data-depot-teilen="">schließen</button></div>
      <p class="klein" style="margin:0">Erstellt eine verschlüsselte Datei nur mit diesem Depot. Die andere Person liest sie mit dem Passwort ein – als eigenes, beobachtetes Depot. Ihre übrigen Daten bleiben unberührt.</p>
      <label>Name für den Empfänger<input name="name" value="${esc(d.name)}" maxlength="40" required></label>
      <label>Passwort (mind. 20 Zeichen)<input name="pw" type="password" autocomplete="new-password" required minlength="20"></label>
      <label>Passwort wiederholen<input name="pw2" type="password" autocomplete="new-password" required minlength="20"></label>
      <button class="knopf" type="button" data-pw-neu>🎲 Starkes Passwort erzeugen</button>
        <p class="klein" data-pw-hinweis hidden style="margin:0"><b>Jetzt aufschreiben oder im Passwort-Manager speichern.</b> Danach zeigt die App es nicht mehr an.</p>
      <p class="klein" style="margin:0">Enthalten: Wertpapiere, Buchungen und Cash dieses Depots. Nicht enthalten: Notizen, Original-Dokumente, Schlüssel, andere Depots. Das Passwort am besten auf einem anderen Weg weitergeben (z. B. persönlich).</p>
      <div class="knoepfe"><button class="knopf haupt" type="submit" name="aktion" value="teilen">📤 Teilen</button>
        <button class="knopf" type="submit" name="aktion" value="speichern">💾 Speichern</button></div>
    </form>`;
}

function depotEmpfangSeite() {
  const e = ui.depotEmpfang, d = e.depot || {};
  const andere = Object.entries(S.depots);
  return `
    <h2><button class="knopf klein" data-los="empfang-weg">‹ Abbrechen</button><span>Geteiltes Depot</span></h2>
    <form class="karte formular" id="depot-empfang-form">
      <p style="margin-top:0"><b data-kein-tr>${esc(d.name || "Depot")}</b></p>
      <p class="klein" style="margin:0">${(d.buchungen || []).length} Buchungen · ${Object.keys(d.instrumente || {}).length} Wertpapiere</p>
      ${e.erstellt ? `<p class="klein" style="margin:0" data-kein-tr>${esc(datum(e.erstellt.slice(0, 10)))}</p>` : ""}
      <label>Wohin?<select name="ziel"><option value="">als neues Depot hinzufügen</option>
        ${andere.map(([id, x]) => `<option value="${esc(id)}">vorhandenes Depot ersetzen: ${esc(x.name)}</option>`).join("")}</select></label>
      <label>Name<input name="name" value="${esc(d.name || "Geteiltes Depot")}" maxlength="40" required></label>
      <label>Person (Familie/Haushalt)<input name="person" value="${esc(d.person || "")}" placeholder="z. B. Partner, Kind, Freund"></label>
      <label>Zählt zum Vermögen?<select name="rolle">
        <option value="beobachtet" selected>beobachtet – zählt nicht mit</option>
        <option value="eigen">mein Depot – zählt zum Vermögen</option></select></label>
      <button class="knopf haupt" type="submit">Depot übernehmen</button>
      <p class="klein" style="margin-bottom:0">Deine anderen Depots, Notizen und Einstellungen bleiben unverändert.</p>
    </form>`;
}

document.addEventListener("click", (ev) => {
  const x = ev.target.closest("[data-depot-teilen]");
  if (x) { ui.depotTeilen = x.dataset.depotTeilen || null; ui.depotEdit = null; zeichnen(); return scrollTo(0, 0); }
  if (ev.target.closest('[data-los="empfang-weg"]')) { ui.depotEmpfang = null; zeichnen(); }
});

document.addEventListener("submit", (ev) => {
  const form = ev.target;
  if (form.id === "depot-teilen-form") {
    ev.preventDefault();
    const f = new FormData(form), d = S.depots[form.dataset.id], pw = String(f.get("pw") || "");
    if (!d) return;
    if (pw.length < 20) return meldung("Mindestens 20 Zeichen.");
    if (!passwortStark(pw)) return meldung("Zu einfach – bitte Buchstaben und Zahlen mischen, keine Wiederholungen.");
    if (pw !== String(f.get("pw2") || "")) return meldung("Die Passwörter sind nicht gleich.");
    if (!APP || !APP.verschluesseln) return meldung("Nur in der App möglich.");
    const name = String(f.get("name") || d.name).trim() || "Depot";
    const inhalt = JSON.stringify({ depotKompassDepot: 1, version: 1, erstellt: new Date().toISOString(),
      depot: { name, instrumente: d.instrumente || {}, buchungen: d.buchungen || [], cash: d.cash ?? null, geaendert: d.geaendert || null } });
    const datei = APP.verschluesseln(inhalt, pw);
    if (!datei) return meldung("Verschlüsseln fehlgeschlagen.");
    const dateiname = "Depot-Kompass-Depot-" + name.replace(/[^A-Za-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) + "-" + heute() + ".dksafe";
    const aktion = ev.submitter?.value || "teilen";
    const ok = aktion === "teilen" && APP.teilen ? APP.teilen(dateiname, "application/octet-stream", datei, false)
      : (APP.exportieren(dateiname, "application/octet-stream", datei), true);
    meldung(ok ? (aktion === "teilen" ? "Teilen-Menü geöffnet." : "Bitte Speicherort wählen.") : "Teilen fehlgeschlagen.");
    ui.depotTeilen = null; return zeichnen();
  }
  if (form.id === "depot-empfang-form") {
    ev.preventDefault();
    const f = new FormData(form), e = ui.depotEmpfang, d = e.depot || {};
    const ziel = String(f.get("ziel") || "");
    if (ziel && !confirm("Das gewählte Depot wird durch das geteilte ersetzt. Weiter?")) return;
    const neu = Object.assign(neuesDepot(String(f.get("name") || d.name || "Depot").trim(), String(f.get("rolle") || "beobachtet")),
      { instrumente: d.instrumente || {}, buchungen: d.buchungen || [], cash: d.cash ?? null, geaendert: new Date().toISOString() });
    const person = String(f.get("person") || "").trim(); if (person) neu.person = person;
    const id = ziel || neueId("d");
    S.depots[id] = neu; ui.depotEmpfang = null; oeffnen(id); sichern();
    meldung(ziel ? "Depot ersetzt." : "Depot hinzugefügt."); return zeige("uebersicht");
  }
});

// ------------------------------------------------------------ "Teilen -> Depot-Kompass" empfangen (ab 0.47)
window.geteiltBereit = () => geteiltVerarbeiten();
// ------------------------------------------------------------ 0.111 (Wunsch 13.12.): Bild (Chart mit Doppeltop, Marken …) als eigene Notiz
// Handelsideen "auf Papier": geteiltes Bild -> Notiz mit Bild. Verkleinert auf max. 1600 px (JPEG), damit Sicherung und Speicher klein bleiben.
const istBildDatei = (d) => /^image\//.test(d?.type || "") || /\.(png|jpe?g|webp|gif)$/i.test(d?.name || "");
const NOTIZ_BILD_MAX = 1600;
async function bildFuerNotiz(datei) {
  const url = URL.createObjectURL(datei);
  try {
    const img = await new Promise((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => nein(new Error("Bild nicht lesbar")); i.src = url; });
    const f = Math.min(1, NOTIZ_BILD_MAX / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * f)); c.height = Math.max(1, Math.round(img.naturalHeight * f));
    const g = c.getContext("2d"); g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    let daten = c.toDataURL("image/jpeg", 0.85);
    if (daten.length > 1.4e6) daten = c.toDataURL("image/jpeg", 0.7);
    return { daten, breite: c.width, hoehe: c.height, name: String(datei.name || "Bild").slice(0, 80) };
  } finally { URL.revokeObjectURL(url); }
}
const bildTitel = (name) => String(name || "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 60) || "Bild";
function bildImportAnbieten(dateien) {
  zeige("notizen"); ui.notizReiter = "notizen"; ui.bildImport = dateien;
  meldung(dateien.length === 1 ? "Bild empfangen – als Notiz speichern?" : `${dateien.length} Bilder empfangen – als Notizen speichern?`);
  zeichnen(); scrollTo(0, 0);
}
async function bilderAlsNotizen(dateien, bezug = "") {
  const neu = [];
  for (const d of dateien) {
    try {
      const b = await bildFuerNotiz(d);
      const n = { id: neueId("n"), datum: new Date().toISOString(), bezug, titel: bildTitel(b.name), text: "", bild: b };
      n.bezugName = bezugName(bezug); (S.notizen ??= []).push(n); neu.push(n);
    } catch (e) { meldung(`${d.name || "Bild"}: ${e.message || e}`); }
  }
  if (!neu.length) return 0;
  sichern();
  if (neu.length === 1) { ui.notiz = { id: neu[0].id }; meldung("Bild als Notiz gespeichert – Titel und Gedanken dazu eintragen."); }
  else meldung(`${neu.length} Bilder als Notizen gespeichert.`);
  zeichnen(); scrollTo(0, 0);
  return neu.length;
}
function notizBildTeilen(bild, titel) {
  if (!bild?.daten) return;
  const b64 = bild.daten.split(",")[1], name = `depot-kompass-${String(titel || "notiz").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "notiz"}.jpg`;
  if (APP && APP.teilen) { if (!APP.teilen(name, "image/jpeg", b64, true)) meldung("Teilen ging nicht."); return; }
  const a = document.createElement("a"); a.href = bild.daten; a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
document.addEventListener("click", async (ev) => {
  const x = ev.target.closest("[data-bild-import]");
  if (x) {
    const d = ui.bildImport; ui.bildImport = null;
    if (!d) return zeichnen();
    if (x.dataset.bildImport === "notiz") return bilderAlsNotizen(d);
    if (x.dataset.bildImport === "ocr") { zeige("daten"); meldung(`${d.length} Bild(er) – Order-Screenshot wird gelesen …`); return dateienEinlesen(d); }
    meldung("Bild verworfen."); return zeichnen();
  }
  const y = ev.target.closest("[data-notiz-bild]");
  if (y && ui.notiz) {
    const n = ui.notiz.id ? (S.notizen || []).find((q) => q.id === ui.notiz.id) : null;
    const f = document.getElementById("notiz-form");
    if (f) ui.notiz.entwurf = { titel: f.elements.titel.value, text: f.elements.text.value };
    const b = ui.notiz.bildWeg ? null : ui.notiz.bild || n?.bild;
    if (y.dataset.notizBild === "weg") { ui.notiz.bild = null; ui.notiz.bildWeg = true; return zeichnen(); }
    if (y.dataset.notizBild === "teilen") return notizBildTeilen(b, f?.elements.titel.value || n?.titel);
    if (y.dataset.notizBild === "gross") { ui.notiz.gross = !ui.notiz.gross; return zeichnen(); }
  }
});
document.addEventListener("change", async (ev) => {
  if (ev.target.id !== "notiz-bild-datei" || !ui.notiz) return;
  const d = ev.target.files?.[0];
  if (!d) return;
  const f = document.getElementById("notiz-form");
  if (f) ui.notiz.entwurf = { titel: f.elements.titel.value, text: f.elements.text.value };
  try { ui.notiz.bild = await bildFuerNotiz(d); ui.notiz.bildWeg = false; if (!ui.notiz.entwurf?.titel) (ui.notiz.entwurf ??= { text: "" }).titel = bildTitel(d.name); }
  catch (e) { meldung(e.message || "Bild nicht lesbar"); }
  zeichnen();
});

async function geteiltVerarbeiten() {
  if (!APP || !APP.geteiltAnzahl) return;
  const n = APP.geteiltAnzahl();
  if (!n) return;
  if (ui.gesperrt || ui.einfuehrung) return;            // nach dem Entsperren / nach der Einfuehrung erneut
  const dateien = [];
  for (let k = 0; k < n; k++) {
    let o = null;
    try { o = JSON.parse(APP.geteiltHolen(k) || "null"); } catch { /* unten */ }
    if (!o || !o.b64) continue;
    const bin = atob(o.b64), roh = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) roh[i] = bin.charCodeAt(i);
    dateien.push(new File([roh], o.name || "geteilt", { type: o.typ || "", lastModified: Date.now() }));
  }
  APP.geteiltFertig();
  if (!dateien.length) return meldung("Geteilte Datei nicht lesbar.");
  if (dateien.every(istBildDatei)) return bildImportAnbieten(dateien);   // 0.111: Chart-Bild -> eigene Notiz (oder wie bisher Order-Screenshot lesen)
  zeige("daten");
  meldung(`${dateien.length} geteilte Datei(en) – werden eingelesen …`);
  await dateienEinlesen(dateien);
}

// ------------------------------------------------------------ Credits & Unterstuetzen (ab 0.48 eigene Seite, Vorgabe 15.11.: nicht so praesent in "Ueber die App")
// 0.98 (Wunsch Team 06.12.): Team und Inspiration als Listen – neuer Eintrag = eine Zeile ["Name", "wofür danke"].
// Nur Spitznamen oder Rollen, keine echten Namen (die Credits sind öffentlich).
const TEAM = [
  ["Depot-Kompass-Team", "Idee, Tests, Gestaltung und alle Entscheidungen"],
  ["Claude (Anthropic)", "Programmierung, Tests und Doku – als Coding-Helfer"],
];
const INSPIRATION = [
  ["r/mauerstrassenwetten", "(Reddit) – danke für Ideen, Diskussionen und die Erinnerung, dass zu jedem Depot auch Verluste und Risiko gehören."],
  ["Claude (Anthropic)", "– Inspirationsquelle und Coding-Helfer bei der Entwicklung."],
  ["Finanzfluss", "– Rechner, Tools und YouTube-Videos zur eigenen Finanzplanung; bei Gesetzesänderungen vertrauen wir auf diese Expertise."],
  ["Markus Koch", "– das tägliche Börsenprogramm mit Opening Bell (Mo–Fr) und Closing Bell (Mo–Do)."],
  ["stocknear", "– Daten, Orderflow (Premium) und Kalender; Haupt-Quelle für US-Aktien und Fonds."],
];
const creditsZeilen = (liste) => liste.map(([name, text], k) => `<p class="klein"${k ? "" : ' style="margin-top:0"'}><b>${name}</b> ${text}</p>`).join("\n      ");
function unterstuetzenSeite() {
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>💜 Credits &amp; Unterstützen</span></h2>
    <h2>👥 Team</h2>
    <section class="karte">
      ${creditsZeilen(TEAM.map(([n, t]) => [n, "– " + t]))}
    </section>
    <h2>💡 Inspiration</h2>
    <section class="karte">
      ${creditsZeilen(INSPIRATION)}
    </section>
    <h2>🔎 Nützliche Webseiten</h2>
    ${webseitenShoutout()}
    <button class="knopf" data-ziel="webseiten" style="width:100%">🔎 Alle Webseiten für die Recherche</button>
    <h2>🧩 Fremde Bausteine &amp; Daten</h2>
    <section class="karte">
      <p class="klein" style="margin-top:0"><b>Lizenz</b> – PolyForm Noncommercial 1.0.0: Private und nicht-kommerzielle Nutzung ist frei. Kommerzielle Nutzung nur mit Erlaubnis des Teams.</p>
      <p class="klein"><b>Fremde Bausteine</b> (in der App enthalten, laufen offline):</p>
      <ul class="klein">
        <li><b>Tesseract OCR</b> (tesseract-core 5.1.1, WebAssembly) – Texterkennung für Screenshots · Apache-2.0</li>
        <li><b>Tesseract-Sprachdaten Deutsch</b> (tessdata_best) – Apache-2.0</li>
      </ul>
      <p class="klein">Alles andere (Rechnen, PDF-Lesen, Charts, Verschlüsselung, ZIP) ist eigener Code ohne fremde Bibliotheken. Keine Google-Play-Dienste, keine Tracker – Google News und Gemini nur auf Knopfdruck.</p>
      <p class="klein"><b>Datenquellen</b> – nur auf Knopfdruck und nur, wenn Internet erlaubt ist:</p>
      <ul class="klein">
        <li><b>Yahoo Finance</b> – Kurse, Kursverlauf, Termine, Earnings, Schlagzeilen</li>
        <li><b>Onvista</b> – Kurse für Zertifikate, Optionsscheine, Anleihen (per ISIN/WKN)</li>
        <li><b>Google News</b> – Schlagzeilen (RSS)</li>
        <li><b>OpenRouter</b> – KI-Chat mit eigenem Schlüssel (auch Gratis-Modelle); ebenso Anthropic, OpenAI, Google</li>
      </ul>
    </section>
    <h2>💸 Unterstützen</h2>
    <section class="karte">
      <p class="klein" style="margin-top:0">Depot-Kompass ist kostenlos und bleibt ohne Werbung. Wer das Projekt unterstützen möchte, kann anonym spenden – danke!</p>
      <p class="klein">Bitte nur im jeweils genannten Netz senden – sonst geht die Spende verloren.</p>
      ${spendenZeilen()}
    </section>`;
}

// ------------------------------------------------------------ Nützliche Webseiten (0.96, Wunsch Team 05.12.: Liste für Recherche in Einstellungen + Credits, Shoutout stocknest.app)
// Nur Links, nichts wird abgerufen – öffnen im Browser. Geprüft erreichbar am 06.12.2026.
const WEBSEITEN = [
  // 0.103 (Wunsch 11.12.2026): stocknear als Haupt-Quelle ganz oben - nur als Link
  ["⭐ Haupt-Quelle", [
    ["stocknear", "https://stocknear.com/de", "US-Aktien und Fonds: Kurse, Bilanzen, Kennzahlen, Analysten, Earnings, Screener, Optionsdaten"]]],
  // 12.12.2026 (Wunsch Projektinhaber): Credits / nützliche Tools – gleiche Liste wie im Chart Analyst (CREDITS.md). Krypto-Quellen folgen.
  ["📺 Lernen &amp; Börsen-TV", [
    ["Finanzfluss – Rechner", "https://www.finanzfluss.de/rechner/", "Rechner und Tools für die eigene Finanzplanung, z. B. Altersvorsorgedepot (AVD)"],
    ["Finanzfluss auf YouTube", "https://www.youtube.com/@Finanzfluss", "Leicht verständlich erklärt – gerade wenn sich Gesetze ändern"],
    ["Markus Koch – Wall Street", "https://www.youtube.com/@MarkusKochWallStreet", "Tägliches Börsenprogramm: Opening Bell Mo–Fr, Closing Bell Mo–Do"],
    ["r/mauerstrassenwetten", "https://www.reddit.com/r/mauerstrassenwetten/", "Für die ganz wilden und ausgefallenen Ideen – mit Humor lesen, nicht nachmachen"]]],
  ["🗺️ Heatmaps &amp; Charts", [
    ["Finviz", "https://finviz.com/map.ashx", "Heatmap des US-Aktienmarkts (S&amp;P 500) nach Branchen"],
    ["TradingView", "https://www.tradingview.com", "Charts mit Indikatoren für Aktien, ETFs, Krypto"],
    ["CoinGlass", "https://www.coinglass.com/pro/futures/LiquidationHeatMap", "Liquidations-Heatmap und Futures-Daten für Krypto"]]],
  ["😨 Marktstimmung", [
    ["CoinMarketCap Fear &amp; Greed", "https://coinmarketcap.com/charts/fear-and-greed-index/", "Angst-und-Gier-Index für Krypto"],
    ["alternative.me", "https://alternative.me/crypto/fear-and-greed-index/", "zweiter Krypto-Index – eigene Berechnung, Werte weichen ab"],
    ["CNN Fear &amp; Greed", "https://edition.cnn.com/markets/fear-and-greed", "Angst-und-Gier-Index für US-Aktien"]]],
  ["📈 Kurse &amp; Börsen", [
    ["Onvista", "https://www.onvista.de", "Kurse, Zertifikate, Optionsscheine, Anleihen per ISIN/WKN"],
    ["Lang &amp; Schwarz", "https://www.ls-tc.de", "Kurse der LS Exchange (Handelsplatz von Trade Republic)"],
    ["Börse Frankfurt", "https://www.boerse-frankfurt.de", "Kurse von Xetra und Frankfurt"],
    ["Yahoo Finance", "https://finance.yahoo.com", "Kurse, Kursverlauf, Nachrichten weltweit"]]],
  ["📅 Termine", [
    ["Nasdaq Earnings", "https://www.nasdaq.com/market-activity/earnings", "Kalender der Quartalszahlen (US)"],
    ["Investing.com", "https://www.investing.com/economic-calendar/", "Wirtschaftskalender: Zinsentscheide, Inflation, Arbeitsmarkt"]]],
  ["🔬 Kennzahlen &amp; Bilanzen", [
    ["StockAnalysis", "https://stockanalysis.com", "Bilanzen, Kennzahlen, Börsengänge"],
    ["Macrotrends", "https://www.macrotrends.net", "lange Zeitreihen zu Umsatz, Gewinn, Bewertung"]]],
  ["🧺 ETFs", [
    ["justETF", "https://www.justetf.com", "ETF-Suche, Vergleich, Kosten"],
    ["extraETF", "https://extraetf.com", "ETF-Suche und Vergleich"]]],
  ["🏛️ Pflichtmeldungen &amp; Aufsicht", [
    ["SEC EDGAR", "https://www.sec.gov/edgar/search/", "Pflichtmeldungen von US-Firmen (z. B. 10-K, 8-K)"],
    ["Bundesanzeiger", "https://www.bundesanzeiger.de", "Jahresabschlüsse und Bekanntmachungen deutscher Firmen"],
    ["BaFin", "https://www.bafin.de", "Finanzaufsicht: Warnungen vor unerlaubten Anbietern"]]],
];
function webseitenShoutout() {
  return `<section class="karte" style="border-color:var(--akzent, #7c5cff)">
      <p style="margin-top:0"><b>⭐ Shoutout: <a href="https://stocknest.app" target="_blank" rel="noopener noreferrer">stocknest.app</a></b></p>
      <p class="klein">Aktien vergleichen (bis zu 5 Werte, 77 Kennzahlen), DCF-Bewertung aus echten Vergangenheitsdaten, Screener mit über 20 Filtern – kostenlos, ohne Anmeldung. Danke für das tolle Werkzeug!</p>
    </section>`;
}
function webseitenSeite() {
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>🔎 Nützliche Webseiten</span></h2>
    <p class="klein">Für eigene Recherche. Links öffnen im Browser – die App ruft hier nichts ab. Keine Anlageberatung.</p>
    ${webseitenShoutout()}
    ${WEBSEITEN.map(([titel, liste]) => `<h2>${titel}</h2>
    <section class="karte liste">${liste.map(([name, url, text]) => `<a class="zeile" href="${url}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:inherit">
        <span class="mono">↗</span><span style="min-width:0"><span class="titel">${name}</span><span class="unter">${text}</span></span><span class="rechts">›</span></a>`).join("")}
    </section>`).join("")}`;
}

// ------------------------------------------------------------ Fehlerprotokoll (ab 0.59, Vorgabe 17.11.: Log-Sammler mit genauer Auswertung)
// Java schreibt files/fehler.log (Waechter, Abstuerze, JavaScript-Fehler aus der Konsole); die Oberflaeche ergaenzt Fehler-Meldungen
// (Zahlen maskiert). Nur technische Texte - keine Betraege, Stueckzahlen, Konten, Schluessel. Raus nur per "Teilen"/"Kopieren".
window.__protokoll = window.__protokoll || [];
function protokoll(bereich, text) {
  const t = String(text || "").slice(0, 1500);
  try { if (APP && APP.protokoll) return APP.protokoll(bereich, t); } catch { /* weiter im Speicher */ }
  window.__protokoll.push(`${new Date().toISOString().replace("T", " ").slice(0, 19)} | ${bereich} | ${t}`);
  if (window.__protokoll.length > 300) window.__protokoll.shift();
}
function protokollText() {
  try { if (APP && APP.protokollLesen) return APP.protokollLesen() || ""; } catch { /* Browser */ }
  return window.__protokoll.join("\n");
}
// 0.59: Fehlercodes (Vorgabe 17.11.: "Fehlercode anzeigen und per E-Mail weiterleiten") - Reihenfolge = Code DK-01 ... DK-08, sonst DK-99
const PROTOKOLL_URSACHEN = [
  [/netzAus|Internet in der App aus/i, "Internet ist in der App ausgeschaltet (⚙️ → Datenschutz) – dann gibt es keine Benachrichtigungen."],
  [/erlaubt=false|nicht erlaubt/i, "Android verbietet der App Benachrichtigungen – Mehr → 🔔 Benachrichtigungen → „Android-Einstellungen öffnen“."],
  [/KeyStore|Keystore|AEADBadTag|InvalidKey|KeyPermanentlyInvalidated|UnrecoverableKey/i, "Android-Schlüsselspeicher (Keystore) hat den Schlüssel abgelehnt – ab 0.58 wird er automatisch neu angelegt; tritt es weiter auf: an uns schicken."],
  [/JobScheduler|JobInfo|schedule|IllegalStateException|IllegalArgumentException/i, "Android hat die Hintergrund-Prüfung (JobScheduler) abgelehnt – Akku-Optimierung für die App prüfen."],
  [/geplant=false/i, "Die Hintergrund-Prüfung ist nicht eingeplant."],
  [/JSONException|Unterminated|SyntaxError/i, "Die Liste für den Wächter war fehlerhaft (JSON) – bitte an uns schicken."],
  [/Keine Verbindung|Failed to fetch|NetworkError|timeout|Timeout|UnknownHost|HTTP \d|SocketException/i, "Datenquelle nicht erreichbar (Netz, Yahoo/Onvista) – meist vorübergehend."],
  [/OutOfMemory/i, "Zu wenig Arbeitsspeicher – sehr große Daten oder viele Screenshots."],
  [/SecurityException|permission\./i, "Der App fehlt eine Android-Berechtigung – das ist ein Fehler der App (z. B. ACCESS_NETWORK_STATE, behoben in 0.60). Bitte Fehlercode an uns schicken."],
];
// 0.94 (Bugliste 05.12.): reine Erfolgsmeldungen (z. B. „Bild gespeichert in Bilder/Depot-Kompass“) sind keine Fehler
// 0.118: Hinweise zur Bedienung (Tippfehler, falsches Passwort, nichts ausgewählt) sind auch keine technischen Fehler
const PROTOKOLL_HINWEIS = /^(Die (PINs|Passwörter) sind nicht gleich|Falsches Passwort|Dies(en|es) .* gibt es in der App nicht mehr|Nicht erkannt – bitte)/;
const PROTOKOLL_INFO = /^Bild gespeichert in |setzen=true .*erlaubt=true .*geplant=true/;
/** Gruppiert gleiche Fehler (Zeit und Zahlen raus), zaehlt sie und nennt bekannte Ursachen. */
function protokollAuswerten(text) {
  const g = new Map();
  for (const z of String(text || "").split("\n").filter((x) => x.includes(" | "))) {
    const [zeit, bereich, ...rest] = z.split(" | "), msg = rest.join(" | ");
    if (PROTOKOLL_INFO.test(bereich + " " + msg) || bereich === "Meldung" && PROTOKOLL_HINWEIS.test(msg)) continue;      // 0.94: Erfolgsmeldung, kein Fehler (war DK-99)
    const k = bereich + " | " + msg.replace(/\d[\d.,:]*/g, "#").slice(0, 160);
    const e = g.get(k) || { bereich, msg, anzahl: 0, erst: zeit, zuletzt: zeit };
    e.anzahl++; e.zuletzt = zeit; g.set(k, e);
  }
  return [...g.values()].sort((a, b) => b.zuletzt.localeCompare(a.zuletzt)).map((e) => {
    const n = PROTOKOLL_URSACHEN.findIndex(([re]) => re.test(e.bereich + " " + e.msg));
    return { ...e, code: n < 0 ? "DK-99" : "DK-" + String(n + 1).padStart(2, "0"), ursache: n < 0 ? "" : PROTOKOLL_URSACHEN[n][1] };
  });
}
/** Kurzbericht fuer die E-Mail: Version, Geraet, je Fehler Code + Anzahl + Text (gekuerzt, passt in einen mailto-Link). */
function protokollBericht(kopf, liste) {
  let b = kopf + "\n\n" + (liste.length ? liste.map((e) => `${e.code} · ${e.anzahl}× · zuletzt ${e.zuletzt} · ${e.bereich}: ${e.msg.slice(0, 240)}`).join("\n") : "Keine Fehler aufgezeichnet.");
  if (b.length > 1800) b = b.slice(0, 1800) + "\n… (gekürzt – ganzes Protokoll bitte über „Teilen“ anhängen)";
  return b;
}
function fehlerprotokollSeite() {
  const text = protokollText(), liste = protokollAuswerten(text);
  let geraet = ""; try { geraet = APP && APP.protokollGeraet ? APP.protokollGeraet() : navigator.userAgent.replace(/^.*?\(|\).*$/g, ""); } catch { /* egal */ }
  const kopf = `Depot-Kompass ${appVersion()} · ${geraet}`;
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>🐞 Fehlerprotokoll</span></h2>
    <section class="karte">
      <p class="klein" style="margin-top:0">Die App sammelt hier technische Fehler (Benachrichtigungen, Abstürze, Skript-Fehler, Fehlermeldungen). <b>Keine Beträge, Stückzahlen, Konten oder Schlüssel</b> – Zahlen in Meldungen werden durch # ersetzt. Das Protokoll bleibt auf dem Handy, bis du es selbst teilst.</p>
      <p class="klein" style="margin-bottom:0">${esc(kopf)}</p><p class="klein" style="margin-top:2px">${text ? text.split("\n").filter(Boolean).length : 0} Einträge</p>
      <button class="knopf haupt" data-kopieren="${esc(protokollBericht(kopf, liste))}" style="width:100%;margin-bottom:8px">📋 Fehlercodes kopieren</button>
      <a class="knopf" href="${DISCORD}" style="display:block;text-align:center;text-decoration:none;margin-bottom:8px">💬 Discord-Ticket öffnen und einfügen</a>
      <p class="klein" style="margin-top:0">Kopiert nur die Fehlercodes (ohne Beträge) – du fügst sie selbst im Ticket ein und entscheidest, was du schickst.</p>
      <div class="zwei"><button class="knopf" data-los="protokoll-teilen">📤 Ganzes Protokoll teilen</button><button class="knopf" data-kopieren="${esc(kopf + "\n" + text)}">📋 Kopieren</button></div>
      <button class="knopf" data-los="protokoll-leeren" style="width:100%;margin-top:8px">🗑️ Protokoll leeren</button>
    </section>
    <h2>Auswertung<span>${liste.length}</span></h2>
    <section class="karte liste">${liste.length ? liste.map((e) => `
      <div class="zeile" style="grid-template-columns:minmax(0,1fr) auto">
        <span style="min-width:0"><span class="titel"><b class="mono">${e.code}</b> · ${esc(e.bereich)}</span>
          <span class="unter" style="white-space:normal;overflow-wrap:anywhere">${esc(e.msg)}${e.ursache ? `<br><b>➜ ${esc(e.ursache)}</b>` : ""}</span></span>
        <span class="rechts"><b>${e.anzahl}×</b><span class="klein">${esc(e.zuletzt.slice(5, 16))}</span></span>
      </div>`).join("") : `<p class="klein" style="margin:8px">Keine Fehler aufgezeichnet. Wenn etwas schiefgeht (z. B. beim Aktualisieren), hier nachsehen.</p>`}</section>`;
}
document.addEventListener("click", (ev) => {
  const x = ev.target.closest('[data-los="protokoll-teilen"],[data-los="protokoll-leeren"]');
  if (!x) return;
  if (x.dataset.los === "protokoll-leeren") {
    try { if (APP && APP.protokollLeeren) APP.protokollLeeren(); } catch { /* Browser */ }
    window.__protokoll = []; meldung("Protokoll geleert."); return zeichnen();
  }
  let geraet = ""; try { geraet = APP && APP.protokollGeraet ? APP.protokollGeraet() : ""; } catch { /* egal */ }
  const inhalt = `Depot-Kompass ${appVersion()} · ${geraet}\n\n` + protokollText();
  if (APP && APP.teilen) { if (!APP.teilen("depot-kompass-fehlerprotokoll.txt", "text/plain", inhalt, false)) meldung("Teilen ging nicht."); }
  else { try { navigator.clipboard.writeText(inhalt); meldung("In die Zwischenablage kopiert."); } catch { meldung("Kopieren ging nicht – bitte von Hand markieren."); } }
});

// ------------------------------------------------------------ Alarme (ab 0.62)
// Vorgabe 17.11.: eigener Reiter in der Watchlist, mehrere benannte Alarme je Wert, Marke unter/ueber, Zone von-bis,
// Bewegung in %. Werte aus Watchlist und eigenen Depots. Alte Kauf-/Verkaufsmarke und "Alarm unter/ueber" werden uebernommen.
// S.alarme = [{ id, name, bezug: "w:<watchId>" | "p:<depotId>:<instId>", art: unter|ueber|zone|prozent, wert, von, bis, prozent, basis, an, erstellt }]
const ALARM_ARTEN = { unter: "Kurs fällt unter", ueber: "Kurs steigt über", zone: "Kurs in Zone (von–bis)", prozent: "Bewegung in % seit dem Setzen", stufen: "Stufen-Alarm: meldet sich schrittweise bis zum Ziel" };

function alarme() {
  const l = (S.alarme ??= []);
  if (typeof alarmMerk !== "undefined" && alarmMerk?.s !== S) alarmeMerken();   // 0.139: Stand vor der ersten Aenderung
  // Uebernahme der alten Felder (Watchlist bis 0.61, Positionen 0.61) - laeuft bei jedem Aufruf, auch nach Import alter Sicherungen
  for (const w of S.watchlist || []) {
    if (w.kaufMarke != null) l.push({ id: neueId("a"), name: "Kaufmarke", bezug: "w:" + w.id, art: "unter", wert: w.kaufMarke, an: true, erstellt: heute() });
    if (w.verkaufMarke != null) l.push({ id: neueId("a"), name: "Verkaufsmarke", bezug: "w:" + w.id, art: "ueber", wert: w.verkaufMarke, an: true, erstellt: heute() });
    delete w.kaufMarke; delete w.verkaufMarke;
  }
  for (const [did, d] of Object.entries(S.depots || {}))
    for (const [iid, i] of Object.entries(d.instrumente || {})) {
      if (i.alarmUnter != null) l.push({ id: neueId("a"), name: "Alarm unter", bezug: `p:${did}:${iid}`, art: "unter", wert: i.alarmUnter, an: true, erstellt: heute() });
      if (i.alarmUeber != null) l.push({ id: neueId("a"), name: "Alarm über", bezug: `p:${did}:${iid}`, art: "ueber", wert: i.alarmUeber, an: true, erstellt: heute() });
      delete i.alarmUnter; delete i.alarmUeber;
    }
  // eingefuegte "prozent"-Alarme ohne Ausgangskurs bekommen ihn, sobald der Wert einen Kurs hat
  for (const a of l) if (a.art === "prozent" && !(a.basis > 0)) { const w = alarmWert(a.bezug); if (w && w.kurs > 0) { a.basis = w.kurs; a.basisBezug = a.bezug; } }
  return l;
}

// 0.107 (Wunsch 12.12.): Stufen-Alarm - meldet sich ab dem Startkurs und dann bei jeder Stufe naeher am Ziel:
// grob (z. B. alle 0,5 %) bis "fein ab", danach fein (z. B. alle 0,1 %) bis zum Ziel. Abstand in % vom Zielkurs.
// Gleiche Regel im Hintergrund (Wachter.java stufenListe) und in der Docker-Version (chart-analyst app.js stufenListe).
function stufenListe(a) {
  const Z = +a.ziel, S = +a.start, g = +a.grob, f = +a.fein;
  if (!(Z > 0 && S > 0 && S !== Z && g > 0 && f > 0)) return null;
  const r = Math.sign(S - Z), ab = (k) => (k - Z) / Z * 100 * r;
  const dS = ab(S), dF = Math.min(Math.max(a.feinAb > 0 ? ab(+a.feinAb) : 0, 0), dS);
  const l = [];
  for (let i = 0; l.length < 200; i++) { const d = Math.round((dS - i * g) * 1e6) / 1e6; if (d <= dF + g * 0.25) break; l.push(d); }
  for (let i = 0; l.length < 400; i++) { const d = Math.round((dF - i * f) * 1e6) / 1e6; if (d <= f * 0.25) break; l.push(d); }
  l.push(0);
  return { r, ab, l, kurs: (d) => Z * (1 + r * d / 100) };
}
// 0.111 (Wunsch 13.12.): Alarm wahlweise in US-Dollar - Marken, Zonen und Stufen in $, geprueft am Euro-Kurs x EUR/USD
// (Kurs vom letzten "Kurse & Daten aktualisieren"; Krypto/US-Aktien: psychologische Marken liegen meist in $). Bewegung in % bleibt waehrungsfrei.
const ALARM_USD_ARTEN = ["unter", "ueber", "zone", "stufen"];
const alarmUsd = (a) => a?.waehrung === "USD" && ALARM_USD_ARTEN.includes(a.art);
const eurUsdJetzt = () => { const k = EIN().eurUsd?.kurs; return k > 0 ? k : null; };
function fUsdZahl(x) {
  const b = Math.abs(x), st = b >= 1 || b === 0 ? 2 : Math.min(10, Math.max(2, 3 - Math.floor(Math.log10(b))));
  return new Intl.NumberFormat(LOC(), { minimumFractionDigits: st, maximumFractionDigits: st }).format(x) + "\u00a0$";
}
const kursUsd = (x) => verstecktAuch("kurse") ? ZU : x == null || isNaN(x) ? "–" : fUsdZahl(x);
/** Kurs eines Alarms in seiner Waehrung (EUR oder USD); null, wenn fuer $ noch kein EUR/USD-Kurs da ist. */
function alarmKurs(a, kursEur) {
  if (kursEur == null || !(kursEur > 0)) return null;
  if (!alarmUsd(a)) return kursEur;
  const fx = eurUsdJetzt(); return fx ? kursEur * fx : null;
}
/** Betrag eines Alarms formatiert: $ mit Euro dahinter (≈), sonst Euro. roh = fuer die Benachrichtigung (nie verdeckt). */
function alarmBetrag(a, x, roh = false, mitEuro = true) {
  if (!alarmUsd(a)) return roh ? fEur.format(x) : kursE(x);
  const fx = eurUsdJetzt(), d = roh ? fUsdZahl(x) : kursUsd(x);
  return mitEuro && fx ? `${d} (≈ ${roh ? fEur.format(x / fx) : kursE(x / fx)})` : d;
}

/** Vorschau im Formular: bei welchen Kursen sich der Stufen-Alarm meldet. */
function stufenVorschau(a) {
  const s = stufenListe({ ...a, fein: a.fein > 0 ? a.fein : a.grob });
  if (!s) return "";
  const k = s.l.map((d) => alarmBetrag(a, s.kurs(d), false, false));   // 0.111: in der Alarm-Waehrung
  const t = k.length > 12 ? [...k.slice(0, 7), "…", ...k.slice(-3)] : k;
  return `<p class="klein" style="margin:0">${k.length} Meldungen: <b>${t.join(" · ")}</b>${k.length >= 400 ? ' · <span class="warn-t">zu viele Stufen – Schritt größer wählen</span>' : ""}</p>`;
}

/** Wert hinter einem Alarm: Name, Ticker (nur wenn Yahoo-Kurs), Kurs in Euro, Herkunft. */
function alarmWert(bezug) {
  const [typ, a, b] = String(bezug || "").split(":");
  if (typ === "w") {
    const w = (S.watchlist || []).find((x) => x.id === a);
    return w ? alarmKennung({ name: w.name, ticker: w.kursHand ? "" : (w.ticker || ""), kurs: w.kurs, herkunft: "Watchlist" }, w.kursHand ? null : w) : null;
  }
  if (typ === "p") {
    const d = S.depots?.[a], i = d?.instrumente?.[b];
    return i ? alarmKennung({ name: i.name || b, ticker: i.ticker || "", kurs: i.kurs, herkunft: d.name }, i.kursHand ? null : i) : null;
  }
  if (typ === "b") {   // 0.93: Basiswert eines Hebelprodukts (Alarm aus „📍 Mein Trade“), Kurs in Euro umgerechnet
    const d = S.depots?.[a], i = d?.instrumente?.[b], dv = i?.derivat;
    if (!dv?.basisTicker) return null;
    return alarmKennung({ name: (dv.basisName || dv.basisTicker) + " (Basiswert)", ticker: dv.basisTicker, kurs: dv.basisKurs > 0 && dv.fx > 0 ? dv.basisKurs / dv.fx : null, herkunft: d.name }, null);
  }
  return null;
}
/** 0.91: Kennung fuer Hintergrund-Alarm und Ton - Yahoo-Ticker oder (ohne Ticker) "ISIN:…" mit Kurs der Broker-Boerse (Onvista). */
function alarmKennung(w, quelle) {
  if (quelle && istKursIndex(quelle) && quelle.faktorEUR > 0) { w.faktorEUR = quelle.faktorEUR; w.waehrung = quelle.waehrung; }
  if (quelle && istIsin(quelle.isin) && ["STOCK", "FUND"].includes(quelle.onvistaArt)) { w.isin = quelle.isin; w.oart = quelle.onvistaArt; }
  w.kennung = w.ticker || (w.isin ? "ISIN:" + w.isin : "");
  return w;
}

/** Alle waehlbaren Werte: Watchlist und alle Depots (Werte mit Kurs oder Ticker). */
function alarmWerteListe() {
  const l = (S.watchlist || []).map((w) => ({ bezug: "w:" + w.id, name: w.name, herkunft: "Watchlist" }));
  for (const [did, d] of Object.entries(S.depots || {}))
    for (const [iid, i] of Object.entries(d.instrumente || {}))
      if (i.ticker || i.kurs != null) l.push({ bezug: `p:${did}:${iid}`, name: i.name || iid, herkunft: d.name });
  for (const [did, d] of Object.entries(S.depots || {}))
    for (const [iid, i] of Object.entries(d.instrumente || {}))
      if (i.derivat?.basisTicker) l.push({ bezug: `b:${did}:${iid}`, name: (i.derivat.basisName || i.derivat.basisTicker) + " (Basiswert)", herkunft: d.name });
  return l.sort((x, y) => (x.name || "").localeCompare(y.name || "", "de"));
}

/** Zustand eines Alarms beim aktuellen Kurs: erreicht ja/nein und Abstand in % (positiv = Kurs muss steigen). */
function alarmStand(a, kurs) {
  if (a?.art !== "prozent") kurs = alarmKurs(a, kurs);   // 0.111: $-Alarm am Dollar-Kurs pruefen
  if (kurs == null || !(kurs > 0)) return { erreicht: false, abstand: null };
  if (a.art === "unter") return { erreicht: kurs <= a.wert, abstand: (a.wert / kurs - 1) * 100 };
  if (a.art === "ueber") return { erreicht: kurs >= a.wert, abstand: (a.wert / kurs - 1) * 100 };
  if (a.art === "zone") {
    const lo = Math.min(a.von, a.bis), hi = Math.max(a.von, a.bis);
    return { erreicht: kurs >= lo && kurs <= hi, abstand: kurs < lo ? (lo / kurs - 1) * 100 : kurs > hi ? (hi / kurs - 1) * 100 : 0 };
  }
  if (a.art === "prozent" && a.basis > 0) {
    const jetzt = (kurs / a.basis - 1) * 100;
    return { erreicht: a.prozent < 0 ? jetzt <= a.prozent + 1e-9 : jetzt >= a.prozent - 1e-9, abstand: null, bewegung: jetzt };   // 1e-9: Rundung (90/100-1 = -9,999…)
  }
  if (a.art === "stufen") {   // 0.107
    const s = stufenListe(a);
    if (!s) return { erreicht: false, abstand: null };
    const d = s.ab(kurs), n = s.l.filter((x) => d <= x + 1e-9).length;
    return { erreicht: n === s.l.length, abstand: (a.ziel / kurs - 1) * 100, stufe: n, stufen: s.l.length };
  }
  return { erreicht: false, abstand: null };
}

/** Bedingung als kurzer Text (Euro). */
function alarmBedingung(a, roh = false) {
  // roh: fuer die Benachrichtigung - nie verdeckt (Schalter "Betraege aus" gilt nur fuer die Anzeige)
  const k = (x) => alarmBetrag(a, x, roh, false), p = (x) => roh ? (x > 0 ? "+" : "") + fPct.format(x) + " %" : pct(x);   // 0.111: $ oder €
  if (a.art === "prozent") return `${p(a.prozent)} ab ${roh ? fEur.format(a.basis) : kursE(a.basis)}`;
  if (a.art === "unter") return `unter ${k(a.wert)}`;
  if (a.art === "ueber") return `über ${k(a.wert)}`;
  if (a.art === "zone") return `Zone ${k(Math.min(a.von, a.bis))} – ${k(Math.max(a.von, a.bis))}`;
  if (a.art === "prozent") return `${p(a.prozent)} ab ${k(a.basis)}`;
  if (a.art === "stufen") { const q = (x) => fPct.format(x) + " %";   // 0.107
    return `Stufen bis ${k(a.ziel)} ab ${k(a.start)}, alle ${q(a.grob)}${a.feinAb > 0 ? `, ab ${k(a.feinAb)} alle ${q(a.fein)}` : ""}`; }
  return "";
}

/** Erreichte, eingeschaltete Alarme eines Bezugs (fuer die Markierung in der Watchlist). */
function alarmeErreicht(bezug) {
  const w = alarmWert(bezug);
  return alarme().filter((a) => a.bezug === bezug && a.an !== false && w && alarmStand(a, w.kurs).erreicht);
}

function alarmZeile(a) {
  const w = alarmWert(a.bezug);
  const st = alarmStand(a, w?.kurs);
  const zustand = a.an === false && a.aus ? `<span class="marke-status st-pruefen">ausgelöst ${new Date(a.aus.t).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>` : a.an === false ? `<span class="marke-status st-ok">aus</span>`
    : st.erreicht ? `<span class="marke-status st-pruefen">erreicht</span>` : "";
  const abstand = st.bewegung != null ? `<span>bisher ${pct(st.bewegung)}</span>`
    : st.abstand != null && !st.erreicht ? `<span>noch ${pct(st.abstand)}${st.stufen ? ` · Stufe ${st.stufe}/${st.stufen}` : ""}</span>` : "";
  return `
    <button class="zeile" data-alarm="${esc(a.id)}" style="grid-template-columns:minmax(0,1fr) auto">
      <span style="min-width:0"><span class="titel"><span data-kein-tr>${esc(a.name || "Alarm")}</span>${zustand}</span>
        <span class="unter"><span data-kein-tr>${esc(w ? w.name : "Wert fehlt")}</span> · <span>${alarmBedingung(a)}</span>${w?.herkunft ? ` · <span class="marke-status" data-kein-tr>${w.herkunft === "Watchlist" ? "👁 Watchlist" : "💼 " + esc(w.herkunft)}</span>` : ""}${w && !w.kennung ? ' · <span class="warn-t">ohne Ticker/ISIN: nur in der App</span>' : ""}</span></span>
      <span class="rechts"><b>${w && w.kurs != null ? (alarmUsd(a) && alarmKurs(a, w.kurs) != null ? kursUsd(alarmKurs(a, w.kurs)) : kursE(w.kurs)) : "kein Kurs"}</b>${alarmUsd(a) && w?.kurs != null ? `<span class="alarm-eur"> = ${kursE(w.kurs)}${abstand ? " · " : ""}</span>` : ""}${abstand}</span>
    </button>`;
}

/** 0.110 (Wunsch 12.12.): Alarme nach Herkunft getrennt – je Depot und Watchlist ein Block mit Ueberschrift. */
function alarmGruppen(l) {
  const g = new Map();
  for (const a of l) { const h = alarmWert(a.bezug)?.herkunft || "Wert fehlt"; if (!g.has(h)) g.set(h, []); g.get(h).push(a); }
  const reihe = [...g.keys()].sort((x, y) => (x === "Watchlist" ? -1 : y === "Watchlist" ? 1 : x === "Wert fehlt" ? 1 : y === "Wert fehlt" ? -1 : x.localeCompare(y, "de")));
  return reihe.map((h) => `<h3 class="alarm-gruppe" style="margin:12px 4px 6px;font-size:15px">${h === "Watchlist" ? "👁 <span>Watchlist</span>" : h === "Wert fehlt" ? "⚠️ <span>Wert fehlt</span>" : "💼 <span data-kein-tr>" + esc(h) + "</span>"} <span class="klein">${g.get(h).length}</span></h3>
    <section class="karte liste">${g.get(h).map(alarmZeile).join("")}</section>`).join("");
}

/** Reiter "🔔 Alarme" der Watchlist. */
function alarmSeite() {
  const l = [...alarme()].sort((x, y) => ((alarmWert(x.bezug)?.name || "").localeCompare(alarmWert(y.bezug)?.name || "", "de")) || (x.name || "").localeCompare(y.name || "", "de"));
  const erreicht = l.filter((a) => a.an !== false && alarmStand(a, alarmWert(a.bezug)?.kurs).erreicht).length;
  return `
    <h2>Alarme <span>${l.length}${erreicht ? ` · <span class="warn-t">${erreicht} erreicht</span>` : ""}</span></h2>
    <button class="knopf" data-ziel="alarmeinst" style="width:100%;margin-bottom:8px">⚙️ Alarm-Einstellungen: Lautstärke, Vibration, eigene Töne</button>
    ${alarmGruppen(l)}<section class="karte liste" ${l.length ? "hidden" : ""}>${"" ||
      `<p class="klein" style="margin:8px">Noch keine Alarme. Unten rechts auf + tippen: Wert wählen, Namen geben (z. B. „Kaufzone“, „Stop“, „Ziel 1“) und Marke, Zone oder Bewegung in % festlegen. Pro Wert gehen beliebig viele Alarme.</p>`}</section>
    ${chartAlarmZeile()}
    ${alarmToeneKarte(l)}
    <div class="zwei"><button class="knopf" data-alarm-import="auf">📥 Alarme einfügen</button>
      <button class="knopf" data-alarm-teilen="alle" ${l.length ? "" : "disabled"}>📤 Alle teilen</button></div>
    ${ui.alarmImport ? `<section class="karte formular" style="margin-top:10px">
      <label>Alarme als Text einfügen (eine Zeile je Alarm)<textarea id="alarm-import-text" rows="7" placeholder="Bitcoin | BTC-EUR | Kaufzone | zone 54.000 bis 56.000"></textarea></label>
      <p class="klein" style="margin:0">Aufbau: <b>Wert | Ticker | Name | Bedingung</b>. Bedingung: „unter 1.300“, „über 1.650“, „zone 1.380 bis 1.420“ oder „prozent -10“. Gibt es den Wert noch nicht, kommt er in die Watchlist. Der Text enthält nur Namen und Kurse – keine Beträge.</p>
      <div class="zwei"><button class="knopf haupt" data-alarm-import="los">Übernehmen</button><button class="knopf" data-alarm-import="zu">Abbrechen</button></div></section>` : ""}
    ${legende(["Geprüft wird bei jedem „Kurse & Daten aktualisieren“ (oben rechts 🔄) – erreichte Alarme stehen hier und in der Watchlist.",
      "Mit eingeschalteten Benachrichtigungen (⚙️ → Mehr → 🔔) meldet sich das Handy zusätzlich. Android prüft dafür nur alle paar Stunden – kein Sekunden-Alarm wie in einer Trading-App.",
      "Ein Alarm meldet sich einmal und ist wieder scharf, sobald der Kurs die Marke oder Zone verlassen hat.",
      "Der Hintergrund prüft Werte mit Yahoo-Ticker oder ISIN (Kurs der Broker-Börse). Werte mit Handkurs prüft nur die App selbst.",
      "Teilen und Einfügen geht als einfacher Text (unverschlüsselt) – so kannst du einzelne Alarme weitergeben oder dir selbst schicken. Er enthält nur Wert, Ticker, Name und Kurs-Marken."], "ℹ️ So funktionieren die Alarme")}
    <button class="fab" data-alarm="neu" aria-label="Alarm hinzufügen">+</button>`;
}

// 0.80 (Vorgabe 23.11.): eigene Alarm-Toene je Wert - res/raw/ton_1..26.wav, selbst erzeugt (werkzeuge/toene_bauen.py)
const ALARM_TOENE = ["Zweiklang hoch", "Zweiklang tief", "Dreifach-Piep", "Glocke", "Aufsteigend", "Absteigend", "Klopfen", "Sirene kurz",
  "Gong", "Kasse", "Tropfen", "Trommel", "Gewinn", "Summer", "Doppel-Piep", "Wah-Wah-Gitarre (Meme)",
  "⬆ Rauf: ein langer Zug", "⬇ Runter: ein langer Zug", "⬆ Rauf: zweimal", "⬇ Runter: zweimal", "⬆ Rauf: dreimal kurz", "⬇ Runter: dreimal kurz",
  "⬆ Rauf: Treppe mit fünf Stufen", "⬇ Runter: Treppe mit fünf Stufen", "⬆ Rauf: klopf, klopf, hoch", "⬇ Runter: klopf, klopf, tief"];   // 0.139: ab 9, 0.141: ab 16 dieselben Klaenge wie im Chart Analyst
function alarmToeneKarte(l) {
  const werte = new Map();
  for (const a of l) { const w = alarmWert(a.bezug); if (w && w.kennung && !werte.has(w.kennung)) werte.set(w.kennung, w.name); }
  if (!l.length) return "";
  const toene = EIN().alarmToene || {}, hoeren = !!(APP && (APP.tonProbe || APP.tonVorhoeren));
  const zeilen = [...werte].map(([ticker, name]) => {
    const t = +toene[ticker] || 0, zwei = (EIN().alarmToeneRicht || {})[ticker];
    return `<div class="zeile" style="grid-template-columns:minmax(0,1fr) auto auto;gap:8px;align-items:center">
      <span style="min-width:0"><span class="titel">${esc(name)}</span><span class="unter">${esc(ticker.replace(/^ISIN:/, "ISIN "))}</span></span>
      <select data-alarm-ton="${esc(ticker)}" aria-label="Ton wählen" style="max-width:min(9em,30vw)">${zwei ? `<option value="-1" selected>${tr("steigt/fällt verschieden")}</option>` : ""}${tonOptionen(zwei ? 0 : tonGueltig(t), tr("Standard-Ton"))}</select>
      ${hoeren ? `<button class="knopf klein" type="button" data-ton-hoeren="${esc(ticker)}" ${t ? "" : "disabled"}>▶ Anhören</button>` : ""}</div>`;
  }).join("");
  return `<h2>🔊 Ton je Wert</h2><section class="karte liste">${zeilen || `<p class="klein" style="margin:8px">Töne gibt es für Werte mit Yahoo-Ticker oder ISIN (nur die prüft der Hintergrund).</p>`}
    <p class="klein" style="margin:8px">Jeder Wert kann einen eigenen Ton bekommen – so hörst du am Klang, welcher Wert sich meldet. Im einzelnen Alarm lässt sich zusätzlich ein eigener Ton wählen (z. B. Stop anders als Ziel); der gilt dann vor dem Ton des Werts. Melden sich mehrere gleichzeitig, kommen die Töne nacheinander (ca. 2 Sekunden Abstand). Lautstärke und Ton lassen sich zusätzlich in den Android-Einstellungen je Kanal ändern.</p>
    ${hoeren ? "" : `<p class="klein" style="margin:8px">Anhören geht nur in der Android-App – der Desktop hat keine Benachrichtigungen.</p>`}</section>`;
}
document.addEventListener("change", (ev) => {
  const t = ev.target.dataset?.alarmTon;
  if (t == null) return;
  const n = +ev.target.value;
  const m = (S.einstellungen ||= {}).alarmToene ||= {};
  if (n === -1) return;
  if (tonGueltig(n)) m[t] = n; else delete m[t];
  if (S.einstellungen.alarmToeneRicht) delete S.einstellungen.alarmToeneRicht[t];
  toeneGeaendert(); sichern(); if (typeof wachterAbgleich === "function") wachterAbgleich();
  if (tonGueltig(n)) tonAnhoeren(n);
  meldung("Ton gespeichert."); zeichnen();
});
document.addEventListener("click", (ev) => {
  const b = ev.target.closest?.("[data-ton-hoeren]");
  if (!b) return;
  const n = tonGueltig((EIN().alarmToene || {})[b.dataset.tonHoeren]);
  if (n) tonAnhoeren(n);
});
document.addEventListener("click", (ev) => {
  if (!ev.target.closest?.("[data-alarm-ton-hoeren]")) return;
  const f = document.getElementById("alarm-form"), n = f ? +new FormData(f).get("ton") || 0 : 0;
  if (!n) return meldung("Erst einen Ton wählen – „wie beim Wert“ spielt den Ton des Werts.");
  tonAnhoeren(n);
});

// ------------------------------------------------------------ 0.101 (Wunsch 09.12.): Alarm-Einstellungen unter ⚙️ Einstellungen
// Lautstaerke, Vibration, Standard-Ton, eigene Toene (MP3 usw., nur auf dem Handy) und alle Alarme an einem Ort.
// Den Ton spielt die App selbst (Android: stiller Kanal + MediaPlayer), damit Lautstaerke und eigene Toene gehen.
const EIGEN_VON = 101, EIGEN_MAX = 5;
const KLANG_STD = { lautstaerke: 80, vibration: "normal", standardTon: 0, wiederholen: true };   // 0.102: Ton in Schleife bis „Alarm aus“
const KLANG_VIB = { aus: "aus", leicht: "leicht", normal: "normal", stark: "stark" };
const alarmKlang = () => ({ ...KLANG_STD, ...(EIN().alarmKlang || {}) });
const eigeneToene = () => (EIN().eigeneToene || []).filter((t) => t && t.nr >= EIGEN_VON && t.nr < EIGEN_VON + EIGEN_MAX);
/** Gueltige Ton-Nummer (1..8 eingebaut, 101..105 eigene) oder 0. */
function tonGueltig(n) { n = +n || 0; return (n >= 1 && n <= ALARM_TOENE.length) || n === 99 /* kein Ton */ || eigeneToene().some((t) => t.nr === n) ? n : 0; }
/** <option>-Liste: leer = Text fuer 0, danach eingebaute und eigene Toene. */
function tonOptionen(aktuell, leer) {
  const a = +aktuell || 0, eig = eigeneToene();
  return `<option value="0">${leer}</option>${ALARM_TOENE.map((n, i) => `<option value="${i + 1}" ${a === i + 1 ? "selected" : ""}>${n}</option>`).join("")}<option value="99" ${a === 99 ? "selected" : ""}>– kein Ton –</option>`
    + (eig.length ? `<optgroup label="${tr("Eigene Töne")}">${eig.map((t) => `<option value="${t.nr}" ${a === t.nr ? "selected" : ""} data-kein-tr>🎵 ${esc(t.name)}</option>`).join("")}</optgroup>` : "");
}
/** Ton anhoeren - mit Lautstaerke aus den Alarm-Einstellungen, ohne Vibration. */
function tonAnhoeren(n) {
  if (!APP || +n === 99) return;
  if (APP.tonProbe) return APP.tonProbe(+n || 0, alarmKlang().lautstaerke, "aus");
  if (APP.tonVorhoeren && n >= 1 && n <= ALARM_TOENE.length) APP.tonVorhoeren(+n);
}
/** Nach Neuinstallation/Wiederherstellen: eigene Toene ohne Datei auf diesem Handy aus der Liste nehmen. */
function eigeneToeneAbgleichen() {
  if (!APP || !APP.toeneVorhanden) return;
  let da = []; try { da = JSON.parse(APP.toeneVorhanden() || "[]"); } catch { return; }
  const e = S.einstellungen ||= {}, vorher = (e.eigeneToene || []).length;
  e.eigeneToene = eigeneToene().filter((t) => da.includes(t.nr));
  if (e.eigeneToene.length !== vorher) { tonVerweiseAufraeumen(); sichern(); }
}
/** Verweise auf geloeschte eigene Toene entfernen (Wert, Alarm, Standard). */
function tonVerweiseAufraeumen() {
  const e = S.einstellungen ||= {};
  for (const [k, v] of Object.entries(e.alarmToene || {})) if (!tonGueltig(v)) delete e.alarmToene[k];
  for (const a of S.alarme || []) if (a.ton && !tonGueltig(a.ton)) delete a.ton;
  if (e.alarmKlang && e.alarmKlang.standardTon && !tonGueltig(e.alarmKlang.standardTon)) e.alarmKlang.standardTon = 0;
  for (const [k, v] of Object.entries(e.alarmRichtung || {})) if (v && !tonGueltig(v)) delete e.alarmRichtung[k];
}

function alarmEinstellungenSeite() {
  eigeneToeneAbgleichen();
  const k = alarmKlang(), eig = eigeneToene(), handy = !!(APP && APP.tonProbe), filter = ui.alarmFilter || "alle";
  const alle = [...alarme()].sort((x, y) => ((alarmWert(x.bezug)?.name || "").localeCompare(alarmWert(y.bezug)?.name || "", "de")) || (x.name || "").localeCompare(y.name || "", "de"));
  const erreicht = (a) => a.an !== false && alarmStand(a, alarmWert(a.bezug)?.kurs).erreicht;
  const l = alle.filter((a) => filter === "an" ? a.an !== false : filter === "aus" ? a.an === false : filter === "erreicht" ? erreicht(a) : true);
  const zahl = { alle: alle.length, an: alle.filter((a) => a.an !== false).length, aus: alle.filter((a) => a.an === false).length, erreicht: alle.filter(erreicht).length };
  const h = hinweise(), aus = sicherheitStatus().netzAus;
  return `
    <h2><button class="knopf klein" data-ziel="einstellungen">‹ Einstellungen</button><span>🔔 Alarm-Einstellungen</span></h2>
    ${!handy ? `<section class="karte"><p class="klein" style="margin:0">Ton, Lautstärke, Vibration und eigene Töne gibt es nur in der Android-App – der Desktop hat keine Benachrichtigungen. Deine Alarme kannst du hier trotzdem verwalten.</p></section>` : ""}
    <h2>🔊 Ton &amp; Vibration</h2>
    <section class="karte formular">
      <label>Lautstärke: <b id="klang-wert">${k.lautstaerke} %</b><input type="range" id="klang-lautstaerke" min="0" max="100" step="5" value="${k.lautstaerke}" ${handy ? "" : "disabled"} style="width:100%"></label>
      <p class="klein" style="margin:0">100 % = Benachrichtigungs-Lautstärke deines Handys. 0 % = kein Ton, nur Vibration.</p>
      <div><span class="klein">Vibration</span>
        <div class="reiter" style="flex-wrap:wrap;margin:4px 0 0">${Object.entries({ aus: "aus", leicht: "leicht", normal: "normal", stark: "stark" }).map(([w, t]) =>
          `<button type="button" data-klang-vib="${w}" class="${k.vibration === w ? "aktiv" : ""}" ${handy ? "" : "disabled"}>${t}</button>`).join("")}</div></div>
      <label>Standard-Ton für Alarme<select id="klang-standard" ${handy ? "" : "disabled"}>${tonOptionen(tonGueltig(k.standardTon), tr("Handy-Ton"))}</select></label>
      <p class="klein" style="margin:0">Gilt, wenn weder der Alarm noch der Wert einen eigenen Ton hat.</p>
      <div><b>Töne je Ereignis</b><p class="klein" style="margin:2px 0 6px">So hörst du, was passiert ist, ohne hinzusehen. Gilt auf allen verbundenen Geräten und im Chart Analyst.</p>
        ${Object.entries({ hoch: "📈 Kurs steigt auf die Marke", runter: "📉 Kurs fällt auf die Marke", tp: "🎯 Take-Profit", sl: "🛑 Stop-Loss" }).map(([w, t]) => `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end;margin-bottom:6px"><label>${t}<select data-ton-ereignis="${w}">${tonOptionen(tonGueltig(alarmRichtung()[w]), tr("Standard-Ton"))}</select></label>
          ${handy ? `<button class="knopf klein" type="button" data-ton-ereignis-hoeren="${w}" aria-label="Anhören">▶</button>` : ""}</div>`).join("")}
        <label class="zeile" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer;padding:0;margin:4px 0 8px">
          <span style="min-width:0"><span class="titel">🗣 Stimme sagt dazu, was passiert</span><span class="unter">Nach dem Ton, zum Beispiel „Bitcoin steigt“. Die Stimme liegt in der App, nichts geht ins Internet.</span></span>
          <input type="checkbox" id="klang-ansage" ${EIN().alarmAnsage === true ? "checked" : ""} style="width:26px;height:26px"></label>
        ${APP?.tonMitAnsage ? `<div class="zwei" style="margin-bottom:8px"><button class="knopf klein" type="button" data-ansage-probe="ueber">▶ Bitcoin steigt</button><button class="knopf klein" type="button" data-ansage-probe="unter">▶ Bitcoin fällt</button></div>` : ""}
        <p class="klein" style="margin:0">Take-Profit klingt bei Alarmen, deren Name mit „Ziel“, „TP“ oder „Teilverkauf“ beginnt, Stop-Loss bei „Stop“ oder „SL“.</p></div>
      <label class="zeile" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer;padding:0">
        <span style="min-width:0"><span class="titel">🔁 Ton wiederholen, bis du den Alarm wegklickst</span><span class="unter">Kurze Töne (z. B. 1 Sekunde Sirene) laufen in Schleife – bis „Alarm aus“, Wegwischen oder Öffnen, höchstens 5 Minuten. Aus = Ton einmal, höchstens 10 Sekunden.</span></span>
        <input type="checkbox" id="klang-wiederholen" ${k.wiederholen ? "checked" : ""} ${handy ? "" : "disabled"} style="width:26px;height:26px"></label>
      ${handy ? `<button class="knopf" type="button" data-klang-probe="1" style="width:100%">▶ Probe: Ton und Vibration</button>` : ""}
      <p class="klein" style="margin:0">Lautlos-Modus und „Nicht stören“ gelten weiter: dann kein Ton (bei „Vibrieren“ nur Vibration).</p>
    </section>
    <h2>🎵 Eigene Töne <span>${eig.length} / ${EIGEN_MAX}</span></h2>
    <section class="karte liste">
      ${eig.map((t) => `<div class="zeile" style="grid-template-columns:minmax(0,1fr) auto auto auto;gap:6px;align-items:center">
        <span style="min-width:0"><span class="titel" data-kein-tr>🎵 ${esc(t.name)}</span></span>
        <button class="knopf klein" type="button" data-ton-eigen-hoeren="${t.nr}" aria-label="Anhören">▶</button>
        <button class="knopf klein" type="button" data-ton-eigen-name="${t.nr}" aria-label="Umbenennen">✏️</button>
        <button class="knopf klein gefahr" type="button" data-ton-eigen-weg="${t.nr}" aria-label="Löschen">🗑</button></div>`).join("")}
      <div style="padding:8px"><button class="knopf haupt" type="button" data-ton-eigen-neu="1" style="width:100%" ${handy && eig.length < EIGEN_MAX ? "" : "disabled"}>🎵 Ton hinzufügen (MP3, WAV …)</button></div>
      <p class="klein" style="margin:8px">MP3, WAV, M4A oder OGG, höchstens 8 MB, bis zu ${EIGEN_MAX} Töne. Gespielt werden höchstens 10 Sekunden. Die Dateien bleiben nur auf diesem Handy – sie sind nicht in der Sicherung.</p>
    </section>
    <h2>🔔 Alle Alarme <span>${alle.length}${zahl.erreicht ? ` · <span class="warn-t">${zahl.erreicht} erreicht</span>` : ""}</span></h2>
    <div class="reiter" style="flex-wrap:wrap;margin:0 0 8px">${Object.entries({ alle: "alle", an: "an", aus: "aus", erreicht: "erreicht" }).map(([w, t]) =>
      `<button type="button" data-alarm-filter="${w}" class="${filter === w ? "aktiv" : ""}">${t} (${zahl[w]})</button>`).join("")}</div>
    <section class="karte liste">${l.map((a) => `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center">${alarmZeile(a)}
        <label style="padding:0 10px;cursor:pointer" title="${tr("Alarm an/aus")}"><input type="checkbox" data-alarm-an="${esc(a.id)}" ${a.an !== false ? "checked" : ""} aria-label="${tr("Alarm an/aus")}" style="width:24px;height:24px"></label></div>`).join("")
      || `<p class="klein" style="margin:8px">${alle.length ? "Keine Alarme in dieser Auswahl." : "Noch keine Alarme."}</p>`}
      <div style="padding:8px"><button class="knopf haupt" type="button" data-alarm="neu" style="width:100%">+ Neuer Alarm</button></div>
      <p class="klein" style="margin:8px">Antippen = bearbeiten oder löschen. Der Schalter rechts schaltet einen Alarm aus, ohne ihn zu löschen.</p></section>
    ${alle.length ? `<div class="zwei"><button class="knopf" type="button" data-alarm-alle="an">Alle an</button><button class="knopf" type="button" data-alarm-alle="aus">Alle aus</button></div>` : ""}
    ${alarmToeneKarte(alle)}
    <h2>📲 Benachrichtigungen</h2>
    <section class="karte">
      <p class="klein" style="margin-top:0">${aus ? "Internet ist in der App aus – Alarme prüft dann nur die App selbst." : !h.an ? "Benachrichtigungen sind aus – Alarme siehst du nur in der App." : !h.marken ? "Benachrichtigungen sind an, Alarme aber ausgeschaltet." : `✓ Das Handy meldet Alarme – Prüfung etwa alle ${minutenText(pruefMinuten(h))}`}</p>
      <button class="knopf" data-ziel="hinweise" style="width:100%">🔔 Benachrichtigungen einrichten</button></section>`;
}

document.addEventListener("input", (ev) => {
  if (ev.target.id !== "klang-lautstaerke") return;
  const w = document.getElementById("klang-wert"); if (w) w.textContent = ev.target.value + " %";
});
function klangSetzen(teil, probe = true) {
  const e = S.einstellungen ||= {};
  e.alarmKlang = { ...alarmKlang(), ...teil };
  sichern(); if (typeof wachterAbgleich === "function") wachterAbgleich();
  const k = alarmKlang();
  if (probe && APP && APP.tonProbe) APP.tonProbe(tonGueltig(k.standardTon), k.lautstaerke, teil.vibration ? k.vibration : "aus");
  zeichnen();
}
document.addEventListener("change", (ev) => {
  const id = ev.target.id;
  if (id === "klang-lautstaerke") return klangSetzen({ lautstaerke: Math.max(0, Math.min(100, Math.round(+ev.target.value || 0))) });
  if (id === "klang-standard") return klangSetzen({ standardTon: tonGueltig(ev.target.value) });
  if (id === "klang-wiederholen") return klangSetzen({ wiederholen: ev.target.checked }, false);
  if (id === "klang-ansage") { (S.einstellungen ||= {}).alarmAnsage = ev.target.checked; toeneGeaendert(); sichern(); wachterAbgleich(); meldung(ev.target.checked ? "Ansage ist an." : "Ansage ist aus."); return zeichnen(); }
  const er = ev.target.dataset?.tonEreignis;
  if (er) { const n = tonGueltig(ev.target.value); ((S.einstellungen ||= {}).alarmRichtung ||= {})[er] = n; toeneGeaendert(); sichern(); wachterAbgleich(); if (n) tonAnhoeren(n); meldung("Ton gespeichert."); return zeichnen(); }
  const an = ev.target.dataset?.alarmAn;
  if (an) {
    const a = alarme().find((x) => x.id === an); if (!a) return;
    a.an = ev.target.checked; sichern(); if (typeof wachterAbgleich === "function") wachterAbgleich();
    meldung(a.an ? "Alarm eingeschaltet." : "Alarm ausgeschaltet."); zeichnen();
  }
});
document.addEventListener("click", (ev) => {
  const t = (s) => ev.target.closest?.(s);
  let x;
  if ((x = t("[data-klang-vib]"))) return klangSetzen({ vibration: KLANG_VIB[x.dataset.klangVib] || "normal" });
  if ((x = t("[data-ansage-probe]"))) { // Ton von Bitcoin samt Stimme, auch wenn die Ansage noch aus ist
    const a = { art: x.dataset.ansageProbe, name: "" }, k = [...tonWerte()].find(([, b]) => b === "BTC")?.[0] || "", seite = a.art === "ueber" ? "hoch" : "runter";
    return APP.tonMitAnsage(alarmTonFuer(a, k), alarmKlang().lautstaerke, `st_${sprache() === "en" ? "en" : "de"}_btc_${seite}`);
  }
  if ((x = t("[data-ton-ereignis-hoeren]"))) return tonAnhoeren(tonGueltig(alarmRichtung()[x.dataset.tonEreignisHoeren]) || tonGueltig(alarmKlang().standardTon));
  if (t("[data-klang-probe]")) { const k = alarmKlang(); if (APP && APP.tonProbe) APP.tonProbe(tonGueltig(k.standardTon), k.lautstaerke, k.vibration); return; }
  if ((x = t("[data-alarm-filter]"))) { ui.alarmFilter = x.dataset.alarmFilter; return zeichnen(); }
  if ((x = t("[data-alarm-alle]"))) {
    const an = x.dataset.alarmAlle === "an";
    for (const a of alarme()) a.an = an;
    sichern(); if (typeof wachterAbgleich === "function") wachterAbgleich();
    meldung(an ? "Alle Alarme eingeschaltet." : "Alle Alarme ausgeschaltet."); return zeichnen();
  }
  if (t("[data-ton-eigen-neu]")) {
    if (!APP || !APP.tonWaehlen) return meldung("Nur in der Android-App.");
    const belegt = new Set(eigeneToene().map((e) => e.nr));
    let nr = 0; for (let n = EIGEN_VON; n < EIGEN_VON + EIGEN_MAX; n++) if (!belegt.has(n)) { nr = n; break; }
    if (!nr) return meldung(`Höchstens ${EIGEN_MAX} eigene Töne – erst einen löschen.`);
    return APP.tonWaehlen(nr);
  }
  if ((x = t("[data-ton-eigen-hoeren]"))) return tonAnhoeren(+x.dataset.tonEigenHoeren);
  if ((x = t("[data-ton-eigen-name]"))) {
    const e = eigeneToene().find((y) => y.nr === +x.dataset.tonEigenName); if (!e) return;
    const n = prompt(tr("Name für diesen Ton"), e.name);
    if (n == null) return;
    e.name = String(n).replace(/[<>"\n\r]/g, "").trim().slice(0, 40) || e.name;
    S.einstellungen.eigeneToene = eigeneToene().map((y) => y.nr === e.nr ? e : y);
    sichern(); return zeichnen();
  }
  if ((x = t("[data-ton-eigen-weg]"))) {
    const nr = +x.dataset.tonEigenWeg;
    if (!confirm(tr("Diesen Ton löschen? Alarme und Werte damit bekommen wieder den Standard-Ton."))) return;
    if (APP && APP.tonLoeschen) APP.tonLoeschen(nr);
    S.einstellungen.eigeneToene = eigeneToene().filter((y) => y.nr !== nr);
    tonVerweiseAufraeumen(); sichern(); if (typeof wachterAbgleich === "function") wachterAbgleich();
    meldung("Ton gelöscht."); return zeichnen();
  }
});
/** Antwort der App auf „MP3 hinzufügen“. */
window.tonGewaehlt = (roh) => {
  let r = {}; try { r = JSON.parse(roh); } catch { return; }
  const grund = { "zu groß": "Die Datei ist größer als 8 MB.", "kein Ton": "Die Datei lässt sich nicht als Ton abspielen.", "kein Platz": "Kein Platz mehr für eigene Töne." }[r.fehler];
  if (r.fehler) { if (r.fehler !== "abgebrochen") meldung(grund || "Ton konnte nicht gespeichert werden."); return; }
  const e = S.einstellungen ||= {};
  e.eigeneToene = [...eigeneToene().filter((y) => y.nr !== +r.nr), { nr: +r.nr, name: String(r.name || "Eigener Ton").slice(0, 40) }].sort((a, b) => a.nr - b.nr);
  sichern(); meldung("Ton gespeichert – du kannst ihn jetzt bei Alarmen und Werten wählen."); zeichnen();
  tonAnhoeren(+r.nr);
};

// ------------------------------------------------------------ 0.101 (Wunsch W1, 09.12.): „Quartalszahlen sind da“ – direkt ansehen
/** Werte im Bestand mit Quartalszahlen der letzten 4 Tage. */
function zahlenDa() {
  const grenze = vorTagen(4), h = heute(), aus = [], gesehen = new Set();
  for (const [did, d] of Object.entries(S.depots || {})) {
    if (d.rolle === "beobachtet") continue;
    for (const [iid, i] of Object.entries(d.instrumente || {})) {
      if (!(stueckVor(d, iid, "9999") > 1e-9)) continue;
      for (const e of i.termine?.earningsGewesen || []) {
        const schl = (i.ticker || iid) + "|" + e;
        if (e < grenze || e > h || gesehen.has(schl)) continue;
        gesehen.add(schl);
        aus.push({ did, iid, datum: e, name: i.name || iid, q: earningsErgebnis(i, e) });
      }
    }
  }
  return aus.sort((a, b) => b.datum.localeCompare(a.datum));
}
function zahlenDaKarte() {
  const l = zahlenDa();
  if (!l.length) return "";
  return `<h2>📊 Quartalszahlen sind da</h2>
    <section class="karte liste">${l.map((x) => `<button class="zeile" data-zahlen-da="${esc(x.did + "|" + x.iid + "|" + x.datum)}" style="grid-template-columns:minmax(0,1fr) auto">
      <span style="min-width:0"><span class="titel" data-kein-tr>${esc(x.name)}</span><span class="unter">${x.q ? `Ergebnis je Aktie ${fZahl.format(x.q.eps)}${x.q.erwartet != null ? " (erwartet " + fZahl.format(x.q.erwartet) + ")" : ""}` : "Auswertung noch nicht geladen – antippen"}</span></span>
      <span class="rechts"><b>${kurzDatum(x.datum)}</b>›</span></button>`).join("")}</section>`;
}
/** Earnings-Karte eines Werts im Kalender oeffnen; ohne geladene Auswertung einmal nachladen. */
function zahlenZeigen(did, iid, datum) {
  zeige("kalender"); ui.kalArt = "termine"; ui.earnings = { did, iid, datum }; zeichnen(); scrollTo(0, 0);
  const i = earningsInstrument(ui.earnings);
  if (i && !earningsErgebnis(i, datum) && APP && !sicherheitStatus().netzAus) earningsAktualisieren();
}
document.addEventListener("click", (ev) => {
  const x = ev.target.closest?.("[data-zahlen-da]");
  if (!x) return;
  const [did, iid, datum] = x.dataset.zahlenDa.split("|");
  zahlenZeigen(did, iid, datum);
});
/** Ziel aus einer Benachrichtigung („earnings|TICKER|JJJJ-MM-TT“) - nach Start, Entsperren oder Antippen bei offener App. */
window.zielBereit = () => zielVerarbeiten();
function zielVerarbeiten() {
  if (!APP || !APP.zielHolen || ui.gesperrt || ui.einfuehrung) return;
  const z = String(APP.zielHolen() || "");
  const al = z.match(/^alarm\|([A-Za-z0-9_.-]{1,80})$/);
  if (al) return alarmChartZeigen(al[1]);
  const m = z.match(/^earnings\|([A-Za-z0-9.^=-]{1,20})\|(\d{4}-\d{2}-\d{2})$/);
  if (!m) return;
  const [, ticker, datum] = m;
  for (const [did, d] of Object.entries(S.depots || {}))
    for (const [iid, i] of Object.entries(d.instrumente || {})) if (i.ticker === ticker) return zahlenZeigen(did, iid, datum);
  if ((S.watchlist || []).some((w) => w.ticker === ticker)) return zahlenZeigen("w", ticker, datum);
  meldung("Diesen Wert gibt es in der App nicht mehr.");
}

/** 0.102 (Wunsch 10.12.): Alarm-Benachrichtigung angetippt -> direkt zum Chart des Werts (Position: „Mein Trade“, Watchlist: Detail),
 *  Kurse gleich frisch holen. */
function alarmChartZeigen(id) {
  const a = alarme().find((x) => x.id === id);
  if (!a) return meldung("Diesen Alarm gibt es in der App nicht mehr.");
  const [typ, x, y] = String(a.bezug || "").split(":");
  if ((typ === "p" || typ === "b") && S.depots?.[x]?.instrumente?.[y]) {
    zeige("positionen"); oeffnen(x); ui.detail = y; zeichnen(); scrollTo(0, 0);
  } else if (typ === "w" && (S.watchlist || []).some((w) => w.id === x)) {
    zeige("watchlist"); ui.watch = x; zeichnen(); scrollTo(0, 0);
  } else return meldung("Diesen Wert gibt es in der App nicht mehr.");
  meldung(`🔔 ${a.name || "Alarm"} – Kurs wird aktualisiert …`);
  if (typeof kurseAktualisieren === "function" && APP) kurseAktualisieren();
}

/** Kleine Liste der Alarme eines Werts (Watchlist-Eintrag oder Position) mit "+ Alarm". */
function alarmeZu(bezug) {
  const l = alarme().filter((a) => a.bezug === bezug);
  return `<h2>🔔 Alarme</h2>
    <section class="karte liste">${l.map(alarmZeile).join("") || `<p class="klein" style="margin:8px">Noch kein Alarm für diesen Wert.</p>`}
      <div style="padding:8px"><button class="knopf" type="button" data-alarm="neu" data-alarm-bezug="${esc(bezug)}" style="width:100%">+ Alarm für diesen Wert</button></div></section>`;
}

function alarmFormular() {
  const neu = ui.alarm === "neu";
  const a = ui.alarmEntwurf ??= neu ? { name: "", bezug: ui.alarmBezug || "", art: "unter", an: true }
    : { ...(alarme().find((x) => x.id === ui.alarm) || {}) };
  const z = (x) => x != null ? String(x).replace(".", ",") : "";
  const w = alarmWert(a.bezug);
  const werte = alarmWerteListe();
  const feld = (art, html) => a.art === art ? html : "";
  // 0.137: neue Alarme auf US-Indizes gleich in Dollar - dort ist 1 $ = 1 Punkt
  if (neu && a.waehrung == null && w && istKursIndex(w) && w.waehrung === "USD" && eurUsdJetzt()) a.waehrung = "USD";
  const usd = alarmUsd(a), wz = usd ? "$" : "€", fx = eurUsdJetzt();   // 0.111
  const wahl = ALARM_USD_ARTEN.includes(a.art) ? `<label>Währung der Marken<select name="waehrung" data-alarm-feld><option value="EUR" ${usd ? "" : "selected"}>Euro (€)</option><option value="USD" ${usd ? "selected" : ""}>US-Dollar ($)</option></select></label>
      ${usd ? `<p class="klein" style="margin:0">${fx ? `Geprüft am Euro-Kurs × EUR/USD: 1 € = <b>${fZahl.format(rund(fx, 4))} $</b> · Stand <b>${esc(datum(EIN().eurUsd.datum))}</b>${w?.kurs != null ? ` · jetzt <b>${kursUsd(w.kurs * fx)}</b> = ${kursE(w.kurs)}` : ""}` : `<span class="warn-t">Noch kein EUR/USD-Kurs – erst „Kurse & Daten aktualisieren“ (🔄).</span>`}</p>` : ""}` : "";
  return `
    <h2><button class="knopf klein" data-los="zurueck">‹ Zurück</button><span>${neu ? "Neuer Alarm" : "Alarm"}</span></h2>
    <form class="karte formular" id="alarm-form">
      <label>Wert<select name="bezug" data-alarm-feld required><option value="">– Wert wählen –</option>${werte.map((x) =>
        `<option value="${esc(x.bezug)}" ${x.bezug === a.bezug ? "selected" : ""}>${esc(x.name)} · ${esc(x.herkunft)}</option>`).join("")}</select></label>
      ${w ? `<p class="klein" style="margin:0">Kurs jetzt: <b>${w.kurs != null ? kursPunkte(w) : "kein Kurs"}</b>${istKursIndex(w) && w.kurs > 0 ? ` · <span>${w.waehrung === "USD" ? "Bei diesem Index gilt: 1 $ = 1 Punkt." : w.waehrung === "EUR" ? "Bei diesem Index gilt: 1 € = 1 Punkt." : "Für Alarme rechnet die App den Index in Euro um:"}</span>${["USD", "EUR"].includes(w.waehrung) ? "" : " " + kursE(w.kurs)}` : ""}${!w.kennung ? ' · <span class="warn-t">ohne Ticker/ISIN – nur die App prüft, kein Hintergrund-Alarm</span>' : !w.ticker ? ' · <span>Hintergrund prüft über die ISIN (Börsenkurs)</span>' : ""}</p>` : ""}
      <label>Name<input name="name" value="${esc(a.name || "")}" placeholder="z. B. Kaufzone, Stop, Ziel 1, Nachkauf 2" maxlength="40"></label>
      <label>Art<select name="art" data-alarm-feld>${Object.entries(ALARM_ARTEN).map(([k, t]) => `<option value="${k}" ${a.art === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      ${wahl}
      ${feld("unter", `<label>Kurs ${wz} (melden bei Kurs ≤)<input name="wert" inputmode="decimal" value="${z(a.wert)}" required></label>`)}
      ${feld("ueber", `<label>Kurs ${wz} (melden bei Kurs ≥)<input name="wert" inputmode="decimal" value="${z(a.wert)}" required></label>`)}
      ${feld("zone", `<div class="zwei"><label>von ${wz}<input name="von" inputmode="decimal" value="${z(a.von)}" required></label>
        <label>bis ${wz}<input name="bis" inputmode="decimal" value="${z(a.bis)}" required></label></div>
        <p class="klein" style="margin:0">Meldet sich, sobald der Kurs in die Zone läuft – egal ob von oben oder von unten.</p>`)}
      ${feld("prozent", `<label>Bewegung in % (z. B. −10 oder 15)<input name="prozent" inputmode="decimal" value="${z(a.prozent)}" required></label>
        ${a.basis || w?.kurs != null ? `<p class="klein" style="margin:0">Gerechnet ab dem Kurs beim Speichern: <b>${kursE(a.basis || w.kurs)}</b></p>` : ""}
        <p class="klein" style="margin:0">Minus = Rückgang, Plus = Anstieg.</p>`)}
      ${feld("stufen", `<div class="zwei"><label>Ziel ${wz} (dein Einstieg/Wunschkurs)<input name="ziel" data-alarm-feld inputmode="decimal" value="${z(a.ziel)}" required></label>
        <label>Start ${wz} (erste Meldung)<input name="start" data-alarm-feld inputmode="decimal" value="${z(a.start)}" required></label></div>
        <div class="zwei"><label>Schritt grob in %<input name="grob" data-alarm-feld inputmode="decimal" value="${z(a.grob ?? 0.5)}" required></label>
        <label>Fein ab ${wz} (leer = nur grob)<input name="feinAb" data-alarm-feld inputmode="decimal" value="${z(a.feinAb)}"></label></div>
        <label>Schritt fein in %<input name="fein" data-alarm-feld inputmode="decimal" value="${z(a.fein ?? 0.1)}"></label>
        ${stufenVorschau(a)}
        <p class="klein" style="margin:0">Beispiel: Ziel 100, Start 103, grob 0,5 %, fein ab 101, fein 0,1 % → Meldung bei 103 · 102,50 · 102 · 101,50 · 101 · 100,90 … 100,10 · 100. Abstand in % vom Ziel. Zwischenstufen klingeln einmal, das Ziel wie ein normaler Alarm. Gemeldet wird nur eine neue, nähere Stufe; läuft der Kurs über den Start hinaus zurück, ist der Alarm wieder scharf.</p>`)}
      <label>Ton für diesen Alarm<select name="ton">${tonOptionen(tonGueltig(a.ton), tr("wie beim Wert"))}</select></label>
      ${APP && (APP.tonProbe || APP.tonVorhoeren) ? `<button class="knopf klein" type="button" data-alarm-ton-hoeren>▶ Ton anhören</button>` : ""}
      <label class="zeile" style="grid-template-columns:minmax(0,1fr) auto;cursor:pointer;padding:0">
        <span>Alarm eingeschaltet</span><input type="checkbox" name="an" ${a.an !== false ? "checked" : ""} style="width:26px;height:26px"></label>
      <div class="knoepfe"><button class="knopf haupt" type="submit">Speichern</button>
        ${!neu ? `<button class="knopf" type="button" data-alarm-teilen="${esc(ui.alarm)}">📤 Teilen</button>
        <button class="knopf gefahr" type="button" data-alarm-loeschen="${esc(ui.alarm)}">Löschen</button>` : ""}</div>
    </form>`;
}

/** Formularstand in den Entwurf uebernehmen (bei Wechsel von Wert oder Art neu zeichnen). */
function alarmEntwurfLesen() {
  const f = document.getElementById("alarm-form");
  if (!f || !ui.alarmEntwurf) return;
  const d = new FormData(f), a = ui.alarmEntwurf;
  a.bezug = String(d.get("bezug") || ""); a.name = String(d.get("name") || "").trim(); a.art = String(d.get("art") || "unter"); a.an = !!d.get("an");
  a.ton = tonGueltig(d.get("ton"));
  if (d.has("waehrung")) a.waehrung = d.get("waehrung") === "USD" ? "USD" : "EUR";   // 0.111
  for (const k of ["wert", "von", "bis", "prozent", "ziel", "start", "feinAb", "grob", "fein"]) if (d.has(k)) a[k] = zahl(d.get(k));
}

document.addEventListener("change", (e) => {
  if (!e.target.closest("#alarm-form") || !e.target.hasAttribute("data-alarm-feld")) return;
  alarmEntwurfLesen(); zeichnen();
});
document.addEventListener("click", (ev) => {
  const t = (s) => ev.target.closest(s);
  let x;
  if ((x = t("[data-watch-reiter]"))) { ui.watchReiter = x.dataset.watchReiter; return zeichnen(); }
  if ((x = t("[data-alarm]"))) {
    ui.alarm = x.dataset.alarm; ui.alarmEntwurf = null; ui.alarmBezug = x.dataset.alarmBezug || "";
    zeichnen(); return scrollTo(0, 0);
  }
  if ((x = t("[data-alarm-loeschen]"))) {
    if (!confirm("Diesen Alarm löschen?")) return;
    S.alarme = alarme().filter((a) => a.id !== x.dataset.alarmLoeschen);
    ui.alarm = null; ui.alarmEntwurf = null; sichern(); meldung("Alarm gelöscht."); return zeichnen();
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.id !== "alarm-form") return;
  e.preventDefault();
  alarmEntwurfLesen();
  const a = ui.alarmEntwurf, w = alarmWert(a.bezug);
  if (!w) return meldung("Bitte einen Wert wählen.");
  if ((a.art === "unter" || a.art === "ueber") && !(a.wert > 0)) return meldung("Bitte einen Kurs eintragen.");
  if (a.art === "zone" && !(a.von > 0 && a.bis > 0)) return meldung("Bitte die Zone (von und bis) eintragen.");
  if (a.art === "prozent") {
    if (!a.prozent) return meldung("Bitte eine Bewegung in % eintragen, z. B. −10.");
    if (!a.basis || a.basisBezug !== a.bezug) {
      if (!(w.kurs > 0)) return meldung("Für „Bewegung in %“ braucht der Wert einen Kurs – erst „Kurse & Daten aktualisieren“.");
      a.basis = w.kurs; a.basisBezug = a.bezug;
    }
  }
  if (a.art === "stufen") {   // 0.107
    if (!(a.ziel > 0 && a.start > 0) || a.ziel === a.start) return meldung("Bitte Ziel und Start eintragen (Start anders als Ziel).");
    if (!(a.grob > 0)) return meldung("Bitte den groben Schritt in % eintragen, z. B. 0,5.");
    if (a.feinAb > 0 && !(a.fein > 0)) return meldung("Bitte den feinen Schritt in % eintragen, z. B. 0,1.");
    const s = stufenListe({ ...a, fein: a.fein > 0 ? a.fein : a.grob });
    if (!s || s.l.length >= 400) return meldung("Zu viele Stufen – bitte einen größeren Schritt wählen.");
  }
  const sauber = { name: a.name || { unter: "Unter-Marke", ueber: "Über-Marke", zone: "Zone", prozent: "Bewegung", stufen: "Stufen" }[a.art], bezug: a.bezug, art: a.art, an: a.an !== false };
  if (tonGueltig(a.ton)) sauber.ton = a.ton;
  if (alarmUsd(a)) { if (!eurUsdJetzt()) return meldung("Für einen Dollar-Alarm fehlt der EUR/USD-Kurs – erst „Kurse & Daten aktualisieren“ (🔄)."); sauber.waehrung = "USD"; }   // 0.111
  if (a.art === "unter" || a.art === "ueber") sauber.wert = a.wert;
  if (a.art === "zone") { sauber.von = Math.min(a.von, a.bis); sauber.bis = Math.max(a.von, a.bis); }
  if (a.art === "prozent") { sauber.prozent = a.prozent; sauber.basis = a.basis; sauber.basisBezug = a.basisBezug; }
  if (a.art === "stufen") { sauber.ziel = a.ziel; sauber.start = a.start; sauber.grob = a.grob; sauber.fein = a.fein > 0 ? a.fein : a.grob; if (a.feinAb > 0) sauber.feinAb = a.feinAb; }
  const l = alarme();
  if (ui.alarm === "neu") l.push({ id: neueId("a"), erstellt: heute(), ...sauber });
  else { const alt = l.find((x) => x.id === ui.alarm); if (alt) { for (const k of ["wert", "von", "bis", "prozent", "basis", "basisBezug", "ton", "ziel", "start", "feinAb", "grob", "fein", "waehrung"]) delete alt[k]; Object.assign(alt, sauber); } }
  ui.alarm = null; ui.alarmEntwurf = null;
  sichern(); meldung(w.kennung ? "Alarm gespeichert." : "Alarm gespeichert – ohne Ticker/ISIN prüft ihn nur die App, kein Hintergrund-Alarm.");
  return zeichnen();
});

// ------------------------------------------------------------ Alarme als Text teilen / einfuegen (0.62)
// Eine Zeile je Alarm:  Wert | Ticker | Name | Bedingung   (Bedingung: unter X · über X · zone X bis Y · prozent P [ab B])
// Unverschluesselt mit Absicht (Vorgabe 17.11.: "Alarme einzeln unverschluesselt importieren und exportieren") - enthaelt keine Betraege.
const alarmZahlText = (x) => String(rund(x, 8)).replace(".", ",");
function alarmAlsText(a) {
  const w = alarmWert(a.bezug) || {};
  const b = a.art === "unter" ? `unter ${alarmZahlText(a.wert)}` : a.art === "ueber" ? `über ${alarmZahlText(a.wert)}`
    : a.art === "zone" ? `zone ${alarmZahlText(a.von)} bis ${alarmZahlText(a.bis)}`
    : a.art === "stufen" ? `stufen ${alarmZahlText(a.ziel)} ab ${alarmZahlText(a.start)} schritt ${alarmZahlText(a.grob)}${a.feinAb > 0 ? ` fein ab ${alarmZahlText(a.feinAb)} schritt ${alarmZahlText(a.fein)}` : ""}`
    : `prozent ${alarmZahlText(a.prozent)}${a.basis > 0 ? " ab " + alarmZahlText(a.basis) : ""}`;
  return [w.name || "", w.ticker || "", a.name || "", b + (alarmUsd(a) ? " $" : "")].map((x) => String(x).replace(/[|\n]/g, " ").trim()).join(" | ");
}
function alarmeTextKopf() { return "# Depot-Kompass – Alarme (Wert | Ticker | Name | Bedingung)"; }

/** Text lesen -> { neu: [...], fehler: [...] }. Legt fehlende Werte als Watchlist-Eintrag an (nur wenn anwenden). */
function alarmeAusText(text, anwenden = true) {
  const neu = [], fehler = [];
  for (const [n, roh] of String(text || "").split(/\r?\n/).entries()) {
    const z = roh.trim();
    if (!z || z.startsWith("#")) continue;
    const t = z.split("|").map((x) => x.trim());
    if (t.length < 4) { fehler.push(`Zeile ${n + 1}: zu wenige Teile`); continue; }
    const [wert, ticker, name] = t; let bed = t.slice(3).join(" ").replace(/\s+/g, " ").trim();
    const inUsd = /\s*\$$/.test(bed) || /\s+usd$/i.test(bed); if (inUsd) bed = bed.replace(/\s*(\$|usd)$/i, "");   // 0.111: Dollar-Alarm
    const m = bed.match(/^(unter|über|ueber|zone|prozent|stufen|%)\s+(.+)$/i);
    if (!m) { fehler.push(`Zeile ${n + 1}: Bedingung unbekannt`); continue; }
    const art = { "über": "ueber", "%": "prozent" }[m[1].toLowerCase()] || m[1].toLowerCase();
    const a = { name: name.slice(0, 40) || "Alarm", art, an: true };
    if (art === "zone") {
      const zz = m[2].split(/\s+bis\s+|\s*[–—-]\s*/i).map(zahl);
      if (zz.length !== 2 || !(zz[0] > 0 && zz[1] > 0)) { fehler.push(`Zeile ${n + 1}: Zone unklar`); continue; }
      a.von = Math.min(...zz); a.bis = Math.max(...zz);
    } else if (art === "stufen") {   // 0.107: "stufen 100 ab 103 schritt 0,5 fein ab 101 schritt 0,1"
      const sm = m[2].match(/^([\d.,]+)\s+ab\s+([\d.,]+)\s+schritt\s+([\d.,]+)\s*%?(?:\s+fein\s+ab\s+([\d.,]+)\s+schritt\s+([\d.,]+)\s*%?)?$/i);
      if (!sm) { fehler.push(`Zeile ${n + 1}: Stufen unklar`); continue; }
      a.ziel = zahl(sm[1]); a.start = zahl(sm[2]); a.grob = zahl(sm[3]); a.fein = sm[5] ? zahl(sm[5]) : a.grob; if (sm[4]) a.feinAb = zahl(sm[4]);
      if (!stufenListe(a)) { fehler.push(`Zeile ${n + 1}: Stufen unklar`); continue; }
    } else if (art === "prozent") {
      const pz = m[2].split(/\s+ab\s+/i); a.prozent = zahl(pz[0].replace("%", "")); if (pz[1]) a.basis = zahl(pz[1]);
      if (!a.prozent) { fehler.push(`Zeile ${n + 1}: Prozent fehlt`); continue; }
    } else { a.wert = zahl(m[2]); if (!(a.wert > 0)) { fehler.push(`Zeile ${n + 1}: Kurs fehlt`); continue; } }
    if (inUsd && ALARM_USD_ARTEN.includes(art)) a.waehrung = "USD";
    a.wertName = wert; a.ticker = ticker.toUpperCase();
    neu.push(a);
  }
  if (!anwenden) return { neu, fehler };
  const l = alarme();
  let angelegt = 0, doppelt = 0, ueber = 0;
  for (const a of neu) {
    const tk = a.ticker, nm = (a.wertName || "").toLowerCase();
    let bezug = "";
    const w = (S.watchlist || []).find((x) => (tk && (x.ticker || "").toUpperCase() === tk) || (!tk && (x.name || "").toLowerCase() === nm));
    if (w) bezug = "w:" + w.id;
    if (!bezug) for (const [did, d] of Object.entries(S.depots || {})) {
      const e = Object.entries(d.instrumente || {}).find(([, i]) => (tk && (i.ticker || "").toUpperCase() === tk) || (!tk && (i.name || "").toLowerCase() === nm));
      if (e) { bezug = `p:${did}:${e[0]}`; break; }
    }
    if (!bezug) {
      if (!a.wertName && !tk) { fehler.push("Alarm ohne Wert übersprungen"); continue; }
      const nw = { id: neueId("w"), aufgenommen: heute(), name: a.wertName || tk, kennung: tk, ticker: tk, art: /-(EUR|USD)$/.test(tk) ? "Krypto" : "Aktie" };
      (S.watchlist ??= []).push(nw); bezug = "w:" + nw.id; ueber++;
    }
    const x = { name: a.name, bezug, art: a.art, an: true };
    for (const k of ["wert", "von", "bis", "prozent", "basis", "ziel", "start", "feinAb", "grob", "fein"]) if (a[k] != null) x[k] = a[k];
    if (x.basis) x.basisBezug = bezug;
    if (l.some((y) => y.bezug === bezug && y.art === x.art && y.name === x.name && y.wert === x.wert && y.von === x.von && y.bis === x.bis && y.prozent === x.prozent && y.ziel === x.ziel && y.start === x.start)) { doppelt++; continue; }
    l.push({ id: neueId("a"), erstellt: heute(), ...x }); angelegt++;
  }
  return { neu, fehler, angelegt, doppelt, ueber };
}

document.addEventListener("click", (ev) => {
  let x = ev.target.closest("[data-alarm-import]");
  if (x) {
    const was = x.dataset.alarmImport;
    if (was === "auf") { ui.alarmImport = true; return zeichnen(); }
    if (was === "zu") { ui.alarmImport = false; return zeichnen(); }
    const r = alarmeAusText(document.getElementById("alarm-import-text")?.value || "");
    if (!r.angelegt && !r.doppelt) return meldung(r.fehler.length ? "Nichts übernommen – " + r.fehler.slice(0, 3).join(", ") : "Kein Alarm im Text gefunden.");
    ui.alarmImport = false; sichern();
    meldung(`${r.angelegt} Alarme übernommen` + (r.ueber ? `, ${r.ueber} Werte neu in der Watchlist` : "") + (r.doppelt ? `, ${r.doppelt} schon vorhanden` : "")
      + (r.fehler.length ? `, ${r.fehler.length} Zeilen übersprungen` : "") + (r.ueber ? " – Kurse kommen mit „Kurse & Daten aktualisieren“." : "."));
    return zeichnen();
  }
  x = ev.target.closest("[data-alarm-teilen]");
  if (!x) return;
  const l = x.dataset.alarmTeilen === "alle" ? alarme() : alarme().filter((a) => a.id === x.dataset.alarmTeilen);
  if (!l.length) return;
  const text = alarmeTextKopf() + "\n" + l.map(alarmAlsText).join("\n") + "\n";
  if (APP && APP.teilen) { if (!APP.teilen("depot-kompass-alarme.txt", "text/plain", text, false)) meldung("Teilen ging nicht."); }
  else { try { navigator.clipboard.writeText(text); meldung("In die Zwischenablage kopiert."); } catch { meldung("Kopieren ging nicht."); } }
});


// ---------------------------------------------------------------- Marktstimmung (ab 0.66)
// 0.83 Nach Update suchen: nur auf Knopfdruck, eine feste Adresse (GitHub, neueste Version). Es wird nichts installiert –
// die App zeigt nur, ob es eine neuere Version gibt und wie man aktualisiert. Ergebnis nur für diese Sitzung (nicht gespeichert).
const UPDATE_SEITE = "https://github.com/kdm-media/depot-kompass/releases/latest";
function versionTeile(v) { return String(v || "").replace(/^v/i, "").split(".").map((x) => parseInt(x, 10) || 0); }
function versionNeuer(a, b) {   // true, wenn a neuer als b
  const x = versionTeile(a), y = versionTeile(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}
function updateErgebnis() {
  const u = ui.update;
  if (!u) return "";
  if (u.fehler) return `<p class="klein" style="text-align:center">${esc(u.fehler)}</p>`;
  if (!u.neuer) return `<p class="klein" style="text-align:center">✅ Du hast die neueste Version (${esc(u.ich)}).</p>`;
  const desktop = !!(APP && APP.istDesktop);
  return `<p style="text-align:center;margin-bottom:4px"><b>🆕 Version ${esc(u.neu)} ist da</b> (du hast ${esc(u.ich)}).</p>` + (desktop
    ? `<p class="klein">So aktualisierst du am PC – im Ordner <b>desktop</b>:<br>mit Git: <code>git pull</code>, dann <code>docker compose up -d --build</code><br>
        mit ZIP: neue ZIP laden, den alten Ordner <b>desktop/daten</b> in den neuen Ordner kopieren, dann <code>docker compose up -d --build</code>.<br>Deine Daten bleiben erhalten.</p>`
    : `<p class="klein">Mit <b>Obtainium</b>: dort auf „Aktualisieren“ tippen. Ohne Obtainium: die neue APK von GitHub laden und installieren – deine Daten bleiben erhalten.</p>`)
    + `<p class="klein" style="text-align:center"><a href="${UPDATE_SEITE}">Zur Download-Seite auf GitHub</a></p>`;
}
async function updateSuchen() {
  if (!APP || !APP.updatePruefen) return meldung("Nach Update suchen gibt es nur in der App.");
  if (netzGesperrt()) return;
  meldung("Suche nach Update …");
  const r = await new Promise((ok) => {
    const id = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
    kursWarten[id] = ok; APP.updatePruefen(id); setTimeout(() => window.kursAntwort(id, ""), 20000);
  });
  const ich = appVersion(), neu = r && typeof r.tag_name === "string" ? r.tag_name.replace(/^v/i, "") : "";
  if (!/^\d+(\.\d+){0,3}$/.test(neu)) ui.update = { fehler: "Keine Antwort von GitHub – später noch einmal versuchen." };
  else ui.update = { ich, neu, neuer: versionNeuer(neu, ich) };
  zeichnen();
}

// Passend zum Depot (20.11.): Krypto im Depot → Crypto Fear & Greed von alternative.me (offizieller Index);
// Aktien/ETF im Depot → VIX, der offizielle Volatilitätsindex der Cboe („Angstbarometer“), nur als Rohwert.
// KEINE eigene Berechnung. Nur auf Knopfdruck, danach offline gespeichert (S.stimmung).
const STIMMUNG_STUFE = { "Extreme Fear": "Extreme Angst", "Fear": "Angst", "Neutral": "Neutral", "Greed": "Gier", "Extreme Greed": "Extreme Gier" };

async function stimmungLaden() {
  if (!APP || !APP.stimmung) return meldung("Marktstimmung gibt es nur in der App (ab Version 0.66).");
  if (netzGesperrt()) return;
  const holen = (was) => new Promise((ok) => {
    const id = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
    kursWarten[id] = ok; APP.stimmung(was, id); setTimeout(() => window.kursAntwort(id, ""), 20000);
  });
  meldung("Lade Marktstimmung …");
  const neu = { stand: new Date().toISOString() };
  const d = (await holen("krypto"))?.data;
  if (Array.isArray(d) && d.length) {
    const w = (i) => d[i] ? +d[i].value : null;
    neu.krypto = { wert: w(0), stufe: STIMMUNG_STUFE[d[0].value_classification] || d[0].value_classification, gestern: w(1), woche: w(7), monat: w(30), zeit: +d[0].timestamp * 1000 };
  }
  const r = (await holen("^VIX"))?.chart?.result?.[0];
  const c = (r?.indicators?.quote?.[0]?.close || []).filter((x) => x != null);
  if (c.length > 6) neu.vix = { wert: c.at(-1), d1: (c.at(-1) / c.at(-2) - 1) * 100, d5: (c.at(-1) / c.at(-6) - 1) * 100, zeit: r.meta?.regularMarketTime * 1000 };
  if (!neu.krypto && !neu.vix) return meldung("Keine Verbindung – Stimmung nicht geladen.");
  S.stimmung = neu; sichern(); zeichnen();
  meldung("Marktstimmung geladen.");
}

/** Halbkreis 0–100 mit den fünf Stufen des Crypto Fear & Greed Index. */
function stimmungTacho(w) {
  const B = [0, 25, 47, 54, 75, 100], F = ["#c0392b", "#e67e22", "#9d97b3", "#7bc96f", "#2ecc71"];
  const pt = (x, r) => { const a = Math.PI * (1 - x / 100); return [(60 + r * Math.cos(a)).toFixed(1), (62 - r * Math.sin(a)).toFixed(1)]; };
  const boegen = F.map((f, i) => { const [a, b] = [pt(B[i], 48), pt(B[i + 1], 48)]; return `<path d="M${a[0]},${a[1]} A48,48 0 0 1 ${b[0]},${b[1]}" stroke="${f}" stroke-width="11" fill="none"/>`; }).join("");
  const z = w == null ? "" : (() => { const [x, y] = pt(w, 40); return `<line x1="60" y1="62" x2="${x}" y2="${y}" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><text x="60" y="58" text-anchor="middle" font-size="19" font-weight="800" fill="currentColor">${w}</text>`; })();
  return `<svg viewBox="0 0 120 70" width="110" height="64" role="img" aria-label="${w ?? "–"} von 100">${boegen}${z}</svg>`;
}

/** Karte in der Übersicht – zeigt nur, was zum Depot passt. liste = Positionen der Ansicht. */
function stimmungKarte(verlauf, liste) {
  const arten = new Set((liste || []).map((p) => p.inst?.art).filter(Boolean));
  const krypto = arten.has("Krypto"), aktien = [...arten].some((a) => a !== "Krypto");
  if (!krypto && !aktien) return "";
  const st = S.stimmung;
  const zahl = (x, n = 1) => x == null ? "–" : (Math.abs(x) < 0.05 ? "±" : x > 0 ? "+" : "") + x.toFixed(n).replace(".", LOC_DATUM().startsWith("de") ? "," : ".");
  const knopf = `<button class="knopf klein" data-los="stimmung-laden">${st ? "🔄 Aktualisieren" : "🌡️ Stimmung laden"}</button>`;
  const cnn = aktien ? `<p class="klein" style="margin:4px 0">Fear &amp; Greed für Aktien: <a href="https://edition.cnn.com/markets/fear-and-greed">CNN Fear &amp; Greed Index</a> (öffnet im Browser – CNN lässt keine Apps abrufen, darum nur der Link)</p>` : "";
  const hinweis = `<div class="klein warn-t">⚠ Nur Orientierung: Angst ist für viele ein Verkaufssignal – oft liegen gerade dort Chancen. Gier ist eher ein Warnsignal, besonders für einen Neueinstieg. Keine Anlageberatung.</div>`;
  if (!st) return `<h2>Marktstimmung</h2><section class="karte"><p class="klein" style="margin-top:0">${krypto && aktien ? "Krypto: Fear &amp; Greed Index · Aktien: VIX (Angstbarometer)" : krypto ? "Krypto: Fear &amp; Greed Index von alternative.me" : "Aktien: VIX, das Angstbarometer der Cboe"} – passend zu deinem Depot. Lädt nur auf Knopfdruck.</p>${cnn}${knopf}</section>`;
  const k = st.krypto, v = st.vix, teile = [];
  if (krypto) teile.push(`
      <div style="display:flex;gap:10px;align-items:center;min-width:0">${stimmungTacho(k?.wert)}
        <div style="min-width:0"><b style="display:block">${esc(k ? k.stufe : "keine Daten")}</b><span class="klein">Krypto · Fear &amp; Greed · alternative.me</span></div></div>`);
  if (aktien) teile.push(`
      <div style="display:flex;gap:10px;align-items:center;min-width:0"><b style="font-size:30px;min-width:96px;text-align:center">${v ? zahl(v.wert, 2).replace("+", "") : "–"}</b>
        <div style="min-width:0"><b style="display:block">VIX · Aktien</b><span class="klein">Angstbarometer der Cboe · ${v ? zahl(v.d1) + " % zum Vortag" : "keine Daten"}</span></div></div>`);
  const idx = verlauf?.gesamt?.index || [];
  const dep = !verlauf?.ausBuchungen && idx.length > 4 ? (idx.at(-1) / idx.at(-5) - 1) * 100 : null;   // Wochenraster: 4 Wochen
  return `<h2>Marktstimmung</h2>
    <section class="karte">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">${teile.join("")}</div>
      ${krypto && k ? `<div class="klein">Krypto: gestern ${k.gestern ?? "–"} · vor 1 Woche ${k.woche ?? "–"} · vor 1 Monat ${k.monat ?? "–"}</div>` : ""}
      ${dep != null ? `<div class="klein"><b>Dein Depot 4 Wochen ${pct(dep)}</b></div>` : ""}
      ${cnn}${hinweis}
      ${(krypto && k?.wert < 25) || (aktien && v?.wert >= 30) ? `<div class="klein" style="margin:6px 0">💜 Die Lage drückt aufs Gemüt? Du bist nicht allein: TelefonSeelsorge <a href="tel:08001110111">0800 111 0 111</a> · <a href="tel:116123">116 123</a> (kostenlos, rund um die Uhr) – <a href="#" data-ziel="mehr">mehr Hilfe</a></div>` : ""}
      <details class="klein"><summary>Woher kommen die Werte?</summary>
        ${krypto ? "<p><b>Krypto</b>: Crypto Fear &amp; Greed Index von alternative.me (0 = extreme Angst, 100 = extreme Gier).</p>" : ""}
        ${aktien ? "<p><b>Aktien</b>: VIX, der offizielle Volatilitätsindex der Cboe. Je höher, desto mehr Angst erwartet der Markt.</p>" : ""}</details>
      <div class="klein">Stand ${new Date(st.stand).toLocaleString(LOC_DATUM(), { dateStyle: "short", timeStyle: "short" })} · offline gespeichert</div>
      ${knopf}
    </section>`;
}


// ---------------------------------------------------------------- „Was ist neu“ nach einem Update (ab 0.66, Wunsch Team 20.11.2026)
// Beim ersten Öffnen nach einem Update oben in der Übersicht: alle Versionen seit der zuletzt gesehenen (wer 0.65 → 0.67 springt, sieht 0.66 + 0.67).
// Bei frischer Installation (noch keine Buchungen) nicht – dort läuft die Einführung. Pflege: zusammen mit CHANGELOG.md je Version.
const WAS_NEU = {
  "0.66": ["🌡️ Marktstimmung in der Übersicht – passend zu deinem Depot: Krypto mit dem Fear & Greed Index, Aktien mit dem VIX (Angstbarometer).",
           "💜 „Wenn es schwer wird“: Hilfe-Kontakte (TelefonSeelsorge, rund um die Uhr) unten auf „Mehr“ und bei extremer Angst in der Marktstimmung."],
  "0.67": ["⚖️ Positionsgrößen-Rechner: Broker wählen (Trade Republic, Smartbroker+ je Emittent) – feste Gebühren in Euro werden automatisch eingerechnet.",
           "⚖️ Neu: „Positionsgröße vorgeben“, z. B. 250 € oder 500 € – der Rechner zeigt den Verlust am Stop inklusive Gebühren.",
           "✨ Diese Karte: Nach jedem Update siehst du hier einmal, was neu ist."],
  "0.68": ["🎯 Notizen → neuer Reiter „Derivate“: Hebel-Rechner für Knock-out-Zertifikate, Mini-Futures und Perps – Basiswert per Name, ISIN oder WKN suchen, Kurs wird übernommen, Verlauf im Chart.",
           "🎯 Knock-out laut Produktblatt eintragen: Der Rechner nutzt den echten Wert des Emittenten und rechnet den Hebel daraus.",
           "🏷️ Neue Anlagearten: Knock-out, Mini-Future und Perp."],
  "0.69": ["🎯 Stop-Loss aus deinem Max.-Verlust: Einsatz und Max.-Verlust in Euro eintragen – der Rechner zeigt den passenden Stop-Loss-Kurs und zeichnet ihn ein (z. B. Bitcoin 42.000, 5×, 500 €, 50 € → 41.160). Dazu ein Vergleich für 50 / 75 / 100 €.",
           "🎯 Zertifikate rechnen wie echt: Basispreis, Bezugsverhältnis, Preis je Zertifikat, Spread, Ordergebühr und Finanzierung – mit Stückzahl. Mini-Future mit Schwelle und Restwert.",
           "🔍 Zertifikate-Finder: Broker wählen, Long/Short, Wunsch-Hebel ± Spanne – echte Produkte von Onvista mit WKN/ISIN, ein Tipp übernimmt sie in den Rechner.",
           "📊 Gewinn und Verlust immer in Euro und Prozent, Kacheln für Einstieg, Hebel, Stop-Loss, Take-Profit; im Chart Stop-Loss/Take-Profit mit dem Finger ziehen.",
           "📷 Analyse als Bild teilen: Chart, Zahlen, Einstiegsbedingung und Notiz als PNG.",
           "🧮 Notizen: Rechner jetzt als Reiter oben, gespeicherte Notizen darunter.",
           "↔️ Position in ein anderes Depot verschieben · 📥 Watchlist importieren (Liste, CSV, HTML) oder alle Werte eines Depots übernehmen · HTML-Tabellen importieren.",
           "⚖️ Positionsgröße jetzt mit Hebel, 📉 mehrere Tranchen planen, 🎯 Hebelprodukte direkt aus Position und Watchlist, Depotart je Depot.",
           "📥 Alte Depot-Zusammenfassung (HTML) einlesen – Bestand mit Stückzahl und Ticker oder als Watchlist."],
  "0.70": ["📈 Hebel-Chart: Zeitraum wählbar – 1M, 3M, 6M, 1J (Tageskurse) und 5J (Wochenkurse). Mit Datum, Hoch und Tief im Zeitraum, damit Support-Zonen besser sichtbar sind.",
           "📷 Als Bild teilen: Das Bild wird zusätzlich in Bilder › Depot-Kompass gespeichert (Android 10+).",
           "🎫 Kontakt und Fehler melden jetzt über ein Ticket auf unserem Discord. „Stop“ heißt im Positionsgrößen-Rechner jetzt Stop-Loss."],
  "0.71": ["📈 Zeitraum 1M bis 5J jetzt auch im Positions-Chart des Positionsgrößen-Rechners (mit Datum, Hoch und Tief)."],
  "0.73": ["🔎 Basiswert-Suche nach Art: oben Index, Aktie, ETF, Krypto oder Rohstoff antippen – z. B. „Nasdaq“ zeigt sofort Nasdaq 100 und Nasdaq Composite.",
           "🎯 Knock-out-Zertifikat steht jetzt ganz oben. Neu: Faktor-Zertifikat, Optionsschein, Option und Future – Produkte ohne Laufzeit zuerst.",
           "📐 Optionen/Optionsscheine: Call oder Put, Basispreis, Prämie, Verfall – Break-even, Ergebnis am Take-Profit und höchster Verlust (am Verfall)."],
  "0.74": ["🎯 Neu im Derivate-Rechner: Discount-Zertifikat – Abschlag, Cap, Break-even, höchster Ertrag (Seitwärtsrendite) und Ergebnis am Verfall.",
           "ℹ️ Mini-Future erklärt: ohne Laufzeit, jederzeit verkaufbar – anders als ein Future mit festem Verfall."],
  "0.75": ["📅 Kalender: ETF-Ausschüttungen heißen jetzt so, dazu Zinsen aufs Konto und Staking-/Reward-Erträge (Krypto) am Tag der Gutschrift."],
  "0.76": ["⚠️ Vorsicht vor Betrügern: Unser Team fragt nie nach Seed-Phrase, Passwort oder PIN und schreibt dich nie von sich aus an. Kontakt nur über unseren Discord-Server – Hinweis jetzt unter Fehler melden und Sicherheit."],
  "0.77": ["🪙 Spot ohne Hebel: Kraken, Bitvavo, Binance und Bitunix – z. B. BTC/CAD nachrechnen, Gebühr als Vorgabe änderbar.",
           "📈 Neue Perps: Binance Futures und Bitunix Futures, Wartungsmarge und Gebühr änderbar. Währung für Einsatz und Ergebnis wählbar (EUR, USD, CAD, CHF, GBP, USDT, USDC).",
           "👁️ Beträge aus gilt jetzt auch im Chart (graue Punkte statt Euro) und für die Stückzahl. Unter dem Chart: Zeitachse und wann Hoch und Tief waren.",
           "🕯️ Chart mit Kerzen und Volumen, neue Wochenansicht 1W, 5J zeigt Jahre, 1J Monate. Preisskala links, Einstieg lässt sich wie SL und TP mit dem Finger ziehen.",
           "💱 Neu in den Einstellungen: „Währung der Rechner“ (EUR, USD, CAD, CHF, GBP, USDT) – damit starten alle Rechner. Bei „Beträge aus + Kurse“ verbirgt der Hebel-Chart auch die Kurse."],
  "0.112": ["🎯 Hyperliquid je Coin: Der Hebel-Rechner nimmt die Wartungsmarge des Coins (halbe Anfangsmarge beim höchsten Hebel) – BTC bis 40× (1,25 %), ETH 25× (2 %), SOL und XRP 20× (2,5 %), HYPE und viele andere 10× (5 %), Stand 13.12.2026. Bisher galten für alle 2,5 %. Mit Hinweis, wenn der Hebel über dem Erlaubten liegt.", "🕯️ Charts: Kerzen oder Linie frei wählbar – die Wahl gilt für alle Kurs-Charts und bleibt gemerkt. Die Linie gibt es jetzt in jedem Takt (15m, 1h, 4h, 1D), und auch 1J und 5J zeigen Kerzen (gebündelt zu Wochen bzw. 4 Wochen). Geladene Kurse frischen sich beim Anzeigen selbst auf (Intraday nach 2 Minuten, Tageskurse nach 15 Minuten) – mit „Stand hh:mm“ unter dem Chart.", "💵 Alarme wahlweise in Euro oder US-Dollar: Bei „Kurs unter/über“, Zone und Stufen-Alarm wählst du die Währung der Marken. Ein Dollar-Alarm wird am Dollar-Kurs geprüft (Euro-Kurs × EUR/USD vom letzten Aktualisieren) – angezeigt werden $, der Euro-Betrag und der Abstand in %. Gilt auch für die Benachrichtigung im Hintergrund.", "📅 Wochenend-Korrektur: Die Meldung „±x % seit dem letzten Schlusskurs“ kommt nur noch einmal je Handelstag – nicht mehr am Samstag und Sonntag erneut mit derselben Freitags-Bewegung.", "🖼️ Bild als Notiz: Ein Chart-Bild (z. B. mit eingezeichnetem Doppeltop, Einstieg, Take-Profit und Knock-out) über „Teilen“ → Depot-Kompass schicken und „Als Notiz speichern“ wählen – oder in einer Notiz „Bild anhängen“. Das Bild wird verkleinert gespeichert, kommt mit in die Sicherung und lässt sich wieder teilen. Order-Screenshots lassen sich wie bisher auslesen.", "📤 Dollar-Alarme lassen sich als Text teilen und einfügen („unter 54 $“)."],
  "0.142": ["📄 Steuer-Nachweis über alle eigenen Depots: jeder Verkauf einzeln mit Kauftag, Verkaufstag, Haltedauer, Erlös, Kosten und Ergebnis. Zum Drucken oder als Liste, unter Mehr → Steuer-Übersicht. Fehlt ein Kaufbeleg oder ist etwas vielleicht doppelt eingelesen, steht es direkt in der Zeile."],
  "0.141": ["⬆⬇ Hören, ob es steigt oder fällt: Zehn neue Töne gehen deutlich nach oben oder nach unten. Ohne eigene Wahl steigt der Ton, wenn der Kurs steigt, und fällt, wenn er fällt. Dazu kommt eine Wah-Wah-Gitarre.", "🗣 Ansage nach dem Ton: Auf Wunsch sagt eine Stimme zum Beispiel „Bitcoin steigt“. Sie liegt fertig in der App, nichts geht ins Internet. Einschalten kannst du sie in den Alarm-Einstellungen.", "🔔 Alarme „Bruch + Retest“ aus dem Chart Analyst stehen jetzt auch in der Alarm-Liste. Ändern kannst du sie im Chart.", "🖼 Bilder aus dem Chart Analyst: Zeichne am PC Linien und Zonen ein und lege das Bild mit 📱 in die App. Hier steht es beim passenden Wert und unter Notizen, auch auf dem Handy."],
  "0.140": ["🔔 Alarme überall gleich: Ein Alarm gilt auf dem Handy, in der Desktop-App und im verbundenen Chart Analyst. Änderst oder löschst du ihn auf einem Gerät, ziehen die anderen nach. Zonen, „Bewegung in %“ und Euro-Alarme auf Coins bleiben in der App.", "🎵 Eigener Ton je Ereignis: Kurs steigt, Kurs fällt, Take-Profit und Stop-Loss klingen verschieden. Du wählst sie einmal in den Alarm-Einstellungen, danach gelten sie auf allen verbundenen Geräten. Dazu kommen sieben neue Töne."],
  "0.138": ["📸 Offene Futures-Position aus einem Bild: Menge, Einstieg, Hebel, Liquidation und offenes Ergebnis merkt sich die App mit dem Zustand „offen“. Ein neues Bild ersetzt das alte. Liest du später den geschlossenen Trade ein, verschwindet die Zeile von selbst.", "🛑 Stop oder Liquidation: Im Hebel-Rechner zeigt eine Tabelle je Einsatz, was der Stop kostet, was bei einer Liquidation weg ist und was beim Stop übrig bleibt. Dazu siehst du, ab welchem Hebel die Liquidation vor dem Stop kommt.", "📊 Indizes in Punkten: Nasdaq 100, S&P 500 und andere Indizes stehen in der Watchlist jetzt in Punkten statt in Euro. Bestehende Alarme gelten unverändert weiter.", "📋 Geschlossene Hebel-Trades zeigen in der Liste jetzt auch Einstieg und Ausstieg."],
  "0.136": ["📐 Knock-out bei Index-Produkten richtig: Bei Namen wie „Long 24.047,7378 Pt.“ nahm die App die 100 aus „Nasdaq 100“ als Schwelle und zeigte Hebel 1,00×. Jetzt stimmen Knock-out, Hebel und Break-even wieder.", "🧪 Übungs-Trades aus dem Chart Analyst: Den CSV-Export aus dem Übungskonto kannst du importieren. Er bekommt ein eigenes Depot mit Verlauf, Gebühren und Trefferquote und zählt nicht zum Vermögen.", "📓 Trading-Tagebuch: Bei Futures und bei jedem verbundenen Broker siehst du Trefferquote, Trades je Tag und zu jedem Trade Einstieg, Ausstieg und Uhrzeit. Die Trefferquote im Kalender zählt jetzt Trades statt Tage.", "📥 Bitunix-Import in einem Schritt: Ein Knopf rechnet in Euro um und übernimmt die Trades. Vorher stand dort „0 übernehmen“, wenn man das Umrechnen übersehen hat, und das Depot blieb leer.", "📈 Futures-Depot mit Verlauf: Die Übersicht zeigt jetzt eine Kurve nach jedem geschlossenen Trade, den größten Rückgang (Drawdown), Ø Gewinn und Ø Verlust, das Verhältnis von Gewinnen zu Verlusten und die längste Verlustserie.", "💶 Einzahlung nachtragen: Trag einmal ein, wie viel du eingezahlt hast – in Euro, USDT oder USDC. Dann siehst du auch Kontostand und Prozent.", "🔄 Direkt von Bitunix holen (nur lesen): Mit einem Lese-Schlüssel holt die App auf Knopfdruck offene Positionen und neue geschlossene Trades. Schon Gebuchtes zählt nicht doppelt, auch wenn es aus einer Datei kam.", "📅 Tageswerte im Kalender: Ein reines Futures-Depot öffnet den Kalender gleich mit Gewinn und Verlust je Tag.", "📁 Dokumente: Unter Mehr legst du Steuerbescheinigungen, Kontoauszüge und Verträge ab, geordnet nach Jahr und Art. Alles bleibt auf deinen Geräten, Handy und Desktop gleichen sich im eigenen WLAN ab. Gelöschtes liegt 30 Tage im Papierkorb.", "📝 Bilder in die Notizen: Nach „Als Bild teilen“ speicherst du das Bild mit einem Tipp auch als Notiz. Am Desktop fügst du Bilder mit Strg+V ein."],
  "0.135": ["🔗 Handy und Desktop verbinden: Unter Mehr → „Mit Desktop verbinden“ haben Handy und Desktop-App dieselben Depots, Buchungen, Alarme, Notizen und dieselbe Watchlist. Das geht nur im eigenen WLAN, verschlüsselt und ohne Konto. Hast du auf beiden Geräten etwas geändert, fragt die App, welcher Stand gilt. Der andere wird vorher aufgehoben.", "💾 Eine Sicherung für App und Chart: Ist die Desktop-App mit dem Chart Analyst verbunden, enthält ihre Sicherung auch Zeichnungen, Indikatoren und Übungskonten aus dem Chart.", "⏱️ App-Sperre nach deiner Wahl: Die PIN kann jetzt auch erst nach 30 Minuten, 1 Stunde oder 4 Stunden wieder abgefragt werden.", "🪙 Krypto-ETPs in der Watchlist: Börsengehandelte Krypto-Produkte werden nicht mehr mit dem Coin selbst verwechselt. Vorhandene Einträge korrigiert die App von allein.", "📈 Offene Bitunix-Positionen im Chart (nur am Desktop, ab Werk aus): Unter Mehr → Verbindungen schaltest du ein, dass der verbundene Chart Analyst Einstieg, Menge, Hebel und Liquidation deiner offenen Futures zeigt. Nur lesen, der Schlüssel bleibt in der App."],
  "0.133": ["⚖️ Futures-Depot richtig dargestellt: Ein Depot nur mit Hebel-Trades zeigt jetzt das Ergebnis nach Gebühren, das Ergebnis davor, die Gebühren mit Funding und die Trefferquote. Darunter stehen alle geschlossenen Trades einzeln. Kacheln, die dort immer 0 waren, sind weg.", "🖼️ Futures-Bilder einlesen: Aus einem Bild geschlossener Positionen liest die App Menge, Einstieg, Ausstieg, Gebühren und Funding. Gebucht wird nur, wenn die Zahlen zusammenpassen – sonst sagt sie dir, was fehlt. Kommt später die vollständige Datei, ersetzt sie die Bilder.", "🧾 Steuer-Übersicht und Prozente: Hebel-Trades haben jetzt eine eigene Zeile und zählen nicht mehr zu „ETF, ETC, Fonds“. Prozentwerte ohne sinnvollen Bezug zeigt die App bei Hebel-Trades nicht mehr an.", "🎤 Kalender: Für eigene Termine gibt es jetzt auch „Investorentag“ und „Analystentag“."],
  "0.132": ["🧮 Hebel-Trades richtig dargestellt: Im Konto steht jetzt das Ergebnis deiner Hebel-Trades. Die kumulierte Summe aller Trades zählt nicht mehr als „Gekauft“ und „Verkauft“, denn das ist kein eingezahltes Geld.", "📈 Wertentwicklung bei neuen Konten mit Hebel-Trades: Gewinne und Verluste aus der ersten Woche nach der Einzahlung zählen jetzt mit. Vorher konnte dort trotz Verlust ein Plus stehen.", "🛡️ Unbekannte Dateien: Stückzahlen wie „0.005 XAUT“ schlägt die App beim Zuordnen nicht mehr als Geldbetrag vor. Wählst du so eine Spalte trotzdem, sagt sie dir das."],
  "0.131": ["🔌 Bitunix verbinden (nur lesen): Unter Mehr → Broker-Verbindungen zeigt die App auf Knopfdruck deine offenen Futures-Positionen bei Bitunix – mit Menge, Hebel, Einstieg, Liquidation und offenem Ergebnis – und dein Guthaben in USDT. Nimm dafür einen Schlüssel nur zum Lesen, ohne Handel und Auszahlung. Die App bucht daraus nichts, geschlossene Positionen kommen weiter über den Import."],
  "0.130": ["💶 Eingezahlt statt eingesetzt: Die Übersicht zeigt jetzt nur noch Geld, das du wirklich eingezahlt hast. Vorher rechnete die App ohne gebuchte Einzahlungen Käufe minus Verkäufe – dadurch konnte ein Verlust wie eingesetztes Geld aussehen. Ist keine Einzahlung gebucht, steht dort ein Strich.", "📉 Gewinn bei jungen Depots: In den ersten drei Wochen stand bei einem Konto mit gebuchten Einzahlungen „Gewinn 0 €“, auch wenn es Verluste gab. Jetzt zählt die Einzahlung als Start. Gewinn in % bezieht sich auf das Eingezahlte, wenn es vollständig gebucht ist."],
  "0.129": ["📥 Bitunix-Import: Lies deine geschlossenen Hebel-Trades von Bitunix ein. Nimm dort den Export „Futures Positions History“, die ZIP-Datei geht direkt. Je Position zählt das Ergebnis nach allen Gebühren und Funding, am Tag des Schließens und in Euro umgerechnet. Doppelte Zeilen der Datei zählen nur einmal.",
           "🖼️ Bitunix-Gewinnkarte: Fügst du das Bild einer Position ein, liest die App Coin, Richtung, Hebel und Ergebnis. Eingebucht wird daraus nichts, denn die Stückzahl fehlt auf der Karte – die App sagt dir, welchen Export du brauchst.",
           "📦 ZIP mit CSV: Liegen in einer ZIP-Datei CSV-Dateien, liest die App sie jetzt direkt ein. Vorher musstest du sie erst entpacken."],
  "0.128": ["🔗 Verbindung zum Chart Analyst (nur am Desktop): Unter Mehr → Verbindungen verbindest du die App mit dem Depot-Kompass Chart Analyst – mit einem eigenen API-Schlüssel und nur im eigenen Netz. Der Chart Analyst sieht nur Name, Ticker, ISIN und Art deiner Werte, keine Stückzahlen und keine Beträge. Ist die App gesperrt, bekommt er nichts.",
           "📈 Im Chart öffnen (nur am Desktop): Auf der Detailseite eines Werts öffnet ein Knopf den Wert direkt im Chart Analyst."],
  "0.127": ["📝 Notiz mit Produkt: Beim Anlegen einer Notiz wählst du jetzt, zu welchem Produkt sie gehört – aus deinen Depots, deiner Watchlist oder über die Suche. Das geht auch nachträglich bei vorhandenen Notizen.", "🔎 Vorschläge beim Tippen: Im Hebel-Rechner, in der Watchlist und bei Notizen erscheinen passende Werte schon nach zwei Buchstaben. Auf „Suchen“ musst du dafür nicht mehr tippen.", "🏦 Erst der Broker, dann seine Produkte: Im Hebel-Rechner stehen die Angebote jetzt unter ihrem Broker, zum Beispiel Kraken mit Perp und Spot. Die Zertifikate-Suche nennt den gewählten Broker über den Treffern.", "🎯 Take-Profit auf der richtigen Seite: Wechselst du zwischen Long und Short, wandern Take-Profit und Stop-Loss jetzt mit. Bei Long liegt der Take-Profit über dem Einstieg, bei Short darunter. Passt ein Wert nicht, sagt die App das und zeichnet ihn nicht als Gewinn ein.", "🎯 Hebel-Rechner genauer: Für Hyperliquid (HYPE) und SUI nimmt die App jetzt die Wartungsmarge des Coins, auch wenn der Kursverlauf fehlt. Bei Perps steht dabei, dass Funding nicht eingerechnet ist."],
  "0.126": ["📈 Hebelprodukte mit aktuellem Geldkurs: Gewinn und Verlust rechnet die App jetzt mit dem Kurs, zu dem du verkaufen könntest – wie dein Broker. Bisher konnte ein alter Kurs oder dein eigener Kaufpreis stehen bleiben, dann stand dort nur die Gebühr als Minus. Fehlt ein Kurs, steht das jetzt da. Das Trade-Bild zeigt Kurs und Uhrzeit.", "🎚️ Mini-Futures richtig gerechnet: Die Zahl im Namen ist die Knock-out-Schwelle, nicht der Basispreis. Hebel, Einstieg und Break-even rechnet die App jetzt mit dem echten Basispreis.", "📅 Gewinn-Kalender erklärt den Tag: Beim Antippen siehst du getrennt, was der Kurs und was die Gebühren ausmachen. Hast du am selben Tag etwas gekauft, steht dabei, dass der Kauf erst mit dem Verkauf zählt."],
  "0.125": ["🎯 Zertifikate mit Chart: Bei Knock-outs und Turbos zeigt „📍 Mein Trade“ jetzt zuverlässig den Chart des Basiswerts. Bisher blieb er bei manchen Produkten leer (zum Beispiel auf Anthropic, NVIDIA oder SpaceX), weil die App den Basiswert nicht erkannte. Fehlende Angaben holt sie jetzt selbst nach, auch bei einem falschen Kürzel.", "📍 Dein Einstieg im Basiswert: Eine Linie zeigt, wo der Basiswert beim Kauf stand – gerechnet aus deinem Kaufpreis und dem Basispreis. Liegt der Knock-out weit weg, steht er als Schild am Rand, damit die Kerzen groß bleiben.", "🎚️ Hebel-Verlauf: Unter dem Chart siehst du, wie sich der Hebel seit deinem Einstieg verändert hat – auch im geteilten Bild."],
  "0.124": ["📸 Bestand aus dem Screenshot: Stückzahlen mit genau drei Stellen hinter dem Komma (zum Beispiel 2,125) las die App als 2125 – daraus wurden riesige Gewinne. Das ist behoben. Falsch eingelesene Krypto-Bestände korrigiert die App beim Öffnen selbst und vermerkt das in der Buchung.", "🔢 Zahlen mit Komma und Punkt: Dieselbe Prüfung gilt jetzt für alle Wege – Screenshots, CSV-Dateien und Kraken-PDFs, egal von welchem Broker. Ob Komma oder Punkt das Dezimalzeichen ist, erkennt die App an der ganzen Datei. Weicht ein Wert trotzdem um das Tausendfache ab, warnt sie dich.", "🔑 Eigene Datendienste finden jetzt auch Hebelprodukte mit abgekürztem Namen: Bei manchen Trade-Republic-Produkten (zum Beispiel auf SpaceX) kannte die App das Börsenkürzel des Basiswerts nicht. Deshalb kamen trotz gültiger Schlüssel keine Daten und kein Chart.", "🔎 Kürzel selbst suchen: Fehlt das Börsenkürzel, suchst du es direkt in der Karte „🔑 Eigene Datendienste“ und tippst den passenden Wert an. Das geht auch bei europäischen Aktien, die zusätzlich in den USA gehandelt werden.", "🖼️ Trade-Bild aufgeräumt: Der unklare Zusatz „eigene Marken“ unten ist weg, und die Datumsangaben unter dem Chart laufen nicht mehr ineinander.", "🔑 API-Schlüssel neu sortiert: Die Schlüssel für Kurse und Daten stehen oben. Die KI ist freiwillig – sie steht unten zum Ausklappen, dort wählst du deinen Anbieter.", "🔐 Sicherungen besser geschützt: Die App erzeugt auf Wunsch ein starkes Passwort mit 32 zufälligen Zeichen. Neue Passwörter brauchen mindestens 20 Zeichen, und das Durchprobieren von Passwörtern dauert bei neuen Sicherungen dreimal so lange. Die Verschlüsselung (AES-256) gilt nach heutigem Stand auch gegen Quantencomputer als sicher. Alte Sicherungen lassen sich weiter öffnen."],
  "0.122": ["🔑 Eigene Datendienste: Mit einem kostenlosen Schlüssel von Finnhub, Twelve Data, Financial Modeling Prep oder Alpha Vantage holst du dir bei US-Werten zusätzliche Angaben – Quartalszahlen-Termin, Schlagzeilen, Kennzahlen, Umsatz, Gewinn und Schulden. Die Links zum Schlüssel stehen unter ⚙️ → API-Schlüssel. Geladen wird nur auf Knopfdruck, gesendet wird nur das Börsenkürzel.", "⏰ Vorbörslich oder nachbörslich: Mit einem Finnhub-Schlüssel steht beim Quartalszahlen-Termin statt „Uhrzeit offen“, ob die Zahlen vor oder nach dem Handel kommen – wenn der Dienst es weiß.", "🤖 KI zeichnet im Chart: Bei „📍 Mein Trade“ kann deine KI wichtige Kursmarken als gestrichelte Linien einzeichnen, mit kurzer Begründung. Mit + übernimmst du eine Marke als eigene Linie. Gesendet werden nur Kürzel und Kerzen – keine Stückzahl, keine Beträge. Nur wenn du die KI eingeschaltet hast."],
  "0.121": ["🛑 Gesamtrisiko in der Übersicht: Was verlierst du, wenn alle deine Stops greifen – in Euro und in % vom Depotwert. Dazu je Position, welche Hebelprodukte keinen Stop haben und wie viel Geld ganz ohne Stop im Depot liegt. Den Stop setzt du wie bisher bei „📍 Mein Trade“.", "📐 Linien und Muster im Chart: Unterstützung, Widerstand, Doppel-Top und Doppel-Boden zeichnet die App automatisch ein – bei „📍 Mein Trade“, im Hebel-Rechner und in Notizen. Mit einem Tipp auf „Linien & Muster“ blendest du sie aus. Nur aus den gezeigten Kerzen gerechnet, keine Prognose.", "💥 Liquidationszonen im Hebel-Rechner: Bei Perps zeigt eine Tabelle, bei welchem Kurs Long und Short je Hebel liquidiert werden. Auf Wunsch auch als Linien im Chart.", "🕯️ Kerzen 15m, 1h, 4h und 1D jetzt auch im Hebel-Rechner und in Notizen mit Chart.", "🎚️ Hebel bis 200× bei Bitunix: Der Regler im Hebel-Rechner geht bei Bitunix jetzt bis zum Höchsthebel des Coins – BTC und ETH bis 200×, SOL und XRP bis 100×. Gerechnet wird mit der Wartungsmarge des Coins, z. B. 0,3 % bei BTC."],
  "0.120": ["📊 Quartalszahlen mit „Haar in der Suppe“: Nach den Zahlen zeigt die Karte im Kalender sofort, was nicht gut war – Erwartung verfehlt, Umsatz oder Gewinn unter Vorjahr, negativer freier Cashflow, gesenkte Schätzungen. Darunter der Ausblick der Analysten für die nächsten Quartale und Geschäftsjahre.", "⏰ Warnung vor Quartalszahlen: Meldet ein Wert aus deinem Bestand in den nächsten 7 Tagen Zahlen, steht das oben auf der Übersicht. Hebelprodukte stehen zuerst – mit dem Abstand zum Knock-out."],
  "0.119": ["📷 Trade als Bild teilen: Das Bild zeigt jetzt Gewinn/Verlust in %, Ø Einstand und Break-even mit Währung, Preisachse, Datum am Kauf- und Verkaufspfeil, die letzten Käufe und Verkäufe mit Kurs, Hoch und Tief, Zeitraum, Kerzenart, Stand und Quelle. Stückzahlen und Beträge stehen nicht drin, und „Beträge aus“ gilt auch im Bild.", "🐞 Fehlerprotokoll: Beim Einschalten eines Alarms erscheint kein Fehler mehr, solange Android noch nach der Erlaubnis fragt. Auch beim Einlesen von Screenshots steht kein falscher Fehler (DK-99) mehr im Protokoll. Hinweise wie „Die PINs sind nicht gleich“ zählen nicht mehr als technischer Fehler."],
  "0.117": ["📸 Screenshot einer Bestandsübersicht importierbar – für alle Broker und Depot-Arten (Kraken, Scalable, Trade Republic, comdirect, Smartbroker+, Bitvavo …), offline per Texterkennung: Die App liest je Wert Stückzahl, Wert und Kaufkurs, Einstand oder Gewinn/Verlust, rechnet daraus den Einstand und übernimmt das Euro-Guthaben. Übernommen werden nur Werte, die noch nicht im Depot sind."],
  "0.115": ["📉 Realisierte Verluste sind jetzt sichtbar: Die Kachel „Realisiert“ zeigt unter dem Ergebnis die Summe aller Verlust-Verkäufe – in Euro und in % auf den Einstand.", "📊 Neu unter dem Wertverlauf: „Max. Drawdown“ – der größte Rückgang im gewählten Zeitraum, in Euro und in %. Ein- und Auszahlungen sind herausgerechnet.", "📊 Realisiert zeigt jetzt „% auf den Einstand“ – wie die Dividenden, damit beide Prozentzahlen vergleichbar sind. Bisher stand dort die Rendite auf den verkauften Einstand, die bei viel Daytrading winzig ausfiel."],
  "0.113": ["✨ „Was ist neu“ aufgeräumt: Nach einem Update zeigt diese Karte nur noch die großen Punkte der neuen Version – alle Details stehen auf der Webseite unter „Änderungen“."],
  "0.110": ["🔑 Sicherung einlesen: Leerzeichen oder ein Zeilenumbruch, die beim Kopieren des Passworts mitrutschen, stören nicht mehr.", "🏷️ Eine Position ohne Wertpapier-Namen zeigt nicht mehr eine leere Zeile, sondern „Wertpapier ohne Namen“.", "🔔 Alarme sind jetzt nach Herkunft getrennt: je Depot und Watchlist ein eigener Block, und jeder Alarm trägt sein Depot bzw. „Watchlist“ als Marke.", "🛠️ Sicherung hinzufügen: Alarme der neuen Depots kommen jetzt immer mit – auch wenn dieselbe Sicherung ein zweites Mal eingelesen wird (das zweite Depot heißt dann „… (Sicherung 12.12.) 2“). Basiswert-Alarme zeigen aufs neue Depot."],
  "0.109": ["🗂️ Neu: Sicherung einlesen ohne Datenverlust – eine komplette Sicherung (.dksafe) kommt jetzt standardmäßig als neue Depots dazu, deine jetzigen Daten bleiben. „Alles ersetzen“ gibt es nur noch auf ausdrücklichen Wunsch.", "📲 .dksafe direkt aus Telegram, Signal oder der Dateien-App öffnen: auf die Datei tippen oder „Teilen“ → Depot-Kompass. Unter Import steht jetzt Schritt für Schritt, wie das Einlesen einer Sicherung geht."],
  "0.108": ["🔔 Neu: Stufen-Alarm – meldet sich ab einem Startkurs und dann bei jeder Stufe näher am Ziel, erst grob (z. B. alle 0,5 %), kurz vor dem Ziel fein (z. B. alle 0,1 %).", "🎯 Zwischenstufen klingeln einmal, das Ziel wie ein normaler Alarm. Anlegen: Alarm → Art „Stufen-Alarm“."],
  "0.106": ["🕘 Kalender: Bei Quartalszahlen steht jetzt, ob sie vorbörslich, während der Börsenzeit oder nachbörslich kommen – mit Uhrzeit in deutscher Zeit (MEZ/MESZ) und New-York-Zeit.", "📞 Wenn bekannt, steht auch die Uhrzeit der Telefonkonferenz (Call) dabei; geschätzte Termine sind als „Termin geschätzt“ markiert."],
  "0.104": ["🧹 Kleinere App-Datei: Alte interne Sicherungskopien sind nicht mehr im App-Paket.", "🔒 Jede neue Version wird vor der Veröffentlichung automatisch auf private Daten geprüft."],
  "0.103": ["📊 Prozente überall: Zu jedem Betrag steht jetzt auch, wie viel Prozent das ist – in der Übersicht, im Konto, in Kalender und Gewinn-Kalender, bei der Steuer, auf der Detailseite und in allen Rechnern und Notizen (z. B. Nachkauf, Gewinnmitnahme, Tranchen, Hebel).", "🔢 Gut zu wissen: Bei „Zahlen verstecken“ werden die Prozente wie bisher mit versteckt.", "⭐ Nützliche Webseiten: stocknear steht jetzt ganz oben als Haupt-Quelle für US-Aktien und Fonds."],
  "0.102": ["⏱️ Benachrichtigungen: Kurse und Alarme jetzt auf Wunsch alle 1, 5, 15, 30 oder 45 Minuten prüfen (bisher frühestens stündlich). Bei 1 und 5 Minuten zeigt die App einen Hinweis zu Datenvolumen und Akku.", "📰 Schlagzeilen haben einen eigenen Takt – direkt unter News einstellbar. Sie brauchen viel mehr Daten als Kurse.", "🎵 Eigene Alarm-Töne: neben MP3 auch WAV, M4A, OGG – bis 8 MB.", "📤 Teilen aus Signal und anderen Apps: Depot-Kompass taucht jetzt bei allen Dateien in der Teilen-Liste auf.", "🔁 Alarm-Ton in Schleife: Kurze Töne (z. B. 1 Sekunde Sirene) wiederholen sich, bis du „Alarm aus“ drückst, die Meldung wegwischst oder öffnest – höchstens 5 Minuten. Abschaltbar in den Alarm-Einstellungen.", "📈 Alarm antippen öffnet direkt den Chart des Werts und holt die aktuellen Kurse.", "🗂️ „Mehr“ neu sortiert: oben Depots, Buchungen, Steuer, Sachwerte, Benachrichtigungen, API-Schlüssel, Broker – unten Fehler melden und Credits."],
  "0.101": ["🔔 Alarm-Einstellungen in den Einstellungen: Lautstärke, Vibration (aus, leicht, normal, stark), Standard-Ton und eigene Töne – „🎵 MP3 hinzufügen“ (bis zu 5, je höchstens 2 MB, bleiben nur auf dem Handy). Dort stehen auch alle Alarme: an/aus, bearbeiten, löschen, neu.", "📊 Quartalszahlen sind da: Die Benachrichtigung öffnet die Zahlen direkt (Ergebnis je Aktie gegen Erwartung, Umsatz, Gewinn). In der Übersicht steht ein Hinweis für Werte im Bestand, deren Zahlen in den letzten Tagen kamen.", "📥 Watchlist-Import: Tabellen mit Spalten wie „Symbol;Name;Gruppe;Typ“ kommen jetzt vollständig an – mit Ticker, Name und Art (Aktie, ETF, Krypto, Rohstoff). Vorher wurde bei solchen Dateien nur der erste Wert übernommen."],
  "0.100": ["🛠️ „📍 Mein Trade“: Der Wechsel von Linie auf Kerzen klappt jetzt auch, wenn das Laden einmal scheitert (z. B. kurz kein Netz) – mit Hinweis und „🔄 Neu laden“. Fehlt an einzelnen Tagen ein Eröffnungskurs, bleiben es trotzdem Kerzen.", "🇺🇸 Aktien aus einem ISIN-Import (z. B. Trade Republic, NVIDIA als NVD.DE) bekommen Optionsmarkt und Nachtsitzung jetzt auch: Die App sucht einmal das US-Kürzel (NVDA) und rechnet Nachtkurse in Euro um.", "🌃 Nasdaq 23/5 richtig: Nachtsitzung 21–4 Uhr New York (bei uns 3–10 Uhr), 20–21 Uhr ist Pause. „Nasdaq jetzt“ zeigt den laufenden Abschnitt und die Zeiten bei uns. Bei Hebelprodukten zeigt die Box nachts den letzten Nasdaq-Nachtkurs statt „kein Kurs“.", "📅 Neuer Watchlist-Kalender: Heatmap mit gleich großen Kacheln (grün/rot nach Tagesverlauf, aktueller Kurs und % zum Vortag, nachts 🌃 Nachtkurs), Monatskalender mit Quartalszahlen, Ex-Dividende und Zahltag und Insights je Wert (nächste Zahlen, letzte Überraschung, Analysten-Kursziel, KGV).", "🔎 KI-Frage „Point of Interest“: Was steht gerade im Fokus? Aus Schlagzeilen, Watchlist und Terminen schlägt die KI Werte und Themen zum Recherchieren vor – mit Quelle und Risiken, ohne Kaufempfehlung.", "🗓️ Gewinn-Kalender: „Bester Tag“ nur noch bei einem Gewinntag; die Tageszahl auf farbigen Feldern ist besser lesbar."],
  "0.99": ["🕯️ „📍 Mein Trade“ mit Kerzen: auf der Detailseite jeder Position 15m, 1h, 4h oder 1D wählen – mit Volumen, vor- und nachbörslich, bei vielen Kerzen zum Wischen. 4-Stunden-Kerzen baut die App aus Stundenkerzen. Die Linie bleibt wählbar.", "🌙 Nasdaq handelt jetzt fast rund um die Uhr (23/5, Nachtsitzung 21–4 Uhr New Yorker Zeit). Bei US-Aktien zeigen 15m, 1h und 4h die Nachtsitzung als hohle Kerzen (Nasdaq-Minutenkurse, ohne Volumen). Jede einmal geladene Nacht merkt sich die App.", "🎲 Optionsmarkt im Detail von US-Aktien, US-ETFs, BTC und ETH (bei Turbos und Knock-outs der Basiswert): Calls gegen Puts nach offenen Kontrakten, Put/Call-Verhältnis, Max Pain, erwartete Bewegung bis zum nächsten Verfall und die Basispreise mit den meisten Calls und Puts – öffentliche Daten von Nasdaq bzw. Deribit, nur auf Knopfdruck."],
  "0.98": ["📈 Gewinn-Kalender: Tag antippen → bei jedem Verkauf „📈 Chart“ zeigt den ganzen Trade mit ▲ Einstieg und ▼ Ausstieg, Kerzen und Volumen. Mit Uhrzeit (Trade-Republic-Export) 1 Stunde davor bis 1 Stunde danach in 5-Minuten-Kerzen, Zeitfenster wählbar. Schon importierte Trades bekommen die Uhrzeit beim nächsten Einlesen des Exports.", "💜 Credits neu geordnet: Team, Inspiration, Nützliche Webseiten, Fremde Bausteine & Daten, Unterstützen.", "🧾 Steuer-Übersicht: deutlich als ungefähre Übersicht ohne Gewähr gekennzeichnet."],
  "0.97": ["🧹 Kleine Aufräumarbeit im Code, sonst wie 0.96."],
  "0.96": ["🔎 Neu: „Nützliche Webseiten“ für die eigene Recherche – Heatmaps, Fear & Greed, Kurse, Termine, Kennzahlen, ETFs und Pflichtmeldungen. Zu finden unter Mehr, in den Einstellungen und bei den Credits.", "⭐ Shoutout an stocknest.app: Aktien vergleichen, DCF-Bewertung und Screener – kostenlos, ohne Anmeldung."],
  "0.95": ["🎯 Hebelprodukte zeigen den Basiswert jetzt auch, wenn Trade Republic ihn nicht mitliefert – dann aus dem Onvista-Namen (z. B. „Space Exploration Technologies Long 48,85 $“), in Liste, Heatmap und Detailseite. Turbos, die als „Zertifikat“ ankamen, heißen jetzt richtig „Knock-out“.", "📐 Detailseite eines Hebelprodukts: „Hebel beim Kauf“ (mit Kauftag) und „Hebel heute“ stehen oben bei den Kennzahlen. Kennt Onvista das Bezugsverhältnis nicht, wird es aus Preis und Abstand ermittelt (mit * markiert).", "✎ Unter „Angaben zum Produkt“ lässt sich der Name des Basiswerts von Hand eintragen (z. B. „SpaceX“) – er geht dann allem anderen vor."],
  "0.94": ["🎯 Hebelprodukte von Trade Republic zeigen jetzt den Basiswert im Namen (z. B. „NVIDIA Long 105,5 $“) und den Hebel beim Kauf – genau berechnet aus Knock-out, Bezugsverhältnis (Onvista), deinem Einstand und dem Devisenkurs am Kauftag. Daneben steht der Hebel heute.",
           "🔄 Notizen: „Kurse aktualisieren“ zieht gespeicherte Rechnungen und Notiz-Charts mit – aktueller Kurs und die Kerzen des gewählten Zeitraums mit Hoch und Tief. Fehlt bei der Kursquelle ein Tag, wird er aus den Stundenkursen ergänzt (z. B. der Bitcoin-Rutsch am 04.12.).",
           "🐞 Fehlerprotokoll: „Bild gespeichert“ ist keine Fehlermeldung mehr (wurde als DK-99 gezählt)."],
  "0.93": ["📍 Positions-Chart „Mein Trade“ in jeder Position: Kurse ab dem Einstieg des aktuellen Trades (Daytrading: alte, geschlossene Runden zählen nicht), ▲ Kauf und ▼ Verkauf genau am Tag, Ø-Einstand und Break-even als Linie, Hoch/Tief im Zeitraum.", "🎯 Hebelprodukte (z. B. Turbo auf NVIDIA): Chart des Basiswerts mit Knock-out-Schwelle und Break-even.", "👆 In den Chart tippen setzt eigene Ausstiegspunkte (Ziel, Teilverkauf, Stop) – mit Gewinn/Verlust bei diesem Kurs und Chance : Risiko. Speichern als Alarm (auch im Hintergrund, beim Zertifikat auf den Basiswert) und teilen als Bild oder Text."],
  "0.92": ["💶 Trade-Republic-Import: Aktien aus einer Zeichnung (IPO) werden jetzt richtig gebucht – die Vorauszahlung und die Rückerstattung sind keine Aus- und Einzahlung mehr, sondern der Kauf selbst. Dadurch stimmt das Guthaben (vorher doppelt abgezogen). Schon importierte Zeichnungen werden beim Öffnen automatisch repariert.", "🎯 Gewinn-Kalender: Trefferquote, Gewinn- und Verlusttage auch über den ganzen Verlauf („ges.“), nicht nur im Monat.", "👆 Gewinn-Kalender: Tag antippen zeigt, welcher Verkauf ihn ausmacht (Stück, Kurs, Einstand, Kosten). Offene Käufe – z. B. ein laufendes Zertifikat – zählen erst, wenn sie verkauft sind."],
  "0.91": ["🛡️ Sicherheits-Update / Hotfix: Kurse kommen jetzt von der Börse deines Brokers – Standard LS Exchange (Trade Republic, Handel bis 23 Uhr), Geldkurs wie beim Broker. Bisher kamen sie über Yahoo von Xetra oder Frankfurt, dadurch lag „seit Kauf“ teils mehrere Prozentpunkte daneben (im Test bis 4,5). Andere Börse wählbar unter Import → Aus dem Internet laden (gettex, Tradegate, Xetra oder Yahoo wie bisher).", "🔔 Alarme im Hintergrund prüfen mit demselben Börsenkurs wie die App – Kurs-Marken, Zonen und %-Alarme lösen nicht mehr an einem anderen Kurs aus.", "🎯 Trade-Republic-Import: Turbos und Knock-outs (z. B. „Long 105,5 $“) werden als Hebelprodukt erkannt und bekommen den Geldkurs des Emittenten – schon importierte werden beim nächsten Aktualisieren umgestellt.", "ℹ️ Im Detail einer Position steht jetzt, woher der Kurs kommt (Börse, Geld-/letzter Kurs, Uhrzeit).", "🔊 Alarme mit eigenem Ton: Neben dem Ton je Wert kann jetzt jeder einzelne Alarm einen eigenen Ton bekommen (z. B. Stop anders als Ziel). Werte ohne Yahoo-Ticker, aber mit ISIN (Kurs von der Börse) prüft jetzt auch der Hintergrund – mit Ton.", "🔌 Broker-Verbindungen (nur lesen) für Trading 212, Kraken, Binance, Bitpanda und Alpaca: Schlüssel einfügen – die App erkennt am Aufbau, von welchem Broker er ist, und zeigt, was er liefert. Auf Knopfdruck werden Stückzahlen und Guthaben beim Broker mit der App abgeglichen. Kein Handel, keine Auszahlung, es wird nichts gebucht."],
  "0.90": ["⚡ Ad-hoc auf Englisch: Steht die App auf Englisch, sucht sie Ad-hoc-Meldungen zusätzlich in englischen Quellen – dieselbe Meldung kommt trotzdem nur einmal.", "✂️ Aktiensplit als Buchungsart: Verhältnis eingeben (z. B. 4:1 oder 1:10) – die Stückzahl wird am Split-Tag umgerechnet, der Einstand bleibt gleich.", "🔁 Sparpläne: unter Mehr → Buchungen anlegen (Sparrate, Tag im Monat). Jede Ausführung kommt als Vorschlag, gebucht wird erst nach deiner Bestätigung mit dem Kurs. Der Broker-Export ersetzt sie später automatisch.", "🐞 Fehler-Hinweis: Gab es seit dem letzten Mal technische Fehler, zeigt die Übersicht einen Hinweis mit „Bericht ansehen“. Gesendet wird nie automatisch.", "📐 Chartmarken-Vorschlag: Im Detail einer Aktie oder eines ETFs rechnet die App aus dem Jahres-Chart Unterstützungen, Widerstände und gleitende Durchschnitte – nur Marken, keine Prognose.", "📱 Tablet, Faltgerät und Querformat: breitere Ansicht auf großen Bildschirmen, kompakte Leiste im Querformat, Fenstergröße frei veränderbar ohne Neustart der App.", "🖥️ Desktop: Aktualisieren mit einem Befehl (aktualisieren.sh bzw. aktualisieren.ps1 im Ordner desktop)."],
  "0.89": ["💱 Rechner in Franken, Pfund, Kanada-Dollar und USDT: rechnen jetzt mit eigenem Zeichen und eigenem Kurs zum Euro statt als Dollar.", "📥 Binance-Import: Käufe und Verkäufe gegen USDT/USDC lassen sich per Knopf in Euro umrechnen (Tageskurs vom Handelstag, nur auf Knopfdruck).", "⚡ Ad-hoc-Meldungen: höchstens 3 je Prüfung, der Rest kommt als eine Sammelmeldung. Dieselbe Meldung aus zwei Quellen kommt nur einmal.", "🔔 Ad-hoc-Abo: Werte ohne Ticker zeigen „erst Ticker suchen“ statt eines Hakens, der nie etwas meldet.", "🧮 Hebel-Rechner: Der Regler zeigt 1,01 statt 1 – so wie gerechnet wird."],
  "0.88": ["🌍 Englisch: Dividenden-Kalender zeigt den Monat in jedem Monat richtig übersetzt („Dividends December“ statt „Dividenden December“).", "📰 News und Ad-hoc-Abos nehmen jetzt Werte aus allen eigenen Depots, nicht nur aus dem gerade offenen. Beobachtete Depots bleiben außen vor (außer das offene)."],
  "0.87": ["🔢 Rechner: Werte aus einer Position werden in Englisch nicht mehr ×1000 übernommen, Ø-Einstand und Kurs mit allen Stellen (auch DOGE, SHIB); „0.005“ bleibt 0,005.", "🙈 „Beträge aus“: Einsatz, Max.-Verlust und Ordergebühr im Hebel-Rechner verdeckt, Kurse in den Kacheln folgen „Kurse verbergen“; Hebel-Notizen speichern nur noch Kurse und Prozente.", "🔔 Benachrichtigungen: beobachtete Depots melden sich nicht mehr, keine doppelten Meldungen nach dem Aufräumen, Kleinstkurse mit genug Stellen, Alarm-Töne dauerhaft richtig.", "📞 Notruf- und Seelsorge-Nummern öffnen am Handy das Wählfeld.", "🧮 Hebel-Rechner merkt sich Spot/Hebel wieder über einen Neustart.", "🖥️ Desktop: PIN-Bremse gilt auch beim Aufheben der Sperre, Sperren nur mit gültiger Sitzung.", "🌍 Englisch: Fußtext im Hebel-Rechner (Spot, Zertifikat in anderer Währung) übersetzt.", "📱 Handy: Ton-Auswahl und Vergleichstabelle brechen Namen nicht mehr mitten im Wort um."],
  "0.86": ["🧹 Kleinere Textkorrekturen in „Was ist neu“ und bei den Credits."],
  "0.85": ["🪙 Hebel-Rechner: oben direkt „Hebel & Derivate“ oder „Spot (ohne Hebel)“ wählen – neu auch Spot direkt beim Broker (Aktie, ETF, Krypto). Die Wahl bleibt für neue Rechnungen.", "💱 Krypto-Paar wählbar: nach der Suche z. B. XRP/EUR, XRP/USD oder XRP/CHF antippen – Kurs, Chart und Rechner-Währung folgen dem Paar.", "🔔 News-Benachrichtigungen ohne Spam: direkt auf der News-Seite an/aus, nur fürs eigene Portfolio oder mit Watchlist, höchstens 1–10 Meldungen je Prüfung, der Rest als eine Sammel-Meldung.", "⚡ Ad-hoc-Meldungen: unter News je Wert abonnieren. „News laden“ sucht dann extra danach, mit Benachrichtigungen meldet sich das Handy auch im Hintergrund. Neuer Filter „⚡ Ad-hoc“."],
  "0.84": ["📈 Hebel-Rechner: Der Kurs-Chart erscheint jetzt auch ohne Einstieg und Hebel. Bei Knock-out-Produkten wird mindestens mit Hebel 1,01 gerechnet – bei Hebel 1 lag der Knock-out auf 0 und KO-Produkte verschwanden.", "🔗 Zertifikate-Finder: Jeder Treffer hat jetzt einen Link „Onvista ↗“ zum Datenblatt.", "📰 News: neue Filter „Mein Portfolio“ und „Beobachtet“ (beobachtete Depots + Watchlist). Die Marktstimmung steht jetzt bei den News statt in der Übersicht.", "🔐 Desktop: PIN mit scrypt geschützt, im Heimnetz nur noch mit App-PIN und eigener Sitzung je Browser. Nach richtiger PIN öffnet sich die App sofort."],
  "0.83": ["🔄 Nach Update suchen: unter Mehr → Über die App fragt die App auf Knopfdruck bei GitHub nach der neuesten Version und zeigt, wie du aktualisierst (Handy: Obtainium oder APK, PC: git pull bzw. neue ZIP + docker compose). Es wird nichts automatisch installiert."],
  "0.81": ["🎫 Kontakt nur noch über ein Ticket auf unserem Discord – die App öffnet keine E-Mail mehr. Sicherheitslücken bitte vertraulich per Ticket oder privat über GitHub melden."],
  "0.80": ["🔊 Alarm-Töne je Wert: unter Watchlist → Alarme eigenen Ton wählen (8 eigene Töne) und vorab anhören. Melden sich mehrere Werte gleichzeitig, kommen die Töne nacheinander – so hörst du, welcher Wert es ist.", "⚖️ Tranchen-Rechner: Kaufpreis wählbar – Marktpreis oder eigener Preis (Limit-Order). Neu: „Jetzt kaufen oder auf Limit warten?“ – Szenario A (sofort) und B (Limit) nebeneinander, optional mit 2. Tranche: Kapital, neue Position, neuer Ø und Unterschied, dazu Kapital bis zum Ziel-Ø."],
  "0.79": ["✨ KI ist jetzt standardmäßig ausgeblendet – unten in der Leiste und unter „Mehr“. Wer sie nutzen möchte: Einstellungen → Zusatzmodule → KI-Zusammenfassung einschalten, dann erscheint „KI“ unten in der Leiste. Ohne Schalter wird nie etwas gesendet."],
  "0.78": ["📊 Krypto im Detail: Long/Short und Open Interest (Kraken Futures, Binance Futures) auf Knopfdruck – dazu Fibonacci aus dem 4h-Chart (letztes Hoch und Tief) und Marken-Vorschläge (Pivot, Unterstützung, Widerstand).",
           "📥 Neuer Import: Binance – Handelsverlauf (Spot gegen Euro). Andere Paare werden sichtbar übersprungen. Zum Ausprobieren liegt eine Testdatei bei.",
           "💵 Einstellungen → Depot-Anzeige: Werte wahlweise in US-Dollar (nur Anzeige, gerechnet wird in Euro).",
           "🌡️ Marktstimmung: Link zum CNN Fear & Greed Index für Aktien."]
};
const versionZahl = (v) => String(v).split(".").map((x) => +x || 0).reduce((a, x) => a * 1000 + x, 0);
// 0.113 (Wunsch Team 13.12.2026): nur die großen Punkte der AKTUELLEN Version, alle Details auf der Webseite.
// Kurzfassung je Version in WAS_NEU_KURZ (ohne Eintrag: die Punkte aus WAS_NEU). Ältere Versionen werden nicht mehr gestapelt.
const WAS_NEU_KURZ = {
  "0.142": ["📄 Steuer-Nachweis zum Drucken und als Liste"],
  "0.141": ["⬆⬇ Töne, die hörbar steigen oder fallen", "🗣 Ansage nach dem Ton", "🔔 „Bruch + Retest“ in der Alarm-Liste", "🖼 Bilder aus dem Chart Analyst"],
  "0.140": ["🔔 Alarme auf allen Geräten gleich", "🎵 Eigener Ton für steigt, fällt, Take-Profit, Stop-Loss"],
  "0.138": ["📸 Offene Futures-Position aus einem Bild", "🛑 Tabelle: Stop oder Liquidation", "📊 Indizes in Punkten statt Euro"],
  "0.136": ["📓 Trading-Tagebuch mit Trefferquote", "📥 Bitunix-Import mit einem Knopf", "📈 Futures-Depot mit Verlauf und Drawdown", "🔄 Positionen direkt von Bitunix holen", "📁 Dokumente ablegen, nur auf deinen Geräten", "📝 Bilder mit einem Tipp in die Notizen"],
  "0.135": ["🔗 Handy und Desktop-App abgleichen", "💾 Eine Sicherung für App und Chart", "⏱️ PIN-Abfrage bis 4 Stunden wählbar", "🪙 Krypto-ETPs richtig erkannt", "📈 Desktop: offene Bitunix-Positionen im Chart"],
  "0.133": ["⚖️ Futures-Depot: Ergebnis, Gebühren und Trefferquote", "🖼️ Bilder geschlossener Futures-Trades einlesen", "🧾 Steuer: Hebel-Trades in eigener Zeile"],
  "0.132": ["🧮 Hebel-Trades: Ergebnis statt Summe aller Trades", "📈 Wertentwicklung neuer Hebel-Konten stimmt"],
  "0.131": ["🔌 Bitunix verbinden: offene Futures-Positionen ansehen"],
  "0.130": ["💶 „Eingezahlt“ zeigt nur echte Einzahlungen", "📉 Gewinn bei jungen Depots stimmt"],
  "0.129": ["📥 Bitunix: geschlossene Hebel-Trades einlesen", "🖼️ Bitunix-Gewinnkarte wird erkannt", "📦 ZIP mit CSV direkt einlesen"],
  "0.128": ["🔗 Desktop: Verbindung zum Chart Analyst", "📈 Desktop: Wert direkt im Chart öffnen"],
  "0.127": ["📝 Notizen einem Produkt zuordnen", "🎯 Take-Profit wechselt bei Long/Short die Seite", "🔎 Vorschläge schon beim Tippen", "🏦 Erst der Broker, dann seine Produkte"],
  "0.126": ["📈 Hebelprodukte: Gewinn/Verlust mit aktuellem Geldkurs", "🎚️ Mini-Futures: Hebel und Break-even stimmen jetzt", "📅 Gewinn-Kalender trennt Kurs und Gebühren"],
  "0.125": ["🎯 Zertifikate zeigen jetzt zuverlässig den Chart des Basiswerts", "📍 Dein Einstieg als Linie im Basiswert", "🎚️ Hebel-Verlauf unter dem Chart"],
  "0.124": ["📸 Kraken-Screenshot: Stückzahlen wie 2,125 stimmen jetzt", "🔑 Datendienste finden jetzt auch abgekürzte Basiswerte wie SpaceX", "🔎 Fehlendes Börsenkürzel direkt in der Karte suchen", "🖼️ Trade-Bild aufgeräumt", "🤖 KI-Schlüssel: freiwillig, unten zum Ausklappen", "🔐 Starkes Sicherungs-Passwort auf Knopfdruck"],
  "0.122": ["🔑 Eigene Datendienste: vier kostenlose Schlüssel jetzt nutzbar", "⏰ Quartalszahlen: vor- oder nachbörslich (mit Finnhub)", "🤖 KI zeichnet Kursmarken in deinen Trade-Chart"],
  "0.121": ["🛑 Gesamtrisiko: was weg ist, wenn alle Stops greifen", "📐 Unterstützung, Widerstand, Doppel-Top und Doppel-Boden automatisch im Chart", "💥 Liquidationszonen je Hebel im Rechner", "🎚️ Hebel bis 200× bei Bitunix"],
  "0.120": ["📊 Quartalszahlen: „Haar in der Suppe“ und Ausblick der Analysten auf einen Blick", "⏰ Warnung, wenn ein Wert im Bestand bald Zahlen meldet – Hebelprodukte zuerst"],
  "0.119": ["📷 Trade als Bild: mit Gewinn/Verlust in %, Preisachse, Kaufdaten, Stand und Quelle", "🐞 Kein falscher Fehlercode mehr beim Einschalten von Alarmen"],
  "0.117": ["📸 Bestands-Screenshot importierbar – alle Broker, offline"],
  "0.115": ["📉 Realisierte Verluste und Max. Drawdown – in € und %", "📊 Realisiert jetzt in % auf den Einstand – wie die Dividenden"],
  "0.113": ["✨ „Was ist neu“ zeigt nur noch die großen Punkte – Details auf der Webseite"],
};
const WEBSEITE_AENDERUNGEN = () => (typeof sprache === "function" && sprache() === "en")
  ? "https://depot-kompass.pages.dev/en/#changes" : "https://depot-kompass.pages.dev/#aenderungen";
function wasNeuKarte() {
  const v = appVersion(), e = EIN();
  if (!WAS_NEU[v] || e.neuGesehen === v) return "";
  const hatDaten = Object.values(S.depots || {}).some((d) => (d.buchungen || []).length);
  if (!hatDaten) { (S.einstellungen ||= {}).neuGesehen = v; return ""; }
  const punkte = WAS_NEU_KURZ[v] || WAS_NEU[v];
  return `<section class="karte" style="border-left:4px solid var(--akzent, #7c5cff)">
      <b>✨ Neu in Version</b> <b>${esc(v)}</b>
      <ul style="margin:6px 0 10px;padding-left:18px">${punkte.map((z) => `<li style="display:list-item;margin:4px 0">${esc(z)}</li>`).join("")}</ul>
      <p class="klein" style="margin:0 0 10px"><a href="${WEBSEITE_AENDERUNGEN()}" target="_blank" rel="noopener noreferrer">🌐 Alle Details auf der Webseite</a></p>
      <button class="knopf klein" data-los="neu-gelesen">Verstanden</button>
    </section>`;
}


// ---------------------------------------------------------------- Reiter „Derivate“ auf der Notizen-Seite (0.68, Wunsch Team 20.11.2026)
function derivateInfo() {
  return `<section class="karte"><p style="margin-top:0">Hier rechnest du Hebelprodukte durch: Broker und Produktart wählen, Basiswert suchen, Einstieg, Stop-Loss und Max.-Verlust – der Chart zeigt Knock-out, Stop-Loss und Take-Profit, in Prozent und Euro. Darunter findest du passende echte Zertifikate mit WKN.</p>
    <p class="klein"><b>Knock-out-Zertifikat (Turbo):</b> Knock-out = Basispreis, der Hebel ergibt sich aus dem Abstand. <b>Mini-Future:</b> ohne Laufzeit, Knock-out-Schwelle liegt vor dem Basispreis, danach gibt es oft einen Restwert. <b>Perp:</b> Kontrakt an einer Krypto-Börse ohne Ablauf – den Hebel wählst du selbst.</p>
    <p class="klein" style="margin-bottom:0">Den genauen Knock-out zeigt das Produktblatt des Emittenten bzw. die Börse. Keine Anlageberatung.</p></section>`;
}
document.addEventListener("click", (ev) => {
  const x = ev.target.closest("[data-notiz-reiter]");
  if (!x) return;
  ui.notizReiter = x.dataset.notizReiter;
  if (ui.notizReiter !== "derivate") ui.rechnerOffen = false;
  if (ui.notizReiter !== "posgr") ui.posgrOffen = false;
  if (ui.notizReiter !== "nachkauf") ui.nachkaufOffen = false;
  if (ui.notizReiter !== "gewinn") ui.gewinnOffen = false;
  zeichnen(); scrollTo(0, 0);
});

// 0.69: Rechner liegen als Reiter oben - "schließen" fuehrt zurueck zu den Notizen
document.addEventListener("click", (ev) => {
  const x = ev.target.closest('[data-posgr-auf="0"],[data-nachkauf-auf="0"],[data-gewinn-auf="0"],[data-rechner-auf="0"]');
  if (x && ui.seite === "notizen" && ui.notizReiter) ui.notizReiter = "notizen";
  // aus einer Position in einen Rechner springen: passender Reiter
  const a = ev.target.closest("[data-posgr-aus],[data-nachkauf-aus],[data-gewinn-aus]");
  if (a) { ui.notizReiter = null; ui.rechnerOffen = false; }      // Reiter "Notizen" zeigt dann genau den geoeffneten Rechner
}, true);

// ------------------------------------------------------------ 0.69: HTML-Tabellen, Watchlist-Import, Depot -> Watchlist
/** Groesste Tabelle einer HTML-Datei als CSV (Trenner ;) - fuer gespeicherte Bank-/Broker-Seiten. Leer = keine Tabelle. */
function htmlZuCsv(html) {
  let doc;
  try { doc = new DOMParser().parseFromString(String(html).slice(0, 20e6), "text/html"); } catch { return ""; }
  const tabellen = [...doc.querySelectorAll("table")].map((t) => [...t.querySelectorAll("tr")]
    .map((tr) => [...tr.querySelectorAll("th,td")].map((c) => c.textContent.replace(/\s+/g, " ").replace(/;/g, ",").trim()))
    .filter((z) => z.some(Boolean)));
  const t = tabellen.filter((x) => x.length > 1).sort((a, b) => b.length * (b[0]?.length || 1) - a.length * (a[0]?.length || 1))[0];
  if (!t) return "";
  const breite = Math.max(...t.map((z) => z.length));
  return t.filter((z) => z.length >= Math.min(2, breite)).map((z) => z.join(";")).join("\n");
}

function watchImportKarte() {
  const depots = Object.entries(S.depots).filter(([, d]) => Object.keys(d.instrumente || {}).length);
  return `<details class="karte" ${ui.watchImportOffen ? "open" : ""} data-watch-import-auf><summary><b>📥 Watchlist importieren</b></summary>
    <div class="formular" style="margin-top:8px">
      <p class="klein" style="margin:0">Datei (CSV, Text, HTML-Tabelle) oder Liste einfügen: je Zeile ein Wert – Name, ISIN, WKN oder Ticker. Doppelte Werte werden übersprungen.</p>
      <label class="knopf" style="display:block;text-align:center;cursor:pointer">📄 Datei wählen<input type="file" id="watch-import-datei" accept=".csv,.txt,.html,.htm,text/*,text/html" hidden></label>
      <label>Oder Liste einfügen<textarea id="watch-import-text" rows="4" placeholder="z. B.\nSiemens DE0007236101\nNVDA\nBitcoin"></textarea></label>
      <button class="knopf" type="button" data-watch-import-text="1">Liste übernehmen</button>
      ${depots.length ? `<label>Alle Werte eines Depots übernehmen<select id="watch-aus-depot">${depots.map(([k, d]) => `<option value="${esc(k)}">${esc(d.name)}${d.rolle === "beobachtet" ? " 👁" : ""}</option>`).join("")}</select></label>
      <button class="knopf" type="button" data-watch-aus-depot="1">Alle Werte dieses Depots zur Watchlist</button>` : ""}
    </div></details>`;
}

/** Zeilen (Text/CSV/HTML) -> Watchlist-Eintraege. Rueckgabe: Anzahl neu. */
function watchImportieren(text) {
  const db = /<table[\s>]/i.test(String(text).slice(0, 200000)) ? depotDbZuBestandCsv(text) : "";
  if (db) {        // Depot-DB-Export: Name, ISIN und Ticker direkt aus dem Bestand
    const l = S.watchlist ??= [], da = new Set(l.flatMap((w) => [w.kennung, w.ticker, (w.name || "").toLowerCase()]).filter(Boolean)); let neu = 0;
    for (const z of db.split("\n").slice(1)) {
      const [, name, , , , ticker, art, notiz] = z.split(";"), isin = (notiz.match(/ISIN ([A-Z]{2}[A-Z0-9]{10})/) || [])[1] || "";
      if (!name || da.has(isin) || da.has(name.toLowerCase())) continue;
      l.push({ id: neueId("w"), aufgenommen: heute(), name, kennung: isin || ticker, ticker, art: WATCH_ARTEN.includes(art) ? art : art === "ETC" ? "Rohstoff" : "Sonstiges", notiz: "aus Depot-Zusammenfassung" });
      da.add(isin); da.add(name.toLowerCase()); neu++;
    }
    return neu;
  }
  if (/<table[\s>]/i.test(String(text).slice(0, 200000))) text = htmlZuCsv(text);
  const zeilen = String(text || "").split(/\r?\n/).map((z) => z.trim()).filter(Boolean).slice(0, 2000);
  const l = S.watchlist ??= [];
  const da = new Set(l.flatMap((w) => [w.kennung, w.ticker, (w.name || "").toLowerCase()]).filter(Boolean));
  let neu = 0;
  // 0.101 (Import-Test 09.12.): Tabelle mit Kopfzeile „Symbol/Ticker;Name;Gruppe;Typ“ (z. B. Export aus Chart-Tools) –
  // Spalten nach Namen lesen. Vorher kam nur die erste Zeile an (leere Kennung galt danach als „schon da“).
  const kopf = zeilen.length > 1 ? zeilen[0].split(/[;\t,]/).map((x) => x.replace(/^"|"$/g, "").trim().toLowerCase()) : [];
  const sp = (...n) => kopf.findIndex((k) => n.includes(k));
  const sSym = sp("symbol", "ticker", "kürzel", "kuerzel"), sName = sp("name", "bezeichnung", "wertpapier"), sGr = sp("gruppe", "kategorie", "liste"), sTyp = sp("typ", "art", "type");
  if (sSym >= 0 && sName >= 0) {
    for (const z of zeilen.slice(1)) {
      const c = z.split(/[;\t]/).length > 1 ? z.split(/[;\t]/) : z.split(",");
      const zelle = (i) => i >= 0 ? String(c[i] || "").replace(/^"|"$/g, "").trim() : "";
      let sym = zelle(sSym).toUpperCase(); const name = zelle(sName) || sym, gr = zelle(sGr).toLowerCase(), typ = zelle(sTyp).toLowerCase();
      if (!/^[A-Z0-9.^=-]{1,20}$/.test(sym)) sym = "";
      // 0.134: Krypto-ETPs („CSDA.PA“, Gruppe „Krypto-ETP“) sind Börsenpapiere mit Punkt im Kürzel – vorher wurde daraus „CSDA.PA-EUR“ ohne Kurs
      const etp = /\./.test(sym) || /(^|[^a-z])et[pcn]s?([^a-z]|$)/.test(typ), krypto = !etp && /krypto|crypto/.test(typ + " " + gr);
      if (krypto && sym) sym = sym.replace(/-?(USDT|USDC|USD|EUR)$/, "") + "-EUR";      // Boersen-Paar -> Yahoo in Euro (fehlt es, sucht die App beim Aktualisieren den richtigen Ticker)
      const art = krypto ? "Krypto" : /etf|(^|[^a-z])etps?([^a-z]|$)/.test(gr + " " + typ) ? "ETF" : /rohstoff|commodit/.test(gr + " " + typ) ? "Rohstoff" : /index|indiz/.test(gr + " " + typ) ? "Index"
        : /forex|devisen|währung|waehrung|fx/.test(gr + " " + typ) ? "Sonstiges" : "Aktie";
      if (!name || (sym && da.has(sym)) || da.has(name.toLowerCase())) continue;
      l.push({ id: neueId("w"), aufgenommen: heute(), name: name.slice(0, 80), kennung: sym, ...(sym ? { ticker: sym } : {}), art, notiz: "importiert" + (zelle(sGr) ? " · " + zelle(sGr).slice(0, 40) : "") });
      if (sym) da.add(sym); da.add(name.toLowerCase()); neu++;
    }
    return neu;
  }
  for (const z of zeilen) {
    const zellen = z.split(/[;\t,]|\s{2,}/).map((x) => x.replace(/^"|"$/g, "").trim()).filter(Boolean);
    if (!zellen.length) continue;
    if (/^(name|wertpapier|bezeichnung|titel|symbol|isin|wkn)$/i.test(zellen[0])) continue;      // Kopfzeile
    const woerter = zellen.flatMap((x) => x.split(/\s+/));
    const isin = woerter.find((w) => /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(w.toUpperCase()));
    const wkn = !isin && woerter.find((w) => /^[A-Z0-9]{6}$/.test(w.toUpperCase()) && /\d/.test(w));
    let name = zellen.find((x) => /[a-zäöü]{2}/i.test(x) && x !== isin && x !== wkn) || "";
    if (isin || wkn) name = name.replace(isin || wkn, "").trim();
    const kennung = (isin || wkn || (zellen.length === 1 && /^[A-Z0-9.^=-]{1,12}$/i.test(zellen[0]) ? zellen[0] : "")).toUpperCase();
    if (!name) name = kennung;
    if (!name || (kennung && da.has(kennung)) || da.has(name.toLowerCase())) continue;
    const krypto = /^(BTC|ETH|SOL|XRP|ADA|DOGE|DOT|LTC|LINK|AVAX|bitcoin|ethereum|solana)$/i.test(name) || /^(BTC|ETH|SOL|XRP)-/i.test(kennung);
    l.push({ id: neueId("w"), aufgenommen: heute(), name: name.slice(0, 80), kennung, art: krypto ? "Krypto" : "Aktie", notiz: "importiert" });
    if (kennung) da.add(kennung); da.add(name.toLowerCase()); neu++;
  }
  return neu;
}

function watchAusDepot(did) {
  const d = S.depots[did]; if (!d) return 0;
  const l = S.watchlist ??= [];
  const da = new Set(l.flatMap((w) => [w.kennung, w.ticker, (w.name || "").toLowerCase()]).filter(Boolean));
  let neu = 0;
  for (const [iid, i] of Object.entries(d.instrumente || {})) {
    const kennung = String(i.isin || iid || "").toUpperCase(), name = i.name || iid;
    if (da.has(kennung) || (i.ticker && da.has(i.ticker)) || da.has(String(name).toLowerCase())) continue;
    l.push({ id: neueId("w"), aufgenommen: heute(), name, kennung, ticker: i.ticker || "", art: WATCH_ARTEN.includes(i.art) ? i.art : i.art === "ETC" || i.art === "Fonds" ? "ETF" : "Sonstiges",
      notiz: `aus Depot ${d.name}`, ...(i.kurs > 0 ? { kurs: i.kurs, kursStart: i.kurs } : {}) });
    da.add(kennung); da.add(String(name).toLowerCase()); neu++;
  }
  return neu;
}

document.addEventListener("toggle", (ev) => { if (ev.target.matches?.("[data-watch-import-auf]")) ui.watchImportOffen = ev.target.open; }, true);
document.addEventListener("click", (ev) => {
  const t = (s) => ev.target.closest(s);
  if (t("[data-watch-import-text]")) {
    const n = watchImportieren(document.getElementById("watch-import-text")?.value || "");
    sichern(); meldung(n ? `${n} Werte zur Watchlist hinzugefügt – Kurse kommen mit „Kurse & Daten aktualisieren“.` : "Keine neuen Werte gefunden."); return zeichnen();
  }
  if (t("[data-watch-aus-depot]")) {
    const did = document.getElementById("watch-aus-depot")?.value, n = watchAusDepot(did);
    sichern(); meldung(n ? `${n} Werte aus „${S.depots[did]?.name}“ zur Watchlist hinzugefügt.` : "Alle Werte dieses Depots stehen schon in der Watchlist."); return zeichnen();
  }
});
document.addEventListener("change", async (ev) => {
  if (ev.target.id !== "watch-import-datei") return;
  const d = ev.target.files?.[0]; if (!d) return;
  if (d.size > 20e6) return meldung("Datei zu groß.");
  const n = watchImportieren(await d.text());
  sichern(); meldung(n ? `${n} Werte zur Watchlist hinzugefügt – Kurse kommen mit „Kurse & Daten aktualisieren“.` : "Keine neuen Werte gefunden."); zeichnen();
});

// 0.69 (Vorgabe 21.11.): aus Position/Watchlist direkt zu Hebelprodukten auf diesen Wert (Rechner + Finder vorbelegt)
function derivateZu(bezug) {
  let name = "", kurs = null, basis = "";
  if (bezug.startsWith("w:")) { const w = (S.watchlist || []).find((x) => "w:" + x.id === bezug); if (!w) return; name = w.name; kurs = w.kurs; basis = (w.verlauf?.punkte || []).length > 5 ? bezug : ""; }
  else { const i = D.instrumente[bezug]; if (!i) return; name = i.name || bezug; kurs = i.kurs; basis = (i.verlauf?.punkte || []).length > 5 ? "d:" + S.aktiv + ":" + bezug : ""; }
  const t = (v) => v > 0 ? hebelFeldText(v) : "";
  ui.rechner = { richtung: "long", broker: "zertifikat", titel: name, suche: name, einstieg: t(kurs), kursJetzt: kurs > 0 ? kurs : "", basis };
  ui.finderListe = null; ui.finderBasen = null; ui.notizReiter = "derivate"; ui.rechnerOffen = true;
  zeige("notizen"); scrollTo(0, 0);
  if (APP && !sicherheitStatus().netzAus) hebelBasisSuchen();      // Basiswert bei Onvista fuer den Finder (ein Tipp, kein Dauerabruf)
}
document.addEventListener("click", (ev) => { const x = ev.target.closest("[data-derivate-zu]"); if (x) derivateZu(x.dataset.derivateZu); });

// 0.69: Depot-Zusammenfassung (HTML-Tabelle mit Bestand) -> bestand.csv-Format.
// Positionen-Tabelle (Name, ISIN, Art, Wert, Einstand) + Tiefenanalyse (Ticker, Konto, Kurs in Handelswaehrung).
// Stueck = Wert x Devisenkurs / Kurs; Devisenkurse aus dem Dividendenkalender der Datei ("1.29 USD x 50" = 57,49 EUR), USD aus body data-usd.
function depotDbZuBestandCsv(html) {
  if (!/Kurs \(Handelswährung\)/.test(String(html).slice(0, 20e6))) return "";
  let doc; try { doc = new DOMParser().parseFromString(String(html), "text/html"); } catch { return ""; }
  const tab = [...doc.querySelectorAll("table")].find((t) => { const k = [...(t.querySelector("tr")?.children || [])].map((c) => c.textContent.trim()); return k[0] === "Position" && k.includes("Einstand") && k.includes("Wert"); });
  if (!tab) return "";
  const eZahl = (el) => el ? parseFloat(el.dataset.e ?? el.textContent.replace(/\s/g, "").replace(/\./g, "").replace(",", ".")) : NaN;
  const zeilen = [...tab.querySelectorAll("tr")].slice(1).map((tr) => {
    const td = tr.querySelectorAll("td"); if (td.length < 4) return null;
    return { name: (td[0].querySelector("b")?.textContent || td[0].textContent).trim(), notiz: (td[0].querySelector(".notiz")?.textContent || "").trim(),
      art: td[1].textContent.trim(), wert: eZahl(td[2].querySelector(".betrag") || td[2]), einstand: eZahl(td[3].querySelector(".betrag") || td[3]) };
  }).filter((z) => z && z.name && z.wert > 0);
  const fx = { EUR: [1] }, usd = parseFloat(doc.body?.dataset?.usd); if (usd > 0) fx.USD = [usd];
  for (const tr of doc.querySelectorAll("table tr")) {
    const td = tr.querySelectorAll("td"); if (td.length < 3) continue;
    const m = td[1].textContent.replace(/\u00a0/g, " ").match(/^([\d.]+) ([A-Z]{3}) × ([\d.]+)$/), eur = eZahl(td[2].querySelector(".betrag"));
    if (m && eur > 0) (fx[m[2]] ||= []).push(+m[1] * +m[3] / eur);
  }
  const kurs = (k) => { const l = fx[k]; if (!l?.length) return null; const s2 = [...l].sort((a, b) => a - b); return s2[s2.length >> 1]; };
  const tiefe = [...doc.querySelectorAll("article.deep")].map((a) => {
    const teile = (a.querySelector(".kind")?.textContent || "").split(" · ").map((x) => x.trim());
    const kv = [...a.querySelectorAll(".kv")].find((x) => /Kurs \(Handelswährung\)/.test(x.textContent));
    const m = (kv?.querySelector("b")?.textContent || "").replace(/\u00a0/g, " ").match(/([\d.,]+)\s*([A-Z]{3})/);
    return { name: teile.length >= 3 ? teile[0] : "", ticker: teile.length >= 3 ? teile[1] : teile[0] || "", konto: teile.at(-1) || "", kurs: m ? parseFloat(m[1].replace(/\./g, "").replace(",", ".")) : null, w: m ? m[2] : "" };
  });
  const csvFeld = (v) => String(v ?? "").replace(/[;\r\n]+/g, " ").trim();
  const aus = ["Konto;Instrument;Stueck;Wert_EUR;Einstand_EUR;Ticker;Art;Notiz;Haltefrist_Ende"];
  zeilen.forEach((z, i) => {
    const t = tiefe.length === zeilen.length ? tiefe[i] : tiefe.find((x) => x.name === z.name) || {};
    const f = kurs(t.w);
    let st = t.kurs > 0 && f ? z.wert * f / t.kurs : null;
    if (st != null) { const r = Math.round(st); st = r > 0 && Math.abs(st - r) <= Math.max(0.02, st * 0.005) ? r : Math.round(st * 10000) / 10000; }
    const art = /krypto/i.test(z.art) ? "Krypto" : /rohstoff/i.test(z.art) ? "ETC" : z.art || "Aktie";
    aus.push([t.konto || "Depot", z.name, st ?? "", z.wert.toFixed(2), z.einstand.toFixed(2), t.ticker || "", art, z.notiz + (t.kurs ? ` · Kurs ${t.kurs} ${t.w}` : ""), ""].map(csvFeld).join(";"));
  });
  return zeilen.length ? aus.join("\n") : "";
}


// ---------------------------------------------------------------- Krypto-Markt im Detail
// Nur auf Knopfdruck, nur oeffentliche Marktdaten ohne Konto: Kraken Futures (Ticker mit Open Interest und Funding,
// Long/Short der Konten), Binance Futures (Long/Short der Konten, Open Interest), Kraken 4h-Kerzen (Spot gegen Euro).
// Fibonacci + Marken sind Rechenwerte aus dem Chart, KEIN Signal. Danach offline gespeichert (S.kryptoMarkt).
const kryptoKuerzel = (i) => {
  if (!i || i.art !== "Krypto") return "";
  const t = String(i.ticker || "").toUpperCase().match(/^([A-Z0-9]{2,10})-(EUR|USD)$/);
  if (t) return t[1] === "XBT" ? "BTC" : t[1];
  const c = String(i.isin || "").toUpperCase();
  return /^[A-Z0-9]{2,10}$/.test(c) && /[A-Z]/.test(c) ? (c === "XBT" ? "BTC" : c) : "";
};

/** Fibonacci aus 4h-Kerzen [[zeit, open, high, low, close], ...] (nur abgeschlossene): Hoch und Tief der letzten
 *  120 Kerzen (20 Tage). Erst Tief, dann Hoch = aufwaerts -> Ruecksetzer vom Hoch nach unten gemessen; sonst umgekehrt.
 *  Dazu Pivot (klassisch, letzte 24 Std.) und naechste Unterstuetzung/Widerstand (lokale Tiefs/Hochs, je 2 Kerzen links/rechts). */
function fibo4h(k) {
  if (!Array.isArray(k) || k.length < 10) return null;
  const f = k.slice(-120).filter((c) => Array.isArray(c) && c.length >= 5 && c.slice(1, 5).every((x) => isFinite(x) && x > 0));
  if (f.length < 10) return null;
  let hi = 0, lo = 0;
  f.forEach((c, i) => { if (c[2] > f[hi][2]) hi = i; if (c[3] < f[lo][3]) lo = i; });
  const H = f[hi][2], L = f[lo][3], spanne = H - L;
  if (!(spanne > 0)) return null;
  const aufwaerts = lo < hi;
  const stufen = [0, 23.6, 38.2, 50, 61.8, 78.6, 100].map((p) => [p, aufwaerts ? H - spanne * p / 100 : L + spanne * p / 100]);
  const jetzt = f.at(-1)[4];
  const t = f.slice(-6), ph = Math.max(...t.map((c) => c[2])), pl = Math.min(...t.map((c) => c[3])), P = (ph + pl + t.at(-1)[4]) / 3;
  const tiefs = [], hochs = [];
  for (let i = 2; i < f.length - 2; i++) {
    if (f[i][3] <= Math.min(f[i - 1][3], f[i - 2][3], f[i + 1][3], f[i + 2][3])) tiefs.push(f[i][3]);
    if (f[i][2] >= Math.max(f[i - 1][2], f[i - 2][2], f[i + 1][2], f[i + 2][2])) hochs.push(f[i][2]);
  }
  const unter = tiefs.filter((x) => x < jetzt), ueber = hochs.filter((x) => x > jetzt);
  return { hoch: H, tief: L, hochZeit: f[hi][0], tiefZeit: f[lo][0], aufwaerts, stufen, jetzt,
           pivot: { P, R1: 2 * P - pl, S1: 2 * P - ph, R2: P + (ph - pl), S2: P - (ph - pl) },
           unterstuetzung: unter.length ? Math.max(...unter) : null, widerstand: ueber.length ? Math.min(...ueber) : null,
           schluss: f.map((c) => c[4]), von: f[0][0], bis: f.at(-1)[0] };
}

async function kryptoMarktLaden(iid) {
  const sym = kryptoKuerzel(D.instrumente[iid]);
  if (!sym) return meldung("Für diesen Wert gibt es keine Krypto-Marktdaten.");
  if (!APP || !APP.krypto) return meldung("Krypto-Marktdaten gibt es nur in der App (ab Version 0.78).");
  if (netzGesperrt()) return;
  const holen = (art) => new Promise((ok) => {
    const id = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
    kursWarten[id] = ok; APP.krypto(art, sym, id); setTimeout(() => window.kursAntwort(id, ""), 20000);
  });
  meldung("Lade Krypto-Marktdaten …");
  const [kt, kls, bls, boi, k4] = await Promise.all(["kticker", "kls", "bls", "boi", "k4h"].map(holen));
  const n = { stand: new Date().toISOString(), sym };
  const tk = kt?.ticker;
  if (tk && +tk.markPrice > 0) n.kraken = { oi: +tk.openInterest, mark: +tk.markPrice, funding: tk.relativeFundingRate != null ? +tk.relativeFundingRate * 100 : null };
  const d = kls?.result?.data;
  if (Array.isArray(d?.longPercent) && d.longPercent.length) Object.assign(n.kraken ||= {}, { long: +d.longPercent.at(-1), short: +d.shortPercent.at(-1) });
  const b = Array.isArray(bls) ? bls.at(-1) : null;
  if (b && b.longAccount != null) n.binance = { long: +b.longAccount * 100, short: +b.shortAccount * 100 };
  if (boi && boi.openInterest != null) (n.binance ||= {}).oi = +boi.openInterest;
  const r = k4?.result;
  if (r && typeof r === "object") {
    const key = Object.keys(r).find((x) => x !== "last" && Array.isArray(r[x]));
    if (key) n.fibo = fibo4h(r[key].slice(0, -1).map((c) => [+c[0], +c[1], +c[2], +c[3], +c[4]]));   // letzte Kerze laeuft noch
  }
  if (!n.kraken && !n.binance && !n.fibo) return meldung("Keine Verbindung – Krypto-Marktdaten nicht geladen.");
  (S.kryptoMarkt ||= {})[sym] = n; sichern(); zeichnen();
  meldung("Krypto-Marktdaten geladen.");
}

function fiboChart(fb) {
  const s = fb?.schluss || [];
  if (s.length < 2) return "";
  const alle = [...s, fb.hoch, fb.tief], lo = Math.min(...alle), hi = Math.max(...alle), pad = (hi - lo) * 0.06 || 1;
  const B = 340, H = 170, L = 222, y = (v) => (H - 8 - (v - (lo - pad)) / (hi - lo + 2 * pad) * (H - 16)), x = (i) => i / (s.length - 1) * L;
  const farbe = (p) => p === 61.8 ? "var(--plus)" : p === 50 ? "var(--akzent)" : p === 38.2 ? "var(--warn)" : "var(--leise)";
  const zu = verstecktAuch("kurse");
  const lab = fb.stufen.map(([p, v]) => ({ p, v, yy: y(v) })).sort((a, b) => a.yy - b.yy);
  for (let k = 1; k < lab.length; k++) if (lab[k].yy - lab[k - 1].yy < 11) lab[k].yy = lab[k - 1].yy + 11;
  return `<svg viewBox="0 0 ${B} ${Math.max(H, (lab.at(-1)?.yy || 0) + 6).toFixed(0)}" width="100%" class="fibochart" role="img" aria-label="Fibonacci 4h">
    ${fb.stufen.map(([p, v]) => `<line x1="0" x2="${L}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="${farbe(p)}" stroke-width="${p === 61.8 || p === 50 ? 1.5 : 1}" ${p === 0 || p === 100 ? "" : 'stroke-dasharray="4 3"'}/>`).join("")}
    <polyline points="${s.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--text)" stroke-width="1.4"/>
    <circle cx="${L}" cy="${y(fb.jetzt).toFixed(1)}" r="3" fill="var(--akzent)"/>
    ${lab.map(({ p, v, yy }) => `<text x="${L + 5}" y="${(yy + 3).toFixed(1)}" font-size="9" fill="${farbe(p)}">${fmt({ maximumFractionDigits: 1 }).format(p)} % · ${zu ? "•••" : fZahl.format(rund(v, v >= 100 ? 2 : 4))}</text>`).join("")}
  </svg>`;
}

/** Karte im Detail eines Krypto-Werts. */
function kryptoMarktKarte(iid, i) {
  const sym = kryptoKuerzel(i);
  if (!sym) return "";
  const m = S.kryptoMarkt?.[sym];
  const knopf = `<button class="knopf klein" data-los="krypto-markt" data-id="${esc(iid)}">${m ? "🔄 Aktualisieren" : "📊 Long/Short, Open Interest, Fibonacci laden"}</button>`;
  if (!m) return `<h2>Krypto-Markt</h2><section class="karte"><p class="klein" style="margin-top:0">Long/Short und Open Interest (Kraken Futures, Binance Futures) und Fibonacci aus dem 4h-Chart (Kraken) – öffentliche Marktdaten ohne Konto. Lädt nur auf Knopfdruck.</p>${knopf}</section>`;
  const zu = verstecktAuch("kurse"), kz = (v) => v == null || !isFinite(v) ? "–" : zu ? "•••" : fZahl.format(rund(v, v >= 100 ? 2 : 4));
  const ls = (x) => x && x.long != null ? `${ant(x.long)} / ${ant(x.short)}` : "–";
  const oi = (x) => x && x.oi != null && isFinite(x.oi) ? fmt({ maximumFractionDigits: 0 }).format(x.oi) : "–";
  const fb = m.fibo, tagT = (t) => t ? new Date(t * 1000).toLocaleDateString(LOC_DATUM()) : "–";
  return `<h2>Krypto-Markt</h2>
    <section class="karte">
      <div class="kennzahlen">
        <div><small>Long / Short · Kraken</small><b>${ls(m.kraken)}</b></div>
        <div><small>Long / Short · Binance</small><b>${ls(m.binance)}</b></div>
        <div><small>Open Interest · Kraken (Coins)</small><b>${oi(m.kraken)}</b></div>
        <div><small>Open Interest · Binance (Coins)</small><b>${oi(m.binance)}</b></div>
        <div><small>Funding · Kraken (je Stunde)</small><b>${m.kraken?.funding != null ? (m.kraken.funding > 0 ? "+" : "") + fmt({ maximumFractionDigits: 4 }).format(m.kraken.funding) + " %" : "–"}</b></div>
      </div>
      <p class="klein">Long / Short = Anteil der Konten mit Long- bzw. Short-Position (nicht das Geld). Open Interest = offene Kontrakte in Coins.</p>
      ${fb ? `<h3 style="margin:10px 0 4px">Fibonacci · 4h-Chart (Kraken, in Euro)</h3>
      <div class="kennzahlen">
        <div><small>Hoch (20 Tage)</small><b>${kz(fb.hoch)}</b><small>${tagT(fb.hochZeit)}</small></div>
        <div><small>Tief (20 Tage)</small><b>${kz(fb.tief)}</b><small>${tagT(fb.tiefZeit)}</small></div>
        <div><small>Richtung</small><b>${fb.aufwaerts ? "aufwärts" : "abwärts"}</b><small>${fb.aufwaerts ? "erst Tief, dann Hoch" : "erst Hoch, dann Tief"}</small></div>
        <div><small>Kurs jetzt</small><b>${kz(fb.jetzt)}</b></div>
      </div>
      ${fiboChart(fb)}
      <p class="klein">${fb.aufwaerts ? "Rücksetzer-Linien vom Hoch nach unten gemessen (0 % = Hoch, 100 % = Tief)." : "Erholungs-Linien vom Tief nach oben gemessen (0 % = Tief, 100 % = Hoch)."}</p>
      <h3 style="margin:10px 0 4px">Marken-Vorschlag – du entscheidest</h3>
      <div class="kennzahlen">
        <div><small>Widerstand</small><b>${kz(fb.widerstand)}</b><small>letztes Hoch darüber</small></div>
        <div><small>Unterstützung</small><b>${kz(fb.unterstuetzung)}</b><small>letztes Tief darunter</small></div>
        <div><small>Pivot</small><b>${kz(fb.pivot.P)}</b><small>letzte 24 Std.</small></div>
        <div><small>R1 / S1</small><b>${kz(fb.pivot.R1)} / ${kz(fb.pivot.S1)}</b></div>
      </div>` : `<p class="klein">Fibonacci: keine 4h-Kerzen für ${esc(sym)} gegen Euro bei Kraken.</p>`}
      <div class="klein warn-t">⚠ Nur Orientierung, ohne Gewähr, keine Anlageberatung. Long/Short zeigt, wie viele Konten long oder short sind – nicht, wer recht hat. Fibonacci und Marken sind Rechenwerte aus dem Chart, kein Signal.</div>
      <details class="klein"><summary>Woher kommen die Werte?</summary>
        <p>Kraken Futures und Binance Futures: öffentliche Marktdaten (Perpetual gegen US-Dollar), ohne Konto und ohne Schlüssel. Fibonacci: 4h-Kerzen von Kraken (Spot gegen Euro), Hoch und Tief der letzten 20 Tage; die laufende Kerze zählt nicht mit.</p></details>
      <div class="klein">Stand ${new Date(m.stand).toLocaleString(LOC_DATUM(), { dateStyle: "short", timeStyle: "short" })} · offline gespeichert</div>
      ${knopf}
    </section>`;
}

// ------------------------------------------------------------ 0.90: Sparplaene (Vorschlag, immer bestaetigen)
// D.sparplaene = [{ id, instrument, konto, betrag, gebuehr, tag (1-28), ab: "JJJJ-MM-TT", erledigt: ["JJJJ-MM", ...] }]
// Faellige Ausfuehrungen werden nur VORGESCHLAGEN - gebucht wird erst nach "Buchen" mit dem Kurs aus der Abrechnung.
// Kommt spaeter der Broker-Export, ersetzt er die vorgemerkte Buchung (+-4 Tage, Stueck +-5 %).
function sparplanFaellig(d) {
  const aus = [], h = heute();
  for (const p of d.sparplaene || []) {
    if (!p.ab || !(+p.betrag > 0)) continue;
    let [j, m] = p.ab.slice(0, 7).split("-").map(Number);
    const [hj, hm] = h.slice(0, 7).split("-").map(Number);
    if ((hj - j) * 12 + hm - m > 12) { j = hj - 1; m = hm; }        // hoechstens 12 Monate zurueck
    for (; j < hj || (j === hj && m <= hm); m === 12 ? (j++, m = 1) : m++) {
      const ym = `${j}-${String(m).padStart(2, "0")}`, letzter = new Date(Date.UTC(j, m, 0)).getUTCDate();
      const tag = `${ym}-${String(Math.min(+p.tag || 1, letzter)).padStart(2, "0")}`;
      if (tag < p.ab || tag > h || (p.erledigt || []).includes(ym)) continue;
      aus.push({ plan: p, datum: tag, ym, key: p.id + "|" + ym });
    }
  }
  return aus;
}

function sparplanKarte() {
  const plaene = D.sparplaene || [], faellig = sparplanFaellig(D);
  const namen = Object.entries(D.instrumente).sort((a, c) => (a[1].name || a[0]).localeCompare(c[1].name || c[0], "de"));
  const konten = [...new Set(D.buchungen.map((x) => x.konto).filter(Boolean))];
  const nm = (iid) => (D.instrumente[iid] || {}).name || iid;
  const sparSumme = plaene.reduce((s, p) => s + (+p.betrag || 0), 0);   // 0.103: Anteil je Plan
  return `<h2>🔁 Sparpläne <span class="klein">${esc(D.name)}</span></h2>
    <section class="karte liste">
      ${faellig.map((x) => { const i = D.instrumente[x.plan.instrument] || {}; return `
      <div class="zeile" style="grid-template-columns:minmax(0,1fr)">
        <span style="min-width:0"><span class="titel">⏳ ${esc(nm(x.plan.instrument))} · ${eur(+x.plan.betrag)}</span>
          <span class="unter">Sparplan fällig am <b>${datum(x.datum)}</b>${x.plan.konto ? ` · <span>${esc(x.plan.konto)}</span>` : ""} – bitte mit dem Kurs aus der Abrechnung bestätigen</span></span>
        <div class="formular" style="padding:6px 0 0"><div class="zwei">
          <label>Kurs je Stück in €<input data-spar-kurs="${esc(x.key)}" inputmode="decimal" value="${i.kurs != null ? String(rund(i.kurs, 4)).replace(".", ",") : ""}"></label>
          <div class="knoepfe" style="align-items:end"><button class="knopf haupt" data-spar-buchen="${esc(x.key)}">✓ Buchen</button><button class="knopf" data-spar-skip="${esc(x.key)}">Überspringen</button></div>
        </div></div>
      </div>`; }).join("")}
      ${plaene.map((p) => `
      <div class="zeile" style="grid-template-columns:minmax(0,1fr) auto">
        <span style="min-width:0"><span class="titel">${esc(nm(p.instrument))}</span>
          <span class="unter"><b>${eur(+p.betrag)}</b>${plaene.length > 1 ? ` (${antVon(+p.betrag, sparSumme)} aller Sparpläne)` : ""} · Tag <b>${+p.tag}</b> im Monat · ab <b>${datum(p.ab)}</b>${p.konto ? ` · <span>${esc(p.konto)}</span>` : ""}${+p.gebuehr ? ` · Gebühr <b>${eur(+p.gebuehr)}</b> (${antVon(+p.gebuehr, +p.betrag)})` : ""}</span></span>
        <button class="knopf klein" data-spar-weg="${esc(p.id)}" aria-label="Sparplan löschen">🗑️</button>
      </div>`).join("")}
      ${!plaene.length ? `<p class="klein" style="margin:8px">Noch kein Sparplan. Die App merkt jede Ausführung als Vorschlag vor – gebucht wird erst, wenn du bestätigst.</p>` : ""}
      ${namen.length ? `<details style="padding:0 12px 12px"><summary>+ Sparplan anlegen</summary>
        <form class="formular" id="sparplan-form" style="margin-top:8px">
          <label>Wertpapier<select name="instrument">${namen.map(([id, i]) => `<option value="${esc(id)}">${esc(i.name || id)}</option>`).join("")}</select></label>
          <div class="zwei"><label>Sparrate €<input name="betrag" inputmode="decimal" required placeholder="z. B. 25"></label>
            <label>Gebühr € je Ausführung<input name="gebuehr" inputmode="decimal" placeholder="0"></label></div>
          <div class="zwei"><label>Tag im Monat (1–28)<input name="tag" type="number" min="1" max="28" value="2" required></label>
            <label>Ab<input type="date" name="ab" value="${heute()}" required></label></div>
          <label>Konto / Depot<input name="konto" list="spar-konten" value="${esc(konten[0] || "")}"></label>
          <datalist id="spar-konten">${konten.map((k) => `<option value="${esc(k)}">`).join("")}</datalist>
          <button class="knopf haupt" type="submit">Sparplan speichern</button>
        </form></details>` : ""}
    </section>
    <p class="klein">Vorgemerkte Sparplan-Käufe ersetzt der nächste Import des Broker-Exports automatisch (gleicher Wert, ±4 Tage, ±5 % Stück) – so entsteht nichts doppelt.</p>`;
}

document.addEventListener("submit", (e) => {
  if (e.target.id !== "sparplan-form") return;
  e.preventDefault();
  const f = new FormData(e.target), betrag = zahl(f.get("betrag")), tag = Math.min(28, Math.max(1, Math.round(+f.get("tag") || 1)));
  if (!(betrag > 0)) return meldung("Bitte eine Sparrate über 0 € eintragen.");
  (D.sparplaene ??= []).push({ id: neueId("sp"), instrument: String(f.get("instrument")), konto: String(f.get("konto") || "").trim(),
    betrag, gebuehr: zahl(f.get("gebuehr")) || 0, tag, ab: String(f.get("ab") || heute()), erledigt: [] });
  sichern(); meldung("Sparplan gespeichert."); zeichnen();
});

document.addEventListener("click", (ev) => {
  const x = ev.target.closest("[data-spar-buchen],[data-spar-skip],[data-spar-weg],[data-spar-zeigen],[data-fehler-zeigen],[data-fehler-weg]");
  if (!x) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  if (x.dataset.sparZeigen != null) { ui.alle = false; oeffnen(x.dataset.sparZeigen); sichern(); zeige("buchungen"); return; }
  if (x.dataset.fehlerZeigen != null || x.dataset.fehlerWeg != null) {
    (S.einstellungen ??= {}).protokollGesehen = protokollLetzteZeit();
    sichern();
    return x.dataset.fehlerZeigen != null ? zeige("fehlerprotokoll") : zeichnen();
  }
  if (x.dataset.sparWeg) {
    if (!confirm("Sparplan löschen? Schon gebuchte Käufe bleiben.")) return;
    D.sparplaene = (D.sparplaene || []).filter((p) => p.id !== x.dataset.sparWeg); sichern(); return zeichnen();
  }
  const key = x.dataset.sparBuchen || x.dataset.sparSkip, f = sparplanFaellig(D).find((y) => y.key === key);
  if (!f) return zeichnen();
  if (x.dataset.sparBuchen) {
    const kurs = zahl(document.querySelector(`[data-spar-kurs="${CSS.escape(key)}"]`)?.value);
    if (!(kurs > 0)) return meldung("Bitte den Kurs aus der Abrechnung eintragen.");
    const nr = D.buchungen.reduce((m, b) => Math.max(m, b.nr || 0), 0) + 1;
    D.buchungen.push({ nr, quelle: "Sparplan", typ: "kauf", datum: f.datum, instrument: f.plan.instrument, konto: f.plan.konto || "",
      stueck: rund(+f.plan.betrag / kurs, 6), kurs, gebuehr: +f.plan.gebuehr || 0, steuer: 0, betrag: null, einstand: null,
      notiz: "Sparplan", ref: "spar:" + key, sparplan: true });
    meldung("Sparplan-Kauf gebucht.");
  } else meldung("Ausführung übersprungen.");
  (f.plan.erledigt ??= []).push(f.ym);
  sichern(); zeichnen();
}, true);

// ------------------------------------------------------------ 0.90: Hinweise beim Start (Sparplaene faellig, neue Fehler)
function protokollLetzteZeit() {
  return String(protokollText() || "").split("\n").filter((z) => z.includes(" | ")).map((z) => z.split(" | ")[0]).sort().pop() || "0";
}
function startHinweise() {
  let aus = "";
  const faellig = Object.entries(S.depots || {}).map(([id, d]) => [id, sparplanFaellig(d).length]).filter(([, n]) => n > 0);
  if (faellig.length) {
    const n = faellig.reduce((a, [, k]) => a + k, 0);
    aus += `<section class="karte"><p style="margin:0">🔁 ${n === 1 ? "1 Sparplan-Ausführung wartet" : n + " Sparplan-Ausführungen warten"} auf deine Bestätigung.</p>
      <button class="knopf" data-spar-zeigen="${esc(faellig[0][0])}" style="margin-top:8px">Ansehen</button></section>`;
  }
  // Fehler seit dem letzten Ansehen - ohne Netz-/Internet-aus-Meldungen (DK-01, DK-07); beim allerersten Mal nur merken, nicht melden
  const ein = (S.einstellungen ??= {});
  if (ein.protokollGesehen == null) { ein.protokollGesehen = protokollLetzteZeit(); return aus; }
  const neu = String(protokollText() || "").split("\n").filter((z) => z.includes(" | ") && z.split(" | ")[0] > ein.protokollGesehen).join("\n");
  const fehler = neu ? protokollAuswerten(neu).filter((e) => !["DK-01", "DK-07"].includes(e.code)) : [];
  if (fehler.length) {
    const n = fehler.reduce((a, e) => a + e.anzahl, 0);
    aus += `<section class="karte"><p style="margin:0">🐞 Seit dem letzten Mal ${n === 1 ? "gab es 1 technischen Fehler" : "gab es " + n + " technische Fehler"} in der App. Bericht ansehen und – wenn du willst – selbst teilen. Es wird nichts automatisch gesendet.</p>
      <div class="knoepfe" style="margin-top:8px"><button class="knopf" data-fehler-zeigen="1">Bericht ansehen</button><button class="knopf" data-fehler-weg="1">Ausblenden</button></div></section>`;
  }
  return aus;
}

// ------------------------------------------------------------ 0.90: Chartmarken-Vorschlag (Aktien/ETF, aus dem Jahres-Chart)
// Rechnet nur aus den gespeicherten Wochenkursen (1 Jahr): Wendepunkte (Tiefs/Hochs), die nahe beieinander liegen (±3 %),
// werden zu Zonen zusammengefasst; je mehr Beruehrungen, desto staerker. Dazu gleitende Durchschnitte. Keine Prognose.
function chartMarken(i) {
  const pkt = (i.verlauf?.punkte || []).filter((p) => p[1] > 0);
  if (pkt.length < 20) return null;
  const f = i.faktorEUR || 1, c = pkt.map((p) => p[1] * f), n = c.length, jetzt = i.kurs != null ? +i.kurs : c.at(-1);
  const punkte = [];
  for (let k = 2; k < n - 2; k++) {
    const um = c.slice(k - 2, k + 3);
    if (c[k] === Math.min(...um)) punkte.push({ wert: c[k], k, art: "tief" });
    if (c[k] === Math.max(...um)) punkte.push({ wert: c[k], k, art: "hoch" });
  }
  const zonen = [];
  for (const p of punkte.sort((a, b) => a.wert - b.wert)) {
    const z = zonen.at(-1);
    if (z && p.wert <= z.mittel * 1.03) { z.werte.push(p.wert); z.mittel = z.werte.reduce((a, b) => a + b, 0) / z.werte.length; z.letzte = Math.max(z.letzte, p.k); }
    else zonen.push({ werte: [p.wert], mittel: p.wert, letzte: p.k });
  }
  const unter = zonen.filter((z) => z.mittel < jetzt * 0.995).sort((a, b) => b.mittel - a.mittel).slice(0, 2);
  const ueber = zonen.filter((z) => z.mittel > jetzt * 1.005).sort((a, b) => a.mittel - b.mittel).slice(0, 2);
  const gd = (w) => n >= w ? c.slice(-w).reduce((a, b) => a + b, 0) / w : null;
  return { c, jetzt, n, unter, ueber, gd10: gd(10), gd40: gd(40), tief: Math.min(...c), hoch: Math.max(...c) };
}

function chartMarkenKarte(i) {
  if (["Krypto", "Knock-out", "Mini-Future", "Optionsschein", "Perp"].includes(i.art)) return "";
  const m = chartMarken(i);
  if (!m) return "";
  const zu = verstecktAuch("kurse"), kz = (v) => v == null || !isFinite(v) ? "–" : zu ? "•••" : fZahl.format(rund(v, v >= 100 ? 2 : 4)) + " €";
  const stark = (z) => z.werte.length >= 3 ? "stark" : z.werte.length === 2 ? "mittel" : "schwach";
  const abst = (v) => pct((v / m.jetzt - 1) * 100);
  const linien = [...m.unter.map((z) => [z.mittel, "var(--plus)"]), ...m.ueber.map((z) => [z.mittel, "var(--minus)"]),
                  ...(m.gd10 ? [[m.gd10, "var(--akzent)"]] : []), ...(m.gd40 ? [[m.gd40, "var(--warn)"]] : [])];
  const alle = [...m.c, ...linien.map((l) => l[0])], lo = Math.min(...alle), hi = Math.max(...alle), pad = (hi - lo) * 0.06 || 1;
  const B = 320, H = 130, y = (v) => (H - 6 - (v - (lo - pad)) / (hi - lo + 2 * pad) * (H - 12)).toFixed(1);
  const svg = `<svg viewBox="0 0 ${B} ${H}" width="100%" class="fibochart" role="img" aria-label="Chartmarken">
    ${linien.map(([v, farbe], k) => `<line x1="0" x2="${B}" y1="${y(v)}" y2="${y(v)}" stroke="${farbe}" stroke-width="1.3" ${k >= m.unter.length + m.ueber.length ? 'stroke-dasharray="2 3"' : 'stroke-dasharray="5 3"'}/>`).join("")}
    <polyline points="${m.c.map((v, k) => `${(k / (m.n - 1) * B).toFixed(1)},${y(v)}`).join(" ")}" fill="none" stroke="var(--text)" stroke-width="1.4"/>
    <circle cx="${B}" cy="${y(m.jetzt)}" r="3" fill="var(--akzent)"/></svg>`;
  const zeile = (z, wort) => `<div><small>${wort} · ${stark(z)} (${z.werte.length}×)</small><b>${kz(z.mittel)}</b><small>${abst(z.mittel)}</small></div>`;
  return `<h2>📐 Chartmarken-Vorschlag</h2>
    <section class="karte">
      ${svg}
      <div class="kennzahlen">
        ${m.unter.map((z) => zeile(z, "Unterstützung")).join("") || `<div><small>Unterstützung</small><b>${kz(m.tief)}</b><small>Jahrestief</small></div>`}
        ${m.ueber.map((z) => zeile(z, "Widerstand")).join("") || `<div><small>Widerstand</small><b>${kz(m.hoch)}</b><small>Jahreshoch</small></div>`}
        ${m.gd10 ? `<div><small>GD 10 Wochen (≈ 50 Tage)</small><b>${kz(m.gd10)}</b><small>${abst(m.gd10)}</small></div>` : ""}
        ${m.gd40 ? `<div><small>GD 40 Wochen (≈ 200 Tage)</small><b>${kz(m.gd40)}</b><small>${abst(m.gd40)}</small></div>` : ""}
      </div>
      <p class="klein" style="margin-bottom:0">Aus den Wochenkursen des letzten Jahres gerechnet: Tiefs und Hochs, die nah beieinander liegen (±3 %), bilden eine Zone – je öfter berührt, desto stärker. Grün = Unterstützung, rot = Widerstand, gestrichelt = gleitende Durchschnitte. Nur Marken, keine Prognose, keine Anlageberatung – du entscheidest.</p>
    </section>`;
}

// ------------------------------------------------------------ 0.90 (01.12.): gekauftes Hebelprodukt im Bestand
// Kritik: Werte stimmten nicht ganz (letzter Börsenumsatz statt Geldkurs des Emittenten), Hebel fehlte, Break-even mit Gebühren
// fehlte – auch vor-/nachbörslich, um früh zu sehen, ob es geklappt hat.
// Quelle 1: Onvista-Derivatedaten (Geld/Brief des Emittenten, Knock-out, Basispreis, Bezugsverhältnis, Basiswert).
// Quelle 2 (Onvista führt manche Turbos als „Anleihe“ ohne diese Daten): Richtung + Basispreis aus dem Namen, Basiswert-Kurs von
// Yahoo, Bezugsverhältnis aus Preis und Abstand ermittelt (auf übliche Werte gerundet). Alles von Hand änderbar.
// Rechnerischer Wert = Abstand Basiswert–Basispreis × Bezugsverhältnis ÷ Wechselkurs (ohne Aufgeld/Finanzierungskosten).
const HEBEL_BESTAND = new Set(["Zertifikat", "Knock-out", "Mini-Future", "Optionsschein"]);
const istHebelBestand = (i) => !!i && HEBEL_BESTAND.has(i.art) && !!(i.derivat || richtungAusName(i.onvistaName) || richtungAusName(i.name) || i.richtung);   // 0.125: Onvista nennt oft keine Richtung („OPEN END-TURBO-OPTIONSSCHEIN AUF ANTHROPIC A“) – dann zählt der Name im Depot
const DERIVAT_WORT = /^(O\.?END|OPEN|END|O\.E\.|UNLIMITED|TURBO[A-Z]*|MINI|FUTURE|LONG|SHORT|CALL|PUT|AUF|ON|KO|KNOCK-?OUT|BULL|BEAR|FAKTOR|PRODUCTS|ZERTIFIKAT|WARRANT|OS|X?\d+X?)$/i;
function derivatZahl(s) {
  const t = String(s ?? "").trim(); if (!t) return null;
  const n = /,/.test(t) ? +t.replace(/\./g, "").replace(",", ".") : +t;
  return isFinite(n) && n > 0 ? n : null;
}
// 0.136 (Meldung 24.12.2026): „… AUF NASDAQ 100“ nennt den Index, nicht den Basispreis - sonst stand dort Knock-out 100 und Hebel 1,00×
const INDEX_ZAHL = /(?:nasdaq|ndx|s\s?&\s?p|sp|dax|stoxx(?:\s?europe)?|nikkei|ftse|cac|dow(?:\s?jones)?|industrial(?:\s?average)?|russell|ibex|hang\s?seng|aex|asx|us\s?tech|ustec|index)[\s-]*(?:20|25|30|33|35|40|50|100|200|225|250|500|600|1000|2000)$/i;
/** Aus dem Produktnamen: „VONTOBEL … TURBOP O.END NVIDIA 224,76“ -> short, Basispreis 224,76, Basiswert „NVIDIA“. */
function derivatAusName(name) {
  const punkte = /(?:Pt|Pkt|Pts|Punkte)\.?\s*$/i.test(String(name || ""));
  const n = String(name || "").replace(/\s+/g, " ").trim().replace(/\s*(\$|€|USD|EUR)$/i, "").replace(/(\d)\s*(?:Pt|Pkt|Pts|Punkte)\.?$/i, "$1");     // 0.94: TR „Long 105,5 $“, 0.136: Indizes „Long 24.047,7378 Pt.“
  const m = INDEX_ZAHL.test(n) ? null : n.match(/\s(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)$/);
  const vor = (m ? n.slice(0, m.index) : n).split(" "), basis = [];
  for (let k = vor.length - 1; k >= 0 && basis.length < 4; k--) { if (DERIVAT_WORT.test(vor[k])) break; basis.unshift(vor[k]); }
  return { richtung: richtungAusName(n), basispreis: m ? derivatZahl(punkte && /^\d{1,3}(\.\d{3})+$/.test(m[1]) ? m[1].replace(/\./g, "") : m[1]) : null, basisName: m && basis.length ? basis.join(" ") : "" };
}
function bvRunden(x) { for (const v of [0.001, 0.01, 0.1, 1, 10, 100]) if (Math.abs(x / v - 1) < 0.15) return v; return rund(x, 4); }
function derivatFx(w) {
  const e = EIN();
  if (!w || w === "EUR") return 1;
  if (w === "USD") return e.eurUsd?.kurs > 0 ? e.eurUsd.kurs : null;
  return e.eurFx?.[w]?.kurs > 0 ? e.eurFx[w].kurs : null;
}
// 0.123: Broker kürzen Firmennamen („SPACE EXPL.TECHS.“) – ausgeschrieben findet die Yahoo-Suche sie.
const NAMEN_KURZ = { EXPL: "Exploration", TECHS: "Technologies", TECH: "Technology", TECHNOL: "Technologies", INTL: "International", HLDGS: "Holdings", HLDG: "Holding", PHARMA: "Pharmaceuticals", PHARMACEUT: "Pharmaceuticals", SYS: "Systems", COMMS: "Communications", COMM: "Communications", MTRS: "Motors", GRP: "Group", SVCS: "Services", INDS: "Industries", RES: "Resources", ENTMT: "Entertainment", PLATFS: "Platforms", FINL: "Financial", SEMICOND: "Semiconductor", LABS: "Laboratories" };
const nameAusgeschrieben = (n) => String(n || "").replace(/\./g, " ").split(/\s+/).filter(Boolean).map((w) => NAMEN_KURZ[w.toUpperCase()] || w).join(" ").replace(/\s+(?:CL\s*)?[A-C]$/i, "").trim();
/** Suchbegriffe für den Basiswert, bester zuerst: von Hand, Name, ausgeschrieben, Onvista-Name, Eingabe im Feld Ticker. */
function basisSuchworte(d, i) {
  const n = [d.basisNameHand, d.basisName, nameAusgeschrieben(d.basisNameHand || d.basisName), i && basisAusText(i.onvistaName, true), i?.ticker];
  return [...new Set(n.map((x) => String(x || "").trim()).filter((x) => x.length > 1))];
}
async function basisTickerSuchen(d, i = null) {
  const such = async (q) => ((await kursHolen(q, "suche"))?.quotes || []).filter((x) => x.symbol && !/\.TWO$/.test(x.symbol) && !(x.quoteType === "FUTURE" && /stock future/i.test(x.shortname || x.longname || "")));
  let s = d.basisIsin ? await such(d.basisIsin) : [];
  for (const q of basisSuchworte(d, i)) { if (s.length) break; s = await such(q); }
  const w = d.waehrung || "";
  const heim = w === "EUR" ? s.find((x) => /\.(DE|F)$/.test(x.symbol)) : s.find((x) => !x.symbol.includes(".") || x.symbol.startsWith("^"));
  return (heim || s[0])?.symbol || "";
}
function basisHeute(ticker) {
  return new Promise((ok) => {
    if (!APP?.chartZeitraum || !ticker) return ok(null);
    const id = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
    kursWarten[id] = ok; APP.chartZeitraum(ticker, "1t", id); setTimeout(() => window.kursAntwort(id, ""), 20000);
  });
}
/** 0.126: Bei Mini-Futures steht im Namen die Knock-out-Schwelle, der Basispreis liegt dahinter (Long darunter, Short darüber). Kennt Onvista ihn nicht,
 *  rechnet die App ihn aus Geldkurs, Basiswert und Devise – nur wenn beide Kurse höchstens 20 Minuten auseinander liegen. Von Hand Eingetragenes bleibt. */
const istMini = (i) => i?.art === "Mini-Future" || /\bMINI\b/i.test((i?.onvistaName || "") + " " + (i?.name || ""));
function miniBasispreis(i, d) {
  if (!istMini(i) || d.quelle === "onvista" || zahl(d.basispreisHand)) return;
  const KO = zahl(d.koHand) || derivatAusName(i.name).basispreis || d.ko, U = d.basisKurs, C = d.geld, long = d.richtung !== "short", abst = long ? U - KO : KO - U;
  if (!(KO > 0) || !(U > 0) || !(C > 0) || !(d.fx > 0) || !(abst > 0)) return;
  if (!(Math.abs(Date.parse(d.zeit || "") / 1000 - d.basisZeit) < 1200)) return;
  const roh = C * d.fx / abst, bv = zahl(d.bvHand) || d.bv || [0.001, 0.01, 0.1, 1, 10, 100].find((v) => roh / v > 0.97 && roh / v < 2);
  if (!(bv > 0)) return;
  const K = long ? U - C * d.fx / bv : U + C * d.fx / bv;
  if (long ? !(K <= KO * 1.005 && K > KO * 0.8) : !(K >= KO * 0.995 && K < KO * 1.2)) return;
  d.ko = KO; d.bv = bv;
  if (!d.basispreisErmittelt || Math.abs(K / d.basispreis - 1) > 0.005) d.basispreis = rund(K, K < 1 ? 6 : 2);   // kleine Schwankung (Spanne) nicht jedes Mal nachziehen
  d.basispreisErmittelt = true;
}
/** Holt alles für ein gekauftes Hebelprodukt und legt es in i.derivat ab. Geldkurs (falls Onvista ihn kennt) wird der Kurs der Position. */
async function derivatAktualisieren(i) {
  if (!APP || !i) return null;
  const d = (i.derivat ||= {});
  if ((!i.onvistaName || !i.onvistaTyp) && istIsin(i.isin) && APP.onvistaSuche) {
    const x = ((await kursHolen(i.isin, "onvistaSuche"))?.list || []).find((y) => y.isin === i.isin);
    if (x?.name) i.onvistaName = x.name;
    if (x) i.onvistaTyp = x.entitySubType || "-";
  }
  // 0.95: TR liefert manche Turbos ohne „Turbo“ in der Beschreibung -> „Zertifikat“. Onvista weiß, dass es ein Knock-out ist.
  if (i.art === "Zertifikat" && i.onvistaTyp === "KNOCKOUT_CERTIFICATE") i.art = "Knock-out";
  if (APP.onvistaDerivat && istIsin(i.isin)) {
    const j = await kursHolen(i.isin, "onvistaDerivat"), u = j?.derivativesUnderlyingList?.list?.[0];
    if (u) {
      const bar = (t) => (u.derivativesBarrierList?.list || []).find((b) => b.typeBarrier === t)?.barrier ?? null, det = j.derivativesDetails || {};
      Object.assign(d, { quelle: "onvista", geld: j.bid?.last ?? j.quote?.bid ?? null, brief: j.ask?.last ?? j.quote?.ask ?? null,
        ko: bar("KNOCK_OUT"), basispreis: bar("STRIKE") ?? bar("KNOCK_OUT"), bv: +u.coverRatio || null,
        basisName: u.instrument?.name || u.shortName || d.basisName || i.basisName || "", basisIsin: u.instrument?.isin || "", waehrung: u.isoCurrency || "",
        richtung: det.nameExerciseRight === "PUT" ? "short" : det.nameExerciseRight === "CALL" ? "long" : d.richtung,
        emittent: j.derivativesIssuer?.name || "", quanto: !!det.quanto, zeit: j.bid?.datetimeLast || j.quote?.datetimeBid || "" });
      if (d.geld > 0) { i.kurs = d.geld; i.kursDatum = String(d.zeit || "").slice(0, 10) || heute(); i.kursQuelle = "Onvista · Geldkurs " + (d.emittent || "Emittent"); i.kursGeholt = Date.now(); if (d.zeit) i.kursZeit = d.zeit; else delete i.kursZeit; }
    }
  }
  // 0.126: Derivatedaten gesperrt („zu viele Anfragen“) -> Geldkurs über die normale Kursabfrage, sonst bliebe der Kaufpreis stehen (nur Gebühr = „-1 %“)
  if (istIsin(i.isin) && !(Date.now() - (i.kursGeholt || 0) < 6e4)) {
    const z = await zertifikatKurs(i).catch(() => null);
    if (z?.waehrung === "EUR" && z.kurs > 0) { zertKursSetzen(i, z); i.kursGeholt = Date.now(); }
  }
  if (d.quelle !== "onvista") {
    const n = derivatAusName(i.onvistaName || i.name);
    n.richtung ||= richtungAusName(i.name);   // 0.125: sonst wurde das Produkt (Anthropic, NVIDIA) verworfen und der Chart blieb leer
    d.waehrung ||= /(\$|USD)\s*$/i.test(i.name || "") ? "USD" : /(€|EUR)\s*$/i.test(i.name || "") ? "EUR" : "";
    // kein Hebelprodukt erkennbar (z. B. Index-Zertifikat ohne Long/Short) und nichts von Hand: nichts anlegen
    if (!n.richtung && !i.richtung && !d.richtung && !d.basispreisHand) { delete i.derivat; return null; }
    d.quelle = "name";
    // 0.125: Onvista hat Vorrang. Kam die Richtung nur aus dem eigenen Namen, korrigiert ein Onvista-Name mit Richtung sie später; von Hand Gewähltes bleibt.
    const ro = richtungAusName(i.onvistaName);
    if (ro && (!d.richtung || d.richtungAus === "name")) { d.richtung = ro; delete d.richtungAus; }
    else if (!d.richtung && n.richtung) { d.richtung = n.richtung; d.richtungAus = "name"; }
    if (d.basispreis > 0 && INDEX_ZAHL.test(String(i.onvistaName || "").trim()) && String(i.onvistaName).trim().endsWith(String(d.basispreis))) { d.basispreis = null; d.kaufHebel = null; }   // 0.136: vor dem Fix gespeicherte Indexzahl
    d.basispreis ??= n.basispreis ?? derivatAusName(i.name).basispreis;   // 0.95: Onvista-Name ohne Basispreis -> TR-Name
    // 0.95: Onvista kennt manche Turbos nur mit Namen („… AUF SPACE EXPLORATION TECHNOLOGIES A“, ohne Basispreis am Ende)
    d.basisName ||= i.basisName || n.basisName || basisAusText(i.onvistaName, true) || "";
  }
  d.richtung ||= i.richtung || richtungAusName(i.name) || "long";
  if (!d.basisTicker) d.basisTicker = await basisTickerSuchen(d, i);
  let j = await basisHeute(d.basisTicker);
  // 0.125: Kürzel ohne Kurs (z. B. „SPACEX“ statt SPCX) oder mit unmöglichem Kurs (Long unter dem Basispreis, obwohl das Produkt etwas wert ist):
  // neu suchen. Übernommen wird nur ein Kürzel, dessen Kurs passt – ohne Netz bleibt alles, wie es ist.
  const basisPasst = (x) => { const U = x?.chart?.result?.[0]?.meta?.regularMarketPrice, K = zahl(d.basispreisHand) || d.basispreis; return U > 0 && (!(K > 0) || !(i.kurs > 0.02) || (d.richtung === "short" ? U < K : U > K)); };
  if (d.basisTicker && !basisPasst(j)) {
    const neu = await basisTickerSuchen(d, i);
    if (neu && neu !== d.basisTicker) { const j2 = await basisHeute(neu); if (basisPasst(j2)) { d.basisTicker = neu; d.basisTermine = null; j = j2; } }
  }
  // 0.120: Termin der Quartalszahlen des Basiswerts (Warnung auf der Übersicht), höchstens einmal am Tag
  if (d.basisTicker && !/[\^=]/.test(d.basisTicker) && d.basisTermine?.stand !== heute() && APP.termine) {
    const c = (await kursHolen(d.basisTicker, "termine"))?.quoteSummary?.result?.[0]?.calendarEvents?.earnings;
    if (c) {
      const tage = (c.earningsDate || []).filter((x) => x?.raw).map((x) => [new Date(x.raw * 1000).toISOString().slice(0, 10), x.raw]);
      d.basisTermine = { earnings: tage.map((x) => x[0]), earningsZeit: Object.fromEntries(tage), earningsGeschaetzt: !!c.isEarningsDateEstimate, wann: d.basisTermine?.wann, stand: heute() };
    }
  }
  const r = j?.chart?.result?.[0], m = r?.meta;
  if (m?.regularMarketPrice > 0) {
    const zu = r.indicators?.quote?.[0]?.close || [], z = (r.timestamp || []).map((t, k) => [t, zu[k]]).filter((x) => x[1] > 0), letzt = z.at(-1), tp = m.currentTradingPeriod;
    let aus = null;
    if (letzt && tp?.regular && tp?.post && (letzt[0] >= tp.post.start || letzt[0] < tp.regular.start) && Math.abs(letzt[1] / m.regularMarketPrice - 1) > 1e-6)
      aus = { kurs: letzt[1], zeit: letzt[0], art: letzt[0] >= tp.post.start ? "nach" : "vor" };
    // 0.100 (Fehler 6): Yahoo kennt die Nachtsitzung nicht - nachts (21-4 Uhr NY) den letzten Nasdaq-Minutenkurs nehmen (nur US-Basiswert in USD)
    const ab = usAbschnitt(Date.now()), ns = typeof nasdaqSymbol === "function" ? nasdaqSymbol({ art: "Aktie" }, d.basisTicker) : null;
    if (ns && m.currency === "USD" && (ab.art === "nacht" || ab.art === "pause")) {
      const mn = (await nachtLaden(ns).catch(() => null)) || [], l = mn.filter((x) => istNacht(x[0])).at(-1);
      if (l && Date.now() / 1000 - l[0] < 2 * 3600) aus = { kurs: l[1], zeit: l[0], art: "nacht" };
    }
    Object.assign(d, { basisKurs: m.regularMarketPrice, basisZeit: m.regularMarketTime || null, basisWaehrung: m.currency || d.waehrung || "", ausser: aus, abschnitt: ab.art });
  }
  d.fx = derivatFx(d.basisWaehrung || d.waehrung);
  miniBasispreis(i, d);
  const x = derivatRechnung(i, null);
  d.hebel = x?.hebel ?? null; d.stand = new Date().toISOString();
  try { await derivatKaufHebel(i, d, x?.bv); } catch (e) { /* Kaufhebel ist Zusatz */ }
  return d;
}
/** 0.94 (Bugliste 05.12.): Hebel BEIM KAUF – steht fest und ändert sich nicht mit dem Kurs (der „heute“-Hebel schon).
 *  Preis C = Ø-Kaufkurs des aktuellen Trades, Basispreis K beim Kauf (TR-Name „Long 105,5 $“, sonst Onvista),
 *  Bezugsverhältnis BV (Onvista/Hand), Devisenkurs am ersten Kauftag (Yahoo-Tagesschluss EURxxx=X).
 *  Turbo: Basiswert beim Kauf U = K ± C·Devisen/BV, Hebel = U·BV/(Devisen·C) = K·BV/(Devisen·C) ± 1. Ohne Devisenkurs: kein Wert (nicht raten). */
async function derivatKaufHebel(i, d, bvErmittelt = null) {
  let liste = null, id = null;
  for (const dp of Object.values(S.depots)) { const k = Object.keys(dp.instrumente).find((x) => dp.instrumente[x] === i); if (k) { id = k; liste = dp.buchungen; break; } }
  const kaeufe = id ? tradeBuchungen(id, liste).filter((b) => b.typ === "kauf" && +b.stueck > 0 && +b.kurs > 0) : [];
  const st = kaeufe.reduce((s, b) => s + +b.stueck, 0);
  if (!st) { d.kaufHebel = null; return null; }
  const C = kaeufe.reduce((s, b) => s + +b.stueck * +b.kurs, 0) / st, tag = kaeufe[0].datum;
  // 0.95: Onvista ohne Produktdaten (SpaceX-Turbo) -> Bezugsverhältnis aus Preis und Abstand von heute (auf übliche Werte gerundet, ändert sich nicht)
  const K = (istMini(i) && (d.basispreisErmittelt || d.quelle === "onvista") ? d.basispreis : null) || derivatAusName(i.name).basispreis || zahl(d.basispreisHand) || d.basispreis, bvFest = zahl(d.bvHand) || d.bv, bv = bvFest || bvErmittelt, w = String(d.waehrung || d.basisWaehrung || "").toUpperCase();
  if (!(K > 0) || !(bv > 0) || !w) { d.kaufHebel = null; return null; }
  const schl = [tag, rund(C, 6), K, bv, w].join("|");
  if (d.kaufHebelSchl === schl && d.kaufHebel > 0) return d.kaufHebel;
  let fx = w === "EUR" ? 1 : null, fxTag = tag;
  if (!fx && /^[A-Z]{3}$/.test(w)) [fx, fxTag] = kursAmTag(tagesSchluss(await kursHolen("EUR" + w + "=X", "tageskurse", tag)), tag);
  if (!(fx > 0)) { d.kaufHebel = null; return null; }
  const q = K * bv / (fx * C);
  const h = d.richtung === "short" ? q - 1 : q + 1;
  Object.assign(d, { kaufHebel: h > 0 ? h : null, kaufHebelSchl: schl, kaufHebelInfo: { preis: C, basispreis: K, bv, bvErmittelt: !bvFest, fx, fxTag, tag, basisKauf: d.richtung === "short" ? K - C * fx / bv : K + C * fx / bv } });
  return d.kaufHebel;
}
/** Rechnung: Hebel, Abstand Knock-out, Break-even im Basiswert (mit Gebühren), vor-/nachbörsliche Lage. Reine Funktion. */
function derivatRechnung(i, p) {
  const d = i?.derivat; if (!d) return null;
  const long = d.richtung !== "short", K = zahl(d.basispreisHand) || d.basispreis, KO = zahl(d.koHand) || d.ko || K, U = d.basisKurs, fx = d.fx;
  const C = d.geld > 0 ? d.geld : i.kurs;
  if (!(K > 0) || !(U > 0)) return { unvollstaendig: true, long, K, KO, U, C };
  const abst = long ? U - K : K - U;
  let bv = zahl(d.bvHand) || d.bv || null, bvErmittelt = false;
  if (!(bv > 0) && C > 0 && abst > 0 && fx > 0) { bv = bvRunden(C * fx / abst); bvErmittelt = true; }
  const r = bv > 0 && fx > 0 ? bv / fx : C > 0 && abst > 0 ? C / abst : null;   // € je 1 Einheit Basiswert
  const fair = r ? Math.max(0, abst) * r : null, hebel = r && C > 0 && abst > 0 ? U * r / C : null;
  const koAbst = KO > 0 ? (long ? U - KO : KO - U) / U * 100 : null;
  const be = p ? breakEven(p) : null;
  let uBE = null, uBEpct = null;
  if (be?.kursBE > 0 && r) { uBE = long ? K + be.kursBE / r : K - be.kursBE / r; uBEpct = (uBE / U - 1) * 100; }
  let aus = null;
  if (d.ausser?.kurs > 0 && r) {
    const U2 = d.ausser.kurs, C2 = Math.max(0, (long ? U2 - K : K - U2) * r), f = (be?.gebuehr || 0) / 100;
    const wert2 = p?.stueck > 0 ? C2 * p.stueck * (1 - f) : null;
    aus = { ...d.ausser, pct: (U2 / U - 1) * 100, C2, gvPct: wert2 != null && p.einstand > 0 ? (wert2 / p.einstand - 1) * 100 : null,
      erreicht: uBE != null ? (long ? U2 >= uBE : U2 <= uBE) : null, fehlt: uBE != null ? (uBE / U2 - 1) * 100 : null, ko: KO > 0 && (long ? U2 <= KO : U2 >= KO) };
  }
  return { long, K, KO, U, C, bv, bvErmittelt, r, fair, hebel, koAbst, uBE, uBEpct, be, aus, ko: KO > 0 && (long ? U <= KO : U >= KO) };
}
function derivatKarte(p, i) {
  if (!istHebelBestand(i)) return "";
  const d = i.derivat || {}, x = derivatRechnung(i, p), w = d.basisWaehrung || d.waehrung || "", id = esc(i.isin || i.name || "");
  const bk = (v) => v == null || !(v > 0) ? "–" : verstecktAuch("kurse") ? ZU : fZahl.format(rund(v, v >= 100 ? 2 : 4)) + (w ? " " + w : "");
  const zelle = (t, v, cls = "") => `<div><small>${t}</small><b class="${cls}">${v}</b></div>`;
  const name = `<b data-kein-tr>${esc(d.basisNameHand || d.basisName || "–")}</b>`;
  const feld = (k, t, ph) => `<label>${t}<input data-derivat-feld="${k}" data-derivat-id="${id}" value="${esc(d[k] || "")}" placeholder="${ph}"></label>`;
  let haupt = "";
  if (!x || x.unvollstaendig) {
    haupt = `<p class="klein" style="margin:6px 0 0">Für Hebel und Break-even fehlen noch Angaben (Basispreis oder Kurs des Basiswerts). Unter „Angaben zum Produkt“ eintragen oder „Daten holen“ tippen.</p>`;
  } else {
    // steigen: Basiswert muss sich noch in die Gewinnrichtung bewegen; sonst Puffer
    const steigen = x.uBE != null && (x.long ? x.uBE > x.U : x.uBE < x.U);
    const beText = x.long ? (steigen ? "Basiswert muss steigen auf" : "Basiswert darf fallen bis") : (steigen ? "Basiswert muss fallen auf" : "Basiswert darf steigen bis");
    const a = x.aus;
    haupt = `<div class="kennzahlen">
        ${d.kaufHebel > 0 ? zelle("Hebel beim Kauf", fPct.format(rund(d.kaufHebel, 2)) + "×" + (d.kaufHebelInfo?.bvErmittelt ? " *" : "")) : ""}
        ${zelle("Hebel heute ca.", x.hebel ? fPct.format(rund(x.hebel, 2)) + "×" : "–")}
        ${zelle("Knock-out", bk(x.KO))}
        ${zelle("Abstand zum Knock-out", x.koAbst != null ? pct(x.koAbst).replace("+", "") : "–", x.koAbst != null && x.koAbst < 5 ? "minus-t" : "")}
        ${zelle("Basiswert (Schluss)", bk(x.U))}
        ${zelle("Bezugsverhältnis", x.bv ? fZahl.format(x.bv) + (x.bvErmittelt ? " *" : "") : "–")}
        ${zelle("Rechnerischer Wert", x.fair != null ? kursE(x.fair) + (i.kurs > 0 && x.fair > 0 ? `<small style="display:block">Kurs ${pctAbst(i.kurs, x.fair)} dazu</small>` : "") : "–")}
        ${d.geld > 0 ? zelle("Geld / Brief", kursE(d.geld) + " / " + (d.brief > 0 ? kursE(d.brief) : "–") + (d.brief > 0 ? `<small style="display:block">Spread ${antVon(d.brief - d.geld, d.brief)}</small>` : "")) : ""}
      </div>
      ${x.ko ? `<p class="minus-t" style="margin:6px 0 0"><b>💥 Der Basiswert liegt jenseits der Knock-out-Schwelle.</b></p>` : ""}
      ${x.uBE != null ? `<div class="be-karte" style="margin-top:8px"><p style="margin:0"><b>🧮 Break-even mit Gebühren</b></p>
        <div class="kennzahlen">${zelle(beText, bk(x.uBE))}${zelle(steigen ? "Nötige Bewegung" : "Puffer", pct(x.uBEpct), (steigen ? "minus" : "plus") + "-t")}</div></div>` : ""}
      ${a ? `<div class="be-karte" style="margin-top:8px"><p style="margin:0"><b>${a.art === "vor" ? "🌅 Vorbörslich" : a.art === "nacht" ? "🌃 Nachtsitzung Nasdaq" : "🌙 Nachbörslich"}</b> <span class="klein">${new Date(a.zeit * 1000).toLocaleTimeString(LOC_DATUM(), { hour: "2-digit", minute: "2-digit" })}${a.art === "nacht" ? " · <span>dünner Handel, große Spannen</span>" : ""}</span></p>
        <div class="kennzahlen">${zelle("Basiswert", bk(a.kurs))}${zelle("Veränderung", pct(a.pct), vz(a.pct) + "-t")}${zelle("Zertifikat rechnerisch", kursE(a.C2))}${a.gvPct != null ? zelle("G/V rechnerisch", pct(a.gvPct), vz(a.gvPct) + "-t") : ""}</div>
        <p style="margin:4px 0 0"><b class="${a.ko ? "minus" : a.erreicht ? "plus" : "warn"}-t">${a.ko ? "💥 jenseits Knock-out" : a.erreicht ? "✅ Break-even erreicht" : a.erreicht === false ? "⏳ noch nicht am Break-even" : ""}</b>${a.erreicht === false && !a.ko && a.fehlt != null ? ` <span class="klein">es fehlen ${pct(Math.abs(a.fehlt)).replace("+", "")}</span>` : ""}</p></div>`
        : `<p class="klein" style="margin:6px 0 0">${d.abschnitt === "regulaer" ? "Regulärer Handel – oben steht der aktuelle Kurs." : d.abschnitt === "zu" ? "US-Börse am Wochenende geschlossen (Nachtsitzung ab Sonntag 21 Uhr New York)." : "Außerhalb des regulären Handels: gerade kein neuerer Kurs."}</p>`}`;
  }
  return `<section class="karte" id="derivat-karte">
    <p style="margin:0"><b>🎯 Hebelprodukt</b> <span class="klein">${x?.long === false || d.richtung === "short" ? "Short auf" : "Long auf"}</span> ${name}</p>
    ${haupt}
    <p class="klein" style="margin:8px 0 0"><span>Rechnerisch aus dem Basiswert, ohne Aufgeld und Finanzierungskosten – der Kurs beim Emittenten kann etwas abweichen.</span>${x?.bvErmittelt || d.kaufHebelInfo?.bvErmittelt ? ` <span>* Bezugsverhältnis aus Preis und Abstand ermittelt.</span>` : ""} <span>Kurse: Onvista, Yahoo. Keine Anlageberatung.</span></p>
    <details class="legende" style="margin-top:6px"><summary>✎ Angaben zum Produkt</summary>
      <label>Basiswert (Name)<input data-derivat-feld="basisNameHand" data-derivat-id="${id}" value="${esc(d.basisNameHand || "")}" placeholder="${esc(d.basisName || "z. B. NVIDIA")}"></label>
      <div class="zwei">${feld("basisTicker", "Basiswert (Yahoo-Ticker)", "z. B. NVDA")}${feld("basispreisHand", "Basispreis", d.basispreis ? fZahl.format(d.basispreis) : "z. B. 224,76")}</div>
      <div class="zwei">${feld("koHand", "Knock-out", d.ko ? fZahl.format(d.ko) : "leer = Basispreis")}${feld("bvHand", "Bezugsverhältnis", d.bv ? fZahl.format(d.bv) : "z. B. 0,1")}</div>
      <label>Richtung<select data-derivat-feld="richtung" data-derivat-id="${id}"><option value="long" ${d.richtung !== "short" ? "selected" : ""}>Long</option><option value="short" ${d.richtung === "short" ? "selected" : ""}>Short</option></select></label>
    </details>
    <div class="knoepfe" style="margin-top:6px"><button class="knopf" type="button" data-derivat-holen="${id}">🔄 Daten holen</button></div>
  </section>`;
}
function derivatInstrument(id) { return Object.values(D.instrumente).find((i) => (i.isin || i.name || "") === id) || null; }
document.addEventListener("click", async (ev) => {
  const k = ev.target.closest?.("[data-derivat-holen]"); if (!k) return;
  const i = derivatInstrument(k.dataset.derivatHolen); if (!i) return;
  if (!APP) return meldung("Kurse gibt es nur in der App.");
  if (netzGesperrt()) return;
  meldung("Hole Daten zum Hebelprodukt …"); await derivatAktualisieren(i); sichernAlle(); zeichnen();
  meldung(i.derivat?.basisKurs > 0 ? "Hebelprodukt aktualisiert." : "Kein Kurs für den Basiswert – Ticker unter „Angaben zum Produkt“ prüfen.");
});
document.addEventListener("change", (ev) => {
  const f = ev.target.dataset?.derivatFeld; if (!f) return;
  const i = derivatInstrument(ev.target.dataset.derivatId); if (!i) return;
  const d = (i.derivat ||= {}), v = String(ev.target.value || "").trim();
  if (f === "basisTicker") { d.basisTicker = v.toUpperCase(); d.basisKurs = null; d.ausser = null; }
  else { d[f] = v; if (f === "richtung") delete d.richtungAus; }
  sichern(); zeichnen();
});
// 0.94 (Bugliste 05.12.): Rechner-Plan in einer Notiz blieb auf dem Kurs vom Speichertag stehen. Nach „Kurse aktualisieren“
// holt die App für jede Notiz mit Rechner (und den offenen Rechner) Verlauf + aktuellen Kurs des Basiswerts nach.
// Der Plan selbst (Einstieg, SL, TP, Hebel) bleibt unverändert – nur „Jetzt“ und die Linie ziehen nach.
async function notizKurseAktualisieren() {
  if (!APP || ui.gesperrt || sicherheitStatus().netzAus) return 0;
  const plaene = (S.notizen || []).map((n) => n.rechner).filter(Boolean);
  if (ui.rechner) plaene.push(ui.rechner);
  const jeSym = {};
  let n = 0;
  for (const r of plaene) {
    if (r.basis === "frei" && r.basisFrei?.symbol) {
      const sym = r.basisFrei.symbol;
      if (!(sym in jeSym)) {
        meldung(`Notiz-Charts ${Object.keys(jeSym).length + 1} …`);
        const v = (await kursHolen(sym, "verlauf"))?.chart?.result?.[0];
        const ts = v?.timestamp || [], c = v?.indicators?.quote?.[0]?.close || [];
        const punkte = ts.map((x, k) => [new Date(x * 1000).toISOString().slice(0, 10), c[k]]).filter((p) => p[1] != null);
        let kurs = v?.meta?.regularMarketPrice ?? punkte.at(-1)?.[1];
        if (!(kurs > 0)) kurs = (await kursHolen(sym))?.chart?.result?.[0]?.meta?.regularMarketPrice;
        jeSym[sym] = { punkte, kurs, waehrung: v?.meta?.currency || "" };
      }
      const x = jeSym[sym];
      if (x.punkte.length > 1) r.basisFrei.punkte = x.punkte;
      if (x.kurs > 0) { r.kursJetzt = x.kurs; r.kursAktuell = hebelFeldText(x.kurs) + (x.waehrung || r.basisFrei.waehrung ? " " + (x.waehrung || r.basisFrei.waehrung) : ""); r.kursDatum = heute(); r.kursStand = new Date().toISOString(); n++; }
    } else if (/^[dw]:/.test(r.basis || "")) {
      // Verlauf kommt aus dem Depot/der Watchlist (gerade aktualisiert) - nur „Jetzt“ nachziehen
      const t = String(r.basis).split(":"), a = t[1], b = t.slice(2).join(":");      // Instrument-ID kann selbst „N:…“ sein
      const q = r.basis.startsWith("w:") ? (S.watchlist || []).find((w) => "w:" + w.id === r.basis) : S.depots[a]?.instrumente?.[b];
      if (q?.kurs > 0) { r.kursJetzt = q.kurs; r.kursDatum = q.kursDatum || heute(); r.kursStand = new Date().toISOString(); n++; }
    }
  }
  // 0.94: Kerzen des gewaehlten Zeitraums (Tageskurse mit Hoch/Tief) neu laden. Vorher blieb der alte Zeitraum
  // bis zum App-Neustart im Speicher bzw. fiel auf Wochen-Schlusskurse zurueck - der Rutsch unter 42.000 war dann nicht zu sehen.
  const neu = new Set();
  for (const r of plaene) {
    const b = hebelBasis(r), tk = b?.ticker || b?.symbol || "";
    if (!tk) continue;
    if (!neu.has(tk)) { neu.add(tk); for (const k of Object.keys(ui.hebelVerlauf || {})) if (k.startsWith(tk + "|")) delete ui.hebelVerlauf[k]; }
    try { await hebelZeitraumLaden(r, true); } catch (e) { /* ein Chart darf die anderen nicht aufhalten */ }
  }
  return n;
}
// Nach „Kurse aktualisieren“ (Aufruf in app.js, beide Erfolgswege): gekaufte Hebelprodukte (alle Depots) mit Geldkurs,
// Hebel und Basiswert ergaenzen. Kein Umhuellen von kurseAktualisieren: extras.js laedt VOR app.js.
async function hebelBestandAktualisieren() {
  if (!APP || ui.gesperrt || sicherheitStatus().netzAus) return 0;
  const liste = Object.values(S.depots).flatMap((dp) => Object.values(dp.instrumente)).filter((i) => HEBEL_BESTAND.has(i.art) && (istHebelBestand(i) || istIsin(i.isin)));
  for (const [k, i] of liste.entries()) {
    meldung(`Hebelprodukte ${k + 1}/${liste.length} …`);
    try { await derivatAktualisieren(i); } catch (e) { /* ein Produkt darf die anderen nicht aufhalten */ }
  }
  return liste.filter(istHebelBestand).length;
}

// ------------------------------------------------------------ 0.93 (freigegeben 04.12.): Positions-Chart „📍 Mein Trade“
// Jede Position: Kurse ab dem ersten Kauf, ▲ Kauf / ▼ Verkauf am Tag, Ø-Einstand, Break-even. Hebelprodukt: Chart des Basiswerts
// mit Knock-out-Schwelle. Antippen im Chart = eigene Ausstiegslinie (Ziel, Teilverkauf, Stop) mit G/V bei diesem Kurs,
// als Alarm speichern (Hintergrund prüft, Basiswert über seinen Yahoo-Ticker) und teilen (Bild oder Text). Keine Prognose.
const TRADE_ARTEN = { ziel: ["🎯", "Ziel", "var(--plus)"], teil: ["💰", "Teilverkauf", "var(--warn)"], stop: ["🛑", "Stop", "var(--minus)"] };
const TRADE_ZEITRAEUME = ["1m", "3m", "6m", "1j", "5j"];
const tradeGebuehr = () => Math.min(0.5, Math.max(0, (zahl(EIN().nachkaufGebuehr) || 0) / 100));
function tradeQuelle(i) {
  if (istHebelBestand(i)) { const d = i.derivat || {}; return { ticker: d.basisTicker || "", basis: true, einheit: d.basisWaehrung || d.waehrung || "", f: 1 }; }
  return { ticker: i.ticker || "", basis: false, einheit: "€", f: i.faktorEUR || 1 };
}
/** Käufe/Verkäufe des AKTUELLEN Trades: erst ab dem letzten Mal, an dem der Bestand auf 0 stand
 *  (Daytrading/TR: sonst Hunderte alte Runden im Chart). Reihenfolge wie bestand(). Geschlossen: letzte Runde. */
function tradeBuchungen(id, liste = D.buchungen) {
  const alle = liste.filter((b) => b.instrument === id && b.datum).sort((a, b) => a.datum.localeCompare(b.datum) || a.nr - b.nr);
  let st = 0, runde = [], letzte = [];
  for (const b of alle) {
    const n = +b.stueck || 0;
    if (b.typ === "kauf" || b.typ === "einbuchung") st += n;
    else if (b.typ === "verkauf" || b.typ === "ausbuchung") st = Math.max(0, st - n);
    else continue;
    if (b.typ === "kauf" || b.typ === "verkauf") runde.push(b);
    if (st < 1e-9 && (b.typ === "verkauf" || b.typ === "ausbuchung")) { if (runde.length) letzte = runde; runde = []; st = 0; }
  }
  return runde.length ? runde : letzte;
}
// 0.99 (Wunsch 07.12.): Kerzen 15m / 1h / 4h / 1D statt nur Linie - [Name, Sekunden, Yahoo-Intervall, erlaubte Zeitraeume, Vorgabe].
// Yahoo: 15-Min.-Kerzen nur die letzten 60 Tage, Stundenkerzen ca. 2 Jahre; 4h gibt es dort nicht -> aus Stundenkerzen gebuendelt.
const TRADE_KERZEN = { "15m": ["15m", 900, "15m", ["1t", "1w", "1m"], "1w"], "1h": ["1h", 3600, "60m", ["1t", "1w", "1m", "3m", "6m", "1j"], "1m"],
  "4h": ["4h", 14400, "60m", ["1w", "1m", "3m", "6m", "1j"], "3m"], "1d": ["1D"] };
const TRADE_TAGE = { "1t": 4, "1w": 7, "1m": 31, "3m": 92, "6m": 183, "1j": 366 };
const tradeKerze = (id) => TRADE_KERZEN[ui.tradeK?.[id]] ? ui.tradeK[id] : "1d";   // 0.111: alter Wert "linie" -> 1D (Linie = Darstellung)
const tradeIntraday = (k) => !!TRADE_KERZEN[k]?.[1];
const tradeSchluessel = (ticker, z, k) => tradeIntraday(k) ? `${ticker}|${z}|${k}` : `${ticker}|${z}`;
const tradeZLabel = (z) => z === "1t" ? "1T" : HEBEL_ZEITRAEUME[z][0];
function tradeZeitraum(id, erster) {
  const z = ui.tradeZ?.[id], k = tradeKerze(id);
  if (tradeIntraday(k)) return TRADE_KERZEN[k][3].includes(z) ? z : TRADE_KERZEN[k][4];
  if (TRADE_ZEITRAEUME.includes(z)) return z;
  const tage = erster ? (Date.parse(heute()) - Date.parse(erster)) / 864e5 : 9999;
  return tage <= 25 ? "1m" : tage <= 85 ? "3m" : tage <= 175 ? "6m" : tage <= 360 ? "1j" : "5j";
}
/** Kursreihe [[JJJJ-MM-TT, Kurs in Chart-Einheit]]: geladene Tageskurse, sonst gespeicherte Wochenkurse, sonst eigene Ausführungen. */
function tradeReihe(i, q, z, buch, k = "1d") {
  const geladen0 = q.ticker && ui.tradeVerlauf?.[tradeSchluessel(q.ticker, z, k)], geladen = tradeFehlschlag(geladen0) ? null : geladen0;
  const mal = (v) => v == null ? null : v * q.f;
  // 0.99: [Zeit, Schluss, Eroeffnung, Hoch, Tief, Volumen, Nacht] - Kerzen in der Chart-Einheit
  if (Array.isArray(geladen) && geladen.length > 1) return { punkte: geladen.map((p) => [p[0], p[1] * q.f, mal(p[2]), mal(p[3]), mal(p[4]), p[5] ?? null, p[6] ? 1 : 0]),
    art: tradeIntraday(k) ? "Kerzen" : z === "5j" ? "Wochenkurse" : "Tageskurse" };
  if (tradeIntraday(k)) return { punkte: [], art: "", leer: geladen === "leer", fehler: tradeFehlschlag(geladen0) };
  if (q.basis) return { punkte: [], art: "", leer: geladen === "leer", fehler: tradeFehlschlag(geladen0) };
  const ab = buch[0]?.datum || "0000";
  const tag = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);
  const w = (i.verlauf?.punkte || []).filter((p) => p[1] > 0).map((p) => [tag(p[0]), p[1] * q.f]);
  const ab2 = w.filter((p) => p[0] >= ab);
  if (ab2.length > 1) return { punkte: (w.length > ab2.length ? [w[w.length - ab2.length - 1]] : []).concat(ab2), art: "Wochenkurse, gespeichert" };
  const eigen = buch.filter((b) => +b.kurs > 0).map((b) => [b.datum, +b.kurs]);
  if (i.kurs > 0) eigen.push([heute(), +i.kurs]);
  return { punkte: eigen, art: "eigene Ausführungen" };
}
// 0.100 (Fehler 1, Handy): Kam keine Antwort (Netz weg, Zeitueberschreitung), wurde frueher "leer" fuer immer gemerkt -> Kerzen kamen nie
// wieder, es blieb die Linie. Jetzt: keine Antwort = "fehler" (nach 30 s oder per Knopf neu), Fehler im Ablauf lassen "laedt" nie haengen.
async function tradeLaden(ticker, z, k = "1d", nacht = null) {
  if (!ticker) return;
  const key = tradeSchluessel(ticker, z, k);
  (ui.tradeLaedt ||= {})[key] = true;
  try { await tradeLadenKern(ticker, z, k, nacht, key); }
  catch (e) { (ui.tradeVerlauf ||= {})[key] = { fehler: Date.now() }; }
  finally { delete ui.tradeLaedt[key]; }
  zeichnen();
}
/** Gemerkter Fehlschlag: nach 30 Sekunden darf neu geladen werden. */
const tradeFehlschlag = (g) => !!(g && typeof g === "object" && !Array.isArray(g) && g.fehler);
// 0.111: geladene Kerzen veralten (Intraday 2 Min., Tageskurse 15 Min.) -> beim Anzeigen still neu laden, alte bleiben bis dahin sichtbar
const tradeNeuLaden = (g, key, z, k) => !g || (tradeFehlschlag(g) && Date.now() - g.fehler > 30000)
  || (Array.isArray(g) && key && ui.tradeStand?.[key] > 0 && Date.now() - ui.tradeStand[key] > chartFrischMs(z, tradeIntraday(k)));
async function tradeLadenKern(ticker, z, k, nacht, key) {
  const iv = TRADE_KERZEN[k]?.[2];
  let anfrage = z, von = 0;
  if (iv) { const bis = Math.floor(Date.now() / 1000); von = bis - TRADE_TAGE[z] * 86400; anfrage = `p${von}-${bis}-${iv}`; }
  const [roh] = await Promise.all([zeitraumHolen(ticker, anfrage), iv && nacht ? nachtLaden(nacht).catch(() => null) : null]);
  if (roh == null || typeof roh !== "object") { (ui.tradeVerlauf ||= {})[key] = { fehler: Date.now() }; return; }
  const v = roh?.chart?.result?.[0];
  const q = v?.indicators?.quote?.[0] || {}, ts = v?.timestamp || [], c = q.close || [];
  let p;
  if (iv) {
    let kz = ts.map((t, n) => [t, q.open?.[n], q.high?.[n], q.low?.[n], c[n], q.volume?.[n] ?? null, 0]).filter((x) => x.slice(1, 5).every((w) => w != null && w > 0));
    if (nacht) kz = nachtDazu(kz, nacht.sym, TRADE_KERZEN[k][2] === "15m" ? 900 : 3600, von, nacht.umr || 1);
    if (k === "4h") kz = kerzenBuendeln(kz, 14400, +v?.meta?.gmtoffset || 0);
    if (z === "1t" && kz.length) { const ab = kz.at(-1)[0] - 86400; kz = kz.filter((x) => x[0] > ab); }
    p = kz.map((x) => [new Date(x[0] * 1000).toISOString().slice(0, 16), x[4], x[1], x[2], x[3], x[5], x[6]]);
  } else {
    // 0.100: fehlt bei einzelnen Tagen Eroeffnung/Hoch/Tief, dort den Schluss nehmen - sonst kippte der ganze Chart zurueck auf Linie
    p = ts.map((x, n) => [new Date(x * 1000).toISOString().slice(0, 10), c[n], q.open?.[n] ?? null, q.high?.[n] ?? null, q.low?.[n] ?? null, q.volume?.[n] ?? null]).filter((x) => x[1] != null);
    if (p.filter((x) => x[2] > 0 && x[3] > 0 && x[4] > 0).length >= p.length * 0.8)
      p = p.map((x) => x[2] > 0 && x[3] > 0 && x[4] > 0 ? x : [x[0], x[1], x[1], Math.max(x[1], x[3] || 0), Math.min(x[1], x[4] > 0 ? x[4] : x[1]), x[5]]);
  }
  (ui.tradeVerlauf ||= {})[key] = p.length > 1 ? p : "leer";
  if (p.length > 1) (ui.tradeStand ||= {})[key] = Date.now();
}
/** 0.99: Kerzen [Sek, O, H, T, S, Vol, Nacht] zu groesseren buendeln (4h aus 1h, 1h aus 15m). off = Sekunden zur Ortszeit der Boerse
 *  (Yahoo meta.gmtoffset), damit z. B. 16:00 New York eine Grenze ist. Eroeffnung der ersten, Schluss der letzten, Hoch/Tief/Volumen ueber alle. */
function kerzenBuendeln(k, sek, off = 0) {
  const aus = [];
  for (const c of k) {
    const start = Math.floor((c[0] + off) / sek) * sek - off, l = aus.at(-1);
    if (l && l[0] === start) {
      l[2] = Math.max(l[2], c[2]); l[3] = Math.min(l[3], c[3]); l[4] = c[4];
      if (c[5] != null) l[5] = (l[5] || 0) + c[5];
      l[6] = l[6] && c[6] ? 1 : 0;
    } else aus.push([start, c[1], c[2], c[3], c[4], c[5] ?? null, c[6] ? 1 : 0]);
  }
  return aus;
}
// ------------------------------------------------------------ 0.99: Nachtsitzung Nasdaq 23/5 (seit 06.12.2026, 21:00-04:00 New Yorker Zeit)
// Yahoo liefert die Nacht nicht. Nasdaq zeigt die laufende Sitzung als Minutenkurse (ohne Volumen, Zeit = New Yorker Uhrzeit, als waere es UTC).
// Die App baut daraus 15-Min.-Kerzen und merkt sich die Nacht-Kerzen (S.nachtKerzen, 62 Tage) - so bleiben auch vergangene Naechte im Chart.
function nyWand(ms) {
  const t = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms));
  const g = (n) => +t.find((x) => x.type === n).value;
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"), g("second"));
}
/** Nasdaq-Zeitstempel (New Yorker Wanduhr als UTC-ms) -> echte UTC-ms (Sommer-/Winterzeit richtig). */
function nasdaqZeit(x) { let u = x + 5 * 3600e3; for (let n = 0; n < 2; n++) u = x - (nyWand(u) - u); return u; }
const nyStunde = (sek) => new Date(nyWand(sek * 1000)).getUTCHours();
const istNacht = (sek) => { const h = nyStunde(sek); return h >= 21 || h < 4; };   // 0.100 (Fehler 5): 20-21 Uhr NY ist Pause, Nacht = 21-4 Uhr
/** 0.100 (Fehler 5): Abschnitt der US-Boerse (Nasdaq 23/5) zu einem Zeitpunkt (ms). New Yorker Zeit, Sommer/Winter richtig, Feiertage nicht beruecksichtigt.
 *  vor 4:00-9:30 · regulaer 9:30-16:00 · nach 16:00-20:00 · pause 20:00-21:00 · nacht 21:00-4:00 (So 21:00 bis Fr 4:00) · zu = Fr 20:00 bis So 21:00. */
const US_ABSCHNITTE = { vor: ["🌅 Vorbörslich", 240, 570], regulaer: ["🔔 Regulärer Handel", 570, 960], nach: ["🌙 Nachbörslich", 960, 1200], pause: ["⏸️ Pause", 1200, 1260], nacht: ["🌃 Nachtsitzung (23/5)", 1260, 1680] };
function usAbschnitt(ms) {
  const w = new Date(nyWand(ms)), tag = w.getUTCDay(), min = w.getUTCHours() * 60 + w.getUTCMinutes();
  let art = min < 240 ? "nacht" : min < 570 ? "vor" : min < 960 ? "regulaer" : min < 1200 ? "nach" : min < 1260 ? "pause" : "nacht";
  // Nacht von So auf Mo bis Do auf Fr; Fr ab 20 Uhr, Sa ganz, So bis 21 Uhr: zu. Mo frueh (0-4 Uhr) gehoert zur Nacht ab So 21 Uhr.
  if (tag === 6 || (tag === 5 && min >= 1200) || (tag === 0 && min < 1260)) art = "zu";
  return { art, name: art === "zu" ? "🔒 Geschlossen (Wochenende)" : US_ABSCHNITTE[art][0] };
}
/** 0.100: „Nasdaq jetzt: …“ und aufklappbar die Zeiten bei uns. */
function usZeitenZeile() {
  const ab = usAbschnitt(Date.now());
  return `<details class="legende" style="margin:4px 0 0"><summary class="klein">🇺🇸 <span>Nasdaq jetzt</span>: <b>${ab.name}</b></summary>
    <table class="tabelle klein">${usAbschnitteOrtszeit().map(([n, v, b]) => `<tr><td>${n}</td><td>${v}–${b}</td></tr>`).join("")}</table>
    <p class="klein" style="margin:2px 0 0">Zeiten bei uns (Ortszeit des Geräts). Nachtsitzung So–Do, Feiertage nicht berücksichtigt. Nachts dünner Handel und große Spannen.</p></details>`;
}
/** Abschnitte in Ortszeit fuer einen Tag (fuer die Anzeige „bei uns“): [[name, "HH:MM", "HH:MM"]]. */
function usAbschnitteOrtszeit(ms = Date.now()) {
  const w = nyWand(ms), mitternacht = w - (w % 864e5), off = w - ms;   // off = NY-Wanduhr minus UTC (ms)
  const hm = (m) => new Date(mitternacht + m * 6e4 - off).toLocaleTimeString(LOC_DATUM(), { hour: "2-digit", minute: "2-digit" });
  return Object.values(US_ABSCHNITTE).map(([n, a, b]) => [n, hm(a), hm(b % 1440)]);
}
/** Symbol fuer Nasdaq: nur US-Werte (Ticker ohne Boersen-Endung), kein Krypto/Index/Devise. */
function nasdaqSymbol(i, ticker) {
  const t = String(ticker || "").toUpperCase();
  if (!t || i?.art === "Krypto" || !/^[A-Z]{1,5}(-[A-Z])?$/.test(t)) return null;
  return { sym: t.replace("-", "."), klasse: i?.art === "ETF" ? "e" : "s" };
}
function optionenHolen(art, sym) {
  if (!APP || !APP.optionen) return Promise.resolve(null);
  return new Promise((ok) => {
    const id = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
    kursWarten[id] = ok; APP.optionen(art, sym, id); setTimeout(() => window.kursAntwort(id, ""), 25000);
  });
}
/** Minutenkurse der Nasdaq-Sitzung -> [[Sek, Kurs]] in echter UTC-Zeit. */
function nasdaqMinuten(j) {
  const ch = j?.data?.chart;
  return Array.isArray(ch) ? ch.filter((p) => p && p.x > 0 && +p.y > 0).map((p) => [Math.round(nasdaqZeit(+p.x) / 1000), +p.y]) : [];
}
/** Nacht-Minuten (20:00-04:00 New York) zu 15-Min.-Kerzen und in S.nachtKerzen[sym] einsortieren. */
function nachtMerken(sym, minuten) {
  const neu = kerzenBuendeln(minuten.filter((m) => istNacht(m[0])).map(([t, v]) => [t, v, v, v, v, null, 1]), 900);
  if (!neu.length) return 0;
  const alt = (S.nachtKerzen ||= {})[sym] || [], m = new Map(alt.map((c) => [c[0], c])), grenze = Date.now() / 1000 - 62 * 86400;
  for (const c of neu) m.set(c[0], c.slice(0, 5));
  S.nachtKerzen[sym] = [...m.values()].filter((c) => c[0] >= grenze).sort((a, b) => a[0] - b[0]);
  sichern();
  return neu.length;
}
async function nachtLaden(n) {
  if (!n?.sym || !APP?.optionen) return;
  let j = await optionenHolen("nacht_" + n.klasse, n.sym);
  if (!Array.isArray(j?.data?.chart)) j = await optionenHolen("nacht_" + (n.klasse === "e" ? "s" : "e"), n.sym);
  const m = nasdaqMinuten(j);
  nachtMerken(n.sym, m);
  return m;
}
/** Nacht-Kerzen dort einfuegen, wo Yahoo nichts hat (gleiche Kerzengroesse, ab von). */
function nachtDazu(kz, sym, sek, von = 0, umr = 1) {   // 0.100: umr = Nasdaq-Dollar -> Waehrung des Charts (z. B. NVD.DE in Euro)
  const nk = (S.nachtKerzen?.[sym] || []).filter((c) => c[0] >= von).map((c) => [c[0], c[1] * umr, c[2] * umr, c[3] * umr, c[4] * umr, null, 1]);
  if (!nk.length) return kz;
  const belegt = new Set(kz.map((c) => Math.floor(c[0] / sek)));
  const dazu = kerzenBuendeln(nk, sek).filter((c) => !belegt.has(Math.floor(c[0] / sek)));
  return dazu.length ? [...kz, ...dazu].sort((a, b) => a[0] - b[0]) : kz;
}
/** Was die Position bei einem Kurs v (Chart-Einheit) wert wäre. */
function tradeBeiKurs(p, i, v) {
  const f = tradeGebuehr();
  if (!(v > 0) || !p || !(p.stueck > 0)) return null;
  if (istHebelBestand(i)) {
    const x = derivatRechnung(i, p);
    if (!x || x.unvollstaendig || !x.r) return null;
    const ko = x.KO > 0 && (x.long ? v <= x.KO : v >= x.KO), C2 = ko ? 0 : Math.max(0, (x.long ? v - x.K : x.K - v) * x.r);
    const wert = C2 * p.stueck * (1 - f);
    return { wert, gv: wert - p.einstand, gvPct: p.einstand > 0 ? (wert / p.einstand - 1) * 100 : null, C2, ko };
  }
  const wert = v * p.stueck * (1 - f);
  return { wert, gv: wert - p.einstand, gvPct: p.einstand > 0 ? (wert / p.einstand - 1) * 100 : null };
}
/** Bezugskurs „jetzt“ in Chart-Einheit (Basiswert bzw. Euro-Kurs der Position). */
function tradeJetzt(p, i) {
  if (istHebelBestand(i)) { const x = derivatRechnung(i, p); return x?.U > 0 ? x.U : null; }
  return i.kurs > 0 ? +i.kurs : null;
}
/** 0.125 (Wunsch 16.12.): Basiswert-Kurs beim Kauf/Verkauf. Aus dem Preis des Produkts: Basispreis ± Preis × Devisenkurs ÷ Bezugsverhältnis,
 *  begrenzt auf Hoch/Tief der Kerze dieses Zeitpunkts (der Preis enthält auch Aufgeld). Passt die Rechnung nicht zur Kerze: deren Schlusskurs. */
function basisBeiKauf(i, b, pk, tag, deckt) {
  const d = i.derivat || {}, k = d.kaufHebelInfo, x = derivatRechnung(i, null), K = k?.basispreis || x?.K, bv = k?.bv || x?.bv, fx = k?.fx || d.fx;
  const roh = K > 0 && bv > 0 && fx > 0 && +b.kurs > 0 ? (d.richtung === "short" ? K - b.kurs * fx / bv : K + b.kurs * fx / bv) : null, calc = roh > 0 ? roh : null;
  let c = null; for (const p of pk) { if (p[0] <= tag) c = p; else break; }
  if (!c) return calc ?? pk[0]?.[1] ?? null;
  if (!calc) return c[1];
  if (c[3] > 0 && c[4] > 0 && (deckt || c[0] === tag)) return calc >= c[4] * 0.95 && calc <= c[3] * 1.05 ? Math.min(c[3], Math.max(c[4], calc)) : c[1];
  return Math.abs(calc / c[1] - 1) < 0.15 ? calc : c[1];
}
/** 0.125: rechnerischer Hebel = Basiswert ÷ Abstand zum Basispreis (ohne Aufgeld). Am oder jenseits des Basispreises: null. */
function hebelBei(U, K, long) { const a = long ? U - K : K - U; return U > 0 && K > 0 && a > 0 ? U / a : null; }
/** 0.125: fehlt Basiswert oder Kurs, holt der Chart die Angaben selbst – höchstens alle 10 Minuten, ohne Meldung. */
function derivatAnstoss(i, id) {
  if (!APP || !istHebelBestand(i) || ui.gesperrt || sicherheitStatus().netzAus || (i.derivat?.basisTicker && i.derivat.basisKurs > 0)) return;
  const m = (ui.derivatAnstoss ||= {}); if (Date.now() - (m[id] || 0) < 6e5) return;
  m[id] = Date.now();
  setTimeout(async () => { try { await derivatAktualisieren(i); } catch (x) { /* Knopf „Daten holen“ bleibt */ } sichernAlle(); zeichnen(); }, 0);
}
function tradeDaten(p, i, id) {
  const q = tradeQuelle(i), buch = tradeBuchungen(id), z = tradeZeitraum(id, buch.find((b) => b.typ === "kauf")?.datum), kerze = tradeKerze(id);
  const r = tradeReihe(i, q, z, buch, kerze), pk = r.punkte, jetzt = tradeJetzt(p, i);
  // 0.99: in Intraday-Kerzen mit Uhrzeit (TR-Export), sonst am Tag
  const tagVon = (b) => tradeIntraday(kerze) && b.zeit ? new Date(b.zeit).toISOString().slice(0, 16) : b.datum;
  const beiKauf = (b) => basisBeiKauf(i, b, pk, tagVon(b), z === "5j" || (tradeIntraday(kerze) && !!b.zeit));
  const marken = buch.filter((b) => !pk.length || tagVon(b) >= pk[0][0] || tagVon(b) === pk[0][0].slice(0, 10)).map((b) => ({ b, kauf: b.typ === "kauf", v: q.basis ? beiKauf(b) : +b.kurs, tag: tagVon(b) }));
  let hebel = null;
  const linien = [];
  if (!q.basis && p.stueck > 0 && !i.ohneStueck) {
    linien.push({ t: "Ø Einstand", v: p.einstand / p.stueck, f: "var(--text)" });
    const be = p.einstand / (p.stueck * (1 - tradeGebuehr()));
    if (Math.abs(be / (p.einstand / p.stueck) - 1) > 0.0005) linien.push({ t: "Break-even", v: be, f: "var(--akzent)", strich: 1 });
  }
  if (q.basis) {
    const x = derivatRechnung(i, p);
    // 0.125: Einstieg im Basiswert (Ø über die Käufe des Trades, nach Stück) und der Hebel dazu
    const kf = buch.filter((b) => b.typ === "kauf" && +b.stueck > 0).map((b) => [+b.stueck, beiKauf(b)]).filter((y) => y[1] > 0), st = kf.reduce((s, y) => s + y[0], 0);
    const ein = st > 0 ? kf.reduce((s, y) => s + y[0] * y[1], 0) / st : null;
    if (ein) linien.push({ t: "Einstieg", v: ein, f: "var(--text)" });
    if (x?.K > 0) hebel = { K: x.K, long: x.long, einstieg: ein, kauf: i.derivat?.kaufHebel > 0 ? i.derivat.kaufHebel : hebelBei(ein, x.K, x.long), jetzt: hebelBei(jetzt, x.K, x.long), ab: buch.find((b) => b.typ === "kauf") ? tagVon(buch.find((b) => b.typ === "kauf")) : "" };
    if (x?.KO > 0) linien.push({ t: "Knock-out", v: x.KO, f: "var(--minus)", fern: 1 });
    if (x?.uBE > 0) linien.push({ t: "Break-even", v: x.uBE, f: "var(--akzent)", strich: 1 });
  }
  for (const a of i.ausstieg || []) { const k = TRADE_ARTEN[a.art]; if (k && a.kurs > 0) linien.push({ t: k[1], v: a.kurs, f: k[2], strich: a.art === "stop" ? 1 : 0, plan: a.id }); }
  if (ui.tradeTipp?.id === id && ui.tradeTipp.kurs > 0) linien.push({ t: "Neu", v: ui.tradeTipp.kurs, f: "var(--warn)", strich: 1 });
  return { q, buch, z, r, pk, jetzt, marken, linien, kerze, hebel };
}
/** 0.118: Kurs mit Währung fürs Bild (139,7 -> 139,70 €), ab 1 mit zwei, darunter mit bis zu vier Stellen. */
function tradeKursText(v, einheit = "€", achse = false) {
  const n = v >= 1 || achse && v >= 0.1 ? 2 : 4;
  return fmt(achse && v >= 10 && Number.isInteger(rund(v, 4)) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: n }).format(v) + (einheit ? " " + einheit : "");
}
/** 0.118: runde Preisstufen (1/2/2,5/5 × 10^n) für die Preisachse im Bild. */
function tradeStufen(lo, hi) {
  const roh = (hi - lo) / 5; if (!(roh > 0)) return [];
  const m = 10 ** Math.floor(Math.log10(roh)), st = m * ([1, 2, 2.5, 5, 10].find((f) => f * m >= roh) || 10), aus = [];
  for (let k = Math.ceil(lo / st); k * st <= hi; k++) aus.push(rund(k * st, 8));
  return aus;
}
/** 0.118: Ausschnitt fürs Bild – bei Kerzen die letzten 90, sonst alles. */
function tradeBildPunkte(x) {
  const kerzen = chartModell() !== "linie" && x.pk.length > 1 && x.pk.every((p) => p[2] > 0 && p[3] > 0 && p[4] > 0);
  return kerzen && x.pk.length > 90 ? x.pk.slice(-90) : x.pk;
}
function tradeSvg(x, id, bild = false) {
  const { jetzt } = x, zu = verstecktAuch("kurse");
  if (!x.pk.length && (x.q.basis || tradeIntraday(x.kerze))) return "";   // 0.125: ohne Kurse kein leeres Gitter, sondern der Hinweis, was fehlt
  // 0.99: Kerzen (Eroeffnung/Hoch/Tief geladen) statt Linie; viele Kerzen -> breiter Chart zum Wischen, im Bild die letzten 90
  const kerzen = chartModell() !== "linie" && x.pk.length > 1 && x.pk.every((p) => p[2] > 0 && p[3] > 0 && p[4] > 0);
  const pk = bild ? tradeBildPunkte(x) : x.pk;
  // 0.118: im Bild nur Käufe/Verkäufe, die im gezeigten Ausschnitt liegen (sonst säßen sie falsch am linken Rand)
  const marken = bild && pk.length ? x.marken.filter((m) => m.tag >= pk[0][0] || m.tag.slice(0, 10) >= pk[0][0].slice(0, 10)) : x.marken;
  const hochs = kerzen ? pk.map((p) => p[3]) : pk.map((p) => p[1]), tiefs = kerzen ? pk.map((p) => p[4]) : pk.map((p) => p[1]);
  // 0.125: liegt der Knock-out weit weg, würde er die Kerzen zu einem Strich zusammendrücken -> nur als Schild am Rand (↓/↑)
  const nah = [...hochs, ...tiefs, ...marken.map((m) => m.v), ...x.linien.filter((l) => !l.fern).map((l) => l.v), ...(jetzt ? [jetzt] : [])].filter((v) => v > 0);
  const nLo = Math.min(...nah), nHi = Math.max(...nah), weit = (l) => l.fern && nah.length > 1 && nHi > nLo && (l.v < nLo - (nHi - nLo) || l.v > nHi + (nHi - nLo));
  const linien = x.linien.map((l) => weit(l) ? { ...l, rand: l.v < nLo ? "↓" : "↑" } : l);
  const alle = [...nah, ...linien.filter((l) => l.fern && !l.rand).map((l) => l.v)].filter((v) => v > 0);
  if (alle.length < 2) return "";
  const n = pk.length, PW = bild ? 360 : kerzen ? Math.max(236, n * 6) : 236, W = PW + (bild ? 132 : 104), H = bild ? 230 : 180;
  const mitVol = kerzen && pk.some((p) => p[5] > 0), VH = mitVol ? 26 : 0, AH = pk.length > 1 ? 13 : 0, HA = H + VH + AH;
  // 0.125: Hebel-Verlauf unter dem Chart, gleiche Zeitachse
  const hb = x.hebel && n > 1 ? pk.map((p) => { const h = hebelBei(p[1], x.hebel.K, x.hebel.long); return h ? Math.min(h, 200) : null; }) : [], mitHebel = hb.filter((h) => h).length > 1, HB = mitHebel ? 62 : 0, HT = HA + HB;
  const lo0 = Math.min(...alle), hi0 = Math.max(...alle), pad = (hi0 - lo0) * 0.08 || hi0 * 0.05;
  const lo = lo0 - pad, sp = hi0 - lo0 + 2 * pad, y = (v) => (H - 8 - (v - lo) / sp * (H - 16)).toFixed(1);
  const bw = kerzen ? Math.max(1, Math.min(8, PW / Math.max(n, 1) * 0.7)) : 0;
  const xi = (k) => (n > 1 ? bw / 2 + k / (n - 1) * (PW - bw) : PW / 2).toFixed(1);
  const xTag = (tag) => { let k = pk.findIndex((p) => p[0] >= tag); if (k < 0) k = n - 1; return xi(k); };
  const z = (v) => zu ? "•••" : bild ? tradeKursText(v, x.q.einheit) : fZahl.format(rund(v, v >= 1000 ? 0 : v >= 100 ? 1 : v >= 1 ? 2 : 4));
  const lab = [...linien, ...(bild && jetzt ? [{ t: "Jetzt", v: jetzt, f: "var(--akzent)" }] : [])].map((l) => ({ l, yy: l.rand === "↓" ? H - 6 : l.rand === "↑" ? 6 : +y(l.v) })).sort((a, b) => a.yy - b.yy);
  for (let k = 1; k < lab.length; k++) if (lab[k].yy - lab[k - 1].yy < 11) lab[k].yy = lab[k - 1].yy + 11;
  for (let k = lab.length - 1, grenze = H - 6; k >= 0; k--, grenze -= 11) { if (lab[k].yy > grenze) lab[k].yy = grenze; else break; }
  const intraday = pk.length > 0 && String(pk[0][0]).length > 10;
  const zeitText = (t) => intraday ? new Date(t + ":00Z").toLocaleString(LOC_DATUM(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : hebelTagKurz(t);
  const ortTag = (t) => intraday ? new Date(t + ":00Z").toLocaleDateString(LOC_DATUM()) : "";
  let verlauf = "";
  if (kerzen) {
    const vmax = Math.max(1, ...pk.map((p) => p[5] || 0)), schritt = Math.max(1, Math.ceil(64 / (PW / n)));
    verlauf = pk.map((p, k) => {
      const xx = xi(k), auf = p[1] >= p[2], fa = auf ? "var(--plus)" : "var(--minus)", nacht = p[6];
      const tag = intraday && k > 0 && ortTag(p[0]) !== ortTag(pk[k - 1][0]) ? `<line class="tagwechsel" x1="${xx}" x2="${xx}" y1="0" y2="${H + VH}" stroke="var(--leise)" stroke-width=".5" stroke-dasharray="2 3" opacity=".6"/>` : "";
      const koerper = `<rect class="${nacht ? "nachtkerze" : "tradekerze"}" x="${(+xx - bw / 2).toFixed(1)}" width="${bw.toFixed(1)}" y="${y(Math.max(p[1], p[2]))}" height="${Math.max(0.8, Math.abs(+y(p[1]) - +y(p[2]))).toFixed(1)}" ${nacht ? `fill="none" stroke="${fa}" stroke-width=".9"` : `fill="${fa}"`}/>`;
      const vol = mitVol && p[5] > 0 ? `<rect class="tradevolumen" x="${(+xx - bw / 2).toFixed(1)}" width="${bw.toFixed(1)}" y="${(H + VH - p[5] / vmax * (VH - 2)).toFixed(1)}" height="${(p[5] / vmax * (VH - 2)).toFixed(1)}" fill="${fa}" opacity=".35"/>` : "";
      const achse = k % schritt === (intraday ? schritt >> 1 : 0) && k < n - 2 ? `<text class="achse" x="${xx}" y="${HA - 2}" font-size="8" fill="var(--leise)" text-anchor="${k ? "middle" : "start"}">${zeitText(p[0])}</text>` : "";
      return `${tag}<line x1="${xx}" x2="${xx}" y1="${y(p[3])}" y2="${y(p[4])}" stroke="${fa}" stroke-width=".9"/>${koerper}${vol}${achse}`;
    }).join("");
  } else if (n > 1) {
    // 0.111: Linie in jedem Takt (15m/1h/4h/1D) mit Zeitachse
    const ix = [0, Math.round((n - 1) / 3), Math.round(2 * (n - 1) / 3)].filter((v, k, a) => a.indexOf(v) === k);
    verlauf = `<polyline class="tradelinie" points="${pk.map((p, k) => `${xi(k)},${y(p[1])}`).join(" ")}" fill="none" stroke="var(--akzent)" stroke-width="1.6"/>`
      + ix.map((k) => `<text class="achse" x="${xi(k)}" y="${HA - 2}" font-size="8" fill="var(--leise)" text-anchor="${k ? "middle" : "start"}">${zeitText(pk[k][0])}</text>`).join("");
  }
  const hebelPanel = () => {
    const w = hb.filter((h) => h), e1 = x.hebel.kauf, alleH = [...w, ...(e1 ? [e1] : []), ...(x.hebel.jetzt ? [Math.min(x.hebel.jetzt, 200)] : [])], mn = Math.min(...alleH), mx = Math.max(...alleH);
    // Skala nach dem Verlauf seit dem Einstieg: ein Ausschlag davor (Basiswert nahe am Basispreis) wird am Rand gekappt
    const abK = Math.max(0, pk.findIndex((p) => p[0] >= x.hebel.ab)), seitH = [...hb.slice(abK).filter((h) => h), ...(e1 ? [e1] : []), ...(x.hebel.jetzt ? [Math.min(x.hebel.jetzt, 200)] : [])];
    const a = Math.max(mn, Math.min(...seitH) * 0.7), o = Math.min(mx, Math.max(...seitH) * 1.4), s = o - a || o * 0.1 || 1;
    const top = HA + 15, unten = HT - 5, hy = (v) => +(unten - (Math.max(a, Math.min(v, o)) - a) / s * (unten - top)).toFixed(1), ht = (v) => zu ? "•••" : fPct.format(rund(v, v >= 10 ? 1 : 2)) + "×";
    const ab0 = pk.findIndex((p) => p[0] >= x.hebel.ab), ab = ab0 < 0 ? n - 1 : ab0;   // vor dem Kauf nur blass
    const zug = (von, bis) => { const t = []; let offen = []; for (let k = von; k <= bis; k++) { if (hb[k]) offen.push(`${xi(k)},${hy(hb[k])}`); else { if (offen.length > 1) t.push(offen); offen = []; } } if (offen.length > 1) t.push(offen); return t; };
    const pl = (t, op) => t.map((q) => `<polyline class="hebellinie" points="${q.join(" ")}" fill="none" stroke="var(--warn)" stroke-width="1.6" opacity="${op}"/>`).join("");
    const l2 = [...(e1 ? [[tr("Einstieg"), e1, "var(--text)"]] : []), ...(x.hebel.jetzt ? [[tr("Jetzt"), x.hebel.jetzt, "var(--warn)"]] : [])].map((q) => [...q, Math.max(top + 6, hy(q[1]))]).sort((q, r2) => q[3] - r2[3]);
    if (l2.length === 2 && l2[1][3] - l2[0][3] < 11) { const m = Math.max(top + 11.5, Math.min(unten - 5.5, (l2[0][3] + l2[1][3]) / 2)); l2[0][3] = m - 5.5; l2[1][3] = m + 5.5; }
    return `<g class="hebelverlauf"><line x1="0" x2="${PW}" y1="${HA + 2}" y2="${HA + 2}" stroke="var(--leise)" stroke-width=".5" opacity=".5"/>
      <text class="hebeltitel" x="${PW + 5}" y="${HA + 10}" font-size="9" font-weight="bold" fill="var(--leise)">${tr("Hebel")}</text>
      ${e1 ? `<line x1="0" x2="${PW}" y1="${hy(e1)}" y2="${hy(e1)}" stroke="var(--text)" stroke-width=".7" stroke-dasharray="2 3" opacity=".7"/>` : ""}
      ${pl(zug(0, ab), ".4")}${pl(zug(ab, n - 1), "1")}
      ${l2.map(([t, v, f, yy]) => `<text x="${PW + 5}" y="${(yy + 3.5).toFixed(1)}" font-size="9.5" fill="${f}">${t} ${ht(v)}</text>`).join("")}</g>`;
  };
  const svg = `<svg viewBox="0 0 ${W} ${HT}" ${bild && pk.length ? `data-von="${pk[0][0]}" data-bis="${pk.at(-1)[0]}" ` : ""}width="${bild || PW <= 236 ? "100%" : (W / 340 * 100).toFixed(1) + "%"}" class="tradechart${kerzen ? " mitkerzen" : ""}" data-trade-svg="${esc(id)}" data-lo="${lo}" data-sp="${sp}" data-h="${H}" data-ht="${HT}" data-w="${W}" data-pw="${PW}" role="img" aria-label="Mein Trade">
    <rect x="0" y="0" width="${PW}" height="${H}" fill="transparent"/>
    ${bild && !zu ? tradeStufen(lo0, hi0).map((v) => `<line x1="0" x2="${PW}" y1="${y(v)}" y2="${y(v)}" stroke="var(--leise)" stroke-width=".5" opacity=".35"/>`).join("") : ""}
    ${linien.filter((l) => !l.rand).map((l) => `<line x1="0" x2="${PW}" y1="${y(l.v)}" y2="${y(l.v)}" stroke="${l.f}" stroke-width="1.3" ${l.strich ? 'stroke-dasharray="4 3"' : ""}/>`).join("")}
    ${verlauf}
    ${chartZonenAn() && n > 1 ? kerzenMarkenSvg(kerzenMarken(pk, jetzt), { x: xi, y, x0: 0, x1: PW, lo, hi: lo + sp, kurs: z, fs: bild ? 8.5 : 8 }) : ""}
    ${n > 1 ? kiLinienSvg(kiLinienFuer(D.instrumente[id], x), { y, x1: PW, lo, hi: lo + sp, kurs: z, fs: bild ? 8.5 : 8 }) : ""}
    ${marken.filter((m) => m.v > 0).map((m) => { const cx = +(n > 1 ? xTag(m.tag) : PW / 2), cy = +y(m.v);
      return m.kauf ? `<path class="trademarke-kauf" d="M${cx - 5},${cy + 8} L${cx + 5},${cy + 8} L${cx},${cy} Z" fill="var(--plus)" stroke="var(--grund, #000)" stroke-width=".7"/>` : `<path class="trademarke-verkauf" d="M${cx - 5},${cy - 8} L${cx + 5},${cy - 8} L${cx},${cy} Z" fill="var(--minus)" stroke="var(--grund, #000)" stroke-width=".7"/>`; }).join("")}
    ${bild && !zu ? tradeStufen(lo0, hi0).map((v) => `<text class="preisachse" x="2" y="${(+y(v) - 2).toFixed(1)}" font-size="8.5" fill="var(--leise)" stroke="var(--grund)" stroke-width="2" paint-order="stroke">${tradeKursText(v, "", true)}</text>`).join("") : ""}
    ${bild && marken.length <= 4 ? marken.filter((m) => m.v > 0).map((m) => { const cx = +(n > 1 ? xTag(m.tag) : PW / 2), cy = +y(m.v);
      return `<text class="markendatum" x="${Math.max(16, Math.min(PW - 16, cx)).toFixed(1)}" y="${(m.kauf ? Math.min(H - 1, cy + 18) : Math.max(9, cy - 11)).toFixed(1)}" font-size="9" font-weight="bold" text-anchor="middle" fill="${m.kauf ? "var(--plus)" : "var(--minus)"}" stroke="var(--grund)" stroke-width="2.5" paint-order="stroke">${m.b.datum.slice(8, 10)}.${m.b.datum.slice(5, 7)}.</text>`; }).join("") : ""}
    ${jetzt ? `<circle cx="${PW}" cy="${y(jetzt)}" r="3.5" fill="var(--akzent)"/>` : ""}
    ${lab.map(({ l, yy }) => `<text x="${PW + 5}" y="${(yy + 3.5).toFixed(1)}" font-size="9.5" fill="${l.f}">${bild ? tr(l.t) : l.t} ${z(l.v)}${l.rand ? " " + l.rand : ""}</text>`).join("")}
    ${mitHebel ? hebelPanel() : ""}
  </svg>`;
  return !bild && PW > 236 ? `<div class="trade-scroll" data-trade-scroll="${esc(id)}">${svg}</div>` : svg;
}
// ------------------------------------------------------------ 0.98 (Wunsch 04.12., Check 06.12.): abgeschlossener Trade im Gewinn-Kalender als Chart
// Verkauf im Tagesdetail -> „📈 Chart“: die ganze Runde (Bestand von 0 bis wieder 0) mit ▲ Kauf / ▼ Verkauf.
// Mit Uhrzeit (TR-Export): Kerzen + Volumen ab 1 Std. vor dem Einstieg bis 1 Std. nach dem Ausstieg (5-Min.-Kerzen, solange Yahoo sie
// noch hat: 60 Tage). Ohne Uhrzeit: Tageskerzen, Kauf/Verkauf als Linie (Ø). Zeitfenster wählbar. Nur Rückblick, keine Prognose.
const GV_FENSTER = { trade: ["Trade ±1 Std.", 3600], tag: ["±1 Tag", 86400], woche: ["±1 Woche", 7 * 86400] };
function gvRunde(d, inst, nr) {
  const zt = (b) => b.zeit || b.datum + "T12:00:00Z";
  const alle = d.buchungen.filter((b) => b.instrument === inst && b.datum && ["kauf", "verkauf", "einbuchung", "ausbuchung"].includes(b.typ))
    .sort((a, b) => a.datum.localeCompare(b.datum) || (a.zeit && b.zeit ? a.zeit.localeCompare(b.zeit) : 0) || a.nr - b.nr);
  let st = 0, runde = [];
  for (const b of alle) {
    const n = +b.stueck || 0;
    if (b.typ === "kauf" || b.typ === "einbuchung") st += n; else st = Math.max(0, st - n);
    runde.push(b);
    if (st < 1e-9) { if (runde.some((x) => x.nr === nr)) return runde.filter((x) => x.typ === "kauf" || x.typ === "verkauf"); runde = []; st = 0; }
  }
  return runde.some((x) => x.nr === nr) ? runde.filter((x) => x.typ === "kauf" || x.typ === "verkauf") : [];
}
/** Zeitraum + Intervall für Yahoo: 5m/15m nur 60 Tage zurück, 60m 730 Tage, sonst Tageskerzen. */
function gvZeitraum(runde, fenster) {
  const mitZeit = runde.length && runde.every((b) => b.zeit);
  const ts = (b) => Math.floor(Date.parse(mitZeit ? b.zeit : b.datum + "T00:00:00Z") / 1000);
  const pad = (GV_FENSTER[fenster] || GV_FENSTER.trade)[1];
  let von = Math.min(...runde.map(ts)), bis = Math.max(...runde.map(ts));
  if (mitZeit) { von -= pad; bis += pad; } else { bis += 86400; if (fenster !== "trade") { von -= pad; bis += pad; } }
  const jetzt = Math.floor(Date.now() / 1000); bis = Math.min(bis, jetzt);
  const alter = (jetzt - von) / 86400, spanne = (bis - von) / 86400;
  const iv = alter <= 59 && spanne <= 2 ? "5m" : alter <= 59 && spanne <= 8 ? "15m" : alter <= 720 && spanne <= 60 ? "60m" : "1d";
  if (iv === "1d") { von -= 3 * 86400; bis = Math.min(jetzt, bis + 3 * 86400); }
  return { von, bis, iv, mitZeit, z: `p${von}-${bis}-${iv}` };
}
async function gvLaden(ticker, z) {
  const key = ticker + "|" + z;
  (ui.gvLaedt ||= {})[key] = true;
  const v = (await zeitraumHolen(ticker, z))?.chart?.result?.[0];
  const q = v?.indicators?.quote?.[0] || {}, ts = v?.timestamp || [];
  const k = ts.map((t, n) => [t, q.open?.[n], q.high?.[n], q.low?.[n], q.close?.[n], q.volume?.[n] || 0]).filter((x) => x[4] != null && x[1] != null);
  (ui.gvVerlauf ||= {})[key] = k.length ? k : "leer";
  zeichnen();
}
function gvKerzenSvg(k, f, marken, linien) {
  const zu = verstecktAuch("kurse"), W = 340, PW = 250, H = 200, VH = 34, KH = H - VH - 6;
  const werte = [...k.flatMap((x) => [x[2] * f, x[3] * f]), ...marken.map((m) => m.v), ...linien.map((l) => l.v)].filter((v) => v > 0);
  if (werte.length < 2) return "";
  const lo0 = Math.min(...werte), hi0 = Math.max(...werte), pad = (hi0 - lo0) * 0.08 || hi0 * 0.02, lo = lo0 - pad, sp = hi0 - lo0 + 2 * pad;
  const y = (v) => (KH - 4 - (v - lo) / sp * (KH - 8)).toFixed(1), n = k.length, bw = Math.max(1, Math.min(8, PW / Math.max(n, 1) * 0.7));
  const x = (j) => (n > 1 ? j / (n - 1) * (PW - bw) + bw / 2 : PW / 2);
  const xZeit = (t) => { let j = k.findIndex((c) => c[0] >= t); if (j < 0) j = n - 1; if (j > 0 && Math.abs(k[j - 1][0] - t) < Math.abs(k[j][0] - t)) j--; return x(j); };
  const vmax = Math.max(1, ...k.map((c) => c[5] || 0));
  const z = (v) => zu ? "•••" : fZahl.format(rund(v, v >= 1000 ? 0 : v >= 100 ? 1 : v >= 1 ? 2 : 4));
  const kerzen = k.map((c, j) => { const o = c[1] * f, h = c[2] * f, l = c[3] * f, cl = c[4] * f, auf = cl >= o, fa = auf ? "var(--plus)" : "var(--minus)", xx = x(j).toFixed(1);
    return `<line x1="${xx}" x2="${xx}" y1="${y(h)}" y2="${y(l)}" stroke="${fa}" stroke-width="1"/><rect class="gvkerze" x="${(x(j) - bw / 2).toFixed(1)}" y="${y(Math.max(o, cl))}" width="${bw.toFixed(1)}" height="${Math.max(1, Math.abs(+y(o) - +y(cl))).toFixed(1)}" fill="${fa}"/>`
      + `<rect class="gvvolumen" x="${(x(j) - bw / 2).toFixed(1)}" y="${(H - (c[5] || 0) / vmax * VH).toFixed(1)}" width="${bw.toFixed(1)}" height="${((c[5] || 0) / vmax * VH).toFixed(1)}" fill="var(--text)" opacity="0.25"/>`; }).join("");
  const lab = linien.map((l) => ({ l, yy: +y(l.v) })).sort((a, b) => a.yy - b.yy);
  for (let j = 1; j < lab.length; j++) if (lab[j].yy - lab[j - 1].yy < 11) lab[j].yy = lab[j - 1].yy + 11;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="tradechart gvchart" role="img" aria-label="Trade-Chart">
    ${linien.map((l) => `<line x1="0" x2="${PW}" y1="${y(l.v)}" y2="${y(l.v)}" stroke="${l.f}" stroke-width="1.2" stroke-dasharray="4 3"/>`).join("")}
    ${kerzen}
    ${marken.filter((m) => m.v > 0 && m.t).map((m) => { const cx = xZeit(m.t), cy = +y(m.v);
      return m.kauf ? `<path class="gvmarke-kauf" d="M${cx - 6},${cy + 10} L${cx + 6},${cy + 10} L${cx},${cy} Z" fill="var(--plus)" stroke="var(--bg, #000)" stroke-width="0.8"/>`
                    : `<path class="gvmarke-verkauf" d="M${cx - 6},${cy - 10} L${cx + 6},${cy - 10} L${cx},${cy} Z" fill="var(--minus)" stroke="var(--bg, #000)" stroke-width="0.8"/>`; }).join("")}
    ${lab.map(({ l, yy }) => `<text x="${PW + 5}" y="${(yy + 3.5).toFixed(1)}" font-size="9.5" fill="${l.f}">${l.t} ${z(l.v)}</text>`).join("")}
  </svg>`;
}
function gvTradeKarte(tag, liste) {
  const v = ui.gvChart && liste.find((x) => `${x.did}|${x.inst}|${x.nr}` === ui.gvChart);
  if (!v) return "";
  const d = S.depots[v.did], i = d?.instrumente?.[v.inst];
  if (!d || !i) return "";
  const runde = gvRunde(d, v.inst, v.nr);
  if (!runde.length) return "";
  const fenster = GV_FENSTER[ui.gvFenster] ? ui.gvFenster : "trade";
  const q = tradeQuelle(i), zr = gvZeitraum(runde, fenster), key = q.ticker + "|" + zr.z, k = ui.gvVerlauf?.[key];
  if (APP && q.ticker && !k && !ui.gvLaedt?.[key]) setTimeout(() => gvLaden(q.ticker, zr.z), 0);
  const kaeufe = runde.filter((b) => b.typ === "kauf"), verk = runde.filter((b) => b.typ === "verkauf");
  const schnitt = (l) => { const st = l.reduce((a, b) => a + (+b.stueck || 0), 0); return st > 0 ? l.reduce((a, b) => a + (+b.stueck || 0) * (+b.kurs || 0), 0) / st : null; };
  const kerzen = Array.isArray(k) ? k : [];
  const wertBei = (t) => { let w = null; for (const c of kerzen) { if (c[0] <= t) w = c[4] * q.f; else break; } return w ?? (kerzen[0] ? kerzen[0][4] * q.f : null); };
  const tsB = (b) => b.zeit ? Date.parse(b.zeit) / 1000 : null;
  const marken = zr.mitZeit ? runde.map((b) => ({ kauf: b.typ === "kauf", t: tsB(b), v: q.basis ? wertBei(tsB(b)) : +b.kurs })) : [];
  const linien = [];
  if (!zr.mitZeit && !q.basis) {
    const ek = schnitt(kaeufe), vk = schnitt(verk);
    if (ek) linien.push({ t: "▲ Kauf Ø", v: ek, f: "var(--plus)" });
    if (vk) linien.push({ t: "▼ Verkauf Ø", v: vk, f: "var(--minus)" });
  }
  const svg = kerzen.length > 1 ? gvKerzenSvg(kerzen, q.f, marken, linien) : "";
  const erst = runde[0], letzt = runde[runde.length - 1];
  const dauerMin = zr.mitZeit ? Math.round((Date.parse(letzt.zeit) - Date.parse(erst.zeit)) / 60000) : null;
  const dauer = dauerMin == null ? `${datumKurz(erst.datum)} – ${datumKurz(letzt.datum)}` : dauerMin < 120 ? `${dauerMin} Min.` : dauerMin < 2880 ? `${fZahl.format(rund(dauerMin / 60, 1))} Std.` : `${Math.round(dauerMin / 1440)} Tage`;
  const ivText = { "5m": "5-Min.-Kerzen", "15m": "15-Min.-Kerzen", "60m": "Stundenkerzen", "1d": "Tageskerzen" }[zr.iv];
  const uhr = (b) => b.zeit ? new Date(b.zeit).toLocaleTimeString(LOC_DATUM(), { hour: "2-digit", minute: "2-digit" }) : "";
  const kz = (x) => x == null ? "–" : verstecktAuch("kurse") ? "•••" : fZahl.format(rund(x, x >= 100 ? 2 : 4)) + " €";
  return `<div class="gvtrade karte" id="gv-trade" style="margin-top:10px">
      <b>📈 ${esc(i.name || v.name)}</b> <small>– ganzer Trade</small>
      <div class="reiter zeitraum" style="margin:6px 0">${Object.entries(GV_FENSTER).map(([f, [t]]) => `<button type="button" data-gvfenster="${f}" class="${f === fenster ? "aktiv" : ""}">${t}</button>`).join("")}</div>
      ${svg || `<p class="klein">${!q.ticker ? "Für den Chart fehlt der Ticker – in der Position „Kurse & Daten aktualisieren“." : k === "leer" ? "Für diesen Zeitraum liefert die Kursquelle keine Kerzen." : APP ? "Kerzen werden geladen …" : "Kerzen gibt es nur in der App mit Internet."}</p>`}
      ${svg ? `<p class="klein" style="margin:2px 0 0"><span>${ivText}</span>${q.basis ? " · <span>Basiswert</span>" : ""} · <span>${zr.mitZeit ? "▲ Kauf · ▼ Verkauf zur Uhrzeit" : "ohne Uhrzeit: Kauf/Verkauf als Linie (Ø)"}</span></p>` : ""}
      <div class="kennzahlen">
        <div><small>Einstieg Ø</small><b>${kz(schnitt(kaeufe))}</b><small>${esc(datumKurz(erst.datum))} ${uhr(erst)}</small></div>
        <div><small>Ausstieg Ø</small><b>${kz(schnitt(verk))}</b><small>${esc(datumKurz(letzt.datum))} ${uhr(letzt)}</small></div>
        <div><small>Dauer</small><b>${dauer}</b><small>${anzahl(kaeufe.length, "Kauf", "Käufe")} · ${anzahl(verk.length, "Verkauf", "Verkäufe")}</small></div>
      </div>
      <p class="klein" style="margin:4px 0 0">${zr.mitZeit ? "" : "Uhrzeiten kennt die App nur aus dem Trade-Republic-Export – einmal neu einlesen trägt sie nach. "}Nur Rückblick zum Lernen, keine Prognose, keine Anlageberatung.</p>
    </div>`;
}

function tradeKerzenArt({ kerze, pk, z, r }) {
  return tradeIntraday(kerze) ? { "15m": "15-Min.-Kerzen", "1h": "Stundenkerzen", "4h": "4-Std.-Kerzen" }[kerze] + " (mit vor- und nachbörslich)"
    : kerze === "1d" && pk.every((p) => p[2] > 0) ? (z === "5j" ? "Wochenkerzen" : "Tageskerzen") : r.art;
}
function tradeChartKarte(p, i, id) {
  if (!p) return "";
  const x = tradeDaten(p, i, id), { q, z, r, jetzt, kerze } = x, key = tradeSchluessel(q.ticker, z, kerze), intra = tradeIntraday(kerze);
  usTickerAnstoss(i); derivatAnstoss(i, id);
  const nacht = intra ? nachtZiel(i, q) : null;
  if (APP && q.ticker && tradeNeuLaden(ui.tradeVerlauf?.[key], key, z, kerze) && !ui.tradeLaedt?.[key]) setTimeout(() => tradeLaden(q.ticker, z, kerze, nacht), 0);
  const fehlt = tradeFehlschlag(ui.tradeVerlauf?.[key]);
  const svg = tradeSvg(x, id), zu = verstecktAuch("kurse");
  // 0.99: Wischposition des breiten Kerzen-Charts halten (sonst springt er bei jedem Neuzeichnen)
  if (svg.startsWith('<div class="trade-scroll"')) setTimeout(() => { const el = document.querySelector(`[data-trade-scroll="${CSS.escape(id)}"]`);
    if (el && !el.dataset.gesetzt) { el.dataset.gesetzt = 1; const w = ui.tradeScroll?.[id + "|" + key]; el.scrollLeft = w == null ? el.scrollWidth : w; } }, 0);
  const nNacht = x.pk.filter((p) => p[6]).length;
  const kz = (v) => v == null || !(v > 0) ? "–" : zu ? "•••" : fZahl.format(rund(v, v >= 100 ? 2 : 4)) + (q.einheit ? " " + q.einheit : "");
  const abst = (v) => jetzt > 0 && v > 0 ? pct((v / jetzt - 1) * 100) : "–";
  const plan = i.ausstieg || [], t = ui.tradeTipp?.id === id ? ui.tradeTipp : null;
  const bei = (v) => tradeBeiKurs(p, i, v);
  const erst = x.buch.find((b) => b.typ === "kauf");
  const seit0 = x.hebel?.einstieg || x.marken[0]?.v, seit = erst && jetzt > 0 && seit0 > 0 ? (jetzt / seit0 - 1) * 100 : null;
  const hoch = x.pk.length ? Math.max(...x.pk.map((p) => p[3] > 0 ? p[3] : p[1])) : null, tief = x.pk.length ? Math.min(...x.pk.map((p) => p[4] > 0 ? p[4] : p[1])) : null;
  const zeile = (a) => { const k = TRADE_ARTEN[a.art], g = bei(a.kurs);
    return `<tr><td>${k[0]} <span>${k[1]}</span></td><td>${kz(a.kurs)}<br><small>${abst(a.kurs)}</small></td>
      <td class="${vz(g?.gv)}-t">${g ? eurVz(g.gv) + "<br><small>" + pct(g.gvPct) + "</small>" : "–"}${g?.ko ? '<br><small class="minus-t">💥 Knock-out</small>' : ""}</td>
      <td>${a.alarm && alarme().some((al) => al.id === a.alarm) ? `<span title="Alarm gesetzt">🔔</span>` : `<button class="knopf klein" type="button" data-trade-alarm="${esc(a.id)}" data-trade-id="${esc(id)}">🔔</button>`}
      <button class="knopf klein" type="button" data-trade-weg="${esc(a.id)}" data-trade-id="${esc(id)}" aria-label="Linie löschen">✕</button></td></tr>`; };
  const st = plan.find((a) => a.art === "stop"), zi = plan.find((a) => a.art === "ziel");
  const crv = st && zi && jetzt > 0 && Math.abs(jetzt - st.kurs) > 0 ? (zi.kurs - jetzt) / (jetzt - st.kurs) : null;
  const tg = t ? bei(t.kurs) : null;
  return `<h2>📍 Mein Trade</h2>
    <section class="karte" id="trade-karte">
      ${chartModellKnoepfe()}${chartZonenKnopf()}
      <div class="reiter zeitraum trade-kerzen" style="margin:0 0 4px">⏱️ ${Object.entries(TRADE_KERZEN).map(([k, [t]]) => `<button type="button" data-trade-k="${k}" data-trade-id="${esc(id)}" class="${kerze === k ? "aktiv" : ""}">${t}</button>`).join("")}</div>
      <div class="reiter zeitraum" style="margin:0 0 6px">${(intra ? TRADE_KERZEN[kerze][3] : TRADE_ZEITRAEUME).map((k) => `<button type="button" data-trade-z="${k}" data-trade-id="${esc(id)}" class="${z === k ? "aktiv" : ""}">${tradeZLabel(k)}</button>`).join("")}</div>
      ${svg || `<p class="klein">${!q.ticker ? (q.basis ? "Der Basiswert wird gesucht … Bleibt der Chart leer: unten bei „🎯 Hebelprodukt“ das Kürzel des Basiswerts eintragen (z. B. SPCX für SpaceX)." : "Noch keine Kurse – „Kurse & Daten aktualisieren“.")
        : (intra || q.basis) && fehlt ? "Kerzen konnten nicht geladen werden (keine Verbindung?). Neuer Versuch in 30 Sekunden oder „🔄 Neu laden“."
        : intra && r.leer ? "Für diesen Zeitraum liefert die Kursquelle keine Kerzen. 15-Min.-Kerzen gibt es nur für die letzten 60 Tage, Stundenkerzen für etwa 2 Jahre."
        : r.leer ? "Zu diesem Kürzel liefert die Kursquelle keine Kurse. Bitte unten bei „🎯 Hebelprodukt“ das Kürzel des Basiswerts prüfen."
        : intra && !APP ? "Kerzen gibt es nur in der App mit Internet." : q.basis || intra ? "Kerzen werden geladen …" : "Noch keine Kurse – „Kurse & Daten aktualisieren“."}</p>`}
      ${svg ? `<p class="klein" style="margin:2px 0 0"><span>${q.basis ? "Basiswert" : "Kurs"}</span>${chartModell() === "linie" ? " · <span>📈 Linie aus den Schlusskursen</span>" : ""}${ui.tradeStand?.[key] ? ` · <span>Stand ${chartUhr(ui.tradeStand[key])}</span>` : ""} · <span>${tradeKerzenArt(x)}</span>${nNacht ? ` · <span>hohl = Nachtsitzung Nasdaq (ohne Volumen)</span>` : ""} · <span>▲ Kauf · ▼ Verkauf · Chart antippen = eigene Linie setzen</span></p>${kerzenMarkenText(kerzenMarken(x.pk, jetzt), x.pk, kz)}` : ""}
      ${(q.basis ? nasdaqSymbol({ art: "Aktie" }, q.ticker) : nasdaqSymbol(i, q.ticker) || (i.usTicker && nasdaqSymbol(i, i.usTicker))) ? usZeitenZeile() : ""}
      ${fehlt ? `<p class="klein" style="margin:4px 0 0">${intra ? "" : "<span>Tageskerzen konnten nicht geladen werden – gezeigt werden gespeicherte Kurse.</span> "}<button class="knopf klein" type="button" data-trade-neu="${esc(key)}">🔄 Neu laden</button></p>` : ""}
      <div class="kennzahlen">
        ${erst ? `<div><small>Erster Kauf</small><b>${esc(datumKurz(erst.datum))}</b></div>` : ""}
        ${seit != null ? `<div><small>${q.basis ? "Basiswert seit Kauf" : "Kurs seit Kauf"}</small><b class="${vz(seit)}-t">${pct(seit)}</b></div>` : ""}
        ${x.hebel?.einstieg ? `<div><small>Einstieg im Basiswert</small><b>${kz(x.hebel.einstieg)}</b><small>${abst(x.hebel.einstieg)}</small></div>` : ""}
        ${x.hebel ? `<div><small>Basispreis</small><b>${kz(x.hebel.K)}</b><small>${abst(x.hebel.K)}</small></div>` : ""}
        ${x.hebel?.kauf && x.hebel.jetzt ? `<div><small>Hebel: Einstieg → jetzt</small><b>${zu ? "•••" : fPct.format(rund(x.hebel.kauf, 2)) + "× → " + fPct.format(rund(x.hebel.jetzt, 2)) + "×"}</b></div>` : ""}
        ${hoch ? `<div><small>Hoch im Zeitraum</small><b>${kz(hoch)}</b><small>${abst(hoch)}</small></div>` : ""}
        ${tief ? `<div><small>Tief im Zeitraum</small><b>${kz(tief)}</b><small>${abst(tief)}</small></div>` : ""}
        ${crv != null ? `<div><small>Chance : Risiko</small><b>${crv > 0 ? fPct.format(rund(crv, 2)) + " : 1" : "–"}</b><small>Ziel ÷ Stop ab jetzt</small></div>` : ""}
      </div>
      ${t ? `<div class="be-karte trade-neu" style="margin-top:8px">
        <label>Neue Linie bei (${esc(q.einheit || "€")})<input data-trade-kurs="${esc(id)}" inputmode="decimal" value="${zu ? "" : String(rund(t.kurs, t.kurs >= 100 ? 2 : 4)).replace(".", ",")}"></label>
        ${tg ? `<p class="klein" style="margin:4px 0"><span>Bei diesem Kurs:</span> <b class="${vz(tg.gv)}-t">${eurVz(tg.gv)}</b> <span class="${vz(tg.gvPct)}-t">${pct(tg.gvPct)}</span>${tg.C2 != null ? ` · <span>Zertifikat rechnerisch</span> ${kursE(tg.C2)}` : ""}${tg.ko ? ' · <b class="minus-t">💥 jenseits Knock-out</b>' : ""}</p>` : ""}
        <div class="knoepfe">${Object.entries(TRADE_ARTEN).map(([k, [s, n]]) => `<button class="knopf" type="button" data-trade-setzen="${k}" data-trade-id="${esc(id)}">${s} ${n}</button>`).join("")}
          <button class="knopf" type="button" data-trade-abbruch="${esc(id)}">Abbrechen</button></div></div>` : ""}
      ${plan.length ? `<table class="tabelle trade-plan" style="margin-top:8px"><tbody>${plan.map(zeile).join("")}</tbody></table>` : `<p class="klein" style="margin:6px 0 0">Tippe in den Chart, um eigene Ausstiegspunkte (Ziel, Teilverkauf, Stop) zu setzen – mit Gewinn/Verlust bei diesem Kurs.</p>`}
      <div class="knoepfe" style="margin-top:8px">
        ${plan.some((a) => !(a.alarm && alarme().some((al) => al.id === a.alarm))) ? `<button class="knopf" type="button" data-trade-alle="${esc(id)}">🔔 Alle als Alarm speichern</button>` : ""}
        ${svg ? `<button class="knopf" type="button" data-trade-bild="${esc(id)}">📷 Als Bild teilen</button>` : ""}
        ${plan.length ? `<button class="knopf" type="button" data-trade-text="${esc(id)}">📤 Plan teilen</button>` : ""}
      </div>
      ${q.basis ? `<p class="klein" style="margin:6px 0 0">Linien und Alarme beziehen sich auf den Basiswert – der Hintergrund prüft ihn über seinen Kurs, umgerechnet in Euro. Zertifikatswert rechnerisch, ohne Aufgeld und Finanzierungskosten.</p>` : ""}
      ${svg && x.hebel ? `<p class="klein" style="margin:4px 0 0">Einstieg und Hebel sind aus deinem Kaufpreis und dem Basispreis gerechnet, ohne Aufgeld. Steigt der Abstand zum Basispreis, sinkt der Hebel.</p>` : ""}
      ${svg ? kiChartKarte(i, x, id, kz) : ""}
      <p class="klein" style="margin:4px 0 0">Nur deine eigenen Marken, keine Prognose, keine Anlageberatung.</p>
    </section>`;
}
// ------------------------------------------------------------ 0.121 (HA-Wünsche): automatische Linien, Doppel-Top/-Boden, Liquidationszonen, Gesamtrisiko
// Linien: Wendepunkte der gezeigten Kerzen (höchstes Hoch / tiefstes Tief in ihrer Umgebung). Liegen mindestens zwei nah beieinander
// (Abstand nach der üblichen Kerzengröße), bilden sie eine Zone. Gezeigt werden höchstens zwei unter und zwei über dem Kurs. Keine Prognose.
const chartZonenAn = () => S.einstellungen?.chartZonen !== false;
const chartZonenKnopf = () => `<div class="reiter zeitraum" style="margin:0 0 4px"><button type="button" data-chart-zonen="1" class="${chartZonenAn() ? "aktiv" : ""}" aria-pressed="${chartZonenAn()}">📐 Linien &amp; Muster</button></div>`;
function kerzenMarken(P, kurs) {
  const n = P?.length || 0; if (n < 25) return null;
  const c = P.map((p) => +p[1]), h = P.map((p) => p[3] > 0 ? +p[3] : +p[1]), l = P.map((p) => p[4] > 0 ? +p[4] : +p[1]);
  if (c.some((v) => !(v > 0))) return null;
  const jetzt = kurs > 0 ? +kurs : c[n - 1];
  let sp = 0; for (let k = 1; k < n; k++) sp += Math.max(h[k], c[k - 1]) - Math.min(l[k], c[k - 1]);
  sp /= n - 1; if (!(sp > 0)) return null;
  const w = Math.min(5, Math.max(2, Math.round(n / 40)));
  const wende = (a) => { const aus = []; for (let k = w; k < n - w; k++) { let ok = true; for (let j = k - w; j <= k + w && ok; j++) if (j !== k && (a[j] > a[k] || (j < k && a[j] === a[k]))) ok = false; if (ok) aus.push(k); } return aus; };
  const hi = wende(h), lo = wende(l.map((v) => -v)), tol = Math.min(Math.max(0.75 * sp, 0.003 * jetzt), 0.03 * jetzt), zonen = [];
  for (const v of [...hi.map((k) => h[k]), ...lo.map((k) => l[k])].sort((a, b) => a - b)) {
    const z = zonen.at(-1);
    if (z && v - z.mittel <= tol) { z.werte.push(v); z.mittel = z.werte.reduce((a, b) => a + b, 0) / z.werte.length; } else zonen.push({ werte: [v], mittel: v });
  }
  const gut = zonen.filter((z) => z.werte.length >= 2).map((z) => ({ kurs: z.mittel, von: z.werte[0], bis: z.werte.at(-1), mal: z.werte.length }));
  return { unter: gut.filter((z) => z.kurs < jetzt).sort((a, b) => b.kurs - a.kurs).slice(0, 2), ueber: gut.filter((z) => z.kurs >= jetzt).sort((a, b) => a.kurs - b.kurs).slice(0, 2),
    muster: [doppelMuster(h, l, c, hi, sp, 1), doppelMuster(l.map((v) => -v), h.map((v) => -v), c.map((v) => -v), lo, sp, -1)].filter(Boolean).sort((a, b) => b.b - a.b)[0] || null };
}
/** Doppel-Top (vz 1) bzw. gespiegelt Doppel-Boden (vz -1): zwei fast gleich hohe Hochs, deutliches Tal dazwischen, vorher Anstieg von unten,
 *  danach kein neues Hoch. Bestätigt erst, wenn eine Kerze unter der Nackenlinie (= Tal) schließt. */
function doppelMuster(h, l, c, hochs, sp, vz) {
  const n = h.length, abst = Math.max(5, Math.round(n * 0.06)), max = (a, v, b) => { let m = -Infinity; for (let k = v; k < b; k++) if (a[k] > m) m = a[k]; return m; };
  for (let y = hochs.length - 1; y > 0; y--) {
    const b = hochs[y]; if (b < n * 0.5) break;
    let best = null;
    for (let x = y - 1; x >= 0; x--) {
      const a = hochs[x]; if (b - a < abst) continue;
      const top = Math.max(h[a], h[b]), diff = Math.abs(h[a] - h[b]); if (diff > 0.8 * sp) continue;
      if (max(h, a + 1, b) > top || max(h, b + 1, n) > top + 0.4 * sp) continue;
      let t = a + 1; for (let k = a + 1; k < b; k++) if (l[k] < l[t]) t = k;
      const tiefe = Math.min(h[a], h[b]) - l[t]; if (tiefe < 3 * sp || tiefe < 4 * diff) continue;
      let vor = Infinity; for (let k = Math.max(0, a - (b - a)); k < a; k++) if (l[k] < vor) vor = l[k];
      if (!(vor <= l[t] + 0.25 * tiefe)) continue;
      if (!best || tiefe > best.tiefe) best = { art: vz > 0 ? "top" : "boden", a, b, t, ka: h[a] * vz, kb: h[b] * vz, nacken: l[t] * vz, tiefe, bestaetigt: c.slice(b + 1).some((v) => v < l[t]), zurueck: c[n - 1] >= l[t] };
    }
    if (best) return best;
  }
  return null;
}
/** Zeichnet Zonen und Muster in einen Chart: o = { x(i), y(v), x0, x1, lo, hi, kurs(v), fs, nach(index im Chart) } */
function kerzenMarkenSvg(m, o) {
  if (!m) return "";
  const drin = (v) => v >= o.lo && v <= o.hi, schrift = (x, y, t, f, a = "end") => `<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" font-size="${o.fs || 7.5}" fill="${f}" text-anchor="${a}" stroke="var(--grund)" stroke-width="2" paint-order="stroke">${t}</text>`;
  const zone = (z, f, k) => { if (!drin(z.kurs)) return "";
    const y1 = +o.y(Math.min(z.bis, o.hi)), y2 = +o.y(Math.max(z.von, o.lo)), hoehe = Math.max(2, y2 - y1), ym = +o.y(z.kurs);
    return `<g class="auto-zone" data-kurs="${rund(z.kurs, 6)}"><rect x="${o.x0}" width="${(o.x1 - o.x0).toFixed(1)}" y="${((y1 + y2 - hoehe) / 2).toFixed(1)}" height="${hoehe.toFixed(1)}" fill="${f}" opacity=".16"/><line x1="${o.x0}" x2="${o.x1}" y1="${ym.toFixed(1)}" y2="${ym.toFixed(1)}" stroke="${f}" stroke-width=".9" stroke-dasharray="6 3" opacity=".8"/>${schrift(o.x1 - 4, ym - 2.5, `${k} ${o.kurs(z.kurs)}`, f)}</g>`; };
  const u = m.muster, f = u && (u.art === "top" ? "var(--minus)" : "var(--plus)"), vz = u?.art === "top" ? -1 : 1;
  const bild = u && [u.ka, u.kb, u.nacken].every(drin) ? `<g class="auto-muster" data-art="${u.art}"><polyline points="${[[u.a, u.ka], [u.t, u.nacken], [u.b, u.kb]].map(([i, v]) => `${(+o.x(i)).toFixed(1)},${(+o.y(v)).toFixed(1)}`).join(" ")}" fill="none" stroke="${f}" stroke-width="1.5" opacity=".9"/>
    <line x1="${(+o.x(u.a)).toFixed(1)}" x2="${o.x1}" y1="${(+o.y(u.nacken)).toFixed(1)}" y2="${(+o.y(u.nacken)).toFixed(1)}" stroke="${f}" stroke-width="1" stroke-dasharray="2 2"/>
    ${[[u.a, u.ka, 1], [u.b, u.kb, 2]].map(([i, v, k]) => `<circle cx="${(+o.x(i)).toFixed(1)}" cy="${(+o.y(v)).toFixed(1)}" r="2.6" fill="${f}"/>${schrift(o.x(i), +o.y(v) + (vz < 0 ? -5 : 11), k, f, "middle")}`).join("")}</g>` : "";
  return m.unter.map((z) => zone(z, "var(--plus)", "U")).join("") + m.ueber.map((z) => zone(z, "var(--minus)", "W")).join("") + bild;
}
/** Text unter dem Chart – P für die Daten der beiden Wendepunkte. */
function kerzenMarkenText(m, P, kz) {
  if (!chartZonenAn()) return "";
  if (!m) return `<p class="klein auto-text" style="margin:4px 0 0">📐 Für automatische Linien braucht es mindestens 25 Kerzen.</p>`;
  const z = (w, l) => l.map((x) => `<span>${w}</span> <b>${kz(x.kurs)}</b> <span>(${x.mal}× berührt)</span>`), alle = [...z("Widerstand", [...m.ueber].reverse()), ...z("Unterstützung", m.unter)], u = m.muster;
  const tag = (i) => hebelTagKurz(P[i][0]).slice(0, 6);
  return `<div class="klein auto-text" style="margin:4px 0 0">${alle.length ? alle.join(" · ") : "<span>📐 Keine Zone mit mindestens zwei Berührungen in diesem Zeitraum.</span>"}
    ${u ? `<br><b>${u.art === "top" ? "Doppel-Top" : "Doppel-Boden"}</b> <span>${u.bestaetigt ? "bestätigt" : "möglich, noch nicht bestätigt"}</span> <span>(${tag(u.a)} und ${tag(u.b)})</span> ${u.bestaetigt && u.zurueck ? `· <span class="warn-t">${u.art === "top" ? "Kurs ist aber wieder über der Nackenlinie" : "Kurs ist aber wieder unter der Nackenlinie"}</span> ` : ""}· <span>Nackenlinie</span> <b>${kz(u.nacken)}</b> · <span>${u.bestaetigt ? (u.art === "top" ? "eine Kerze hat darunter geschlossen" : "eine Kerze hat darüber geschlossen") : (u.art === "top" ? "erst ein Schlusskurs darunter bestätigt es" : "erst ein Schlusskurs darüber bestätigt es")}</span>` : ""}
    <br><span>📐 Automatisch aus den gezeigten Kerzen gerechnet (U = Unterstützung, W = Widerstand). Keine Prognose.</span></div>`;
}
document.addEventListener("click", (ev) => {
  if (ev.target.closest?.("[data-chart-zonen]")) { const an = !chartZonenAn(); (S.einstellungen ||= {}).chartZonen = an; sichern(); notizEntwurfMerken(); return zeichnen(); }
  const k = ev.target.closest?.("[data-hebel-kerze]");
  if (k) { const r = hebelChartZiel(k.dataset.zeitraumZiel); r.kerze = k.dataset.hebelKerze; notizEntwurfMerken(); return zeichnen(); }
  if (ev.target.closest?.("[data-liq-chart]")) { const r = ui.rechner ||= {}; r.liqChart = !r.liqChart; return zeichnen(); }
});
/** Offene Notiz: Getipptes behalten, wenn der Chart neu gezeichnet wird. */
function notizEntwurfMerken() {
  const f = document.querySelector("#notiz-form"); if (!f || !ui.notiz) return;
  ui.notiz.entwurf = { ...(ui.notiz.entwurf || {}), titel: f.elements.titel?.value, text: f.elements.text?.value };
}
/** Wohin gehört die Zeitraum-/Kerzen-Wahl: Hebel-Rechner, Positionsgröße oder nur die Ansicht einer Notiz (die Notiz selbst bleibt unverändert). */
function hebelChartZiel(ziel) { return ziel === "posgr" ? (ui.posgr ||= {}) : ziel === "notiz" ? (ui.notizChart ||= {}) : (ui.rechner ||= {}); }
const notizRechner = (n) => ({ ...n.rechner, ...(ui.notizChart && ui.notizChartId === (n.id || "neu") ? ui.notizChart : (ui.notizChartId = n.id || "neu", ui.notizChart = {})) });

// ---- Liquidationszonen: wo würden Perps liquidiert, die JETZT mit dem Hebel H eröffnet werden? Gleiche Formel wie der Knock-out im Rechner.
function hebelLiquidation(E, H, m, f, long) { const d = (1 / H - 2 * f - m) / (long ? 1 - f - m : 1 + f + m); return d > 0 ? E * (long ? 1 - d : 1 + d) : null; }
const LIQ_HEBEL = [3, 5, 10, 20, 25, 40, 50, 75, 100, 200];
function liqZonen(x, r) {
  const br = hebelBroker(r);
  if (!x || x.nurKurs || x.option || x.spot || x.produkt || !/^Perp|^Eigene/.test(br.name)) return null;
  const j = hebelJetzt(r), E = j > 0 ? j : x.E, max = br.max || x.hl?.max || (br.key === "bitunix" ? 200 : 100), m = x.wartung / 100, f = x.gebuehr / 100;
  const zeilen = LIQ_HEBEL.filter((H) => H <= max).map((H) => ({ H, long: hebelLiquidation(E, H, m, f, true), short: hebelLiquidation(E, H, m, f, false) })).filter((z) => z.long > 0 && z.short > 0);
  return zeilen.length ? { E, zeilen, jetzt: j > 0 } : null;
}
function liqKarte(x, r) {
  const l = liqZonen(x, r); if (!l) return "";
  const z = (v) => `${hebelKurzV(v)}<br><small>${pct((v / l.E - 1) * 100)}</small>`;
  return `<details class="legende liq-karte" style="max-height:none" ${r.liqChart ? "open" : ""}><summary>💥 Liquidationszonen je Hebel</summary>
    <p class="klein" style="margin:4px 0"><span>${l.jetzt ? "Gerechnet ab dem Kurs jetzt:" : "Gerechnet ab deinem Einstieg:"}</span> <b>${hebelKurzV(l.E)}</b></p>
    <table class="tabelle"><tr><th>Hebel</th><th>Long weg bei</th><th>Short weg bei</th></tr>${l.zeilen.map((q) => `<tr><td>${q.H}×</td><td class="minus-t">${z(q.long)}</td><td class="plus-t">${z(q.short)}</td></tr>`).join("")}</table>
    <button class="knopf klein" type="button" data-liq-chart="1">${r.liqChart ? "Im Chart ausblenden" : "Im Chart einzeichnen"}</button>
    <p class="klein" style="margin:4px 0 0">So weit muss der Kurs laufen, bis eine jetzt eröffnete Position mit diesem Hebel liquidiert wird – mit Wartungsmarge und Gebühr wie oben. Das sind gerechnete Zonen, keine echten Positionen anderer Händler. Keine Anlageberatung.</p></details>`;
}
// ---- 0.137 (Wunsch 24.12.2026): Was kostet der Stop, was die Liquidation? Je Einsatz, gleicher Hebel, mit Gebühren.
const SL_EINSATZ = [10, 25, 50, 100, 250, 500];
function stopOderLiq(x) {
  if (!x || x.nurKurs || x.option || x.spot || x.produkt || !(x.S > 0) || !(x.long ? x.S < x.E : x.S > x.E)) return null;
  const f = x.gebuehr / 100, m = x.wartung / 100, ab = Math.abs(1 - x.S / x.E), proz = x.stopHinterKo ? -100 : x.inPct(x.ergebnisBei(x.S));
  // Hebel, bei dem Stop und Liquidation zusammenfallen (Umkehrung von hebelLiquidation)
  const grenze = 1 / (ab * (x.long ? 1 - f - m : 1 + f + m) + 2 * f + m);
  const zeilen = [...new Set([...(x.einsatz > 0 ? [x.einsatz] : []), ...SL_EINSATZ])].sort((a, b) => a - b).map((e) => ({ e, eigen: e === x.einsatz, stop: e * proz / 100, liq: -e, rest: e * (1 + proz / 100) }));
  return { proz, zuerst: x.stopHinterKo || x.koSofort ? "liq" : "stop", grenze, zeilen, ab: ab * 100 };
}
function stopLiqKarte(x) {
  const t = stopOderLiq(x); if (!t) return "";
  const g = (n) => `${fZahl.format(rund(n, 2))} ${hwSym()}`;
  return `<details class="legende sl-karte" style="max-height:none" open><summary>🛑 Stop oder Liquidation</summary>
    <p class="ampel ${t.zuerst === "stop" ? "ok" : "falsch"}" style="margin:4px 0"><span>${t.zuerst === "stop" ? "🟢" : "🔴"}</span> <span>${t.zuerst === "stop" ? "Der Stop kommt vor der Liquidation." : "Die Liquidation kommt vor dem Stop. Der Stop hilft hier nicht."}</span></p>
    <table class="tabelle"><tr><th>Einsatz</th><th>Stop greift</th><th>Liquidation</th><th>Bleibt beim Stop</th></tr>${t.zeilen.map((z) => `<tr data-kein-tr><td>${z.eigen ? `<b>${g(z.e)}</b>` : g(z.e)}</td><td class="minus-t">${g(z.stop)}</td><td class="minus-t">${g(z.liq)}</td><td>${g(z.rest)}</td></tr>`).join("")}</table>
    <p class="klein" style="margin:4px 0"><span>Stop-Abstand zum Einstieg:</span> <b data-kein-tr>${ant(t.ab)}</b> · <span>Hebel, ab dem die Liquidation vor dem Stop kommt:</span> <b data-kein-tr>${fZahl.format(Math.floor(t.grenze * 10) / 10)}×</b></p>
    <p class="klein" style="margin:4px 0 0">Gerechnet mit Gebühren beim Öffnen und Schließen, ohne Funding. Bei schnellen Bewegungen kann der Stop schlechter ausgeführt werden. Bei Cross-Margin haftet auch das übrige Guthaben im Konto. Keine Anlageberatung.</p></details>`;
}
function liqSvg(x, r, o) {
  const l = r.liqChart && liqZonen(x, r); if (!l) return "";
  const aus = []; let y1 = [];
  for (const q of l.zeilen.slice().reverse()) for (const [v, t, f] of [[q.long, "L", "var(--minus)"], [q.short, "S", "var(--plus)"]]) {
    if (v < o.lo || v > o.hi) continue; const yy = +o.y(v), platz = y1.every((a) => Math.abs(a - yy) >= 8); if (platz) y1.push(yy);
    aus.push(`<g class="liq-linie"><line x1="${o.x0}" x2="${o.x1}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="${f}" stroke-width=".9" stroke-dasharray="1 3"/>${platz ? `<text x="${o.x0 + 3}" y="${(yy - 2).toFixed(1)}" font-size="7.5" fill="${f}" stroke="var(--grund)" stroke-width="2" paint-order="stroke">💥 ${q.H}× ${t}</text>` : ""}</g>`);
  }
  return aus.join("");
}

// ---- Gesamtrisiko: was ist weg, wenn alle gesetzten Stops („📍 Mein Trade“ → Stop) greifen? Ab dem heutigen Wert, mit Verkaufsgebühr.
function gesamtRisiko(ids) {
  const z = [], vorher = D; let depot = 0;
  try {
    for (const did of ids) {
      D = S.depots[did]; if (!D) continue;
      const { liste, summe } = positionen(); depot += summe;
      for (const p of liste) {
        const i = p.inst, hebel = istHebelBestand(i), short = hebel && i.derivat?.richtung === "short", e = { id: p.id, did, name: p.name, depot: D.name, wert: p.wert, einstand: p.einstand };
        const st = i.ohneStueck ? [] : (i.ausstieg || []).filter((a) => a.art === "stop" && a.kurs > 0).map((a) => +a.kurs);
        const stop = st.length ? (short ? Math.min(...st) : Math.max(...st)) : null, g = stop ? tradeBeiKurs(p, i, stop) : null, j = stop ? tradeJetzt(p, i) : null;
        if (g) { const durch = j > 0 && (short ? j >= stop : j <= stop);
          z.push({ ...e, art: "stop", stop, einheit: tradeQuelle(i).einheit, durch, ko: !!g.ko, verlust: durch ? 0 : Math.max(0, p.wert - g.wert), gv: durch ? p.gv : g.gv }); }
        else z.push({ ...e, art: hebel ? "hebel" : "ohne", verlust: hebel ? p.wert : null });
      }
    }
  } finally { D = vorher; }
  const su = (l, k) => l.reduce((a, x) => a + (x[k] || 0), 0), nur = (a) => z.filter((x) => x.art === a).sort((x, y) => (y.verlust ?? y.wert) - (x.verlust ?? x.wert));
  const stop = nur("stop"), hebel = nur("hebel"), ohne = nur("ohne");
  return { depot, stop, hebel, ohne, vStop: su(stop, "verlust"), gvStop: su(stop, "gv"), vHebel: su(hebel, "verlust"), wOhne: su(ohne, "wert") };
}
function gesamtRisikoKarte(ids) {
  const g = gesamtRisiko(ids); if (!(g.depot > 0)) return "";
  const p = (v) => ant(v / g.depot * 100), anz = (l) => anzahl(l.length, "Position", "Positionen");
  const name = (x) => `<button type="button" class="knopf klein" data-position="${esc(x.id)}" data-kein-tr style="text-align:left;white-space:normal">${esc(x.name)} ›</button>`;
  const offen = [...g.hebel, ...g.ohne].slice(0, 8);
  return `<h2>🛑 Gesamtrisiko</h2><section class="karte gesamt-risiko">
    ${g.stop.length ? `<p style="margin:0"><span>Wenn alle deine Stops greifen, verlierst du ab heute:</span><br><b class="minus-t" style="font-size:22px">${eurVz(-g.vStop)}</b> <span>(${p(g.vStop)} vom Depotwert)</span></p>`
      : `<p style="margin:0">Noch kein Stop gesetzt. Öffne eine Position, tippe bei „📍 Mein Trade“ in den Chart und wähle 🛑 Stop – dann steht hier, was du höchstens verlierst.</p>`}
    <div class="kennzahlen">
      ${g.stop.length ? `<div><small>Mit Stop</small><b>${anz(g.stop)}</b></div><div><small>Ergebnis gegen Einstand</small><b class="${vz(g.gvStop)}-t">${eurVz(g.gvStop)}</b><small>wenn alle Stops greifen</small></div>` : ""}
      ${g.hebel.length ? `<div><small>Hebelprodukte ohne Stop</small><b class="minus-t">${eurVz(-g.vHebel)}</b><small>${p(g.vHebel)}</small><small>Totalverlust möglich</small></div>` : ""}
      ${g.ohne.length ? `<div><small>Ohne Stop</small><b>${eur(g.wOhne, true)}</b><small>${p(g.wOhne)}</small><small>Risiko nicht begrenzt</small></div>` : ""}
    </div>
    ${g.stop.length ? `<table class="tabelle" style="margin-top:8px"><tr><th>Position</th><th>Stop</th><th>Verlust</th></tr>${g.stop.map((x) => `<tr><td>${name(x)}</td><td>${verstecktAuch("kurse") ? "•••" : fZahl.format(rund(x.stop, x.stop >= 100 ? 2 : 4)) + (x.einheit ? " " + esc(x.einheit) : "")}${x.durch ? `<br><small class="warn-t">⚠ Kurs ist schon durch</small>` : x.ko ? `<br><small class="minus-t">💥 hinter dem Knock-out</small>` : ""}</td><td class="${x.verlust > 0 ? "minus-t" : ""}">${x.durch ? "–" : eurVz(-x.verlust)}${x.durch ? "" : `<br><small>${p(x.verlust)}</small>`}</td></tr>`).join("")}</table>` : ""}
    ${offen.length ? `<details class="legende" style="margin-top:8px;max-height:none"><summary>Positionen ohne Stop</summary><div class="knoepfe" style="flex-wrap:wrap">${offen.map(name).join("")}</div>${g.hebel.length + g.ohne.length > 8 ? `<p class="klein">Gezeigt sind die 8 größten.</p>` : ""}</details>` : ""}
    <p class="klein" style="margin:8px 0 0">Gerechnet vom heutigen Wert bis zum Stop, mit deiner Verkaufsgebühr. Bei mehreren Stops zählt der, der zuerst erreicht wird. Der Stop gilt hier für die ganze Position. Die Stops sind deine Marken in der App, keine Order beim Broker. Bei Kurslücken kann der Verlust größer sein.</p>
  </section>`;
}

const datumKurz = (iso) => iso && iso.length >= 10 ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "";
function tradeInstrument(id) { return D.instrumente[id] || null; }
function tradePosition(id) { return positionen().liste.find((x) => x.id === id) || null; }
/** Eine Linie als Alarm anlegen (Position bzw. Basiswert), Rueckgabe Alarm-ID oder null. */
function tradeAlarm(id, a) {
  const i = tradeInstrument(id), p = tradePosition(id); if (!i || !p) return null;
  const jetzt = tradeJetzt(p, i), basis = istHebelBestand(i), k = TRADE_ARTEN[a.art];
  let wert = a.kurs, bezug = `p:${S.aktiv}:${id}`;
  if (basis) {
    const d = i.derivat || {};
    if (!d.basisTicker || !(d.fx > 0)) { meldung("Für einen Alarm auf den Basiswert fehlen Ticker oder Wechselkurs – erst „Daten holen“."); return null; }
    wert = a.kurs / d.fx; bezug = `b:${S.aktiv}:${id}`;
  }
  const art = jetzt > 0 ? (a.kurs >= jetzt ? "ueber" : "unter") : (a.art === "stop" ? "unter" : "ueber");
  const al = { id: neueId("a"), erstellt: heute(), name: `${k[1]} ${fZahl.format(rund(a.kurs, a.kurs >= 100 ? 2 : 4))}${basis ? " " + (i.derivat?.basisWaehrung || "") : ""}`.trim(), bezug, art, wert: rund(wert, 6), an: true };
  alarme().push(al);
  return al.id;
}
function tradeText(id) {
  const i = tradeInstrument(id), p = tradePosition(id); if (!i || !p) return "";
  const q = tradeQuelle(i), jetzt = tradeJetzt(p, i), e = q.einheit ? " " + q.einheit : "";
  const z = (v) => (verstecktAuch("kurse") ? "•••" : fZahl.format(rund(v, v >= 100 ? 2 : 4))) + e;   // 0.118: Verstecken gilt auch beim Teilen
  const l = [tr("Depot-Kompass – Ausstiegsplan") + ": " + posName(i, id)];
  if (q.basis) l.push(tr("Basiswert") + ": " + (i.derivat?.basisName || q.ticker));
  if (jetzt) l.push(tr("Kurs jetzt") + ": " + z(jetzt));
  const x = q.basis ? derivatRechnung(i, p) : null;
  if (x?.KO > 0) l.push(tr("Knock-out") + ": " + z(x.KO));
  for (const a of i.ausstieg || []) { const k = TRADE_ARTEN[a.art]; l.push(`${k[0]} ${tr(k[1])}: ${z(a.kurs)}${jetzt ? " (" + pct((a.kurs / jetzt - 1) * 100) + ")" : ""}`); }
  l.push(tr("Keine Prognose, keine Anlageberatung."));
  return l.join("\n");
}
/** 0.118 (Wunsch 15.12.: „im Bild fehlen einige Infos“): alle Angaben für das Trade-Bild. Nur Kurse, Prozente und Daten –
 *  keine Stückzahl, kein Betrag. „Beträge aus“ gilt auch hier. */
function tradeBildDaten(id) {
  const i = tradeInstrument(id), p = tradePosition(id); if (!i || !p) return null;
  const x = tradeDaten(p, i, id), { q, jetzt, buch } = x, zu = verstecktAuch("kurse"), pk = tradeBildPunkte(x);
  const k = (v, e = q.einheit) => !(v > 0) ? "–" : zu ? "•••" : tradeKursText(v, e);
  const abst = (v) => jetzt > 0 && v > 0 ? `${pct((v / jetzt - 1) * 100)} ${tr("vom Kurs jetzt")}` : "";
  const hoch = pk.length ? Math.max(...pk.map((y) => y[3] > 0 ? y[3] : y[1])) : null, tief = pk.length ? Math.min(...pk.map((y) => y[4] > 0 ? y[4] : y[1])) : null;
  const erst = buch.find((b) => b.typ === "kauf"), linie = (t) => x.linien.find((l) => l.t === t && !l.plan)?.v;
  const tage = erst ? Math.max(0, Math.round((Date.parse(heute()) - Date.parse(erst.datum)) / 864e5)) : null;
  const zeit = (t) => t ? new Date(t).toLocaleString(LOC_DATUM(), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  const standKurs = q.basis ? "" : i.kursZeit ? zeit(i.kursZeit) : datumKurz(i.kursDatum);
  const offen = p.stueck > 0 && !p.ohneKurs && !p.nurKaufpreis && p.gvPct != null;   // 0.126: ohne echten Kurs kein Ergebnis
  const kacheln = [
    [tr(q.basis ? "Basiswert jetzt" : "Kurs jetzt"), k(jetzt), standKurs ? tr("Stand") + " " + standKurs : ""],
    [tr("Gewinn/Verlust"), offen ? pct(p.gvPct) : "–", !offen ? tr("noch kein aktueller Kurs") : q.basis ? `${tr("Kurs")} ${k(i.kurs, "€")}${i.kursZeit ? " · " + zeit(i.kursZeit) : ""}` : tr("auf den Einstand"), offen && !verstecktAuch("prozente") ? (p.gvPct > 0 ? "--plus" : p.gvPct < 0 ? "--minus" : "") : ""],
    q.basis ? [tr("Knock-out"), k(linie("Knock-out")), abst(linie("Knock-out"))] : [tr("Ø Einstand"), k(linie("Ø Einstand")), abst(linie("Ø Einstand"))],
    [tr("Break-even"), k(linie("Break-even") ?? (q.basis ? null : linie("Ø Einstand"))), abst(linie("Break-even") ?? (q.basis ? null : linie("Ø Einstand")))],
    ...(x.hebel?.einstieg ? [[tr("Einstieg im Basiswert"), k(x.hebel.einstieg), abst(x.hebel.einstieg)],
      [tr("Hebel: Einstieg → jetzt"), zu ? "•••" : x.hebel.kauf && x.hebel.jetzt ? `${fPct.format(rund(x.hebel.kauf, 2))}× → ${fPct.format(rund(x.hebel.jetzt, 2))}×` : "–", tr("rechnerisch")]] : []),
    [tr("Hoch im Zeitraum"), k(hoch), abst(hoch)],
    [tr("Tief im Zeitraum"), k(tief), abst(tief)],
  ];
  const trades = buch.slice(-6).map((b) => { const m = q.basis ? x.marken.find((y) => y.b === b) : null;
    return { kauf: b.typ === "kauf", text: `${b.typ === "kauf" ? "▲" : "▼"} ${tr(b.typ === "kauf" ? "Kauf" : "Verkauf")} ${datumKurz(b.datum)} · ${+b.kurs > 0 ? k(+b.kurs, "€") : "–"}${m?.v > 0 ? ` · ${tr("Basiswert")} ${k(m.v)}` : ""}` }; });
  const mehr = buch.length - trades.length;
  const plan = (i.ausstieg || []).map((a) => { const t = TRADE_ARTEN[a.art], g = tradeBeiKurs(p, i, a.kurs);
    return t ? `${t[0]} ${tr(t[1])}: ${k(a.kurs)}${abst(a.kurs) ? ` (${abst(a.kurs)})` : ""}${g?.gvPct != null ? ` · ${tr("Gewinn/Verlust")} ${pct(g.gvPct)}` : ""}` : ""; }).filter(Boolean);
  const key = tradeSchluessel(q.ticker, x.z, x.kerze), geladen = Array.isArray(ui.tradeVerlauf?.[key]) && ui.tradeVerlauf[key].length > 1;
  const tag = (t) => datumKurz(String(t).slice(0, 10)), chartStand = geladen && ui.tradeStand?.[key];
  const unter = [
    [q.basis ? `${tr("Basiswert")}: ${i.derivat?.basisName || q.ticker}` : q.ticker, tr(chartModell() === "linie" ? "📈 Linie aus den Schlusskursen" : tradeKerzenArt(x)), pk.length ? `${tag(pk[0][0])} – ${tag(pk.at(-1)[0])}` : ""].filter(Boolean).join(" · "),
    [erst ? `${tr("Erster Kauf")} ${datumKurz(erst.datum)} (${tage === 1 ? tr("vor 1 Tag") : tr(`vor ${tage} Tagen`)})` : "", chartStand ? `${tr("Chart-Stand")} ${zeit(chartStand)}` : ""].filter(Boolean).join(" · "),
  ];
  const quellen = [...new Set([geladen ? "Yahoo Finance" : pk.length ? tr(x.r.art) : "", !q.basis && i.kursQuelle ? tr(i.kursQuelle) : ""].filter(Boolean))];
  return { x, titel: posName(i, id), unter, kacheln, trades, mehr, plan, quelle: quellen.length ? `${tr("Quelle")}: ${quellen.join(" · ")}` : "", erstellt: `${tr("Bild vom")} ${zeit(Date.now())}` };
}
async function tradeBild(id) {
  const d = tradeBildDaten(id); if (!d) return;
  try {
    const box = document.createElement("div"); box.innerHTML = tradeSvg(d.x, id, true);
    const svg = box.querySelector("svg"); if (!svg) return meldung("Noch keine Kurse für ein Bild.");
    const cs = getComputedStyle(document.documentElement), farbe = (v, s) => cs.getPropertyValue(v).trim() || s;
    const W = 1080, P = 48, B = W - 2 * P, vb = svg.viewBox.baseVal, chartH = Math.round(B * vb.height / vb.width), bild = new Image();
    svg.setAttribute("width", B); svg.setAttribute("height", chartH); svg.setAttribute("font-family", "sans-serif");
    await new Promise((ok, nein) => { bild.onload = ok; bild.onerror = () => nein(new Error("SVG")); bild.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgMitFarben(svg)); });
    const c = document.createElement("canvas"), g = c.getContext("2d"), tx = farbe("--text", "#111111"), leise = farbe("--leise", "#666666");
    const passt = (t, w, font) => { g.font = font; t = String(t); if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + "…").width > w) t = t.slice(0, -1); return t.trimEnd() + "…"; };
    const umbruch = (t, w, font) => { g.font = font; const aus = []; let z = ""; for (const wort of String(t).split(" ")) { const n = z ? z + " " + wort : wort; if (g.measureText(n).width > w && z) { aus.push(z); z = wort; } else z = n; } if (z) aus.push(z); return aus; };
    const FU = "24px sans-serif", FZ = "26px sans-serif", FF = "20px sans-serif";
    const unter = d.unter.flatMap((z) => umbruch(z, B, FU)), plan = d.plan.flatMap((z) => umbruch(z, B, FZ));
    const fuss = [[d.quelle, d.erstellt].filter(Boolean).join(" · "), tr("Depot-Kompass · keine Anlageberatung")].flatMap((z) => umbruch(z, B, FF));
    const sp = d.x.q.basis ? 1 : 2, tZeilen = Math.ceil(d.trades.length / sp) + (d.mehr > 0 ? 1 : 0), kH = Math.ceil(d.kacheln.length / 2) * 108;
    c.width = W; c.height = P + 50 + unter.length * 34 + 16 + chartH + 24 + kH + (tZeilen ? 54 + tZeilen * 38 : 0) + (plan.length ? 54 + plan.length * 36 : 0) + 30 + fuss.length * 28 + P / 2;
    g.fillStyle = farbe("--grund", "#ffffff"); g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = tx; g.fillText(passt(d.titel, B, "bold 42px sans-serif"), P, P + 32);
    let yy = P + 50; g.fillStyle = leise; g.font = FU; for (const z of unter) { yy += 34; g.fillText(z, P, yy); }
    yy += 16; g.drawImage(bild, P, yy, B, chartH); yy += chartH + 24;
    d.kacheln.forEach(([t, w, u, f], n) => { const xx = P + (n % 2) * (B / 2), y0 = yy + Math.floor(n / 2) * 108;
      g.fillStyle = leise; g.fillText(passt(t, B / 2 - 20, "22px sans-serif"), xx, y0 + 24);
      g.fillStyle = f ? farbe(f, tx) : tx; g.fillText(passt(w, B / 2 - 20, "bold 34px sans-serif"), xx, y0 + 62);
      g.fillStyle = leise; if (u) g.fillText(passt(u, B / 2 - 20, "20px sans-serif"), xx, y0 + 90); });
    yy += kH;
    const kopf = (t) => { yy += 40; g.fillStyle = tx; g.font = "bold 26px sans-serif"; g.fillText(t, P, yy); yy += 14; };
    if (tZeilen) { kopf(tr("Käufe und Verkäufe"));
      d.trades.forEach((b, n) => { g.fillStyle = farbe(b.kauf ? "--plus" : "--minus", tx); g.fillText(passt(b.text, B / sp - 16, "24px sans-serif"), P + (n % sp) * (B / sp), yy + Math.floor(n / sp) * 38 + 26); });
      yy += Math.ceil(d.trades.length / sp) * 38;
      if (d.mehr > 0) { g.fillStyle = leise; g.font = FU; g.fillText(tr(`… und ${d.mehr} frühere`), P, yy + 26); yy += 38; } }
    if (plan.length) { kopf(tr("Mein Ausstiegsplan")); g.font = FZ; for (const z of plan) { yy += 36; g.fillStyle = tx; g.fillText(z, P, yy - 6); } }
    yy += 30; g.fillStyle = leise; g.font = FF; for (const z of fuss) { yy += 28; g.fillText(z, P, yy - 6); }
    const b64 = c.toDataURL("image/png").split(",")[1], name = `depot-kompass-trade-${heute()}.png`;
    bildNotizAnbieten(name, b64, d.titel);
    if (APP && APP.teilen) { const gesp = APP.bildSpeichern ? APP.bildSpeichern(name, b64) : false;
      if (!APP.teilen(name, "image/png", b64, true)) meldung(gesp ? "Teilen ging nicht – Bild liegt in Bilder › Depot-Kompass." : "Teilen ging nicht."); else if (gesp) meldung("Bild gespeichert: Bilder › Depot-Kompass"); return; }
    const a = document.createElement("a"); a.href = "data:image/png;base64," + b64; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    window.__letztesBild = { name, laenge: b64.length };
  } catch (e) { meldung("Bild ging nicht: " + (e?.message || e)); }
}
document.addEventListener("click", (ev) => {
  const t = (s) => ev.target.closest?.(s);
  let x;
  if ((x = t("[data-trade-svg]"))) {
    const r = x.getBoundingClientRect(), H = +x.dataset.h, vy = (ev.clientY - r.top) / r.height * (+x.dataset.ht || H), vx = (ev.clientX - r.left) / r.width * (+x.dataset.w || 340);
    if (vy > H) return;
    if (!(r.height > 0) || vx > +x.dataset.pw + 4) return;
    const v = +x.dataset.lo + (H - 8 - vy) / (H - 16) * +x.dataset.sp;
    if (v > 0) { ui.tradeTipp = { id: x.dataset.tradeSvg, kurs: v }; zeichnen(); }
    return;
  }
  if ((x = t("[data-trade-z]"))) { (ui.tradeZ ||= {})[x.dataset.tradeId] = x.dataset.tradeZ; return zeichnen(); }
  if ((x = t("[data-trade-neu]"))) { if (ui.tradeVerlauf) delete ui.tradeVerlauf[x.dataset.tradeNeu]; return zeichnen(); }   // 0.100 Fehler 1
  if ((x = t("[data-trade-k]"))) { (ui.tradeK ||= {})[x.dataset.tradeId] = x.dataset.tradeK; return zeichnen(); }   // 0.99 Kerzenart
  if ((x = t("[data-trade-abbruch]"))) { ui.tradeTipp = null; return zeichnen(); }
  if ((x = t("[data-trade-setzen]"))) {
    const id = x.dataset.tradeId, i = tradeInstrument(id), f = document.querySelector(`[data-trade-kurs="${CSS.escape(id)}"]`);
    const v = f && f.value.trim() ? zahl(f.value) : ui.tradeTipp?.kurs;
    if (!i || !(v > 0)) return meldung("Bitte einen Kurs eintragen.");
    (i.ausstieg ||= []).push({ id: neueId("t"), art: x.dataset.tradeSetzen, kurs: rund(v, v >= 100 ? 2 : 4) });
    i.ausstieg.sort((a, b) => b.kurs - a.kurs);
    ui.tradeTipp = null; sichern(); return zeichnen();
  }
  if ((x = t("[data-trade-weg]"))) {
    const i = tradeInstrument(x.dataset.tradeId); if (!i) return;
    const a = (i.ausstieg || []).find((y) => y.id === x.dataset.tradeWeg);
    if (a?.alarm) S.alarme = alarme().filter((al) => al.id !== a.alarm);
    i.ausstieg = (i.ausstieg || []).filter((y) => y.id !== x.dataset.tradeWeg);
    sichern(); if (typeof wachterAbgleich === "function") wachterAbgleich(); meldung(a?.alarm ? "Linie und Alarm gelöscht." : "Linie gelöscht."); return zeichnen();
  }
  if ((x = t("[data-trade-alarm]")) || (x = t("[data-trade-alle]"))) {
    const id = x.dataset.tradeId || x.dataset.tradeAlle, i = tradeInstrument(id); if (!i) return;
    const l = (i.ausstieg || []).filter((a) => (x.dataset.tradeAlarm ? a.id === x.dataset.tradeAlarm : true) && !(a.alarm && alarme().some((al) => al.id === a.alarm)));
    let n = 0; for (const a of l) { const aid = tradeAlarm(id, a); if (aid) { a.alarm = aid; n++; } }
    if (n) { sichern(); if (typeof wachterAbgleich === "function") wachterAbgleich(); meldung(n === 1 ? "Alarm gespeichert." : `${n} Alarme gespeichert.`); }
    return zeichnen();
  }
  if ((x = t("[data-trade-bild]"))) return tradeBild(x.dataset.tradeBild);
  if ((x = t("[data-trade-text]"))) {
    const text = tradeText(x.dataset.tradeText);
    if (APP && APP.teilen) { if (!APP.teilen("depot-kompass-ausstiegsplan.txt", "text/plain", text, false)) meldung("Teilen ging nicht."); }
    else { try { navigator.clipboard.writeText(text); meldung("In die Zwischenablage kopiert."); } catch { meldung("Kopieren ging nicht."); } }
  }
});
document.addEventListener("change", (ev) => {
  const f = ev.target.closest?.("[data-trade-kurs]"); if (!f || !ui.tradeTipp) return;
  const v = zahl(f.value); if (v > 0) { ui.tradeTipp.kurs = v; zeichnen(); }
});

// 0.99: Wischposition breiter Kerzen-Charts merken (je Position, Zeitraum und Kerzenart)
document.addEventListener("scroll", (ev) => {
  const el = ev.target;
  if (!el?.dataset?.tradeScroll) return;
  const id = el.dataset.tradeScroll, i = tradeInstrument(id); if (!i) return;
  const x = tradeQuelle(i), k = tradeKerze(id), z = tradeZeitraum(id, tradeBuchungen(id).find((b) => b.typ === "kauf")?.datum);
  (ui.tradeScroll ||= {})[id + "|" + tradeSchluessel(x.ticker, z, k)] = el.scrollLeft >= el.scrollWidth - el.clientWidth - 4 ? null : el.scrollLeft;
}, true);

// ------------------------------------------------------------ 0.99 (Wunsch 07.12., Beta-Liste 18.11.): Optionsmarkt je Wert
// Nur auf Knopfdruck, nur oeffentliche Marktdaten ohne Konto: Nasdaq-Optionskette (US-Aktien/ETFs, verzoegert, naechste 45 Tage)
// bzw. Deribit (BTC/ETH). Turbo/Knock-out: Optionen des Basiswerts. Calls gegen Puts nach offenen Kontrakten (Open Interest) und Handel,
// Put/Call-Verhaeltnis, Max Pain und erwartete Bewegung (Straddle am Geld) bis zum naechsten Verfall. Reine Information, kein Signal.
const OPT_MONATE = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const optZahl = (v) => { const n = parseFloat(String(v ?? "").replace(/[$,\s]/g, "")); return isFinite(n) ? n : null; };
const optMitte = (bid, ask, last) => bid > 0 && ask > 0 ? (bid + ask) / 2 : last > 0 ? last : null;
function optionsZiel(i) {
  if (!i) return null;
  const k = kryptoKuerzel(i);
  if (k) return ["BTC", "ETH"].includes(k) ? { quelle: "deribit", sym: k } : null;
  const hebel = typeof istHebelBestand === "function" && istHebelBestand(i);
  const n = nasdaqSymbol(hebel ? { art: "Aktie" } : i, hebel ? i.derivat?.basisTicker : i.ticker) || (!hebel && i.usTicker ? nasdaqSymbol(i, i.usTicker) : null);
  return n ? { quelle: "nasdaq", sym: n.sym, klasse: n.klasse, basis: hebel } : null;
}
// ------------------------------------------------------------ 0.100 (Fehler 2): US-Kuerzel zu ISIN-Importen
// „Kurse aktualisieren“ waehlt fuer den Euro-Kurs eine deutsche Notierung (NVIDIA -> NVD.DE). Optionsmarkt und Nachtsitzung gibt es aber
// nur unter dem US-Kuerzel. Yahoo-Suche per ISIN liefert es (geprueft 07.12.2026: US67066G1040 -> NVDA, NMS). Einmal suchen, in i.usTicker
// merken ("" = keins; nach 7 Tagen neu versuchen). Nur fuer Optionen und Nachtkerzen - der Euro-Kurs bleibt wie er ist.
const US_BOERSEN = new Set(["NMS", "NGM", "NCM", "NYQ", "ASE", "PCX", "BTS", "NAS", "NYS"]);
function usAusSuche(j) {
  const q = (j?.quotes || []).find((x) => x && US_BOERSEN.has(x.exchange) && ["EQUITY", "ETF"].includes(x.quoteType) && /^[A-Z]{1,5}(-[A-Z])?$/.test(x.symbol || ""));
  return q ? q.symbol : "";
}
const usSucht = {};
function usTickerAnstoss(i) {
  if (!APP?.suche || !i || !istIsin(i.isin) || i.art === "Krypto" || nasdaqSymbol(i, i.ticker)) return;
  if (typeof istHebelBestand === "function" && istHebelBestand(i)) return;
  if (i.usTicker || (i.usTicker === "" && Date.now() - (i.usTickerStand || 0) < 7 * 864e5) || usSucht[i.isin]) return;
  usSucht[i.isin] = true;
  setTimeout(async () => {
    try {
      const j = await kursHolen(i.isin, "suche");
      if (j && typeof j === "object") { i.usTicker = usAusSuche(j); i.usTickerStand = Date.now(); sichern(); if (i.usTicker) zeichnen(); }
    } catch (e) { /* naechstes Mal */ } finally { delete usSucht[i.isin]; }
  }, 0);
}
/** Nachtsitzung fuer den Trade-Chart: Ticker schon US -> direkt; sonst US-Kuerzel, Dollar in die Euro-Notierung umgerechnet (ohne Devisenkurs: keine Nacht). */
function nachtZiel(i, q) {
  const n = nasdaqSymbol(q.basis ? { art: "Aktie" } : i, q.ticker);
  if (n || q.basis || !i?.usTicker) return n;
  const us = nasdaqSymbol(i, i.usTicker), fx = derivatFx("USD");
  return us && (i.waehrung || "EUR") === "EUR" && fx > 0 ? { ...us, umr: 1 / fx } : null;
}
/** Gemeinsame Auswertung: liste = [{ datum, strike, call, oi, vol, mitte }] */
function optionsAuswerten(liste, spot, heuteIso) {
  if (!liste.length || !(spot > 0)) return null;
  const sum = (f) => liste.filter(f).reduce((a, o) => a + (o.oi || 0), 0), sumV = (f) => liste.filter(f).reduce((a, o) => a + (o.vol || 0), 0);
  const oiC = sum((o) => o.call), oiP = sum((o) => !o.call), volC = sumV((o) => o.call), volP = sumV((o) => !o.call);
  const daten = [...new Set(liste.map((o) => o.datum))].sort();
  const naechst = daten.find((d) => d > heuteIso) || null;
  let verfall = null;
  if (naechst) {
    const v = liste.filter((o) => o.datum === naechst), ks = [...new Set(v.map((o) => o.strike))].sort((a, b) => a - b);
    let mp = null, best = Infinity;
    for (const K of ks) {
      const zahlung = v.reduce((a, o) => a + (o.oi || 0) * Math.max(0, o.call ? K - o.strike : o.strike - K), 0);
      if (zahlung < best) { best = zahlung; mp = K; }
    }
    let atm = null;
    for (const K of ks) if (atm == null || Math.abs(K - spot) < Math.abs(atm - spot)) atm = K;
    const c = v.find((o) => o.call && o.strike === atm), p = v.find((o) => !o.call && o.strike === atm);
    const move = c?.mitte > 0 && p?.mitte > 0 ? c.mitte + p.mitte : null;
    verfall = { datum: naechst, maxPain: mp, atm, move, movePct: move ? move / spot * 100 : null,
                oiC: v.filter((o) => o.call).reduce((a, o) => a + (o.oi || 0), 0), oiP: v.filter((o) => !o.call).reduce((a, o) => a + (o.oi || 0), 0) };
  }
  const jeStrike = new Map();
  for (const o of liste) { const e = jeStrike.get(o.strike) || [o.strike, 0, 0]; e[o.call ? 1 : 2] += o.oi || 0; jeStrike.set(o.strike, e); }
  const alle = [...jeStrike.values()];
  const top = (k) => alle.filter((e) => e[k] > 0).sort((a, b) => b[k] - a[k] || a[0] - b[0]).slice(0, 3).map((e) => [e[0], e[k]]);
  const balken = alle.filter((e) => Math.abs(e[0] / spot - 1) <= 0.15 && (e[1] || e[2])).sort((a, b) => Math.abs(a[0] - spot) - Math.abs(b[0] - spot)).slice(0, 40).sort((a, b) => a[0] - b[0]);
  return { spot, oiC, oiP, volC, volP, verfall, topC: top(1), topP: top(2), balken, verfaelle: daten.length, von: daten[0], bis: daten.at(-1) };
}
/** Nasdaq-Optionskette (api.nasdaq.com …/option-chain) -> Auswertung. */
function optionenNasdaq(j, heuteIso) {
  const rows = j?.data?.table?.rows;
  if (!Array.isArray(rows) || !rows.length) return null;
  const spot = optZahl(String(j.data.lastTrade || "").match(/\$\s*([\d,.]+)/)?.[1]);
  let datum = null; const liste = [];
  for (const r of rows) {
    if (r.expirygroup) { const m = String(r.expirygroup).match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/); datum = m && OPT_MONATE[m[1].toLowerCase()] ? `${m[3]}-${String(OPT_MONATE[m[1].toLowerCase()]).padStart(2, "0")}-${m[2].padStart(2, "0")}` : null; continue; }
    const k = optZahl(r.strike);
    if (!datum || !(k > 0)) continue;
    liste.push({ datum, strike: k, call: true, oi: optZahl(r.c_Openinterest) || 0, vol: optZahl(r.c_Volume) || 0, mitte: optMitte(optZahl(r.c_Bid), optZahl(r.c_Ask), optZahl(r.c_Last)) });
    liste.push({ datum, strike: k, call: false, oi: optZahl(r.p_Openinterest) || 0, vol: optZahl(r.p_Volume) || 0, mitte: optMitte(optZahl(r.p_Bid), optZahl(r.p_Ask), optZahl(r.p_Last)) });
  }
  const e = optionsAuswerten(liste, spot, heuteIso);
  return e && Object.assign(e, { quelle: "Nasdaq", einheit: "$", oiEinheit: "Kontrakte" });
}
/** Deribit get_book_summary_by_currency (kind=option) -> Auswertung (Mengen in BTC/ETH, Preise in US-Dollar). */
function optionenDeribit(j, heuteIso) {
  const res = j?.result;
  if (!Array.isArray(res) || !res.length) return null;
  const spot = +res.find((o) => o.estimated_delivery_price > 0)?.estimated_delivery_price || null;
  const liste = [];
  for (const o of res) {
    const m = String(o.instrument_name || "").match(/^[A-Z]+-(\d{1,2})([A-Z]{3})(\d{2})-(\d+(?:d\d+)?)-([CP])$/);
    if (!m || !OPT_MONATE[m[2]]) continue;
    const datum = `20${m[3]}-${String(OPT_MONATE[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    liste.push({ datum, strike: +m[4].replace("d", "."), call: m[5] === "C", oi: +o.open_interest || 0, vol: +o.volume || 0, mitte: o.mark_price > 0 && spot ? o.mark_price * spot : null });
  }
  const e = optionsAuswerten(liste, spot, heuteIso);
  return e && Object.assign(e, { quelle: "Deribit", einheit: "$", oiEinheit: res[0]?.base_currency || "BTC" });
}
async function optionsMarktLaden(iid) {
  const i = D.instrumente[iid], zi = optionsZiel(i);
  if (!zi) return meldung("Für diesen Wert gibt es keine Optionsdaten (nur US-Aktien und US-ETFs sowie BTC und ETH).");
  if (!APP || !APP.optionen) return meldung("Optionsdaten gibt es ab App-Version 0.99.");
  if (netzGesperrt()) return;
  meldung("Lade Optionsmarkt …");
  let e = null;
  if (zi.quelle === "deribit") e = optionenDeribit(await optionenHolen("deribit", zi.sym), heute());
  else {
    let j = await optionenHolen("kette_" + zi.klasse, zi.sym);
    if (!j?.data?.table?.rows?.length) j = await optionenHolen("kette_" + (zi.klasse === "e" ? "s" : "e"), zi.sym);
    e = optionenNasdaq(j, heute());
  }
  if (!e) return meldung(`Keine Optionsdaten für ${zi.sym} – keine Verbindung oder die Quelle kennt den Wert nicht.`);
  e.stand = new Date().toISOString(); e.sym = zi.sym;
  (S.optionsMarkt ||= {})[zi.quelle + ":" + zi.sym] = e; sichern(); zeichnen();
  meldung("Optionsmarkt geladen.");
}
/** Calls (nach oben, gruen) und Puts (nach unten, rot) je Basispreis rund um den Kurs, Linie = Kurs, gestrichelt = Max Pain. */
function optionsBalkenSvg(m) {
  const b = m.balken || [];
  if (b.length < 2) return "";
  const W = 340, H = 150, M = H / 2, max = Math.max(1, ...b.flatMap((e) => [e[1], e[2]])), lo = b[0][0], hi = b.at(-1)[0];
  const x = (k) => 6 + (k - lo) / ((hi - lo) || 1) * (W - 12), bw = Math.max(1.5, Math.min(7, (W - 12) / b.length * 0.7)), zu = verstecktAuch("kurse");
  const zk = (v) => zu ? "•••" : fZahl.format(rund(v, v >= 100 ? 0 : 2));
  const sch = Math.max(1, Math.ceil(b.length / 6));
  return `<svg viewBox="0 0 ${W} ${H + 12}" width="100%" class="optchart" role="img" aria-label="Calls und Puts je Basispreis">
    <line x1="0" x2="${W}" y1="${M}" y2="${M}" stroke="var(--leise)" stroke-width=".6"/>
    ${b.map((e) => `<rect class="optcall" x="${(x(e[0]) - bw / 2).toFixed(1)}" width="${bw.toFixed(1)}" y="${(M - e[1] / max * (M - 4)).toFixed(1)}" height="${(e[1] / max * (M - 4)).toFixed(1)}" fill="var(--plus)"/>`
      + `<rect class="optput" x="${(x(e[0]) - bw / 2).toFixed(1)}" width="${bw.toFixed(1)}" y="${M}" height="${(e[2] / max * (M - 4)).toFixed(1)}" fill="var(--minus)"/>`).join("")}
    ${m.spot >= lo && m.spot <= hi ? `<line x1="${x(m.spot).toFixed(1)}" x2="${x(m.spot).toFixed(1)}" y1="0" y2="${H}" stroke="var(--akzent)" stroke-width="1.4"/>` : ""}
    ${m.verfall?.maxPain >= lo && m.verfall?.maxPain <= hi ? `<line x1="${x(m.verfall.maxPain).toFixed(1)}" x2="${x(m.verfall.maxPain).toFixed(1)}" y1="0" y2="${H}" stroke="var(--warn)" stroke-width="1.2" stroke-dasharray="4 3"/>` : ""}
    ${b.filter((e, k) => k % sch === 0).map((e) => `<text x="${x(e[0]).toFixed(1)}" y="${H + 10}" font-size="8" fill="var(--leise)" text-anchor="middle">${zk(e[0])}</text>`).join("")}
  </svg>`;
}
/** Karte im Detail eines Werts (US-Aktie/ETF, Hebelprodukt auf US-Basiswert, BTC/ETH). */
function optionsMarktKarte(iid, i) {
  usTickerAnstoss(i);
  const zi = optionsZiel(i);
  if (!zi) return "";
  const m = S.optionsMarkt?.[zi.quelle + ":" + zi.sym];
  const knopf = `<button class="knopf klein" data-los="options-markt" data-id="${esc(iid)}">${m ? "🔄 Aktualisieren" : "🎲 Calls und Puts laden"}</button>`;
  const quelle = zi.quelle === "deribit" ? "Deribit (BTC/ETH-Optionen)" : "Nasdaq (US-Optionen, verzögert)";
  if (!m) return `<h2>🎲 Optionsmarkt</h2><section class="karte"><p class="klein" style="margin-top:0">Wie sich der Optionsmarkt für ${esc(zi.sym)}${zi.basis ? " (Basiswert)" : ""} aufstellt: Calls gegen Puts, Put/Call-Verhältnis, Max Pain und erwartete Bewegung bis zum nächsten Verfall – öffentliche Marktdaten von ${quelle}, nur auf Knopfdruck.</p>${knopf}</section>`;
  const zu = verstecktAuch("kurse"), kz = (v) => v == null || !isFinite(v) ? "–" : zu ? "•••" : fZahl.format(rund(v, v >= 100 ? 2 : 4)) + " " + m.einheit;
  const ganz = (v) => fmt({ maximumFractionDigits: m.oiEinheit === "Kontrakte" ? 0 : 1 }).format(v || 0);
  const gesamt = m.oiC + m.oiP, cp = gesamt > 0 ? m.oiC / gesamt * 100 : 50;
  const pc = (p, c) => c > 0 ? fZahl.format(rund(p / c, 2)) : "–";
  const v = m.verfall, tagK = (d) => d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.` : "–";
  const liste = (l) => l.length ? l.map(([k, oi]) => `${kz(k)} <small>(${ganz(oi)})</small>`).join(" · ") : "–";
  return `<h2>🎲 Optionsmarkt</h2>
    <section class="karte" id="options-markt">
      <p class="klein" style="margin-top:0"><b>${esc(zi.sym)}</b>${zi.basis ? " <span>(Basiswert)</span>" : ""} · <span>Kurs</span> ${kz(m.spot)} · <span>${m.verfaelle}</span> <span>Verfälle bis</span> ${tagK(m.bis)}</p>
      <div class="klein"><span>Offene Kontrakte</span> (Open Interest, ${esc(m.oiEinheit === "Kontrakte" ? "Kontrakte" : m.oiEinheit)})</div>
      <div class="opt-balken"><div style="width:${cp.toFixed(1)}%;background:var(--plus)">📈 ${ant(cp)}</div><div style="width:${(100 - cp).toFixed(1)}%;background:var(--minus)">📉 ${ant(100 - cp)}</div></div>
      <div class="klein" style="display:flex;justify-content:space-between"><span>Calls ${ganz(m.oiC)}</span><span>Puts ${ganz(m.oiP)}</span></div>
      <div class="kennzahlen">
        <div><small>Put/Call offen</small><b>${pc(m.oiP, m.oiC)}</b><small>über 1 = mehr Puts</small></div>
        <div><small>${zi.quelle === "deribit" ? "Put/Call Handel 24 Std." : "Put/Call Handel heute"}</small><b>${pc(m.volP, m.volC)}</b><small>Calls ${ganz(m.volC)} · Puts ${ganz(m.volP)}</small></div>
        ${v ? `<div><small>Max Pain ${tagK(v.datum)}</small><b>${kz(v.maxPain)}</b><small>${m.spot > 0 && v.maxPain > 0 ? pct((v.maxPain / m.spot - 1) * 100) + " zum Kurs" : ""}</small></div>` : ""}
        ${v?.move ? `<div><small>Erwartete Bewegung bis ${tagK(v.datum)}</small><b>± ${kz(v.move)}</b><small>± ${fPct.format(rund(v.movePct, 1))} % · ${kz(m.spot - v.move)} – ${kz(m.spot + v.move)}</small></div>` : ""}
      </div>
      ${optionsBalkenSvg(m)}
      <p class="klein" style="margin:2px 0 0"><span>Grün = offene Calls, rot = offene Puts je Basispreis (±15 % um den Kurs)</span> · <span>Linie = Kurs</span>${v?.maxPain ? " · <span>gestrichelt = Max Pain</span>" : ""}</p>
      <p class="klein" style="margin:6px 0 0"><b>Meiste offene Calls:</b> ${liste(m.topC)}<br><b>Meiste offene Puts:</b> ${liste(m.topP)}</p>
      <details class="klein"><summary>Wie lese ich das?</summary>
        <p>Am Optionsmarkt steht hinter jeder Option ein Käufer und ein Verkäufer – „Calls“ heißt also nicht, dass alle long sind. Üblich ist die Lesart: viele Calls = Wetten auf steigende Kurse, viele Puts = Wetten auf fallende Kurse oder Absicherung.</p>
        <p>Put/Call-Verhältnis: Puts geteilt durch Calls. Über 1 = mehr Puts als Calls (eher vorsichtig), unter 1 = mehr Calls. Extreme Werte gelten bei manchen als Gegen-Signal.</p>
        <p>Max Pain: der Kurs, bei dem am nächsten Verfall die meisten Optionen wertlos verfallen. Basispreise mit sehr vielen offenen Kontrakten wirken oft wie Marken, um die sich der Kurs vor dem Verfall bewegt.</p>
        <p>Erwartete Bewegung: Preis von Call + Put am Geld (Straddle) für den nächsten Verfall – so viel Schwankung ist in den Optionspreisen eingepreist, nicht mehr.</p>
      </details>
      <div class="klein warn-t">⚠ Nur Orientierung, ohne Gewähr, keine Anlageberatung. Daten verzögert, offene Kontrakte meist vom Vortag.</div>
      <div class="klein"><span>Quelle</span> <span>${quelle}</span> · <span>Stand</span> ${new Date(m.stand).toLocaleString(LOC_DATUM(), { dateStyle: "short", timeStyle: "short" })} · <span>offline gespeichert</span></div>
      ${knopf}
    </section>`;
}

// ------------------------------------------------------------ 0.127 (Wünsche 17.12.2026)
// 1) Broker zuerst, darunter seine Produkte. Was es überall gibt, steht in einer eigenen Gruppe.
function brokerGruppen() {
  const G = [["Bei vielen Brokern", "", /^(zertifikat|minifuture|faktor|spot_broker|discount|optionsschein|option|future)$/], ["Kraken", "Kraken", /^kraken/], ["Hyperliquid", "Hyperliquid", /^hyperliquid/],
    ["Binance", "Binance", /^binance/], ["Bitunix", "Bitunix", /^bitunix/], ["Bitvavo", "Bitvavo", /^bitvavo/], ["Selbst eintragen", "", /^eigen$/]];
  return G.map(([name, kurz, re]) => [name, HEBEL_BROKER.filter((b) => re.test(b.key)).map((b) => ({ key: b.key, text: kurz ? `${kurz} · ${b.spot ? "Spot" : "Perp"}${b.max ? ` (EU höchstens ${b.max}×)` : ""}` : b.name }))]).filter(([, l]) => l.length);
}

// 2) Vorschläge beim Tippen: erst sofort die eigene Liste (ohne Internet), nach einer kurzen Tipp-Pause zusätzlich Yahoo.
// Onvista nur bei vollständiger WKN/ISIN – der Dienst bremst bei vielen Abfragen.
const vorschlagCache = new Map();
let vorschlagNr = 0, vorschlagUhr = 0;
function vorschlagStop() { vorschlagNr++; clearTimeout(vorschlagUhr); }
async function vorschlagOnline(begriff) {
  const K = begriff.toUpperCase(), kennung = istIsin(K) || istWkn(K), key = K;
  if (vorschlagCache.has(key)) return vorschlagCache.get(key);
  const frage = istWkn(K) ? (await onvistaTreffer(K))[0]?.name || begriff : kennung ? K : begriff;
  const j = await kursHolen(frage, "suche");
  if (!j) return null;
  const l = (j.quotes || []).filter((q) => q.symbol && !/\.TWO$/.test(q.symbol)).map((q) => { const typ = SUCH_TYP[q.quoteType] || "";
    return { symbol: q.symbol, name: q.longname || q.shortname || q.symbol, boerse: q.exchDisp || q.exchange || "", art: q.typeDisp || "", artDe: SUCH_TYP_DE[typ] || "", typ }; });
  if (vorschlagCache.size > 80) vorschlagCache.clear();
  vorschlagCache.set(key, l); return l;
}
/** ziel: "rechner" | "watch" | "notiz". Nur die Trefferliste wird neu gezeichnet – Feld und Tastatur bleiben. */
function vorschlagStarten(ziel, text) {
  vorschlagStop();
  const b = String(text || "").trim(), nr = vorschlagNr;
  if (b.length < 2) return vorschlagZeigen(ziel, []);
  const art = ziel === "rechner" ? ui.rechner?.sucheArt || "alle" : "alle", fest = festeTreffer(b, art);
  const eigen = ziel === "notiz" ? notizProdukte().flatMap(([g, l]) => l.map((x) => ({ ...x, boerse: g }))).filter((x) => x.name.toLowerCase().includes(b.toLowerCase())).slice(0, 5) : [];
  const netz = !!APP && !sicherheitStatus().netzAus;
  vorschlagZeigen(ziel, [...eigen, ...fest], netz);
  if (!netz) return;
  vorschlagUhr = setTimeout(async () => {
    const l = await vorschlagOnline(b);
    if (nr !== vorschlagNr) return;                                   // inzwischen weitergetippt
    const schon = new Set(fest.map((t) => t.symbol)), coins = new Set(fest.filter((t) => t.typ === "krypto").map((t) => t.symbol.replace(/-.*$/, "")));
    const mehr = (l || []).filter((t) => (art === "alle" || t.typ === art) && !schon.has(t.symbol) && !(t.typ === "krypto" && coins.has(t.symbol.replace(/-.*$/, ""))));
    vorschlagZeigen(ziel, [...eigen, ...fest, ...mehr].slice(0, 8), false, l === null);
  }, 450);
}
function vorschlagZeigen(ziel, l, laedt = false, fehler = false) {
  const el = document.getElementById(ziel + "-vorschlag"); if (!el) return;
  l = l.map((t) => ({ ...t, live: true }));
  if (ziel === "rechner") ui.rechnerTreffer = l; else ui.vorschlag = l;
  const attr = ziel === "rechner" ? "data-rechner-treffer" : "data-vorschlag-" + ziel;
  el.innerHTML = (l.length ? `<div class="karte liste" style="margin:0">${l.map((t, i) => `<button type="button" class="zeile" ${attr}="${i}" style="grid-template-columns:1fr auto">
    <span><span class="titel" data-kein-tr>${esc(t.name)}</span><span class="unter">${[t.artDe && `<b>${esc(t.artDe)}</b>`, t.symbol && `<span data-kein-tr>${esc(t.symbol)}</span>`, t.boerse && `<span>${esc(t.boerse)}</span>`].filter(Boolean).join(" · ")}</span></span><span class="rechts">›</span></button>`).join("")}</div>` : "")
    + (laedt ? `<p class="klein" style="margin:4px 0 0">Suche …</p>` : fehler ? `<p class="klein" style="margin:4px 0 0">Keine Verbindung.</p>` : "");
  uebersetzeDom(el);
}

// 3) Notiz: zu welchem Produkt gehört sie? Depots, Watchlist oder Suche.
function notizProdukte() {
  const weg = new Set(), s = (l) => l.filter((x) => x.name && !weg.has(x.bezug) && weg.add(x.bezug)).sort((a, b) => a.name.localeCompare(b.name, "de"));
  return [...Object.values(S.depots || {}).map((d) => [d.name || "Depot", s(Object.entries(d.instrumente || {}).map(([id, i]) => ({ bezug: id, name: i.name || id })))]),
    ["Watchlist", s((S.watchlist || []).map((w) => ({ bezug: "w:" + w.id, name: w.name })))]].filter(([, l]) => l.length);
}
function notizProduktWahl(n) {
  const p = ui.notiz.produkt || { bezug: n.bezug || "", name: n.bezugName || bezugName(n.bezug) }, gr = notizProdukte(), drin = gr.some(([, l]) => l.some((x) => x.bezug === p.bezug));
  return `<label>Zu welchem Produkt?<select data-notiz-produkt>
      <option value="">Allgemein – kein bestimmtes Produkt</option>
      ${p.bezug && !drin ? `<option value="${esc(p.bezug)}" selected>${esc(p.name || bezugName(p.bezug))}</option>` : ""}
      ${gr.map(([g, l]) => `<optgroup label="${esc(g)}">${l.map((x) => `<option value="${esc(x.bezug)}" ${x.bezug === p.bezug ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</optgroup>`).join("")}</select></label>
    <label>Anderes Produkt suchen (Name, ISIN, WKN)<input id="notiz-produkt-suche" type="search" autocomplete="off" placeholder="z. B. Ethereum, Nvidia, DAX"></label>
    <div id="notiz-vorschlag"></div>`;
}
document.addEventListener("input", (ev) => {
  const e = ev.target;
  if (e.id === "notiz-produkt-suche") return vorschlagStarten("notiz", e.value);
  if (e.form?.id === "watch-form" && (e.name === "name" || e.name === "kennung")) return vorschlagStarten("watch", e.value);
});
document.addEventListener("change", (ev) => {
  const s = ev.target; if (s.dataset?.notizProdukt == null || !ui.notiz) return;
  ui.notiz.produkt = { bezug: s.value, name: s.value ? s.selectedOptions[0].textContent : "" };
});
// Enter im Suchfeld der Notiz speichert nicht aus Versehen
document.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.id === "notiz-produkt-suche") ev.preventDefault(); });
document.addEventListener("click", (ev) => {
  let x = ev.target.closest?.("[data-vorschlag-notiz]");
  if (x && ui.notiz) {
    const t = (ui.vorschlag || [])[+x.dataset.vorschlagNotiz]; if (!t) return;
    vorschlagStop(); notizEntwurfMerken(); ui.notiz.produkt = { bezug: t.bezug || "t:" + t.symbol, name: t.name }; return zeichnen();
  }
  x = ev.target.closest?.("[data-vorschlag-watch]");
  if (x) {
    const t = (ui.vorschlag || [])[+x.dataset.vorschlagWatch], f = document.getElementById("watch-form"); if (!t || !f) return;
    vorschlagStop();
    const K = f.elements.kennung.value.trim().toUpperCase();
    f.elements.name.value = t.name; f.elements.ticker.value = t.symbol;
    if (!istIsin(K) && !istWkn(K)) f.elements.kennung.value = t.symbol;
    const art = { aktie: "Aktie", etf: "ETF", krypto: "Krypto", rohstoff: "Rohstoff", index: "Index" }[t.typ]; if (art) f.elements.art.value = art;
    vorschlagZeigen("watch", []); meldung("Übernommen – mit „Speichern“ kommt der Wert auf die Watchlist.");
  }
});

// ------------------------------------------------------------ 0.134: Handy und Desktop-App abgleichen (nur Handy, Gegenstück: server.py /api/extern/handy)
// Verglichen wird nur, was du selbst eingetragen hast. Kurse, News und Geräte-Einstellungen zählen nicht als Änderung.
const ABGL_ALARME = new Set(["alarme", "alarmWeg"]);   // 0.139: je Alarm gilt die juengere Aenderung, deshalb nie eine Rueckfrage
const ABGL_OBEN = new Set(["aktiv", "version", "news", "nachtKerzen", "kiChats", "stimmung", "kryptoMarkt", "optionsMarkt", "originale", "dokumente", "einstellungen"]);
const ABGL_GERAET = ["design", "startseite", "sprache", "alarmKlang", "alarmToene", "alarmToeneRicht", "alarmRichtung", "alarmChart", "toeneG", "eigeneToene", "letzterAbruf", "schluesselStatus", "hinweise", "ki", "kiAnbieter", "einfuehrung", "chartModell"];
const ABGL_KURS = /^(kurs(?!Hand$|Boerse$|Start$).*|verlauf|termine|geaendert|kryptoGeprueft|usTickerStand|gemeldet|zuletztGemeldet|perp)$/;
/** Eindeutiger Text aus den eigenen Eingaben (Schlüssel sortiert, Leeres weggelassen). */
function abglText(x, tiefe = 0, alt = false) {
  if (Array.isArray(x)) return "[" + x.map((y) => abglText(y, tiefe + 1, alt)).join(",") + "]";
  if (!x || typeof x !== "object") return JSON.stringify(x ?? null);
  const kursHand = !!x.kursHand;
  return "{" + Object.keys(x).sort().filter((k) => {
    const w = x[k];
    if (w == null || w === "" || (Array.isArray(w) && !w.length)) return false;
    if (tiefe === 0 && (ABGL_OBEN.has(k) || (alt ? k === "alarmWeg" : ABGL_ALARME.has(k)))) return false;
    if (alt === 2 && /^(g|scharf|aus|ca)$/.test(k)) return false;
    // In Buchungen ist „kurs“ der eigene Kaufkurs und zählt. In Wertpapieren und der Watchlist ist es der Marktkurs.
    if (ABGL_KURS.test(k) && !(k === "kurs" && (kursHand || x.typ && x.instrument))) return false;
    return true;
  }).map((k) => JSON.stringify(k) + ":" + abglText(x[k], tiefe + 1, alt && tiefe === 0 && k === "alarme" ? 2 : alt)).join(",") + "}";
}
/** alt = Rechenweg bis 0.138 (Alarme zaehlten mit): nur fuer den ersten Vergleich nach dem Update. */
function abglKern(s, alt = false) {
  const e = Object.fromEntries(Object.entries(s.einstellungen || {}).filter(([k]) => !ABGL_GERAET.includes(k)));
  const t = abglText(s, 0, alt) + abglText(e, 1, alt);
  let a = 0xdeadbeef, b = 0x41c6ce57;                             // cyrb53, zweimal mit anderem Start: nur Vergleich, kein Schutz
  let c = 0x9e3779b9, d = 0x1b873593;
  for (let i = 0; i < t.length; i++) { const z = t.charCodeAt(i); a = Math.imul(a ^ z, 2654435761); b = Math.imul(b ^ z, 1597334677); c = Math.imul(c ^ z, 3266489909); d = Math.imul(d ^ z, 668265263); }
  return [a, b, c, d].map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}
const abglLeer = (s) => !Object.values(s.depots || {}).some((d) => Object.keys(d.instrumente || {}).length || (d.buchungen || []).length || d.cash != null) && !(s.watchlist || []).length && !(s.alarme || []).length && !(s.notizen || []).length && !(s.sachwerte || []).length;
/** Was ist zu tun? gleich | holen | geben | wahl (beide Seiten geändert). „gemerkt“ = Stand beim letzten Abgleich. */
function abglEntscheid(hier, dort, gemerkt) {
  const h = abglKern(hier), d = abglKern(dort);
  if (h === d) return "gleich";
  if (gemerkt) { if (h === gemerkt || abglKern(hier, true) === gemerkt) return "holen"; if (d === gemerkt || abglKern(dort, true) === gemerkt) return "geben"; return "wahl"; }
  if (abglLeer(hier)) return "holen";                             // neues Handy
  if (abglLeer(dort)) return "geben";
  return "wahl";
}
/** Fremden Stand übernehmen, Eigenes dieses Geräts behalten (Klang, Design, Originaldateien, KI-Chats). */
function abglMischen(dort, hier) {
  const s = JSON.parse(JSON.stringify(dort));
  for (const k of ["originale", "dokumente", "kiChats", "news", "nachtKerzen", "stimmung", "kryptoMarkt", "optionsMarkt"]) { if (hier[k] !== undefined) s[k] = hier[k]; else delete s[k]; }
  s.einstellungen = { ...(s.einstellungen || {}) };
  for (const k of ABGL_GERAET) { const w = (hier.einstellungen || {})[k]; if (w !== undefined) s.einstellungen[k] = w; else delete s.einstellungen[k]; }
  for (const [i, d] of Object.entries(s.depots || {})) { const p = hier.depots?.[i]?.perp; if (p && !(d.perp?.zeit > p.zeit)) d.perp = p; }   // 0.136: offene Futures sind wie Kurse, der neuere Abruf zaehlt
  if (s.depots[hier.aktiv]) s.aktiv = hier.aktiv;
  if (!s.depots[s.aktiv]) s.aktiv = Object.keys(s.depots)[0];
  return s;
}
const abglMerk = () => { try { return JSON.parse(localStorage.getItem("dk-abgleich") || "{}"); } catch { return {}; } };
const abglMerken = (w) => { try { localStorage.setItem("dk-abgleich", JSON.stringify({ ...abglMerk(), ...w })); } catch { /* egal */ } };
const handyStand = () => { try { return APP?.handyAbruf ? JSON.parse(APP.handyLesen()) : null; } catch { return null; } };
const handyRuf = async (anfrage) => {
  const id = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
  const j = await new Promise((ok) => { kursWarten[id] = ok; APP.handyAbruf(JSON.stringify(anfrage), id); setTimeout(() => window.kursAntwort(id, ""), 60000); });
  return j && typeof j === "object" ? j : { error: "keine Antwort" };
};
const abglZahlen = (s) => {
  const dep = Object.values(s.depots || {}).filter((d) => Object.keys(d.instrumente || {}).length || (d.buchungen || []).length || d.cash != null);
  const zeit = Object.values(s.depots || {}).map((d) => d.geaendert || "").sort().pop();
  return { depots: dep.length, buchungen: dep.reduce((n, d) => n + (d.buchungen || []).length, 0), watch: (s.watchlist || []).length, alarme: (s.alarme || []).length, notizen: (s.notizen || []).length, zeit };
};
let abglLaeuft = false;
/** richtung: "" = selbst entscheiden, "holen" | "geben" = von Hand gewählt. leise = automatischer Lauf (nur eindeutige Fälle). */
async function abgleichen(richtung = "", leise = false) {
  const st = handyStand();
  if (!st || !st.adresse || !st.schluessel || abglLaeuft || ui.gesperrt) return;
  abglLaeuft = true;
  const zeig = (art, text) => { ui.abgl = { art, text, zeit: Date.now() }; if (ui.seite === "handy" && !(leise && handyTippt())) zeichnen(); };
  try {
    if (!leise) zeig("lauf", "Daten werden verglichen …");
    const r = await handyRuf({ was: "holen" });
    if (r.error) return zeig("fehler", r.error);
    if (r.gesperrt) return zeig("fehler", "Die Desktop-App ist gesperrt. Bitte dort die PIN eingeben, dann noch einmal abgleichen.");
    abglMerken({ chart: r.chart || "" });
    const dort = r.stand ? alsGesamtstand(JSON.parse(r.stand)) : leererGesamtstand(), m = abglMerk();
    if (ui.gesperrt || leise && ui.alarm) return;
    let tun = abglEntscheid(S, dort, m.kern);
    // 0.139: Alarme und Toene einzeln zusammenfuehren, unabhaengig vom Rest
    const al = alarmeVereinen(S, dort), alHier = alarmeAnders(S, al), tHier = toeneVereinen(dort, S), alDort = [alarmeAnders(dort, al), toeneVereinen(S, dort)].some(Boolean);
    if (alHier || tHier) { Object.assign(S, al); alarmeMerken(); sichern(); if (typeof wachterAbgleich === "function") wachterAbgleich(); if (["watchlist", "alarmeinst"].includes(ui.seite)) zeichnen(); }
    const alarmeGeben = async (rev) => { if (!alDort) return rev; const g = await handyRuf({ was: "geben", rev, stand: JSON.stringify(abglMischen(S, dort)) }); if (g.rev == null) throw new Error("Alarme nicht am Desktop gespeichert"); return g.rev; };
    if (tun !== "gleich" && richtung) tun = richtung;
    if (tun === "gleich") { abglMerken({ kern: abglKern(S), zeit: Date.now() }); ui.abglWahl = null; const f = await dokAbgleich(dort, await alarmeGeben(r.rev)); return f ? zeig("fehler", f) : zeig("ok", "Handy und Desktop sind auf demselben Stand."); }
    if (tun === "wahl") { ui.abglWahl = { hier: abglZahlen(S), dort: abglZahlen(dort) }; return zeig("wahl", "Auf beiden Geräten wurde etwas geändert. Bitte wähle, welcher Stand gelten soll."); }
    if (leise && tun === "holen" && (ui.formular || ui.detail || ui.notiz || ui.watch || ui.alarm || ui.termin || ui.vorschau || ui.vollsicherung || ui.wiederherstellen || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || ""))) return;   // beim Tippen nichts austauschen
    if (tun === "holen") {
      const vorher = abglMerk().vorher;
      if (!APP.handyVorSichern()) return zeig("fehler", "Der jetzige Stand konnte nicht aufgehoben werden, deshalb wurde nichts geändert.");
      S = Object.assign(abglMischen(dort, S), al); oeffnen(S.aktiv); alarmeMerken(); sichern();
      abglMerken({ kern: abglKern(S), zeit: Date.now(), vorher: Date.now(), davor: vorher }); ui.abglWahl = null;
      zeig("ok", "Stand vom Desktop übernommen."); meldung("Stand vom Desktop übernommen.");
      const f = await dokAbgleich(dort, await alarmeGeben(r.rev)); if (f) zeig("fehler", f);
      return ui.seite === "handy" ? undefined : zeichnen();
    }
    const kern = abglKern(S), weg = abglMischen(S, dort), g = await handyRuf({ was: "geben", rev: r.rev, stand: JSON.stringify(weg) });
    if (g.error) return zeig("fehler", g.error);
    if (g.gesperrt) return zeig("fehler", "Die Desktop-App ist gesperrt. Bitte dort die PIN eingeben, dann noch einmal abgleichen.");
    if (g.veraltet) return zeig("fehler", "Am Desktop wurde gerade etwas gespeichert. Bitte noch einmal abgleichen.");
    abglMerken({ kern, zeit: Date.now() }); ui.abglWahl = null;
    zeig("ok", "Stand vom Handy an den Desktop gegeben.");
    const f = await dokAbgleich(weg, g.rev); if (f) zeig("fehler", f);
  } catch (e) { zeig("fehler", "Abgleich abgebrochen, nichts geändert."); protokoll("Abgleich", String(e?.message || e)); } finally { abglLaeuft = false; if (ui.seite === "handy" && !handyTippt()) zeichnen(); }   // Knopf wieder frei
}
const handyTippt = () => !!document.activeElement?.closest?.("#handy-form");
/** Kopierter Verbindungstext vom Desktop: „http://IP:Port|Schlüssel“ (auch mit Leerzeichen oder Zeilenumbruch). */
function handyTextLesen(t) {
  const k = /(?:^|[^a-f0-9])([a-f0-9]{32})(?![a-f0-9])/i.exec(" " + t), a = /https?:\/\/[^\s|]+/i.exec(t);
  return { adresse: a ? a[0].replace(/\/+$/, "") : "", schluessel: k ? k[1].toLowerCase() : "" };
}
function handySeite() {
  const st = handyStand(), m = abglMerk(), e = ui.abgl, w = ui.abglWahl;
  if (!st) return `<h2>Mit Desktop verbinden</h2><section class="karte"><p>Diese Seite gibt es nur in der Handy-App.</p></section>`;
  const da = st.adresse && st.schluessel;
  const wahlKarte = (titel, z, los, knopf) => `<div style="flex:1;min-width:150px"><p style="margin:0"><b>${titel}</b></p><ul class="klein" style="margin:4px 0 8px;padding-left:18px">
      <li>Depots: ${z.depots}</li><li>Buchungen: ${z.buchungen}</li><li>Watchlist-Werte: ${z.watch}</li><li>Alarme: ${z.alarme}</li><li>Notizen: ${z.notizen}</li>${z.zeit ? `<li>Geändert: ${esc(new Date(z.zeit).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}</li>` : ""}</ul>
      <button class="knopf" data-handy="${los}" style="width:100%">${knopf}</button></div>`;
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>Mit Desktop verbinden</span></h2>
    <section class="karte">
      <p style="margin-top:0">Damit haben Handy und Desktop-App dieselben Depots, Buchungen, Alarme, Notizen, Dokumente und dieselbe Watchlist. Das geht nur im eigenen WLAN, ohne Konto und ohne fremden Server. Alles wird verschlüsselt übertragen.</p>
      <p class="klein">Unterwegs klappt es mit einem eigenen VPN ins Heimnetz. Die Adresse bleibt dann dieselbe.</p>
      ${da ? `<p class="klein" style="margin-bottom:0">Verbunden mit <b style="overflow-wrap:anywhere">${esc(st.adresse)}</b>${m.zeit ? `<br>Letzter Abgleich: ${esc(new Date(m.zeit).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}` : ""}</p>` : `
      <ol class="klein" style="margin:0;padding-left:20px"><li>Am Desktop: Mehr → 🔗 Verbindungen → <b>Für das Handy kopieren</b>.</li><li>Den Text aufs Handy bringen, zum Beispiel die Desktop-App kurz im Handy-Browser öffnen und dort kopieren.</li><li>Hier einfügen und auf „Verbinden“ tippen.</li></ol>`}
    </section>
    ${e ? `<section class="karte"><p style="margin:0" role="status">${{ ok: "✅", fehler: "⚠️", wahl: "↔️", lauf: "⏳" }[e.art] || ""} <span>${esc(e.text)}</span></p>
      ${w && e.art === "wahl" ? `<div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:12px">${wahlKarte("📱 Handy", w.hier, "geben", "Handy-Stand nehmen")}${wahlKarte("🖥️ Desktop", w.dort, "holen", "Desktop-Stand nehmen")}</div>
      <p class="klein" style="margin-bottom:0">Der andere Stand wird ersetzt, vorher aber aufgehoben. Du kannst ihn also zurückholen.</p>` : ""}</section>` : ""}
    ${da ? `<section class="karte">
      <button class="knopf haupt" data-handy="los" style="width:100%"${abglLaeuft ? " disabled" : ""}>🔄 Jetzt abgleichen</button>
      <label class="klein" style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" data-handy="auto" style="width:auto"${m.auto === false ? "" : " checked"}> Automatisch abgleichen, solange die App offen ist</label>
      <p class="klein">Hat sich nur auf einem Gerät etwas geändert, wird es übernommen. Bei Änderungen auf beiden Geräten fragt die App.</p>
      ${st.zurueck ? `<button class="knopf" data-handy="zurueck" style="width:100%">↩️ Stand vor dem letzten Holen zurückholen</button>` : ""}
      <button class="knopf" data-handy="trennen" style="width:100%;margin-top:8px">Verbindung trennen</button></section>` : ""}
    <section class="karte"><details${da ? "" : " open"}><summary><b>${da ? "Verbindung ändern" : "Verbinden"}</b></summary>
      <form class="formular" id="handy-form" style="margin-top:10px">
        <label>Text vom Desktop<textarea name="text" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="hier einfügen"></textarea></label>
        <p class="klein" style="margin:0">Oder beides einzeln eintragen:</p>
        <label>Adresse<input name="adresse" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(st.adresse || "")}" placeholder="http://IP-im-Heimnetz:8099"></label>
        <label>Handy-Schlüssel<input name="schluessel" type="password" autocomplete="off" placeholder="${st.schluessel ? "gespeichert (leer lassen = unverändert)" : "32 Zeichen"}"></label>
        <button class="knopf haupt" type="submit" style="width:100%">Verbinden</button></form></details></section>
    <section class="karte"><p class="klein" style="margin:0"><b>Nicht übertragen werden:</b> PIN, API-Schlüssel, Klang- und Design-Einstellungen, KI-Chats und die eingelesenen Import-Dateien. Sie bleiben auf dem jeweiligen Gerät.</p></section>`;
}
document.addEventListener("submit", async (ev) => {
  if (ev.target.id !== "handy-form") return;
  ev.preventDefault();
  const f = ev.target.elements, t = handyTextLesen(f.text.value);
  const fehler = APP.handySetzen(t.adresse || f.adresse.value.trim(), t.schluessel || f.schluessel.value.trim());
  if (fehler) { ui.abgl = { art: "fehler", text: fehler }; return zeichnen(); }
  abglMerken({ kern: "" });                                       // andere Gegenstelle: neu vergleichen
  await abgleichen();
});
document.addEventListener("click", (ev) => {
  const x = ev.target.closest("[data-handy]");
  if (!x || !APP?.handyAbruf) return;
  const los = x.dataset.handy;
  if (los === "auto") return abglMerken({ auto: x.checked });
  if (los === "los") return void abgleichen();
  if (los === "holen" || los === "geben") return void abgleichen(los);
  if (los === "trennen") { if (!confirm("Verbindung zur Desktop-App trennen? Deine Daten bleiben auf beiden Geräten.")) return; APP.handyTrennen(); try { localStorage.removeItem("dk-abgleich"); } catch { /* egal */ } ui.abgl = ui.abglWahl = null; return zeichnen(); }
  if (los === "zurueck") {
    if (!confirm("Den Stand von vor dem letzten Holen wiederherstellen? Der jetzige Stand wird dafür aufgehoben.")) return;
    const roh = APP.handyVorLaden(); if (!roh) { ui.abgl = { art: "fehler", text: "Es ist kein früherer Stand da." }; return zeichnen(); }
    const alt = alsGesamtstand(JSON.parse(roh));
    if (!APP.handyVorSichern()) { ui.abgl = { art: "fehler", text: "Der jetzige Stand konnte nicht aufgehoben werden, deshalb wurde nichts geändert." }; return zeichnen(); }
    const vorher = S; S = alt; oeffnen(S.aktiv); alarmeErsetzt(vorher); sichern(); abglMerken({ auto: false });   // sonst holt der nächste Lauf den Desktop-Stand gleich wieder
    ui.abgl = { art: "ok", text: "Früherer Stand ist wieder da. Der automatische Abgleich ist jetzt aus." }; return zeichnen();
  }
});
// Automatisch: kurz nach dem Öffnen, nach einer Änderung und sonst jede Minute
if (window.Android?.handyAbruf) {
  let zuletzt = 0, kern = "";
  setInterval(() => {
    if (document.hidden || ui.gesperrt || !S?.depots || abglLaeuft) { if (ui.gesperrt) zuletzt = 0; return; }
    const m = abglMerk(); if (m.auto === false || ui.abglWahl || !m.kern) return;
    const alt = Date.now() - zuletzt;
    if (alt < 15000) return;
    const k = abglKern(S), neu = k !== kern && k !== m.kern;
    if (alt < 60000 && !neu) return;
    kern = k; zuletzt = Date.now(); abgleichen("", true);
  }, 5000);
}
