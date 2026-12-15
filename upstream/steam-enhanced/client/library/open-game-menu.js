/*
 * SE.openGameMenu(app, event, { collectionId }): a game's right-click menu, Steam's own (so the
 * theme's layout of it too, client/library/game-menu.js), opened from a theme element as a cover
 * opens it. A cover (LibraryItemBox, sp.js) calls Steam's menu show function with the game menu
 * and its options: show(<GameMenu overview client launchSource … />, event, options()). The
 * three, and the launch source, are read from that call in the cover's module, by the names it
 * binds them to, on the first open. False when Steam's code no longer matches: the caller leaves
 * the event alone.
 */
((SE) => {
  const { run } = SE;
  window.__seOpenGameMenu?.destroy();

  const CALL =
    /\(0,([\w$]+)\.([\w$]+)\)\(\(0,[\w$]+\.jsx\)\(([\w$]+)\.([\w$]+),\{overview:[\w$]+,client:"mostavailable",launchSource:([\w$]+)\.([\w$]+)[^}]*\}\),[\w$]+,\(0,([\w$]+)\.([\w$]+)\)\(\)\)/;

  // Scans Steam's modules once (a long task), so only on the first right click
  const parts = () =>
    SE.findModule('open-game-menu', (src, id, req) => {
      if (!src.includes('"mostavailable"')) return null;
      const m = CALL.exec(src);
      if (!m) return null;
      const from = (alias, name) => SE.importOf(src, alias, req)?.[name];
      const show = from(m[1], m[2]);
      const menu = from(m[3], m[4]);
      const options = from(m[7], m[8]);
      if (typeof show !== 'function' || !menu || typeof options !== 'function') return null;
      return { show, menu, options, launchSource: from(m[5], m[6]) };
    });

  const react = () => SE.global('SP_REACT', (r) => typeof r?.createElement === 'function');

  SE.openGameMenu = (app, event, { collectionId } = {}) => {
    const p = app && parts();
    const React = react();
    if (!p || !React) return false;
    const menu = React.createElement(p.menu, {
      overview: app,
      client: 'mostavailable',
      launchSource: p.launchSource,
      bInGamepadUI: false,
      strCollectionId: collectionId,
      ownerWindow: window,
    });
    return !!run(() => p.show(menu, event, p.options()));
  };

  window.__seOpenGameMenu = {
    destroy() {
      delete SE.openGameMenu;
      delete window.__seOpenGameMenu;
    },
  };
})(window.__se);
