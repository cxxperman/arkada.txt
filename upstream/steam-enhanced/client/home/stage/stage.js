/*
 * The hero stage (games, art, logo, counters, Play / Install, the strip and its cycle) and the
 * layout pass that places the stage and the board (stage/board.js) on Home, measures them and
 * tears them down.
 * The stage's style is the cinematic corner: the game's block in the lower left over the art,
 * the strip of games in the lower right. What it shows follows stage-settings.js.
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const {
    applyStageLook, artImg, clearMarks, closeMenu, compact,
    cycleSeconds, dropAllOwn, fitGrids, hours, mark, NARROW_AT,
    schedule, scrollerOf, setHTML, stageSettings,
  } = ns;
  const { live } = ns;

  const { navigate, t } = SE;

  live.scope = null;
  live.scroller = null;
  live.stage = null;
  live.apps = [];
  live.selected = 0;
  let appsSig = '';
  let paused = false; // the player paused switching (pressing the showing game's thumbnail)
  let cycling = false; // the beat runs: each turn ends when its bar has filled (cycleTurn)
  let turnMs = 0; // a turn's length while the beat runs
  let turnAt = 0; // when the showing game's turn began (its bar placed)
  let cycleDue = false;
  let backstop = 0; // the turn's backstop timer (armBackstop)
  const logos = new Map();

  function buildStage() {
    const el = document.createElement('div');
    el.className = 'se-hs-stage';
    el.innerHTML =
      '<div class="se-hs-art" aria-hidden="true"><div class="se-hs-grade"></div></div>' +
      '<div class="se-hs-body">' +
      '<button type="button" class="se-hs-title" data-act="page" title="' + SE.esc(t('Open game page')) + '"><span class="se-hs-name"></span></button>' +
      '<div class="se-hs-side">' +
      '<div class="se-hs-top"><span class="se-hs-by" hidden></span><span class="se-hs-chips"></span></div>' +
      '<p class="se-hs-desc" hidden></p>' +
      '<div class="se-hs-row">' +
      '<div class="se-hs-actions"><button type="button" class="se-hs-play" data-act="play"></button></div>' +
      '<div class="se-hs-meta"></div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="se-hs-strip" role="group" aria-label="' + SE.esc(t('Featured games')) + '"></div>';
    el.addEventListener('click', onClick);
    // The bar's fill is the beat's clock: the turn ends when it has filled, so the switch, the bar and
    // the art's push-in (stage-hero.css) keep one time, holds included (they pause the fill)
    el.addEventListener('animationend', (e) => {
      // A full trailer's bar only shows its progress: the trailer's end ends the turn (endTurn)
      if (e.animationName === 'se-hs-fill' && !e.target.hasAttribute('data-se-hs-media-turn')) endBar(e.target);
    });
    // The art that faded out lets go of its push-in once gone (select)
    el.addEventListener('transitionend', (e) => {
      if (e.propertyName === 'opacity' && e.target.matches('.se-hs-layer[data-se-hs-out]:not([data-on])')) {
        e.target.removeAttribute('data-se-hs-out');
      }
    });
    return el;
  }

  function onClick(e) {
    const thumb = e.target.closest('.se-hs-thumb');
    if (thumb) {
      const i = Number(thumb.dataset.i);
      // The showing game's thumbnail pauses and resumes switching (WCAG 2.2.2): one control on
      // the strip already there, for the pointer and the keyboard alike
      if (i === live.selected && cycles()) paused = !paused;
      select(i);
      restartCycle();
      return;
    }
    const actEl = e.target.closest('[data-act]');
    const act = actEl?.dataset.act;
    const app = live.apps[live.selected];
    if (!act || !app) return;
    if (act === 'play') {
      ns.playAct(app);
    } else if (act === 'page') {
      navigate(`/library/app/${app.appid}`);
    }
  }

  function buildGames() {
    const art = live.stage.querySelector('.se-hs-art');
    const grade = art.querySelector('.se-hs-grade');
    art.querySelectorAll('.se-hs-layer').forEach((l) => l.remove());
    // Logos only for the games shown: Random picks new ones each visit
    for (const id of logos.keys()) if (!live.apps.some((a) => a.appid === id)) logos.delete(id);
    const strip = live.stage.querySelector('.se-hs-strip');
    strip.textContent = '';
    // The thumbnails share the strip's width (stage-hero.css): more games, smaller thumbnails
    SE.cssVar(strip, '--se-hs-n', String(Math.max(1, live.apps.length)));

    live.apps.forEach((app, i) => {
      const layer = document.createElement('div');
      layer.className = 'se-hs-layer';
      art.insertBefore(layer, grade); // its art loads when it's next up (ensureLayerArt)

      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'se-hs-thumb';
      b.dataset.i = String(i);
      b.setAttribute('aria-label', app.display_name || '');

      const pic = document.createElement('span');
      pic.className = 'se-hs-pic';
      pic.appendChild(artImg(ns.wideURLs(app), 'se-hs-thumbimg')); // the wide capsule: art with the game's name

      b.appendChild(pic);
      strip.appendChild(b);
    });
    applyStageLook();
  }

  const isShown = (app) => live.apps[live.selected]?.appid === app.appid;

  function makeLogo(app, urls) {
    const entry = { ok: true, first: urls[0] };
    entry.img = artImg(urls, 'se-hs-logo', () => {
      entry.ok = false;
      if (isShown(app)) paintGame();
    });
    logos.set(app.appid, entry);
    return entry;
  }

  /*
   * A logo still loading or failed once Steam has the game's details (data.js whenArtDetails)
   * starts again from Steam's fuller list; a loaded one stays (no flash)
   */
  function logoFor(app) {
    const entry = logos.get(app.appid);
    if (entry) return entry;
    const made = makeLogo(app, ns.logoURLs(app));
    ns.whenArtDetails(app.appid, () => {
      const urls = ns.logoURLs(app);
      const now = logos.get(app.appid);
      if (now !== made || urls[0] === made.first || (made.ok && !made.img.hasAttribute('data-se-art-wait'))) return;
      makeLogo(app, urls);
      if (isShown(app)) paintGame();
    });
    return made;
  }

  function paintGame() {
    const app = live.apps[live.selected];
    if (!live.stage || !app) return;
    const show = stageSettings().details;
    const title = live.stage.querySelector('.se-hs-title');
    const logo = logoFor(app);
    const useLogo = show.logo && logo.ok;
    title.querySelectorAll('.se-hs-logo').forEach((img) => {
      if (img !== logo.img || !useLogo) img.remove();
    });
    if (useLogo && logo.img.parentElement !== title) title.prepend(logo.img);
    SE.mark(title, 'data-logo', useLogo ? 'yes' : 'no');
    title.querySelector('.se-hs-name').textContent = app.display_name || '';

    const ach = ns.achievementsOf(app.appid);
    // A stat as the game page's play bar: its icon (stage-hero.css, by data-stat), its label over its value
    const stat = (kind, label, value, extra = '', over = '') =>
      `<span class="se-hs-stat" data-stat="${kind}"${extra}>${over}<em>${label}</em><b>${value}</b></span>`;
    const info = ns.infoOf(app.appid);
    const now = ns.playersOf(app.appid);
    const { recent } = ns.playtimeOf(app);
    const parts = [];
    // The button says when it was last played while the game is ready (play-state.js): not twice
    if (show.last && app.rt_last_time_played && !ns.saysLast?.(app)) {
      parts.push(stat('last', SE.esc(t('Last played')), SE.esc(SE.day(app.rt_last_time_played, { recent: true }))));
    }
    if (show.hours) {
      const lately = recent ? ` title="${SE.esc(t('{time} in the last two weeks', { time: hours(recent) }))}"` : '';
      parts.push(stat('hours', SE.esc(t('Play time')), SE.esc(ns.hoursText(app)), lately));
    }
    if (ach && show.ach) {
      const done = ach.got === ach.total;
      const shine = '<span class="se-ach-shine" aria-hidden="true"><i></i><i></i><i></i></span>';
      parts.push(stat('ach', SE.esc(t('Achievements')), `${ach.got} / ${ach.total}`, done ? ' data-perfect' : '', done ? shine : ''));
    }
    const meta = live.stage.querySelector('.se-hs-meta');
    setHTML(meta, parts.join(''));

    const chips = [];
    if (info?.pct != null && show.reviews) {
      const tone = info.pct >= 70 ? 'good' : info.pct >= 40 ? 'mixed' : 'bad';
      chips.push(`<span class="se-hs-chip" data-reviews="${tone}"><b>${info.pct}%</b>${SE.esc(info.score || t('positive'))}</span>`);
    }
    if (now != null && now > 0 && show.live) {
      chips.push(`<span class="se-hs-chip" data-live>${SE.esc(t('{n} playing now')).replace('{n}', `<b>${SE.esc(compact(now))}</b>`)}</span>`);
    }
    setHTML(live.stage.querySelector('.se-hs-chips'), chips.join(''));

    const desc = live.stage.querySelector('.se-hs-desc');
    const text = (show.desc && info?.text) || '';
    if (desc.textContent !== text) desc.textContent = text;
    desc.hidden = !text;

    const by = live.stage.querySelector('.se-hs-by');
    const byText = show.by ? [info?.dev, info?.year || ''].filter(Boolean).join(' · ') : '';
    if (by.textContent !== byText) by.textContent = byText;
    by.hidden = !byText;

    ns.paintPlay?.();
  }

  /*
   * Only the art on show and the next in the cycle are loaded: eight full-size heroes decoded
   * at once cost a lot of memory for layers nobody sees.
   */
  function heroImg(layer, urls) {
    const img = artImg(urls, 'se-hs-hero');
    // The blurred fill behind the art (stage-hero.css) paints whichever URL actually loaded
    img.addEventListener('load', () => SE.cssVar(layer, '--se-hs-art', `url(${JSON.stringify(img.currentSrc)})`));
    return img;
  }

  function ensureLayerArt(layer, app) {
    if (!layer || !app || layer.firstChild) return;
    const urls = ns.heroURLs(app);
    const img = heroImg(layer, urls);
    layer.appendChild(img);
    /*
     * Once Steam has the game's details its fuller list leads with the current hero: the bare
     * names before it can miss, or load a past season's art (core/runtime-art.js). The image
     * gets it, the old one kept until the new one has loaded
     */
    ns.whenArtDetails(app.appid, () => {
      const fresh = ns.heroURLs(app);
      if (!layer.isConnected || fresh[0] === urls[0]) return;
      const next = heroImg(layer, fresh);
      next.addEventListener('load', () => img.remove(), { once: true });
      layer.appendChild(next);
    });
  }

  // Appearance › Window backdrop: the game whose art it draws while Home is the page
  // (client/game-page/backdrop.js), 0 for Steam's own Home or a news post open over it
  const newsOpen = () => Boolean(SE.run(() => SE.mainWindow().m_history.location.state?.event_to_show)); // no state: a route opened without one
  const backdropApp = () => (ns.homeMode() === 'steam' || newsOpen() ? 0 : live.apps[live.selected]?.appid || 0);
  const paintBackdrop = () => window.__seGamePageParts?.placeBackdrop?.();

  function select(i) {
    if (!live.stage || !live.apps.length) return;
    live.selected = Math.max(0, Math.min(live.apps.length - 1, i || 0));
    const layers = live.stage.querySelectorAll('.se-hs-layer');
    const next = (live.selected + 1) % live.apps.length;
    ensureLayerArt(layers[live.selected], live.apps[live.selected]);
    ensureLayerArt(layers[next], live.apps[next]);
    layers.forEach((l, n) => {
      // The art going keeps its push-in while it fades (stage-hero.css), not snapping back
      if (n !== live.selected && l.hasAttribute('data-on')) l.setAttribute('data-se-hs-out', '');
      l.toggleAttribute('data-on', n === live.selected);
    });
    const switching = cycles();
    SE.attr(live.stage, 'data-se-hs-paused', switching && paused ? '' : null);
    live.stage.querySelectorAll('.se-hs-thumb').forEach((thumb, n) => {
      const on = n === live.selected;
      const name = live.apps[n]?.display_name || '';
      thumb.toggleAttribute('data-on', on);
      thumb.setAttribute('aria-pressed', on ? 'true' : 'false');
      thumb.setAttribute('aria-label', on && switching ? (paused ? t('{name}: resume switching games', { name }) : t('{name}: pause switching games', { name })) : name);
    });
    placeBar();
    paintGame();
    // Screenshots or the trailer behind the game now on show (stage-art.js)
    ns.paintArtMedia?.();
    ns.paintColour?.();
    paintBackdrop();
    ns.paintRest?.();
  }

  /*
   * The pass's geometry (Home's width, the room under the header, the board's width, the
   * strip's columns), kept between passes and across returns to Home: a mutation pass reads no
   * layout, nor does the first pass of a Home Steam is still building (~35 ms a switch). Read
   * again after a resize (main.js's ResizeObserver, only for a size that changed, and window
   * resize call staleGeometry), Home off, or a change to what shapes it (the board shown, a news
   * post open, the strip's kind).
   */
  let geo = null;
  let lastGeo = null; // the last measured, for a pass that already wrote (a Home swap, layout())
  let keptScroller = null;
  let geoKey = '';
  const staleGeometry = () => {
    geo = null;
  };

  // The strip's columns (set by stage-hero.css container queries); NaN without a strip
  const stripCols = () => {
    const strip = live.stage?.querySelector('.se-hs-strip');
    return strip ? parseInt(getComputedStyle(strip).getPropertyValue('--se-hs-cols'), 10) : NaN;
  };

  /*
   * Cards the strip shows, capped to the games. Kept in geo by measureStage; read here only with
   * no geometry (stale). Measured with no strip yet (Home's first pass reads before it builds one),
   * it isn't read here after that pass's writes, which forced a style pass of its own (33 ms on a
   * Reload UI): every card counts till the pass after layout measures it (settleGeometry)
   */
  function stripCount() {
    let cols = geo?.cols;
    if (!(cols > 0) && !geo) cols = stripCols();
    return Math.min(live.apps.length, cols > 0 ? cols : live.apps.length);
  }

  // Keep the shown game on a visible card after the strip narrows.
  function fitStrip() {
    if (live.apps.length && stageSettings().nav !== 'none' && live.selected >= stripCount()) select(0);
  }

  // Games switch on their own: a beat set, more than one game, a strip to show it
  const cycles = () => cycleSeconds() > 0 && live.apps.length > 1 && stageSettings().nav !== 'none';

  /*
   * The turn's bar, filling from empty over --se-hs-cycle: under the thumbnail as its own track,
   * inside the dot when the strip is dots, unseen with no strip or one game (it still keeps the time)
   */
  function placeBar() {
    clearTimeout(backstop);
    backstop = 0;
    live.stage?.querySelectorAll('.se-hs-prog').forEach((bar) => bar.remove());
    if (!live.stage || !cycling) return;
    // Shown only where the player can see games switch (cycles: a strip, more than one game)
    const thumb = cycles() ? live.stage.querySelectorAll('.se-hs-thumb')[live.selected] : null;
    turnAt = performance.now();
    const bar = document.createElement('span');
    bar.className = 'se-hs-prog';
    if (!thumb) bar.setAttribute('data-se-hs-clock', '');
    if (mediaTurn()) timeBar(bar, ns.mediaLeft?.());
    (!thumb ? live.stage : stageSettings().nav === 'dots' ? thumb.querySelector('.se-hs-pic') : thumb).appendChild(bar);
    // A full trailer's turn ends with the trailer (endTurn), its bar only shows how far it got
    if (!bar.hasAttribute('data-se-hs-media-turn')) armBackstop(bar, turnMs);
  }

  // The turn whose bar has filled ends, unless another bar took its place first (a game picked)
  const endBar = (bar) => SE.settled(() => bar.isConnected && cycleTurn());

  /*
   * The bar's fill ends the turn, so a fill that never ended (stopped or paused by another
   * stylesheet, its animationend missed) held one game for good. Not a poll: one timer per turn
   * looks at the fill once its time is up. Still running: the rest of it. Held by the stage's own
   * holds (the keyboard's focus, out of sight, a trailer's wait): again a second later,
   * as the fill waits too. Otherwise the turn ends here.
   */
  const BACKSTOP_SLACK_MS = 1000;
  function armBackstop(bar, ms) {
    clearTimeout(backstop);
    backstop = setTimeout(() => checkTurn(bar), Math.max(0, ms) + BACKSTOP_SLACK_MS);
  }

  // Out of sight it stops looking; layout() arms it again back on Home (rearmBackstop)
  function checkTurn(bar) {
    backstop = 0;
    if (!cycling || !bar.isConnected || live.stage.hasAttribute('data-se-hs-idle')) return;
    const fill = bar.getAnimations({ subtree: true }).find((a) => a.animationName === 'se-hs-fill');
    const length = fill?.effect?.getComputedTiming().duration;
    const at = fill?.currentTime;
    if (fill?.playState === 'running' && at < length) return armBackstop(bar, length - at);
    if (live.stage.querySelector(':focus-visible')) return armBackstop(bar, 0);
    endBar(bar);
  }

  function rearmBackstop() {
    const bar = live.stage?.querySelector('.se-hs-prog:not([data-se-hs-media-turn])');
    if (cycling && bar && !backstop) armBackstop(bar, 0);
  }

  /*
   * Full trailer (Background art, stage-art.js): the game's turn lasts its trailer. Its bar fills over
   * what's left of it (mediaLeft: seconds), waits unfilled while that isn't known yet (null) or the
   * stream stalls (holdTurn), and the trailer's end ends the turn (endTurn); a game with no full
   * trailer (0) keeps the setting's beat.
   */
  const mediaTurn = () => stageSettings().motion === 'trailer-full' && !SE.still();

  function timeBar(bar, left) {
    if (left === 0) return;
    bar.setAttribute('data-se-hs-media-turn', '');
    if (left == null) bar.setAttribute('data-se-hs-wait', '');
    else bar.style.setProperty('--se-hs-cycle', `${left.toFixed(2)}s`);
  }

  // The trailer playing or known missing, or the background changed: the bar starts over, timed again
  function timeTurn() {
    if (cycling) placeBar();
  }

  function holdTurn(on) {
    live.stage?.querySelector('.se-hs-prog[data-se-hs-media-turn]')?.toggleAttribute('data-se-hs-wait', on);
  }

  // The trailer has ended: the next game, unless nothing switches now (false: it plays again)
  function endTurn() {
    if (!cycling || !live.stage?.isConnected || live.stage.querySelector(':focus-visible')) return false;
    SE.settled(cycleTurn);
    return true;
  }

  function restartCycle() {
    SE.attr(live.stage, 'data-se-hs-idle', null);
    // At rest a slower beat, where they switch at all (stage-rest.js)
    const seconds = cycleSeconds() && (ns.restSeconds?.() || cycleSeconds());
    const beat = Boolean(seconds);
    cycling = beat && !paused;
    // The art's push-in runs over each game's turn while there's a beat and motion isn't reduced
    // (stage-hero.css), the player's pause too: its timing changing mid-push would jump the art
    const push = beat && !SE.still();
    SE.attr(live.stage, 'data-se-hs-cycling', push ? '' : null);
    turnMs = cycling ? seconds * 1000 : 0;
    if (push) keepPush(seconds);
    placeBar();
  }

  /*
   * A new beat (rest's slower one, or Auto-switch changed) stretches the art's push-in mid-way: the
   * browser keeps its elapsed time, so the art would jump to where that time falls on the new
   * length. Each push keeps its share of the way instead, only when the beat changes.
   */
  function keepPush(seconds) {
    if (!live.stage) return;
    const before = parseFloat(live.stage.style.getPropertyValue('--se-hs-cycle'));
    // Each push's length read before the new beat is written: the beat plus the fade into the next game
    const pushes = before > 0 && before !== seconds
      ? [...live.stage.querySelectorAll('.se-hs-layer[data-on] .se-hs-hero, .se-hs-layer[data-se-hs-out] .se-hs-hero')]
        .flatMap((hero) => hero.getAnimations())
        .filter((a) => a.animationName === 'se-hs-push')
        .map((a) => [a, a.effect.getComputedTiming().duration])
      : [];
    live.stage.style.setProperty('--se-hs-cycle', `${seconds}s`);
    for (const [a, was] of pushes) {
      const now = was + (seconds - before) * 1000; // the fade's part stays as it was
      if (was > 0 && now > 0 && Number.isFinite(a.currentTime)) a.currentTime *= now / was;
    }
  }

  /*
   * A turn's bar has filled (its animationend, read after the next layout: SE.settled). The hold
   * pauses the fill in CSS (stage-hero.css): the keyboard's focus in the stage (Enter on Play would
   * launch the next game otherwise); the pointer never holds (the thumbnail's press pauses).
   * Out of sight (another page over Home, or the window hidden) the next bar waits paused
   * (data-se-hs-idle, cleared by layout() back on Home) and the art's push-in with it.
   */
  function cycleTurn() {
    if (!cycling || !live.stage?.isConnected) return;
    const idle = document.visibilityState !== 'visible' || !SE.visible(live.stage);
    SE.attr(live.stage, 'data-se-hs-idle', idle ? '' : null);
    const shown = stageSettings().nav === 'none' ? live.apps.length : stripCount();
    if (idle || shown < 2) {
      placeBar();
      return;
    }
    select((live.selected + 1) % shown);
  }

  let appliedVh = 0;
  let pendingVh = 0;
  let pendingAt = 0;
  let settleTimer = 0;
  const SETTLE_MS = 180;
  const HEADROOM = 8;
  let locked = [];
  // The stage's ancestors at the last lock: the same chain, still marked, needs no new pass
  let lockedChain = [];

  function lockScroll() {
    const chain = [];
    for (let p = live.scope.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      chain.push(p);
    }
    if (
      chain.length === lockedChain.length &&
      chain.every((el, i) => el === lockedChain[i]) &&
      locked.every((el) => el.hasAttribute('data-se-hs-scroll-lock'))
    ) {
      return;
    }
    // Reads (computed overflow, scroll offsets), then writes
    const want = chain.filter(
      (p) => p.hasAttribute('data-se-hs-scroll-lock') || /(auto|scroll|overlay)/.test(getComputedStyle(p).overflowY)
    );
    want.push(document.body, document.documentElement);
    const fresh = want.filter((el) => !el.hasAttribute('data-se-hs-scroll-lock'));
    const scrolled = fresh.filter((el) => el.scrollTop);
    for (const el of locked) {
      if (!want.includes(el)) SE.unmark(el, 'data-se-hs-scroll-lock');
    }
    for (const el of scrolled) el.scrollTop = 0;
    for (const el of fresh) SE.mark(el, 'data-se-hs-scroll-lock');
    locked = want;
    lockedChain = chain;
  }

  function unlockScroller() {
    for (const el of locked) SE.unmark(el, 'data-se-hs-scroll-lock');
    locked = [];
    lockedChain = [];
  }

  /*
   * Once Home is laid out (SE.afterLayout: its reads free): Steam's scroll box found and kept, and
   * the geometry read again (a board measured by Home's width, a stage against the window)
   */
  let scrollerWait = null;
  let geometryWait = null;
  function findScroller(home) {
    scrollerWait?.cancel();
    scrollerWait = SE.afterLayout(home, () => {
      scrollerWait = null;
      if (live.scope !== home) return;
      live.scroller = keptScroller = scrollerOf(home);
      geo = null;
      schedule();
    });
  }
  function settleGeometry(el) {
    geometryWait?.cancel();
    geometryWait = SE.afterLayout(el.isConnected ? el : live.scope, () => {
      geometryWait = null;
      geo = null;
      schedule();
    });
  }

  // swapping: Steam drew a new Home in the old one's place. The scroll lock stays: taken off <html>
  // and <body> and put back in the same pass, it restyled the window twice (lockScroll follows a
  // new chain itself)
  function teardown(leaving, swapping) {
    scrollerWait?.cancel();
    geometryWait?.cancel();
    scrollerWait = geometryWait = null;
    closeMenu();
    if (!swapping) unlockScroller();
    clearMarks();
    dropAllOwn(leaving);
    ns.dropBoard(leaving);
    ns.stopRest?.(); // first: waking selects the game, which starts its media and cycle
    ns.stopArtMedia?.();
    ns.stopPlay?.();
    if (!leaving) appsSig = '';
    live.stage?.remove();
    cycling = false;
    clearTimeout(backstop);
    backstop = 0;
    cycleDue = true;
    live.scope = null;
    live.scroller = null;
    appliedVh = 0;
    pendingVh = 0;
    clearTimeout(settleTimer);
    if (!leaving) geo = null;
    paintBackdrop();
  }

  const setOn = (on) => SE.attr(document.documentElement, 'data-se-hs-on', on ? '' : null);

  const usable = () =>
    document.visibilityState !== 'hidden' &&
    innerWidth >= 480 &&
    innerHeight >= 360 &&
    (!live.scroller || live.scroller === document.scrollingElement || (geo ? geo.view : live.scroller.clientHeight) >= 300);

  let isNarrow = false;
  // The board's bottom margin (--se-space-5); folded, its bar's (--se-space-2)
  const BOARD_MARGIN = 24;
  const FOLDED_MARGIN = 8;
  // The widest the art grows with no panels under it (its line alone): the stage fills the window, and so does it
  const HERO_FULL = '190%';
  /*
   * The stage's most height in a portrait window: the art's there (240% of the width at Steam's hero
   * shape, stage-hero.css) and the game's block under it. The board follows right after, and what's
   * left of a very tall window stays empty at its foot, not between the art and the block. Figured
   * from the width, not the block's own height, so nothing moves from one game to the next.
   */
  const stageMost = (boardW) => (innerHeight > innerWidth && boardW > 0 ? Math.round(boardW * 0.78) + 552 : Infinity);

  // Reads only: the room under the header, the board's width and the strip's columns (read
  // here with the rest: read later, after the pass's writes, it forced a style pass of its own)
  function measureStage() {
    /*
     * Steam's scroll box not found yet (Home's first pass, under the loader's cover while Steam still
     * builds the page): the window alone, no reads. Home's rect read there forced Steam's layout (21 ms
     * on a Reload UI); no width keeps nothing (layout()), and the pass once Home is laid out measures it
     */
    if (!live.scroller) return { view: innerHeight, measured: Math.max(420, innerHeight - HEADROOM), boardW: 0, cols: 0 };
    const view = live.scroller.clientHeight || innerHeight;
    const top =
      live.scope.getBoundingClientRect().top -
      (live.scroller.getBoundingClientRect?.().top || 0) +
      live.scroller.scrollTop;
    return {
      view,
      measured: Math.max(420, Math.round(view - Math.max(0, top)) - HEADROOM),
      boardW: ns.boardWidth(),
      cols: stripCols(),
    };
  }

  // Writes only, from measureStage()'s numbers: the board's height, the stage gets the rest.
  function applyStageDimensions({ measured, boardW }, folded) {
    const now = performance.now();

    if (!appliedVh || measured === appliedVh) {
      appliedVh = measured;
      pendingVh = 0;
    } else if (measured !== pendingVh) {
      pendingVh = measured;
      pendingAt = now;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(schedule, SETTLE_MS + 20);
    } else if (now - pendingAt >= SETTLE_MS) {
      appliedVh = measured;
      pendingVh = 0;
    }

    const vh = appliedVh;
    /*
     * The board as tall as its capsules need (board.js's boardIdeal, from its width), but never
     * more than its share of the room (boardShare), so it shrinks with a shorter window instead of leaving
     * the stage to take all of it; never under its least row, and the stage the rest, never
     * under 340 px. A taller window doesn't grow it past what its capsules need: the stage
     * takes that.
     */
    const room = Math.round(vh * ns.boardShare(boardW));
    const want = Math.min(ns.boardIdeal(boardW, room), room);
    const openBox = Math.max(0, Math.min(Math.max(want, ns.ROW_LEAST), vh - 340 - BOARD_MARGIN));
    const boardBox = ns.boardGone() ? 0 : folded ? ns.FOLD_H : openBox;
    // Raised over the stage from its line (board.js boardPeek): as tall as it opens, the stage as folded
    if (folded && boardBox && ns.boardPeek()) ns.sizeBoard(openBox, Math.max(0, openBox - ns.FOLD_H));
    else ns.sizeBoard(boardBox);
    const boardH = boardBox ? boardBox + (folded ? FOLDED_MARGIN : BOARD_MARGIN) : 0;
    const stageH = Math.max(340, Math.min(vh - boardH, stageMost(boardW)));

    SE.cssVar(live.stage, '--se-hs-vh', `${vh}px`);
    SE.cssVar(live.stage, '--se-hs-h', `${stageH}px`);
    SE.cssVar(live.stage, '--se-hs-hero-max', boardBox && !folded ? null : HERO_FULL);
    if (live.scope.hasAttribute('data-se-hs-event')) unlockScroller();
    // Its reads (a computed style per ancestor) once Steam's scroll box is found: the pass after the build
    else if (live.scroller) lockScroll();
  }

  function layout() {
    if (live.scope && !usable()) return;
    // Back on Home: resume the art's push-in now rather than at the next cycle tick.
    if (live.stage?.hasAttribute('data-se-hs-idle') && document.visibilityState === 'visible') {
      SE.attr(live.stage, 'data-se-hs-idle', null);
      rearmBackstop();
    }
    const lib = document.querySelector('.LibraryHome');
    const home = lib?.parentElement;
    if (!home) {
      if (live.scope) teardown(true);
      return;
    }
    // Home off (the title bar's Home switch, home-mode.js): Steam's own Home
    if (ns.homeMode() === 'steam') {
      if (live.scope) teardown();
      setOn(false);
      return;
    }
    live.apps = ns.stageApps();
    if (!live.apps.length) {
      if (live.scope) teardown();
      setOn(false);
      return;
    }
    let swapped = false;
    if (live.scope !== home) {
      if (live.scope) {
        teardown(true, true);
        swapped = true;
      }
      live.scope = home;
      /*
       * Steam's scroll box outlives each Home: kept. Its search reads a computed style per
       * ancestor, which while Steam is still building the page paid for that build's style pass
       * (17 ms on a Reload UI): looked for once the page is laid out (findScroller), the pass
       * measuring against the window till then
       */
      live.scroller = keptScroller?.isConnected && keptScroller.contains(home) ? keptScroller : null;
      if (!live.scroller) findScroller(home);
    }

    // The board; with every panel removed, its line with Add panels (nothing with that hidden too)
    const folded = ns.boardLine();
    // A news post open over Home (Library route state event_to_show): Steam's Home shows it
    const eventOpen = newsOpen();
    const key = `${folded}|${ns.boardGone()}|${eventOpen}|${stageSettings().nav}`;
    const sameShape = key === geoKey;
    if (!sameShape) {
      geoKey = key;
      geo = null;
    }
    /*
     * Reads before this pass writes anything: measured after the stage and board went in, they
     * forced a style pass of their own (25 ms in Home's first pass on a Reload UI). A board not in
     * the page yet is measured by Home's width: read again once laid out (settleGeometry)
     */
    const board = ns.boardEl();
    // A swap (Steam drew a new Home) already took the old stage out: a read now paid that style pass
    // (43 ms at startup). The last numbers, Home as big as before, read again once laid out
    if (!geo && swapped && sameShape && lastGeo) {
      geo = lastGeo;
      settleGeometry(board);
    } else if (!geo) {
      geo = lastGeo = measureStage();
      isNarrow = (live.scroller ? live.scope.clientWidth : innerWidth) <= NARROW_AT;
      if (!board.isConnected || !live.scroller || !live.stage?.isConnected) settleGeometry(board);
    }

    if (!live.stage) live.stage = buildStage();
    if (live.stage.parentElement !== live.scope) live.scope.prepend(live.stage);
    if (board.previousElementSibling !== live.stage) live.stage.after(board);

    clearMarks(new Set([live.scope]));
    mark(live.scope, 'data-se-hs');
    SE.attr(live.scope, 'data-se-hs-event', eventOpen ? '' : null);
    SE.attr(live.scope, 'data-se-hs-narrow', isNarrow ? '' : null);

    const sig = live.apps.map((a) => a.appid).join(',');
    if (sig !== appsSig) {
      const keepId = live.apps[live.selected]?.appid;
      appsSig = sig;
      buildGames();
      const again = live.apps.findIndex((a) => a.appid === keepId);
      select(again >= 0 && live.selected !== 0 ? again : 0);
      restartCycle();
    } else {
      paintGame();
    }
    applyStageLook();

    if (cycleDue) {
      cycleDue = false;
      if (!cycling) restartCycle();
    }
    setOn(true);
    ns.startPlay?.();
    ns.startRest?.();

    // The reads (above, kept from the last pass unless stale), then the writes they decide: sizes
    // first, then the page of panels and their fit.
    const dims = geo;
    // Read while Home wasn't laid out (no width: a 4-column board at its least height): not kept, so
    // the next pass reads again; kept, it held until a resize, every panel on a page of its own.
    // Dropped after fitStrip, which reads the strip's columns itself with no geo (a forced style pass)
    applyStageDimensions(dims, folded);
    const fits = ns.paintBoard(dims.boardW);
    fitGrids(fits);
    fitStrip();
    if (!(dims.boardW > 0)) geo = null;
    ns.paintColour?.();
    paintBackdrop();
  }

  // What's left of the showing game's turn (ms), 0 while games don't switch: the screenshots share it (stage-art.js)
  const turnLeft = () => (cycling && turnMs ? Math.max(0, turnMs - (performance.now() - turnAt)) : 0);

  /** destroy(): let go of the stage element. */
  function forgetStage() {
    live.stage = null;
  }

  Object.assign(ns, {
    backdropApp, endTurn, forgetStage, holdTurn, layout, paintGame, restartCycle, select, setOn, staleGeometry, teardown,
    timeTurn, turnLeft,
  });
})(window.__se);
