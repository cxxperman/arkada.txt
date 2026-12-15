/*
 * Game page › the page shown in two steps instead of as Steam builds it (layout.css):
 *
 *   the hero  the art (data-se-art-wait) and the logo (data-se-logo-wait) held until both are
 *             loaded and decoded, the art a bare name until Steam has the game's details (its
 *             current art replaces it then; a bare logo shows, swapped in place), the logo trimmed (play-bar.js; a game opened before keeps its
 *             trim, so it's at once) and, on an HDR screen, known untagged (core/runtime-art.js);
 *             they fade in together: the logo used to change size as its trim landed
 *   the bar   the play bar held (data-se-bar-wait) until the hero shows
 *   the band  the band and everything under it held (data-se-gp-wait) until the hero shows and
 *             the band is measured (layout.js) and, for a game known to have achievements, their
 *             banner drawn (its fade starts a step after the bar's). Steam's info card text isn't
 *             waited for (~1 s on every visit, revisits too, held the page empty): it fills in
 *             as it lands.
 *
 * A non-Steam game or mod waits only for what it has: art and a logo of its own, and a plugin's
 * description and achievements (Steam Cartridges); Steam has none for it, and each of those waited
 * out the cap on an empty page.
 *
 * A game seen before this session, at this window's width: the card's box keeps the height it had
 * last time (data-se-info-room, layout.css) and its text fades in there once Steam has it; the
 * details it remembers (achievements or none) stand in until Steam's come. warm.js asks for a
 * game's details before its page opens, so they come sooner.
 *
 * Nothing to wait for, no wait: art, a logo or a description Steam's data says the game hasn't got
 * ends its hold at once, and the steps' delays go (data-se-quick) after a short wait, or when the hero
 * was shown a while before. A part that never comes (Steam's data late or missing) waits WAIT_MS at most. Each wait is per
 * game: Steam reuses the page for the next game, and keeps a page you left mounted.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { appIdOf, CONTAINER, LOGO, logoSettled, schedule } = ns;
  const { live } = ns;
  const { C, mark, run, unmark } = SE;

  const WAIT_MS = 1500;
  const LATE_MS = 600; // a remembered card's text fading in: the mark kept this long (layout.css)
  const LOOK_MS = 150; // between two looks while something is held
  const STAGGER_MS = 250; // the hero shown this long ago: what follows needs no step of its own after it
  const QUICK_MS = 300; // a wait this short: everything shows together
  const DECODE_MS = 100; // a loaded image's decode waited for at most this long
  const HEADER = `.${C.AppDetailsOverviewPanel_Header}`;
  // The hero itself: Steam's blurred copies come before it and load after it
  const ART = `img.${C.ImgSrc}:not(.${C.ImgBlur})`;
  // The info card's own box (layout.js INFO): Steam suspends it while the game's details load
  const INNER = `:scope > .${C.AppGameInfoContainer} > .${C.ConciseContainer_Container} > .${C.InnerContainer}`;
  const PAGE = `.${C.AppDetailsMain}`;
  const BAR = `${CONTAINER} > .${C.InPage}`;
  const HERO_HELD = '[data-se-art-wait], [data-se-logo-wait]';
  // Each held box → its holds by mark → [the game it waits for, since, the timer that looks again
  // at the cap, what it waited for at the last look (the profiler's Game pages scenario reads it)]
  live.revealWaits = new Map();
  // A game seen this session → { w: the window's width, infoH: its info card's height, ach: has achievements }
  const seen = new Map();
  const measuring = new Set(); // appids whose card is being measured
  const lateTimers = new Set();
  const shownAt = new WeakMap(); // header → when its hero was let go

  // Held from the first pass that sees `el` for this game; released once `waitsFor()` names
  // nothing left (''), or at the cap
  function hold(el, attr, waitsFor) {
    const app = appIdOf(el);
    let holds = live.revealWaits.get(el);
    if (!holds) live.revealWaits.set(el, (holds = new Map()));
    let wait = holds.get(attr);
    if (!wait || wait[0] !== app) {
      if (wait) clearTimeout(wait[2]);
      // A look at the cap: a part that never comes makes no change for a pass to see
      wait = [app, performance.now(), setTimeout(schedule, WAIT_MS)];
      holds.set(attr, wait);
      mark(el, attr);
    }
    if (!el.hasAttribute(attr)) return;
    wait[3] = waitsFor();
    const now = performance.now();
    if (!wait[3] || now - wait[1] >= WAIT_MS) {
      clearTimeout(wait[2]);
      const heroAt = shownAt.get(el.closest(PAGE)?.querySelector(HEADER)) ?? now;
      SE.attr(el, 'data-se-quick', now - wait[1] < QUICK_MS || now - heroAt > STAGGER_MS ? '' : null);
      unmark(el, attr);
    }
  }

  // A non-Steam game or a mod, as Steam tells one
  const ownApp = (el) => Boolean(run(() => SE.appStore().GetAppOverviewByAppID(appIdOf(el)).BIsModOrShortcut()));

  const loaded = (img) => Boolean(img?.complete && img.naturalWidth);

  /*
   * Loaded and decoded: a big hero loaded but not decoded yet paints nothing, so its fade ran over
   * an empty box and the art popped in a moment later (seen in Steam). Decoded once per address,
   * waited for DECODE_MS at most: a 4K hero's decode is redone on every visit, revisits too, and
   * held the page ~0.4 s more while Steam built it; past that the fade's first steps, near
   * transparent, cover its end.
   */
  const decodes = new WeakMap(); // img → { src, done, at }
  function ready(img) {
    if (!loaded(img)) return false;
    const src = img.currentSrc || img.src;
    const last = decodes.get(img);
    if (last?.src === src) return last.done || performance.now() - last.at >= DECODE_MS;
    const entry = { src, done: false, at: performance.now() };
    decodes.set(img, entry);
    img.decode().catch(() => { /* not decodable: shown as it is */ }).then(() => {
      entry.done = true;
      schedule();
    });
    return false;
  }

  const libraryArt = () => run(() => SE.libraryArt());
  const overviewOf = (app) => run(() => SE.appStore().GetAppOverviewByAppID(app));

  /*
   * Steam's top capsule component (sp.js), above the banner's TopCapsule, once what it says is final:
   * its state's bHasHeaderImage / bHasLogoImage are false for a game without that art, or once every
   * source failed, but also until it has the game's images, which come with the game's details (a
   * non-Steam game's are known at once). Null until then, or while it still shows the last game.
   */
  function bannerOf(header) {
    const app = appIdOf(header);
    if (!ownApp(header) && !run(() => libraryArt().GetAppDetails(app))) return null;
    const banner = SE.fromProps(header.querySelector(`.${C.TopCapsule}`), 24, (p, fiber) => {
      const node = fiber.stateNode;
      return node?.state && typeof node.state === 'object' && 'bHasLogoImage' in node.state ? node : undefined;
    });
    return banner && Number(banner.props.appid) === Number(app) ? banner : null;
  }

  /*
   * A bare hero or logo name drawn before Steam has the game's details: once they come the current
   * file takes its place at once (Steam, and core/runtime-art.js's refresher), a changed game's art
   * snapping to other art after it showed (seen in Steam). The hero is held for them (the cap still
   * holds); a logo isn't (logoWaitsFor).
   */
  const BARE = /\/\d+\/(?:library_hero\.jpg|logo\.png)(?:[?#]|$)/;
  const bareEarly = (header, img) =>
    BARE.test(img?.getAttribute('src') || '') && !ownApp(header) && !run(() => libraryArt().GetAppDetails(appIdOf(header)));

  // No art of a kind: none listed, or all tried. Details just in, React can still hold the empty list
  const noArt = (has, given, listed) => has === false && (given?.length > 0 || !(listed?.length > 0));

  // Steam adds the logo after the art and hides it until it marks it Loaded (display: none,
  // sp.css): it's waited for, unless Steam has none to draw
  function logoWaitsFor(header) {
    const logo = header.querySelector(LOGO);
    if (!logo) {
      const banner = bannerOf(header);
      if (!banner) return 'no logo';
      const { bHasLogoImage: has } = banner.state;
      // It has one, and none is drawn: the logo is set to Hidden
      if (has) return '';
      const listed = run(() => libraryArt().GetLogoImages(overviewOf(appIdOf(header))).rgLogoImages);
      return noArt(has, banner.props.rgLogoImages, listed) ? '' : 'no logo';
    }
    // A bare logo isn't held for the details (~1 s): the current one replaces it in place once it's
    // loaded and, on an HDR screen, untagged (core/runtime-art.js), with nothing hidden between
    // Steam draws it once it marks it Loaded, in its own load handler: on a revisit that runs ~0.3 s
    // after the image is in, behind Steam drawing the whole page. Shown once it's in instead
    // (data-se-logo-in, layout.css)
    if (!ready(logo)) return 'logo loading';
    mark(logo, 'data-se-logo-in');
    if (logo.hasAttribute('data-se-hdr-wait')) return 'logo colours';
    return logoSettled(logo) ? '' : 'logo trim';
  }

  function artWaitsFor(header) {
    const art = header.querySelector(ART);
    if (bareEarly(header, art)) return 'details';
    if (ready(art)) return '';
    const banner = bannerOf(header);
    if (!banner) return 'art loading';
    const listed = run(() => libraryArt().GetHeroImages(overviewOf(appIdOf(header))).rgHeroImages);
    return noArt(banner.state.bHasHeaderImage, banner.props.rgHeaderImages, listed) ? '' : 'art loading';
  }

  // The hero first: the bar and the band wait while their page's art or logo is still held
  const heroShown = (el) => !el.closest(PAGE)?.querySelector(HEADER)?.matches(HERO_HELD);

  // The game's details in (they bring the description: the info card holds more than its cover)
  // and the band measured; the details say whether it has achievements, and then the band waits
  // for their banner. Read from Steam's details store (SE.libraryArt): the play bar's row's props
  // don't carry them
  const ACH_SHOWN = '[data-se-sec="achievements"] .se-ach-banner, [data-se-sec="achievements"][data-se-ach-ready]';

  function ownBandWaitsFor(c) {
    const inner = c.querySelector(INNER);
    const text = run(() => SE.global('appDetailsStore').GetAppData(appIdOf(c)).descriptionsData.strSnippet);
    if (text && !(inner?.childElementCount > 1)) return 'description';
    if (inner && !c.hasAttribute('data-se-no-cover') && !live.bandH.has(c)) return 'band size';
    const ach = c.querySelector('[data-se-sec="achievements"]')?.firstElementChild;
    return !ach || c.querySelector(ACH_SHOWN) ? '' : 'achievements';
  }

  // The info card's text, still to come: Steam hasn't its descriptions, or has some (a delisted game can
  // have neither a description nor a developer)
  function textComing(app) {
    const data = run(() => SE.global('appDetailsStore').GetAppData(app));
    return !data?.descriptionsData || Boolean(data.descriptionsData.strSnippet || data.associationData?.rgDevelopers?.length);
  }

  // Off in Game page sections: never drawn, so not waited for
  const sectionOff = (name) => {
    const shown = SE.settings?.get('game-sections');
    return Array.isArray(shown) && !shown.includes(name);
  };

  // null when Steam's store changed: the band waits for the cap
  const detailsOf = (app) => (app && SE.run(() => SE.libraryArt?.()?.GetAppDetails?.(app))) || null;

  // What this session knows of a game's page, while the window is as wide as it was then
  function seenNow(app) {
    const memo = seen.get(app);
    return memo && memo.w === window.innerWidth ? memo : null;
  }

  function bandWaitsFor(c) {
    if (!heroShown(c)) return 'hero';
    if (ownApp(c)) return ownBandWaitsFor(c);
    const app = appIdOf(c);
    const memo = seenNow(app);
    // Steam's info card text and the game's details aren't waited for (~1 s on every visit): a game
    // seen before keeps its card's room, a first visit's band grows as they land
    const inner = c.querySelector(INNER);
    if (memo && inner && !(inner.childElementCount > 1) && textComing(app)) keepRoom(inner, memo.infoH);
    if (!live.bandH.has(c)) return 'band size';
    const details = detailsOf(app);
    if (!(details ? details.achievements?.nTotal > 0 : memo?.ach) || sectionOff('achievements')) return '';
    return c.querySelector(ACH_SHOWN) ? '' : 'achievements';
  }

  // The card's box holds its remembered height while Steam loads its text
  function keepRoom(inner, h) {
    if (inner.hasAttribute('data-se-info-room')) return;
    SE.cssVar(inner, '--se-gp-info-h', `${h}px`);
    mark(inner, 'data-se-info-room');
  }

  /*
   * Once the band shows with the card's text: the kept room let go (the text fading in, LATE_MS),
   * and the card measured for a later visit at the next rendering (no layout of its own)
   */
  function settleRoom(c) {
    const inner = c.querySelector(INNER);
    if (!inner || !(inner.childElementCount > 1) || c.hasAttribute('data-se-gp-wait')) return;
    if (inner.hasAttribute('data-se-info-room')) {
      unmark(inner, 'data-se-info-room');
      SE.cssVar(inner, '--se-gp-info-h', null);
      mark(inner, 'data-se-info-late');
      const timer = setTimeout(() => {
        lateTimers.delete(timer);
        unmark(inner, 'data-se-info-late');
      }, LATE_MS);
      lateTimers.add(timer);
    }
    const app = appIdOf(c);
    const details = detailsOf(app);
    if (!details || seenNow(app) || measuring.has(app)) return;
    measuring.add(app);
    const w = window.innerWidth;
    SE.rectsOf([inner], ([rect]) => {
      measuring.delete(app);
      if (rect?.height) seen.set(app, { w, infoH: Math.round(rect.height), ach: details.achievements?.nTotal > 0 });
    });
  }

  // A hero both of whose holds are let go, for the game it shows now
  function settledFor(header) {
    if (header.matches(HERO_HELD)) return false;
    const holds = live.revealWaits.get(header);
    const app = appIdOf(header);
    return holds?.get('data-se-art-wait')?.[0] === app && holds.get('data-se-logo-wait')?.[0] === app;
  }

  function placeReveal() {
    for (const [el, holds] of live.revealWaits) {
      if (el.isConnected) continue;
      for (const [, wait] of holds) clearTimeout(wait[2]);
      live.revealWaits.delete(el);
    }
    for (const header of document.querySelectorAll(HEADER)) {
      // The art and the logo let go together: one came a moment after the other (the logo over an
      // empty banner, or the art over a missing logo while its colours were looked at). A hero
      // already shown for this game isn't looked at: this runs on every change Steam makes to the
      // page, and the look walks its React tree. Looked at while either is held, so the logo
      // decodes alongside the art.
      const logoLeft = settledFor(header) ? '' : logoWaitsFor(header);
      hold(header, 'data-se-art-wait', () => artWaitsFor(header) || logoLeft);
      hold(header, 'data-se-logo-wait', () => (header.hasAttribute('data-se-art-wait') ? 'art' : logoLeft));
      if (header.matches(HERO_HELD)) shownAt.delete(header);
      else if (!shownAt.has(header)) shownAt.set(header, performance.now());
    }
    for (const bar of document.querySelectorAll(BAR)) hold(bar, 'data-se-bar-wait', () => (heroShown(bar) ? '' : 'hero'));
    for (const c of document.querySelectorAll(CONTAINER)) {
      hold(c, 'data-se-gp-wait', () => bandWaitsFor(c));
      if (!ownApp(c)) settleRoom(c);
    }
    lookAgain();
  }

  /*
   * What ends a wait can come without a change in the page (the game's details saying it has no
   * art, no description), and Steam tells a window's script of none of it: while something is held
   * the holds alone are looked at, every LOOK_MS, WAIT_MS at most. A pass only when one lets go.
   */
  let look = 0;
  // Counted from this part's own holds: SE.art marks a theme image still trying its copies with the
  // same data-se-art-wait, and Home's lazy ones kept a count of the document's going, the looks
  // with it, every LOOK_MS while Home was open
  const heldCount = () => {
    let held = 0;
    for (const [el, holds] of live.revealWaits) {
      if (!el.isConnected) continue;
      for (const attr of holds.keys()) if (el.hasAttribute(attr)) held++;
    }
    return held;
  };
  function lookAgain() {
    clearTimeout(look);
    look = heldCount() ? setTimeout(() => {
      const before = heldCount();
      placeReveal();
      if (heldCount() !== before) schedule();
    }, LOOK_MS) : 0;
  }

  // An art or logo image loading: a pass to see the hero whole (the page's own load listener)
  function onRevealLoad(event) {
    if (event.target.matches?.(`${HEADER} ${ART}, ${LOGO}`)) schedule();
  }

  /** destroy(): the looks at the cap stop, the kept rooms go. */
  function stopReveal() {
    clearTimeout(look);
    lateTimers.forEach(clearTimeout);
    lateTimers.clear();
    for (const inner of document.querySelectorAll('[data-se-info-room]')) SE.cssVar(inner, '--se-gp-info-h', null);
    for (const [, holds] of live.revealWaits) for (const [, wait] of holds) clearTimeout(wait[2]);
    live.revealWaits.clear();
  }

  Object.assign(ns, { onRevealLoad, placeReveal, stopReveal });
})(window.__se);
