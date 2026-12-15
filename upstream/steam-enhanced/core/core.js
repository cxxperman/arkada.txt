/*
 * Web pages: add the site loader (web/shared/site-loader.js) and the site's config from the
 * theme folder core.js was served from; the config decides which files each page gets:
 * web/store/loader.js, web/community/loader.js or web/help/loader.js. Checkout gets no script
 * (Millennium's rule for a payment page): skin.json patches web/checkout/page.css into it.
 * Millennium injects core.js into every web view, so this needs no dedicated skin.json rules
 * (new rules only take effect after a full Steam restart). Both are requested with
 * ?v=<theme version> so the web view's cache never mixes builds; the site loader passes the same
 * version on to every file. The version comes from the last visit (localStorage) so the page needn't wait; skin.json
 * is read uncached on every load all the same, and a changed version swaps the build in place.
 * If skin.json can't be read on a first visit, files load unversioned and cache normally.
 * Until the loader has styled the page, a guard hides Steam's own look (see below).
 *
 * Live reload (development): when dev/live-reload.json says {"enabled": true} (git-ignored,
 * so released builds never poll), an open page re-reads skin.json every LIVE_MS while visible.
 * A new version swaps the build in place: copies of the current stylesheets hold the page's
 * look, the site's destroy() undoes every feature, the loader starts again at the new version,
 * and the copies go once the new sheets have loaded. No page reload, no Steam restart. A
 * "Live <version>" badge (bottom-left) shows it is running and flashes on each swap. While it is
 * on, pages also load the theme's files afresh: ?v= carries the version and a stamp of the page
 * load (tagOf), since the web view keeps a file long unchanged on disk for hours under the same
 * version. It takes effect from the next page load after live reload is switched on.
 */
(() => {
  const SITES = {
    'store.steampowered.com': { loader: '../web/store/loader.js', global: '__seStore' },
    'steamcommunity.com': { loader: '../web/community/loader.js', global: '__seCommunity' },
    'help.steampowered.com': { loader: '../web/help/loader.js', global: '__seHelp' },
  };
  const site = SITES[location.hostname];
  if (!site) return;

  // Store and Community pages tell their host (the Friends dock's chat flyout) when they take
  // or lose focus, so the flyout knows a click inside it isn't a click away.
  if (site.global !== '__seHelp' && !window.__seBrowserChatClicks) {
    const relay = (event) => {
      if (!event.isTrusted || event.target !== window) return;
      try {
        window.SteamClient?.BrowserView?.PostMessageToParent('SteamEnhanced.ChatBrowserFocus', event.type);
      } catch { /* Steam's window API refused (window closed or call missing): nothing to do */ }
    };
    addEventListener('focus', relay);
    addEventListener('blur', relay);
    window.__seBrowserChatClicks = true;
  }
  const coreSrc = document.currentScript?.src ||
    [...document.scripts].find((script) => /\/core\/core\.js(?:[?#]|$)/.test(script.src))?.src;
  if (!coreSrc) return;

  /*
   * The theme's settings (client/shared/settings/settings.js): the option stylesheets and colour palette
   * the client sent this site, kept in its own localStorage "se-settings" and put in one
   * <style id="se-options"> before anything shows. The main window sends a change to its browser
   * view as it happens and answers a page that asks as it loads; the site's other views follow
   * through the storage event.
   */
  const SETTINGS_KEY = 'se-settings';
  const VERSION_KEY = 'se-theme-version'; // the theme build last seen on this site
  const LIVE_KEY = 'se-live-reload'; // set while dev/live-reload.json is on (startLiveReload)
  // A stored value, or null when storage can't be read
  const read = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null; // storage unreadable: as if nothing was kept
    }
  };
  const fresh = read(LIVE_KEY) === '1';
  const STAMP = Date.now().toString(36);
  /** The ?v= value for a build: its version, and this page load's stamp under live reload. */
  const tagOf = (version) => (version && fresh ? `${version}.${STAMP}` : version);
  // A theme file's address from core/ (file relative to this script), its build tagged on
  const versionedURL = (file, version) => {
    const url = new URL(file, coreSrc);
    if (version) url.searchParams.set('v', tagOf(version));
    return url.href;
  };
  const readSettings = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
      return saved && typeof saved === 'object' ? saved : {};
    } catch {
      return {};
    }
  };
  if (!window.__seWebSettings) {
    window.__seWebSettings = true;
    const OPTION_FILE = /^options\/[a-z-]+\/[a-z0-9-]+\.css$/;
    let version = read(VERSION_KEY);
    let current = null;
    const apply = (saved) => {
      const files = (Array.isArray(saved.web) ? saved.web : []).filter((file) => OPTION_FILE.test(file));
      // The colour palette's base tokens and custom font, each name and value checked
      const pairs = Object.entries(saved.vars && typeof saved.vars === 'object' ? saved.vars : {}).filter(([name, value]) =>
        /^--se-[a-z0-9-]+$/.test(name) &&
        (name === '--se-font'
          ? /^(?:"[\p{L}\p{M}\p{N}_\s.-]+"|[a-z-]+)(?:,\s*(?:"[\p{L}\p{M}\p{N}_\s.-]+"|[a-z-]+))*$/iu.test(value)
          : /^(?:#[0-9a-f]{6}|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+)\s*\))$/i.test(value)));
      const palette = pairs.length ? `:root:root{${pairs.map(([name, value]) => `${name}:${value}`).join(';')}}` : '';
      const imports = files.map((file) => `@import url("${versionedURL(`../${file}`, version)}");`);
      const css = [...imports, palette].join('\n');
      if (current?.textContent === css) return;
      const style = document.createElement('style');
      style.id = 'se-options';
      style.textContent = css;
      const old = current;
      current = style;
      if (!old) {
        (document.head ?? document.documentElement).append(style);
      } else if (!files.length) {
        old.replaceWith(style);
      } else {
        // The old look stays until the new one is in
        old.after(style);
        style.addEventListener('load', () => old.remove(), { once: true });
        style.addEventListener('error', () => old.remove(), { once: true });
      }
    };
    apply(readSettings());
    addEventListener('storage', (event) => {
      if (event.key === SETTINGS_KEY) apply(readSettings());
    });
    try {
      // The one registration (another may replace it): the client's other messages go on to the
      // page's scripts as an se-client-message event (web/shared/backdrop.js)
      window.SteamClient?.BrowserView?.RegisterForMessageFromParent?.((message, args) => {
        if (message !== 'SteamEnhanced.Settings') {
          window.dispatchEvent(new CustomEvent('se-client-message', { detail: { message, args } }));
          return;
        }
        let saved = null;
        try {
          saved = JSON.parse(args);
        } catch { /* a stored value that won't parse: the default stands */ }
        if (!saved || typeof saved !== 'object') return;
        try {
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(saved));
        } catch { /* storage refused (full or blocked): kept in memory only */ }
        apply(saved);
      });
      window.SteamClient?.BrowserView?.PostMessageToParent?.('SteamEnhanced.SettingsRequest', '');
    } catch { /* no message channel to the client here: the page keeps the settings it has */ }
  }

  /*
   * Debug mode (Theme settings › Developer), sent with the settings: the theme's errors on this
   * page, caught (window.__seWebNote: web/shared/site-loader.js, dom.js) or uncaught from its own
   * files, go to the client's list (client/shared/debug-report.js); Record, asked by the client,
   * records this page too (core/debug-record.js, loaded then). The page is named by its site and
   * kind only (a wishlist's address holds its owner's name).
   */
  if (!window.__seWebDebug) {
    window.__seWebDebug = true;
    const debugOn = () => readSettings().debug === true;
    const themeBase = new URL('../', coreSrc).href;
    const pageName = () => `${siteKey} ${location.pathname.split('/')[1] || 'front'}`;
    const toClient = (message, data) => {
      try {
        window.SteamClient?.BrowserView?.PostMessageToParent?.(message, data);
      } catch { /* no message channel to the client: nothing kept */ }
    };
    window.__seWebNote = (error, where = '') => {
      if (!debugOn()) return;
      console.warn('[Steam Enhanced]', where || 'caught', error);
      const stack = String(error?.stack || '').split('\n').slice(1, 4).map((line) => line.trim().replaceAll(themeBase, '')).join(' | ');
      toClient('SteamEnhanced.DebugError', JSON.stringify({ where: `${pageName()}${where ? `, ${where}` : ''}`, message: String(error?.message ?? error).slice(0, 300), stack }));
    };
    addEventListener('error', (event) => {
      if (String(event.filename || event.error?.stack || '').includes(themeBase)) window.__seWebNote(event.error || event.message, 'uncaught');
    });
    addEventListener('unhandledrejection', (event) => {
      if (String(event.reason?.stack || '').includes(themeBase)) window.__seWebNote(event.reason, 'unhandled promise');
    });
    addEventListener('se-client-message', (event) => {
      if (event.detail?.message !== 'SteamEnhanced.Record' || !debugOn()) return;
      const seconds = Math.min(Number(event.detail.args) || 0, 60);
      if (!seconds) return;
      const go = () => window.__seRecorder?.record(seconds, { where: pageName() }).then((text) => toClient('SteamEnhanced.RecordDone', text));
      if (window.__seRecorder) {
        go();
        return;
      }
      const script = document.createElement('script');
      script.src = versionedURL('debug-record.js', read(VERSION_KEY));
      script.addEventListener('load', go, { once: true });
      (document.head ?? document.documentElement).append(script);
    });
  }

  /*
   * Web pages › Sites (client/shared/settings/settings-schema.js): a Store or Community page whose
   * group is off (Front page, Game pages…: the site loader's `groups`, known once it has loaded),
   * or Support turned off, is left as Steam draws it, the theme out of the page
   * entirely but for options/web/restyle-off.css, which gives Steam's font back (core/font.css
   * reaches every web view). Decided as a page loads.
   */
  const SITE_KEYS = { __seStore: 'store', __seCommunity: 'community', __seHelp: 'help' };
  const siteKey = SITE_KEYS[site.global];
  const webValues = readSettings().values ?? {};
  const isOn = (key, choice) => !Array.isArray(webValues[key]) || webValues[key].includes(choice);
  // A copy kept before the client moved Themed sites to page groups (one choice per site)
  const legacySites = webValues['web-sites'];
  const leavePlain = () => {
    const plain = document.createElement('link');
    plain.rel = 'stylesheet';
    plain.href = new URL('../options/web/restyle-off.css', coreSrc).href;
    (document.head ?? document.documentElement).append(plain);
  };
  const groupKey = siteKey === 'store' || siteKey === 'community' ? `web-${siteKey}` : null;
  if ((Array.isArray(legacySites) && !legacySites.includes(siteKey)) || (!groupKey && !isOn('web-others', siteKey))) {
    leavePlain();
    return;
  }

  const { loader } = site;
  if (document.querySelector('[data-se-feature]')) return;

  // No flash of Steam's own look: until the site's loader has its first stylesheets and page
  // scripts in ([data-se-styled], set by the loader), the page shows only the theme's
  // background. Set here, synchronously, because everything after is async (skin.json, the
  // site loader and config, their stylesheets). If the loader never gets there, a CSS timer shows the
  // page anyway; visibility stays non-!important so that animation can win.
  const root = document.documentElement;
  if (!root.hasAttribute('data-se-styled') && !document.getElementById('se-guard')) {
    const guard = document.createElement('style');
    guard.id = 'se-guard';
    guard.textContent =
      'html:not([data-se-styled]){background:#171a20!important}' + // --se-bg (core/tokens.css)
      'html:not([data-se-styled]) body{visibility:hidden;animation:se-guard 0s 1.5s forwards}' +
      '@keyframes se-guard{to{visibility:visible}}';
    (document.head ?? root).append(guard);
  }
  const reveal = () => root.setAttribute('data-se-styled', '');

  const SITE_LOADER = '../web/shared/site-loader.js';

  // The site loader, then the site's config: classic scripts, downloaded together and run in
  // that order (async = false); the config hands itself to the loader, which then starts.
  const load = (version) => {
    const head = document.head ?? document.documentElement;
    const add = (file) =>
      new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = versionedURL(file, version);
        script.async = false;
        script.dataset.seFeature = 'loader';
        script.addEventListener('load', resolve, { once: true });
        script.addEventListener('error', reject, { once: true });
        head.append(script);
      });
    // The profiler, once armed on this site (Ctrl+Shift+P, dev/perf.js): first, so it times
    // everything the theme starts, as client/loader.js does in a client window
    if (read('se-perf') === '1') add('../dev/perf.js').catch(() => {});
    // The theme's words in the page's language (core/i18n.js) are in before any page script runs
    Promise.all([add('i18n.js'), add(SITE_LOADER), add(loader)])
      .then(() => window.__seI18n?.ready)
      .then(() => {
        const group = groupKey && window.__seWeb.groupOf(location.pathname);
        if (group && !isOn(groupKey, group)) {
          document.getElementById('se-guard')?.remove();
          leavePlain();
          reveal();
          return;
        }
        window.__seWeb.start(site.global);
      })
      .catch((error) => {
        console.error('[Steam Enhanced] site loader failed:', error);
        reveal();
      });
  };
  // Never from cache, and a fresh URL each time: a version bump leaves skin.json the same size,
  // and a size-based validator would answer "not modified" and hand back the old version.
  const readVersion = () => {
    const url = new URL('../skin.json', coreSrc);
    url.searchParams.set('t', String(Date.now()));
    return fetch(url, { cache: 'no-store' })
      .then((response) => response.json())
      .then((skin) => skin.version ?? null);
  };

  /* ---------- Live reload (development) ---------- */

  const LIVE_MS = 2000;
  const STALE_MAX_MS = 3000;
  let current = null;

  // The old build's copies stay until every new stylesheet has loaded (or STALE_MAX_MS passes).
  // The site loader's sheets are <style>s of @imports, marked [data-se-loaded] once all are in
  // (web/shared/site-loader.js).
  const dropWhenReady = (stale, started = performance.now()) => {
    const fresh = [...document.querySelectorAll('[data-se-sheets]')];
    if ((fresh.length && fresh.every((sheet) => sheet.hasAttribute('data-se-loaded'))) || performance.now() - started > STALE_MAX_MS) {
      stale.forEach((sheet) => sheet.remove());
    } else {
      setTimeout(() => dropWhenReady(stale, started), 100);
    }
  };

  // Badge: bottom-left, shows the running build; flashes on each swap. Shadow DOM, so no page
  // or theme style reaches it.
  let badge = null;
  const showBadge = () => {
    const host = document.createElement('div');
    host.id = 'se-live-reload';
    host.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483000;pointer-events:none';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML =
      '<style>' +
      'span{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;' +
      'background:rgba(16,18,23,.82);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1);color:#98a2ad;' +
      'font:700 11px/1 var(--se-font,"SN Pro","Motiva Sans",Arial,sans-serif);font-variant-numeric:tabular-nums;' +
      'transition:color .3s,box-shadow .3s}' +
      'span::before{content:"";width:6px;height:6px;border-radius:50%;background:#90ba3c}' +
      'span.flash{color:#fff;box-shadow:inset 0 0 0 1px #7cc4ff,0 0 0 3px rgba(124,196,255,.3)}' +
      '</style><span></span>';
    badge = shadow.querySelector('span');
    badge.textContent = `Live ${current ?? ''}`.trim();
    (document.body ?? root).append(host);
  };
  const flashBadge = (version) => {
    if (!badge) return;
    badge.textContent = `Live ${version}`;
    badge.classList.add('flash');
    setTimeout(() => badge.classList.remove('flash'), 1500);
  };

  const swap = (version) => {
    current = version;
    flashBadge(version);
    const stale = [...document.querySelectorAll('[data-se-sheets]')].map((sheet) => {
      const copy = sheet.cloneNode(true); // its imports come from the cache
      for (const name of ['data-se-feature', 'data-se-sheets', 'data-se-loaded', 'blocking']) copy.removeAttribute(name);
      copy.dataset.seStale = '';
      sheet.before(copy);
      return copy;
    });
    // destroy() drops the page classes the copies are scoped to; they come back until the new
    // loader sets its own
    const classes = [...root.classList].filter((name) => name.startsWith('se-'));
    try {
      window[site.global]?.destroy();
    } catch (error) {
      console.error('[Steam Enhanced] live reload: destroy failed', error);
    }
    if (classes.length) root.classList.add(...classes);
    document.querySelectorAll('script[data-se-feature="loader"]').forEach((script) => script.remove());
    load(version);
    dropWhenReady(stale);
    console.info(`[Steam Enhanced] now running ${version}`);
  };

  const poll = async () => {
    if (document.visibilityState === 'visible') {
      try {
        const version = await readVersion();
        if (version && current && version !== current) swap(version);
      } catch { /* skin.json unreadable this time: the next poll tries again */ }
    }
    setTimeout(poll, LIVE_MS);
  };

  const startLiveReload = () =>
    fetch(new URL(`../dev/live-reload.json?t=${Date.now()}`, coreSrc), { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((config) => {
        try {
          if (config?.enabled) localStorage.setItem(LIVE_KEY, '1');
          else localStorage.removeItem(LIVE_KEY);
        } catch { /* storage refused (full or blocked): kept in memory only */ }
        if (!config?.enabled) return;
        if (document.body) showBadge();
        else addEventListener('DOMContentLoaded', showBadge, { once: true });
        setTimeout(poll, LIVE_MS);
      })
      .catch(() => {});

  /*
   * The build to load: the version last seen on this site, so the page doesn't wait on a
   * skin.json round trip. skin.json is still read on every load; if it names another version
   * (the theme was updated), that build swaps in once the first one has started, as live reload
   * does. On a first visit, with no version seen yet, the load waits for skin.json.
   */
  let seen = read(VERSION_KEY);
  const remember = (version) => {
    try {
      if (version) localStorage.setItem(VERSION_KEY, version);
    } catch { /* storage refused (full or blocked): kept in memory only */ }
  };
  // The first build's loader has run start() (its site global exists), or 5 s have passed
  const started = (since = performance.now()) =>
    new Promise((resolve) => {
      const check = () =>
        window[site.global] || performance.now() - since > 5000 ? resolve() : setTimeout(check, 50);
      check();
    });

  if (seen) {
    current = seen;
    load(seen);
  }
  readVersion()
    .then(
      (version) => {
        remember(version);
        if (!seen) {
          current = version;
          load(version);
        } else if (version && version !== seen) {
          started().then(() => swap(version));
        }
      },
      () => {
        if (!seen) load(null);
      }
    )
    .finally(startLiveReload);
})();

/*
 * Dev hotkeys, theming and performance aids: Ctrl+Shift+<key> loads a dev/ script on its first
 * press, so each costs nothing until then. One listener for all; a key whose `ready` fails
 * passes through to Steam untouched. Every key runs only while dev/live-reload.json says
 * {"enabled": true} (dev/ is excluded from git, so never in a released build), read at each press.
 * That read ends after the key event, so the last answer (localStorage "se-live-reload") says
 * whether the press is kept from the page: in a released build it never is.
 */
(() => {
  if (window.__seDevHotkeys) return;
  // Client windows (client/loader.js's onWeb: steamloopback.host or its about:blank popups; its
  // __seClient isn't set yet, it loads after this file) and the sites the web boot above themes
  // (its SITES): any other page in the in-app browser could arm the storage keys below
  const onWeb = /^https?:$/.test(location.protocol) && location.hostname !== 'steamloopback.host';
  if (onWeb && !/^(?:(?:store|help)\.steampowered\.com|steamcommunity\.com)$/.test(location.hostname)) return;
  window.__seDevHotkeys = true;
  const coreSrc = document.currentScript?.src ||
    [...document.scripts].find((script) => /\/core\/core\.js(?:[?#]|$)/.test(script.src))?.src;
  // A dev/ script, fresh from disk unless `cached` (perf.js: the loader loads it plain too)
  const load = (file, cached = false) => {
    const script = document.createElement('script');
    const url = new URL(`../dev/${file}`, coreSrc);
    if (!cached) url.searchParams.set('v', String(Date.now()));
    script.src = url.href;
    script.async = false; // in call order: a split tool's parts rely on it
    (document.head ?? document.documentElement).append(script);
  };
  const loadInspector = () => {
    if (coreSrc) ['inspector-rules.js', 'inspector-report.js', 'inspector-probes.js', 'inspector.js'].forEach((file) => load(file));
    else console.warn('[Steam Enhanced] Element picker: theme folder not found from this window.');
  };
  const inClient = () => Boolean(window.__seClient && coreSrc);
  const stored = (key) => {
    try {
      return localStorage.getItem(key) === '1';
    } catch {
      return false; // storage unreadable: off
    }
  };
  const DEV_KEY = 'se-live-reload'; // the web boot's LIVE_KEY above, on web pages
  // fn once dev/live-reload.json, read at each press, says {"enabled": true}; the answer is kept
  const whenDev = (fn) => {
    if (!coreSrc) return;
    fetch(new URL(`../dev/live-reload.json?t=${Date.now()}`, coreSrc), { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
      .then((config) => {
        try {
          if (config?.enabled) localStorage.setItem(DEV_KEY, '1');
          else localStorage.removeItem(DEV_KEY);
        } catch { /* storage refused (full or blocked): the press reaches the page too */ }
        if (config?.enabled) fn();
      });
  };

  // event.code → { open: a way in without dev/live-reload.json on, alt: Alt allowed, ready:
  // client-only gate, run }
  const HOTKEYS = new Map([
    // Element picker (inspector.js): any Steam window or web page; later presses toggle it
    ['KeyE', { run: () => (window.__seInspector ? window.__seInspector.toggle() : loadInspector()) }],
    // Startup preview (startup-preview.js): draws the startup window's screens; runs client/startup/
    ['KeyL', { ready: inClient, run: () => load('startup-preview.js') }],
    // Dialog launcher (dialog-launcher.js): opens Steam's own dialogs; later presses toggle it
    [
      'KeyD',
      {
        ready: inClient,
        run: () => (window.__seDialogLauncher ? window.__seDialogLauncher.toggle() : load('dialog-launcher.js')),
      },
    ],
    // Toast preview (toast-preview.js): fires Steam's test toasts; later presses toggle it
    [
      'KeyT',
      {
        ready: inClient,
        run: () => (window.__seToastPreview ? window.__seToastPreview.toggle() : load('toast-preview.js')),
      },
    ],
    // Key trace (key-trace.js): which window gets the keys; a later press closes it
    ['KeyK', { ready: inClient, run: () => load('key-trace.js') }],
    // Profiler (perf.js): arms it in every client window, or on a web page its site (localStorage
    // "se-perf"; client/loader.js, or the web boot above, then loads it before the theme's
    // scripts) and opens its panel here. Already loaded or armed, it opens in any build: its panel's
    // Disarm is the way out
    [
      'KeyP',
      {
        open: () => Boolean(window.__sePerf) || stored('se-perf'),
        run: () => {
          if (window.__sePerf) return window.__sePerf.toggle();
          if (!coreSrc) return;
          try {
            localStorage.setItem('se-perf', '1');
          } catch { /* storage refused (full or blocked): kept in memory only */ }
          load('perf.js', true);
        },
      },
    ],
    // Dev reload (client/loader.js devReload): stylesheets, with Alt scripts too, in every client
    // window
    [
      'KeyU',
      {
        alt: true,
        ready: () => Boolean(window.__seClient?.devReload && coreSrc),
        run: (event) => window.__seClient.devReload(event.altKey),
      },
    ],
    // Reload one file (client/loader.js devPick): a list of this window's files, this window only.
    // Later presses close it
    [
      'KeyY',
      {
        ready: () => Boolean(window.__seClient?.devPick && coreSrc),
        run: () => window.__seClient.devPick(),
      },
    ],
  ]);

  // The profiler's Store visits (dev/perf.js) scroll the page in the main window's browser view,
  // which runs apart from the client: down a page at a time and back. Only while
  // dev/live-reload.json is on
  if (onWeb) {
    addEventListener('se-client-message', async (event) => {
      if (event.detail?.message !== 'SteamEnhanced.PerfScroll' || !stored(DEV_KEY)) return;
      let ask = null;
      try {
        ask = JSON.parse(event.detail.args);
      } catch { /* not JSON: not the profiler's */ }
      const steps = Math.min(Number(ask?.steps) || 0, 20);
      const gap = Math.min(Number(ask?.gap) || 400, 2000);
      const box = document.scrollingElement;
      const pause = () => new Promise((resolve) => setTimeout(resolve, gap));
      for (const sign of [1, -1]) {
        for (let i = 0; i < steps; i++) {
          box.scrollBy({ top: sign * Math.round(innerHeight * 0.9), behavior: 'instant' });
          await pause();
        }
      }
    });
  }

  addEventListener(
    'keydown',
    (event) => {
      const hotkey = HOTKEYS.get(event.code);
      if (!hotkey || !event.ctrlKey || !event.shiftKey || event.metaKey || (event.altKey && !hotkey.alt)) return;
      if (hotkey.ready && !hotkey.ready()) return;
      const gated = !hotkey.open?.();
      if (!gated || stored(DEV_KEY)) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (gated) whenDev(() => hotkey.run(event));
      else hotkey.run(event);
    },
    true
  );
  // The picker's "Catch next dialog" wait survives a reload to catch dialogs a page shows while
  // it loads: armed in this tab, load it at once
  try {
    if (sessionStorage.getItem('se-inspector-catch') === '1') loadInspector();
  } catch { /* storage blocked: no armed catch to resume */ }
})();
