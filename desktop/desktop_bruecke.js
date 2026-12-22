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
    verschluesseln: S("verschluesseln"), entschluesseln: S("entschluesseln"), jetztSichern: S("jetztSichern"),
    originalAblegen: S("originalAblegen"), originalLesen: S("originalLesen"), originalLoeschen: S("originalLoeschen"),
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
    kopieren: (text) => { try { navigator.clipboard.writeText(String(text)); } catch { /* ohne Zwischenablage */ } },
    modelle: (id) => netz("modelle", [], id), ki: (k, id) => netz("ki", [k], id),
    kiAnfrage: (anbieter, modell, koerper, id) => netz("kiAnfrage", [anbieter, modell, koerper], id),
    // Chart Analyst 0.2.54: Verbindung (nur Desktop)
    verbindungLesen: S("verbindungLesen"), verbindungNeu: S("verbindungNeu"), verbindungSpeichern: S("verbindungSpeichern"),
    verbindungTesten: S("verbindungTesten"), verbindungTrennen: S("verbindungTrennen"),
  };
  // App-Sperre nach Zeit (wie onResume in der App): Tab war laenger als "Sperre nach" im Hintergrund -> sperren und neu laden
  let weg = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { weg = Date.now(); return; }
    try {
      const st = JSON.parse(window.Android.sicherheitStatus());
      if (st.pin && weg && Date.now() - weg >= (st.sperreNach || 60) * 1000) { sync("sperren", []); location.reload(); }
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
    const d = document.createElement("div");
    d.id = "ca-verbindung";
    d.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px";
    d.innerHTML = `<section class="karte" style="max-width:560px;width:100%;margin:0">
      <h2 style="margin-top:0">🔗 Verbindung Chart Analyst</h2>
      <p class="klein">Wie bei Sonarr/Radarr: Jeder Dienst hat einen eigenen API-Schlüssel. Diesen Schlüssel trägst du im Chart Analyst unter
        ⇄ Verbindungen ein, den Schlüssel des Chart Analyst hier. Nur im eigenen Netz, ohne Internet. Der Chart Analyst sieht nur Name, Ticker, ISIN
        und Art deiner Werte – <b>keine Stückzahlen, keine Beträge</b>. Ist die App gesperrt, bekommt er nichts.</p>
      <label class="klein"><b>API-Schlüssel dieser App</b></label>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 12px"><input id="cav-eigen" type="password" readonly value="${h(v.eigenerSchluessel)}" style="flex:1;min-width:180px;font-family:monospace">
        <button class="knopf klein" id="cav-zeig" type="button">👁</button><button class="knopf klein" id="cav-kopie" type="button">📋 Kopieren</button>
        <button class="knopf klein" id="cav-neu" type="button">↻ Neu</button></div>
      <label class="klein"><b>Adresse des Chart Analyst</b></label>
      <input id="cav-adr" value="${h(v.caAdresse)}" placeholder="z. B. http://IP-im-Heimnetz:8790" style="width:100%;margin:4px 0 12px;box-sizing:border-box">
      <label class="klein"><b>API-Schlüssel des Chart Analyst</b></label>
      <input id="cav-key" type="password" placeholder="${v.caSchluesselGesetzt ? "•••••• gespeichert (leer lassen = unverändert)" : "aus dem Chart Analyst: ⇄ Verbindungen"}" style="width:100%;margin:4px 0 12px;box-sizing:border-box">
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><button class="knopf" id="cav-speichern" type="button">Speichern</button>
        <button class="knopf" id="cav-test" type="button">Verbindung testen</button><button class="knopf" id="cav-trennen" type="button">Trennen</button>
        <button class="knopf" id="cav-zu" type="button">Schließen</button></div>
      <p id="cav-erg" style="font-weight:700;min-height:1.4em"></p>
    </section>`;
    document.body.appendChild(d);
    const $ = (id) => d.querySelector("#" + id), erg = (ok, t) => { $("cav-erg").textContent = t; $("cav-erg").style.color = ok ? "var(--plus, #2e9e6a)" : "var(--minus, #d64545)"; };
    const text = (r) => r && r.ok ? (r.version ? "✅ verbunden – Chart Analyst " + r.version : "✅ gespeichert") : "❌ " + ((r && r.error) || "Fehler");
    d.addEventListener("click", (e) => { if (e.target === d) d.remove(); });
    $("cav-zu").onclick = () => d.remove();
    $("cav-zeig").onclick = () => { $("cav-eigen").type = $("cav-eigen").type === "password" ? "text" : "password"; };
    $("cav-kopie").onclick = async () => { try { await navigator.clipboard.writeText($("cav-eigen").value); erg(true, "📋 kopiert"); } catch { $("cav-eigen").type = "text"; $("cav-eigen").select(); erg(true, "markiert – mit Strg+C kopieren"); } };
    $("cav-neu").onclick = () => { if (!confirm("Neuen Schlüssel erzeugen? Der alte gilt sofort nicht mehr – im Chart Analyst neu eintragen.")) return; $("cav-eigen").value = api("verbindungNeu"); erg(true, "↻ neuer Schlüssel – im Chart Analyst neu eintragen"); };
    $("cav-speichern").onclick = () => { erg(true, "speichere …"); setTimeout(() => { const r = api("verbindungSpeichern", [$("cav-adr").value.trim(), $("cav-key").value.trim()]); $("cav-key").value = ""; erg(r && r.ok, text(r)); lesen(); }, 30); };
    $("cav-test").onclick = () => { erg(true, "teste …"); setTimeout(() => { const r = api("verbindungTesten", [$("cav-adr").value.trim(), $("cav-key").value.trim()]); erg(r && r.ok, text(r)); }, 30); };
    $("cav-trennen").onclick = () => { if (!confirm("Verbindung zum Chart Analyst trennen (Adresse und Schlüssel hier löschen)?")) return; api("verbindungTrennen"); $("cav-adr").value = ""; erg(true, "getrennt"); lesen(); };
  }

  // Menüpunkt unter „Mehr“ und Knopf auf der Detailseite einhängen, sobald die App die Seite zeichnet
  function einhaengen() {
    const liste = document.querySelector('#inhalt section.karte.liste button.zeile[data-ziel="broker"]');
    if (liste && !document.getElementById("ca-zeile")) {
      const b = document.createElement("button");
      b.className = "zeile"; b.type = "button"; b.id = "ca-zeile";
      b.innerHTML = '<span class="mono">🔗</span><span style="min-width:0"><span class="titel">Verbindungen</span><span class="unter">Chart Analyst – API-Schlüssel wie bei Sonarr/Radarr, nur lesen</span></span><span class="rechts">›</span>';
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
