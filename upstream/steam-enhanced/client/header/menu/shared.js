/*
 * Root menu bar consolidation and context menu positioning.
 *
 * Patches Steam's ContextMenuManager instances: hides the menu bar's View, Friends, Games and
 * Help buttons, lays out the Steam menu (Help's rows join it, with restart and reload
 * actions), and adds online status and profile rename controls to the account menu when the
 * vertical rail is active.
 *
 * Plain scripts, listed part by part in client/loader.js and run in this order, sharing
 * window.__seSteamMenuParts (values parts reassign live on its `live`). Not strict
 * mode on purpose: patching writes to Steam's own menu objects (options, anchor, Show/TakeFocus,
 * CreateContextMenuInstance), some of which can be read-only, and such a write must be skipped,
 * not throw and leave a menu half-patched.
 * - shared.js     selectors, bookkeeping, and the menu's moving parts (on `live`)
 * - api.js        finding Steam's menu API
 * - menus.js      localized labels
 * - account.js    the account menu
 * - actions.js    the Steam menu's layout
 * - hover.js      hover-to-open
 * - popups.js     menu popups and the sidebar's managers
 * - placement.js  where a menu opens
 * - patch.js      patching Steam's menu instances, start()
 * - main.js       the API (destroy()) and the start
 * Listed after them: client/library/game-menu.js (the games' right-click menu), through
 * createHooks and cleanups.
 */
((SE) => {
  const ns = (window.__seSteamMenuParts = { live: {} });
  const { C } = SE;
  const { live } = ns;
  live.renameDialogOpener = undefined;
  live.hoverCloseTimer = undefined;
  live.pointerInMain = false;
  live.mainPointer = undefined;
  live.hoverButton = undefined;
  live.popupsIdle = false;
  live.manager = undefined;
  live.originalCreate = undefined;
  live.wrappedCreate = undefined;
  live.steamButton = undefined;
  live.api = undefined;
  live.observer = undefined;
  live.startPoll = undefined;
  live.popupPoll = undefined;

  window.__seSteamMenu?.destroy();

  const ROOT_BTN_SELECTOR = `.${C.RootMenuBar} .${C.RootMenuButton}`;
  // Steam's menu-bar buttons the theme takes over (their bar buttons hidden). Help's rows join
  // the Steam menu (client/header/menu/actions.js); View's rows live elsewhere (Hidden Games
  // and Soundtracks in the rail's Library menu, Big Picture Mode in the Steam menu) or not at all;
  // Friends is the dock's; Games is a button at the rail's foot (client/navigation/nav-rail.js).
  const SUBMENU_NAMES = ['View', 'Friends', 'Games', 'Help'];
  const SIDE_HOVER = {
    add: '[data-se-action="add"]',
    bell: `.${C.FocusNavigationRoot_TitleBarControls} .${C.NotificationsButton}`,
    account: `.${C.FocusNavigationRoot_TitleBarControls} .${C.AccountMenu}`,
  };

  const patched = new Map();
  const sidebarManagers = new Map();
  const sideButtons = new Map();
  const hoverDocuments = new Set();
  const avatarLayouts = new Map();
  /*
   * Other features' say in Steam's menus: each create hook sees every menu the main window's
   * manager makes (popups.js bindManager), each cleanup runs on destroy (main.js). The game
   * menu (client/library/game-menu.js) uses both.
   */
  const createHooks = [];
  const cleanups = [];

  /*
   * Option hooks see a menu's options before Steam makes it, (element, options) -> options or
   * nothing. menuOptions(args) runs them on CreateContextMenuInstance's arguments
   * (content, element, x, y, options); every wrap of it calls it first.
   */
  const optionHooks = new Set();
  /*
   * Over a Store or Community page, a menu Steam draws in the main window (its choice when it
   * fits) lies under the page's native view, cut off where they meet: a menu opened from the
   * main window's page (the library's, the dock's) opens in a window of its own then, as the
   * friend menu always does (Steam's bForcePopup). A library menu there keeps room for its
   * shadow (game-menu.js `popRoom`).
   */
  optionHooks.add((element, options) =>
    SE.browserShown() && element?.ownerDocument === document && !options.bForcePopup ? { ...options, bForcePopup: true } : null);
  const menuOptions = (args) => {
    for (const hook of optionHooks) {
      const next = SE.run(hook, args[1], args[4] || {});
      if (next) args[4] = next;
    }
  };

  /*
   * Closing with the menus' animation: every way Steam hides a menu ends in InternalHide, which
   * drops its window at once. Wrapped, the panel (panelOf(instance)) plays the closing animation
   * first (SE.layer.closeWith, core/motion.css) and the window goes when it ends. Hidden again
   * while it fades (Steam hides a menu more than one way at once), it goes straight away, so a
   * menu is never left half closed and unable to open. Returns { cancel() for a menu shown again
   * meanwhile, restore() }. The Steam menu (patch.js) and the library menus (game-menu.js) use it.
   */
  function animateClose(instance, panelOf) {
    let closing = null;
    const own = Object.getOwnPropertyDescriptor(instance, 'InternalHide');
    const original = instance.InternalHide;
    const wrapped = function (...args) {
      if (closing) {
        closing();
        closing = null;
        return original.apply(this, args);
      }
      const panel = this.visible ? SE.run(panelOf, this) : null;
      if (!panel || !SE.layer?.closeWith) return original.apply(this, args);
      closing = SE.layer.closeWith(panel, () => {
        closing = null;
        original.apply(this, args);
      });
      return undefined;
    };
    instance.InternalHide = wrapped;
    return {
      cancel() {
        closing?.();
        closing = null;
      },
      restore() {
        if (instance.InternalHide !== wrapped) return;
        if (own) Object.defineProperty(instance, 'InternalHide', own);
        else delete instance.InternalHide;
      },
    };
  }

  // A group's heading in the account and Steam menus (account.js, actions.js); `divided` rules it off
  const heading = (text, divided) =>
    live.api.React.createElement(
      'div',
      { className: divided ? 'se-acct-heading se-acct-heading-divided' : 'se-acct-heading', role: 'presentation' },
      text
    );

  // The rail's page buttons (Store, Library, Community, You), whose menus open beside the rail
  const RAIL_ICONS = '.se-menu-icon:is([data-se-icon="store"], [data-se-icon="library"], [data-se-icon="community"], [data-se-icon="profile"])';

  Object.assign(ns, {
    RAIL_ICONS, animateClose, cleanups, createHooks, heading, menuOptions,
    ROOT_BTN_SELECTOR, SIDE_HOVER, SUBMENU_NAMES, avatarLayouts, hoverDocuments,
    patched, sideButtons, sidebarManagers,
  });
})(window.__se);
