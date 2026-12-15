/*
 * A news carousel's arrows (the game page's news, client/game-page/news.js; Home's What's New,
 * client/home/stage/paged.js, which Favorites turns with too), its cards in .se-news-* (client/game-page/news.css):
 *   SE.newsCards.turn(button, root)  one page on, the way its data-dir says
 *   SE.newsCards.ends(root)          dims the arrow at either end; returns the observer to disconnect,
 *                                    made again whenever the cards are drawn again
 */
((SE) => {
  const track = (root) => root.querySelector('.se-news-track');

  function turn(button, root) {
    const box = track(root);
    // One page: the track's width (a read on a click, not per scroll)
    box.scrollBy({ left: Number(button.dataset.dir) * box.clientWidth, behavior: 'smooth' });
  }

  // An IntersectionObserver on the first and last cards (a lone card is both)
  function ends(root) {
    const box = track(root);
    const cards = box.children;
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        for (const [dir, card] of [['-1', cards[0]], ['1', cards[cards.length - 1]]]) {
          if (entry.target !== card) continue;
          root.querySelector(`.se-news-page[data-dir="${dir}"]`)?.toggleAttribute('disabled', entry.intersectionRatio > 0.95);
        }
      }
    }, { root: box, threshold: [0.95] });
    if (cards.length) io.observe(cards[0]);
    if (cards.length > 1) io.observe(cards[cards.length - 1]);
    return io;
  }

  SE.newsCards = { turn, ends };
})(window.__se);
