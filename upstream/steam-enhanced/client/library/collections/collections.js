/*
 * Individual Collection and All Collections views: the base, with its parts listed right after
 * it (client/loader.js), sharing window.__seCollectionsParts:
 *   collections-grid.js   a collection's covers: names under them, chips, rows, sections
 *   collections-preview.js  the hero header previewing the cover under the pointer
 *   collections-art.js    the hero header's artwork from the collection's games
 *   collections-list.js   List view's table (a collection's games, Your collections' rows)
 *   collections-all.js    Your collections: header, tiles' totals, filter, sort, New collection
 * This file: the shared helpers, a collection's hero header (the installed game played last,
 * else the most played; its hero art; the totals as chips; rename on the name), the view switch
 * (Grid, Wide for a collection's covers, List), and the update loop that calls the parts. Parts read the base's stateful helpers
 * (schedule, getView, forcedView, viewSwitch) off the shared object when they run.
 */
((SE) => {
  const { C, run, isInstalled, navigate, findDown, coverURLs } = SE;
  /* A grid's games are re-read at most this often (friends playing, install state) */
  const GAMES_TTL = 3500;
  window.__seCollections?.destroy();
  // Kept across a re-run of this file: the parts register on it once, as they load
  const P = (window.__seCollectionsParts ||= {});

  const PAGE = C.OuterContainer_Container;
  const HEADER = C.OuterContainer_Header;
  const GRIDCTL = C.GridWithControls;
  const ALL = C.ScrollContainer;
  /* A collection page's name and Steam's rename pencil beside it */
  const NAME = C.CollectionName;
  const PENCIL = C.EditButton;
  const CLOSE = C.Close;
  /* Past this many letters a name takes the smaller size and two lines */
  const LONG_NAME = 26;

  const COPY = {
    collections: 'Collections',
    rename: 'Rename',
    dynamic: 'Dynamic collection',
    library: 'Library',
    games: 'Games',
    installed: 'Installed',
    hours: 'Hours',
    name: 'Name',
    lastPlayed: 'Last played',
    size: 'Size',
    coll: 'Collection',
    play: 'Play',
    install: 'Install',
    open: 'Open',
    newColl: 'New collection',
    filter: 'Filter',
    notInstalled: 'Not installed',
    friendsSub: (n) => `${n} friend${n === 1 ? '' : 's'} playing`,
    gamesSub: (n) => `${num(n)} game${n === 1 ? '' : 's'}`,
    installedSub: (n) => `${num(n)} installed`,
    all: 'All',
    nameTaken: (name) => `“${name}” is another collection's name: saving replaces that collection`,
    lastPlayedOn: (day) => `last played ${/^(Today|Yesterday)$/.test(day) ? day.toLowerCase() : day}`,
    played: (mins) => (mins < 60 ? `${mins} min played` : `${num(Math.round(mins / 60))} h played`),
    friendsPlaying: 'Friends playing',
    never: 'Not played',
    az: 'A–Z',
    bySize: 'Size',
    recent: 'Recent',
    grid: 'Grid',
    wide: 'Wide',
    list: 'List',
    none: 'Nothing here yet',
    min: 'min',
    sAch: 'Achievements',
    sRelease: 'Released',
    sAdded: 'Added',
    sMeta: 'Metacritic',
    sFriends: 'Friends',
    sReview: 'Review',
  };

  const collectionStore = () => SE.global('collectionStore');

  /*
   * The grid's games, read from its props. Reading every game (its friends playing, its
   * achievements: Steam's calls) is the cost, so the games are cached per page by the grid's
   * shape (order, games and sections; Steam hands the grid a new childSections array on every
   * redraw, a big list's scroll included) and refreshed after GAMES_TTL for the live values.
   */
  const gamesCache = new WeakMap(); // page → its grid's games
  const gridShape = (p) => {
    const parts = [p.eSortBy];
    for (const sec of p.childSections) {
      parts.push(sec.subSectionName || '');
      for (const c of sec.children || []) if (c?.m_overview) parts.push(c.m_overview.appid);
    }
    return parts.join(',');
  };

  function gridGames(page) {
    const ctl = page.querySelector(`.${GRIDCTL}`);
    if (!ctl) return null;
    const p = findDown(ctl, (q) => Array.isArray(q.childSections), 4000);
    if (p) {
      const shape = gridShape(p);
      const cached = gamesCache.get(page);
      if (cached?.shape === shape && performance.now() - cached.at < GAMES_TTL) return cached;
      const grid = {
        shape,
        at: performance.now(),
        sort: p.eSortBy,
        games: p.childSections.flatMap((sec) =>
          (sec.children || [])
            .filter((c) => c?.m_overview)
            .map((c) => ({
              app: c.m_overview,
              section: sec.subSectionName || '',
              friends: run(() => c.GetFriendsPlaying()) || 0,
              ach: run(() => c.GetAchievementPercentage()),
            }))
        ),
      };
      grid.sig = signature(grid.sort, grid.games);
      gamesCache.set(page, grid);
      return grid;
    }
    const up = SE.fromProps(ctl, 12, (q) => (Array.isArray(q.appOverviews) ? q.appOverviews : null));
    return up ? { sort: 0, games: up.map((app) => ({ app, friends: 0, section: '' })) } : null;
  }

  const signature = (sort, games) =>
    `${sort}|` +
    games
      .map(
        (g) =>
          `${g.app.appid}:${g.section}:${isInstalled(g.app) ? 1 : 0}:${g.app.minutes_playtime_forever || 0}:${g.app.rt_last_time_played || 0}:${g.friends}:${g.ach}`
      )
      .join(',');

  function collectionOf(page) {
    const id = SE.fromProps(page, 12, (q) => (typeof q.strCollectionId === 'string' ? q.strCollectionId : null));
    const store = id && collectionStore();
    return { id, coll: store ? run(() => store.GetCollection(id)) : null };
  }

  // A cover working through its copies, local first (core/runtime-art.js SE.art)
  const coverImg = (app, cls) => SE.art.img(coverURLs(app), cls, null, { lazy: true });

  const { appOf } = SE;

  const mostPlayed = (apps, n) =>
    apps
      .slice()
      .sort((a, b) => (b.minutes_playtime_forever || 0) - (a.minutes_playtime_forever || 0))
      .slice(0, n);

  const num = (n) => Number(n || 0).toLocaleString();
  const hoursOf = (app) => Math.round((app.minutes_playtime_forever || 0) / 60);

  function hoursText(app) {
    const m = app.minutes_playtime_forever || 0;
    if (m === 0) return '—';
    if (m < 60) return `${m} ${COPY.min}`;
    return `${num(hoursOf(app))} h`;
  }

  function dateText(t) {
    return SE.day(t) || '—';
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function setText(e, t) {
    SE.setText(e, t);
  }

  function own(parent, cls, make, before) {
    let e = parent.querySelector(`:scope > .${cls}`);
    if (!e) {
      e = make();
      if (before) parent.insertBefore(e, before);
      else parent.appendChild(e);
    }
    return e;
  }

  const viewKey = (kind) => `se-view-${kind}`;
  /* A view switch's choices, by kind: Wide (header art, collections-grid.js) only on a collection */
  const VIEWS = { collection: ['grid', 'wide', 'list'], collections: ['grid', 'list'] };
  /* View forced for a moment (New collection needs the grid's tile), by kind */
  const forcedView = new Map();

  function getView(kind) {
    if (forcedView.has(kind)) return forcedView.get(kind);
    try {
      const v = localStorage.getItem(viewKey(kind));
      return VIEWS[kind].includes(v) ? v : 'grid';
    } catch {
      return 'grid';
    }
  }

  function setView(kind, v) {
    try {
      localStorage.setItem(viewKey(kind), v);
    } catch { /* storage refused (full or blocked): kept in memory only */ }
    schedule();
  }

  const ICONS = {
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor" fill-opacity=".32"/><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    grid: '<g fill="currentColor" fill-opacity=".32" stroke="none"><rect x="4" y="4" width="7" height="7" rx="1.5"/></g><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    wide: '<g fill="currentColor" fill-opacity=".32" stroke="none"><rect x="4" y="5" width="16" height="6" rx="1.5"/></g><rect x="4" y="5" width="16" height="6" rx="1.5"/><rect x="4" y="13" width="16" height="6" rx="1.5"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
    dl: '<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".32" stroke="none"/><circle cx="12" cy="12" r="9"/><path d="M12 7v7M8.5 11l3.5 3.5 3.5-3.5"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
  };

  const icon = (name, size = 16) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

  function onBack(e) {
    e.stopPropagation();
    navigate('/library/collections');
  }

  // A collection's eyebrow is the way back, "‹ Collections" (Steam's button beside the name says Dynamic)
  function backLink(header) {
    const b = own(header, 'se-cb-eyebrow', () => {
      const btn = el('button', 'se-cb-eyebrow se-cb-back');
      btn.type = 'button';
      btn.innerHTML = `${icon('back', 12)}<span></span>`;
      btn.addEventListener('click', onBack);
      return btn;
    });
    setText(b.lastChild, COPY.collections);
  }

  /*
   * The name renames the collection, in place of Steam's pencil (hidden, collections.css): a click,
   * or Enter or Space once focused, clicks the pencil. Steam's own (Favorites) has none.
   */
  const pencilOf = (name) => name.parentElement?.querySelector(`.${PENCIL}`) || null;

  // The field Steam draws in the name's place takes no focus from a click on the name: given it
  // once it's there (a few frames at most), the caret at the end
  let fieldFrame = 0;

  function focusField(header, tries = 10) {
    cancelAnimationFrame(fieldFrame);
    fieldFrame = requestAnimationFrame(() => {
      fieldFrame = 0;
      const field = header.querySelector(`input.${NAME}`);
      if (field) {
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
        renameHint(field);
      } else if (tries > 1) focusField(header, tries - 1);
    });
  }

  function rename(name) {
    const pencil = pencilOf(name);
    const header = name.closest('[data-se-cbanner]');
    if (!pencil || !header) return false;
    pencil.click();
    focusField(header);
    return true;
  }

  function onNameClick(e) {
    const name = e.target.closest?.(`[data-se-cbanner="collection"] .${NAME}:not(input)`);
    if (name) rename(name);
  }

  function onNameKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const name = e.target.closest?.(`[data-se-cbanner="collection"] .${NAME}[tabindex]`);
    if (name && rename(name)) e.preventDefault();
  }

  /*
   * The rename field: Enter saves, Esc cancels, the field's only controls (its close button is
   * hidden, collections.css). Steam's own keys don't reach the field here, so the theme's run first
   * (capture): Enter blurs it (Steam saves on blur), Esc presses Steam's close (a mousedown: it
   * puts the old name back and closes). Steam saves an empty name as it is: an empty field (or
   * only spaces) cancels on Enter and on a click away instead.
   */
  const renameField = (e) => e.target.closest?.(`[data-se-cbanner="collection"] input.${NAME}`) || null;

  function cancelRename(field) {
    const close = field.closest('[data-se-cbanner]')?.querySelector(`.${CLOSE}`);
    close?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  }

  function onRenameKey(e) {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    const field = renameField(e);
    if (!field) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Enter' && field.value.trim()) field.blur();
    else cancelRename(field);
  }

  // Steam saves on blur (React's focusout, past this capture listener): an empty name is put back first
  function onRenameBlur(e) {
    const field = renameField(e);
    if (field && !field.value.trim()) cancelRename(field);
  }

  /*
   * Under the rename field while typing: a warning when another collection has the name (Steam's
   * save then asks to replace that one, and replaces it on OK) and, near the field's limit, how
   * many letters of it are used ("28/32"). Gone with the field (collectionHeader).
   */
  const NEAR_LIMIT = 6;

  function renameHint(field) {
    const header = field.closest('[data-se-cbanner="collection"]');
    if (!header) return;
    const name = field.value.trim();
    const { id } = collectionOf(header.closest(`.${PAGE}`));
    const taken = !!name && (run(() => collectionStore().GetUserCollectionsByName(name)) || []).some((c) => c.id !== id);
    const max = field.maxLength > 0 ? field.maxLength : 0;
    const count = max && field.value.length >= max - NEAR_LIMIT ? `${field.value.length}/${max}` : '';
    const hint = own(header, 'se-cb-rename-hint', () => {
      const h = el('div', 'se-cb-rename-hint');
      h.setAttribute('aria-live', 'polite');
      h.append(el('span', 'se-cb-taken'), el('span', 'se-cb-count-left'));
      return h;
    });
    setText(hint.firstChild, taken ? COPY.nameTaken(name) : '');
    setText(hint.lastChild, count);
  }

  function onRenameInput(e) {
    const field = renameField(e);
    if (field) renameHint(field);
  }

  // The name as a button while it can rename: in the tab order, read out as Rename
  function nameButton(header) {
    const name = header.querySelector(`.${NAME}:not(input)`);
    if (!name) return;
    const can = !!pencilOf(name);
    SE.attr(name, 'tabindex', can ? '0' : null);
    SE.attr(name, 'role', can ? 'button' : null);
    SE.attr(name, 'aria-label', can ? `${COPY.rename} ${name.textContent.trim()}` : null);
  }

  // The hero's art: the lead game's hero; its cover, blurred, when no hero copy loads
  function heroArt(header, app) {
    const art = own(header, 'se-cb-art', () => el('div', 'se-cb-art'), header.firstChild);
    const key = String(app?.appid || '');
    if (art.dataset.key === key) return;
    art.dataset.key = key;
    art.textContent = '';
    if (!app) return;
    const blurred = () => {
      if (art.dataset.key === key) art.prepend(coverImg(app, 'se-cb-blur'));
    };
    art.appendChild(SE.art.img(SE.heroURLs(app.appid), 'se-cb-hero', blurred));
  }

  /*
   * The page's filter chips: All, Installed, Not installed, Friends playing, Not played, each
   * with its count (none for an empty one but All). One is on at a time; the grid and the list
   * show only its games (P.filter: the kept app ids, read by collections-grid.js and
   * collections-list.js). It goes back to All on another collection.
   */
  const FILTERS = [
    ['all', () => COPY.all, () => true],
    ['installed', () => COPY.installed, (g) => isInstalled(g.app)],
    ['notInstalled', () => COPY.notInstalled, (g) => !isInstalled(g.app)],
    ['friends', () => COPY.friendsPlaying, (g) => g.friends > 0],
    ['never', () => COPY.never, (g) => !g.app.minutes_playtime_forever],
  ];
  const filterState = { coll: null, key: 'all' };
  P.filter = { key: 'all', keep: null, version: 0 };

  function onFilterClick(e) {
    const chip = e.target.closest('.se-cb-chip');
    if (!chip || chip.getAttribute('aria-pressed') === 'true') return;
    e.stopPropagation();
    filterState.key = chip.dataset.filter;
    schedule();
  }

  // The chosen filter's games as P.filter; the grid redrawn when they change
  function applyFilter(games) {
    const test = FILTERS.find(([key]) => key === filterState.key)?.[2];
    const keep = filterState.key === 'all' || !test ? null : new Set(games.filter(test).map((g) => g.app.appid));
    const sig = keep ? `${filterState.key}:${[...keep].join(',')}` : 'all';
    if (P.filter.sig === sig) return;
    P.filter = { key: filterState.key, keep, sig, version: P.filter.version + 1 };
    P.grid?.refilter();
  }

  function filterChips(header, collId, games) {
    if (filterState.coll !== collId) {
      filterState.coll = collId;
      filterState.key = 'all';
    }
    // An empty collection has nothing to filter: no chips (Steam's message says so)
    if (!games.length) {
      header.querySelector(':scope > .se-cb-chips')?.remove();
      applyFilter(games);
      return;
    }
    const counts = FILTERS.map(([key, label, test]) => [key, label(), games.filter(test).length]);
    if (!counts.find(([key, , n]) => key === filterState.key && n)) filterState.key = 'all';
    applyFilter(games);

    const box = own(header, 'se-cb-chips', () => {
      const b = el('div', 'se-cb-chips');
      b.setAttribute('role', 'group');
      b.addEventListener('click', onFilterClick);
      return b;
    });
    const shown = counts.filter(([key, , n]) => key === 'all' || n);
    const key = JSON.stringify([shown, filterState.key]);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.textContent = '';
    for (const [k, label, n] of shown) {
      const chip = el('button', 'se-cb-chip');
      chip.type = 'button';
      chip.dataset.filter = k;
      chip.setAttribute('aria-pressed', String(k === filterState.key));
      chip.append(el('span', '', label), el('b', '', num(n)));
      box.appendChild(chip);
    }
  }

  // When the lead game was last played and for how long ("Yesterday · 493 h"); '' for neither
  const lastLine = (app) =>
    [SE.day(app.rt_last_time_played, { recent: true }), app.minutes_playtime_forever ? hoursText(app) : '']
      .filter(Boolean)
      .join(' · ');

  // The hero's game: the installed game played last, else the most played
  function leadGame(apps) {
    let last = null;
    for (const a of apps) {
      if (isInstalled(a) && (!last || (a.rt_last_time_played || 0) > (last.rt_last_time_played || 0))) last = a;
    }
    return last || mostPlayed(apps, 1)[0] || null;
  }

  // Under the name: "12 games · 593 h played · last played yesterday" (each part only when there is one)
  function summary(header, games) {
    let mins = 0;
    let last = 0;
    for (const { app } of games) {
      mins += app.minutes_playtime_forever || 0;
      last = Math.max(last, app.rt_last_time_played || 0);
    }
    const parts = [COPY.gamesSub(games.length)];
    if (mins) parts.push(COPY.played(mins));
    if (last) parts.push(COPY.lastPlayedOn(SE.day(last, { recent: true })));
    setText(own(header, 'se-cb-summary', () => el('div', 'se-cb-summary')), parts.join(' · '));
  }

  function collectionHeader(header, { name, collId, games, lead }) {
    SE.mark(header, 'data-se-cbanner', 'collection');
    heroArt(header, lead);
    backLink(header);
    nameButton(header);
    if (!header.querySelector(`input.${NAME}`)) header.querySelector(':scope > .se-cb-rename-hint')?.remove();
    SE.attr(header, 'data-se-long', name.length > LONG_NAME ? '' : null);
    summary(header, games);
    filterChips(header, collId, games);
    return own(header, 'se-cb-ctrl', () => el('div', 'se-cb-ctrl'));
  }

  function viewSwitch(ctrl, kind) {
    const seg = own(ctrl, 'se-cb-view', () => {
      const s = el('div', 'se-seg se-cb-view');
      s.setAttribute('role', 'radiogroup');
      for (const v of VIEWS[kind]) {
        const b = el('button');
        b.type = 'button';
        b.dataset.view = v;
        b.innerHTML = icon(v);
        b.setAttribute('role', 'radio');
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          setView(kind, v);
        });
        s.appendChild(b);
      }
      return s;
    });

    const now = getView(kind);
    for (const b of seg.children) {
      SE.mark(b, 'aria-checked', String(b.dataset.view === now));
      SE.mark(b, 'title', COPY[b.dataset.view]);
      SE.mark(b, 'aria-label', COPY[b.dataset.view]);
    }
    return seg;
  }

  /*
   * The boxes Steam puts between the header and the grid (a dynamic collection's filter row and
   * editor): the sticky header options lift the sort bar past their height
   * (options/library/collection-header-*.css). Not the page's height: a big List view's rows
   * resize it all through a scroll.
   */
  const boxesBelow = (page) => {
    const boxes = [];
    for (let el = page.querySelector(`:scope > .${HEADER}`)?.nextElementSibling; el && !el.classList.contains(GRIDCTL); el = el.nextElementSibling) {
      boxes.push(el);
    }
    return boxes;
  };
  const belowBoxes = new WeakSet();
  const belowKeys = new WeakMap(); // page → its boxes when last looked at
  const belowWaits = new Set(); // SE.afterLayout handles, cancelled by destroy()

  // Reads all, then one write; only after layout (a ResizeObserver's callback, SE.afterLayout)
  function measureBelow(page) {
    let below = 0;
    for (const el of boxesBelow(page)) {
      const { marginTop, marginBottom } = getComputedStyle(el);
      below += el.offsetHeight + (parseFloat(marginTop) || 0) + (parseFloat(marginBottom) || 0);
    }
    SE.cssVar(page, '--se-cb-below', below ? `${below}px` : null);
  }

  // A box added or gone resizes nothing it observes: measured once after the next layout then
  function watchBelow(page) {
    const boxes = boxesBelow(page);
    for (const box of boxes) {
      belowBoxes.add(box);
      observeCtrlWidth(box);
    }
    const key = boxes.length ? boxes : null;
    const last = belowKeys.get(page);
    if (last?.length === key?.length && (!key || key.every((b, i) => b === last[i]))) return;
    belowKeys.set(page, key);
    const wait = SE.afterLayout(page, () => {
      belowWaits.delete(wait);
      measureBelow(page);
    });
    belowWaits.add(wait);
  }

  /* The theme's controls width, for Steam's sort bar beside it; measured after layout, never in update() */
  const ctrlWidths = new ResizeObserver((entries) => {
    const pages = new Set();
    for (const { target, contentRect } of entries) {
      const page = target.closest(`.${PAGE}`);
      if (belowBoxes.has(target)) pages.add(page);
      else SE.cssVar(page, '--se-cb-ctrl-w', `${Math.round(contentRect.width)}px`);
    }
    for (const page of pages) if (page) measureBelow(page);
  });
  const observedCtrls = new Set();

  function observeCtrlWidth(ctrl) {
    if (observedCtrls.has(ctrl)) return;
    for (const old of observedCtrls) {
      if (!old.isConnected) {
        ctrlWidths.unobserve(old);
        observedCtrls.delete(old);
      }
    }
    observedCtrls.add(ctrl);
    ctrlWidths.observe(ctrl);
  }

  function updateCollection(page) {
    const header = page.querySelector(`:scope > .${HEADER}`);
    if (!header) return;
    const { id, coll } = collectionOf(page);
    const grid = gridGames(page);
    const games = grid?.games || (coll?.visibleApps || []).map((app) => ({ app, friends: 0, section: '' }));
    const sort = grid?.sort || 0;
    awaitSort(sort);
    const apps = games.map((g) => g.app);
    const view = getView('collection');

    SE.mark(page, 'data-se-cpage', 'collection');
    SE.mark(page, 'data-se-view', view);

    const ctrl = collectionHeader(header, {
      name: coll?.displayName || '',
      collId: id,
      games,
      lead: leadGame(apps),
    });
    viewSwitch(ctrl, 'collection');
    observeCtrlWidth(ctrl);
    watchBelow(page);
    P.art?.start(page, games);

    /* The cards are hidden in List view */
    if (view !== 'list') {
      P.grid?.decorate(page, games, sort, view === 'wide');
      P.preview?.start(page, games);
    }

    const keep = P.filter.keep;
    const shown = keep ? games.filter((g) => keep.has(g.app.appid)) : games;
    const sig = `${P.filter.sig}|${grid?.sig || signature(sort, games)}`;
    P.list?.collection(page, page.querySelector(`.${GRIDCTL}`), view, shown, sort, sig);
  }

  let frame = 0;
  let watcher = null;

  function update() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    try {
      for (const page of document.querySelectorAll(`.${PAGE}`)) updateCollection(page);
      for (const scroll of document.querySelectorAll(`.${ALL}`)) P.all?.update(scroll);
    } catch (e) {
      console.warn('[Steam Enhanced] collections', e);
    }
    watcher?.takeRecords();
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  /*
   * A new order (the sort picker, List view's headings; client/library/sort-segments.js): List
   * view hides the grid Steam redraws, so nothing in the page changes. Read again now and after
   * Steam's next layout; an order Steam takes a while to apply (Release Date, seconds) is looked
   * for every SORT_RETRY_MS until the grid holds it, for SORT_WAIT_MS at most (Steam sends no
   * event when it lands).
   */
  const SORT_RETRY_MS = 100;
  const SORT_WAIT_MS = 3000;
  let sortLayout = null;
  let sortRetry = 0;
  let wantedSort = null; // { sort, until }: the order asked for, until the grid holds it
  function onSortChange(e) {
    const sort = e.detail?.sort;
    wantedSort = sort ? { sort, until: performance.now() + SORT_WAIT_MS } : null;
    schedule();
    sortLayout?.cancel();
    sortLayout = SE.afterLayout(document.documentElement, schedule);
  }

  function awaitSort(sort) {
    if (!wantedSort) return;
    clearTimeout(sortRetry);
    if (sort === wantedSort.sort || performance.now() > wantedSort.until) wantedSort = null;
    else sortRetry = setTimeout(schedule, SORT_RETRY_MS);
  }

  /* Core batches to a frame; throttled, as a collection grid re-renders often */
  document.addEventListener('click', onNameClick);
  document.addEventListener('keydown', onNameKey);
  document.addEventListener('keydown', onRenameKey, true);
  document.addEventListener('focusout', onRenameBlur, true);
  document.addEventListener('input', onRenameInput, true);
  document.addEventListener('se-sort-change', onSortChange);
  // The List view's own rows (built in chunks, collections-list.js) are no news to it
  const ownList = (n) => !!(n.nodeType === 1 ? n : n.parentElement)?.closest('.se-clist');
  watcher = SE.watch(update, { ignore: (n) => SE.inSide(n) || ownList(n), throttle: 250 });
  // Collection contents change in Steam's store without always re-rendering the list; 4 s
  // backstop, only while a collection page is in List view (its mark: SE.visible styled the whole
  // page, a thousand rows, every tick)
  const timer = SE.poll(schedule, 4000, { active: () => !!document.querySelector('[data-se-view="list"]') });
  schedule();

  // The shared helpers the parts use (stateful ones read off P when they run)
  Object.assign(P, {
    COPY, el, own, setText, num, icon, coverImg, mostPlayed, dateText, lastLine,
    collectionStore, getView, forcedView, schedule, viewSwitch,
  });

  window.__seCollections = {
    destroy() {
      watcher?.disconnect();
      document.removeEventListener('click', onNameClick);
      document.removeEventListener('keydown', onNameKey);
      document.removeEventListener('keydown', onRenameKey, true);
      document.removeEventListener('focusout', onRenameBlur, true);
      document.removeEventListener('input', onRenameInput, true);
      document.removeEventListener('se-sort-change', onSortChange);
      sortLayout?.cancel();
      clearTimeout(sortRetry);
      cancelAnimationFrame(fieldFrame);
      for (const name of document.querySelectorAll(`[data-se-cbanner] .${NAME}[tabindex]`)) {
        for (const at of ['tabindex', 'role', 'aria-label']) name.removeAttribute(at);
      }
      timer?.disconnect();
      if (frame) cancelAnimationFrame(frame);
      ctrlWidths.disconnect();
      for (const wait of belowWaits) wait.cancel();
      belowWaits.clear();
      // The parts stay registered: a re-run of this file alone keeps them (each resets)
      for (const part of [P.grid, P.preview, P.art, P.list, P.all]) part?.reset();
      P.filter = { key: 'all', keep: null, version: 0 };
      observedCtrls.clear();
      forcedView.clear();
      for (const page of document.querySelectorAll(`.${PAGE}`)) {
        SE.cssVar(page, '--se-cb-ctrl-w', null);
        SE.cssVar(page, '--se-cb-below', null);
      }
      document
        .querySelectorAll(
          '.se-cb-art, .se-cb-eyebrow, .se-cb-chips, .se-cb-summary, .se-cb-count, .se-cb-ctrl, .se-cb-rename-hint'
        )
        .forEach((e) => e.remove());
      for (const a of ['data-se-cbanner', 'data-se-long', 'data-se-cpage', 'data-se-view']) {
        document.querySelectorAll(`[${a}]`).forEach((e) => e.removeAttribute(a));
      }
      delete window.__seCollections;
    },
  };
})(window.__se);
