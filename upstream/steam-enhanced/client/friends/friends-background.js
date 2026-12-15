/*
 * Suppress automatic desktop Friends popup window creation on startup while preserving overlay and
 * manual opens. One exception: a Friends window left open when Steam closed comes back, as in
 * plain Steam. Steam's C++ side says so at startup (the desktop app's
 * m_bShowFriendsListOnLoadFromLoader) and hands the first popup the window's last place
 * (LoaderWindowRestoreDetails), the only restore that keeps a second screen; a window opened
 * later from the dock restores in-session and lands on the primary.
 * Steam's restore can run before this script does (a Reload UI): a window it opened then is closed
 * (closeEarly), though the loader holds Steam's call from its first moment (client/loader.js
 * friendsHold), so that's a backstop. It opens one by itself when a friend's message is unread, not only when left open.
 */
((SE) => {
  window.__seFriendsBackground?.destroy();

  let destroyed = false;
  const patchedApps = new Map();
  const patchedOwners = new Map();
  const patchedRestores = new Map();
  const reopened = new WeakSet();
  const asked = new WeakSet(); // apps whose startup restore ran while the loader held it

  /*
   * After Steam's startup restore: the Friends window, if it was open at exit, through the dock's
   * "Open window" (so the dock lets it through, as for a manual open). Only at Steam's own start:
   * after a Reload UI the flag can say so for a window that was never open, so the start uses the
   * session (the page's CLIENT_SESSION, the same until Steam restarts) up, left open or not.
   */
  const SESSION_KEY = 'se-friends-reopened';
  const session = new URLSearchParams(location.search).get('CLIENT_SESSION');
  const leftOpen = (app) => SE.run(() => app.m_DesktopApp?.m_bShowFriendsListOnLoadFromLoader) === true;

  // The session's one chance to reopen it: true the first time asked, left open or not
  function takeReopen() {
    if (!session) return true;
    if (SE.run(() => localStorage.getItem(SESSION_KEY)) === session) return false;
    SE.run(() => localStorage.setItem(SESSION_KEY, session));
    return true;
  }

  /*
   * Steam's startup restore had run already as this script first met the app: the Friends window it
   * has just opened goes, unless it's the one left open at exit. Only a window a few seconds old
   * (one opened by hand from the tray, before the main window, stays), and once per app in this
   * window (a dev reload runs this script again).
   */
  const JUST_MS = 5000;
  const DOCK_MS = 250;
  const DOCK_TRIES = 20;
  let dockWait = 0;
  function closeEarly(app) {
    if (destroyed || window.__seFriendsMet === app) return;
    window.__seFriendsMet = app;
    if (SE.run(() => app.UIStore.m_bRestoredPopupState) !== true) return;
    const popup = SE.run(() => app.m_DesktopApp.GetFriendsListPopup({ m_unPID: 0 }));
    const age = SE.run(() => popup.window.performance.now());
    if (!(age < JUST_MS)) return;
    if (takeReopen() && leftOpen(app)) return;
    SE.run(() => (typeof popup.Close === 'function' ? popup.Close() : popup.window.SteamClient.Window.Close()));
  }

  function reopenIfLeftOpen(app) {
    if (destroyed || reopened.has(app)) return;
    reopened.add(app);
    if (!takeReopen() || !leftOpen(app)) return;
    const show = patchedApps.get(app)?.original;
    if (typeof show !== 'function') return;
    const open = () => show.call(app, true);
    // This script runs first (client/loader.js), so the dock may still be loading: waited for a moment
    const tryOpen = (left) => {
      if (destroyed) return;
      const dock = window.__seFriendsDock;
      if (typeof dock?.openWindow === 'function') SE.run(() => dock.openWindow(open));
      else if (left > 0) dockWait = setTimeout(tryOpen, DOCK_MS, left - 1);
      else SE.run(open);
    };
    tryOpen(DOCK_TRIES);
  }

  function suppressRestore(app) {
    const ui = SE.run(() => app?.UIStore);
    if (destroyed || !ui || patchedRestores.has(ui) || typeof ui.RestoreFromStateObject !== 'function') return;
    const own = Object.getOwnPropertyDescriptor(ui, 'RestoreFromStateObject');
    if (own && !own.configurable) return;
    const original = ui.RestoreFromStateObject;
    const wrapper = function (state, _suppressPopups, ...args) {
      const result = original.call(this, state, true, ...args);
      reopenIfLeftOpen(app);
      return result;
    };
    Object.defineProperty(ui, 'RestoreFromStateObject', { configurable: true, writable: true, value: wrapper });
    patchedRestores.set(ui, { own, wrapper });
    closeEarly(app);
    if (asked.delete(app)) reopenIfLeftOpen(app);
  }

  const patchFriendsApp = (app) => {
    if (!app || patchedApps.has(app) || typeof app.ShowPopupFriendsListAtStartup !== 'function') {
      return;
    }
    const hold = window.__seClient?.friendsHold;
    if (hold?.app === app && hold.release()) asked.add(app);
    const own = Object.getOwnPropertyDescriptor(app, 'ShowPopupFriendsListAtStartup');
    const original = app.ShowPopupFriendsListAtStartup;
    if (own && !own.configurable) return;

    const blocked = function (browser, ...rest) {
      const isOverlay =
        Number(browser?.m_unPID) > 0 ||
        (typeof this?.BIsOverlayBrowserContext === 'function' &&
          this.BIsOverlayBrowserContext(browser));
      if (isOverlay) {
        return original.call(this, browser, ...rest);
      }
      return undefined;
    };

    try {
      Object.defineProperty(app, 'ShowPopupFriendsListAtStartup', {
        configurable: true,
        writable: true,
        value: blocked,
      });
      patchedApps.set(app, { own, blocked, original });
    } catch { /* a frozen or replaced object refuses the patch: Steam's own stays */ }
  };

  const restoreApp = (app) => {
    const saved = patchedApps.get(app);
    if (!saved) return;
    try {
      if (app.ShowPopupFriendsListAtStartup === saved.blocked) {
        if (saved.own) Object.defineProperty(app, 'ShowPopupFriendsListAtStartup', saved.own);
        else delete app.ShowPopupFriendsListAtStartup;
      }
    } catch { /* a frozen or replaced object refuses the undo: the theme's wrapper stays */ }
    patchedApps.delete(app);
  };

  // Every owner trapped and its app patched: the setter covers a later app, so a slower poll will do.
  const settled = () =>
    [...SE.owners()].every(owner => {
      const app = SE.run(() => owner.g_FriendsUIApp);
      return patchedOwners.has(owner) && !!app && patchedApps.has(app) && patchedRestores.has(SE.run(() => app.UIStore));
    });

  const scanOwners = () => {
    const reachableApps = new Set();
    for (const owner of SE.owners()) {
      try {
        reachableApps.add(owner.g_FriendsUIApp);
        patchFriendsApp(owner.g_FriendsUIApp);
        suppressRestore(owner.g_FriendsUIApp);
        if (patchedOwners.has(owner)) continue;

        const descriptor = Object.getOwnPropertyDescriptor(owner, 'g_FriendsUIApp');
        if (
          descriptor &&
          (!descriptor.configurable || !('value' in descriptor) || !descriptor.writable)
        ) {
          continue;
        }

        let currentValue = descriptor?.value;
        const get = () => currentValue;
        const set = (nextValue) => {
          if (currentValue !== nextValue) restoreApp(currentValue);
          currentValue = nextValue;
          patchFriendsApp(nextValue);
          queueMicrotask(() => SE.run(() => suppressRestore(nextValue)));
        };
        Object.defineProperty(owner, 'g_FriendsUIApp', {
          configurable: true,
          enumerable: descriptor?.enumerable ?? true,
          get,
          set,
        });
        patchedOwners.set(owner, { descriptor, get, set });
      } catch { /* a frozen or replaced object refuses the patch: Steam's own stays */ }
    }

    for (const app of [...patchedApps.keys()]) {
      if (!reachableApps.has(app)) restoreApp(app);
    }
  };

  scanOwners();
  // Never stops: new windows bring new owners and Steam can swap an app's UIStore later. The rate is
  // picked once: slower when everything is already patched as this runs.
  const timer = SE.poll(scanOwners, settled() ? 2000 : 1000);

  window.__seFriendsBackground = {
    destroy() {
      destroyed = true;
      timer.disconnect();
      clearTimeout(dockWait);
      for (const [owner, saved] of patchedOwners) {
        try {
          const current = Object.getOwnPropertyDescriptor(owner, 'g_FriendsUIApp');
          if (current?.get !== saved.get || current?.set !== saved.set) continue;
          const value = owner.g_FriendsUIApp;
          if (saved.descriptor) {
            Object.defineProperty(owner, 'g_FriendsUIApp', { ...saved.descriptor, value });
          } else if (value !== undefined) {
            Object.defineProperty(owner, 'g_FriendsUIApp', {
              configurable: true,
              enumerable: true,
              writable: true,
              value,
            });
          } else {
            delete owner.g_FriendsUIApp;
          }
        } catch { /* a frozen or replaced object refuses the undo: the theme's wrapper stays */ }
      }
      for (const app of [...patchedApps.keys()]) restoreApp(app);
      for (const [ui, { own, wrapper }] of patchedRestores) {
        SE.run(() => {
          if (ui.RestoreFromStateObject !== wrapper) return;
          if (own) Object.defineProperty(ui, 'RestoreFromStateObject', own);
          else delete ui.RestoreFromStateObject;
        });
      }
      patchedRestores.clear();
      patchedOwners.clear();
      patchedApps.clear();
      delete window.__seFriendsBackground;
    },
  };
})(window.__se);
