// Chart-Darstellung der Dashboard-Kacheln, getrennt von der Kachel im DOM.
// Aus dashboard-tiles.js herausgelöst, damit dieselbe Darstellung ohne die
// Kachel-Hülle (Drag&Drop, Legende, Größenwahl, Auto-Refresh) auch anderswo
// laufen kann, etwa in einer Lovelace-Karte. Die Aufteilung:
//   readSpec(ds)            Einstellungen aus einem data-*-artigen Objekt (reine Daten)
//   fetchChartData(spec, …) lädt die Reihen über /api/query-multi
//   prepareSeries / viewTypeFor   Auswahl der darstellbaren Serien und Ansicht
//   draw(chart, ctx)        baut die ECharts-Optionen und setzt sie
// Nichts davon liest oder verändert DOM außer dem übergebenen ECharts-Objekt.
(() => {
  // Dieselbe feste Farbpalette wie chart_editor.html — Kacheln und die volle
  // Chart-Seite sollen dieselbe Entität farblich konsistent zeigen.
  const PALETTE = Array.from({length: 8}, (_, i) =>
    getComputedStyle(document.documentElement).getPropertyValue(`--chart-${i + 1}`).trim()
  );
  const UI_FONT_SCALE = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--font-scale')
  ) || 1;
  const scaledFont = size => Math.round(size * UI_FONT_SCALE * 10) / 10;
  // Wortgleich mit withOpacity() in chart_editor.js (Begründung dort: der
  // Tooltip-Marker ignoriert itemStyle.opacity).
  const withOpacity = (hex, opacity) => {
    const n = parseInt(hex.replace('#', ''), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${opacity})`;
  };
  const MONTH_LABELS = () => [t('Jan'), t('Feb'), t('Mär'), t('Apr'), t('Mai'), t('Jun'), t('Jul'), t('Aug'), t('Sep'), t('Okt'), t('Nov'), t('Dez')];
  // Kalendermonats-Buckets und Laufsumme — wortgleich mit monthlyBuckets()/
  // cumulate() in chart_editor.js (Begründungen dort).
  function monthlyBuckets(points, aggregationType) {
    const groups = Array.from({length: 12}, () => []);
    (points || []).forEach(point => {
      if (!Number.isFinite(point.value)) return;
      groups[window.ServerTime.parts(point.ts).month - 1].push(point.value);  // Kalendermonat des Servers, nicht des Browsers
    });
    return groups.map(values => {
      if (!values.length) return null;
      const sum = values.reduce((total, v) => total + v, 0);
      return aggregationType === 'standard' ? sum / values.length : sum;
    });
  }
  function cumulate(values) {
    let lastReal = -1;
    values.forEach((v, i) => { if (v != null) lastReal = i; });
    let sum = 0;
    return values.map((v, i) => {
      if (i > lastReal) return null;
      if (v != null) sum += v;
      return sum;
    });
  }

  // Vergleich, der mit dem Chart gespeichert ist (saved_charts.compare_settings,
  // data-compare-settings) — dieselben Regeln wie chart_editor.js: kein
  // Vergleich bei Zeitstrahl, Donut oder Auflösung "Voll" (gestapelte Balken
  // bekommen einen eigenen Vergleichsstapel), "Langzeit" nur bei Jahr/kalendarisch/genau
  // einer Entität, sonst wie im Editor "Vorjahr" (load()); "Vorjahr" mit
  // Laufsumme oder Soll zeichnet Monats-Balkenpaare (yearsCompareActive).
  const COMPARE_YEAR_RANGES = ['hour', 'day', 'week', 'month'];
  function tileCompare({compareSettings, range, continuous, entityIds, chartType, resolutionPreset, stacked}) {
    let settings = {};
    try { settings = JSON.parse(compareSettings || '{}') || {}; } catch (e) { settings = {}; }
    if (!settings.compare || ['timeline', 'donut', 'shares', 'changes', 'heatmap'].includes(chartType) || resolutionPreset === 'full') return null;
    let mode = settings.mode || 'previous';
    const longterm = mode === 'longterm' && range === 'year' && !continuous && entityIds.length === 1;
    if (mode === 'longterm' && !longterm) mode = 'previous';
    if (mode === 'year' && !COMPARE_YEAR_RANGES.includes(range)) mode = 'previous';
    const target = settings.target && entityIds.includes(settings.target) ? settings.target : '';
    const cumsum = !!settings.cumsum;
    return {
      mode, longterm, target, cumsum,
      years: settings.years ?? 5,
      average: settings.average ?? true,
      yearsCompare: mode === 'previous' && range === 'year' && (cumsum || !!target),
    };
  }

  // Durchschnitt der gezeichneten Werte, oder null wenn es keine gibt.
  // Wortgleich mit averageOf() in entity_detail.js/chart_editor.js — selbst
  // gerechnet statt über ECharts' eigenen Durchschnitts-Typ für markLine,
  // damit der Wert nicht davon abhängt, welche Punkte die Serie gerade führt.
  const averageOf = values => {
    const zahlen = values.filter(Number.isFinite);
    return zahlen.length ? zahlen.reduce((summe, v) => summe + v, 0) / zahlen.length : null;
  };
  // Gleitender Durchschnitt — wortgleich mit movingAverageWindow()/
  // movingAverage() in chart_editor.js (siehe dortiger Kommentar zur
  // Fensterbreite als Anteil statt fester Tageszahl).
  const movingAverageWindow = pointCount => Math.min(60, Math.max(3, Math.round(pointCount / 12)));
  const movingAverage = (points, windowPoints) => points.map((p, i) => {
    const start = Math.max(0, i - Math.floor(windowPoints / 2));
    const end = Math.min(points.length, i + Math.ceil(windowPoints / 2));
    const slice = points.slice(start, end).map(q => q.value).filter(Number.isFinite);
    return {ts: p.ts, value: slice.length ? slice.reduce((s, v) => s + v, 0) / slice.length : null};
  });
  const RESOLUTION_SECONDS = {
    hour: {medium: 5 * 60, coarse: 15 * 60},
    day: {medium: 30 * 60, coarse: 60 * 60},
    week: {medium: 6 * 60 * 60, coarse: 24 * 60 * 60},
    month: {medium: 24 * 60 * 60, coarse: 7 * 24 * 60 * 60},
    year: {medium: 30 * 24 * 60 * 60, coarse: 90 * 24 * 60 * 60},
    decade: {medium: 365 * 24 * 60 * 60, coarse: 2 * 365 * 24 * 60 * 60},
  };
  // Ab einem Tag zählt der Kalender statt fester Sekunden: 30-Tage-Abschnitte legten Februar und März in einen Balken,
  // 24-Stunden-Abschnitte bei der Zeitumstellung zwei Tage. RESOLUTION_SECONDS gibt dort nur noch die ungefähre Breite an.
  // Gleiche Tabelle in chart_editor.js.
  const CALENDAR_STEPS = {
    week: {coarse: {days: 1}},
    month: {medium: {days: 1}, coarse: {days: 7}},
    year: {medium: {months: 1}, coarse: {months: 3}},
    decade: {medium: {months: 12}, coarse: {months: 24}},
  };

  // Zeitabschnitt eines Balkens für ChartAreas.barLayout(). Gleiche Funktion in chart_editor.js.
  function barResolution(range, preset, aggregationType) {
    const auto = {
      hour: {seconds: aggregationType === 'counter' ? 300 : 60}, day: {seconds: 3600},
      week: {days: 1}, month: {days: 1}, year: {months: 1}, decade: {months: 12},
    }[range];
    const seconds = (RESOLUTION_SECONDS[range] || {})[preset];
    const chosen = (CALENDAR_STEPS[range] || {})[preset] || {seconds};
    const length = step => step.seconds || (step.days || step.months * 30) * 86400;
    return seconds && length(chosen) > length(auto) ? {step: chosen, preset} : {step: auto, preset: 'auto'};
  }

  // ECharts stapelt auf einer Zeit-Achse nach INDEX in den Daten, nicht nach
  // Zeitstempel (nachgemessen mit ECharts 5.6: Serie B mit Beginn im April
  // landete auf Serie A vom Januar). Der Server liefert Buckets aber erst ab
  // dem ersten vorhandenen Wert — beginnen gestapelte Serien in
  // verschiedenen Perioden, rutscht die spätere nach links. Deshalb werden
  // alle Serien eines Stapels vor dem Zeichnen auf die Vereinigung ihrer
  // Zeitstempel gebracht; fehlende Stellen bekommen einen null-Wert (kein
  // Balken, keine erfundene "0"). Tooltips lassen null-Zeilen weg.
  // Gleiche Funktion in chart_editor.js.
  function padStackedSeries(seriesList) {
    const groups = new Map();
    seriesList.forEach(s => {
      if (!s.stack) return;
      if (!groups.has(s.stack)) groups.set(s.stack, []);
      groups.get(s.stack).push(s);
    });
    groups.forEach(list => {
      if (list.length < 2) return;
      const xs = new Set();
      list.forEach(s => s.data.forEach(p => xs.add(p[0])));
      const sorted = [...xs].sort((a, b) => a - b);
      list.forEach(s => {
        if (s.data.length === sorted.length) return;
        const byX = new Map(s.data.map(p => [p[0], p]));
        s.data = sorted.map(x => byX.get(x) || [x, null]);
      });
    });
  }

  // Ein rollierendes Fenster beginnt nicht an einer Tagesgrenze (z. B. 14:39).
  // Stunden- und Tagesbuckets, die daran hingen, lägen neben den Achsen-Ticks
  // (lokale Mitternacht). Deshalb auf die lokale Mitternacht abrunden, sofern
  // die Bucket-Breite den Tag teilt; "full" bleibt am Fensteranfang, damit alle
  // Punkte in Bucket 0 fallen. Gleiche Funktion in chart_editor.js.
  function bucketAnchor(windowStart, seconds, preset) {
    if (preset === 'full' || seconds < 3600 || 86400 % seconds !== 0) return windowStart;
    const midnight = new Date(windowStart * 1000);
    midnight.setHours(0, 0, 0, 0);
    return midnight.getTime() / 1000;
  }

  // Beginnt ein rollierendes Fenster mitten im Tag, liegt der erste Bucket
  // (Mitternacht) vor dem Achsenanfang: der Balken ragt über die y-Achse und
  // verdeckt deren Beschriftung. Die Achse beginnt dann eine halbe
  // Bucket-Breite vor dem ersten Balken, sodass er ganz im Diagramm liegt.
  // Gleiche Funktion in chart_editor.js.
  function axisMinForBars(seriesList, windowStartMs) {
    if (windowStartMs == null) return undefined;
    let min = windowStartMs;
    seriesList.filter(s => s.type === 'bar' && s.data && s.data.length > 1).forEach(s => {
      const xs = s.data.map(p => p[0]).filter(Number.isFinite).sort((a, b) => a - b);
      if (xs.length < 2 || xs[0] >= windowStartMs) return;
      let step = Infinity;
      for (let i = 1; i < xs.length; i++) if (xs[i] > xs[i - 1]) step = Math.min(step, xs[i] - xs[i - 1]);
      if (Number.isFinite(step)) min = Math.min(min, xs[0] - step / 2);
    });
    return min;
  }

  function resamplePoints(points, range, preset, aggregationType, windowStart) {
    const seconds = RESOLUTION_SECONDS[range] && RESOLUTION_SECONDS[range][preset];
    if (!seconds || !points.length || windowStart == null) return points;
    const step = CALENDAR_STEPS[range] && CALENDAR_STEPS[range][preset];
    const anchor = step ? 0 : bucketAnchor(windowStart, seconds, preset);
    let span = [0, 0];  // letzter Kalenderabschnitt: die Punkte sind sortiert, das spart je Punkt eine Datumsrechnung
    const bucketStart = ts => {
      if (!step) return anchor + Math.floor((ts - anchor) / seconds) * seconds;
      if (ts < span[0] || ts >= span[1]) span = window.ServerTime.calendarSpan(ts, step, windowStart);
      return span[0];
    };
    const groups = new Map();
    points.forEach(point => {
      const bucket = bucketStart(point.ts);
      const values = groups.get(bucket) || [];
      if (Number.isFinite(point.value)) values.push(point.value);
      groups.set(bucket, values);
    });
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]).map(([bucket, values]) => ({
      ts: bucket,
      value: aggregationType === 'standard'
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : values.reduce((sum, value) => sum + value, 0),
    })).filter(point => Number.isFinite(point.value));
  }

  // Jede Datumsformatierung in dieser Datei läuft über Intl mit dieser einen Konstante;
  // das Format kommt aus der Einstellung (window.ZA_FORMAT, siehe i18n.js).
  const LOCALE = window.ZA_FORMAT;

  function fmtAxis(range, ts) {
    const d = new Date(ts * 1000);
    if (range === 'hour' || range === 'day') return d.toLocaleTimeString(LOCALE, window.ServerTime.withZone({hour: '2-digit', minute: '2-digit'}));
    if (range === 'week' || range === 'month') return d.toLocaleDateString(LOCALE, window.ServerTime.withZone({day: '2-digit', month: '2-digit'}));
    if (range === 'decade') return d.toLocaleDateString(LOCALE, window.ServerTime.withZone({year: 'numeric'}));
    return d.toLocaleDateString(LOCALE, window.ServerTime.withZone({month: 'short', year: 'numeric'}));
  }

  // Median-Abstand aufeinanderfolgender Zeitstempel — dieselbe Funktion wie in
  // chart_editor.html/entity_detail.html, hier für den Tooltip-Zeitstempel unten.
  function detectResolutionSeconds(points) {
    if (!points || points.length < 2) return null;
    const gaps = [];
    for (let i = 1; i < points.length; i++) {
      const gap = points[i].ts - points[i - 1].ts;
      if (gap > 0) gaps.push(gap);
    }
    if (!gaps.length) return null;
    gaps.sort((a, b) => a - b);
    return gaps[Math.floor(gaps.length / 2)];
  }

  // Gesamt-Einschaltdauer aus rohen AN/AUS-Zeitstempeln — dieselbe Paar-
  // bildung wie renderTileTimeline() beim Zeichnen der Zeitstrahl-Balken,
  // hier nur für die Legenden-Summe statt fürs Rendering. Identisch zu
  // switchOnDuration() in chart_editor.html/entity_detail.html.
  function switchOnDuration(points, windowEnd) {
    let total = 0;
    for (let i = 0; i < points.length; i++) {
      const start = points[i].ts;
      const end = i + 1 < points.length ? points[i + 1].ts : (windowEnd ?? start);
      if (points[i].value >= 0.5 && end > start) total += end - start;
    }
    return total;
  }

  // Tooltip-Zeitstempel richten sich nach der TATSÄCHLICHEN Bucket-Breite der
  // Daten, nicht nach dem Zeitraum-Namen — die Uhrzeit ist bei Tages-Buckets
  // oder gröber ohnehin immer Mitternacht, also reine Information ohne Wert.
  // Durchgehend über Intl (LOCALE) statt handgebauter Strings, damit sich
  // Datum/Uhrzeit/Wochentag mit einer künftigen Sprachumschaltung automatisch
  // anpassen. Der abgeschnittene Punkt hinter dem Wochentagskürzel
  // (".replace") gleicht nur einen ICU-Unterschied zwischen Engines aus
  // ("Mo" vs. "Mo.") — die Sprache/Reihenfolge selbst bleibt Intl überlassen.
  function fmtTooltipTimestamp(ms, bucketSeconds) {
    const d = new Date(ms);
    if (bucketSeconds == null || bucketSeconds < 86400) {
      return d.toLocaleString(LOCALE, window.ServerTime.withZone({day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}));
    }
    if (bucketSeconds < 86400 * 25) {
      const weekday = d.toLocaleDateString(LOCALE, window.ServerTime.withZone({weekday: 'short'})).replace(/\.$/, '');
      const date = d.toLocaleDateString(LOCALE, window.ServerTime.withZone({day: '2-digit', month: '2-digit', year: 'numeric'}));
      return `${weekday}, ${date}`;
    }
    if (bucketSeconds < 86400 * 200) {
      return d.toLocaleDateString(LOCALE, window.ServerTime.withZone({month: 'long', year: 'numeric'}));
    }
    return d.toLocaleDateString(LOCALE, window.ServerTime.withZone({year: 'numeric'}));
  }

  // Langzeit-Kachel: Rechengrundlage wie der multiYear-Getter in
  // chart_editor.js (Kalendermonate je Jahr, Ø je Monat über die Vorjahre),
  // ohne Tabelle und Jahreswerte — die gibt es nur auf der Chart-Seite.
  // Entschieden: eine 1×1-Kachel zeichnet nur das angezeigte Jahr und den Ø.
  function tileMultiYear(s, data, compare, {small, color, inkMuted}) {
    const agg = s.aggregation_type;
    const mean = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    const currentYear = data.window_start ? window.ServerTime.parts(data.window_start).year : new Date().getFullYear();
    const running = (data.is_current ?? true) && data.window_end != null;
    const cutMonth = running ? window.ServerTime.parts(data.window_end - 1).month - 1 : null;
    const years = [
      {year: currentYear, monthly: monthlyBuckets(s.points, agg), isCurrent: true},
      ...s.years.map(y => ({year: y.year, monthly: monthlyBuckets(y.points, agg), isCurrent: false})),
    ];
    const previous = years.slice(1);
    const total = years.length;
    // Farbe je Alter abgestuft — wortgleich mit multiYearColor() in chart_editor.js.
    const yearColor = index => {
      if (index === 0) return color;
      const steps = Math.max(total - 1, 1);
      return withOpacity(color, total === 2 ? 0.55 : 0.75 - 0.5 * (index - 1) / Math.max(steps - 1, 1));
    };
    const shown = small ? years.slice(0, 1) : years;
    const averageSeries = compare.average && previous.length ? {
      name: t('Ø {from}–{to}', {from: previous[previous.length - 1].year, to: previous[0].year}),
      monthly: Array.from({length: 12}, (_, m) => mean(previous.map(y => y.monthly[m]).filter(v => v != null))),
      color: inkMuted,
    } : null;
    return {
      cutMonth,
      series: shown.map((y, i) => ({...y, name: String(y.year), color: yearColor(i)})),
      averageSeries,
      // Jahre, die die Legende nicht einzeln nennt (nur bei mehr als 1×1 —
      // dort sind sie gezeichnet, aber nicht benannt).
      hiddenYears: small ? 0 : total - 1,
    };
  }

  // Dauer-Serie: Schalter, deren Werte Einschaltsekunden sind. Die Bucket-Werte (Balken/Linie
  // ohne Rohwerte) sind es immer, gleich welcher Anzeigemodus gewählt ist — ohne Einheit wären
  // es unlesbare Zahlen (266 = 4 Min. 26 s). Der Anzeigemodus gilt nur für die 0/1-Rohwerte
  // (raw = Zeitstrahl). Dieselbe Regel wie isDurationSeries() in chart_editor.js und
  // entity_detail.js.
  function durationSeries(s, raw) {
    return s.aggregation_type === 'switch' && (s.display_mode === 'time' || !raw);
  }

  // Nur für die Vergleichs- und Mehrjahres-Pfade (nie Rohwerte), daher immer ohne raw.
  function tileValueFormatter(s, decimals) {
    const isDuration = durationSeries(s, false);
    return v => v == null ? '—' : (isDuration ? NumberFormat.fmtDuration(v) : `${fmtCompactNumber(v, decimals)}${s.unit ? ' ' + escapeHtml(s.unit) : ''}`);
  }

  // Gemeinsamer Rahmen der beiden Monats-Renderpfade unten: feste
  // Jan–Dez-Achse statt Zeitachse, Tooltip mit den nicht leeren Zeilen.
  function tileMonthOption(echartsSeries, yAxis, {animation, style, borderColor, inkFaint, inkMuted, surface, hiddenSet, orderRows}) {
    const legendSelected = {};
    echartsSeries.forEach(x => { legendSelected[x.name] = !hiddenSet || !hiddenSet.has(x.name); });
    return {
      animation,
      textStyle: {fontFamily: style.getPropertyValue('--font-mono')},
      grid: {left: 6, right: 6, top: 10, bottom: 20, containLabel: true},
      xAxis: {
        type: 'category', data: MONTH_LABELS(),
        axisLabel: {fontSize: scaledFont(10), color: inkFaint, hideOverlap: true},
        axisLine: {lineStyle: {color: borderColor}}, axisTick: {show: false},
      },
      yAxis,
      tooltip: {
        trigger: 'axis',
        backgroundColor: surface,
        borderColor,
        textStyle: {color: inkMuted, fontFamily: style.getPropertyValue('--font-mono'), fontSize: scaledFont(12)},
        formatter: (allParams) => {
          const params = orderRows(allParams.filter(p => p.value != null));
          if (!params.length) return '';
          const rows = params.map(p => {
            const fmt = echartsSeries[p.seriesIndex]?.valueFormatter || (v => String(v));
            return `<div style="display:flex;justify-content:space-between;gap:14px;">`
                 + `<span>${p.marker}${escapeHtml(p.seriesName)}</span><strong style="margin-left:8px;">${fmt(p.value)}</strong></div>`;
          }).join('');
          return `<div style="margin-bottom:4px;color:${inkFaint};">${escapeHtml(allParams[0]?.axisValue ?? '')}</div>${rows}`;
        },
        appendToBody: true,
      },
      legend: {show: false, data: echartsSeries.map(x => x.name), selected: legendSelected},
      series: echartsSeries.map(({valueFormatter, ...rest}) => rest),
    };
  }

  function renderTileMultiYear(chart, my, s, opts) {
    const format = tileValueFormatter(s, opts.effectiveDecimals(s));
    // Älteste zuerst, damit das angezeigte Jahr obenauf liegt (wie im Editor).
    const echartsSeries = my.series.map(y => ({
      name: y.name,
      type: 'line',
      data: y.monthly.map((v, m) => (y.isCurrent && m === my.cutMonth && v != null
        ? {value: v, symbol: 'emptyCircle', symbolSize: 7}
        : v)),
      lineStyle: {color: y.color, width: y.isCurrent ? 2.5 : 1.2},
      itemStyle: {color: y.color},
      symbol: y.isCurrent ? 'circle' : 'none',
      symbolSize: 4,
      z: y.isCurrent ? 4 : 2,
      valueFormatter: format,
    })).reverse();
    if (my.averageSeries) {
      echartsSeries.push({
        name: my.averageSeries.name,
        type: 'line',
        data: my.averageSeries.monthly,
        lineStyle: {color: my.averageSeries.color, type: 'dashed', width: 1.8},
        itemStyle: {color: my.averageSeries.color},
        symbol: 'none',
        z: 5,
        valueFormatter: format,
      });
    }
    const yAxis = {
      type: 'value', scale: true,
      axisLabel: {fontSize: scaledFont(10), color: opts.inkFaint, formatter: v => fmtCompactNumber(v, opts.effectiveDecimals(s))},
      axisLine: {show: false}, axisTick: {show: false},
      splitLine: {lineStyle: {color: opts.borderColor, type: 'dashed'}},
    };
    // Entschieden: alle gezeichneten Jahre, das neueste oben, der Ø zuletzt.
    const orderRows = params => {
      const average = params.filter(p => my.averageSeries && p.seriesName === my.averageSeries.name);
      return [...params.filter(p => !average.includes(p)).reverse(), ...average];
    };
    chart.setOption(tileMonthOption(echartsSeries, yAxis, {...opts, orderRows}), true);
  }

  // "Vorjahr" mit Laufsumme oder Soll: Monats-Balkenpaare wie
  // renderYearsCompare() in chart_editor.js — Laufsumme auf eigener,
  // unsichtbarer Achse je Einheit, Soll als gepunktete Linie. Ohne
  // Achsennamen: dafür ist in der Kachel kein Platz.
  function renderTileYearsCompare(chart, series, compare, data, opts) {
    const {entityNames, colorFor, effectiveDecimals} = opts;
    const isDurationSeries = s => durationSeries(s, false);
    const axisUnit = s => isDurationSeries(s) ? ' duration' : s.unit;
    const hasCompare = s => !!s.compare_points;
    const isSoll = s => !!compare.target && s.entity_id === compare.target;
    const currentYear = data.window_start ? window.ServerTime.parts(data.window_start).year : new Date().getFullYear();
    const units = [...new Set(series.filter(hasCompare).map(axisUnit))];
    const cumUnits = compare.cumsum ? [...new Set(series.filter(s => hasCompare(s) && !isSoll(s)).map(axisUnit))] : [];
    const barUnits = new Set(series.filter(s => hasCompare(s) && !isSoll(s)).map(axisUnit));
    const unitDecimals = new Map();
    series.forEach(s => {
      const d = effectiveDecimals(s);
      if (d == null) return;
      const current = unitDecimals.get(axisUnit(s));
      if (current == null || d < current) unitDecimals.set(axisUnit(s), d);
    });
    let visiblePos = 0;
    const yAxis = [...units, ...cumUnits].map((u, i) => {
      const hidden = i >= units.length || !barUnits.has(u);
      const pos = hidden ? 0 : visiblePos++;
      const decimals = unitDecimals.get(u);
      return {
        type: 'value',
        show: !hidden,
        position: pos % 2 === 0 ? 'left' : 'right',
        offset: Math.floor(pos / 2) * 46,
        min: value => Math.min(0, value.min),
        max: value => Math.max(0, value.max),
        axisLine: {show: false}, axisTick: {show: false},
        splitLine: {show: !hidden, lineStyle: {color: opts.borderColor, type: 'dashed'}},
        axisLabel: {
          show: !hidden, fontSize: scaledFont(10), color: opts.inkFaint,
          formatter: v => u === ' duration' ? NumberFormat.fmtDuration(v) : fmtCompactNumber(v, decimals),
        },
      };
    });
    const cumAxisIndex = u => units.length + cumUnits.indexOf(u);
    const echartsSeries = [];
    series.forEach(s => {
      if (!hasCompare(s)) return;
      const color = colorFor(s.entity_id);
      const displayName = entityNames[s.entity_id] || s.friendly_name;
      const valueFormatter = tileValueFormatter(s, unitDecimals.get(axisUnit(s)));
      if (isSoll(s)) {
        echartsSeries.push({
          name: displayName, type: 'line', yAxisIndex: units.indexOf(axisUnit(s)),
          data: monthlyBuckets(s.points, s.aggregation_type),
          lineStyle: {type: 'dotted', width: 2, color}, itemStyle: {color}, symbol: 'none', z: 3, valueFormatter,
        });
        return;
      }
      [
        {year: currentYear, points: s.points, opacity: 1},
        {year: currentYear - 1, points: s.compare_points, opacity: 0.55},
      ].forEach(({year, points, opacity}) => {
        const monthly = monthlyBuckets(points, s.aggregation_type);
        echartsSeries.push({
          name: `${displayName} (${year})`, type: 'bar', yAxisIndex: units.indexOf(axisUnit(s)), barGap: '20%',
          barMaxWidth: 14, data: monthly, itemStyle: {color: withOpacity(color, opacity), borderRadius: [2, 2, 0, 0]}, valueFormatter,
        });
        if (compare.cumsum) {
          echartsSeries.push({
            name: t('{name} ({year}) kumuliert', {name: displayName, year}), type: 'line',
            yAxisIndex: cumAxisIndex(axisUnit(s)), data: cumulate(monthly),
            lineStyle: {type: 'dashed', width: 2, color: withOpacity(color, opacity)},
            itemStyle: {color: withOpacity(color, opacity)}, symbol: 'none', z: 4, valueFormatter,
          });
        }
      });
    });
    chart.setOption(tileMonthOption(echartsSeries, yAxis, {...opts, orderRows: params => params}), true);
  }

  // Kompakter Zeitstrahl für eine Kachel — eine Kategorie-Zeile je Entität,
  // dieselbe Balken-Technik wie renderTimelineMulti() in chart_editor.html,
  // hier nur mit den kleineren Kachel-Schriftgrößen/Abständen. Ohne
  // Zeilen-Beschriftung (der Name steht schon in der Kachel-Legende, siehe
  // renderTile()) — bei mehreren Zeilen in einer kleinen Kachel wäre dafür
  // ohnehin kaum Platz.
  // Dauer und Anteil je Zustand einer Zustands-Serie — für Legende und
  // Donut. Rohwechsel (bis zur Woche, Zeitstrahl) und Server-Anteile (ab dem
  // Monat) ergeben dieselbe Form; dieselbe Rechnung wie stateRowsFor() in
  // pages/chart_editor.js.
  function stateRows(s, windowEnd) {
    // Ohne Rohwechsel (Rohabfrage über der Grenze) aus den Spalten vom Server.
    const buckets = s.chart_type === 'shares'
      ? StateEntities.bucketsFromShares(s.points || [])
      : (!(s.points || []).length && s.columns
        ? StateEntities.bucketsFromShares(s.columns.map(([ts, states]) => ({ts, states})))
        : StateEntities.bucketsFromSegments(StateEntities.segments(s.points || [], windowEnd), () => 0, () => Infinity));
    return StateEntities.totals(buckets, s.states).map(row => ({
      ...row,
      label: StateEntities.label(s.states, row.idx),
      raw: StateEntities.raw(s.states, row.idx),
      swatch: StateEntities.swatchStyle(row.idx),
      text: `${NumberFormat.fmtDuration(row.seconds)} · ${StateEntities.fmtShare(row.share)}`,
    }));
  }

  // Anteile oder Wechsel je Zustands-Entität, wie im Chart-Editor.
  function renderTileStateBars(chart, series, entityNames, data, range, mode, animation) {
    const rows = series.filter(s => s.aggregation_type === 'state').map(s => ({
      name: entityNames[s.entity_id] || s.friendly_name,
      states: s.states,
      buckets: StateEntities.bucketsForSeries(s, range, data.window_end),
    }));
    chart.setOption({
      ...StateEntities.barPanels(rows, {mode, range, windowStart: data.window_start, periodEnd: data.period_end ?? data.window_end}),
      animation,
    }, true);
  }

  // Heatmap je Zustands-Entität, wie im Chart-Editor, nur kompakt.
  function renderTileStateHeatmap(chart, series, entityNames, animation, heatmapStates) {
    const rows = series
      .filter(s => s.aggregation_type === 'state' && s.cells)
      .map(s => ({
        name: entityNames[s.entity_id] || s.friendly_name,
        states: s.states,
        cells: s.cells,
        idx: StateEntities.heatmapIndexFor(s.cells, s.states, heatmapStates[s.entity_id]),
      }))
      .filter(row => row.idx !== null);
    if (!rows.length) {
      chart.clear();
      return;
    }
    chart.setOption({...StateEntities.heatmapPanels(rows, {compact: true}), animation}, true);
  }

  function renderTileTimeline(chart, series, entityNames, data, range, animation, style, borderColor, inkFaint, surface, colorFor) {
    const categories = series.map(s => entityNames[s.entity_id] || s.friendly_name);
    const items = [];
    const pattern = StateEntities.unavailablePattern();
    // Zustände: ein Band je Abschnitt, Farbe nach Zustand (wie im Chart-Editor), bei
    // zu vielen Abschnitten für die Breite je Bildpunkt eine Spalte mit den Anteilen.
    const stateRows = series
      .map((s, catIndex) => ({catIndex, points: s.points, columns: s.columns, dt: s.dt, aggregation_type: s.aggregation_type}))
      .filter(row => row.aggregation_type === 'state');
    const stateTimeline = StateEntities.stateTimelineItems(
      stateRows, data.window_start, data.period_end ?? data.window_end, data.window_end,
      Math.max(60, Math.round(chart.getWidth() - 10)), pattern
    );
    const timelineParts = stateTimeline.parts;
    items.push(...stateTimeline.items);
    series.forEach((s, catIndex) => {
      if (s.aggregation_type === 'state') return;
      const color = colorFor(s.entity_id);
      const points = s.points || [];
      for (let i = 0; i < points.length; i++) {
        const start = points[i].ts;
        const end = i + 1 < points.length ? points[i + 1].ts : (data.window_end ?? start);
        if (points[i].value >= 0.5 && end > start) {
          items.push([catIndex, start * 1000, end * 1000, color]);
        }
      }
    });
    chart.setOption({
      animation,
      textStyle: {fontFamily: style.getPropertyValue('--font-mono')},
      grid: {left: 4, right: 6, top: 10, bottom: 20, containLabel: true},
      xAxis: {
        type: 'time',
        min: data.window_start != null ? data.window_start * 1000 : undefined,
        max: (data.period_end ?? data.window_end) != null ? (data.period_end ?? data.window_end) * 1000 - 1000 : undefined,
        boundaryGap: [0, 0],
        interval: ['week', 'month'].includes(range) ? 24 * 60 * 60 * 1000 : undefined,
        axisLabel: {
          formatter: v => {
            const rawPeriodEndMs = (data.period_end ?? data.window_end) != null ? (data.period_end ?? data.window_end) * 1000 : null;
            if (rawPeriodEndMs != null && v >= rawPeriodEndMs) return '';
            return fmtAxis(range, v / 1000);
          },
          fontSize: scaledFont(10), color: inkFaint, hideOverlap: true, ...labelGap(chart.getWidth()),
        },
        axisLine: {lineStyle: {color: borderColor}},
        axisTick: {show: false},
        splitLine: {show: false},
      },
      yAxis: {
        type: 'category', data: categories.map(() => ''), inverse: true,
        axisLine: {show: false}, axisTick: {show: false}, splitLine: {show: false},
      },
      tooltip: {
        trigger: 'item',
        backgroundColor: surface,
        borderColor,
        textStyle: {color: style.getPropertyValue('--ink-muted').trim(), fontFamily: style.getPropertyValue('--font-mono'), fontSize: scaledFont(12)},
        formatter: p => {
          const [catIndex, startMs, endMs, , idx, partsIndex] = p.value;
          const pad = n => String(n).padStart(2, '0');
          const fmtTime = ms => { const t = window.ServerTime.parts(ms / 1000); return `${pad(t.hour)}:${pad(t.minute)}`; };
          const span = `${fmtTime(startMs)}–${fmtTime(endMs)} · <strong>${NumberFormat.fmtDuration((endMs - startMs) / 1000)}</strong>`;
          const s = series[catIndex];
          if (!s || s.aggregation_type !== 'state') return `${escapeHtml(categories[catIndex])}<br>${span}`;
          if (partsIndex >= 0) {
            // Spalte über mehrere Tage: Datum dazu, in Serverzeit wie überall auf der Kachel.
            const stamp = ms => { const t = window.ServerTime.parts(ms / 1000); return `${pad(t.day)}.${pad(t.month)}. ${pad(t.hour)}:${pad(t.minute)}`; };
            return StateEntities.condensedTooltip(timelineParts[partsIndex], startMs, endMs, s.states, stamp, escapeHtml(categories[catIndex]));
          }
          return `${escapeHtml(categories[catIndex])}<br><strong>${escapeHtml(StateEntities.label(s.states, idx))}</strong><br>${span}`;
        },
        appendToBody: true,
      },
      series: [{
        type: 'custom',
        renderItem: (params, api) => {
          const categoryIndex = api.value(0);
          const start = api.coord([api.value(1), categoryIndex]);
          const end = api.coord([api.value(2), categoryIndex]);
          const height = api.size([0, 1])[1] * 0.6;
          const rectShape = echarts.graphic.clipRectByRect(
            {x: start[0], y: start[1] - height / 2, width: Math.max(end[0] - start[0], api.value(4) != null ? 1 : 0), height},
            {x: params.coordSys.x, y: params.coordSys.y, width: params.coordSys.width, height: params.coordSys.height}
          );
          // Verdichtete Spalte: die Anteile der Zustände als Schichten.
          if (rectShape && api.value(5) >= 0) {
            return StateEntities.condensedShape(timelineParts[api.value(5)], rectShape, idx => StateEntities.fill(idx, pattern));
          }
          return rectShape && {type: 'rect', shape: rectShape, style: {fill: api.value(3)}};
        },
        encode: {x: [1, 2], y: 0},
        data: items,
      }],
    }, true);
  }

  // Zentral in static/js/number-format.js (window.NumberFormat) — dieselbe
  // Formatierung wie überall sonst in der Oberfläche, siehe Kommentar dort.
  const fmtCompactNumber = NumberFormat.fmt;

  // Donut statt Zeitverlauf ("Darstellungsart", Optionen-Menü der Chart-
  // Seite) — Kachel-Parität zu chart_editor.js renderDonut(): ein Anteil je
  // Serie aus GENAU EINEM aggregierten Wert (aggregation: Summe/Durchschnitt/
  // Letzter Wert der bereits geladenen Punkte), keine Zeitachse. Dieselbe
  // Radius-/Emphasis-Konfiguration wie #storage-pie (statistik.js) und
  // .edash-share-donut (energiedashboard.js) — label:show:false, weil die
  // Namen schon in der .dtile-legend-Zeile stehen (renderTile() baut sie VOR
  // diesem Zweig, siehe renderLegend()-Aufruf dort, unverändert wiederverwendet).
  // Zustände: ein Donut je Zustands-Entität nebeneinander, wie
  // renderStateDonuts() in pages/chart_editor.js.
  function renderTileStateDonuts(chart, series, entityNames, windowEnd, style, surface) {
    const rows = series.filter(s => s.aggregation_type === 'state');
    const width = 100 / Math.max(rows.length, 1);
    const pattern = StateEntities.unavailablePattern();
    // Mitte: größter Zustand in Ruhe, beim Überfahren der Wert der Scheibe; nur wenn der Ring innen genug Platz hat.
    const innerPct = rows.length > 1 ? 36 : 52;
    const centers = rows.map(s => StateEntities.stateCenter(stateRows(s, windowEnd)));
    const showCenter = StateEntities.centerFits(chart, innerPct);
    chart.setOption({
      graphic: StateEntities.centerGraphicAt(
        rows.map((s, k) => ({x: chart.getWidth() * (width * k + width / 2) / 100, y: chart.getHeight() / 2})),
        centers.map(c => showCenter ? c.resting : null),
        style.getPropertyValue('--ink').trim(), style.getPropertyValue('--ink-muted').trim(),
        {main: scaledFont(rows.length > 1 ? 15 : 20), sub: scaledFont(11)}),
      tooltip: {
        trigger: 'item',
        backgroundColor: surface,
        textStyle: {color: style.getPropertyValue('--ink-muted').trim(), fontFamily: style.getPropertyValue('--font-mono'), fontSize: scaledFont(12)},
        appendToBody: true,
      },
      series: rows.map((s, k) => ({
        type: 'pie',
        radius: rows.length > 1 ? ['36%', '60%'] : ['52%', '85%'],
        center: [`${width * k + width / 2}%`, '50%'],
        label: {show: false},
        labelLine: {show: false},
        itemStyle: {borderColor: surface, borderWidth: 2},
        tooltip: {
          formatter: p => `${escapeHtml(entityNames[s.entity_id] || s.friendly_name)}<br>${p.marker} <strong>${escapeHtml(p.name)}</strong><br>`
            + `${NumberFormat.fmtDuration(p.value)} (${fmtCompactNumber(p.percent, 1)} %)`,
        },
        data: stateRows(s, windowEnd).map(row => ({
          name: row.label, value: row.seconds, itemStyle: {color: StateEntities.fill(row.idx, pattern)},
        })),
      })),
    }, true);
    StateEntities.bindCenterAt(chart, showCenter ? centers.map(c => c.items) : [], showCenter ? centers.map(c => c.resting) : []);
  }

  // Ein einzelner Schalter: „An“/„Aus“ statt eines vollen Rings (Parität zu chart_editor.js, singleSwitch).
  function renderTileOnOffDonut(chart, s, colorFor, windowStart, windowEnd, style, surface, inkFaint) {
    const on = (s.points || []).map(p => p.value).filter(Number.isFinite).reduce((sum, v) => sum + v, 0);
    const rows = StateEntities.onOffRows(on, windowStart, windowEnd);
    const total = rows.reduce((sum, row) => sum + row.seconds, 0);
    const items = rows.map(row => ({main: NumberFormat.fmtDuration(row.seconds), sub: `${row.label} · ${fmtCompactNumber(total ? row.seconds / total * 100 : 0, 1)} %`}));
    chart.setOption({
      legend: {show: false},
      tooltip: {
        trigger: 'item',
        backgroundColor: surface,
        textStyle: {color: style.getPropertyValue('--ink-muted').trim(), fontFamily: style.getPropertyValue('--font-mono'), fontSize: scaledFont(12)},
        formatter: StateEntities.onOffTooltip,
        appendToBody: true,
      },
      series: [StateEntities.onOffSeries(rows, colorFor(s.entity_id), surface, inkFaint)],
      graphic: tileDonutCenter(chart, style, items[0]),
    }, true);
    StateEntities.bindCenter(chart, tileDonutCenterFits(chart) ? items : [], tileDonutCenterFits(chart) ? items[0] : null);
  }

  // Text in der Ringmitte nur, wenn die Kachel groß genug ist: darunter bliebe im schmalen Ring kein Platz dafür.
  const TILE_DONUT_CENTER_MIN = 190;
  function tileDonutCenterFits(chart) { return Math.min(chart.getWidth(), chart.getHeight()) >= TILE_DONUT_CENTER_MIN; }
  function tileDonutCenter(chart, style, text) {
    return StateEntities.centerGraphic(tileDonutCenterFits(chart) ? text : null, style.getPropertyValue('--ink').trim(), style.getPropertyValue('--ink-muted').trim(),
      {main: scaledFont(20), sub: scaledFont(11)});
  }

  function renderTileDonut(chart, series, entityNames, colorFor, aggregation, effectiveDecimals, style, surface, hiddenSet) {
    const data = series.map(s => {
      const values = (s.points || []).map(p => p.value).filter(Number.isFinite);
      let value = 0;
      if (values.length) {
        if (aggregation === 'average') value = values.reduce((sum, v) => sum + v, 0) / values.length;
        else if (aggregation === 'last') value = values[values.length - 1];
        else value = values.reduce((sum, v) => sum + v, 0);
      }
      return {
        name: entityNames[s.entity_id] || s.friendly_name,
        value: Math.max(0, value),
        itemStyle: {color: colorFor(s.entity_id)},
      };
    });
    // Mitte: wie im Chart-Editor (donut-Zweig in chart_editor.js renderDonut()).
    const valueText = (s, v) => durationSeries(s, false) ? NumberFormat.fmtDuration(v) : `${fmtCompactNumber(v, effectiveDecimals(s))}${s.unit ? ' ' + s.unit : ''}`;
    const sum = data.reduce((acc, d) => acc + d.value, 0);
    const items = data.map((d, i) => ({main: valueText(series[i], d.value), sub: `${d.name} · ${fmtCompactNumber(sum ? d.value / sum * 100 : 0, 1)} %`}));
    const sameUnit = series.every(s => durationSeries(s, false)) || (series.every(s => !durationSeries(s, false)) && new Set(series.map(s => s.unit || '')).size === 1);
    const resting = aggregation === 'sum' && sameUnit ? {main: valueText(series[0], sum), sub: t('Summe')} : null;
    // Serien-Umschalter der Legende (toggleTileLegendItem()) wirkt bei
    // type:'pie' auf einzelne DATENPUNKTE statt auf ganze Serien — ECharts
    // behandelt jeden data-Eintrag wie einen eigenen Legendeneintrag (per
    // name), legendToggleSelect trifft darüber trotzdem genau den richtigen
    // Slice. Ohne dieses (unsichtbare, show:false — wie im Zeitverlauf-Zweig
    // oben) legend-Objekt hätte die Aktion nichts zum Umschalten.
    const legendSelected = {};
    data.forEach(d => { legendSelected[d.name] = !hiddenSet || !hiddenSet.has(d.name); });
    chart.setOption({
      graphic: tileDonutCenter(chart, style, resting),
      legend: {show: false, data: data.map(d => d.name), selected: legendSelected},
      tooltip: {
        trigger: 'item',
        backgroundColor: surface,
        textStyle: {color: style.getPropertyValue('--ink-muted').trim(), fontFamily: style.getPropertyValue('--font-mono'), fontSize: scaledFont(12)},
        formatter: p => {
          const s = series[p.dataIndex];
          if (!s) return '';  // verschwindende Scheibe (Legende): ohne Datenindex
          const unit = s.unit ? ` ${escapeHtml(s.unit)}` : '';
          return `${p.marker} ${escapeHtml(p.name)}: <strong>${fmtCompactNumber(p.value, effectiveDecimals(s))}${unit}</strong> (${fmtCompactNumber(p.percent, 1)} %)`;
        },
        appendToBody: true,
      },
      series: [{
        type: 'pie',
        radius: ['52%', '85%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: true,
        label: {show: false},
        labelLine: {show: false},
        itemStyle: {borderColor: surface, borderWidth: 2},
        emphasis: {scaleSize: 6, itemStyle: {shadowBlur: 12, shadowColor: 'rgba(0,0,0,0.25)'}},
        data,
      }],
    }, true);
    StateEntities.bindCenter(chart, tileDonutCenterFits(chart) ? items : [], tileDonutCenterFits(chart) ? resting : null);
  }

  // Alle Einstellungen eines Charts als reine Daten. ds ist ein DOMStringMap
  // (Kachel: el.dataset) oder ein gleich benanntes Objekt (Zeichenketten).
  function readSpec(ds) {
    // Volle Auswahl UND die ausgeblendeten getrennt: abgefragt und gezeichnet
    // werden nur die sichtbaren, die Farbe hängt aber an der Position in der
    // vollen Auswahl (colorIndexFor unten) — sonst wäre dieselbe Serie auf der
    // Chart-Seite und auf der Kachel unterschiedlich eingefärbt, sobald eine
    // Serie ausgeblendet ist. Gleiche Regel wie colorIndexFor() in
    // pages/chart_editor.js.
    const allEntityIds = JSON.parse(ds.entityIds || '[]');
    const hiddenEntityIds = JSON.parse(ds.hiddenEntityIds || '[]');
    const entityIds = allEntityIds.filter(id => !hiddenEntityIds.includes(id));
    const colorIndexFor = (entityId) => {
      const idx = allEntityIds.indexOf(entityId);
      return idx === -1 ? 0 : idx;
    };
    // Eigene Farbe je Serie (saved_charts.series_colors, "palette:N" oder
    // "#rrggbb"), sonst Palettenfarbe nach Position. Gleiche Regel wie
    // colorFor() in pages/chart_editor.js.
    let seriesColors = {};
    try { seriesColors = JSON.parse(ds.seriesColors || '{}') || {}; } catch (e) { seriesColors = {}; }
    const colorFor = (entityId) => {
      // Die Anzahl-Linie neben der Dauer ("Beides") hat keinen eigenen Eintrag in der Liste: feste Linienfarbe.
      if (entityId.endsWith('#count')) return getComputedStyle(document.body).getPropertyValue('--accent-line').trim() || '#006787';
      const own = seriesColors[entityId];
      if (typeof own === 'string') {
        if (own.startsWith('palette:') && PALETTE[+own.slice(8)]) return PALETTE[+own.slice(8)];
        if (/^#[0-9a-f]{6}$/i.test(own)) return own;
      }
      return PALETTE[colorIndexFor(entityId) % PALETTE.length];
    };
    const entityNames = JSON.parse(ds.entityNames || '{}');
    const range = ds.range || 'day';
    const continuous = ds.continuous === 'true';
    const resolutionPreset = ds.resolutionPreset || 'auto';
    // Siehe chart_editor.html (render(), dynamicYAxis-Konstante): bei
    // Auflösung t("Tag") (singleBucket in draw()) erzwungen aus, unabhängig
    // vom gespeicherten Chart-Zustand — eine nicht bei 0 startende Y-Achse
    // würde den Summen-Vergleich der wenigen Balken verzerren.
    const dynamicYAxis = ds.dynamicYAxis === 'true' && resolutionPreset !== 'full';
    const animation = ds.animation !== 'false';
    // Wie chart_editor.html: Zeitstrahl braucht immer echte Rohübergänge,
    // nie Bucket-Werte (siehe dortiger Kommentar bei setRange()/load() —
    // Bucket-Werte würden als fälschlich durchgehende AN-Intervalle statt
    // echter Übergänge gezeichnet).
    const chartType = ds.chartType || 'auto';
    const timeline = chartType === 'timeline';
    // "Darstellungsart" Donut (Optionen-Menü der Chart-Seite) — Kachel-
    // Parität zu chart_editor.js renderDonut(), siehe donut-Zweig in draw()
    // und renderTileDonut().
    const donut = chartType === 'donut';
    const donutAggregation = ds.donutAggregation || 'sum';
    // Nachkommastellen-Override (Optionen-Menü, "Darstellung") — bei "Auto"
    // behält jede Serie ihre eigene entities.decimals-Einstellung (s.decimals,
    // vom Server je Entität geliefert), sonst gilt dieser Wert für ALLE Serien
    // dieser Kachel einheitlich, genau wie in chart_editor.html (effectiveDecimals()).
    const decimalsOverride = ds.decimals || 'auto';
    const effectiveDecimals = s => decimalsOverride === 'auto' ? s.decimals : parseInt(decimalsOverride, 10);
    // "Werte anzeigen" (Optionen-Menü) — bislang nicht an die Dashboard-Kachel
    // durchgereicht, siehe showValues-Verwendung im echartsSeries-Aufbau in draw().
    const showValues = ds.showValues === 'true';
    // "Durchschnittslinie" (Optionen-Menü der Chart-Seite) — die Kachel
    // zeichnet sie mit, damit ein angeheftetes Chart nicht anders aussieht als
    // dasselbe Chart auf seiner eigenen Seite.
    const averageLine = ds.averageLine === 'true';
    // "Flach"/"Gleitend" (verschachtelt unter "Durchschnittslinie" im
    // Chart-Editor) — dieselbe Kachel-Parität wie averageLine selbst.
    const averageStyle = ds.averageStyle || 'flat';
    // "Fläche" (Optionen-Menü der Chart-Seite, chart_editor.js) — dieselbe
    // dezente Füllfläche wie auf der eigenen Chart-Seite, damit ein
    // angeheftetes Chart nicht anders aussieht als dasselbe Chart dort.
    const areaFill = ds.areaFill !== 'false';
    const showPoints = ds.showPoints === 'true';
    // "Gestapelt"/"Anteile (%)" (Optionen-Menü der Chart-Seite) — dieselbe
    // stacked-Kachel-Vorschau wie auf der eigenen Chart-Seite, siehe
    // stackedActive/normalizeActive in draw() (chart_editor.js-Parität).
    const stacked = ds.stacked === 'true';
    const normalize = ds.normalize === 'true';
    // Mehrere Stapel (saved_charts.stack_groups): {groups: [{id, name}], members: {entity_id: id}}.
    let stackGroups = {};
    try { stackGroups = JSON.parse(ds.stackGroups || '{}') || {}; } catch (e) { stackGroups = {}; }
    // Darstellung je Serie (saved_charts.series_style): {entity_id: {kind: 'bar'|'line', axis: 'own'}}.
    let seriesStyle = {};
    try { seriesStyle = JSON.parse(ds.seriesStyle || '{}') || {}; } catch (e) { seriesStyle = {}; }
    // Schwellen je Serie (saved_charts.thresholds, ROADMAP 1.80), siehe thresholdDecor().
    let thresholds = {};
    try { thresholds = JSON.parse(ds.thresholds || '{}') || {}; } catch (e) { thresholds = {}; }
    // Bereiche (saved_charts.chart_areas, siehe chart-areas.js). Eine ältere App schickt sie nicht: eine Zeichenfläche.
    let chartAreas = {};
    try { chartAreas = JSON.parse(ds.chartAreas || '{}') || {}; } catch (e) { chartAreas = {}; }
    // Ab der neunten Serie wiederholt sich die Palette: gestrichelt, wie render() in pages/chart_editor.js.
    const dashed = window.ChartAreas && window.ChartAreas.dashed
      ? window.ChartAreas.dashed(chartAreas, allEntityIds, PALETTE.length, colorFor, id => !!seriesColors[id]) : new Set();
    // "Ausrichtung" (Optionen-Menü, nur bei Auflösung "Voll") — siehe
    // horizontalActive in draw() (chart_editor.js-Parität).
    const horizontal = ds.horizontal === 'true';
    // Gezeichneter Zustand je Zustands-Entität der Heatmap (saved_charts.heatmap_states).
    let heatmapStates = {};
    try { heatmapStates = JSON.parse(ds.heatmapStates || '{}') || {}; } catch (e) { heatmapStates = {}; }
    const spec = {
      entityIds, entityNames, colorFor, dashed, range, continuous, resolutionPreset, dynamicYAxis, animation,
      chartType, timeline, donut, donutAggregation, effectiveDecimals, showValues, averageLine,
      averageStyle, areaFill, showPoints, stacked, normalize, stackGroups, seriesStyle, thresholds, chartAreas, horizontal, heatmapStates,
      periodAnchor: ds.periodAnchor || '',
      compareSettings: ds.compareSettings || '',
    };
    spec.compare = tileCompare(spec);
    return spec;
  }

  // Lädt die Reihen eines Charts. base: Präfix der App (Ingress), stichtag:
  // Stichtag der Zeitraum-Navigation oder null, widthPx: Breite der Zeichenfläche
  // (für die Spalten des Zeitstrahls in Jahr/Dekade). Viele Serien kommen in Blöcken (series-loader.js); wirft, wenn
  // keiner ankommt, sonst nennt data.failed die fehlenden Entitäten.
  async function fetchChartData(spec, {base = '', stichtag = null, widthPx = 0, have = null} = {}) {
    const {range, continuous, entityIds, chartType, timeline, compare} = spec;
    // Fester Zeitraum des Charts (saved_charts.period_anchor, JJJJ-MM-TT):
    // dieselbe Umrechnung in einen Versatz wie im Chart-Editor, damit Kachel
    // und Chart-Seite dieselbe Periode zeigen. Ohne Anker die laufende.
    let offset = 0;
    if (spec.periodAnchor) {
      const [y, m, d] = spec.periodAnchor.split('-').map(Number);
      offset = PeriodNavigation.offsetForRange(range, PeriodNavigation.dayAnchor(y, m, d));
    }
    const wantHeatmap = chartType === 'heatmap' && StateEntities.SERVER_SHARE_RANGES.includes(range);
    const wantColumns = timeline && StateEntities.COLUMN_RANGES.includes(range);
    const styleOf = id => (spec.seriesStyle && spec.seriesStyle[id]) || {};
    const url = (ids, {extra = {}, withCompare = true} = {}) => {
      const params = new URLSearchParams({
        entity_ids: ids.join(','), range, offset: String(offset), continuous: String(continuous),
        raw: String(timeline),
      });
      const grouping = groupingOf(spec);
      if (grouping !== 'auto') params.set('bucket', String(grouping));
      // Linie oder Balken je Serie; ohne Eintrag gilt die Entitätsart (Zähler Balken, Messwert Linie).
      const kinds = ids.filter(id => styleOf(id).kind).map(id => `${id}:${queryKind(styleOf(id).kind)}`);
      if (kinds.length) params.set('kinds', kinds.join(','));
      // Schalter als Dauer, Anzahl oder beides; ohne Eintrag gilt der Anzeigemodus der Entität (ROADMAP 1.74).
      const metrics = ids.filter(id => spec.seriesStyle && spec.seriesStyle[id] && spec.seriesStyle[id].metric)
        .map(id => `${id}:${spec.seriesStyle[id].metric}`);
      if (metrics.length) params.set('metrics', metrics.join(','));
      // Ein fester Zeitraum bleibt fest, der Stichtag gilt nur für die übrigen.
      if (!spec.periodAnchor && stichtag) params.set('at', stichtag);
      if (compare && withCompare) {
        params.set('compare', 'true');
        params.set('compare_mode', compare.mode);
        if (compare.longterm) params.set('previous_years', String(compare.years));
      }
      for (const [key, value] of Object.entries(extra)) params.set(key, value);
      return `${base}/api/query-multi?${params}`;
    };
    const urls = {main: ids => url(ids)};
    // Heatmap: zusätzlich die Zellen (Wochentag x Stunde), wie im Chart-Editor.
    // Zu kurze Zeiträume fallen in viewTypeFor() auf den Standard zurück.
    if (wantHeatmap) urls.heatmap = ids => url(ids, {extra: {heatmap: 'true'}, withCompare: false});
    // Zeitstrahl in Jahr/Dekade: zusätzlich Spalten vom Server, so breit wie die Kachel,
    // wie im Chart-Editor. Sie ersetzen die Rohabschnitte, wenn deren Abfrage abbricht.
    if (wantColumns) {
      const px = String(Math.max(60, Math.round(widthPx - 10)));
      urls.columns = ids => url(ids, {extra: {columns: 'true', px}, withCompare: false});
    }
    // have: bisherige Daten mit ausgefallenen Serien, dann werden nur diese geholt. Hat inzwischen ein neuer Tag
    // begonnen, passen alt und neu nicht auf eine Achse: alles neu.
    let result = await window.SeriesLoader.load({ids: have ? have.failed : entityIds, urls, rolling: continuous});
    if (have && result.data && !continuous && result.data.window_start !== have.window_start) {
      have = null;
      result = await window.SeriesLoader.load({ids: entityIds, urls, rolling: continuous});
    }
    // Gar nichts geladen ist ein Fehler und nicht "keine Daten": sonst zeigte die Kachel bei einem 413/422/500 "Keine Daten".
    if (!result.data && !have) throw new Error(`HTTP ${result.status}`);
    const data = have ? window.SeriesLoader.join(entityIds, [...(result.data ? [result.data] : []), have]) : result.data;
    // Teilausfall: failed lohnt einen neuen Versuch, limited sind zu viele Rohwerte. Die Karte bekommt beides vom Server.
    data.failed = result.failed;
    data.limited = [...((have && have.limited) || []), ...result.limited];
    // Name der Anzahl-Linie neben der Dauer folgt dem (umbenennbaren) Namen der Dauer-Serie.
    for (const entry of data.series || []) {
      if (entry.base_entity_id) entry.friendly_name = `${(spec.entityNames && spec.entityNames[entry.base_entity_id]) || entry.base_name} · ${t('Anzahl')}`;
    }
    return data;
  }

  // Zustände lassen sich nur unter sich darstellen (wie im Chart-Editor):
  // steht etwas anderes im Chart, fallen sie heraus.
  function prepareSeries(data) {
    const loaded = data.series || [];
    const foreign = loaded.some(s => s.aggregation_type && s.aggregation_type !== 'state');
    return foreign ? loaded.filter(s => s.aggregation_type !== 'state') : loaded;
  }

  const hasData = series => series.some(s => (s.points && s.points.length) || (s.columns && s.columns.length));

  // Nur Zustände und keine Ansicht gewählt: je Zeitraum der Standard, wie im
  // Chart-Editor (Zeitstrahl bis zur Woche, danach Anteile).
  function viewTypeFor(spec, series) {
    const {chartType, range} = spec;
    const heatmapTooShort = chartType === 'heatmap' && !StateEntities.SERVER_SHARE_RANGES.includes(range);
    return (chartType === 'auto' || heatmapTooShort) && series.every(s => s.aggregation_type === 'state')
      ? StateEntities.defaultMode(range) : chartType;
  }

  // Darstellung je Serie für die Abfrage: „Fläche“ ist dort eine Linie, die Füllung kommt erst beim Zeichnen.
  const queryKind = kind => (kind === 'area' ? 'line' : kind);

  // --- Gruppierung und Balkenstufen der Bereiche ------------------------------------------------------------------
  // Wirksame feste Gruppierung eines Charts: 'auto', 'raw' oder Sekunden. Dieselbe Regel wie chart_grouping() in
  // chart_types.py, das der Karte die Daten liefert.
  function groupingOf(spec) {
    const {ChartAreas} = window;
    if (!ChartAreas || !ChartAreas.grouping || spec.compare || spec.resolutionPreset === 'full') return 'auto';
    if (['timeline', 'donut', 'shares', 'changes', 'heatmap'].includes(spec.chartType)) return 'auto';
    const step = ChartAreas.grouping(spec.chartAreas);
    return ChartAreas.groupingLock(step, {range: spec.range, series: spec.entityIds.length}) ? 'auto' : step;
  }

  // Name einer Stufe ('auto', 'raw', Sekunden) oder Schrittweite ({seconds} | {days} | {months}), kurz für Menü und Titel.
  function stepLabel(step) {
    if (step === 'auto') return t('Automatisch');
    if (step === 'raw') return t('Roh');
    const {seconds = 0, days = 0, months = 0} = typeof step === 'number' ? window.ChartAreas.stepOf(step) : step;
    if (days) return days === 7 ? t('1 Woche') : t('1 Tag');
    if (months) return {1: t('1 Monat'), 3: t('3 Monate'), 12: t('1 Jahr'), 24: t('2 Jahre')}[months];
    return seconds < 3600 ? t('{n} min', {n: seconds / 60}) : t('{n} Std', {n: seconds / 3600});
  }

  // Je Bereich, wofür ein Balken steht: Summe, bei Messwerten Durchschnitt. '' ohne Balken oder mit verschiedenen Stufen.
  // bars: [{step, mean, item: {areaId}}].
  function barNotes(areas, bars) {
    return areas.map(area => {
      const own = bars.filter(bar => bar.item.areaId === area.id);
      const labels = [...new Set(own.map(bar => stepLabel(bar.step)))];
      if (labels.length !== 1) return '';
      const step = labels[0];
      if (own.every(bar => bar.mean)) return t('Ø je {step}', {step});
      return own.some(bar => bar.mean) ? t('je {step}', {step}) : t('Σ je {step}', {step});
    });
  }

  // --- Mehrere Bereiche (Roadmap 1.100) ---------------------------------------------------------------------------
  // Gezeichnete Bereiche mit ihren Serien, leer = ein Chart wie immer. Dieselbe Regel wie drawnAreas() in
  // chart_editor.js. Ohne chart-areas.js (Karte, die das Modul noch nicht lädt) gibt es keine Bereiche.
  const areaOwner = s => s.base_entity_id || s.entity_id;  // die Anzahl-Linie eines Schalters liegt bei ihrer Dauer
  function drawnAreas(spec, series) {
    const {ChartAreas} = window;
    if (!ChartAreas || !ChartAreas.active(spec.chartAreas)) return [];
    const {blocking} = ChartAreas.conflicts({
      areas: spec.chartAreas, longterm: !!spec.compare && spec.compare.longterm, yearsCompare: !!spec.compare && spec.compare.yearsCompare, horizontal: spec.horizontal, resolutionPreset: spec.resolutionPreset,
    });
    if (blocking.length) return [];
    return ChartAreas.resolve(spec.chartAreas, [...new Set(series.map(areaOwner))]).filter(area => !area.empty);
  }
  const areaIdOf = areas => {
    const ids = new Map(areas.flatMap(area => area.members.map(id => [id, area.id])));
    return s => ids.get(areaOwner(s));
  };

  // Zeile unter der Zeitachse für „+2 Bereiche“.
  const AREA_NOTE_PX = 16;
  // Bereiche, die in die Höhe passen, und die Höhe, die ihnen bleibt.
  function fitAreas(areas, height) {
    const {ChartAreas} = window;
    const room = height - ChartAreas.AXIS_PX;
    let {shown, hidden} = ChartAreas.fit(areas, room);
    if (hidden) ({shown, hidden} = ChartAreas.fit(areas, room - AREA_NOTE_PX));
    return {shown, hidden, height: hidden ? height - AREA_NOTE_PX : height};
  }

  // Chart -> {ctx, width, height} der zuletzt gezeichneten Bereiche; ohne Eintrag ist das Chart ungeteilt.
  const areaCharts = new WeakMap();
  const areaHooks = new WeakSet();
  let areaText = null;

  // Breite der Beschriftungen je Y-Achse, wie AxisFit.labelWidth() auf der Chart-Seite (die Karte hat axis-fit.js nicht).
  function axisLabelWidths(chart) {
    areaText ||= document.createElement('canvas').getContext('2d');
    return chart.getModel().queryComponents({mainType: 'yAxis'}).map(axis => {
      areaText.font = axis.getModel('axisLabel').getFont();
      return Math.max(0, ...axis.axis.getViewLabels().map(label => areaText.measureText(label.formattedLabel).width));
    });
  }

  // Zeichnet die Bereiche neu, mit den Serien, die in der Legende gerade an sind.
  function redrawAreas(chart) {
    const state = areaCharts.get(chart);
    if (!state || chart.isDisposed()) return;
    const selected = chart.getOption().legend?.[0]?.selected || {};
    const hiddenSet = new Set(Object.keys(selected).filter(name => selected[name] === false));
    draw(chart, {...state.ctx, hiddenSet, spec: {...state.ctx.spec, animation: false}});
  }

  // Wie viele Bereiche passen, hängt an der Höhe, die Ränder hängen an den Beschriftungen. Beides ändert sich auch ohne
  // neues Zeichnen durch die Hülle: Größe, Legende (ein Stapel rückt nach, die Skala folgt), nachgeladene Schrift.
  function hookAreas(chart) {
    if (areaHooks.has(chart)) return;
    areaHooks.add(chart);
    const resize = chart.resize.bind(chart);
    chart.resize = (...args) => {
      const result = resize(...args);
      const state = areaCharts.get(chart);
      if (state && (state.width !== chart.getWidth() || state.height !== chart.getHeight())) redrawAreas(chart);
      return result;
    };
    ['legendselected', 'legendunselected'].forEach(type => chart.on(type, () => redrawAreas(chart)));
    if (document.fonts && document.fonts.status === 'loading') document.fonts.ready.then(() => redrawAreas(chart));
  }

  // Schmale Charts zeigen je Seite nur eine Y-Achse, sonst bleibt zwischen den Achsen kein Platz für die Kurven.
  // Nur am Handy: Auf einem breiten Bildschirm dürfen schmale Kacheln alle Achsen behalten.
  const NARROW_AXES_PX = 640;
  const narrowScreen = () => typeof window === 'undefined' || !window.matchMedia
    || window.matchMedia(`(max-width: ${NARROW_AXES_PX}px)`).matches;
  const isNarrow = width => width > 0 && width <= NARROW_AXES_PX && narrowScreen();
  function surplusAxes(count, width) {
    return isNarrow(width) ? Math.max(0, count - 2) : 0;
  }
  // Zusatz zu axisLabel einer Zeitachse: hideOverlap blendet erst aus, was sich berührt. Auf schmalen Charts stünden die
  // Datumsangaben einer Woche sonst ohne sichtbaren Abstand nebeneinander.
  const labelGap = width => (isNarrow(width) ? {minMargin: 8} : {});
  // Achsen und Ränder für diese Breite, zum Einmischen in die Option (auch zurück, wenn das Chart breiter wird). Ab der
  // dritten Achse nur ausgeblendet: ECharts skaliert die Serien weiter mit ihr. containLabel rechnet Name und
  // Beschriftung trotz show: false mit, deshalb sind beide einzeln aus.
  // yAxis: Achsen des breiten Charts, wide/narrow: grid mit allen bzw. mit einer Achse je Seite.
  function axisFrame({yAxis, wide, narrow}, width) {
    const surplus = surplusAxes(yAxis.length, width);
    return {
      grid: surplus ? narrow : wide,
      yAxis: yAxis.map((axis, i) => {
        const hidden = surplus > 0 && i > 1;
        return {show: !hidden, surplus: hidden, name: hidden ? '' : axis.name, offset: hidden ? 0 : axis.offset, axisLabel: {show: !hidden}};
      }),
    };
  }

  // Dasselbe für eine Option vor dem ersten Zeichnen. Gibt die Zahl der Achsen zurück, die keinen Platz haben.
  function fitAxes(option, frame, width) {
    const surplus = surplusAxes(frame.yAxis.length, width);
    if (surplus) {
      const fitted = axisFrame(frame, width);
      option.grid = {...option.grid, ...fitted.grid};
      option.yAxis = option.yAxis.map((axis, i) => ({...axis, ...fitted.yAxis[i], axisLabel: {...axis.axisLabel, ...fitted.yAxis[i].axisLabel}}));
    }
    return surplus;
  }

  // Chart -> {frame, surplus} der zuletzt gezeichneten Achsen; nur mit mehr als zwei Einheiten.
  const axisCharts = new WeakMap();
  const axisHooks = new WeakSet();
  function hookAxes(chart) {
    if (axisHooks.has(chart)) return;
    axisHooks.add(chart);
    const resize = chart.resize.bind(chart);
    chart.resize = (...args) => {
      const result = resize(...args);
      const state = axisCharts.get(chart);
      const surplus = state ? surplusAxes(state.frame.yAxis.length, chart.getWidth()) : 0;
      if (state && state.surplus !== surplus) {
        state.surplus = surplus;
        chart.setOption(axisFrame(state.frame, chart.getWidth()));
      }
      return result;
    };
  }

  // Zeichnet das Chart. ctx: spec (readSpec), data (fetchChartData), series
  // (prepareSeries), viewType (viewTypeFor), multiYear (tileMultiYear oder
  // null), hiddenSet (per Legende ausgeblendete Serien oder undefined) und
  // style (computed style, aus dem die Farben gelesen werden — Canvas kennt
  // keine CSS-Variablen).
  function draw(chart, ctx) {
    const {spec, data, viewType, multiYear, hiddenSet, style} = ctx;
    // Mehrere Bereiche: Ein offener Tooltip muss vor dem Ersetzen der Option zu sein (siehe render() in chart_editor.js).
    if (areaCharts.delete(chart)) chart.dispatchAction({type: 'hideTip'});
    axisCharts.delete(chart);
    // Kompatible Einheiten (Wh/kWh, W/kW) teilen sich eine Achse; die Legende
    // oben berechnet ihre Kennzahlen weiter aus den Originalserien.
    let series = NumberFormat.harmonizeUnits(ctx.series);
    const {
      entityNames, colorFor, range, resolutionPreset, dynamicYAxis, animation, timeline, donut,
      donutAggregation, effectiveDecimals, showValues, averageLine, averageStyle, areaFill,
      showPoints, stacked, normalize, stackGroups, seriesStyle, thresholds, horizontal, heatmapStates, compare,
    } = spec;
    const borderColor = style.getPropertyValue('--border').trim();
    const inkFaint = style.getPropertyValue('--ink-faint').trim();
    const inkMuted = style.getPropertyValue('--ink-muted').trim();
    const surface = style.getPropertyValue('--surface').trim();

    // Zeitstrahl statt Linie/Balken — eigener, kompakter Renderpfad (analog
    // renderTimelineMulti() in chart_editor.html), springt hier komplett aus
    // der Linie-/Balken-Aufbereitung unten heraus, die bei AN/AUS-Intervallen
    // ohnehin keinen Sinn ergäbe.
    if (multiYear) {
      renderTileMultiYear(chart, multiYear, series[0], {
        effectiveDecimals, animation, style, borderColor, inkFaint, inkMuted, surface,
        hiddenSet,
      });
      return;
    }
    if (compare?.yearsCompare) {
      renderTileYearsCompare(chart, series, compare, data, {
        entityNames, colorFor, effectiveDecimals, animation, style, borderColor, inkFaint, inkMuted, surface,
        hiddenSet,
      });
      return;
    }
    if (viewType === 'heatmap' && series.some(s => s.aggregation_type === 'state')) {
      renderTileStateHeatmap(chart, series, entityNames, animation, heatmapStates);
      return;
    }
    if (['shares', 'changes'].includes(viewType) && series.some(s => s.aggregation_type === 'state')) {
      renderTileStateBars(chart, series, entityNames, data, range, viewType, animation);
      return;
    }
    if (timeline || viewType === 'timeline') {
      renderTileTimeline(chart, series, entityNames, data, range, animation, style, borderColor, inkFaint, surface, colorFor);
      return;
    }
    if (donut && series.some(s => s.aggregation_type === 'state')) {
      renderTileStateDonuts(chart, series, entityNames, data.window_end, style, surface);
      return;
    }
    if (donut && series.length === 1 && series[0].aggregation_type === 'switch') {
      renderTileOnOffDonut(chart, series[0], colorFor, data.window_start, data.window_end, style, surface, inkFaint);
      return;
    }
    if (donut) {
      renderTileDonut(chart, series, entityNames, colorFor, donutAggregation, effectiveDecimals, style, surface, hiddenSet);
      return;
    }

    // Mehrere Bereiche: Was nicht in die Höhe passt, entfällt von unten; seine Serien bleiben in der Legende.
    const {ChartAreas} = window;
    const allAreas = drawnAreas(spec, series);
    const fitted = allAreas.length ? fitAreas(allAreas, chart.getHeight()) : null;
    const areas = fitted ? fitted.shown : [];
    const areaOf = areaIdOf(areas);
    const areaIndex = s => (areas.length ? areas.findIndex(area => area.id === areaOf(s)) : undefined);
    if (fitted && fitted.hidden) series = series.filter(s => areaOf(s));

    // Eine Y-Achse je unterschiedlicher Einheit (genau wie auf der vollen
    // Chart-Seite, chart_editor.html) — ohne das teilen sich z. B. Watt- und
    // kWh-Werte dieselbe Achse, wodurch die kWh-Balken bei einer viel
    // größeren Watt-Spanne rechnerisch bei ~0 verschwinden, statt sichtbar zu
    // sein. Kompakt gehalten: kein Achsenname, nur die Zahl.
    // Schalter-Entitäten im Anzeigemodus "Zeit" (Dauer statt Rohsekunden)
    // bekommen wie in chart_editor.html einen eigenen synthetischen Achsen-
    // Schlüssel statt ihrer echten (meist leeren) unit — sonst teilten sie
    // sich fälschlich eine Achse mit unitlosen Standard-Entitäten und
    // erschienen dort in rohen Sekunden statt als Dauer (Achse UND Tooltip
    // kannten den Anzeigemodus bisher gar nicht, nur die HTML-Legende oben).
    const isDurationSeries = s => durationSeries(s, timeline);
    // Eine Linie mit „Eigene Achse“ (saved_charts.series_style) bekommt eine Achse für sich; der Schlüssel
    // trägt die Entität hinter einem Trennzeichen, die Achse zeigt davon nur die Einheit (axisUnit).
    const ownAxis = s => s.chart_type === 'line' && !!(seriesStyle && seriesStyle[s.entity_id] && seriesStyle[s.entity_id].axis === 'own');
    const isFilled = s => ((seriesStyle && seriesStyle[s.entity_id]) || {}).kind === 'area';
    // Mit mehreren Bereichen steht hinter einem zweiten Trennzeichen der Bereich: Achsen und Stapel zählen je Bereich.
    const unitKey = s => isDurationSeries(s) ? ' duration' : (ownAxis(s) ? `${s.unit}\u0001${s.entity_id}` : s.unit);
    const axisKey = s => areas.length ? `${unitKey(s) ?? ''}\u0002${areaOf(s)}` : unitKey(s);
    const axisUnitText = u => String(u == null ? '' : u).split(/[\u0001\u0002]/)[0];
    const units = [...new Set(series.map(axisKey))];
    // Auflösung "Voll" (Tag/Woche/Monat/Jahr) fasst den kompletten Zeitraum
    // zu genau EINEM Wert je Entität zusammen — ein Ranking-Vergleich, kein
    // Zeitverlauf. Jede Entität bekommt dafür eine eigene Kategorie auf der
    // Achse (ihr Anzeigename), siehe chart_editor.js (gleicher Name/
    // Kommentar dort für die ausführliche Begründung).
    const singleBucket = resolutionPreset === 'full';
    const horizontalActive = singleBucket && horizontal;
    // Wie chart_editor.js: "Gestapelt" nur ab zwei Balken-Serien UND
    // außerhalb von Auflösung "Voll" (dort hat jede Entität schon ihre
    // eigene Kategorie — eine gestapelte Kombination aller Entitäten in
    // EINER Kategorie wäre ein Widerspruch dazu), je Achse ein eigener
    // Stapel-Schlüssel statt eines globalen "total" (eine Kachel kann
    // mehrere Einheiten kombinieren, z. B. kWh und Dauer), und 100%-
    // Normierung nur auf Achsen, auf denen AUSSCHLIESSLICH Balken liegen —
    // eine mitgezeichnete Linie derselben Einheit stünde sonst auf einer
    // 0–100%-Skala, die für die gestapelten Balken gemeint ist.
    // Stapelschlüssel je Serie: ohne Stapel-Einstellung ein Stapel je Achse (wie bisher), mit
    // Stapeln nur die zugeordneten Balken je Stapel. Ein Stapel mit nur einer Balken-Serie
    // wirkt wie ein Einzelbalken (Schlüssel null).
    const stackMembers = (stackGroups && stackGroups.members) || {};
    const hasStackGroups = Object.keys(stackMembers).length > 0 || (((stackGroups && stackGroups.groups) || []).length > 0);
    // Bei Auflösung „Voll“ (eine Kategorie je Entität) stapelt nur, was einem Stapel zugeordnet
    // ist: jeder Stapel bekommt dann eine eigene Kategorie, ohne Stapel bleibt es der Ranking-Vergleich.
    const stackedActive = stacked && (!singleBucket || hasStackGroups) && series.filter(s => s.chart_type === 'bar').length >= 2;
    const stackKeys = series.map(s => {
      if (!stackedActive || s.chart_type !== 'bar') return null;
      if (!hasStackGroups) return 'bar-' + axisKey(s);
      const gid = stackMembers[s.entity_id];
      return gid ? 'bar-' + axisKey(s) + '-' + gid : null;
    });
    const stackNameOf = gid => ((stackGroups.groups || []).find(g => g.id === gid) || {}).name || t('Stapel');
    const keyCounts = new Map();
    stackKeys.forEach(k => { if (k) keyCounts.set(k, (keyCounts.get(k) || 0) + 1); });
    // Mit mehreren Bereichen steht ein Balken oft allein: Er ist dann ein Einzelbalken, seine Anteile wären immer 100 %.
    if (hasStackGroups || areas.length) stackKeys.forEach((k, i) => { if (k && keyCounts.get(k) < 2) stackKeys[i] = null; });
    const stackNameByKey = new Map();
    series.forEach((s, i) => { if (stackKeys[i] && hasStackGroups) stackNameByKey.set(stackKeys[i], stackNameOf(stackMembers[s.entity_id])); });
    // Kategorie je Serie bei „Voll“: Mitglieder eines Stapels teilen sich eine Kategorie (Name des
    // Stapels), jede übrige Serie hat ihre eigene (Entitätsname).
    const slotOf = [];
    const slotLabels = [];
    const slotForKey = new Map();
    series.forEach((s, i) => {
      const key = stackKeys[i];
      if (singleBucket && key) {
        if (!slotForKey.has(key)) { slotForKey.set(key, slotLabels.length); slotLabels.push(stackNameByKey.get(key) || ''); }
        slotOf[i] = slotForKey.get(key);
      } else {
        slotOf[i] = slotLabels.length;
        slotLabels.push(entityNames[s.entity_id] || s.friendly_name);
      }
    });
    // 100%-Normierung nur, wenn jeder Balken der Achse in einem Stapel liegt: sonst stünden
    // Prozent und absolute Werte auf einer Achse.
    const normalizeActive = stackedActive && normalize;
    const barOnlyAxis = new Set(
      units.filter(u => series.every((s, i) => axisKey(s) !== u || (s.chart_type === 'bar' && stackKeys[i])))
    );
    // Trägt eine Achse neben gestapelten Balken auch Balken ohne Stapel oder Linien, bleibt sie absolut
    // ("Balkenhöhe nach der Summe"): die Segmente zeigen ihren Anteil in %, die Summe steht über dem Balken.
    const shareAxis = new Set(normalizeActive
      ? units.filter(u => !barOnlyAxis.has(u) && series.some((s, i) => axisKey(s) === u && s.chart_type === 'bar' && stackKeys[i]))
      : []);
    // Strengste (kleinste) Nachkommastellen-Einstellung aller Entitäten einer
    // gemeinsamen Achse — dieselbe Regel wie in chart_editor.html.
    const unitDecimals = new Map();
    series.forEach(s => {
      const d = effectiveDecimals(s);
      if (d == null) return;
      const current = unitDecimals.get(axisKey(s));
      if (current == null || d < current) unitDecimals.set(axisKey(s), d);
    });
    // Abstand der Achsen nach der Breite ihrer Beschriftung, am größten Wert der Achse geschätzt (Parität mit
    // chart_editor.js; die Kachel zeigt die Einheit am Achsennamen, die Beschriftung nur die Zahl).
    const axisMaxAbs = new Map();
    series.forEach(s => {
      const peak = Math.max(0, ...(s.points || []).map(p => Math.abs(p.value)).filter(Number.isFinite));
      axisMaxAbs.set(axisKey(s), Math.max(axisMaxAbs.get(axisKey(s)) || 0, peak));
    });
    const axisWidths = units.map(u => Math.max(46, Math.round(fmtCompactNumber(axisMaxAbs.get(u) || 0, unitDecimals.get(u)).length * 6.5 + 20)));
    const axisOffset = i => { let sum = 0; for (let j = i - 2; j >= 0; j -= 2) sum += axisWidths[j]; return sum; };
    const sideAxes = side => units.map((_u, i) => i).filter(i => (i % 2 === 0) === (side === 'left'));
    const sideWidth = side => sideAxes(side).reduce((sum, i) => sum + axisWidths[i], 0);
    // Mehrere Achsen auf einer Seite: containLabel schneidet die äußere ab, dann gilt der geschätzte Platz aller
    // Achsen der Seite als Rand.
    const multiAxisSide = !horizontalActive && (sideAxes('left').length > 1 || sideAxes('right').length > 1);
    const yAxis = units.map((u, i) => {
      const decimals = unitDecimals.get(u);
      const isDuration = axisUnitText(u) === ' duration';
      // Balken zeichnen immer von der Null-Basislinie zum Wert — liegt eine
      // auto-skalierte Achse (scale:true, min/max undefined) nicht bei 0,
      // ragt der Balken optisch über den unteren Achsenrand hinaus statt
      // sauber auf der x-Achse zu stehen. "Dynamische Y-Achse" gilt deshalb
      // nur für Achsen, auf denen ausschließlich Linien-Serien liegen —
      // je Achse geprüft, da eine Kachel mehrere Einheiten/Achsen mischen kann.
      const axisHasBar = series.some(s => axisKey(s) === u && s.chart_type === 'bar');
      // Eine Anzahl beginnt immer bei 0, siehe chart_editor.js.
      const isCountAxis = series.some(s => s.source_type && axisKey(s) === u);
      const axisDynamic = dynamicYAxis && !axisHasBar && !isCountAxis;
      // Prozent-Achse (100%-Normierung) — immer fest 0–100, unabhängig von
      // "Dynamische Y-Achse", siehe chart_editor.js (gleiche Begründung).
      const isPercentAxis = normalizeActive && barOnlyAxis.has(u);
      // Eigene Achse einer Linie: Beschriftung in der Serienfarbe, damit klar bleibt, zu welcher Linie sie gehört.
      const ownSeries = series.find(s => ownAxis(s) && axisKey(s) === u);
      const axisInk = ownSeries ? colorFor(ownSeries.entity_id) : inkFaint;
      return {
        type: 'value',
        position: i % 2 === 0 ? 'left' : 'right',
        offset: axisOffset(i),
        min: isPercentAxis ? 0 : (axisDynamic ? undefined : value => Math.min(0, value.min)),
        max: isPercentAxis ? 100 : (axisDynamic ? undefined : value => Math.max(0, value.max)),
        // Siehe chart_editor.html: ohne scale:true erzwingt ECharts bei einer
        // value-Achse per Default immer die Einbindung der Null, auch bei
        // undefined min/max — "Dynamische Y-Achse" hätte sonst keine
        // sichtbare Wirkung.
        scale: isPercentAxis ? false : axisDynamic,
        // Achse der Einschaltungen: nur ganze Zahlen als Teilung.
        ...(isCountAxis ? {minInterval: 1} : {}),
        // Einheit am Achsennamen (oben an der Achse) wie auf der Chart-Seite — die Beschriftung bleibt kurz, damit
        // der Rand der kleinen Kachel nicht wächst.
        name: isPercentAxis ? '%' : (isDuration ? '' : axisUnitText(u)),
        nameLocation: 'end',
        nameTextStyle: {fontSize: scaledFont(10), color: axisInk, align: i % 2 === 0 ? 'left' : 'right'},
        axisLabel: {
          fontSize: scaledFont(10), color: axisInk,
          formatter: v => isPercentAxis ? `${fmtCompactNumber(v, 0)} %` : (isDuration ? NumberFormat.fmtDuration(v) : fmtCompactNumber(v, decimals)),
        },
        axisLine: {show: false},
        axisTick: {show: false},
        splitLine: {show: i === 0, lineStyle: {color: borderColor, type: 'dashed'}},
      };
    });
    // "Ausrichtung: Horizontal" tauscht Kategorie- und Werte-Achse — dasselbe
    // Position-Remapping wie chart_editor.js (siehe dortiger Kommentar).
    const xAxisForHorizontal = horizontalActive
      ? yAxis.map((axis, i) => ({...axis, position: i % 2 === 0 ? 'bottom' : 'top'}))
      : null;
    // Kategorie-Achse für singleBucket — Entitätsnamen statt Zeit-Ticks.
    const categoryAxisObj = singleBucket ? {
      type: 'category',
      data: slotLabels,
      axisTick: {show: false},
      axisLine: {show: false, onZero: false},
      axisLabel: {
        fontSize: scaledFont(10), color: inkFaint,
        width: horizontalActive ? 120 : 60,
        overflow: 'truncate',
        rotate: horizontalActive ? 0 : 28,
      },
    } : null;

    // Erste Serie mit genug angezeigten (resamplePoints()-) Punkten bestimmt
    // die Tooltip-Zeitstempel-Form (fmtTooltipTimestamp) — dieselbe Logik wie
    // chart_editor.html. Aus den resampelten, nicht den rohen Server-Punkten:
    // bei manuell gesetzter Auflösung (Kachel-Auflösung ungleich "auto")
    // resamplePoints() clientseitig gröber, die rohen Punkte wären dann
    // feiner als das, was im Tooltip tatsächlich zu sehen ist. Erst innerhalb
    // der Schleife unten gesetzt (dort liegen die resampelten displayPoints
    // vor), hier nur deklariert.
    let tooltipBucketSeconds = null;

    // Erster Durchgang: je Serie die anzuzeigenden Punkte berechnen (wie
    // bisher) — VOR dem eigentlichen Kachel-Aufbau, damit die 100%-
    // Normierung unten die Werte ALLER Serien einer Achse zum selben Bucket
    // kennt, bevor die erste Serie fertig gebaut wird.
    const grouping = groupingOf(spec);
    // Eine Anzahl kommt je Abschnitt des Schalters, auch wenn sie sonst ein Zähler ist.
    const areaBarStep = s => (!areas.length || s.chart_type !== 'bar' ? null : grouping === 'auto'
      ? barResolution(range, resolutionPreset, s.source_type || s.aggregation_type) : {step: ChartAreas.stepOf(grouping), preset: 'auto'});
    const prepared = series.map((s, i) => {
      // Die Punkte, über die der Durchschnitt geht: das GEZEICHNETE, aber
      // ohne den Halte-Punkt, den der Linien-Zweig unten bis window_end
      // anhängt — der ist eine Wiederholung des letzten Werts und würde
      // ihn doppelt zählen.
      if (singleBucket) {
        // resamplePoints() kennt nur "medium"/"coarse" (RESOLUTION_SECONDS),
        // für "full" gibt sie unverändert alle Rohpunkte zurück — ohne diesen
        // eigenen Zweig würde jeder einzelne Bucket-Punkt als eigener
        // Tooltip-Eintrag auf der eigenen Kategorie (x=i) landen, statt zu
        // einem einzigen Balkenwert für den ganzen Zeitraum zusammengefasst
        // zu werden (sichtbar als lange Dopplung im Tooltip). Dieselbe Summe-
        // vs.-Durchschnitt-Regel wie in den Legenden-Kennzahlen oben.
        const rawValues = (s.points || []).map(p => p.value).filter(Number.isFinite);
        if (!rawValues.length) return {lineData: [], averageValues: [], rawPoints: []};
        const isSumType = s.aggregation_type === 'counter' || s.aggregation_type === 'switch';
        const aggregate = isSumType
          ? rawValues.reduce((sum, v) => sum + v, 0)
          : rawValues.reduce((sum, v) => sum + v, 0) / rawValues.length;
        return {
          // x-Position ist die EIGENE Kategorie dieser Entität (ihre Position
          // in series, s. slotOf), nicht mehr 0 für alle — seit
          // jede Entität ihre eigene Kategorie bekommt (s. o.).
          lineData: [[slotOf[i], aggregate, s.unit, effectiveDecimals(s), isDurationSeries(s)]],
          averageValues: [aggregate],
          rawPoints: [{ts: data.window_start, value: aggregate}],
        };
      }
      const displayPoints = resamplePoints(
        s.points, range, (areaBarStep(s) || {preset: resolutionPreset}).preset, s.aggregation_type, data.window_start
      );
      if (tooltipBucketSeconds == null) {
        tooltipBucketSeconds = detectResolutionSeconds(displayPoints);
      } else if (areas.length) {
        // Ein gemeinsamer Tooltip für alle Bereiche: die feinste Serie bestimmt, wie genau er die Zeit nennt.
        tooltipBucketSeconds = Math.min(tooltipBucketSeconds, detectResolutionSeconds(displayPoints) ?? Infinity);
      }
      const lineData = displayPoints.map(p => [p.ts * 1000, p.value, s.unit, effectiveDecimals(s), isDurationSeries(s)]);
      const averageValues = displayPoints.map(p => p.value);
      // Kein Haltepunkt bis zum Fensterende bei der Anzahl (source_type): sie gilt nur je Zeitfenster.
      if (s.chart_type === 'line' && !s.source_type && lineData.length && data.window_end != null
          && lineData[lineData.length - 1][0] < data.window_end * 1000) {
        const last = lineData[lineData.length - 1];
        lineData.push([data.window_end * 1000, last[1], last[2], last[3], last[4]]);
      }
      // rawPoints (ohne Halte-Punkt) für den gleitenden Durchschnitt — dieselbe
      // Begründung wie bei averageValues: der Halte-Punkt wiederholt nur den
      // letzten Wert und würde das Fenster am Rand verfälschen.
      return {lineData, averageValues, rawPoints: displayPoints};
    });
    // x (ms-Zeitstempel bzw. 0 bei singleBucket) -> Summe je Stapel, nur für
    // tatsächlich normierte reine Balken-Achsen (barOnlyAxis, s. o.).
    const axisTotals = new Map();
    // Stapel auf einer absoluten Achse (shareAxis): ihre Summen beschriften nur, die Höhe bleibt.
    const shareTotals = new Map();
    // Mit mehreren Bereichen rechnet ChartAreas.barLayout() die Anteile, und zwar aus den gezeigten Serien.
    if (normalizeActive && !areas.length) {
      series.forEach((s, i) => {
        const u = axisKey(s);
        if (!stackKeys[i] || s.chart_type !== 'bar' || !(barOnlyAxis.has(u) || shareAxis.has(u))) return;
        if (!axisTotals.has(stackKeys[i])) axisTotals.set(stackKeys[i], new Map());
        if (shareAxis.has(u)) shareTotals.set(stackKeys[i], axisTotals.get(stackKeys[i]));
        const totals = axisTotals.get(stackKeys[i]);
        prepared[i].lineData.forEach(p => totals.set(p[0], (totals.get(p[0]) || 0) + p[1]));
      });
    }
    // Letzter Balken-Index je Stapel — nur der bekommt beim Stapeln abgerundete
    // obere Ecken (das oberste, sichtbare Ende des Stapels), statt wie im
    // gruppierten Fall JEDES Segment einzeln abzurunden.
    const lastBarIndexForStack = new Map();
    stackKeys.forEach((k, i) => { if (k) lastBarIndexForStack.set(k, i); });

    // Gesammelt statt direkt in echartsSeries gepusht — series.map() liefert
    // genau ein Element je Durchlauf, die Trendlinie ist aber eine
    // ZUSÄTZLICHE, eigenständige Serie (siehe showRollingAverage unten).
    const rollingSeries = [];
    // Linien- und Balken-Serien, deren Tooltip-Zeile auch ohne eigenen Punkt am
    // Cursor erscheint (tooltip-hold.js, gleiche Regel wie chart_editor.js).
    const holdSeries = [];
    // „Kurve einfärben“ der Schwellen (applyThresholds()), je Serie ein Eintrag.
    const visualMaps = [];
    // Balken der Bereiche, siehe ChartAreas.barLayout().
    const areaBars = [];
    // Zahlen an diesen Balken, undefined ohne (Parität zu chart_editor.js).
    const areaBarLabel = (s, {stacked, share, pale}) => {
      if (!showValues && share !== 'label') return undefined;
      const fontSize = scaledFont(10);
      const fontFamily = style.getPropertyValue('--font-mono');
      const valueText = value => (isDurationSeries(s) ? NumberFormat.fmtDuration(value) : fmtCompactNumber(value, effectiveDecimals(s)));
      return {
        stacked, pale, outline: share === 'label', fontSize, fontFamily, color: inkMuted,
        text: row => (!share ? valueText(row[4]) : Math.abs(row[7]) < 4 ? '' : `${fmtCompactNumber(row[7], 0)} %`), sum: share === 'label' ? valueText : undefined,
        measure: text => echarts.format.getTextRect(text, `${fontSize}px ${fontFamily}`).width,
      };
    };
    const areaBarSeries = label => ({
      type: 'custom', name: undefined, stack: undefined, label: undefined, labelLayout: undefined, clip: true, emphasis: {disabled: true},
      renderItem: label ? ChartAreas.barRenderer(label) : ChartAreas.renderBar, encode: {x: [0, 1], y: [2, 3], tooltip: 4}, data: [],
    });
    const echartsSeries = series.map((s, i) => {
      const color = colorFor(s.entity_id);
      const displayName = entityNames[s.entity_id] || s.friendly_name;
      const isStackedBar = !!stackKeys[i];
      // 100%-Normierung nur auf reinen Balken-Achsen und nur für Balken-
      // Serien — eine überlagerte Linie derselben Einheit bleibt unverändert
      // in Absolutwerten (barOnlyAxis enthält ihre Achse dann nicht).
      const axisNormalized = normalizeActive && isStackedBar && barOnlyAxis.has(axisKey(s));
      let lineData = prepared[i].lineData;
      const shareStack = normalizeActive && isStackedBar && shareAxis.has(axisKey(s));
      if (shareStack && !areas.length) {
        // Höhe bleibt absolut; Feld 8 trägt den Anteil am Stapel für Beschriftung und Tooltip.
        const totals = axisTotals.get(stackKeys[i]);
        lineData = lineData.map(p => {
          const total = totals.get(p[0]) || 0;
          return [p[0], p[1], p[2], p[3], p[4], null, null, null, total ? (p[1] / total) * 100 : 0];
        });
      }
      if (axisNormalized && !areas.length) {
        const totals = axisTotals.get(stackKeys[i]);
        // Felder 6/7 (Originaleinheit/-Nachkommastellen) stehen schon an
        // Position 2/3 des Ausgangs-Tupels — direkt übernommen statt erneut
        // nachgeschlagen. Feld 5: der Original-Absolutwert, nur für den
        // Tooltip (siehe formatter unten) — sonst verliert der Tooltip genau
        // die Zahl, die die Normierung aus dem Balken selbst entfernt.
        lineData = lineData.map(p => {
          const total = totals.get(p[0]) || 0;
          const pct = total ? (p[1] / total) * 100 : 0;
          return [p[0], pct, '%', 0, false, p[1], p[2], p[3]];
        });
      }
      // Gleitender Durchschnitt nur für Linien-Serien — dieselbe Begründung
      // wie chart_editor.js (eine Balken-Bucket-SUMME gleitend zu mitteln
      // ergäbe keine klar lesbare Aussage).
      const showRollingAverage = averageLine && !isStackedBar && (averageStyle === 'rolling' || averageStyle === 'rolling_only')
        && s.chart_type === 'line' && prepared[i].rawPoints.length >= 3;
      // „Nur gleitend“: die Rohlinie bleibt für den Tooltip in den Daten, wird aber nicht gezeichnet.
      const rollingOnly = showRollingAverage && averageStyle === 'rolling_only';
      const cfg = {
        // Angepasster Anzeigename (chart_editor.html, "Angezeigte Namen") hat
        // Vorrang vor dem Entität-eigenen friendly_name — dieselbe Regel wie
        // beim Rendern der vollen Chart-Seite (dort this.entityNames[entity_id]).
        name: displayName,
        type: s.chart_type,
        // Horizontal tauschen Kategorie- und Werte-Achse die Plätze (s.
        // xAxisForHorizontal oben) — dieselbe Umkehr wie chart_editor.js.
        xAxisIndex: horizontalActive ? units.indexOf(axisKey(s)) : areaIndex(s),
        yAxisIndex: horizontalActive ? 0 : units.indexOf(axisKey(s)),
        data: lineData,
        // ECharts liest data-Tupel bei Balken/Linien sonst POSITIONAL als
        // [x, y] — unabhängig davon, welche Achse gerade Kategorie- bzw.
        // Werte-Achse ist. lineData[0] ist immer der Kategorie-Index, [1] der
        // Wert; horizontal tauschen xAxis/yAxis ihre Rollen (s. o.), also muss
        // ECharts das explizit gesagt werden — sonst interpretiert es den
        // Kategorie-Index als x-Wert und den Messwert als Kategorie-Index
        // (Balken verschwinden, Werte-Achse skaliert auf ~Kategorien-Anzahl).
        encode: horizontalActive ? {x: 1, y: 0} : undefined,
        stack: stackKeys[i] || undefined,
        // Bei aktiver Trendlinie tritt die rohe Kurve zurück, bleibt aber
        // sichtbar — dieselbe Ergänzung-statt-Ersatz-Logik wie im Editor.
        lineStyle: {width: 2, color, opacity: rollingOnly ? 0 : (showRollingAverage ? 0.45 : 1), ...(spec.dashed && spec.dashed.has(s.entity_id) ? {type: 'dashed'} : {})},
        itemStyle: {color},
        // "Werte anzeigen" (Optionen-Menü) — Zahl direkt über jedem Balken/
        // Punkt, dieselbe Konvention wie entity_detail.html (ohne Einheit,
        // die steht schon an der Y-Achse). Gestapelt liegt das Label
        // INNERHALB des Segments (weiß) statt darüber — siehe chart_editor.js.
        label: {
          show: showValues || shareStack,
          position: isStackedBar ? 'inside' : (horizontalActive ? 'right' : 'top'),
          fontSize: scaledFont(10),
          color: isStackedBar ? '#fff' : inkMuted,
          // Schmale Balken: die Zahl ragt über den Rand, die Umrandung in der Segmentfarbe hält sie lesbar.
          textBorderColor: shareStack ? color : undefined,
          textBorderWidth: shareStack ? 2 : 0,
          formatter: params => params.value[8] != null
            // Anteil am Stapel; sehr schmale Segmente bleiben ohne Zahl, sie passt nicht hinein.
            ? (params.value[8] < 4 ? '' : `${fmtCompactNumber(params.value[8], 0)} %`)
            // Balken mit genau 0 bleiben ohne Zahl (Wallbox, Regen); klein gerundete Werte behalten ihre „0,0“.
            : s.chart_type === 'bar' && params.value[1] === 0 ? ''
            : (params.value[4]
              ? NumberFormat.fmtDuration(params.value[1])
              : fmtCompactNumber(params.value[1], params.value[3])),
        },
        // Gleich hohe, dicht stehende Balken (kleine Kacheln): die Zahlen mit Nachkommastelle liefen ineinander.
        // Ist die Zahl breiter als ihr Balken, steht jede zweite eine Zeile höher; alle Werte bleiben lesbar, und
        // in breiten Charts ändert sich nichts. moveOverlap (ECharts 5.5) rückt hier nichts, hideOverlap ließe Werte
        // weg. Gestapelte Labels liegen im Segment, waagerechte Balken haben die Zahl rechts daneben.
        labelLayout: (showValues && s.chart_type === 'bar' && !isStackedBar && !horizontalActive)
          ? (params) => (params.dataIndex % 2 === 1 && params.labelRect.width > params.rect.width * 1.1
            ? {dy: -params.labelRect.height} : {})
          : undefined,
        // Gilt jetzt auch für singleBucket: seit jede Entität ihre eigene
        // Kategorie hat, ist das der Normalfall eines Kategorie-Achsen-
        // Balkens, kein Sonderfall mehr (siehe chart_editor.js).
        barMaxWidth: 28,
        // Ein Balken auf einer Zeit-Achse (kein boundaryGap, s. u.) sitzt mit
        // seiner Mitte GENAU auf dem Bucket-Zeitstempel — beim ersten/letzten
        // Bucket liegt die Hälfte der Balkenbreite dadurch zwangsläufig knapp
        // jenseits von min/max und würde ohne dies hart am Kachelrand
        // abgeschnitten wirken. Bei singleBucket (echte Kategorie-Achse mit
        // eigener Bandbreite je Kategorie) entfällt dieses Problem.
        clip: singleBucket ? undefined : s.chart_type !== 'bar',
      };
      if (s.chart_type === 'line') {
        // Die Anzahl der Einschaltungen (source_type): Punkte statt Glättung und Fläche, siehe chart_editor.js.
        cfg.smooth = !s.source_type;
        if ((!showPoints && !s.source_type) || rollingOnly) cfg.symbol = 'none';
        // Dezente Füllfläche unter der Linie — macht eine einzelne Kurve auf
        // den ersten Blick lesbarer, stört bei mehreren überlagerten Serien
        // dank der niedrigen Deckkraft nicht. Abschaltbar (Optionen-Menü,
        // "Fläche"), Default an — siehe chart_editor.js.
        // „Fläche“ je Serie gilt unabhängig davon und ist kräftiger, sonst wäre sie daneben nicht zu erkennen.
        const filled = isFilled(s);
        if ((filled || areaFill) && !rollingOnly && !s.source_type) cfg.areaStyle = {color, opacity: filled ? 0.2 : 0.08};
      } else if (!isStackedBar) {
        cfg.itemStyle.borderRadius = [3, 3, 0, 0];
      } else if (lastBarIndexForStack.get(stackKeys[i]) === i) {
        // Nur das oberste Segment jedes Stapels abrunden — jedes einzelne
        // Segment abzurunden sähe wie mehrere getrennte Balken aus, nicht
        // wie ein durchgehender Stapel.
        cfg.itemStyle.borderRadius = [3, 3, 0, 0];
      }
      // Durchschnittslinie je Serie, in deren Farbe und auf deren y-Achse.
      // Ohne Einheit im Text: die Kachel beschriftet auch ihre Werte
      // (showValues) nur mit der Zahl, und der Platz ist hier knapper als auf
      // der Chart-Seite. Entschieden: im gestapelten Modus weggelassen —
      // dieselbe Begründung wie in chart_editor.js (eine Serie beginnt darin
      // nicht mehr bei 0).
      const durchschnitt = averageLine && !isStackedBar && averageStyle === 'flat'
        ? averageOf(prepared[i].averageValues) : null;
      if (durchschnitt !== null) {
        cfg.markLine = {
          silent: true,
          symbol: 'none',
          lineStyle: {color, type: 'dashed', width: 1},
          label: {
            position: 'insideEndTop',
            fontSize: scaledFont(10),
            color: inkMuted,
            formatter: () => `Ø ${fmtCompactNumber(durchschnitt, effectiveDecimals(s))}`,
          },
          data: [horizontalActive ? {xAxis: durchschnitt} : {yAxis: durchschnitt}],
        };
      }
      if (showRollingAverage) {
        const windowPoints = movingAverageWindow(prepared[i].rawPoints.length);
        const rollingData = movingAverage(prepared[i].rawPoints, windowPoints)
          .filter(p => p.value !== null)
          .map(p => (areas.length ? [p.ts * 1000, p.value, s.unit, effectiveDecimals(s), isDurationSeries(s)] : [p.ts * 1000, p.value]));
        // Der Tooltip der Bereiche nennt nur, was in holdSeries steht; sonst kommt die Zeile von ECharts.
        if (areas.length) holdSeries.push({seriesIndex: series.length + rollingSeries.length, name: `${displayName} (Ø gleitend)`, color, data: rollingData, bucket: false});
        // Eigene, zusätzliche Serie statt eines markLine/Umbaus der
        // Hauptserie — dieselbe Technik wie chart_editor.js. Nicht über die
        // Legende einzeln umschaltbar, sie gehört sichtbar zur Hauptserie.
        rollingSeries.push({
          name: `${displayName} (Ø gleitend)`,
          legendOwner: displayName,
          type: 'line',
          xAxisIndex: areaIndex(s),
          yAxisIndex: units.indexOf(axisKey(s)),
          data: rollingData,
          smooth: true,
          symbol: 'none',
          lineStyle: {width: 2.5, color},
          itemStyle: {color},
          z: 3,
        });
      }
      // Schwellen je Serie (ROADMAP 1.80): auf der Kachel ohne Beschriftung, dafür ist sie zu klein. Nicht bei
      // Anteilen (%), dort zeigt die Achse keine Werte der Serie mehr.
      if (thresholdsAllowed(s, timeline) && !shareStack && !axisNormalized) {
        applyThresholds(cfg, thresholdDecor((thresholds || {})[s.entity_id], {
          unit: s.unit, decimals: effectiveDecimals(s), factor: s.unit_factor, horizontal: horizontalActive,
          labels: false, stacked: isStackedBar, surface,
        }), i, visualMaps, areas.length && s.chart_type === 'bar' ? 4 : 1);
      }
      if (!singleBucket && !horizontalActive) {
        holdSeries.push({seriesIndex: i, name: displayName, color, data: lineData, bucket: s.chart_type === 'bar'});
      }
      if (areas.length && s.chart_type === 'bar') {
        const share = axisNormalized ? 'axis' : shareStack ? 'label' : undefined;
        const label = areaBarLabel(s, {stacked: isStackedBar, share});
        areaBars.push({
          axis: units.indexOf(axisKey(s)), label,
          index: i, name: displayName, stackKey: stackKeys[i], step: areaBarStep(s).step, mean: s.aggregation_type === 'standard',
          item: {
            areaId: areaOf(s), points: prepared[i].rawPoints, step: areaBarStep(s).step, origin: data.window_start,
            share,
          },
        });
        // Eigene Rechtecke statt type 'bar' und ohne Namen, Begründung in chart_editor.js (render()).
        Object.assign(cfg, areaBarSeries(label));
      }
      return cfg;
    });
    echartsSeries.push(...rollingSeries);
    // Vorjahr/Vorperiode als blassere, gestrichelte Nebenserie je Entität —
    // dieselbe Technik wie render() in chart_editor.js: um die exakte
    // Fensterdifferenz verschoben, nicht über den Array-Index zugeordnet.
    if (compare && !singleBucket) {
      // Gestapelte Balken: je Stapel ein eigener, blasser Vergleichsstapel ('<Schlüssel>-cmp') mit
      // denselben Segmenten; bei Anteilen (%) auf die eigene Summe normiert (Parität zu chart_editor.js).
      const compareResampled = s => resamplePoints(
        s.compare_points, range, (areaBarStep(s) || {preset: resolutionPreset}).preset, s.aggregation_type, s.compare_window_start
      );
      const compareStackKey = (s, i) => (stackKeys[i] && s.chart_type === 'bar' && s.compare_points && s.compare_points.length)
        ? stackKeys[i] + '-cmp' : null;
      const compareTotals = new Map();
      const lastCompareIndex = new Map();
      series.forEach((s, i) => {
        const key = compareStackKey(s, i);
        if (!key) return;
        lastCompareIndex.set(key, i);
        if (!normalizeActive || !barOnlyAxis.has(axisKey(s))) return;
        if (!compareTotals.has(key)) compareTotals.set(key, new Map());
        const totals = compareTotals.get(key);
        const points = compareResampled(s);
        const {toAxis} = window.ServerTime.compareShifter(points, data.window_start, s.compare_window_start);
        points.forEach(p => { const x = toAxis(p.ts); totals.set(x, (totals.get(x) || 0) + p.value); });
      });
      series.forEach((s, i) => {
        if (!s.compare_points || !s.compare_points.length) return;
        const color = colorFor(s.entity_id);
        const displayName = entityNames[s.entity_id] || s.friendly_name;
        let comparePoints = compareResampled(s);
        const {toAxis} = window.ServerTime.compareShifter(comparePoints, data.window_start, s.compare_window_start);
        const cmpStackKey = compareStackKey(s, i);
        const cmpNormalized = !!cmpStackKey && normalizeActive && barOnlyAxis.has(axisKey(s));
        // Mit mehreren Bereichen ohne Tage, die es im gezeigten Zeitraum nicht gibt, und nur bis zum Ende des eigenen Zeitraums
        // (Begründung in chart_editor.js).
        if (areas.length) comparePoints = comparePoints.filter(p => toAxis(p.ts) < (data.period_end ?? data.window_end) * 1000);
        const compareEndMs = Math.min(data.window_end * 1000, areas.length && s.compare_window_end != null ? toAxis(s.compare_window_end) : Infinity);
        const compareData = comparePoints.map(p => {
          const x = toAxis(p.ts);
          if (!cmpNormalized || areas.length) return [x, p.value, s.unit, effectiveDecimals(s), isDurationSeries(s)];
          const total = compareTotals.get(cmpStackKey).get(x) || 0;
          return [x, total ? (p.value / total) * 100 : 0, '%', 0, false, p.value, s.unit, effectiveDecimals(s)];
        });
        if (s.chart_type === 'line' && !s.source_type && compareData.length && data.window_end != null
            && compareData[compareData.length - 1][0] < compareEndMs) {
          const last = compareData[compareData.length - 1];
          compareData.push([compareEndMs, last[1], last[2], last[3], last[4]]);
        }
        const cmp = {
          name: `${displayName} (${compare.mode === 'year' ? t('Vorjahr') : t('Vorperiode')})`,
          legendOwner: displayName,
          type: s.chart_type,
          ...(areas.length ? {xAxisIndex: areaIndex(s)} : {}),
          yAxisIndex: units.indexOf(axisKey(s)),
          data: compareData,
          lineStyle: {width: 1.5, color: withOpacity(color, 0.5), type: 'dashed'},
          itemStyle: {color: withOpacity(color, 0.5)},
          barMaxWidth: 28,
          clip: s.chart_type !== 'bar',
        };
        if (s.chart_type === 'line') {
          cmp.smooth = true;
          if (!showPoints) cmp.symbol = 'none';
          const filled = isFilled(s);
          if (filled || areaFill) cmp.areaStyle = {color, opacity: filled ? 0.1 : 0.05};
        } else if (!cmpStackKey) {
          cmp.itemStyle.borderRadius = [3, 3, 0, 0];
        } else if (lastCompareIndex.get(cmpStackKey) === i) {
          cmp.itemStyle.borderRadius = [3, 3, 0, 0];
        }
        if (cmpStackKey) {
          cmp.stack = cmpStackKey;
          stackNameByKey.set(cmpStackKey, `${stackNameByKey.get(stackKeys[i]) || ''}${hasStackGroups ? ' ' : ''}(${compare.mode === 'year' ? t('Vorjahr') : t('Vorperiode')})`.trim());
        }
        if (showValues && s.chart_type === 'bar' && !cmpStackKey) {
          cmp.compareLabel = true;
          cmp.label = {...echartsSeries[i].label, opacity: 0.75};
        }
        if (areas.length) {
          // Zeile und Balken gleich hinter den eigenen, die Serie selbst steht am Ende.
          holdSeries.splice(holdSeries.findIndex(h => h.seriesIndex === i) + 1, 0, {
            seriesIndex: echartsSeries.length, name: cmp.name, color: cmp.itemStyle.color, data: compareData, bucket: s.chart_type === 'bar', compareOf: displayName, ownIndex: i,
          });
          if (s.chart_type === 'bar') {
            const {step} = areaBarStep(s);
            // Der gestapelte Vergleich bleibt wie im ungeteilten Chart ohne Zahlen.
            const label = cmpStackKey ? undefined : areaBarLabel(s, {pale: true});
            areaBars.splice(areaBars.findIndex(bar => bar.index === i) + 1, 0, {
              axis: units.indexOf(axisKey(s)), label,
              index: echartsSeries.length, name: displayName, stackKey: cmpStackKey, step, mean: s.aggregation_type === 'standard',
              item: {
                areaId: areaOf(s), points: comparePoints.map(p => ({ts: toAxis(p.ts) / 1000, value: p.value})), step,
                origin: data.window_start, share: cmpNormalized ? 'axis' : undefined,
              },
            });
            Object.assign(cmp, areaBarSeries(label));
          }
        }
        echartsSeries.push(cmp);
      });
      NumberFormat.fitCompareLabels(echartsSeries);
    }
    // Summe über jedem Stapel einer absoluten Achse: ein unsichtbares, leeres Segment obenauf, dessen
    // Beschriftung die Summe zeigt. Es liegt im selben Stapel und sitzt deshalb genau über dem Balken.
    shareTotals.forEach((totals, key) => {
      const last = series[lastBarIndexForStack.get(key)];
      echartsSeries.push({
        name: `Σ ${stackNameByKey.get(key) || ''}`.trim(),
        type: 'bar',
        isTotalHelper: true,
        silent: true,
        tooltip: {show: false},
        stack: key,
        xAxisIndex: horizontalActive ? units.indexOf(axisKey(last)) : undefined,
        yAxisIndex: horizontalActive ? 0 : units.indexOf(axisKey(last)),
        encode: horizontalActive ? {x: 1, y: 0} : undefined,
        data: [...totals.entries()].sort((a, b) => a[0] - b[0])
          .map(([x, total]) => [x, 0, last.unit, effectiveDecimals(last), isDurationSeries(last), null, null, null, null, total]),
        barMaxWidth: 28,
        itemStyle: {color: 'transparent'},
        label: {
          show: true,
          position: horizontalActive ? 'right' : 'top',
          fontSize: scaledFont(10),
          color: inkMuted,
          formatter: params => params.value[4]
            ? NumberFormat.fmtDuration(params.value[9])
            : fmtCompactNumber(params.value[9], params.value[3]),
        },
      });
    });
    padStackedSeries(echartsSeries);

    // ECharts' eigene Legende bleibt unsichtbar (show:false, wie in
    // chart_editor.html) — die sichtbare Legende ist das eigene HTML-Element
    // (renderLegend()), legend.selected/data existieren hier nur, damit
    // legendToggleSelect (setupLegendToggles()) überhaupt etwas zum
    // Umschalten hat.
    const legendSelected = {};
    // Begleitserien (Vorjahr/Vorperiode, gleitender Ø) folgen der Hauptserie
    // (legendOwner) — ausgeblendete Serie, ausgeblendete Vergleichswerte.
    echartsSeries.forEach(s => {
      if (s.type === 'custom') return;
      const key = s.legendOwner || s.name;
      legendSelected[s.name] = !hiddenSet || !hiddenSet.has(key);
    });

    if (areas.length) {
      // Balken haben keinen Namen und entfallene Bereiche keine Serie: Ihr Zustand steht nur hier (redrawAreas()).
      (hiddenSet || new Set()).forEach(name => { legendSelected[name] ??= false; });
      const shown = areaBars.filter(bar => legendSelected[bar.name] !== false);
      ChartAreas.barLayout(shown.map(bar => bar.item), shown.map(bar => bar.stackKey))
        .forEach((rows, n) => { echartsSeries[shown[n].index].data = rows; });
      ChartAreas.fitLabels(areaBars, bar => echartsSeries[bar.index].data);
    }
    const stackKeyOf = p => (areas.length ? (areaBars.find(bar => bar.index === p.seriesIndex) || {}).stackKey : (echartsSeries[p.seriesIndex] || {}).stack);
    // Zeilen des Tooltips über alle Bereiche: der Zeitpunkt vom Fadenkreuz, die Werte aus holdSeries (siehe areaParams()
    // in chart_editor.js).
    // Anteile (%) stehen im Rechteck, die Zeile bekommt sie wie ohne Bereiche.
    const withShare = ({seriesIndex, data: row}, rect) => {
      const {share} = areaBars.find(bar => bar.index === seriesIndex).item;
      if (!share) return row;
      const [x, value, unit, decimals] = row;
      return share === 'axis' ? [x, rect[7], '%', 0, false, value, unit, decimals] : [...row.slice(0, 5), null, null, null, rect[7]];
    };
    const areaParams = (allParams, visible) => {
      const pointer = chart.getModel().getComponent('xAxis', 0).axis.model.get(['axisPointer', 'value']) ?? allParams[0].axisValue;
      return ChartAreas.tooltipRows({
        pointer, now: data.window_end != null ? data.window_end * 1000 : Infinity, hold: holdSeries, visible, withShare,
        bars: index => echartsSeries[index].data,
      });
    };

    const option = {
      animation,
      textStyle: {fontFamily: style.getPropertyValue('--font-mono')},
      color: PALETTE,
      // "Werte anzeigen": Die Zahl steht über (horizontal: rechts neben) dem
      // Balken, und die Y-Achse endet exakt beim Maximalwert. Ohne Rand würde
      // das Label des höchsten Balkens am Kachelrand abgeschnitten.
      grid: {
        left: multiAxisSide ? Math.max(6, sideWidth('left')) : 6,
        right: multiAxisSide ? Math.max(6, sideWidth('right')) : Math.max((showValues && horizontalActive ? 36 : 6), shareAxis.size > 0 && horizontalActive ? 36 : 6),
        // Mit Einheit am Achsennamen braucht der Kopf Platz für diese Zeile (bei "Werte anzeigen" teilen sie sich ihn).
        top: Math.max(
          showValues && !horizontalActive && !stackedActive ? 10 + scaledFont(10) + 6 : 10,
          shareAxis.size > 0 && !horizontalActive ? 10 + scaledFont(10) + 6 : 10,
          yAxis.some(a => a.name) && !horizontalActive ? 10 + scaledFont(10) + 4 : 10),
        bottom: 20,
        containLabel: !multiAxisSide,
      },
      xAxis: singleBucket ? (horizontalActive ? xAxisForHorizontal : categoryAxisObj) : {
        type: 'time',
        min: axisMinForBars(echartsSeries, data.window_start != null ? data.window_start * 1000 : null),
        // period_end statt window_end: eine laufende Periode (z. B. Woche)
        // zeigt so bis zur vollen Kalendergrenze (Sonntag), auch für die noch
        // datenlose Zukunft — window_end (an "jetzt" gedeckelt) bleibt nur für
        // den Linien-Haltepunkt oben (lineData.push(...)) maßgeblich. Eine
        // Sekunde zurück, da period_end (wie window_end) EXKLUSIV ist — sonst
        // reicht die Achse sichtbar bis zum Beginn der nächsten Periode (ein
        // Achsen-Tick "01.09." für einen Monat, der am 31.08. endet).
        max: (data.period_end ?? data.window_end) != null ? (data.period_end ?? data.window_end) * 1000 - 1000 : undefined,
        boundaryGap: [0, 0],
        // Woche/Monat bucketen tagesweise (siehe fmtAxis()) — mit fest
        // erzwungenem Tages-Interval statt ECharts' automatischer "nice
        // tick"-Berechnung, die trotz explizitem max (s. o.) gelegentlich
        // einen zusätzlichen Tick (Gitternetz, nicht nur Label) jenseits der
        // Periodengrenze erzeugt. Nicht für Jahr/Dekade erzwungen: Monate/
        // Jahre sind unterschiedlich lang, ein fester Millisekunden-Interval
        // würde dort falsch ausgerichtete Ticks erzeugen.
        interval: ['week', 'month'].includes(range) ? 24 * 60 * 60 * 1000 : undefined,
        axisLabel: {
          // ECharts' eigene "nice tick"-Berechnung polstert eine Zeit-Achse
          // intern minimal über min/max hinaus (auch mit explizit gesetztem
          // max) — ohne diese Sperre erschiene trotz max oben vereinzelt noch
          // ein Tick auf der falschen Seite der Periodengrenze (z. B. "01.09."
          // für einen Monat, der am 31.08. endet). rawPeriodEndMs ist die
          // EXKLUSIVE Grenze (Beginn der Folgeperiode) — ab dort wird die
          // Beschriftung unterdrückt statt einfach nur die Achse zu kürzen.
          formatter: v => {
            const rawPeriodEndMs = (data.period_end ?? data.window_end) != null ? (data.period_end ?? data.window_end) * 1000 : null;
            if (rawPeriodEndMs != null && v >= rawPeriodEndMs) return '';
            return fmtAxis(range, v / 1000);
          },
          fontSize: scaledFont(10), color: inkFaint, hideOverlap: true, ...labelGap(chart.getWidth()),
        },
        axisLine: {lineStyle: {color: borderColor}},
        axisTick: {show: false},
        splitLine: {show: false},
      },
      yAxis: horizontalActive ? {...categoryAxisObj, inverse: true} : yAxis,
      tooltip: {
        trigger: 'axis',
        backgroundColor: surface,
        borderColor,
        textStyle: {color: inkMuted, fontFamily: style.getPropertyValue('--font-mono'), fontSize: scaledFont(12)},
        formatter: (allParams) => {
          // Auffüll-Punkte gestapelter Serien (padStackedSeries) haben keinen Wert.
          // Danach jede sichtbare Linien- und Balken-Serie mit ihrem letzten
          // bekannten Wert (tooltip-hold.js), auch ohne eigenen Punkt am Cursor.
          const legendState = chart.getOption().legend?.[0]?.selected || {};
          const params = areas.length ? areaParams(allParams, name => legendState[name] !== false) : TooltipHold.complete(
            allParams.filter(p => p.data[1] != null && !(echartsSeries[p.seriesIndex] || {}).isTotalHelper),
            holdSeries,
            name => legendState[name] !== false
          );
          if (!params.length) return '';
          // Bei singleBucket ist axisValue jetzt der Entitätsname (eigene
          // Kategorie je Entität, s. o.), keine Zeitangabe mehr — die
          // Kopfzeile zeigt stattdessen weiterhin den Periodenbeginn direkt
          // aus window_start, wie vor der Kategorie-je-Entität-Umstellung.
          const header = singleBucket
            ? (data.window_start != null ? new Date(data.window_start * 1000).toLocaleDateString(LOCALE, window.ServerTime.withZone({day: '2-digit', month: '2-digit', year: 'numeric'})) : '')
            : fmtTooltipTimestamp(params[0].axisValue, tooltipBucketSeconds);
          const rowOf = p => {
            const unit = p.data[2] || '';
            const decimals = p.data[3];
            const value = p.data[4]
              ? NumberFormat.fmtDuration(p.data[1])
              : `${fmtCompactNumber(p.data[1], decimals)}${unit ? ' ' + escapeHtml(unit) : ''}`;
            // 100%-Normierung: zeigt IMMER beides — Anteil und Original-
            // Absolutwert in Klammern (Felder 5–7, siehe axisNormalized oben)
            // — sonst verliert der Tooltip genau die Zahl, die die
            // Normierung aus dem Balken selbst entfernt.
            const absValue = p.data[5];
            // Absolute Achse mit Anteilen (Feld 8): der Wert steht vorn, der Anteil in Klammern.
            const extra = absValue != null
              ? ` <span style="color:${inkFaint};">(${fmtCompactNumber(absValue, p.data[7])}${p.data[6] ? ' ' + escapeHtml(p.data[6]) : ''})</span>`
              : (p.data[8] != null ? ` <span style="color:${inkFaint};">(${fmtCompactNumber(p.data[8], 0)} %)</span>` : '');
            return `<div style="display:flex;justify-content:space-between;gap:14px;">`
                 + `<span>${p.marker}${escapeHtml(p.seriesName)}</span>`
                 + `<span style="margin-left:8px;text-align:right;white-space:nowrap;"><strong>${value}${extra}</strong>`
                 + `${TooltipHold.note(p, inkFaint, ms => fmtTooltipTimestamp(ms, tooltipBucketSeconds))}</span></div>`;
          };
          // Summe je Stapel (nur mit eigenen Stapeln): bei Anteilen (%) die Summe der Absolutwerte.
          const sums = new Map();
          if (hasStackGroups) {
            params.forEach(p => {
              const key = stackKeyOf(p);
              if (!key) return;
              const abs = p.data[5];
              const entry = sums.get(key) || {n: 0, sum: 0, unit: abs != null ? p.data[6] : p.data[2], decimals: abs != null ? p.data[7] : p.data[3], duration: !!p.data[4]};
              entry.n += 1;
              entry.sum += abs != null ? abs : p.data[1];
              sums.set(key, entry);
            });
          }
          const sumRowFor = (key, e) => {
            const value = e.duration ? NumberFormat.fmtDuration(e.sum) : `${fmtCompactNumber(e.sum, e.decimals)}${e.unit ? ' ' + escapeHtml(e.unit) : ''}`;
            return `<div style="display:flex;justify-content:space-between;gap:14px;margin-top:4px;padding-top:4px;border-top:1px solid ${borderColor};margin-bottom:6px;">`
                 + `<span>Σ ${escapeHtml(stackNameByKey.get(key) || '')}</span><span style="margin-left:8px;text-align:right;white-space:nowrap;"><strong>${value}</strong></span></div>`;
          };
          // Mitglieder eines Stapels stehen eingerückt beisammen (an der Stelle des ersten) mit der Summe darunter,
          // übrige Zeilen in Reihenfolge (Parität zu stackedRows in chart_editor.js).
          const stackedRows = (renderRow, list = params) => {
            const out = [];
            const done = new Set();
            list.forEach(p => {
              const key = stackKeyOf(p);
              const e = key && sums.get(key);
              if (!e || e.n < 2) { out.push(renderRow(p)); return; }
              if (done.has(key)) return;
              done.add(key);
              list.filter(q => stackKeyOf(q) === key).forEach(q => out.push(`<div style="padding-left:10px;border-left:2px solid ${borderColor};">${renderRow(q)}</div>`));
              out.push(sumRowFor(key, e));
            });
            return out.join('');
          };
          if (areas.length) {
            const areaOfParam = p => echartsSeries[p.seriesIndex].xAxisIndex;
            // Viele Serien: nur der Bereich unter dem Zeiger, alle nennt die Chart-Seite.
            const short = TooltipHold.short(chart, params, areaOfParam);
            const more = short.more ? `<div style="margin-top:6px;color:${inkFaint};">${t('+{count} in anderen Bereichen', {count: short.more})}</div>` : '';
            const stamp = ChartAreas.tooltipTime(params, p => p.data[0]);
            return `<div style="color:${inkFaint};">${fmtTooltipTimestamp(stamp, tooltipBucketSeconds)}</div>`
                 + areas.map((area, i) => {
                   const list = short.params.filter(p => areaOfParam(p) === i);
                   if (!list.length) return '';
                   return `<div style="margin:6px 0 4px;font-weight:600;${area.title ? '' : `border-top:1px solid ${borderColor};`}">${escapeHtml(area.title)}</div>`
                        + stackedRows(rowOf, list);
                 }).join('') + more;
          }
          const body = stackedRows(rowOf);
          return header ? `<div style="margin-bottom:4px;color:${inkFaint};">${header}</div>${body}` : body;
        },
        // Kachel hat overflow:hidden (verhindert, dass z. B. die Legende das
        // Kachel-Layout sprengt) — ohne appendToBody würde der Tooltip am
        // Kachelrand abgeschnitten statt sichtbar über die Kachel
        // hinauszuragen (siehe dieselbe Begründung in chart_editor.html/
        // entity_detail.html).
        appendToBody: true,
      },
      legend: {show: false, data: echartsSeries.map(s => s.name).filter(name => !areas.length || name !== undefined), selected: legendSelected},
      series: echartsSeries,
      visualMap: visualMaps,
    };
    // Aus der Option eines ungeteilten Charts wird die mehrerer Bereiche (Parität zu applyAreas() in chart_editor.js).
    // widths: Breite der Beschriftungen je Achse, beim ersten Zeichnen geschätzt, danach gemessen.
    const axisAreas = units.map(u => String(u).split('\u0002')[1]);
    const areaPlan = widths => ChartAreas.layout({
      areas, height: fitted.height, width: chart.getWidth(), measure: width => width,
      axes: axisAreas.map((areaId, i) => ({areaId, labels: [widths[i]]})),
    });
    const areaTitles = plan => [
      ...ChartAreas.titles({
        areas, plan, notes: barNotes(areas, areaBars), width: chart.getWidth(), fontSize: scaledFont(11), fontFamily: style.getPropertyValue('--font-display'),
        ink: style.getPropertyValue('--ink').trim(), muted: inkMuted,
        measure: text => echarts.format.getTextRect(text, `600 ${scaledFont(11)}px ${style.getPropertyValue('--font-display')}`).width,
      }),
      ...(fitted.hidden ? [{
        text: t.n('+{count} Bereich', '+{count} Bereiche', fitted.hidden), padding: 0, left: 'center', bottom: 2,
        textStyle: {fontFamily: style.getPropertyValue('--font-display'), fontWeight: 'normal', color: inkMuted, fontSize: scaledFont(10)},
      }] : []),
    ];
    if (areas.length) {
      const plan = areaPlan(axisAreas.map(() => 50));
      const starts = areaBars.map(bar => echartsSeries[bar.index].data).filter(rows => rows.length).map(rows => rows[0][0]);
      // Bei fester Gruppierung wird der erste Balken abgeschnitten, Begründung in applyAreas() (chart_editor.js).
      const {min} = option.xAxis;
      const time = {...option.xAxis, min: min == null ? undefined : (grouping === 'auto' ? Math.min(min, ...starts) : min)};
      option.grid = plan.grids.map(({left, right, top, height, containLabel}) => ({left, right, top, height, containLabel}));
      option.title = areaTitles(plan);
      option.xAxis = areas.map((_area, i) => ({
        ...time, gridIndex: i, axisLabel: {...time.axisLabel, show: i === areas.length - 1},
        // Unten statt an der Null: negative Balken schöben die Achse sonst mitten in den Bereich.
        axisLine: {...time.axisLine, onZero: false},
        // snap: false, sonst springt das Fadenkreuz auf den Beginn des nächsten Balkens.
        axisPointer: {show: true, snap: false, label: {show: false}},
      }));
      const span = time.max - time.min;
      const gaps = option.yAxis.map((_axis, i) => ChartAreas.labelGap(
        areaBars.filter(bar => bar.label && bar.axis === i).map(bar => bar.label), plan.grids[plan.axes[i].gridIndex].height, (chart.getWidth() - plan.left - plan.right) / span));
      option.yAxis = option.yAxis.map((axis, i) => {
        const {gridIndex, position, offset, splitLine} = plan.axes[i];
        const percent = axis.max === 100;  // Prozentachse: fest, und das Zeichen steht schon in der Beschriftung
        const unit = percent ? '' : axis.name;
        return {
          ...axis, gridIndex, position, offset,
          // ECharts rundet selbst: Der genaue Höchstwert stünde in einem niedrigen Bereich über der letzten runden Zahl.
          ...(percent ? ChartAreas.PERCENT_AXIS : {min: undefined, max: undefined, ...(gaps[i] ? {boundaryGap: gaps[i]} : {})}),
          splitNumber: ChartAreas.tickCount(plan.grids[gridIndex].height, percent),
          splitLine: {...axis.splitLine, show: splitLine},
          // Die Einheit steht an jeder Beschriftung, darüber ist nur Platz für den Titel.
          name: undefined,
          axisLabel: {...axis.axisLabel, hideOverlap: true, formatter: v => `${axis.axisLabel.formatter(v)}${unit ? ` ${unit}` : ''}`},
        };
      });
      option.axisPointer = {link: [{xAxisIndex: 'all'}]};
    }
    if (multiAxisSide && !areas.length) {
      const {left, right, containLabel} = option.grid;
      const frame = {yAxis, wide: {left, right, containLabel}, narrow: {left: 6, right: 6, containLabel: true}};
      axisCharts.set(chart, {frame, surplus: fitAxes(option, frame, chart.getWidth())});
      hookAxes(chart);
    }
    chart.setOption(option,
      // notMerge: ohne dies mergt ECharts neue Optionen standardmäßig nur in
      // den bestehenden State statt ihn zu ersetzen — bei jeder erneuten
      // renderTile()-Ausführung derselben Kachel (Resize, Größenwechsel,
      // Legenden-Umschalter) könnten so Reste vorheriger Aufrufe bestehen
      // bleiben. chart_editor.html nutzt aus demselben Grund ebenfalls
      // setOption(..., true).
      true);
    if (areas.length) {
      const plan = areaPlan(axisLabelWidths(chart));
      chart.setOption({
        grid: plan.grids.map(({left, right}) => ({left, right})), title: areaTitles(plan), yAxis: plan.axes.map(({offset}) => ({offset})),
      });
      areaCharts.set(chart, {ctx, width: chart.getWidth(), height: chart.getHeight()});
      hookAreas(chart);
    }
  }

  // Achse einer Serie für die Stapel der Legende; mit mehreren Bereichen zählt jeder für sich.
  function stackAxis(series, spec) {
    const areaOf = areaIdOf(drawnAreas(spec, series));
    return s => `${durationSeries(s, spec.timeline) ? ' duration' : s.unit}${areaOf(s) ? `\u0002${areaOf(s)}` : ''}`;
  }

  // Name des Stapels je Entität für die Legende (nur bei wirksamen Stapeln): gleiche Regel wie
  // stackKeys in draw() — Balken mit Gruppe, mindestens zwei je Achse.
  function stackLabels(series, spec) {
    const out = {};
    const members = (spec.stackGroups && spec.stackGroups.members) || {};
    if (!spec.stacked || !Object.keys(members).length) return out;
    const axisOf = stackAxis(series, spec);
    const bars = series.filter(s => s.chart_type === 'bar' && members[s.entity_id]);
    const counts = new Map();
    bars.forEach(s => { const k = axisOf(s) + '|' + members[s.entity_id]; counts.set(k, (counts.get(k) || 0) + 1); });
    bars.forEach(s => {
      if (counts.get(axisOf(s) + '|' + members[s.entity_id]) < 2) return;
      const group = (spec.stackGroups.groups || []).find(g => g.id === members[s.entity_id]);
      out[s.entity_id] = (group && group.name) || t('Stapel');
    });
    return out;
  }

  // Schwellen einer Serie (saved_charts.thresholds, ROADMAP 1.80) als ECharts-Bausteine. Gemeinsam für
  // Chart-Seite (chart_editor.js), Kachel (draw() oben) und Lovelace-Karte; nur Daten, kein DOM.
  //   cfg  {items: [{value, color: 'palette:N', line, label, band, hidden}], above, curve} oder undefined
  //   opts {unit, decimals, factor, horizontal, labels, stacked, surface}
  // Ausgeblendete Schwellen zählen nicht (keine Linie, kein Band, keine Kurvenfarbe). Ein Band reicht von der
  // Schwelle bis zur nächst niedrigeren sichtbaren, das unterste bis zum Achsenfuß; „above“ über die höchste.
  // „Kurve einfärben“: ein Wertebereich trägt die Farbe der Schwelle darüber (visualMap-Stücke). Gestapelt
  // nicht, dort ist der Wert eines Segments nicht der, an dem die Linie steht.
  // factor: Umrechnung in die gezeichnete Einheit (NumberFormat.harmonizeUnits, unit_factor).
  const THRESHOLD_DASH = {dashed: [6, 4], dotted: [1.5, 3], solid: 'solid'};
  function paletteColor(value) {
    const m = /^palette:(\d)$/.exec(value || '');
    return m ? PALETTE[+m[1]] : PALETTE[7];
  }
  // Schwellen nur für Zähler und Messwerte (thresholds_clean() in chart_types.py), nicht für die Anzahl eines
  // Schalters und nicht für Dauer-Serien.
  function thresholdsAllowed(s, timeline) {
    return ['counter', 'standard'].includes(s.aggregation_type) && !s.source_type && !durationSeries(s, timeline);
  }
  function thresholdDecor(cfg, opts = {}) {
    const items = ((cfg && cfg.items) || [])
      .filter(t => !t.hidden && Number.isFinite(t.value))
      .map(t => ({...t, v: t.value * (opts.factor || 1), hex: paletteColor(t.color)}))
      .sort((a, b) => a.v - b.v);
    if (!items.length) return null;
    const axis = opts.horizontal ? 'xAxis' : 'yAxis';
    const at = v => ({[axis]: v});
    const lines = items.filter(t => t.line !== 'none').map(t => ({
      ...at(t.v),
      lineStyle: {color: t.hex, type: THRESHOLD_DASH[t.line] || THRESHOLD_DASH.dashed, width: t.line === 'solid' ? 0.75 : 1},
      label: {
        show: opts.labels !== false,
        position: 'insideEndTop',
        color: t.hex,
        fontSize: scaledFont(10),
        // Hintergrund in der Kartenfarbe, damit die Kurve die Beschriftung nicht überdeckt.
        backgroundColor: opts.surface ? withOpacity(opts.surface, 0.85) : undefined,
        padding: [2, 5],
        borderRadius: 4,
        formatter: () => `${fmtCompactNumber(t.v, opts.decimals)}${opts.unit ? ' ' + opts.unit : ''}${t.label ? ' ' + t.label : ''}`,
      },
    }));
    const areas = [];
    items.forEach((t, i) => {
      if (!t.band) return;
      areas.push([{...at(i ? items[i - 1].v : -Infinity), itemStyle: {color: t.hex, opacity: 0.09}}, at(t.v)]);
    });
    // Über der höchsten Schwelle blasser als die Bereiche dazwischen: Die Fläche reicht bis zum Rand und ist meist die
    // größte; gleich kräftig überdeckte sie die schmalen Bereiche und bei zwei Achsen auch die andere Kurve.
    if (cfg.above) areas.push([{...at(items[items.length - 1].v), itemStyle: {color: paletteColor(cfg.above), opacity: 0.055}}, at(Infinity)]);
    const curve = !!cfg.curve && !opts.stacked;
    const pieces = curve
      ? [...items.map((t, i) => ({...(i ? {gte: items[i - 1].v} : {}), lt: t.v, color: t.hex})),
        {gte: items[items.length - 1].v, color: cfg.above ? paletteColor(cfg.above) : items[items.length - 1].hex}]
      : null;
    // Legendenpunkt bei „Kurve einfärben“: senkrechter Verlauf, oben der oberste Bereich (Plan 1.80).
    const legendColor = pieces ? `linear-gradient(180deg, ${pieces.map(p => p.color).reverse().join(', ')})` : null;
    return {lines, areas, pieces, legendColor};
  }
  // Legendenpunkt einer Serie mit „Kurve einfärben“ (Verlauf) oder null. Gestapelte Balken färben nicht (siehe oben).
  function thresholdLegendColor(spec, s) {
    const cfg = spec.thresholds && spec.thresholds[s.entity_id];
    if (!cfg || !cfg.curve || !thresholdsAllowed(s, spec.timeline)) return null;
    const decor = thresholdDecor(cfg, {stacked: spec.stacked && s.chart_type === 'bar', factor: s.unit_factor});
    return decor ? decor.legendColor : null;
  }
  // Hängt die Schwellen an eine fertige Serie: markLine ergänzt (eine Durchschnittslinie bleibt), markArea,
  // dimension: Stelle des Werts in den Daten (4 bei den eigenen Balken mehrerer Bereiche, der ganze Balken bekommt eine Farbe);
  // bei „Kurve einfärben“ ohne feste Farben (sonst überstimmen sie visualMap) und mit dem visualMap-Eintrag.
  function applyThresholds(seriesCfg, decor, seriesIndex, visualMaps, dimension = 1) {
    if (!decor) return;
    if (decor.lines.length) {
      if (seriesCfg.markLine) seriesCfg.markLine.data = [...seriesCfg.markLine.data, ...decor.lines];
      else seriesCfg.markLine = {silent: true, symbol: 'none', data: decor.lines};
    }
    if (decor.areas.length) seriesCfg.markArea = {silent: true, data: decor.areas};
    if (decor.pieces) {
      if (seriesCfg.lineStyle) delete seriesCfg.lineStyle.color;
      if (seriesCfg.itemStyle) delete seriesCfg.itemStyle.color;
      if (seriesCfg.areaStyle) delete seriesCfg.areaStyle.color;
      visualMaps.push({type: 'piecewise', show: false, seriesIndex, dimension, pieces: decor.pieces});
    }
  }

  window.ChartTileRender = {
    thresholdDecor,
    thresholdsAllowed,
    thresholdLegendColor,
    applyThresholds,
    surplusAxes,
    labelGap,
    axisFrame,
    fitAxes,
    queryKind,
    stepLabel,
    barNotes,
    groupingOf,
    stackLabels,
    stackAxis,
    durationSeries,
    PALETTE,
    LOCALE,
    scaledFont,
    withOpacity,
    fmtCompactNumber,
    tileCompare,
    tileMultiYear,
    stateRows,
    switchOnDuration,
    readSpec,
    fetchChartData,
    prepareSeries,
    hasData,
    viewTypeFor,
    draw,
  };
})();
