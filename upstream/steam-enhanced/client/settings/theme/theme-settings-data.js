/*
 * Continues theme-settings.js (see its header), listed before it: what the settings window draws
 * per tab, section and setting (icons, names, the start pictures, a picker's choices), read from
 * window.__seThemeSettingsParts.data. No state, no listeners.
 */
((SE) => {
  const { run, t } = SE;

  // Each tab's icon (a mask token, core/icons-*.css) and the line under its title. The tabs run in
  // the order the schema first names them (client/shared/settings/settings-schema.js); this list follows it
  const TABS = {
    Appearance: ['--se-icon-palette', t('How the theme looks, in every window and web page.')],
    Navigation: ['--se-icon-rail', t('The rail, the title bar, menus and shortcuts.')],
    Startup: ['--se-icon-power', t('What shows while Steam and its windows load.')],
    Home: ['--se-icon-home', t("The Library's Home: its stage and the games it features.")],
    Library: ['--se-icon-library', t('Game pages, the game list and covers.')],
    Collections: ['--se-icon-folder', t("A collection's page: its header and covers.")],
    Friends: ['--se-icon-friends', t('The Friends dock, chats and friend cards.')],
    Toasts: ['--se-icon-bell', t("Steam's notification toasts.")],
    Overlay: ['--se-icon-tv', t('The in-game Steam Overlay.')],
    'Web pages': ['--se-icon-globe', t('Store, Community, Support and Checkout.')],
    Millennium: ['--se-icon-millennium', t("Millennium's own settings.")],
    Developer: ['--se-icon-code', t("Steam's developer mode, and what to send with a bug report.")],
  };

  // The schema's tab and section names (kept in English as keys) as they're drawn
  const NAMES = {
    Appearance: t('Appearance'), Navigation: t('Navigation'), Startup: t('Startup'), Home: t('Home'),
    Library: t('Library'), Collections: t('Collections'), Friends: t('Friends'), Toasts: t('Toasts'),
    Overlay: t('Overlay'), 'Web pages': t('Web pages'), Millennium: 'Millennium', Developer: t('Developer'), Steam: 'Steam', Theme: t('Theme'),
    'Background art': t('Background art'), Chats: t('Chats'),
    Accessibility: t('Accessibility'),
    'Clicks and menus': t('Clicks and menus'), Covers: t('Covers'), Dock: t('Dock'), Downloads: t('Downloads'),
    Entrance: t('Entrance'), Extensions: t('Extensions'), 'Featured games': t('Featured games'), 'Friend cards': t('Friend cards'),
    'Friend menu': t('Friend menu'), 'Game list': t('Game list'), 'Game page': t('Game page'), 'Glass & art': t('Glass & art'), Header: t('Header'),
    Keyboard: t('Keyboard'), Layout: t('Layout'), Loading: t('Loading'), Look: t('Look'), Menus: t('Menus'), Opening: t('Opening'),
    Overview: t('Overview'), Panels: t('Panels'), Rail: t('Rail'), Sites: t('Sites'),
    'Switching games': t('Switching games'), Timing: t('Timing'), 'Title bar': t('Title bar'),
  };
  const nameOf = (key) => NAMES[key] || key;

  // Each setting's icon in its row's tile (a mask token, core/icons-*.css)
  const ICONS = {
    'theme-settings-open': 'sliders',
    'steam-dev-mode': 'console', 'debug-mode': 'code',
    font: 'typeface', 'font-custom': 'typeface', 'game-colour': 'palette', contrast: 'contrast', 'focus-ring': 'eye', corners: 'corner', avatars: 'user', glass: 'glass', backdrop: 'photo', 'backdrop-web': 'globe', 'blur-windows': 'glass', 'blur-material': 'glass','see-through-tint': 'contrast', popups: 'menu-shadow', 'menu-hints': 'list', 'tray-games': 'games', 'rail-labels': 'rail-labels', 'rail-recent': 'clock',
    'game-art': 'photo', motion: 'motion', startup: 'startup-screen',
    spinner: 'refresh', 'game-list-width': 'view-expanded', 'dock-width': 'view-expanded', toasts: 'bell',
    'toasts-in-game': 'console', overlay: 'tv',
    'overlay-darkness': 'moon', 'click-opens': 'click', 'menu-hover': 'hover', shortcuts: 'key', search: 'search',
    'millennium-open': 'millennium', 'library-manager-open': 'library-manager',
    home: 'home', 'steam-home-parts': 'grid', 'whats-new-art': 'photo', 'whats-new-summary': 'news',
    'whats-new-cards': 'cards-row', 'stage-source': 'home-stage', 'stage-collection': 'folder', 'stage-count': 'list-ordered', 'stage-details': 'info',
    'stage-nav': 'stage-picker', 'stage-cycle': 'restore', 'stage-rest': 'moon', 'panel-style': 'cards-row', 'stage-motion': 'art-zoom',
    'hover-delay': 'clock', 'avatar-name': 'user', 'game-count': 'library', 'rail-buttons': 'rail',
    'dock-start': 'power', 'offline-friends': 'user-offline', 'offline-members': 'user-offline', 'chat-open': 'bubble', 'friend-menu-games': 'games', 'hover-cards': 'id-card', 'hover-card-delay': 'clock',
    'profile-backgrounds': 'photo',
    'toast-time': 'clock', 'toast-queue': 'list', 'stage-position': 'move', 'toast-ach-art': 'photo',
    'toast-hover': 'pause',
    'web-store': 'store', 'web-community': 'community', 'web-others': 'globe', 'page-width': 'view-expanded',
    'store-section-style': 'cards-row', 'store-title': 'typeface', 'guide-colours': 'palette',
    'game-sections': 'grid', 'play-bar-style': 'play', 'play-button': 'palette', 'section-style': 'cards-row', 'game-list-icons': 'list-icons', 'dim-uninstalled': 'drive-download', 'cover-chips': 'check-circle', 'cover-chips-show': 'eye', 'cover-friends': 'friends', 'deck-badge-show': 'deck', 'release-chips': 'sparkle', 'rarity-tiers': 'badge', 'logo-place': 'move',
    'collection-header': 'fold', 'collection-art': 'motion', 'ach-rows': 'trophy', 'downloads-style': 'cards-row',
    'game-list-store': 'store', 'game-list-community': 'community', 'game-list-downloads': 'drive-download',
    'startup-wait': 'pause',
  };

  /*
   * Startup style: each choice's start in frames, left to right: the sign-in window
   * (client/startup/startup.js), the main window's entrance, the Library
   * (theme-settings-pictures.css). Steam's wall is the startup window's own picture.
   */
  const STARTUP_WALL = `url("${new URL('/images/client_login_bg_grid.jpg', location.href).href}")`;
  const MINI_LIBRARY =
    '<span class="se-ts-su-wf"><i data-col="rail"></i><i data-col="list"></i>' +
    '<i data-col="home"><b data-part="stage"></b><b data-part="board"></b></i>' +
    '<i data-col="friends"></i></span>';
  const frame = (kind, inner = '') => `<span class="se-ts-su-frame" data-frame="${kind}">${inner}</span>`;
  // The sign-in window: its lockup and two-step bar over the style's background
  const signin = (kind, inner = '') => frame(kind, `${inner}<b data-part="lockup"></b><b data-part="steps"></b>`);
  const STARTUP_SCENES = {
    sparks: signin('sparks') + frame('logo') + frame('library', MINI_LIBRARY),
    splash: signin('splash', '<i></i><i></i><i></i><i></i><i></i>') + frame('opening', MINI_LIBRARY) + frame('library', MINI_LIBRARY),
    quiet: signin('quiet') + frame('fade', MINI_LIBRARY) + frame('library', MINI_LIBRARY),
    steam: signin('wall') + frame('library', MINI_LIBRARY),
  };

  // A multi setting's choices' icons, by setting (Rail buttons: each rail button's own)
  const CHIP_ICONS = {
    'rail-buttons': {
      store: 'store', library: 'library', community: 'community', profile: 'user', alerts: 'bell',
      news: 'announcements', games: 'games', downloads: 'install', home: 'home-stage', friends: 'friends',
    },
    'game-sections': {
      cover: 'art-zoom', info: 'info', hltb: 'hourglass', achievements: 'badge', friends: 'friends', news: 'news', reviewask: 'record', activity: 'activity', screenshots: 'photo', cards: 'inventory',
      dlc: 'gift', additionalcontent: 'archive', controller: 'gamepad', workshop: 'workshop', review: 'thumb', notes: 'edit',
    },
    'web-store': {
      front: 'home', games: 'games', browse: 'compass', wishlist: 'heart', account: 'wallet', events: 'tag', other: 'more',
    },
    'web-community': {
      profiles: 'user', workshop: 'workshop', market: 'inventory', discussions: 'bubble', hubs: 'activity', groups: 'group',
      other: 'more',
    },
    'web-others': { help: 'help' },
  };

  /*
   * Settings kept as an id and chosen in the theme's picker (the schema's `picker`): their
   * choices as the picker's rows, the button's icon and its words with nothing chosen
   */
  const PICKERS = {
    // The Home stage's collections, as its menu lists them (client/home/stage/tray.js)
    collection: {
      icon: 'folder', placeholder: t('Find a collection'), none: t('Pick one'), empty: t('No collections yet'),
      rows: () =>
        (window.__seHomeStageParts?.userCollections?.() || []).map((c) => ({
          id: String(c.id),
          name: c.displayName || c.strName || String(c.id),
          sub: (run(() => c.visibleApps.length) || 0).toLocaleString(),
        })),
    },
  };

  (window.__seThemeSettingsParts ||= {}).data = {
    CHIP_ICONS, ICONS, nameOf, PICKERS, STARTUP_SCENES, STARTUP_WALL, TABS,
  };
})(window.__se);
