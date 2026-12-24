"use strict";
/* Attrappe der Android-Schnittstelle (nur Tests, nur mit ?attrappe=1): antwortet wie Yahoo/Onvista mit festen Werten, ohne Netz. */
if (new URLSearchParams(location.search).get("attrappe")) {
  // 0.99: stueckweise umwandeln - grosse Antworten (Optionskette ~0,6 MB) sprengen sonst den Aufruf-Stapel
  const b64 = (t) => { const u = new TextEncoder().encode(t); let x = ""; for (let i = 0; i < u.length; i += 8192) x += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(x); };
  const antwort = (id, obj) => setTimeout(() => window.kursAntwort(id, obj == null ? "" : b64(JSON.stringify(obj))), 5);
  const ZERT = { isin: "DE000BE0F1P5", wkn: "BE0F1P", entityType: "BOND", name: "VONTOBEL TURBOP O.END NVIDIA 224,83" };
  window.__aufrufe = []; window.__ablage = {}; window.__ablageNr = 0;
  window.Android = {
    laden: () => "", sichern: () => "ok", version: () => "Test",
    // 0.91: Schluessel-Tresor (nur Ende sichtbar) + Broker-Abgleich (nur lesen) - Antwort aus window.__broker
    schluesselEnde: (d) => ((window.__schluessel || {})[d] || "").slice(-4),
    schluesselSetzen: (d, w) => { (window.__schluessel ||= {})[d] = w || ""; if (!w) delete window.__schluessel[d]; return true; },
    brokerAbruf: (b, id) => { window.__aufrufe.push("brokerAbruf:" + b); antwort(id, (window.__broker || {})[b] || { error: { message: "kein Schluessel" } }); },
    // 0.122: eigene Datendienste + KI – Antworten aus window.__daten["dienst:art"] bzw. window.__kiAntwort
    datenAbruf: (d, art, sym, id) => { window.__aufrufe.push("datenAbruf:" + d + ":" + art + ":" + sym); antwort(id, (window.__daten || {})[d + ":" + art] || { error: { message: "kein Schluessel" } }); },
    kiAnfrage: (a, m, k, id) => { window.__aufrufe.push("kiAnfrage:" + a + ":" + m); window.__kiKoerper = k; antwort(id, window.__kiAntwort ?? null); },
    sicherheitStatus: () => JSON.stringify({ sperre: false, schutz: false, netzAus: false, pin: true, passwort: false, ordner: null, letzte: 0, datei: "" }),
    kurs: (t, id) => { window.__aufrufe.push("kurs:" + t); const S2 = window.__suche;
      if (window.__kursFn) { const r = window.__kursFn(t); if (r !== undefined) return antwort(id, r); }   // 0.100: echte 5-Tage-Antworten
      const p = t === "EURUSD=X" ? [1.1, "USD"] : S2 && S2.kurse[t] ? S2.kurse[t] : null;
      antwort(id, p ? { chart: { result: [{ meta: { regularMarketPrice: p[0], currency: p[1], regularMarketTime: 1763000000 } }] } } : null); },
    suche: (b, id) => { window.__aufrufe.push("suche:" + b); const S2 = window.__suche; antwort(id, { quotes: (S2 && S2.yahoo[b]) || [] }); },
    tageskurse: (t, von, id) => { window.__aufrufe.push("tageskurse:" + t + ":" + von); antwort(id, (window.__tageskurse || {})[t] || null); },   // 0.94
    verlauf: (t, id) => { window.__aufrufe.push("verlauf:" + t); antwort(id, (window.__verlauf || {})[t] || null); },   // 0.94: Notiz-Charts
    termine: (t, id) => { window.__aufrufe.push("termine:" + t); const e = window.__earnings;
      antwort(id, e ? { quoteSummary: { result: [{ calendarEvents: { earnings: { earningsDate: [{ raw: 4074000000 }] } }, earningsHistory: { history: e.quartale }, earnings: { financialsChart: { quarterly: [] } }, summaryDetail: {}, ...(e.mehr || {}) }] } } : null); },
    originalAblegen: (b64) => { const id = "o" + (++window.__ablageNr) + "abcdef12"; window.__ablage[id] = b64; return id; },
    originalLesen: (id) => window.__ablage[id] || "", originalLoeschen: (id) => { delete window.__ablage[id]; }, originalDa: (l) => JSON.stringify(JSON.parse(l).filter((i) => window.__ablage[i])), originalSetzen: (id, b) => { window.__ablage[id] = b; return true; },   // 0.136
    schluessel: () => "", zipExport: (index, name, liesmich) => { window.__zip = { index: JSON.parse(index), name, liesmich }; return "ok"; },
    zipLesen: (b64, pw) => pw !== "richtig" ? JSON.stringify({ fehler: "passwort" }) : JSON.stringify({ daten: window.__zipDaten, index: "[]", originale: 2 }),
    onvistaSuche: (b, id) => { window.__aufrufe.push("onvistaSuche:" + b); const S2 = window.__suche;
      antwort(id, { list: [ZERT.isin, ZERT.wkn].includes(b) ? [{ entityType: ZERT.entityType, isin: ZERT.isin, wkn: ZERT.wkn, name: ZERT.name }] : (S2 && S2.onvista[b]) || [] }); },
    onvistaKurs: (art, isin, id) => { window.__aufrufe.push("onvistaKurs:" + art + ":" + isin);
      if (window.__boerse && window.__boerse[isin]) return antwort(id, window.__boerse[isin]);   // 0.91: Handelsplaetze (quoteList)
      antwort(id, art === ZERT.entityType && isin === ZERT.isin ? { quote: { last: 5.57, isoCurrency: "EUR", datetimeLast: "2026-11-12T19:47:37.913+00:00", market: { name: "Stuttgart" } } } : {}); },
    // 0.90: Derivatedaten (Geld/Brief des Emittenten, Knock-out, Bezugsverhaeltnis) - Aufbau wie api.onvista.de/api/v1/derivatives/ISIN:…/snapshot
    onvistaDerivat: (isin, id) => { window.__aufrufe.push("onvistaDerivat:" + isin);
      if (window.__derivat && window.__derivat[isin]) return antwort(id, window.__derivat[isin]);   // 0.94
      antwort(id, isin === "DE000PU4LL33" ? { bid: { last: 2.8, datetimeLast: "2026-12-01T21:55:00.000+00:00" }, ask: { last: 2.81 },
        derivativesDetails: { nameExerciseRight: "CALL", quanto: false }, derivativesIssuer: { name: "Testbank" },
        derivativesUnderlyingList: { list: [{ coverRatio: 0.1, isoCurrency: "USD", instrument: { isin: "US67066G1040", name: "NVIDIA" },
          derivativesBarrierList: { list: [{ typeBarrier: "KNOCK_OUT", barrier: 126.4689 }, { typeBarrier: "STRIKE", barrier: 126.4689 }] } }] } } : null); },
    // 0.99: Optionsmarkt + Nachtsitzung - Antworten aus window.__optionen["art:SYM"] (echte Daten aus tests/beispieldaten/echt_20261207)
    optionen: (art, sym, id) => { window.__aufrufe.push("optionen:" + art + ":" + sym); antwort(id, (window.__optionen || {})[art + ":" + sym] ?? null); },
    // 0.90: Tageschart mit vor-/nachboerslich (range=1d, includePrePost) - NVDA: Schluss 156,67, nachboerslich 155,31
    chartZeitraum: (t, z, id) => { window.__aufrufe.push("chartZeitraum:" + t + ":" + z);
      if (window.__zeitraum && window.__zeitraum[t + "|" + z]) return antwort(id, window.__zeitraum[t + "|" + z]);   // 0.94
      if (window.__zeitraumFn) { const r = window.__zeitraumFn(t, z); if (r !== undefined) return antwort(id, r); }   // 0.98: freier Zeitraum
      antwort(id, t === "NVDA" && z === "1t" ? { chart: { result: [{ meta: { regularMarketPrice: 156.67, currency: "USD", regularMarketTime: 1764622800,
        currentTradingPeriod: { pre: { start: 1764579600, end: 1764599400 }, regular: { start: 1764599400, end: 1764622800 }, post: { start: 1764622800, end: 1764637200 } } },
        timestamp: [1764622500, 1764630000], indicators: { quote: [{ close: [156.6, 155.31] }] } }] } } : null); },
  };
}
