/*
 * Shared data: user-facing copy, Steam's FriendStore lookups, saved settings, and the `state`
 * object every part reads and writes.
 */
((SE) => {
  const ns = window.__seFriendsDockParts;
  if (!ns) return;
  const { groupAvatarURL } = ns;

  const { importOf, run } = SE;

  const COPY = {
    playing: 'Playing now',
    online: 'Online',
    away: 'Away',
    busy: 'Busy',
    snooze: 'Snooze',
    invisible: 'Invisible',
    offline: 'Offline',
    groups: 'Group chats',
    inGame: 'In game',
    search: 'Search friends',
    add: 'Add a friend',
    lastOnline: (t) => `Last online ${t}`,
    more: (n) => `+${n}`,
    moreIn: (n, label) => `${n} more in ${label}`,
    flySearch: 'Search',
    noMatch: 'No one matches',
    unread: (name, n) => `${name}, ${n} unread`,
    // The rail's sections (its labels must fit 60 px in capitals)
    rail: { chats: 'Chats', favorites: 'Favorites', playing: 'Playing', online: 'Online', offline: 'Offline', groups: 'Groups' },
    friendsIn: (n) => `${n} friend${n === 1 ? '' : 's'} playing`,
    message: 'Send message',
    messageHint: 'Open a chat with them',
    profile: 'View profile',
    profileHint: 'Their page on Steam Community',
    viewGame: (g) => `View ${g} in Library`,
    viewGameHint: 'Its page in your library',
    openGroup: 'Open chat',
    openGroupHint: 'The group’s chat',
    favorite: 'Add to favorites',
    favoriteHint: 'Pin it to the top of your list',
    unfavorite: 'Remove from favorites',
    unfavoriteHint: 'Unpin it from the top',
    leaveGroup: 'Leave group chat',
    leaveGroupHint: 'You can rejoin by invite',
    steamFailed: (r) => `Steam's Friends & Chat couldn't be shown here (${r}).`,
  };



  const app = () => SE.global('g_FriendsUIApp', (a) => a.FriendStore);

  const ctx = (a) => run(() => a.GetDefaultBrowserContext());

  const STATE = {
    0: 'offline',
    1: 'online',
    2: 'busy',
    3: 'away',
    4: 'snooze',
    5: 'online',
    6: 'online',
    7: 'invisible',
  };

  const friendsOf = (a) => run(() => a.FriendStore.all_friends) || [];

  function groupsOf(a) {
    const map = run(() => a.ChatStore.m_mapChatGroups);
    const list = map ? [...map.values()] : run(() => a.ChatStore.chatRoomGroups) || [];
    return list.filter((g) => g && run(() => g.BIsCurrentUserAMember()) !== false);
  }

  // A chat group's unread count: its rooms', each as Steam's notification level counts it
  const groupUnread = (g) => {
    let n = 0;
    for (const room of run(() => g.m_mapRooms.values()) || []) n += run(() => room.unread_message_count) || 0;
    return n;
  };

  const byName = (x, y) => x.name.localeCompare(y.name, undefined, { sensitivity: 'base' });

  function readSelf(a) {
    const self = run(() => a.FriendStore.self);
    return self && {
      name: run(() => self.display_name) || run(() => self.persona.m_strPlayerName) || '',
      avatar: run(() => self.persona.avatar_url_medium) || '',
      state: STATE[run(() => self.persona.m_ePersonaState)] || 'online',
    };
  }

  /*
   * Each friend's values from Steam's getters (name with nickname, avatar address, last online,
   * game name and icon), kept by the raw fields they follow. Read outside a MobX reaction those
   * getters compute on every call: the full read was ~28 ms with a few hundred friends. Dropped
   * every FRIEND_CACHE_MS, so a nickname change (no raw field here) still shows.
   */
  const FRIEND_CACHE_MS = 5 * 60 * 1000;
  let friendCache = new Map();
  let friendCacheAt = 0;

  /*
   * A friend's game's icon from Steam's app info (appInfoStore), which fetches a game's on first
   * ask: until then Steam's own GetCurrentGameIconURL hands back a dark placeholder picture, so
   * the address without it (icon_url_no_default), empty until the info is in (quickSig then
   * sees it arrive and the rail is drawn again)
   */
  let appInfo = null;
  const gameIconOf = (appid) => {
    appInfo ||= SE.global('appInfoStore');
    return (appid && run(() => appInfo?.GetAppInfo(appid)?.icon_url_no_default)) || '';
  };

  function friendBase(f, p, id, cache, fresh) {
    const appid = p.m_unGamePlayedAppID || 0;
    const ingame = Boolean(run(() => p.is_ingame));
    // A game with no app id (a non-Steam game) is known only by its name: read for those few
    const otherGame = ingame && !appid ? run(() => p.GetCurrentGameName()) || '' : '';
    const icon = ingame ? gameIconOf(appid) : '';
    const key = `${p.m_ePersonaState}|${appid}|${ingame}|${otherGame}|${icon}|${p.m_strAvatarHash}|${p.m_strPlayerName}`;
    let base = cache.get(id);
    if (!base || base.key !== key) {
      base = {
        key,
        appid,
        ingame,
        online: Boolean(run(() => p.is_online)),
        name: run(() => f.display_name) || p.m_strPlayerName || '',
        avatar: run(() => p.avatar_url_medium) || '',
        last: run(() => p.last_seen_online) || 0,
        gameName: ingame ? run(() => p.GetCurrentGameName()) || '' : '',
        gameIcon: icon,
      };
    }
    fresh.set(id, base);
    return base;
  }

  // Every friend as a list item, sorted into the game they play, online or offline
  function readFriends(a) {
    const games = new Map();
    const online = [];
    const offline = [];
    const byId = new Map();
    const now = performance.now();
    const cache = now - friendCacheAt < FRIEND_CACHE_MS ? friendCache : new Map();
    if (cache !== friendCache) friendCacheAt = now;
    const fresh = new Map(); // this read's friends only: one who left the list leaves the cache

    for (const f of friendsOf(a)) {
      const p = f?.persona;
      if (!p) continue;
      const id = run(() => f.accountid) ?? run(() => p.GetAccountID());
      const base = friendBase(f, p, id, cache, fresh);
      const item = {
        id,
        name: base.name,
        avatar: base.avatar,
        state: STATE[p.m_ePersonaState] || 'offline',
        last: base.last,
      };
      byId.set(item.id, item);
      if (base.ingame) {
        const { appid } = base;
        const key = appid ? `a${appid}` : `n${base.gameName}`;
        // Rich presence changes with no raw field to follow: read for the few in game
        item.rp = run(() => p.GetCurrentGameRichPresence()) || COPY.inGame;
        let g = games.get(key);
        if (!g) {
          g = { key, appid, name: base.gameName, icon: base.gameIcon, friends: [] };
          games.set(key, g);
        }
        item.game = { key, appid, name: g.name, icon: g.icon };
        g.friends.push(item);
      } else if (base.online) {
        online.push(item);
      } else {
        offline.push(item);
      }
    }
    friendCache = fresh;
    return { games, online, offline, byId };
  }

  // Sorts online and offline in place; returns the games, most friends first
  function sortFriends(games, online, offline) {
    const list = [...games.values()].sort((x, y) => y.friends.length - x.friends.length || x.name.localeCompare(y.name));
    for (const g of list) g.friends.sort(byName);
    online.sort((x, y) => (x.state !== 'online') - (y.state !== 'online') || byName(x, y));
    offline.sort((x, y) => (y.last || 0) - (x.last || 0));
    return list;
  }

  function readGroups(a) {
    const groupById = new Map();
    const groups = groupsOf(a)
      .map((g) => {
        const item = {
          id: String(run(() => g.GetGroupID()) ?? run(() => g.m_ulGroupID) ?? ''),
          group: true,
          name: run(() => g.name) || '',
          avatar: groupAvatarURL(g),
          unread: groupUnread(g),
        };
        groupById.set(item.id, item);
        return item;
      })
      .filter((g) => g.id)
      .sort(byName);
    return { groups, groupById };
  }

  // Steam's favorites in its order (a friend or a chat group; a clan has no chat to open here)
  function readFavorites(a, byId, groupById) {
    return (run(() => a.FriendStore.FavoritesStore.favorites) || [])
      .map((fav) =>
        fav?.friend
          ? byId.get(run(() => fav.friend.accountid))
          : fav?.chat && groupById.get(String(run(() => fav.chat.GetGroupID()) ?? ''))
      )
      .filter(Boolean);
  }

  // Unread conversations, newest first: friends' (blocked ones aside), then group chats'
  function readChats(a, byId, groups) {
    const friendChats = (run(() => a.ChatStore.FriendChatStore.m_rgFriendChats) || [])
      .map((c) => {
        const unread = run(() => (c.is_blocked_friend ? 0 : c.unread_message_count)) || 0;
        const item = unread && byId.get(run(() => c.m_unAccountIDFriend));
        return item && { ...item, unread, at: run(() => c.time_last_message) || 0 };
      })
      .filter(Boolean)
      .sort((x, y) => y.at - x.at);
    return [...friendChats, ...groups.filter((g) => g.unread)];
  }

  // Steam's compact Favorites and Friends list settings
  function readCompact(a) {
    const settings = run(() => a.SettingsStore.FriendsSettings);
    return {
      favorites: Boolean(run(() => settings.bCompactQuickAccess)),
      list: Boolean(run(() => settings.bCompactFriendsList)),
    };
  }

  /*
   * What the rail draws, as a cheap fingerprint: raw fields in one pass (ids, status, game,
   * avatar hash, name; groups' and chats' unread, favorites, compact settings), none of Steam's
   * getters or the per-friend items read() builds (~6 ms with a few hundred friends). null when
   * Steam's stores don't answer as expected: the caller reads in full then.
   */
  function quickSig(a) {
    const parts = [];
    try {
      const self = a.FriendStore.self?.persona;
      parts.push(self?.m_ePersonaState, self?.m_strAvatarHash);
      for (const f of a.FriendStore.all_friends || []) {
        const p = f?.persona;
        if (!p) continue;
        const appid = p.m_unGamePlayedAppID || 0;
        // A game without an app id (a non-Steam game) is told apart by its name
        const game = appid || (p.is_ingame ? `n${run(() => p.GetCurrentGameName()) || ''}` : '');
        // Its icon too: Steam fetches a game's info on first ask, and the icon comes with it
        if (appid && p.is_ingame) parts.push(gameIconOf(appid) ? 1 : 0);
        parts.push(f.accountid, p.m_ePersonaState, game, p.m_strAvatarHash, p.m_strPlayerName);
      }
      for (const g of groupsOf(a)) parts.push(g.m_ulGroupID, groupUnread(g));
      for (const fav of a.FriendStore.FavoritesStore.favorites || []) {
        parts.push(fav?.friend?.accountid ?? `c${run(() => fav?.chat?.GetGroupID()) ?? ''}`);
      }
      for (const c of a.ChatStore.FriendChatStore.m_rgFriendChats || []) {
        if (c.unread_message_count) parts.push(c.m_unAccountIDFriend, c.unread_message_count);
      }
      const settings = a.SettingsStore.FriendsSettings;
      parts.push(settings?.bCompactQuickAccess, settings?.bCompactFriendsList);
    } catch {
      return null; /* a store not shaped as expected: read() in full instead */
    }
    return parts.join(',');
  }

  function read() {
    const a = app();
    if (!a) return null;
    const me = readSelf(a);
    const { games, online, offline, byId } = readFriends(a);
    const list = sortFriends(games, online, offline);
    const { groups, groupById } = readGroups(a);
    const favorites = readFavorites(a, byId, groupById);
    const chats = readChats(a, byId, groups);
    const compact = readCompact(a);
    return { me, games: list, online, offline, groups, favorites, chats, compact };
  }

  const store = {
    get: (k, d) => {
      try {
        return localStorage.getItem(k) ?? d;
      } catch {
        return d;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
      } catch { /* storage refused (full or blocked): kept in memory only */ }
    },
  };

  /*
   * "Dock at startup" (client/shared/settings/settings.js): Open or Folded sets how this session starts,
   * written where the dock keeps its choice; As left keeps what's there
   */
  const dockStart = SE.settings?.get('dock-start');
  if (dockStart === 'open' || dockStart === 'folded') {
    store.set('se-fdock-hidden', '0');
    store.set('se-fdock', dockStart === 'open' ? 'open' : 'rail');
  }

  /*
   * State the dock's parts share (the dock, its chat flyout, Steam's embedded Friends, chat
   * routing, menus). One object, so every part reads and sets the same values.
   */
  const state = {
    dockHidden: store.get('se-fdock-hidden', '0') === '1',
    manualWindowOpen: 0,
    allowNativeWindow: false,
    // Open or rail as drawn; the saved choice is store 'se-fdock' (small windows fold it, ui.js)
    mode: store.get('se-fdock', 'open'),
    view: 'steam',
    steamError: '',
    destroyed: false,
    statusTimer: 0,
    firstGameOpened: false,
    filter: '',
    searchText: '',
    searching: false,
    data: null,
    sig: '',
    flyKey: null,
    // The open "+N" flyout's search text (ui.js)
    flyQuery: '',
    flyTimer: 0,
    readAt: 0,
    // The rail's last fingerprint (quickSig) and when read() last ran in full (dock.js render)
    quick: null,
    fullAt: 0,
    steamMounted: false,
    steamRoot: null,
    chatContext: null,
    activeChatFriend: null,
    dockTabs: null,
    // The flyout's box follows only the window size, the dock's mode and the kind of chat, so the
    // layout reads (computed style, dock rect) happen when one of those changes, not every frame.
    geometryCache: null,
    chatNavigationUntil: 0,
    focusedBrowserView: null,
    foregroundApp: null,
    openingDockChat: 0,
  };
  const flyoutOwnedTabs = new Map();
  const managerTimers = new Set();
  const openGames = new Set();
  const closedSections = new Set(['offline']);

  Object.assign(ns, {
    COPY, STATE, ago: SE.ago, app, closedSections, ctx, flyoutOwnedTabs, friendsOf, groupsOf, importOf,
    managerTimers, openGames, quickSig, read, state, store,
  });
})(window.__se);
