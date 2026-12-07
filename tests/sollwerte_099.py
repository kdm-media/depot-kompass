#!/usr/bin/env python3
"""Sollwerte 0.99 aus ECHTEN Marktdaten (tests/beispieldaten/echt_20261207, abgerufen 07.12.2026, Quelle siehe QUELLE.md).
Rechnet unabhaengig von der App (Decimal, zoneinfo) und schreibt tests/beispieldaten/echt_20261207/sollwerte.json.
Aufruf: python3 -I tests/sollwerte_099.py"""
import json
import re
import sys
from datetime import datetime, timezone
from decimal import Decimal as D
from pathlib import Path
from zoneinfo import ZoneInfo

ORDNER = Path(__file__).resolve().parent / "beispieldaten" / "echt_20261207"
HEUTE = "2026-12-07"
NY = ZoneInfo("America/New_York")
MONATE = {m: i + 1 for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july", "august",
                                          "september", "october", "november", "december"])}
KURZ = {m.upper()[:3]: i for m, i in MONATE.items()}


def zahl(v):
    s = re.sub(r"[$,\s]", "", str(v if v is not None else ""))
    try:
        return D(s)
    except Exception:
        return None


def mitte(bid, ask, last):
    if bid and ask and bid > 0 and ask > 0:
        return (bid + ask) / 2
    return last if last and last > 0 else None


def auswerten(liste, spot):
    oiC = sum(o["oi"] for o in liste if o["call"])
    oiP = sum(o["oi"] for o in liste if not o["call"])
    volC = sum(o["vol"] for o in liste if o["call"])
    volP = sum(o["vol"] for o in liste if not o["call"])
    daten = sorted({o["datum"] for o in liste})
    naechst = next((d for d in daten if d > HEUTE), None)
    v = [o for o in liste if o["datum"] == naechst]
    ks = sorted({o["strike"] for o in v})
    mp, best = None, None
    for K in ks:
        z = sum(o["oi"] * max(D(0), (K - o["strike"]) if o["call"] else (o["strike"] - K)) for o in v)
        if best is None or z < best:
            best, mp = z, K
    atm = None
    for K in ks:
        if atm is None or abs(K - spot) < abs(atm - spot):
            atm = K
    c = next((o for o in v if o["call"] and o["strike"] == atm), None)
    p = next((o for o in v if not o["call"] and o["strike"] == atm), None)
    move = c["mitte"] + p["mitte"] if c and p and c["mitte"] and p["mitte"] else None
    je = {}
    for o in liste:
        e = je.setdefault(o["strike"], [o["strike"], D(0), D(0)])
        e[1 if o["call"] else 2] += o["oi"]
    top = lambda k: [[str(e[0]), str(e[k])] for e in sorted([e for e in je.values() if e[k] > 0], key=lambda e: (-e[k], e[0]))[:3]]
    return {"spot": str(spot), "oiC": str(oiC), "oiP": str(oiP), "volC": str(volC), "volP": str(volP),
            "verfaelle": len(daten), "naechst": naechst, "maxPain": str(mp), "atm": str(atm),
            "move": str(move) if move is not None else None,
            "movePct": str((move / spot * 100).quantize(D("0.0001"))) if move is not None else None,
            "topC": top(1), "topP": top(2)}


def nasdaq():
    j = json.loads((ORDNER / "nasdaq_NVDA_kette.json").read_text())
    rows = j["data"]["table"]["rows"]
    spot = zahl(re.search(r"\$\s*([\d,.]+)", j["data"]["lastTrade"]).group(1))
    datum, liste = None, []
    for r in rows:
        if r.get("expirygroup"):
            m = re.match(r"([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})", r["expirygroup"])
            datum = f"{m.group(3)}-{MONATE[m.group(1).lower()]:02d}-{int(m.group(2)):02d}"
            continue
        k = zahl(r.get("strike"))
        if not datum or not k or k <= 0:
            continue
        for s, call in (("c", True), ("p", False)):
            liste.append({"datum": datum, "strike": k, "call": call, "oi": zahl(r.get(s + "_Openinterest")) or D(0),
                          "vol": zahl(r.get(s + "_Volume")) or D(0),
                          "mitte": mitte(zahl(r.get(s + "_Bid")), zahl(r.get(s + "_Ask")), zahl(r.get(s + "_Last")))})
    return auswerten(liste, spot)


def deribit():
    res = json.loads((ORDNER / "deribit_BTC_optionen.json").read_text())["result"]
    spot = next(D(str(o["estimated_delivery_price"])) for o in res if o.get("estimated_delivery_price", 0) > 0)
    liste = []
    for o in res:
        m = re.match(r"^[A-Z]+-(\d{1,2})([A-Z]{3})(\d{2})-(\d+(?:d\d+)?)-([CP])$", o["instrument_name"])
        if not m:
            continue
        datum = f"20{m.group(3)}-{KURZ[m.group(2)]:02d}-{int(m.group(1)):02d}"
        mk = D(str(o["mark_price"])) if o.get("mark_price") else None
        liste.append({"datum": datum, "strike": D(m.group(4).replace("d", ".")), "call": m.group(5) == "C",
                      "oi": D(str(o.get("open_interest") or 0)), "vol": D(str(o.get("volume") or 0)),
                      "mitte": mk * spot if mk and mk > 0 else None})
    return auswerten(liste, spot)


def nacht():
    """Nasdaq-Minuten (x = NY-Wanduhr als UTC) -> echte UTC, nur 21:00-04:00 NY, 15-Min.-Kerzen."""
    ch = json.loads((ORDNER / "nasdaq_NVDA_chart.json").read_text())["data"]["chart"]
    k = {}
    for p in ch:
        wand = datetime.fromtimestamp(p["x"] / 1000, timezone.utc).replace(tzinfo=None)
        echt = wand.replace(tzinfo=NY).astimezone(timezone.utc)
        if not (wand.hour >= 21 or wand.hour < 4):   # 0.100: 20-21 Uhr NY = Pause
            continue
        t = int(echt.timestamp())
        start = t // 900 * 900
        v = D(str(p["y"]))
        if start not in k:
            k[start] = [start, v, v, v, v]
        else:
            e = k[start]
            e[2], e[3], e[4] = max(e[2], v), min(e[3], v), v
    liste = [k[s] for s in sorted(k)]
    return {"anzahl": len(liste), "erste": [liste[0][0]] + [str(x) for x in liste[0][1:]],
            "letzte": [liste[-1][0]] + [str(x) for x in liste[-1][1:]],
            "ersteUTC": datetime.fromtimestamp(liste[0][0], timezone.utc).strftime("%Y-%m-%dT%H:%M")}


def vier_std():
    """Yahoo-Stundenkerzen -> 4-Std.-Kerzen, Grenzen nach Boersenzeit (meta.gmtoffset)."""
    r = json.loads((ORDNER / "yahoo_NVDA_60m_5d.json").read_text())["chart"]["result"][0]
    off = int(r["meta"]["gmtoffset"])
    q = r["indicators"]["quote"][0]
    k = []
    for n, t in enumerate(r["timestamp"]):
        werte = [q["open"][n], q["high"][n], q["low"][n], q["close"][n]]
        if any(w is None or w <= 0 for w in werte):
            continue
        o, h, l, c = (D(str(w)) for w in werte)
        vol = q["volume"][n]
        start = (t + off) // 14400 * 14400 - off
        if k and k[-1][0] == start:
            e = k[-1]
            e[2], e[3], e[4] = max(e[2], h), min(e[3], l), c
            if vol is not None:
                e[5] = (e[5] or 0) + vol
        else:
            k.append([start, o, h, l, c, vol])
    letzte = k[-1]
    return {"gmtoffset": off, "anzahl": len(k), "letzte": [letzte[0]] + [str(x) for x in letzte[1:5]] + [letzte[5]]}


if __name__ == "__main__":
    if not (ORDNER / "nasdaq_NVDA_kette.json").exists():
        print("echte Marktdaten nur lokal - übersprungen")
        sys.exit(0)
    erg = {"heute": HEUTE, "nasdaq": nasdaq(), "deribit": deribit(), "nacht": nacht(), "vier": vier_std()}
    (ORDNER / "sollwerte.json").write_text(json.dumps(erg, indent=1, ensure_ascii=False))
    json.dump(erg, sys.stdout, indent=1, ensure_ascii=False)
    print()
