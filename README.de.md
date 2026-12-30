<p align="center">
  <img src="https://raw.githubusercontent.com/bertel2020/HA-Zeitarchiv/main/custom_components/zeitarchiv/brand/logo.png" alt="Zeitarchiv" width="160">
</p>

<h1 align="center">Zeitarchiv</h1>

<p align="center"><a href="https://bertel2020.github.io/en/projects/zeitarchiv.html">Projektseite (englisch)</a> · <a href="https://bertel2020.github.io/en/">Alle Home-Assistant-Projekte</a></p>

<p align="center">
  Das Langzeitarchiv für Home Assistant.<br>
  <sub>CHARTS · TABELLEN · ENERGIEDASHBOARD · WETTERDASHBOARD · DATENPFLEGE · IMPORT · BACKUP</sub>
</p>

<p align="center">
  <a href="https://github.com/hacs/integration"><img src="https://img.shields.io/badge/HACS-Default-41BDF5.svg" alt="HACS Default"></a>
  <a href="https://github.com/bertel2020/HA-Apps/tree/main/zeitarchiv"><img src="https://img.shields.io/badge/dynamic/yaml?url=https%3A%2F%2Fraw.githubusercontent.com%2Fbertel2020%2FHA-Apps%2Fmain%2Fzeitarchiv%2Fconfig.yaml&query=%24.version&label=app&color=007ec6" alt="App version"></a>
  <a href="https://github.com/bertel2020/HA-Zeitarchiv/releases"><img src="https://img.shields.io/github/v/release/bertel2020/HA-Zeitarchiv?sort=semver&label=integration" alt="Integration release"></a>
  <a href="https://github.com/bertel2020/HA-Zeitarchiv/actions/workflows/validate.yml"><img src="https://github.com/bertel2020/HA-Zeitarchiv/actions/workflows/validate.yml/badge.svg" alt="Validate"></a>
  <a href="https://github.com/bertel2020/HA-Zeitarchiv/actions/workflows/tests.yml"><img src="https://github.com/bertel2020/HA-Zeitarchiv/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/bertel2020/HA-Zeitarchiv" alt="License"></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/bertel2020"><img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00?logo=buy-me-a-coffee&logoColor=black" alt="Buy Me a Coffee"></a>
  <a href="https://ko-fi.com/bertel2020"><img src="https://img.shields.io/badge/Ko--fi-support-FF5E5B?logo=ko-fi&logoColor=white" alt="Ko-fi"></a>
  <a href="https://paypal.me/RobertoMartins"><img src="https://img.shields.io/badge/PayPal-donate-00457C?logo=paypal&logoColor=white" alt="PayPal"></a>
</p>

<p align="center"><em><a href="README.md">English version</a></em></p>

Zeitarchiv bewahrt ausgewählte Werte aus Home Assistant dauerhaft auf und macht
sie über Monate und Jahre vergleichbar: mit eigenen Charts und Tabellen, einem
Energie- und einem Wetterdashboard, Datenpflege und CSV-Export. Es ist eine
einfache Alternative zu InfluxDB und Grafana, bedienbar ohne Abfragesprache.

**Zeitarchiv besteht aus zwei Teilen, die beide installiert werden:**

| Teil | Aufgabe | Installation über |
| --- | --- | --- |
| **[Zeitarchiv-App](https://github.com/bertel2020/HA-Apps/tree/main/zeitarchiv)** | Speichert die Werte und stellt die Oberfläche bereit: Dashboards, Charts, Tabellen, Datenpflege, Backup | App-Store von Home Assistant |
| **Zeitarchiv-Integration** (dieses Repository) | Wählt die Entitäten aus, überträgt ihre Werte an die App und bringt Karte und Sensoren für Home Assistant mit | HACS bzw. Marketplace |

[Neu](#neu) · [Funktionen](#auf-einen-blick) · [Screenshots](#screenshots) · [Installation](#installation) · [Karte im Dashboard](#karte-im-dashboard) · [Dokumentation](#dokumentation) · [Hilfe](#hilfe-und-rückmeldungen)

## Neu

*Kommt mit der nächsten Version von App und Integration (nach 1.71.0 bzw. 1.14.0).*

| | |
| --- | --- |
| 📊 **Charts mit Bereichen** | Mehrere Bereiche untereinander mit gemeinsamer Zeitachse und gemeinsamem Zoom, bis zu 50 Entitäten je Chart |
| 🔎 **Zoomen und weiterklicken** | Zoom-Knöpfe in Charts und Verlauf; ein Klick auf Balken, Linie oder Tabellenwert öffnet die Entität im passenden Zeitraum |
| 🔗 **Eigener Link je Entität** | Vom Verlauf direkt zu Grafana oder zu einer Seite in Home Assistant, mit demselben Zeitraum |
| 🩹 **Zählersprung ausgleichen** | Einen Sprung nach oben aus dem Verbrauch nehmen, ohne gespeicherte Werte zu ändern |
| 🧭 **Verknüpfte Dashboards** | Links neben dem Titel führen zu anderen Dashboards, der gewählte Tag wandert mit |
| 🕘 **Karte: frühere Zeiträume** | Der Datumsauswahl von Home Assistant folgen oder mit Pfeilen blättern |

Alle Änderungen: [App-Changelog](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/CHANGELOG.de.md) · [Integrations-Changelog](CHANGELOG.de.md)

## Auf einen Blick

### Auswerten

- **Charts:** Linie, Balken, Zeitstrahl, auf Wunsch in mehrere Bereiche geteilt, mit Vergleich zu Vorperiode und Vorjahr
- **Tabellen und Dashboards:** Vergleichstabellen mit Summen und Formeln, beliebig viele eigene Dashboards
- **Energiedashboard:** Energiefluss als Sankey, Autarkie, Kosten und CO₂, Langzeitvergleich
- **Wetterdashboard:** aktuelle Werte, Vorjahresvergleich, Niederschlag, Sonne, Kenntage, Heizgradtage

### Daten behalten und pflegen

- **Dauerhaft und kompakt:** unabhängig vom Recorder, abgeschlossene Monate verlustfrei als Parquet mit zstd
- **Änderbar:** Ausreißer, Lücken, Duplikate und Zählerrückgänge erkennen, korrigieren oder ergänzen
- **Schnell:** auch Charts über Jahre laden zügig

### Rein, raus, abgesichert

- **Import:** aus Home Assistant, InfluxDB, VictoriaMetrics, Symcon oder CSV
- **Backup:** prüfbare ZIP-Backups mit Zeitplan; alles, einzelne Entitäten oder nur Einstellungen zurückholen
- **Schnittstellen:** [Export-API](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/api-reference.md#export-api-für-skripte-und-grafana-port-8127) für Skripte und Grafana, Zugriff für KI-Dienste; nur lesend, ab Werk aus
- **Sicherheit:** hinter dem Login von Home Assistant, Schreibzugriff vom Rest getrennt
- **Außerdem:** Demo-Modus mit Vorführdaten; Deutsch und Englisch, sechs weitere Sprachen als Beta

Du kommst von InfluxDB, VictoriaMetrics oder Grafana? Siehe
[Warum Zeitarchiv?](#warum-zeitarchiv)

## Screenshots

<table>
  <tr>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/startseite-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/startseite-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/startseite-light.png" alt="Startseite mit Kennzahlen und Standard-Dashboard" width="270"></picture></a>
      <br><sub><strong>Startseite</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/energiedashboard-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/energiedashboard-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/energiedashboard-light.png" alt="Energiedashboard: Sankey-Energiefluss über einen Monat" width="270"></picture></a>
      <br><sub><strong>Energiedashboard</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/wetterdashboard-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/wetterdashboard-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/wetterdashboard-light.png" alt="Wetterdashboard: aktuelle Werte und Zeiträume im Vergleich zum Vorjahr" width="270"></picture></a>
      <br><sub><strong>Wetterdashboard</strong></sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/energie-langzeit-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/energie-langzeit-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/energie-langzeit-light.png" alt="Energiedashboard, Reiter Langzeit: Zeiträume im Vergleich zum Vorjahr" width="270"></picture></a>
      <br><sub><strong>Energie: Langzeit</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/wetter-langzeit-light.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/wetter-langzeit-light.png" alt="Wetterdashboard, Reiter Langzeit: Kenntage je Jahr" width="270"></a>
      <br><sub><strong>Wetter: Kenntage</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/langzeit-vergleich-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/langzeit-vergleich-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/langzeit-vergleich-light.png" alt="Langzeit-Vergleich: ein Jahr je Linie mit Ø-Linie und Tabelle Jahr × Monat" width="270"></picture></a>
      <br><sub><strong>Langzeit-Vergleich</strong></sub>
    </td>
  </tr>
</table>

<details>
<summary>Weitere Ansichten anzeigen</summary>

<table>
  <tr>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/entitaeten.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/entitaeten.png" alt="Entitätenübersicht mit Suche und Filtern" width="270"></a>
      <br><sub><strong>Entitätenübersicht</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/tabelle.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/tabelle.png" alt="Vergleichstabelle über mehrere Zeiträume" width="270"></a>
      <br><sub><strong>Vergleichstabelle</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/meldungen.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/meldungen.png" alt="Meldungs-Center in der Kopfzeile" width="270"></a>
      <br><sub><strong>Meldungen</strong></sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/datenqualitaet-light.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/datenqualitaet-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/datenqualitaet-light.png" alt="Datenqualität: Ausreißer, Lücken, Duplikate und Zählerrückgänge je Entität" width="270"></picture></a>
      <br><sub><strong>Datenqualität</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/wiederherstellen-assistent-light.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/wiederherstellen-assistent-light.png" alt="Wiederherstellen mit Auswahl: alles, einzelne Entitäten oder nur Einstellungen" width="270"></a>
      <br><sub><strong>Wiederherstellen mit Auswahl</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/energiedashboard-scheme-ha.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/energiedashboard-scheme-ha.png" alt="Energiedashboard im Farbschema Home Assistant" width="270"></a>
      <br><sub><strong>Farbschema „Home Assistant“</strong></sub>
    </td>
  </tr>
</table>

</details>

<sub>Ein Klick öffnet das Bild in voller Größe. Die Oberfläche folgt automatisch Hell oder Dunkel und hat drei Farbschemata: „Zeitarchiv“, „Home Assistant“ und „Modern“. <a href="https://github.com/bertel2020/HA-Apps/tree/main/zeitarchiv/docs/img">Weitere Ansichten</a></sub>

## Zeitarchiv im Video

Zwei unabhängige Kanäle zeigen Zeitarchiv von der Installation bis zu den
Auswertungen:

<table>
  <tr>
    <td align="center" valign="top" width="300">
      <a href="https://www.youtube.com/watch?v=_zp80wayg1Q"><img src="https://i.ytimg.com/vi/_zp80wayg1Q/maxresdefault.jpg" alt="Video von T-Flow Smart Home: Zeitarchiv ausprobiert" width="270"></a>
      <br><strong>Zeitarchiv ausprobiert</strong>
      <br><sub>T-Flow Smart Home · 25 min · September 2026</sub>
      <br><sub>Schritt für Schritt von der Installation bis zum Energiedashboard, mit Auswahl über Labels, Tabellen mit Formeln, Anwesenheit als Zeitstrahl und Backups.</sub>
      <br><br><a href="https://www.youtube.com/watch?v=_zp80wayg1Q"><img src="https://img.shields.io/badge/Video_ansehen-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Video auf YouTube ansehen" height="22"></a>
    </td>
    <td align="center" valign="top" width="300">
      <a href="https://www.youtube.com/watch?v=BHqTi_HnoaA"><img src="https://i.ytimg.com/vi/BHqTi_HnoaA/maxresdefault.jpg" alt="Video von Alles Automatisch: Langzeitdaten ohne InfluxDB und Grafana" width="270"></a>
      <br><strong>Langzeitdaten ohne Grafana</strong>
      <br><sub>Alles Automatisch · 17 min · Dezember 2026</sub>
      <br><sub>Erklärt zuerst, was Home Assistant selbst dauerhaft aufbewahrt und wo Lücken bleiben. Danach folgen Einrichtung, Charts, Vergleichstabellen und Beispiel-Dashboards.</sub>
      <br><br><a href="https://www.youtube.com/watch?v=BHqTi_HnoaA"><img src="https://img.shields.io/badge/Video_ansehen-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Video auf YouTube ansehen" height="22"></a>
    </td>
  </tr>
</table>

<sub>Die Videos zeigen den Stand ihres Erscheinens; einzelne Ansichten können heute anders aussehen.</sub>

## Installation

### 1. App installieren

Die App kommt zuerst: Sie speichert die Daten und stellt den API-Token für die
Integration bereit. Installiert wird sie über den **App-Store** von Home
Assistant, nicht über HACS.

[![App-Repository zu My Home Assistant hinzufügen](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbertel2020%2FHA-Apps)

Falls der Button nicht funktioniert, im App-Store **⋮ → Repositories** öffnen
und genau diese Adresse hinzufügen:

```text
https://github.com/bertel2020/HA-Apps
```

Die Adresse dieser Integration (`HA-Zeitarchiv`) und Links auf einen
Unterordner werden dort als ungültiges Repository abgelehnt.

1. Das Repository hinzufügen, dann **Zeitarchiv** im App-Store (**Einstellungen → Apps → App-Store**) installieren und starten.
2. Zeitarchiv öffnen und unter **Einstellungen → Verbindung** den API-Token kopieren.

### 2. Integration installieren

#### Über HACS (empfohlen)

[![HACS-Repository in My Home Assistant öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=bertel2020&repository=HA-Zeitarchiv&category=integration)

1. Über den Button das Zeitarchiv-Repository in HACS öffnen. Ab Home Assistant 2026.11 ist HACS als **Marketplace** eingebaut; die Schritte sind dieselben.
2. **Zeitarchiv** herunterladen und Home Assistant neu starten.

Alternativ in HACS bzw. im Marketplace unter **Integrationen** nach **Zeitarchiv** suchen.

#### Manuell

Das Verzeichnis `custom_components/zeitarchiv` nach
`/config/custom_components/zeitarchiv` kopieren und Home Assistant neu
starten.

### 3. Verbindung einrichten

[![Zeitarchiv zu My Home Assistant hinzufügen](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=zeitarchiv)

Über den Button oder unter **Einstellungen → Geräte & Dienste → Integration
hinzufügen → Zeitarchiv** die Verbindung anlegen und eintragen:

| Feld | Bedeutung |
| --- | --- |
| Verbindungsname | Frei wählbarer Name, z. B. `Produktivsystem` oder `Testsystem` |
| Host | Erreichbarer Host der Zeitarchiv-App, vorbelegt mit `localhost` |
| Port | Standardmäßig `8127` |
| API-Token | Token aus den App-Einstellungen |

Die Verbindung wird vor dem Speichern geprüft. Ein nicht erreichbarer Host und
ein abgelehnter Token erscheinen als getrennte Fehlermeldungen.

### 4. Entitäten auswählen

Ohne Auswahl wird nichts archiviert. Auf der Zeitarchiv-Integrationskachel
**Konfigurieren → Archivfilter bearbeiten** öffnen und festlegen, was ins Archiv
soll. Am einfachsten geht das mit einem Label: Was es trägt, wird archiviert,
auch später hinzukommende Entitäten. Einzelne Entitäten, Bereiche, Geräte und
Muster lassen sich ergänzen, Ausschlüsse haben immer Vorrang. Entitäten mit
Textwerten (z. B. das Programm einer Waschmaschine) müssen einzeln ausgewählt
werden, Thermostate nicht.

Vorschläge nach Themen macht der **Auswahl-Assistent** in der App, unter
**Entitäten → Auswahl & Verlauf**.

Alle Möglichkeiten: [Archivfilter wählen](https://github.com/bertel2020/HA-Zeitarchiv/blob/main/docs/integration.de.md#archivfilter-wählen).

### Aktualisieren

App und Integration haben eigene Versionsnummern und werden getrennt
aktualisiert: **zuerst die App**, dann die Integration in HACS, danach Home
Assistant neu starten. Die archivierten Daten bleiben dabei erhalten.

**Die App nicht deinstallieren und neu installieren: Beim Deinstallieren löscht
Home Assistant den Datenordner der App.**

## Karte im Dashboard

Die Integration bringt eine Lovelace-Karte mit, eine Ressource muss nicht
eingetragen werden. Im Dashboard **Karte hinzufügen → Zeitarchiv** wählen. Sie
zeigt wahlweise:

- gespeicherte Charts und Vergleichstabellen aus der App
- Entitäten direkt, mit Zeitraum und Darstellung
- Bausteine aus dem Energie- und Wetterdashboard

Dazu kommt ein kleiner Verlauf als Funktion der Standard-Kachelkarte. Die Karte
ist zunächst nur für Administratoren sichtbar; Charts und Tabellen lassen sich
für andere Benutzer freigeben.

Optionen, YAML-Beispiele und Hilfe bei Problemen:
[Karte im Dashboard](https://github.com/bertel2020/HA-Zeitarchiv/blob/main/docs/integration.de.md#karte-im-dashboard).

## Zusammenspiel

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Zeitarchiv/main/docs/img/zusammenspiel-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Zeitarchiv/main/docs/img/zusammenspiel-light.svg">
    <img src="https://raw.githubusercontent.com/bertel2020/HA-Zeitarchiv/main/docs/img/zusammenspiel-light.svg" alt="Home Assistant liefert Werte ausgewählter Entitäten an die Integration. Sie überträgt sie in Paketen an die Zeitarchiv-App, die sie speichert und in ihrer Oberfläche zeigt. Charts und Meldungen gehen über die Integration zurück an das Dashboard." width="720">
  </picture>
</p>

Die Verantwortlichkeiten bleiben bewusst getrennt:

- Die **Integration** entscheidet, welche Home-Assistant-Entitäten gesendet
  werden, und hält Übertragungsfehler von Home Assistant fern.
- Die **App** entscheidet über Auflösung, Aufbewahrung, Speicherung,
  Aggregation und Darstellung. Die Entitäts-Auflösung dient der Darstellung;
  kein eingehender Wert wird verworfen, weil er zu
  dicht auf den vorigen folgt.

## Dokumentation

| Thema | Dokument |
| --- | --- |
| **Bedienung der App** | [Benutzerhandbuch](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/user-guide.md) |
| **Integration im Detail** | [Filter, Karte, Sensoren, Repairs, Offsite-Backup, Token](https://github.com/bertel2020/HA-Zeitarchiv/blob/main/docs/integration.de.md) |
| **App im Detail** | [Speicherung, Backup, Sicherheit, Einstellungen](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/README.de.md) |
| **Technik und Schnittstellen** | [Entwicklerdokumentation](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/README.md) |
| **Neuerungen** | [App-Changelog](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/CHANGELOG.de.md) · [Integrations-Changelog](https://github.com/bertel2020/HA-Zeitarchiv/blob/main/CHANGELOG.de.md) |

## Warum Zeitarchiv?

Der Recorder von Home Assistant ist auf kurze Aufbewahrung ausgelegt, die
Langzeitstatistik speichert verdichtete Werte und nur für geeignete Sensoren.
InfluxDB, VictoriaMetrics und Grafana können mehr, verlangen aber eigene
Komponenten, Abfragen und Pflege. Zeitarchiv ist bewusst weniger universell und
dafür auf Home Assistant zugeschnitten:

- **Kompakt:** Eine lange Historie bleibt klein, ohne zu Durchschnittswerten
  ausgedünnt zu werden.
- **Änderbar:** Ausreißer, Lücken, Duplikate und Zählerrückgänge lassen sich
  nachträglich bereinigen, korrigieren oder ergänzen.
- **Vergleichbar:** Vorperiode, Vorjahr und mehrere Jahre nebeneinander, ohne
  Abfragen zu schreiben.

Der ausführliche Vergleich und die Geschichte dahinter:
[Warum Zeitarchiv? in der App-README](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/README.de.md#warum-zeitarchiv).

## Hilfe und Rückmeldungen

- **Fragen und Ideen:** [Discussions](https://github.com/bertel2020/HA-Apps/discussions)
- **Fehler in der App** (Oberfläche, Charts, Import, Backup): [Issues der App](https://github.com/bertel2020/HA-Apps/issues)
- **Fehler in der Integration** (Übertragung, Filter, Karte, Sensoren): [Issues der Integration](https://github.com/bertel2020/HA-Zeitarchiv/issues)

## Entfernen

1. **Einstellungen → Geräte & Dienste → Zeitarchiv** öffnen, beim Eintrag
   **⋮ → Löschen** wählen. Bei mehreren Verbindungen jede einzeln löschen.
2. Bei Installation über HACS die Integration zusätzlich in HACS entfernen,
   bei manueller Installation den Ordner `/config/custom_components/zeitarchiv`
   löschen.
3. Home Assistant neu starten.

Mit dem Löschen einer Verbindung verschwinden ihr Dienst-Gerät, die Diagnose-
und Health-Sensoren sowie ihre Repair-Karten. Werte, die zu diesem Zeitpunkt
noch in der Warteschlange stehen, werden nicht mehr übertragen.

Das Archiv selbst bleibt unberührt: Alle bereits übertragenen Werte liegen in
der Zeitarchiv-App und bleiben dort erhalten. Wer auch sie entfernen will,
deinstalliert die App getrennt davon. Der API-Token kann in der App unter
**Einstellungen → Verbindung** neu generiert werden, damit der alte nicht
weiter gültig ist.

## Haftungsausschluss

Zeitarchiv ist ein privat entwickeltes, kostenloses Open-Source-Projekt und
wird ohne Gewährleistung oder Garantie bereitgestellt. Die Nutzung erfolgt
auf eigene Verantwortung; insbesondere kann keine Garantie für einen
fehlerfreien Betrieb sowie für die Richtigkeit, Vollständigkeit,
Verfügbarkeit oder den dauerhaften Erhalt gespeicherter Daten übernommen
werden. Erstelle daher regelmäßig unabhängige Backups deiner Daten.

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE).
Copyright 2026 Roberto / bertel2020.
