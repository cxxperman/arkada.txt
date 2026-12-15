/*
 * Continues client/library/collections/collections.js: a collection's covers in Grid and Wide
 * view. Each cover gets its name and a line under it (Steam's rows grown to make room), its state
 * chip and friends playing in its top corners; Steam's sections sit side by side, each with its
 * count. Wide: each cover the game's header art, two covers and the gap between them across.
 */
((SE) => {
  const P = window.__seCollectionsParts;
  if (!P) return;
  P.grid?.destroy();
  const { C, run, isInstalled, navigate, appOf } = SE;
  const { COPY, el, own, setText, num, lastLine } = P;

  const BOX = C.LibraryItemBox;
  const SUBSCRIPT = C.LibraryItemBoxSubscript;
  const MC = {
    [C.MCGreen]: 'good',
    [C.MCOrange]: 'mixed',
    [C.MCRed]: 'bad',
  };
  const INCOLL = C.InCollection;
  /* A collection page's section grid (Steam's gridClassName for it) */
  const SECTION_GRID = C.YourCollection;
  const SECTION_HEAD = C.AppGridSectionHeader;

  /*
   * Names under a collection's covers. Steam's section grid is virtualized by its rows' height,
   * the child height (render, layout and its spacers all read the instance's fScaledChildHeight),
   * so a label under each cover needs that height grown or rows land off. Each section grid of a
   * collection page gets its own getter, LABEL_H more than its class's, and is marked
   * data-se-grown (its covers' labels show only then); destroy() takes the getters off.
   */
  const LABEL_H = 60; // --se-cc-label-h, collections.css
  const grownGrids = new Set();

  /*
   * The header's filter (P.filter, collections.js): each grown grid's props are read through an
   * accessor that hands back Steam's with only the kept games among its children (a child's React
   * key is "app_list_<appid>"), so render, layout and the spacers count only those. React's own
   * writes of the props go to the setter; destroy() puts Steam's back.
   */
  const realProps = new WeakMap(); // grid → () => Steam's props
  const appidOfChild = (child) => Number(String(child?.key || '').replace('app_list_', ''));

  /*
   * Wide view: the same accessor hands back a header capsule's size (460 × 215) two covers and the
   * gap wide, and its own count across. Steam counts the columns from the cover's width a level up
   * (CSSGrid, out of reach), so the count comes from Steam's own measure (CSSGrid_Measure, the
   * grid's sibling) through a ResizeObserver; half Steam's count until it has reported. Steam
   * spreads a row's spare room into the gaps (space-between, sp.css), up to a wide cover's width:
   * a full row's covers grow to fill it instead. A section with room to spare is sized to its
   * covers (sizeSection), so its covers keep their width (grown, they'd widen it on every pass).
   */
  const HEADER_RATIO = 215 / 460;
  let wide = false;
  const measured = new WeakMap(); // grid → its measure's width
  const measureGrid = new WeakMap(); // measure element → grid
  const gridMeasure = new WeakMap(); // grid → its measure element (let go with the grid)
  const measures = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) {
      const grid = measureGrid.get(target);
      if (!grid || measured.get(grid) === contentRect.width) continue;
      measured.set(grid, contentRect.width);
      if (wide) redraw(grid);
    }
  });

  function wideProps(grid, p) {
    const gap = p.gridColumnGap || 0;
    const scale = p.scaleGridItems || 1;
    const min = 2 * p.childWidth * scale + gap;
    const n = Math.max(1, p.childElements?.length || 0);
    const measure = measured.get(grid);
    const room = measure == null ? null : measure - (p.paddingLeft || 0) - (p.paddingRight || 0);
    const fits = Math.max(1, (room == null ? Math.floor(p.iItemsPerRow / 2) : Math.floor((room + gap) / (min + gap))) || 1);
    const across = Math.min(n, fits);
    const w = room != null && fits < n ? Math.max(min, Math.floor((room - (across - 1) * gap) / across)) : min;
    return {
      ...p,
      childWidth: w / scale,
      childHeight: (w * HEADER_RATIO) / scale,
      iItemsPerRow: across,
    };
  }

  function filterProps(grid) {
    let real = grid.props;
    let view = null;
    let viewKey = '';
    realProps.set(grid, () => real);
    Object.defineProperty(grid, 'props', {
      configurable: true,
      get() {
        const keep = P.filter?.keep;
        if ((!keep && !wide) || !Array.isArray(real?.childElements)) return real;
        const key = `${P.filter?.version}|${wide}|${wide ? measured.get(grid) : ''}`;
        if (view?.real !== real || viewKey !== key) {
          viewKey = key;
          const kept = keep ? { ...real, childElements: real.childElements.filter((c) => keep.has(appidOfChild(c))) } : real;
          view = { real, props: wide ? wideProps(grid, kept) : kept };
        }
        return view.props;
      },
      set(next) {
        real = next;
      },
    });
  }

  // A new filter: every grown grid drawn again with its games
  function refilter() {
    for (const grid of grownGrids) {
      redraw(grid);
    }
  }

  // The grid's class instance, a few components above its element (Steam's Focusable wraps it twice)
  const gridOf = (el) =>
    SE.fromProps(el, 40, (_, f) =>
      f.stateNode?.m_elGrid && typeof f.stateNode.ComputeLayout === 'function' ? f.stateNode : null
    );

  // Its grid drawn again, when Steam has one
  function redraw(grid) {
    const g = run(() => grid.m_elGrid.current);
    if (g) relayout(grid, g);
  }

  // Drawn again at its row height, then laid out once that has landed
  function relayout(grid, el) {
    run(() => grid.forceUpdate());
    SE.afterLayout(el, () => run(() => grid.ComputeLayout()));
  }

  function growGrid(el) {
    const grid = gridOf(el);
    if (!grid) return;
    if (!grownGrids.has(grid)) {
      const measure = run(() => grid.m_elGrid.current.previousElementSibling);
      if (measure?.classList.contains('CSSGrid_Measure')) {
        measureGrid.set(measure, grid);
        gridMeasure.set(grid, measure);
        measures.observe(measure);
      }
      const base = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(grid), 'fScaledChildHeight')?.get;
      if (!base) return;
      Object.defineProperty(grid, 'fScaledChildHeight', {
        configurable: true,
        get: () => base.call(grid) + LABEL_H,
      });
      filterProps(grid);
      grownGrids.add(grid);
      relayout(grid, el);
    }
    SE.mark(el, 'data-se-grown');
    sizeSection(el, grid);
  }

  /*
   * Sections side by side: each of Steam's sections (header, grid, footer; its own grid, which
   * counts its columns from its width) is as wide as its covers, and the list flows them in rows.
   * A section's element has no class of its own: it's the grid's ancestor that starts with a
   * section header.
   */
  const sectionOf = (el) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      if (n.firstElementChild?.classList.contains(SECTION_HEAD)) return n;
    }
    return null;
  };

  function sizeSection(el, grid) {
    const section = sectionOf(el);
    const list = section?.parentElement;
    if (!list) return;
    const p = grid.props;
    const n = p.childElements?.length || 0;
    const w = n * grid.fScaledChildWidth + Math.max(0, n - 1) * p.gridColumnGap + p.paddingLeft + p.paddingRight;
    SE.mark(list, 'data-se-sections');
    SE.mark(section, 'data-se-section');
    // A section the filter leaves empty goes (collections.css)
    SE.attr(section, 'data-se-empty', n ? null : '');
    // How many games the section holds, beside its name: on the name itself, for CSS attr()
    const name = section.firstElementChild.firstElementChild;
    if (name) SE.mark(name, 'data-se-count', String(n));
    // 2 px over: Steam's column count floors (width + gap) / (cover + gap), so an exact width can drop one
    SE.cssVar(section, '--se-section-w', `${Math.ceil(w) + 2}px`);
  }

  // Every section grid of the page grown; grids Steam has dropped are forgotten
  function growRows(page) {
    for (const grid of grownGrids) {
      if (run(() => grid.m_elGrid.current?.isConnected)) continue;
      grownGrids.delete(grid);
      const measure = gridMeasure.get(grid);
      if (measure) measures.unobserve(measure);
    }
    // A class map without the key (a JS-only dev reload keeps the old one) finds nothing
    if (!SECTION_GRID) return;
    for (const el of page.querySelectorAll(`.${SECTION_GRID}`)) growGrid(el);
  }

  function onLabelClick(e) {
    e.stopPropagation();
    navigate(`/library/app/${e.currentTarget.dataset.app}`);
  }

  // The name is a link to the game's page by keyboard too (Tab reaches it after its cover)
  function onLabelKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onLabelClick(e);
  }

  /*
   * A cover's name and line under it: the sort's value in the theme's words (SE.sortLabel: hours,
   * achievements, size, review), else Steam's note for the sort in force, else when it was last
   * played and for how long
   */
  function coverLabel(box, app, sort, drives) {
    const root = box.parentElement;
    const label = own(root, 'se-cc-label', () => {
      const l = el('div', 'se-cc-label');
      l.append(el('div', 'se-cc-name'), el('div', 'se-cc-meta'));
      l.tabIndex = 0;
      l.setAttribute('role', 'link');
      l.addEventListener('click', onLabelClick);
      l.addEventListener('keydown', onLabelKey);
      return l;
    });
    SE.mark(label, 'data-app', String(app.appid));
    SE.mark(label, 'aria-label', app.display_name || '');
    setText(label.firstChild, app.display_name || '');
    const note = root.querySelector(`.${SUBSCRIPT}`);
    const written = SE.sortLabel?.of(sort, app, note, { drives });
    const meta = label.lastChild;
    setText(meta, written?.text || note?.textContent.trim() || lastLine(app) || COPY.never);
    SE.attr(meta, 'data-tone', written?.tone || null);
    // Achievements: a progress line beside the figure, as far along as it says
    SE.attr(meta, 'data-fill', written?.fill ? (written.fill === '100%' ? 'done' : '') : null);
    SE.cssVar(meta, '--se-cc-fill', written?.fill || null);
    const mc = !written && note && [...note.classList].map((c) => MC[c]).find(Boolean);
    SE.attr(meta, 'data-mc', mc || null);
  }

  /*
   * A wide cover's art: the game's header capsule over Steam's vertical one (hidden under it,
   * data-se-wide, collections.css); a game without one keeps its vertical cover. One whose copies
   * all failed isn't tried again on the next pass (each try hid its cover until it failed: the
   * cover blinked) until Steam has the game's details, whose list may hold the header the bare
   * names missed (SE.whenArtDetails).
   */
  const noHeader = new Set(); // appids
  const headerWaits = new Map(); // appid → its wait
  function wideArt(box, app) {
    let img = box.querySelector(':scope > .se-cc-wide');
    if (img && img.dataset.app !== String(app.appid)) {
      img.remove();
      img = null;
    }
    if (img || noHeader.has(app.appid)) return;
    // A wide cover is wider than the 1x header (460 px) on a scaled screen: the 2x one there
    const urls = SE.headerURLs(app.appid, null, { prefer2x: window.devicePixelRatio > 1 });
    img = SE.art.img(urls, 'se-cc-wide', () => {
      img.remove();
      box.removeAttribute('data-se-wide');
      noHeader.add(app.appid);
      if (headerWaits.has(app.appid)) return;
      headerWaits.set(app.appid, SE.whenArtDetails(app.appid, () => {
        headerWaits.delete(app.appid);
        noHeader.delete(app.appid);
        P.schedule?.();
      }));
    }, { lazy: true });
    img.dataset.app = String(app.appid);
    box.prepend(img);
    SE.mark(box, 'data-se-wide');
  }

  function dropWideArt(root) {
    root.querySelectorAll('.se-cc-wide').forEach((e) => e.remove());
    root.querySelectorAll('[data-se-wide]').forEach((e) => e.removeAttribute('data-se-wide'));
  }

  function decorate(page, games, sort, wideView) {
    if (wide !== !!wideView) {
      wide = !!wideView;
      if (!wide) dropWideArt(page);
      refilter();
    }
    const drives = sort === SE.sortLabel?.SORT.size ? SE.sortLabel.drives(games.map((g) => g.app)) : 0;
    const friendsOf = new Map(games.map((g) => [g.app.appid, g.friends]));
    // The minority gets the chip: "Installed" when fewer than half are, else "Not installed"
    const markInstalled = games.filter((g) => isInstalled(g.app)).length * 2 < games.length;
    // Filtered to installed or not installed (the header's chips): every cover would say the same
    const stateShown = P.filter?.key !== 'installed' && P.filter?.key !== 'notInstalled';
    growRows(page);
    for (const box of page.querySelectorAll(`.${BOX}.${INCOLL}`)) {
      const app = appOf(box);
      if (!app) continue;
      if (box.closest('[data-se-grown]')) {
        coverLabel(box, app, sort, drives);
        if (wide) wideArt(box, app);
      }

      const inst = isInstalled(app);
      const fr = friendsOf.get(app.appid) || 0;
      const badges = own(box, 'se-cc-badges', () => el('div', 'se-cc-badges'));
      const key = `${inst}|${markInstalled}|${stateShown}`;
      if (badges.dataset.key !== key) {
        badges.dataset.key = key;
        badges.textContent = '';
        if (stateShown && markInstalled && inst) {
          badges.appendChild(el('span', 'se-cc-chip', COPY.installed));
        } else if (stateShown && !markInstalled && !inst) {
          badges.appendChild(el('span', 'se-cc-chip', COPY.notInstalled));
        }
      }

      // Friends playing in the other top corner, clear of the state chip
      const friends = own(box, 'se-cc-friends', () => el('div', 'se-cc-friends'));
      if (friends.dataset.key !== String(fr)) {
        friends.dataset.key = String(fr);
        friends.textContent = '';
        if (fr) {
          const d = el('span', 'se-friends-pill');
          d.append(el('i'), el('b', '', num(fr)));
          // The theme's tip, below (rail buttons under the title bar open theirs to the side)
          d.setAttribute('data-se-tip', COPY.friendsSub(fr));
          d.setAttribute('data-se-tip-dir', 'bottom');
          friends.appendChild(d);
        }
      }
    }
  }

  P.grid = {
    decorate,
    refilter,
    // The part's marks and state; it stays registered (the base's destroy() runs this)
    reset() {
      for (const grid of grownGrids) {
        delete grid.fScaledChildHeight;
        const real = realProps.get(grid)?.();
        delete grid.props;
        if (real) grid.props = real;
        redraw(grid);
      }
      grownGrids.clear();
      wide = false;
      measures.disconnect();
      dropWideArt(document);
      headerWaits.forEach((wait) => wait.cancel());
      headerWaits.clear();
      noHeader.clear();
      // data-se-empty and data-se-count are other features' names too: only the sections' own
      for (const section of document.querySelectorAll('[data-se-section]')) {
        SE.cssVar(section, '--se-section-w', null);
        SE.unmark(section, 'data-se-empty');
        SE.unmark(section.firstElementChild?.firstElementChild, 'data-se-count');
      }
      document.querySelectorAll('.se-cc-label, .se-cc-badges, .se-cc-friends').forEach((e) => e.remove());
      for (const a of ['data-se-grown', 'data-se-sections', 'data-se-section']) {
        document.querySelectorAll(`[${a}]`).forEach((e) => e.removeAttribute(a));
      }
    },
    // Before this file runs again: reset, and the old part let go
    destroy() {
      P.grid.reset();
      delete P.grid;
    },
  };
})(window.__se);
