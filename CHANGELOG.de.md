# Changelog (Deutsch)

> English version: [CHANGELOG.md](CHANGELOG.md)

## 1.16.0 - 2026-12-31

### Neu

- **Lovelace-Karte, Tabellen mit Kalenderjahr** (braucht die passende App-Version):
  - Zeigt die Jahreszahl oben links in der Tabelle
  - Eine Tabelle zum laufenden Jahr mit Monats-, Quartals- oder Jahresspalten blättert mit ‹ › durch die Jahre
  - Eine Tabelle mit festem Jahr zeigt immer dieses Jahr
- **KI-Werkzeug für Zählerstände**:
  - Liest die Zählerstände am Ende eines Tages, nur für freigegebene Zähler und Administratoren
  - Braucht eine App-Version, die das Werkzeug anbietet

### Behoben

- **Lovelace-Karte, Tabellen**: Vergleich auch mit ausgeblendeten Spalten, wie im Editor (braucht die passende App-Version)

## 1.15.0 - 2026-12-30

### Neu

- **Lovelace-Karte**: Frühere Zeiträume ansehen, einstellbar unter „Zeitraum wechseln“ (braucht App 1.72.0)
  - Der Datumsauswahl von Home Assistant auf demselben Dashboard folgen
  - Oder mit eigenen Pfeilen in der Karte blättern
  - Für Charts, Tabellen, Entitäten und Bausteine mit Zeitraum; unter dem Titel steht der gezeigte Zeitraum
- **Lovelace-Karte**: Charts aus der App werden auch mit den neuen Möglichkeiten gezeigt (braucht App 1.72.0)
  - Mehrere Bereiche untereinander, samt Gruppierung, Vergleichen, Anteilen (%) und Werten an Balken
  - Bis zu 50 Entitäten in einem Chart; fällt ein Teil aus, bleibt der Rest sichtbar
  - Charts mit vielen Einheiten haben am Handy nur noch zwei Y-Achsen, Datumsangaben stehen mit Abstand

### Geändert

- **Mehrere Verbindungen**: Der Auswahl-Assistent legt je Verbindung ein eigenes Label an
  - Bisher teilten sich alle das Label „Zeitarchiv“ und archivierten damit auch die Auswahl der anderen
  - Verbindungen, die sich schon ein Label teilen, behalten es; Entitäten der anderen Verbindung werden beim Entfernen nicht mehr angetastet
- **Lovelace-Karte**
  - Uhrzeit- und Datumsformat aus dem Profil von Home Assistant gelten jetzt auch in der Karte, ebenso das Zahlenformat 1'234'567.89
  - „Werte anzeigen“ beschriftet beim Vergleich auch die Balken von Vorperiode oder Vorjahr, wenn alle Zahlen nebeneinander passen

### Behoben

- **Datenübertragung**
  - Stürzt Home Assistant ab, während die App nicht antwortet, gehen höchstens die Werte der letzten Minuten verloren statt aller wartenden
  - Antwortet die App langsam, wartet die Integration bis zu 30 statt 10 Sekunden, bevor sie dieselben Werte noch einmal sendet
  - Text-Zustände, etwa von Klimageräten, gehen nicht mehr verloren, wenn die App beim Start noch nicht erreichbar ist; auch der falsche Reparaturhinweis entfällt
  - Wird eine Entität über Label, Bereich oder Gerät abgewählt, gilt ihr letzter Wert nicht mehr bis zum nächsten Neuladen weiter
  - Unveränderte Werte zählen auch dann als gemeldet, wenn der Sensor sie als Änderung schickt
  - Weniger Last im Leerlauf, und nach einem abgebrochenen Laden läuft nichts im Hintergrund weiter
- **Auswahl-Assistent**
  - „Rückgängig“ erfasst jetzt alle Entitäten eines Auftrags statt nur der ersten 50 (braucht App 1.72.0)
  - Eigenes Entfernen steht nicht mehr zusätzlich als Änderung in Home Assistant im Verlauf
  - Ein offenes Filterformular überschreibt keine Auswahl mehr, die inzwischen in der App getroffen wurde
- **YAML-Import**: Falsch aufgebaute Dateien melden den Fehler verständlich statt „Unbekannter Fehler“
- **Lovelace-Karte**
  - Bausteine folgen der Datumsauswahl von Home Assistant auch ab Version 2026.4, auch wenn der Browser in einer anderen Zeitzone ist
  - Der Tooltip in Diagrammen wird am Handy nicht mehr am linken Rand abgeschnitten
  - Der Tooltip der Energie-Elemente „Anteile“ und „Tageslastprofil“ ist im Dunkelmodus dunkel statt weiß
  - Beim gleitenden Durchschnitt hat der Punkt im Tooltip die Farbe der Linie
  - Diagramme mit fester Auflösung von „1 Tag“ bis „2 Jahre“ folgen dem Kalender, Februar und März oder zwei Tage bei der Zeitumstellung landen nicht mehr in einem Balken
  - Beim Vergleich mit einem Schaltjahr fehlt der Vorjahreswert ab März nicht mehr im Tooltip; ebenso bei Tageswerten nach einer Zeitumstellung
  - Mehr als 10 Entitäten und falsche Angaben in der YAML werden erklärt
  - Der Tastaturfokus bleibt in der Legende stehen, wenn sich die Karte aktualisiert
  - Die Sparkline zeigt bei vorübergehenden Fehlern weiter den letzten Stand
  - Tabellen ohne Titel bleiben mit einer Tipp-Aktion für Screenreader lesbar

## 1.14.0 - 2026-12-26

### Neu

- **Lovelace-Karte**: Eine einzelne Linie über die Legende anzeigen
  - Doppelklick (oder Strg/⌘-Klick) auf einen Legendeneintrag zeigt nur diese Serie, noch einmal zeigt wieder alle
  - Am Handy per langem Drücken

### Geändert

- **Lovelace-Karte**: Mit „Werte anzeigen“ steht bei Balken mit dem Wert 0 keine Zahl mehr; im Tooltip ist die 0 weiterhin zu sehen

### Behoben

- **Energiezähler in MWh**: Werden auf 1 Wh statt auf 1 kWh genau übertragen, Stundenwerte stimmen damit
  - Die Einstellung der Nachkommastellen gilt weiter; Zähler in MWh erhalten drei Stellen mehr
  - Schon gespeicherte Werte bleiben gerundet
- **Lovelace-Karte**: In der Legende ohne Kennzahlen schalten gleitender Durchschnitt und Vorjahr oder Vorperiode jetzt mit ihrer Hauptserie
  - Bisher konnte ein Eintrag durchgestrichen sein, obwohl die Linie zu sehen war, oder eine ausgeblendete Linie kam mit der nächsten Aktualisierung zurück

## 1.13.0 - 2026-12-18

### Wichtig

- **Zeitarchiv-App**: Die App ebenfalls aktualisieren; die neuen Funktionen unten brauchen ihre neue Version
  - Ausfälle bleiben nur aus den Mittelwerten heraus, wenn die App nach Dauer mittelt
  - Nach dem Update der App rechnet sie ältere Mittelwerte im Hintergrund neu, das dauert eine Weile

### Neu

- **Für andere Integrationen**: Energiewerte lassen sich über diese Integration abrufen; braucht ein Zeitarchiv, das sie anbietet
  - Die Monatswerte des Energiedashboards, so können andere ältere Jahre zeigen
  - Die Energie einzelner Energiezähler (zum Beispiel der Wallbox) je Stunde, Tag, Monat oder Jahr, bis zu 16 auf einmal, ohne dass sie im Energiedashboard eine Rolle haben müssen
  - Auf Wunsch ohne die Liste der Lücken; jeder Zähler nennt seine Zählregel
  - Sie können beim Abrufen ihren Namen mitgeben; Zeitarchiv zeigt sie dann unter Einstellungen → Verbindung mit Namen
- **Ausfälle**: Die Integration meldet, wenn ein Messwert-Sensor nicht verfügbar ist, damit diese Zeit im Mittelwert nicht mitzählt
  - Auch für die Zeit, in der Home Assistant aus war
  - Braucht ein Zeitarchiv, das Mittelwerte nach Dauer rechnet; ältere Ausfälle lassen sich nicht nachtragen

### Behoben

- **Lovelace-Karte**
  - „Σ Einschaltungen“ in Tabellen zeigt eine schlichte ganze Zahl, ohne die Einheit „Einschaltungen“
  - Eine Leerzeile wird in einer getauschten Tabelle zu einer leeren Spalte
  - Mit „Werte anzeigen“ laufen die Zahlen in schmalen Balkencharts nicht mehr ineinander
  - Minuten stehen in den Wetter-Elementen als „Min.“

## 1.12.0 - 2026-12-12

### Neu

- **KI-Assistent**: Die Energiebilanz gibt es auch für eine Kalenderwoche (Montag bis Sonntag); braucht Zeitarchiv mit dem Zeitraum „Woche“
- **Lovelace-Karte**: Das Element „Speicher“ zeigt auch für eine Woche die Ladestand-Kurve je Stunde, mit Tagesmarken und Wochentagen
  - Abschaltbar über „Verlauf anzeigen“
  - Braucht Zeitarchiv mit dem Zeitraum „Woche“

### Geändert

- **Polnisch**: Die Lovelace-Karte sagt „Samowystarczalność“ statt „Autarkia“ für Autarkie
- **Lovelace-Karte**: Hinweise in Tabellen (z. B. das „ⓘ“ der laufenden Periode) sind per Tastatur erreichbar und werden von Screenreadern vorgelesen

### Behoben

- **Lovelace-Karte**
  - Zahlen folgen dem Zahlenformat im Profil von Home Assistant, nicht nur der Sprache
  - Jede Karte lädt ihre Daten einmal statt zweimal, das spart Abfragen auf großen Dashboards
  - Donut-Mitte und Zustands-Zeitstrahl passen sich an, wenn sich die Breite ändert (Handy drehen, Seitenleiste, Spaltenwechsel)
  - „Datumsauswahl der Energie folgen“
    - Funktioniert auch, wenn die Energie-Ansicht erst nach der Karte geöffnet wird
    - Rechnet in der Zeitzone von Home Assistant statt der des Browsers
    - Ein gewählter Tag zeigt bei der Heatmap die Woche, in der er liegt
  - Nach einem Ausfall behält die Karte das letzte gute Bild mit Hinweis, auch nach einem Verbindungsabbruch; kommt sie zurück und scheitert, steht eine klare Meldung statt einer leeren Fläche
  - Wetter-Elemente zeigen „Temperatur Max/Min“ wieder auf Deutsch und Englisch
  - Die Lücken-Markierung in der Energie-Matrix ist wieder eine farbige Ecke, und fixierte Spalten scheinen bei halbtransparenten Karten nicht mehr durch
  - Nach einem Update mit gleicher Versionsnummer lädt die Karte die aktuellen Dateien
- **Zeitarchiv-Verlauf**: lädt seine Daten einmal statt zweimal

## 1.11.0 - 2026-12-06

### Neu

- **Lovelace-Karte**
  - Tabellen mit dem neuen Zeitraum-Typ „Quartal“ (ab Zeitarchiv-App mit Quartal) werden mit Hinweis „im laufenden Quartal“ angezeigt
  - Tabellen mit „Achsen tauschen“ erscheinen getauscht wie in der App
  - Zeilen mit der Anzeige „Dauer (hh:mm)“ zeigen Stunden ohne Tage wie in der App
  - Zeitarchiv-Verlauf: neue Farbe „Nach Trend, Anstieg rot (z. B. Verbrauch)“ für Werte, bei denen weniger besser ist
- **Sprachen**: Einrichtung, Optionen und Lovelace-Karte auf Französisch, Spanisch, Portugiesisch (Portugal), Polnisch, Niederländisch und Italienisch
  - Die Karte folgt der Sprache von Home Assistant; andere Sprachen bekommen Englisch
  - Danke an @Locodice67 für den Vorschlag zur französischen Übersetzung; viele seiner Formulierungen sind übernommen

### Geändert

- **Lovelace-Karte**
  - Tabellen, die breiter als die Karte sind, zeigen am Rand einen Verlauf, wo weitere Spalten folgen, und lassen sich per Tastatur rollen
  - Der Kartentitel ist so groß wie bei den anderen Karten von Home Assistant
  - Diagramme aus Dashboard-Bausteinen nutzen im dunklen Thema hellere Farben, wo die bisherigen schlecht zu sehen waren

### Behoben

- **Lovelace-Karte**
  - Der Kartenwähler zeigte die Beschreibung der Karte und den Namen „Zeitarchiv-Verlauf“ auf Englisch
  - Zeitarchiv-Verlauf: Balken mit nur negativen Werten ragten über die Funktion in die Kachel
  - Screenreader: Legendeneinträge sagen, ob eine Serie zu sehen ist; mit Tipp-Aktion bleiben Legende und Tabelle erreichbar; Diagramme aus Dashboard-Bausteinen ohne Titel haben einen Namen

## 1.10.1 - 2026-12-03

### Behoben

- **Übertragung**
  - Ein einzelner Wert `nan` oder `inf` hielt die gesamte Übertragung zur App an; solche Werte werden jetzt übergangen
  - Antwortete die App beim Herunterfahren von Home Assistant nicht, konnten die noch wartenden Werte verloren gehen
- **Optionen**: Entitäts-Muster, Ausschluss-Muster und das letzte Label ließen sich nicht entfernen
- **Auswahl-Assistent**
  - In den Optionen gespeicherte Einstellungen werden nicht mehr überschrieben, während ein Auftrag läuft
  - Netzbezug und Einspeisung aus dem Energie-Dashboard werden wieder erkannt
  - „Entfernen“ meldet keinen Erfolg mehr, wenn die Entität über einen anderen Weg erfasst bleibt
- **Verbindung**: Nach einem nur kurz abgelehnten Token blieben Meldungen, Health-Entitäten und Assistent bis zum Neuladen stehen
- **Karte**
  - Tabellen verloren seit 1.9.0 einen Teil ihrer Gestaltung: Das Info-Zeichen im Spaltenkopf stand als normales „i“ da, Werte waren linksbündig und die Einheit klebte an der Zahl
  - Auf Home Assistant vor 2026.9 verhinderte die Karte den Start der ganzen Integration; jetzt fehlt dort nur die Karte
  - Im Demo-Modus meldet die Karte nicht mehr, die App sei zu alt
  - Editor: Ein Ladefehler bleibt nicht mehr stehen, beim Wechsel der Quelle wird neu geladen
- **Blueprint „Backup hochladen“** (bitte neu importieren)
  - Eine Automation daraus ließ sich nicht anlegen, Home Assistant lehnte sie als ungültig ab
  - Jedes Backup löst die Aktion nur einmal aus

## 1.10.0 - 2026-12-01

### Neu

- **Karte**
  - Schwellenlinien und Farbbereiche aus dem Chart: Linien, Bereiche und die nach Wertebereich eingefärbte Kurve, ohne Beschriftung; bei eingefärbter Kurve zeigt der Punkt in der Legende die Farben als Verlauf (braucht eine App-Version mit Schwellen)

### Geändert

- **Lebenszeichen**: Ein Zähler oder Messwert, der seinen Wert nicht ändert, erreicht die App trotzdem, höchstens alle 30 Minuten je Entität
  - So gilt eine stumme, aber erreichbare Entität in der App nicht mehr als veraltet
  - Die App speichert diese Werte nur bei Entitäten mit Wertänderungsfilter

### Behoben

- **Karte**
  - Zahlen ab 1000 werden auf ganze Zahlen gerundet statt auf vier Stellen (123 456 wurde bisher 123 500)
  - Vergleichstabellen: Ab der 27. Zeile gibt es keinen Zeilenbuchstaben mehr, Formeln rechnen nicht mehr still mit der falschen Zeile
  - Formeln akzeptieren Komma und Punkt als Dezimaltrenner, auch nach einem Wechsel des Zahlenformats

## 1.9.0 - 2026-11-27

### Neu

- **Karte**
  - Tabellen: Dauerformat „TT hh:mm“ pro Zeile (Einstellung „Dauer“)
  - Donut: Eine einzelne An/Aus-Entität teilt den Zeitraum in „An“ und „Aus“ auf
  - Donut: ein Wert in der Mitte (die Summe bzw. der größte Zustand, beim Überfahren einer Scheibe deren Wert), wenn genug Platz ist
  - Schalter: neue Tabellenzeile „Σ Einschaltungen“
  - Schalter: die Anzahl der Einschaltungen erscheint als Punkte auf einer Achse mit ganzen Zahlen

### Geändert

- **Karte**
  - Tabellen: Zusätze in Klammern hinter dem Zeilennamen stehen in einer zweiten Zeile
  - Schalter-Entitäten: Balken und Linien zeigen Dauern (z. B. „2h 7m“) statt nackter Zahlen; in der Legende der An/Aus-Rohwerte entfallen Min, Max und Ø
  - Editor: Das Feld „Stil“ erscheint nur, wo es Balken zu stapeln gibt; beim Stil „Aus“ entfallen Legendengröße und Kennzahlen

## 1.8.0 - 2026-11-24

### Neu

- **Karte**
  - Tabellen: neue Zeilenoption „In Σ-Spalte“ (Automatisch, Ja, Nein); ein Zeitraum ohne Daten zeigt „–“ statt 0
  - Wetterdashboard: die Regendauer steht in einer zweiten Zeile als Stunden bzw. Tage
- **Reparaturen**
  - Eine Reparaturmeldung weist darauf hin, wenn eine Entität eine Einheit meldet, die sich nicht auf die gespeicherte umrechnen lässt (z. B. °C statt °F)

### Behoben

- **Start**: Werte werden erst gesendet, wenn Home Assistant vollständig gestartet ist
  - Direkt nach einem Neustart konnten Entitäten kurz Rohwerte oder „nicht verfügbar“ melden (z. B. Wh, bevor eine geänderte Einheit greift), die im Archiv landeten

## 1.7.0 - 2026-11-20

### Neu

- **Karte**
  - Wetterdashboard: Tagesverlauf als Chart-Baustein; die Wetter-Tabelle zeigt die Raumzahl in den Etagenköpfen und Raumfarben in der Raumzeile
  - Charts: Linienstil „Nur gleitend“ (nur die geglättete Linie)
  - Anteile (%): Bei Balken ohne Stapel auf derselben Achse bleibt die Achse absolut; die Segmente zeigen ihren Anteil, über dem Balken steht die Summe

### Geändert

- **Karte**
  - Farben: die Standardpalette der App im hellen und dunklen Thema statt der Home-Assistant-Farben
  - Legende: Serien, die aus der Legende genommen sind, bleiben auch aus dem Chart und der Statistik draußen
  - Tabellen und Legenden: Schattenregel und Legendenangleichung folgen der App

## 1.6.0 - 2026-11-13

### Neu

- **Karte: Stapel in Charts**: Balken lassen sich in mehrere Stapel gruppieren
  - Stapelname in der Legende, Summe je Stapel im Tooltip
  - Vorjahr und Vorperiode je Stapel, Legende nach Stapeln gruppiert
  - Funktioniert bei Auflösung „Voll“ und horizontal; leere Stapel zeichnen
    ihre Balken nicht mehr einzeln
- **Karte: Linie oder Balken je Serie**: Jede Serie kann als Linie oder Balken
  gezeichnet werden und eine eigene Achse haben
  - Achsenabstand nach Beschriftungsbreite, Rand bei mehreren Achsen je Seite
- **Karte: Tabellen**: Leerzeilen werden unterstützt
- **Karte: Wetterdashboard**: Sonnenstunden-Label im Anteilsmodus

### Geändert

- **Karte: Legende**: Vergleichs- und Ø-gleitend-Serien werden zusammen mit
  ihrer Hauptserie ausgeblendet
- **Karte: Zeitraum**: Die Zeitraumgrenzen folgen der Zeitzone des Servers
- **Dokumentation**: Klarere Installation
  - Die README sagt jetzt gleich am Anfang, dass die Integration die
    Zeitarchiv-App braucht, die getrennt über den App-Store und nicht über
    HACS installiert wird
  - Button zum Hinzufügen des App-Repositorys und die Schritte bis zum API-Token

## 1.5.0 - 2026-11-10

### Neu

- **Karte: Legende**: Die Legende der Chart-Karte lässt sich ausschalten und
  in zwei Größen zeigen
  - Legenden-Stil „Aus“ blendet die Legende ganz aus
  - Legendengröße „Wie im Chart“, „Normal“ oder „Klein“; ohne Angabe gilt die
    Größe des Charts
- **Karte: Weitere Sensoren nach Raum und Etage**: Die Tabelle des
  Wetterdashboards gruppiert die Sensoren nach Raum, die Räume lassen sich
  einklappen und stehen unter ihrer Etage aus Home Assistant (braucht
  Zeitarchiv 1.40.0)
- **Karte: Tabellen**: Die Karte folgt den Tabellen der App
  - Neue Zeilen-Aggregation „Aktueller Wert“, Nachkommastellen der Entität bei
    der Spalte „Auto“
  - Spalten „Heute“ und „Gestern“, Vorjahr-Menü und Spaltenköpfe wie in der
    App, einzelne Jahre mit eigenem Kopf
- **Karte: Charts**: Anpassungen an die App
  - Der Monatsvergleich zeigt höchstens die letzten fünf früheren Jahre, alle
    stehen in der Legende, ältere Jahre blasser
  - Monatsdiagramm mit wählbaren Nachkommastellen
  - Neue Kenntage „Tage ohne Netzbezug“ und „Hohe Einspeisung“, Jahre ohne
    Speicher; Heatmap mit Farbverlauf und Text für leere Felder, der 29.
    Februar in der Jahresmatrix grau
  - Rekorde ohne Mindestlänge des Archivs, mit eigenem Text, wenn noch keine
    vorliegen

## 1.4.2 - 2026-11-08

### Behoben

- **Karte: Datumsauswahl der Energie**: Die Karte folgt dem Datum auch nach
  einem Ansichtswechsel oder dem Bearbeitungsmodus
  - „Diese Woche“ zeigte ab dem vierten Wochentag die Vorwoche
- **Karte: Editor**: Die Einstellungen eines Bausteins (Zeitraum, Rolle, Werte)
  gehen nicht mehr verloren, wenn die Liste der Bausteine nicht geladen werden
  konnte
- **Karte: Tabellen**: Ein Ladefehler erscheint als Fehler statt als leere
  Zellen; die Legende eines vorherigen Charts bleibt nicht mehr unter einer
  Tabelle stehen
- **Karte: Legende**: Nach dem Umschalten eines Eintrags per Tastatur bleibt der
  Fokus erhalten; beim Jahresvergleich gilt das Vorjahr bis zum gleichen Tag
  und das Jahr stimmt auch bei abweichender Zeitzone des Browsers
- **Karte: Dashboard-Bausteine**: Wer kein Administrator ist, sieht den Hinweis,
  dass Bausteine nur Administratoren sehen, statt eines Hinweises auf „Karte
  freigeben“

## 1.4.1 - 2026-11-05

### Geändert

- **Karte: Editor bei Dashboard-Bausteinen**: Die Felder eines Bausteins heißen
  jetzt „Spalten“, „Mit Vorjahr vergleichen“, „Differenz anzeigen“ und so weiter
  statt „columns“, „vorjahr“ und „diff“
  - Kurze Hinweise erklären, was Vorjahr, Differenz, Perioden zurück und die
    Datumsauswahl der Energie bewirken
  - Der Titel nennt als Vorgabe den Namen des Bausteins, bei einer Tabelle den
    der Tabelle
  - Aktualisierung, Höhe und Tippen stehen unter „Weitere Einstellungen“
    eingeklappt, bei allen Quellen der Karte; Aktualisierung und Höhe nennen
    ihren Standard, wenn das Feld leer ist
  - Unter dem Baustein steht ein Satz, was er zeigt
  - Zeitraum, Perioden zurück und die Datumsauswahl der Energie stehen
    zusammen in einem eigenen Abschnitt, Stil und Kennzahlen der Legende
    eingeklappt unter „Legende anpassen“
- **Karte: Beschreibung**: Im Dialog zum Hinzufügen nennt die Karte jetzt auch
  Tabellen und Dashboard-Bausteine

### Behoben

- **Karte: Legende bei einer einzelnen Serie**: „Legende anzeigen“ wirkt jetzt
  auch bei einem Chart mit nur einer Entität. Ohne Angabe bleibt es wie bisher
  ohne Legende
- **Karte: Legende mit Werten bei einem Chart**: Die Chips standen ohne Abstände
  und Rahmen hintereinander („WirkleistungAktuell 574,8 WMin …“), wenn die Karte
  nur ein Chart zeigte. Jetzt sehen sie aus wie auf der Kachel der App

## 1.4.0 - 2026-11-05

### Neu

- **Karte: Dashboard-Bausteine**: Neue Quelle „Dashboard-Baustein“ im
  Karten-Editor. Die Karte zeigt Zeiträume im Vergleich aus dem Energie- und dem
  Wetterdashboard, Jahre × Monate aus der Energie sowie den Monatsvergleich
  (Energie, Wetter), die Jahresübersicht des Wetters, die Anteile und das
  Tageslastprofil der Energie als Diagramm sowie Kennzahlen-Kacheln aus Energie
  und Wetter, mit den Zahlen der App.
  - Im Editor lassen sich Spalten, Vorjahr und Differenz, bei der Matrix und dem
    Monatsvergleich Wert und Jahre, beim Wetter Gruppe oder Kennzahl, bei
    Anteilen, Lastprofil und Energie-Kennzahlen Zeitraum und Versatz, bei den
    Kennzahlen die Werte und den Verlauf wählen
  - Die Energie-Kennzahlen bieten zusätzlich Autarkie, Eigenverbrauch und den
    Speicher an; ohne Auswahl bleiben es die vier Energiemengen
  - Neu ist eine größere Speicher-Karte mit Batterie-Symbol und, bei einem Tag,
    der Kurve des Ladestands
  - Aus dem Langzeit der Energie kommen Rekorde, Kenntage je Jahr und „Was hat
    sich verändert?“ dazu; bei den Kenntagen wählt man Jahre und „bis heute“ oder
    ganze Jahre, bei den Veränderungen die Zahl der Verbraucher
  - Optional folgen Anteile und Lastprofil der Datumsauswahl des
    Energie-Dashboards von Home Assistant; ohne sie gilt der Zeitraum der Karte
  - Nur Administratoren sehen Bausteine; ist ein Baustein in der App nicht
    eingerichtet, sagt die Karte es
  - Braucht die aktuelle App; mit einer älteren meldet die Karte, dass die App
    zu alt ist

- **Karte: Legende mit Werten**: Die Karte zeigt unter dem Chart wie die
  Dashboard-Kachel der App Chips oder eine Tabelle mit Aktuell, Min, Max,
  Durchschnitt und Summe. Ein Klick auf einen Eintrag blendet die Serie ein oder
  aus.
  - Im Karten-Editor lassen sich Stil und Kennzahlen unter „Legende anzeigen“
    wählen; leer heißt wie im Chart
  - Auf einer schmalen Karte zeigt „Wie im Chart“ Chips statt einer Tabelle
  - Die Legende mit Werten braucht die aktuelle App; mit einer älteren bleibt es
    bei der Legende mit Namen

## 1.3.3 - 2026-11-03

### Behoben

- **Nichts geht beim Herunterfahren oder Neuladen verloren**: Waren Zustände
  noch nicht an die App übertragen, etwa weil sie nicht erreichbar war, gingen
  sie bei einem Neustart von Home Assistant oder beim Neuladen der Integration
  verloren. Sie werden jetzt gesichert und beim nächsten Start nachgesendet.

- **Reauth bei abgelehntem Token**: Der Hinweis zur erneuten Anmeldung erscheint
  jetzt auch, wenn gerade nichts zu schreiben ist.

- **Karte, Tastatur und Aufräumen**: Enter oder Leertaste auf einem
  Legendeneintrag löst nicht mehr die Tippaktion der Karte aus und schaltet
  die Serie wie gewohnt um. Wird die Karte entfernt, während Daten laden,
  zeichnet sie nicht mehr ins Leere. Jahres-, Monats- und Tagesgrenzen folgen
  der Zeitzone des Servers.

### Geändert

- **Geringere Last**: Zustandsänderungen werden im Event-Loop gefiltert statt im
  Thread-Pool, und der Stand „zuletzt gesendet“ wird seltener geschrieben (schont
  SD-Karten).

- **KI-Zugriff, Benutzerkonten**: Wer sich mit einem Konto ohne
  Administratorrechte verbindet (zum Beispiel ein Familienkonto), bekommt die
  Werkzeuge für einzelne Entitäten nicht mehr angeboten, wie bei der Karte.
  Energieübersicht und Meldungen stehen weiter zur Verfügung. Administratoren
  und der lokale Gesprächsagent von Home Assistant sind nicht betroffen.

## 1.3.2 - 2026-11-01

### Behoben

- **Zeitarchiv-Karte unter Home Assistant 2026.10**: Die Karte fehlte im
  Kartenwähler und im Dashboard oder erschien nur zufällig (Konsole: „Custom
  element not found: zeitarchiv-card“), je nach Browser und Ladezeitpunkt. Die
  Ursache liegt im Frontend von Home Assistant 2026.10 und ist ab 2026.11
  behoben. Die Karte und die Sparkline melden sich jetzt nach dem Start der App
  bei Bedarf noch einmal an und funktionieren damit auch unter 2026.10.

## 1.3.1 - 2026-11-01

### Behoben

- **Zeitarchiv-Karte, Wh und kWh**: Serien in Wh und kWh im selben Chart landeten
  auf zwei getrennten Achsen mit eigener Skala und waren nicht vergleichbar. Sie
  teilen sich jetzt eine Achse in der größten vorkommenden Einheit; reine
  Wh-Charts bleiben in Wh.
- **Zeitarchiv-Karte**: Die Dateien der Karte werden nicht mehr bis zu 31 Tage
  im Browser zwischengespeichert. Nach einem Update bleibt dadurch seltener
  eine alte Kartenversion hängen, die im Kartenwähler nur einen Ladekreis
  zeigt. In der Dokumentation steht jetzt, was in dem Fall zu tun ist.

## 1.3.0 - 2026-10-31

### Neu

- **Zeitarchiv-Karte für Lovelace** (`custom:zeitarchiv-card`, braucht
  die Zeitarchiv-App ab 1.12.0): Zeigt ein gespeichertes
  Chart oder eine gespeicherte Tabelle des Zeitarchivs direkt im Dashboard, im
  Hell- und Dunkelmodus und mit den Beschriftungen der Home-Assistant-Sprache.
  Die Karte lässt sich im Karteneditor einrichten; im Kartenwähler zeigt sie
  schon eine Vorschau mit deinem ersten Chart. Im Abschnitts-Layout nimmt sie
  die volle Breite und ihre Höhe selbst. Screenreader lesen zu jedem Diagramm
  Namen und Werte vor. Beim Tippen führt die Karte auf Wunsch eine Aktion von
  Home Assistant aus, zum Beispiel ein anderes Dashboard öffnen. Zuerst die App
  aktualisieren, dann die Integration.
  - **Für alle Benutzer freigeben**: Standardmäßig sehen nur Administratoren die
    Karte. In den Einstellungen der Integration unter **Karte freigeben**
    wählst du Charts und Tabellen, die jeder angemeldete Benutzer sieht, zum
    Beispiel auf einem Wandtablet. Entitäten direkt bleiben Administratoren
    vorbehalten.
  - **Entitäten direkt**: Statt eines gespeicherten Charts lassen sich bis zu
    zehn archivierte Entitäten mit Zeitraum und Darstellung wählen.
  - **Darstellungen**: Linien, Balken, gestapelt und in Prozent, Vergleich mit
    Vorperiode oder Vorjahr, Zeitstrahl, Zustände, Heatmap und Donut.
  - **Ausfälle**: Ist die App nicht erreichbar, zeigt die Karte den letzten
    Stand mit Hinweis und versucht es mit wachsendem Abstand erneut.
- **Sparkline für Kachelkarten**: Als zusätzliche Funktion der normalen
  Home-Assistant-Kachelkarte zeigt eine kleine Sparkline den Verlauf einer
  archivierten Zahlen-Entität (24 Stunden, 7 oder 30 Tage). Sie ist für alle
  Benutzer sichtbar.

## 1.2.1 - 2026-10-25

### Behoben

- **Thermostate fehlten bei Auswahl über Label, Gerät oder Bereich**:
  Heizkörperthermostate und andere Klimageräte (`climate`) werden jetzt auch
  dann archiviert, wenn du sie über ein Label, ein Gerät, einen Bereich oder
  ein Muster auswählst. Ihr Zustand (z. B. „heat“, „auto“, „off“) ist Text und
  wurde bisher nur bei Einzelauswahl übernommen. Andere Textentitäten
  erfasst weiterhin nur die Einzelauswahl.

## 1.2.0 - 2026-10-25

### Neu

- **Auswahl-Assistent**: Zusammen mit der Zeitarchiv-App lassen sich Entitäten
  jetzt dort auswählen statt in den Optionen der Integration.
  - **Katalog**: Die Integration schickt der App eine Liste der archivierbaren
    Entitäten mit Name, Art, Gerät und Bereich, ohne Messwerte. Das geschieht
    höchstens alle zehn Minuten und nur, wenn die App es unterstützt.
  - **Übernehmen**: Bestätigte Vorschläge setzt die Integration innerhalb etwa
    einer Minute um, standardmäßig über das Label „Zeitarchiv“ in Home
    Assistant (wirkt ohne Neustart), alternativ als Einzel-ID. Textentitäten und
    Entitäten ohne Registry-Eintrag gehen immer als Einzel-ID. Neu ausgewählte
    Entitäten senden ihren aktuellen Zustand sofort nach.
  - **Ausschließen und Muster**: Die App kann Entitäten ausschließen und wieder
    aufnehmen sowie Muster wie `sensor.shelly_plug_*` hinzufügen und entfernen.
    Textentitäten erfasst ein Muster weiterhin nicht.
  - **Herkunft**: Die Integration merkt sich, was der Assistent ausgewählt hat,
    und erkennt Änderungen, die du in Home Assistant machst, auch an Labels,
    Bereichen und Geräten. Die App zeigt sie im Verlauf.
- Braucht die Zeitarchiv-App ab 1.11.0. Mit einer älteren läuft alles wie zuvor.

## 1.1.0 - 2026-10-22

### Neu

- **KI-Zugriff**: Zeitarchiv steht als API für den MCP Server von Home
  Assistant bereit. Claude, ChatGPT oder der Gesprächsagent von Home Assistant
  können damit Fragen zum Archiv beantworten, rein lesend. Welche Werkzeuge
  und Texte angeboten werden, bestimmt die App unter Einstellungen →
  KI-Zugriff; Ein- und Ausschalten wirkt ohne Neustart von Home Assistant.
  Braucht die Zeitarchiv-App ab 1.9.0.
- **Zustände**: Entitäten, die Text statt einer Zahl liefern (z. B. ein
  Thermostat mit „Heizen“/„Leerlauf“), werden an die App übertragen, wenn sie
  einzeln ausgewählt sind, auch „nicht verfügbar“. Braucht die App ab 1.9.0;
  bei einer älteren App erscheint wie bisher eine Reparatur-Karte samt
  Binärsensor „Nicht archivierbare Entitäten“. Werden Werte verworfen, weil
  der Typ nicht passt oder eine Entität mehr als 50 Zustände liefert, meldet
  eine Reparatur-Karte das.
- Lichter, Ventilatoren, Automationen, Skripte, Fernbedienungen, Sirenen,
  Luftbefeuchter, Updates und Kalender werden wie Schalter (an/aus)
  übertragen. Bisher kamen sie nicht in der App an.

### Geändert

- Ein abgelehnter Token beim Start löst jetzt die erneute Anmeldung aus,
  statt still nichts zu übertragen.
- Dieselbe Verbindung (gleicher Host, Port und Token) lässt sich nicht
  zweimal einrichten. Beim Entfernen einer Verbindung wird ihr gemerkter
  Übertragungsstand mit gelöscht.
- Fällt die App aus, meldet die Integration das einmal und die
  Wiederherstellung einmal, statt alle zehn Minuten zu warnen.

## 1.0.0 - 2026-10-19

### Geändert

- Neues Icon und Logo, passend zum neuen Logo der Zeitarchiv-App.

### Behoben

- Lehnte die App ein einzelnes Ereignis ab, etwa wegen eines Texts mit mehr
  als 255 Zeichen, blieb die ganze Übertragung daran hängen: Die
  Warteschlange lief voll, und neue Zustandsänderungen aller Entitäten gingen
  verloren. Überlange Texte werden jetzt gekürzt, und ein abgelehnter Batch
  wird verworfen, statt die übrigen aufzuhalten.

## 0.20.0 - 2026-10-11

### Neu

- Der Sensor **Letztes Backup** zeigt jetzt auch den Stand der Kopie auf dem
  externen Backup-Ziel der App (Netzwerkspeicher oder WebDAV): als Attribute
  `external_status`, `external_target` und `external_finished_at`. Ohne
  externes Ziel oder mit einer älteren App sind sie leer.
- Der Binary-Sensor **Backup fehlgeschlagen** schaltet jetzt auch, wenn die
  Übertragung auf das externe Ziel scheitert. Das lokale Backup ist dann in
  Ordnung, die App versucht die Übertragung beim nächsten Backup erneut.
- Die Blueprint-Beschreibung für den Backup-Upload ist angepasst: NFS, SMB und
  WebDAV übernimmt die App selbst, das Blueprint bleibt für andere Ziele wie
  S3 oder Cloud-Dienste.

## 0.19.0 - 2026-10-07

### Neu

- Die Integration übermittelt die Sprache von Home Assistant an die
  Zeitarchiv-App (Header `Accept-Language`). Fehlermeldungen der App
  erscheinen dadurch in der Sprache deiner Home-Assistant-Installation
  (Deutsch oder Englisch).

## 0.18.2 - 2026-09-15

### Geändert

- **Wartungshinweis** erkennt jetzt zusätzlich eine hohe Duplikatquote bei
  der Datenübertragung.

### Behoben

- Ein Neuladen (z. B. nach einer Änderung der Filter-Einstellungen) sendete
  bislang den aktuellen Zustand jeder erfassten Entität erneut, auch ohne
  echte Änderung — bei vielen Entitäten konnte das die verbundene App
  kurzzeitig überlasten. Die Integration merkt sich jetzt, was zuletzt
  erfolgreich übertragen wurde, und überspringt unveränderte Werte.

## 0.18.1 - 2026-09-11

### Neu

- **Wartungshinweis** erkennt jetzt zusätzlich eine empfohlene
  Index-Optimierung.

### Geändert

- Binary-Sensor „Entitäten inaktiv" heißt jetzt „Inaktive Entitäten
  erkannt".

### Entfernt

- Repair-Hinweis „Zeitarchiv-Import fehlgeschlagen": ein Import läuft
  interaktiv in der App, sein Ergebnis ist dort direkt sichtbar.

### Behoben

- Der Sensor **Betriebsmodus** zeigte sich selbst „Nicht verfügbar",
  sobald die verbundene App in den Demo-Modus wechselte. Er zeigt jetzt
  zuverlässig „Demo"; die Health-Sensoren zeigen währenddessen „Unbekannt"
  statt fälschlich „Aus".

## 0.18.0 - 2026-09-09

### Neu

- Schaltet die verbundene App in den Demo-Modus um, löst das bei
  bestehenden Verbindungen keinen unnötigen Reauth-Dialog mehr aus. Die
  Integration erkennt den Grund selbst und pausiert stattdessen ruhig
  (sichtbar unter Einstellungen → Repairs), bis die App zurück auf
  Produktiv geschaltet wird — dann sendet die Verbindung von selbst
  wieder, ohne dass etwas nachgepflegt werden muss.

## 0.17.0 - 2026-09-09

### Neu

- `device_tracker`- und `person`-Entitäten sind jetzt archivierbar. Sie
  gelten wie Schalter: „Zuhause" wird als „an" gewertet, jeder andere
  Zustand (unterwegs oder eine benannte Zone) als „aus".
- Neuer Sensor **Betriebsmodus** am Zeitarchiv-Gerät zeigt, ob die
  verbundene App-Instanz gerade produktiv oder im Demo-Modus läuft (siehe
  App-Dokumentation) — nützlich, um in Automationen oder per Blick aufs
  Dashboard eine Vorführinstanz von der echten Anlage zu unterscheiden.

## 0.16.0 - 2026-09-08

### Neu

- Neuer Sensor **Letztes Backup** am Zeitarchiv-Gerät (Zeitpunkt, Dateiname,
  Größe) sowie ein importierbares Automations-Blueprint, um Backups darüber
  automatisch an ein externes Ziel zu kopieren (z. B. mit `rclone`) — siehe
  README, Abschnitt "Offsite-Backup per Automation".

## 0.15.1 - 2026-09-03

### Geändert

- Die neue App-Meldung für knappen Host-Speicherplatz fließt jetzt durch
  dieselbe Rückkopplung wie die übrigen Health-Zustände: ab kritischem
  Füllstand als Home-Assistant-Repair, bereits ab der Warnstufe als Teil des
  gebündelten `binary_sensor`-Wartungshinweises.

## 0.15.0 - 2026-09-03

### Neu

- Neue Health-Entities (`binary_sensor`) am Zeitarchiv-Gerät: fehlgeschlagenes
  Backup, lange inaktive Entitäten sowie ein gebündelter Wartungshinweis
  (Speicherabgleich, Aufbewahrung, Aufräumen empfohlen) — direkt in
  Automationen nutzbar.
- Kritische Zustände (fehlgeschlagenes Backup/Aufbewahrung/Import, lange
  inaktive Entitäten, veraltete Integration) erscheinen zusätzlich als
  Home-Assistant-Repair unter Einstellungen → Repairs.
- Die Integration schickt ihre Version bei jeder Anfrage an die App mit; die
  App zeigt sie in ihren Verbindungs-Einstellungen an und weist auf
  veraltete Integrationsversionen hin.

## 0.14.0 - 2026-08-30

### Neu

- Labels sind die bevorzugte Archivfilter-Auswahl. Direkt gelabelte Entitäten
  sowie Entitäten gelabelter Geräte und Bereiche werden bei folgenden
  Zustandsänderungen ohne erneutes Speichern erfasst.
- Der Archivfilter verwendet native, einklappbare Home-Assistant-Bereiche und
  zeigt die konfigurierten Nachkommastellen auch in Vorschau und Übersicht.

### Geändert

- Domainfilter wurden entfernt. Gespeicherte Domainauswahlen und ältere
  YAML-Exporte werden einmalig in aktuell bekannte Entity-IDs umgewandelt.
- Das portable Filterformat wurde auf Version 3 angehoben; Version 1 und 2
  bleiben importierbar.

## 0.13.0 - 2026-08-29

### Neu

- Die Anzahl der bei der Übertragung verwendeten Nachkommastellen (0–3) ist
  im Options-Flow unter **Archivfilter bearbeiten** einstellbar, inklusive
  Empfehlung und Hinweis auf die Auswirkung auf den Speicherverbrauch in der
  App. Der bisherige Festwert von drei Nachkommastellen bleibt der Standard.

## 0.12.0 - 2026-08-25

### Behoben

- Das Logo in der von HACS gerenderten README verwendet eine absolute
  Raw-GitHub-URL und wird dadurch unabhängig vom Basis-Pfad des Renderers
  geladen.

## 0.11.0 - 2026-08-25

### Neu

- Archivfilter unterstützen Einschluss- und Ausschlussmuster mit `*` und `?`.
- Vor dem Speichern zeigt der Options-Flow die tatsächlich aufgelösten,
  derzeit zustandslosen und ausgeschlossenen Entity-IDs an; damit werden auch
  alle Entitäten ausgewählter Bereiche und Geräte sichtbar.
- Derselbe Entitätenreport kann über einen eigenen Eintrag im Einstellungsmenü
  jederzeit für die gespeicherten Filter geöffnet werden.

## 0.10.0 - 2026-08-25

### Neu

- Beim Laden oder Neuladen eines Integrationseintrags werden die aktuellen
  Zustände aller passenden Entitäten sofort an die Zeitarchiv-App übertragen.

### Geändert

- Numerische Werte werden vor der Übertragung auf maximal drei
  Nachkommastellen begrenzt.
