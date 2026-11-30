/*
 * A Home shelf's hover card (Steam's AppPortraitHover, in its HoverPosition popover; drawn by
 * client/shared/hover-cards.css): resting on a cover opens it sideways into its card, the covers
 * on that side sliding away to make the room and the shelf's others stepping back
 * (client/home/shelf-hover.css).
 *
 * The card is pinned to the cover in the window (position: fixed, --se-shelf-x / -y / -h in a
 * rule of the card's own, setPlace), not left where Steam puts it: Steam places it again on every render of the card, by
 * its own target a few px off the cover. The cover entered holds still at once (its hover lift
 * off, data-se-still), so one read of it, as the pointer enters, gives where the card goes; its
 * side (data-se-shelf-hot) follows Steam's rule (right while the window has room), moved left
 * when it would run past the shelf, over the Friends column. The place goes to the card once it
 * shows the entered cover's game: Steam keeps the last cover's card up a moment after the pointer
 * moves on, and placed at once it lay over the new cover with the wrong game.
 */
((SE) => {
  window.__seShelfHover?.destroy();
  const { C } = SE;

  // A shelf's cover box (LibraryItemBox): the grid's cells around it are display: contents
  const SHELF = `.${C.Showcase}`;
  const COVER = `${SHELF} .${C.LibraryItemBox}`;
  const HOVER = `.${C.HoverPosition}`;
  const CARD = `.${C.AppPortraitHover}`;
  const HOT = 'data-se-shelf-hot';
  const STILL = 'data-se-still';
  const PEEK = 'data-se-peek';
  const PEEKED = 'data-se-peeked';
  /*
   * The card's place (--se-shelf-x / -y / -h) in a rule of its own, aimed at Steam's card only:
   * set on <html>, every element inherited them, and each cover entered restyled the whole
   * window (thousands of covers on a big shelf)
   */
  const placeSheet = document.createElement('style');
  placeSheet.id = 'se-shelf-place';
  document.head.append(placeSheet);
  const setPlace = (x, y, h) => {
    const text = x == null ? '' : `${CARD}{--se-shelf-x:${x}px;--se-shelf-y:${y}px;--se-shelf-h:${h}px}`;
    if (placeSheet.textContent !== text) placeSheet.textContent = text;
  };
  // Steam's rule (sp.js, the hover's placement): 8 px off, 10 px allowed past the window's edge
  const DISTANCE = 8;
  const ALLOWANCE = 10;
  const root = document.documentElement;

  let hot = null; // the cover under the pointer
  let hotPlace = null; // where hot's card goes, read as the pointer entered: { x, y, h, side, game }
  let open = null; // the cover the card is placed on
  let openSide = null; // its card's side, marked on Steam's popover (HOT) and the open shelf (PEEK)
  let peek = null; // { shelf, box, slid }: the shelf opened while the card shows
  let cardWidth = 0; // --se-hc-width, read once
  // The hot cover's row, read as the pointer enters (setHot): { item, contents, options }. The
  // watch pass that opens the shelf (sync) runs while Steam builds the card, where a style read
  // paid its style pass
  let hotRow = null;

  /*
   * The covers on the card's side slide away by its width: only those in the open cover's row
   * (an expanded shelf's grid row, [role="row"]; a carousel's list), each as a whole (its box and
   * what sits under it, the friends badge). A grid cell is display: contents, so its children
   * move; a carousel item moves itself. Animated here (translate, held at its end), not by CSS
   * transitions, which would take over Steam's own on those elements.
   */
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const itemOf = (box) => {
    let item = box;
    while (item.parentElement && !item.matches('[role="listitem"]') && !item.parentElement.matches('[role="row"]')) {
      item = item.parentElement;
    }
    return item.parentElement ? item : null;
  };

  // A row's items are all one kind: a grid's cells (display: contents) or a carousel's items
  const movers = (item, contents) => (contents ? [...item.children] : [item]);

  // The tokens read once (a style read as a cover is entered paid Steam's pending style pass)
  let tokens = null;
  const timing = () => {
    if (!tokens) {
      const style = getComputedStyle(root);
      tokens = {
        duration: parseFloat(style.getPropertyValue('--se-dur-slower')) * 1000 || 500,
        easing: style.getPropertyValue('--se-ease').trim() || 'ease-out',
      };
    }
    const still = reduced.matches || SE.settings?.get('motion') === 'reduced';
    return { duration: still ? 0 : tokens.duration, easing: tokens.easing };
  };


  const slide = (items, dx, { contents, options }) =>
    items.flatMap((item) => movers(item, contents)).map((el) =>
      el.animate([{ translate: '0px 0px' }, { translate: `${dx}px 0px` }], options));

  // Back to place, then let go of the held end
  const slideBack = (animations) => {
    for (const animation of animations) {
      animation.onfinish = () => animation.cancel();
      animation.reverse();
    }
  };

  // at once: back in place without the slide (the page scrolled, so Steam closed the card)
  const clearPeek = (atOnce = false) => {
    if (!peek) return;
    peek.shelf.removeAttribute(PEEK);
    peek.box.removeAttribute(PEEKED);
    if (atOnce) for (const animation of peek.slid) animation.cancel();
    else slideBack(peek.slid);
    peek = null;
  };

  // The open cover takes the card's room in its row
  const setPeek = (box) => {
    if (peek?.box === box) return;
    clearPeek();
    const shelf = box.closest(`.${C.Showcase}`);
    const row = box === hot ? hotRow : null;
    let slid = [];
    if (row?.item.isConnected) {
      const peers = [...row.item.parentElement.children];
      const at = peers.indexOf(row.item);
      const after = openSide === 'right';
      slid = slide(after ? peers.slice(at + 1) : peers.slice(0, at), after ? cardWidth : -cardWidth, row);
    }
    shelf.setAttribute(PEEK, openSide || '');
    box.setAttribute(PEEKED, '');
    peek = { shelf, box, slid };
  };

  let placing = null; // SE.rectsOf's handle while hot's place waits for the next rendering

  const releaseHot = () => {
    placing?.cancel();
    placing = null;
    hot?.removeAttribute(STILL);
    hot = null;
    hotPlace = null;
    hotRow = null;
  };

  const clearHot = () => {
    releaseHot();
    open = null;
    openSide = null;
    stamp();
    setPlace(null);
    clearPeek();
  };

  // The card goes to hot's place
  const openHot = () => {
    if (open === hot || !hotPlace) return;
    open = hot;
    setPlace(hotPlace.x, hotPlace.y, hotPlace.h);
    openSide = hotPlace.side;
    stamp();
  };

  // The game a card or cover is drawn for (live: Steam may redraw the same card for the next game)
  const gameOf = (el) => SE.appOf(el, { live: true })?.appid;

  /*
   * The card's place, from the cover entered, held still first so it's read where it stays. Read
   * from the next rendering (SE.rectsOf): read at once, the still mark's style pass and a layout of
   * all of Home were paid then, per cover entered and after each scroll
   */
  const setHot = (cover) => {
    releaseHot();
    hot = cover;
    cover.setAttribute(STILL, '');
    const shelf = cover.closest(`.${C.Showcase}`);
    if (!shelf) return;
    placing = SE.rectsOf([cover, shelf], ([box, shelfBox]) => {
      placing = null;
      if (hot !== cover || !cover.isConnected || !box || !shelfBox) return;
      placeHot(cover, box, shelfBox);
      // No card up: placed now, before Steam draws one; else once the card shows this game (sync)
      if (!shownCard()) openHot();
      else sync();
    });
  };

  const placeHot = (cover, box, shelf) => {
    cardWidth ||= parseFloat(getComputedStyle(root).getPropertyValue('--se-hc-width')) || 320;
    const end = box.right + DISTANCE + cardWidth;
    const right = end - innerWidth <= ALLOWANCE && box.right + cardWidth <= shelf.right;
    const item = itemOf(cover);
    hotRow = item && {
      item,
      // A carousel's item moves itself; a grid's cell (display: contents) moves its children
      contents: item.parentElement.matches('[role="row"]'),
      options: { ...timing(), fill: 'forwards' },
    };
    hotPlace = {
      x: right ? box.right : box.left - cardWidth,
      y: box.top,
      h: box.height,
      side: right ? 'right' : 'left',
      game: gameOf(cover),
    };
  };

  // The cover the pointer last came onto during a scroll (Steam's page moving under it fires the
  // pointer's events), taken up once the scroll ends
  let pending = null;

  const enter = (cover) => {
    if (cover === hot) return;
    if (cover && !cover.closest(`.${C.Reordering}`)) setHot(cover);
    else if (hot) {
      releaseHot();
      sync();
    }
  };

  const onOver = (event) => {
    const cover = event.target instanceof Element ? event.target.closest(COVER) : null;
    if (scrollTimer || held) {
      pending = cover;
      return;
    }
    enter(cover);
  };

  /*
   * A game without screenshots: Steam fills the card with its small store capsule, crude once
   * stretched to the card. Its library hero (wide art made to be cropped) goes over it, through
   * its copies (SE.heroURLs, SE.art); if none loads, the capsule stays.
   */
  const BANNER = `.${C.ScreenshotCrossfade}`;
  const FALLBACK = `.${C.NoScreenshotFallbackWrapper}`;
  const heroed = new WeakSet(); // cards given their hero
  const giveHero = (card, cover) => {
    if (heroed.has(card)) return;
    const banner = card.querySelector(BANNER);
    if (!banner?.querySelector(FALLBACK)) return;
    heroed.add(card);
    const appid = SE.appOf(cover)?.appid;
    const urls = appid ? SE.heroURLs(appid) : [];
    if (!urls?.length) return;
    const img = SE.art.img(urls, 'se-shelf-hero', () => img.remove());
    banner.append(img);
  };

  const shownCard = () => [...document.querySelectorAll(HOVER)].map((el) => el.querySelector(CARD)).find(Boolean);

  /*
   * The shelf opens while the card is up for the cover under the pointer; the card keeps its place
   * as it fades, and while it still shows the last cover's game (a game unknown on either side
   * counts as the same, as before)
   */
  const sync = () => {
    const card = shownCard();
    const game = card && hotPlace?.game != null ? gameOf(card) : null;
    if (card && hot?.isConnected && hotPlace && !scrollTimer && (game == null || game === hotPlace.game)) {
      openHot();
      setPeek(hot);
      giveHero(card, hot);
    } else clearPeek();
    if (!card && !hot && openSide) clearHot();
  };

  const watcher = SE.watch(sync);
  /*
   * The card's state on Steam's popover (shelf-hover.css): its side, and the page scrolling or a
   * choice holding the cards (faded). A popover mounting meanwhile is marked in the same task,
   * before it paints (sync, scoped to the popovers), or Steam's own card would show for a frame.
   * On <html>, each mark restyled the whole window, per cover entered and per scroll
   */
  let scrollingNow = false;
  let heldNow = false;
  const stamp = () => {
    for (const pop of document.querySelectorAll(HOVER)) {
      SE.attr(pop, HOT, openSide);
      SE.attr(pop, 'data-se-shelf-scrolling', scrollingNow ? '' : null);
      SE.attr(pop, 'data-se-shelf-held', heldNow ? '' : null);
    }
  };
  const stamper = SE.watch(stamp, { sync: true, scope: HOVER });
  document.addEventListener('pointerover', onOver, true);

  /*
   * Scrolling: a quiet spell, until the page has been still for SCROLL_QUIET_MS. The shelf closes
   * at once and no cover opens meanwhile; every card is faded out (data-se-shelf-scrolling on
   * <html>, shelf-hover.css): Steam keeps its card up while the page moves, left where the cover
   * was. The card of the cover left behind stays hidden (data-se-gone) until Steam removes it; the
   * cover under the pointer once still is taken up then, and opens a card of its own.
   */
  const SCROLL_QUIET_MS = 200;
  let scrollTimer = 0;
  // Cards hidden here, cleared by destroy() (a card Steam keeps would stay hidden)
  const gone = new Set();
  const onScroll = (e) => {
    // Only where shelves scroll (the page round them, or a shelf's own row): on <html> it
    // restyles the document, a big List view's thousand rows included, twice a scroll (looked
    // for once per spell)
    if (!scrollTimer && (e.target.querySelector?.(SHELF) || e.target.closest?.(SHELF))) {
      scrollingNow = true;
      stamp();
    }
    clearTimeout(scrollTimer);
    // Debounced: the spell ends a moment after the last scroll event
    scrollTimer = setTimeout(() => {
      scrollTimer = 0;
      scrollingNow = false;
      stamp();
      // The pointer stayed put while the page moved under it: the cover it came onto then
      // (its entering came during the spell, and comes no more; no hit test, which lays out)
      const cover = pending?.isConnected ? pending : null;
      pending = null;
      enter(cover);
    }, SCROLL_QUIET_MS);
    if (!peek && !hot) return;
    for (const card of gone) if (!card.isConnected) gone.delete(card); // Steam removed it
    for (const card of document.querySelectorAll(`${HOVER} ${CARD}`)) {
      card.setAttribute('data-se-gone', '');
      gone.add(card);
    }
    clearPeek(true);
    clearHot();
  };
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });

  /*
   * A choice in one of the theme's popups (a shelf's sort picker, SE.placePop's .se-placed) closes
   * it over the covers, and the cover under the pointer would open its card though the pointer
   * never moved: the cards stay faded (data-se-shelf-held, shelf-hover.css) and no cover opens
   * until the pointer moves, then the cover under it is taken up.
   */
  let held = null; // where the pointer was at the choice: { x, y }
  const onChoose = (event) => {
    if (!(event.target instanceof Element) || !event.target.closest('.se-placed')) return;
    held = { x: event.clientX, y: event.clientY };
    pending = null;
    heldNow = true;
    stamp();
    clearPeek(true);
    clearHot();
  };
  // A pointermove comes too when the page changes under a pointer standing still: a few px off
  // the choice's place is a move
  const onMove = (event) => {
    if (!held || Math.abs(event.clientX - held.x) + Math.abs(event.clientY - held.y) < 4) return;
    held = null;
    heldNow = false;
    stamp();
    const cover = pending?.isConnected ? pending : null;
    pending = null;
    enter(cover);
  };
  document.addEventListener('click', onChoose, true);
  document.addEventListener('pointermove', onMove, { capture: true, passive: true });
  const onResize = () => {
    cardWidth = 0;
    tokens = null;
  };
  addEventListener('resize', onResize);

  window.__seShelfHover = {
    destroy() {
      watcher.disconnect();
      stamper.disconnect();
      document.removeEventListener('pointerover', onOver, true);
      document.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('click', onChoose, true);
      document.removeEventListener('pointermove', onMove, { capture: true });
      clearTimeout(scrollTimer);
      heldNow = false;
      scrollingNow = false;
      for (const card of gone) card.removeAttribute('data-se-gone');
      gone.clear();
      removeEventListener('resize', onResize);
      clearHot();
      placeSheet.remove();
      delete window.__seShelfHover;
    },
  };
})(window.__se);
