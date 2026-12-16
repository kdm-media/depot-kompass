"use strict";
/* 0.122: eigene Datendienste (Finnhub, Twelve Data, FMP, Alpha Vantage) und KI-Linien im Trade-Chart.
 * Alles nur auf Knopfdruck. An die Datendienste geht nur das Börsenkürzel; den Schlüssel setzt Java bzw. der Desktop-Server ein.
 * Antworten werden fehlertolerant gelesen: Was ein Dienst nicht liefert, fehlt einfach – nichts wird ergänzt oder geschätzt. */
const DATEN_KNOEPFE = [
  ["finnhub", "termine", "📅 Quartalszahlen-Termin"], ["finnhub", "news", "📰 Schlagzeilen"], ["finnhub", "kennzahlen", "📊 Kennzahlen"],
  ["twelvedata", "kurs", "💵 Kurs"], ["fmp", "bilanz", "📚 Umsatz, Gewinn, Schulden"], ["alphavantage", "kennzahlen", "📊 Kennzahlen"],
];
/** US-Kürzel für die Dienste (Gratis-Pläne: nur US-Börsen). Hebelprodukte über den Basiswert. Schreibweise je Dienst: BRK.B oder BRK-B. */
function datenSymbol(i, dienst = "finnhub") {
  if (!i || i.art === "Krypto") return null;
  for (const t of istHebelBestand(i) ? [i.derivat?.basisTicker] : [i.ticker, i.datenTicker, i.usTicker]) {
    const s = nasdaqSymbol(i, t); if (s) return /^(finnhub|twelvedata)$/.test(dienst) ? s.sym : s.sym.replace(".", "-");
  }
  return null;
}
const datenZahl = (x) => { if (x == null || x === "" || x === "None" || x === "-") return null; const n = +x; return Number.isFinite(n) ? n : null; };
const datenGross = (x) => x == null ? "–" : Math.abs(x) >= 1e9 ? fZahl.format(rund(x / 1e9, 2)) + (sprache() === "en" ? " bn" : " Mrd.") : Math.abs(x) >= 1e6 ? fZahl.format(rund(x / 1e6, 1)) + (sprache() === "en" ? " m" : " Mio.") : fZahl.format(x);

/** Klartext statt Fehlercode; null = Antwort ist brauchbar. t = { status, roh } */
function datenFehler(t) {
  if (!t) return "Keine Antwort – bitte Internetverbindung prüfen.";
  let j = null; try { j = JSON.parse(t.roh); } catch { /* kein JSON */ }
  const m = String((j && !Array.isArray(j) && (j.error || j["Error Message"] || j.Information || j.Note || (j.status === "error" ? j.message : ""))) || ""), code = t.status === 200 && j?.status === "error" ? +j.code : t.status;
  if (code === 429 || /rate limit|requests per day|limit reach|frequency|credits/i.test(m)) return "Das Gratis-Kontingent ist aufgebraucht – bitte später noch einmal.";
  if (code === 402 || code === 403 || /premium|subscription|don't have access|upgrade/i.test(m)) return "Dieser Wert oder diese Abfrage ist im Gratis-Plan des Dienstes nicht enthalten.";
  if (code === 401 || /api ?key/i.test(m)) return "Der Schlüssel ist ungültig – bitte unter ⚙️ → API-Schlüssel prüfen.";
  if (code >= 300 || m) return "Der Dienst liefert zu diesem Wert nichts.";
  return j == null ? "Die Antwort des Dienstes war nicht lesbar." : null;
}

/** Antwort -> { zeilen: [[Name, Wert]], links, termine } oder { fehler } */
function datenLesen(dienst, art, j) {
  if (!j || j.error) { const m = String(j?.error?.message || "");
    return { fehler: /ausgeschaltet/i.test(m) ? "Internet ist in der App ausgeschaltet (⚙️ → Datenschutz)." : /kein schluessel/i.test(m) ? "Für diesen Dienst ist noch kein Schlüssel eingetragen." : "Keine Antwort – bitte Internetverbindung prüfen." }; }
  const t = j.teile || {}, erster = Object.values(t)[0], f = datenFehler(erster); if (f) return { fehler: f };
  const d = Object.fromEntries(Object.entries(t).map(([n, x]) => [n, datenFehler(x) ? null : JSON.parse(x.roh)]));
  const leer = { fehler: "Der Dienst liefert zu diesem Wert nichts." }, z = [], dazu = (n, v, art2 = "zahl") => { v = datenZahl(v); if (v != null) z.push([n, art2 === "pz" ? fPct.format(rund(v, 1)) + " %" : art2 === "gross" ? datenGross(v) : fPct.format(rund(v, 2))]); };
  const erste = (o, ...k) => { for (const x of k) if (datenZahl(o?.[x]) != null) return o[x]; return null; };
  if (art === "termine") {
    const l = (Array.isArray(d.termine?.earningsCalendar) ? d.termine.earningsCalendar : []).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x?.date)).sort((a, b) => a.date.localeCompare(b.date));
    return l.length ? { termine: l.slice(-4).map((x) => ({ datum: x.date, wann: ["bmo", "amc", "dmh"].includes(x.hour) ? x.hour : "", eps: datenZahl(x.epsActual), erwartet: datenZahl(x.epsEstimate), umsatz: datenZahl(x.revenueActual), umsatzErwartet: datenZahl(x.revenueEstimate) })) } : leer;
  }
  if (art === "news") {
    const l = (Array.isArray(d.news) ? d.news : []).filter((x) => x?.headline && /^https:\/\//.test(x.url || "")).sort((a, b) => b.datetime - a.datetime).slice(0, 8);
    return l.length ? { links: l.map((x) => ({ titel: String(x.headline).slice(0, 200), quelle: String(x.source || "").slice(0, 40), url: String(x.url).slice(0, 600), zeit: +x.datetime * 1000 || 0 })) } : leer;
  }
  if (art === "kurs") {
    const k = d.kurs || {}, w = String(k.currency || "").slice(0, 5), c = datenZahl(k.close); if (!(c > 0)) return leer;
    z.push(["Kurs", fZahl.format(rund(c, c >= 1 ? 2 : 4)) + " " + w]);
    const p = datenZahl(k.percent_change); if (p != null) z.push(["Zum Vortag", pct(p)]);
    const h = datenZahl(k.fifty_two_week?.high), l = datenZahl(k.fifty_two_week?.low);
    if (h > 0) z.push(["52-Wochen-Hoch", `${fZahl.format(rund(h, 2))} ${w} (${pct((c / h - 1) * 100)})`]);
    if (l > 0) z.push(["52-Wochen-Tief", `${fZahl.format(rund(l, 2))} ${w} (${pct((c / l - 1) * 100)})`]);
    if (/^\d{4}-\d\d-\d\d/.test(k.datetime || "")) z.push(["Handelstag", datum(k.datetime.slice(0, 10))]);
    return { zeilen: z };
  }
  if (art === "bilanz") {
    const g = (Array.isArray(d.guv) ? d.guv : []).filter((x) => x?.date).sort((a, b) => b.date.localeCompare(a.date)), b = Array.isArray(d.bilanz) ? d.bilanz[0] : null; if (!g.length) return leer;
    const w = String(g[0].reportedCurrency || "").slice(0, 5), mal = (a, o) => datenZahl(a) != null && datenZahl(o) > 0 ? ` (${pct((a / o - 1) * 100)})` : "";
    g.slice(0, 3).forEach((x, k) => z.push([`Umsatz ${datum(x.date)}`, datenGross(datenZahl(x.revenue)) + mal(x.revenue, g[k + 1]?.revenue)], [`Gewinn ${datum(x.date)}`, datenGross(datenZahl(x.netIncome)) + mal(x.netIncome, g[k + 1]?.netIncome)]));
    if (b) { const s = datenZahl(b.totalDebt), c = datenZahl(erste(b, "cashAndShortTermInvestments", "cashAndCashEquivalents")), e = datenZahl(erste(b, "totalStockholdersEquity", "totalEquity"));
      if (s != null) z.push(["Schulden", datenGross(s)]); if (c != null) z.push(["Barmittel", datenGross(c)]); if (e != null) z.push(["Eigenkapital", datenGross(e)]); }
    if (w) z.push(["Währung", w]);
    return { zeilen: z };
  }
  if (dienst === "finnhub") {
    const m = d.kennzahlen?.metric || {};
    dazu("KGV", erste(m, "peTTM", "peBasicExclExtraTTM", "peNormalizedAnnual")); dazu("KBV", erste(m, "pb", "pbQuarterly", "pbAnnual")); dazu("KUV", erste(m, "psTTM", "psAnnual"));
    dazu("Nettomarge", erste(m, "netProfitMarginTTM", "netProfitMarginAnnual"), "pz"); dazu("Eigenkapitalrendite", erste(m, "roeTTM", "roeRfy"), "pz");
    dazu("Umsatzwachstum", erste(m, "revenueGrowthTTMYoy"), "pz"); dazu("Schulden ÷ Eigenkapital", erste(m, "totalDebt/totalEquityQuarterly", "totalDebt/totalEquityAnnual"));
    dazu("Beta", m.beta); dazu("52-Wochen-Hoch", m["52WeekHigh"]); dazu("52-Wochen-Tief", m["52WeekLow"]);
  } else {
    const m = d.kennzahlen || {}, p = (v) => datenZahl(v) == null ? null : datenZahl(v) * 100;
    dazu("KGV", m.PERatio); dazu("KGV erwartet", m.ForwardPE); dazu("KBV", m.PriceToBookRatio); dazu("KUV", m.PriceToSalesRatioTTM); dazu("EV/EBITDA", m.EVToEBITDA);
    dazu("Nettomarge", p(m.ProfitMargin), "pz"); dazu("Eigenkapitalrendite", p(m.ReturnOnEquityTTM), "pz"); dazu("Umsatzwachstum", p(m.QuarterlyRevenueGrowthYOY), "pz");
    dazu("Dividendenrendite", p(m.DividendYield), "pz"); dazu("Beta", m.Beta); dazu("Kursziel der Analysten", m.AnalystTargetPrice); dazu("Umsatz 12 Monate", m.RevenueTTM, "gross");
    if (z.length && m.Currency) z.push(["Währung", String(m.Currency).slice(0, 5)]);
  }
  return z.length ? { zeilen: z } : leer;
}
async function datenHolen(id, dienst, art) {
  const i = D.instrumente[id], key = id + dienst + art, sym = datenSymbol(i, dienst);
  if (!i || !sym || (ui.datenLaeuft ||= {})[key]) return;
  if (!APP?.datenAbruf) return meldung("Nur in der App.");
  if (netzGesperrt()) return;
  ui.datenLaeuft[key] = true; zeichnen();
  const nr = Math.random().toString(36).slice(2).replace(/[^a-z0-9]/g, "");
  const j = await new Promise((ok) => { kursWarten[nr] = ok; APP.datenAbruf(dienst, art, sym, nr); setTimeout(() => window.kursAntwort(nr, ""), 60000); });
  let e; try { e = datenLesen(dienst, art, j); } catch { e = { fehler: "Die Antwort des Dienstes war nicht lesbar." }; }
  delete ui.datenLaeuft[key];
  if (e.fehler) (ui.datenFehler ||= {})[key] = e.fehler;
  else {
    if (ui.datenFehler) delete ui.datenFehler[key];
    (i.dienste ||= {})[dienst + ":" + art] = { ...e, sym, stand: new Date().toISOString() };
    if (e.termine) { const g = istHebelBestand(i) ? i.derivat?.basisTermine : i.termine; if (g) g.wann = { ...(g.wann || {}), ...Object.fromEntries(e.termine.filter((x) => x.wann).map((x) => [x.datum, x.wann])) }; }
    sichern();
  }
  zeichnen();
}
const DATEN_WANN = { bmo: "vorbörslich", amc: "nachbörslich", dmh: "während der Börsenzeit" };
function datenErgebnis(e) {
  const stand = `<p class="klein" style="margin:2px 0 8px"><span>Stand</span> ${new Date(e.stand).toLocaleString(LOC_DATUM(), { dateStyle: "short", timeStyle: "short" })} · <span>offline gespeichert</span></p>`;
  if (e.links) return `<ul class="klein" style="margin:4px 0;padding-left:18px">${e.links.filter((l) => /^https:\/\//.test(l.url)).map((l) => `<li data-kein-tr><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.titel)}</a> <small>${esc(l.quelle)}${+l.zeit > 0 && +l.zeit < 4e12 ? " · " + datum(new Date(+l.zeit).toISOString().slice(0, 10)) : ""}</small></li>`).join("")}</ul>${stand}`;
  if (e.termine) return `<table class="tabelle">${e.termine.map((x) => `<tr><td>${esc(datum(String(x.datum)))}<br><small>${DATEN_WANN[x.wann] || "Uhrzeit offen"}</small></td>
    <td><span>Gewinn je Aktie</span> <b>${x.eps != null ? fZahl.format(x.eps) : "–"}</b><br><small><span>erwartet</span> ${x.erwartet != null ? fZahl.format(rund(x.erwartet, 2)) : "–"}</small></td>
    <td><span>Umsatz</span> <b data-kein-tr>${datenGross(x.umsatz)}</b><br><small><span>erwartet</span> <span data-kein-tr>${datenGross(x.umsatzErwartet)}</span></small></td></tr>`).join("")}</table>${stand}`;
  return `<table class="tabelle">${e.zeilen.map(([n, w]) => `<tr><td>${esc(n)}</td><td data-kein-tr>${esc(w)}</td></tr>`).join("")}</table>${stand}`;
}
/** 0.123 (Fehler 16.12.: Schlüssel gültig, trotzdem keine Daten): Fehlt das US-Kürzel, sucht die Karte danach – oder man trägt es ein. */
const datenSuchwort = (i) => istHebelBestand(i) ? basisSuchworte(i.derivat || {}, i)[0] || "" : nameAusgeschrieben(i.name);
function datenKuerzelWahl(id, i, sym) {
  const k = ui.datenKuerzel?.id === id ? ui.datenKuerzel : null, hebel = istHebelBestand(i);
  return `<p class="klein" style="margin:0 0 8px">${sym ? `<span>Jetzt eingestellt:</span> <b data-kein-tr>${esc(sym)}</b>` : `<b>${hebel ? "Es fehlt das Börsenkürzel des Basiswerts." : "Es fehlt das US-Börsenkürzel."}</b> <span>Deine Schlüssel sind in Ordnung – ohne Kürzel kann die App die Dienste nur nicht fragen.</span>`}</p>
    <div class="formular"><label>${hebel ? "Name oder Kürzel des Basiswerts" : "Firmenname oder US-Kürzel"}<input data-kuerzel-feld autocapitalize="off" autocomplete="off" value="${esc(k?.wort ?? datenSuchwort(i))}" placeholder="z. B. NVIDIA oder NVDA"></label></div>
    <div class="knoepfe" style="margin-top:6px"><button class="knopf haupt" type="button" data-kuerzel-suchen="${esc(id)}" ${k?.laeuft ? "disabled" : ""}>${k?.laeuft ? "⏳ wird geladen …" : "🔎 Kürzel suchen"}</button>${sym ? `<button class="knopf" type="button" data-kuerzel-zu>Abbrechen</button>` : ""}</div>
    ${k?.treffer ? (k.treffer.length ? `<p class="klein" style="margin:8px 0 4px">Passenden Wert antippen:</p>${k.treffer.map((t) => `<button class="knopf" type="button" style="width:100%;margin:3px 0" data-kuerzel-nehmen="${esc(t.sym)}" data-kuerzel-id="${esc(id)}" data-kein-tr><b>${esc(t.sym)}</b> · ${esc(t.name)}</button>`).join("")}` : `<p class="klein warn-t" style="margin:8px 0 0">Nichts an einer US-Börse gefunden – bitte den Firmennamen ausschreiben.</p>`) : ""}
    <p class="klein" style="margin:8px 0 0">Gesucht wird bei Yahoo Finance, gesendet wird nur dieses Wort. Die Gratis-Pläne liefern nur Werte von US-Börsen.</p>`;
}
async function datenKuerzelSuchen(id) {
  const i = D.instrumente[id], wort = String(document.querySelector("[data-kuerzel-feld]")?.value || "").trim().slice(0, 80); if (!i || wort.length < 1) return;
  if (!APP?.suche) return meldung("Nur in der App.");
  if (netzGesperrt()) return;
  const k = ui.datenKuerzel = { id, wort, laeuft: true }; zeichnen();
  const voll = nameAusgeschrieben(wort); let l = [], da = false;
  for (const q of [...new Set([wort, voll])]) {
    const j = await kursHolen(q, "suche"); if (Array.isArray(j?.quotes)) da = true;
    l = (j?.quotes || []).filter((x) => x && US_BOERSEN.has(x.exchange) && ["EQUITY", "ETF"].includes(x.quoteType) && nasdaqSymbol({ art: "Aktie" }, x.symbol)); if (l.length) break;
  }
  if (ui.datenKuerzel !== k) return;
  k.laeuft = false;
  if (da) k.treffer = l.slice(0, 5).map((x) => ({ sym: String(x.symbol), name: String(x.longname || x.shortname || "").slice(0, 60) })); else meldung("Keine Antwort – bitte Internetverbindung prüfen.");
  zeichnen();
}
async function datenKuerzelNehmen(id, sym) {
  const i = D.instrumente[id]; if (!i || !nasdaqSymbol({ art: "Aktie" }, sym)) return;
  ui.datenKuerzel = null;
  if (istHebelBestand(i)) { const d = (i.derivat ||= {}); if (d.basisTicker !== sym) Object.assign(d, { basisTicker: sym, basisKurs: null, basisTermine: null, ausser: null }); sichern(); zeichnen(); if (!netzGesperrt()) { try { await derivatAktualisieren(i); } catch { /* Kurs kommt beim nächsten Aktualisieren */ } } }
  else i.datenTicker = sym;
  sichern(); zeichnen(); meldung("Kürzel gespeichert: " + sym);
}
function datenKarte(id, i) {
  const da = DATEN_KNOEPFE.filter(([d]) => schluesselEnde(d)); if (!da.length || !i || i.art === "Krypto") return "";
  const sym = datenSymbol(i);
  return `<h2>🔑 Eigene Datendienste</h2><section class="karte" id="daten-karte">
    ${!sym || ui.datenKuerzel?.id === id ? datenKuerzelWahl(id, i, sym)
      : `<p class="klein" style="margin:0 0 8px"><b data-kein-tr>${esc(sym)}</b>${istHebelBestand(i) ? " <span>(Basiswert)</span>" : ""} · <span>Nur auf Knopfdruck, mit deinem eigenen Schlüssel. Gesendet wird nur das Börsenkürzel.</span>${nasdaqSymbol(i, i.ticker) && !istHebelBestand(i) ? "" : ` <button class="knopf klein" type="button" data-kuerzel-offen="${esc(id)}">✎ Kürzel ändern</button>`}</p>
      ${da.map(([d, a, t]) => { const key = id + d + a, e = i.dienste?.[d + ":" + a], f = ui.datenFehler?.[key];
        return `<div class="daten-dienst"><button class="knopf" type="button" style="width:100%;margin:4px 0" data-daten-holen="${d}|${a}" data-daten-id="${esc(id)}" ${ui.datenLaeuft?.[key] ? "disabled" : ""}>${ui.datenLaeuft?.[key] ? "⏳ wird geladen …" : `<span>${t}</span> <small data-kein-tr>(${dienstName(d)})</small>`}</button>
          ${f ? `<p class="klein warn-t" style="margin:2px 0 6px">${f}</p>` : ""}${e && e.sym === datenSymbol(i, d) ? (a === "kurs" && verstecktAuch("kurse") ? `<p class="klein">Kurse sind ausgeblendet.</p>` : datenErgebnis(e)) : ""}</div>`; }).join("")}
      <p class="klein" style="margin:6px 0 0">Angaben der Dienste, ohne Gewähr. Keine Anlageberatung.</p>`}
  </section>`;
}

// ------------------------------------------------------------ KI zeichnet in den Trade-Chart (Wunsch 07.12.)
// Gesendet werden nur Kürzel und Kerzen – keine Stückzahl, kein Einstand, keine Beträge. Die Antwort ist reines JSON und wird streng geprüft.
const KI_LINIEN = { widerstand: ["Widerstand", "#b07cff"], unterstuetzung: ["Unterstützung", "#b07cff"], marke: ["Marke", "#b07cff"] };
const kiLinienFuer = (i, x) => { const k = i?.kiLinien; return k && k.ticker === x.q.ticker && k.einheit === x.q.einheit ? k : null; };
function kiChartText(i, x) {
  const s = (v) => +(+v).toPrecision(6), pk = x.pk.slice(-120);
  return `${sprache() === "en" ? "Write the texts in English." : "Schreibe die Texte auf Deutsch."}
Wert: ${x.q.ticker}, Kurse in ${x.q.einheit === "€" ? "EUR" : x.q.einheit || "Kurswährung"}. Letzter Kurs: ${x.jetzt > 0 ? s(x.jetzt) : s(pk.at(-1)[1])}.
Kerzen (Zeit;Eröffnung;Hoch;Tief;Schluss), älteste zuerst:
${pk.map((p) => [p[0], ...[p[2], p[3], p[4], p[1]].map((v) => v > 0 ? s(v) : "")].join(";")).join("\n")}

Aufgabe: Nenne die wichtigsten Kursmarken aus genau diesen Kerzen – höchstens 6. Nimm nur Marken, die sich in den Daten zeigen (mehrfach berührte Hochs und Tiefs, Ausbruchsstellen, enge Handelsspannen). Keine Kauf- oder Verkaufsempfehlung.
Antworte NUR mit JSON, ohne weiteren Text, in dieser Form:
{"linien":[{"art":"widerstand|unterstuetzung|marke","kurs":123.4,"grund":"höchstens 12 Wörter"}],"fazit":"höchstens 2 kurze Sätze zur Lage im Chart"}`;
}
const KI_CHART_SYSTEM = "Du liest Kurscharts und gibst ausschließlich gültiges JSON aus. Nutze nur die gesendeten Kerzen, erfinde keine Kurse. / You read price charts and output valid JSON only. Use only the candles sent.";
/** JSON aus der Antwort holen und prüfen: nur Kurse nahe der gezeigten Spanne, höchstens 6, Texte gekürzt, Doppelte raus. */
function kiLinienLesen(text, x) {
  const a = String(text || ""), v = a.indexOf("{"), b = a.lastIndexOf("}"); if (v < 0 || b <= v) return null;
  let j; try { j = JSON.parse(a.slice(v, b + 1)); } catch { return null; }
  const h = Math.max(...x.pk.map((p) => p[3] > 0 ? p[3] : p[1])), t = Math.min(...x.pk.map((p) => p[4] > 0 ? p[4] : p[1])), sp = h - t, jetzt = x.jetzt > 0 ? x.jetzt : x.pk.at(-1)[1], aus = [];
  for (const l of Array.isArray(j?.linien) ? j.linien : []) {
    const k = typeof l?.kurs === "number" ? l.kurs : NaN;
    if (!(k > 0) || k < t - 0.25 * sp || k > h + 0.25 * sp || aus.some((q) => Math.abs(q.kurs / k - 1) < 0.001)) continue;
    const art = l.art === "marke" ? "marke" : k >= jetzt ? "widerstand" : "unterstuetzung";   // die Seite bestimmt der Kurs, nicht die KI
    aus.push({ art, kurs: k, grund: String(l.grund || "").replace(/\s+/g, " ").slice(0, 140) });
    if (aus.length === 6) break;
  }
  return aus.length ? { linien: aus.sort((p, q) => q.kurs - p.kurs), fazit: String(j.fazit || "").replace(/\s+/g, " ").slice(0, 400) } : null;
}
async function kiChartZeichnen(id) {
  const i = D.instrumente[id], p = positionen().liste.find((y) => y.id === id); if (!i || !p || ui.kiChartLaeuft) return;
  if (!EIN().ki) return meldung("Die KI ist ausgeschaltet (⚙️ → Einstellungen → Zusatzmodule).");
  if (!APP) return meldung("Nur in der App.");
  if (netzGesperrt()) return;
  const a = kiAnbieter(), m = kiModell(a), x = tradeDaten(p, i, id);
  if (!schluesselEnde(a)) return meldung("Bitte erst einen Schlüssel eintragen (⚙️ → API-Schlüssel).");
  if (!m) return meldung("Bitte erst auf der KI-Seite „Modelle laden“ und ein Modell wählen.");
  if (x.pk.length < 20) return meldung("Für die KI braucht es mindestens 20 Kerzen – bitte einen längeren Zeitraum wählen.");
  ui.kiChartLaeuft = id; zeichnen();
  const j = await kiAufruf(a, m, JSON.stringify(kiKoerper(a, m, [{ rolle: "nutzer", text: kiChartText(i, x) }], KI_CHART_SYSTEM)));
  const text = kiAntwortText(a, j), e = text ? kiLinienLesen(text, x) : null;
  ui.kiChartLaeuft = null;
  if (e) { i.kiLinien = { ...e, ticker: x.q.ticker, einheit: x.q.einheit, modell: m, stand: new Date().toISOString() }; sichern(); }
  zeichnen();
  meldung(e ? "KI-Linien sind eingezeichnet." : text ? "Die KI hat keine brauchbaren Marken geliefert – bitte nochmal versuchen oder ein anderes Modell wählen." : kiFehler(j, a));
}
/** Linien im SVG: o = { y(v), x1, lo, hi, kurs(v), fs } */
function kiLinienSvg(k, o) {
  if (!k) return "";
  const platz = [];
  return k.linien.filter((l) => l.kurs >= o.lo && l.kurs <= o.hi).map((l) => { const y = +o.y(l.kurs), frei = platz.every((q) => Math.abs(q - y) >= 9), f = (KI_LINIEN[l.art] || KI_LINIEN.marke)[1]; if (frei) platz.push(y);
    return `<g class="ki-linie"><line x1="0" x2="${o.x1}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${f}" stroke-width="1.2" stroke-dasharray="7 3"/>${frei ? `<text x="${o.x1 - 62}" y="${(y - 2.5).toFixed(1)}" font-size="${o.fs || 8}" text-anchor="end" fill="${f}" stroke="var(--grund)" stroke-width="2" paint-order="stroke">KI ${o.kurs(l.kurs)}</text>` : ""}</g>`; }).join("");
}
function kiChartKarte(i, x, id, kz) {
  if (!EIN().ki || x.pk.length < 2) return "";
  const k = kiLinienFuer(i, x), l = ui.kiChartLaeuft === id, zu = verstecktAuch("kurse");
  return `<div class="ki-chart" style="margin-top:8px"><div class="knoepfe"><button class="knopf" type="button" data-ki-chart="${esc(id)}" ${l ? "disabled" : ""}>${l ? "⏳ KI liest den Chart …" : k ? "🤖 KI neu zeichnen lassen" : "🤖 KI einzeichnen lassen"}</button>
      ${k ? `<button class="knopf" type="button" data-ki-chart-weg="${esc(id)}">KI-Linien entfernen</button>` : ""}</div>
    ${k ? `<table class="tabelle" style="margin-top:6px">${k.linien.map((q) => `<tr><td><span style="color:${KI_LINIEN.marke[1]}">${(KI_LINIEN[q.art] || KI_LINIEN.marke)[0]}</span><br><b>${kz(q.kurs)}</b></td><td data-kein-tr>${zu ? "•••" : esc(q.grund)}</td><td><button class="knopf klein" type="button" data-ki-linie="${+q.kurs}" data-ki-linie-id="${esc(id)}" aria-label="Als eigene Linie übernehmen">+</button></td></tr>`).join("")}</table>
      ${k.fazit && !zu ? `<p class="klein" style="margin:6px 0 0" data-kein-tr>${esc(k.fazit)}</p>` : ""}
      <p class="klein" style="margin:4px 0 0"><span>Von der KI gezeichnet</span> <span data-kein-tr>(${esc(k.modell)})</span> · <span>Stand</span> ${new Date(k.stand).toLocaleString(LOC_DATUM(), { dateStyle: "short", timeStyle: "short" })} · <span>Kann falsch liegen. + übernimmt die Marke als eigene Linie.</span></p>` : ""}
    <details class="klein" style="margin-top:4px"><summary>Was wird gesendet?</summary><p>Nur das Kürzel und die letzten bis zu 120 Kerzen des Charts – an den Anbieter, den du auf der KI-Seite gewählt hast. Keine Stückzahl, kein Einstand, keine Beträge.</p></details></div>`;
}
document.addEventListener("click", (ev) => {
  let b = ev.target.closest?.("[data-kuerzel-suchen]"); if (b) return datenKuerzelSuchen(b.dataset.kuerzelSuchen);
  if ((b = ev.target.closest?.("[data-kuerzel-nehmen]"))) return datenKuerzelNehmen(b.dataset.kuerzelId, b.dataset.kuerzelNehmen);
  if ((b = ev.target.closest?.("[data-kuerzel-offen]"))) { ui.datenKuerzel = { id: b.dataset.kuerzelOffen }; return zeichnen(); }
  if (ev.target.closest?.("[data-kuerzel-zu]")) { ui.datenKuerzel = null; return zeichnen(); }
  b = ev.target.closest?.("[data-daten-holen]"); if (b) { const [d, a] = b.dataset.datenHolen.split("|"); return datenHolen(b.dataset.datenId, d, a); }
  if ((b = ev.target.closest?.("[data-ki-chart]"))) return kiChartZeichnen(b.dataset.kiChart);
  if ((b = ev.target.closest?.("[data-ki-chart-weg]"))) { const i = D.instrumente[b.dataset.kiChartWeg]; if (i) { delete i.kiLinien; sichern(); zeichnen(); } return; }
  if ((b = ev.target.closest?.("[data-ki-linie]"))) { ui.tradeTipp = { id: b.dataset.kiLinieId, kurs: +b.dataset.kiLinie }; zeichnen(); document.querySelector(".trade-neu")?.scrollIntoView?.({ block: "center" }); }
});
