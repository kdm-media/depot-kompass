#!/usr/bin/env bash
# Testlauf Depot-Kompass - vor jeder neuen Version.
#   tests/pruefen.sh            Rechnungen + alle Seiten in 3 Breiten x 2 Schriftgroessen
# Braucht: python3, chromium. Nur erfundene Beispieldaten (tests/beispieldaten).
set -uo pipefail
cd "$(dirname "$0")"
python3 -I sollwerte.py > /dev/null
python3 -I grosstest.py > /dev/null
python3 -I testfaelle.py > /dev/null
python3 -I sollwerte_099.py > /dev/null || { echo "Sollwerte 0.99 fehlgeschlagen"; exit 1; }
python3 -I sollwerte_0100.py > /dev/null || { echo "Sollwerte 0.100 fehlgeschlagen"; exit 1; }
python3 -I sollwerte_gegenpruefung.py || { echo "Sollwerte-Gegenprüfung fehlgeschlagen"; exit 1; }
# Testseite aus der echten index.html bauen (gleiche Skripte, plus testlauf.js)
sed -e 's#href="style.css"#href="../assets/style.css"#' -e 's#src="logo.svg"#src="../assets/logo.svg"#' -e 's#<script src="sprache.js"></script>#<script src="../assets/sprache.js"></script>#' -e 's#<script src="sprache_en.js"></script>#<script src="../assets/sprache_en.js"></script>#' -e 's#<script src="pdflesen.js"></script>#<script src="../assets/pdflesen.js"></script>#' -e 's#<script src="texterkennung.js"></script>#<script src="../assets/texterkennung.js"></script>#' -e 's#<script src="nachkauf.js"></script>#<script src="../assets/nachkauf.js"></script>#' -e 's#<script src="broker.js"></script>#<script src="../assets/broker.js"></script>#' -e 's#<script src="dokumente.js"></script>#<script src="../assets/dokumente.js"></script>#' -e 's#<script src="dienste.js"></script>#<script src="../assets/dienste.js"></script>#' -e 's#<script src="extras.js"></script>#<script src="attrappe.js"></script><script src="../assets/extras.js"></script>#' -e 's#<script src="alarmgleich.js"></script>#<script src="../assets/alarmgleich.js"></script>#' -e 's#<script src="chartbilder.js"></script>#<script src="../assets/chartbilder.js"></script>#' \
    -e 's#<script src="app.js"></script>#<script src="../assets/app.js"></script><script src="testlauf.js"></script>#' ../assets/index.html > testseite.html
PORT=$((20000 + RANDOM % 20000))
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory .. > /dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null; rm -rf "$PROFIL" testseite.html' EXIT
PROFIL=$(mktemp -d)
sleep 0.5
# $2 = virtuelle Zeit in ms (Standard 30 s); jeder Aufruf mit frischem Profil, damit nichts haengen bleibt
titel() { local pr; pr=$(mktemp -d -p "$PROFIL"); timeout 300 chromium --headless=new --disable-gpu --user-data-dir="$pr" --hide-scrollbars --window-size=600,1000 \
          --virtual-time-budget="${2:-30000}" --dump-dom "$1" 2>/dev/null | grep -o "<title>[^<]*" | sed 's#<title>##'; rm -rf "$pr"; }
FEHLER=0
# Rechnungen + Testfaelle enthalten den Haenge-Test (20 s): in ECHTER Zeit, sonst Wettlauf mit der virtuellen Uhr auf langsamer CPU (21.11.)
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=rechnen" --zeit 300 | head -1)
echo "Rechnungen: ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=gross")
echo "Großer Test (750.000 €, 6 Broker, 2 Jahre): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=mehrfach" 90000)
echo "Mehrere Dateien auf einmal (verdrehte Reihenfolge): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=kalender" 240000)
echo "Kalender (25 Monate, jeder Tag, Summen = Python): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=klicken" 240000)
echo "Klick-Test (jeder Knopf jeder Seite): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=klicken&gross=1" 240000)
echo "Klick-Test mit großen Daten: ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=faelle" --zeit 300 | head -1)
echo "10 Testfälle (Excel, Angriff, Überverkauf, 20.000 Zeilen …): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=zertifikat&attrappe=1" 60000)
echo "Zertifikate (Kurs über Onvista per ISIN/WKN, Attrappe ohne Netz): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=boerse&attrappe=1" 90000)
echo "Börsenkurs wie Broker (LS Exchange Geldkurs, Ersatzbörse, Schutz, TR-Turbo, Wächter): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=broker&attrappe=1" 60000)
echo "Broker-Verbindungen (Erkennung, Abgleich Broker gegen App, Schlüssel nie im Stand, Beträge aus): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=suche&attrappe=1" 60000)
echo "Suche (ISIN/WKN über Onvista zur Euro-Notierung, keine Taiwan-Fehltreffer, Krypto ohne Euro-Paar): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=originale&attrappe=1" --zeit 120 | head -1)
echo "Originale + ZIP-Export/-Wiederherstellen (Attrappe): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
# Texterkennung braucht ECHTE Rechenzeit (virtuelle Zeit wartet nicht) -> eigener Steuerer
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=screenshot" --zeit 300 | head -1)
echo "Screenshot-Import (Texterkennung, Export ersetzt Screenshots): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu090" 60000)
echo "0.90 (Aktiensplit, Sparplan, Chartmarken, Fehler-Hinweis, Ad-hoc DE+EN): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0142&attrappe=1" --zeit 120 | head -1)
echo "0.142 (Steuer-Nachweis über alle Depots, Vergleich mit der alten Rechnung): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0141&attrappe=1" --zeit 120 | head -1)
echo "0.141 (Töne rauf/runter, Ansage, Alarme nur im Chart): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0139&attrappe=1" --zeit 120 | head -1)
echo "0.139 (Alarme und Töne auf Handy, Desktop und im Chart gleich): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0137&attrappe=1" --zeit 120 | head -1)
echo "0.137 (offene Position aus dem Bild, Stop oder Liquidation): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0136&attrappe=1" --zeit 120 | head -1)
echo "0.136 (Futures-Konto: Import in einem Schritt, Verlauf, Einzahlung, Direktabruf): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0134&attrappe=1" --zeit 120 | head -1)
echo "0.135 (Handy und Desktop abgleichen, Krypto-ETP, Sperrzeit): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0133&attrappe=1" --zeit 300 | head -1)
echo "0.133 (Futures-Bilder mit Gebühren, Futures-Ansicht – Sollwerte Python): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0132&attrappe=1" --zeit 120 | head -1)
echo "0.132 (Hebel-Trades im Konto, erste Woche, Stückzahl nie als Euro – Sollwerte Python): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0130&attrappe=1" --zeit 120 | head -1)
echo "0.130 (Eingezahlt nur echte Einzahlungen, junge Depots – Sollwerte Python): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(python3 cdp_lauf.py "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0129&attrappe=1" --zeit 120 | head -1)
echo "0.129 (Bitunix-Positionen, ZIP mit CSV, Gewinnkarte – Sollwerte Python): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0127&attrappe=1" 60000)
echo "0.127 (Notiz mit Produkt, Vorschläge beim Tippen, Broker zuerst): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0126&attrappe=1" 60000)
echo "0.126 (Geldkurs, Mini-Future-Basispreis, Gewinn-Kalender): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0125&attrappe=1" 60000)
echo "0.125 (Zertifikate: Basiswert erkannt, Einstieg, Hebel-Verlauf): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0123&attrappe=1" 60000)
echo "0.123/0.124 (starkes Passwort, abgekürzter Basiswert, Kürzel-Suche, KI-Schlüssel unten, Screenshot 2,125, Zeitachse): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0122&attrappe=1" 60000)
echo "0.122 (eigene Datendienste, Finnhub-Uhrzeit, KI-Linien im Chart): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0121&attrappe=1" 60000)
echo "0.121 (Gesamtrisiko, automatische Linien, Doppel-Top/-Boden, Liquidationszonen, Kerzen im Rechner): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0120&attrappe=1" 60000)
echo "0.120 (Quartalszahlen: Haar in der Suppe, Ausblick, Warnung im Bestand): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0118" 60000)
echo "0.118 (Trade als Bild: Angaben, Ausschnitt, Beträge aus; Fehlerprotokoll ohne Bedien-Hinweise): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0115&attrappe=1" 90000)
echo "0.115 (Realisierte Verluste in der Kachel, Max. Drawdown € und % – Sollwerte Python): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0103&attrappe=1" 90000)
echo "0.103 (Prozent zu jedem Betrag: Übersicht, Steuer, G/V-Kalender, Rechner, Notiz-Text, Verstecken): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0102&attrappe=1" 90000)
echo "0.102 (Prüf-Takt 1 Min. bis 24 Std. mit Daten-Hinweis, eigener News-Takt auch unter News, Reihenfolge Mehr, Töne WAV bis 8 MB, Ton in Schleife, Alarm → Chart): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0101&attrappe=1" 90000)
echo "0.101 (Alarm-Einstellungen: Lautstärke, Vibration, eigene Töne, alle Alarme verwalten; Quartalszahlen sind da → direkt ansehen; Watchlist-Import mit Spalten Symbol/Name/Gruppe/Typ): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu0100&attrappe=1" 90000)
echo "0.100 (Kerzen laden robust, US-Kürzel zu ISIN, Gewinn-Kalender, Nasdaq 23/5 Abschnitte + Nachtkurs, Watchlist-Kalender Heatmap/Termine/Insights, KI Point of Interest – echte Daten 07.12.2026, Sollwerte Python): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu099&attrappe=1" 90000)
echo "0.99 (Kerzen 15m/1h/4h/1D in Mein Trade, Nachtsitzung Nasdaq 23/5, Optionsmarkt Nasdaq/Deribit – echte Daten 07.12.2026, Sollwerte Python): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu098&attrappe=1" 60000)
echo "0.98 (Trade-Chart im Gewinn-Kalender: TR-Uhrzeit, 5-Min.-Kerzen + Volumen, ▲/▼, Zeitfenster, ohne Uhrzeit als Linie, Uhrzeit nachtragen, Credits, Steuer ohne Gewähr): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu094&attrappe=1" 60000)
echo "0.94 (Fehlerprotokoll ohne Erfolgsmeldungen, TR-Hebelprodukt mit Basiswert + Hebel, Notiz-Chart zieht nach): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu093" 60000)
echo "0.93 (Mein Trade: Chart, Kauf/Verkauf-Marken, Knock-out, Linien, Alarme, Beträge aus, TR-Daytrading nur aktueller Trade): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=neu092" 60000)
echo "0.92 (TR-Zeichnung/IPO Cash, alter Stand repariert, Kalender gesamt + Tagesdetail): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
R=$(titel "http://127.0.0.1:$PORT/tests/testseite.html?modus=englisch" 120000)
echo "Englisch (jede Seite, kein deutscher Rest): ${R:-keine Antwort}"; [[ "$R" == "TEST OK" ]] || FEHLER=1
[[ -n "${NUR_RECHNEN:-}" ]] && { [[ $FEHLER == 0 ]] && echo "ALLES OK" || echo "FEHLER GEFUNDEN"; exit $FEHLER; }
for g in "360 780" "412 915" "440 960"; do set -- $g
  for z in 100 160; do
    for s in uebersicht positionen "positionen&heat=1" watchlist kalender news notizen "kalender&kal=1" mehr feedback depots ki news sicherheit daten datenschutz sachwerte einstellungen "notizen&rechner=1" "notizen&nachkauf=1" "notizen&rechner3=1&gebuehr=1" "notizen&betrag=1&gebuehr=1" "positionen&bedetail=minus" "positionen&bedetail=plus" "notizen&rechner3=1&dollar=1" "notizen&nachkauf=1&dollar=1" "schluessel&ampel=1" "notizen&plannotiz=1" "uebersicht&dunkel=1" "uebersicht&einzeln=1" "uebersicht&plus=depot" "uebersicht&bearbeiten=1" "uebersicht&stops=1" steuer einstellungen "ki&kichat=1" "ki&ki=1&kireiter=beispiele" "ki&kichat=1&kireiter=verlauf" hinweise alarmeinst "positionen&analysten=1" "uebersicht&teilen=1" "uebersicht&empfang=1" unterstuetzen fehlerprotokoll broker; do
      R=$(titel "http://127.0.0.1:$PORT/tests/rahmen.html?w=$1&h=$2&p=seite%3D${s//&/%26}%26schrift%3D$z")
      if [[ "$R" != "TEST OK" ]]; then echo "  $1px $z% ${s}: ${R:-keine Antwort}"; FEHLER=1; fi
    done
  done
done
# 0.90 (F8): Tablet/Faltgeraet/Fenster und Handy quer - kein Ueberlauf
for g in "1024 768" "1400 900" "915 412" "780 360"; do set -- $g
  for s in uebersicht positionen kalender news notizen mehr buchungen "notizen&rechner=1" "notizen&nachkauf=1" "positionen&bedetail=plus" steuer einstellungen; do
    R=$(titel "http://127.0.0.1:$PORT/tests/rahmen.html?w=$1&h=$2&p=seite%3D${s//&/%26}%26schrift%3D100")
    if [[ "$R" != "TEST OK" ]]; then echo "  $1x$2 ${s}: ${R:-keine Antwort}"; FEHLER=1; fi
  done
done
for s in uebersicht positionen kalender mehr einstellungen ki daten sicherheit "notizen&nachkauf=1" "notizen&rechner3=1&gebuehr=1" "notizen&betrag=1&gebuehr=1" "positionen&bedetail=minus" "positionen&bedetail=plus" "notizen&rechner3=1&dollar=1" "notizen&nachkauf=1&dollar=1" "schluessel&ampel=1" "notizen&plannotiz=1" "ki&kichat=1" "ki&ki=1&kireiter=beispiele" "ki&kichat=1&kireiter=verlauf" hinweise alarmeinst "positionen&analysten=1" "uebersicht&teilen=1" "uebersicht&empfang=1" unterstuetzen broker; do
  R=$(titel "http://127.0.0.1:$PORT/tests/rahmen.html?w=360&h=780&p=seite%3D${s}%26schrift%3D160%26sprache%3Den")
  if [[ "$R" != "TEST OK" ]]; then echo "  Englisch 360px 160% ${s}: ${R:-keine Antwort}"; FEHLER=1; fi
done
[[ $FEHLER == 0 ]] && echo "ALLES OK" || echo "FEHLER GEFUNDEN"
exit $FEHLER
