/*
 * A board panel that turns in pages (What's New, panels-news.js; the games', panels-favorites.js; Friend activity, panels-friends.js): its
 * heading with the count, the arrows (SE.newsCards) and the page between them ("3 / 18", a click on
 * it back to the first), and its track, filled a row at a time; the mouse wheel over it turns a page. Its look: stage-panels.css
 * (.se-hs-paged). A panel's entry (ownPanel) carries total, what the count and the pages are of.
 *   ns.paged.html(title, { prev, next, back })  the panel's markup, the arrows' words given
 *   ns.paged.wire(entry)                once built: hears the track's scrolls end, and the wheel over it
 *   ns.paged.onClick(entry, e)          true when the click was an arrow's or the page's
 *   ns.paged.place(entry, { W, cols, rows, row, gap })  the track's grid: writes only
 *   ns.paged.drawn(entry, onNear)       its children drawn anew: watched, the arrows shown; onNear(near)
 *                                       says whether the last is within a page of the one showing
 *   ns.paged.fill(entry, items, { empty, art, onMove, onNear })  the track's items ({ id, html, art }), or the
 *                                       markup `empty`; art: the selector of an item's picture, kept while
 *                                       its addresses (item.art) are; onMove() before any is moved
 *   ns.paged.toStart(entry)             back to page 1, at once
 *   ns.paged.drop()                     destroy(): every observer let go
 *   ns.paged.restartOn(entry, key)      back to page 1 when key (the panel's settings) changed since last
 * And the sizes the panels share: rowsMost(rows, px) (rows down, more in a portrait window: one per
 * px of its height, twice rows at least), height(rows, row, gap) (rows' block), fits(H, row, gap)
 * (the whole rows H holds), and ON_OFF / switches(kinds): a panel setting's On and Off choices.
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { t } = SE;

  const trackOf = (entry) => entry.el.querySelector('.se-news-track');
  const watched = new Map(); // entry → its observers

  const html = (title, { prev, next, back }) =>
    `<div class="se-hs-ohead"><span class="se-hs-nh">${SE.esc(title)}</span><span class="se-hs-ncount"></span>` +
    `<button type="button" class="se-news-page" data-dir="-1" aria-label="${SE.esc(prev)}" hidden></button>` +
    `<button type="button" class="se-hs-nat" title="${SE.esc(back)}" hidden></button>` +
    `<button type="button" class="se-news-page" data-dir="1" aria-label="${SE.esc(next)}" hidden></button>${ns.panelMenuButton(title)}</div>` +
    '<div class="se-news-track"></div>';

  const pagesOf = (entry) => Math.ceil((entry.total || 0) / (entry.perPage || 1));

  // The count, and the page showing; none for a single page
  function paint(entry) {
    SE.setText(entry.el.querySelector('.se-hs-ncount'), String(entry.total || ''));
    const pages = pagesOf(entry);
    const page = Math.min(entry.page || 1, Math.max(1, pages));
    const at = entry.el.querySelector('.se-hs-nat');
    at.hidden = pages < 2;
    at.disabled = page === 1;
    SE.setText(at, `${page} / ${pages}`);
    SE.attr(at, 'aria-label', t('Page {page} of {pages}. {next}', { page, pages, next: at.title }));
  }

  // A notch of the wheel is one page; a trackpad's many small steps add up to one first
  const NOTCH = 60; // px of wheel
  const TURN_MS = 300; // the least between two pages: a fast wheel doesn't run through them all

  function wheel(entry, track) {
    let moved = 0;
    let last = 0; // the last wheel step
    let turned = 0; // the last page turned
    return (e) => {
      // A sideways wheel scrolls the track itself; with Ctrl it's the window's zoom
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const pages = pagesOf(entry);
      if (pages < 2 || !entry.pitch) return;
      e.preventDefault();
      const { timeStamp: now } = e;
      const lines = e.deltaMode === 0 ? 1 : 40; // a wheel told in lines, as px
      if (now - last > TURN_MS || Math.sign(moved) !== Math.sign(e.deltaY)) moved = 0;
      last = now;
      if (now - turned < TURN_MS) return;
      moved += e.deltaY * lines;
      if (Math.abs(moved) < NOTCH) return;
      const page = Math.max(1, Math.min(pages, (entry.page || 1) + Math.sign(moved)));
      moved = 0;
      if (page === (entry.page || 1)) return;
      turned = now;
      track.scrollTo({ left: (page - 1) * entry.pitch, behavior: 'smooth' });
    };
  }

  // Once a scroll has ended, never as it runs: the one read of where the track is
  function wire(entry) {
    const track = trackOf(entry);
    track.addEventListener('wheel', wheel(entry, track), { passive: false });
    track.addEventListener('scrollend', () => {
      if (!entry.pitch) return;
      entry.page = Math.round(track.scrollLeft / entry.pitch) + 1;
      paint(entry);
    });
  }

  function onClick(entry, e) {
    if (e.target.closest('.se-hs-nat')) {
      trackOf(entry).scrollTo({ left: 0, behavior: 'smooth' });
      return true;
    }
    const arrow = e.target.closest('.se-news-page');
    if (arrow) SE.newsCards.turn(arrow, entry.el);
    return Boolean(arrow);
  }

  function place(entry, { W, cols, rows, row, gap }) {
    const track = trackOf(entry);
    const perPage = rows * cols;
    // The track itself flows by column, which is what pages it. Only a page's first item snaps
    // (data-se-page-start, stage-panels.css): with every column a snap point, Chromium's re-snap
    // after an item was drawn anew (a game launched, its chip) could land the track a column into
    // a page, the first column out of view
    const items = [...track.children].filter((item) => !item.classList.contains('se-hs-empty'));
    items.forEach((item, i) => {
      const at = i % perPage;
      SE.attr(item, 'data-se-page-start', at === 0);
      const column = Math.floor(i / perPage) * cols + (at % cols) + 1;
      const area = `${Math.floor(at / cols) + 1} / ${column}`;
      if (item.dataset.at === area) return;
      item.dataset.at = area;
      item.style.gridArea = area;
    });
    // The last page's last column, filled or not, so the arrows reach a whole page
    SE.cssVar(track, '--se-news-end', String(Math.max(1, Math.ceil(items.length / perPage)) * cols));
    SE.cssVar(track, '--se-news-across', String(cols));
    SE.cssVar(track, '--se-news-rows', String(rows));
    SE.cssVar(track, '--se-news-row', `${row}px`);
    entry.perPage = perPage;
    entry.pitch = W + gap;
    paint(entry);
  }

  function unwatch(entry) {
    watched.get(entry)?.forEach((observer) => observer.disconnect());
    watched.delete(entry);
  }

  function drawn(entry, onNear) {
    unwatch(entry);
    const track = trackOf(entry);
    const some = Boolean(track.firstElementChild && !track.querySelector('.se-hs-empty'));
    for (const arrow of entry.el.querySelectorAll('.se-news-page')) arrow.hidden = !some;
    if (!some) return;
    const observers = [SE.newsCards.ends(entry.el)];
    // Back on Home the track starts over, with no scroll to hear: the first in view is page 1
    const first = new IntersectionObserver((seen) => {
      if (seen[seen.length - 1].intersectionRatio < 0.95) return;
      entry.page = 1;
      paint(entry);
    }, { root: track, threshold: [0.95] });
    first.observe(track.firstElementChild);
    observers.push(first);
    if (onNear) {
      const last = new IntersectionObserver((seen) => onNear(seen[seen.length - 1].isIntersecting), {
        root: track,
        rootMargin: '0px 100% 0px 0px',
      });
      last.observe(track.lastElementChild);
      observers.push(last);
    }
    watched.set(entry, observers);
  }

  // entry.drawn: what's in the track. The items that didn't change stay, one that did keeps its loaded picture
  function fill(entry, items, { empty, art: picked, onMove, onNear }) {
    const track = trackOf(entry);
    const before = entry.drawn || new Map(); // id → { html, art, node }
    if (!items.length) {
      if (entry.empty === empty) return;
      entry.empty = empty;
      entry.drawn = new Map();
      onMove?.();
      track.innerHTML = empty;
      drawn(entry);
      return;
    }
    entry.empty = null;
    const next = new Map();
    const holder = document.createElement('template');
    for (const { id, html, art } of items) {
      const old = before.get(id);
      let node = old?.node;
      if (!old || old.html !== html) {
        holder.innerHTML = html;
        node = holder.content.firstElementChild;
        const picture = old?.art === art && old.node.querySelector(picked);
        if (picture) node.querySelector(picked)?.replaceWith(picture);
      }
      next.set(id, { html, art, node });
    }
    entry.drawn = next;
    const nodes = [...next.values()].map(({ node }) => node);
    const { children } = track;
    if (children.length === nodes.length && nodes.every((node, i) => node === children[i])) return;
    onMove?.();
    // Only the ones in another place are moved: a panel on a later page stays there
    nodes.forEach((node, i) => {
      if (children[i] === node) return;
      if (children[i] && !nodes.includes(children[i])) children[i].replaceWith(node);
      else track.insertBefore(node, children[i] || null);
    });
    while (children.length > nodes.length) track.lastElementChild.remove();
    drawn(entry, onNear);
  }

  function toStart(entry) {
    trackOf(entry).scrollLeft = 0;
    entry.page = 1;
  }

  const drop = () => [...watched.keys()].forEach(unwatch);

  function restartOn(entry, key) {
    if (entry.restartKey !== undefined && entry.restartKey !== key) toStart(entry);
    entry.restartKey = key;
  }

  const rowsMost = (rows, px) => (innerHeight > innerWidth ? Math.max(rows * 2, Math.floor(innerHeight / px)) : rows);
  const height = (rows, row, gap) => rows * row + (rows - 1) * gap;
  const fits = (H, row, gap) => Math.max(1, Math.floor((H + 1 + gap) / (row + gap)));
  const ON_OFF = [['on', t('On')], ['off', t('Off')]];
  const switches = (kinds) => Object.fromEntries(Object.keys(kinds).map((kind) => [kind, ON_OFF]));

  ns.paged = { html, wire, onClick, place, drawn, fill, toStart, drop, restartOn, rowsMost, height, fits, ON_OFF, switches };
})(window.__se);
