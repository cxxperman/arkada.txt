/*
 * Game Details page: helpers every part shares (owned nodes, formatters, popup placement,
 * Steam client lookup) and the frame pass that runs every step (main.js).
 */
((SE) => {
  const ns = (window.__seGamePageParts = { live: {} });

  /*
   * Class names of everything this module inserts. destroy() finds the nodes by class, so
   * nothing here holds a node after Steam unmounts it (a Set of nodes kept whole detached
   * sections and their fibers alive).
   */
  const ownClasses = new Set(['se-ach-fx', 'se-ach-clone']);

  const srcOf = (img) => img.currentSrc || img.getAttribute('src') || '';
  const own = (tag, className) => {
    const el = document.createElement(tag);
    el.className = className;
    ownClasses.add(className.split(' ')[0]);
    return el;
  };
  const drop = (el) => el?.remove();

  function parseCount(text) {
    const m = String(text || '').match(/(\d[\d,.]*)\s*\/\s*(\d[\d,.]*)/);
    return m ? [parseInt(m[1].replace(/\D/g, ''), 10), Math.max(1, parseInt(m[2].replace(/\D/g, ''), 10))] : null;
  }

  // Formatters are costly to build; one of each, created on first use.
  const formatters = new Map();
  const formatTime = (rt, opts) => {
    const key = JSON.stringify(opts);
    try {
      if (!formatters.has(key)) formatters.set(key, new Intl.DateTimeFormat(undefined, opts));
      return formatters.get(key).format(new Date(rt * 1000));
    } catch {
      return '';
    }
  };
  const DAY = { year: 'numeric', month: 'short', day: 'numeric' };
  const when = (rt) => formatTime(rt, { ...DAY, hour: 'numeric', minute: 'numeric' });
  const day = (rt) => formatTime(rt, DAY);

  // "3 clips"; "2 clips, 1 card and 4 screenshots"
  const listed = (parts) =>
    parts.length < 2 ? parts[0] || '' : SE.t('{list} and {last}', { list: parts.slice(0, -1).join(', '), last: parts.at(-1) });

  // A 64-bit Steam ID less its account ID
  const STEAM_ID_BASE = 76561197960265728n;

  // The game the Library shows, from Steam's route (/library/app/<appid>); 0 on any other page
  const routeApp = () => {
    const path = SE.run(() => SE.mainWindow().m_history.location.pathname) || '';
    const match = /^\/library\/app\/(\d+)/.exec(path);
    return match ? Number(match[1]) : 0;
  };

  function sharedParent(a, b, stop) {
    while (a.parentElement && a.parentElement !== stop && !a.parentElement.contains(b)) {
      a = a.parentElement;
    }
    const p = a.parentElement;
    return p && p !== stop ? p : null;
  }

  /*
   * Both boxes come from an IntersectionObserver, which reports them after the next layout:
   * reading them here forced a layout of the whole page on every hover (~70 ms at 4K). The
   * popup shows at once, out of view, and moves into place when the boxes arrive; a hide in
   * between (data-on removed) leaves it hidden.
   */
  function placePopup(pop, anchor) {
    const doc = anchor.ownerDocument;
    const win = doc.defaultView || window;
    // Re-appending an existing child is still a body mutation (and a full update pass).
    if (pop.parentNode !== doc.body) doc.body.appendChild(pop);
    // Already showing (the pointer moved to the next anchor): it stays put until placed
    if (!pop.hasAttribute('data-on')) {
      pop.style.left = '-9999px';
      pop.style.top = '0px';
      pop.dataset.on = '';
    }
    pop.__seIO?.disconnect();
    const boxes = new Map();
    const io = new win.IntersectionObserver((entries) => {
      for (const entry of entries) boxes.set(entry.target, entry.boundingClientRect);
      if (!boxes.has(pop) || !boxes.has(anchor)) return;
      io.disconnect();
      if (pop.__seIO !== io) return;
      pop.__seIO = null;
      const t = boxes.get(pop);
      // Above its anchor, below when there's no room (core/runtime.js SE.tipSpot)
      const { left, top } = SE.tipSpot(boxes.get(anchor), t.width, t.height, 'top', { flip: true, win });
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
    });
    pop.__seIO = io;
    io.observe(pop);
    io.observe(anchor);
  }

  const steamClient = () =>
    SE.global('SteamClient', (sc) => typeof sc?.Apps?.GetMyAchievementsForApp === 'function');

  /*
   * One pass of every step per frame. Parts ask for one with schedule(); main.js sets what a
   * pass runs (setPass) and cancels a pending one when it runs a pass itself (cancelPass).
   */
  let frame = 0;
  let pass = () => {};
  const setPass = (fn) => {
    pass = fn;
  };
  function cancelPass() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      pass();
    });
  }

  // Whether an image is at least `min` px wide, by its own pixels (naturalWidth needs no layout;
  // its drawn width forced one per new image on every page pass). One not loaded yet: `unknown`.
  const isWide = (img, min, unknown = false) => (img.complete && img.naturalWidth ? img.naturalWidth >= min : unknown);

  // What a section's card adds over and under its content (Section style: Cards,
  // options/library/sections-cards.css: 16 px each)
  const cardPad = () => (SE.settings?.get('section-style') === 'cards' ? 32 : 0);

  // Appearance › Window backdrop (backdrop.js), which glass effects off leaves out
  const backdropIs = (value) => SE.settings?.get('backdrop') === value && SE.settings.get('glass') !== 'off';
  const backdropOn = () => backdropIs('art');
  // Acrylic, once the companion plugin has blurred this window (client/shared/window-blur.js)
  const backdropClear = () => backdropIs('clear') && document.documentElement.getAttribute('data-se-blur') === 'main';

  // A game's hero copies, then its cover's for a game without one (as its page has it,
  // game-hero.js): the art the backdrop and Game colours read
  const heroArt = (appid) => {
    const store = SE.appStore();
    const app = SE.run(() => store.GetAppOverviewByAppID(appid));
    return [...SE.heroURLs(appid).slice(0, 4), ...SE.coverURLs(app, store).slice(0, 3)];
  };

  // A menu its owner opens, and a press while it's open closes (the menu leaves its owner's
  // presses to it): live[key] holds it, items() gives its rows (none: nothing opens)
  const toggleMenu = (key, owner, items) => {
    const { live } = ns;
    if (live[key] && !live[key].released) {
      live[key].release();
      live[key] = undefined;
      return;
    }
    const rows = items();
    if (!rows.length || !SE.layer?.menu || !ns.placeBy) return;
    live[key] = SE.layer.menu(rows, ns.placeBy(owner), { owner }) || undefined;
  };

  Object.assign(ns, {
    isWide, cardPad, backdropClear, backdropOn, toggleMenu, heroArt,
    cancelPass, day, drop, formatTime, listed, own, ownClasses, parseCount, placePopup, routeApp, schedule,
    setPass, sharedParent, srcOf, STEAM_ID_BASE, steamClient, when,
  });
})(window.__se);
