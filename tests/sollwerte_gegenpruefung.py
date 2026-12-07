"""Gegenprüfung der festen Sollwerte in testlauf.js mit Python (Decimal) – Auftrag 06.12.2026 „alles auf Python“.
Jeder Wert wird hier unabhängig aus der Formel gerechnet und
  1. mit dem erwarteten Wert verglichen (Toleranz wie im Test),
  2. geprüft, dass genau diese Zahl (so geschrieben) in testlauf.js steht.
Bricht mit Rückgabe 1 ab, wenn etwas nicht passt. Aufruf: python3 -I sollwerte_gegenpruefung.py
"""
import sys
from decimal import Decimal as D, getcontext
from pathlib import Path

getcontext().prec = 40
TEST = (Path(__file__).parent / "testlauf.js").read_text(encoding="utf-8")
fehler, n = [], 0


def soll(name, wert, literal, tol="1e-6"):
    """wert = Python-Ergebnis, literal = Zahl wie in testlauf.js geschrieben."""
    global n
    n += 1
    if abs(D(wert) - D(literal)) > D(tol):
        fehler.append(f"{name}: Python {wert} ≠ Test {literal}")
    if literal not in TEST:
        fehler.append(f"{name}: Zahl {literal} steht nicht (mehr) in testlauf.js")


# Hebel-Knock-out mit Wartungsmarge m und Gebühr f je Seite: long E·(1−1/H+f)/(1−m−f), short E·(1+1/H−f)/(1+m+f)
ko_long = lambda E, H, m, f: D(E) * (1 - 1 / D(H) + D(f)) / (1 - D(m) - D(f))
ko_short = lambda E, H, m, f: D(E) * (1 + 1 / D(H) - D(f)) / (1 + D(m) + D(f))
m, f = D("0.025"), D("0.0005")
soll("KO long 10x MM 2,5 % Gebühr 0,05 %", ko_long(100, 10, m, f), "92.4063622")
soll("KO-Abstand long", ko_long(100, 10, m, f) - 100, "-7.5936378")
soll("KO short 10x", ko_short(100, 10, m, f), "107.2159922")
soll("KO-Abstand short", ko_short(100, 10, m, f) - 100, "7.2159922")
soll("KO MM 2,5 % ohne Gebühr", ko_long(100, 10, m, 0), "92.3076923")
soll("KO 5x long", ko_long(100, 5, m, f), "82.1446896")
soll("KO Hyperliquid 10x (0,045 %)", ko_long(100, 10, m, D("0.00045")), "92.3964907")
# 5x long, Stop 90 / Ziel 120, Gebühr auf Ein- und Ausstieg, bezogen auf den Einsatz (Margin)
v = lambda S: (D(S) / 100 - 1) * 5 * 100 - 5 * f * (1 + D(S) / 100) * 100
soll("5x Verlust am Stop 90", v(90), "-50.475")
soll("5x Gewinn am Ziel 120", v(120), "99.45")
# Break-even-Hinweis: nach −35 % braucht es +53,846 %
n += 1
if (D(100) / D("0.65") - 100).quantize(D("0.01")) != D("53.85"): fehler.append("Anstieg nach −35 % ≠ 53,85")
if "+53,85 %" not in TEST: fehler.append("Break-even: „+53,85 %“ steht nicht in testlauf.js")
# Backtest Stop aus Max.-Verlust (Zertifikat, Verlust = Kursabstand · Hebel · Einsatz)
soll("BTC 42.000 / 5x / 50 € → Stop", D(42000) * (1 - D(50) / 500 / 5), "41160")
soll("BTC Knock-out 5x", D(42000) * (1 - D(1) / 5), "33600")
soll("BTC 75 € → Stop", D(42000) * (1 - D(75) / 500 / 5), "40740")
soll("Stop 40.000 → Verlust €", -(D(42000) - 40000) / 42000 * 5 * 500, "-119.047619", "1e-5")
soll("Short 4x → Stop", D(100) * (1 + D(100) / 1000 / 4), "102.5")
# Optionsschein/Zertifikat mit Basispreis, Bezugsverhältnis, Spread und Ordergebühr
bv = (D("8.42") - D("0.005")) / (42000 - 33600)
soll("Bezugsverhältnis aus Preis 8,42 (Mitte)", bv, "0.0010017857142857", "1e-15")
stueck = int(D(500) / D("8.42"))
soll("Stückzahl", stueck, "59", "0")
soll("Kosten (2 × 1 € + 59 × 0,01)", 2 * D(1) + stueck * D("0.01"), "2.59")
S4 = 33600 + (D("8.42") + D("0.005") - (D(50) - 2) / stueck) / bv
soll("Stop mit Kosten", S4, "41197.873047524")
# Mini-Future: Preis (100−80)·0,1 = 2 → 500 Stück; 100 € Verlust = 0,20 je Stück = 2 Punkte
soll("Mini-Future Stop", D(100) - D(100) / 500 / D("0.1"), "98")
soll("Mini-Future KO-Abstand (KO 85)", ((85 - D(80)) * D("0.1") / 2 - 1) * 100, "-75")
# Finanzierung 5 % p. a., 73 Tage → Basispreis 80,8; Stop bei Produktwert 1,8
basis = 80 * (1 + D("0.05") * 73 / 365)
soll("Basispreis nach Finanzierung", basis, "80.8")
soll("Stop mit Finanzierung", basis + D("1.8") / D("0.1"), "98.8")
# Perp Kraken 10x, Einsatz 200, Max. 20 €, Gebühr 0,05 % je Seite: (100−S)·20 + f·(2000 + 20·S) = 20
soll("Perp Kraken 10x Stop", (1980 + 2000 * f) / (20 - 20 * f), "99.09954977488744", "1e-9")
# Tranchen 250 € zu 100 und 250 € zu 80, Kurs 90
st = D(250) / 100 + D(250) / 80
soll("Tranchen Stück", st, "5.625")
soll("Tranchen Ø-Preis", D(500) / st, "88.8888889", "1e-6")
soll("Tranchen Gewinn €", st * 90 - 500, "6.25")
soll("Tranchen Gewinn %", (st * 90 / 500 - 1) * 100, "1.25")
# Fibonacci: Hoch 119,5, Tief 81,5 → 61,8 %-Marke
soll("Fibonacci 61,8 %", D("119.5") - D("0.618") * (D("119.5") - D("81.5")), "96.016", "1e-9")

if fehler:
    print("SOLLWERTE FALSCH:\n  " + "\n  ".join(fehler))
    sys.exit(1)
print(f"Sollwerte-Gegenprüfung: {n} Werte mit Python bestätigt")
