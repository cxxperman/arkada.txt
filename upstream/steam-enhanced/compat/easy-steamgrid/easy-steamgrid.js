/*
 * Easy SteamGrid (github.com/luthor112/steam-easygrid): Home's SGDB menu kept short, and its picker
 * window marked for its look. Paired with easy-steamgrid.css (the buttons, the picker). Runs in
 * every desktop window (the picker is a popup).
 *
 * Home's SGDB menu listed every collection (each with Replace and Reset) and ran off the screen.
 * The plugin builds it as React elements (Menu > MenuGroup / MenuItem) and opens it with
 * Millennium's showContextMenu, which it calls through MILLENNIUM_API on every press. Plugins run
 * in Steam's shared context (the page every Steam window is a popup of), so that is the API to
 * wrap: the main window's own copy is never called (SE.owners: this window and those above it;
 * wrapped from the main window only). The menu stays Steam's (its submenus open on hover, the
 * plugin's clicks its own); only its collections are gathered into one submenu. The wrap is put in
 * place once Millennium's API is there: at load, else at the first press on the button (before
 * the plugin's own click).
 *   window.__seEasySteamGrid  { destroy() }
 */
((SE) => {
  window.__seEasySteamGrid?.destroy();
  const { t } = SE;

  const BUTTON = '.easygrid-button';

  /*
   * Home's menu, reshaped before Steam draws it: its collections (keyed by their collection's id;
   * the plugin's own groups, Backup and All Games, by easygrid-…) move into one Collections
   * submenu whose list scrolls past 60% of the screen. Null for a menu with no collections (a
   * collection page's, the confirmations): it goes on as the plugin made it.
   */
  function reshape(content, parent, React) {
    if (!parent?.closest?.(BUTTON) || !React?.isValidElement?.(content)) return null;
    const children = [content.props.children].flat(Infinity);
    const isCollection = (node) =>
      React.isValidElement(node) && node.props.label != null && node.key != null && !String(node.key).startsWith('easygrid-');
    const collections = children.filter(isCollection);
    if (!collections.length) return null;
    const screen = parent.ownerDocument.defaultView.screen;
    const list = React.createElement(
      'div',
      { style: { maxHeight: `${Math.round(screen.availHeight * 0.6)}px`, overflowY: 'auto' } },
      collections
    );
    const group = React.createElement(collections[0].type, { label: t('Collections') }, list);
    return React.cloneElement(content, {}, ...children.filter((node) => !isCollection(node)), group);
  }

  const MAIN = Boolean(window.__seClient?.groups?.has('main'));
  const wrapped = []; // { api, original, fn }, one per window whose API was wrapped
  function wrap() {
    if (!MAIN) return;
    for (const owner of SE.owners()) {
      const api = SE.run(() => owner.MILLENNIUM_API);
      if (typeof api?.showContextMenu !== 'function' || wrapped.some((entry) => entry.api === api)) continue;
      const original = api.showContextMenu;
      const fn = function (content, parent, ...rest) {
        const reshaped = SE.run(() => reshape(content, parent, owner.SP_REACT));
        return original.call(this, reshaped || content, parent, ...rest);
      };
      try {
        api.showContextMenu = fn;
      } catch { /* a read-only API: the plugin's menu stays Steam's */ }
      if (api.showContextMenu === fn) wrapped.push({ api, original, fn });
    }
  }

  // Before the plugin's own click on the button (capture): the APIs are surely there by then
  const onPress = (event) => {
    if (event.target.closest?.(BUTTON)) wrap();
  };
  wrap();
  document.addEventListener('pointerdown', onPress, true);

  /*
   * The picker window (a game header's double click): Steam's paged dialog holding the plugin's
   * pages (Hero, Logo, Grid, Wide Grid, Icon: an image grid whose tiles carry .easygrid-status;
   * Settings). Steam's markup there has no class of its own, so the dialog is marked
   * ([data-se-easygrid]) for easy-steamgrid.css once its first image grid is drawn; the mark stays
   * while the dialog does (its Settings page has no grid).
   */
  const MARK = 'data-se-easygrid';
  const pickers = SE.mount(
    'Easy SteamGrid picker',
    () => [...document.querySelectorAll('.PagedSettingsDialog')].filter((dialog) => dialog.querySelector('.easygrid-status')),
    (dialog) => {
      dialog.setAttribute(MARK, '');
      return { destroy: () => dialog.removeAttribute(MARK) };
    },
    { scope: '.PagedSettingsDialog' }
  );

  window.__seEasySteamGrid = {
    destroy() {
      pickers.destroy();
      document.removeEventListener('pointerdown', onPress, true);
      for (const { api, original, fn } of wrapped) if (api.showContextMenu === fn) api.showContextMenu = original;
      wrapped.length = 0;
      delete window.__seEasySteamGrid;
    },
  };
})(window.__se);
