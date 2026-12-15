/*
 * The runtime, part 2 of 4 (core/runtime.js names the parts), listed right after it: Steam's
 * windows, its webpack modules and SteamClient calls, the running games, and what the main window
 * shows, added to window.__se before any feature runs (runtime-art.js uses findModule, global and
 * owners).
 */
(() => {
  const SE = window.__se;
  if (!SE || SE.owners) return;
  const { C, run } = SE;

  const owners = () => {
    const wins = new Set([window]);
    for (const win of wins) {
      for (const rel of ['opener', 'parent']) {
        try {
          if (win[rel]) wins.add(win[rel]);
        } catch { /* another origin's window throws when read: skipped */ }
      }
    }
    return wins;
  };

  /*
   * A SteamClient call from the first window that has it: a window's own SteamClient can lack
   * namespaces (User, whose StartRestart then fails silently) that Steam's shared context carries
   */
  const steamCall = (namespace, method, ...args) => {
    for (const owner of owners()) {
      const target = run(() => owner.SteamClient[namespace]);
      if (typeof target?.[method] === 'function') return run(() => target[method](...args));
    }
    return undefined;
  };

  // One of a game's overlay windows: Steam keeps the game's process with each popup (its address doesn't show it)
  const inOverlay = (win) =>
    [...owners()].some((owner) => run(() => owner.g_PopupManager.GetPopupForWindow(win).browser_info.m_unPID) > 0);

  /*
   * A window's place in the screen's pixels: `read()` -> { x, y, width, height }, `move(x, y)`,
   * `size(width, height)`. On the desktop Steam takes and gives them as they are; a game's overlay
   * windows (`overlay`, for a caller that knows) are moved and sized in CSS pixels, which Steam
   * scales by the screen's scale. Which of the two it reads back there is told from the window's
   * own size: ask `read()` before the first move.
   */
  const windowPlace = (win, overlay = inOverlay(win)) => {
    const steam = win.SteamClient.Window;
    const unit = () => (overlay && win.devicePixelRatio) || 1;
    const near = (a, b) => Math.abs(a - b) < .02 * b;
    let given = 0;
    return {
      async read() {
        const scale = unit();
        const inner = win.innerWidth * scale;
        const { x, y, width, height } = await steam.GetWindowDimensions();
        // A window still opening has no size to tell by yet
        if (!given) given = [scale, 1].find((one) => near(inner, width * one)) || 0;
        const by = given || scale;
        return { x: x * by, y: y * by, width: width * by, height: height * by };
      },
      move: (x, y) => steam.MoveTo(Math.round(x / unit()), Math.round(y / unit()), false),
      size: (width, height) => steam.ResizeTo(Math.round(width / unit()), Math.round(height / unit()), false),
    };
  };

  // The game is running: in Steam's RunningApps, read from whichever window holds Steam's store
  const isRunning = (appid) =>
    Number(appid) > 0 &&
    [...owners()].some((owner) => run(() => owner.SteamUIStore?.RunningApps?.some((game) => Number(game.appid) === Number(appid))));

  const mainWindow = () => {
    for (const win of owners()) {
      try {
        const instance = win.SteamUIStore?.WindowStore?.MainWindowInstance;
        if (instance) return instance;
      } catch { /* a module or window that throws when read is skipped */ }
    }
    return null;
  };

  /*
   * The game a library right-click menu was last opened on (client/library/game-menu.js notes
   * it). A dialog its rows open with several games (Install, Uninstall, Mark as Private) leads
   * with that one: Steam lists them in selection order. Asked across windows, since the menu
   * lives in the main window and the dialog can pop out.
   */
  let menuApp = 0;
  const noteMenuApp = (appid) => {
    menuApp = Number(appid) || 0;
  };
  const lastMenuApp = () => menuApp;
  // `list` reordered so the noted game (found by `idOf`) comes first; unchanged if it isn't there
  const leadApp = (list, idOf = (item) => item) => {
    let clicked = 0;
    for (const win of owners()) {
      clicked = run(() => win.__se?.lastMenuApp?.()) || 0;
      if (clicked) break;
    }
    const index = clicked ? list.findIndex((item) => Number(idOf(item)) === clicked) : -1;
    return index > 0 ? [list[index], ...list.slice(0, index), ...list.slice(index + 1)] : list;
  };

  const navigate = (route) => {
    const main = mainWindow();
    if (main && typeof main.Navigate === 'function') {
      try {
        main.Navigate(route);
        return true;
      } catch { /* Steam's navigator refused: the caller falls back */ }
    }
    return false;
  };

  const requireCache = new WeakMap();

  // webpack's require() for every bundle reachable from this window. A chunk array is only
  // probed once webpack has hooked its push, so no junk entries pile up before the runtime loads.
  const requires = () => {
    const list = [];
    for (const win of owners()) {
      let names;
      try {
        names = Object.getOwnPropertyNames(win).filter(k => k.startsWith('webpackChunk'));
      } catch {
        continue;
      }
      for (const globalName of names) {
        const chunks = win[globalName];
        if (!Array.isArray(chunks)) continue;
        let req = requireCache.get(chunks);
        if (!req && chunks.push !== Array.prototype.push) {
          chunks.push([['se-core-' + Math.random().toString(36).slice(2)], {}, (r) => { req = r; }]);
          if (req) requireCache.set(chunks, req);
        }
        if (req && !list.includes(req)) list.push(req);
      }
    }
    return list;
  };

  /*
   * Scans webpack module sources once per key. `test(src, id, req)` returns the wanted value
   * (or anything falsy to keep looking). Hits are kept for good; misses are remembered for
   * MISS_MS, so a hot path that asks every frame costs one scan per window, not one per call.
   */
  const moduleCache = new Map();
  const MISS_MS = 30000;
  const findModule = (key, test) => {
    const cached = moduleCache.get(key);
    if (cached && (cached.hit || performance.now() < cached.until)) return cached.value;
    let value = null;
    let scanned = 0;
    outer: for (const req of requires()) {
      for (const id of Object.keys(req.m || {})) {
        scanned++;
        let src;
        try {
          src = Function.prototype.toString.call(req.m[id]);
        } catch {
          continue;
        }
        try {
          value = test(src, id, req) || null;
        } catch {
          value = null;
        }
        if (value) break outer;
      }
    }
    // Nothing to scan yet (webpack not hooked): don't remember that as a miss.
    if (scanned) moduleCache.set(key, { value, hit: !!value, until: performance.now() + MISS_MS });
    return value;
  };

  // The module a bundle binds to `alias` (`alias = req(123)` in `src`), loaded from that bundle.
  const importOf = (src, alias, req) => {
    const name = alias.replace(/[$]/g, '\\$&');
    const hit = new RegExp(`(?:^|[^\\w$])${name}\\s*=\\s*[\\w$]+\\(\\s*(\\d+)\\s*\\)`).exec(src);
    return hit ? run(() => req(hit[1])) : null;
  };

  // The first truthy `name` global across this window and its opener/parent chain.
  const global = (name, test) => {
    for (const win of owners()) {
      try {
        const value = win[name];
        if (value && (!test || test(value))) return value;
      } catch { /* another origin's window throws when read: skipped */ }
    }
    return null;
  };

  const railMode = () => !!document.body?.classList.contains('se-header-actions-ready');

  // The main window's view: its Library, or a Store/Community page in the native browser view.
  const libraryShown = () => {
    const path = run(() => mainWindow()?.LocationPathName);
    return path ? /^\/library\b/.test(path) : Boolean(document.querySelector(`.${C.GameListHomeAndSearch_Container}`));
  };

  const browserShown = () => {
    const path = run(() => mainWindow()?.LocationPathName) || '';
    if (/^\/(?:store|community|browser)(?:\/|$)/i.test(path)) return true;
    const local = document.querySelector(`.${C.LocalContentContainer}`);
    if (local?.hidden || local?.style.display === 'none') return true;
    if (path) return false;
    // No path: the Library shows when its game list does (libraryShown, without asking for the
    // main window again: it just said no path)
    if (document.querySelector(`.${C.GameListHomeAndSearch_Container}`)) return false;
    for (const owner of owners()) {
      const manager = run(() => owner.MainWindowBrowserManager);
      const url = run(() => manager?.m_URLRequested || manager?.m_URL) || '';
      if (/^https?:\/\//i.test(url)) return true;
    }
    return false;
  };

  Object.assign(SE, {
    owners, steamCall, isRunning, windowPlace, mainWindow, navigate, requires, findModule, importOf, global,
    railMode, libraryShown, browserShown, leadApp, lastMenuApp, noteMenuApp,
  });
})();
