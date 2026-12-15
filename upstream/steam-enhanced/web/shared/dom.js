/*
 * Web runtime shared by every Store, Community and Support feature: published as web.dom, and
 * web/shared/site-loader.js passes it to each page's init as `dom`.
 *
 *  - One MutationObserver for the whole page. Features subscribe with observe(); each
 *    subscriber is run at most once per frame with the records that concern it. Changes inside
 *    the theme's own elements ([data-se-own]) never wake anyone.
 *  - Small DOM helpers that write only on change, so rescans never feed the observer.
 *  - scope(): a feature's listeners, timers, marks, moves, added nodes and undo steps, released
 *    by one destroy().
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const OWN = 'data-se-own';

  /* ---------- DOM helpers ---------- */

  /** Set an attribute only if it differs. */
  const mark = (node, name, value = '') => {
    if (node && node.getAttribute(name) !== value) node.setAttribute(name, value);
  };

  const unmark = (node, name) => {
    if (node?.hasAttribute(name)) node.removeAttribute(name);
  };

  const setText = (node, text) => {
    if (node.textContent !== text) node.textContent = text;
  };

  // An address as a CSS url(), quoted and escaped: a fetched address can hold a quote
  const cssURL = (url) => `url(${JSON.stringify(String(url))})`;

  const setVar = (node, name, value) => {
    if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
  };

  /**
   * Move a sliding tab pill onto a tab. The width snaps to the new tab; the motion is a
   * transform (translate, plus scaleX from the old width), so the slide never runs through
   * layout. The CSS reads --x, --y, --w and --sx.
   */
  const pillBoxes = new WeakMap();
  const slidePill = (pill, { x, y = 0, w }) => {
    const from = pillBoxes.get(pill);
    pillBoxes.set(pill, { x, y, w });
    setVar(pill, '--w', `${w}px`);
    if (!from || !from.w || !w) {
      setVar(pill, '--x', `${x}px`);
      setVar(pill, '--y', `${y}px`);
      setVar(pill, '--sx', '1');
      return;
    }
    if (from.x === x && from.y === y && from.w === w) return;
    // Start from the old box with no transition, then let the transform ease to the new one
    pill.style.transition = 'none';
    setVar(pill, '--x', `${from.x}px`);
    setVar(pill, '--y', `${from.y}px`);
    setVar(pill, '--sx', String(from.w / w));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      pill.style.removeProperty('transition');
      const now = pillBoxes.get(pill);
      setVar(pill, '--x', `${now.x}px`);
      setVar(pill, '--y', `${now.y}px`);
      setVar(pill, '--sx', '1');
    }));
  };

  const squash = (text) => (text ?? '').replace(/\s+/g, ' ').trim();

  /**
   * Create a theme-owned element. props: class, text, any aria-* / data-* / role attribute, or a
   * DOM property (type, href, hidden...). Every element made here carries [data-se-own].
   */
  const el = (tag, props = {}, children = []) => {
    const node = document.createElement(tag);
    node.setAttribute(OWN, '');
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'role' || key.startsWith('aria-') || key.startsWith('data-')) node.setAttribute(key, value === true ? '' : value);
      else node[key] = value;
    }
    for (const child of [].concat(children)) if (child) node.append(child);
    return node;
  };

  const isOwn = (node) => {
    const element = node?.nodeType === 1 ? node : node?.parentElement;
    return Boolean(element?.closest(`[${OWN}]`));
  };

  /** Resolves once the document is parsed (scripts run as soon as they download). */
  const ready = () =>
    document.readyState === 'loading'
      ? new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }))
      : Promise.resolve();

  /** Copy text to the clipboard: the async API, else a selected textarea. Resolves true once copied. */
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch { /* the clipboard refused: the caller says so */ }
    const field = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    field.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.append(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch { /* the clipboard refused: the caller says so */ }
    field.remove();
    return copied;
  };

  const COPIED_MS = 1600;
  /** The one copy button (.se-copy, web/shared/copy.css): copies `text`, then shows a tick a moment. */
  const copyButton = ({ text, label }) => {
    const button = el('button', { class: 'se-copy', type: 'button', title: label, 'aria-label': label });
    let timer = 0;
    button.addEventListener('click', async (event) => {
      event.stopPropagation(); // a holder may pass its own clicks on to it
      if (!(await copy(text)) || !button.isConnected) return;
      clearTimeout(timer);
      button.setAttribute('data-copied', '');
      timer = setTimeout(() => button.removeAttribute('data-copied'), COPIED_MS);
    });
    return button;
  };

  /* ---------- Price chip ---------- */

  const PERCENT = /^-?\d+%$/;
  const PRICE_PARTS = ['data-se-price', 'data-se-price-pct', 'data-se-price-bundle', 'data-se-price-amounts', 'data-se-price-was', 'data-se-price-now'];
  const ownText = (node) =>
    [...node.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE).map((child) => child.textContent).join('').trim();

  /**
   * Tag a price widget for the shared chip (shared/ui.css). React widgets (hashed insides) get
   * their parts tagged by shape: the discount badge (its text is "-23%"; a bundle's extra
   * "-10%" nests inside it), then the amounts (was over now, or now alone). Classic
   * .discount_block widgets have stable classes and only need the root tag.
   */
  const tagPrice = (price) => {
    if (!price) return;
    mark(price, 'data-se-price');
    if (price.classList.contains('discount_block')) return;
    const children = [...price.children];
    const pct = children.find((child) => PERCENT.test(ownText(child)) || PERCENT.test(child.textContent.trim()));
    if (pct) {
      mark(pct, 'data-se-price-pct');
      for (const inner of pct.children) {
        if (PERCENT.test(inner.textContent.trim()) && ownText(pct)) mark(inner, 'data-se-price-bundle');
      }
    }
    const rest = children.filter((child) => child !== pct && child.textContent.trim() && !child.matches('[aria-hidden="true"]:empty'));
    const amounts = rest.find((child) => child.children.length >= 2);
    if (amounts) {
      mark(amounts, 'data-se-price-amounts');
      mark(amounts.firstElementChild, 'data-se-price-was');
      mark(amounts.lastElementChild, 'data-se-price-now');
    } else if (rest.length) {
      mark(rest[rest.length - 1], 'data-se-price-now');
    }
  };

  const PRICE_SELECTOR = PRICE_PARTS.map((name) => `[${name}]`).join(', ');

  /** Untag one price widget and its parts (other features' prices elsewhere stay tagged). */
  const untagPrice = (price) => {
    for (const node of [price, ...price.querySelectorAll(PRICE_SELECTOR)]) {
      for (const name of PRICE_PARTS) node.removeAttribute(name);
    }
  };

  /* ---------- Dates a browser extension printed ---------- */

  const DATE_DAYS = 366 * 14; // the price trackers' histories start in 2014

  /**
   * The day a browser extension printed in `text` with Intl's `options` in the browser's language
   * (SteamDB's lowest price, IsThereAnyDeal's historical low: no timestamp on the page), found by
   * formatting days back from today, newest first, so "14.11." matches before "4.11." can.
   * → { day, printed } or null. A few ms at worst: callers keep the answer per text.
   */
  const findDate = (text, options = {}) => {
    if (!/\d/.test(text ?? '')) return null;
    const format = new Intl.DateTimeFormat(navigator.language, options);
    const day = new Date();
    day.setHours(12, 0, 0, 0);
    for (let i = 0; i < DATE_DAYS; i++, day.setDate(day.getDate() - 1)) {
      const printed = format.format(day);
      if (text.includes(printed)) return { day: new Date(day), printed };
    }
    return null;
  };

  /** A day in the theme's words: "Nov 24", with its year when it isn't this one. */
  const shortDay = (day) =>
    day.toLocaleDateString(window.__seI18n.locale, day.getFullYear() === new Date().getFullYear()
      ? { month: 'short', day: 'numeric' }
      : { dateStyle: 'medium' });

  /* ---------- Game art ---------- */

  const ART_CDN = 'https://shared.fastly.steamstatic.com/store_item_assets/';
  const assets = new Map(); // appid → the promise of its art's names from the Store, or null
  const ASSET_BATCH = 100; // apps per request
  let asking = null; // appid → resolve, for the request the current task's asks go into

  // The asks of one task go out together, a request per ASSET_BATCH apps
  const askStore = (ids) => {
    // It answers nothing without a country and the Steam realm; any country has the same art
    const input = {
      ids: ids.map((appid) => ({ appid: Number(appid) })),
      context: { country_code: 'US', steam_realm: 1 },
      data_request: { include_assets: true },
    };
    const url = `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`;
    return fetch(url, { credentials: 'omit' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => new Map((data?.response?.store_items ?? []).map((item) => [String(item.appid), item.assets || null])))
      .catch(() => new Map());
  };

  // A game's art by the hashed names the Store's API gives (every Steam site may ask it): the bare
  // names are frozen at whatever art a game had when Steam moved to hashed names, a live-service
  // game's past season
  const storeAssets = (appid) => {
    if (!assets.has(appid)) {
      if (!asking) {
        const batch = (asking = new Map());
        setTimeout(() => {
          asking = null;
          const ids = [...batch.keys()];
          for (let i = 0; i < ids.length; i += ASSET_BATCH) {
            const part = ids.slice(i, i + ASSET_BATCH);
            askStore(part).then((found) => {
              for (const id of part) batch.get(id)(found.get(id) ?? null);
            });
          }
        });
      }
      assets.set(appid, new Promise((resolve) => asking.set(appid, resolve)));
    }
    return assets.get(appid);
  };

  // Each kind of art: its key in the Store's answer, its bare file name
  const ART_KINDS = {
    hero: ['library_hero', 'library_hero.jpg'],
    header: ['header', 'header.jpg'],
    header2x: ['header_2x', 'header_2x.jpg'], // 920×430: a header shown wider than 460px
    cover: ['library_capsule', 'library_600x900.jpg'],
    capsule: ['main_capsule', 'capsule_616x353.jpg'],
    small: ['small_capsule', 'capsule_231x87.jpg'],
  };

  /**
   * A promise of a game's art of one kind (ART_KINDS) on Steam's CDN: the current file first, then
   * the bare name on each host (a game the Store doesn't answer for).
   */
  const artURLs = async (appid, kind) => {
    const [key, bare] = ART_KINDS[kind];
    const found = await storeAssets(String(appid));
    const file = found?.[key];
    return [...new Set([
      file && found.asset_url_format ? ART_CDN + found.asset_url_format.replace('${FILENAME}', file) : null,
      `${ART_CDN}steam/apps/${appid}/${bare}`,
      `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/${bare}`,
    ].filter(Boolean))];
  };

  /*
   * A game's library logo in the page's language: from the app's PICS info
   * (common.library_assets_full), which api.steamcmd.net serves publicly with open CORS. The
   * Store's APIs list no logo, and the bare logo.png is missing or a past one for newer games.
   * null: the game has none; undefined: the lookup failed (network, or no app info in the answer;
   * not kept). Answers are kept in localStorage, a logo for a week, none for a day. A failed lookup
   * takes the last logo kept, however old; with none, it's asked once more.
   */
  const APPINFO_URL = 'https://api.steamcmd.net/v1/info/';
  const ASSET_BASE = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/';
  // v2: v1 could hold "none" for a lookup that had failed
  const LOGO_KEY = 'se-store-logo-v2';
  const LOGO_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const LOGO_MISS_TTL_MS = 24 * 60 * 60 * 1000;
  const pageLanguage = /(?:^|;\s*)Steam_Language=([a-z]+)/.exec(document.cookie)?.[1] ?? 'english';
  try {
    localStorage.removeItem('se-store-logo');
  } catch { /* storage refused: the old answers stay, unused */ }
  const pickLocalized = (map) => {
    if (!map || typeof map !== 'object') return null;
    return map[pageLanguage] ?? map.english ?? Object.values(map).find((value) => typeof value === 'string') ?? null;
  };
  const logoAnswers = () => {
    try {
      return JSON.parse(localStorage.getItem(LOGO_KEY)) || {};
    } catch {
      return {}; /* storage unreadable: looked up again */
    }
  };
  const LOGO_TIMEOUT_MS = 3000; // it answers in under a second; the front page's art waits for both tries
  const LOGO_RETRY_MS = 600;
  // One ask of the service: as logoURL answers, nothing kept
  const askLogo = async (appid) => {
    try {
      const response = await fetch(`${APPINFO_URL}${appid}`, { signal: AbortSignal.timeout(LOGO_TIMEOUT_MS) });
      if (!response.ok) return undefined;
      // No app info for it (the service answered without it): a failure, not a game with no logo
      const common = (await response.json())?.data?.[appid]?.common;
      if (!common) return undefined;
      const asset = common.library_assets_full?.library_logo;
      const file = pickLocalized(asset?.image2x) ?? pickLocalized(asset?.image);
      return file ? `${ASSET_BASE}${appid}/${file}` : null;
    } catch {
      return undefined; /* network: not kept, asked again next time */
    }
  };
  const logoKey = (appid) => `${appid}-${pageLanguage}`;
  // The answer kept for a game while it's fresh, at once; undefined: logoURL has to ask
  const keptLogo = (appid) => {
    const kept = logoAnswers()[logoKey(appid)];
    return kept && Date.now() - kept.at < (kept.url ? LOGO_TTL_MS : LOGO_MISS_TTL_MS) ? kept.url : undefined;
  };
  const logoURL = async (appid) => {
    const fresh = keptLogo(appid);
    if (fresh !== undefined) return fresh;
    let url = await askLogo(appid);
    if (url === undefined) {
      const last = logoAnswers()[logoKey(appid)]?.url;
      if (last) return last;
      await new Promise((resolve) => setTimeout(resolve, LOGO_RETRY_MS));
      url = await askLogo(appid);
    }
    if (url === undefined) return undefined;
    const answers = logoAnswers();
    answers[logoKey(appid)] = { url, at: Date.now() };
    try {
      localStorage.setItem(LOGO_KEY, JSON.stringify(answers));
    } catch { /* storage refused: asked again next time */ }
    return url;
  };

  /*
   * A logo cut to its visible edges: many sit on a padded transparent canvas, which left what
   * follows them far from their last mark. The shown image is read from its own fetched copy (an
   * image loaded crossOrigin="anonymous" failed to load in Steam's browser, the slide falling back
   * to its capsule), its edges found on a copy LOGO_READ px wide (an alpha read, a few ms), the
   * visible part drawn at full size on a canvas and shown in the logo's place as a blob (the box
   * takes the cut's shape; object-view-box clipped it instead). Resolves once the cut is in, or
   * when there's nothing to cut or the copy can't be read (the logo kept whole). Callers skip their
   * own load handling for the blob (isCroppedLogo).
   */
  const LOGO_READ = 256;
  const LOGO_KEEP = 0.98; // a cut keeping more than this of both sides isn't worth a new image
  const croppedLogos = new WeakMap(); // img → its blob URL, revoked when the next replaces it
  const isCroppedLogo = (img) => img.src.startsWith('blob:');
  const cropLogo = async (img) => {
    if (isCroppedLogo(img) || !img.naturalWidth) return;
    const shown = img.currentSrc || img.src;
    let source;
    try {
      const response = await fetch(shown, { mode: 'cors', signal: AbortSignal.timeout(6000) });
      if (!response.ok) return;
      source = await createImageBitmap(await response.blob());
    } catch {
      return; /* no CORS answer, or not an image: the logo kept whole */
    }
    if ((img.currentSrc || img.src) !== shown) {
      source.close();
      return; // replaced while it was read
    }
    const nw = source.width;
    const nh = source.height;
    const w = LOGO_READ;
    const h = Math.max(1, Math.round((w * nh) / nw));
    const read = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
    read.drawImage(source, 0, 0, w, h);
    const data = read.getImageData(0, 0, w, h).data;
    let top = h;
    let bottom = -1;
    let left = w;
    let right = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (data[(y * w + x) * 4 + 3] <= 8) continue;
        if (y < top) top = y;
        bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
    if (bottom < 0) {
      source.close();
      return;
    }
    // Back to the image's own pixels, a sample's width of margin each side for the faint edges
    const sx = Math.max(0, Math.floor(((left - 1) * nw) / w));
    const sy = Math.max(0, Math.floor(((top - 1) * nh) / h));
    const sw = Math.min(nw, Math.ceil(((right + 2) * nw) / w)) - sx;
    const sh = Math.min(nh, Math.ceil(((bottom + 2) * nh) / h)) - sy;
    if (sw / nw > LOGO_KEEP && sh / nh > LOGO_KEEP) {
      source.close();
      return;
    }
    const cut = Object.assign(document.createElement('canvas'), { width: sw, height: sh });
    cut.getContext('2d').drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
    source.close();
    const blob = await new Promise((resolve) => cut.toBlob(resolve, 'image/png'));
    if (!blob || (img.currentSrc || img.src) !== shown) return;
    const before = croppedLogos.get(img);
    const url = URL.createObjectURL(blob);
    croppedLogos.set(img, url);
    img.src = url;
    try {
      await img.decode();
    } catch { /* replaced again before it decoded: the newer image stands */ }
    if (before) URL.revokeObjectURL(before);
  };

  const preload = (url) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => (img.naturalWidth > 1 ? resolve(url) : reject(new Error('empty')));
      img.onerror = reject;
      img.src = url;
    });

  /** The first of `urls` (or their promise) that loads as a real image (not Steam's 1×1 placeholder), else null. */
  const firstLoaded = async (urls) => {
    for (const url of await urls) {
      try {
        return await preload(url);
      } catch {
        // the next one
      }
    }
    return null;
  };

  /* ---------- One observer for every feature ---------- */

  const subscribers = new Set();
  let observer = null;
  let frame = 0;

  const flush = () => {
    frame = 0;
    for (const sub of subscribers) {
      if (!sub.records) continue;
      const records = sub.records;
      sub.records = null;
      try {
        sub.callback(records);
      } catch (error) {
        console.error('[Steam Enhanced]', error);
        window.__seWebNote?.(error);
      }
    }
  };

  // A record of the theme's own nodes reaches no one: told once per record, then each subscriber's
  // attributes and filter
  const onRecords = (records) => {
    for (const record of records) {
      if (isOwn(record.target)) continue;
      const attr = record.type === 'attributes';
      if (!attr && ![...record.addedNodes, ...record.removedNodes].some((node) => !(node.nodeType === 1 && node.hasAttribute(OWN)))) continue;
      for (const sub of subscribers) {
        if (attr && !sub.attributes.includes(record.attributeName)) continue;
        if (sub.filter && !sub.filter(record)) continue;
        (sub.records ??= []).push(record);
      }
    }
    if (!frame && [...subscribers].some((sub) => sub.records)) frame = requestAnimationFrame(flush);
  };

  /**
   * Run `callback(records)` at most once per frame after the page changes. Options:
   *   attributes  attribute names to watch besides child lists (only 'class' and 'style' exist)
   *   filter      (record) => boolean, to drop records the feature doesn't care about
   * Returns an unsubscribe function.
   */
  const observe = (callback, { attributes = [], filter = null } = {}) => {
    const sub = { callback, attributes, filter, records: null };
    subscribers.add(sub);
    if (!observer) {
      observer = new MutationObserver(onRecords);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style'],
      });
    }
    return () => {
      subscribers.delete(sub);
      if (subscribers.size) return;
      observer.disconnect();
      observer = null;
      cancelAnimationFrame(frame);
      frame = 0;
    };
  };

  /** Coalesce calls to `fn` into one per frame. */
  const perFrame = (fn) => {
    let id = 0;
    const run = () => {
      if (!id) id = requestAnimationFrame(() => {
        id = 0;
        fn();
      });
    };
    run.cancel = () => {
      cancelAnimationFrame(id);
      id = 0;
    };
    return run;
  };

  /*
   * Coalesce calls to `fn` into one right after the page's next layout (a ResizeObserver's first
   * callback on <html>), where its reads cost nothing: a timer or a frame callback lands while
   * the page is still being drawn, and its first read paid that style pass. A page that draws
   * no frame (hidden) runs it after LAYOUT_BACKSTOP_MS.
   */
  const LAYOUT_BACKSTOP_MS = 1000;
  const laidOut = new Set();
  let layoutObserver = null;
  let layoutBackstop = 0;
  const flushLayout = () => {
    layoutObserver?.unobserve(document.documentElement);
    clearTimeout(layoutBackstop);
    layoutBackstop = 0;
    const due = [...laidOut];
    laidOut.clear();
    for (const fn of due) {
      try {
        fn();
      } catch (error) {
        console.error('[Steam Enhanced]', error);
        window.__seWebNote?.(error);
      }
    }
  };
  const afterLayout = (fn) => {
    const run = () => {
      laidOut.add(fn);
      if (layoutBackstop) return;
      layoutObserver ??= new ResizeObserver(flushLayout);
      layoutObserver.observe(document.documentElement);
      layoutBackstop = setTimeout(flushLayout, LAYOUT_BACKSTOP_MS);
    };
    run.cancel = () => laidOut.delete(fn);
    return run;
  };

  /* ---------- Feature scope ---------- */

  /** A feature's resources, released in reverse order by destroy(). */
  const SEARCH = 'data-se-search';
  const SEARCH_BOX = 'data-se-search-box';
  const SEARCH_GO = 'data-se-search-go';

  const scope = () => {
    const undo = [];
    const searched = new WeakSet();
    let alive = true;
    return {
      get alive() {
        return alive;
      },
      add(fn) {
        undo.push(fn);
        return fn;
      },
      listen(target, type, fn, options) {
        target.addEventListener(type, fn, options);
        undo.push(() => target.removeEventListener(type, fn, options));
      },
      observe(callback, options) {
        undo.push(observe(callback, options));
      },
      /** Set an attribute (only if it differs); destroy() removes it. */
      mark(node, name, value = '') {
        mark(node, name, value);
        undo.push(() => unmark(node, name));
      },
      /**
       * A search box in the shared look (web/shared/search-field.css): tags the input, the
       * ancestor its magnifier is drawn on (`box`, the input's parent unless given), and Steam's
       * submit control when there is one (`go`: it becomes the magnifier and still submits).
       * Safe to call on every pass; destroy() untags.
       */
      search(input, box = input?.parentElement, go = null) {
        if (!input) return;
        for (const [node, name] of [[input, SEARCH], [box, SEARCH_BOX], [go, SEARCH_GO]]) {
          if (!node) continue;
          mark(node, name);
          if (searched.has(node)) continue;
          searched.add(node);
          undo.push(() => unmark(node, name));
        }
      },
      /** Move a node (before `before`, else to the end of `target`); destroy() puts it back. */
      move(node, target, before = null) {
        const parent = node.parentNode;
        const next = node.nextSibling;
        target.insertBefore(node, before);
        undo.push(() => parent?.insertBefore(node, next?.parentNode === parent ? next : null));
      },
      /** A node the feature added; destroy() removes it. Returns the node. */
      owned(node) {
        undo.push(() => node.remove());
        return node;
      },
      timeout(fn, ms) {
        const id = setTimeout(fn, ms);
        undo.push(() => clearTimeout(id));
        return id;
      },
      destroy() {
        alive = false;
        while (undo.length) {
          try {
            undo.pop()();
          } catch (error) {
            console.error('[Steam Enhanced]', error);
            window.__seWebNote?.(error);
          }
        }
      },
    };
  };

  web.dom = { OWN, mark, unmark, setText, setVar, cssURL, slidePill, squash, el, isOwn, ready, copy, copyButton, tagPrice, untagPrice, findDate, shortDay, artURLs, logoURL, keptLogo, cropLogo, isCroppedLogo, firstLoaded, observe, perFrame, afterLayout, scope, t: window.__seI18n.t };
})();
