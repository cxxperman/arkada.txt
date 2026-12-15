/*
 * Demand-paged News Hub feed for Library Home What's New carousel, and through it the theme's own
 * What's New and Announcements (SE.news). It stands in for Steam's list, so it applies Steam's
 * What's New choices itself: show less / more from a game, only product updates, hidden games.
 */
((SE) => {
  const { C } = SE;
  window.__seNewsHub?.destroy?.();

  const WINDOW_SECONDS = 7 * 24 * 60 * 60;
  const CARD_BATCH = 24;
  const ACTIVE_MS = 800;
  // Steam's event types. Only product updates: small, regular and major updates
  const UPDATE_TYPES = new Set([12, 13, 14]);
  // All that shows of a game shown less: its release, major updates and DLC
  const LESS_TYPES = new Set([10, 14, 15]);
  // A post of a game shown more sorts as if it were this much newer
  const MORE_LEAD = 12 * 60 * 60;
  // Batches loaded on top of the first, per refresh, when the choices leave less than one to show
  const MAX_REFILLS = 8;
  // Waits before asking again when a request fails, or your games' feed comes back empty
  const RETRY_MS = [5000, 15000, 45000, 120000];
  const EVENT_TYPES = '9,10,11,12,13,14,15,16,20,21,22,23,24,25,26,27,28,29,31,32,34,35';
  const CAROUSEL_SELECTOR = `.${C.EventRowCarousel}, [class*="EventRowCarousel"]`;
  const CONTAINER_SELECTOR = `.${C.UpdatesContainer}`;

  const state = (window.__seNewsHub = {
    events: new Map(),
    documents: new Map(),
    feeds: [],
    busy: false,
    loaded: false,
    shown: false, // a list has been in since Home opened (state.loaded drops while a refresh asks)
    stopped: false,
    refills: 0,
    refilling: false,
    // To be asked again soon (retryLater): what's missing may only be late
    retrying: false,
    activeUntil: 0,
    // The next batch, for the theme's What's New nearing its last page (SE.news.changed tells it's
    // in): only posts it shows, wants(type) its own filter
    more: (wants) => {
      if (canLoad() && state.waiting(wants)) pumpFeed(true, wants);
    },
    // Your games' posts listed but not loaded yet, for the theme's What's New's total
    waiting: (wants) => wantedDocuments(wants).length,
    // Your games' posts are in: no request failed, and their list isn't an empty one that may only be
    // late (SE.news shows the last kept ones until then)
    settled: () => state.loaded && !state.error && !libraryEmpty(),
    // A game's lead in seconds (MORE_LEAD, or none): the theme's What's New sorts with it too
    lead: (appid) => (appsShowing('More').includes(Number(appid)) ? MORE_LEAD : 0),
  });

  const savedCaps = new Map();
  // The event store's methods the hub stands in for, by its own names
  const PATCHES = { news: 'GetLibraryHomeBestEventsForUser', takeovers: 'GetTakeOverEvents', status: 'GetWhatsNewEvents' };
  const originals = {};
  const wrappers = {};
  const emptySince = new WeakMap();
  const skippedGids = new Set();
  // Listed posts Steam has no model for: left out until the next refresh
  const unresolved = new Set();

  let emptyTimer;
  let lastFullScanAt = -Infinity;
  let owner;
  let eventStore;
  let partnerStore;
  let initPoll;
  let refreshTimer;
  let retryTimer;
  let retries = 0;
  const REFRESH_MS = 10 * 60 * 1000;
  let observer;
  let nativeHost;
  let nativeComponent;

  const nowSeconds = () => Math.floor(Date.now() / 1000);

  const ownedLibraryAppIds = () =>
    new Set(
      (owner?.appStore?.allApps || [])
        .filter(app => app.appid > 0 && app.BIsOwned?.() && !app.BIsBorrowed?.())
        .map(app => app.appid)
    );

  const isWithinWindow = (entry) => {
    const current = nowSeconds();
    return entry.time >= current - WINDOW_SECONDS && entry.time <= current;
  };

  // The games shown 'Less' or 'More' (Steam's events store)
  const appsShowing = (which) => SE.run(() => eventStore[`GetAppsShowing${which}`]()) || [];

  // What Steam's choices let through. Steam's official posts (not from the library feed) always pass
  function choiceFilter() {
    const less = new Set(appsShowing('Less'));
    const onlyUpdates = Boolean(SE.run(() => owner.settingsStore.clientSettings.library_whats_new_show_only_product_updates));
    const collections = SE.global('collectionStore');
    return ({ library, appid, type }) => {
      if (!library) return true;
      if (onlyUpdates && !UPDATE_TYPES.has(type)) return false;
      if (less.has(appid) && !LESS_TYPES.has(type)) return false;
      return !SE.run(() => collections.BIsHidden(appid));
    };
  }

  function visibleModels() {
    const chosen = choiceFilter();
    const more = new Set(appsShowing('More')); // read once a pass, not once a post
    return [...state.events.values()]
      .filter(entry => isWithinWindow(entry) && !skippedGids.has(String(entry.model.GID)) && chosen(entry))
      .map(({ time, model }) => ({ model, rank: time + (more.has(Number(model.appid)) ? MORE_LEAD : 0) }))
      .sort((a, b) => b.rank - a.rank)
      .map(entry => entry.model);
  }

  const canLoad = () =>
    state.loaded && !state.refilling && !state.busy && !state.error && !state.stopped && !isFeedExhausted();

  // The choices left less than a batch to show: load the next one
  function refill(shown) {
    if (shown >= CARD_BATCH || state.refills >= MAX_REFILLS || !canLoad()) return;
    state.refills++;
    // Several readers ask in one go: one batch for them all
    state.refilling = true;
    queueMicrotask(() => {
      state.refilling = false;
      pumpFeed(true);
    });
  }

  const pendingDocuments = () =>
    [...state.documents.entries()]
      .filter(([id, doc]) => !state.events.has(id) && !unresolved.has(id) && isWithinWindow(doc))
      .sort((a, b) => b[1].time - a[1].time);

  function wantedDocuments(wants) {
    const chosen = choiceFilter();
    return pendingDocuments().filter(([, doc]) => doc.library && chosen(doc) && wants(doc.type));
  }

  const isFeedExhausted = () => state.feeds.every(feed => feed.done) && !pendingDocuments().length;
  const isUserActive = () => Date.now() < state.activeUntil;

  const homeScope = () => document.querySelector('.LibraryHome')?.parentElement;
  const findCarousel = () => homeScope()?.querySelector(CAROUSEL_SELECTOR);
  const findScrollArea = () => findCarousel()?.querySelector('[role="list"]');

  function isScrolledNearEnd() {
    const area = findScrollArea();
    return (
      !!area &&
      area.clientWidth > 0 &&
      area.scrollWidth - area.clientWidth - Math.abs(area.scrollLeft) <= area.clientWidth * 1.5
    );
  }

  // A new array makes Steam's observers re-render What's New (and re-ask our wrappers).
  function notifyEventStore() {
    const list = eventStore?.m_vecHomeBestEventsForUser;
    if (Array.isArray(list)) eventStore.m_vecHomeBestEventsForUser = [...list];
  }

  function patchNativeCap() {
    if (state.stopped) return;
    const scope = homeScope();
    if (!scope) return;
    if (
      nativeHost &&
      scope.contains(nativeHost) &&
      nativeComponent?.k_MaxSmallCapsToShow === Infinity
    ) {
      return;
    }

    const preferred = [
      ...scope.querySelectorAll(`${CONTAINER_SELECTOR}, ${CAROUSEL_SELECTOR}, [class*="UpdatesContainer"]`),
    ];
    const visited = new Set();
    if (uncapComponentInNodes(preferred, visited)) return;

    // Last resort, every fiber above every node of Home: at most every 10 s.
    const now = performance.now();
    if (now - lastFullScanAt < 10000) return;
    lastFullScanAt = now;
    uncapComponentInNodes(scope.querySelectorAll('*'), visited);
  }

  function uncapComponentInNodes(candidates, visited) {
    for (const element of candidates) {
      for (let fiber = SE.fiber(element), depth = 0; fiber && depth < 80; fiber = fiber.return, depth++) {
        if (visited.has(fiber)) break;
        visited.add(fiber);
        const instance = fiber.stateNode;
        if (!instance || !Object.prototype.hasOwnProperty.call(instance, 'k_MaxSmallCapsToShow')) {
          continue;
        }
        nativeHost = element;
        nativeComponent = instance;
        if (!savedCaps.has(instance)) {
          // A past Home's carousel needs no restore, and kept it would hold that whole Home
          savedCaps.clear();
          savedCaps.set(instance, instance.k_MaxSmallCapsToShow);
          instance.k_MaxSmallCapsToShow = Infinity;
          instance.forceUpdate?.();
        }
        return true;
      }
    }
    return false;
  }

  function pruneEmptyCards() {
    if (state.stopped) return;
    clearTimeout(emptyTimer);
    const root = findCarousel();
    if (!root) return;

    let waitingForAsyncImage = false;
    let removedAny = false;

    const emptyCapsules = root.querySelectorAll(
      `.${C.PartnerEventRowCapsule}:empty, .PartnerEventRowCapsule:empty`
    );
    for (const element of emptyCapsules) {
      const firstSeen = emptySince.get(element) ?? Date.now();
      emptySince.set(element, firstSeen);
      if (Date.now() - firstSeen < 3000) {
        waitingForAsyncImage = true;
        continue;
      }
      for (let fiber = SE.fiber(element), depth = 0; fiber && depth < 30; fiber = fiber.return, depth++) {
        const event = fiber.memoizedProps?.event;
        const gid = event?.GID && String(event.GID);
        if (gid && state.events.has(gid)) {
          if (!skippedGids.has(gid)) {
            skippedGids.add(gid);
            removedAny = true;
          }
          break;
        }
      }
    }

    if (waitingForAsyncImage) emptyTimer = setTimeout(pruneEmptyCards, 1000);
    if (removedAny) {
      notifyEventStore();
      if (isUserActive() && isScrolledNearEnd()) pumpFeed();
    }
  }

  function onMutate() {
    if (!homeScope()) return;
    patchNativeCap();
    pruneEmptyCards();
  }

  async function fetchFeedPage(feed) {
    const url = new URL('https://store.steampowered.com/events/ajaxgetusereventcalendarrange/');
    url.search = new URLSearchParams({
      minTime: state.cutoff,
      maxTime: feed.cursor,
      ascending: 'false',
      maxResults: feed.pageSize,
      populateEvents: 15,
      appTypes: feed.key,
      eventTypes: EVENT_TYPES,
    });
    if (feed.key === 'steam') url.searchParams.set('collectionID', 'steam');

    const response = await owner.fetch(url, {
      credentials: 'include',
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`News Hub HTTP ${response.status}`);

    const data = await response.json();
    if (Number(data.success) !== 1 || !Array.isArray(data.documents)) {
      throw new Error('Invalid News Hub response');
    }
    if (state.stopped) return;

    if (
      feed.key === 'library' &&
      data.documents.length &&
      !(data.apps || []).some(app => Number(app.source) & 1)
    ) {
      throw new Error('News Hub did not return authenticated Library sources');
    }

    partnerStore.RegisterClanEvents(data.events || []);
    let oldestTimestamp = feed.cursor;
    let newlyAdded = 0;
    const ownedIds = ownedLibraryAppIds();

    for (const doc of data.documents) {
      const time = Number(doc.start_time);
      if (!Number.isFinite(time)) continue;
      oldestTimestamp = Math.min(oldestTimestamp, time);
      if (
        !doc.unique_id ||
        time < state.cutoff ||
        time > state.end ||
        (feed.key === 'library' && !ownedIds.has(Number(doc.appid)))
      ) {
        continue;
      }
      const id = String(doc.unique_id);
      if (!state.documents.has(id)) newlyAdded++;
      // In both feeds: Steam's official one keeps it
      const library = feed.key === 'library' && state.documents.get(id)?.library !== false;
      state.documents.set(id, { time, library, appid: Number(doc.appid), type: Number(doc.event_type) });
      feed.ids.add(id);
    }

    if (data.backwardComplete || oldestTimestamp < state.cutoff) {
      feed.done = true;
    } else if (oldestTimestamp < feed.cursor) {
      feed.cursor = oldestTimestamp;
      feed.pageSize = 50;
    } else {
      feed.pageSize += 50;
      if (feed.pageSize > 1000 || (!data.documents.length && !newlyAdded)) {
        throw new Error('News Hub pagination stalled');
      }
    }
  }

  /*
   * Your games' feed has listed nothing, or failed part way (listBatch). At startup it can be
   * Steam's library not in yet (no feed asked for) or the store's sign-in not ready, which answers
   * an empty list, not an error.
   */
  function libraryEmpty() {
    const feed = state.feeds.find(({ key }) => key === 'library');
    return !feed || feed.failed || (feed.done && !feed.ids.size);
  }

  // Asked again after a wait, longer each time, then not until the next refresh
  function retryLater() {
    clearTimeout(retryTimer);
    state.retrying = !state.stopped && retries < RETRY_MS.length;
    if (!state.retrying) return;
    const again = () => {
      // Busy with a batch someone asked for: after it
      if (state.busy) retryTimer = setTimeout(again, 1000);
      else resetFeeds();
    };
    retryTimer = setTimeout(again, RETRY_MS[retries++]);
  }

  // Pages of a feed until it has a batch to load. Steam's official feed failing leaves your games'
  async function listBatch(feed, canContinue) {
    try {
      while (
        !feed.done &&
        [...feed.ids].filter(id => !state.events.has(id) && isWithinWindow(state.documents.get(id)))
          .length < CARD_BATCH
      ) {
        if (!canContinue()) return;
        await fetchFeedPage(feed);
      }
    } catch (err) {
      // Either feed failing leaves the other's posts: your games' is asked again (retryLater, as
      // libraryEmpty), where its throw used to drop the whole batch and empty the row. A new feed
      // comes with the retry (resetFeeds), without the mark.
      feed.done = true;
      feed.failed = true;
      console.warn('[Steam Enhanced News Hub]', err);
    }
  }

  async function pumpFeed(initial = false, wants = null) {
    if (state.busy || state.stopped || (!initial && (!isUserActive() || !isScrolledNearEnd()))) {
      return;
    }
    state.busy = true;
    state.error = false;

    const canContinue = () => !state.stopped && (initial || (isUserActive() && isScrolledNearEnd()));

    try {
      // Inside the try: a throw here must still clear `busy` in finally.
      patchNativeCap();
      notifyEventStore();
      for (const feed of state.feeds) await listBatch(feed, canContinue);
      if (!canContinue()) return;

      const batch = (wants ? wantedDocuments(wants) : pendingDocuments()).slice(0, CARD_BATCH);
      const missingIds = batch.map(([id]) => id).filter(id => !partnerStore.GetClanEventModel(id));
      if (missingIds.length) {
        if (!canContinue()) return;
        await partnerStore.LoadBatchPartnerEventsByEventGIDsOrAnnouncementGIDs(missingIds);
      }
      if (state.stopped) return;

      const resolved = batch.map(([id, doc]) => [id, { ...doc, model: partnerStore.GetClanEventModel(id) }]);
      // One Steam can't give is left out; none at all is a failed request
      if (resolved.length && !resolved.some(([, entry]) => entry.model)) {
        throw new Error('Failed to resolve partner event models');
      }
      for (const [id, entry] of resolved) {
        if (entry.model) state.events.set(id, entry);
        else unresolved.add(id);
      }
      state.loaded = true;
      state.shown = true;
    } catch (err) {
      state.error = true;
      console.warn('[Steam Enhanced News Hub]', err);
    } finally {
      state.busy = false;
      if (!state.stopped) {
        if (state.error || (state.loaded && libraryEmpty())) retryLater();
        else if (state.loaded) {
          clearTimeout(retryTimer);
          retries = 0;
          state.retrying = false;
        }
        notifyEventStore();
        SE.news?.changed();
        patchNativeCap();
        if (!state.error && !isFeedExhausted() && isUserActive() && isScrolledNearEnd()) {
          queueMicrotask(() => pumpFeed());
        }
        if (!state.error) queueMicrotask(listRest);
      }
    }
  }

  /*
   * The rest of the week's list for your games (no posts loaded), so waiting() counts them all.
   * Failed, it isn't tried again until the next refresh: the total is then of what's listed.
   */
  async function listRest() {
    const feed = state.feeds.find(({ key }) => key === 'library');
    if (!feed || feed.done || feed.listFailed || state.busy || state.stopped) return;
    state.busy = true;
    try {
      while (!feed.done && !state.stopped) await fetchFeedPage(feed);
    } catch (err) {
      feed.listFailed = true;
      console.warn('[Steam Enhanced News Hub]', err);
    } finally {
      state.busy = false;
      if (!state.stopped) SE.news?.changed();
    }
  }

  function onUserActivity(event) {
    const root = findCarousel();
    if (!root || !root.contains(event.target)) return;
    if (event.type === 'wheel' && !event.deltaX && !event.shiftKey) return;
    if (
      event.type === 'keydown' &&
      !['ArrowLeft', 'ArrowRight', 'End', 'PageDown'].includes(event.key)
    ) {
      return;
    }
    state.activeUntil = Date.now() + ACTIVE_MS;
    pumpFeed();
  }

  function resetFeeds() {
    if (state.busy || state.stopped) return;
    state.cutoff = nowSeconds() - WINDOW_SECONDS;
    state.end = nowSeconds();
    skippedGids.clear();
    unresolved.clear();
    // The loaded posts stay (but those past the week): they show until the new list is in, or if it fails
    for (const [id, entry] of state.events) if (!isWithinWindow(entry)) state.events.delete(id);
    state.documents.clear();
    state.loaded = false;
    state.refills = 0;
    state.activeUntil = 0;
    const feed = (key) => ({ key, cursor: state.end, pageSize: 50, done: false, ids: new Set() });
    state.feeds = [feed('steam')];
    if (ownedLibraryAppIds().size) state.feeds.push(feed('library'));
    pumpFeed(true);
  }

  function tryInit() {
    if (state.stopped || !document.querySelector('.LibraryHome')) return;
    for (const candidate of SE.owners()) {
      try {
        if (candidate.appStore && candidate.libraryEventStore && candidate.partnerEventStore) {
          owner = candidate;
          break;
        }
      } catch { /* a module or window that throws when read is skipped */ }
    }

    eventStore = owner?.libraryEventStore;
    partnerStore = owner?.partnerEventStore;
    if (
      !eventStore?.GetWhatsNewEvents ||
      !eventStore?.GetLibraryHomeBestEventsForUser ||
      !partnerStore?.RegisterClanEvents ||
      !partnerStore?.GetClanEventModel ||
      !partnerStore?.LoadBatchPartnerEventsByEventGIDsOrAnnouncementGIDs
    ) {
      return;
    }

    initPoll?.disconnect();
    for (const [key, method] of Object.entries(PATCHES)) originals[key] = eventStore[method];

    // Settled with nothing to show (both feeds failed, or the choices left none): Steam's own list,
    // not an empty one, which Steam hides the row for
    const empty = (shown) => !shown.length && !state.busy && (state.loaded || state.error);
    wrappers.news = function () {
      const steam = originals.news.call(this);
      const shown = visibleModels();
      return empty(shown) ? steam : shown;
    };
    wrappers.takeovers = () => [];
    wrappers.status = function () {
      const eventsToShow = visibleModels();
      refill(eventsToShow.length);
      if (empty(eventsToShow)) return { ...originals.status.call(this), takeoverEvents: [] };
      return {
        ...originals.status.call(this),
        // Loaded once, a refresh keeps the row: Steam's throbber stood in for it until the new list was in
        bEventsLoaded: state.loaded || state.shown || state.error,
        bInitialLoadPending: state.busy && !state.loaded && !state.shown,
        eventsToShow,
        takeoverEvents: [],
      };
    };

    for (const [key, method] of Object.entries(PATCHES)) eventStore[method] = wrappers[key];

    observer = SE.watch(onMutate, { ignore: SE.inSide });
    for (const type of ['scroll', 'wheel', 'keydown']) {
      document.addEventListener(type, onUserActivity, true);
    }

    // Steam's news has no change event: a refresh every 10 minutes while Home shows (SE.poll:
    // paused while the window is hidden). A poll also runs on its return, or Home's: only once
    // the 10 minutes are up. Off Home the next visit rebuilds anyway.
    let refreshedAt = performance.now();
    refreshTimer = SE.poll(() => {
      if (!homeScope() || performance.now() - refreshedAt < REFRESH_MS - 1000) return;
      // The theme's What's New on a later page: a refresh would take it away
      if (document.querySelector('.se-hs-news .se-news-track')?.scrollLeft > 1) return;
      refreshedAt = performance.now();
      notifyEventStore();
      patchNativeCap();
      const area = findScrollArea();
      if (!state.busy && !isUserActive() && (!area || Math.abs(area.scrollLeft) < 1)) {
        retries = 0;
        resetFeeds();
      }
    }, REFRESH_MS);

    resetFeeds();
  }

  state.destroy = () => {
    state.stopped = true;
    initPoll?.disconnect();
    refreshTimer?.disconnect();
    clearTimeout(emptyTimer);
    clearTimeout(retryTimer);
    observer?.disconnect();
    for (const type of ['scroll', 'wheel', 'keydown']) {
      document.removeEventListener(type, onUserActivity, true);
    }
    for (const [instance, limit] of savedCaps) {
      instance.k_MaxSmallCapsToShow = limit;
      instance.forceUpdate?.();
    }
    for (const [key, method] of Object.entries(PATCHES)) {
      if (eventStore?.[method] === wrappers[key] && originals[key]) eventStore[method] = originals[key];
    }
    if (eventStore) notifyEventStore();
    delete window.__seNewsHub;
  };

  // Until Home is first opened: wakes when Home mounts (the shared observer, scoped to Home).
  initPoll = SE.watch(() => {
    if (document.querySelector('.LibraryHome')) tryInit();
  }, { scope: '.LibraryHome' });
  tryInit();
})(window.__se);
