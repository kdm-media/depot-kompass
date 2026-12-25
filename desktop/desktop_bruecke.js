"use strict";
/* Depot-Kompass Desktop: ersetzt die Android-Schnittstelle (window.Android) durch Aufrufe an den lokalen Server.
 * Synchrone Funktionen (wie @JavascriptInterface) per synchronem XHR - nur an 127.0.0.1, nie ins Internet. */
(() => {
  const sync = (name, args) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/" + name, false);
    x.setRequestHeader("X-Depot-Kompass", "1");
    x.setRequestHeader("Content-Type", "application/json");
    x.send(JSON.stringify(args));
    if (x.status !== 200) throw new Error("Desktop-Server: " + name + " " + x.status);
    return JSON.parse(x.responseText);
  };
  const b64 = (text) => { const b = new TextEncoder().encode(text); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
  const netz = (art, args, id) => {
    fetch("/api/netz/" + art, { method: "POST", headers: { "X-Depot-Kompass": "1", "Content-Type": "application/json" }, body: JSON.stringify(args) })
      .then((r) => r.ok ? r.text() : "").catch(() => "")
      .then((t) => window.kursAntwort(id, t ? b64(t) : ""));
  };
  const herunterladen = (name, mime, text) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: mime || "application/octet-stream" }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  };
  const S = (n) => (...a) => sync(n, a);
  // 0.134: Im Heimnetz (http) gibt es navigator.clipboard nicht - dort ueber ein unsichtbares Textfeld kopieren
  const kopierenSicher = window.dkKopieren = async (text) => {
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* anderer Weg */ }
    const t = document.createElement("textarea"), vorher = document.activeElement;
    t.value = text; t.readOnly = true; t.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0"; document.body.appendChild(t); t.focus(); t.select(); t.setSelectionRange(0, text.length);
    let ok = false; try { ok = document.execCommand("copy"); } catch { /* nicht moeglich */ }
    t.remove(); vorher?.focus?.(); return ok;
  };
  let rev = null;
  window.Android = {
    laden: () => { const d = sync("laden", []); rev = sync("revision", []); return d; },
    sichern: (json) => {
      const r = sync("sichern", [json, rev]);
      if (r && r.veraltet) { alert("Die Daten wurden inzwischen in einem anderen Fenster geändert. Die Seite wird neu geladen."); location.reload(); return false; }
      if (r && r.rev != null) rev = r.rev;
      return !!r;
    },
    version: S("version"), sicherheitStatus: S("sicherheitStatus"),
    netzSetzen: S("netzSetzen"), sperreNachSetzen: S("sperreNachSetzen"), schutzSetzen: S("schutzSetzen"), sperrBildschirmBereit: S("sperrBildschirmBereit"),
    pinSetzen: S("pinSetzen"),
    // Audit 23.11.: wie MainActivity - nach richtiger PIN die Oberflaeche selbst entsperren (vorher blieb die PIN-Seite bis zum Neuladen)
    pinPruefen: (pin) => { const r = sync("pinPruefen", [pin]); if (r === "ok") setTimeout(() => window.entsperrt && window.entsperrt(), 0); return r; }, sperreAufheben: S("sperreAufheben"), allesLoeschen: S("allesLoeschen"),
    schluesselSetzen: S("schluesselSetzen"), schluesselEnde: S("schluesselEnde"),
    verschluesseln: S("verschluesseln"), entschluesseln: S("entschluesseln"), jetztSichern: S("jetztSichern"), chartStandGeben: S("chartStandGeben"),
    originalAblegen: S("originalAblegen"), originalLesen: S("originalLesen"), originalLoeschen: S("originalLoeschen"), originalDa: S("originalDa"), originalSetzen: S("originalSetzen"),
    zipExport: S("zipExport"), zipLesen: S("zipLesen"),
    ordnerWaehlen: () => alert("Auf dem Desktop liegen Sicherungen im Datenordner unter „sicherungen“."),
    exportieren: (name, mime, text) => herunterladen(name, mime, text),
    exportVerschluesselt: (name, text) => { const s = sync("exportVerschluesselt", [name, text]); if (!s) return false; herunterladen(name, "application/octet-stream", s); return true; },
    kurs: (t, id) => netz("kurs", [t], id), suche: (b, id) => netz("suche", [b], id), verlauf: (t, id) => netz("verlauf", [t], id),
    termine: (t, id) => netz("termine", [t], id), yahooNews: (b, id) => netz("yahooNews", [b], id), googleNews: (b, id) => netz("googleNews", [b], id),
    rss: (u, id) => netz("rss", [u], id), onvistaSuche: (b, id) => netz("onvistaSuche", [b], id), onvistaKurs: (a, i, id) => netz("onvistaKurs", [a, i], id), onvistaDerivat: (i, id) => netz("onvistaDerivat", [i], id),
    onvistaFinder: (t, w, f, id) => netz("onvistaFinder", [t, w, f], id), stimmung: (w, id) => netz("stimmung", [w], id),
    krypto: (art, sym, id) => netz("krypto", [art, sym], id),   // 0.78
    optionen: (art, sym, id) => netz("optionen", [art, sym], id),   // 0.99 Optionsmarkt + Nachtsitzung
    updatePruefen: (id) => netz("update", [], id), istDesktop: () => true,   // 0.83
    chartZeitraum: (t, z, id) => netz("chartZeitraum", [t, z], id),
    tageskurse: (t, v, id) => netz("tageskurse", [t, v], id),
    brokerAbruf: (b, id) => netz("brokerAbruf", [b], id),   // 0.91 Broker-Abgleich (nur lesen)   // 0.89 Binance USDT/USDC-Paare   // 0.70 (bildSpeichern gibt es am Desktop nicht: Teilen = Herunterladen)
    datenAbruf: (d, art, sym, id) => netz("datenAbruf", [d, art, sym], id),   // 0.122 eigene Datendienste (nur lesen)
    // 0.69: Teilen = Datei herunterladen (Bild, Text), Kopieren = Zwischenablage
    teilen: (name, mime, inhalt, istB64) => {
      try {
        if (istB64) { const bin = atob(inhalt), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
          const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([b], { type: mime || "application/octet-stream" })); a.download = name;
          document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
        else herunterladen(name, mime, inhalt);
        // 0.78: am Desktop landet „Teilen“ als Datei im Download-Ordner des Browsers - sagen, wo
        try { setTimeout(() => meldung("Gespeichert im Download-Ordner deines Browsers."), 1500); } catch { /* egal */ }
        return true;
      } catch { return false; }
    },
    kopieren: (text) => { kopierenSicher(String(text)); },
    modelle: (id) => netz("modelle", [], id), ki: (k, id) => netz("ki", [k], id),
    kiAnfrage: (anbieter, modell, koerper, id) => netz("kiAnfrage", [anbieter, modell, koerper], id),
    // Chart Analyst 0.2.54: Verbindung (nur Desktop)
    handyLesen: S("handyLesen"), handyNeu: S("handyNeu"), handyZurueck: S("handyZurueck"),   // 0.134: Gegenstueck zur Handy-App
    verbindungPositionenSetzen: S("verbindungPositionenSetzen"),
    verbindungLesen: S("verbindungLesen"), verbindungNeu: S("verbindungNeu"), verbindungSpeichern: S("verbindungSpeichern"),
    verbindungTesten: S("verbindungTesten"), verbindungTrennen: S("verbindungTrennen"),
    verbindungAbgleichSetzen: S("verbindungAbgleichSetzen"),
    chartBilder: (d, id) => netz("chartBilder", [d], id),   // 0.141: Bilder aus dem Chart (chartbilder.js)
    chartAlarme: (d, id) => netz("chartAlarme", [d], id),   // 0.139: Alarme und Toene wie im Chart (alarmgleich.js)
    standAktuell: () => rev == null || rev === sync("revision", []),
  };
  // App-Sperre nach Zeit (wie onResume in der App): Tab war laenger als "Sperre nach" im Hintergrund -> sperren und neu laden
  let weg = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { weg = Date.now(); return; }
    try {
      const st = JSON.parse(window.Android.sicherheitStatus());
      if (st.pin && weg && Date.now() - weg >= (st.sperreNach ?? 60) * 1000) { sync("sperren", []); location.reload(); }
    } catch { /* Server weg */ }
  });
})();

/* Chart Analyst 0.2.54: Verbindung wie bei Sonarr/Radarr (nur Desktop). Menüpunkt „🔗 Verbindungen“ unter „Mehr“ und Knopf „📈 im Chart“ auf der Detailseite.
 * Nur lesen: der Chart Analyst sieht Name, Ticker, ISIN, Art – keine Stückzahlen, keine Beträge. */
(() => {
  const api = (name, args) => window.Android && window.Android[name] ? window.Android[name](...(args || [])) : null;
  const h = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let stand = null;
  const lesen = () => { try { stand = api("verbindungLesen"); } catch { stand = null; } return stand; };
  const chartSym = (i) => { const t = String(i.ticker || "").toUpperCase(); if (!t) return ""; if (i.art === "Krypto") return t.replace(/-(EUR|USD|USDT|USDC)$/, "") + "USDT"; return t; };

  function dialog() {
    const v = lesen() || {};
    let hd = {}; try { hd = api("handyLesen") || {}; } catch { /* aelterer Server */ }
    const d = document.createElement("div");
    d.id = "ca-verbindung";
    d.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px";
    d.innerHTML = `<section class="karte" style="max-width:560px;width:100%;margin:0">
      <h2 style="margin-top:0">🔗 Verbindung Chart Analyst</h2>
      <p class="klein">Danach übernimmt die App deine Favoriten aus dem Chart, und im Chart siehst du, was in deinem Depot und auf deiner Liste ist.
        Es reicht, die Verbindung <b>auf einer Seite</b> einzutragen. Übertragen werden Name, Ticker, ISIN und Art, <b>keine Stückzahlen, keine Beträge,
        keine Broker-Schlüssel</b> (Ausnahme: der Haken für offene Positionen unten). Nur im eigenen Netz. Ist die App gesperrt, zeigt der Chart den letzten Stand.</p>
      <label class="klein"><b>Schlüssel dieser App</b></label>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:4px 0 12px"><span style="flex:1;min-width:120px;letter-spacing:2px" aria-hidden="true">••••••••••••••••</span>
        <button class="knopf klein" id="cav-kopie" type="button">📋 Kopieren</button>
        <button class="knopf klein" id="cav-neu" type="button">↻ Neu</button></div>
      <label class="klein"><b>Adresse des Chart Analyst</b></label>
      <input id="cav-adr" value="${h(v.caAdresse)}" placeholder="z. B. http://IP-im-Heimnetz:8790" style="width:100%;margin:4px 0 12px;box-sizing:border-box">
      <label class="klein"><b>API-Schlüssel des Chart Analyst</b></label>
      <input id="cav-key" type="password" placeholder="${v.caSchluesselGesetzt ? "•••••• gespeichert (leer lassen = unverändert)" : "im Chart: 🔗 Verbindungen → Kopieren"}" style="width:100%;margin:4px 0 12px;box-sizing:border-box">
      <label class="klein" style="display:flex;gap:8px;align-items:center;margin:0 0 12px"><input type="checkbox" id="cav-abgleich" style="width:auto"${v.abgleich === false ? "" : " checked"}> Schlüssel für Datendienste in beiden Programmen gemeinsam nutzen</label>
      <label class="klein" style="display:flex;gap:8px;align-items:center;margin:0 0 12px"><input type="checkbox" id="cav-pos" style="width:auto"${v.positionen ? " checked" : ""}> Meine offenen Bitunix-Positionen im Chart zeigen (Einstieg, Menge, Hebel, Liquidation – nur lesen)</label>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><button class="knopf haupt" id="cav-speichern" type="button">Verbinden</button>
        <button class="knopf" id="cav-test" type="button">Testen</button><button class="knopf" id="cav-trennen" type="button">Trennen</button>
        <button class="knopf" id="cav-zu" type="button">Schließen</button></div>
      <hr style="border:0;border-top:1px solid var(--linie, #8884);margin:18px 0 12px">
      <h2 style="margin-top:0">📱 Verbindung zum Handy</h2>
      <p class="klein">Danach haben Handy-App und Desktop-App dieselben Depots, Alarme, Notizen und dieselbe Watchlist. Nur im eigenen WLAN und verschlüsselt. Der Schlüssel fürs Handy ist ein anderer als der für den Chart Analyst: <b>Er gibt Zugriff auf alle Depotdaten.</b> Bitte nicht weitergeben.</p>
      <ol class="klein" style="margin:0 0 10px;padding-left:20px"><li>Hier auf „Für das Handy kopieren“ klicken. Am einfachsten geht das, wenn du diese Seite kurz im Handy-Browser öffnest.</li><li>In der Handy-App: Mehr → 🔗 Mit Desktop verbinden → einfügen → Verbinden.</li></ol>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><button class="knopf haupt" id="cav-handy" type="button">📱 Für das Handy kopieren</button>
        <button class="knopf klein" id="cav-handy-neu" type="button">↻ Neuer Schlüssel</button>
        <button class="knopf klein" id="cav-handy-zurueck" type="button"${hd.staende ? "" : " hidden"}>↩️ Früheren Stand zurückholen</button></div>
      <p class="klein" id="cav-handy-stand" style="margin:8px 0 0">${hd.zuletzt ? "Letzter Abgleich mit dem Handy: " + new Date(hd.zuletzt * 1000).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "Noch kein Handy verbunden."}</p>
      <p id="cav-erg" style="font-weight:700;min-height:1.4em"></p>
    </section>`;
    document.body.appendChild(d);
    const $ = (id) => d.querySelector("#" + id), erg = (ok, t) => { $("cav-erg").textContent = t; $("cav-erg").style.color = ok ? "var(--plus, #2e9e6a)" : "var(--minus, #d64545)"; };
    const text = (r) => r && r.ok ? (r.version ? "✅ verbunden – Chart Analyst " + r.version : "✅ gespeichert") : "❌ " + ((r && r.error) || "Fehler");
    d.addEventListener("click", (e) => { if (e.target === d) d.remove(); });
    $("cav-zu").onclick = () => d.remove();
    let eigen = v.eigenerSchluessel || "";
    $("cav-kopie").onclick = async () => { const ok = await window.dkKopieren(eigen); erg(ok, ok ? "✓ Schlüssel kopiert. Jetzt im Chart einfügen." : "Kopieren hat nicht geklappt. Bitte die Seite neu laden."); };
    $("cav-handy").onclick = async () => {
      if (/^(localhost|127\.|\[?::1)/.test(location.hostname)) return erg(false, "Diese Adresse gilt nur auf diesem Rechner. Öffne die App über die Adresse im Heimnetz (http://IP-im-Heimnetz:" + (location.port || 80) + ") und kopiere dort.");
      const ok = await window.dkKopieren(location.origin + "|" + hd.schluessel); erg(ok, ok ? "✓ Kopiert. Jetzt in der Handy-App einfügen." : "Kopieren hat nicht geklappt. Bitte die Seite neu laden.");
    };
    $("cav-handy-neu").onclick = () => { if (!confirm("Neuen Schlüssel fürs Handy erzeugen? Ein verbundenes Handy muss danach neu verbunden werden.")) return; hd.schluessel = api("handyNeu"); $("cav-handy-stand").textContent = "Noch kein Handy verbunden."; erg(true, "Neuer Handy-Schlüssel erzeugt. Bitte neu kopieren."); };
    $("cav-handy-zurueck").onclick = () => { if (!confirm("Den Stand von vor dem letzten Abgleich zurückholen? Der jetzige Stand wird vorher aufgehoben.")) return; if (api("handyZurueck")) location.reload(); else erg(false, "Zurückholen hat nicht geklappt, nichts geändert."); };
    $("cav-abgleich").onchange = (e) => { api("verbindungAbgleichSetzen", [e.target.checked]); erg(true, e.target.checked ? "Schlüssel werden gemeinsam genutzt." : "Jedes Programm behält seine eigenen Schlüssel."); };
    $("cav-pos").onchange = (e) => { api("verbindungPositionenSetzen", [e.target.checked]); erg(true, e.target.checked ? "Offene Positionen erscheinen im Chart, sobald der Bitunix-Schlüssel unter Broker-Verbindungen eingetragen ist." : "Der Chart bekommt keine Positionen mehr."); };
    $("cav-neu").onclick = () => { if (!confirm("Neuen Schlüssel erzeugen? Der alte gilt sofort nicht mehr – im Chart Analyst neu eintragen.")) return; eigen = api("verbindungNeu"); erg(true, "Neuer Schlüssel erzeugt. Bitte kopieren und im Chart eintragen."); };
    $("cav-speichern").onclick = () => { erg(true, "speichere …"); setTimeout(() => { const r = api("verbindungSpeichern", [$("cav-adr").value.trim(), $("cav-key").value.trim(), location.origin]); $("cav-key").value = "";
      erg(r && r.ok, text(r) + (r && r.version ? (r.beide ? ". Der Chart kennt jetzt auch diese App, dort ist nichts mehr zu tun." : ". Bitte im Chart auch Adresse und Schlüssel dieser App eintragen.") : "")); lesen(); abgleichen(); }, 30); };
    $("cav-test").onclick = () => { erg(true, "teste …"); setTimeout(() => { const r = api("verbindungTesten", [$("cav-adr").value.trim(), $("cav-key").value.trim()]); erg(r && r.ok, text(r)); }, 30); };
    $("cav-trennen").onclick = () => { if (!confirm("Verbindung zum Chart Analyst trennen (Adresse und Schlüssel hier löschen)?")) return; api("verbindungTrennen"); $("cav-adr").value = ""; erg(true, "getrennt"); lesen(); };
  }

  // 0.134: Favoriten aus dem Chart in die Watchlist übernehmen. Was du hier löschst, kommt nicht wieder (Merkliste caUebernommen).
  let laeuft = false;
  async function abgleichen() {
    if (laeuft || typeof S === "undefined" || !S || !S.depots || document.hidden || (typeof ui !== "undefined" && ui.gesperrt)) return;
    if (!stand) lesen(); if (!stand || !stand.caAdresse) return;
    laeuft = true;
    try {
      const j = await (await fetch("/api/verbindungAbgleich", { method: "POST", headers: { "X-Depot-Kompass": "1", "Content-Type": "application/json" }, body: "[]" })).json();
      if (!j || !j.verbunden) return;
      const merk = new Set(S.einstellungen?.caUebernommen || []), da = new Set(), nimm = (i) => { const t = String(i.ticker || "").toUpperCase(); if (t) da.add(i.art === "Krypto" ? t.replace(/-(EUR|USD|USDT|USDC)$/, "") : t); if (i.art === "Krypto" && i.kennung) da.add(String(i.kennung).toUpperCase()); };
      Object.values(S.depots).forEach((d) => Object.values(d.instrumente || {}).forEach(nimm)); (S.watchlist || []).forEach(nimm);
      let n = 0;
      for (const f of j.favoriten || []) {
        const krypto = f.typ === "krypto", sym = krypto ? f.sym.replace(/(USDT|USDC|USD)$/, "") : f.sym;
        if (!sym || merk.has(f.sym)) continue;
        merk.add(f.sym); if (da.has(sym)) continue; da.add(sym);
        const art = krypto ? "Krypto" : /^\^/.test(sym) ? "Index" : /=F$/.test(sym) ? "Rohstoff" : /=X$/.test(sym) ? "Sonstiges" : "Aktie";
        (S.watchlist ??= []).push({ id: neueId("w"), aufgenommen: heute(), name: krypto && f.name === f.sym ? sym : f.name, kennung: sym, art, notiz: "Aus dem Chart Analyst", ...(krypto ? {} : { ticker: sym }) }); n++;
      }
      if (merk.size !== (S.einstellungen?.caUebernommen || []).length) { (S.einstellungen ??= {}).caUebernommen = [...merk]; sichern(); }
      if (n) { zeichnen(); meldung(`${n} ${n === 1 ? "Wert" : "Werte"} aus dem Chart in die Watchlist übernommen.`); }
      if (j.neueDienste?.length) meldung("Schlüssel für Datendienste aus dem Chart übernommen.");
    } catch { /* Chart gerade nicht erreichbar: beim nächsten Mal */ } finally { laeuft = false; }
  }
  // Kurz nach dem Start, gleich nach der PIN-Eingabe, beim Zurueckkehren in den Reiter und sonst jede Minute.
  // Der Verbindungsstand wird jedes Mal frisch gelesen: Er kann auch vom Chart aus eingetragen worden sein.
  let zuletzt = 0;
  const bereit = () => typeof S !== "undefined" && !!S && !!S.depots && !document.hidden && !(typeof ui !== "undefined" && ui.gesperrt);
  setInterval(() => { if (!bereit()) { if (typeof ui !== "undefined" && ui.gesperrt) zuletzt = 0; return; } if (Date.now() - zuletzt < 60000) return; zuletzt = Date.now(); stand = null; abgleichen(); }, 2000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - zuletzt > 10000) zuletzt = 0; });

  // Menüpunkt unter „Mehr“ und Knopf auf der Detailseite einhängen, sobald die App die Seite zeichnet
  function einhaengen() {
    const liste = document.querySelector('#inhalt section.karte.liste button.zeile[data-ziel="broker"]');
    if (liste && !document.getElementById("ca-zeile")) {
      const b = document.createElement("button");
      b.className = "zeile"; b.type = "button"; b.id = "ca-zeile";
      b.innerHTML = '<span class="mono">🔗</span><span style="min-width:0"><span class="titel">Verbindungen</span><span class="unter">Chart Analyst: Favoriten und Depot-Werte abgleichen</span></span><span class="rechts">›</span>';
      b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); dialog(); };
      liste.after(b);
    }
    const kopf = document.querySelector("#inhalt section.karte.gesamt > .label");
    if (kopf && !document.getElementById("ca-chart")) {
      if (!stand) lesen();
      if (!stand || !stand.caAdresse) return;
      const kenn = kopf.textContent.trim();
      let inst = null;
      try { inst = [...Object.values(D.instrumente || {}), ...(S.watchlist || [])].find((i) => kenn && (i.isin === kenn || i.ticker === kenn)); } catch { inst = null; }
      const sym = inst ? chartSym(inst) : "";
      if (!sym) return;
      const a = document.createElement("a");
      a.id = "ca-chart"; a.className = "knopf klein"; a.target = "_blank"; a.rel = "noopener";
      a.href = stand.caAdresse.replace(/\/$/, "") + "/?sym=" + encodeURIComponent(sym);
      a.textContent = "📈 im Chart"; a.style.textDecoration = "none"; a.title = "Im Depot-Kompass Chart Analyst öffnen (" + sym + ")"; a.style.marginLeft = "8px";
      kopf.appendChild(a);
    }
  }
  const start = () => { const z = document.getElementById("inhalt"); if (!z) return setTimeout(start, 500); new MutationObserver(einhaengen).observe(z, { childList: true, subtree: true }); einhaengen(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
