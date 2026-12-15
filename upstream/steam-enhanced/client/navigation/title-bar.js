/*
 * Navigation, part 4 of 6 (window.__seNavParts; client/navigation/title-bar-search.js names the
 * parts): the game list's header in the title bar (the "Steam Enhanced" lockup with the list's
 * total, the hide-list toggle, back to top), the list's edges and resize handle, the search's
 * place in the title bar, and the avatar's status ring.
 */
((SE) => {
  const ns = window.__seNavParts;
  if (!ns) return;
  const { C, t } = SE;

  /*
   * Geometry (the list's edges, the title bar's lockup and status buttons, the view toggles) is
   * read only after something that can move it: a watched box resizing, the window resizing, or
   * a different list, title bar or list state. The rail's pass runs on every class change in
   * the window; the other passes reuse the last reads, so they force no layout. The reads come
   * from the next rendering (SE.rectsOf, requestGeometry) and run the pass again: made in the
   * pass, after its own writes, they forced a layout of them (~40-50 ms each at startup).
   */
  let geometryDirty = true;
  let geometryKey = [];
  const markGeometry = () => {
    geometryDirty = true;
    ns.schedule();
  };
  let sizeObserver;
  const watchedSizes = new Set();
  const watchSize = (el) => {
    if (!el || watchedSizes.has(el) || !window.ResizeObserver) return;
    sizeObserver ??= new ResizeObserver(markGeometry);
    for (const old of watchedSizes) {
      if (old.isConnected) continue;
      sizeObserver.unobserve(old);
      watchedSizes.delete(old);
    }
    watchedSizes.add(el);
    sizeObserver.observe(el);
  };
  let listRect = null;
  let titleMetrics = null;
  let geometryRead = null; // SE.rectsOf's handle while the rects are on their way

  // Game list header metrics and collapse toggle
  const LIST_SELECTOR = `.${C.GameListHomeAndSearch_Container}`;
  const HIDE_KEY = SE.columns.list.hiddenKey;
  const VIEW_COUNT_KEY = 'se-view-count';
  /* The game-type menu's last total, mirrored to storage for the next start */
  let lastViewCount = null;

  let listToggleBtn;
  // Scroll-to-top tile at the list header's right edge, always shown while the list shows.
  let topBtn;
  /*
   * The game list's scroller: Steam's react-virtualized list (its library's own, stable class names).
   * Not whatever in the list fires a scroll: its resize watcher (.resize-triggers' expand and
   * contract boxes, hidden, list-sized) is kept scrolled on purpose, so one of those was taken and
   * scrolled to the top instead of the list.
   */
  const LIST_SCROLLER = '.ReactVirtualized__List';
  /* Until measured: the rail's width, plus the fixed list width (--se-list-w) */
  let listRight = 410;
  /* The game list's header lockup (the Steam button's face while the list shows) */
  let listBrand;

  /* The saved choice. Read once; updates go to memory and storage together */
  let listHidden = SE.run(() => localStorage.getItem(HIDE_KEY)) === '1'; // unreadable storage: shown

  /*
   * Small windows (1000 px and under) hide the list (client/shared/window-fold.js). The
   * toggle shows it there until the window crosses the breakpoint; the saved choice is only
   * changed on a big window, and comes back once the window grows again.
   */
  const listFold = SE.windowFold(SE.columns.list.foldAt, markGeometry);

  const isFoldedAway = () => (listFold.small ? !listFold.held : listHidden);
  // A search's results are the list: it shows while there's a search, whatever the choice
  const isListHidden = () => isFoldedAway() && !ns.search.showsResults();

  const toggleListHidden = () => {
    if (ns.search.showsResults()) {
      ns.search.dismissResults();
      if (isFoldedAway()) return; // it was only out for the search
    }
    if (listFold.small) {
      listFold.toggle();
      return;
    }
    listHidden = !listHidden;
    try {
      localStorage.setItem(HIDE_KEY, listHidden ? '1' : '0');
    } catch { /* storage refused (full or blocked): kept in memory only */ }
  };

  // The list's width is --se-list-w in CSS; only its edges are tracked here. Its resize handle
  // (client/shared/column-resize.js) rides on whichever list is showing; the "Game list width"
  // setting's Adjustable file shows it and makes the dragged width count.
  let listResize = null;
  const syncListHandle = (list, visible) => {
    const host = visible ? list.closest(`.${C.LeftListSizableContainer}`) : null;
    if (!host) {
      listResize?.handle.remove();
      return;
    }
    listResize ??= SE.columnResize?.({
      ...SE.columns.list,
      label: t('Resize game list'),
      // The host it sits on now: Steam remounts the list, and the handle moves with it
      measure: () => listResize.handle.parentElement?.getBoundingClientRect().width || 0,
    });
    if (listResize && listResize.handle.parentElement !== host) host.appendChild(listResize.handle);
  };

  const applyListEdgeVars = () => {
    for (const el of [listToggleBtn, topBtn, document.querySelector('.se-sidebar-icons')]) {
      SE.cssVar(el, '--se-list-right', `${listRight}px`);
    }
  };

  let countCache = { at: 0, count: null };

  /*
   * The title bar's lockup (mark, "Steam Enhanced", and under it the list's total while the
   * list shows), drawn over
   * Steam's own button, which title-bar.css stretches to the lockup's width so clicks,
   * hover and the Steam menu stay Steam's. Its width (it follows the font) is measured with the
   * title bar (requestGeometry) and written only when it changes.
   */
  function placeListBrand(topBar, stat = '') {
    if (!topBar) {
      listBrand?.remove();
      return;
    }
    if (!listBrand) {
      listBrand = SE.el('span', 'se-list-brand');
      listBrand.setAttribute('aria-hidden', 'true');
      listBrand.innerHTML =
        '<span class="se-list-brand-mark"></span>' +
        '<span class="se-list-brand-text">' +
          '<span class="se-list-brand-word">Steam <em>Enhanced</em></span>' +
          '<span class="se-list-brand-stat"></span>' +
        '</span>';
    }
    // The game list's total under the wordmark ("4,409"), while the list shows
    // Returns whether the lockup changed: its width needs a new read
    let changed = false;
    const statNode = listBrand.querySelector('.se-list-brand-stat');
    if (statNode.textContent !== stat) {
      statNode.textContent = stat;
      changed = true;
    }
    if (listBrand.parentElement !== topBar) {
      topBar.appendChild(listBrand);
      changed = true;
    }
    return changed;
  }

  // SE.chromeVars skips a value it already holds
  function writeListBrandWidth(width) {
    if (!width) return;
    SE.chromeVars.set('--se-list-brand-w', `${width}px`);
  }

  function totalLibraryGameCount() {
    if (Date.now() - countCache.at < 5000) return countCache.count;
    const apps = SE.global('appStore', (store) => Array.isArray(store.allApps))?.allApps;
    const collections = SE.global('collectionStore');
    const count = apps ? apps.filter((app) => SE.isLibraryGame(app, collections)).length : null;
    countCache = { at: Date.now(), count };
    return count;
  }

  // The Games collection's name in the client's language: the list's view name while only games show
  const gamesViewName = () =>
    SE.run(() => SE.global('collectionStore').appTypeCollectionMap.get('type-games').displayName) || null;

  const resolveSelfPersona = () =>
    SE.global('g_FriendsUIApp')?.FriendStore?.self?.persona || SE.global('friendStore')?.self?.persona || null;

  // The avatar's status ring (at the rail's foot), from your persona.
  function syncAccountStatus() {
    const account = document.querySelector(`.${C.FocusNavigationRoot_TitleBarControls} .${C.AccountMenu}`);
    if (!account) return;
    const persona = resolveSelfPersona();
    let status = '';
    if (persona) {
      status = persona.is_ingame
        ? 'ingame'
        : persona.is_online
          ? persona.is_awayOrSnooze
            ? 'away'
            : 'online'
          : 'offline';
    } else if (account.classList.contains('ingame')) {
      status = 'ingame';
    } else if (account.classList.contains('online')) {
      status = 'online';
    }
    SE.attr(account, 'data-se-status', status || null);
    // Under the avatar (nav-rail.css, "Under avatar"): your name, your Steam Wallet's balance
    // (blurred until pointed at), or both, the name on top. Wallet alone shows the name while
    // Steam has no balance to show.
    const mode = SE.settings?.get('avatar-name');
    const wallet = mode === 'wallet' || mode === 'both' ? walletBalance() : '';
    const name = persona?.m_strPlayerName || '';
    SE.attr(account, 'data-se-name', (mode === 'wallet' && wallet ? '' : name) || null);
    SE.attr(account, 'data-se-wallet', wallet || null);
    if (persona) rememberEntrance(persona, account);
  }

  /*
   * What the main window's Logo entrance shows on the next start (client/loader.js reads it under
   * ENTRANCE_KEY before anything of Steam's has loaded): your name and avatar for its greeting,
   * your library's and online friends' counts for its status line, and those words in your
   * language. Looked at every ENTRANCE_EVERY_MS at most, written only when it changed.
   */
  const ENTRANCE_KEY = 'se-entrance-who'; // client/loader.js reads it (not 'se-entrance': settings.js takes that one over)
  const ENTRANCE_EVERY_MS = 10000;
  let entranceAt = 0;
  let entranceSaved = SE.run(() => localStorage.getItem(ENTRANCE_KEY)) || '';

  // Your online friends, or null while Steam's friends list isn't there
  const onlineFriends = () =>
    SE.run(() => {
      // Steam's list, as client/friends/list/friends-list.js reads it
      const friends = SE.global('g_FriendsUIApp', (app) => app.FriendStore)?.FriendStore?.all_friends;
      if (!friends) return null;
      let online = 0;
      for (const friend of friends) if (friend?.persona?.is_online) online++;
      return online;
    }) ?? null;
  function rememberEntrance(persona, account) {
    const now = Date.now();
    if (now - entranceAt < ENTRANCE_EVERY_MS) return;
    entranceAt = now;
    // What's saved now, read fresh: early in a start Steam hasn't everything yet (the friends
    // list comes late), and an empty read must never wipe a good one
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(ENTRANCE_KEY));
    } catch { /* nothing saved, or unreadable */ }
    if (!saved || typeof saved !== 'object') saved = {};
    const keep = (value, last) => value ?? last ?? null;
    const next = JSON.stringify({
      name: persona?.m_strPlayerName || saved.name || null,
      avatar: account?.querySelector('img')?.src || saved.avatar || null,
      games: keep(lastViewCount ?? totalLibraryGameCount(), saved.games),
      friends: keep(onlineFriends(), saved.friends),
      words: {
        morning: t('Good morning'),
        afternoon: t('Good afternoon'),
        evening: t('Good evening'),
        night: t('Up late'),
        updated: t('Updated to'),
        games: t('games'),
        friends: t('friends online'),
        anniversary: t('Happy Steam anniversary'),
        yearOnSteam: t('year on Steam'),
        yearsOnSteam: t('years on Steam'),
        sale: t('Steam sale'),
        wishlistSale: t('wishlist games on sale'),
      },
    });
    if (next === entranceSaved) return;
    entranceSaved = next;
    try {
      localStorage.setItem(ENTRANCE_KEY, next);
    } catch { /* storage refused (full or blocked): the next start greets without it */ }
  }

  /*
   * Special days for the Logo entrance's status line (client/loader.js coverWords), kept under
   * DAYS_KEY for your account: when you joined Steam (your profile's "member since", read once)
   * and how many of your wishlist's games are discounted (read every DAYS_EVERY_MS, the first
   * DAYS_DELAY_MS after the theme loads, so it never adds to a start). The wishlist is read in
   * batches of WISHLIST_BATCH, at most WISHLIST_MAX games. A failed read keeps the last one.
   */
  const DAYS_KEY = 'se-entrance-days';
  const DAYS_EVERY_MS = 6 * 60 * 60 * 1000;
  const DAYS_DELAY_MS = 30000;
  const WISHLIST_MAX = 500;
  const WISHLIST_BATCH = 100;
  let daysTimer = 0;
  let daysOn = false;
  const selfSteamId = () =>
    SE.run(() => {
      const id = SE.global('g_FriendsUIApp')?.FriendStore?.self?.steamid ?? resolveSelfPersona()?.m_steamid;
      return id?.ConvertTo64BitString?.() || null;
    }) ||
    SE.run(() => SE.global('App').m_CurrentUser.strSteamID) ||
    null;
  const countryCode = () => SE.run(() => SE.global('App').m_CurrentUser.strCountryCode) || 'US';
  const readDays = () => {
    try {
      const days = JSON.parse(localStorage.getItem(DAYS_KEY));
      return days && typeof days === 'object' ? days : {};
    } catch {
      return {};
    }
  };
  // Your profile's "member since" (its XML; your own reads even when private), as a time
  async function memberSince(id) {
    const response = await fetch(`https://steamcommunity.com/profiles/${id}/?xml=1`, { credentials: 'include' });
    if (!response.ok) return null;
    const xml = new DOMParser().parseFromString(await response.text(), 'text/xml');
    const at = Date.parse(xml.querySelector('memberSince')?.textContent?.trim() || '');
    return Number.isFinite(at) ? at : null;
  }
  // Your wishlist's games, and how many of them are discounted now
  async function wishlistSale(id) {
    const response = await fetch(`https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=${id}`, { credentials: 'omit' });
    if (!response.ok) return null;
    const items = (await response.json())?.response?.items || [];
    const ids = items.map((item) => item?.appid).filter(Number.isFinite).slice(0, WISHLIST_MAX);
    let count = 0;
    for (let i = 0; i < ids.length; i += WISHLIST_BATCH) {
      const input = {
        ids: ids.slice(i, i + WISHLIST_BATCH).map((appid) => ({ appid })),
        context: { language: 'english', country_code: countryCode() },
        data_request: {},
      };
      const prices = await fetch(
        `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`,
        { credentials: 'omit' },
      );
      if (!prices.ok) return null;
      for (const item of (await prices.json())?.response?.store_items || []) {
        if (item?.best_purchase_option?.discount_pct > 0) count++;
      }
    }
    return { count, total: ids.length, at: Date.now() };
  }
  async function rememberDays() {
    const id = selfSteamId();
    if (!id) return;
    const days = readDays();
    if (days.id !== id) {
      for (const key of Object.keys(days)) delete days[key];
      days.id = id;
    }
    if (!Number.isFinite(days.since)) {
      const since = await memberSince(id).catch(() => null);
      if (since) days.since = since;
    }
    const sale = await wishlistSale(id).catch(() => null);
    if (sale) days.sale = sale;
    try {
      localStorage.setItem(DAYS_KEY, JSON.stringify(days));
    } catch { /* storage refused (full or blocked): the next start shows the usual line */ }
  }
  function watchDays() {
    daysOn = true;
    clearTimeout(daysTimer);
    const tick = () => {
      rememberDays().catch(() => {}).finally(() => {
        if (daysOn) daysTimer = setTimeout(tick, DAYS_EVERY_MS);
      });
    };
    daysTimer = setTimeout(tick, DAYS_DELAY_MS);
  }

  let offSettings = null;

  // Steam's current user's balance as it writes it ("$12.40"; empty while unknown)
  const walletBalance = () =>
    String(SE.run(() => SE.global('App').GetCurrentUser().strAccountBalance) ?? SE.run(() => SE.global('App').m_CurrentUser.strAccountBalance) ?? '');

  // The list's rect, re-read only when the geometry key or a watched size says it moved
  function readListGeometry(hidden, downloadsList, list, topBar) {
    watchSize(list);
    watchSize(topBar?.querySelector(`.${C.FocusNavigationRoot_TitleBarControls}`));

    const key = [hidden, !!downloadsList, list, topBar];
    if (key.some((part, i) => part !== geometryKey[i])) {
      geometryKey = key;
      geometryDirty = true;
      // The list hidden or gone: nothing to wait for
      if (!list || hidden) listRect = null;
    }
    const rect = listRect;
    const isVisible = !!rect && rect.width > 0 && rect.height > 0;
    if (isVisible) {
      listRight = Math.round(rect.right);
    }
    return { isVisible };
  }

  /*
   * The list's rect and the title bar's (its lockup, Steam's button, the status buttons), from
   * the next rendering, then the pass again with them. One read in flight; a change meanwhile
   * asks again once it lands.
   */
  function requestGeometry(list, hidden, topBar) {
    if (geometryRead) return;
    geometryDirty = false;
    const brand = listBrand?.isConnected ? listBrand : null;
    const steam = topBar?.querySelector(`.${C.RootMenuBar}`) || null;
    const controls = topBar?.querySelector(`.${C.FocusNavigationRoot_TitleBarControls}`) || null;
    const parts = [list && !hidden ? list : null, brand, steam, controls];
    const els = parts.filter(Boolean);
    if (!els.length) {
      listRect = null;
      titleMetrics = null;
      return;
    }
    geometryRead = SE.rectsOf(els, (rects) => {
      geometryRead = null;
      const rectOf = (el) => (el ? rects[els.indexOf(el)] || null : null);
      const [listBox, brandBox, steamBox, controlsBox] = parts.map(rectOf);
      listRect = listBox;
      titleMetrics = topBar ? titleMetricsOf(brandBox, steamBox, controlsBox) : null;
      ns.schedule();
    });
  }

  // The view's game count on the list header's picker; returns the lockup's stat text
  function syncListCount(list, isVisible, downloadsList) {
    const picker = list?.querySelector(`.${C.MenuHeader}`);
    let statText = '';
    if (picker) {
      const rawDigits =
        picker.querySelector(`.${C.AppCount}`)?.textContent.replace(/[^\d]/g, '') || '';
      let count = rawDigits ? Number(rawDigits) : null;
      // Steam's view name is its Games collection's localized name when only games are shown
      const viewLabel = (picker.querySelector(`.${C.ViewName}`)?.firstChild?.textContent || '').trim();

      if (count === null && lastViewCount === null) {
        const cached = SE.run(() => localStorage.getItem(VIEW_COUNT_KEY)); // unreadable: the default stands
        if (cached) lastViewCount = Number(cached);
      }
      if (count === null) count = lastViewCount;
      if (count === null && viewLabel && viewLabel === gamesViewName()) {
        count = totalLibraryGameCount();
      }
      SE.attr(picker, 'data-se-count', count === null ? null : count.toLocaleString('en'));
      if (count !== null && isVisible && !downloadsList) {
        statText = count.toLocaleString('en');
      }
    }
    return statText;
  }

  function placeListToggle(topBar) {
    if (!listToggleBtn) {
      listToggleBtn = document.createElement('button');
      listToggleBtn.type = 'button';
      listToggleBtn.className = 'se-list-toggle se-sidebar-tip';
      listToggleBtn.addEventListener('click', () => {
        toggleListHidden();
        ns.schedule();
      });
    }

    // The rail's corner on every page (client/navigation/title-bar.css), so the page
    // icons under it never move
    if (topBar) {
      if (listToggleBtn.parentElement !== topBar) topBar.appendChild(listToggleBtn);
    } else {
      listToggleBtn.remove();
    }
  }

  function placeTopButton(topBar, onLibraryRoute, isVisible) {
    if (!topBtn) {
      topBtn = document.createElement('button');
      topBtn.type = 'button';
      topBtn.className = 'se-list-top se-sidebar-tip';
      topBtn.setAttribute('aria-label', t('Scroll to top'));
      topBtn.addEventListener('click', () => {
        const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        document.querySelector(`${LIST_SELECTOR} ${LIST_SCROLLER}`)?.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      });
    }

    // The list header's last tile, at the list column's right edge (title-bar.css)
    if (topBar && onLibraryRoute && isVisible) {
      if (topBtn.parentElement !== topBar) topBar.appendChild(topBtn);
    } else {
      topBtn.remove();
    }
  }

  function syncGameList() {
    const hidden = isListHidden();
    document.body.classList.toggle('se-list-hidden', hidden);

    const downloadsList = window.__seDownloads?.library;
    const list = downloadsList || document.querySelector(LIST_SELECTOR);
    const topBar = document.querySelector(`.${C.TopBar}`);
    const { isVisible } = readListGeometry(hidden, downloadsList, list, topBar);

    syncListHandle(list, isVisible);
    if (isVisible !== document.body.hasAttribute('data-se-list')) {
      document.body.toggleAttribute('data-se-list', isVisible);
    }

    const statText = syncListCount(list, isVisible, downloadsList);

    const onLibraryRoute = /^\/library/.test(ns.currentRoutePath()) || !!list;
    placeListToggle(topBar);
    placeTopButton(topBar, onLibraryRoute, isVisible);

    SE.mark(listToggleBtn, 'aria-label', hidden ? t('Show game list') : t('Hide game list'));
    SE.mark(listToggleBtn, 'aria-pressed', String(hidden));
    applyListEdgeVars();
    // A new total changes the lockup's width
    const restated = placeListBrand(topBar, statText);
    watchSize(listBrand?.isConnected ? listBrand : null);
    // The geometry to read again (a new total changes the lockup's width): from the next
    // rendering, after every write above; this pass goes on with the last reads
    if (restated) geometryDirty = true;
    if (geometryDirty) requestGeometry(list, hidden, topBar);
    const metrics = titleMetrics;
    writeListBrandWidth(metrics?.brandWidth);
    syncTitleBar(metrics, isVisible);
    // The toggles go in the search's views slot (title-bar.css places it); over a Store or Community
    // page they don't show, and a slot kept for them would hold Ctrl+K away from Filters
    const views = list?.querySelector(`.${C.CheckboxWithImage}`)?.parentElement?.parentElement;
    ns.search.syncViews(isVisible && !downloadsList && !SE.browserShown() ? views : null);
  }

  /*
   * The search's place, measured: the middle of the title bar between what the list header
   * holds (the game list's column, or the Steam button) and the status
   * buttons, centred when there is room. Written only when it changes, for the title bar and
   * the list's header (SE.chromeVars): the game-type chip and Steam's Filters panel, inside the
   * list, line up with it.
   */
  const TITLE_GAP = 12;
  const SEARCH_MIN = 240;
  const SEARCH_MAX = 600;

  /*
   * The title bar's measures, from the lockup's, Steam's button's and the status buttons' rects
   * (requestGeometry). Steam's button sits under the lockup at its width (title-bar.css), so it
   * counts only when the lockup doesn't.
   */
  function titleMetricsOf(brand, steamBox, controls) {
    const steam = brand?.width ? null : steamBox;
    return {
      brandWidth: brand?.width ? Math.ceil(brand.width) : 0,
      left: brand?.width ? brand.right : steam?.width ? steam.right : 0,
      right: controls?.width ? controls.left : innerWidth,
    };
  }

  function syncTitleBar(metrics, listVisible) {
    if (!metrics) {
      SE.chromeVars.set('--se-title-search-x', null);
      SE.chromeVars.set('--se-title-search-w', null);
      return;
    }
    const start = listVisible ? listRight : metrics.left;
    const end = metrics.right;
    const room = end - start - 2 * TITLE_GAP;
    const width = Math.round(Math.max(SEARCH_MIN, Math.min(SEARCH_MAX, room)));
    const x = Math.round(
      Math.max(start + TITLE_GAP, Math.min((innerWidth - width) / 2, end - TITLE_GAP - width))
    );

    SE.chromeVars.set('--se-title-search-x', `${x}px`);
    SE.chromeVars.set('--se-title-search-w', `${width}px`);
  }

  /* The game-type menu's total, from its rows (client/navigation/title-bar-tips.js) */
  function setViewCount(total) {
    if (total === lastViewCount) return;
    lastViewCount = total;
    try {
      localStorage.setItem(VIEW_COUNT_KEY, String(total));
    } catch { /* storage refused (full or blocked): kept in memory only */ }
    ns.schedule();
  }

  function cleanup() {
    geometryDirty = true;
    geometryRead?.cancel();
    geometryRead = null;
    syncTitleBar(null, false);
    placeListBrand(null);
    SE.chromeVars.set('--se-list-brand-w', null);
    listToggleBtn?.remove();
    topBtn?.remove();
    listResize?.handle.remove();
    SE.cssVar(document.querySelector('.se-sidebar-icons'), '--se-list-right', null);
    const account = document.querySelector(`.${C.FocusNavigationRoot_TitleBarControls} .${C.AccountMenu}`);
    for (const name of ['data-se-status', 'data-se-name', 'data-se-wallet']) SE.attr(account, name, null);
    SE.attr(document.querySelector(`${LIST_SELECTOR} .${C.MenuHeader}`), 'data-se-count', null);
    document.body?.classList.remove('se-list-hidden');
    document.body?.removeAttribute('data-se-list');
  }

  Object.assign(ns, { LIST_SELECTOR, resolveSelfPersona });
  ns.titleBar = {
    sync() {
      syncGameList();
      syncAccountStatus();
    },
    setViewCount,
    cleanup,
    start() {
      addEventListener('resize', markGeometry);
      // "Under avatar" switched (name or wallet): the label changes at once, not on the next pass
      offSettings ??= SE.settings?.on(() => syncAccountStatus()) || null;
      if (SE.settings?.get('startup') === 'sparks') watchDays(); // the Logo entrance's status line
    },
    destroy() {
      offSettings?.();
      offSettings = null;
      daysOn = false;
      clearTimeout(daysTimer);
      sizeObserver?.disconnect();
      watchedSizes.clear();
      removeEventListener('resize', markGeometry);
      cleanup();
      listFold.destroy();
      listResize?.destroy();
      listResize = null;
    },
  };
})(window.__se);
