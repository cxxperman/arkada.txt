/*
 * The runtime, part 4 of 4 (core/runtime.js names the parts), listed after runtime-text.js: games and
 * their art (the app store, library art and its copies, SE.art's fallback chain) and
 * achievement rarity tiers, added to window.__se before any feature runs.
 */
(() => {
  const SE = window.__se;
  if (!SE || SE.art) return;
  const { esc, findModule, global, owners, run } = SE;

  const SHORTCUT = 1073741824; // k_EAppType_Shortcut
  // A non-Steam game the user added: nothing for Steam to install, fetch or count for it
  const isShortcut = (app) => app?.app_type === SHORTCUT;

  // A non-Steam game counts as installed: it runs from wherever the user pointed it
  const isInstalled = (app) => {
    if (isShortcut(app)) return true;
    try {
      return !!app.per_client_data && [...app.per_client_data].some(client => client.installed);
    } catch {
      return !!app?.installed;
    }
  };

  /*
   * Launches a game as Steam's own Play does: by its game ID, which for a non-Steam game is
   * a 64-bit id of its own (its appid launches nothing). Steam's other games share the appid.
   */
  const runGame = (app) => {
    const id = app?.gameid || run(() => app.GetGameID()) || app?.appid;
    if (id) SE.steamCall('Apps', 'RunGame', String(id), '', -1, 100);
  };

  // Steam's install dialog for a game; a non-Steam game has nothing to install
  const installGame = (app) => {
    if (app?.appid && !isShortcut(app)) SE.steamCall('URL', 'ExecuteSteamURL', `steam://install/${app.appid}`);
  };

  const resolveAppStore = () => global('appStore');

  // A game in the Library's list: a game or mod (app_type 1, 1073741824) not left out of it;
  // given the collectionStore, not hidden by the user either
  const isLibraryGame = (app, collections) =>
    !!app &&
    (app.app_type === 1 || isShortcut(app)) &&
    app.visible_in_game_list !== false &&
    !(collections && run(() => collections.BIsHidden(app.appid)));

  // Your Library's played games, last played first: { store, apps } (at most count)
  const recentGames = (count) => {
    const store = run(() => global('appStore', (st) => st.allApps));
    const apps = (run(() => store.allApps) || [])
      .filter((a) => a?.rt_last_time_played > 0 && isLibraryGame(a))
      .sort((a, b) => b.rt_last_time_played - a.rt_last_time_played)
      .slice(0, count);
    return { store, apps };
  };

  // { steam: true }: only Steam's own sources, as its cover asks for them (its custom art, the
  // cached copy, the CDN), so a copy loaded ahead is the one Steam's image finds in the cache
  const coverURLs = (app, store, { steam = false } = {}) => {
    const appStore = store || resolveAppStore();
    const urls = [];
    const push = (val) => {
      if (Array.isArray(val)) urls.push(...val.filter(Boolean));
      else if (typeof val === 'string' && val) urls.push(val);
    };
    if (appStore && app) {
      if (app.rt_custom_image_mtime) push(run(() => appStore.GetCustomVerticalCapsuleURLs(app)));
      push(run(() => appStore.GetCachedVerticalCapsuleURL(app)));
      push(run(() => appStore.GetVerticalCapsuleURLForApp(app)));
    }
    if (steam) return [...new Set(urls)];
    if (app?.appid) {
      urls.push(
        `/assets/${app.appid}/library_600x900.jpg`,
        `https://shared.steamstatic.com/store_item_assets/steam/apps/${app.appid}/library_600x900.jpg`
      );
    }
    return [...new Set(urls)];
  };

  /*
   * Steam's own source for a game's library art (GetHeaderImages, GetHeroImages, GetLogoImages:
   * the custom art, the cached copy, then the CDN, by the file names Steam keeps for the game),
   * found once by its methods. Newer games keep their art under hashed paths, so the bare names
   * in heroURLs, headerURLs and logoURLs can 404, and for a game that changed its art since
   * (a live-service game's season) they hold the old one; they stay as the last copies.
   * Finding it scans every module (a long task), so `scan: false` only takes a copy this or
   * another window already found: heroURLs, headerURLs and logoURLs ask that way.
   */
  const LIBRARY_ART = 'core:library-art';
  let found = null;
  const libraryArt = ({ scan = true } = {}) => {
    if (found) return found;
    for (const win of owners()) {
      const found = win !== window && run(() => win.__se?.libraryArt({ scan: false }));
      if (found) return found;
    }
    if (!scan) return null;
    found = findModule(LIBRARY_ART, (src, id, req) => {
      if (!src.includes('GetHeaderImagesForAppId') || !src.includes('BHasRecentlyLaunched')) return null;
      for (const value of Object.values(run(() => req(id)) || {})) {
        if (typeof value?.GetHeaderImages === 'function') return value;
      }
      return null;
    });
    return found;
  };

  // An app's overview and the store it came from (`store`: one already found, else looked up)
  const overviewOf = (appid, store) => {
    const appStore = store || resolveAppStore();
    return { appStore, app: appStore && run(() => appStore.GetAppOverviewByAppID(Number(appid))) };
  };

  const urlList = (list) => (Array.isArray(list) ? list.filter((url) => typeof url === 'string' && url) : []);
  const STORE_ART = 'https://shared.steamstatic.com/store_item_assets/steam/apps';

  /*
   * A window that can't reach Steam's art lists (a game's overlay: no window it can read has
   * found libraryArt) knows a game's hero only by its bare name, a live-service game's past
   * season. The Store's API names the current file (its hashed path): asked once per game per
   * window, kept a week in localStorage for every window, and this window's bare heroes of the
   * game swap to it once it answers (refreshArt).
   */
  const STORE_HERO_KEY = 'se-store-hero';
  const STORE_HERO_MS = 7 * 864e5;
  const STORE_HERO_MOST = 100; // games kept
  const storeHeroes = (() => {
    try {
      return JSON.parse(localStorage.getItem(STORE_HERO_KEY)) || {};
    } catch {
      return {}; /* storage refused or unreadable: asked afresh */
    }
  })();
  const heroAsked = new Set();
  const storeHero = (appid) => {
    const hit = storeHeroes[appid];
    if ((hit && Date.now() - hit.at < STORE_HERO_MS) || heroAsked.has(appid)) return hit?.url || '';
    heroAsked.add(appid);
    // GetItems answers nothing without a country and the Steam realm; any country has the same art
    const input = { ids: [{ appid }], context: { country_code: 'US', steam_realm: 1 }, data_request: { include_assets: true } };
    fetch(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`, { credentials: 'omit' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const assets = data?.response?.store_items?.[0]?.assets;
        if (!assets?.library_hero || !assets.asset_url_format) return;
        const url = `https://shared.steamstatic.com/store_item_assets/${assets.asset_url_format.replace('${FILENAME}', assets.library_hero)}`;
        storeHeroes[appid] = { at: Date.now(), url };
        for (const old of Object.keys(storeHeroes).sort((a, b) => storeHeroes[b].at - storeHeroes[a].at).slice(STORE_HERO_MOST)) delete storeHeroes[old];
        try {
          localStorage.setItem(STORE_HERO_KEY, JSON.stringify(storeHeroes));
        } catch { /* storage refused (full or blocked): kept in memory only */ }
        refreshArt(appid);
      })
      .catch(() => { /* the Store didn't answer: the bare names stay */ });
    return hit?.url || '';
  };

  // Hero art for an app: Steam's list, the user's custom hero, the local copy, then the CDN (header last).
  const heroURLs = (appid, store) => {
    if (!appid) return [];
    const { appStore, app } = overviewOf(appid, store);
    refreshOnDetails(app);
    const urls = app ? urlList(run(() => libraryArt({ scan: false })?.GetHeroImages(app)?.rgHeroImages)) : [];
    // No Steam list in this window: the Store's current file goes before the bare names
    const current = !urls.length && !isShortcut(app) ? storeHero(Number(appid)) : '';
    if (app?.rt_custom_image_mtime) urls.push(...urlList(run(() => appStore.GetCustomHeroImageURLs(app))));
    if (current) urls.push(current);
    urls.push(
      `/assets/${appid}/library_hero.jpg`,
      `${STORE_ART}/${appid}/library_hero.jpg`,
      `/assets/${appid}/header.jpg`,
      `${STORE_ART}/${appid}/header.jpg`
    );
    return [...new Set(urls)];
  };

  // Wide cover (header) art for an app, in the same order as heroURLs. `prefer2x`: the game's
  // 2x header first, when Steam has its details (Steam's own wide card asks so)
  const headerURLs = (appid, store, { prefer2x = false } = {}) => {
    if (!appid) return [];
    const { appStore, app } = overviewOf(appid, store);
    // A plain list (GetHeroImages and GetLogoImages hand back objects)
    const urls = app ? urlList(run(() => libraryArt({ scan: false })?.GetHeaderImages(app, prefer2x))) : [];
    // Steam's own spelling (Landcape)
    if (app?.rt_custom_image_mtime) urls.push(...urlList(run(() => appStore.GetCustomLandcapeImageURLs(app))));
    // The file the overview names (current) before the bare name, which may be a past season's
    if (app?.header_filename) urls.push(`/assets/${appid}/${app.header_filename}`, `${STORE_ART}/${appid}/${app.header_filename}`);
    urls.push(`/assets/${appid}/header.jpg`, `${STORE_ART}/${appid}/header.jpg`);
    return [...new Set(urls)];
  };

  // A game's icon (the game list's small square): Steam's cached copies, then its own address
  const iconURLs = (app, store) => {
    const appStore = store || resolveAppStore();
    if (!appStore || !app) return [];
    const urls = urlList(run(() => appStore.GetCachedIconURLsForApp(app)));
    const url = run(() => appStore.GetIconURLForApp(app));
    if (typeof url === 'string' && url) urls.push(url);
    return [...new Set(urls)];
  };

  // Logo art for an app, in the same order as heroURLs.
  const logoURLs = (appid, store) => {
    if (!appid) return [];
    const { appStore, app } = overviewOf(appid, store);
    refreshOnDetails(app);
    const urls = app ? urlList(run(() => libraryArt({ scan: false })?.GetLogoImages(app)?.rgLogoImages)) : [];
    if (app?.rt_custom_image_mtime) urls.push(...urlList(run(() => appStore.GetCustomLogoImageURLs(app))));
    urls.push(`/assets/${appid}/logo.png`, `${STORE_ART}/${appid}/logo.png`);
    return [...new Set(urls)];
  };

  /*
   * Steam's hero, header and logo lists read the game's app details, which Steam loads only once
   * something asks (its own art image registers as it mounts): until then a newer game's lists
   * hold only the bare names, which 404. fn runs once they're in (nothing when they already
   * are: the lists are whole); one registration per game, however many ask, let go once they
   * arrive or nobody waits. → { cancel() }
   */
  const artWaits = new Map(); // appid → { handle, fns }
  const NO_WAIT = Object.freeze({ cancel() {} });
  const whenArtDetails = (appid, fn) => {
    appid = Number(appid);
    let wait = artWaits.get(appid);
    if (!wait) {
      const store = libraryArt({ scan: false }) ||
        global('appDetailsStore', (s) => typeof s.RegisterForAppData === 'function');
      if (!appid || typeof store?.RegisterForAppData !== 'function' || run(() => store.GetAppDetails(appid))) return NO_WAIT;
      const entry = { handle: null, fns: new Set() };
      const take = (details) => {
        if (!details || artWaits.get(appid) !== entry) return;
        artWaits.delete(appid);
        run(() => entry.handle?.unregister());
        entry.fns.forEach((f) => run(f));
      };
      artWaits.set(appid, entry);
      entry.handle = run(() => store.RegisterForAppData(appid, take));
      if (!entry.handle) {
        artWaits.delete(appid);
        return NO_WAIT;
      }
      wait = entry;
    }
    const own = () => fn();
    wait.fns.add(own);
    return {
      cancel() {
        if (!wait.fns.delete(own) || wait.fns.size || artWaits.get(appid) !== wait) return;
        artWaits.delete(appid);
        run(() => wait.handle?.unregister());
      },
    };
  };

  /*
   * Art drawn before Steam had a game's details came from the bare names: a newer game's miss, a
   * changed game's are a past season's (the hero and logo: Steam's header list has the current
   * name without them). Once they arrive, every image in this window still on a bare hero or logo
   * of the game moves to Steam's current copy, loaded first so nothing blinks; one wait per game,
   * started by the first heroURLs or logoURLs that found them missing. Non-Steam games have none.
   */
  const BARE_ART = /\/(\d+)\/(library_hero\.jpg|logo\.png)$/;
  const refreshing = new Set(); // appids waited on
  const REFRESH_MAX_MS = 60000; // longer than withArtDetails' wait: a late arrival still swaps the art

  // The first of urls that loads, to fn once decoded (swapped in undecoded, it can paint a blank
  // frame); none: nothing
  const firstLoading = (urls, fn) => {
    const [url, ...rest] = urls;
    if (!url) return;
    const probe = new Image();
    probe.onload = () => probe.decode().catch(() => { /* drawn as it is */ }).then(() => fn(url, rest));
    probe.onerror = () => firstLoading(rest, fn);
    probe.src = url;
  };

  const refreshArt = (appid) => {
    // A logo showing its untagged copy (an HDR screen) is found by its own address
    for (const img of document.querySelectorAll(`img[src*="/${appid}/"], img[src^="blob:"]`)) {
      const src = img.getAttribute('src');
      const own = plainOf.get(src) || src;
      const bare = BARE_ART.exec(own);
      // A hidden one failed, and its caller has drawn something else in its place
      if (!bare || Number(bare[1]) !== appid || img.hidden) continue;
      const list = bare[2] === 'logo.png' ? logoURLs(appid) : heroURLs(appid);
      const at = list.indexOf(own);
      // Only copies ahead of the one shown: Steam's own, current ones
      const better = at < 0 ? list.filter((url) => !BARE_ART.test(url)) : list.slice(0, at);
      firstLoading(better, (url, rest) => {
        if (img.getAttribute('src') !== src) return; // moved on meanwhile
        if (img.dataset.urls !== undefined) img.dataset.urls = JSON.stringify(rest);
        img.src = url;
      });
    }
  };

  function refreshOnDetails(app) {
    const appid = Number(app?.appid);
    if (!appid || isShortcut(app) || refreshing.has(appid)) return;
    let timer = 0;
    const wait = whenArtDetails(appid, () => {
      clearTimeout(timer);
      refreshing.delete(appid);
      refreshArt(appid);
    });
    if (wait === NO_WAIT) return;
    refreshing.add(appid);
    // Details that never come (a delisted game) let Steam's registration go; a later ask waits again
    timer = setTimeout(() => {
      wait.cancel();
      refreshing.delete(appid);
    }, REFRESH_MAX_MS);
  }

  // fn once Steam's art lists are whole: now when the details are in (or can't be waited for),
  // else when they arrive, so art read once and kept is never the bare names' old copy. A game
  // whose details never come (a non-Steam game) gets the bare names after ART_DETAILS_MAX_MS
  const ART_DETAILS_MAX_MS = 3000;
  const withArtDetails = (appid, fn) => {
    let timer = 0;
    const stop = () => {
      clearTimeout(timer);
      wait.cancel();
    };
    const once = () => {
      stop();
      fn();
    };
    const wait = whenArtDetails(appid, () => once());
    if (wait === NO_WAIT) {
      fn();
      return NO_WAIT;
    }
    timer = setTimeout(once, ART_DETAILS_MAX_MS);
    return { cancel: stop };
  };

  /*
   * Art works through its copies (local first, then the CDN): the ones still to try ride in
   * data-urls. Until one has loaded the image is marked data-se-art-wait and drawn as nothing
   * (core/images.css), so a failed copy never shows the broken-image icon. One chain for
   * both kinds of image: built ones listen themselves (they can fail before they're attached),
   * innerHTML-built ones (tag()) are caught by capture listeners on their container (onLoad,
   * onError).
   */
  const ART_WAIT = 'data-se-art-wait';
  const artFailed = new WeakMap(); // img → called once its last copy has failed

  /* load doesn't bubble: caught on the way down, beside onImgError */
  function onImgLoad(e) {
    if (e.target instanceof HTMLImageElement) e.target.removeAttribute(ART_WAIT);
  }

  function onImgError(e) {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.urls) return;
    const rest = JSON.parse(img.dataset.urls);
    if (rest.length) {
      img.dataset.urls = JSON.stringify(rest.slice(1));
      img.src = rest[0];
    } else {
      delete img.dataset.urls;
      img.hidden = true;
      artFailed.get(img)?.();
    }
  }

  // opts.lazy: load only once near the viewport (set before src, or it has no effect)
  function artImg(urls, cls, onFail, opts) {
    const img = document.createElement('img');
    img.className = cls;
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    if (opts?.lazy) img.loading = 'lazy';
    img.setAttribute(ART_WAIT, '');
    img.dataset.urls = JSON.stringify(urls.slice(1));
    img.addEventListener('load', onImgLoad);
    img.addEventListener('error', onImgError);
    if (onFail) artFailed.set(img, onFail);
    img.src = urls[0];
    return img;
  }

  const imgTag = (urls, cls) =>
    `<img class="${cls}" alt="" draggable="false" loading="lazy" ${ART_WAIT} src="${esc(urls[0])}" data-urls="${esc(JSON.stringify(urls.slice(1)))}">`;

  const art = { img: artImg, tag: imgTag, onLoad: onImgLoad, onError: onImgError };

  /*
   * Logos on an HDR screen: a PNG tagged with its own gamma or primaries (gAMA, cHRM, iCCP, cICP;
   * ImageMagick writes them) isn't plain sRGB to Chromium, and with Windows HDR on, such an image
   * on screen switches the window's output: the whole window turns brighter (STEAM-NOTES.md). Once
   * one has loaded it's shown from a copy without those chunks, its colours as they are.
   * Logos only (every image of the window is heard, the rest let be): Steam's other art comes
   * untagged. An image with a srcset keeps it (its src isn't what shows).
   */
  const LOGO = /(?:\/|_)logo(?:_2x)?\.png(?:[?#]|$)/i;
  const COLOUR_TAGS = new Set(['gAMA', 'cHRM', 'iCCP', 'cICP']);
  const PLAIN_KEEP = 40; // logos whose untagged copy is kept
  const plainLogos = new Map(); // a logo's address → the promise of its untagged copy's, or null
  const plainOf = new Map(); // a copy's address → its logo's own
  const hdrScreen = matchMedia('(dynamic-range: high)');
  const HDR_WAIT = 'data-se-hdr-wait'; // a logo being looked at (core/images.css hides it)

  /*
   * The PNG without its colour chunks (null when it has none): every other chunk copied whole, its
   * pixels untouched, so it reads as plain sRGB. Cut from the file's bytes, not redrawn: a decode
   * and a PNG encode of a big logo took longer than the page's hold.
   */
  const withoutColourTags = (bytes) => {
    const view = new DataView(bytes);
    const kept = [bytes.slice(0, 8)];
    let tagged = false;
    for (let at = 8; at + 8 <= bytes.byteLength;) {
      const end = at + 12 + view.getUint32(at);
      const type = String.fromCharCode(...new Uint8Array(bytes, at + 4, 4));
      if (COLOUR_TAGS.has(type)) tagged = true;
      else kept.push(bytes.slice(at, end));
      if (type === 'IDAT') {
        kept.push(bytes.slice(end));
        break;
      }
      at = end;
    }
    return tagged ? new Blob(kept, { type: 'image/png' }) : null;
  };

  // The image's own fetch is cached: this one reads it again from there
  const plainCopy = async (url) => {
    const response = await fetch(url);
    if (!response.ok) return null;
    const plain = withoutColourTags(await response.arrayBuffer());
    if (!plain) return null;
    const copy = URL.createObjectURL(plain);
    plainOf.set(copy, url);
    return copy;
  };

  // A logo's own address, also while it shows its untagged copy (a trim kept by address finds it)
  const logoSource = (img) => {
    const src = img.currentSrc || img.getAttribute('src') || '';
    return plainOf.get(src) || src;
  };

  const plainLogo = (url) => {
    if (!plainLogos.has(url)) {
      plainLogos.set(url, plainCopy(url).catch(() => null));
      if (plainLogos.size > PLAIN_KEEP) {
        // The oldest goes: an image already showing its copy keeps its pixels
        const [oldest, copy] = plainLogos.entries().next().value;
        plainLogos.delete(oldest);
        copy.then((made) => {
          if (!made) return;
          // Still shown: kept, as the newest, so SE.logoSource still finds its logo's address
          if (document.querySelector(`img[src="${CSS.escape(made)}"]`)) {
            if (!plainLogos.has(oldest)) plainLogos.set(oldest, copy);
            return;
          }
          plainOf.delete(made);
          URL.revokeObjectURL(made);
        });
      }
    }
    return plainLogos.get(url);
  };

  const shownPlain = new WeakMap(); // a logo → the untagged address it last showed (a copy, or a file without tags)
  const untagged = new Set(); // logo addresses known to carry no colour tags

  function onLogoLoad(event) {
    const img = event.target;
    if (!hdrScreen.matches || !(img instanceof HTMLImageElement) || img.srcset) return;
    const src = img.currentSrc || img.src;
    if (plainOf.has(src) || untagged.has(src)) {
      shownPlain.set(img, src);
      return;
    }
    if (!LOGO.test(src)) return;
    // Not painted until it's known untagged: drawn tagged even for a moment, the window brightened
    // (seen in Steam: half a second, the copy's making). core/images.css; page-reveal.js waits too.
    // A logo that showed one already (Steam's current file replacing the bare one) gets it back in
    // this task, before a paint, and keeps it until the new one's copy is made: hidden, it blinked
    const before = shownPlain.get(img);
    if (before) img.src = before;
    else img.setAttribute(HDR_WAIT, '');
    plainLogo(src).then((copy) => {
      if (!copy) untagged.add(src);
      const now = img.currentSrc || img.src;
      if (before ? now === before : copy && now === src) img.src = copy || src;
      img.removeAttribute(HDR_WAIT);
    });
  }
  // Load doesn't bubble: heard on its way down. Once per window (a dev reload keeps the runtime)
  if (!window.__seHdrLogos) {
    window.__seHdrLogos = true;
    document.addEventListener('load', onLogoLoad, true);
  }

  // Achievement rarity tiers by global unlock rate (% of players). Colors: --se-tier-* in tokens.css.
  // Names read when shown: this file runs before the language's words are in
  const TIERS = Object.freeze([
    Object.freeze({ id: 'legendary', get name() { return SE.t('Legendary'); }, max: 5, rank: 5 }),
    Object.freeze({ id: 'epic', get name() { return SE.t('Epic'); }, max: 15, rank: 4 }),
    Object.freeze({ id: 'rare', get name() { return SE.t('Rare'); }, max: 35, rank: 3 }),
    Object.freeze({ id: 'uncommon', get name() { return SE.t('Uncommon'); }, max: 60, rank: 2 }),
    Object.freeze({ id: 'common', get name() { return SE.t('Common'); }, max: Infinity, rank: 1 }),
  ]);
  /*
   * The Rarity tiers setting (client/shared/settings/settings.js keeps it here with setTiers): while off,
   * nothing has a tier, so every feature draws its plain rarity (% of players) instead.
   */
  let tiersOn = true;
  const setTiers = (on) => {
    tiersOn = Boolean(on);
  };
  const tierOf = (pct) =>
    (tiersOn && typeof pct === 'number' && Number.isFinite(pct) ? TIERS.find(t => pct <= t.max) : null);
  const fmtPct = (pct) => (pct > 0 && pct < 0.1 ? '<0.1' : pct.toFixed(1));
  // The layer over a tiered icon (styles: client/shared/achievement-tiers.css): one sparkle
  // per tier rank when unlocked, and the tier's initial so it reads without color.
  const tierFx = (tier, locked) => {
    const fx = document.createElement('span');
    fx.className = 'se-ach-fx';
    fx.setAttribute('aria-hidden', 'true');
    if (!locked) {
      for (let i = 0; i < tier.rank; i++) fx.appendChild(document.createElement('i')).className = 'se-ach-spark';
    }
    fx.appendChild(document.createElement('b')).textContent = tier.name[0];
    return fx;
  };
  // A game's achievement progress as a colour: the theme's accent, easing into gold as it nears
  // 100% (gold at 100%); done 0 to 1
  const progressTone = (done) => {
    const k = Math.min(1, Math.max(0, done)) ** 3;
    return `color-mix(in srgb, var(--se-accent), var(--se-gold) ${Math.round(k * 100)}%)`;
  };
  /*
   * A game's achievement counts as Steam's covers and cards have them ({ got, total }, null when
   * Steam has none yet): only the sets the player can earn, so not those of DLC they don't own
   * (GetMyAchievementsForApp lists every one). Asking has Steam fetch a missing or stale count.
   */
  const counts = (appid) => {
    const cache = global('appAchievementProgressCache', (c) => typeof c.GetAchievementProgress === 'function');
    const entry = run(() => {
      cache.GetAchievementProgress(appid);
      return cache.m_achievementProgress.mapCache.get(appid);
    });
    return entry?.total > 0 ? { got: entry.unlocked, total: entry.total } : null;
  };
  const rarity = Object.freeze({ TIERS, tierOf, fmtPct, fx: tierFx, setTiers, progressTone, counts });

  // A game's name by appid ('' when Steam doesn't know it); store: an app store already found
  const gameName = (appid, store) =>
    (appid && overviewOf(appid, store).app?.display_name) || '';

  Object.assign(SE, {
    appStore: resolveAppStore,
    gameName,
    isLibraryGame,
    isInstalled,
    isShortcut,
    runGame,
    installGame,
    coverURLs,
    headerURLs,
    heroURLs,
    iconURLs,
    recentGames,
    logoURLs,
    libraryArt,
    logoSource,
    whenArtDetails,
    withArtDetails,
    art,
    rarity,
  });
})();
