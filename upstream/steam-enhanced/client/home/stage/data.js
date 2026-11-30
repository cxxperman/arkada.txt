/*
 * Library Home data: recently played games, their art, achievements, store review summary
 * (cached for a week) and live player counts.
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { appStore, client, collectionStore, libraryArt, paintGame } = ns;
  const { live } = ns;

  const { run } = SE;


  let recentCache = { at: 0, list: [] };

  /** The n most recently played games (the stage's "Recently played"), up to 10. */
  function recentApps(n = 8) {
    if (Date.now() - recentCache.at < 5000) return recentCache.list.slice(0, n);
    const store = appStore();
    let list = [];
    if (store) {
      const collections = collectionStore();
      list =
        run(() =>
          store.allApps
            .filter((a) => a?.rt_last_time_played > 0 && SE.isLibraryGame(a, collections))
            .sort((a, b) => b.rt_last_time_played - a.rt_last_time_played)
            .slice(0, 10)
        ) || [];
    }
    recentCache = { at: Date.now(), list };
    return list.slice(0, n);
  }

  const CDN = (id) => `https://shared.steamstatic.com/store_item_assets/steam/apps/${id}`;

  /*
   * Hero and logo art: Steam's own lists first, then the bare names (core/runtime-art.js). The Home
   * finds Steam's art module itself (libraryArt scans); the core lists only reuse it.
   */
  const heroURLs = (app) => {
    libraryArt();
    return SE.heroURLs(app.appid, appStore());
  };
  const logoURLs = (app) => {
    libraryArt();
    return SE.logoURLs(app.appid, appStore());
  };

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

  const achievements = new Map();

  function achievementsOf(id) {
    if (achievements.has(id)) return achievements.get(id);
    achievements.set(id, null);
    const sc = client();
    if (typeof sc?.Apps?.GetMyAchievementsForApp !== 'function') return null;
    Promise.resolve(sc.Apps.GetMyAchievementsForApp(String(id)))
      .then((r) => {
        if (typeof r === 'string') r = JSON.parse(r);
        const all = r?.data?.rgAchievements;
        if (r?.result !== 1 || !Array.isArray(all) || !all.length) return;
        achievements.set(id, { got: all.filter((a) => a.bAchieved).length, total: all.length });
        if (live.apps[live.selected]?.appid === id) paintGame();
      })
      .catch(() => {});
    return null;
  }

  const INFO_KEY = 'se-home-info';
  const INFO_DAYS = 7;
  const infoCache = (() => {
    try {
      return JSON.parse(localStorage.getItem(INFO_KEY) || '{}') || {};
    } catch {
      return {};
    }
  })();
  try {
    localStorage.removeItem('se-home-desc');
  } catch { /* storage refused: the old entry stays, unused */ }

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
          data_request: { include_basic_info: true, include_release: true, include_reviews: true },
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
            .trim(),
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
  const SHORTCUT = 1073741824; // k_EAppType_Shortcut
  const shortcutTimes = new Map(); // appid → { forever, recent }, or null while asked
  function playtimeOf(app) {
    const own = { forever: app?.minutes_playtime_forever || 0, recent: app?.minutes_playtime_last_two_weeks || 0 };
    if (!app || app.app_type !== SHORTCUT || own.forever) return own;
    const id = app.appid;
    if (shortcutTimes.has(id)) return shortcutTimes.get(id) || own;
    shortcutTimes.set(id, null);
    let handle = null;
    const take = (details) => {
      if (!details || shortcutTimes.get(id)) return;
      shortcutTimes.set(id, { forever: Number(details.nPlaytimeForever) || 0, recent: Number(details.nPlaytimeLastTwoWeeks) || 0 });
      run(() => handle?.unregister());
      if (live.apps[live.selected]?.appid === id) paintGame();
      ns.schedule();
    };
    const store = run(() => SE.global('appDetailsStore', (s) => typeof s.GetAppDetails === 'function'));
    const now = run(() => store?.GetAppDetails(id));
    if (now) take(now);
    else {
      handle = typeof store?.RegisterForAppData === 'function'
        ? run(() => store.RegisterForAppData(id, take))
        : SE.steamCall('Apps', 'RegisterForAppDetails', id, take);
    }
    return shortcutTimes.get(id) || own;
  }

  Object.assign(ns, {
    CDN, achievementsOf, dropArtDetails, heroURLs, infoOf, logoURLs, playersOf, playtimeOf,
    recentApps, whenArtDetails,
  });
})(window.__se);
