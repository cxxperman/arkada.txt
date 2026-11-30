/*
 * Concurrent player count badge via Steam CM protobuf transport with Web API fallback.
 */
((SE) => {
  window.__sePlayerCount?.destroy();

  const { C } = SE;
  const CACHE_TTL_MS = 60000;
  const SHORTCUT = 1073741824; // k_EAppType_Shortcut
  const cache = new Map();
  const numberFormat = new Intl.NumberFormat();

  let badge = null;
  let valueNode = null;
  let hostRow = null;
  let currentAppId = 0;
  let activeRequest = null;
  let shownWait = 0; // the appid whose badge waits for its visibility read (SE.settled)
  let destroyed = false;
  // The row's fiber walk is cached until the row or the route changes (React reuses the row).
  let resolved = { target: null, route: '', id: 0 };

  const isValidAppId = (id) => Number.isSafeInteger(id) && id > 0 && id <= 4294967295;

  const routePath = () => {
    for (const owner of SE.owners()) {
      try {
        const path =
          owner.MainWindowBrowserManager?.m_lastLocation?.pathname ||
          owner.location?.pathname ||
          '';
        if (/\/app\/\d+(?:\/|$)/.test(path)) return path;
      } catch { /* a module or window that throws when read is skipped */ }
    }
    return '';
  };

  const resolveSelectedAppId = (target) => {
    const route = routePath();
    if (route && resolved.target === target && resolved.route === route) return resolved.id;

    const fromRow = SE.fromProps(target, 80, (p) => {
      const id = Number(
        p.overview?.appid ?? p.appOverview?.appid ?? p.app?.appid ?? p.appid ?? p.appId
      );
      return isValidAppId(id) ? id : undefined;
    });
    const fromRoute = Number((route.match(/\/app\/(\d+)/) || [])[1]) || 0;

    const id = fromRow && fromRoute && fromRow !== fromRoute ? 0 : fromRow || fromRoute;
    const valid = isValidAppId(id) ? id : 0;
    // Don't cache a disagreement: React may still be moving the row to the new game.
    const settled = valid && (!fromRow || !fromRoute || fromRow === fromRoute);
    resolved = route && settled ? { target, route, id: valid } : { target: null, route: '', id: 0 };
    return valid;
  };

  // Minimal protobuf codec for CMsgDPGetNumberOfCurrentPlayers (EMsg 5592).
  class PlayerRequest {
    constructor() {
      this.appid = 0;
    }
    serializeBinary() {
      const bytes = [8];
      let val = this.appid >>> 0;
      do {
        const low = val & 127;
        val >>>= 7;
        bytes.push(low | (val ? 128 : 0));
      } while (val);
      return new Uint8Array(bytes);
    }
    toObject() {
      return { appid: this.appid };
    }
    getClassName() {
      return 'CMsgDPGetNumberOfCurrentPlayers';
    }
  }

  class PlayerResponse {
    constructor() {
      this.result = 2;
      this.count = null;
    }
    static deserializeBinaryFromReader(body, reader) {
      while (reader.nextField() && !reader.isEndGroup()) {
        switch (reader.getFieldNumber()) {
          case 1:
            body.result = reader.readInt32();
            break;
          case 2:
            body.count = reader.readInt32();
            break;
          default:
            reader.skipField();
        }
      }
      return body;
    }
    eresult() {
      return this.result;
    }
    player_count() {
      return this.count;
    }
    toObject() {
      return { eresult: this.result, player_count: this.count };
    }
    getClassName() {
      return 'CMsgDPGetNumberOfCurrentPlayersResponse';
    }
  }

  let cachedMessageType = null;

  const resolveMessageType = () => {
    if (cachedMessageType) return cachedMessageType;
    for (const req of SE.requires()) {
      for (const [id, factory] of Object.entries(req.m || {})) {
        let src;
        try {
          src = Function.prototype.toString.call(factory);
        } catch {
          continue;
        }
        if (!src.includes('InitFromPacket') || !src.includes('SerializeBody')) continue;
        try {
          for (const candidate of Object.values(req(id) || {})) {
            if (
              typeof candidate?.Init === 'function' &&
              typeof candidate.InitFromPacket === 'function' &&
              typeof candidate.prototype?.Serialize === 'function' &&
              typeof candidate.prototype?.Hdr === 'function'
            ) {
              cachedMessageType = candidate;
              return candidate;
            }
          }
        } catch { /* a module or window that throws when read is skipped */ }
      }
    }
    return null;
  };

  const resolveNativeTransport = () => {
    for (const owner of SE.owners()) {
      try {
        const cm = owner.g_FriendsUIApp?.CMInterface;
        if (typeof cm?.SendMsgAndAwaitResponse !== 'function') continue;
        const Message = resolveMessageType();
        if (Message) return { cm, Message };
      } catch { /* a module or window that throws when read is skipped */ }
    }
    return null;
  };

  const requestViaNativeCM = (transport, appid, signal) =>
    new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new Error('Request cancelled'));
        return;
      }
      const onAbort = () => reject(new Error('Request cancelled'));
      signal.addEventListener('abort', onAbort, { once: true });

      let operation;
      try {
        const message = transport.Message.Init(PlayerRequest, 5592);
        message.Body().appid = appid;
        operation = transport.cm.SendMsgAndAwaitResponse(message, PlayerResponse);
      } catch (err) {
        signal.removeEventListener('abort', onAbort);
        reject(err);
        return;
      }

      Promise.resolve(operation)
        .then(reply => {
          if (signal.aborted) return;
          const body = reply?.Body?.();
          const result = body?.eresult?.();
          if (reply?.BIsValid?.() === false || result !== 1) {
            throw new Error(
              `Native Steam player-count result ${result ?? reply?.GetEResult?.() ?? 'invalid'}`
            );
          }
          const count = body.player_count();
          if (!Number.isSafeInteger(count) || count < 0) {
            throw new Error('Invalid native player count');
          }
          resolve(count);
        })
        .catch(reject)
        .finally(() => signal.removeEventListener('abort', onAbort));
    });

  const fetchPlayerCount = async (appid, signal) => {
    const transport = resolveNativeTransport();
    if (transport) return requestViaNativeCM(transport, appid, signal);

    const url = new URL('https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/');
    url.searchParams.set('appid', String(appid));

    let response;
    try {
      response = await window.fetch(url, { credentials: 'omit', signal });
    } catch (err) {
      throw new Error(`Native Steam transport unavailable; web request: ${err?.message || err}`);
    }
    if (!response.ok) throw new Error(`Steam API HTTP ${response.status}`);
    const payload = (await response.json())?.response;
    if (payload?.result !== 1 || !Number.isSafeInteger(payload.player_count) || payload.player_count < 0) {
      throw new Error('Invalid Steam API response');
    }
    return payload.player_count;
  };

  const storeCacheEntry = (appid, entry) => {
    cache.delete(appid);
    cache.set(appid, entry);
    if (cache.size > 32) cache.delete(cache.keys().next().value);
  };

  const abortActiveRequest = () => {
    if (!activeRequest) return;
    const prev = activeRequest;
    activeRequest = null;
    clearTimeout(prev.timeout);
    prev.controller.abort();
    badge?.removeAttribute('aria-busy');
  };

  const unmountBadge = () => {
    abortActiveRequest();
    badge?.remove();
    badge = null;
    valueNode = null;
    hostRow = null;
    currentAppId = 0;
  };

  const renderBadge = (entry) => {
    if (!badge || !valueNode) return;
    const text = entry?.error ? 'Request failed' : entry ? numberFormat.format(entry.count) : 'Loading…';
    if (valueNode.textContent !== text) valueNode.textContent = text;

    const tip = entry?.error
      ? `Player count: ${entry.error}. Click to retry after one minute.`
      : 'Players currently in game on Steam. Updates once per minute; click to refresh.';
    if (badge.getAttribute('data-se-tip') !== tip) badge.setAttribute('data-se-tip', tip);

    const ariaLabel = `Players: ${text}`;
    if (badge.getAttribute('aria-label') !== ariaLabel) badge.setAttribute('aria-label', ariaLabel);

    const state = entry?.error ? 'error' : entry ? 'ready' : 'loading';
    if (badge.dataset.state !== state) badge.dataset.state = state;
  };

  const refreshBadge = async () => {
    if (destroyed || !currentAppId || !badge?.isConnected || document.visibilityState === 'hidden') return;

    const id = currentAppId;
    const cached = cache.get(id);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      renderBadge(cached);
      return;
    }
    if (activeRequest?.id === id || shownWait === id) return;
    // Only a request asks whether the badge shows, after the next layout (SE.settled): asked
    // here, right after the page pass mounted it, the read paid the page's style pass. One wait
    // at a time: each pass of a page build calls here, and each wait keeps a 1 s backstop
    shownWait = id;
    const shown = await new Promise((done) => SE.settled(() => done(!!badge && SE.visible(badge))));
    if (shownWait === id) shownWait = 0;
    if (!shown || destroyed || currentAppId !== id || !badge?.isConnected || activeRequest?.id === id) return;

    abortActiveRequest();
    const job = { id, controller: new AbortController(), timeout: null, timedOut: false };
    activeRequest = job;
    job.timeout = setTimeout(() => {
      job.timedOut = true;
      job.controller.abort();
    }, 10000);
    badge.setAttribute('aria-busy', 'true');

    let entry;
    try {
      const count = await fetchPlayerCount(id, job.controller.signal);
      entry = { count, at: Date.now() };
    } catch (err) {
      if (job.controller.signal.aborted && !job.timedOut) return;
      const message = job.timedOut ? 'Request timed out' : err?.message || String(err);
      entry = { error: message, at: Date.now() };
      console.warn('[Steam Enhanced] Player count request failed', { appid: id, error: message });
    } finally {
      clearTimeout(job.timeout);
      if (activeRequest === job) {
        activeRequest = null;
        badge?.removeAttribute('aria-busy');
      }
    }

    if (
      destroyed ||
      currentAppId !== id ||
      !badge?.isConnected ||
      (job.controller.signal.aborted && !job.timedOut)
    ) {
      return;
    }
    storeCacheEntry(id, entry);
    renderBadge(entry);
  };

  /** Puts a player count stat (ours or the Player Count plugin's) just before Achievements. */
  const placeBeforeAchievements = (target, stat) => {
    const achievements = [...target.children].find(
      node =>
        node !== stat &&
        (node.classList.contains(C.MiniAchievements) || node.querySelector(`.${C.MiniAchievements}`))
    );
    if (achievements) {
      if (stat.nextElementSibling !== achievements) target.insertBefore(stat, achievements);
    } else if (target.lastElementChild !== stat) {
      target.append(stat);
    }
  };

  const positionBadge = (target) => placeBeforeAchievements(target, badge);

  const mountBadge = (target) => {
    // A GameStat like its neighbours: client/game-page/play-bar.css draws its icon (--se-stat-icon) like theirs.
    badge = document.createElement('button');
    badge.type = 'button';
    badge.id = 'se-player-count';
    badge.className = `${C.GameStat} se-player-count`;

    const textWrap = document.createElement('span');
    textWrap.className = 'se-player-count-text';

    const label = document.createElement('span');
    label.className = C.PlayBarLabel;
    label.textContent = 'Players';

    valueNode = document.createElement('span');
    valueNode.className = C.PlayBarDetailLabel;

    textWrap.append(label, valueNode);
    badge.append(textWrap);
    badge.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      void refreshBadge();
    });

    positionBadge(target);
    renderBadge(cache.get(currentAppId));
  };

  let placedRoute = null; // the route the badge's row was found for
  let settling = false; // in the after-layout pass that settles a tie
  let settleQueued = false;
  const update = () => {
    if (destroyed) return;
    if (document.visibilityState === 'hidden') {
      abortActiveRequest();
      return;
    }
    // Defer to the standalone Player Count plugin if present, putting its badge where ours goes
    // (it appends it last). Its own node, not React's, so it can be moved; but with the ProtonDB
    // badge in the row the plugin keeps it right before that one, so it's left there.
    // Its title ("Open SteamDB charts") becomes Steam's own tooltip, like the header's
    // (client/header/header-tooltips.js shows one for any [data-se-tip]), not the OS one.
    const plugin = document.getElementById('playercount-badge');
    if (plugin) {
      unmountBadge();
      const row = plugin.parentElement;
      if (row && !row.querySelector('#protondb-status-badge')) placeBeforeAchievements(row, plugin);
      if (plugin.title) {
        SE.mark(plugin, 'data-se-tip', plugin.title);
        plugin.removeAttribute('title');
      }
      return;
    }

    // Placed already, in a row still there, the route unchanged: only kept in its place. A
    // visibility check (checkVisibility) is a style pass, and this runs on every class change in
    // the game page while it builds: the rows are checked again only when the route changes.
    const route = routePath();
    if (badge?.isConnected && hostRow?.isConnected && hostRow.contains(badge) && route === placedRoute) {
      positionBadge(hostRow);
      void refreshBadge();
      return;
    }

    // The stats row of the game on show: Steam keeps an earlier game's page mounted, hidden, and
    // its row's game isn't the route's (resolveSelectedAppId gives 0). A tie (the same game's page
    // twice) is settled by visibility, checked right after the next layout (SE.afterLayout): in
    // the pass, while the page builds, each check was a style pass of its own.
    // A non-Steam game has no player count: its row (the theme's stats, play-bar.js) is skipped
    const rows = [...document.querySelectorAll(`.${C.InPage} .${C.GameStatsSection}`)].filter(
      row => [...row.querySelectorAll(`.${C.GameStat}`)].some(node => node !== badge) &&
        SE.fromProps(row, 4, (p) => p.overview?.app_type) !== SHORTCUT &&
        resolveSelectedAppId(row)
    );
    if (rows.length > 1 && !settling) {
      if (!settleQueued) {
        settleQueued = true;
        SE.afterLayout(document.body, () => {
          settleQueued = false;
          settling = true;
          update();
          settling = false;
        });
      }
      return;
    }
    const target = rows.length > 1 ? rows.find((row) => SE.visible(row)) : rows[0];
    const nextAppId = target && resolveSelectedAppId(target);

    if (!target || !nextAppId) {
      unmountBadge();
      placedRoute = null;
      return;
    }
    placedRoute = route;
    if (nextAppId !== currentAppId || target !== hostRow || !badge?.isConnected) {
      unmountBadge();
      currentAppId = nextAppId;
      hostRow = target;
      mountBadge(target);
    } else {
      positionBadge(target);
    }
    void refreshBadge();
  };

  // core batches watchers into one frame; the poll refreshes the count once a minute.
  // Scoped to the game page: class changes elsewhere (hovers, the list) made it re-check
  // visibility, a style pass each time
  const watcher = SE.watch(update, { attributes: ['class', 'hidden'], scope: `.${C.InPage}`, throttle: 150 });
  const timer = SE.poll(update, CACHE_TTL_MS, { active: () => !!badge && SE.visible(badge) });
  // The poll only wakes on return; hiding the window must still cancel an in-flight request.
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') abortActiveRequest();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const countForApp = async (appid) => {
    if (!isValidAppId(appid)) return null;
    const cached = cache.get(appid);
    if (cached && !cached.error && Date.now() - cached.at < CACHE_TTL_MS) {
      return cached.count;
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    try {
      const count = await fetchPlayerCount(appid, controller.signal);
      storeCacheEntry(appid, { count, at: Date.now() });
      return count;
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  };

  window.__sePlayerCount = {
    count: countForApp,
    destroy() {
      destroyed = true;
      watcher.disconnect();
      timer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      unmountBadge();
      cache.clear();
      delete window.__sePlayerCount;
    },
  };

  update();
})(window.__se);
