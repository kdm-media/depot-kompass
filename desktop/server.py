#!/usr/bin/env python3
"""Depot-Kompass Desktop (Linux & Windows per Docker) - dieselbe Oberflaeche wie die Android-App.

Der Server ersetzt die Android-Schnittstelle (window.Android):
  - Daten, Schluessel und Original-Dokumente liegen nur in /daten, verschluesselt (AES-256-GCM).
    Mit App-PIN: Hauptschluessel mit scrypt(PIN) eingepackt (bis 0.83 PBKDF2, wird beim Entsperren umgepackt);
    ohne PIN: Schluesseldatei im Datenordner.
  - Sicherungen (.dksafe) im gleichen Format wie die App - Handy <-> PC austauschbar.
  - Netz nur auf Knopfdruck und nur zu festen Adressen (Yahoo, Onvista, Google News, KI-Anbieter).
  - Nur 127.0.0.1, jede API-Anfrage braucht den Kopf X-Depot-Kompass (kein Zugriff von fremden Webseiten).
  - Heimnetz (DK_HOSTS gesetzt): nur mit App-PIN, und jeder Browser braucht nach der PIN eine eigene Sitzung (Cookie).
Kein Konto, kein Online-Login.
"""
import base64
import hashlib
import http.cookiejar
import http.cookies
import ipaddress
import json
import os
import re
import secrets
import shutil
import socket
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ASSETS = Path(os.environ.get("ASSETS", "/app/assets"))
DATEN = Path(os.environ.get("DATEN", "/daten"))
PORT = int(os.environ.get("PORT", "8098"))
def _version():
    """Versionsnummer aus dem AndroidManifest (gleicher Stand wie die App), sonst VERSION-Variable."""
    if os.environ.get("VERSION"):
        return os.environ["VERSION"]
    try:
        import re
        m = re.search(r'versionName="([^"]+)"', Path(os.environ.get("MANIFEST", "/app/AndroidManifest.xml")).read_text(encoding="utf-8"))
        return (m.group(1) + " Desktop") if m else "Desktop"
    except OSError:
        return "Desktop"
VERSION = _version()
RUNDEN = 200000              # nur noch alte PIN-Huellen (bis 0.83) - nicht aendern
SICHERUNG_RUNDEN = 600000    # 0.124: .dksafe, wie Sicherung.java
BEHALTEN = 10
try:
    DATEN.mkdir(parents=True, exist_ok=True)
    (DATEN / "originale").mkdir(exist_ok=True)
    (DATEN / "sicherungen").mkdir(exist_ok=True)
except PermissionError:
    # Haeufig unter Linux: Docker hat den Ordner "daten" als root angelegt (0.72 Frischtest)
    print("FEHLER: Kein Schreibrecht im Ordner daten/. Unter Linux im Ordner desktop einmal ausfuehren:\n"
          "  sudo chown -R 1000:1000 daten\n"
          "und dann: docker compose up -d   (Windows/macOS: Ordner daten loeschen und neu starten)", flush=True)
    raise SystemExit(1)

# ------------------------------------------------------------ Zustand
EINST = DATEN / "einstellungen.json"
haupt = None            # entsperrter Hauptschluessel (nur im Speicher)
zuletzt_aktiv = time.time()


def einst() -> dict:
    try:
        return json.loads(EINST.read_text(encoding="utf-8"))
    except Exception:
        return {}


def einst_setzen(**w):
    e = einst()
    e.update(w)
    tmp = EINST.with_suffix(".neu")
    tmp.write_text(json.dumps(e), encoding="utf-8")
    tmp.replace(EINST)


def b64(b: bytes) -> str: return base64.b64encode(b).decode()
def unb64(s: str) -> bytes: return base64.b64decode(s)


def pbkdf2(pw: str, salz: bytes, runden: int = RUNDEN) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), salz, runden, 32)


# Audit 23.11.2026: Am Desktop gibt es keinen Geraeteschluessel wie den Android-Keystore. Wer den Ordner daten/
# kopiert, kann die 6-stellige PIN auf einem fremden Rechner durchprobieren. scrypt (speicherhart, ~128 MB je
# Versuch) macht das um ein Vielfaches teurer als PBKDF2 - ganz verhindern kann es das bei 6 Ziffern nicht.
PIN_KDF = "scrypt-17-8-1"
PIN_SPERRE = threading.Lock()          # PIN-Versuche nacheinander, auch bei parallelen Anfragen


def pin_schluessel(pin: str, salz: bytes, kdf: str) -> bytes:
    if kdf == PIN_KDF:
        return hashlib.scrypt(pin.encode(), salt=salz, n=1 << 17, r=8, p=1, maxmem=256 * 1024 * 1024, dklen=32)
    return pbkdf2(pin, salz)            # alte Huellen (bis 0.83) - beim naechsten Entsperren auf scrypt umgepackt


def pin_oeffnen(pin, e: dict) -> bytes:
    return auspacken(pin_schluessel(str(pin), unb64(e["pinSalz"]), e.get("pinKdf", "pbkdf2")), unb64(e["pinHuelle"]))


def pin_huelle(pin: str, k: bytes) -> dict:
    salz = secrets.token_bytes(16)
    return {"pinHuelle": b64(einpacken(pin_schluessel(pin, salz, PIN_KDF), k)), "pinSalz": b64(salz), "pinKdf": PIN_KDF}


def einpacken(k: bytes, daten: bytes) -> bytes:
    iv = secrets.token_bytes(12)
    return iv + AESGCM(k).encrypt(iv, daten, None)


def auspacken(k: bytes, roh: bytes) -> bytes:
    return AESGCM(k).decrypt(roh[:12], roh[12:], None)


def pin_aktiv() -> bool:
    return "pinHuelle" in einst()


def schluessel_holen():
    """Hauptschluessel: mit PIN nur nach dem Entsperren, ohne PIN aus der Schluesseldatei (wird beim ersten Start angelegt)."""
    global haupt
    if haupt is not None:
        return haupt
    if pin_aktiv():
        return None
    f = DATEN / "schluessel.key"
    if not f.exists():
        f.write_bytes(secrets.token_bytes(32))
        os.chmod(f, 0o600)
    haupt = f.read_bytes()
    return haupt


def datei_lesen(name: str):
    k = schluessel_holen()
    f = DATEN / name
    if k is None or not f.exists():
        return None
    return auspacken(k, f.read_bytes())


def datei_schreiben(name: str, daten: bytes) -> bool:
    k = schluessel_holen()
    if k is None:
        return False
    f = DATEN / name
    tmp = f.with_name(f.name + ".neu")
    tmp.write_bytes(einpacken(k, daten))
    tmp.replace(f)
    return True


def alles_umschluesseln(alt: bytes, neu: bytes):
    """Beim Ein-/Ausschalten der PIN: alle verschluesselten Dateien mit dem neuen Schluessel neu schreiben."""
    dateien = [p for p in [DATEN / "depot.bin", DATEN / "api-schluessel.bin"] if p.exists()] + list((DATEN / "originale").glob("*.bin")) + list((DATEN / "abgleich").glob("*.bin"))
    for p in dateien:
        klar = auspacken(alt, p.read_bytes())
        p.write_bytes(einpacken(neu, klar))


# ------------------------------------------------------------ API-Schluessel (KI usw.)
def api_schluessel() -> dict:
    roh = datei_lesen("api-schluessel.bin")
    return json.loads(roh) if roh else {}


def api_schluessel_setzen(m: dict) -> bool:
    return datei_schreiben("api-schluessel.bin", json.dumps(m).encode())


# ------------------------------------------------------------ Verbindung Chart Analyst (Chart Analyst 0.2.54, nur Desktop)
# Wie Sonarr/Radarr: eigener API-Schluessel (einstellungen.json "externSchluessel"), Gegenstelle mit Adresse + Schluessel.
# Fremd-API: GET /api/extern/info | /api/extern/symbole, Kopf X-Api-Key. Nur lesen: Name, Ticker, ISIN, Art - keine Stueckzahlen, keine Betraege.
def extern_schluessel() -> str:
    k = einst().get("externSchluessel", "")
    if not re.fullmatch(r"[a-f0-9]{32}", k or ""):
        k = secrets.token_hex(16)
        einst_setzen(externSchluessel=k)
    return k


def extern_symbole() -> dict:
    if pin_aktiv() and haupt is None:
        return {"gesperrt": True}
    roh = datei_lesen("depot.bin")
    if not roh:
        return {"gesperrt": False, "depot": [], "beobachtet": [], "gehandelt": [], "watchlist": []}
    s = json.loads(roh)
    depots = s.get("depots") if isinstance(s.get("depots"), dict) else {"d1": {"instrumente": s.get("instrumente") or {}, "buchungen": s.get("buchungen") or []}}
    def kurz(i: dict) -> dict:
        # Watchlist-Werte haben statt ISIN/Ticker oft nur „kennung“ (Krypto: BTC, sonst ISIN oder Kuerzel)
        art, name, ticker = str(i.get("art") or ""), str(i.get("name") or ""), str(i.get("ticker") or "").strip().upper()
        k = str(i.get("kennung") or "").strip().upper()
        isin = str(i.get("isin") or "") or (k if re.fullmatch(r"[A-Z]{2}[A-Z0-9]{9}[0-9]", k) else "")
        if art == "Perp":                                   # „BTC Long · Bitunix Perp“ -> BTC
            ticker = name = (name.split() or [""])[0].upper()
        elif art == "Krypto":                               # Yahoo nennt manche Coins mit Nummer (HYPE32196-USD) - die Kennung ist eindeutig
            for t in (k, isin if len(isin) < 12 else "", ticker):
                if t:
                    ticker = re.sub(r"^([A-Z]{2,10})\d{4,6}(?=-|$)", r"\1", t)
                    break
        elif not ticker and k != isin and re.fullmatch(r"[A-Z0-9^.=-]{1,20}", k) and not re.fullmatch(r"[A-Z0-9]{6}", k):
            ticker = k                                      # sechs Zeichen = WKN, kein Kuerzel
        dv = i.get("derivat") if isinstance(i.get("derivat"), dict) else {}
        basis = str(dv.get("basisNameHand") or dv.get("basisName") or i.get("basisName") or "")
        aus = {"name": name[:80], "ticker": ticker[:24], "isin": isin[:12], "art": art[:20]}
        if basis or dv.get("basisTicker"):                  # Hebelprodukt: im Chart zaehlt der Basiswert
            aus.update(basis=basis[:80], basisTicker=str(dv.get("basisTicker") or "").strip().upper()[:24])
        return aus
    gruppen = {"depot": [], "beobachtet": [], "gehandelt": []}
    schon = {g: set() for g in gruppen}
    kennz = lambda x: x["isin"] or x["ticker"] or x["name"]
    for d in depots.values():
        fremd = d.get("rolle") == "beobachtet"
        menge = {}
        for b in d.get("buchungen") or []:
            vz = 1 if b.get("typ") in ("kauf", "einbuchung") else -1 if b.get("typ") in ("verkauf", "ausbuchung") else 0
            if vz:
                try:
                    menge[b.get("instrument")] = menge.get(b.get("instrument"), 0) + vz * float(b.get("stueck") or 0)
                except (TypeError, ValueError):
                    pass
        for iid, i in (d.get("instrumente") or {}).items():
            if iid not in menge:
                continue
            offen = menge[iid] > 1e-9 or bool(i.get("ohneStueck"))
            g = "beobachtet" if fremd else "depot" if offen else "gehandelt"
            if fremd and not offen:
                continue                                    # Verkauftes nur aus den eigenen Depots
            x = kurz(i)
            if kennz(x) not in schon[g]:
                schon[g].add(kennz(x))
                gruppen[g].append(x)
    gruppen["gehandelt"] = [x for x in gruppen["gehandelt"] if kennz(x) not in schon["depot"]]
    return {"gesperrt": False, **gruppen, "watchlist": [kurz(w) for w in s.get("watchlist") or [] if isinstance(w, dict)]}


positionen_merk = {"zeit": 0.0, "stand": None}
positionen_sperre = threading.Lock()


def extern_positionen() -> dict:
    """0.134: offene Bitunix-Futures fuer den eigenen Chart. Nur wenn eingeschaltet (ab Werk aus), nur lesen, der Schluessel bleibt hier."""
    if not einst().get("caPositionen"):
        return {"an": False, "positionen": []}
    if pin_aktiv() and haupt is None:
        return {"an": True, "gesperrt": True, "positionen": []}
    with positionen_sperre:
        if positionen_merk["stand"] and time.time() - positionen_merk["zeit"] < 8:
            return positionen_merk["stand"]
        j = json.loads(broker_abruf("bitunix"))
        aus = {"an": True, "gesperrt": False, "positionen": []}
        try:
            if j.get("error"):
                raise ValueError(str(j["error"].get("message") or "Fehler")[:80])
            t = j["teile"]["positionen"]
            d = json.loads(t["roh"])
            if t.get("status") != 200 or int(d.get("code", -1)) != 0:
                raise ValueError("Bitunix lehnt die Abfrage ab")
            for x in d.get("data") or []:
                if float(x.get("qty") or 0) > 0:
                    aus["positionen"].append({"symbol": str(x.get("symbol") or "").upper()[:24], "seite": "short" if str(x.get("side")).upper() in ("SHORT", "SELL") else "long",
                                              "menge": float(x["qty"]), "hebel": float(x.get("leverage") or 0), "einstieg": float(x.get("avgOpenPrice") or 0), "liq": float(x.get("liqPrice") or 0)})
        except (json.JSONDecodeError, KeyError, TypeError):
            aus["error"] = "Antwort von Bitunix nicht lesbar"
        except ValueError as f:
            aus["error"] = str(f)[:80]
        positionen_merk.update(zeit=time.time(), stand=aus)
        return aus


def lokale_adresse(adresse: str) -> bool:
    """Nur eigenes Netz: Loopback, private IPs oder Docker-Containername (ohne Punkt)."""
    try:
        u = urllib.parse.urlparse(adresse)
        if u.scheme not in ("http", "https") or not u.hostname or u.path not in ("", "/") or u.query or u.username:
            return False
        h = u.hostname
        if re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,62}", h):
            return True
        ip = ipaddress.ip_address(socket.gethostbyname(h))
        return ip.is_private or ip.is_loopback
    except Exception:
        return False


class OhneUmleitung(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


# Chart Analyst 0.2.83: Dienste, die beide Programme kennen. Broker-, Sicherungs- und bezahlte KI-Schluessel bleiben immer nur hier.
ABGLEICH_DIENSTE = {"finnhub": r"[A-Za-z0-9]{20,60}", "alphavantage": r"[A-Z0-9]{12,20}", "twelvedata": r"[A-Fa-f0-9]{32}",
                    "fmp": r"[A-Za-z0-9]{20,40}", "openrouter": r"sk-or-[A-Za-z0-9_-]{20,120}"}


def ca_koppeln(adresse: str, schluessel: str, eigene: str) -> bool:
    """Uns beim Chart Analyst eintragen, damit eine Seite reicht. „Dieser Rechner“ hilft der Gegenstelle nicht."""
    h = urllib.parse.urlparse(eigene).hostname or ""
    if not lokale_adresse(eigene) or h == "localhost" or h.startswith("127."):
        return False
    try:
        return ca_abruf("koppeln", adresse, schluessel, {"adresse": eigene, "schluessel": extern_schluessel()}).get("ok") is True
    except ValueError:
        return False                                      # aelterer Chart Analyst: dort von Hand eintragen


def ca_abgleich() -> dict:
    """Favoriten des Chart Analyst holen und fehlende Datendienst-Schluessel in beide Richtungen ergaenzen (nie ueberschreiben)."""
    e = einst()
    adr, key = e.get("caAdresse", ""), e.get("caSchluessel", "")
    if not (adr and key) or (pin_aktiv() and haupt is None):
        return {"verbunden": False}
    try:
        fav = ca_abruf("symbole", adr, key).get("favoriten") or []
    except ValueError as f:
        return {"verbunden": False, "error": str(f)}
    neu = []
    if e.get("caAbgleich", True) and schluessel_holen():
        try:
            m = api_schluessel()
            a = ca_abruf("schluessel", adr, key, {"dienste": {d: m[d] for d in ABGLEICH_DIENSTE if m.get(d)}})
            for d, form in ABGLEICH_DIENSTE.items():
                k = (a.get("dienste") or {}).get(d)
                if isinstance(k, str) and not m.get(d) and re.fullmatch(form, k):
                    m[d] = k
                    neu.append(d)
            if neu:
                api_schluessel_setzen(m)
        except ValueError:
            pass                                          # Chart Analyst ohne Abgleich
    sauber = [{"sym": x["sym"], "name": str(x.get("name") or x["sym"])[:60], "typ": "krypto" if x.get("typ") == "krypto" else "aktie"}
              for x in fav[:200] if isinstance(x, dict) and re.fullmatch(r"[A-Z0-9^.=-]{1,24}", str(x.get("sym") or ""))]
    return {"verbunden": True, "favoriten": sauber, "neueDienste": neu}


def ca_alarme(d) -> dict:
    """0.139: Alarme und Toene mit dem Chart Analyst abgleichen (lesen, mit d auch senden). Was gilt, entscheidet alarmgleich.js je Alarm; Schluessel und Adresse bleiben hier."""
    e = einst()
    adr, key = e.get("caAdresse", ""), e.get("caSchluessel", "")
    if not (adr and key):
        return {"verbunden": False}
    if pin_aktiv() and haupt is None:
        return {"gesperrt": True}
    if d is not None and (not isinstance(d, dict) or set(d) - {"jetzt", "aendern", "toene"} or len(json.dumps(d)) > 300_000):
        return {"error": "Anfrage ungültig"}
    try:
        a = ca_abruf("alarme?weg=1", adr, key, d, grenze=600_000, warte=12)
    except ValueError as f:
        return {"error": str(f)}
    return {k: a.get(k) for k in ("rev", "alarme", "weg", "toene", "nurChart", "bild")} if isinstance(a, dict) else {"error": "Antwort ungültig"}


def ca_bilder(d) -> dict:
    """0.141: Bilder aus dem Chart Analyst. d = None: Liste, {"id"}: ein Bild (base64), {"weg"}: loeschen. Liegt nur dort, hier wird nichts gespeichert."""
    e = einst()
    adr, key = e.get("caAdresse", ""), e.get("caSchluessel", "")
    if not (adr and key):
        return {"verbunden": False}
    if pin_aktiv() and haupt is None:
        return {"gesperrt": True}
    d = d or {}
    if not isinstance(d, dict) or len(d) > 1 or set(d) - {"id", "weg"} or not all(isinstance(v, str) and re.fullmatch(r"\d{13}-[a-f0-9]{8}", v) for v in d.values()):
        return {"error": "Anfrage ungültig"}
    try:
        a = ca_abruf("bilder" + ("?id=" + d["id"] if "id" in d else ""), adr, key, d if "weg" in d else None, grenze=3_000_000, warte=20)
    except ValueError as f:
        return {"error": str(f)}
    return {k: a[k] for k in ("bilder", "platz", "id", "b64", "ok", "error") if k in a} if isinstance(a, dict) else {"error": "Antwort ungültig"}


def ca_abruf(was: str, adresse: str, schluessel: str, daten: dict | None = None, grenze: int = 200_000, warte: int = 6):
    if not lokale_adresse(adresse):
        raise ValueError("Adresse nur im eigenen Netz (z. B. http://IP-im-Heimnetz:8790)")
    r = urllib.request.Request(adresse.rstrip("/") + "/api/extern/" + was, data=None if daten is None else json.dumps(daten).encode(),
                               headers={"X-Api-Key": schluessel, "Accept": "application/json", "Content-Type": "application/json"})
    try:
        with urllib.request.build_opener(OhneUmleitung, urllib.request.ProxyHandler({})).open(r, timeout=warte) as a:
            return json.loads(a.read(grenze))
    except urllib.error.HTTPError as e:
        raise ValueError("Schlüssel falsch (Chart Analyst lehnt ab)" if e.code in (401, 403) else "Gegenstelle ohne Verbindungs-API (Chart Analyst ab 0.2.54)" if e.code == 404 else f"Antwort {e.code}")
    except (urllib.error.URLError, socket.timeout, OSError):
        raise ValueError("keine Antwort (Adresse/Port prüfen, läuft der Chart Analyst?)")


# ------------------------------------------------------------ 0.134: Handy verbinden (ganzer Stand, eigener Schluessel)
# Der Chart Analyst bekommt nie den ganzen Stand, deshalb hat das Handy einen eigenen Schluessel. Er wird nie uebertragen:
# Beide Seiten leiten daraus den AES-Schluessel ab. Wer im WLAN mitliest, sieht nur Verschluesseltes.
# Anfrage/Antwort: 12 Byte IV + AES-256-GCM. Die Antwort ist an die IV der Anfrage gebunden, alte Anfragen gelten nicht noch einmal.
HANDY_GRENZE = 40_000_000
HANDY_ZEIT = 600                                  # Sekunden Abweichung der Uhren
handy_gesehen: dict = {}
handy_sperre = threading.Lock()


def handy_schluessel(neu: bool = False) -> str:
    k = einst().get("handySchluessel", "")
    if neu or not re.fullmatch(r"[a-f0-9]{32}", k or ""):
        k = secrets.token_hex(16)
        einst_setzen(handySchluessel=k, handyZuletzt=0)
    return k


def handy_aes(k: str) -> AESGCM:
    return AESGCM(hashlib.sha256(("dk-handy-1|" + k).encode()).digest())


def abgleich_sichern(grund: str) -> bool:
    """Stand vor dem Ueberschreiben aufheben (verschluesselt wie depot.bin, die letzten 5)."""
    roh = datei_lesen("depot.bin")
    if roh is None:
        return not (DATEN / "depot.bin").exists()
    o = DATEN / "abgleich"
    o.mkdir(exist_ok=True)
    if not datei_schreiben("abgleich/%d-%s.bin" % (int(time.time() * 1000), grund), roh):
        return False
    for alt in sorted(o.glob("*.bin"))[:-5]:
        alt.unlink()
    return True


DOK_ID = re.compile(r"[a-z0-9]{8,40}")        # 0.136: dieselbe Regel wie Ablage.gueltig in der Handy-App


def dok_datei(oid) -> Path | None:
    return DATEN / "originale" / f"{oid}.bin" if isinstance(oid, str) and DOK_ID.fullmatch(oid) else None


def dok_liste() -> list:
    try:
        return [x for x in json.loads(datei_lesen("depot.bin") or b"{}").get("dokumente") or [] if isinstance(x, dict)]
    except (ValueError, AttributeError):
        return []


def handy_dokument(was: str, d: dict) -> dict:
    """0.136: nur Dateien, die in der Dokumentenliste stehen - Import-Originale gibt es hier nicht heraus."""
    liste = dok_liste()
    lebend = {x.get("id") for x in liste if not x.get("tot")}
    if was == "dokListe":
        for x in liste:
            f = dok_datei(x.get("id"))
            if x.get("tot") and f:
                f.unlink(missing_ok=True)
        return {"da": [i for i in lebend if (f := dok_datei(i)) and f.is_file()]}
    oid = d.get("id")
    f = dok_datei(oid)
    if not f or oid not in lebend:
        return {"error": "Dokument unbekannt"}
    if was == "dokHolen":
        roh = datei_lesen(f"originale/{oid}.bin")
        return {"b64": b64(roh)} if roh else {"error": "Dokument fehlt am Desktop"}
    try:
        roh = base64.b64decode(d.get("b64") or "", validate=True)
    except (ValueError, TypeError):
        roh = b""
    if not 0 < len(roh) <= 16_000_000:
        return {"error": "Dokument leer oder zu groß"}
    if not f.exists() and not datei_schreiben(f"originale/{oid}.bin", roh):
        return {"error": "Speichern am Desktop fehlgeschlagen"}
    return {"ok": True}


def handy_antwort(d: dict) -> dict:
    was = d.get("was")
    if pin_aktiv() and haupt is None:
        return {"gesperrt": True, "version": VERSION}
    e = einst()
    if was == "info":
        return {"name": "depot-kompass", "version": VERSION, "rev": e.get("rev", 0)}
    if was == "holen":
        roh = datei_lesen("depot.bin")
        einst_setzen(handyZuletzt=int(time.time()))
        return {"version": VERSION, "rev": e.get("rev", 0), "stand": roh.decode() if roh else "", "chart": e.get("caAdresse", "")}
    if was == "geben":
        text = d.get("stand")
        try:
            neu = json.loads(text) if isinstance(text, str) else None
        except ValueError:
            neu = None
        if not isinstance(neu, dict) or not isinstance(neu.get("depots"), dict) or not neu["depots"]:
            return {"error": "Stand vom Handy ist unvollständig, nichts geändert"}
        if d.get("rev") != e.get("rev", 0):
            return {"veraltet": True, "rev": e.get("rev", 0)}
        if not abgleich_sichern("handy") or not datei_schreiben("depot.bin", text.encode()):
            return {"error": "Speichern am Desktop fehlgeschlagen, nichts geändert"}
        einst_setzen(rev=e.get("rev", 0) + 1, handyZuletzt=int(time.time()))
        return {"rev": e.get("rev", 0) + 1}
    if was == "alarme":                                    # 0.139: Handy und Chart Analyst, wir reichen nur weiter
        return ca_alarme(d.get("daten"))
    if was == "bilder":                                    # 0.141: Bilder aus dem Chart, ebenso nur weitergereicht
        return ca_bilder(d.get("daten"))
    if was in ("dokListe", "dokHolen", "dokGeben"):
        return handy_dokument(was, d)
    return {"error": "unbekannte Anfrage"}


def handy_anfrage(roh: bytes) -> bytes | None:
    """None = Schluessel falsch, zu alt oder schon einmal gesehen."""
    if len(roh) < 28:
        return None
    k, iv = handy_aes(handy_schluessel()), roh[:12]
    try:
        d = json.loads(k.decrypt(iv, roh[12:], b"dk-anfrage"))
    except Exception:
        return None
    jetzt = time.time()
    with handy_sperre:
        for alt in [i for i, t in handy_gesehen.items() if jetzt - t > 2 * HANDY_ZEIT + 60]:
            del handy_gesehen[alt]
        if not isinstance(d, dict) or iv in handy_gesehen:
            return None
        handy_gesehen[iv] = jetzt
        zeit = d.get("zeit")
        if not isinstance(zeit, (int, float)) or abs(jetzt - zeit / 1000) > HANDY_ZEIT:
            a = {"error": "Uhrzeit von Handy und Desktop weicht zu stark ab"}
        else:
            a = handy_antwort(d)
    iv2 = secrets.token_bytes(12)
    return iv2 + k.encrypt(iv2, json.dumps(a).encode(), b"dk-antwort" + iv)


CHART_GRENZE = 14_000_000


def chart_stand_holen() -> dict | None:
    """0.134: Zeichnungen, Indikatoren und Uebungskonten aus dem Chart Analyst fuer die gemeinsame Sicherung. None = nicht verbunden oder nicht erreichbar."""
    e = einst()
    adr, key = e.get("caAdresse", ""), e.get("caSchluessel", "")
    if not (adr and key):
        return None
    try:
        d = ca_abruf("sicherung", adr, key, grenze=CHART_GRENZE, warte=20)
        return d if isinstance(d, dict) and d.get("art") == "dkca-staende" and d.get("geraete") else None
    except ValueError:
        return None


def chart_stand_geben(text: str) -> str:
    """Chart-Teil einer eingelesenen Sicherung an den Chart Analyst zurueckgeben. Uebernommen wird er erst dort, mit einem Klick."""
    e = einst()
    adr, key = e.get("caAdresse", ""), e.get("caSchluessel", "")
    if not (adr and key):
        return "nicht verbunden"
    if len(text) > CHART_GRENZE:
        return "zu groß"
    try:
        d = json.loads(text)
        if not isinstance(d, dict) or d.get("art") != "dkca-staende":
            return "kein Chart-Stand"
        r = ca_abruf("sicherung", adr, key, d, warte=20)
        return "ok:%d" % int(r.get("geraete") or 0)
    except ValueError as f:
        return str(f)


# ------------------------------------------------------------ Sicherung (.dksafe, wie Sicherung.java)
def sicherung_verschluesseln(text: str, pw: str) -> str:
    salz, iv = secrets.token_bytes(16), secrets.token_bytes(12)
    daten = AESGCM(pbkdf2(pw, salz, SICHERUNG_RUNDEN)).encrypt(iv, text.encode(), None)
    return json.dumps({"format": "depot-kompass-sicherung", "version": 1, "kdf": "PBKDF2-SHA256", "runden": SICHERUNG_RUNDEN,
                       "erstellt": datetime.now().strftime("%Y-%m-%dT%H:%M:%S"), "salz": b64(salz), "iv": b64(iv), "daten": b64(daten)},
                      separators=(",", ":"))


def sicherung_entschluesseln(datei: str, pw: str):
    try:
        d = json.loads(datei)
        if not 1000 <= int(d["runden"]) <= 2_000_000:
            return None
        return AESGCM(pbkdf2(pw, unb64(d["salz"]), int(d["runden"]))).decrypt(unb64(d["iv"]), unb64(d["daten"]), None).decode()
    except Exception:
        return None


# ------------------------------------------------------------ Netz (nur feste Ziele)
KEKSE = http.cookiejar.CookieJar()
OEFFNER = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(KEKSE))
crumb_wert = None
UPDATE_URL = "https://api.github.com/repos/kdm-media/depot-kompass/releases/latest"   # 0.83 Nach Update suchen - nur genau diese Adresse
ERLAUBT = re.compile(r"^https://([a-z0-9-]+\.)*(yahoo\.com|onvista\.de|alternative\.me|news\.google\.com|openrouter\.ai|anthropic\.com|openai\.com|googleapis\.com|kraken\.com|binance\.com|nasdaq\.com|deribit\.com)(/|$)")


def holen(adresse: str, methode="GET", koerper=None, koepfe=None, timeout=20):
    if adresse != UPDATE_URL and not ERLAUBT.match(adresse):
        raise ValueError("Adresse nicht erlaubt")
    req = urllib.request.Request(adresse, data=koerper, method=methode, headers={"User-Agent": "Mozilla/5.0", **(koepfe or {})})
    try:
        with OEFFNER.open(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")


def oeffentlich(adresse: str) -> bool:
    """Audit 23.11.: eigene RSS-Quellen nur https und nur oeffentliche IPs (nichts im Heimnetz, kein localhost, kein VPN-Bereich)."""
    try:
        u = urllib.parse.urlsplit(adresse)
        if u.scheme != "https" or not u.hostname:
            return False
        ips = {x[4][0].split("%")[0] for x in socket.getaddrinfo(u.hostname, u.port or 443, proto=socket.IPPROTO_TCP)}
        return bool(ips) and all(ipaddress.ip_address(ip).is_global for ip in ips)
    except Exception:
        return False


class NurOeffentlich(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, kopf, neu):
        if not oeffentlich(neu):
            return None                       # -> HTTPError, Abruf endet leer
        return super().redirect_request(req, fp, code, msg, kopf, neu)


RSS_OEFFNER = urllib.request.build_opener(NurOeffentlich)


def netz_aus() -> bool:
    return bool(einst().get("netzAus", False))


def crumb():
    global crumb_wert
    if crumb_wert:
        return crumb_wert
    try:
        holen("https://fc.yahoo.com")
    except Exception:
        pass
    _, c = holen("https://query2.finance.yahoo.com/v1/test/getcrumb")
    c = c.strip()
    if not c or len(c) > 40 or "<" in c:
        raise ValueError("kein crumb")
    crumb_wert = c
    return c


def netz_abruf(art: str, a: list) -> str:
    """Wie MainActivity.abrufen: Antwort roh (leer = keine Verbindung)."""
    global crumb_wert
    if netz_aus():
        return ""
    q = urllib.parse.quote
    if art == "kurs":
        u = f"https://query1.finance.yahoo.com/v8/finance/chart/{q(a[0], safe='')}?range=5d&interval=1d"
    elif art == "suche":
        u = f"https://query1.finance.yahoo.com/v1/finance/search?quotesCount=10&newsCount=0&q={q(a[0])}"
    elif art == "verlauf":
        u = f"https://query1.finance.yahoo.com/v8/finance/chart/{q(a[0], safe='')}?range=1y&interval=1wk&events=div"
    elif art == "chartZeitraum":
        # 0.70 Zeitraum im Hebel-Chart - wie MainActivity.chartZeitraum nur feste Zeitraeume
        p = {"1t": "range=1d&interval=5m&includePrePost=true", "1w": "range=5d&interval=60m", "1m": "range=1mo&interval=1d", "3m": "range=3mo&interval=1d", "6m": "range=6mo&interval=1d",
             "1j": "range=1y&interval=1d", "5j": "range=5y&interval=1wk"}.get(a[1] if len(a) > 1 else "")
        # 0.98: abgeschlossener Trade im Kalender - "p<von>-<bis>-<Intervall>" wie MainActivity
        m = re.fullmatch(r"p(\d{9,10})-(\d{9,10})-(5m|15m|60m|1d)", a[1] if len(a) > 1 else "") if not p else None
        if m and int(m.group(1)) < int(m.group(2)):
            p = f"period1={m.group(1)}&period2={m.group(2)}&interval={m.group(3)}" + ("" if m.group(3) == "1d" else "&includePrePost=true")
        if not p or not a[0] or len(a[0]) > 40:
            return ""
        u = f"https://query1.finance.yahoo.com/v8/finance/chart/{q(a[0], safe='')}?{p}"
    elif art == "tageskurse":
        # 0.89 wie MainActivity.tageskurse: nur Ticker gegen Euro (USDT-EUR …), Datum JJJJ-MM-TT, 3 Tage Vorlauf
        # 0.94: auch Devisenkurs EURxxx=X (Hebel beim Kauf eines Hebelprodukts braucht den Kurs am Kauftag)
        if len(a) < 2 or not re.fullmatch(r"[A-Z0-9]{2,10}-EUR|EUR[A-Z]{3}=X", a[0] or "") or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", a[1] or ""):
            return ""
        try:
            p1 = int((datetime.strptime(a[1], "%Y-%m-%d") - datetime(1970, 1, 1)).total_seconds()) - 3 * 86400
        except ValueError:
            return ""
        u = f"https://query1.finance.yahoo.com/v8/finance/chart/{q(a[0], safe='')}?period1={p1}&period2={int(time.time()) + 86400}&interval=1d"
    elif art == "yahooNews":
        u = f"https://query1.finance.yahoo.com/v1/finance/search?quotesCount=0&newsCount=10&q={q(a[0])}"
    elif art == "googleNews":
        u = "https://news.google.com/rss/search?hl=de&gl=DE&ceid=DE:de&q=" + q('"' + a[0] + '"')
    elif art == "onvistaSuche":
        if not a[0].strip() or len(a[0]) > 80:
            return ""
        u = "https://api.onvista.de/api/v1/instruments/query?limit=5&searchValue=" + q(a[0].strip())
    elif art == "onvistaKurs":
        if not re.fullmatch(r"[A-Z_]{2,20}", a[0]) or not re.fullmatch(r"[A-Z]{2}[A-Z0-9]{9}[0-9]", a[1]):
            return ""
        u = f"https://api.onvista.de/api/v1/instruments/{a[0]}/ISIN:{a[1]}/snapshot"
    elif art == "onvistaDerivat":
        # 0.90 wie MainActivity.onvistaDerivat: Hebelprodukt (Geld/Brief, Knock-out, Bezugsverhaeltnis, Basiswert)
        if not re.fullmatch(r"[A-Z]{2}[A-Z0-9]{9}[0-9]", a[0] or ""):
            return ""
        u = f"https://api.onvista.de/api/v1/derivatives/ISIN:{a[0]}/snapshot"
    elif art == "onvistaFinder":
        # 0.69 Zertifikate-Finder - wie MainActivity.onvistaFinder streng geprueft
        if (not re.fullmatch(r"[A-Z_]{2,20}", a[0]) or not re.fullmatch(r"[A-Za-z0-9._-]{1,40}", a[1])
                or not re.fullmatch(r"[A-Za-z0-9_=&;.-]{1,400}", a[2])):
            return ""
        u = ("https://api.onvista.de/api/v1/derivatives/finder/configuration_query?application=WEBSITE&device=DESKTOP"
             f"&entityTypeUnderlying={a[0]}&entityValueUnderlying={q(a[1], safe='')}&page=0&perPage=40&queryParameters={q(a[2], safe='')}")
    elif art == "stimmung":
        # 0.66 Marktstimmung - nur diese zwei festen Adressen
        if a[0] == "krypto":
            u = "https://api.alternative.me/fng/?limit=31"
        elif a[0] == "^VIX":
            u = "https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX?range=1mo&interval=1d"
        else:
            return ""
    elif art == "krypto":
        # 0.78 Krypto-Marktdaten - wie MainActivity.krypto: nur feste, oeffentliche Adressen ohne Konto
        w, sym = (a + ["", ""])[:2]
        if not re.fullmatch(r"[A-Z0-9]{2,10}", sym or ""):
            return ""
        k = "XBT" if sym == "BTC" else sym
        seit = int(time.time()) - 10800
        u = {"kticker": f"https://futures.kraken.com/derivatives/api/v3/tickers/PF_{k}USD",
             "kls": f"https://futures.kraken.com/api/charts/v1/analytics/PF_{k}USD/long-short-info?interval=3600&since={seit}",
             "bls": f"https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol={sym}USDT&period=1h&limit=1",
             "boi": f"https://fapi.binance.com/fapi/v1/openInterest?symbol={sym}USDT",
             "k4h": f"https://api.kraken.com/0/public/OHLC?pair={sym}EUR&interval=240"}.get(w)
        if not u:
            return ""
    elif art == "optionen":
        # 0.99 Optionsmarkt + Nachtsitzung - wie MainActivity.optionen: nur feste, oeffentliche Adressen ohne Konto
        w, sym = (a + ["", ""])[:2]
        if not re.fullmatch(r"[A-Z]{1,6}(\.[A-Z]{1,2})?", sym or ""):
            return ""
        if w == "deribit":
            if sym not in ("BTC", "ETH"):
                return ""
            u = f"https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency={sym}&kind=option"
        elif re.fullmatch(r"(kette|nacht)_[se]", w or ""):
            klasse = "etf" if w.endswith("_e") else "stocks"
            if w.startswith("nacht"):
                u = f"https://api.nasdaq.com/api/quote/{sym}/chart?assetclass={klasse}"
            else:
                von = time.strftime("%Y-%m-%d", time.localtime(time.time() - 86400))
                bis = time.strftime("%Y-%m-%d", time.localtime(time.time() + 45 * 86400))
                u = (f"https://api.nasdaq.com/api/quote/{sym}/option-chain?assetclass={klasse}&limit=10000&fromdate={von}&todate={bis}"
                     "&excode=oprac&callput=callput&money=all&type=all")
        else:
            return ""
    elif art == "update":
        # 0.83 Nach Update suchen - wie MainActivity.updatePruefen: nur diese eine feste Adresse
        u = UPDATE_URL
    elif art == "modelle":
        u = "https://openrouter.ai/api/v1/models"
    elif art == "rss":
        # eigene RSS-Quellen: nur https, Antwort roh - hier bewusst ohne Zielliste (vom Nutzer eingetragen)
        if not a[0].startswith("https://") or len(a[0]) > 500 or not oeffentlich(a[0]):
            return ""
        req = urllib.request.Request(a[0], headers={"User-Agent": "Mozilla/5.0"})
        try:
            with RSS_OEFFNER.open(req, timeout=20) as r:
                return r.read(3_000_000).decode("utf-8", "replace")
        except Exception:
            return ""
    elif art == "termine":
        for versuch in (1, 2):
            try:
                u = (f"https://query2.finance.yahoo.com/v10/finance/quoteSummary/{q(a[0], safe='')}"
                     f"?modules=calendarEvents,earnings,earningsHistory,summaryDetail,financialData,recommendationTrend,upgradeDowngradeHistory,earningsTrend,defaultKeyStatistics&crumb={q(crumb())}")
                st, t = holen(u)
                if st < 400:
                    return t
                crumb_wert = None
            except Exception:
                crumb_wert = None
        return ""
    else:
        return ""
    try:
        st, t = holen(u)
        return t if st < 400 else ""
    except Exception:
        return ""


BROKER_DIENST = {"trading212": "brokertrading", "kraken": "brokerkraken", "binance": "brokerbinance", "bitpanda": "brokerbitpanda", "alpaca": "brokeralpaca", "bitunix": "brokerbitunix"}


def bitunix_sign(nonce, zeit, key, parameter, secret):
    """0.131 wie BrokerApi.java: SHA256(SHA256(nonce + Zeit + Schluessel + Parameter ohne "=" und "&") + Secret)."""
    import hashlib
    h = lambda t: hashlib.sha256(t.encode()).hexdigest()
    return h(h(nonce + zeit + key + parameter) + secret)


def broker_abruf(broker: str) -> str:
    """0.91 wie BrokerApi.java: NUR LESEN (Bestand + Guthaben), feste Adressen, Schluessel setzt erst der Server ein."""
    import hashlib, hmac
    def fehler(msg): return json.dumps({"error": {"message": msg}})
    if netz_aus():
        return fehler("Internet ist in der App ausgeschaltet")
    d = BROKER_DIENST.get(broker)
    if not d:
        return fehler("unbekannter Broker")
    roh = (api_schluessel() if schluessel_holen() else {}).get(d)
    if not roh:
        return fehler("kein Schluessel")
    key, _, secret = roh.partition("\n")
    key, secret = key.strip(), secret.strip()

    def senden(url, kopf, koerper=None):
        r = urllib.request.Request(url, data=koerper.encode() if koerper is not None else None,
                                   headers={"Accept": "application/json", "User-Agent": "Depot-Kompass", **kopf,
                                            **({"Content-Type": "application/x-www-form-urlencoded"} if koerper is not None else {})})
        try:
            with urllib.request.urlopen(r, timeout=30) as a:
                return {"status": a.status, "roh": a.read(2_000_000).decode("utf-8", "replace")}
        except urllib.error.HTTPError as e:
            return {"status": e.code, "roh": e.read(100_000).decode("utf-8", "replace")}
    t = {}
    try:
        if broker == "trading212":
            auth = key if not secret else "Basic " + base64.b64encode(f"{key}:{secret}".encode()).decode()
            b = "https://live.trading212.com/api/v0/equity/"
            t = {"bestand": senden(b + "portfolio", {"Authorization": auth}), "cash": senden(b + "account/cash", {"Authorization": auth}),
                 "konto": senden(b + "account/info", {"Authorization": auth})}
        elif broker == "kraken":
            if not secret:
                return fehler("Private Key fehlt")
            pfad, nonce = "/0/private/Balance", str(int(time.time() * 1_000_000))
            koerper = "nonce=" + nonce
            sig = hmac.new(base64.b64decode(secret), pfad.encode() + hashlib.sha256((nonce + koerper).encode()).digest(), hashlib.sha512).digest()
            t = {"bestand": senden("https://api.kraken.com" + pfad, {"API-Key": key, "API-Sign": base64.b64encode(sig).decode()}, koerper)}
        elif broker == "binance":
            if not secret:
                return fehler("Secret Key fehlt")
            qs = f"omitZeroBalances=true&recvWindow=10000&timestamp={int(time.time() * 1000)}"
            sig = hmac.new(secret.encode(), qs.encode(), hashlib.sha256).hexdigest()
            t = {"bestand": senden(f"https://api.binance.com/api/v3/account?{qs}&signature={sig}", {"X-MBX-APIKEY": key})}
        elif broker == "bitpanda":
            t = {"bestand": senden("https://api.bitpanda.com/v1/asset-wallets", {"X-Api-Key": key}),
                 "cash": senden("https://api.bitpanda.com/v1/fiatwallets", {"X-Api-Key": key})}
        elif broker == "alpaca":
            if not secret:
                return fehler("Secret Key fehlt")
            b = "https://paper-api.alpaca.markets/v2/" if key.startswith("PK") else "https://api.alpaca.markets/v2/"
            k = {"APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret}
            t = {"bestand": senden(b + "positions", k), "konto": senden(b + "account", k)}
        elif broker == "bitunix":   # 0.131: nur Konto und offene Positionen (Futures)
            if not secret:
                return fehler("Secret Key fehlt")
            b = "https://fapi.bitunix.com/api/v1/futures/"

            def bx(pfad, parameter):
                nonce, zeit = os.urandom(16).hex(), str(int(time.time() * 1000))
                return senden(b + pfad, {"api-key": key, "nonce": nonce, "timestamp": zeit, "Content-Type": "application/json",
                                         "sign": bitunix_sign(nonce, zeit, key, parameter, secret)})
            t = {"konto": bx("account?marginCoin=USDT", "marginCoinUSDT"), "positionen": bx("position/get_pending_positions", "")}
            for s in range(10):   # 0.136: geschlossene Positionen, 100 je Seite, hoechstens 1.000
                h = t[f"historie{s}"] = bx(f"position/get_history_positions?limit=100&skip={s * 100}", f"limit100skip{s * 100}")
                try:
                    if len(json.loads(h["roh"])["data"]["positionList"]) < 100:
                        break
                except (ValueError, KeyError, TypeError):
                    break
    except Exception as e:
        return fehler(re.sub(r"[^\w .:-]", "", type(e).__name__))
    return json.dumps({"broker": broker, "teile": t})


DATEN_SYM = re.compile(r"[A-Z0-9]{1,10}([.-][A-Z]{1,2})?")


class _KeineUmleitung(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def daten_abruf(dienst: str, art: str, sym: str) -> str:
    """0.122 wie DatenApi.java: eigene Datendienste, NUR LESEN. Feste Adressen, den Schluessel setzt erst der Server ein."""
    import datetime
    def fehler(msg): return json.dumps({"error": {"message": msg}})
    if netz_aus():
        return fehler("Internet ist in der App ausgeschaltet")
    if not DATEN_SYM.fullmatch(sym or ""):
        return fehler("ungueltiges Kuerzel")
    tag = lambda n: (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=n)).strftime("%Y-%m-%d")
    fh, fm = "https://finnhub.io/api/v1/", "https://financialmodelingprep.com/stable/"
    ziele = {("finnhub", "termine"): {"termine": f"{fh}calendar/earnings?from={tag(-30)}&to={tag(120)}&symbol={sym}&token="},
             ("finnhub", "news"): {"news": f"{fh}company-news?symbol={sym}&from={tag(-7)}&to={tag(0)}&token="},
             ("finnhub", "kennzahlen"): {"kennzahlen": f"{fh}stock/metric?symbol={sym}&metric=all&token="},
             ("twelvedata", "kurs"): {"kurs": f"https://api.twelvedata.com/quote?symbol={sym}&apikey="},
             ("fmp", "bilanz"): {"guv": f"{fm}income-statement?symbol={sym}&limit=4&apikey=", "bilanz": f"{fm}balance-sheet-statement?symbol={sym}&limit=1&apikey="},
             ("alphavantage", "kennzahlen"): {"kennzahlen": f"https://www.alphavantage.co/query?function=OVERVIEW&symbol={sym}&apikey="}}.get((dienst, art))
    if not ziele:
        return fehler("unbekannter Dienst")
    key = ((api_schluessel() if schluessel_holen() else {}).get(dienst) or "").strip()
    if not key:
        return fehler("kein Schluessel")
    oeffner, teile = urllib.request.build_opener(_KeineUmleitung), {}
    try:
        for name, u in ziele.items():
            r = urllib.request.Request(u + urllib.parse.quote(key, safe=""), headers={"Accept": "application/json", "User-Agent": "Depot-Kompass"})
            try:
                with oeffner.open(r, timeout=25) as a:
                    st, roh = a.status, a.read(2_000_000)
            except urllib.error.HTTPError as e:
                st, roh = e.code, e.read(100_000)
            teile[name] = {"status": st, "roh": roh.decode("utf-8", "replace").replace(key, "***")}
    except Exception as e:
        return fehler(re.sub(r"[^\w .:-]", "", type(e).__name__))
    return json.dumps({"dienst": dienst, "teile": teile})


def ki_anfrage(anbieter: str, modell: str, koerper: str) -> str:
    """Wie MainActivity.kiAnfrage - Schluessel setzt erst der Server ein."""
    def fehler(msg): return json.dumps({"error": {"message": msg}})
    if netz_aus():
        return fehler("Internet ist in der App ausgeschaltet")
    liste = not koerper
    k = api_schluessel().get(anbieter)
    if k is None and not (liste and anbieter == "openrouter"):
        return fehler("kein Schluessel")
    if modell and not re.fullmatch(r"[A-Za-z0-9._:/-]{1,120}", modell):
        return fehler("ungueltiges Modell")
    if anbieter == "openrouter":
        u = "https://openrouter.ai/api/v1/models" if liste else "https://openrouter.ai/api/v1/chat/completions"
    elif anbieter == "openai":
        u = "https://api.openai.com/v1/models" if liste else "https://api.openai.com/v1/chat/completions"
    elif anbieter == "anthropic":
        u = "https://api.anthropic.com/v1/models?limit=100" if liste else "https://api.anthropic.com/v1/messages"
    elif anbieter == "google":
        if not liste and not re.fullmatch(r"[A-Za-z0-9._-]{1,80}", modell or ""):
            return fehler("ungueltiges Modell")
        u = ("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200" if liste
             else f"https://generativelanguage.googleapis.com/v1beta/models/{modell}:generateContent")
    else:
        return fehler("unbekannter Anbieter")
    kopf = {"Accept": "application/json"}
    if k:
        if anbieter == "anthropic":
            kopf.update({"x-api-key": k, "anthropic-version": "2023-06-01"})
        elif anbieter == "google":
            kopf["x-goog-api-key"] = k
        else:
            kopf["Authorization"] = "Bearer " + k
    if anbieter == "openrouter":
        kopf["X-Title"] = "Depot-Kompass"
    if not liste:
        kopf["Content-Type"] = "application/json"
    try:
        st, t = holen(u, "GET" if liste else "POST", None if liste else koerper.encode(), kopf, timeout=180)
    except Exception as e:
        return fehler(re.sub(r"[^\w .:-]", "", str(e)))
    if st >= 400:
        try:
            return json.dumps({"status": st, "roh": json.loads(t)})
        except Exception:
            return json.dumps({"status": st, "roh": {}})
    return t


# ------------------------------------------------------------ Bruecken-Funktionen (synchron, wie @JavascriptInterface)
def status() -> dict:
    e = einst()
    return {"sperre": pin_aktiv(), "schutz": False, "pin": pin_aktiv(), "netzAus": netz_aus(), "sperreNach": e.get("sperreNach", 60),
            "geraetGesichert": True, "passwort": "sicherung" in (api_schluessel() if schluessel_holen() else {}),
            "ordner": "Datenordner/sicherungen", "letzte": e.get("letzteSicherung", 0), "datei": e.get("letzteDatei", ""), "chart": e.get("letzterChart", ""), "desktop": True}


def jetzt_sichern() -> str:
    pw = api_schluessel().get("sicherung")
    if not pw:
        return "kein Passwort"
    roh = datei_lesen("depot.bin")
    if roh is None:
        return "keine Daten"
    name = "Depot-Kompass-Sicherung-" + datetime.now().strftime("%Y-%m-%d_%H-%M") + ".dksafe"
    inhalt, chart, stand = roh.decode(), chart_stand_holen(), ""
    if chart:
        try:
            d = json.loads(inhalt)
            d["chart"] = chart
            inhalt, stand = json.dumps(d, ensure_ascii=False, separators=(",", ":")), "ja"
        except (ValueError, TypeError):
            pass
    if not stand and einst().get("caAdresse"):
        stand = "nein"
    (DATEN / "sicherungen" / name).write_text(sicherung_verschluesseln(inhalt, pw), encoding="utf-8")
    alte = sorted((DATEN / "sicherungen").glob("*.dksafe"))
    for p in alte[:-BEHALTEN]:
        p.unlink()
    einst_setzen(letzteSicherung=int(time.time() * 1000), letzteDatei=name, letzterChart=stand)
    return "ok:" + name


def pin_versuch(pin):
    """0.87: gemeinsame PIN-Pruefung mit Fehlversuch-Zaehler und Wartezeit -> (Schluessel oder None, Antwort)."""
    with PIN_SPERRE:
        e, jetzt = einst(), time.time()
        if jetzt < e.get("sperreBis", 0):
            return None, f"warten:{int(e['sperreBis'] - jetzt) + 1}"
        try:
            k = pin_oeffnen(pin, e)
        except Exception:
            f = e.get("fehlversuche", 0) + 1
            pause = 30 * (1 << min(f - 5, 6)) if f >= 5 else 0
            einst_setzen(fehlversuche=f, **({"sperreBis": jetzt + pause} if pause else {}))
            return None, (f"warten:{pause}" if pause else f"falsch:{5 - f}")
        neu = pin_huelle(str(pin), k) if e.get("pinKdf") != PIN_KDF else {}   # alte PBKDF2-Huelle umpacken
        einst_setzen(fehlversuche=0, **neu)
        return k, "ok"


def bruecke(name: str, a: list):
    global haupt
    if name == "verbindungLesen":
        e = einst()
        return {"eigenerSchluessel": extern_schluessel(), "caAdresse": e.get("caAdresse", ""), "caSchluesselGesetzt": bool(e.get("caSchluessel")), "abgleich": e.get("caAbgleich", True), "positionen": bool(e.get("caPositionen"))}
    if name == "handyLesen":
        return {"schluessel": handy_schluessel(), "zuletzt": einst().get("handyZuletzt", 0), "staende": len(list((DATEN / "abgleich").glob("*.bin")))}
    if name == "handyNeu":
        return handy_schluessel(True)
    if name == "handyZurueck":
        # letzten Stand vor einem Abgleich zurueckholen; der jetzige wird vorher selbst aufgehoben
        l = sorted((DATEN / "abgleich").glob("*.bin"))
        if not l or schluessel_holen() is None:
            return False
        roh = datei_lesen("abgleich/" + l[-1].name)
        if not roh or not abgleich_sichern("zurueck") or not datei_schreiben("depot.bin", roh):
            return False
        einst_setzen(rev=einst().get("rev", 0) + 1)
        return True
    if name == "verbindungAbgleich":
        return ca_abgleich()
    if name == "verbindungAbgleichSetzen":
        einst_setzen(caAbgleich=bool(a and a[0]))
        return True
    if name == "verbindungPositionenSetzen":
        einst_setzen(caPositionen=bool(a and a[0]))
        positionen_merk["stand"] = None
        return True
    if name == "verbindungNeu":
        k = secrets.token_hex(16)
        einst_setzen(externSchluessel=k)
        return k
    if name == "verbindungTrennen":
        e = einst()
        e.pop("caAdresse", None)
        e.pop("caSchluessel", None)
        EINST.write_text(json.dumps(e), encoding="utf-8")
        return True
    if name in ("verbindungSpeichern", "verbindungTesten"):
        e = einst()
        adr = str(a[0] if a and a[0] is not None else e.get("caAdresse", "")).strip().rstrip("/")
        key = str(a[1] if len(a) > 1 and a[1] else e.get("caSchluessel", "")).strip()
        if adr and not lokale_adresse(adr):
            return {"ok": False, "error": "Adresse nur im eigenen Netz, Beispiel: http://IP-im-Heimnetz:8790"}
        if key and not re.fullmatch(r"[A-Za-z0-9_-]{16,128}", key):
            return {"ok": False, "error": "Schlüssel ungültig"}
        if name == "verbindungSpeichern":
            if adr:
                einst_setzen(caAdresse=adr)
            if key:
                einst_setzen(caSchluessel=key)
        if not (adr and key):
            return {"ok": name == "verbindungSpeichern", "gespeichert": name == "verbindungSpeichern"}
        try:
            i = ca_abruf("info", adr, key)
            beide = name == "verbindungSpeichern" and ca_koppeln(adr, key, str(a[2] if len(a) > 2 else ""))
            return {"ok": True, "version": str(i.get("version", ""))[:40], "gespeichert": name == "verbindungSpeichern", "beide": beide}
        except ValueError as f:
            return {"ok": False, "error": str(f), "gespeichert": name == "verbindungSpeichern"}
    if name == "laden":
        if pin_aktiv() and haupt is None:
            return "\u0000GESPERRT"
        roh = datei_lesen("depot.bin")
        return roh.decode() if roh else ""
    if name == "sichern":
        # Schutz gegen alte Tabs: nur speichern, wenn der Tab den aktuellen Stand kennt (Revision)
        with handy_sperre:                              # nicht gleichzeitig mit dem Handy
            rev = einst().get("rev", 0)
            if len(a) > 1 and a[1] is not None and int(a[1]) != rev:
                return {"veraltet": True}
            if not datei_schreiben("depot.bin", a[0].encode()):
                return False
            einst_setzen(rev=rev + 1)
            return {"rev": rev + 1}
    if name == "revision":
        return einst().get("rev", 0)
    if name == "version":
        return VERSION
    if name == "sicherheitStatus":
        return json.dumps(status())
    if name == "netzSetzen":
        einst_setzen(netzAus=bool(a[0]))
        return True
    if name == "sperreNachSetzen":
        if int(a[0]) in (0, 60, 300, 900, 1800, 3600, 14400):          # 0.134: bis 4 Stunden, wie die Auswahl in der App
            einst_setzen(sperreNach=int(a[0]))
        return True
    if name == "pinSetzen":
        pin = str(a[0])
        if not re.fullmatch(r"\d{6}", pin):
            return False
        alt = schluessel_holen()
        if alt is None:
            return False
        neu = alt if pin_aktiv() else secrets.token_bytes(32)
        huelle = pin_huelle(pin, neu)
        if not pin_aktiv():
            alles_umschluesseln(alt, neu)
            (DATEN / "schluessel.key").unlink(missing_ok=True)
        einst_setzen(**huelle, fehlversuche=0)
        haupt = neu
        return True
    if name == "pinPruefen":
        k, antwort = pin_versuch(a[0])
        if k is not None:
            haupt = k
        return antwort
    if name == "sperreAufheben":
        # 0.87 (Bugliste 2): nur entsperrt und mit derselben Fehlversuch-Bremse wie pinPruefen
        if haupt is None:
            return False
        k, _ = pin_versuch(a[0])
        if k is None:
            return False
        e = einst()
        neu = secrets.token_bytes(32)
        alles_umschluesseln(k, neu)
        f = DATEN / "schluessel.key"
        f.write_bytes(neu)
        os.chmod(f, 0o600)
        e = einst()
        for x in ("pinHuelle", "pinSalz", "pinKdf"):
            e.pop(x, None)
        EINST.write_text(json.dumps(e), encoding="utf-8")
        haupt = neu
        return True
    if name == "allesLoeschen":
        for p in DATEN.iterdir():
            shutil.rmtree(p) if p.is_dir() else p.unlink()
        (DATEN / "originale").mkdir(exist_ok=True)
        (DATEN / "sicherungen").mkdir(exist_ok=True)
        haupt = None
        SITZUNGEN.clear()
        return True
    if name == "schluesselSetzen":
        dienst, wert = str(a[0]), str(a[1] or "").strip()
        if not re.fullmatch(r"[a-z]{2,20}", dienst):
            return False
        m = api_schluessel() if schluessel_holen() else None
        if m is None:
            return False
        if wert:
            m[dienst] = wert
        else:
            m.pop(dienst, None)
        return api_schluessel_setzen(m)
    if name == "schluesselEnde":
        s = (api_schluessel() if schluessel_holen() else {}).get(str(a[0]))
        return "" if not s else (s[-4:] if len(s) > 4 else "****")
    if name == "verschluesseln":
        return sicherung_verschluesseln(a[0], a[1])
    if name == "entschluesseln":
        return sicherung_entschluesseln(a[0], a[1]) or ""
    if name == "exportVerschluesselt":
        pw = api_schluessel().get("sicherung")
        return sicherung_verschluesseln(a[1], pw) if pw else ""
    if name == "chartStandGeben":
        return chart_stand_geben(str(a[0]))
    if name == "jetztSichern":
        return jetzt_sichern()
    if name == "originalAblegen":
        oid = secrets.token_hex(8)
        return oid if datei_schreiben(f"originale/{oid}.bin", unb64(a[0])) else ""
    if name == "originalLesen":
        oid = str(a[0])
        if not re.fullmatch(r"[A-Za-z0-9]{4,40}", oid):
            return ""
        roh = datei_lesen(f"originale/{oid}.bin")
        return b64(roh) if roh else ""
    if name == "originalDa":
        try:
            return json.dumps([i for i in json.loads(a[0]) if (f := dok_datei(i)) and f.is_file()])
        except (ValueError, TypeError):
            return "[]"
    if name == "originalSetzen":
        roh = unb64(a[1])
        return bool(roh and dok_datei(a[0]) and datei_schreiben(f"originale/{a[0]}.bin", roh))
    if name == "originalLoeschen":
        oid = str(a[0])
        if re.fullmatch(r"[A-Za-z0-9]{4,40}", oid):
            (DATEN / "originale" / f"{oid}.bin").unlink(missing_ok=True)
        return True
    if name == "zipExport":
        return "Fehler: Die verschlüsselte ZIP gibt es auf dem Desktop noch nicht – bitte die Sicherung (.dksafe) nutzen."
    if name == "zipLesen":
        return json.dumps({"fehler": "desktop"})
    if name in ("schutzSetzen", "sperrBildschirmBereit", "ordnerWaehlen"):
        return True
    if name == "sperren":
        haupt = None if pin_aktiv() else haupt
        SITZUNGEN.clear()
        return True
    raise KeyError(name)


# ------------------------------------------------------------ HTTP
# Audit 23.11.2026: Im Heimnetz (DK_HOSTS gesetzt) erreicht jedes Geraet im WLAN den Server. Deshalb dort:
#   - ohne App-PIN keine Daten (Hinweisseite statt App),
#   - mit PIN braucht jeder Browser nach richtiger PIN eine eigene Sitzung (Cookie, HttpOnly, SameSite=Strict).
#     Ein anderes Geraet sieht nur die PIN-Abfrage, auch wenn die App gerade auf dem PC entsperrt ist.
# Der Host-Kopf ist dafuer kein Beweis (jeder kann ihn setzen) - darum gilt das fuer ALLE Anfragen, sobald DK_HOSTS gesetzt ist.
HEIMNETZ = bool(os.environ.get("DK_HOSTS", "").strip())
SITZUNGEN = {}                         # Token -> letzte Nutzung (nur im Speicher)
SITZUNG_DAUER = 12 * 3600
OHNE_SITZUNG = {"version", "sicherheitStatus", "revision", "pinPruefen", "laden",   # 0.87: sperren nur mit Sitzung (Bugliste 14)
                "sperrBildschirmBereit", "schutzSetzen"}   # die letzten beiden tun am Desktop nichts (nur true)
MAX_ANFRAGE = 80_000_000               # 50-MB-Datei als Base64 + Rand (vorher 200 MB)
HEIMNETZ_OHNE_PIN = ("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'>"
    "<title>Depot-Kompass</title><body style='font-family:sans-serif;max-width:40em;margin:2em auto;padding:0 1em'>"
    "<h2>Depot-Kompass: Heimnetz nur mit App-PIN</h2>"
    "<p>Im Heimnetz kann jedes Ger&auml;t im WLAN diese Adresse aufrufen. Deshalb zeigt die App hier erst Daten, wenn eine App-PIN gesetzt ist.</p>"
    "<ol><li>In der Datei <code>.env</code> die Zeilen <code>DK_BIND</code> und <code>DK_HOSTS</code> vor&uuml;bergehend mit <code>#</code> auskommentieren.</li>"
    "<li><code>docker compose up -d</code>, dann am PC <code>http://127.0.0.1:8098</code> &ouml;ffnen.</li>"
    "<li>Unter <b>Mehr &rarr; Sicherheit &amp; Sicherung</b> eine App-PIN setzen.</li>"
    "<li><code>#</code> wieder entfernen, <code>docker compose up -d</code>.</li></ol>"
    "<p lang=en><i>Home network access needs an app PIN: comment out DK_BIND and DK_HOSTS in .env, run docker compose up -d, "
    "open http://127.0.0.1:8098 on the PC, set a PIN under More &rarr; Security &amp; backup, then restore .env and run docker compose up -d.</i></p>")


def sitzung_neu() -> str:
    jetzt = time.time()
    for t, z in list(SITZUNGEN.items()):
        if jetzt - z > SITZUNG_DAUER:
            SITZUNGEN.pop(t, None)
    t = secrets.token_urlsafe(32)
    SITZUNGEN[t] = jetzt
    return t


class Anfrage(BaseHTTPRequestHandler):
    server_version = "DepotKompass"

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def senden(self, code, daten: bytes, typ="text/plain; charset=utf-8", keks=None):
        self.send_response(code)
        self.send_header("Content-Type", typ)
        if keks:
            self.send_header("Set-Cookie", f"dk_sitzung={keks}; HttpOnly; SameSite=Strict; Path=/")
        self.send_header("Content-Length", str(len(daten)))
        self.end_headers()
        self.wfile.write(daten)

    def host_ok(self) -> bool:
        h = (self.headers.get("Host") or "").split(":")[0]
        erlaubt = {"127.0.0.1", "localhost"} | {x.strip() for x in os.environ.get("DK_HOSTS", "").split(",") if x.strip()}
        return h in erlaubt                              # gegen DNS-Rebinding (DK_HOSTS = zusaetzliche Heimnetz-IPs)

    def sitzung_ok(self) -> bool:
        try:
            k = http.cookies.SimpleCookie(self.headers.get("Cookie") or "").get("dk_sitzung")
        except Exception:
            return False
        z = SITZUNGEN.get(k.value) if k else None
        if z is None or time.time() - z > SITZUNG_DAUER:
            return False
        SITZUNGEN[k.value] = time.time()
        return True

    def do_GET(self):
        pfad = urllib.parse.urlparse(self.path).path
        if pfad.startswith("/api/extern/"):
            # Chart Analyst 0.2.54: nur mit API-Schluessel (deshalb ohne Host-Pruefung - DNS-Rebinding bringt ohne Schluessel nichts)
            k = self.headers.get("X-Api-Key") or ""
            if not secrets.compare_digest(k.encode(), extern_schluessel().encode()):
                return self.senden(401, b'{"error":"API-Schluessel fehlt oder falsch"}', "application/json")
            if pfad == "/api/extern/info":
                return self.senden(200, json.dumps({"name": "depot-kompass", "version": VERSION, "gesperrt": pin_aktiv() and haupt is None, "lesen": True}).encode(), "application/json")
            if pfad == "/api/extern/positionen":
                try:
                    return self.senden(200, json.dumps(extern_positionen()).encode(), "application/json")
                except Exception as e:
                    print("Fehler Positionen:", type(e).__name__, file=sys.stderr)
                    return self.senden(500, b"")
            if pfad == "/api/extern/symbole":
                try:
                    return self.senden(200, json.dumps(extern_symbole()).encode(), "application/json")
                except Exception as e:
                    print("Fehler extern:", type(e).__name__, file=sys.stderr)
                    return self.senden(500, b"")
            return self.senden(404, b"")
        if not self.host_ok():
            return self.senden(403, b"")
        if pfad == "/":
            if HEIMNETZ and not pin_aktiv():
                return self.senden(200, HEIMNETZ_OHNE_PIN.encode(), "text/html; charset=utf-8")
            html = (ASSETS / "index.html").read_text(encoding="utf-8")
            html = html.replace('<script src="sprache.js"></script>', '<script src="desktop_bruecke.js"></script><script src="sprache.js"></script>', 1)
            return self.senden(200, html.encode(), "text/html; charset=utf-8")
        if pfad == "/desktop_bruecke.js":
            return self.senden(200, (Path(__file__).parent / "desktop_bruecke.js").read_bytes(), "text/javascript; charset=utf-8")
        f = (ASSETS / pfad.lstrip("/")).resolve()
        if not str(f).startswith(str(ASSETS.resolve()) + os.sep) or not f.is_file():
            return self.senden(404, b"")
        typ = {".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml",
               ".html": "text/html; charset=utf-8", ".wasm": "application/wasm"}.get(f.suffix, "application/octet-stream")
        self.senden(200, f.read_bytes(), typ)

    def do_POST(self):
        global zuletzt_aktiv
        if urllib.parse.urlparse(self.path).path == "/api/extern/koppeln":
            # Chart Analyst 0.2.83: traegt sich mit unserem API-Schluessel hier ein. Nur Adressen im eigenen Netz.
            if not secrets.compare_digest((self.headers.get("X-Api-Key") or "").encode(), extern_schluessel().encode()):
                return self.senden(401, b'{"error":"API-Schluessel fehlt oder falsch"}', "application/json")
            n = int(self.headers.get("Content-Length") or 0)
            if not 0 < n <= 2000:
                return self.senden(400, b"")
            try:
                d = json.loads(self.rfile.read(n))
                adr, key = str(d["adresse"]).rstrip("/"), str(d["schluessel"])
            except Exception:
                return self.senden(400, b"")
            if not lokale_adresse(adr) or not re.fullmatch(r"[A-Za-z0-9_-]{16,128}", key):
                return self.senden(400, b'{"error":"Adresse oder Schluessel ungueltig"}', "application/json")
            einst_setzen(caAdresse=adr, caSchluessel=key)
            return self.senden(200, b'{"ok":true}', "application/json")
        if urllib.parse.urlparse(self.path).path == "/api/extern/handy":
            # 0.134: Handy-App. Nur wer den Handy-Schluessel kennt, kann eine gueltige Anfrage bauen.
            try:
                n = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                n = 0
            if not 28 <= n <= HANDY_GRENZE:
                return self.senden(400, b"")
            try:
                a = handy_anfrage(self.rfile.read(n))
            except Exception as e:
                print("Fehler Handy:", type(e).__name__, file=sys.stderr)
                return self.senden(500, b"")
            return self.senden(200, a, "application/octet-stream") if a else self.senden(401, b"")
        if not self.host_ok() or self.headers.get("X-Depot-Kompass") != "1":
            return self.senden(403, b"")
        laenge = int(self.headers.get("Content-Length") or 0)
        if laenge > MAX_ANFRAGE:
            return self.senden(413, b"")
        try:
            a = json.loads(self.rfile.read(laenge) or b"[]")
        except Exception:
            return self.senden(400, b"")
        pfad = urllib.parse.urlparse(self.path).path
        zuletzt_aktiv = time.time()
        name = pfad[len("/api/"):] if pfad.startswith("/api/") else ""
        if HEIMNETZ:
            if not pin_aktiv():
                return self.senden(403, b"")
            if not self.sitzung_ok():
                if name == "laden":
                    return self.senden(200, json.dumps("\u0000GESPERRT").encode(), "application/json")
                if name not in OHNE_SITZUNG:
                    return self.senden(403, b"")
        try:
            if pfad.startswith("/api/netz/"):
                art = pfad[len("/api/netz/"):]
                antwort = broker_abruf(str(a[0])) if art == "brokerAbruf" else daten_abruf(*map(str, a[:3])) if art == "datenAbruf" else json.dumps(ca_alarme(json.loads(a[0]))) if art == "chartAlarme" else json.dumps(ca_bilder(json.loads(a[0]))) if art == "chartBilder" else ki_anfrage(*a) if art == "kiAnfrage" else ki_anfrage("openrouter", "", a[0]) if art == "ki" else netz_abruf(art, a)
                return self.senden(200, antwort.encode())
            if pfad.startswith("/api/"):
                r = bruecke(name, a)
                keks = sitzung_neu() if HEIMNETZ and name == "pinPruefen" and r == "ok" else None
                return self.senden(200, json.dumps(r).encode(), "application/json", keks)
        except KeyError:
            return self.senden(404, b"")
        except Exception as e:
            print("Fehler:", type(e).__name__, file=sys.stderr)
            return self.senden(500, b"")
        self.senden(404, b"")

    def log_message(self, fmt, *args):
        pass        # keine Zugriffs-Protokolle (Datenschutz)


if __name__ == "__main__":
    print(f"Depot-Kompass Desktop: http://127.0.0.1:{PORT}  (Daten: {DATEN})", flush=True)
    ThreadingHTTPServer(("0.0.0.0" if os.environ.get("IM_CONTAINER") else "127.0.0.1", PORT), Anfrage).serve_forever()
