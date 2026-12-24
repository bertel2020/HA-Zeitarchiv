// Legende: „nur diese Serie zeigen“ (ROADMAP 1.102), gemeinsam für Chart-Seite (pages/chart_editor.js),
// Dashboard-Kacheln (dashboard-tiles.js) und die Lovelace-Karte (Kopie, scripts/sync_card_assets.py). Der einfache Klick schaltet weiter eine Serie um; Doppelklick,
// Strg/⌘-Klick, Strg/⌘ + Enter und langes Drücken zeigen nur diese Serie, noch einmal wieder alle.
(() => {
  const LONG_PRESS_MS = 500;
  const MOVE_TOLERANCE_PX = 10;

  // Neue Liste der ausgeblendeten Einträge. listed = alle umschaltbaren Einträge der Legende. Was dort nicht steht
  // („In Legende“ aus), bleibt unberührt: Es ließe sich sonst über die Legende nicht wieder einblenden.
  function nextHidden(hidden, listed, key) {
    const hiddenSet = new Set(hidden);
    const unlisted = [...hiddenSet].filter(k => !listed.includes(k));
    if (!listed.includes(key)) return [...hiddenSet];
    const others = listed.filter(k => k !== key);
    const isolated = !hiddenSet.has(key) && others.every(k => hiddenSet.has(k));
    return isolated ? unlisted : [...unlisted, ...others];
  }

  const wantsSolo = event => event.ctrlKey || event.metaKey;

  // Sichtbarkeit auf den gezeichneten Chart übertragen: je Richtung eine gebündelte Aktion statt einer je Serie,
  // sonst zeichnet ECharts bei 20 Linien 20-mal neu. entries = [{name, visible}].
  function applyVisibility(chart, entries) {
    [['legendUnSelect', false], ['legendSelect', true]].forEach(([type, visible]) => {
      const batch = entries.filter(e => e.visible === visible).map(e => ({name: e.name}));
      if (batch.length) chart.dispatchAction({type, batch});
    });
  }

  // Der Doppelklick soll das Wort unter dem Zeiger nicht markieren; Markieren durch Ziehen bleibt möglich.
  // Langes Drücken auf einem Eintrag (nur Berührung). Der Klick beim Loslassen würde die Serie gleich wieder
  // umschalten und wird deshalb verschluckt. Android meldet langes Drücken selbst als contextmenu und bricht den
  // Zeiger danach ab, iOS nicht: beide Wege führen zu fire().
  function bindGestures(root, selector, onSolo) {
    let timer = null;
    let item = null;
    let start = null;
    let fired = false;
    const cancel = () => { clearTimeout(timer); timer = null; };
    const fire = () => {
      if (!timer) return;
      cancel();
      fired = true;
      onSolo(item);
    };
    root.addEventListener('mousedown', event => {
      if (event.detail > 1 && event.target.closest(selector)) event.preventDefault();
    });
    root.addEventListener('pointerdown', event => {
      cancel();
      fired = false;
      if (event.pointerType !== 'touch' || !event.isPrimary) return;
      item = event.target.closest(selector);
      if (!item || !root.contains(item)) return;
      start = {x: event.clientX, y: event.clientY};
      timer = setTimeout(fire, LONG_PRESS_MS);
    });
    root.addEventListener('pointermove', event => {
      if (timer && Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE_PX) cancel();
    });
    ['pointerup', 'pointercancel'].forEach(type => root.addEventListener(type, cancel));
    root.addEventListener('contextmenu', event => {
      if (!timer && !fired) return;
      event.preventDefault();
      event.stopPropagation();
      fire();
    });
    root.addEventListener('click', event => {
      if (!fired) return;
      fired = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
  }

  window.LegendSolo = {
    HINT: t('Klick: ein- oder ausblenden. Doppelklick: nur diese Serie zeigen, noch einmal: wieder alle.'),
    LONG_PRESS_MS,
    applyVisibility,
    bindGestures,
    nextHidden,
    wantsSolo,
  };
})();
