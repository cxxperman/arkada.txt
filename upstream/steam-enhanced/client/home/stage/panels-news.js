/*
 * A board panel of news (board.js adds it to its list): What's New, your games' news as Steam's own
 * Home row has it (SE.news, client/shared/news-feed.js; the list is the theme's News Hub feed,
 * client/home/news-hub.js), as the game page's news cards
 * (client/game-page/news.css) made small: a picture, its age on it, beside the game and the title,
 * four down (eight or more in a portrait window, by its height) and 2, 4 or 6 across by the panel's width, newest across the rows, in pages (paged.js).
 * A card opens the item as Steam does; its right-click menu shows less or more from
 * its game (Steam's own choice). On the board by default (board.js).
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { imgTag, live, ownPanel, paged } = ns;
  const { t } = SE;

  const KEEP_MS = 5000; // the board repaints on every Home change: the items are read at most this often

  // SE.news tells of new items; the board repaints then. This file run again lets go first.
  live.newsOff?.();
  live.newsOff = null;
  const listen = () => {
    live.newsOff ??= SE.news?.onChange(() => {
      cache.read = null;
      ns.schedule();
    }) || null;
  };

  // The kinds of post its ⋯ menu turns on and off: a live stream counts as an event, any other type
  // as news. By Steam's type alone, which the feed's list has before a post is loaded
  const KINDS = { updates: t('Updates'), releases: t('Releases'), sales: t('Sales'), events: t('Events'), news: t('News') };
  const kindOf = (type) => {
    const kind = SE.news.TYPE_KIND[type];
    return kind === 'streams' ? 'events' : KINDS[kind] ? kind : 'news';
  };
  const panel = () => ns.panelOf('whatsnew');
  const kindsOff = () => Object.keys(KINDS).filter((kind) => panel()?.opts[kind] === 'off');
  const wants = (type) => panel()?.opts[kindOf(type)] !== 'off';
  const more = () => window.__seNewsHub?.more(wants);

  // Your games' news only (Steam's official posts are the rail's Announcements'), newest first
  const cache = { at: 0, read: null, off: '' };
  const read = () => {
    const off = kindsOff().join();
    if (cache.read && cache.off === off && Date.now() - cache.at < KEEP_MS) return cache.read;
    cache.off = off;
    const all = SE.run(() => SE.news.items()) || { items: [], loading: false };
    // A game shown more leads, as in the feed
    const items = all.items
      .filter((it) => it.ev && it.kind !== 'steam' && wants(Number(it.ev.type)))
      .map((it) => ({ it, rank: it.t + (window.__seNewsHub?.lead(it.ev.appid) || 0) }))
      .sort((a, b) => b.rank - a.rank)
      .map(({ it }) => it);
    // The week's: the ones loaded, and those the feed has only listed yet
    const hub = window.__seNewsHub;
    const waiting = (!all.loading && hub?.waiting(wants)) || 0;
    cache.read = {
      items,
      cards: items.map(cardOf),
      total: items.length + waiting,
      loading: all.loading || Boolean(hub?.retrying) || (waiting > 0 && !hub.error),
      failed: Boolean(hub?.error),
    };
    cache.at = Date.now();
    return cache.read;
  };

  // Its picture, else its game's header (a news item without one names Steam's root-relative copy,
  // which this window can't load): the next tried when one fails (ownPanel's listeners)
  const cardOf = (it) => {
    const appid = Number(it.ev?.appid) || 0;
    const own = /^https?:/.test(it.img || '') ? [it.img] : [];
    const urls = [...own, ...(appid ? SE.run(() => SE.headerURLs(appid, SE.appStore())) || [] : [])];
    const app = appid ? ns.appById(appid) : null;
    const icons = (app && SE.run(() => SE.iconURLs(app))) || [];
    const html =
      `<button type="button" class="se-news-card" data-key="${SE.esc(it.key)}">` +
      `<span class="se-news-art">${urls.length ? imgTag(urls, 'se-news-img') : ''}<span class="se-news-tag"></span></span>` +
      `<span class="se-news-kind">${icons.length ? imgTag(icons, 'se-hs-nicon') : ''}<span>${SE.esc(it.game)}</span></span><span class="se-news-title">${SE.esc(it.title)}</span></button>`;
    return { id: it.key, html, art: urls.join() };
  };

  // Four down, and across by the panel's width: 2, 4 or 6 for 4, 8 or 12 of the board's columns,
  // fewer where a card would be narrower than CARD_W. A row is as tall as its picture (two fifths
  // of the card wide, 128 px at most); a shorter panel shrinks it to its words, then drops rows
  const CARD_W = 230;
  const rowsMost = () => paged.rowsMost(4, 240);
  const GAP = 16; // stage-panels.css: the gap between columns (--se-space-4)
  const ROW_GAP = 12; // and between rows (--se-space-3)
  const WORDS = 58; // a card's kind and two lines of title
  const PICTURE = 72;
  const across = (width) =>
    Math.max(1, Math.min(Math.floor((panel()?.span || 4) / 2), Math.floor((width + GAP) / (CARD_W + GAP))));
  const rowH = (width) => {
    const cols = across(width);
    const picture = ((width - GAP * (cols - 1)) / cols) * 0.4 * (9 / 16);
    return Math.max(WORDS, Math.min(PICTURE, Math.floor(picture)));
  };
  // The rows its items fill (all of them until the news is in)
  const rowsFilled = (width) => Math.min(rowsMost(), Math.ceil(read().items.length / across(width)) || rowsMost());

  // The track's own size (tray.js fitGrids): writes only
  function fitNews(entry, { W, H }) {
    if (!(W > 0 && H > 0)) return;
    let rows = rowsMost();
    while (rows > 1 && paged.height(rows, WORDS, ROW_GAP) > H + 1) rows--;
    const row = Math.min(rowH(W), Math.floor((H + 1 - (rows - 1) * ROW_GAP) / rows));
    paged.place(entry, { W, cols: across(W), rows, row, gap: GAP });
  }

  // A card's right-click menu: Steam's show less / more from its game, or back to usual
  function onNewsMenu(e, items) {
    const card = e.target.closest('[data-key]');
    const it = card && items?.find((item) => String(item.key) === card.dataset.key);
    const choice = it && SE.layer?.menu && SE.run(() => SE.news.priority(it));
    if (!choice) return;
    e.preventDefault();
    e.stopPropagation();
    const name = it.game || t('this game');
    const rows = [];
    if (choice.less) rows.push({ label: t('Show less from {name}', { name }), hint: t('Only its release, major updates and DLC'), icon: '--se-icon-minus', run: choice.less });
    if (choice.more) rows.push({ label: t('Show more from {name}', { name }), hint: t('Its posts come sooner'), icon: '--se-icon-plus', run: choice.more });
    if (choice.usual) rows.push({ label: t('Show {name} as usual', { name }), hint: t('No longer less or more'), icon: '--se-icon-restore', run: choice.usual });
    // From the keyboard's menu key the event may have no pointer: the menu opens on the card
    const r = card.getBoundingClientRect();
    const [x, y] = e.clientX || e.clientY ? [e.clientX, e.clientY] : [r.left, r.bottom];
    live.newsMenu?.release();
    live.newsMenu = SE.layer.menu(rows, (w, h) => ({
      left: Math.max(0, Math.min(x, innerWidth - w)),
      top: y + h <= innerHeight ? y : Math.max(0, y - h),
    }));
  }

  /*
   * The feed's next batch is asked for once the last card is within a page of the one showing.
   * entry.near keeps it, for a batch that brought nothing to show (drawCards asks again; the feed
   * stops at its end).
   */
  function onNear(entry, near) {
    entry.near = near;
    if (near) more();
  }

  // The cards, those already drawn keeping their place and picture (last session's, as the new come in)
  function drawCards(entry, track, { cards, loading, failed }) {
    // None loaded of the kinds on: the feed may have some listed
    if (!cards.length) more();
    const none = failed
      ? t("Couldn't load your games' news")
      : kindsOff().length ? t('No news of the kinds turned on this week') : t('No news from your games this week');
    const last = track.lastElementChild;
    paged.fill(entry, cards, {
      empty: `<span class="se-hs-empty">${SE.esc(loading ? t('Loading news…') : none)}</span>`,
      art: '.se-news-img',
      onNear: (near) => onNear(entry, near),
    });
    if (track.lastElementChild !== last) entry.near = false; // told anew
    else if (entry.near) more();
  }

  function paintNews(cell) {
    listen();
    const entry = ownPanel(cell, 'se-hs-news se-hs-paged', (el, self) => {
      el.innerHTML = paged.html(t("What's New"), { prev: t('Newer news'), next: t('Older news'), back: t('Back to the newest') });
      paged.wire(self);
      el.addEventListener('click', (e) => {
        if (paged.onClick(self, e)) return;
        const card = e.target.closest('[data-key]');
        const it = card && self.items?.find((item) => String(item.key) === card.dataset.key);
        if (it) SE.run(() => SE.news.open(it));
      });
      el.addEventListener('contextmenu', (e) => onNewsMenu(e, self.items));
    });
    const { items, total } = read();
    entry.items = items;
    entry.total = total;
    const track = entry.el.querySelector('.se-news-track');
    drawCards(entry, track, read());
    // Kinds turned on or off: from the first page again
    paged.restartOn(entry, cache.off);
    // The ages change by the minute: their words alone, so the cards keep their place and pictures.
    // Without "ago" ("9 h"): the tag covers less of the picture
    track.querySelectorAll('.se-news-tag').forEach((tag, i) => {
      SE.setText(tag, items[i]?.t ? SE.ago(items[i].t).replace(/ ago$/, '') : '');
    });
    return { entry, grid: track, fit: fitNews };
  }

  /*
   * Steam's What's New settings, opened by its own What's New row (a React component Steam's
   * Home keeps mounted under the stage; the dialog itself isn't exported). It reads only the
   * clicked element's window from the event.
   */
  const STEPS = 3000;
  function steamRow() {
    const stack = [SE.liveFiber(live.scope)?.child];
    for (let i = 0; stack.length && i < STEPS; i++) {
      const fiber = stack.pop();
      if (!fiber) continue;
      if (typeof fiber.stateNode?.OpenWhatsNewSettings === 'function') return fiber.stateNode;
      stack.push(fiber.sibling, fiber.child);
    }
    return null;
  }
  function settingsLink() {
    const row = steamRow();
    return row && {
      name: t("What's New settings"),
      icon: 'sliders',
      run: () => row.OpenWhatsNewSettings({ currentTarget: document.body }),
    };
  }

  /* ---------- Its place on the board (board.js) ---------- */

  ns.NEWS_PANELS = {
    whatsnew: {
      name: t("What's New"),
      desc: t("Your games' news, as Steam's Home shows it"),
      span: 4,
      opts: paged.switches(KINDS),
      labels: KINDS,
      icons: { updates: 'workshop', releases: 'games', sales: 'tag', events: 'calendar', news: 'news' },
      brief: () => String(read().total || ''), // how many: the heading and the folded board
      link: settingsLink,
      // The height its cards take in a panel this wide, up to `most` (boardIdeal)
      ideal: (width, most) => Math.min(most, paged.height(rowsFilled(width), rowH(width), ROW_GAP)),
      share: 0.5, // of the room under the header: four rows need more than the board's own (boardShare)
      paint: paintNews,
    },
  };
})(window.__se);
