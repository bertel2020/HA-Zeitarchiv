// Bereiche eines Charts (Roadmap 1.100): mehrere Zeichenflächen untereinander mit einer gemeinsamen Zeitachse.
// Reine Rechnung ohne DOM und ohne ECharts, damit Chart-Seite und Kachel dasselbe zeichnen und node sie testen kann.
//
// `value` ist die gespeicherte Form (saved_charts.chart_areas):
//   {areas: [{id: 'a1', title: 'Heizkreis', height: 's'|'m'|'l'}], members: {entity_id: 'a1'}}
// Dazu bei fester Gruppierung `bucket`: 'raw' oder Sekunden; ohne den Schlüssel gilt „Automatisch“.
// `areas` ist das Ergebnis von resolve(). Zeiten sind Unix-Millisekunden, wo nichts anderes steht.
(function (root) {
  'use strict';

  const MAX_AREAS = 8;
  const WEIGHT = {s: 1, m: 2, l: 3};
  // Höhe einer Grundeinheit, Titelzeile eingeschlossen: fünf mittlere Bereiche ergeben 750 px plus Zeitachse.
  const UNIT_PX = 75;
  const UNIT_PX_MOBILE = 60;
  // Zeile über jedem Bereich für seinen Titel; Platz der Zeitbeschriftung unter dem letzten.
  const TITLE_PX = 24;
  const AXIS_PX = 34;
  // Abstand Beschriftung–Achse (8, ECharts-Standard) plus etwas Luft, wie in axis-fit.js.
  const LABEL_GAP = 12;
  const MIN_LEFT = 24;
  const MIN_RIGHT = 10;
  // Breiter als dieser Anteil darf kein Rand werden, sonst bleibt vom Chart nichts übrig.
  const MAX_SHARE = 0.4;

  // Feste Gruppierung. Stufen und Grenzen wie auf dem Server (limits.py: BUCKET_SECONDS, MAX_BUCKET_POINTS,
  // MAX_CHART_BUCKET_POINTS). Je Zeitraum zählt der längste Fall: 31 Tage, Schaltjahr, drei Schalttage.
  const BUCKETS = [60, 300, 900, 3600, 86400];
  const MAX_POINTS = 50000;
  const MAX_CHART_POINTS = 500000;
  const DAY = 86400;
  const RANGE_SECONDS = {hour: 3600, day: DAY, week: 7 * DAY, month: 31 * DAY, year: 366 * DAY, decade: 3653 * DAY};
  const RAW_RANGES = ['hour', 'day', 'week'];

  const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const weight = area => WEIGHT[area.height] || WEIGHT.m;
  const drawn = areas => areas.filter(area => !area.empty);

  // Gültige Bereiche der gespeicherten Form; nimmt auch die Liste aus resolve().
  function listOf(value) {
    const raw = Array.isArray(value) ? value : (value && Array.isArray(value.areas) ? value.areas : []);
    const seen = new Set();
    return raw.filter(area => {
      if (!area || typeof area.id !== 'string' || !/^a[1-9][0-9]{0,2}$/.test(area.id) || seen.has(area.id)) return false;
      seen.add(area.id);
      return true;
    }).slice(0, MAX_AREAS);
  }

  // Bereich jeder Serie. Ohne (gültige) Zuordnung gehört sie in den ersten.
  function membership(value, list, ids) {
    const members = (value && value.members) || {};
    const known = new Set(list.map(area => area.id));
    return new Map(ids.map(id => [id, has(members, id) && known.has(members[id]) ? members[id] : list[0].id]));
  }

  // Bereiche mit ihren Mitgliedern in der Reihenfolge von `ids`. Leere bleiben in der Liste und sind markiert:
  // der Editor zeigt sie, layout(), chartHeight() und fit() lassen sie aus.
  function resolve(value, ids) {
    const list = listOf(value);
    if (!list.length) return [];
    const areaOf = membership(value, list, ids);
    return list.map(area => {
      const members = ids.filter(id => areaOf.get(id) === area.id);
      return {
        id: area.id, title: typeof area.title === 'string' ? area.title : '',
        height: has(WEIGHT, area.height) ? area.height : 'm', members, empty: !members.length,
      };
    });
  }

  // Bereichsmodus: mehr als ein angelegter Bereich. Es zählen auch leere, sonst spränge der Modus beim Ausblenden
  // einer Serie.
  function active(value) {
    return listOf(value).length > 1;
  }

  // --- Feste Gruppierung --------------------------------------------------------------------------------------------

  // 'auto', 'raw' oder Sekunden. Ohne mehrere Bereiche gibt es keine feste Gruppierung.
  function grouping(value) {
    const bucket = active(value) ? value.bucket : null;
    return bucket === 'raw' || BUCKETS.includes(bucket) ? bucket : 'auto';
  }

  function withGrouping(value, step) {
    const {bucket, ...rest} = value || {};
    return step === 'auto' ? rest : {...rest, bucket: step};
  }

  // Warum eine Stufe für diesen Zeitraum nicht geht: null (geht), {reason: 'raw'}, {reason: 'series', points} oder
  // {reason: 'chart', points, count}. series: Zahl der Serien, die geladen werden.
  function groupingLock(step, {range, series = 1}) {
    if (step === 'auto') return null;
    if (step === 'raw') return RAW_RANGES.includes(range) ? null : {reason: 'raw'};
    const points = Math.floor(RANGE_SECONDS[range] / step);
    if (points > MAX_POINTS) return {reason: 'series', points};
    return points * series > MAX_CHART_POINTS ? {reason: 'chart', points: points * series, count: series} : null;
  }

  // Schrittweite eines Balkens (step in barLayout()) zu einer Stufe. „Roh“ gibt es nur für Linien, Balken brauchen einen
  // Abschnitt und stehen dann auf der feinsten Stufe. Tage rechnet der Kalender (23 oder 25 Stunden).
  function stepOf(bucket) {
    return bucket === DAY ? {days: 1} : {seconds: bucket === 'raw' ? BUCKETS[0] : bucket};
  }

  const stepSeconds = step => step.seconds || (step.days ? step.days * DAY : step.months * 30 * DAY);

  // Stufe der Balken im gezeigten Ausschnitt bei „Automatisch“: Sekunden oder null, wenn die geladene (base) schon so fein
  // ist. Die Grenzen ergeben etwa 12 bis 120 Balken; auf schmalen Flächen kommen Stunden erst ab zwei Tagen.
  function barStep(spanMs, base, small) {
    const hours = spanMs / 3600000;
    const step = hours <= 1 ? 60 : hours <= 3 ? 300 : hours < 6 ? 900 : hours <= (small ? 48 : 96) ? 3600 : hours <= 2880 ? DAY : null;
    return step && step < stepSeconds(base) ? step : null;
  }

  // Fenster [from, to) in Sekunden, das an keiner Stelle einen groben Balken anschneidet: Es wächst, bis alle Abschnitte
  // der Balken (items wie in barLayout()), die es berührt, ganz darin liegen. limit: [Beginn, Ende] der geladenen Daten,
  // bei fortlaufenden Zeiträumen beginnt der erste Abschnitt davor.
  function wholeBars(items, win, limit, {calendarSpan} = {}) {
    let {from, to} = win;
    for (let changed = true; changed;) {
      changed = false;
      for (const item of items) {
        const spanAt = pointSpanner(item, calendarSpan);
        for (const point of item.points) {
          const [begin, end] = spanAt(point);
          if (end <= from || begin >= to) continue;
          if (begin < from || end > to) changed = true;
          from = Math.min(from, begin);
          to = Math.max(to, end);
        }
      }
    }
    return {from: Math.max(from, limit[0]), to: Math.min(to, limit[1])};
  }

  function chartHeight(areas, {mobile = false} = {}) {
    const units = drawn(areas).reduce((sum, area) => sum + weight(area), 0);
    return units ? units * (mobile ? UNIT_PX_MOBILE : UNIT_PX) + AXIS_PX : 0;
  }

  // Zeichenflächen und Achsenplätze. Links und rechts gilt für alle Bereiche der größte nötige Rand, denn nur mit
  // gleichen Rändern steht derselbe Zeitpunkt überall auf demselben Pixel (containLabel rechnet je Bereich).
  //
  // axes: [{areaId, labels: [Text, …]}] in Zeichenreihenfolge; je Bereich abwechselnd links und rechts, weitere nach
  //   außen versetzt. Statt labels geht auch eine fertige Breite `width`. measure(text) -> Breite in Pixeln.
  // minLeft/minRight: Ränder, die nicht unterschritten werden (beim Zoomen die bisherigen, sonst wandert das Chart).
  // Ergebnis: {left, right, grids: [{areaId, …}], axes: [{areaId, gridIndex, position, offset, width, splitLine}]};
  //   axes folgt der Eingabe, Achsen nicht gezeichneter Bereiche fehlen.
  function layout({areas, width, height, axes = [], measure, minLeft = 0, minRight = 0}) {
    const shown = drawn(areas);
    const count = new Map();
    const used = new Map();
    const need = {left: Math.max(MIN_LEFT, minLeft), right: Math.max(MIN_RIGHT, minRight)};
    const placed = [];
    for (const axis of axes) {
      const gridIndex = shown.findIndex(area => area.id === axis.areaId);
      if (gridIndex === -1) continue;
      const nth = count.get(axis.areaId) || 0;
      count.set(axis.areaId, nth + 1);
      const position = nth % 2 ? 'right' : 'left';
      const key = `${axis.areaId}|${position}`;
      const offset = used.get(key) || 0;
      const own = axis.width != null ? axis.width
        : Math.ceil(Math.max(0, ...(axis.labels || []).map(label => measure(label)))) + LABEL_GAP;
      used.set(key, offset + own);
      need[position] = Math.max(need[position], offset + own);
      placed.push({areaId: axis.areaId, gridIndex, position, offset, width: own, splitLine: nth === 0});
    }
    const cap = width > 0 ? Math.floor(width * MAX_SHARE) : Infinity;
    const left = Math.min(cap, need.left);
    const right = Math.min(cap, need.right);

    const total = shown.reduce((sum, area) => sum + weight(area), 0);
    const room = Math.max(0, height - AXIS_PX);
    let before = 0;
    const grids = shown.map(area => {
      // Beide Kanten aus der laufenden Summe gerundet: so gehen durch das Runden keine Pixel verloren.
      const top = Math.round(room * before / total) + TITLE_PX;
      before += weight(area);
      const bottom = Math.round(room * before / total);
      return {areaId: area.id, left, right, top, height: Math.max(1, bottom - top), containLabel: false};
    });
    return {left, right, grids, axes: placed};
  }

  // Welche Bereiche in eine Kachel passen: so viele von oben, dass jeder mindestens `min` Pixel hoch ist, aber
  // mindestens einer. hidden = Zahl der übrigen („+2 Bereiche“).
  function fit(areas, heightPx, min = 60) {
    const all = drawn(areas);
    let n = all.length;
    for (; n > 1; n--) {
      const weights = all.slice(0, n).map(weight);
      const unit = heightPx / weights.reduce((sum, w) => sum + w, 0);
      if (unit * Math.min(...weights) >= min) break;
    }
    return {shown: all.slice(0, n), hidden: all.length - n};
  }

  // Legende nach Bereichen: vor den Einträgen jedes Bereichs eine Kopfzeile {head, key, areaId, count, open}. Eingeklappt
  // (closed: Liste der Bereichs-IDs) bleibt nur sie. Bereiche ohne Eintrag fehlen; ohne Bereiche bleibt die Liste, wie sie ist.
  // entries: [{key, areaId, members}] in Reihenfolge der Serien; members mit `extra` sind Zusatzzeilen, keine Serien.
  function legendRows(areas, entries, closed = []) {
    if (!areas.length) return entries;
    return areas.flatMap(area => {
      const own = entries.filter(entry => entry.areaId === area.id);
      if (!own.length) return [];
      const open = !closed.includes(area.id);
      const count = own.reduce((sum, entry) => sum + entry.members.filter(member => !member.extra).length, 0);
      return [{head: true, key: `area:${area.id}`, areaId: area.id, count, open, members: []}, ...(open ? own : [])];
    });
  }

  // Erster Index mit data[i][0] >= t; data ist nach der Zeit sortiert.
  function lowerBound(data, t) {
    let low = 0, high = data.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (data[middle][0] < t) low = middle + 1; else high = middle;
    }
    return low;
  }

  // Kleinster und größter Wert einer Y-Achse im Ausschnitt [from, to], ohne Luft und Rundung: {min, max, bars} oder null.
  // series: [{data: [[t, Wert], …]}] für Linien, [{bars: Ergebnis von barLayout()}] für Balken.
  // Bei Linien zählt der Punkt vor und nach dem Rand mit: die Linie läuft dorthin, und bei Messwerten gilt der letzte
  // Wert vor dem Ausschnitt noch in ihm. Balken schließen die Null immer ein.
  function visibleExtent(series, from, to) {
    let min = Infinity, max = -Infinity, bars = false;
    const add = value => {
      if (!Number.isFinite(value)) return;  // Lücke (null)
      if (value < min) min = value;
      if (value > max) max = value;
    };
    for (const item of series) {
      if (item.bars) {
        for (const bar of item.bars) {
          if (bar[1] <= from || bar[0] >= to) continue;
          bars = true;
          add(0);
          add(bar[3]);
        }
        continue;
      }
      const data = item.data || [];
      let first = lowerBound(data, from);
      if (first > 0 && (first === data.length || data[first][0] > from)) first -= 1;
      const last = Math.min(data.length - 1, lowerBound(data, to));
      for (let i = first; i <= last; i++) add(data[i][1]);
    }
    return min <= max ? {min, max, bars} : null;
  }

  // Balken als Rechtecke in Datenwerten, je Serie eine Liste [Beginn, Ende, unten, oben, Wert, Platz, Plätze]:
  // „unten“ ist die Kante zur Null hin, „oben“ das Ende des Balkens (bei negativen Werten also darunter).
  //
  // series: [{areaId, points: [{ts, value, step}], step, origin}]; step am Punkt gilt nur für ihn (beim Zoom nachgeladene,
  //   feinere Abschnitte zwischen den groben). ts und origin (Beginn des Fensters) in Sekunden wie vom
  //   Server, step = {seconds} | {days} | {months}. Tage und Monate rechnet der Kalender des Servers: der Tag der
  //   Zeitumstellung hat 23 oder 25 Stunden, der Februar ist schmaler als der März.
  // stackKeys: je Serie der Stapel oder null (steht für sich). Jeder Stapel und jede einzelne Serie bekommt einen Platz
  //   im Zeitabschnitt. Plätze und Stapel zählen je Bereich, auch wenn der Schlüssel in zweien derselbe ist.
  function barLayout(series, stackKeys = [], {calendarSpan} = {}) {
    const slotsByArea = new Map();
    const slotOf = series.map((item, i) => {
      if (!slotsByArea.has(item.areaId)) slotsByArea.set(item.areaId, new Map());
      const slots = slotsByArea.get(item.areaId);
      const key = stackKeys[i] == null ? i : `s${stackKeys[i]}`;  // Zahl = einzelne Serie, nie gleich einem Stapel
      if (!slots.has(key)) slots.set(key, {index: slots.size, sums: new Map()});
      return slots.get(key);
    });
    return series.map((item, i) => {
      const {index, sums} = slotOf[i];
      const slots = slotsByArea.get(item.areaId).size;
      const spanAt = pointSpanner(item, calendarSpan);
      const out = [];
      for (const point of item.points) {
        const {value} = point;
        if (!Number.isFinite(value)) continue;
        const [begin, end] = spanAt(point);
        // Positive und negative Werte stapeln getrennt, jede Seite von der Null weg.
        const key = `${begin}|${value < 0 ? '-' : '+'}`;
        const base = sums.get(key) || 0;
        sums.set(key, base + value);
        out.push([begin * 1000, end * 1000, base, base + value, value, index, slots]);
      }
      return out;
    });
  }

  // Abschnitt eines Balkens: Zeitstempel -> [Beginn, Ende], alles in Sekunden.
  function spanner({step, origin}, calendarSpan) {
    if (step && step.seconds > 0) return ts => [ts, ts + step.seconds];
    if (!step || !(step.days > 0 || step.months > 0)) throw new Error('chart-areas: Balken ohne Schrittweite');
    const calendar = calendarSpan || root.ServerTime.calendarSpan;
    let span = [0, 0];  // die Punkte sind sortiert, das spart je Punkt eine Datumsrechnung
    return ts => {
      if (ts < span[0] || ts >= span[1]) span = calendar(ts, step, origin);
      return span;
    };
  }

  // Wie spanner(), aber für Punkte, die ihre eigene Schrittweite tragen können: Punkt -> [Beginn, Ende].
  function pointSpanner({step, origin}, calendarSpan) {
    const byStep = new Map();
    return point => {
      const own = point.step || step;
      if (!byStep.has(own)) byStep.set(own, spanner({step: own, origin}, calendarSpan));
      return byStep.get(own)(point.ts);
    };
  }

  // Punkte einer Balkenserie (item wie in barLayout()) mit feineren im Fenster: Jeder Balken, der es berührt, weicht den
  // feinen. Deshalb gehört ein Fenster aus wholeBars() dazu, sonst fehlte der Teil außerhalb.
  function replaceBars(item, fine, win, {calendarSpan} = {}) {
    const spanAt = pointSpanner(item, calendarSpan);
    const rest = item.points.filter(point => {
      const [begin, end] = spanAt(point);
      return end <= win.from || begin >= win.to;
    });
    return [...rest, ...fine].sort((a, b) => a.ts - b.ts);
  }

  // Titelzeilen der Bereiche für ECharts: der Name und dahinter, wofür ein Balken steht (notes je Bereich, '' = nichts).
  // Zwei Texte statt eines, damit nur der Name gekürzt wird. measure(text) -> Breite in Pixeln.
  function titles({areas, plan, notes = [], width, fontSize, fontFamily, ink, muted, measure}) {
    const room = Math.max(40, width - plan.left - plan.right - 16);
    const names = [];
    const steps = [];
    areas.forEach((area, i) => {
      const note = notes[i] || '';
      const noteWidth = note ? Math.ceil(measure(note)) + 10 : 0;
      const nameRoom = Math.max(40, room - noteWidth);
      const top = plan.grids[i].top - 20;
      const nameWidth = area.title ? Math.min(nameRoom, Math.ceil(measure(area.title)) + 10) : 0;
      names.push({
        text: area.title, padding: 0, left: plan.left + 8, top,
        textStyle: {fontFamily, fontWeight: 600, color: ink, fontSize, overflow: 'truncate', width: nameRoom},
      });
      steps.push({
        text: note, padding: 0, left: plan.left + 8 + nameWidth, top,
        textStyle: {fontFamily, fontWeight: 400, color: muted, fontSize},
      });
    });
    return [...names, ...steps];
  }

  // renderItem einer custom-Serie mit den Zeilen aus barLayout(). ECharts-eigene Balken (type 'bar') verschieben die
  // Zeitachse ihres Bereichs um die Balkenbreite, das Fadenkreuz stünde dann in den Bereichen verschieden.
  function renderBar(params, api) {
    const area = params.coordSys;
    const start = api.coord([api.value(0), api.value(3)]);
    const end = api.coord([api.value(1), api.value(2)]);
    const width = end[0] - start[0];
    const gap = width > 4 ? Math.min(2, width * 0.12) : 0;
    const single = (width - gap) / api.value(6);
    const x = start[0] + gap / 2 + api.value(5) * single;
    // Am Rand des Bereichs beschneiden: im Zoom reichen Balken weit darüber hinaus.
    const left = Math.max(area.x, x);
    const right = Math.min(area.x + area.width, x + Math.max(1, single));
    const top = Math.max(area.y, Math.min(start[1], end[1]));
    const bottom = Math.min(area.y + area.height, Math.max(start[1], end[1]));
    if (!(right > left) || !(bottom > top)) return undefined;
    return {
      type: 'rect', shape: {x: left, y: top, width: right - left, height: bottom - top},
      style: {fill: api.visual('color')}, emphasisDisabled: true,
    };
  }

  // Optionen, die sich mit mehreren Bereichen nicht vertragen. Nur Kennungen, die Texte stehen in der Oberfläche.
  //
  // Dieselbe Regel prüft der Server beim Speichern (chart_area_conflicts() in chart_types.py).
  //
  // state: {areas: value, compare, stacked, normalize, horizontal, resolutionPreset, chartType, hasState, showValues,
  //   barIds, thresholdIds}. Es zählt, was wirkt: „Anteile (%)“ ohne „Gestapelt“ und „horizontal“ ohne „Voll“ stören nicht.
  //   stacked deshalb nur melden, wenn mindestens zwei Balken da sind.
  // locked: {Option: Grund} im Bereichsmodus, sonst leer. Grund 'areas' = geht nicht mit mehreren Bereichen, 'bars' =
  //   geht dort nicht an Balken ('thresholds' sperrt nur die Schwellen der Balken, Linien behalten ihre).
  // blocking: eingeschaltete Optionen, die einem weiteren Bereich im Weg stehen.
  // add: null = „+ Bereich“ ist frei, sonst {reason: 'options', options} oder {reason: 'max'}.
  const VIEWS = ['timeline', 'donut', 'shares', 'changes', 'heatmap'];
  function conflicts(state) {
    const bars = state.barIds || [];
    const full = state.resolutionPreset === 'full';
    const locked = {};
    if (active(state.areas)) {
      for (const option of ['compare', 'normalize', 'horizontal', 'full', ...VIEWS, 'states']) locked[option] = 'areas';
      if (bars.length) { locked.showValues = 'bars'; locked.thresholds = 'bars'; }
    }
    const on = {
      compare: state.compare, normalize: state.normalize && state.stacked, horizontal: state.horizontal && full, full,
      states: state.hasState, showValues: state.showValues && bars.length,
      thresholds: (state.thresholdIds || []).some(id => bars.includes(id)),
    };
    if (VIEWS.includes(state.chartType)) on[state.chartType] = true;
    const blocking = Object.keys(on).filter(option => on[option]);
    let add = null;
    if (blocking.length) add = {reason: 'options', options: blocking};
    else if (listOf(state.areas).length >= MAX_AREAS) add = {reason: 'max'};
    return {locked, blocking, add};
  }

  // --- Bearbeiten im Editor -----------------------------------------------------------------------------------------
  // Jede Funktion gibt eine neue gespeicherte Form zurück und lässt die alte unverändert. Alle Serien (`ids`, auch
  // ausgeblendete) werden dabei ausdrücklich zugeordnet, sonst wanderten sie mit, sobald ein anderer Bereich der erste ist.
  // Leere Bereiche bleiben stehen, erst forSave() entfernt sie.

  function write(value, list, areaOf) {
    return {...value, areas: list, members: Object.fromEntries(areaOf)};
  }

  // Neuer leerer Bereich am Ende. Der erste Aufruf legt zwei an, mit allen Serien im ersten: die Ansicht ändert sich
  // nicht. titleFor(n) liefert den Titel des n-ten Bereichs.
  function add(value, ids, titleFor = () => '') {
    const list = listOf(value).slice();
    if (list.length >= MAX_AREAS) return value;
    do {
      let n = 1;
      while (list.some(area => area.id === `a${n}`)) n += 1;
      list.push({id: `a${n}`, title: titleFor(list.length + 1), height: 'm'});
    } while (list.length < 2);
    return write(value, list, membership(value, list, ids));
  }

  function assign(value, ids, entityId, areaId) {
    const list = listOf(value);
    if (!ids.includes(entityId) || !list.some(area => area.id === areaId)) return value;
    return write(value, list, membership(value, list, ids).set(entityId, areaId));
  }

  // Auflösen: die Serien fallen in den ersten Bereich zurück, die des ersten rutschen in den nächsten. Bleibt nur einer
  // übrig, ist es wieder ein Chart ohne Bereiche ({}).
  function dissolve(value, ids, areaId) {
    const list = listOf(value);
    const rest = list.filter(area => area.id !== areaId);
    if (rest.length === list.length) return value;
    if (rest.length < 2) return {};
    const areaOf = membership(value, list, ids);
    areaOf.forEach((area, id) => { if (area === areaId) areaOf.set(id, rest[0].id); });
    return write(value, rest, areaOf);
  }

  // Bereich um `delta` Plätze verschieben (-1 = nach oben); über das Ende hinaus passiert nichts.
  function move(value, ids, areaId, delta) {
    const list = listOf(value);
    const from = list.findIndex(area => area.id === areaId);
    const to = from + delta;
    if (from === -1 || to < 0 || to >= list.length) return value;
    const areaOf = membership(value, list, ids);
    const next = list.slice();
    next.splice(to, 0, next.splice(from, 1)[0]);
    return write(value, next, areaOf);
  }

  // Form zum Speichern: ohne leere Bereiche; mit weniger als zwei übrigen ist es ein Chart ohne Bereiche.
  // Serien, deren Palettenfarbe in ihrem Bereich schon vergeben ist: Ihre Linie wird gestrichelt. Die Palette hat `size`
  // Farben, ab der nächsten Serie wiederholt sie sich. ids: volle Auswahl, damit Ausblenden nichts umfärbt; ohne Bereiche
  // zählt das ganze Chart. colorOf(id), isOwn(id): selbst gewählte Farben bleiben durchgezogen.
  function dashed(value, ids, size, colorOf, isOwn) {
    const list = listOf(value);
    const areaOf = list.length > 1 ? membership(value, list, ids) : new Map();
    const taken = new Set();
    return new Set(ids.filter((id, i) => {
      const key = `${areaOf.get(id) || ''}|${colorOf(id)}`;
      const again = i >= size && taken.has(key) && !isOwn(id);
      taken.add(key);
      return again;
    }));
  }

  function forSave(value, ids) {
    const list = listOf(value);
    if (list.length < 2) return {};
    const areaOf = membership(value, list, ids);
    const used = new Set(areaOf.values());
    const rest = list.filter(area => used.has(area.id));
    return rest.length < 2 ? {} : write(value, rest, areaOf);
  }

  const api = {
    MAX_AREAS, AXIS_PX, resolve, active, layout, chartHeight, visibleExtent, barLayout, spanner, renderBar, fit, legendRows,
    BUCKETS, MAX_POINTS, MAX_CHART_POINTS, grouping, withGrouping, groupingLock, stepOf, stepSeconds, barStep, wholeBars, replaceBars, pointSpanner, titles,
    conflicts, dashed, add, assign, dissolve, move, forSave,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChartAreas = api;
})(typeof window !== 'undefined' ? window : globalThis);
