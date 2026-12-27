// Zentrale Zahlenformatierung für die gesamte Oberfläche (Konzept: einheitliches
// Zahlenformat statt der bisherigen, gewachsenen Mischung aus Punkt-Dezimal
// (entity_detail.html, chart_editor.html) und deutschem Komma-Dezimal
// (dashboard-tiles.js, table-compute.js, statistik.html) — jede Datei rundete
// zwar nach derselben "4 signifikante Stellen, überflüssige Nullen weg"-Regel,
// gab das Ergebnis aber unterschiedlich aus.
//
// LOCALE ist bewusst die einzige Stelle, die ein Format kennt: es kommt aus
// window.ZA_NUMBER_FORMAT (die Zahlen-Locale zur Einstellung "Zahlen- und Datumsformat",
// siehe i18n.js und app/formats.py; die Lovelace-Karte setzt nur window.ZA_FORMAT) — toLocaleString() liefert dafür automatisch das
// richtige Dezimal-/Tausendertrennzeichen, ohne dass die einzelnen
// Chart-/Tabellen-Dateien selbst etwas über das Format wissen müssen.
window.NumberFormat = (() => {
  const LOCALE = (window.ZA_NUMBER_FORMAT || window.ZA_FORMAT);

  // Wie fmtValue()/fmtNum() bisher pro Datei: mit explizitem decimals immer
  // exakt auf diese Stellenzahl (auch mit anhängenden Nullen), sonst bis zu
  // 4 signifikante Stellen mit abgeschnittenen überflüssigen Nullen.
  function fmt(value, decimals) {
    if (value == null || Number.isNaN(value)) return '';
    if (decimals != null) {
      return value.toLocaleString(LOCALE, {minimumFractionDigits: decimals, maximumFractionDigits: decimals});
    }
    if (value === 0) return '0';
    // Vier signifikante Stellen gelten für den Nachkommaanteil: Ab 1000 wird auf ganze Zahlen gerundet, nie davor.
    // toPrecision(4) allein machte aus 123 456 die Zahl 123 500 und eine Summe stimmte nicht mehr mit ihren Einzelwerten
    // (Code-Review F-M3).
    if (Math.abs(value) >= 1000) return Math.round(value).toLocaleString(LOCALE);
    return Number(value.toPrecision(4)).toLocaleString(LOCALE);
  }

  // Gegenstück zu fmt() für Freitext-Zahleneingaben im Oberflächenformat (z. B.
  // Formel-Konstanten in Vergleichstabellen) — Dezimal-/Tausendertrennzeichen
  // werden aus LOCALE abgeleitet statt hart auf "," / "." zu setzen, damit ein
  // Formatwechsel automatisch mitzieht.
  const DECIMAL_SEP = (1.1).toLocaleString(LOCALE).replace(/\d/g, '');
  const THOUSANDS_SEP = (1000).toLocaleString(LOCALE).replace(/\d/g, '');

  function parse(text) {
    if (typeof text !== 'string') return text;
    let normalized = text.trim();
    if (THOUSANDS_SEP) normalized = normalized.split(THOUSANDS_SEP).join('');
    if (DECIMAL_SEP && DECIMAL_SEP !== '.') normalized = normalized.split(DECIMAL_SEP).join('.');
    return parseFloat(normalized);
  }

  // Strenge Variante von parse() für Eingaben, die gespeichert werden (Rohwert hinzufügen):
  // parse() liest "12abc" als 12 und entfernt im Format de-DE jeden Punkt, "21.5" wird dort 215.
  // Hier gilt: nur Ziffern, Vorzeichen und Trennzeichen; ein Trennzeichen, das genau einmal vorkommt,
  // nicht dem Tausendertrenner des Formats entspricht oder nicht von genau drei Ziffern gefolgt wird,
  // ist ein Dezimaltrenner ("21.5" und "21,5" sind beide 21,5); mehrfach vorkommende sind Tausendergruppen.
  // Alles andere (Buchstaben, falsch gruppierte Tausender, Mischformen) ergibt NaN.
  function parseStrict(text) {
    if (typeof text !== 'string') return NaN;
    const match = text.trim().replace('\u2212', '-').match(/^([+-]?)(\d[\d.,]*)$/);
    if (!match) return NaN;
    const body = match[2];
    const separators = body.replace(/\d/g, '');
    let integer = body;
    let fraction = '';
    if (separators) {
      const last = separators[separators.length - 1];
      const at = body.lastIndexOf(last);
      const after = body.slice(at + 1);
      const onlyOnce = body.indexOf(last) === at;
      const isDecimal = onlyOnce && (last === DECIMAL_SEP || after.length !== 3 || last !== THOUSANDS_SEP);
      if (isDecimal) {
        integer = body.slice(0, at);
        fraction = after;
        if (!fraction) return NaN;
      }
      // Was links des Dezimaltrenners steht bzw. der ganze Wert: nur Tausendergruppen eines einzigen Zeichens.
      const groups = integer.split(/[.,]/);
      const groupChars = integer.replace(/\d/g, '');
      if (groups.length > 1) {
        if (new Set(groupChars).size !== 1) return NaN;
        if (groups[0].length > 3 || !groups.slice(1).every(group => group.length === 3)) return NaN;
        if (isDecimal && groupChars[0] === last) return NaN;
      }
      integer = groups.join('');
    }
    const value = Number(match[1] + integer + (fraction ? '.' + fraction : ''));
    return Number.isFinite(value) ? value : NaN;
  }

  // Sekunden als kompakte Dauer ("1h 29m", "45m", "12s") — für Schalter-
  // Entitäten (binary_sensor/switch/input_boolean) im Anzeigemodus "Zeit"
  // (Konzept: Einschaltdauer statt Rohsekunden), z. B. Anwesenheitssensoren.
  // Rundet auf ganze Sekunden, zeigt höchstens zwei Einheiten (h+m, nie h+m+s),
  // damit Achsen-/Tooltip-Beschriftungen kompakt bleiben.
  function fmtDuration(seconds) {
    if (seconds == null || Number.isNaN(seconds)) return '';
    const total = Math.round(Math.max(0, seconds));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
    if (m > 0) return `${m}m`;
    return `${s}s`;
  }

  // Einheiten, die sich verlustfrei ineinander umrechnen lassen (Faktor zur
  // Basiseinheit der Familie).
  const UNIT_FAMILIES = [
    {Wh: 1, kWh: 1e3, MWh: 1e6, GWh: 1e9},
    {W: 1, kW: 1e3, MW: 1e6, GW: 1e9},
  ];

  // Charts zeichnen eine Y-Achse je Einheit. Eine Wh- und eine kWh-Serie (z. B.
  // Ertrag von der OpenDTU und Prognose) lägen deshalb auf zwei Achsen mit
  // unabhängiger Skala und wären optisch nicht vergleichbar. Kommen aus EINER
  // Familie mindestens zwei verschiedene Einheiten vor, werden diese Serien auf
  // die größte vorkommende Einheit der Familie umgerechnet (Kopien — die
  // Originale bleiben für die Kennzahlen-Tabelle in ihrer eigenen Einheit).
  // Bei nur einer Einheit je Familie ändert sich nichts. decimals wandert mit:
  // 0 Stellen in Wh wären als kWh sonst "1" statt "0,78".
  function harmonizeUnits(series) {
    const targets = new Map();
    for (const family of UNIT_FAMILIES) {
      const present = [...new Set(series.map(s => s.unit).filter(u => u in family))];
      if (present.length < 2) continue;
      const target = present.reduce((a, b) => (family[b] > family[a] ? b : a));
      for (const u of present) if (u !== target) targets.set(u, {target, factor: family[u] / family[target]});
    }
    if (!targets.size) return series;
    const scale = (points, factor) => points && points.map(p => ({
      ...p,
      value: p.value == null ? p.value : p.value * factor,
      min: p.min == null ? p.min : p.min * factor,
      max: p.max == null ? p.max : p.max * factor,
    }));
    return series.map(s => {
      const conv = targets.get(s.unit);
      if (!conv) return s;
      const {target, factor} = conv;
      // unit_factor: Umrechnung in die gemeinsame Einheit, damit Werte in der Originaleinheit (Schwellen, ROADMAP 1.80) mitgehen.
      const copy = {
        ...s, unit: target, unit_factor: factor, points: scale(s.points, factor),
        decimals: s.decimals == null ? s.decimals : s.decimals + Math.round(-Math.log10(factor)),
      };
      if (s.compare_points) copy.compare_points = scale(s.compare_points, factor);
      if (s.compare_cut_points) copy.compare_cut_points = scale(s.compare_cut_points, factor);
      return copy;
    });
  }

  // „Werte anzeigen“ mit Vergleich: Die blassen Balken daneben (compareLabel) tragen dieselbe Zahl, aber nur, wenn die
  // längste Zahl aller Balken in einen Balken passt. Sonst liefen Haupt- und Vergleichszahl ineinander. Entweder alle
  // oder keine: einzelne fehlende Zahlen sähen nach fehlenden Werten aus. Entschieden wird im labelLayout, weil erst
  // dort die Balkenbreite feststeht (auch nach dem Ändern der Fenstergröße); ausblenden heißt aus dem Bild schieben,
  // hideOverlap prüfte nur die Vergleichszahlen untereinander.
  function fitCompareLabels(seriesList) {
    const labelled = seriesList.filter(s => s.type === 'bar' && !s.stack && s.label && s.label.show);
    const longest = Math.max(0, ...labelled.map(s => s.data.reduce(
      (max, d) => Math.max(max, String(s.label.formatter({value: d, data: d})).length), 0)));
    labelled.filter(s => s.compareLabel).forEach(s => {
      s.labelLayout = ({text, labelRect, rect}) => (
        text && labelRect.width / text.length * longest > rect.width * 1.1 ? {x: -9999, y: -9999} : {});
    });
  }

  return {fitCompareLabels, LOCALE, DECIMAL_SEP, THOUSANDS_SEP, fmt, parse, parseStrict, fmtDuration, harmonizeUnits};
})();
