/*
 * The right-click menu of text and text fields (every window), and of a page in a browser view
 * (a Store or Community page in the main window), in the game menu's language
 * (client/shared/popups/text-menu.css over client/library/game-menu.css): Cut, Copy and Paste, or
 * a page's Back, Forward and Reload, as a bar when all three apply (game-menu.js MIN_BAR; else
 * rows), then spelling suggestions, Add to dictionary, a link's and the page's rows, and the
 * developer rows.
 *
 * Steam keys every row it builds (text: cut, copy, paste, spelling_<n>_<word>,
 * addtodictionary_<word>, opendevtools, inspectelement; a page, sp.js useBrowserViewContextMenu:
 * selection_text, link_url, unfiltered_link_url, paste, back, forward, reload, copypageurl, and its
 * developer rows by command id, 26500 and 26502): told apart by those keys, never their words.
 * Patched and laid out by the game menu's code (client/library/game-menu.js: ns.libraryMenus).
 */
((SE) => {
  const ns = window.__seSteamMenuParts;
  if (!ns?.libraryMenus) return;
  const { add, layoutRows } = ns.libraryMenus;
  const { t } = SE;

  // A bar's word under its icon, by kind (a menu has one bar or the other)
  const BAR = { cut: t('Cut'), copy: t('Copy'), paste: t('Paste'), back: t('Back'), forward: t('Forward'), reload: t('Reload') };

  // The hint lines of rows (the bar's buttons show none)
  const HINTS = {
    cut: t('Move it to the clipboard'),
    copy: t('Keep a copy on the clipboard'),
    paste: t('Put the clipboard here'),
    dictionary: t('Stop marking it as a typo'),
    newtab: t('This page stays open'),
    copylink: t('The link’s address to the clipboard'),
    copyurl: t('This page’s address to the clipboard'),
  };

  // A Steam row key -> its kind
  const KEYS = {
    selection_text: 'copy',
    link_url: 'newtab',
    unfiltered_link_url: 'copylink',
    copypageurl: 'copyurl',
    opendevtools: 'devtools',
    26500: 'devtools',
    inspectelement: 'inspect',
    26502: 'inspect',
  };
  function kindOfKey(key) {
    const k = String(key ?? '');
    if (k in BAR) return k;
    if (k in KEYS) return KEYS[k];
    if (k.startsWith('spelling_')) return 'spelling';
    if (k.startsWith('addtodictionary_')) return 'dictionary';
    return null;
  }

  // The menu's element: its rows keyed as above (Steam's own keys, not React's prefixed ones)
  // A chat message's menu starts with Copy too, but is the friends menus' (group-menus.js), its
  // own rows told apart by their keys
  const MESSAGE_ROWS = new Set(['select', 'react', 'report', 'delete']);
  const MENU_ROWS = new Set(['copy', 'paste', 'cut', 'selection_text', 'link_url', 'back']);
  const isTextMenu = (props) =>
    Array.isArray(props.children) &&
    props.children.some((row) => MENU_ROWS.has(row?.key)) &&
    !props.children.some((row) => MESSAGE_ROWS.has(row?.key));

  function kindOf(row) {
    for (let f = SE.fiber(row), depth = 0; f && depth < 6; f = f.return, depth++) {
      const kind = f.key != null && kindOfKey(f.key);
      if (kind) return kind;
    }
    return 'other';
  }

  add({
    name: 'text',
    test: isTextMenu,
    layout: (panel) => layoutRows(panel, { kindOf, bar: Object.keys(BAR), hints: HINTS, word: (kind) => BAR[kind] }),
  });
})(window.__se);
