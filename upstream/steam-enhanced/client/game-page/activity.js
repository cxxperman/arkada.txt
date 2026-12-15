/*
 * Activity feed: the post box (a quiet line that opens) and its emoticon dot, screenshots as a
 * grid that opens Steam's viewer, event avatars and the rating / award pills.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { drop, emptyOf, frState, own, schedule, srcOf } = ns;
  const { live } = ns;

  const { C, esc, fromProps, mark, props: propsOf, unmark } = SE;

  const EVENT = `:is(.${C.Event}, .Event)`;
  const EMO = `:is(.${C.EmoticonButton}, .EmoticonButton)`;
  const POST_BOX = `:is(.${C.PostTextEntry}, .PostTextEntry)`;

  function placeEmoDot() {
    for (const b of document.querySelectorAll(`[data-se-sec="activity"] ${EMO}`)) {
      for (const el of b.querySelectorAll('div, span')) {
        if (emptyOf(el)) mark(el, 'data-se-emo-dot');
      }
      for (const el of [b, ...b.querySelectorAll('[title]')]) unmark(el, 'title');
      unmark(b, 'disabled');
    }
  }

  let emoOwnClick = false;

  function onEmoClick(e) {
    if (emoOwnClick) return;
    const b = e.target.closest?.(`[data-se-sec="activity"] ${EMO}`);
    if (!b || !propsOf(b)?.disabled) return;
    const area = b.closest(POST_BOX)?.querySelector('textarea');
    if (!area) return;
    e.preventDefault();
    e.stopPropagation();
    area.focus();
    let tries = 0;
    const again = () => {
      if (propsOf(b)?.disabled && tries++ < 10) {
        requestAnimationFrame(again);
        return;
      }
      emoOwnClick = true;
      try {
        b.click();
      } finally {
        emoOwnClick = false;
      }
    };
    requestAnimationFrame(again);
  }

  const SHOT_CAR = `:is(.${C.ScreenshotCarousel}, .ScreenshotCarousel)`;
  const SHOT_ACTIVE = `:is(.${C.ActiveScreenshot}, .ActiveScreenshot)`;
  const SHOT_THUMB = `:is(.${C.CarouselThumb}, .CarouselThumb)`;
  const GRID_MAX = 4; // a post's screenshots: four tiles at most, the last "+N" when there are more

  const okUrl = (u) => typeof u === 'string' && u.trim() !== '' && !/^(undefined|null)$/.test(u);
  const uniq = (a) => [...new Set(a)];
  const fullOf = (u) => (okUrl(u) && /[?&]im[wh]=/.test(u) ? u.replace(/\?.*$/, '') : '');

  function shotsOf(car) {
    const listy = (v) =>
      v && typeof v === 'object' && typeof v.length === 'number' && v.length > 0 ? Array.from(v) : undefined;
    const list =
      fromProps(car, 14, (p) => listy(p.screenshots) || listy(p.event?.screenshots)) ||
      fromProps(car.closest(EVENT) || car, 14, (p) =>
        listy(p.event?.screenshots) || listy(p.screenshots)
      );
    const drawn = [...car.querySelectorAll(`${SHOT_THUMB} img`)].map((i) => srcOf(i));
    const one = car.querySelector(`${SHOT_ACTIVE} img`);
    if (!drawn.length && one) drawn.push(srcOf(one));

    if (list) {
      return list.map((e, i) => {
        const x = e?.file && typeof e.file === 'object' ? e.file : e;
        return {
          urls: uniq(
            [x?.file_url, x?.image_url, fullOf(x?.preview_url), fullOf(drawn[i]), x?.preview_url, drawn[i]].filter(
              okUrl
            )
          ),
          id: String(x?.publishedfileid ?? i),
          cap: x?.file_description || '',
        };
      });
    }
    return drawn.map((u, i) => ({
      urls: uniq([fullOf(u), u].filter(okUrl)),
      id: String(i),
      cap: '',
    }));
  }

  const SHOT_ON = `:is(.${C.AppActivityDay_Active}, .Active)`;

  // Steam's viewer on screenshot i: its thumbnail picked first, then its big picture clicked
  // (both stay mounted, hidden)
  function openShot(car, i) {
    const thumbs = car.querySelectorAll(SHOT_THUMB);
    const open = () => car.querySelector(`${SHOT_ACTIVE} img`)?.click();
    const t = thumbs[i];
    if (t && !t.matches(SHOT_ON)) {
      t.click();
      clearTimeout(live.shotOpen);
      live.shotOpen = setTimeout(open, 80);
    } else {
      open();
    }
  }

  /*
   * Shows the first candidate URL that hasn't failed. Once a picture is up, a better candidate
   * is preloaded off-screen and swapped in only if it loads, so the frame never blanks.
   */
  function showBest(img, urls) {
    img.__seUrls = urls;
    const ok = urls.filter((u) => !img.__seBad.has(u));
    const cur = img.getAttribute('src');
    if (!ok.length) {
      if (cur) img.removeAttribute('src');
      return;
    }
    const best = ok[0];
    if (!ok.includes(cur)) {
      img.__seTrying = '';
      img.src = best;
      return;
    }
    if (cur === best || img.__seTrying === best || !img.complete || !img.naturalWidth) return;
    img.__seTrying = best;
    const probe = new Image();
    probe.onload = () => {
      if (img.isConnected && img.__seUrls.includes(best)) img.src = best;
    };
    probe.onerror = () => {
      img.__seBad.add(best);
      img.__seTrying = '';
      showBest(img, img.__seUrls);
    };
    probe.src = best;
  }

  function trackFailures(img) {
    img.__seBad = new Set();
    img.__seUrls = [];
    img.addEventListener('error', () => {
      img.__seBad.add(img.getAttribute('src'));
      img.removeAttribute('src');
      showBest(img, img.__seUrls);
    });
  }

  // A post's screenshots as tiles, each with its caption under it when the friend wrote one
  function gridHtml(shots) {
    const shown = shots.slice(0, GRID_MAX);
    const rest = shots.length - shown.length;
    return shown
      .map((x, i) => {
        const more = rest > 0 && i === shown.length - 1 ? `<span class="se-shot-more">+${rest}</span>` : '';
        const cap = x.cap ? `<span class="se-shot-cap">${esc(x.cap)}</span>` : '';
        return (
          `<div class="se-shot-cell"><button type="button" class="se-shot" data-i="${i}" aria-label="${esc(SE.t('Open screenshot {at} of {count}', { at: i + 1, count: shots.length }))}">` +
          `<img alt="" loading="lazy" decoding="async">${more}</button>${cap}</div>`
        );
      })
      .join('');
  }

  function buildGrid(car) {
    const box = own('div', 'se-shot-grid');
    box.addEventListener('click', (e) => {
      const tile = e.target.closest('.se-shot');
      if (!tile) return;
      e.stopPropagation();
      // The theme's viewer (shot-viewer.js), Steam's when it isn't there
      (ns.openShotViewer || openShot)(car, Number(tile.dataset.i));
    });
    return box;
  }

  live.shotRetry = 0;
  let shotTries = 0;

  // Up to 30 retries (15 s) while some screenshot has no URL yet; the budget refills once all load.
  function retryShots() {
    if (live.shotRetry || shotTries > 30) return;
    shotTries++;
    live.shotRetry = setTimeout(() => {
      live.shotRetry = 0;
      schedule();
    }, 500);
  }

  /*
   * Screenshots in the feed: a row of up to four tiles in place of Steam's carousel (its big
   * picture and thumbnails hidden, still what a click goes through, so Steam's viewer opens).
   */
  function placeFeedShots() {
    let missing = false;
    for (const car of document.querySelectorAll(`[data-se-sec="activity"] ${SHOT_CAR}`)) {
      const shots = shotsOf(car);
      if (!shots.length) continue;
      let box = car.querySelector(':scope > .se-shot-grid');
      if (!box) box = buildGrid(car);
      const key = shots.map((x) => `${x.id}:${x.cap}`).join('|');
      if (box.__seKey !== key) {
        box.__seKey = key;
        box.innerHTML = gridHtml(shots);
        box.querySelectorAll('img').forEach(trackFailures);
      }
      if (box.parentElement !== car || box.nextElementSibling) car.appendChild(box);
      // Small tiles: the preview first, the full picture only when it's all there is
      box.querySelectorAll('.se-shot img').forEach((img, i) => showBest(img, [...(shots[i]?.urls || [])].reverse()));
      if (shots.some((x) => !x.urls.length)) missing = true;
      mark(car, 'data-se-shots', String(Math.min(shots.length, GRID_MAX)));
    }
    if (missing) retryShots();
    else shotTries = 0;
  }

  const VIDEO_CAR = `.${C.VideoCarousel}`;
  const VIDEO_PREVIEW = `.${C.VideoPreview}`;
  const VIDEO_TITLE = `.${C.VideoTitle}`;
  const VIDEO_LABEL = `.${C.VideoTitleLabel}`;
  const YOUTUBE_ID = /^[\w-]{6,20}$/;

  /*
   * A shared video as media first (activity-entries.css): YouTube's own 16:9 thumbnail in place of
   * Steam's capture of the embed (its player's logo and controls in the picture), over Steam's as
   * a fallback layer; the title under it in the theme's words. Steam's preview stays what a click
   * plays.
   */
  function placeFeedVideos() {
    for (const car of document.querySelectorAll(`[data-se-sec="activity"] ${VIDEO_CAR}`)) {
      const preview = car.querySelector(VIDEO_PREVIEW);
      const id = preview && fromProps(preview, 4, (p) => (typeof p.strVideoID === 'string' ? p.strVideoID : undefined));
      const bg = preview?.style.backgroundImage || '';
      if (id && YOUTUBE_ID.test(id) && bg && !bg.includes('ytimg.com')) {
        const yt = `https://i.ytimg.com/vi/${id}`;
        preview.__seSteamBg = bg;
        preview.style.backgroundImage = `url("${yt}/hq720.jpg"), url("${yt}/mqdefault.jpg"), ${bg}`;
      }
      const head = car.querySelector(VIDEO_TITLE);
      const label = head?.querySelector(VIDEO_LABEL)?.textContent || '';
      const title = (head?.textContent || '').slice(label.length).trim().replace(/^"([\s\S]*)"$/, '$1');
      let meta = car.querySelector(':scope > .se-video-meta');
      if (!meta) {
        meta = own('div', 'se-video-meta');
        meta.innerHTML = '<span class="se-video-title"></span><span class="se-video-src">YouTube</span>';
      }
      if (meta.parentElement !== car || meta.nextElementSibling) car.appendChild(meta);
      const line = meta.firstElementChild;
      if (line.textContent !== title) line.textContent = title;
      meta.hidden = !title;
      mark(car, 'data-se-video');
    }
  }

  function placeFeedAvatars() {
    for (const av of document.querySelectorAll(
      `[data-se-sec="activity"] :is(.${C.EventActorAvatar}, .EventActorAvatar)`
    )) {
      const img = av.querySelector('img');
      if (!img) continue;
      mark(img, 'data-se-fr-pic');
      for (const el of av.querySelectorAll('div, span')) {
        if (!el.contains(img) && emptyOf(el)) mark(el, 'data-se-fr-status');
      }
      const pick = (p) =>
        [p.friend?.persona, p.persona, p.player?.persona, p.actor?.persona, p.user?.persona].find(
          (v) => v && typeof v === 'object' && 'm_ePersonaState' in v
        );
      const pr = fromProps(img, 10, pick) || fromProps(av, 10, pick);
      if (pr) {
        mark(img, 'data-se-fr-state', frState(pr));
        continue;
      }
      const cls = [...av.querySelectorAll('*'), av]
        .map((e) => (typeof e.className === 'string' ? e.className : ''))
        .join(' ');
      const game = /\b(in-?game|ingame)\b/i.test(cls);
      const on = game || /\bonline\b/i.test(cls);
      const away = /\baway|snooze/i.test(cls);
      mark(img, 'data-se-fr-state', on ? `${game ? 'ingame' : 'online'}${away ? '-away' : ''}` : 'offline');
    }
  }

  function placeFeedEvents() {
    placeFeedAvatars();
    for (const ev of document.querySelectorAll(`[data-se-sec="activity"] ${EVENT}`)) {
      for (const ch of ev.children) {
        if (ch.matches(`:is(.${C.EventHeadline}, .EventHeadline, .${C.EventBody}, .EventBody)`)) continue;
        if (emptyOf(ch)) mark(ch, 'data-se-empty');
        else unmark(ch, 'data-se-empty');
      }
    }
  }

  /*
   * The post box as a quiet line that opens (cards.css): your picture before it; at rest the
   * field is a muted line, opened (data-se-post="open") once it takes focus, it's a box with the
   * emoji button, Cancel and Post under the text. It stays open until Cancel, Escape or a press
   * outside it while empty (the emoji picker's own window aside), so picking an emoji keeps it.
   * Steam's View Latest News stays hidden (the news carousel's View all news clicks it).
   */
  const POST_CONTROLS = `:is(.${C.Controls}, .Controls)`;
  const POST_BUTTON = `:is(.${C.PostButton}, .PostButton)`;

  const myPersona = () => SE.run(() => SE.global('g_FriendsUIApp', (a) => a.FriendStore).FriendStore.self.persona);

  const setPostOpen = (box, open) => mark(box, 'data-se-post', open ? 'open' : '');

  // Cancel: the text cleared through React's own input (a plain value write is undone on its next
  // render), the box closed
  function cancelPost(box) {
    const area = box.querySelector('textarea');
    if (area?.value) {
      const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(area), 'value')?.set;
      set?.call(area, '');
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }
    area?.blur();
    setPostOpen(box, false);
  }

  function onPostFocus(e) {
    // The post box only (placePostBox marks it): a comment's reply box is the same component
    const box = e.target.closest?.(`[data-se-sec="activity"] ${POST_BOX}[data-se-post]`);
    if (box && e.target.matches('textarea')) setPostOpen(box, true);
  }

  function onPostPress(e) {
    const box = document.querySelector(`[data-se-sec="activity"] ${POST_BOX}[data-se-post="open"]`);
    if (!box || box.contains(e.target) || box.querySelector('textarea')?.value.trim()) return;
    // The emoji picker opens outside the box: a press in it keeps the box open
    if (e.target.closest?.('[class*="Emoticon"], [class*="emoticon"]')) return;
    setPostOpen(box, false);
  }

  function onPostKey(e) {
    if (e.key !== 'Escape') return;
    const box = e.target.closest?.(`[data-se-sec="activity"] ${POST_BOX}[data-se-post="open"]`);
    if (box) cancelPost(box);
  }

  /*
   * An empty feed (Steam's NoActivity, its one line): two faded entries in the feed's own shape, a
   * picture with Steam's line as its headline (activity-feed.css places it), then a picture, a
   * line and two screenshots, so the space reads as the feed waiting
   */
  const NO_ACTIVITY = `.${C.NoActivity}`;
  const GHOST_PIC = '<div class="se-feed-ghost-row"><span class="se-feed-ghost-pic"></span><div class="se-feed-ghost-body">';

  function placeEmptyFeed() {
    for (const box of document.querySelectorAll(`[data-se-sec="activity"] ${NO_ACTIVITY}`)) {
      if (box.querySelector(':scope > .se-feed-ghost')) continue;
      const ghost = own('div', 'se-feed-ghost');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.innerHTML = `${GHOST_PIC}</div></div>${GHOST_PIC}<span class="se-feed-ghost-line"></span><div class="se-feed-ghost-shots"><span></span><span></span></div></div></div>`;
      box.prepend(ghost);
    }
  }

  function placePostBox() {
    for (const sec of document.querySelectorAll('[data-se-sec="activity"]')) {
      const steam = sec.querySelector(`:is(.${C.ViewLastNews}, .ViewLastNews)`);
      if (steam) mark(steam, 'data-se-replaced');
      // The post box: the one not in a comment thread (a reply box is the same component)
      const box = [...sec.querySelectorAll(POST_BOX)].find((b) => !b.closest(RV_THREAD_IN));
      if (!box) continue;
      if (!box.hasAttribute('data-se-post')) setPostOpen(box, false);
      let pic = box.querySelector(':scope > .se-post-av');
      if (!pic) {
        pic = own('img', 'se-post-av');
        pic.alt = '';
      }
      // Drawn as the feed's pictures are, with your status ring (activity-feed.css data-se-fr-pic)
      const me = myPersona();
      const src = SE.run(() => me.avatar_url_medium);
      if (src && pic.getAttribute('src') !== src) pic.src = src;
      mark(pic, 'data-se-fr-pic');
      if (me) mark(pic, 'data-se-fr-state', frState(me));
      if (box.firstElementChild !== pic) box.prepend(pic);
      const controls = box.querySelector(POST_CONTROLS);
      const post = controls?.querySelector(`:scope > ${POST_BUTTON}`);
      let cancel = controls?.querySelector(':scope > .se-post-cancel');
      if (!post) {
        drop(cancel);
        continue;
      }
      if (!cancel) {
        cancel = own('button', 'se-post-cancel');
        cancel.type = 'button';
        cancel.textContent = SE.t('Cancel');
        cancel.addEventListener('click', (e) => {
          e.stopPropagation();
          cancelPost(box);
        });
      }
      if (cancel.nextElementSibling !== post) post.before(cancel);
    }
  }

  const RATE_BAR = `:is(.${C.RatingBar}, .RatingBar)`;
  const RATE_LIKE = `:is(.${C.LikeButton}, .LikeButton)`;
  const RATE_COMMENT = `:is(.${C.CommentButton}, .CommentButton)`;
  const RATE_CAN = `:is(.${C.CanClick}, .CanClick)`;
  const RATE_AWARD = `:is(.${C.Reactions}, .Reactions)`;
  const NUMERIC = /^\s*\d[\d.,\s\u00a0\u202f]*$/;

  const shortNum = (n) =>
    (n >= 1e6
      ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`
      : n >= 1e3
        ? `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}K`
        : String(n)
    ).replace(/\.0(?=[KM])/, '');

  function rateParts(btn) {
    const kids = [...btn.children];
    const count = kids.find((c) => !c.querySelector('*') && NUMERIC.test(c.textContent));
    const icon = kids.find((c) => c !== count && (c.matches('svg') || c.querySelector('svg')));
    return count && icon ? { count, icon } : null;
  }

  function markRateBar(bar, btns) {
    mark(bar, 'data-se-rate-bar');
    btns.forEach((b, i) => {
      const kind = b.matches(RATE_LIKE)
        ? 'like'
        : b.matches(RATE_COMMENT)
          ? 'comment'
          : b.matches(RATE_AWARD)
            ? 'award'
            : bar.querySelector(RATE_LIKE) || bar.querySelector(RATE_COMMENT)
              ? 'award'
              : i === btns.length - 1
                ? 'like'
                : i === btns.length - 2
                  ? 'comment'
                  : 'award';
      mark(b, 'data-se-rate', kind);
      if (b.matches(RATE_CAN) || kind !== 'like') unmark(b, 'data-se-rated');
      else mark(b, 'data-se-rated');
      const parts = rateParts(b);
      if (!parts) return;
      const n = parseInt(parts.count.textContent.replace(/\D/g, ''), 10) || 0;
      mark(parts.icon, 'data-se-rate-icon');
      mark(parts.count, 'data-se-rate-count', shortNum(n));
      // None yet: an entry with nothing at all keeps its buttons out of the flow (feed-groups.js)
      if (!n) mark(b, 'data-se-rate-zero');
      else unmark(b, 'data-se-rate-zero');
    });
  }

  const RV_THREAD_IN = `:is(.${C.ActivityCommentThread}, .ActivityCommentThread, .${C.ActivityCommentThreadMinimized}, .ActivityCommentThreadMinimized)`;
  const ADD_REPLY = `:is(.${C.AddReply}, .AddReply)`;

  function onCommentPill(e) {
    const pill = e.target.closest?.('[data-se-sec="activity"] [data-se-rate="comment"]');
    const inner = pill?.closest(RV_THREAD_IN);
    const root = inner?.parentElement;
    if (!root) {
      // A click anywhere else closes an open reply box (its text stays, hidden, for the next open)
      for (const open of document.querySelectorAll('[data-se-sec="activity"] [data-se-reply]')) {
        if (!open.contains(e.target)) {
          open.removeAttribute('data-se-reply');
          schedule();
        }
      }
      return;
    }
    if (root.hasAttribute('data-se-reply')) {
      root.removeAttribute('data-se-reply');
      e.stopPropagation();
      e.preventDefault();
      schedule();
      return;
    }
    root.setAttribute('data-se-reply', '');
    schedule();
    if (root.querySelector(ADD_REPLY)) {
      e.stopPropagation();
      e.preventDefault();
    }
    let tries = 0;
    const focus = () => {
      const area = root.querySelector(`${ADD_REPLY} textarea`);
      if (area) area.focus();
      else if (tries++ < 20) requestAnimationFrame(focus);
    };
    requestAnimationFrame(focus);
  }

  function placeRatings() {
    const seen = new Set();
    for (const bar of document.querySelectorAll(RATE_BAR)) {
      if (bar.__seWoke || bar.closest(RV_THREAD_IN)) continue;
      bar.__seWoke = true;
      for (let n = bar.parentElement, i = 0; n && i < 4; n = n.parentElement, i++) {
        const fn = propsOf(n)?.onMouseEnter;
        if (typeof fn === 'function' && !fn.__se) {
          // Steam fills the bar on hover; a stand-in event wakes it once without a real pointer.
          try {
            fn({ type: 'mouseenter', target: n, currentTarget: n, preventDefault() {}, stopPropagation() {} });
          } catch { /* Steam's handler refused the stand-in event: the bar fills on a real hover */ }
          break;
        }
      }
    }
    for (const bar of document.querySelectorAll(RATE_BAR)) {
      seen.add(bar);
      markRateBar(bar, [...bar.children].filter((c) => rateParts(c)));
    }
    const bars = new Map();
    for (const svg of document.querySelectorAll(`[data-se-sec="activity"] ${EVENT} svg`)) {
      if (svg.closest(`[class^="se-"], [class*=" se-"], :is(.${C.ActiveScreenshot}, .ActiveScreenshot)`)) continue;
      const btn = (svg.parentElement === svg.closest('div') ? svg.parentElement : svg.closest('div'))?.parentElement;
      const bar = btn?.parentElement;
      if (!bar || seen.has(bar) || !rateParts(btn)) continue;
      if (!bars.has(bar)) bars.set(bar, new Set());
      bars.get(bar).add(btn);
    }
    for (const [bar, set] of bars) if (set.size >= 2) markRateBar(bar, [...bar.children].filter((c) => set.has(c)));
  }

  Object.assign(ns, {
    onCommentPill, onEmoClick, onPostFocus, onPostKey, onPostPress, openShot, placeEmoDot, placeFeedEvents,
    myPersona, placeEmptyFeed, placeFeedShots, placeFeedVideos, placePostBox, placeRatings, shotsOf,
  });
})(window.__se);
