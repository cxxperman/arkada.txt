/*
 * Steam's "ready to play only" filter (the Library's play state filter) as something to turn off
 * where Steam only says it's on: the "Showing ready to play only" line beside a collection page's
 * sort picker (CollectionOptions) and the play icon after a Home
 * shelf's name. Either is drawn as one icon button (library.css) that turns the filter off.
 *
 * The filter lives on the library's UI store (`collectionsAppFilter`); Steam turns its options on
 * and off with SelectCollectionsAppFilterOption(group, option, on), which also saves it. Group 1
 * is the play state, option 2 ready to play (steamui sp.js, the filter's enum module).
 */
((SE) => {
  window.__seReadyFilter?.destroy();
  const { C, run, t } = SE;

  const PLAY_STATE = 1;
  const READY_TO_PLAY = 2;
  const PAGE_LINE = `.${C.ShowingReadyToPlay}`;
  const SHELF_HEADER = `.${C.ShowcaseHeader}`;
  const MARK = 'data-se-ready-off';
  const LABEL = t('Show every game');
  // The page line's tip: the theme's window-wide tips read it (client/header/header-tooltips.js);
  // the shelf's icon keeps Steam's own
  const TIP_ATTR = 'data-se-tip';
  const TIP = t('Showing ready to play only · click to show every game');

  // Scans Steam's modules once (a long task): only on the first click
  const store = () =>
    SE.findModule('library-ui-store', (src, id, req) => {
      if (!src.includes('m_collectionsAppFilter')) return null;
      const exports = run(() => req(id));
      return exports && Object.values(exports).find((v) => typeof v?.SelectCollectionsAppFilterOption === 'function');
    });

  const turnOff = () => run(() => store()?.SelectCollectionsAppFilterOption(PLAY_STATE, READY_TO_PLAY, false));

  // A shelf header's play icon: Steam's tooltip box (tool-tip-source) around its plain-class icon
  const shelfIcon = (header) => header.querySelector(':scope > * > svg.SVGIcon_ReadyToPlay')?.parentElement || null;

  // true when el was marked just now
  const mark = (el) => {
    if (!el || el.hasAttribute(MARK)) return false;
    el.setAttribute(MARK, '');
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', LABEL);
    return true;
  };

  const update = () => {
    for (const el of document.querySelectorAll(PAGE_LINE)) {
      if (mark(el)) el.setAttribute(TIP_ATTR, TIP);
    }
    for (const header of document.querySelectorAll(SHELF_HEADER)) mark(shelfIcon(header));
  };

  const target = (e) => e.target.closest?.(`[${MARK}]`);

  const onClick = (e) => {
    if (!target(e)) return;
    e.preventDefault();
    e.stopPropagation();
    turnOff();
  };

  const onKey = (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && target(e)) onClick(e);
  };

  // Steam's shelf header starts a reorder drag on mousedown: not from the icon
  const onDown = (e) => {
    if (target(e)) e.stopPropagation();
  };

  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('mousedown', onDown, true);
  const watcher = SE.watch(update, { throttle: 150, ignore: SE.inSide });
  update();

  window.__seReadyFilter = {
    destroy() {
      watcher.disconnect();
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousedown', onDown, true);
      for (const el of document.querySelectorAll(`[${MARK}]`)) {
        for (const name of [MARK, TIP_ATTR, 'role', 'tabindex', 'aria-label']) el.removeAttribute(name);
      }
      delete window.__seReadyFilter;
    },
  };
})(window.__se);
