/*
 * Theme settings › Developer, in every client window, listed after the settings:
 *   - Debug mode: SE.debug (core/runtime.js) keeps the errors the theme would skip quietly, and
 *     this adds the uncaught ones from the theme's own files. Turned off, the kept list goes.
 *   - Steam developer mode (main window): Steam's own switch (setDevMode below); the setting
 *     follows Steam's state when the main window loads.
 *   - SE.debugReport() (main window): the plain-text report Copy debug report puts on the
 *     clipboard (client/settings/theme/theme-settings.js). No account, friends or own paths.
 */
((SE) => {
  window.__seDebugReport?.destroy();
  const settings = SE.settings;
  if (!settings || !SE.debug) return;
  const { run } = SE;
  const MAIN = Boolean(window.__seClient?.groups?.has('main'));
  // The theme's own files, told by their path (Millennium serves them from the theme's folder)
  const OURS = /[\\/]themes[\\/]Steam-Enhanced[\\/]/i;

  const onError = (event) => {
    const where = String(event.filename || event.error?.stack || '');
    if (OURS.test(where)) SE.debug.note(event.error || event.message, 'uncaught');
  };
  const onRejection = (event) => {
    if (OURS.test(String(event.reason?.stack || ''))) SE.debug.note(event.reason, 'unhandled promise');
  };

  let listening = false;
  const listen = (on) => {
    if (on === listening) return;
    listening = on;
    const method = on ? addEventListener : removeEventListener;
    method('error', onError);
    method('unhandledrejection', onRejection);
  };

  /*
   * Steam's developer mode lives in its SteamUIConfig (DEV_MODE), which nothing observes: its
   * console tab shows while DEV_MODE or SteamUIStore's m_bConsoleEnabledByUser (set for good once
   * the console page opens) holds, and redraws only when that observable flag changes. So the
   * switch sets both, as Steam's steam://devmode handler sets DEV_MODE and SetDevMode.
   * The config's getter is told by its source text, never by calling exports to see.
   */
  const steamConfig = () =>
    SE.findModule('debug:steam-config', (src, id, req) => {
      if (!src.includes('DEV_MODE:!1') || !src.includes('SteamUIConfig expected')) return null;
      const exports = req(id);
      for (const key of Object.keys(exports || {})) {
        const fn = run(() => exports[key]);
        if (typeof fn === 'function' && Function.prototype.toString.call(fn).includes('SteamUIConfig expected')) return run(() => fn(true));
      }
      return null;
    });
  const setDevMode = (on) => {
    const config = steamConfig();
    const store = SE.global('SteamUIStore');
    if (!config || !store) {
      SE.steamCall('URL', 'ExecuteSteamURL', `steam://devmode/${on ? 'enable' : 'disable'}`);
      return;
    }
    config.DEV_MODE = on;
    SE.steamCall('_internal', 'SetDevMode', on);
    store.m_bConsoleEnabledByUser = on;
    /*
     * With DEV_MODE on, IsConsoleEnabled() stops before reading the flag, so its tab tracked
     * nothing and Steam drops it only at its next redraw (a page change): hidden here till then.
     * Turned on, the flag it did read redraws it at once. Steam's own answer decides, as its
     * SHOW_CONSOLE (a launch option) keeps the console whatever the switch.
     */
    const tab = document.querySelector(`.se-menu-icon[data-se-icon="console"]`)?.closest(`.${SE.C.SuperNavMenu}`);
    if (tab) tab.style.display = run(() => store.IsConsoleEnabled()) === false ? 'none' : '';
  };

  let devMode = settings.get('steam-dev-mode');
  let alive = true;
  // The setting follows Steam's state (a steam:// link or Steam's Settings may have changed it),
  // read once the window settles: the module scan is a long task at startup
  if (MAIN) {
    SE.settled(() => {
      const steamDev = alive ? run(() => steamConfig()?.DEV_MODE) : undefined;
      if (typeof steamDev !== 'boolean' || (steamDev ? 'on' : 'off') === devMode) return;
      devMode = steamDev ? 'on' : 'off';
      settings.set('steam-dev-mode', devMode);
    });
  }
  const apply = () => {
    const debugOn = settings.get('debug-mode') === 'on';
    // Off: the list goes once, from the main window (every window hears the change)
    if (MAIN && SE.debug.on && !debugOn) SE.debug.clear();
    SE.debug.set(debugOn);
    listen(debugOn);
    const dev = settings.get('steam-dev-mode');
    if (!MAIN || dev === devMode) return;
    devMode = dev;
    setDevMode(dev === 'on');
  };
  const off = settings.on(apply);
  apply();

  // The errors of the page the main window shows (core/core.js), kept with the client's: the page
  // has storage of its own. Its stack comes as one line, so it rides under a first line as a stack's
  const offPage = MAIN
    ? settings.pages.on('SteamEnhanced.DebugError', (args) => {
        let error = null;
        try {
          error = JSON.parse(args);
        } catch { /* not the page's report: dropped */ }
        if (typeof error?.message !== 'string') return;
        SE.debug.note({ message: error.message, stack: `Error\n${error.stack || ''}` }, String(error.where || ''), 'web');
      })
    : null;

  /* ---------- The report (main window) ---------- */

  const params = new URLSearchParams(location.search);
  const day = (ms) => new Date(ms).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC');

  // Steam's other windows, by kind only (a chat window's title is a friend's name)
  const windowKinds = () => {
    const kinds = new Map();
    const seen = new Set();
    for (const owner of SE.owners?.() || [window]) {
      const popups = run(() => owner.g_PopupManager?.m_mapPopups); // a window of Steam's without its popup manager
      if (!popups?.values || seen.has(popups)) continue;
      seen.add(popups);
      for (const popup of popups.values()) {
        const title = run(() => popup.window.document.title);
        if (title == null) continue;
        const kind = /^SP Overlay:/.test(title) ? 'overlay' : /^notificationtoasts_/.test(title) ? 'toast' : /(?:Menu|Supernav)$/.test(title) ? 'menu' : 'window';
        kinds.set(kind, (kinds.get(kind) || 0) + 1);
      }
    }
    return [...kinds].map(([kind, n]) => `${n} ${kind}`).join(', ') || 'none';
  };

  // Millennium's loaded plugins: PLUGIN_LIST holds each frontend by name, `core` being Millennium's own
  const plugins = () => Object.keys([...(SE.owners?.() || [window])].map((owner) => run(() => owner.PLUGIN_LIST)).find(Boolean) || {}).filter((name) => name !== 'core').sort().join(', ') || 'none';

  const changedSettings = () =>
    settings.changedKeys().map((key) => {
      const value = settings.get(key);
      return `  ${key} = ${SE.debug.scrub(Array.isArray(value) ? value.join(', ') : value)}`;
    });

  const report = async () => {
    const client = window.__seClient;
    const errors = SE.debug.errors();
    const changed = changedSettings();
    const failed = [...(client?.failed || [])];
    const lines = [
      'Steam Enhanced debug report',
      `Made: ${day(Date.now())}`,
      `Theme: ${(await SE.themeVersion()) || 'unknown'}`,
      `Steam: ${params.get('PACKAGE_CL') || 'unknown'} (${[params.get('PLATFORM'), params.get('ARCH'), params.get('LANGUAGE')].filter(Boolean).join(', ') || 'no details'})`,
      `Millennium: ${window.MILLENNIUM_FRONTEND_LIB_VERSION || 'unknown'}${window.MILLENNIUM_LOADER_BUILD_DATE ? ` (loader ${window.MILLENNIUM_LOADER_BUILD_DATE})` : ''}`,
      `Plugins: ${plugins()}`,
      `Main window: ${innerWidth}×${innerHeight} at ${devicePixelRatio}× scaling`,
      `Other windows: ${windowKinds()}`,
      `Theme files in the main window: ${client?.files?.size ?? 'unknown'}${failed.length ? `, failed: ${failed.join(', ')}` : ', none failed'}`,
      '',
      changed.length ? 'Settings changed from their defaults:' : 'Settings: all at their defaults',
      ...changed,
      '',
      settings.get('debug-mode') !== 'on'
        ? 'Errors: not kept (Debug mode is off)'
        : errors.length
          ? `Errors (${errors.length}, oldest first):`
          : 'Errors: none kept',
      ...errors.map((e) => `  ${day(e.at)} [${e.win}${e.where ? `, ${e.where}` : ''}] ${e.message}${e.stack ? `\n      at ${e.stack}` : ''}`),
      '',
      SE.debugRecord?.last() || 'Recording: none made',
    ];
    return lines.join('\n');
  };
  if (MAIN) SE.debugReport = report;

  window.__seDebugReport = {
    destroy() {
      alive = false;
      off();
      offPage?.();
      listen(false);
      SE.debug.set(false); // the next run sets it again from the setting
      if (SE.debugReport === report) delete SE.debugReport;
      delete window.__seDebugReport;
    },
  };
})(window.__se);
