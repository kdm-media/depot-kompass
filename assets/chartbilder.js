"use strict";
/* 0.141 (Wunsch 24.12.): Bilder aus dem Chart Analyst – Linien und Zonen am PC einzeichnen, 📱 drücken, hier ansehen. Lädt nach alarmgleich.js.
 * Weg wie bei den Alarmen: am Desktop direkt, am Handy über die verbundene Desktop-App (chartRuf in alarmgleich.js). Die Bilder liegen beim Chart, nicht in den Depotdaten;
 * wer eins behalten will, legt es in die Notizen. Dass ein neues Bild da ist, steht beim Alarm-Abruf dabei (Feld „bild“). */
const cbStand = { liste: null, zeit: 0, fehler: "", neu: "", offen: "", laeuft: false, holt: new Set(), da: new Map() };   // da: id -> data-URL, höchstens 8
const CB_ID = /^\d{13}-[a-f0-9]{8}$/;
const cbSauber = (l) => (Array.isArray(l) ? l : []).filter((x) => x && CB_ID.test(x.id) && /^[A-Z0-9^.=-]{1,24}$/.test(x.sym || "") && /^[0-9a-zA-Z]{1,6}$/.test(x.tf || "")).slice(0, 60)
  .map((x) => ({ id: x.id, sym: x.sym, tf: x.tf, t: +x.id.slice(0, 13), text: String(x.text || "").slice(0, 200) }));
const cbName = (x) => `${x.sym.replace(/USDT$/, "")} · ${x.tf}`;
const cbZeit = (t) => new Date(t).toLocaleString(LOC_DATUM(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

async function chartBilderLaden(erzwingen = false) {
  if (cbStand.laeuft || !chartWeg() || (!erzwingen && Date.now() - cbStand.zeit < 30000)) return;
  cbStand.laeuft = true; cbStand.zeit = Date.now(); const vor = JSON.stringify([cbStand.liste, cbStand.fehler]);
  try {
    const j = await chartRuf(null, "bilder");
    if (Array.isArray(j.bilder)) { cbStand.liste = cbSauber(j.bilder); cbStand.fehler = ""; for (const id of cbStand.da.keys()) if (!cbStand.liste.some((x) => x.id === id)) cbStand.da.delete(id); }
    else if (j.verbunden === false || /unbekannte Anfrage|ohne Verbindungs-API/.test(j.error || "")) { cbStand.liste = null; cbStand.fehler = ""; }   // Gegenstelle älter als 0.141 oder ohne Chart
    else if (cbStand.liste) cbStand.fehler = j.gesperrt ? "gesperrt" : "weg";
  } catch (e) { protokoll("Bilder aus dem Chart", String(e?.message || e)); } finally { cbStand.laeuft = false; }
  if (JSON.stringify([cbStand.liste, cbStand.fehler]) !== vor && !chartStoert()) zeichnen();
}
/** Beim Alarm-Abruf: Kennung des neuesten Bilds. Ein neues meldet sich einmal, beim ersten Abruf nur, wenn es höchstens eine Stunde alt ist. */
async function chartBildNeu(id) {
  if (id == null || id === cbStand.neu) return;
  const erst = cbStand.neu === "", frisch = CB_ID.test(id) && id > cbStand.neu && (!erst || Date.now() - +id.slice(0, 13) < 36e5); cbStand.neu = id || "-";
  if (id || cbStand.liste) await chartBilderLaden(true);
  const x = frisch && cbStand.liste?.find((y) => y.id === id); if (x) meldung(`🖼 Neues Bild aus dem Chart: ${cbName(x)}`);
}
async function chartBildHolen(id) {
  if (cbStand.da.has(id) || cbStand.holt.has(id)) return; cbStand.holt.add(id); let u = "";
  try { const j = await chartRuf({ id }, "bilder"); if (typeof j.b64 === "string" && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(j.b64)) u = "data:image/jpeg;base64," + j.b64; } finally { cbStand.holt.delete(id); }
  if (u) { cbStand.da.set(id, u); while (cbStand.da.size > 8) cbStand.da.delete(cbStand.da.keys().next().value); }
  const f = document.querySelector(`[data-cb-platz="${id}"]`); if (f) f.innerHTML = u ? cbBild(id) : `<p class="klein warn-t" style="margin:0">Das Bild ließ sich nicht laden.</p>`;
}
const cbBild = (id) => `<img src="${cbStand.da.get(id)}" alt="Bild aus dem Chart" data-cb-gross="${id}" style="width:100%;display:block;border-radius:10px;cursor:zoom-in">`;
function cbKarte(x) {
  const auf = cbStand.offen === x.id; if (auf) setTimeout(() => chartBildHolen(x.id), 0);
  return `<button class="zeile" type="button" data-cb-auf="${x.id}" aria-expanded="${auf}" style="grid-template-columns:minmax(0,1fr) auto"><span style="min-width:0"><span class="titel" data-kein-tr>🖼 ${esc(cbName(x))}</span>${x.text ? `<span class="unter" data-kein-tr>${esc(x.text)}</span>` : ""}</span><span class="rechts klein">${cbZeit(x.t)}</span></button>
    ${auf ? `<div style="padding:0 8px 10px"><div data-cb-platz="${x.id}">${cbStand.da.has(x.id) ? cbBild(x.id) : `<p class="klein" style="margin:0">Bild wird geladen …</p>`}</div>
      <p class="klein" style="margin:6px 0">Antippen vergrößert das Bild.</p><div class="knoepfe"><button class="knopf" type="button" data-cb-notiz="${x.id}">📝 In die Notizen</button><button class="knopf" type="button" data-cb-teilen="${x.id}">📤 Teilen</button><button class="knopf gefahr" type="button" data-cb-weg="${x.id}">Löschen</button></div></div>` : ""}`;
}
/** Karte für einen Wert (bezug wie bei Notizen) oder für alle (bezug = ""). Beim Wert ist das neueste Bild gleich offen. */
function chartBilderKarte(bezug = "") {
  if (typeof chartWeg !== "function" || !chartWeg()) return ""; setTimeout(chartBilderLaden, 0);
  const sym = bezug && chartWert(/^[wpb]:/.test(bezug) ? bezug : `p:${S.aktiv}:${bezug}`)?.sym; if (bezug && !sym) return "";
  const l = (cbStand.liste || []).filter((x) => !bezug || x.sym === sym); if (!l.length) return "";
  if (bezug && cbStand.fuer !== bezug + l[0].id) { cbStand.fuer = bezug + l[0].id; cbStand.offen = l[0].id; }
  return `<h2>Bilder aus dem Chart <span>${l.length}</span></h2><section class="karte liste" id="chart-bilder">${cbStand.fehler ? `<p class="klein warn-t" style="margin:8px">Chart Analyst gerade nicht erreichbar.</p>` : ""}${l.map(cbKarte).join("")}</section>`;
}
/** Wert für die Notiz: Watchlist, sonst Position (dort ohne Depot, wie bei den Notizen üblich), sonst keiner. */
function cbBezug(sym) {
  const w = (S.watchlist || []).find((x) => chartWert("w:" + x.id)?.sym === sym); if (w) return "w:" + w.id;
  for (const [did, d] of Object.entries(S.depots || {})) for (const iid of Object.keys(d.instrumente || {})) if (chartWert(`p:${did}:${iid}`)?.sym === sym) return iid;
  return "";
}
function cbGross(id) {
  const u = cbStand.da.get(id); if (!u) return; document.getElementById("chart-bild-gross")?.remove();
  const e = document.createElement("div"); e.id = "chart-bild-gross"; e.setAttribute("role", "dialog"); e.setAttribute("aria-label", tr("Bild aus dem Chart"));
  e.style.cssText = "position:fixed;inset:0;z-index:90;background:#0b0d12;overflow:auto;display:flex";
  e.innerHTML = `<img src="${u}" alt="" style="margin:auto;flex:none;height:100%;min-width:100%;object-fit:contain"><button type="button" class="knopf" style="position:fixed;right:12px;top:calc(env(safe-area-inset-top, 0px) + 12px)">✕ ${tr("Schließen")}</button>`;
  e.onclick = () => e.remove(); document.body.appendChild(e); requestAnimationFrame(() => { e.scrollLeft = e.scrollWidth; });   // rechts stehen die neuesten Kerzen
}
/** Zurück-Taste: erst das große Bild schließen. */
function cbZurueck() { const e = document.getElementById("chart-bild-gross"); e?.remove(); return !!e; }
document.addEventListener("click", async (ev) => {
  const t = (k) => ev.target.closest?.(`[data-cb-${k}]`)?.getAttribute(`data-cb-${k}`), finde = (id) => cbStand.liste?.find((x) => x.id === id); let id;
  if ((id = t("auf"))) { cbStand.offen = cbStand.offen === id ? "" : id; return zeichnen(); }
  if ((id = t("gross"))) return cbGross(id);
  if ((id = t("teilen"))) { const x = finde(id), u = cbStand.da.get(id); if (!u) return meldung("Das Bild wird noch geladen."); return notizBildTeilen({ daten: u }, `${x?.sym || "chart"}-${x?.tf || ""}`); }
  if ((id = t("notiz"))) {
    const x = finde(id), u = cbStand.da.get(id); if (!x || !u) return meldung("Das Bild wird noch geladen.");
    if ((S.notizen || []).some((n) => n.chartBild === id)) return meldung("Das Bild liegt schon in den Notizen.");
    const bezug = cbBezug(x.sym);
    try { const b = await bildFuerNotiz(new File([b64ZuBytes(u.split(",")[1])], `${cbName(x)}.jpg`, { type: "image/jpeg" })); (S.notizen ??= []).push({ id: neueId("n"), datum: new Date(x.t).toISOString(), bezug, bezugName: bezugName(bezug), titel: `${cbName(x)} · ${cbZeit(x.t)}`.slice(0, 80), text: x.text, bild: b, chartBild: id }); sichern(); zeichnen(); meldung("Bild liegt in den Notizen."); }
    catch (f) { meldung("Bild ging nicht: " + (f?.message || f)); } return;
  }
  if ((id = t("weg"))) {
    if (!confirm(tr("Dieses Bild löschen? Es verschwindet auch im Chart Analyst. Eine Kopie in den Notizen bleibt."))) return;
    const j = await chartRuf({ weg: id }, "bilder"); if (!j.ok) return meldung("Löschen ging nicht. Ist der Chart Analyst erreichbar?");
    cbStand.liste = (cbStand.liste || []).filter((x) => x.id !== id); cbStand.da.delete(id); cbStand.neu = cbStand.liste[0]?.id || "-"; cbStand.offen = ""; zeichnen(); meldung("Bild gelöscht.");
  }
});
