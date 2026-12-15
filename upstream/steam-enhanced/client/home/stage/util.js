/*
 * Library Home: what every part shares: Steam's stores, theme art images, formatters and icons, and the frame pass (main.js).
 */
((SE) => {
  const ns = (window.__seHomeStageParts = { live: {} });

  const { t } = SE;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // Steam's stores live as long as the window: found once (each lookup walks every Steam window,
  // and the board's filters ask per game, ~170,000 times a minute)
  let appStoreFound = null;
  let collectionStoreFound = null;
  const appStore = () => appStoreFound || (appStoreFound = SE.global('appStore', (s) => !!s.allApps));
  const collectionStore = () => collectionStoreFound || (collectionStoreFound = SE.global('collectionStore'));
  const client = () => SE.global('SteamClient', (sc) => !!sc.Apps) || window.SteamClient;
  // A game's overview by appid, null when the library has none
  const appById = (id) => SE.run(() => appStore().GetAppOverviewByAppID(Number(id))) || null;

  // The settings menu (client/shared/popups/menu.js), under the names the Home's parts use
  const M = SE.settingsMenu;
  Object.assign(ns, {
    closeMenu: M.close, menuSegment: M.segment, openMenu: M.open, placeMenu: M.place, repaintMenu: M.repaint,
  });

  // The art fallback chain (core/runtime-art.js SE.art)
  const { img: artImg, tag: imgTag } = SE.art;

  // innerHTML only when the markup changed (compared with what was last written, not with the
  // browser's serialisation of it, which never matches attribute-only or SVG markup).
  const written = new WeakMap();
  function setHTML(el, html) {
    if (written.get(el) === html) return;
    written.set(el, html);
    el.innerHTML = html;
  }

  const compactFormat = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
  const compact = (n) => compactFormat.format(n);

  // Play time as the shelves say it (client/library/sort-labels.js): "12 min", "493 h"
  const hours = (minutes) =>
    (minutes < 60 ? t('{n} min', { n: Math.round(minutes || 0) }) : t('{n} h', { n: Math.round(minutes / 60).toLocaleString() }));

  const ICON_DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

  /** A panel's ⋯ button: its settings (stage/board.js opens the menu). */
  const panelMenuButton = (name) =>
    `<button type="button" class="se-hs-pickbtn" data-panel-menu aria-label="${SE.esc(t('{name} settings', { name }))}" title="${SE.esc(t('Settings'))}" aria-haspopup="dialog" aria-expanded="false">${ICON_DOTS}</button>`;

  // The stage goes narrow at this width of its own (not the window's: the game list and the
  // Friends dock take a share of it). stage.js reads the Home's width after a resize.
  const NARROW_AT = 1100;

  /*
   * One layout pass per frame. Parts ask for one with schedule(); main.js sets what a pass runs
   * (setPass) and cancels a pending one when it runs a pass itself (cancelPass).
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

  Object.assign(ns, {
    appById, appStore,
    panelMenuButton, artImg, cancelPass, client, collectionStore, compact,
    hours, imgTag, NARROW_AT,
    reducedMotion, schedule, setHTML, setPass,
  });
})(window.__se);
