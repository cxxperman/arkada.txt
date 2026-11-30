/*
 * A board panel of news (board.js adds it to its list): What's New, the news of your games that
 * Steam's own Home shows (SE.news, client/shared/news-feed.js), one row per item with its
 * picture, title, game and age; a row opens the item as Steam does. Not on the board until
 * turned on in the Home stage menu.
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { imgTag, ownPanel, panelMenuButton } = ns;
  const { live } = ns;

  const LIST = 30; // rows painted; the list scrolls
  const KEEP_MS = 5000; // the board repaints on every Home change: the items are read at most this often

  // SE.news tells of new items; the board repaints then. This file run again lets go first.
  live.newsOff?.();
  live.newsOff = null;
  const listen = () => {
    live.newsOff ??= SE.news?.onChange(() => ns.schedule()) || null;
  };

  // Your games' news only (Steam's official posts are the rail's Announcements'), newest first
  const cache = { at: 0, read: null };
  const read = () => {
    if (cache.read && Date.now() - cache.at < KEEP_MS) return cache.read;
    const all = SE.run(() => SE.news.items()) || { items: [], loading: false };
    const items = all.items.filter((it) => it.ev && it.kind !== 'steam').slice(0, LIST);
    cache.read = { items, loading: all.loading };
    cache.at = Date.now();
    return cache.read;
  };

  const rowHTML = (it) => {
    const meta = [it.game, it.t ? SE.ago(it.t) : ''].filter(Boolean).map(SE.esc).join(' · ');
    // Its picture, else its game's header (a news item without one names Steam's root-relative
    // copy, which this window can't load): the next tried when one fails (ownPanel's listeners)
    const appid = Number(it.ev?.appid) || 0;
    const own = /^https?:/.test(it.img || '') ? [it.img] : [];
    const urls = [...own, ...(appid ? SE.run(() => SE.headerURLs(appid, SE.appStore())) || [] : [])];
    const art = `<span class="se-hs-nart">${urls.length ? imgTag(urls, '') : ''}</span>`;
    return (
      `<div class="se-hs-nitem" role="listitem"><button type="button" class="se-hs-nmain" data-key="${SE.esc(it.key)}">` +
      `${art}<span class="se-hs-ntext"><b>${SE.esc(it.title)}</b><small>${meta}</small></span></button></div>`
    );
  };

  function paintNews(cell) {
    listen();
    const entry = ownPanel(cell, 'se-hs-news', (el, self) => {
      el.innerHTML =
        `<div class="se-hs-ohead"><span class="se-hs-nh">What's New</span>${panelMenuButton("What's New")}</div>` +
        '<div class="se-hs-list" role="list"></div>';
      el.addEventListener('click', (e) => {
        const row = e.target.closest('[data-key]');
        const it = row && self.items?.find((item) => String(item.key) === row.dataset.key);
        if (it) SE.run(() => SE.news.open(it));
      });
    });
    const { items, loading } = read();
    entry.items = items;
    const html = items.map(rowHTML).join('');
    const sig = `${loading}|${html}`;
    if (entry.sig !== sig) {
      entry.sig = sig;
      entry.el.querySelector('.se-hs-list').innerHTML =
        html || `<span class="se-hs-empty">${loading ? 'Loading news…' : 'No news from your games this week'}</span>`;
    }
    // Scrolls rather than fits: nothing to fit once measured
    return { entry, grid: entry.el.querySelector('.se-hs-list'), fit: () => {} };
  }

  /* ---------- Its place on the board (board.js) ---------- */

  ns.NEWS_PANELS = {
    whatsnew: {
      name: "What's New",
      desc: "Your games' news, as Steam's Home shows it",
      span: 4,
      opts: {},
      paint: paintNews,
    },
  };
})(window.__se);
