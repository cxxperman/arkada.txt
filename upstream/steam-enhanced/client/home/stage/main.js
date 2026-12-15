/*
 * Library Home, drawn by the theme: the hero stage and the board of panels under it.
 *
 * Renders the featured games in a full-bleed hero carousel with game logo,
 * store review summary, live player count, playtime/achievement counters,
 * Play/Install action button, and a strip of thumbnails or dots. Below the
 * stage, the board's panels (Favorites, Recent games, Recently added, Your games, collections, What's New, Friend activity), on pages. Steam's own Home stays mounted, never drawn.
 *
 * Controlled by the theme's settings (stage-settings.js), the Home switch (home-mode.js) and the
 * Panels menu, which adds or removes the board's panels (none: the stage fills the window).
 *
 * Plain scripts, listed part by part in client/loader.js and run in this order, sharing
 * window.__seHomeStageParts (values parts reassign live on its `live`): util.js
 * (shared helpers), tray.js (what panels share), picks.js (what's read from the library), stage-settings.js
 * (the stage's settings and the Panels menu), paged.js (a panel in pages), panels-favorites.js (Favorites, Recent games, Recently added, Your games and the collections), panels-news.js (What's New), panels-friends.js (Friend activity), board-drag.js (a panel dragged by its heading), board-resize.js (the divider between two), board.js (the board, its
 * pages, adding and removing panels and each panel's ⋯ menu), home-mode.js (which Home shows),
 * stage.js (the stage and the layout pass), play-state.js (its main button's states), stage-art.js (the stage's background art), stage-colour.js (Game colours on Home), stage-rest.js (Home at rest), data.js, and this one, main.js, which watches Home, runs one layout pass per frame and undoes
 * everything in destroy().
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const {
    cancelPass, forgetStage, layout, reducedMotion,
    restartCycle, schedule, select, setOn, setPass, teardown,
  } = ns;
  const { live } = ns;

  window.__seHomeStage?.destroy();

  let watcher = null;
  let sizes = null;
  let watched = new Set();

  function watchSizes() {
    if (!sizes) return;
    const want = new Set(live.scope ? [live.scroller, live.scope].filter(Boolean) : []);
    for (const el of watched) {
      if (!want.has(el)) sizes.unobserve(el);
    }
    for (const el of want) {
      if (!watched.has(el)) sizes.observe(el);
    }
    watched = want;
  }

  let laidAt = -Infinity;
  let passTimer = 0;

  function update() {
    cancelPass();
    laidAt = performance.now();
    try {
      layout();
    } catch (e) {
      setOn(false);
      console.warn('[Steam Enhanced] home stage', e);
    }
    watcher?.takeRecords();
    watchSizes();
  }


  /*
   * A window or splitter drag's sizes, throttled (scheduleSoon). Only a size that
   * changed makes the geometry stale: each new Home is observed afresh and reported at once, at
   * the size the last one had, and its first pass then read the layout of a page Steam was still
   * building. A window resize passes no entries.
   */
  const lastSize = new Map(); // 'scroller' | 'scope' → its last size
  function scheduleSize(entries) {
    let changed = !Array.isArray(entries);
    for (const entry of Array.isArray(entries) ? entries : []) {
      const role = entry.target === live.scroller ? 'scroller' : 'scope';
      const size = `${Math.round(entry.contentRect.width)}x${Math.round(entry.contentRect.height)}`;
      if (lastSize.get(role) === size) continue;
      lastSize.set(role, size);
      changed = true;
    }
    if (!changed) return;
    ns.staleGeometry();
    scheduleSoon();
  }

  // A pass at most every PASS_GAP_MS: a drag's sizes, or Steam redrawing a shelf every frame
  // while Home scrolls (each ran the stage, its colours and the board)
  const PASS_GAP_MS = 120;
  function scheduleSoon() {
    const wait = laidAt + PASS_GAP_MS - performance.now();
    if (wait <= 0) {
      schedule();
      return;
    }
    if (!passTimer) {
      passTimer = setTimeout(() => {
        passTimer = 0;
        schedule();
      }, wait);
    }
  }

  function onMutate() {
    const home = document.querySelector('.LibraryHome')?.parentElement;
    if (home && (home !== live.scope || !live.stage?.isConnected)) {
      update();
    } else {
      scheduleSoon();
    }
  }

  // Back in sight: sizes may have changed while hidden
  function onVisibility() {
    ns.staleGeometry();
    schedule();
  }

  function onMotion() {
    if (live.stage) {
      select(live.selected);
      restartCycle();
    }
  }

  function start() {
    // Only Home itself (the marked page holding Steam's .LibraryHome; that coming or going): a
    // change anywhere in the window (the Friends dock, the game list) ran a pass, on any page. What
    // changes no node there (a friend's presence) waits for the board's 30 s refresh (board.js).
    watcher = SE.watch(onMutate, {
      sync: true,
      scope: '[data-se-hs], .LibraryHome',
      ignore: (node) => {
        const el = node.nodeType === 1 ? node : node.parentElement;
        return Boolean(el?.closest(`.se-hs-stage, .se-hs-board, .se-placed, ${SE.SIDE}`));
      },
    });
    sizes = new ResizeObserver(scheduleSize);
    addEventListener('resize', scheduleSize); // an Event, not entries: always a change
    document.addEventListener('visibilitychange', onVisibility);
    reducedMotion.addEventListener?.('change', onMotion);
    ns.startParallax();
    schedule();
  }

  window.__seHomeStage = {
    destroy() {
      watcher?.disconnect();
      sizes?.disconnect();
      removeEventListener('resize', scheduleSize);
      document.removeEventListener('visibilitychange', onVisibility);
      reducedMotion.removeEventListener?.('change', onMotion);
      cancelPass();
      clearTimeout(passTimer);
      teardown();
      live.newsOff?.(); // What's New's news listener (panels-news.js)
      live.newsOff = null;
      ns.paged.drop();
      ns.stopGamePanels();
      ns.stopFriendPanel();
      live.newsMenu?.release();
      live.newsMenu = null;
      ns.stopColour?.();
      ns.stopParallax(); // after teardown(): its stopArtMedia() queues a centring frame
      setOn(false);
      ns.stopStageSettings?.();
      ns.dropArtDetails();
      ns.dropPlaytimes?.();
      SE.gameCard?.use(null);
      forgetStage();
      removeEventListener('DOMContentLoaded', start);
      delete window.__seHomeStage;
    },
  };

  setPass(update);
  // Every game's hover card (client/shared/game-card.js) reads a game as the stage does
  SE.gameCard?.use({ playtimeOf: ns.playtimeOf, hours: ns.hours, mediaOf: ns.mediaOf, wideURLs: ns.wideURLs });

  if (document.body) {
    start();
  } else {
    addEventListener('DOMContentLoaded', start, { once: true });
  }
})(window.__se);
