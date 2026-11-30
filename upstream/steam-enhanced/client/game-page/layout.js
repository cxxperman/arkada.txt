/*
 * Game Details page layout: tags each overview card ([data-se-sec]) and sets its row span
 * (--se-span) so the two-column grid stacks cards without gaps; places the HowLongToBeat card
 * (compat/hltb-for-steam/hltb-for-steam.js) among them.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { appIdOf, drop, own, schedule } = ns;
  const { live } = ns;

  const { C, esc, fromProps, mark, cssVar: setVar, unmark } = SE;

  live.hltb = undefined;

  const CONTAINER = `.${C.ColumnContainer_Container}`;
  const COLUMNS = `:scope > .${C.ColumnContainer}`;
  const RIGHT = `.${C.RightColumn}`;
  const LEFT = `.${C.LeftColumn}`;
  const SEEK = C.SeekTarget;
  const CONTROLLER = `.${C.ControllerSectionBody}, .${C.ControllerSupportSectionHeader}`;
  const HEADING = `.${C.SectionHeader}`;
  const BODY = `:is(.${C.Body}, .Body)`;
  const RIGHT_CONTROLS = `.${C.RightControls}`;
  const APP_BUTTONS = `.${C.AppButtonsContainer}`;
  const ASSOCIATION = `.${C.ConciseContainer_Container} .${C.Association}`;
  // The info card's own box: InnerContainer (the cover, Description, Stats, Features) and, beside
  // it, Steam's notes about how the game runs (a shortcut's explanation, Steam Play's tool)
  const INFO = `:scope > .${C.AppGameInfoContainer} > .${C.ConciseContainer_Container}`;
  const NAME = `.${C.ConciseContainer_Name}`;

  const NAMES = new Set([
    'friends',
    'additionalcontent',
    'achievements',
    'notes',
    'cards',
    'dlc',
    'workshop',
    'screenshots',
    'review',
    'activityrollup',
    'activity',
    'community',
  ]);

  const sectionName = (el) =>
    fromProps(el, 6, (p) => (typeof p.name === 'string' && NAMES.has(p.name) ? p.name : null));

  function tagSections(c) {
    for (const el of c.querySelector(INFO)?.children || []) {
      if (!el.classList.contains(C.InnerContainer)) mark(el, 'data-se-sec', 'notice');
    }
    const cols = c.querySelector(COLUMNS);
    if (!cols) return;
    for (const [col, side] of [
      [cols.querySelector(`:scope > ${RIGHT}`), 'right'],
      [cols.querySelector(`:scope > ${LEFT}`), 'left'],
    ]) {
      if (!col) continue;
      for (const el of col.children) {
        const seek = el.classList.contains(SEEK);
        const name = seek
          ? sectionName(el)
          : side === 'left'
            ? 'notice'
            : el.querySelector(CONTROLLER)
              ? 'controller'
              : 'mastersubincluded';
        if (name) mark(el, 'data-se-sec', name);
        else unmark(el, 'data-se-sec');
      }
    }
  }

  const ROW = 1;
  const GAP = 16;
  live.sizer = undefined;
  const sized = new Set();

  function pieces(c) {
    const out = [];
    for (const el of c.querySelector(INFO)?.children || []) {
      if (el.classList.contains(C.InnerContainer)) out.push(...el.children);
      else out.push(el);
    }
    const cols = c.querySelector(COLUMNS);
    if (cols) {
      for (const el of cols.children) {
        if (el.matches(`${RIGHT}, ${LEFT}`)) out.push(...el.children);
        else out.push(el);
      }
    }
    out.push(...c.querySelectorAll(':scope > .se-hltb-card'));
    return out;
  }

  /*
   * Each piece's span from its own height, written in the ResizeObserver's callback: it runs
   * after layout and before paint, so the span lands in the frame the piece first shows (a frame
   * later, a new card flashed on one row over the others). Per piece, on whichever page it is:
   * Steam keeps the page you left mounted (hidden), and the first page in the window isn't always
   * the one shown. Sizes change only through the observer (it reports each piece once on observe).
   */
  function fit(entries) {
    for (const entry of entries) {
      const h = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
      setVar(entry.target, '--se-span', String(h > 0 ? Math.ceil((h + GAP) / ROW) : 1));
    }
  }

  function placeSpans(c) {
    live.sizer ??= new ResizeObserver(fit);
    for (const el of sized) {
      if (!el.isConnected) {
        live.sizer.unobserve(el);
        sized.delete(el);
      }
    }
    for (const el of pieces(c)) {
      if (!sized.has(el)) {
        sized.add(el);
        live.sizer.observe(el);
      }
    }
  }

  function layout() {
    for (const c of document.querySelectorAll(CONTAINER)) {
      if (!c.querySelector(COLUMNS)) continue;
      for (const step of [tagSections, live.hltb?.place, placeSpans]) {
        try {
          step?.(c);
        } catch { /* one step failing (Steam's markup changed) leaves the others running */ }
      }
    }
  }

  function attachHltb() {
    const integration = window.__seHltbParts;
    if (!integration) return;
    live.hltb?.destroy();
    live.hltb = integration.createCard({
      C,
      esc,
      mark,
      unmark,
      fromProps,
      appIdOf,
      appStore: SE.appStore,
      own,
      drop,
      schedule,
    });
    schedule();
  }

  Object.assign(ns, {
    APP_BUTTONS, ASSOCIATION, BODY, CONTAINER, HEADING, NAME, RIGHT_CONTROLS, SEEK, attachHltb,
    layout, sized,
  });
})(window.__se);
