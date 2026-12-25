"use strict";
/* 0.139 (Wunsch 24.12.): Alarme und Töne nur einmal einstellen – gleich auf Handy, Desktop-App und im Chart Analyst. Lädt nach extras.js.
 * Je Alarm gilt die jüngere Änderung (Feld g, Millisekunden). Gelöschtes bleibt als Merker (S.alarmWeg), sonst käme es vom anderen Gerät zurück.
 * Handy <-> Desktop: in abgleichen() (extras.js). App <-> Chart Analyst: chartAlarme(), am Desktop direkt, am Handy über die verbundene Desktop-App.
 * In den Chart passen nur Marken und Stufen in der Währung des Charts: Coins und US-Aktien in Dollar, Aktien an Euro-Börsen in Euro. Zonen, „Bewegung in %“ und Euro-Alarme auf Coins bleiben in der App. */

// ------------------------------------------------------------ Töne: gleiche Liste wie im Chart (toene.js), Stelle = Nummer der App
const TON_CHART = [null, "zweihoch", "zweitief", "dreifach", "glocke", "aufwaerts", "abwaerts", "klopfen", "sirene", "gong", "kasse", "tropfen", "trommel", "gewinn", "summer", "doppel",
  "wahwah", "rauflang", "runterlang", "raufzwei", "runterzwei", "raufdrei", "runterdrei", "rauftreppe", "runtertreppe", "raufklopf", "runterklopf"];   // 0.141: ab 16
const TON_AUS = 99;
const tonNachChart = (n) => +n === TON_AUS ? "aus" : TON_CHART[+n] || null;
const tonAusChart = (t) => t === "aus" ? TON_AUS : Math.max(0, TON_CHART.indexOf(t || " "));
/** Töne je Ereignis. Ohne eigene Wahl: steigt und fällt verschieden – außer es ist ein Standard-Ton gewählt, dann gilt der. */
function alarmRichtung() {
  const e = EIN().alarmRichtung || {}, eigen = tonGueltig(alarmKlang().standardTon);
  return { hoch: eigen ? 0 : 23, runter: eigen ? 0 : 24, tp: 13, sl: 14, ...e };   // 0.141: rauf steigt hörbar, runter fällt hörbar (vorher 5 und 6)
}
const alarmRolle = (a) => /^\s*(🛑\s*)?(stop|sl\b)/i.test(a.name || "") ? "sl" : /^\s*([🎯💰]\s*)?(ziel|tp\b|take|teilverkauf)/iu.test(a.name || "") ? "tp" : "";
const alarmSeiteHoch = (a) => a.art === "ueber" ? "hoch" : a.art === "unter" ? "runter" : a.art === "stufen" ? (a.ziel >= a.start ? "hoch" : "runter") : a.art === "prozent" ? (a.prozent < 0 ? "runter" : "hoch") : "";
/** Ton eines Werts für eine Richtung (0 = keiner eingestellt). */
const tonVomWert = (kennung, seite) => tonGueltig((EIN().alarmToeneRicht || {})[kennung]?.[seite]) || tonGueltig((EIN().alarmToene || {})[kennung]);
/** Welcher Ton gehört zu diesem Alarm? Eigener Ton > Take-Profit/Stop-Loss > Ton des Werts > steigt/fällt > Standard (0). */
function alarmTonFuer(a, kennung) {
  const r = alarmRichtung(), rolle = alarmRolle(a), seite = alarmSeiteHoch(a);
  return tonGueltig(a.ton) || (rolle && tonGueltig(r[rolle])) || (seite && tonVomWert(kennung, seite)) || tonGueltig((EIN().alarmToene || {})[kennung]) || (seite && tonGueltig(r[seite])) || 0;
}
/** 0.141: Ansage nach dem Ton, z. B. „st_de_btc_hoch“ = „Bitcoin steigt“ (res/raw). Leer = ausgeschaltet oder Alarm ohne Richtung. */
const ANSAGE_NAMEN = ["BTC", "ETH", "SOL", "XRP", "HYPE", "ONDO"];
function alarmAnsage(a, basis) {
  if (EIN().alarmAnsage !== true) return "";
  const was = alarmRolle(a) || alarmSeiteHoch(a), b = String(basis || "").toUpperCase();
  return was ? `st_${sprache() === "en" ? "en" : "de"}_${ANSAGE_NAMEN.includes(b) ? b.toLowerCase() : "kurs"}_${was}` : "";
}
const alarmBasis = (bezug) => { const c = chartWert(bezug); return c && c.q !== "yahoo" ? c.sym.replace(/USDT$/, "") : ""; };
/** Ton eines Alarms jetzt spielen, mit Ansage, wenn sie eingeschaltet ist. */
function alarmHoeren(a) {
  const n = alarmTonFuer(a, alarmWert(a.bezug)?.kennung), s = n === TON_AUS ? "" : alarmAnsage(a, alarmBasis(a.bezug));
  if (s && APP?.tonMitAnsage) return APP.tonMitAnsage(n, alarmKlang().lautstaerke, s);
  tonAnhoeren(n);
}
const toeneGeaendert = () => { (S.einstellungen ||= {}).toeneG = Date.now(); };

// ------------------------------------------------------------ Zeitstempel: sichern() ruft alarmeStempeln(), jede Bearbeitung zählt
let alarmMerk = null;
const ALARM_FELDER = ["name", "bezug", "art", "wert", "von", "bis", "prozent", "basis", "ziel", "start", "feinAb", "grob", "fein", "waehrung", "ton"];
const alarmDruck = (a) => JSON.stringify([...ALARM_FELDER.map((k) => a[k] || null), a.an !== false]);
const alarmMarke = (a) => JSON.stringify([...["bezug", "art", "wert", "ziel", "start", "feinAb", "grob", "fein", "waehrung"].map((k) => a[k] || null), a.an !== false]);
function alarmeMerken() { alarmMerk = { s: S, m: new Map((S.alarme || []).map((a) => [a.id, { druck: alarmDruck(a), marke: alarmMarke(a), g: a.g || 0 }])) }; }
function alarmeStempeln() {
  const l = S.alarme || [], jetzt = Date.now();
  if (alarmMerk?.s !== S) { for (const a of l) a.g ||= Date.parse(a.erstellt) || 1; return alarmeMerken(); }
  const weg = { ...(S.alarmWeg || {}) }, da = new Set(l.map((a) => a.id));
  for (const a of l) {
    const v = alarmMerk.m.get(a.id);
    if (!v || (v.druck !== alarmDruck(a) && (a.g || 0) === v.g)) { a.g = jetzt; if (!v || v.marke !== alarmMarke(a)) { a.scharf = jetzt; if (a.an !== false) delete a.aus; } }
    delete weg[a.id];
  }
  for (const id of alarmMerk.m.keys()) if (!da.has(id) && !weg[id]) weg[id] = jetzt;
  S.alarmWeg = Object.fromEntries(Object.entries(weg).filter(([, g]) => jetzt - g < 60 * 864e5).sort((x, y) => y[1] - x[1]).slice(0, 400));
  alarmeMerken(); chartAlarmeBald();
}
/** Ganzer Stand ersetzt (Sicherung, früherer Stand): seine Alarme gelten ab jetzt überall. */
function alarmeErsetzt(vorher) {
  const jetzt = Date.now(), da = new Set((S.alarme || []).map((a) => a.id)), weg = { ...(S.alarmWeg || {}) };
  for (const a of S.alarme || []) { a.g = jetzt; a.scharf = jetzt; delete weg[a.id]; }
  for (const a of vorher.alarme || []) if (!da.has(a.id)) weg[a.id] = jetzt;
  S.alarmWeg = weg; if (S.einstellungen?.toeneG) S.einstellungen.toeneG = jetzt;
  alarmeMerken(); chartAlarmeBald();
}

// ------------------------------------------------------------ Handy <-> Desktop
function alarmeVereinen(a, b) {
  const weg = { ...(a.alarmWeg || {}) }, m = new Map();
  for (const [id, g] of Object.entries(b.alarmWeg || {})) weg[id] = Math.max(weg[id] || 0, g);
  for (const x of [...(a.alarme || []), ...(b.alarme || [])]) { const da = m.get(x.id); if (!da || (x.g || 0) > (da.g || 0) || (x.g || 0) === (da.g || 0) && (x.aus?.t || 0) > (da.aus?.t || 0)) m.set(x.id, x); }
  for (const x of [...m.values()]) if (weg[x.id] >= (x.g || 0) && weg[x.id]) m.delete(x.id); else delete weg[x.id];
  return { alarme: [...m.values()].map((x) => ({ ...x })), alarmWeg: weg };
}
const alarmeStand = (s) => JSON.stringify([(s.alarme || []).map((a) => a.id + "|" + (a.g || 0) + "|" + alarmDruck(a) + (a.aus ? "|" + a.aus.t : "")).sort(), Object.keys(s.alarmWeg || {}).sort()]);
const alarmeAnders = (s, v) => alarmeStand(s) !== alarmeStand(v);
const TOENE_FELDER = ["alarmToene", "alarmToeneRicht", "alarmRichtung", "alarmChart", "alarmAnsage", "toeneG"];
/** Töne: der Stand mit der jüngeren Änderung gilt. Eigene Tondateien gibt es nur auf dem Handy, das sie hat. */
function toeneVereinen(von, nach) {
  const v = von.einstellungen || {}, n = nach.einstellungen ||= {};
  if (!((v.toeneG || 0) > (n.toeneG || 0))) return false;
  const eigen = Object.entries(n.alarmToene || {}).filter(([, t]) => t >= 101 && t <= 105);
  for (const k of TOENE_FELDER) if (v[k] === undefined) delete n[k]; else n[k] = JSON.parse(JSON.stringify(v[k]));
  for (const [k, t] of eigen) if (!n.alarmToene?.[k]) (n.alarmToene ||= {})[k] = t;
  return true;
}

// ------------------------------------------------------------ App <-> Chart Analyst
const CHART_EURO = /\.(DE|F|SG|MU|BE|DU|HM|HA|PA|AS|MI|MC|BR|VI|HE|IR|LS)$/;
const ALARM_NAMEN = { unter: "Unter-Marke", ueber: "Über-Marke", zone: "Zone", prozent: "Bewegung", stufen: "Stufen" };
/** Wert der App -> { sym, q, w } im Chart oder null. */
function chartWert(bezug) {
  const [typ, a, b] = String(bezug || "").split(":");
  const i = typ === "w" ? (S.watchlist || []).find((x) => x.id === a) : S.depots?.[a]?.instrumente?.[b];
  if (!i) return null;
  let t = String((typ === "b" ? i.derivat?.basisTicker : i.ticker) || "").trim().toUpperCase();
  const k = String(i.kennung || "").trim().toUpperCase(), isin = String(i.isin || "").toUpperCase();
  if (typ !== "b" && i.art === "Krypto" || /-(USD|EUR|USDT|USDC)$/.test(t)) {
    const c = (typ !== "b" && i.art === "Krypto" && [k, isin].find((x) => /^[A-Z0-9]{2,12}$/.test(x) && !istIsin(x))) || t.replace(/-(USD|EUR|USDT|USDC)$/, "").replace(/^([A-Z]{2,10})\d{4,6}$/, "$1");
    return /^[A-Z0-9]{1,15}$/.test(c) ? { sym: c + "USDT", q: "binance", w: "USD" } : null;
  }
  if (!t && !istIsin(k) && !istWkn(k)) t = k;
  if (!/^[A-Z0-9][A-Z0-9.-]{0,15}$/.test(t)) return null;
  return CHART_EURO.test(t) ? { sym: t, q: "yahoo", w: "EUR" } : /\./.test(t) ? null : { sym: t, q: "yahoo", w: "USD" };
}
const chartText = (n) => String(n || "").replace(/[^\p{L}\p{N} .,%:+()/–-]/gu, "").trim().slice(0, 40).trim();
/** Alarm der App im Format des Charts, null = passt nicht in den Chart. */
function alarmZuChart(a) {
  const c = chartWert(a.bezug);
  if (!c || !["unter", "ueber", "stufen"].includes(a.art) || (a.waehrung === "USD" ? "USD" : "EUR") !== c.w) return null;
  const text = Object.values(ALARM_NAMEN).includes(a.name) || a.name === "Alarm" ? "" : chartText(a.name);
  const r = { id: a.id, sym: c.sym, q: a.ca?.sym === c.sym ? a.ca.q : c.q, ton: tonNachChart(a.ton), ...(text ? { text } : {}), t: Date.parse(a.erstellt) || a.g || 1, g: a.g || 1, scharf: a.scharf || a.g || 1, aus: a.aus || null };
  if (a.art === "stufen") return { ...r, art: "stufen", ziel: a.ziel, start: a.start, grob: a.grob, fein: a.fein > 0 ? a.fein : a.grob, feinAb: a.feinAb > 0 ? a.feinAb : null };
  return { ...r, art: "preis", preis: a.wert, richt: a.art === "ueber" ? "hoch" : "runter" };
}
const chartDruck = (x) => JSON.stringify([x.sym, x.art, x.preis || 0, x.richt || "", x.ziel || 0, x.start || 0, x.grob || 0, x.fein || 0, x.feinAb || 0, x.ton || "", x.text || ""]);
/** Passender Wert der App für ein Chart-Symbol; fehlt er, kommt er wie beim Einfügen von Alarmen in die Watchlist (feste Kennung: auf zwei Geräten derselbe). */
function bezugZuChart(sym, q, anlegen) {
  const w = (S.watchlist || []).find((x) => chartWert("w:" + x.id)?.sym === sym);
  if (w) return "w:" + w.id;
  for (const [did, d] of Object.entries(S.depots || {})) if (d.rolle !== "beobachtet") for (const iid of Object.keys(d.instrumente || {})) if (chartWert(`p:${did}:${iid}`)?.sym === sym) return `p:${did}:${iid}`;
  const krypto = /^[A-Z0-9]{1,15}USDT$/.test(sym), k = krypto ? sym.slice(0, -4) : sym;
  if (!krypto && !(q === "yahoo" && /^[A-Z][A-Z0-9]{0,5}(-[A-Z])?$/.test(sym) || CHART_EURO.test(sym))) return "";
  const id = "wc" + k.toLowerCase().replace(/[^a-z0-9]/g, "_");
  if (anlegen) (S.watchlist ||= []).push({ id, aufgenommen: heute(), name: k, kennung: k, art: krypto ? "Krypto" : "Aktie", notiz: "Aus dem Chart Analyst", ...(krypto ? {} : { ticker: k }) });
  return "w:" + id;
}
/** Alarm aus dem Chart als Alarm der App. da = bisherige Fassung. */
function alarmAusChart(x, da) {
  if (x.art !== "stufen" && !x.richt) return null;                    // Richtung klärt erst der Chart-Server
  const bezug = da && chartWert(da.bezug)?.sym === x.sym ? da.bezug : bezugZuChart(x.sym, x.q, true); if (!bezug) return null;
  const art = x.art === "stufen" ? "stufen" : x.richt === "hoch" ? "ueber" : "unter", ton = tonAusChart(x.ton);
  const n = { id: x.id, erstellt: da?.erstellt || new Date(x.t || Date.now()).toLocaleDateString("sv-SE"), name: x.text ? (da && chartText(da.name) === x.text ? da.name : x.text) : ALARM_NAMEN[art], bezug, art, an: true, g: x.g, scharf: x.scharf, ca: { sym: x.sym, q: x.q, ...(da ? (da.ca?.her ? { her: 1 } : {}) : { her: 1 }) } };
  if (chartWert(bezug).w === "USD") n.waehrung = "USD";
  if (ton) n.ton = ton; else if (da?.ton >= 101) n.ton = da.ton;        // eigene Tondatei kennt der Chart nicht
  if (art === "stufen") Object.assign(n, { ziel: x.ziel, start: x.start, grob: x.grob, fein: x.fein }, x.feinAb > 0 ? { feinAb: x.feinAb } : {}); else n.wert = x.preis;
  if (x.aus) { n.aus = x.aus; if (n.ca.her) n.an = false; }
  return n;
}
/** Vergleicht beide Listen, übernimmt Neueres aus dem Chart in S und gibt zurück, was der Chart noch nicht hat. */
function alarmeMitChart(j) {
  const l = alarme(), senden = [], frisch = [], weg = S.alarmWeg ||= {}, dort = new Map((j.alarme || []).map((x) => [x.id, x])), fort = new Map((j.weg || []).map((x) => [x.id, x]));
  let anders = false; const jetzt = Date.now(), ersetze = (a, n) => { l[l.indexOf(a)] = n; anders = true; }, raus = (a, g) => { l.splice(l.indexOf(a), 1); weg[a.id] = g; anders = true; };
  for (const x of dort.values()) {
    const a = l.find((y) => y.id === x.id);
    if (!a) {
      if (weg[x.id] >= x.g) senden.push({ id: x.id, weg: true, g: weg[x.id] });
      else if (!x.aus) { const n = alarmAusChart(x, null); if (n) { l.push(n); delete weg[x.id]; anders = true; } }
      continue;
    }
    const pause = a.an === false && !a.aus, c = alarmZuChart(a);
    if (!pause && c && chartDruck(c) === chartDruck(x)) {              // gleicher Inhalt: nur „ausgelöst“ kann neu sein
      if (!x.aus || a.aus?.t >= x.aus.t) continue;
      if ((a.scharf || 0) < x.aus.t) { a.aus = x.aus; if (a.ca?.her) a.an = false; frisch.push(a); anders = true; } else senden.push(c);   // danach wieder scharf gestellt
    } else if (x.g > (a.g || 0)) { const n = alarmAusChart(x, a); if (n) { ersetze(a, n); if (x.aus && !a.aus) frisch.push(n); } }
    else if (pause) senden.push({ id: a.id, weg: true, pause: true, g: a.g });
    else senden.push(c || { id: a.id, weg: true, pause: true, g: a.g });   // jetzt Zone oder Euro: aus dem Chart nehmen, in der App bleibt er
  }
  for (const a of [...l]) {
    if (dort.has(a.id)) continue;
    const c = alarmZuChart(a), f = fort.get(a.id); if (!c) continue;
    if (f && f.g >= (a.g || 0)) {
      if (f.alt) { if (a.ca?.her) raus(a, f.g); }                      // nach dem Auslösen aufgeräumt: nur Alarme, die aus dem Chart kamen
      else if (f.pause) { if (a.an !== false) { a.an = false; a.g = f.g; anders = true; } }
      else raus(a, f.g);
    } else if (a.an !== false && !a.aus) {
      const w = alarmWert(a.bezug); senden.push(alarmStand(a, w?.kurs).erreicht ? { ...c, aus: { t: jetzt, kurs: alarmKurs(a, w.kurs) } } : c);   // schon erreicht: im Chart nicht noch einmal melden
    }
  }
  return { senden, anders, frisch };
}
/** Töne der App im Format des Charts. alt = Stand des Charts: was die App nicht kennt, bleibt stehen. */
function toeneZuChart(alt) {
  const r = alarmRichtung(), w = { signal: "glocke", lautstaerke: 0.6, hoch: "aufwaerts", runter: "abwaerts", ...(alt || {}) }, sy = { ...(alt?.symbole || {}) };
  for (const k of ["hoch", "runter", "tp", "sl"]) { const t = tonNachChart(tonGueltig(r[k])); if (t) w[k] = t; }
  if (typeof EIN().alarmAnsage === "boolean") w.ansage = EIN().alarmAnsage;
  const fremd = (t) => t && t !== "aus" && !TON_CHART.includes(t) ? t : null;   // 0.141: ein Ton, den erst eine neuere Chart-Version kennt, bleibt stehen
  for (const [kenn, basis] of tonWerte()) {
    const g = (s) => tonNachChart(tonVomWert(kenn, s)), h = g("hoch") || fremd(sy[basis]?.hoch), u = g("runter") || fremd(sy[basis]?.runter);
    if (h || u) sy[basis] = { ...(h ? { hoch: h } : {}), ...(u ? { runter: u } : {}) }; else if (!((EIN().alarmToene || {})[kenn] >= 101)) delete sy[basis];
  }
  return { ...w, symbole: sy };
}
/** Werte mit Kennung (Ticker) und ihrem Kürzel im Chart, z. B. BTC-EUR -> BTC. */
function tonWerte() {
  const m = new Map(), dazu = (b) => { const c = chartWert(b), w = c && alarmWert(b); if (w?.kennung) m.set(w.kennung, c.q === "yahoo" ? c.sym.replace(/[^A-Z0-9.]/g, "") : c.sym.slice(0, -4)); };
  for (const w of S.watchlist || []) dazu("w:" + w.id);
  for (const [did, d] of Object.entries(S.depots || {})) for (const iid of Object.keys(d.instrumente || {})) dazu(`p:${did}:${iid}`);
  return m;
}
function toeneAusChart(t) {
  const e = S.einstellungen ||= {}, r = {}, einfach = { ...(e.alarmToene || {}) }, richt = { ...(e.alarmToeneRicht || {}) };
  for (const k of ["hoch", "runter", "tp", "sl"]) { const n = tonAusChart(t.werte?.[k]); if (n) r[k] = n; else if (t.werte?.[k]) r[k] = 0; }   // 0 = unbekannter Ton: hier Standard, im Chart bleibt er
  if (typeof t.werte?.ansage === "boolean") e.alarmAnsage = t.werte.ansage;
  e.alarmRichtung = { ...(e.alarmRichtung || {}), ...r };
  for (const [kenn, basis] of tonWerte()) {
    const s = t.werte?.symbole?.[basis], h = tonAusChart(s?.hoch), u = tonAusChart(s?.runter);
    if (h && h === u) { einfach[kenn] = h; delete richt[kenn]; } else if (h || u) { richt[kenn] = { hoch: h, runter: u }; delete einfach[kenn]; } else { delete richt[kenn]; if (!(einfach[kenn] >= 101)) delete einfach[kenn]; }
  }
  e.alarmToene = einfach; e.alarmToeneRicht = richt; e.toeneG = t.g;
}
const toeneDruck = (w) => JSON.stringify([w?.ansage === true, w?.hoch, w?.runter, w?.tp, w?.sl, Object.entries(w?.symbole || {}).map(([k, s]) => k + s.hoch + "/" + s.runter).sort()]);

let chartAlUhr = 0, chartAlLaeuft = false; // ui.chartAl = { zeit, zahl, fehler } für die Anzeige
const chartWeg = () => APP?.chartAlarme ? "direkt" : APP?.handyAbruf && handyStand()?.schluessel && abglMerk().auto !== false && abglMerk().chart ? "handy" : "";
async function chartRuf(daten, was = "alarme") {   // 0.141: auch "bilder" (chartbilder.js)
  if (chartWeg() === "handy") return handyRuf({ was, daten });
  const wie = was === "bilder" ? "chartBilder" : "chartAlarme"; if (!APP[wie]) return { verbunden: false };
  const id = "ca" + Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
  const j = await new Promise((ok) => { kursWarten[id] = ok; APP[wie](JSON.stringify(daten), id); setTimeout(() => window.kursAntwort(id, ""), 30000); });
  return j && typeof j === "object" ? j : { error: "keine Antwort" };
}
const chartStoert = () => !!(ui.formular || ui.alarm || ui.notiz || ui.watch === "neu" || ui.termin || ui.vorschau || ui.vollsicherung || ui.wiederherstellen || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || ""));
async function chartAlarme() {
  if (chartAlLaeuft || abglLaeuft || ui.gesperrt || !S?.depots || !chartWeg() || chartStoert()) return;
  chartAlLaeuft = true;
  try {
    let j = await chartRuf(null);
    if (j.verbunden === false) { ui.chartAl = null; return; }
    if (j.error || j.gesperrt || !Array.isArray(j.alarme)) { ui.chartAl = { ...(ui.chartAl || {}), fehler: j.gesperrt ? "gesperrt" : String(j.error || "keine Antwort") }; return; }
    if (chartStoert() || ui.gesperrt || abglLaeuft) return;            // inzwischen wird getippt: beim nächsten Mal
    if (APP.standAktuell && !APP.standAktuell()) { const seite = ui.seite; laden(); ui.seite = seite; zeichnen(); return void chartAlarmeBald(); }   // Handy oder zweites Fenster hat gespeichert: erst den neuen Stand holen
    if (alarmMerk?.s !== S) alarmeStempeln();
    const vor = ui.chartAl?.zeit, { senden, anders, frisch } = alarmeMitChart(j), hier = EIN().toeneG || 0, t = j.toene; let toene = null, neuT = false;
    if (t && t.g > hier) { if (toeneDruck(toeneZuChart(t.werte)) !== toeneDruck(t.werte)) { toeneAusChart(t); neuT = true; } else { (S.einstellungen ||= {}).toeneG = t.g; } }
    else if (hier > (t?.g || 0)) { const w = toeneZuChart(t?.werte); if (!t || toeneDruck(w) !== toeneDruck(t.werte)) toene = { g: hier, werte: w }; }
    if (anders || neuT) { alarmeMerken(); sichern(); if (typeof wachterAbgleich === "function") wachterAbgleich(); }
    if (senden.length || toene) {
      j = await chartRuf({ jetzt: Date.now(), aendern: senden, ...(toene ? { toene } : {}) });
      if (j.error || !Array.isArray(j.alarme)) { ui.chartAl = { ...(ui.chartAl || {}), fehler: String(j.error || "keine Antwort") }; return; }
    }
    ui.chartAl = { zeit: Date.now(), zahl: alarme().filter((a) => a.an !== false && alarmZuChart(a)).length, fehler: "", nur: Array.isArray(j.nurChart) ? j.nurChart.slice(0, 50) : [] };
    if (typeof chartBildNeu === "function") chartBildNeu(j.bild).catch(() => {});
    const neu = frisch.filter((a) => vor || Date.now() - a.aus.t < 36e5);
    if (neu.length) { const a = neu.at(-1); meldung(`🔔 ${neu.length > 1 ? neu.length + " Alarme ausgelöst, zuletzt " : ""}${alarmWert(a.bezug)?.name || ""}: ${alarmBedingung(a)} · ${new Date(a.aus.t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`); if (APP.tonProbe) alarmHoeren(a); }
    if ((anders || neuT) && !chartStoert()) zeichnen();
  } catch (e) { protokoll("Alarme mit dem Chart", String(e?.message || e)); } finally { chartAlLaeuft = false; }
}
function chartAlarmeBald() { if (!chartWeg()) return; clearTimeout(chartAlUhr); chartAlUhr = setTimeout(chartAlarme, 1200); }
/** Eine Zeile unter der Alarm-Liste: was mit dem Chart geteilt ist. */
function chartAlarmZeile() {
  const c = ui.chartAl; if (!chartWeg() || !c) return "";
  return `<p class="klein" id="chart-alarme" style="margin:8px 4px">${c.fehler ? "🔗 <span>Chart Analyst gerade nicht erreichbar. Deine Änderungen werden nachgeholt.</span>" : `🔗 <span>Gleich mit dem Chart Analyst:</span> <b>${c.zahl}</b> <span>Alarme · Stand</span> ${new Date(c.zeit).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`}</p>${chartNurZeilen(c.nur)}`;
}
/** 0.141: Alarme, die es nur im Chart gibt (Bruch + Retest). Hier nur zum Lesen, ändern geht im Chart. */
function chartNurZeilen(l) {
  l = (l || []).filter((x) => x && !x.aus && typeof x.text === "string"); if (!l.length) return "";
  return `<section class="karte" id="chart-nur" style="margin-top:8px"><b>Nur im Chart Analyst</b> <span>(${l.length})</span><p class="klein" style="margin:2px 0 6px">Diese Alarme prüft der Chart Analyst. Ändern kannst du sie dort.</p>${l.map((x) => `<p style="margin:4px 0" data-kein-tr>🔔 ${esc(sprache() === "en" && x.en ? x.en : x.text)}</p>`).join("")}</section>`;
}
setInterval(() => { if (!document.hidden && typeof S !== "undefined" && chartWeg()) chartAlarme(); }, 20000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) chartAlarmeBald(); });
