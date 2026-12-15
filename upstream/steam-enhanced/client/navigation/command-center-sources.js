/*
 * Navigation, part 2 of 6 (window.__seNavParts; client/navigation/title-bar-search.js names the
 * parts): what the command center finds and what each thing does. ns.commandSource() is asked as
 * the panel opens, reads each kind the first time it's needed, and gives
 *   find(text) → groups, the best match's first (no text: recent games and a few places), each
 *     { title, rows: [{ label, sub, icon | art | face, run, verb, action: { label, run } }] }
 *   icon: a mask token; art: a picture's copies; face: a friend (SE.friendStatus); action: the
 *   button at a row's end (Play, Install), also Ctrl+Enter; verb: what a click does, when that
 *   isn't just opening it.
 * It all comes from Steam's stores, the rail's menus and the settings' own lists, never from a
 * search of Steam's code, so it works on Steam's module build too (STEAM-NOTES.md).
 */
((SE) => {
  const ns = window.__seNavParts;
  if (!ns) return;
  const { run, t } = SE;

  const RECENT = 4;
  const MUSIC = 'type-music';
  const ADD_GAME = '--se-icon-folder-plus'; // Add a Non-Steam Game's, in the rail's Games menu

  /* ---------- Matching ---------- */

  // Case, accents and ™ ® © apart: "pokemon" finds "Pokémon™"
  const plain = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f™®©]/g, '').trim();
  const kept = new Map(); // a name → its plain form, kept across openings (a library's names)
  const plainName = (name) => {
    if (!kept.has(name)) kept.set(name, plain(name));
    return kept.get(name);
  };
  const wordsOf = (text) => text.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);

  /*
   * How well a name answers the text, 0 for not at all: the whole name, its start, the start of
   * its words ("red dead 2"), their initials ("gta", "cs2"), anywhere in it.
   */
  function score(name, text) {
    if (name === text) return 6;
    if (name.startsWith(text)) return 5;
    const words = wordsOf(name);
    const parts = wordsOf(text);
    if (parts.length && parts.every((part) => words.some((word) => word.startsWith(part)))) return 4;
    if (text.length > 1 && words.map((word) => word[0]).join('').startsWith(text)) return 3;
    return name.includes(text) ? 2 : 0;
  }

  // A name, else (from 3 letters) the line under it: "language" finds Interface
  const scoreRow = (row, text) =>
    score(plainName(row.label), text) || (text.length > 2 && row.sub && score(plainName(row.sub), text) === 4 ? 1 : 0);

  /* ---------- The library ---------- */

  const collections = () => SE.global('collectionStore');
  const lastPlayed = (app) => Number(app.rt_last_time_played) || 0;

  // Everything the library lists, hidden games out: games, software, soundtracks, videos, tools
  function libraryApps() {
    const found = [];
    for (const type of run(() => collections().appTypeCollections) || []) {
      for (const app of run(() => type.visibleApps) || []) found.push({ app, type: type.id, typeName: type.displayName });
    }
    return found;
  }

  function appAction(app, type) {
    if (type === MUSIC) return null;
    if (SE.isRunning(app.appid)) return null;
    if (!SE.isInstalled(app)) return { label: t('Install'), run: () => SE.installGame(app) };
    return { label: t('Play'), run: () => SE.runGame(app) };
  }

  function appLine(app, type, typeName) {
    if (SE.isRunning(app.appid)) return t('Running');
    if (type !== 'type-games') return typeName;
    if (SE.isShortcut(app) && !app.minutes_playtime_forever) return t('Non-Steam game');
    return SE.sortLabel?.of(SE.sortLabel.SORT.hours, app)?.text || '';
  }

  const appRow = ({ app, type, typeName }) => ({
    label: app.display_name,
    sub: appLine(app, type, typeName),
    art: SE.iconURLs(app),
    icon: '--se-icon-library',
    run: () => SE.navigate(`/library/app/${app.appid}`),
    action: appAction(app, type),
  });

  /* ---------- Friends and collections ---------- */

  const FRIEND_ORDER = { ingame: 3, online: 2, away: 1, offline: 0 };
  const friends = () =>
    run(() => [...SE.global('g_FriendsUIApp', (app) => app.FriendStore).FriendStore.all_friends]) || [];

  // By the name shown (a nickname too) or their own
  const friendScore = (player, text) =>
    Math.max(...[run(() => player.display_name), run(() => player.persona.m_strPlayerName)].map((name) => (name ? score(plain(name), text) : 0)));

  function friendRow(player) {
    const face = SE.friendStatus?.(player);
    return face && {
      label: face.name,
      sub: face.line,
      face,
      run: () => window.__seFriendsDock?.openChat(player.accountid),
      verb: t('Chat'),
    };
  }

  const collectionRow = (collection) => {
    const count = run(() => collection.visibleApps.length) || 0;
    return {
      label: collection.displayName,
      sub: t.n(count, '{n} game', '{n} games'),
      icon: '--se-icon-folder',
      run: () => SE.navigate(`/library/collection/${encodeURIComponent(collection.id)}`),
    };
  };

  /* ---------- Pages, actions and settings ---------- */

  const open = (path) => () => SE.openPage(`steam://open/${path}`);
  // Steam's own word for a token, else the English
  const word = (token, english) => {
    const text = ns.localizeToken(token);
    // Without one, localizeToken gives the token spaced out
    return text && text.replace(/ /g, '') !== token.replace(/^#(?:Menu_)?/, '') ? text : english;
  };

  const queued = () => {
    const store = SE.global('downloadsStore', (value) => value.m_DownloadOverview !== undefined);
    const count = run(() => SE.downloadFeed.queue(store?.m_DownloadItems).length) || 0;
    return count ? t.n(count, '{n} in the queue', '{n} in the queue') : '';
  };
  const downloads = () => ({ label: t('Downloads'), sub: queued(), icon: '--se-icon-drive-download', run: () => SE.navigate('/library/downloads') });
  const screenshots = () => ({ label: t('Screenshots'), icon: '--se-icon-photo', run: open('screenshots') });
  const themeSettings = () => ({
    label: t('Theme settings'), sub: t('Look, startup, toasts, web pages'), icon: '--se-icon-sliders', run: () => window.__seThemeSettings?.open(),
  });

  // The rail's menus: pages, and the Games menu's dialogs (Activate a Product…) as actions
  const railRows = (games) =>
    ns.pageRows().filter((row) => (row.section === 'games') === games).map(({ label, hint, icon, run: go }) => ({ label, sub: hint, icon, run: go }));
  const pages = () => [downloads(), screenshots(), ...railRows(false)];

  function actions() {
    const header = window.__seHeaderActionsParts || {};
    return [
      ...railRows(true),
      themeSettings(),
      { label: t('Settings'), sub: t('Account, downloads, display'), icon: '--se-icon-settings', run: header.openSteamSettings },
      { label: 'Millennium', sub: t('Themes, plugins, updates'), icon: '--se-icon-millennium', run: header.openMillennium },
      { label: t('Library Manager'), sub: t('Theme and plugin settings'), icon: '--se-icon-library-manager', run: header.openLibraryManager },
      { label: t('Reload UI'), sub: t('Refresh the interface'), icon: '--se-icon-refresh', run: SE.reloadUI },
      { label: t('Restart Steam'), sub: t('Close and reopen Steam'), icon: '--se-icon-restart', run: header.askRestart },
      { label: t('Big Picture Mode'), sub: t('TV and controller mode'), icon: '--se-icon-tv', run: open('bigpicture') },
      { label: word('#Menu_SystemInfo', 'System Information'), sub: t("Your PC's hardware"), icon: '--se-icon-cpu', run: open('systeminfo') },
      { label: word('#Menu_SystemReport', 'System Report'), sub: t('Logs for troubleshooting'), icon: '--se-icon-report', run: open('systemreport') },
      { label: word('#Menu_About', 'About Steam'), sub: t('Version and credits'), icon: '--se-icon-info', run: open('about') },
    ].filter((row) => row.run);
  }

  // Steam's settings pages: token, English, link, icon, what's on it (as client/settings/dialog/shared.js)
  const STEAM_SETTINGS = [
    ['Account', 'Account', 'account', 'user', t('Your profile, wallet and how others find you')],
    ['Friends', 'Friends & Chat', 'friends', 'friends', t('How your friends list and chats look and behave')],
    ['Family', 'Family', 'family', 'family', t('Library sharing, parental controls and purchase requests')],
    ['Security', 'Security', 'security', 'lock', t('Sign-in, Steam Guard and devices')],
    ['Notifications', 'Notifications', 'notifications', 'bell', t('Toasts, sounds and where Steam reaches you')],
    ['Interface', 'Interface', 'interface', 'display', t('Language, start-up and how Steam looks')],
    ['Store', 'Store', 'store', 'store', t('What the store shows you')],
    ['Library', 'Library', 'library', 'library', t('Size, performance and what the list shows')],
    ['Downloads', 'Downloads', 'downloads', 'drive-download', t('Region, speed, updates and shaders')],
    ['Storage', 'Storage', 'storage', 'drive', t('Drives and what is installed on them')],
    ['Cloud', 'Cloud', 'cloud', 'cloud', t('Saves and screenshots')],
    ['InGame', 'In Game', 'ingame', 'console', t('The Steam Overlay, performance monitor and screenshots')],
    ['Accessibility', 'Accessibility', 'accessibility', 'accessibility', t('Size, contrast and motion')],
    ['Controller', 'Controller', 'controller', 'gamepad', t('Connected controllers and setup')],
    ['GameRecording', 'Game Recording', 'gamerecording', 'video', t('Record gameplay in the background or on demand')],
    ['Voice', 'Voice', 'voice', 'mic', t('Microphone, speakers and transmission')],
    ['RemotePlay', 'Remote Play', 'remoteplay', 'remote-play', t('Stream games between your devices')],
    ['Broadcast', 'Broadcast', 'broadcast', 'broadcast', t('Let friends watch you play')],
    ['Music', 'Music', 'music', 'music', t('Soundtrack playback in Steam')],
  ];

  function settings() {
    // Each page's own settings, as Settings search keeps them once you've seen the page
    const saved = run(() => JSON.parse(localStorage.getItem('se-settings-index')));
    const rows = STEAM_SETTINGS.flatMap(([token, english, path, icon, sub]) => {
      const label = word(`#Settings_Page_${token}`, english);
      const page = { label, sub, icon: `--se-icon-${icon}`, run: open(`settings/${path}`) };
      const inside = Array.isArray(saved?.[label]) ? saved[label] : [];
      return [page, ...inside.map((name) => ({ ...page, label: String(name), sub: label }))];
    });
    for (const item of SE.settings?.schema || []) {
      if (!SE.settings.applies(item)) continue; // its row is hidden there
      rows.push({ label: item.label, sub: t('Theme settings'), icon: '--se-icon-sliders', run: () => window.__seThemeSettings?.open(item.label) });
    }
    return rows;
  }

  /* ---------- Finding ---------- */

  const once = (read) => {
    let value;
    return () => (value ??= read());
  };

  // The best few of a list: [{ score, rank, item }], higher rank first where the score is level
  const best = (list, most, scoreOf, rankOf = () => 0) =>
    list
      .map((item) => ({ item, score: scoreOf(item) }))
      .filter((hit) => hit.score > 0)
      .map((hit) => ({ ...hit, rank: rankOf(hit.item) }))
      .sort((a, b) => b.score - a.score || b.rank - a.rank)
      .slice(0, most);

  ns.commandSource = () => {
    const apps = once(libraryApps);
    const rowsOf = { pages: once(pages), actions: once(actions), settings: once(settings) };

    const start = () => [
      {
        title: t('Recent games'),
        rows: apps().filter(({ app }) => lastPlayed(app)).sort((a, b) => lastPlayed(b.app) - lastPlayed(a.app)).slice(0, RECENT).map(appRow),
      },
      { title: t('Go to'), rows: [downloads(), screenshots()] },
      { title: t('Actions'), rows: [...railRows(true).filter((row) => row.icon === ADD_GAME), themeSettings()] },
    ];

    const search = (typed, text) => {
      const named = (title, list, most) => {
        const hits = best(list, most, (row) => scoreRow(row, text));
        return { title, score: hits[0]?.score || 0, rows: hits.map((hit) => hit.item) };
      };
      const drawn = (title, hits, draw) => ({ title, score: hits[0]?.score || 0, rows: hits.map((hit) => draw(hit.item)).filter(Boolean) });
      const groups = [
        drawn(t('Library'), best(apps(), 5, ({ app }) => score(plainName(app.display_name), text), ({ app }) => lastPlayed(app)), appRow),
        drawn(
          t('Friends'),
          best(friends(), 3, (player) => friendScore(player, text), (player) => FRIEND_ORDER[SE.friendStatus?.(player)?.state] || 0),
          friendRow
        ),
        drawn(
          t('Collections'),
          best(run(() => [...collections().userCollections]) || [], 2, (collection) => score(plainName(collection.displayName), text)),
          collectionRow
        ),
        named(t('Go to'), rowsOf.pages(), 3),
        named(t('Actions'), rowsOf.actions(), 3),
        named(t('Settings'), rowsOf.settings(), 3),
      ];
      // The best match's group first; level ones keep this order (sort is stable)
      groups.sort((a, b) => b.score - a.score);
      groups.push({
        title: t('More'),
        rows: [
          { label: t('Find "{text}" in the Store', { text: typed }), icon: '--se-icon-store', run: () => SE.openPage(`https://store.steampowered.com/search/?term=${encodeURIComponent(typed)}`) },
          { label: t('Show all in the game list'), icon: '--se-icon-list', run: () => ns.search.filterList(typed) },
        ],
      });
      return groups;
    };

    return {
      find(typed) {
        const text = plain(typed);
        return (text ? search(typed.trim(), text) : start()).filter((group) => group.rows.length);
      },
    };
  };
})(window.__se);
