// Diagramme der Dashboards Energie und Wetter als ECharts-Optionen, ohne Alpine und ohne Seitenzustand (Roadmap 1.48).
// Aus energie-langzeit.js und wetter.js herausgelöst: dieselben Optionen zeichnet das Dashboard und die Lovelace-Karte.
// Die Funktionen liefern nur das Option-Objekt; Instanz, Größe und Farben stellen Seite bzw. Karte. Braucht t(), escapeHtml
// und element-table-render.js (Monatsnamen, Statistik, Formate) als Globals.
(() => {
  const {monthName, monthStats, isPartialStart, energy} = window.ElementTableRender;
  const LOCALE = window.ZA_FORMAT;

  const num = (value, decimals) => NumberFormat.fmt(value, decimals);
  // Die Einheit „min“ kommt vom Server und steuert Logik (Nachkommastellen, Skalen); angezeigt wird sie als „Min.“, damit sie
  // nicht mit „mm“ verwechselt wird.
  const unitLabel = (unit) => (unit === 'min' ? t('Min.') : unit);

  function axisStyle(colors, font) {
    return {
      axisLine: {lineStyle: {color: colors.grid}}, axisTick: {show: false},
      axisLabel: {color: colors.text, fontSize: font(11)},
      splitLine: {lineStyle: {color: colors.grid}},
    };
  }

  // Auf schmalen Flächen bricht die Legende in zwei Zeilen um und braucht mehr Platz über dem Diagramm.
  const gridFor = (narrow) => ({left: 8, right: 16, top: narrow ? 74 : 34, bottom: 8, containLabel: true});

  function legendBox(colors, data, font) {
    return {data, top: 0, textStyle: {color: colors.text, fontSize: font(12)}, itemWidth: 18, itemHeight: 8};
  }

  function tooltipBox(colors, font, formatter) {
    return {
      trigger: 'axis', confine: true, formatter,
      backgroundColor: colors.surface, borderColor: colors.grid,
      textStyle: {color: colors.ink, fontSize: font(12)},
    };
  }

  const MONTH_LENGTHS_LEAP = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MONTH_STARTS_LEAP = MONTH_LENGTHS_LEAP.map((_len, index) => MONTH_LENGTHS_LEAP.slice(0, index).reduce((a, b) => a + b, 0));
  function leapSlotDate(slot) {
    let month = 11;
    while (MONTH_STARTS_LEAP[month] > slot) month--;
    return {month: month + 1, day: slot - MONTH_STARTS_LEAP[month] + 1};
  }

  // Kalendertag einer Spalte als UTC-Datum (Spalte 59 ist der 29.02. eines Schaltjahres).
  function matrixDate(year, slot) {
    const leapDay = new Date(Date.UTC(2024, 0, 1 + slot));
    return new Date(Date.UTC(year, leapDay.getUTCMonth(), leapDay.getUTCDate()));
  }

  // ECharts-Optionen für den Monatsvergleich der Energie: Monate auf der Achse, je Jahr eine Linie, Mittel und Spanne.
  // options: colors (cur, prev, text, grid, ink, surface), band (Spanne zeichnen), narrow (schmale Fläche), font (Schriftgröße).
  function energyMonthly(m, role, options) {
    const {colors} = options;
    const font = options.font || ((size) => size);
    const labels = Array.from({length: 12}, (_x, i) => monthName(i + 1, 'short'));
    const {past, avg, low, high, counts} = monthStats(role, m);
    const current = m.current.year;
    const lastPast = past[0];
    const hasAvg = counts.some((count) => count >= 2);
    const series = [];
    const legend = [];
    if (options.band && hasAvg) {
      series.push({
        name: 'low', type: 'line', stack: 'band', data: low, symbol: 'none', silent: true,
        lineStyle: {opacity: 0}, tooltip: {show: false},
      }, {
        name: 'band', type: 'line', stack: 'band', symbol: 'none', silent: true, lineStyle: {opacity: 0},
        data: high.map((top, i) => (top == null || low[i] == null ? null : top - low[i])),
        areaStyle: {color: colors.prev, opacity: 0.16},
      });
    }
    // Wie im Wetter-Monatsvergleich: höchstens SHOWN_PAST_YEARS frühere Jahre, das Vorjahr kräftig, ältere blasser, alle in der Legende.
    const shownPast = past.slice(0, SHOWN_PAST_YEARS);  // past: neuestes Jahr zuerst
    for (const year of shownPast.slice().reverse()) {
      const strong = year === lastPast;
      const data = role.values[year].map((value, i) => (isPartialStart(role, year, i) ? null : value));
      series.push({
        name: String(year), type: 'line', data, symbol: 'none', connectNulls: false,
        lineStyle: {color: colors.prev, width: strong ? 2 : 1.2, opacity: pastOpacity(shownPast.indexOf(year))},
        itemStyle: {color: colors.prev},
      });
    }
    shownPast.forEach((year, index) => legend.push(legendEntry(String(year), colors.prev, pastOpacity(index))));
    if (hasAvg) {
      series.push({
        name: 'Ø', type: 'line', data: avg, symbol: 'none',
        lineStyle: {color: colors.text, width: 2, type: 'dashed'}, itemStyle: {color: colors.text},
      });
      legend.push('Ø');
    }
    if (role.values[current]) {
      // Der laufende Monat ist erst zum Teil vergangen und würde die Linie einbrechen lassen.
      const data = role.values[current].map((value, i) => (i + 1 >= m.current.month ? null : value));
      series.push({
        name: String(current), type: 'line', data, symbol: 'circle', symbolSize: 7, z: 5,
        lineStyle: {color: colors.cur, width: 3}, itemStyle: {color: colors.cur},
      });
      legend.unshift(String(current));
    }
    const cell = (value) => (value == null ? '–' : energy(value));
    return {
      animation: false,
      grid: {left: 8, right: 16, top: options.narrow ? 74 : 34, bottom: 8, containLabel: true},
      legend: {data: legend, top: 0, textStyle: {color: colors.text, fontSize: font(12)}, itemWidth: 18, itemHeight: 8},
      xAxis: {
        type: 'category', data: labels, boundaryGap: false,
        axisLine: {lineStyle: {color: colors.grid}}, axisTick: {show: false},
        axisLabel: {color: colors.text, fontSize: font(11)}, splitLine: {lineStyle: {color: colors.grid}},
      },
      yAxis: {
        type: 'value', name: t('kWh'), nameTextStyle: {color: colors.text},
        axisLine: {lineStyle: {color: colors.grid}}, axisTick: {show: false},
        axisLabel: {color: colors.text, fontSize: font(11)}, splitLine: {lineStyle: {color: colors.grid}},
      },
      tooltip: {
        trigger: 'axis', confine: true,
        backgroundColor: colors.surface, borderColor: colors.grid,
        textStyle: {color: colors.ink, fontSize: font(12)},
        formatter: (params) => {
          const i = params[0].dataIndex;
          const running = i + 1 === m.current.month;
          const now = role.values[current] ? role.values[current][i] : null;
          let html = `<b>${escapeHtml(monthName(i + 1, 'long'))}</b>`;
          html += `<br>${current}: ${cell(now)}${running && now != null ? ' ' + escapeHtml(t('(bisher)')) : ''}`;
          if (lastPast != null) html += `<br>${lastPast}: ${cell(role.values[lastPast][i])}`;
          if (avg[i] != null) html += `<br>Ø (${counts[i]}): ${cell(avg[i])}`;
          return html;
        },
      },
      series,
    };
  }

  // ECharts-Optionen für den Monatsvergleich des Wetters (Temperatur, Regen, Sonne). m: Antwort von monatsvergleich.
  const SHOWN_PAST_YEARS = 5;

  // Deckkraft einer früheren Jahreslinie: das Vorjahr (Rang 0) voll, jedes ältere Jahr blasser, nie unter 0,3.
  function pastOpacity(rank) {
    return rank <= 0 ? 1 : Math.max(0.3, 0.7 - 0.1 * rank);
  }

  // Farbe mit Deckkraft als rgba (nur für #rrggbb; alles andere bleibt unverändert).
  function withAlpha(color, alpha) {
    const hex = /^#([0-9a-f]{6})$/i.exec(String(color).trim());
    if (!hex) return color;
    const n = parseInt(hex[1], 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${Math.round(alpha * 100) / 100})`;
  }

  // Legendeneintrag in genau dem Ton der Linie: das Zeichen soll zeigen, wie blass das Jahr im Diagramm ist.
  function legendEntry(name, color, opacity = 1) {
    const tone = withAlpha(color, opacity);
    return {name, itemStyle: {color: tone, opacity: 1}, lineStyle: {color: tone, opacity: 1}};
  }

  function weatherMonthly(m, options) {
    const {colors} = options;
    const font = options.font || ((size) => size);
    const decimals = m.decimals != null ? m.decimals : (m.metric === 'temperature' ? 1 : (m.unit === 'min' || m.unit === 'h' ? 0 : 1));
    const labels = Array.from({length: 12}, (_x, i) => monthName(i + 1, 'short'));
    const yearKeys = Object.keys(m.years).map(Number).sort((a, b) => a - b);
    const current = String(m.current_year);
    const lastPast = yearKeys.filter((year) => year < m.current_year).pop();
    const hasAvg = m.counts.some((count) => count > 0);
    const series = [];
    const legend = [];
    if (options.band && hasAvg) {
      series.push({
        name: 'low', type: 'line', stack: 'band', data: m.low, symbol: 'none', silent: true,
        lineStyle: {opacity: 0}, tooltip: {show: false},
      }, {
        name: 'band', type: 'line', stack: 'band', symbol: 'none', silent: true, lineStyle: {opacity: 0},
        data: m.high.map((high, i) => (high == null || m.low[i] == null ? null : high - m.low[i])),
        areaStyle: {color: colors.prev, opacity: 0.16},
      });
    }
    // Linien nur für die letzten SHOWN_PAST_YEARS früheren Jahre; Ø und Band gelten für alle Jahre.
    const shownPast = yearKeys.filter((year) => year < m.current_year).slice(-SHOWN_PAST_YEARS);
    // Das Vorjahr kräftig, ältere Jahre in immer blasseren Tönen derselben Farbe; alle stehen in der Legende (neueste zuerst).
    shownPast.forEach((year, index) => {
      const rank = shownPast.length - 1 - index;
      const strong = year === lastPast;
      series.push({
        name: String(year), type: 'line', data: m.years[year], symbol: 'none', connectNulls: false,
        lineStyle: {color: colors.prev, width: strong ? 2 : 1.2, opacity: pastOpacity(rank)},
        itemStyle: {color: colors.prev},
      });
    });
    shownPast.slice().reverse().forEach((year, index) => legend.push(legendEntry(String(year), colors.prev, pastOpacity(index))));
    if (hasAvg) {
      series.push({
        name: 'Ø', type: 'line', data: m.avg, symbol: 'none',
        lineStyle: {color: colors.text, width: 2, type: 'dashed'}, itemStyle: {color: colors.text},
      });
      legend.push('Ø');
    }
    if (m.years[current]) {
      series.push({
        name: current, type: 'line', data: m.years[current], symbol: 'circle', symbolSize: 7, z: 5,
        lineStyle: {color: colors.cur, width: 3}, itemStyle: {color: colors.cur},
      });
      legend.unshift(current);
    }
    const unit = unitLabel(m.unit);
    return {
      animation: false, grid: gridFor(options.narrow), legend: legendBox(colors, legend, font),
      xAxis: {type: 'category', data: labels, boundaryGap: false, ...axisStyle(colors, font)},
      yAxis: {type: 'value', scale: m.metric === 'temperature', name: unit, nameTextStyle: {color: colors.text}, ...axisStyle(colors, font)},
      tooltip: tooltipBox(colors, font, (params) => {
        const i = params[0].dataIndex;
        const cell = (value) => (value == null ? '–' : `${num(value, decimals)} ${escapeHtml(unit)}`);
        const running = i === m.current_month - 1;
        let html = `<b>${escapeHtml(monthName(i + 1, 'long'))}</b>`;
        const now = m.years[current] ? m.years[current][i] : null;
        html += `<br>${current}: ${cell(now)}${running && now != null ? ' ' + escapeHtml(t('(bisher)')) : ''}`;
        if (lastPast != null) html += `<br>${lastPast}: ${cell(m.years[lastPast][i])}`;
        if (m.avg[i] != null) {
          html += `<br>Ø (${m.counts[i]}): ${cell(m.avg[i])}`;
          if (now != null && !running) html += `<br>${escapeHtml(t('Abweichung'))}: ${num(now - m.avg[i], decimals)} ${escapeHtml(unit === '°C' ? 'K' : unit)}`;
        }
        return html;
      }),
      series,
    };
  }

  // ECharts-Optionen des Tagesverlaufs im Wetter (Roadmap 1.59). d: Antwort von tagesverlauf. Temperatur als Linie, Niederschlag
  // und Sonnenstunden als Balken; der Vergleichszeitraum immer als graue gestrichelte Linie, Tag k über Tag k.
  // options: colors (cur, sun, text, grid, ink, surface), narrow, font, compareName (Legendentext des Vergleichs).
  function weatherCourse(d, options) {
    const {colors} = options;
    const font = options.font || ((size) => size);
    const decimals = d.unit === 'min' ? 0 : 1;
    const weekly = d.granularity === 'week';
    const dayFormat = new Intl.DateTimeFormat(LOCALE, weekly
      ? {day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC'}
      : {day: '2-digit', month: '2-digit', timeZone: 'UTC'});
    const longFormat = new Intl.DateTimeFormat(LOCALE, {day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC'});
    const when = (iso, format) => format.format(new Date(`${iso}T12:00:00Z`));
    const isLine = d.metric === 'temperature';
    const tone = d.metric === 'sun' ? colors.sun : colors.cur;
    const series = [];
    const legend = [];
    const lastIndex = d.values.length - 1;
    series.push(isLine ? {
      name: 'now', type: 'line', data: d.values, symbol: 'circle', symbolSize: d.values.length > 40 ? 0 : 6, connectNulls: false, z: 5,
      lineStyle: {color: tone, width: 2.5}, itemStyle: {color: tone},
      markPoint: lastIndex >= 0 && d.values[lastIndex] != null
        ? {symbol: 'circle', symbolSize: 9, itemStyle: {color: colors.ink}, label: {show: false}, data: [{coord: [lastIndex, d.values[lastIndex]]}]}
        : undefined,
    } : {
      name: 'now', type: 'bar', data: d.values, itemStyle: {color: tone, opacity: 0.85}, barMaxWidth: 28, z: 3,
    });
    legend.push({name: 'now', itemStyle: {color: tone}, lineStyle: {color: tone}});
    if (d.compare) {
      series.push({
        name: 'compare', type: 'line', data: d.compare.values, symbol: 'none', connectNulls: false, z: 6,
        lineStyle: {color: colors.text, width: 1.6, type: 'dashed'}, itemStyle: {color: colors.text},
      });
      legend.push({name: 'compare', itemStyle: {color: colors.text}, lineStyle: {color: colors.text, type: 'dashed'}});
    }
    const names = {now: options.nowName || '', compare: options.compareName || ''};
    return {
      animation: false, grid: gridFor(options.narrow),
      legend: {...legendBox(colors, legend.map((entry) => entry.name), font), formatter: (name) => names[name] || name},
      xAxis: {
        type: 'category', data: d.dates.map((iso) => when(iso, dayFormat)), boundaryGap: !isLine,
        ...axisStyle(colors, font), axisLabel: {color: colors.text, fontSize: font(11), hideOverlap: true},
      },
      yAxis: {type: 'value', scale: isLine, name: unitLabel(d.unit), nameTextStyle: {color: colors.text}, ...axisStyle(colors, font)},
      tooltip: tooltipBox(colors, font, (params) => {
        const i = params[0].dataIndex;
        const cell = (value) => (value == null ? '–' : `${num(value, decimals)} ${escapeHtml(unitLabel(d.unit))}`);
        const range = (iso, span) => (weekly
          ? `${when(iso, longFormat)}–${when(new Date(Date.parse(`${iso}T12:00:00Z`) + (span - 1) * 86400000).toISOString().slice(0, 10), longFormat)}`
          : when(iso, longFormat));
        let html = `<b>${escapeHtml(range(d.dates[i], weekly ? 7 : 1))}</b><br>${cell(d.values[i])}`;
        if (d.compare) html += `<br>${escapeHtml(names.compare)} (${escapeHtml(range(d.compare.dates[i], weekly ? 7 : 1))}): ${cell(d.compare.values[i])}`;
        return html;
      }),
      series,
    };
  }

  // ECharts-Optionen der Jahresübersicht des Wetters (Jahre × 366 Tage als Heatmap). m: Antwort von matrix.
  // options: colors (cur, prev, cold, text, grid, ink, surface, sun, sunSoft, overcast), narrow, font; sequential: Farbverlauf von
  // surface nach cold wie beim Niederschlag (für Größen ohne Vorzeichen, etwa Energie je Tag); missingLabel: Text für Felder ohne Wert.
  function weatherMatrix(m, options) {
    const {colors} = options;
    const font = options.font || ((size) => size);
    const isPrecip = m.metric === 'precip';
    const decimals = isPrecip && m.unit === 'min' ? 0 : 1;
    const unit = unitLabel(m.unit);
    const isSun = m.metric === 'sun';
    const inRange = isPrecip || options.sequential
      ? [colors.surface, colors.cold]
      : [colors.cold, colors.surface, colors.prev];
    const sunPieces = [
      {value: 2, label: t('sonnig'), color: colors.sun},
      {value: 1, label: t('wechselhaft'), color: colors.sunSoft},
      {value: 0, label: t('trüb'), color: colors.overcast},
    ];
    const hidden = {itemStyle: {borderWidth: 0}};
    // Den 29. Februar gibt es nur in Schaltjahren: in allen anderen Zeilen bleibt Spalte 59 sonst als weißer Strich stehen.
    const isLeap = (year) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const noLeapDay = m.years.map((year, row) => (isLeap(year) ? null : [59, row, 0])).filter(Boolean);
    return {
      animation: false,
      grid: {left: 8, right: 16, top: 6, bottom: 52, containLabel: true},
      xAxis: {
        type: 'category', data: Array.from({length: 366}, (_x, i) => i), splitArea: {show: false},
        axisLine: {lineStyle: {color: colors.grid}}, axisTick: {show: false},
        axisLabel: {
          color: colors.text, fontSize: font(11),
          interval: (index) => MONTH_STARTS_LEAP.includes(index),
          formatter: (_value, index) => monthName(leapSlotDate(index).month, options.narrow ? 'narrow' : 'short'),
        },
      },
      yAxis: {
        type: 'category', data: m.years.map(String), inverse: true,
        axisLine: {show: false}, axisTick: {show: false}, axisLabel: {color: colors.text, fontSize: font(11)},
      },
      visualMap: isSun ? {
        type: 'piecewise', pieces: sunPieces, seriesIndex: 1, orient: 'horizontal', left: 'center', bottom: 4,
        itemWidth: 14, itemHeight: 14, textStyle: {color: colors.text, fontSize: font(11)},
      } : {
        type: 'continuous', min: m.min, max: m.max, seriesIndex: 1, calculable: false, orient: 'horizontal',
        left: 'center', bottom: 4, itemWidth: 12, itemHeight: 140, inRange: {color: inRange},
        textStyle: {color: colors.text, fontSize: font(11)},
        text: [`${num(m.max, decimals)} ${unit}`, `${num(m.min, decimals)} ${unit}`],
      },
      tooltip: {
        confine: true, backgroundColor: colors.surface, borderColor: colors.grid,
        textStyle: {color: colors.ink, fontSize: font(12)},
        formatter: (param) => {
          const [slot, row, value] = param.data;
          if (param.seriesIndex === 2) return `<b>${escapeHtml(m.years[row])}</b><br>${escapeHtml(t('Den 29. Februar gibt es nur in Schaltjahren'))}`;
          const when = matrixDate(m.years[row], slot);
          const label = new Intl.DateTimeFormat(LOCALE, {day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC'}).format(when);
          if (param.seriesIndex === 0) {
            const missing = options.missingLabel || (isSun ? t('Keine Tagesklasse') : t('Zu wenige Werte'));
            return `<b>${escapeHtml(label)}</b><br>${escapeHtml(missing)}`;
          }
          if (isSun) {
            const hours = m.hours ? m.hours[when.toISOString().slice(0, 10)] : null;
            return `<b>${escapeHtml(label)}</b><br>${escapeHtml(sunPieces.find((piece) => piece.value === value).label)}`
              + (hours == null ? '' : `<br>${escapeHtml(num(hours, 1))} ${escapeHtml(t('Sonnenstunden'))}`);
          }
          return `<b>${escapeHtml(label)}</b><br>${escapeHtml(num(value, decimals))} ${escapeHtml(unit === '°C' ? '°C' : unit)}`;
        },
      },
      series: [
        {
          type: 'heatmap', data: m.missing.map(([slot, row]) => [slot, row, 0]), silent: false, ...hidden,
          itemStyle: {color: colors.grid, borderWidth: 0},
        },
        {type: 'heatmap', data: m.cells, ...hidden},
        {type: 'heatmap', data: noLeapDay, silent: false, itemStyle: {color: colors.grid, opacity: 0.45, borderWidth: 0}},
      ],
    };
  }

  // Zahlenformat wie auf der Seite (NumberFormat der App).
  const fmt = (value, decimals) => (value == null ? '—' : NumberFormat.fmt(value, decimals));

  // ECharts-Optionen des Tageslastprofils (Wochentag/Tag × Stunde). data: Antwort von energiedashboard/heatmap.
  // options: colors (ink, accent, surfaceAlt, surface, mono), font.
  function energyHeatmap(data, options) {
    const font = options.font || ((size) => size);
    const {ink, accent, surfaceAlt, surface, mono} = options.colors;
    const dayLabels = data.rows.map((row) => row.label);
    const hourLabels = Array.from({length: 24}, (_, h) => String(h));
    const cells = [];
    data.rows.forEach((row, rIdx) => {
      row.hours.forEach((value, hIdx) => {
        if (value != null) cells.push([hIdx, rIdx, value]);
      });
    });
    const fmtValue = (value) => fmt(value, value < 10 ? 2 : 1);
    return {
      tooltip: {
        trigger: 'item',
        formatter: (p) => `${p.marker}${dayLabels[p.value[1]]} ${p.value[0]}:00: <strong>${fmtValue(p.value[2])} kWh</strong>`,
      },
      grid: {containLabel: true, left: 4, right: 8, top: 8, bottom: 4},
      xAxis: {
        type: 'category', data: hourLabels, position: 'top',
        splitArea: {show: false}, axisLine: {show: false}, axisTick: {show: false},
        axisLabel: {
          color: ink, fontFamily: mono, fontSize: font(9), interval: 2, margin: 4,
          formatter: (value) => value + ':00',
        },
      },
      yAxis: {
        type: 'category', data: dayLabels, inverse: true,
        axisLine: {show: false}, axisTick: {show: false},
        axisLabel: {color: ink, fontSize: font(10.5)},
      },
      visualMap: {show: false, min: 0, max: data.max_value || 1, inRange: {color: [surfaceAlt, accent]}},
      series: [{
        type: 'heatmap',
        data: cells,
        itemStyle: {borderColor: surface, borderWidth: 1, borderRadius: 2},
        emphasis: {itemStyle: {shadowBlur: 8, shadowColor: 'rgba(0,0,0,0.25)'}},
      }],
    };
  }

  // ECharts-Optionen des Rings der Anteile (Verbraucher oder Versorgung). items: [{name, value}], colorAt(index): Farbe
  // des Eintrags, surface: Rand zwischen den Stücken.
  function energyShares(items, options) {
    const {colorAt, surface} = options;
    return {
      tooltip: {
        trigger: 'item',
        formatter: (p) => `${p.marker}${escapeHtml(p.name)}: <strong>${fmt(p.value, p.value < 10 ? 2 : 1)} kWh</strong> (${fmt(p.percent, 0)} %)`,
      },
      series: [{
        type: 'pie',
        radius: ['52%', '85%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: {borderColor: surface, borderWidth: 2},
        label: {show: false},
        labelLine: {show: false},
        emphasis: {
          scaleSize: 6,
          itemStyle: {shadowBlur: 12, shadowColor: 'rgba(0,0,0,0.25)'},
        },
        data: items.map((item, idx) => ({name: item.name, value: item.value, itemStyle: {color: colorAt(idx)}})),
      }],
    };
  }

  window.ElementChartRender = {
    energyHeatmap, energyShares,energyMonthly, weatherMonthly, weatherCourse, weatherMatrix, pastOpacity, legendEntry};
})();
