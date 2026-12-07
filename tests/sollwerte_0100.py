#!/usr/bin/env python3
"""Sollwerte 0.100 aus ECHTEN Marktdaten (tests/beispieldaten/echt_20261207b + echt_20261207, abgerufen 07.12.2026, Quelle siehe QUELLE.md).
Rechnet unabhaengig von der App (Decimal, zoneinfo) und schreibt tests/beispieldaten/echt_20261207b/sollwerte.json.
Aufruf: python3 -I tests/sollwerte_0100.py"""
import json
import re
import sys
from datetime import datetime, timezone
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path
from zoneinfo import ZoneInfo

HIER = Path(__file__).resolve().parent / "beispieldaten"
ORDNER, ALT = HIER / "echt_20261207b", HIER / "echt_20261207"
NY, BERLIN = ZoneInfo("America/New_York"), ZoneInfo("Europe/Berlin")
US_BOERSEN = {"NMS", "NGM", "NCM", "NYQ", "ASE", "PCX", "BTS", "NAS", "NYS"}


def rund4(x):
    return D(str(x)).quantize(D("0.0001"), rounding=ROUND_HALF_UP)


def tag_utc(t):
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d")


def vortag(datei):
    """Kurs (4 Stellen) und Vortagesschluss = letzter Schluss VOR dem Tag von regularMarketTime (4 Stellen), Waehrung EUR."""
    r = json.loads((ORDNER / datei).read_text())["chart"]["result"][0]
    m, zu = r["meta"], r["indicators"]["quote"][0]["close"]
    tag = tag_utc(m["regularMarketTime"])
    vor = [c for t, c in zip(r["timestamp"], zu) if c and c > 0 and tag_utc(t) < tag][-1]
    kurs, vt = rund4(m["regularMarketPrice"]), rund4(vor)
    return {"kurs": str(kurs), "vortag": str(vt), "pct": str(((kurs / vt - 1) * 100).quantize(D("0.000001")))}


def us_symbol():
    q = json.loads((ORDNER / "yahoo_suche_US67066G1040.json").read_text())["quotes"]
    t = next(x for x in q if x.get("exchange") in US_BOERSEN and x.get("quoteType") in ("EQUITY", "ETF")
             and re.match(r"^[A-Z]{1,5}(-[A-Z])?$", x.get("symbol", "")))
    return t["symbol"]


def zahl(s):
    return D(re.sub(r"[$,\s]", "", s))


def nacht():
    """Letzter Nacht-Minutenkurs (21-4 Uhr NY) und Veraenderung zum letzten Schluss (lastSalePrice - netChange)."""
    d = json.loads((ALT / "nasdaq_NVDA_chart.json").read_text())["data"]
    m = []
    for p in d["chart"]:
        wand = datetime.fromtimestamp(p["x"] / 1000, timezone.utc).replace(tzinfo=None)
        if wand.hour >= 21 or wand.hour < 4:
            m.append((int(wand.replace(tzinfo=NY).timestamp()), D(str(p["y"]))))
    zeit, kurs = m[-1]
    schluss = zahl(d["lastSalePrice"]) - zahl(d["netChange"])
    return {"zeit": zeit, "kurs": str(kurs), "schluss": str(schluss), "pct": str(((kurs / schluss - 1) * 100).quantize(D("0.000001")))}


def abschnitt(utc):
    """Wie usAbschnitt() der App, unabhaengig mit zoneinfo gerechnet."""
    w = utc.astimezone(NY)
    mi, tag = w.hour * 60 + w.minute, (w.weekday() + 1) % 7   # 0 = Sonntag wie JS getUTCDay
    art = "nacht" if mi < 240 else "vor" if mi < 570 else "regulaer" if mi < 960 else "nach" if mi < 1200 else "pause" if mi < 1260 else "nacht"
    if tag == 6 or (tag == 5 and mi >= 1200) or (tag == 0 and mi < 1260):
        art = "zu"
    return art


FAELLE = ["2026-12-07T05:36:00Z", "2026-12-07T15:00:00Z", "2026-12-07T14:00:00Z", "2026-12-07T22:30:00Z", "2026-12-08T01:30:00Z",
          "2026-12-08T02:30:00Z", "2026-12-07T01:30:00Z", "2026-12-05T12:00:00Z", "2026-12-04T23:00:00Z", "2026-12-04T02:00:00Z",
          "2026-07-01T13:00:00Z", "2026-07-01T19:59:00Z"]


def ortszeiten():
    """Abschnitte am 07.12.2026 in Berliner Zeit (HH:MM)."""
    aus = []
    for a, b in [(240, 570), (570, 960), (960, 1200), (1200, 1260), (1260, 1680)]:
        f = lambda mi: datetime(2026, 12, 7, (mi % 1440) // 60, mi % 60, tzinfo=NY).astimezone(BERLIN).strftime("%H:%M")
        aus.append([f(a), f(b)])
    return aus


if __name__ == "__main__":
    if not (ORDNER / "yahoo_NVDDE_5d.json").exists() or not (ALT / "nasdaq_NVDA_chart.json").exists():
        print("echte Marktdaten nur lokal - übersprungen")
        sys.exit(0)
    erg = {"nvd": vortag("yahoo_NVDDE_5d.json"), "tl0": vortag("yahoo_TL0DE_5d.json"), "us": us_symbol(), "nacht": nacht(),
           "abschnitte": {f: abschnitt(datetime.fromisoformat(f.replace("Z", "+00:00"))) for f in FAELLE}, "ortszeit": ortszeiten()}
    (ORDNER / "sollwerte.json").write_text(json.dumps(erg, indent=1, ensure_ascii=False))
    json.dump(erg, sys.stdout, indent=1, ensure_ascii=False)
    print()
