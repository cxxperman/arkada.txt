/*
 * A Library cover's hover card (Home's shelves, a collection's page): the theme's own game card
 * (SE.gameCard, client/shared/game-card.js: the one the Home stage's capsules open), in place of Steam's
 * (hidden, client/home/shelf-hover.css), so every cover opens the same card. The card closes
 * itself once the pointer is anywhere else; here it also closes:
 *   - while the page scrolls: placed once, it would stay where the cover was, and no cover opens
 *     one until the pointer moves after the scroll;
 *   - after a choice in one of the theme's popups (a shelf's sort picker, SE.placePop's
 *     .se-placed), until the pointer moves: the cover under the pointer would open its card
 *     though the pointer never moved.
 */
((SE) => {
  window.__seShelfHover?.destroy();
  const { C } = SE;

  // Not a Downloads row's art (InDownloads): the row already says what the card would
  const COVER = `.${C.LibraryItemBox}:not(.${C.InDownloads})`;
  const gameCard = () => SE.gameCard;

  let still = true; // the pointer has moved since the last scroll or choice
  const onOver = (event) => {
    if (!still) return;
    const cover = event.target instanceof Element ? event.target.closest(COVER) : null;
    if (!cover || cover === gameCard()?.current()) return; // a move between its own parts
    const app = SE.appOf(cover, { live: true });
    if (app) gameCard()?.enter(cover, app);
  };

  const SCROLL_QUIET_MS = 200;
  let scrollTimer = 0;
  const onScroll = () => {
    gameCard()?.leave();
    still = false;
    clearTimeout(scrollTimer);
    // Debounced: the spell ends a moment after the last scroll event
    scrollTimer = setTimeout(() => {
      scrollTimer = 0;
      held = null;
    }, SCROLL_QUIET_MS);
  };

  let held = null; // where the pointer was at the choice: { x, y }
  const onChoose = (event) => {
    if (!(event.target instanceof Element) || !event.target.closest('.se-placed')) return;
    held = { x: event.clientX, y: event.clientY };
    still = false;
    gameCard()?.leave();
  };
  // A pointermove comes too when the page changes under a pointer standing still: a few px off
  // the choice's place is a move
  const onMove = (event) => {
    if (still || scrollTimer) return;
    if (held && Math.abs(event.clientX - held.x) + Math.abs(event.clientY - held.y) < 4) return;
    held = null;
    still = true;
    onOver(event);
  };

  document.addEventListener('pointerover', onOver, true);
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  document.addEventListener('click', onChoose, true);
  document.addEventListener('pointermove', onMove, { capture: true, passive: true });

  window.__seShelfHover = {
    destroy() {
      document.removeEventListener('pointerover', onOver, true);
      document.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('click', onChoose, true);
      document.removeEventListener('pointermove', onMove, { capture: true });
      clearTimeout(scrollTimer);
      gameCard()?.leave();
      delete window.__seShelfHover;
    },
  };
})(window.__se);
