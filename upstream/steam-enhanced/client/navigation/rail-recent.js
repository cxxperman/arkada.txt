/*
 * Recent games in the rail (Navigation › Rail › Recent games, main window, rail layout only):
 * your last played games as icon tiles in the free space between the rail's page buttons (Steam's
 * SuperNavBar, from the top) and its foot buttons (placed from the bottom by --se-foot-n,
 * client/header/header-actions.js), as many as fit there, centred. A click launches the game,
 * a right click opens its menu (SE.openGameMenu); the game you're playing is marked. Styled by
 * rail-recent.css.
 *
 * The free space is read when it can change: a window resize, a settings change (Rail buttons,
 * Rail labels), the page buttons' column resizing. The list follows Steam's game starts and ends.
 */
((SE) => {
  window.__seRailRecent?.destroy();
  const { C, run, t } = SE;
  const MAX = 5;
  const SPARE = 8; // room kept above and below the strip, past its dividers

  let strip = null;
  let tips = null;
  let shownKey = '';
  let frame = 0;
  let registrations = [];
  let pageColumn = null;
  const columnSize = new ResizeObserver(() => schedule());

  const wanted = () => SE.settings?.get('rail-recent') === 'on' && document.body?.classList.contains('se-header-actions-ready');

  // The page buttons' bottom and the highest foot button's top, in the window
  const room = () => {
    const column = document.querySelector(`.${C.SuperNavBar}`);
    if (column !== pageColumn) {
      if (pageColumn) columnSize.unobserve(pageColumn);
      pageColumn = column;
      if (column) columnSize.observe(column);
    }
    if (!column) return null;
    const top = column.getBoundingClientRect().bottom;
    let bottom = innerHeight;
    for (const slot of document.querySelectorAll('[style*="--se-foot-n"]:not([data-se-rail-off])')) {
      const rect = slot.getBoundingClientRect();
      if (rect.height) bottom = Math.min(bottom, rect.top);
    }
    return bottom > top ? { top, bottom } : null;
  };

  const tile = (app) => {
    const button = SE.el('button', 'se-rail-game');
    button.type = 'button';
    button.dataset.appid = String(app.appid);
    button.setAttribute('aria-label', app.display_name || '');
    const urls = run(() => SE.iconURLs(app)) || [];
    if (urls.length) button.append(SE.art.img(urls, 'se-rail-game-icon', () => button.classList.add('se-rail-game-bare')));
    else button.classList.add('se-rail-game-bare');
    tips.tip(button, app.display_name || '', { direction: 'right' });
    return button;
  };

  const appOf = (event) => {
    const button = event.target.closest?.('.se-rail-game');
    return button && run(() => SE.appStore().GetAppOverviewByAppID(Number(button.dataset.appid)));
  };
  const onClick = (event) => {
    const app = appOf(event);
    if (app) SE.runGame(app);
  };
  const onMenu = (event) => {
    const app = appOf(event);
    if (app && SE.openGameMenu?.(app, event)) event.preventDefault();
  };

  const remove = () => {
    tips?.destroy();
    tips = null;
    strip?.remove();
    strip = null;
    shownKey = '';
  };

  function paint() {
    frame = 0;
    if (!wanted()) {
      remove();
      return;
    }
    const space = room();
    const per = 40 + 9; // a rail button (--se-rail-btn) and the rail's gap (--se-rail-gap)
    const fits = space ? Math.min(MAX, Math.floor((space.bottom - space.top - 2 * SPARE - 11) / per)) : 0;
    const { apps } = SE.recentGames(Math.max(0, fits));
    if (!apps.length) {
      remove();
      return;
    }
    if (!strip) {
      strip = SE.el('nav', 'se-rail-recent');
      strip.setAttribute('aria-label', t('Recent games'));
      strip.addEventListener('click', onClick);
      strip.addEventListener('contextmenu', onMenu);
      document.body.append(strip);
      tips = SE.nativeTips({ direction: 'right' });
    }
    strip.style.top = `${Math.round(space.top + SPARE)}px`;
    strip.style.bottom = `${Math.round(innerHeight - space.bottom + SPARE)}px`;
    const key = apps.map((app) => app.appid).join(',');
    if (key !== shownKey) {
      shownKey = key;
      tips.destroy();
      tips = SE.nativeTips({ direction: 'right' });
      strip.replaceChildren(...apps.map(tile));
    }
    for (const button of strip.children) SE.attr(button, 'data-se-running', SE.isRunning(button.dataset.appid) ? '' : null);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  const offSettings = SE.settings?.on(schedule);
  addEventListener('resize', schedule);
  addEventListener('se-rail', schedule); // the rail drawn or dropped (header-actions.js)
  // A game started or ended: the list and the playing mark change
  registrations = [
    run(() => SteamClient.GameSessions.RegisterForAppLifetimeNotifications(schedule)),
  ].filter(Boolean);
  schedule();

  window.__seRailRecent = {
    destroy() {
      cancelAnimationFrame(frame);
      offSettings?.();
      removeEventListener('resize', schedule);
      removeEventListener('se-rail', schedule);
      for (const registration of registrations) run(() => registration.unregister());
      registrations = [];
      columnSize.disconnect();
      remove();
      delete window.__seRailRecent;
    },
  };
})(window.__se);
