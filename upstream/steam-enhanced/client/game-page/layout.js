/*
 * Game Details page layout: tags each overview card ([data-se-sec]) and sets its row span
 * (--se-span) so the two-column grid stacks cards without gaps; places the HowLongToBeat card
 * (compat/hltb-for-steam/hltb-for-steam.js) among them.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { appIdOf, cardPad, drop, own, schedule } = ns;
  const { live } = ns;

  const { C, esc, fromProps, mark, cssVar: setVar, unmark } = SE;

  live.hltb = undefined;

  const CONTAINER = `.${C.ColumnContainer_Container}`;
  const COLUMNS = `:scope > .${C.ColumnContainer}`;
  const RIGHT = `.${C.RightColumn}`;
  const LEFT = `.${C.LeftColumn}`;
  const SEEK = C.SeekTarget;
  const CONTROLLER = `.${C.ControllerSectionBody}, .${C.ControllerSupportSectionHeader}`;
  const HEADING = `.${C.SectionHeader}`;
  const NARROW = 'data-se-gp-narrow';
  const REVIEW_ASK = `.${C.ReviewContainer}`;
  const SUMMARY = `.${C.GamePlaySummaryContainer}`;
  const BODY = `:is(.${C.Body}, .Body)`;
  const RIGHT_CONTROLS = `.${C.RightControls}`;
  const APP_BUTTONS = `.${C.AppButtonsContainer}`;
  const ASSOCIATION = `.${C.ConciseContainer_Container} .${C.Association}`;
  // The info card's own box: InnerContainer (the cover, Description, Stats, Features) and, beside
  // it, Steam's notes about how the game runs (a shortcut's explanation, Steam Play's tool)
  const INFO = `:scope > .${C.AppGameInfoContainer} > .${C.ConciseContainer_Container}`;
  // What the band holds, for a resized element (fit): the info card's pieces, How Long To Beat
  const BAND_PIECE = `.${C.AppGameInfoContainer} > .${C.ConciseContainer_Container}, .se-hltb-card`;
  const NAME = `.${C.ConciseContainer_Name}`;

  const NAMES = new Set([
    'friends',
    'additionalcontent',
    'achievements',
    'notes',
    'cards',
    'dlc',
    'workshop',
    'screenshots',
    'review',
    'activityrollup',
    'activity',
    'community',
  ]);

  const sectionName = (el) =>
    fromProps(el, 6, (p) => (typeof p.name === 'string' && NAMES.has(p.name) ? p.name : null));

  // The levels whose children are the page grid's pieces (layout.css's :where() list)
  const atGridLevel = (p, c, cols) =>
    p === c ||
    (cols && p === cols) ||
    p.classList.contains(C.LeftColumn) ||
    p.classList.contains(C.RightColumn) ||
    p.classList.contains(C.ConciseContainer_Container) ||
    p.classList.contains(C.InnerContainer);

  /*
   * A non-Steam game's page with no info card (STEAM-NOTES.md, Game page): its custom cover in the
   * cover's place, the theme's own box, laid out as Steam's Portrait alone (layout-missing.css).
   * Built again when its address changes (a cover set while the page shows); none without art, and
   * none with a card in the band beside it (the band's places would put it under the card).
   */
  const COVER = 'se-gp-cover';
  function ownCover(c, skip) {
    const box = c.querySelector(`:scope > .${COVER}`);
    const appid = skip ? 0 : appIdOf(c);
    const app = appid ? SE.run(() => SE.appStore().GetAppOverviewByAppID(appid)) : null;
    // Steam's own sources only: a shortcut has nothing on the CDN
    const urls = app && SE.isShortcut(app) ? SE.coverURLs(app, SE.appStore(), { steam: true }) : [];
    const key = urls.length ? `${appid} ${urls[0]}` : '';
    if (box && box.dataset.app === key) return box.hidden ? null : box;
    drop(box);
    if (!key) return null;
    const next = own('div', COVER);
    next.dataset.app = key;
    next.setAttribute('aria-hidden', 'true');
    // No copy of it loads: the box stays, hidden, so it isn't tried at every pass
    next.append(SE.art.img(urls, `${COVER}-img`, () => {
      next.hidden = true;
      schedule();
    }));
    c.prepend(next);
    return next;
  }

  function tagSections(c) {
    const cols = c.querySelector(COLUMNS);
    // The review prompt and the Post-Game Summary (your entries, summary.js) move under
    // Activity's heading (layout.css): their grid piece (Steam puts both in Spotlights, the prompt
    // before any spotlight) carries the heading, the feed's own steps aside, and the prompt goes
    // first in it
    const box = c.querySelector(REVIEW_ASK);
    let ask = box || c.querySelector(SUMMARY);
    while (ask && ask.parentElement && !atGridLevel(ask.parentElement, c, cols)) ask = ask.parentElement;
    // Not the page itself, nor a section of Steam's that holds it
    if (ask === c || ask?.classList.contains(SEEK)) ask = null;
    for (const old of c.querySelectorAll('[data-se-sec="reviewask"]')) {
      if (old !== ask) {
        unmark(old, 'data-se-sec');
        unmark(old, 'data-se-heading');
      }
    }
    if (ask) mark(ask, 'data-se-sec', 'reviewask');
    const slot = ask && box !== ask ? [...ask.children].find((el) => el.contains(box)) : null;
    for (const old of c.querySelectorAll('[data-se-rv-slot]')) if (old !== slot) unmark(old, 'data-se-rv-slot');
    if (slot) mark(slot, 'data-se-rv-slot');
    if (ask) SE.attr(ask, 'data-se-rv-prompt', slot ? '' : null);
    for (const el of c.querySelector(INFO)?.children || []) {
      if (el !== ask && !el.classList.contains(C.InnerContainer)) mark(el, 'data-se-sec', 'notice');
    }
    if (!cols) return;
    // With the info card shown for a non-Steam game (Steam Cartridges), Steam says the same there and
    // in its own section
    const said = new Set([...c.querySelectorAll(`${INFO} > [data-se-sec="notice"]`)].map((el) => el.textContent.trim()));
    for (const [col, side] of [
      [cols.querySelector(`:scope > ${RIGHT}`), 'right'],
      [cols.querySelector(`:scope > ${LEFT}`), 'left'],
    ]) {
      if (!col) continue;
      for (const el of col.children) {
        if (el === ask) continue;
        const seek = el.classList.contains(SEEK);
        const name = seek
          ? sectionName(el)
          : side === 'left'
            ? 'notice'
            : el.querySelector(CONTROLLER)
              ? 'controller'
              : 'mastersubincluded';
        SE.attr(el, 'data-se-sec', name);
        // Some games get a card Steam renders with nothing in it: it steps out, hairline and all; so
        // does a note said already
        const text = el.textContent.trim();
        const blank = (name === 'notice' && text && said.has(text)) || !(text || el.querySelector('img, video, svg, canvas'));
        SE.attr(el, 'data-se-blank', blank ? '' : null);
      }
    }
    const feed = cols.querySelector('[data-se-sec="activity"]');
    // Turned off in Game page sections (reviewask: the review prompt and the Post-Game Summary), the
    // feed keeps its own heading
    const askShown = SE.settings?.get('game-sections');
    const askOff = Array.isArray(askShown) && !askShown.includes('reviewask');
    const heading = ask && !askOff && feed?.querySelector(HEADING)?.textContent.trim();
    SE.attr(ask, 'data-se-heading', heading || null);
    SE.attr(c, 'data-se-rv-ask', heading ? '' : null);
    // A game without achievements (Steam keeps the section, empty): the band's middle takes the
    // room (layout-missing.css); so does one Game page sections turns off
    const shown = SE.settings?.get('game-sections');
    const achOff = Array.isArray(shown) && !shown.includes('achievements');
    // The band's parts off: it closes up round them (layout-missing.css). The cover stays in place,
    // unseen: the band is measured from it (bandReads)
    const bandOff = Array.isArray(shown) ? ['cover', 'info', 'hltb', 'achievements'].filter((part) => !shown.includes(part)).join(' ') : '';
    SE.attr(c, 'data-se-gp-off', bandOff || null);
    SE.attr(c, 'data-se-no-ach', !achOff && cols.querySelector('[data-se-sec="achievements"]')?.firstElementChild ? null : '');
    // A non-Steam game's info card (a plugin's, Steam Cartridges) can hold its cover alone
    // ("alone": nothing beside it in the band either); one without art is Steam's title on a
    // plain ground
    const info = c.querySelector(`${INFO} > .${C.InnerContainer}`);
    // Without a plugin Steam draws no info card for one: the theme's cover alone (ownCover)
    const free = c.hasAttribute('data-se-no-ach') && !c.querySelector(':scope > .se-hltb-card');
    const cover = ownCover(c, Boolean(info) || !free);
    SE.attr(c, 'data-se-own-cover', cover ? '' : null);
    const bare = Boolean(cover) || info?.childElementCount === 1;
    const alone = bare && free;
    SE.attr(c, 'data-se-bare', bare ? (alone ? 'alone' : '') : null);
    // No info card at all (a non-Steam game without art): no cover either, and no band measured
    SE.attr(c, 'data-se-no-cover', !cover && ((alone && info.textContent.trim()) || !info?.firstElementChild) ? '' : null);
    // A short side card whose partner is missing takes the column's whole width (layout.css); on a
    // narrow page (layout-narrow.css), or with the side cards on the left
    // (options/library/side-cards-left.css: a column too narrow for two), every card does
    const whole = c.hasAttribute(NARROW) || SE.settings?.get('side-cards') === 'left';
    for (const [a, b] of PAIRS) {
      const one = cols.querySelector(`[data-se-sec="${a}"]`);
      const two = cols.querySelector(`[data-se-sec="${b}"]`);
      // A partner Game page sections turns off counts as missing
      const both = one && two && (!Array.isArray(shown) || (shown.includes(a) && shown.includes(b)));
      for (const el of [one, two]) SE.attr(el, 'data-se-solo', both && !whole ? null : '');
    }
  }

  /*
   * The short side cards that share a row, each in half the side cards' column (layout.css). A
   * pair takes the taller one's span, so both halves end together and nothing packs into a gap,
   * and its height (--se-pair-h) for the divider between them.
   */
  const PAIRS = [
    ['controller', 'notes'],
    ['additionalcontent', 'workshop'],
  ];
  const PARTNER = new Map(PAIRS.flatMap(([a, b]) => [[a, b], [b, a]]));
  const spanOf = (h) => String(h > 0 ? Math.ceil((h + GAP) / ROW) : 1);

  // The pair partner of a side card sharing its row, if both are there
  function partnerOf(el) {
    const other = PARTNER.get(el.dataset.seSec);
    if (!other || el.hasAttribute('data-se-solo')) return null;
    return el.parentElement?.querySelector(`:scope > [data-se-sec="${other}"]`) || null;
  }

  const ROW = 1;
  const GAP = 16;
  live.sizer = undefined;
  const sized = new Set();

  function pieces(c) {
    const out = [];
    for (const el of c.querySelector(INFO)?.children || []) {
      if (el.classList.contains(C.InnerContainer)) out.push(...el.children);
      else out.push(el);
    }
    const cols = c.querySelector(COLUMNS);
    if (cols) {
      for (const el of cols.children) {
        if (el.matches(`${RIGHT}, ${LEFT}`)) out.push(...el.children);
        else out.push(el);
      }
    }
    out.push(...c.querySelectorAll(':scope > :is(.se-gp-cover, .se-hltb-card, .se-news)'));
    return out;
  }

  /*
   * The play bar's height while it shows (--se-bar-h), which it keeps once Steam hides it for the
   * compact bar (play-bar.css)
   */
  function keepBarHeight({ target, borderBoxSize }) {
    const bar = target.classList;
    if (!bar.contains(C.InPage) || bar.contains(C.HidePlayBar)) return;
    const h = borderBoxSize?.[0]?.blockSize;
    if (h) setVar(target, '--se-bar-h', `${h}px`); // 0: the page left mounted, hidden
  }

  /*
   * Each piece's span from its own height, written in the ResizeObserver's callback: it runs
   * after layout and before paint, so the span lands in the frame the piece first shows (a frame
   * later, a new card flashed on one row over the others). Per piece, on whichever page it is:
   * Steam keeps the page you left mounted (hidden), and the first page in the window isn't always
   * the one shown. Sizes change only through the observer (it reports each piece once on observe).
   */
  function fit(entries) {
    // The band is measured only when what resized can move it: its own pieces, How Long To Beat,
    // or a frame (the scroll box, the hero, the play bar); none: refitBand. The feed's cards below
    // resize all through a scroll, and a read each time cost ~15 ms/s
    const moved = !entries.length || entries.some((e) => frames.has(e.target) || e.target.closest(BAND_PIECE));
    writeBands(moved ? bandReads() : []);
    fitPieces(entries);
  }

  function fitPieces(entries) {
    for (const entry of entries) {
      if (frames.has(entry.target)) {
        keepBarHeight(entry);
        continue;
      }
      const el = entry.target;
      el.__seH = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
      // Without the info card the achievements sit under How Long To Beat, past its height (layout-missing.css)
      if (el.classList.contains('se-hltb-card')) setVar(el.parentElement, '--se-gp-hltb', `${Math.ceil(el.__seH)}px`);
      const mate = partnerOf(el);
      if (mate?.__seH === undefined) {
        setVar(el, '--se-span', spanOf(el.__seH));
        continue;
      }
      const tall = Math.max(el.__seH, mate.__seH);
      const span = spanOf(tall);
      // --se-pair-h: the divider between the halves runs the taller one's height (layout.css)
      for (const half of [el, mate]) {
        setVar(half, '--se-span', span);
        setVar(half, '--se-pair-h', `${Math.ceil(tall)}px`);
      }
    }
  }

  function writeBands(bands) {
    let changed = false;
    for (const [c, h, gap, hero, cut] of bands) {
      if (hero) writeHero(hero);
      if (cut) writeDesc(c, cut);
      const narrow = !gap;
      if (live.bandH.get(c) === h && c.__seBandGap === gap) continue;
      changed ||= live.bandH.get(c) !== h || narrow !== c.hasAttribute(NARROW);
      live.bandH.set(c, h);
      SE.attr(c, NARROW, narrow ? '' : null);
      c.__seBandGap = gap;
      for (const [name, v] of [['--se-gp-band', h], ['--se-gp-gap', gap]]) setVar(c, name, narrow ? null : `${v}px`);
    }
    // The achievements' icons are sized to the band's height (achievements.js)
    if (changed) schedule();
  }

  /*
   * The band under the hero fills the first screen: its height (--se-gp-band, layout.css) is the
   * room from its top to the page's scroll box foot, less the band's foot margin, so what follows
   * (Friends, the news…) starts just past the window's foot. Read in the observer's callback (after
   * layout) before any write; the band's top is the cover's (the info card's first piece, row 3).
   * The middle's spare height goes above How Long To Beat (--se-gp-gap). The scroll
   * box is observed too, for a window resized in height, with the hero and the play bar over the band. A room shorter than the middle's pieces
   * gives way to them, or to BAND_LEAST, so the band then runs past the window's foot: an ultrawide
   * window's hero alone takes the first screen. Nor does it outgrow the page's width (a tall
   * window's): its cover, as wide as two thirds of it, squeezed the columns. A page too narrow for
   * them all is marked (layout-narrow.css) and its band left alone: no properties, gap 0.
   */
  const BAND_FOOT = 32; // --se-space-6, the band's foot margin
  const CARD_GAP = 16; // --se-space-4, the same with its pieces in cards (sections-cards.css)
  const BAND_LEAST = 360; // the achievements' heading, banner, recent unlocks and a row of icons
  const BAND_MOST = 0.3; // of the page's width: a cover a fifth of it
  const NARROW_W = 1500; // under this the band's columns don't fit
  const NARROW_ACH = 560; // the achievements' height then (layout-narrow.css)
  const BAND_GAP = 24; // --se-space-5, the least gap above How Long To Beat
  const TOP_GAPS = 24 + 16; // under the facts (--se-space-5) and the description (--se-space-4)
  const MORE_GAP = 16; // under the features, with more facts after them (--se-space-4, facts.js)
  live.bandH = new WeakMap();
  const frames = new Set(); // what the band's place hangs on, not pieces: the scroll box, the hero, the play bar
  /*
   * The scroll box moved without a change of size: back from the Store or Community, Steam shows the
   * Library at the window's top for a moment, then under the title bar, and the band kept the 48 px
   * more it had measured. Its foot goes past the window's then, which this sees.
   */
  live.boxSight = undefined;
  const sights = new Set();
  function watchPlace(box) {
    if (sights.has(box)) return;
    live.boxSight ??= new IntersectionObserver(() => fit([]), { threshold: [0, 0.9, 0.95, 0.98, 1] });
    sights.add(box);
    live.boxSight.observe(box);
  }
  const scrollerOf = new WeakMap();

  function findScroller(c) {
    if (scrollerOf.has(c)) return scrollerOf.get(c);
    let box = c.parentElement;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    scrollerOf.set(c, box || null);
    return box || null;
  }

  function bandReads() {
    const out = [];
    live.bandStale = false;
    for (const c of sizedContainers) {
      const first = c.isConnected && c.querySelector(`${INFO} > .${C.InnerContainer}`)?.firstElementChild;
      const box = first && scrollerOf.get(c);
      if (!box) continue;
      // Measured only at the page's top: scrolled past the play bar, Steam swaps it for its compact
      // bar, and what's above the band can change height then (a bar whose height isn't known yet,
      // keepBarHeight), so a read grew the band (and the cover with it) by that much, kept once
      // back at the top. The last read stands meanwhile.
      const width = box.clientWidth;
      if (!width) continue; // the page left mounted, hidden
      if (width < NARROW_W) {
        c.__seBandBox = '';
        // The hero at its own height, the description whole
        const hero = heroOf(c);
        const desc = first.parentElement.querySelector(`:scope > .${DESC}`);
        out.push([c, NARROW_ACH, 0, hero && [hero.header, 0], desc && [desc, 0, false, 0]]);
        continue;
      }
      const size = `${width}x${box.clientHeight}`;
      const scrolled = box.scrollTop > 0 && live.bandH.has(c);
      if (scrolled) {
        // Measured again once a scroll settles at the top (page.js, refitBand). A window resized
        // while scrolled can't keep the band of its old size (its columns ran over what follows):
        // until then it is as tall as its pieces need, and follows them (__seBandOwn)
        live.bandStale = true;
        if (c.__seBandBox === size && !c.__seBandOwn) continue;
      }
      c.__seBandBox = size;
      c.__seBandOwn = scrolled;
      const at = first.getBoundingClientRect();
      if (!at.height && !at.width) continue; // the page left mounted, hidden
      const frame = box.getBoundingClientRect();
      const hero = heroOf(c);
      // The band's top as if the page were at its top and the hero at its own height (without the
      // room fitHero gave or took), and the foot of what shows: the box's, within the window
      const top = at.top + box.scrollTop - (hero?.was ?? 0);
      const foot = Math.min(frame.top + box.clientHeight, innerHeight);
      const room = Math.round(foot - top - (cardPad() ? CARD_GAP : BAND_FOOT));
      const h = scrolled ? 0 : Math.min(room, Math.round(width * BAND_MOST));
      // The middle's pieces (the facts, description, features, more facts, How Long To Beat): the room their
      // own heights and the top block's fixed gaps leave goes above How Long To Beat, so it ends at
      // the band's foot (heights only: the gap doesn't change them, so a second read gives the same)
      // Only pieces in the band: Steam puts more in the info card that lands under it (its Steam
      // Deck compatibility bar)
      // The description at its whole height (scrollHeight), cut or not, so a cut never feeds the next read
      const desc = first.parentElement.querySelector(`:scope > .${DESC}`);
      let content = 0;
      let hltbShown = false;
      for (const el of [...first.parentElement.children, c.querySelector(':scope > .se-hltb-card')]) {
        if (!el || el === first || el.classList.contains('se-gp-desc-more')) continue;
        const r = el.getBoundingClientRect();
        if (r.top < at.bottom - 1) content += el === desc ? desc.scrollHeight : r.height;
        if (el.classList.contains('se-hltb-card')) hltbShown = r.height > 0;
      }
      // How Long To Beat's foot margin ends the band (layout.css); without it (none for the game, or
      // Game page sections turns it off) the gap above takes that room, or what follows rose into the
      // first screen
      const footless = hltbShown ? 0 : cardPad() ? CARD_GAP : BAND_FOOT;
      const more = first.parentElement.querySelector(':scope > .se-gp-facts') ? MORE_GAP : 0;
      // Never shorter than the middle needs: in a smaller window (1080p) its text took more than
      // the room, the grid grew to hold it, and the cover (its width) and the
      // achievements, sized to the room, came out stretched or with an empty stretch under them
      // In a card (Section style: Cards) the gap holds its foot's padding and the room to the next
      const least = Math.max(BAND_GAP, cardPad());
      if (hero) hero.own = hero.hero.getBoundingClientRect().height - hero.was;
      const cut = descCut(c, desc, Math.ceil(content + TOP_GAPS + more + least) - room - heroGive(hero));
      content -= cut?.[1] ?? 0;
      const band = Math.max(h, BAND_LEAST + cardPad(), Math.ceil(content + TOP_GAPS + more + least));
      const gap = Math.max(least, Math.floor(band - content - TOP_GAPS - more)) + footless;
      out.push([c, band, gap, scrolled ? undefined : fitHero(hero, room - band), cut]);
    }
    return out;
  }

  /*
   * The first screen ends at the window's foot whichever of the Library and Friends dock are open.
   * The hero takes the room the band leaves under it (the band held short by BAND_MOST, both open)
   * and gives the room it lacks (the band's pieces taller than the room, both closed: the hero grows
   * with the page's width), between HERO_LEAST (the logo still clear) and HERO_MOST of the window's
   * height, never past its own height on either side. --se-gp-hero-fit on the header (layout.css);
   * only where the theme sizes the hero (not Steam's NoArt one). What the hero can't give comes off
   * the description, in whole lines down to DESC_LINES, faded, with More to show it whole (the band
   * then runs past the window's foot); only a window too short for those lines still does.
   */
  const HERO_LEAST = 180;
  const HERO_MOST = 0.6;
  const DESC = C.Account_Description;
  const DESC_LINES = 2;
  live.heroFit = new WeakMap(); // header → the px it was given
  live.descOpen = new WeakSet(); // containers whose description More showed whole

  // { header, hero, was }; `own` (its height less what it was given) set by the read
  function heroOf(c) {
    const header = c.closest(`.${C.AppDetailsMain}`)?.querySelector(`.${C.AppDetailsOverviewPanel_Header}`);
    const hero = header?.querySelector(`.${C.TopCapsule}`);
    if (!hero || (hero.classList.contains(C.NoArt) && !hero.hasAttribute('data-se-cover-hero'))) return null;
    return { header, hero, was: live.heroFit.get(header) ?? 0 };
  }

  const heroGive = (at) => (at?.own > 0 ? at.own - Math.min(at.own, HERO_LEAST) : 0);

  function fitHero(at, spare) {
    if (!(at?.own > 0)) return undefined; // the page left mounted, hidden
    const most = Math.max(at.own, innerHeight * HERO_MOST) - at.own;
    const least = Math.min(at.own, HERO_LEAST) - at.own;
    return [at.header, Math.round(Math.min(most, Math.max(least, spare)))];
  }

  // Read phase: [desc, px cut, More shown, its whole height] for `over` px the band lacks
  function descCut(c, desc, over) {
    if (!desc) return null;
    const full = desc.scrollHeight;
    const line = parseFloat(getComputedStyle(desc).lineHeight) || 20; // 'normal'
    const most = full - DESC_LINES * line;
    if (over <= 0 || most <= 0) return [desc, 0, false, full];
    if (live.descOpen.has(c)) return [desc, 0, true, full];
    return [desc, Math.min(most, Math.ceil(over / line) * line), true, full];
  }

  function writeDesc(c, [desc, px, shown, full]) {
    setVar(desc, '--se-gp-desc-h', px ? `${full - px}px` : null);
    SE.attr(desc, 'data-se-desc-cut', px ? '' : null);
    let btn = desc.nextElementSibling?.classList.contains('se-gp-desc-more') ? desc.nextElementSibling : null;
    if (!shown) return drop(btn);
    if (!btn) {
      btn = own('button', 'se-gp-desc-more');
      btn.type = 'button';
      btn.addEventListener('click', () => {
        if (!live.descOpen.delete(c)) live.descOpen.add(c);
        c.__seBandBox = ''; // read again, scrolled or not
        fit([]);
      });
      desc.after(btn);
    }
    btn.textContent = px ? SE.t('More') : SE.t('Less');
    btn.setAttribute('aria-expanded', String(!px));
  }

  function writeHero([header, px]) {
    if ((live.heroFit.get(header) ?? 0) === px) return;
    live.heroFit.set(header, px);
    setVar(header, '--se-gp-hero-fit', px ? `${px}px` : null);
    SE.attr(header, 'data-se-hero-fit', px ? '' : null); // its art cropped to fill (layout.css)
  }

  const sizedContainers = new Set();

  function placeSpans(c) {
    live.sizer ??= new ResizeObserver(fit);
    for (const el of sized) {
      if (!el.isConnected) {
        live.sizer.unobserve(el);
        sized.delete(el);
        frames.delete(el);
      }
    }
    for (const el of sizedContainers) {
      if (!el.isConnected) sizedContainers.delete(el);
    }
    const box = findScroller(c);
    const above = [
      c.closest(`.${C.AppDetailsMain}`)?.querySelector(`.${C.AppDetailsOverviewPanel_Header}`),
      ...c.querySelectorAll(`:scope > .${C.InPage}, :scope > .${C.LinksSection}`),
    ];
    for (const el of sights) {
      if (el.isConnected) continue;
      live.boxSight.unobserve(el);
      sights.delete(el);
    }
    if (box) watchPlace(box);
    const around = [box, ...above].filter(Boolean);
    for (const el of around) frames.add(el);
    const watch = [...pieces(c), ...around];
    sizedContainers.add(c);
    for (const el of watch) {
      if (!sized.has(el)) {
        sized.add(el);
        live.sizer.observe(el);
      }
    }
  }

  /*
   * `sync`: run in the task Steam adds a piece (main.js's placer), where the spans must land before
   * it paints; How Long To Beat waits for the regular pass then (the band is held while it builds,
   * page-reveal.js, so a frame later never shows).
   */
  function layout({ sync = false } = {}) {
    for (const c of document.querySelectorAll(CONTAINER)) {
      if (!c.querySelector(COLUMNS)) continue;
      // Each a row of its own in the profiler (SE.perfStep)
      const steps = [['tag sections', tagSections], ['hltb', sync ? null : live.hltb?.place], ['spans', placeSpans]];
      for (const [name, step] of steps) {
        try {
          if (step) SE.perfStep(name, () => step(c));
        } catch { /* one step failing (Steam's markup changed) leaves the others running */ }
      }
    }
  }

  function attachHltb() {
    const integration = window.__seHltbParts;
    if (!integration) return;
    live.hltb?.destroy();
    live.hltb = integration.createCard({
      C,
      esc,
      fromProps,
      appIdOf,
      appStore: SE.appStore,
      own,
      drop,
      schedule,
    });
    schedule();
  }

  Object.assign(ns, {
    APP_BUTTONS, ASSOCIATION, BODY, CONTAINER, HEADING, NAME, RIGHT_CONTROLS, SEEK, attachHltb,
    layout, sized,
    // The band measured again (page.js, a scroll settled at the top after a read was skipped)
    refitBand: () => fit([]),
    // destroy(): the band's boxes go with the spans
    clearFold() {
      frames.clear();
      sights.clear();
      sizedContainers.clear();
      live.bandH = new WeakMap();
      live.heroFit = new WeakMap();
      live.descOpen = new WeakSet();
    },
  });
})(window.__se);
