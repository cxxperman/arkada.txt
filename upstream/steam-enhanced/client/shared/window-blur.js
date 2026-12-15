/*
 * Acrylic (Appearance › Window backdrop): the desktop, blurred, behind Steam's windows. A page
 * can't ask Windows for that, so the Steam Enhanced Companion plugin does (SetBlur, by a window's
 * title), or Mica (Material). This says which windows, by Steam's name for each
 * popup and the Blurred windows setting, and marks their <html> data-se-blur="<kind>", which lets
 * the blur through (window-blur.css; the
 * main window: options/appearance/backdrop-art.css). Without the plugin nothing is marked, so no
 * window is left with a tint over nothing.
 *
 * One script for every window, in the main one: the popup manager names them all as they're made.
 * Steam makes most of them without its see-through flag, which can't be added later, so it's added
 * as they're made, through the manager class's CreatePopup (as popups/see-through.js on Linux).
 * A game's overlay, its toasts too, is no window of Windows': it stays as it is.
 *
 * Toasts: a compact one is blurred as any window. The Stage's windows all lie on one spot and only
 * one draws, so each asks for itself while its card is up (client/toasts/stage.js), through
 * __seToastGlass on Steam's shared page: { wanted(), set(win, on) }.
 */
((SE) => {
  const KEY = '__seWindowBlur';
  window[KEY]?.destroy();
  if (!/\bWindows\b/.test(navigator.userAgent)) return;

  const PLUGIN = 'steam-enhanced-companion';
  const MARK = 'data-se-blur';
  const MENUS = 'data-se-blur-menus'; // on this window: its menus' windows are blurred (no shadow's room)
  const NATIVE = 'data-se-blur-native'; // Windows' own acrylic, tinted already (window-blur.css)
  const SHARE = '__seToastGlass';
  const COMPOSITED = 256; // sp.js's window flag
  // Windows gets a popup's title a moment after its page: asked again until the plugin finds it
  const TRIES_MS = [0, 60, 200, 600, 1500];
  // The plugin can start after the theme
  const FIND_MS = [0, 1000, 3000, 8000];
  // Steam gives a restored window its system menu back, and Windows its caption buttons with it over
  // the stretched frame: the window is asked for again once a resize settles
  const RESIZE_MS = 250;

  const shared = [...SE.owners()].find((owner) => SE.run(() => owner.g_PopupManager));
  if (!shared) return;
  const manager = shared.g_PopupManager;

  let destroyed = false;
  let ready = false; // the plugin answered
  let native = false; // Windows draws its own backdrops (11 22H2+)
  let material = ''; // the one the blurred windows were asked for
  const timers = new Set();
  const blurred = new Map(); // a popup's window → the title it was blurred by

  const later = (fn, ms) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  };
  const call = (method, args) =>
    window.__sePluginRpc ? window.__sePluginRpc.call(PLUGIN, method, args) : Promise.reject(new Error('no backend bridge'));

  function kindOf(name) {
    if (/^SP Desktop_/.test(name)) return 'main';
    if (/^(?:friendslist|chat_)/.test(name)) return 'friends';
    if (/^contextmenu/.test(name)) return 'menus';
    if (/^notificationtoasts_.*_desktop/.test(name)) return 'toasts';
    // Big Picture, the overlay and its toasts, VR; the sign-in window closes before this starts
    if (/^(?:SP |notificationtoasts_|desktopoverlay)/.test(name)) return '';
    return 'dialogs';
  }

  const chosen = () =>
    !destroyed && ready && SE.settings?.get('backdrop') === 'clear' && SE.settings.get('glass') !== 'off' ? SE.settings.get('blur-windows') : [];
  // A window of a game's overlay is no window of Windows'
  const inGame = (params) => Number(params?.target_browser?.m_unPID) > 0;
  const wanted = (name, params) => {
    const kind = inGame(params) ? '' : kindOf(name);
    if (kind === 'toasts' && SE.settings.get('toasts') === 'off') return ''; // Steam's own, solid
    return kind && chosen().includes(kind) ? kind : '';
  };

  /*
   * How the plugin finds a window: by its title, read at each ask (a chat's changes with its tab).
   * A menu's window has no title in Windows, and its page reads the main window's place and a
   * stale size (Steam places it natively): the plugin takes every untitled Steam window, all of
   * them menus' (UNTITLED).
   */
  const UNTITLED = '\0menus';
  const targetOf = (win, kind) => (kind === 'menus' ? UNTITLED : SE.run(() => win.document.title) || null);
  const ask = (target, on) =>
    // An older plugin takes no material (Acrylic) and has no SetBlurUntitled
    target === UNTITLED ? call('SetBlurUntitled', [on, material]) : call('SetBlur', [target, on, material]);

  // The plugin clears every window with the title (every menu's at once): not while another one
  // blurred here has it
  const clear = (target) => {
    if ([...blurred.values()].some((entry) => entry.target === target)) return;
    ask(target, false).catch(() => { /* the plugin went, and cleared its windows as it did */ });
  };

  function blur(win, left = TRIES_MS) {
    if (!left.length) return;
    const once = async () => {
      const entry = blurred.get(win);
      if (win.closed || !entry) return;
      const target = targetOf(win, entry.kind);
      const found = target ? Number(await ask(target, true).catch(() => 0)) : 0;
      // Menus: every try, as another menu's window may be what was found before this one shows
      if (!found || target === UNTITLED) blur(win, left.slice(1));
      if (!found) return;
      if (blurred.get(win) === entry) entry.target = target;
      else clear(target); // switched off while the plugin was asked
    };
    // No timer for the first: a hidden window's (Steam minimised as a toast comes) run late
    if (left[0]) later(once, left[0]);
    else once();
  }

  function turn(win, kind) {
    const root = SE.run(() => win.document.documentElement);
    if (!root) return;
    for (const old of blurred.keys()) if (old.closed) blurred.delete(old);
    SE.attr(root, MARK, kind || null);
    SE.attr(root, NATIVE, kind && native ? '' : null);
    if (kind && !blurred.has(win)) {
      const entry = { kind, target: null, timer: 0, resized: null };
      blurred.set(win, entry);
      blur(win);
      if (kind !== 'menus') {
        entry.resized = () => {
          clearTimeout(entry.timer);
          entry.timer = setTimeout(() => blur(win, [0]), RESIZE_MS);
        };
        win.addEventListener('resize', entry.resized);
      }
    } else if (!kind && blurred.has(win)) {
      // Where it is now, not where it was blurred: a chat's title follows its tab
      const entry = blurred.get(win);
      const target = entry.target && (targetOf(win, entry.kind) || entry.target);
      clearTimeout(entry.timer);
      if (entry.resized) SE.run(() => win.removeEventListener('resize', entry.resized));
      blurred.delete(win);
      if (target) clear(target);
    }
  }

  function apply(popup) {
    const kind = wanted(popup.GetName(), popup.params);
    if (kind === 'toasts') return; // the Stage's ask
    turn(popup.window, kind);
  }

  function sync() {
    const now = SE.settings?.get('blur-material') || 'acrylic';
    if (now !== material) {
      material = now;
      // The plugin switches a blurred window's material in place
      for (const win of blurred.keys()) if (!win.closed) blur(win);
    }
    for (const popup of [...manager.GetPopups()]) SE.run(() => apply(popup));
    SE.attr(document.documentElement, MENUS, chosen().includes('menus') ? '' : null);
    // The main window's grounds (client/game-page/backdrop.js)
    SE.run(() => window.__seGamePageParts?.placeBackdrop?.());
  }

  const Popups = manager.constructor;
  const original = Popups.CreatePopup;
  const create = function (name, params, ...rest) {
    const flags = Number(params?.eCreationFlags) || 0;
    const add = SE.run(() => wanted(String(name), params));
    return original.call(this, name, add ? { ...params, eCreationFlags: flags | COMPOSITED } : params, ...rest);
  };
  if (typeof original === 'function') Popups.CreatePopup = create;

  const created = SE.run(() => manager.AddPopupCreatedCallback((popup) => SE.run(() => apply(popup))));
  const offSettings = SE.settings?.on(sync);

  const share = {
    wanted: () => chosen().includes('toasts'),
    set: (win, on) => turn(win, on && share.wanted() ? 'toasts' : ''),
  };
  shared[SHARE] = share;

  function find(left = FIND_MS) {
    if (!left.length || destroyed) return;
    later(async () => {
      ready = Boolean(await call('Version', []).catch(() => ''));
      // An older plugin has no HasBackdrops: the page keeps its tint
      if (ready) native = (await call('HasBackdrops', []).catch(() => false)) === true;
      if (destroyed) return;
      if (ready) sync();
      else find(left.slice(1));
    }, left[0]);
  }
  find();

  // The manager and its class live in Steam's shared page, which outlives this window
  const destroy = () => {
    removeEventListener('pagehide', destroy);
    destroyed = true;
    sync();
    timers.forEach(clearTimeout);
    offSettings?.();
    SE.run(() => created?.Unregister?.());
    if (Popups.CreatePopup === create) Popups.CreatePopup = original;
    if (shared[SHARE] === share) delete shared[SHARE];
    delete window[KEY];
  };
  addEventListener('pagehide', destroy);
  window[KEY] = { destroy };
})(window.__se);
