// Legende mit Werten für Chart-Kacheln, getrennt von der Kachel im DOM.
// Aus dashboard-tiles.js herausgelöst (ROADMAP 1.49), damit dieselbe Legende
// auch die Lovelace-Karte zeichnen kann. Die Aufteilung:
//   buildStatsItem(s, points, name, color, ctx)   Kennzahlen einer Serie (Aktuell/Min/Max/Ø/Σ)
//   buildLegendItems({series, data, spec, multiYear})   alle Einträge eines Charts
//   renderLegendHtml(legend, hiddenSet)           Chips oder Tabelle als HTML-Text
// Nichts davon liest oder verändert DOM; Klick-Verdrahtung und Zwischenspeicher
// bleiben bei der jeweiligen Hülle (Kachel bzw. Karte).
// Braucht vorher: html-escape.js, number-format.js, i18n.js, chart-tile-render.js.
(() => {
  const {fmtCompactNumber, stateRows, switchOnDuration, withOpacity} = window.ChartTileRender;

  // "Ø"/"Σ" statt Text — dieselben Symbole wie chart_editor.js/entity_detail.js
  // (LEGEND_METRIC_OPTIONS dort), nur "Ø" stand hier schon vorher so; t("Summe")
  // war bis jetzt der einzige verbliebene Text-Ausreißer.
  const LEGEND_METRIC_LABELS = {last: t('Aktuell'), min: t('Min'), max: t('Max'), average: 'Ø', sum: 'Σ'};
  // Karte in Home Assistant: in einem vergangenen Zeitraum ist nichts „aktuell“.
  const metricLabel = (key, past) => (past && key === 'last' ? t('Letzter Wert') : LEGEND_METRIC_LABELS[key]);
  const METRIC_ORDER = ['last', 'min', 'max', 'average', 'sum'];

  // Kennzahlen einer Serie. Dieselbe Berechnung wie seriesStats() in
  // chart_editor.html (Min/Max/Ø/Summe/Aktuell).
  // ctx = {windowEnd, timeline, effectiveDecimals} — Zeitraumende (für
  // Zustände und Einschaltdauer), Rohwerte-Modus und Nachkommastellen je Serie.
  function buildStatsItem(s, points, name, color, ctx) {
    if (s.aggregation_type === 'state') {
      return {name, color, states: stateRows(s, ctx.windowEnd), last: '—', min: '—', max: '—', average: '—', sum: null};
    }
    const values = (points || []).map(p => p.value).filter(Number.isFinite);
    // Abschnitte ohne eigene Meldung (held) tragen nur den Wert von davor und zählen nicht für Min/Max, außer es gibt
    // keine anderen. Dieselbe Regel wie points_for_extremes() in storage/query.py.
    const reported = (points || []).filter(p => !p.held);
    const measured = reported.length ? reported : (points || []);
    const minima = measured.map(p => Number.isFinite(p.min) ? p.min : p.value).filter(Number.isFinite);
    const maxima = measured.map(p => Number.isFinite(p.max) ? p.max : p.value).filter(Number.isFinite);
    const isDuration = window.ChartTileRender.durationSeries(s, ctx.timeline);
    const formatted = value => {
      if (isDuration) return NumberFormat.fmtDuration(value);
      // Einschaltungen (Zähler-Serie eines Schalters): Einheit nach der Pluralregel der Sprache.
      const unit = s.source_type === 'switch' ? t.n('Einschaltung', 'Einschaltungen', value) : s.unit;
      return `${fmtCompactNumber(value, ctx.effectiveDecimals(s))}${unit ? ' ' + unit : ''}`;
    };
    // Summe bei Zählern UND bei Schaltern sinnvoll (Bucket-Werte sind dort
    // bereits Einschaltsekunden) — siehe derselbe Kommentar in
    // chart_editor.html (seriesStats()). Im Zeitstrahl-/Rohwerte-Modus
    // (timeline=true) kommt die Summe stattdessen aus switchOnDuration(),
    // da die Punktwerte dann nur noch 0/1-Zustände sind.
    const isSwitch = s.aggregation_type === 'switch';
    const hasSum = s.aggregation_type === 'counter' || isSwitch;
    const sumValue = ctx.timeline && isSwitch ? switchOnDuration(points, ctx.windowEnd) : values.reduce((sum, v) => sum + v, 0);
    // Schalter-Rohwerte (Zeitstrahl) sind 0/1: Min, Max und Ø sagen nichts, daher null (wie die Summe "nicht angeboten").
    const noSpread = ctx.timeline && isSwitch;
    // Summe bei Schaltern ist immer eine Dauer in Sekunden — unabhängig
    // vom Anzeigemodus immer als h/m/s formatiert statt über
    // fmtCompactNumber()s generische 4-signifikante-Stellen-Rundung, die
    // bei größeren Sekundenwerten sichtbar ungenau wird (siehe
    // chart_editor.html/entity_detail.html, derselbe Fix).
    const sumFormatted = isSwitch ? NumberFormat.fmtDuration(sumValue) : formatted(sumValue);
    return {
      name,
      color,
      // Rohwerte und Formatierer für die Summe über einen Stapel (groupByStack).
      lastRaw: values.length ? values[values.length - 1] : null,
      sumRaw: hasSum && values.length ? sumValue : null,
      fmtValue: formatted,
      fmtSum: isSwitch ? NumberFormat.fmtDuration : formatted,
      last: values.length ? formatted(values[values.length - 1]) : '—',
      min: noSpread ? null : (minima.length ? formatted(Math.min(...minima)) : '—'),
      max: noSpread ? null : (maxima.length ? formatted(Math.max(...maxima)) : '—'),
      average: noSpread ? null : (values.length ? formatted(values.reduce((sum, v) => sum + v, 0) / values.length) : '—'),
      sum: hasSum ? (values.length ? sumFormatted : '—') : null,
    };
  }

  // Punkt wie bisher, gestrichelt für die Ø-Linie der Langzeit-Kachel (wie
  // auf der Chart-Seite).
  function legendSwatch(item) {
    return item.dash
      ? `<span class="dash" style="border-color:${item.color};"></span>`
      : `<span class="dot" style="background:${item.color};"></span>`;
  }

  // Zustands-Entitäten (ROADMAP 1.29): statt Min/Max über Indizes die
  // Zustände der Zeile — Farbe, Name und (mit Statistik) Dauer · Anteil.
  function stateLegendValues(item, showStats) {
    return `<span class="values state-legend-values">${item.states.map(row =>
      `<span title="${escapeHtml(row.raw)}"><span class="dot state-dot" style="${row.swatch}"></span> ${escapeHtml(row.label)}`
      + (showStats ? ` <strong>${escapeHtml(row.text)}</strong>` : '') + '</span>').join('')}</span>`;
  }

  // Einträge eines Stapels zusammenziehen (an der Stelle des ersten Mitglieds, Reihenfolge wie in der Liste).
  // Gleiche Regel wie legendEntries in chart_editor.js. Aktuell und Σ des Stapels sind die Summen der Mitglieder,
  // Min/Max/Ø gibt es für einen Stapel nicht (kein Mittel der Einzelwerte).
  function groupByStack(items) {
    const entries = [];
    const byKey = new Map();
    items.forEach(item => {
      if (!item.stack || !item.stackKey || item.states) { entries.push({group: false, items: [item]}); return; }
      let entry = byKey.get(item.stackKey);
      if (!entry) { entry = {group: true, name: item.stack, items: []}; byKey.set(item.stackKey, entry); entries.push(entry); }
      entry.items.push(item);
    });
    entries.forEach(entry => {
      if (!entry.group) return;
      const first = entry.items[0];
      const total = key => (entry.items.every(m => Number.isFinite(m[key]))
        ? entry.items.reduce((sum, m) => sum + m[key], 0) : null);
      const last = total('lastRaw');
      const sum = total('sumRaw');
      entry.last = last === null ? null : first.fmtValue(last);
      entry.sum = sum === null ? null : first.fmtSum(sum);
    });
    return entries;
  }

  // Chip-Variante (Standard) — dieselben Chips/Kennzahlen wie chart_editor.html
  // (.chart-legend-item aus app.css), hier zusätzlich klickbar, anders als die
  // "static" (nicht umschaltbare) Variante auf entity_detail.html.
  function renderLegendChips(items, legendMetrics, showStats, hiddenSet, past) {
    const chip = item => {
      // "+N Jahre" (Langzeit-Kachel): nur ein Hinweis, kein Serien-Umschalter.
      if (item.more) return `<span class="chart-legend-item is-more">${escapeHtml(item.more)}</span>`;
      if (item.states) {
        return `<span class="chart-legend-item static"><span class="name">${escapeHtml(item.name)}</span>`
             + `${stateLegendValues(item, showStats)}</span>`;
      }
      let values = '';
      if (showStats) {
        const parts = [];
        for (const key of METRIC_ORDER) {
          if (!legendMetrics.includes(key)) continue;
          if (item[key] === null) continue;
          parts.push(`<span>${metricLabel(key, past)} <strong>${escapeHtml(item[key])}</strong></span>`);
        }
        if (parts.length) values = `<span class="values">${parts.join('')}</span>`;
      }
      const inactive = hiddenSet.has(item.name) ? ' inactive' : '';
      // Die Dauer-Zeile eines Schalters ist keine Serie im Chart und lässt sich nicht umschalten.
      if (item.extra) return `<span class="chart-legend-item static">${legendSwatch(item)}<span class="name">${escapeHtml(item.name)}</span>${values}</span>`;
      // aria-pressed: ob die Serie zu sehen ist; das Durchstreichen allein erreicht Screenreader nicht.
      return `<span class="chart-legend-item${inactive}" data-series="${escapeHtml(item.name)}" role="button" tabindex="0" aria-pressed="${!inactive}">`
           + legendSwatch(item)
           + `<span class="name">${escapeHtml(item.name)}</span>${values}</span>`;
    };
    // Stapel: die Chips der Mitglieder in einer Kapsel mit Name; Σ nur mit Statistik und gewählter Σ-Spalte.
    return groupByStack(items).map(entry => {
      if (!entry.group) return chip(entry.items[0]);
      const sum = showStats && legendMetrics.includes('sum') && entry.sum !== null
        ? `<span class="chart-legend-group-sum">Σ <strong>${escapeHtml(entry.sum)}</strong></span>` : '';
      return `<span class="chart-legend-group"><span class="chart-legend-group-name">${escapeHtml(entry.name)}</span>`
           + `${entry.items.map(chip).join('')}${sum}</span>`;
    }).join('');
  }

  // Tabellen-Variante ("Legenden-Stil": Tabelle, Optionen-Menü der Chart-Seite)
  // — dieselbe Spalten-Darstellung wie .chart-legend-table in chart_editor.html
  // (table.dt compact). Zeilen sind wie die Chips klickbare Serien-Umschalter
  // (dieselbe .chart-legend-table-row-Klasse/CSS wie dort, siehe app.css).
  function renderLegendTable(items, legendMetrics, showStats, hiddenSet, past) {
    const cols = showStats ? METRIC_ORDER.filter(k => legendMetrics.includes(k)) : [];
    const headerCells = cols.map(key => `<th>${metricLabel(key, past)}</th>`).join('');
    const row = (item, member) => {
      const cells = cols.map(key => `<td>${escapeHtml(item[key] === null ? '—' : item[key])}</td>`).join('');
      const inactive = hiddenSet.has(item.name) ? ' inactive' : '';
      if (item.states) {
        return `<tr class="chart-legend-table-row static"><td class="legend-name-col"><span class="name">${escapeHtml(item.name)}</span>`
             + `${stateLegendValues(item, showStats)}</td>${cells}</tr>`;
      }
      if (item.extra) {
        return `<tr class="chart-legend-table-row static"><td class="legend-name-col"><span class="legend-name-cell">`
             + `${legendSwatch(item)}<span class="name">${escapeHtml(item.name)}</span></span></td>${cells}</tr>`;
      }
      return `<tr class="chart-legend-table-row${inactive}${member ? ' chart-legend-group-member' : ''}" data-series="${escapeHtml(item.name)}" role="button" tabindex="0" aria-pressed="${!inactive}">`
           + `<td class="legend-name-col"><span class="legend-name-cell">`
           + legendSwatch(item)
           + `<span class="name">${escapeHtml(item.name)}</span></span></td>${cells}</tr>`;
    };
    // Stapel: Kopfzeile mit Aktuell und Σ der Mitglieder, darunter die Mitglieder eingerückt.
    const rows = groupByStack(items.filter(item => !item.more)).map(entry => {
      if (!entry.group) return row(entry.items[0], false);
      const headCells = cols.map(key => {
        const value = key === 'last' ? entry.last : (key === 'sum' ? entry.sum : null);
        return value === null ? '<td class="chart-legend-group-dash">–</td>' : `<td>${escapeHtml(value)}</td>`;
      }).join('');
      return `<tr class="chart-legend-group-row"><td class="legend-name-col"><span class="legend-name-cell">`
           + `<span class="name">${escapeHtml(entry.name)}</span> <span class="legend-stack">${escapeHtml(t('Stapel'))}</span></span></td>${headCells}</tr>`
           + entry.items.map(item => row(item, true)).join('');
    }).join('');
    return `<div class="tbl-wrap"><table class="dt compact chart-legend-table">`
         + `<thead><tr><th class="legend-name-col">Name</th>${headerCells}</tr></thead>`
         + `<tbody>${rows}</tbody></table></div>`;
  }

  // legend = {items, legendMetrics, showStats, style}; hiddenSet = Namen der
  // ausgeblendeten Serien.
  function renderLegendHtml(legend, hiddenSet) {
    const {items, legendMetrics, showStats, style, past} = legend;
    if (style === 'off') return '';
    return style === 'table'
      ? renderLegendTable(items, legendMetrics, showStats, hiddenSet, past)
      : renderLegendChips(items, legendMetrics, showStats, hiddenSet, past);
  }

  // Die Legenden-Einträge eines Charts: je Serie einen, bei der Langzeit-Kachel das angezeigte Jahr und den Ø
  // (die übrigen Jahre als "+N Jahre"), beim Jahresvergleich je Entität das Jahr und das Vorjahr. Eine
  // Funktion für Kachel und Karte, damit beide dieselben Zeilen zeigen.
  // spec = readSpec(...) (Namen, Farben, Vergleich, Nachkommastellen), multiYear = tileMultiYear(...) oder null.
  function buildLegendItems({series, data, spec, multiYear}) {
    const {entityNames, colorFor, timeline, effectiveDecimals, compare} = spec;
    const ctx = {windowEnd: data.window_end, timeline, effectiveDecimals};
    const statsItem = (s, points, name, color) => buildStatsItem(s, points, name, color, ctx);
    const inLegend = s => !(spec.seriesStyle && spec.seriesStyle[s.entity_id] && spec.seriesStyle[s.entity_id].legend === false);
    if (multiYear) {
      // Entschieden: nur das angezeigte Jahr und der Ø, die übrigen Jahre als
      // "+N Jahre" (die Tabellen-Legende zeigt nur die beiden Zeilen).
      const s = series[0];
      const items = [statsItem(s, s.points, multiYear.series[0].name, multiYear.series[0].color)];
      if (multiYear.averageSeries) {
        items.push({
          ...statsItem(s, multiYear.averageSeries.monthly.filter(v => v != null).map(v => ({value: v})),
            multiYear.averageSeries.name, multiYear.averageSeries.color),
          dash: true,
        });
      }
      if (multiYear.hiddenYears > 0) items.push({more: t('+{n} Jahre', {n: multiYear.hiddenYears})});
      return items;
    }
    if (compare?.yearsCompare) {
      // Wie die Balkenpaare: je Entität angezeigtes Jahr und Vorjahr, die
      // Soll-Entität als eigene Zeile — Namen wie die Serien, damit das
      // Umschalten per Legende greift.
      // Jahr in der Zeitzone des Servers: der Browser kann in einer anderen stehen und um Silvester das Vorjahr liefern.
      const currentYear = window.ServerTime.parts(data.window_start || Date.now() / 1000).year;
      const items = [];
      series.forEach(s => {
        if (!s.compare_points || !inLegend(s)) return;
        const color = colorFor(s.entity_id);
        const displayName = entityNames[s.entity_id] || s.friendly_name;
        if (s.entity_id === compare.target) { items.push(statsItem(s, s.points, displayName, color)); return; }
        items.push(statsItem(s, s.points, `${displayName} (${currentYear})`, color));
        // Die Vorjahresreihe läuft im Chart über das ganze Jahr; die Kennzahlen daneben gelten bis zum selben Tag wie das
        // laufende Jahr (compare_cut_points, nur bei Zählern und Schaltern), sonst stünde "bis heute" neben "komplett".
        items.push(statsItem(s, s.compare_cut_points || s.compare_points, `${displayName} (${currentYear - 1})`, withOpacity(color, 0.55)));
      });
      return items;
    }
    const stackNames = window.ChartTileRender.stackLabels(series, spec);
    const stackMembers = (spec.stackGroups && spec.stackGroups.members) || {};
    const axisOf = s => window.ChartTileRender.durationSeries(s, spec.timeline) ? ' duration' : s.unit;
    return series.filter(inLegend).flatMap(s => {
      const name = entityNames[s.entity_id] || s.friendly_name;
      // „Kurve einfärben“ (Schwellen, ROADMAP 1.80): der Punkt zeigt den Verlauf der Schwellenfarben.
      const curveColor = window.ChartTileRender.thresholdLegendColor(spec, s);
      const main = {
        ...statsItem(s, s.points, name, curveColor || colorFor(s.entity_id)),
        stack: stackNames[s.entity_id] || '',
        stackKey: stackNames[s.entity_id] ? `${stackMembers[s.entity_id]}|${axisOf(s)}` : '',
      };
      // Schalter mit "Anzahl, Dauer in der Legende": eine Zeile darunter mit Ø und Σ der Dauer, ohne eigene Serie im Chart.
      if (!s.duration_points) return [main];
      const durationSeries = {aggregation_type: 'switch', display_mode: 'time', unit: '', decimals: null};
      return [main, {...statsItem(durationSeries, s.duration_points, `${name} · ${t('Dauer')}`, colorFor(s.entity_id)), extra: true}];
    });
  }

  window.LegendRender = {buildStatsItem, buildLegendItems, renderLegendHtml, groupByStack};
})();
