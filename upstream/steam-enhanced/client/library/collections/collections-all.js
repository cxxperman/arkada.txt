/*
 * Continues client/library/collections/collections.js: Your collections. A plain header (the
 * eyebrow, Steam's title, the count), each tile's line of totals, and in List view a filter, an
 * order (A–Z, size, recent) and New collection over the table (collections-list.js).
 */
((SE) => {
  const P = window.__seCollectionsParts;
  if (!P) return;
  P.all?.destroy();
  const { C, run, isInstalled } = SE;
  const { COPY, el, own, setText, num, icon, coverImg, mostPlayed, dateText } = P;

  const ALL = C.ScrollContainer;
  const ALLHEADER = C.ScrollContainer_Header;
  const TILE = C.Collection;
  const NEWTILE = C.NewCollection;

  function userCollections() {
    const list = run(() => P.collectionStore().userCollections) || [];
    return list.filter((c) => c && c.id !== 'uncategorized' && (c.bIsEditable || (c.visibleApps || []).length));
  }

  // The eyebrow over the name: the page's kind
  function eyebrow(header, text) {
    setText(own(header, 'se-cb-eyebrow', () => el('div', 'se-cb-eyebrow')), text);
  }

  // Your collections: the eyebrow, Steam's title and the count beside it
  function allHeader(header, count) {
    SE.mark(header, 'data-se-cbanner', 'all');
    eyebrow(header, COPY.library);
    setText(own(header, 'se-cb-count', () => el('span', 'se-cb-count')), num(count));
    return own(header, 'se-cb-ctrl', () => el('div', 'se-cb-ctrl'));
  }

  const allState = { sort: 'az', filter: '' };

  function buildAllControls(ctrl) {
    const filter = own(ctrl, 'se-cb-filter', () => {
      const f = el('label', 'se-cb-filter');
      f.innerHTML = '<span class="se-search-icon" aria-hidden="true"></span>';
      const input = el('input');
      input.type = 'search';
      input.spellcheck = false;
      input.addEventListener('input', () => {
        allState.filter = input.value;
        P.schedule();
      });
      input.addEventListener('keydown', (e) => e.stopPropagation());
      f.appendChild(input);
      return f;
    });
    SE.mark(filter.querySelector('input'), 'placeholder', COPY.filter);

    const sort = own(ctrl, 'se-cb-sort', () => {
      const s = el('div', 'se-seg se-cb-sort');
      s.setAttribute('role', 'radiogroup');
      for (const k of ['az', 'size', 'recent']) {
        const b = el('button');
        b.type = 'button';
        b.dataset.sort = k;
        b.setAttribute('role', 'radio');
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          allState.sort = k;
          P.schedule();
        });
        s.appendChild(b);
      }
      return s;
    });
    for (const b of sort.children) {
      setText(b, { az: COPY.az, size: COPY.bySize, recent: COPY.recent }[b.dataset.sort]);
      SE.mark(b, 'aria-checked', String(b.dataset.sort === allState.sort));
    }

    P.viewSwitch(ctrl, 'collections');

    const add = own(ctrl, 'se-cb-new', () => {
      const b = el('button', 'se-cb-new');
      b.type = 'button';
      b.innerHTML = `${icon('plus', 14)}<span></span>`;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        newCollection();
      });
      return b;
    });
    setText(add.lastChild, COPY.newColl);
  }

  // A tile's totals under its name: "12 games · 9 installed · Yesterday"
  function tileLine(c) {
    const apps = c.visibleApps || [];
    let inst = 0;
    let last = 0;
    for (const a of apps) {
      if (isInstalled(a)) inst++;
      last = Math.max(last, a.rt_last_time_played || 0);
    }
    const parts = [COPY.gamesSub(apps.length)];
    if (inst) parts.push(COPY.installedSub(inst));
    if (last) parts.push(SE.day(last, { recent: true }));
    return parts.join(' · ');
  }

  // Each collection tile marked with its collection's id, and its line of totals
  function markCollectionTiles(scroll) {
    for (const tile of scroll.querySelectorAll(`.${TILE}:not(.${NEWTILE})`)) {
      const c = SE.fromProps(tile, 6, (q) => (q.collection?.id ? q.collection : null));
      if (!c) continue;
      SE.mark(tile, 'data-se-coll', c.id);
      setText(own(tile, 'se-ct-line', () => el('div', 'se-ct-line')), tileLine(c));
    }
  }

  // The collections the filter matches, with their counts, in the chosen order (Favorites first)
  function collectionInfo(colls) {
    const q = allState.filter.trim().toLowerCase();
    const info = colls
      .filter((c) => !q || (c.displayName || '').toLowerCase().includes(q))
      .map((c) => {
        const list = c.visibleApps || [];
        return {
          c,
          games: list.length,
          installed: list.filter(isInstalled).length,
          last: list.reduce((m, a) => Math.max(m, a.rt_last_time_played || 0), 0),
          top: mostPlayed(list, 2),
        };
      });

    const cmp = {
      az: (a, b) => (a.c.displayName || '').localeCompare(b.c.displayName || ''),
      size: (a, b) => b.games - a.games,
      recent: (a, b) => b.last - a.last,
    }[allState.sort];
    info.sort((a, b) => (b.c.id === 'favorite') - (a.c.id === 'favorite') || cmp(a, b));
    return info;
  }

  function collectionSummaryRow({ c, games, installed, last, top }) {
    const r = el('div', 'se-clist-row');
    r.dataset.coll = c.id;
    const stack = el('div', 'se-cl-stack');
    for (const app of top.slice().reverse()) {
      stack.appendChild(coverImg(app, 'se-cl-cover'));
    }
    const name = P.list.nameCell(c.displayName || '', c.bIsDynamic ? COPY.dynamic : COPY.gamesSub(games));
    if (c.id === 'favorite') {
      name.firstChild.insertAdjacentHTML('afterbegin', `<span class="se-cl-fav">${icon('heart', 14)}</span>`);
    }
    r.append(
      P.list.cell('thumb', stack),
      name,
      P.list.cell('games', num(games)),
      P.list.cell('inst', num(installed)),
      P.list.cell('date', dateText(last)),
      P.list.cell('act', P.list.button('se-cl-open', 'chev', COPY.open, {}))
    );
    return r;
  }

  function update(scroll) {
    const header = scroll.querySelector(`:scope > .${ALLHEADER}`);
    if (!header) return;
    const view = P.getView('collections');
    SE.mark(scroll, 'data-se-cpage', 'all');
    SE.mark(scroll, 'data-se-view', view);

    const colls = userCollections();
    const ctrl = allHeader(header, colls.length);
    buildAllControls(ctrl);

    markCollectionTiles(scroll);

    const grid = [...scroll.children].reverse().find((e) => e !== header && !e.classList.contains('se-clist'));
    const existing = scroll.querySelector(':scope > .se-clist');
    if (view !== 'list' || !grid) {
      existing?.remove();
      return;
    }

    const info = collectionInfo(colls);

    const sig = info.map((i) => `${i.c.id}:${i.games}:${i.installed}:${i.last}`).join(',');
    if (existing && existing.dataset.sig === sig && existing.previousElementSibling === grid) return;

    const rows = info.map(collectionSummaryRow);

    P.list.table(
      grid,
      'collections',
      [
        ['thumb', ''],
        ['main', COPY.coll],
        ['games', COPY.games],
        ['inst', COPY.installed],
        ['date', COPY.lastPlayed],
        ['act', ''],
      ],
      rows,
      sig
    );
  }

  // The New tile's retry frame, cancelled on teardown
  let newFrame = 0;

  function newCollection() {
    const scroll = document.querySelector(`.${ALL}`);
    if (!scroll) return;
    const click = () => {
      const tile = scroll.querySelector(`.${NEWTILE}`);
      if (tile) {
        tile.click();
        return true;
      }
      return false;
    };
    if (P.getView('collections') !== 'list' || click()) return;
    /* Held in Grid until the tile is clicked, so an update in between can't switch back */
    P.forcedView.set('collections', 'grid');
    SE.mark(scroll, 'data-se-view', 'grid');
    let tries = 0;
    cancelAnimationFrame(newFrame);
    const again = () => {
      newFrame = 0;
      if (click() || ++tries > 20) {
        P.forcedView.delete('collections');
        SE.mark(scroll, 'data-se-view', P.getView('collections'));
        return;
      }
      newFrame = requestAnimationFrame(again);
    };
    newFrame = requestAnimationFrame(again);
  }

  P.all = {
    update,
    // The part's marks and state; it stays registered (the base's destroy() runs this)
    reset() {
      cancelAnimationFrame(newFrame);
      document.querySelectorAll('.se-ct-line').forEach((e) => e.remove());
      document.querySelectorAll('[data-se-coll]').forEach((e) => e.removeAttribute('data-se-coll'));
    },
    // Before this file runs again: reset, and the old part let go
    destroy() {
      P.all.reset();
      delete P.all;
    },
  };
})(window.__se);
