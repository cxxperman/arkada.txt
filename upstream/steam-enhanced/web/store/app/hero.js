/*
 * Game page hero (/app/<id>/...): the top of the store page as one centred title card over
 * the game's hero art: the credits line (developer, publisher, release date) and the name set in
 * two lines (the second in spaced gold capitals). Its facts and tags are the Overview's
 * (app/summary.js).
 *
 * Everything is read from Steam's own page, so the hero never fetches page data:
 *   name        #appHubAppName
 *   credits     #developers_list / #genresAndManufacturer .dev_row (by position, so any language)
 *   released    .release_date .date
 * The glance arrives late at times, so the hero re-syncs on page changes and only rewrites what
 * differs.
 *
 * Title: the name is set on one line, or on a big line and a gold line (with a maker's
 * possessive, "Sid Meier's", as a small line above), by splitTitle() below; per-game
 * exceptions live in TITLE_OVERRIDES (below). Game title (Web pages) can show the game's own
 * logo instead, or over the name as one gold line (options/web/store-title-*.css set
 * --se-title-logo on the hero to "logo" or "both", copied to its data-se-title): the logo is looked
 * up (dom.logoURL) only then, the hero marked data-se-logo "wait" while it comes (the name out,
 * LOGO_WAIT_MS at most), "ready" once it has loaded, "none" when the game has none (its name
 * stays; app/hero.css). The name's set lines stay the hero's heading for screen readers.
 *
 * Also over the art: Steam's Share / Embed / Report buttons as round glass icons beside
 * Community Hub (they click Steam's own, in the right column), and a live broadcast's chip.
 *
 * Art: the library hero image, its current one (dom.artURLs), else Steam's generated page background, else the
 * header capsule blurred. Steam's title row stays in the DOM: html.se-app-hero-on hides its
 * name and floats its breadcrumbs and Community Hub button over the art (app/hero.css).
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const ROOT_FLAG = 'se-app-hero-on';

  /*
   * Title split (splitTitle below). Tuned against every game name on Steam (~197k): one line
   * when the name fits, a meaningful split (subtitle, edition, genre word, sequel number) when
   * it doesn't, one slightly scaled line when it nearly fits, else a balanced split by width.
   */
  const LONG_TAIL = 14;
  const NUMBER = '(?:[IVX]{1,4}|\\d{1,4})';
  const SUBTITLE = /^(.+?)(?::\s+|\s+[-–—|]\s+)(.+)$/;
  const SEQUEL = new RegExp(`^(.+?)\\s+(${NUMBER})$`);
  const EDITION = new RegExp(
    "^(.+?)\\s+((?:Game of the Year|GOTY|Definitive|Special|Complete|Deluxe|Digital Deluxe|Anniversary|Enhanced|Ultimate|Gold|Royal|Legendary|Standard|Premium|Steam|Collector['’]s|Champion['’]s|Director['’]s)\\s+Edition|Enhanced|Remastered|Remake|Director['’]s Cut|Reloaded|Redux|Reforged|Reimagined|Revisited)$",
    'i',
  );
  /*
   * A trailing genre, format or series word (with its number, if any) reads as the name's
   * tagline: "TCG Card Shop | Simulator", "Euro Truck | Simulator 2", "Ancient Planet | Tower
   * Defense", "Zombie Solitaire 2 | Chapter 3". The list is the most frequent last words and
   * word pairs across Steam's catalogue.
   */
  const SUFFIX = new RegExp(
    `^(.+?)\\s+((?:(?:Tower|Base|Castle|Zombie) Defen[cs]e|Visual Novel|(?:Card|Board|Puzzle) Game|Escape Room|Battle Royale|The (?:Board )?Game|Simulator VR|VR|Prologue|Demo|(?:Chapter|Episode|Season|Part|Act|Volume|Vol\\.) ${NUMBER}|Simulator|Sim|Tycoon|Manager|Clicker|Idle|Survivors|Survival|Online|Defen[cs]e|Arena|Royale|Racing|Rally|Legends|Chronicles|Saga|Odyssey|Adventures?|Quest|Tactics|Party|Battlegrounds|Together|RPG|Roguelike|Classic|Legacy|Deluxe|HD|Origins|Reborn|Rebirth|Returns|Unleashed|Evolved|Anthology|Collection|Trilogy|Bundle)(?:\\s+${NUMBER})?(?:\\s+VR)?)$`,
    'i',
  );
  /*
   * A maker's or brand's possessive before the name moves above it, small: "Sid Meier's |
   * Civilization VII", "Tom Clancy's | Splinter Cell", "Marvel's | Spider-Man 2". A first and
   * last name (two capitalised words, neither a common word: not "No Man's Sky", "The Witch's
   * House", "Old Man's Journey") or a known brand; "Baldur's Gate", "Assassin's Creed" stay whole.
   */
  const BRAND = /^((?:Marvel|Disney|Pixar|DreamWorks|LEGO|Nickelodeon)['’]s)\s+(\S.*)$/;
  const PERSON = /^([A-Z][a-z][\w.-]*\s+[A-Z][\w.-]*['’]s)\s+(\S.*)$/;
  const NOT_A_NAME = new Set(
    `the a an no new old dead blind one man men year years day night mother father world god king queen devil hero
   cat dog witch farmer death hell heaven knight fool hunter wizard demon dragon kingdom pirate dealer vampire santa
   let it there where what that who here he she my your our his her its their this lady lord uncle aunt grandma
   grandpa mommy daddy baby little big ghost doctor monster player kid kids girl boy true beyond dark super crazy
   how at greedy grand director developer lover arm elf mutated mahjong valentine angel mirror beat lucky sensei
   gamer engineering interactive studio studios games bear frog`.split(/\s+/),
  );
  /** Trademark-style marks: noise at title size. */
  const MARKS = /[™®©℠]/g;
  /** A trailing (bracketed) note, e.g. "(2024)", "[Early Access]": it goes on the gold line. */
  const BRACKETED = /^(.*\S)\s*[([]([^)\]]+)[)\]]$/;
  /** A gold line this many times wider than the big line is lopsided: the rule is skipped. */
  const LOPSIDED = 2.6;
  /** A name that fits at this scale or more stays on one line rather than splitting blindly. */
  const NEAR_FIT = 0.82;
  /** Neither line is scaled below this fraction of its size to fit the hero. */
  const MIN_SCALE = 0.55;
  /** Words a big line must not end on ("Blades of the | Righteous"). */
  const FUNCTION_WORDS = new Set(['the', 'a', 'an', 'of', 'and', '&', 'to', 'in', 'for', 'on', 'at', 'with', 'from', 'is', 'or', 'vs', 'vs.', 'by', 'into', 'under', 'over']);
  const endsLoose = (text) => FUNCTION_WORDS.has(text.split(' ').pop().toLowerCase());

  const readPrefix = (name) => {
    const brand = BRAND.exec(name);
    if (brand) return brand;
    const person = PERSON.exec(name);
    const words = person?.[1].replace(/['’]s$/, '').split(/\s+/) ?? [];
    return person && !words.some((word) => NOT_A_NAME.has(word.toLowerCase().replace(/\.$/, ''))) ? person : null;
  };

  /*
   * Title overrides: how a game's name is set when the automatic split gets it wrong. Keyed by
   * Steam app ID (the number in the store URL, /app/<id>/).
   *
   *   'First line | Second line'   split exactly at the bar (the second line is the gold one)
   *   'Whole Name'                 no bar: one line, never split
   *
   * The text you write is what shows (capitalised by the hero), so it can also tidy a name,
   * e.g. drop a trademark sign. Spaces around the bar don't matter.
   */
  const TITLE_OVERRIDES = {};

  web.define(async (dom) => {
    const { el, setText, mark, squash, ready, scope, t } = dom;
    const overrides = TITLE_OVERRIDES;
    await ready();

    const life = scope();
    const appId = /^\/app\/(\d+)/i.exec(location.pathname)?.[1];
    const top = document.querySelector('.page_top_area');
    if (!appId || !top) return () => life.destroy();

    const text = (node) => squash(node?.textContent);

    /* ---------- Reading Steam's page ---------- */

    const readName = () =>
      text(document.getElementById('appHubAppName')) ||
      squash(document.title.replace(/^Save \d+% on /i, '').replace(/ on Steam$/i, ''));

    const links = (row) => [...(row?.querySelectorAll('a') ?? [])].map(text).filter(Boolean);

    const readCredits = () => {
      const rows = document.querySelectorAll('#genresAndManufacturer .dev_row');
      const developers = links(document.getElementById('developers_list')).length
        ? links(document.getElementById('developers_list'))
        : links(rows[0]);
      const publishers = links(rows[1]);
      return { developer: developers[0] ?? '', publisher: publishers[0] ?? '' };
    };

    /* ---------- Building the hero ---------- */

    const art = el('div', { class: 'se-app-hero__art', 'aria-hidden': 'true' });
    // The credits line, led by the game's community icon (Steam's .apphub_AppIcon, hidden: app/hero.css)
    const metaIcon = el('img', { class: 'se-app-hero__icon', alt: '', hidden: true });
    const metaText = el('span');
    const meta = el('p', { class: 'se-app-hero__meta' }, [metaIcon, metaText]);
    const prefixLine = el('span', { class: 'se-app-hero__prefix' });
    const lead = el('span', { class: 'se-app-hero__lead' });
    const tail = el('span', { class: 'se-app-hero__tail' });
    const title = el('h1', { class: 'se-app-hero__title', id: 'se-app-hero-title' }, [prefixLine, lead, tail]);
    const logo = el('img', { class: 'se-app-hero__logo', alt: '', decoding: 'async' });
    // A live broadcast: Steam's bar (#broadcast) stays where Steam mounts it, folded and hidden
    // (app/summary.css); this chip opens the stream in the theme's viewer
    const liveTitle = el('span', { class: 'se-app-hero__live-title' });
    const live = el('button', { class: 'se-app-hero__chip se-app-hero__live', type: 'button', hidden: true }, [
      el('span', { class: 'se-app-hero__live-word', text: t('Live') }),
      liveTitle,
    ]);
    /*
     * It plays the stream in the theme's viewer through hls.js (app/broadcast.js). Where that
     * can't (no stream address on the page, or hls.js can't play it), it opens Steam's own
     * player framed as the viewer instead (app/broadcast.css): #broadcast marked
     * [data-se-viewer] while Steam has it open; the page stops scrolling behind it, as behind the
     * screenshot viewer (html.se-viewer-open). Esc, a click on the backdrop or Steam's own fold
     * button (the header's ×) closes that one and folds the player; a broadcast Steam opens by
     * itself keeps its place above the media (app/summary.css).
     */
    const broadcastRoot = () => document.getElementById('broadcast');
    const VIEWER = 'data-se-viewer';
    /** The boxes around Steam's player that fill the viewer: a click on one is on the backdrop. */
    const BACKDROP = '#broadcast, #broadcast > div, .broadcast_embed_top_ctn_trgt, .broadcast_brd_ctn_trgt';
    const viewerOn = (root, on) => {
      root.toggleAttribute(VIEWER, on);
      document.documentElement.classList.toggle('se-viewer-open', on);
    };
    const closeViewer = () => {
      const root = broadcastRoot();
      if (!root?.hasAttribute(VIEWER)) return;
      viewerOn(root, false);
      root.querySelector('.bordered_title_trgt .KcqUD5hkzyk-')?.click();
    };
    const openSteamPlayer = () => {
      const root = broadcastRoot();
      if (!root || !life.alive) return;
      viewerOn(root, true);
      root.querySelector('.bordered_title_trgt .ECJWFclMDpk-')?.click();
    };
    let liveViewer = null;
    live.addEventListener('click', async () => {
      if (live.hasAttribute('data-se-busy')) return;
      // One stream at a time: Steam's own player, if it opened by itself, folds
      broadcastRoot()?.querySelector('.bordered_title_trgt .KcqUD5hkzyk-')?.click();
      liveViewer ??= web.parts.broadcast?.createLive(dom);
      if (!liveViewer) {
        openSteamPlayer();
        return;
      }
      live.setAttribute('data-se-busy', '');
      await liveViewer.open({ title: text(liveTitle), onFail: openSteamPlayer });
      live.removeAttribute('data-se-busy');
    });
    life.add(() => liveViewer?.destroy());
    life.listen(document, 'keydown', (event) => {
      if (event.key === 'Escape') closeViewer();
    });
    life.listen(document, 'click', (event) => {
      if (broadcastRoot()?.hasAttribute(VIEWER) && event.target.matches?.(BACKDROP)) closeViewer();
    });
    life.add(() => {
      const root = broadcastRoot();
      if (root?.hasAttribute(VIEWER)) viewerOn(root, false);
    });
    const hero = el('section', { class: 'se-app-hero', 'aria-labelledby': 'se-app-hero-title' }, [art, live, meta, logo, title]);

    // Game title's choice (its sheet sets --se-title-logo), and the logo once it asks for one:
    // looked up once a page; the name comes back if it hasn't loaded in LOGO_WAIT_MS, the logo
    // still taking its place if it loads later
    const LOGO_WAIT_MS = 2500;
    let logoAsked = false;
    let logoTimer = 0;
    // The name's lines set again: Logo and name makes it one gold line once the logo is in
    const refitTitle = () => {
      titleKey = '';
      syncTitle();
    };
    const setLogo = (state) => {
      if (!life.alive) return;
      hero.dataset.seLogo = state;
      refitTitle();
    };
    const askLogo = async () => {
      const mode = getComputedStyle(hero).getPropertyValue('--se-title-logo').trim();
      if (mode !== 'logo' && mode !== 'both') {
        if (hero.dataset.seTitle) {
          delete hero.dataset.seTitle;
          refitTitle();
        }
        return;
      }
      if (hero.dataset.seTitle !== mode) {
        hero.dataset.seTitle = mode;
        refitTitle();
      }
      if (logoAsked) return;
      logoAsked = true;
      setLogo('wait');
      logoTimer = setTimeout(() => hero.dataset.seLogo === 'wait' && setLogo('none'), LOGO_WAIT_MS);
      const url = await dom.logoURL(appId);
      if (!life.alive) return;
      if (!url) {
        setLogo('none');
        return;
      }
      life.listen(logo, 'load', async () => {
        if (dom.isCroppedLogo(logo)) return; // the cut, in by dom.cropLogo below
        if (logo.naturalWidth <= 1) {
          setLogo('none');
          return;
        }
        await dom.cropLogo(logo);
        setLogo('ready');
      });
      life.listen(logo, 'error', () => setLogo('none'));
      logo.src = url;
    };
    life.add(() => clearTimeout(logoTimer));

    top.prepend(hero);
    document.documentElement.classList.add(ROOT_FLAG);

    /*
     * Title layout. The name is set as an optional small prefix line, a big line and a gold line.
     * Widths are measured in the lines' real fonts (a canvas, so trying splits costs no layout),
     * and each line is scaled down, never below MIN_SCALE, if it is still wider than the hero.
     */
    const measureCanvas = document.createElement('canvas').getContext('2d');
    const measure = (text, node) => {
      if (!text) return 0;
      const style = getComputedStyle(node);
      measureCanvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const spacing = parseFloat(style.letterSpacing) || 0;
      return measureCanvas.measureText(text.toUpperCase()).width + spacing * text.length;
    };

    /*
     * The best split of `name` at a word boundary, by cost (lower is better): either line
     * wider than the hero, a gold line wider than the big one, a big line ending on "of" /
     * "the", a lone first word over a long rest, or a lone function word left over. A fuller
     * big line is preferred among the rest, so the name, not its tail, carries the size.
     */
    const balancedSplit = (name, room) => {
      const words = name.split(' ');
      let best = null;
      for (let i = 1; i < words.length; i += 1) {
        const big = words.slice(0, i).join(' ');
        const gold = words.slice(i).join(' ');
        const bigWidth = measure(big, lead);
        const goldWidth = measure(gold, tail);
        let cost =
          Math.max(0, bigWidth / room - 1) * 4 +
          Math.max(0, goldWidth / room - 1) * 4 +
          (Math.max(0, goldWidth - bigWidth) / room) * 2 -
          (Math.min(bigWidth, room) / room) * 0.5;
        if (FUNCTION_WORDS.has(words[i - 1].toLowerCase())) cost += 3;
        if (i === 1 && words.length >= 3 && !FUNCTION_WORDS.has(words[1].toLowerCase())) cost += 0.6;
        if (i === words.length - 1 && FUNCTION_WORDS.has(words[i].toLowerCase())) cost += 3;
        if (!best || cost < best.cost) best = { cost, big, gold };
      }
      return [best.big, best.gold];
    };

    /**
     * Name -> { prefix, big, gold }. In order:
     *   1. an override in TITLE_OVERRIDES ('First | Second', or no bar for one line), as written
     *   2. clean-up: trademark marks go; a trailing (bracketed) note is kept for the gold line
     *   3. a maker's possessive ("Sid Meier's") becomes the prefix line above
     *   4. names that fit the hero, single words and unspaced scripts (CJK) stay on one line
     *   5. a subtitle after ": " / " - ", an edition, a genre / series word, or a sequel number
     *      goes on the gold line, unless it would dwarf the big line or leave it ending on "of"
     *   6. names that fit at NEAR_FIT scale stay on one line, slightly smaller
     *   7. otherwise the balanced split by measured width
     */
    const splitTitle = (rawName) => {
      const override = overrides[appId];
      if (typeof override === 'string') {
        const [first, ...rest] = override.split('|').map(squash);
        return { prefix: '', big: first, gold: rest.join(' ') };
      }

      let name = squash(rawName.replace(MARKS, ''));
      let note = '';
      const bracketed = BRACKETED.exec(name);
      if (bracketed) [, name, note] = bracketed;
      const withNote = (gold) => squash(`${gold} ${note}`);

      let prefix = '';
      const owned = readPrefix(name);
      if (owned) [, prefix, name] = owned;

      const room = title.clientWidth || hero.clientWidth;
      const width = measure(name, lead);
      if (!room || width <= room || !/\s/.test(name)) return { prefix, big: name, gold: note };

      for (const rule of [SUBTITLE, EDITION, SUFFIX, SEQUEL]) {
        const match = rule.exec(name);
        if (match && !endsLoose(match[1]) && measure(match[2], tail) <= LOPSIDED * measure(match[1], lead)) {
          return { prefix, big: match[1], gold: withNote(match[2]) };
        }
      }
      if (width * NEAR_FIT <= room) return { prefix, big: name, gold: note };
      const [big, gold] = balancedSplit(name, room);
      return { prefix, big, gold: withNote(gold) };
    };

    /** Scale a line down (CSS --se-fit) when it is wider than the hero's text column. */
    const fitLine = (node) => {
      node.style.removeProperty('--se-fit');
      if (node.hidden || !node.textContent) return;
      const room = title.clientWidth;
      const width = node.scrollWidth;
      if (room > 0 && width > room) node.style.setProperty('--se-fit', String(Math.max(MIN_SCALE, room / width)));
    };
    const fitTitle = () => [prefixLine, lead, tail].forEach(fitLine);

    // The hero's width, from its ResizeObserver entries: read on every pass (Steam's renders wake
    // it), it paid the style pass of the page still being drawn
    let heroWidth = 0;
    let titleKey = '';
    const syncTitle = () => {
      const name = readName();
      const key = `${name}|${heroWidth}`;
      if (key === titleKey) return;
      titleKey = key;
      // Under the logo (Logo and name): the whole name as one gold line
      const underLogo = hero.dataset.seTitle === 'both' && hero.dataset.seLogo === 'ready';
      const { prefix, big, gold } = underLogo ? { prefix: '', big: '', gold: name } : splitTitle(name);
      setText(prefixLine, prefix);
      prefixLine.hidden = !prefix;
      setText(lead, big);
      lead.hidden = !big;
      setText(tail, gold);
      tail.hidden = !gold;
      tail.toggleAttribute('data-se-long', gold.length > LONG_TAIL);
      title.setAttribute('aria-label', name);
      fitTitle();
    };

    // Widths change with the window and once the hero's font has loaded.
    const titleSize = new ResizeObserver(([entry]) => {
      heroWidth = Math.round(entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width);
      syncTitle();
    });
    titleSize.observe(hero);
    life.add(() => titleSize.disconnect());
    document.fonts?.ready.then(() => {
      if (!life.alive) return;
      titleKey = '';
      syncTitle();
    });

    // Game title, now and on a settings change's sheet (<style id="se-options">, core/core.js)
    askLogo();
    life.listen(document, 'load', (event) => event.target.id === 'se-options' && askLogo(), { capture: true });


    const sync = () => {
      syncTitle();

      const { developer, publisher } = readCredits();
      // The credits line over the name: developer, publisher, then the release date
      const date = text(document.querySelector('.release_date .date'));
      const credits = [developer, publisher !== developer ? publisher : '', date].filter(Boolean);
      setText(metaText, credits.join(' · '));
      const icon = document.querySelector('.apphub_AppIcon img')?.src ?? '';
      if (metaIcon.getAttribute('src') !== icon) {
        if (icon) metaIcon.src = icon;
        else metaIcon.removeAttribute('src');
      }
      metaIcon.hidden = !icon;
      meta.hidden = !credits.length && !icon;

      const broadcast = document.querySelector('#broadcast .bordered_title_trgt');
      setText(liveTitle, text(broadcast?.children[1]));
      live.hidden = !broadcast;
      // Folded by Steam's own button: the viewer goes with it
      const root = broadcastRoot();
      if (root?.hasAttribute(VIEWER) && !root.querySelector('.bordered_title_trgt .KcqUD5hkzyk-')) viewerOn(root, false);

      syncTools();
    };

    /* ---------- Share / Embed / Report, beside Community Hub ---------- */

    /*
     * Relocate Steam's own Share / Embed / Report buttons into the hero's tool group so they keep
     * their native href / onclick handlers without leaving duplicate copies in #shareEmbedRow.
     */
    const TOOLS = [
      { kind: 'share', label: t('Share'), find: () => document.querySelector('a[href*="ShowShareDialog"], a[onclick*="ShowShareDialog"]') },
      { kind: 'embed', label: t('Embed'), find: () => document.querySelector('a[href*="ShowEmbedWidget"], a[onclick*="ShowEmbedWidget"]') },
      { kind: 'report', label: t('Report'), find: () => document.getElementById('ReportAppBtn') },
    ];
    const tools = el('div', { class: 'se-app-hero__tools', role: 'group', 'aria-label': t('Share and report') });
    const movedTools = new Map();
    life.add(() => {
      for (const [node, home] of movedTools) {
        node.classList.remove('se-app-hero__tool');
        node.removeAttribute('data-se-kind');
        if (home.parent?.isConnected) home.parent.insertBefore(node, home.next?.isConnected ? home.next : null);
      }
      movedTools.clear();
      tools.remove();
    });

    const syncTools = () => {
      const found = TOOLS.map((tool) => ({ ...tool, node: tool.find() })).filter((tool) => tool.node);
      const hub = document.querySelector('.page_title_area .apphub_OtherSiteInfo');
      for (const tool of found) {
        if (!movedTools.has(tool.node)) {
          movedTools.set(tool.node, { parent: tool.node.parentElement, next: tool.node.nextSibling });
        }
        const label = text(tool.node) || tool.node.title || tool.label;
        tool.node.classList.add('se-app-hero__tool');
        tool.node.setAttribute('data-se-kind', tool.kind);
        if (!tool.node.getAttribute('aria-label')) tool.node.setAttribute('aria-label', label);
        if (!tool.node.hasAttribute('data-tooltip-text') && !tool.node.hasAttribute('data-tooltip-html') && !tool.node.title) {
          tool.node.setAttribute('data-tooltip-text', label);
          window.$J?.(tool.node).v_tooltip?.({ tooltipClass: 'store_tooltip', dataAttr: 'data-tooltip-text', defaultType: 'text', tooltipParent: document.body });
        }
        if (tool.node.parentElement !== tools) tools.append(tool.node);
      }
      tools.hidden = !found.length;
      if (hub && found.length && tools.parentElement !== hub) hub.prepend(tools);
      // An extension's link among them with only an icon (a wiki's, SteamDB's): the tools'
      // square, not Community Hub's padded pill (app/hero.css)
      for (const link of hub?.querySelectorAll(':scope > a') ?? []) {
        if (!text(link) && !link.hasAttribute('data-se-icon-only')) life.mark(link, 'data-se-icon-only');
      }
    };

    sync();
    // Steam's later renders (the Deck block, a late glance) re-run the pass; the hero's own
    // writes carry [data-se-own] and never wake it.
    life.observe(sync);

    /* ---------- Art ---------- */

    const inlineBackground = (node) => /url\(["']?([^"')]+)["']?\)/.exec(node?.style.backgroundImage ?? '')?.[1];

    const pageSources = [
      { src: top.querySelector('.game_page_background_ctn img.gameColor')?.src, soft: false },
      { src: inlineBackground(document.querySelector('.game_page_background')), soft: false },
      { src: document.querySelector('meta[property="og:image"]')?.content, soft: true },
    ];

    // First source that loads wins; runs in the background so the hero is live at once. The
    // library hero first, its current art (dom.artURLs)
    (async () => {
      const heroes = await dom.artURLs(appId, 'hero');
      const src = await dom.firstLoaded([...heroes, ...pageSources.map((source) => source.src).filter(Boolean)]);
      if (!life.alive || !src) return;
      art.style.backgroundImage = dom.cssURL(src);
      if (pageSources.some((source) => source.soft && source.src === src && !heroes.includes(src))) mark(art, 'data-se-soft');
      // Next frame, so the fade-in runs from the empty state.
      const frame = requestAnimationFrame(() => mark(art, 'data-se-loaded'));
      life.add(() => cancelAnimationFrame(frame));
    })();

    return () => {
      life.destroy();
      hero.remove();
      document.documentElement.classList.remove(ROOT_FLAG);
    };
  });
})();
