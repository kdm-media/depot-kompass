// Testlauf Depot-Kompass - laeuft in der Testseite (headless Chromium) und
// meldet das Ergebnis per Seitentitel bzw. postMessage an den Rahmen.
// Sollwerte: tests/erwartet.json (Python, unabhaengig gerechnet).
"use strict";

const nah = (a, b, tol = 0.011) => Math.abs(a - b) <= tol;
// 0.78: 4h-Kerzen fuer den Fibonacci-Test (Sollwerte mit Python gerechnet: Hoch 119,5, Tief 81,5, 61,8 % = 96,016, Pivot 106,333)
const KERZEN_078 = [[1795000000,101,102.5,98.5,100],[1795014400,100,101.5,96.5,98],[1795028800,98,99.5,94.5,96],[1795043200,96,97.5,91.5,93],[1795057600,93,94.5,88.5,90],[1795072000,90,91.5,86.5,88],[1795086400,88,89.5,83.5,85],[1795100800,85,86.5,81.5,83],[1795115200,83,87.5,81.5,86],[1795129600,86,90.5,84.5,89],[1795144000,89,93.5,87.5,92],[1795158400,92,96.5,90.5,95],[1795172800,95,100.5,93.5,99],[1795187200,99,104.5,97.5,103],[1795201600,103,108.5,101.5,107],[1795216000,107,112.5,105.5,111],[1795230400,111,116.5,109.5,115],[1795244800,115,119.5,113.5,118],[1795259200,118,119.5,114.5,116],[1795273600,116,117.5,111.5,113],[1795288000,113,114.5,108.5,110],[1795302400,110,111.5,106.5,108],[1795316800,108,110.5,106.5,109],[1795331200,109,112.5,107.5,111],[1795345600,111,112.5,108.5,110],[1795360000,110,111.5,106.5,108],[1795374400,108,109.5,104.5,106],[1795388800,106,108.5,104.5,107],[1795403200,107,108.5,103.5,105],[1795417600,105,106.5,102.5,104]];
const kmTest = (sym) => ({ stand: "2026-11-23T01:00:00Z", sym, kraken: { long: 69.3, short: 30.7, oi: 1964.46, mark: 60950, funding: 0.0002 }, binance: { long: 66.91, short: 33.09, oi: 93109.24 }, fibo: fibo4h(KERZEN_078) });

async function datei(name, ordner = "beispieldaten/") { return (await fetch(ordner + name)).text(); }

async function importiere(text, name, alles = true, konto = null) {
  ui.einfuehrung = null; ui.seite = "daten";
  ui.vorschau = erkennen(text, name); zeichnen();
  if (alles && document.querySelector('[data-umfang="alles"]')) document.querySelector('[data-umfang="alles"]').click();
  if (konto) {                       // wie von Hand: Kontoname in der Vorschau aendern
    const f = document.getElementById("vorschau-konto");
    f.value = konto; f.dispatchEvent(new Event("change", { bubbles: true }));
  }
  const v = ui.vorschau, n = v.buchungen.filter((b) => !b.ueberspringen).length;
  vorschauUebernehmen();
  return { format: v.format, n, ziel: v.ziel };
}

async function beispielStand() {
  localStorage.clear();
  S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1");
  await importiere(await datei("tr_beispiel.csv"), "Transaktionsexport.csv");
  await importiere(await datei("kraken_ledger.csv"), "ledgers.csv");
  oeffnen("d1");
}

async function rechnen() {
  const soll = await (await fetch("erwartet.json")).json();
  const f = [];
  const pruefe = (ok, text) => { if (!ok) f.push(text); };

  await beispielStand();
  // --- Trade Republic
  const b = bestand();
  for (const [isin, [st, ein]] of Object.entries(soll.tr.positionen)) {
    const p = Object.values(b).find((x) => x.instrument === isin);
    pruefe(p && nah(p.stueck, st, 1e-9), `TR ${isin}: Stück ${p?.stueck} statt ${st}`);
    pruefe(p && nah(p.einstand, ein), `TR ${isin}: Einstand ${p?.einstand} statt ${ein}`);
  }
  const real = Object.values(b).reduce((s, x) => s + x.realisiert, 0);
  const div = Object.values(b).reduce((s, x) => s + x.dividenden, 0);
  pruefe(nah(real, soll.tr.realisiert), `TR realisiert ${real} statt ${soll.tr.realisiert}`);
  pruefe(nah(div, soll.tr.dividenden), `TR Dividenden ${div} statt ${soll.tr.dividenden}`);
  pruefe(nah(kontoStand().stand, soll.tr.konto), `TR Konto ${kontoStand().stand} statt ${soll.tr.konto}`);
  const tage = gvJeTag(["d1"]);
  for (const [d, g] of Object.entries(soll.tr.tage)) pruefe(tage[d] && nah(tage[d].gv, g), `G/V ${d}: ${tage[d]?.gv} statt ${g}`);
  pruefe(Object.keys(tage).length === Object.keys(soll.tr.tage).length, `G/V-Tage: ${Object.keys(tage).length}`);

  // --- doppelt importieren darf nichts aendern
  const vorher = D.buchungen.length;
  const r = await importiere(await datei("tr_beispiel.csv"), "Transaktionsexport.csv");
  oeffnen(r.ziel === "neu" ? "d1" : r.ziel);
  pruefe(D.buchungen.length === vorher, `Doppelimport: ${D.buchungen.length - vorher} neue Buchungen`);

  // --- Kraken: eigenes Depot, Bestand, Konto, Haltefristen (FIFO)
  const kid = Object.keys(S.depots).find((id) => S.depots[id].name === "Kraken");
  pruefe(!!kid, "Kraken-Depot nicht automatisch angelegt");
  if (kid) {
    oeffnen(kid);
    const ada = Object.values(bestand()).find((x) => x.instrument === "ADA");
    pruefe(ada && nah(ada.stueck, soll.kraken.ada[0], 1e-9) && nah(ada.einstand, soll.kraken.ada[1], 1e-3) && nah(ada.realisiert, soll.kraken.ada[2], 1e-3),
      `Kraken ADA ${JSON.stringify(ada && [ada.stueck, ada.einstand, ada.realisiert])} statt ${soll.kraken.ada}`);
    pruefe(nah(kontoStand().stand, soll.kraken.konto), `Kraken Konto ${kontoStand().stand} statt ${soll.kraken.konto}`);
    const hf = haltefristen().filter((x) => x.instrument === "ADA").map((x) => [x.kauf, rund(x.stueck, 8), x.ende]);
    pruefe(JSON.stringify(hf) === JSON.stringify(soll.kraken.haltefristen), `Haltefristen ${JSON.stringify(hf)}`);
    oeffnen("d1");
  }

  // --- Wertverlauf, Drawdown, KGV (kuenstliches Depot)
  const t0 = Date.UTC(2026, 0, 5) / 1000, w = 7 * 86400;
  S.depots.v = neuesDepot("Verlauf", "beobachtet"); oeffnen("v");
  D.instrumente.A = { name: "Test", art: "Aktie", kurs: 120, faktorEUR: 1,
    verlauf: { punkte: [100, 110, 99, 120].map((c, k) => [t0 + k * w, c]).concat(Array.from({ length: 8 }, (_, k) => [t0 + (4 + k) * w, 120])) } };
  const tag = (k) => new Date((t0 + k * w) * 1000).toISOString().slice(0, 10);
  D.buchungen = [{ nr: 1, typ: "kauf", datum: tag(0), instrument: "A", konto: "K", stueck: 1, kurs: 100 },
                 { nr: 2, typ: "kauf", datum: tag(2), instrument: "A", konto: "K", stueck: 1, kurs: 99 }];
  const v = wertverlauf(["v"]).gesamt;
  pruefe(JSON.stringify(v.index.slice(0, 4).map((x) => rund(x, 4))) === JSON.stringify(soll.verlauf.index), `Index ${v.index.slice(0, 4)}`);
  pruefe(nah(v.rendite * 100, soll.verlauf.rendite, 1e-3), `Rendite ${v.rendite * 100}`);
  pruefe(nah(v.drawdown * 100, soll.verlauf.drawdown, 1e-3), `Drawdown ${v.drawdown * 100}`);
  const kgv = depotKgv([{ wert: 600, inst: { art: "Aktie", termine: { kgv: 20 } } }, { wert: 400, inst: { art: "Aktie", termine: { kgv: 10 } } }]);
  pruefe(nah(kgv.kgv, soll.kgv, 1e-3), `KGV ${kgv.kgv}`);
  delete S.depots.v; oeffnen("d1");

  // --- Sachwerte: Kaufpreis mit Wertverlust, oder Wert von Hand; zaehlen nur im Gesamtvermoegen
  const vor2 = new Date(Date.now() - 2 * 365.25 * 864e5).toISOString().slice(0, 10);
  S.sachwerte = [{ id: "s1", name: "Laptop", art: "Technik", kaufdatum: vor2, kaufpreis: 2000, verlust: 25, wert: null },
                 { id: "s2", name: "Kamera", art: "Technik", kaufdatum: "", kaufpreis: 900, verlust: 25, wert: 500 }];
  pruefe(nah(sachwerteSumme(), 2000 * 0.75 ** 2 + 500, 0.5), `Sachwerte ${sachwerteSumme()} statt ${2000 * 0.75 ** 2 + 500}`);
  ui.seite = "depots"; zeichnen();
  pruefe(/Gesamtvermögen \(Depots \+ Cash \+ Sachwerte\)/.test(document.getElementById("inhalt").innerHTML), "Sachwerte fehlen im Gesamtvermögen");
  pruefe(!!document.querySelector(".fuss-hinweis"), "Hinweis keine Anlageberatung/Garantie fehlt");

  // --- Eigene News-Quelle (RSS + Atom), Filter auf eigene Werte
  const rss = `<?xml version="1.0"?><rss><channel><item><title>Alpha AG baut neues Werk in der Region</title><link>https://zeitung.example/1</link>
    <pubDate>Tue, 03 Nov 2026 08:00:00 GMT</pubDate></item><item><title>Stadtfest am Wochenende</title><link>https://zeitung.example/2</link></item></channel></rss>`;
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom-Meldung</title><link href="https://blog.example/a"/><updated>2026-11-01T10:00:00Z</updated></entry></feed>`;
  const zl = [["Alpha AG", { name: "Alpha AG", ticker: "" }]];
  const nur = eigeneQuelleAuswerten({ name: "Regional", alle: false }, rss, zl), alles = eigeneQuelleAuswerten({ name: "Regional", alle: true }, rss, zl);
  pruefe(nur.length === 1 && nur[0].bezug === "Alpha AG" && alles.length === 2, `Eigene Quelle: ${nur.length}/${alles.length}`);
  const at = rssEintraege(atom);
  pruefe(at.length === 1 && at[0].link === "https://blog.example/a" && at[0].zeit > 0, "Atom-Feed nicht gelesen");

  // --- Stichtag-Depot (nur bestand.csv, Vorgabe 08.11.: "bei DB fehlt der Chart")
  {
    const vor = S.aktiv;
    S.depots.st = neuesDepot("Stichtag", "eigen"); oeffnen("st");
    const t0s = Date.UTC(2025, 10, 3) / 1000;
    D.instrumente.X = { name: "Stichtag AG", art: "Aktie", kurs: 150, faktorEUR: 1, verlauf: { punkte: Array.from({ length: 53 }, (_, k) => [t0s + k * 7 * 86400, 100 + k]) } };
    D.buchungen = [{ nr: 1, typ: "einbuchung", datum: heute(), instrument: "X", konto: "K", stueck: 10, einstand: 1000, kurs: 150 }];
    ui.alle = false; zeige("uebersicht");
    const svg = document.querySelector("#inhalt .wertchart svg");
    pruefe(!!svg && /heutiger Bestand/.test(document.getElementById("inhalt").textContent), "Stichtag-Depot: kein Chart des heutigen Bestands");
    const bv = bestandVerlauf(["st"]);
    pruefe(bv && nah(bv.wert[0], 1000) && nah(bv.wert.at(-1), 1520), `Stichtag-Verlauf ${bv && [bv.wert[0], bv.wert.at(-1)]}`);
    delete D.instrumente.X.verlauf; zeige("uebersicht");
    pruefe(!!document.querySelector("#inhalt .wertchart svg"), "Stichtag ohne Kurse: kein Chart");
    // Echter Kraken-Fall: Konto-Aktivitaeten (Einzahlungen, Transfers als Verlust) + Bestand von heute, ohne Kurse
    D.buchungen.push({ nr: 2, typ: "einzahlung", datum: "2026-07-15", konto: "K", betrag: 22, kontobewegung: true },
                     { nr: 3, typ: "verlust", datum: "2026-07-16", konto: "K", betrag: -20 },
                     { nr: 4, typ: "einzahlung", datum: "2026-09-19", konto: "K", betrag: 5 },
                     { nr: 5, typ: "verlust", datum: "2026-09-22", konto: "K", betrag: -5 });
    zeige("uebersicht");
    pruefe(!!document.querySelector("#inhalt .wertchart svg"), "Kraken-Fall (Konto + Bestand, ohne Kurse): kein Chart");
    // nur Kontobewegungen
    D.buchungen = D.buchungen.filter((b) => b.typ !== "einbuchung"); D.instrumente = {}; zeige("uebersicht");
    pruefe(!!document.querySelector("#inhalt .wertchart svg"), "Nur Kontobewegungen: kein Chart");
    delete S.depots.st; oeffnen(vor); ui.alle = undefined;
  }

  // --- Hebel-Rechner
  // reine Rechnung 1/Hebel (Wartungsmarge 0, Gebuehr 0)
  const l = hebelRechnen({ einstieg: "100", hebel: "5", stop: "90", ziel: "120", einsatz: "500", richtung: "long", broker: "eigen", wartung: "0", gebuehr: "0" });
  pruefe(nah(l.ko, 80) && nah(l.verlust, -50) && nah(l.gewinn, 100) && nah(l.crv, 2) && nah(l.verlustEur, -250), `Rechner long ${JSON.stringify(l)}`);
  const k2 = hebelRechnen({ einstieg: "100", hebel: "10", stop: "112", ziel: "95", richtung: "short", broker: "eigen", wartung: "0", gebuehr: "0" });
  pruefe(nah(k2.ko, 110) && k2.stopHinterKo && nah(k2.verlust, -100) && nah(k2.gewinn, 50), `Rechner short ${JSON.stringify(k2)}`);
  // --- 0.57: Knock-out NACH Wartungsmarge + Gebuehren (Vorgabe 17.11.: 10x ist nicht 10 %). Sollwerte aus Python (Decimal):
  //   long 100, 10x, MM 2,5 %, Gebuehr 0,05 %/Seite -> KO 92,40636 (-7,59364 %); short -> 107,21599 (+7,21599 %)
  //   MM 2,5 %, ohne Gebuehr -> 92,30769 (-7,69231 %); 5x long: KO 82,14469, Stop 90 -> -50,475 %, Ziel 120 -> +99,45 %; 50x -> sofort weg
  {
    const a = hebelRechnen({ einstieg: "100", hebel: "10", richtung: "long" });
    pruefe(nah(a.ko, 92.4063622, 1e-6) && nah(a.koAbstand, -7.5936378, 1e-6) && nah(a.koOhne, -10) && nah(a.wartung, 2.5) && nah(a.gebuehr, 0.05), `KO Vorgabe long: ${a.ko} / ${a.koAbstand}`);
    const b = hebelRechnen({ einstieg: "100", hebel: "10", richtung: "short" });
    pruefe(nah(b.ko, 107.2159922, 1e-6) && nah(b.koAbstand, 7.2159922, 1e-6), `KO Vorgabe short: ${b.ko}`);
    const c = hebelRechnen({ einstieg: "100", hebel: "10", richtung: "long", broker: "eigen", gebuehr: "0" });
    pruefe(nah(c.ko, 92.3076923, 1e-6), `KO MM 2,5 ohne Gebuehr: ${c.ko}`);
    const e5 = hebelRechnen({ einstieg: "100", hebel: "5", stop: "90", ziel: "120", richtung: "long" });
    pruefe(nah(e5.ko, 82.1446896, 1e-6) && nah(e5.verlust, -50.475, 1e-6) && nah(e5.gewinn, 99.45, 1e-6), `5x nach Gebuehren: ${JSON.stringify([e5.ko, e5.verlust, e5.gewinn])}`);
    // Broker-Vorgaben (Python): Hyperliquid 10x long MM 2,5 % f 0,045 % -> KO 92,39649 (-7,60351 %); Zertifikat = reine 1/Hebel -> 90; Kraken = Vorgabe
    const hl = hebelRechnen({ einstieg: "100", hebel: "10", richtung: "long", broker: "hyperliquid" });
    pruefe(nah(hl.ko, 92.3964907, 1e-6) && hl.broker === "hyperliquid", `Hyperliquid: ${hl.ko}`);
    const zt = hebelRechnen({ einstieg: "100", hebel: "10", richtung: "long", broker: "zertifikat", wartung: "9" });
    pruefe(nah(zt.ko, 90) && zt.wartung === 0, `Zertifikat: ${zt.ko}`);
    pruefe(nah(hebelRechnen({ einstieg: "100", hebel: "10", richtung: "long", broker: "kraken", wartung: "9" }).ko, 92.4063622, 1e-6), "Kraken-Vorgabe ignoriert eigene Felder nicht");
    // 0.73: Reihenfolge, Optionen (Sollwerte mit Python gerechnet), Suche nach Art
    // 0.76: Betrugs-Hinweis auf Fehler melden + Sicherheit
    for (const sx of ["feedback", "sicherheit"]) { zeige(sx); const tx = document.getElementById("inhalt").innerText;
      pruefe(/Vorsicht vor Betrügern/.test(tx) && /Seed-Phrase/.test(tx) && /nie von sich aus/.test(tx) && /Discord-Server/.test(tx), "0.76: Betrugs-Hinweis fehlt auf " + sx); }
    zeige("uebersicht");
    pruefe(HEBEL_BROKER[0].key === "zertifikat" && hebelBroker({}).key === "kraken", "0.73: Knock-out zuerst, alte Notizen ohne broker bleiben Kraken");
    { const o = hebelRechnen({ broker: "option", richtung: "long", einstieg: "180", basispreis: "200", preis: "4,20", einsatz: "1000", ordergebuehr: "1", ziel: "220" });
      pruefe(o && o.option && o.n === 2 && nah(o.investiert, 840) && nah(o.be, 204.21, 1e-9) && nah(o.gewinnEur, 3158, 1e-9) && nah(o.gewinn, 375.505351, 1e-5) && nah(o.maxVerlust, 841)
        && nah(o.ergebnisBei(190), -841) && !o.imGeld, `0.73 Option Call: ${o && JSON.stringify([o.n, o.investiert, o.be, o.gewinnEur, o.gewinn, o.maxVerlust])}`);
      const w = hebelRechnen({ broker: "optionsschein", richtung: "short", einstieg: "100", basispreis: "90", preis: "0,5", bv: "0,1", einsatz: "100", ziel: "80" });
      pruefe(w && nah(w.n, 200) && nah(w.be, 85, 1e-9) && nah(w.gewinnEur, 100, 1e-9) && nah(w.gewinn, 100, 1e-9) && nah(w.ergebnisBei(95), -100), `0.73 Optionsschein Put: ${w && JSON.stringify([w.n, w.be, w.gewinnEur])}`);
      pruefe(hebelRechnen({ broker: "option", einstieg: "180", basispreis: "200" }) === null, "0.73 Option ohne Prämie muss leer bleiben");
      const dc = hebelRechnen({ broker: "discount", einstieg: "180", basispreis: "190", preis: "16,20", bv: "0,1", einsatz: "1000", ordergebuehr: "1", ziel: "200" });
      pruefe(dc && dc.discount && dc.n === 61 && nah(dc.investiert, 988.2, 1e-9) && nah(dc.be, 162.327869, 1e-5) && nah(dc.rabatt, 10, 1e-9) && nah(dc.maxErtragEur, 168.8, 1e-9)
        && nah(dc.maxErtrag, 17.064294, 1e-5) && nah(dc.ergebnisBei(170), 46.8, 1e-9) && nah(dc.gewinnEur, 168.8, 1e-9), `0.74 Discount: ${dc && JSON.stringify([dc.n, dc.be, dc.rabatt, dc.maxErtragEur, dc.maxErtrag])}`);
      const nq = festeTreffer("nasdaq", "alle").map((t) => t.symbol);
      pruefe(nq[0] === "^NDX" && nq.includes("^IXIC") && festeTreffer("gold", "index").length === 0 && festeTreffer("gold", "rohstoff")[0]?.symbol === "GC=F", `0.73 Suche nach Art: ${nq}`);
      ui.rechner = null; ui.rechnerOffen = true; ui.notizReiter = "derivate"; zeige("notizen");
      pruefe(ui.rechner?.broker === "zertifikat" && document.querySelectorAll("[data-rechner-suchart]").length === 6, "0.73: neuer Rechner = Knock-out, 6 Such-Arten");
      ui.rechner = { broker: "option", richtung: "long", einstieg: "180", basispreis: "200", preis: "4,20", einsatz: "1000", ziel: "220", verfall: "2027-03-19" }; zeichnen();
      const txt = document.getElementById("inhalt").innerText;
      pruefe(/Break-even am Verfall/.test(txt) && /Höchster Verlust/.test(txt) && document.querySelector(".hebelchart") && /Call \(steigt\)/.test(txt), "0.73: Options-Ansicht unvollständig");
      ui.rechner = null; ui.rechnerOffen = false; ui.notizReiter = null; }
    // 0.77: Spot + neue Boersen, Waehrung, Betraege aus im Chart, Zeitachse (Sollwerte mit Python gerechnet)
    { const sp = hebelRechnen({ broker: "kraken_spot", richtung: "short", einstieg: "100", einsatz: "1000", ziel: "110", stop: "95", waehrung: "CAD" });
      pruefe(sp && sp.spot && sp.long && sp.H === 1 && sp.ko === 0 && nah(sp.gewinnEur, 91.6, 1e-9) && nah(sp.verlustEur, -57.8, 1e-9) && sp.waehrung === "CAD",
        `0.77 Spot Kraken: ${sp && JSON.stringify([sp.H, sp.ko, sp.gewinnEur, sp.verlustEur, sp.waehrung])}`);
      pruefe(nah(hebelRechnen({ broker: "bitunix", einstieg: "100", hebel: "10" }).ko, 90.56717618664521, 1e-9)
        && nah(hebelRechnen({ broker: "binance", einstieg: "100", hebel: "10" }).ko, 90.45705675539931, 1e-9)
        && nah(hebelRechnen({ broker: "binance", einstieg: "100", hebel: "10", gebuehr: "0,1" }).ko, 90.55276381909547, 1e-9), "0.77: Binance/Bitunix-Knock-out (Vorgabe und eigene Gebühr)");
      pruefe(["kraken_spot", "bitvavo", "binance_spot", "bitunix_spot", "binance", "bitunix"].every((k) => HEBEL_BROKER.some((b) => b.key === k)) && HEBEL_BROKER[0].key === "zertifikat", "0.77: neue Broker fehlen");
      const rv = { broker: "zertifikat", richtung: "long", einstieg: "100", basispreis: "90", bv: "0,1", einsatz: "500", ziel: "120", stop: "95" };
      ui.verdeckt = true; const cv = hebelChart(rv), kv = hebelKacheln(hebelRechnen(rv)); ui.verdeckt = false;
      const cs = hebelChart(rv);
      pruefe(!/[+−-]\d[\d.]*\s?€/.test(cv) && /•••/.test(cv) && /€/.test(cs) && kv.find((k) => k[0] === "Stückzahl")?.[1] === "•••",
        "0.77: Beträge aus – Chart zeigt Euro oder Stückzahl");
      const pk = []; for (let i = 0; i < 30; i++) pk.push([`2026-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + i % 28).padStart(2, "0")}`, i === 7 ? 150 : i === 20 ? 50 : 100]);
      const zt = zeitraumText({ name: "Test" }, { punkte: pk, art: "Tageskurse" });
      pruefe(/Hoch 150 am 08\.01\.26/.test(zt) && /Tief 50 am 21\.01\.26/.test(zt), `0.77 Zeit von Hoch/Tief: ${zt}`);
      ui.rechner = { broker: "kraken_spot", einstieg: "100", einsatz: "1000" }; ui.rechnerOffen = true; ui.notizReiter = "derivate"; zeige("notizen");
      pruefe(document.querySelector("[data-rechner-waehrung]") && !document.querySelector('input[type=range][data-rechner="hebel"]') && !document.querySelector("[data-rechner-richtung]"), "0.77: Spot-Formular (Währung, kein Hebel, keine Richtung)");
      // 0.77b: Kerzen + Volumen, Jahresachse 5J, 1W, Preisskala links, Einstieg ziehbar
      const kz = []; for (let i = 0; i < 40; i++) kz.push([`2026-11-${String(10 + Math.floor(i / 8)).padStart(2, "0")}T${String(9 + i % 8).padStart(2, "0")}:30`, 100 + i % 5, 100 + (i + 2) % 5, 106 + i % 3, 95 - i % 2, 1000 + i * 10]);
      const jw = []; for (let i = 0; i < 120; i++) { const d = new Date(Date.UTC(2022, 0, 3 + i * 14)); jw.push([d.toISOString().slice(0, 10), 100 + i]); }
      ui.hebelVerlauf = { "BTC-CAD|1w": kz, "BTC-CAD|5j": jw };
      const rk = { broker: "kraken_spot", einstieg: "100", einsatz: "1000", basis: "frei", zeitraum: "1w", basisFrei: { name: "Bitcoin CAD", symbol: "BTC-CAD", punkte: [["2026-11-01", 1], ["2026-11-02", 2]] } };
      const c1 = document.createElement("div"); c1.innerHTML = hebelChart(rk); const sv = c1.querySelector("svg");
      pruefe(sv && sv.dataset.kerzen === "1" && sv.dataset.volumen === "1" && /10\.11\./.test(c1.innerHTML) && /14\.11\./.test(c1.innerHTML) && /Hoch 108 am 10\.11\.26/.test(c1.textContent), `0.77b 1W-Kerzen: ${sv && [sv.dataset.kerzen, sv.dataset.volumen]} ${c1.textContent.slice(-120)}`);
      rk.zeitraum = "5j"; const c5 = document.createElement("div"); c5.innerHTML = hebelChart(rk);
      const jt = [...c5.querySelectorAll("text")].map((t) => t.textContent);
      pruefe(["23", "24", "25", "26"].every((j) => jt.includes(j)) && c5.querySelector("svg").dataset.kerzen === "0", `0.77b 5J-Jahresachse: ${jt.join("|").slice(0, 200)}`);
      pruefe(jt.some((t) => /^\d[\d.,]*$/.test(t) && +t.replace(/\./g, "").replace(",", ".") >= 100), "0.77b Preisskala links fehlt");
      ui.rechner = Object.assign({}, rk, { zeitraum: "1w" }); ui.rechnerOffen = true; ui.notizReiter = "derivate"; zeige("notizen");
      const sv2 = document.querySelector("#rechner-ergebnis svg.hebelchart"), le = sv2 && sv2.querySelector('line[data-marke="Einstieg"]');
      if (le) { const bb = sv2.getBoundingClientRect(), m = sv2.getScreenCTM(), yy = +le.getAttribute("y1"), px = bb.left + bb.width * 0.4, py = m.f + m.d * yy;
        document.dispatchEvent(Object.assign(new MouseEvent("pointerdown", { bubbles: true, clientX: px, clientY: py }))); le.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: px, clientY: py }));
        document.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: px, clientY: py - 30 })); document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); }
      pruefe(le && zahl(ui.rechner.einstieg) > 100, `0.77b Einstieg ziehen: ${ui.rechner && ui.rechner.einstieg}`);
      ui.hebelVerlauf = null; ui.rechner = null; ui.rechnerOffen = false; ui.notizReiter = null;
      // 0.77c: Waehrung der Rechner als Einstellung + Kurse verbergen im Hebel-Chart
      { const alt = S.einstellungen; S.einstellungen = { ...(alt || {}), rechnerWaehrung: "USD" };
        const hu = hebelRechnen({ broker: "kraken", einstieg: "100", hebel: "10", einsatz: "100" });
        const hc = hebelRechnen({ broker: "kraken", einstieg: "100", hebel: "10", einsatz: "100", waehrung: "CAD" });
        pruefe(hu && hu.waehrung === "USD" && hc.waehrung === "CAD" && nkUsd({}) && !nkUsd({ waehrung: "eur" }) && nkUsd({ waehrung: "usd" }),
          `0.77c Währung aus Einstellung: ${hu && hu.waehrung} ${hc && hc.waehrung}`);
        zeige("einstellungen");
        pruefe(/Währung der Rechner|Calculator currency/.test(document.body.textContent), "0.77c Einstellung „Währung der Rechner“ fehlt");
        S.einstellungen = { ...(alt || {}) }; delete S.einstellungen.rechnerWaehrung;
        pruefe(hebelRechnen({ broker: "kraken", einstieg: "100", hebel: "10" }).waehrung === "EUR" && !nkUsd({}), "0.77c ohne Einstellung muss Euro gelten");
        const rk = { broker: "kraken", einstieg: "12345", hebel: "10", einsatz: "100", ziel: "13000", stop: "12000" };
        S.einstellungen.verstecken = "kurse"; ui.verdeckt = true; const ck = hebelChart(rk); ui.verdeckt = false;
        S.einstellungen = alt;
        pruefe(!/12\.345|12345/.test(ck) && /•••/.test(ck) && /%/.test(ck) && /12\.345/.test(hebelChart(rk)), "0.77c „+ Kurse“: Hebel-Chart zeigt Kurse"); }
      ui.rechner = null; ui.rechnerOffen = false; ui.notizReiter = null; }
    ui.rechner = { einstieg: "100", hebel: "10", richtung: "long" }; ui.rechnerOffen = true; ui.notizReiter = "derivate"; zeige("notizen");
    const sel = document.querySelector("[data-rechner-broker]");
    pruefe(sel && sel.value === "kraken" && !document.querySelector('[data-rechner="wartung"]'), "Broker-Auswahl fehlt oder Felder sichtbar bei Kraken");
    sel.value = "eigen"; sel.dispatchEvent(new Event("change", { bubbles: true }));
    pruefe(ui.rechner.broker === "eigen" && !!document.querySelector('[data-rechner="wartung"]'), "Eigene Werte: Felder fehlen");
    ui.rechnerOffen = false; ui.rechner = null; ui.notizReiter = null; zeige("uebersicht");
    const e50 = hebelRechnen({ einstieg: "100", hebel: "50", richtung: "long" });
    pruefe(e50.koSofort && nah(e50.ko, 100), "50x mit MM 2,5 %: sofort weg");
    pruefe(nah(hebelRechnen({ einstieg: "100", hebel: "10", richtung: "long", broker: "eigen", wartung: "1,5" }).ko, (100 * (1 - (0.1 - 0.001 - 0.015) / (1 - 0.0005 - 0.015)))), "Wartungsmarge mit Komma");
  }
  // --- 0.59: Fehlerprotokoll - Sammeln, Gruppieren, Ursachen, Zahlen maskiert
  {
    window.__protokoll = [];
    protokoll("Wächter", "setzen=false · Länge 812 · vom Handy erlaubt=true · geplant=false · Grund=JobScheduler hat die Hintergrund-Prüfung abgelehnt (RESULT_FAILURE)");
    protokoll("Wächter", "setzen=false · Länge 815 · vom Handy erlaubt=true · geplant=false · Grund=JobScheduler hat die Hintergrund-Prüfung abgelehnt (RESULT_FAILURE)");
    meldung("Speichern fehlgeschlagen! 1.234,56 €");
    protokoll("Wächter: Einrichten fehlgeschlagen", "java.lang.SecurityException: android.permission.ACCESS_NETWORK_STATE required for jobs with a connectivity constraint");
    const a = protokollAuswerten(protokollText());
    pruefe(a.length === 3 && a.some((x) => x.anzahl === 2 && /JobScheduler/.test(x.ursache)) && a.some((x) => x.code === "DK-09"), `Protokoll-Auswertung: ${JSON.stringify(a)}`);
    pruefe(!/1\.234/.test(protokollText()) && /# €/.test(protokollText()), "Protokoll: Zahlen nicht maskiert");
    pruefe(a.find((x) => x.anzahl === 2).code === "DK-04" && /DK-04 · 2×/.test(protokollBericht("Kopf", a)), `Fehlercode: ${a.map((x) => x.code)}`);
    ui.seite = "fehlerprotokoll"; zeichnen();
    pruefe(/Auswertung/.test(document.getElementById("inhalt").textContent) && document.querySelector('[data-los="protokoll-teilen"]') , "Fehlerprotokoll-Seite fehlt");
    // 0.70: Kontakt nur ueber Discord-Ticket - Fehlercodes kopieren statt E-Mail, keine mailto-Links mehr
    { const k = document.querySelector('#inhalt button[data-kopieren]'), d = document.querySelector('#inhalt a[href^="https://discord.gg/"]');
      pruefe(k && /DK-04/.test(k.dataset.kopieren) && d && !document.querySelector('#inhalt a[href^="mailto:"]'), `Fehlercodes kopieren/Discord: ${k ? k.dataset.kopieren.slice(0, 120) : "kein Knopf"}`); }
    window.__protokoll = []; zeige("uebersicht");
  }
  // --- 0.62: Alarme - Uebernahme alter Marken, vier Arten, Zone/Prozent, Waechter-Daten, Reiter + Formular
  {
    const altW = S.watchlist, altA = S.alarme;
    S.alarme = [];
    S.watchlist = [...(altW || []), { id: "wtest", name: "Testwert", ticker: "TST.DE", kurs: 100, kaufMarke: 90, verkaufMarke: 120 },
                   { id: "wtest2", name: "Handkurs", ticker: "HND.DE", kurs: 5, kaufMarke: 6, kursHand: true }];
    const pos = positionen().liste.find((p) => p.inst);
    pruefe(!!pos, "Keine Position für den Alarm-Test");
    const tAlt = pos.inst.ticker; if (!tAlt) pos.inst.ticker = "ALM.DE";
    pos.inst.alarmUnter = 1.5;
    const l = alarme();
    pruefe(l.length === 4 && l.some((a) => a.bezug === "w:wtest" && a.name === "Kaufmarke" && a.art === "unter" && a.wert === 90)
      && l.some((a) => a.name === "Alarm unter" && a.bezug === `p:${S.aktiv}:${pos.id}`)
      && !S.watchlist.some((w) => w.kaufMarke != null) && pos.inst.alarmUnter == null, `Übernahme alter Marken: ${JSON.stringify(l)}`);
    // Zustaende (Sollwerte von Hand nachvollziehbar: 90/100-1 = -10 %)
    pruefe(alarmStand({ art: "unter", wert: 90 }, 100).erreicht === false && Math.abs(alarmStand({ art: "unter", wert: 90 }, 100).abstand + 10) < 1e-9, "Abstand Marke unter");
    pruefe(alarmStand({ art: "zone", von: 110, bis: 95 }, 100).erreicht && !alarmStand({ art: "zone", von: 95, bis: 99 }, 100).erreicht
      && Math.abs(alarmStand({ art: "zone", von: 95, bis: 99 }, 100).abstand + 1) < 1e-9, "Zone falsch");
    pruefe(alarmStand({ art: "prozent", prozent: -10, basis: 100 }, 90).erreicht && !alarmStand({ art: "prozent", prozent: -10, basis: 100 }, 91).erreicht
      && alarmStand({ art: "prozent", prozent: 15, basis: 100 }, 115).erreicht, "Bewegung in % falsch");
    l.push({ id: "az", name: "Kaufzone", bezug: "w:wtest", art: "zone", von: 95, bis: 105, an: true });
    l.push({ id: "aaus", name: "Aus", bezug: "w:wtest", art: "ueber", wert: 50, an: false });
    pruefe(watchSignal(S.watchlist.find((w) => w.id === "wtest")) === "🔔 Kaufzone", `Watchlist-Markierung: ${watchSignal(S.watchlist.find((w) => w.id === "wtest"))}`);
    const ww = wachterWerte(), e = ww.find((x) => x.ticker === "TST.DE");
    pruefe(e && e.marken.length === 3 && e.marken.some((m) => m.art === "zone" && m.von === 95 && /Zone/.test(m.text)) && !e.marken.some((m) => m.id === "aaus") && ww[0].marken.length > 0,
      `Wächter-Daten: ${JSON.stringify(e)}`);
    pruefe(!ww.some((x) => x.ticker === "HND.DE"), "Handkurs darf nicht in den Wächter");
    pruefe(ww.find((x) => x.ticker === pos.inst.ticker)?.marken.some((m) => m.art === "unter" && m.wert === 1.5), "Positions-Alarm fehlt im Wächter");
    // Reiter + Formular
    ui.seite = "watchlist"; ui.watchReiter = "alarme"; zeichnen();
    pruefe(/Kaufzone/.test(document.getElementById("inhalt").textContent) && document.querySelector('[data-alarm="neu"]'), "Reiter Alarme fehlt");
    ui.alarm = "neu"; ui.alarmEntwurf = null; ui.alarmBezug = "w:wtest"; zeichnen();
    const f = document.getElementById("alarm-form");
    f.querySelector('[name="art"]').value = "prozent"; f.querySelector('[name="art"]').dispatchEvent(new Event("change", { bubbles: true }));
    const f2 = document.getElementById("alarm-form");
    pruefe(!!f2.querySelector('[name="prozent"]') && !f2.querySelector('[name="wert"]'), "Formular: Feld für % fehlt");
    f2.querySelector('[name="name"]').value = "Rücksetzer"; f2.querySelector('[name="prozent"]').value = "-10";
    f2.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    const neuA = alarme().find((a) => a.name === "Rücksetzer");
    pruefe(neuA && neuA.art === "prozent" && neuA.prozent === -10 && neuA.basis === 100 && !ui.alarm, `Alarm speichern: ${JSON.stringify(neuA)}`);
    // Text teilen / einfuegen (0.62): Rundweg, neuer Wert -> Watchlist, Doppelte, Fehlerzeilen, deutsche Zahlen
    const txt = alarmeTextKopf() + "\n" + alarme().filter((a) => a.bezug === "w:wtest").map(alarmAlsText).join("\n");
    pruefe(/Testwert \| TST\.DE \| Kaufzone \| zone 95 bis 105/.test(txt) && /Rücksetzer \| prozent -10 ab 100/.test(txt), `Alarm-Text: ${txt}`);
    const vorher = alarme().length;
    const r1 = alarmeAusText(txt);
    pruefe(r1.angelegt === 0 && r1.doppelt === alarme().filter((a) => a.bezug === "w:wtest").length && alarme().length === vorher, `Doppelte nicht erkannt: ${JSON.stringify(r1)}`);
    const r2 = alarmeAusText("Solana | SOL-EUR | Kaufzone | zone 60,1 bis 62,8\nBitcoin | BTC-EUR | Stop | unter 50.009\nXRP | XRP-EUR | Rücksetzer | prozent -8\nKaputt | X | Y | irgendwas\n# Kommentar\nTestwert | TST.DE | Ziel 2 | über 1.234,5");
    const sol = alarme().find((a) => a.name === "Kaufzone" && alarmWert(a.bezug)?.name === "Solana"), btc = alarme().find((a) => a.name === "Stop" && alarmWert(a.bezug)?.name === "Bitcoin");
    pruefe(r2.angelegt === 4 && r2.ueber === 3 && r2.fehler.length === 1 && sol && sol.von === 60.1 && sol.bis === 62.8 && btc && btc.wert === 50009
      && alarme().some((a) => a.bezug === "w:wtest" && a.name === "Ziel 2" && a.wert === 1234.5) && S.watchlist.some((w) => w.ticker === "XRP-EUR" && w.art === "Krypto"), `Alarm-Einfügen: ${JSON.stringify(r2)}`);
    if (!tAlt) delete pos.inst.ticker;
    S.watchlist = altW; S.alarme = altA; ui.watchReiter = null;
    ui.seite = "hinweise"; zeichnen();
    pruefe(!!document.getElementById("hinweis-marken") && /kein Sekunden-Alarm/.test(document.getElementById("inhalt").textContent), "Schalter Alarme fehlt");
    zeige("uebersicht");
  }
  // --- 0.63 (Sicherheit): HTML-Einschleusung - fremder Text darf nirgends als HTML wirken (alle Seiten + Formulare)
  {
    const sicher = JSON.stringify(S), altD = S.aktiv;
    const P = (k) => `<img id="xss${k}" src="x"><a id="xssa${k}" href="https://boese.example">x</a><b id="xssb${k}">`;
    D.name = "Depot" + P(1);
    const iid = Object.keys(D.instrumente)[0];
    if (iid) Object.assign(D.instrumente[iid], { name: "Wert" + P(2), notiz: P(3), branche: "Br" + P(4), ticker: "TST.DE" });
    S.watchlist = [{ id: "wx", name: "Watch" + P(5), kennung: "X" + P(6), art: "Aktie", kurs: 10, notiz: P(7), ticker: "WX.DE", aufgenommen: "2026-01-01" }];
    S.alarme = [{ id: "ax", name: "Alarm" + P(8), bezug: "w:wx", art: "unter", wert: 9, an: true }];
    S.notizen = [{ id: "nx", titel: "Notiz" + P(9), text: "Text" + P(10), datum: "2026-01-02T10:00:00Z", bezug: "" }];
    S.news = { stand: new Date().toISOString(), eintraege: [{ titel: "News" + P(11), quelle: "Quelle" + P(12), zeit: Date.now(), link: "javascript:alert(1)", bezug: "Wert" + P(2), sprache: "de" }] };
    S.kiChats = [{ id: "kx", titel: "Chat" + P(13), anbieter: "openrouter", modell: "m", erstellt: new Date().toISOString(),
      nachrichten: [{ rolle: "nutzer", text: "Frage" + P(14), zeit: new Date().toISOString() }, { rolle: "ki", text: "**Antwort**" + P(15) + "\n- Punkt" + P(16), zeit: new Date().toISOString() }] }];
    S.sachwerte = [{ id: "sx", name: "Sache" + P(17), art: "Technik", kaufdatum: "2025-01-01", kaufpreis: 100, verlust: 10, wert: null }];
    const treffer = [];
    const pruef = (wo) => { const el = document.querySelector('[id^="xss"]'); if (el) treffer.push(`${wo}: <${el.tagName.toLowerCase()} id=${el.id}>`);
      const js = [...document.querySelectorAll("a[href]")].find((a) => /^javascript:/i.test(a.getAttribute("href"))); if (js) treffer.push(wo + ": javascript-Link"); };
    const seiten = ["uebersicht", "positionen", "watchlist", "kalender", "news", "notizen", "mehr", "daten", "depots", "buchungen", "sicherheit",
                    "datenschutz", "einstellungen", "schluessel", "ki", "hinweise", "unterstuetzen", "webseiten", "sachwerte", "steuer", "feedback", "fehlerprotokoll"];
    for (const sx of seiten) { try { zeige(sx); pruef(sx); } catch (e) { treffer.push(sx + ": Absturz " + e.message); } }
    const extra = [["Detail", () => { ui.detail = iid; }], ["Watch-Formular", () => { ui.watch = "wx"; }], ["Alarme", () => { ui.seite = "watchlist"; ui.watchReiter = "alarme"; }],
                   ["Alarm-Formular", () => { ui.alarm = "ax"; ui.alarmEntwurf = null; }], ["Notiz", () => { ui.notiz = { id: "nx" }; }], ["KI-Chat", () => { ui.seite = "ki"; ui.kiChatId = "kx"; ui.kiReiter = "chat"; }]];
    for (const [wo, f] of extra) { try { f(); zeichnen(); pruef(wo); } catch (e) { treffer.push(wo + ": Absturz " + e.message); }
      ui.detail = null; ui.watch = null; ui.alarm = null; ui.notiz = null; ui.watchReiter = null; ui.kiChatId = null; }
    pruefe(!treffer.length, "HTML-Einschleusung möglich: " + treffer.slice(0, 8).join(" | "));
    // Gegenprobe: der Angriffstext ist wirklich angekommen - nur eben als harmloser Text
    zeige("watchlist"); const sichtbar = document.getElementById("inhalt").textContent.includes('Watch<img id="xss5"');
    zeige("notizen"); const sichtbar2 = document.getElementById("inhalt").textContent.includes('Notiz<img id="xss9"');
    pruefe(sichtbar && sichtbar2, "Gegenprobe Einschleusung: Testtext nicht sichtbar – Test wäre wirkungslos");
    S = JSON.parse(sicher); oeffnen(altD); zeige("uebersicht");
  }
  // --- 0.63 (Sicherheit): kaputte/praeparierte Dateien beim Import - kein Absturz, kein Haengen, Riesendatei abgelehnt
  {
    const sicher = JSON.stringify(S), altD = S.aktiv, fehler = [];
    let zufall = 12345; const rnd = () => (zufall = (zufall * 1103515245 + 12345) % 2147483648) / 2147483648;
    const bytes = (n) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = Math.floor(rnd() * 256); return b; };
    const enc = (t) => new TextEncoder().encode(t);
    const faelle = [
      ["zufall.csv", bytes(5000)], ["zufall.pdf", bytes(3000)], ["leer.csv", new Uint8Array(0)],
      ["kaputt.pdf", enc("%PDF-1.7\n1 0 obj << /Length 999999 /Filter /FlateDecode >> stream\n" + "x".repeat(500) + "\nendstream endobj\n%%EOF")],
      ["nur-kopf.pdf", enc("%PDF-")], ["riesenfeld.csv", enc("Datum;Name;Betrag\n2026-01-01;" + "A".repeat(300000) + ";1\n")],
      ["html.csv", enc('Datum;Name;Stück;Kurs\n2026-01-01;<img id="xssimp" src=x>;1;2\n')], ["formel.csv", enc("Datum;Name;Betrag\n2026-01-01;=HYPERLINK(\"https://boese.example\");1\n")],
      ["falsch.zip", enc("PK\u0003\u0004kaputt")]
    ];   // Bilder (Texterkennung) prueft der eigene Screenshot-Test
    const t0 = Date.now();
    for (const [name, b] of faelle) {
      try { const f = new File([b], name, { type: /\.png$/.test(name) ? "image/png" : "" });
        await Promise.race([dateienEinlesen([f]), new Promise((_, nein) => setTimeout(() => nein(new Error("hängt")), 20000))]);
        ui.vorschau = null; ui.wiederherstellen = null; zeichnen();
        if (document.querySelector('[id^="xss"]')) fehler.push(name + ": HTML eingeschleust");
      } catch (e) { fehler.push(name + ": " + e.message); }
    }
    // Riesendatei (vorgetaeuschte Groesse) wird abgelehnt, ohne gelesen zu werden
    const gross = { name: "riesig.csv", size: 60e6, type: "", arrayBuffer: async () => { throw new Error("darf nicht gelesen werden"); } };
    try { await dateienEinlesen([gross]); } catch (e) { fehler.push("riesig: " + e.message); }
    ui.vorschau = null; ui.wiederherstellen = null;
    { const alt = D.instrumente, altB = D.buchungen; D.instrumente = { f1: { name: '=HYPERLINK("https://boese.example")', art: "Aktie" } };
      D.buchungen = [{ nr: 1, typ: "kauf", datum: "2026-01-01", instrument: "f1", konto: "+Konto", stueck: 2, kurs: 10, gebuehr: 0 }];
      const c = bestandCsv(); D.instrumente = alt; D.buchungen = altB;
      if (!/"'=HYPERLINK/.test(c) || !/'\+Konto/.test(c) || /,=/.test(c)) fehler.push("CSV-Formel nicht entschärft: " + c.split("\n")[1]); }
    pruefe(!fehler.length, "Datei-Angriff: " + fehler.slice(0, 6).join(" | "));
    S = JSON.parse(sicher); oeffnen(altD); zeige("uebersicht");
  }
  // --- 0.59: Hinweis ab -35 % (Sollwert Python: 100/0,65-100 = 53,846 %)
  {
    const p40 = { wert: 600, einstand: 1000, gvPct: -40, stueck: 10 }, p30 = { wert: 700, einstand: 1000, gvPct: -30, stueck: 10 };
    const k40 = breakEvenKarte(p40, { kurs: 60 }), k30 = breakEvenKarte(p30, { kurs: 70 });
    pruefe(/Ab etwa −35 %/.test(k40) && /\+53,85 %/.test(k40) && !/Ab etwa −35 %/.test(k30), "Hinweis ab −35 % falsch");
  }
  // --- 0.58: Steuertermine (4 je Jahr, Vorjahr bis naechstes Jahr, abschaltbar)
  {
    const st = steuerTermine(), j = +heute().slice(0, 4);
    pruefe(st.length === 12 && st.some((x) => x.datum === `${j}-12-15` && /Verlustbescheinigung/.test(x.titel)) && st.every((x) => /Ohne Gewähr/.test(x.info)), `Steuertermine: ${st.length}`);
    const ev = kalenderEreignisse([S.aktiv]);
    pruefe(ev.filter((x) => x.art === "Steuertermin").length === 12, "Steuertermine fehlen im Kalender");
    (S.einstellungen.kalAus ||= {}).Steuertermin = true;
    pruefe(!kalenderEreignisse([S.aktiv]).some((x) => x.art === "Steuertermin"), "Steuertermine nicht abschaltbar");
    delete S.einstellungen.kalAus.Steuertermin;
  }
  // --- Beispiel 08.11.: Hyperliquid Doppeltop short, Hebel 10, Einstieg 93, Stop = KO 102,3, Ziel 77
  {
    const r = { titel: "Hyper Liquid Doppel top short", richtung: "short", einstieg: "93", hebel: "10", stop: "102,3", ziel: "77", einsatz: "200", maxverlust: "50", broker: "eigen", wartung: "0", gebuehr: "0" };
    const x = hebelRechnen(r);
    pruefe(nah(x.ko, 102.3) && nah(x.koAbstand, 10) && nah(x.verlust, -100) && nah(x.gewinn, 172.043, 0.01) && nah(x.crv, 1.7204, 0.001),
           `HYPE: ${JSON.stringify([x.ko, x.koAbstand, x.verlust, x.gewinn, x.crv])}`);
    pruefe(nah(x.risikoEur, 200) && nah(x.einsatzFuerMax, 50), `HYPE Risiko ${x.risikoEur} / Einsatz für 50 € ${x.einsatzFuerMax}`);
    const xo = hebelRechnen({ ...r, stop: "98", ohneStop: true });
    pruefe(xo.ohneStop && nah(xo.risikoEur, 200) && nah(xo.einsatzFuerMax, 50), "ohne Stop: ganzer Einsatz ist Risiko");
    const xm = hebelRechnen({ ...r, stop: "98" });
    pruefe(nah(xm.verlust, -53.763, 0.01) && nah(xm.einsatzFuerMax, 50 / 0.53763, 0.05), `mit Stop 98: ${xm.verlust} / ${xm.einsatzFuerMax}`);
    // Chart: 4 Marken (Ziel, Einstieg, Stop, KO), Stop = KO hier gleich
    ui.rechner = { ...r }; ui.rechnerOffen = true; ui.notizReiter = "derivate"; zeige("notizen");
    const svg = document.querySelector("#rechner-ergebnis svg.hebelchart");
    pruefe(svg && svg.querySelectorAll("line[data-marke]").length === 4 && /KO 102,3/.test(svg.textContent), `Hebel-Chart fehlt/Marken: ${svg?.textContent}`);
    // Hebel ziehen -> KO rueckt naeher
    const regler = document.querySelector('input[type="range"][data-rechner="hebel"]');
    pruefe(regler.max === "10", `Schieberegler geht bis ${regler.max} statt 10`);
    regler.value = "5"; regler.dispatchEvent(new Event("input", { bubbles: true }));
    pruefe(/KO 111,6/.test(document.querySelector("#rechner-ergebnis svg").textContent), "Schieberegler: KO nicht 111,6 bei Hebel 5");
    // Speichern als Notiz -> Chart in der Notiz, wieder im Rechner oeffnen
    ui.rechner.hebel = "10"; document.querySelector("[data-rechner-notiz]").click();
    document.getElementById("notiz-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    const nz = (S.notizen || []).at(-1);
    pruefe(nz && nz.rechner && nz.titel === "Hyper Liquid Doppel top short", "Notiz ohne Rechnung/Titel gespeichert");
    ui.notiz = { id: nz.id }; zeichnen();
    pruefe(!!document.querySelector("#inhalt svg.hebelchart"), "Notiz zeigt keinen Chart");
    document.querySelector("[data-rechner-laden]").click();
    pruefe(ui.rechnerOffen && ui.rechner.einstieg === "93" && !ui.notiz, "Im Rechner öffnen klappt nicht");
    ui.rechnerOffen = false; ui.rechner = null; ui.notizReiter = null; S.notizen = []; zeige("uebersicht");
    // 0.68: Knock-out laut Produktblatt, Bitcoin 57.000 mit 3x, Kraken-Grenze 10x
    { const k1 = hebelRechnen({ einstieg: "57000", hebel: "3", richtung: "long", broker: "zertifikat" });
      pruefe(nah(k1.ko, 38000, 1e-6) && !k1.koAusProdukt, `KO-Zertifikat 3x bei 57.000: ${k1 && k1.ko}`);
      const k2 = hebelRechnen({ einstieg: "57000", koFix: "38000", richtung: "long", broker: "zertifikat" });
      pruefe(k2 && nah(k2.H, 3, 1e-9) && nah(k2.ko, 38000) && k2.koAusProdukt, `KO laut Produkt -> Hebel 3: ${k2 && k2.H}`);
      const k3 = hebelRechnen({ einstieg: "57000", hebel: "5", koFix: "40000", richtung: "long", broker: "minifuture" });
      // 0.69: Mini-Future-Hebel kommt aus dem Basispreis; Hebel 5 -> Basispreis 45.600 laege hinter der Schwelle 40.000 -> Basispreis = Schwelle
      pruefe(k3 && nah(k3.ko, 40000) && nah(k3.H, 57000 / 17000, 1e-9), `Mini-Future: KO laut Produkt hat Vorrang: ${k3 && k3.H}`);
      const k4 = hebelRechnen({ einstieg: "57000", koFix: "60000", richtung: "long", broker: "zertifikat" });
      pruefe(k4 === null, "Long mit KO über Einstieg nicht abgefangen");
      pruefe(hebelRechnen({ einstieg: "100", hebel: "20", richtung: "long", broker: "kraken" }).hebelZuHoch === 10, "Kraken über 10x ohne Warnung");
      // --- 0.69 Backtest Stop-Loss aus Max.-Verlust. Sollwerte geschlossen mit Python gerechnet (22.11.2026), App rechnet per Bisektion.
      const B1 = { richtung: "long", broker: "zertifikat", einstieg: "42000", hebel: "5", einsatz: "500", maxverlust: "50" };
      const s1 = hebelRechnen(B1);
      pruefe(nah(s1.S, 41160, 1e-6) && s1.stopAuto && nah(s1.verlustEur, -50, 1e-6) && nah(s1.ko, 33600), `BTC 42.000/5x/50 €: ${s1.S}`);
      pruefe(nah(s1.vergleich[1].stop, 40740, 1e-6) && nah(s1.vergleich[1].max, 75), `BTC 75 €: ${JSON.stringify(s1.vergleich)}`);
      const s2 = hebelRechnen({ ...B1, stop: "40000" });
      pruefe(s2.passt === "zuweit" && nah(s2.verlustEur, -119.047619, 1e-5) && nah(s2.stopAusMax, 41160, 1e-6) && !s2.stopAuto, `Stop passt nicht zum Max.-Verlust: ${s2.passt} ${s2.verlustEur}`);
      const s3 = hebelRechnen({ richtung: "short", broker: "zertifikat", einstieg: "100", hebel: "4", einsatz: "1000", maxverlust: "100" });
      pruefe(nah(s3.S, 102.5, 1e-9) && nah(s3.ko, 125), `Short 4x: ${s3.S}`);
      const s4 = hebelRechnen({ ...B1, hebel: "", basispreis: "33600", preis: "8,42", spread: "0,01", ordergebuehr: "1" });
      pruefe(nah(s4.S, 41197.873047524, 1e-6) && s4.stueck === 59 && nah(s4.bv, 0.0010017857142857, 1e-12) && nah(s4.kostenEur, 2.59, 1e-9) && nah(s4.verlustEur, -50, 1e-6), `Kosten/Stück: ${s4.S} ${s4.stueck} ${s4.kostenEur}`);
      const s5 = hebelRechnen({ richtung: "long", broker: "minifuture", einstieg: "100", basispreis: "80", koFix: "85", bv: "0,1", einsatz: "1000", maxverlust: "100" });
      pruefe(nah(s5.S, 98, 1e-9) && nah(s5.H, 5) && s5.stueck === 500 && nah(s5.koPct, -75, 1e-9) && nah(s5.ko, 85), `Mini-Future Restwert: ${s5.S} ${s5.koPct}`);
      const s6 = hebelRechnen({ richtung: "long", broker: "zertifikat", einstieg: "100", basispreis: "80", bv: "0,1", finanzierung: "5", tage: "73", einsatz: "1000", maxverlust: "100" });
      pruefe(nah(s6.S, 98.8, 1e-9) && nah(s6.koSpaeter, 80.8, 1e-9), `Finanzierung: ${s6.S} ${s6.koSpaeter}`);
      const s7 = hebelRechnen({ richtung: "long", broker: "kraken", einstieg: "100", hebel: "10", einsatz: "200", maxverlust: "20" });
      pruefe(nah(s7.S, 99.09954977488744, 1e-9) && nah(s7.verlustEur, -20, 1e-6), `Perp Kraken 10x: ${s7.S}`);
      pruefe(hebelRechnen({ ...B1, maxverlust: "600" }).maxUeberKo && hebelRechnen({ ...B1, hebel: "", basispreis: "33600", preis: "8,42", spread: "0,01", ordergebuehr: "1", maxverlust: "2" }).maxZuKlein, "Max.-Verlust über KO / unter Kosten nicht erkannt");
      pruefe(hebelRechnen({ ...B1, einsatz: "" }).S == null && hebelRechnen({ ...B1, ohneStop: true }).S == null, "Ohne Einsatz bzw. ohne Stop-Loss darf kein Stop gesetzt werden");
      // Hebel aendern -> Chart rechnet mit (Produkt-% und Euro an den Marken)
      ui.notizReiter = "derivate"; ui.rechner = { ...B1, ziel: "48000" }; zeige("notizen");
      const t5 = document.querySelector("#rechner-ergebnis svg").textContent;
      ui.rechner.hebel = "10"; document.getElementById("rechner-ergebnis").innerHTML = hebelErgebnis();
      const t10 = document.querySelector("#rechner-ergebnis svg").textContent;
      pruefe(/SL 41\.160/.test(t5) && /-50\s€/.test(t5) && /SL 41\.580/.test(t10) && t5 !== t10, `Chart folgt dem Hebel nicht: ${t5} | ${t10}`);
      ui.rechner.kursJetzt = 45000; document.getElementById("rechner-ergebnis").innerHTML = hebelErgebnis();
      const tj = document.querySelector("#rechner-ergebnis svg").textContent;
      pruefe(/Jetzt 45\.000/.test(tj) && /bis Einstieg -6,7\s%/.test(tj) && document.querySelectorAll('#rechner-ergebnis line[data-marke="Jetzt"]').length === 1, `Aktueller Kurs fehlt im Chart: ${tj}`);
      pruefe(!!document.querySelector("[data-hebel-bild]") && !!document.querySelector("#zertfinder") && !!document.querySelector('[data-rechner="bedingung"]'), "Bild-Knopf/Finder/Einstiegsbedingung fehlt");
      ui.rechner = null; ui.notizReiter = null;
      // --- 0.69: Positionsgroesse mit Hebel + Tranchen-Plan (Sollwerte Python: 10 Stueck, Einsatz 200, -25 %, +150 € = +75 %, KO 80; Tranchen 5,625 Stueck, Ø 88,89, +6,25 € = +1,25 %)
      { ui.notizReiter = "posgr"; ui.posgrOffen = true; ui.posgr = { art: "aktie", richtung: "long", einstieg: "100", stop: "95", maxverlust: "50", ziel: "115", hebel: "5" }; zeige("notizen");
        const t = document.getElementById("posgr-ergebnis")?.textContent || "";
        pruefe(/200,00\s€/.test(t) && /-25,00\s%/.test(t) && /\+75,00\s%/.test(t) && /Knock-out ca\. 80/.test(t), `Positionsgröße mit Hebel: ${t.slice(0, 400)}`);
        ui.posgr.stop = "79"; zeige("notizen");
        pruefe(/liegt der Knock-out/.test(document.getElementById("posgr-ergebnis")?.textContent || ""), "Positionsgröße: Stop hinter KO ohne Warnung");
        const tp = tranchenRechnen({ t1k: "100", t1b: "250", t2k: "80", t2b: "250", kurs: "90" });
        pruefe(nah(tp.stueck, 5.625) && nah(tp.kapital, 500) && nah(tp.schnitt, 88.8888889, 1e-6) && nah(tp.jetzt.eur, 6.25, 1e-9) && nah(tp.jetzt.pct, 1.25, 1e-9), `Tranchen-Plan: ${JSON.stringify(tp)}`);
        ui.notizReiter = "nachkauf"; ui.nachkaufOffen = true; ui.nachkauf = { art: "aktie", t1k: "100", t1b: "250", t2k: "80", t2b: "250", kurs: "90" }; zeige("notizen");
        pruefe(/88,89/.test(document.getElementById("tranchen-ergebnis")?.textContent || ""), "Tranchen-Plan nicht in der Oberfläche");
        ui.notizReiter = null; ui.posgr = null; ui.posgrOffen = false; ui.nachkauf = null; ui.nachkaufOffen = false; zeige("uebersicht"); }
      // --- 0.69: Depot-DB-Export (erfundene Werte, gleicher Aufbau wie gemeinsam/seite.py): 400 € Wert, Kurs 50 USD, 1,25 USD/EUR -> 10 Stück; 250 € zu 25 € -> 10 Stück
      { const dbHtml = `<html><body data-usd="1.25"><table><tr><th>Position</th><th>Art</th><th>Wert</th><th>Einstand</th><th>G/V</th></tr>
          <tr><td><b>Testfirma Inc.</b><span class=notiz>Bestandsexport 01.01.2026 · ISIN US0000000001</span></td><td>Aktie</td><td class="num r"><span class="betrag" data-e="400.0000">400</span></td><td class="num r"><span class="betrag" data-e="300.0000">300</span></td><td>+100</td></tr>
          <tr><td><b>Probe AG</b><span class=notiz>ISIN DE0000000002</span></td><td>Aktie</td><td class="num r"><span class="betrag" data-e="250.0000">250</span></td><td class="num r"><span class="betrag" data-e="260.0000">260</span></td><td>-10</td></tr></table>
          <table class="legende-tab"><tr><td>Testfirma Inc.</td><td class="num r">1.25&nbsp;USD × <span class="betrag">10</span></td><td class="num r"><b><span class="betrag" data-e="10.0000">10</span></b></td></tr></table>
          <article class="deep"><span class="kind">Testfirma Inc. · TST · Depot 1</span><div class="kv"><span>Kurs (Handelswährung)</span><b class="num">50,00&nbsp;USD</b></div></article>
          <article class="deep"><span class="kind">PRB.DE · Scalable</span><div class="kv"><span>Kurs (Handelswährung)</span><b class="num">25,00&nbsp;EUR</b></div></article></body></html>`;
        const v = erkennen(dbHtml, "index.html"), b = v.buchungen || [];
        pruefe(v.format === "Depot-Bestand (bestand.csv)" && b.length === 2 && b[0].stueck === 10 && b[0].ticker === "TST" && b[0].isin === "US0000000001" && b[1].stueck === 10 && b[1].ticker === "PRB.DE" && b[1].konto === "Scalable" && nah(b[0].einstand, 300),
          `Depot-DB-Import: ${JSON.stringify(b.map((x) => [x.name, x.stueck, x.ticker, x.konto, x.isin]))}`);
        const wA = S.watchlist; S.watchlist = []; pruefe(watchImportieren(dbHtml) === 2 && S.watchlist[0].ticker === "TST", "Depot-DB -> Watchlist"); S.watchlist = wA; }
      // --- 0.69: HTML-Tabelle, Watchlist-Import, Depot -> Watchlist, Position verschieben, ZIP-Ordnung
      const html = "<html><body><table><tr><td>Menü</td></tr></table><table><tr><th>Name</th><th>ISIN</th><th>Stück</th></tr><tr><td>Siemens AG</td><td>DE0007236101</td><td>10</td></tr><tr><td>SAP; SE</td><td>DE0007164600</td><td>5</td></tr></table></body></html>";
      pruefe(htmlZuCsv(html) === "Name;ISIN;Stück\nSiemens AG;DE0007236101;10\nSAP, SE;DE0007164600;5", `HTML->CSV: ${JSON.stringify(htmlZuCsv(html))}`);
      const wAlt = S.watchlist; S.watchlist = [{ id: "wx", name: "Siemens", kennung: "DE0007236101", art: "Aktie" }];
      const nW = watchImportieren("Name;ISIN\nSiemens AG;DE0007236101\nNvidia US67066G1040\nNVDA\nBitcoin\n\nAllianz;840400");
      pruefe(nW === 4 && S.watchlist.some((w) => w.kennung === "840400" && w.name === "Allianz") && S.watchlist.some((w) => w.name === "Bitcoin" && w.art === "Krypto") && S.watchlist.some((w) => w.kennung === "US67066G1040"),
        `Watchlist-Import: ${nW} ${JSON.stringify(S.watchlist.map((w) => [w.name, w.kennung, w.art]))}`);
      pruefe(watchImportieren(html) === 1, "Watchlist-Import aus HTML (Siemens doppelt, SAP neu)");
      S.depots.__a = { name: "TA", rolle: "beobachtet", instrumente: { DE0007164600: { name: "SAP", isin: "DE0007164600", art: "Aktie", ticker: "SAP.DE" }, XYZ: { name: "Rheinmetall", isin: "DE0007030033", art: "Aktie" } },
        buchungen: [{ nr: 1, typ: "kauf", datum: "2026-01-02", instrument: "XYZ", stueck: 2, betrag: -1000 }, { nr: 2, typ: "kauf", datum: "2026-01-03", instrument: "DE0007164600", stueck: 1, betrag: -200 }], importe: [] };
      S.depots.__b = { name: "TB", rolle: "beobachtet", instrumente: {}, buchungen: [], importe: [] };
      pruefe(watchAusDepot("__a") === 1 && S.watchlist.some((w) => w.name === "Rheinmetall" && w.notiz === "aus Depot TA"), "Depot -> Watchlist (SAP schon da, Rheinmetall neu)");
      const altAktiv = S.aktiv, altConfirm = window.confirm; window.confirm = () => true;
      oeffnen("__a"); ui.alle = false; ui.detail = "XYZ"; ui.posVerschieben = "XYZ"; zeichnen();
      const zs = document.getElementById("pos-ziel"); if (zs) zs.value = "__b";
      document.querySelector("[data-pos-verschieben-ok]")?.click();
      pruefe(!S.depots.__a.instrumente.XYZ && S.depots.__b.instrumente.XYZ && S.depots.__b.buchungen.length === 1 && S.depots.__a.buchungen.length === 1, `Position verschieben CP -> DB: ${JSON.stringify([Object.keys(S.depots.__a.instrumente), Object.keys(S.depots.__b.instrumente)])}`);
      (S.originale ||= []).push({ id: "o__1", name: "bestand.html", depot: "__b", zeit: "2026-11-21T10:00:00Z" });
      pruefe(zipIndex().find((o) => o.id === "o__1")?.pfad === "originale/beobachtet/TB/2026-11-21_bestand.html", `ZIP-Ordner beobachtet: ${zipIndex().find((o) => o.id === "o__1")?.pfad}`);
      S.originale = S.originale.filter((o) => o.id !== "o__1"); window.confirm = altConfirm;
      delete S.depots.__a; delete S.depots.__b; S.watchlist = wAlt; oeffnen(altAktiv); ui.detail = null; ui.posVerschieben = null; ui.alle = undefined; zeige("uebersicht");
      ui.notizReiter = "derivate"; zeige("notizen");
      pruefe(!!document.querySelector("[data-rechner-suchen]") && !!document.querySelector("#rechner-ergebnis"), "Reiter Derivate: Suche/Rechner fehlt");
      ui.rechner = { einstieg: "57000", hebel: "3", richtung: "long", broker: "zertifikat" }; zeichnen();
      pruefe(!!document.querySelector('[data-rechner="koFix"]') && !!document.querySelector('[data-rechner="produkt"]'), "Zertifikat: Produkt-Felder fehlen");
      ui.notizReiter = null; ui.rechner = null; ui.rechnerOffen = false; zeige("uebersicht"); }
  }

  // --- Nachkauf-Rechner (0.50). Sollwerte unabhaengig mit Python Decimal gerechnet (16.11.2026).
  // Vorgabe-Beispiel B war falsch (0,000459 BTC / 271 €) - richtig: 0,00457321 BTC / 269,82 €.
  {
    const nahS = (a, b) => Math.abs(a - b) <= 0.00001;          // Stueck-Toleranz laut Vorgabe
    const grund = { bestand: "0,005062", einstand: "98.972,23", kurs: "59.000", art: "krypto" };
    const a = nachkaufRechnen({ ...grund, budget: "500" });
    pruefe(nahS(a.A.bestand, 0.01353658) && nah(a.A.einstand, 73947.61, 1) && nah(a.A.stueck, 0.00847458, 1e-8) && nah(a.A.aenderungPct, -25.28, 0.01) && a.A.gebuehr === 0,
           `Nachkauf A: ${JSON.stringify(a.A)}`);
    pruefe(a.A.bestand === 0.01353658 && a.A.einstand === 73947.61, `Nachkauf A Rundung (8 Stellen / 2 Stellen): ${a.A.bestand} / ${a.A.einstand}`);
    const b = nachkaufRechnen({ ...grund, ziel: "80.000" });
    pruefe(nahS(b.B.stueck, 0.00457321) && nah(b.B.budget, 269.82, 1) && nah(b.B.einstand, 80000, 0.01), `Nachkauf B: ${JSON.stringify(b.B)}`);
    const c = nachkaufRechnen({ ...grund, budget: "500", stufen: "85.000" });
    const z85 = c.C.find((z) => z.kurs === 85000);
    pruefe(z85 && nah(z85.erloes, 1150.61, 1) && nah(z85.gv, 149.61, 1) && nah(z85.pct, 14.95, 0.01), `Nachkauf C bei 85.000: ${JSON.stringify(z85)}`);
    pruefe(c.C.some((z) => z.breakEven && nah(z.kurs, 73947.61, 0.01)) && nah(c.nach.breakEven, 73947.61, 0.01), "Nachkauf C: Break-even-Zeile fehlt");
    const d = nachkaufRechnen({ ...grund, budget: "500", trigger: "80000" });
    pruefe(nah(d.D.anteil, 92.43, 0.1) && nahS(d.D.runner, 0.00102411) && nah(d.D.runnerWert, 81.93, 1) && nah(d.D.zurueck, 1001.00, 0.01), `Nachkauf D: ${JSON.stringify(d.D)}`);
    // Standard-Tabelle: 9 Stufen ±20 % um Break-even + Ziel-Ausstieg
    const t = nachkaufRechnen({ ...grund, budget: "500", ausstieg: "85000" });
    pruefe(t.C.length === 10 && nah(t.C[0].kurs, 73947.61 * 0.8, 0.02) && nah(t.C.at(-1).kurs, 73947.61 * 1.2, 0.02) && t.C.some((z) => z.ausstieg) && nah(t.ausstieg.gv, 149.61, 1),
           `Nachkauf C Standard: ${t.C.map((z) => z.kurs).join(" ")}`);
    // Gebuehren 0,25 %: Kauf vom Budget ab, Verkauf vom Erloes ab
    const g = nachkaufRechnen({ ...grund, budget: "500", ziel: "80000", trigger: "80000", gebuehrAn: true, gebuehr: "0,25" });
    pruefe(nahS(g.A.stueck, 0.00845339) && nah(g.A.einstand, 74063.53, 0.01) && nah(g.A.gebuehr, 1.25) && nah(g.A.netto, 498.75) && nah(g.nach.breakEven, 74249.15, 0.01),
           `Nachkauf Gebühr A: ${JSON.stringify(g.A)} BE ${g.nach.breakEven}`);
    pruefe(nahS(g.B.stueck, 0.00460564) && nah(g.B.budget, 272.41, 0.01) && nah(g.B.netto, 271.73, 0.01) && nah(g.D.anteil, 92.81, 0.01), `Nachkauf Gebühr B/D: ${JSON.stringify([g.B, g.D])}`);
    // Sonderfaelle
    pruefe(nachkaufRechnen({ ...grund, kurs: "0", budget: "500" }).fehler.length === 1, "Kurs 0 nicht abgefangen");
    pruefe(nachkaufRechnen({ ...grund, bestand: "0", ziel: "80000" }).fehler.length === 1, "Bestand 0 nicht abgefangen");
    pruefe(/über dem aktuellen Kurs/.test(nachkaufRechnen({ ...grund, ziel: "59000" }).B.fehler) && /über dem aktuellen Kurs/.test(nachkaufRechnen({ ...grund, ziel: "50000" }).B.fehler),
           "Ziel ≤ Kurs: keine klare Meldung");
    pruefe(/keine weitere Tranche nötig/.test(nachkaufRechnen({ ...grund, ziel: "99000" }).B.fehler), "Ziel über Einstand nicht erkannt");
    pruefe(/senken geht nicht/.test(nachkaufRechnen({ ...grund, kurs: "120000", ziel: "99000" }).B.fehler), "Kurs über Einstand nicht erkannt");
    const s = nachkaufRechnen({ ...grund, ziel: "59.500" });
    pruefe(nah(s.B.budget, 23577.39, 0.01) && s.warnungen.some((w) => /Sunk-Cost/.test(w)), `Sunk-Cost-Warnung fehlt: ${JSON.stringify(s)}`);
    pruefe(!a.warnungen.length, "Warnung bei normalem Budget");
    const dk = nachkaufRechnen({ ...grund, budget: "500", trigger: "73947.61" });
    pruefe(dk.D.fehler && /kein Runner/.test(dk.D.fehler), `Trigger = Break-even muss ohne Runner sein: ${JSON.stringify(dk.D)}`);
    const ak = nachkaufRechnen({ bestand: "10", einstand: "120", kurs: "80", budget: "400", art: "aktie" });
    pruefe(ak.st === 4 && ak.A.bestand === 15 && ak.A.einstand === 106.67, `Aktie (4 Stellen): ${JSON.stringify(ak.A)}`);
    // Dezimal statt Kommazahl: 0,1 + 0,2 Stueck bleibt genau 0,3
    pruefe(nachkaufRechnen({ bestand: "0,1", einstand: "10", kurs: "5", budget: "1", art: "krypto" }).A.bestand === 0.3, "Dezimalrechnung ungenau");

    // 0.87 Bugliste 24.11.: Feld-Text immer mit Komma und genug Stellen, "0.005" ist kein Tausenderpunkt
    pruefe(nkFeld(0.125) === "0,125" && nkFeld(0.1234) === "0,1234" && nkFeld(0.0000123) === "0,0000123" && nkFeld(98972.23) === "98972,23" && nkFeld(null) === "",
           `nkFeld: ${[nkFeld(0.125), nkFeld(0.1234), nkFeld(0.0000123), nkFeld(98972.23)].join(" ")}`);
    pruefe(dzZahl(dz(nkFeld(0.125)), 8) === 0.125 && dzZahl(dz("0.005"), 8) === 0.005 && dzZahl(dz("59.000"), 2) === 59000 && zahl("0.005") === 0.005 && zahl("1.234") === 1234,
           "Parser: 0.005 / 59.000 / 1.234");
    // 0.87: Testszenarien aus dem Open-Alpha-Board (b01-26..31, strategischer Hintergrund - keine Vorgabe in der App, keine Anlageberatung).
    // Sollwerte mit Python Decimal gerechnet (24.11.2026), Bestand 0,005062 BTC zu 98.972,23 €.
    {
      const h = nachkaufRechnen({ ...grund, kurs: "82.000", budget: "500" }), t = nachkaufRechnen({ ...grund, budget: "500" });
      pruefe(nah(h.A.einstand, 89698.64, 0.01) && nah(h.A.aenderungPct, -9.37, 0.01) && h.A.einstand > t.A.einstand,
             `Szenario b01-26 (Kauf über 80.000 € senkt den Schnitt kaum): ${JSON.stringify(h.A)}`);
      const l55 = nachkaufRechnen({ ...grund, budget: "500", preisArt: "limit", limit: "55.000" });
      pruefe(nahS(l55.A.stueck, 0.00909091) && nah(l55.A.einstand, 70727.33, 0.01) && l55.A.einstand < t.A.einstand,
             `Szenario b01-27 (günstiger Einstieg per Limit): ${JSON.stringify(l55.A)}`);
      const l52 = nachkaufRechnen({ ...grund, budget: "500", preisArt: "limit", limit: "52.000" });
      pruefe(nah(l52.A.einstand, 68199.99, 0.01) && nah(l52.A.aenderungPct, -31.09, 0.01), `Szenario b01-28 (tieferes Tief abwarten): ${JSON.stringify(l52.A)}`);
      const z1 = nachkaufRechnen({ ...grund, budget: "250", preisArt: "limit", limit: "56.000" });
      const z2 = nachkaufRechnen({ bestand: String(z1.A.bestand), einstand: String(z1.A.einstand), kurs: "59.000", art: "krypto", budget: "250", preisArt: "limit", limit: "52.000" });
      pruefe(nah(z1.A.einstand, 78834.23, 0.01) && nah(z2.A.einstand, 69833.89, 0.05) && nahS(z2.A.bestand, 0.01433398),
             `Szenario b01-29 (Kaufzone + Wick-Fill in zwei Tranchen): ${JSON.stringify([z1.A, z2.A])}`);
      const f = nachkaufRechnen({ ...grund, budget: "500", stufen: "50.000" }), f50 = f.C.find((z) => z.kurs === 50000);
      pruefe(f50 && nah(f50.erloes, 676.83, 0.01) && nah(f50.gv, -324.17, 0.01) && f50.gv < 0, `Szenario b01-30 (Fakeout: Kurs fällt nach dem Kauf auf 50.000): ${JSON.stringify(f50)}`);
    }

    // Oberflaeche: aus einer Position oeffnen -> Kopie, gespeicherte Position bleibt unveraendert
    zeige("positionen");
    const pos = positionen().liste.find((p) => p.stueck > 0 && !(D.instrumente[p.id] || {}).ohneStueck);
    const vorher = JSON.stringify(S.depots);
    ui.detail = pos.id; zeichnen();
    const kn = document.querySelector(`[data-nachkauf-aus]`);
    pruefe(!!kn, "Knopf „Nachkauf rechnen“ fehlt in der Position");
    kn?.click();
    pruefe(ui.seite === "notizen" && ui.nachkaufOffen && document.getElementById("nachkauf-ergebnis"), "Nachkauf-Rechner öffnet nicht aus der Position");
    pruefe(nah(zahl(ui.nachkauf.bestand), pos.stueck, 1e-8) && nah(zahl(ui.nachkauf.einstand), pos.einstand / pos.stueck, 0.01), `Werte nicht übernommen: ${JSON.stringify(ui.nachkauf)}`);
    for (const [n, w] of [["bestand", "999"], ["einstand", "1"], ["budget", "5000"], ["ziel", "2"], ["trigger", "3"]]) {
      const el = document.querySelector(`[data-nachkauf="${n}"]`); el.value = w; el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    pruefe(JSON.stringify(S.depots) === vorher, "Nachkauf-Rechner hat die gespeicherte Position verändert!");
    // Live-Rechnung ohne Knopf, drei Hauptwerte sichtbar
    Object.assign(ui.nachkauf, grund, { budget: "500", ziel: "", trigger: "80000" }); zeichnen();
    const el = document.querySelector('[data-nachkauf="budget"]'); el.value = "500"; el.dispatchEvent(new Event("input", { bubbles: true }));
    const txt = document.getElementById("nachkauf-ergebnis").textContent;
    pruefe(/Neuer Einstandskurs/.test(txt) && /73\.947,61/.test(txt) && /Break-even-Kurs/.test(txt) && /Benötigtes Budget/.test(txt) && /92,43/.test(txt), `Ergebnis-Anzeige: ${txt.slice(0, 200)}`);
    pruefe(document.querySelectorAll("#nachkauf-ergebnis tr.nk-be").length === 1 && document.querySelectorAll("#nachkauf-ergebnis svg.nkchart").length === 2, "Break-even-Zeile oder Charts fehlen");
    // Betraege aus: keine Stueckzahl, kein Betrag, kein Chart
    ui.verdeckt = true; zeichnen();
    const v = document.getElementById("nachkauf-ergebnis");
    pruefe(!/0,0135|1\.001|81,9/.test(v.textContent) && !v.querySelector("svg"), `Beträge aus verbirgt nicht alles: ${v.textContent.slice(0, 200)}`);
    ui.verdeckt = false; ui.nachkaufOffen = false; ui.nachkauf = null; zeige("uebersicht");

    // --- Positionsgroessen-Rechner (0.50), Sollwerte mit Python Decimal
    {
      const p1 = positionRechnen({ einstieg: "100", stop: "95", maxverlust: "50", ziel: "115", art: "aktie" });
      pruefe(p1.stueck === 10 && p1.groesse === 1000 && p1.stopAbstand === -5 && p1.gewinn === 150 && p1.crv === 3, `Positionsgröße einfach: ${JSON.stringify(p1)}`);
      const p2 = positionRechnen({ einstieg: "59.000", stop: "56.050", maxverlust: "50", ziel: "65000" });
      pruefe(p2.stueck === 0.01694915 && p2.groesse === 1000 && nah(p2.gewinn, 101.69) && p2.crv === 2.03, `Positionsgröße BTC: ${JSON.stringify(p2)}`);
      // 50 € Risiko: 10 % Stop = 500 €, 5 % = 1.000 €, 2 % = 2.500 €
      const tab = Object.fromEntries(p2.tabelle.map((z) => [z.abstand, z.groesse]));
      pruefe(tab[10] === 500 && tab[5] === 1000 && tab[2] === 2500 && p2.tabelle.length === 8, `Spannen-Tabelle: ${JSON.stringify(tab)}`);
      const p3 = positionRechnen({ einstieg: "59000", stop: "56050", maxverlust: "50", ziel: "65000", gebuehrAn: true, gebuehr: "0,25" });
      pruefe(p3.stueck === 0.01544342 && nah(p3.groesse, 911.16) && nah(p3.gebuehren, 4.44) && nah(p3.gewinn, 87.87) && p3.crv === 1.76, `Positionsgröße Gebühr: ${JSON.stringify(p3)}`);
      const p4 = positionRechnen({ richtung: "short", einstieg: "100", stop: "104", maxverlust: "50", ziel: "90", art: "aktie" });
      pruefe(p4.stueck === 12.5 && p4.groesse === 1250 && p4.crv === 2.5 && p4.stopAbstand === 4, `Positionsgröße short: ${JSON.stringify(p4)}`);
      const p5 = positionRechnen({ einstieg: "100", stop: "95", risikoArt: "pct", risikoPct: "1", kapital: "5.000", art: "aktie" });
      pruefe(p5.maxVerlust === 50 && p5.stueck === 10 && p5.anteil === 20 && p5.risikoPct === 1 && !p5.warnungen.length, `Risiko in %: ${JSON.stringify(p5)}`);
      pruefe(positionRechnen({ einstieg: "100", stop: "99", maxverlust: "50", kapital: "1000" }).warnungen.some((w) => /größer als dein Kapital/.test(w)), "Warnung Position > Kapital fehlt");
      pruefe(/unter dem Einstieg/.test(positionRechnen({ einstieg: "100", stop: "100", maxverlust: "50" }).fehler[0]) && /über dem Einstieg/.test(positionRechnen({ richtung: "short", einstieg: "100", stop: "90", maxverlust: "50" }).fehler[0]),
             "Stop auf der falschen Seite nicht abgefangen");
      pruefe(positionRechnen({ einstieg: "0", stop: "95", maxverlust: "50" }).fehler.length && positionRechnen({ einstieg: "100", stop: "95" }).fehler.length, "Leere Eingaben nicht abgefangen");
      const sw = schwankung([[0, 100], [1, 110], [2, 99], [3, 104.94], [4, 104.94], [5, 115.434], [6, 92.3472]]);
      pruefe(nah(sw.woche, (10 + 10 + 6 + 0 + 10 + 20) / 6, 0.001) && nah(sw.ruecksetzer, 20, 0.001) && schwankung([[0, 1], [1, 2]]) === null, `Schwankung: ${JSON.stringify(sw)}`);
    }

    // --- Rechner-Plan als Notiz (0.52): speichern -> Notiz mit Chart -> wieder im Rechner oeffnen
    {
      const plaene = { posgr: { art: "aktie", richtung: "long", einstieg: "100", stop: "95", ziel: "115", maxverlust: "50", titel: "Plan Test" },
                       nachkauf: { art: "krypto", bestand: "0,005062", einstand: "98.972,23", kurs: "59.000", budget: "500", trigger: "80000" },
                       gewinn: { art: "aktie", modus: "betrag", bestand: "3", einstand: "600", k1: "1.022", b1: "500", k2: "1.200", b2: "800" } };
      for (const [typ, d] of Object.entries(plaene)) {
        S.notizen = []; ui[typ] = { ...d }; ui[typ + "Offen"] = true; zeige("notizen");
        pruefe(!!document.querySelector(`[data-plan-notiz="${typ}"]`), `Speichern-Knopf fehlt im Rechner ${typ} (Reiter ${ui.notizReiter}, Seite ${ui.seite}, Notiz ${!!ui.notiz}, Detail ${ui.detail})`); if (!document.querySelector(`[data-plan-notiz="${typ}"]`)) throw new Error(f.slice(-1)[0]);
        document.querySelector(`[data-plan-notiz="${typ}"]`).click();
        pruefe(ui.notiz && ui.notiz.plan && ui.notiz.plan.typ === typ && !!document.querySelector("#notiz-form .plan-block"), `Plan ${typ}: Notiz-Entwurf ohne Plan-Block`);
        pruefe(!/Stück|€/.test(ui.notiz.text), `Plan ${typ}: Notiztext enthält Beträge/Stück: ${ui.notiz.text}`);
        document.getElementById("notiz-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        const n = S.notizen[0];
        pruefe(n && n.plan && n.plan.typ === typ && n.plan.daten.einstand === d.einstand && (typ !== "posgr" || n.titel === "Plan Test"), `Plan ${typ} nicht gespeichert: ${JSON.stringify(n)}`);
        ui[typ] = null; ui[typ + "Offen"] = false; zeige("notizen");
        pruefe(/🧮/.test(document.querySelector("[data-notiz]").textContent), `Plan ${typ}: Notiz-Zeile ohne Rechner-Symbol`);
        document.querySelector("[data-notiz]").click();
        const block = document.querySelector("#notiz-form .plan-block");
        pruefe(block && block.querySelector("svg") && block.querySelector(".kennzahlen"), `Plan ${typ}: Notiz zeigt keinen Chart/keine Zahlen`);
        document.querySelector("[data-plan-laden]").click();
        pruefe(ui.seite === "notizen" && ui[typ + "Offen"] && !ui.notiz && JSON.stringify(ui[typ]) === JSON.stringify(n.plan.daten), `Plan ${typ}: Im Rechner öffnen stellt die Eingaben nicht her`);
        ui[typ].einstand = "1"; pruefe(n.plan.daten.einstand === d.einstand, `Plan ${typ}: Ändern im Rechner verändert die gespeicherte Notiz`);
        ui[typ] = null; ui[typ + "Offen"] = false;
      }
      const ch = markenChart([["Ziel", 115, "g"], ["Einstieg", 100, "t"], ["Stop", 95, "r", 1]], 100, [[100, 95, "r"]]);
      pruefe((ch.match(/<line/g) || []).length === 3 && /Ziel 115 \(\+15 %\)/.test(ch) && /Stop 95 \(-5 %\)/.test(ch) && /Einstieg 100</.test(ch), `Marken-Chart: ${ch.replace(/<[^>]+>/g, "|")}`);
      // Englisch: "(+15 %)" statt "(+15. %)" im Chart (0.54)
      { const alt = window.sprache; window.sprache = () => "en"; fmtCache && Object.keys(fmtCache).forEach((k) => delete fmtCache[k]);
        const en = markenChart([["Ziel", 115, "g"], ["Einstieg", 100, "t"], ["Stop", 95.5, "r", 1]], 100);
        pruefe(/\(\+15 %\)/.test(en) && /\(-4\.5 %\)/.test(en) && !/\d\. %/.test(en), `Marken-Chart englisch: ${en.replace(/<[^>]+>/g, "|")}`);
        window.sprache = alt; Object.keys(fmtCache).forEach((k) => delete fmtCache[k]); }
      S.notizen = []; zeige("uebersicht");
    }
    // --- Break-even nach Gebuehren (0.55): Sollwerte mit Python
    {
      const alt = S.einstellungen.nachkaufGebuehr; S.einstellungen.nachkaufGebuehr = "";
      let b = breakEven({ einstand: 1000, wert: 700, stueck: 10 });
      pruefe(nah(b.noetig, 42.857, 0.001) && nah(b.puffer, -42.857, 0.001) && nah(b.kursBE, 100), `Break-even −30 %: ${JSON.stringify(b)}`);
      b = breakEven({ einstand: 1000, wert: 400, stueck: 10 }); pruefe(nah(b.noetig, 150, 0.001), `Break-even −60 %: ${b.noetig}`);
      b = breakEven({ einstand: 1000, wert: 11000, stueck: 10 }); pruefe(nah(b.puffer, 90.909, 0.001) && b.noetig < 0, `Puffer +1000 %: ${JSON.stringify(b)}`);
      S.einstellungen.nachkaufGebuehr = "0,25";
      b = breakEven({ einstand: 1000, wert: 700, stueck: 10 }); pruefe(nah(b.noetig, 43.215, 0.001) && nah(b.kursBE, 100.2506, 0.001) && b.gebuehr === 0.25, `Break-even mit Gebühr: ${JSON.stringify(b)}`);
      pruefe(breakEven({ einstand: 1000, wert: 0, stueck: 1 }) === null && breakEven({ ohneKurs: true, einstand: 1, wert: 1 }) === null, "Break-even ohne Kurs/Wert nicht abgefangen");
      S.einstellungen.nachkaufGebuehr = alt;
      // Anzeige: Liste und Detail, je eine Position im Minus und im Plus
      const ansichtAlt = ui.posAnsicht; ui.posAnsicht = "liste"; zeige("positionen");
      const liste = positionen().liste.filter((p) => !p.ohneKurs && p.einstand > 0);
      const mi = liste.find((p) => p.gv < 0), pl = liste.find((p) => p.gv > 0);
      const txt = document.getElementById("inhalt").textContent;
      pruefe(/Break-even \+/.test(txt) && /Puffer [−-]/.test(txt), `Break-even fehlt in der Positionsliste: ${txt.slice(0, 120)}`);
      for (const [p, muster] of [[mi, /Bis Break-even[\s\S]*Was es braucht, um wieder bei null zu sein/], [pl, /Puffer bis Break-even[\s\S]*Was ein Rücksetzer für dich bedeutet/]]) {
        if (!p) continue;
        ui.detail = p.id; zeichnen();
        const d = document.getElementById("inhalt").textContent;
        pruefe(muster.test(d) && /Verlust und nötiger Anstieg/.test(d) && /\+42,86 %/.test(d) && /\+150,00 %/.test(d), `Break-even-Karte in ${p.name}: ${d.slice(0, 160)}`);
      }
      ui.verdeckt = true; if (mi) { ui.detail = mi.id; zeichnen(); }
      pruefe(!mi || !/von \d[\d.,]* € auf/.test(document.getElementById("inhalt").textContent) || EIN().verstecken === "betraege", "Beträge aus: Break-even-Kurse sichtbar");
      ui.verdeckt = false; ui.detail = null; ui.posAnsicht = ansichtAlt; zeige("uebersicht");
    }
    // --- Broker-Gebühren in Euro (0.66): Sollwerte mit Python (Fractions) gerechnet
    {
      const P = (o) => positionRechnen(Object.assign({ art: "aktie", richtung: "long", gebuehrAn: true }, o));
      let x = P({ einstieg: "10", stop: "9", maxverlust: "50", gebuehrBroker: "tr", ziel: "12" });
      pruefe(nah(x.stueck, 48) && nah(x.groesse, 480) && nah(x.gebuehren, 2) && nah(x.gewinn, 94), `Broker TR: ${JSON.stringify([x.stueck, x.groesse, x.gebuehren, x.gewinn, x.fehler])}`);
      x = P({ einstieg: "10", stop: "9", maxverlust: "50", gebuehrBroker: "sb_aktie" });
      pruefe(nah(x.stueck, 48) && nah(x.groesse, 480) && x.warnungen.some((w) => /Unter 500/.test(w)), `Smartbroker unter 500: ${JSON.stringify([x.stueck, x.groesse, x.warnungen])}`);
      x = P({ einstieg: "100", stop: "95", maxverlust: "50", gebuehrBroker: "sb_aktie" });
      pruefe(nah(x.stueck, 10) && nah(x.groesse, 1000) && nah(x.gebuehren, 0), `Smartbroker ab 500: ${JSON.stringify([x.stueck, x.groesse, x.gebuehren])}`);
      x = P({ einstieg: "10", stop: "9", risikoArt: "groesse", positionsgroesse: "500", gebuehrBroker: "sb_unicredit" });
      pruefe(nah(x.stueck, 50) && nah(x.maxVerlust, 54), `Positionsgröße 500 UniCredit: ${JSON.stringify([x.stueck, x.maxVerlust, x.fehler])}`);
      x = P({ einstieg: "10", stop: "9", risikoArt: "groesse", positionsgroesse: "250", gebuehrBroker: "sb_unicredit" });
      pruefe(nah(x.stueck, 25) && nah(x.maxVerlust, 33), `Positionsgröße 250 UniCredit: ${JSON.stringify([x.stueck, x.maxVerlust])}`);
      x = P({ einstieg: "10", stop: "9", maxverlust: "1", gebuehrBroker: "tr" });
      pruefe(x.fehler.length === 1 && /Gebühren/.test(x.fehler[0]), `Verlust kleiner als Gebühren: ${JSON.stringify(x.fehler)}`);
      x = P({ einstieg: "10", stop: "9", maxverlust: "50", gebuehrBroker: "tr", waehrung: "usd" });
      pruefe(x.fehler.some((f) => /Euro/.test(f)), "Broker-Gebühren in Dollar nicht abgefangen");
    }
    // --- Dollar in den Rechnern (0.53): gleiche Rechnung, $-Zeichen, Umrechnung in Euro mit Kurs
    {
      ui.posgr = { art: "aktie", richtung: "long", waehrung: "usd", usdKurs: "1,08", einstieg: "100", stop: "95", ziel: "115", maxverlust: "50" }; ui.posgrOffen = true; zeige("notizen");
      let e = document.getElementById("posgr-ergebnis").textContent;
      pruefe(/1\.000,00\s\$/.test(e) && /-50,00\s\$|−50,00\s\$/.test(e) && /Position ≈ 925,93\s€/.test(e) && /Verlust am Stop-Loss ≈ 46,30\s€/.test(e) && /Gewinn am Ziel ≈ 138,89\s€/.test(e), `Dollar Positionsgröße: ${e.slice(0, 260)}`);
      pruefe(!/1\.000,00\s€/.test(e) && /Einstieg \$/.test(document.getElementById("posgr").textContent) && /Max\. Verlust \$/.test(document.getElementById("posgr").textContent), "Dollar: Beschriftung/Beträge noch in Euro");
      delete ui.posgr.usdKurs; delete (S.einstellungen ||= {}).eurUsd; zeichnen();
      pruefe(/Kurs „1 € = … \$“ eintragen/.test(document.getElementById("posgr-ergebnis").textContent), "Dollar ohne Kurs: Hinweis fehlt");
      S.einstellungen.eurUsd = { kurs: 1.25, datum: "2026-11-16" }; zeichnen();
      pruefe(/Position ≈ 800,00\s€/.test(document.getElementById("posgr-ergebnis").textContent) && /1,25 \(vom/.test(document.querySelector('[data-posgr="usdKurs"]').placeholder), "Gemerkter Euro-Dollar-Kurs wird nicht genutzt");
      document.querySelector('[data-posgr-wahl="waehrung"][data-wert="eur"]').click();
      pruefe(/1\.000,00\s€/.test(document.getElementById("posgr-ergebnis").textContent) && !document.querySelector('[data-posgr="usdKurs"]') && !/≈/.test(document.getElementById("posgr-ergebnis").textContent), "Zurück auf Euro klappt nicht");
      // 0.65: Anteil am Gesamtportfolio (alle eigenen Depots) – automatisch, ohne Kapital-Feld; Klumpen-Warnung ab 20 %
      { const ges = eigeneDepots().map(depotWerte).reduce((a, d) => a + (d.gesamt || 0), 0), txt = document.getElementById("posgr-ergebnis").textContent;
        if (ges > 0) { const soll = fPct.format(1000 / ges * 100) + " %";
          pruefe(/Anteil am Gesamtportfolio/.test(txt) && txt.includes(soll), `Anteil am Gesamtportfolio fehlt/falsch (soll ${soll}): ${txt.slice(0, 300)}`);
          pruefe((1000 / ges * 100 >= 20) === /Klumpenrisiko/.test(txt), "Klumpen-Warnung passt nicht zum Anteil"); }
        pruefe(anteilGesamtportfolio(1000, { waehrung: "usd" }) === null && anteilGesamtportfolio(0, {}) === null, "Gesamtportfolio-Anteil: Dollar/0 muss leer bleiben"); }
      ui.gewinn = { art: "aktie", modus: "betrag", waehrung: "usd", usdKurs: "1,25", bestand: "1", einstand: "500", k1: "1.022", b1: "500" }; ui.gewinnOffen = true; zeichnen();
      e = document.getElementById("gewinn-ergebnis").textContent;
      pruefe(/500,00\s\$/.test(e) && /Du nimmst raus ≈ 400,00\s€/.test(e) && /Stufe 1: Betrag \$/.test(document.getElementById("gewinn").textContent), `Dollar Gewinnmitnahme: ${e.slice(0, 200)}`);
      ui.nachkauf = { art: "krypto", waehrung: "usd", bestand: "0,005062", einstand: "98.972,23", kurs: "59.000", budget: "500" }; ui.nachkaufOffen = true; zeichnen();
      e = document.getElementById("nachkauf-ergebnis").textContent;
      pruefe(/73\.947,61\s\$/.test(e) && /Budget ≈ 400,00\s€/.test(e) && !/73\.947,61\s€/.test(e), `Dollar Nachkauf: ${e.slice(0, 200)}`);
      // Betraege aus verbirgt auch die Dollar- und die umgerechneten Euro-Betraege
      ui.verdeckt = true; zeichnen();
      pruefe(!/500,00|400,00|1\.001/.test(document.getElementById("nachkauf-ergebnis").textContent + document.getElementById("gewinn-ergebnis").textContent), "Beträge aus verbirgt Dollar/Umrechnung nicht");
      ui.verdeckt = false; for (const k of ["posgr", "gewinn", "nachkauf"]) { ui[k] = null; ui[k + "Offen"] = false; }
      delete S.einstellungen.eurUsd;
      // Legenden: in jedem Rechner, auf der Notizen-Seite und bei den Watchlist-Marken
      ui.posgrOffen = ui.gewinnOffen = ui.nachkaufOffen = ui.rechnerOffen = true; zeige("notizen");
      pruefe(document.querySelectorAll("#inhalt details.legende").length === 6, `Legenden auf der Notizen-Seite: ${document.querySelectorAll("#inhalt details.legende").length} statt 6`);   // 0.69: + Hebel-Rechner · 0.73: + Produktdaten (neuer Rechner startet als Knock-out-Zertifikat)
      ui.notizReiter = "derivate"; zeige("notizen");
      pruefe(document.querySelectorAll("#inhalt details.legende").length === 3, `Legenden im Reiter Derivate: ${document.querySelectorAll("#inhalt details.legende").length} statt 3`);   // 0.69: Rechner + Notizen darunter · 0.73: + Produktdaten (Knock-out-Zertifikat) ui.notizReiter = null;
      ui.posgrOffen = ui.gewinnOffen = ui.nachkaufOffen = ui.rechnerOffen = false;
      ui.seite = "watchlist"; ui.watchReiter = "alarme"; zeichnen(); pruefe(/einmal und ist wieder scharf/.test(document.querySelector("#inhalt details.legende")?.textContent || ""), "Legende zu den Alarmen fehlt"); ui.watchReiter = null;
      // Aktualisieren-Knopf oben neben dem Einstell-Knopf
      const kn = document.getElementById("aktualisieren-oben");
      pruefe(kn && kn.dataset.los === "kurse" && kn.nextElementSibling?.dataset.ziel === "mehr", "Aktualisieren-Knopf sitzt nicht neben dem Einstell-Knopf");
      zeige("uebersicht");
    }
    // --- Schluessel-Ampel (0.52)
    {
      pruefe(schluesselFormat("anthropic", "sk-or-v1-abcdefabcdef1234").s === "falsch" && /OpenRouter/.test(schluesselFormat("anthropic", "sk-or-v1-abcdefabcdef1234").t), "OpenRouter-Schlüssel bei Anthropic nicht erkannt");
      pruefe(schluesselFormat("openrouter", "sk-ant-api03-abcdefabcdef").s === "falsch" && schluesselFormat("openai", "sk-ant-api03-abcdefabcdef").s === "falsch" && schluesselFormat("finnhub", "AIzaSyabcdefabcdef123456").s === "falsch", "vertauschte Schlüssel nicht erkannt");
      pruefe(schluesselFormat("openai", "sk-proj-abcdefabcdef1234").s === "unklar" && schluesselFormat("openrouter", "sk-or-v1-abcdefabcdef1234").s === "unklar" && schluesselFormat("google", "AIzaSyabcdefabcdef123456").s === "unklar", "richtiges Format als falsch gewertet");
      pruefe(schluesselFormat("google", "abcdefabcdef12345678").s === "falsch" && schluesselFormat("finnhub", "kurz").s === "falsch" && schluesselFormat("twelvedata", "0123456789abcdef0123456789abcdef").s === "unklar", "Format-Grenzfälle");
      pruefe(schluesselBewerten("openai", { status: 200, text: "ok" }).s === "ok" && schluesselBewerten("openai", { status: 401, text: "Incorrect API key" }).s === "falsch" &&
             schluesselBewerten("google", { status: 400, text: "API key not valid. Please pass a valid API key." }).s === "falsch" && schluesselBewerten("google", { status: 400, text: "bad request" }).s === "unklar" &&
             schluesselBewerten("finnhub", { status: 429, text: "limit" }).s === "ok" && schluesselBewerten("fmp", { status: 500, text: "" }).s === "unklar" && schluesselBewerten("fmp", null).s === "unklar" &&
             schluesselBewerten("alphavantage", { error: { message: "nicht pruefbar" } }).s === "unklar" && /Alpha Vantage/.test(schluesselBewerten("alphavantage", { error: { message: "nicht pruefbar" } }).t) &&
             /ausgeschaltet/.test(schluesselBewerten("openai", { error: { message: "Internet ist in der App ausgeschaltet" } }).t), "Bewertung der Online-Prüfung");
      // Oberflaeche: falscher Schluessel -> rote Ampel, richtiger -> gelb (ohne App keine Online-Pruefung), entfernen -> Ampel weg
      kiEinst().kiAnbieter = "anthropic"; zeige("schluessel");
      const form = () => document.querySelector('[data-schluessel-form="anthropic"]');
      form().querySelector('[name="wert"]').value = "sk-or-v1-abcdefabcdef1234"; form().dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      pruefe(form().querySelector(".ampel.falsch") && /OpenRouter/.test(form().querySelector(".ampel").textContent) && EIN().schluesselStatus.anthropic.s === "falsch", `Ampel nicht rot: ${form().textContent.slice(0, 200)}`);
      form().querySelector('[name="wert"]').value = "sk-ant-api03-abcdefabcdef1234"; form().dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      pruefe(form().querySelector(".ampel.unklar") && !form().querySelector(".ampel.falsch") && !!form().querySelector("[data-schluessel-pruefen]"), `Ampel nicht gelb: ${form().textContent.slice(0, 200)}`);
      localStorage.removeItem("test-schluessel-anthropic"); schluesselStatusSetzen("anthropic", null); zeige("schluessel");
      pruefe(!form().querySelector(".ampel") && !(EIN().schluesselStatus || {}).anthropic, "Ampel bleibt nach dem Entfernen stehen");
      zeige("uebersicht");
    }
    // --- Gewinnmitnahme-Rechner (0.50)
    {
      const g1 = gewinnmitnahmeRechnen({ modus: "pct", bestand: "10", einstand: "100", k1: "110", a1: "30", k2: "120", a2: "30", k3: "150", a3: "20", art: "aktie" });
      const s = g1.stufen;
      pruefe(s.length === 3 && s[0].stueck === 3 && s[0].erloes === 330 && s[0].gewinn === 30 && s[0].rest === 7 && s[0].restBis === 95.71, `Gewinnmitnahme Stufe 1: ${JSON.stringify(s[0])}`);
      pruefe(s[1].gewinn === 60 && s[1].restBis === 77.5 && s[2].gewinn === 100 && s[2].restBis === 5 && s[2].rest === 2, `Gewinnmitnahme Stufe 2/3: ${JSON.stringify(s.slice(1))}`);
      pruefe(g1.gewinn === 190 && g1.erloes === 990 && g1.rest === 2 && g1.restAnteil === 20 && g1.frei === null && g1.investiert === 1000, `Gewinnmitnahme Summe: ${JSON.stringify(g1)}`);
      const g2 = gewinnmitnahmeRechnen({ modus: "pct", bestand: "0,01353658", einstand: "73.947,61", k1: "80000", a1: "50", k2: "90000", a2: "25", gebuehrAn: true, gebuehr: "0,25" });
      pruefe(g2.stufen[0].stueck === 0.00676829 && nah(g2.stufen[0].erloes, 540.11) && nah(g2.stufen[0].gewinn, 39.61) && nah(g2.stufen[0].restBis, 68265.88) &&
             nah(g2.stufen[1].gewinn, 53.56) && nah(g2.stufen[1].restBis, 46531.77) && g2.rest === 0.00338415, `Gewinnmitnahme Gebühr: ${JSON.stringify(g2.stufen)}`);
      const g3 = gewinnmitnahmeRechnen({ modus: "pct", bestand: "10", einstand: "100", k1: "200", a1: "50", k2: "300", a2: "50", art: "aktie" });
      pruefe(g3.frei === 1 && g3.stufen[0].frei && g3.stufen[0].offen === 0 && g3.rest === 0 && g3.stufen[1].restBis === null && g3.gewinn === 1500, `Einstand zurück / alles verkauft: ${JSON.stringify(g3)}`);
      pruefe(/mehr als 100/.test(gewinnmitnahmeRechnen({ modus: "pct", bestand: "10", einstand: "100", k1: "110", a1: "60", k2: "120", a2: "50" }).fehler[0]), "Anteile > 100 % nicht abgefangen");
      pruefe(gewinnmitnahmeRechnen({ modus: "pct", bestand: "10", einstand: "100" }).fehler.length === 1 && gewinnmitnahmeRechnen({ modus: "pct", bestand: "10", einstand: "100", k1: "110" }).fehler.length === 1, "Leere/halbe Stufe nicht abgefangen");
      pruefe(gewinnmitnahmeRechnen({ modus: "pct", bestand: "10", einstand: "100", k1: "90", a1: "50" }).warnungen.length === 1, "Verkauf unter Break-even ohne Warnung");
      // Betrag in Euro rausnehmen (0.51, Beispiel 16.11.: Kurs 1.022, die eingezahlten 500 € rausnehmen, Rest laeuft)
      const r1 = gewinnmitnahmeRechnen({ bestand: "1", einstand: "500", k1: "1.022", b1: "500", art: "aktie" });
      pruefe(r1.betrag && r1.stufen[0].stueck === 0.4892 && r1.stufen[0].erloes === 500 && nah(r1.stufen[0].gewinn, 255.38) && r1.stufen[0].rest === 0.5108 && r1.stufen[0].restWert === 522 &&
             r1.frei === 1 && nah(r1.stufen[0].anteil, 48.92) && r1.stufen[0].ganz.stueck === 1 && r1.stufen[0].ganz.erloes === 1022, `Betrag rausnehmen: ${JSON.stringify(r1)}`);
      const r2 = gewinnmitnahmeRechnen({ bestand: "3", einstand: "600", k1: "1022", b1: "500", k2: "1200", b2: "800", art: "aktie" });
      pruefe(nah(r2.stufen[0].gewinn, 206.46) && nah(r2.stufen[0].restBis, 517.77) && r2.stufen[1].stueck === 0.6667 && r2.stufen[1].gewinn === 400 && nah(r2.stufen[1].restBis, 271.14) &&
             r2.erloes === 1300 && nah(r2.gewinn, 606.46) && r2.rest === 1.8441 && r2.frei === null, `Betrag zwei Stufen: ${JSON.stringify(r2.stufen)}`);
      const r3 = gewinnmitnahmeRechnen({ bestand: "0,5", einstand: "1000", k1: "1022", b1: "300", gebuehrAn: true, gebuehr: "0,25", art: "krypto" });
      pruefe(r3.stufen[0].stueck === 0.29427777 && r3.stufen[0].erloes === 300 && nah(r3.stufen[0].gewinn, 5.72) && nah(r3.stufen[0].restBis, 974.62) && r3.stufen[0].ganz === null, `Betrag mit Gebühr: ${JSON.stringify(r3.stufen)}`);
      pruefe(/gibt die Position nicht her/.test(gewinnmitnahmeRechnen({ bestand: "1", einstand: "500", k1: "1022", b1: "1100" }).fehler[0]), "Betrag größer als Position nicht abgefangen");
      pruefe(gewinnmitnahmeRechnen({ bestand: "1", einstand: "500", k1: "1022" }).fehler.length === 1 && gewinnmitnahmeRechnen({ bestand: "1", einstand: "500", k1: "1022", a1: "30" }).fehler.length === 1, "Betrags-Modus: fehlender Betrag nicht abgefangen");
      // Oberflaeche: aus Position oeffnen (Kopie), Eingaben aendern nichts am Depot, Betraege-aus verbirgt
      zeige("positionen");
      const pos = positionen().liste.find((p) => p.stueck > 0 && !(D.instrumente[p.id] || {}).ohneStueck), vorher = JSON.stringify(S.depots);
      ui.detail = pos.id; zeichnen();
      document.querySelector("[data-gewinn-aus]")?.click();
      pruefe(ui.seite === "notizen" && ui.gewinnOffen && nah(zahl(ui.gewinn.bestand), pos.stueck, 1e-8), "Gewinnmitnahme öffnet nicht aus der Position");
      // Auswahl im Rechner: Position waehlen -> Werte (Kopie) drin
      for (const ziel of ["nachkauf", "gewinn", "posgr"]) {
        ui[ziel] = null; ui[ziel + "Offen"] = true; ui.notizReiter = ziel; zeige("notizen");   // 0.69: Rechner als Reiter
        const sel = document.querySelector(`select[data-rechner-pos="${ziel}"]`);
        pruefe(!!sel && sel.options.length > 1, `Positions-Auswahl fehlt im Rechner ${ziel}`);
        sel.value = pos.id; sel.dispatchEvent(new Event("change", { bubbles: true }));
        const kurs = (D.instrumente[pos.id] || {}).kurs;
        pruefe(ui[ziel].posId === pos.id && (ziel === "posgr" ? (kurs == null || nah(zahl(ui.posgr.einstieg), kurs, 0.0001)) : nah(zahl(ui[ziel].bestand), pos.stueck, 1e-8)), `Auswahl füllt ${ziel} nicht: ${JSON.stringify(ui[ziel])}`);
        pruefe(document.querySelector(`select[data-rechner-pos="${ziel}"]`).value === pos.id, `Auswahl ${ziel} bleibt nicht stehen`);
      }
      ui.nachkaufOffen = false; ui.nachkauf = null; ui.detail = pos.id; zeichnen();
      pruefe(!!document.querySelector("[data-posgr-aus]"), "Knopf Positionsgröße fehlt in der Position"); document.querySelector("[data-posgr-aus]")?.click();
      pruefe(ui.seite === "notizen" && ui.posgrOffen && ui.posgr.posId === pos.id, "Positionsgröße öffnet nicht aus der Position");
      ui.posgrOffen = true; zeichnen();
      const setze = (sel, w) => { const el = document.querySelector(sel); el.value = w; el.dispatchEvent(new Event("input", { bubbles: true })); };
      ui.gewinn.modus = "pct"; zeichnen();
      for (const [n, w] of [["bestand", "10"], ["einstand", "100"], ["k1", "110"], ["a1", "30"]]) setze(`[data-gewinn="${n}"]`, w);
      // Betrags-Modus (0.51): Feld "Betrag €" statt "Anteil %", Knopf uebernimmt den Einstand (10 x 100 = 1.000 €)
      const pctStand = { ...ui.gewinn }; document.querySelector('[data-gewinn-wahl="modus"][data-wert="betrag"]').click();
      pruefe(document.querySelector('[data-gewinn="b1"]') && !document.querySelector('[data-gewinn="a1"]'), "Betrags-Modus zeigt kein Betragsfeld");
      setze('[data-gewinn="k1"]', "200"); document.querySelector("[data-gewinn-einstand]").click();
      pruefe(ui.gewinn.b1 === "1000,00" && /ab Stufe 1/.test(document.getElementById("gewinn-ergebnis").textContent) && /5 Stück/.test(document.getElementById("gewinn-ergebnis").textContent),
             `Einstand übernehmen: ${ui.gewinn.b1} / ${document.getElementById("gewinn-ergebnis").textContent.slice(0, 160)}`);
      ui.gewinn = pctStand; zeichnen();
      for (const [n, w] of [["einstieg", "100"], ["stop", "95"], ["maxverlust", "50"]]) setze(`[data-posgr="${n}"]`, w);
      document.querySelector("[data-posgr-depot]").click();
      pruefe(JSON.stringify(S.depots) === vorher, "Rechner haben das Depot verändert!");
      pruefe(zahl(ui.posgr.kapital) > 0, "Depotwert nicht als Kapital übernommen");
      const tg = document.getElementById("gewinn-ergebnis").textContent, tp = document.getElementById("posgr-ergebnis").textContent;
      pruefe(/Du nimmst raus/.test(tg) && /330,00/.test(tg) && /\+30,00/.test(tg) && /95,71/.test(tg), `Gewinnmitnahme-Anzeige: ${tg.slice(0, 200)}`);
      pruefe(/Positionsgröße/.test(tp) && /1\.000,00/.test(tp) && /−50,00|-50,00/.test(tp) && document.querySelectorAll("#posgr-ergebnis table tr").length === 9, `Positionsgröße-Anzeige: ${tp.slice(0, 200)}`);
      ui.verdeckt = true; zeichnen();
      pruefe(!/330,00|\+30,00|7 Stück/.test(document.getElementById("gewinn-ergebnis").textContent) && !/1\.000,00|50,00|10 Stück/.test(document.getElementById("posgr-ergebnis").textContent),
             "Beträge aus verbirgt in den neuen Rechnern nicht alles");
      ui.verdeckt = false; ui.gewinnOffen = false; ui.posgrOffen = false; ui.gewinn = null; ui.posgr = null; zeige("uebersicht");
    }
  }

  // --- Einstellungen: Verstecken-Modus
  ui.verdeckt = true; S.einstellungen.verstecken = "betraege";
  pruefe(pct(12.5) === "+12,50 %" && kursE(10) !== ZU, "Verstecken 'nur Beträge' zeigt keine Prozente/Kurse");
  S.einstellungen.verstecken = "kurse"; pruefe(kursE(10) === ZU && pct(1) !== "•• %", "Verstecken '+ Kurse'");
  S.einstellungen.verstecken = "alles"; pruefe(pct(1) === "•• %", "Verstecken 'alles'");
  delete S.einstellungen.verstecken; ui.verdeckt = false;

  // --- KI-Daten: nie Euro-Betraege
  pruefe(!/\d[\d.,]*\s?€/.test(kiDaten("watchlist")), "KI-Daten enthalten Euro");
  for (const n of Object.values(D.instrumente)) pruefe(!kiDaten("watchlist").includes(n.name) || (S.watchlist || []).some((w) => w.name === n.name), `KI-Daten enthalten Depotwert ${n.name}`);
  // 11.11.: Portfolio-Fragen - nur Prozente, nie Euro, Stueckzahlen, Konten oder Personen; Anteile + Cash = 100 %
  {
    const { liste } = positionen(), konten = [...new Set(D.buchungen.map((b) => b.konto).filter(Boolean))];
    for (const [r, mitP] of ["check", "minus", "plus", "aufloesen", "frei"].flatMap((r) => [[r, false], [r, true]])) {
      S.einstellungen.kiProzente = mitP;
      const txt = kiDaten(r, { wert: liste[0]?.id }).replace(/Einstiegskurs [\d.,]+/g, "");
      pruefe(!/€|EUR\b/.test(txt), `KI ${r}: Euro im Text`);
      for (const p of liste) {
        const st = String(rund(p.stueck, 4)).replace(".", ",");
        pruefe(!(p.stueck >= 2 && new RegExp("(^|[^\\d,])" + st.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\d,%])").test(txt.replace(/\d+,\d+ %|[+-]?\d+(,\d+)? %/g, ""))), `KI ${r}: Stückzahl ${st} von ${p.name}`);
      }
      for (const k of konten) pruefe(!txt.includes(k) || liste.some((p) => p.name.includes(k)), `KI ${r}: Kontoname ${k}`);
    }
    S.einstellungen.kiProzente = false;
    pruefe(!/%/.test(kiDaten("check")) && /Long, Einstiegskurs/.test(kiDaten("check")), "KI ab Werk: Prozente gesendet oder Einstieg fehlt");
    S.einstellungen.kiProzente = true;
    const chk = kiDaten("check"), anteile = [...chk.matchAll(/(?<![\w-])Anteil (-?\d+(?:,\d+)?) %/g)].map((m) => +m[1].replace(",", "."));
    const cashA = +(chk.match(/Cash-Anteil (-?\d+(?:,\d+)?) %/) || [0, "0"])[1].replace(",", ".");
    pruefe(liste.length <= 40 ? Math.abs(anteile.reduce((a, b) => a + b, 0) + cashA - 100) < 0.1 * (liste.length + 1) : true, `KI check: Anteile + Cash = ${anteile.reduce((a, b) => a + b, 0) + cashA} statt 100`);
    delete S.einstellungen.kiProzente;
  }

  // --- Jede Seite zeichnet; Betraege aus = kein Euro im DOM
  ui.verdeckt = true;
  for (const s of ["uebersicht", "positionen", "watchlist", "kalender", "mehr", "buchungen", "notizen", "ki", "hinweise", "unterstuetzen", "webseiten", "schluessel",
                   "datenschutz", "depots", "daten", "news", "sicherheit", "sachwerte", "kalender", "einstellungen"]) {
    try { zeige(s); } catch (e) { f.push(`Seite ${s}: ${e.message}`); continue; }
    if (["uebersicht", "positionen", "buchungen", "depots", "sachwerte", "kalender"].includes(s) && /\d[\d.]*,\d\d\s?€/.test(document.getElementById("inhalt").innerHTML))
      f.push(`Beträge aus: Euro sichtbar auf ${s}`);
  }
  // 0.88 (Bugliste Z4): News-Ziele aus allen eigenen Depots, beobachtete nur wenn offen; D bleibt unveraendert
  {
    const id0 = S.aktiv, rolle0 = S.depots[S.aktiv].rolle, namen = () => newsZiele().map(([, z]) => z.name);
    // Namen je Depot (nur Aktie/Krypto, wie newsZiele) - unabhaengig vom offenen Depot ermittelt
    const jeDepot = (id) => { const alt = D; D = S.depots[id];
      try { return positionen().liste.filter((p) => ["Aktie", "Krypto"].includes(p.inst.art || "Aktie")).map((p) => p.name); } finally { D = alt; } };
    const eigen0 = jeDepot(id0), andere = Object.keys(S.depots).filter((k) => k !== id0 && S.depots[k].rolle !== "beobachtet").flatMap(jeDepot);
    const nurId0 = eigen0.filter((n) => !andere.includes(n));
    pruefe(eigen0.length > 0 && nurId0.length > 0, `Z4: Beispielstand ungeeignet (${eigen0.length} Werte, ${nurId0.length} nur im offenen Depot)`);
    const leer = "z4leer";
    S.depots[leer] = neuesDepot("Z4 leer", "eigen"); oeffnen(leer);
    const n1 = namen();
    pruefe([...eigen0, ...andere].every((n) => n1.includes(n)) && D === S.depots[leer], `Z4: anderes eigenes Depot fehlt in den News-Zielen (${[...eigen0, ...andere].filter((n) => !n1.includes(n)).join(", ")})`);
    S.depots[id0].rolle = "beobachtet";
    const n2 = namen();
    pruefe(!nurId0.some((n) => n2.includes(n)) && andere.every((n) => n2.includes(n)), `Z4: beobachtetes Depot (nicht offen) in den News-Zielen (${nurId0.filter((n) => n2.includes(n)).join(", ")})`);
    oeffnen(id0);
    const n3 = namen();
    pruefe(eigen0.every((n) => n3.includes(n)), "Z4: offenes beobachtetes Depot fehlt in den News-Zielen");
    S.depots[id0].rolle = rolle0; delete S.depots[leer]; oeffnen(id0);
  }
  // 0.88 Testnachruestung Block 4 (Agentenpruefung 01.12.): News-Gruppen, News-Filter, Ad-hoc-Abo -> wachterWerte().adhoc
  {
    const news0 = S.news, wl0 = S.watchlist, abo0 = EIN().adhocAbo, filter0 = ui.newsFilter;
    S.watchlist = [...(wl0 || []), { name: "Testbeob AG" }];
    const gr = newsGruppen(), eigenName = [...gr.eigen].find((n) => !gr.beob.has(n));
    pruefe(eigenName && gr.beob.has("Testbeob AG") && !gr.eigen.has("Testbeob AG"), `Block 4: newsGruppen eigen/beob falsch (${eigenName})`);
    S.news = { stand: new Date().toISOString(), eintraege: [
      { titel: "TXEIGEN Meldung", link: "https://example.org/a", bezug: eigenName, quelle: "Test", zeit: 3 },
      { titel: "TXBEOB Meldung", link: "https://example.org/b", bezug: "Testbeob AG", quelle: "Test", zeit: 2 },
      { titel: "TXADHOC Meldung", link: "https://example.org/c", bezug: "Sonst AG", quelle: "Test", zeit: 1, adhoc: true }] };
    const zeigt = (fl) => { ui.newsFilter = fl; const h = newsSeite(); return ["TXEIGEN", "TXBEOB", "TXADHOC"].filter((t) => h.includes(t)).join(","); };
    const fe = zeigt("#eigen#"), fb = zeigt("#beob#"), fa = zeigt("#adhoc#"), fx = zeigt("");
    pruefe(fe === "TXEIGEN" && fb === "TXBEOB" && fa === "TXADHOC" && fx === "TXEIGEN,TXBEOB,TXADHOC", `Block 4: News-Filter eigen=${fe} beob=${fb} adhoc=${fa} alle=${fx}`);
    S.watchlist.push({ name: "Testabo AG", ticker: "TABO" });   // Beispielstand hat keine Ticker -> eigener Wert fuer den Waechter
    const ww = wachterWerte(), w0 = ww.find((w) => w.name === "Testabo AG");
    pruefe(w0 && ww.every((w) => w.adhoc === false), `Block 4: ohne Abo darf kein Wert adhoc sein (${ww.length}, Testabo ${!!w0})`);
    if (w0) {
      S.einstellungen.adhocAbo = [w0.name];
      const w1 = wachterWerte();
      pruefe(w1.find((w) => w.name === w0.name)?.adhoc === true && w1.filter((w) => w.adhoc).length === 1, `Block 4: Abo ${w0.name} -> wachterWerte().adhoc fehlt`);
    }
    S.news = news0; S.watchlist = wl0; ui.newsFilter = filter0;
    if (abo0 === undefined) delete S.einstellungen.adhocAbo; else S.einstellungen.adhocAbo = abo0;
  }
  // 0.89: F7 Hebel-Anzeige 1,01 · F5 Ad-hoc-Abo ohne Ticker · F1 Rechner-Waehrungen mit eigenem Zeichen/Kurs
  {
    pruefe(hebelAnzeige(1) === "1,01" && hebelAnzeige("") === "1,01" && hebelAnzeige("2.5") === "2,5" && hebelAnzeige("10") === "10", `F7: hebelAnzeige ${hebelAnzeige(1)}/${hebelAnzeige("")}/${hebelAnzeige("2.5")}`);
    const nz0 = newsZiele, verdeckt0 = ui.verdeckt; ui.verdeckt = false;
    newsZiele = () => [["ohneticker", { name: "Ohneticker AG", ticker: "" }], ["mitticker", { name: "Mitticker AG", ticker: "MTAG" }]];
    const karte = newsHinweisKarte();
    newsZiele = nz0;
    pruefe(/Ohneticker AG<\/span><span class="klein warn-t">erst Ticker suchen/.test(karte) && !karte.includes('data-adhoc="Ohneticker AG"') && karte.includes('data-adhoc="Mitticker AG"'), "F5: Ad-hoc-Abo ohne Ticker muss Hinweis statt Haken zeigen");
    const rw0 = S.einstellungen.rechnerWaehrung, fx0 = S.einstellungen.eurFx;
    pruefe(nkCode({ waehrung: "chf" }) === "CHF" && nkCode({ waehrung: "usd" }) === "USD" && nkCode({ waehrung: "eur" }) === "EUR" && nkCode({ waehrung: "xyz" }) === "EUR", "F1: nkCode aus eigener Wahl");
    S.einstellungen.rechnerWaehrung = "GBP";
    pruefe(nkCode({}) === "GBP" && nkW({}) === "£" && nkUsd({}), "F1: Einstellung GBP -> Rechner in £");
    S.einstellungen.rechnerWaehrung = "EUR"; pruefe(nkCode({}) === "EUR" && !nkUsd({}), "F1: Einstellung EUR");
    NK_W = "CHF"; const g = geld(12.5); NK_W = "EUR";
    pruefe(/12,50\u00a0CHF$/.test(g), `F1: geld in CHF = ${g}`);
    const ie = inEuro({ waehrung: "chf", kursCHF: "0,94" }, ["Budget", 94]);
    pruefe(/1 € = 0,94 CHF/.test(ie) && /Budget ≈ 100,00/.test(ie), `F1: inEuro CHF = ${ie.replace(/<[^>]+>/g, "")}`);
    S.einstellungen.eurFx = { CAD: { kurs: 1.5, datum: "2026-12-01" } };
    const ie2 = inEuro({ waehrung: "cad" }, ["Budget", 150]);
    pruefe(/1 € = 1,5 CA\$/.test(ie2) && /Budget ≈ 100,00/.test(ie2), `F1: inEuro CAD aus geladenem Kurs = ${ie2.replace(/<[^>]+>/g, "")}`);
    const ww = waehrungWahl("data-x-wahl", "data-x", { waehrung: "cad" });
    pruefe(ww.includes('data-wert="cad" class="aktiv"') && ww.includes('data-x="kursCAD"'), "F1: Wahl zeigt CAD aktiv + Kursfeld kursCAD");
    const en = trKern("Für die Umrechnung in Euro den Kurs „1 € = … CHF“ eintragen oder oben 🔄 antippen.", "en");
    pruefe(en && en.includes("CHF") && !en.includes("$") && /conversion/.test(en), `F1: Englisch CHF-Text = ${en}`);
    if (rw0 === undefined) delete S.einstellungen.rechnerWaehrung; else S.einstellungen.rechnerWaehrung = rw0;
    if (fx0 === undefined) delete S.einstellungen.eurFx; else S.einstellungen.eurFx = fx0;
    ui.verdeckt = verdeckt0;
  }
  ui.posAnsicht = "heatmap"; zeige("positionen"); ui.posAnsicht = "liste";
  ui.kalArt = "gv"; ui.gvMonat = "2026-01"; zeige("kalender");
  pruefe(document.querySelectorAll(".gvtag.plus").length === 2, "G/V-Kalender: 2 grüne Tage erwartet");
  ui.kalArt = null; ui.verdeckt = false;
  return f;
}

/** Grosser Test: 750.000 EUR auf 6 Broker, 2 Jahre (tests/grosstest.py). */
async function grossTest() {
  const soll = await (await fetch("grosstest/erwartet.json")).json();
  const f = [];
  const pruefe = (ok, text) => { if (!ok) f.push(text); };
  localStorage.clear();
  S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1");
  const G = "grosstest/";
  await importiere(await datei("1_kraken_krypto_halten_ledgers.csv", G), "ledgers.csv");
  await importiere(await datei("2_bitvavo_krypto_sparplan.csv", G), "bitvavo.csv");
  await importiere(await datei("3_okx_krypto_handel.csv", G), "okx.csv");
  await importiere(await datei("4_scalable_etf_sparplan.csv", G), "Broker-Transactions.csv");
  await importiere(await datei("5_smartbroker_einzelwerte.csv", G), "transaktionen.csv");
  await importiere(await datei("6_traderepublic_daytrading.csv", G), "Transaktionsexport.csv");
  // Offline, VOR der Kursliste: Verlauf nur aus den eigenen Ausfuehrungskursen (Python: soll.ohne_kurse)
  const ok = wertverlauf(Object.keys(S.depots)), so = soll.ohne_kurse;
  if (!ok || !ok.ausBuchungen) pruefe(false, "Ohne Kurse: kein Verlauf aus Buchungen");
  else {
    const n = so.index.length;
    pruefe(new Date(ok.raster[0] * 1000).toISOString().slice(0, 10) === so.raster[0], `Ohne Kurse: Start ${new Date(ok.raster[0] * 1000).toISOString()} statt ${so.raster[0]}`);
    const k1 = ok.gesamt.index.slice(0, n).findIndex((x, i) => Math.abs(x - so.index[i]) > 0.002);
    pruefe(k1 < 0, `Ohne Kurse: Index Woche ${k1}: ${ok.gesamt.index[k1]} statt ${so.index[k1]}`);
    const k2 = ok.gesamt.wert.slice(0, n).findIndex((x, i) => Math.abs(x - so.wert[i]) > 0.02);
    pruefe(k2 < 0, `Ohne Kurse: Wert Woche ${k2}: ${ok.gesamt.wert[k2]} statt ${so.wert[k2]}`);
    const k3 = ok.gesamt.einsatz.slice(0, n).findIndex((x, i) => Math.abs(x - so.einsatz[i]) > 0.05);
    pruefe(k3 < 0, `Ohne Kurse: Eingesetzt Woche ${k3}: ${ok.gesamt.einsatz[k3]} statt ${so.einsatz[k3]}`);
    const gOff = gesamtDaten().gesamt;
    pruefe(Math.abs(gOff - so.wert.at(-1)) < 0.05, `Ohne Kurse: Gesamtvermögen ${gOff} passt nicht zum Chart ${so.wert.at(-1)}`);
    pruefe(Math.abs(ok.gesamt.index.at(-1) - so.index.at(-1)) < 0.002, `Ohne Kurse: Endstand ${ok.gesamt.index.at(-1)} statt ${so.index.at(-1)}`);
  }
  if (new URLSearchParams(location.search).get("offline")) { ui.alle = true; zeige("uebersicht"); return f; }
  const kl = erkennen(await datei("7_kursliste_wochenkurse.csv", G), "kurse.csv");
  const [n, fremd] = kurslisteUebernehmen(kl.kursliste);
  pruefe(!fremd.length, `Kursliste: unbekannt ${fremd}`);
  const ids = {};
  for (const [id, d] of Object.entries(S.depots)) ids[d.name] = id;
  pruefe(Object.keys(ids).sort().join() === Object.keys(soll.depots).sort().join(), `Depots: ${Object.keys(ids)}`);
  const nahR = (a, b, rel = 1e-6, abs = 0.02) => Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
  for (const [name, x] of Object.entries(soll.depots)) {
    if (!ids[name]) continue;
    oeffnen(ids[name]);
    const b = bestand();
    const offen = Object.values(b).filter((p) => p.stueck > 1e-9);
    pruefe(offen.length === Object.keys(x.positionen).length, `${name}: ${offen.length} Positionen statt ${Object.keys(x.positionen).length}`);
    for (const [iid, [st, ein]] of Object.entries(x.positionen)) {
      const p = offen.find((q) => q.instrument === iid);
      pruefe(p && nahR(p.stueck, st, 1e-9, 1e-7) && nahR(p.einstand, ein), `${name} ${iid}: ${p && [p.stueck, p.einstand]} statt ${[st, ein]}`);
    }
    const real = Object.values(b).reduce((s, p) => s + p.realisiert, 0), div = Object.values(b).reduce((s, p) => s + p.dividenden, 0);
    pruefe(nahR(real, x.realisiert), `${name}: realisiert ${real} statt ${x.realisiert}`);
    pruefe(nahR(div, x.dividenden), `${name}: Dividenden ${div} statt ${x.dividenden}`);
    const k = kontoStand();
    pruefe(x.konto == null ? !k : k && nahR(k.stand, x.konto), `${name}: Konto ${k && k.stand} statt ${x.konto}`);
    pruefe(D.buchungen.length === x.buchungen, `${name}: ${D.buchungen.length} Buchungen statt ${x.buchungen}`);
    const v = wertverlauf([ids[name]]).gesamt, s = x.verlauf;
    vergleicheVerlauf(name, v, s, pruefe);
    if (name === "Smartbroker") {
      const etc = Object.values(D.instrumente).filter((i) => i.art === "ETC").length;
      pruefe(etc === 2, `Smartbroker: ${etc} ETC statt 2 (Gold, Silber)`);
    }
    if (name === "Smartbroker") {
      const dv = kalenderEreignisse([ids[name]]).filter((e) => e.sicher);
      pruefe(dv.length > 10 && dv.every((e) => /auf deinen Einsatz/.test(e.info)), `Kalender: ${dv.length} Dividenden, ohne %: ${dv.filter((e) => !/auf deinen Einsatz/.test(e.info)).map((e) => e.datum + " " + e.titel + " " + e.info).slice(0, 3).join(" / ")}`);
      pruefe(nahR(dv.reduce((a2, e) => a2 + e.eur, 0), x.dividenden), "Kalender: Summe Dividenden");
    }
    if (name === "Scalable") pruefe(Object.values(D.instrumente).every((i) => i.art === "ETF"), "Scalable: nicht alles ETF");
  }
  const alle = Object.values(ids);
  vergleicheVerlauf("GESAMT", wertverlauf(alle).gesamt, soll.gesamt, pruefe);
  // Steuer je Jahr = Python (Krypto FIFO mit Haltefrist, Aktien-Topf, sonstige, Ertraege, Steuer)
  { const st = steuerJahre(Object.values(ids));
    for (const [jahr, x] of Object.entries(soll.steuer))
      for (const [k, w] of Object.entries(x)) pruefe(st[jahr] && Math.abs(st[jahr][k] - w) < 0.05, `Steuer ${jahr} ${k}: ${st[jahr]?.[k]} statt ${w}`);
    pruefe(Object.keys(st).sort().join() === Object.keys(soll.steuer).sort().join(), `Steuer-Jahre ${Object.keys(st)}`);
  }
  // Uebersicht = alle Depots zusammen (Vorgabe 07.11.)
  ui.alle = true; ui.chartArt = null; zeige("uebersicht");
  // Gesamt = genau EINE Linie (Vorgabe 07.11.: keine zweite/gestrichelte Linie); einzeln = eine je Depot
  pruefe(document.querySelectorAll("#inhalt .wertchart svg polyline").length === 1, "Gesamt-Chart hat nicht genau eine Linie");
  ui.chartArt = "einzeln"; zeige("uebersicht");
  pruefe(document.querySelectorAll("#inhalt .wertchart svg polyline").length === 6, "Depots einzeln: nicht 6 Linien");
  for (const zr of ["1w", "1m", "3m", "6m", "1j", "3j", "5j", "alle"]) {
    ui.wertZeitraum = zr; zeige("uebersicht");
    if (!document.querySelector("#inhalt .wertchart svg polyline")) pruefe(false, `Zeitraum ${zr}: kein Chart`);
  }
  ui.wertZeitraum = null;
  ui.chartArt = null; zeige("uebersicht");
  const gd = gesamtDaten();
  pruefe(nahR(gd.gesamt, soll.gesamt.wert.at(-1), 1e-6, 0.05), `Gesamtübersicht ${gd.gesamt} statt ${soll.gesamt.wert.at(-1)}`);
  pruefe(document.getElementById("titel").textContent === "Alle Depots", "Titel nicht 'Alle Depots'");
  pruefe(document.querySelectorAll("#inhalt [data-sicht]").length === 2 && sichten().length === 7, `Sicht-Leiste fehlt (${sichten().length} Sichten)`);
  // ‹ › blaettert reihum durch alle Depots und zurueck zu "Alle"; auf der Positionen-Seite genauso
  {
    const namen = [];
    for (let k = 0; k < 7; k++) { namen.push(gesamtAnsicht() ? "alle" : S.aktiv); document.querySelector('#inhalt [data-sicht="1"]').click(); }
    pruefe(new Set(namen).size === 7 && gesamtAnsicht(), `Sicht-Leiste blättert nicht durch alle (${namen.join(",")})`);
    zeige("positionen"); document.querySelector('#inhalt [data-sicht="1"]').click();
    pruefe(ui.seite === "positionen" && !gesamtAnsicht() && document.querySelector("#inhalt .sichtleiste b").textContent === D.name, "Sicht-Leiste auf Positionen");
    document.querySelector('#inhalt [data-sicht="-1"]').click(); pruefe(gesamtAnsicht(), "Sicht zurück auf Alle");
    document.querySelector("#inhalt [data-sicht-wahl]").click();
    pruefe(document.querySelectorAll("#inhalt [data-sicht-nr]").length === 7, "Sicht-Auswahl (antippen) fehlt");
    document.querySelector('#inhalt [data-sicht-nr="3"]').click(); pruefe(!gesamtAnsicht() && sichtIndex() === 3, "Sicht-Auswahl springt nicht");
    sichtSetzen(sichten()[0]); zeige("uebersicht");
  }
  // Familie: Kraken, Bitvavo, OKX gehoeren "Partner" -> getrennte Summen, Haushalt = alles
  for (const n of ["Kraken", "Bitvavo", "OKX"]) S.depots[ids[n]].person = "Partner";
  ui.person = "Partner"; ui.alle = true; zeige("uebersicht");
  const gP = gesamtDaten(), sollP = ["Kraken", "Bitvavo", "OKX"].reduce((a2, n) => a2 + soll.depots[n].wert_heute, 0);
  pruefe(nahR(gP.gesamt, sollP, 1e-6, 0.05) && gP.ids.length === 3, `Person Partner: ${gP.gesamt} statt ${sollP}`);
  pruefe(document.getElementById("titel").textContent.startsWith("Partner"), "Titel Person fehlt");
  ui.person = "Ich"; const gI = gesamtDaten();
  pruefe(nahR(gI.gesamt + gP.gesamt, gd.gesamt, 1e-6, 0.05), "Ich + Partner ≠ Haushalt");
  ui.person = null; zeige("uebersicht");
  pruefe(sichten().length === 9 && sichtName(sichten()[0]) === "👪 Haushalt" && sichten().some((s) => sichtName(s) === "Alle von Partner") && nahR(gesamtDaten().gesamt, gd.gesamt, 1e-6, 0.05),
         `Haushalt-Sichten/-Summe: ${sichten().map(sichtName).join(" | ")}`);
  sichtSetzen(sichten().find((s) => s.alle && s.person === "Partner")); pruefe(ui.person === "Partner" && gesamtAnsicht() && nahR(gesamtDaten().gesamt, sollP, 1e-6, 0.05), "Sicht 'Alle von Partner'");
  sichtSetzen(sichten()[0]);
  for (const n of ["Kraken", "Bitvavo", "OKX"]) delete S.depots[ids[n]].person;

  // Depot bearbeiten: eines als "beobachtet" markieren -> zaehlt nicht mehr zum Gesamtvermoegen
  document.querySelector(`#inhalt [data-depot-edit="${ids.OKX}"]`).click();
  const fo = document.getElementById("depot-bearbeiten-form");
  pruefe(!!fo, "Bearbeiten-Formular fehlt");
  if (fo) {
    fo.querySelector('[name="rolle"]').value = "beobachtet"; fo.querySelector('[name="name"]').value = "OKX (Freund)";
    fo.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    const g2 = gesamtDaten();
    pruefe(S.depots[ids.OKX].name === "OKX (Freund)" && nahR(g2.gesamt, gd.gesamt - soll.depots.OKX.wert_heute, 1e-6, 0.05), `Beobachtet: Gesamt ${g2.gesamt}`);
    S.depots[ids.OKX].rolle = "eigen"; S.depots[ids.OKX].name = "OKX";
  }
  document.querySelector('#inhalt [data-ansicht]:not([data-ansicht="alle"])').click();
  pruefe(!gesamtAnsicht() && document.getElementById("titel").textContent !== "Alle Depots", "Reiter öffnet kein Einzeldepot");
  ui.alle = true;
  const t = gvJeTag([ids["Trade Republic"]]), tw = Object.values(t);
  pruefe(tw.length === soll.daytrading.tage, `Daytrading: ${tw.length} Tage statt ${soll.daytrading.tage}`);
  pruefe(tw.filter((x) => x.gv > 0).length === soll.daytrading.gewinntage, "Daytrading: Gewinntage");
  pruefe(tw.reduce((s, x) => s + x.trades, 0) === soll.daytrading.trades, "Daytrading: Anzahl Verkäufe");
  pruefe(nahR(tw.reduce((s, x) => s + x.gv, 0), soll.daytrading.summe), "Daytrading: Summe");
  // Seiten mit grossem Stand zeichnen ohne Absturz
  if (new URLSearchParams(location.search).get("einzeln")) ui.chartArt = "einzeln";
  if (new URLSearchParams(location.search).get("zeigen")) { oeffnen(ids[new URLSearchParams(location.search).get("depot") || "Smartbroker"]); ui.kalMonat = "2025-05"; zeige(new URLSearchParams(location.search).get("zeigen")); return f; }
  for (const sn of ["uebersicht", "positionen", "depots", "kalender"]) try { zeige(sn); } catch (e) { f.push(`Seite ${sn}: ${e.message}`); }
  return f;
}

function vergleicheVerlauf(name, v, s, pruefe) {
  if (!v) return pruefe(false, `${name}: kein Verlauf`);
  const n = (a, b, t = 1e-3) => Math.abs(a - b) <= t;
  pruefe(v.index.length === s.index.length, `${name}: ${v.index.length} Wochen statt ${s.index.length}`);
  const k = v.index.findIndex((x, i) => !n(x, s.index[i], 0.002));
  pruefe(k < 0, `${name}: Index Woche ${k}: ${v.index[k]} statt ${s.index[k]}`);
  const kw = v.wert.findIndex((x, i) => !n(x, s.wert[i], 0.02));
  const ke = v.einsatz.findIndex((x, i) => !n(x, s.einsatz[i], 0.05));
  pruefe(ke < 0, `${name}: Eingesetzt Woche ${ke}: ${v.einsatz[ke]} statt ${s.einsatz[ke]}`);
  pruefe(kw < 0, `${name}: Wert Woche ${kw}: ${v.wert[kw]} statt ${s.wert[kw]}`);
  pruefe(n(v.rendite * 100, s.rendite), `${name}: Rendite ${v.rendite * 100} statt ${s.rendite}`);
  pruefe(n(v.drawdown * 100, s.drawdown), `${name}: Drawdown ${v.drawdown * 100} statt ${s.drawdown}`);
  pruefe(n(v.hoch.wert, s.hoch[0], 0.02) && v.hoch.datum === s.hoch[1], `${name}: Hoch ${v.hoch.wert} ${v.hoch.datum} statt ${s.hoch}`);
  pruefe(n(v.tief.wert, s.tief[0], 0.02) && v.tief.datum === s.tief[1], `${name}: Tief ${v.tief.wert} ${v.tief.datum} statt ${s.tief}`);
  pruefe(n(v.indexHoch, s.indexHoch, 0.002) && n(v.indexTief, s.indexTief, 0.002), `${name}: Index-Hoch/Tief`);
}

/** Mehrere Dateien auf einmal, absichtlich in verdrehter Reihenfolge: Kursliste muss
 *  zuletzt laufen, jede Vorschau wird uebernommen, am Ende stimmt GESAMT. */
async function mehrfachTest() {
  const soll = await (await fetch("grosstest/erwartet.json")).json(), f = [];
  localStorage.clear();
  S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  const namen = ["7_kursliste_wochenkurse.csv", "6_traderepublic_daytrading.csv", "1_kraken_krypto_halten_ledgers.csv", "3_okx_krypto_handel.csv",
                 "5_smartbroker_einzelwerte.csv", "2_bitvavo_krypto_sparplan.csv", "4_scalable_etf_sparplan.csv"];
  // wie File-Objekte (name + text()), aber ohne Blob-Lesen - das laeuft im Testbrowser ausserhalb der Zeitsteuerung
  const dateien = await Promise.all(namen.map(async (n) => { const t = await datei(n, "grosstest/"); return { name: "Test_" + n, text: async () => t }; }));
  await dateienEinlesen(dateien);
  let runden = 0;
  while (ui.vorschau && runden++ < 20) {
    if (document.querySelector('[data-umfang="alles"]')) document.querySelector('[data-umfang="alles"]').click();
    vorschauUebernehmen();
  }
  if (ui.importSchlange) f.push("Schlange nicht leer");
  const n = Object.keys(S.depots).length;
  if (n !== 6) f.push(`${n} Depots statt 6 (${Object.values(S.depots).map((d) => d.name + ":" + d.buchungen.length)}) Fehler ${(ui.importFehler || []).join(" | ")}`);
  ui.alle = true;
  const t0 = performance.now(); zeige("uebersicht"); const msUeb = performance.now() - t0;
  const t1 = performance.now(); wertverlauf(Object.keys(S.depots)); const msVerl = performance.now() - t1;
  if (msUeb > 3000) f.push(`Übersicht zu langsam: ${Math.round(msUeb)} ms (Wertverlauf ${Math.round(msVerl)} ms)`);
  ui.messung = `Übersicht ${Math.round(msUeb)} ms, Wertverlauf ${Math.round(msVerl)} ms`;
  const g = gesamtDaten();
  if (Math.abs(g.gesamt - soll.gesamt.wert.at(-1)) > 0.05) f.push(`Mehrfach-Import: Gesamt ${g.gesamt} statt ${soll.gesamt.wert.at(-1)}`);
  return f;
}

/** 10 Testfaelle (tests/testfaelle.py): Robustheit und Rechnung. */
async function faelleTest() {
  const soll = await (await fetch("testfaelle/erwartet.json")).json();
  const f = [], T = "testfaelle/";
  const pruefe = (ok, text) => { if (!ok) f.push(text); };
  localStorage.clear();
  S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1");
  const summe = (feld) => Object.values(bestand()).reduce((a, p) => a + p[feld], 0);
  const offen = () => Object.values(bestand()).filter((p) => p.stueck > 1e-9);
  const fall = async (nr, datei, konto = "Test " + nr) => {
    const r = await importiere(await datei_(datei), datei, true, konto);
    oeffnen(Object.entries(S.depots).find(([, d]) => d.name === konto)?.[0] || S.aktiv);
    return r;
  };
  const datei_ = (n) => datei(n, n.startsWith("grosstest/") ? "" : T);
  // 1 doppelt
  await importiere(await datei("6_traderepublic_daytrading.csv", "grosstest/"), "x.csv");
  const r1 = await importiere(await datei("6_traderepublic_daytrading.csv", "grosstest/"), "x.csv");
  pruefe(r1.n === 0, `Fall 1: ${r1.n} neue statt 0`);
  // 11 Kraken-App "Activities": Transfers an Challenge = Verlust (ab Werk), wahlweise Aus-/Einzahlung
  {
    const v11 = erkennen(await datei("11_kraken_app_aktivitaeten.csv", T), "krak-activities.csv");
    pruefe(v11.format.startsWith("Kraken – Aktivitäten"), `Fall 11: Format ${v11.format}`);
    await fall(11, "11_kraken_app_aktivitaeten.csv");
    const k11 = kontoStand();
    pruefe(k11 && nah(k11.stand, soll["11"].konto) && nah(k11.verluste, soll["11"].verluste) && nah(k11.bonus, soll["11"].bonus),
           `Fall 11: Konto ${k11?.stand} Verluste ${k11?.verluste} Bonus ${k11?.bonus}`);
    const r11 = Object.values(bestand()).reduce((a2, x) => a2 + x.realisiert, 0);
    pruefe(nah(r11, soll["11"].realisiert) && !Object.values(bestand()).some((x) => x.stueck > 1e-9), `Fall 11: Challenge in $ realisiert ${r11} statt ${soll["11"].realisiert}`);
    const e11 = einsatzVerlauf([S.aktiv]);
    pruefe(e11 && nah(e11.einsatz.at(-1), soll["11"].einsatz), `Fall 11: eingesetzt ${e11?.einsatz.at(-1)} statt ${soll["11"].einsatz}`);
    ui.vorschau = v11; v11.transferAls = "auszahlung"; v11.ziel = "neu"; vorschauPruefen(v11);
    pruefe(v11.buchungen.filter((b) => b.typ === "auszahlung").length === 3 && v11.buchungen.filter((b) => b.typ === "einzahlung").length === 4 && v11.buchungen.some((b) => /Challenge/.test(b.notiz || "") && b.typ === "verkauf"), "Fall 11: Umschalten auf Aus-/Einzahlung");
    ui.vorschau = null;
  }
  // 2 Excel
  await fall(2, "02_excel_umgespeichert.csv");
  // Chart auch OHNE Kursverlauf (Vorgabe 07.11.: "sehe keinen Chart"): eingesetzt laut Buchungen
  ui.alle = false; zeige("uebersicht");
  pruefe(!!document.querySelector("#inhalt .wertchart svg"), "Kein Chart ohne Kursverlauf");
  const ev = einsatzVerlauf([S.aktiv]);
  pruefe(ev && nah(ev.einsatz.at(-1), 1000), `Eingesetzt ohne Kurse ${ev?.einsatz.at(-1)} statt 1000`);
  pruefe(nah(summe("realisiert"), soll["2"].realisiert), `Fall 2: realisiert ${summe("realisiert")}`);
  pruefe(kontoStand() && nah(kontoStand().stand, soll["2"].konto), `Fall 2: Konto ${kontoStand()?.stand}`);
  pruefe(offen().length === 1 && nah(offen()[0].stueck, 0.0125, 1e-9), `Fall 2: BTC ${offen()[0]?.stueck}`);
  // 3 Angriff im Namen
  await fall(3, "03_sonderzeichen_und_angriff.csv");
  zeige("positionen");
  const inh = document.getElementById("inhalt");
  pruefe(!inh.querySelector("img") && document.title.indexOf("XSS") < 0, "Fall 3: HTML im Namen wurde ausgeführt");
  pruefe(inh.textContent.includes("Müller & Söhne"), "Fall 3: Name nicht als Text sichtbar");
  pruefe(nah(summe("einstand"), soll["3"].einstand), "Fall 3: Einstand");
  // 4 Ueberverkauf
  await fall(4, "04_mehr_verkauft_als_gekauft.csv");
  pruefe(nah(summe("realisiert"), soll["4"].realisiert), `Fall 4: realisiert ${summe("realisiert")}`);
  pruefe(Object.values(bestand()).every((p) => p.stueck >= 0) && offen().length === 0, "Fall 4: Minus-Bestand");
  zeige("uebersicht");
  pruefe(/über dem Bestand/.test(document.getElementById("inhalt").textContent), "Fall 4: keine Warnung");
  // 5 neu gekauft
  await fall(5, "05_verkauft_und_neu_gekauft.csv");
  const p5 = offen()[0];
  pruefe(p5 && p5.stueck === 8 && nah(p5.einstand, 381) && nah(summe("realisiert"), soll["5"].realisiert), `Fall 5: ${p5 && [p5.stueck, p5.einstand]}`);
  // 6 Smartbroker
  const r6 = await fall(6, "06_storno_steuer_dividende.csv");
  const p6 = offen()[0];
  pruefe(r6.n === 3 && p6 && p6.stueck === 25 && nah(p6.einstand, soll["6"].einstand) && nah(summe("realisiert"), soll["6"].realisiert)
         && nah(summe("dividenden"), soll["6"].dividenden), `Fall 6: ${r6.n} ${p6 && [p6.stueck, p6.einstand]} ${summe("realisiert")} ${summe("dividenden")}`);
  // 7 + 8: Meldung statt Absturz
  // 8 Kontoauszug + 12 unbekannter Broker: Spalten zuordnen (Vorschlag), gemerkte Zuordnung beim zweiten Mal
  {
    const r8 = erkennen(await datei("08_falsches_format_kontoauszug.csv", T), "konto.csv");
    pruefe(!!r8.zuordnen, "Fall 8: keine Zuordnungs-Seite");
    if (r8.zuordnen) {
      const v8 = zuordnungAnwenden(r8.zuordnen, r8.zuordnen.z);
      pruefe(v8.format.startsWith("Kontoauszug") && nah(v8.buchungen.reduce((a2, b) => a2 + b.betrag, 0), soll["8"].konto), `Fall 8: ${v8.format} ${v8.buchungen.map((b) => b.betrag)}`);
    }
    const t12 = await datei("12_unbekannter_broker.csv", T), r12 = erkennen(t12, "fremd.csv");
    pruefe(!!r12.zuordnen, "Fall 12: keine Zuordnungs-Seite");
    if (r12.zuordnen) {
      const z = r12.zuordnen.z;
      pruefe(z.spalten.datum === 0 && z.spalten.isin === 3 && z.spalten.stueck === 4 && z.spalten.betrag === 6 && z.spalten.gebuehr === 7 && z.spalten.steuer === 8,
             `Fall 12: Vorschlag ${JSON.stringify(z.spalten)}`);
      z.typen.Depotentgelt = "gebuehr"; z.konto = "Test 12";
      ui.seite = "daten"; ui.zuordnung = r12.zuordnen; zeichnen();
      document.getElementById("zuordnung-merken").checked = true;
      document.querySelector('[data-los="zuordnung-ok"]').click();
      pruefe(!!ui.vorschau, "Fall 12: keine Vorschau nach Zuordnung");
      if (ui.vorschau) { ui.vorschau.ziel = "neu"; vorschauUebernehmen(); }
      oeffnen(Object.entries(S.depots).find(([, d]) => d.name === "Test 12")?.[0] || S.aktiv);
      const p12 = offen()[0];
      pruefe(p12 && p12.stueck === 18 && nah(p12.einstand, soll["12"].einstand) && nah(summe("realisiert"), soll["12"].realisiert) && nah(summe("dividenden"), soll["12"].dividenden),
             `Fall 12: ${p12 && [p12.stueck, p12.einstand]} real ${summe("realisiert")} div ${summe("dividenden")}`);
      pruefe(kontoStand()?.gebuehren === 2, "Fall 12: Depotentgelt nicht als Gebühr");
      const nochmal = erkennen(t12, "fremd.csv");
      pruefe(!nochmal.zuordnen && nochmal.buchungen?.every((b) => b.ueberspringen), "Fall 12: zweites Mal nicht automatisch erkannt / doppelt");
    }
  }
  // 14-16 PDF-Import (ab 0.31): Kraken-Kontoauszug, Bank-Tabelle in zwei Bauarten, Scan und Passwort
  {
    const pdfDatei = async (n) => new File([await (await fetch(T + n)).arrayBuffer()], n);
    const kontoSetzen = (name) => { ui.einfuehrung = null; ui.seite = "daten"; zeichnen();
      const f = document.getElementById("vorschau-konto"); f.value = name; f.dispatchEvent(new Event("change", { bubbles: true })); };
    await dateienEinlesen([await pdfDatei("14_kraken_kontoauszug.pdf")]);
    const v14 = ui.vorschau, s14 = soll["14"];
    pruefe(v14 && v14.format === "Kraken – Kontoauszug (PDF)" && v14.buchungen.length === s14.buchungen && v14.buchungen.every((b) => !b.ueberspringen),
           `Fall 14: ${v14 ? v14.format + " " + v14.buchungen.length + " Buchungen" : "keine Vorschau – " + document.getElementById("meldung").textContent}`);
    if (v14) {
      pruefe(v14.buchungen.filter((b) => b.startbestand).length === 3 && v14.buchungen.every((b) => b.datum >= "2026-02-28" && b.datum <= "2026-03-31"), "Fall 14: Anfangsbestand/Datum");
      kontoSetzen("Test 14");
      pruefe(!!document.querySelector("[data-transfer]"), "Fall 14: Transfer-Schalter fehlt");
      vorschauUebernehmen();
      oeffnen(Object.entries(S.depots).find(([, d]) => d.name === "Test 14")?.[0] || S.aktiv);
      const st = (id) => Object.values(bestand()).find((p) => p.instrument === id)?.stueck;
      pruefe(nah(st("BTC"), s14.btc, 1e-9) && nah(st("ETH"), s14.eth, 1e-9) && nah(st("USD"), 0, 1e-9), `Fall 14: BTC ${st("BTC")} ETH ${st("ETH")} USD ${st("USD")}`);
      pruefe(nah(summe("einstand"), s14.einstand) && nah(summe("realisiert"), s14.realisiert), `Fall 14: Einstand ${summe("einstand")} realisiert ${summe("realisiert")}`);
      const k14 = kontoStand();
      pruefe(k14 && nah(k14.stand, s14.konto) && nah(k14.verluste, s14.verluste) && nah(k14.bonus, s14.bonus), `Fall 14: Konto ${k14?.stand} Verluste ${k14?.verluste} Bonus ${k14?.bonus}`);
      // dieselbe PDF noch einmal: nichts Neues
      await dateienEinlesen([await pdfDatei("14_kraken_kontoauszug.pdf")]);
      if (ui.vorschau) kontoSetzen("Test 14");
      pruefe(ui.vorschau && ui.vorschau.buchungen.every((b) => b.ueberspringen), "Fall 14: zweiter Import nicht als doppelt erkannt");
      // Transfers als Aus-/Einzahlung: Dollar-Transfer wird Ausbuchung statt Verlust
      const pdf14 = await pdfLesen(new Uint8Array(await (await fetch(T + "14_kraken_kontoauszug.pdf")).arrayBuffer()));
      const w14 = erkennenPdf(pdf14, "x.pdf"); w14.ziel = "neu"; w14.transferAls = "auszahlung"; vorschauPruefen(w14);
      pruefe(w14.buchungen.filter((b) => b.typ === "ausbuchung").length === 1 && w14.buchungen.filter((b) => b.typ === "auszahlung").length === 1
             && w14.buchungen.filter((b) => b.typ === "einzahlung").length === 2 && !w14.buchungen.some((b) => b.typ === "verlust"), "Fall 14: Umschalten auf Aus-/Einzahlung");
    }
    ui.vorschau = null; ui.importSchlange = null;
    const lesePdf = async (n) => erkennenPdf(await pdfLesen(new Uint8Array(await (await fetch(T + n)).arrayBuffer())), n);
    const uebernehmen = (v, konto) => { ui.vorschau = v; kontoSetzen(konto); const n = ui.vorschau.buchungen.filter((b) => !b.ueberspringen).length; vorschauUebernehmen();
      oeffnen(Object.entries(S.depots).find(([, d]) => d.name === konto)?.[0] || S.aktiv); return n; };
    for (const n of ["15a_bank_kontoauszug_einfach.pdf", "15b_bank_kontoauszug_gepackt.pdf"]) {
      let v15;
      try { v15 = await lesePdf(n); } catch (e) { pruefe(false, `Fall 15 ${n}: ${e.message}`); continue; }
      pruefe(!v15.zuordnen && /Kontoauszug \(PDF\)$/.test(v15.format || ""), `Fall 15 ${n}: nicht als Kontoauszug erkannt (${v15.format})`);
      if (v15.zuordnen) continue;
      const n15 = v15.buchungen.map((b) => b.notiz);
      pruefe(v15.buchungen.length === soll["15"].buchungen && nah(v15.buchungen.reduce((a2, b) => a2 + b.betrag, 0), soll["15"].konto), `Fall 15 ${n}: ${v15.buchungen.map((b) => b.betrag)}`);
      pruefe(n15[0] === "Gehalt März Müller GmbH" && n15[1] === "Miete Wohnung Dauerauftrag 0815" && n15[2] === "Übertrag Sparkonto (Rücklage)", `Fall 15 ${n}: Texte ${n15.join(" / ")}`);
      pruefe(v15.buchungen.map((b) => b.datum).join() === "2026-03-02,2026-03-05,2026-03-17", `Fall 15 ${n}: Datum ${v15.buchungen.map((b) => b.datum)}`);
    }
    try {   // 17 zweizeiliger Kopf, Euro-Zeichen, Gegenprobe
      const v17 = await lesePdf("17_bank_zweizeiliger_kopf.pdf"), s17 = soll["17"];
      pruefe(v17.format === "Revolut – Kontoauszug (PDF)" && v17.buchungen.length === s17.buchungen && /stimmt/.test(v17.hinweis || ""), `Fall 17: ${v17.format} ${v17.buchungen.length} „${v17.hinweis}“`);
      uebernehmen(v17, "Test 17");
      const k17 = kontoStand();
      pruefe(k17 && nah(k17.stand, s17.konto) && nah(k17.karte, s17.karte) && nah(k17.gebuehren, s17.gebuehren), `Fall 17: Konto ${k17?.stand} Karte ${k17?.karte} Gebühren ${k17?.gebuehren}`);
      const w17 = await lesePdf("17_bank_zweizeiliger_kopf.pdf"); w17.ziel = S.aktiv; vorschauPruefen(w17);
      pruefe(w17.buchungen.every((b) => b.ueberspringen), "Fall 17: zweiter Import nicht als doppelt erkannt");
    } catch (e) { pruefe(false, "Fall 17: " + e.message); }
    try {   // 18 Broker-Verrechnungskonto: Kauf/Verkauf/Ausschuettung aus dem Auszug
      const v18 = await lesePdf("18_broker_verrechnungskonto.pdf"), s18 = soll["18"];
      pruefe(v18.buchungen.length === s18.buchungen && /stimmt/.test(v18.hinweis || ""), `Fall 18: ${v18.buchungen.length} Buchungen „${v18.hinweis}“ ${v18.buchungen.map((b) => b.typ)}`);
      uebernehmen(v18, "Test 18");
      const p18 = offen()[0], k18 = kontoStand();
      pruefe(p18 && nah(p18.stueck, s18.stueck, 1e-9) && D.instrumente[p18.instrument]?.name === "Test AG" && nah(summe("realisiert"), s18.realisiert) && nah(summe("dividenden"), s18.dividenden),
             `Fall 18: ${p18 && [p18.stueck, D.instrumente[p18.instrument]?.name]} real ${summe("realisiert")} div ${summe("dividenden")}`);
      pruefe(k18 && nah(k18.stand, s18.konto), `Fall 18: Konto ${k18?.stand}`);
    } catch (e) { pruefe(false, "Fall 18: " + e.message); }
    try {   // 19 Kraken: Ledger-PDF, danach der Kaufbeleg desselben Kaufs
      const v19 = await lesePdf("19a_kraken_ledger.pdf"), s19 = soll["19"];
      pruefe(v19.format === "Kraken – Ledger (PDF)" && v19.buchungen.length === s19.buchungen, `Fall 19: ${v19.format} ${v19.buchungen.length} ${v19.buchungen.map((b) => b.typ)}`);
      uebernehmen(v19, "Test 19");
      const st19 = () => Object.values(bestand()).find((p) => p.instrument === "ADA")?.stueck;
      pruefe(nah(st19(), s19.ada, 1e-9) && nah(kontoStand()?.stand, s19.konto), `Fall 19: ADA ${st19()} Konto ${kontoStand()?.stand}`);
      const b19 = await lesePdf("19b_kraken_kaufbeleg.pdf");
      pruefe(b19.format === "Kraken – Kaufbeleg (PDF)" && b19.buchungen.length === 1 && nah(b19.buchungen[0].stueck, 5.755063, 1e-9) && b19.buchungen[0].kasse === -1 && b19.buchungen[0].datum === "2026-08-20",
             `Fall 19: Beleg ${JSON.stringify(b19.buchungen[0])}`);
      b19.ziel = S.aktiv; vorschauPruefen(b19);
      pruefe(b19.buchungen[0].ueberspringen && /schon da/.test(b19.buchungen[0].grund), `Fall 19: Beleg nicht als doppelt erkannt (${b19.buchungen[0].grund})`);
      b19.ziel = "neu"; vorschauPruefen(b19);
      pruefe(!b19.buchungen[0].ueberspringen, "Fall 19: Beleg im leeren Depot übersprungen");
    } catch (e) { pruefe(false, "Fall 19: " + e.message); }
    try {   // 20 Trade Republic: Datum ueber 3 Zeilen, Beschreibung vor dem Tag, quantity unter dem Jahr, Seitenwechsel
      const v20 = await lesePdf("20_traderepublic_kontoauszug.pdf"), s20 = soll["20"];
      pruefe(v20.format === "Trade Republic – Kontoauszug (PDF)" && v20.buchungen.length === s20.buchungen && /stimmt/.test(v20.hinweis || ""),
             `Fall 20: ${v20.format} ${v20.buchungen.length} „${v20.hinweis}“ ${v20.buchungen.map((b) => b.datum + " " + b.typ + " " + (b.stueck || b.betrag)).join(", ")}`);
      uebernehmen(v20, "Test 20");
      const st = (isin) => Object.values(bestand()).find((p) => p.instrument === isin)?.stueck;
      pruefe(nah(st("DE000TEST020"), s20.test_ag, 1e-9) && nah(st("IE000TEST203"), s20.etf, 1e-9) && nah(summe("realisiert"), s20.realisiert) && nah(summe("dividenden"), s20.dividenden),
             `Fall 20: Test AG ${st("DE000TEST020")} ETF ${st("IE000TEST203")} real ${summe("realisiert")} div ${summe("dividenden")}`);
      pruefe(nah(kontoStand()?.stand, s20.konto) && D.instrumente["DE000TEST020"]?.name === "TEST AG", `Fall 20: Konto ${kontoStand()?.stand} Name ${D.instrumente["DE000TEST020"]?.name}`);
    } catch (e) { pruefe(false, "Fall 20: " + e.message); }
    // 23 Einzel-Abrechnungen je Broker (ab 0.49): Typ, Stueck, Kurs, Endbetrag, Konto, Gegenprobe
    for (const [n, konto, typ, st, kurs, kasse, steuer] of [
      ["23a_scalable_kauf.pdf", "Scalable", "kauf", 12, 25.5, -306.99, 0], ["23b_smartbroker_verkauf.pdf", "Smartbroker", "verkauf", 20, 50, 969.63, 26.37],
      ["23c_baader_kauf.pdf", "Scalable", "kauf", 5, 80, -400.99, 0], ["23d_traderepublic_verkauf.pdf", "Trade Republic", "verkauf", 10, 120, 1146.25, 52.75],
      ["23e_revolut_kauf.pdf", "Revolut", "kauf", 4.5, 20, -90, 0]]) {
      try {
        const v = await lesePdf(n), b = v.buchungen[0];
        pruefe(v.konto === konto && b.typ === typ && nah(b.stueck, st, 1e-9) && nah(b.kurs, kurs, 1e-9) && nah(b.kasse, kasse) && nah(b.steuer, steuer) && /stimmt/.test(v.hinweis || "") && /TEST23/.test(b.isin),
               `Fall 23 ${n}: ${v.konto} ${b.typ} ${b.stueck} × ${b.kurs} = ${b.kasse} Steuer ${b.steuer} ${b.isin} „${v.hinweis}“`);
      } catch (e) { pruefe(false, `Fall 23 ${n}: ` + e.message); }
    }
    ui.vorschau = null; ui.importSchlange = null;
    for (const [n, wort] of [["16a_scan_ohne_text.pdf", "keinen lesbaren Text"], ["16b_passwort.pdf", "passwortgeschützt"]]) {
      ui.vorschau = null;
      await dateienEinlesen([await pdfDatei(n)]);
      pruefe(!ui.vorschau && !ui.zuordnung && document.getElementById("meldung").textContent.includes(wort), `Fall 16 ${n}: Meldung „${document.getElementById("meldung").textContent}“`);
    }
    ui.vorschau = null; ui.zuordnung = null; ui.importSchlange = null;
  }
  // 13 Bestand + aeltere Transaktionen -> Startbestand zurueckrechnen
  {
    await fall(13, "13a_bestand_stichtag.csv");
    const id13 = S.aktiv;
    ui.einfuehrung = null; ui.seite = "daten";
    ui.vorschau = erkennen(await datei("13b_aeltere_transaktionen.csv", T), "Transaktionsexport.csv"); ui.vorschau.ziel = id13; vorschauPruefen(ui.vorschau); zeichnen();
    pruefe(ui.vorschau.rueck === 3 && ui.vorschau.buchungen.every((b) => !b.ueberspringen), `Fall 13: ${ui.vorschau.rueck} zum Zurückrechnen, übersprungen ${ui.vorschau.buchungen.filter((b) => b.ueberspringen).length}`);
    vorschauUebernehmen(); oeffnen(id13);
    const e13 = D.buchungen.find((b) => b.typ === "einbuchung"), p13 = offen()[0];
    pruefe(e13 && nah(e13.stueck, soll["13"].anfang) && e13.datum === soll["13"]["anfang_datum"], `Fall 13: Anfang ${e13 && [e13.stueck, e13.datum]}`);
    pruefe(p13 && nah(p13.stueck, soll["13"].stueck) && nah(p13.einstand, soll["13"].einstand) && nah(summe("realisiert"), soll["13"].realisiert),
           `Fall 13: ${p13 && [p13.stueck, p13.einstand]} real ${summe("realisiert")}`);
  }
  for (const [nr, d, muster] of [[7, "07_leer_nur_kopfzeile.csv", /keine Buchungen/i]]) {
    let msg = "";
    try { erkennen(await datei(d, T), d); } catch (e) { msg = e.message; }
    pruefe(muster.test(msg), `Fall ${nr}: Meldung „${msg}“`);
  }
  // 9 Riesendatei
  const t0 = performance.now();
  const r9 = await fall(9, "09_riesendatei_20000_zeilen.csv");
  zeige("uebersicht"); ui.kalArt = "gv"; zeige("kalender"); ui.kalArt = null;
  const ms = performance.now() - t0;
  pruefe(D.buchungen.length === soll["9"].buchungen && nah(summe("realisiert"), soll["9"].realisiert, 0.05), `Fall 9: ${D.buchungen.length} Buchungen, ${summe("realisiert")}`);
  pruefe(ms < 20000, `Fall 9: zu langsam (${Math.round(ms)} ms)`);
  // 10 Kraken doppelt
  await fall(10, "10a_kraken_ledgers.csv");
  const r10 = await fall(10, "10b_kraken_trades.csv");
  const p10 = offen()[0];
  pruefe(r10.n === 0, `Fall 10: ${r10.n} doppelte Trades`);
  pruefe(p10 && nah(p10.stueck, 0.2, 1e-9) && nah(p10.einstand, soll["10"].einstand) && nah(summe("realisiert"), soll["10"].realisiert)
         && nah(kontoStand().stand, soll["10"].konto) && D.buchungen.length === soll["10"].buchungen, `Fall 10: ${p10 && [p10.stueck, p10.einstand]} ${summe("realisiert")} ${kontoStand()?.stand}`);
  // 25 Binance-Handelsverlauf (0.78): neues + altes Format, Sollwerte mit Python gerechnet (scratchpad soll_078.py)
  {
    const pos = (c) => offen().find((p) => p.instrument === c);
    const r25 = await fall(25, "25a_binance_handelsverlauf.csv"), b = pos("BTC"), e = pos("ETH");
    pruefe(b && nah(b.stueck, 0.00599, 1e-9) && nah(b.einstand, 359.4) && e && nah(e.stueck, 0.2, 1e-9) && nah(e.einstand, 500) && !pos("SOL") && nah(summe("realisiert"), 39.72),
           `Fall 25a Binance: n=${r25.n} BTC ${b && [b.stueck, b.einstand]} ETH ${e && e.einstand} SOL ${!!pos("SOL")} real ${summe("realisiert")}`);
    pruefe(D.buchungen.some((x) => /BNB/.test(x.notiz || "")), "Fall 25a Binance: Gebühr in BNB fehlt als Notiz");
    const r25b = await fall(26, "25b_binance_alt.csv"), a = pos("ADA");
    pruefe(a && nah(a.stueck, 599, 1e-9) && nah(a.einstand, 299.5) && nah(summe("realisiert"), 39.76), `Fall 25b Binance alt: n=${r25b.n} ADA ${a && [a.stueck, a.einstand]} real ${summe("realisiert")}`);
    // 0.89: USDT-Paar per Tageskurs in Euro (Attrappe statt Netz) - SOLUSDT 06.05.: 150 USDT, Gebuehr 0,3 USDT; Kurs vom 05.05. (Tag davor) 0,92
    const v89 = erkennen(await datei_("25a_binance_handelsverlauf.csv"), "25a_binance_handelsverlauf.csv"), sol = v89.buchungen.find((x) => x.name && /SOL|Solana/.test(x.name));
    pruefe(sol && sol.storno && sol.fx && sol.fx.w === "USDT" && /erst in Euro umrechnen/.test(sol.grund) && !/nicht in Euro/.test(sol.notiz || ""), `0.89 Binance: SOLUSDT vorher ${JSON.stringify(sol)}`);
    pruefe(JSON.stringify(kursAmTag({ "2026-05-05": 0.92 }, "2026-05-06")) === '[0.92,"2026-05-05"]' && kursAmTag({ "2026-05-01": 0.9 }, "2026-05-06")[0] === null, "0.89 Binance: kursAmTag (Tag davor ja, 5 Tage nein)");
    const [n89, o89] = binanceFxAnwenden(v89, { USDT: { "2026-05-05": 0.92 } });
    pruefe(n89 === 1 && o89 === 0 && !sol.storno && sol.kurs === 138 && sol.gebuehr === 0.276 && /umgerechnet: 150 USDT × 0,92 €/.test(sol.notiz), `0.89 Binance: SOLUSDT nachher n=${n89} offen=${o89} ${JSON.stringify(sol)}`);
    const v89b = erkennen(await datei_("25a_binance_handelsverlauf.csv"), "x.csv"), [n89b, o89b] = binanceFxAnwenden(v89b, {});
    pruefe(n89b === 0 && o89b === 1 && v89b.buchungen.find((x) => x.fx).storno, "0.89 Binance: ohne Tageskurs bleibt die Zeile übersprungen");
  }
  // 0.79 Tranchen: sofort (A) gegen Limit (B) + 2. Tranche - Testfall nur Testdaten (Sollwerte mit Python)
  {
    const v = vergleichRechnen({ art: "krypto", bestand: "0,005", einstand: "100.000", kurs: "60.000", budget: "500", limit: "50.250", limit2: "45.000", ziel: "70.000" });
    pruefe(v.A && v.A.einstand === 75000 && v.A.bestand === 0.01333333 && v.A.aenderungPct === -25 && v.B.einstand === 66888.52 && v.B.stueck === 0.00995025
           && v.B.aenderungPct === -33.11 && v.B2 && v.B2.einstand === 57556.47 && v.B2.kapital === 1000 && v.B2.einsatz === 1500 && v.diff.einstand === 8111.48
           && v.diff.stueckMehr === 0.00161692 && v.diff.wertMehr === 97.01 && v.ziel.markt === 900 && v.ziel.limit === 381.65 && v.ziel.diff === 518.35,
           `Tranchen-Vergleich: ${JSON.stringify(v)}`);
    const v2 = vergleichRechnen({ bestand: "0,005", einstand: "100.000", kurs: "60.000", budget: "500" });
    pruefe(v2.fehlt && v2.fehlt.length === 1, `Tranchen-Vergleich ohne Limit: ${JSON.stringify(v2)}`);
    const v3 = vergleichRechnen({ bestand: "0,005", einstand: "100.000", kurs: "60.000", budget: "500", limit: "65.000" });
    pruefe(v3.hinweise.length === 1 && v3.diff.einstand < 0, `Tranchen-Vergleich Limit über Kurs: ${JSON.stringify(v3.hinweise)}`);
    const n = nachkaufRechnen({ art: "krypto", bestand: "0,005", einstand: "100.000", kurs: "60.000", budget: "500", preisArt: "limit", limit: "50.250" });
    pruefe(!n.fehler.length && n.A.einstand === 66888.52 && n.kaufpreis === 50250 && n.A.wert === 897.01, `Nachkauf mit Limit-Kaufpreis: ${JSON.stringify(n.A)}`);
    const n2 = nachkaufRechnen({ bestand: "0,005", einstand: "100.000", kurs: "60.000", budget: "500", preisArt: "limit" });
    pruefe(n2.fehler.length === 1, "Nachkauf: Limit gewählt ohne Preis nicht abgefangen");
  }
  // 0.78 Fibonacci aus 4h-Kerzen
  {
    const fb = fibo4h(KERZEN_078);
    pruefe(fb && fb.hoch === 119.5 && fb.tief === 81.5 && fb.aufwaerts && nah(fb.stufen[4][1], 96.016, 1e-9) && nah(fb.stufen[2][1], 104.984, 1e-9)
           && nah(fb.pivot.P, 106.3333333, 1e-6) && nah(fb.pivot.R1, 110.1666667, 1e-6) && nah(fb.pivot.S1, 100.1666667, 1e-6) && fb.unterstuetzung === 81.5 && fb.widerstand === 112.5,
           `Fibonacci 4h: ${fb && JSON.stringify([fb.hoch, fb.tief, fb.aufwaerts, fb.stufen[4], fb.pivot, fb.unterstuetzung, fb.widerstand])}`);
    pruefe(fibo4h([]) === null && fibo4h(KERZEN_078.slice(0, 5)) === null, "Fibonacci 4h: zu wenige Kerzen nicht abgefangen");
  }
  // 21 Import ins falsche Depot (0.41): ganzen Import verschieben, einzelne Buchung zurueck, Import zuruecknehmen
  {
    const confirmAlt = window.confirm; window.confirm = () => true;
    const vorher = Object.keys(S.depots).length;
    await fall(21, "05_verkauft_und_neu_gekauft.csv");                       // landet in "Test 21"
    const a = S.aktiv, nA = D.buchungen.length, stA = offen()[0]?.stueck;
    const b = neueId("d"); S.depots[b] = neuesDepot("Test 21 richtig", "eigen");
    ui.seite = "buchungen"; ui.importWahl = null; zeichnen();
    const g = importGruppen();
    pruefe(g.length === 1 && g[0].n === nA && !!D.importe?.length, `Fall 21: Import-Gruppe ${g.length} / ${g[0]?.n} statt ${nA}`);
    document.querySelector(`#inhalt [data-import-wahl="${g[0].key}"]`).click();
    document.getElementById("import-ziel").value = b;
    document.querySelector(`#inhalt [data-import-verschieben="${g[0].key}"]`).click();
    pruefe(S.depots[a].buchungen.length === 0 && Object.keys(S.depots[a].instrumente).length === 0 && S.depots[b].buchungen.length === nA, `Fall 21: verschieben ${S.depots[a].buchungen.length} / ${S.depots[b].buchungen.length}`);
    oeffnen(b);
    pruefe(nah(offen()[0]?.stueck, stA, 1e-9) && nah(summe("realisiert"), soll["5"].realisiert), `Fall 21: Bestand nach Verschieben ${offen()[0]?.stueck} statt ${stA}`);
    // eine Buchung einzeln zurueck
    const eine = D.buchungen[0];
    ui.formular = { nr: eine.nr }; ui.seite = "buchungen"; zeichnen();
    document.getElementById("buchung-ziel").value = a;
    document.querySelector(`#inhalt [data-buchung-verschieben="${eine.nr}"]`).click();
    pruefe(S.depots[b].buchungen.length === nA - 1 && S.depots[a].buchungen.length === 1 && !!S.depots[a].instrumente[S.depots[a].buchungen[0].instrument], "Fall 21: Einzelbuchung verschieben");
    // Import zuruecknehmen
    ui.formular = null; ui.importWahl = null; zeichnen();
    const g2 = importGruppen();
    document.querySelector(`#inhalt [data-import-wahl="${g2[0].key}"]`).click();
    document.querySelector(`#inhalt [data-import-loeschen="${g2[0].key}"]`).click();
    pruefe(D.buchungen.length === 0 && Object.keys(D.instrumente).length === 0 && !(D.importe || []).length, `Fall 21: zurücknehmen ${D.buchungen.length} Buchungen übrig`);
    pruefe(Object.keys(S.depots).length === vorher + 2, "Fall 21: Depot-Anzahl");
    window.confirm = confirmAlt;
  }
  return f;
}

/** Klick-Test: jede Seite, jeden Knopf, jedes Formular, jeden Schalter - Fehler sammeln. */
async function klickTest(gross = false) {
  if (gross) {
    // grosser Stand: 6 Depots, 2 Jahre, Kursliste - wie beim Beta-Test
    localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
    const namen = ["1_kraken_krypto_halten_ledgers.csv", "2_bitvavo_krypto_sparplan.csv", "3_okx_krypto_handel.csv", "4_scalable_etf_sparplan.csv",
                   "5_smartbroker_einzelwerte.csv", "6_traderepublic_daytrading.csv", "7_kursliste_wochenkurse.csv"];
    await dateienEinlesen(await Promise.all(namen.map(async (n) => { const t = await datei(n, "grosstest/"); return { name: n, text: async () => t }; })));
    for (let k = 0; ui.vorschau && k < 20; k++) vorschauUebernehmen();
  } else await beispielStand();
  S.sachwerte = [{ id: "s1", name: "Laptop", art: "Technik", kaufdatum: "2025-01-01", kaufpreis: 1200, verlust: 25, wert: null }];
  S.watchlist = [{ id: "w1", name: "Testwert", kennung: "TEST", art: "Aktie", kurs: 10, kaufMarke: 9, verkaufMarke: 12, aufgenommen: "2026-01-01" }];
  S.notizen = [{ id: "n1", titel: "Plan", text: "x", datum: "2026-01-02T10:00:00Z", bezug: "",
                 rechner: { richtung: "short", einstieg: "93", hebel: "10", stop: "102,3", ziel: "77" } }];
  S.eigeneTermine = [{ id: "t1", datum: "2026-12-01", art: "Erinnerung", titel: "Test", depot: S.aktiv }];
  Object.values(S.depots)[1].person = "Partner";
  window.confirm = () => false; window.prompt = () => null; window.alert = () => {};
  const fehler = [];
  let wo = "";
  const fang = (e) => fehler.push(`${wo}: ${e.message || e.reason || e}`);
  window.addEventListener("error", fang); window.addEventListener("unhandledrejection", fang);
  const seiten = ["uebersicht", "positionen", "watchlist", "kalender", "news", "notizen", "mehr", "daten", "depots", "buchungen", "sicherheit",
                  "datenschutz", "einstellungen", "schluessel", "ki", "hinweise", "unterstuetzen", "webseiten", "sachwerte", "steuer", "feedback"];
  const SEL = "[data-ziel],[data-los],[data-ansicht],[data-person],[data-plus],[data-depot-edit],[data-kaltag],[data-kalmonat],[data-wertzeitraum]," +
              "[data-chartart],[data-aufteilung],[data-posansicht],[data-position],[data-notiz],[data-notiz-neu],[data-watch],[data-termin],[data-sachwert]," +
              "[data-einst],[data-steuerjahr],[data-rechner-auf],[data-kal],[data-kalart],[data-gvmonat],[data-newsfilter],[data-neu],[data-bearbeiten]," +
              "[data-rechner-richtung],[data-rechner-stop],[data-rechner-laden],[data-rechner-notiz],[data-depot],[data-chartart],[data-depot-leeren],[data-depot-weg]";
  const frisch = (sn) => { Object.assign(ui, { plus: null, depotEdit: null, sachwert: null, zuordnung: null, vorschau: null, einfuehrung: null }); zeige(sn); };
  const zurueckTaste = () => { for (let k = 0; k < 6 && window.zurueck(); k++); };
  let klicks = 0;
  for (const sn of seiten) {
    try { frisch(sn); } catch (e) { fehler.push(`Seite ${sn}: ${e.message}`); continue; }
    const n = document.querySelectorAll("#inhalt " + SEL.split(",").join(",#inhalt ")).length;
    for (let i = 0; i < n; i++) {
      try {
        frisch(sn);
        const el = document.querySelectorAll("#inhalt " + SEL.split(",").join(",#inhalt "))[i];
        if (!el) continue;
        wo = `${sn} › ${(el.textContent || el.outerHTML).trim().replace(/\s+/g, " ").slice(0, 40)}`;
        el.click(); klicks++;
        if (!document.getElementById("inhalt").innerHTML.trim()) fehler.push(`${wo}: leere Seite`);
        zeichnen(); zurueckTaste();
      } catch (e) { fehler.push(`${wo}: ${e.message}`); }
    }
    // Schalter/Auswahl umschalten und Formulare abschicken
    frisch(sn);
    for (const el of [...document.querySelectorAll("#inhalt select, #inhalt input[type=checkbox]")]) {
      try { wo = `${sn} › Schalter ${el.id || el.name || Object.keys(el.dataset)[0] || ""}`;
            if (el.tagName === "SELECT" && el.options.length > 1) el.selectedIndex = el.options.length - 1; else if (el.type === "checkbox") el.checked = !el.checked;
            el.dispatchEvent(new Event("change", { bubbles: true })); }
      catch (e) { fehler.push(`${wo}: ${e.message}`); }
    }
    frisch(sn);
    for (const id of [...document.querySelectorAll("#inhalt form")].map((f) => f.id).filter((x) => x && !/pin|pw-form|wiederherstellen/.test(x))) {
      try { frisch(sn); const f = document.getElementById(id); if (!f) continue; wo = `${sn} › Formular ${id}`;
            f.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); zeichnen(); zurueckTaste(); }
      catch (e) { fehler.push(`${wo}: ${e.message}`); }
    }
  }
  await new Promise((r) => setTimeout(r, 300));
  if (klicks < 60) fehler.push(`nur ${klicks} Klicks – Test unvollständig?`);
  ui.klicks = klicks;
  return fehler;
}

/** Kalender: jeden Monat der 2 Jahre blaettern, jeden Tag mit Eintrag antippen, Summen pruefen. */
async function kalenderTest() {
  const soll = await (await fetch("grosstest/erwartet.json")).json(), f = [];
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  const namen = ["1_kraken_krypto_halten_ledgers.csv", "2_bitvavo_krypto_sparplan.csv", "3_okx_krypto_handel.csv", "4_scalable_etf_sparplan.csv",
                 "5_smartbroker_einzelwerte.csv", "6_traderepublic_daytrading.csv", "7_kursliste_wochenkurse.csv"];
  await dateienEinlesen(await Promise.all(namen.map(async (n) => { const t = await datei(n, "grosstest/"); return { name: n, text: async () => t }; })));
  for (let k = 0; ui.vorschau && k < 20; k++) vorschauUebernehmen();
  ui.alle = true; ui.kalenderAlle = true; ui.kalArt = null;
  const alleIds = Object.keys(S.depots), ev = kalenderEreignisse(alleIds);
  // Kaeufe/Verkaeufe (0.38): je Tag+Wert+Richtung ein Eintrag, Stueck-Summe = Buchungen
  {
    const gruppen = new Set(), stSoll = {}, stIst = {};
    for (const id of alleIds) for (const b of S.depots[id].buchungen) if ((b.typ === "kauf" || b.typ === "verkauf") && b.datum) {
      gruppen.add(id + "|" + b.datum + "|" + b.instrument + "|" + b.typ); stSoll[b.typ] = (stSoll[b.typ] || 0) + (+b.stueck || 0); }
    const h = ev.filter((x) => x.art === "Kauf" || x.art === "Verkauf");
    if (h.length !== gruppen.size) f.push(`Kalender Käufe/Verkäufe: ${h.length} Einträge statt ${gruppen.size}`);
    for (const x of h) { const m = x.info.match(/([\d.,]+) Stück/); stIst[x.art === "Kauf" ? "kauf" : "verkauf"] = (stIst[x.art === "Kauf" ? "kauf" : "verkauf"] || 0) + (m ? zahl(m[1]) : 0); }
    for (const k of ["kauf", "verkauf"]) if (Math.abs((stIst[k] || 0) - (stSoll[k] || 0)) > 0.01 * Math.max(1, h.length)) f.push(`Kalender ${k}: ${stIst[k]} Stück statt ${stSoll[k]}`);
    if (ev.some((x) => x.art === "Ex-Dividende" && /nicht im Bestand/.test(x.info || ""))) f.push("Kommender Ex-Tag für verkauften Wert");
  }
  let divSumme = 0, tageGeklickt = 0, monate = 0;
  for (let m = new Date(Date.UTC(2024, 10, 1)); m <= new Date(Date.UTC(2026, 10, 1)); m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
    const mon = m.toISOString().slice(0, 7);
    ui.kalMonat = mon; ui.kalTag = null; zeige("kalender"); ui.kalenderAlle = true; ui.kalMonat = mon; zeichnen(); monate++;
    const imMonat = ev.filter((x) => x.datum.startsWith(mon));
    const zeilen = document.querySelectorAll("#inhalt .karte.liste .zeile").length;
    if (zeilen !== imMonat.length) f.push(`${mon}: ${zeilen} Zeilen statt ${imMonat.length}`);
    const sollDiv = imMonat.filter((x) => x.sicher).reduce((a, x) => a + x.eur, 0);
    divSumme += sollDiv;
    const angezeigt = zahl(document.querySelector("#inhalt .kennzahlen b").textContent);
    if (Math.abs((angezeigt || 0) - sollDiv) > 0.01) f.push(`${mon}: Dividenden angezeigt ${angezeigt} statt ${sollDiv.toFixed(2)}`);
    // jeden Tag mit Eintrag antippen: Liste = Eintraege dieses Tages
    for (const tag of [...new Set(imMonat.map((x) => x.datum))]) {
      const knopf = document.querySelector(`#inhalt [data-kaltag="${tag}"]`);
      if (!knopf) { f.push(`${tag}: Tag fehlt im Raster`); continue; }
      knopf.click(); tageGeklickt++;
      const n = document.querySelectorAll("#inhalt .karte.liste .zeile").length, sollN = imMonat.filter((x) => x.datum === tag).length;
      if (n !== sollN) f.push(`${tag}: ${n} Einträge statt ${sollN}`);
      knopf.isConnected || document.querySelector(`#inhalt [data-kaltag="${tag}"]`)?.click();   // Auswahl wieder aufheben
      ui.kalTag = null; zeichnen();
    }
  }
  const sollGesamt = Object.values(soll.depots).reduce((a, d) => a + d.dividenden, 0);
  if (Math.abs(divSumme - sollGesamt) > 0.05) f.push(`Dividenden im Kalender ${divSumme.toFixed(2)} statt ${sollGesamt.toFixed(2)} (Python)`);
  // Gewinn/Verlust je Tag: alle Monate blaettern, Summe = realisiert TR (Python)
  ui.kalArt = "gv"; ui.kalenderAlle = false; oeffnen(Object.keys(S.depots).find((k) => S.depots[k].name === "Trade Republic"));
  let gvSumme = 0;
  for (let m = new Date(Date.UTC(2024, 10, 1)); m <= new Date(Date.UTC(2026, 10, 1)); m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
    ui.gvMonat = m.toISOString().slice(0, 7); zeige("kalender"); ui.kalArt = "gv"; ui.gvMonat = m.toISOString().slice(0, 7); zeichnen();
    gvSumme += Object.entries(gvJeTag([S.aktiv])).filter(([d]) => d.startsWith(ui.gvMonat)).reduce((a, [, x]) => a + x.gv, 0);
    if (!document.querySelector("#inhalt .gvraster")) f.push(`G/V ${ui.gvMonat}: kein Raster`);
  }
  if (Math.abs(gvSumme - soll.daytrading.summe) > 0.05) f.push(`G/V-Kalender Summe ${gvSumme.toFixed(2)} statt ${soll.daytrading.summe}`);
  ui.kalArt = null;
  if (tageGeklickt < 30) f.push(`nur ${tageGeklickt} Tage geklickt`);
  ui.kalBericht = `${monate} Monate, ${tageGeklickt} Tage, ${ev.length} Einträge`;
  return f;
}

/** Englisch (0.38): jede Seite in kleinen und grossen Daten, Leiste/Kopf/Mehr uebersetzt, kein deutscher Text uebrig
 *  (ausser eigenen Namen: Depots, Wertpapiere, Notizen, Sachwerte, Importtexte). */
const SPRACHE_ORIGINAL = window.sprache;
/** 0.90: Aktiensplit, Sparplan, Chartmarken, Fehler-Hinweis beim Start, Ad-hoc DE+EN (F6). */
// 0.92: TR-Zeichnung (IPO) ohne doppelten Abzug, Reparatur alter Staende, Kalender ganzer Verlauf + Tagesdetail.
// ERFUNDENE Zahlen, Sollwerte mit Python (Decimal) gerechnet: Konto 958, IPO-Einstand 150,97, 20.11. +13,03, 24.11. -4,
// Reparatur alter Stand: Konto 849.
// 0.93: Positions-Chart „Mein Trade“ - erfundene Daten, Sollwerte mit Python: Ø 45,1 · Einstand 676,5 · BE 45,5556 · bei 60: G/V 214,5 (31,707 %) · CRV 1,5
//        Hebel: r = 0,1/1,1 · bei 160: G/V 139 · KO bei 95 · Alarm Stop 120 USD = 109,0909 €
/** 0.100: Fehler 1-6 (BUGLISTE_0.100) + Watchlist-Kalender (Heatmap, Termine, Insights) + KI „Point of Interest“.
 *  ECHTE Marktdaten vom 07.12.2026 (tests/beispieldaten/echt_20261207b + echt_20261207, Quelle QUELLE.md), Sollwerte: sollwerte_0100.py (Python, Decimal, zoneinfo). */
// 0.102: Pruef-Takt 1 Min. bis 24 Std. mit Daten-Hinweis, eigener News-Takt (auch unter News), Reihenfolge „Mehr“, Ton-Texte
// 0.103 (Wunsch 11.12.2026): zu jedem Betrag ein Prozentwert - Uebersicht, Steuer, Konto, G/V-Kalender, Rechner, Notiz-Text.
// Sollwerte: aus den Testdateien (tr_beispiel.csv, kraken_ledger.csv) ueber dieselben Buchungen nachgerechnet, keine erfundenen Zahlen.
async function neu0103Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); };
  const kachel = (titel) => [...document.querySelectorAll("#inhalt .kennzahlen > div")].find((d) => d.querySelector("small")?.textContent.trim().startsWith(titel));
  await beispielStand(); ui.einfuehrung = null; ui.verdeckt = false;
  // (A) Depot-Kopf: Depotwert, Einstand, Realisiert, Dividenden mit %
  zeige("uebersicht");
  const gesamtSicht = !!kachel("Wertpapiere");   // mehrere eigene Depots -> Gesamt-Kopf, sonst Depot-Kopf
  for (const t of [gesamtSicht ? "Wertpapiere" : "Depotwert", "Einstand", "Dividenden"]) { const k = kachel(t); pruefe(k && /%/.test(k.textContent), `Übersicht „${t}“ ohne %: ${k?.textContent}`); }
  const b = Object.values(bestand()), gd = gesamtSicht ? gesamtDaten() : null;
  const real = gd ? gd.real : b.reduce((s, p) => s + p.realisiert, 0), realEin = gd ? gd.realEin : b.reduce((s, p) => s + (p.realEin || 0), 0);
  const realEinD = b.reduce((s, p) => s + (p.realEin || 0), 0);
  const kr = kachel("Realisiert");
  // 0.114: Bezug = Einstand (wie Dividenden); ohne Bestand der verkaufte Einstand
  const estR = gd ? gd.einstand : b.reduce((s, p) => s + p.einstand, 0);
  const sollR = estR > 0 ? pct(real / estR * 100) + " auf den Einstand" : realEin > 0 ? pct(real / realEin * 100) + " auf verkauften Einstand" : null;
  if (sollR) pruefe(kr && kr.textContent.replace(/\u00a0/g, " ").includes(sollR.replace(/\u00a0/g, " ")), `Realisiert %: ${kr?.textContent} soll ${sollR}`);
  // Einstand der Verkaeufe unabhaengig aus den Buchungen (Durchschnittseinstand je Instrument+Konto)
  { const pos = {}; let ein = 0;
    for (const x of [...D.buchungen].sort((a, c) => (a.datum || "").localeCompare(c.datum || "") || a.nr - c.nr)) {
      if (KONTO_TYPEN.has(x.typ)) continue;
      const p = pos[x.instrument + "|" + (x.konto || "")] ??= { st: 0, ein: 0 }, st = +x.stueck || 0;
      if (x.typ === "kauf") { p.st += st; p.ein += st * (+x.kurs || 0) + (+x.gebuehr || 0); }
      else if (x.typ === "einbuchung") { p.st += st; p.ein += x.einstand != null ? +x.einstand : st * (+x.kurs || 0); }
      else if (x.typ === "verkauf" || x.typ === "ausbuchung") { const m = Math.min(st, Math.max(0, p.st)), ab = p.st > 0 ? p.ein * m / p.st : 0; if (x.typ === "verkauf") ein += ab; p.ein -= ab; p.st -= m; if (Math.abs(p.st) < 1e-9) { p.st = 0; p.ein = 0; } }
    }
    pruefe(Math.abs(ein - realEinD) < 0.01, `Einstand der Verkäufe ${realEinD} ≠ nachgerechnet ${ein}`); }
  // (B) Steuer: jede Zeile mit Betrag hat einen Anteil
  zeige("steuer");
  const zeilen = [...document.querySelectorAll("#inhalt table.tabelle tr")];
  pruefe(zeilen.length >= 8, "Steuer: zu wenig Zeilen " + zeilen.length);
  for (const z of zeilen) { const td = z.children[1]; if (td && /€/.test(td.textContent) && !/%|–/.test(td.textContent)) f.push("Steuer ohne %: " + z.textContent.trim().slice(0, 60)); }
  // (C) G/V-Kalender: Monat und Gesamt mit %
  const tage = gvJeTag([S.aktiv]), mit = Object.keys(tage).sort().at(-1);
  if (mit) { ui.kalArt = "gv"; ui.gvMonat = mit.slice(0, 7); ui.gvTag = mit; zeige("kalender");
    for (const t of ["Monat", "Gesamt"]) { const k = kachel(t); pruefe(k && /%/.test(k.textContent), `G/V-Kalender „${t}“ ohne %: ${k?.textContent}`); }
    const tr = document.querySelector("#inhalt .gvdetail table tr");
    pruefe(tr && /%/.test(tr.textContent), "Verkauf im Tagesdetail ohne %");
    ui.kalArt = null; ui.gvTag = null; }
  // (D) Rechner + Notiz-Text (Eingaben wie im 0.79-Test: echte BTC-Werte vom 16.11.2026)
  const d = { name: "Bitcoin", bestand: "0,005062", einstand: "98.972,23", kurs: "59.000", art: "krypto", budget: "500", ausstieg: "85000", trigger: "80000" };
  ui.notizReiter = "nachkauf"; ui.nachkaufOffen = true; ui.nachkauf = { ...d }; zeige("notizen");
  const nk = nachkaufErgebnis(d);
  pruefe(/vom bisherigen Einsatz/.test(nk) && /vom Kurs jetzt/.test(nk) && /Kurs jetzt [+−-]?\d/.test(nk), "Nachkauf-Ergebnis ohne neue %: " + nk.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200));
  const x = nachkaufRechnen(d), text = planText("nachkauf", d, x);
  const e0 = 98972.23, soll = pct((x.nach.einstand / e0 - 1) * 100).replace("+", "");
  pruefe(text.includes("(" + (x.nach.einstand / e0 - 1 > 0 ? "+" : "") + fPct.format((x.nach.einstand / e0 - 1) * 100) + " %)"), `Notiz-Text Einstand ohne %: ${text} (soll ${soll})`);
  pruefe(/Break-even [\d.,]+ \([+−-]?[\d.,]+ %\)/.test(text), "Notiz-Text Break-even ohne %: " + text);
  const g = gewinnErgebnis({ art: "krypto", bestand: "0,005062", einstand: "98.972,23", modus: "pct", k1: "120.000", a1: "50" });
  pruefe(/vom Einsatz/.test(g) && /\(\s*[+−-]?[\d.,]+ %\)/.test(g.replace(/<[^>]+>/g, "")), "Gewinnmitnahme ohne neue %");
  // (E) Verstecken „alles“: Prozente werden mit versteckt
  S.einstellungen.verstecken = "alles"; ui.verdeckt = true; zeige("uebersicht");
  const kd = kachel("Dividenden");
  pruefe(kd && /•• %/.test(kd.textContent) && !/\d %/.test(kd.textContent), "verdeckt: Dividenden-% sichtbar: " + kd?.textContent);
  ui.verdeckt = false; S.einstellungen.verstecken = "betraege";
  return f;
}

/** 0.136 (Meldung 24.12.2026): Bitunix-Import in einem Schritt, Futures-Konto mit Verlauf, Einzahlung, offenen Positionen, Direktabruf ohne Doppelte. Datei 27a (erfunden), Sollwerte Python. */
/** 0.139 (Wunsch 24.12.2026): Alarme und Toene auf Handy, Desktop und im Chart gleich. Kurse erfunden, 1 EUR = 1,25 $. */
async function neu0139Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, kopie = (x) => JSON.parse(JSON.stringify(x)), warte = (ms) => new Promise((r) => setTimeout(r, ms));
  const neuStand = () => { localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; S.einstellungen.eurUsd = { kurs: 1.25, datum: heute() }; oeffnen("d1"); ui.einfuehrung = null; D.instrumente.i1 = { name: "Testwert", ticker: "TST.DE", art: "Aktie", kurs: 10 };
    S.watchlist = [{ id: "w1", name: "Bitcoin", kennung: "BTC", ticker: "BTC-EUR", art: "Krypto", kurs: 40000 }, { id: "w2", name: "US-Wert", kennung: "TSTU", ticker: "TSTU", art: "Aktie", kurs: 80 }]; };
  neuStand();
  const al = (o) => { const a = { id: neueId("a"), erstellt: heute(), an: true, name: "x", ...o }; alarme().push(a); return a; };
  // Zuordnung: was passt in den Chart?
  const c = (o) => { const x = alarmZuChart({ id: "a1", name: "Über-Marke", ...o }); return x ? [x.sym, x.q, x.art, x.richt || "", x.preis || x.ziel, x.ton || "", x.text || ""].join("|") : "-"; };
  pruefe(c({ bezug: "w:w1", art: "ueber", wert: 60000, waehrung: "USD", ton: 9 }) === "BTCUSDT|binance|preis|hoch|60000|gong|", "BTC: " + c({ bezug: "w:w1", art: "ueber", wert: 60000, waehrung: "USD", ton: 9 }));
  pruefe(c({ bezug: "w:w1", art: "ueber", wert: 60000 }) === "-", "Euro-Alarm auf Coin darf nicht in den Dollar-Chart");
  pruefe(c({ bezug: "p:d1:i1", art: "unter", wert: 9, name: "Stop" }) === "TST.DE|yahoo|preis|runter|9||Stop" && c({ bezug: "p:d1:i1", art: "unter", wert: 9, waehrung: "USD" }) === "-", "Euro-Börse");
  pruefe(c({ bezug: "w:w2", art: "stufen", ziel: 120, start: 100, grob: 5, fein: 1, waehrung: "USD" }) === "TSTU|yahoo|stufen||120||", "US-Aktie Stufen");
  pruefe(c({ bezug: "w:w1", art: "zone", von: 1, bis: 2, waehrung: "USD" }) === "-" && c({ bezug: "w:w1", art: "prozent", prozent: 5, basis: 1, waehrung: "USD" }) === "-", "Zone/Prozent bleiben in der App");
  // Zeitstempel, Loeschen, Handy <-> Desktop
  const a1 = al({ bezug: "w:w1", art: "unter", wert: 30000, waehrung: "USD" }), a2 = al({ bezug: "w:w1", art: "ueber", wert: 70000, waehrung: "USD" }); sichern();
  pruefe(a1.g > 0 && a1.scharf === a1.g, "Stempel fehlt"); const g1 = a1.g; sichern(); pruefe(a1.g === g1, "Stempel ohne Änderung neu"); await warte(5);
  a1.name = "Neuer Name"; sichern(); pruefe(a1.g > g1 && a1.scharf === g1, "Name: nur g"); const drueben = kopie(S); await warte(5);
  a1.wert = 31000; sichern(); S.alarme = alarme().filter((x) => x.id !== a2.id); sichern(); pruefe(S.alarmWeg[a2.id] > 0, "Gelöschtes nicht gemerkt");
  const v = alarmeVereinen(drueben, S), v2 = alarmeVereinen(S, drueben); pruefe(v.alarme.length === 1 && v.alarme[0].wert === 31000 && !alarmeAnders(v, v2) && !alarmeAnders(S, v) && alarmeAnders(drueben, v), "Vereinen: " + JSON.stringify(v));
  pruefe(abglKern(drueben) === abglKern(S), "Alarm-Änderung darf keine Rückfrage auslösen"); pruefe(abglKern(drueben, true) !== abglKern(S, true), "alter Rechenweg");
  const alt = kopie(drueben); for (const x of alt.alarme) { delete x.g; delete x.scharf; } delete alt.alarmWeg; pruefe(abglEntscheid(drueben, S, abglKern(alt, true)) === "gleich" && abglKern(alt, true) === abglKern(drueben, true), "erster Abgleich nach dem Update");
  const wieder = kopie(drueben); S = Object.assign(S, alarmeVereinen(S, wieder)); alarmeMerken(); pruefe(alarme().length === 1, "Gelöschter kommt zurück");
  // Toene
  neuStand(); const t = (o, k = "") => alarmTonFuer({ art: "ueber", name: "x", ...o }, k);
  pruefe([t({}), t({ art: "unter" }), t({ name: "Ziel 1" }), t({ name: "Teilverkauf 2" }), t({ name: "Stop", art: "unter" }), t({ name: "Stopp-Test", ton: 3 }), t({ art: "zone" })].join() === "23,24,13,13,14,3,0", "Töne: " + [t({}), t({ art: "unter" }), t({ name: "Ziel 1" }), t({ name: "Stop", art: "unter" })].join());
  S.einstellungen.alarmToene = { "BTC-EUR": 4 }; S.einstellungen.alarmToeneRicht = { TSTU: { hoch: 10, runter: 12 } };
  pruefe([t({}, "BTC-EUR"), t({ name: "Stop" }, "BTC-EUR"), t({}, "TSTU"), t({ art: "unter" }, "TSTU")].join() === "4,14,10,12", "Ton je Wert");
  S.einstellungen.alarmToene = {}; S.einstellungen.alarmToeneRicht = {}; S.einstellungen.alarmKlang = { standardTon: 8 }; pruefe(t({}) === 0 && t({ name: "Stop" }) === 14, "eigener Standard-Ton bleibt"); S.einstellungen.alarmRichtung = { hoch: 99 }; pruefe(t({}) === 99 && tonNachChart(99) === "aus" && tonAusChart("aus") === 99, "kein Ton");
  // Chart -> App -> Chart mit nachgestellter Gegenstelle
  neuStand(); const jetzt = Date.now(), chart = { alarme: [{ id: "retr-BTC-1h.500", sym: "BTCUSDT", q: "bitunix", art: "preis", preis: 55000, richt: "hoch", ton: "gong", text: "Marke", t: jetzt, g: jetzt, scharf: jetzt, aus: null }, { id: "neu-ondo", sym: "ONDOUSDT", q: "binance", art: "preis", preis: 1.5, richt: "runter", ton: null, t: jetzt, g: jetzt, scharf: jetzt, aus: null }], weg: [] };
  let r = alarmeMitChart(chart); alarmeMerken(); sichern(); const b = alarme().find((x) => x.id === "retr-BTC-1h.500");
  pruefe(alarme().length === 2 && r.senden.length === 0 && b.bezug === "w:w1" && b.art === "ueber" && b.wert === 55000 && b.ton === 9 && b.g === jetzt && S.watchlist.some((w) => w.id === "wcondo" && w.art === "Krypto"), "aus dem Chart: " + JSON.stringify(alarme()));
  pruefe(alarmeMitChart(chart).senden.length === 0 && !alarmeMitChart(chart).anders, "Hin und Her"); await warte(5);
  b.wert = 56000; sichern(); r = alarmeMitChart(chart); pruefe(r.senden.length === 1 && r.senden[0].preis === 56000 && r.senden[0].q === "bitunix" && r.senden[0].g > jetzt, "zum Chart: " + JSON.stringify(r.senden));
  chart.alarme[0] = { ...r.senden[0], aus: { t: Date.now() + 5, kurs: 56000 } }; r = alarmeMitChart(chart); pruefe(r.frisch.length === 1 && b.an === false && b.aus.kurs === 56000, "ausgelöst: " + JSON.stringify(b)); alarmeMerken();
  chart.alarme.pop(); chart.weg.push({ id: "neu-ondo", g: jetzt + 10 }); alarmeMitChart(chart); pruefe(!alarme().some((x) => x.id === "neu-ondo") && S.alarmWeg["neu-ondo"], "im Chart gelöscht");
  { const x = al({ bezug: "w:w1", art: "ueber", wert: 45000, waehrung: "USD", name: "schon" }); sichern(); const s = alarmeMitChart(chart).senden.find((y) => y.id === x.id); pruefe(s?.aus?.t > 0, "schon erreichter Alarm klingelt im Chart: " + JSON.stringify(s)); }
  toeneAusChart({ g: 5, werte: { hoch: "gong", runter: "tropfen", tp: "gewinn", sl: "sirene", symbole: { BTC: { hoch: "kasse", runter: "trommel" }, TSTU: { hoch: "doppel", runter: "doppel" }, FREMD: { hoch: "gong", runter: "gong" } } } });
  const z = toeneZuChart({ symbole: { FREMD: { hoch: "gong", runter: "gong" } }, lautstaerke: .3 }); pruefe(z.hoch === "gong" && z.runter === "tropfen" && z.sl === "sirene" && z.lautstaerke === .3 && z.symbole.BTC?.runter === "trommel" && z.symbole.TSTU?.hoch === "doppel" && z.symbole.FREMD?.hoch === "gong", "Töne hin und zurück: " + JSON.stringify(z));
  // Oberflaeche, auch Englisch ohne deutschen Rest
  ui.chartAl = { zeit: Date.now(), zahl: 2, fehler: "" }; const altAb = window.Android.chartAlarme; window.Android.chartAlarme = () => {}; S.einstellungen.sprache = "en"; window.__fehlend = new Set();
  zeige("alarmeinst"); pruefe(document.querySelectorAll("[data-ton-ereignis]").length === 4 && document.querySelector('[data-ton-ereignis="hoch"]').value === "9", "Töne je Ereignis fehlen");
  { const s = document.querySelector('[data-ton-ereignis="sl"]'); s.value = "99"; s.dispatchEvent(new Event("change", { bubbles: true })); await warte(30); pruefe(S.einstellungen.alarmRichtung.sl === 99 && S.einstellungen.toeneG > 5, "Auswahl nicht gespeichert"); }
  ui.watchReiter = "alarme"; zeige("watchlist"); pruefe(/In sync with the Chart Analyst: 2 alarms/.test(document.getElementById("chart-alarme")?.innerText || ""), "Zeile: " + document.getElementById("chart-alarme")?.innerText);
  pruefe(/triggered \d/.test(document.getElementById("inhalt").textContent), "ausgelöst fehlt"); ui.chartAl.fehler = "x"; zeichnen(); await warte(20);
  for (const s of window.__fehlend) if (/[a-zäöü]{3}/i.test(s) && !/^(Marke|schon|Testwert|US-Wert|Bitcoin|BTC-EUR)$/.test(s)) f.push("Englisch fehlt: " + s.slice(0, 80)); window.__fehlend = null; S.einstellungen.sprache = "de";
  for (const x of WAS_NEU["0.140"].concat(WAS_NEU_KURZ["0.140"])) pruefe(trKern(x, "en"), "Englisch Was-ist-neu: " + x.slice(0, 40));
  if (altAb) window.Android.chartAlarme = altAb; else delete window.Android.chartAlarme; ui.chartAl = ui.watchReiter = null; localStorage.clear();
  return f;
}
/** Rechnung bis 0.141, nur zum Vergleich: Die Uebersicht darf sich durch den Nachweis nicht veraendert haben. */
function steuerJahreAlt(depotIds) {
  const j = {};
  const jahr = (d) => j[d.slice(0, 4)] ??= { aktienPlus: 0, aktienMinus: 0, sonstige: 0, hebel: 0, ertraege: 0, kryptoPflichtig: 0, kryptoFrei: 0, steuer: 0 };
  for (const id of depotIds) {
    const d = S.depots[id], pos = {}, posten = {};
    for (const b of [...d.buchungen].sort((x, y) => (x.datum || "").localeCompare(y.datum || "") || x.nr - y.nr)) {
      if (!b.datum) continue;
      const i = d.instrumente[b.instrument] || {}, st = +b.stueck || 0, geb = +b.gebuehr || 0, steu = +b.steuer || 0;
      if (KONTO_TYPEN.has(b.typ)) { if (b.typ === "zinsen") { jahr(b.datum).ertraege += +b.betrag || 0; jahr(b.datum).steuer += steu; } continue; }
      if (b.typ === "dividende") { const y = jahr(b.datum); y.ertraege += +b.betrag || 0; y.steuer += steu; continue; }
      if (i.art === "Krypto") {
        const l = posten[b.instrument] ??= [];
        if (b.typ === "kauf") l.push({ tag: b.datum, st, kosten: st * (+b.kurs || 0) + geb });
        else if (b.typ === "einbuchung") l.push({ tag: b.datum, st, kosten: b.einstand != null ? +b.einstand : 0 });
        else if (b.typ === "verkauf" || b.typ === "ausbuchung") {
          let rest = st;
          while (rest > 1e-12 && l.length) {
            const p = l[0], n = Math.min(rest, p.st), kosten = p.kosten * n / p.st;
            if (b.typ === "verkauf") {
              const g = n * (+b.kurs || 0) - geb * n / st - kosten;
              if (b.datum >= fristEnde(p.tag)) jahr(b.datum).kryptoFrei += g; else jahr(b.datum).kryptoPflichtig += g;
            }
            p.kosten -= kosten; p.st -= n; rest -= n;
            if (p.st <= 1e-12) l.shift();
          }
          if (b.typ === "verkauf") jahr(b.datum).steuer += steu;
        }
        continue;
      }
      const p = pos[b.instrument] ??= { st: 0, ein: 0 };
      if (b.typ === "kauf") { p.st += st; p.ein += st * (+b.kurs || 0) + geb; }
      else if (b.typ === "einbuchung") { p.st += st; p.ein += b.einstand != null ? +b.einstand : st * (+b.kurs || 0); }
      else if (b.typ === "verkauf" || b.typ === "ausbuchung") {
        const m = Math.min(st, Math.max(0, p.st)), abg = p.st > 0 ? p.ein * m / p.st : 0;
        if (b.typ === "verkauf") {
          const g = m * (+b.kurs || 0) - geb - abg, y = jahr(b.datum);
          if ((i.art || "Aktie") === "Aktie") { if (g >= 0) y.aktienPlus += g; else y.aktienMinus += g; } else if (b.ohneBezug || i.art === "Perp") y.hebel += g; else y.sonstige += g;
          y.steuer += steu;
        }
        p.ein -= abg; p.st -= m;
      }
    }
  }
  return j;
}
/** 0.142 (Wunsch 25.12.2026): Steuer-Nachweis ueber alle eigenen Depots. Nur erfundene Daten. */
async function neu0142Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, q = (s) => document.querySelector(s), nah = (a, b) => Math.abs(a - b) < 1e-6;
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; const d1 = S.depots.d1; d1.name = "Depot <Eins>";
  Object.assign(d1.instrumente, { a: { name: "Aktie A", isin: "TEST00000001", art: "Aktie" }, k: { name: "Coin K", ticker: "KKK-EUR", art: "Krypto" }, e: { name: "=1+1", art: "ETF" }, h: { name: "Perp H", art: "Perp" } });
  let nr = 100; const b = (d, typ, instrument, datum, o) => d.buchungen.push({ nr: nr++, typ, instrument, datum, ...o });
  b(d1, "kauf", "a", "2024-01-10", { stueck: 10, kurs: 100, gebuehr: 1 }); b(d1, "verkauf", "a", "2025-03-01", { stueck: 4, kurs: 150, gebuehr: 1, steuer: 20 });
  b(d1, "kauf", "k", "2024-01-10", { stueck: 1, kurs: 1000, gebuehr: 10 }); b(d1, "kauf", "k", "2025-01-10", { stueck: 1, kurs: 2000, gebuehr: 0 }); b(d1, "verkauf", "k", "2025-02-01", { stueck: 1.5, kurs: 3000, gebuehr: 15, steuer: 3 });
  b(d1, "verkauf", "k", "2025-06-01", { stueck: 2, kurs: 1000, gebuehr: 0 });
  b(d1, "einbuchung", "e", "2025-01-01", { stueck: 2, kurs: 50 }); b(d1, "verkauf", "e", "2025-05-05", { stueck: 2, kurs: 60, gebuehr: 0 });
  b(d1, "dividende", "a", "2025-04-04", { betrag: 12.5, steuer: 2 }); b(d1, "zinsen", undefined, "2025-04-05", { betrag: 3, steuer: 0.5 });
  S.depots.d2 = { ...JSON.parse(JSON.stringify(d1)), name: "Zwei", instrumente: { a: { name: "Aktie A", isin: "TEST00000001", art: "Aktie" } }, buchungen: [] }; const d2 = S.depots.d2;
  b(d2, "kauf", "a", "2024-01-10", { stueck: 10, kurs: 100, gebuehr: 1 }); b(d2, "verkauf", "a", "2025-03-01", { stueck: 4, kurs: 150, gebuehr: 1, steuer: 20 });
  S.depots.d3 = { ...JSON.parse(JSON.stringify(d2)), name: "Fremd", rolle: "beobachtet" };
  const n = steuerNachweis("2025"), top = (t) => n.zeilen.filter((z) => z.topf === t);
  pruefe(n.depots.join() === "Depot <Eins>,Zwei", "Depots: " + n.depots);
  // von Hand: 4 × 150 − 1 − 1001 × 4/10 = 198,60
  pruefe(top("aktien").length === 2 && nah(top("aktien")[0].gv, 198.6) && top("aktien")[0].kauf === "2024-01-10" && top("aktien")[0].steuer === 20, "Aktie: " + JSON.stringify(top("aktien")));
  pruefe(n.doppelt === 1 && top("aktien")[1].doppelt === "Depot <Eins>", "doppelt: " + n.doppelt);
  // Krypto: 1 Stück frei (3000 − 10 − 1010 = 1980), 0,5 Stück pflichtig (1500 − 5 − 1000 = 495); Steuer nur einmal
  pruefe(top("kryptoFrei").length === 1 && nah(top("kryptoFrei")[0].gv, 1980) && nwTage(top("kryptoFrei")[0]) === 388, "Krypto frei: " + JSON.stringify(top("kryptoFrei")));
  pruefe(top("kryptoPflichtig").length === 2 && nah(top("kryptoPflichtig")[0].gv, 495) && nah(top("kryptoPflichtig")[1].gv, 500 - 1000), "Krypto pflichtig: " + JSON.stringify(top("kryptoPflichtig")));
  pruefe(nah(n.zeilen.filter((z) => z.name === "Coin K").reduce((s, z) => s + z.steuer, 0), 3), "Steuer doppelt gezählt");
  pruefe(top("fehlt").length === 1 && nah(top("fehlt")[0].stueck, 1.5) && /Kauf fehlt/.test(top("fehlt")[0].luecke), "Fehlbestand: " + JSON.stringify(top("fehlt")));
  pruefe(n.luecken === 2 && /Kaufpreis unbekannt/.test(top("sonstige")[0].luecke), "Lücken: " + n.luecken);
  pruefe(nah(n.summe.aktienPlus, 397.2) && nah(n.summe.kryptoFrei, 1980) && nah(n.summe.kryptoPflichtig, -5) && nah(n.summe.sonstige, 20) && nah(n.summe.ertraege, 15.5) && nah(n.summe.steuer, 45.5), "Summe: " + JSON.stringify(n.summe));
  // Dateien
  const csv = nachweisCsv(n), z = csv.split("\r\n"); pruefe(csv.startsWith("﻿Bereich;Name") && z.length === n.zeilen.length + 2 && z.every((x, i) => i === z.length - 1 || x.split(";").length === 15), "CSV-Aufbau: " + z.length);
  pruefe(csv.includes(";'=1+1;") && csv.includes("198,60") && csv.includes("10.01.2024"), "CSV-Inhalt");
  const h = nachweisHtml(n), doc = new DOMParser().parseFromString(h, "text/html"); pruefe(!/<Eins>/.test(h) && /Depot &lt;Eins&gt;/.test(h) && !doc.querySelector("script") && doc.querySelectorAll("tbody tr").length === n.zeilen.length + 8, "HTML: " + doc.querySelectorAll("tbody tr").length);
  pruefe(/1\.980,00 €/.test(doc.body.textContent) && /2 Zeilen haben keinen vollständigen/.test(doc.body.textContent) && !/undefined|NaN/.test(h + csv), "HTML-Inhalt"); window.__nachweis = h;
  // Zufall gegen die alte Rechnung: 40 Depots mit je 300 Buchungen
  let saat = 7; const zu = () => (saat = (saat * 16807) % 2147483647) / 2147483647, ids = [];
  for (let k = 0; k < 40; k++) { const d = S.depots["z" + k] = { ...JSON.parse(JSON.stringify(d1)), name: "Z" + k, buchungen: [] }; ids.push("z" + k);
    for (let m = 0; m < 300; m++) { const typ = ["kauf", "kauf", "verkauf", "verkauf", "einbuchung", "ausbuchung", "dividende", "zinsen"][Math.floor(zu() * 8)], ins = ["a", "k", "e", "h"][Math.floor(zu() * 4)];
      b(d, typ, typ === "zinsen" ? undefined : ins, `202${3 + Math.floor(zu() * 4)}-0${1 + Math.floor(zu() * 9)}-1${Math.floor(zu() * 10)}`, { stueck: +(zu() * 5).toFixed(4), kurs: +(zu() * 900).toFixed(2), gebuehr: +(zu() * 3).toFixed(2), steuer: +(zu() * 4).toFixed(2), betrag: +(zu() * 30).toFixed(2), ...(zu() < .3 ? { einstand: +(zu() * 500).toFixed(2) } : {}), ...(ins === "h" && zu() < .5 ? { ohneBezug: true } : {}) }); } }
  const neu = steuerJahre(ids), altR = steuerJahreAlt(ids); pruefe(Object.keys(neu).sort().join() === Object.keys(altR).sort().join() && Object.keys(neu).length === 4, "Jahre: " + Object.keys(neu));
  for (const j in altR) for (const k in altR[j]) pruefe(Math.abs(neu[j][k] - altR[j][k]) < 1e-6, `alt/neu ${j} ${k}: ${neu[j][k]} statt ${altR[j][k]}`);
  for (const id of ids) delete S.depots[id];
  // Oberfläche: Karte, Nachfrage, Datei
  ui.steuerJahr = "2025"; zeige("steuer"); pruefe(/Ohne vollständigen Kaufbeleg\s*2/.test(q("#steuer-nachweis")?.innerText || ""), "Karte: " + q("#steuer-nachweis")?.innerText);
  const cf = window.confirm, ex = APP?.exportieren, raus = []; if (APP) APP.exportieren = (...x) => raus.push(x); window.confirm = () => false; q('[data-steuernachweis="html"]').click(); pruefe(!raus.length, "ohne Ja gespeichert"); window.confirm = () => true;
  q('[data-steuernachweis="html"]').click(); q('[data-steuernachweis="csv"]').click(); window.confirm = cf; if (APP) APP.exportieren = ex;
  pruefe(raus.length === 2 && raus[0][0] === "Steuer-Nachweis-2025.html" && raus[0][1] === "text/html" && raus[1][0] === "Steuer-Nachweis-2025.csv" && raus[1][2].startsWith("﻿"), "Export: " + raus.map((x) => x[0]));
  S.einstellungen.sprache = "en"; window.__fehlend = new Set(); zeichnen(); await new Promise((r) => setTimeout(r, 30)); pruefe(/Tax record/.test(q("#steuer-nachweis").innerText) && /Without a complete purchase record/.test(q("#steuer-nachweis").innerText), "englisch: " + q("#steuer-nachweis").innerText);
  for (const s of window.__fehlend) if (/[a-zäöü]{3}/i.test(s) && !/^Depot <Eins>$/.test(s)) f.push("Englisch fehlt: " + s.slice(0, 80)); window.__fehlend = null; S.einstellungen.sprache = "de";
  for (const x of WAS_NEU["0.142"].concat(WAS_NEU_KURZ["0.142"])) pruefe(trKern(x, "en"), "Englisch fehlt: " + x.slice(0, 40));
  ui.steuerJahr = null; localStorage.clear();
  return f;
}

/** 0.141 (Wunsch 25.12.2026): Töne, die hörbar steigen oder fallen, Ansage nach dem Ton, Alarme nur im Chart (Bruch + Retest) zum Lesen, Bilder aus dem Chart. */
async function neu0141Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, warte = (ms) => new Promise((r) => setTimeout(r, ms)), q = (s) => document.querySelector(s);
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; S.einstellungen.eurUsd = { kurs: 1.25, datum: heute() }; oeffnen("d1"); ui.einfuehrung = null;
  S.watchlist = [{ id: "w1", name: "Bitcoin", kennung: "BTC", ticker: "BTC-EUR", art: "Krypto", kurs: 40000 }, { id: "w2", name: "Euro-Wert", kennung: "TST.DE", ticker: "TST.DE", art: "Aktie", kurs: 80 }, { id: "w3", name: "Dogecoin", kennung: "DOGE", ticker: "DOGE-EUR", art: "Krypto", kurs: .1 }];
  S.alarme = [{ id: "a1", name: "x", bezug: "w:w1", art: "ueber", wert: 60000, waehrung: "USD", an: true, erstellt: heute() }, { id: "a2", name: "Stop", bezug: "w:w1", art: "unter", wert: 30000, waehrung: "USD", an: true, erstellt: heute() },
    { id: "a3", name: "x", bezug: "w:w2", art: "unter", wert: 70, an: true, erstellt: heute() }, { id: "a4", name: "x", bezug: "w:w3", art: "zone", von: .01, bis: .02, an: true, erstellt: heute() }];
  // Liste: gleiche Länge, jeder Name einmal, Nummern passen zum Chart
  pruefe(ALARM_TOENE.length === 26 && TON_CHART.length === 27 && new Set(TON_CHART).size === 27 && new Set(ALARM_TOENE).size === 26, "Tonliste: " + ALARM_TOENE.length + "/" + TON_CHART.length);
  pruefe([16, 17, 18, 23, 24, 26].map(tonNachChart).join() === "wahwah,rauflang,runterlang,rauftreppe,runtertreppe,runterklopf" && tonAusChart("raufzwei") === 19, "Nummern");
  for (let i = 17; i <= 26; i++) pruefe((i % 2 ? /^⬆ Rauf/ : /^⬇ Runter/).test(ALARM_TOENE[i - 1]) && (i % 2 ? /^rauf/ : /^runter/).test(TON_CHART[i]), "Richtung bei Ton " + i);
  pruefe(alarmTonFuer(S.alarme[0], "BTC-EUR") === 23 && alarmTonFuer(S.alarme[2], "TST.DE") === 24 && alarmTonFuer(S.alarme[1], "BTC-EUR") === 14, "Vorgabe steigt/fällt/Stop");
  // Ein Ton, den die App nicht kennt, bleibt im Chart stehen
  const neu = { hoch: "zukunft", runter: "runterdrei", tp: "gewinn", sl: "summer", ansage: true, symbole: { BTC: { hoch: "zukunft", runter: "runterklopf" }, DOGE: { hoch: "zukunft", runter: "morgen" }, FREMD: { hoch: "zukunft", runter: "gong" } } };
  toeneAusChart({ g: 7, werte: neu }); const z = toeneZuChart(JSON.parse(JSON.stringify(neu)));
  pruefe(z.hoch === "zukunft" && z.runter === "runterdrei" && z.ansage === true && JSON.stringify(z.symbole) === JSON.stringify(neu.symbole) && toeneDruck(z) === toeneDruck(neu), "unbekannter Ton geht verloren: " + JSON.stringify(z));
  pruefe(alarmTonFuer({ art: "ueber", name: "x" }, "") === 0 && EIN().alarmAnsage === true, "unbekannter Ton: hier Standard");
  S.einstellungen.alarmToene = {}; S.einstellungen.alarmToeneRicht = {}; pruefe(!toeneZuChart({ symbole: { BTC: { hoch: "gong", runter: "gong" } } }).symbole.BTC, "zurückgesetzter Ton bleibt im Chart"); S.einstellungen.alarmToeneRicht = { "BTC-EUR": { hoch: 17, runter: 26 } };
  // Ansage: Name der Datei, Übergabe an den Hintergrund
  let j = null; const alt = {}; for (const k of ["wachterSetzen", "tonMitAnsage", "tonProbe", "chartAlarme"]) alt[k] = APP[k]; const gespielt = [];
  Object.assign(APP, { wachterSetzen: (x) => { j = JSON.parse(x || "null"); return true; }, tonMitAnsage: (n, l, s) => gespielt.push([n, s].join()), tonProbe: (n) => gespielt.push(String(n)), chartAlarme: () => {} });
  S.einstellungen.hinweise = { ...hinweise(), an: true };
  const marken = () => { j = null; wachterAbgleich(); const m = {}; for (const w of j?.werte || []) for (const k of w.marken || []) m[k.id] = k.ansage || ""; return m; };
  let m = marken(); pruefe(m.a1 === "st_de_btc_hoch" && m.a2 === "st_de_btc_sl" && m.a3 === "st_de_kurs_runter" && m.a4 === "", "Ansage je Alarm: " + JSON.stringify(m));
  S.einstellungen.sprache = "en"; m = marken(); pruefe(m.a1 === "st_en_btc_hoch", "Ansage englisch: " + m.a1); S.einstellungen.sprache = "de";
  alarmHoeren(S.alarme[0]); alarmHoeren(S.alarme[3]); pruefe(gespielt.join("|") === "17,st_de_btc_hoch|0", "gespielt: " + gespielt.join("|"));
  S.einstellungen.alarmAnsage = false; m = marken(); pruefe(Object.values(m).every((x) => !x) && j, "Ansage aus: " + JSON.stringify(m));
  // Oberfläche: Schalter, Probe, Liste „Nur im Chart“
  zeige("alarmeinst"); const k = q("#klang-ansage"); pruefe(k && !k.checked, "Schalter fehlt"); const g = S.einstellungen.toeneG; await warte(5); k.checked = true; k.dispatchEvent(new Event("change", { bubbles: true })); await warte(30);
  pruefe(EIN().alarmAnsage === true && S.einstellungen.toeneG > g && q("#klang-ansage").checked, "Schalter speichert nicht"); gespielt.length = 0;
  q('[data-ansage-probe="ueber"]').click(); q('[data-ansage-probe="unter"]').click(); pruefe(gespielt.join("|") === "17,st_de_btc_hoch|26,st_de_btc_runter", "Probe: " + gespielt.join("|"));
  pruefe(q('[data-ton-ereignis="hoch"]').options.length === 28, "Auswahl: " + q('[data-ton-ereignis="hoch"]').options.length);
  ui.chartAl = { zeit: Date.now(), zahl: 2, fehler: "", nur: [{ id: "r1", kn: 4, sym: "XRPUSDT", aus: null, text: "XRP bricht unter 0,78 <b>x</b>", en: "XRP breaks below 0.78" }, { id: "r2", aus: { t: 1 }, text: "alt", en: "old" }] };
  ui.watchReiter = "alarme"; zeige("watchlist"); let l = q("#chart-nur"); pruefe(l && /\(1\)/.test(l.textContent) && /XRP bricht unter 0,78 <b>x<\/b>/.test(l.textContent) && !/alt/.test(l.textContent), "Nur im Chart: " + l?.textContent);
  S.einstellungen.sprache = "en"; window.__fehlend = new Set(); zeichnen(); await warte(20); l = q("#chart-nur"); pruefe(/Only in the Chart Analyst/.test(l?.innerText || "") && /XRP breaks below/.test(l?.innerText || ""), "englisch: " + l?.innerText); zeige("alarmeinst"); await warte(20);
  for (const s of window.__fehlend) if (/[a-zäöü]{3}/i.test(s) && !/^(Euro-Wert|Bitcoin|Dogecoin|Stop|BTC-EUR|DOGE-EUR|TST\.DE)$/.test(s)) f.push("Englisch fehlt: " + s.slice(0, 80)); window.__fehlend = null; S.einstellungen.sprache = "de";
  for (const x of WAS_NEU["0.141"].concat(WAS_NEU_KURZ["0.141"], ALARM_TOENE.slice(15))) pruefe(trKern(x, "en"), "Englisch fehlt: " + x.slice(0, 40));
  ui.chartAl.nur = []; zeige("watchlist"); pruefe(!q("#chart-nur"), "leere Liste sichtbar");
  // Bilder aus dem Chart: Liste, beim Wert gleich offen, groß, in die Notizen, löschen
  const jpg = (() => { const c = document.createElement("canvas"); c.width = 320; c.height = 150; const x = c.getContext("2d"); x.fillStyle = "#123456"; x.fillRect(0, 0, 320, 150); return c.toDataURL("image/jpeg", .8).split(",")[1]; })();
  const jetzt = Date.now(), b1 = `${jetzt - 5000}-aaaaaaaa`, b2 = `${jetzt - 9e6}-bbbbbbbb`, b3 = `${jetzt - 9e7}-cccccccc`; let da = [{ id: b1, sym: "BTCUSDT", tf: "4h", text: "Zone <i>hält</i>" }, { id: b2, sym: "BTCUSDT", tf: "1h", text: "" }, { id: b3, sym: "TST.DE", tf: "1d", text: "Euro" }, { id: "../x", sym: "BTCUSDT", tf: "1h" }, { id: `${jetzt}-dddddddd`, sym: "<b>", tf: "1h" }]; const rufe = [];
  const antwort = (id, o) => setTimeout(() => window.kursAntwort(id, btoa(unescape(encodeURIComponent(JSON.stringify(o))))), 5); let aus = false;
  alt.chartBilder = APP.chartBilder; alt.tonProbe ??= null; APP.chartBilder = (d, id) => { const a = JSON.parse(d); rufe.push(a); if (aus) return antwort(id, { error: "keine Antwort" }); if (a?.weg) { da = da.filter((x) => x.id !== a.weg); return antwort(id, { ok: true }); } if (a?.id) return antwort(id, a.id === b2 ? { id: b2, b64: "PHN2Zz4=" } : { id: a.id, b64: jpg }); antwort(id, { bilder: da, platz: 40 }); };
  const text = () => document.getElementById("inhalt").innerText, melde = () => document.getElementById("meldung").textContent;
  S.depots.d1.instrumente.i7 = { name: "Bestand", ticker: "AAPL" }; Object.assign(cbStand, { liste: null, zeit: 0, neu: "", offen: "", fuer: "" }); zeige("notizen"); pruefe(!q("#chart-bilder"), "Karte ohne Liste"); await chartBildNeu(b1); await warte(60);
  pruefe(cbStand.liste?.length === 3 && q("#chart-bilder")?.querySelectorAll("[data-cb-auf]").length === 3, "Liste: " + JSON.stringify(cbStand.liste)); pruefe(/Neues Bild aus dem Chart: BTC · 4h/.test(melde()), "Meldung: " + melde()); pruefe(/Zone <i>hält<\/i>/.test(text()) && !q("#chart-bilder i"), "Text nicht maskiert");
  const n0 = rufe.length; await chartBildNeu(b1); pruefe(rufe.length === n0, "gleiches Bild nochmal geladen"); ui.watch = "w1"; ui.watchReiter = "werte"; zeige("watchlist"); ui.watch = "w1"; zeichnen(); await warte(80);
  pruefe(q("#chart-bilder")?.querySelectorAll("[data-cb-auf]").length === 2 && q(`[data-cb-gross="${b1}"]`)?.naturalWidth === 320, "beim Wert: " + (q("#chart-bilder")?.innerText || "keine Karte")); ui.watch = "w3"; zeichnen(); pruefe(!q("#chart-bilder"), "fremder Wert zeigt Bilder"); ui.watch = "w1"; zeichnen(); await warte(30);
  q(`[data-cb-gross="${b1}"]`).click(); pruefe(q("#chart-bild-gross img") && window.zurueck() === true && !q("#chart-bild-gross") && ui.watch === "w1", "groß und Zurück-Taste"); q(`[data-cb-auf="${b2}"]`).click(); await warte(60); pruefe(/ließ sich nicht laden/.test(text()), "falsche Datei wird gezeigt");
  q(`[data-cb-auf="${b1}"]`).click(); await warte(30); q(`[data-cb-notiz="${b1}"]`).click(); await warte(250); let nz = S.notizen.filter((n) => n.chartBild === b1); pruefe(nz.length === 1 && nz[0].bezug === "w:w1" && nz[0].bezugName === "Bitcoin" && /^data:image\/jpeg/.test(nz[0].bild.daten) && nz[0].text === "Zone <i>hält</i>", "Notiz: " + JSON.stringify(nz.map((n) => [n.bezug, n.bezugName, n.titel])));
  q(`[data-cb-notiz="${b1}"]`).click(); await warte(60); pruefe(S.notizen.filter((n) => n.chartBild === b1).length === 1, "doppelte Notiz"); pruefe(cbBezug("AAPL") === "i7" && cbBezug("ETHUSDT") === "", "Wert für die Notiz: " + cbBezug("AAPL"));
  const cf = window.confirm; window.confirm = () => false; q(`[data-cb-weg="${b1}"]`).click(); await warte(30); pruefe(da.length === 5, "ohne Ja gelöscht"); window.confirm = () => true; q(`[data-cb-weg="${b1}"]`).click(); await warte(60); window.confirm = cf; pruefe(!da.some((x) => x.id === b1) && q("#chart-bilder")?.querySelectorAll("[data-cb-auf]").length === 1 && S.notizen.some((n) => n.chartBild === b1), "Löschen");
  aus = true; await chartBilderLaden(true); await warte(30); pruefe(/gerade nicht erreichbar/.test(q("#chart-bilder")?.innerText || "") && cbStand.liste.length === 2, "Chart weg: Liste bleibt"); aus = false;
  S.einstellungen.sprache = "en"; window.__fehlend = new Set(); cbStand.offen = b2; ui.watch = null; zeige("notizen"); await warte(80); pruefe(/Pictures from the chart/.test(text()) && /Tap to enlarge/.test(text()), "Bilder englisch"); for (const s of window.__fehlend) if (/Bild|Chart/.test(s)) f.push("Englisch fehlt: " + s.slice(0, 80)); window.__fehlend = null; S.einstellungen.sprache = "de";
  APP.chartBilder = (d, id) => antwort(id, { error: "Gegenstelle ohne Verbindungs-API (Chart Analyst ab 0.2.54)" }); await chartBilderLaden(true); await warte(30); pruefe(cbStand.liste === null && !q("#chart-bilder"), "alter Chart: keine Karte"); Object.assign(cbStand, { liste: null, zeit: 0, fehler: "", neu: "", offen: "" }); cbStand.da.clear();
  for (const k of Object.keys(alt)) if (alt[k]) APP[k] = alt[k]; else delete APP[k]; ui.chartAl = ui.watchReiter = null; localStorage.clear();
  return f;
}
/** 0.137 (Wunsch 24.12.2026): offene Position aus dem Bild merken, Zustand offen/geschlossen, Stop oder Liquidation. Bilder 28c, 30a-d erfunden, Sollwerte Python (tests/soll in LOGBUCH). */
async function neu0137Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, nah = (a, b, e = 1e-6) => a != null && Math.abs(a - b) < e, q = (s) => document.querySelector(s);
  const bild = async (n) => new File([await (await fetch("testfaelle/" + n)).blob()], n.slice(4), { type: "image/png" }), text = () => document.getElementById("inhalt").textContent.replace(/\s+/g, " "), melde = () => document.getElementById("meldung").textContent;
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false; ui.vorschau = null; ui.importSchlange = null; zeige("daten");
  await dateienEinlesen([await bild("28c_Screenshot_20260506-150000_Bitunix.png")]); let v = ui.vorschau, p = v?.offene?.[0];
  pruefe(p && p.symbol === "XRPUSDT" && !p.short && p.hebel === 20 && nah(p.stueck, 100) && nah(p.einstieg, 0.5) && nah(p.liq, 0.41) && nah(p.offen, 1) && !v.buchungen.length, "28c: " + JSON.stringify(v?.offene) + melde()); if (!p) return f;
  pruefe(/Offene Position merken/.test(text()) && /Offene Positionen im Bild 1/.test(text()) && !/nichts Neues/.test(text()), "Vorschau: " + text());
  q('[data-los="vorschau-ok"]').click(); pruefe(D.offenBild?.length === 1 && !D.buchungen.length && !(D.importe || []).length && /Alle Dateien übernommen/.test(melde()), "gemerkt: " + JSON.stringify(D.offenBild) + melde());
  zeige("uebersicht"); pruefe(/Offene Positionen aus Bildern 1/.test(text()) && /XRPUSDT Long 20× offen/.test(text()) && /Einstieg 0,5/.test(text()) && /Liquidation 0,41/.test(text()) && !/Noch leer/.test(text()), "Übersicht: " + text());
  // neueres Bild ersetzt, älteres nicht
  const lies = async (n) => { zeige("daten"); await dateienEinlesen([await bild(n)]); const w = ui.vorschau; if (!w) { f.push(n + ": " + melde()); return; } pruefe(w.ziel === "d1", n + " Ziel " + w.ziel); q('[data-los="vorschau-ok"]').click(); };
  await lies("30a_Screenshot_20260506-170000_Bitunix.png"); pruefe(D.offenBild.length === 1 && nah(D.offenBild[0].stueck, 150) && nah(D.offenBild[0].offen, -1.5), "Nachkauf: " + JSON.stringify(D.offenBild));
  await lies("28c_Screenshot_20260506-150000_Bitunix.png"); pruefe(D.offenBild.length === 1 && nah(D.offenBild[0].stueck, 150) && /neueres Bild/.test(melde()), "älteres Bild: " + JSON.stringify(D.offenBild) + melde());
  await lies("30b_Screenshot_20260506-150000_Bitunix.png"); p = D.offenBild.find((x) => x.symbol === "SOLUSDT"); pruefe(p && p.short && p.hebel === 50 && nah(p.stueck, 2) && nah(p.offen, 2), "Größe in USDT: " + JSON.stringify(p));
  // Spalten wie am Handy: Größe, Marge und Quote nebeneinander, Liquidation leer
  const spalten = (liq) => futuresBild(`Positions\nXRPUSDT Perp Long Cross 20X\nUnrealized PnL (USDT) ROI\n+1.0000 +40.00%\nSize (XRP) Margin (USDT) Margin Ratio\n100 2.5000 3.20%\nEntry Price (USDT) Mark Price (USDT) Liq. Price (USDT)\n0.5000 0.5100 ${liq}`, { name: "Screenshot_20260506-150000_Bitunix.png" })?.offene?.[0];
  p = spalten("0.4100"); pruefe(p && nah(p.stueck, 100) && nah(p.offen, 1) && nah(p.liq, 0.41) && p.hebel === 20, "Spalten: " + JSON.stringify(p)); p = spalten("--"); pruefe(p && nah(p.einstieg, 0.5) && p.liq === null, "Spalten ohne Liquidation: " + JSON.stringify(p));
  p = futuresBild("Positionen\nXRPUSDT Short 20X\nNicht realisierter G&V (USDT) ROI\n+1.0000 40.00%\nGröße (XRP) Margin (USDT) Margin-Rate\n100 2.5000 3.20%\nEinstiegspreis Markpreis Liq.-Preis\n0.5000 0.4900 0.5900", { name: "x.png", zeit: Date.now() })?.offene?.[0]; pruefe(p && p.short && nah(p.stueck, 100) && nah(p.liq, 0.59), "Spalten deutsch: " + JSON.stringify(p));
  // Schließen: erst ein Teil, dann alles. Ein Trade von vorher und die andere Richtung zählen nicht.
  const trade = (art, auf, zu, menge) => { const B = []; bitunixPositionen([{ futures: "XRPUSDT " + art, "opening time": new Date(auf).toISOString(), "closed time": new Date(zu).toISOString(), "closed amount": String(menge), "average entry price": "0.49", "average closing price": "0.5", "position pnl": String(menge * 0.01), "realized pnl": String(menge * 0.009) }], B);
    const w = { format: "Bitunix – Futures-Positionen", konto: "Bitunix", buchungen: B, ziel: "d1", zielGewaehlt: true }; binanceFxAnwenden(w, { USDT: { "2026-05-06": 0.92, "2026-05-07": 0.92 } }); vorschauPruefen(w); ui.vorschau = w; ui.seite = "daten"; zeichnen(); vorschauUebernehmen(); };
  const xrp = () => bildPositionen().find((x) => x.symbol === "XRPUSDT")?.rest;
  trade("Long", "2026-05-06T10:00", "2026-05-06T12:00", 150); pruefe(xrp() === 150, "Trade vor dem Bild: " + xrp());
  trade("Long", "2026-05-07T10:00", "2026-05-07T12:00", 150); pruefe(xrp() === 150, "neuer Trade nach dem Bild: " + xrp());
  trade("Short", "2026-05-06T14:00", "2026-05-07T13:00", 150); pruefe(xrp() === 150, "andere Richtung: " + xrp());
  trade("Long", "2026-05-06T14:00", "2026-05-07T09:00", 50); pruefe(xrp() === 100, "Teil geschlossen: " + xrp()); zeige("uebersicht"); pruefe(/Schon geschlossen: ?50/.test(text()) && /Aus Bildern 2|Offene Positionen aus Bildern 2/.test(text()), "Anzeige Teil: " + text().slice(0, 1500));
  trade("Long", "2026-05-06T14:00", "2026-05-07T09:30", 100); pruefe(xrp() === 0, "ganz geschlossen: " + xrp()); zeige("uebersicht"); pruefe(!/XRPUSDT Long 20× offen/.test(text()) && /SOLUSDT Short 50× offen/.test(text()), "Zeile bleibt: " + text().slice(0, 1200));
  zeige("positionen"); pruefe(/XRP Long · Bitunix Perp geschlossen/.test(text()) && /0,49 USDT → 0,5 USDT/.test(text()), "Trade-Liste: " + text().slice(0, 900));
  // Direktabruf ist neuer: Bild zählt nicht mehr
  D.perp = { zeit: "2026-05-08T10:00:00Z", cash: [], perps: [] }; pruefe(bildPositionen().every((x) => !x.rest && x.abruf), "Abruf geht vor"); D.perp.zeit = "2026-05-01T10:00:00Z"; pruefe(bildPositionen().some((x) => x.rest), "alter Abruf darf nicht schließen"); delete D.perp;
  pruefe(abglMischen(S, S).depots.d1.offenBild.length === D.offenBild.length, "Abgleich verliert Positionen");
  zeige("uebersicht"); const cf = window.confirm; window.confirm = () => true; q("[data-bild-pos]").click(); window.confirm = cf; pruefe(!q("[data-bild-pos]"), "Entfernen");
  // Stop oder Liquidation: BTC 50.000, Hebel 20, Bitunix (Wartung/Gebühr aus dem Rechner), Stop 49.000, Einsatz 40
  const R = { broker: "eigen", richtung: "long", einstieg: "50000", hebel: "20", stop: "49000", einsatz: "40", wartung: "0,5", gebuehr: "0,06" };
  let x = hebelRechnen(R), s = x && stopOderLiq(x);
  pruefe(s && s.zuerst === "stop" && nah(s.proz, -42.376) && s.zeilen.length === 7 && s.zeilen.find((z) => z.eigen).e === 40 && nah(s.zeilen.find((z) => z.eigen).stop, -16.9504) && nah(s.zeilen.find((z) => z.e === 100).rest, 57.624) && nah(s.grenze, 38.3318, 1e-4), "Stop-Tabelle: " + JSON.stringify(s) + x?.broker);
  for (const h of [38, 39]) { const y = stopOderLiq(hebelRechnen({ ...R, hebel: String(h) })); pruefe(y.zuerst === (h === 38 ? "stop" : "liq"), "Grenze bei " + h + ": " + y.zuerst); }
  const k = stopOderLiq(hebelRechnen({ ...R, richtung: "short", stop: "51000" })); pruefe(nah(k.proz, -42.424) && k.zuerst === "stop", "Short: " + JSON.stringify(k));
  pruefe(stopOderLiq(hebelRechnen({ ...R, stop: "" })) === null && stopOderLiq(hebelRechnen({ ...R, broker: "zertifikat" })) === null, "ohne Stop oder beim Zertifikat keine Tabelle");
  // Index in Punkten, Alarm in Dollar = Punkte, alter Euro-Alarm unverändert. 21.500 Punkte bei 1 € = 1,25 $ -> 17.200 €
  S.einstellungen.eurUsd = { kurs: 1.25, datum: "2026-05-06" };
  S.watchlist = [{ id: "w1", name: "Nasdaq 100", ticker: "^NDX", kennung: "^NDX", art: "Index", kurs: 17200, kursStart: 17000, faktorEUR: 0.8, waehrung: "USD" }, { id: "w2", name: "Test AG", ticker: "TST", art: "Aktie", kurs: 80, faktorEUR: 0.8, waehrung: "USD" }];
  S.alarme = [{ id: "a1", name: "alt", bezug: "w:w1", art: "unter", wert: 16000, an: true }];
  const norm = (s) => s.replace(/\u00a0/g, " "); pruefe(norm(kursPunkte(S.watchlist[0])) === "21.500,00 Pkt." && /80,00 €/.test(norm(kursPunkte(S.watchlist[1]))), "Index: " + kursPunkte(S.watchlist[0]) + kursPunkte(S.watchlist[1]));
  zeige("watchlist"); pruefe(/21\.500,00 Pkt\./.test(norm(text())) && !/17\.200/.test(text()), "Watchlist: " + text().slice(0, 700));
  pruefe(alarmKurs(alarme()[0], alarmWert("w:w1").kurs) === 17200 && !alarmUsd(alarme()[0]) && nah(alarmKurs({ art: "unter", waehrung: "USD" }, 17200), 21500), "Alarm");
  ui.alarm = "neu"; ui.alarmBezug = "w:w1"; ui.alarmEntwurf = null; const af = document.createElement("div"); af.innerHTML = alarmFormular(); pruefe(ui.alarmEntwurf.waehrung === "USD" && /1 \$ = 1 Punkt/.test(af.textContent), "Alarmformular: " + af.textContent.slice(0, 400));
  ui.alarmEntwurf = null; ui.alarmBezug = "w:w2"; af.innerHTML = alarmFormular(); pruefe(ui.alarmEntwurf.waehrung == null, "Aktie bleibt Euro"); ui.alarm = null; ui.alarmEntwurf = null;
  for (const s of ["Bei diesem Index gilt: 1 $ = 1 Punkt.", "Bei diesem Index gilt: 1 € = 1 Punkt.", "Für Alarme rechnet die App den Index in Euro um:", "Unterwegs klappt es mit einem eigenen VPN ins Heimnetz. Die Adresse bleibt dann dieselbe."]) pruefe(trKern(s, "en"), "Englisch fehlt: " + s);
  const h = document.createElement("div"); h.innerHTML = stopLiqKarte(x) + bildPosZeile({ symbol: "XRPUSDT", short: false, stueck: 2, rest: 1, einstieg: 1, liq: 0.5, offen: 1, w: "USDT" });
  for (const e of h.querySelectorAll("span,p,th,summary")) { if (e.closest("[data-kein-tr]") || e.children.length || !/[a-zäöü]{3}/i.test(e.textContent)) continue; pruefe(trKern(e.textContent.trim(), "en"), "Englisch fehlt: " + e.textContent.trim()); }
  return f;
}
async function neu0136Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, nah = (a, b, e = 1e-6) => a != null && Math.abs(a - b) < e, q = (s) => document.querySelector(s), warte = (ms) => new Promise((r) => setTimeout(r, ms));
  const bis = async (g) => { for (let i = 0; i < 60; i++) { if (g()) return true; await warte(50); } return false; }, text = () => document.getElementById("inhalt").textContent.replace(/\s+/g, " ");
  const melde = () => document.getElementById("meldung").textContent, hol = async () => new File([await (await fetch("testfaelle/27a_bitunix_positionen.csv")).arrayBuffer()], "27a.csv");
  const tag = (d) => Date.parse(d + "T00:00:00Z") / 1000, kurse = { "USDT-EUR": { chart: { result: [{ timestamp: ["2026-05-04", "2026-05-05", "2026-05-06"].map(tag), indicators: { quote: [{ close: [0.91, 0.9, 0.92] }] } }] } } };
  const neu = () => { localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false; ui.brokerErgebnis = {}; ui.brokerDepot = {}; ui.vorschau = null; ui.importSchlange = null; };
  // 1) Import: ein Knopf, nichts durchgestrichen
  neu(); window.__tageskurse = null; zeige("daten"); await dateienEinlesen([await hol()]);
  pruefe(/8 umrechnen und übernehmen/.test(text()) && /10 × 78 USDT/.test(text()) && !/× 82 USDT/.test(text()) && /0,0000071 USDT/.test(text()) && !/0 übernehmen|0 von 8/.test(text()) && !q("tr.ueberspringen") && !q('[data-los="vorschau-ok"]'), "Vorschau: " + text());
  q('[data-los="binance-fx-ok"]').click(); await warte(400);
  pruefe(ui.vorschau && !D.buchungen.length, "ohne Tageskurs darf nichts halb gebucht werden");
  window.__tageskurse = kurse; q('[data-los="binance-fx-ok"]').click();
  pruefe(await bis(() => !ui.vorschau) && D.buchungen.length === 8, "ein Schritt: " + D.buchungen.length + " " + melde());
  let l = hebelTrades(); pruefe(l.length === 4 && nah(l.reduce((a, x) => a + x.netto, 0), 10.3061464), "Ergebnis " + JSON.stringify(l));
  // 2) Uebersicht ohne Einzahlung: Verlauf und Kennzahlen da, kein erfundener Prozentwert
  zeige("uebersicht"); let v = hebelVerlauf(D);
  pruefe(q("#hebel-verlauf svg") && nah(v.netto, 10.3061464) && nah(v.ddE, 24.1178) && v.ddP === null && v.serie === 1 && nah(v.faktor, 34.4239464 / 24.1178) && nah(v.schnittPlus, 11.4746488) && nah(v.schnittMinus, -24.1178), "Verlauf ohne Einzahlung " + JSON.stringify({ ...v, p: v.p.length }));
  pruefe(q("#hebel-einzahlung") && q("[data-bx-holen]") && !/Noch leer/.test(text()), "Einzahlung + Abruf fehlen: " + text());
  // 3) Einzahlung in USDT und in Euro
  const form = (b, w, d) => { const e = q("#hebel-einzahlung").elements; e.betrag.value = b; e.w.value = w; e.datum.value = d; q("#hebel-einzahlung").requestSubmit(); };
  form("0", "EUR", "2026-05-04"); await warte(80); pruefe(!D.buchungen.some((b) => b.typ === "einzahlung"), "0 darf nicht buchen");
  form("100", "USDT", "2026-05-04"); await bis(() => D.buchungen.some((b) => b.typ === "einzahlung"));
  let e = D.buchungen.find((b) => b.typ === "einzahlung"); pruefe(e && nah(e.betrag, 91) && e.konto === "Bitunix" && /100 USDT/.test(e.notiz), "USDT: " + JSON.stringify(e));
  D.buchungen = D.buchungen.filter((b) => b.typ !== "einzahlung"); sichernAlle(); zeige("uebersicht"); form("100", "EUR", "2026-05-04"); await bis(() => D.buchungen.some((b) => b.typ === "einzahlung")); zeige("uebersicht");
  v = hebelVerlauf(D); pruefe(nah(v.wert, 110.3061464) && nah(v.netto, 10.3061464) && nah(v.ddE, 24.1178) && nah(v.ddP, 17.95283008, 1e-5) && v.p.length === 5, "mit Einzahlung " + JSON.stringify(v));
  pruefe(/Kontostand Hebel-Konto ?110,31/.test(text()) && /Eingezahlt ?100/.test(text()) && /Max\. Drawdown ?24,12 € ?17,95/.test(text()) && /Trefferquote ?75,00/.test(text()) && /Gebühren \+ Funding ?3,19/.test(text()) && !q("#hebel-einzahlung"), "Übersicht: " + text());
  // 4) Kalender: Tageswerte
  const g = gvJeTag(["d1"]), gt = (d) => { const x = g instanceof Map ? g.get(d) : (g.tage || g)[d]; return typeof x === "number" ? x : x?.summe ?? x?.gv ?? x?.wert ?? x?.netto; };
  pruefe(nah(gt("2026-05-05"), 16.812, 0.01) && nah(gt("2026-05-06"), -6.5058536, 0.01), "Kalender: " + JSON.stringify(g instanceof Map ? [...g] : g).slice(0, 600));
  ui.kalArt = undefined; zeige("kalender"); pruefe(/BTC|16,81/.test(text()) && q('[data-kalart="gv"]').classList.contains("aktiv"), "Futures-Depot öffnet nicht mit Tageswerten"); ui.kalArt = "termine"; zeige("uebersicht"); q("[data-bx-tage]").click(); pruefe(/16,81|\+17/.test(text()), "Kalenderseite: " + text().slice(0, 700));
  // 5) Direktabruf: dieselben 4 Positionen (Zeiten 1 s daneben) nicht doppelt, eine neue dazu, offene XRP sichtbar
  const p = (id, symbol, side, qn, a, z, fee, fund, auf, zu, real) => ({ positionId: id, symbol, side, maxQty: qn, entryPrice: a, closePrice: z, marginMode: "ISOLATION", leverage: 10, fee, funding: fund, realizedPNL: real, ctime: Date.parse(auf) + 1000, mtime: Date.parse(zu) + 1000 });
  const liste = (netto) => [p("1", "BTCUSDT", "LONG", "0.02", "50000", "51000", "1.212", "-0.108", "2026-05-04T09:00:00Z", "2026-05-05T11:30:00Z", netto ? "18.68" : "20"), p("2", "SOLUSDT", "SHORT", "10", "80", "78", "0.948", "0", "2026-05-06T10:00:00Z", "2026-05-06T12:00:00Z", netto ? "19.052" : "20"),
    p("3", "ETHUSDT", "SHORT", "0.5", "2000", "2050", "1.215", "0", "2026-05-06T10:15:00Z", "2026-05-06T12:10:00Z", netto ? "-26.215" : "-25"), p("4", "PEPEUSDT", "LONG", "1000000", "0.0000071", "0.0000072", "0.00858", "0", "2026-05-06T13:00:00Z", "2026-05-06T13:30:00Z", netto ? "0.09142" : "0.1"),
    p("5", "XRPUSDT", "LONG", "100", "1.5", "1.6", "0.2", "0.05", "2026-05-06T14:00:00Z", "2026-05-06T15:00:00Z", netto ? "9.85" : "10"), p("6", "XRPUSDT", "SHORT", "50", "1.5", "1.4", "0.1", "0", "2026-05-06T16:00:00Z", "2026-05-06T17:00:00Z", netto ? "4.9" : "5")];
  const teil = (x) => ({ status: 200, roh: JSON.stringify(x) }), offen = { code: 0, data: [{ positionId: "6", symbol: "XRPUSDT", qty: "50", side: "SHORT", leverage: 20, avgOpenPrice: "1.5", liqPrice: "1.58", unrealizedPNL: "-1.25" }], msg: "Success" };
  const antwort = (h) => ({ broker: "bitunix", teile: { konto: teil({ code: 0, data: { marginCoin: "USDT", available: "80", frozen: "0", margin: "5", crossUnrealizedPNL: "0", isolationUnrealizedPNL: "-1.25" }, msg: "Success" }), positionen: teil(offen), ...h } });
  for (const netto of [true, false]) { const h = bitunixHistorie(liste(netto)); pruefe(nah(+h[0]["realized pnl"], 18.68) && nah(+h[2]["realized pnl"], -26.215) && nah(+h[4]["realized pnl"], 9.85) && nah(+h[4]["position pnl"], 10), "netto=" + netto + ": " + JSON.stringify(h)); }
  brokerSpeichern("bitunix", "a1".repeat(16), "b2".repeat(16)); window.__broker = { ...(window.__broker || {}), bitunix: antwort({ historie0: teil({ code: 0, data: { positionList: liste(true), total: "6" }, msg: "Success" }) }) };
  zeige("uebersicht"); q("[data-bx-holen]").click(); pruefe(await bis(() => ui.vorschau), "keine Vorschau nach Abruf: " + melde());
  if (!ui.vorschau) return f;
  pruefe(ui.vorschau.neu === 1 && /2 umrechnen und übernehmen/.test(text()) && document.querySelectorAll("tr.ueberspringen").length === 8, "nur XRP Long neu: " + text().slice(0, 900));
  q('[data-los="binance-fx-ok"]').click(); await bis(() => !ui.vorschau); zeige("uebersicht"); l = hebelTrades();
  pruefe(l.length === 5 && nah(l.reduce((a, x) => a + x.netto, 0), 10.3061464 + 9.85 * 0.92) && Object.keys(S.depots).length === 1, "nach Abruf " + JSON.stringify(l.map((x) => [x.name, x.netto])));
  pruefe(/Offene Positionen 1/.test(text()) && /XRPUSDT Short 20×/.test(text()) && /-1,25 USDT|−1,25 USDT/.test(text()) && /Liquidation 1,58/.test(text()), "offene Position: " + text());
  q("[data-bx-holen]").click(); await bis(() => /keine neuen/.test(melde())); pruefe(!ui.vorschau && /keine neuen/.test(melde()), "zweiter Abruf: " + melde());
  // danach dieselbe Datei: auch nichts doppelt
  zeige("daten"); await dateienEinlesen([await hol()]); pruefe(ui.vorschau.buchungen.every((b) => b.ueberspringen && b.grund === "schon importiert") && /nichts Neues/.test(text()) && !q('[data-los^="binance-fx"]'), "Datei nach Abruf: " + text().slice(0, 500)); ui.vorschau = null; ui.importSchlange = null;
  // 6) fehlendes Recht fuer die Historie: offene Positionen trotzdem da
  window.__broker.bitunix = antwort({ historie0: teil({ code: 10005, data: null, msg: "x" }) }); zeige("uebersicht"); q("[data-bx-holen]").click(); await bis(() => /geschlossene konnte/.test(melde())); pruefe(/geschlossene konnte/.test(melde()) && D.perp.perps.length === 1, "Historie ohne Recht: " + melde());
  // 7) leeres Bitunix-Depot: nie nur "Noch leer"
  neu(); D.name = "Bitunix futures"; zeige("uebersicht"); pruefe(q("[data-bx-holen]"), "leeres Depot ohne Weg zu Bitunix: " + text());
  D.perp = { zeit: "2026-05-06T18:00:00Z", cash: [{ waehrung: "USDT", betrag: 80, name: "Verfügbar" }], perps: [] }; zeige("uebersicht"); pruefe(!/Noch leer/.test(text()) && /Verfügbar ?80/.test(text()), "nur Abruf: " + text());
  // 9) Dokumente: aufnehmen, ordnen, Papierkorb, Abgleich in beide Richtungen
  const dat = (n, x = "abc", typ = "") => new File([x], n, { type: typ });
  zeige("mehr"); pruefe(q('[data-ziel="dokumente"]'), "Mehr ohne Dokumente"); q('[data-ziel="dokumente"]').click();
  await dokumenteAufnehmen([dat("Steuerbescheinigung_2025.pdf"), dat("Kontoauszug 20241105.pdf", "defg"), dat("x.html", "<b>1</b>"), dat("leer.pdf", ""), { name: "riesig.pdf", size: 16e6 }]);
  const L = () => S.dokumente, dk = (n) => L().find((x) => x.name === n);
  pruefe(L().length === 3 && dk("Steuerbescheinigung_2025.pdf").art === "Steuer" && dk("Steuerbescheinigung_2025.pdf").jahr === 2025 && dk("Kontoauszug 20241105.pdf").jahr === 2024 && dk("Kontoauszug 20241105.pdf").art === "Kontoauszug" && /leer\.pdf: leer · riesig\.pdf: größer/.test(melde()), "Aufnehmen: " + JSON.stringify(L()) + melde());
  pruefe(/2025 1.*2024 1/.test(text()), "Jahre: " + text()); pruefe(!/noch auf dem anderen Gerät/.test(text()), "vorhandene Datei gilt als fehlend"); { const s = q('[data-dok-filter="jahr"]'); s.value = "2024"; s.dispatchEvent(new Event("change", { bubbles: true })); pruefe(!/Steuerbescheinigung_/.test(text()) && /Kontoauszug 2024/.test(text()), "Filter Jahr"); ui.dokJahr = null; zeichnen(); }
  const st = dk("Steuerbescheinigung_2025.pdf"); q(`[data-dok="${st.id}"]`).click(); q("#dok-form").elements.notiz.value = "Bank <i>A</i>"; q("#dok-form").elements.jahr.value = "2023"; q("#dok-form").requestSubmit(); pruefe(st.notiz === "Bank <i>A</i>" && st.jahr === 2023 && !q("#inhalt i"), "Bearbeiten/Schutz vor HTML");
  { const geteilt = [], alt = APP.teilen; APP.teilen = (n, m, b) => { geteilt.push([n, m, atob(b)]); return true; }; dokOeffnen(dk("x.html")); dokOeffnen({ ...st, name: "Bögen/../ä.pdf" }); APP.teilen = alt; pruefe(geteilt[0][1] === "application/octet-stream" && geteilt[0][2] === "<b>1</b>" && geteilt[1][0] === "Boegen_._ae.pdf", "Öffnen: " + JSON.stringify(geteilt)); }
  q(`[data-dok="${st.id}"]`).click(); q('[data-dok-los="weg"]').click(); pruefe(st.weg && !/Steuerbescheinigung_/.test(text()) && /Papierkorb \(1\)/.test(text()) && APP.originalLesen(st.id), "Papierkorb"); q("[data-dok-korb]").click(); q(`[data-dok="${st.id}"]`).click(); q('[data-dok-los="zurueck"]').click(); pruefe(!st.weg, "Wiederherstellen"); ui.dokKorb = false;
  pruefe(zipIndex().some((x) => x.pfad === "originale/Dokumente/2023/Steuerbescheinigung_2025.pdf"), "ZIP: " + JSON.stringify(zipIndex().map((x) => x.pfad)));
  st.weg = new Date(Date.now() - 31 * 864e5).toISOString(); zeige("dokumente"); pruefe(L().find((x) => x.id === st.id).tot && !APP.originalLesen(st.id), "nach 30 Tagen"); 
  const kz = dk("Kontoauszug 20241105.pdf"), d1 = { id: "dort1234", name: "Vertrag.pdf", art: "Vertrag", jahr: 2022, groesse: 3, zeit: "2026-01-01T00:00:00Z", stand: "2026-01-01T00:00:00Z" };
  let gegen = { ...leererGesamtstand(), dokumente: [d1, { ...st, weg: undefined, tot: undefined }, { ...kz, name: "alt.pdf", stand: "2020-01-01" }] }, rev = 7; const ablage = { dort1234: btoa("xyz"), [st.id]: btoa("abc") }, vorher = APP.handyAbruf, wege = [];
  APP.handyAbruf = (roh, id) => { const x = JSON.parse(roh); wege.push(x.was); let r = { error: "?" };
    if (x.was === "geben") { if (x.rev !== rev) r = { veraltet: true }; else { gegen = JSON.parse(x.stand); r = { rev: ++rev }; } } else if (x.was === "dokListe") { for (const y of gegen.dokumente) if (y.tot) delete ablage[y.id]; r = { da: x.ids.filter((i) => ablage[i]) }; } else if (x.was === "dokHolen") r = { b64: ablage[x.id] }; else if (x.was === "dokGeben") { ablage[x.id] = x.b64; r = { ok: true }; }
    setTimeout(() => window.kursAntwort(id, btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(r))))), 2); };
  const fehlt = await dokAbgleich(gegen, 7); pruefe(!fehlt && rev === 8 && L().length === 4 && gegen.dokumente.length === 4 && dk("Vertrag.pdf") && atob(APP.originalLesen("dort1234")) === "xyz" && atob(ablage[kz.id]) === "defg" && gegen.dokumente.find((x) => x.id === kz.id).name === kz.name && gegen.dokumente.find((x) => x.id === st.id).tot && !ablage[st.id], "Abgleich: " + fehlt + JSON.stringify([L(), gegen.dokumente, wege]));
  wege.length = 0; await dokAbgleich(gegen, 8); pruefe(wege.join() === "dokListe", "zweiter Abgleich ohne Arbeit: " + wege); if (vorher) APP.handyAbruf = vorher; else delete APP.handyAbruf;
  { const a = { ...leererGesamtstand(), dokumente: [d1] }, b = leererGesamtstand(); pruefe(abglKern(a) === abglKern(b) && !abglMischen(a, b).dokumente && abglMischen(b, a).dokumente.length === 1, "Dokumente gehören nicht in den großen Vergleich"); }
  { const a = leererGesamtstand(), i = a.aktiv || Object.keys(a.depots)[0]; a.depots[i] = a.depots[i] || {}; const b = JSON.parse(JSON.stringify(a)); a.depots[i].perp = { zeit: "2026-05-06T18:00:00Z", perps: [] };
    pruefe(abglKern(a) === abglKern(b), "Abruf der Positionen löst Rückfrage aus"); pruefe(abglMischen(b, a).depots[i].perp?.zeit === "2026-05-06T18:00:00Z", "eigener Abruf geht beim Holen verloren"); b.depots[i].perp = { zeit: "2026-05-07T18:00:00Z", perps: [] }; pruefe(abglMischen(b, a).depots[i].perp.zeit === "2026-05-07T18:00:00Z" && abglMischen(a, b).depots[i].perp.zeit === "2026-05-07T18:00:00Z", "neuerer Abruf zählt nicht"); }
  // 10) Bild in die Notizen: Knopf nach dem Erstellen und Strg+V
  const cv = document.createElement("canvas"); cv.width = cv.height = 8; const png = cv.toDataURL("image/png").split(",")[1], nn = (S.notizen || []).length;
  bildNotizAnbieten("depot-kompass-test-2026-12-24.png", png, "BTC Long"); q("#bild-notiz button").click(); await bis(() => (S.notizen || []).length === nn + 1); { const n = S.notizen.at(-1); pruefe(n.titel === "BTC Long" && /^data:image\/jpeg/.test(n.bild?.daten) && !q("#bild-notiz"), "Bild in Notizen: " + JSON.stringify(n).slice(0, 200)); }
  { const z = new DataTransfer(); z.items.add(new File([b64ZuBytes(png)], "image.png", { type: "image/png" })); zeige("uebersicht"); document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: z, bubbles: true })); pruefe(ui.seite === "notizen" && ui.bildImport?.length === 1 && /^Bild \d\d\.\d\d\.\d{4}/.test(ui.bildImport[0].name), "Einfügen: " + ui.bildImport?.[0]?.name); q('[data-bild-import="notiz"]').click(); await bis(() => S.notizen.length === nn + 2); pruefe(S.notizen.length === nn + 2, "eingefügtes Bild fehlt"); }
  for (const x of WAS_NEU["0.136"].concat(WAS_NEU_KURZ["0.136"])) pruefe(trKern(x, "en"), "Englisch Was-ist-neu: " + x.slice(0, 40));
  // 12) Tagebuch: Trefferquote zaehlt Trades, Ein- und Ausstieg wie beim Broker (27a, erfunden)
  { S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.kalArt = ui.gvTag = ui.gvMonat = ui.tagebuchAuf = null; D.name = "Bitunix"; zeige("daten"); await dateienEinlesen([await hol()]); q('[data-los="binance-fx-ok"]').click(); await bis(() => !ui.vorschau); zeige("uebersicht");
    const tt = tagebuchTage(), tx = () => q("#tagebuch").textContent.replace(/\s+/g, " "), n = Object.values(tt).flat();
    pruefe(n.length === 4 && treffer(n) === 3 && tt["2026-05-05"].length === 1 && tt["2026-05-06"].length === 3 && Math.abs(n.reduce((a, x) => a + x.netto, 0) - 10.3061464) < 1e-6, "Tagebuch: " + JSON.stringify(tt));
    pruefe(/Treffer gesamt ?75,00 % ?3 von 4/.test(tx()) && /Treffer heute ?– ?kein Trade/.test(tx()) && /Ø Trades je Handelstag ?2 /.test(tx()), "Tagebuch-Kopf: " + tx());
    const sol = tt["2026-05-06"].find((x) => /SOL/.test(x.name)), btc = tt["2026-05-05"][0]; pruefe(sol.ein === "80 USDT" && sol.aus === "78 USDT" && btc.ein === "50.000 USDT" && btc.aus === "51.000 USDT" && btc.aufTag === "2026-05-04" && /^\d\d:\d\d$/.test(btc.aufUhr + "") && /^\d\d:\d\d$/.test(btc.zuUhr), "Ein-/Ausstieg: " + JSON.stringify([sol, btc]));
    pruefe(/Einstieg 80 USDT → Ausstieg 78 USDT/.test(tx()), "Zeile: " + tx()); q('details[data-tbtag="2026-05-06"] summary').click(); await warte(60); zeichnen(); pruefe(q('details[data-tbtag="2026-05-06"]').open && !q('details[data-tbtag="2026-05-05"]').open, "Tag bleibt nicht offen");
    q("#tagebuch [data-bx-tage]").click(); q('[data-gvtag="2026-05-06"]').click(); const kt = text(); pruefe(/Trades an diesem Tag: 3 · 2 von 3 Treffer/.test(kt) && /Einstieg 80 USDT → Ausstieg 78 USDT/.test(kt) && !/Einstand/.test(kt) && /Trefferquote Trades ?75,00 % ?3 von 4/.test(kt) && /Trefferquote ges\. ?75,00/.test(kt), "Kalendertag: " + kt);
    // Aktien: nur mit verbundenem Broker von selbst; Kauf 10 × 9 + 1 Gebuehr, Verkauf 10 × 12 - 1 => +28, Einstieg 9,1
    S.depots.d2 = neuesDepot("Kraken", "eigen"); oeffnen("d2"); D.instrumente.i1 = { name: "Testwert", ticker: "TST.DE", art: "Aktie" }; D.buchungen.push({ nr: 1, typ: "kauf", instrument: "i1", datum: "2026-05-01", stueck: 10, kurs: 9, gebuehr: 1 }, { nr: 2, typ: "verkauf", instrument: "i1", datum: "2026-05-04", stueck: 10, kurs: 12, gebuehr: 1 });
    const alt = APP.schluesselEnde; APP.schluesselEnde = () => ""; ui.alle = false; zeige("uebersicht"); pruefe(!q("#tagebuch"), "Tagebuch ohne Broker-Verbindung"); APP.schluesselEnde = (d) => (d === "brokerkraken" ? "ab12" : ""); zeichnen(); const a = tagebuchTage()["2026-05-04"][0]; pruefe(q("#tagebuch") && Math.abs(a.netto - 28) < 1e-9 && a.ein === "9,1 €" && a.aus === "12 €" && a.aufTag === "2026-05-01", "Aktien-Tagebuch: " + JSON.stringify(a)); APP.schluesselEnde = alt; oeffnen("d1"); delete S.depots.d2; }
  // 13) Knock-out aus dem Namen; Sollwerte Python: Hebel 27523,5/(27523,5-24047,7378)=7,92, 28126/(28126-24047,7378)=6,90
  { const b = (n) => derivatAusName(n).basispreis; pruefe(b("Nasdaq-100 Index® Long 24.047,7378 Pt.") === 24047.7378 && b("DAX Short 24.500 Pt.") === 24500 && b("OPEN END TURBO LONG AUF NASDAQ 100") === null && b("TURBO AUF S&P 500") === null && b("Long 105,5 $") === 105.5 && b("VONTOBEL TURBOP O.END NVIDIA 224,76") === 224.76 && b("TURBO LONG AUF NASDAQ 100 24047.7378") === 24047.7378 && b("Long 100 $") === 100, "Basispreis: " + ["Nasdaq-100 Index® Long 24.047,7378 Pt.", "DAX Short 24.500 Pt.", "OPEN END TURBO LONG AUF NASDAQ 100"].map(b));
    const i = { name: "Nasdaq-100 Index® Long 24.047,7378 Pt.", onvistaName: "OPEN END TURBO LONG AUF NASDAQ 100", art: "Knock-out", kurs: 35.38, derivat: { quelle: "name", basispreis: 100, basisTicker: "NQ=F", basisWaehrung: "USD" } }; const alt = window.Android.chartZeitraum, eA = EIN().eurUsd; EIN().eurUsd = { kurs: 1.153 };
    window.Android.chartZeitraum = (t, z, id) => setTimeout(() => window.kursAntwort(id, btoa(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: 28126, currency: "USD", regularMarketTime: 1 } }] } }))), 2); await derivatAktualisieren(i); window.Android.chartZeitraum = alt;
    const r = derivatRechnung(i, null); pruefe(i.derivat.basispreis === 24047.7378 && r.KO === 24047.7378 && Math.abs(r.hebel - 6.9) < 0.05 && r.bv === 0.01, "alter Stand mit 100: " + JSON.stringify([i.derivat, r])); EIN().eurUsd = eA; }
  // 14) Uebungs-Trades aus dem Chart Analyst (erfunden): eigenes Depot, zaehlt nicht zum Vermoegen
  { const csv = "\ufeffStrategie;Broker;Stufe;Maker %;Taker %;Angelegt;Gefüllt;Geschlossen;Symbol;Seite;Art;Hebel;Einsatz USDT;Menge;Einstieg;Ausstieg;Grund;Stop;Ziel;Vor Gebühren;Gebühren;Funding;Nach Gebühren;Kontostand danach;Kurs im Chart;Kurs bei Bitunix;Abweichung %;Quelle\r\nA;Bitunix;;0,02;0,06;05.05.2026 09:00:00;05.05.2026 09:01:00;05.05.2026 10:30:00;BTC;Long;Markt;50;20;0,02;50000;51000;Ziel;;;20;1,212;0;18,788;1018,788;;;;x\r\nA;Bitunix;;0,02;0,06;06.05.2026 09:00:00;06.05.2026 09:01:00;06.05.2026 10:30:00;PEPE;Short;Markt;50;20;1000000;0,00000712;0,00000734;Stop;;;-0,22;0,01;0;-0,23;1018,558;;;;x\r\n";
    const vorher = Object.keys(S.depots).length, vermoegen = eigeneDepots().length; zeige("daten"); await dateienEinlesen([new File([csv], "paper-trading-a-2026-05-06.csv")]); pruefe(ui.vorschau?.format === "Chart Analyst – Übungs-Trades" && ui.vorschau.buchungen.length === 4, "Übungs-CSV: " + melde()); q('[data-los="binance-fx-ok"]')?.click(); await bis(() => !ui.vorschau); ui.alle = false; zeige("uebersicht");
    const tt = Object.values(tagebuchTage()).flat(), f2 = q("#hebel-einzahlung")?.elements; pruefe(Object.keys(S.depots).length === vorher + 1 && D.name === "Übungskonto" && D.rolle === "beobachtet" && eigeneDepots().length === vermoegen && tt.length === 2 && treffer(tt) === 1 && tt.some((x) => x.ein === "0,00000712 USDT" && x.aus === "0,00000734 USDT") && f2?.betrag.value === "1000" && f2.w.value === "USDT" && f2.datum.value === "2026-05-05", "Übungskonto: " + JSON.stringify([D.name, D.rolle, tt, f2?.betrag.value]));
    q("#hebel-einzahlung").requestSubmit(); await bis(() => /Kontostand Hebel-Konto/.test(text())); pruefe(/Kontostand Hebel-Konto/.test(text()) && /Max\. Drawdown/.test(text()), "Übungskonto-Verlauf: " + text().slice(0, 500)); const weg = S.aktiv; oeffnen("d1"); delete S.depots[weg]; }
  // 11) Englisch ohne deutschen Rest auf allen neuen Seiten
  S.einstellungen.sprache = "en"; window.__fehlend = new Set(); ui.notiz = null; ui.dokOffen = kz.id; zeige("dokumente"); ui.dokOffen = kz.id; zeichnen(); kz.weg = new Date().toISOString(); ui.dokKorb = true; zeichnen(); ui.dokKorb = false; delete kz.weg; zeige("mehr");
  zeige("uebersicht"); ui.kalArt = "gv"; ui.gvTag = "2026-05-06"; zeige("kalender"); ui.gvTag = null; D.name = "Bitunix"; delete D.perp; zeige("uebersicht"); zeige("daten"); window.__tageskurse = kurse; await dateienEinlesen([await hol()]); q('[data-los="binance-fx-ok"]')?.click(); await bis(() => !ui.vorschau); zeige("uebersicht"); D.perp = { zeit: "2026-05-06T18:00:00Z", cash: [{ waehrung: "USDT", betrag: 80, name: "Verfügbar" }], perps: [{ symbol: "XRPUSDT", short: true, stueck: 5, hebel: 2, einstieg: 1, liq: 2, offen: 1 }, { symbol: "BTCUSDT", stueck: 5, hebel: 2, einstieg: 1, liq: 2, offen: 1 }] }; zeige("uebersicht"); zeige("broker"); bildNotizAnbieten("a.png", png, "x"); await warte(150); q("#bild-notiz")?.remove();
  for (const z of window.__fehlend) if (/[a-zäöü]{3}/i.test(z) && !/^http|Kontoauszug 2024|\.(html|pdf)$|^Bitunix|Bitunix Perp$|^(EUR|USDT|USDC|Trading 212|Binance|Bitpanda|Alpaca)$/.test(z)) f.push("Englisch fehlt: " + z.slice(0, 260)); window.__fehlend = null; S.einstellungen.sprache = "de";
  // 8) Englisch: alle neuen Texte
  for (const t of ["Nur umrechnen und erst ansehen", "Schließen", "Aus dieser Datei kommt nichts Neues dazu. Den Grund siehst du unten bei jeder Zeile.", "Alle geschlossenen Positionen sind schon im Depot.", "Offenes Ergebnis zusammen", "Bitunix verrät der App keine Einzahlungen. Trag sie einmal ein, dann zeigt sie Kontostand, Prozent und Drawdown.",
    "Wie viel hast du eingezahlt?", "Tag der Einzahlung", "Einzahlung speichern", "Einzahlung gespeichert.", "Max. Drawdown", "Ø Gewinn je Trade", "Ø Verlust je Trade", "Gewinne ÷ Verluste", "Längste Verlustserie", "🔄 Von Bitunix holen (nur lesen)", "🔌 Mit Bitunix verbinden (nur lesen)", BROKER.bitunix.liefert,
    "Stand geholt, keine neuen geschlossenen Positionen.", "Offene Positionen sind da, geschlossene konnte die App nicht holen.", "Der Stand ändert sich nur, wenn du ihn neu holst.", "💱 114 umrechnen und übernehmen", "📥 3 neue geschlossene Positionen ansehen", "114 Buchungen sind in USDT oder USDC. Beim Übernehmen rechnet die App sie in Euro um, mit dem Tageskurs vom Handelstag (Yahoo).",
    "Die Linie springt mit jedem geschlossenen Trade, nach Gebühren und Funding. Gestrichelt: dein eingezahltes Geld. Offene Positionen stehen darunter und zählen hier noch nicht mit."]) pruefe(trKern(t, "en"), "Englisch fehlt: " + t);
  window.__tageskurse = null; APP.schluesselSetzen("brokerbitunix", ""); neu();
  return f;
}

// 0.115 (Wunsch 13.12.2026): realisierte Verluste in der Kachel „Realisiert“ + Max. Drawdown unter dem Wertverlauf.
// Sollwerte Drawdown: Python/Decimal (Testreihe erfunden, nur Rechenprüfung): ddP 0,2 · ddE 220. Verluste: aus den Testdateien unabhängig nachgerechnet.
// 0.122: eigene Datendienste (Antwortformen: Alpha Vantage/Twelve Data echt geprüft, Finnhub/FMP nach Doku) und KI-Linien.
// Sollwerte (Python): 190/200−1 = −5,0 % · 190/160−1 = +18,75 % · 110/100−1 = +10,0 % · 0,253·100 = 25,3 %
/** 0.123: abgekürzter Basiswert („…, quantity: 10“), Kürzel-Suche in der Karte, KI-Schlüssel unten zugeklappt, Zeitachse im Bild. */
/** 0.126 (Meldung 16.12.: Hebelprodukt -1 % statt Plus, Verlusttag wirkt wie offener Kauf): Geldkurs, Mini-Future-Basispreis, Kalender. Zahlen erfunden. */
/** 0.134 (Wunsch 24.12.2026): Handy und Desktop abgleichen. Gegenstelle nachgestellt, Daten erfunden. Der echte Weg (Verschluesselung, Server) wird mit HandyApi.java gegen server.py geprueft. */
async function neu0134Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, warte = (ms) => new Promise((r) => setTimeout(r, ms));
  const kopie = (x) => JSON.parse(JSON.stringify(x));
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  D.instrumente.i1 = { name: "Testwert", ticker: "TST.DE", isin: "DE0000000001", art: "Aktie", kurs: 10 };
  D.buchungen.push({ nr: 1, typ: "kauf", instrument: "i1", datum: "2026-03-02", stueck: 5, kurs: 9 });
  S.watchlist.push({ id: "w1", name: "Bitcoin", kennung: "BTC", art: "Krypto", kurs: 90000 });
  const a = kopie(S); let b = kopie(S);
  // Marktkurs, Geraete-Einstellungen, News und Reihenfolge der Felder zaehlen nicht
  b.depots.d1.instrumente.i1 = { kurs: 12, kursDatum: "2026-12-24", art: "Aktie", isin: "DE0000000001", ticker: "TST.DE", name: "Testwert", verlauf: [1, 2] };
  b.depots.d1.geaendert = "2026-12-24T08:00:00Z"; b.watchlist[0].kurs = 91000; b.einstellungen.design = "dunkel"; b.news = [{ titel: "x" }]; b.aktiv = "d9";
  pruefe(abglKern(a) === abglKern(b), "Marktkurs/Design/News zählen als Änderung");
  const anders = (was, fn) => { const x = kopie(a); fn(x); pruefe(abglKern(x) !== abglKern(a), "nicht bemerkt: " + was); };
  anders("Kaufkurs", (x) => { x.depots.d1.buchungen[0].kurs = 9.5; }); anders("Stück", (x) => { x.depots.d1.buchungen[0].stueck = 6; });
  anders("Kurs von Hand", (x) => { x.watchlist[0].kursHand = true; x.watchlist[0].kurs = 5; }); anders("Notiz", (x) => { x.notizen.push({ id: "n1", titel: "a" }); });
  anders("Watchlist", (x) => { x.watchlist = []; }); anders("Einstellung", (x) => { x.einstellungen.maxHebel = 50; }); anders("Depotname", (x) => { x.depots.d1.name = "Neu"; });
  const k = abglKern(a), c = kopie(a), d = kopie(a), leer = leererGesamtstand(); c.notizen.push({ id: "n1", titel: "c" }); d.notizen.push({ id: "n2", titel: "d" });
  pruefe([abglEntscheid(a, a, k), abglEntscheid(a, c, k), abglEntscheid(c, a, k), abglEntscheid(c, d, k), abglEntscheid(leer, a), abglEntscheid(a, leer), abglEntscheid(a, c)].join() === "gleich,holen,geben,wahl,holen,geben,wahl", "Entscheidung");
  c.einstellungen.design = "dunkel"; c.einstellungen.maxHebel = 7; c.originale = [{ id: "fremd" }]; const m = abglMischen(c, { ...a, originale: [{ id: "eigen" }] });
  pruefe(m.notizen.length === 1 && m.einstellungen.maxHebel === 7 && m.einstellungen.design === undefined && m.originale[0].id === "eigen" && c.einstellungen.design === "dunkel", "Mischen");
  const s32 = "0123456789abcdef0123456789abcdef";
  for (const x of ["http://pc-im-heimnetz:8099|" + s32, " http://pc-im-heimnetz:8099/ | " + s32.toUpperCase() + "\n", s32 + "\nhttp://pc-im-heimnetz:8099"]) { const r = handyTextLesen(x); pruefe(r.adresse === "http://pc-im-heimnetz:8099" && r.schluessel === s32, "Text lesen: " + JSON.stringify(r)); }
  pruefe(handyTextLesen("abc").schluessel === "" && handyTextLesen(s32 + "ab").schluessel === "", "Unsinn als Schlüssel genommen");
  // Oberflaeche mit nachgestellter Gegenstelle
  let gegen = kopie(c), rev = 4; const altB = { ...window.Android }, st = { adresse: "", schluessel: false, zurueck: false }; let gesperrt = false;
  Object.assign(window.Android, { handyLesen: () => JSON.stringify(st), handySetzen: (x, y) => { if (!x) return "Adresse nicht lesbar. Beispiel: http://IP-im-Heimnetz:8099"; st.adresse = x; if (y) st.schluessel = true; return ""; }, handyTrennen: () => { st.adresse = ""; st.schluessel = false; },
    handyVorSichern: () => (st.zurueck = true), handyVorLaden: () => JSON.stringify(a),
    handyAbruf: (q, id) => { const x = JSON.parse(q); let r = gesperrt ? { gesperrt: true } : { rev, stand: JSON.stringify(gegen) }; if (!gesperrt && x.was === "geben") { if (x.rev !== rev) r = { veraltet: true }; else { gegen = JSON.parse(x.stand); r = { rev: ++rev }; } }
      setTimeout(() => window.kursAntwort(id, btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(r))))), 5); } });
  const text = () => document.getElementById("inhalt").textContent.replace(/\s+/g, " "), klick = async (q) => { const x = document.querySelector(q); if (!x) { f.push("fehlt: " + q); return; } x.click(); await warte(80); };
  zeige("mehr"); await klick('[data-ziel="handy"]'); pruefe(/Text vom Desktop/.test(text()), "Seite fehlt");
  const form = () => document.getElementById("handy-form"); form().elements.text.value = "http://pc-im-heimnetz:8099|" + s32; form().requestSubmit(); await warte(100);
  pruefe(/Auf beiden Geräten wurde etwas geändert/.test(text()) && S.notizen.length === 0, "erste Verbindung muss fragen: " + text().slice(0, 200));
  await klick('[data-handy="holen"]'); pruefe(S.notizen.length === 1 && S.einstellungen.maxHebel === 7 && st.zurueck, "Holen"); pruefe(!document.querySelector('[data-handy="los"]').disabled, "Knopf bleibt gesperrt");
  S.notizen.push({ id: "n5", titel: "hier" }); await klick('[data-handy="los"]'); pruefe(gegen.notizen.length === 2 && gegen.einstellungen.design === "dunkel" && gegen.originale[0].id === "fremd", "Geben: " + JSON.stringify(gegen.notizen));
  gesperrt = true; await klick('[data-handy="los"]'); pruefe(/Desktop-App ist gesperrt/.test(text()), "gesperrt nicht gesagt"); gesperrt = false;
  // Englisch ohne deutschen Rest
  S.einstellungen.sprache = "en"; window.__fehlend = new Set(); gegen.notizen.pop(); S.notizen.push({ id: "n6", titel: "z" }); await klick('[data-handy="los"]'); await warte(60);
  for (const z of window.__fehlend) if (/[a-zäöü]{3}/i.test(z) && !/^http/.test(z)) f.push("Englisch fehlt: " + z.slice(0, 80)); window.__fehlend = null; S.einstellungen.sprache = "de";
  for (const x of WAS_NEU["0.135"].concat(WAS_NEU_KURZ["0.135"])) pruefe(trKern(x, "en"), "Englisch Was-ist-neu: " + x.slice(0, 40));
  for (const x of ["nach 30 Min.", "nach 1 Stunde", "nach 4 Stunden"]) pruefe(trKern(x, "en"), "Englisch Sperre: " + x);
  // Krypto-ETP, vom alten Import als Coin-Paar gespeichert
  const w = leererGesamtstand(); w.watchlist = [{ id: "w1", name: "ETP", kennung: "CSDA.PA", ticker: "CSDA.PA-EUR", art: "Krypto" }, { id: "w2", name: "Bitcoin", kennung: "BTC", ticker: "BTC-EUR", art: "Krypto" }];
  const wr = alsGesamtstand(kopie(w)).watchlist; pruefe(wr[0].ticker === "CSDA.PA" && wr[1].ticker === "BTC-EUR", "ETP reparieren: " + JSON.stringify(wr));
  Object.keys(window.Android).forEach((x) => { if (!(x in altB)) delete window.Android[x]; }); Object.assign(window.Android, altB); ui.abgl = ui.abglWahl = null; localStorage.clear();
  return f;
}
/** 0.133 (Wunsch 23.12.2026): Futures-Bilder mit Gebuehren, Futures-Ansicht. Bilder 28a-e und Datei 27a erfunden, Sollwerte Python:
 *  BTC 18,68 USDT × 0,9 = 16,812 · SOL + ETH −7,163 × 0,92 = −6,58996 · 27a gesamt 10,3061464, Gebuehren 1,188 + 1,9978536 = 3,1858536. */
async function neu0133Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, nah = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  const FX = { USDT: { "2026-05-05": 0.9, "2026-05-06": 0.92 } }, melde = () => document.getElementById("meldung").textContent;
  const bild = async (n) => new File([await (await fetch("testfaelle/" + n)).blob()], n.slice(4), { type: "image/png" });
  const text = () => document.getElementById("inhalt").textContent.replace(/\s+/g, " ");
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false; zeige("daten");
  const buche = () => { binanceFxAnwenden(ui.vorschau, FX); vorschauPruefen(ui.vorschau); zeichnen(); vorschauUebernehmen(); };
  await dateienEinlesen([await bild("28a_Screenshot_20260505-140000_Bitunix.png")]);
  let v = ui.vorschau, b = v?.buchungen;
  pruefe(v && v.konto === "Bitunix" && b.length === 2 && b[1].datum === "2026-05-05" && nah(b[1].fx.gebQ, 1.32) && b[1].fx.kursQ === 51000 && b[0].stueck === 0.02 && /geöffnet 04\.05\.2026/.test(b[0].notiz)
         && /^1 geschlossene Position, Ergebnis nach Gebühren: 18,68 USDT\. Gebühren und Funding: 1,32 USDT\. Gegenprobe stimmt\.$/.test(v.hinweis), "28a: " + JSON.stringify(b) + v?.hinweis + melde());
  if (!v) return f;
  pruefe(trKern(v.hinweis, "en"), "Englisch 28a"); buche();
  await dateienEinlesen([await bild("28b_Screenshot_20260506-160000_Bitunix.png")]); v = ui.vorschau; b = v?.buchungen;
  pruefe(v && b.length === 4 && nah(b[1].fx.kursQ, 82) && nah(b[1].fx.gebQ, 0.948) && nah(b[3].fx.kursQ, 1950) && nah(b[3].fx.gebQ, 1.215) && b[3].richtung === "short", "28b: " + JSON.stringify(b) + melde());
  if (!v) return f;
  v.ziel = S.aktiv; v.zielGewaehlt = true; buche();
  let l = hebelTrades(); pruefe(l.length === 3 && nah(l.reduce((a, x) => a + x.netto, 0), 16.812 - 6.58996), "Bilder gebucht: " + JSON.stringify(l));
  // dasselbe Bild noch einmal: nichts doppelt
  zeige("daten"); await dateienEinlesen([await bild("28a_Screenshot_20260505-140000_Bitunix.png")]); v = ui.vorschau;
  v.ziel = S.aktiv; v.zielGewaehlt = true; binanceFxAnwenden(v, FX); vorschauPruefen(v); pruefe(v.buchungen.every((x) => x.ueberspringen), "Bild doppelt: " + JSON.stringify(v.buchungen.map((x) => x.grund)));
  ui.vorschau = null; ui.importSchlange = null;
  // offene Position, fehlende Gebuehren, falsch gelesene Zahl: klare Meldung statt Buchung
  for (const [n, re] of [["30d_Screenshot_20260506-150000_Bitunix.png", /XRP Long: Menge\. Auf dem Bild/], ["30c_Screenshot_20260506-150000_Bitunix.png", /Offene Position erkannt, aber nicht gemerkt – XRP Long: Zahlen passen nicht/], ["28d_Screenshot_20260506-150500_Bitunix.png", /XRP Long: Gebühren oder Ergebnis nach Gebühren/], ["28e_Screenshot_20260506-151000_Bitunix.png", /XRP Long: Zahlen passen nicht zusammen/]]) {
    let m = ""; try { screenshotErkennen(await bildText(await bild(n)), { name: n.slice(4) }); } catch (e) { m = e.message; }
    pruefe(re.test(m) && trKern(m, "en"), n.slice(0, 3) + ": " + m);
  }
  // vollstaendige Datei ersetzt die Bilder
  zeige("daten"); await dateienEinlesen([new File([await (await fetch("testfaelle/27a_bitunix_positionen.csv")).arrayBuffer()], "27a.csv")]);
  ui.vorschau.ziel = S.aktiv; ui.vorschau.zielGewaehlt = true; buche();
  l = hebelTrades(); pruefe(l.length === 4 && !D.buchungen.some((x) => x.screenshot) && nah(l.reduce((a, x) => a + x.netto, 0), 10.3061464) && nah(l.reduce((a, x) => a + x.gebuehr, 0), 3.1858536), "Datei ersetzt Bilder: " + JSON.stringify(l));
  // Futures-Ansicht: Ergebnis, Gebuehren, keine Null-Kacheln
  zeige("uebersicht"); let t = text();
  pruefe(/Ergebnis der Hebel-Trades ?\+10,31/.test(t) && /Gebühren \+ Funding ?3,19/.test(t) && /Trefferquote ?75,00/.test(t) && !/Einstand|Dividenden|Gewichtung/.test(t), "Übersicht ohne Einzahlung: " + t);
  D.buchungen.push({ nr: 900, typ: "einzahlung", datum: "2026-05-04", instrument: "", konto: "Bitunix", betrag: 100 }); sichernAlle(); zeige("uebersicht"); t = text();
  pruefe(/Kontostand Hebel-Konto ?110,31/.test(t) && /Eingezahlt ?100/.test(t), "Übersicht mit Einzahlung: " + t);
  zeige("positionen"); t = text(); pruefe(/Keine offenen Positionen/.test(t) && /Geschlossene Hebel-Trades 4/.test(t) && /BTC Long/.test(t), "Positionen: " + t);
  // Gebuehren bei den anderen Brokern: jede gelesen und in der Kasse
  for (const [n, g] of [["22a_Screenshot_20260315-123506_Trade Republic.png", 1], ["24a_Screenshot_20261108-101800_Scalable.png", 0.99], ["24b_Screenshot_20261109-140500_Smartbroker.png", 4], ["24d_Screenshot_20261111-080000_Kraken.png", 1.5], ["24e_Screenshot_20261112-190000_Bitvavo.png", 0.5]]) {
    const x = screenshotErkennen(await bildText(await bild(n)), { name: n.slice(4) }).buchungen[0]; pruefe(nah(x.gebuehr, g), `Gebühr ${n}: ${x.gebuehr} statt ${g}`);
  }
  return f;
}

/** 0.132 (Meldung 23.12.2026): Hebel-Trades nur als Ergebnis im Konto, erste Woche zaehlt, Stueckzahlen nie als Euro. Datei 27a (erfunden), Sollwert Python: 10,3061464. */
async function neu0132Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, nah = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  const hol = async () => (await fetch("testfaelle/27a_bitunix_positionen.csv")).arrayBuffer();
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false; zeige("daten");
  await dateienEinlesen([new File([await hol()], "27a.csv")]);
  binanceFxAnwenden(ui.vorschau, { USDT: { "2026-05-05": 0.9, "2026-05-06": 0.92 } }); vorschauPruefen(ui.vorschau); zeichnen(); vorschauUebernehmen();
  D.buchungen.push({ nr: 900, typ: "einzahlung", datum: "2026-05-05", instrument: "", konto: "Bitunix", betrag: 100 }); sichernAlle(); zeige("uebersicht");
  let k = kontoStand();
  pruefe(k.kaeufe === 0 && k.verkaeufe === 0 && nah(k.hebel, 10.3061464) && k.hebelUmsatz > 1000 && nah(k.stand, 110.3061464), "Konto: " + JSON.stringify(k));
  const box = document.createElement("div"); box.innerHTML = kontoKarte(); let txt = box.textContent.replace(/\s+/g, " ");
  pruefe(/Hebel-Trades/.test(txt) && !/Gekauft/.test(txt) && /kein eingezahltes Geld/.test(txt), "Kontokarte: " + txt);
  const g = wertverlauf([S.aktiv]).gesamt;
  pruefe(nah(g.rendite, 0.103061464, 1e-9), "erste Woche: " + g.rendite);
  pruefe(g.hoch.datum <= heute() && g.tief.datum <= heute(), "Datum in der Zukunft: " + g.hoch.datum + " " + g.tief.datum);
  // normaler Kauf im selben Konto: Gekauft bleibt sichtbar
  D.instrumente.X = { name: "Testaktie", art: "Aktie", kurs: 50 }; D.buchungen.push({ nr: 901, typ: "kauf", datum: "2026-05-07", instrument: "X", konto: "Bitunix", stueck: 1, kurs: 50 });
  k = kontoStand(); box.innerHTML = kontoKarte(); txt = box.textContent;
  pruefe(k.kaeufe === 50 && nah(k.hebel, 10.3061464) && /Gekauft/.test(txt), "mit Aktienkauf: " + k.kaeufe);
  // unbekannte Datei mit Stueckzahl-Spalte
  const w = erkennen((new TextDecoder().decode(await hol())).replace("realized pnl", "real pnl"), "fremd.csv").zuordnen, i = w.kopf.indexOf("closed amount");
  pruefe(w.z.spalten.betrag !== i, "Stückzahl als Betrag vorgeschlagen");
  let m = ""; try { zuordnungAnwenden(w, { ...w.z, spalten: { ...w.z.spalten, betrag: i } }); } catch (e) { m = e.message; }
  pruefe(/stehen keine Euro, sondern „BTC“/.test(m) && trKern(m, "en"), "Meldung: " + m);
  for (const [x, soll] of [["12,50 EUR", ""], ["-3.20 €", ""], ["1.234,56 S", ""], ["100.00 USD", ""], ["1.5E3", ""], ["55", ""], ["1,000 PEPE", "PEPE"], ["0.02 BTC", "BTC"]]) pruefe(fremdeEinheit([{ a: x }], "a") === soll, "Einheit " + x);
  for (const x of ["Hebel-Trades", "Mit Hebel gehandelt (kumuliert):", "– das ist kein eingezahltes Geld."]) pruefe(trKern(x, "en"), "Englisch: " + x);
  return f;
}

/** 0.130 (Wunsch 23.12.2026): „Eingezahlt“ = nur gebuchte Einzahlungen. Zahlen aus 27a (erfunden), Sollwerte Python: Ergebnis 10,3061464; 100 − 20 + 10,3061464 = 90,3061464. */
async function neu0130Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, nah = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false; zeige("daten");
  await dateienEinlesen([new File([await (await fetch("testfaelle/27a_bitunix_positionen.csv")).arrayBuffer()], "27a.csv")]);
  binanceFxAnwenden(ui.vorschau, { USDT: { "2026-05-05": 0.9, "2026-05-06": 0.92 } }); vorschauPruefen(ui.vorschau); zeichnen(); vorschauUebernehmen();
  const ids = [S.aktiv], kachel = () => [...document.querySelectorAll("#inhalt .wertchart .kennzahlen > div")].map((d) => d.textContent.replace(/\s+/g, " ").trim());
  const buch = (typ, datum, betrag) => { D.buchungen.push({ nr: 900 + D.buchungen.length, typ, datum, instrument: "", konto: "Bitunix", betrag }); sichernAlle(); zeige("uebersicht"); };
  // ohne Einzahlung: Ergebnis der Hebel-Trades ist kein eingesetztes Geld
  let e = eingezahlt(ids); const ev = einsatzVerlauf(ids);
  pruefe(e.ein === 0 && e.offen && e.perpOffen && gewinnBezug(e, 50) === null, "ohne Einzahlung: " + JSON.stringify(e));
  pruefe(ev === null || nah(ev.einsatz.at(-1), 0), "Hebel-Ergebnis zählt als Einsatz: " + ev?.einsatz.at(-1));
  zeige("uebersicht"); pruefe(!/Eingesetzt/.test(document.getElementById("inhalt").textContent), "Wort Eingesetzt noch da");
  // mit Ein- und Auszahlung
  buch("einzahlung", "2026-05-04", 100); buch("auszahlung", "2026-05-20", -20); e = eingezahlt(ids);
  pruefe(nah(e.ein, 100) && nah(e.aus, 20) && !e.offen && gewinnBezug(e, 80) === 100, "mit Einzahlung: " + JSON.stringify(e));
  pruefe(nah(cash().betrag, 90.3061464), "Cash " + cash()?.betrag);
  const k = kachel(); pruefe(/^Eingezahlt ?100 €davon ausgezahlt 20 €$/.test(k[0].replace(/\u00a0/g, " ")) && k[1].includes("10,31"), "Kacheln: " + k.join(" | "));
  // junges Depot: Einzahlung ist der Start, nicht Einstand + Cash
  const box = document.createElement("div"); box.innerHTML = einfachChart(ids); const t = box.textContent.replace(/\s+/g, " ");
  pruefe(/Eingezahlt/.test(t) && /10,31/.test(t) && !/Einstand \+ Cash/.test(t), "junges Depot: " + t);
  // zweites Konto ohne Einzahlung: ehrlich dazusagen
  D.instrumente.X = { name: "Testaktie", art: "Aktie", kurs: 50 }; D.buchungen.push({ nr: 990, typ: "kauf", datum: "2026-05-04", instrument: "X", konto: "Broker", stueck: 2, kurs: 50 });
  e = eingezahlt(ids); pruefe(e.offen && !e.perpOffen && gewinnBezug(e, 180) === 180 && /nicht für alle Konten gebucht/.test(einzahlKachel(e)), "zwei Konten: " + JSON.stringify(e));
  for (const x of ["keine Einzahlung gebucht", "nicht für alle Konten gebucht", "davon ausgezahlt 20 €", "davon ausgezahlt 5,000\u00a0€ · nicht für alle Konten gebucht"]) pruefe(trKern(x, "en"), "Englisch: " + x);
  return f;
}

/** 0.129: Bitunix-Positionen (Testdatei 27a, erfundene Zahlen; Sollwerte mit Python/Decimal) */
async function neu0129Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, nah = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  const hol = async (n) => new File([await (await fetch("testfaelle/" + n)).arrayBuffer()], n);
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false; zeige("daten");
  await dateienEinlesen([await hol("27c_bitunix_export.zip")]);
  let v = ui.vorschau;
  pruefe(v && v.format === "Bitunix – Futures-Positionen" && v.konto === "Bitunix" && v.buchungen.length === 8, "ZIP: " + JSON.stringify(v && [v.format, v.konto, v.buchungen.length]));
  if (!v) return f;
  pruefe(/^4 geschlossene Positionen, Ergebnis nach Gebühren: 11,61 USDT\. 1 doppelte/.test(v.hinweis), "Hinweis: " + v.hinweis);
  pruefe(v.buchungen.every((b) => b.ueberspringen && /erst in Euro umrechnen/.test(b.grund)) && document.querySelector('[data-los="binance-fx"]'), "vor dem Umrechnen übersprungen, Knopf da");
  pruefe(trKern(v.hinweis, "en")?.startsWith("4 closed positions") && trKern("Paar gegen USDT – erst in Euro umrechnen", "en"), "Englisch: Hinweis");
  const [n, offen] = binanceFxAnwenden(v, { USDT: { "2026-05-05": 0.9, "2026-05-06": 0.92 } }); vorschauPruefen(v); zeichnen();
  pruefe(n === 8 && offen === 0, "umgerechnet " + n + "/" + offen);
  const btc = v.buchungen.filter((b) => /^BTC Long/.test(b.name)), sol = v.buchungen.filter((b) => /^SOL Short/.test(b.name));
  pruefe(btc.length === 2 && btc[0].datum === "2026-05-05" && btc[1].datum === "2026-05-05" && btc[0].kurs === 45000 && btc[1].kurs === 45900 && nah(btc[1].gebuehr, 1.188), "BTC (beide am Schließtag, Gebühr mit Funding): " + JSON.stringify(btc));
  pruefe(sol[1] && nah(sol[1].kurs, 82 * 0.92) && /Ausstieg 78 USDT/.test(sol[1].notiz) && sol[1].richtung === "short", "SOL Short gespiegelt: " + JSON.stringify(sol[1]));
  vorschauUebernehmen();
  const P = Object.values(bestand()), summe = (k) => P.reduce((a, p) => a + p[k], 0);
  pruefe(D.buchungen.length === 8 && nah(summe("realisiert"), 10.3061464) && nah(summe("realVerl"), -24.1178), `realisiert ${summe("realisiert")} Verluste ${summe("realVerl")} n=${D.buchungen.length}`);
  pruefe(P.every((p) => p.stueck === 0 && p.einstand === 0) && summe("realEin") === 0, "nichts offen, Hebelwert zählt nicht als Einstand");
  // erneut einlesen: nichts doppelt, kein Umrechnen noetig
  zeige("daten"); await dateienEinlesen([await hol("27a_bitunix_positionen.csv")]); v = ui.vorschau;
  pruefe(v && v.buchungen.length === 8 && v.buchungen.every((b) => b.ueberspringen && b.grund === "schon importiert") && !document.querySelector('[data-los="binance-fx"]'), "zweiter Import: " + JSON.stringify(v && v.buchungen.map((b) => b.grund)));
  ui.vorschau = null; ui.importSchlange = null;
  // falsche Liste und Gewinnkarte: klare Meldung
  const fehler = (fn) => { try { fn(); return ""; } catch (e) { return e.message; } };
  const t27 = await (await hol("27b_bitunix_trades.csv")).text(), m1 = fehler(() => erkennen(t27, "x.csv"));
  pruefe(/Futures Positions History/.test(m1) && trKern(m1, "en"), "Trade-Liste: " + m1);
  const m2 = fehler(() => screenshotErkennen("Bitunix\nXRPUSDT Long 100X\n+50.00%\n+12.5000 USDT\nEntry Price 0.5000\nLast Price 0.5025", {}));
  pruefe(/XRP Long 100×, \+12,5000 USDT/.test(m2) && trKern(m2, "en"), "Gewinnkarte: " + m2);
  // eigene verschluesselte Sicherung bleibt, was sie ist: ZIP ohne CSV -> null
  pruefe(await csvAusZip(new Uint8Array([0x50, 0x4b, 3, 4, ...new Array(40).fill(0)])) === null, "ZIP ohne CSV");
  return f;
}

async function neu0127Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, warte = (ms) => new Promise((r) => setTimeout(r, ms)), q = (s) => document.querySelector(s);
  const tippe = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false;
  D.instrumente = { A: { name: "Testaktie", art: "Aktie", kurs: 100 } }; S.watchlist = [{ id: "w1", name: "Beobachtet", art: "Aktie" }]; S.notizen = [];
  window.__suche = { kurse: {}, onvista: {}, yahoo: { Ether: [{ symbol: "ETH-USD", longname: "Ethereum USD", quoteType: "CRYPTOCURRENCY" }, { symbol: "ETHX", longname: "Ether Testfonds", quoteType: "ETF" }], Nordtest: [{ symbol: "NRD", longname: "Nordtest AG", quoteType: "EQUITY" }] } };
  window.__verlauf = { "ETH-EUR": { chart: { result: [{ meta: { regularMarketPrice: 1200, currency: "EUR" }, timestamp: [1764000000, 1764086400], indicators: { quote: [{ close: [1190, 1200] }] } }] } } };
  // 1) Broker zuerst
  const g = brokerGruppen(), alle = g.flatMap(([, l]) => l.map((b) => b.key));
  pruefe(alle.length === HEBEL_BROKER.length && new Set(alle).size === alle.length, "jede Produktart genau einmal: " + alle.length + "/" + HEBEL_BROKER.length);
  pruefe(g.find(([n]) => n === "Kraken")?.[1].map((b) => b.key).join() === "kraken,kraken_spot", "Kraken: Perp und Spot unter einem Broker");
  ui.rechner = { richtung: "long", broker: "kraken" }; ui.rechnerOffen = true; ui.notizReiter = "derivate"; zeige("notizen");
  const sel = q("[data-rechner-broker]"); pruefe(sel.querySelectorAll("optgroup").length === g.length && sel.value === "kraken", "Gruppen im Auswahlfeld");
  sel.value = "kraken_spot"; sel.dispatchEvent(new Event("change", { bubbles: true }));
  pruefe(hebelBroker(ui.rechner).spot && EIN().rechnerMarkt === "spot" && q('[data-rechner-markt="spot"]').classList.contains("aktiv"), "Wechsel auf Spot über die Liste");
  q('[data-rechner-markt="hebel"]').click(); pruefe(ui.rechner.broker === "kraken", "zurück auf Hebel");
  // 2) Vorschläge beim Tippen
  const vorher = window.__aufrufe.length, feld = q('[data-rechner="suche"]');
  feld.focus(); tippe(feld, "E"); pruefe(!ui.rechnerTreffer.length, "ein Buchstabe: keine Vorschläge");
  tippe(feld, "Eth"); tippe(feld, "Ether");
  pruefe(ui.rechnerTreffer[0]?.symbol === "ETH-EUR" && q("[data-rechner-treffer]") && q('[data-rechner="suche"]') === feld, "Ethereum sofort, Feld bleibt stehen");
  await warte(700);
  const neu = window.__aufrufe.slice(vorher);
  pruefe(neu.filter((a) => a.startsWith("suche:")).join() === "suche:Ether" && !neu.some((a) => a.startsWith("onvistaSuche")), "nur eine Abfrage nach der Tipp-Pause: " + neu.join());
  pruefe(ui.rechnerTreffer.map((t) => t.symbol).join() === "ETH-EUR,ETHX", "Treffer ohne doppeltes Ethereum: " + ui.rechnerTreffer.map((t) => t.symbol));
  q("[data-rechner-treffer]").click(); await warte(200);
  pruefe(ui.rechner.basisFrei?.symbol === "ETH-EUR" && ui.rechner.kursJetzt === 1200 && ui.rechner.suche === "Ethereum", "Vorschlag übernommen: " + JSON.stringify(ui.rechner.basisFrei?.symbol) + ui.rechner.kursJetzt);
  { const h = hebelRechnen({ broker: "hyperliquid", richtung: "long", einstieg: "66,19", hebel: "5", basis: "frei", basisFrei: { symbol: "HYPE32196-USD", name: "Hyperliquid (HYPE)" } });
    pruefe(h.wartung === 5 && Math.abs(h.ko - 55.79673055657943) < 1e-6, "HYPE: Wartungsmarge je Coin (5 %): " + h.wartung + " / " + h.ko); }
  // Take-Profit: Long oben, Short unten – beim Wechsel, beim neuen Basiswert, beim Tippen und beim Ziehen
  { const lin = (m) => { const l = q(`#rechner-ergebnis line[data-marke="${m}"]`); return l ? +l.getAttribute("y1") : null; }, ri = (x) => q(`[data-rechner-richtung="${x}"]`).click();
    ui.rechner = { richtung: "long", broker: "kraken", einstieg: "100", hebel: "3", ziel: "120", stop: "90", einsatz: "100", basis: "frei", basisFrei: { symbol: "SOL-EUR", name: "Solana", punkte: [] } }; zeichnen();
    pruefe(lin("Take-Profit") < lin("Einstieg") && lin("Stop-Loss") > lin("Einstieg"), "Long: TP oben, SL unten");
    const gl = hebelRechnen(ui.rechner).gewinn; ri("short"); let x = hebelRechnen(ui.rechner);
    pruefe(x.Z === 80 && x.S === 110 && x.gewinn > 0 && Math.abs(x.gewinn - gl) < 1 && lin("Take-Profit") > lin("Einstieg") && lin("Stop-Loss") < lin("Einstieg") && lin("Knock-out") < lin("Einstieg"), "Short: TP unten, SL und Knock-out oben: " + x.Z + "/" + x.S + "/" + x.gewinn);
    ri("short"); pruefe(zahl(ui.rechner.ziel) === 80, "nochmal Short ändert nichts");
    ri("long"); pruefe(zahl(ui.rechner.ziel) === 120 && zahl(ui.rechner.stop) === 90, "zurück auf Long");
    tippe(q('[data-rechner="ziel"]'), "80"); const erg = q("#rechner-ergebnis");
    pruefe(lin("Take-Profit") == null && /Bei Long muss er darüber liegen/.test(erg.textContent) && q("[data-rechner-ziel-drehen]"), "falsche Seite: Hinweis statt Linie");
    q("[data-rechner-ziel-drehen]").click(); pruefe(zahl(ui.rechner.ziel) === 120 && lin("Take-Profit") < lin("Einstieg"), "Knopf setzt TP nach oben");
    { const svg = q("#rechner-ergebnis svg.hebelchart"), zieh = (marke, ziel) => { const s1 = q("#rechner-ergebnis svg.hebelchart"), m = s1.getScreenCTM(), P = (y) => ({ bubbles: true, cancelable: true, clientX: m.a * 100 + m.e, clientY: m.d * y + m.f });
        s1.dispatchEvent(new PointerEvent("pointerdown", P(lin(marke)))); document.dispatchEvent(new PointerEvent("pointermove", P(ziel))); document.dispatchEvent(new PointerEvent("pointerup", P(ziel))); };
      zieh("Take-Profit", lin("Einstieg") + 15); pruefe(svg && zahl(ui.rechner.ziel) === 120, "TP lässt sich nicht unter den Einstieg ziehen: " + ui.rechner.ziel);
      zieh("Take-Profit", lin("Take-Profit") + 10); pruefe(zahl(ui.rechner.ziel) < 120 && zahl(ui.rechner.ziel) > 100, "TP ziehen geht weiter: " + ui.rechner.ziel); ui.rechner.ziel = "120"; }
    ui.rechner.ziel = "400"; ri("short"); pruefe(ui.rechner.ziel === "", "gespiegelt unter 0: gelöscht");
    ui.rechner.richtung = "long"; ui.rechner.ziel = "120"; ui.rechnerTreffer = [{ symbol: "ETH-EUR", name: "Ethereum", typ: "krypto", live: true }]; await hebelBasisWaehlen(0);
    pruefe(ui.rechner.ziel === "" && ui.rechner.stop === "" && zahl(ui.rechner.einstieg) === 1200, "neuer Basiswert: alter TP/SL weg"); }
  // Watchlist
  ui.rechnerOffen = false; ui.notizReiter = null; ui.seite = "watchlist"; ui.watch = "neu"; zeichnen();
  tippe(q('#watch-form [name="name"]'), "Nordtest"); await warte(700); q("[data-vorschlag-watch]")?.click();
  const wf = q("#watch-form").elements; pruefe(wf.name.value === "Nordtest AG" && wf.ticker.value === "NRD" && wf.art.value === "Aktie", "Watchlist: " + wf.name.value + wf.ticker.value);
  ui.watch = null;
  // 3) Notiz mit Produkt
  zeige("notizen"); q('[data-notiz-neu=""]').click();
  const ns = q("[data-notiz-produkt]"); pruefe(ns && [...ns.options].map((o) => o.value).join() === ",A,w:w1", "Auswahl: " + [...(ns?.options || [])].map((o) => o.value));
  q('#notiz-form [name="titel"]').value = "Plan"; ns.value = "A"; ns.dispatchEvent(new Event("change", { bubbles: true })); q("#notiz-form").requestSubmit();
  pruefe(S.notizen[0]?.bezug === "A" && S.notizen[0].bezugName === "Testaktie" && /Plan/.test(notizenZu("A")), "Notiz zum Depotwert: " + JSON.stringify(S.notizen[0]));
  q('[data-notiz-neu=""]').click(); q('#notiz-form [name="titel"]').value = "Coin"; tippe(q("#notiz-produkt-suche"), "Solana"); q("[data-vorschlag-notiz]").click();
  pruefe(q('#notiz-form [name="titel"]').value === "Coin" && q("[data-notiz-produkt]").value === "t:SOL-EUR", "Titel bleibt beim Wählen");
  q("#notiz-form").requestSubmit(); const c = S.notizen.find((n) => n.titel === "Coin");
  pruefe(c?.bezug === "t:SOL-EUR" && c.bezugName === "Solana" && /Solana/.test(notizZeile(c)), "Notiz zum gesuchten Produkt: " + JSON.stringify(c));
  ui.notiz = { id: c.id }; zeichnen(); q("#notiz-form").requestSubmit(); pruefe(c.bezugName === "Solana", "Name bleibt beim erneuten Speichern");
  ui.rechner = null; vorschlagStop(); zeige("uebersicht");
  return f;
}
async function neu0126Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, nah = (a, b, e = 0.01) => a != null && Math.abs(a - b) <= e;
  const jetzt = Date.now(), iso = (min) => new Date(jetzt - min * 6e4).toISOString(), m = (c, n) => ({ codeMarket: c, name: n });
  const qu = (c, n, bid, tb, last, tl) => ({ market: m(c, n), isoCurrency: "EUR", bid, ask: bid ? bid + 0.01 : null, datetimeBid: tb, last, datetimeLast: tl });
  const alt = qu("_FRA", "Frankfurt", null, null, 4.5, iso(60)), em = qu("@_TST", "Emittent", 4.91, iso(1), 4.915, iso(1)), stu = qu("_STU", "Stuttgart", 4.93, iso(0), 4.4, iso(600));
  pruefe(nah(zertQuote({ quote: alt, quoteList: { list: [alt, stu, em] } }).kurs, 4.91, 1e-9), "Geldkurs des Emittenten vor altem Umsatz");
  pruefe(zertQuote({ quote: alt, quoteList: { list: [alt, qu("_STU", "S", 3, iso(600), null, null)] } }).kurs === 4.5, "alter Geldkurs schlägt jungen Umsatz");
  pruefe(zertQuote({ quote: { last: 5, isoCurrency: "EUR", datetimeLast: iso(5), market: { name: "Stuttgart" } } }).kurs === 5 && zertQuote({}) === null && zertQuote(null) === null, "nur Umsatz / leer");
  pruefe(zertQuote({ quote: { last: 5, isoCurrency: "USD" } }).waehrung === "USD", "Fremdwährung wird nicht als Euro ausgegeben");
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; S.einstellungen.eurUsd = { kurs: 1.1, datum: heute() }; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false;
  // Mini-Future: Knock-out 100 im Namen, Basispreis 96, Verhältnis 0,1, Devise 1,1, Basiswert 150 -> Geldkurs 4,91
  const ISIN = "DE000TEST026", r0 = Math.floor(jetzt / 1000);
  window.__zeitraumFn = (t) => t === "TST" ? { chart: { result: [{ meta: { regularMarketPrice: 150, currency: "USD", regularMarketTime: r0 }, timestamp: [r0 - 86400, r0], indicators: { quote: [{ open: [149, 149], high: [151, 151], low: [147, 147], close: [149, 150], volume: [1, 1] }] } }] } } : null;
  window.__suche = { kurse: {}, yahoo: {}, onvista: { [ISIN]: [{ isin: ISIN, name: "LONG MINI-FUTURE AUF TEST TECHNOLOGY", entityType: "DERIVATIVE", entitySubType: "KNOCKOUT_CERTIFICATE" }] } };
  D.instrumente = { Z: { name: "Long 100 $", isin: ISIN, art: "Knock-out", basisName: "TEST TECHNOLOGY", derivat: { basisTicker: "TST", richtung: "long" } }, A: { name: "Testaktie", art: "Aktie", kurs: 100 } };
  const tag = heute();
  D.buchungen = [{ nr: 1, typ: "kauf", datum: "2026-01-05", instrument: "A", konto: "K", stueck: 2, kurs: 100, gebuehr: 1 }, { nr: 2, typ: "verkauf", datum: tag, instrument: "A", konto: "K", stueck: 2, kurs: 99.9, gebuehr: 1 },
    { nr: 3, typ: "kauf", datum: tag, instrument: "Z", konto: "K", stueck: 10, kurs: 4.8, gebuehr: 1 }];
  const p = () => tradePosition("Z"), i = D.instrumente.Z, kachel = (t) => tradeBildDaten("Z").kacheln.find((k) => k[0] === t);
  // ohne Kurs: kein erfundenes Minus aus der Gebühr
  pruefe(p().nurKaufpreis && kachel("Gewinn/Verlust")[1] === "–" && /noch kein aktueller Kurs/.test(kachel("Gewinn/Verlust")[2]), "ohne Kurs: " + JSON.stringify(kachel("Gewinn/Verlust")));
  pruefe(/noch kein aktueller Kurs/.test(zeile(p())) && !/seit-kauf/.test(zeile(p())), "Liste ohne Kurs");
  // Derivatedaten gesperrt (Attrappe antwortet leer) -> Geldkurs über die normale Abfrage
  window.__boerse = { [ISIN]: { quote: alt, quoteList: { list: [alt, stu, em] } } };
  await derivatAktualisieren(i); const d = i.derivat, x = derivatRechnung(i, p());
  pruefe(i.kurs === 4.91 && d.geld === 4.91 && /Geldkurs/.test(i.kursQuelle), "Kurs: " + i.kurs + " " + i.kursQuelle);
  pruefe(nah(p().gvPct, (49.1 / 49 - 1) * 100, 1e-6) && p().gvPct > 0, "G/V: " + p().gvPct);
  pruefe(d.ko === 100 && d.bv === 0.1 && nah(d.basispreis, 95.99, 0.011), "Mini: KO " + d.ko + " Basispreis " + d.basispreis + " BV " + d.bv);
  pruefe(nah(x.hebel, 150 / 54.01, 0.02) && x.KO === 100, "Hebel " + x.hebel);
  pruefe(x.uBE < 150 && x.uBE > 148, "Break-even im Basiswert muss unter dem Kurs liegen, wenn die Position im Plus ist: " + x.uBE);
  pruefe(/Kurs 4,91/.test(kachel("Gewinn/Verlust")[2]) && kachel("Break-even")[1] !== "–", "Bild: " + JSON.stringify(tradeBildDaten("Z").kacheln));
  // neuer Geldkurs kommt auch bei Hebel/Break-even an
  zertKursSetzen(i, { kurs: 5.5, geld: 5.5, zeit: iso(0), datum: tag }); pruefe(derivatRechnung(i, p()).C === 5.5, "alter Geldkurs bleibt in der Rechnung");
  // Kurse weit auseinander: Basispreis nicht ausrechnen; Short spiegelbildlich; Turbo unberührt
  const mk = (o, dd) => [{ name: "Long 100 $", onvistaName: "LONG MINI-FUTURE AUF X", art: "Knock-out", ...o }, { richtung: "long", basisKurs: 150, geld: 4.91, fx: 1.1, zeit: iso(0), basisZeit: r0, basispreis: 100, quelle: "name", ...dd }];
  let a = mk({}, { basisZeit: r0 - 7200 }); miniBasispreis(...a); pruefe(a[1].basispreis === 100, "ungleiche Zeiten");
  a = mk({ name: "Short 200 $", onvistaName: "SHORT MINI-FUTURE AUF X" }, { richtung: "short", basispreis: 200 }); miniBasispreis(...a); pruefe(nah(a[1].basispreis, 204.01, 0.011) && a[1].ko === 200, "Short: " + a[1].basispreis);
  a = mk({ onvistaName: "OPEN END TURBO LONG AUF X" }, {}); miniBasispreis(...a); pruefe(a[1].basispreis === 100, "Turbo verändert");
  a = mk({}, { basispreisHand: "97" }); miniBasispreis(...a); pruefe(a[1].basispreis === 100, "Hand-Eingabe übergangen");
  // Kalender: Verlust kommt nur aus dem Verkauf, Kauf am selben Tag zählt nicht
  const g = gvJeTag(["d1"]); pruefe(Object.keys(g).length === 1 && nah(g[tag].gv, -2.2, 1e-9) && g[tag].trades === 1 && nah(g[tag].liste[0].gebuehren, 2, 1e-9), "Tageswert " + JSON.stringify(g));
  ui.gvMonat = tag.slice(0, 7); ui.gvTag = tag; const h = gvKalender().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  pruefe(/Testaktie/.test(h) && /Nur Kurs: [-−]0,20 €/.test(h) && /[-−]2,00 €/.test(h) && /Am selben Tag gekauft: .*Long 100 \$/.test(h), "Kalender: " + h.slice(h.indexOf("Verkäufe an"), h.indexOf("Verkäufe an") + 400));
  ui.verdeckt = true; pruefe(!/Nur Kurs/.test(gvKalender()), "Gebühren trotz Verstecken"); ui.verdeckt = false;
  ui.gvTag = ui.gvMonat = null; window.__zeitraumFn = window.__suche = window.__boerse = undefined;
  return f;
}
/** 0.125 (Meldung 16.12.: Zertifikate auf Anthropic/SpaceX ohne Chart): Erkennung, Kürzel-Suche, Einstieg, Hebel-Verlauf. Kurse im Test sind erfunden. */
async function neu0125Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, warte = (ms) => new Promise((r) => setTimeout(r, ms)), nah = (a, b, e = 0.01) => a != null && Math.abs(a - b) <= e;
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; S.einstellungen.eurUsd = { kurs: 1.1, stand: heute() }; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false;
  for (const [x, s] of [["Buy trade DE000TEST001 Open End Turbo auf ANTHROPIC PBC CL. A O.N., quantity: 10", "ANTHROPIC PBC"], ["Buy trade DE000TEST002 Open End Turbo auf NVIDIA CORP.      DL-,001, quantity: 10", "NVIDIA CORP"],
    ["Buy trade DE000TEST003 Open End Turbo auf OHB SE   O.N., quantity: 10", "OHB SE"], ["Turbo auf SPACE EXPL.TECHS. CL.A, quantity: 10", "SPACE EXPL.TECHS"]]) pruefe(basisAusText(x) === s, "Name: " + basisAusText(x) + " statt " + s);
  const tag = (n) => new Date(Date.parse(heute() + "T12:00Z") - n * 864e5), T = 20, ts = [], q = { open: [], high: [], low: [], close: [], volume: [] };
  for (let k = T; k >= 0; k--) { const c = 150 - k; ts.push(Math.floor(+tag(k) / 1000)); q.open.push(c - 1); q.high.push(c + 2); q.low.push(c - 2); q.close.push(c); q.volume.push(100); }
  const reihe = { chart: { result: [{ meta: { regularMarketPrice: 150, currency: "USD", regularMarketTime: ts.at(-1) }, timestamp: ts, indicators: { quote: [q] } }] } };
  const falsch = { chart: { result: [{ meta: { regularMarketPrice: 0.0001, currency: "USD" }, timestamp: [], indicators: { quote: [{}] } }] } };
  window.__zeitraumFn = (t) => t === "ANT" ? reihe : t === "ANTH" ? falsch : null;
  window.__suche = { kurse: {}, yahoo: { "ANTHROPIC PBC": [{ symbol: "ANT", exchange: "NMS", quoteType: "EQUITY" }] }, onvista: { DE000TEST001: [{ isin: "DE000TEST001", name: "OPEN END-TURBO-OPTIONSSCHEIN AUF ANTHROPIC A", entityType: "DERIVATIVE", entitySubType: "KNOCKOUT_CERTIFICATE" }] } };
  // Kauf vor 10 Tagen: Basiswert-Schluss 140, Basispreis 90, Verhältnis 0,1, Devise 1,1 -> Preis (140-90)*0,1/1,1; heute (150-90)*0,1/1,1
  const inst = (mehr) => ({ name: "Long 90 $", isin: "DE000TEST001", art: "Knock-out", kurs: 60 * 0.1 / 1.1, basisName: "ANTHROPIC PBC CL. A O.N", onvistaName: "OPEN END-TURBO-OPTIONSSCHEIN AUF ANTHROPIC A", onvistaTyp: "KNOCKOUT_CERTIFICATE", ...mehr });
  for (const [was, mehr] of [["ohne Angaben", {}], ["falsches Kürzel ohne Kurs", { derivat: { basisTicker: "ANTHROPIC", richtung: "long" } }], ["falsches Kürzel, unmöglicher Kurs", { derivat: { basisTicker: "ANTH", richtung: "long" } }]]) {
    const st = leererGesamtstand(); st.einstellungen = S.einstellungen; st.depots.d1.instrumente = { Z: inst(mehr) };
    st.depots.d1.buchungen = [{ nr: 1, typ: "kauf", datum: tag(10).toISOString().slice(0, 10), instrument: "Z", konto: "K", stueck: 10, kurs: 5 / 1.1, gebuehr: 1 }];
    S = alsGesamtstand(JSON.parse(JSON.stringify(st))); oeffnen("d1"); Object.assign(ui, { derivatAnstoss: {}, tradeVerlauf: {}, tradeStand: {}, tradeLaedt: {}, tradeZ: {}, tradeK: {} });
    const i = D.instrumente.Z; pruefe(istHebelBestand(i), was + ": nicht als Hebelprodukt erkannt");
    ui.detail = "Z"; zeichnen(); pruefe(!document.querySelector('[data-trade-svg="Z"]'), was + ": leeres Gitter ohne Kurse");
    for (let k = 0; k < 40 && !document.querySelector('[data-trade-svg="Z"]'); k++) await warte(100);   // holt alles von selbst, ohne Knopf
    pruefe(i.derivat?.basisTicker === "ANT", was + ": Kürzel " + i.derivat?.basisTicker); pruefe(posName(i) === "ANTHROPIC PBC Long 90 $", was + ": Name " + posName(i));
    const sv = document.querySelector('[data-trade-svg="Z"]'); if (!sv) { f.push(was + ": kein Chart"); continue; }
    const x = tradeDaten(tradePosition("Z"), i, "Z"), h = x.hebel;
    pruefe(nah(h.einstieg, 140) && nah(x.marken[0].v, 140), was + ": Einstieg " + h.einstieg);
    pruefe(nah(h.kauf, 2.8) && nah(h.jetzt, 2.5), was + ": Hebel " + h.kauf + " / " + h.jetzt);
    pruefe(/Einstieg 140/.test(sv.textContent) && /Knock-out 90 ?↓?/.test(sv.textContent) && /Einstieg 2,80×/.test(sv.textContent) && /Jetzt 2,50×/.test(sv.textContent), was + ": Beschriftung " + sv.textContent.replace(/\s+/g, " "));
    pruefe(sv.querySelectorAll(".hebelverlauf polyline").length === 2 && sv.querySelectorAll(".tradekerze").length === T + 1, was + ": Verlauf");
    pruefe(!/NaN|undefined/.test(sv.outerHTML), was + ": NaN im Chart");
    const d = tradeBildDaten("Z"); pruefe(d.titel === posName(i) && d.kacheln.some((k) => k[1] === "2,80× → 2,50×") && /NaN/.test(tradeSvg(d.x, "Z", true)) === false, was + ": Bild " + JSON.stringify(d.kacheln));
    ui.verdeckt = true; S.einstellungen.verstecken = "alles"; zeichnen(); pruefe(!/\d/.test([...document.querySelectorAll('[data-trade-svg="Z"] text:not(.achse)')].map((y) => y.textContent).join("")), was + ": Zahlen trotz Verstecken"); ui.verdeckt = false; S.einstellungen.verstecken = undefined;
  }
  // Short, jenseits des Basispreises, richtiges Kürzel ohne Netz bleibt stehen
  pruefe(nah(hebelBei(80, 100, false), 4) && hebelBei(100, 100, true) === null && hebelBei(90, 100, true) === null, "hebelBei");
  window.__zeitraumFn = () => null; const o = inst({ derivat: { basisTicker: "XYZ", richtung: "long", basisKurs: 150 } }); await derivatAktualisieren(o); pruefe(o.derivat.basisTicker === "XYZ", "Ohne Antwort Kürzel verändert: " + o.derivat.basisTicker);
  // Onvista-Name mit Richtung korrigiert eine nur aus dem eigenen Namen geratene; von Hand Gewähltes bleibt
  const r1 = inst({ name: "Test Turbo Long", onvistaName: "BANK TURBOP O.END TEST 200", derivat: { richtung: "long", richtungAus: "name" } }), r2 = inst({ name: "Test Turbo Long", onvistaName: "BANK TURBOP O.END TEST 200", derivat: { richtung: "long" } });
  await derivatAktualisieren(r1); await derivatAktualisieren(r2); pruefe(r1.derivat.richtung === "short" && r2.derivat.richtung === "long", "Richtung: " + r1.derivat.richtung + " / " + r2.derivat.richtung);
  ui.detail = null; window.__zeitraumFn = undefined; window.__suche = undefined;
  return f;
}
async function neu0123Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, warte = (ms) => new Promise((r) => setTimeout(r, ms));
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false;
  // 0.124: starkes Passwort auf Knopfdruck, 20 Zeichen Mindestlänge (Sicherung und Depot teilen)
  const pwe = new Set(Array.from({ length: 200 }, () => passwortErzeugen())), alleZ = new Set([...pwe].join("").replace(/-/g, ""));
  pruefe(pwe.size === 200 && [...pwe].every((p) => /^([a-hjkmnp-z2-9]{4}-){7}[a-hjkmnp-z2-9]{4}$/.test(p) && passwortStark(p)) && alleZ.size === 31, "Passwort erzeugen: " + [...pwe][0] + " " + alleZ.size);
  for (const [name, zeigen, nr] of [["Sicherung", () => zeige("sicherheit"), "#pw-form"], ["Teilen", () => { ui.seite = "positionen"; zeichnen(); const d = document.createElement("div"); d.innerHTML = depotTeilenKarte("d1"); document.querySelector("#inhalt").append(d); }, "#depot-teilen-form"]]) {
    zeigen(); const fo = document.querySelector(nr); if (!fo) { f.push(name + ": Formular fehlt"); continue; }
    const e1 = fo.querySelector('[name="pw1"],[name="pw"]'), e2 = fo.querySelector('[name="pw2"]'), hin = fo.querySelector("[data-pw-hinweis]");
    pruefe(e1.minLength === 20 && e1.type === "password" && hin.hidden, name + ": Ausgangslage"); fo.querySelector("[data-pw-neu]").click();
    pruefe(e1.value.length === 39 && e1.value === e2.value && e1.type === "text" && !hin.hidden, name + ": Knopf füllt nicht beide Felder");
  }
  const TRT = "Buy trade DE000TURB0B5 Open End Turbo auf SPACE EXPL.TECHS. CL.A, quantity: 10";
  pruefe(basisAusText(TRT) === "SPACE EXPL.TECHS", "TR-Text: " + basisAusText(TRT));
  pruefe(nameAusgeschrieben("SPACE EXPL.TECHS") === "SPACE Exploration Technologies" && nameAusgeschrieben("Apple Inc") === "Apple Inc", "Ausgeschrieben: " + nameAusgeschrieben("SPACE EXPL.TECHS"));
  // Gespeicherter Altbestand wird beim Laden repariert
  const alt = leererGesamtstand(); alt.depots.d1.instrumente.X = { name: "Long 48,85 $", art: "Knock-out", basisName: "SPACE EXPL.TECHS. CL.A, quantity", derivat: { basisName: "SPACE EXPL.TECHS. CL.A, quantity" } };
  const neu = alsGesamtstand(JSON.parse(JSON.stringify(alt))).depots.d1.instrumente.X;
  pruefe(neu.basisName === "SPACE EXPL.TECHS" && neu.derivat.basisName === "SPACE EXPL.TECHS" && posName(neu) === "SPACE EXPL.TECHS Long 48,85 $", "Reparatur: " + JSON.stringify(neu));
  window.__schluessel = { finnhub: "x", twelvedata: "x", openrouter: "x" };
  const SP = [{ symbol: "SSPCX=F", exchange: "CME", quoteType: "FUTURE" }, { symbol: "SPCX", exchange: "NMS", quoteType: "EQUITY", longname: "Space <b>Exploration</b>" }, { symbol: "SPX.DE", exchange: "GER", quoteType: "EQUITY" }];
  window.__suche = { kurse: {}, onvista: {}, yahoo: { "SPACE Exploration Technologies": SP.slice(1), Testfirma: SP } };
  // 1) „Daten holen“ findet das Kürzel über den ausgeschriebenen Namen
  const d = { basisName: "SPACE EXPL.TECHS", waehrung: "USD" }; pruefe(await basisTickerSuchen(d, {}) === "SPCX", "Automatik: " + await basisTickerSuchen(d, {}));
  // 2) Karte ohne Kürzel: suchen, antippen, Dienste da
  D.instrumente = { H: { name: "Long 48,85 $", isin: "", art: "Knock-out", ticker: "Spacex", kurs: 9.72, derivat: { richtung: "long", basisName: "Unbekannt", basispreis: 48.85 } }, E: { name: "Test Europa", art: "Aktie", ticker: "TEUR.DE", kurs: 10 } };
  D.buchungen = ["H", "E"].map((i, n) => ({ nr: n + 1, typ: "kauf", datum: "2026-12-04", instrument: i, konto: "K", stueck: 10, kurs: 8.5, gebuehr: 1 }));
  for (const [id, ziel] of [["H", () => D.instrumente.H.derivat.basisTicker], ["E", () => D.instrumente.E.datenTicker]]) {
    ui.detail = id; ui.datenKuerzel = null; zeichnen(); const karte = () => document.querySelector("#daten-karte"), feld = karte()?.querySelector("[data-kuerzel-feld]");
    if (!feld) { f.push(id + ": Kürzel-Feld fehlt"); continue; }
    pruefe(!karte().querySelector("[data-daten-holen]"), id + ": Dienste ohne Kürzel");
    feld.value = "Nixda"; karte().querySelector("[data-kuerzel-suchen]").click(); await warte(400); pruefe(/Nichts an einer US-Börse/.test(karte().textContent), id + ": kein Hinweis ohne Treffer");
    karte().querySelector("[data-kuerzel-feld]").value = "Testfirma"; karte().querySelector("[data-kuerzel-suchen]").click(); await warte(400);
    const k = karte().querySelectorAll("[data-kuerzel-nehmen]"); pruefe(k.length === 1 && !k[0].querySelector("b b"), id + ": Treffer " + k.length); k[0]?.click(); await warte(900);
    pruefe(ziel() === "SPCX" && karte().querySelectorAll("[data-daten-holen]").length === 4, id + ": nach der Wahl " + ziel() + " " + karte().textContent.slice(0, 200));
  }
  pruefe(D.instrumente.E.ticker === "TEUR.DE" && !D.instrumente.E.usTicker, "Kurs-Ticker verändert");
  // 3) Schlüssel-Seite: Daten oben, KI unten zugeklappt, nur ein Anbieter
  ui.detail = null; ui.seite = "schluessel"; zeichnen(); const form = () => [...document.querySelectorAll("[data-schluessel-form]")].map((x) => x.dataset.schluesselForm).join(",");
  pruefe(form() === "finnhub,alphavantage,twelvedata,fmp,openrouter" && !document.querySelector("#ki-schluessel").open, "Schlüssel-Seite: " + form());
  document.querySelector("#ki-schluessel").open = true; await warte(50); const w = document.querySelector("#ki-anbieter"); w.value = "google"; w.dispatchEvent(new Event("change", { bubbles: true })); await warte(50);
  pruefe(/fmp,google$/.test(form()) && document.querySelector("#ki-schluessel").open && kiAnbieter() === "google", "Anbieter-Wahl: " + form());
  // 3b) Screenshot-Bestand: drei Nachkommastellen (erfundene Zahlen im Kraken-Muster, deutsch und englisch)
  const de = "Guthaben · 4 Wallets\nEuro · 20,0 %\n5,00 EUR 5,00 EUR\nOndo · 8,1 % 0,8 EUR\n4,123 ONDO -0,20 EUR (-20,00 %)\nHedera · 6,8 % 0,625 EUR\n12,345 HBAR -0,63 EUR (-50,00 %)\nTRON · 12,3 % 1.234,50 EUR\n4.567,5 TRX -10,00 EUR (-11,73 %)";
  const en = de.replace(/[.,]/g, (c) => c === "," ? "." : ",");
  for (const [n2, tx] of [["de", de], ["en", en]]) { const e = screenshotBestand(tx, { name: "Screenshot_20261216-040000.png" }), g = (c) => e?.buchungen.find((b) => b.isin === c || b.name === c), o = g("ONDO"), h = g("HBAR"), tr = g("TRX");
    pruefe(o?.stueck === 4.123 && Math.abs(o.einstand - 1) < 1e-9 && h?.stueck === 12.345 && Math.abs(h.einstand - 1.25) < 1e-9 && tr?.stueck === 4567.5 && Math.abs(tr.einstand - 1234.5 / 0.8827) < 1e-6, `Screenshot ${n2}: ` + JSON.stringify(e?.buchungen.map((b) => [b.isin, b.stueck, b.einstand]))); }
  const sch = leererGesamtstand(); sch.depots.d1.instrumente = { ONDO: { name: "Ondo", art: "Krypto", kurs: 0.2 }, GUT: { name: "Viel", art: "Krypto", kurs: 0.0002 } };
  sch.depots.d1.buchungen = [["ONDO", 4123], ["GUT", 4123]].map(([c, st], n) => ({ nr: n + 1, typ: "einbuchung", datum: "2026-12-14", instrument: c, konto: "K", stueck: st, kurs: 1 / st, ref: "scrb:start:" + c, notiz: "Bestand laut Screenshot (Wert 0,82 €, G/V -20 % → Einstand 1,00 €)" }));
  const rp = alsGesamtstand(alsGesamtstand(JSON.parse(JSON.stringify(sch)))).depots.d1.buchungen;
  pruefe(rp[0].stueck === 4.123 && Math.abs(rp[0].stueck * rp[0].kurs - 1) < 1e-9 && rp[1].stueck === 4123, "Screenshot-Reparatur: " + JSON.stringify(rp.map((b) => [b.stueck, b.kurs])));
  // 3c) Zahlen überall: einzelne Werte, CSV (eigene Zuordnung, deutsch/englisch), Order-Screenshot, Warnungen
  const zt = [["1.234,50", 1234.5], ["1,234.50", 1234.5], ["1,234,567", 1234567], ["1.234.567", 1234567], ["2,125", 2.125], ["0.044", 0.044], ["1'234.50", 1234.5], ["−12,5 €", -12.5], ["1.076", 1076], ["5164.76", 5164.76]];
  pruefe(zt.every(([a, b]) => zahl(a) === b), "zahl(): " + zt.map(([a]) => a + "→" + zahl(a)).join(" | "));
  pruefe(zahlPunkt("2.125") === 2.125 && zahlPunkt("1,234.50") === 1234.5 && zahlPunkt("1.234.567") === 1234567, "zahlPunkt()");
  const csvT = (st, ku, be) => { const kopf = ["Datum", "Typ", "Name", "Anzahl", "Kurs", "Betrag"], daten = st.map((s, n) => ({ Datum: "2026-12-0" + (n + 1), Typ: "Kauf", Name: "Coin " + n, Anzahl: s, Kurs: ku[n], Betrag: be[n] }));
    const z = zuordnungRaten(kopf, daten); return zuordnungAnwenden({ kopf, daten, dateiname: "x.csv" }, z).buchungen.map((b) => [b.stueck, b.kurs]); };
  const c1 = csvT(["2.125", "17.625"], ["0.25", "1,234.50"], ["-0.76", "-14,016.51"]), c2 = csvT(["2,125", "1.500"], ["0,25", "1.234,50"], ["-0,76", "-1.851.750,00"]), c3 = csvT(["1.2e-7"], ["100.5"], ["-0.01"]);
  pruefe(JSON.stringify(c1) === "[[2.125,0.25],[17.625,1234.5]]" && JSON.stringify(c2) === "[[2.125,0.25],[1500,1234.5]]" && c3[0][0] === 1.2e-7, "CSV Komma/Punkt: " + JSON.stringify([c1, c2, c3]));
  const or = (tx) => screenshotErkennen(tx, { name: "Screenshot_20261216-040000.png" }).buchungen[0];
  const o1 = or("Bitvavo\nKauf\nName Ondo\nAnzahl 2.125\nPreis €0.25\nGesamt €0.76\nDatum 12.12.2026"), o2 = or("Bitvavo\nKauf\nName Ondo\nAnzahl 2,125\nPreis 0,25 €\nGesamt 0,76 €\nDatum 12.12.2026");
  pruefe([o1, o2].every((b) => b.stueck === 2.125 && b.kurs === 0.25), "Order-Screenshot: " + JSON.stringify([o1.stueck, o1.kurs, o2.stueck, o2.kurs]));
  pruefe(/stueck-hinweis/.test(stueckHinweis([{ name: "X", stueck: 2125, einstand: 1, wert: 580 }])) && !stueckHinweis([{ name: "X", stueck: 2125, einstand: 1, wert: 5 }]), "Stückzahl-Hinweis");
  // 4) Zeitachse: Beschriftungen überlappen nicht (Breite grob 4,6 je Zeichen bei Schrift 8)
  const pk = Array.from({ length: 88 }, (_, n) => { const c = 120 + n % 7; return [new Date(Date.UTC(2026, 10, 16, 9) + n * 8 * 36e5).toISOString().slice(0, 16), c, c - 1, c + 2, c - 2, 5, 0]; });
  const b = document.createElement("div"); b.innerHTML = tradeSvg({ ...tradeDaten(positionen().liste.find((x) => x.id === "E"), D.instrumente.E, "E"), pk, kerze: "4h" }, "E", true); document.body.append(b);
  const bx = [...b.querySelectorAll("text.achse")].map((x) => x.getBBox()); b.remove();
  pruefe(bx.length >= 3 && bx.every((x, n) => !n || x.x >= bx[n - 1].x + bx[n - 1].width) && bx[0].x >= -0.5, "Zeitachse: " + bx.map((x) => x.x.toFixed(0) + "+" + x.width.toFixed(0)));
  pruefe(!/eigene Marken/.test(String(tradeBild) + tradeText("E")), "Zusatz „eigene Marken“ noch da");
  return f;
}
async function neu0122Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, warte = (ms) => new Promise((r) => setTimeout(r, ms)), teil = (n, o, s = 200) => ({ teile: { [n]: { status: s, roh: typeof o === "string" ? o : JSON.stringify(o) } } });
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false;
  const plus = (n) => new Date(Date.parse(heute()) + n * 864e5).toISOString().slice(0, 10), T1 = plus(5);
  D.instrumente = { A: { name: "Test Alpha", art: "Aktie", ticker: "TALF", waehrung: "USD", kurs: 100, termine: { earnings: [T1], earningsZeit: {}, stand: heute() } }, B: { name: "Test Klasse", art: "Aktie", ticker: "TKL-B", kurs: 10 },
    E: { name: "Test Europa", art: "Aktie", ticker: "TEUR.DE", kurs: 10 }, K: { name: "Test Coin", art: "Krypto", ticker: "BTC-USD", kurs: 10 } };
  D.buchungen = ["A", "B", "E", "K"].map((i, n) => ({ nr: n + 1, typ: "kauf", datum: "2026-08-03", instrument: i, konto: "K", stueck: 10, kurs: 90, gebuehr: 0 }));
  window.__schluessel = {}; pruefe(datenKarte("A", D.instrumente.A) === "", "Karte ohne Schlüssel sichtbar");
  window.__schluessel = { finnhub: "x", twelvedata: "x", fmp: "x", alphavantage: "x", openrouter: "x" };
  if (!schluesselEnde("finnhub")) return ["Attrappe: Schlüssel fehlen"];
  pruefe(datenSymbol(D.instrumente.B) === "TKL.B" && datenSymbol(D.instrumente.B, "fmp") === "TKL-B" && datenSymbol(D.instrumente.E) === null && datenSymbol(D.instrumente.K) === null, "Kürzel: " + [datenSymbol(D.instrumente.B), datenSymbol(D.instrumente.B, "fmp"), datenSymbol(D.instrumente.E)]);
  pruefe(/Es fehlt das US-Börsenkürzel/.test(datenKarte("E", D.instrumente.E)) && datenKarte("K", D.instrumente.K) === "", "Karte Europa/Krypto");
  // Antworten lesen
  const zeile = (e, n) => e.zeilen?.find((z) => z[0] === n)?.[1];
  const k = datenLesen("twelvedata", "kurs", teil("kurs", { symbol: "TALF", currency: "USD", datetime: "2026-12-15", close: "190", percent_change: "1.234", fifty_two_week: { low: "160", high: "200" } }));
  pruefe(/190/.test(zeile(k, "Kurs")) && /[−-]5[,.]0/.test(zeile(k, "52-Wochen-Hoch")) && /18[,.]75/.test(zeile(k, "52-Wochen-Tief")), "Kurs: " + JSON.stringify(k));
  const av = datenLesen("alphavantage", "kennzahlen", teil("kennzahlen", { Currency: "USD", PERatio: "21.5", ProfitMargin: "0.253", Beta: "None", AnalystTargetPrice: "-" }));
  pruefe(/21[,.]5/.test(zeile(av, "KGV")) && /25[,.]3/.test(zeile(av, "Nettomarge")) && !zeile(av, "Beta") && !zeile(av, "Kursziel der Analysten"), "Alpha Vantage: " + JSON.stringify(av));
  const fm = datenLesen("fmp", "bilanz", { teile: { guv: { status: 200, roh: JSON.stringify([{ date: "2024-12-31", revenue: 100e9, netIncome: 10e9 }, { date: "2025-12-31", revenue: 110e9, netIncome: -2e9, reportedCurrency: "USD" }]) }, bilanz: { status: 402, roh: "Premium" } } });
  pruefe(fm.zeilen?.[0][0].includes(datum("2025-12-31")) && /110.*10[,.]0/.test(fm.zeilen[0][1]) && !zeile(fm, "Schulden"), "FMP: " + JSON.stringify(fm));
  for (const [x, muster] of [[teil("a", { error: "Invalid API key" }, 401), /ungültig/], [teil("a", { code: 429, status: "error", message: "run out of API credits" }), /Kontingent/], [teil("a", { Information: "standard API rate limit is 25 requests per day" }), /Kontingent/], [teil("a", "Premium Query Parameter", 402), /Gratis-Plan/],
    [teil("a", { code: 401, status: "error", message: "apikey parameter is incorrect" }), /ungültig/], [teil("a", "<html>", 200), /nicht lesbar/], [null, /Internetverbindung/], [{ error: { message: "Internet ist in der App ausgeschaltet" } }, /ausgeschaltet/], [teil("kennzahlen", {}), /liefert zu diesem Wert nichts/]])
    pruefe(muster.test(datenLesen("alphavantage", "kennzahlen", x).fehler || ""), "Fehlertext " + muster + ": " + JSON.stringify(datenLesen("alphavantage", "kennzahlen", x)));
  // Knopf -> Abruf -> Anzeige, Finnhub füllt die Uhrzeit
  window.__daten = { "finnhub:termine": teil("termine", { earningsCalendar: [{ date: T1, hour: "amc", epsEstimate: 1.5, revenueEstimate: 2.5e9 }, { date: "kaputt" }] }), "finnhub:news": teil("news", [{ headline: "<b>Böse</b>", url: "https://example.com/a", source: "Q", datetime: 1765800000 }, { headline: "x", url: "javascript:alert(1)" }]) };
  pruefe(earningsZeitText(D.instrumente.A.termine, T1) === "Uhrzeit offen", "vorher Uhrzeit offen"); window.__aufrufe = [];
  ui.detail = "A"; zeichnen(); document.querySelector('[data-daten-holen="finnhub|termine"]')?.click(); await warte(400); document.querySelector('[data-daten-holen="finnhub|news"]')?.click(); await warte(400);
  pruefe(window.__aufrufe.includes("datenAbruf:finnhub:termine:TALF") && earningsZeitText(D.instrumente.A.termine, T1) === "nachbörslich", "Finnhub-Uhrzeit: " + earningsZeitText(D.instrumente.A.termine, T1) + " " + window.__aufrufe.filter((x) => /daten/.test(x)));
  const karte = document.querySelector("#daten-karte"); pruefe(karte && /nachbörslich|after the market/.test(karte.textContent) && karte.querySelectorAll("a").length === 1 && !karte.querySelector("a b"), "Karte: " + karte?.textContent.slice(0, 300));
  // KI-Linien: prüfen, zeichnen, übernehmen, entfernen
  const pk = Array.from({ length: 130 }, (_, n) => { const c = 100 + 10 * Math.sin(n / 8); return [new Date(Date.parse(heute()) - (130 - n) * 864e5).toISOString().slice(0, 10), c, c - 0.5, c + 1, c - 1, 10, 0]; });
  const x0 = { pk, jetzt: 100, q: { ticker: "TALF", einheit: "USD", f: 1 } };
  const gut = JSON.stringify({ linien: [{ art: "unterstuetzung", kurs: 109, grund: "<img src=x>" + "a".repeat(300) }, { art: "widerstand", kurs: 91 }, { art: "marke", kurs: 100 }, { art: "marke", kurs: 5000 }, { art: "marke", kurs: "95" }, { art: "marke", kurs: 109.01 }], fazit: "Seitwärts" });
  const kl = kiLinienLesen("Klar:\n```json\n" + gut + "\n```", x0);
  pruefe(kl?.linien.map((l) => l.art + l.kurs).join() === "widerstand109,marke100,unterstuetzung91" && kl.linien[0].grund.length === 140, "KI-Prüfung: " + JSON.stringify(kl?.linien.map((l) => l.art + l.kurs)));
  pruefe(kiLinienLesen("leider nein", x0) === null && kiLinienLesen('{"linien":[]}', x0) === null, "KI ohne Marken");
  const text = kiChartText({ name: "Geheim GmbH" }, x0); pruefe(text.split("\n").filter((z) => /^\d{4}-/.test(z)).length === 120 && !/Geheim|Stück/.test(text), "KI-Text");
  S.einstellungen.ki = false; pruefe(kiChartKarte(D.instrumente.A, x0, "A", String) === "", "KI-Knopf trotz KI aus");
  S.einstellungen.ki = true; if (!EIN().ki) f.push("KI-Schalter heißt anders");
  D.instrumente.A.kiLinien = { ...kl, ticker: "TALF", einheit: "USD", modell: "test/modell", stand: new Date().toISOString() };
  const svg = document.createElement("div"); svg.innerHTML = `<svg>${kiLinienSvg(kiLinienFuer(D.instrumente.A, x0), { y: (v) => 200 - v, x1: 300, lo: 95, hi: 115, kurs: String })}</svg>`;
  pruefe(svg.querySelectorAll(".ki-linie").length === 2, "KI-Linien im Bild: " + svg.querySelectorAll(".ki-linie").length); pruefe(kiLinienFuer(D.instrumente.A, { q: { ticker: "X", einheit: "USD" } }) === null, "KI-Linien bei falschem Wert");
  const kb = document.createElement("div"); kb.innerHTML = kiChartKarte(D.instrumente.A, x0, "A", String); pruefe(kb.querySelectorAll("[data-ki-linie]").length === 3 && !kb.querySelector("img"), "KI-Tabelle");
  document.body.append(kb); kb.querySelector("[data-ki-linie]").click(); pruefe(ui.tradeTipp?.id === "A" && ui.tradeTipp.kurs === 109, "übernehmen: " + JSON.stringify(ui.tradeTipp)); kb.querySelector("[data-ki-chart-weg]").click(); pruefe(!D.instrumente.A.kiLinien, "entfernen"); kb.remove(); ui.tradeTipp = null;
  // ganzer Ablauf über die Brücke
  const a = kiAnbieter(); kiEinst().kiModellJe[a] = "test/modell";
  if (kiModell(a)) { const q = tradeQuelle(D.instrumente.A), z = tradeZeitraum("A", "2026-08-03"); ui.tradeVerlauf = { [tradeSchluessel(q.ticker, z, "1d")]: pk }; ui.tradeStand = { [tradeSchluessel(q.ticker, z, "1d")]: Date.now() };
    const xe = tradeDaten(positionen().liste.find((p) => p.id === "A"), D.instrumente.A, "A"), mitte = rund(xe.pk.at(-1)[1], 2);
    window.__kiAntwort = { choices: [{ message: { content: JSON.stringify({ linien: [{ art: "marke", kurs: mitte, grund: "Mitte" }], fazit: "ok" }) } }], content: [{ type: "text", text: JSON.stringify({ linien: [{ art: "marke", kurs: mitte }] }) }] };
    await kiChartZeichnen("A"); pruefe(D.instrumente.A.kiLinien?.linien.length === 1 && document.querySelector("#inhalt .ki-linie") && !/"90"|;90;|Stück: /.test(window.__kiKoerper || ""), "KI-Ablauf: " + JSON.stringify(D.instrumente.A.kiLinien || null)); }
  else f.push("KI-Modell im Test nicht gesetzt");
  ui.verdeckt = false;
  if (typeof trKern === "function") { const sammeln = (h) => { const b = document.createElement("div"); b.innerHTML = h; const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), aus = []; while (w.nextNode()) { const n = w.currentNode, t = n.textContent.trim(); if (/[A-Za-zÄÖÜäöü]{3}/.test(t) && !n.parentElement.closest("[data-kein-tr]")) aus.push(t); } return aus; };
    const st = { stand: new Date().toISOString() }, texte = [k, av, fm, ...Object.values(D.instrumente.A.dienste || {})].flatMap((e) => sammeln(datenErgebnis({ ...st, ...e }))).concat(sammeln(datenKarte("A", D.instrumente.A)), sammeln(datenKarte("E", D.instrumente.E)), sammeln(kiChartKarte(D.instrumente.A, x0, "A", () => "1")), sammeln(schluesselSeite()),
      ["Keine Antwort – bitte Internetverbindung prüfen.", "Das Gratis-Kontingent ist aufgebraucht – bitte später noch einmal.", "Dieser Wert oder diese Abfrage ist im Gratis-Plan des Dienstes nicht enthalten.", "Kurse sind ausgeblendet.", "vorbörslich", "während der Börsenzeit", ...(WAS_NEU["0.122"] || ["WAS_NEU fehlt"]), ...(WAS_NEU_KURZ["0.122"] || ["KURZ fehlt"])]);
    for (const t of new Set(texte)) if (!/^(· )?[\d.,:\s·]*$/.test(t) && !DIENSTE_NAMEN_TEST.test(t) && trKern(t, "en") == null) f.push("Englisch fehlt: " + t.slice(0, 120)); }
  ui.detail = null; ui.tradeVerlauf = {}; ui.tradeStand = {}; window.__daten = null; window.__kiAntwort = null;
  return f;
}
const DIENSTE_NAMEN_TEST = /^(OpenRouter|Claude|ChatGPT|Google|Gemini|Finnhub|Alpha Vantage|Twelve Data|Financial Modeling Prep|FMP|Beta|EV\/EBITDA|Bitpanda|Kraken|Hyperliquid|Bitunix|Binance|Bitvavo|Bybit|OKX|Bitget|Coinbase|Anthropic|OpenAI|USD|·.*)\b.*$/;
// 0.121: Gesamtrisiko, automatische Linien, Doppel-Top/-Boden, Liquidationszonen, Kerzen-Leiste im Hebel-Rechner und in Notizen.
// Sollwerte (Python/Decimal): 1200−10·110·0,99 = 111 · 250−100·1,5·0,99 = 101,5 · zusammen 212,5 = 13,955 % von 1522,75 · gegen Einstand 89−51,5 = 37,5
// Liquidation BTC 50.000, 10×, 1,25 % + 0,045 %: Long 45.613,19 · Short 54.274,64
async function neu0121Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); }, nah = (a, b, e = 0.01) => Math.abs(a - b) < e;
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; S.einstellungen.nachkaufGebuehr = "1"; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false;
  const der = (richtung, k) => ({ richtung, basispreis: k, ko: k, basisKurs: 125, fx: 1, bv: 0.1, basisTicker: "TUND", basisWaehrung: "USD" });
  D.instrumente = { A: { name: "Test Alpha", art: "Aktie", kurs: 120, ausstieg: [{ id: "1", art: "stop", kurs: 90 }, { id: "2", art: "stop", kurs: 110 }, { id: "3", art: "ziel", kurs: 150 }] },
    S: { name: "Test Short", art: "Knock-out", kurs: 2.5, derivat: der("short", 150), ausstieg: [{ id: "4", art: "stop", kurs: 140 }, { id: "5", art: "stop", kurs: 135 }] },
    L: { name: "Test Long", art: "Knock-out", kurs: 4.55, derivat: der("long", 100) }, N: { name: "Test Ohne", art: "Aktie", kurs: 10 } };
  D.buchungen = [["A", 10, 100], ["S", 100, 2], ["L", 5, 4], ["N", 5, 8]].map(([i, st, k], n) => ({ nr: n + 1, typ: "kauf", datum: "2026-08-03", instrument: i, konto: "K", stueck: st, kurs: k, gebuehr: 0 }));
  let g = gesamtRisiko([S.aktiv]);
  pruefe(nah(g.depot, 1522.75) && nah(g.vStop, 212.5) && nah(g.gvStop, 37.5) && nah(g.vHebel, 22.75) && nah(g.wOhne, 50), "Gesamtrisiko: " + JSON.stringify([g.depot, g.vStop, g.gvStop, g.vHebel, g.wOhne]));
  pruefe(g.stop.map((x) => x.stop).join() === "110,135", "Stop-Auswahl: " + g.stop.map((x) => x.stop).join());
  ui.detail = null; ui.formular = null; ui.seite = "uebersicht"; zeichnen();
  let k = document.querySelector("#inhalt .gesamt-risiko"); pruefe(k && /212,50/.test(k.textContent) && /13,9[56]\s%/.test(k.textContent) && k.querySelectorAll("[data-position]").length === 4, "Risikokarte: " + k?.textContent);
  D.instrumente.A.ausstieg = [{ id: "1", art: "stop", kurs: 125 }]; D.instrumente.S.ausstieg = [{ id: "4", art: "stop", kurs: 155 }]; g = gesamtRisiko([S.aktiv]);
  pruefe(g.stop.find((x) => x.id === "A").durch && g.stop.find((x) => x.id === "A").verlust === 0 && g.stop.find((x) => x.id === "S").ko && nah(g.vStop, 250), "Stop durch / hinter KO: " + JSON.stringify(g.stop));
  ui.verdeckt = true; zeichnen(); k = document.querySelector("#inhalt .gesamt-risiko"); pruefe(k && !/250,00|1\.200/.test(k.textContent), "Beträge aus: " + k?.textContent); ui.verdeckt = false;
  D.instrumente.A.ausstieg = []; D.instrumente.S.ausstieg = []; zeichnen(); pruefe(/Noch kein Stop gesetzt/.test(document.querySelector("#inhalt .gesamt-risiko")?.textContent || ""), "Karte ohne Stops");
  // Kerzen aus Eckpunkten: je Schritt eine Kerze, Docht ±0,5
  const bau = (ecken) => { const aus = []; let t = Date.parse("2026-06-01"); for (let e = 1; e < ecken.length; e++) { const [a, b] = [ecken[e - 1], ecken[e]]; for (let s = 0; s < 10; s++) { const o = a + (b - a) * s / 10, c = a + (b - a) * (s + 1) / 10; aus.push([new Date(t).toISOString().slice(0, 10), c, o, Math.max(o, c) + 0.5, Math.min(o, c) - 0.5, 100]); t += 864e5; } } return aus; };
  const top = bau([100, 120, 110, 120, 112]), topJa = bau([100, 120, 110, 120, 106]), boden = bau([120, 100, 110, 100, 114]), gerade = bau([100, 110, 120, 130, 140]), neu = bau([100, 120, 110, 120, 116, 128]);
  const m = kerzenMarken(top); pruefe(m?.muster?.art === "top" && !m.muster.bestaetigt && nah(m.muster.ka, 120.5) && nah(m.muster.nacken, 109.5), "Doppel-Top: " + JSON.stringify(m?.muster));
  pruefe(m.ueber.length === 1 && m.ueber[0].mal === 2 && nah(m.ueber[0].kurs, 120.5), "Widerstand: " + JSON.stringify(m.ueber));
  pruefe(kerzenMarken(topJa)?.muster?.bestaetigt === true, "Doppel-Top nicht bestätigt");
  const wieder = bau([100, 120, 110, 120, 106, 114]), mw = kerzenMarken(wieder); pruefe(mw?.muster?.bestaetigt && mw.muster.zurueck && !kerzenMarken(topJa).muster.zurueck, "zurück über der Nackenlinie: " + JSON.stringify(mw?.muster));
  const mb = kerzenMarken(boden); pruefe(mb?.muster?.art === "boden" && mb.muster.bestaetigt && nah(mb.muster.nacken, 110.5) && nah(mb.muster.kb, 99.5) && mb.unter.some((z) => nah(z.kurs, 99.5)), "Doppel-Boden: " + JSON.stringify(mb));
  pruefe(kerzenMarken(gerade)?.muster === null && !kerzenMarken(gerade).unter.length, "Muster ohne Grund"); pruefe(kerzenMarken(neu)?.muster === null, "neues Hoch muss Doppel-Top aufheben"); pruefe(kerzenMarken(top.slice(0, 20)) === null, "zu wenige Kerzen");
  // Hebel-Rechner: Zonen im Chart, Schalter, Liquidation
  ui.seite = "rechner"; ui.rechnerOffen = true; ui.hebelVerlauf = { "BTC-USD|6m": top.map((p) => [p[0], ...p.slice(1, 5).map((v) => v * 400), 5]) }; ui.hebelStand = { "BTC-USD|6m": Date.now() };
  ui.rechner = { broker: "hyperliquid", richtung: "long", einstieg: "50000", hebel: "10", einsatz: "100", basis: "frei", kursJetzt: 50000, basisFrei: { name: "Bitcoin USD", symbol: "BTC-USD", punkte: [["2026-06-01", 40000], ["2026-06-08", 41000]] } };
  const box = document.createElement("div"), male = () => { box.innerHTML = hebelErgebnis(); return box; };
  male(); pruefe(box.querySelectorAll(".auto-zone").length >= 1 && box.querySelector('.auto-muster[data-art="top"]') && /Doppel-Top/.test(box.textContent), "Rechner-Chart ohne Linien");
  const x = hebelRechnen(ui.rechner), l = liqZonen(x, ui.rechner), z10 = l?.zeilen.find((q) => q.H === 10);
  pruefe(l && l.zeilen.at(-1).H === 40 && nah(z10.long, 45613.19) && nah(z10.short, 54274.64) && nah(z10.long, x.ko, 1e-6), "Liquidation: " + JSON.stringify([l?.zeilen, x.ko]));
  pruefe(!box.querySelector(".liq-linie"), "Liquidation ungefragt im Chart"); ui.rechner.liqChart = true; pruefe(male().querySelectorAll(".liq-linie").length >= 2, "Liquidationslinien fehlen");
  pruefe(liqZonen(hebelRechnen({ ...ui.rechner, broker: "zertifikat" }), { ...ui.rechner, broker: "zertifikat" }) === null, "Liquidation beim Zertifikat");
  // Bitunix bis 200× (Soll aus Python): BTC 200× long/short, SOL 100× long, je Einstieg 50.000
  const bx = { ...ui.rechner, broker: "bitunix", hebel: "200", liqChart: false }, hb = hebelRechnen(bx), hs = hebelRechnen({ ...bx, richtung: "short" }), sol = { ...bx, hebel: "100", basisFrei: { ...bx.basisFrei, name: "Solana USD", symbol: "SOL-USD" } };
  pruefe(nah(hb.ko, 49959.8555) && nah(hs.ko, 50039.8565) && !hb.hebelZuHoch, "Bitunix 200×: " + [hb.ko, hs.ko, hb.hebelZuHoch]);
  pruefe(nah(hebelRechnen(sol).ko, 49808.9300) && hebelRechnen({ ...sol, hebel: "150" }).hebelZuHoch === 100, "Bitunix SOL: " + hebelRechnen(sol).ko);
  pruefe(hebelReglerMax(bx) === 200 && hebelReglerMax(sol) === 100 && hebelReglerMax({ broker: "kraken" }) === 10 && liqZonen(hb, bx).zeilen.at(-1).H === 200, "Regler: " + [hebelReglerMax(bx), hebelReglerMax(sol)]);
  const leerB = hebelRechnen({ broker: "bitunix", einstieg: "100", hebel: "200" }); pruefe(leerB.ko === 100 && nah(hebelRechnen({ ...bx, wartung: "0,1" }).wartung, 0.1), "Bitunix eigene Marge / ohne Coin: " + leerB.ko);
  S.einstellungen.chartZonen = false; pruefe(!male().querySelector(".auto-zone,.auto-muster,.auto-text"), "Schalter aus wirkt nicht"); S.einstellungen.chartZonen = true;
  // Kerzen-Leiste: 15m nimmt die letzten 120 Kerzen
  const t0 = Math.floor(Date.now() / 1000) - 300 * 900; ui.tradeVerlauf = { "BTC-USD|1w|15m": Array.from({ length: 300 }, (_, n) => [new Date((t0 + n * 900) * 1000).toISOString().slice(0, 16), 50000 + n, 49999 + n, 50010 + n, 49990 + n, 1, 0]) }; ui.tradeStand = { "BTC-USD|1w|15m": Date.now() };
  ui.rechner.kerze = "15m"; male(); const hk = hebelKurse(ui.rechner, hebelBasis(ui.rechner));
  pruefe(hk.punkte.length === 120 && hk.punkte.at(-1)[1] === 50299 && /15-Min\.-Kerzen, 120 Kurse/.test(box.textContent) && box.querySelector(".hebelchart").dataset.kerzen === "1", "15m im Rechner: " + hk.punkte.length + " " + box.textContent.slice(0, 300));
  pruefe(!APP || (box.querySelectorAll("[data-hebel-kerze]").length === 4 && !box.querySelector("[data-hebel-zeitraum]")), "Kerzen-Leiste im Rechner");
  // Notiz: Wahl ändert nur die Ansicht, Getipptes bleibt
  const r0 = { ...ui.rechner, kerze: "1d" }; delete r0.liqChart; S.notizen = [{ id: "n1", datum: new Date().toISOString(), titel: "T", text: "x", bezug: "", rechner: r0 }]; const vorher = JSON.stringify(S.notizen);
  ui.seite = "notizen"; ui.notiz = { id: "n1" }; zeichnen(); const nf = document.querySelector("#notiz-form"); pruefe(nf?.querySelector(".hebelchart"), "Notiz ohne Chart");
  if (APP && nf) { nf.elements.text.value = "getippt"; nf.querySelector('[data-hebel-kerze="15m"]').click(); const n2 = document.querySelector("#notiz-form");
    pruefe(n2.elements.text.value === "getippt" && /15-Min\.-Kerzen/.test(n2.textContent) && JSON.stringify(S.notizen) === vorher, "Notiz-Kerzen: " + n2.elements.text.value); }
  if (typeof trKern === "function") { ui.notiz = null; ui.rechner.kerze = "1d"; ui.rechner.liqChart = true; D.instrumente.A.ausstieg = [{ id: "1", art: "stop", kurs: 125 }]; D.instrumente.S.ausstieg = [{ id: "4", art: "stop", kurs: 155 }];
    const sammeln = (h) => { const b = document.createElement("div"); b.innerHTML = h; const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), aus = []; while (w.nextNode()) { const n = w.currentNode, t = n.textContent.trim(); if (/[A-Za-zÄÖÜäöü]{3}/.test(t) && !n.parentElement.closest("[data-kein-tr]")) aus.push(t); } return aus; };
    const P1 = kerzenMarken(top), P2 = kerzenMarken(topJa), P3 = kerzenMarken(boden), P4 = { ...P3, muster: { ...P3.muster, bestaetigt: false } };
    ui.rechner = bx; const bt = [hebelRechner(), hebelErgebnis()]; ui.rechner = { ...sol, hebel: "150" }; bt.push(hebelErgebnis()); ui.rechner = { ...bx, basis: "", basisFrei: null, einstieg: "100" }; bt.push(hebelErgebnis()); ui.rechner = { ...bx, broker: "hyperliquid", liqChart: true };
    const texte = [...bt, gesamtRisikoKarte([S.aktiv]), hebelZeitraumKnoepfe(ui.rechner), liqKarte(x, ui.rechner), liqKarte(x, {}), ...[[P1, top], [P2, topJa], [P3, boden], [P4, boden], [mw, wieder], [{ ...P3, muster: { ...P3.muster, zurueck: true } }, boden], [null, top], [kerzenMarken(gerade), gerade]].map(([a, b]) => kerzenMarkenText(a, b, (v) => String(v)))].flatMap(sammeln);
    ui.rechner.kerze = "15m"; texte.push(...sammeln(hebelZeitraumKnoepfe(ui.rechner)), ...sammeln(zeitraumText({ name: "Bitcoin" }, hebelKurse(ui.rechner, hebelBasis(ui.rechner)))));
    texte.push("Kerzen konnten nicht geladen werden – neuer Versuch in 30 Sekunden.", "Für diesen Wert liefert die Kursquelle keine solchen Kerzen.", "Kerzen werden geladen …", "Noch kein Stop gesetzt. Öffne eine Position, tippe bei „📍 Mein Trade“ in den Chart und wähle 🛑 Stop – dann steht hier, was du höchstens verlierst.", "Gezeigt sind die 8 größten.", ...(WAS_NEU["0.121"] || ["WAS_NEU 0.121"]), ...(WAS_NEU_KURZ["0.121"] || ["KURZ 0.121"]));
    for (const t of new Set(texte)) if (!/^(🔎 )?(Bitcoin USD|BTC[-\/][A-Z]{3}|[A-Z]{3,4}|Jul|(Kraken|Hyperliquid|Binance|Bitunix|Bitvavo|Bybit|OKX|Bitget|Coinbase)( · (Perp|Spot))?)$/.test(t) && trKern(t, "en") == null) f.push("Englisch fehlt: " + t); }
  ui.rechner = null; ui.rechnerOffen = false; ui.notiz = null; ui.tradeVerlauf = {}; ui.hebelVerlauf = {}; S.notizen = [];
  return f;
}
// 0.120: Haar in der Suppe + Ausblick (Werte wie Yahoo für Oracle am 15.12.2026), Warnung vor Quartalszahlen.
// Sollwerte (Python): 2,18012/2,30643−1 = −5,48 % · 2,06462/1,79−1 = +15,34 % · 10,89771/11,05881−1 = −1,46 % (kein Haken)
async function neu0120Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); };
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false;
  const h = heute(), plus = (n) => new Date(Date.parse(h) + n * 864e5).toISOString().slice(0, 10), w = (x) => ({ raw: x });
  const q = plus(-15), tr2 = (period, endDate, c, a30, vj, um) => ({ period, endDate, epsTrend: { current: w(c), "30daysAgo": w(a30), epsTrendCurrency: "USD" }, earningsEstimate: { yearAgoEps: w(vj) }, revenueEstimate: { growth: w(um) } });
  D.instrumente = { O: { name: "Test Orakel", art: "Aktie", ticker: "TORA", kurs: 200, waehrung: "USD", termine: { earnings: [], earningsGewesen: [plus(-1)], quartale: [{ quartal: q, eps: 2.04, erwartet: 1.82, ueberraschung: 0.1209 }], finanzen: [], stand: h } },
    K: { name: "Long 100 $", art: "Knock-out", kurs: 4.55, derivat: { richtung: "long", basispreis: 100, ko: 100, basisKurs: 125, fx: 1.1, bv: 0.1, geld: 4.55, basisTicker: "TUND", basisWaehrung: "USD" } },
    W: { name: "Weit Weg AG", art: "Aktie", kurs: 10, termine: { earnings: [plus(8)], quartale: [], finanzen: [] } }, N: { name: "Nah Dran AG", art: "Aktie", kurs: 10, termine: { earnings: [plus(1)], quartale: [], finanzen: [] } } };
  D.buchungen = ["O", "K", "W", "N"].map((i, n) => ({ nr: n + 1, typ: "kauf", datum: "2026-08-03", instrument: i, konto: "K", stueck: 5, kurs: 4, gebuehr: 0 }));
  S.watchlist = [{ id: "u", name: "Test Under", ticker: "TUND", art: "Aktie", termine: { earnings: [plus(3)], quartale: [], finanzen: [] } }];
  const I = D.instrumente.O, e = { did: S.aktiv, iid: "O", datum: plus(-1) }, html = () => { const b = document.createElement("div"); ui.earnings = e; b.innerHTML = earningsKarte(); return b; };
  pruefe(earningsHaken(I, earningsErgebnis(I, e.datum)) === null && /einmal „Aktualisieren“/.test(html().textContent), "alter Stand: Hinweis fehlt");
  window.__earnings = { quartale: [{ quarter: { fmt: q }, epsActual: w(2.04), epsEstimate: w(1.82), surprisePercent: w(0.1209) }], mehr: {
    financialData: { revenueGrowth: w(0.376), earningsGrowth: w(-0.249), freeCashflow: w(-48.37e9), financialCurrency: "USD" }, defaultKeyStatistics: { mostRecentQuarter: { fmt: q } },
    earningsTrend: { trend: [tr2("0q", plus(75), 2.06462, 2.02056, 1.79, 0.3836), tr2("+1q", plus(167), 2.18012, 2.30643, 2.11, 0.3547), tr2("0y", plus(167), 8.17949, 8.15047, 7.63, 0.348), tr2("+1y", plus(532), 10.89771, 11.05881, 8.17949, 0.4506), tr2("-1q", q, 9, 1, 1, 1)] } } };
  await zusatzdaten("TORA", [I]);
  const ha = earningsHaken(I, earningsErgebnis(I, e.datum)), au = earningsAusblick(I, earningsErgebnis(I, e.datum)), b = html();
  pruefe(ha?.length === 3 && /Gewinn 24,90 % niedriger/.test(ha[0]) && /Cashflow/.test(ha[1]) && /Quartal bis .* um 5,48 %/.test(ha[2]), "Haken: " + JSON.stringify(ha));
  pruefe(au.length === 4 && au.map((x) => x.art).join("") === "qqyy" && Math.abs(au[0].plusVj - 15.34) < 0.01 && Math.abs(au[3].aend + 1.46) < 0.01, "Ausblick: " + JSON.stringify(au));
  pruefe(b.querySelectorAll(".earn-haken li").length === 3 && /2,06 USD/.test(b.textContent) && /nicht die Prognose der Firma/.test(b.textContent), "Karte: " + b.textContent);
  // verfehlt + Verlust; keine Prozente bei negativer Schätzung; Vorjahr nur beim selben Quartal
  const v = JSON.parse(JSON.stringify(I)); Object.assign(v.termine.quartale[0], { eps: -0.1, erwartet: 0.05 }); v.termine.lage = { quartal: plus(-110), umsatzVj: -0.2, gewinnVj: -0.3, fcf: null }; v.termine.schaetzung = [{ art: "q", bis: plus(75), eps: -0.2, vor30: 0.1, vorjahr: 1 }];
  const hv = earningsHaken(v, v.termine.quartale[0]); pruefe(hv.length === 2 && /unter der Erwartung/.test(hv[0]) && /Verlust je Aktie/.test(hv[1]), "Verlust-Fall: " + JSON.stringify(hv));
  pruefe(earningsAusblick(v, v.termine.quartale[0])[0].aend === null, "Prozent bei Verlust-Schätzung");
  v.termine.quartale = [{ quartal: q, eps: 1, erwartet: 1 }]; v.termine.schaetzung = []; pruefe(earningsHaken(v, v.termine.quartale[0]).length === 0, "Haken ohne Grund");
  v.termine.quartale.push({ quartal: plus(-105), eps: 1, erwartet: 2 }); pruefe(earningsHaken(v, v.termine.quartale[1]) === null, "älteres Quartal darf keine heutigen Haken zeigen");
  // Warnung: Hebel zuerst (über den Basiswert der Watchlist), 8 Tage = noch nicht; Abstand (125−100)/125 = 20 %
  const wb = zahlenBald(positionen().liste); pruefe(wb.map((x) => x.name + x.tage).join("|") === "Long 100 $3|Nah Dran AG1" && Math.abs(wb[0].ko - 20) < 1e-9, "Warnung: " + JSON.stringify(wb));
  ui.earnings = null; ui.detail = null; ui.formular = null; ui.seite = "uebersicht"; zeichnen();
  const k = document.querySelector("#inhalt .zahlen-warnung"); pruefe(k && /20,00\s%/.test(k.textContent) && /morgen/.test(k.textContent), "Warnkarte: " + k?.textContent);
  // Hebelprodukt ohne Basiswert in der Watchlist: Termin kommt von Yahoo (Attrappe: 2099) und wird gemerkt
  S.watchlist = []; window.__zeitraum = {}; await derivatAktualisieren(D.instrumente.K); pruefe(D.instrumente.K.derivat.basisTermine?.earnings?.[0] === "2099-02-05" && D.instrumente.K.derivat.basisTermine.stand === h, "Basiswert-Termin: " + JSON.stringify(D.instrumente.K.derivat.basisTermine));
  if (typeof trKern === "function") for (const t of [...ha, ...hv, "🔭 Ausblick der Analysten", "Schätzung in 30 Tagen", "in 3 Tagen", "📊 Bald Quartalszahlen in deinem Bestand", ...WAS_NEU["0.120"], ...WAS_NEU_KURZ["0.120"]]) if (trKern(t, "en") == null) f.push("Englisch fehlt: " + t);
  window.__earnings = null; S.watchlist = []; ui.earnings = null;
  return f;
}
async function neu0118Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); };
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; S.einstellungen.nachkaufGebuehr = "1"; oeffnen("d1"); ui.einfuehrung = null; ui.verdeckt = false;
  const tag = (n) => new Date(Date.parse("2026-08-03") + n * 864e5).toISOString().slice(0, 10);
  // 110 Tageskerzen: 100 -> 209 in 1er-Schritten, dann letzter Schluss 79,42; Kauf 1 liegt VOR dem 90er-Ausschnitt
  const kerzen = Array.from({ length: 110 }, (_, n) => { const c = n === 109 ? 79.42 : 100 + n; return [tag(n), c, c - 1, c + 2, c - 3, 1000 + n]; });
  D.instrumente = { N: { name: "Test Wolke NV", art: "Aktie", ticker: "TWLK", kurs: 79.42, kursDatum: "2026-11-20", kursQuelle: "Onvista", waehrung: "EUR", ausstieg: [{ id: "t1", art: "ziel", kurs: 160 }] },
    K: { name: "Long 100 $", art: "Knock-out", kurs: 4.55, derivat: { richtung: "long", basispreis: 100, ko: 100, basisKurs: 150, fx: 1.1, bv: 0.1, geld: 4.55, basisTicker: "TUND", basisName: "Test Under", basisWaehrung: "USD" } } };
  D.buchungen = [{ nr: 1, typ: "kauf", datum: tag(2), instrument: "N", konto: "K", stueck: 7, kurs: 130, gebuehr: 0 }, { nr: 2, typ: "kauf", datum: tag(100), instrument: "N", konto: "K", stueck: 7, kurs: 149.4, gebuehr: 0 },
    { nr: 3, typ: "kauf", datum: tag(99), instrument: "K", konto: "K", stueck: 100, kurs: 4, gebuehr: 1 }];
  ui.tradeZ = { N: "6m", K: "3m" }; ui.tradeK = {}; ui.tradeLaedt = {}; S.einstellungen.chartModell = "kerzen";
  ui.tradeVerlauf = { "TWLK|6m": kerzen, "TUND|3m": [[tag(95), 140], [tag(99), 144], [tag(109), 150]] };
  const d = tradeBildDaten("N"); if (!d) return ["keine Bilddaten"];
  const alles = JSON.stringify([d.titel, d.unter, d.kacheln, d.trades, d.plan, d.quelle, d.erstellt]);
  const kachel = (n) => d.kacheln.find((k) => k[0] === n) || [];
  // Soll (von Hand): Einstand (7·130 + 7·149,40) / 14 = 139,70; G/V 79,42/139,70 − 1 = −43,15 %; Ø zum Kurs jetzt +75,90 %; Ziel 160·0,99/139,70 − 1 = +13,39 %
  pruefe(kachel("Ø Einstand")[1] === "139,70 €", "Ø Einstand: " + kachel("Ø Einstand")[1]);
  pruefe(/75,9/.test(kachel("Ø Einstand")[2] || ""), "Abstand Einstand: " + kachel("Ø Einstand")[2]);
  pruefe(/[-−]43,15/.test(kachel("Gewinn/Verlust")[1] || "") && kachel("Gewinn/Verlust")[3] === "--minus", "G/V: " + kachel("Gewinn/Verlust").join("|"));
  pruefe(kachel("Kurs jetzt")[1] === "79,42 €" && /20\.11\.2026/.test(kachel("Kurs jetzt")[2]), "Kurs jetzt: " + kachel("Kurs jetzt").join("|"));
  pruefe(kachel("Hoch im Zeitraum")[1] === "210,00 €" && kachel("Tief im Zeitraum")[1] === "76,42 €", "Hoch/Tief: " + kachel("Hoch im Zeitraum")[1] + " / " + kachel("Tief im Zeitraum")[1]);
  pruefe(d.trades.length === 2 && d.trades[1].text.includes(datumKurz(tag(100))) && d.trades[1].text.includes("149,40 €"), "Käufe: " + JSON.stringify(d.trades));
  pruefe(/13,39/.test(d.plan[0] || ""), "Plan: " + d.plan[0]);
  pruefe(/Yahoo Finance/.test(d.quelle) && /Onvista/.test(d.quelle) && /Tageskerzen/.test(d.unter[0]), "Quelle/Kerzenart: " + d.quelle + " / " + d.unter[0]);
  pruefe(!/\b14 Stück|Stück|1\.955,80|1955/.test(alles), "Stückzahl oder Betrag im Bild");
  const b = document.createElement("div"); b.innerHTML = tradeSvg(d.x, "N", true); const sv = b.querySelector("svg");
  pruefe(sv?.querySelectorAll(".tradekerze").length === 90 && sv.dataset.von === tag(20), "Ausschnitt: " + sv?.dataset.von);
  pruefe(sv?.querySelectorAll(".trademarke-kauf").length === 1, "Kauf außerhalb des Ausschnitts wird gezeichnet");
  pruefe(/139,70 €/.test(sv?.textContent || "") && /Jetzt 79,42 €/.test(sv?.textContent || "") && sv.querySelectorAll(".preisachse").length >= 3 && sv.querySelectorAll(".markendatum").length === 1, "Beschriftung: " + sv?.textContent);
  window.__letztesBild = null; await tradeBild("N"); pruefe(window.__letztesBild?.laenge > 20000, "Bild nicht erzeugt: " + (document.getElementById("meldung")?.textContent || ""));
  const k = tradeBildDaten("K"), kk = (n) => k.kacheln.find((z) => z[0] === n) || [];
  pruefe(kk("Knock-out")[1] === "100,00 USD" && kk("Basiswert jetzt")[1] === "150,00 USD" && /Basiswert 144,00 USD/.test(k.trades[0]?.text || ""), "Hebelprodukt: " + JSON.stringify([k.kacheln, k.trades]));
  // Beträge aus (alles): kein Kurs und kein Prozent im Bild
  ui.verdeckt = true; S.einstellungen.verstecken = "alles";
  const v = tradeBildDaten("N"), vt = JSON.stringify([v.kacheln.map((z) => z.slice(0, 2)), v.plan]) + v.trades.map((t) => t.text.replace(/\d\d\.\d\d\.\d{4}/, "")).join(" ");
  pruefe(!/\d/.test(vt), "Beträge aus: Zahlen im Bild " + vt);
  b.innerHTML = tradeSvg(v.x, "N", true); pruefe(!/\d/.test([...b.querySelectorAll("text:not(.achse):not(.markendatum)")].map((t) => t.textContent).join(" ")), "Beträge aus: Zahlen im Bild-Chart");
  pruefe(!/79,42|139,7/.test(tradeText("N")), "Beträge aus: Kurse im Plan-Text");
  ui.verdeckt = false; S.einstellungen.verstecken = undefined;
  // Englisch: keine deutschen Reste in den Bildangaben
  const spr = S.einstellungen.sprache; sprachTest: { if (typeof trKern !== "function") break sprachTest;
    for (const t of ["vom Kurs jetzt", "Basiswert jetzt", "Gewinn/Verlust", "auf den Einstand", "Jetzt", "Stand", "Chart-Stand", "vor 1 Tag", "vor 15 Tagen", "Quelle", "Bild vom", "Käufe und Verkäufe", "… und 3 frühere", "Mein Ausstiegsplan", "Ø Einstand", "Break-even", "Erster Kauf", "Hoch im Zeitraum", "Tief im Zeitraum", "Tageskerzen", "Kurs jetzt", "Basiswert"])
      if (trKern(t, "en") == null) f.push("Englisch fehlt: " + t); }
  S.einstellungen.sprache = spr;
  // Fehlerprotokoll: Hinweise zur Bedienung sind keine Fehler, echte Fehler bleiben
  window.__protokoll = []; meldung("Die PINs sind nicht gleich."); pruefe(!window.__protokoll.length, "Bedien-Hinweis im Fehlerprotokoll");
  meldung("Teilen ging nicht."); pruefe(window.__protokoll.length === 1, "echter Fehler fehlt im Protokoll"); window.__protokoll = [];
  const aw = protokollAuswerten("2026-12-15 10:00:00 | Meldung | Die Passwörter sind nicht gleich.\n2026-12-15 10:01:00 | Meldung | Keine Verbindung – Stimmung nicht geladen.\n2026-12-15 10:02:00 | Wächter | setzen=true · vom Handy erlaubt=false · geplant=true");
  pruefe(aw.map((e) => e.code).sort().join() === "DK-02,DK-07", "Auswertung: " + aw.map((e) => e.code).join());
  ui.tradeVerlauf = {}; ui.tradeZ = {}; ui.detail = null;
  return f;
}
async function neu0115Test() {
  const f = [], pruefe = (ok, t) => { if (!ok) f.push(t); };
  const dd = maxDrawdown([100, 110, 99, 104, 88, 120, 114], [1000, 1100, 1490, 1540, 1380, 1800, 1710], [1000, 1000, 1500, 1500, 1500, 1500, 1500]);
  pruefe(Math.abs(dd.ddP - 0.2) < 1e-12 && Math.abs(dd.ddE - 220) < 1e-9, `Drawdown ${dd.ddP} / ${dd.ddE} soll 0,2 / 220`);
  const flach = maxDrawdown([100, 101, 102], [10, 11, 12], [10, 10, 10]);
  pruefe(flach.ddP === 0 && flach.ddE === 0, "Drawdown ohne Rückgang nicht 0");
  await beispielStand(); ui.einfuehrung = null; ui.verdeckt = false; zeige("uebersicht");
  const kachel = (titel) => [...document.querySelectorAll("#inhalt .kennzahlen > div")].find((d) => d.querySelector("small")?.textContent.trim().startsWith(titel));
  const gesamtSicht = !!kachel("Wertpapiere"), ids = gesamtSicht ? eigeneDepots() : [S.aktiv], vorher = D;
  // unabhängig: je Verkauf Ergebnis aus Durchschnittseinstand, negative summieren
  let verl = 0, n = 0;
  for (const id of ids) { D = S.depots[id]; const pos = {};
    for (const x of [...D.buchungen].sort((a, c) => (a.datum || "").localeCompare(c.datum || "") || a.nr - c.nr)) {
      if (KONTO_TYPEN.has(x.typ)) continue;
      const p = pos[x.instrument + "|" + (x.konto || "")] ??= { st: 0, ein: 0 }, st = +x.stueck || 0;
      if (x.typ === "kauf") { p.st += st; p.ein += st * (+x.kurs || 0) + (+x.gebuehr || 0); }
      else if (x.typ === "einbuchung") { p.st += st; p.ein += x.einstand != null ? +x.einstand : st * (+x.kurs || 0); }
      else if (x.typ === "verkauf" || x.typ === "ausbuchung") { const m = Math.min(st, Math.max(0, p.st)), ab = p.st > 0 ? p.ein * m / p.st : 0;
        if (x.typ === "verkauf") { const erg = m * (+x.kurs || 0) - (+x.gebuehr || 0) - (+x.steuer || 0) - ab; if (erg < 0) { verl += erg; n++; } }
        p.ein -= ab; p.st -= m; if (Math.abs(p.st) < 1e-9) { p.st = 0; p.ein = 0; } }
    } }
  D = vorher;
  const appVerl = gesamtSicht ? gesamtDaten().realVerl : Object.values(bestand()).reduce((s, p) => s + (p.realVerl || 0), 0);
  pruefe(Math.abs(appVerl - verl) < 0.01, `Verluste App ${appVerl} ≠ nachgerechnet ${verl}`);
  pruefe(n > 0, "Testdaten ohne Verlust-Verkauf – Verluste-Zeile ungeprüft");
  const kr = kachel("Realisiert");
  if (verl < 0) pruefe(kr && kr.textContent.includes("Verluste") && kr.textContent.includes(eurVz0(verl)), `Kachel Realisiert ohne Verluste ${eurVz0(verl)}: ${kr?.textContent}`);
  // Max. Drawdown-Kachel, sobald der Wertverlauf gezeigt wird
  const ddK = kachel("Max. Drawdown");
  if (document.querySelector("#inhalt .kennzahlen.vier")) pruefe(ddK && /%/.test(ddK.textContent) && /€/.test(ddK.textContent), "Wertverlauf ohne Max. Drawdown in € und %: " + ddK?.textContent);
  // verdeckt: Verluste-Betrag weg
  S.einstellungen.verstecken = "alles"; ui.verdeckt = true; zeige("uebersicht");
  const kv = kachel("Realisiert"); if (verl < 0) pruefe(kv && !/\d €/.test(kv.textContent), "verdeckt: Verluste-Betrag sichtbar: " + kv?.textContent);
  ui.verdeckt = false; S.einstellungen.verstecken = "betraege";
  return f;
}
async function neu0102Test() {
  const f = [], txt = () => document.getElementById("inhalt").textContent;
  const pruefe = (ok, t) => { if (!ok) f.push(t); };
  await beispielStand(); ui.einfuehrung = null;
  let wachterJson = "";
  Object.assign(APP, { wachterSetzen: (j) => { wachterJson = j; return true; } });
  // (A) alte Einstellung „stunden“ gilt weiter
  S.einstellungen.hinweise = { an: true, stunden: 3 };
  pruefe(pruefMinuten() === 180, "alte Stunden-Einstellung: " + pruefMinuten());
  zeige("hinweise");
  const sel = document.getElementById("hinweis-minuten");
  pruefe(!!sel && [...sel.options].map((o) => +o.value).join(",") === "1,5,15,30,45,60,180,360,720,1440", "Auswahl Prüf-Takt: " + (sel ? [...sel.options].map((o) => o.value) : "fehlt"));
  pruefe(sel?.value === "180", "3 Std. nicht vorgewählt: " + sel?.value);
  // (B) 1 Minute -> gespeichert, Hinweis Datenvolumen + API-Schlüssel, an den Hintergrund
  sel.value = "1"; sel.dispatchEvent(new Event("change", { bubbles: true }));
  pruefe(hinweise().minuten === 1, "1 Min. nicht gespeichert");
  pruefe(/sehr viel Datenvolumen/.test(txt()) && /API-Schlüssel/.test(txt()) && /kostenpflichtig/.test(txt()), "Warnhinweis bei 1 Min. fehlt");
  const j = JSON.parse(wachterJson || "{}");
  pruefe(j.minuten === 1 && j.newsMinuten === 60, "Hintergrund bekommt nicht minuten=1/newsMinuten=60: " + wachterJson.slice(0, 120));
  // Schätzung: Werte x 2 KB x 1440 Prüfungen (Sollwert im Test aus denselben Zahlen, kein Kopfrechnen)
  const d = datenSchaetzung();
  pruefe(Math.abs(d.kurse - d.n * 2 * 1440 / 1024) < 1e-9, "Daten-Schätzung falsch: " + JSON.stringify(d));
  // (C) 15 Min. -> kein Warnhinweis
  const sel2 = document.getElementById("hinweis-minuten"); sel2.value = "15"; sel2.dispatchEvent(new Event("change", { bubbles: true }));
  pruefe(!/sehr viel Datenvolumen/.test(txt()), "Warnhinweis bei 15 Min.");
  // (D) News-Takt auf der News-Seite
  S.einstellungen.hinweise.news = true; zeige("news");
  const ns = document.getElementById("hinweis-newsminuten");
  pruefe(!!ns, "News-Seite ohne News-Takt");
  if (ns) { ns.value = "180"; ns.dispatchEvent(new Event("change", { bubbles: true })); }
  pruefe(hinweise().newsMinuten === 180 && JSON.parse(wachterJson).newsMinuten === 180, "News-Takt nicht übernommen");
  // (E) Reihenfolge „Mehr“
  zeige("mehr");
  const ziele = [...document.querySelectorAll("#inhalt section.liste [data-ziel]")].map((b) => b.dataset.ziel);
  pruefe(ziele.slice(0, 7).join(",") === "depots,buchungen,steuer,sachwerte,hinweise,schluessel,broker", "Mehr oben: " + ziele.slice(0, 7));
  pruefe(ziele.slice(-2).join(",") === "feedback,unterstuetzen", "Mehr unten: " + ziele.slice(-2));
  // (F) Ton-Texte
  zeige("alarmeinst");
  pruefe(/WAV/.test(txt()) && /8 MB/.test(txt()), "Alarm-Einstellungen: WAV/8 MB fehlt");
  // (G) Ton in Schleife: ab Werk an, an den Hintergrund, abschaltbar
  pruefe(alarmKlang().wiederholen === true && JSON.parse(wachterJson).klang?.wiederholen === true, "Schleife nicht ab Werk an: " + JSON.stringify(JSON.parse(wachterJson).klang));
  const sw = document.getElementById("klang-wiederholen");
  pruefe(!!sw, "Schalter „Ton wiederholen“ fehlt");
  if (sw) { sw.checked = false; sw.dispatchEvent(new Event("change", { bubbles: true })); }
  pruefe(alarmKlang().wiederholen === false && JSON.parse(wachterJson).klang?.wiederholen === false, "Schleife lässt sich nicht ausschalten");
  // (H) Alarm-Benachrichtigung antippen -> Chart des Werts
  let kurseGeholt = 0; const altKurse = window.kurseAktualisieren; window.kurseAktualisieren = () => { kurseGeholt++; };
  S.watchlist = [{ id: "w9", name: "Chartwert", kennung: "CHW", ticker: "CHW", art: "Aktie", kurs: 10, aufgenommen: "2026-01-01" }];
  S.alarme = [{ id: "a9", name: "Stop", bezug: "w:w9", art: "unter", wert: 9, an: true }];
  APP.zielHolen = () => { const z = window.__ziel || ""; window.__ziel = ""; return z; };
  window.__ziel = "alarm|a9"; zeige("uebersicht"); zielVerarbeiten();
  pruefe(ui.seite === "watchlist" && ui.watch === "w9" && kurseGeholt === 1, "Alarm → Watchlist-Chart: " + ui.seite + " " + ui.watch + " " + kurseGeholt);
  const did = Object.keys(S.depots)[0], iid = Object.keys(S.depots[did].instrumente || {})[0];
  if (iid) {
    S.alarme.push({ id: "a10", name: "Ziel", bezug: `p:${did}:${iid}`, art: "ueber", wert: 1, an: true });
    window.__ziel = "alarm|a10"; zeige("uebersicht"); zielVerarbeiten();
    pruefe(ui.seite === "positionen" && ui.detail === iid, "Alarm → Positions-Chart: " + ui.seite + " " + ui.detail);
  } else f.push("Beispielstand ohne Position");
  window.__ziel = "alarm|gibtsnicht"; zeige("uebersicht"); zielVerarbeiten();
  pruefe(ui.seite === "uebersicht", "unbekannter Alarm öffnet etwas");
  window.kurseAktualisieren = altKurse;
  return f;
}

// 0.101: Alarm-Einstellungen (Lautstaerke, Vibration, eigene Toene, alle Alarme), „Quartalszahlen sind da“ direkt ansehen, Watchlist-Import mit Spalten
async function neu0101Test() {
  const f = [], warte = (ms) => new Promise((r) => setTimeout(r, ms)), txt = () => document.getElementById("inhalt").textContent;
  const pruefe = (ok, t) => { if (!ok) f.push(t); };
  await beispielStand(); ui.einfuehrung = null;
  const proben = [], geloescht = []; let wachterJson = "", vorhanden = null;
  Object.assign(APP, { tonProbe: (t, l, v) => proben.push([t, l, v]), tonLoeschen: (n) => { geloescht.push(n); return true; },
    toeneVorhanden: () => JSON.stringify(vorhanden ?? eigeneToene().map((t) => t.nr)),
    tonWaehlen: (n) => setTimeout(() => window.tonGewaehlt(JSON.stringify(window.__tonAntwort ? { nr: n, ...window.__tonAntwort } : { nr: n, name: "Gong" })), 1),
    wachterSetzen: (j) => { wachterJson = j; return true; }, zielHolen: () => { const z = window.__ziel || ""; window.__ziel = ""; return z; } });
  window.confirm = () => true;
  // (A) Watchlist-Import im Format „Symbol;Name;Gruppe;Typ“ (Aufbau wie eine Watchlist-Datei vom 09.12., öffentliche Ticker)
  S.watchlist = [];
  const n = watchImportieren("Symbol;Name;Gruppe;Typ\nNVDA;NVIDIA;Aktien;aktie\nEUNL.DE;iShares Core MSCI World;ETF Kern;aktie\nBTCUSDT;BTC;Krypto;krypto\nHYPEUSDT;HYPE;Krypto;krypto\nGC=F;Gold;Rohstoffe;aktie\nEURUSD=X;EUR/USD;Forex;aktie\nNVDA;NVIDIA;Aktien;aktie");
  pruefe(n === 6, "Import: " + n + " statt 6 Werte (doppelter NVDA übersprungen)");
  const w = (t) => S.watchlist.find((x) => x.ticker === t) || {};
  pruefe(w("NVDA").name === "NVIDIA" && w("NVDA").art === "Aktie", "Import NVDA: " + JSON.stringify(w("NVDA")));
  pruefe(w("EUNL.DE").art === "ETF", "Import ETF: " + w("EUNL.DE").art);
  pruefe(w("BTC-EUR").art === "Krypto" && w("HYPE-EUR").name === "HYPE", "Import Krypto -> -EUR: " + S.watchlist.map((x) => x.ticker).join(","));
  pruefe(w("GC=F").art === "Rohstoff" && w("EURUSD=X").art === "Sonstiges", "Import Rohstoff/Forex");
  pruefe(watchImportieren("NVDA\nSiemens DE0007236101\nTSLA") === 2, "Liste ohne Kopf: Tesla nach Siemens fehlt (leere Kennung)");
  // (B) Einstellungen + Watchlist fuehren zur neuen Seite
  zeige("einstellungen");
  pruefe(!!document.querySelector('#inhalt [data-ziel="alarmeinst"]'), "Einstellungen ohne Knopf Alarm-Einstellungen");
  S.watchlist = [{ id: "w1", name: "Testwert", kennung: "TEST", ticker: "TEST", art: "Aktie", kurs: 10, aufgenommen: "2026-01-01" }];
  S.alarme = [{ id: "a1", name: "Stop", bezug: "w:w1", art: "unter", wert: 9, an: true }, { id: "a2", name: "Ziel", bezug: "w:w1", art: "ueber", wert: 12, an: true },
              { id: "a3", name: "Zone", bezug: "w:w1", art: "zone", von: 9.5, bis: 10.5, an: false }];
  zeige("watchlist"); ui.watchReiter = "alarme"; zeichnen();
  pruefe(!!document.querySelector('#inhalt [data-ziel="alarmeinst"]'), "Watchlist → Alarme ohne Knopf Alarm-Einstellungen");
  document.querySelector('#inhalt [data-ziel="alarmeinst"]')?.click();
  pruefe(ui.seite === "alarmeinst" && /Alarm-Einstellungen/.test(txt()), "Seite Alarm-Einstellungen öffnet nicht: " + ui.seite);
  pruefe(document.querySelectorAll("#inhalt [data-alarm-an]").length === 3, "nicht alle 3 Alarme gelistet");
  // (C) Alarme verwalten: an/aus, Filter, alle an
  const kb = document.querySelector('#inhalt [data-alarm-an="a1"]'); kb.checked = false; kb.dispatchEvent(new Event("change", { bubbles: true }));
  pruefe(alarme().find((a) => a.id === "a1").an === false, "Schalter schaltet Alarm nicht aus");
  document.querySelector('#inhalt [data-alarm-filter="aus"]')?.click();
  pruefe(document.querySelectorAll("#inhalt [data-alarm-an]").length === 2, "Filter „aus“ zeigt nicht 2 Alarme");
  document.querySelector('#inhalt [data-alarm-alle="an"]')?.click();
  pruefe(alarme().every((a) => a.an !== false), "„Alle an“ wirkt nicht");
  ui.alarmFilter = "alle"; zeichnen();
  document.querySelector('#inhalt [data-alarm="a2"]')?.click();
  pruefe(ui.alarm === "a2" && !!document.getElementById("alarm-form"), "Antippen öffnet den Alarm nicht");
  document.querySelector('#inhalt [data-los="zurueck"]')?.click(); zeichnen();
  pruefe(ui.seite === "alarmeinst" && !ui.alarm, "Zurück aus dem Alarm landet nicht in den Alarm-Einstellungen: " + ui.seite);
  // (D) Lautstaerke, Vibration, Standard-Ton -> gespeichert, Probe, an den Hintergrund
  S.einstellungen.hinweise = { an: true, marken: true };
  const r = document.getElementById("klang-lautstaerke"); r.value = "40"; r.dispatchEvent(new Event("change", { bubbles: true }));
  pruefe(alarmKlang().lautstaerke === 40 && proben.at(-1)?.[1] === 40, "Lautstärke: " + JSON.stringify(alarmKlang()) + " " + JSON.stringify(proben.at(-1)));
  document.querySelector('#inhalt [data-klang-vib="stark"]')?.click();
  pruefe(alarmKlang().vibration === "stark" && proben.at(-1)?.[2] === "stark", "Vibration stark: " + JSON.stringify(proben.at(-1)));
  // (E) eigener Ton: hinzufuegen, waehlen, an den Hintergrund, Fehler, loeschen
  document.querySelector("#inhalt [data-ton-eigen-neu]")?.click(); await warte(30);
  pruefe(eigeneToene().length === 1 && eigeneToene()[0].nr === 101 && eigeneToene()[0].name === "Gong", "eigener Ton fehlt: " + JSON.stringify(eigeneToene()));
  pruefe(proben.at(-1)?.[0] === 101, "neuer Ton wird nicht vorgespielt");
  pruefe(!!document.querySelector('#klang-standard option[value="101"]'), "eigener Ton nicht in der Auswahl");
  const sel = document.getElementById("klang-standard"); sel.value = "101"; sel.dispatchEvent(new Event("change", { bubbles: true }));
  alarme().find((a) => a.id === "a2").ton = 101; (S.einstellungen.alarmToene ||= {}).TEST = 3;
  wachterAbgleich();
  let wj = {}; try { wj = JSON.parse(wachterJson); } catch { f.push("Hintergrund bekommt kein JSON"); }
  pruefe(wj.klang?.lautstaerke === 40 && wj.klang?.vibration === "stark" && wj.klang?.standardTon === 101, "Hintergrund-Klang: " + JSON.stringify(wj.klang));
  const tw = (wj.werte || []).find((x) => x.ticker === "TEST") || {};
  pruefe(tw.ton === 3 && tw.marken?.find((m) => m.id === "a2")?.ton === 101, "Ton je Wert/Alarm an den Hintergrund: " + JSON.stringify(tw));
  pruefe(/Quartalszahlen sind da/.test(wachterJson) && /antippen zum Ansehen/.test(wachterJson), "Texte für „Quartalszahlen sind da“ fehlen");
  window.__tonAntwort = { fehler: "zu groß" }; document.querySelector("#inhalt [data-ton-eigen-neu]")?.click(); await warte(30); window.__tonAntwort = null;
  pruefe(eigeneToene().length === 1 && /8 MB/.test(document.getElementById("meldung")?.textContent || "8 MB"), "zu große Datei wurde übernommen");
  document.querySelector('#inhalt [data-ton-eigen-weg="101"]')?.click();
  pruefe(geloescht.includes(101) && !eigeneToene().length && !alarme().find((a) => a.id === "a2").ton && alarmKlang().standardTon === 0, "Löschen räumt nicht auf");
  for (let k = 0; k < 5; k++) { document.querySelector("#inhalt [data-ton-eigen-neu]")?.click(); await warte(20); }
  pruefe(eigeneToene().length === 5 && document.querySelector("#inhalt [data-ton-eigen-neu]")?.disabled, "Grenze 5 eigene Töne");
  vorhanden = [101, 103]; zeichnen();
  pruefe(eigeneToene().map((t) => t.nr).join() === "101,103", "Töne ohne Datei bleiben in der Liste: " + eigeneToene().map((t) => t.nr));
  // (F) „Quartalszahlen sind da“: Uebersicht-Karte + Benachrichtigung oeffnet die Zahlen direkt
  const iid = "US0000TEST01", tag = vorTagen(1), quartal = new Date(Date.parse(tag) - 60 * 864e5).toISOString().slice(0, 10);
  D.instrumente[iid] = { name: "Earnings AG", isin: iid, art: "Aktie", ticker: "EARN" };
  D.buchungen.push({ nr: 99, typ: "kauf", datum: "2025-01-02", instrument: iid, konto: "", stueck: 10, kurs: 100, gebuehr: 0, steuer: 0, quelle: "von Hand" });
  D.instrumente[iid].termine = { earnings: [], earningsGewesen: [tag], quartale: [], finanzen: [], stand: tag };
  pruefe(zahlenDa().some((x) => x.iid === iid), "zahlenDa findet die Position nicht");
  zeige("uebersicht");
  pruefe(/Quartalszahlen sind da/.test(txt()) && !!document.querySelector(`#inhalt [data-zahlen-da="${S.aktiv}|${iid}|${tag}"]`), "Übersicht ohne „Quartalszahlen sind da“");
  window.__earnings = { quartale: [{ quarter: { fmt: quartal }, epsActual: { raw: 1.25 }, epsEstimate: { raw: 1.1 }, surprisePercent: { raw: 0.1364 } }] };
  window.__ziel = "earnings|<b>|" + tag; window.zielBereit();
  pruefe(ui.seite === "uebersicht", "ungültiges Ziel wurde geöffnet");
  window.__ziel = "earnings|EARN|" + tag; window.zielBereit(); await warte(300);
  pruefe(ui.seite === "kalender" && ui.earnings?.iid === iid, "Ziel öffnet die Zahlen nicht: " + ui.seite + " " + JSON.stringify(ui.earnings));
  pruefe(/1,25/.test(txt()) && /13,64/.test(txt()), "Zahlen nicht direkt geladen: " + txt().slice(0, 200));
  ui.earnings = null; delete D.instrumente[iid]; D.buchungen = D.buchungen.filter((b) => b.nr !== 99);
  return f;
}

async function neu0100Test() {
  const f = [], warte = (ms) => new Promise((r) => setTimeout(r, ms)), E = "beispieldaten/echt_20261207b/", E0 = "beispieldaten/echt_20261207/";
  const lade = async (n, o = E) => JSON.parse(await datei(n, o));
  try { await lade("sollwerte.json"); } catch (e) { return []; }   // echte Daten nur lokal
  const [soll, nvd, tl0, such] = await Promise.all(["sollwerte.json", "yahoo_NVDDE_5d.json", "yahoo_TL0DE_5d.json", "yahoo_suche_US67066G1040.json"].map((n) => lade(n)));
  const nachtJ = await lade("nasdaq_NVDA_chart.json", E0);
  const gleich = (a, b, was) => { if (!(Math.abs(+a - +b) <= 1e-6 * Math.max(1, Math.abs(+b)))) f.push(`${was}: ${a} statt ${b}`); };
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  // (A) Fehler 5: Abschnitte der US-Boerse und Zeiten bei uns gegen Python (zoneinfo)
  for (const [t, art] of Object.entries(soll.abschnitte)) { const a = usAbschnitt(Date.parse(t)).art; if (a !== art) f.push(`Abschnitt ${t}: ${a} statt ${art}`); }
  if (istNacht(Date.parse("2026-12-08T01:30:00Z") / 1000)) f.push("20:30 Uhr NY zählt als Nacht");
  if (!istNacht(Date.parse("2026-12-08T02:30:00Z") / 1000)) f.push("21:30 Uhr NY zählt nicht als Nacht");
  { const o = usAbschnitteOrtszeit(Date.parse("2026-12-07T12:00:00Z")).map((x) => [x[1], x[2]]);
    if (JSON.stringify(o) !== JSON.stringify(soll.ortszeit)) f.push("Zeiten bei uns " + JSON.stringify(o) + " statt " + JSON.stringify(soll.ortszeit)); }
  // (B) Fehler 2: US-Kuerzel aus der Yahoo-Suche per ISIN
  if (usAusSuche(such) !== soll.us) f.push("US-Kürzel " + usAusSuche(such) + " statt " + soll.us);
  if (usAusSuche({ quotes: [{ symbol: "NVD.DE", exchange: "GER", quoteType: "EQUITY" }] }) !== "") f.push("deutsche Notierung als US-Kürzel");
  // (C) Fehler 6 / Nacht: Nasdaq-Minuten -> letzter Nachtkurs und Veraenderung gegen Python
  { const n = watchNachtAus(nachtJ);
    if (!n) f.push("Nachtkurs fehlt"); else { if (n.zeit !== soll.nacht.zeit) f.push("Nachtkurs Zeit " + n.zeit); gleich(n.kurs, soll.nacht.kurs, "Nachtkurs"); gleich(n.schluss, soll.nacht.schluss, "Schluss"); gleich(n.pct, soll.nacht.pct, "Nacht %"); } }
  window.__optionen = { "nacht_s:NVDA": nachtJ };
  { const m = await nachtLaden({ sym: "NVDA", klasse: "s" }); if (!Array.isArray(m) || !m.length) f.push("nachtLaden liefert keine Minuten"); }
  // (D) Fehler 1 + 2 in „Mein Trade“: Aktie aus TR-Export mit ISIN, Ticker wie nach „Kurse aktualisieren“ (NVD.DE)
  const kopf = '"datetime","date","account_type","category","type","asset_class","name","symbol","shares","price","amount","fee","tax","currency","original_amount","original_currency","fx_rate","description","transaction_id","counterparty_name","counterparty_iban","payment_reference","mcc_code"';
  const z = (n, dt, typ, st, kurs, betrag) => [dt, dt.slice(0, 10), "DEFAULT", "TRADING", typ, "STOCK", "NVIDIA Test", "US67066G1040", st, kurs, betrag, "-1.00", "", "EUR", "", "", "", "", "t100-" + n, "", "", "", ""].map((x) => `"${x}"`).join(",");
  const zt = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  await importiere([kopf, z(1, zt + "T14:35:00.000Z", "BUY", "10", "120.00", "-1200.00")].join("\n"), "Transaktionsexport.csv"); oeffnen("d1");
  const id = "US67066G1040", inst = D.instrumente[id];
  if (!inst) { f.push("Testposition fehlt"); return f; }
  inst.ticker = "NVD.DE"; inst.art = "Aktie"; inst.kurs = 120.1; inst.waehrung = "EUR"; delete inst.usTicker;
  S.einstellungen.eurUsd = { kurs: 1.1, datum: heute() };
  window.__suche = { yahoo: { US67066G1040: such.quotes }, kurse: {}, onvista: {} };
  // Fehler 1: erste Antwort fehlt (Netz weg) -> Hinweis + „Neu laden“, danach Tageskerzen (ein Tag ohne Eroeffnung bleibt Kerze)
  let netz = false;
  const tageskerzen = JSON.parse(JSON.stringify(nvd)); tageskerzen.chart.result[0].indicators.quote[0].open[2] = null;
  window.__zeitraumFn = (t, zz) => netz ? (/^\d[a-z]$/.test(zz) && t === "NVD.DE" ? tageskerzen : undefined) : null;
  ui.detail = id; ui.tradeK = {}; ui.tradeZ = {}; ui.tradeVerlauf = {}; ui.tradeLaedt = {}; zeige("positionen"); ui.detail = id; zeichnen(); await warte(120); zeichnen(); await warte(30);
  const karte = () => document.querySelector("#trade-karte");
  if (!karte()?.querySelector("[data-trade-neu]")) f.push("Fehler 1: ohne Antwort kein „Neu laden“: " + (karte()?.textContent || "").slice(0, 160));
  if (Object.keys(ui.tradeLaedt || {}).length) f.push("Fehler 1: Laden hängt");
  netz = true; karte()?.querySelector("[data-trade-neu]")?.click(); await warte(150);
  let sv = karte()?.querySelector("svg.tradechart.mitkerzen");
  if (!sv) f.push("Fehler 1: nach „Neu laden“ keine Tageskerzen: " + (karte()?.textContent || "").slice(0, 160));
  else if (sv.querySelectorAll(".tradekerze").length !== 5) f.push("Fehler 1: " + sv.querySelectorAll(".tradekerze").length + " Tageskerzen statt 5");
  karte()?.querySelector('[data-chart-modell="linie"]')?.click(); await warte(60);
  if (karte()?.querySelector("svg.mitkerzen") || !karte()?.querySelector("polyline.tradelinie")) f.push("Linie zeigt Kerzen / keine Linie");
  if (S.einstellungen.chartModell !== "linie") f.push("0.111: Darstellung Linie nicht gemerkt");
  karte()?.querySelector('[data-chart-modell="kerzen"]')?.click(); await warte(60);
  if (!karte()?.querySelector("svg.mitkerzen")) f.push("Fehler 1: zurück von Linie auf 1D ohne Kerzen");
  // Fehler 2: US-Kuerzel gefunden (Yahoo-Suche per ISIN) -> Optionsmarkt NVDA, Nacht in Euro umgerechnet
  await warte(60);
  if (inst.usTicker !== "NVDA") f.push("Fehler 2: US-Kürzel nicht gemerkt: " + inst.usTicker);
  if (optionsZiel(inst)?.sym !== "NVDA") f.push("Fehler 2: Optionsmarkt ohne NVDA");
  { const n = nachtZiel(inst, tradeQuelle(inst)); if (n?.sym !== "NVDA") f.push("Fehler 2: Nacht ohne NVDA"); else gleich(n.umr, 1 / 1.1, "Fehler 2: Umrechnung USD→EUR"); }
  { const kz = nachtDazu([], "NVDA", 900, 0, 1 / 1.1), roh = nachtDazu([], "NVDA", 900, 0, 1);
    if (!kz.length) f.push("Fehler 2: keine Nachtkerzen"); else gleich(kz.at(-1)[4], roh.at(-1)[4] / 1.1, "Fehler 2: Nachtkerze in Euro"); }
  if (!/Nasdaq jetzt/.test(karte()?.textContent || "")) f.push("Fehler 5: „Nasdaq jetzt“ fehlt in Mein Trade");
  // (E) Fehler 3 + 4: Gewinn-Kalender mit nur einem Verlusttag
  ui.detail = null;
  await importiere([kopf, z(2, zt + "T15:35:00.000Z", "SELL", "-10", "110.00", "1100.00")].join("\n"), "Transaktionsexport.csv"); oeffnen("d1");
  ui.kalArt = "gv"; ui.gvMonat = zt.slice(0, 7); zeige("kalender"); zeichnen(); await warte(30);
  { const k = [...document.querySelectorAll(".kennzahlen div")].find((d) => d.querySelector("small")?.textContent === "Bester Tag");
    if (!k) f.push("Fehler 3: Bester Tag fehlt"); else if (k.querySelector("b").textContent.trim() !== "–") f.push("Fehler 3: Bester Tag bei Verlust: " + k.querySelector("b").textContent);
    const tag = document.querySelector(".gvtag.kaltag small");
    if (!tag) f.push("Fehler 4: kein farbiger Tag"); else {
      const c = getComputedStyle(tag), t = getComputedStyle(document.body).getPropertyValue("--text").trim();
      const tmp = document.createElement("span"); tmp.style.color = t; document.body.appendChild(tmp); const soll4 = getComputedStyle(tmp).color; tmp.remove();
      if (c.color !== soll4) f.push("Fehler 4: Tageszahl nicht in Textfarbe: " + c.color);
      if (c.backgroundColor === "rgba(0, 0, 0, 0)") f.push("Fehler 4: Tageszahl ohne Schild"); } }
  ui.kalArt = null;
  // (F) Watchlist-Kalender: Kurs + Vortag aus echten 5-Tage-Antworten (Kurs-Abruf), Heatmap, Termine, Insights
  const mo = heute().slice(0, 7), ed = mo + "-20";
  S.watchlist = [{ id: "w1", name: "NVIDIA", art: "Aktie", kennung: "NVD.DE", ticker: "NVD.DE", aufgenommen: heute() },
                 { id: "w2", name: "Tesla", art: "Aktie", kennung: "TL0.DE", ticker: "TL0.DE", aufgenommen: heute() }];
  window.__kursFn = (t) => t === "NVD.DE" ? nvd : t === "TL0.DE" ? tl0 : undefined;
  await kurseAktualisieren(); await warte(30);
  const w1 = S.watchlist[0], w2 = S.watchlist[1];
  gleich(w1.kurs, soll.nvd.kurs, "NVD.DE Kurs"); gleich(w1.kursVortag, soll.nvd.vortag, "NVD.DE Vortag"); gleich(watchTagPct(w1), soll.nvd.pct, "NVD.DE Tag %");
  gleich(w2.kurs, soll.tl0.kurs, "TL0.DE Kurs"); gleich(w2.kursVortag, soll.tl0.vortag, "TL0.DE Vortag"); gleich(watchTagPct(w2), soll.tl0.pct, "TL0.DE Tag %");
  w1.termine = { earnings: [ed], quartale: [{ quartal: "3Q2026", eps: 1.3, erwartet: 1.2, ueberraschung: 0.0833 }], kgv: 45.2 };
  w1.nacht = { kurs: 135.88, zeit: Math.floor(Date.now() / 1000) - 600, pct: -2.11, schluss: 138.81 };
  ui.watchReiter = "kalender"; ui.watchMonat = null; ui.watchTag = null; zeige("watchlist"); zeichnen(); await warte(30);
  const kach = document.querySelectorAll(".watchheat .kachel");
  if (kach.length !== 2) f.push(`Heatmap: ${kach.length} Kacheln statt 2`);
  else {
    const h = [...kach].map((k) => k.getBoundingClientRect().height), b = [...kach].map((k) => k.getBoundingClientRect().width);
    if (Math.abs(b[0] - b[1]) > 1 || Math.abs(h[0] - h[1]) > 1) f.push("Heatmap: Kacheln nicht gleich groß");
    const tx = kach[0].textContent;
    if (!tx.includes(fZahl.format(120.1)) || !tx.includes(pct(+soll.nvd.pct))) f.push("Heatmap: Kurs/% fehlt: " + tx.trim().replace(/\s+/g, " "));
    if (!/🌃/.test(tx)) f.push("Heatmap: Nachtwert fehlt");
    if (!/color-mix\(in srgb, var\(--minus\)/.test(kach[0].getAttribute("style") || "")) f.push("Heatmap: Minus-Tag nicht rot");
  }
  const zelle = document.querySelector(`[data-watchtag="${ed}"]`);
  if (!zelle || !/📊/.test(zelle.textContent)) f.push("Watchlist-Kalender: Quartalszahlen-Tag fehlt");
  else { zelle.click(); await warte(20); if (!/Quartalszahlen/.test(document.querySelector(".gvdetail")?.textContent || "")) f.push("Watchlist-Kalender: Tagesdetail fehlt"); }
  { const ins = document.body.textContent; for (const t of ["💡 Insights", "Letzte Zahlen", "KGV", "Quartalszahlen"]) if (!ins.includes(t)) f.push("Insights: fehlt „" + t + "“"); }
  // (G) KI „Point of Interest“: Watchlist-Bewegung, Termine, Schlagzeilen - keine Depotbetraege/Stueckzahlen
  S.news = { stand: new Date().toISOString(), eintraege: [{ titel: "Testmeldung Chips", quelle: "Testquelle", zeit: Date.now() - 3600e3, link: "x", bezug: "NVIDIA" }] };
  ui.kiRichtung = "poi"; const kt = kiText();
  for (const t of ["Point of Interest", "NVIDIA", "Testmeldung Chips", "Quartalszahlen in den nächsten 14 Tagen", "Keine Kaufempfehlung"]) if (!kt.includes(t) && !(t === "Quartalszahlen in den nächsten 14 Tagen" && (ed > new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) || ed < heute()))) f.push("KI POI: fehlt „" + t + "“");
  if (/€|Stück|1\.200|1200/.test(kt.split("\n\n").slice(1).join("\n"))) f.push("KI POI: Beträge oder Stückzahlen im Text");
  // Englisch: neue Seiten ohne deutschen Rest
  { const fehl = new Set();
    for (const seite of [() => { ui.watchReiter = "kalender"; zeige("watchlist"); }, () => { ui.detail = id; zeige("positionen"); ui.detail = id; }, () => { ui.kalArt = "gv"; zeige("kalender"); }]) {
      seite(); S.einstellungen.sprache = "en"; window.__fehlend = new Set(); zeichnen(); await warte(80); zeichnen(); for (const x of window.__fehlend) fehl.add(x); }
    const namen = ["NVIDIA", "Tesla", "NVIDIA Test", "NVD.DE", "TL0.DE", "US67066G1040"];
    const rest = [...fehl].filter((x) => /[a-zäöüß]{3}/.test(x) && !namen.some((n) => x.includes(n) || n.includes(x)));
    if (rest.length) f.push("Englisch: " + rest.map((x) => "„" + x + "“").join(", "));
    window.__fehlend = null; S.einstellungen.sprache = "de"; ui.kalArt = null; zeichnen(); }
  window.__zeitraumFn = null; window.__optionen = null; window.__kursFn = null; window.__suche = null; ui.detail = null; ui.watchReiter = null; ui.kiRichtung = null;
  return f;
}

/** 0.99: Kerzen 15m/1h/4h/1D in „Mein Trade“, Nachtsitzung Nasdaq 23/5, Optionsmarkt (Nasdaq/Deribit).
 *  ECHTE Marktdaten vom 07.12.2026 (tests/beispieldaten/echt_20261207, Quelle QUELLE.md), Sollwerte: sollwerte_099.py (Python, Decimal, zoneinfo). */
async function neu099Test() {
  const f = [], warte = (ms) => new Promise((r) => setTimeout(r, ms)), E = "beispieldaten/echt_20261207/";
  const lade = async (n) => JSON.parse(await datei(n, E));
  // Echte Marktdaten liegen nur lokal (nicht im öffentlichen Repository) - ohne sie wird der Test übersprungen
  try { await lade("sollwerte.json"); } catch (e) { return []; }
  const [soll, kette, deri, nachtJ, y60, y15] = await Promise.all(["sollwerte.json", "nasdaq_NVDA_kette.json", "deribit_BTC_optionen.json", "nasdaq_NVDA_chart.json",
    "yahoo_NVDA_60m_5d.json", "yahoo_NVDA_15m_5d.json"].map(lade));
  const gleich = (a, b, was) => { if (!(Math.abs(+a - +b) <= 1e-6 * Math.max(1, Math.abs(+b)))) f.push(`${was}: ${a} statt ${b}`); };
  // (1) Optionsmarkt Nasdaq NVDA und Deribit BTC gegen Python
  for (const [name, e, s] of [["Nasdaq", optionenNasdaq(kette, soll.heute), soll.nasdaq], ["Deribit", optionenDeribit(deri, soll.heute), soll.deribit]]) {
    if (!e) { f.push(name + ": keine Auswertung"); continue; }
    for (const k of ["spot", "oiC", "oiP", "volC", "volP"]) gleich(e[k], s[k], name + " " + k);
    if (e.verfaelle !== s.verfaelle) f.push(`${name} Verfälle ${e.verfaelle} statt ${s.verfaelle}`);
    if (e.verfall?.datum !== s.naechst) f.push(`${name} nächster Verfall ${e.verfall?.datum} statt ${s.naechst}`);
    gleich(e.verfall?.maxPain, s.maxPain, name + " Max Pain"); gleich(e.verfall?.atm, s.atm, name + " am Geld"); gleich(e.verfall?.move, s.move, name + " erwartete Bewegung");
    gleich(rund(e.verfall?.movePct, 4), s.movePct, name + " Bewegung %");
    for (const [a, b] of [["topC", "topC"], ["topP", "topP"]]) e[a].forEach((x, n) => { gleich(x[0], s[b][n][0], `${name} ${a}[${n}] Basispreis`); gleich(x[1], s[b][n][1], `${name} ${a}[${n}] OI`); });
  }
  // (2) Nasdaq-Zeit -> UTC (Winter +5 Std., Sommer +4 Std.)
  if (nasdaqZeit(Date.UTC(2026, 11, 6, 21, 0)) !== Date.UTC(2026, 11, 7, 2, 0)) f.push("Nasdaq-Zeit Winter falsch");
  if (nasdaqZeit(Date.UTC(2026, 6, 1, 21, 0)) !== Date.UTC(2026, 6, 2, 1, 0)) f.push("Nasdaq-Zeit Sommer falsch");
  // (3) Nachtsitzung -> 15-Min.-Kerzen (gespeichert)
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  nachtMerken("NVDA", nasdaqMinuten(nachtJ));
  const nk = S.nachtKerzen?.NVDA || [], sn = soll.nacht;
  if (nk.length !== sn.anzahl) f.push(`Nacht-Kerzen ${nk.length} statt ${sn.anzahl}`);
  else { [nk[0], nk.at(-1)].forEach((c, n) => { const s2 = n ? sn.letzte : sn.erste; if (c[0] !== s2[0]) f.push("Nacht-Kerze Zeit " + c[0]); for (let k = 1; k < 5; k++) gleich(c[k], s2[k], `Nacht-Kerze ${n ? "letzte" : "erste"}[${k}]`); }); }
  nachtMerken("NVDA", nasdaqMinuten(nachtJ));
  if ((S.nachtKerzen?.NVDA || []).length !== sn.anzahl) f.push("Nacht-Kerzen doppelt gespeichert");
  // (4) 4-Std.-Kerzen aus Stundenkerzen (Grenzen nach Börsenzeit)
  { const r = y60.chart.result[0], q = r.indicators.quote[0];
    const k = r.timestamp.map((t, n) => [t, q.open[n], q.high[n], q.low[n], q.close[n], q.volume[n], 0]).filter((x) => x.slice(1, 5).every((w) => w != null && w > 0));
    const v = kerzenBuendeln(k, 14400, r.meta.gmtoffset), sv = soll.vier;
    if (v.length !== sv.anzahl) f.push(`4h-Kerzen ${v.length} statt ${sv.anzahl}`);
    const l = v.at(-1); if (l[0] !== sv.letzte[0]) f.push("4h letzte Zeit " + l[0]); for (let n = 1; n < 6; n++) gleich(l[n], sv.letzte[n], "4h letzte[" + n + "]"); }
  // (5) Oberfläche: US-Aktie aus TR-Export (Uhrzeit), Detail -> Kerzen-Leiste, 15m mit Nacht, 4h, Linie, Optionsmarkt
  const kopf = '"datetime","date","account_type","category","type","asset_class","name","symbol","shares","price","amount","fee","tax","currency","original_amount","original_currency","fx_rate","description","transaction_id","counterparty_name","counterparty_iban","payment_reference","mcc_code"';
  const zt = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const z = (n, dt, typ, st, kurs, betrag) => [dt, dt.slice(0, 10), "DEFAULT", "TRADING", typ, "STOCK", "Test Nacht Inc.", "US000TEST991", st, kurs, betrag, "-1.00", "", "EUR", "", "", "", "", "t99-" + n, "", "", "", ""].map((x) => `"${x}"`).join(",");
  await importiere([kopf, z(1, zt + "T14:35:00.000Z", "BUY", "10", "120.00", "-1200.00")].join("\n"), "Transaktionsexport.csv"); oeffnen("d1");
  const id = "US000TEST991", inst = D.instrumente[id];
  if (!inst) { f.push("Testposition fehlt"); return f; }
  inst.ticker = "NVDA"; inst.art = "Aktie"; inst.kurs = 130; nachtMerken("NVDA", nasdaqMinuten(nachtJ));
  const aufrufe = [];
  window.__zeitraumFn = (t, zz) => { const m = /^p(\d+)-(\d+)-(15m|60m|1d)$/.exec(zz); if (!m) return undefined; aufrufe.push(t + "|" + zz); return m[3] === "15m" ? y15 : m[3] === "60m" ? y60 : undefined; };
  window.__optionen = { "kette_s:NVDA": kette, "nacht_s:NVDA": nachtJ };
  ui.detail = id; ui.tradeK = {}; ui.tradeZ = {}; ui.tradeVerlauf = {}; ui.tradeLaedt = {}; zeige("positionen"); ui.detail = id; zeichnen(); await warte(60);
  const karte = () => document.querySelector("#trade-karte");
  if (!karte()?.querySelector('[data-trade-k="15m"]') || !karte()?.querySelector('[data-trade-k="4h"]')) f.push("Kerzen-Leiste fehlt");
  karte()?.querySelector('[data-trade-k="15m"]')?.click(); await warte(50);
  karte()?.querySelector('[data-trade-z="1m"]')?.click(); await warte(200);   // 1M: Nacht vom 07.12. liegt im Fenster (Test gilt bis ca. 06.01.2027)
  if (!aufrufe.some((a) => /^NVDA\|p\d+-\d+-15m$/.test(a))) f.push("15m nicht geladen: " + aufrufe.join(" "));
  if (!window.__aufrufe.includes("optionen:nacht_s:NVDA")) f.push("Nachtsitzung nicht abgefragt");
  let sv = karte()?.querySelector("svg.tradechart.mitkerzen");
  const nY = y15.chart.result[0].timestamp.length;
  if (!sv) f.push("15m: Kerzen-Chart fehlt: " + (karte()?.textContent || "").slice(0, 160));
  else {
    const nNacht = sv.querySelectorAll(".nachtkerze").length, nTag = sv.querySelectorAll(".tradekerze").length;
    if (Date.now() < Date.UTC(2026, 11, 7) + 29 * 864e5 && nNacht !== soll.nacht.anzahl) f.push(`15m: ${nNacht} Nacht-Kerzen statt ${soll.nacht.anzahl}`);
    if (nTag < nY * 0.9 || nTag > nY) f.push(`15m: ${nTag} Kerzen bei ${nY} Yahoo-Kerzen`);
    if (!sv.querySelectorAll(".tradevolumen").length) f.push("15m: Volumen fehlt");
    if (!karte().closest("section")?.querySelector(".trade-scroll")) f.push("15m: breiter Chart ohne Wischen");
    if (!/hohl = Nachtsitzung Nasdaq/.test(karte().textContent)) f.push("15m: Hinweis Nachtsitzung fehlt");
    if (!/15-Min\.-Kerzen/.test(karte().textContent)) f.push("15m: Kerzenart fehlt im Text");
    if (karte().querySelectorAll('[data-trade-z]').length !== 3) f.push("15m: Zeiträume nicht 1T/1W/1M");
  }
  karte()?.querySelector('[data-trade-k="4h"]')?.click(); await warte(200);
  sv = karte()?.querySelector("svg.tradechart.mitkerzen");
  if (!aufrufe.some((a) => /^NVDA\|p\d+-\d+-60m$/.test(a))) f.push("4h: Stundenkerzen nicht geladen");
  if (!sv || sv.querySelectorAll(".tradekerze").length < soll.vier.anzahl - 1) f.push("4h: zu wenige Kerzen " + (sv ? sv.querySelectorAll(".tradekerze").length : "kein Chart"));
  if (!/4-Std\.-Kerzen/.test(karte()?.textContent || "")) f.push("4h: Kerzenart fehlt im Text");
  // Tippen in den Chart setzt weiterhin eine Linie (breiter Chart, data-w)
  if (sv) { const r = sv.getBoundingClientRect(); sv.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: r.left + r.width * 0.3, clientY: r.top + r.height * 0.3 })); await warte(30);
            if (!(ui.tradeTipp?.kurs > 0)) f.push("4h: Antippen setzt keine Linie"); ui.tradeTipp = null; zeichnen(); }
  karte()?.querySelector('[data-chart-modell="linie"]')?.click(); await warte(100);
  if (karte()?.querySelector("svg.mitkerzen")) f.push("Linie zeigt trotzdem Kerzen");
  // 0.111: Linie auch im 4h-Takt (Intraday) - mit Zeitachse, Takt bleibt 4h
  if (tradeKerze(id) !== "4h" || !karte()?.querySelector("polyline.tradelinie") || !/Linie aus den Schlusskursen/.test(karte()?.textContent || "")) f.push("0.111: Linie im 4h-Takt fehlt");
  if (!/Stand \d{1,2}:\d\d/.test(karte()?.textContent || "")) f.push("0.111: „Stand hh:mm“ fehlt");
  chartModellSetzen("kerzen"); zeichnen();
  // Bild mit höchstens 90 Kerzen
  ui.tradeK[id] = "15m"; zeichnen(); await warte(50);
  { const x = tradeDaten(positionen().liste.find((p) => p.id === id), D.instrumente[id], id), b = document.createElement("div"); b.innerHTML = tradeSvg(x, id, true);
    if (b.querySelectorAll(".tradekerze,.nachtkerze").length > 90) f.push("Bild: mehr als 90 Kerzen"); if (b.querySelector(".trade-scroll")) f.push("Bild mit Wisch-Rahmen"); }
  // Optionsmarkt-Karte
  const ok = document.querySelector('[data-los="options-markt"]');
  if (!ok) f.push("Optionsmarkt: Knopf fehlt im Detail");
  else {
    ok.click(); await warte(300);
    const om = document.querySelector("#options-markt");
    if (!om) f.push("Optionsmarkt: Karte nach Laden fehlt");
    else {
      if (!om.querySelector(".optchart")) f.push("Optionsmarkt: Calls/Puts-Chart fehlt");
      for (const t of ["Put/Call offen", "Meiste offene Calls", "Meiste offene Puts", "Nasdaq", "keine Anlageberatung"]) if (!om.textContent.includes(t)) f.push("Optionsmarkt: fehlt „" + t + "“");
      // Stufe „+ Kurse“: Kurse verborgen (Standardstufe „nur Beträge“ zeigt Kurse absichtlich)
      S.einstellungen.verstecken = "kurse"; ui.verdeckt = true; zeichnen();
      if (/138,63/.test(document.querySelector("#options-markt")?.textContent || "")) f.push("Optionsmarkt: Kurs trotz „Beträge aus + Kurse“ sichtbar");
      ui.verdeckt = false; delete S.einstellungen.verstecken; zeichnen();
    }
  }
  // Englisch: Detailseite mit Kerzen (15m + Nacht, 4h) und Optionsmarkt ohne deutschen Rest
  { const namen2 = [inst.name, inst.isin, "NVDA"], fehl = new Set(), om = S.optionsMarkt;
    for (const k of ["15m", "4h", "1d", "linie", "leer"]) { if (k === "leer") S.optionsMarkt = {}; else { ui.tradeK[id] = k === "linie" ? "1h" : k; S.einstellungen.chartModell = k === "linie" ? "linie" : "kerzen"; }
      S.einstellungen.sprache = "en"; window.__fehlend = new Set(); zeichnen(); await warte(150); zeichnen();
      for (const z of window.__fehlend) fehl.add(z); }
    S.optionsMarkt = om; delete S.einstellungen.chartModell;
    const rest = [...fehl].filter((z) => /[a-zäöüß]{3}/.test(z) && !namen2.some((n) => n && (z.includes(n) || n.includes(z))));
    if (rest.length) f.push("Englisch: " + rest.map((z) => "„" + z + "“").join(", "));
    window.__fehlend = null; S.einstellungen.sprache = "de"; zeichnen(); }
  // Ziele: Turbo -> Basiswert, deutsche Aktie -> nichts, Krypto BTC/ETH -> Deribit, SOL -> nichts
  if (optionsZiel({ art: "Aktie", ticker: "SAP.DE" })) f.push("SAP.DE hat Optionskarte");
  if (optionsZiel({ art: "Krypto", ticker: "BTC-EUR" })?.quelle !== "deribit") f.push("BTC ohne Deribit");
  if (optionsZiel({ art: "Krypto", ticker: "SOL-EUR" })) f.push("SOL hat Optionskarte");
  if (optionsZiel({ art: "ETF", ticker: "SPY" })?.klasse !== "e") f.push("ETF nicht als ETF abgefragt");
  window.__zeitraumFn = null; window.__optionen = null; ui.detail = null; ui.tradeK = {}; ui.tradeZ = {};
  return f;
}

/** 0.98: abgeschlossener Trade im Gewinn-Kalender als Chart (TR-Uhrzeit, 5-Min.-Kerzen, Zeitfenster, ohne Uhrzeit als Linie),
 *  Uhrzeit beim erneuten Import nachtragen, Credits neu geordnet, Steuer „ohne Gewähr“. Kerzen: erfundene Attrappe (nur Form, keine Werte geprüft). */
async function neu098Test() {
  const f = [], warte = (ms) => new Promise((r) => setTimeout(r, ms));
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  const d0 = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
  const kopf = '"datetime","date","account_type","category","type","asset_class","name","symbol","shares","price","amount","fee","tax","currency","original_amount","original_currency","fx_rate","description","transaction_id","counterparty_name","counterparty_iban","payment_reference","mcc_code"';
  const z = (n, dt, typ, name, isin, st, kurs, betrag) => [dt, dt.slice(0, 10), "DEFAULT", "TRADING", typ, "STOCK", name, isin, st, kurs, betrag, "-1.00", "", "EUR", "", "", "", "", "t98-" + n, "", "", "", ""].map((x) => `"${x}"`).join(",");
  const csv = [kopf, z(1, d0 + "T13:35:00.000Z", "BUY", "Test Kerze AG", "US000TEST981", "10", "100.00", "-1000.00"),
    z(2, d0 + "T15:05:00.000Z", "SELL", "Test Kerze AG", "US000TEST981", "-10", "104.00", "1040.00"),
    z(3, "2025-09-01T09:00:00.000Z", "BUY", "Test Alt AG", "US000TEST982", "5", "50.00", "-250.00"),
    z(4, "2025-09-10T09:00:00.000Z", "SELL", "Test Alt AG", "US000TEST982", "-5", "55.00", "275.00")].join("\n");
  await importiere(csv, "Transaktionsexport.csv"); oeffnen("d1");
  const kauf = D.buchungen.find((b) => b.typ === "kauf" && b.instrument === "US000TEST981");
  if (kauf?.zeit !== d0 + "T13:35:00.000Z") f.push("TR-Uhrzeit nicht übernommen: " + kauf?.zeit);
  D.instrumente.US000TEST981.ticker = "TKA"; D.instrumente.US000TEST982.ticker = "TAL";
  // Uhrzeit bei der alten Runde entfernen -> danach erneuter Import traegt sie nach
  for (const b of D.buchungen) if (b.instrument === "US000TEST982") delete b.zeit;
  const aufrufe = [];
  window.__zeitraumFn = (t, zz) => { const m = /^p(\d+)-(\d+)-(5m|15m|60m|1d)$/.exec(zz); if (!m) return undefined; aufrufe.push(t + "|" + zz);
    const sch = { "5m": 300, "15m": 900, "60m": 3600, "1d": 86400 }[m[3]], ts = [], o = [], h = [], l = [], c = [], v = [];
    for (let x = +m[1], k = 0; x <= +m[2] && k < 400; x += sch, k++) { const b = 100 + 3 * Math.sin(k / 5); ts.push(x); o.push(b); h.push(b + 1); l.push(b - 1); c.push(b + 0.5); v.push(1000 + k); }
    return { chart: { result: [{ timestamp: ts, indicators: { quote: [{ open: o, high: h, low: l, close: c, volume: v }] } }] } }; };
  ui.kalArt = "gv"; ui.gvMonat = d0.slice(0, 7); ui.gvTag = null; ui.gvChart = null; zeige("kalender");
  document.querySelector(`#inhalt [data-gvtag="${d0}"]`)?.click(); await warte(30);
  const knopf = document.querySelector("#inhalt [data-gvchart]");
  if (!knopf) f.push("Tagesdetail ohne „📈 Chart“-Knopf");
  else {
    knopf.click(); await warte(150);
    const sv = document.querySelector("#inhalt svg.gvchart");
    const von = Date.parse(d0 + "T13:35:00Z") / 1000 - 3600, bis = Date.parse(d0 + "T15:05:00Z") / 1000 + 3600;
    if (!aufrufe.includes(`TKA|p${von}-${bis}-5m`)) f.push("Zeitraum falsch: " + aufrufe.join(" "));
    if (!sv) f.push("Trade-Chart fehlt: " + (document.querySelector("#gv-trade")?.textContent || "keine Karte"));
    else {
      if (sv.querySelectorAll(".gvkerze").length < 30) f.push("zu wenige Kerzen: " + sv.querySelectorAll(".gvkerze").length);
      if (sv.querySelectorAll(".gvvolumen").length !== sv.querySelectorAll(".gvkerze").length) f.push("Volumen fehlt");
      if (sv.querySelectorAll(".gvmarke-kauf").length !== 1 || sv.querySelectorAll(".gvmarke-verkauf").length !== 1) f.push("Marken ▲/▼ falsch");
    }
    const karte = document.querySelector("#gv-trade")?.textContent || "";
    if (!/90 Min\./.test(karte) || !/5-Min\.-Kerzen/.test(karte)) f.push("Dauer/Kerzenart fehlt: " + karte.slice(0, 200));
    document.querySelector('#inhalt [data-gvfenster="woche"]')?.click(); await warte(150);
    if (!aufrufe.some((a) => a.startsWith("TKA|p" + (von + 3600 - 7 * 86400)) && a.endsWith("-60m"))) f.push("Zeitfenster Woche: " + aufrufe.join(" "));
  }
  // alte Runde ohne Uhrzeit: Tageskerzen/Stundenkerzen, Kauf/Verkauf als Linie
  ui.gvFenster = "trade"; ui.gvMonat = "2025-09"; ui.gvTag = "2025-09-10"; ui.gvChart = null; zeichnen();
  document.querySelector("#inhalt [data-gvchart]")?.click(); await warte(150);
  const sv2 = document.querySelector("#inhalt svg.gvchart");
  if (!sv2 || !/▲ Kauf Ø/.test(sv2.textContent) || !/▼ Verkauf Ø/.test(sv2.textContent) || sv2.querySelector(".gvmarke-kauf")) f.push("ohne Uhrzeit: Linien fehlen oder Marken falsch");
  if (!/neu einlesen trägt sie nach/.test(document.querySelector("#gv-trade")?.textContent || "")) f.push("Hinweis zum Nachtragen fehlt");
  // erneuter Import traegt die Uhrzeit nach
  await importiere(csv, "Transaktionsexport.csv"); oeffnen("d1");
  if (D.buchungen.filter((b) => b.instrument === "US000TEST982" && b.zeit).length !== 2) f.push("Uhrzeit nicht nachgetragen");
  if (D.buchungen.filter((b) => b.typ === "kauf" || b.typ === "verkauf").length !== 4) f.push("erneuter Import hat doppelt gebucht");
  window.__zeitraumFn = null;
  // Credits + Steuer
  zeige("unterstuetzen");
  const cr = document.querySelector("#inhalt").textContent;
  const pos = ["👥 Team", "💡 Inspiration", "🔎 Nützliche Webseiten", "🧩 Fremde Bausteine", "💸 Unterstützen"].map((x) => cr.indexOf(x));
  if (pos.some((x) => x < 0) || pos.some((x, k) => k && x < pos[k - 1])) f.push("Credits-Reihenfolge: " + pos.join());
  if (!/r\/mauerstrassenwetten/.test(cr) || !/Depot-Kompass-Team/.test(cr)) f.push("Credits-Einträge fehlen");
  zeige("steuer");
  if (!/ohne Gewähr/.test(document.querySelector("#inhalt").textContent)) f.push("Steuer ohne „ohne Gewähr“");
  ui.gvChart = null; ui.gvTag = null; ui.kalArt = null;
  return f;
}

/** 0.94 (Fehlerliste 05.12.): (1) Fehlerprotokoll – „Bild gespeichert“ ist kein DK-99 (Original-Zeilen aus dem Bericht);
 *  (2) TR-Hebelprodukt „Long 105,5 $“ zeigt den Basiswert aus der TR-Beschreibung + Hebel; (3) Notiz-Chart zieht beim Aktualisieren nach.
 *  Kurse BTC/USD: echte Kraken-Tagesschlüsse (28.11. 59.323,2 · 04.12. 45.432,7 · 05.12. 44.793,6), Plan wie im Screenshot (Einstieg 42.000, 21.11. 58.753). */
async function neu094Test() {
  const f = [];
  // (1) Fehlerprotokoll
  const prot = protokollAuswerten("2026-12-04 13:51:22 | Bild | gespeichert in Bilder/Depot-Kompass\n2026-11-19 17:27:14 | Wächter | setzen=true · Länge 1513 · vom Handy erlaubt=false · geplant=true · Grund= · Android 17 (API 37)");
  if (prot.length !== 1 || prot[0].code !== "DK-02") f.push("Protokoll: " + JSON.stringify(prot.map((e) => e.code)));
  if (protokollAuswerten("2026-12-05 01:00:00 | Wächter | setzen=true · Länge 900 · vom Handy erlaubt=true · geplant=true · Grund= · Android 17 (API 37)").length) f.push("Wächter-Erfolg zählt als Fehler");
  // (2) TR-Import Hebelprodukt (Zeilenaufbau wie TR-Transaktionsexport)
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  const TURBO = "DE000TURB0A7";
  const tr = '"datetime","date","account_type","category","type","asset_class","name","symbol","shares","price","amount","fee","tax","currency","original_amount","original_currency","fx_rate","description","transaction_id","counterparty_name","counterparty_iban","payment_reference","mcc_code"\n'
    + `"2026-11-24T10:00:00Z","2026-11-24","DEFAULT","TRADING","BUY","DERIVATIVE","Long 105,5 $","${TURBO}","20.0000000000","5.0000000000","-100.00","-1.00","","EUR","","","","Buy trade ${TURBO} Open End Turbo auf NVIDIA","t2","","","",""\n`;
  ui.seite = "daten"; ui.vorschau = erkennen(tr, "Transaktionsexport.csv"); zeichnen();
  document.querySelector('[data-umfang="alles"]')?.click(); vorschauUebernehmen(); oeffnen(Object.keys(S.depots)[0]);
  const t = D.instrumente[TURBO];
  if (t?.basisName !== "NVIDIA") f.push("TR-Basiswert aus Beschreibung: " + t?.basisName);
  const pn = positionen().liste.find((x) => x.id === TURBO)?.name;
  if (pn !== "NVIDIA Long 105,5 $") f.push("Positionsname: " + pn);
  if (derivatAusName("Long 105,5 $").basispreis !== 105.5) f.push("Basispreis aus TR-Name: " + derivatAusName("Long 105,5 $").basispreis);
  // Onvista (Attrappe, Aufbau wie api.onvista.de): BV 0,1, Basispreis 105,5 USD; EUR/USD am Kauftag 24.11. = 1,09582 (Kraken-Tagesschluss)
  window.__derivat = { [TURBO]: { bid: { last: 2.9, datetimeLast: "2026-12-04T21:55:00.000+00:00" }, ask: { last: 2.91 }, derivativesDetails: { nameExerciseRight: "CALL", quanto: false },
    derivativesIssuer: { name: "Testbank" }, derivativesUnderlyingList: { list: [{ coverRatio: 0.1, isoCurrency: "USD", instrument: { isin: "US67066G1040", name: "NVIDIA" },
      derivativesBarrierList: { list: [{ typeBarrier: "KNOCK_OUT", barrier: 105.5 }, { typeBarrier: "STRIKE", barrier: 105.5 }] } }] } } };
  window.__tageskurse = { "EURUSD=X": { chart: { result: [{ timestamp: [1795392000, 1795478400], indicators: { quote: [{ close: [1.09035, 1.09582] }] } }] } } };
  await derivatAktualisieren(t);
  if (t.derivat?.basisName !== "NVIDIA") f.push("Derivat-Basiswert: " + JSON.stringify(t.derivat));
  // Sollwert Python: 105,5 × 0,1 / (1,09582 × 5) + 1 = 2,92549871329233
  if (!(Math.abs((t.derivat?.kaufHebel ?? 0) - 2.92549871329233) < 1e-9)) f.push("Hebel beim Kauf: " + t.derivat?.kaufHebel + " " + JSON.stringify(t.derivat?.kaufHebelInfo));
  const zl = zeile(positionen().liste.find((x) => x.id === TURBO));
  if (!/Hebel beim Kauf 2,93×/.test(zl)) f.push("Positionszeile ohne Kaufhebel");
  ui.seite = "positionen"; ui.ansicht = "heatmap"; zeichnen();
  const html = (typeof heatmap === "function" ? heatmap(positionen().liste, positionen().summe || 1) : "");
  if (!/NVIDIA Long 105,5 \$<span> · Hebel 2,93×<\/span>/.test(html)) f.push("Heatmap-Kachel ohne Basiswert/Hebel: " + (html.match(/<b>[^]*?<\/b>/) || [""])[0].slice(0, 160));
  // (3) Notiz mit Rechner-Plan: Kurs vom 21.11. -> nach Aktualisieren heute
  S.notizen = [{ id: "n1", titel: "Bitcoin USD", text: "", rechner: { richtung: "long", broker: "zertifikat", titel: "Bitcoin USD", einstieg: "42.000", basis: "frei",
    basisFrei: { name: "Bitcoin USD", symbol: "BTC-USD", waehrung: "USD", punkte: [["2026-11-14", 60000], ["2026-11-21", 58753]] }, kursJetzt: 58753, kursAktuell: "58.753 USD", kursDatum: "2026-11-21" } },
    { id: "n2", titel: "Turbo", text: "", rechner: { richtung: "long", titel: "Turbo", einstieg: "5", basis: "d:" + S.aktiv + ":" + TURBO, kursJetzt: 5 } }];
  t.kurs = 4.55; t.kursDatum = "2026-12-04";
  window.__verlauf = { "BTC-USD": { chart: { result: [{ meta: { regularMarketPrice: 44793.6, currency: "USD" }, timestamp: [1795824000, 1796342400], indicators: { quote: [{ close: [59323.2, 45432.7] }] } }] } } };
  // Tageskerzen Kraken XBTUSD (abgerufen 05.12.): 03.12. O 58865,9 H 59557,2 T 50731,9 S 52760,7 · 04.12. O 52760,7 H 53518,3 T 42500 S 45432,7
  ui.hebelVerlauf = { "BTC-USD|6m": [["2026-11-21", 58753, null, null, null, null]] };   // alter Stand im Speicher
  window.__zeitraum = { "BTC-USD|6m": { chart: { result: [{ meta: { regularMarketPrice: 44793.6, currency: "USD" }, timestamp: [1796256000, 1796342400],
    indicators: { quote: [{ open: [58865.9, null], high: [59557.2, null], low: [50731.9, null], close: [52760.7, null], volume: [21714.7, null] }] } }] } },
    // Yahoo-Fall 04.12.: Tageskerze leer -> aus Stundenkerzen bauen (hier Kraken 4-Std.-Kerzen 04.12., zusammen = Kraken-Tageskerze oben)
    "BTC-USD|1w": { chart: { result: [{ timestamp: [1796342400, 1796356800, 1796371200, 1796385600, 1796400000, 1796414400], indicators: { quote: [{
      open: [52760.7, 51943.1, 50542.9, 51031.2, 51087.9, 48700.3], high: [53518.3, 52570, 51830.8, 52618.4, 51391.2, 48954.9],
      low: [51659.1, 50101, 50019.2, 50672, 48555.6, 42500], close: [51943, 50559.3, 51035.5, 51088.2, 48704.4, 45432.7], volume: [1507.7, 2037, 2024.6, 2112.4, 4220.3, 9335.3] }] } }] } } };
  const n = await notizKurseAktualisieren(), r = S.notizen[0].rechner;
  const zk = hebelKurse(r, hebelBasis(r));
  const t4 = zk.punkte.at(-1) || [];
  if (zk.art !== "Tageskurse" || zk.punkte.length !== 2 || t4[0] !== "2026-12-04" || t4[1] !== 45432.7 || t4[2] !== 52760.7 || t4[3] !== 53518.3 || t4[4] !== 42500)
    f.push("Notiz-Chart (leere Tageskerze aus Stunden) falsch: " + JSON.stringify(zk.punkte));
  if (!/Tief .* am 04\.12\.26/.test(zeitraumText(hebelBasis(r), zk))) f.push("Notiz-Chart Tief fehlt: " + zeitraumText(hebelBasis(r), zk));
  if (n !== 2) f.push("Notizen aktualisiert: " + n);
  if (r.kursJetzt !== 44793.6 || hebelJetzt(r) !== 44793.6) f.push("Notiz Jetzt-Kurs: " + r.kursJetzt);
  if (r.basisFrei.punkte.at(-1)[0] !== "2026-12-04" || r.basisFrei.punkte.at(-1)[1] !== 45432.7) f.push("Notiz-Linie: " + JSON.stringify(r.basisFrei.punkte.at(-1)));
  if (r.kursDatum !== heute() || r.einstieg !== "42.000") f.push("Notiz Datum/Plan: " + r.kursDatum + " " + r.einstieg);
  if (S.notizen[1].rechner.kursJetzt !== 4.55) f.push("Notiz mit Depot-Basis: " + S.notizen[1].rechner.kursJetzt);
  if (!String(kurseAktualisieren).includes("notizKurseAktualisieren")) f.push("Aktualisieren ruft Notiz-Charts nicht auf");
  // (4) 0.95 (Fehlerliste 05.12., Screenshot): Turbo DE000TURB0B5 hieß nur „Long 48,85 $“, Art „Zertifikat“, kein Hebel.
  //     Echte Daten 05.12.: Onvista-Suche (Name, KNOCKOUT_CERTIFICATE), Onvista-Derivatdaten LEER; Yahoo SPCX Schluss 04.12. 132,01 USD,
  //     EUR/USD 04.12. 1,0813149213790894 (Yahoo); Geldkurs Onvista Stuttgart 04.12. 8,01 €; Kauf 10 × 8,50 € (erfunden), Kauftag hier 04.12. (Testannahme).
  //     Sollwerte Python (Decimal): BV roh 0,10415 -> 0,1 · Kaufhebel 48,85×0,1/(1,0813149213790894×8,5)+1 = 1,53148797911710 · heute 132,01×0,1/1,0813149213790894/8,01 = 1,52413037706862
  const SX = "DE000TURB0B5", OVN = "OPEN END TURBO CALL-OPTIONSSCHEIN MIT SL AUF SPACE EXPLORATION TECHNOLOGIES A";
  if (basisAusText(OVN, true) !== "Space Exploration Technologies") f.push("basisAusText Onvista: " + basisAusText(OVN, true));
  if (basisAusText("Buy trade DE000TURB0A7 Open End Turbo auf NVIDIA") !== "NVIDIA") f.push("basisAusText TR: " + basisAusText("Buy trade DE000TURB0A7 Open End Turbo auf NVIDIA"));
  if (basisAusText("Mini Future Long auf Apple Inc. 150,5 USD") !== "Apple Inc") f.push("basisAusText mit Basispreis: " + basisAusText("Mini Future Long auf Apple Inc. 150,5 USD"));
  if (basisAusText("Buy trade DE000TURB0B5 Long 48,85 $") !== "") f.push("basisAusText ohne „auf“: " + basisAusText("Buy trade DE000TURB0B5 Long 48,85 $"));
  const tr2 = tr.split("\n")[0] + "\n" + `"2026-12-04T15:00:00Z","2026-12-04","DEFAULT","TRADING","BUY","DERIVATIVE","Long 48,85 $","${SX}","10.0000000000","8.5000000000","-85.00","","","EUR","","","","Buy trade ${SX} Long 48,85 $","t95","","","",""\n`;
  ui.seite = "daten"; ui.vorschau = erkennen(tr2, "Transaktionsexport.csv"); zeichnen();
  document.querySelector('[data-umfang="alles"]')?.click(); vorschauUebernehmen(); oeffnen(Object.keys(S.depots)[0]);
  const sx = D.instrumente[SX];
  if (!sx || sx.art !== "Zertifikat" || sx.basisName) f.push("SpaceX-Import (wie am Handy): " + JSON.stringify(sx));
  window.__suche = { kurse: {}, yahoo: { "Space Exploration Technologies": [{ symbol: "SPCX" }, { symbol: "SPCX.TO" }, { symbol: "SPX.DE" }] },
    onvista: { [SX]: [{ entityType: "DERIVATIVE", entitySubType: "KNOCKOUT_CERTIFICATE", isin: SX, name: OVN }] } };
  window.__derivat = { [SX]: null };
  window.__zeitraum = { "SPCX|1t": { chart: { result: [{ meta: { regularMarketPrice: 132.01, currency: "USD", regularMarketTime: 1796418000 }, timestamp: [1796418000], indicators: { quote: [{ close: [132.01] }] } }] } } };
  window.__tageskurse = { "EURUSD=X": { chart: { result: [{ timestamp: [1796256000, 1796342400], indicators: { quote: [{ close: [1.0844104290008545, 1.0813149213790894] }] } }] } } };
  S.einstellungen.eurUsd = { kurs: 1.0813149213790894, datum: "2026-12-04" };
  sx.kurs = 8.01; sx.kursDatum = "2026-12-04";
  await derivatAktualisieren(sx);
  if (sx.art !== "Knock-out") f.push("Art nach Onvista: " + sx.art);
  if (sx.derivat?.basisName !== "Space Exploration Technologies" || sx.derivat?.basisTicker !== "SPCX") f.push("SpaceX-Basiswert: " + JSON.stringify(sx.derivat));
  const pnx = positionen().liste.find((x) => x.id === SX)?.name;
  if (pnx !== "Space Exploration Technologies Long 48,85 $") f.push("SpaceX-Positionsname: " + pnx);
  if (!(Math.abs((sx.derivat?.kaufHebel ?? 0) - 1.53148797911710) < 1e-9) || !sx.derivat?.kaufHebelInfo?.bvErmittelt) f.push("SpaceX Hebel beim Kauf: " + sx.derivat?.kaufHebel + " " + JSON.stringify(sx.derivat?.kaufHebelInfo));
  if (!(Math.abs((sx.derivat?.hebel ?? 0) - 1.52413037706862) < 1e-9)) f.push("SpaceX Hebel heute: " + sx.derivat?.hebel);
  const hx = heatmap(positionen().liste, positionen().summe || 1);
  if (!/Space Exploration Technologies Long 48,85 \$<span> · Hebel 1,53×<\/span>/.test(hx)) f.push("SpaceX-Heatmap: " + (hx.match(/Space[^<]*<span>[^<]*/) || ["fehlt"])[0]);
  ui.seite = "positionen"; ui.detail = SX; zeichnen();
  const det = document.querySelector("#inhalt")?.textContent || "";
  if (!/Hebel beim Kauf\s*1,53×/.test(det)) f.push("Detailseite ohne Hebel beim Kauf");
  if (!/Hebel heute\s*1,52×/.test(det)) f.push("Detailseite ohne Hebel heute");
  if (!document.querySelector('#inhalt [data-derivat-feld="basisNameHand"]')) f.push("Feld Basiswert (Name) fehlt");
  // Name von Hand geht vor
  sx.derivat.basisNameHand = "SpaceX";
  if (posName(sx, SX) !== "SpaceX Long 48,85 $") f.push("Name von Hand: " + posName(sx, SX));
  ui.detail = null; window.__suche = null;
  window.__verlauf = null; window.__derivat = null; window.__tageskurse = null; window.__zeitraum = null; ui.hebelVerlauf = {};
  return f;
}
async function neu093Test() {
  const f = [], nah = (a, b, e = 0.006) => a != null && Math.abs(a - b) <= e;
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; S.einstellungen.nachkaufGebuehr = "1"; oeffnen("d1"); ui.einfuehrung = null;
  D.instrumente = { A: { name: "Test Solar AG", art: "Aktie", ticker: "TSOL", kurs: 48, waehrung: "EUR" },
    K: { name: "Long 100 $", art: "Knock-out", kurs: 4.55, derivat: { richtung: "long", basispreis: 100, ko: 100, basisKurs: 150, fx: 1.1, bv: 0.1, geld: 4.55, basisTicker: "TUND", basisName: "Test Under", basisWaehrung: "USD" } } };
  D.buchungen = [{ nr: 1, typ: "kauf", datum: "2026-11-02", instrument: "A", konto: "K", stueck: 10, kurs: 50, gebuehr: 1 },
    { nr: 2, typ: "kauf", datum: "2026-11-16", instrument: "A", konto: "K", stueck: 10, kurs: 40, gebuehr: 1 },
    { nr: 3, typ: "verkauf", datum: "2026-11-20", instrument: "A", konto: "K", stueck: 5, kurs: 45, gebuehr: 1 },
    { nr: 4, typ: "kauf", datum: "2026-11-10", instrument: "K", konto: "K", stueck: 100, kurs: 4, gebuehr: 1 }];
  ui.tradeZ = { A: "3m", K: "3m" };
  ui.tradeVerlauf = { "TSOL|3m": [["2026-10-30", 52], ["2026-11-02", 50], ["2026-11-10", 44], ["2026-11-16", 40], ["2026-11-20", 45], ["2026-12-01", 47], ["2026-12-03", 48]],
                      "TUND|3m": [["2026-11-03", 140], ["2026-11-10", 144], ["2026-11-20", 148], ["2026-12-03", 150]] };
  const p = positionen().liste.find((x) => x.id === "A");
  if (!p || !nah(p.einstand, 676.5) || p.stueck !== 15) f.push(`Position A: ${p?.stueck} Stk, Einstand ${p?.einstand} statt 15 / 676,5`);
  ui.detail = "A"; zeichnen();
  const svg = document.querySelector('#inhalt [data-trade-svg="A"]');
  if (!svg) f.push("Mein-Trade-Chart fehlt (Aktie)");
  else {
    const txt = svg.textContent;
    if (!/Ø Einstand 45,1\b/.test(txt)) f.push("Ø-Einstand-Linie: " + txt);
    if (!/Break-even 45,56/.test(txt)) f.push("Break-even-Linie: " + txt);
    const plus = svg.querySelectorAll('path[fill="var(--plus)"]').length, minus = svg.querySelectorAll('path[fill="var(--minus)"]').length;
    if (plus !== 2 || minus !== 1) f.push(`Marken Kauf/Verkauf ${plus}/${minus} statt 2/1`);
    const r = svg.getBoundingClientRect();
    svg.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: r.left + r.width * 0.3, clientY: r.top + r.height / 2 }));
    if (!(ui.tradeTipp?.id === "A" && ui.tradeTipp.kurs > 0)) f.push("Antippen im Chart setzt keine Linie");
  }
  const g = tradeBeiKurs(p, D.instrumente.A, 60);
  if (!g || !nah(g.gv, 214.5) || !nah(g.gvPct, 31.7073, 0.001)) f.push(`G/V bei 60: ${g?.gv} / ${g?.gvPct}`);
  const setze = (art, kurs) => { ui.tradeTipp = { id: "A", kurs }; zeichnen(); const e = document.querySelector('#inhalt [data-trade-kurs="A"]'); if (e) e.value = String(kurs).replace(".", ",");
    const k = document.querySelector(`#inhalt [data-trade-setzen="${art}"][data-trade-id="A"]`); if (!k) f.push("Knopf " + art + " fehlt"); else k.click(); };
  setze("ziel", 60); setze("stop", 40);
  const pl = D.instrumente.A.ausstieg || [];
  if (pl.length !== 2 || pl[0].kurs !== 60 || pl[1].kurs !== 40) f.push("Ausstiegslinien: " + JSON.stringify(pl));
  if (!/1,50? : 1/.test(document.querySelector("#trade-karte")?.textContent || "")) f.push("Chance : Risiko 1,5 : 1 fehlt");
  document.querySelector('#inhalt [data-trade-alle="A"]')?.click();
  const al = alarme().filter((a) => a.bezug === `p:${S.aktiv}:A`);
  if (al.length !== 2 || !al.some((a) => a.art === "ueber" && a.wert === 60) || !al.some((a) => a.art === "unter" && a.wert === 40)) f.push("Alarme Aktie: " + JSON.stringify(al));
  if (!(wachterWerte().find((w) => w.ticker === "TSOL")?.marken.length === 2)) f.push("Hintergrund bekommt die 2 Alarme nicht");
  const stopId = pl.find((a) => a.art === "stop")?.id;
  document.querySelector(`#inhalt [data-trade-weg="${stopId}"]`)?.click();
  if ((D.instrumente.A.ausstieg || []).length !== 1 || alarme().filter((a) => a.bezug === `p:${S.aktiv}:A`).length !== 1) f.push("Linie löschen nimmt Alarm nicht mit");
  // Hebelprodukt: Basiswert-Chart mit Knock-out, Kauf auf Basiswert-Kurs des Tages
  const pk = positionen().liste.find((x) => x.id === "K");
  ui.detail = "K"; zeichnen();
  const sk = document.querySelector('#inhalt [data-trade-svg="K"]');
  if (!sk) f.push("Mein-Trade-Chart fehlt (Hebelprodukt)");
  else if (!/Knock-out 100\b/.test(sk.textContent)) f.push("Knock-out-Linie fehlt: " + sk.textContent);
  const dK = tradeDaten(pk, D.instrumente.K, "K");
  if (dK.marken.length !== 1 || dK.marken[0].v !== 144) f.push("Kauf-Marke Basiswert: " + JSON.stringify(dK.marken.map((m) => m.v)));
  const g2 = tradeBeiKurs(pk, D.instrumente.K, 160), g3 = tradeBeiKurs(pk, D.instrumente.K, 95);
  if (!g2 || !nah(g2.gv, 139, 0.01)) f.push(`Hebel G/V bei 160: ${g2?.gv}`);
  if (!g3?.ko || !nah(g3.gv, -401)) f.push("Knock-out bei 95 nicht erkannt");
  D.instrumente.K.ausstieg = [{ id: "tk1", art: "stop", kurs: 120 }]; zeichnen();
  document.querySelector('#inhalt [data-trade-alarm="tk1"]')?.click();
  const ak = alarme().find((a) => a.bezug === `b:${S.aktiv}:K`);
  if (!ak || ak.art !== "unter" || !nah(ak.wert, 109.090909, 0.0001)) f.push("Alarm Basiswert: " + JSON.stringify(ak));
  const wk = alarmWert(`b:${S.aktiv}:K`);
  if (!wk || wk.kennung !== "TUND" || !nah(wk.kurs, 136.3636, 0.001)) f.push("alarmWert Basiswert: " + JSON.stringify(wk));
  if (!/Mein Trade/.test(tradeText("K")) && !/Ausstiegsplan/.test(tradeText("K"))) f.push("Plan-Text leer");
  // Beträge aus (alles): keine Kurse in den Linien
  ui.verdeckt = true; S.einstellungen.verstecken = "alles"; zeichnen();
  const sv = document.querySelector('#inhalt [data-trade-svg="K"]');
  if (sv && /\d/.test([...sv.querySelectorAll("text:not(.achse)")].map((t) => t.textContent).join(" ").replace(/Break-even|Knock-out/g, ""))) f.push("Beträge aus: Zahlen im Chart sichtbar");
  // 0.111: in Kerzen UND Linie keine Beträge; die Zeitachse (nur Datum/Uhrzeit) darf bleiben
  for (const m of ["kerzen", "linie"]) { chartModellSetzen(m); zeichnen(); const s2 = document.querySelector('#inhalt [data-trade-svg="K"]');
    const ax = s2 ? [...s2.querySelectorAll("text.achse")].map((t) => t.textContent) : [];
    if (s2 && /\d/.test([...s2.querySelectorAll("text:not(.achse)")].map((t) => t.textContent).join(" ").replace(/Break-even|Knock-out/g, ""))) f.push(`Beträge aus (${m}): Zahlen im Chart sichtbar`);
    if (ax.some((t) => !/^[\d.,:/\s]+(AM|PM)?$/i.test(t.trim()))) f.push(`Zeitachse (${m}) enthält mehr als Datum/Uhrzeit: ${ax.join("|")}`); }
  chartModellSetzen("kerzen");
  ui.verdeckt = false; S.einstellungen.verstecken = undefined; ui.detail = null; ui.tradeTipp = null;
  // Trade Republic (Test-Datei 6, Daytrading): nur der AKTUELLE Trade, nicht alle alten Runden.
  // Sollwerte aus der CSV in Python: Palantir 157 Buchungen, zuletzt 0 am 28.10., dann 1 Kauf 119 @ 83,50 (+1 €);
  // Tesla 229 Buchungen, zuletzt 0 am 29.10., dann 1 Kauf 26 @ 376,07 (+1 €). Ø 83,5084 / 376,1085.
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null; ui.tradeZ = {}; ui.tradeVerlauf = {};
  await importiere(await datei("6_traderepublic_daytrading.csv", "grosstest/"), "Transaktionsexport.csv");
  for (const [isin, st, ein, tag, kurs, oe] of [["US69608A1088", 119, 9937.5, "2026-11-01", 83.5, "83,51"], ["US88160R1014", 26, 9778.82, "2026-10-30", 376.07, "376,1"]]) {
    const pt = positionen().liste.find((x) => x.id === isin);
    if (!pt || pt.stueck !== st || !nah(pt.einstand, ein)) { f.push(`TR ${isin}: ${pt?.stueck} / ${pt?.einstand} statt ${st} / ${ein}`); continue; }
    const tb = tradeBuchungen(isin);
    if (tb.length !== 1 || tb[0].datum !== tag || +tb[0].kurs !== kurs) f.push(`TR ${isin}: aktueller Trade ${tb.length} Buchungen (${tb.map((b) => b.datum).slice(0, 3)}) statt 1 Kauf am ${tag}`);
    ui.detail = isin; zeichnen();
    const sv = document.querySelector(`#inhalt [data-trade-svg="${isin}"]`);
    if (!sv) { f.push(`TR ${isin}: Mein-Trade-Chart fehlt`); continue; }
    const mk = sv.querySelectorAll('path[fill="var(--plus)"]').length + sv.querySelectorAll('path[fill="var(--minus)"]').length;
    if (mk !== 1) f.push(`TR ${isin}: ${mk} Marken statt 1`);
    if (!sv.textContent.includes("Ø Einstand " + oe)) f.push(`TR ${isin}: Ø-Linie ${sv.textContent}`);
  }
  ui.detail = null;
  return f;
}

async function neu092Test() {
  const f = [], nah = (a, b, e = 0.006) => Math.abs(a - b) <= e;
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  const kopf = '"datetime","date","account_type","category","type","asset_class","name","symbol","shares","price","amount","fee","tax","currency","original_amount","original_currency","fx_rate","description","transaction_id","counterparty_name","counterparty_iban","payment_reference","mcc_code"';
  const z = (n, d, kat, typ, art, name, isin, st, kurs, betrag, geb = "") =>
    [d + "T10:00:00.000Z", d, "DEFAULT", kat, typ, art, name, isin, st, kurs, betrag, geb, "", "EUR", "", "", "", "", "t92-" + n, "", "", "", ""].map((x) => `"${x}"`).join(",");
  const csv = [kopf,
    z(1, "2026-11-02", "CASH", "TRANSFER_INBOUND", "", "", "", "", "", "1000.00"),
    z(2, "2026-11-18", "CASH", "IPO_SUBSCRIPTION", "STOCK", "Test IPO AG", "US000TEST921", "", "", "-400.00", "-1.00"),
    z(3, "2026-11-19", "TRADING", "BUY", "STOCK", "Test IPO AG", "US000TEST921", "3", "49.99", ""),
    z(4, "2026-11-19", "CASH", "IPO_SUBSCRIPTION", "STOCK", "Test IPO AG", "US000TEST921", "", "", "250.00"),
    z(5, "2026-11-20", "TRADING", "SELL", "STOCK", "Test IPO AG", "US000TEST921", "-3", "55.00", "165.00", "-1.00"),
    z(6, "2026-11-23", "TRADING", "BUY", "STOCK", "Test Chip AG", "US000TEST922", "2", "100.00", "-200.00", "-1.00"),
    z(7, "2026-11-24", "TRADING", "SELL", "STOCK", "Test Chip AG", "US000TEST922", "-2", "99.00", "198.00", "-1.00"),
    z(8, "2026-11-24", "TRADING", "BUY", "DERIVATIVE", "Long 50 $", "DE000TEST923", "10", "5.00", "-50.00", "-1.00")].join("\n");
  await importiere(csv, "Transaktionsexport.csv");
  oeffnen("d1");
  const k = kontoStand();
  if (!k || !nah(k.stand, 958)) f.push(`IPO: Konto ${k?.stand} statt 958`);
  if (k && (!nah(k.aus, 0) || !nah(k.ein, 1000))) f.push(`IPO: Vorauszahlung als Aus-/Einzahlung gezählt (aus ${k.aus}, ein ${k.ein})`);
  const ipoKauf = D.buchungen.find((b) => b.typ === "kauf" && b.kasse === -150);
  if (!ipoKauf || !nah(+ipoKauf.gebuehr, 1)) f.push("IPO-Kauf falsch: " + JSON.stringify(ipoKauf));
  const ev = einsatzVerlauf(["d1"]);
  if (!ev || !nah(ev.einsatz.at(-1), 1000)) f.push(`IPO: eingesetzt ${ev?.einsatz.at(-1)} statt 1000`);
  // Kalender: nur Verkaeufe; offener Turbo zaehlt nicht
  const t = gvJeTag(["d1"]);
  if (Object.keys(t).sort().join() !== "2026-11-20,2026-11-24") f.push("Kalender-Tage: " + Object.keys(t).join());
  if (!nah(t["2026-11-20"]?.gv, 13.03) || !nah(t["2026-11-24"]?.gv, -4)) f.push(`Kalender: 20.11. ${t["2026-11-20"]?.gv} / 24.11. ${t["2026-11-24"]?.gv}`);
  if (t["2026-11-24"]?.liste?.length !== 1 || t["2026-11-24"].liste[0].name !== "Test Chip AG") f.push("Tagesdetail 24.11.: " + JSON.stringify(t["2026-11-24"]?.liste));
  ui.kalArt = "gv"; ui.gvMonat = "2026-10"; zeige("kalender");
  if (!document.querySelector("#inhalt .gvraster")) f.push("Gewinn-Kalender nicht angezeigt");
  if (document.querySelector("#inhalt .gvraster") && !/Trefferquote ges\.\s*50,00\s*%/.test(document.querySelector("#inhalt").textContent.replace(/ /g, " ")))
    f.push("Trefferquote gesamt fehlt oder falsch (Monat ohne Verkäufe)");
  ui.gvMonat = "2026-11"; ui.gvTag = null; zeichnen();
  const tagKnopf = document.querySelector('#inhalt [data-gvtag="2026-11-24"]');
  if (document.querySelector("#inhalt .gvraster")) {
    if (!tagKnopf) f.push("24.11. nicht antippbar");
    else { tagKnopf.click(); await new Promise((r) => setTimeout(r, 30));
      const det = document.querySelector("#inhalt .gvdetail");
      if (!det || !/Test Chip AG/.test(det.textContent) || /Long 50/.test(det.querySelector("table").textContent) || !/Am selben Tag gekauft: .*Long 50/.test(det.textContent.replace(/\s+/g, " "))) f.push("Tagesdetail zeigt falsche Verkäufe: " + (det?.textContent || "keins")); }
    if (document.querySelector('#inhalt [data-gvtag="2026-11-23"]')) f.push("23.11. (nur Kauf) als Handelstag");
  }
  // Reparatur: Stand von 0.91 (Vorauszahlung als Auszahlung, Zuteilung ohne Geld)
  const alt = { version: 2, aktiv: "d1", depots: { d1: Object.assign(neuesDepot("Alt", "eigen"), { instrumente: { I: { name: "Test IPO AG", art: "Aktie" } }, buchungen: [
    { nr: 1, typ: "einzahlung", kontobewegung: true, datum: "2026-11-02", betrag: 1000, gebuehr: 0, steuer: 0, notiz: "", konto: "Trade Republic", ref: "tr:a1" },
    { nr: 2, typ: "auszahlung", kontobewegung: true, datum: "2026-11-18", betrag: -400, gebuehr: 1, steuer: 0, notiz: "", konto: "Trade Republic", ref: "tr:a2" },
    { nr: 3, typ: "kauf", datum: "2026-11-19", instrument: "I", konto: "Trade Republic", stueck: 3, kurs: 49.99, gebuehr: 0, steuer: 0, kasse: null, ref: "tr:a3" },
    { nr: 4, typ: "einzahlung", kontobewegung: true, datum: "2026-11-19", betrag: 250, gebuehr: 0, steuer: 0, notiz: "", konto: "Trade Republic", ref: "tr:a4" }] }) } };
  S = alsGesamtstand(JSON.parse(JSON.stringify(alt))); oeffnen("d1");
  const k2 = kontoStand();
  if (!k2 || !nah(k2.stand, 849) || D.buchungen.length !== 2) f.push(`Reparatur alter Stand: Konto ${k2?.stand} statt 849, ${D.buchungen.length} Buchungen statt 2`);
  // nicht eindeutig -> nichts anfassen
  const alt2 = JSON.parse(JSON.stringify(alt)); alt2.depots.d1.buchungen[3].betrag = 260;
  S = alsGesamtstand(alt2); oeffnen("d1");
  if (D.buchungen.length !== 4 || D.buchungen.find((b) => b.typ === "kauf").kasse != null) f.push("Reparatur greift ohne passenden Betrag");
  return f;
}

async function neu090Test() {
  const f = [], nah = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  // 1. Split-Verhaeltnis lesen
  if (splitVerhaeltnis("4:1")?.faktor !== 4) f.push("Split 4:1 nicht Faktor 4");
  if (!nah(splitVerhaeltnis("1:10")?.faktor, 0.1)) f.push("Split 1:10 nicht Faktor 0,1");
  if (splitVerhaeltnis("abc") || splitVerhaeltnis("1:1") || splitVerhaeltnis("0:3")) f.push("Split: ungueltiges Verhaeltnis angenommen");
  // 2. Split ueber das echte Formular
  D.instrumente.X = { name: "Testaktie", art: "Aktie" };
  D.buchungen.push({ nr: 1, typ: "kauf", datum: "2026-01-10", instrument: "X", konto: "", stueck: 10, kurs: 100, gebuehr: 1, steuer: 0 });
  const formular = (werte) => {
    ui.formular = {}; ui.seite = "positionen"; zeichnen();
    const fo = document.getElementById("buchung-form");
    for (const [k, v] of Object.entries(werte)) fo.elements[k].value = v;
    fo.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  };
  const pos = () => positionen().liste.find((p) => p.id === "X") || { stueck: 0, einstand: 0 };
  formular({ typ: "split", datum: "2026-02-01", instrument: "Testaktie", konto: "", split: "4:1" });
  await new Promise((r) => setTimeout(r, 50));
  if (!nah(pos().stueck, 40) || !nah(pos().einstand, 1001)) f.push(`Split 4:1: ${pos().stueck} Stück / ${pos().einstand} € statt 40 / 1001`);
  const sb = D.buchungen.find((b) => b.split);
  if (!sb || typName(sb) !== "Aktiensplit 4:1" || sb.einstand !== 0) f.push("Split-Buchung falsch gespeichert: " + JSON.stringify(sb));
  D.buchungen.push({ nr: 9, typ: "kauf", datum: "2026-02-10", instrument: "X", konto: "", stueck: 10, kurs: 30, gebuehr: 0, steuer: 0 });
  formular({ typ: "split", datum: "2026-03-01", instrument: "Testaktie", konto: "", split: "1:10" });
  await new Promise((r) => setTimeout(r, 50));
  if (!nah(pos().stueck, 5) || !nah(pos().einstand, 1301)) f.push(`Split 1:10: ${pos().stueck} Stück / ${pos().einstand} € statt 5 / 1301`);
  if (stueckVor(D, "X", "2026-02-05") !== 40) f.push("stueckVor nach Split: " + stueckVor(D, "X", "2026-02-05"));
  const ev = einsatzVerlauf(["d1"]);
  if (ev && Math.max(...ev.einsatz) > 1301.5) f.push("Split zählt als eingesetztes Geld: " + Math.max(...ev.einsatz));
  ui.seite = "buchungen"; ui.formular = null; zeichnen();
  if (!/Aktiensplit 4:1/.test(document.getElementById("inhalt").textContent)) f.push("Split nicht in der Buchungsliste");
  // 3. Sparplan: Faelligkeit, Buchen, Ueberspringen
  const h = new Date(heute() + "T12:00Z"), ab = new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() - 2, 1)).toISOString().slice(0, 10);
  const erwartet = 2 + (h.getUTCDate() >= 2 ? 1 : 0);
  D.sparplaene = [{ id: "sp1", instrument: "X", konto: "", betrag: 25, gebuehr: 0.5, tag: 2, ab, erledigt: [] }];
  if (sparplanFaellig(D).length !== erwartet) f.push(`Sparplan fällig: ${sparplanFaellig(D).length} statt ${erwartet}`);
  zeige("buchungen");
  const erst = sparplanFaellig(D)[0], feld = document.querySelector(`[data-spar-kurs="${erst.key}"]`);
  if (!feld) f.push("Sparplan: Kursfeld fehlt"); else { feld.value = "50"; document.querySelector(`[data-spar-buchen="${erst.key}"]`).click(); }
  const sk = D.buchungen.find((b) => b.sparplan);
  if (!sk || !nah(sk.stueck, 0.5) || sk.datum !== erst.datum || sk.gebuehr !== 0.5) f.push("Sparplan-Kauf falsch: " + JSON.stringify(sk));
  if (sparplanFaellig(D).length !== erwartet - 1) f.push("Sparplan nach Buchen noch fällig");
  const zw = sparplanFaellig(D)[0]; document.querySelector(`[data-spar-skip="${zw.key}"]`)?.click();
  if (!D.sparplaene[0].erledigt.includes(zw.ym) || D.buchungen.filter((b) => b.sparplan).length !== 1) f.push("Sparplan überspringen bucht oder merkt falsch");
  if (!/1 Sparplan-Ausführung|Sparplan-Ausführungen/.test(startHinweise()) && sparplanFaellig(D).length) f.push("Start-Hinweis Sparplan fehlt");
  // 4. Fehler-Hinweis: erstes Mal nur merken, danach neue Fehler zeigen, Netzfehler nicht
  window.__protokoll = []; delete S.einstellungen.protokollGesehen; D.sparplaene = [];
  if (startHinweise()) f.push("Fehler-Hinweis beim ersten Mal");
  protokoll("Kurse", "Failed to fetch");
  if (/technische/.test(startHinweise())) f.push("Netzfehler zählt als technischer Fehler");
  protokoll("JS", "TypeError: x is undefined");
  if (!/1 technischen Fehler/.test(startHinweise())) f.push("Fehler-Hinweis fehlt: " + startHinweise());
  zeige("uebersicht"); document.querySelector("[data-fehler-weg]")?.click();
  if (startHinweise()) f.push("Fehler-Hinweis nach Ausblenden noch da");
  // 5. Chartmarken aus 52 Wochenkursen: Tiefs bei ~80 (3x), Hochs bei ~120, Kurs 100
  const punkte = [];
  for (let k = 0; k < 52; k++) punkte.push([1700000000 + k * 604800, 100 + 20 * Math.sin(k / 52 * 2 * Math.PI * 3.25 - Math.PI / 2) * -1]);
  const inst = { name: "Marke", art: "Aktie", kurs: 100, faktorEUR: 1, verlauf: { punkte } };
  const m = chartMarken(inst);
  if (!m || !m.unter.length || !m.ueber.length) f.push("Chartmarken: keine Zonen " + JSON.stringify(m && { u: m.unter, o: m.ueber }));
  else {
    if (!(m.unter[0].mittel < 100 && m.unter[0].mittel > 78)) f.push("Unterstützung falsch: " + m.unter[0].mittel);
    if (!(m.ueber[0].mittel > 100 && m.ueber[0].mittel < 122)) f.push("Widerstand falsch: " + m.ueber[0].mittel);
    if (!m.gd10 || !m.gd40) f.push("Gleitende Durchschnitte fehlen");
  }
  if (!/Chartmarken-Vorschlag/.test(chartMarkenKarte(inst))) f.push("Chartmarken-Karte fehlt");
  if (chartMarkenKarte({ ...inst, art: "Krypto" })) f.push("Chartmarken bei Krypto (dort gibt es Fibonacci)");
  if (chartMarken({ ...inst, verlauf: { punkte: punkte.slice(0, 10) } })) f.push("Chartmarken mit zu wenig Kursen");
  // 5b. Krypto-Paar, das Yahoo nicht kennt: altes Paar, alte Waehrung und alter Kurs bleiben
  { const altK = window.kursHolen; window.kursHolen = async () => null;
    ui.rechner = { richtung: "long", waehrung: "EUR", einstieg: "2,5", kursJetzt: 2.5, basis: "frei", basisFrei: { name: "XRP EUR", symbol: "XRP-EUR", waehrung: "EUR", punkte: [["2026-11-01", 2.4], ["2026-11-02", 2.5]] } };
    ui.notizReiter = "derivate"; zeige("notizen");
    const knopf = document.querySelector('[data-rechner-paar="CAD"]');
    if (!knopf) f.push("Paar-Knopf CAD fehlt"); else { knopf.click(); await new Promise((r) => setTimeout(r, 50)); }
    if (ui.rechner.basisFrei.symbol !== "XRP-EUR" || ui.rechner.waehrung !== "EUR" || ui.rechner.kursJetzt !== 2.5) f.push(`Unbekanntes Paar: ${ui.rechner.basisFrei.symbol} ${ui.rechner.waehrung} ${ui.rechner.kursJetzt}`);
    window.kursHolen = altK; ui.notizReiter = null; ui.rechner = null; }
  // 6. F6: Ad-hoc-Suche Deutsch immer, Englisch zusaetzlich
  const alt = window.sprache;
  if (adhocSuchen("SAP").length !== 1) f.push("Ad-hoc DE: nicht genau 1 Suche");
  window.sprache = () => "en";
  const en = adhocSuchen("SAP");
  window.sprache = alt;
  if (en.length !== 2 || !/hl=en-US/.test(en[1][0]) || !/inside information/.test(en[1][1])) f.push("Ad-hoc EN: " + JSON.stringify(en));
  return f;
}

async function englischTest() {
  const f = [];
  window.sprache = () => "en";
  window.__fehlend = new Set();
  const seiten = ["uebersicht", "positionen", "watchlist", "kalender", "news", "notizen", "mehr", "daten", "depots", "buchungen", "sicherheit",
                  "datenschutz", "einstellungen", "schluessel", "ki", "hinweise", "unterstuetzen", "webseiten", "sachwerte", "steuer", "feedback", "alarmeinst"];
  const namen = new Set(["Google News", "Yahoo Finance", "Depot-Kompass", "https://…/rss", "Finnhub", "Twelve Data", "Financial Modeling Prep", "Alpha Vantage", ".dksafe",
    "Binance", "Hyperliquid", "Bitunix", "Bybit", "OKX", "Kraken", "Bitget", "Coinbase"]);   // 0.127: Börsennamen (Eigennamen) in den Broker-Gruppen
  const namenMerken = () => {
    for (const d of Object.values(S.depots)) { namen.add(d.name); for (const i of Object.values(d.instrumente)) namen.add(i.name);
      for (const b of d.buchungen) { if (b.notiz) namen.add(b.notiz); } }
    for (const x of [...(S.notizen || []), ...(S.sachwerte || []), ...(S.watchlist || [])]) for (const v of Object.values(x)) if (typeof v === "string") namen.add(v);
  };
  for (const gross of [false, true]) {
    if (gross) {
      localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
      const namen = ["1_kraken_krypto_halten_ledgers.csv", "2_bitvavo_krypto_sparplan.csv", "3_okx_krypto_handel.csv", "4_scalable_etf_sparplan.csv",
                     "5_smartbroker_einzelwerte.csv", "6_traderepublic_daytrading.csv", "7_kursliste_wochenkurse.csv"];
      await dateienEinlesen(await Promise.all(namen.map(async (n) => { const t = await datei(n, "grosstest/"); return { name: n, text: async () => t }; })));
      for (let k = 0; ui.vorschau && k < 20; k++) vorschauUebernehmen();
    } else await beispielStand();
    S.sachwerte = [{ id: "s1", name: "Laptop", art: "Technik", kaufdatum: "2025-01-01", kaufpreis: 1200, verlust: 25, wert: null }];
    S.watchlist = [{ id: "w1", name: "Testwert", kennung: "TEST", art: "Aktie", kurs: 10, kaufMarke: 9, verkaufMarke: 12, aufgenommen: "2026-01-01" }];
    // 0.66: Marktstimmung mit Daten (Krypto alternative.me, Aktien VIX)
    S.stimmung = { stand: "2026-11-20T00:30:00Z", krypto: { wert: 12, stufe: "Extreme Angst", gestern: 10, woche: 28, monat: 55 }, vix: { wert: 28.44, d1: 15.8, d5: 30.1 } };
    S.notizen = [{ id: "n1", titel: "Plan", text: "x", datum: "2026-01-02T10:00:00Z", bezug: "", rechner: { richtung: "short", einstieg: "93", hebel: "10", stop: "102,3", ziel: "77" } }];
    S.notizen.push({ id: "n2", titel: "Plan", text: "x", datum: "2026-01-03T10:00:00Z", bezug: "", plan: { typ: "gewinn", daten: { art: "aktie", modus: "betrag", bestand: "3", einstand: "600", k1: "1.022", b1: "500" } } });
    localStorage.setItem("test-schluessel-openai", "sk-or-v1-abcdefabcdef1234"); (S.einstellungen.schluesselStatus ||= {}).openai = schluesselFormat("openai", "sk-or-v1-abcdefabcdef1234");
    ui.notiz = { id: "n2" }; try { zeichnen(); } catch (e) { f.push("Plan-Notiz: " + e.message); } ui.notiz = null;
    ui.nachkaufOffen = true; ui.nachkauf = { name: "Bitcoin", bestand: "0,005062", einstand: "98.972,23", kurs: "59.000", kursDatum: "2026-11-16", art: "krypto", budget: "500", ziel: "80.000", limit: "50.250", limit2: "45.000", ausstieg: "85000", trigger: "80000", gebuehrAn: true, gebuehr: "0,25" };
    ui.posgrOffen = true; ui.posgr = { art: "krypto", richtung: "long", einstieg: "59.000", stop: "56.050", maxverlust: "50", kapital: "5.000", ziel: "65.000", gebuehrAn: true, gebuehr: "0,25" }; ui.gewinnOffen = true; ui.gewinn = { name: "Bitcoin", art: "krypto", modus: "pct", bestand: "0,01353658", einstand: "73.947,61", k1: "80.000", a1: "50", k2: "90.000", a2: "25", gebuehrAn: true, gebuehr: "0,25" };
    S.einstellungen.eurUsd = { kurs: 1.0842, datum: "2026-11-16" }; ui.rechnerOffen = true; ui.rechner = { richtung: "long", einstieg: "100", hebel: "5" };
    for (const k of ["posgr", "gewinn", "nachkauf"]) { try { ui[k].waehrung = "usd"; zeige("notizen"); ui[k].waehrung = "eur"; } catch (e) { f.push("Dollar " + k + ": " + e.message); } }
    // 0.66: „Was ist neu“-Karte + Broker-Gebühren/Positionsgröße vorgeben im Rechner (auch übersetzt)
    WAS_NEU["Test"] = WAS_NEU["0.67"]; S.einstellungen.neuGesehen = "0.65";
    try { const altR = ui.rechner; ui.rechner = { einstieg: "57000", hebel: "3", richtung: "long", broker: "minifuture", koFix: "38000", basisFrei: { name: "Bitcoin USD", symbol: "BTC-USD", waehrung: "USD", punkte: [["2026-11-01", 60000], ["2026-11-08", 58000], ["2026-11-15", 57000]] }, basis: "frei" };
          ui.rechnerTreffer = [{ symbol: "BTC-USD", name: "Bitcoin USD", boerse: "CCC", art: "Cryptocurrency" }];
          for (const n of ["Bitcoin USD", "🔎 Bitcoin USD", "BTC-USD · USD", "BTC-USD · CCC · Cryptocurrency"]) namen.add(n);
          ui.notizReiter = "derivate"; zeige("notizen"); ui.rechner = Object.assign({}, ui.rechner, { broker: "zertifikat" }); zeichnen();
          ui.rechner = Object.assign({}, ui.rechner, { broker: "kraken", hebel: "20", koFix: "" }); zeichnen();
          ui.notizReiter = null; ui.rechnerTreffer = null; ui.rechner = altR; } catch (e) { f.push("Derivate-Reiter: " + e.message); }
    try { const alt = Object.assign({}, ui.posgr); Object.assign(ui.posgr, { gebuehrBroker: "sb_unicredit", risikoArt: "groesse", positionsgroesse: "250", waehrung: "eur" }); zeige("notizen");
          Object.assign(ui.posgr, { risikoArt: "eur", gebuehrBroker: "tr" }); zeige("notizen"); ui.posgr = alt; } catch (e) { f.push("Broker-Rechner: " + e.message); }
    ui.watch = "neu"; try { zeichnen(); } catch (e) { f.push("Watch-Formular: " + e.message); } ui.watch = null;
    // 0.62: Alarme - Reiter, Formular in allen vier Arten, Alarme im Watchlist-Eintrag
    try {
      S.alarme = [{ id: "ap", name: "Rücksetzer", bezug: "w:w1", art: "prozent", prozent: -10, basis: 10, an: true }, { id: "az", name: "Zone", bezug: "w:w1", art: "zone", von: 8, bis: 11, an: false }];
      ui.seite = "watchlist"; ui.watchReiter = "alarme"; ui.alarmImport = true; zeichnen(); ui.alarmImport = false;
      for (const art of ["unter", "ueber", "zone", "prozent"]) { ui.alarm = "neu"; ui.alarmEntwurf = { name: "", bezug: "w:w1", art, an: true }; zeichnen(); }
      ui.alarm = null; ui.alarmEntwurf = null; ui.watch = "w1"; zeichnen(); ui.watch = null; ui.watchReiter = null;
    } catch (e) { f.push("Alarme: " + e.message); }
    for (const p of positionen().liste.filter((x) => !x.ohneKurs).filter((x, n, l) => x === l.find((y) => y.gv < 0) || x === l.find((y) => y.gv > 0))) {
      ui.detail = p.id; try { zeichnen(); } catch (e) { f.push("Detail " + p.name + ": " + e.message); } }
    ui.detail = null;
    // 0.78: Krypto-Markt im Detail (ohne und mit Daten) + Depot-Anzeige in US-Dollar
    { const altA = S.aktiv; let kp = null;
      for (const dk of Object.keys(S.depots)) { oeffnen(dk); kp = positionen().liste.find((x) => kryptoKuerzel(D.instrumente[x.id])); if (kp) break; }
      if (kp) { const sym = kryptoKuerzel(D.instrumente[kp.id]), alt = S.kryptoMarkt; S.kryptoMarkt = {};
        try { ui.detail = kp.id; zeichnen(); if (!document.querySelector('[data-los="krypto-markt"]')) f.push("Krypto-Markt: Knopf fehlt im Detail");
              S.kryptoMarkt[sym] = kmTest(sym); zeichnen(); if (!document.querySelector("#inhalt .fibochart")) f.push("Krypto-Markt: Fibonacci-Chart fehlt");
              ui.verdeckt = true; zeichnen(); ui.verdeckt = false; } catch (e) { f.push("Krypto-Markt: " + e.message); }
        S.kryptoMarkt = alt; ui.detail = null; ui.verdeckt = false; } else if (gross) f.push("Krypto-Markt: kein Krypto-Wert im Testdepot");
      oeffnen(altA); }
    try { S.einstellungen.anzeigeWaehrung = "USD"; zeige("uebersicht"); const t = document.getElementById("inhalt").textContent;
          if (!/\$/.test(t)) f.push("USD-Anzeige: kein $ in der Übersicht"); zeige("einstellungen"); zeige("positionen"); }
    catch (e) { f.push("USD-Anzeige: " + e.message); }
    delete S.einstellungen.anzeigeWaehrung;
    // 0.80: Alarm-Ton je Wert - Karte, Auswahl gespeichert, Ton geht mit an den Waechter
    { const wAlt = S.watchlist, aAlt = S.alarme, tAlt = S.einstellungen.alarmToene;
      namen.add("Tonwert"); namen.add("Ton-Test"); namen.add("TON.DE");   // erfundene Testnamen, keine Oberflächentexte
      S.watchlist = [...(wAlt || []), { id: "wton", name: "Tonwert", kennung: "TON", art: "Aktie", kurs: 10, ticker: "TON.DE", aufgenommen: "2026-01-01" }];
      S.alarme = [...(aAlt || []), { id: "aton", name: "Ton-Test", bezug: "w:wton", art: "unter", wert: 9, an: true }];
      S.einstellungen.alarmToene = { "TON.DE": 3 };
      try { ui.seite = "watchlist"; ui.watchReiter = "alarme"; zeichnen();
            const sel = document.querySelector('[data-alarm-ton="TON.DE"]');
            if (!sel || sel.value !== "3") f.push("Alarm-Ton: Auswahl fehlt oder falsch (" + (sel && sel.value) + ")");
            const ww = wachterWerte().find((x) => x.ticker === "TON.DE");
            if (!ww || ww.ton !== 3) f.push("Alarm-Ton: Ton fehlt in den Wächter-Daten (" + JSON.stringify(ww && ww.ton) + ")");
            if (sel) { sel.value = "0"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
            if ((S.einstellungen.alarmToene || {})["TON.DE"]) f.push("Alarm-Ton: Standard wählen hat den Ton nicht entfernt");
      } catch (e) { f.push("Alarm-Ton: " + e.message); }
      S.watchlist = wAlt; S.alarme = aAlt; S.einstellungen.alarmToene = tAlt; ui.watchReiter = null; zeige("uebersicht"); }
    // 0.79: KI ohne Schalter unsichtbar (Leiste + Mehr), mit Schalter sichtbar
    { const kiAlt = S.einstellungen.ki, kb = () => document.querySelector('#leiste [data-ziel="ki"]');
      S.einstellungen.ki = false; zeige("mehr");
      if (!kb()?.hidden || !document.getElementById("leiste").classList.contains("ohne-ki") || document.querySelector('#inhalt [data-ziel="ki"]')) f.push("KI aus: KI ist noch sichtbar (Leiste oder Mehr)");
      S.einstellungen.ki = true; zeige("mehr");
      if (kb()?.hidden || !document.querySelector('#inhalt [data-ziel="ki"]')) f.push("KI an: KI-Knopf oder Kachel fehlt");
      S.einstellungen.ki = kiAlt; zeige("uebersicht"); }
    for (const s of seiten) { ui.alle = undefined; try { zeige(s); } catch (e) { f.push(`${s}: ${e.message}`); } }
    ui.einfuehrung = 1; zeichnen(); ui.einfuehrung = 2; zeichnen(); ui.einfuehrung = 3; zeichnen(); ui.einfuehrung = null;
    ui.gesperrt = true; ui.pinBereit = true; ui.pinMeldung = "Falsche PIN – noch 3 Versuche bis zur Wartezeit."; try { zeichnen(); } catch (e) { f.push("PIN-Seite: " + e.message); }
    ui.gesperrt = false; ui.pinMeldung = ""; ui.pinBereit = false;
    namenMerken();
  }
  const leiste = [...document.querySelectorAll("#leiste .l")].map((x) => x.textContent).join(",");
  if (leiste !== "Overview,Positions,Calendar,News,Notes,AI") f.push("Leiste: " + leiste);
  zeige("mehr"); if (!/Settings/.test(document.getElementById("inhalt").textContent)) f.push("Mehr nicht englisch");
  // Umschalten per Antippen (0.39): auf der Mehr-Seite und in den Einstellungen, echte Einstellung statt Test-Ueberschreibung
  window.sprache = SPRACHE_ORIGINAL;
  // Sprachwahl NUR in den Einstellungen (Vorgabe 13.11.): nicht auf der Mehr-Seite, nicht in der Einfuehrung
  zeige("mehr"); if (document.querySelector('#inhalt [data-einst="sprache"]')) f.push("Sprachwahl steht noch auf der Mehr-Seite");
  ui.einfuehrung = 1; zeichnen(); if (document.querySelector('#inhalt [data-einst="sprache"]')) f.push("Sprachwahl steht noch in der Einführung"); ui.einfuehrung = null;
  for (const seite of ["einstellungen"]) {
    S.einstellungen.sprache = "de"; zeige(seite);
    document.querySelector('#inhalt [data-einst="sprache"][data-wert="en"]')?.click();
    const l1 = [...document.querySelectorAll("#leiste .l")].map((x) => x.textContent).join(",");
    if (S.einstellungen.sprache !== "en" || l1 !== "Overview,Positions,Calendar,News,Notes,AI") f.push(`${seite}: English antippen wirkt nicht (${l1})`);
    document.querySelector('#inhalt [data-einst="sprache"][data-wert="de"]')?.click();
    const l2 = [...document.querySelectorAll("#leiste .l")].map((x) => x.textContent).join(",");
    if (S.einstellungen.sprache !== "de" || l2 !== "Übersicht,Positionen,Kalender,News,Notizen,KI") f.push(`${seite}: zurück auf Deutsch wirkt nicht (${l2})`);
  }
  // 0.88: Dividenden-Kalender in Englisch fuer JEDEN Monat (Fehler 01.12.: „Dividenden December“ fiel im November nicht auf)
  { window.sprache = () => "en"; const altM = ui.kalMonat, altA = ui.kalArt;
    const EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    ui.kalArt = null;
    for (let m = 1; m <= 12; m++) {
      ui.kalMonat = "2026-" + String(m).padStart(2, "0");
      try { zeige("kalender"); } catch (e) { f.push(`Kalender EN ${ui.kalMonat}: ${e.message}`); continue; }
      const t = document.getElementById("inhalt").textContent;
      if (/Dividenden/.test(t) || !t.includes("Dividends " + EN[m - 1])) f.push(`Kalender EN ${ui.kalMonat}: „Dividends ${EN[m - 1]}“ fehlt oder deutscher Rest`);
    }
    ui.kalMonat = altM; ui.kalArt = altA; window.sprache = () => "de"; }
  window.sprache = () => "en";
  const rest = [...window.__fehlend].filter((s) => /[a-zäöüß]{3}/.test(s) && ![...namen].some((n) => n && (s.includes(n) || n.includes(s))));
  window.sprache = () => "de";
  if (rest.length) f.push(`${rest.length} unübersetzt: ` + rest.slice(0, 8).map((s) => "„" + s.slice(0, 40) + "“").join(", "));
  return f;
}

/** Suche (0.55): Antworten wie im echten Suchtest vom 17.11.2026 (Yahoo per ISIN = London/USD, per WKN = Taiwan-Fehltreffer,
 *  Onvista = deutsches Kuerzel; Krypto ohne Euro-Paar). Erwartet: immer die Euro-Notierung, nie ".TWO". */
async function suchTest() {
  (S.einstellungen ||= {}).einfuehrung = 99; ui.einfuehrung = null;
  const f = [], q = (s, typ = "ETF", ex = "") => ({ symbol: s, quoteType: typ, exchange: ex, shortname: s });
  window.__suche = {
    onvista: { IE00B4L5Y983: [{ entityType: "FUND", isin: "IE00B4L5Y983", wkn: "A0RPWH", symbol: "EUNL", name: "iShares Core MSCI World UCITS ETF" }],
               A0RPWH: [{ entityType: "FUND", isin: "IE00B4L5Y983", wkn: "A0RPWH", symbol: "EUNL", name: "iShares Core MSCI World UCITS ETF" }],
               "716460": [{ entityType: "STOCK", isin: "DE0007164600", wkn: "716460", symbol: "SAP", name: "SAP SE" }],
               DE0005933931: [{ entityType: "FUND", isin: "DE0005933931", wkn: "593393", symbol: "EXS1", name: "iShares Core DAX UCITS ETF" }],
               JE00B1VS3333: [{ entityType: "DERIVATIVE", isin: "JE00B1VS3333", symbol: "16IA", name: "WisdomTree Physical Silver" }],
               "Münchener Rück": [{ entityType: "STOCK", isin: "DE0008430026", wkn: "843002", symbol: "MUV2", name: "Münchener Rückversicherungs-Gesellschaft" }] },
    yahoo: { IE00B4L5Y983: [q("IWDA.L")], "716460": [q("716460.TWO", "EQUITY")], DE0005933931: [], JE00B1VS3333: [q("JE00B1VS3333.SG", "ETF")],
             "SAP SE": [q("SAP.DE", "EQUITY"), q("SAP", "EQUITY")], NEAR: [q("NEAR-USD", "CRYPTOCURRENCY"), q("WNEAR-USD", "CRYPTOCURRENCY")],
             HYPE: [q("HYPE32196-USD", "CRYPTOCURRENCY")], "Münchener Rück": [] },
    kurse: { "EUNL.DE": [95.1, "EUR"], "IWDA.L": [143, "USD"], "SAP.DE": [213.4, "EUR"], "EXS1.DE": [219.2, "EUR"], "JE00B1VS3333.SG": [38.7, "EUR"],
             "MUV2.DE": [591.6, "EUR"], "BTC-EUR": [58647, "EUR"], "NEAR-USD": [2.1, "USD"], "HYPE32196-USD": [31, "USD"] } };
  const soll = async (wert, erwartet, was) => { const r = await wert; if (r !== erwartet) f.push(`${was}: ${r} statt ${erwartet}`); };
  await soll(tickerSuchen({ isin: "IE00B4L5Y983", art: "ETF" }), "EUNL.DE", "ETF per ISIN (statt London IWDA.L)");
  await soll(tickerSuchen({ isin: "DE0005933931", art: "ETF" }), "EXS1.DE", "iShares Core DAX (Yahoo findet nichts)");
  await soll(tickerSuchen({ isin: "JE00B1VS3333", art: "ETC" }), "JE00B1VS3333.SG", "ETC ohne Xetra-Kurs -> Stuttgart");
  await soll(watchTicker({ kennung: "716460", art: "Aktie" }), "SAP.DE", "WKN SAP (nicht Taiwan 716460.TWO)");
  await soll(watchTicker({ kennung: "a0rpwh", art: "ETF" }), "EUNL.DE", "WKN klein geschrieben");
  await soll(tickerSuchen({ isin: "BTC", art: "Krypto" }), "BTC-EUR", "Krypto mit Euro-Paar");
  await soll(tickerSuchen({ isin: "NEAR", art: "Krypto" }), "NEAR-USD", "NEAR ohne Euro-Paar (nicht WNEAR)");
  await soll(tickerSuchen({ isin: "HYPE", art: "Krypto" }), "HYPE32196-USD", "HYPE ohne Euro-Paar");
  // Trefferliste in der Watchlist: Onvista-Vorschlag vorne, nie .TWO
  zeige("watchlist"); ui.watch = "neu"; ui.watchEntwurf = { name: "", kennung: "716460", art: "Aktie" }; zeichnen();
  await tickerTreffer();
  const tr = (ui.treffer || []).map((x) => x.symbol);
  if (tr[0] !== "SAP.DE" || tr.some((s) => /\.TWO$/.test(s))) f.push("Trefferliste WKN: " + tr.join(","));
  ui.watchEntwurf = { name: "Münchener Rück", kennung: "", art: "Aktie" }; zeichnen(); await tickerTreffer();
  if ((ui.treffer || [])[0]?.symbol !== "MUV2.DE") f.push("Trefferliste Name Münchener Rück: " + (ui.treffer || []).map((x) => x.symbol).join(","));
  // Krypto-Reparatur beim Aktualisieren: vorhandener NEAR-EUR-Ticker wird einmal geprueft und ersetzt
  ui.watch = null; ui.treffer = null; window.__suche = null;
  return f;
}

/** Zertifikate (0.42): Eintragen von Hand mit WKN bzw. ISIN, dann "Kurse & Daten aktualisieren" -> Onvista (Attrappe). */
/** 0.91 (Hotfix 03.12.): Kurs von der Broker-Boerse statt Yahoo-Xetra. Sollwerte mit Python (rechne):
 *  Einstand 3 x 85,94 + 1 = 258,82; LS-Geld 102,68 -> +19,017078 %; gettex 102,5 -> +18,808438 %; Yahoo 98,84 -> +14,566108 % (= Anzeige 0.90). */
async function boerseTest() {
  const f = [], pruefe = (ok, text) => { if (!ok) f.push(text); };
  if (!APP?.onvistaSuche) return ["Attrappe fehlt"];
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  const ISIN = "DE000TEST0A1", TURBO = "DE000TURB0A7";
  const tr = '"datetime","date","account_type","category","type","asset_class","name","symbol","shares","price","amount","fee","tax","currency","original_amount","original_currency","fx_rate","description","transaction_id","counterparty_name","counterparty_iban","payment_reference","mcc_code"\n'
    + `"2026-11-23T10:00:00Z","2026-11-23","DEFAULT","TRADING","BUY","STOCK","Testaktie","${ISIN}","3.0000000000","85.9400000000","-257.82","-1.00","","EUR","","","","Buy trade","t1","","","",""\n`
    + `"2026-11-24T10:00:00Z","2026-11-24","DEFAULT","TRADING","BUY","DERIVATIVE","Long 105,5 $","${TURBO}","20.0000000000","5.0000000000","-100.00","-1.00","","EUR","","","","Buy trade ${TURBO} Open End Turbo auf NVIDIA","t2","","","",""\n`;
  ui.seite = "daten"; ui.vorschau = erkennen(tr, "Transaktionsexport.csv"); zeichnen();
  document.querySelector('[data-umfang="alles"]')?.click(); vorschauUebernehmen(); oeffnen(Object.keys(S.depots)[0]);
  const a = D.instrumente[ISIN], t = D.instrumente[TURBO];
  pruefe(t?.art === "Knock-out", `TR DERIVATIVE als Knock-out: ${t?.art}`);
  pruefe(a?.art === "Aktie", `TR STOCK als Aktie: ${a?.art}`);
  a.ticker = "TST.DE";
  window.__suche = { kurse: { "TST.DE": [98.84, "EUR"] }, yahoo: {}, onvista: { [ISIN]: [{ entityType: "STOCK", isin: ISIN, name: "Testaktie" }] } };
  window.__boerse = { [ISIN]: { quoteList: { list: [
    { market: { name: "Nasdaq", codeMarket: "_NMS" }, isoCurrency: "USD", last: 111.78, bid: 111.7 },
    { market: { name: "Xetra", codeMarket: "_GER" }, isoCurrency: "EUR", last: 102.88, bid: 102.9 },
    { market: { name: "gettex", codeMarket: "_TRO" }, isoCurrency: "EUR", last: 102.6, bid: 102.5 },
    { market: { name: "LS Exchange", codeMarket: "_LSX" }, isoCurrency: "EUR", last: 102.7, bid: 102.68, previousLast: 101.49, datetimeBid: "2026-12-02T21:57:51.000+00:00" } ] } } };
  const gv = () => positionen().liste.find((x) => x.id === ISIN)?.gvPct;
  pruefe(kursBoerse() === "lsx" && kursBoerseCodes()[0] === "_LSX", "Standard = LS Exchange");
  await kurseAktualisieren();
  pruefe(a.kurs === 102.68 && a.kursQuelle === "LS Exchange · Geldkurs" && a.kursDatum === "2026-12-02" && a.kursVortag === 101.49 && a.kursYahoo === 98.84,
         `LS-Geldkurs: ${JSON.stringify({ k: a.kurs, q: a.kursQuelle, d: a.kursDatum, v: a.kursVortag, y: a.kursYahoo })}`);
  pruefe(nah(gv(), 19.017078, 1e-5), `G/V % mit LS ${gv()} statt 19,017078`);
  S.einstellungen.kursBoerse = "gettex"; await kurseAktualisieren();
  pruefe(a.kurs === 102.5 && nah(gv(), 18.808438, 1e-5), `gettex: ${a.kurs} ${gv()}`);
  S.einstellungen.kursBoerse = "yahoo"; await kurseAktualisieren();
  pruefe(a.kurs === 98.84 && nah(gv(), 14.566108, 1e-5), `Yahoo wie 0.90: ${a.kurs} ${gv()}`);
  pruefe(kursBoerseCodes().length === 0, "Yahoo = keine Boersen-Codes");
  // nur gewaehlte Boerse fehlt -> naechste (LS fehlt, gettex da)
  S.einstellungen.kursBoerse = "lsx";
  window.__boerse[ISIN].quoteList.list = window.__boerse[ISIN].quoteList.list.filter((x) => x.market.codeMarket !== "_LSX");
  await kurseAktualisieren();
  pruefe(a.kurs === 102.5 && /gettex/.test(a.kursQuelle), `Ersatzboerse: ${a.kurs} ${a.kursQuelle}`);
  // Schutz: Euro-Kurs > 25 % neben Yahoo (falsche Linie) -> Yahoo bleibt
  window.__boerse[ISIN].quoteList.list = [{ market: { name: "LS Exchange", codeMarket: "_LSX" }, isoCurrency: "EUR", last: 140, bid: 140 }];
  await kurseAktualisieren();
  pruefe(a.kurs === 98.84, `unplausibler Boersenkurs uebernommen: ${a.kurs}`);
  // Migration: bis 0.90 als Aktie importierter Turbo
  t.art = "Aktie"; t.ticker = "XYZ"; await kurseAktualisieren();
  pruefe(t.art === "Knock-out" && !t.ticker, `Migration Turbo: ${t.art} ${t.ticker}`);
  // Hintergrund-Waechter bekommt Boerse + ISIN
  pruefe(JSON.stringify(kursBoerseCodes()) === JSON.stringify(["_LSX", "@_LUSG", "_TRO", "_GAT", "_GER"]), "Boersen-Reihenfolge " + kursBoerseCodes());
  if (typeof wachterWerte === "function") {
    S.einstellungen.kursBoerse = "lsx";
    const w = wachterWerte().find((x) => x.ticker === "TST.DE");
    pruefe(!w || (w.isin === ISIN && w.oart === "STOCK"), `Waechter-Wert ohne ISIN: ${JSON.stringify(w)}`);
    // 0.91: Alarm auf Wert OHNE Yahoo-Ticker (nur ISIN/Boersenkurs) -> Hintergrund + Ton je Wert + Ton je Alarm
    const aAlt = S.alarme, tAlt = S.einstellungen.alarmToene, tickAlt = a.ticker, wlAlt = S.watchlist;
    a.ticker = ""; a.onvistaArt = "STOCK";
    const did = Object.keys(S.depots)[0];
    S.alarme = [{ id: "aT1", name: "Stop", bezug: `p:${did}:${ISIN}`, art: "unter", wert: 90, an: true, ton: 5 },
                { id: "aT2", name: "Ziel", bezug: `p:${did}:${ISIN}`, art: "ueber", wert: 120, an: true }];
    S.einstellungen.alarmToene = { ["ISIN:" + ISIN]: 4 };
    pruefe(alarmWert(`p:${did}:${ISIN}`)?.kennung === "ISIN:" + ISIN, "alarmWert-Kennung ISIN fehlt");
    const wi = wachterWerte().find((x) => x.isin === ISIN && !x.ticker);
    pruefe(wi && wi.oart === "STOCK" && wi.marken.length === 2 && wi.ton === 4, `ISIN-Alarm nicht im Hintergrund: ${JSON.stringify(wi)}`);
    pruefe(wi && wi.marken.find((m) => m.id === "aT1")?.ton === 5 && wi.marken.find((m) => m.id === "aT2")?.ton === 13 /* 0.139: Ziel = Take-Profit-Ton */, `Ton je Alarm: ${JSON.stringify(wi?.marken)}`);
    const html = alarmSeite();
    pruefe(html.includes(`data-alarm-ton="ISIN:${ISIN}"`), "Ton-Karte zeigt ISIN-Wert nicht");
    pruefe(!/ohne Ticker\/ISIN/.test(html), "ISIN-Alarm faelschlich als 'nur in der App' markiert");
    // Watchlist mit Handkurs: kein Hintergrund, auch mit ISIN
    S.watchlist = [{ id: "wH", name: "Handwert", isin: ISIN, onvistaArt: "STOCK", kursHand: true, kurs: 10 }];
    pruefe(!alarmWert("w:wH")?.kennung, "Handkurs darf keine Hintergrund-Kennung haben");
    a.ticker = tickAlt; S.alarme = aAlt; S.einstellungen.alarmToene = tAlt; S.watchlist = wlAlt;
  }
  window.__boerse = null;
  return f;
}

/** 0.91: Broker-Verbindungen (nur lesen) - Erkennung am Schluessel-Aufbau, Abgleich Broker gegen App, Schluessel nie im Stand. */
async function brokerTest() {
  const f = [], pruefe = (ok, text) => { if (!ok) f.push(text); };
  if (!APP?.brokerAbruf) return ["Attrappe fehlt"];
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  const A = (n, z = "A") => z.repeat(n);
  // 1) Erkennung (Aufbau wie bei den Brokern, Werte ausgedacht)
  const kr = brokerErkennen("abcDEF+/" + A(48, "x"), "kQH5HW/8p1uGOVjbgWA7FunAmGO8lsSUXNsu3eow76sz84Q18fWxnyRzBHCd3pd5nE9qa99HAZtuZuj6F1huXg==");
  pruefe(kr[0] === "kraken" && kr.length === 1, "Erkennung Kraken: " + kr);
  pruefe(brokerErkennen(A(32, "b1"), A(32, "c2")).join() === "binance", "Erkennung Binance: " + brokerErkennen(A(32, "b1"), A(32, "c2")));
  pruefe(brokerErkennen("PK" + A(18, "Q"), A(40, "s")).join() === "alpaca", "Erkennung Alpaca");
  pruefe(brokerErkennen(A(32, "k")).join() === "trading212", "Erkennung Trading 212: " + brokerErkennen(A(32, "k")));
  pruefe(brokerErkennen(A(100, "z")).join() === "bitpanda", "Erkennung Bitpanda: " + brokerErkennen(A(100, "z")));
  pruefe(brokerErkennen("abc").length === 0, "Unsinn erkannt");
  // 2) Depot "Kraken" aus bestand.csv: Bitcoin 0,5 · Ethereum 2 · Cash 100,50 (von Hand)
  const csv = "Konto,Instrument,Art,Ticker,Stueck,Wert_EUR,Einstand_EUR,Haltefrist_Ende,Notiz\nKraken,Bitcoin,Krypto,BTC-EUR,0.5,27000.00,20000.00,,\nKraken,Ethereum,Krypto,ETH-EUR,2,6000.00,5000.00,,\n";
  ui.seite = "daten"; ui.vorschau = erkennen(csv, "bestand.csv"); zeichnen();
  vorschauUebernehmen();
  const did = Object.keys(S.depots).find((id) => S.depots[id].buchungen.length);
  if (did) S.depots[did].name = "Kraken";
  pruefe(!!did, "Depot Kraken fehlt: " + Object.values(S.depots).map((d) => d.name));
  if (!did) return f;
  S.depots[did].cash = 100.5;
  pruefe(brokerDepotVorschlag("kraken") === did, "Depot-Vorschlag Kraken");
  // 3) Schluessel ueber das Formular speichern -> nur im Tresor, nie im Stand
  zeige("broker");
  const fo = document.getElementById("broker-form");
  pruefe(!!fo && document.body.textContent.includes("Broker-Verbindungen"), "Broker-Seite fehlt");
  const KEY = "abcDEF+/" + A(48, "x"), SEC = "kQH5HW/8p1uGOVjbgWA7FunAmGO8lsSUXNsu3eow76sz84Q18fWxnyRzBHCd3pd5nE9qa99HAZtuZuj6F1huXg==";
  fo.elements.key.value = KEY; fo.elements.secret.value = SEC;
  fo.requestSubmit();
  pruefe(brokerVerbunden().join() === "kraken", "Kraken nicht verbunden: " + brokerVerbunden());
  pruefe(!JSON.stringify(S).includes("kQH5HW") && !JSON.stringify(S).includes(KEY), "Schluessel im Stand!");
  pruefe(!(localStorage.getItem("dk-depot") || "").includes("kQH5HW"), "Schluessel im Speicher!");
  // 4) Abgleich: BTC gleich, ETH nur in der App, ADA fehlt, Euro-Guthaben gleich
  const kraken = (r) => ({ broker: "kraken", teile: { bestand: { status: 200, roh: JSON.stringify({ error: [], result: r }) } } });
  window.__broker = { kraken: kraken({ ZEUR: "100.5000", XXBT: "0.5000000000", ADA: "10.00000000", "XETH": "0" }) };
  await brokerAbgleichen("kraken");
  let e = ui.brokerErgebnis?.kraken, a = e && brokerAbgleich(e.aus, did);
  const st = (n) => a?.zeilen.find((z) => z.name === n)?.status;
  pruefe(a && st("Bitcoin") === "gleich" && st("Ethereum") === "nurApp" && st("Cardano") === "fehlt", "Abgleich-Status: " + JSON.stringify(a?.zeilen));
  pruefe(a?.cash?.status === "gleich" && a.cash.broker === 100.5, "Cash-Abgleich: " + JSON.stringify(a?.cash));
  pruefe(a && !a.ok, "Abgleich darf nicht 'alles stimmt' sein");
  // 5) Stueck weicht ab
  window.__broker.kraken = kraken({ ZEUR: "100.50", XXBT: "0.4", XETH: "2.0" });
  await brokerAbgleichen("kraken");
  e = ui.brokerErgebnis.kraken; a = brokerAbgleich(e.aus, did);
  pruefe(st("Bitcoin") === "abweichend" && Math.abs(a.zeilen.find((z) => z.name === "Bitcoin").diff + 0.1) < 1e-12 && st("Ethereum") === "gleich", "Abweichung: " + JSON.stringify(a.zeilen));
  window.__broker.kraken = kraken({ ZEUR: "100.50", XXBT: "0.5", XETH: "2" });
  await brokerAbgleichen("kraken");
  pruefe(brokerAbgleich(ui.brokerErgebnis.kraken.aus, did).ok, "Gleicher Bestand nicht als 'stimmt' erkannt");
  pruefe(document.body.textContent.includes("Alles stimmt mit dem Broker überein."), "Ergebnis nicht angezeigt");
  // 6) Betraege aus: keine Stueckzahlen/Guthaben sichtbar
  ui.verdeckt = true; zeichnen();
  pruefe(!/100,50|0,5\b/.test(brokerErgebnisKarte("kraken")), "Betraege aus zeigt Stueck/Guthaben");
  ui.verdeckt = false;
  // 7) Fehler des Brokers (Schluessel falsch)
  window.__broker.kraken = { broker: "kraken", teile: { bestand: { status: 403, roh: "{}" } } };
  await brokerAbgleichen("kraken");
  pruefe(/403/.test(ui.brokerErgebnis.kraken.aus.fehler), "403 nicht gemeldet: " + ui.brokerErgebnis.kraken.aus.fehler);
  // 8) Auswertung der anderen Broker (Aufbau laut Doku)
  const t212 = brokerAuswerten("trading212", { teile: { bestand: { status: 200, roh: JSON.stringify([{ ticker: "AAPL_US_EQ", quantity: 1.5, averagePrice: 180 }, { ticker: "SAPd_EQ", quantity: 2, averagePrice: 150 }]) },
    cash: { status: 200, roh: JSON.stringify({ free: 12.34, total: 500 }) }, konto: { status: 200, roh: JSON.stringify({ currencyCode: "EUR" }) } } });
  pruefe(t212.posten.map((p) => p.code).join() === "AAPL,SAP" && t212.cash[0].betrag === 12.34, "Trading 212: " + JSON.stringify(t212));
  const bin = brokerAuswerten("binance", { teile: { bestand: { status: 200, roh: JSON.stringify({ balances: [{ asset: "BTC", free: "0.1", locked: "0.05" }, { asset: "USDT", free: "20", locked: "0" }, { asset: "LDETH", free: "1", locked: "0" }] }) } } });
  pruefe(bin.posten.length === 2 && Math.abs(bin.posten[0].stueck - 0.15) < 1e-12 && bin.posten[1].code === "ETH" && bin.cash[0].waehrung === "USDT", "Binance: " + JSON.stringify(bin));
  const bp = brokerAuswerten("bitpanda", { teile: { bestand: { status: 200, roh: JSON.stringify({ data: { attributes: { cryptocoin: { attributes: { wallets: [{ attributes: { cryptocoin_symbol: "BTC", balance: "0.2" } }, { attributes: { cryptocoin_symbol: "BTC", balance: "0.1" } }] } } } } }) },
    cash: { status: 200, roh: JSON.stringify({ data: [{ attributes: { fiat_symbol: "EUR", balance: "5.00" } }] }) } } });
  pruefe(bp.posten.length === 1 && Math.abs(bp.posten[0].stueck - 0.3) < 1e-12 && bp.cash[0].betrag === 5, "Bitpanda: " + JSON.stringify(bp));
  const al = brokerAuswerten("alpaca", { teile: { bestand: { status: 200, roh: JSON.stringify([{ symbol: "NVDA", qty: "3", avg_entry_price: "120.5", asset_class: "us_equity" }]) }, konto: { status: 200, roh: JSON.stringify({ cash: "10.5", currency: "USD" }) } } });
  pruefe(al.posten[0].code === "NVDA" && al.posten[0].stueck === 3 && al.cash[0].waehrung === "USD", "Alpaca: " + JSON.stringify(al));
  // 8b) 0.131 Bitunix: offene Perps + Guthaben, Fehler mit HTTP 200, nur Anzeige (erfundene Zahlen, Aufbau laut Doku)
  pruefe(brokerErkennen(A(16, "a1"), A(16, "b2")).join() === "bitunix,trading212", "Erkennung Bitunix: " + brokerErkennen(A(16, "a1"), A(16, "b2")));
  const bxT = (konto, pos) => ({ broker: "bitunix", teile: { konto: { status: 200, roh: JSON.stringify(konto) }, positionen: { status: 200, roh: JSON.stringify(pos) } } });
  const kOk = { code: 0, data: [{ marginCoin: "USDT", available: "812.5", frozen: "0", margin: "37.25" }], msg: "Success" };
  const ohnePerp = () => JSON.stringify(S.depots, (k, w) => (k === "perp" || k === "geaendert" ? undefined : w)), vorher = ohnePerp();
  brokerSpeichern("bitunix", A(16, "a1"), A(16, "b2"));
  window.__broker.bitunix = bxT(kOk, { code: 0, data: [{ symbol: "SOLUSDT", qty: "12.5", side: "LONG", leverage: 100, avgOpenPrice: "120.25", liqPrice: "119.4", unrealizedPNL: "-3.75" },
    { symbol: "XRPUSDT", qty: "400", side: "SHORT", leverage: 50, avgOpenPrice: "2.125", liqPrice: "0", unrealizedPNL: "8.5" }], msg: "Success" });
  await brokerAbgleichen("bitunix"); zeige("broker");
  const bx = ui.brokerErgebnis.bitunix.aus, karte = () => { const d = document.createElement("div"); d.innerHTML = brokerErgebnisKarte("bitunix"); return d.textContent.replace(/\s+/g, " "); };
  pruefe(!bx.fehler && bx.perps.length === 2 && !bx.perps[0].short && bx.perps[1].short && bx.perps[1].liq === null && bx.perps[0].offen === -3.75, "Bitunix: " + JSON.stringify(bx));
  pruefe(bx.cash.map((k) => k.betrag).join() === "812.5,37.25", "Bitunix-Guthaben: " + JSON.stringify(bx.cash));
  pruefe(/SOLUSDT Long 100×/.test(karte()) && /XRPUSDT Short 50×/.test(karte()) && /120,25/.test(karte()) && /Liquidation –/.test(karte()) && !/fehlt in der App|Alles stimmt/.test(karte()), "Bitunix-Karte: " + karte());
  pruefe(ohnePerp() === vorher && !JSON.stringify(S).includes(A(16, "b2")) && !JSON.stringify(S).includes(A(16, "a1")), "Bitunix hat gebucht oder Schluessel im Stand");
  ui.verdeckt = true; pruefe(!/812|37,25|12,5|400|3,75|8,5/.test(karte()), "Betraege aus zeigt Bitunix-Zahlen: " + karte()); ui.verdeckt = false;
  window.__broker.bitunix = bxT(kOk, { code: 0, data: [], msg: "Success" }); await brokerAbgleichen("bitunix");
  pruefe(/Keine offene Futures-Position/.test(karte()), "Bitunix leer: " + karte());
  for (const [c, r] of [[10007, /Secret stimmt nicht/], [10004, /IP-Adressen/], [403, /Leserecht/], [99999, /Fehler 99999/]]) {
    window.__broker.bitunix = bxT({ code: c, data: null, msg: "x" }, { code: c, data: null, msg: "x" }); await brokerAbgleichen("bitunix");
    pruefe(r.test(karte()) && !/Keine offene/.test(karte()), "Bitunix-Fehler " + c + ": " + karte()); }
  window.__broker.bitunix = bxT(kOk, { code: 10005, data: null, msg: "x" }); await brokerAbgleichen("bitunix");
  pruefe(/812,5/.test(karte()) && /Zu viele Abfragen/.test(karte()) && !/Keine offene/.test(karte()), "Bitunix halb: " + karte());
  for (const t of ["Bitunix: Schlüssel oder Secret stimmt nicht.", "Bitunix: Der Schlüssel fehlt.", "Bitunix: Der Schlüssel ist auf andere IP-Adressen beschränkt.", "Bitunix: Dem Schlüssel fehlt das Leserecht.", "Bitunix: Zu viele Abfragen – bitte kurz warten.",
    "Bitunix: Die Uhrzeit auf diesem Gerät geht falsch.", "Bitunix meldet Fehler 99999.", "Frei verfügbar", "Margin in Positionen", "In offenen Orders", "Offenes Ergebnis", "Menge", "Einstieg", "Liquidation", "Stand:", "Keine offene Futures-Position.",
    BROKER.bitunix.liefert, BROKER.bitunix.recht, "Nur Anzeige – die App bucht daraus nichts. Offenes Ergebnis so, wie Bitunix es meldet, ohne Kosten für das Schließen. Geschlossene Positionen kommen über den Import (Futures Positions History)."])
    pruefe(trKern(t, "en") != null, "Englisch fehlt: " + t);
  APP.schluesselSetzen("brokerbitunix", "");
  // 9) Trennen loescht den Schluessel
  window.confirm = () => true;
  document.querySelector('[data-broker-weg="kraken"]')?.click();
  pruefe(brokerVerbunden().length === 0, "Trennen hat den Schluessel nicht geloescht");
  window.__broker = null; zeige("uebersicht");
  return f;
}

async function zertifikatTest() {
  const f = [], pruefe = (ok, text) => { if (!ok) f.push(text); };
  if (!APP?.onvistaSuche) return ["Attrappe fehlt"];
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  const eintragen = (name, kennung, art) => {
    ui.formular = {}; ui.seite = "buchungen"; zeichnen();
    const form = document.getElementById("buchung-form"), setz = (n, w) => { form.elements[n].value = w; };
    setz("typ", "kauf"); setz("datum", "2026-11-10"); setz("instrument", name); setz("kennung", kennung); setz("wertart", art);
    setz("stueck", "100"); setz("kurs", "4,50"); setz("gebuehr", "1");
    form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
  };
  window.__suche = { kurse: {}, yahoo: { NVIDIA: [{ symbol: "NVD.DE" }, { symbol: "NVDA" }], US67066G1040: [{ symbol: "NVDA" }] }, onvista: {} };   // 0.90: Basiswert-Suche
  eintragen("Nvidia Turbo Long", "BE0F1P", "Zertifikat");              // nur WKN
  await new Promise((r) => setTimeout(r, 50));
  const i = Object.values(D.instrumente)[0];
  pruefe(i?.art === "Zertifikat" && i?.wkn === "BE0F1P", `Zertifikat angelegt: ${JSON.stringify(i)}`);
  await kurseAktualisieren();
  pruefe(i?.kurs === 5.57 && i?.isin === "DE000BE0F1P5" && i?.onvistaArt === "BOND" && /Onvista/.test(i?.kursQuelle || "") && i?.kursDatum === "2026-11-12",
         `Zertifikat-Kurs: ${JSON.stringify(i)}`);
  pruefe(!window.__aufrufe.some((a) => /^suche:(DE000BE0F1P5|BE0F1P)$/.test(a)), "Yahoo-Tickersuche für Zertifikat sollte ausbleiben: " + window.__aufrufe.join(","));
  const p = positionen().liste[0];
  pruefe(p && nah(p.wert, 557) && nah(p.gv, 557 - 451), `Position: Wert ${p?.wert} G/V ${p?.gv}`);
  // 0.90 (01.12.): gekauftes Hebelprodukt - Hebel, Break-even im Basiswert mit Gebuehren, nachboerslich (Sollwerte Python)
  {
    const d = i?.derivat || {}, x = derivatRechnung(i, p);
    // Onvista kennt BE0F1P nur als „Anleihe“ -> aus dem Namen: Short, Basispreis 224,83; Basiswert NVDA ueber die Namenssuche
    pruefe(d.quelle === "name" && d.richtung === "short" && d.basispreis === 224.83 && d.basisTicker === "NVDA" && d.basisKurs === 156.67 && d.fx === 1.1,
      `0.90 Turbo aus Namen: ${JSON.stringify(d)}`);
    // BV = 5,57*1,1/68,16 = 0,0899 -> 0,1 ; Hebel 156,67*0,1/1,1/5,57 = 2,557 ; BE 224,83-4,51*11 = 175,22 ; nachb. (224,83-155,31)/11 = 6,32
    pruefe(x && x.bv === 0.1 && x.bvErmittelt && nah(x.hebel, 2.5571, 1e-3) && nah(x.uBE, 175.22, 1e-6) && nah(x.uBEpct, 11.8402, 1e-3),
      `0.90 Turbo Rechnung: ${JSON.stringify(x && { bv: x.bv, hebel: x.hebel, uBE: x.uBE, uBEpct: x.uBEpct })}`);
    pruefe(x?.aus && x.aus.art === "nach" && nah(x.aus.C2, 6.32, 1e-6) && x.aus.erreicht === true && !x.aus.ko && nah(x.aus.gvPct, 40.1330, 1e-3),
      `0.90 Turbo nachbörslich: ${JSON.stringify(x?.aus)}`);
    pruefe(nah(d.hebel, x?.hebel || 0, 1e-9), `0.90 Hebel gemerkt: ${d.hebel}`);
    ui.detail = Object.keys(D.instrumente).find((k) => D.instrumente[k] === i); ui.seite = "positionen"; zeichnen();
    const k = document.getElementById("derivat-karte"), t = k?.textContent || "";
    pruefe(k && /Hebel heute ca\./.test(t) && /2,56×/.test(t) && /Break-even mit Gebühren/.test(t) && /175,22/.test(t) && /Nachbörslich/.test(t) && /Break-even erreicht/.test(t),
      "0.90 Hebel-Karte: " + t.replace(/\s+/g, " ").slice(0, 400));
    // Englisch: die ganze Detailseite mit Hebel-Karte ohne deutschen Rest
    S.einstellungen.sprache = "en"; window.__fehlend = new Set(); zeichnen();
    const namen2 = [i.name, i.isin, i.onvistaName, "NVIDIA"];   // wie englischTest: nur Woerter, keine Namen/Zahlen
    const rest = [...window.__fehlend].filter((z) => /[a-zäöüß]{3}/.test(z) && !namen2.some((n) => n && (z.includes(n) || n.includes(z)))), ten = document.getElementById("derivat-karte")?.textContent || "";
    pruefe(!rest.length && /Leverage today approx\./.test(ten) && /Break-even reached/.test(ten), "0.90 Hebel-Karte englisch: " + rest.slice(0, 8).map((z) => "„" + z + "“").join(", "));
    window.__fehlend = null; S.einstellungen.sprache = "de"; zeichnen();
    ui.detail = null;
    // Zweites Produkt mit vollen Onvista-Derivatedaten: Geldkurs des Emittenten wird der Kurs, Long, BV 0,1 von Onvista
    const iid = "DE000PU4LL33"; D.instrumente[iid] = { name: "Nvidia Turbo Long PU4LL3", isin: iid, art: "Knock-out" };
    D.buchungen.push({ nr: 98, typ: "kauf", datum: "2026-11-20", instrument: iid, konto: "", stueck: 100, kurs: 2, gebuehr: 1, steuer: 0, quelle: "von Hand" });
    await kurseAktualisieren();
    const j = D.instrumente[iid], p2 = positionen().liste.find((y) => y.id === iid), x2 = derivatRechnung(j, p2);
    pruefe(j.kurs === 2.8 && /Geldkurs Testbank/.test(j.kursQuelle || "") && j.derivat?.quelle === "onvista" && j.derivat.richtung === "long" && j.derivat.ko === 126.4689,
      `0.90 Geldkurs Emittent: ${JSON.stringify({ kurs: j.kurs, q: j.kursQuelle, d: j.derivat })}`);
    // Hebel 156,67/11/2,8 = 5,0866 ; BE 126,4689+2,01*11 = 148,5789 ; KO-Abstand (156,67-126,4689)/156,67 = 19,277 %
    pruefe(x2 && x2.bv === 0.1 && !x2.bvErmittelt && nah(x2.hebel, 5.0866, 1e-3) && nah(x2.uBE, 148.5789, 1e-6) && nah(x2.koAbst, 19.2769, 1e-3) && x2.aus?.erreicht === true,
      `0.90 Onvista-Rechnung: ${JSON.stringify(x2 && { bv: x2.bv, hebel: x2.hebel, uBE: x2.uBE, koAbst: x2.koAbst, aus: x2.aus })}`);
    ui.seite = "positionen"; ui.detail = null; zeichnen();
    pruefe(/Hebel heute 5,09×/.test(document.getElementById("inhalt").textContent), "0.90 Hebel in der Positionszeile fehlt");
    delete D.instrumente[iid]; D.buchungen = D.buchungen.filter((b) => b.nr !== 98);
  }
  // Earnings (0.43): vergangener Termin mit Auswertung, kommender Termin, Aktualisieren ueber die Attrappe
  {
    const iid = "US0000TEST01"; D.instrumente[iid] = { name: "Earnings AG", isin: iid, art: "Aktie", ticker: "EARN" };
    D.buchungen.push({ nr: 99, typ: "kauf", datum: "2025-01-02", instrument: iid, konto: "", stueck: 10, kurs: 100, gebuehr: 0, steuer: 0, quelle: "von Hand" });
    D.instrumente[iid].termine = { earnings: ["2099-02-10"], earningsGewesen: ["2026-10-29"], quartale: [], finanzen: [], stand: "2026-10-01" };
    let ev = kalenderEreignisse([S.aktiv]).filter((x) => x.art === "Earnings");
    pruefe(ev.length === 2 && ev.some((x) => x.datum === "2026-10-29" && /noch nicht geladen/.test(x.info)), "Earnings: vergangener Termin fehlt: " + JSON.stringify(ev));
    ui.detail = null; ui.formular = null; ui.seite = "kalender"; ui.kalArt = null; ui.kalMonat = "2026-10"; ui.kalTag = null; zeichnen();
    const knopf = document.querySelector(`#inhalt [data-earnings="${S.aktiv}|${iid}|2026-10-29"]`);
    pruefe(!!knopf, "Earnings-Knopf fehlt: " + [...document.querySelectorAll("#inhalt [data-earnings]")].map((k) => k.dataset.earnings).join(",") + " Seite " + ui.seite + " Monat " + ui.kalMonat + " " + document.querySelector("#inhalt h2")?.textContent);
    knopf?.click();
    pruefe(/Noch keine Auswertung/.test(document.getElementById("inhalt").textContent), "Earnings-Karte ohne Hinweis: " + JSON.stringify(ui.earnings));
    window.__earnings = { quartale: [{ quarter: { fmt: "2026-09-30" }, epsActual: { raw: 1.25 }, epsEstimate: { raw: 1.1 }, surprisePercent: { raw: 0.1364 } }] };
    document.querySelector("#inhalt [data-earnings-neu]")?.click();
    await new Promise((r) => setTimeout(r, 300));
    const txt = document.getElementById("inhalt").textContent;
    pruefe(/1,25/.test(txt) && /1,1/.test(txt) && /13,64/.test(txt), "Earnings nach Aktualisieren: " + txt.slice(txt.indexOf("Earnings"), txt.indexOf("Earnings") + 200));
    ev = kalenderEreignisse([S.aktiv]).filter((x) => x.art === "Earnings" && x.datum === "2026-10-29");
    pruefe(/Ergebnis je Aktie 1,25 \(erwartet 1,1\)/.test(ev[0]?.info || ""), "Earnings-Info im Kalender: " + ev[0]?.info);
    ui.earnings = null;
    delete D.instrumente[iid]; D.buchungen = D.buchungen.filter((b) => b.nr !== 99);
  }
  // 0.88 Testnachruestung Bloecke 1-3 (Agentenpruefung 01.12.), mit Attrappe
  {
    // 1.2 Mindesthebel: Eingabe 1 wird als 1,01 gerechnet (Knock-out nicht bei 0)
    const h1 = hebelRechnen({ broker: "bitunix", einstieg: "100", hebel: "1" }), h2 = hebelRechnen({ broker: "bitunix", einstieg: "100", hebel: "1,01" });
    pruefe(h1 && h2 && h1.H === 1.01 && h1.ko > 0 && nah(h1.ko, h2.ko, 1e-9), `Block 1.2 Mindesthebel: ${h1 && [h1.H, h1.ko]} / ${h2 && h2.ko}`);
    // 1.1 Chart ohne Einstieg/Hebel: nur Kurs + Jetzt-Linie; ohne Kurs und Verlauf kein Chart
    const pk = [0, 1, 2, 3].map((i) => [vorTagen(4 - i), 10 + i]);
    const ck = hebelChart({ broker: "kraken", basis: "frei", basisFrei: { name: "Test", symbol: "TST-EUR", punkte: pk } });
    pruefe(/<svg/.test(ck) && /Kurs des Basiswerts/.test(ck) && !/data-marke="(Knock-out|Stop-Loss)"/.test(ck), "Block 1.1 nurKurs-Chart fehlt oder zeigt Marken");
    pruefe(hebelChart({ broker: "kraken" }) === "", "Block 1.1 ohne Kurs/Verlauf darf kein Chart erscheinen");
    // 2.1 Onvista-Link: nur echte onvista.de-Adresse, genau ein Link, neues Fenster, noopener
    const A = window.Android, ofAlt = A.onvistaFinder, vAlt = A.verlauf;
    const antw = (id, obj) => setTimeout(() => window.kursAntwort(id, btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(obj))))), 5);
    const eintrag = (wkn, url) => ({ instrument: { wkn, isin: "DE000" + wkn + "0", urls: url ? { WEBSITE: url } : {} }, issuer: { name: "Test" }, gearingAsk: 5, knockOutAbs: 80, strikeAbs: 80, coverRatio: 0.1, quote: { bid: 1, ask: 1.01 } });
    A.onvistaFinder = (typ, wert, q, id) => antw(id, { total: 3, list: [eintrag("TST001", "https://www.onvista.de/derivate/Knock-Outs/TST001"), eintrag("TST002", "https://boese.example/x"), eintrag("TST003", "")] });
    ui.rechner = { broker: "zertifikat", richtung: "long", hebel: "5", einstieg: "100", ovBasis: { typ: "STOCK", wert: "TEST", name: "Test" } }; ui.finderListe = null;
    await finderSuchen();
    const c = document.createElement("div"); c.innerHTML = zertFinder();
    const links = [...c.querySelectorAll("a[href]")].filter((a) => /Onvista/.test(a.textContent));
    pruefe(ui.finderListe?.l?.length === 3 && links.length === 1 && links[0].getAttribute("href") === "https://www.onvista.de/derivate/Knock-Outs/TST001"
      && links[0].target === "_blank" && /noopener/.test(links[0].rel) && !/boese/.test(c.innerHTML), `Block 2.1 Onvista-Link: ${ui.finderListe?.l?.length} Treffer, ${links.map((a) => a.getAttribute("href")).join(" ")}`);
    // 3.1 Krypto-Paar XRP/EUR -> XRP/CHF: Waehrung + Symbol folgen dem Paar
    A.verlauf = (t, id) => antw(id, { chart: { result: [{ meta: { regularMarketPrice: t === "XRP-CHF" ? 2.5 : 2, currency: t.split("-")[1] }, timestamp: [1764000000, 1764086400], indicators: { quote: [{ close: [2.4, 2.5] }] } }] } });
    ui.rechner = { broker: "kraken", richtung: "long", basis: "frei", waehrung: "EUR", basisFrei: { name: "XRP EUR", symbol: "XRP-EUR", punkte: [] } };
    ui.rechnerOffen = true; ui.notizReiter = "derivate"; zeige("notizen");
    const pb = document.querySelector('[data-rechner-paar="CHF"]');
    pb?.click(); await new Promise((r) => setTimeout(r, 300));
    pruefe(pb && ui.rechner.waehrung === "CHF" && ui.rechner.basisFrei?.symbol === "XRP-CHF" && /CHF/.test(ui.rechner.basisFrei?.name || "") && ui.rechner.kursJetzt === 2.5,
      `Block 3.1 Paarwechsel: ${!!pb} ${ui.rechner.waehrung} ${ui.rechner.basisFrei?.symbol} ${ui.rechner.kursJetzt}`);
    // 3.2 Spot/Hebel-Umschalter: Wahl wechselt den Broker und bleibt als Einstellung
    const markt0 = EIN().rechnerMarkt;
    ui.rechner = { broker: "kraken", richtung: "long", einstieg: "100" }; zeige("notizen");
    document.querySelector('[data-rechner-markt="spot"]')?.click();
    const nachSpot = [hebelBroker(ui.rechner).spot, EIN().rechnerMarkt];
    document.querySelector('[data-rechner-markt="hebel"]')?.click();
    pruefe(nachSpot[0] === true && nachSpot[1] === "spot" && ui.rechner.broker === "kraken" && EIN().rechnerMarkt === "hebel", `Block 3.2 Spot/Hebel: ${nachSpot} → ${ui.rechner.broker} ${EIN().rechnerMarkt}`);
    if (markt0 === undefined) delete S.einstellungen.rechnerMarkt; else S.einstellungen.rechnerMarkt = markt0;
    A.onvistaFinder = ofAlt; A.verlauf = vAlt; ui.rechner = null; ui.rechnerOffen = false; ui.notizReiter = null; ui.finderListe = null;
  }
  // zweites Aktualisieren: keine neue Suche mehr (Art + ISIN gemerkt)
  const vorher = window.__aufrufe.filter((a) => a.startsWith("onvistaSuche")).length;
  await kurseAktualisieren();
  pruefe(window.__aufrufe.filter((a) => a.startsWith("onvistaSuche")).length === vorher, "Zweites Aktualisieren sucht erneut");
  return f;
}

/** Originale + ZIP-Export (0.44): Import legt Original ab, neu einlesen ohne Doppel, Export-Verzeichnis, Zuruecknehmen raeumt auf,
 *  Wiederherstellen aus ZIP (Attrappe statt Java). */
async function originaleTest() {
  const f = [], pruefe = (ok, text) => { if (!ok) f.push(text); };
  if (!APP?.originalAblegen) return ["Attrappe fehlt"];
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  window.confirm = () => true;
  const datei_ = async (n, als) => new File([await (await fetch("testfaelle/" + n)).arrayBuffer()], als || n);
  await dateienEinlesen([await datei_("05_verkauft_und_neu_gekauft.csv", "TR Export März.csv")]);
  const k = document.getElementById("vorschau-konto"); if (k) { k.value = "Test 23"; k.dispatchEvent(new Event("change", { bubbles: true })); }
  ui.seite = "daten"; zeichnen(); vorschauUebernehmen();
  oeffnen(Object.entries(S.depots).find(([, d]) => d.name === "Test 23")?.[0] || S.aktiv);
  const n0 = D.buchungen.length, o0 = S.originale?.[0], altImp = o0?.importId;
  pruefe(S.originale?.length === 1 && o0.name === "TR Export März.csv" && o0.typ === "CSV" && o0.depot === S.aktiv && Object.keys(window.__ablage).length === 1, "Original nicht abgelegt: " + JSON.stringify(S.originale));
  pruefe(D.buchungen.every((b) => b.importId === o0.importId), "Original nicht dem Import zugeordnet");
  // PDF und Screenshot ebenfalls
  await dateienEinlesen([await datei_("17_bank_zweizeiliger_kopf.pdf")]); if (ui.vorschau) { ui.vorschau.ziel = S.aktiv; ui.vorschau.zielGewaehlt = true; vorschauPruefen(ui.vorschau); ui.seite = "daten"; zeichnen(); vorschauUebernehmen(); }
  pruefe(S.originale.length === 2 && S.originale[1].typ === "PDF", "PDF-Original fehlt");
  // neu einlesen: gleiche Buchungen, kein zweites Original
  ui.seite = "buchungen"; ui.importWahl = altImp; zeichnen();
  const neuKnopf = document.querySelector(`#inhalt [data-import-neu="${altImp}"]`);
  pruefe(!!neuKnopf, "Neu-einlesen-Knopf fehlt: seite " + ui.seite + " detail " + ui.detail + " formular " + JSON.stringify(ui.formular) + " vorschau " + !!ui.vorschau + " | " + document.querySelector("#inhalt h2")?.textContent + " | Gruppen " + importGruppen().map((g) => g.key).join(",") + " wahl " + ui.importWahl);
  neuKnopf?.click();
  await new Promise((r) => setTimeout(r, 300));
  if (ui.vorschau) { ui.vorschau.ziel = S.aktiv; ui.vorschau.zielGewaehlt = true; vorschauPruefen(ui.vorschau); ui.seite = "daten"; zeichnen(); vorschauUebernehmen(); }
  const o1 = S.originale.find((o) => o.id === o0.id);
  pruefe(S.originale.length === 2 && Object.keys(window.__ablage).length === 2 && o1 && o1.importId !== altImp && !D.buchungen.some((b) => b.importId === altImp) && D.buchungen.filter((b) => b.importId === o1.importId).length === n0,
         `Neu einlesen: ${S.originale.length} Originale, Ablage ${Object.keys(window.__ablage).length}, Buchungen ${D.buchungen.filter((b) => b.importId === o1?.importId).length} statt ${n0}`);
  // Export: Pfade nach Depot sortiert, alle Kennungen
  zipExportieren();
  const ix = window.__zip?.index || [];
  pruefe(ix.length === 2 && ix.every((x) => x.pfad.startsWith("originale/Test 23/") && window.__ablage[x.id]) && /TR Export März\.csv$/.test(ix[0].pfad) && /LIESMICH|Wiederherstellen/.test(window.__zip.liesmich),
         "ZIP-Verzeichnis: " + JSON.stringify(ix.map((x) => x.pfad)));
  // Zuruecknehmen loescht das Original
  const imp = o1.importId;
  ui.seite = "buchungen"; ui.importWahl = imp; zeichnen();
  document.querySelector(`#inhalt [data-import-loeschen="${imp}"]`)?.click();
  pruefe(S.originale.length === 1 && !window.__ablage[o0.id] && !D.buchungen.some((b) => b.importId === imp), "Zurücknehmen räumt Original nicht auf");
  // Wiederherstellen aus ZIP: falsches Passwort, dann richtiges
  window.__zipDaten = JSON.stringify({ depots: { d9: neuesDepot("Aus ZIP", "eigen") }, aktiv: "d9", einstellungen: { einfuehrung: 99 }, originale: [{ id: "o1abcdef12", name: "a.pdf" }] });
  ui.wiederherstellen = { zip: "UEsDBA==", name: "export.zip" }; zeichnen();
  const form = () => document.getElementById("wiederherstellen-form");
  form().elements.pw.value = "falsch"; form().dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
  pruefe(!!ui.wiederherstellen && /Falsches Passwort/.test(document.getElementById("meldung").textContent), "Falsches ZIP-Passwort nicht gemeldet");
  form().elements.pw.value = "richtig"; form().dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
  // 0.109: erst Auswahl Hinzufügen / Ersetzen, nichts wird ungefragt überschrieben
  pruefe(!ui.wiederherstellen && ui.vollsicherung?.stand && /Sicherung einlesen/.test(document.getElementById("inhalt").textContent) && !S.depots.d9, "ZIP: Auswahl Hinzufügen/Ersetzen fehlt oder Daten schon ersetzt: " + Object.keys(S.depots));
  { const oc = window.confirm; window.confirm = () => true; document.querySelector('#inhalt [data-los="voll-ersetzen"]')?.click(); window.confirm = oc; }
  pruefe(!ui.vollsicherung && S.depots.d9?.name === "Aus ZIP" && S.originale?.length === 1, "ZIP-Wiederherstellen: " + Object.keys(S.depots));
  // 0.109: Hinzufügen – eigenes Depot bleibt, gleiche ID aus der Sicherung wird neues Depot, Alarm zeigt auf das neue Depot
  {
    const fp = (d) => JSON.stringify([d?.name, d?.rolle, d?.buchungen, Object.keys(d?.instrumente || {})]); const eigen = fp(S.depots.d9);
    const st = alsGesamtstand({ depots: { d9: Object.assign(neuesDepot("Vom Handy", "eigen"), { instrumente: { i1: { name: "Apple" } }, buchungen: [{ nr: 1, typ: "kauf" }] }) }, aktiv: "d9",
      watchlist: [{ id: "wneu1", name: "Solana" }], alarme: [{ id: "aneu1", name: "Stop", bezug: "p:d9:i1", art: "unter", wert: 1 }] });
    ui.vollsicherung = { stand: st }; zeichnen();
    document.querySelector('#inhalt [data-los="voll-hinzu"]')?.click();
    const neu = Object.keys(S.depots).find((k) => k !== "d9" && /^Vom Handy \(Sicherung /.test(S.depots[k].name));
    pruefe(!ui.vollsicherung && fp(S.depots.d9) === eigen && neu && S.depots[neu].buchungen.length === 1 && S.watchlist.some((w) => w.id === "wneu1") && S.alarme.some((a) => a.name === "Stop" && a.bezug === `p:${neu}:i1`),
      "Sicherung hinzufügen: " + JSON.stringify(Object.values(S.depots).map((d) => d.name)) + " Alarm " + JSON.stringify(S.alarme?.map((a) => a.bezug)) + " gleich " + (fp(S.depots.d9) === eigen) + " bu " + S.depots[neu]?.buchungen.length + " wl " + S.watchlist.some((w) => w.id === "wneu1") + " vs " + !!ui.vollsicherung);
    const vorher = Object.keys(S.depots).length; ui.vollsicherung = { stand: st }; zeichnen();
    document.querySelector('#inhalt [data-los="voll-weg"]')?.click();
    pruefe(!ui.vollsicherung && Object.keys(S.depots).length === vorher, "Sicherung abbrechen ändert Daten");
    // 0.110: dieselbe Sicherung ein zweites Mal - auch das zweite neue Depot bekommt seinen Alarm; Basiswert-Alarm "b:" zeigt aufs neue Depot
    const st2 = alsGesamtstand({ depots: { d9: Object.assign(neuesDepot("Vom Handy", "eigen"), { instrumente: { i1: { name: "Apple" } }, buchungen: [{ nr: 1, typ: "kauf" }] }) }, aktiv: "d9",
      alarme: [{ id: "aneu1", name: "Stop", bezug: "p:d9:i1", art: "unter", wert: 1 }, { id: "bneu1", name: "Basis", bezug: "b:d9:i1", art: "unter", wert: 1 }] });
    const vorD = new Set(Object.keys(S.depots));
    ui.vollsicherung = { stand: st2 }; zeichnen(); document.querySelector('#inhalt [data-los="voll-hinzu"]')?.click();
    const neu2 = Object.keys(S.depots).find((k) => !vorD.has(k));
    const ids = S.alarme.map((a) => a.id);
    pruefe(neu2 && S.alarme.some((a) => a.name === "Stop" && a.bezug === `p:${neu2}:i1`) && S.alarme.some((a) => a.name === "Basis" && a.bezug === `b:${neu2}:i1`)
      && S.alarme.some((a) => a.bezug === `p:${neu}:i1`) && new Set(ids).size === ids.length && !S.alarme.some((a) => a.bezug === "b:d9:i1"),
      "Zweite Sicherung: Alarme " + JSON.stringify(S.alarme.map((a) => a.id + "=" + a.bezug)));
    pruefe(S.depots[neu2]?.name === S.depots[neu].name + " 2", "Zweite Sicherung: Name nicht eindeutig: " + S.depots[neu2]?.name);
  }
  // 0.110: Passwort mit Rand-Leerzeichen/Zeilenumbruch (aus Telegram kopiert) wird angenommen
  {
    window.__zipDaten = JSON.stringify({ depots: { d7: neuesDepot("Kopiert", "eigen") }, aktiv: "d7", einstellungen: { einfuehrung: 99 } });
    ui.wiederherstellen = { zip: "UEsDBA==", name: "export.zip" }; zeichnen();
    const fo = document.getElementById("wiederherstellen-form");
    fo.elements.pw.value = " richtig \n"; fo.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    pruefe(!ui.wiederherstellen && !!ui.vollsicherung?.stand, "Passwort mit Leerzeichen/Zeilenumbruch abgelehnt: " + document.getElementById("meldung").textContent);
    document.querySelector('#inhalt [data-los="voll-weg"]')?.click();
    ui.wiederherstellen = { zip: "UEsDBA==", name: "export.zip" }; zeichnen();
    const fo2 = document.getElementById("wiederherstellen-form");
    fo2.elements.pw.value = " falsch "; fo2.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    pruefe(!!ui.wiederherstellen && !ui.vollsicherung, "Falsches Passwort mit Leerzeichen angenommen");
    ui.wiederherstellen = null;
  }
  // 0.110: Position ohne Wertpapier-Namen nie leer
  pruefe(posName({}, undefined) === "Wertpapier ohne Namen" && posName({}, "") === "Wertpapier ohne Namen" && posName({ name: "Apple" }, "x") === "Apple" && posName(undefined, "US0378331005") === "US0378331005",
    "posName-Fallback: " + JSON.stringify([posName({}, undefined), posName({ name: "Apple" }, "x"), posName(undefined, "US0378331005")]));
  // 0.110: Alarme nach Herkunft gruppiert (Watchlist zuerst, dann Depots), jede Zeile mit Herkunfts-Marke
  {
    const sA = S.alarme, sW = S.watchlist, sD = S.depots;
    S.depots = { ...sD, dz1: Object.assign(neuesDepot("Zeta-Depot", "eigen"), { instrumente: { iz: { name: "Zeta AG", ticker: "ZET" } } }),
                         da1: Object.assign(neuesDepot("Alpha-Depot", "eigen"), { instrumente: { ia: { name: "Alpha AG", ticker: "ALP" } } }) };
    S.watchlist = [{ id: "wg1", name: "Solana", ticker: "SOL-EUR" }];
    S.alarme = [{ id: "g1", name: "Z", bezug: "p:dz1:iz", art: "unter", wert: 1 }, { id: "g2", name: "A", bezug: "p:da1:ia", art: "unter", wert: 1 },
                { id: "g3", name: "W", bezug: "w:wg1", art: "ueber", wert: 1 }, { id: "g4", name: "weg", bezug: "w:gibtsnicht", art: "ueber", wert: 1 }];
    const h = document.createElement("div"); h.innerHTML = alarmGruppen(alarme());
    const k = [...h.querySelectorAll("h3.alarm-gruppe")].map((x) => x.textContent.replace(/\s+/g, " ").trim());
    const z = [...h.querySelectorAll("section")].map((s) => s.querySelectorAll("[data-alarm]").length);
    pruefe(k.length === 4 && /Watchlist 1/.test(k[0]) && /Alpha-Depot 1/.test(k[1]) && /Zeta-Depot 1/.test(k[2]) && /Wert fehlt 1/.test(k[3]) && z.join() === "1,1,1,1",
      "Alarm-Gruppen: " + JSON.stringify(k) + " " + z);
    pruefe(/💼 Zeta-Depot/.test(alarmZeile(S.alarme[0])) && /👁 Watchlist/.test(alarmZeile(S.alarme[2])), "Alarm ohne Herkunfts-Marke");
    S.alarme = sA; S.watchlist = sW; S.depots = sD;
  }
  // 0.111: Alarm in US-Dollar - geprueft am Euro-Kurs x EUR/USD (Sollwerte: 52,83 € x 1,07827 = 56,9650 $)
  {
    const sA = S.alarme, sW = S.watchlist, fxAlt = S.einstellungen.eurUsd;
    S.einstellungen.eurUsd = { kurs: 1.07827, datum: heute() };
    S.watchlist = [{ id: "wu1", name: "Solana", ticker: "SOL-EUR", kurs: 52.83 }];
    const U = (x) => ({ ...x, waehrung: "USD" });
    pruefe(nah(alarmKurs(U({ art: "unter" }), 52.83), 56.965, 0.001), "Dollar-Kurs falsch: " + alarmKurs(U({ art: "unter" }), 52.83));
    pruefe(!alarmStand(U({ art: "unter", wert: 56 }), 52.83).erreicht && alarmStand({ art: "unter", wert: 56 }, 52.83).erreicht, "unter 56 $ vs. unter 56 € verwechselt");
    pruefe(alarmStand(U({ art: "unter", wert: 57 }), 52.83).erreicht, "unter 57 $ nicht erreicht");
    pruefe(alarmStand(U({ art: "ueber", wert: 54 }), 52.83).erreicht && !alarmStand({ art: "ueber", wert: 54 }, 52.83).erreicht, "über 54 $ falsch");
    pruefe(alarmStand(U({ art: "zone", von: 54, bis: 57 }), 52.83).erreicht && !alarmStand({ art: "zone", von: 54, bis: 57 }, 52.83).erreicht, "Zone 54–57 $ falsch");
    pruefe(nah(alarmStand(U({ art: "ueber", wert: 95 }), 52.83).abstand, (95 / 56.965 - 1) * 100, 0.01), "Abstand zu 95 $ falsch: " + alarmStand(U({ art: "ueber", wert: 95 }), 52.83).abstand);
    const st = alarmStand(U({ art: "stufen", ziel: 58, start: 62, grob: 1, fein: 0.5 }), 52.83);
    pruefe(st.erreicht && st.stufe === st.stufen, "Stufen in $ (Ziel 58 $, Kurs 56,97 $) nicht erreicht: " + JSON.stringify(st));
    const st2 = alarmStand(U({ art: "stufen", ziel: 50, start: 60, grob: 1, fein: 0.5 }), 52.83);
    pruefe(!st2.erreicht && st2.stufe > 0, "Stufen in $ Zwischenstand falsch: " + JSON.stringify(st2));
    pruefe(!alarmUsd({ art: "prozent", prozent: -10, waehrung: "USD" }) && alarmStand({ art: "prozent", prozent: -10, basis: 60, waehrung: "USD" }, 52.83).erreicht, "Prozent-Alarm darf nicht umgerechnet werden");
    pruefe(/54,00\s\$/.test(alarmBedingung(U({ art: "unter", wert: 54 }), true)) && !/€/.test(alarmBedingung(U({ art: "unter", wert: 54 }), true)), "Bedingung in $: " + alarmBedingung(U({ art: "unter", wert: 54 }), true));
    S.alarme = [{ id: "u1", name: "Long-Zone", bezug: "w:wu1", art: "unter", wert: 54, waehrung: "USD", an: true }, { id: "u2", name: "Short-Zone", bezug: "w:wu1", art: "ueber", wert: 95, an: true }];
    const z1 = alarmZeile(S.alarme[0]);
    pruefe(/56,97\s\$/.test(z1) && /52,83\s€/.test(z1), "Alarmzeile ohne $ und €: " + z1.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
    const ww = wachterWerte().find((x) => x.ticker === "SOL-EUR");
    pruefe(ww?.marken.find((m) => m.id === "u1")?.waehrung === "USD" && !ww.marken.find((m) => m.id === "u2").waehrung, "Wächter bekommt Währung nicht: " + JSON.stringify(ww?.marken));
    const txt = alarmAlsText(S.alarme[0]);
    pruefe(/unter 54 \$$/.test(txt), "Alarm-Text ohne $: " + txt);
    const rueck = alarmeAusText(txt + "\nSolana | SOL-EUR | Euro | unter 50", false).neu;
    pruefe(rueck[0]?.waehrung === "USD" && rueck[0].wert === 54 && !rueck[1]?.waehrung && rueck[1]?.wert === 50, "Alarm-Text $ nicht zurückgelesen: " + JSON.stringify(rueck));
    ui.alarm = "neu"; ui.alarmEntwurf = { name: "", bezug: "w:wu1", art: "ueber", waehrung: "USD", an: true };
    const fh = alarmFormular();
    pruefe(/name="waehrung"/.test(fh) && /Kurs \$ \(melden bei Kurs ≥\)/.test(fh) && /1,0783 \$/.test(fh), "Formular ohne Währungswahl/$: " + (fh.match(/Kurs . \(melden[^<]*/) || [""])[0]);
    S.einstellungen.eurUsd = null;
    pruefe(!alarmStand(U({ art: "unter", wert: 57 }), 52.83).erreicht && alarmStand(U({ art: "unter", wert: 57 }), 52.83).abstand == null, "Ohne EUR/USD-Kurs darf ein $-Alarm nicht auslösen");
    ui.alarm = null; ui.alarmEntwurf = null;
    S.alarme = sA; S.watchlist = sW; S.einstellungen.eurUsd = fxAlt;
  }
  // 0.111: geteiltes Bild (Chart) als eigene Notiz - verkleinert auf 1600 px, JPEG
  {
    const sN = S.notizen; S.notizen = [];
    const c = document.createElement("canvas"); c.width = 2800; c.height = 1800;
    const g = c.getContext("2d"); g.fillStyle = "#14121c"; g.fillRect(0, 0, 2800, 1800); g.strokeStyle = "#ffa94d"; g.lineWidth = 8; g.beginPath(); g.moveTo(100, 1500); g.lineTo(900, 300); g.lineTo(1300, 700); g.lineTo(1700, 320); g.lineTo(2600, 1600); g.stroke();
    const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
    const datei = new File([blob], "solana_analyse.png", { type: "image/png" });
    pruefe(istBildDatei(datei) && istBildDatei({ name: "x.JPG" }) && !istBildDatei({ name: "export.dksafe", type: "" }), "istBildDatei falsch");
    bildImportAnbieten([datei]);
    pruefe(ui.seite === "notizen" && !!document.querySelector('#bild-import [data-bild-import="notiz"]'), "Bild-Import-Wahl fehlt");
    document.querySelector('#bild-import [data-bild-import="notiz"]').click();
    for (let i = 0; i < 60 && !S.notizen.length; i++) await new Promise((ok) => setTimeout(ok, 50));
    const n = S.notizen[0];
    pruefe(n && /^data:image\/jpeg;base64,/.test(n.bild?.daten) && n.bild.breite === 1600 && n.bild.hoehe === 1029 && n.titel === "solana analyse", "Bild-Notiz falsch: " + JSON.stringify(n && { ...n, bild: n.bild && { ...n.bild, daten: (n.bild.daten || "").slice(0, 30) } }));
    pruefe(!ui.bildImport && ui.notiz?.id === n?.id && !!document.querySelector('#notiz-form img[data-notiz-bild="gross"]'), "Notiz mit Bild nicht geöffnet");
    pruefe(/🖼️/.test(notizZeile(n)), "Notiz-Zeile ohne 🖼️");
    const fo = document.getElementById("notiz-form");
    fo.elements.titel.value = "SOL Doppeltop 54–95 $"; fo.elements.text.value = "Long ab 54 $, Short ab 95 $";
    fo.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    pruefe(n.titel === "SOL Doppeltop 54–95 $" && n.text === "Long ab 54 $, Short ab 95 $" && !!n.bild?.daten, "Bild-Notiz speichern verliert Bild/Text");
    ui.notiz = { id: n.id }; zeichnen();
    document.querySelector('#notiz-form [data-notiz-bild="weg"]').click();
    pruefe(!document.querySelector("#notiz-form img") && document.getElementById("notiz-form").elements.titel.value === "SOL Doppeltop 54–95 $", "Bild entfernen: Vorschau/Titel falsch");
    document.getElementById("notiz-form").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    pruefe(!n.bild && n.text === "Long ab 54 $, Short ab 95 $", "Bild nicht entfernt");
    bildImportAnbieten([datei]); document.querySelector('#bild-import [data-bild-import="weg"]').click();
    pruefe(!ui.bildImport && S.notizen.length === 1, "Verwerfen legt trotzdem an");
    S.notizen = sN; ui.notiz = null;
  }
  // 0.111 (Kritik 13.12.): Kerzen oder Linie frei waehlbar, 1J/5J gebuendelt, Kurse veralten und werden still neu geladen
  {
    const sE = S.einstellungen.chartModell, tage = [];
    for (let i = 0; i < 252; i++) { const d = new Date(Date.UTC(2026, 0, 5 + Math.floor(i / 5) * 7 + i % 5)); tage.push([d.toISOString().slice(0, 10), 100 + i % 7, 99 + i % 7, 103 + i % 7 + (i === 40 ? 20 : 0), 97 + i % 7, 1000]); }
    const wo = kerzenZusammen(tage, "woche");
    pruefe(wo.length === 51, "Wochen-Bündel Anzahl: " + wo.length);
    pruefe(wo[0][0] === "2026-01-05" && wo[0][2] === 99 && wo[0][1] === tage[4][1] && wo[0][5] === 5000 && wo[8][3] === 128, "Wochen-Bündel falsch: " + JSON.stringify(wo.slice(0, 1)) + " / " + JSON.stringify(wo[8]));
    pruefe(kerzenZusammen(tage, "monat").length === 12 && kerzenZusammen(tage, 3).length === 84, "Monats-/Anzahl-Bündel falsch");
    ui.hebelVerlauf = { "SOL-USD|1j": tage }; ui.hebelStand = {};
    const rk = { broker: "kraken_spot", einstieg: "100", einsatz: "1000", basis: "frei", zeitraum: "1j", basisFrei: { name: "Solana USD", symbol: "SOL-USD", punkte: [["2026-11-01", 1], ["2026-11-02", 2]] } };
    chartModellSetzen("kerzen");
    let c = document.createElement("div"); c.innerHTML = hebelChart(rk);
    pruefe(c.querySelector("svg")?.dataset.kerzen === "1" && /Wochenkerzen, aus den Tageskursen gebündelt/.test(c.textContent), "1J ohne Wochenkerzen: " + c.querySelector("svg")?.dataset.kerzen);
    // 5J (Wochenkurse): 260 Wochen -> 65 exakte 4-Wochen-Kerzen (Eroeffnung der 1., Schluss der 4., Hoch/Tief ueber alle) statt Linie
    const wk = []; for (let i = 0; i < 260; i++) { const d = new Date(Date.UTC(2021, 11, 20 + i * 7)); wk.push([d.toISOString().slice(0, 10), 50 + i % 9, 49 + i % 9, 55 + i % 9 + (i === 9 ? 30 : 0), 45 + i % 9, 100]); }
    ui.hebelVerlauf["SOL-USD|5j"] = wk;
    const c5 = document.createElement("div"); c5.innerHTML = hebelChart(Object.assign({}, rk, { zeitraum: "5j" }));
    const v4 = kerzenZusammen(wk, 4);
    pruefe(c5.querySelector("svg")?.dataset.kerzen === "1" && /4-Wochen-Kerzen/.test(c5.textContent) && v4.length === 65 && v4[2][2] === wk[8][2] && v4[2][1] === wk[11][1] && v4[2][3] === 55 + 0 + 30 && v4[2][5] === 400,
      "5J ohne 4-Wochen-Kerzen: " + c5.querySelector("svg")?.dataset.kerzen + " " + JSON.stringify(v4[2]));
    chartModellSetzen("linie"); c.innerHTML = hebelChart(rk);
    pruefe(S.einstellungen.chartModell === "linie" && c.querySelector("svg")?.dataset.kerzen === "0" && !!c.querySelector("polyline"), "Linie im Hebel-Chart nicht gewählt");
    const tk = document.createElement("div"); tk.innerHTML = hebelZeitraumKnoepfe(rk);
    pruefe(!!tk.querySelector('[data-chart-modell="linie"].aktiv') && !!tk.querySelector('[data-chart-modell="kerzen"]'), "Darstellungs-Knöpfe fehlen");
    // Frische: ohne Stand (alt gesetzt) nicht neu, Stand 20 Min. alt -> neu (Tageskurse), 1W nach 6 Min., Fehlschlag sperrt 60 s
    pruefe(!hebelNeuLaden("SOL-USD|1j"), "Ohne Stand neu geladen");
    ui.hebelStand["SOL-USD|1j"] = Date.now() - 20 * 60e3; pruefe(hebelNeuLaden("SOL-USD|1j"), "Veraltete Tageskurse nicht neu geladen");
    ui.hebelStand["SOL-USD|1j"] = Date.now() - 5 * 60e3; pruefe(!hebelNeuLaden("SOL-USD|1j"), "Frische Tageskurse neu geladen");
    ui.hebelVerlauf["SOL-USD|1w"] = tage.slice(0, 5); ui.hebelStand["SOL-USD|1w"] = Date.now() - 6 * 60e3; pruefe(hebelNeuLaden("SOL-USD|1w"), "1W nach 6 Min. nicht neu");
    pruefe(hebelNeuLaden("SOL-USD|3m"), "Nie geladen -> laden"); ui.hebelFehl = { "SOL-USD|3m": Date.now() }; pruefe(!hebelNeuLaden("SOL-USD|3m"), "Fehlschlag sperrt nicht");
    tk.innerHTML = hebelZeitraumKnoepfe(Object.assign({}, rk, { zeitraum: "1j" })); pruefe(/Stand \d{1,2}:\d\d/.test(tk.textContent), "Hebel: Stand fehlt");
    pruefe(tradeNeuLaden([[1, 2]], "X|1m|15m", "1m", "15m") === false, "Trade ohne Stand neu");
    ui.tradeStand = { "X|1m|15m": Date.now() - 3 * 60e3, "X|6m": Date.now() - 3 * 60e3 };
    pruefe(tradeNeuLaden([[1, 2]], "X|1m|15m", "1m", "15m") && !tradeNeuLaden([[1, 2]], "X|6m", "6m", "1d"), "Trade-Frische falsch");
    ui.hebelVerlauf = null; ui.hebelStand = {}; ui.hebelFehl = {}; ui.tradeStand = {};
    if (sE) S.einstellungen.chartModell = sE; else delete S.einstellungen.chartModell;
  }
  // 0.111: Fallbeispiel Hyperliquid (eigene SOL-Analyse 13.12.): Wartungsmarge je Coin = 1/(2 x max. Hebel), Gebuehr 0,045 % je Seite.
  //   Sollwerte (Python): long d = (1/H - 2f - m)/(1 - f - m), short d = (1/H - 2f - m)/(1 + f + m)
  //   SOL long 54 $ 10x -> 49,894105 · SOL short 95 $ 10x -> 101,864791 · ETH long 2000 10x -> 1838,497269 · BTC long 80000 10x -> 72981,105314
  {
    const R = (sym, richtung, e, h) => ({ broker: "hyperliquid", richtung, einstieg: String(e), hebel: String(h), einsatz: "100", basis: "frei", basisFrei: { name: sym, symbol: sym, punkte: [["2026-12-12", e], ["2026-12-13", e]] } });
    const ko = (r) => hebelRechnen(r)?.ko, nah = (a, b) => Math.abs(a - b) < 1e-6;
    pruefe(nah(ko(R("SOL-USD", "long", 54, 10)), 49.894104971525316), "HL SOL Long 54 10x: " + ko(R("SOL-USD", "long", 54, 10)));
    pruefe(nah(ko(R("SOL-USD", "short", 95, 10)), 101.86479106733628), "HL SOL Short 95 10x: " + ko(R("SOL-USD", "short", 95, 10)));
    pruefe(nah(ko(R("ETH-USD", "long", 2000, 10)), 1838.4972691542034), "HL ETH Long 2000 10x: " + ko(R("ETH-USD", "long", 2000, 10)));
    pruefe(nah(ko(R("BTC-EUR", "long", 80000, 10)), 72981.1053138139), "HL BTC Long 80000 10x: " + ko(R("BTC-EUR", "long", 80000, 10)));
    pruefe(hebelRechnen(R("SOL-USD", "long", 54, 25)).hebelZuHoch === 20 && hebelRechnen(R("BTC-USD", "long", 80000, 40)).hebelZuHoch == null, "HL Höchsthebel falsch");
    pruefe(hlCoin({ coin: "XBT" })?.max === 40 && hlCoin({ coin: "hype" })?.max === 10 && !hlCoin({ coin: "PEPE" }), "hlCoin falsch");
    const fx = R("PEPE-USD", "long", 1, 10); pruefe(hebelRechnen(fx).wartung === 2.5, "HL unbekannter Coin nicht 2,5 %");
  }
  // 0.111 Gesamtpruefung (Wunsch 13.12.: alles von Version 1 bis jetzt) - Luecken ohne eigenen Test
  {
    // 0.105/0.106 Earnings-Uhrzeit: 15.12.2026 (Winterzeit, New York = UTC-5, Berlin = UTC+1)
    const ts = (h, m) => Date.UTC(2026, 11, 15, h, m) / 1000;
    const ez = (sek, extra = {}) => earningsZeitText({ earningsZeit: { "2026-12-15": sek }, ...extra }, "2026-12-15");
    pruefe(ez(ts(13, 0)) === "vorbörslich · ca. 14:00 MEZ (08:00 New York)", "Earnings vorbörslich: " + ez(ts(13, 0)));
    pruefe(ez(ts(17, 0)).startsWith("während der Börsenzeit · ca. 18:00 MEZ (12:00 New York)"), "Earnings während: " + ez(ts(17, 0)));
    pruefe(ez(ts(21, 30)).startsWith("nachbörslich · ca. 22:30 MEZ (16:30 New York)"), "Earnings nachbörslich: " + ez(ts(21, 30)));
    pruefe(ez(ts(14, 29)).startsWith("vorbörslich") && ez(ts(14, 30)).startsWith("während"), "Earnings Grenze 9:30 NY");
    pruefe(ez(ts(5, 0)) === "Uhrzeit offen" && earningsZeitText({}, "2026-12-15") === "Uhrzeit offen", "Earnings ohne Uhrzeit: " + ez(ts(5, 0)));
    const mitCall = ez(ts(21, 5), { callZeit: { "2026-12-15": ts(22, 0) }, earningsGeschaetzt: true });
    pruefe(mitCall === "nachbörslich · ca. 22:05 MEZ (16:05 New York) · Call 23:00 MEZ (17:00 New York) · Termin geschätzt", "Earnings mit Call: " + mitCall);
    pruefe(earningsZeitText({ earningsZeit: { "2026-07-15": Date.UTC(2026, 6, 15, 12, 0) / 1000 } }, "2026-07-15") === "vorbörslich · ca. 14:00 MESZ (08:00 New York)", "Earnings Sommerzeit");
    // 0.48 Analysten-Noten auf Deutsch
    pruefe(note("Overweight") === "Übergewichten" && note(" equal-weight ") === "Marktgewichten" && note("Strong Buy") === "Stark kaufen" && note("Frobnicate") === "Frobnicate" && note("") === "", "Analysten-Noten Deutsch falsch");
    // 0.83 Nach Update suchen: Versionsvergleich
    pruefe(versionNeuer("0.111", "0.110") && versionNeuer("0.100", "0.99") && versionNeuer("v1.0", "0.111") && !versionNeuer("0.110", "0.111") && !versionNeuer("0.111", "v0.111"), "Versionsvergleich falsch");
    ui.update = { ich: "0.111", neu: "0.111", neuer: false }; pruefe(/neueste Version \(0\.111\)/.test(updateErgebnis()), "Update: neueste Version");
    ui.update = { ich: "0.110", neu: "0.111", neuer: true }; pruefe(/Version 0\.111 ist da/.test(updateErgebnis()) && updateErgebnis().includes(UPDATE_SEITE), "Update: neuere Version");
    ui.update = null;
    // 0.64 Benachrichtigungsverlauf: 25 Meldungen -> 20 sichtbar + „Alle anzeigen (25)“
    const vd = { eintraege: Array.from({ length: 25 }, (_, i) => ({ art: i % 2 ? "alarm" : "news", titel: "Meldung " + i, text: "T" + i, t: Date.UTC(2026, 11, 13, 8, i) })), laeufe: [] };
    const altV = APP && APP.wachterVerlauf; if (APP) APP.wachterVerlauf = () => JSON.stringify(vd); window.__verlaufTest = vd;
    ui.verlaufAlle = false; let vk = verlaufKarte();
    pruefe((vk.match(/class="titel"/g) || []).length === 20 && /Alle anzeigen \(25\)/.test(vk) && vk.includes("Meldung 0") && !vk.includes("Meldung 20<"), "Verlauf: 20 + Alle anzeigen");
    ui.verlaufAlle = true; vk = verlaufKarte(); pruefe((vk.match(/class="titel"/g) || []).length === 25 && /🔔/.test(vk) && /📰/.test(vk), "Verlauf: alle 25");
    ui.verlaufAlle = false; if (APP) APP.wachterVerlauf = altV; window.__verlaufTest = null;
    // 0.85 Spot direkt beim Broker / Kraken Spot: kein Knock-out, Gewinn nach Gebuehr (Sollwerte: (1+0,1)-1 = 10 %; Kraken 0,4 %: 0,1 - 0,004 - 0,0044 = 9,16 %)
    const sp = hebelRechnen({ broker: "spot_broker", einstieg: "100", einsatz: "1000", ziel: "110" });
    pruefe(sp && sp.spot && sp.ko === 0 && Math.abs(sp.gewinn - 10) < 1e-9, "Spot beim Broker: " + JSON.stringify(sp && [sp.ko, sp.gewinn]));
    const ks = hebelRechnen({ broker: "kraken_spot", einstieg: "100", einsatz: "1000", ziel: "110" });
    pruefe(ks && Math.abs(ks.gewinn - 9.16) < 1e-9, "Kraken Spot nach Gebühr: " + (ks && ks.gewinn));
  }
  // ZIP-Datei im Import wird erkannt
  ui.wiederherstellen = null;
  await dateienEinlesen([new File([new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3])], "Depot-Kompass-Export-2026-11-13.zip")]);
  pruefe(ui.wiederherstellen?.zip && /Verschlüsselte ZIP/.test(document.getElementById("inhalt").textContent), "ZIP-Datei im Import nicht erkannt: wh " + JSON.stringify(ui.wiederherstellen) + " | " + document.getElementById("meldung").textContent + " | " + document.querySelector("#inhalt h2")?.textContent);
  ui.wiederherstellen = null;
  return f;
}

/** Screenshots (0.42): erfundene TR-Screenshots per Texterkennung, danach Wochen-Export ersetzt sie. Echte Zeit noetig (cdp_lauf.py). */
async function screenshotTest() {
  const f = [], soll = (await (await fetch("testfaelle/erwartet.json")).json())["22"];
  const pruefe = (ok, text) => { if (!ok) f.push(text); };
  localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
  const bild = async (n) => new File([await (await fetch("testfaelle/" + n)).blob()], n.replace(/^\d+[a-z]_/, ""), { type: "image/png" });
  const vorschau = [];
  for (const n of ["22a_Screenshot_20260315-123506_Trade Republic.png", "22b_Screenshot_20260320-201113_Trade Republic.png"]) {
    await dateienEinlesen([await bild(n)]);
    const v = ui.vorschau;
    pruefe(!!v, `Fall 22 ${n}: keine Vorschau – ${document.getElementById("meldung").textContent}`);
    if (!v) continue;
    vorschau.push(v.buchungen[0]);
    pruefe(/stimmt/.test(v.hinweis || ""), `Fall 22 ${n}: Gegenprobe „${v.hinweis}“`);
    const k = document.getElementById("vorschau-konto"); if (k) { k.value = "Test 22"; k.dispatchEvent(new Event("change", { bubbles: true })); }
    ui.seite = "daten"; zeichnen(); vorschauUebernehmen();
  }
  const [k1, k2] = vorschau;
  pruefe(k1?.typ === "kauf" && k1?.datum === soll.datum_kauf && nah(k1?.stueck, 4, 1e-9) && nah(k1?.kurs, 125) && nah(k1?.gebuehr, 1) && nah(k1?.kasse, -501), `Fall 22 Kauf: ${JSON.stringify(k1)}`);
  pruefe(k2?.typ === "verkauf" && k2?.datum === soll.datum_verkauf && nah(k2?.stueck, 1.5, 1e-9) && nah(k2?.kurs, 130) && nah(k2?.kasse, 194), `Fall 22 Verkauf: ${JSON.stringify(k2)}`);
  pruefe(k2?.isin === instrumentId(k1?.isin, k1?.name, false) || namePasst(k1?.name, k2?.name), "Fall 22: Verkauf nicht dem gekauften Wert zugeordnet");
  oeffnen(Object.entries(S.depots).find(([, d]) => d.name === "Test 22")?.[0] || S.aktiv);
  const pos = () => Object.values(bestand()).filter((p) => p.stueck > 1e-9);
  const real = () => Object.values(bestand()).reduce((a, p) => a + p.realisiert, 0);
  pruefe(pos().length === 1 && nah(pos()[0].stueck, soll.stueck, 1e-9) && nah(pos()[0].einstand, soll.einstand) && nah(real(), soll.realisiert),
         `Fall 22 nach Screenshots: ${pos().map((p) => p.stueck + "/" + p.einstand)} real ${real()}`);
  // Wochen-Export mit denselben Trades (ISIN) ins selbe Depot
  const csv = await (await fetch("testfaelle/22c_traderepublic_export.csv")).text();
  ui.vorschau = erkennen(csv, "export.csv"); ui.vorschau.ziel = S.aktiv; ui.vorschau.zielGewaehlt = true; vorschauPruefen(ui.vorschau);
  ui.seite = "daten"; zeichnen(); vorschauUebernehmen();
  pruefe(D.buchungen.length === 2 && !D.buchungen.some((b) => b.screenshot) && pos().length === 1 && pos()[0].instrument === "DE000TEST221" && nah(pos()[0].stueck, soll.stueck, 1e-9),
         `Fall 22 nach Export: ${D.buchungen.length} Buchungen, Screenshot übrig ${D.buchungen.filter((b) => b.screenshot).length}, Positionen ${pos().map((p) => p.instrument + " " + p.stueck)}`);
  // 24 Screenshots anderer Broker (ab 0.49): Scalable (hell), Smartbroker+ (dunkel, Aktivität), Revolut (englisch)
  for (const [n, typ, name, st, kurs, kasse, datum, isin] of [
    ["24a_Screenshot_20261108-101800_Scalable.png", "kauf", "Test Industrie AG", 15, 42, -630.99, "2026-11-08", "DE000TEST241"],
    ["24b_Screenshot_20261109-140500_Smartbroker.png", "verkauf", "Test Pharma SE", 40, 18.5, 736, "2026-11-09", "DE000TEST242"],
    ["24c_Screenshot_20261110-091200_Revolut.png", "kauf", "Test Robotics Inc", 3, 150, -450, "2026-11-10", ""],
    ["24d_Screenshot_20261111-080000_Kraken.png", "kauf", "Bitcoin", 0.01, 60000, -601.5, "2026-11-11", ""],
    ["24e_Screenshot_20261112-190000_Bitvavo.png", "kauf", "Cardano", 500, 0.4, -200.5, "2026-11-12", ""]]) {
    ui.vorschau = null;
    await dateienEinlesen([await bild(n)]);
    const v = ui.vorschau, b = v?.buchungen?.[0];
    pruefe(b && b.typ === typ && namePasst(name, b.name) && nah(b.stueck, st, 1e-9) && nah(b.kurs, kurs) && nah(b.kasse, kasse) && b.datum === datum && (!isin || b.isin === isin) && /stimmt/.test(v.hinweis || ""),
           `Fall 24 ${n}: ${JSON.stringify(b)} „${v?.hinweis}“ ${document.getElementById("meldung").textContent}`);
  }
  // 24f (14.12.2026): Bestandsübersicht (Kraken „Guthaben“) – Einstand = Wert ÷ (1 + G/V-%), Euro als Kontostand
  ui.vorschau = null;
  await dateienEinlesen([await bild("24f_Screenshot_20261214-060900_Kraken.png")]);
  { const v = ui.vorschau, B = v?.buchungen || [], e = (c) => B.find((b) => b.typ === "einbuchung" && b.isin === c);
    const soll = [["TRX", 200, 62.5], ["XRP", 50, 50], ["ADA", 250, 125]];
    pruefe(v && /Bestand/.test(v.format) && v.konto === "Kraken" && soll.every(([c, st, ein]) => e(c) && nah(e(c).stueck, st, 1e-9) && nah(e(c).einstand, ein) && e(c).datum === "2026-12-14" && e(c).startbestand)
           && B.some((b) => b.typ === "einzahlung" && nah(b.betrag, 25)) && B.length === 4,
           `Fall 24f Bestand: ${v?.format} ${v?.konto} ${JSON.stringify(B.map((b) => [b.typ, b.isin, b.stueck, b.einstand, b.betrag]))} „${v?.hinweis}“ ${document.getElementById("meldung").textContent}`); }
  ui.vorschau = null;
  // 24g/24h (14.12.2026): Bestandslisten anderer Broker – Scalable (Stk. + %), comdirect (Stück, Kaufkurs, Kurswert)
  for (const [datei, broker, soll] of [["24g_Screenshot_20261214-071500_Scalable.png", "Scalable", [["Test Industrie AG", 15, 600], ["Test Pharma SE", 40, 800], ["Test Welt ETF", 12.5, 1000]]],
                                       ["24h_Screenshot_20261214-072000_comdirect.png", "comdirect", [["Test Energie AG", 10, 200], ["Test Chemie AG", 4, 500]]]]) {
    ui.vorschau = null;
    await dateienEinlesen([await bild(datei)]);
    const v = ui.vorschau, B = v?.buchungen || [], e = (n) => B.find((b) => b.typ === "einbuchung" && b.name === n);
    pruefe(v && /Bestand/.test(v.format) && v.konto === broker && B.length === soll.length
           && soll.every(([n, st, ein]) => e(n) && nah(e(n).stueck, st, 1e-9) && nah(e(n).einstand, ein) && e(n).datum === "2026-12-14" && e(n).startbestand),
           `Fall ${datei.slice(0, 3)} Bestand: ${v?.format} ${v?.konto} ${JSON.stringify(B.map((b) => [b.name, b.stueck, b.einstand]))} „${v?.hinweis}“ ${document.getElementById("meldung").textContent}`);
  }
  ui.vorschau = null;
  // Short-Zertifikat per Screenshot (0.43): Art Zertifikat, Richtung short, KI sagt "Short"
  await dateienEinlesen([await bild("22d_Screenshot_20260321-101500_Trade Republic.png")]);
  const vs = ui.vorschau, bs = vs?.buchungen?.[0];
  pruefe(bs && bs.art === "Zertifikat" && bs.richtung === "short" && nah(bs.stueck, 50, 1e-9) && nah(bs.kasse, -251) && /Short/.test(vs.hinweis || ""), `Fall 22 Short: ${JSON.stringify(bs)} „${vs?.hinweis}“`);
  if (vs) { vs.ziel = S.aktiv; vs.zielGewaehlt = true; vorschauPruefen(vs); ui.seite = "daten"; zeichnen(); vorschauUebernehmen(); }
  const inst = Object.values(D.instrumente).find((i) => /Turbo Short/i.test(i.name));
  pruefe(inst?.richtung === "short" && inst?.art === "Zertifikat", `Fall 22 Short-Wert: ${JSON.stringify(inst)}`);
  pruefe(/Test Turbo Short \(Zertifikat\): Short, Einstiegskurs/.test(kiDaten("check")), "KI kennt Short nicht: " + kiDaten("check").split("\n").find((z) => /Turbo/.test(z)));
  // Namensbeispiele
  for (const [n, r] of [["NVIDIA Turbo Short", "short"], ["VONTOBEL TURBOP O.END NVIDIA 224,83", "short"], ["DAX Mini Long", "long"], ["Call Optionsschein SAP", "long"],
                        ["Put auf Tesla", "short"], ["Siemens Energy", null], ["Faktor 5x Short Gold", "short"], ["Longevity AG", null]])
    pruefe(richtungAusName(n) === r, `Richtung „${n}“: ${richtungAusName(n)} statt ${r}`);
  return f;
}

/** Nur zum Durchlesen: sichtbarer Text aller Seiten (tests/texte.sh). */
async function texteSammeln() {
  await beispielStand();
  S.sachwerte = [{ id: "s1", name: "Laptop", art: "Technik", kaufdatum: "2025-01-01", kaufpreis: 1200, verlust: 25, wert: null }];
  const aus = [];
  const seiten = ["uebersicht", "positionen", "watchlist", "kalender", "news", "notizen", "mehr", "daten", "depots", "buchungen", "sicherheit",
                  "datenschutz", "einstellungen", "schluessel", "ki", "hinweise", "unterstuetzen", "webseiten", "sachwerte", "steuer", "feedback"];
  for (const sn of seiten) { ui.alle = undefined; zeige(sn); aus.push("=== " + sn + "\n" + document.getElementById("inhalt").innerText); }
  ui.einfuehrung = 1; zeichnen(); aus.push("=== einfuehrung 1\n" + document.getElementById("inhalt").innerText);
  ui.einfuehrung = 2; zeichnen(); aus.push("=== einfuehrung 2\n" + document.getElementById("inhalt").innerText);
  ui.einfuehrung = 3; zeichnen(); aus.push("=== einfuehrung 3\n" + document.getElementById("inhalt").innerText);
  ui.einfuehrung = null; ui.plus = "depot"; zeige("uebersicht"); ui.plus = "depot"; zeichnen(); aus.push("=== plus\n" + document.getElementById("inhalt").innerText);
  ui.depotEdit = S.aktiv; zeichnen(); aus.push("=== bearbeiten\n" + document.getElementById("inhalt").innerText);
  const pre = document.createElement("pre"); pre.id = "texte"; pre.textContent = aus.join("\n\n"); document.body.appendChild(pre);
  return [];
}

/** Seitenmodus fuer den Rahmen: Seite zeigen, Ueberlauf messen. */
async function seitePruefen(q) {
  if (q.get("gross")) {                 // grosser erfundener Bestand (6 Depots) - fuer Bildschirmfotos der Webseite
    localStorage.clear(); S = leererGesamtstand(); S.einstellungen.einfuehrung = 99; oeffnen("d1"); ui.einfuehrung = null;
    const namen = ["1_kraken_krypto_halten_ledgers.csv", "2_bitvavo_krypto_sparplan.csv", "3_okx_krypto_handel.csv", "4_scalable_etf_sparplan.csv",
                   "5_smartbroker_einzelwerte.csv", "6_traderepublic_daytrading.csv", "7_kursliste_wochenkurse.csv"];
    await dateienEinlesen(await Promise.all(namen.map(async (n) => { const t = await datei(n, "grosstest/"); return { name: n, text: async () => t }; })));
    for (let k = 0; ui.vorschau && k < 20; k++) vorschauUebernehmen();
    ui.alle = true;
  } else await beispielStand();
  if (q.get("ki")) { S.einstellungen.ki = true; S.einstellungen.kiModelle = ["meta-llama/llama-3.3-70b-instruct:free"]; S.einstellungen.kiModell = S.einstellungen.kiModelle[0]; }
  // KI-Chat (ab 0.46): erfundenes Beispiel-Gespraech fuer die Layout-Pruefung (Chat, Beispiele, Verlauf)
  if (q.get("kichat")) { S.einstellungen.ki = true; S.kiChats = [{ id: "k1", titel: "Earnings auswerten · Alpha AG", anbieter: "anthropic", modell: "beispiel-modell-mit-sehr-langem-namen-2026",
    erstellt: "2026-11-15T10:00:00Z", nachrichten: [{ rolle: "nutzer", daten: true, text: "Die neuesten Quartalszahlen sind draußen …\n\nWert: Alpha AG (Aktie)" },
    { rolle: "ki", text: "## Kurzfazit\nDas Ergebnis je Aktie lag **12 % über der Erwartung**. Umsatz und Gewinn wachsen seit vier Quartalen.\n\n- Chance: Margen steigen\n- Risiko: hohe Bewertung\n\nKeine Anlageberatung – die Entscheidung liegt bei dir." },
    { rolle: "nutzer", text: "Was bedeutet das für meinen Einstieg bei 52,70?" },
    { rolle: "fehler", text: "Zu viele Anfragen oder Kontingent aufgebraucht. Bitte kurz warten oder ein anderes Modell wählen." }] }]; ui.kiChatId = "k1"; }
  if (q.get("kireiter")) ui.kiReiter = q.get("kireiter");
  // Depot teilen / geteiltes Depot empfangen (ab 0.47)
  if (q.get("teilen")) ui.depotTeilen = S.aktiv;
  if (q.get("empfang")) ui.depotEmpfang = { depot: { name: "Depot einer anderen Person mit langem Namen", instrumente: D.instrumente, buchungen: D.buchungen }, erstellt: "2026-11-15T10:00:00Z" };
  // Analysten-Karte (ab 0.46): erfundene Werte an der ersten Aktie, Detailansicht offen
  if (q.get("analysten")) { const [id, i] = Object.entries(D.instrumente).find(([, x]) => (x.art || "Aktie") === "Aktie") || [];
    if (i) { i.kurs = 100; i.termine = { ...(i.termine || {}), stand: "2026-11-15", analysten: { mittel: 125.5, median: 120, hoch: 180, tief: 80, anzahl: 31, empfehlung: "buy", wert: 1.8,
      verteilung: { starkKaufen: 8, kaufen: 15, halten: 6, verkaufen: 1, starkVerkaufen: 1 },
      historie: [{ datum: "2026-11-12", haus: "Beispielbank Research International", von: "Hold", zu: "Buy", ziel: 130, zielVorher: 95 }, { datum: "2026-11-02", haus: "Musterhaus", von: "Buy", zu: "Buy", ziel: 110, zielVorher: 110 }] } };
      window.__analystenId = id; } }
  S.sachwerte = [{ id: "s1", name: "Spiegelreflexkamera mit Objektiv und Zubehör", art: "Technik", kaufdatum: "2024-03-01", kaufpreis: 2899.99, verlust: 25, wert: null },
                 { id: "s2", name: "Goldbarren 100 g", art: "Edelmetall (physisch)", kaufdatum: "2023-05-01", kaufpreis: 6100, verlust: 0, wert: 11250 }];
  if (q.get("heat")) ui.posAnsicht = "heatmap";
  if (q.get("rechner")) { ui.rechnerOffen = true; ui.rechner = { einstieg: "18.540,25", hebel: "12,5", stop: "17.900", ziel: "19.800", einsatz: "2500", richtung: "long" }; }
  if (q.get("nachkauf")) { ui.nachkaufOffen = true; ui.nachkauf = { name: "Bitcoin", bestand: "0,005062", einstand: "98.972,23", kurs: "59.000", kursDatum: "2026-11-16", art: "krypto", budget: "500", ziel: "80.000", limit: "50.250", limit2: "45.000", ausstieg: "85000", trigger: "80000", gebuehrAn: true, gebuehr: "0,25" }; }
  if (q.get("rechner3")) { ui.posgrOffen = true; ui.posgr = { art: "krypto", richtung: "long", einstieg: "59.000", stop: "56.050", maxverlust: "50", kapital: "5.000", ziel: "65.000", gebuehrAn: !!q.get("gebuehr"), gebuehr: "0,25" }; ui.gewinnOffen = true; ui.gewinn = { name: "Bitcoin", art: "krypto", modus: "pct", bestand: "0,01353658", einstand: "73.947,61", k1: "80.000", a1: "50", k2: "90.000", a2: "25", gebuehrAn: true, gebuehr: "0,25" }; }
  if (q.get("betrag")) { ui.gewinnOffen = true; ui.gewinn = { name: "Rheinmetall", art: "aktie", modus: "betrag", bestand: "3", einstand: "600", k1: "1.022", b1: "500", k2: "1.200", b2: "800", gebuehrAn: !!q.get("gebuehr"), gebuehr: "0,25" }; }
  if (q.get("ampel")) { for (const [d, k] of [["openai", "sk-or-v1-abcdefabcdef1234"], ["anthropic", "sk-ant-api03-abcdefabcdef1234"], ["finnhub", "abcdefabcdef1234abcdef"]]) {
      localStorage.setItem("test-schluessel-" + d, k); (S.einstellungen.schluesselStatus ||= {})[d] = schluesselFormat(d, k); }
    S.einstellungen.schluesselStatus.finnhub = { s: "ok", t: "Gültig – vom Dienst bestätigt." }; }
  if (q.get("plannotiz")) { S.notizen = [{ id: "n9", titel: "Rheinmetall Gewinnmitnahme", text: "Einstand 600", datum: "2026-11-16T10:00:00Z", bezug: "",
      plan: { typ: "gewinn", daten: { art: "aktie", modus: "betrag", bestand: "3", einstand: "600", k1: "1.022", b1: "500", k2: "1.200", b2: "800" } } }]; }
  if (q.get("dollar")) { S.einstellungen.eurUsd = { kurs: 1.0842, datum: "2026-11-16" }; for (const k of ["posgr", "gewinn", "nachkauf"]) if (ui[k]) ui[k].waehrung = "usd"; }
  if (q.get("alarme")) {
    S.watchlist = [{ id: "w1", name: "Rheinmetall", kennung: "703000", ticker: "RHM.DE", art: "Aktie", kurs: 1488.5, aufgenommen: "2026-11-01" },
                   { id: "w2", name: "Bitcoin", kennung: "BTC", ticker: "BTC-EUR", art: "Krypto", kurs: 79120, aufgenommen: "2026-11-01" }];
    S.alarme = [{ id: "a1", name: "Kaufzone", bezug: "w:w1", art: "zone", von: 1380, bis: 1420, an: true }, { id: "a2", name: "Stop", bezug: "w:w1", art: "unter", wert: 1300, an: true },
                { id: "a3", name: "Ziel 1", bezug: "w:w1", art: "ueber", wert: 1650, an: true }, { id: "a4", name: "Rücksetzer", bezug: "w:w2", art: "prozent", prozent: -10, basis: 82000, an: true },
                { id: "a5", name: "Ausbruch", bezug: "w:w2", art: "ueber", wert: 78000, an: true }];
    ui.watchReiter = "alarme";
    if (q.get("alarme") === "form") { ui.alarm = "neu"; ui.alarmEntwurf = { name: "Kaufzone 2", bezug: "w:w1", art: "zone", von: 1250, bis: 1300, an: true }; }
  }
  if (q.get("einzeln")) ui.alle = false;
  if (q.get("plus")) ui.plus = q.get("plus");
  if (q.get("bearbeiten")) ui.depotEdit = S.aktiv;
  if (q.get("dunkel")) { S.einstellungen.design = "schwarz"; designAnwenden(); }
  if (q.get("kal")) { ui.kalArt = "gv"; ui.gvMonat = "2026-01"; }
  zeige(q.get("seite"));
  if (q.get("plannotiz")) { ui.notiz = { id: "n9" }; zeichnen(); }
  if (q.get("bedetail")) { const l = positionen().liste.filter((p) => !p.ohneKurs && p.einstand > 0); const p = q.get("bedetail") === "minus" ? l.find((x) => x.gv < 0) : l.find((x) => x.gv > 0);
    if (p) { ui.detail = p.id; zeichnen(); const d = document.querySelector(".be-karte details"); if (d) d.open = true; } }
  // Bildschirmfotos: Inhalt nach oben schieben statt rollen (Rollen wird im Aufnahme-Modus nicht gezeichnet); Kopf und Leiste bleiben stehen
  if (q.get("zu")) { const el = /^[.#\[]/.test(q.get("zu")) ? document.querySelector(q.get("zu")) : document.getElementById(q.get("zu")), inh = document.getElementById("inhalt");
    if (el && inh) inh.style.marginTop = -(el.getBoundingClientRect().top - inh.getBoundingClientRect().top - (+q.get("hoch") || 20)) + "px"; }
  if (window.__analystenId) { ui.detail = window.__analystenId; zeichnen(); }
  // 0.121: Stops setzen (Risikotabelle) und die neuen Aufklapper oeffnen – gemessen wird, was man wirklich sieht
  if (q.get("stops")) { for (const i of Object.values(D.instrumente).slice(0, 4)) if (i.kurs > 0) i.ausstieg = [{ id: "s1", art: "stop", kurs: i.kurs * 0.9 }]; zeichnen(); }
  for (const d of document.querySelectorAll(".gesamt-risiko details, .liq-karte")) d.open = true;
  if (q.get("schrift")) document.body.style.zoom = q.get("schrift") / 100;
  await new Promise((r) => setTimeout(r, 200));
  const breit = innerWidth, zu = [];
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.right > breit + 1 || r.left < -1) && getComputedStyle(el).position !== "fixed")
      zu.push((el.className || el.tagName) + "=" + (el.textContent || "").trim().slice(0, 20));
  }
  // Abgeschnittener Text (… oder Zeilen-Begrenzung) - ausser News-Titeln nirgends erlaubt
  for (const el of document.querySelectorAll("#inhalt *")) {
    const cs = getComputedStyle(el);
    if (el.closest(".zeile.news") || !el.childNodes.length) continue;
    const kurz = (cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) ||
                 (cs.webkitLineClamp && cs.webkitLineClamp !== "none" && el.scrollHeight > el.clientHeight + 1);
    if (kurz) zu.push("ABGESCHNITTEN " + (el.className || el.tagName) + "=" + (el.textContent || "").trim().slice(0, 30));
  }
  return { scroll: document.documentElement.scrollWidth - breit, zu: zu.slice(0, 3) };
}

(async () => {
  const q = new URLSearchParams(location.search);
  let text;
  if (q.get("sammeln")) { window.__textSammler = new Set(); window.__fehlend = new Set(); }
  if (q.get("sprache")) { const l = q.get("sprache"); window.sprache = () => l; }
  try {
    if (q.get("modus") === "kalender") {
      const f = await kalenderTest();
      text = f.length ? "FEHLER " + f.slice(0, 12).join(" ; ") : "OK";
      if (q.get("zahl")) text += " · " + ui.kalBericht;
    } else if (q.get("modus") === "klicken") {
      const f = await klickTest(!!q.get("gross"));
      text = f.length ? "FEHLER " + [...new Set(f)].slice(0, 15).join(" ; ") : "OK";
      if (q.get("zahl")) text += " · " + ui.klicks + " Klicks";
    } else if (q.get("modus") === "originale") {
      const f = await originaleTest();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "suche") {
      const f = await suchTest();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "boerse") {
      const f = await boerseTest();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "broker") {
      const f = await brokerTest();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "zertifikat") {
      const f = await zertifikatTest();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "screenshot") {
      const f = await screenshotTest();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0142") {
      const f = await neu0142Test(); text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0141") {
      const f = await neu0141Test(); text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0139") {
      const f = await neu0139Test(); text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0137") {
      const f = await neu0137Test(); text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0136") {
      const f = await neu0136Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0134") {
      const f = await neu0134Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0133") {
      const f = await neu0133Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0132") {
      const f = await neu0132Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0130") {
      const f = await neu0130Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0129") {
      const f = await neu0129Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0127") {
      const f = await neu0127Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0126") {
      const f = await neu0126Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0125") {
      const f = await neu0125Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0123") {
      const f = await neu0123Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0122") {
      const f = await neu0122Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0121") {
      const f = await neu0121Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0120") {
      const f = await neu0120Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0118") {
      const f = await neu0118Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0115") {
      const f = await neu0115Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0103") {
      const f = await neu0103Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0102") {
      const f = await neu0102Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0101") {
      const f = await neu0101Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu0100") {
      const f = await neu0100Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu099") {
      const f = await neu099Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu098") {
      const f = await neu098Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu094") {
      const f = await neu094Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu093") {
      const f = await neu093Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu092") {
      const f = await neu092Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "neu090") {
      const f = await neu090Test();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "englisch") {
      const f = await englischTest();
      text = f.length ? "FEHLER " + f.slice(0, 12).join(" ; ") : "OK";
    } else if (q.get("modus") === "texte") {
      await texteSammeln(); text = "OK";
    } else if (q.get("modus") === "mehrfach") {
      const f = await mehrfachTest();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
      if (q.get("zeit")) text += " · " + ui.messung;
    } else if (q.get("modus") === "faelle") {
      const f = await faelleTest();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    } else if (q.get("modus") === "gross") {
      const f = await grossTest();
      text = f.length ? "FEHLER " + f.slice(0, 12).join(" ; ") : "OK";
    } else if (q.get("modus") === "seite") {
      const r = await seitePruefen(q);
      text = r.scroll > 0 || r.zu.length ? `FEHLER ueberlauf ${r.scroll}px ${r.zu.join(" | ")}` : "OK";
    } else {
      const f = await rechnen();
      text = f.length ? "FEHLER " + f.join(" ; ") : "OK";
    }
  } catch (e) { text = "FEHLER Absturz: " + e.message + " @ " + String(e.stack || "").split("\n").slice(1, 4).join(" | "); }
  if (window.__textSammler) { const pre = document.createElement("pre"); pre.id = "sammlung"; pre.textContent = JSON.stringify({ texte: [...window.__textSammler], fehlend: [...window.__fehlend] }); document.body.append(pre); }
  document.title = "TEST " + text;
  if (parent !== window) parent.postMessage("TEST " + text, "*");
})();
