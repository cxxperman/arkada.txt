/*
 * A game's hover card beside a capsule of Home's board (Favorites, panels-favorites.js), a picture
 * in Friend activity (panels-friends.js) or a Library cover (client/home/shelf-hover.js, in place of
 * Steam's): one card for every game everywhere. Its screenshots one after another (the game's art
 * until the first is in, or without any), the name, the play time, a download under way, friends in
 * the game. It takes no pointer; its look: game-card.css (.se-game-card).
 *   SE.gameCard.enter(el, app, { store })  the pointer or the focus is on el, the game's capsule; a
 *                               game with no library entry (Friend activity's, a DLC) as { appid,
 *                               display_name, art: its addresses, note: its line in place of the play
 *                               time, "Not in your library" by default }. store: the game as the
 *                               Store's hover shows it (a game page's feed rows): its reviews and
 *                               release date as the tiles, its short description, tags and the
 *                               friends who own it, read from Steam while the card waits to open
 *   SE.gameCard.leave()         off it, or it moved, was pressed or is gone: closed at once. The
 *                               card also closes itself once the pointer is anywhere else in the
 *                               window, or the window loses focus: a capsule replaced under it tells
 *                               no one
 *   SE.gameCard.current()       the capsule entered (null: none): a caller skips its lookup on it
 *   SE.gameCard.use(reads)     Home's stage hands over what it reads a game's with
 *                               ({ playtimeOf, hours, mediaOf, wideURLs }; client/home/stage/main.js),
 *                               null when it goes; no card opens without them
 */
((SE) => {
  // Run again (a dev reload of this file alone): the stage's reads carry over, it hands them once
  const kept = SE.gameCard?.kept?.() || null;
  window.__seGameCard?.destroy();
  const { run, t } = SE;

  const DELAY_MS = 300; // a cover's (Steam's hoverDelay)
  const GAP = 8; // off the capsule, as Steam's
  const EDGE = 12; // and off the window's edge
  const FACES = 4;
  const SHOT_MS = 2000; // each screenshot's turn
  const STORE_WAIT_MS = 1200; // the most a store card waits for Steam's answers past its delay
  const TAGS = 4;

  let reads = kept;
  let on = null; // the capsule entered
  let card = null;
  let timer = 0;
  let turns = 0; // the timer of the next screenshot

  const friendsIn = (appid) =>
    (run(() => SE.global('friendStore', (f) => typeof f.GetFriendsInGame === 'function').GetFriendsInGame(appid)) || [])
      .filter((friend) => friend && !friend.is_blocked);

  function tiles(app) {
    if (app.art) return `<span class="se-game-card-none">${SE.esc(app.note || t('Not in your library'))}</span>`;
    const { forever, recent } = reads.playtimeOf(app);
    const lines = [[t('Last two weeks'), recent], [t('Total'), forever]].filter(([, minutes]) => minutes > 0);
    if (!lines.length) return `<span class="se-game-card-none">${SE.esc(t('Not played yet'))}</span>`;
    return lines.map(([label, minutes]) => `<span class="se-game-card-tile"><b>${SE.esc(reads.hours(minutes))}</b>${SE.esc(label)}</span>`).join('');
  }

  function downloading(app) {
    const now = SE.downloadFeed?.overview;
    if (Number(now?.update_appid) !== app.appid) return '';
    const percent = Number(now.overall_percent_complete);
    return `<span class="se-game-card-line">${SE.esc(Number.isFinite(percent) ? t('Downloading · {n}%', { n: Math.floor(percent) }) : t('Downloading'))}</span>`;
  }

  function friends(app) {
    const list = friendsIn(app.appid);
    if (!list.length) return '';
    const faces = list
      .map((friend) => run(() => friend.persona.avatar_url_medium))
      .filter(Boolean)
      .slice(0, FACES)
      .map((url) => SE.art.tag([url], ''))
      .join('');
    return (
      '<span class="se-game-card-friends"><i></i>' +
      `<span>${SE.esc(t.n(list.length, '{n} friend playing', '{n} friends playing'))}</span>${faces}</span>`
    );
  }

  /* ---------- A game as the Store's hover shows it (enter's store) ---------- */

  // Steam's ELanguage order: the language name its Store calls take
  const LANGUAGES = [
    'english', 'german', 'french', 'italian', 'koreana', 'spanish', 'schinese', 'tchinese', 'russian',
    'thai', 'japanese', 'portuguese', 'polish', 'danish', 'dutch', 'finnish', 'norwegian', 'swedish',
    'hungarian', 'czech', 'romanian', 'turkish', 'brazilian', 'bulgarian', 'greek', 'arabic',
    'ukrainian', 'latam', 'vietnamese', 'indonesian',
  ];
  const sourceOf = (fn) => Function.prototype.toString.call(fn);
  const friendsApp = () => SE.global('g_FriendsUIApp', (a) => a.FriendStore);
  const connection = () => {
    const a = friendsApp();
    return run(() => a.CMInterface) || run(() => a.m_CMInterface);
  };
  const exportsOf = (id, req) => Object.values(run(() => req(id)) || {});

  // Steam's Store tag names (id → name): its own GetTagList call, once a session
  let tagNames = null;
  function tagNamesOf() {
    tagNames ??= (async () => {
      const fetchTags = SE.findModule('game-card:tag-names', (src, id, req) =>
        src.includes('LocalizedTagNames')
          ? exportsOf(id, req).find((v) => typeof v === 'function' && sourceOf(v).includes('fetchQuery')) || null
          : null);
      const cm = connection();
      if (!fetchTags || !cm) return {};
      const language = LANGUAGES[SE.news?.language?.() || 0] || 'english';
      // Steam's storage for its copy of the list: none here, Steam's own query cache keeps it
      const storage = { GetObject: async () => null, StoreObject: async () => {} };
      return (await fetchTags(cm, storage, language)) || {};
    })().catch(() => ({})).then((names) => {
      if (!Object.keys(names).length) tagNames = null; // asked before Steam was ready: asked again next time
      return names;
    });
    return tagNames;
  }

  async function storeItemOf(appid) {
    const cache = SE.global('StoreItemCache', (c) => typeof c.GetApp === 'function');
    if (!cache) return null;
    await Promise.resolve(run(() => cache.QueueAppRequest(appid, {
      include_basic_info: true, include_release: true, include_reviews: true, include_tag_count: 12,
    }))).catch(() => { /* asked and not answered: what the cache has */ });
    return run(() => cache.GetApp(appid));
  }

  // appid → the promise of what the card shows of it, asked once a session
  const storeData = new Map();
  function storeDataOf(appid) {
    if (!storeData.has(appid)) {
      storeData.set(appid, Promise.all([
        storeItemOf(appid).catch(() => null),
        tagNamesOf(),
        SE.friendPlays(appid).then(({ owns }) => owns, () => []),
      ]).then(([item, names, owners]) => {
        if (!item) storeData.delete(appid); // not found yet: asked again on the next hover
        const reviews = run(() => item.GetUnfilteredReviewSummary() || item.GetFilteredReviewSummary());
        return {
          release: run(() => item.GetFormattedSteamReleaseDate()) || '',
          description: run(() => item.GetShortDescription()) || '',
          // [value, label]: a score as its percent over its words ("94%", "Very Positive"), else too
          // few reviews for one: their count over "User reviews"
          reviews: reviews?.review_score > 0
            ? [`${reviews.percent_positive}%`, reviews.review_score_label]
            : reviews?.review_count ? [Number(reviews.review_count).toLocaleString(), t('User reviews')] : null,
          tags: (run(() => item.GetTagIDs()) || []).map((id) => names[id]).filter(Boolean).slice(0, TAGS),
          owners,
        };
      }));
    }
    return storeData.get(appid);
  }

  function storeParts(app, data) {
    const tiles = [data.reviews || [], [data.release, t('Released')]].filter(([value]) => value);
    const faces = data.owners
      .map((player) => run(() => player.persona.avatar_url_medium))
      .filter(Boolean)
      .slice(0, FACES)
      .map((url) => SE.art.tag([url], ''))
      .join('');
    const own = data.owners.length;
    return (
      (app.note ? `<span class="se-game-card-line">${SE.esc(app.note)}</span>` : '') +
      (tiles.length ? `<span class="se-game-card-tiles">${tiles.map(([value, label]) => `<span class="se-game-card-tile"><b>${SE.esc(value)}</b>${SE.esc(label)}</span>`).join('')}</span>` : '') +
      (data.description ? `<span class="se-game-card-desc">${SE.esc(data.description)}</span>` : '') +
      (data.tags.length ? `<span class="se-game-card-tags">${data.tags.map((tag) => `<span>${SE.esc(tag)}</span>`).join('')}</span>` : '') +
      (own ? `<span class="se-game-card-friends"><span>${SE.esc(t.n(own, '{n} friend owns this', '{n} friends own this'))}</span>${faces}</span>` : '')
    );
  }

  /*
   * The capsule's box in the window's pixels. Steam's Chromium (126) measures an element inside a
   * CSS zoom (a game page's feed rows, client/game-page/feed-groups.js) in its unzoomed pixels:
   * scaled by its boxes' zoom. A Chromium with standardized zoom (currentCSSZoom) measures it right.
   */
  function rectOf(el) {
    const rect = el.getBoundingClientRect();
    if ('currentCSSZoom' in el) return rect;
    let zoom = 1;
    for (let node = el; node; node = node.parentElement) zoom *= parseFloat(getComputedStyle(node).zoom) || 1;
    if (zoom === 1) return rect;
    return { left: rect.left * zoom, top: rect.top * zoom, right: rect.right * zoom, bottom: rect.bottom * zoom, width: rect.width * zoom, height: rect.height * zoom };
  }

  function open(el, app, data) {
    card = document.createElement('div');
    card.className = 'se-game-card';
    card.setAttribute('aria-hidden', 'true');
    card.addEventListener('error', SE.art.onError, true);
    card.addEventListener('load', SE.art.onLoad, true);
    const art = app.art || reads.wideURLs(app);
    card.innerHTML =
      `<span class="se-game-card-art">${art.length ? SE.art.tag(art, '') : ''}</span>` +
      `<b class="se-game-card-name">${SE.esc(app.display_name || '')}</b>` +
      (data ? storeParts(app, data) : `<span class="se-game-card-tiles">${tiles(app)}</span>${downloading(app)}${friends(app)}`);
    document.body.append(card);

    // Beside the capsule, on the side with room, level with its middle
    const at = rectOf(el);
    const { offsetWidth: w, offsetHeight: h } = card;
    const right = at.right + GAP + w + EDGE <= innerWidth;
    const left = right ? at.right + GAP : Math.max(EDGE, at.left - GAP - w);
    const top = Math.max(EDGE, Math.min(at.top + at.height / 2 - h / 2, innerHeight - h - EDGE));
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;

    const shown = card;
    Promise.resolve(run(() => reads.mediaOf(app.appid)))
      .then((media) => {
        if (card === shown && media?.shots?.length) playShots(shown, media.shots);
      })
      .catch(() => { /* no store item: the art stays */ });
  }

  /*
   * The screenshots over the art, each fading in once it has loaded, so a slow one only holds the one
   * before it a little longer; one that fails is passed over. Reduced motion: the first stays.
   */
  function playShots(shown, shots) {
    const art = shown.querySelector('.se-game-card-art');
    let failed = 0;
    const show = (i) => {
      const { scaled, url } = shots[i];
      const next = () => show((i + 1) % shots.length);
      // Not SE.art's: the card hears its images' errors already (open), and would take each twice
      const img = document.createElement('img');
      img.className = 'se-game-card-shot';
      img.alt = '';
      img.addEventListener('error', () => {
        if (img.src !== url) {
          img.src = url;
          return;
        }
        img.remove();
        failed++;
        if (card === shown && failed < shots.length) next();
      });
      img.addEventListener('load', () => {
        if (card !== shown) return;
        failed = 0;
        const under = [...art.querySelectorAll('.se-game-card-shot')].filter((other) => other !== img);
        img.setAttribute('data-on', '');
        if (shots.length < 2 || SE.still()) return;
        turns = setTimeout(() => {
          under.forEach((other) => other.remove());
          next();
        }, SHOT_MS);
      });
      img.src = scaled;
      art.append(img);
    };
    show(0);
  }

  const onElsewhere = (e) => {
    if (!on?.isConnected || !on.contains(e.target)) leave();
  };

  function leave() {
    clearTimeout(timer);
    clearTimeout(turns);
    document.removeEventListener('pointerover', onElsewhere, true);
    document.removeEventListener('pointermove', onElsewhere, true);
    removeEventListener('blur', leave);
    on = null;
    card?.remove();
    card = null;
  }

  function enter(el, app, { store = false } = {}) {
    if (el === on || !reads) return;
    leave();
    on = el;
    document.addEventListener('pointerover', onElsewhere, true);
    document.addEventListener('pointermove', onElsewhere, true);
    addEventListener('blur', leave);
    // A store card asks Steam now, so the answers are in by the time it opens; it opens without
    // them (the art, the name) once they're too long in coming
    const asked = store ? storeDataOf(app.appid) : null;
    timer = setTimeout(() => {
      if (on !== el || !el.isConnected || !reads) return;
      if (!asked) {
        open(el, app);
        return;
      }
      Promise.race([asked, new Promise((done) => { turns = setTimeout(done, STORE_WAIT_MS, null); })])
        .then((data) => {
          clearTimeout(turns);
          if (on === el && el.isConnected && reads && !card) open(el, app, data || { release: '', description: '', reviews: null, tags: [], owners: [] });
        });
    }, DELAY_MS);
  }

  function use(next) {
    reads = next;
    if (!next) leave();
  }

  const gameCard = { enter, leave, use, current: () => on, kept: () => reads };
  SE.gameCard = gameCard;
  window.__seGameCard = {
    destroy() {
      leave();
      if (SE.gameCard === gameCard) delete SE.gameCard;
      delete window.__seGameCard;
    },
  };
})(window.__se);
