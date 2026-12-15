/*
 * Continues emoticon-picker.js (see its header), listed before it, which makes one with
 * window.__seEmoticonPickerParts.games({...}): its tileOf, its update and the marks both use.
 *
 * The emoticons (or stickers) filed by game: Steam's lists (its store, up the picker's props)
 * give each its appid. Steam's tiles stay where React put them; CSS order sets each under its game's label
 * (Steam's list is a wrapping flex row), so React's list stays its own. Games by name, unknown
 * ones last. A game's name and icon come from the Library, else (event sets, games not owned)
 * from Steam's community app list (ICommunityService/GetApps, many games a request, no key),
 * kept in localStorage.
 */
((SE) => {
  const games = ({ tileOf, update, GROUPED, LABEL, RECENTS }) => {
    const GROUP = 'se-epicker-group';
    const GAMES_KEY = 'se-emoticon-games';
    const GAMES_PER_ASK = 100;
    const GAMES_API = 'https://api.steampowered.com/ICommunityService/GetApps/v1/';
    const APP_ICONS = 'https://shared.steamstatic.com/community_assets/images/apps';
    const grouped = new Map(); // list → { key, labels: Map(appid → label) }
    const ordered = new Set(); // Steam's tiles given an order
    // appid → { name, icon } (an older copy kept the name alone)
    const gameInfo = SE.run(() => JSON.parse(localStorage.getItem(GAMES_KEY))) || {};
    const infoOf = (appid) => {
      const v = gameInfo[appid];
      return typeof v === 'string' ? { name: v } : v || null;
    };
    const asked = new Map(); // appid → when it may be asked again (never once asked, unless the ask failed)
    const ASK_RETRY_MS = 60000;
    const toAsk = new Set();
    let askTimer = 0;
    let namesVersion = 0; // a game's details arrived: every list is filed again
    let refreshFrame = 0;
    let dead = false;

    const refresh = () => {
      if (dead || refreshFrame) return;
      refreshFrame = requestAnimationFrame(() => {
        refreshFrame = 0;
        update();
      });
    };

    // The games asked for in one pass go out together
    const askGames = () => {
      askTimer = 0;
      const ids = [...toAsk];
      toAsk.clear();
      for (let at = 0; at < ids.length && !dead; at += GAMES_PER_ASK) {
        const part = ids.slice(at, at + GAMES_PER_ASK);
        const query = part.map((id, n) => `appids%5B${n}%5D=${id}`).join('&');
        // A failed ask lets its games be asked again a minute on (not every pass while offline)
        const forget = () => {
          for (const id of part) asked.set(id, Date.now() + ASK_RETRY_MS);
        };
        fetch(`${GAMES_API}?${query}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            const apps = data?.response?.apps;
            if (dead) return;
            if (!Array.isArray(apps)) return forget();
            for (const app of apps) {
              if (!app?.appid || typeof app.name !== 'string') continue;
              gameInfo[app.appid] = { name: app.name, icon: /^[0-9a-f]{40}$/.test(app.icon) ? app.icon : '' };
            }
            namesVersion++;
            try {
              localStorage.setItem(GAMES_KEY, JSON.stringify(gameInfo));
            } catch { /* storage refused: the games are asked again next session */ }
            refresh();
          })
          // Offline or refused: the games stay unnamed (their first emoticon drawn) until asked again
          .catch(forget);
      }
    };

    const ask = (appid) => {
      if ((asked.get(appid) ?? 0) > Date.now() || dead) return;
      asked.set(appid, Infinity);
      toAsk.add(appid);
      askTimer ||= setTimeout(askGames);
    };

    const overview = (appid) => SE.run(() => SE.appStore()?.GetAppOverviewByAppID(appid));
    const appName = (appid) => overview(appid)?.display_name || '';
    // A game's icon copies (Steam's cached ones first), none for a game the Library doesn't know
    const gameIcons = (appid) => {
      const app = overview(appid);
      const urls = app ? SE.iconURLs(app) : [];
      const info = infoOf(appid);
      if (info?.icon) urls.push(`${APP_ICONS}/${appid}/${info.icon}.jpg`);
      // Never asked, or kept by an older copy that saved names alone: no icon field
      else if (!info || !('icon' in info)) ask(appid);
      return urls;
    };
    // An emoticon's or sticker's key (stickers apart: a name can be both) → appid, from the lists read
    const itemApps = new Map();
    const STICKER_SRC = /\/economy\/sticker(?:static)?\/([^/?#]+)/;
    const itemKey = (img) => {
      const emoticon = img.getAttribute('data-emoticon');
      if (emoticon) return emoticon;
      const m = STICKER_SRC.exec(img.getAttribute('src') || '');
      return m ? `sticker:${SE.run(() => decodeURIComponent(m[1])) || m[1]}` : null;
    };
    const readApps = (store) => {
      for (const e of store.emoticon_list) itemApps.set(String(e.name).replace(/^:|:$/g, ''), Number(e.appid) || 0);
      const stickers = SE.run(() => store.GetStickerList()) || [];
      for (const e of stickers) itemApps.set(`sticker:${e.name}`, Number(e.appid) || 0);
    };
    const jumpTo = new Map(); // picker → appid its Emoticons tab scrolls to once filed

    // Steam's emoticon store, up the picker's props (a tab's `store`, chat's `emoticonStore`)
    const storeOf = (root) =>
      SE.fromProps(root, 8, (p) => [p.store, p.emoticonStore].find((s) => Array.isArray(s?.emoticon_list)) || null);

    // Every game with emoticons, ordered as the Emoticons tab files them, with one emoticon's art
    const byGame = (a, b) => (!a.appid) - (!b.appid) || (!a.name) - (!b.name) || a.name.localeCompare(b.name) || a.appid - b.appid;
    const gamesOf = (root, arts) => {
      const store = storeOf(root);
      const sample = arts[0];
      const origin = sample && SE.run(() => new URL(sample.currentSrc || sample.src).origin);
      if (!store || !origin) return [];
      const games = new Map();
      for (const e of store.emoticon_list) {
        const appid = Number(e.appid) || 0;
        if (!appid || games.has(appid)) continue;
        const name = String(e.name).replace(/^:|:$/g, '');
        games.set(appid, { appid, name: gameName(appid), art: `${origin}/economy/emoticon/${encodeURIComponent(name)}` });
      }
      return [...games.values()].sort(byGame);
    };

    const gameName = (appid) => {
      const name = appName(appid) || infoOf(appid)?.name;
      if (!name) ask(appid);
      return name || '';
    };

    const ungroup = (list) => {
      const known = grouped.get(list);
      if (!known) return;
      for (const label of known.labels.values()) label.remove();
      for (const item of list.children) {
        if (ordered.delete(item)) item.style.removeProperty('order');
      }
      grouped.delete(list);
    };

    const groupByGame = (root, arts, labels) => {
      for (const l of [...grouped.keys()]) if (!l.isConnected) grouped.delete(l);
      for (const item of ordered) if (!item.isConnected) ordered.delete(item);
      const store = storeOf(root);
      // The list holding the most emoticons or stickers (All, past Recent)
      const counts = new Map();
      for (const img of arts) {
        if (!itemKey(img) || img.closest(`.${RECENTS}`)) continue;
        const list = tileOf(img).parentElement;
        counts.set(list, (counts.get(list) || 0) + 1);
      }
      let list = null;
      for (const [l, n] of counts) if (!list || n > counts.get(list)) list = l;
      const title = list && labels.find((l) => l.parentElement?.contains(list));
      const off = () => {
        for (const l of [...grouped.keys()]) if (root.contains(l)) ungroup(l);
        for (const t of root.querySelectorAll(`[${GROUPED}]`)) SE.attr(t, GROUPED, null);
      };
      if (!store || !list) return off();
      // Nothing changed since the last filing (a pass per hover otherwise reads every tile)
      const known = grouped.get(list) || { key: '', labels: new Map() };
      const shape = `${list.childElementCount}|${namesVersion}`;
      if (known.shape === shape && known.first === list.firstElementChild && known.last === list.lastElementChild) return;
      readApps(store);
      const games = new Map(); // appid → [tile, img]
      for (const item of list.children) {
        if (item.classList.contains(GROUP)) continue;
        const img = item.querySelector('img');
        const key = img && itemKey(img);
        if (!key) continue;
        const appid = itemApps.get(key) || 0;
        if (!games.has(appid)) games.set(appid, []);
        games.get(appid).push([item, img]);
      }
      if (games.size < 2) return off();
      const named = [...games].map(([appid, items]) => ({ appid, items, name: appid ? gameName(appid) : '' }));
      // Named games A to Z, then unnamed ones, then emoticons of no game
      named.sort(byGame);
      // namesVersion: an icon can arrive with no name changed
      const key = `${namesVersion}#` + named.map((g) => `${g.appid}:${g.name}:${g.items.length}`).join('|');
      if (title) SE.attr(title, GROUPED, '');
      grouped.set(list, known);
      if (known.key !== key) {
        known.key = key;
        fileGames(list, known, games, named);
      }
      // A game picked in the rail from another tab: its section, now filed
      const jump = known.labels.get(jumpTo.get(root));
      if (jump) {
        jumpTo.delete(root);
        requestAnimationFrame(() => !dead && jump.isConnected && jump.scrollIntoView({ block: 'start' }));
      }
      // Read after filing: the labels moved are part of the list's shape
      known.shape = `${list.childElementCount}|${namesVersion}`;
      known.first = list.firstElementChild;
      known.last = list.lastElementChild;
    };

    const fileGames = (list, known, games, named) => {
      for (const [appid, label] of known.labels) {
        if (!games.has(appid)) {
          label.remove();
          known.labels.delete(appid);
        }
      }
      named.forEach((g, i) => {
        let label = known.labels.get(g.appid);
        if (!label) {
          label = document.createElement('div');
          label.className = GROUP;
          label.setAttribute(LABEL, '');
          label.append(document.createElement('img'), document.createElement('span'));
          known.labels.set(g.appid, label);
        }
        // The game's icon (else its first emoticon) beside its name, drawn again once its icon is known
        const first = g.items[0][1];
        const own = [first.currentSrc || first.src];
        const urls = g.appid ? [...gameIcons(g.appid), ...own] : own;
        if (label.__seIcons !== urls.join()) {
          label.__seIcons = urls.join();
          label.firstElementChild.replaceWith(SE.art.img(urls, ''));
        }
        SE.setText(label.lastElementChild, g.appid ? g.name || SE.t('Game') : SE.t('Other'));
        label.__seApp = g.appid;
        label.__seLast = g.items.at(-1)[0];
        label.style.order = String(i * 2);
        label.__seFirst = g.items[0][1];
        // Appended in the games' order, so the rail (markup order) lists them as they show
        list.append(label);
        for (const [item] of g.items) {
          item.style.order = String(i * 2 + 1);
          ordered.add(item);
        }
      });
    };

    return {
      GROUP, gameIcons, gameName, gamesOf, groupByGame, itemApps, itemKey, jumpTo, storeOf,
      // Counts up as games' details arrive
      version: () => namesVersion,
      destroy() {
        dead = true;
        cancelAnimationFrame(refreshFrame);
        clearTimeout(askTimer);
        toAsk.clear();
        for (const item of ordered) item.style.removeProperty('order');
        ordered.clear();
        grouped.clear();
        jumpTo.clear();
      },
    };
  };

  window.__seEmoticonPickerParts = { games };
})(window.__se);
