/*
 * Continues client/library/collections/collections.js: List view, a table beside Steam's hidden
 * grid. A collection's games as a ledger: the game's icon, its name (and the minority's install
 * state under it), then a column for each of Steam's orders, in its sort menu's order, the one in
 * force lit; Play, or Install on hover. Each heading sets its order (SE.sortOrder), so the sort
 * picker stays hidden in List view (collections-list.css). Your collections' rows
 * come from collections-all.js through table(), cell(), nameCell() and button().
 */
((SE) => {
  const P = window.__seCollectionsParts;
  if (!P) return;
  P.list?.destroy();
  const { run, isInstalled, navigate } = SE;
  const { COPY, el, num, icon, dateText } = P;

  /* Steam's ESortOption values */
  const SORT = {
    name: 1,
    achievements: 2,
    hours: 4,
    played: 5,
    release: 6,
    added: 7,
    size: 8,
    metacritic: 9,
    friends: 10,
    review: 11,
  };

  /* A collection's columns, in Steam's sort menu's order: their heading and the order each sets */
  const COLS = {
    friends: [COPY.sFriends, SORT.friends],
    ach: [COPY.sAch, SORT.achievements],
    hours: [COPY.hours, SORT.hours],
    played: [COPY.lastPlayed, SORT.played],
    release: [COPY.sRelease, SORT.release],
    added: [COPY.sAdded, SORT.added],
    size: [COPY.size, SORT.size],
    mc: [COPY.sMeta, SORT.metacritic],
    review: [COPY.sReview, SORT.review],
  };
  const COL_KEYS = Object.keys(COLS);
  const COL_OF_SORT = Object.fromEntries(Object.entries(COLS).map(([key, [, sort]]) => [sort, key]));

  // One formatter: toLocaleDateString with options builds one per call, two per row
  const FULL_DATE = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const fullDate = (t) => (t ? FULL_DATE.format(t * 1000) : '');

  const mcClass = (n) => (n >= 70 ? 'good' : n >= 50 ? 'mixed' : 'bad');
  const NONE = { text: '—', tone: 'muted' };

  // A column's value for a game: { text, tone?, fill?, mc? }; the orders the theme words go
  // through SE.sortLabel, as the covers' labels say them
  function valueOf(key, g, drives) {
    const a = g.app;
    const label = (sort, extra) => SE.sortLabel?.of(sort, a, null, extra) || NONE;
    switch (key) {
      case 'hours':
        return label(SORT.hours);
      case 'ach':
        return label(SORT.achievements, { ach: g.ach });
      case 'size':
        return isInstalled(a) ? label(SORT.size, { drives }) : NONE;
      case 'review':
        return label(SORT.review);
      case 'played':
        return a.rt_last_time_played ? { text: dateText(a.rt_last_time_played) } : NONE;
      case 'release': {
        const t = run(() => a.GetCanonicalReleaseDate()) || a.rt_original_release_date || a.rt_steam_release_date;
        return t ? { text: fullDate(t) } : NONE;
      }
      case 'added':
        return a.rt_purchased_time ? { text: fullDate(a.rt_purchased_time) } : NONE;
      case 'mc':
        return a.metacritic_score ? { text: String(a.metacritic_score), mc: mcClass(a.metacritic_score) } : NONE;
      case 'friends':
        return g.friends ? { text: num(g.friends) } : NONE;
      default:
        return NONE;
    }
  }

  /*
   * cols: [cls, label] (Your collections), or { cls, label, col, sort, lit }: `sort` makes the
   * heading a button setting that order, `lit` marks the order in force
   */
  function headCell(c) {
    const { cls, label, col, sort, lit } = Array.isArray(c) ? { cls: c[0], label: c[1] } : c;
    const h = el('div', `se-cl-${cls}`);
    if (col) h.dataset.col = col;
    if (lit) h.dataset.lit = '';
    if (!sort) {
      h.textContent = label;
      return h;
    }
    const b = el('button', 'se-cl-sorthead', label);
    b.type = 'button';
    b.dataset.sort = String(sort);
    b.setAttribute('aria-pressed', String(!!lit));
    h.appendChild(b);
    return h;
  }

  function table(anchor, kind, cols, rows, sig) {
    let list = anchor.parentElement.querySelector(`:scope > .se-clist[data-kind="${kind}"]`);
    if (!list) {
      list = el('div', 'se-clist');
      list.dataset.kind = kind;
      list.addEventListener('click', onListClick);
      list.addEventListener('keydown', onListKey);
      list.addEventListener('contextmenu', onListMenu);
      anchor.insertAdjacentElement('afterend', list);
    } else if (list.previousElementSibling !== anchor) {
      anchor.insertAdjacentElement('afterend', list);
    }
    if (list.dataset.sig === sig) return list;
    list.dataset.sig = sig;
    const head = el('div', 'se-clist-head');
    for (const c of cols) head.appendChild(headCell(c));
    for (const r of rows) {
      if (r.classList.contains('se-clist-row')) {
        r.tabIndex = 0;
        r.setAttribute('role', 'button');
      }
    }
    // One write: kept rows move rather than being made again
    list.replaceChildren(head, ...(rows.length ? rows : [el('div', 'se-clist-empty', COPY.none)]));
    return list;
  }

  function cell(cls, child) {
    const c = el('div', `se-cl-${cls}`);
    if (typeof child === 'string') c.textContent = child;
    else if (child) c.appendChild(child);
    return c;
  }

  function nameCell(name, sub, subCls) {
    const c = el('div', 'se-cl-main');
    c.append(el('div', 'se-cl-name', name), el('div', `se-cl-sub${subCls ? ` ${subCls}` : ''}`, sub));
    return c;
  }

  function button(cls, iconName, label, data) {
    const b = el('button', `se-cl-btn ${cls}`);
    b.type = 'button';
    b.innerHTML = `${iconName ? icon(iconName, 14) : ''}<span></span>`;
    b.lastChild.textContent = label;
    Object.assign(b.dataset, data);
    if (iconName === 'chev') b.appendChild(b.firstChild);
    return b;
  }

  /* Rows act like buttons: Enter or Space on the row itself opens it (its buttons handle their own) */
  function onListKey(e) {
    if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.classList.contains('se-clist-row')) return;
    e.preventDefault();
    onListClick(e);
  }

  // A game's row: Steam's game menu, as its cover opens it (SE.openGameMenu); the page's collection
  // for its Remove row
  function onListMenu(e) {
    const row = e.target.closest('.se-clist-row[data-app]');
    if (!row || !SE.openGameMenu) return;
    const app = run(() => SE.appStore()?.GetAppOverviewByAppID(Number(row.dataset.app)));
    const page = row.closest('[data-se-cpage]');
    const collectionId = page && SE.fromProps(page, 12, (q) => (typeof q.strCollectionId === 'string' ? q.strCollectionId : null));
    if (SE.openGameMenu(app, e, { collectionId })) e.preventDefault();
  }

  function onListClick(e) {
    const head = e.target.closest('.se-cl-sorthead');
    if (head) {
      e.stopPropagation();
      // Lit at once: Steam takes a while for some orders (Release Date), and the rows follow then
      for (const lit of head.closest('.se-clist-head').querySelectorAll('[data-lit]')) delete lit.dataset.lit;
      head.parentElement.dataset.lit = '';
      for (const b of head.closest('.se-clist-head').querySelectorAll('.se-cl-sorthead')) {
        b.setAttribute('aria-pressed', String(b === head));
      }
      SE.sortOrder?.set(head.closest('[data-se-cpage]'), Number(head.dataset.sort));
      return;
    }
    const btn = e.target.closest('.se-cl-btn');
    const row = e.target.closest('.se-clist-row');
    if (!row) return;
    e.stopPropagation();
    const w = window.SteamClient;
    if (btn?.dataset.act === 'play') {
      run(() => w.Apps.RunGame(btn.dataset.gameid, '', -1, 100));
      return;
    }
    if (btn?.dataset.act === 'install') {
      run(() => w.URL.ExecuteSteamURL(`steam://install/${btn.dataset.appid}`));
      return;
    }
    if (row.dataset.app) navigate(`/library/app/${row.dataset.app}`);
    else if (row.dataset.coll) navigate(`/library/collection/${encodeURIComponent(row.dataset.coll)}`);
  }

  /*
   * The game's icon in its cell; its initials when it has none (a copy can fail before it's in).
   * Kept by game across redraws (a new order rebuilds the rows), so a loaded icon never blanks.
   */
  const thumbs = new Map(); // appid → its cell
  const rowCache = new Map(); // appid → { key, row }: a game's row and what it shows
  function thumb(app) {
    let c = thumbs.get(app.appid);
    if (c) return c;
    c = el('div', 'se-cl-thumb');
    thumbs.set(app.appid, c);
    const initials = () => c.replaceChildren(el('span', 'se-cl-initials', SE.initials(app.display_name || '')));
    const urls = SE.iconURLs(app);
    if (urls.length) c.appendChild(SE.art.img(urls, 'se-cl-icon', initials, { lazy: true }));
    else initials();
    return c;
  }

  // The line under a name: the install state when it's the minority's (as the covers' chip)
  function subLine(g, ctx) {
    const inst = isInstalled(g.app);
    return ctx.stateShown && inst === ctx.markInstalled ? (inst ? COPY.installed : COPY.notInstalled) : '';
  }

  function valueCell(key, v, ctx) {
    const c = el('div', 'se-cl-val');
    c.dataset.col = key;
    if (key === ctx.lit) c.dataset.lit = '';
    if (v.tone) c.dataset.tone = v.tone;
    // A review's tone or Metacritic's band: the dot before it, as on the covers (collections.css)
    if (v.mc) c.dataset.mc = v.mc;
    c.textContent = v.text;
    // Achievements: a progress line beside the figure, as far along as it says
    if (v.fill) {
      c.dataset.fill = v.fill === '100%' ? 'done' : '';
      c.style.setProperty('--se-cl-fill', v.fill);
    }
    return c;
  }

  /*
   * A game's row, kept while what it's made from stays the same (the game's figures and the
   * list's context): a big collection's list is rebuilt whenever one game changes (a friend
   * starts playing, a figure moves), and working out a thousand rows' cells anew was a long task;
   * only the changed rows are made again
   */
  function collectionGameRow(g, ctx) {
    const { app } = g;
    const inst = isInstalled(app);
    const key = [
      ctx.key, inst, app.display_name, app.minutes_playtime_forever, app.rt_last_time_played,
      app.size_on_disk, g.friends, g.ach,
    ].join('|');
    const kept = rowCache.get(app.appid);
    if (kept?.key === key) return kept.row;
    const name = app.display_name || '';
    const sub = subLine(g, ctx);
    const vals = COL_KEYS.map((k) => valueOf(k, g, ctx.drives));
    const r = el('div', 'se-clist-row');
    r.dataset.app = app.appid;
    r.append(thumb(app), nameCell(name, sub));
    COL_KEYS.forEach((k, i) => r.appendChild(valueCell(k, vals[i], ctx)));
    r.append(
      cell(
        'act',
        inst
          ? button('se-cl-play', 'play', COPY.play, { act: 'play', gameid: String(app.gameid || app.appid) })
          : button('se-cl-install', 'dl', COPY.install, { act: 'install', appid: String(app.appid) })
      )
    );
    rowCache.set(app.appid, { key, row: r });
    return r;
  }

  /*
   * A game's row each, a section's heading before its first game: only where the sections group
   * the games (two or more, two games each on average). Steam's year or score headings over a
   * game apiece, or one heading over them all, only repeat the lit column.
   */
  function* collectionGameRows(games, ctx) {
    const sections = new Set(games.map((g) => g.section).filter(Boolean)).size;
    const grouped = sections > 1 && sections * 2 <= games.length;
    let lastSection = null;
    for (const g of games) {
      if (grouped && g.section && g.section !== lastSection) yield el('div', 'se-clist-group', g.section);
      lastSection = g.section;
      yield collectionGameRow(g, ctx);
    }
  }

  // The next `count` rows from a row generator, and whether it ran out
  function take(rows, count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const next = rows.next();
      if (next.done) return { out, done: true };
      out.push(next.value);
    }
    return { out, done: false };
  }

  /*
   * A thousand rows built at once were one long task (~290 ms): the first screenful at once, the
   * rest in chunks on later ticks, each a short task, while the list is still the one asked for
   */
  const FIRST_ROWS = 60;
  const CHUNK_ROWS = 120;
  let moreRows = 0;

  function collectionColumns(ctx) {
    return [
      ['thumb', ''],
      { cls: 'main', label: COPY.name, sort: SORT.name, lit: ctx.sort === SORT.name },
      ...COL_KEYS.map((key) => ({ cls: 'val', col: key, label: COLS[key][0], sort: COLS[key][1], lit: key === ctx.lit })),
      ['act', ''],
    ];
  }

  // A collection's games as the table in List view, after Steam's grid (hidden then); none in Grid
  function collection(page, ctl, view, games, sort, sig) {
    if (!ctl) return;
    const existing = page.querySelector(':scope > .se-clist');
    if (view !== 'list') {
      clearTimeout(moreRows);
      existing?.remove();
      rowCache.clear(); // the rows live only with the list
      return;
    }
    // Unchanged: nothing to build (a thousand rows made only to be thrown away was this pass's cost)
    if (existing?.dataset.sig === sig) {
      if (existing.previousElementSibling !== ctl) ctl.insertAdjacentElement('afterend', existing);
      return;
    }
    const installed = games.filter((g) => isInstalled(g.app)).length;
    const ctx = {
      sort,
      lit: COL_OF_SORT[sort] || null,
      drives: SE.sortLabel?.drives(games.map((g) => g.app)) || 1,
      // The minority's state is named: "Installed" when fewer than half are, else "Not installed"
      markInstalled: installed * 2 < games.length,
      // Filtered to installed or not installed (the header's chips): every row would say the same
      stateShown: P.filter?.key !== 'installed' && P.filter?.key !== 'notInstalled',
    };
    // What every row is drawn with besides its game: a change remakes them all
    ctx.key = `${ctx.lit}|${ctx.drives}|${ctx.markInstalled}|${ctx.stateShown}`;
    clearTimeout(moreRows);
    const rows = collectionGameRows(games, ctx);
    const first = take(rows, FIRST_ROWS);
    const list = table(ctl, 'collection', collectionColumns(ctx), first.out, sig);
    const more = () => {
      if (!list.isConnected || list.dataset.sig !== sig) return;
      const chunk = take(rows, CHUNK_ROWS);
      for (const r of chunk.out) {
        if (r.classList.contains('se-clist-row')) {
          r.tabIndex = 0;
          r.setAttribute('role', 'button');
        }
      }
      list.append(...chunk.out);
      if (!chunk.done) moreRows = setTimeout(more, 0);
    };
    if (!first.done) moreRows = setTimeout(more, 0);
    // Only this collection's thumbnails and rows kept
    const ids = new Set(games.map((g) => g.app.appid));
    for (const id of thumbs.keys()) if (!ids.has(id)) thumbs.delete(id);
    for (const id of rowCache.keys()) if (!ids.has(id)) rowCache.delete(id);
  }

  P.list = {
    collection,
    table,
    cell,
    nameCell,
    button,
    // The part's marks and state; it stays registered (the base's destroy() runs this)
    reset() {
      clearTimeout(moreRows);
      thumbs.clear();
      rowCache.clear();
      document.querySelectorAll('.se-clist').forEach((e) => e.remove());
    },
    // Before this file runs again: reset, and the old part let go
    destroy() {
      P.list.reset();
      delete P.list;
    },
  };
})(window.__se);
