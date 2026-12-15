/*
 * Splash (the Startup style of that name): what the next start draws before Steam has loaded
 * anything, kept by the main window while that style is chosen.
 *
 *   se-splash-games  the last games played, the one Home opens on first: { id, name, src, art, logo },
 *                    art and logo as small pictures (data: addresses), so the sign-in window draws
 *                    them with no file server. The first game's art is whole (it becomes Home's
 *                    stage); the others' only the upright slice their strip shows.
 *   se-splash-home   Home as it was last laid out (the wireframe's lines, where the art lands) and
 *                    the entrance's words in your language
 *
 * Read by client/startup/startup.js (the sign-in window's strips) and splash.js (the main
 * window's entrance).
 */
((SE) => {
  window.__seSplashKeep?.destroy();
  if (!SE) return;
  const { t } = SE;

  const GAMES_KEY = 'se-splash-games';
  const HOME_KEY = 'se-splash-home';
  const EVERY_MS = 15000;
  const MOST = 5;
  const CANDIDATES = 10; // looked at for MOST games that have art
  // The sign-in window's shape (client/loader.js SIGNIN_BOX), and which part of a wide picture a
  // strip shows, from its left (startup.css .se-strip img)
  const [BOX_W, BOX_H] = window.__seClient.signinBox;
  const FOCAL = 0.652;
  // Each kind's longest side, quality and largest kept size (storage holds about 5 MB in all)
  const HERO = { px: 2560, quality: 0.82, most: 1200 * 1024 };
  const SLICE = { px: 660, quality: 0.82, most: 200 * 1024 };
  const LOGO = { px: 1100, quality: 0.9, most: 600 * 1024 };

  let destroyed = false;
  const on = () => SE.settings?.get('startup') === 'splash';
  const read = (key) => SE.run(() => JSON.parse(localStorage.getItem(key))) || null;
  const write = (key, value) => {
    const text = JSON.stringify(value);
    if (text === localStorage.getItem(key)) return;
    try {
      localStorage.setItem(key, text);
    } catch { /* storage refused (full or blocked): the next start draws what was kept before */ }
  };

  // The picture at the first address that loads, redrawn small; crop(width, height) → its part
  // ({ x, y, w, h }). On a CPU canvas: a GPU canvas's read blacks out the window (play-bar.js)
  async function picture(urls, { px, quality, most }, crop) {
    for (const url of urls) {
      let bitmap = null;
      try {
        const response = await fetch(url);
        if (!response.ok) continue;
        bitmap = await createImageBitmap(await response.blob());
        const part = crop ? crop(bitmap.width, bitmap.height) : { x: 0, y: 0, w: bitmap.width, h: bitmap.height };
        const scale = Math.min(1, px / Math.max(part.w, part.h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(part.w * scale));
        canvas.height = Math.max(1, Math.round(part.h * scale));
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.imageSmoothingQuality = 'high';
        context.drawImage(bitmap, part.x, part.y, part.w, part.h, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL('image/webp', quality);
        canvas.width = canvas.height = 0;
        if (data.length <= most) return data;
      } catch { /* this copy can't be loaded or read: the next one */ } finally {
        bitmap?.close();
      }
    }
    return '';
  }

  // The game Home opens on, then the last played. Random's pick is another one each start
  function ranked() {
    const store = SE.appStore();
    const played = (SE.run(() => store.allApps.filter((app) => app?.rt_last_time_played > 0 && SE.isLibraryGame(app))) || [])
      .sort((a, b) => b.rt_last_time_played - a.rt_last_time_played);
    const opensOn = SE.settings.get('home') !== 'steam' && SE.settings.get('stage-source') !== 'random'
      ? SE.run(() => window.__seHomeStageParts.stageApps()[0])
      : null;
    return [...new Set([opensOn, ...played].filter(Boolean))].slice(0, CANDIDATES);
  }

  const details = (appid) => new Promise((resolve) => SE.withArtDetails(appid, resolve));

  let keeping = false;
  let keptSig = '';
  async function keepGames() {
    const apps = ranked();
    const sig = apps.map((app) => app.appid).join();
    if (keeping || !apps.length || sig === keptSig) return;
    keeping = true;
    const before = new Map((read(GAMES_KEY)?.games || []).map((game) => [game.id, game]));
    const count = Math.min(MOST, apps.length);
    const slice = (width, height) => {
      const w = Math.min(width, (height * BOX_W) / count / BOX_H);
      return { x: (width - w) * FOCAL, y: 0, w, h: height };
    };
    const games = [];
    try {
      for (const app of apps) {
        if (games.length === count || destroyed) break;
        await details(app.appid);
        const store = SE.appStore();
        const urls = SE.heroURLs(app.appid, store);
        const whole = !games.length;
        const src = `${whole ? 'whole' : count} ${urls[0] || ''}`; // what it was kept from
        const last = before.get(app.appid);
        if (last?.src === src && last.art) {
          games.push(last);
          continue;
        }
        const art = await picture(urls, whole ? HERO : SLICE, whole ? null : slice);
        if (!art) continue; // no art of its own (a non-Steam game): the next game
        games.push({
          id: app.appid, name: SE.gameName(app.appid, store), src, art,
          logo: whole ? await picture(SE.logoURLs(app.appid, store), LOGO) : '',
        });
      }
      if (destroyed) return;
      // No art from any of them (non-Steam games, offline): not tried again until the list changes
      keptSig = sig;
      if (!games.length) return;
      write(GAMES_KEY, { games });
    } finally {
      keeping = false;
    }
  }

  /* Home's places, as [left, top, width, height] of a window `w` by `h` */
  const placeOf = (el) => {
    const r = el?.getBoundingClientRect();
    return r && r.width > 8 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth
      ? [r.left, r.top, r.width, r.height].map(Math.round)
      : null;
  };
  function keepHome() {
    const before = read(HOME_KEY) || {};
    const stage = document.querySelector('.se-hs-stage');
    const at = placeOf(stage);
    const live = window.__seHomeStageParts?.live;
    const home = { ...before };
    // Only Home at its top: scrolled, or another page over it, what was last kept stays
    if (at && at[1] >= 0 && at[3] > 200 && SE.visible(stage)) {
      const logo = stage.querySelector('.se-hs-title .se-hs-logo');
      const title = live?.selected === 0 ? placeOf(logo) || placeOf(stage.querySelector('.se-hs-title')) : null;
      Object.assign(home, {
        w: innerWidth,
        h: innerHeight,
        stage: at,
        list: placeOf(document.querySelector(`.${SE.C.LeftListSizableContainer}`)),
        dock: placeOf(document.querySelector('.se-fdock')),
        cells: [...document.querySelectorAll('.se-hs-cell')].map(placeOf).filter(Boolean),
        art: Math.round(stage.querySelector('.se-hs-art')?.offsetHeight || 0),
        heroMax: stage.style.getPropertyValue('--se-hs-hero-max'),
        title: title || before.title || null,
      });
    }
    if (SE.settings.get('home') === 'steam') delete home.stage;
    const count = SE.run(() => SE.appStore().allApps.filter((app) => SE.isLibraryGame(app)).length) || 0;
    home.words = {
      back: t('Welcome back'), hello: t('Welcome'), loading: t('Loading your library'), ready: t('Ready'),
      count: count ? t.n(count, '{n} game', '{n} games', { n: count.toLocaleString(window.__seI18n?.locale) }) : home.words?.count || '',
    };
    write(HOME_KEY, home);
  }

  const keep = () => {
    keepHome();
    keepGames();
  };
  // Steam has no one event for a game played, a Home setting or a panel's size: looked at now and then
  const poll = SE.poll(keep, EVERY_MS, { active: on });
  const offSettings = SE.settings?.on(() => {
    if (on()) keep();
  });

  window.__seSplashKeep = {
    destroy() {
      destroyed = true;
      poll.disconnect();
      offSettings?.();
      delete window.__seSplashKeep;
    },
  };
})(window.__se);
