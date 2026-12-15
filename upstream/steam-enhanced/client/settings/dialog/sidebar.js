/*
 * Steam Settings, Game Properties and Millennium Settings: sidebar headers and icons, and the
 * settings search box (Steam Settings only).
 *
 * Part of client/settings/dialog/ (see shared.js).
 */
((SE) => {
  const ns = window.__seSettingsParts;
  if (!ns) return;
  const { attr: setAttr } = SE;
  const {
    BY_NAME, GROUPS, ITEM, LIST, MILL_BY_KEY, MILL_BY_NAME, MILL_GROUPS, MILL_PAGES, PAGES, SEP, TITLE,
    filter, pageNameOf, text, live,
  } = ns;

  /*
   * A Millennium sidebar item's route key: the last part of the route Millennium gives its page
   * (/millennium/settings/plugins → 'plugins', a MILL_BY_KEY key), the same in any language and
   * however many pages plugins add. Read off the item's fibers, else its place in the dialog's
   * page list (separators left out).
   */
  const MILL_ROUTE = /\/millennium\/settings\/([\w-]+)/;
  const routeKey = (...values) => {
    for (const v of values) {
      const m = typeof v === 'string' && MILL_ROUTE.exec(v);
      if (m) return m[1];
    }
    return null;
  };
  function millRouteOf(item, items) {
    for (let f = SE.fiber(item), depth = 0; f && depth < 30; f = f.return, depth++) {
      const p = f.memoizedProps || {};
      const own = routeKey(f.key, p.identifier, p.route, p.page?.identifier, p.page?.route);
      if (own) return own;
      if (Array.isArray(p.pages)) {
        const entry = p.pages.filter((e) => e && typeof e === 'object')[items.indexOf(item)];
        return routeKey(entry?.identifier, entry?.route);
      }
    }
    return null;
  }

  // Its page by route, else by its English name, else by place when the sidebar holds
  // Millennium's own pages only
  function millPageOf(item, items) {
    return (
      MILL_BY_KEY.get(millRouteOf(item, items)) ||
      MILL_BY_NAME.get(pageNameOf(item).toLowerCase()) ||
      (items.length === MILL_PAGES.length ? MILL_PAGES[items.indexOf(item)] : null) ||
      null
    );
  }

  function sidebar(list, steam, mill) {
    const items = [...list.querySelectorAll(ITEM)];
    if (mill) {
      [...list.querySelectorAll(SEP)]
        .filter((sep) => !sep.classList.contains('se-mill-label'))
        .forEach((sep, i) => setAttr(sep, 'data-se-label', MILL_GROUPS[i] || null));
      items.forEach((item) => setAttr(item, 'data-se-icon', millPageOf(item, items)?.[1] || null));
    }
    if (steam) {
      setAttr(list, 'data-se-label', GROUPS[0]);
      [...list.querySelectorAll(SEP)].forEach((sep, i) => setAttr(sep, 'data-se-label', GROUPS[i + 1] || null));
      const byIndex = items.length === PAGES.length;
      items.forEach((item, i) => {
        const page = BY_NAME.get(pageNameOf(item).toLowerCase()) || (byIndex ? PAGES[i] : null);
        setAttr(item, 'data-se-icon', page ? page[1] : null);
      });
    }

    const title = document.querySelector(TITLE);
    if (title && steam && /^steam settings$/i.test(text(title))) {
      setAttr(title, 'data-se-title', SE.t('Settings'));
    }
    // Steam's Settings only: Millennium Settings and Game Properties have few pages, and a plugin's
    // own paged dialog (Easy SteamGrid's picker) has no settings to search.
    const searchable = steam;
    if (!searchable && live.search) {
      live.search.remove();
      live.results?.remove();
      live.search = undefined;
      live.results = undefined;
    }
    if (title && searchable && !live.search) {
      live.search = document.createElement('label');
      live.search.className = 'se-settings-search';
      live.search.innerHTML =
        `<span class="se-search-icon" aria-hidden="true"></span><input type="text" placeholder="${SE.esc(SE.t('Search settings'))}" aria-label="${SE.esc(SE.t('Search settings'))}" spellcheck="false">`;
      const input = live.search.querySelector('input');
      live.results = document.createElement('div');
      live.results.className = 'se-settings-results';
      live.results.hidden = true;
      input.addEventListener('input', () => {
        live.cursor = 0;
        filter(document.querySelector(LIST), input.value);
      });
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        const rows = live.results ? [...live.results.querySelectorAll('.se-settings-result')] : [];
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          if (!rows.length) return;
          e.preventDefault();
          live.cursor = (live.cursor + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length;
          rows.forEach((r, n) => setAttr(r, 'data-se-cur', n === live.cursor ? '' : null));
          rows[live.cursor].scrollIntoView({ block: 'nearest' });
        }
        if (e.key === 'Escape') {
          input.value = '';
          live.cursor = 0;
          filter(document.querySelector(LIST), '');
        }
        if (e.key === 'Enter') {
          if (rows.length) rows[live.cursor]?.click();
          else document.querySelector(`${LIST} ${ITEM}:not([data-se-miss])`)?.click();
        }
      });
    }
    if (title && live.search && live.search.previousElementSibling !== title) title.after(live.search);
    if (live.search && live.results && live.search.nextElementSibling !== live.results) live.search.after(live.results);
  }

  function adjacent(a, b, allow) {
    const range = document.createRange();
    range.setStartAfter(a);
    range.setEndBefore(b);
    const frag = range.cloneContents();
    if (allow) frag.querySelectorAll(allow).forEach((n) => n.remove());
    if (frag.textContent.trim()) return false;
    return !frag.querySelector('button, input, img, svg, [role], canvas, video');
  }
  Object.assign(ns, { adjacent, millPageOf, sidebar });
})(window.__se);
