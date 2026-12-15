/*
 * Library Home data: recently played games, their art, achievements, store review summary
 * (cached for a week) and live player counts.
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { appStore, client, collectionStore, paintGame } = ns;
  const { libraryArt } = SE;
  const { live } = ns;

  const { run } = SE;


  const RECENT_MOST = 36; // four pages of the Recent games and Recently added panels at their own width
  const KEEP_MS = 5000; // the panels look every 2 s: the whole library is read at most this often

  // The library's games with the latest time of a kind first: n => the first n, up to RECENT_MOST
  function latestBy(time) {
    let cache = { at: 0, list: [] };
    return (n = RECENT_MOST) => {
      if (Date.now() - cache.at >= KEEP_MS) {
        const store = appStore();
        const collections = store && collectionStore();
        const list = store && run(() =>
          store.allApps
            .filter((a) => a?.[time] > 0 && SE.isLibraryGame(a, collections))
            .sort((a, b) => b[time] - a[time])
            .slice(0, RECENT_MOST)
        );
        cache = { at: Date.now(), list: list || [] };
      }
      return cache.list.slice(0, n);
    };
  }

  /** The most recently played games, and the ones added last (the stage's sources, the board's panels). */
  const recentApps = latestBy('rt_last_time_played');
  const addedApps = latestBy('rt_purchased_time');

  const CDN = (id) => `https://shared.steamstatic.com/store_item_assets/steam/apps/${id}`;

  /*
   * Hero and logo art: Steam's own lists first, then the bare names (core/runtime-art.js). The Home
   * finds Steam's art module itself (libraryArt scans); the core lists only reuse it.
   */
  const withArt = (list) => (app) => {
    libraryArt();
    return list(app.appid, appStore());
  };
  const heroURLs = withArt(SE.heroURLs);
  const logoURLs = withArt(SE.logoURLs);

  // fn once Steam has the game's details (SE.whenArtDetails), waited on until the Home goes
  const artWaits = new Set();
  function whenArtDetails(appid, fn) {
    libraryArt();
    const wait = SE.whenArtDetails(appid, () => {
      artWaits.delete(wait);
      fn();
    });
    artWaits.add(wait);
  }

  function dropArtDetails() {
    artWaits.forEach((wait) => wait.cancel());
    artWaits.clear();
  }

  /*
   * A game's achievement count ({ got, total }), or null: Steam's (SE.rarity.counts), else every
   * achievement the player's list has. Asked again once ACH_AGAIN_MS old (a
   * failure too): the counts move as the user plays, and Home stays open meanwhile; the last count
   * shows while the new one comes. A non-Steam game has none Steam's server knows of.
   */
  const ACH_AGAIN_MS = 60000;
  const achievements = new Map(); // appid → { counts, at, asking }

  function achievementsOf(id) {
    const steam = SE.rarity.counts(id);
    if (steam) return steam;
    const had = achievements.get(id);
    if (had && (had.asking || performance.now() - had.at < ACH_AGAIN_MS)) return had.counts;
    const sc = client();
    if (typeof sc?.Apps?.GetMyAchievementsForApp !== 'function') return null;
    if (SE.isShortcut(ns.appById(id))) return null;
    const entry = { counts: had?.counts || null, at: performance.now(), asking: true };
    achievements.set(id, entry);
    Promise.resolve(sc.Apps.GetMyAchievementsForApp(String(id)))
      .then((r) => {
        if (typeof r === 'string') r = JSON.parse(r);
        const all = r?.data?.rgAchievements;
        if (r?.result !== 1 || !Array.isArray(all) || !all.length) return;
        const got = all.filter((a) => a.bAchieved).length;
        if (got === entry.counts?.got && all.length === entry.counts.total) return;
        entry.counts = { got, total: all.length };
        if (live.apps[live.selected]?.appid === id) paintGame();
      })
      .catch(() => { /* refused, or not JSON: asked again once ACH_AGAIN_MS passes */ })
      .finally(() => {
        entry.asking = false;
        entry.at = performance.now();
      });
    return entry.counts;
  }

  const INFO_KEY = 'se-home-info-2';
  const INFO_DAYS = 7;
  const infoCache = (() => {
    try {
      return JSON.parse(localStorage.getItem(INFO_KEY) || '{}') || {};
    } catch {
      return {};
    }
  })();
  try {
    // Earlier caches, the second without the full descriptions
    localStorage.removeItem('se-home-desc');
    localStorage.removeItem('se-home-info');
  } catch { /* storage refused: the old entries stay, unused */ }

  const infoAsked = new Set();
  let langAsk = null;

  const steamLanguage = () =>
    (langAsk ||= Promise.resolve(run(() => client().Settings.GetCurrentLanguage())).then(
      (l) => (typeof l === 'string' && /^[a-z]+$/.test(l) ? l : 'english'),
      () => 'english'
    ));

  function decode(t) {
    const el = document.createElement('textarea');
    el.innerHTML = t;
    return el.value;
  }

  // The first sentences of a store page's full description, its pictures, headings and tags out: an
  // older game (Half-Life, Portal) has no short one there
  const FULL_MOST = 400;
  const FULL_LEAST = 120;
  function fromFull(bbcode) {
    const text = decode(
      String(bbcode || '')
        .replace(/\[(img|video|previewyoutube|h[1-6])\b[^\]]*\][\s\S]*?\[\/\1\]/gi, ' ')
        .replace(/\[\/?[a-z*][^\]]*\]/gi, ' ')
    )
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length <= FULL_MOST) return text;
    const start = text.slice(0, FULL_MOST);
    const sentences = /^.*(?:[.!?](?=\s)|[。！？])/.exec(start)?.[0] || '';
    return sentences.length >= FULL_LEAST ? sentences : `${start.replace(/\s+\S*$/, '')}…`;
  }

  function infoOf(id) {
    const hit = infoCache[id];
    if (hit && Date.now() - hit.at < INFO_DAYS * 864e5) return hit;
    if (infoAsked.has(id)) return hit || null;
    infoAsked.add(id);

    steamLanguage()
      .then((lang) => {
        const input = {
          ids: [{ appid: id }],
          // GetItems answers nothing without a country and the Steam realm
          context: { language: lang, country_code: 'US', steam_realm: 1 },
          data_request: { include_basic_info: true, include_release: true, include_reviews: true, include_full_description: true },
        };
        return fetch(
          `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`,
          { credentials: 'omit' }
        );
      })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const item = j?.response?.store_items?.[0];
        if (!item) return;
        const b = item.basic_info || {};
        const rev = item.reviews?.summary_filtered || {};
        const rel = Number(item.release?.steam_release_date || item.release?.original_release_date) || 0;
        infoCache[id] = {
          at: Date.now(),
          text: decode(String(b.short_description || ''))
            .replace(/\s+/g, ' ')
            .trim() || fromFull(item.full_description_bbcode),
          dev: (b.developers || [])
            .map((d) => d?.name)
            .filter(Boolean)
            .slice(0, 2)
            .join(', '),
          year: rel ? new Date(rel * 1000).getFullYear() : 0,
          pct: Number.isFinite(rev.percent_positive) && rev.review_count >= 10 ? rev.percent_positive : null,
          score: String(rev.review_score_label || ''),
        };
        const keys = Object.keys(infoCache).sort((a, b) => infoCache[b].at - infoCache[a].at);
        for (const k of keys.slice(60)) delete infoCache[k];
        try {
          localStorage.setItem(INFO_KEY, JSON.stringify(infoCache));
        } catch { /* storage refused (full or blocked): kept in memory only */ }
        if (live.apps[live.selected]?.appid === id) paintGame();
      })
      .catch(() => {});

    return hit || null;
  }

  const players = new Map();

  function playersOf(id) {
    const hit = players.get(id);
    if (hit && Date.now() - hit.at < 60000) return hit.count;
    const ask = window.__sePlayerCount?.count;
    if (typeof ask !== 'function' || hit?.busy) return hit?.count ?? null;
    players.set(id, { ...hit, busy: true });
    Promise.resolve(ask(id)).then(
      (count) => {
        players.set(id, { count: Number.isSafeInteger(count) ? count : null, at: Date.now() });
        if (live.apps[live.selected]?.appid === id) paintGame();
      },
      () => players.set(id, { count: null, at: Date.now() })
    );
    return hit?.count ?? null;
  }

  /*
   * A game's playtime in minutes ({ forever, recent }). A non-Steam game's library entry keeps
   * none (minutes_playtime_* stay 0): Steam records it in the game's app details
   * (nPlaytimeForever, as its game page shows it), asked once per game and kept for the session.
   */
  const shortcutTimes = new Map(); // appid → { forever, recent }, or null while asked
  const shortcutWaits = new Map(); // appid → Steam's registration, until it answers
  function playtimeOf(app) {
    const own = { forever: app?.minutes_playtime_forever || 0, recent: app?.minutes_playtime_last_two_weeks || 0 };
    if (!SE.isShortcut(app) || own.forever) return own;
    const id = app.appid;
    if (shortcutTimes.has(id)) return shortcutTimes.get(id) || own;
    shortcutTimes.set(id, null);
    const take = (details) => {
      if (!details || shortcutTimes.get(id)) return;
      shortcutTimes.set(id, { forever: Number(details.nPlaytimeForever) || 0, recent: Number(details.nPlaytimeLastTwoWeeks) || 0 });
      run(() => shortcutWaits.get(id)?.unregister());
      shortcutWaits.delete(id);
      if (live.apps[live.selected]?.appid === id) paintGame();
      ns.schedule();
    };
    const store = run(() => SE.global('appDetailsStore', (s) => typeof s.GetAppDetails === 'function'));
    const now = run(() => store?.GetAppDetails(id));
    if (now) take(now);
    else {
      const handle = typeof store?.RegisterForAppData === 'function'
        ? run(() => store.RegisterForAppData(id, take))
        : SE.steamCall('Apps', 'RegisterForAppDetails', id, take);
      // Answered while registering: nothing left to wait for
      if (shortcutTimes.get(id)) run(() => handle?.unregister());
      else if (handle) shortcutWaits.set(id, handle);
    }
    return shortcutTimes.get(id) || own;
  }

  // destroy(): the registrations still waiting let go, their games to be asked again
  function dropPlaytimes() {
    for (const [id, handle] of shortcutWaits) {
      run(() => handle.unregister());
      shortcutTimes.delete(id);
    }
    shortcutWaits.clear();
  }

  Object.assign(ns, {
    CDN, achievementsOf, dropArtDetails, dropPlaytimes, heroURLs, infoOf, logoURLs, playersOf, playtimeOf,
    addedApps, recentApps, whenArtDetails,
  });
})(window.__se);
