<p align="center">
  <img src="https://raw.githubusercontent.com/bertel2020/HA-Zeitarchiv/main/custom_components/zeitarchiv/brand/logo.png" alt="Zeitarchiv" width="160">
</p>

<h1 align="center">Zeitarchiv</h1>

<p align="center"><a href="https://bertel2020.github.io/en/projects/zeitarchiv.html">Project page</a> · <a href="https://bertel2020.github.io/en/">All Home Assistant projects</a></p>

<p align="center">
  The long-term archive for Home Assistant.<br>
  <sub>CHARTS · TABLES · ENERGY DASHBOARD · WEATHER DASHBOARD · DATA MAINTENANCE · IMPORT · BACKUP</sub>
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

<p align="center"><em><a href="README.de.md">Deutsche Version</a></em></p>

Zeitarchiv keeps selected values from Home Assistant permanently and makes them
comparable across months and years: with your own charts and tables, an energy
and a weather dashboard, data maintenance and CSV export. It is a simple
alternative to InfluxDB and Grafana that needs no query language.

**Zeitarchiv consists of two parts, and you install both:**

| Part | Job | Installed through |
| --- | --- | --- |
| **[Zeitarchiv app](https://github.com/bertel2020/HA-Apps/tree/main/zeitarchiv)** | Stores the values and provides the interface: dashboards, charts, tables, data maintenance, backup | Home Assistant app store |
| **Zeitarchiv integration** (this repository) | Selects the entities, sends their values to the app and adds the card and sensors to Home Assistant | HACS or the Marketplace |

[New](#new) · [Features](#at-a-glance) · [Screenshots](#screenshots) · [Installation](#installation) · [Dashboard card](#dashboard-card) · [Documentation](#documentation) · [Help](#help-and-feedback)

## New

*Coming with the next version of the app and the integration (after 1.71.0 and 1.14.0).*

| | |
| --- | --- |
| 📊 **Charts with panels** | Several panels below each other with a shared time axis and zoom, up to 50 entities per chart |
| 🔎 **Zoom and click through** | Zoom buttons in charts and history; clicking a bar, a line or a table value opens the entity in the matching period |
| 🔗 **Custom link per entity** | From the history straight to Grafana or a page in Home Assistant, for the same period |
| 🩹 **Offset a counter jump** | Take an upward jump out of the consumption without changing stored values |
| 🧭 **Linked dashboards** | Links beside the title lead to other dashboards, the selected day carries over |
| 🕘 **Card: earlier periods** | Follow the date selection of Home Assistant or step with arrows |

All changes: [app changelog](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/CHANGELOG.md) · [integration changelog](CHANGELOG.md)

## At a glance

### Analyze

- **Charts:** line, bar, timeline, optionally split into several panels, compared with the previous period and year
- **Tables and dashboards:** comparison tables with sums and formulas, any number of your own dashboards
- **Energy dashboard:** energy flow as a Sankey diagram, self-sufficiency, costs and CO₂, long-term comparison
- **Weather dashboard:** current values, comparison with last year, precipitation, sun, characteristic days, heating degree days

### Keep and maintain data

- **Permanent and compact:** independent of the recorder, completed months stored losslessly as Parquet with zstd
- **Editable:** detect, correct or add to outliers, gaps, duplicates and counter decreases
- **Fast:** charts spanning years still load quickly

### In, out, secured

- **Import:** from Home Assistant, InfluxDB, VictoriaMetrics, Symcon or CSV
- **Backup:** verifiable ZIP backups on a schedule; restore everything, single entities or just the settings
- **Interfaces:** [export API](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/en/api-reference.md#export-api-for-scripts-and-grafana-port-8127) for scripts and Grafana, access for AI services; read-only, off by default
- **Security:** behind the Home Assistant login, write access separated from the rest
- **Also:** demo mode with showcase data; German and English, six more languages as a beta

Coming from InfluxDB, VictoriaMetrics or Grafana? See
[Why Zeitarchiv?](#why-zeitarchiv)

## Screenshots

<table>
  <tr>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/overview.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/overview-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/overview.png" alt="Home page with key figures and default dashboard" width="270"></picture></a>
      <br><sub><strong>Home page</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/energy-dashboard.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/energy-dashboard-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/energy-dashboard.png" alt="Energy dashboard: Sankey energy flow over one month" width="270"></picture></a>
      <br><sub><strong>Energy dashboard</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/weather-dashboard.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/weather-dashboard-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/weather-dashboard.png" alt="Weather dashboard: current values and periods compared with last year" width="270"></picture></a>
      <br><sub><strong>Weather dashboard</strong></sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/energy-long-term.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/energy-long-term-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/energy-long-term.png" alt="Energy dashboard, Long-term tab: periods compared with last year" width="270"></picture></a>
      <br><sub><strong>Energy: long-term</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/weather-long-term.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/weather-long-term.png" alt="Weather dashboard, Long-term tab: characteristic days per year" width="270"></a>
      <br><sub><strong>Weather: characteristic days</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/long-term-comparison.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/long-term-comparison-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/long-term-comparison.png" alt="Long-term comparison: one line per year with average line and year × month table" width="270"></picture></a>
      <br><sub><strong>Long-term comparison</strong></sub>
    </td>
  </tr>
</table>

<details>
<summary>Show more views</summary>

<table>
  <tr>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/entities.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/entities.png" alt="Entity overview with search and filters" width="270"></a>
      <br><sub><strong>Entity overview</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/table-2.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/table-2.png" alt="Comparison table across several periods" width="270"></a>
      <br><sub><strong>Comparison table</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/notices.png"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/notices-dark.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/notices.png" alt="Notice center in the header" width="270"></picture></a>
      <br><sub><strong>Notices</strong></sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/housekeeping.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/housekeeping.png" alt="Housekeeping: inactive entities and duplicates" width="270"></a>
      <br><sub><strong>Housekeeping</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/statistics.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/statistics.png" alt="Statistics: inventory, growth and storage usage" width="270"></a>
      <br><sub><strong>Statistics</strong></sub>
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/img/en/energy-dashboard-scheme-ha.png"><img src="https://raw.githubusercontent.com/bertel2020/HA-Apps/main/zeitarchiv/docs/img/en/energy-dashboard-scheme-ha.png" alt="Energy dashboard in the Home Assistant color scheme" width="270"></a>
      <br><sub><strong>"Home Assistant" color scheme</strong></sub>
    </td>
  </tr>
</table>

</details>

<sub>Click an image to open it in full size. The interface follows light or dark automatically and has three color schemes: "Zeitarchiv", "Home Assistant" and "Modern". <a href="https://github.com/bertel2020/HA-Apps/tree/main/zeitarchiv/docs/img/en">More views</a></sub>

## Zeitarchiv on video

Two independent channels walk through Zeitarchiv, from installation to analysis
(videos in German):

<table>
  <tr>
    <td align="center" valign="top" width="300">
      <a href="https://www.youtube.com/watch?v=_zp80wayg1Q"><img src="https://i.ytimg.com/vi/_zp80wayg1Q/maxresdefault.jpg" alt="Video by T-Flow Smart Home: trying out Zeitarchiv" width="270"></a>
      <br><strong>Trying out Zeitarchiv</strong>
      <br><sub>T-Flow Smart Home · 25 min · September 2026</sub>
      <br><sub>Step by step from installation to the energy dashboard, including selection via labels, tables with formulas, presence as a timeline and backups.</sub>
      <br><br><a href="https://www.youtube.com/watch?v=_zp80wayg1Q"><img src="https://img.shields.io/badge/Watch_video-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Watch the video on YouTube" height="22"></a>
    </td>
    <td align="center" valign="top" width="300">
      <a href="https://www.youtube.com/watch?v=BHqTi_HnoaA"><img src="https://i.ytimg.com/vi/BHqTi_HnoaA/maxresdefault.jpg" alt="Video by Alles Automatisch: long-term data without InfluxDB and Grafana" width="270"></a>
      <br><strong>Long-term data without Grafana</strong>
      <br><sub>Alles Automatisch · 17 min · December 2026</sub>
      <br><sub>First explains what Home Assistant keeps permanently on its own and where gaps remain. Then covers setup, charts, tables and dashboards.</sub>
      <br><br><a href="https://www.youtube.com/watch?v=BHqTi_HnoaA"><img src="https://img.shields.io/badge/Watch_video-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Watch the video on YouTube" height="22"></a>
    </td>
  </tr>
</table>

<sub>The videos show the version current at their release; some views may look different today.</sub>

## Installation

### 1. Install the app

The app comes first: it stores the data and provides the API token for the
integration. It is installed through the Home Assistant **app store**, not
through HACS.

[![Add app repository to My Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbertel2020%2FHA-Apps)

If the button does not work, open **⋮ → Repositories** in the app store and add
exactly this address:

```text
https://github.com/bertel2020/HA-Apps
```

The address of this integration (`HA-Zeitarchiv`) and links into a subfolder
are rejected there as an invalid repository.

1. Add the repository, then install and start **Zeitarchiv** from the app store (**Settings → Apps → App store**).
2. Open Zeitarchiv and copy the API token under **Settings → Connection**.

### 2. Install the integration

#### Via HACS (recommended)

[![Open the HACS repository in My Home Assistant](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=bertel2020&repository=HA-Zeitarchiv&category=integration)

1. Use the button to open the Zeitarchiv repository in HACS. From Home Assistant 2026.11, HACS is built in as the **Marketplace**; the steps are the same.
2. Download **Zeitarchiv** and restart Home Assistant.

Alternatively, search for **Zeitarchiv** under **Integrations** in HACS or the Marketplace.

#### Manual

Copy the `custom_components/zeitarchiv` directory to
`/config/custom_components/zeitarchiv` and restart Home Assistant.

### 3. Set up the connection

[![Add Zeitarchiv to My Home Assistant](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=zeitarchiv)

Create the connection with the button or under **Settings → Devices & services →
Add integration → Zeitarchiv**, and enter:

| Field | Meaning |
| --- | --- |
| Connection name | Freely chosen name, e.g. `Production` or `Test` |
| Host | Reachable host of the Zeitarchiv app, prefilled with `localhost` |
| Port | `8127` by default |
| API token | Token from the app settings |

The connection is tested before saving. An unreachable host and a rejected
token appear as separate error messages.

### 4. Choose entities

Nothing is archived without a selection. On the Zeitarchiv integration tile,
open **Configure → Edit archive filters** and define what goes into the archive.
The easiest way is a label: whatever carries it is archived, including entities
added later. Individual entities, areas, devices and patterns can be added, and
exclusions always take precedence. Entities with text values (e.g. a washing
machine's program) have to be selected individually, thermostats do not.

The **selection assistant** in the app offers suggestions by topic, under
**Entities → Selection & history**.

All options: [Choose archive filters](https://github.com/bertel2020/HA-Zeitarchiv/blob/main/docs/integration.md#choose-archive-filters).

### Updating

App and integration have their own version numbers and are updated separately:
**the app first**, then the integration in HACS, then restart Home Assistant.
The archived data is kept.

**Do not uninstall and reinstall the app: when uninstalling, Home Assistant
deletes the app's data folder.**

## Dashboard card

The integration comes with a Lovelace card; no resource needs to be added. In
the dashboard, choose **Add card → Zeitarchiv**. It shows one of the following:

- saved charts and comparison tables from the app
- entities directly, with period and display style
- elements from the energy and weather dashboards

There is also a small history line as a feature of the standard tile card. At
first the card is visible to administrators only; charts and tables can be
shared with other users.

Options, YAML examples and troubleshooting:
[Dashboard card](https://github.com/bertel2020/HA-Zeitarchiv/blob/main/docs/integration.md#dashboard-card).

## How the pieces fit together

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Zeitarchiv/main/docs/img/how-it-fits-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/bertel2020/HA-Zeitarchiv/main/docs/img/how-it-fits-light.svg">
    <img src="https://raw.githubusercontent.com/bertel2020/HA-Zeitarchiv/main/docs/img/how-it-fits-light.svg" alt="Home Assistant passes the values of selected entities to the integration. It sends them in batches to the Zeitarchiv app, which stores them and shows them in its interface. Charts and notices go back to the dashboard through the integration." width="720">
  </picture>
</p>

Responsibilities are deliberately kept separate:

- The **integration** decides which Home Assistant entities are sent and keeps
  transmission errors away from Home Assistant.
- The **app** decides on resolution, retention, storage, aggregation and
  presentation. Entity resolution serves presentation; no incoming value is
  discarded for following the previous one too closely.

## Documentation

| Topic | Document |
| --- | --- |
| **Using the app** | [User guide](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/en/user-guide.md) |
| **The integration in detail** | [Filters, card, sensors, repairs, offsite backup, token](https://github.com/bertel2020/HA-Zeitarchiv/blob/main/docs/integration.md) |
| **The app in detail** | [Storage, backup, security, settings](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/README.md) |
| **Technology and interfaces** | [Developer documentation](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/docs/en/README.md) |
| **What's new** | [App changelog](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/CHANGELOG.md) · [Integration changelog](https://github.com/bertel2020/HA-Zeitarchiv/blob/main/CHANGELOG.md) |

## Why Zeitarchiv?

The Home Assistant recorder is designed for short retention, and the long-term
statistics store aggregated values, only for suitable sensors. InfluxDB,
VictoriaMetrics and Grafana can do more, but need their own components, queries
and maintenance. Zeitarchiv is deliberately less universal and tailored to Home
Assistant instead:

- **Compact:** a long history stays small without being thinned out into
  averages.
- **Editable:** outliers, gaps, duplicates and counter decreases can be cleaned
  up, corrected or added to afterwards.
- **Comparable:** previous period, previous year and several years side by side,
  without writing queries.

The full comparison and the story behind it:
[Why Zeitarchiv? in the app README](https://github.com/bertel2020/HA-Apps/blob/main/zeitarchiv/README.md#why-zeitarchiv).

## Help and feedback

- **Questions and ideas:** [Discussions](https://github.com/bertel2020/HA-Apps/discussions)
- **Bugs in the app** (interface, charts, import, backup): [app issues](https://github.com/bertel2020/HA-Apps/issues)
- **Bugs in the integration** (transfer, filters, card, sensors): [integration issues](https://github.com/bertel2020/HA-Zeitarchiv/issues)

## Removal

1. Open **Settings → Devices & services → Zeitarchiv** and choose
   **⋮ → Delete** on the entry. With several connections, delete each one.
2. If installed via HACS, also remove the integration in HACS; for a manual
   installation, delete the `/config/custom_components/zeitarchiv` folder.
3. Restart Home Assistant.

Deleting a connection removes its service device, its diagnostic and health
sensors and its repair cards. Values still waiting in the queue at that moment
are no longer transmitted.

The archive itself is left untouched: all values transmitted so far live in
the Zeitarchiv app and stay there. To remove them as well, uninstall the app
separately. The API token can be regenerated in the app under
**Settings → Connection** so the old one is no longer valid.

## Disclaimer

Zeitarchiv is a privately developed, free open-source project and is provided
without warranty or guarantee. Use is at your own risk; in particular, no
guarantee can be given for error-free operation or for the correctness,
completeness, availability or lasting preservation of stored data. Therefore,
make independent backups of your data regularly.

## License

This project is licensed under the [MIT License](LICENSE).
Copyright 2026 Roberto / bertel2020.
