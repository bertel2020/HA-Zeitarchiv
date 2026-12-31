# Changelog

> Deutsche Version: [CHANGELOG.de.md](CHANGELOG.de.md)

## 1.16.0 - 2026-12-31

### New

- **Lovelace card, tables with a calendar year** (needs the matching app version):
  - Shows the year at the top left of the table
  - A table for the running year with month, quarter or year columns pages through the years with ‹ ›
  - A table with a fixed year always shows that year
- **AI tool for meter readings**:
  - Reads the meter readings at the end of a day, for shared meters and administrators only
  - Needs an app version that offers the tool

### Fixed

- **Lovelace card, tables**: compares against hidden columns, like the editor (needs the matching app version)

## 1.15.0 - 2026-12-30

### New

- **Lovelace card**: View earlier periods, set under “Change the period” (needs app 1.72.0)
  - Follow the date selection of Home Assistant on the same dashboard
  - Or step with arrows in the card
  - For charts, tables, entities and elements with a period; the period shown is named below the title
- **Lovelace card**: Charts from the app are also shown with their new features (needs app 1.72.0)
  - Several panels below each other, including grouping, compare, shares (%) and values on bars
  - Up to 50 entities in one chart; if a part fails, the rest stays visible
  - Charts with many units show only two Y axes on phones, and dates are spaced apart

### Changed

- **Several connections**: The selection assistant creates a separate label for each connection
  - Until now they all shared the label “Zeitarchiv” and therefore also archived each other's selection
  - Connections that already share a label keep it; removing entities no longer touches those of the other connection
- **Lovelace card**
  - The time and date format of the Home Assistant profile now also apply in the card, as does the number format 1'234'567.89
  - With a comparison, “Show values” now also labels the bars of the previous period or previous year, if all numbers fit next to each other

### Fixed

- **Data transfer**
  - If Home Assistant crashes while the app is not responding, at most the values of the last few minutes are lost instead of all waiting ones
  - If the app responds slowly, the integration waits up to 30 instead of 10 seconds before sending the same values again
  - Text states, for example of climate devices, are no longer lost when the app is not reachable yet at startup; the wrong repair notice is gone as well
  - When an entity is deselected via label, area or device, its last value no longer stays valid until the next reload
  - Unchanged values also count as reported when the sensor sends them as a change
  - Less load when idle, and nothing keeps running in the background after an aborted setup
- **Selection assistant**
  - “Undo” now covers all entities of a job instead of only the first 50 (needs app 1.72.0)
  - Your own removals no longer appear a second time in the history as a change in Home Assistant
  - An open filter form no longer overwrites a selection made in the app in the meantime
- **YAML import**: Malformed files report the problem clearly instead of “Unknown error”
- **Lovelace card**
  - Elements follow the date selection of Home Assistant from version 2026.4 on as well, also if the browser is in another time zone
  - The tooltip in charts is no longer cut off at the left edge on phones
  - The tooltip of the energy elements “Shares” and “Daily load profile” is dark instead of white in dark mode
  - For the rolling average, the dot in the tooltip has the color of the line
  - Charts with a fixed resolution from “1 day” to “2 years” follow the calendar, so February and March, or two days around a clock change, no longer end up in one bar
  - Compared with a leap year, the previous year's value is no longer missing from the tooltip from March on; the same goes for daily values after a clock change
  - More than 10 entities and wrong settings in the YAML are explained
  - The keyboard focus stays in the legend when the card refreshes
  - The sparkline keeps showing the last state on temporary errors
  - Tables without a title stay readable for screen readers when a tap action is set

## 1.14.0 - 2026-12-26

### New

- **Lovelace card**: Show a single line via the legend
  - A double-click (or Ctrl/⌘-click) on a legend entry shows only that series; doing it again shows all of them
  - On a phone, press and hold

### Changed

- **Lovelace card**: With "Show values", bars with the value 0 no longer have a number; the tooltip still shows the 0

### Fixed

- **Energy meters in MWh**: Transmitted with a precision of 1 Wh instead of 1 kWh, so hourly values are correct
  - The decimal places setting still applies; meters in MWh get three more places
  - Values already stored stay rounded
- **Lovelace card**: In the legend without key figures, moving average and previous year or previous period now switch together with their main series
  - Before, the entry could be crossed out although the line was visible, or a hidden line came back with the next update

## 1.13.0 - 2026-12-18

### Important

- **Zeitarchiv app**: update the app as well; the new functions below need its new version
  - Outages only stay out of the averages once the app averages by duration
  - After the app update it recalculates older averages in the background, which takes a while

### New

- **For other integrations**: energy values can be read through this integration; needs a Zeitarchiv that offers them
  - The monthly values of the energy dashboard, so others can show older years
  - The energy of single energy counters (for example the wallbox) per hour, day, month or year, up to 16 at once, without them needing a role in the energy dashboard
  - Optionally without the list of gaps; each counter names its counting rule
  - They can give their name when reading; Zeitarchiv then lists them by name under Settings → Connection
- **Outages**: the integration reports when a measurement sensor is unavailable, so that this time does not count in the average
  - Also for the time in which Home Assistant was off
  - Needs a Zeitarchiv that averages by duration; older outages cannot be added later

### Fixed

- **Lovelace card**
  - "Σ Switch-ons" in tables shows a plain whole number, without the unit "switch-ons"
  - A blank row in a swapped table becomes an empty column
  - With "Show values", numbers on narrow bar charts no longer run into each other
  - Minutes are written "Min." in the weather elements

## 1.12.0 - 2026-12-12

### New

- **AI assistant**: the energy overview also answers for a calendar week (Monday to Sunday); needs Zeitarchiv with the week period
- **Lovelace card**: the "Storage" element shows the hourly state-of-charge curve for a week too, with day marks and weekday names
  - Can be turned off with "Show trend"
  - Needs Zeitarchiv with the week period

### Changed

- **Polish**: the Lovelace card says "Samowystarczalność" instead of "Autarkia" for self-sufficiency
- **Lovelace card**: hints in tables (e.g. the "ⓘ" of the current period) can be reached with the keyboard and are read out by screen readers

### Fixed

- **Lovelace card**
  - Numbers follow the number format of the Home Assistant profile, not only the language
  - Each card loads its data once instead of twice, which means fewer queries on large dashboards
  - Donut centers and state timelines adapt when the width changes (turning the phone, sidebar, column change)
  - "Follow the date selection of Energy"
    - Also works when the Energy view is opened only after the card
    - Uses the time zone of Home Assistant instead of the browser's
    - A selected day shows the week it falls in on the heatmap
  - After a failure the card keeps the last good picture with a hint, also after a lost connection; when it comes back and fails, a clear message replaces the empty area
  - Weather elements show "Temperature max./min." again in German and English
  - The gap marker in the energy matrix is a colored corner again, and fixed columns no longer show through on semi-transparent card themes
  - After an update that keeps the version number, the card loads the current files
- **Zeitarchiv history**: loads its data once instead of twice

## 1.11.0 - 2026-12-06

### New

- **Lovelace card**
  - Tables with the new period type "Quarter" (Zeitarchiv app with quarter support) show the note "in the current quarter"
  - Tables with "Swap axes" appear swapped like in the app
  - Rows with the display "Duration (hh:mm)" show hours without days, like in the app
  - Zeitarchiv history: new color "By trend, rise in red (e.g. consumption)" for values where less is better
- **Languages**: setup, options and the Lovelace card in French, Spanish, Portuguese (Portugal), Polish, Dutch and Italian
  - The card follows the language of Home Assistant; other languages get English
  - Thanks to @Locodice67 for the French translation proposal; many of its wordings are now included

### Changed

- **Lovelace card**
  - Tables wider than the card show a fade at the edge where more columns follow, and can be scrolled with the keyboard
  - The card title has the same size as on the other Home Assistant cards
  - Charts from dashboard elements use lighter colors in the dark theme where the previous ones were hard to see

### Fixed

- **Lovelace card**
  - The card picker showed the card description and the name "Zeitarchiv history" in English
  - Zeitarchiv history: bars with only negative values reached beyond the feature into the tile
  - Screen readers: legend entries say whether a series is shown; with a tap action, legend and table stay reachable; charts from dashboard elements without a title have a name

## 1.10.1 - 2026-12-03

### Fixed

- **Transfer**
  - A single value `nan` or `inf` stopped all transfers to the app; such values are now skipped
  - If the app did not respond while Home Assistant was shutting down, the values still waiting could be lost
- **Options**: entity patterns, excluded patterns and the last label could not be removed
- **Selection assistant**
  - Settings saved in the options while a job was running are no longer overwritten
  - Grid import and feed-in from the energy dashboard are recognised again
  - "Remove" no longer reports success when the entity is still captured in another way
- **Connection**: after a token had been rejected only briefly, notices, health entities and the assistant stayed stopped until a reload
- **Card**
  - Tables lost part of their styling since 1.9.0: the info symbol in the column header appeared as a plain "i", values were left-aligned and the unit stuck to the number
  - On Home Assistant before 2026.9 the card kept the whole integration from loading; now only the card is missing there
  - In demo mode the card no longer reports that the app is too old
  - Editor: a loading error no longer stays on screen, switching the source loads again
- **Blueprint "backup upload"** (please import it again)
  - No automation could be created from it, Home Assistant rejected it as invalid
  - Each backup triggers the action only once

## 1.10.0 - 2026-12-01

### New

- **Card**
  - Threshold lines and colored ranges from the chart: lines, ranges and the curve colored by value range, without labels; with a colored curve the legend dot shows the colors as a gradient (needs an app version with thresholds)

### Changed

- **Sign of life**: a counter or measurement that keeps its value still reaches the app, at most every 30 minutes per entity
  - A silent but reachable entity no longer counts as stale in the app
  - The app stores these values only for entities with a value-change filter

### Fixed

- **Card**
  - Numbers from 1000 are rounded to whole numbers instead of four digits (123,456 used to become 123,500)
  - Comparison tables: from row 27 on there is no row letter any more, so formulas no longer silently use the wrong row
  - Formulas accept comma and point as decimal separator, also after the number format was changed

## 1.9.0 - 2026-11-27

### New

- **Card**
  - Tables: duration format “DD hh:mm” per row (setting “Duration”)
  - Donut: a single on/off entity splits the period into “On” and “Off”
  - Donut: a value in the middle (the total or the largest state, and the value of a slice while hovering it), when there is room for it
  - Switches: new table row “Σ switch-ons”
  - Switches: the number of switch-ons is shown as points on a whole-number axis

### Changed

- **Card**
  - Tables: notes in brackets after the row name appear in a second line
  - On/off entities: bars and lines show durations (e.g. “2h 7m”) instead of bare numbers; in the legend of the raw on/off values Min, Max, and Ø are no longer shown
  - Editor: the field “Style” only appears where there are bars to stack; with style “Off”, legend size and key figures are hidden

## 1.8.0 - 2026-11-24

### New

- **Card**
  - Tables: new row option “In Σ column” (Automatic, Yes, No); a period without data shows “–” instead of 0
  - Weather dashboard: the rain duration is shown in a second line as hours or days
- **Repairs**
  - A repair notice appears when an entity reports a unit that cannot be converted to the stored one (for example °C instead of °F)

### Fixed

- **Start**: Values are only sent once Home Assistant has fully started
  - Right after a restart, entities could briefly report raw or unavailable values (for example Wh before a changed unit applied) that ended up in the archive

## 1.7.0 - 2026-11-20

### New

- **Card**
  - Weather dashboard: daily course as a chart module; the weather table shows the room count in the floor headers and room colours in the room row
  - Charts: line style “Rolling only” (only the smoothed line)
  - Shares (%): with bars without a stack on the same axis the axis stays absolute; segments show their share, the total stands above the bar

### Changed

- **Card**
  - Colours: the default palette of the app in light and dark theme instead of the Home Assistant colours
  - Legend: series taken out of the legend stay out of the chart and the statistics
  - Tables and legends: shadow rule and legend alignment follow the app

## 1.6.0 - 2026-11-13

### New

- **Card: stacks in charts**: Bars can be grouped into several stacks
  - Stack name in the legend, total per stack in the tooltip
  - Previous year and previous period per stack, legend grouped by stack
  - Works with resolution "Full" and horizontal bars; empty stacks no longer
    draw their bars individually
- **Card: line or bar per series**: Each series can be drawn as line or bar and
  can have its own axis
  - Axis spacing follows the label width, margin with several axes per side
- **Card: tables**: Empty rows are supported
- **Card: weather dashboard**: Sunshine hours label in share mode

### Changed

- **Card: legend**: Comparison and moving-average series are hidden together
  with their main series
- **Card: time range**: Period boundaries follow the server time zone
- **Documentation**: Clearer installation
  - The README now says up front that the integration needs the Zeitarchiv
    app, installed separately through the app store and not through HACS
  - Button to add the app repository and the steps up to the API token

## 1.5.0 - 2026-11-10

### New

- **Card: legend**: The legend of the chart card can be switched off and shown
  in two sizes
  - Legend style "Off" hides the legend completely
  - Legend size "As in the chart", "Normal" or "Small"; without a setting the
    size of the chart applies
- **Card: more sensors by room and floor**: The weather dashboard table groups
  the sensors by room, rooms can be collapsed and sit below their floor from
  Home Assistant (needs Zeitarchiv 1.40.0)
- **Card: tables**: The card follows the tables of the app
  - New row aggregation "Current value", decimals of the entity for the
    column "Auto"
  - Columns "Today" and "Yesterday", the previous-year menu and column heads as
    in the app, single years with their own head
- **Card: charts**: Adjustments to the app
  - The monthly comparison shows at most the last five earlier years, all of
    them are in the legend, older years fainter
  - Monthly chart with selectable decimals
  - New record days "Days without grid import" and "High feed-in", years
    without storage; heatmap with a colour gradient and text for empty cells,
    February 29 grey in the yearly matrix
  - Records without a minimum archive length, with their own text when there
    are none yet

## 1.4.2 - 2026-11-08

### Fixed

- **Card: energy date selection**: The card follows the date again after a view
  change or edit mode
  - "This week" showed the previous week from the fourth weekday on
- **Card: editor**: The settings of an element (period, role, values) are no
  longer lost when the list of elements could not be loaded
- **Card: tables**: A loading error is shown as an error instead of empty
  cells; the legend of a previous chart no longer stays below a table
- **Card: legend**: Keyboard focus is kept after toggling an entry; in the year
  comparison the previous year runs up to the same day, and the year is
  correct even if the browser is in a different time zone
- **Card: dashboard elements**: Users who are not administrators see the
  notice that elements are visible to administrators only, instead of a hint
  about "Share card"

## 1.4.1 - 2026-11-05

### Changed

- **Card: editor for dashboard elements**: The fields of an element are now
  labelled "Columns", "Compare with last year", "Show difference" and so on
  instead of "columns", "vorjahr" and "diff"
  - Short hints explain what previous year, difference, periods back and the
    date selection of the energy dashboard do
  - The title names the element as its default, for a table the table
  - Refresh, height and tap action sit collapsed under "More settings", for all
    sources of the card; refresh and height name their default when the field is
    empty
  - A sentence below the element says what it shows
  - Period, periods back and the date selection of the energy dashboard sit
    together in a section of their own, style and values of the legend collapsed
    under "Customize legend"
- **Card: description**: In the dialog for adding a card, the description now
  also mentions tables and dashboard elements

### Fixed

- **Card: legend with a single series**: "Show legend" now also works on a chart
  with only one entity. Without a setting it stays as before, without a legend
- **Card: legend with values on a chart**: The chips ran together without
  spacing or borders ("WirkleistungAktuell 574,8 WMin …") when the card showed
  only a chart. They now look like on the tile in the app

## 1.4.0 - 2026-11-05

### New

- **Card: dashboard elements**: New source "Dashboard element" in the card
  editor. The card shows periods compared from the energy and weather dashboards,
  years × months from energy, as well as the monthly comparison (energy, weather)
  the weather year overview, the shares and the daily load profile from energy
  as a chart, as well as key-figure tiles from energy and weather, with the
  figures of the app.
  - In the editor, columns, previous year and difference can be chosen; for the
    matrix and the monthly comparison the value and years, for weather the group
    or measure, for shares, load profile and energy key figures the period and
    offset, for the key figures the values and the trend
  - The energy key figures also offer self-sufficiency, self-consumption and the
    storage; without a choice they stay the four energy amounts
  - A new, larger storage card shows a battery symbol and, for a day, the curve
    of the state of charge
  - The energy long-term adds records, key days per year and "What has
    changed?"; for key days you choose the years and "until today" or whole
    years, for the changes the number of consumers
  - Optionally, shares and load profile follow the date selection of the Home
    Assistant energy dashboard; without it, the period of the card applies
  - Only administrators see elements; if an element is not set up in the app,
    the card says so
  - Needs the current app; with an older one the card reports that the app is
    too old

- **Card: legend with values**: Below the chart, the card shows chips or a table
  with current, min, max, average and total, like the dashboard tile in the app.
  Clicking an entry shows or hides the series.
  - In the card editor, style and values can be chosen under "Show legend"; empty
    means as in the chart
  - On a narrow card, "As in the chart" shows chips instead of a table
  - The legend with values needs the current app; with an older one, the legend
    with names stays

## 1.3.3 - 2026-11-03

### Fixed

- **Nothing is lost on shutdown or reload**: If states had not yet been
  delivered to the app, for example because it was unreachable, they were lost
  when Home Assistant restarted or the integration was reloaded. They are now
  saved and resent on the next start.

- **Reauth for a rejected token**: The re-authentication notice now also
  appears when there is currently nothing to write.

- **Card, keyboard and cleanup**: Enter or Space on a legend entry no longer
  triggers the card's tap action and toggles the series as usual. If the card
  is removed while data is loading, it no longer draws into nothing. Year,
  month and day boundaries follow the server's time zone.

### Changed

- **Lower load**: State changes are filtered in the event loop instead of the
  thread pool, and the "last sent" state is written less often (easier on SD
  cards).

- **AI access, user accounts**: Anyone connecting with an account without
  administrator rights (for example a family account) is no longer offered the
  tools for individual entities, as with the card. The energy overview and the
  notices remain available. Administrators and Home Assistant's local
  conversation agent are not affected.

## 1.3.2 - 2026-11-01

### Fixed

- **Zeitarchiv card on Home Assistant 2026.10**: The card was missing from the
  card picker and the dashboard, or showed up only at random (console: "Custom
  element not found: zeitarchiv-card"), depending on browser and load timing.
  The cause is in the Home Assistant 2026.10 frontend and is fixed from 2026.11
  on. The card and the sparkline now register themselves again after the app
  has started if needed, so they also work on 2026.10.

## 1.3.1 - 2026-11-01

### Fixed

- **Zeitarchiv card, Wh and kWh**: Series in Wh and kWh in the same chart ended
  up on two separate axes with their own scale and could not be compared. They
  now share one axis in the largest unit present; pure Wh charts stay in Wh.
- **Zeitarchiv card**: The card files are no longer cached in the browser for
  up to 31 days. After an update this makes it less likely that an old card
  version gets stuck and shows only a loading spinner in the card picker. The
  documentation now describes what to do in that case.

## 1.3.0 - 2026-10-31

### New

- **Zeitarchiv card for Lovelace** (`custom:zeitarchiv-card`, needs
  Zeitarchiv app 1.12.0 or later): Shows a saved chart or a saved table
  of Zeitarchiv directly on your dashboard, in light and dark mode and with
  labels in the Home Assistant language. The card can be set up in the card
  editor; the card picker already shows a preview with your first chart. In
  the sections layout it takes the full width and its own height. Screen
  readers read names and values for every chart. On tap, the card can run a
  Home Assistant action if you like, for example open another dashboard. Update
  the app first, then the integration.
  - **Share with all users**: By default only administrators see the card. In
    the integration settings under **Share card** you choose charts and tables
    that every signed-in user sees, for example on a wall tablet. Entities
    directly stay with administrators.
  - **Entities directly**: Instead of a saved chart you can pick up to ten
    archived entities with a period and a display style.
  - **Displays**: Lines, bars, stacked and in percent, comparison with the
    previous period or year, timeline, states, heatmap and donut.
  - **Outages**: If the app cannot be reached, the card keeps showing the last
    state with a notice and retries at growing intervals.
- **Sparkline for tile cards**: As an extra feature of the regular Home
  Assistant tile card, a small sparkline shows the history of an archived numeric
  entity (24 hours, 7 or 30 days). It is visible to all users.

## 1.2.1 - 2026-10-25

### Fixed

- **Thermostats were missing when selected by label, device or area**:
  Radiator thermostats and other climate devices (`climate`) are now archived
  even when you select them by label, device, area or pattern. Their state
  (e.g. “heat”, “auto”, “off”) is text and was previously only taken over when
  selected individually. Other text entities are still only covered by
  individual selection.

## 1.2.0 - 2026-10-25

### New

- **Selection assistant**: Together with the Zeitarchiv app, entities can now be
  chosen there instead of in the integration's options.
  - **Catalog**: The integration sends the app a list of archivable entities
    with name, type, device and area, without measured values. This happens at
    most every ten minutes and only if the app supports it.
  - **Applying**: Confirmed suggestions are applied by the integration within
    about a minute, by default through the label “Zeitarchiv” in Home Assistant
    (takes effect without a restart), alternatively as an individual ID. Text
    entities and entities without a registry entry are always added as an
    individual ID. Newly selected entities send their current state right away.
  - **Exclude and patterns**: The app can exclude entities and include them
    again, and add and remove patterns such as `sensor.shelly_plug_*`. A pattern
    still does not cover text entities.
  - **Origin**: The integration remembers what the assistant selected and
    detects changes you make in Home Assistant, including changes to labels,
    areas and devices. The app shows them in its history.
- Needs the Zeitarchiv app 1.11.0 or later. With an older one everything works as
  before.

## 1.1.0 - 2026-10-22

### New

- **AI access**: Zeitarchiv is available as an API for Home Assistant's MCP
  server. Claude, ChatGPT or Home Assistant's conversation agent can use it to
  answer questions about the archive, read-only. Which tools and texts are
  offered is decided by the app under Settings → AI access; switching it on or
  off takes effect without restarting Home Assistant. Needs the Zeitarchiv app
  1.9.0 or later.
- **States**: entities that report text instead of a number (e.g. a thermostat
  with "Heating"/"Idle") are sent to the app when they are selected
  individually, including "unavailable". Needs app 1.9.0 or later; with an
  older app, a repair card and the binary sensor "Non-archivable entities" appear
  as before. When values are discarded because the type does not match or an
  entity reports more than 50 states, a repair card says so.
- Lights, fans, automations, scripts, remotes, sirens, humidifiers, updates
  and calendars are sent like switches (on/off). Previously they never reached
  the app.

### Changed

- A rejected token at startup now starts the re-authentication instead of
  silently transferring nothing.
- The same connection (same host, port and token) cannot be set up twice.
  Removing a connection also deletes its stored transfer position.
- If the app is unreachable, the integration reports it once and the recovery
  once, instead of warning every ten minutes.

## 1.0.0 - 2026-10-19

### Changed

- New icon and logo, matching the new logo of the Zeitarchiv app.

### Fixed

- If the app rejected a single event, for example because of a text longer
  than 255 characters, the whole transfer got stuck on it: the queue filled up
  and new state changes of all entities were lost. Overlong texts are now
  shortened, and a rejected batch is dropped instead of holding up the rest.

## 0.20.0 - 2026-10-11

### New

- The **Last backup** sensor now also shows the state of the copy on the app's
  external backup target (network storage or WebDAV), as the attributes
  `external_status`, `external_target` and `external_finished_at`. They are
  empty without an external target or with an older app.
- The **Backup failed** binary sensor now also turns on when the transfer to
  the external target fails. The local backup is fine in that case; the app
  retries the transfer with the next backup.
- The description of the backup upload blueprint is updated: the app handles
  NFS, SMB and WebDAV itself, the blueprint remains for other targets such as
  S3 or cloud services.

## 0.19.0 - 2026-10-07

### New

- The integration sends the Home Assistant language to the Zeitarchiv app
  (`Accept-Language` header). Error messages from the app therefore appear in
  the language of your Home Assistant installation (German or English).

Versions before the first bilingual one are in German only: see [CHANGELOG.de.md](CHANGELOG.de.md).
