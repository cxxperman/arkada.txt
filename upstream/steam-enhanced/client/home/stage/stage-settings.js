/*
 * The Home stage's own settings (what it features, which details it shows, how it moves between
 * games), read from the theme's settings (SE.settings: the settings window's Home tab, the only
 * place that edits them; a change applies at once, no reload), and the Panels menu: the board's
 * panels on, off and in order (the board's + button, board.js; a settings menu, client/shared/popups/menu.js).
 *   source      recent | favorites (A–Z) | collection (+ collection id) | added (newest first) |
 *               random (the library's, others each time you come back to Home)
 *   count       games featured: 4, 6, 8 or 10
 *   details     logo, by, reviews, live, desc, hours, ach, last: shown or not
 *   nav         thumbs | dots | none          cycle   off | slow | normal | fast
 *   motion      zoom | parallax | shots | trailer | still (the background art: stage-art.js)
 * The stage reads them through stageSettings(), stageApps(), cycleSeconds() and
 * applyStageLook(); stage-settings.css holds the menu's rows. Choices kept before (localStorage
 * se-home-stage-settings) move into SE.settings once.
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { collectionApps, collectionStore, schedule, sorted, userCollections } = ns;
  const { live } = ns;

  const { run, t } = SE;

  const DETAIL_KEYS = ['logo', 'by', 'reviews', 'live', 'desc', 'hours', 'ach', 'last'];
  const DEFAULTS = {
    source: 'recent',
    collection: '',
    count: 6,
    nav: 'thumbs',
    cycle: 'normal',
    motion: 'zoom',
    details: { logo: true, by: true, reviews: true, live: true, desc: true, hours: true, ach: true, last: true },
  };
  // The values each field takes
  const OPTIONS = {
    source: ['recent', 'favorites', 'collection', 'added', 'random'],
    count: [4, 6, 8, 10],
    nav: ['thumbs', 'dots', 'none'],
    cycle: ['off', 'slow', 'normal', 'fast'],
    motion: ['zoom', 'parallax', 'shots', 'trailer', 'trailer-full', 'still'],
  };
  // Multiples of a screenshot's 5 s (stage-art.js SHOT_IN_TURN), but Fast: one screenshot, one look
  const CYCLE_SECONDS = { off: 0, slow: 20, normal: 10, fast: 6 };

  /* ---------- The settings ---------- */

  // Each field's setting (SE.settings keys); details is the multi setting stage-details
  const SETTING = {
    source: 'stage-source',
    collection: 'stage-collection',
    count: 'stage-count',
    nav: 'stage-nav',
    cycle: 'stage-cycle',
    motion: 'stage-motion',
  };
  const setting = (key) => SE.settings?.get(key);

  let current = null;

  function stageSettings() {
    if (current) return current;
    const s = { ...DEFAULTS, details: { ...DEFAULTS.details } };
    for (const [field, key] of Object.entries(SETTING)) {
      const value = setting(key);
      if (field === 'count') s.count = Number(value) || DEFAULTS.count;
      else if (typeof value === 'string' && (field === 'collection' || OPTIONS[field].includes(value))) s[field] = value;
    }
    const shown = setting('stage-details');
    if (Array.isArray(shown)) for (const k of DETAIL_KEYS) s.details[k] = shown.includes(k);
    current = s;
    return current;
  }

  /*
   * A change to the stage's settings or the Home switch, from the settings window or the
   * title bar: the stage follows at once (the cycle and the strip's timer now, the games
   * and details on the next pass).
   */
  let seen = '';
  const settingsSig = () =>
    // 'motion': the theme's Animations setting, which holds the stage's push-in still (SE.still)
    JSON.stringify(['home', 'game-colour', 'stage-rest', 'panel-style', 'cover-chips', 'motion', ...Object.values(SETTING), 'stage-details'].map(setting));
  function onSettings() {
    const sig = settingsSig();
    if (sig === seen) return;
    seen = sig;
    current = null;
    appsCache.sig = '';
    if (stageSettings().source !== 'random') randomIds = []; // chosen again: other games
    applyStageLook();
    if (live.stage && live.apps.length) {
      ns.select(live.selected);
      ns.restartCycle();
    }
    schedule();
  }

  // Choices kept before the settings window: moved into SE.settings once, then dropped
  const OLD_KEY = 'se-home-stage-settings';
  function migrate() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(OLD_KEY) || 'null');
    } catch {
      saved = null;
    }
    if (!saved || typeof saved !== 'object' || !SE.settings) return;
    const s = { ...DEFAULTS, details: { ...DEFAULTS.details } };
    for (const k of Object.keys(OPTIONS)) {
      if (OPTIONS[k].includes(saved[k])) s[k] = saved[k];
    }
    // "Not played yet" was a source before "Recently added" took its place
    if (saved.source === 'backlog') s.source = 'added';
    if (typeof saved.collection === 'string') s.collection = saved.collection;
    for (const k of DETAIL_KEYS) {
      if (typeof saved.details?.[k] === 'boolean') s.details[k] = saved.details[k];
    }
    for (const [field, key] of Object.entries(SETTING)) SE.settings.set(key, String(s[field]));
    SE.settings.set('stage-details', DETAIL_KEYS.filter((k) => s.details[k]));
    run(() => localStorage.removeItem(OLD_KEY));
  }

  const cycleSeconds = () => CYCLE_SECONDS[stageSettings().cycle];

  /** The stage's look from the settings: its strip, its art's motion. Writes only on change. */
  function applyStageLook() {
    const stage = live.stage;
    if (!stage) return;
    const s = stageSettings();
    SE.mark(stage, 'data-nav', s.nav);
    SE.mark(stage, 'data-motion', s.motion);
    const strip = stage.querySelector('.se-hs-strip');
    const hide = s.nav === 'none' || live.apps.length < 2;
    if (strip && strip.hidden !== hide) strip.hidden = hide;
  }

  /* ---------- The games it features ---------- */

  // A filter for games the library lists: the collection store looked up once per filter,
  // not once per game (a pass over the whole library asked it thousands of times)
  const playableGames = () => {
    const store = collectionStore();
    return (a) => SE.isLibraryGame(a, store);
  };

  // Random: kept while Home is the page, or the stage would change under you; a game gone since
  // (removed, hidden) gives its place to another
  const RANDOM_MOST = OPTIONS.count.at(-1);
  let randomIds = [];
  function randomApps(n) {
    if (collectionApps('favorite') === null) return []; // Steam's collections not in: hidden games can't be told yet
    const playable = playableGames();
    const list = randomIds.map(ns.appById).filter(playable);
    if (list.length < RANDOM_MOST) {
      const pool = ns.libraryGames().filter((app) => playable(app) && !list.includes(app));
      while (list.length < RANDOM_MOST && pool.length) list.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
      randomIds = list.map((app) => app.appid);
    }
    return list.slice(0, n);
  }

  /*
   * Others drawn as Home is left, not as it's come back to: a Home still mounted under a Store or
   * Community page takes them there, out of sight. A news post over Home is still Home. Other
   * random parts (the Random games panel) hear it too: ns.onHomeLeft(fn) → its removal.
   */
  const HOME = /^\/library(\/home)?\/?$/;
  const isHome = () => HOME.test(run(() => SE.mainWindow().m_history.location.pathname) || '');
  let wasHome = isHome();
  const homeLeft = new Set();
  const onHomeLeft = (fn) => {
    homeLeft.add(fn);
    return () => homeLeft.delete(fn);
  };
  const offRoute = run(() => SE.mainWindow().m_history.listen(() => {
    const left = wasHome && !isHome();
    wasHome = isHome();
    if (!left) return;
    for (const fn of homeLeft) run(fn);
    if (stageSettings().source !== 'random') return;
    randomIds = [];
    appsCache.sig = '';
    schedule();
  }));

  const appsCache = { at: 0, sig: '', list: [] };

  /** The featured games; an empty source (no favorites yet) falls back to recently played. */
  function stageApps() {
    const s = stageSettings();
    const sig = `${s.source}|${s.collection}|${s.count}`;
    if (sig === appsCache.sig && Date.now() - appsCache.at < 5000) return appsCache.list;
    let list = [];
    if (s.source === 'added') {
      list = ns.addedApps(s.count);
    } else if (s.source === 'random') {
      list = randomApps(s.count);
    } else if (s.source === 'favorites') {
      list = sorted((collectionApps('favorite') || []).filter(playableGames()), 'az').slice(0, s.count);
    } else if (s.source === 'collection') {
      list = sorted((collectionApps(s.collection) || []).filter(playableGames()), 'recent').slice(0, s.count);
    }
    if (!list.length) list = ns.recentApps(s.count);
    Object.assign(appsCache, { at: Date.now(), sig, list });
    return list;
  }

  /* ---------- The Panels menu (client/shared/popups/menu.js) ---------- */

  /*
   * The board's panels (board.js), in the order the board shows them: each row a grip, its name
   * over what it shows, the square mark lit while it's on Home. Turning one on adds it in its
   * place; off takes it away. A collection's panel is listed while it's on; Collections, in the
   * footer, picks which are. Dragging a row (dragPanels), or Alt + Up / Down on it, changes the
   * order, and the board's with it.
   */
  function panelRows() {
    const layout = ns.boardLayout();
    const on = new Set(layout.panels.map((p) => p.type));
    return (
      '<div class="se-hs-mn-panels">' +
      layout.order
        .map((type) => {
          const p = ns.BOARD_PANELS[type];
          const lit = on.has(type);
          const name = SE.esc(p.name);
          return (
            `<div class="se-hs-mn-prow" data-order="${type}">` +
            `<button type="button" class="se-mn-row" aria-pressed="${lit}" data-panel="${type}"${lit ? ' data-on' : ''} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown">` +
            '<span class="se-hs-mn-grip" aria-hidden="true"></span>' +
            `<span class="se-mn-text"><span class="se-mn-name">${name}</span>` +
            `<span class="se-mn-sub">${SE.esc(p.desc)}</span></span><span class="se-mn-mark"></span></button>` +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /*
   * Dragging a panel row: a press on it that moves 4 px becomes a drag.
   * The row follows the pointer, the others making room as it passes their middle; let go, the
   * board takes the new order. The click that ends a drag doesn't turn the panel on or off.
   * Mouse events on the window, so the drag holds wherever the pointer goes.
   */
  const DRAG_START = 4;
  let dragged = false;

  function dragPanels(e) {
    if (e.button !== 0) return;
    const row = e.target.closest('[data-order]');
    const list = row?.parentElement;
    if (!list) return;
    const startY = e.clientY;
    const startTop = row.getBoundingClientRect().top;
    let dragging = false;
    let shift = 0; // the row's translate, px
    dragged = false;

    const move = (ev) => {
      if (!dragging) {
        if (Math.abs(ev.clientY - startY) < DRAG_START) return;
        dragging = true;
        SE.mark(row, 'data-dragging');
        SE.mark(list, 'data-dragging');
      }
      ev.preventDefault();
      // Its place: before the first other row whose middle is below the pointer
      const others = [...list.children].filter((other) => other !== row);
      const before = others.find((other) => {
        const r = other.getBoundingClientRect();
        return ev.clientY < r.top + r.height / 2;
      });
      if (row.nextElementSibling !== (before || null)) list.insertBefore(row, before || null);
      // And under the pointer, wherever its place put it: its spot without the shift, then
      // the shift that puts it where the pointer has carried it
      const natural = row.getBoundingClientRect().top - shift;
      shift = startTop + (ev.clientY - startY) - natural;
      row.style.translate = `0 ${shift}px`;
    };

    const up = () => {
      removeEventListener('mousemove', move, true);
      removeEventListener('mouseup', up, true);
      if (!dragging) return;
      dragged = true;
      // Only the click this mouseup makes is swallowed: a drop outside the menu makes none, and
      // the flag would eat the next real click
      setTimeout(() => {
        dragged = false;
      });
      row.style.translate = '';
      SE.unmark(row, 'data-dragging');
      SE.unmark(list, 'data-dragging');
      ns.setPanelOrder([...list.children].map((r) => r.dataset.order));
      ns.repaintMenu();
    };

    addEventListener('mousemove', move, true);
    addEventListener('mouseup', up, true);
  }

  // A panel to place `to` (0-based, kept in range), the others shifting: the board takes the new order
  function placePanel(type, to) {
    const order = ns.boardLayout().order.filter((t) => t !== type);
    const at = Math.max(0, Math.min(order.length, to));
    if (ns.boardLayout().order[at] === type) {
      ns.repaintMenu();
      return;
    }
    order.splice(at, 0, type);
    ns.setPanelOrder(order);
    ns.repaintMenu();
  }

  const placeOf = (type) => ns.boardLayout().order.indexOf(type);

  // Alt + Up / Down on a panel row moves it a place
  function onPanelKey(e) {
    const row = e.target.closest?.('[data-panel]');
    if (!row || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    placePanel(row.dataset.panel, placeOf(row.dataset.panel) + (e.key === 'ArrowUp' ? -1 : 1));
  }

  // Your collections, each ticked while its panel is on the board
  function openCollections() {
    const button = panelsButton;
    const { side, height } = SE.settingsMenu;
    const from = { side: side(), height: height() };
    const { typeOf, idOf } = ns.collectionPanel;
    const chosen = () => ns.boardLayout().panels.filter((p) => idOf(p.type));
    ns.closeMenu();
    SE.picker.open(button, {
      ...from,
      title: t('Collections'),
      placeholder: t('Find a collection'),
      empty: t('No collections yet'),
      items: (q) => [{
        label: '',
        rows: userCollections()
          .map((c) => ({
            id: String(c.id),
            name: c.displayName || String(c.id),
            sub: (run(() => c.visibleApps.length) || 0).toLocaleString(),
          }))
          .filter(({ name }) => name.toLowerCase().includes(q)),
      }],
      checked: (id) => chosen().some((p) => p.type === typeOf(id)),
      count: () => (chosen().length ? t('{n} on Home', { n: chosen().length }) : t('None')),
      onToggle: (id, on) => ns.setPanelOn(typeOf(id), on),
      back: (at) => openPanelsMenu(button, at),
    });
  }

  function onMenuClick(e) {
    // The click that ends a drag only drops the row
    if (dragged) {
      dragged = false;
      return;
    }
    if (e.target.closest('[data-act="collections"]')) {
      openCollections();
      return;
    }
    const panel = e.target.closest('[data-panel]');
    if (!panel) return;
    ns.setPanelOn(panel.dataset.panel, !panel.hasAttribute('data-on'));
    ns.repaintMenu();
  }

  const COLLECTIONS_ROW =
    '<button type="button" class="se-mn-row" data-act="collections">' +
    '<span class="se-mn-icon" style="--se-mn-icon: var(--se-icon-folder-plus)"></span>' +
    '<span class="se-mn-name">' + SE.esc(t('Collections')) + '</span><span class="se-mn-chev"></span></button>';

  let panelsButton = null;
  function openPanelsMenu(button, side = null) {
    panelsButton = button;
    ns.openMenu(button, {
      side,
      foot: COLLECTIONS_ROW,
      label: t('Home panels'),
      title: t('Panels'),
      paint: panelRows,
      onClick: onMenuClick,
      onKeyDown: onPanelKey,
      onMouseDown: dragPanels,
    });
  }

  migrate();
  seen = settingsSig();
  const offSettings = SE.settings?.on(onSettings);
  const stopStageSettings = () => {
    offSettings?.();
    if (typeof offRoute === 'function') offRoute();
    homeLeft.clear();
  };

  Object.assign(ns, {
    applyStageLook, cycleSeconds, onHomeLeft, openPanelsMenu, stageApps, stageSettings, stopStageSettings,
  });
})(window.__se);
