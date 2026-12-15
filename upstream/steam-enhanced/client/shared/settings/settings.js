/*
 * The theme's settings (SE.settings), part 3 of 3 (listed just before it: settings-palette.js,
 * the palette; settings-schema.js, what each setting offers): where the choice is kept, and how
 * a change reaches every window and web page at once.
 *
 * Kept in localStorage "se-settings", which every client window shares:
 *   values   each setting not at its default, by key
 *   client   the option stylesheets (options/) those values switch on in client windows
 *   web      the same for Store, Community and Support pages
 *   vars     the colour palette's base tokens ({ '--se-bg': '#…' }), when not the default
 *   hide     selectors whose matches go in client windows: a multi setting's choices that are
 *            off, through its `hide`
 * client/loader.js puts `client` and `vars` in each window's <style id="se-options"> before
 * its first paint (__seClient.applyOptions) and this file re-applies them on a change, in its own
 * window directly and in the others through the storage event. Web pages keep their own copy
 * (core/core.js): the main window sends it to its browser view on every change, and to a page
 * that asks as it loads.
 *
 * The first run takes over the choices Millennium kept for the theme's old skin.json Conditions
 * (main window, Millennium's backend through client/shared/plugin-rpc.js).
 * The settings window (client/settings/theme/) draws `schema`.
 */
((SE) => {
  window.__seSettingsStore?.destroy();
  const { run } = SE;

  const KEY = 'se-settings';
  const HEX = /^#[0-9a-f]{6}$/i;
  const MAIN = Boolean(window.__seClient?.groups?.has('main'));
  const SEND = 'SteamEnhanced.Settings'; // the client → a page (core/core.js)
  const ASK = 'SteamEnhanced.SettingsRequest'; // a page → the client, as it loads

  // The colour palette and its presets (client/shared/settings/settings-palette.js)
  const parts = window.__seSettingsPaletteParts || {};
  const { PALETTE_TOKENS, PRESETS, READ_ON, fillPalette, presetOf } = parts;
  if (!PRESETS) return;

  // Every setting and its choices (client/shared/settings/settings-schema.js)
  const schemaParts = window.__seSettingsSchemaParts || {};
  const { SCHEMA } = schemaParts;
  if (!SCHEMA) return;

  const TABS = [...new Set(SCHEMA.map((item) => item.tab))];
  const byKey = new Map(SCHEMA.map((item) => [item.key, item]));

  const valid = (item, value) => {
    if (item.type === 'multi') return Array.isArray(value) && value.every((v) => item.values.some((choice) => choice.v === v));
    // A kept string with no choices, e.g. an id
    if (item.type === 'text') return typeof value === 'string' && value.length <= 200;
    return item.values.some((choice) => choice.v === value);
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // A multi setting's choices on, in the schema's order
  const ordered = (item, value) => item.values.map((c) => c.v).filter((v) => value.includes(v));

  // What's kept, parsed once and kept until a write here or another window's (the storage
  // event): every get() reads it. Read-only: callers that change values take current()'s copy
  let cached = null;
  const read = () => {
    if (cached) return cached;
    const saved = run(() => JSON.parse(localStorage.getItem(KEY)));
    return (cached = fromBand(fromRail(fromEntrance(fromSites(saved && typeof saved === 'object' ? saved : {})))));
  };

  // Themed sites was one choice per site ('web-sites': store, community, help, checkout): a site
  // left off becomes its page groups all off. Kept as such from the next write.
  const WEB_KEYS = ['web-store', 'web-community', 'web-others'];
  function fromSites(saved) {
    // Checkout was one of the other sites until Millennium kept scripts, and so settings, off it
    const others = saved.values?.['web-others'];
    if (Array.isArray(others) && others.includes('checkout')) {
      return fromSites({ ...saved, values: { ...saved.values, 'web-others': others.filter((site) => site !== 'checkout') } });
    }
    const sites = saved.values?.['web-sites'];
    if (!Array.isArray(sites)) return saved;
    const values = { ...saved.values };
    delete values['web-sites'];
    if (!sites.includes('store')) values['web-store'] = [];
    if (!sites.includes('community')) values['web-community'] = [];
    if (!sites.includes('help')) values['web-others'] = [];
    return { ...saved, values };
  }

  // Startup was three choices (entrance, startup-background, background-motion): the style nearest
  const styleOf = (entrance, background) =>
    background === 'steam' ? 'steam' : background === 'plain' || entrance === 'fade' || entrance === 'none' ? 'quiet' : 'sparks';
  function fromEntrance(saved) {
    const { entrance, 'startup-background': background, 'background-motion': motion, ...values } = saved.values || {};
    if (!entrance && !background && !motion) return saved;
    return { ...saved, values: { startup: styleOf(entrance, background), ...values } };
  }

  // Rail buttons kept before Home and Friends joined them names neither, which isn't both off: they
  // are on until the next write, which pack() marks
  function fromRail(saved) {
    const on = saved.values?.['rail-buttons'];
    if (saved.rail || !Array.isArray(on) || on.includes('home') || on.includes('friends')) return saved;
    return { ...saved, values: { ...saved.values, 'rail-buttons': [...on, 'home', 'friends'] } };
  }

  // Game page sections kept before a part joined them names none of its group: they are on until the
  // next write, which pack() marks (band: the cover, info card and How Long To Beat; news: News; extras:
  // Additional content and Controller; summary: the Post-Game Summary and review prompt; notice: Steam's
  // notes, a non-Steam game's)
  const JOINED = [['band', ['cover', 'info', 'hltb']], ['news', ['news']], ['extras', ['additionalcontent', 'controller']], ['summary', ['reviewask']], ['notice', ['notice']]];
  function fromBand(saved) {
    let on = saved.values?.['game-sections'];
    if (!Array.isArray(on)) return saved;
    for (const [mark, parts] of JOINED) {
      if (!saved[mark] && !parts.some((part) => on.includes(part))) on = [...parts, ...on];
    }
    return on === saved.values['game-sections'] ? saved : { ...saved, values: { ...saved.values, 'game-sections': on } };
  }

  const get = (key) => {
    const item = byKey.get(key);
    if (!item) return undefined;
    const value = read().values?.[key];
    if (!valid(item, value)) return item.type === 'multi' ? [...item.def] : item.def;
    return item.type === 'multi' ? ordered(item, value) : value;
  };

  // Whether a setting applies with the others as set (its requires)
  const applies = (item) =>
    (item.requires || []).every(([key, value]) => {
      const now = get(key);
      return Array.isArray(now) ? now.includes(value) : now === value;
    });

  // The palette's colours: the preset's, or Custom's (kept, else the last preset's copy)
  const paletteColors = (values) =>
    values.palette === 'custom' ? fillPalette(values['palette-custom']) : { ...presetOf(values.palette).colors };

  // A user-typed font list turned into a safe CSS font-family stack (empty if nothing valid)
  const GENERIC_FONTS = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded']);
  // (the letters a name may hold: core/core.js and client/loader.js check the same ones)
  const customFontValue = (raw) => {
    if (typeof raw !== 'string') return '';
    const faces = raw.split(',').map((part) => part.trim().replace(/^[\x27\x22]+|[\x27\x22]+$/g, '').trim()).filter((name) => /^[\p{L}\p{M}\p{N}_\s.-]+$/u.test(name));
    if (!faces.length) return '';
    const quoted = faces.map((name) => (GENERIC_FONTS.has(name.toLowerCase()) ? name.toLowerCase() : `"${name}"`));
    return `${quoted.join(', ')}, "SN Pro", "Motiva Sans", Arial, sans-serif`;
  };

  // What's kept: the values not at their default, the stylesheets the chosen values switch on
  // (a default's too: Menu windows defaults to Solid off Windows) and the palette's tokens (none
  // for Enhanced: tokens.css holds it)
  const pack = (values) => {
    const kept = {};
    const client = [];
    const web = [];
    // A multi setting with `hide` (a selector, % for the choice; or a selector per choice): the
    // choices off go, in client windows
    const hide = [];
    for (const item of SCHEMA) {
      let value = values[item.key];
      if (!valid(item, value) || same(value, item.def)) value = item.def;
      else kept[item.key] = value;
      if (item.type === 'multi' && item.hide && kept[item.key]) {
        for (const choice of item.values) {
          if (kept[item.key].includes(choice.v)) continue;
          const selector = typeof item.hide === 'string' ? item.hide.replace('%', choice.v) : item.hide[choice.v];
          if (selector) hide.push(selector);
        }
      }
      const file = item.values.find((choice) => choice.v === value)?.file;
      if (!file) continue;
      if (item.scope !== 'web') client.push(file);
      if (item.scope === 'web' || item.scope === 'both') web.push(file);
    }
    // Custom colours stay kept while a preset is on, so Custom comes back as it was left
    if (values['palette-custom'] && typeof values['palette-custom'] === 'object') {
      kept['palette-custom'] = fillPalette(values['palette-custom']);
    }
    let vars = null;
    if (kept.palette) {
      const colors = paletteColors(kept);
      vars = Object.fromEntries(PALETTE_TOKENS.map(({ key, token }) => [token, colors[key]]));
    }
    if (kept.font === 'custom') {
      const font = customFontValue(kept['font-custom']);
      if (font) vars = { ...(vars || {}), '--se-font': font };
    }
    return { values: kept, client, web, vars, hide, rail: 1, band: 1, news: 1, extras: 1, summary: 1, notice: 1 }; // see fromRail, fromBand
  };

  const listeners = new Set();
  let destroyed = false;

  // Rarity tiers: SE.rarity (core/runtime-art.js) gives no tier while the setting is off
  const syncTiers = () => run(() => SE.rarity.setTiers(get('rarity-tiers') !== 'off'));
  syncTiers();

  // A change, this window's own or another's: its look, then whoever listens, then the web
  function changed() {
    run(() => window.__seClient?.applyOptions?.());
    syncTiers();
    for (const fn of listeners) run(fn);
    if (MAIN) toPages(SEND, forWeb());
  }

  // unasked: only the defaults' stylesheets, kept before Millennium answered migrate() (below); the
  // next write, a user's change included, drops the mark
  const write = (values, unasked = false) => {
    run(() => localStorage.setItem(KEY, JSON.stringify({ ...pack(values), ...(unasked ? { unasked } : null) })));
    cached = null;
    changed();
  };

  // A copy of the values: callers may change it
  const current = () => ({ ...(read().values || {}) });

  const set = (key, value) => {
    const item = byKey.get(key);
    if (!item || !valid(item, value)) return;
    const next = item.type === 'multi' ? ordered(item, value) : value;
    if (same(get(key), next)) return;
    write({ ...current(), [key]: next });
  };

  // The settings not at their default (only those are kept)
  const changedKeys = () => Object.keys(current()).filter((key) => byKey.has(key));

  // The settings in `keys` back to their defaults, in one change. Custom colours stay kept, off
  const reset = (keys) => {
    const values = current();
    const gone = changedKeys().filter((key) => keys.includes(key));
    if (!gone.length) return;
    for (const key of gone) delete values[key];
    write(values);
  };

  // The palette in use, by token key ({ bg: '#…', … })
  const palette = () => paletteColors(current());

  // Custom colours, kept or none yet
  const customColors = () => {
    const kept = current()['palette-custom'];
    return kept && typeof kept === 'object' ? fillPalette(kept) : null;
  };

  // Custom from `colors` (partial: the rest from the palette in use), switched on
  const setCustom = (colors = {}) => {
    const values = current();
    const base = paletteColors(values);
    write({ ...values, palette: 'custom', 'palette-custom': fillPalette({ ...base, ...colors }, base) });
  };

  const onStorage = (event) => {
    if (event.key !== KEY && event.key !== null) return; // null: storage cleared
    cached = null;
    changed();
  };
  addEventListener('storage', onStorage);

  /* ---------- Web pages (main window) ---------- */

  // What a page keeps: its stylesheets, the palette, and whether the theme restyles it at all
  const forWeb = () => {
    const saved = read();
    return JSON.stringify({
      values: Object.fromEntries(WEB_KEYS.filter((key) => Array.isArray(saved.values?.[key])).map((key) => [key, saved.values[key]])),
      web: Array.isArray(saved.web) ? saved.web : [],
      vars: saved.vars || null,
      // Debug mode reaches the page too (core/core.js): its errors and Record
      debug: get('debug-mode') === 'on',
    });
  };

  const managers = () =>
    [...SE.owners()]
      .map((owner) => run(() => owner.MainWindowBrowserManager))
      .filter((manager) => typeof manager?.m_browser?.PostMessage === 'function');
  const browsers = () => managers().map((manager) => manager.m_browser);
  // The sites core/core.js themes (its SITES): any other page in the view is never heard
  const THEMED_PAGE = /^https:\/\/(?:(?:store|help)\.steampowered\.com|steamcommunity\.com)(?:\/|$)/i;

  // Pages ask as they load: each browser view gets one listener, added once it exists, which also
  // hands other features' messages on (SE.settings.pages.on)
  const asking = new Map();
  const pageListeners = new Map(); // message → Set of fn(args)
  let browserWatch = null;
  const listen = () => {
    for (const manager of managers()) {
      const browser = manager.m_browser;
      if (asking.has(browser) || typeof browser.on !== 'function') continue;
      const listener = (message, args, requestingURL) => {
        // As the Friends dock's flyouts check it (client/friends/dock/flyouts.js)
        const source = requestingURL || manager.m_URL || manager.m_URLRequested || '';
        if (!THEMED_PAGE.test(source)) return;
        if (message === ASK) run(() => browser.PostMessage(SEND, forWeb()));
        for (const fn of pageListeners.get(message) || []) run(() => fn(args));
      };
      run(() => browser.on('message', listener));
      asking.set(browser, listener);
    }
    if (asking.size) {
      browserWatch?.disconnect();
      browserWatch = null;
    }
  };

  /** A message to the page in the main window's browser view (core/core.js and web/ listen). */
  function toPages(message, data) {
    listen();
    for (const browser of browsers()) run(() => browser.PostMessage(message, data));
  }

  /* ---------- First run: Millennium's old Conditions (main window) ---------- */

  const OLD_ENTRANCE_KEY = 'se-entrance'; // a separate entrance choice in localStorage, also taken over

  // Millennium's config, wherever its answer keeps it: the theme's Conditions are the object
  // naming "Window entrance", its colours the one naming --se-color-accent
  const findOld = (root) => {
    const found = {};
    const queue = [[root, 0]];
    while (queue.length) {
      const [node, depth] = queue.shift();
      if (!node || typeof node !== 'object' || depth > 6) continue;
      if (typeof node['Window entrance'] === 'string') found.conditions ||= node;
      if (typeof node['--se-color-accent'] === 'string') found.accent ||= node['--se-color-accent'];
      for (const value of Object.values(node)) queue.push([value, depth + 1]);
    }
    return found.conditions || found.accent ? found : null;
  };

  const parse = (value) => {
    let out = value;
    for (let i = 0; i < 2 && typeof out === 'string'; i++) out = run(() => JSON.parse(out)) ?? null;
    return out;
  };

  let rpcWait = null;
  const rpcReady = () =>
    window.__sePluginRpc
      ? Promise.resolve(window.__sePluginRpc)
      : new Promise((resolve) => {
        const done = () => {
          clearTimeout(rpcWait?.timer);
          removeEventListener('se-plugin-rpc-ready', done);
          rpcWait = null;
          resolve(window.__sePluginRpc || null);
        };
        rpcWait = { done, timer: setTimeout(done, 5000) };
        addEventListener('se-plugin-rpc-ready', done);
      });

  // Settings are kept: a user's, or a migration's that Millennium answered
  const settled = () => run(() => localStorage.getItem(KEY)) != null && !read().unasked;

  // Written only once Millennium answered (an answer without the old Conditions has nothing to
  // take over): no RPC or both calls failing take nothing over, so the next start tries again
  async function migrate() {
    if (settled()) {
      run(() => localStorage.removeItem(OLD_ENTRANCE_KEY));
      return;
    }
    const values = {};
    let answered = false;
    const rpc = await rpcReady();
    for (const method of rpc ? ['Core_GetStartConfig', 'Core_GetBackendConfig'] : []) {
      const reply = await rpc.call('core', method, []).then((value) => ({ value }), () => null);
      if (!reply) continue;
      answered = true;
      const old = findOld(parse(reply.value));
      if (!old) continue;
      for (const item of SCHEMA) {
        const choice = item.from && item.values.find((c) => c.from === old.conditions?.[item.from]);
        if (choice) values[item.key] = choice.v;
      }
      const was = (name) => String(old.conditions?.[name] || '').toLowerCase();
      values.startup = styleOf(was('Window entrance'), was('Startup background'));
      // "Web pages: Steam's own" was every site; the sites' pages all off
      if (old.conditions?.['Web pages'] === "Steam's own") for (const key of WEB_KEYS) values[key] = [];
      // A changed accent: Custom, the theme's own colours with it
      if (HEX.test(old.accent || '') && old.accent.toLowerCase() !== PRESETS[0].colors.accent) {
        values.palette = 'custom';
        values['palette-custom'] = fillPalette({ ...PRESETS[0].colors, accent: old.accent });
      }
      break;
    }
    if (!answered || destroyed || settled()) return;
    const entrance = run(() => localStorage.getItem(OLD_ENTRANCE_KEY));
    if (entrance && (values.startup || 'sparks') === 'sparks') values.startup = styleOf(entrance);
    write(values);
    // The loader's old copy goes only once it is kept here
    if (run(() => localStorage.getItem(KEY)) != null) run(() => localStorage.removeItem(OLD_ENTRANCE_KEY));
  }

  if (MAIN) {
    listen();
    // The browser view appears once Steam has built the main window: look again as it changes
    if (!asking.size) browserWatch = SE.watch(listen, { throttle: 1000 });
    // What's kept follows the schema and this machine: a choice's selector or stylesheet
    // changed, a Steam class rehashed, a value the schema dropped (client/loader.js reads what's
    // kept as it is), or a default's stylesheet never kept (a first start) is packed again at once instead of on the next change; a first start's marked unasked,
    // so migrate() still takes the old settings over
    const saved = read();
    const packed = pack(saved.values || {});
    const keptKeys = Object.keys(run(() => JSON.parse(localStorage.getItem(KEY)))?.values || {});
    const stale = !same(keptKeys.sort(), Object.keys(packed.values).sort()) || ['hide', 'client', 'web'].some((part) => JSON.stringify(saved[part] || []) !== JSON.stringify(packed[part]));
    if (stale) write(saved.values || {}, !settled());
    migrate();
  }

  SE.settings = {
    schema: SCHEMA,
    tabs: TABS,
    presets: PRESETS,
    paletteTokens: PALETTE_TOKENS,
    readOn: READ_ON,
    get,
    set,
    applies,
    changedKeys,
    reset,
    palette,
    customColors,
    setCustom,
    /** Calls fn after every change, from any window; returns the unsubscribe. */
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** The main window's browser view: `send(message, data)`; `on(message, fn(args))` → unsubscribe. */
    pages: {
      send: toPages,
      on(message, fn) {
        if (!pageListeners.has(message)) pageListeners.set(message, new Set());
        pageListeners.get(message).add(fn);
        return () => pageListeners.get(message)?.delete(fn);
      },
    },
  };

  window.__seSettingsStore = {
    destroy() {
      destroyed = true;
      removeEventListener('storage', onStorage);
      browserWatch?.disconnect();
      rpcWait?.done();
      for (const [browser, listener] of asking) run(() => browser.off?.('message', listener));
      asking.clear();
      pageListeners.clear();
      listeners.clear();
      delete SE.settings;
      delete window.__seSettingsStore;
    },
  };
})(window.__se);
