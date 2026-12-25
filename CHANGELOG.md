# Änderungen – Depot-Kompass

Alle Versionen sind **Alpha** (Testphase). Neueste oben.

## 0.142 – 25.12.2026 – Steuer-Nachweis über alle Depots
- 📄 Steuer-Nachweis über alle eigenen Depots: jeder Verkauf einzeln mit Kauftag, Verkaufstag, Haltedauer, Erlös, Kosten und Ergebnis. Zum Drucken oder als Liste, unter Mehr → Steuer-Übersicht. Fehlt ein Kaufbeleg oder ist etwas vielleicht doppelt eingelesen, steht es direkt in der Zeile.

## 0.141 – 25.12.2026 – Töne, die hörbar steigen oder fallen
- ⬆⬇ Hören, ob es steigt oder fällt: Zehn neue Töne gehen deutlich nach oben oder nach unten. Ohne eigene Wahl steigt der Ton, wenn der Kurs steigt, und fällt, wenn er fällt. Dazu kommt eine Wah-Wah-Gitarre.
- 🗣 Ansage nach dem Ton: Auf Wunsch sagt eine Stimme zum Beispiel „Bitcoin steigt“. Sie liegt fertig in der App, nichts geht ins Internet. Einschalten kannst du sie in den Alarm-Einstellungen.
- 🔔 Alarme „Bruch + Retest“ aus dem Chart Analyst stehen jetzt auch in der Alarm-Liste. Ändern kannst du sie im Chart.
- 🖼 Bilder aus dem Chart Analyst: Zeichne am PC Linien und Zonen ein und lege das Bild mit 📱 in die App. Hier steht es beim passenden Wert und unter Notizen, auch auf dem Handy.

## 0.140 – 25.12.2026 – Alarme und Töne auf allen Geräten gleich
- 🔔 Alarme überall gleich: Ein Alarm gilt auf dem Handy, in der Desktop-App und im verbundenen Chart Analyst. Änderst oder löschst du ihn auf einem Gerät, ziehen die anderen nach. Zonen, „Bewegung in %“ und Euro-Alarme auf Coins bleiben in der App.
- 🎵 Eigener Ton je Ereignis: Kurs steigt, Kurs fällt, Take-Profit und Stop-Loss klingen verschieden. Du wählst sie einmal in den Alarm-Einstellungen, danach gelten sie auf allen verbundenen Geräten. Dazu kommen sieben neue Töne.

## 0.138 – 24.12.2026 – Offene Positionen aus Bildern, Stop oder Liquidation
- 📸 Offene Futures-Position aus einem Bild: Menge, Einstieg, Hebel, Liquidation und offenes Ergebnis merkt sich die App mit dem Zustand „offen“. Ein neues Bild ersetzt das alte. Liest du später den geschlossenen Trade ein, verschwindet die Zeile von selbst.
- 🛑 Stop oder Liquidation: Im Hebel-Rechner zeigt eine Tabelle je Einsatz, was der Stop kostet, was bei einer Liquidation weg ist und was beim Stop übrig bleibt. Dazu siehst du, ab welchem Hebel die Liquidation vor dem Stop kommt.
- 📊 Indizes in Punkten: Nasdaq 100, S&P 500 und andere Indizes stehen in der Watchlist jetzt in Punkten statt in Euro. Bestehende Alarme gelten unverändert weiter.
- 📋 Geschlossene Hebel-Trades zeigen in der Liste jetzt auch Einstieg und Ausstieg.

## 0.136 – 24.12.2026 – Futures-Konto, Dokumente, Bilder in Notizen
- 📐 Knock-out bei Index-Produkten richtig: Bei Namen wie „Long 24.047,7378 Pt.“ nahm die App die 100 aus „Nasdaq 100“ als Schwelle und zeigte Hebel 1,00×. Jetzt stimmen Knock-out, Hebel und Break-even wieder.
- 🧪 Übungs-Trades aus dem Chart Analyst: Den CSV-Export aus dem Übungskonto kannst du importieren. Er bekommt ein eigenes Depot mit Verlauf, Gebühren und Trefferquote und zählt nicht zum Vermögen.
- 📓 Trading-Tagebuch: Bei Futures und bei jedem verbundenen Broker siehst du Trefferquote, Trades je Tag und zu jedem Trade Einstieg, Ausstieg und Uhrzeit. Die Trefferquote im Kalender zählt jetzt Trades statt Tage.
- 📥 Bitunix-Import in einem Schritt: Ein Knopf rechnet in Euro um und übernimmt die Trades. Vorher stand dort „0 übernehmen“, wenn man das Umrechnen übersehen hat, und das Depot blieb leer.
- 📈 Futures-Depot mit Verlauf: Die Übersicht zeigt jetzt eine Kurve nach jedem geschlossenen Trade, den größten Rückgang (Drawdown), Ø Gewinn und Ø Verlust, das Verhältnis von Gewinnen zu Verlusten und die längste Verlustserie.
- 💶 Einzahlung nachtragen: Trag einmal ein, wie viel du eingezahlt hast – in Euro, USDT oder USDC. Dann siehst du auch Kontostand und Prozent.
- 🔄 Direkt von Bitunix holen (nur lesen): Mit einem Lese-Schlüssel holt die App auf Knopfdruck offene Positionen und neue geschlossene Trades. Schon Gebuchtes zählt nicht doppelt, auch wenn es aus einer Datei kam.
- 📅 Tageswerte im Kalender: Ein reines Futures-Depot öffnet den Kalender gleich mit Gewinn und Verlust je Tag.
- 📁 Dokumente: Unter Mehr legst du Steuerbescheinigungen, Kontoauszüge und Verträge ab, geordnet nach Jahr und Art. Alles bleibt auf deinen Geräten, Handy und Desktop gleichen sich im eigenen WLAN ab. Gelöschtes liegt 30 Tage im Papierkorb.
- 📝 Bilder in die Notizen: Nach „Als Bild teilen“ speicherst du das Bild mit einem Tipp auch als Notiz. Am Desktop fügst du Bilder mit Strg+V ein.

## 0.135 – 24.12.2026 – Handy und Desktop verbinden
- 🔗 Handy und Desktop verbinden: Unter Mehr → „Mit Desktop verbinden“ haben Handy und Desktop-App dieselben Depots, Buchungen, Alarme, Notizen und dieselbe Watchlist. Das geht nur im eigenen WLAN, verschlüsselt und ohne Konto. Hast du auf beiden Geräten etwas geändert, fragt die App, welcher Stand gilt. Der andere wird vorher aufgehoben.
- 💾 Eine Sicherung für App und Chart: Ist die Desktop-App mit dem Chart Analyst verbunden, enthält ihre Sicherung auch Zeichnungen, Indikatoren und Übungskonten aus dem Chart.
- 📈 Offene Bitunix-Positionen im Chart (nur am Desktop, ab Werk aus): Unter Mehr → Verbindungen schaltest du ein, dass der verbundene Chart Analyst Einstieg, Menge, Hebel und Liquidation deiner offenen Futures zeigt. Nur lesen, der Schlüssel bleibt in der App.
- ⏱️ App-Sperre nach deiner Wahl: Die PIN kann jetzt auch erst nach 30 Minuten, 1 Stunde oder 4 Stunden wieder abgefragt werden.
- 🪙 Krypto-ETPs in der Watchlist: Börsengehandelte Krypto-Produkte werden nicht mehr mit dem Coin selbst verwechselt. Vorhandene Einträge korrigiert die App von allein.

## 0.133 – 23.12.2026 – Futures-Depot und Bilder mit Gebühren
- ⚖️ Futures-Depot richtig dargestellt: Ein Depot nur mit Hebel-Trades zeigt jetzt das Ergebnis nach Gebühren, das Ergebnis davor, die Gebühren mit Funding und die Trefferquote. Darunter stehen alle geschlossenen Trades einzeln. Kacheln, die dort immer 0 waren, sind weg.
- 🖼️ Futures-Bilder einlesen: Aus einem Bild geschlossener Positionen liest die App Menge, Einstieg, Ausstieg, Gebühren und Funding. Gebucht wird nur, wenn die Zahlen zusammenpassen – sonst sagt sie dir, was fehlt. Kommt später die vollständige Datei, ersetzt sie die Bilder.
- 🧾 Steuer-Übersicht und Prozente: Hebel-Trades haben jetzt eine eigene Zeile und zählen nicht mehr zu „ETF, ETC, Fonds“. Prozentwerte ohne sinnvollen Bezug zeigt die App bei Hebel-Trades nicht mehr an.
- 🎤 Kalender: Für eigene Termine gibt es jetzt auch „Investorentag“ und „Analystentag“.

## 0.132 – 23.12.2026 – Hebel-Trades richtig dargestellt
- 🧮 Hebel-Trades richtig dargestellt: Im Konto steht jetzt das Ergebnis deiner Hebel-Trades. Die kumulierte Summe aller Trades zählt nicht mehr als „Gekauft“ und „Verkauft“, denn das ist kein eingezahltes Geld.
- 📈 Wertentwicklung bei neuen Konten mit Hebel-Trades: Gewinne und Verluste aus der ersten Woche nach der Einzahlung zählen jetzt mit. Vorher konnte dort trotz Verlust ein Plus stehen.
- 🛡️ Unbekannte Dateien: Stückzahlen wie „0.005 XAUT“ schlägt die App beim Zuordnen nicht mehr als Geldbetrag vor. Wählst du so eine Spalte trotzdem, sagt sie dir das.

## 0.131 – 23.12.2026 – Bitunix verbinden (nur lesen)
- 🔌 Bitunix verbinden (nur lesen): Unter Mehr → Broker-Verbindungen zeigt die App auf Knopfdruck deine offenen Futures-Positionen bei Bitunix – mit Menge, Hebel, Einstieg, Liquidation und offenem Ergebnis – und dein Guthaben in USDT. Nimm dafür einen Schlüssel nur zum Lesen, ohne Handel und Auszahlung. Die App bucht daraus nichts, geschlossene Positionen kommen weiter über den Import.

## 0.130 – 23.12.2026 – Eingezahlt statt eingesetzt
- 💶 Eingezahlt statt eingesetzt: Die Übersicht zeigt jetzt nur noch Geld, das du wirklich eingezahlt hast. Vorher rechnete die App ohne gebuchte Einzahlungen Käufe minus Verkäufe – dadurch konnte ein Verlust wie eingesetztes Geld aussehen. Ist keine Einzahlung gebucht, steht dort ein Strich.
- 📉 Gewinn bei jungen Depots: In den ersten drei Wochen stand bei einem Konto mit gebuchten Einzahlungen „Gewinn 0 €“, auch wenn es Verluste gab. Jetzt zählt die Einzahlung als Start. Gewinn in % bezieht sich auf das Eingezahlte, wenn es vollständig gebucht ist.

## 0.129 – 23.12.2026 – Bitunix-Import
- 📥 Bitunix-Import: Lies deine geschlossenen Hebel-Trades von Bitunix ein. Nimm dort den Export „Futures Positions History“, die ZIP-Datei geht direkt. Je Position zählt das Ergebnis nach allen Gebühren und Funding, am Tag des Schließens und in Euro umgerechnet. Doppelte Zeilen der Datei zählen nur einmal.
- 🖼️ Bitunix-Gewinnkarte: Fügst du das Bild einer Position ein, liest die App Coin, Richtung, Hebel und Ergebnis. Eingebucht wird daraus nichts, denn die Stückzahl fehlt auf der Karte – die App sagt dir, welchen Export du brauchst.
- 📦 ZIP mit CSV: Liegen in einer ZIP-Datei CSV-Dateien, liest die App sie jetzt direkt ein. Vorher musstest du sie erst entpacken.

## 0.128 – 22.12.2026 – Verbindung zum Chart Analyst (Desktop)
- 🔗 Verbindung zum Chart Analyst (nur am Desktop): Unter Mehr → Verbindungen verbindest du die App mit dem Depot-Kompass Chart Analyst – mit einem eigenen API-Schlüssel und nur im eigenen Netz. Der Chart Analyst sieht nur Name, Ticker, ISIN und Art deiner Werte, keine Stückzahlen und keine Beträge. Ist die App gesperrt, bekommt er nichts.
- 📈 Im Chart öffnen (nur am Desktop): Auf der Detailseite eines Werts öffnet ein Knopf den Wert direkt im Chart Analyst.

## 0.127 – 17.12.2026 – Schneller suchen, Notizen mit Produkt
- 📝 Notiz mit Produkt: Beim Anlegen einer Notiz wählst du jetzt, zu welchem Produkt sie gehört – aus deinen Depots, deiner Watchlist oder über die Suche. Das geht auch nachträglich bei vorhandenen Notizen.
- 🔎 Vorschläge beim Tippen: Im Hebel-Rechner, in der Watchlist und bei Notizen erscheinen passende Werte schon nach zwei Buchstaben. Auf „Suchen“ musst du dafür nicht mehr tippen.
- 🏦 Erst der Broker, dann seine Produkte: Im Hebel-Rechner stehen die Angebote jetzt unter ihrem Broker, zum Beispiel Kraken mit Perp und Spot. Die Zertifikate-Suche nennt den gewählten Broker über den Treffern.
- 🎯 Take-Profit auf der richtigen Seite: Wechselst du zwischen Long und Short, wandern Take-Profit und Stop-Loss jetzt mit. Bei Long liegt der Take-Profit über dem Einstieg, bei Short darunter. Passt ein Wert nicht, sagt die App das und zeichnet ihn nicht als Gewinn ein.
- 🎯 Hebel-Rechner genauer: Für Hyperliquid (HYPE) und SUI nimmt die App jetzt die Wartungsmarge des Coins, auch wenn der Kursverlauf fehlt. Bei Perps steht dabei, dass Funding nicht eingerechnet ist.

## 0.126 – 16.12.2026 – Hebelprodukte mit richtigem Kurs und Hebel
- 📈 Hebelprodukte mit aktuellem Geldkurs: Gewinn und Verlust rechnet die App jetzt mit dem Kurs, zu dem du verkaufen könntest – wie dein Broker. Bisher konnte ein alter Kurs oder dein eigener Kaufpreis stehen bleiben, dann stand dort nur die Gebühr als Minus. Fehlt ein Kurs, steht das jetzt da. Das Trade-Bild zeigt Kurs und Uhrzeit.
- 🎚️ Mini-Futures richtig gerechnet: Die Zahl im Namen ist die Knock-out-Schwelle, nicht der Basispreis. Hebel, Einstieg und Break-even rechnet die App jetzt mit dem echten Basispreis.
- 📅 Gewinn-Kalender erklärt den Tag: Beim Antippen siehst du getrennt, was der Kurs und was die Gebühren ausmachen. Hast du am selben Tag etwas gekauft, steht dabei, dass der Kauf erst mit dem Verkauf zählt.

## 0.125 – 16.12.2026 – Zertifikate mit Chart, Einstieg und Hebel-Verlauf
- 🎯 Zertifikate mit Chart: Bei Knock-outs und Turbos zeigt „📍 Mein Trade“ jetzt zuverlässig den Chart des Basiswerts. Bisher blieb er bei manchen Produkten leer (zum Beispiel auf Anthropic, NVIDIA oder SpaceX), weil die App den Basiswert nicht erkannte. Fehlende Angaben holt sie jetzt selbst nach, auch bei einem falschen Kürzel.
- 📍 Dein Einstieg im Basiswert: Eine Linie zeigt, wo der Basiswert beim Kauf stand – gerechnet aus deinem Kaufpreis und dem Basispreis. Liegt der Knock-out weit weg, steht er als Schild am Rand, damit die Kerzen groß bleiben.
- 🎚️ Hebel-Verlauf: Unter dem Chart siehst du, wie sich der Hebel seit deinem Einstieg verändert hat – auch im geteilten Bild.

## 0.124 – 16.12.2026 – Zahlen richtig einlesen, Sicherungen besser geschützt
- 📸 Bestand aus dem Screenshot: Stückzahlen mit genau drei Stellen hinter dem Komma (zum Beispiel 2,125) las die App als 2125 – daraus wurden riesige Gewinne. Das ist behoben. Falsch eingelesene Krypto-Bestände korrigiert die App beim Öffnen selbst und vermerkt das in der Buchung.
- 🔢 Zahlen mit Komma und Punkt: Dieselbe Prüfung gilt jetzt für alle Wege – Screenshots, CSV-Dateien und Kraken-PDFs, egal von welchem Broker. Ob Komma oder Punkt das Dezimalzeichen ist, erkennt die App an der ganzen Datei. Weicht ein Wert trotzdem um das Tausendfache ab, warnt sie dich.
- 🔑 Eigene Datendienste finden jetzt auch Hebelprodukte mit abgekürztem Namen: Bei manchen Trade-Republic-Produkten (zum Beispiel auf SpaceX) kannte die App das Börsenkürzel des Basiswerts nicht. Deshalb kamen trotz gültiger Schlüssel keine Daten und kein Chart.
- 🔎 Kürzel selbst suchen: Fehlt das Börsenkürzel, suchst du es direkt in der Karte „🔑 Eigene Datendienste“ und tippst den passenden Wert an. Das geht auch bei europäischen Aktien, die zusätzlich in den USA gehandelt werden.
- 🖼️ Trade-Bild aufgeräumt: Der unklare Zusatz „eigene Marken“ unten ist weg, und die Datumsangaben unter dem Chart laufen nicht mehr ineinander.
- 🔑 API-Schlüssel neu sortiert: Die Schlüssel für Kurse und Daten stehen oben. Die KI ist freiwillig – sie steht unten zum Ausklappen, dort wählst du deinen Anbieter.
- 🔐 Sicherungen besser geschützt: Die App erzeugt auf Wunsch ein starkes Passwort mit 32 zufälligen Zeichen. Neue Passwörter brauchen mindestens 20 Zeichen, und das Durchprobieren von Passwörtern dauert bei neuen Sicherungen dreimal so lange. Die Verschlüsselung (AES-256) gilt nach heutigem Stand auch gegen Quantencomputer als sicher. Alte Sicherungen lassen sich weiter öffnen.

## 0.122 – 16.12.2026 – Eigene Datendienste, KI zeichnet im Chart
- 🔑 Eigene Datendienste: Mit einem kostenlosen Schlüssel von Finnhub, Twelve Data, Financial Modeling Prep oder Alpha Vantage holst du dir bei US-Werten zusätzliche Angaben – Quartalszahlen-Termin, Schlagzeilen, Kennzahlen, Umsatz, Gewinn und Schulden. Die Links zum Schlüssel stehen unter ⚙️ → API-Schlüssel. Geladen wird nur auf Knopfdruck, gesendet wird nur das Börsenkürzel.
- ⏰ Vorbörslich oder nachbörslich: Mit einem Finnhub-Schlüssel steht beim Quartalszahlen-Termin statt „Uhrzeit offen“, ob die Zahlen vor oder nach dem Handel kommen – wenn der Dienst es weiß.
- 🤖 KI zeichnet im Chart: Bei „📍 Mein Trade“ kann deine KI wichtige Kursmarken als gestrichelte Linien einzeichnen, mit kurzer Begründung. Mit + übernimmst du eine Marke als eigene Linie. Gesendet werden nur Kürzel und Kerzen – keine Stückzahl, keine Beträge. Nur wenn du die KI eingeschaltet hast.

## 0.121 – 16.12.2026 – Gesamtrisiko, automatische Linien, Liquidationszonen
- 🛑 Gesamtrisiko in der Übersicht: Was verlierst du, wenn alle deine Stops greifen – in Euro und in % vom Depotwert. Dazu je Position, welche Hebelprodukte keinen Stop haben und wie viel Geld ganz ohne Stop im Depot liegt. Den Stop setzt du wie bisher bei „📍 Mein Trade“.
- 📐 Linien und Muster im Chart: Unterstützung, Widerstand, Doppel-Top und Doppel-Boden zeichnet die App automatisch ein – bei „📍 Mein Trade“, im Hebel-Rechner und in Notizen. Mit einem Tipp auf „Linien & Muster“ blendest du sie aus. Nur aus den gezeigten Kerzen gerechnet, keine Prognose.
- 💥 Liquidationszonen im Hebel-Rechner: Bei Perps zeigt eine Tabelle, bei welchem Kurs Long und Short je Hebel liquidiert werden. Auf Wunsch auch als Linien im Chart.
- 🕯️ Kerzen 15m, 1h, 4h und 1D jetzt auch im Hebel-Rechner und in Notizen mit Chart.
- 🎚️ Hebel bis 200× bei Bitunix: Der Regler im Hebel-Rechner geht bei Bitunix jetzt bis zum Höchsthebel des Coins – BTC und ETH bis 200×, SOL und XRP bis 100×. Gerechnet wird mit der Wartungsmarge des Coins, z. B. 0,3 % bei BTC.

## 0.120 – 16.12.2026 – Quartalszahlen: Haar in der Suppe, Ausblick, Warnung
- 📊 Quartalszahlen mit „Haar in der Suppe“: Nach den Zahlen zeigt die Karte im Kalender sofort, was nicht gut war – Erwartung verfehlt, Umsatz oder Gewinn unter Vorjahr, negativer freier Cashflow, gesenkte Schätzungen. Darunter der Ausblick der Analysten für die nächsten Quartale und Geschäftsjahre.
- ⏰ Warnung vor Quartalszahlen: Meldet ein Wert aus deinem Bestand in den nächsten 7 Tagen Zahlen, steht das oben auf der Übersicht. Hebelprodukte stehen zuerst – mit dem Abstand zum Knock-out.

## 0.119 – 15.12.2026 – Trade als Bild mit allen Angaben, Fehlerprotokoll
- 📷 Trade als Bild teilen: Das Bild zeigt jetzt Gewinn/Verlust in %, Ø Einstand und Break-even mit Währung, Preisachse, Datum am Kauf- und Verkaufspfeil, die letzten Käufe und Verkäufe mit Kurs, Hoch und Tief, Zeitraum, Kerzenart, Stand und Quelle. Stückzahlen und Beträge stehen nicht drin, und „Beträge aus“ gilt auch im Bild.
- 🐞 Fehlerprotokoll: Beim Einschalten eines Alarms erscheint kein Fehler mehr, solange Android noch nach der Erlaubnis fragt. Auch beim Einlesen von Screenshots steht kein falscher Fehler (DK-99) mehr im Protokoll. Hinweise wie „Die PINs sind nicht gleich“ zählen nicht mehr als technischer Fehler.

## 0.117 – 14.12.2026 – Bestands-Screenshot importierbar
- 📸 Screenshot einer Bestandsübersicht importierbar – für alle Broker und Depot-Arten (Kraken, Scalable, Trade Republic, comdirect, Smartbroker+, Bitvavo …), offline per Texterkennung: Die App liest je Wert Stückzahl, Wert und Kaufkurs, Einstand oder Gewinn/Verlust, rechnet daraus den Einstand und übernimmt das Euro-Guthaben. Übernommen werden nur Werte, die noch nicht im Depot sind.

## 0.115 – 13.12.2026 – Realisierte Verluste, Max. Drawdown, Realisiert in % auf den Einstand
- 📉 Realisierte Verluste sind jetzt sichtbar: Die Kachel „Realisiert“ zeigt unter dem Ergebnis die Summe aller Verlust-Verkäufe – in Euro und in % auf den Einstand.
- 📊 Neu unter dem Wertverlauf: „Max. Drawdown“ – der größte Rückgang im gewählten Zeitraum, in Euro und in %. Ein- und Auszahlungen sind herausgerechnet.
- 📊 Realisiert zeigt jetzt „% auf den Einstand“ – wie die Dividenden, damit beide Prozentzahlen vergleichbar sind. Bisher stand dort die Rendite auf den verkauften Einstand, die bei viel Daytrading winzig ausfiel.

## 0.113 – 13.12.2026 – „Was ist neu“ nur mit den großen Punkten
- ✨ „Was ist neu“ aufgeräumt: Nach einem Update zeigt diese Karte nur noch die großen Punkte der neuen Version – alle Details stehen auf der Webseite unter „Änderungen“.

## 0.112 – 13.12.2026 – Charts Kerzen/Linie, Hyperliquid je Coin, Dollar-Alarme, Bild als Notiz, Wochenend-Korrektur
- 🕯️ Charts: Kerzen oder Linie frei wählbar – die Wahl gilt für alle Kurs-Charts und bleibt gemerkt. Die Linie gibt es jetzt in jedem Takt (15m, 1h, 4h, 1D), auch 1J und 5J zeigen Kerzen (gebündelt zu Wochen bzw. 4 Wochen). Geladene Kurse frischen sich beim Anzeigen selbst auf (Intraday nach 2 Minuten, Tageskurse nach 15 Minuten), mit „Stand hh:mm“ unter dem Chart.
- 🎯 Hyperliquid je Coin: Der Hebel-Rechner nimmt die Wartungsmarge des Coins (halbe Anfangsmarge beim höchsten Hebel) – BTC bis 40× (1,25 %), ETH 25× (2 %), SOL und XRP 20× (2,5 %), HYPE und viele andere 10× (5 %), Stand 13.12.2026. Bisher galten für alle 2,5 %.
- 💵 Alarme wahlweise in Euro oder US-Dollar: Bei „Kurs unter/über“, Zone und Stufen-Alarm wählst du die Währung der Marken. Ein Dollar-Alarm wird am Dollar-Kurs geprüft (Euro-Kurs × EUR/USD vom letzten Aktualisieren) – angezeigt werden $, der Euro-Betrag und der Abstand in %. Gilt auch für die Benachrichtigung im Hintergrund.
- 📅 Wochenend-Korrektur: Die Meldung „±x % seit dem letzten Schlusskurs“ kommt nur noch einmal je Handelstag – nicht mehr am Samstag und Sonntag erneut mit derselben Freitags-Bewegung.
- 🖼️ Bild als Notiz: Ein Chart-Bild (z. B. mit eingezeichnetem Doppeltop, Einstieg, Take-Profit und Knock-out) über „Teilen“ → Depot-Kompass schicken und „Als Notiz speichern“ wählen – oder in einer Notiz „Bild anhängen“. Das Bild wird verkleinert gespeichert, kommt mit in die Sicherung und lässt sich wieder teilen. Order-Screenshots lassen sich wie bisher auslesen.
- 📤 Dollar-Alarme lassen sich als Text teilen und einfügen („unter 54 $“).

## 0.110 – 12.12.2026 – Alarme nach Depot getrennt, Passwort-Kopieren robust
- 🔑 Sicherung einlesen: Leerzeichen oder ein Zeilenumbruch, die beim Kopieren des Passworts mitrutschen, stören nicht mehr.
- 🏷️ Eine Position ohne Wertpapier-Namen zeigt nicht mehr eine leere Zeile, sondern „Wertpapier ohne Namen“.
- 🔔 Alarme sind jetzt nach Herkunft getrennt: je Depot und Watchlist ein eigener Block, und jeder Alarm trägt sein Depot bzw. „Watchlist“ als Marke.
- 🛠️ Sicherung hinzufügen: Alarme der neuen Depots kommen jetzt immer mit – auch wenn dieselbe Sicherung ein zweites Mal eingelesen wird (das zweite Depot heißt dann „… (Sicherung 12.12.) 2“). Basiswert-Alarme zeigen aufs neue Depot.

## 0.109 – 12.12.2026 – Sicherung einlesen ohne Datenverlust
- 🗂️ Eine komplette Sicherung (.dksafe) überschreibt nichts mehr von selbst: Standard ist jetzt **„Hinzufügen“** – die Depots aus der Sicherung kommen als neue Depots dazu (Name mit „Sicherung“ und Datum), Watchlist, Alarme, Notizen und Sachwerte werden ergänzt. „Alles ersetzen“ gibt es nur noch auf ausdrücklichen Wunsch, z. B. beim Umzug auf ein neues Handy.
- 📲 .dksafe direkt aus Telegram, Signal oder der Dateien-App öffnen: auf die Datei tippen („Öffnen mit“) oder „Teilen“ → Depot-Kompass.
- 📖 Unter Import steht jetzt ein eigener Abschnitt „Sicherung einlesen“ mit allen Schritten. Hinweis: Gefragt ist das Sicherungs-Passwort (mindestens 14 Zeichen), nicht die 6-stellige App-PIN.

## 0.108 – 12.12.2026 – Stufen-Alarm: schrittweise bis zum Einstieg
- 🔔 Neue Alarm-Art „Stufen-Alarm“: Er meldet sich ab einem Startkurs und dann bei jeder Stufe näher an deinem Zielkurs – erst in groben Schritten (z. B. alle 0,5 %), ab einem zweiten Kurs in feinen Schritten (z. B. alle 0,1 %).
- 🎯 Beispiel: Ziel 100, Start 103, grob 0,5 % bis 101, danach 0,1 % → Meldungen bei 103 · 102,50 · 102 · 101,50 · 101 · 100,90 … 100,10 · 100. Funktioniert von oben und von unten.
- 🔕 Zwischenstufen klingeln einmal, das Ziel wie ein normaler Alarm. Gemeldet wird nur eine neue, nähere Stufe – kein Mehrfach-Melden, wenn der Kurs um eine Stufe zittert. Läuft der Kurs über den Start hinaus zurück, ist der Alarm wieder scharf. Im Formular siehst du vorher alle Stufen.
- 📤 Stufen-Alarme lassen sich wie alle Alarme als Text teilen und einfügen.

## 0.106 – 12.12.2026 – Earnings mit Uhrzeit
- 🕘 Kalender: Bei Quartalszahlen steht jetzt, ob sie vorbörslich, während der Börsenzeit oder nachbörslich kommen – mit Uhrzeit in deutscher Zeit (MEZ/MESZ) und New-York-Zeit.
- 📞 Wenn bekannt, steht auch die Uhrzeit der Telefonkonferenz (Call) dabei; geschätzte Termine sind als „Termin geschätzt“ markiert.
- ℹ️ Die Uhrzeit kommt beim nächsten Aktualisieren der Kurse dazu.

## 0.104 – 12.12.2026 – Aufgeräumtes Paket, Sicherheits-Prüfung beim Bau
- 🧹 Kleinere App-Datei: Alte interne Sicherungskopien sind nicht mehr im App-Paket.
- 🔒 Jede neue Version wird vor der Veröffentlichung automatisch auf private Daten geprüft.
- ✅ Alles aus 0.103 bleibt: Prozente zu jedem Betrag, stocknear als Haupt-Quelle.

## 0.103 – 11.12.2026 – Prozente zu jedem Betrag, stocknear als Haupt-Quelle
- 📊 Prozente überall: Zu jedem Betrag steht jetzt auch, wie viel Prozent das ist – in der Übersicht, im Konto, in Kalender und Gewinn-Kalender, bei der Steuer, auf der Detailseite und in allen Rechnern und Notizen (z. B. Nachkauf, Gewinnmitnahme, Tranchen, Hebel).
- 🔢 Gut zu wissen: Bei „Zahlen verstecken“ werden die Prozente wie bisher mit versteckt.
- ⭐ Nützliche Webseiten: stocknear steht jetzt ganz oben als Haupt-Quelle für US-Aktien und Fonds.

## 0.102 – 10.12.2026 – Prüfen ab 1 Minute, eigener News-Takt, WAV-Töne, Teilen aus Signal, „Mehr“ neu sortiert
- ⏱️ Benachrichtigungen: Kurse und Alarme jetzt auf Wunsch alle 1, 5, 15, 30 oder 45 Minuten prüfen (bisher frühestens stündlich). Bei 1 und 5 Minuten zeigt die App einen Hinweis zu Datenvolumen und Akku.
- 📰 Schlagzeilen haben einen eigenen Takt – direkt unter News einstellbar. Sie brauchen viel mehr Daten als Kurse.
- 🎵 Eigene Alarm-Töne: neben MP3 auch WAV, M4A, OGG – bis 8 MB.
- 📤 Teilen aus Signal und anderen Apps: Depot-Kompass taucht jetzt bei allen Dateien in der Teilen-Liste auf.
- 🔁 Alarm-Ton in Schleife: Kurze Töne (z. B. 1 Sekunde Sirene) wiederholen sich, bis du „Alarm aus“ drückst, die Meldung wegwischst oder öffnest – höchstens 5 Minuten. Abschaltbar in den Alarm-Einstellungen.
- 📈 Alarm antippen öffnet direkt den Chart des Werts und holt die aktuellen Kurse.
- 🗂️ „Mehr“ neu sortiert: oben Depots, Buchungen, Steuer, Sachwerte, Benachrichtigungen, API-Schlüssel, Broker – unten Fehler melden und Credits.

## 0.101 – 09.12.2026 – Alarm-Einstellungen mit eigenen Tönen, Quartalszahlen direkt ansehen, Watchlist-Import
- 🔔 Alarm-Einstellungen in den Einstellungen: Lautstärke, Vibration (aus, leicht, normal, stark), Standard-Ton und eigene Töne – „🎵 MP3 hinzufügen“ (bis zu 5, je höchstens 2 MB, bleiben nur auf dem Handy). Dort stehen auch alle Alarme: an/aus, bearbeiten, löschen, neu.
- 📊 Quartalszahlen sind da: Die Benachrichtigung öffnet die Zahlen direkt (Ergebnis je Aktie gegen Erwartung, Umsatz, Gewinn). In der Übersicht steht ein Hinweis für Werte im Bestand, deren Zahlen in den letzten Tagen kamen.
- 📥 Watchlist-Import: Tabellen mit Spalten wie „Symbol;Name;Gruppe;Typ“ kommen jetzt vollständig an – mit Ticker, Name und Art (Aktie, ETF, Krypto, Rohstoff). Vorher wurde bei solchen Dateien nur der erste Wert übernommen.

## 0.100 – 07.12.2026 – Watchlist-Kalender mit Heatmap, KI „Point of Interest“, Nasdaq 23/5, Fehlerbehebungen
- 🛠️ „📍 Mein Trade“: Der Wechsel von Linie auf Kerzen klappt jetzt auch, wenn das Laden einmal scheitert (z. B. kurz kein Netz) – mit Hinweis und „🔄 Neu laden“. Fehlt an einzelnen Tagen ein Eröffnungskurs, bleiben es trotzdem Kerzen.
- 🇺🇸 Aktien aus einem ISIN-Import (z. B. Trade Republic, NVIDIA als NVD.DE) bekommen Optionsmarkt und Nachtsitzung jetzt auch: Die App sucht einmal das US-Kürzel (NVDA) und rechnet Nachtkurse in Euro um.
- 🌃 Nasdaq 23/5 richtig: Nachtsitzung 21–4 Uhr New York (bei uns 3–10 Uhr), 20–21 Uhr ist Pause. „Nasdaq jetzt“ zeigt den laufenden Abschnitt und die Zeiten bei uns. Bei Hebelprodukten zeigt die Box nachts den letzten Nasdaq-Nachtkurs statt „kein Kurs“.
- 📅 Neuer Watchlist-Kalender: Heatmap mit gleich großen Kacheln (grün/rot nach Tagesverlauf, aktueller Kurs und % zum Vortag, nachts 🌃 Nachtkurs), Monatskalender mit Quartalszahlen, Ex-Dividende und Zahltag und Insights je Wert (nächste Zahlen, letzte Überraschung, Analysten-Kursziel, KGV).
- 🔎 KI-Frage „Point of Interest“: Was steht gerade im Fokus? Aus Schlagzeilen, Watchlist und Terminen schlägt die KI Werte und Themen zum Recherchieren vor – mit Quelle und Risiken, ohne Kaufempfehlung.
- 🗓️ Gewinn-Kalender: „Bester Tag“ nur noch bei einem Gewinntag; die Tageszahl auf farbigen Feldern ist besser lesbar.

## 0.99 – 07.12.2026 – Kerzen 15m/1h/4h/1D, Nachtsitzung Nasdaq, Optionsmarkt
- 🕯️ „📍 Mein Trade“ mit Kerzen: auf der Detailseite jeder Position 15m, 1h, 4h oder 1D wählen – mit Volumen, vor- und nachbörslich, bei vielen Kerzen zum Wischen. 4-Stunden-Kerzen baut die App aus Stundenkerzen. Die Linie bleibt wählbar.
- 🌙 Nasdaq handelt jetzt fast rund um die Uhr (23/5, Nachtsitzung 21–4 Uhr New Yorker Zeit). Bei US-Aktien zeigen 15m, 1h und 4h die Nachtsitzung als hohle Kerzen (Nasdaq-Minutenkurse, ohne Volumen). Jede einmal geladene Nacht merkt sich die App.
- 🎲 Optionsmarkt im Detail von US-Aktien, US-ETFs, BTC und ETH (bei Turbos und Knock-outs der Basiswert): Calls gegen Puts nach offenen Kontrakten, Put/Call-Verhältnis, Max Pain, erwartete Bewegung bis zum nächsten Verfall und die Basispreise mit den meisten Calls und Puts – öffentliche Daten von Nasdaq bzw. Deribit, nur auf Knopfdruck.

## 0.98 – 06.12.2026 – Trade-Chart im Gewinn-Kalender, Credits neu geordnet
- 📈 Gewinn-Kalender: Tag antippen → bei jedem Verkauf „📈 Chart“ zeigt den ganzen Trade mit ▲ Einstieg und ▼ Ausstieg, Kerzen und Volumen. Mit Uhrzeit (Trade-Republic-Export) 1 Stunde davor bis 1 Stunde danach in 5-Minuten-Kerzen, Zeitfenster wählbar. Schon importierte Trades bekommen die Uhrzeit beim nächsten Einlesen des Exports.
- 💜 Credits neu geordnet: Team, Inspiration, Nützliche Webseiten, Fremde Bausteine & Daten, Unterstützen.
- 🧾 Steuer-Übersicht: deutlich als ungefähre Übersicht ohne Gewähr gekennzeichnet.

## 0.97 – 06.12.2026 – Kleine Aufräumarbeit im Code
- 🧹 Kleine Aufräumarbeit im Code, sonst wie 0.96.

## 0.96 – 06.12.2026 – Nützliche Webseiten für die Recherche
- 🔎 Neu: „Nützliche Webseiten“ für die eigene Recherche – Heatmaps, Fear & Greed, Kurse, Termine, Kennzahlen, ETFs und Pflichtmeldungen. Zu finden unter Mehr, in den Einstellungen und bei den Credits.
- ⭐ Shoutout an stocknest.app: Aktien vergleichen, DCF-Bewertung und Screener – kostenlos, ohne Anmeldung.

## 0.95 – 05.12.2026 – Fehlerbehebung: Basiswert und Hebel bei allen Hebelprodukten
- 🎯 Hebelprodukte zeigen den Basiswert jetzt auch, wenn Trade Republic ihn nicht mitliefert – dann aus dem Onvista-Namen (z. B. „Space Exploration Technologies Long 48,85 $“), in Liste, Heatmap und Detailseite. Turbos, die als „Zertifikat“ ankamen, heißen jetzt richtig „Knock-out“.
- 📐 Detailseite eines Hebelprodukts: „Hebel beim Kauf“ (mit Kauftag) und „Hebel heute“ stehen oben bei den Kennzahlen. Kennt Onvista das Bezugsverhältnis nicht, wird es aus Preis und Abstand ermittelt (mit * markiert).
- ✎ Unter „Angaben zum Produkt“ lässt sich der Name des Basiswerts von Hand eintragen (z. B. „SpaceX“) – er geht dann allem anderen vor.

## 0.94 – 05.12.2026 – Fehlerbehebung: Hebelprodukte mit Basiswert und Kaufhebel, Notiz-Charts aktuell
- 🎯 Hebelprodukte von Trade Republic zeigen jetzt den Basiswert im Namen (z. B. „NVIDIA Long 105,5 $“) und den Hebel beim Kauf – genau berechnet aus Knock-out, Bezugsverhältnis (Onvista), deinem Einstand und dem Devisenkurs am Kauftag. Daneben steht der Hebel heute.
- 🔄 Notizen: „Kurse aktualisieren“ zieht gespeicherte Rechnungen und Notiz-Charts mit – aktueller Kurs und die Kerzen des gewählten Zeitraums mit Hoch und Tief. Fehlt bei der Kursquelle ein Tag, wird er aus den Stundenkursen ergänzt (z. B. der Bitcoin-Rutsch am 04.12.).
- 🐞 Fehlerprotokoll: „Bild gespeichert“ ist keine Fehlermeldung mehr (wurde als DK-99 gezählt).

## 0.93 – 04.12.2026 – Positions-Chart „Mein Trade“: Einstieg, Knock-out, eigene Ausstiegspunkte
- 📍 Positions-Chart „Mein Trade“ in jeder Position: Kurse ab dem Einstieg des aktuellen Trades (Daytrading: alte, geschlossene Runden zählen nicht), ▲ Kauf und ▼ Verkauf genau am Tag, Ø-Einstand und Break-even als Linie, Hoch/Tief im Zeitraum.
- 🎯 Hebelprodukte (z. B. Turbo auf NVIDIA): Chart des Basiswerts mit Knock-out-Schwelle und Break-even.
- 👆 In den Chart tippen setzt eigene Ausstiegspunkte (Ziel, Teilverkauf, Stop) – mit Gewinn/Verlust bei diesem Kurs und Chance : Risiko. Speichern als Alarm (auch im Hintergrund, beim Zertifikat auf den Basiswert) und teilen als Bild oder Text.

## 0.92 – 04.12.2026 – Fehlerbehebung: Guthaben nach IPO-Zeichnung, Kalender gesamt
- 💶 Trade-Republic-Import: Aktien aus einer Zeichnung (IPO) werden jetzt richtig gebucht – die Vorauszahlung und die Rückerstattung sind keine Aus- und Einzahlung mehr, sondern der Kauf selbst. Dadurch stimmt das Guthaben (vorher doppelt abgezogen). Schon importierte Zeichnungen werden beim Öffnen automatisch repariert.
- 🎯 Gewinn-Kalender: Trefferquote, Gewinn- und Verlusttage auch über den ganzen Verlauf („ges.“), nicht nur im Monat.
- 👆 Gewinn-Kalender: Tag antippen zeigt, welcher Verkauf ihn ausmacht (Stück, Kurs, Einstand, Kosten). Offene Käufe – z. B. ein laufendes Zertifikat – zählen erst, wenn sie verkauft sind.

## 0.91 – 03.12.2026 – Sicherheits-Update / Hotfix: Kurse wie beim Broker
- 🛡️ Sicherheits-Update / Hotfix: Kurse kommen jetzt von der Börse deines Brokers – Standard LS Exchange (Trade Republic, Handel bis 23 Uhr), Geldkurs wie beim Broker. Bisher kamen sie über Yahoo von Xetra oder Frankfurt, dadurch lag „seit Kauf“ teils mehrere Prozentpunkte daneben (im Test bis 4,5). Andere Börse wählbar unter Import → Aus dem Internet laden (gettex, Tradegate, Xetra oder Yahoo wie bisher).
- 🔔 Alarme im Hintergrund prüfen mit demselben Börsenkurs wie die App – Kurs-Marken, Zonen und %-Alarme lösen nicht mehr an einem anderen Kurs aus.
- 🎯 Trade-Republic-Import: Turbos und Knock-outs (z. B. „Long 105,5 $“) werden als Hebelprodukt erkannt und bekommen den Geldkurs des Emittenten – schon importierte werden beim nächsten Aktualisieren umgestellt.
- ℹ️ Im Detail einer Position steht jetzt, woher der Kurs kommt (Börse, Geld-/letzter Kurs, Uhrzeit).
- 🔊 Alarme mit eigenem Ton: Neben dem Ton je Wert kann jetzt jeder einzelne Alarm einen eigenen Ton bekommen (z. B. Stop anders als Ziel). Werte ohne Yahoo-Ticker, aber mit ISIN (Kurs von der Börse) prüft jetzt auch der Hintergrund – mit Ton.
- 🔌 Broker-Verbindungen (nur lesen) für Trading 212, Kraken, Binance, Bitpanda und Alpaca: Schlüssel einfügen – die App erkennt am Aufbau, von welchem Broker er ist, und zeigt, was er liefert. Auf Knopfdruck werden Stückzahlen und Guthaben beim Broker mit der App abgeglichen. Kein Handel, keine Auszahlung, es wird nichts gebucht.

## 0.90 – 01.12.2026 – Sparpläne, Aktiensplit, Chartmarken, Tablet
- 🎯 Gekaufte Hebelprodukte (Knock-out, Turbo, Mini-Future): Kurs ist jetzt der Geldkurs des Emittenten (Onvista), dazu Hebel, Knock-out mit Abstand, Basiswert, Bezugsverhältnis und rechnerischer Wert. Break-even mit Gebühren als Kurs des Basiswerts und nötige Bewegung in %. Vor- und nachbörslich: Zertifikat rechnerisch, G/V und ob der Break-even schon erreicht ist. Alle Angaben von Hand korrigierbar.
- ⚡ Ad-hoc auf Englisch: Steht die App auf Englisch, sucht sie Ad-hoc-Meldungen zusätzlich in englischen Quellen – dieselbe Meldung kommt trotzdem nur einmal.
- ✂️ Aktiensplit als Buchungsart: Verhältnis eingeben (z. B. 4:1 oder 1:10) – die Stückzahl wird am Split-Tag umgerechnet, der Einstand bleibt gleich.
- 🔁 Sparpläne: unter Mehr → Buchungen anlegen (Sparrate, Tag im Monat). Jede Ausführung kommt als Vorschlag, gebucht wird erst nach deiner Bestätigung mit dem Kurs. Der Broker-Export ersetzt sie später automatisch.
- 🐞 Fehler-Hinweis: Gab es seit dem letzten Mal technische Fehler, zeigt die Übersicht einen Hinweis mit „Bericht ansehen“. Gesendet wird nie automatisch.
- 📐 Chartmarken-Vorschlag: Im Detail einer Aktie oder eines ETFs rechnet die App aus dem Jahres-Chart Unterstützungen, Widerstände und gleitende Durchschnitte – nur Marken, keine Prognose.
- 📱 Tablet, Faltgerät und Querformat: breitere Ansicht auf großen Bildschirmen, kompakte Leiste im Querformat, Fenstergröße frei veränderbar ohne Neustart der App.
- 🖥️ Desktop: Aktualisieren mit einem Befehl (aktualisieren.sh bzw. aktualisieren.ps1 im Ordner desktop).

## 0.89 – 01.12.2026 – Rechner-Währungen, Binance, Ad-hoc
- 💱 Rechner in Franken, Pfund, Kanada-Dollar und USDT: rechnen jetzt mit eigenem Zeichen und eigenem Kurs zum Euro statt als Dollar.
- 📥 Binance-Import: Käufe und Verkäufe gegen USDT/USDC lassen sich per Knopf in Euro umrechnen (Tageskurs vom Handelstag, nur auf Knopfdruck).
- ⚡ Ad-hoc-Meldungen: höchstens 3 je Prüfung, der Rest kommt als eine Sammelmeldung. Dieselbe Meldung aus zwei Quellen kommt nur einmal.
- 🔔 Ad-hoc-Abo: Werte ohne Ticker zeigen „erst Ticker suchen“ statt eines Hakens, der nie etwas meldet.
- 🧮 Hebel-Rechner: Der Regler zeigt 1,01 statt 1 – so wie gerechnet wird.

## 0.88 – 01.12.2026 – Fehlerbehebungen
- 🌍 Dividenden-Monat in Englisch richtig: Der Dividenden-Kalender zeigt den Monat jetzt in jedem Monat übersetzt („Dividends December“ statt „Dividenden December“).
- 📰 News aus allen eigenen Depots: News und Ad-hoc-Abos nehmen jetzt Werte aus allen eigenen Depots, nicht nur aus dem gerade offenen. Beobachtete Depots bleiben außen vor (außer das offene).

## 0.87 – 24.11.2026 – Fehlerbehebungen
- 🔢 Rechner: Werte aus einer Position werden in Englisch nicht mehr ×1000 übernommen, Ø-Einstand und Kurs mit allen Stellen (auch DOGE, SHIB); „0.005“ bleibt 0,005.
- 🙈 „Beträge aus“: Einsatz, Max.-Verlust und Ordergebühr im Hebel-Rechner verdeckt, Kurse in den Kacheln folgen „Kurse verbergen“; Hebel-Notizen speichern nur noch Kurse und Prozente.
- 🔔 Benachrichtigungen: beobachtete Depots melden sich nicht mehr, keine doppelten Meldungen nach dem Aufräumen, Kleinstkurse mit genug Stellen, Alarm-Töne dauerhaft richtig.
- 📞 Notruf- und Seelsorge-Nummern öffnen am Handy das Wählfeld.
- 🧮 Hebel-Rechner merkt sich Spot/Hebel wieder über einen Neustart.
- 🖥️ Desktop: PIN-Bremse gilt auch beim Aufheben der Sperre, Sperren nur mit gültiger Sitzung.
- 🌍 Englisch: Fußtext im Hebel-Rechner (Spot, Zertifikat in anderer Währung) übersetzt.
- 📱 Handy: Ton-Auswahl und Vergleichstabelle brechen Namen nicht mehr mitten im Wort um.

## 0.86 – 23.11.2026 – Textkorrekturen
- 🧹 Kleinere Textkorrekturen in „Was ist neu“ und bei den Credits.

## 0.85 – 23.11.2026 – Krypto-Paar, Spot-Auswahl, News ohne Spam, Ad-hoc-Meldungen
- 🪙 Hebel-Rechner: oben direkt „Hebel & Derivate“ oder „Spot (ohne Hebel)“ wählen – neu auch Spot direkt beim Broker (Aktie, ETF, Krypto). Die Wahl bleibt für neue Rechnungen.
- 💱 Krypto-Paar wählbar: nach der Suche z. B. XRP/EUR, XRP/USD oder XRP/CHF antippen – Kurs, Chart und Rechner-Währung folgen dem Paar.
- 🔔 News-Benachrichtigungen ohne Spam: direkt auf der News-Seite an/aus, nur fürs eigene Portfolio oder mit Watchlist, höchstens 1–10 Meldungen je Prüfung, der Rest als eine Sammel-Meldung.
- ⚡ Ad-hoc-Meldungen: unter News je Wert abonnieren. „News laden“ sucht dann extra danach, mit Benachrichtigungen meldet sich das Handy auch im Hintergrund. Neuer Filter „⚡ Ad-hoc“.

## 0.84 – 23.11.2026 – Chart ohne Hebel, Onvista-Link, News-Filter, Desktop-Sicherheit
- **Hebel-Rechner:** Kurs-Chart auch ohne Einstieg/Hebel; KO-Produkte mit mindestens Hebel 1,01 (bei Hebel 1 lag der Knock-out auf 0).
- **Zertifikate-Finder:** Link „Onvista ↗“ zum Datenblatt je Treffer.
- **News:** Filter „Mein Portfolio“ und „Beobachtet“; die Marktstimmung steht jetzt bei den News.
- **Desktop (Sicherheit):** PIN-Hülle mit scrypt (alte werden beim Entsperren umgestellt), Heimnetz nur mit App-PIN und eigener Sitzung je Browser, eigene RSS-Quellen nur zu öffentlichen https-Adressen, engere Grenzen für Anfragen und Sicherungsdateien. Nach richtiger PIN öffnet sich die App sofort (vorher erst nach Neuladen).

## 0.83 – 23.11.2026 – Nach Update suchen
- **🔄 Nach Update suchen:** unter *Mehr → Über die App* fragt die App nur auf Knopfdruck bei GitHub nach der neuesten Version (eine feste Adresse, respektiert „Internet aus“). Ist eine neuere Version da, zeigt sie, wie du aktualisierst: am Handy über Obtainium oder die neue APK, am PC im Ordner `desktop` mit `git pull` bzw. neuer ZIP und `docker compose up -d --build` – deine Daten bleiben erhalten. Es wird nichts automatisch installiert.
- **Datenschutz-Seite:** „Fehler melden“ verweist auf das Discord-Ticket.

## 0.81 – 23.11.2026 – Kontakt nur über Discord-Ticket
- **🎫 Nur noch Discord-Ticket:** Fragen, Fehler und Wünsche ausschließlich über ein Ticket auf unserem Discord-Server. Die App öffnet keine E-Mail mehr (auch technisch gesperrt). Sicherheitslücken bitte vertraulich per Ticket oder privat über GitHub (*Security → Report a vulnerability*) melden.

## 0.80 – 23.11.2026 – Tranchen: jetzt kaufen oder auf Limit warten? · Alarm-Töne je Wert
- **🔊 Alarm-Töne je Wert:** unter *Watchlist → Alarme* bekommt jeder Wert mit Ticker auf Wunsch einen eigenen Ton (8 selbst erzeugte Töne: Zweiklang hoch/tief, Dreifach-Piep, Glocke, aufsteigend, absteigend, Klopfen, Sirene kurz) – gespeichert und vorab anhörbar. Unter Android hat jeder Ton einen eigenen Benachrichtigungs-Kanal; melden sich mehrere Werte gleichzeitig, kommen die Töne nacheinander (ca. 2 s Abstand), so ist am Klang erkennbar, welcher Wert sich meldet. Keine neue Berechtigung nötig.
- **⚖️ Kaufpreis wählbar:** im Tranchen-Rechner *Marktpreis* (wie bisher) oder *eigener Preis (Limit-Order)*. A (festes Budget) und B (Ziel-Einstand) rechnen mit dem gewählten Kaufpreis; Wert und Gewinn bleiben zum Kurs jetzt.
- **Neuer Vergleich „Jetzt kaufen oder auf Limit warten?“:** Szenario A (sofort zum Kurs jetzt) und B (dein Limit) nebeneinander, optional mit 2. Tranche bei tieferem Limit – je Szenario zusätzliches Kapital, neue Position, Einsatz gesamt, neuer Ø und Veränderung. Dazu Ø-Unterschied, mehr Stück fürs gleiche Geld und Kapital bis zum Ziel-Ø (sofort vs. Limit) sowie ein Balkenbild. Hinweis: Ein Limit wird nur ausgeführt, wenn der Kurs dorthin fällt.

## 0.79 – 23.11.2026 – KI nur auf Wunsch sichtbar
- **✨ KI standardmäßig ausgeblendet:** ohne Schalter gibt es unten in der Leiste keinen KI-Knopf und unter *Mehr* keine KI-Kachel – es wird nie etwas gesendet. Einschalten unter *Einstellungen → Zusatzmodule → KI-Zusammenfassung*, dann erscheint „KI“ unten in der Leiste. Wer KI schon an hatte, behält sie.

## 0.78 – 23.11.2026 – Krypto-Markt, Binance-Import, Dollar-Anzeige
- **📊 Krypto-Markt im Detail:** bei Krypto-Werten auf Knopfdruck Long/Short (Anteil der Konten) und Open Interest von Kraken Futures und Binance Futures, Funding von Kraken – öffentliche Marktdaten ohne Konto, danach offline gespeichert.
- **📐 Fibonacci aus dem 4h-Chart:** letztes Hoch und Tief der letzten 20 Tage (Kraken, Spot gegen Euro), Linien 23,6 / 38,2 / 50 / 61,8 / 78,6 % im Chart. Dazu **Marken-Vorschlag – du entscheidest:** Pivot (24 Std.), R1/S1, nächste Unterstützung und nächster Widerstand. Rechenwerte, kein Signal.
- **📥 Binance-Import:** Handelsverlauf (neues und altes Format), nur Spot gegen Euro; andere Paare werden sichtbar übersprungen, Gebühren in BNB als Notiz. Zum Ausprobieren ohne Konto: `testdaten/einzelne_beispiele/25a_binance_handelsverlauf.csv` und `25b_binance_alt.csv`.
- **💵 Depot-Anzeige in US-Dollar (Einstellungen):** Werte, Gewinne und Kurse wahlweise in Dollar – nur Anzeige, gerechnet und gespeichert wird in Euro (Kurs EUR/USD vom letzten Aktualisieren). Die Rechner behalten ihre eigene Währung.
- **🌡️ Marktstimmung:** Link zum CNN Fear & Greed Index für Aktien (CNN lässt keine Apps abrufen, darum nur der Link).
- **🖥️ Desktop (Docker):** Hinweis, dass Bilder und Exporte im Download-Ordner des Browsers landen; im Heimnetz oder über ein eigenes VPN per `.env` erreichbar (nie 0.0.0.0, kein Port am Router).

## 0.77 – 23.11.2026 – Spot, neue Börsen, Beträge aus im Chart
- **🪙 Spot ohne Hebel:** Kraken, Bitvavo, Binance und Bitunix. Kein Knock-out, nur kaufen; Gebühr je Seite als Vorgabe (kleinste Stufe, Stand 23.11.2026) und änderbar. Damit lässt sich z. B. BTC/CAD nachrechnen.
- **📈 Neue Perps:** Binance Futures (USDⓈ-M) und Bitunix Futures, Wartungsmarge und Gebühr als änderbare Vorgabe mit Hinweis „beim Broker prüfen“.
- **💱 Währung im Hebel-Rechner:** EUR, USD, CAD, CHF, GBP, USDT, USDC für Einsatz, Gewinn und Verlust. Bei der Basiswert-Suche wird die Währung des Treffers vorgeschlagen.
- **👁️ Beträge aus:** gilt jetzt auch für die zweite Zeile im Chart (graue Punkte statt Euro) und für die Stückzahl. Prozente bleiben sichtbar.
- **🕘 Zeitachse:** unter dem Chart vier Daten, Hoch und Tief als Punkt mit Datum; im Text „Hoch … am …, Tief … am …“ (auch im Positions-Chart).
- **🕯️ Kerzen mit Volumen:** Chart zeigt Kerzen (Docht) und darunter Volumen; neue Wochenansicht **1W** (Stundenkerzen), 5J mit Jahreszahlen, 6M/1J mit Monaten. Preisskala links, Einstieg lässt sich wie SL und TP ziehen.
- **💱 Währung der Rechner (Einstellungen):** EUR, USD, CAD, CHF, GBP, USDT als Standard für alle Rechner; im Rechner weiter umstellbar. Depot bleibt in Euro.
- **🙈 Beträge aus + Kurse:** der Hebel-Chart verbirgt dann auch die Kurse (Marken, Skala, Hoch/Tief) – nur Prozente bleiben.

## 0.76 – 22.11.2026 – Warnung vor Betrügern
- **⚠️ Vorsicht vor Betrügern:** unter *Fehler melden* und *Sicherheit & Sicherung* ein deutlicher Hinweis: Das Team fragt nie nach Seed-Phrase (Wiederherstellungs-Wörter), Passwörtern, PIN, Zwei-Faktor-Codes oder Ausweisfotos, schreibt nie von sich aus an – Kontakt nur über den Discord-Server (Ticket). Die Liste „Bitte NICHT schicken“ nennt jetzt auch die Seed-Phrase.

## 0.75 – 22.11.2026 – Kalender: Ausschüttungen, Zinsen, Staking
- **📅 Kalender:** Ausschüttungen von ETFs/Fonds werden als „Ausschüttung“ angezeigt, dazu neu **Zinsen** aufs Konto (🏦) und **Staking-/Reward-Erträge** (🪙, Krypto, Stückzahl) am Tag der Gutschrift. Die Euro-Summen „Dividenden“ bleiben wie bisher.

## 0.74 – 22.11.2026 – Discount-Zertifikat
- **🎯 Discount-Zertifikat** im Derivate-Rechner: Basiswert-Kurs, Cap, Preis je Zertifikat, Bezugsverhältnis, Verfall. Ergebnis am Verfall: Abschlag in %, Break-even (Puffer nach unten), höchster Ertrag (Seitwärtsrendite) in € und %, Ergebnis am Take-Profit, Restlaufzeit; Chart mit Cap und Break-even.
- **Mini-Future erklärt:** ohne Laufzeit, jederzeit zum aktuellen Kurs verkaufbar – anders als ein Future mit festem Verfall.

## 0.73 – 22.11.2026 – Suche nach Art, Optionen und weitere Derivate
- **🔎 Basiswert-Suche nach Art:** oben Alle · Index · Aktie · ETF · Krypto · Rohstoff. Die wichtigsten Indizes (Nasdaq 100, Nasdaq Composite, S&P 500, DAX 40, Euro Stoxx 50 …) und Rohstoffe (Gold, Silber, Öl, Erdgas, Kupfer) stehen eindeutig benannt ganz oben. Jeder Treffer zeigt seine Art.
- **🎯 Produktart neu sortiert:** Knock-out-Zertifikat/Turbo ganz oben (neuer Rechner startet damit), dann Mini-Future, Faktor-Zertifikat, Perps – Produkte ohne Laufzeit zuerst, danach Optionsschein, Option und Future (mit Laufzeit). Alte Notizen bleiben unverändert.
- **📐 Optionsschein und Option (Kauf):** Call oder Put, Basispreis, Preis bzw. Prämie, Bezugsverhältnis bzw. Kontraktgröße, Verfall. Ergebnis am Verfall (innerer Wert): Break-even, Ergebnis am Take-Profit in € und %, höchster Verlust = Prämie + Gebühren, Restlaufzeit, Chart mit Basispreis und Break-even. Zeitwert vor dem Verfall wird ehrlich als nicht gerechnet genannt.
- **Faktor-Zertifikat** (vereinfacht, mit Hinweis auf Tages-Reset und Pfadabhängigkeit) und **Future** (mit Verfall, Margin und Gebühren selbst eintragen).

## 0.72 – 22.11.2026 – Aufgeräumt für die Veröffentlichung
- Gleiche Funktionen wie 0.71. Interne Sicherungskopien sind nicht mehr im App-Paket, Texte und Kommentare bereinigt.

## 0.71 – 22.11.2026 – Zeitraum auch im Positions-Chart
- **📈 Positionsgrößen-Rechner:** Wer unter „Schwankung prüfen“ einen Wert wählt, bekommt über dem Positions-Chart dieselben Knöpfe 1M · 3M · 6M · 1J · 5J wie im Hebel-Chart, darunter Datum von–bis, Hoch und Tief. Die Schwankungs-Rechnung bleibt bei den Wochenkursen.

## 0.70 – 22.11.2026 – Hebel-Chart mit Zeitraum, Bild wird gespeichert
- **📈 Zeitraum im Hebel-Chart:** Knöpfe 1M · 3M · 6M · 1J · 5J. Bis 1 Jahr Tageskurse, 5 Jahre Wochenkurse – nur auf Knopfdruck geladen. Unter dem Chart Datum von–bis, Hoch und Tief im Zeitraum (für Support-Zonen). Ohne Verbindung bleiben die gespeicherten Wochenkurse, der Text sagt das.
- **📷 Als Bild teilen speichert mit:** Das PNG landet zusätzlich in **Bilder › Depot-Kompass** (Android 10+, ohne Berechtigung) – praktisch auf Android-Systemen, deren Teilen-Menü kein „In Dateien speichern“ hat.
- **🎫 Kontakt über Discord-Ticket:** Kontakt, Fehler melden und Fehlerprotokoll verweisen auf ein Ticket auf unserem Discord („Fehlercodes kopieren“ statt E-Mail).
- **Positionsgrößen-Rechner:** „Stop“ heißt jetzt Stop-Loss.

## 0.69 – 22.11.2026 – Hebel-Rechner neu: Stop-Loss aus Max.-Verlust, Zertifikate-Finder
- **🎯 Stop-Loss aus dem Max.-Verlust:** Einsatz (was die Zertifikate kosten) und Max.-Verlust in Euro eintragen – der Rechner berechnet den passenden Stop-Loss-Kurs, zeichnet ihn ein und zeigt einen Vergleich für das 1-, 1,5- und 2-Fache (z. B. 50 / 75 / 100 €). Beispiel: Bitcoin 42.000, Hebel 5, 500 €, max. 50 € → Stop-Loss 41.160 (−2 %). Passt ein eingetragener Stop-Loss nicht zum Max.-Verlust, kommt ein Hinweis mit „übernehmen“.
- **Zertifikate wie echt gerechnet:** Wert je Zertifikat = (Kurs − Basispreis) × Bezugsverhältnis; Hebel aus dem **Basispreis**. Neu: Basispreis, Preis je Zertifikat (Brief), Bezugsverhältnis, Spread, Ordergebühr in €, Finanzierung % p. a. mit Haltedauer, **Stückzahl** (ganze Zertifikate). Mini-Future: Knock-out-Schwelle getrennt vom Basispreis, Restwert nach dem Knock-out.
- **„Stop“ heißt jetzt Stop-Loss, „Ziel“ Take-Profit.** Kacheln: Einstieg, Hebel, Stop-Loss, Take-Profit, Knock-out, Gewinn und Verlust **in Euro und Prozent**, Chance : Risiko, Stückzahl, Kosten.
- **Chart:** an jeder Marke Basiswert-% und Produkt-% mit Euro – rechnet beim Ändern des Hebels sofort mit. Stop-Loss und Take-Profit lassen sich mit dem Finger verschieben.
- **🔍 Zertifikate-Finder:** Broker wählen (Trade Republic, Scalable, Smartbroker+, comdirect …), Long/Short, Wunsch-Hebel ± Spanne – echte Knock-outs bzw. Mini-Futures von Onvista mit WKN/ISIN, Emittent, Hebel, Knock-out, Basispreis, Geld/Brief. „übernehmen“ füllt den Rechner, „WKN kopieren“ für die Suche beim Broker. Nur auf Knopfdruck, 10 Minuten zwischengespeichert.
- **📷 Als Bild teilen:** Chart, Kacheln, Einstiegsbedingung und Notiz als PNG – im Rechner und in jeder gespeicherten Analyse. Neues Feld **Einstiegsbedingung** (z. B. „erst wenn ein Boden in Sicht ist“).
- **Notizen:** Rechner als Reiter oben (📝 Notizen · ⚖️ Positionsgröße · 📉 Tranchen · 💰 Gewinnmitnahme · 🎯 Derivate), gespeicherte Notizen immer darunter. Begriffe zu Knock-outs ausführlicher erklärt.
- **↔️ Position in anderes Depot verschieben** (in der Position) und lose Dokumente in ein anderes Depot legen. Export-ZIP: beobachtete Depots im eigenen Ordner.
- **📥 Watchlist importieren:** Liste einfügen, CSV/Text/HTML-Datei oder „alle Werte eines Depots zur Watchlist“.
- **HTML-Import:** gespeicherte Bank-/Broker-Seiten – die größte Tabelle wird gelesen.
- **⚖️ Positionsgrößen-Rechner mit Hebel:** Einsatz (Marge), Knock-out ca., Verlust und Gewinn in € und % (auf den Einsatz), Warnung wenn der Knock-out vor dem Stop-Loss liegt.
- **📉 Mehrere Tranchen planen:** bis zu 5 Einstiege mit Kurs und Betrag – Ø Einstand, Gesamtposition, Gesamtkapital, Gewinn/Verlust jetzt und am Ziel.
- **Chart: aktueller Kurs** als Linie mit „bis Einstieg x %“ – auch auf dem Bild.
- **🎯 Hebelprodukte** direkt aus jeder Position und jedem Watchlist-Wert (Rechner und Finder vorbelegt).
- **Depotart** je Depot: Langfristig, Swingtrading, Daytrading, Privates Vermögen.
- **Depot-DB-Zusammenfassung (HTML) einlesen:** Bestand mit Stückzahl, Ticker, Konto und ISIN – oder alle Werte als Watchlist.
- Desktop (Docker): Zertifikate-Finder, Marktstimmung, Bild teilen (Download) und Kopieren funktionieren jetzt auch dort.

## 0.68 – 20.11.2026 – Derivate: Knock-out, Mini-Future, Perp
- **🎯 Neuer Reiter „Derivate“** unter Notizen: der Hebel-Rechner mit Chart, jetzt mit **Basiswert-Suche** (Name, ISIN, WKN) – der aktuelle Kurs wird als Einstieg übernommen, der Kursverlauf erscheint im Chart (z. B. Bitcoin 57.000 mit 3× → Knock-out 38.000).
- **Produktarten** klar ausgeschildert: Knock-out-Zertifikat, Mini-Future (open end), Perp – Kraken Futures (EU-Privatkunden höchstens 10×, mit Warnung darüber), Perp – Hyperliquid, eigene Werte.
- **Knock-out laut Produktblatt:** Bei Zertifikat und Mini-Future lassen sich Produkt-WKN/ISIN und der echte Knock-out des Emittenten eintragen – der Rechner nutzt diesen Wert und berechnet den Hebel daraus, wenn das Hebel-Feld leer ist.
- **Neue Anlagearten** in Buchungen und Watchlist: Knock-out, Mini-Future, Perp (Knock-out und Mini-Future bekommen Kurse über Onvista wie Zertifikate).

## 0.67 – 20.11.2026 – Broker-Gebühren im Positionsgrößen-Rechner
- **⚖️ Broker wählen:** Im Positionsgrößen-Rechner unter „Gebühren berücksichtigen“ einen Broker auswählen – feste Gebühren in Euro je Order werden automatisch eingerechnet: Trade Republic 1 €; Smartbroker+ über gettex: Aktien/ETF 0 € ab 500 € (sonst 1 €), Zertifikate UniCredit 0 € ab 500 € (sonst 4 €), Goldman Sachs 2 € ab 500 € (sonst 4 €), andere Emittenten 4 €. Unter 500 € gibt es einen Hinweis. Eigene Gebühr in % geht weiterhin. Börsenplatz-Entgelte und Spread sind nicht enthalten.
- **⚖️ Positionsgröße vorgeben:** Neben „Verlust in €“ und „Verlust in %“ jetzt auch „Positionsgröße vorgeben“ (z. B. 250 € oder 500 €) – der Rechner zeigt den Verlust am Stop inklusive Gebühren.
- **✨ Was ist neu:** Nach jedem Update erscheint beim ersten Öffnen oben in der Übersicht einmal eine Karte mit den Neuerungen (bei übersprungenen Versionen alle seit der zuletzt gesehenen).

## 0.66 – 20.11.2026 – Marktstimmung & Hilfe
- **🌡️ Marktstimmung in der Übersicht:** passend zu deinem Depot – Krypto mit dem Crypto Fear & Greed Index (alternative.me), Aktien mit dem VIX (offizieller Volatilitätsindex der Cboe, „Angstbarometer“). Lädt nur auf Knopfdruck, danach offline gespeichert. Hinweis: Angst ist für viele ein Verkaufssignal – oft liegen gerade dort Chancen; Gier ist eher ein Warnsignal. Keine Anlageberatung.
- **💜 Wenn es schwer wird:** Hilfe-Kontakte (TelefonSeelsorge 0800 111 0 111 · 0800 111 0 222 · 116 123, kostenlos, anonym, rund um die Uhr; Notruf 112) unten auf „Mehr“ und bei extremer Angst in der Marktstimmung.

## 0.65 – 19.11.2026 – Positionsgröße im Verhältnis zum ganzen Portfolio
- **⚖️ Anteil am Gesamtportfolio:** Der Positionsgrößen-Rechner zeigt jetzt automatisch, wie viel Prozent deines gesamten Portfolios (alle eigenen Depots inkl. Cash) die geplante Position ausmacht – ohne dass du das Kapital eintragen musst. Ab 20 % kommt ein Hinweis auf Klumpenrisiko. Nur Rechnung, keine Anlageberatung.
- Zu finden unter Notizen → ⚖️ Positionsgrößen-Rechner oder direkt in jeder Position über „⚖️ Positionsgröße“.

## 0.64 – 18.11.2026 – Earnings-Ergebnis & Benachrichtigungsverlauf
- **📊 Earnings-Ergebnis als Benachrichtigung:** Am Earnings-Tag und bis zu 4 Tage danach prüft die App, ob die Zahlen da sind, und meldet den Gewinn je Aktie gegen die Erwartung, z. B. „Zahlen sind da: EPS 2,61 · erwartet 2,49 · über Erwartung (+4,8 %)“. Gilt für Werte aus Depots und Watchlist mit Earnings-Termin; eigener Schalter „Earnings-Ergebnis“.
- **🕘 Benachrichtigungsverlauf:** Unter ⚙️ → Mehr → 🔔 steht jede Meldung der letzten 90 Tage, auch weggewischte – mit Zeit, Wert und Text. Dazu ein **Prüfprotokoll**: wann Android zuletzt geprüft hat, wie viele Werte und wie viele Meldungen. Liegt verschlüsselt nur auf dem Handy, mit „Verlauf löschen“.
- **Häufiger prüfen:** Prüfabstand jetzt wählbar ab **1 Stunde** (vorher ab 6). Neu: **Bewegung seit der letzten Prüfung** (z. B. ab 3 %) – zusätzlich zur Bewegung seit dem Vortag. Ehrlicher Hinweis bleibt: Android legt den genauen Zeitpunkt selbst fest.
- **Earnings der Watchlist im Kalender:** Termine und Ergebnisse von Watchlist-Werten stehen jetzt mit „Watchlist“ im Kalender (vorher nur Depot-Werte), antippen zeigt die Auswertung.
- Noch nicht dabei: Zusammenfassung des Earnings-Calls (braucht eine Quelle für das Gesprächsprotokoll – wird geprüft).

## 0.63 – 17.11.2026 – Sicherheits-Update
- **Sperrbildschirm:** Benachrichtigungen zeigen auf dem gesperrten Handy keine Inhalte mehr (keine Namen, Kurse oder Marken) – nur „Neuer Hinweis – zum Ansehen entsperren“.
- **Stärkere Passwörter:** Sicherungs-Passwort jetzt mindestens 14 Zeichen, Depot teilen mindestens 12 – jeweils mit Buchstaben und Zahlen, ohne Wiederholungen. Der ZIP-Export verlangt ein Sicherungs-Passwort mit mindestens 14 Zeichen, weil das ZIP-Format den Schlüssel nur schwach ableitet.
- **Präparierte Dateien:** Dateien über 50 MB werden nicht eingelesen; überlange Zeilen und Felder in CSV-Dateien werden gekappt (vorher konnte eine präparierte Datei die App sekundenlang lahmlegen); PDFs haben eine Gesamtgrenze beim Entpacken.
- **CSV-Export:** Text, der in Excel/LibreOffice als Formel laufen würde (=, +, -, @), wird entschärft.
- **Geprüft:** Ein neuer automatischer Angriffstest schleust HTML in alle Felder (Depots, Wertpapiere, Notizen, Watchlist, Alarme, News, KI-Antworten, Sachwerte) und prüft jede Seite – nirgends wird fremder Text zu HTML. Dazu ein Test mit kaputten und präparierten Dateien.
- Neu: `SECURITY.md` – wie man Sicherheitslücken vertraulich meldet.

## 0.62 – 17.11.2026
- **🔔 Alarme als eigener Reiter in der Watchlist** (Watchlist → „🔔 Alarme“): Pro Wert beliebig viele Alarme, jeder mit eigenem Namen – z. B. „Kaufzone“, „Stop“, „Ziel 1“, „Nachkauf 2“. Vier Arten: **Kurs fällt unter**, **Kurs steigt über**, **Zone von–bis** (meldet sich, sobald der Kurs in die Zone läuft) und **Bewegung in %** seit dem Setzen (z. B. −10 %). Wählbar sind Werte aus der Watchlist und aus allen eigenen Depots.
- Die Liste zeigt je Alarm Kurs, Abstand („noch −4,6 %“) und „erreicht“; einzeln ein- und ausschaltbar. In jedem Watchlist-Eintrag und jeder Position stehen die eigenen Alarme mit „+ Alarm für diesen Wert“.
- Bisherige Kauf-/Verkaufsmarken und „Alarm unter/über“ aus 0.61 werden automatisch zu benannten Alarmen; die alten Felder sind weg.
- Benachrichtigung mit Namen des Alarms („🔔 Rheinmetall – Kaufzone“). Android prüft weiter nur alle paar Stunden; Werte ohne Yahoo-Ticker prüft nur die App.
- **Alarme teilen und einfügen** als einfacher Text (bewusst unverschlüsselt, nur Wert, Ticker, Name und Kurs-Marken – keine Beträge): „📤 Alle teilen“ oder einzeln im Alarm, „📥 Alarme einfügen“ im Reiter. Eine Zeile je Alarm, z. B. `Bitcoin | BTC-EUR | Kaufzone | zone 54.000 bis 56.000`. Fehlende Werte kommen automatisch in die Watchlist, Doppelte werden erkannt.
- Credits: „keine Google-Play-Dienste, keine Tracker – Google News und Gemini nur auf Knopfdruck“ (vorher missverständlich „keine Google-Dienste“).

## 0.61 – 17.11.2026
- **🔔 Kurs-Alarme als Benachrichtigung:** Kaufmarke und Verkaufsmarke aus der Watchlist melden sich jetzt auch aufs Handy, wenn der Kurs sie erreicht – nicht erst beim nächsten Öffnen der App. Neu in jeder Position: **Alarm unter / Alarm über** (z. B. Stop-, Nachkauf- oder Ziel-Marke). Kurse in Dollar, Pfund usw. werden wie in der App in Euro umgerechnet. Jede Marke meldet sich einmal und ist wieder scharf, sobald der Kurs sie verlassen hat.
- Eigener Schalter „Kurs-Alarme (Marken)“ unter ⚙️ → Mehr → 🔔 Benachrichtigungen. Ehrlicher Hinweis: Android prüft im Hintergrund nur alle paar Stunden – kein Sekunden-Alarm wie in einer Trading-App.

## 0.60 – 17.11.2026
- **Benachrichtigungen funktionieren wieder:** Das neue Fehlerprotokoll hat die Ursache gezeigt – Android verlangt für die Hintergrund-Prüfung „nur mit Internet“ die Berechtigung „Netzwerkstatus lesen“ (ACCESS_NETWORK_STATE). Sie fehlte; jetzt ist sie eingetragen (normale Berechtigung, keine Rückfrage, liest nur „Netz da ja/nein“).
- Fehlerprotokoll erkennt fehlende Berechtigungen als eigenen Fehlercode (DK-09).
- Positionsliste: Prozent, Betrag und „Break-even“ stehen wieder sauber getrennt untereinander (klebten bei großer Schrift aneinander).

## 0.59 – 17.11.2026
- **Hinweis schon ab −35 %:** Ab etwa −35 % braucht es über +54 % Anstieg, um wieder bei null zu sein. Die Break-even-Karte zeigt dann, dass manche die Position auflösen und bei Bedarf neu eröffnen, um den Verlust zu begrenzen – mit Hinweis zur Verlustverrechnung. Keine Empfehlung.
- **Credits: neuer Abschnitt „💡 Inspiration“** – Dank an r/mauerstrassenwetten und Claude (Anthropic) als Inspirationsquelle und Coding-Helfer.
- **🐞 Fehlerprotokoll** (Mehr → Fehlerprotokoll): sammelt technische Fehler – Benachrichtigungen, Abstürze, Skript-Fehler, Fehlermeldungen –, fasst gleiche Fehler zusammen, zeigt Fehlercodes (DK-01 … DK-99) mit bekannter Ursache und schickt sie auf Wunsch per E-Mail – du siehst die Mail vorher. Läuft komplett lokal, ohne Beträge (Zahlen werden durch # ersetzt), bleibt auf dem Handy, bis du es teilst.
- **Benachrichtigungen nach „Aktualisieren“:** Die Hintergrund-Prüfung wurde bei jedem Speichern neu bei Android angemeldet – Android begrenzt das. Jetzt nur noch, wenn sich etwas ändert; eine Ablehnung durch Android wird erkannt und protokolliert.
- **Desktop-Version (Docker):** zeigt jetzt automatisch dieselbe Versionsnummer wie die App; Schritt-für-Schritt-Anleitung für Windows und macOS.

## 0.58 – 17.11.2026
- **Steuertermine im Kalender** (ohne Gewähr, in den Einstellungen abschaltbar): Vorabpauschale Anfang Januar, Abgabefrist Steuererklärung 31.07., Freistellungsauftrag prüfen 01.12., Verlustbescheinigung beantragen bis 15.12.
- **Hinweis bei großem Minus:** Ab −50 % zeigt die Break-even-Karte, dass realisierte Verluste steuerlich mit Gewinnen verrechnet werden können – nur Rechnung und Hinweis, keine Empfehlung.
- **Benachrichtigungen:** Schlägt das Einrichten fehl, nennt die App jetzt den Grund. Ein beschädigter Schlüssel im Android-Speicher wird automatisch neu angelegt. Neuer Knopf „Android-Einstellungen öffnen“, wenn das Handy Benachrichtigungen verbietet, und ein Hinweis, wenn die Hintergrund-Prüfung nicht eingeplant ist.

## 0.57 – 17.11.2026
- **Hebel-Rechner rechnet den echten Knock-out:** Bei 10× liegt die Liquidation nicht 10 % entfernt, sondern wegen Wartungsmarge und Gebühren näher (bei Kraken Futures etwa 7,6–7,7 %). Der Rechner zieht beides ab und zeigt „−7,59 % statt −10 %“. Gewinn und Verlust an Stop und Ziel stehen jetzt nach Gebühren.
- **Broker wählbar:** Kraken Futures (EU), Hyperliquid, Knock-out-Zertifikat (Trade Republic, Scalable, Smartbroker …) oder eigene Werte für Wartungsmarge und Gebühr. Warnung, wenn ein Hebel den Einsatz sofort auffressen würde.

## 0.56 – 17.11.2026
- Der Nachkauf-Rechner heißt jetzt **„In Tranchen kaufen“** – für einen entspannten Durchschnittspreis. Alle Texte, Knöpfe und Erklärungen angepasst.

## 0.55 – 17.11.2026
- **Break-even immer sichtbar:** In der Positionsliste steht bei jeder Position „bis Break-even +X %“ (im Minus) bzw. „Puffer −X %“ (im Plus), nach Gebühren. In der Position selbst eine eigene Kennzahl und ein Rechenbeispiel: was es braucht, um wieder bei null zu sein (mit Ziel-Kurs) – oder was ein Rücksetzer von 20 % für dich bedeutet. Dazu die Tabelle „Verlust und nötiger Anstieg“ (−50 % braucht +100 %). Nur Rechnung, keine Empfehlung.
- **Bessere Suche:** ISIN und WKN werden jetzt über Onvista aufgelöst und landen bei der Xetra- bzw. Frankfurt-Notierung in Euro – vorher oft London/Mailand in Dollar oder Pfund. Gefunden werden jetzt auch Xetra-Gold, iShares Core DAX, ETCs (über Stuttgart) und Aktien per WKN. Die Trefferliste in der Watchlist zeigt die Euro-Notierung zuerst; Fehltreffer per WKN an fremden Börsen sind ausgeschlossen. Getestet mit 53 echten ETFs, ETCs und Aktien.
- **Krypto ohne Euro-Paar** (z. B. NEAR, HYPE, SUI) bekommt automatisch einen Kurs über die Dollar-Notierung, in Euro umgerechnet.

## 0.54 – 16.11.2026
- Englisch: Prozentangaben in den Rechner-Charts ohne überflüssigen Punkt („+100 %“ statt „+100. %“).
- Store-Bilder und Store-Texte auf aktuellem Stand.

## 0.53 – 16.11.2026
- **Aktualisieren-Knopf oben:** „Kurse & Daten aktualisieren“ sitzt jetzt als 🔄 neben dem Einstell-Knopf (⚙️) – von jeder Seite aus erreichbar. Der Knopf unter Import bleibt.
- **Dollar in den Rechnern:** Positionsgröße, Nachkauf und Gewinnmitnahme lassen sich auf Dollar umstellen. Mit dem Kurs „1 € = … $“ (wird bei „Kurse aktualisieren“ gemerkt oder von Hand eingetragen) stehen die Hauptwerte zusätzlich in Euro da.
- **Kurz erklärt:** aufklappbare Erklärung in jedem der vier Rechner, eine Legende auf der Notizen-Seite und eine Erklärung zu Kauf- und Verkaufsmarke in der Watchlist.

## 0.52 – 16.11.2026
- **Rechner-Pläne als Notiz speichern:** Positionsgröße, Nachkauf und Gewinnmitnahme haben jetzt „Als Notiz speichern (mit Chart)“. Die Notiz zeigt Chart und Zahlen und lässt sich mit „Im Rechner öffnen und ändern“ jederzeit weiterbearbeiten. Aus einer Position gespeicherte Pläne erscheinen auch dort unter Notizen.
- Positionsgröße und Gewinnmitnahme zeigen einen Chart mit Marken (Einstieg, Stop, Ziel bzw. Einstand und Verkaufsstufen).
- **Schlüssel-Ampel:** Nach dem Speichern eines API-Schlüssels prüft die App ihn – 🟢 gültig, 🔴 ungültig oder falsche Zeile (z. B. OpenRouter-Schlüssel bei Claude), 🟡 nicht prüfbar. Knopf „Prüfen“ je Dienst. Vertauschte Schlüssel werden schon ohne Internet am Format erkannt.

## 0.51 – 16.11.2026
- **Gewinnmitnahme nach Betrag:** Statt Prozent trägst du ein, wie viel Euro du rausnehmen willst (z. B. „500 € bei Kurs 1.022“) – der Rechner zeigt, wie viele Stück das sind, den Gewinn darin und was vom Rest weiterläuft (Stück und Wert). Knopf „Einstand als Betrag übernehmen“: genau das eingezahlte Geld rausnehmen. Bei Aktien zusätzlich die Zahl für ganze Stücke. Anteil in % bleibt als zweite Möglichkeit.

## 0.50 – 16.11.2026
- **Positionsgrößen-Rechner:** Einstieg, Stop und maximaler Verlust (in € oder % vom Kapital) ergeben Stückzahl und Positionsgröße – enger Stop = größere Position, weiter Stop = kleinere, der Verlust am Stop bleibt gleich. Tabelle „gleiches Risiko, anderer Stop-Abstand“, Chance-Risiko-Verhältnis, Long/Short, Hinweis auf die übliche Wochenschwankung.
- **Gewinnmitnahme-Rechner:** nur einen Teil verkaufen, in bis zu vier Stufen – Erlös und Gewinn je Stufe, Rest, „Einstand zurück“ und bis zu welchem Kurs der Rest abgesichert ist.
- Alle Rechner: Auswahl „Aus deinen Positionen übernehmen“ und Knöpfe in jeder Position (es wird immer nur eine Kopie gerechnet).
- **Nachkauf-Rechner** (Notizen und in jeder Position „📉 Nachkauf rechnen“): A · was wird mein neuer Einstand mit diesem Budget, B · wie viel brauche ich für einen Ziel-Einstand, C · Exit-Szenarien mit Break-even, D · „Einstand rausnehmen“ mit Runner. Optional mit Gebühren (brutto/netto), Warnung bei überproportional großem Nachkauf. Reines Was-wäre-wenn – die gespeicherte Position wird nie verändert. Exakte Dezimalrechnung.

## 0.49 – 15.11.2026
- **Screenshot-Import für alle Broker:** Order-Screenshots von Scalable Capital, Smartbroker+, Revolut, Kraken, Bitvavo, OKX und anderen werden erkannt (Kauf/Verkauf, Name, ISIN, Stück, Kurs, Gebühr, Betrag, Datum) – offline, mit Gegenprobe. Trade Republic wie bisher.
- **Wertpapier-Abrechnungen als PDF** (eine Abrechnung je Kauf/Verkauf): Scalable Capital (auch Sparplan), Smartbroker+ / DAB BNP Paribas (mit Steuern), Trade Republic, Revolut und ältere Baader-Bank-Abrechnungen – landen im passenden Depot, mit Gegenprobe gegen den Endbetrag.
- Texterkennung robuster: „O“ statt „0“ in ISINs wird über die Prüfziffer korrigiert, englische Zahlen wie „€60,000.00“ werden richtig gelesen.

## 0.48 – 15.11.2026
- **Credits & Unterstützen** als eigene Seite (⚙️ → Mehr, unter „Fehler melden“) statt mitten in „Über die App“.
- Einstufungen der Analystenhäuser auf Deutsch (z. B. „Übergewichten“ statt „Overweight“).

## 0.47 – 15.11.2026
- **Analysten:** In der Detailansicht eines Werts neue Karte mit durchschnittlichem Kursziel, Median, Spanne, Abstand zum aktuellen Kurs, Anzahl der Analysten, Konsens und Verteilung Kaufen/Halten/Verkaufen – dazu die letzten Einstufungen der Analystenhäuser mit altem und neuem Kursziel (Quelle Yahoo Finance, kommt mit „Kurse & Daten aktualisieren“).
- **KI:** neue Frage „Analysten & Kursziele“; bei allen Einzelwert-Fragen gehen die Analystendaten mit.
- **Sicherungen heißen jetzt `.dksafe`.** Ältere Sicherungen werden am Inhalt erkannt und lassen sich weiter einlesen.
- **Neuer Signierschlüssel** (Herausgeber „Depot-Kompass“): Die App muss einmal neu installiert werden – vorher eine Sicherung anlegen, alte App deinstallieren, neue installieren, Sicherung einlesen.
- Interne Namen vereinheitlicht; „Über die App“ nennt nur noch Depot-Kompass.
- **Depot verschlüsselt teilen** (✏️ Depot bearbeiten → 🔐): ein einzelnes Depot als `.dksafe` mit eigenem Passwort – über das Teilen-Menü oder zum Speichern. Enthalten: Wertpapiere, Buchungen, Cash; keine Notizen, Originale oder Schlüssel.
- **Geteiltes Depot einlesen:** wird als neues (beobachtetes) Depot hinzugefügt oder ersetzt gezielt ein vorhandenes – alle anderen Daten bleiben unverändert.
- **„Teilen → Depot-Kompass“:** Sicherungen, Screenshots, PDFs und CSV-Dateien aus jeder App direkt an Depot-Kompass schicken – sie landen im normalen Import (bei aktiver PIN erst nach dem Entsperren).

## 0.46 – 15.11.2026
- **KI als Chat:** richtiges Gespräch mit Antwortfenster und **Rückfragen**; Gespräche bleiben verschlüsselt auf dem Handy (Verlauf, höchstens 30, einzeln löschbar), als Notiz speicherbar.
- **Vier KI-Anbieter mit eigenem Schlüssel:** OpenRouter (auch Gratis-Modelle), **Anthropic (Claude)**, **OpenAI (ChatGPT)**, **Google (Gemini)** – Modell-Liste je Anbieter. Ein Claude-/ChatGPT-Abo lässt sich nicht verbinden, nur API-Schlüssel.
- **Reiter „Beispiele“** mit fertigen Fragen, z. B. „Earnings auswerten“ („Die Nvidia-Earnings sind draußen – werte sie vollständig aus“), „Chancen & Risiken eines Werts“, „Schlagzeilen einordnen“, dazu schnelle Fragen.
- **Earnings in der KI:** Bei Einzelwert-Fragen gehen öffentliche Quartalszahlen mit (Ergebnis je Aktie gegen Erwartung, Umsatz und Gewinn je Quartal, KGV, Termine, Schlagzeilen).
- **Neuer Master-Prompt:** persönlicher Aktien-Analyst, der klar und begründet Stellung bezieht (Szenarien, Chancen, Risiken) statt auszuweichen – die Entscheidung bleibt bei dir.
- **Positionen:** Hinweis, wenn Kurse fehlen oder älter als 24 Stunden sind, mit Knöpfen „Internet erlauben“ und „API-Schlüssel“.
- **Spenden-Adressen** (Bitcoin, Monero, Ethereum, Solana, Tron, Stellar, Hyperliquid) mit Kopier-Knopf und Hinweis „nur im genannten Netz senden“.
- Sicherungs-Hinweis nennt keinen bestimmten Passwort-Manager mehr.
- **Benachrichtigungen** (⚙️ → Mehr → 🔔, ab Werk aus, nur mit Internet): starke Kursbewegung (Schwelle wählbar), Earnings heute/morgen, neue Schlagzeilen. Android prüft alle paar Stunden im Hintergrund – kein Server, keine Google-Dienste; die Liste der Werte liegt verschlüsselt auf dem Handy. Neue Berechtigung: Benachrichtigungen.
- **Englisch:** Zahlen und Datum im englischen Format (1,234.56 € · 15/11/2026); die KI-Vorschau, der Auftrag und der Master-Prompt sind auf Englisch.
- **Desktop-Version (Alpha)** für Linux, Windows und macOS per Docker: dieselbe Oberfläche im Browser, lokal unter 127.0.0.1, verschlüsselt, `.dksafe` austauschbar.
- **Testdaten-Ordner** zum Ausprobieren ohne eigenen Broker (6 Broker, 2 Jahre, alles erfunden).
- Hinweis „Community-Server auf Discord – folgt“.

## 0.45 – 14.11.2026
- **Neuer Name: Depot-Kompass.**
- **Neue Paket-Kennung `app.depotkompass`:** Die App muss einmal neu installiert werden. Vorher in der alten Version eine `.dksafe`-Sicherung oder den ZIP-Export anlegen und danach in der neuen App einlesen – alte Sicherungen und Exporte werden weiter erkannt.
- **Credits:** alle genutzten fremden Bausteine (Tesseract OCR, Apache-2.0) und Datenquellen (Yahoo Finance, Onvista, Google News, OpenRouter).
- **Unterstützen:** Bereich für anonyme Spenden mit Kopier-Knopf (Adressen folgen zum Release).
- Englische Übersetzung für Credits und Unterstützen.
- Sicherheits-Durchsicht vor der Veröffentlichung: keine Schlüssel, Passwörter oder Keystores im Code und im Verlauf; Schutzliste (.gitignore) erweitert.
- Vorbereitung für F-Droid und IzzyOnDroid: Store-Texte, Symbol und Screenshots auf Deutsch und Englisch; keine Google- oder Play-Dienste.
- README auf Deutsch und Englisch.

## 0.44 – 13.11.2026
- **Originale aufheben:** jede importierte Datei (CSV, PDF, Screenshot) bleibt in der App (mit App-PIN verschlüsselt); „Aus dem Original neu einlesen“.
- **Alles exportieren als verschlüsselte ZIP** (AES-256, Sicherungs-Passwort): Daten + alle Originale nach Depot sortiert – am PC mit 7-Zip öffnen; in der App wiederherstellen.

## 0.43 – 13.11.2026
- Long/Short bei Zertifikaten erkannt (Name, Screenshot, Onvista) und in der Position wählbar.
- Kalender: Earnings antippen → Ergebnis je Aktie (tatsächlich/erwartet, Überraschung) mit „Aktualisieren“; vergangene Termine bleiben sichtbar.
- Fehler behoben: Zertifikate wurden beim Bearbeiten der Position zur „Aktie“.

## 0.42 – 13.11.2026
- **Screenshots einlesen:** Screenshot einer ausgeführten Trade-Republic-Order (Kauf/Verkauf) wählen – die Texterkennung läuft komplett auf dem Handy, ohne Internet. Gegenprobe Stück × Kurs ± Kosten = Summe.
- Der vollständige Export ersetzt später die Screenshot-Buchungen automatisch (keine Doppelten).
- **Zertifikate, Optionsscheine, Anleihen:** von Hand mit ISIN oder WKN eintragen; „Kurse & Daten aktualisieren“ holt ihren Kurs über Onvista.

## 0.41 – 13.11.2026
- Sprache nur noch unter ⚙️ → Einstellungen (ab Werk Deutsch).
- Import-Knöpfe heißen „CSV- oder PDF-Datei“.
- **Importe verwalten:** ⚙️ → Buchungen → Importe: einen ganzen Import in ein anderes Depot verschieben oder zurücknehmen; einzelne Buchungen verschieben.

## 0.40 – 13.11.2026
- Einführung und PIN-Bildschirm auch auf Englisch.
- Datenschutz-Seite: Hinweis zum Mail-Knopf.

## 0.39 – 12.11.2026
- Zurückschalten von Englisch auf Deutsch repariert (untere Leiste blieb englisch).

## 0.38 – 11.11.2026
- **Englisch** als zweite Sprache (alle Seiten, Meldungen, Rückfragen; die KI antwortet passend).
- **Kalender:** Käufe 🛒 und Verkäufe 🏷️ je Tag und Wert, abschaltbar.
- Kalender: keine kommenden Ex-Tage mehr für Werte, die nicht mehr im Bestand sind.
- **Fingerabdruck entfernt** – private Finanzdaten nur mit PIN (löste beim Einrichten einen Absturz aus).

## 0.37 – 11.11.2026
- ✨ KI als eigener Knopf in der unteren Leiste.
- Kontakt-Adresse und „Fehler melden“ per Mail; Kennzeichnung „Alpha“.
- Untere Leiste bei großer Schrift sauber gekürzt.

## 0.36 – 11.11.2026
- KI bekommt nur Name, Art, Einstiegskurs und Long/Short (Anteile in % nur auf Wunsch).
- Neues Vektor-Logo, scharf in jeder Größe.

## 0.35 – 11.11.2026
- **KI-Fragen zum Portfolio:** Portfolio-Check, Positionen im Minus, Gewinne mitnehmen?, Wert auflösen und umgewichten, eigene Frage – Vorschau des gesendeten Textes.
- **Depot/Person wechseln** auf Übersicht, Positionen, Kalender und KI: ‹ › oder wischen.
- „Über die App“ mit Credits.

## 0.32 – 0.34 – 11.11.2026
- **PDF-Import** für Kontoauszüge von Trade Republic, Revolut, Smartbroker+, Scalable, Sparkasse und anderen Banken; Kraken (Kontoauszug, Monatsauszug, Ledger, Bestand, Kaufbeleg).
- **Gegenprobe** in der Vorschau: stimmt der Kontostand mit dem Auszug?
- Doppelte Buchungen aus verschiedenen Exporten werden erkannt.

## 0.31 – 11.11.2026
- Erster PDF-Import (eigener Leser, offline, ohne Fremd-Bibliothek): Kraken-Kontoauszug und PDF-Tabellen.

## 0.30 – 08.11.2026
- Komplett-Durchgang: jeder Knopf jeder Seite automatisch getestet, Kalender-Test.
- Kalender und „Demnächst“ beachten die Personen-Auswahl.

## 0.28 – 0.29 – 08.11.2026
- **Hebel- und Positionsgrößen-Rechner** mit Chart (Einstieg, Knock-out, Stop, Ziel), als Notiz speicherbar.

## 0.24 – 0.27 – 08.11.2026
- Chart erscheint in jeder Depot-Art; Zeiträume 1W bis Alles.
- Kraken-App „Aktivitäten“; Transfers (z. B. Challenges) als Verlust.
- **Jede CSV** über „Spalten zuordnen“, auch Kontoauszüge.
- **Personen/Haushalt**, **Steuer-Übersicht**, Startbestand zurückrechnen.

## 0.16 – 0.23 – 07.11.2026
- Verschlüsselung mit App-PIN, verschlüsselte Sicherung `.dksafe`, Internet abschaltbar.
- Sachwerte, Einstellungen (Design, Verstecken), eigene News-Quellen.
- Übersicht über alle Depots mit Wertverlauf.

## 0.1 – 0.15 – 07.11.2026
- Import Trade Republic, Scalable, Smartbroker+, Kraken, Bitvavo, OKX, Bestandsliste.
- Mehrere Depots, Cash, Kalender (Dividenden, Ex-Tage, Earnings, Haltefristen), Positionen, Heatmap, Watchlist, Notizen, News.
