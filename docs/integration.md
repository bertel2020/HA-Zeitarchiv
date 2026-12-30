# The Zeitarchiv integration in detail

*[Deutsche Version](integration.de.md)* · [Back to the overview](../README.md)

The Zeitarchiv integration watches selected state changes and transmits them
in batches to the [Zeitarchiv app](https://github.com/bertel2020/HA-Apps/tree/main/zeitarchiv). It
does not create copies of the archived entities in Home Assistant: the actual
time series, charts and tables remain the app's job.

For installation, see the [README](../README.md#installation).

## What the integration does

| Task | Behavior |
| --- | --- |
| **Entity selection** | Labels preferred; optionally combine individual entities, areas, devices and entity patterns |
| **Exclusions** | Individual entity IDs and exclusion patterns always take precedence |
| **Value processing** | Numeric values with configurable decimal places (0–3, default 3), switch (`on`/`off`) and presence (`home`/`not_home`) states, plus text values of individually selected entities |
| **Reliable transport** | In-memory queue, batches, timeout and persistent retries |
| **Secure connection** | Bearer token; reauth prompt when the token is rejected |
| **Diagnostics** | Four diagnostic sensors and a diagnostics download |
| **Transferring filters** | Export/import as versioned YAML — handy for applying the same selection to a second system |

## Set up the connection

In Home Assistant, open **Settings → Devices & services → Add integration →
Zeitarchiv** and enter:

| Field | Meaning |
| --- | --- |
| Connection name | Freely chosen name, e.g. `Production` or `Test` |
| Host | Reachable host of the Zeitarchiv app |
| Port | `8127` by default |
| API token | Token from the app settings |

The connection is tested before saving. An unreachable host and a rejected
token appear as separate error messages.

Multiple connections can be set up in parallel. Each connection has its own
queue, its own filters and its own diagnostic sensors. This allows the same
Home Assistant to send its state changes to a production and a test
Zeitarchiv at the same time, for example; two named entries with identical
host and port are also allowed. Only a second entry with the same host, port
**and** token is rejected, because it would send every value twice to the
same app.

App and integration are versioned independently; no particular minimum
version is required — newer features (e.g. the operating mode sensor) are
simply left unused against an older counterpart instead of disrupting the
connection. The dashboard card needs app version 1.12.0 or later, the dashboard elements 1.30.0; with an older
app it shows “App too old”.

## Choose archive filters

On the Zeitarchiv integration tile, open **Configure → Edit archive
filters**.

| Selection | Effect |
| --- | --- |
| Labels (recommended) | Directly labelled entities as well as entities of labelled devices and areas; changes apply to subsequent state changes without saving again |
| Individual entities | Additional specific entity IDs |
| Areas | All assigned entities, including ones added later |
| Devices | All assigned entities, including ones added later |
| Excluded entities | Always discarded |
| Include entity patterns | `*`/`?` patterns; without a dot for object IDs, with a dot for full entity IDs |
| Exclude entity patterns | Pattern-based exclusions with the same precedence as individual exclusions |
| Decimal places | Rounding of numeric values before transmission, 0–3, default 3; meters in MWh get three more places (1 Wh with the default) |

After submitting, a review step shows the entity IDs that were actually
resolved. The preview distinguishes active entities, registered entities
without a current state, and entities removed by exclusions. For labels,
areas and devices this makes all associated entities visible before the
selection is saved. The preview also states the configured decimal places;
switch states are stored as `1/0` regardless.

Via **Configure → Currently included entities** the same report can be opened
at any later time for the saved filters, without changing the selection.

Domain filters are no longer offered. On upgrade, previously saved domain
selections are converted once into the concrete entity IDs known at that
time. For new entities and those added later, labels are the preferred way.

## Data flow

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="img/data-flow-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="img/data-flow-light.svg">
    <img src="img/data-flow-light.svg" alt="State changes and, on start or reload, the current state are checked: covered by the filter, not excluded, supported value. They then enter a queue of at most 5,000 events, are bundled into batches of 100 events or after 5 seconds, and are sent with the API token to port 8127 of the Zeitarchiv app. Without an acknowledgement a retry follows after 1 to 60 seconds." width="720">
  </picture>
</p>

A stable event ID makes repeated transmissions idempotent. If an HTTP
response is lost, the same batch can be sent again without the app creating
the same data point twice.

Immediately when an integration entry is loaded or reloaded, the current
states of all matching entities are queued once. Newly selected entities
therefore appear in the app right away; the integration waits neither for the
next state change nor for a restart of Home Assistant.

## Which values are archived?

The integration only reacts when the actual state changes. A mere change of
attributes such as friendly name or unit does not create an additional
archive point.

- Numeric states of `sensor`, `climate`, `input_number`, `counter` and
  comparable domains are transmitted as numbers with the decimal places set in
  the options flow (0–3, default 3). The default is recommended; fewer decimal
  places improve the compressibility of the app's long-term storage and can
  noticeably save space with very many entities and long retention, but cost
  precision for fine-grained measurements (e.g. current in A).
- `binary_sensor`, `switch`, `input_boolean`, `light`, `fan`, `automation`,
  `script`, `remote`, `siren`, `humidifier`, `update` and `calendar` are
  transmitted as `on → 1` and `off → 0`.
- `device_tracker` and `person` are transmitted as presence: `home → 1`, any
  other state (`not_home` or a named zone other than `home`) `→ 0`.
- Text values (e.g. `Heating`/`Idle` of a thermostat or a washing machine's
  programme) are transmitted as a state, with the translation from Home
  Assistant where one exists. This only applies to **individually selected**
  entities: text sensors deliberately do not come along via a pattern or a
  selection by area, device or label. Thermostats (`climate`) are the exception
  and are covered by every kind of selection. For such entities `unknown` and
  `unavailable` are sent to the app as well, which records them as
  "unavailable".
- If the connected app cannot accept states yet (older version), text values
  are not archived. So this does not go unnoticed, the integration then
  reports individually selected entities with text values as a repair card
  and in the log (see
  [Maintenance notices](#maintenance-notices-repairs-and-health-sensors));
  after an app update they are transmitted automatically.
- Otherwise `unknown`, `unavailable`, `none` and empty states are not archived
  as a value. When a measurement becomes unavailable, the integration reports
  it to the app so that this time does not count in the average (integration
  1.13.0 or later).

Resolution, retention and cleanup thresholds do not belong in this filter.
They are configured globally or per entity in the app.

## Settings menu

**Configure** opens a compact menu with five entries:

1. **Edit archive filters** – change the active selection.
2. **Currently included entities** – review the resolved selection and rounding.
3. **Share card** – make charts and tables available to all users (see [Dashboard card](#dashboard-card)).
4. **Export filters as YAML** – show a portable copy.
5. **Import filters from YAML** – replace all filters with a copy.

You normally select entities directly in the UI via **Edit archive filters**.
The YAML export and import is optional and only serves to transfer the same
selection to another system.

### YAML export for test systems

The export contains only the filters and never host, port or API token. The
displayed content can be copied and saved as a `.yaml` file:

```yaml
format: zeitarchiv-options
version: 3
filters:
  labels:
    - zeitarchiv
  entities:
    - sensor.outdoor_temperature
  areas: []
  devices: []
  exclude_entities:
    - sensor.test_value
  entity_patterns:
    - sensor.weather_*
  exclude_entity_patterns:
    - "*_id"
```

The import uses a safe YAML loader and validates format version, structure,
entity IDs and patterns. Exports of the previous format versions 1 and 2
remain importable; any domains they contain are converted once into currently
known entity IDs. Only after successful validation does the import replace
the options and reload the integration.

> [!NOTE]
> Entity IDs are usually directly transferable between identically structured
> systems. Labels, areas and devices reference internal registry IDs and only
> work on the target system if these IDs match.

## Queue and error behavior

| Property | Value |
| --- | ---: |
| Maximum queue | 5,000 events |
| Batch size | 100 events |
| Batch timeout | 5 seconds |
| Retry intervals | 1, 2, 4, 8, 15, 30, then 60 seconds |

The worker runs in its own thread and does not block the Home Assistant event
loop. A failed batch is kept and retried without a fixed retry limit. On
unload, the integration tries to drain the queue and any partial batch in a
controlled way.

If the queue is full, newly arriving events are dropped and counted. When Home
Assistant shuts down, values that have not yet been transmitted are saved and
sent after the next start. If the app does not respond for more than about a
minute, they are also saved at most every 5 minutes; after a crash, only the
values since the last save are missing.

## Diagnostics in Home Assistant

On the integration's device page, four sensors appear under **Diagnostic**:

| Sensor | Meaning |
| --- | --- |
| Last transmission | Time of the last acknowledged batch |
| Transferred records (since start) | Events acknowledged by the app; retries are not counted twice |
| Queue | Events still waiting in the background worker |
| Dropped events (since start) | Events dropped because the queue was full or stopped |

Both counters start at zero after each start of the integration.

In addition, **Download diagnostics** can be chosen on the integration tile.
The report contains:

- a current connection test;
- queue size, last error and last success;
- events sent and dropped since start;
- the number of entities currently covered by the filters;
- the saved options.

The API token is redacted automatically.

## Maintenance notices: Repairs and health sensors

Both paths read the same notices from the app (`/api/notices`, polled every
60 s) but serve different purposes — only one subset becomes a repair card,
another (overlapping) subset becomes automatable entities:

**Three `binary_sensor` health entities** on the Zeitarchiv device, deliberately
**not** diagnostic entities (so they remain easy to find on the regular
dashboard and for automations):

| Sensor | Turns on when |
| --- | --- |
| Backup failed | the last backup run failed, or the backup could not be transferred to the app's external target |
| Entities inactive | one or more entities have not reported for several days (info/warn/error combined) |
| Maintenance notice | storage index reconciliation error, failed retention run, recommended cleanup, low host disk space, recommended index optimization, high share of values sent twice |

Each sensor carries the exact notice IDs and texts currently triggering it as
the attribute `reasons`/`details` — useful when several causes apply at once.

**Home Assistant Repairs** (Settings → System → Repairs) cover only the
genuinely critical cases that call for a deliberate response: failed backup,
failed retention run, long-inactive entities (critical level only), outdated
integration version, critically low host disk space, and entities whose values
the app does not accept (type mismatch, unit that cannot be converted, limit for
states reached). Deliberately no
interactive fix flows — the actual remedy (re-running the backup, checking
retention, updating the integration) happens in the Zeitarchiv app or via
HACS; the repair card serves as a notice with instructions in its text.

**One exception does not come from the notices:** the repair issue "Zeitarchiv
connection paused" (see [Changing the token](#changing-the-token)) arises on
its own directly from the write path, because the normal notice-based path is
itself unreachable at exactly that moment (rejected token). Likewise straight
from the write path comes "Zeitarchiv: entities with text values are not
archived yet": it lists individually selected entities whose state is text
instead of a number, as long as the connected app cannot accept states yet —
the app then never learns about them. The card disappears by itself after an
app update, or once none of these entities reports text anymore. The `binary_sensor` **Non-archivable entities** on the
Zeitarchiv device shows the same for dashboards and automations: "OK" as long
as all selected entities report archivable values, otherwise "Problem". The
attributes `entities` (full list) and `count` name the affected entities; the
sensor updates immediately, not on the 60 s cycle.

## Operating mode

The **Operating mode** sensor on the Zeitarchiv device shows whether the
connected app instance is currently running in production or in demo mode (a
synthetic showcase/test instance with its own data directory, see the
Zeitarchiv app documentation). Useful for recognizing, in automations or at a
glance on the dashboard, that you are on a showcase instance rather than the
real installation. Deliberately not a diagnostic entity, for the same reason as
the backup sensor below. If the app is currently unreachable, the entity shows
the Home Assistant default state "Unavailable" instead of a wrong value.

## Offsite backup via automation

Zeitarchiv can copy backups to a network share (NFS/SMB) or a WebDAV server
itself (page **Backup → External target** in the app). That needs no
automation, and the integration reports the result: the **Latest backup**
sensor carries the attributes `external_status` (`ok`, `failed` or `running`;
empty if no external target is set up), `external_target` and
`external_finished_at`, and **Backup failed** also turns on when only the
external copy is missing.

For everything the app cannot do (S3, cloud services, your own scripts), the
integration provides an automation trigger: the **Latest backup** sensor
(state = timestamp of the last SUCCESSFUL backup, attributes
`filename`/`size_bytes`) — deliberately not a diagnostic entity, so it is easy
to find in automations.

[![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fraw.githubusercontent.com%2Fbertel2020%2FHA-Zeitarchiv%2Fmain%2Fblueprints%2Fautomation%2Fzeitarchiv%2Fbackup_upload.yaml)

After importing: select the backup sensor of the desired connection and enter
your own upload action, e.g. a `shell_command` with `rclone copy`:

```yaml
shell_command:
  rclone_backup_upload: "rclone copy '/config/zeitarchiv-backups/{{ filename }}' remote:zeitarchiv-backups/"
```

In the blueprint action, file name and size are available via template:
`{{ trigger.to_state.attributes.filename }}` and
`{{ trigger.to_state.attributes.size_bytes }}`.

## Changing the token

If the token is regenerated in the app, the app rejects the next batch. The
integration then starts the Home Assistant reauth flow; the pending batch is
kept. Simply enter the new token in the dialog that appears.

**Exception: demo mode.** When the app is switched to [demo mode](#operating-mode),
its token changes as well — but this deliberately does **not** trigger a
reauth: the integration recognizes the reason itself (no real token problem)
and instead pauses quietly, indicated by a dedicated notice under Settings →
Repairs. As soon as the app is switched back to production, the connection
resumes sending on its own — with the original token, without anything to
update here. Only if this cannot be determined unambiguously does the usual
reauth dialog ask — and then additionally warns if the newly entered token
happens to belong to a demo instance.

Connection name, host, port and token can also be changed at any time via the
integration tile → **Reconfigure**. The connection is tested again before the
change is applied.

## Filter logic in detail

An entity is archived if it is not explicitly excluded and satisfies at least
one inclusion rule.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="img/filter-logic-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="img/filter-logic-light.svg">
    <img src="img/filter-logic-light.svg" alt="Exclusions are checked first: if the entity ID is excluded individually or an exclude pattern matches, the entity is not archived. Otherwise one match in the selection is enough: entity ID, include pattern, label on the entity, device or area, selected area or selected device. Without a match it is not archived. Patterns without a dot check only the part after the domain, patterns with a dot the full entity ID." width="720">
  </picture>
</p>

Patterns without a dot are applied to the object ID after the domain: `*_id`,
for example, matches `sensor.device_id` and `input_number.user_id`. Patterns
with a dot check the full entity ID, so `sensor.*_id` only covers sensors. Only
`*` and `?` are supported; regular expressions are deliberately not allowed.

Labels, areas and devices are checked continuously. Entities added to a selected
label, area or device later are covered without saving the filters again.

## Dashboard card

The integration ships a Lovelace card that shows a saved chart from Zeitarchiv. No
resource needs to be added.

1. In the dashboard choose **Add card → Zeitarchiv**.
2. Pick the chart in the editor. Title, refresh (default 60 seconds) and height are
   optional.

```yaml
type: custom:zeitarchiv-card
chart_id: 12
title: Power consumption
refresh: 60
height: 260
tap_action:            # optional: Home Assistant's standard action on tap
  action: navigate
  navigation_path: /lovelace/energie
```

**Card missing in the card picker or only a loading spinner?** The card is registered when Home
Assistant starts, so restart Home Assistant after installing or updating. Then reload the page in the
browser completely (Ctrl+Shift+R, or Cmd+Shift+R on a Mac); in the companion app use Settings →
Companion app → Troubleshooting → Reset frontend cache. If it persists, the browser console (F12) shows
an error loading `zeitarchiv-card.js`.

**On tap:** In the editor under "On tap" you can choose an action as on any Home Assistant card (open a dashboard,
URL, perform action). Without a choice nothing happens. With "Entities directly" the first entity is the target
of "More info". With an action the card can be reached by keyboard.

**Entities directly:** Instead of a saved chart, the editor lets you choose entities, period and display (source
"Entities directly"). Only entities archived by Zeitarchiv are offered.

```yaml
type: custom:zeitarchiv-card
entities:
  - sensor.grid_import
  - sensor.feed_in
period: month        # day, week, month, year, 24h, 7d, 30d
style: stacked       # auto (per entity), stacked, percent (shares in percent)
```

`day`, `week`, `month` and `year` show the current calendar period (`week` from Monday until now), `24h`, `7d` and
`30d` a rolling one up to now. The next point describes how the card gets to earlier periods.

**Changing the period:** With `navigation` the card also shows earlier periods. This works for charts, tables, entities and
elements with a period; without it the period stays fixed. This needs a version of the app after 1.71.0.

```yaml
type: custom:zeitarchiv-card
chart_id: 1
navigation: energy   # energy (date selection of Home Assistant) or arrows (arrows in the card)
```

- `energy` follows the "Energy date selection" card (`energy-date-selection`) on the same dashboard.
  - Day, week, month and year are taken over, also for charts saved with a different period
  - Weeks always start on Monday in the archive. If yours start on another day in Home Assistant, the card names the difference
  - For a quarter, "Last 7 days" or free ranges the card shows its own period with the last selected day and says so
  - Tables keep their columns and show the state of the last selected day
  - If the date selection has its own `collection_key`, enter the same one in the card
- `arrows` shows arrows below the title. One step is the period of the chart; after a reload the current one applies again.
- Charts with a fixed period stay as they are.
- The period being shown is always named below the title.

- **Administrators only by default.** Home Assistant has no per-chart permissions, so the card
  shows nothing to other users. To run it on a wall tablet or under a family account, choose in
  the integration settings (**Configure → Share card**) the charts and tables every signed-in
  user may see. Only those can be fetched; entities directly stay with administrators. All users
  may fetch the sparkline under a tile card: whoever sees an entity in Home Assistant can read its history there anyway.
- **Only the integration talks to Zeitarchiv.** The card never contacts the app; it
  goes through Home Assistant and the token stays in the integration. The app needs
  the "cards" capability for this (update the app if the card says so).
- **Update order:** the Zeitarchiv app first, then the integration. If the app is older than the
  integration, the card shows "The Zeitarchiv app is too old for the card" until the app is updated.
- **What the card draws:** every view of a saved chart: numbers as line, bars, stacked and as shares in percent,
  with previous period, previous year and multi-year comparison, plus timeline, donut and, for states, shares,
  changes and heatmap. Tooltips, light and dark theme. The period saved with the chart applies. Saved comparison tables are shown with the same cells, formulas and
  styles as in the tile (source "Saved table", `table_id`).
  - Charts with panels appear with all panels, but without zoom; a chart holds up to 50 entities. Both need an app
    version newer than 1.71.0.
- If the app is unreachable, the last image stays and the card shows its age.

### Dashboard elements

With the source **Dashboard element** the card shows ready-made parts of the app's energy and weather dashboards, with
their figures. Roles, formulas and entities stay set up in the app; an element the app has not set up is missing from
the choice. This needs app version 1.30.0 (capability "card_elements") and an administrator account.

```yaml
type: custom:zeitarchiv-card
element: energie.kennzahlen
values: [erzeugung, autarkie, speicher]   # only deviations from the default appear in the YAML
period: month                             # day, week, month, year
offset: -1                                # periods back, 0 = current
```

| Element | Shows | Options |
|---|---|---|
| `energie.zeitraeume`, `wetter.zeitraeume` | Periods compared (table) | `columns`, `vorjahr`, `diff`, for weather `group` |
| `energie.matrix`, `wetter.matrix` | Years × months (energy) or year overview (weather) | `role` or `metric`, `years` |
| `energie.monatsvergleich`, `wetter.monatsvergleich` | Years as lines with average and range | `role` or `metric`, `years`, `band` |
| `energie.anteile` | Consumption or supply shares (ring) | `side`, `period`, `offset` |
| `energie.heatmap` | Daily load profile | `period`, `offset` |
| `energie.kennzahlen`, `wetter.kennzahlen` | Tiles with value, change and trend; energy also self-sufficiency, self-consumption and storage | `values`, `sparkline`, `period`, `offset` |
| `energie.speicher` | Storage with battery, balance, charge, discharge and the state-of-charge curve (day) | `period`, `offset`, `sparkline` |
| `energie.rekorde` | Record days as tiles (after a year of data) | – |
| `energie.kenntage` | Key days per year | `years`, `mode` (`komplett` = whole years, otherwise until today) |
| `energie.veraenderungen` | Consumers with the biggest change from last year | `mode`, `limit` (1 to 20) |

Shares, load profile, key figures and storage change the period with `navigation` as described above; the former
`follow_energy_date: true` still works and equals `navigation: energy`. The card draws with the same functions as the app's dashboards.

### History under a tile card

There is also a small history line as a **feature** of the standard tile card: in the tile card choose
**Add feature → Zeitarchiv history**. It shows the tile's entity for the last 24 hours, 7 or 30 days as line, area or
bars, optionally with marked minimum and maximum and the change. The entity must be archived by Zeitarchiv; otherwise
it says "Not archived".

```yaml
type: tile
entity: sensor.outside_temperature
features:
  - type: custom:zeitarchiv-sparkline
    range: 24h          # 24h, 7d, 30d
    style: line         # line, area, bars
    color: accent       # accent or trend (green rising, red falling)
    min_max: true
    show_change: true
```

The sparkline is visible to all users, not only to administrators.

## Known limitations

- Text sensors are only archived if they are selected individually and the app
  accepts states.
- Queue and transmission counters exist only for the lifetime of the integration.
- The connection uses a shared static token, not OAuth.
- The integration is a write path; archived values are not read back as new
  Home Assistant entities. The card shows saved charts but does not turn them into
  entities.
