/*
 * Board panels of games (board.js adds them to its list): Favorites, Recent games, Recently added, Your games (chosen in a
 * picker, localStorage se-home-fav-pick), Random games (the library shuffled, again each time Home is left), and one for each collection
 * chosen in the Panels menu (stage-settings.js), its games as wide capsules, three
 * down (six or more in a portrait window, by its height) and 3, 6 or 9 across by the panel's width, in pages (paged.js). A capsule opens the game's
 * page; its chip is the covers' (client/library/cover-state.css, their Status chips and Show chips
 * settings): Play or Install; resting on it opens the game's hover card (game-card.js); a right click is Steam's own game menu
 * (SE.openGameMenu). Its ⋯ menu: the order (the Library's
 * ten, SE.sortOrder), the corner's value on or off: what the order sorts by, nothing for
 * Alphabetical; only the installed ones, or all; a collection's own page. Favorites and Recently
 * added are on the board by default (board.js), the rest once turned on in the Panels menu.
 *   ns.collectionPanel.typeOf(id)  a collection's panel type; .idOf(type) back, '' for another panel's
 *   ns.collectionPanel.make(type)  its panel, as FAVORITES_PANELS holds Favorites'
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { imgTag, ownPanel, paged } = ns;
  const { t } = SE;

  const GAP = 8; // stage-panels.css: between capsules (--se-space-2)
  // A portrait window has the height for more
  const rowsMost = () => paged.rowsMost(3, 320);
  const CAPSULE_W = 150; // at least this wide
  const CAPSULE_MOST = 260; // and about this at most: a bigger screen gets more across, not bigger ones
  const SHAPE = 215 / 460; // Steam's wide capsule
  // Steam's ESortOption (SE.sortOrder)
  const ALPHABETICAL = '1';
  const LAST_PLAYED = '5';
  const DATE_ADDED = '7';
  const SHUFFLED = 'shuffled'; // no order of Steam's: the source's own
  const BATCH = 108; // capsules drawn at first, and more as the last nears: a collection can hold thousands
  const KEEP_MS = 5000; // the board repaints on every Home change: the capsules are made at most this often

  const minutes = (app) => ns.playtimeOf(app).forever;
  // The games in an order; null with none to read (Steam's collections not in yet, or this one deleted)
  function gamesOf(all, sort, installed) {
    if (!all) return null;
    const apps = installed ? all.filter(SE.isInstalled) : all;
    if (sort === SHUFFLED) return apps; // the source's own order (Random games)
    // Without Steam's comparisons, found by a scan of its modules: only the other orders need them
    if (sort === LAST_PLAYED) return ns.sorted(apps, 'recent');
    if (sort === DATE_ADDED) return ns.sorted(apps, 'added');
    const compare = sort === ALPHABETICAL ? null : SE.sortOrder.compare(sort);
    return (compare && SE.run(() => apps.sort(compare))) || ns.sorted(apps, 'az');
  }

  // The covers' chip settings (client/library/cover-state.js draws those)
  const showChips = () => SE.settings?.get('cover-chips') !== 'off';
  const COMING_SOON = 13; // Steam's display_status: nothing to play or install yet
  const CHIPS = { ready: t('Play'), install: t('Install'), update: t('Downloading') };
  const CHIP_LABELS = {
    ready: (name) => t('Play {name}', { name }),
    install: (name) => t('Install {name}', { name }),
    update: (name) => t('Downloading {name}', { name }),
  };
  const queuedApps = () => {
    const feed = SE.downloadFeed;
    const ids = (SE.run(() => feed.queue()) || []).map((item) => Number(item.appid));
    const active = Number(feed?.overview?.update_appid) || 0;
    return { active, all: new Set([...ids, active]) };
  };
  function chipHTML(app, queued) {
    if (Number(app.display_status) === COMING_SOON) return '';
    const state = queued.all.has(app.appid) ? 'update' : SE.isInstalled(app) ? 'ready' : 'install';
    const label = SE.esc(CHIP_LABELS[state](app.display_name || ''));
    // The game downloading now keeps its chip in view, as on covers
    const active = app.appid === queued.active ? ' data-active' : '';
    return `<button type="button" class="se-cover-chip" data-state="${state}"${active} aria-label="${label}" data-se-tip="${SE.esc(CHIPS[state])}" data-se-tip-dir="top"${state === 'update' ? ' disabled' : ''}></button>`;
  }

  // Steam's own progress, as its covers say it (rounded down): -1 with none to get (it asks for a
  // missing one)
  const achievementsOf = (app) => {
    const progress = SE.global('appAchievementProgressCache', (c) => typeof c.GetAchievementProgress === 'function');
    return SE.run(() => (progress.BGameHasAchievements(app.appid) ? Math.floor(progress.GetAchievementProgress(app.appid)) : -1));
  };
  // Found once (the 2 s poll asks per game in Friends playing order), as util.js's appStore
  let friendStoreFound = null;
  const friendStore = () => (friendStoreFound ||= SE.global('friendStore', (f) => typeof f.GetCountFriendsInGame === 'function'));
  const friendsIn = (app) => SE.run(() => friendStore().GetCountFriendsInGame(app.appid)) || 0;
  const DATE = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const dated = (time) => (time > 0 ? { text: DATE.format(time * 1000) } : null);
  const scored = (score) => (score > 0 ? { text: String(score), tone: score >= 70 ? 'good' : score >= 50 ? 'mixed' : 'bad' } : null);

  // What each order sorts by, as a collection's List view says it (Steam's ESortOption); null: nothing
  // to say. Alphabetical has no value of its own
  const worded = (order, extra) => (app) => SE.sortLabel.of(order, app, null, extra?.(app));
  const VALUES = {
    2: worded(2, (app) => ({ ach: achievementsOf(app) })),
    4: (app) => {
      const played = minutes(app);
      return played ? { text: ns.hours(played) } : null;
    },
    5: (app) => (app.rt_last_time_played ? { text: SE.day(app.rt_last_time_played) } : null),
    6: (app) => dated(SE.run(() => app.GetCanonicalReleaseDate())),
    7: (app) => dated(app.rt_purchased_time),
    8: (app, drives) => (SE.isInstalled(app) ? SE.sortLabel.of(8, app, null, { drives }) : null),
    9: (app) => scored(app.metacritic_score),
    10: (app) => {
      const count = friendsIn(app);
      return count ? { text: t.n(count, '{n} playing', '{n} playing') } : null;
    },
    11: worded(11),
  };

  function valueHTML(app, sort, drives) {
    const label = VALUES[sort]?.(app, drives);
    if (!label) return '';
    const tone = label.fill === '100%' ? 'done' : label.tone;
    return `<span class="se-hs-cap-value"${tone ? ` data-tone="${tone}"` : ''}${label.fill ? ` style="--se-tag-fill: ${label.fill}"` : ''}>${SE.esc(label.text)}</span>`;
  }

  const capsuleHTML = (app, urls, value, queued) => {
    const name = SE.esc(app.display_name || '');
    return (
      // data-se-uninstalled: Dim uninstalled games (options/library/dim-uninstalled.css)
      `<div class="se-hs-cap" data-app="${app.appid}"${SE.isInstalled(app) ? '' : ' data-se-uninstalled'}>` +
      `<button type="button" class="se-hs-cap-open" aria-label="${name}"><span>${name}</span>` +
      `${urls.length ? imgTag(urls, 'se-hs-cap-img') : ''}</button>` +
      (queued ? chipHTML(app, queued) : '') +
      value +
      '</div>'
    );
  };

  const capsuleH = (W, cols) => Math.floor(((W - GAP * (cols - 1)) / cols) * SHAPE);
  const acrossMost = (W) => Math.max(1, Math.floor((W + GAP) / (CAPSULE_W + GAP)));

  const CHECK_MS = 2000;
  const followed = new Set(); // the panels following what they show, each its stop

  /*
   * A panel of games, as the board's panel `type`: collection `id`'s, or source()'s. title(), desc() and
   * link({ button(), refresh }) for the board's menus, words for an empty one, order its own sort;
   * shuffled: the source's order kept, no Sort by or corner value (Random games).
   */
  function gamesPanel(type, { id, source = () => ns.collectionApps(id), title, desc, words, link, order: own = ALPHABETICAL, shuffled = false }) {
    const panel = () => ns.panelOf(type);

    // capsules: a game's { id, html, art } (art: its picture's addresses)
    const cache = { at: 0, sig: '', apps: null, capsules: [], drawn: 0 };
    let limit = BATCH;
    const refresh = () => {
      cache.apps = null;
      ns.schedule();
    };
    let shown = null; // the panel's element, for its ⋯ button
    const links = () => link?.({ button: () => shown?.querySelector('[data-panel-menu]'), refresh }) || null;
    function read() {
      const opts = panel()?.opts || { sort: own, hours: 'on', installed: 'off' };
      const { installed } = opts;
      const sort = shuffled ? SHUFFLED : opts.sort;
      const hours = shuffled ? 'off' : opts.hours;
      const chips = showChips();
      const sig = `${sort}|${hours}|${installed}|${chips}`;
      if (cache.sig !== sig) limit = BATCH;
      if (cache.apps && cache.sig === sig && cache.drawn === limit && Date.now() - cache.at < KEEP_MS) return cache;
      // Each a row of its own in the profiler (SE.perfStep): a cold read of a big library is slow
      const apps = SE.perfStep('games order', () => gamesOf(source(), sort, installed === 'on'));
      const queued = chips ? queuedApps() : null;
      const drives = SE.perfStep('games drives', () => SE.sortLabel.drives(apps || []));
      const capsules = SE.perfStep('games capsules', () =>
        (apps || []).slice(0, limit).map((app) => {
          const urls = ns.wideURLs(app);
          const html = capsuleHTML(app, urls, hours === 'on' ? valueHTML(app, sort, drives) : '', queued);
          return { id: String(app.appid), html, art: urls.join() };
        }));
      return Object.assign(cache, { at: Date.now(), sig, apps, capsules, drawn: limit });
    }

    /*
     * What the panel shows changes with nothing on Home changing. A download: Steam's feed (the active
     * one's progress goes straight to its chip). A game added, removed, installed, or friends starting
     * one: polled, since Steam tells none of them to a window's script; a pass only when one changed.
     * Off the board the poll rests and the feed is let go at its next word; a paint follows both again.
     */
    const stateSig = () => {
      const sort = panel()?.opts.sort;
      const games = (source() || [])
        .map((app) => `${app.appid}${SE.isInstalled(app) ? 'i' : ''}${sort === '10' ? friendsIn(app) : ''}`)
        .join();
      return `${title()}|${games}`;
    };

    let following = null;
    function stopFollowing() {
      following?.poll?.disconnect();
      following?.unsubscribe?.();
      following = null;
      followed.delete(stopFollowing);
      SE.gameCard?.leave();
    }

    function follow(entry) {
      if (following) return;
      following = { state: stateSig(), queue: null };
      followed.add(stopFollowing);
      const onDownloads = () => {
        if (!entry.el.isConnected) {
          stopFollowing();
          return;
        }
        const { active, all } = queuedApps();
        const queue = `${active}|${[...all].sort().join()}`;
        if (following.queue !== null && queue !== following.queue) refresh();
        following.queue = queue;
        const chip = active && entry.el.querySelector(`[data-app="${active}"] > .se-cover-chip`);
        const percent = Number(SE.downloadFeed.overview?.overall_percent_complete);
        if (chip && Number.isFinite(percent)) SE.cssVar(chip, '--se-chip-progress', `${percent}%`);
      };
      following.unsubscribe = SE.downloadFeed?.subscribe(onDownloads);
      following.poll = SE.poll(() => {
        const state = stateSig();
        if (state === following.state) return;
        following.state = state;
        refresh();
      }, CHECK_MS, { active: () => entry.el.isConnected });
    }

    const rowsFor = (cols) => Math.min(rowsMost(), Math.ceil((read().apps?.length || 0) / cols) || rowsMost());
    const across = (W) =>
      Math.min(Math.max(Math.ceil(((panel()?.span || 4) / 4) * 3), Math.ceil((W + GAP) / (CAPSULE_MOST + GAP))), acrossMost(W));

    function fitGames(entry, { W, H }) {
      if (!(W > 0 && H > 0)) return;
      let cols = across(W);
      // A shorter panel: smaller capsules, more across, before fewer rows
      while (cols < acrossMost(W) && paged.height(rowsFor(cols), capsuleH(W, cols), GAP) > H + 1) cols++;
      const row = Math.min(capsuleH(W, cols), H);
      // As many rows as fit: more than rowsMost beside a taller panel
      const rows = paged.fits(H, row, GAP);
      paged.place(entry, { W, cols, rows, row, gap: GAP });
    }

    function paintGames(cell) {
      const entry = ownPanel(cell, 'se-hs-favs se-hs-paged', (el, self) => {
        el.innerHTML = paged.html(title(), { prev: t('Previous games'), next: t('More games'), back: t('Back to the first') });
        paged.wire(self);
        const appOf = (e) => {
          const id = e.target.closest('[data-app]')?.dataset.app;
          return id && self.apps.find((app) => String(app.appid) === id);
        };
        el.addEventListener('click', (e) => {
          if (paged.onClick(self, e)) return;
          if (e.target.closest('.se-hs-start')) {
            links()?.run();
            return;
          }
          const app = appOf(e);
          if (!app) return;
          const state = e.target.closest('.se-cover-chip')?.dataset.state;
          if (state === 'ready') SE.runGame(app);
          else if (state === 'install') SE.installGame(app);
          else SE.navigate(`/library/app/${app.appid}`);
        });
        // Looked up each time: the card's file can be reloaded on its own (client/shared/game-card.js)
        const leaveCard = () => SE.gameCard?.leave();
        const onEnter = (e) => {
          const app = appOf(e);
          if (app) SE.gameCard?.enter(e.target.closest('[data-app]'), app);
          else leaveCard();
        };
        el.addEventListener('pointerover', onEnter);
        el.addEventListener('pointerleave', leaveCard);
        el.addEventListener('focusin', (e) => e.target.matches(':focus-visible') && onEnter(e));
        el.addEventListener('focusout', leaveCard);
        el.addEventListener('pointerdown', leaveCard);
        el.querySelector('.se-news-track').addEventListener('scroll', leaveCard, { passive: true });
        el.addEventListener('contextmenu', (e) => {
          leaveCard();
          const app = appOf(e);
          if (!app || !SE.openGameMenu?.(app, e, { collectionId: id })) return;
          e.preventDefault();
          e.stopPropagation();
        });
      }, type);
      shown = entry.el;
      // A collection renamed, or Steam's collections in since
      const name = title();
      SE.setText(entry.el.querySelector('.se-hs-nh'), name);
      SE.attr(entry.el.querySelector('[data-panel-menu]'), 'aria-label', t('{name} settings', { name }));
      SE.attr(cell, 'aria-label', name);
      const { apps, capsules, sig } = read();
      entry.apps = apps || [];
      entry.total = entry.apps.length;
      const none = panel()?.opts.installed === 'on' ? words.notInstalled : words.none;
      // Steam's collections are in (Favorites always exists), and this one isn't among them
      const missing = ns.collectionApps('favorite') ? words.gone : t('Loading games…');
      // Nothing yet: a button for it, where the panel has one (words.start, its link's)
      const start = apps && words.start && !source()?.length ? `<button type="button" class="se-hs-start">${SE.esc(words.start)}</button>` : '';
      paged.fill(entry, capsules, {
        empty: `<span class="se-hs-empty">${SE.esc(apps ? none : missing)}${start}</span>`,
        art: '.se-hs-cap-img',
        onMove: () => SE.gameCard?.leave(),
        onNear: (near) => {
          if (!near || limit >= entry.total) return;
          limit += BATCH;
          ns.schedule();
        },
      });
      follow(entry);
      // Another order: from the first page again
      paged.restartOn(entry, sig);
      return { entry, grid: entry.el.querySelector('.se-news-track'), fit: fitGames };
    }

    return {
      get name() {
        return title();
      },
      get desc() {
        return desc();
      },
      span: 4,
      // The first of each is the default (board.js panelOpts); a shuffled panel has no order to choose
      opts: shuffled
        ? { installed: [['off', t('Off')], ['on', t('On')]] }
        : {
          sort: [own, ...SE.sortOrder.ids.filter((order) => order !== own)].map((order) => [order]),
          hours: paged.ON_OFF,
          installed: [['off', t('Off')], ['on', t('On')]],
        },
      labels: { sort: t('Sort by'), hours: t('Sort value'), installed: t('Installed only') },
      icons: { hours: 'corner-value', installed: 'drive' },
      // The Library's own orders, in the menu's place (board.js)
      lists: { sort: () => SE.sortOrder.rows() },
      link: links,
      brief: () => String(read().apps?.length || ''),
      ideal: (width, most) => {
        const cols = across(width);
        return Math.min(most, paged.height(rowsFor(cols), capsuleH(width, cols), GAP));
      },
      share: 0.5, // of the room under the header, as What's New beside it (boardShare)
      paint: paintGames,
    };
  }

  ns.stopGamePanels = () => [...followed].forEach((stop) => stop());

  /*
   * ---------- Random games: the library shuffled ----------
   * Kept while Home is the page (the board repaints on every change on Home: the capsules would jump
   * under you), shuffled anew as Home is left (stage-settings.js onHomeLeft, as the stage's Random
   * source) or from the panel's Shuffle. A game added since lands at the end; one gone drops out.
   */
  let order = null; // appids, in their drawn order
  const reshuffle = () => {
    order = null;
  };
  ns.offRandomGames?.();
  ns.offRandomGames = ns.onHomeLeft?.(() => {
    reshuffle();
    ns.schedule();
  }) || null;

  function randomGames() {
    if (!libraryIn()) return null;
    const store = ns.collectionStore();
    const games = ns.libraryGames().filter((app) => SE.isLibraryGame(app, store)); // hidden ones out
    if (!order) {
      const ids = games.map((app) => app.appid);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      order = ids;
    }
    const byId = new Map(games.map((app) => [app.appid, app]));
    const kept = new Set(order);
    return [...order.map((id) => byId.get(id)).filter(Boolean), ...games.filter((app) => !kept.has(app.appid))];
  }

  /* ---------- Your games: chosen in the picker ---------- */

  const PICKS_KEY = 'se-home-fav-pick';
  const libraryIn = () => Boolean(SE.run(() => SE.appStore().allApps.length));
  const chosenGames = () => (libraryIn() ? (SE.picker.read(PICKS_KEY) || []).map(ns.appById).filter(Boolean) : null);

  // The whole library to tick, what's chosen first
  function chooseGames(button, refresh) {
    if (!button) return;
    const library = ns.sorted(ns.libraryGames(), 'az'); // once: the search filters it at each letter
    // Read as a row is drawn, not for the whole library
    const row = (app) => ({
      id: String(app.appid),
      name: app.display_name,
      get sub() {
        return ns.hoursText(app);
      },
      get img() {
        return SE.coverURLs(app, SE.appStore());
      },
    });
    SE.picker.open(button, {
      key: PICKS_KEY,
      title: t('Choose games'),
      placeholder: t('Search your library'),
      empty: t('Loading games…'),
      clearable: true,
      defaults: () => [],
      onChange: refresh,
      items: (q) => {
        const chosen = new Set(SE.picker.read(PICKS_KEY) || []);
        const found = library.filter((app) => !q || String(app.display_name || '').toLowerCase().includes(q));
        const mine = found.filter((app) => chosen.has(String(app.appid)));
        const rest = found.filter((app) => !chosen.has(String(app.appid)));
        return [
          { label: t('Chosen'), rows: mine.map(row) },
          { label: mine.length ? t('Library') : '', rows: rest.map(row) },
        ];
      },
    });
  }

  /* ---------- Their place on the board (board.js) ---------- */

  ns.FAVORITES_PANELS = {
    fav: gamesPanel('fav', {
      id: 'favorite',
      title: () => t('Favorites'),
      desc: () => t('Your favorite games as capsules'),
      words: { none: t('No favorites yet: right-click a game to add it'), notInstalled: t('None of your favorites is installed') },
    }),
    recent: gamesPanel('recent', {
      source: () => (libraryIn() ? ns.recentApps() : null),
      order: LAST_PLAYED,
      title: () => t('Recent games'),
      desc: () => t('What you played last'),
      words: { none: t('No games played yet'), notInstalled: t('None of your recent games is installed') },
    }),
    added: gamesPanel('added', {
      source: () => (libraryIn() ? ns.addedApps() : null),
      order: DATE_ADDED,
      title: () => t('Recently added'),
      desc: () => t('The newest games in your library'),
      words: { none: t('No games added yet'), notInstalled: t('None of your newest games is installed') },
    }),
    random: gamesPanel('random', {
      source: randomGames,
      shuffled: true,
      title: () => t('Random games'),
      desc: () => t('Your library shuffled, new each time you come back to Home'),
      words: { none: t('No games in your library yet'), notInstalled: t('None of these games is installed') },
      link: ({ refresh }) => ({ name: t('Shuffle'), icon: 'refresh', run: () => { reshuffle(); refresh(); } }),
    }),
    picks: gamesPanel('picks', {
      source: chosenGames,
      title: () => t('Your games'),
      desc: () => t('Games you choose yourself'),
      words: { none: t('No games chosen yet'), notInstalled: t('None of your games is installed'), start: t('Choose games') },
      link: ({ button, refresh }) => ({ name: t('Choose games'), icon: 'plus', run: () => chooseGames(button(), refresh) }),
    }),
  };

  // Encoded: the type goes into attributes and selectors, and an id can be any text
  const PREFIX = 'col-';
  const typeOf = (id) => PREFIX + encodeURIComponent(id);
  const idOf = (type) => {
    if (typeof type !== 'string' || !type.startsWith(PREFIX)) return '';
    return SE.run(() => decodeURIComponent(type.slice(PREFIX.length))) || '';
  };

  function make(type) {
    const id = idOf(type);
    const count = () => ns.collectionApps(id)?.length;
    return gamesPanel(type, {
      id,
      title: () => ns.collectionName(id) || t('Collection'),
      desc: () => (count() == null ? t('Collection') : t.n(count(), 'Collection · {n} game', 'Collection · {n} games', { n: count().toLocaleString() })),
      words: { gone: t('This collection is gone'), none: t('No games in this collection yet'), notInstalled: t('None of these games is installed') },
      link: () =>
        (ns.collectionName(id)
          ? { name: t('Open collection'), icon: 'folder', run: () => SE.navigate(`/library/collection/${encodeURIComponent(id)}`) }
          : null),
    });
  }

  ns.collectionPanel = { typeOf, idOf, make };
})(window.__se);
