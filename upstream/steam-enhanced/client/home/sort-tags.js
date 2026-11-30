/*
 * A sorted Home shelf's label on each cover (the corner chip, client/library/library-home.css),
 * in the theme's words where it writes one (client/library/sort-labels.js, SE.sortLabel: Hours
 * Played, Achievements with a fill, Size on Disk, Steam Review). Steam's label
 * (LibraryItemBoxSubscript) keeps its place and is drawn with the theme's text (data-se-tag);
 * where Steam draws none, a chip of the theme's (.se-sort-tag) stands in. Other orders keep
 * Steam's words. The shelf's order is its showcase's eSortBy (Steam's ESortOption).
 */
((SE) => {
  window.__seSortTags?.destroy();
  const { C } = SE;

  const SHELF = `.${C.Showcase}`;
  const HEADER = `.${C.ShowcaseHeader}`;
  const ITEM = `.${C.Draggable}`;
  const BOX = `.${C.LibraryItemBox}`;
  const STEAM_TAG = `.${C.LibraryItemBoxSubscript}`;
  const OWN = 'se-sort-tag';
  const apps = new WeakMap(); // a cover → its game, found once

  const appOf = (box) => {
    if (!apps.has(box)) apps.set(box, SE.appOf(box) || null);
    return apps.get(box);
  };

  // live: the header's own fiber can hold the order from before a change
  const sortOf = (shelf) => {
    const header = shelf.querySelector(HEADER);
    return header ? SE.fromProps(header, 12, (p) => p.showcase?.eSortBy ?? null, { live: true }) : null;
  };

  const paint = (el, label) => {
    SE.attr(el, 'data-se-tag', label.text);
    SE.attr(el, 'data-se-tone', label.tone);
    // set only when it changes: a write inside the shelf would run the pass again
    if ((el.style.getPropertyValue('--se-tag-fill') || null) !== (label.fill || null)) {
      if (label.fill) el.style.setProperty('--se-tag-fill', label.fill);
      else el.style.removeProperty('--se-tag-fill');
    }
  };

  const clear = (el) => {
    SE.unmark(el, 'data-se-tag');
    SE.unmark(el, 'data-se-tone');
    el.style.removeProperty('--se-tag-fill');
  };

  const syncShelf = (shelf) => {
    const sort = sortOf(shelf);
    const items = [...shelf.querySelectorAll(ITEM)].filter((item) => item.querySelector(`:scope > ${BOX}`));
    const ours = SE.sortLabel.writes(sort);
    const drives = sort === SE.sortLabel.SORT.size ? SE.sortLabel.drives(items.map((item) => appOf(item.querySelector(BOX)))) : 0;
    for (const item of items) {
      const steamTag = item.querySelector(STEAM_TAG);
      const app = appOf(item.querySelector(BOX));
      const label = ours ? SE.sortLabel.of(sort, app, steamTag, { drives }) : null;
      let own = item.querySelector(`:scope > .${OWN}`);
      if (label && !steamTag) {
        if (!own) {
          own = document.createElement('span');
          own.className = OWN;
          own.setAttribute('aria-hidden', 'true');
          item.append(own);
        }
        paint(own, label);
      } else own?.remove();
      if (!steamTag) continue;
      if (label) paint(steamTag, label);
      else clear(steamTag);
    }
  };

  const update = () => {
    for (const shelf of document.querySelectorAll(SHELF)) SE.run(() => syncShelf(shelf));
  };

  const watcher = SE.watch(update, { throttle: 100, ignore: SE.inSide });
  update();

  window.__seSortTags = {
    destroy() {
      watcher.disconnect();
      for (const el of document.querySelectorAll(`${SHELF} .${OWN}`)) el.remove();
      for (const el of document.querySelectorAll(`${SHELF} ${STEAM_TAG}[data-se-tag]`)) clear(el);
      delete window.__seSortTags;
    },
  };
})(window.__se);
