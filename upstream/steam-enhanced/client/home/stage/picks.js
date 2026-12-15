/*
 * What the stage reads from the library: its games, a collection's, a game's wide capsule and hours,
 * and the orders they're sorted in.
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { appStore, collectionStore, hours } = ns;

  const { run, t } = SE;

  /** A game's wide capsule: its header copies (SE.headerURLs: Steam's own list first), then its hero art. */
  function wideURLs(app) {
    const s = appStore();
    return [...new Set([...SE.headerURLs(app.appid, s), ...SE.heroURLs(app.appid, s)])];
  }

  // Steam's collection. Falls back to the user collection list if the lookup comes back empty.
  const collectionOf = (id) =>
    run(() => collectionStore().GetCollection(id)) ||
    run(() => [...collectionStore().userCollections].find((col) => col?.id === id));
  const collectionName = (id) => collectionOf(id)?.displayName || '';

  // A collection's games, or null when Steam has no such collection
  const collectionApps = (id) => {
    if (!id) return null;
    const c = collectionOf(id);
    return c ? run(() => [...c.visibleApps]) || [] : null;
  };
  const hoursText = (app) => {
    const { forever } = ns.playtimeOf(app);
    return forever ? hours(forever) : t('Not played');
  };

  const libraryGames = () => run(() => appStore().allApps.filter((a) => SE.isLibraryGame(a))) || [];

  // By name, or the last played or the last added first
  const TIMES = { recent: 'rt_last_time_played', added: 'rt_purchased_time' };
  const sorted = (list, k) =>
    list.slice().sort(
      TIMES[k]
        ? (a, b) => (b[TIMES[k]] || 0) - (a[TIMES[k]] || 0)
        : (a, b) => String(a.sort_as || a.display_name || '').localeCompare(String(b.sort_as || b.display_name || ''))
    );

  Object.assign(ns, { collectionApps, collectionName, hoursText, libraryGames, sorted, wideURLs });
})(window.__se);
