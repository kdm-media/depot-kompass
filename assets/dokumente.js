"use strict";
// ------------------------------------------------------------ 0.136: Dokumente (Steuer, Abrechnungen, Vertraege) - nur auf den eigenen Geraeten
// Liste in S.dokumente, Datei verschluesselt in der Ablage (dieselbe wie die Import-Originale), Kennung auf Handy und Desktop gleich.
// Geloeschtes: erst Papierkorb ("weg"), nach 30 Tagen oder von Hand endgueltig. Dann bleibt nur { id, tot }, damit es der Abgleich nicht zurueckbringt.
const DOK_ARTEN = ["Steuer", "Kontoauszug", "Abrechnung", "Vertrag", "Sonstiges"], DOK_MAX = 15e6, DOK_TAGE = 30;
const DOK_MIME = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", csv: "text/csv", txt: "text/plain" };
const dokEndung = (name) => (/\.([a-z0-9]{1,5})$/i.exec(name || "") || [])[1]?.toLowerCase() || "";
const dokArtRaten = (n) => /steuer|verlust|bescheinigung|freistellung|elster/i.test(n) ? "Steuer" : /konto|auszug|statement/i.test(n) ? "Kontoauszug" : /abrechnung|order|kauf|verkauf|rechnung|invoice/i.test(n) ? "Abrechnung" : /vertrag|contract|agb/i.test(n) ? "Vertrag" : "Sonstiges";
const dokJahrRaten = (n) => { const m = /(?:^|[^0-9])(20[0-4]\d)(?![0-9])/.exec(n) || /(?:^|[^0-9])(20[0-4]\d)(?=[01]\d[0-3]\d(?:[^0-9]|$))/.exec(n); return m ? +m[1] : +heute().slice(0, 4); };
const dokGroesse = (b) => b >= 1e6 ? fZahl.format(rund(b / 1e6, 1)) + " MB" : fZahl.format(Math.max(1, Math.round(b / 1e3))) + " KB";
const dokLebend = () => (S.dokumente || []).filter((x) => !x.tot);
const dokDa = (ids) => { try { return new Set(APP?.originalDa ? JSON.parse(APP.originalDa(JSON.stringify(ids))) : []); } catch { return new Set(); } };

async function dokumenteAufnehmen(dateien) {
  if (!APP?.originalAblegen) return meldung("Dokumente gibt es nur in der App.");
  let n = 0; const fehl = [];
  for (const d of dateien) {
    try {
      if (d.size > DOK_MAX) { fehl.push(`${d.name}: größer als 15 MB`); continue; }
      if (!d.size) { fehl.push(`${d.name}: leer`); continue; }
      const roh = new Uint8Array(await d.arrayBuffer()), id = APP.originalAblegen(bytesZuB64(roh));
      if (!id) { fehl.push(`${d.name}: nicht gespeichert`); continue; }
      const jetzt = new Date().toISOString(), name = String(d.name || "Dokument").slice(0, 120);
      (S.dokumente ??= []).push({ id, name, art: dokArtRaten(name), jahr: dokJahrRaten(name), groesse: d.size, zeit: jetzt, stand: jetzt }); n++;
    } catch { fehl.push(`${d.name}: nicht lesbar`); }
  }
  if (n) sichern(); zeichnen();
  meldung(fehl.length ? `Nicht aufgenommen: ${fehl.slice(0, 3).join(" · ")}` : `${anzahl(n, "Dokument", "Dokumente")} gespeichert.`);
}
function dokEndgueltig(id) {
  const i = (S.dokumente || []).findIndex((x) => x.id === id); if (i < 0) return;
  APP?.originalLoeschen?.(id); S.dokumente[i] = { id, tot: heute() };
}
function dokAufraeumen() {
  const alt = (S.dokumente || []).filter((x) => x.weg && !x.tot && Date.now() - Date.parse(x.weg) > DOK_TAGE * 864e5);
  for (const x of alt) dokEndgueltig(x.id); if (alt.length) sichern();
}
function dokumenteSeite() {
  dokAufraeumen();
  const alle = dokLebend(), korb = alle.filter((x) => x.weg), such = (ui.dokSuche || "").toLowerCase(), jahre = [...new Set(alle.filter((x) => !x.weg).map((x) => x.jahr))].sort((a, b) => b - a);
  if (ui.dokJahr && !jahre.includes(ui.dokJahr)) ui.dokJahr = null;
  const da = dokDa(alle.map((x) => x.id)), offen = ui.dokOffen && alle.find((x) => x.id === ui.dokOffen);
  const passt = alle.filter((x) => (ui.dokKorb ? x.weg : !x.weg) && (ui.dokKorb || ((!ui.dokJahr || x.jahr === ui.dokJahr) && (!ui.dokArt || x.art === ui.dokArt))) && (!such || `${x.name} ${x.notiz || ""} ${x.art} ${x.jahr}`.toLowerCase().includes(such)));
  const gruppen = [...new Set(passt.map((x) => x.jahr))].sort((a, b) => b - a);
  const zeile = (x) => `<button class="zeile" data-dok="${esc(x.id)}" style="grid-template-columns:auto minmax(0,1fr) auto"><span class="mono">${/^(png|jpe?g|webp|gif)$/.test(dokEndung(x.name)) ? "🖼️" : "📄"}</span>
      <span style="min-width:0"><span class="titel" data-kein-tr style="overflow-wrap:anywhere">${esc(x.name)}</span><span class="unter"><span>${esc(x.art)}</span> · <span data-kein-tr>${dokGroesse(x.groesse)}</span>${x.notiz ? ` · <span data-kein-tr>${esc(x.notiz.slice(0, 60))}</span>` : ""}${da.has(x.id) ? "" : " · <span>Datei noch auf dem anderen Gerät</span>"}</span></span><span class="rechts klein" data-kein-tr>${datum(String(x.zeit).slice(0, 10))}</span></button>${offen === x ? dokKarte(x, da.has(x.id)) : ""}`;
  return `
    <h2><button class="knopf klein" data-ziel="mehr">‹ Mehr</button><span>Dokumente</span></h2>
    <section class="karte formular">
      <p class="klein" style="margin:0">Steuerbescheinigungen, Kontoauszüge, Verträge: Alles bleibt auf deinen eigenen Geräten. Mit App-Sperre liegen die Dateien verschlüsselt auf dem Gerät. Die App schickt sie an keinen Dienst.</p>
      <label class="knopf haupt" style="display:block;text-align:center;cursor:pointer">📎 Dokumente hinzufügen<input type="file" id="dok-datei" multiple hidden></label>
      <input id="dok-suche" type="search" placeholder="Name, Notiz oder Jahr suchen" value="${esc(ui.dokSuche || "")}" aria-label="Dokumente suchen">
      ${ui.dokKorb ? "" : `<div class="zwei"><label>Jahr<select data-dok-filter="jahr"><option value="">Alle Jahre</option>${jahre.map((j) => `<option value="${j}"${ui.dokJahr === j ? " selected" : ""}>${j}</option>`).join("")}</select></label>
        <label>Art<select data-dok-filter="art"><option value="">Alle Arten</option>${DOK_ARTEN.map((a) => `<option value="${a}"${ui.dokArt === a ? " selected" : ""}>${a}</option>`).join("")}</select></label></div>`}
      ${korb.length || ui.dokKorb ? `<button class="knopf" type="button" data-dok-korb="1">${ui.dokKorb ? "‹ Zurück zu den Dokumenten" : `🗑️ Papierkorb (${korb.length})`}</button>` : ""}
    </section>
    ${ui.dokKorb ? `<h2>Papierkorb</h2><p class="klein">Nach 30 Tagen löscht die App diese Dokumente endgültig.</p>` : ""}
    ${gruppen.map((j) => `<h2><span data-kein-tr>${j}</span> <span>${passt.filter((x) => x.jahr === j).length}</span></h2><section class="karte liste">${passt.filter((x) => x.jahr === j).sort((a, b) => a.art.localeCompare(b.art, "de") || a.name.localeCompare(b.name, "de")).map(zeile).join("")}</section>`).join("")
      || `<section class="karte"><p class="klein" style="margin:0">${such || ui.dokJahr || ui.dokArt ? "Nichts gefunden." : ui.dokKorb ? "Der Papierkorb ist leer." : "Noch keine Dokumente."}</p></section>`}
    ${legende(["Handy und Desktop verbunden? Dann gleicht das Handy die Dokumente im eigenen WLAN mit ab, verschlüsselt.",
      "Die normale Sicherung (.dksafe) enthält nur die Liste, nicht die Dateien. Mit den Dateien sicherst du am Handy über Import → „Alles exportieren“.", "Jede Datei darf bis 15 MB groß sein.", "Zum Import von Buchungen nimmst du weiter die Import-Seite. Hier wird nichts ausgewertet."], "ℹ️ So funktioniert die Ablage")}`;
}
function dokKarte(x, da) {
  const bild = da && /^(png|jpe?g|webp|gif)$/.test(dokEndung(x.name)) ? APP.originalLesen(x.id) : "";
  if (x.weg) return `<div class="formular" style="padding:0 12px 12px"><div class="knoepfe"><button class="knopf haupt" type="button" data-dok-los="zurueck">↩️ Wiederherstellen</button><button class="knopf gefahr" type="button" data-dok-los="tot">Endgültig löschen</button></div></div>`;
  return `<form class="formular" id="dok-form" style="padding:0 12px 12px">
      ${bild ? `<img src="data:${DOK_MIME[dokEndung(x.name)]};base64,${bild}" alt="${esc(x.name)}" style="width:100%;max-height:420px;object-fit:contain;border-radius:8px;background:#111">` : ""}
      ${da ? `<button class="knopf haupt" type="button" data-dok-los="auf">${APP?.istDesktop ? "📂 Öffnen" : "📤 Öffnen oder teilen"}</button>` : `<p class="klein" style="margin:0">Die Datei liegt noch auf dem anderen Gerät. Sie kommt beim nächsten Abgleich im eigenen WLAN.</p>`}
      <label>Name<input name="name" value="${esc(x.name)}" maxlength="120" required></label>
      <div class="zwei"><label>Jahr<input name="jahr" inputmode="numeric" value="${x.jahr}" pattern="20[0-9]{2}" required></label>
        <label>Art<select name="art">${DOK_ARTEN.map((a) => `<option value="${a}"${x.art === a ? " selected" : ""}>${a}</option>`).join("")}</select></label></div>
      <label>Notiz<input name="notiz" value="${esc(x.notiz || "")}" maxlength="300"></label>
      <div class="knoepfe"><button class="knopf haupt" type="submit">Speichern</button><button class="knopf gefahr" type="button" data-dok-los="weg">🗑️ In den Papierkorb</button></div></form>`;
}
function dokOeffnen(x) {
  const b64 = APP.originalLesen(x.id); if (!b64) return meldung("Datei nicht gefunden.");
  const e = dokEndung(x.name), mime = DOK_MIME[e] || "application/octet-stream", name = x.name.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss").replace(/[^A-Za-z0-9._ -]/g, "_").replace(/\.{2,}/g, ".").slice(-100);
  // PDF und Bilder am Desktop im neuen Reiter; alles andere nur herunterladen (eine HTML-Datei duerfte sonst hier Programme ausfuehren)
  if (APP.istDesktop && (e === "pdf" || /^image\//.test(mime))) { const u = URL.createObjectURL(new Blob([b64ZuBytes(b64)], { type: mime })); if (window.open(u, "_blank")) { setTimeout(() => URL.revokeObjectURL(u), 6e4); return; } URL.revokeObjectURL(u); }
  if (!APP.teilen?.(name, mime, b64, true)) meldung("Öffnen ging nicht.");
}
document.addEventListener("change", (ev) => {
  if (ev.target.id === "dok-datei") { const l = [...ev.target.files]; if (l.length) dokumenteAufnehmen(l); return; }
  const f = ev.target.dataset?.dokFilter; if (f === "jahr") { ui.dokJahr = +ev.target.value || null; zeichnen(); } else if (f === "art") { ui.dokArt = ev.target.value || null; zeichnen(); }
});
document.addEventListener("input", (ev) => { if (ev.target.id !== "dok-suche") return; ui.dokSuche = ev.target.value; const p = ev.target.selectionStart; zeichnen(); const n = document.getElementById("dok-suche"); n?.focus(); n?.setSelectionRange(p, p); });
document.addEventListener("submit", (ev) => {
  if (ev.target.id !== "dok-form") return; ev.preventDefault();
  const x = (S.dokumente || []).find((y) => y.id === ui.dokOffen), f = ev.target.elements, jahr = +f.jahr.value; if (!x) return;
  if (!(jahr >= 2000 && jahr <= 2099)) return meldung("Bitte ein Jahr wie 2026 eintragen."); if (!f.name.value.trim()) return meldung("Bitte einen Namen eintragen.");
  Object.assign(x, { name: f.name.value.trim(), jahr, art: f.art.value, notiz: f.notiz.value.trim(), stand: new Date().toISOString() }); ui.dokOffen = null; sichern(); zeichnen(); meldung("Gespeichert.");
});
document.addEventListener("click", (ev) => {
  const t = (s) => ev.target.closest?.(s); let x;
  if (t("[data-dok-korb]")) { ui.dokKorb = !ui.dokKorb; ui.dokOffen = null; return zeichnen(); }
  if ((x = t("[data-dok]"))) { ui.dokOffen = ui.dokOffen === x.dataset.dok ? null : x.dataset.dok; return zeichnen(); }
  if ((x = t("[data-dok-los]"))) {
    const d = (S.dokumente || []).find((y) => y.id === ui.dokOffen), los = x.dataset.dokLos; if (!d) return;
    if (los === "auf") return dokOeffnen(d);
    if (los === "tot") { if (!confirm(`„${d.name}“ endgültig löschen? Das lässt sich nicht rückgängig machen.`)) return; dokEndgueltig(d.id); }
    else { if (los === "weg") d.weg = new Date().toISOString(); else delete d.weg; d.stand = new Date().toISOString(); }
    ui.dokOffen = null; sichern(); zeichnen(); meldung({ weg: "In den Papierkorb gelegt.", zurueck: "Wiederhergestellt.", tot: "Dokument gelöscht." }[los]);
  }
});

// ------------------------------------------------------------ Abgleich Handy <-> Desktop
/** Zwei Listen zusammenfuehren: Geloeschtes gewinnt, sonst der juengere Eintrag. Nichts verschwindet, nur weil es auf einer Seite fehlt. */
function dokMischen(a, b) {
  const m = new Map(); for (const x of [...(a || []), ...(b || [])]) { if (!x?.id) continue; const y = m.get(x.id); if (!y || (x.tot && !y.tot) || (!y.tot && !x.tot && String(x.stand || "") > String(y.stand || ""))) m.set(x.id, x); }
  return [...m.values()].sort((x, y) => x.id < y.id ? -1 : 1);
}
const dokText = (l) => JSON.stringify([...(l || [])].sort((x, y) => x.id < y.id ? -1 : 1).map((x) => x.tot ? [x.id, 1] : [x.id, x.name, x.art, x.jahr, x.notiz || "", x.weg || ""]));
/** Nach dem normalen Abgleich: Liste zusammenfuehren, dann fehlende Dateien einzeln holen oder geben. stand = der Stand, der jetzt am Desktop liegt. */
async function dokAbgleich(stand, rev) {
  if (!APP?.originalDa || !APP.originalSetzen) return "";
  const dort = stand.dokumente || []; if (!dort.length && !(S.dokumente || []).length) return "";
  const neu = dokMischen(S.dokumente, dort);
  if (dokText(neu) !== dokText(dort)) { const g = await handyRuf({ was: "geben", rev, stand: JSON.stringify({ ...stand, dokumente: neu }) }); if (g.error || g.gesperrt || g.veraltet) return g.error || ""; }
  if (dokText(neu) !== dokText(S.dokumente)) { S.dokumente = neu; sichern(); }
  for (const x of neu) if (x.tot) APP.originalLoeschen(x.id);
  const ids = neu.filter((x) => !x.tot).map((x) => x.id), r = await handyRuf({ was: "dokListe", ids }); if (!Array.isArray(r.da)) return r.error && !/unbekannte Anfrage/.test(r.error) ? r.error : "";
  const hier = dokDa(ids), da = new Set(r.da); let n = 0;
  for (const id of ids) {
    if (!hier.has(id) && da.has(id)) { const a = await handyRuf({ was: "dokHolen", id }); if (a.b64 && APP.originalSetzen(id, a.b64)) n++; }
    else if (hier.has(id) && !da.has(id)) { const b64 = APP.originalLesen(id); if (b64 && (await handyRuf({ was: "dokGeben", id, b64 })).ok) n++; }
  }
  if (n) meldung(`${anzahl(n, "Dokument", "Dokumente")} übertragen.`); if (n && ui.seite === "dokumente" && !ui.dokOffen) zeichnen();
  return "";
}

// ------------------------------------------------------------ 0.136 (Wunsch 24.12.2026): Bild aus Rechner oder Trade mit einem Klick in die Notizen; am Desktop auch mit Strg+V
function bildNotizAnbieten(name, b64, titel) {
  document.getElementById("bild-notiz")?.remove();
  const e = document.createElement("div"); e.id = "bild-notiz"; e.setAttribute("role", "status");
  e.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom, 0px) + 84px);max-width:460px;margin:0 auto;z-index:60;display:flex;gap:8px;align-items:center;padding:10px 12px;border-radius:14px;background:var(--karte);border:1px solid var(--linie);box-shadow:0 6px 24px rgba(0,0,0,.25)";
  e.innerHTML = `<button class="knopf haupt" type="button" style="flex:1">📝 Bild auch in die Notizen</button><button class="knopf" type="button" aria-label="Schließen">✕</button>`;
  const [ja, zu] = e.querySelectorAll("button"), uhr = setTimeout(() => e.remove(), 20000), ende = () => { clearTimeout(uhr); e.remove(); };
  zu.onclick = ende;
  ja.onclick = async () => { ende(); try { const b = await bildFuerNotiz(new File([b64ZuBytes(b64)], name, { type: "image/png" })); (S.notizen ??= []).push({ id: neueId("n"), datum: new Date().toISOString(), bezug: "", bezugName: "", titel: String(titel || bildTitel(name)).slice(0, 80), text: "", bild: b }); sichern(); zeichnen(); meldung("Bild liegt in den Notizen."); } catch (f) { meldung("Bild ging nicht: " + (f?.message || f)); } };
  document.body.appendChild(e);
}
document.addEventListener("paste", (ev) => {
  const l = [...(ev.clipboardData?.files || [])].filter(istBildDatei); if (!l.length || ui.gesperrt || ui.einfuehrung) return;
  ev.preventDefault(); if (ui.seite === "daten") return void dateienEinlesen(l);
  const jetzt = new Date(); bildImportAnbieten(l.map((d) => new File([d], /^image\.\w+$/.test(d.name) ? `Bild ${datum(heute())} ${jetzt.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}.png` : d.name, { type: d.type })));
});
