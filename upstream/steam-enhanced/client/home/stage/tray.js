/*
 * What the board's panels share (stage/board.js): the shell a panel is drawn in (ownPanel) and its
 * fit to the size it gets (fitGrids); Steam's scroller and the marks the stage puts on Steam's
 * elements; your collections (the settings window's Collection picker, theme-settings.js; the Panels menu's, stage-settings.js).
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { collectionStore } = ns;
  const { run } = SE;

  const own = new Map();
  const spare = new Map();

  // key: what tells the panel from others of the same class, when it's kept for the next Home
  function ownPanel(row, cls, build, key = cls) {
    let entry = own.get(row);
    if (!entry && spare.has(key)) {
      entry = spare.get(key);
      spare.delete(key);
      own.set(row, entry);
    }
    if (!entry) {
      const el = document.createElement('div');
      el.className = `se-hs-own ${cls}`;
      entry = { el, sig: '', key, apps: [] };
      build(el, entry);
      el.addEventListener('error', SE.art.onError, true);
      el.addEventListener('load', SE.art.onLoad, true);
      own.set(row, entry);
    }
    if (entry.el.parentElement !== row) row.appendChild(entry.el);
    return entry;
  }

  function dropAllOwn(keep) {
    for (const e of own.values()) {
      forgetGrids(e.el);
      e.el.remove();
      if (keep) spare.set(e.key, e);
    }
    own.clear();
    if (!keep) spare.clear();
  }

  /*
   * The panels' fits (paintBoard's [{ entry, grid, fit }]), each given its grid's size. The size
   * comes from the grid's own ResizeObserver, never a read: its first entry (a grid new to the
   * board) and every change (a resize, a cell's new span or height) fit it there, before the
   * frame paints; a pass refits with the kept size. Read in the pass or the callback, a size paid
   * the style pass of the board just painted, or of Home being drawn again. A grid is sized by
   * its cell (stage-shelves.css, no padding or border: its content box is its client box),
   * never by the tiles a fit writes, so a fit can't feed back into the observer.
   */
  const fitted = new Map(); // grid → { box, f }; box null until its first entry
  const gridSizes = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) {
      const kept = fitted.get(target);
      if (!kept) continue;
      const box = { W: Math.round(contentRect.width), H: Math.round(contentRect.height) };
      if (box.W === kept.box?.W && box.H === kept.box?.H) continue;
      kept.box = box;
      kept.f.fit(kept.f.entry, box);
    }
  });
  function fitGrids(fits) {
    for (const f of fits) {
      if (!f.grid) {
        f.fit(f.entry, { W: 0, H: 0 });
      } else {
        const kept = fitted.get(f.grid);
        if (!kept) gridSizes.observe(f.grid); // its first entry fits it
        fitted.set(f.grid, { box: kept?.box ?? null, f });
        if (kept?.box) f.fit(f.entry, kept.box);
      }
    }
  }
  // A panel leaves the board: stop observing its grid (a spare one is read afresh when back)
  function forgetGrids(el) {
    for (const grid of el.querySelectorAll('.se-news-track')) {
      gridSizes.unobserve(grid);
      fitted.delete(grid);
    }
  }

  function userCollections() {
    const list = run(() => [...collectionStore().userCollections]) || [];
    return list
      .filter((c) => c && c.id !== 'uncategorized' && (c.bIsEditable || (run(() => c.visibleApps.length) || 0)))
      .sort((a, b) => String(a.displayName || a.id).localeCompare(String(b.displayName || b.id)));
  }

  function scrollerOf(el) {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll)/.test(s.overflowY) && p.clientHeight > 0) return p;
    }
    return document.scrollingElement || document.documentElement;
  }

  // Elements of Steam's the stage has marked, so a teardown can unmark them
  const marked = new Set();

  function mark(el, name, value = '') {
    SE.mark(el, name, value);
    marked.add(el);
  }

  function clearMarks(keep) {
    for (const el of marked) {
      if (keep?.has(el)) continue;
      for (const a of ['data-se-hs', 'data-se-hs-narrow', 'data-se-hs-event']) {
        SE.unmark(el, a);
      }
      marked.delete(el);
    }
  }

  Object.assign(ns, {
    clearMarks, dropAllOwn, fitGrids, mark, ownPanel, scrollerOf, userCollections,
  });
})(window.__se);
