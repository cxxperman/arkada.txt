/*
 * Client loader: which theme files each Steam window gets.
 *
 * skin.json injects core/core.js (the web pages' boot) and this loader into every window
 * (".*"); this file adds the runtime first (core/classmap.js, core/runtime.js) and decides
 * the rest. It sorts the window into groups by its title (GROUPS below) and adds every file
 * listed for those groups, in list order. To add a feature or a window group, edit this file
 * only: no skin.json change, no Steam restart.
 *
 * A feature split into parts is listed part by part, in the order its parts run. The parts are
 * classic scripts sharing one namespace object (window.__se<Feature>Parts): each takes what
 * earlier parts published, looks up later parts' names when it calls them, and publishes what
 * others use; a value parts reassign lives on the namespace's `live`. Not ES modules: in Steam's
 * popup windows a module's imports can stall (the toasts' windows among them), and a module's strict
 * mode throws on writes to Steam's objects that a classic script skips, which the theme's
 * patching relies on (the Steam menu). Every script here is a classic one.
 *
 * The list order is the cascade: a window's stylesheets are @imported in list order by one
 * <style id="se-sheets"> (addStylesheets), so rules that tie on specificity resolve the same in
 * every window. Scripts run in list order (a split feature's parts rely on it), and only
 * once core/runtime.js has published the runtime (window.__se): every script can take it as given.
 *
 * Files load with the loader's own query string, so whatever cache-busting Millennium puts on
 * this file carries over to every file.
 *
 * Web pages: skin.json's patches match web views too, so this loader also runs on Store,
 * Community and other web pages. Those have their own loaders (core/core.js starts them); here
 * they get only WEB_FILES, the window-agnostic basics. Client windows are served from
 * steamloopback.host or are about:blank popups of it.
 */
(() => {
  if (window.__seClient) return;

  /*
   * Window groups, by document.title (Millennium matched this window by the same title):
   *   all           every client window
   *   main          the main Steam window
   *   content       every window but menus and notification toasts
   *   desktop       content windows minus the overlay, Big Picture, Quick Access, Main Menu,
   *                 the Games List and browser find bars
   *   apart         desktop windows but the main one (Steam's Settings, dialogs, the theme's settings)
   *   overlay       the in-game overlay
   *   toasts        notification toasts
   *   notify        windows a friend notification can be clicked in (main, toasts, overlay, menus)
   *   tiers         windows that show achievement rarity tiers: desktop windows and the overlay
   *   tray          plain "Menu" popups: the tray menu's window (client/tray/tray.js checks it
   *                 holds the tray's rows, since other context menus share the title)
   *   libraryManager  the Library Manager's own window (Library Manager opens in › Window,
   *                 client/settings/library-manager/library-manager-window.js)
   */
  const GROUPS = {
    main: /^Steam$/,
    content: /^(?!.*(?:Menu|Supernav)$|notificationtoasts_)/,
    desktop:
      /^(?!Steam Games List$|.*(?:Menu|Supernav)$|notificationtoasts_|SP Overlay:|OverlayBrowser_|OverlayTab\d+_|SteamBrowser_Find$|Steam Big Picture Mode$|QuickAccess_|MainMenu_)/,
    overlay: /^SP Overlay:/,
    toasts: /^notificationtoasts_/,
    notify: /^(?:Steam$|notificationtoasts_|SP Overlay:)|Menu$/,
    tray: /^Menu$/,
    libraryManager: /^Library Manager$/,
  };
  GROUPS.tiers = { test: (title) => GROUPS.desktop.test(title) || GROUPS.overlay.test(title) };
  GROUPS.apart = { test: (title) => GROUPS.desktop.test(title) && !GROUPS.main.test(title) };

  /*
   * [group, folder, files]: a feature's files, in list order. The list order is the cascade
   * (stylesheets) and the run order (scripts).
   */
  /** @type {[group: string, folder: string, files: string[]][]} */
  const FEATURES = [
    // First: it has to patch Steam's startup restore before that runs (needs only the runtime)
    ['main', 'client/friends/', ['friends-background.js']],
    // Shared runtime pieces
    ['all', 'core/', ['font.css', 'tokens.css', 'icons-nav.css', 'icons-ui.css', 'icons-ui-settings.css', 'motion.css', 'images.css', 'images.js', 'levels.css']],
    ['all', 'client/shared/', ['popups/popup-layer.css', 'search-field.css', 'segmented.css', 'window-blur.css']],
    // The theme's settings, kept in step in every window (their stylesheets: applyOptions below)
    ['all', 'client/shared/', ['settings/settings-palette.js', 'settings/settings-schema.js', 'settings/settings.js']],
    // Theme settings › Developer: Debug mode in every window, Steam developer mode and the report (main)
    ['main', 'core/', ['debug-record.js']],
    ['main', 'client/shared/', ['debug-record.js']],
    ['all', 'client/shared/', ['debug-report.js']],
    // The spinner (it also holds the mark), the Library wireframe (Settings' previews)
    // and the columns' sizes (SE.columns), ahead of what uses them
    ['content', 'core/', ['spinner.css']],
    ['content', 'client/shared/', ['wireframe.css', 'wireframe.js']],
    ['main', 'client/shared/', ['column-resize.js']],
    // A friend's profile background and Steam's "?" picture (toasts, tray, chat, friend dialogs)
    ['content', 'client/shared/', ['mini-profile.js']],
    ['toasts', 'client/shared/', ['mini-profile.js']],
    ['tray', 'client/shared/', ['mini-profile.js']],
    // A page or steam:// link opened in the main window (the rail's menus, About Steam)
    ['content', 'client/shared/', ['open-page.js']],
    // Steam's own confirm dialog for a theme prompt (Reload UI during a call)
    ['main', 'client/shared/', ['steam-confirm.js']],
    ['main', 'client/shared/', ['plugin-rpc.js', 'popups/popup-layer.js', 'popups/popup-layer-panel.js', 'popups/popup-layer-menu.js', 'popups/see-through.js', 'window-blur.js', 'popups/picker.js', 'popups/menu.js', 'popups/menu.css', 'popups/picker.css', 'news-feed.js', 'news-cards.js', 'column-resize.css', 'window-fold.js', 'steam-service.js', 'friend-plays.js', 'game-card.css', 'game-card.js']],
    // Steam's live download feed: the rail's card and the Downloads page (main), Settings ›
    // Downloads (the settings window)
    ['desktop', 'client/shared/', ['download-feed.js']],
    ['notify', 'client/friends/', ['friend-notification-clicks.js']],
    // In-game overlay (backdrop darkness only for now)
    ['overlay', 'client/overlay/', ['overlay.css']],
    // Notification toasts
    ['toasts', 'client/toasts/', [
      'card.css', 'toasts.css', 'card.js', 'context.js', 'config.js', 'steam.js', 'stage.js', 'hub.js', 'placement.js',
      'scan.js', 'main.js',
    ]],
    // Startup and sign-in (the spinner they use: above)
    ['content', 'client/startup/', ['startup.css', 'startup.js', 'sign-in.css']],
    ['desktop', 'client/shared/', ['native-tooltips.js']],
    // Library, title bar and navigation
    ['main', 'client/library/', ['artwork.css']],
    ['main', 'client/game-page/', ['always-open-game-details.js']],
    ['main', 'client/home/', ['news-hub.js']],
    ['main', 'client/header/', ['header-actions.css', 'header-shortcuts.js', 'header-actions.js']],
    ['main', 'client/browser/', ['url-bar.css', 'url-bar.js']],
    ['main', 'client/navigation/', ['icons.css']],
    ['main', 'client/header/', ['header-tooltips.js', 'downloads-card.css', 'downloads-card.js', 'announcements.js']],
    ['main', 'client/navigation/', ['sidebar-icons.css', 'sidebar-icons.js']],
    ['main', 'client/header/menu/', [
      'shared.js', 'api.js', 'menus.js', 'account.js', 'actions.js', 'hover.js', 'popups.js',
      'placement.js', 'patch.js', 'main.js',
    ]],
    ['main', 'client/navigation/', [
      'nav-rail.css', 'title-bar.css', 'title-bar-filters.css', 'filters-panel.css', 'command-center.css',
      'title-bar-search.js', 'command-center-sources.js', 'command-center.js', 'title-bar.js', 'title-bar-tips.js',
      'nav-rail.js', 'filters-panel.js',
    ]],
    ['main', 'client/navigation/', ['rail-recent.css', 'rail-recent.js']],
    ['main', 'client/library/', [
      'library.css', 'library-home.css', 'library-covers.css', 'game-list.css', 'game-list.js',
      'game-drag.css', 'game-drag.js', 'sort-labels.js', 'open-game-menu.js', 'ready-filter.js',
    ]],
    ['main', 'client/library/collections/', [
      'collections.css', 'collections-list.css', 'collections.js', 'collections-grid.js',
      'collections-preview.css', 'collections-preview.js', 'collections-art.css', 'collections-art.js',
      'collections-list.js', 'collections-all.js',
    ]],
    ['main', 'client/library/', ['cover-state.css', 'cover-state.js', 'cover-prefetch.js']],
    // Started on a Store or Community page: the Library rendered once, so its list is beside it
    ['main', 'client/library/', ['start-on-page.js']],
    // The library's right-click menus (games, collections, Home's updates and shelves): part of the Steam menu's patching
    // (client/header/menu/)
    ['main', 'client/library/', ['game-menu.js', 'game-menu-collections.js', 'collection-menu.js', 'home-menus.js']],
    // Text and text fields' right-click menu, laid out by the same code
    ['main', 'client/shared/', ['popups/text-menu.js']],
    // A friend's right-click menu, then the friends list's game, category and group chat menus,
    // laid out by the game menu's code (ns.libraryMenus)
    ['main', 'client/friends/', ['friend-menu.js', 'group-menus.js']],
    // Downloads page
    ['main', 'client/downloads/', [
      'downloads.css', 'downloads-queue.css', 'downloads-buttons.css', 'downloads-library.css',
    ]],
    ['main', 'client/downloads/page/', [
      'shared.js', 'native.js', 'library.js', 'backdrop.js', 'read.js', 'hero.js', 'transfer.js',
      'queue.js', 'row-text.js', 'drag.js', 'pass.js', 'support.js', 'main.js',
    ]],
    // A call bar's stand-ins for Steam's call buttons (the dock's flyout, chat windows: SE.callTools)
    ['desktop', 'client/friends/', ['call-tools.js']],
    // Friends dock
    ['main', 'client/friends/', [
      'friends-dock.css', 'friends-dock-chat.css', 'friends-dock-chat-group.css',
      'friends-dock-chat-rail.css',
    ]],
    ['main', 'client/friends/dock/', [
      'templates.js', 'data.js', 'ui.js', 'routing.js', 'routing-patches.js', 'flyouts.js', 'member-list.js', 'embed.js',
      'dock.js', 'chat-popup.js', 'chat-frame.js', 'friend-card.js', 'main.js',
    ]],
    ['main', 'client/friends/', ['playing-card.js']],
    ['main', 'client/library/', ['sort-segments.css', 'sort-segments.js']],
    // Library Home
    ['main', 'client/home/', ['home-shelves.css', 'home-shelves.js', 'whats-new.css', 'shelf-arrange.css', 'shelf-arrange.js', 'shelf-picker.js', 'shelf-expand.js', 'shelf-hover.css', 'shelf-hover.js', 'shelf-spacing.js', 'sort-tags.js']],
    ['main', 'client/home/stage/', ['stage.css', 'stage-hero.css', 'stage-settings.css', 'stage-tray.css', 'stage-shelves.css', 'stage-panels.css', 'stage-narrow.css', 'util.js', 'tray.js', 'picks.js', 'stage-settings.js', 'paged.js', 'panels-favorites.js', 'panels-news.js', 'panels-friends.js', 'board-drag.js', 'board-resize.js', 'board.js', 'home-mode.js', 'stage.js', 'play-state.js', 'stage-art.js', 'stage-colour.js', 'stage-rest.js', 'data.js', 'main.js']],
    // What the Splash start draws, kept for the next one (its entrance: SPLASH_FILES, below)
    ['main', 'client/startup/', ['splash-keep.js']],
    // Menus, hover cards, notifications, dialogs
    ['all', 'client/dialogs/', ['dialogs.css', 'dialogs-rebuilt.css', 'confirm.css']],
    ['content', 'client/dialogs/', ['library/install.css', 'library/eula.css']],
    ['all', 'client/shared/', ['hover-cards.css']],
    ['all', 'client/friends/', ['friend-hover.css', 'friend-hover.js']],
    ['all', 'client/header/', ['notifications.css', 'notifications.js', 'account-menu.css', 'steam-menu.css']],
    ['all', 'client/library/', ['game-menu.css', 'collection-menu.css', 'home-menus.css']],
    ['all', 'client/shared/', ['popups/text-menu.css']],
    ['all', 'client/friends/', ['friend-menu.css', 'group-menus.css']],
    ['all', 'client/header/', ['window-controls.css']],
    // The tray menu (Steam's icon in the Windows tray)
    ['tray', 'client/tray/', ['tray.css', 'tray.js']],
    ['content', 'client/dialogs/utility/', [
      'base.css', 'servers.css', 'media.css', 'library-tools.css', 'modals.css', 'friends.css',
      'standalone.css',
    ]],
    // A rebuilt dialog's tooltips and copied flash (About Steam, System Information, System Report)
    ['content', 'client/shared/', ['dialog-controls.css', 'dialog-controls.js']],
    ['content', 'client/dialogs/', ['system/system-info.css', 'system/system-info.js', 'system/about-steam.css', 'system/about-steam.js', 'system/survey.css', 'system/survey.js', 'system/system-report.css']],
    ['content', 'client/dialogs/system/system-report/', ['shared.js', 'parse.js', 'view.js', 'main.js']],
    ['content', 'client/dialogs/', ['library/add-non-steam.css', 'library/add-non-steam.js']],
    ['desktop', 'client/dialogs/', [
      'dialog-art.js',
      'library/activate-product.css', 'library/activate-product.js', 'library/backups.css', 'library/backups.js',
      'library/install.js', 'library/eula.js', 'library/uninstall.css', 'library/uninstall.js',
      'library/new-collection.css', 'library/new-collection.js', 'library/delete-collection.css',
      'library/delete-collection.js', 'library/mark-private.css', 'library/mark-private.js',
      'exit-game.css', 'exit-game.js', 'library/cd-keys.css', 'library/cd-keys.js',
      'friends/friend-picker.css', 'friends/friend-picker.js', 'friends/friend-dialogs.css',
      'friends/friend-dialogs.js', 'friends/group-settings.css', 'friends/group-settings.js',
      'report-content.css', 'whats-new-settings.css', 'whats-new-settings.js',
    ]],
    // Plugin integrations
    ['main', 'compat/hltb-for-steam/', ['hltb-for-steam.css', 'hltb-for-steam.js']],
    ['all', 'compat/extendium/', ['extendium.css', 'extendium-manager.css']],
    ['content', 'compat/extendium/', ['manager.js']],
    ['desktop', 'compat/steam-size-on-disk/', ['size-on-disk.css', 'size-on-disk.js']],
    ['main', 'compat/playercount-badge/', ['playercount-badge.css']],
    ['main', 'compat/protondb-library-badges/', ['protondb-library-badges.css']],
    ['tiers', 'client/shared/', ['achievement-tiers.css']],
    ['desktop', 'compat/achievement-manager/', ['achievement-manager.css', 'achievement-manager.js']],
    ['desktop', 'compat/steamgriddb/', ['steamgriddb.css', 'steamgriddb-browser.css', 'steamgriddb.js']],
    // Easy SteamGrid: its SGDB buttons (Home's after library-home.css), their menus as the theme's,
    // its picker window (a popup of its own)
    ['desktop', 'compat/easy-steamgrid/', ['easy-steamgrid.css', 'easy-steamgrid.js']],
    ['desktop', 'compat/game-theme-song/', ['game-theme-song.css', 'game-theme-song.js']],
    // Game page and achievements
    ['main', 'client/game-page/', [
      'layout.css', 'layout-play.css', 'layout-missing.css', 'layout-narrow.css', 'play-bar.css', 'play-button.css', 'overview.css', 'achievements.css', 'friends.css', 'cards.css',
      'activity.css', 'activity-feed.css', 'activity-entries.css', 'activity-comments.css', 'news.css', 'shot-viewer.css', 'spotlights.css', 'player-count.css',
      'logo-free.css', 'game-name.css', 'game-hero.css',
      'util.js', 'achievements.js', 'achievements-feed.js',
      'layout.js', 'facts.js', 'friends.js', 'activity.js', 'feed-groups.js', 'news.js', 'feed-tools.js', 'shot-viewer.js', 'cards.js', 'page.js', 'summary.js', 'play-bar.js', 'play-bar-links.js', 'play-bar-copy.js', 'play-button.js', 'page-reveal.js', 'logo-free.js', 'game-name.js', 'game-hero.js', 'game-colour.js', 'backdrop.js', 'main.js',
    ]],
    ['main', 'client/achievements/', ['achievements-page.css', 'achievements-page.js']],
    // Friends list and chat windows
    ['desktop', 'client/friends/', ['chat/chat-tooltips.js']],
    ['desktop', 'client/friends/list/', [
      'friends.css', 'friends-search.css', 'friends-rows.css', 'friends-requests.css',
      'friends-chats.css', 'friends-window.css', 'friends-list.js', 'friends-place.js',
    ]],
    ['desktop', 'client/friends/chat/', [
      'tabs.css', 'header.css', 'messages.css', 'bubbles.css', 'input.css', 'voice.css', 'calls.css', 'members.css',
      'icons.css', 'groups.css', 'chat.js',
    ]],
    ['all', 'core/', ['scrollbars.css', 'scrollbars.js']],
    ['all', 'core/', ['emoticon-picker.css', 'emoticon-picker-games.js', 'emoticon-picker.js']],
    // Settings, game properties, Millennium, storage
    ['desktop', 'client/settings/dialog/', [
      'layout.css', 'controls.css', 'controls-rows.css',
      'pages/pages.css', 'pages/pages-notifications.css', 'pages/pages-interface.css', 'pages/pages-store.css',
      'pages/pages-library.css', 'pages/pages-downloads.css', 'pages/pages-cloud.css', 'pages/pages-ingame.css',
      'pages/pages-accessibility.css', 'pages/pages-hero.css', 'pages/pages-controller.css',
      'pages/pages-gamerecording.css', 'pages/pages-voice.css', 'pages/pages-remoteplay.css',
      'pages/pages-broadcast.css', 'pages/pages-music.css',
      'storage.css', 'search.css', 'game-properties.css', 'game-properties-install.css',
      'game-properties-extras.css', 'spacing.css',
    ]],
    // A toast as the theme draws it, for the samples on Settings › Notifications and In Game;
    // not in the main window, where its rules cost every style pass (~2 ms on a big Home)
    ['apart', 'client/toasts/', ['card.css', 'card.js']],
    ['desktop', 'client/settings/dialog/', [
      'shared.js', 'options.js', 'search.js', 'window.js', 'sidebar.js', 'layout.js', 'props-pages.js',
      'props-header.js', 'props.js',
    ]],
    // Steam Settings' pages, only in its own window: in the main one (where Millennium Settings can
    // open, so the parts around them load there) their ~40 watchers tested every change (~5 ms/s)
    ['apart', 'client/settings/dialog/', [
      'account.js', 'friends.js', 'family.js', 'security.js',
      'notifications.js', 'interface.js', 'taskbar.js', 'store.js', 'library.js', 'downloads.js', 'cloud.js',
      'ingame.js', 'accessibility.js', 'controller.js', 'gamerecording.js', 'voice.js', 'remoteplay.js',
      'broadcast.js', 'music.js',
    ]],
    ['desktop', 'client/settings/dialog/', ['main.js']],
    ['desktop', 'client/settings/millennium/', [
      'millennium.css', 'millennium-window.css', 'millennium-redesign.css', 'millennium-editor.css',
      'millennium-plugins.css', 'millennium-updates.css', 'millennium-logs.css', 'millennium-general.css',
      'millennium-icons.js', 'millennium-plugins.js', 'millennium-updates.js', 'millennium-logs.js',
      'millennium-pages.js',
    ]],
    // Brew Hub's page in Millennium Settings: after the Millennium files, whose icons and fillHeight it reads
    ['desktop', 'compat/brew-hub/', ['brew-hub.css', 'brew-hub-readme.css', 'brew-hub-settings.css', 'brew-hub.js']],
    ['main', 'client/settings/millennium/', ['millennium-runtime.js', 'millennium-window.js']],
    // The changelog dialog: in Steam's frame through millennium-window.js's themeDialog
    ['main', 'client/dialogs/', ['changelog.css', 'changelog.js']],
    // The theme's own settings window: drawn from the main window into a Steam popup (its
    // popup runtime: millennium-window.js), styled in that popup
    ['desktop', 'client/settings/theme/', ['theme-settings.css', 'colour-picker.css', 'theme-settings-pictures.css', 'spinner-previews.css']],
    ['main', 'client/settings/theme/', ['theme-settings-data.js', 'theme-settings.js', 'colour-picker.js']],
    ['main', 'client/settings/library-manager/', ['library-manager.css', 'library-manager-data.js', 'library-manager.js', 'library-manager-window.js']],
    // The same, in the Library Manager's own window (Library Manager opens in › Window)
    ['libraryManager', 'client/settings/library-manager/', ['library-manager.css', 'library-manager-data.js', 'library-manager.js']],
    ['main', 'client/game-page/', ['player-count.js', 'warm.js']],
  ];
  /** [group, file] in list order */
  const FILES = FEATURES.flatMap(([group, folder, files]) => files.map((file) => [group, folder + file]));

  /** What web pages take from this list: the broken-image guard, scrollbars, emoticon picker. */
  const WEB_FILES = new Set([
    'core/images.css',
    'core/images.js',
    'core/scrollbars.css',
    'core/scrollbars.js',
    'core/emoticon-picker.css',
    'core/emoticon-picker-games.js',
    'core/emoticon-picker.js',
  ]);
  const onWeb = /^https?:$/.test(location.protocol) && location.hostname !== 'steamloopback.host';

  const self =
    document.currentScript?.src ||
    [...document.scripts].find((script) => /\/client\/loader\.js(?:[?#]|$)/.test(script.src))?.src;
  if (!self) {
    console.warn('[Steam Enhanced] Client loader: theme folder not found from this window.');
    return;
  }

  const query = new URL(self).search;
  let fresh = ''; // a dev reload's stamp (devReload below): a URL built after it comes past the cache
  const asset = (file) => {
    const url = new URL(`../${file}`, self);
    url.search = query;
    if (fresh) url.searchParams.set('se-reload', fresh);
    return url.href;
  };

  const root = document.documentElement;
  const head = document.head ?? root;
  const groups = new Set(['all']);
  if (!onWeb) {
    for (const [group, test] of Object.entries(GROUPS)) if (test.test(document.title)) groups.add(group);
  }
  const added = new Set();

  /*
   * No flash of Steam's own look. `blocking="render"` only holds a first paint the loader beats,
   * and Millennium may inject it after <body> exists. So, as core/core.js does on web pages,
   * the window waits under a cover until every file it was given has loaded (scripts run, so
   * features have started), then for the main thread's first idle moment, so the theme's first
   * DOM work is done before anything shows. [data-se-styled] then lifts the cover. If a file never settles, a CSS timer lifts it
   * anyway at FALLBACK_MS. Menus aren't guarded: they open often and get little from the theme.
   *
   * The main window waits longer. Steam first shows its own loading spinner there, then builds
   * the Library over a second or two (hero, tiles, What's New, art, the Friends dock), so it
   * holds the cover until that has settled: no big Steam spinner on screen, no bursts of new
   * elements, no pictures in view still loading, for SETTLE_QUIET_MS in a row (so the gap
   * between Steam's spinner going and the Library starting isn't taken for the end), checked
   * every SETTLE_STEP_MS, for at most SETTLE_MAX_MS. The whole page then shows at once instead
   * of piece by piece.
   *
   * Opaque windows: the cover is html::after, a plain sheet of the theme's background over the
   * window, which draws underneath it as normal. Lifting it fades that one sheet (opacity, on
   * the compositor), so the entrance stays smooth however busy the page is; animating the
   * window itself would repaint all of it every frame, at exactly the busiest moment. With the
   * logo entrance, the mark builds on the cover (#se-cover-mark, markCSS), then its cards are dealt
   * onto the Library's places (dealCards) and the cover fades from under them.
   *
   * Transparent windows (overlay, toasts, Big Picture side menus) can't take a cover over the
   * game: their body is just hidden until ready, then shown.
   */
  const MENU = /(?:Menu|Supernav)$/.test(document.title); // menus and the store's dropdowns
  // For window-level rules (options/appearance/popups-solid.css)
  if (MENU) root.setAttribute('data-se-menu-window', '');
  const TRANSPARENT = /^(?:SP Overlay:|notificationtoasts_|OverlayBrowser_|OverlayTab\d+_|QuickAccess_|MainMenu_)/;
  const MAIN = groups.has('main');
  const SETTLE_STEP_MS = 150;
  const SETTLE_QUIET_MS = 450;
  const SETTLE_MAX_MS = 3000;
  const SETTLE_BURST = 6; // new elements per step that still count as building
  const FALLBACK_MS = MAIN ? SETTLE_MAX_MS + 500 : 1500;
  const LIFT_MS = 300;
  const IDLE_MAX_MS = 400;
  let pending = 0;
  let revealed =
    onWeb || // core/core.js guards web pages
    MENU ||
    root.hasAttribute('data-se-styled') ||
    !!document.getElementById('se-guard');

  const WAIT = 'html:not([data-se-styled])';
  const LIFT = 'html[data-se-lifting]';
  const LOGO_LIFT = 'html[data-se-lifting="logo"]';
  /*
   * The theme's settings (client/shared/settings/settings.js, localStorage "se-settings", shared by every
   * client window): the option stylesheets they switch on and the colour palette, in one
   * <style id="se-options"> after se-sheets. Read here, before the window's first paint, so it
   * never shows the defaults first; settings.js calls applyOptions again on a change. A new
   * <style> replaces the old once its imports are in, so the look never drops to the defaults
   * in between.
   */
  const SETTINGS_KEY = 'se-settings';
  const OPTION_FILE = /^options\/[a-z-]+\/[a-z0-9-]+\.css$/;
  const readSettings = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
      return saved && typeof saved === 'object' ? saved : {};
    } catch {
      return {};
    }
  };
  const settings = readSettings();

  /*
   * Steam's moves in an in-game toast window, held from here until the toast code takes them
   * over (client/toasts/placement.js holdSpot). The overlay takes a window's moves only until it
   * first places it, and that can come before client/toasts/ has started (~40 ms in): the window
   * then stays in Steam's corner for good, and the stage can't draw. So while the stage would
   * draw here (Restyle toasts and Toasts in game on, the Stage style), Steam's first moves wait
   * here, not passed on, for at most MOVE_HOLD_MS; after that they pass on as Steam made them, so
   * a toast code that never comes still leaves Steam's toast placed (its slide-in lasts ~300 ms).
   * It stays in place for the window's life: a toast code torn down hands its moves back
   * (take(null)), and one run again (a dev JS reload) takes them over the same way.
   */
  const MOVE_HOLD_MS = 250;
  const moveHold = (() => {
    const title = document.title;
    if (!/^notificationtoasts_/.test(title) || /_desktop$/.test(title)) return null;
    const chosen = settings.values || {};
    if (chosen.toasts === 'off' || chosen['toasts-in-game'] === 'off') return null;
    const W = window.SteamClient?.Window;
    if (typeof W?.MoveTo !== 'function') return null;
    const native = W.MoveTo;
    const until = performance.now() + MOVE_HOLD_MS;
    let taker = null;
    let held = 0;
    const early = function MoveTo(...args) {
      if (taker) return taker.apply(this, args);
      if (performance.now() < until) {
        held++;
        return undefined;
      }
      return native.apply(this, args);
    };
    try {
      W.MoveTo = early;
    } catch { /* a MoveTo that can't be replaced: checked just below */ }
    if (W.MoveTo !== early) return null;
    return {
      native,
      held: () => held,
      take(fn) {
        taker = fn;
      },
    };
  })();

  /*
   * Steam's own opening of the Friends window at startup, held from here until
   * client/friends/friends-background.js takes it over. On a Reload UI Steam restores it about a
   * second after making this window, before the runtime and that script are in: the window then
   * flashed over the cover until it was closed.
   */
  const friendsHold = (() => {
    if (!MAIN) return null;
    const NAME = 'ShowPopupFriendsListAtStartup';
    let held = false;
    try {
      const app = window.opener?.g_FriendsUIApp;
      if (typeof app?.[NAME] !== 'function') return null;
      const own = Object.getOwnPropertyDescriptor(app, NAME);
      const hold = () => {
        held = true;
      };
      Object.defineProperty(app, NAME, { configurable: true, writable: true, value: hold });
      return {
        app,
        // Steam's function put back; true when Steam had asked for the window meanwhile
        release() {
          if (app[NAME] === hold) {
            if (own) Object.defineProperty(app, NAME, own);
            else delete app[NAME];
          }
          const asked = held;
          held = false;
          return asked;
        },
      };
    } catch {
      return null; // a frozen object refuses the patch: friends-background.js closes the window, as late as it comes
    }
  })();

  /*
   * The entrance (logo | splash | fade | none) is the Startup style's, read from the settings above (Sparks,
   * the default, isn't kept) and Wait for Library's; <html data-se-entrance> carries it.
   */
  const entrance =
    { quiet: 'fade', steam: 'none' }[settings.values?.startup] ||
    (settings.values?.['startup-wait'] === 'now' ? 'fade' : settings.values?.startup === 'splash' ? 'splash' : 'logo'); // "At once" leaves no time for either
  // What the first splash entrance, since replaced, kept in storage: cleared by the main window
  const SPLASH_LEFTOVERS = ['se-last-games', 'se-last-home', 'se-splash-last', 'se-splash-game', 'se-splash-hero', 'se-splash-logo', 'se-start-view', 'se-home-board-drawn'];
  if (MAIN) {
    try {
      for (const key of SPLASH_LEFTOVERS) localStorage.removeItem(key);
    } catch { /* storage unreadable: they stay, unused */ }
  }

  /*
   * The Logo entrance: the cover builds the theme's mark and its name, and lifts into the window
   * as the name comes in. It's drawn in pieces (the three game cards and their shelf, the piston, its spark), each a
   * still picture on its own layer, moved only by transform and opacity: the compositor runs it,
   * so it stays smooth while the window is busy loading (one animated SVG would be redrawn on the
   * main thread every frame). The pieces share the mark's 380-unit view, so they stack into the
   * whole mark: the same drawing as dev/brand.py's (its shapes are those below), kept in step by
   * hand.
   */
  // The Logo cover is the main window's (as coverKind below, which comes later)
  const LOGO_COVER = MAIN && entrance === 'logo';
  /*
   * Splash: the sign-in window's strips carried on into Home (client/startup/splash.js),
   * drawn over a plain cover, which reveal() then drops. Its two files go in ahead of the runtime
   * (load), so it's up before this window shows.
   */
  const SPLASH_COVER = MAIN && entrance === 'splash' && !revealed;
  const SPLASH_FILES = ['client/startup/splash.css', 'client/startup/splash.js'];
  // dev/brand.py draws the whole mark 6 right and 2 down (WINDOW); here that shift is in each piece
  const MARK_PISTON = 'translate(261 254) scale(1.15) translate(-229 -250)';
  const MARK_HEAD = 'M 189.2 282.4 L 262.1 178.4 A 52 52 0 1 1 335.6 251.9 L 241.6 330.8 A 36 36 0 1 1 189.2 282.4 Z';
  const MARK_STAR = 'M50 0 C53 32 68 47 100 50 C68 53 53 68 50 100 C47 68 32 53 0 50 C32 47 47 32 50 0 Z';
  const MARK_ROD = 'M 218 304 L 106 257';
  const markSvg = (body) =>
    `url("data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='66 66 380 380'>${body}</svg>`,
    )}")`;
  const markMask = (id, body) =>
    `<mask id='${id}' maskUnits='userSpaceOnUse' x='66' y='66' width='380' height='380'>` +
    `<rect x='66' y='66' width='380' height='380' fill='#fff'/>${body}</mask>`;
  // The large mark (dev/brand.py's, the Brand sheet's primary): three game cards fanned from the
  // Library on a shelf. Each piece is whole: the gap around the piston is the piston's own
  // (MARK_GAP), so it arrives with the piston and leaves no hole before it; the side cards carry
  // their cut around the front card, which rises first
  const markPart = (body) => markSvg(`<g transform='translate(6 2)'>${body}</g>`);
  const MARK_FRONT_CUT =
    `<mask id='f' maskUnits='userSpaceOnUse' x='66' y='66' width='380' height='380'><rect x='66' y='66' width='380' height='380' fill='#fff'/>` +
    `<rect x='176' y='120' width='160' height='232' rx='24' stroke='#000' stroke-width='34'/></mask>`;
  const markSide = (x, angle, cx) =>
    `<defs>${MARK_FRONT_CUT}</defs><g mask='url(#f)'><g transform='rotate(${angle} ${cx} 236)'>` +
    `<rect x='${x}' y='156' width='108' height='160' rx='20' fill='#fff' fill-opacity='.32' stroke='#fff' stroke-width='16'/>` +
    `<rect x='${x + 14}' y='170' width='80' height='78' rx='10' fill='#fff' fill-opacity='.4'/>` +
    `<rect x='${x + 14}' y='262' width='54' height='9' rx='4.5' fill='#fff' fill-opacity='.6'/></g></g>`;
  // The gap around the piston: its outline, wider, filled with the cover's ground over the window
  const MARK_GAP = markSvg(
    `<g transform='${MARK_PISTON}'><path d='${MARK_HEAD}' stroke='#000' stroke-width='27.54' stroke-linejoin='round'/>` +
      `<path d='${MARK_ROD}' stroke='#000' stroke-width='62.54' stroke-linecap='round'/></g>`,
  );
  // In build order: the front card (its art, title, Play and achievements), the left card, the
  // right card, the shelf
  const MARK_PARTS = [
    `<rect x='176' y='120' width='160' height='232' rx='24' fill='#fff' fill-opacity='.32' stroke='#fff' stroke-width='16'/>` +
      `<rect x='192' y='136' width='128' height='118' rx='12' fill='#fff' fill-opacity='.5'/>` +
      `<rect x='192' y='268' width='92' height='12' rx='6' fill='#fff' fill-opacity='.7'/>` +
      `<rect x='192' y='290' width='60' height='8' rx='4' fill='#fff' fill-opacity='.4'/>` +
      `<rect x='192' y='312' width='58' height='24' rx='12' fill='#fff' fill-opacity='.9'/>` +
      `<circle cx='290' cy='324' r='8' fill='#fff' fill-opacity='.45'/><circle cx='312' cy='324' r='8' fill='#fff' fill-opacity='.45'/>`,
    markSide(112, -11, 166),
    markSide(292, 11, 346),
    `<rect x='150' y='370' width='212' height='10' rx='5' fill='#fff' fill-opacity='.35'/>`,
  ].map(markPart);
  // The piston, with the joint's ring and the spark's round seat cut out of it. The star-shaped
  // gap around the spark's points is the spark's own (MARK_SEAT), so it turns and shrinks with it
  // and leaves no empty star behind.
  const MARK_BODY = markSvg(
    `<defs>${markMask(
      'h',
      `<circle cx='302' cy='212' r='33'/>` +
        `<circle cx='218' cy='304' r='34.3'/><path d='${MARK_ROD}' stroke='#000' stroke-width='60.3' stroke-linecap='round'/>` +
        `<path d='${MARK_ROD}' stroke='#fff' stroke-width='35' stroke-linecap='round'/><circle cx='218' cy='304' r='18.5' fill='#fff'/>`,
    )}</defs><g transform='${MARK_PISTON}'><g mask='url(#h)'><path d='${MARK_HEAD}' fill='#fff'/>` +
      `<path d='${MARK_ROD}' stroke='#fff' stroke-width='35' stroke-linecap='round'/></g></g>`,
  );
  // The gap around the spark: a slightly larger star, filled with the cover's ground
  const MARK_SEAT = markSvg(
    `<g transform='${MARK_PISTON}'><path d='${MARK_STAR}' transform='translate(247 157) scale(1.1)'/></g>`,
  );
  const MARK_SPARK = markSvg(
    `<g transform='${MARK_PISTON}'><path d='${MARK_STAR}' fill='#f0c060' transform='translate(257 167) scale(.9)'/></g>`,
  );
  // The spark alone, as the special-day line's icon
  const SPARK_ICON = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='${MARK_STAR}' fill='#f0c060'/></svg>`,
  )}")`;
  // The spark's centre in the box (its turn and pulse), and the piston's slide-in offset: the
  // mark's units over the 380-unit view
  const MARK_SPARK_AT = '73.41% 37.97%';
  const MARK_SLIDE = '-7.26% 3.03%';
  const MARK_RISE = '0 4.74%';
  /*
   * The sparks (the sign-in window's background, client/startup/startup.js, carried on into the
   * build): each flies in from across the window and lands on its part as that part finishes
   * rising, then goes out: blue on the cards and shelf (in their order), white on the piston, gold in
   * the spark's seat. One a row: [part (0-3 the cards and shelf, 4 the piston, 5 the seat), x, y (its landing
   * place, as a share of the mark's box), colour (0 blue, 1 white, 2 gold), size (a share of the
   * box), where it starts (vw, vh)]; the landing places are points on the mark's own outlines.
   * At the lift a short trail follows the mark into the title bar (trailSparks).
   */
  const SPARK_LAND = [
    [0,0.353,0.147,0,0.055,28.3,29.2], [0,0.516,0.147,0,0.065,44.5,38.1], [0,0.695,0.147,0,0.045,29.4,18.8], [0,0.726,0.353,0,0.055,57.7,59.0],
    [0,0.726,0.616,0,0.065,26.5,64.3], [0,0.516,0.758,0,0.055,48.5,74.8], [0,0.305,0.458,0,0.055,72.1,77.6], [1,0.106,0.309,0,0.065,18.0,62.3],
    [1,0.136,0.464,0,0.065,79.0,52.3], [1,0.167,0.619,0,0.045,83.9,42.5], [1,0.146,0.264,0,0.055,81.4,70.0], [1,0.223,0.249,0,0.045,79.8,27.8],
    [1,0.252,0.672,0,0.055,57.7,67.4], [1,0.317,0.660,0,0.065,67.9,28.4], [2,0.925,0.309,0,0.065,50.0,44.1], [2,0.895,0.464,0,0.045,85.9,53.7],
    [2,0.865,0.619,0,0.055,67.3,76.0], [2,0.886,0.264,0,0.055,79.5,32.3], [2,0.808,0.249,0,0.065,26.8,52.7], [2,0.780,0.672,0,0.055,55.2,83.6],
    [2,0.715,0.660,0,0.055,82.7,67.4], [3,0.274,0.818,0,0.065,67.3,66.4], [3,0.361,0.818,0,0.045,80.8,51.6], [3,0.447,0.818,0,0.065,35.3,27.0],
    [3,0.516,0.818,0,0.065,44.5,59.6], [3,0.584,0.818,0,0.055,68.1,60.3], [3,0.671,0.818,0,0.055,27.3,72.2], [3,0.758,0.818,0,0.045,49.2,34.1],
    [4,0.610,0.279,1,0.065,75.8,30.0], [4,0.460,0.495,1,0.055,56.2,70.6], [4,0.868,0.319,1,0.065,24.0,30.9], [4,0.531,0.758,1,0.045,41.1,42.8],
    [4,0.357,0.550,1,0.045,70.0,74.9], [4,0.092,0.495,1,0.055,55.5,83.8], [4,0.642,0.661,1,0.045,49.0,75.2], [4,0.363,0.724,1,0.065,72.5,48.8],
    [4,0.739,0.229,1,0.045,16.0,78.3], [4,0.184,0.590,1,0.045,50.0,47.4], [4,0.813,0.516,1,0.055,54.5,46.5], [4,0.726,0.590,1,0.065,63.9,74.8],
    [5,0.770,0.395,2,0.045,41.0,33.0], [5,0.730,0.419,2,0.055,71.1,79.1], [5,0.695,0.389,2,0.045,56.9,38.7], [5,0.713,0.346,2,0.045,67.7,32.9],
    [5,0.759,0.350,2,0.045,24.5,72.5],
  ];
  const SPARK_OUT_MS = 180;
  const SPARK_TRAIL = 9;
  /*
   * The build, in order, top to bottom: the cards and shelf rise in one by one, the piston
   * slides in, then the name, a greeting (your avatar and name) and a status line (your games,
   * friends online), all in by MARK_BUILD_MS: paced to this PC, the middle of the main window's
   * last PACE_KEEP settle times less the sparks' lead (startPace), so the name lands as the
   * Library settles.
   * Then the mark's cards are dealt into the Library (dealCards), the mark glides into the title
   * bar's lockup and the avatar into your profile, the words fade out and the cover lifts. A window
   * still loading by then keeps the finished build, its spark still turning, until it's ready.
   * The greeting and status come from the last start (ENTRANCE_KEY, written by client/navigation/
   * title-bar.js): this early nothing of Steam's is loaded. A first start shows only the name.
   */
  /*
   * The build's pace: the main window's settle times (whenSettled, from the loader starting to the
   * Library settled) are kept under PACE_KEY, the last PACE_KEEP of them, and the build plays over
   * their middle value, held between PACE_MIN_MS and PACE_MAX_MS; PACE_DEFAULT_MS before there are
   * any. Each part's start scales with it; the rise of each part (MARK_IN_MS) keeps its speed.
   */
  const SPARK_LEAD_MS = LOGO_COVER ? 900 : 0; // the sparks' way in, before the build (below)
  const PACE_KEY = 'se-entrance-pace';
  const PACE_KEEP = 5;
  const PACE_DEFAULT_MS = 2650;
  const PACE_MIN_MS = 1800;
  const PACE_MAX_MS = 3600;
  const readPaces = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(PACE_KEY));
      return Array.isArray(saved) ? saved.filter((ms) => Number.isFinite(ms) && ms > 0).slice(-PACE_KEEP) : [];
    } catch {
      return [];
    }
  };
  const startPace = () => {
    const paces = readPaces().sort((a, b) => a - b);
    const middle = paces[Math.floor(paces.length / 2)] ?? PACE_DEFAULT_MS;
    return Math.round(Math.min(PACE_MAX_MS, Math.max(PACE_MIN_MS, middle - SPARK_LEAD_MS)));
  };
  const rememberPace = (ms) => {
    if (!MAIN || !Number.isFinite(ms) || ms <= 0) return;
    try {
      localStorage.setItem(PACE_KEY, JSON.stringify([...readPaces(), Math.round(ms)].slice(-PACE_KEEP)));
    } catch { /* storage refused (full or blocked): the next build keeps the last pace */ }
  };
  const MARK_IN_MS = 400; // each part's rise
  const MARK_TAIL_MS = 350; // the status line's rise, past its start
  const MARK_BUILD_MS = LOGO_COVER ? startPace() : PACE_DEFAULT_MS; // the status line in
  const markAt = (ms) => Math.round((ms * (MARK_BUILD_MS - MARK_TAIL_MS)) / (PACE_DEFAULT_MS - MARK_TAIL_MS));
  const MARK_TILE_MS = markAt(240);
  const MARK_PISTON_MS = markAt(1000);
  const MARK_NAME_MS = markAt(1500);
  const MARK_GREET_MS = markAt(1900);
  const MARK_STATUS_MS = MARK_BUILD_MS - MARK_TAIL_MS;
  /*
   * The build waits SPARK_LEAD_MS first: the sparks need that long to reach the mark, and each
   * part rises as its sparks land, not before they're there. The whole build moves with it (its
   * parts' animations start late by the lead), the lift too (markWait).
   */
  const SPARK_HOLD_MS = 450;
  const MARK_FLY_MS = 650; // the lift's glide
  const DEAL_MS = 700; // the mark's cards on their way to the Library's places (dealCards)
  const DEAL_OPEN_MS = 480; // the cover lifts as the cards settle, straight onto the window
  const WHO_OUT_STEP_MS = 60; // the words' fade-out, one after another
  // The build's cover stays until the window is ready, however long Steam's start takes, so it
  // always ends in the lift and its glide; its own fallback is only a safety for a window that
  // never says it's ready
  const COVER_FALLBACK_MS = LOGO_COVER || SPLASH_COVER ? SETTLE_MAX_MS + 7000 : FALLBACK_MS;
  const ENTRANCE_KEY = 'se-entrance-who'; // not 'se-entrance': client/shared/settings/settings.js takes that one over
  const who = (() => {
    if (!LOGO_COVER) return null;
    try {
      const saved = JSON.parse(localStorage.getItem(ENTRANCE_KEY));
      return saved && typeof saved === 'object' ? saved : null;
    } catch {
      return null;
    }
  })();
  /*
   * The words' face: the "Font" setting's own, loaded here (FontFace, held invisible until it's in)
   * so the name never shows in a system face first; the same files core/font.css loads. Motiva
   * Sans is Steam's own face, there once Steam's CSS is.
   */
  const COVER_FONTS = {
    'sn-pro': ['SN Pro', 'core/fonts/SNPro-Variable.woff', '200 900'],
    xmind: ['Xmind', 'core/fonts/Xmind-Variable.woff2', '100 900'],
  };
  const coverFont = () => {
    const chosen = settings.values?.font;
    if (chosen === 'motiva') return '"Motiva Sans",';
    const [family, file, weight] = COVER_FONTS[chosen] || COVER_FONTS['sn-pro'];
    try {
      const face = new FontFace('se-cover', `url("${asset(file)}")`, { weight, display: 'block' });
      document.fonts.add(face);
      face.load().catch(() => {});
      return '"se-cover",';
    } catch {
      return `"${family}",`; // no FontFace: the theme's own face once core/font.css is in
    }
  };
  // The greeting's avatar takes the "Avatars" setting's shape (options/appearance/avatars-*.css;
  // Rounded is core/tokens.css --se-avatar-radius)
  const AVATAR_RADIUS = { square: '0%', circle: '50%', rounded: '23%' };
  const coverAvatarRadius = () => AVATAR_RADIUS[settings.values?.avatars] || AVATAR_RADIUS.rounded;
  // The sparks' landing: each part's rise done (the seat's just after the piston's)
  const sparkLands = (part) =>
    part < 4 ? part * MARK_TILE_MS + MARK_IN_MS : MARK_PISTON_MS + MARK_IN_MS + (part === 5 ? 80 : 0);
  /*
   * The sparks' layer (coverSparks): the whole window. Each spark is moved by its own animation
   * (playSparks), in px worked out once, transform and opacity only, so the compositor runs them
   * however busy the window is; no CSS variables in their keyframes (those keep an animation off
   * the compositor). A star picture in each colour, not a mask: a masked layer costs more.
   */
  const sparkCSS = () =>
    '#se-cover-sparks{display:none;position:fixed;inset:0;z-index:2147483647;pointer-events:none;overflow:hidden;contain:strict}' +
    `${WAIT} #se-cover-sparks,${LOGO_LIFT} #se-cover-sparks{display:block}` +
    `${WAIT} #se-cover-sparks{animation:se-cover-out .3s ${COVER_FALLBACK_MS}ms forwards}` +
    'html[data-se-styled] #se-cover-sparks>i{visibility:hidden}' +
    '#se-cover-sparks>*{position:absolute;left:0;top:0;background:center/contain no-repeat;opacity:0;will-change:transform,opacity}' +
    '@media (prefers-reduced-motion:reduce){#se-cover-sparks{display:none!important}}';
  /*
   * The deal's layer (dealCards), under the mark: a pane a card lands on (.p), in a panel's own
   * colour, with its card's white (.f) and, on the front one, the game's art (.a).
   */
  const dealCSS = () =>
    '#se-cover-deal{position:fixed;inset:0;z-index:2147483647;pointer-events:none;overflow:hidden;contain:strict}' +
    '#se-cover-deal .p{position:absolute;overflow:hidden;background:var(--se-surface,#1f242b);will-change:transform,opacity}' +
    '#se-cover-deal .p>*{position:absolute;inset:0;will-change:opacity}' +
    '#se-cover-deal .p>.f{background:#fff;opacity:0}' +
    '#se-cover-deal .p>.a{width:100%;height:100%;object-fit:cover;object-position:center top}' +
    // The stage's own foot (client/home/stage/stage-hero.css .se-hs-grade), so the two pictures meet
    '#se-cover-deal .p>.a+i{background:linear-gradient(180deg,transparent calc(100% - 260px),' +
    'color-mix(in srgb,var(--se-bg,#171a20) 72%,transparent) calc(100% - 40px))}' +
    `${LOGO_LIFT}[data-se-deal]::after{animation-delay:${DEAL_OPEN_MS}ms}`;
  // The cover's build, its pieces as layers (see coverCSS)
  const markCSS = () => {
    // A keyframe's place in the build, from its time; every part's animation lasts the whole build
    const at = (ms) => `${((ms / MARK_BUILD_MS) * 100).toFixed(2)}%`;
    const build = (name) => `animation:${name} ${MARK_BUILD_MS}ms linear ${SPARK_LEAD_MS}ms both`;
    // A part that rises in at `ms`: its own keyframes, the base `x` translate kept
    const rise = (name, ms, from, to = '0 0') =>
      `@keyframes ${name}{0%,${at(ms)}{opacity:0;translate:${from};animation-timing-function:cubic-bezier(.2,0,.2,1)}` +
      `${at(ms + MARK_IN_MS)},100%{opacity:1;translate:${to}}}`;
    const parts = MARK_PARTS.map((image, i) =>
      `#se-cover-mark .t${i}{background-image:${image};${build(`se-mark-t${i}`)}}` +
      rise(`se-mark-t${i}`, i * MARK_TILE_MS, MARK_RISE),
    ).join('');
    const SHOWN = (id) => `${WAIT} #${id},${LOGO_LIFT} #${id}`;
    return (
      '#se-cover-mark,#se-cover-who{display:none}' +
      `${WAIT},${LOGO_LIFT}{--se-cm-s:clamp(140px,20vmin,280px);--se-cm-k:clamp(34px,5vmin,70px)}` +
      // The mark: centred, lifted so the mark and the words under it sit centred as one
      `${SHOWN('se-cover-mark')}{display:block;position:fixed;top:50%;left:50%;z-index:2147483647;` +
      'width:var(--se-cm-s);height:var(--se-cm-s);translate:-50% calc(-50% - var(--se-cm-k));' +
      'pointer-events:none;will-change:opacity,transform}' +
      `${WAIT} #se-cover-mark{opacity:0;animation:se-logo-in .3s ease-out forwards,` +
      `se-cover-out .3s ${COVER_FALLBACK_MS}ms forwards}` +
      `${LOGO_LIFT} #se-cover-mark{opacity:1;animation:none}` +
      '#se-cover-mark i,#se-cover-mark b{position:absolute;inset:0;background:center/contain no-repeat;' +
      'will-change:opacity,translate}' +
      parts +
      `#se-cover-mark .p{${build('se-mark-p')}}` +
      rise('se-mark-p', MARK_PISTON_MS, MARK_SLIDE) +
      `#se-cover-mark .p i{background-image:${MARK_BODY}}` +
      // Under the piston, its gap: the ground, through the gap's shape, over the cards it rides onto
      `#se-cover-mark .p .g{background:var(--se-bg,#171a20);-webkit-mask:${MARK_GAP} center/contain no-repeat;` +
      `mask:${MARK_GAP} center/contain no-repeat}` +
      // The spark layer is its gap (the ground, through the seat's shape) with the spark on top
      `#se-cover-mark .p .s{background:var(--se-bg,#171a20);-webkit-mask:${MARK_SEAT} center/contain no-repeat;` +
      `mask:${MARK_SEAT} center/contain no-repeat;transform-origin:${MARK_SPARK_AT};` +
      'will-change:rotate,scale;animation:se-mark-turn 1.4s cubic-bezier(.6,0,.2,1) infinite,' +
      'se-mark-pulse 1.4s ease-in-out infinite}' +
      `#se-cover-mark .p .s::after{content:"";position:absolute;inset:0;background:${MARK_SPARK} center/contain no-repeat}` +
      '@keyframes se-mark-turn{to{rotate:90deg}}' +
      '@keyframes se-mark-pulse{50%{scale:.72}}' +
      sparkCSS() +
      dealCSS() +
      // The words under it: the name as the lockups set it ("Steam" quiet, "Enhanced" strong), the
      // greeting, the status; in the theme's face from the first frame (coverFont)
      `${SHOWN('se-cover-who')}{display:flex;flex-direction:column;align-items:center;gap:clamp(8px,1.2vmin,14px);` +
      // Tucked up under the mark: its box has a little room below the shelf (about a sixth of it)
      'position:fixed;left:50%;top:calc(50% - var(--se-cm-k) + var(--se-cm-s) * .4 + clamp(10px,1.4vmin,18px));' +
      'translate:-50% 0;z-index:2147483647;pointer-events:none;white-space:nowrap;' +
      `font-family:${coverFont()}var(--se-font,"SN Pro","Segoe UI",sans-serif)}` +
      `${WAIT} #se-cover-who{animation:se-cover-out .3s ${COVER_FALLBACK_MS}ms forwards}` +
      '#se-cover-who>*{will-change:opacity,translate}' +
      '#se-cover-who .w{font-weight:600;font-size:clamp(16px,2.4vmin,30px);line-height:1;letter-spacing:-.01em;' +
      `color:var(--se-text-strong,#fff);${build('se-mark-w')}}` +
      '#se-cover-who .w span{color:var(--se-text-muted,#a2acb7);font-weight:500}' +
      rise('se-mark-w', MARK_NAME_MS, '0 40%') +
      '#se-cover-who .g{display:flex;align-items:center;gap:.55em;font-weight:500;font-size:clamp(13px,1.7vmin,20px);' +
      `line-height:1.4;color:var(--se-text-muted,#a2acb7);${build('se-mark-g')}}` +
      rise('se-mark-g', MARK_GREET_MS, '0 6px') +
      `#se-cover-who .g img{width:1.45em;height:1.45em;border-radius:${coverAvatarRadius()};object-fit:cover;` +
      'box-shadow:0 0 0 2px var(--se-bg,#171a20),0 0 0 3px var(--se-online,#4cb4ff);will-change:transform,opacity}' +
      '#se-cover-who .st{font-weight:500;font-size:clamp(12px,1.5vmin,18px);line-height:1.3;' +
      `color:var(--se-text-faint,#8994a2);${build('se-mark-st')}}` +
      rise('se-mark-st', MARK_STATUS_MS, '0 6px') +
      // A special day's line: gold, after the spark
      '#se-cover-who .st.sp,#se-cover-who .st.up{display:flex;align-items:center;gap:.45em;color:#f0c060}' +
      '#se-cover-who .st.up{color:var(--se-accent,#7cc4ff)}' +
      `#se-cover-who .st.sp::before,#se-cover-who .st.up::before{content:"";width:.85em;height:.85em;background:${SPARK_ICON} center/contain no-repeat}` +
      // The lift: the words fade out where they are, the build in reverse (status, greeting, name,
      // WHO_OUT_STEP_MS apart); the avatar flies (see flyCover)
      `${LOGO_LIFT} #se-cover-who .st{animation:se-who-out .18s ease-out both}` +
      `${LOGO_LIFT} #se-cover-who .g span{animation:se-who-out .18s ease-out ${WHO_OUT_STEP_MS}ms both}` +
      `${LOGO_LIFT} #se-cover-who .w{animation:se-who-out .18s ease-out ${WHO_OUT_STEP_MS * 2}ms both}` +
      `${LOGO_LIFT} #se-cover-who .g{animation:none;opacity:1;translate:0 0}` +
      '@keyframes se-who-out{from{opacity:1}to{opacity:0}}' +
      // Reduced motion: the whole build, still
      '@media (prefers-reduced-motion:reduce){#se-cover-mark i,#se-cover-mark b,#se-cover-who>*' +
      '{animation:none!important;opacity:1;translate:none}}'
    );
  };
  // The cover each entrance uses: the Logo's build is the main window's; other windows open too
  // quickly to see it, so they fade
  const coverKind = (setting = entrance) => (setting === 'splash' || (setting === 'logo' && !MAIN) ? 'fade' : setting);
  // The cover for each entrance (see the top of this section)
  const coverCSS = (setting) => {
    const kind = coverKind(setting);
    const lift = kind === 'none' ? 0 : LIFT_MS;
    // The lift's animations have their own names: a CSS animation that keeps its name keeps its
    // clock, so reusing the fallback's would start the lift part-way through (or already over).
    const css =
      `${WAIT},${LIFT}{background:var(--se-bg,#171a20)!important}` + // the token once loaded; its value before
      `${WAIT}::after,${LIFT}::after{content:"";position:fixed;inset:0;z-index:2147483646;` +
      'background:var(--se-bg,#171a20);will-change:opacity}' +
      `${WAIT}::after{animation:se-cover-out ${lift}ms ease ${COVER_FALLBACK_MS}ms forwards}` +
      `${LIFT}::after{pointer-events:none;animation:se-cover-lift ${lift + 60}ms cubic-bezier(.4,0,.2,1) 40ms both}` +
      '@keyframes se-cover-out{to{opacity:0;visibility:hidden}}' + // hidden lets clicks through
      '@keyframes se-cover-lift{from{opacity:1}to{opacity:0}}';
    if (kind !== 'logo') return css;
    return css + '@keyframes se-logo-in{from{opacity:0}to{opacity:1}}' + markCSS();
  };
  const HIDE =
    `${WAIT} body{visibility:hidden;animation:se-guard ${FALLBACK_MS}ms step-end forwards}` +
    '@keyframes se-guard{to{visibility:visible}}';

  let guard = null;
  if (!revealed) {
    guard = document.createElement('style');
    guard.id = 'se-guard';
    guard.textContent = TRANSPARENT.test(document.title) ? HIDE : coverCSS(entrance);
    head.append(guard);
    root.dataset.seEntrance = entrance;
  }

  /*
   * The Logo cover's build (markCSS): the mark's pieces (one layer each) and the
   * words, on the window's root so they show before <body> exists. Gone once the cover has lifted.
   */
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  // The words under the mark: the name, and from the last start the greeting and status
  /*
   * A special day swaps the status line (gold, with the spark; the greeting too on your
   * anniversary), from what client/navigation/title-bar.js keeps under DAYS_KEY: the day you joined
   * Steam, a year or more on; else a Steam sale, taken as one when at least SALE_MIN games and
   * SALE_SHARE of your wishlist were discounted at a read under SALE_FRESH_MS old. Nothing saved, or
   * the words not yet in your language: the usual line.
   */
  const DAYS_KEY = 'se-entrance-days';
  const SALE_MIN = 5;
  const SALE_SHARE = 0.25;
  const SALE_FRESH_MS = 36 * 60 * 60 * 1000;
  let specialMemo;
  const specialDay = (say) => {
    if (specialMemo !== undefined) return specialMemo;
    specialMemo = null;
    let days = null;
    try {
      days = JSON.parse(localStorage.getItem(DAYS_KEY));
    } catch { /* unreadable: the usual line */ }
    if (!days || typeof days !== 'object') return specialMemo;
    const today = new Date();
    const joined = Number.isFinite(days.since) ? new Date(days.since) : null;
    const years = joined ? today.getFullYear() - joined.getFullYear() : 0;
    if (joined && years >= 1 && joined.getMonth() === today.getMonth() && joined.getDate() === today.getDate() &&
      say.anniversary && say.yearsOnSteam) {
      const games = Number.isFinite(who?.games) && say.games ? ` · ${who.games.toLocaleString()} ${say.games}` : '';
      specialMemo = { hello: say.anniversary, status: `${years} ${years === 1 ? say.yearOnSteam : say.yearsOnSteam}${games}` };
      return specialMemo;
    }
    const sale = days.sale;
    if (sale && Date.now() - sale.at < SALE_FRESH_MS && sale.count >= SALE_MIN && sale.count >= sale.total * SALE_SHARE &&
      say.sale && say.wishlistSale) {
      specialMemo = { status: `${say.sale} · ${sale.count.toLocaleString()} ${say.wishlistSale}` };
    }
    return specialMemo;
  };
  // Late: "Up late" from NIGHT_FROM, "Good morning" again from MORNING_FROM
  const NIGHT_FROM = 22;
  const MORNING_FROM = 5;
  /*
   * The theme's version (skin.json), read as the build starts and kept under VERSION_KEY: a start
   * on a newer one than last time says so in the status line ("Updated to 1.7.22", in the accent,
   * after the spark), in place of the counts; the next start is the usual line. A first start only
   * notes it. The words are in your language once client/navigation/title-bar.js has saved them.
   */
  const VERSION_KEY = 'se-version-seen';
  const noteUpdate = (status, say) => {
    fetch(asset('skin.json'))
      .then((response) => (response.ok ? response.json() : null))
      .then((skin) => {
        const version = typeof skin?.version === 'string' ? skin.version : '';
        if (!version) return;
        let seen = null;
        try {
          seen = localStorage.getItem(VERSION_KEY);
          localStorage.setItem(VERSION_KEY, version);
        } catch { /* storage unreadable: no notice */ }
        if (!seen || seen === version || !status || status.classList.contains('sp')) return;
        status.textContent = `${say.updated || 'Updated to'} ${version}`;
        status.className = 'st up';
      })
      .catch(() => {});
  };
  const coverWords = () => {
    const words = el('div');
    words.id = 'se-cover-who';
    words.setAttribute('aria-hidden', 'true');
    const name = el('span', 'w');
    name.append(el('span', '', 'Steam'), ' Enhanced');
    words.append(name);
    const say = who?.words || {};
    if (who?.name) {
      const hour = new Date().getHours();
      const late = hour >= NIGHT_FROM || hour < MORNING_FROM;
      const hello = specialDay(say)?.hello ||
        (late ? say.night || say.evening : hour < 12 ? say.morning : hour < 18 ? say.afternoon : say.evening);
      const greet = el('span', 'g');
      if (who.avatar) {
        const avatar = el('img');
        avatar.src = who.avatar;
        avatar.alt = '';
        greet.append(avatar);
      }
      greet.append(el('span', '', `${hello || 'Hello'}, ${who.name}`));
      words.append(greet);
    }
    const games = Number.isFinite(who?.games) && say.games ? `${who.games.toLocaleString()} ${say.games}` : '';
    const special = specialDay(say);
    const status = special?.status || [
      games,
      Number.isFinite(who?.friends) && say.friends ? `${who.friends.toLocaleString()} ${say.friends}` : '',
    ].filter(Boolean).join(' · ');
    // A first start (nothing saved yet): a welcome, in English since no words are saved either
    const first = !who;
    if (first) {
      const welcome = el('span', 'g');
      welcome.append(el('span', '', 'Welcome. Your Library, restyled.')); // a span: it fades at the lift
      words.append(welcome);
    }
    const line = el('span', special ? 'st sp' : 'st', first ? 'Make it yours in the theme’s settings' : status);
    if (first || status) words.append(line);
    noteUpdate(first ? null : line, say);
    return words;
  };
  // The mark's box as markCSS places it (--se-cm-s, --se-cm-k), in px
  const markBox = () => {
    const vmin = Math.min(innerWidth, innerHeight) / 100;
    const size = Math.min(280, Math.max(140, 20 * vmin));
    const lift = Math.min(70, Math.max(34, 5 * vmin));
    return { size, left: innerWidth / 2 - size / 2, top: innerHeight / 2 - lift - size / 2 };
  };
  // The star in the sparks' three colours: the accent and the strong text as the palette has them
  const sparkPictures = () => {
    const style = getComputedStyle(root);
    const token = (name, fallback) => {
      const value = style.getPropertyValue(name).trim();
      return /^(#[0-9a-f]{3,8}|rgba?\([^()]*\))$/i.test(value) ? value : fallback;
    };
    return [token('--se-accent', '#7cc4ff'), token('--se-text-strong', '#ffffff'), '#f0c060'].map(
      (fill) =>
        `url("data:image/svg+xml,${encodeURIComponent(
          `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='${MARK_STAR}' fill='${fill}'/></svg>`,
        )}")`,
    );
  };
  let sparkLook = null;
  // A spark: placed by its centre at (x, y), its size and colour fixed
  const sparkNode = (tag, colour, x, y, size) => {
    const node = el(tag);
    const half = size / 2;
    node.style.cssText = `width:${size}px;height:${size}px;left:${x - half}px;top:${y - half}px;background-image:${sparkLook[colour]}`;
    return node;
  };
  // The sparks' layer: one spark a row of SPARK_LAND, laid out where it lands (on the mark's box,
  // so a window resized before the build still has them land true); playSparks starts each off
  // where it comes from
  const coverSparks = () => {
    const layer = el('div');
    layer.id = 'se-cover-sparks';
    layer.setAttribute('aria-hidden', 'true');
    sparkLook = sparkPictures();
    for (const [, x, y, colour, share] of SPARK_LAND) {
      const node = el('i');
      node.style.cssText =
        `width:calc(var(--se-cm-s) * ${share});height:calc(var(--se-cm-s) * ${share});` +
        `left:calc(50vw + (${x} - ${share / 2} - .5) * var(--se-cm-s));` +
        `top:calc(50vh - var(--se-cm-k) + (${y} - ${share / 2} - .5) * var(--se-cm-s));background-image:${sparkLook[colour]}`;
      layer.append(node);
    }
    // The field: more sparks over the whole window that don't land (ambientSparks)
    let seed = 23;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < SPARK_FIELD; i++) {
      const x = 3 + rand() * 94;
      const y = 4 + rand() * 92;
      const colour = i % 9 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
      const px = 6 + rand() * 7;
      const node = el('i', 'f');
      node.style.cssText = `width:${px}px;height:${px}px;left:calc(${x}vw - ${px / 2}px);top:calc(${y}vh - ${px / 2}px);background-image:${sparkLook[colour]}`;
      layer.append(node);
    }
    return layer;
  };
  /*
   * The field: SPARK_FIELD sparks over the whole window around the ones that land, so the cover
   * isn't a small cluster on an empty screen. Each fades up and twinkles where it is, drifts a
   * little toward the middle, and is gone as the build finishes (before the lift).
   */
  const SPARK_FIELD = 70;
  const ambientSparks = (nodes) => {
    let seed = 31;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const total = MARK_BUILD_MS + SPARK_LEAD_MS;
    return nodes.map((node) => {
      const box = node.getBoundingClientRect();
      const dx = (innerWidth / 2 - (box.left + box.width / 2)) * (0.1 + rand() * 0.12);
      const dy = (innerHeight / 2 - (box.top + box.height / 2)) * (0.1 + rand() * 0.12);
      const peak = 0.35 + rand() * 0.45;
      const dip = peak * (0.3 + rand() * 0.3);
      const at = (ms) => Math.min(1, Math.max(0, ms / total));
      // A short build keeps the twinkle before the fade: offsets out of order throw
      const blink = Math.min(500 + rand() * 900, (total - 750) / 2);
      return node.animate(
        [
          { offset: 0, transform: 'translate(0px,0px) scale(.6)', opacity: 0 },
          { offset: at(250 + rand() * 300), opacity: peak },
          { offset: at(250 + blink), opacity: dip },
          { offset: at(250 + blink * 2), opacity: peak },
          { offset: at(total - 500), opacity: peak * 0.8 },
          { offset: 1, transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(.6)`, opacity: 0 },
        ],
        { duration: total, fill: 'both', easing: 'linear' },
      );
    });
  };
  /*
   * The sparks' flight, on the build's own clock: each is on its way from the first frame, one
   * unbroken glide in that lands as its part's rise ends, then goes out. Started now and then set to the build's
   * start (the name's animation, as markWait reads it), once that has one: the build starts when
   * the cover is first drawn, which on a busy window comes later.
   */
  /*
   * The startup window's sparks, turned into this window's coordinates: each landing place takes one
   * of its own colour, the earliest parts the nearest (so the first parts' sparks don't have far to
   * go). None after a Reload UI: null, and each starts out its own way from the mark.
   *
   * Worked out again, not handed over: the same seeded scatter (sparkScatter)
   * over Steam's sign-in window as it stands, centred on the work area, SIGNIN_BOX in screen
   * units. Only when this window was made hidden, as it is behind the sign-in window; a Reload UI's is shown.
   */
  const SIGNIN_BOX = [690, 433];
  const SIGNIN_SPARKS = 80;
  const madeHidden = document.visibilityState === 'hidden';
  /*
   * The sparks' scatter, the same every start (a fixed seed): clear of the lockup, the heading and
   * the bar (SPARK_CLEAR, shares of the window: left, top, right, bottom), so they gather on the
   * right and between the words; most small and faint, a few bigger and brighter, for depth.
   * One row a spark: [x, y (%), colour (0 blue, 1 white, 2 gold), size, twinkle s, its offset s].
   * client/startup/startup.js draws it there (__seClient.sparks).
   */
  const SPARK_CLEAR = [[0, 0, 50, 31], [0, 31, 48, 55], [0, 78, 100, 100]];
  const sparkScatter = (count) => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const clear = (x, y) => SPARK_CLEAR.some(([l, t, r, b]) => x > l && x < r && y > t && y < b);
    const out = [];
    for (let i = 0; i < count; i++) {
      let x = 0;
      let y = 0;
      let tries = 0;
      do {
        x = 3 + rand() * 94;
        y = 4 + rand() * 72;
      } while (tries++ < 12 && clear(x, y));
      const colour = i % 8 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
      const z = rand() < 0.18 ? 1.1 + rand() * 0.3 : 0.6 + rand() * 0.35;
      out.push([x, y, colour, z, 5 + rand() * 6, -rand() * 10]);
    }
    return out;
  };
  // The sign-in window's place in this window's px (as handedSparks turns its sparks)
  const signinPlace = () => {
    const [width, height] = SIGNIN_BOX;
    const across = (outerWidth || innerWidth) / innerWidth;
    const down = (outerHeight || innerHeight) / innerHeight;
    return {
      x: ((screen.availWidth - width) / 2 - (screenX - (screen.availLeft || 0))) / across,
      y: ((screen.availHeight - height) / 2 - (screenY - (screen.availTop || 0))) / down,
      w: width / across,
      h: height / down,
    };
  };
  /*
   * The last games as the strips stand, left to right: the one Home opens on (`main`) in the
   * middle, the rest on either side of it by turns (client/startup/splash-keep.js keeps them).
   */
  const splashGames = () => {
    const strips = [];
    try {
      const games = JSON.parse(localStorage.getItem('se-splash-games'))?.games || [];
      games.filter((game) => /^data:image\//.test(game?.art || '')).forEach((game, i) => {
        strips[i % 2 ? 'unshift' : 'push']({ ...game, main: !i });
      });
    } catch { /* nothing kept, or unreadable: no strips */ }
    return strips;
  };
  const startupSparks = () => {
    const [boxWidth, boxHeight] = SIGNIN_BOX;
    const boxLeft = (screen.availWidth - boxWidth) / 2;
    const boxTop = (screen.availHeight - boxHeight) / 2;
    // [x, y, colour, size, opacity], shares of the screen
    return sparkScatter(SIGNIN_SPARKS).map(([x, y, colour, z]) => [
      (boxLeft + (boxWidth * x) / 100) / screen.width,
      (boxTop + (boxHeight * y) / 100) / screen.height,
      colour,
      (12 * z) / screen.width,
      0.6 * (0.5 + 0.45 * Math.min(1, (z - 0.6) / 0.8)) + 0.2,
    ]);
  };
  const handedSparks = () => {
    const sparks = madeHidden ? startupSparks() : null;
    if (!sparks) return null;
    const { size, left, top } = markBox();
    // From shares of the screen to this window's px: through this window's own place and size on the screen, each in its own measures
    const across = (outerWidth || innerWidth) / innerWidth;
    const down = (outerHeight || innerHeight) / innerHeight;
    const atLeft = screenX - (screen.availLeft || 0);
    const atTop = screenY - (screen.availTop || 0);
    const pool = sparks.map(([x, y, colour, size = 0, opacity = 0.85]) => ({
      x: (x * screen.width - atLeft) / across,
      y: (y * screen.height - atTop) / down,
      colour,
      size: (size * screen.width) / across,
      opacity,
    }));
    const order = SPARK_LAND.map((row, i) => i).sort((a, b) => sparkLands(SPARK_LAND[a][0]) - sparkLands(SPARK_LAND[b][0]));
    const starts = [];
    for (const i of order) {
      const [, x, y, colour] = SPARK_LAND[i];
      const tx = left + x * size;
      const ty = top + y * size;
      let best = -1;
      let bestFar = Infinity;
      pool.forEach((spark, k) => {
        if (spark.used) return;
        const far = Math.hypot(spark.x - tx, spark.y - ty) + (spark.colour === colour ? 0 : 1e6);
        if (far < bestFar) [best, bestFar] = [k, far];
      });
      if (best < 0) return null;
      pool[best].used = true;
      starts[i] = pool[best];
    }
    return starts;
  };
  const playSparks = (layer) => {
    // Its keyframes, from the window as it is now
    let handed = handedSparks();
    const keyframes = (i) => {
      const { size, left, top } = markBox();
      const [part, x, y, , , sx, sy] = SPARK_LAND[i];
      const at = (ms) => Math.min(1, ms / (MARK_BUILD_MS + SPARK_LEAD_MS));
      const land = SPARK_LEAD_MS + sparkLands(part);
      // Handed on from the startup window: it starts as that one's spark was last drawn (where,
      // how big, how bright), brightens as it sets off, and glides in
      const start = handed?.[i];
      if (start) {
        const own = SPARK_LAND[i][4] * size;
        const grow = start.size && own ? Math.min(3, Math.max(0.3, start.size / own)) : 1;
        const from = `translate(${(start.x - (left + x * size)).toFixed(1)}px,${(start.y - (top + y * size)).toFixed(1)}px) scale(${grow.toFixed(2)})`;
        // Held where it was for SPARK_HOLD_MS first: the build's clock starts a beat before the
        // window is on screen, and a spark already on its way looks like a jump
        return [
          { offset: 0, transform: from, opacity: Math.min(1, Math.max(0.15, start.opacity)) },
          { offset: at(SPARK_HOLD_MS), transform: from, easing: 'cubic-bezier(.3,0,.25,1)' },
          { offset: at(SPARK_HOLD_MS + 300), opacity: 0.9 },
          { offset: at(land), transform: 'translate(0px,0px) scale(.55)', opacity: 1 },
          { offset: at(land + SPARK_OUT_MS), transform: 'translate(0px,0px) scale(.3)', opacity: 0 },
          { offset: 1, transform: 'translate(0px,0px) scale(.3)', opacity: 0 },
        ];
      }
      // Where it comes from: its own direction from the mark's middle, held between 1.3 and 3.4
      // marks away, so a big window doesn't send it flying across the screen in a blink
      const cx = left + size / 2;
      const cy = top + size / 2;
      const vx = (sx / 100) * innerWidth - cx;
      const vy = (sy / 100) * innerHeight - cy;
      const far = Math.hypot(vx, vy) || 1;
      const reach = size * (1.3 + 2.1 * Math.min(1, far / (0.5 * Math.max(innerWidth, innerHeight))));
      const ox = cx + (vx / far) * reach - (left + x * size);
      const oy = cy + (vy / far) * reach - (top + y * size);
      // One unbroken flight from the first frame: in from where it is, easing into its place
      // as its part finishes rising (the near ones land first, the far ones still on their way)
      return [
        { offset: 0, transform: `translate(${ox.toFixed(1)}px,${oy.toFixed(1)}px) scale(1)`, opacity: 0, easing: 'cubic-bezier(.4,0,.25,1)' },
        { offset: at(Math.min(160, land / 3)), opacity: 0.9 },
        { offset: at(land), transform: 'translate(0px,0px) scale(.55)', opacity: 1 },
        { offset: at(land + SPARK_OUT_MS), transform: 'translate(0px,0px) scale(.3)', opacity: 0 },
        { offset: 1, transform: 'translate(0px,0px) scale(.3)', opacity: 0 },
      ];
    };
    const landing = [...layer.children].filter((node) => !node.classList.contains('f'));
    const flights = landing.map((node, i) => node.animate(keyframes(i), { duration: MARK_BUILD_MS + SPARK_LEAD_MS, fill: 'both' }));
    flights.push(...ambientSparks([...layer.querySelectorAll('i.f')]));
    // Once the build has started: its start, and the starting places measured again (the window
    // may have been resized since the sparks went in)
    let tries = 0;
    const sync = () => {
      if (!layer.isConnected) return;
      const clock = coverParts?.words.querySelector('.w')?.getAnimations?.()[0];
      if (typeof clock?.startTime === 'number') {
        handed = handedSparks();
        flights.forEach((flight, i) => {
          if (i < landing.length) flight.effect.setKeyframes(keyframes(i));
          flight.startTime = clock.startTime;
        });
      } else if (tries++ < 240) requestAnimationFrame(sync);
    };
    requestAnimationFrame(sync);
  };
  let coverParts = null;
  if (guard && LOGO_COVER) {
    const mark = el('div');
    mark.id = 'se-cover-mark';
    mark.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < MARK_PARTS.length; i++) mark.append(el('i', `t${i}`));
    const piston = el('b', 'p');
    piston.append(el('i', 'g'), el('i'), el('i', 's'));
    mark.append(piston);
    coverParts = { mark, words: coverWords() };
    // The startup window's sparks build the mark
    coverParts.sparks = coverSparks();
    root.append(...Object.values(coverParts));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) playSparks(coverParts.sparks);
  }

  /*
   * The lift's glide: the mark onto the title bar's lockup mark, the avatar onto your profile's,
   * each measured now (the Library is in), moved by transform only and faded as it lands. A
   * target that isn't there (the lockup hidden, no avatar) just has its piece fade out.
   */
  /*
   * The spark's last turn: its turn and pulse (se-mark-turn, se-mark-pulse) finish the round
   * they're in and stop, the turn's own easing bringing it to rest as the mark lands. A quarter
   * turn ends where it began (the star repeats every 90°), so the stop never jumps.
   */
  const settleSpark = () => {
    const spark = coverParts?.mark.querySelector('.p .s');
    for (const animation of spark?.getAnimations?.() || []) {
      const { currentIteration } = animation.effect?.getComputedTiming?.() || {};
      if (!Number.isFinite(currentIteration)) continue;
      try {
        animation.effect.updateTiming({ iterations: currentIteration + 1 });
      } catch { /* left turning: it fades with the mark */ }
    }
  };
  /*
   * The sparks' trail: SPARK_TRAIL sparks behind the mark as it glides into the lockup, each a
   * beat later, and a few twinkling out from it as it lands. Measured before the glide moves the
   * mark; shown past the lift's end (the layer's own display), then gone with the layer.
   */
  const trailSparks = (target) => {
    const layer = coverParts?.sparks;
    const from = coverParts?.mark.getBoundingClientRect();
    const to = target?.getBoundingClientRect();
    if (!layer || !from?.width || !to?.width) return;
    layer.style.display = 'block';
    const fx = from.left + from.width / 2;
    const fy = from.top + from.height / 2;
    const tx = to.left + to.width / 2;
    const ty = to.top + to.height / 2;
    const size = Math.max(6, from.width * 0.05);
    const spark = (colour, x, y) => {
      const node = sparkNode('b', colour, x, y, size);
      layer.append(node);
      return node;
    };
    for (let i = 0; i < SPARK_TRAIL; i++) {
      const off = (((i * 7) % 5) - 2) * size * 0.4;
      spark(i % 3, fx + off, fy + off).animate(
        [
          { transform: 'translate(0,0) scale(1)', opacity: 0 },
          { opacity: 0.9 - i * 0.06, offset: 0.1 },
          { transform: `translate(${tx - fx - off}px,${ty - fy - off}px) scale(.35)`, opacity: 0 },
        ],
        { duration: MARK_FLY_MS, delay: i * 22, easing: 'cubic-bezier(.5,0,.15,1)', fill: 'both' },
      );
    }
    for (let i = 0; i < 6; i++) {
      const turn = (i / 6) * Math.PI * 2 + 0.3;
      const reach = to.width * (0.7 + (i % 2) * 0.3);
      spark(i % 3, tx, ty).animate(
        [
          { transform: 'scale(.3)', opacity: 0 },
          { opacity: 1, offset: 0.2 },
          { transform: `translate(${Math.cos(turn) * reach}px,${Math.sin(turn) * reach}px) scale(.5)`, opacity: 0 },
        ],
        { duration: 450, delay: MARK_FLY_MS - 60, easing: 'cubic-bezier(.2,0,.2,1)', fill: 'both' },
      );
    }
  };
  /*
   * The deal: the mark's cards fly out and become the Library, which is laid out under the cover by
   * now, so each lands on the real place: the left card the game list, the right one the Friends
   * dock, the shelf Home's panels, the front one Home's stage with its game's art (on another page,
   * the page's area, plain). The cover lifts as they settle, and they fade off the window itself.
   * Panes are laid out where they land and flown by transform and opacity only. Everything is
   * measured before anything is added.
   */
  // Each card in the mark's box (shares of it): [left, top, width, height, turn in degrees]
  const DEAL_LEFT = [0.1, 0.216, 0.326, 0.463, -11];
  const DEAL_RIGHT = [0.574, 0.216, 0.326, 0.463, 11];
  const DEAL_FRONT = [0.268, 0.121, 0.463, 0.653, 0];
  const DEAL_SHELF = [0.237, 0.805, 0.558, 0.026, 0];
  const dealPlan = () => {
    const C = window.__se?.C;
    const from = coverParts?.mark.getBoundingClientRect();
    if (!C || !from?.width || document.visibilityState !== 'visible') return null;
    const placed = (el) => {
      const r = el?.getBoundingClientRect();
      return r && r.width > 8 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth ? r : null;
    };
    const panes = [];
    const deal = (el, card) => {
      const box = placed(el);
      if (!box) return null;
      const pane = { box, card, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 };
      panes.push(pane);
      return pane;
    };
    const list = document.querySelector(`.${C.LeftListSizableContainer}`);
    const dock = document.querySelector('.se-fdock');
    const stage = document.querySelector('.se-hs-stage');
    const listed = deal(list, DEAL_LEFT);
    const docked = deal(dock, DEAL_RIGHT);
    const cells = [...document.querySelectorAll('.se-hs-cell')].filter(placed);
    cells.forEach((cell, i) => {
      const [left, top, width, height] = DEAL_SHELF;
      deal(cell, [left + (width / cells.length) * i, top, width / cells.length, height, 0]);
    });
    const front = deal(stage, DEAL_FRONT);
    if (front) front.art = stage.querySelector('.se-hs-layer[data-on] .se-hs-hero')?.currentSrc || '';
    else if (listed) {
      // Another page than the theme's Home: the area between the two columns
      const { top, bottom, right } = listed.box;
      const end = docked ? docked.box.left : innerWidth;
      if (end - right > 8) panes.push({ box: { left: right, top, right: end, bottom, width: end - right, height: bottom - top }, card: DEAL_FRONT, radius: 0 });
    }
    return panes.length ? { from, panes } : null;
  };
  const dealCards = ({ from, panes }) => {
    const layer = el('div');
    layer.id = 'se-cover-deal';
    layer.setAttribute('aria-hidden', 'true');
    const run = (node, frames, duration, delay = 0, easing = 'linear') =>
      node.animate(frames, { duration, delay, easing, fill: 'both' });
    for (const { box, card, radius, art } of panes) {
      const [left, top, width, height, turn] = card;
      const pane = el('div', 'p');
      pane.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
      layer.append(pane);
      if (radius) pane.style.borderRadius = `${radius}px`;
      if (art) {
        const picture = el('img', 'a');
        picture.alt = '';
        picture.src = art;
        pane.append(picture, el('i'));
        run(picture, [{ opacity: 0 }, { opacity: 1 }], DEAL_MS * 0.4, DEAL_MS * 0.1);
      }
      const white = pane.appendChild(el('i', 'f'));
      run(white, [{ opacity: 0.34 }, { opacity: 0 }], DEAL_MS * 0.6);
      const dx = from.left + (left + width / 2) * from.width - (box.left + box.width / 2);
      const dy = from.top + (top + height / 2) * from.height - (box.top + box.height / 2);
      const small = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) rotate(${turn}deg) ` +
        `scale(${((width * from.width) / box.width).toFixed(4)},${((height * from.height) / box.height).toFixed(4)})`;
      run(pane, [{ transform: small }, { transform: 'translate(0px,0px) rotate(0deg) scale(1,1)' }], DEAL_MS, 0, 'cubic-bezier(.5,0,.15,1)');
      // The art goes last: the stage's own picture is under it by then, so it never dips to the ground
      pane.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: DEAL_OPEN_MS + (art ? 160 : 40), fill: 'forwards' });
    }
    // The mark's own cards go as the panes set off, and are back as it lands in the lockup
    for (const node of coverParts.mark.querySelectorAll(':scope > i')) {
      run(node, [{ opacity: 1 }, { opacity: 0, offset: 0.2 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], MARK_FLY_MS);
    }
    root.insertBefore(layer, coverParts.mark);
    coverParts.deal = layer; // gone with the cover's other parts
  };
  const flyCover = (plan) => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Dealt: the mark and avatar stay until they've landed, the cover lifting off the real ones
    const landed = plan ? MARK_FLY_MS : MARK_FLY_MS - 160;
    if (plan) dealCards(plan);
    const fly = (node, target) => {
      if (!node) return;
      const from = node.getBoundingClientRect();
      const to = target?.getBoundingClientRect();
      node.style.transition = `transform ${MARK_FLY_MS}ms cubic-bezier(.5,0,.15,1),opacity 160ms linear ${still ? 0 : landed}ms`;
      if (!still && to?.width && from.width) {
        const dx = to.left + to.width / 2 - (from.left + from.width / 2);
        const dy = to.top + to.height / 2 - (from.top + from.height / 2);
        node.style.transform = `translate(${dx}px,${dy}px) scale(${to.width / from.width})`;
      }
      node.style.opacity = '0';
    };
    const C = window.__se?.C;
    const account = C && document.querySelector(`.${C.FocusNavigationRoot_TitleBarControls} .${C.AccountMenu}`);
    const lockup = document.querySelector('.se-list-brand-mark');
    if (!still) trailSparks(lockup);
    fly(coverParts.mark, lockup);
    settleSpark();
    fly(coverParts.words.querySelector('.g img'), account?.querySelector('img'));
  };

  const started = performance.now();
  // How long the lift waits for the build (see MARK_BUILD_MS); 0 when there's none or it's done
  const markWait = (waited) => {
    if (!coverParts) return 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
    // The build's own clock: its animations start when the cover is first drawn, which on a
    // busy window can be well after the elements went in, so the time is read off the name's
    // animation itself (not yet started: the start of the build)
    const clock = coverParts.words.querySelector('.w')?.getAnimations?.()[0]?.currentTime;
    const now = typeof clock === 'number' ? clock : 0;
    if (now >= MARK_BUILD_MS + SPARK_LEAD_MS) return 0;
    return Math.min(MARK_BUILD_MS + SPARK_LEAD_MS - now, Math.max(0, COVER_FALLBACK_MS - 100 - waited));
  };
  const reveal = () => {
    if (revealed || pending) return;
    revealed = true;
    step(settledBy ? `revealed (settled ${settledBy})` : 'revealed');
    // Splash: its own ground covers the window by now; it hands over once Home is ready
    if (SPLASH_COVER && window.__seSplash) {
      root.setAttribute('data-se-styled', '');
      window.__seSplash.finish();
      return;
    }
    const lift = () => {
      const waited = performance.now() - started;
      const lifts = waited < COVER_FALLBACK_MS && entrance !== 'none' && !TRANSPARENT.test(document.title);
      // Measured before the lift's marks change anything
      const plan = lifts && coverParts && !matchMedia('(prefers-reduced-motion: reduce)').matches ? dealPlan() : null;
      // The build's glide outlasts the plain lift; the deal, its cover's later lift
      const liftMs = (plan ? DEAL_OPEN_MS + LIFT_MS + 60 : coverParts ? MARK_FLY_MS : LIFT_MS) + 120;
      if (lifts) {
        if (plan) root.setAttribute('data-se-deal', '');
        root.setAttribute('data-se-lifting', coverParts ? 'logo' : '');
        setTimeout(() => {
          root.removeAttribute('data-se-lifting');
          root.removeAttribute('data-se-deal');
        }, liftMs);
      }
      root.setAttribute('data-se-styled', '');
      if (coverParts) {
        if (root.hasAttribute('data-se-lifting')) flyCover(plan);
        setTimeout(() => {
          for (const part of Object.values(coverParts)) if (part !== coverParts.sparks) part.remove();
        }, liftMs);
        // The sparks' trail and twinkle outlast the glide (trailSparks)
        setTimeout(() => coverParts.sparks?.remove(), liftMs + 500);
      }
    };
    const wait = markWait(performance.now() - started);
    if (wait) setTimeout(lift, wait);
    else lift();
  };
  // Steam's big loading spinner (the main window's, before the Library), not the small ones
  // inside panels
  const loadingScreen = () =>
    [...document.querySelectorAll('.SteamLogoThrobber, img[src*="steam_spinner.png"]')].some((el) => {
      const box = el.getBoundingClientRect();
      return box.width >= 64 && box.bottom > 0 && box.top < innerHeight;
    });
  const imagesLoading = () =>
    [...document.images].some((img) => {
      if (img.complete) return false;
      const box = img.getBoundingClientRect();
      return box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
    });
  // The main window's Library build (see above); other windows are done once their files are.
  const whenSettled = (reveal) => {
    // "Wait for Library: At once": shown as soon as the theme's files are in
    if (!MAIN || !document.body || settings.values?.['startup-wait'] === 'now') return reveal();
    let over = false;
    let observer = null;
    const done = (how) => {
      if (over) return;
      over = true;
      observer?.disconnect();
      settledBy = how || '';
      // A start seen through (not one loaded in the background) paces the next build
      if (document.visibilityState === 'visible') rememberPace(performance.now() - started);
      reveal();
    };
    /*
     * After Reload UI during a voice call the window can drop the first check's timer while later
     * timers run, and so never be revealed. A second way out, past the longest wait, that
     * needs no timer: a frame loop watching the clock (a hidden window has no frames, but there
     * the first check ends the wait)
     */
    const deadline = started + SETTLE_MAX_MS + SETTLE_STEP_MS * 2;
    const watchDeadline = () => {
      if (over) return;
      if (performance.now() >= deadline) done('by the frame deadline');
      else requestAnimationFrame(watchDeadline);
    };
    requestAnimationFrame(watchDeadline);
    let added = 0;
    try {
      // Its own observer on purpose: the loader runs before the runtime (and its shared observer) exists; it lives only until the first window settles
      observer = new MutationObserver((records) => {
        for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1) added++;
      });
      observer.observe(document.body, { childList: true, subtree: true });
    } catch (err) {
      return done(`at once, the observer failed (${err?.message || err})`);
    }
    let busyAt = performance.now();
    const check = () => {
      if (over) return;
      const now = performance.now();
      // A check that threw would end this loop without a reveal (Steam's state can be half-made
      // after Reload UI during a voice call): an error counts as quiet, kept for the element picker's
      // report, and each check stamps the step's time
      try {
        if (added > SETTLE_BURST || loadingScreen() || imagesLoading()) busyAt = now;
        step('settling');
      } catch (err) {
        step(`settling, a check failed (${err?.message || err})`);
      }
      added = 0;
      if (now - busyAt < SETTLE_QUIET_MS && document.visibilityState === 'visible' && now - started < SETTLE_MAX_MS) {
        setTimeout(check, SETTLE_STEP_MS);
        return;
      }
      done();
    };
    setTimeout(check, SETTLE_STEP_MS);
  };
  // Idle callbacks and frames don't run in a hidden window, so one that loads in the background
  // reveals at once.
  const settle = () => {
    step('settling');
    whenSettled(() => {
      step('waiting for idle');
      if (document.visibilityState !== 'visible') reveal();
      else if (window.requestIdleCallback) requestIdleCallback(reveal, { timeout: IDLE_MAX_MS });
      else requestAnimationFrame(() => requestAnimationFrame(reveal));
    });
  };
  // Files still loading, by name, and the last step reached: the element picker's report shows
  // them while the cover waits
  const waiting = new Set();
  let settledBy = ''; // set when the settle wait ended other than by its checks
  /*
   * The toast recorder, armed from the toast preview (dev/toast-preview.js, localStorage
   * "se-toast-log"): a toast window (a game's overlay or the desktop, its title says which:
   * notificationtoasts_uid<app>-<id> / notificationtoasts_<id>_desktop) notes how far its loading
   * and placing got, so a toast that never showed traces to the theme never running there (no
   * entry), a file that stalled (no "revealed"), or a window revealed and still unseen. Each
   * window writes only its own entry, "se-toast-log:<opened at>:<title>": toast windows open
   * together, and a shared list read and written back by each lost the others' lines. The last
   * TOAST_LOG_MAX are kept.
   */
  const TOAST_LOG_MAX = 12;
  const TOAST_LOG_PREFIX = 'se-toast-log:';
  const toastLog = (() => {
    try {
      const title = document.title;
      if (!/^notificationtoasts_/.test(title)) return null;
      if (localStorage.getItem('se-toast-log') !== '1') return null;
    } catch {
      return null;
    }
    const at = Date.now();
    const key = `${TOAST_LOG_PREFIX}${at}:${document.title}`;
    const entry = { name: document.title, at, steps: [] };
    // The oldest entries go, past TOAST_LOG_MAX (this one counted); the old shared list too
    try {
      localStorage.removeItem('se-toast-log-data');
      const keys = Object.keys(localStorage).filter((k) => k.startsWith(TOAST_LOG_PREFIX)).sort();
      for (const old of keys.slice(0, Math.max(0, keys.length - TOAST_LOG_MAX + 1))) localStorage.removeItem(old);
    } catch { /* storage refused: old entries stay, unused */ }
    return (text) => {
      try {
        entry.steps.push([Math.round(performance.now() - started), text]);
        localStorage.setItem(key, JSON.stringify(entry));
      } catch { /* storage refused (full or blocked): this window's steps go unrecorded */ }
    };
  })();
  if (toastLog) {
    // The window's place and size now: an overlay window still 1×1 hasn't been placed yet (moves land)
    toastLog(`started (${document.visibilityState}, window at ${window.screenX},${window.screenY} ${window.outerWidth}×${window.outerHeight}, ${[...groups].join(' ')})`);
    // Where it stood when the CSS fallback shows the body anyway, and when Steam closed it
    setTimeout(() => {
      if (!revealed) toastLog(`fallback: still waiting for ${[...waiting].join(', ') || 'nothing'}`);
    }, FALLBACK_MS);
    // The toast code's side at the close (client/toasts/main.js why()): whether it ran, where its
    // window got to, the stage, why its toasts ended, and whether Steam's own drawing was hidden
    const toastsAtClose = () => {
      try {
        const why = window.__seToasts?.why?.();
        if (!why) return 'no toast code';
        const hidden = ['data-se-tst-wait', 'data-se-tst-on'].filter((name) => root.hasAttribute(name)).join(' ') || 'none';
        const ended = (why.history || []).map((item) => item.why).join(' / ') || 'none';
        return `restyle ${why.enabled ? 'on' : 'off'}, mover ${why.placement?.mover}, stage ${why.stage?.stage || 'none'}, ended ${ended}, Steam's toast hidden by ${hidden}`;
      } catch (err) {
        return `toast code unreadable (${err?.message || err})`;
      }
    };
    addEventListener('pagehide', () => {
      const state = revealed ? 'closed' : `closed, never revealed (waiting for ${[...waiting].join(', ') || 'nothing'})`;
      toastLog(`${state}: ${toastsAtClose()}`);
    }, { once: true });
  }
  const step = (name) => {
    if (window.__seClient) window.__seClient.step = `${name} at ${Math.round(performance.now() - started)} ms`;
    toastLog?.(name);
  };
  // Files that failed to load, for the debug report (client/shared/debug-report.js)
  const failed = new Set();
  const track = (el, name) => {
    el.addEventListener('error', () => failed.add(name), { once: true });
    if (revealed) return;
    pending++;
    waiting.add(name);
    const done = () => {
      waiting.delete(name);
      if (--pending === 0) settle();
    };
    el.addEventListener('load', done, { once: true });
    el.addEventListener('error', done, { once: true });
  };

  /*
   * Menus: Steam sizes a menu's popup window to the menu as it first measures it, which in a new
   * submenu window is before the theme's stylesheets and font are in, so the window came out too
   * short (last items cut off) or too tall. Steam measures again whenever the menu's DOM changes
   * (its MutationObserver), so once each sheet and the font have loaded, an empty comment put in
   * and taken straight out has it size the window to the themed menu.
   */
  let remeasureQueued = false;
  const remeasureMenu = () => {
    if (remeasureQueued) return;
    remeasureQueued = true;
    requestAnimationFrame(() => {
      remeasureQueued = false;
      const host = document.querySelector('[role="menuitem"], [class*="MenuItem"]')?.parentElement;
      if (!host) return;
      const mark = document.createComment('');
      host.append(mark);
      mark.remove();
    });
  };
  if (MENU) {
    document.fonts?.addEventListener?.('loadingdone', remeasureMenu);
    document.fonts?.ready.then(remeasureMenu);
  }

  /*
   * The window's stylesheets, file → URL in list order (the cascade). Parts that hand theme files
   * to other windows read it (client/shared/popups/popup-layer.js, compat/steamgriddb/steamgriddb.js).
   */
  const sheets = new Map();

  /*
   * Every stylesheet goes in through one <style> of @imports, in list order. Chromium matches an
   * element against each sheet on its own, and imports fold into the sheet importing them: the
   * main window's 135 links cost a full style pass ~58 ms, the same files imported ~43 ms
   * (dev/perf.js probe). Each file keeps its own URL, so its url()s and the cache work as before.
   * Its load event comes once every import is in.
   */
  const sheetImports = () => [...sheets.values()].map((href) => `@import url("${href}");`).join('\n');
  const addStylesheets = () => {
    const style = document.createElement('style');
    style.id = 'se-sheets';
    style.setAttribute('blocking', 'render'); // no flash of Steam's own look on a window's first paint
    style.textContent = sheetImports();
    if (MENU) style.addEventListener('load', remeasureMenu, { once: true });
    track(style, 'stylesheets');
    if (toastLog) {
      style.addEventListener('load', () => toastLog('stylesheets in'), { once: true });
      style.addEventListener('error', () => toastLog('stylesheets failed'), { once: true });
    }
    head.append(style);
  };

  // The colour palette's base tokens, when not the default: one rule, each name and colour checked
  // (the colour pattern is a copy of settings-palette.js's COLOUR, the original: keep them alike)
  const paletteCSS = (vars) => {
    const pairs = Object.entries(vars && typeof vars === 'object' ? vars : {}).filter(([name, value]) =>
      /^--se-[a-z0-9-]+$/.test(name) &&
      (name === '--se-font'
        ? /^(?:"[\p{L}\p{M}\p{N}_\s.-]+"|[a-z-]+)(?:,\s*(?:"[\p{L}\p{M}\p{N}_\s.-]+"|[a-z-]+))*$/iu.test(value)
        : /^(?:#[0-9a-f]{6}|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+)\s*\))$/i.test(value)));
    return pairs.length ? `:root:root{${pairs.map(([name, value]) => `${name}:${value}`).join(';')}}` : '';
  };

  /*
   * What a chip setting turns off (its `hide` selectors, client/shared/settings/settings.js), each checked
   * to be a plain attribute selector or a single class (a Steam one). !important beats Steam's
   * display rules; two id pads outweigh the features' own !important ones (a game page's
   * Achievements and Friends who play: an id and two attributes or classes)
   */
  const hideCSS = (selectors) => {
    const list = (Array.isArray(selectors) ? selectors : []).filter((s) => /^(?:\[data-[a-z-]+="[a-z0-9-]+"\]|\.-?[A-Za-z_][\w-]*)$/.test(s));
    return list.length ? `${list.map((s) => `${s}:not(#se-none):not(#se-none)`).join(',')}{display:none!important}` : '';
  };

  // The settings' stylesheets and palette (see the top of the entrance section), after se-sheets
  let optionsStyle = null;
  const applyOptions = () => {
    const saved = readSettings();
    const files = (Array.isArray(saved.client) ? saved.client : []).filter((file) => OPTION_FILE.test(file));
    const css = [...files.map((file) => `@import url("${asset(file)}");`), paletteCSS(saved.vars), hideCSS(saved.hide)].join('\n');
    if (optionsStyle?.textContent === css) return;
    const style = document.createElement('style');
    style.id = 'se-options';
    style.textContent = css;
    const old = optionsStyle;
    optionsStyle = style;
    if (!old) {
      style.setAttribute('blocking', 'render');
      if (files.length) track(style, 'settings');
      head.append(style);
      return;
    }
    old.after(style);
    if (!files.length) {
      old.remove();
      return;
    }
    style.addEventListener('load', () => old.remove(), { once: true });
    style.addEventListener('error', () => old.remove(), { once: true });
  };

  const addScript = (file) => {
    const script = document.createElement('script');
    script.src = asset(file);
    script.async = false; // run in list order: a split feature's parts rely on it
    script.dataset.seFile = file;
    track(script, file);
    head.append(script);
  };

  /*
   * Stylesheets go in at once. Scripts wait for the runtime (window.__se): core/i18n.js,
   * core/classmap.js, core/runtime.js and its parts (runtime-steam.js, -text.js, -art.js), which this
   * loader adds first, in order; the wait holds the cover like any pending file. i18n.js adds the
   * language's words as it runs (async = false), so they run before any feature added after it.
   */
  const RUNTIME = ['core/i18n.js', 'core/classmap.js', 'core/runtime.js', 'core/runtime-steam.js', 'core/runtime-text.js', 'core/runtime-art.js'];
  const load = () => {
    const scripts = [];
    for (const [group, file] of FILES) {
      if (!groups.has(group) || added.has(file) || (onWeb && !WEB_FILES.has(file))) continue;
      added.add(file);
      if (file.endsWith('.css')) sheets.set(file, asset(file));
      else scripts.push(file);
    }
    if (SPLASH_COVER && !added.has(SPLASH_FILES[1])) {
      const [css, js] = SPLASH_FILES;
      added.add(css).add(js);
      sheets.set(css, asset(css));
      addScript(js);
    }
    if (sheets.size) addStylesheets();
    if (!onWeb && !optionsStyle) applyOptions();
    if (window.__se) {
      scripts.forEach(addScript);
      return;
    }
    // The profiler, once armed (Ctrl+Shift+P, core/core.js): before the runtime, so it times
    // everything the theme starts
    try {
      if (!onWeb && localStorage.getItem('se-perf') === '1') addScript('dev/perf.js');
    } catch { /* storage unreadable: the profiler stays off */ }
    for (const file of RUNTIME) {
      if (added.has(file)) continue;
      added.add(file);
      addScript(file);
    }
    pending++;
    waiting.add('se-core event');
    addEventListener(
      'se-core',
      () => {
        waiting.delete('se-core event');
        toastLog?.('se-core');
        scripts.forEach(addScript);
        if (--pending === 0) settle();
      },
      { once: true }
    );
  };

  /*
   * Dev reload (Ctrl+Shift+U, core/core.js; only with dev/live-reload.json on): dev/dev-reload.js,
   * loaded on the first reload in this window, reloads its changed sheets (and scripts) through
   * the loader's own parts. Other client windows follow through the storage event; the one-file
   * list (devPick, Ctrl+Shift+Y) stays in this window.
   */
  const RELOAD_KEY = 'se-dev-reload';
  const devParts = {
    stamp: (value) => {
      fresh = value;
    },
    sheets, asset, sheetImports, head, applyOptions, added, RUNTIME, addScript,
  };
  let devTool = null;
  const devReload = (scripts = false) => {
    if (onWeb) return;
    devTool ??= new Promise((done) => {
      const script = document.createElement('script');
      const url = new URL('../dev/dev-reload.js', self);
      url.searchParams.set('t', String(Date.now())); // fresh from disk, as the other dev tools
      script.src = url.href;
      script.addEventListener('load', () => done(window.__seDevReload), { once: true });
      script.addEventListener('error', () => done(null), { once: true });
      head.append(script);
    });
    devTool.then((reload) => reload?.(devParts, scripts));
  };

  addEventListener('storage', (event) => {
    if (event.key !== RELOAD_KEY || !event.newValue) return;
    try {
      devReload(Boolean(JSON.parse(event.newValue).scripts));
    } catch { /* a stored value that won't parse: the default stands */ }
  });

  window.__seClient = {
    groups, files: added, failed, sheets, waiting, applyOptions,
    // The toast recorder, null unless armed in a toast window (client/toasts/)
    toastLog,
    // Steam's moves held for the stage in an in-game toast window (null elsewhere): its `native`
    // MoveTo, `held()` the moves held so far, `take(fn)` hands the moves to fn, `take(null)` back to Steam
    moveHold,
    // Steam's opening of the Friends window at startup, held (client/friends/friends-background.js)
    friendsHold,
    // The last games' strips (client/startup/startup.js, splash.js, splash-keep.js)
    splashGames, signinPlace, signinBox: SIGNIN_BOX, madeHidden,
    // The startup window's sparks, which the Logo entrance starts from (client/startup/startup.js)
    sparks: { scatter: () => sparkScatter(SIGNIN_SPARKS), pictures: sparkPictures },
    devReload(scripts) {
      devReload(scripts);
      try {
        localStorage.setItem(RELOAD_KEY, JSON.stringify({ at: Date.now(), scripts: Boolean(scripts) }));
      } catch { /* storage refused (full or blocked): kept in memory only */ }
    },
    devPick: () => devReload('pick'),
  };
  load();
  if (!pending) settle(); // nothing to wait for
})();
