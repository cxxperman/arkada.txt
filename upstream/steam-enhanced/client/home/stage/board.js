/*
 * The board under the stage: the theme's panels, on pages, on a 12-column grid that never
 * scrolls, one row of panels. Its layout (every panel's order, which are on, their settings and
 * width: 4, 8 or 12 of the board's columns from their ⋯ menu, any from 3 up by the divider between two or
 * a row's outer edges, board-resize.js, where its first panel may leave columns open before it) is kept in localStorage (se-home-board): panels are turned on and
 * off and put in order from the Panels menu (the + beside Hide panels / Show panels; setPanelOn, setPanelOrder; or dragged by their headings, board-drag.js), set from their own ⋯ menu (a
 * settings menu, client/shared/popups/menu.js), which can also remove them. As the board narrows it takes fewer columns (8, then 4), each
 * panel's width scaled to match (a row they don't fill stays open at its end); panels that don't
 * fit on a page move to the next, the pages button beside the + turning them (a click, the wheel, or a right click to pick one). Folded (Hide panels, kept
 * in the layout), it's one line at the window's foot, each panel's name and its brief() (its
 * count): a name opens the board at that panel, Show panels where it was. With no panel on, the line holds
 * Add panels alone. The + can be hidden (a right click on the title bar's Home switch, openHomeMenu); with
 * no panel on either, the board goes.
 * Panels: each from a file of its own (Favorites, Recent games, Recently added, Your games and a panel per collection: panels-favorites.js; What's New: panels-news.js; Friend activity: panels-friends.js), joining the list here: a collection's
 * only while it's on the board, as there can be any number. A pass paints the page showing and hands
 * back what to fit once measured (stage.js runs paint, measure, fit in that order).
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { live, menuSegment, schedule } = ns;
  const { t } = SE;


  /* ---------- The layout ---------- */

  const KEY = 'se-home-board';
  // The panels as the Panels menu lists them at first, and the ones on until a layout is saved: a row
  // of three
  const ORDER = ['whatsnew', 'fav', 'added', 'recent', 'random', 'picks', 'factivity'];
  const ON = ['whatsnew', 'fav', 'added'];
  // Each panel's file gives its name, default width (of 12), settings with their choices and paint
  const PANELS = {};
  const OPT_LABELS = {};
  function addType(type, def) {
    PANELS[type] = def;
    Object.assign(OPT_LABELS, def.labels);
  }
  const DEFS = { ...ns.FAVORITES_PANELS, ...ns.NEWS_PANELS, ...ns.FRIENDS_PANELS };
  for (const type of ORDER) addType(type, DEFS[type]);

  // A panel the board can show; a collection's is made the first time it's asked for
  const isCollection = (type) => Boolean(ns.collectionPanel.idOf(type));
  function known(type) {
    if (!PANELS[type] && isCollection(type)) addType(type, ns.collectionPanel.make(type));
    return Boolean(PANELS[type]);
  }
  // A panel's widths, of the board's 12 columns: a third, two thirds, all of it
  const WIDTHS = [4, 8, 12];
  // Any width a divider can leave a panel at (board-resize.js)
  const isWidth = (n) => Number.isInteger(n) && n >= ns.PANEL_LEAST && n <= 12;
  // A row's least height, so a panel always has room for its heading and a few items
  const ROW_LEAST = 220;
  // The folded board: its line
  const FOLD_H = 48;

  // A panel's settings: each a known choice (the first is the default)
  function panelOpts(type, saved) {
    const opts = {};
    for (const [k, choices] of Object.entries(PANELS[type].opts)) {
      opts[k] = choices.some(([id]) => id === saved?.[k]) ? saved[k] : choices[0][0];
    }
    return opts;
  }

  /*
   * Every panel in the order the Panels menu lists them (stage-settings.js), the order the
   * board shows the ones turned on: the saved order, then the panels on the board it doesn't
   * name, then the rest in PANELS' order. A collection's panel is in it only while it's on.
   */
  function fullOrder(saved, panels) {
    const list = [];
    const add = (type) => {
      if (!known(type) || list.includes(type)) return;
      if (!isCollection(type) || panels.some((p) => p.type === type)) list.push(type);
    };
    if (Array.isArray(saved)) saved.forEach(add);
    panels.forEach((p) => add(p.type));
    Object.keys(PANELS).forEach(add);
    return list;
  }

  // A layout's panels in its order
  const inOrder = (order, panels) => panels.slice().sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));

  const newPanel = (type) => ({ type, span: PANELS[type].span, opts: panelOpts(type) });
  const defaultLayout = () => ({ order: [...ORDER], panels: ON.map(newPanel), folded: false, add: true });

  let layoutCache = null;

  function boardLayout() {
    if (layoutCache) return layoutCache;
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch {
      saved = null;
    }
    const seen = new Set();
    if (!Array.isArray(saved?.panels)) {
      layoutCache = defaultLayout();
      return layoutCache;
    }
    const panels = saved.panels
      .filter((p) => known(p?.type) && !seen.has(p.type) && seen.add(p.type))
      .map((p) => ({
        type: p.type,
        // The width kept for it, of the board's 12 columns, else the panel's own
        span: isWidth(Number(p.span)) ? Number(p.span) : PANELS[p.type].span,
        // Columns left open before it, while it's the first in its row (its left edge, dragged)
        open: Number.isInteger(p.open) && p.open > 0 ? p.open : 0,
        opts: panelOpts(p.type, p.opts),
      }));
    // An empty board is kept: every panel turned off
    // One row only: a saved row count (the old 1 | 2 setting) is dropped
    const order = fullOrder(saved.order, panels);
    layoutCache = { order, panels: inOrder(order, panels), folded: saved.folded === true, add: saved.add !== false };
    return layoutCache;
  }

  function saveLayout(next) {
    layoutCache = next;
    try {
      if (next) localStorage.setItem(KEY, JSON.stringify(next));
      else localStorage.removeItem(KEY);
    } catch {
      // storage refused: the change still holds for this session
    }
    schedule();
  }

  const panelOf = (type) => boardLayout().panels.find((p) => p.type === type);

  // Columns for the board's width: a panel never narrower than ~300 px
  const columnsFor = (width) => (width >= 1300 ? 12 : width >= 860 ? 8 : 4);

  // A panel's span of `cols` for its span of 12, never under the least
  const spanOn = (span, cols) => Math.min(cols, Math.max(cols === 12 ? ns.PANEL_LEAST : 4, Math.round((span * cols) / 12)));

  /** The layout on this width: rows of { type, span } in order, each row a page, no panel past its set width. */
  function pack(layout, width) {
    const cols = columnsFor(width);
    const rows = [];
    let row = null;
    for (const p of layout.panels) {
      const span = spanOn(p.span, cols);
      // A row gives up its open columns before a panel goes to the next page
      const over = row ? row.used + span - cols : 0;
      if (over > 0 && over <= row.cells[0].open) {
        row.cells[0].open -= over;
        row.used -= over;
      }
      let open = 0;
      if (!row || row.used + span > cols) {
        // Open columns only on the whole board: a narrower one needs them all
        open = cols === 12 ? Math.min(p.open || 0, cols - span) : 0;
        row = { cells: [], used: open };
        rows.push(row);
      }
      row.cells.push({ type: p.type, span, open });
      row.used += span;
    }
    return { cols, pages: rows };
  }

  /* ---------- The board ---------- */

  let board = null;
  let cellsEl = null;
  let pager = null;
  const cells = new Map(); // panel type → its cell, kept while the board lives
  let page = 0;
  let pageCount = 1;
  let refresh = null; // SE.poll handle
  // A panel moved from its menu: the board turns to the page it lands on
  let follow = null;
  // Folded or opened by a click: focus goes to the button that undoes it
  let refocus = false;

  function goTo(n) {
    const next = Math.max(0, Math.min(pageCount - 1, n));
    if (next === page) return;
    page = next;
    schedule();
  }

  const ICON_FOLD = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  const ICON_UNFOLD = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>';

  const ICON_ADD = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';

  /** The board folded to its line, or opened (at `type`'s page when given). */
  function setFolded(folded, type = null) {
    setPeek(false);
    ns.closeMenu();
    follow = type;
    refocus = true;
    saveLayout({ ...boardLayout(), folded });
  }

  /** The board is its line: folded, or with no panel on. */
  const boardLine = () => boardLayout().folded || !boardLayout().panels.length;

  /** Nothing to show: no panel on, and the + hidden. */
  const boardGone = () => !boardLayout().panels.length && !boardLayout().add;

  /*
   * Raised (Hidden panels: Hover): folded, the board rises over the stage's foot while the pointer
   * is on its line, and lowers a moment after it leaves; stage.js sizes it, the stage staying as
   * folded, and stage-tray.css draws it. Not kept in the layout: the board is still folded.
   */
  const PEEK_IN_MS = 150; // a pointer passing over the line doesn't raise it
  const PEEK_OUT_MS = 350;
  const PEEK_DROP_MS = 200; // its lowering (stage-tray.css: --se-dur-mid)
  let peek = false;
  let peekTimer = 0;
  const boardPeek = () => peek;

  function clearPeekTimer() {
    clearTimeout(peekTimer);
    peekTimer = 0;
  }

  function setPeek(on) {
    clearPeekTimer();
    if (peek === on) return;
    peek = on;
    if (on) document.addEventListener('pointerdown', onPeekPress, true);
    else document.removeEventListener('pointerdown', onPeekPress, true);
    schedule();
  }

  function onBoardEnter() {
    clearPeekTimer();
    // Back on it while it lowers: up again
    if (peek) return SE.attr(board, 'data-peek', '');
    const { folded, panels } = boardLayout();
    if (SE.settings?.get('panels-hover') !== 'hover' || !folded || !panels.length) return;
    peekTimer = setTimeout(() => setPeek(true), PEEK_IN_MS);
  }

  // A menu the board opened (over the page: a panel's ⋯, the Panels menu, a picker, the pages
  // menu) or a panel held by its heading keeps it up; a press outside them lowers it then
  const holdsPeek = () => Boolean(document.querySelector('.se-mn')) || (pagesMenu && !pagesMenu.released) || ns.dragPanel.active();

  function onBoardLeave() {
    clearPeekTimer();
    if (peek && !holdsPeek()) peekTimer = setTimeout(lowerPeek, PEEK_OUT_MS);
  }

  function onPeekPress(e) {
    if (!board?.contains(e.target) && !e.target.closest?.('.se-mn')) lowerPeek();
  }

  // It fades down, then folds to its line (paintBoard)
  function lowerPeek() {
    clearPeekTimer();
    if (!peek) return;
    if (ns.reducedMotion.matches) return setPeek(false);
    SE.attr(board, 'data-peek', 'out');
    peekTimer = setTimeout(() => setPeek(false), PEEK_DROP_MS);
  }

  // The folded line's names (a panel added, removed or moved) and their briefs
  function paintFolded() {
    const html = boardLayout().panels
      .map(({ type }) => {
        const brief = SE.run(() => PANELS[type].brief?.()) || '';
        return `<button type="button" class="se-hs-brief" data-brief="${type}"><b>${SE.esc(PANELS[type].name)}</b>${brief ? `· ${SE.esc(brief)}` : ''}</button>`;
      })
      .join('');
    ns.setHTML(board.querySelector('.se-hs-briefs'), html);
  }

  function boardEl() {
    if (board) return board;
    board = document.createElement('div');
    board.className = 'se-hs-board';
    board.innerHTML =
      '<div class="se-hs-cells"></div>' +
      '<button type="button" class="se-hs-pickbtn se-hs-pages"><span></span></button>' +
      `<button type="button" class="se-hs-pickbtn se-hs-add" title="${SE.esc(t('Add panels'))}" aria-label="${SE.esc(t('Add panels'))}" aria-haspopup="dialog" aria-expanded="false">${ICON_ADD}</button>` +
      `<button type="button" class="se-hs-pickbtn se-hs-hide" title="${SE.esc(t('Hide panels'))}" aria-label="${SE.esc(t('Hide panels'))}">${ICON_FOLD}</button>` +
      `<div class="se-hs-folded"><div class="se-hs-briefs"></div><button type="button" class="se-hs-show">${SE.esc(t('Show panels'))}${ICON_UNFOLD}</button></div>`;
    cellsEl = board.querySelector('.se-hs-cells');
    pager = board.querySelector('.se-hs-pages');
    // One button, folded or open: the menu it opened stays as a panel added opens the board
    const add = board.querySelector('.se-hs-add');
    add.addEventListener('click', () => ns.openPanelsMenu(add));
    // Raised, it keeps the board open instead
    board.querySelector('.se-hs-hide').addEventListener('click', () => setFolded(!peek));
    board.addEventListener('pointerenter', onBoardEnter);
    board.addEventListener('pointerleave', onBoardLeave);
    board.querySelector('.se-hs-folded').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) setFolded(false, b.dataset.brief);
    });
    cellsEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-panel-menu]');
      if (b) openPanelMenu(b, b.closest('.se-hs-cell').dataset.panel);
    });
    cellsEl.addEventListener('mousedown', (e) => ns.dragPanel.start(e, cellsEl, onDropped));
    pager.addEventListener('click', () => {
      pagesMenu?.release(); // the menu leaves its button's presses to it
      goTo((page + 1) % pageCount); // past the last, the first
    });
    pager.addEventListener('contextmenu', openPages);
    pager.addEventListener('wheel', onPagerWheel, { passive: false });
    // Friends and achievements change with nothing on Home changing: a pass every half minute
    // (polled: Steam has no change event Home could hear for them)
    refresh = SE.poll(schedule, 30000, { active: () => board?.isConnected });
    return board;
  }

  // The panels showing, dropped in a new order: put so at once (their transforms are already gone),
  // and in the saved order, the panels not showing keeping their places in it
  function onDropped(types) {
    // The row's open columns stay at its start, whichever panel is first now
    const open = panelOf(cellsEl.children[0].dataset.panel)?.open || 0;
    arrange(types.map((type) => cells.get(type)));
    setPanels(Object.fromEntries(types.map((type, i) => [type, { open: i ? 0 : open }])));
    const next = [...types];
    setPanelOrder(boardLayout().order.map((type) => (types.includes(type) ? next.shift() : type)));
  }

  // The cells showing, in order: one moves or comes in only when it has to
  function arrange(order) {
    order.forEach((cell, i) => {
      if (cellsEl.children[i] !== cell) cellsEl.insertBefore(cell, cellsEl.children[i] || null);
    });
  }

  const boardWidth = () => board?.clientWidth || (live.scope ? live.scope.clientWidth - 16 : 0);

  /*
   * The board's height: its row as tall as the panels showing need (a panel's `ideal`), never past
   * the design height (a panel with a `share` of its own may be). `room` is the most the board may take.
   * The numbers are the stylesheets': the cell's padding (stage-tray.css), the heading
   * (stage-shelves.css); 2 px to spare so rounding never narrows what's in it.
   */
  const CELL_TOP = 16;
  const CELL_BOTTOM = 12;
  const CELL_SIDES = 32;
  // Panel style, Cards (options/home/panels-cards.css): the card's foot and sides, its 6 px in from the
  // cell each side, and the row's 10 px margins
  const cardSizes = () =>
    (SE.settings?.get('panel-style') === 'cards' ? { bottom: 16, sides: 44, margins: 20 } : { bottom: CELL_BOTTOM, sides: CELL_SIDES, margins: 0 });
  const HEAD_H = 40;
  // The design height: 3 x 3 of Steam's wide capsules (460 x 215, 8 px apart) in a third of the board
  const designH = (cellW, sides) => (cellW - sides - 16) * (215 / 460) + 16;

  // The columns and the cells of the page showing
  function showingCells(width) {
    const { cols, pages } = pack(boardLayout(), width);
    return { cols, cells: pages[Math.min(page, pages.length - 1)]?.cells || [] };
  }

  // The most of the room under the header the board takes (the stage keeps at least the rest),
  // unless a panel showing asks for more (its `share`)
  const BOARD_SHARE = 0.32;
  const shareOf = (type) => PANELS[type].share || 0;
  const boardShare = (width) =>
    Math.max(BOARD_SHARE, ...showingCells(width).cells.map(({ type }) => shareOf(type)));

  function boardIdeal(width, room) {
    if (!(width > 0)) return ROW_LEAST;
    const { cols, cells } = showingCells(width);
    const span4 = spanOn(4, cols);
    const { bottom, sides, margins } = cardSizes();
    const rowW = width - margins;
    const around = CELL_TOP + HEAD_H + bottom + 2;
    const most = Math.min(designH((rowW * span4) / cols, sides), room - around);
    const heights = cells.map(({ type, span }) =>
      PANELS[type].ideal?.((rowW * span) / cols - sides, shareOf(type) ? room - around : most, panelOf(type).opts) ?? most);
    return Math.ceil(around + (heights.length ? Math.max(...heights) : most));
  }

  // Its height; raised, how far over the stage it reaches past its line (stage-tray.css)
  function sizeBoard(px, lift = 0) {
    if (!board) return;
    const h = px ? `${px}px` : '';
    if (board.style.height !== h) board.style.height = h;
    SE.cssVar(board, '--se-hs-peek-lift', lift ? `${lift}px` : null);
  }

  // The columns open before the row's first panel, as drawn
  const openOf = (cell) => Number(cell?.dataset.open) || 0;

  // The row showing, as set, for its edges (board-resize.js); null while a cell isn't in it
  function rowSet() {
    const drawn = [...cellsEl.children];
    const types = drawn.map((cell) => cell.dataset.panel);
    const spans = types.map((type) => panelOf(type)?.span);
    if (!types.length || spans.some((span) => !span)) return null;
    const open = openOf(drawn[0]);
    return { types, spans, open, rest: Math.max(0, 12 - open - spans.reduce((sum, span) => sum + span, 0)) };
  }

  const setRow = ({ types, spans, open }) =>
    setPanels(Object.fromEntries(types.map((type, i) => [type, { span: spans[i], open: i ? 0 : open }])));

  // Changes by panel: { type: { span, open } }
  function setPanels(changes) {
    const layout = boardLayout();
    saveLayout({ ...layout, panels: layout.panels.map((p) => ({ ...p, ...changes[p.type] })) });
  }

  function cellFor(type) {
    let cell = cells.get(type);
    if (!cell) {
      cell = document.createElement('section');
      cell.className = 'se-hs-cell';
      cell.dataset.panel = type;
      cell.setAttribute('aria-label', PANELS[type].name);
      cells.set(type, cell);
      const own = PANELS[type].span;
      for (const edge of ['between', 'start', 'end']) ns.panelEdge(cell, edge, { own, row: rowSet, set: setRow });
    }
    return cell;
  }

  // The pages button: the page showing, of how many, and the next one's panels in its tip
  let pageNames = []; // each page's panels
  function paintPager(pages) {
    const hide = !pages || pageCount < 2;
    SE.attr(board, 'data-pages', hide ? null : '');
    if (hide) return;
    pageNames = pages.map((row) => row.cells.map(({ type }) => PANELS[type].name).join(', '));
    const next = t('Next page: {names}', { names: pageNames[(page + 1) % pageCount] });
    SE.setText(pager.firstElementChild, `${page + 1} / ${pageCount}`);
    SE.attr(pager, 'title', next);
    SE.attr(pager, 'aria-label', t('Page {page} of {pages}. {next}', { page: page + 1, pages: pageCount, next }));
  }

  // A right click on it: every page by its panels, the one showing ticked
  let pagesMenu = null;
  function openPages(e) {
    e.preventDefault();
    pagesMenu?.release();
    const r = pager.getBoundingClientRect();
    pagesMenu = SE.layer?.menu?.(
      pageNames.map((label, i) => ({ label, icon: i === page ? '--se-icon-check' : '--se-icon-cards', run: () => goTo(i) })),
      { left: r.left, top: r.bottom + SE.placePop.gap },
      { owner: pager }
    );
  }

  // The wheel over it turns a page, one a notch
  const TURN_MS = 300;
  let turnedAt = 0;
  function onPagerWheel(e) {
    if (e.ctrlKey || !e.deltaY) return;
    e.preventDefault();
    if (e.timeStamp - turnedAt < TURN_MS) return;
    turnedAt = e.timeStamp;
    goTo(page + Math.sign(e.deltaY));
  }

  /**
   * Paint the page showing (writes only). Returns what to fit once measured:
   * [{ entry, grid, fit }], grid being the element whose box the fit needs.
   */
  function paintBoard(width) {
    boardEl();
    const raised = peek && boardLayout().folded;
    const folded = boardLine() && !raised;
    if (!raised) SE.attr(board, 'data-peek', null);
    else if (!board.hasAttribute('data-peek')) SE.attr(board, 'data-peek', '');
    const hide = board.querySelector('.se-hs-hide');
    const hideLabel = raised ? t('Keep panels open') : t('Hide panels');
    if (hide.title !== hideLabel) {
      hide.title = hideLabel;
      hide.setAttribute('aria-label', hideLabel);
      hide.innerHTML = raised ? ICON_UNFOLD : ICON_FOLD;
    }
    SE.attr(board, 'data-folded', folded ? '' : null);
    SE.attr(board, 'data-empty', boardLayout().panels.length ? null : '');
    SE.attr(board, 'data-no-add', boardLayout().add ? null : '');
    if (refocus) {
      refocus = false;
      board.querySelector(folded ? '.se-hs-show' : '.se-hs-hide').focus({ preventScroll: true });
    }
    if (folded) {
      paintPager(null);
      paintFolded();
      ns.placeMenu(); // the last panel turned off in the menu + opened: the button is in the line now
      return [];
    }
    // A panel being dragged: its cells as they are until the drop, which runs a pass
    if (ns.dragPanel.active()) return [];
    const { cols, pages } = pack(boardLayout(), width);
    pageCount = Math.max(1, pages.length);
    if (follow) {
      const at = pages.findIndex((row) => row.cells.some((c) => c.type === follow));
      if (at >= 0) page = at;
      follow = null;
    }
    if (page >= pageCount) page = pageCount - 1;
    SE.cssVar(cellsEl, '--se-hs-cols', String(cols));

    const showing = pages[page]?.cells || [];
    const order = [];
    let at = showing[0]?.open || 0; // the columns taken so far
    showing.forEach(({ type, span, open }, i) => {
      const cell = cellFor(type);
      const column = open ? `${open + 1} / span ${span}` : `span ${span}`;
      SE.attr(cell, 'data-open', open ? String(open) : null);
      if (cell.style.gridColumn !== column) cell.style.gridColumn = column;
      SE.attr(cell, 'data-first', i === 0 ? '' : null);
      // At the board's end, under its Add and Hide panels buttons (stage-tray.css)
      at += span;
      SE.attr(cell, 'data-end', at === cols ? '' : null);
      order.push(cell);
    });
    // Cells leave and come in only when the page changes, in order
    for (const cell of [...cellsEl.children]) {
      if (!order.includes(cell)) cell.remove();
    }
    arrange(order);
    SE.attr(cellsEl, 'data-movable', order.length > 1 ? '' : null);
    // The dividers move on the whole board only: a narrower one scales the widths
    SE.attr(cellsEl, 'data-wide', cols === 12 ? '' : null);
    paintPager(pages);

    const fits = [];
    for (const cell of order) {
      const type = cell.dataset.panel;
      // One panel failing (Steam's data in a shape it didn't expect) leaves the others and the stage drawn
      const job = SE.run(() => PANELS[type].paint(cell, panelOf(type)?.opts || panelOpts(type)));
      if (job) fits.push(job);
    }
    // An open menu follows its button when the board moves it (a panel moved, a new page)
    ns.placeMenu();
    return fits;
  }

  /** teardown(): the board goes; a full teardown (not leaving Home) forgets its cells too. */
  function dropBoard(leaving) {
    clearPeekTimer();
    peek = false;
    document.removeEventListener('pointerdown', onPeekPress, true);
    ns.dragPanel.cancel();
    SE.gameCard?.leave();
    pagesMenu?.release();
    board?.remove();
    if (!leaving) {
      refresh?.disconnect();
      refresh = null;
      cells.clear();
      board = null;
      page = 0;
    }
  }

  /* ---------- A panel's ⋯ menu ---------- */

  let menuType = null;
  let menuButton = null;

  // A setting that is on or off: a row with the menu's mark (data-act: it keeps the focus as it flips)
  const isSwitch = (choices) => choices.length === 2 && ['on', 'off'].every((id) => choices.some((choice) => choice[0] === id));
  const switchRow = (key, name, icon, on) =>
    `<button type="button" class="se-mn-row" data-act="switch-${key}" aria-pressed="${on}"${on ? ' data-on' : ''}>` +
    `<span class="se-mn-icon" style="--se-mn-icon: var(--se-icon-${icon})"></span>` +
    `<span class="se-mn-name">${SE.esc(name)}</span><span class="se-mn-mark"></span></button>`;

  // A setting with a long list (the panel's `lists`: () => its choices, { id, name, icon }): a row
  // showing the one set, opening the picker in the menu's place
  const listRow = (key, name, value) =>
    `<button type="button" class="se-mn-row" data-act="list-${key}">` +
    `<span class="se-mn-icon" style="--se-mn-icon: var(--se-icon-${value?.icon || 'sliders'})"></span>` +
    `<span class="se-mn-name">${SE.esc(name)}</span><span class="se-mn-value">${SE.esc(value?.name || '')}</span>` +
    '<span class="se-mn-chev"></span></button>';

  function openList(key) {
    const type = menuType;
    const button = menuButton;
    const { side, height } = SE.settingsMenu;
    const from = { side: side(), height: height() };
    const choice = () => panelOf(type)?.opts[key];
    ns.closeMenu();
    SE.picker.open(button, {
      ...from,
      title: OPT_LABELS[key],
      single: true,
      current: choice,
      items: () => [{ label: '', rows: PANELS[type].lists[key]() }],
      onChoose: (id) => setPanels({ [type]: { opts: { ...panelOf(type)?.opts, [key]: id } } }),
      back: (at) => openPanelMenu(button, type, at),
    });
  }

  // The body: a row per setting, its icon and name (the panel's `icons`), a segmented control, a
  // mark or a list
  function paintPanelMenu() {
    const p = panelOf(menuType);
    if (!p) return '<span class="se-hs-empty">' + SE.esc(t('This panel isn’t on the board')) + '</span>';
    const { opts, icons, lists } = PANELS[menuType];
    return Object.entries(opts)
      .map(([k, choices]) => {
        if (lists?.[k]) return listRow(k, OPT_LABELS[k], lists[k]().find(({ id }) => id === p.opts[k]));
        const icon = icons?.[k] || 'sliders';
        return isSwitch(choices)
          ? switchRow(k, OPT_LABELS[k], icon, p.opts[k] === 'on')
          : menuSegment(k, OPT_LABELS[k], choices, p.opts[k], icon);
      })
      .join('');
  }

  /*
   * The menu's header control: the panel's width as three pictures of the board's 12 columns
   * (a third, two thirds, all of it filled), the one set lit
   */
  function panelWidthControl() {
    const p = panelOf(menuType);
    if (!p) return '';
    return `<div class="se-seg se-hs-mn-widths" role="group" aria-label="${SE.esc(t('Width'))}">${WIDTHS.map((n) => {
      const on = p.span === n;
      return (
        `<button type="button" data-set="span" data-val="${n}" aria-pressed="${on}"${on ? ' data-on' : ''} ` +
        `title="${SE.esc(t('{n} of 12 columns', { n }))}" aria-label="${SE.esc(t('{n} of 12 columns', { n }))}" style="--se-hs-w: ${(n / 12) * 100}%"></button>`
      );
    }).join('')}</div>`;
  }

  const footRow = (act, icon, name) =>
    `<button type="button" class="se-mn-row" data-act="${act}">` +
    `<span class="se-mn-icon" style="--se-mn-icon: var(--se-icon-${icon})"></span>` +
    `<span class="se-mn-name">${SE.esc(name)}</span></button>`;

  // The panel's own links (its `link()`: { name, icon, run }, or a list; null when it has nowhere to go now)
  const linksOf = (type) => [SE.run(() => PANELS[type].link?.()) || []].flat();

  // The footer's rows: its links, then taking the panel off Home (the Panels menu adds it back)
  function footRows(type) {
    return linksOf(type).map((link, i) => footRow(`link-${i}`, link.icon, link.name)).join('') + footRow('remove', 'eye-off', t('Remove from Home'));
  }

  function onPanelMenuClick(e) {
    // A copy of the layout to change, and the open menu's panel in it
    const layout = boardLayout();
    const panels = layout.panels.map((p) => ({ ...p, opts: { ...p.opts } }));
    const i = panels.findIndex((p) => p.type === menuType);
    if (i < 0) return;
    if (e.target.closest('[data-act="remove"]')) {
      const type = menuType;
      ns.closeMenu();
      setPanelOn(type, false);
      return;
    }
    const linkAt = e.target.closest('[data-act^="link-"]')?.dataset.act.slice('link-'.length);
    if (linkAt) {
      const link = linksOf(menuType)[linkAt];
      ns.closeMenu();
      SE.run(() => link.run());
      return;
    }
    const list = e.target.closest('[data-act^="list-"]')?.dataset.act.slice('list-'.length);
    if (list) {
      openList(list);
      return;
    }
    const flip = e.target.closest('[data-act^="switch-"]')?.dataset.act.slice('switch-'.length);
    if (flip) {
      panels[i].opts[flip] = panels[i].opts[flip] === 'on' ? 'off' : 'on';
      saveLayout({ ...layout, panels });
      ns.repaintMenu();
      return;
    }
    const b = e.target.closest('[data-set]');
    if (!b) return;
    const { set: key, val } = b.dataset;
    if (key === 'span' && WIDTHS.includes(Number(val))) {
      panels[i].span = Number(val);
      follow = menuType;
      saveLayout({ ...layout, panels });
    } else if (PANELS[menuType].opts[key]?.some(([id]) => id === val)) {
      panels[i].opts[key] = val;
      saveLayout({ ...layout, panels });
    }
    ns.repaintMenu();
  }

  /*
   * Adding a panel (in its place in the order, at its own width and default settings, the
   * board moving to the page that shows it) or removing one: the Panels menu's rows
   * (stage-settings.js) and a panel's own Remove from Home.
   */
  function setPanelOn(type, on) {
    const layout = boardLayout();
    const has = layout.panels.some((p) => p.type === type);
    if (!known(type) || has === on) return;
    if (on) {
      follow = type;
      const panels = [...layout.panels, newPanel(type)];
      // Added while folded: opened, or it wouldn't be seen
      const order = fullOrder(layout.order, panels);
      saveLayout({ ...layout, order, panels: inOrder(order, panels), folded: false });
    } else {
      const panels = layout.panels.filter((p) => p.type !== type);
      saveLayout({ ...layout, order: fullOrder(layout.order, panels), panels });
    }
  }

  /** A new order for every panel (the Panels menu, dragged): the board follows it. */
  function setPanelOrder(types) {
    const layout = boardLayout();
    const order = fullOrder(types, layout.panels);
    saveLayout({ ...layout, order, panels: inOrder(order, layout.panels) });
  }

  /** The Home switch's right-click menu: the + shown or not. */
  function openHomeMenu(button) {
    ns.openMenu(button, {
      label: t('Home'),
      title: t('Home'),
      paint: () => switchRow('add', t('Add panels button'), 'plus', boardLayout().add),
      onClick(e) {
        if (!e.target.closest('[data-act="switch-add"]')) return;
        saveLayout({ ...boardLayout(), add: !boardLayout().add });
        ns.repaintMenu();
      },
    });
  }

  function openPanelMenu(button, type, side = null) {
    menuType = type;
    menuButton = button;
    ns.openMenu(button, {
      side,
      label: t('{name} settings', { name: PANELS[type].name }),
      title: PANELS[type].name,
      head: panelWidthControl,
      paint: paintPanelMenu,
      foot: footRows(type),
      onClick: onPanelMenuClick,
    });
  }

  Object.assign(ns, {
    BOARD_PANELS: PANELS,
    FOLD_H,
    ROW_LEAST,
    boardEl,
    boardGone,
    boardLayout,
    boardLine,
    boardIdeal,
    boardPeek,
    boardShare,
    boardWidth,
    dropBoard,
    openHomeMenu,
    panelOf,
    paintBoard,
    setPanelOn,
    setPanelOrder,
    sizeBoard,
  });
})(window.__se);
