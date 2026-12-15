/*
 * Game page › the game's news as one carousel on top of the feed: its posts from Steam's events
 * store (partnerEventStore, the store Steam's own event pages read; the feed draws only some of
 * them, and its Featured post only for a while), newest first, a card each (picture, kind and
 * date, title), four to a view, arrows to page. A card opens the post on this page as the feed's
 * posts do (the route's event_to_show); "View all news" clicks Steam's View Latest News. The feed's
 * own copies of those posts (its Featured post, a day's news entries) are hidden
 * (data-se-in-news), and a day left with only news with them. The carousel is a piece of the
 * page's grid (layout.js sizes it).
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { appIdOf, drop, formatTime, live, own, schedule } = ns;
  const { C, esc, run } = SE;

  const CONTAINER = `.${C.ColumnContainer_Container}`;
  const SEC = '[data-se-sec="activity"]';
  const FEATURED = `${SEC} .${C.PartnerEventFeatured}`;
  const FEED_NEWS = `${SEC} [data-se-feed-list] > [data-se-kind="news"]`;
  const DAY = `${SEC} :is(.${C.AppActivityDay}, .AppActivityDay)`;
  const VIEW_ALL = `${SEC} :is(.${C.ViewLastNews}, .ViewLastNews)`;
  const ROOT = 'se-news';
  const POSTS = 12;
  // A game's posts are read again after this long (ms)
  const FRESH = 30 * 60 * 1000;

  // A card's word for each of Steam's kinds of event (SE.news.TYPE_KIND)
  const KIND = { updates: SE.t('Update [news]'), events: SE.t('Event'), streams: SE.t('Live stream'), releases: SE.t('Release'), sales: SE.t('Sale') };

  live.newsIOs ??= new Map(); // carousel → its ends' observer (Steam keeps the page you left mounted)
  live.newsCache = new Map(); // appid → { at, posts | null (loading) }

  const store = () => SE.global('partnerEventStore');

  function postOf(ev, lang) {
    const title = String(run(() => ev.GetNameWithFallback(lang)) || '').trim();
    if (!title) return null;
    const t = SE.news.publishedAt(ev);
    const date = t ? formatTime(t, { month: 'short', day: 'numeric' }) : '';
    return {
      ev,
      title,
      t,
      kind: [KIND[SE.news.TYPE_KIND[Number(ev.type)]] || SE.t('News'), date].filter(Boolean).join(' · '),
      picture: run(() => ev.GetImageURL('capsule', lang)) || run(() => ev.GetImageURL('header', lang)) || '',
    };
  }

  // The game's posts, newest first: read once (and again after FRESH), a pass asked for on arrival
  function postsOf(appid) {
    const hit = live.newsCache.get(appid);
    if (hit && Date.now() - hit.at < FRESH) return hit.posts;
    const events = store();
    if (typeof events?.LoadPartnerEventsPageable !== 'function') return null;
    live.newsCache.set(appid, { at: Date.now(), posts: hit?.posts ?? null });
    Promise.resolve(run(() => events.LoadPartnerEventsPageable(undefined, appid, 0, POSTS)))
      .then((list) => {
        const lang = SE.news.language();
        const posts = (list || []).map((ev) => postOf(ev, lang)).filter(Boolean).sort((a, b) => b.t - a.t);
        live.newsCache.set(appid, { at: Date.now(), posts });
        schedule();
      })
      .catch(() => { /* Steam's events store refused: no carousel, the feed keeps its own posts */ });
    return hit?.posts ?? null;
  }

  // A post opened on this page, as the feed's posts open (the route's event_to_show)
  function openPost(ev) {
    const main = SE.mainWindow();
    const location = main?.m_history?.location;
    if (!location?.pathname || typeof main.Navigate !== 'function') return;
    const shown = location.state;
    run(() =>
      main.Navigate(location.pathname, false, false, {
        ...(shown && typeof shown === 'object' ? shown : {}),
        event_to_show: { appid: Number(ev.appid) || undefined, eventid: ev.GID, clanSteamID: ev.clanSteamID },
      })
    );
  }

  // A post's picture; one without (a text-only post) gets the game's hero art, its copies tried in
  // turn (SE.art), so every card keeps its picture
  function cardHtml(post, i, fallback) {
    const art = post.picture
      ? `<img class="${ROOT}-img" src="${esc(post.picture)}" alt="" loading="lazy">`
      : fallback.length
        ? SE.art.tag(fallback, `${ROOT}-img ${ROOT}-img-game`)
        : '';
    const tag = i === 0 ? `<span class="${ROOT}-tag">${esc(SE.t('Latest'))}</span>` : '';
    return (
      `<button type="button" class="${ROOT}-card" data-i="${i}">` +
      `<span class="${ROOT}-art">${art}${tag}</span>` +
      `<span class="${ROOT}-kind">${esc(post.kind)}</span>` +
      `<span class="${ROOT}-title">${esc(post.title)}</span>` +
      '</button>'
    );
  }

  function headHtml(canViewAll) {
    return (
      `<span class="${ROOT}-label">${esc(SE.t('News'))}</span>` +
      (canViewAll ? `<button type="button" class="se-ach-view ${ROOT}-all">${esc(SE.t('View all news'))}</button>` : '') +
      `<button type="button" class="${ROOT}-page" data-dir="-1" aria-label="${esc(SE.t('Previous news'))}"></button>` +
      `<button type="button" class="${ROOT}-page" data-dir="1" aria-label="${esc(SE.t('Next news'))}"></button>`
    );
  }

  function onClick(e) {
    const root = e.currentTarget;
    const page = e.target.closest(`.${ROOT}-page`);
    if (page) {
      SE.newsCards.turn(page, root);
      return;
    }
    if (e.target.closest(`.${ROOT}-all`)) {
      root.closest(CONTAINER)?.querySelector(VIEW_ALL)?.click();
      return;
    }
    const card = e.target.closest(`.${ROOT}-card`);
    const post = card && root.__sePosts?.[Number(card.dataset.i)];
    if (post) openPost(post.ev);
  }

  // The arrows go dim at either end (client/shared/news-cards.js)
  function watchEnds(root) {
    live.newsIOs.get(root)?.disconnect();
    live.newsIOs.set(root, SE.newsCards.ends(root));
  }

  // The feed's own copies of the posts (its Featured post, its days' news) hidden while the
  // carousel shows; a day left with only news goes with them
  function hideFeedNews(container, on) {
    for (const el of container.querySelectorAll(`${FEATURED}, ${FEED_NEWS}`)) {
      SE.attr(el, 'data-se-in-news', on ? '' : null);
    }
    for (const day of container.querySelectorAll(DAY)) {
      const entries = day.querySelectorAll('[data-se-feed-list] > [data-se-kind]');
      const onlyNews = on && entries.length > 0 && [...entries].every((el) => el.hasAttribute('data-se-in-news'));
      SE.attr(day, 'data-se-news-day', onlyNews ? '' : null);
    }
  }

  function placeNews() {
    for (const container of document.querySelectorAll(CONTAINER)) placeNewsIn(container);
    for (const [root, io] of live.newsIOs) {
      if (root.isConnected) continue;
      io.disconnect();
      live.newsIOs.delete(root);
    }
  }

  function placeNewsIn(container) {
    let root = container.querySelector(`:scope > .${ROOT}`);
    const appid = container.querySelector(SEC) ? Number(appIdOf(container)) : 0;
    // A non-Steam game's id is no Steam app's: asked for its news, Steam answers with some other partner's
    const shortcut = appid && SE.isShortcut(run(() => SE.appStore().GetAppOverviewByAppID(appid)));
    const posts = appid && !shortcut ? postsOf(appid) : null;
    if (!posts?.length) {
      drop(root);
      hideFeedNews(container, false);
      return;
    }
    hideFeedNews(container, true);
    if (!root) {
      root = own('section', ROOT);
      root.setAttribute('aria-label', SE.t('News'));
      root.dataset.seSec = 'news'; // Game page sections can turn it off
      root.innerHTML = `<div class="${ROOT}-head"></div><div class="${ROOT}-track"></div>`;
      root.addEventListener('click', onClick);
      // A game art copy that fails moves on to the next (SE.art); load and error don't bubble
      root.addEventListener('error', SE.art.onError, true);
      root.addEventListener('load', SE.art.onLoad, true);
    }
    root.__sePosts = posts;
    const head = headHtml(Boolean(container.querySelector(VIEW_ALL)));
    const fallback = SE.run(() => SE.heroURLs(appid)) || [];
    const cards = posts.map((post, i) => cardHtml(post, i, fallback)).join('');
    const redrawn = root.__seHead !== head || root.__seCards !== cards;
    if (root.__seHead !== head) {
      root.__seHead = head;
      root.firstChild.innerHTML = head;
    }
    if (root.__seCards !== cards) {
      root.__seCards = cards;
      root.lastChild.innerHTML = cards;
    }
    // New arrows too: the last ones' disabled state went with them
    if (redrawn) watchEnds(root);
    if (root.parentElement !== container) container.append(root);
  }

  Object.assign(ns, { placeNews });
})(window.__se);
