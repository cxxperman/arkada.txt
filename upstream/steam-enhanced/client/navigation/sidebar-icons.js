/*
 * Collapse the Library sidebar header controls into a 7-slot icon bar. Header counts are
 * owned by client/library/game-list.js.
 *
 * Recent and Ready to play can be joined by more toggles in their row: Steam's Linux-games
 * toggle (Tux, Linux only) and plugin buttons (ProtonDB Library Badges' dots). The row's tile
 * count goes to --se-view-n on <html> so this toolbar lays out a slot for each; Steam's own
 * toggles are marked by what they are, for their icons. While the list shows, the whole row sits
 * in the title-bar search's views slot (client/navigation/title-bar-search.js sizes it,
 * title-bar.css places it).
 */
((SE) => {
  const { C, t } = SE;
  window.__seSidebarIcons?.destroy();

  const roots = new Map();
  let observer;

  const ROOT = document.documentElement;
  const VIEW_N = '--se-view-n';
  const VIEW = 'data-se-view-toggle'; // not data-se-view: collections.js marks its pages with that
  /*
   * Steam's own toggles, in its order: off Windows its OS toggle comes first (Linux games, Mac
   * games), then Recent and Ready to play. The Mac one has no theme icon, so it stays unmarked.
   * A plugin's toggle is wrapped (ProtonDB's .pdb-dots-toggle), so never counted.
   */
  const UA = navigator.userAgent;
  const OS_VIEW = /Windows/.test(UA) ? [] : [/Linux/.test(UA) && !/Android/.test(UA) ? 'linux' : null];
  const VIEWS = [...OS_VIEW, 'recent', 'ready'];

  const syncViewToggles = (root) => {
    const bar = root.querySelector(`.${C.CheckboxWithImage}`)?.parentElement;
    if (!bar) return;
    const toggles = [...bar.children];
    SE.cssVar(ROOT, VIEW_N, toggles.length > 2 ? String(toggles.length) : null);
    let native = 0;
    for (const node of toggles) {
      const view = node.classList.contains(C.CheckboxWithImage) ? VIEWS[native++] : null;
      SE.attr(node, VIEW, view ?? null);
    }
  };

  function restoreRoot(root, entry) {
    entry.button.remove();
    entry.search.removeEventListener('keydown', entry.onKey);
    root.classList.remove('se-sidebar-icons', 'se-sidebar-search-open');
    for (const [node, label] of entry.labels) {
      node.classList.remove('se-sidebar-tip');
      SE.attr(node, 'aria-label', label);
    }
  }

  const setOpen = (root, entry, open) => {
    root.classList.toggle('se-sidebar-search-open', open);
    SE.mark(entry.button, 'aria-expanded', String(open));
  };

  const mount = (root, search) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'se-sidebar-search se-sidebar-tip';
    button.setAttribute('aria-label', t('Search games'));
    button.setAttribute('aria-expanded', 'false');
    const entry = { button, search, labels: new Map() };

    button.addEventListener('click', () => {
      const open = !root.classList.contains('se-sidebar-search-open');
      setOpen(root, entry, open);
      if (open) search.querySelector('input')?.focus();
    });
    entry.onKey = (event) => {
      if (event.key === 'Escape' && !search.querySelector('input')?.value) {
        setOpen(root, entry, false);
        button.focus();
      }
    };
    search.addEventListener('keydown', entry.onKey);
    root.appendChild(button);
    roots.set(root, entry);
    return entry;
  };

  /*
   * The game-type menu (the picker's dropdown, Steam's own): each row is marked so
   * sidebar-icons.css can draw it in the Settings menu's language. A row is Steam's
   * DialogCheckbox_Container (role="checkbox", aria-checked): a DialogCheckbox box (its click
   * target, drawn as the type's icon), then a label: ViewName "Games" with a hidden AppCount
   * "(4409)" inside it, or a plain span for "Group by Collection" (in a tool-tip wrapper).
   * A summary goes first (syncTypeSummary). Marked: data-se-type (games, soundtracks, software, videos, tools, group; read from the
   * text, not the order, so a missing type doesn't shift the icons), data-se-part (box, name,
   * count), data-se-type-count (the number, which the name draws after it) and data-se-on.
   */
  const TYPE = 'data-se-type';
  const PART = 'data-se-part';
  const ON = 'data-se-on';
  const COUNT = 'data-se-type-count';
  const TYPE_WORDS = [
    ['collection', 'group'],
    ['soundtrack', 'soundtracks'],
    ['software', 'software'],
    ['video', 'videos'],
    ['tool', 'tools'],
    ['game', 'games'],
  ];
  const typeOf = (text) => TYPE_WORDS.find(([word]) => text.includes(word))?.[1] || null;

  /*
   * The menu's summary, first in the panel: how many apps the list shows (the on types'
   * counts added up; Games' when none is on, which Steam then lists), how many types are on,
   * and whether it's grouped. Rewritten only when
   * it changes.
   */
  function syncTypeSummary(menu) {
    const rows = [...menu.querySelectorAll(`[${TYPE}]`)];
    const types = rows.filter((row) => row.getAttribute(TYPE) !== 'group');
    if (!types.length) return;
    // With no type ticked, Steam still lists games: the summary says so instead of "0"
    const ticked = types.filter((row) => row.hasAttribute(ON));
    const on = ticked.length ? ticked : types.filter((row) => row.getAttribute(TYPE) === 'games');
    const shown = on.reduce((sum, row) => {
      const n = row.querySelector(`[${COUNT}]`)?.getAttribute(COUNT).replace(/,/g, '');
      return sum + (Number(n) || 0);
    }, 0);
    const grouped = rows.some((row) => row.getAttribute(TYPE) === 'group' && row.hasAttribute(ON));
    let summary = menu.querySelector(':scope > .se-type-summary');
    if (!summary) {
      summary = SE.el('div', 'se-type-summary');
      summary.append(SE.el('span', 'se-type-summary-title'), SE.el('span', 'se-type-summary-line'));
    }
    if (menu.firstElementChild !== summary) menu.prepend(summary);
    SE.setText(summary.firstElementChild, t('Showing {n}', { n: shown.toLocaleString('en') }));
    SE.setText(
      summary.lastElementChild,
      [ticked.length ? t('{ticked} of {total} types', { ticked: ticked.length, total: types.length }) : t('Games, by default'), grouped && t('grouped')]
        .filter(Boolean)
        .join(' · ')
    );
  }

  function markTypeMenus() {
    for (const row of document.querySelectorAll(`.${C.DropDown} .${C.Row}`)) {
      SE.attr(row, TYPE, typeOf(row.textContent.trim().toLowerCase()));
      const box = row.querySelector('.DialogCheckbox');
      const count = row.querySelector(`.${C.AppCount}`);
      const name =
        row.querySelector(`.${C.ViewName}`) || row.querySelector('.DialogToggle_Label > span');
      SE.attr(box, PART, 'box');
      SE.attr(name, PART, 'name');
      SE.attr(count, PART, 'count');
      const digits = (count || row).textContent.match(/\d[\d,.]*/)?.[0].replace(/[,.]/g, '');
      SE.attr(name, COUNT, digits ? Number(digits).toLocaleString('en') : null);
      // On: Steam's box wears Active, the row aria-checked; either says so (they can land in
      // separate renders, and the menu is read between them)
      const on = box?.classList.contains('Active') || row.getAttribute('aria-checked') === 'true';
      SE.attr(row, ON, on ? '' : null);
    }
    for (const menu of document.querySelectorAll(`.${C.DropDown}`)) syncTypeSummary(menu);
  }

  const update = () => {
    markTypeMenus();
    for (const [root, entry] of roots) {
      if (!root.isConnected) {
        restoreRoot(root, entry);
        roots.delete(root);
      }
    }

    for (const root of document.querySelectorAll(`.${C.GameListHomeAndSearch_Container}`)) {
      const home = root.querySelector(`.${C.HomeBox} a`);
      const games = root.querySelector(`.${C.MenuHeader}`);
      const search = root.querySelector(`.${C.ContainerHide_Container}`);
      if (!home || !games || !search || !root.querySelector(`.${C.AdvancedSearchButton}`)) continue;

      const entry = roots.get(root) || mount(root, search);
      for (const [node, label] of [
        [home, home.textContent.trim() || t('Home')],
        // The tip names the control and what it shows now: "Game type: Games"
        [games, t('Game type: {type}', { type: games.textContent.trim() || t('Games') })],
      ]) {
        if (!entry.labels.has(node)) entry.labels.set(node, node.getAttribute('aria-label'));
        node.classList.add('se-sidebar-tip');
        SE.mark(node, 'aria-label', label);
      }

      root.classList.add('se-sidebar-icons');
      syncViewToggles(root);
      if (search.querySelector('input')?.value) setOpen(root, entry, true);
    }
  };

  const start = () => {
    // React can rewrite the root's className; a menu row's state is its box's class and its
    // aria-checked
    // aria-checked. Only in the list's header and Steam's dropdowns: watched window-wide, every
    // hover in the window ran the pass
    observer = SE.watch(update, {
      attributes: ['class', 'aria-checked'],
      changesIn: `.${C.GameListHomeAndSearch_Container}, .${C.DropDown}`,
    });
    update();
  };

  window.__seSidebarIcons = {
    destroy() {
      observer?.disconnect();
      for (const [root, entry] of roots) restoreRoot(root, entry);
      roots.clear();
      SE.cssVar(ROOT, VIEW_N, null);
      for (const node of document.querySelectorAll(`[${VIEW}]`)) SE.unmark(node, VIEW);
      for (const node of document.querySelectorAll('.se-type-summary')) node.remove();
      for (const attr of [TYPE, PART, ON, COUNT]) {
        for (const node of document.querySelectorAll(`[${attr}]`)) node.removeAttribute(attr);
      }
      removeEventListener('DOMContentLoaded', start);
      delete window.__seSidebarIcons;
    },
  };

  if (document.body) start();
  else addEventListener('DOMContentLoaded', start, { once: true });
})(window.__se);
