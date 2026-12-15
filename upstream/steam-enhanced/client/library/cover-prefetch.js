/*
 * Covers loaded ahead. Steam's cover grids (Home's shelves, a collection page's sections) are
 * virtualized: a row's images exist only once the row nears the view, and a cover Steam hasn't
 * cached yet then comes from the CDN while its box sits empty. Each grid's instance holds the
 * whole list (props.childElements); only a slice is drawn. For each grid on screen, the covers just
 * past both ends of that slice (as many as it draws, up to AHEAD each way) are loaded and decoded
 * in the background, a few at a time, from Steam's own sources in Steam's order
 * (SE.coverURLs { steam }), so Steam's image finds them in the cache.
 *
 * No layout reads: grids on screen come from an IntersectionObserver, the slice from the first and
 * last cover drawn. Runs when the page settles after a scroll and on the grids' changes; nothing
 * while the window is hidden.
 */
((SE) => {
  window.__seCoverPrefetch?.destroy();
  const { C, run, appOf, global, coverURLs } = SE;
  if (!C.LibraryItemBox) return;

  const BOX = `.${C.LibraryItemBox}`;
  // Steam's CSSGrid draws an empty measuring box right before its grid (a plain class)
  const MEASURE = '.CSSGrid_Measure';
  const AHEAD = 48; // covers each way, at most
  const PARALLEL = 4; // loads at once
  const KEEP = 240; // loaded images held, so the memory cache keeps their pictures
  const SCROLL_QUIET_MS = 150;

  const grids = new WeakMap(); // grid element → Steam's grid instance (null: not one)
  const onScreen = new Set(); // grid elements in or near the view
  const seen = new Set(); // appids queued or loaded
  const queue = [];
  const held = [];
  let busy = 0;
  let scrollTimer = 0;
  let idle = 0;

  // The grid's class instance, a few components above its element (Steam's Focusable wraps it twice)
  const gridOf = (el) => {
    if (!grids.has(el)) {
      grids.set(el, SE.fromProps(el, 40, (_, f) =>
        f.stateNode?.m_elGrid && typeof f.stateNode.ComputeLayout === 'function' ? f.stateNode : null
      ) || null);
    }
    return grids.get(el);
  };

  // A child's game: its app prop, else its React key ("app_list_<appid>")
  const appidOf = (child) =>
    child?.props?.app?.appid ?? child?.props?.appid ?? (Number(String(child?.key ?? '').match(/(\d+)$/)?.[1]) || null);

  // Games only: Steam draws mods, shortcuts and soundtracks from other sources
  const prefetchable = (app) => app?.app_type === 1 && !run(() => app.BIsModOrShortcut());

  function pump() {
    while (busy < PARALLEL && queue.length && !document.hidden) {
      const urls = queue.shift();
      busy++;
      load(urls, 0);
    }
  }

  // Steam's order: the next source only when one fails, as its image does
  function load(urls, i) {
    if (i >= urls.length) {
      busy--;
      pump();
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.src = urls[i];
    img.decode().then(
      () => {
        held.push(img);
        if (held.length > KEEP) held.shift();
        busy--;
        pump();
      },
      () => load(urls, i + 1)
    );
  }

  function enqueue(store, appid) {
    if (!appid || seen.has(appid)) return;
    seen.add(appid);
    const app = run(() => store.GetAppOverviewByAppID(appid));
    if (!prefetchable(app)) return;
    const urls = coverURLs(app, store, { steam: true });
    if (urls.length) queue.push(urls);
  }

  const idsOf = new WeakMap(); // a grid's childElements → their appids

  // Each grid on screen: the covers past both ends of what it draws
  function plan() {
    idle = 0;
    if (document.hidden || !onScreen.size) return;
    const store = global('appStore');
    if (!store) return;
    for (const el of onScreen) {
      if (!el.isConnected) {
        onScreen.delete(el);
        continue;
      }
      const grid = gridOf(el);
      const kids = run(() => grid?.props?.childElements);
      if (!Array.isArray(kids) || !kids.length) continue;
      const drawn = el.querySelectorAll(BOX);
      if (!drawn.length || drawn.length >= kids.length) continue;
      const first = appOf(drawn[0])?.appid;
      const last = appOf(drawn[drawn.length - 1])?.appid;
      let ids = idsOf.get(kids); // the same list until Steam draws the grid anew
      if (!ids) idsOf.set(kids, (ids = kids.map(appidOf)));
      const from = ids.indexOf(first);
      const to = ids.lastIndexOf(last);
      if (from < 0 || to < 0) continue;
      const span = Math.min(AHEAD, drawn.length);
      for (let i = to + 1; i <= Math.min(ids.length - 1, to + span); i++) enqueue(store, ids[i]);
      for (let i = from - 1; i >= Math.max(0, from - span); i--) enqueue(store, ids[i]);
    }
    pump();
  }

  const schedule = () => {
    if (!idle) idle = requestIdleCallback(plan, { timeout: 500 });
  };

  // Grids in or near the view (a screen's height ahead), told without a layout read
  const sight = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) onScreen.add(entry.target);
      else onScreen.delete(entry.target);
    }
    schedule();
  }, { rootMargin: '100% 0px' });
  const observed = new WeakSet();

  // New grids (a shelf expanded, a page opened) observed; throttled, grids come and go in bursts
  const watcher = SE.watch(() => {
    for (const measure of document.querySelectorAll(MEASURE)) {
      const el = measure.nextElementSibling;
      if (!el || observed.has(el)) continue;
      observed.add(el);
      sight.observe(el);
    }
    schedule();
  }, { throttle: 500 });

  // Debounced: planned once the page has been still a moment
  const onScroll = () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(schedule, SCROLL_QUIET_MS);
  };
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  const onVisible = () => {
    if (!document.hidden) pump();
  };
  document.addEventListener('visibilitychange', onVisible);

  window.__seCoverPrefetch = {
    destroy() {
      watcher.disconnect();
      sight.disconnect();
      document.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('visibilitychange', onVisible);
      clearTimeout(scrollTimer);
      if (idle) cancelIdleCallback(idle);
      queue.length = 0;
      held.length = 0;
      onScreen.clear();
      delete window.__seCoverPrefetch;
    },
  };
})(window.__se);
