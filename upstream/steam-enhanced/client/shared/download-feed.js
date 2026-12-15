/*
 * Steam's live download feeds (SteamClient.Downloads' RegisterForDownloadOverview and
 * RegisterForDownloadItems), one subscription for every part that reads them: the rail's
 * Downloads card (client/header/downloads-card.js), the Downloads page (client/downloads/page/)
 * and Settings › Downloads (client/settings/dialog/downloads.js). Steam's download store can
 * sit stale while no one subscribes, so these are the source of truth. Registered while anyone listens, dropped with the last.
 *   SE.downloadFeed  { overview, items, subscribe(fn) → unsubscribe, queue(fallback), bytesOf(item),
 *                      speed(bytesPerSecond), timeLeft(seconds) }
 *     queue: the games still to come, in queue order (fallback: a list to read while the feed has none)
 *     bytesOf: a queue item's { done, total } download bytes; speed / timeLeft: "12.4 MB/s", "1 min left" (`{ bare }`: "1 min") (`{ bare }`: "1 min")
 */
((SE) => {
  window.__seDownloadFeed?.destroy?.();
  const state = (window.__seDownloadFeed = {});
  const { run, t } = SE;

  const listeners = new Set();
  let registrations = [];
  const feed = { overview: null, items: null, subscribe, queue, bytesOf, speed, timeLeft };

  /*
   * A queue item's download bytes: its content types summed (update_type_info[].progress, the
   * Download step), as Steam's Downloads page adds them. The item has no byte counts of its own.
   */
  const DOWNLOAD = 2; // EAppUpdateProgress.k_EAppUpdateProgress_Download (library.js)

  function bytesOf(item) {
    let done = 0;
    let total = 0;
    for (const info of Object.values(item?.update_type_info || {})) {
      const step = info?.progress?.[DOWNLOAD];
      done += Number(step?.bytes_in_progress) || 0;
      total += Number(step?.bytes_total) || 0;
    }
    return { done, total };
  }

  function speed(bytesPerSecond) {
    const n = Number(bytesPerSecond) || 0;
    return n >= 1e6 ? t('{n} MB/s', { n: (n / 1e6).toFixed(1) }) : t('{n} KB/s', { n: Math.round(n / 1e3) });
  }

  // `bare`: the time alone ("1 min"), beside a speed that already says it's going
  function timeLeft(seconds, { bare = false } = {}) {
    if (!(seconds > 0)) return '';
    if (seconds < 60) return bare ? t('{n} s', { n: Math.ceil(seconds) }) : t('{n} s left', { n: Math.ceil(seconds) });
    const minutes = Math.ceil(seconds / 60);
    if (minutes < 60) return bare ? t('{n} min', { n: minutes }) : t('{n} min left', { n: minutes });
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (rest) return bare ? t('{h} h {min} min', { h: hours, min: rest }) : t('{h} h {min} min left', { h: hours, min: rest });
    return bare ? t('{n} h', { n: hours }) : t('{n} h left', { n: hours });
  }

  const notify = () => {
    for (const fn of listeners) run(fn);
  };

  function register() {
    const api = SE.global('SteamClient', (client) => client.Downloads)?.Downloads || null;
    registrations = [
      run(() => api?.RegisterForDownloadOverview?.((overview) => {
        feed.overview = overview;
        notify();
      })),
      // (isDownloading, items) in the builds seen; whichever argument is the list
      run(() => api?.RegisterForDownloadItems?.((...args) => {
        feed.items = args.find((arg) => arg && typeof arg === 'object') ?? feed.items;
        notify();
      })),
    ];
  }

  function unregister() {
    for (const registration of registrations) run(() => registration?.unregister());
    registrations = [];
    // Unwatched, the last values go stale
    feed.overview = null;
    feed.items = null;
  }

  /*
   * The queue's games still to come, in queue order. Steam's live feed gives a list per client
   * ({ remote_client_id, ... } with the games in a list inside), the store a flat list, an
   * observable array or a map depending on the build: every object with an appid within a few
   * levels counts, once.
   */
  function queue(fallback) {
    const found = new Map();
    const seen = new Set();
    const walk = (value, depth) => {
      if (!value || typeof value !== 'object' || seen.has(value) || depth > 3) return;
      seen.add(value);
      const id = Number(value.appid);
      if (id && 'completed' in value) {
        if (!found.has(id)) found.set(id, value);
        return;
      }
      const children = Array.isArray(value)
        ? value
        : typeof value.values === 'function'
          ? run(() => [...value.values()]) || Object.values(value)
          : Object.values(value);
      for (const child of children) walk(child, depth + 1);
    };
    walk(feed.items || fallback, 0);
    return [...found.values()]
      .filter((item) => !item.completed)
      .sort((a, b) => (Number(a.queue_index) || 0) - (Number(b.queue_index) || 0));
  }

  /** fn runs on each update (about once a second while something moves); returns the unsubscribe. */
  function subscribe(fn) {
    listeners.add(fn);
    if (listeners.size === 1) register();
    return () => {
      if (!listeners.delete(fn) || listeners.size) return;
      unregister();
    };
  }

  state.destroy = () => {
    listeners.clear();
    unregister();
    if (SE.downloadFeed === feed) delete SE.downloadFeed;
    if (window.__seDownloadFeed === state) delete window.__seDownloadFeed;
  };

  SE.downloadFeed = feed;
})(window.__se);
