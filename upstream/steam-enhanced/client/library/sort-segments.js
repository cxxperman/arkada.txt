/*
 * The sort control of a Library shelf and a collection page (Steam's sort bar, its SortingDropDown):
 * one "<icon> <order> ⌄" button opening the theme's picker (SE.picker, client/shared/popups/picker.js)
 * with every order Steam offers, the current one marked. The orders, their names (in Steam's
 * language) and the change are Steam's own: read from the bar's props and handed back through its
 * onSortChangeCallback, so Steam's dropdown stays hidden as the source of truth
 * (client/library/sort-segments.css).
 */
((SE) => {
  const { C, fromProps, t } = SE;
  window.__seSortSegments?.destroy();

  const SORT_HOST_SELECTOR = `.${C.DragInProgress_SortingDropDown}, .${C.LibraryImageBackgroundGlow_SortingDropDown}`;

  // The bar's change and current order, and its dropdown's orders (Steam offers ten)
  const readSortState = (host) => {
    const own = fromProps(host, 8, (p) => (typeof p.onSortChangeCallback === 'function' ? p : null), { live: true });
    const dropdown = host.querySelector('.DialogDropDown');
    const menu = dropdown && fromProps(dropdown, 8, (p) => (Array.isArray(p.rgOptions) ? p : null), { live: true });
    if (!own || !menu || menu.rgOptions.length !== 10) return null;
    return { own, options: menu.rgOptions, dropdown };
  };

  // Each order's icon, by Steam's sort id (its ESortOption: 1 Alphabetical … 11 Steam Review)
  const ICONS = {
    1: 'sort-az', 2: 'trophy', 3: 'refresh', 4: 'clock', 5: 'play', 6: 'calendar',
    7: 'library', 8: 'drive', 9: 'chart', 10: 'friends', 11: 'thumb',
  };

  const currentIndex = (state) => state.options.findIndex((option) => option.data === state.own.initialValue);

  /*
   * A new order through Steam's own change, then se-sort-change on the bar: Steam redraws the page's
   * grid, but a view that hides it (a collection's List view) sees no change in the page
   */
  const change = (host, sort) => {
    const state = readSortState(host);
    if (!state || !state.options.some((option) => option.data === sort) || sort === state.own.initialValue) return;
    SE.run(() => state.own.onSortChangeCallback(sort));
    host.dispatchEvent(new CustomEvent('se-sort-change', { bubbles: true, detail: { sort } }));
  };

  const mounted = new Map(); // host → its button

  // state: the bar as just read (readSortState), the pass's one read of it
  const mount = (host, state) => {
    if (!state) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'se-pick-btn';
    button.setAttribute('aria-haspopup', 'dialog');
    button.innerHTML = '<span class="se-pick-btn-icon"></span><span class="se-pick-btn-value"></span>';
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const now = readSortState(host);
      if (!now) return;
      SE.picker.open(button, {
        title: t('Sort by'),
        single: true,
        current: () => String(currentIndex(readSortState(host) || now)),
        items: () => [{ label: '', rows: now.options.map((option, i) => ({ id: String(i), name: option.label, icon: ICONS[option.data] })) }],
        onChoose: (id) => {
          const option = readSortState(host)?.options[Number(id)];
          if (option) change(host, option.data);
        },
      });
    });
    state.dropdown.parentElement.insertBefore(button, state.dropdown);
    host.dataset.seSortseg = '';
    mounted.set(host, button);
  };

  // The button shows the current order: its icon and name (the word "Sort" only for screen readers)
  const sync = (host, button, state = readSortState(host)) => {
    const option = state?.options[currentIndex(state)];
    const name = option?.label || '';
    const value = button.querySelector('.se-pick-btn-value');
    if (value.textContent !== name) value.textContent = name;
    SE.cssVar(button, '--se-pick-btn-icon', `var(--se-icon-${ICONS[option?.data] || 'sort-az'})`);
    SE.mark(button, 'aria-label', t('Sort by {name}', { name }));
  };

  // Steam's ten orders as its sort menu lists them, for a list of the theme's own (Home's Favorites):
  // Steam's words for each, the theme's English while Steam has none
  const ORDERS = [
    [1, '#Library_SortByAlphabetical', t('Alphabetical')],
    [10, '#Library_SortByFriendsPlaying', t('Friends Playing')],
    [2, '#Library_SortByPctAchievementsComplete', t('% of Achievements Complete')],
    [4, '#Library_SortByHoursPlayed', t('Hours Played')],
    [5, '#Library_SortByLastPlayed', t('Last Played')],
    [6, '#Library_SortByReleaseDate', t('Release Date')],
    [7, '#Library_SortByAddedToLibrary', t('Date Added to Library')],
    [8, '#Library_SortBySizeOnDisk', t('Size on Disk')],
    [9, '#Library_SortByMetacriticScore', t('Metacritic Score')],
    [11, '#Library_SortBySteamReview', t('Steam Review')],
  ];
  const wordsOf = (token) =>
    SE.run(() => SE.global('LocalizationManager', (m) => typeof m.LocalizeString === 'function')?.LocalizeString(token, true));

  // Steam's own comparison for an order (the module's one function: sort → compare). Scans Steam's
  // modules once (a long task), so only when an order but Alphabetical is asked for
  const comparisons = () =>
    SE.findModule('library-sort-compare', (src, id, req) => {
      if (!src.includes('.metacritic_score||0') || !src.includes('.CompareSortAs(')) return null;
      const found = Object.values(SE.run(() => req(id)) || {}).filter((value) => typeof value === 'function');
      return found.length === 1 ? found[0] : null;
    });

  /*
   * SE.sortOrder.set(root, sort): the order of the sort bar inside root (Steam's ESortOption)
   * .ids: Steam's ten orders; .rows(): them as a picker's rows, { id, name, icon }
   * .compare(sort): Steam's comparison of two games for that order, null when not found
   */
  SE.sortOrder = Object.freeze({
    ids: ORDERS.map(([sort]) => String(sort)),
    rows: () => ORDERS.map(([sort, token, name]) => ({ id: String(sort), name: wordsOf(token) || name, icon: ICONS[sort] })),
    compare: (sort) => SE.run(() => comparisons()(Number(sort))) || null,
    set(root, sort) {
      const host = root?.querySelector(SORT_HOST_SELECTOR);
      if (host) change(host, sort);
    },
  });

  const update = () => {
    for (const [host, button] of mounted) {
      if (host.isConnected && button.isConnected) continue;
      button.remove();
      mounted.delete(host);
    }
    const read = new Map(); // a bar mounted this pass: its state, read once for mount and sync
    for (const host of document.querySelectorAll(SORT_HOST_SELECTOR)) {
      if (mounted.has(host)) continue;
      const state = readSortState(host);
      read.set(host, state);
      mount(host, state);
    }
    for (const [host, button] of mounted) sync(host, button, read.has(host) ? read.get(host) : readSortState(host));
  };

  window.__seSortSegments = {
    destroy() {
      observer.disconnect();
      for (const [host, button] of mounted) {
        button.remove();
        delete host.dataset.seSortseg;
      }
      mounted.clear();
      delete SE.sortOrder;
      delete window.__seSortSegments;
    },
  };

  // SE.watch waits for <body> itself; before it there's no sort bar to find
  // Throttled: Steam's renders anywhere in the window land here (the label lags a pick by 50 ms at most)
  const observer = SE.watch(update, { characterData: true, throttle: 50 });
  update();
})(window.__se);
