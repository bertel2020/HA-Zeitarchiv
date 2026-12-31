// Zeitarchiv-Karte für Lovelace: ein gespeichertes Chart aus dem Zeitarchiv.
//
// Die Karte spricht nur mit Home Assistant (WebSocket-Befehle der Integration,
// card.py), nie mit der App. Wer was sieht, regelt card.py: Administratoren
// alles, andere Benutzer nur freigegebene Charts und Tabellen. Gezeichnet wird
// mit dem Code der Dashboard-Kacheln der App (chart-tile-render.js, unverändert
// kopiert) und Apache ECharts.
//
// Dieser Code läuft in einer Hülle: er schreibt keine Globals in das Fenster
// von Home Assistant. Die Dateien der App erwarten ein window mit ein paar
// Hilfsobjekten (NumberFormat, TooltipHold, ServerTime) und die Namen t,
// echarts, StateEntities, PeriodNavigation; sie werden hier in einem eigenen
// Geltungsbereich mit einem nachgebauten window ausgewertet, ECharts als
// CommonJS-Modul. So bleibt die Darstellung identisch zur App, ohne dass ein
// Update der App Dateien doppelt pflegen lässt: frontend/ enthält unveränderte
// Kopien, ein Test der Entwicklung vergleicht sie.

const BASE = new URL('.', import.meta.url).href;
const VERSION_QUERY = new URL(import.meta.url).search;

const TEXTS = {
  de: {
    loading: 'Lade …',
    chartLabel: 'Diagramm {title}', sum: 'Summe', last: 'zuletzt', more: 'und {n} weitere',
    noData: 'Keine Daten',
    chooseChart: 'Bitte ein Chart, eine Tabelle, einen Baustein oder Entitäten aus dem Zeitarchiv wählen.',
    noVisible: 'Die Tabelle hat keine sichtbaren Zeilen oder Spalten.',
    unsupported: 'Diese Darstellung zeigt die Karte noch nicht.',
    stale: 'Stand vor {min} Min, Zeitarchiv nicht erreichbar',
    not_loaded: 'Keine Zeitarchiv-Verbindung eingerichtet.',
    app_outdated: 'Die Zeitarchiv-App ist zu alt für die Karte. Bitte die App aktualisieren.',
    not_found: 'Dieses Chart, diese Tabelle oder eine der Entitäten gibt es im Zeitarchiv nicht (mehr).',
    invalid: 'Die App hat die Angaben der Karte abgelehnt.',
    tooManyEntities: 'Die Karte zeigt höchstens {max} Entitäten. Für mehr ein Chart in Zeitarchiv speichern.',
    runAction: 'Aktion der Karte ausführen',
    too_large: 'Für diesen Zeitraum gibt es zu viele Datenpunkte. Bitte einen kürzeren Zeitraum wählen.',
    busy: 'Zeitarchiv ist gerade beschäftigt, nächster Versuch folgt.',
    auth_failed: 'Zeitarchiv hat die Zugangsdaten abgelehnt.',
    unreachable: 'Zeitarchiv ist nicht erreichbar.',
    app_error: 'Zeitarchiv hat einen Fehler gemeldet. Details stehen im Protokoll der App.',
    staleError: 'Fehler in Zeitarchiv · Stand vor {min} Min',
    missingSeries: '{count} von {total} Serien nicht geladen',
    limitedSeries: '{count} von {total} Serien: zu viele Rohwerte',
    notShared: 'Nicht freigegeben: Andere Benutzer sehen diese Karte nicht. Freigabe in den Einstellungen der Integration unter „Karte freigeben“.',
    entitiesAdminOnly: 'Entitäten direkt sehen nur Administratoren. Für andere Benutzer ein gespeichertes Chart freigeben.',
    unauthorized: 'Für dich nicht freigegeben. Ein Administrator kann Charts und Tabellen in den Einstellungen der Integration unter „Karte freigeben“ freigeben.',
    unknown: 'Die Karte konnte nicht geladen werden.',
    spec: 'Die Karte passt nicht zur Version der Zeitarchiv-App.',
    script: 'Die Karte konnte ihre Dateien nicht laden.',
    source: 'Quelle',
    sourceChart: 'Gespeichertes Chart',
    sourceTable: 'Gespeicherte Tabelle',
    table_id: 'Tabelle aus dem Zeitarchiv',
    sourceEntities: 'Entitäten direkt',
    sourceElement: 'Dashboard-Baustein',
    element: 'Baustein',
    element_columns: 'Spalten',
    element_vorjahr: 'Mit Vorjahr vergleichen',
    element_diff: 'Differenz anzeigen',
    column_heute: 'Heute', column_gestern: 'Gestern', column_monat: 'Dieser Monat', column_vormonat: 'Letzter Monat', column_jahr: 'Dieses Jahr',
    not_configured: 'Dieser Baustein ist in der Zeitarchiv-App nicht eingerichtet.',
    elementsNone: 'In der Zeitarchiv-App ist noch kein Baustein eingerichtet.',
    elementsOutdated: 'Die Integration kennt diesen Baustein nicht. Bitte die Integration aktualisieren.',
    elementAdminOnly: 'Dashboard-Bausteine sehen nur Administratoren.',
    element_offset: 'Perioden zurück (0 = aktuell)', element_side: 'Seite',
    side_verbrauch: 'Verbrauch', side_versorgung: 'Versorgung',
    element_values: 'Werte', element_sparkline: 'Verlauf anzeigen',
    element_metric: 'Kennzahl', element_band: 'Spanne der Jahre anzeigen',
    metric_temperature: 'Temperatur', metric_precip: 'Niederschlag', metric_sun: 'Sonnenstunden',
    metric_avg: 'Temperatur Ø', weather_metric_max: 'Temperatur Max', weather_metric_min: 'Temperatur Min',
    element_role: 'Wert', element_years: 'Jahre', element_group: 'Gruppe',
    group_basis: 'Übersicht', group_wind: 'Wind und Sonne', group_klima: 'Temperatur und Klima',
    role_erzeugung: 'Erzeugung', role_einspeisung: 'Einspeisung', role_netzbezug: 'Netzbezug', role_verbrauch: 'Verbrauch',
    years_5: 'Letzte 5', years_10: 'Letzte 10', years_0: 'Alle',
    element_mode: 'Zählung', mode_bis_jetzt: 'Bis heute', mode_komplett: 'Ganze Zeiträume', element_limit: 'Anzahl',
    chart_id: 'Chart aus dem Zeitarchiv',
    entities: 'Entitäten (nur archivierte)',
    period: 'Zeitraum',
    navigation: 'Zeitraum wechseln',
    navigation_off: 'Nicht (fester Zeitraum)',
    navigation_energy: 'Datumsauswahl von Home Assistant folgen',
    navigation_arrows: 'Pfeile in der Karte',
    help_navigation_off: 'Die Karte zeigt immer den oben gewählten Zeitraum.',
    help_navigation_energy: 'Folgt der Karte „Energie-Datumsauswahl“ auf demselben Dashboard.',
    help_navigation_arrows: 'Unter dem Titel stehen Pfeile für den vorigen und nächsten Zeitraum. Nach dem Neuladen gilt wieder der aktuelle.',
    collection_key: 'Schlüssel der Datumsauswahl (optional)',
    help_collection_key: 'Nur nötig, wenn die Datumsauswahl in ihrer YAML einen „collection_key“ hat; dann hier denselben eintragen.',
    navPrev: 'Vorheriger Zeitraum',
    navNext: 'Nächster Zeitraum',
    navToday: 'Heute',
    navAsOf: 'Stand: {day}',
    navFixed: '{period}, fester Zeitraum',
    navInexact: 'Gewählt: {range}. Zu sehen ist der Zeitraum mit dem letzten gewählten Tag.',
    navFuture: 'Gewählt: {range}. Dafür gibt es noch keine Werte.',
    navMissing: 'Keine Datumsauswahl von Home Assistant auf diesem Dashboard gefunden.',
    navFailed: '{period} konnte nicht geladen werden.',
    style: 'Darstellung',
    period_saved: 'Wie im Chart gespeichert',
    legend: 'Legende anzeigen',
    legend_style: 'Legenden-Stil', legendStyle_chart: 'Wie im Chart', legendStyle_chips: 'Chips', legendStyle_table: 'Tabelle', legendStyle_off: 'Aus',
    legend_size: 'Legendengröße', legendSize_chart: 'Wie im Chart', legendSize_normal: 'Normal', legendSize_small: 'Klein',
    legend_metrics: 'Kennzahlen der Legende (leer: wie im Chart)',
    metric_last: 'Aktuell', metric_min: 'Min', metric_max: 'Max', metric_average: 'Durchschnitt', metric_sum: 'Summe',
    period_day: 'Heute',
    period_week: 'Diese Woche',
    period_month: 'Dieser Monat',
    period_year: 'Dieses Jahr',
    period_24h: 'Letzte 24 Stunden',
    period_7d: 'Letzte 7 Tage',
    period_30d: 'Letzte 30 Tage',
    style_auto: 'Je Entität (Linie oder Balken)',
    style_stacked: 'Gestapelte Balken',
    style_percent: 'Anteile in Prozent',
    title: 'Titel (leer: Name des Charts)',
    title_element: 'Titel (leer: Name des Bausteins)',
    title_table: 'Titel (leer: Name der Tabelle)',
    period_group: 'Zeitraum und Versatz',
    legend_more: 'Legende anpassen',
    'desc_energie.zeitraeume': 'Energiewerte für Monat, Vormonat und Jahr im Vergleich, auf Wunsch mit dem Vorjahr und der Differenz.',
    'desc_energie.matrix': 'Eine Energiegröße je Monat und Jahr als Tabelle (Jahre × Monate).',
    'desc_energie.monatsvergleich': 'Die Monatswerte einer Energiegröße über mehrere Jahre im Vergleich.',
    'desc_energie.anteile': 'Anteile der Verbraucher oder der Versorgung für einen Zeitraum.',
    'desc_energie.kennzahlen': 'Kacheln mit Energiemengen und dem Vergleich zur Vorperiode, wahlweise mit Verlauf; auch Autarkie und Eigenverbrauch.',
    'desc_energie.speicher': 'Der Batteriespeicher mit Ladestand; bei Tag und Woche mit der Kurve des Ladestands je Stunde.',
    'desc_energie.rekorde': 'Rekorde der Energie, etwa der stärkste Erzeugungstag, die höchste Einspeisung und der höchste Verbrauch.',
    'desc_energie.kenntage': 'Kenntage je Jahr; wählbar sind die Jahre und „bis heute“ oder ganze Jahre.',
    'desc_energie.veraenderungen': 'Was sich bei den Verbrauchern verändert hat; die Zahl der Verbraucher ist wählbar.',
    'desc_energie.heatmap': 'Das Tageslastprofil der Energie als Heatmap über eine Woche, einen Monat oder ein Jahr.',
    'desc_wetter.kennzahlen': 'Kacheln mit den aktuellen Wetterwerten; welche, ist wählbar.',
    'desc_wetter.monatsvergleich': 'Die Monatswerte einer Wettergröße (Temperatur, Niederschlag, Sonne) über mehrere Jahre im Vergleich.',
    'desc_wetter.matrix': 'Die Jahresübersicht des Wetters als Heatmap, Tag für Tag.',
    'desc_wetter.zeitraeume': 'Wetterwerte für heute, gestern, Monat, Vormonat und Jahr, auf Wunsch mit dem Vorjahr; die Gruppe bestimmt die Werte.',
    moreSettings: 'Weitere Einstellungen',
    help_vorjahr: 'Zeigt zu jeder Spalte daneben den Wert des Vorjahres.',
    help_diff: 'Zeigt unter dem Wert die Veränderung zum Vorjahr. Braucht „Mit Vorjahr vergleichen“.',
    help_offset: '0 ist der aktuelle Zeitraum, −1 der davor.',
    refresh: 'Aktualisierung',
    help_refresh: 'Leer: 60 Sekunden, mindestens 15.',
    height: 'Höhe',
    help_height: 'Leer: bei Charts 260 Pixel, bei Tabellen und Bausteinen so hoch wie der Inhalt.',
    tap_action: 'Beim Tippen',
    notSupportedShort: 'noch nicht darstellbar',
    description: 'Zeigt Charts, Tabellen und Entitäten aus dem Zeitarchiv sowie Bausteine aus den Dashboards der App (Energie und Wetter).',
  },
  en: {
    loading: 'Loading …',
    chartLabel: 'Chart {title}', sum: 'total', last: 'latest', more: 'and {n} more',
    noData: 'No data',
    chooseChart: 'Please choose a chart, a table, an element or entities from Zeitarchiv.',
    noVisible: 'The table has no visible rows or columns.',
    unsupported: 'The card cannot show this kind of chart yet.',
    stale: 'As of {min} min ago, Zeitarchiv not reachable',
    not_loaded: 'No Zeitarchiv connection is set up.',
    app_outdated: 'The Zeitarchiv app is too old for the card. Please update the app.',
    not_found: 'This chart, table or one of the entities no longer exists in Zeitarchiv.',
    invalid: 'The app rejected the settings of the card.',
    tooManyEntities: 'The card shows at most {max} entities. For more, save a chart in Zeitarchiv.',
    runAction: 'Run the action of the card',
    too_large: 'There are too many data points for this period. Please choose a shorter period.',
    busy: 'Zeitarchiv is busy, trying again shortly.',
    auth_failed: 'Zeitarchiv rejected the credentials.',
    unreachable: 'Zeitarchiv is not reachable.',
    app_error: 'Zeitarchiv reported an error. Details are in the app log.',
    staleError: 'Error in Zeitarchiv · as of {min} min ago',
    missingSeries: '{count} of {total} series not loaded',
    limitedSeries: '{count} of {total} series: too many raw values',
    notShared: 'Not shared: other users will not see this card. Share it in the integration settings under “Share card”.',
    entitiesAdminOnly: 'Entities directly are visible to administrators only. Share a saved chart for other users.',
    unauthorized: 'Not shared with you. An administrator can share charts and tables in the integration settings under “Share card”.',
    unknown: 'The card could not be loaded.',
    spec: 'The card does not match the version of the Zeitarchiv app.',
    script: 'The card could not load its files.',
    source: 'Source',
    sourceChart: 'Saved chart',
    sourceTable: 'Saved table',
    table_id: 'Table from Zeitarchiv',
    sourceEntities: 'Entities directly',
    sourceElement: 'Dashboard element',
    element: 'Element',
    element_columns: 'Columns',
    element_vorjahr: 'Compare with last year',
    element_diff: 'Show difference',
    column_heute: 'Today', column_gestern: 'Yesterday', column_monat: 'This month', column_vormonat: 'Last month', column_jahr: 'This year',
    not_configured: 'This element is not set up in the Zeitarchiv app.',
    elementsNone: 'No element is set up in the Zeitarchiv app yet.',
    elementsOutdated: 'The integration does not know this element. Please update the integration.',
    elementAdminOnly: 'Dashboard elements are visible to administrators only.',
    element_offset: 'Periods back (0 = current)', element_side: 'Side',
    side_verbrauch: 'Consumption', side_versorgung: 'Supply',
    element_values: 'Values', element_sparkline: 'Show trend',
    element_metric: 'Measure', element_band: 'Show range of years',
    metric_temperature: 'Temperature', metric_precip: 'Precipitation', metric_sun: 'Sunshine hours',
    metric_avg: 'Temperature avg.', weather_metric_max: 'Temperature max.', weather_metric_min: 'Temperature min.',
    element_role: 'Value', element_years: 'Years', element_group: 'Group',
    group_basis: 'Overview', group_wind: 'Wind and sun', group_klima: 'Temperature and climate',
    role_erzeugung: 'Generation', role_einspeisung: 'Feed-in', role_netzbezug: 'Grid import', role_verbrauch: 'Consumption',
    years_5: 'Last 5', years_10: 'Last 10', years_0: 'All',
    element_mode: 'Counting', mode_bis_jetzt: 'Until today', mode_komplett: 'Complete periods', element_limit: 'Number',
    chart_id: 'Chart from Zeitarchiv',
    entities: 'Entities (archived only)',
    period: 'Period',
    navigation: 'Change the period',
    navigation_off: 'No (fixed period)',
    navigation_energy: 'Follow the date selection of Home Assistant',
    navigation_arrows: 'Arrows in the card',
    help_navigation_off: 'The card always shows the period chosen above.',
    help_navigation_energy: 'Follows the “Energy date selection” card on the same dashboard.',
    help_navigation_arrows: 'Arrows below the title step to the previous and next period. After a reload the current one applies again.',
    collection_key: 'Key of the date selection (optional)',
    help_collection_key: 'Only needed if the date selection has a “collection_key” in its YAML; enter the same one here.',
    navPrev: 'Previous period',
    navNext: 'Next period',
    navToday: 'Today',
    navAsOf: 'As of {day}',
    navFixed: '{period}, fixed period',
    navInexact: 'Selected: {range}. Shown is the period with the last selected day.',
    navFuture: 'Selected: {range}. There are no values for it yet.',
    navMissing: 'No date selection of Home Assistant found on this dashboard.',
    navFailed: '{period} could not be loaded.',
    style: 'Display',
    period_saved: 'As saved in the chart',
    legend: 'Show legend',
    legend_style: 'Legend style', legendStyle_chart: 'As in the chart', legendStyle_chips: 'Chips', legendStyle_table: 'Table', legendStyle_off: 'Off',
    legend_size: 'Legend size', legendSize_chart: 'As in the chart', legendSize_normal: 'Normal', legendSize_small: 'Small',
    legend_metrics: 'Legend values (empty: as in the chart)',
    metric_last: 'Current', metric_min: 'Min', metric_max: 'Max', metric_average: 'Average', metric_sum: 'Total',
    period_day: 'Today',
    period_week: 'This week',
    period_month: 'This month',
    period_year: 'This year',
    period_24h: 'Last 24 hours',
    period_7d: 'Last 7 days',
    period_30d: 'Last 30 days',
    style_auto: 'Per entity (line or bars)',
    style_stacked: 'Stacked bars',
    style_percent: 'Shares in percent',
    title: 'Title (empty: chart name)',
    title_element: 'Title (empty: element name)',
    title_table: 'Title (empty: table name)',
    period_group: 'Period and offset',
    legend_more: 'Customize legend',
    'desc_energie.zeitraeume': 'Energy values for this month, last month and this year compared, optionally with the previous year and the difference.',
    'desc_energie.matrix': 'One energy measure per month and year as a table (years × months).',
    'desc_energie.monatsvergleich': 'The monthly values of one energy measure compared over several years.',
    'desc_energie.anteile': 'Shares of the consumers or of the supply for a period.',
    'desc_energie.kennzahlen': 'Tiles with energy amounts and the comparison with the previous period, optionally with a trend; also self-sufficiency and self-consumption.',
    'desc_energie.speicher': 'The battery storage with its charge level; for a day or week with the hourly curve of the state of charge.',
    'desc_energie.rekorde': 'Energy records, such as the strongest generation day, the highest feed-in and the highest consumption.',
    'desc_energie.kenntage': 'Key days per year; you choose the years and "until today" or whole years.',
    'desc_energie.veraenderungen': 'What has changed among the consumers; the number of consumers is selectable.',
    'desc_energie.heatmap': 'The daily load profile of the energy as a heatmap over a week, a month or a year.',
    'desc_wetter.kennzahlen': 'Tiles with the current weather values; which ones is selectable.',
    'desc_wetter.monatsvergleich': 'The monthly values of a weather measure (temperature, precipitation, sun) compared over several years.',
    'desc_wetter.matrix': 'The weather year overview as a heatmap, day by day.',
    'desc_wetter.zeitraeume': 'Weather values for today, yesterday, this month, last month and this year, optionally with the previous year; the group determines the values.',
    moreSettings: 'More settings',
    help_vorjahr: 'Shows the value of the previous year next to each column.',
    help_diff: 'Shows the change from the previous year below the value. Needs "Compare with last year".',
    help_offset: '0 is the current period, −1 the one before.',
    refresh: 'Refresh',
    help_refresh: 'Empty: 60 seconds, at least 15.',
    height: 'Height',
    help_height: 'Empty: 260 pixels for charts, as tall as the content for tables and elements.',
    tap_action: 'On tap',
    notSupportedShort: 'not supported yet',
    description: 'Shows charts, tables and entities from Zeitarchiv, plus elements from the app dashboards (energy and weather).',
  },
  fr: {
    loading: 'Chargement …',
    chartLabel: 'Graphique {title}',
    sum: 'somme',
    last: 'dernier',
    more: 'et {n} de plus',
    noData: 'Aucune donnée',
    chooseChart: 'Choisissez un graphique, un tableau, un élément ou des entités de Zeitarchiv.',
    noVisible: 'Le tableau n\'a aucune ligne ni colonne visible.',
    unsupported: 'La carte ne peut pas encore afficher ce type de représentation.',
    stale: 'État il y a {min} min, Zeitarchiv injoignable',
    not_loaded: 'Aucune connexion à Zeitarchiv configurée.',
    app_outdated: 'L\'application Zeitarchiv est trop ancienne pour la carte. Veuillez mettre à jour l\'application.',
    not_found: 'Ce graphique, ce tableau ou l\'une des entités n\'existe pas (ou plus) dans Zeitarchiv.',
    invalid: 'L\'application a refusé les paramètres de la carte.',
    tooManyEntities: 'La carte affiche au maximum {max} entités. Pour en afficher plus, enregistrez un graphique dans Zeitarchiv.',
    runAction: 'Exécuter l\'action de la carte',
    too_large: 'Trop de points de données pour cette période. Choisissez une période plus courte.',
    busy: 'Zeitarchiv est occupé, nouvelle tentative sous peu.',
    auth_failed: 'Zeitarchiv a refusé les identifiants.',
    unreachable: 'Zeitarchiv est injoignable.',
    app_error: 'Zeitarchiv a signalé une erreur. Les détails figurent dans le journal de l\'application.',
    staleError: 'Erreur dans Zeitarchiv · état il y a {min} min',
    missingSeries: '{count} séries sur {total} non chargées',
    limitedSeries: '{count} séries sur {total} : trop de valeurs brutes',
    notShared: 'Non partagée : les autres utilisateurs ne voient pas cette carte. Partage dans les paramètres de l\'intégration, sous « Partager la carte ».',
    entitiesAdminOnly: 'Seuls les administrateurs voient directement les entités. Pour les autres utilisateurs, partagez un graphique enregistré.',
    unauthorized: 'Non partagé avec vous. Un administrateur peut partager des graphiques et des tableaux dans les paramètres de l\'intégration, sous « Partager la carte ».',
    unknown: 'La carte n\'a pas pu être chargée.',
    spec: 'La carte ne correspond pas à la version de l\'application Zeitarchiv.',
    script: 'La carte n\'a pas pu charger ses fichiers.',
    source: 'Source',
    sourceChart: 'Graphique enregistré',
    sourceTable: 'Tableau enregistré',
    table_id: 'Tableau de Zeitarchiv',
    sourceEntities: 'Entités directement',
    sourceElement: 'Élément de tableau de bord',
    element: 'Élément',
    element_columns: 'Colonnes',
    element_vorjahr: 'Comparer avec l\'année précédente',
    element_diff: 'Afficher la différence',
    column_heute: 'Aujourd\'hui',
    column_gestern: 'Hier',
    column_monat: 'Ce mois-ci',
    column_vormonat: 'Mois dernier',
    column_jahr: 'Cette année',
    not_configured: 'Cet élément n\'est pas configuré dans l\'application Zeitarchiv.',
    elementsNone: 'Aucun élément n\'est encore configuré dans l\'application Zeitarchiv.',
    elementsOutdated: 'L\'intégration ne connaît pas cet élément. Veuillez mettre à jour l\'intégration.',
    elementAdminOnly: 'Seuls les administrateurs voient les éléments de tableau de bord.',
    element_offset: 'Périodes en arrière (0 = actuelle)',
    element_side: 'Côté',
   
    side_verbrauch: 'Consommation',
    side_versorgung: 'Approvisionnement',
    element_values: 'Valeurs',
    element_sparkline: 'Afficher l\'évolution',
    element_metric: 'Indicateur',
    element_band: 'Afficher la plage des années',
    metric_temperature: 'Température',
    metric_precip: 'Précipitations',
    metric_sun: 'Heures d\'ensoleillement',
    metric_avg: 'Température moy.',
    metric_max: 'Max',
    metric_min: 'Min',
    weather_metric_max: 'Max',
    weather_metric_min: 'Min',
    element_role: 'Valeur',
    element_years: 'Années',
    element_group: 'Groupe',
    group_basis: 'Vue d\'ensemble',
    group_wind: 'Vent et soleil',
    group_klima: 'Température et climat',
    role_erzeugung: 'Production',
    role_einspeisung: 'Injection',
    role_netzbezug: 'Soutirage du réseau',
    role_verbrauch: 'Consommation',
    years_5: '5 dernières',
    years_10: '10 dernières',
    years_0: 'Toutes',
    element_mode: 'Décompte',
    mode_bis_jetzt: 'Jusqu\'à aujourd\'hui',
    mode_komplett: 'Périodes complètes',
    element_limit: 'Nombre',
    chart_id: 'Graphique de Zeitarchiv',
    entities: 'Entités (archivées uniquement)',
    period: 'Période',
    navigation: 'Changer de période',
    navigation_off: 'Non (période fixe)',
    navigation_energy: 'Suivre la sélection de date de Home Assistant',
    navigation_arrows: 'Flèches dans la carte',
    help_navigation_off: 'La carte affiche toujours la période choisie ci-dessus.',
    help_navigation_energy: 'Suit la carte « Sélection de date de l\'énergie » du même tableau de bord.',
    help_navigation_arrows: 'Des flèches sous le titre mènent à la période précédente ou suivante. Après un rechargement, la période actuelle s\'applique de nouveau.',
    collection_key: 'Clé de la sélection de date (facultatif)',
    help_collection_key: 'Nécessaire seulement si la sélection de date a une « collection_key » dans son YAML ; saisis alors la même ici.',
    navPrev: 'Période précédente',
    navNext: 'Période suivante',
    navToday: 'Aujourd\'hui',
    navAsOf: 'État : {day}',
    navFixed: '{period}, période fixe',
    navInexact: 'Sélection : {range}. La période affichée est celle du dernier jour sélectionné.',
    navFuture: 'Sélection : {range}. Il n\'y a pas encore de valeurs.',
    navMissing: 'Aucune sélection de date de Home Assistant trouvée sur ce tableau de bord.',
    navFailed: '{period} : chargement impossible.',
    style: 'Apparence',
    period_saved: 'Comme enregistré dans le graphique',
    legend: 'Afficher la légende',
    legend_style: 'Style de légende',
    legendStyle_chart: 'Comme dans le graphique',
    legendStyle_chips: 'Pastilles',
    legendStyle_table: 'Tableau',
    legendStyle_off: 'Désactivé',
    legend_size: 'Taille de la légende',
    legendSize_chart: 'Comme dans le graphique',
    legendSize_normal: 'Normal',
    legendSize_small: 'Petit',
    legend_metrics: 'Indicateurs de la légende (vide : comme dans le graphique)',
    metric_last: 'Actuel',
    metric_average: 'Moyenne',
    metric_sum: 'Somme',
    period_day: 'Aujourd\'hui',
    period_week: 'Cette semaine',
    period_month: 'Ce mois-ci',
    period_year: 'Cette année',
    period_24h: 'Dernières 24 heures',
    period_7d: '7 derniers jours',
    period_30d: '30 derniers jours',
    style_auto: 'Par entité (ligne ou barres)',
    style_stacked: 'Barres empilées',
    style_percent: 'Parts en pourcentage',
    title: 'Titre (vide : nom du graphique)',
    title_element: 'Titre (vide : nom de l\'élément)',
    title_table: 'Titre (vide : nom du tableau)',
    period_group: 'Période et décalage',
    legend_more: 'Personnaliser la légende',
    'desc_energie.zeitraeume': 'Valeurs d\'énergie du mois, du mois précédent et de l\'année comparées, au choix avec l\'année précédente et la différence.',
    'desc_energie.matrix': 'Une grandeur d\'énergie par mois et par année sous forme de tableau (années × mois).',
    'desc_energie.monatsvergleich': 'Les valeurs mensuelles d\'une grandeur d\'énergie comparées sur plusieurs années.',
    'desc_energie.anteile': 'Parts des consommateurs ou de l\'approvisionnement sur une période.',
    'desc_energie.kennzahlen': 'Tuiles avec les quantités d\'énergie et la comparaison avec la période précédente, au choix avec l\'évolution ; également autonomie et autoconsommation.',
    'desc_energie.speicher': 'La batterie avec son état de charge ; pour une journée ou une semaine, avec la courbe horaire de l\'état de charge.',
    'desc_energie.rekorde': 'Records d\'énergie, comme le jour de plus forte production, l\'injection la plus élevée et la consommation la plus élevée.',
    'desc_energie.kenntage': 'Jours caractéristiques par année ; au choix les années et « jusqu\'à aujourd\'hui » ou des années complètes.',
    'desc_energie.veraenderungen': 'Ce qui a changé chez les consommateurs ; le nombre de consommateurs est réglable.',
    'desc_energie.heatmap': 'Le profil de charge journalier de l\'énergie en carte de chaleur sur une semaine, un mois ou une année.',
    'desc_wetter.kennzahlen': 'Tuiles avec les valeurs météo actuelles ; lesquelles, au choix.',
    'desc_wetter.monatsvergleich': 'Les valeurs mensuelles d\'une grandeur météo (température, précipitations, soleil) comparées sur plusieurs années.',
    'desc_wetter.matrix': 'La vue annuelle de la météo en carte de chaleur, jour par jour.',
    'desc_wetter.zeitraeume': 'Valeurs météo pour aujourd\'hui, hier, le mois, le mois précédent et l\'année, au choix avec l\'année précédente ; le groupe détermine les valeurs.',
    moreSettings: 'Autres paramètres',
    help_vorjahr: 'Affiche à côté de chaque colonne la valeur de l\'année précédente.',
    help_diff: 'Affiche sous la valeur la variation par rapport à l\'année précédente. Nécessite « Comparer avec l\'année précédente ».',
    help_offset: '0 est la période actuelle, −1 la précédente.',
    refresh: 'Actualisation',
    help_refresh: 'Vide : 60 secondes, au moins 15.',
    height: 'Hauteur',
    help_height: 'Vide : 260 pixels pour les graphiques, hauteur du contenu pour les tableaux et les éléments.',
    tap_action: 'Au toucher',
    notSupportedShort: 'pas encore affichable',
    description: 'Affiche des graphiques, tableaux et entités de Zeitarchiv ainsi que des éléments des tableaux de bord de l\'application (énergie et météo).',
  },
  es: {
    loading: 'Cargando …',
    chartLabel: 'Gráfico {title}',
    sum: 'suma',
    last: 'último',
    more: 'y {n} más',
    noData: 'Sin datos',
    chooseChart: 'Elige un gráfico, una tabla, un bloque o entidades de Zeitarchiv.',
    noVisible: 'La tabla no tiene filas ni columnas visibles.',
    unsupported: 'La tarjeta aún no puede mostrar esta representación.',
    stale: 'Datos de hace {min} min, Zeitarchiv no accesible',
    not_loaded: 'No hay ninguna conexión con Zeitarchiv configurada.',
    app_outdated: 'La aplicación Zeitarchiv es demasiado antigua para la tarjeta. Actualiza la aplicación.',
    not_found: 'Este gráfico, esta tabla o alguna de las entidades no existe (ya) en Zeitarchiv.',
    invalid: 'La aplicación ha rechazado los ajustes de la tarjeta.',
    tooManyEntities: 'La tarjeta muestra como máximo {max} entidades. Para más, guarda un gráfico en Zeitarchiv.',
    runAction: 'Ejecutar la acción de la tarjeta',
    too_large: 'Hay demasiados puntos de datos para este periodo. Elige un periodo más corto.',
    busy: 'Zeitarchiv está ocupado, se reintentará en breve.',
    auth_failed: 'Zeitarchiv ha rechazado las credenciales.',
    unreachable: 'Zeitarchiv no está accesible.',
    app_error: 'Zeitarchiv ha notificado un error. Los detalles están en el registro de la aplicación.',
    staleError: 'Error en Zeitarchiv · datos de hace {min} min',
    missingSeries: '{count} de {total} series no cargadas',
    limitedSeries: '{count} de {total} series: demasiados valores brutos',
    notShared: 'No compartida: los demás usuarios no ven esta tarjeta. Compártela en los ajustes de la integración, en «Compartir tarjeta».',
    entitiesAdminOnly: 'Solo los administradores ven las entidades directamente. Para otros usuarios, comparte un gráfico guardado.',
    unauthorized: 'No compartido contigo. Un administrador puede compartir gráficos y tablas en los ajustes de la integración, en «Compartir tarjeta».',
    unknown: 'No se ha podido cargar la tarjeta.',
    spec: 'La tarjeta no coincide con la versión de la aplicación Zeitarchiv.',
    script: 'La tarjeta no ha podido cargar sus archivos.',
    source: 'Origen',
    sourceChart: 'Gráfico guardado',
    sourceTable: 'Tabla guardada',
    table_id: 'Tabla de Zeitarchiv',
    sourceEntities: 'Entidades directamente',
    sourceElement: 'Bloque del panel',
    element: 'Bloque',
    element_columns: 'Columnas',
    element_vorjahr: 'Comparar con el año anterior',
    element_diff: 'Mostrar diferencia',
    column_heute: 'Hoy',
    column_gestern: 'Ayer',
    column_monat: 'Este mes',
    column_vormonat: 'Mes pasado',
    column_jahr: 'Este año',
    not_configured: 'Este bloque no está configurado en la aplicación Zeitarchiv.',
    elementsNone: 'Aún no hay ningún bloque configurado en la aplicación Zeitarchiv.',
    elementsOutdated: 'La integración no conoce este bloque. Actualiza la integración.',
    elementAdminOnly: 'Solo los administradores ven los bloques del panel.',
    element_offset: 'Periodos atrás (0 = actual)',
    element_side: 'Lado',
   
    side_verbrauch: 'Consumo',
    side_versorgung: 'Suministro',
    element_values: 'Valores',
    element_sparkline: 'Mostrar evolución',
    element_metric: 'Indicador',
    element_band: 'Mostrar el rango de los años',
    metric_temperature: 'Temperatura',
    metric_precip: 'Precipitación',
    metric_sun: 'Horas de sol',
    metric_avg: 'Temperatura media',
    metric_max: 'Máx',
    metric_min: 'Mín',
    weather_metric_max: 'Máx',
    weather_metric_min: 'Mín',
    element_role: 'Valor',
    element_years: 'Años',
    element_group: 'Grupo',
    group_basis: 'Resumen',
    group_wind: 'Viento y sol',
    group_klima: 'Temperatura y clima',
    role_erzeugung: 'Generación',
    role_einspeisung: 'Vertido a la red',
    role_netzbezug: 'Consumo de la red',
    role_verbrauch: 'Consumo',
    years_5: 'Últimos 5',
    years_10: 'Últimos 10',
    years_0: 'Todos',
    element_mode: 'Recuento',
    mode_bis_jetzt: 'Hasta hoy',
    mode_komplett: 'Periodos completos',
    element_limit: 'Cantidad',
    chart_id: 'Gráfico de Zeitarchiv',
    entities: 'Entidades (solo archivadas)',
    period: 'Periodo',
    navigation: 'Cambiar de periodo',
    navigation_off: 'No (periodo fijo)',
    navigation_energy: 'Seguir la selección de fecha de Home Assistant',
    navigation_arrows: 'Flechas en la tarjeta',
    help_navigation_off: 'La tarjeta muestra siempre el periodo elegido arriba.',
    help_navigation_energy: 'Sigue la tarjeta «Selección de fecha de energía» del mismo panel.',
    help_navigation_arrows: 'Las flechas bajo el título llevan al periodo anterior y al siguiente. Al recargar vuelve a valer el actual.',
    collection_key: 'Clave de la selección de fecha (opcional)',
    help_collection_key: 'Solo es necesaria si la selección de fecha tiene una «collection_key» en su YAML; introduce aquí la misma.',
    navPrev: 'Periodo anterior',
    navNext: 'Periodo siguiente',
    navToday: 'Hoy',
    navAsOf: 'Estado: {day}',
    navFixed: '{period}, periodo fijo',
    navInexact: 'Seleccionado: {range}. Se muestra el periodo con el último día seleccionado.',
    navFuture: 'Seleccionado: {range}. Todavía no hay valores.',
    navMissing: 'No se ha encontrado ninguna selección de fecha de Home Assistant en este panel.',
    navFailed: 'No se ha podido cargar: {period}.',
    style: 'Apariencia',
    period_saved: 'Como se guardó en el gráfico',
    legend: 'Mostrar leyenda',
    legend_style: 'Estilo de leyenda',
    legendStyle_chart: 'Como en el gráfico',
    legendStyle_chips: 'Chips',
    legendStyle_table: 'Tabla',
    legendStyle_off: 'Desactivado',
    legend_size: 'Tamaño de la leyenda',
    legendSize_chart: 'Como en el gráfico',
    legendSize_normal: 'Normal',
    legendSize_small: 'Pequeño',
    legend_metrics: 'Indicadores de la leyenda (vacío: como en el gráfico)',
    metric_last: 'Actual',
    metric_average: 'Media',
    metric_sum: 'Suma',
    period_day: 'Hoy',
    period_week: 'Esta semana',
    period_month: 'Este mes',
    period_year: 'Este año',
    period_24h: 'Últimas 24 horas',
    period_7d: 'Últimos 7 días',
    period_30d: 'Últimos 30 días',
    style_auto: 'Por entidad (línea o barras)',
    style_stacked: 'Barras apiladas',
    style_percent: 'Proporciones en porcentaje',
    title: 'Título (vacío: nombre del gráfico)',
    title_element: 'Título (vacío: nombre del bloque)',
    title_table: 'Título (vacío: nombre de la tabla)',
    period_group: 'Periodo y desfase',
    legend_more: 'Personalizar leyenda',
    'desc_energie.zeitraeume': 'Valores de energía del mes, el mes anterior y el año comparados, opcionalmente con el año anterior y la diferencia.',
    'desc_energie.matrix': 'Una magnitud de energía por mes y año como tabla (años × meses).',
    'desc_energie.monatsvergleich': 'Los valores mensuales de una magnitud de energía comparados a lo largo de varios años.',
    'desc_energie.anteile': 'Proporciones de los consumidores o del suministro en un periodo.',
    'desc_energie.kennzahlen': 'Mosaicos con cantidades de energía y la comparación con el periodo anterior, opcionalmente con la evolución; también autosuficiencia y autoconsumo.',
    'desc_energie.speicher': 'La batería con su estado de carga; para un día o una semana, con la curva horaria del estado de carga.',
    'desc_energie.rekorde': 'Récords de energía, como el día de mayor generación, el mayor vertido a la red y el mayor consumo.',
    'desc_energie.kenntage': 'Días característicos por año; puedes elegir los años y «hasta hoy» o años completos.',
    'desc_energie.veraenderungen': 'Lo que ha cambiado en los consumidores; el número de consumidores es configurable.',
    'desc_energie.heatmap': 'El perfil de carga diario de la energía como mapa de calor durante una semana, un mes o un año.',
    'desc_wetter.kennzahlen': 'Mosaicos con los valores meteorológicos actuales; cuáles, a elegir.',
    'desc_wetter.monatsvergleich': 'Los valores mensuales de una magnitud meteorológica (temperatura, precipitación, sol) comparados a lo largo de varios años.',
    'desc_wetter.matrix': 'El resumen anual del tiempo como mapa de calor, día a día.',
    'desc_wetter.zeitraeume': 'Valores meteorológicos de hoy, ayer, el mes, el mes anterior y el año, opcionalmente con el año anterior; el grupo determina los valores.',
    moreSettings: 'Más ajustes',
    help_vorjahr: 'Muestra junto a cada columna el valor del año anterior.',
    help_diff: 'Muestra bajo el valor el cambio respecto al año anterior. Requiere «Comparar con el año anterior».',
    help_offset: '0 es el periodo actual, −1 el anterior.',
    refresh: 'Actualización',
    help_refresh: 'Vacío: 60 segundos, mínimo 15.',
    height: 'Altura',
    help_height: 'Vacío: 260 píxeles en gráficos, la altura del contenido en tablas y bloques.',
    tap_action: 'Al tocar',
    notSupportedShort: 'aún no se puede mostrar',
    description: 'Muestra gráficos, tablas y entidades de Zeitarchiv, así como bloques de los paneles de la aplicación (energía y tiempo).',
  },
  pt: {
    loading: 'A carregar …',
    chartLabel: 'Gráfico {title}',
    sum: 'soma',
    last: 'último',
    more: 'e mais {n}',
    noData: 'Sem dados',
    chooseChart: 'Escolha um gráfico, uma tabela, um bloco ou entidades do Zeitarchiv.',
    noVisible: 'A tabela não tem linhas nem colunas visíveis.',
    unsupported: 'O cartão ainda não consegue mostrar esta representação.',
    stale: 'Dados de há {min} min, Zeitarchiv inacessível',
    not_loaded: 'Nenhuma ligação ao Zeitarchiv configurada.',
    app_outdated: 'A aplicação Zeitarchiv é demasiado antiga para o cartão. Atualize a aplicação.',
    not_found: 'Este gráfico, esta tabela ou uma das entidades não existe (ou já não existe) no Zeitarchiv.',
    invalid: 'A aplicação rejeitou as definições do cartão.',
    tooManyEntities: 'O cartão mostra no máximo {max} entidades. Para mais, guarde um gráfico no Zeitarchiv.',
    runAction: 'Executar a ação do cartão',
    too_large: 'Existem demasiados pontos de dados para este período. Escolha um período mais curto.',
    busy: 'O Zeitarchiv está ocupado, nova tentativa em breve.',
    auth_failed: 'O Zeitarchiv rejeitou as credenciais.',
    unreachable: 'O Zeitarchiv está inacessível.',
    app_error: 'O Zeitarchiv comunicou um erro. Os detalhes estão no registo da aplicação.',
    staleError: 'Erro no Zeitarchiv · dados de há {min} min',
    missingSeries: '{count} de {total} séries não carregadas',
    limitedSeries: '{count} de {total} séries: demasiados valores brutos',
    notShared: 'Não partilhado: os outros utilizadores não veem este cartão. A partilha faz-se nas definições da integração, em «Partilhar cartão».',
    entitiesAdminOnly: 'Apenas os administradores veem as entidades diretamente. Para outros utilizadores, partilhe um gráfico guardado.',
    unauthorized: 'Não partilhado com este utilizador. Um administrador pode partilhar gráficos e tabelas nas definições da integração, em «Partilhar cartão».',
    unknown: 'Não foi possível carregar o cartão.',
    spec: 'O cartão não corresponde à versão da aplicação Zeitarchiv.',
    script: 'O cartão não conseguiu carregar os seus ficheiros.',
    source: 'Origem',
    sourceChart: 'Gráfico guardado',
    sourceTable: 'Tabela guardada',
    table_id: 'Tabela do Zeitarchiv',
    sourceEntities: 'Entidades diretamente',
    sourceElement: 'Bloco do painel',
    element: 'Bloco',
    element_columns: 'Colunas',
    element_vorjahr: 'Comparar com o ano anterior',
    element_diff: 'Mostrar diferença',
    column_heute: 'Hoje',
    column_gestern: 'Ontem',
    column_monat: 'Este mês',
    column_vormonat: 'Mês passado',
    column_jahr: 'Este ano',
    not_configured: 'Este bloco não está configurado na aplicação Zeitarchiv.',
    elementsNone: 'Ainda não existe nenhum bloco configurado na aplicação Zeitarchiv.',
    elementsOutdated: 'A integração não conhece este bloco. Atualize a integração.',
    elementAdminOnly: 'Apenas os administradores veem os blocos do painel.',
    element_offset: 'Períodos para trás (0 = atual)',
    element_side: 'Lado',
   
    side_verbrauch: 'Consumo',
    side_versorgung: 'Abastecimento',
    element_values: 'Valores',
    element_sparkline: 'Mostrar evolução',
    element_metric: 'Indicador',
    element_band: 'Mostrar o intervalo dos anos',
    metric_temperature: 'Temperatura',
    metric_precip: 'Precipitação',
    metric_sun: 'Horas de sol',
    metric_avg: 'Temperatura média',
    metric_max: 'Máx',
    metric_min: 'Mín',
    weather_metric_max: 'Máx',
    weather_metric_min: 'Mín',
    element_role: 'Valor',
    element_years: 'Anos',
    element_group: 'Grupo',
    group_basis: 'Visão geral',
    group_wind: 'Vento e sol',
    group_klima: 'Temperatura e clima',
    role_erzeugung: 'Produção',
    role_einspeisung: 'Injeção na rede',
    role_netzbezug: 'Consumo da rede',
    role_verbrauch: 'Consumo',
    years_5: 'Últimos 5',
    years_10: 'Últimos 10',
    years_0: 'Todos',
    element_mode: 'Contagem',
    mode_bis_jetzt: 'Até hoje',
    mode_komplett: 'Períodos completos',
    element_limit: 'Quantidade',
    chart_id: 'Gráfico do Zeitarchiv',
    entities: 'Entidades (apenas arquivadas)',
    period: 'Período',
    navigation: 'Mudar de período',
    navigation_off: 'Não (período fixo)',
    navigation_energy: 'Seguir a seleção de data do Home Assistant',
    navigation_arrows: 'Setas no cartão',
    help_navigation_off: 'O cartão mostra sempre o período escolhido acima.',
    help_navigation_energy: 'Segue o cartão «Seleção de data da energia» do mesmo painel.',
    help_navigation_arrows: 'As setas por baixo do título levam ao período anterior e ao seguinte. Ao recarregar, volta a valer o atual.',
    collection_key: 'Chave da seleção de data (opcional)',
    help_collection_key: 'Só é necessária se a seleção de data tiver uma «collection_key» no seu YAML; introduz aqui a mesma.',
    navPrev: 'Período anterior',
    navNext: 'Período seguinte',
    navToday: 'Hoje',
    navAsOf: 'Estado: {day}',
    navFixed: '{period}, período fixo',
    navInexact: 'Selecionado: {range}. É mostrado o período com o último dia selecionado.',
    navFuture: 'Selecionado: {range}. Ainda não há valores.',
    navMissing: 'Não foi encontrada nenhuma seleção de data do Home Assistant neste painel.',
    navFailed: 'Não foi possível carregar: {period}.',
    style: 'Aspeto',
    period_saved: 'Como guardado no gráfico',
    legend: 'Mostrar legenda',
    legend_style: 'Estilo da legenda',
    legendStyle_chart: 'Como no gráfico',
    legendStyle_chips: 'Chips',
    legendStyle_table: 'Tabela',
    legendStyle_off: 'Desligado',
    legend_size: 'Tamanho da legenda',
    legendSize_chart: 'Como no gráfico',
    legendSize_normal: 'Normal',
    legendSize_small: 'Pequeno',
    legend_metrics: 'Indicadores da legenda (vazio: como no gráfico)',
    metric_last: 'Atual',
    metric_average: 'Média',
    metric_sum: 'Soma',
    period_day: 'Hoje',
    period_week: 'Esta semana',
    period_month: 'Este mês',
    period_year: 'Este ano',
    period_24h: 'Últimas 24 horas',
    period_7d: 'Últimos 7 dias',
    period_30d: 'Últimos 30 dias',
    style_auto: 'Por entidade (linha ou barras)',
    style_stacked: 'Barras empilhadas',
    style_percent: 'Proporções em percentagem',
    title: 'Título (vazio: nome do gráfico)',
    title_element: 'Título (vazio: nome do bloco)',
    title_table: 'Título (vazio: nome da tabela)',
    period_group: 'Período e desfasamento',
    legend_more: 'Personalizar legenda',
    'desc_energie.zeitraeume': 'Valores de energia do mês, do mês anterior e do ano em comparação, opcionalmente com o ano anterior e a diferença.',
    'desc_energie.matrix': 'Uma grandeza de energia por mês e ano em forma de tabela (anos × meses).',
    'desc_energie.monatsvergleich': 'Os valores mensais de uma grandeza de energia comparados ao longo de vários anos.',
    'desc_energie.anteile': 'Proporções dos consumidores ou do abastecimento num período.',
    'desc_energie.kennzahlen': 'Mosaicos com quantidades de energia e a comparação com o período anterior, opcionalmente com a evolução; também autossuficiência e autoconsumo.',
    'desc_energie.speicher': 'A bateria com o seu estado de carga; para um dia ou uma semana, com a curva horária do estado de carga.',
    'desc_energie.rekorde': 'Recordes de energia, como o dia de maior produção, a maior injeção na rede e o maior consumo.',
    'desc_energie.kenntage': 'Dias característicos por ano; é possível escolher os anos e «até hoje» ou anos completos.',
    'desc_energie.veraenderungen': 'O que mudou nos consumidores; o número de consumidores é configurável.',
    'desc_energie.heatmap': 'O perfil de carga diário da energia como mapa de calor ao longo de uma semana, um mês ou um ano.',
    'desc_wetter.kennzahlen': 'Mosaicos com os valores meteorológicos atuais; quais, à escolha.',
    'desc_wetter.monatsvergleich': 'Os valores mensais de uma grandeza meteorológica (temperatura, precipitação, sol) comparados ao longo de vários anos.',
    'desc_wetter.matrix': 'A visão anual do tempo como mapa de calor, dia a dia.',
    'desc_wetter.zeitraeume': 'Valores meteorológicos de hoje, ontem, do mês, do mês anterior e do ano, opcionalmente com o ano anterior; o grupo determina os valores.',
    moreSettings: 'Mais definições',
    help_vorjahr: 'Mostra ao lado de cada coluna o valor do ano anterior.',
    help_diff: 'Mostra por baixo do valor a variação face ao ano anterior. Requer «Comparar com o ano anterior».',
    help_offset: '0 é o período atual, −1 o anterior.',
    refresh: 'Atualização',
    help_refresh: 'Vazio: 60 segundos, no mínimo 15.',
    height: 'Altura',
    help_height: 'Vazio: 260 píxeis nos gráficos, a altura do conteúdo nas tabelas e blocos.',
    tap_action: 'Ao tocar',
    notSupportedShort: 'ainda não apresentável',
    description: 'Mostra gráficos, tabelas e entidades do Zeitarchiv, bem como blocos dos painéis da aplicação (energia e meteorologia).',
  },
  pl: {
    loading: 'Wczytywanie …',
    chartLabel: 'Wykres {title}',
    sum: 'suma',
    last: 'ostatnio',
    more: 'i {n} więcej',
    noData: 'Brak danych',
    chooseChart: 'Wybierz wykres, tabelę, blok lub encje z Zeitarchiv.',
    noVisible: 'Tabela nie ma widocznych wierszy ani kolumn.',
    unsupported: 'Karta nie wyświetla jeszcze tego rodzaju wykresu.',
    stale: 'Stan sprzed {min} min, Zeitarchiv niedostępny',
    not_loaded: 'Nie skonfigurowano połączenia z Zeitarchiv.',
    app_outdated: 'Aplikacja Zeitarchiv jest za stara dla tej karty. Zaktualizuj aplikację.',
    not_found: 'Ten wykres, ta tabela lub jedna z encji nie istnieje (już) w Zeitarchiv.',
    invalid: 'Aplikacja odrzuciła ustawienia karty.',
    tooManyEntities: 'Karta pokazuje najwyżej {max} encji. Aby pokazać więcej, zapisz wykres w Zeitarchiv.',
    runAction: 'Wykonaj akcję karty',
    too_large: 'W tym okresie jest za dużo punktów danych. Wybierz krótszy okres.',
    busy: 'Zeitarchiv jest teraz zajęty, wkrótce kolejna próba.',
    auth_failed: 'Zeitarchiv odrzucił dane dostępowe.',
    unreachable: 'Zeitarchiv jest niedostępny.',
    app_error: 'Zeitarchiv zgłosił błąd. Szczegóły znajdziesz w dzienniku aplikacji.',
    staleError: 'Błąd w Zeitarchiv · stan sprzed {min} min',
    missingSeries: 'Nie wczytano serii: {count} z {total}',
    limitedSeries: 'Serie: {count} z {total} – zbyt wiele wartości surowych',
    notShared: 'Nieudostępniona: inni użytkownicy nie zobaczą tej karty. Udostępnij ją w ustawieniach integracji w sekcji „Udostępnij kartę”.',
    entitiesAdminOnly: 'Encje bezpośrednio widzą tylko administratorzy. Dla innych użytkowników udostępnij zapisany wykres.',
    unauthorized: 'Nieudostępnione dla ciebie. Administrator może udostępnić wykresy i tabele w ustawieniach integracji w sekcji „Udostępnij kartę”.',
    unknown: 'Nie udało się wczytać karty.',
    spec: 'Karta nie pasuje do wersji aplikacji Zeitarchiv.',
    script: 'Karta nie mogła wczytać swoich plików.',
    source: 'Źródło',
    sourceChart: 'Zapisany wykres',
    sourceTable: 'Zapisana tabela',
    table_id: 'Tabela z Zeitarchiv',
    sourceEntities: 'Encje bezpośrednio',
    sourceElement: 'Blok dashboardu',
    element: 'Blok',
    element_columns: 'Kolumny',
    element_vorjahr: 'Porównaj z poprzednim rokiem',
    element_diff: 'Pokaż różnicę',
    column_heute: 'Dziś',
    column_gestern: 'Wczoraj',
    column_monat: 'Ten miesiąc',
    column_vormonat: 'Poprzedni miesiąc',
    column_jahr: 'Ten rok',
    not_configured: 'Ten blok nie jest skonfigurowany w aplikacji Zeitarchiv.',
    elementsNone: 'W aplikacji Zeitarchiv nie skonfigurowano jeszcze żadnego bloku.',
    elementsOutdated: 'Integracja nie zna tego bloku. Zaktualizuj integrację.',
    elementAdminOnly: 'Bloki dashboardu widzą tylko administratorzy.',
    element_offset: 'Okresy wstecz (0 = bieżący)',
    element_side: 'Strona',
   
    side_verbrauch: 'Zużycie',
    side_versorgung: 'Zasilanie',
    element_values: 'Wartości',
    element_sparkline: 'Pokaż przebieg',
    element_metric: 'Wskaźnik',
    element_band: 'Pokaż zakres lat',
    metric_temperature: 'Temperatura',
    metric_precip: 'Opady',
    metric_sun: 'Godziny nasłonecznienia',
    metric_avg: 'Temperatura Ø',
    metric_max: 'Maks',
    metric_min: 'Min',
    weather_metric_max: 'Maks',
    weather_metric_min: 'Min',
    element_role: 'Wartość',
    element_years: 'Lata',
    element_group: 'Grupa',
    group_basis: 'Przegląd',
    group_wind: 'Wiatr i słońce',
    group_klima: 'Temperatura i klimat',
    role_erzeugung: 'Produkcja',
    role_einspeisung: 'Oddawanie do sieci',
    role_netzbezug: 'Pobór z sieci',
    role_verbrauch: 'Zużycie',
    years_5: 'Ostatnie 5',
    years_10: 'Ostatnie 10',
    years_0: 'Wszystkie',
    element_mode: 'Zliczanie',
    mode_bis_jetzt: 'Do dziś',
    mode_komplett: 'Pełne okresy',
    element_limit: 'Liczba',
    chart_id: 'Wykres z Zeitarchiv',
    entities: 'Encje (tylko archiwizowane)',
    period: 'Okres',
    navigation: 'Zmiana okresu',
    navigation_off: 'Nie (stały okres)',
    navigation_energy: 'Podążaj za wyborem daty w Home Assistant',
    navigation_arrows: 'Strzałki na karcie',
    help_navigation_off: 'Karta zawsze pokazuje okres wybrany powyżej.',
    help_navigation_energy: 'Podąża za kartą wyboru daty energii na tym samym dashboardzie.',
    help_navigation_arrows: 'Strzałki pod tytułem prowadzą do poprzedniego i następnego okresu. Po ponownym wczytaniu znów obowiązuje bieżący.',
    collection_key: 'Klucz wyboru daty (opcjonalnie)',
    help_collection_key: 'Potrzebny tylko wtedy, gdy wybór daty ma w YAML „collection_key”; wpisz tu ten sam.',
    navPrev: 'Poprzedni okres',
    navNext: 'Następny okres',
    navToday: 'Dziś',
    navAsOf: 'Stan: {day}',
    navFixed: '{period}, stały okres',
    navInexact: 'Wybrano: {range}. Widoczny jest okres z ostatnim wybranym dniem.',
    navFuture: 'Wybrano: {range}. Nie ma jeszcze wartości.',
    navMissing: 'Na tym dashboardzie nie znaleziono wyboru daty Home Assistant.',
    navFailed: 'Nie udało się wczytać: {period}.',
    style: 'Wygląd',
    period_saved: 'Jak zapisano w wykresie',
    legend: 'Pokaż legendę',
    legend_style: 'Styl legendy',
    legendStyle_chart: 'Jak w wykresie',
    legendStyle_chips: 'Chipy',
    legendStyle_table: 'Tabela',
    legendStyle_off: 'Wył.',
    legend_size: 'Rozmiar legendy',
    legendSize_chart: 'Jak w wykresie',
    legendSize_normal: 'Normalny',
    legendSize_small: 'Mały',
    legend_metrics: 'Wskaźniki legendy (puste: jak w wykresie)',
    metric_last: 'Bieżące',
    metric_average: 'Średnia',
    metric_sum: 'Suma',
    period_day: 'Dziś',
    period_week: 'Ten tydzień',
    period_month: 'Ten miesiąc',
    period_year: 'Ten rok',
    period_24h: 'Ostatnie 24 godziny',
    period_7d: 'Ostatnie 7 dni',
    period_30d: 'Ostatnie 30 dni',
    style_auto: 'Według encji (linia lub słupki)',
    style_stacked: 'Słupki skumulowane',
    style_percent: 'Udziały w procentach',
    title: 'Tytuł (puste: nazwa wykresu)',
    title_element: 'Tytuł (puste: nazwa bloku)',
    title_table: 'Tytuł (puste: nazwa tabeli)',
    period_group: 'Okres i przesunięcie',
    legend_more: 'Dostosuj legendę',
    'desc_energie.zeitraeume': 'Porównanie wartości energii za ten miesiąc, poprzedni miesiąc i ten rok, opcjonalnie z poprzednim rokiem i różnicą.',
    'desc_energie.matrix': 'Jedna wielkość energii na miesiąc i rok jako tabela (lata × miesiące).',
    'desc_energie.monatsvergleich': 'Porównanie wartości miesięcznych jednej wielkości energii z kilku lat.',
    'desc_energie.anteile': 'Udziały odbiorników lub źródeł zasilania w danym okresie.',
    'desc_energie.kennzahlen': 'Kafelki z ilościami energii i porównaniem z poprzednim okresem, opcjonalnie z przebiegiem; także samowystarczalność i autokonsumpcja.',
    'desc_energie.speicher': 'Magazyn energii ze stanem naładowania; dla dnia lub tygodnia z godzinową krzywą stanu naładowania.',
    'desc_energie.rekorde': 'Rekordy energii, np. dzień najwyższej produkcji, najwyższe oddawanie do sieci i najwyższe zużycie.',
    'desc_energie.kenntage': 'Dni charakterystyczne na rok; do wyboru lata oraz „do dziś” lub pełne lata.',
    'desc_energie.veraenderungen': 'Co zmieniło się u odbiorników; liczbę odbiorników można wybrać.',
    'desc_energie.heatmap': 'Dobowy profil obciążenia energii jako mapa cieplna dla tygodnia, miesiąca lub roku.',
    'desc_wetter.kennzahlen': 'Kafelki z bieżącymi wartościami pogody; można wybrać, które.',
    'desc_wetter.monatsvergleich': 'Porównanie wartości miesięcznych jednej wielkości pogodowej (temperatura, opady, słońce) z kilku lat.',
    'desc_wetter.matrix': 'Roczny przegląd pogody jako mapa cieplna, dzień po dniu.',
    'desc_wetter.zeitraeume': 'Wartości pogody za dziś, wczoraj, ten miesiąc, poprzedni miesiąc i ten rok, opcjonalnie z poprzednim rokiem; grupa określa wartości.',
    moreSettings: 'Więcej ustawień',
    help_vorjahr: 'Pokazuje obok każdej kolumny wartość z poprzedniego roku.',
    help_diff: 'Pokazuje pod wartością zmianę względem poprzedniego roku. Wymaga opcji „Porównaj z poprzednim rokiem”.',
    help_offset: '0 to bieżący okres, −1 poprzedni.',
    refresh: 'Odświeżanie',
    help_refresh: 'Puste: 60 sekund, co najmniej 15.',
    height: 'Wysokość',
    help_height: 'Puste: 260 pikseli dla wykresów, dla tabel i bloków wysokość według zawartości.',
    tap_action: 'Po dotknięciu',
    notSupportedShort: 'jeszcze nieobsługiwane',
    description: 'Pokazuje wykresy, tabele i encje z Zeitarchiv oraz bloki z dashboardów aplikacji (energia i pogoda).',
  },
  nl: {
    loading: 'Laden …',
    chartLabel: 'Grafiek {title}',
    sum: 'totaal',
    last: 'laatst',
    more: 'en nog {n}',
    noData: 'Geen gegevens',
    chooseChart: 'Kies een grafiek, een tabel, een bouwsteen of entiteiten uit Zeitarchiv.',
    noVisible: 'De tabel heeft geen zichtbare rijen of kolommen.',
    unsupported: 'Deze weergave kan de kaart nog niet tonen.',
    stale: 'Stand van {min} min geleden, Zeitarchiv niet bereikbaar',
    not_loaded: 'Geen Zeitarchiv-verbinding ingesteld.',
    app_outdated: 'De Zeitarchiv-app is te oud voor de kaart. Werk de app bij.',
    not_found: 'Deze grafiek, deze tabel of een van de entiteiten bestaat niet (meer) in Zeitarchiv.',
    invalid: 'De app heeft de instellingen van de kaart geweigerd.',
    tooManyEntities: 'De kaart toont maximaal {max} entiteiten. Sla voor meer een grafiek op in Zeitarchiv.',
    runAction: 'Actie van de kaart uitvoeren',
    too_large: 'Er zijn te veel datapunten voor deze periode. Kies een kortere periode.',
    busy: 'Zeitarchiv is bezig, er volgt zo een nieuwe poging.',
    auth_failed: 'Zeitarchiv heeft de inloggegevens geweigerd.',
    unreachable: 'Zeitarchiv is niet bereikbaar.',
    app_error: 'Zeitarchiv heeft een fout gemeld. Details staan in het logboek van de app.',
    staleError: 'Fout in Zeitarchiv · stand van {min} min geleden',
    missingSeries: '{count} van {total} reeksen niet geladen',
    limitedSeries: '{count} van {total} reeksen: te veel ruwe waarden',
    notShared: 'Niet gedeeld: andere gebruikers zien deze kaart niet. Delen kan in de instellingen van de integratie onder “Kaart delen”.',
    entitiesAdminOnly: 'Entiteiten direct zijn alleen zichtbaar voor beheerders. Deel voor andere gebruikers een opgeslagen grafiek.',
    unauthorized: 'Niet met jou gedeeld. Een beheerder kan grafieken en tabellen delen in de instellingen van de integratie onder “Kaart delen”.',
    unknown: 'De kaart kon niet worden geladen.',
    spec: 'De kaart past niet bij de versie van de Zeitarchiv-app.',
    script: 'De kaart kon haar bestanden niet laden.',
    source: 'Bron',
    sourceChart: 'Opgeslagen grafiek',
    sourceTable: 'Opgeslagen tabel',
    table_id: 'Tabel uit Zeitarchiv',
    sourceEntities: 'Entiteiten direct',
    sourceElement: 'Dashboard-bouwsteen',
    element: 'Bouwsteen',
    element_columns: 'Kolommen',
    element_vorjahr: 'Met vorig jaar vergelijken',
    element_diff: 'Verschil tonen',
    column_heute: 'Vandaag',
    column_gestern: 'Gisteren',
    column_monat: 'Deze maand',
    column_vormonat: 'Vorige maand',
    column_jahr: 'Dit jaar',
    not_configured: 'Deze bouwsteen is niet ingesteld in de Zeitarchiv-app.',
    elementsNone: 'In de Zeitarchiv-app is nog geen bouwsteen ingesteld.',
    elementsOutdated: 'De integratie kent deze bouwsteen niet. Werk de integratie bij.',
    elementAdminOnly: 'Dashboard-bouwstenen zijn alleen zichtbaar voor beheerders.',
    element_offset: 'Perioden terug (0 = huidig)',
    element_side: 'Kant',
   
    side_verbrauch: 'Verbruik',
    side_versorgung: 'Voorziening',
    element_values: 'Waarden',
    element_sparkline: 'Verloop tonen',
    element_metric: 'Kengetal',
    element_band: 'Bereik van de jaren tonen',
    metric_temperature: 'Temperatuur',
    metric_precip: 'Neerslag',
    metric_sun: 'Zonuren',
    metric_avg: 'Temperatuur gem.',
    metric_max: 'Max',
    metric_min: 'Min',
    weather_metric_max: 'Max',
    weather_metric_min: 'Min',
    element_role: 'Waarde',
    element_years: 'Jaren',
    element_group: 'Groep',
    group_basis: 'Overzicht',
    group_wind: 'Wind en zon',
    group_klima: 'Temperatuur en klimaat',
    role_erzeugung: 'Opwek',
    role_einspeisung: 'Teruglevering',
    role_netzbezug: 'Netafname',
    role_verbrauch: 'Verbruik',
    years_5: 'Laatste 5',
    years_10: 'Laatste 10',
    years_0: 'Alle',
    element_mode: 'Telling',
    mode_bis_jetzt: 'Tot vandaag',
    mode_komplett: 'Hele perioden',
    element_limit: 'Aantal',
    chart_id: 'Grafiek uit Zeitarchiv',
    entities: 'Entiteiten (alleen gearchiveerde)',
    period: 'Periode',
    navigation: 'Periode wisselen',
    navigation_off: 'Niet (vaste periode)',
    navigation_energy: 'Datumselectie van Home Assistant volgen',
    navigation_arrows: 'Pijlen in de kaart',
    help_navigation_off: 'De kaart toont altijd de hierboven gekozen periode.',
    help_navigation_energy: 'Volgt de kaart met de energiedatumselectie op hetzelfde dashboard.',
    help_navigation_arrows: 'Onder de titel staan pijlen voor de vorige en volgende periode. Na opnieuw laden geldt weer de huidige.',
    collection_key: 'Sleutel van de datumselectie (optioneel)',
    help_collection_key: 'Alleen nodig als de datumselectie in haar YAML een ‘collection_key’ heeft; vul hier dan dezelfde in.',
    navPrev: 'Vorige periode',
    navNext: 'Volgende periode',
    navToday: 'Vandaag',
    navAsOf: 'Stand: {day}',
    navFixed: '{period}, vaste periode',
    navInexact: 'Gekozen: {range}. Te zien is de periode met de laatst gekozen dag.',
    navFuture: 'Gekozen: {range}. Daarvoor zijn er nog geen waarden.',
    navMissing: 'Geen datumselectie van Home Assistant gevonden op dit dashboard.',
    navFailed: '{period} kon niet worden geladen.',
    style: 'Weergave',
    period_saved: 'Zoals in de grafiek opgeslagen',
    legend: 'Legenda tonen',
    legend_style: 'Legendastijl',
    legendStyle_chart: 'Zoals in de grafiek',
    legendStyle_chips: 'Chips',
    legendStyle_table: 'Tabel',
    legendStyle_off: 'Uit',
    legend_size: 'Legendagrootte',
    legendSize_chart: 'Zoals in de grafiek',
    legendSize_normal: 'Normaal',
    legendSize_small: 'Klein',
    legend_metrics: 'Kengetallen in de legenda (leeg: zoals in de grafiek)',
    metric_last: 'Huidig',
    metric_average: 'Gemiddelde',
    metric_sum: 'Totaal',
    period_day: 'Vandaag',
    period_week: 'Deze week',
    period_month: 'Deze maand',
    period_year: 'Dit jaar',
    period_24h: 'Laatste 24 uur',
    period_7d: 'Laatste 7 dagen',
    period_30d: 'Laatste 30 dagen',
    style_auto: 'Per entiteit (lijn of staven)',
    style_stacked: 'Gestapelde staven',
    style_percent: 'Aandelen in procent',
    title: 'Titel (leeg: naam van de grafiek)',
    title_element: 'Titel (leeg: naam van de bouwsteen)',
    title_table: 'Titel (leeg: naam van de tabel)',
    period_group: 'Periode en verschuiving',
    legend_more: 'Legenda aanpassen',
    'desc_energie.zeitraeume': 'Energiewaarden voor maand, vorige maand en jaar vergeleken, desgewenst met het vorige jaar en het verschil.',
    'desc_energie.matrix': 'Eén energiegrootheid per maand en jaar als tabel (jaren × maanden).',
    'desc_energie.monatsvergleich': 'De maandwaarden van één energiegrootheid vergeleken over meerdere jaren.',
    'desc_energie.anteile': 'Aandelen van de verbruikers of van de voorziening voor een periode.',
    'desc_energie.kennzahlen': 'Tegels met energiehoeveelheden en de vergelijking met de vorige periode, desgewenst met verloop; ook zelfvoorziening en eigen verbruik.',
    'desc_energie.speicher': 'De thuisbatterij met laadtoestand; bij een dag of week met de curve van de laadtoestand per uur.',
    'desc_energie.rekorde': 'Energierecords, zoals de sterkste opwekdag, de hoogste teruglevering en het hoogste verbruik.',
    'desc_energie.kenntage': 'Kenmerkende dagen per jaar; je kiest de jaren en “tot vandaag” of hele jaren.',
    'desc_energie.veraenderungen': 'Wat er bij de verbruikers is veranderd; het aantal verbruikers is instelbaar.',
    'desc_energie.heatmap': 'Het dagelijks belastingprofiel van de energie als heatmap over een week, een maand of een jaar.',
    'desc_wetter.kennzahlen': 'Tegels met de actuele weerwaarden; welke, is instelbaar.',
    'desc_wetter.monatsvergleich': 'De maandwaarden van een weergrootheid (temperatuur, neerslag, zon) vergeleken over meerdere jaren.',
    'desc_wetter.matrix': 'Het jaaroverzicht van het weer als heatmap, dag voor dag.',
    'desc_wetter.zeitraeume': 'Weerwaarden voor vandaag, gisteren, maand, vorige maand en jaar, desgewenst met het vorige jaar; de groep bepaalt de waarden.',
    moreSettings: 'Meer instellingen',
    help_vorjahr: 'Toont naast elke kolom de waarde van het vorige jaar.',
    help_diff: 'Toont onder de waarde de verandering ten opzichte van het vorige jaar. Vereist “Met vorig jaar vergelijken”.',
    help_offset: '0 is de huidige periode, −1 de periode ervoor.',
    refresh: 'Verversen',
    help_refresh: 'Leeg: 60 seconden, minimaal 15.',
    height: 'Hoogte',
    help_height: 'Leeg: bij grafieken 260 pixels, bij tabellen en bouwstenen zo hoog als de inhoud.',
    tap_action: 'Bij tikken',
    notSupportedShort: 'nog niet weer te geven',
    description: 'Toont grafieken, tabellen en entiteiten uit Zeitarchiv en bouwstenen uit de dashboards van de app (energie en weer).',
  },
  it: {
    loading: 'Caricamento …',
    chartLabel: 'Grafico {title}',
    sum: 'totale',
    last: 'ultimo',
    more: 'e altri {n}',
    noData: 'Nessun dato',
    chooseChart: 'Scegli un grafico, una tabella, un componente o delle entità da Zeitarchiv.',
    noVisible: 'La tabella non ha righe o colonne visibili.',
    unsupported: 'La scheda non può ancora mostrare questa visualizzazione.',
    stale: 'Dati di {min} min fa, Zeitarchiv non raggiungibile',
    not_loaded: 'Nessuna connessione a Zeitarchiv configurata.',
    app_outdated: 'L\'app Zeitarchiv è troppo vecchia per la scheda. Aggiorna l\'app.',
    not_found: 'Questo grafico, questa tabella o una delle entità non esiste (più) in Zeitarchiv.',
    invalid: 'L\'app ha rifiutato le impostazioni della scheda.',
    tooManyEntities: 'La scheda mostra al massimo {max} entità. Per mostrarne di più, salva un grafico in Zeitarchiv.',
    runAction: 'Esegui l\'azione della scheda',
    too_large: 'Ci sono troppi punti dati per questo periodo. Scegli un periodo più breve.',
    busy: 'Zeitarchiv è occupato, nuovo tentativo a breve.',
    auth_failed: 'Zeitarchiv ha rifiutato le credenziali.',
    unreachable: 'Zeitarchiv non è raggiungibile.',
    app_error: 'Zeitarchiv ha segnalato un errore. I dettagli sono nel registro dell\'app.',
    staleError: 'Errore in Zeitarchiv · dati di {min} min fa',
    missingSeries: '{count} serie su {total} non caricate',
    limitedSeries: '{count} serie su {total}: troppi valori grezzi',
    notShared: 'Non condivisa: gli altri utenti non vedono questa scheda. Puoi condividerla nelle impostazioni dell\'integrazione alla voce «Condividi scheda».',
    entitiesAdminOnly: 'Le entità dirette sono visibili solo agli amministratori. Per gli altri utenti condividi un grafico salvato.',
    unauthorized: 'Non condiviso con te. Un amministratore può condividere grafici e tabelle nelle impostazioni dell\'integrazione alla voce «Condividi scheda».',
    unknown: 'Impossibile caricare la scheda.',
    spec: 'La scheda non corrisponde alla versione dell\'app Zeitarchiv.',
    script: 'La scheda non è riuscita a caricare i suoi file.',
    source: 'Origine',
    sourceChart: 'Grafico salvato',
    sourceTable: 'Tabella salvata',
    table_id: 'Tabella da Zeitarchiv',
    sourceEntities: 'Entità dirette',
    sourceElement: 'Componente dashboard',
    element: 'Componente',
    element_columns: 'Colonne',
    element_vorjahr: 'Confronta con l\'anno precedente',
    element_diff: 'Mostra differenza',
    column_heute: 'Oggi',
    column_gestern: 'Ieri',
    column_monat: 'Questo mese',
    column_vormonat: 'Mese scorso',
    column_jahr: 'Quest\'anno',
    not_configured: 'Questo componente non è configurato nell\'app Zeitarchiv.',
    elementsNone: 'Nell\'app Zeitarchiv non è ancora configurato alcun componente.',
    elementsOutdated: 'L\'integrazione non conosce questo componente. Aggiorna l\'integrazione.',
    elementAdminOnly: 'I componenti della dashboard sono visibili solo agli amministratori.',
    element_offset: 'Periodi indietro (0 = attuale)',
    element_side: 'Lato',
   
    side_verbrauch: 'Consumo',
    side_versorgung: 'Fornitura',
    element_values: 'Valori',
    element_sparkline: 'Mostra andamento',
    element_metric: 'Indicatore',
    element_band: 'Mostra intervallo degli anni',
    metric_temperature: 'Temperatura',
    metric_precip: 'Precipitazioni',
    metric_sun: 'Ore di sole',
    metric_avg: 'Temperatura media',
    metric_max: 'Max',
    metric_min: 'Min',
    weather_metric_max: 'Max',
    weather_metric_min: 'Min',
    element_role: 'Valore',
    element_years: 'Anni',
    element_group: 'Gruppo',
    group_basis: 'Panoramica',
    group_wind: 'Vento e sole',
    group_klima: 'Temperatura e clima',
    role_erzeugung: 'Produzione',
    role_einspeisung: 'Immissione',
    role_netzbezug: 'Prelievo dalla rete',
    role_verbrauch: 'Consumo',
    years_5: 'Ultimi 5',
    years_10: 'Ultimi 10',
    years_0: 'Tutti',
    element_mode: 'Conteggio',
    mode_bis_jetzt: 'Fino a oggi',
    mode_komplett: 'Periodi completi',
    element_limit: 'Numero',
    chart_id: 'Grafico da Zeitarchiv',
    entities: 'Entità (solo archiviate)',
    period: 'Periodo',
    navigation: 'Cambiare periodo',
    navigation_off: 'No (periodo fisso)',
    navigation_energy: 'Segui la selezione della data di Home Assistant',
    navigation_arrows: 'Frecce nella scheda',
    help_navigation_off: 'La scheda mostra sempre il periodo scelto sopra.',
    help_navigation_energy: 'Segue la scheda di selezione della data dell\'energia nella stessa dashboard.',
    help_navigation_arrows: 'Le frecce sotto il titolo portano al periodo precedente e a quello successivo. Dopo il ricaricamento vale di nuovo quello attuale.',
    collection_key: 'Chiave della selezione della data (facoltativa)',
    help_collection_key: 'Serve solo se la selezione della data ha una «collection_key» nel suo YAML; inserisci qui la stessa.',
    navPrev: 'Periodo precedente',
    navNext: 'Periodo successivo',
    navToday: 'Oggi',
    navAsOf: 'Stato: {day}',
    navFixed: '{period}, periodo fisso',
    navInexact: 'Selezionato: {range}. È mostrato il periodo con l\'ultimo giorno selezionato.',
    navFuture: 'Selezionato: {range}. Non ci sono ancora valori.',
    navMissing: 'Nessuna selezione della data di Home Assistant trovata in questa dashboard.',
    navFailed: 'Impossibile caricare: {period}.',
    style: 'Aspetto',
    period_saved: 'Come salvato nel grafico',
    legend: 'Mostra legenda',
    legend_style: 'Stile legenda',
    legendStyle_chart: 'Come nel grafico',
    legendStyle_chips: 'Chip',
    legendStyle_table: 'Tabella',
    legendStyle_off: 'Spento',
    legend_size: 'Dimensione legenda',
    legendSize_chart: 'Come nel grafico',
    legendSize_normal: 'Normale',
    legendSize_small: 'Piccolo',
    legend_metrics: 'Indicatori della legenda (vuoto: come nel grafico)',
    metric_last: 'Attuale',
    metric_average: 'Media',
    metric_sum: 'Totale',
    period_day: 'Oggi',
    period_week: 'Questa settimana',
    period_month: 'Questo mese',
    period_year: 'Quest\'anno',
    period_24h: 'Ultime 24 ore',
    period_7d: 'Ultimi 7 giorni',
    period_30d: 'Ultimi 30 giorni',
    style_auto: 'Per entità (linea o barre)',
    style_stacked: 'Barre impilate',
    style_percent: 'Quote in percentuale',
    title: 'Titolo (vuoto: nome del grafico)',
    title_element: 'Titolo (vuoto: nome del componente)',
    title_table: 'Titolo (vuoto: nome della tabella)',
    period_group: 'Periodo e offset',
    legend_more: 'Personalizza legenda',
    'desc_energie.zeitraeume': 'Valori energetici di mese, mese scorso e anno a confronto, a scelta con l\'anno precedente e la differenza.',
    'desc_energie.matrix': 'Una grandezza energetica per mese e anno in tabella (anni × mesi).',
    'desc_energie.monatsvergleich': 'I valori mensili di una grandezza energetica a confronto su più anni.',
    'desc_energie.anteile': 'Quote delle utenze o della fornitura per un periodo.',
    'desc_energie.kennzahlen': 'Riquadri con quantità di energia e il confronto con il periodo precedente, a scelta con andamento; anche autosufficienza e autoconsumo.',
    'desc_energie.speicher': 'La batteria di accumulo con lo stato di carica; per un giorno o una settimana con la curva oraria dello stato di carica.',
    'desc_energie.rekorde': 'Record dell\'energia, come il giorno di massima produzione, la massima immissione in rete e il consumo più alto.',
    'desc_energie.kenntage': 'Giorni caratteristici per anno; scegli gli anni e «fino a oggi» o anni interi.',
    'desc_energie.veraenderungen': 'Cosa è cambiato tra le utenze; il numero di utenze è selezionabile.',
    'desc_energie.heatmap': 'Il profilo di carico giornaliero dell\'energia come heatmap su una settimana, un mese o un anno.',
    'desc_wetter.kennzahlen': 'Riquadri con i valori meteo attuali; quali, è selezionabile.',
    'desc_wetter.monatsvergleich': 'I valori mensili di una grandezza meteo (temperatura, precipitazioni, sole) a confronto su più anni.',
    'desc_wetter.matrix': 'La panoramica annuale del meteo come heatmap, giorno per giorno.',
    'desc_wetter.zeitraeume': 'Valori meteo per oggi, ieri, mese, mese scorso e anno, a scelta con l\'anno precedente; il gruppo determina i valori.',
    moreSettings: 'Altre impostazioni',
    help_vorjahr: 'Mostra accanto a ogni colonna il valore dell\'anno precedente.',
    help_diff: 'Mostra sotto il valore la variazione rispetto all\'anno precedente. Richiede «Confronta con l\'anno precedente».',
    help_offset: '0 è il periodo attuale, −1 quello precedente.',
    refresh: 'Aggiornamento',
    help_refresh: 'Vuoto: 60 secondi, minimo 15.',
    height: 'Altezza',
    help_height: 'Vuoto: 260 pixel per i grafici, alta quanto il contenuto per tabelle e componenti.',
    tap_action: 'Al tocco',
    notSupportedShort: 'non ancora visualizzabile',
    description: 'Mostra grafici, tabelle ed entità da Zeitarchiv e componenti dalle dashboard dell\'app (energia e meteo).',
  },
};

// Felder der Bausteine im Editor-Schema; ihre Beschriftungen heißen element_<Name> (siehe _fieldLabel).
const ELEMENT_FIELDS = new Set(['role', 'years', 'mode', 'limit', 'metric', 'band', 'values', 'sparkline', 'side', 'offset', 'group', 'columns', 'vorjahr', 'diff']);

// Die Fassung des Vertrags mit der App (card_routes.SPEC_VERSION).
const SPEC_VERSION = 1;

// Standardpalette der App (--chart-1 bis --chart-8).
const APP_PALETTE = ['#0C6B5D', '#B15E1B', '#3B6FA0', '#8B5FBF', '#C4472B', '#4C8C4A', '#B0932A', '#5C6B73'];
// Im dunklen Thema dieselben Töne; nur die drei, die auf einer dunklen Karte (#1c1c1c) unter etwa 3,3 : 1 lagen
// (--chart-1 nur 2,7 : 1), sind aufgehellt: #0C6B5D, #3B6FA0 und #5C6B73 um 20, 15 und 15 % mit Weiß gemischt.
const APP_PALETTE_DARK = ['#3D897D', '#B15E1B', '#5885AE', '#8B5FBF', '#C4472B', '#4C8C4A', '#B0932A', '#748188'];
const PALETTES = {light: APP_PALETTE, dark: APP_PALETTE_DARK};

const text = (hass, key, values) => {
  const table = TEXTS[pickLang(hass?.locale?.language || hass?.language, Object.keys(TEXTS))];
  let result = table[key] ?? TEXTS.en[key] ?? key;
  if (values) result = result.replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m));
  return result;
};

// Abstand bis zum nächsten Abruf in Sekunden: im Normalfall die eingestellte
// Aktualisierung, nach Fehlern 10, 20, 40 … Sekunden, nie mehr als die Aktualisierung.
// Ein Ausfall der App wird so schnell bemerkt, ohne sie bei längerem Ausfall zu bedrängen.
const retryDelaySeconds = (failures, refresh) => {
  const normal = Math.max(15, Number(refresh) || 60);
  return failures > 0 ? Math.min(normal, 10 * 2 ** (failures - 1)) : normal;
};

// --- Laufzeit: Dateien laden und in der Hülle auswerten ---------------------------------

let sourcesPromise = null;
const runtimes = new Map();

const fetchText = async (name) => {
  // Immer beim Server nachfragen (kein Neuladen, wenn unverändert): wird dieselbe Version erneut veröffentlicht, ändert sich ?v= nicht,
  // und das heuristische Caching ließe alte Unterdateien neben dem neuen Hauptmodul stehen.
  const response = await fetch(`${BASE}${name}${VERSION_QUERY}`, {cache: 'no-cache'});
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.text();
};

const loadSources = () => {
  sourcesPromise ||= (async () => {
    const [echartsSource, render, numberFormat, tooltipHold, serverTime, htmlEscape, stateEntities, tableCompute, tableRender, elementTableRender, elementChartRender, elementKpiRender, legendRender, legendSolo, chartAreas, tableCss, catalog] = await Promise.all([
      fetchText('echarts.min.js'), fetchText('chart-tile-render.js'), fetchText('number-format.js'),
      fetchText('tooltip-hold.js'), fetchText('server-time.js'), fetchText('html-escape.js'),
      fetchText('state-entities.js'), fetchText('table-compute.js'), fetchText('table-tile-render.js'), fetchText('element-table-render.js'), fetchText('element-chart-render.js'), fetchText('element-kpi-render.js'), fetchText('legend-render.js'), fetchText('legend-solo.js'), fetchText('chart-areas.js'),
      fetchText('table.css'), fetchText('catalog.json'),
    ]);
    const module = {exports: {}};
    new Function('module', 'exports', `${echartsSource}\n//# sourceURL=zeitarchiv/echarts.min.js`).call(module.exports, module, module.exports);
    return {echarts: module.exports, render, numberFormat, tooltipHold, serverTime, htmlEscape, stateEntities, tableCompute, tableRender, elementTableRender, elementChartRender, elementKpiRender, legendRender, legendSolo, chartAreas, tableCss, catalog: JSON.parse(catalog)};
  })().catch((err) => { sourcesPromise = null; throw err; });
  return sourcesPromise;
};

// Mit sourceURL, damit Fehler in den ausgewerteten Dateien in der Konsole ihren Dateinamen tragen.
const evaluate = (source, names, values, file) => new Function(...names, `${source}\n//# sourceURL=zeitarchiv/${file}`)(...values);

// Sprache der Karte aus der von Home Assistant: „pt-BR“ → „pt“, „de-AT“ → „de“; was die Karte nicht kennt,
// wird Englisch. ``available`` sind die übersetzten Sprachen (ohne Deutsch, den Schlüsseln selbst).
const pickLang = (language, available) => {
  const base = String(language || 'en').toLowerCase().split(/[-_]/)[0];
  return base === 'de' || available.includes(base) ? base : 'en';
};

// Mehrzahl wie locales.py der App: Französisch zählt 0 und 1,5 zur Einzahl, sonst nur genau 1; Polnisch
// unterscheidet dazu few (2–4, 22–24 …, ohne 12–14) und many (übrige ganze Zahlen), Brüche sind other.
const pluralForm = (lang, n) => {
  const value = Math.abs(Number(n));
  if (lang === 'pl') {
    if (value !== Math.trunc(value)) return 'other';
    if (value === 1) return 'one';
    return value % 10 >= 2 && value % 10 <= 4 && !(value % 100 >= 12 && value % 100 <= 14) ? 'few' : 'many';
  }
  return (lang === 'fr' ? value < 2 : value === 1) ? 'one' : 'other';
};

// Zahlenformat aus dem Profil von Home Assistant (hass.locale.number_format) als Locale für toLocaleString; ohne eigene
// Wahl („Sprache“, „keine“) gilt die Sprache. „keine Tausendertrennung“ lässt sich über eine Locale nicht ausdrücken.
const NUMBER_LOCALES = {decimal_comma: 'de-DE', comma_decimal: 'en-US', space_comma: 'ru-RU', quote_decimal: 'de-CH'};
const numberLocale = (hass) => {
  const choice = hass?.locale?.number_format;
  const language = hass?.locale?.language || hass?.language || 'en';
  if (choice === 'system') return (typeof navigator !== 'undefined' && navigator.language) || language;
  return NUMBER_LOCALES[choice] || language;
};

// Datums- und Uhrzeitformat aus dem Profil (date_format, time_format) als Locale. Die Sprache bleibt, weil sie auch Monats-
// und Wochentagsnamen bestimmt. Eine andere Reihenfolge von Tag und Monat gibt es deshalb nur, wo eine Region derselben
// Sprache sie verwendet: bei Englisch immer, bei Französisch für Jahr-Monat-Tag. Sonst gilt die Reihenfolge der Sprache.
const DATE_LOCALES = {en: {DMY: 'en-GB', MDY: 'en-US', YMD: 'en-CA'}, fr: {YMD: 'fr-CA'}};
const uses12Hours = (locale) => Boolean(new Intl.DateTimeFormat(locale, {hour: 'numeric'}).resolvedOptions().hour12);
const dateTimeLocale = (hass) => {
  const language = hass?.locale?.language || hass?.language || 'en';
  const system = (typeof navigator !== 'undefined' && navigator.language) || language;
  const base = (tag) => String(tag).toLowerCase().split(/[-_]/)[0];
  const {date_format: date, time_format: time} = hass?.locale || {};
  try {
    const locale = date === 'system' && base(system) === base(language) ? system : (DATE_LOCALES[base(language)]?.[date] || language);
    const wanted = time === '12' || (time !== '24' && uses12Hours(time === 'system' ? system : language));
    return uses12Hours(locale) === wanted ? locale : `${locale}-u-hc-${wanted ? 'h12' : 'h23'}`;
  } catch (err) {
    return language;  // Sprachkürzel, das Intl nicht kennt
  }
};

const buildRuntime = (sources, {timezone, language, dark, numberFormat, dateFormat}) => {
  const palette = dark ? PALETTES.dark : PALETTES.light;
  const format = dateFormat || language;
  // matchMedia: ohne hielten die Zeichenregeln jeden Bildschirm für ein Handy und ließen schmalen Karten nur zwei
  // Y-Achsen.
  const win = {
    ZA_FORMAT: format, ZA_NUMBER_FORMAT: numberFormat || language,
    matchMedia: (query) => globalThis.matchMedia?.(query) ?? {matches: false},
  };
  const lang = pickLang(language, Object.keys(sources.catalog));
  // Nur das, was die Dateien der App vom Dokument brauchen: die Zeitzone, das Format und Canvas-Elemente
  // (state-entities.js zeichnet damit das Füllmuster für „nicht verfügbar“).
  const doc = {
    documentElement: {dataset: {tz: timezone, format}, lang}, body: {},
    createElement: (tag) => document.createElement(tag),
    // Mehrere Bereiche messen ihre Ränder neu, sobald die Schrift geladen ist.
    get fonts() { return document.fonts; },
  };
  // Farben aus dem CSS der App (--chart-1 …) und Werte aus dem Thema von Home Assistant, die die Karte
  // vor jedem Zeichnen setzt (setVars).
  const vars = {};
  const getComputedStyle = () => ({
    getPropertyValue: (name) => {
      const match = /^--chart-(\d)$/.exec(name);
      if (match) return palette[Number(match[1]) - 1] || '';
      if (name in vars) return vars[name];
      return name === '--font-scale' ? '1' : '';
    },
  });
  // Die Schlüssel der Zeichenregeln sind deutsch (wie t() der App); außer für Deutsch kommt der Text aus
  // catalog.json (scripts/sync_card_assets.py), erst der eigenen Sprache, dann Englisch; ohne Eintrag bleibt
  // der Schlüssel. Mehrzahl-Einträge ({one, other}) wählt t.n() nach der Regel der Sprache, t() nimmt „one“.
  const dictionary = lang === 'de' ? {} : {...(sources.catalog.en || {}), ...(sources.catalog[lang] || {})};
  const fill = (result, values) => (values ? result.replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m)) : result);
  const t = (value, values) => {
    const entry = Object.prototype.hasOwnProperty.call(dictionary, value) ? dictionary[value] : value;
    return fill(entry && typeof entry === 'object' ? entry.one : entry, values);
  };
  t.n = (one, other, n, values) => {
    const form = pluralForm(lang, n);
    const entry = Object.prototype.hasOwnProperty.call(dictionary, one) ? dictionary[one] : null;
    // Englische Einträge (Fallback) kennen kein few/many: dort gilt other.
    const result = entry && typeof entry === 'object' ? (entry[form] ?? entry.other) : (entry ?? (form === 'one' ? one : other));
    return fill(result, {count: n, ...(values || {})});
  };
  evaluate(sources.numberFormat, ['window', 'document'], [win, doc], 'number-format.js');
  evaluate(sources.tooltipHold, ['window', 'document', 't', 'NumberFormat'], [win, doc, t, win.NumberFormat], 'tooltip-hold.js');
  evaluate(sources.serverTime, ['window', 'document'], [win, doc], 'server-time.js');
  evaluate(sources.htmlEscape, ['window'], [win], 'html-escape.js');
  evaluate(sources.stateEntities, ['window', 'document', 'getComputedStyle', 't', 'NumberFormat', 'escapeHtml'],
    [win, doc, getComputedStyle, t, win.NumberFormat, win.escapeHtml], 'state-entities.js');
  // Mehrere Bereiche untereinander (Roadmap 1.100): chart-tile-render.js liest ChartAreas aus dem window, das Modul dort ServerTime.
  evaluate(sources.chartAreas, ['window'], [win], 'chart-areas.js');
  const render = evaluate(
    `${sources.render}\nreturn window.ChartTileRender;`,
    ['window', 'document', 'getComputedStyle', 't', 'NumberFormat', 'TooltipHold', 'StateEntities', 'PeriodNavigation', 'echarts', 'escapeHtml'],
    [win, doc, getComputedStyle, t, win.NumberFormat, win.TooltipHold, win.StateEntities, {}, sources.echarts, win.escapeHtml],
    'chart-tile-render.js',
  );
  // Tabellen: dieselben Dateien wie die Tabellen-Kachel der App.
  evaluate(sources.tableCompute, ['window', 'document', 't'], [win, doc, t], 'table-compute.js');
  const TableTileRender = evaluate(
    `${sources.tableRender}\nreturn window.TableTileRender;`,
    ['window', 't', 'escapeHtml', 'TableCompute'], [win, t, win.escapeHtml, win.TableCompute], 'table-tile-render.js',
  );
  // Bausteine der Dashboards (Roadmap 1.48): dieselbe Datei zeichnet die Tabelle im Dashboard der App.
  const ElementTableRender = evaluate(
    `${sources.elementTableRender}\nreturn window.ElementTableRender;`,
    ['window', 't', 'escapeHtml', 'NumberFormat', 'ServerTime'], [win, t, win.escapeHtml, win.NumberFormat, win.ServerTime], 'element-table-render.js',
  );
  // Legende mit Werten (Roadmap 1.49): dieselbe Datei wie die Kachel der App; braucht ChartTileRender im window.
  const LegendRender = evaluate(
    `${sources.legendRender}\nreturn window.LegendRender;`,
    ['window', 't', 'escapeHtml', 'NumberFormat'], [win, t, win.escapeHtml, win.NumberFormat], 'legend-render.js',
  );
  // Nur eine Serie zeigen (Roadmap 1.102): dieselbe Logik wie Chart-Seite und Kachel der App.
  const LegendSolo = evaluate(`${sources.legendSolo}\nreturn window.LegendSolo;`, ['window', 't'], [win, t], 'legend-solo.js');
  // Diagramme der Bausteine: liefern nur die ECharts-Optionen; Instanz und Farben stellt die Karte.
  const ElementChartRender = evaluate(
    `${sources.elementChartRender}\nreturn window.ElementChartRender;`,
    ['window', 't', 'escapeHtml', 'NumberFormat'], [win, t, win.escapeHtml, win.NumberFormat], 'element-chart-render.js',
  );
  // Kennzahlen-Kacheln der Bausteine: HTML mit Verlauf als SVG, ohne ECharts.
  const ElementKpiRender = evaluate(
    `${sources.elementKpiRender}\nreturn window.ElementKpiRender;`,
    ['window', 't', 'escapeHtml', 'NumberFormat'], [win, t, win.escapeHtml, win.NumberFormat], 'element-kpi-render.js',
  );
  return {render, setVars: (map) => Object.assign(vars, map), tables: {TableCompute: win.TableCompute, TableTileRender}, ElementTableRender, ElementChartRender, ElementKpiRender, LegendRender, LegendSolo, ChartAreas: win.ChartAreas, TooltipHold: win.TooltipHold};
};

const runtimeFor = async (settings) => {
  const sources = await loadSources();
  const key = `${settings.timezone}|${settings.language}|${settings.dark}|${settings.numberFormat}|${settings.dateFormat}`;
  if (!runtimes.has(key)) runtimes.set(key, buildRuntime(sources, settings));
  return {...runtimes.get(key), echarts: sources.echarts, tableCss: sources.tableCss};
};

// --- Zeitraum wechseln -----------------------------------------------------------------
// Gerechnet wird mit Tagesnummern (Tage seit 1970) in der Zeitzone von Home Assistant, nie mit der des Browsers.

const DAY_MS = 864e5;
// Wie die App: weiter zurück nimmt sie bei den Bausteinen nicht an (card_elements.MAX_OFFSET).
const MAX_OFFSET = 5000;
// Bausteine mit wählbarem Zeitraum; die übrigen haben feste Spalten oder Jahre.
const RANGED_ELEMENTS = ['energie.anteile', 'energie.kennzahlen', 'energie.speicher', 'energie.heatmap'];
// Länge der fortlaufenden Zeiträume wie in der App (query._window): feste Tage, Jahr und Jahrzehnt nach dem Kalender.
const ROLLING_DAYS = {day: 1, week: 7, month: 30, quarter: 91};
const ROLLING_YEARS = {year: 1, decade: 10};
const ELEMENT_RANGES = ['day', 'week', 'month', 'year'];
const RANGE_ORDER = ['day', 'week', 'month', 'quarter', 'year', 'decade'];

const dayNumber = (y, m, d) => Date.UTC(y, m, d) / DAY_MS;
const dayDate = (day) => new Date(day * DAY_MS);
const isoDay = (day) => dayDate(day).toISOString().slice(0, 10);
const parseDay = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;

// Der Kalendertag eines Zeitpunkts in einer Zeitzone (ohne oder mit unbekannter Zone: in der des Browsers).
const dayOf = (date, zone) => {
  try {
    const got = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: zone || undefined, year: 'numeric', month: 'numeric', day: 'numeric'})
      .formatToParts(date).map((part) => [part.type, Number(part.value)]));
    return dayNumber(got.year, got.month - 1, got.day);
  } catch (err) {
    return dayNumber(date.getFullYear(), date.getMonth(), date.getDate());
  }
};

// Erster Tag des Zeitraums, in dem ein Tag liegt, und erster Tag des folgenden (Woche ab Montag wie in der App).
const calendarPeriod = (range, day) => {
  const date = dayDate(day);
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  if (range === 'week') { const start = day - ((date.getUTCDay() + 6) % 7); return [start, start + 7]; }
  if (range === 'month') return [dayNumber(y, m, 1), dayNumber(y, m + 1, 1)];
  if (range === 'quarter') { const q = m - (m % 3); return [dayNumber(y, q, 1), dayNumber(y, q + 3, 1)]; }
  if (range === 'year') return [dayNumber(y, 0, 1), dayNumber(y + 1, 0, 1)];
  if (range === 'decade') { const first = y - (y % 10); return [dayNumber(first, 0, 1), dayNumber(first + 10, 0, 1)]; }
  return [day, day + 1];
};

// Ein Schritt zurück (-1) oder vor (1): der letzte Tag des Nachbarzeitraums, bei "Letzte 7 Tage" usw. um dessen Länge.
const stepDay = (range, continuous, day, direction) => {
  if (continuous) {
    if (!ROLLING_YEARS[range]) return day + direction * (ROLLING_DAYS[range] || 1);
    // Das Fenster endet um Mitternacht nach dem Tag: von dort ganze Jahre, am 29. Februar auf den 28.
    const end = dayDate(day + 1);
    const [y, m, d] = [end.getUTCFullYear() + direction * ROLLING_YEARS[range], end.getUTCMonth(), end.getUTCDate()];
    return Math.min(dayNumber(y, m, d), dayNumber(y, m + 1, 0)) - 1;
  }
  const [start, next] = calendarPeriod(range, day);
  return direction < 0 ? start - 1 : calendarPeriod(range, next)[1] - 1;
};

// Wie viele Zeiträume ein Tag zurückliegt (0 = der laufende, negativ = davor).
const periodsBack = (range, day, today) => {
  const [a, b] = [day, today].map((value) => calendarPeriod(range, value)[0]);
  if (range === 'day') return a - b;
  if (range === 'week') return Math.round((a - b) / 7);
  const months = ([x, y]) => (x.getUTCFullYear() - y.getUTCFullYear()) * 12 + x.getUTCMonth() - y.getUTCMonth();
  return months([dayDate(a), dayDate(b)]) / (range === 'year' ? 12 : 1);
};

// Der Tag, an dem der Zeitraum "offset" Schritte zurück endet (der laufende: heute).
const dayAtOffset = (range, offset, today) => {
  let day = today;
  for (let i = 0; i > offset && i > -MAX_OFFSET; i -= 1) day = stepDay(range, false, day, -1);
  return day;
};

// Was die Datumsauswahl von Home Assistant meint: ganze Tage, Wochen, Monate und Jahre haben hier denselben Zeitraum, alles
// andere (Quartal, letzte 7 Tage, freie Bereiche) nicht (range: null). Beginnt die Woche in Home Assistant am Samstag oder
// Sonntag, liegt ihr letzter Tag in der Kalenderwoche mit den meisten gemeinsamen Tagen (exact: false).
// zone ist die Zeitzone, in der Home Assistant die Auswahl gebildet hat, today der heutige Tag im Archiv.
const readSelection = (collection, zone, today) => {
  if (!(collection?.start instanceof Date)) return null;
  const first = dayOf(collection.start, zone);
  const last = Math.max(first, collection.end instanceof Date ? dayOf(collection.end, zone) : today);
  let range = null;
  if (first === last) range = 'day';
  else if (last - first === 6 && [6, 0, 1].includes(dayDate(first).getUTCDay())) range = 'week';
  else range = ['month', 'year'].find((key) => { const [start, next] = calendarPeriod(key, first); return start === first && next === last + 1; }) || null;
  // Der Browser kann dem Archiv einen Tag voraus sein: Sein „Heute“ liegt nicht in der Zukunft.
  const future = first > Math.max(today, dayOf(new Date(), zone));
  return {first, last, range, exact: Boolean(range) && !(range === 'week' && dayDate(first).getUTCDay() !== 1), day: Math.min(last, today), future};
};

const formatDays = (locale, first, last, options) => {
  const format = new Intl.DateTimeFormat(locale, {timeZone: 'UTC', ...options});
  return first === last ? format.format(dayDate(first)) : format.formatRange(dayDate(first), dayDate(last));
};
const formatDay = (locale, day) => formatDays(locale, day, day, {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'});
// Der Name eines Zeitraums aus seinem ersten und letzten Tag: "Dezember 2026", "21.–27. Dez. 2026", "2026".
const formatPeriod = (locale, range, continuous, first, last) => {
  if (first === last) return formatDay(locale, first);
  if (!continuous && range === 'month') return formatDays(locale, first, first, {month: 'long', year: 'numeric'});
  if (!continuous && range === 'quarter') return formatDays(locale, first, last, {month: 'short', year: 'numeric'});
  if (!continuous && (range === 'year' || range === 'decade')) return formatDays(locale, first, range === 'year' ? first : last, {year: 'numeric'});
  return formatDays(locale, first, last, {day: 'numeric', month: 'short', year: 'numeric'});
};

// --- Karte -----------------------------------------------------------------------------

// Reihenfolge der Kennzahlen wie in legend-render.js; unbekannte Schlüssel aus der Konfiguration fallen weg.
const LEGEND_KEYS = ['last', 'min', 'max', 'average', 'sum'];
// Unterhalb dieser Kartenbreite zeigt "wie das Chart" statt einer Tabelle Chips.
const NARROW_CARD_PX = 300;

const STYLE = `
  :host { display: block; }
  ha-card { overflow: hidden; }
  ha-card.clickable { cursor: pointer; }
  /* Tastaturziel der Aktion, wenn nur eine Tabelle zu sehen ist (_applyAction); den Fokus zeigt die ganze Karte. */
  .action-key { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  ha-card:has(.action-key:focus-visible) { outline: 2px solid var(--primary-color); outline-offset: -2px; }
  .action-target:focus-visible, .tablebox:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; border-radius: 4px; }
  /* Wie der Titel der Karten von Home Assistant (.card-header): 24 px, normal, folgt der Textgröße des Themas. */
  .header { padding: 20px 16px 0; font-size: var(--ha-card-header-font-size, var(--ha-font-size-2xl, 24px));
            font-weight: var(--ha-font-weight-normal, 400); line-height: var(--ha-line-height-condensed, 1.2); letter-spacing: -0.012em;
            color: var(--ha-card-header-color, var(--primary-text-color)); }
  .body { position: relative; padding: 8px 8px 12px; }
  .nav { display: flex; align-items: center; gap: 4px; min-height: 28px; padding: 4px 16px 0; font-size: var(--ha-font-size-m, 14px);
         color: var(--secondary-text-color); }
  /* Ohne Titel beginnt die Karte mit dieser Zeile. */
  .header[hidden] ~ .nav { padding-top: 12px; }
  .nav svg { width: 20px; height: 20px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  /* Ein span, weil „hidden“ als Eigenschaft bei SVG nichts bewirkt. */
  .nav-icon { display: inline-flex; margin-right: 4px; }
  .nav-icon svg { width: 18px; height: 18px; }
  .nav-label { min-width: 0; color: var(--primary-text-color); font-variant-numeric: tabular-nums; }
  .nav-button, .nav-today { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; flex: none;
         background: none; border: 0; border-radius: 22px; padding: 0; font: inherit; color: var(--primary-text-color); cursor: pointer; }
  /* Der Pfeil selbst steht auf der Kante des Titels, die Tippfläche ragt darüber hinaus. */
  .nav-prev { margin-left: -12px; }
  .nav-button[aria-disabled="true"] { opacity: .35; cursor: default; }
  .nav-today { margin-left: auto; padding: 0 12px; color: var(--primary-color); font-weight: var(--ha-font-weight-medium, 500); }
  .nav-button:focus-visible, .nav-today:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -4px; }
  @media (hover: hover) { .nav-button:not([aria-disabled="true"]):hover, .nav-today:hover { background: var(--secondary-background-color, rgba(127, 127, 127, .08)); } }
  .nav-hint { padding: 2px 16px 0; font-size: 12px; color: var(--secondary-text-color); }
  .chart { width: 100%; }
  .note { padding: 16px; color: var(--secondary-text-color); }
  .note.error { color: var(--error-color); }
  .badge { display: inline-block; margin: 0 16px 8px; padding: 2px 10px; border-radius: 999px; font-size: 12px;
           color: var(--warning-color, #b26a00); border: 1px solid currentColor; }
  .legend { display: flex; flex-wrap: wrap; gap: 4px 14px; padding: 4px 8px 0; font-size: 13px; color: var(--primary-text-color); }
  .legend-item { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; background: none; border: 0; padding: 2px 0;
                 font: inherit; color: inherit; }
  .legend-item.inactive { opacity: .45; text-decoration: line-through; }
  .legend.values { display: block; padding: 4px 8px 0; }
  /* Langes Drücken zeigt nur diese Serie: ohne Textauswahl. */
  @media (pointer: coarse) { .legend [data-series] { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; } }
  .legend-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
  .tablebox { overflow: auto; padding: 4px 8px 12px; color: var(--primary-text-color); }
  .tablebox table { margin: 0; }
  /* Seitlich mehr Spalten, als hineinpassen: ein Verlauf am Rand zeigt, dass es dort weitergeht (die Rollbalken
     von macOS, iOS und Android sind unsichtbar, solange nicht gerollt wird). */
  .tablewrap { position: relative; }
  .scrollcue { position: absolute; top: 0; bottom: 12px; width: 28px; pointer-events: none; opacity: 0; transition: opacity .15s; }
  .scrollcue.left { left: 0; background: linear-gradient(to left, transparent, var(--ha-card-background, var(--card-background-color, #fff))); }
  .scrollcue.right { right: 0; background: linear-gradient(to right, transparent, var(--ha-card-background, var(--card-background-color, #fff))); }
  .tablewrap.more-left .scrollcue.left, .tablewrap.more-right .scrollcue.right { opacity: 1; }
  .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; padding: 4px 0; }
  .kpi-tile { padding: 8px 10px; border-radius: 8px; background: var(--secondary-background-color, rgba(127, 127, 127, .08)); min-width: 0; }
  .kpi-label { font-size: 12px; color: var(--secondary-text-color); }
  .kpi-value { font-size: 22px; font-weight: 500; line-height: 1.25; color: var(--primary-text-color); }
  .kpi-unit { font-size: 13px; font-weight: 400; margin-left: 3px; color: var(--secondary-text-color); }
  .kpi-sub { font-size: 12px; color: var(--secondary-text-color); }
  .kpi-sub small { font-size: 11px; opacity: .8; }
  .kpi-delta.kpi-good { color: var(--success-color, #43a047); }
  .kpi-delta.kpi-bad { color: var(--error-color, #db4437); }
  .kpi-spark { display: block; width: 100%; height: 26px; margin-top: 4px; color: var(--primary-color); }
  .kpi-spark-week { height: 40px; }
  .kpi-spark-sep { stroke: var(--divider-color); stroke-width: 1; }
  .kpi-spark-days { display: flex; margin-top: 2px; font-size: 10px; color: var(--secondary-text-color); }
  .kpi-spark-days span { min-width: 0; overflow: hidden; text-align: center; }
  .stor-head { display: flex; align-items: center; gap: 14px; margin-bottom: 4px; }
  .stor-batt { width: 52px; height: 24px; flex: none; color: var(--primary-color); }
  .kpi-empty { padding: 12px; color: var(--secondary-text-color); }
  [hidden] { display: none !important; }
  /* Variablen der App für die Tabelle, aus dem Thema von Home Assistant */
  :host {
    --ink: var(--primary-text-color); --ink-muted: var(--secondary-text-color); --ink-faint: var(--secondary-text-color);
    --border: var(--divider-color); --border-strong: var(--divider-color); --surface: var(--ha-card-background, var(--card-background-color));
    --surface-alt: var(--secondary-background-color, rgba(127, 127, 127, .08)); --accent-line: var(--primary-color);
    --accent-bar: var(--primary-color); --accent-contrast: var(--text-primary-color, #fff); --danger: var(--error-color, #db4437);
    --danger-soft: rgba(219, 68, 55, .12); --warning-soft: rgba(255, 152, 0, .15); --shadow: none;
    --font-display: var(--ha-font-family-body, Roboto, sans-serif); --font-mono: var(--ha-font-family-body, Roboto, sans-serif);
    --bg: var(--card-background-color, #fff); --font-scale: 1;
    --positive: var(--success-color, #43a047); --chart-1: var(--primary-color);
    /* table.css nutzt diese drei auch; ohne sie wird z. B. die Ecke der Lücken-Markierung in energie.matrix ungültig. */
    --chart-7: #B0932A; --accent-line-soft: color-mix(in srgb, var(--primary-color) 14%, transparent);
    --warning: var(--warning-color, #ffa600);
  }
`;

// Grenze der Integration (card.py, CARD_MAX_ENTITIES).
const MAX_ENTITIES = 10;
const PERIODS = ['month', 'day', 'week', 'year', '24h', '7d', '30d'];

class ZeitarchivCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: 'open'});
    this._config = null;
    this._hass = null;
    this._chart = null;
    this._timer = null;
    this._visible = true;
    this._loading = false;
    this._generation = 0;
    this._reload = false;
    this._shown = false;
    this._hidden = new Set();
    this._lastGood = 0;
    this._failures = 0;
    this._navSeq = 0;
    this._resetNav();
    this.shadowRoot.innerHTML = `<style>${STYLE}</style>
      <ha-card>
        <div class="header" part="header" hidden></div>
        <div class="action-key" hidden></div>
        <div class="nav" hidden>
          <button type="button" class="nav-button nav-prev" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
          <span class="nav-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/></svg></span>
          <span class="nav-label" aria-live="polite"></span>
          <button type="button" class="nav-button nav-next" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
          <button type="button" class="nav-today" hidden></button>
        </div>
        <div class="nav-hint" role="status" hidden></div>
        <div class="body">
          <div class="chart" role="img" hidden></div>
          <div class="legend" hidden></div>
          <div class="tablewrap">
            <div class="tablebox" hidden></div>
            <div class="scrollcue left" aria-hidden="true"></div>
            <div class="scrollcue right" aria-hidden="true"></div>
          </div>
          <style class="tablecss"></style>
          <div class="note" role="status"></div>
        </div>
        <div class="badge" role="status" hidden></div>
      </ha-card>`;
    this._els = {
      header: this.shadowRoot.querySelector('.header'), legend: this.shadowRoot.querySelector('.legend'), chart: this.shadowRoot.querySelector('.chart'),
      note: this.shadowRoot.querySelector('.note'), badge: this.shadowRoot.querySelector('.badge'),
      table: this.shadowRoot.querySelector('.tablebox'),
      tableWrap: this.shadowRoot.querySelector('.tablewrap'),
      tableCss: this.shadowRoot.querySelector('.tablecss'),
      actionKey: this.shadowRoot.querySelector('.action-key'),
      nav: this.shadowRoot.querySelector('.nav'), navIcon: this.shadowRoot.querySelector('.nav-icon'),
      navLabel: this.shadowRoot.querySelector('.nav-label'), navHint: this.shadowRoot.querySelector('.nav-hint'),
      navPrev: this.shadowRoot.querySelector('.nav-prev'), navNext: this.shadowRoot.querySelector('.nav-next'),
      navToday: this.shadowRoot.querySelector('.nav-today'),
    };
    this._els.card = this.shadowRoot.querySelector('ha-card');
    this._actionTarget = null;
    this._els.table.addEventListener('scroll', () => this._updateScrollCue());
    this._wireTableTips();
    this._wireAction();
    this._wireLegend();
    this._wireNav();
  }

  // Der gewählte Zeitraum gilt nur, solange die Karte offen ist (bewusst nicht gespeichert).
  _resetNav() {
    this._navDay = null;
    // Ein Baustein mit eigenem Versatz, der über die Pfeile beim laufenden Zeitraum steht.
    this._navCurrent = false;
    this._navFailed = null;
    this._drawn = null;
    this._fixedChart = false;
    this._selectionMissing = false;
    this._askedSelection = undefined;
  }

  // Tippen: die Standard-Aktion von Home Assistant (tap_action). Die Karte löst nur das Ereignis aus,
  // das Öffnen eines Dashboards, einer URL oder einer Aktion erledigt HA. Ohne Aktion ändert sich nichts.
  _wireAction() {
    const card = this._els.card;
    card.addEventListener('click', () => this._fireAction());
    card.addEventListener('keydown', (event) => {
      // Nur, wenn die Schaltfläche der Karte selbst den Fokus hat: Enter/Leertaste auf einem Legendeneintrag bubbelte
      // sonst hierher, löste die tap_action aus und verhinderte mit preventDefault() das Umschalten der Serie.
      if (!this._actionTarget || event.target !== this._actionTarget) return;
      if ((event.key === 'Enter' || event.key === ' ') && this._actionOn()) { event.preventDefault(); this._fireAction(); }
    });
  }

  _actionOn() {
    const action = this._config?.tap_action?.action;
    return Boolean(action) && action !== 'none';
  }

  _fireAction() {
    if (!this._actionOn()) return;
    // Bei Entitäten direkt gilt die erste als Ziel von "Mehr Informationen".
    const entity = this._config.entities?.[0];
    this.dispatchEvent(new CustomEvent('hass-action', {
      bubbles: true,
      composed: true,
      detail: {config: {...(entity ? {entity} : {}), tap_action: this._config.tap_action}, action: 'tap'},
    }));
  }

  // Als Schaltfläche (Tastatur, Screenreader) gilt nicht die ganze Karte: in einer Schaltfläche wären die
  // Legendeneinträge und die rollbare Tabelle für Screenreader nicht mehr einzeln erreichbar. Schaltfläche ist die
  // Hauptfläche: das Chart (seine Beschreibung bleibt der Name), sonst der Titel, sonst bei einer Tabelle ohne Titel ein
  // eigenes, unsichtbares Ziel davor. Ein Mausklick
  // irgendwo auf der Karte löst die Aktion weiterhin aus (außer auf der Legende).
  _applyAction() {
    const {card, chart, header, table, actionKey} = this._els;
    const on = this._actionOn();
    card.classList.toggle('clickable', on);
    actionKey.hidden = !on || !chart.hidden || !header.hidden || table.hidden;
    const target = !on ? null : [chart, header, actionKey].find((el) => !el.hidden) || null;
    this._actionTarget = target;
    chart.setAttribute('role', target === chart ? 'button' : 'img');
    for (const el of [chart, header, actionKey]) {
      el.classList.toggle('action-target', el === target);
      if (el === target) el.setAttribute('tabindex', '0'); else el.removeAttribute('tabindex');
    }
    for (const el of [header, actionKey]) {
      if (el === target) el.setAttribute('role', 'button'); else el.removeAttribute('role');
    }
    if (target === actionKey) actionKey.setAttribute('aria-label', text(this._hass, 'runAction'));
    this._updateScrollCue();
  }

  // Verlauf am linken und rechten Rand, solange die Tabelle seitlich weitergeht; eine rollbare Tabelle muss auch per
  // Tastatur erreichbar sein (Pfeiltasten), darum dann tabindex.
  _updateScrollCue() {
    const box = this._els.table;
    const over = !box.hidden && box.scrollWidth > box.clientWidth + 1;
    this._els.tableWrap.classList.toggle('more-left', over && box.scrollLeft > 1);
    this._els.tableWrap.classList.toggle('more-right', over && box.scrollLeft + box.clientWidth < box.scrollWidth - 1);
    if (over) box.setAttribute('tabindex', '0'); else box.removeAttribute('tabindex');
  }

  // Hinweise der Tabelle (data-tooltip-fixed). fixed-tooltip.js der App lauscht am document.body und sähe im
  // Shadow-DOM nur den Host; hier derselbe Hinweis (gleiche Klasse, gleiche Verzögerung), im Shadow-DOM der Karte.
  _wireTableTips() {
    const box = this._els.table;
    let timer = null;
    let tip = null;
    let target = null;
    const hide = () => {
      clearTimeout(timer);
      timer = null;
      target?.removeAttribute('aria-describedby');
      tip?.remove();
      tip = null;
      target = null;
    };
    const hideDescribed = () => target?.removeAttribute('aria-describedby');
    const show = (el) => {
      tip = document.createElement('div');
      tip.className = 'dtile-tooltip-fixed';
      tip.id = 'za-table-tip';
      tip.setAttribute('role', 'tooltip');
      tip.textContent = el.getAttribute('data-tooltip-fixed');
      target = el;
      el.setAttribute('aria-describedby', tip.id);
      this.shadowRoot.appendChild(tip);
      const rect = el.getBoundingClientRect();
      const size = tip.getBoundingClientRect();
      tip.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - size.width - 8))}px`;
      const above = rect.top - size.height - 6;
      tip.style.top = `${above < 8 ? rect.bottom + 6 : above}px`;
    };
    box.addEventListener('mouseover', (event) => {
      const el = event.target.closest?.('[data-tooltip-fixed]');
      if (!el || el === target) return;
      hide();
      if (el.getAttribute('data-tooltip-fixed')) timer = setTimeout(() => show(el), 600);
    });
    box.addEventListener('mouseout', (event) => {
      if (event.target.closest?.('[data-tooltip-fixed]')) hide();
    });
    // Tastatur und Screenreader: Zellen mit Hinweis sind fokussierbar (_focusableTips), der Hinweis erscheint sofort
    // beim Fokus und verschwindet mit Escape oder beim Verlassen.
    box.addEventListener('focusin', (event) => {
      const el = event.target.closest?.('[data-tooltip-fixed]');
      if (!el || el === target || !el.getAttribute('data-tooltip-fixed')) return;
      hide();
      show(el);
    });
    box.addEventListener('focusout', (event) => {
      if (event.target.closest?.('[data-tooltip-fixed]')) hide();
    });
    box.addEventListener('keydown', (event) => { if (event.key === 'Escape') hide(); });
    box.addEventListener('scroll', hide);
    this._hideTableTip = hide;
  }

  // Zellen mit Hinweis per Tabulator erreichbar machen; die Tabellen kommen als Kopie der App ohne tabindex.
  _focusableTips() {
    this._els.table.querySelectorAll('[data-tooltip-fixed]').forEach((el) => {
      if (el.getAttribute('data-tooltip-fixed') && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    });
  }

  static getConfigElement() { return document.createElement('zeitarchiv-card-editor'); }

  // Der Kartenwähler zeigt die Karte mit dieser Konfiguration als Vorschau: das erste darstellbare gespeicherte
  // Chart, sonst die erste Tabelle. Ohne Rechte, ohne App oder bei einer langsamen Antwort bleibt sie leer
  // (dann zeigt die Vorschau den Hinweis „Chart wählen“).
  static async getStubConfig(hass) {
    try {
      const listed = await Promise.race([
        hass.callWS({type: 'zeitarchiv/card/items'}),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
      ]);
      const chart = (listed.items || []).find((item) => item.supported);
      if (chart) return {chart_id: chart.id};
      const table = (listed.tables || [])[0];
      if (table) return {table_id: table.id};
    } catch (err) {
      // Vorschau bleibt leer.
    }
    return {};
  }

  setConfig(config) {
    this._config = {refresh: 60, height: 260, ...config};
    if (this._config.chart_id != null) this._config.chart_id = Number(this._config.chart_id);
    if (this._config.table_id != null) this._config.table_id = Number(this._config.table_id);
    this._explicitHeight = config.height != null;
    this._config.entities = Array.isArray(config.entities) ? config.entities.filter((id) => typeof id === 'string' && id) : [];
    this._els.chart.style.height = `${Math.max(120, Number(this._config.height) || 260)}px`;
    this._hidden.clear();
    this._lastGood = 0;
    this._failures = 0;
    this._generation += 1;
    this._resetNav();
    this._applyAction();
    this._followEnergy();
    if (this._hass) this._load();
    else this._showNote(this._hasSource() ? 'loading' : 'chooseChart');
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first && this._config) {
      this._look = this._lookOf(hass);
      // Noch nicht eingehängt (hui-card setzt hass vor dem Einhängen): connectedCallback lädt dann mit der echten Breite,
      // sonst gingen zwei Abfragen raus, die erste mit px 0.
      if (this.isConnected) { this._followEnergy(); this._load(); }
      return;
    }
    // Hell/Dunkel, Thema oder Sprache gewechselt: neu zeichnen, statt bis zur nächsten Aktualisierung
    // (bis zu einer Stunde) mit den alten Farben stehen zu bleiben. Die Antwort kommt meist aus dem Cache.
    const look = this._lookOf(hass);
    if (this._look !== look) {
      this._look = look;
      if (this._config && this._shown) this._load();
    }
  }

  _lookOf(hass) {
    return `${hass?.themes?.darkMode}|${hass?.themes?.theme}|${hass?.locale?.language || hass?.language}|${numberLocale(hass)}|${dateTimeLocale(hass)}`;
  }

  // Abschnittsansicht: volle Breite (mindestens die halbe), die Höhe ergibt sich aus der Karte selbst
  // (Chart mit der eingestellten Höhe, Tabelle mit ihren Zeilen) statt aus einer festen Zeilenzahl.
  getGridOptions() { return {columns: 12, min_columns: 6, rows: 'auto'}; }

  getCardSize() { return Math.ceil((Number(this._config?.height) || 260) / 50) + 1; }

  connectedCallback() {
    window.addEventListener('scroll', this._hideTableTip, true);
    if (typeof IntersectionObserver !== 'undefined') {
      this._observer = new IntersectionObserver((entries) => {
        this._visible = entries.some((entry) => entry.isIntersecting);
        // Läuft der erste Abruf noch, gilt die Karte als „veraltet“ (noch nie geladen): das würde ihn gleich noch einmal auslösen.
        if (this._visible && !this._loading && this._stale()) this._load();
      });
      this._observer.observe(this);
    }
    if (typeof ResizeObserver !== 'undefined') {
      this._resize = new ResizeObserver(() => {
        this._chart?.resize(); this._restyleLegend(); this._updateScrollCue();
        this._redrawOnResize();
      });
      this._resize.observe(this._els.chart);
      this._resize.observe(this._els.table);
    }
    // disconnectedCallback meldet das Abo ab; wird die Karte wieder eingehängt (Ansichtswechsel, Bearbeitungsmodus), muss es neu entstehen.
    if (this._hass && this._config) { this._followEnergy(); this._load(); }
  }

  disconnectedCallback() {
    clearTimeout(this._timer);
    this._timer = null;
    this._stopFollowing();
    this._observer?.disconnect();
    window.removeEventListener('scroll', this._hideTableTip, true);
    this._hideTableTip();
    this._resize?.disconnect();
    clearTimeout(this._redrawTimer);
    this._drawnWidth = null;
    // Ohne Chart gibt es kein „gutes Bild“ mehr, das ein Ausfall nach dem Wiedereinhängen stehen lassen könnte.
    if (this._chart) { this._chart.dispose(); this._chart = null; this._shown = false; }
  }

  // Die ECharts-Instanz für das nächste Zeichnen. Mehrere Bereiche zeichnen sich bei neuer Größe und aus der Legende selbst
  // neu (hookAreas() in chart-tile-render.js). Zeichnet danach etwas anderes (Baustein, neue Laufzeit nach Wechsel von Thema
  // oder Sprache), beginnt es mit einer neuen Instanz, sonst käme das alte Chart zurück.
  _openChart(runtime, painter) {
    if (this._chart && this._painter !== painter) { this._chart.dispose(); this._chart = null; }
    this._painter = painter;
    if (this._chart) return;
    this._chart = runtime.echarts.init(this._els.chart);
    runtime.TooltipHold.attach(this._chart);
  }

  // Die Hover-Handler eines Donuts (state-entities.js) hängen an der Instanz. Zeichnet dieselbe Instanz danach etwas anderes
  // (Darstellung im Editor gewechselt, Chart in der App geändert), liefen sie weiter und würfen bei jedem Verlassen der Fläche
  // einen Fehler, weil der Mitteltext nicht mehr existiert. Ein Donut bindet sie beim Zeichnen neu.
  _dropDonutHandlers() {
    const chart = this._chart;
    if (!chart) return;
    if (chart.__donutOver) { chart.off('mouseover', chart.__donutOver); chart.__donutOver = null; }
    if (chart.__donutOut) { chart.off('globalout', chart.__donutOut); chart.__donutOut = null; }
  }

  // Donut-Mittentexte und die Auflösung des Zustands-Zeitstrahls hängen von der Chartbreite beim Zeichnen ab: ändert sich die
  // Breite (Drehen, Seitenleiste, Spaltenwechsel), wird aus dem letzten Ergebnis neu gezeichnet statt erst beim nächsten Abruf.
  _redrawOnResize() {
    if (this._drawnWidth == null) return;
    clearTimeout(this._redrawTimer);
    this._redrawTimer = setTimeout(() => {
      const width = this._els.chart.clientWidth;
      if (!this.isConnected || this._loading || !this._lastResult || !this._shown || !width) return;
      if (Math.abs(width - this._drawnWidth) < 2) return;
      this._draw(this._lastResult).catch(() => {});
    }, 200);
  }

  _hasSource() {
    return Boolean(this._config?.entities?.length || this._config?.chart_id || this._config?.table_id || this._config?.element);
  }

  // Die Anfrage an Home Assistant: Entitäten direkt oder ein gespeichertes Chart.
  _request() { return this._applyNavigation(this._baseRequest()); }

  _baseRequest() {
    const config = this._config;
    // Breite der Karte: der Zeitstrahl in Jahr und Dekade wird in dieser Breite vom Server zusammengefasst.
    const px = Math.min(4000, Math.max(0, Math.round(this.getBoundingClientRect().width)));
    if (config.entities.length) {
      return {type: 'zeitarchiv/card/series', entity_ids: config.entities, period: config.period || 'month', style: config.style || 'auto', px};
    }
    if (config.element) {
      const request = {type: 'zeitarchiv/card/element', key: config.element};
      if (Array.isArray(config.columns) && config.columns.length) request.columns = config.columns;
      if (config.vorjahr === false) request.vorjahr = false;
      if (config.role) request.role = config.role;
      if (config.group) request.group = config.group;
      if (config.metric) request.metric = config.metric;
      if (config.side) request.side = config.side;
      if (Array.isArray(config.values) && config.values.length) request.values = config.values;
      if (config.sparkline === false) request.sparkline = false;
      if (config.period && ELEMENT_RANGES.includes(config.period)) request.range = config.period;
      if (Number(config.offset) < 0) request.offset = this._elementOffset();
      if (config.years != null) request.years = Number(config.years);
      if (config.mode === 'komplett') request.mode = 'komplett';
      if (config.limit != null) request.limit = Number(config.limit);
      return request;
    }
    if (config.table_id && !config.chart_id) return {type: 'zeitarchiv/card/table', table_id: config.table_id};
    const request = {type: 'zeitarchiv/card/chart', chart_id: config.chart_id, px};
    if (PERIODS.includes(config.period)) request.period = config.period;
    return request;
  }

  // --- Zeitraum wechseln ---

  // 'energy' (der Datumsauswahl von Home Assistant folgen), 'arrows' (eigene Pfeile) oder null (fester Zeitraum).
  // follow_energy_date ist die frühere Schreibweise der Bausteine.
  _navMode() {
    const config = this._config;
    if (!config || !this._hasSource()) return null;
    if (this._sourceKind() === 'element' && !RANGED_ELEMENTS.includes(config.element)) return null;
    if (['energy', 'arrows'].includes(config.navigation)) return config.navigation;
    return !config.navigation && config.follow_energy_date ? 'energy' : null;
  }

  _sourceKind() {
    const config = this._config;
    if (config.entities.length) return 'entities';
    if (config.element) return 'element';
    return config.table_id && !config.chart_id ? 'table' : 'chart';
  }

  _today() { return dayOf(new Date(), this._hass?.config?.time_zone); }

  // Die Sammlung der Datumsauswahl. Home Assistant legt sie seit 2026.4 je Dashboard an (_energy_<Dashboard>), mit
  // collection_key unter _<Schlüssel>, davor unter _energy. Ihr Aufbau ist nicht dokumentiert (die Quelle nennt den Zugriff
  // von Karten ausdrücklich), darum jeder Zugriff abgesichert.
  _energyCollection() {
    const connection = this._hass?.connection;
    if (!connection) return null;
    const key = String(this._config?.collection_key || '').trim();
    if (key) return connection[`_${key}`] || null;
    return connection[`_energy_${this._hass.panelUrl}`] || connection._energy || null;
  }

  _selection() {
    try {
      // Home Assistant bildet die Auswahl in der Zeitzone des Browsers, außer das Profil steht auf „Zeitzone des Servers“.
      const zone = this._hass?.locale?.time_zone === 'server' ? this._hass.config?.time_zone : undefined;
      return readSelection(this._energyCollection(), zone, this._today());
    } catch (err) {
      return null;
    }
  }

  _selectionKey() {
    const selection = this._navMode() === 'energy' ? this._selection() : null;
    return selection ? `${selection.first}|${selection.last}` : '';
  }

  // Meldet sich an der Datumsauswahl an. Gibt es sie noch nicht (sie kann nach der Karte entstehen), wird kurz weitergesucht;
  // danach sagt die Zeile, dass sie fehlt, und jede Aktualisierung sucht noch einmal.
  _followEnergy(tries = 0) {
    this._stopFollowing();
    // Eine entfernte Karte meldet sich erst beim Wiedereinhängen an (connectedCallback), sonst bliebe das Abo für immer.
    if (this._navMode() !== 'energy' || !this._hass || !this.isConnected) return;
    const collection = this._energyCollection();
    if (typeof collection?.subscribe !== 'function') {
      if (tries < 10) this._findTimer = setTimeout(() => this._followEnergy(tries + 1), 500);
      else { this._selectionMissing = true; this._updateNav(); }
      return;
    }
    this._collection = collection;
    this._selectionMissing = false;
    try {
      const stop = collection.subscribe(() => this._selectionChanged());
      this._unfollow = typeof stop === 'function' ? stop : null;
    } catch (err) {
      this._unfollow = null;
    }
    if (tries) this._selectionChanged();
  }

  _stopFollowing() {
    clearTimeout(this._findTimer);
    this._unfollow?.();
    this._unfollow = null;
    this._collection = null;
  }

  // Home Assistant meldet auch neue Werte zur selben Auswahl; geladen wird nur, wenn sie sich seit dem letzten Abruf änderte.
  _selectionChanged() {
    if (this._askedSelection !== undefined && this._selectionKey() !== this._askedSelection) this._navigate();
  }

  // Neuer Zeitraum: Eine noch laufende Antwort zum alten wird nicht mehr gezeichnet.
  _navigate() {
    this._navSeq += 1;
    this._navFailed = null;
    this._load();
  }

  // Bereich eines Bausteins ohne eigene Angabe: der Monat, wie in der App.
  _elementRange() { return ELEMENT_RANGES.includes(this._config.period) ? this._config.period : 'month'; }

  _elementOffset() { return Math.max(-MAX_OFFSET, Math.min(0, Math.round(Number(this._config.offset) || 0))); }

  // Versatz des gezeigten Zeitraums. Mit den Pfeilen gewählt ist ein Tag, kein Versatz: Der verschöbe sich über Mitternacht.
  _shownOffset() {
    if (this._navCurrent) return 0;
    if (this._navDay == null) return this._elementOffset();
    return Math.max(-MAX_OFFSET, Math.min(0, periodsBack(this._elementRange(), this._navDay, this._today())));
  }

  // Trägt den gewählten Zeitraum in die Anfrage ein.
  _applyNavigation(request) {
    const mode = this._navMode();
    if (!mode) return request;
    const today = this._today();
    const kind = this._sourceKind();
    if (mode === 'arrows') {
      if (kind === 'element') return {...request, range: this._elementRange(), offset: this._shownOffset()};
      return this._navDay == null || this._navDay >= today ? request : {...request, at: isoDay(this._navDay)};
    }
    const selection = this._selection();
    if (!selection) return request;
    if (kind === 'element') {
      let range = selection.range || this._elementRange();
      // Die Heatmap kennt nur Woche, Monat und Jahr: ein gewählter Tag zeigt die Woche, in der er liegt.
      if (range === 'day' && this._config.element === 'energie.heatmap') range = 'week';
      return {...request, range, offset: Math.max(-MAX_OFFSET, periodsBack(range, selection.day, today))};
    }
    const next = {...request};
    if (selection.day < today) next.at = isoDay(selection.day);
    // Tabellen behalten ihre Spalten, ein im Chart gespeicherter fester Zeitraum bleibt stehen.
    if (selection.range && kind !== 'table' && !this._fixedChart) next.period = selection.range;
    return next;
  }

  // Schrittweite der Pfeile und ob es sie gibt: der Zeitraum, den die letzte Antwort zeigt.
  _navStep() {
    const kind = this._sourceKind();
    if (kind === 'element') return {range: this._elementRange(), continuous: false};
    const result = this._drawn?.result;
    if (kind === 'table') {
      const shown = (result?.table?.columns || []).filter((column) => !column.hidden).map((column) => column.range_key);
      // Kalenderjahr (ROADMAP 1.111): Ein festes Jahr ändert sich durch keinen Stichtag. Beim laufenden Jahr mit
      // Monats-, Quartals- und Jahresspalten bewirkt erst ein Jahresschritt etwas.
      const year = result?.table?.period_year;
      if (year > 0) return null;
      if (year === 0 && shown.length && shown.every((range) => ['month', 'quarter', 'year'].includes(range))) return {range: 'year', continuous: false};
      return {range: shown.includes('hour') ? 'day' : RANGE_ORDER.find((range) => shown.includes(range)) || 'day', continuous: false};
    }
    // Ohne Antwort ist der Zeitraum des Charts unbekannt; eine einzelne Stunde kann ein Tag als Stichtag nicht wählen.
    if (!RANGE_ORDER.includes(result?.spec?.range) || this._isFixed(result)) return null;
    return {range: result.spec.range, continuous: result.spec.continuous === 'true' || result.spec.continuous === true};
  }

  // Ältere Versionen der App nennen „fixed“ nicht; dort verrät es der Ankertag des Charts.
  _isFixed(result) { return Boolean(result?.fixed ?? result?.spec?.periodAnchor) && !this._config.period; }

  _step(direction) {
    const step = this._navStep();
    if (!step) return;
    const today = this._today();
    if (this._sourceKind() === 'element') {
      const offset = this._shownOffset();
      if (direction > 0 && offset >= 0) return;
      const next = Math.max(-MAX_OFFSET, offset + direction);
      this._navCurrent = next >= 0;
      this._navDay = this._navCurrent ? null : dayAtOffset(step.range, next, today);
    } else {
      if (direction > 0 && this._navDay == null) return;
      const day = stepDay(step.range, step.continuous, this._navDay ?? today, direction);
      // Fortlaufend: Vom Schritt vor „jetzt“ geht es wieder zu „jetzt“, auch wenn der 29. Februar den Rückweg um einen Tag kürzt.
      const running = step.continuous
        ? direction > 0 && this._navDay >= stepDay(step.range, true, today, -1)
        : calendarPeriod(step.range, today)[0] <= day;
      this._navDay = day >= today || running ? null : day;
    }
    this._navigate();
    this._updateNav(true);
  }

  _stepToday() {
    this._navDay = null;
    this._navCurrent = true;
    this._navigate();
    this._updateNav(true);
    // „Heute“ verschwindet damit; der Fokus bleibt in der Zeile.
    this._els.navPrev.focus();
  }

  // Der Name des Zeitraums einer Anfrage; mit Antwort aus deren Fenster, sonst gerechnet (solange sie noch lädt).
  _periodName(request, result, today = this._today()) {
    const locale = dateTimeLocale(this._hass);
    const kind = this._sourceKind();
    // Ein festes Kalenderjahr zeigt unabhängig vom Stichtag dasselbe Jahr.
    const fixedYear = kind === 'table' ? (result || this._drawn?.result)?.table?.period_year : null;
    if (fixedYear > 0) return text(this._hass, 'navFixed', {period: String(fixedYear)});
    if (kind === 'table') return text(this._hass, 'navAsOf', {day: formatDay(locale, request.at ? parseDay(request.at) : today)});
    let range;
    let continuous = false;
    let day = request.at ? parseDay(request.at) : today;
    if (kind === 'element') {
      range = request.range || this._elementRange();
      day = dayAtOffset(range, request.offset ?? this._elementOffset(), today);
    } else {
      const zone = result?.env?.timezone || this._hass?.config?.time_zone;
      const start = result?.data?.window_start;
      const end = result?.data?.period_end ?? result?.data?.window_end;
      const spec = result?.spec || this._drawn?.result?.spec;
      if (!RANGE_ORDER.includes(spec?.range) && spec?.range !== 'hour') return '';
      range = spec.range;
      continuous = spec.continuous === 'true' || spec.continuous === true;
      if (Number.isFinite(start) && Number.isFinite(end)) {
        return formatPeriod(locale, range, continuous, dayOf(new Date(start * 1000), zone), dayOf(new Date(end * 1000 - 1000), zone));
      }
    }
    if (continuous) return formatPeriod(locale, range, true, stepDay(range, true, day, -1) + 1, day);
    const [first, next] = calendarPeriod(range, day);
    return formatPeriod(locale, range, false, first, next - 1);
  }

  // Die Zeile unter dem Titel: der Zeitraum, der wirklich zu sehen ist. Nur nach einem Klick auf die Pfeile steht der neue
  // schon da, während er lädt.
  _updateNav(pending = false) {
    const {nav, navIcon, navLabel, navHint, navPrev, navNext, navToday} = this._els;
    const mode = this._navMode();
    nav.hidden = !mode || !this._hass;
    navHint.hidden = true;
    if (nav.hidden) return;
    const kind = this._sourceKind();
    const drawn = this._drawn;
    const fixed = this._isFixed(drawn?.result);
    const name = pending || !drawn ? this._periodName(this._request(), null) : this._periodName(drawn.request, drawn.result, drawn.today);
    // Nur bei einer Änderung schreiben: Ein Screenreader läse die Zeile sonst bei jeder Aktualisierung vor.
    const write = (el, value) => { if (el.textContent !== value) el.textContent = value; };
    write(navLabel, fixed && name ? text(this._hass, 'navFixed', {period: name}) : name);
    const arrows = mode === 'arrows' && Boolean(this._navStep());
    const back = kind === 'element' ? this._shownOffset() < 0 : this._navDay != null;
    navIcon.hidden = arrows;
    navPrev.hidden = navNext.hidden = !arrows;
    navToday.hidden = !arrows || !back;
    navPrev.setAttribute('aria-label', text(this._hass, 'navPrev'));
    navNext.setAttribute('aria-label', text(this._hass, 'navNext'));
    // Nicht „disabled“: der Knopf verlöre sonst beim letzten Schritt den Tastaturfokus.
    navNext.setAttribute('aria-disabled', String(!back));
    navToday.textContent = text(this._hass, 'navToday');
    const hint = this._navHintText(mode, kind, fixed);
    write(navHint, hint);
    navHint.hidden = !hint;
  }

  _navHintText(mode, kind, fixed) {
    if (this._navFailed) return text(this._hass, 'navFailed', {period: this._navFailed});
    if (mode !== 'energy' || fixed) return '';
    const selection = this._selection();
    if (!selection) return this._selectionMissing ? text(this._hass, 'navMissing') : '';
    const range = formatPeriod(dateTimeLocale(this._hass), selection.range, false, selection.first, selection.last);
    if (selection.future) return text(this._hass, 'navFuture', {range});
    // Tabellen zeigen immer den Stand eines Tages; dort weicht nichts ab.
    if (kind === 'table') return '';
    const other = kind === 'element' && selection.range === 'day' && this._config.element === 'energie.heatmap';
    return !selection.exact || other ? text(this._hass, 'navInexact', {range}) : '';
  }

  _sameNavigation(a, b) { return ['at', 'period', 'range', 'offset'].every((key) => a[key] === b[key]); }

  _wireNav() {
    const {navPrev, navNext, navToday} = this._els;
    const on = (el, action) => el.addEventListener('click', (event) => { event.stopPropagation(); action(); });
    on(navPrev, () => this._step(-1));
    on(navNext, () => this._step(1));
    on(navToday, () => this._stepToday());
  }

  // Ein abgeschlossener Zeitraum ändert sich nicht mehr: keine regelmäßige Aktualisierung. Nur, wenn die Karte ihn über die
  // Navigation zeigt; ohne sie bleibt alles beim eingestellten Takt. Es zählt der Zeitpunkt des Abrufs: Ein Zeitraum, der
  // damals noch lief, ist auch nach seinem Ende unvollständig.
  _finished() {
    const {request, result, at, today} = this._drawn || {};
    if (!result || !this._navMode() || this._failures) return false;
    if (request.type === 'zeitarchiv/card/element') return request.offset < 0 && today === this._today();
    if (!request.at) return false;
    if (result.table) return (result.query?.columns || []).every((column) => column.is_current === false);
    const end = result.data?.period_end ?? result.data?.window_end;
    return Number.isFinite(end) && end * 1000 <= at;
  }

  _stale() {
    return !this._finished() && Date.now() - this._lastGood > Math.max(15, Number(this._config?.refresh) || 60) * 1000;
  }

  _schedule() {
    clearTimeout(this._timer);
    if (!this.isConnected) return;
    this._timer = setTimeout(() => {
      if (!document.hidden && this._visible && !this._finished()) this._load();
      else this._schedule();
    }, retryDelaySeconds(this._failures, this._config?.refresh) * 1000);
  }

  _showNote(key, error = false, values = undefined) {
    const note = this._els.note;
    note.textContent = text(this._hass, key, values);
    note.className = error ? 'note error' : 'note';
    note.setAttribute('role', error ? 'alert' : 'status');
    note.hidden = false;
    this._els.chart.hidden = true;
    this._els.legend.hidden = true;
    this._els.table.hidden = true;
    this._shown = false;
    this._applyAction();
  }

  _setHeader(name) {
    const title = this._config.title || name;
    this._els.header.textContent = title || '';
    this._els.header.hidden = !title;
  }

  async _load() {
    if (!this._config || !this._hass) return;
    // Läuft schon eine Anfrage (alte Konfiguration), wird danach sofort neu geladen, statt ihr Ergebnis
    // bis zur nächsten Aktualisierung stehen zu lassen.
    if (this._loading) { this._reload = true; return; }
    // Die Datumsauswahl kann später entstehen oder ersetzt werden: dann hier neu anmelden.
    if (this._navMode() === 'energy' && this.isConnected && this._energyCollection() !== this._collection && (this._collection || this._selectionMissing)) this._followEnergy();
    if (!this._hasSource()) { this._showNote('chooseChart'); return; }
    if (this._config.entities.length > MAX_ENTITIES) { this._showNote('tooManyEntities', true, {max: MAX_ENTITIES}); return; }
    this._loading = true;
    const generation = this._generation;
    const navSeq = this._navSeq;
    const current = () => generation === this._generation && navSeq === this._navSeq;
    const request = this._request();
    const asked = {at: Date.now(), today: this._today(), navDay: this._navDay, navCurrent: this._navCurrent};
    this._askedSelection = this._selectionKey();
    if (!this._drawn) this._updateNav(true);
    try {
      const result = await this._hass.callWS(request);
      if (current()) {
        if (result?.fixed && request.period && !this._config.period) {
          // Das Chart hat einen gespeicherten festen Zeitraum, den die Datumsauswahl nicht überschreibt: noch einmal ohne sie.
          this._fixedChart = true;
          this._navSeq += 1;
        } else {
          this._pastPeriod = false;
          const before = this._drawn;
          this._drawn = {request, result, ...asked};
          this._failures = 0;
          this._pastPeriod = this._finished();
          try {
            await this._draw(result);
          } catch (err) {
            this._drawn = before;
            throw err;
          }
          this._lastGood = Date.now();
          this._navFailed = null;
          this._showMissing(result);
          if (current()) this._updateNav();
        }
      }
    } catch (err) {
      if (current()) {
        this._failures += 1;
        this._fail(err, request);
      }
    } finally {
      this._loading = false;
      if (this._reload || !current()) {
        this._reload = false;
        this._load();
      } else {
        this._schedule();
      }
    }
  }

  // Bei vielen Serien lädt die App in Blöcken: Fällt einer aus, steht das Chart ohne ihn, und die Zeile darunter sagt es.
  // Der nächste Takt fragt ohnehin alles neu.
  _showMissing(result) {
    const failed = result?.data?.failed?.length || 0;
    const count = failed || result?.data?.limited?.length || 0;
    this._els.badge.hidden = !count;
    if (!count) return;
    const total = JSON.parse(result.spec?.entityIds || '[]').length - JSON.parse(result.spec?.hiddenEntityIds || '[]').length;
    this._els.badge.textContent = text(this._hass, failed ? 'missingSeries' : 'limitedSeries', {count, total});
    this._els.badge.title = '';
  }

  _fail(err, request = null) {
    let key = err && typeof err === 'object' && err.code && TEXTS.en[err.code] ? err.code : (err && err.script ? 'script' : 'unknown');
    // Home Assistant weist die Anfrage selbst ab, etwa bei einem Tippfehler in der YAML (period: monat). Das ändert sich nicht
    // von allein: gleich der längste Abstand bis zum nächsten Versuch.
    if (err?.code === 'invalid_format') { key = 'invalid'; this._failures = Math.max(this._failures, 10); }
    // Bausteine sind nur für Administratoren; „Karte freigeben“ gilt für Charts und Tabellen und würde hier in die Irre führen.
    if (key === 'unauthorized' && this._config?.element) key = 'elementAdminOnly';
    if (key !== 'unknown' && key !== 'script' && err.code !== 'unauthorized') console.debug('Zeitarchiv-Karte:', err.code, err.message);
    else console.warn('Zeitarchiv-Karte:', err);
    // Ein Ausfall nach einem guten Stand lässt das Bild stehen und sagt nur, wie alt es ist.
    // Auch Fehler ohne bekannten Code (Verbindungsabbruch, HA-Neustart) gehören dazu; Skriptfehler (key 'script') nicht.
    const outage = ['unreachable', 'busy', 'auth_failed', 'too_large', 'app_error', 'unknown'].includes(key);
    const navigated = Boolean(request && this._navMode() && this._drawn && !this._sameNavigation(request, this._drawn.request));
    // Lehnt die App nur den gewählten Zeitraum ab (ältere Versionen kennen weit zurückliegende nicht), bleibt das Bild auch stehen.
    if (this._shown && this._lastGood && (outage || (navigated && ['not_found', 'invalid'].includes(key)))) {
      // Der gewählte Zeitraum kam nicht an: Das alte Bild bleibt, die Zeile nennt dessen Zeitraum und was fehlt.
      if (navigated) {
        this._navFailed = this._periodName(request, null);
        if (this._navMode() === 'arrows') {
          this._navDay = this._drawn.navDay;
          this._navCurrent = this._drawn.navCurrent;
          this._failures = 1;  // die nächste Anfrage gilt wieder dem alten Zeitraum, der lange Abstand nach „invalid“ entfällt
        }
        this._updateNav();
        return;
      }
      // Nur „nicht erreichbar“ sagt das auch; bei den übrigen Fehlern steht die Ursache im Hinweistext des Badges.
      this._els.badge.textContent = text(this._hass, key === 'unreachable' ? 'stale' : 'staleError', {min: Math.max(1, Math.round((Date.now() - this._lastGood) / 60000))});
      this._els.badge.title = key === 'unreachable' || key === 'unknown' ? '' : text(this._hass, key);
      this._els.badge.hidden = false;
      return;
    }
    this._showNote(key, true);
  }

  async _draw(result) {
    if (!result || result.spec_version !== SPEC_VERSION) { const err = new Error('spec_version'); err.code = 'spec'; throw err; }
    this._setHeader(result.name);
    this._lastResult = result;
    this._drawnWidth = null;
    if (result.renderer) { await this._drawElement(result); return; }
    if (result.table) { await this._drawTable(result); return; }
    this._els.table.hidden = true;
    // Die Legende bleibt bis zum Neuaufbau stehen (_renderLegend, sonst _showNote): Ausgeblendet verlöre ein Eintrag den Fokus.
    if (!result.supported || !result.data) {
      this._showNote('unsupported');
      return;
    }
    let runtime;
    try {
      runtime = await runtimeFor({
        timezone: result.env?.timezone || 'UTC',
        language: this._hass.locale?.language || this._hass.language || 'en',
        dark: Boolean(this._hass.themes?.darkMode),
        numberFormat: numberLocale(this._hass),
        dateFormat: dateTimeLocale(this._hass),
      });
    } catch (err) {
      err.script = true;
      throw err;
    }
    // Wurde die Karte entfernt, während die Quellen luden: sonst legte echarts.init() an dem abgelösten Element eine
    // Instanz an, die nie freigegeben wird (ECharts hält sie in seiner globalen Liste).
    if (!this.isConnected) return;
    const R = runtime.render;
    const spec = R.readSpec(result.spec);
    const series = R.prepareSeries(result.data);
    if (!R.hasData(series)) { this._showNote('noData'); return; }
    this._els.note.hidden = true;
    this._els.chart.hidden = false;
    this._openChart(runtime, R);
    // Das Element war evtl. versteckt: ECharts meldet sonst beim Zeichnen noch die alte Größe.
    this._chart.resize();
    this._dropDonutHandlers();
    const vars = this._themeVars();
    runtime.setVars(vars);
    const style = {getPropertyValue: (name) => vars[name] ?? ''};
    // Langzeit-Vergleich (ein Jahr, eine Entität): Monate je Jahr statt einer Zeitachse, wie auf der Kachel.
    const multiYear = spec.compare?.longterm && series.length === 1 && Array.isArray(series[0].years)
      ? R.tileMultiYear(series[0], result.data, spec.compare, {
        small: false, color: spec.colorFor(series[0].entity_id), inkMuted: style.getPropertyValue('--ink-muted').trim(),
      })
      : null;
    R.draw(this._chart, {
      spec, data: result.data, series, viewType: R.viewTypeFor(spec, series), multiYear, hiddenSet: this._hidden, style,
    });
    this._renderLegend(runtime, result, spec, series, multiYear);
    this._els.chart.setAttribute('aria-label', this._describe(this._config.title || result.name, series, result.spec));
    this._applyAction();
    this._chart.resize();
    this._drawnWidth = this._els.chart.clientWidth;
    this._shown = true;
  }

  // Legende mit Werten (Roadmap 1.49): dieselbe Datei und dieselben Klassen wie auf der Kachel der App.
  // Sie gilt, wenn die App die Legenden-Einstellungen des Charts mitschickt (spec.chartStats) und dort Werte
  // an sind; sonst, bei einer älteren App, ohne Werte, beim Donut und bei "legend: false" bleibt die Namensliste.
  // Einstellbar an der Karte: legend_style ('' = wie das Chart, 'chips', 'table') und legend_metrics (leer = wie das Chart).
  _renderLegend(runtime, result, spec, series, multiYear) {
    this._bindLegendSolo(runtime.LegendSolo);
    const raw = result.spec || {};
    const donut = (this._chart.getOption().series || []).some((entry) => entry.type === 'pie');
    // "Aus" (an der Karte oder im Chart) blendet die Legende ganz aus, auch die Namensliste.
    if ((this._config.legend_style || raw.legendStyle) === 'off') { this._hideLegend(); return; }
    if (raw.chartStats !== 'true' || donut || this._config.legend === false) {
      // Mit mehreren Bereichen kennt das Chart nicht alle Namen: Balken haben dort keinen, und Bereiche ohne Platz fehlen ganz.
      const areas = runtime.ChartAreas?.active(spec.chartAreas);
      this._renderNameLegend(areas ? runtime.LegendRender.buildLegendItems({series, data: result.data, spec, multiYear}).filter((item) => !item.states && !item.extra) : []);
      return;
    }
    const box = this._els.legend;
    let metrics = [];
    try { metrics = JSON.parse(raw.legendMetrics || '[]'); } catch (err) { /* ohne */ }
    const own = Array.isArray(this._config.legend_metrics) ? this._config.legend_metrics.filter((key) => LEGEND_KEYS.includes(key)) : [];
    if (own.length) metrics = own;
    // Die Chips und die Tabelle der Legende tragen die Klassen der App; ihr Aussehen steht in table.css, das bisher nur
    // Tabellen und Bausteine luden. Ein Chart allein zeigte die Legende darum ohne Abstände und Rahmen.
    if (this._els.tableCss.textContent !== runtime.tableCss) this._els.tableCss.textContent = runtime.tableCss;
    this._chartLegendStyle = raw.legendStyle || 'chips';
    const style = this._legendStyle(this._chartLegendStyle);
    this._legend = {
      items: runtime.LegendRender.buildLegendItems({series, data: result.data, spec, multiYear}),
      legendMetrics: Array.isArray(metrics) ? metrics : [], showStats: true, style, past: Boolean(this._pastPeriod),
    };
    this._legendRender = runtime.LegendRender;
    box.className = 'legend values dtile-legend is-visible';
    // Größe: eigene Option, sonst die des Charts, sonst Normal (die globale Einstellung der App kennt die Karte nicht).
    box.dataset.legendSize = this._config.legend_size || raw.legendSize || 'normal';
    box.hidden = false;
    this._paintLegend();
  }

  _hideLegend() {
    const box = this._els.legend;
    box.replaceChildren();
    box.className = 'legend';
    box.hidden = true;
    this._legend = null;
  }

  // "Wie das Chart" ist auf einer schmalen Karte (unter etwa 300 px) eine Chip-Reihe: eine Tabelle würde seitlich
  // scrollen. Wer "Tabelle" ausdrücklich wählt, behält sie.
  _legendStyle(chartStyle) {
    if (this._config.legend_style) return this._config.legend_style;
    const narrow = (this._els.card?.clientWidth || 1000) < NARROW_CARD_PX;
    return chartStyle === 'table' && narrow ? 'chips' : chartStyle;
  }

  // Ändert sich die Breite der Karte (Telefon gedreht, andere Spaltenzahl), gilt die Regel oben neu.
  _restyleLegend() {
    if (!this._legend || !this._legendRender || !this._els.legend.classList.contains('values')) return;
    const style = this._legendStyle(this._chartLegendStyle);
    if (style === this._legend.style) return;
    this._legend.style = style;
    this._paintLegend();
  }

  _paintLegend() {
    if (!this._legend) return;
    const restoreFocus = this._legendFocus();
    this._els.legend.innerHTML = this._legendRender.renderLegendHtml(this._legend, this._hidden);
    if (this._legendSolo) this._els.legend.querySelectorAll('[data-series]').forEach((item) => { item.title = this._legendSolo.HINT; });
    restoreFocus();
  }

  // Merkt sich vor einem Neuaufbau, welcher Eintrag den Tastaturfokus hat; die zurückgegebene Funktion setzt ihn danach auf
  // denselben Eintrag. Sonst begänne die Tabulatortaste nach jeder Aktualisierung wieder am Seitenanfang.
  _legendFocus() {
    const items = () => [...this._els.legend.querySelectorAll('[data-series]')];
    const active = this.shadowRoot.activeElement;
    const before = active ? items() : [];
    const index = before.indexOf(active);
    if (index < 0) return () => {};
    const name = active.dataset.series;
    // Begleitserien tragen den Namen ihrer Hauptserie: der wievielte Eintrag dieses Namens war es?
    const nth = before.slice(0, index).filter((item) => item.dataset.series === name).length;
    return () => items().filter((item) => item.dataset.series === name)[nth]?.focus({preventScroll: true});
  }

  // Zeigt an den vorhandenen Einträgen, welche Serien ausgeblendet sind. Bewusst kein Neuaufbau: Würde der erste Klick die
  // Einträge ersetzen, träfe der zweite ein anderes Element und nicht jeder Browser meldete den Doppelklick; auch der
  // Tastaturfokus bliebe nicht stehen.
  _markLegend() {
    this._els.legend.querySelectorAll('[data-series]').forEach((item) => {
      const hidden = this._hidden.has(item.dataset.series);
      item.classList.toggle('inactive', hidden);
      item.setAttribute('aria-pressed', String(!hidden));
    });
  }

  // Blendet eine Serie samt ihrer Begleitserien (Vorjahr/Vorperiode, gleitender Ø; legendOwner) ein oder aus.
  _setSeriesVisible(name, visible) {
    if (!this._chart) return;
    const companions = (this._chart.getOption().series || []).filter((entry) => entry.legendOwner === name).map((entry) => entry.name);
    [name, ...companions].forEach((n) => this._chart.dispatchAction({type: visible ? 'legendSelect' : 'legendUnSelect', name: n}));
  }

  // Nur diese Serie zeigen, noch einmal: wieder alle (legend-solo.js). Begleitserien folgen ihrer Hauptserie.
  _soloSeries(name) {
    if (!this._chart || !this._legendSolo) return;
    const listed = [...new Set([...this._els.legend.querySelectorAll('[data-series]')].map((item) => item.dataset.series))];
    const next = this._legendSolo.nextHidden([...this._hidden], listed, name);
    // Dasselbe Set behalten: das gezeichnete Chart liest es beim nächsten Zeichnen.
    this._hidden.clear();
    next.forEach((entry) => this._hidden.add(entry));
    const companions = (this._chart.getOption().series || []).filter((entry) => listed.includes(entry.legendOwner));
    this._legendSolo.applyVisibility(this._chart, [
      ...listed.map((entry) => ({name: entry, visible: !this._hidden.has(entry)})),
      ...companions.map((entry) => ({name: entry.name, visible: !this._hidden.has(entry.legendOwner)})),
    ]);
    this._markLegend();
  }

  // Doppelklick und langes Drücken. Erst beim ersten Zeichnen, weil die Datei der App dann geladen ist.
  _bindLegendSolo(legendSolo) {
    const bound = Boolean(this._legendSolo);
    this._legendSolo = legendSolo;
    if (bound) return;
    const box = this._els.legend;
    // Die zwei Klicks davor heben sich gegenseitig auf. Mit Strg/⌘ hat schon der Klick selbst gehandelt.
    box.addEventListener('dblclick', (event) => {
      const item = event.target.closest?.('[data-series]');
      if (!item) return;
      event.preventDefault();
      event.stopPropagation();
      if (!legendSolo.wantsSolo(event)) this._soloSeries(item.dataset.series);
    });
    legendSolo.bindGestures(box, '[data-series]', (item) => this._soloSeries(item.dataset.series));
  }

  // Ein Klick-Verteiler für die ganze Legende (Chips, Tabellenzeilen und Namensliste), wie auf der Kachel: blendet die
  // Serie ein oder aus, mit Strg/⌘ zeigt er nur sie, und löst die tap_action der Karte nicht aus.
  _wireLegend() {
    const box = this._els.legend;
    const toggle = (event) => {
      const item = event.target.closest?.('[data-series]');
      // Neben den Namen (Liste ohne Werte) gilt weiter die tap_action der Karte.
      if (item || box.classList.contains('values')) event.stopPropagation();
      if (!item || !box.contains(item)) return;
      if (event.type === 'keydown') {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
      }
      const name = item.dataset.series;
      if (this._legendSolo?.wantsSolo(event)) { this._soloSeries(name); return; }
      if (this._hidden.has(name)) this._hidden.delete(name); else this._hidden.add(name);
      this._setSeriesVisible(name, !this._hidden.has(name));
      this._markLegend();
    };
    box.addEventListener('click', toggle);
    box.addEventListener('keydown', toggle);
  }

  // Legende unter dem Chart: ein Eintrag je Serie (Name und Farbe wie im Chart), ein Klick blendet die Serie
  // ein oder aus. Bei nur einer Serie und beim Donut entfällt sie (Titel bzw. Beschriftung nennen alles).
  // known: Einträge {name, color}, die auch ohne gleichnamige Serie im Chart in die Liste gehören.
  _renderNameLegend(known = []) {
    const box = this._els.legend;
    const restoreFocus = this._legendFocus();
    box.replaceChildren();
    box.className = 'legend';
    this._legend = null;
    const option = this._chart.getOption();
    const series = option.series || [];
    const colors = new Map(known.map((item) => [item.name, item.color]));
    const names = [...colors.keys()];
    (option.legend?.[0]?.data || []).forEach((entry) => {
      const name = typeof entry === 'string' ? entry : entry?.name;
      if (name && !names.includes(name)) names.push(name);
    });
    const donut = series.some((entry) => entry.type === 'pie');
    // Eine einzelne Serie braucht von sich aus keine Legende; wer "Legende anzeigen" ausdrücklich
    // einschaltet (legend: true), bekommt sie trotzdem.
    box.hidden = this._config.legend === false || donut || names.length < (this._config.legend === true ? 1 : 2);
    if (box.hidden) return;
    names.forEach((name) => {
      const index = series.findIndex((entry) => entry.name === name);
      // Begleitserien (Vorjahr/Vorperiode, gleitender Ø) nennt die Liste mit Namen, sie schalten aber mit ihrer Hauptserie:
      // Das Zeichnen wertet nur deren Zustand aus, ein eigener ginge bei der nächsten Aktualisierung verloren.
      const key = series[index]?.legendOwner || name;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `legend-item${this._hidden.has(key) ? ' inactive' : ''}`;
      item.setAttribute('aria-pressed', String(!this._hidden.has(key)));
      const dot = document.createElement('span');
      dot.className = 'legend-dot';
      dot.style.background = colors.get(name) || (index >= 0 && this._chart.getVisual({seriesIndex: index}, 'color')) || 'var(--primary-color)';
      item.append(dot, document.createTextNode(name));
      // Klick, Doppelklick und langes Drücken: _wireLegend() und _bindLegendSolo().
      item.dataset.series = key;
      if (this._legendSolo) item.title = this._legendSolo.HINT;
      box.appendChild(item);
    });
    restoreFocus();
  }

  // Text für Screenreader: das Chart ist ein Bild (Canvas), also nennt der Name zu jeder Serie ihren Wert, bei
  // Zählern die Summe, sonst den letzten. Serien ohne Zahlenwerte (Zustände, Heatmap) erscheinen nur mit Namen.
  _describe(title, series, spec) {
    const language = this._hass.locale?.language || this._hass.language || 'en';
    let hidden = [];
    let names = {};
    try { hidden = JSON.parse(spec?.hiddenEntityIds || '[]'); names = JSON.parse(spec?.entityNames || '{}'); } catch (err) { /* ohne */ }
    // Gültiges JSON mit anderem Typ ("null", Zahl) darf das Chart nicht in den Fehlerzustand werfen.
    if (!Array.isArray(hidden)) hidden = [];
    if (!names || typeof names !== 'object' || Array.isArray(names)) names = {};
    const parts = series.filter((s) => !hidden.includes(s.entity_id)).map((s) => {
      const name = names[s.entity_id] || s.friendly_name || s.entity_id;
      const values = (s.points || []).map((point) => point.value).filter(Number.isFinite);
      if (!values.length) return name;
      const counter = s.aggregation_type === 'counter';
      const value = counter ? values.reduce((a, b) => a + b, 0) : values[values.length - 1];
      const digits = Number.isInteger(s.decimals) ? s.decimals : 2;
      const shown = new Intl.NumberFormat(language, {maximumFractionDigits: digits}).format(value);
      return `${name}: ${text(this._hass, counter ? 'sum' : 'last')} ${shown}${s.unit ? ` ${s.unit}` : ''}`;
    });
    const shownParts = parts.slice(0, 8);
    if (parts.length > 8) shownParts.push(text(this._hass, 'more', {n: parts.length - 8}));
    return `${text(this._hass, 'chartLabel', {title: title || ''})}. ${shownParts.join('; ')}`;
  }

  // Gespeicherte Tabelle: dieselben Dateien wie die Tabellen-Kachel der App rechnen die Zellen aus der fertigen
  // Antwort des Servers und bauen das HTML; table.css liefert das Aussehen.
  async _drawTable(result) {
    let runtime;
    try {
      runtime = await runtimeFor({
        timezone: result.env?.timezone || 'UTC',
        language: this._hass.locale?.language || this._hass.language || 'en',
        dark: Boolean(this._hass.themes?.darkMode),
        numberFormat: numberLocale(this._hass),
        dateFormat: dateTimeLocale(this._hass),
      });
    } catch (err) {
      err.script = true;
      throw err;
    }
    const {TableTileRender} = runtime.tables;
    const table = await TableTileRender.compute(result.table.columns, result.table.rows, {
      periodYear: result.table.period_year ?? null, queryTable: async () => result.query,
    });
    if (!this.isConnected) return;
    if (table.empty) { this._showNote('noVisible'); return; }
    if (this._els.tableCss.textContent !== runtime.tableCss) this._els.tableCss.textContent = runtime.tableCss;
    this._els.note.hidden = true;
    this._els.chart.hidden = true;
    this._els.chart.removeAttribute('aria-label');
    this._els.legend.hidden = true;
    this._els.table.hidden = false;
    this._els.table.style.maxHeight = this._explicitHeight ? `${Math.max(120, Number(this._config.height) || 260)}px` : '';
    this._els.table.innerHTML = TableTileRender.buildHtml({...table, style: result.table.style || {}});
    TableTileRender.afterInsert(this._els.table);
    this._focusableTips();
    this._applyAction();
    this._shown = true;
  }

  // Dashboard-Baustein (Roadmap 1.48): die App liefert die Zahlen des Dashboards, gezeichnet wird mit derselben
  // Datei (element-table-render.js) wie im Dashboard der App.
  async _drawElement(result) {
    let runtime;
    try {
      runtime = await runtimeFor({
        timezone: result.env?.timezone || 'UTC',
        language: this._hass.locale?.language || this._hass.language || 'en',
        dark: Boolean(this._hass.themes?.darkMode),
        numberFormat: numberLocale(this._hass),
        dateFormat: dateTimeLocale(this._hass),
      });
    } catch (err) {
      err.script = true;
      throw err;
    }
    if (!this.isConnected) return;
    if (result.kind === 'chart') { this._drawElementChart(result, runtime); return; }
    if (result.kind === 'kpi') { this._drawElementKpi(result, runtime); return; }
    // Die Farben der Matrix sind CSS-Ausdrücke: sie stehen in style="…" und lösen sich im Thema von Home Assistant auf.
    const colors = {good: 'var(--success-color, #43a047)', bad: 'var(--error-color, #db4437)', base: 'var(--secondary-background-color, #f5f5f5)'};
    const draw = {
      'energie.zeitraeume': (R) => `<table class="dt wt-table">${R.energyComparison(result.table, this._config.diff !== false)}</table>`,
      'wetter.zeitraeume': (R) => `<table class="dt wt-table">${R.weatherComparison(result.table, result.group || 'basis', this._config.diff !== false)}</table>`,
      'energie.matrix': (R) => `<table class="dt wt-tm">${R.energyMatrix(result.months, result.months.roles[0], {colors, href: () => ''})}</table>`,
      'energie.kenntage': (R) => R.energyKenntageBlock(result.kenntage, result.ytd),
      'energie.veraenderungen': (R) => R.energyChangesBlock(result.changes),
    }[result.renderer];
    if (!draw) { this._showNote('elementsOutdated'); return; }
    if (this._els.tableCss.textContent !== runtime.tableCss) this._els.tableCss.textContent = runtime.tableCss;
    this._els.note.hidden = true;
    this._els.chart.hidden = true;
    this._els.chart.removeAttribute('aria-label');
    this._els.legend.hidden = true;
    this._els.table.hidden = false;
    this._els.table.style.maxHeight = this._explicitHeight ? `${Math.max(120, Number(this._config.height) || 260)}px` : '';
    this._els.table.innerHTML = draw(runtime.ElementTableRender);
    this._focusableTips();
    this._applyAction();
    this._shown = true;
  }

  // Kennzahlen-Baustein (Roadmap 1.48, P3): Kacheln mit Wert, Vorperiode und Verlauf.
  _drawElementKpi(result, runtime) {
    const R = runtime.ElementKpiRender;
    const html = {
      'energie.kennzahlen': () => R.energyKpis(result.items, {compareLabel: result.compare_label}),
      'wetter.kennzahlen': () => R.weatherKpis(result.tiles),
      'energie.rekorde': () => R.energyRecords(result),
      'energie.speicher': () => R.energyStorage(result),
    }[result.renderer];
    if (!html) { this._showNote('elementsOutdated'); return; }
    this._els.note.hidden = true;
    this._els.chart.hidden = true;
    this._els.chart.removeAttribute('aria-label');
    this._els.legend.hidden = true;
    this._els.table.hidden = false;
    this._els.table.style.maxHeight = this._explicitHeight ? `${Math.max(120, Number(this._config.height) || 260)}px` : '';
    this._els.table.innerHTML = html();
    this._focusableTips();
    this._applyAction();
    this._shown = true;
  }

  // Diagramm-Baustein: die App liefert die Zahlen, element-chart-render.js die ECharts-Optionen (dieselben wie im Dashboard).
  _drawElementChart(result, runtime) {
    const make = {
      'energie.monatsvergleich': (R, colors, extra) => R.energyMonthly(result.months, result.months.roles[0], {colors, ...extra}),
      'wetter.monatsvergleich': (R, colors, extra) => R.weatherMonthly(result.monthly, {colors, ...extra}),
      'wetter.matrix': (R, colors, extra) => R.weatherMatrix(result.matrix, {colors, ...extra}),
      'energie.anteile': (R, colors, extra, palette) => R.energyShares(result.items, {colorAt: (index) => palette[index % palette.length], surface: colors.surface}),
      'energie.heatmap': (R, colors, extra) => (result.heatmap.rows?.length
        ? R.energyHeatmap(result.heatmap, {colors: {ink: colors.ink, accent: colors.cur, surfaceAlt: vars['--surface-alt'], surface: colors.surface, mono: vars['--font-mono']}, font: extra.font})
        : null),
    }[result.renderer];
    if (!make) { this._showNote('elementsOutdated'); return; }
    const vars = this._themeVars();
    runtime.setVars(vars);
    const palette = this._hass.themes?.darkMode ? PALETTES.dark : PALETTES.light;
    // ECharts versteht kein color-mix(): die Töne der Sonnenklassen werden hier gemischt.
    const mix = (a, b, share) => {
      const parse = (value) => {
        const hex = /^#([0-9a-f]{6})$/i.exec(String(value).trim());
        if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
        const rgb = /rgba?\(([^)]+)\)/.exec(String(value));
        return rgb ? rgb[1].split(',').slice(0, 3).map((n) => Number(n)) : [255, 255, 255];
      };
      const [x, y] = [parse(a), parse(b)];
      return `rgb(${x.map((v, i) => Math.round(v * share + y[i] * (1 - share))).join(',')})`;
    };
    const colors = {
      cur: palette[0], prev: palette[1], cold: palette[2], text: vars['--ink-faint'], faint: vars['--ink-faint'], grid: vars['--border'],
      ink: vars['--ink'], surface: vars['--surface'],
      sun: mix(palette[6], vars['--surface'], 0.7), sunSoft: mix(palette[6], vars['--surface'], 0.3), overcast: mix(vars['--ink-faint'], vars['--surface'], 0.4),
    };
    this._els.note.hidden = true;
    this._els.table.hidden = true;
    this._els.legend.hidden = true;
    this._els.chart.hidden = false;
    this._openChart(runtime, runtime.ElementChartRender);
    this._dropDonutHandlers();
    const option = make(runtime.ElementChartRender, colors, {band: this._config.band !== false, narrow: this._els.chart.clientWidth < 520}, palette);
    if (!option) { this._showNote('noData'); return; }
    this._chart.setOption(option, true);
    // Wie bei den Charts „Diagramm …“: ohne eigenen Titel hatte das Bild sonst einen leeren Namen.
    this._els.chart.setAttribute('aria-label', text(this._hass, 'chartLabel', {title: this._config.title || result.title || result.name || ''}));
    this._applyAction();
    this._chart.resize();
    this._shown = true;
  }

  // Die Farben, die die Zeichenregeln aus dem CSS der App lesen, aus dem Thema von Home Assistant.
  _themeVars() {
    const css = getComputedStyle(this);
    const get = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
    return {
      '--border': get('--divider-color', '#e0e0e0'),
      '--ink-faint': get('--secondary-text-color', '#727272'),
      '--ink': get('--primary-text-color', '#212121'),
      '--ink-muted': get('--primary-text-color', '#212121'),
      '--surface-alt': get('--secondary-background-color', '#f5f5f5'),
      '--surface': get('--card-background-color', '#ffffff'),
      '--font-display': get('--ha-font-family-body', 'Roboto, sans-serif'),
      '--font-mono': get('--ha-font-family-body', 'Roboto, sans-serif'),
    };
  }
}

// --- Editor ----------------------------------------------------------------------------

// Wie die Karte den Zeitraum wechselt, als Wert des Feldes; follow_energy_date ist die frühere Schreibweise.
const navigationOf = (config) => {
  if (['energy', 'arrows'].includes(config?.navigation)) return config.navigation;
  return !config?.navigation && config?.follow_energy_date ? 'energy' : 'off';
};

class ZeitarchivCardEditor extends HTMLElement {
  constructor() {
    super();
    this._config = {};
    this._hass = null;
    this._items = null;
    this._tables = [];
    this._elements = null;
    this._entities = null;
    this._source = 'chart';
    this._error = null;
    this._failed = new Set();
    this._form = null;
  }

  setConfig(config) {
    this._config = config || {};
    const pickedEntities = Array.isArray(this._config.entities) && this._config.entities.length;
    if (pickedEntities) this._source = 'entities';
    else if (this._config.element) this._source = 'element';
    else if (this._config.table_id && !this._config.chart_id) this._source = 'table';
    else if (this._config.chart_id) this._source = 'chart';
    this._render();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (this._form) this._form.hass = hass;
    if (first) this._load();
  }

  _failure(err) {
    return err && err.code && TEXTS.en[err.code] ? text(this._hass, err.code) : text(this._hass, 'unknown');
  }

  async _load() {
    try {
      const listed = await this._hass.callWS({type: 'zeitarchiv/card/items'});
      this._items = listed.items || [];
      this._tables = listed.tables || [];
    } catch (err) {
      this._items = [];
      this._failed.add('items');
      this._error = this._failure(err);
    }
    this._render();
  }

  async _loadEntities() {
    if (this._entities) return;
    this._entities = [];
    try {
      this._entities = (await this._hass.callWS({type: 'zeitarchiv/card/entities'})).entities || [];
    } catch (err) {
      this._failed.add('entities');
      this._error = this._failure(err);
    }
    this._render();
  }

  async _loadElements() {
    if (this._elements) return;
    this._elements = [];
    try {
      this._elements = (await this._hass.callWS({type: 'zeitarchiv/card/elements'})).elements || [];
    } catch (err) {
      this._failed.add('elements');
      this._error = this._failure(err);
    }
    this._render();
  }

  // Beim Wechsel der Quelle gilt eine alte Fehlermeldung nicht mehr, und was nicht geladen werden konnte, wird neu
  // geholt. Nicht schon beim Zeichnen: bei einer nicht erreichbaren App fragte der Editor sonst ohne Pause.
  _retryFailed() {
    const failed = this._failed;
    this._failed = new Set();
    this._error = null;
    if (failed.has('entities')) this._entities = null;
    if (failed.has('elements')) this._elements = null;
    if (failed.has('items')) this._load();
  }

  // Ob "Stil" (gestapelt, Prozent) bei den gewählten Entitäten etwas bewirkt: mindestens zwei Balken-Serien (Zähler und
  // Schalter), und nicht nur Schalter und Zustände (das ist ein Zeitstrahl). Solange die Liste der Entitäten fehlt oder eine
  // gewählte Entität nicht darin steht, bleibt das Feld sichtbar.
  _stackable() {
    const types = new Map((this._entities || []).map((entity) => [entity.entity_id, entity.aggregation_type]));
    const picked = this._config.entities || [];
    if (!types.size || picked.some((id) => !types.has(id))) return true;
    const kinds = picked.map((id) => types.get(id));
    if (kinds.every((kind) => kind === 'switch' || kind === 'state')) return false;
    return kinds.filter((kind) => kind === 'counter' || kind === 'switch').length >= 2;
  }

  _schema() {
    const label = (key) => text(this._hass, key);
    // Die Wetter-Bausteine nennen Max und Min „Temperatur Max/Min“ (nur Deutsch und Englisch); die Legende der Charts
    // heißt dieselben Schlüssel schlicht „Max/Min“. Andere Sprachen behalten den kurzen Text für beide.
    const metricLabel = (value) => {
      const own = TEXTS[pickLang(this._hass?.locale?.language || this._hass?.language, Object.keys(TEXTS))]?.[`weather_metric_${value}`];
      return own ?? label(`metric_${value}`);
    };
    const chartOptions = (this._items || []).map((item) => ({
      value: String(item.id),
      label: item.supported ? item.name : `${item.name} (${label('notSupportedShort')})`,
    }));
    const select = (name, options) => ({name, selector: {select: {mode: 'dropdown', options}}});
    // Zeitraum wechseln: für alle Quellen dasselbe Feld; der Schlüssel nur dort, wo er etwas bewirkt.
    const navigation = [select('navigation', ['off', 'energy', 'arrows'].map((value) => ({value, label: label(`navigation_${value}`)}))),
      ...(navigationOf(this._config) === 'energy' ? [{name: 'collection_key', selector: {text: {}}}] : [])];
    const tableOptions = this._tables.map((item) => ({value: String(item.id), label: item.name}));
    const schema = [select('source', [
      {value: 'chart', label: label('sourceChart')}, {value: 'table', label: label('sourceTable')},
      {value: 'element', label: label('sourceElement')}, {value: 'entities', label: label('sourceEntities')},
    ])];
    if (this._source === 'entities') {
      schema.push(
        // Die gewählten Entitäten gehören immer in die Liste: beim Wiederöffnen ist die Liste des Servers noch
        // nicht da, und der Picker meldete sie sonst als "Unbekannte Entität".
        {name: 'entities', required: true, selector: {entity: {multiple: true, include_entities: [...new Set([
          ...(this._config.entities || []), ...(this._entities || []).map((e) => e.entity_id)])]}}},
        select('period', PERIODS.map((value) => ({value, label: label(`period_${value}`)}))),
        ...navigation,
        // Stapeln und Prozent gibt es nur, wo es Balken zu stapeln gibt (draw(): stackedActive); sonst bleibt der Wert in der YAML,
        // das Feld fehlt im Formular.
        ...(this._stackable() ? [select('style', ['auto', 'stacked', 'percent'].map((value) => ({value, label: label(`style_${value}`)})))] : []),
      );
    } else if (this._source === 'element') {
      // Die gewählte Fassung gehört immer in die Liste, auch solange die der App noch lädt.
      const listed = this._elements || [];
      const current = this._config.element;
      const options = listed.map((item) => ({value: item.key, label: item.title}));
      if (current && !listed.some((item) => item.key === current)) options.push({value: current, label: current});
      schema.push({...select('element', options), required: true});
      const chosen = listed.find((item) => item.key === current);
      if (chosen && chosen.roles && chosen.roles.length) {
        schema.push(select('role', chosen.roles.map((value) => ({value, label: label(`role_${value}`)}))));
      }
      if (chosen && ((chosen.roles && chosen.roles.length) || chosen.year_limit)) {
        schema.push(select('years', ['5', '10', '0'].map((value) => ({value, label: label(`years_${value}`)}))));
      }
      if (chosen && chosen.modes) schema.push(select('mode', ['bis_jetzt', 'komplett'].map((value) => ({value, label: label(`mode_${value}`)}))));
      if (chosen && chosen.limit) schema.push({name: 'limit', selector: {number: {min: 1, max: 20, step: 1, mode: 'box'}}});
      if (chosen && chosen.metrics && chosen.metrics.length) {
        schema.push(select('metric', chosen.metrics.map((value) => ({value, label: metricLabel(value)}))));
      }
      if (chosen && /monatsvergleich$/.test(chosen.key)) schema.push({name: 'band', selector: {boolean: {}}});
      if (chosen && chosen.values && chosen.values.length) {
        schema.push({name: 'values', selector: {select: {multiple: true, mode: 'list', options: chosen.values.map((item) => ({value: item.key, label: item.label || label(`role_${item.key}`)}))}}});
      }
      if (chosen && ['energie.kennzahlen', 'energie.speicher'].includes(chosen.key)) schema.push({name: 'sparkline', selector: {boolean: {}}});
      if (chosen && chosen.sides && chosen.sides.length) {
        schema.push(select('side', chosen.sides.map((value) => ({value, label: label(`side_${value}`)}))));
      }
      if (chosen && chosen.ranges && chosen.ranges.length) {
        // Zeitraum, Versatz und die Datumsauswahl gehören zusammen und stehen in einem eigenen, offenen Abschnitt.
        schema.push({
          type: 'expandable', name: '', title: label('period_group'), expanded: true,
          schema: [
            select('period', chosen.ranges.map((value) => ({value, label: label(`period_${value}`)}))),
            {name: 'offset', selector: {number: {min: -60, max: 0, step: 1, mode: 'box'}}},
            ...navigation,
          ],
        });
      }
      if (chosen && chosen.groups && chosen.groups.length) {
        schema.push(select('group', chosen.groups.map((value) => ({value, label: label(`group_${value}`)}))));
      }
      if (chosen && chosen.columns && chosen.columns.length) {
        schema.push(
          {name: 'columns', selector: {select: {multiple: true, mode: 'list', options: chosen.columns.map((value) => ({value, label: label(`column_${value}`)}))}}},
          {name: 'vorjahr', selector: {boolean: {}}},
          {name: 'diff', selector: {boolean: {}}},
        );
      }
    } else if (this._source === 'table') {
      schema.push({...select('table_id', tableOptions), required: true}, ...navigation);
    } else {
      schema.push(
        {...select('chart_id', chartOptions), required: true},
        select('period', ['saved', ...PERIODS].map((value) => ({value, label: label(`period_${value}`)}))),
        ...navigation,
      );
    }
    if (this._source !== 'table' && this._source !== 'element') {
      schema.push({name: 'legend', selector: {boolean: {}}});
      // Stil und Kennzahlen der Legende mit Werten (Roadmap 1.49); leer = wie im Chart.
      if (this._config.legend !== false) {
        // Der Schalter bleibt sichtbar; Stil und Kennzahlen stehen eingeklappt, offen, sobald etwas gewählt ist.
        schema.push({
          type: 'expandable', name: '', title: label('legend_more'),
          expanded: Boolean(this._config.legend_style || this._config.legend_size || (this._config.legend_metrics || []).length),
          schema: [
            select('legend_style', ['chart', 'chips', 'table', 'off'].map((value) => ({value, label: label(`legendStyle_${value}`)}))),
            // Mit dem Stil "Aus" zeichnet die Karte keine Legende (_renderLegend): Größe und Kennzahlen hätten keine Wirkung. Ihre Werte
            // bleiben in der YAML stehen (_changed lässt sie unberührt) und gelten wieder, sobald ein anderer Stil gewählt ist.
            ...(this._config.legend_style === 'off' ? [] : [
              select('legend_size', ['chart', 'normal', 'small'].map((value) => ({value, label: label(`legendSize_${value}`)}))),
              {name: 'legend_metrics', selector: {select: {multiple: true, mode: 'list', options: LEGEND_KEYS.map((value) => ({value, label: label(`metric_${value}`)}))}}},
            ]),
          ],
        });
      }
    }
    // Der Titel bleibt sichtbar; Aktualisierung, Höhe und Tippen sind selten nötig und stehen eingeklappt.
    schema.push(
      {name: 'title', selector: {text: {}}},
      {
        type: 'expandable', name: '', title: label('moreSettings'),
        schema: [
          {name: 'refresh', selector: {number: {min: 15, max: 3600, step: 15, mode: 'box', unit_of_measurement: 's'}}},
          {name: 'height', selector: {number: {min: 120, max: 800, step: 10, mode: 'box', unit_of_measurement: 'px'}}},
          {name: 'tap_action', selector: {ui_action: {default_action: 'none'}}},
        ],
      },
    );
    return schema;
  }

  _data() {
    const data = {...this._config, source: this._source};
    if (data.chart_id != null) data.chart_id = String(data.chart_id);
    if (data.table_id != null) data.table_id = String(data.table_id);
    if (this._source === 'entities') {
      data.period = data.period || 'month';
      data.style = data.style || 'auto';
    } else if (this._source === 'chart') {
      data.period = data.period || 'saved';
    }
    data.navigation = navigationOf(data);
    data.legend = data.legend !== false;
    data.legend_style = data.legend_style || 'chart';
    data.legend_size = data.legend_size || 'chart';
    data.legend_metrics = Array.isArray(data.legend_metrics) ? data.legend_metrics : [];
    if (this._source === 'element') {
      const chosen = (this._elements || []).find((item) => item.key === data.element);
      data.columns = Array.isArray(data.columns) && data.columns.length ? data.columns : (chosen?.columns || []);
      data.vorjahr = data.vorjahr !== false;
      data.diff = data.diff !== false;
      if (chosen?.groups?.length) data.group = data.group || chosen.groups[0];
      if (chosen?.metrics?.length) data.metric = data.metric || chosen.metrics[0];
      if (chosen?.values?.length) {
        data.values = Array.isArray(data.values) && data.values.length ? data.values : chosen.values.filter((item) => item.default).map((item) => item.key);
        if (chosen.key === 'energie.kennzahlen') data.sparkline = data.sparkline !== false;
      }
      if (chosen?.key === 'energie.speicher') data.sparkline = data.sparkline !== false;
      if (chosen?.sides?.length) data.side = data.side || chosen.sides[0];
      if (chosen?.ranges?.length) {
        data.period = chosen.ranges.includes(data.period) ? data.period : (chosen.ranges.includes('month') ? 'month' : chosen.ranges[0]);
        data.offset = Number(data.offset) || 0;
      }
      if (chosen && /monatsvergleich$/.test(chosen.key)) data.band = data.band !== false;
      if (chosen?.roles?.length) data.role = data.role || chosen.roles[0];
      if (chosen?.roles?.length || chosen?.year_limit) data.years = String(data.years ?? 10);
      if (chosen?.modes) data.mode = data.mode === 'komplett' ? 'komplett' : 'bis_jetzt';
      if (chosen?.limit) data.limit = Number(data.limit) || 8;
    }
    return data;
  }

  _changed(value) {
    const next = {...value};
    const source = next.source || this._source;
    delete next.source;
    if (source !== this._source) {
      this._source = source;
      this._retryFailed();
      delete next.chart_id; delete next.table_id; delete next.entities; delete next.period; delete next.style; delete next.legend;
      delete next.legend_style; delete next.legend_size; delete next.legend_metrics;
      delete next.element; delete next.columns; delete next.vorjahr; delete next.diff; delete next.role; delete next.years; delete next.group; delete next.metric; delete next.band; delete next.side; delete next.offset; delete next.navigation; delete next.collection_key; delete next.values; delete next.sparkline; delete next.mode; delete next.limit;
      if (source === 'entities') this._loadEntities();
      if (source === 'element') this._loadElements();
    }
    for (const key of ['chart_id', 'table_id']) {
      if (next[key] !== undefined && next[key] !== '') next[key] = Number(next[key]);
      else delete next[key];
    }
    if (!next.title) delete next.title;
    if (!next.tap_action || !next.tap_action.action || next.tap_action.action === 'none') delete next.tap_action;
    if (this._source !== 'entities') for (const key of ['entities', 'style']) delete next[key];
    if (this._source === 'table' || next.period === 'saved') delete next.period;
    if (next.legend !== false) delete next.legend;
    // Vorgaben nicht in die YAML schreiben: "wie im Chart" ist kein Stil und keine Auswahl.
    if (!['chips', 'table', 'off'].includes(next.legend_style) || next.legend === false || ['table', 'element'].includes(this._source)) delete next.legend_style;
    if (!['normal', 'small'].includes(next.legend_size) || next.legend === false || ['table', 'element'].includes(this._source)) delete next.legend_size;
    if (!Array.isArray(next.legend_metrics) || !next.legend_metrics.length || next.legend === false || ['table', 'element'].includes(this._source)) delete next.legend_metrics;
    if (this._source !== 'chart') delete next.chart_id;
    if (this._source !== 'table') delete next.table_id;
    if (this._source !== 'element') for (const key of ['element', 'columns', 'vorjahr', 'diff', 'role', 'years', 'group', 'metric', 'band', 'side', 'offset', 'values', 'sparkline', 'mode', 'limit']) delete next[key];
    else {
      // Vorgaben nicht in die YAML schreiben: alle Spalten, mit Vorjahr, mit Differenz.
      const all = (this._elements || []).find((item) => item.key === next.element)?.columns || [];
      if (!Array.isArray(next.columns) || !next.columns.length || (next.columns.length === all.length && all.every((c) => next.columns.includes(c)))) delete next.columns;
      if (next.vorjahr !== false) delete next.vorjahr;
      if (next.diff !== false) delete next.diff;
      // Fehlt die Elementliste noch (nicht geladen oder fehlgeschlagen) oder kennt sie das Element nicht, bleiben die Optionen
      // stehen: ohne Katalog wüsste die Bereinigung nicht, was Vorgabe ist, und würde Zeitraum, Rolle, Werte u. a. löschen.
      const known = (this._elements || []).some((item) => item.key === next.element);
      if (next.years !== undefined && next.years !== '') next.years = Number(next.years); else delete next.years;
      if (known) {
        const chosenRoles = (this._elements || []).find((item) => item.key === next.element)?.roles || [];
        if (!chosenRoles.length || next.role === chosenRoles[0]) delete next.role;
        const chosenForYears = (this._elements || []).find((item) => item.key === next.element);
        if (!(chosenRoles.length || chosenForYears?.year_limit) || next.years === 10) delete next.years;
        if (!chosenForYears?.modes || next.mode !== 'komplett') delete next.mode;
        if (!chosenForYears?.limit || Number(next.limit) === 8 || !Number(next.limit)) delete next.limit; else next.limit = Math.max(1, Math.min(20, Math.round(Number(next.limit))));
        const chosenGroups = (this._elements || []).find((item) => item.key === next.element)?.groups || [];
        if (!chosenGroups.length || next.group === chosenGroups[0]) delete next.group;
        const chosenMetrics = (this._elements || []).find((item) => item.key === next.element)?.metrics || [];
        if (!chosenMetrics.length || next.metric === chosenMetrics[0]) delete next.metric;
        if (next.band !== false) delete next.band;
        const chosenElement = (this._elements || []).find((item) => item.key === next.element);
        const allValues = (chosenElement?.values || []).map((item) => item.key);
        // Die Vorgabe ("default" in der Liste der App) steht nicht in der YAML.
        const defaultValues = (chosenElement?.values || []).filter((item) => item.default).map((item) => item.key);
        const everything = defaultValues.length > 0 && Array.isArray(next.values) && next.values.length === defaultValues.length && defaultValues.every((key) => next.values.includes(key));
        if (!Array.isArray(next.values) || !next.values.length || everything) delete next.values;
        if ((!allValues.length && chosenElement?.key !== 'energie.speicher') || next.sparkline !== false) delete next.sparkline;
        if (!chosenElement?.sides?.length || next.side === chosenElement.sides[0]) delete next.side;
        if (!chosenElement?.ranges?.length) { delete next.period; delete next.offset; delete next.navigation; }
        else {
          if (next.period === (chosenElement.ranges.includes('month') ? 'month' : chosenElement.ranges[0])) delete next.period;
          if (!Number(next.offset)) delete next.offset; else next.offset = Math.max(-60, Math.min(0, Math.round(Number(next.offset))));
        }
      }
    }
    // Die frühere Schreibweise der Bausteine (follow_energy_date) geht beim Speichern in navigation auf.
    delete next.follow_energy_date;
    if (!['energy', 'arrows'].includes(next.navigation)) delete next.navigation;
    next.collection_key = String(next.collection_key || '').trim();
    if (!next.collection_key || next.navigation !== 'energy') delete next.collection_key;
    this._config = {...next, type: 'custom:zeitarchiv-card'};
    this.dispatchEvent(new CustomEvent('config-changed', {detail: {config: this._config}, bubbles: true, composed: true}));
    this._render();
  }

  // Felder eines Dashboard-Bausteins heißen im Schema kurz (columns, vorjahr, …); ihre Texte tragen das Vorwort element_.
  _fieldLabel(schema) {
    const name = schema.name;
    if (!name) return undefined;
    if (name === 'title' && (this._source === 'element' || this._source === 'table')) return text(this._hass, `title_${this._source}`);
    if (this._source === 'element') {
      if (ELEMENT_FIELDS.has(name)) return text(this._hass, `element_${name}`);
    }
    return text(this._hass, name);
  }

  // Kurzer Hinweis unter einem Feld; nur dort, wo die Bezeichnung allein nicht sagt, was passiert.
  _fieldHelp(schema) {
    if (schema.name === 'element' && this._config?.element) {
      const key = `desc_${this._config.element}`;
      const described = text(this._hass, key);
      return described === key ? undefined : described;
    }
    const common = {refresh: 'help_refresh', height: 'help_height', navigation: `help_navigation_${navigationOf(this._config)}`, collection_key: 'help_collection_key'}[schema.name];
    if (common) return text(this._hass, common);
    if (this._source !== 'element') return undefined;
    const key = {vorjahr: 'help_vorjahr', diff: 'help_diff', offset: 'help_offset'}[schema.name];
    return key ? text(this._hass, key) : undefined;
  }

  _render() {
    if (!this._hass) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.computeLabel = (schema) => this._fieldLabel(schema);
      this._form.computeHelper = (schema) => this._fieldHelp(schema);
      this._form.addEventListener('value-changed', (event) => this._changed(event.detail.value));
      this._hint = document.createElement('div');
      this._hint.style.cssText = 'color: var(--secondary-text-color); font-size: 13px; padding: 4px 0 8px;';
      this.replaceChildren(this._form, this._hint);
    }
    if (this._source === 'entities' && !this._entities) this._loadEntities();
    if (this._source === 'element' && !this._elements) this._loadElements();
    this._form.hass = this._hass;
    this._form.schema = this._schema();
    this._form.data = this._data();
    this._form.error = this._error ? {base: this._error} : undefined;
    const hint = this._hintKey();
    this._hint.textContent = hint ? text(this._hass, hint) : '';
    this._hint.hidden = !hint;
  }

  // Der Administrator baut das Dashboard und sieht alles; was andere Benutzer sehen, zeigt dieser Hinweis.
  _hintKey() {
    const config = this._config || {};
    if (this._source === 'entities') return config.entities?.length ? 'entitiesAdminOnly' : null;
    if (this._source === 'element') return config.element ? 'elementAdminOnly' : null;
    const [list, id] = this._source === 'table' ? [this._tables, config.table_id] : [this._items, config.chart_id];
    const item = id != null ? (list || []).find((entry) => String(entry.id) === String(id)) : null;
    return item && item.shared === false ? 'notShared' : null;
  }
}

// Home Assistant 2026.10 lädt Module aus add_extra_js_url parallel zur App. Läuft ein kleines Modul vor
// dem Polyfill für getrennte Registries, trägt es seine Elemente in die native Registry ein; danach findet
// customElements.get() sie nicht mehr, und die Karte endet mit "Custom element not found"
// (home-assistant/frontend#53890, behoben ab 2026.11). Darum nach dem Start der App prüfen und
// fehlende Elemente noch einmal eintragen; ab 2026.11 findet das nichts mehr zu tun.
const defineElement = (tag, Base) => {
  if (customElements.get(tag)) return;
  try {
    customElements.define(tag, Base);
  } catch {
    // Dieselbe Klasse darf in derselben Registry nur einmal definiert werden: Unterklasse.
    customElements.define(tag, class extends Base {});
  }
};
const whenAppReady = (register, tries = 0) => {
  if (customElements.get('home-assistant')) register();
  else if (tries < 600) setTimeout(() => whenAppReady(register, tries + 1), 100);
};

const registerCard = () => {
  defineElement('zeitarchiv-card', ZeitarchivCard);
  defineElement('zeitarchiv-card-editor', ZeitarchivCardEditor);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((card) => card.type === 'zeitarchiv-card')) {
    window.customCards.push({
      type: 'zeitarchiv-card',
      name: 'Zeitarchiv',
      // Erst beim Lesen übersetzt: das Modul läuft oft, bevor Home Assistant die Sprache am Dokument setzt.
      get description() { return text({locale: {language: document.documentElement.lang || 'en'}}, 'description'); },
      preview: true,
    });
  }
};
registerCard();
whenAppReady(registerCard);
