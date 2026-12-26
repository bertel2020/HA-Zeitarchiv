// Zeitarchiv-Verlauf: eine kleine Verlaufslinie unter einer Kachelkarte von Home Assistant.
//
// Eine "Karten-Funktion" (card feature): In der Kachelkarte über „Funktion hinzufügen“ wählbar.
// Sie nimmt die Entität der Kachel (context.entity_id), holt über Home Assistant (WebSocket
// zeitarchiv/card/spark, für alle Benutzer) eine kurze Reihe aus dem Zeitarchiv und
// zeichnet sie als SVG, ohne ECharts. Die Entität muss im Zeitarchiv archiviert sein.

const TEXTS = {
  de: {
    name: 'Zeitarchiv-Verlauf', latest: 'zuletzt', changed: 'Änderung',
    range_24h: '24 Std', range_7d: '7 Tage', range_30d: '30 Tage',
    notArchived: 'Nicht archiviert', noData: 'Keine Daten', unsupported: 'Nicht darstellbar',
    unreachable: 'Zeitarchiv nicht erreichbar', stale: 'Stand vor {min} Min', unauthorized: 'Nur für Administratoren',
    app_outdated: 'App zu alt', unknown: 'Fehler',
    range: 'Zeitraum', style: 'Darstellung', color: 'Farbe', min_max: 'Min und Max markieren',
    show_change: 'Änderung anzeigen', include_zero: 'Nullpunkt einbeziehen',
    style_line: 'Linie', style_area: 'Fläche', style_bars: 'Balken',
    color_accent: 'Akzentfarbe', color_trend: 'Nach Trend (steigt oder fällt)',
    color_trend_inverse: 'Nach Trend, Anstieg rot (z. B. Verbrauch)',
  },
  en: {
    name: 'Zeitarchiv history', latest: 'latest', changed: 'change',
    range_24h: '24 h', range_7d: '7 days', range_30d: '30 days',
    notArchived: 'Not archived', noData: 'No data', unsupported: 'Not supported',
    unreachable: 'Zeitarchiv not reachable', stale: 'As of {min} min ago', unauthorized: 'Administrators only',
    app_outdated: 'App too old', unknown: 'Error',
    range: 'Period', style: 'Display', color: 'Color', min_max: 'Mark min and max',
    show_change: 'Show change', include_zero: 'Include zero',
    style_line: 'Line', style_area: 'Area', style_bars: 'Bars',
    color_accent: 'Accent color', color_trend: 'By trend (rising or falling)',
    color_trend_inverse: 'By trend, rise in red (e.g. consumption)',
  },
  fr: {
    name: 'Évolution Zeitarchiv',
    latest: 'dernier',
    changed: 'variation',
    range_24h: '24 h',
    range_7d: '7 jours',
    range_30d: '30 jours',
    notArchived: 'Non archivée',
    noData: 'Aucune donnée',
    unsupported: 'Non affichable',
    unreachable: 'Zeitarchiv injoignable',
    stale: 'État il y a {min} min',
    unauthorized: 'Administrateurs uniquement',
    app_outdated: 'Application trop ancienne',
    unknown: 'Erreur',
    range: 'Période',
    style: 'Apparence',
    color: 'Couleur',
    min_max: 'Marquer min et max',
    show_change: 'Afficher la variation',
    include_zero: 'Inclure le zéro',
    style_line: 'Ligne',
    style_area: 'Aire',
    style_bars: 'Barres',
    color_accent: 'Couleur d\'accent',
    color_trend: 'Selon la tendance (hausse ou baisse)',
    color_trend_inverse: 'Selon la tendance, hausse en rouge (p. ex. consommation)',
  },
  es: {
    name: 'Evolución Zeitarchiv',
    latest: 'último',
    changed: 'cambio',
    range_24h: '24 h',
    range_7d: '7 días',
    range_30d: '30 días',
    notArchived: 'No archivada',
    noData: 'Sin datos',
    unsupported: 'No se puede mostrar',
    unreachable: 'Zeitarchiv no accesible',
    stale: 'Datos de hace {min} min',
    unauthorized: 'Solo administradores',
    app_outdated: 'Aplicación demasiado antigua',
    unknown: 'Error',
    range: 'Periodo',
    style: 'Apariencia',
    color: 'Color',
    min_max: 'Marcar mín y máx',
    show_change: 'Mostrar cambio',
    include_zero: 'Incluir el cero',
    style_line: 'Línea',
    style_area: 'Área',
    style_bars: 'Barras',
    color_accent: 'Color de acento',
    color_trend: 'Según la tendencia (sube o baja)',
    color_trend_inverse: 'Según la tendencia, subida en rojo (p. ej., consumo)',
  },
  pt: {
    name: 'Evolução Zeitarchiv',
    latest: 'último',
    changed: 'variação',
    range_24h: '24 h',
    range_7d: '7 dias',
    range_30d: '30 dias',
    notArchived: 'Não arquivada',
    noData: 'Sem dados',
    unsupported: 'Não apresentável',
    unreachable: 'Zeitarchiv inacessível',
    stale: 'Dados de há {min} min',
    unauthorized: 'Apenas administradores',
    app_outdated: 'Aplicação demasiado antiga',
    unknown: 'Erro',
    range: 'Período',
    style: 'Aspeto',
    color: 'Cor',
    min_max: 'Marcar mín e máx',
    show_change: 'Mostrar variação',
    include_zero: 'Incluir o zero',
    style_line: 'Linha',
    style_area: 'Área',
    style_bars: 'Barras',
    color_accent: 'Cor de destaque',
    color_trend: 'Segundo a tendência (sobe ou desce)',
    color_trend_inverse: 'Segundo a tendência, subida a vermelho (p. ex. consumo)',
  },
  pl: {
    name: 'Przebieg Zeitarchiv',
    latest: 'ostatnio',
    changed: 'zmiana',
    range_24h: '24 h',
    range_7d: '7 dni',
    range_30d: '30 dni',
    notArchived: 'Nie archiwizowana',
    noData: 'Brak danych',
    unsupported: 'Nieobsługiwane',
    unreachable: 'Zeitarchiv niedostępny',
    stale: 'Stan sprzed {min} min',
    unauthorized: 'Tylko dla administratorów',
    app_outdated: 'Aplikacja za stara',
    unknown: 'Błąd',
    range: 'Okres',
    style: 'Wygląd',
    color: 'Kolor',
    min_max: 'Zaznacz min i maks',
    show_change: 'Pokaż zmianę',
    include_zero: 'Uwzględnij zero',
    style_line: 'Linia',
    style_area: 'Obszar',
    style_bars: 'Słupki',
    color_accent: 'Kolor akcentu',
    color_trend: 'Według trendu (rośnie lub spada)',
    color_trend_inverse: 'Według trendu, wzrost na czerwono (np. zużycie)',
  },
  nl: {
    name: 'Zeitarchiv-verloop',
    latest: 'laatst',
    changed: 'verandering',
    range_24h: '24 u',
    range_7d: '7 dagen',
    range_30d: '30 dagen',
    notArchived: 'Niet gearchiveerd',
    noData: 'Geen gegevens',
    unsupported: 'Niet weer te geven',
    unreachable: 'Zeitarchiv niet bereikbaar',
    stale: 'Stand van {min} min geleden',
    unauthorized: 'Alleen voor beheerders',
    app_outdated: 'App te oud',
    unknown: 'Fout',
    range: 'Periode',
    style: 'Weergave',
    color: 'Kleur',
    min_max: 'Min en max markeren',
    show_change: 'Verandering tonen',
    include_zero: 'Nulpunt meenemen',
    style_line: 'Lijn',
    style_area: 'Vlak',
    style_bars: 'Staven',
    color_accent: 'Accentkleur',
    color_trend: 'Volgens trend (stijgend of dalend)',
    color_trend_inverse: 'Volgens trend, stijging in rood (bijv. verbruik)',
  },
  it: {
    name: 'Andamento Zeitarchiv',
    latest: 'ultimo',
    changed: 'variazione',
    range_24h: '24 h',
    range_7d: '7 giorni',
    range_30d: '30 giorni',
    notArchived: 'Non archiviata',
    noData: 'Nessun dato',
    unsupported: 'Non visualizzabile',
    unreachable: 'Zeitarchiv non raggiungibile',
    stale: 'Dati di {min} min fa',
    unauthorized: 'Solo amministratori',
    app_outdated: 'App troppo vecchia',
    unknown: 'Errore',
    range: 'Periodo',
    style: 'Aspetto',
    color: 'Colore',
    min_max: 'Segna min e max',
    show_change: 'Mostra variazione',
    include_zero: 'Includi lo zero',
    style_line: 'Linea',
    style_area: 'Area',
    style_bars: 'Barre',
    color_accent: 'Colore di accento',
    color_trend: 'Per tendenza (sale o scende)',
    color_trend_inverse: 'Per tendenza, aumento in rosso (es. consumo)',
  },
};

const RANGES = ['24h', '7d', '30d'];
const REFRESH_SECONDS = 120;
// Fehler, die sich nicht von allein erledigen: hier führt der letzte Stand in die Irre.
const LASTING_ERRORS = ['unauthorized', 'app_outdated', 'not_loaded', 'invalid', 'invalid_format'];
const NUMERIC_DOMAINS = /^(sensor|input_number|number|counter)\./;

// Alles, was aus der App stammt (Einheit), wird maskiert, bevor es in das HTML kommt.
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

const language = (hass) => hass?.locale?.language || hass?.language || document.documentElement.lang || 'en';
// Zahlenformat aus dem Profil von Home Assistant (hass.locale.number_format); ohne eigene Wahl gilt die Sprache.
const NUMBER_LOCALES = {decimal_comma: 'de-DE', comma_decimal: 'en-US', space_comma: 'ru-RU', quote_decimal: 'de-CH'};
const numberLocale = (hass) => {
  const choice = hass?.locale?.number_format;
  if (choice === 'system') return (typeof navigator !== 'undefined' && navigator.language) || language(hass);
  return NUMBER_LOCALES[choice] || language(hass);
};
// „pt-BR“ → „pt“, „de-AT“ → „de“; unbekannte Sprachen bekommen Englisch.
const pickLang = (lang) => {
  const base = String(lang || 'en').toLowerCase().split(/[-_]/)[0];
  return base in TEXTS ? base : 'en';
};
const text = (hass, key, values) => {
  const table = TEXTS[pickLang(language(hass))];
  let result = table[key] ?? TEXTS.en[key] ?? key;
  if (values) result = result.replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m));
  return result;
};

// Abstand bis zum nächsten Abruf: im Normalfall REFRESH_SECONDS, nach Fehlern 10, 20, 40 … Sekunden.
const retryDelaySeconds = (failures) => (failures > 0 ? Math.min(REFRESH_SECONDS, 10 * 2 ** (failures - 1)) : REFRESH_SECONDS);

// Die Verlaufslinie als SVG-Text. values: Zahlen, o: {style, color ('trend'|'accent'), minMax, zero}.
// Alle Koordinaten kommen aus einer Skala; die Farbe als CSS-Variable von Home Assistant.
const sparkSvg = (values, o) => {
  const W = 200;
  const H = 28;
  const pad = 3;
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (o.zero) { min = Math.min(0, min); max = Math.max(0, max); }
  if (max === min) { max += 1; min -= 1; }
  const count = values.length;
  const x = (i) => (count === 1 ? W / 2 : pad + ((W - 2 * pad) * i) / (count - 1));
  const y = (v) => H - pad - ((H - 2 * pad) * (v - min)) / (max - min);
  const rising = values[count - 1] >= values[0];
  // 'trend': Anstieg grün; 'trend_inverse': Anstieg rot, für Größen, bei denen weniger besser ist (Verbrauch).
  const good = o.color === 'trend_inverse' ? !rising : rising;
  const color = o.color === 'trend' || o.color === 'trend_inverse'
    ? (good ? 'var(--success-color, #43a047)' : 'var(--error-color, #db4437)')
    : 'var(--primary-color, #03a9f4)';
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(o.label || '')}">`;
  if (o.style === 'bars') {
    const width = Math.max(1.5, ((W - 2 * pad) / count) * 0.62);
    // Die Balken stehen auf der Null, liegt sie im Bereich, sonst auf dem Rand, der ihr am nächsten ist: bei nur
    // negativen Werten (etwa Einspeisung) lag y(0) sonst über der Fläche und die Balken ragten in die Kachel.
    const base = y(Math.min(Math.max(0, min), max));
    values.forEach((v, i) => {
      const top = y(v);
      svg += `<rect x="${(x(i) - width / 2).toFixed(1)}" y="${Math.min(top, base).toFixed(1)}" width="${width.toFixed(1)}" height="${Math.max(1, Math.abs(base - top)).toFixed(1)}" rx="1" fill="${color}" opacity=".85"/>`;
    });
  } else {
    if (o.style === 'area') svg += `<polygon points="${x(0).toFixed(1)},${H - pad} ${points.join(' ')} ${x(count - 1).toFixed(1)},${H - pad}" fill="${color}" opacity=".16"/>`;
    svg += `<polyline points="${points.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  }
  if (o.minMax && count > 2) {
    for (const i of [values.indexOf(Math.min(...values)), values.indexOf(Math.max(...values))]) {
      svg += `<circle cx="${x(i).toFixed(1)}" cy="${y(values[i]).toFixed(1)}" r="2.6" fill="var(--card-background-color, #fff)" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`;
    }
  }
  svg += `<circle cx="${x(count - 1).toFixed(1)}" cy="${y(values[count - 1]).toFixed(1)}" r="3" fill="${color}"/>`;
  return `${svg}</svg>`;
};

const STYLE = `
  :host { display: block; }
  .box { height: var(--feature-height, 42px); display: flex; flex-direction: column; justify-content: center; gap: 2px; padding: 0 2px; box-sizing: border-box; }
  svg { display: block; width: 100%; flex: 1 1 auto; min-height: 0; overflow: visible; }
  .foot { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; line-height: 12px; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
  .note { font-size: 12px; color: var(--secondary-text-color); text-align: center; }
  .note.error { color: var(--error-color); }
  .warn { color: var(--warning-color, #b26a00); }
  .up { color: var(--success-color, #43a047); }
  .down { color: var(--error-color, #db4437); }
`;

class ZeitarchivSparkline extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: 'open'});
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="box"></div>`;
    this._box = this.shadowRoot.querySelector('.box');
    this._config = null;
    this._hass = null;
    this._context = null;
    this._timer = null;
    this._visible = true;
    this._loading = false;
    this._generation = 0;
    this._reload = false;
    this._failures = 0;
    this._lastGood = 0;
    this._data = null;
    // Ein Klick im Streifen soll nicht die Detailansicht der Kachel öffnen.
    this.addEventListener('click', (event) => event.stopPropagation());
  }

  static getStubConfig() {
    return {type: 'custom:zeitarchiv-sparkline', range: '24h', style: 'line', color: 'accent', show_change: true};
  }

  // Einstellungen im Editor der Kachelkarte.
  static getConfigForm() {
    const select = (name, options) => ({name, selector: {select: {mode: 'dropdown', options}}});
    const lang = {locale: {language: document.documentElement.lang || 'en'}};
    const label = (key) => text(lang, key);
    return {
      schema: [
        select('range', RANGES.map((value) => ({value, label: label(`range_${value}`)}))),
        select('style', ['line', 'area', 'bars'].map((value) => ({value, label: label(`style_${value}`)}))),
        select('color', ['accent', 'trend', 'trend_inverse'].map((value) => ({value, label: label(`color_${value}`)}))),
        {name: 'min_max', selector: {boolean: {}}},
        {name: 'show_change', selector: {boolean: {}}},
        {name: 'include_zero', selector: {boolean: {}}},
      ],
      computeLabel: (schema) => label(schema.name),
    };
  }

  setConfig(config) {
    this._config = {range: '24h', style: 'line', color: 'accent', ...config};
    if (!RANGES.includes(this._config.range)) this._config.range = '24h';
    this._failures = 0;
    this._data = null;
    this._generation += 1;
    this._load();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    // Noch nicht eingehängt: connectedCallback lädt, sonst gingen zwei Abfragen raus.
    if (first && this.isConnected) this._load();
  }

  set context(context) {
    const changed = this._context?.entity_id !== context?.entity_id;
    this._context = context;
    if (changed) { this._data = null; this._generation += 1; this._load(); }
  }

  connectedCallback() {
    if (typeof IntersectionObserver !== 'undefined') {
      this._observer = new IntersectionObserver((entries) => {
        this._visible = entries.some((entry) => entry.isIntersecting);
        // Läuft der erste Abruf noch, gilt die Sparkline als veraltet (noch nie geladen): das löste ihn gleich noch einmal aus.
        if (this._visible && !this._loading && Date.now() - this._lastGood > REFRESH_SECONDS * 1000) this._load();
      });
      this._observer.observe(this);
    }
    this._load();
  }

  disconnectedCallback() {
    clearTimeout(this._timer);
    this._timer = null;
    this._observer?.disconnect();
  }

  _schedule() {
    clearTimeout(this._timer);
    if (!this.isConnected) return;
    this._timer = setTimeout(() => {
      if (!document.hidden && this._visible) this._load();
      else this._schedule();
    }, retryDelaySeconds(this._failures) * 1000);
  }

  _note(key, error = false) {
    this._box.innerHTML = `<div class="note${error ? ' error' : ''}" role="${error ? 'alert' : 'status'}">${text(this._hass, key)}</div>`;
  }

  async _load() {
    const entityId = this._context?.entity_id;
    if (!this._config || !this._hass || !entityId) return;
    // Läuft schon eine Anfrage (alte Entität oder Einstellung), wird danach sofort neu geladen.
    if (this._loading) { this._reload = true; return; }
    this._loading = true;
    const generation = this._generation;
    let answered = false;
    try {
      const result = await this._hass.callWS({type: 'zeitarchiv/card/spark', entity_id: entityId, range: this._config.range});
      if (generation === this._generation) {
        answered = true;
        this._data = result;
        this._lastGood = Date.now();
        this._failures = 0;
        this._render(false);
      }
    } catch (err) {
      if (generation === this._generation) {
        this._failures += 1;
        const code = err && err.code;
        if (code === 'not_found') this._note('notArchived');
        // Wie die große Karte: Ein Ausfall nach einem guten Stand lässt das Bild stehen, auch ohne Fehlercode
        // (Verbindungsabbruch, Neustart von Home Assistant). Scheitert das Zeichnen selbst, hilft das nicht.
        else if (this._data && !answered && !LASTING_ERRORS.includes(code)) this._render(true);
        else this._note(code === 'unauthorized' || code === 'app_outdated' ? code : (code === 'unreachable' ? 'unreachable' : 'unknown'), true);
      }
    } finally {
      this._loading = false;
      if (this._reload || generation !== this._generation) {
        this._reload = false;
        this._load();
      } else {
        this._schedule();
      }
    }
  }

  _render(stale) {
    const data = this._data;
    if (!data || !data.supported) { this._note('unsupported'); return; }
    const values = (data.points || []).map((point) => point[1]).filter(Number.isFinite);
    if (values.length < 2) { this._note('noData'); return; }
    const c = this._config;
    const change = values[values.length - 1] - values[0];
    const digits = Number.isInteger(data.decimals) ? data.decimals : (Math.abs(change) < 10 ? 1 : 0);
    const number = new Intl.NumberFormat(numberLocale(this._hass), {minimumFractionDigits: digits, maximumFractionDigits: digits});
    const unit = data.unit ? ` ${esc(data.unit)}` : '';
    const left = stale
      ? `<span class="warn">${text(this._hass, 'stale', {min: Math.max(1, Math.round((Date.now() - this._lastGood) / 60000))})}</span>`
      : `<span>${text(this._hass, `range_${c.range}`)}</span>`;
    const right = c.show_change
      ? `<span class="${(change >= 0) !== (c.color === 'trend_inverse') ? 'up' : 'down'}">${change >= 0 ? '+' : '−'}${number.format(Math.abs(change))}${unit}</span>`
      : '<span></span>';
    const last = number.format(values[values.length - 1]);
    const label = `${text(this._hass, 'name')}, ${text(this._hass, `range_${c.range}`)}: ${text(this._hass, 'latest')} ${[last, data.unit].filter(Boolean).join(' ')}, ${text(this._hass, 'changed')} ${change >= 0 ? '+' : '−'}${number.format(Math.abs(change))}`;
    this._box.innerHTML = `${sparkSvg(values, {label, style: c.style, color: c.color, minMax: Boolean(c.min_max), zero: Boolean(c.include_zero)})}<div class="foot">${left}${right}</div>`;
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

const registerSparkline = () => {
  defineElement('zeitarchiv-sparkline', ZeitarchivSparkline);
  window.customCardFeatures = window.customCardFeatures || [];
  if (!window.customCardFeatures.some((feature) => feature.type === 'zeitarchiv-sparkline')) {
    window.customCardFeatures.push({
      type: 'zeitarchiv-sparkline',
      // Erst beim Lesen übersetzt: das Modul läuft oft, bevor Home Assistant die Sprache am Dokument setzt, und
      // ein fest eingetragener Name blieb dann englisch.
      get name() { return TEXTS[pickLang(document.documentElement.lang)].name; },
      configurable: true,
      // Nur Zahlen-Entitäten; ob das Zeitarchiv sie archiviert, zeigt das Feature selbst an.
      isSupported: (hass, context) => NUMERIC_DOMAINS.test(context?.entity_id || ''),
    });
  }
};
registerSparkline();
whenAppReady(registerSparkline);
