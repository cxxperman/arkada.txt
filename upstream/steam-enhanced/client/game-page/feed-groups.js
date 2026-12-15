/*
 * Game page › the activity feed, tidied: Steam's entries in Steam's order, each tagged so
 * activity-entries.css can draw it, and back-to-back entries read as one.
 *
 * Each entry (a day's list child: an Event, or a box holding one) is marked with its kind
 * (data-se-kind, from its event), whose it is (data-se-actor, data-se-mine for yours), and gets
 * its time at the headline's end (today "3 h ago", older days the clock time; the full date in
 * Steam's own tooltip). In English headlines the page's own game is "it" ("played it for the
 * first time"). Entries of one friend and one kind in a row on one
 * day are a run (data-se-run: the first keeps its headline and gives the run's span, the rest
 * drop theirs). A run's achievements are rows, rarest first, three shown and "N more" for the
 * rest, each ringed in its rarity's colour, a secret one's description blurred. Long
 * reviews and posts fold to three lines with "Read more". Comments start hidden behind "Show
 * 3 comments". A row of games shows four whole capsules. Days of this week are named. The feed's
 * end sums up what it held from friends.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { drop, formatTime, listed, live, myAchievements, own, routeApp, STEAM_ID_BASE } = ns;
  const { C, fromProps, mark, unmark } = SE;

  const SEC = '[data-se-sec="activity"]';
  const DAY = `${SEC} :is(.${C.AppActivityDay}, .AppActivityDay)`;
  const DATE = `:is(.${C.AppActivityDate}, .AppActivityDate)`;
  const EVENT = `:is(.${C.Event}, .Event)`;
  const HEAD = `:is(.${C.EventHeadline}, .EventHeadline)`;
  const GAME_NAME = `:is(.${C.HeadlineGameName}, .HeadlineGameName)`;
  const { ACH_GRID, ACH_TILE, ACH_REST } = ns; // achievements-feed.js
  const ACH_DESC = `:is(.${C.Desc}, .Desc)`;
  const HIDDEN_ICON = `.${C.HiddenLabel}`;
  const REVIEW_TEXT = `:is(.${C.ReviewText}, .ReviewText)`;
  const STATUS = `:is(.${C.ActivityPublishedStatus}, .ActivityPublishedStatus)`;
  const READ_MORE = `:is(.${C.ReadMoreLink}, .ReadMoreLink)`;
  const COMMENT = `:is(.${C.Comment}, .Comment)`;

  // Steam's feed event types (EUserNewsType, sp.js) as the theme draws them
  const PostedAnnouncement = 1002;
  const KIND_OF = new Map([
    [2, 'achievements'], // AchievementUnlocked
    [3, 'library'], // ReceivedNewGame
    [9, 'wishlist'], // AddedGameToWishlist
    [10, 'reviews'], // RecommendedGame
    [13, 'screenshots'], // FilePublished_Screenshot
    [14, 'videos'], // FilePublished_Video
    [15, 'workshop'], // FilePublished_WorkshopItem
    [16, 'posts'], // UserStatus
    [30, 'played'], // PlayedGameFirstTime
    [PostedAnnouncement, 'news'],
  ]);

  const SHOWN = 3; // a run's achievements shown before "N more"
  const LONG = 320; // characters past which a review or post folds to three lines
  // Steam's English verbs: only then does the page's own game read "it"
  const ENGLISH = /\b(achieved|played|recommended|wishlist|added|uploaded|posted|published|reviewed)\b/i;

  // An entry's event, from its component's props a few levels up (React keys entries by event, so
  // an element keeps its own): kept once found, looked for again while not
  const EVENT_DEPTH = 12;
  const events = new WeakMap();
  function eventOf(el) {
    let event = events.get(el);
    if (!event) {
      event = fromProps(el, EVENT_DEPTH, (p) => (typeof p.event?.eEventType === 'number' ? p.event : null));
      if (event) events.set(el, event);
    }
    return event;
  }

  function kindOf(event) {
    if (event.eEventType === PostedAnnouncement) return 'news';
    if (event.bIsGameActivity) return 'also';
    return KIND_OF.get(event.eEventType) || 'also';
  }

  // Kept per event and per time: every pass visits every entry of every day, and these were most
  // of what an unchanged entry cost (a 64-bit ID's account, two date formats)
  const actors = new WeakMap();
  const actorOf = (event) => {
    let id = actors.get(event);
    if (id === undefined) actors.set(event, (id = SE.run(() => event.steamIDActor?.GetAccountID?.()) || 0));
    return id;
  };
  const kept = (format) => {
    const said = new Map();
    return (rt) => {
      let text = said.get(rt);
      if (text === undefined) said.set(rt, (text = format(rt)));
      return text;
    };
  };

  let myId;
  function myAccountId() {
    if (myId) return myId;
    const id = SE.run(() => SE.global('App').m_CurrentUser.strSteamID);
    if (id) myId = SE.run(() => Number(BigInt(id) - STEAM_ID_BASE)) || 0;
    return myId || 0;
  }

  const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const daysAgo = (rt) => Math.round((startOfDay(new Date()) - startOfDay(new Date(rt * 1000))) / 86400000);
  const clock = kept((rt) => formatTime(rt, { hour: 'numeric', minute: '2-digit' }));
  const fullDate = kept((rt) =>
    formatTime(rt, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }));

  // The headline's time: today "3 h ago", older the clock (a run's span instead on its first
  // entry); its full date in Steam's tooltip
  function placeTime(head, text, tip) {
    let el = head.querySelector(':scope > .se-ev-time');
    if (!text) {
      drop(el);
      return;
    }
    if (!el) {
      el = own('span', 'se-ev-time');
      el.append(own('span', 'se-ev-when'));
    }
    const when = el.firstElementChild;
    if (when.textContent !== text) when.textContent = text;
    if (el.__seTip !== tip) {
      el.__seTip = tip;
      live.feedTips ??= SE.nativeTips({ direction: 'top' });
      el.__seBucket ??= [];
      live.feedTips.drop(el.__seBucket);
      live.feedTips.tip(el, tip, { bucket: el.__seBucket });
    }
    if (el.parentElement !== head || el.nextElementSibling) head.appendChild(el);
  }

  // The page's own game in a headline reads "it" (English only: the verb around it is Steam's)
  const judged = new WeakMap(); // a headline's game name → the headline it was settled for
  function placeGameName(head, event, store) {
    const name = head.querySelector(GAME_NAME);
    if (!name) return;
    const said = head.textContent;
    if (judged.get(name) === said) return;
    // A wishlist or new-game entry keeps its games in a list (GetAppIds), its appid NaN
    const ids = SE.run(() => event.GetAppIds?.()) || [event.appid];
    // The feed's name and the library's can differ in case and marks ("METRO 2033 Redux")
    const flat = (t) => t.replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    const text = flat(name.textContent);
    const english = ENGLISH.test(said);
    const games = english ? ids.map((id) => SE.gameName(id, store)) : [];
    const same = games.some((game) => game && flat(game) === text);
    if (same) mark(name, 'data-se-this-game');
    else unmark(name, 'data-se-this-game');
    // Settled once every game's name is known (the library may not have it yet)
    if (!english || games.every(Boolean)) judged.set(name, said);
  }

  // The longest text of a review or post folds to three lines, "Read more" opening it in place;
  // left alone when Steam already cuts it (its own Read more link)
  function placeClamp(ev, kind) {
    if (kind !== 'reviews' && kind !== 'posts') return;
    const text = ev.querySelector(kind === 'reviews' ? REVIEW_TEXT : STATUS);
    if (!text) return;
    let btn = text.nextElementSibling?.classList.contains('se-feed-read') ? text.nextElementSibling : null;
    if (ev.querySelector(READ_MORE) || text.textContent.length < LONG) {
      unmark(text, 'data-se-clamp');
      drop(btn);
      return;
    }
    if (!btn) {
      btn = own('button', 'se-feed-read');
      btn.type = 'button';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = text.getAttribute('data-se-clamp') !== 'open';
        mark(text, 'data-se-clamp', open ? 'open' : '');
        btn.textContent = open ? SE.t('Show less') : SE.t('Read more');
      });
      btn.textContent = SE.t('Read more');
      text.after(btn);
    }
    if (!text.hasAttribute('data-se-clamp')) mark(text, 'data-se-clamp');
  }

  /*
   * A run's achievements: each tile matched to its achievement (Steam's tiles, then the theme's
   * copies, in the event's order), given its rarity row, ranked rarest first; the first three
   * show, the rest wait behind "N more" at the end of the run's last list.
   */
  function placeAchRun(run) {
    const mine = myAchievements(run[0].el)?.byId;
    const tiles = [];
    for (const { ev, event } of run) {
      const list = event.achievements || [];
      for (const grid of ev.querySelectorAll(ACH_GRID)) {
        // A grid's cells (its children, what's ordered and cut) and each one's tile (what's drawn)
        const cells = [...grid.children].filter(
          (c) => !c.matches(ACH_REST) && !c.querySelector(ACH_REST) && (c.matches(ACH_TILE) || c.querySelector(ACH_TILE))
        );
        cells.forEach((cell, i) => {
          tiles.push({ cell, tile: cell.matches(ACH_TILE) ? cell : cell.querySelector(ACH_TILE), grid, a: list[i] });
        });
      }
    }
    if (!tiles.length) return;
    for (const t of tiles) {
      const you = t.a && mine?.get(t.a.strID);
      t.pct = [t.a?.flAchieved, you?.pct].find((v) => typeof v === 'number');
      placeAchRow(t.tile, t.pct, you);
    }
    const ranked = [...tiles].sort((x, y) => (x.pct ?? 101) - (y.pct ?? 101));
    const rank = new Map(ranked.map((t, i) => [t.cell, i]));
    const open = run[0].el.__seAchOpen;
    for (const t of tiles) {
      const r = rank.get(t.cell);
      if (r < SHOWN) mark(t.cell, 'data-se-ach-rank', String(r + 1));
      else unmark(t.cell, 'data-se-ach-rank');
      if (r >= SHOWN && !open) mark(t.cell, 'data-se-ach-cut');
      else unmark(t.cell, 'data-se-ach-cut');
    }
    const lastGrid = tiles[tiles.length - 1].grid;
    for (const { ev } of run) {
      for (const b of ev.querySelectorAll('.se-feed-more')) if (b.parentElement !== lastGrid) drop(b);
    }
    let more = lastGrid.querySelector(':scope > .se-feed-more');
    const extra = tiles.length - SHOWN;
    if (extra <= 0) {
      drop(more);
      return;
    }
    if (!more) {
      more = own('button', 'se-feed-more');
      more.type = 'button';
      more.addEventListener('click', (e) => {
        e.stopPropagation();
        more.__seHead.__seAchOpen = !more.__seHead.__seAchOpen;
        ns.schedule();
      });
    }
    more.__seHead = run[0].el;
    const label = open ? SE.t('Show fewer') : SE.t('{extra} more', { extra });
    SE.setText(more, label);
    mark(more, 'aria-expanded', String(Boolean(open)));
    if (more.parentElement !== lastGrid || more.nextElementSibling) lastGrid.appendChild(more);
  }

  // One achievement's row: its tier and the secret's blur; how it stands with you, for its tip
  function placeAchRow(tile, pct, you) {
    const tier = typeof pct === 'number' ? SE.rarity.tierOf(pct) : null;
    if (tier) mark(tile, 'data-se-feed-tier', tier.id);
    else unmark(tile, 'data-se-feed-tier');
    const desc = tile.querySelector(ACH_DESC);
    if (desc) {
      // Steam's own stand-in (the "?" tile, "Keep playing…") hides nothing: no blur on it
      if (you?.hidden && !you.got && !tile.querySelector(HIDDEN_ICON)) mark(desc, 'data-se-secret');
      else unmark(desc, 'data-se-secret');
    }
    if (tile.__seAch) tile.__seAch.mine = you ? (you.got ? { rt: you.rt } : false) : undefined;
  }

  // A day of this week named ("Tuesday"); today, yesterday and older days keep Steam's heading
  function placeDayName(day, rt) {
    const date = day.querySelector(DATE);
    if (!date) return;
    const ago = rt ? daysAgo(rt) : 0;
    if (ago >= 2 && ago < 7) mark(date, 'data-se-day-name', formatTime(rt, { weekday: 'long' }));
    else unmark(date, 'data-se-day-name');
  }

  // A day's entries: each an Event, or a box holding one (a news post comes wrapped)
  function entriesOf(list) {
    const out = [];
    for (const el of list.children) {
      const ev = el.matches(EVENT) ? el : el.querySelector(`:scope > ${EVENT}`);
      const event = ev && eventOf(ev);
      if (event) out.push({ el, ev, event, kind: kindOf(event), actor: actorOf(event) });
    }
    return out;
  }

  // Runs: entries in a row of one friend and one kind (news stands alone)
  function runsOf(entries) {
    const runs = [];
    for (const e of entries) {
      const last = runs[runs.length - 1];
      const prev = last?.[last.length - 1];
      if (prev && e.kind !== 'news' && prev.kind === e.kind && prev.actor && prev.actor === e.actor) last.push(e);
      else runs.push([e]);
    }
    return runs;
  }

  function placeEntry(e, ctx, span) {
    const { el, ev, event, kind, actor } = e;
    mark(el, 'data-se-kind', kind);
    if (actor) mark(el, 'data-se-actor', String(actor));
    else unmark(el, 'data-se-actor');
    if (actor && actor === ctx.me) mark(el, 'data-se-mine');
    else unmark(el, 'data-se-mine');
    const rt = event.rtEventTime || 0;
    const head = ev.querySelector(`:scope > ${HEAD}`);
    if (head) {
      if (kind !== 'news') placeGameName(head, event, ctx.store);
      const time = span || (rt ? (rt * 1000 >= ctx.todayStart ? SE.ago(rt) : clock(rt)) : '');
      placeTime(head, time, rt ? fullDate(rt) : '');
    }
    placeClamp(ev, kind);
    placeCommentsLink(el, ev);
    placeRateFloat(ev);
  }

  // Comments start hidden: "Show 3 comments" after the likes opens them in place (and closes)
  function placeCommentsLink(el, ev) {
    const bar = ev.querySelector('[data-se-rate-bar]');
    const count = bar?.querySelector('[data-se-rate="comment"] [data-se-rate-count]')?.getAttribute('data-se-rate-count');
    let link = bar?.querySelector(':scope > .se-feed-comments');
    if (!bar || !count || count === '0' || !ev.querySelector(COMMENT)) {
      drop(link);
      unmark(el, 'data-se-comments');
      return;
    }
    if (!link) {
      link = own('button', 'se-feed-comments');
      link.type = 'button';
      link.addEventListener('click', (e) => {
        e.stopPropagation();
        const entry = link.closest('[data-se-comments]');
        if (!entry) return;
        mark(entry, 'data-se-comments', entry.getAttribute('data-se-comments') === 'open' ? '' : 'open');
        ns.schedule();
      });
    }
    if (!el.hasAttribute('data-se-comments')) mark(el, 'data-se-comments');
    const open = el.getAttribute('data-se-comments') === 'open';
    const text = open ? SE.t('Hide comments') : SE.t.n(Number(count), 'Show {n} comment', 'Show {n} comments', { n: count });
    SE.setText(link, text);
    mark(link, 'aria-expanded', String(open));
    if (link.parentElement !== bar || link.nextElementSibling) bar.appendChild(link);
  }

  // Nothing liked or said yet: the likes' box leaves the flow (activity-entries.css), so the entry
  // is only as tall as its content
  function placeRateFloat(ev) {
    const bar = ev.querySelector('[data-se-rate-bar]');
    const box = bar && [...ev.children].find((c) => c.contains(bar));
    for (const c of ev.children) if (c !== box) unmark(c, 'data-se-rate-float');
    if (!box) return;
    const quiet = !bar.querySelector('[data-se-rate]:not([data-se-rate-zero])') && !box.querySelector(COMMENT);
    if (quiet) mark(box, 'data-se-rate-float');
    else unmark(box, 'data-se-rate-float');
  }

  // A run's span, on its first entry: "3 entries · 8:40 – 10:58 PM" (newest first, so last to first)
  function spanOf(run) {
    if (run.length < 2) return '';
    const newest = run[0].event.rtEventTime;
    const oldest = run[run.length - 1].event.rtEventTime;
    return newest && oldest ? `${run.length} entries · ${clock(oldest)} – ${clock(newest)}` : `${run.length} entries`;
  }

  function placeDay(day, ctx) {
    // The day's list: its child that holds the entries (the other is its date)
    const list = [...day.children].find((c) => c.matches(EVENT) || c.querySelector(EVENT));
    if (!list || list.matches(EVENT)) return;
    mark(list, 'data-se-feed-list');
    const entries = entriesOf(list);
    for (const run of runsOf(entries)) {
      run.forEach((e, i) => {
        if (run.length < 2) unmark(e.el, 'data-se-run');
        else mark(e.el, 'data-se-run', i ? 'more' : 'first');
        placeEntry(e, ctx, i ? '' : spanOf(run));
      });
      if (run[0].kind === 'achievements') placeAchRun(run);
    }
    placeDayName(day, entries[0]?.event.rtEventTime);
  }

  /*
   * A row of games (a library add): Steam places its capsules at a fixed pitch across whatever
   * width it gets, so the last one was cut. The row shows ROW_COUNT whole capsules across the
   * entry's width, as the feed's screenshots show four (its arrows on a line of their own above,
   * activity-entries.css): the box holding Steam's grid is sized to them, less one gap (--se-row-w,
   * in Steam's own pixels), and zoomed (CSS zoom, which Steam then measures in its own zoomed
   * pixels) to fill the room, at most ROW_ZOOM_MAX (the capsules' art is Steam's header image, 460
   * px wide, so a 4K row's 2x stays sharp). Its room comes from a ResizeObserver on its box, never
   * a read in the pass.
   */
  const ROW_COUNT = 4;
  const ROW_ZOOM_MAX = 2.5;
  const rowRoom = new WeakMap();
  live.rowSizer = undefined;

  function rowSizer() {
    return new ResizeObserver((entries) => {
      for (const entry of entries) {
        // Removed (a removed box reports one last resize): let go
        if (!entry.target.isConnected) {
          live.rowSizer.unobserve(entry.target);
          continue;
        }
        rowRoom.set(entry.target, entry.contentRect.width);
      }
      ns.schedule();
    });
  }

  function placeGameRows() {
    for (const row of document.querySelectorAll(`${SEC} [data-se-feed-list] .${C.GameCarouselWrapper}`)) {
      const box = row.parentElement;
      // The box holding Steam's grid: the child of its pageable container that isn't the arrows' header
      let holder = row.querySelector('.ReactVirtualized__Grid');
      while (holder && holder.parentElement?.parentElement !== row) holder = holder.parentElement;
      if (!box || !holder) continue;
      if (!rowRoom.has(box)) {
        rowRoom.set(box, 0);
        live.rowSizer ??= rowSizer();
        live.rowSizer.observe(box);
      }
      const item = row.querySelector('[role="listitem"]');
      const pitch = parseFloat(item?.style.width) || 0;
      const tile = parseFloat(item?.firstElementChild?.style.width) || 0;
      const room = rowRoom.get(box);
      if (!room || !pitch || !tile) continue;
      const width = ROW_COUNT * pitch - (pitch - tile);
      const zoom = Math.min(ROW_ZOOM_MAX, room / width);
      if (zoom <= 0) continue;
      mark(holder, 'data-se-row');
      SE.cssVar(holder, '--se-row-zoom', zoom.toFixed(4));
      SE.cssVar(holder, '--se-row-w', `${width}px`);
    }
  }

  /*
   * The feed's end (Steam's End of Feed, drawn once every day is in): what the feed held from
   * friends, in one line ("12 achievements, 30 screenshots and 4 posts from 6 friends") and the
   * day it goes back to under it. Your own entries and the developers' posts aren't counted;
   * with nothing from friends, Steam's own end line stays.
   */
  const FEED_END = `${SEC} .${C.EndofFeed}`;
  const END = 'se-feed-end';

  function placeFeedEnd(end) {
    const n = { achievements: 0, screenshots: 0, reviews: 0, posts: 0 };
    const friends = new Set();
    let oldest = 0;
    for (const el of end.closest(SEC).querySelectorAll('[data-se-feed-list] > [data-se-kind]')) {
      const event = eventOf(el);
      const kind = el.getAttribute('data-se-kind');
      if (!event || el.hasAttribute('data-se-mine') || kind === 'news') continue;
      if (event.rtEventTime && (!oldest || event.rtEventTime < oldest)) oldest = event.rtEventTime;
      if (kind === 'achievements') n.achievements += event.achievements?.length || 1;
      else if (kind === 'screenshots') n.screenshots += event.screenshots?.length || 1;
      else if (kind === 'reviews') n.reviews += 1;
      else if (kind === 'posts' || kind === 'videos') n.posts += 1;
      else continue; // a first play, a wishlist add: not in the line, nor its friend
      const actor = actorOf(event);
      if (actor) friends.add(actor);
    }
    const what = listed(
      [
        n.achievements && SE.t.n(n.achievements, '{n} achievement', '{n} achievements'),
        n.screenshots && SE.t.n(n.screenshots, '{n} screenshot', '{n} screenshots'),
        n.reviews && SE.t.n(n.reviews, '{n} review', '{n} reviews'),
        n.posts && SE.t.n(n.posts, '{n} post', '{n} posts'),
      ].filter(Boolean),
    );
    let box = end.querySelector(`:scope > .${END}`);
    if (!what || !friends.size) {
      drop(box);
      unmark(end, 'data-se-end-sum');
      return;
    }
    const line = SE.t.n(friends.size, '{what} from {n} friend', '{what} from {n} friends', { what });
    const since = oldest ? SE.t('Since {date}', { date: formatTime(oldest, { year: 'numeric', month: 'long', day: 'numeric' }) }) : '';
    if (!box) {
      box = own('div', END);
      box.innerHTML = '<span></span><span></span>';
      end.append(box);
    }
    SE.setText(box.firstElementChild, line);
    SE.setText(box.lastElementChild, since);
    mark(end, 'data-se-end-sum');
  }

  /*
   * The row's arrows page by four, at once: Steam's move its focus a view's count of games and
   * centre that one (scrollToAlignment "center"), sliding there, so a page landed off by part of a
   * capsule. A click on either jumps the grid's scroll by ROW_COUNT capsules, held on whole
   * pages, the last showing the last ROW_COUNT; Steam's grid follows its scroll position.
   */
  const PAGE_LEFT = `.${C.PageLeft}`;
  const PAGE_RIGHT = `.${C.PageRight}`;

  function onRowPage(event) {
    const arrow = event.target.closest?.(`${PAGE_LEFT}, ${PAGE_RIGHT}`);
    const row = arrow?.closest(`${SEC} [data-se-feed-list] .${C.GameCarouselWrapper}`);
    const grid = row?.querySelector('.ReactVirtualized__Grid');
    const inner = grid?.querySelector('.ReactVirtualized__Grid__innerScrollContainer');
    const pitch = parseFloat(row?.querySelector('[role="listitem"]')?.style.width) || 0;
    const content = parseFloat(inner?.style.width) || 0;
    if (!grid || !pitch || !content) return;
    event.preventDefault();
    event.stopPropagation();
    SE.gameCard?.leave();
    // The scroll position's own units: Steam sets the content's width in its pixels, and inside the
    // zoomed row Steam's Chromium counts scrollLeft in others (no standardized zoom), so a page of
    // ROW_COUNT capsules is measured through the two widths, never assumed
    const page = ROW_COUNT * pitch * (grid.scrollWidth / content);
    const at = Math.round(grid.scrollLeft / page) + (arrow.matches(PAGE_RIGHT) ? 1 : -1);
    // The last page shows the last ROW_COUNT whole: the grid scrolls one gap further (the row is
    // ROW_COUNT capsules less a gap wide), which cut the first capsule of that page by the gap
    const items = Math.round(content / pitch);
    const last = Math.max(0, items - ROW_COUNT) * pitch * (grid.scrollWidth / content);
    grid.scrollLeft = Math.max(0, Math.min(last, at * page));
  }

  /*
   * A row's capsule pointed at (or focused from the keyboard): the game's hover card (SE.gameCard,
   * the one every Library cover opens) as the Store's hover shows the game: reviews, release date,
   * description, tags, friends who own it. A game in your library opens as one; anything else (a
   * friend's DLC) with the art Steam shows for it (its image's props, less Steam's grey data:
   * placeholder) and a line saying whether it's yours: the page's game lists its DLC with a
   * purchase date and state (its app details' vecDLC). The card closes itself once the pointer is
   * elsewhere; a page of the row turned closes it too.
   */
  const ROW_ITEM = `${SEC} [data-se-feed-list] .${C.GameCarouselWrapper} [role="listitem"][data-id]`;

  function dlcNote(appid) {
    const page = routeApp();
    const details = page && SE.run(() => SE.global('appDetailsStore', (s) => typeof s.GetAppDetails === 'function').GetAppDetails(page));
    const dlc = SE.run(() => details?.vecDLC?.find((d) => d.unAppID === appid));
    if (!dlc?.rtPurchaseDate) return '';
    // Steam's own test (BIsDLCInstalled): preloaded and downloading count
    return dlc.strState !== 'notinstalled' ? SE.t('Your DLC · installed') : SE.t('Your DLC · not installed');
  }

  function capsuleApp(item) {
    const appid = Number(item.dataset.id);
    if (!appid) return null;
    const owned = SE.run(() => SE.appStore()?.GetAppOverviewByAppID(appid));
    if (owned && SE.isLibraryGame(owned)) return owned;
    const img = item.querySelector('img');
    const props = img && fromProps(img, 4, (p) => (Number(p.appid) === appid ? p : null));
    const shown = (props?.rgSources || []).filter((src) => typeof src === 'string' && /^https?:/.test(src));
    const art = [...new Set([...shown, ...SE.headerURLs(appid)])];
    const name = props?.name || img?.getAttribute('aria-label') || SE.gameName(appid);
    return { appid, display_name: name, art, note: dlcNote(appid) };
  }

  function onRowCapsule(event) {
    if (event.type === 'focusin' && !event.target.matches?.(':focus-visible')) return;
    const item = event.target.closest?.(ROW_ITEM);
    if (!item || item === SE.gameCard?.current()) return; // a move between its own parts
    const app = capsuleApp(item);
    if (app) SE.gameCard?.enter(item, app, { store: true });
  }

  function placeFeedGroups() {
    if (!document.querySelector(SEC)) return;
    const ctx = {
      me: myAccountId(),
      todayStart: startOfDay(new Date()),
      store: SE.appStore(), // once a pass: each lookup walks every window
    };
    for (const day of document.querySelectorAll(DAY)) {
      try {
        placeDay(day, ctx);
      } catch { /* Steam's feed markup changed: that day stays as Steam draws it */ }
    }
    placeGameRows();
    for (const end of document.querySelectorAll(FEED_END)) placeFeedEnd(end);
  }

  Object.assign(ns, { eventOf, onRowCapsule, onRowPage, placeFeedGroups });
})(window.__se);
