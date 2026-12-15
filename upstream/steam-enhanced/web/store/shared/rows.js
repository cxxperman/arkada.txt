/*
 * Store front and the explore lists: the content rows below the hero ("Recommended Based on
 * the Games You Play", "Top Played on Steam Deck", "Your Wishlist", New On Steam's bucket rows
 * and the like); a game page's rows at its foot (part of an event, more from its developer,
 * more like it).
 *
 * Their markup mixes classic store classes with hashed React ones that change with each store
 * build. Instead of chasing those names, each row is found by its shape (a heading followed by
 * a carousel) and its parts are tagged; shared/rows.css styles the tags. The calendar and
 * Discovery Queue banner (front/sections.css), item flags (shared/rows.css) and the game hover
 * card (shared/ui.css) are styled from CSS alone.
 *
 * The first pass covers the page; after that only carousels inside newly added content are
 * (re)tagged, as React fills rows in while they scroll into view.
 *
 * Tags:
 *   data-se-shelf="bare|panel"  the row; "panel" when Steam gave it a backdrop
 *   data-se-shelf-head          heading row        data-se-shelf-title  the heading
 *   data-se-shelf-more          its buttons ("toggle": Follow)  data-se-shelf-panel  Steam's backdrop
 *   data-se-slot                one carousel item  data-se-tile         the link in it
 *   data-se-tile-art            the capsule art    data-se-price-bar    the strip under it
 *   data-se-price               the price widget (dom.tagPrice)
 *   data-se-arrow="prev|next"   carousel arrows    data-se-pips         the page dots
 *   data-se-upto="-80%"         an event's "Up to -80%" chip, data-se-upto-label its "Up to"
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  web.define((dom) => {
    const { mark, scope, tagPrice, unmark } = dom;
    const life = scope();
    const isFront = document.documentElement.classList.contains('se-store-front');

    // The front page's and Explore's content, else a game page's rows at its foot (the first the
    // page has)
    const ROOT = '.home_page_body_ctn, .related_items_ctn';
    // Rows the theme styles elsewhere (front/hero.css, front/sections.css) or that aren't shelves.
    const SKIP = [
      '#home_maincap_v7',
      '[data-se-own]',
      '#module_discounts_and_events',
      '.nHdn-Ea4zSg-', // Personal Calendar (front/sections.css)
      '.mzAzU7-I6qg-', // Discovery Queue banner (front/sections.css)
      '.home_tabs_row_ctn',
      '#tab_preview_container',
      '#global_hover',
      '[data-se-nav]', // store bar and its menus (shared/nav.css)
      '[data-se-explore-feature]', // explore lists' header capsules (explore/page.css)
      '#footer',
      // A game page's event block: tagged by its own shape (tagEvents)
      '[data-featuretarget="store-sale-crosspromo"]',
    ].join(', ');
    // Item containers: React and classic carousels, the classic Wishlist / DLC four-packs, and
    // New On Steam's price-band grids and bucket rows ("New Top Sellers", "Under $10"...).
    const CAROUSEL = '.carousel__slider, .carousel_container, .home_discount_games_ctn, .home_specials_grid, .bucket > * > .bucket_contents';
    // A game page's rows title theirs in hashed classes: "More from <developer>" (its link), "More
    // like <game>"
    const HEADING = 'h2, h3, [role="heading"], .home_section_title, .home_page_content_title, .SaleSectionHeader, .Krp0-2CSDfw- > a, .ZNuS9-eoo7g-';
    // Steam renders an empty .discount_block for games with no price yet (upcoming); never a chip.
    const PRICE = '.dkW-v-f4lTw-, .StoreSalePriceWidgetContainer, .discount_block:not(.empty)';
    const ARROW = {
      prev: '.CarouselBtnLeft, .arrow.left',
      next: '.CarouselBtnRight, .arrow.right',
    };
    const PIPS = '.I8j65FBXdOY-, .carousel__dot-group, .carousel_thumbs';
    // Modules styled whole by their classes in front/sections.css: only prices, arrows and dots are tagged.
    const BY_CLASS = '.community_recommendations_by_steam_labs_ctn, .content_hub_carousel_ctn';
    const MAX_CLIMB = 8;
    // A row never climbs past its module: one .home_pagecontent_ctn on the front page; New On
    // Steam's classic sections are .home_ctn blocks; a game page's rows, its React blocks
    // ([data-featuretarget]): a row never takes the next one's title
    const isApp = document.documentElement.matches('.se-store-app, .se-store-package');
    const MODULE = isFront ? '.home_pagecontent_ctn' : isApp ? '[data-featuretarget]' : '.home_pagecontent_ctn, .home_ctn';

    /*
     * No endless "more content" below the last row: the page ends at the footer. home.js
     * declares this flag (false) and checks it on every scroll before loading another batch;
     * set again on load in case home.js runs after this file. shared/rows.css hides the area.
     */
    const stopAutoload = () => {
      window.g_bDisableAutoloader = true;
    };
    stopAutoload();
    life.listen(window, 'load', stopAutoload, { once: true });
    life.add(() => {
      window.g_bDisableAutoloader = false;
    });

    const before = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    const visibleBackdrop = (node) => {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none') return true;
      const alpha = /rgba?\(([^)]+)\)/.exec(style.backgroundColor)?.[1].split(',')[3];
      return style.backgroundColor !== 'transparent' && (alpha === undefined || Number(alpha) > 0.02);
    };

    /** Nearest ancestor of the carousel that also holds a heading placed before it. */
    const findShelf = (carousel) => {
      let node = carousel.parentElement;
      for (let depth = 0; node && depth < MAX_CLIMB; depth++, node = node.parentElement) {
        if (node === document.body) return null;
        const heading = [...node.querySelectorAll(HEADING)].find(
          // Innermost match: .home_page_content_title can wrap an <h2> and the row's buttons.
          (h) => !carousel.contains(h) && before(h, carousel) && !h.querySelector(HEADING) && h.textContent.trim(),
        );
        if (heading) return { shelf: node, heading };
        if (node.matches(MODULE)) return null; // never climb into the next module
      }
      return null;
    };

    /** The heading's row: its ancestor that is a direct child of the shelf, unless that also wraps the carousel. */
    const headRowOf = (shelf, heading, carousel) => {
      let row = heading;
      while (row.parentElement && row.parentElement !== shelf) row = row.parentElement;
      return row.contains(carousel) ? heading.parentElement : row;
    };

    /*
     * The price strip tagged, and Steam's bottom bar around it (.CapsuleBottomBar, a black strip
     * under the art): data-se-tile-foot takes it out of the layout (rows.css), so the art fills
     * the tile and the price rides its corner; anything else in the bar (a wide tile's wishlist
     * star) data-se-tile-extra, on the opposite corner.
     */
    const markPriceBar = (bar) => {
      mark(bar, 'data-se-price-bar');
      const foot = bar.parentElement;
      if (!foot?.matches('.CapsuleBottomBar')) return;
      mark(foot, 'data-se-tile-foot');
      for (const extra of foot.children) if (extra !== bar) mark(extra, 'data-se-tile-extra');
    };

    /* React carousels: one .carousel__slide per item; classic ones and four-packs: see below. */
    const slotsOf = (carousel) => {
      const slides = carousel.querySelectorAll('.carousel__slide');
      if (slides.length) return [...slides];
      // Classic carousels: the items are the children of each page <div> in .carousel_items; the
      // four-packs (.home_discount_games_ctn) list them directly. Links deeper inside an item (a
      // reviewer's avatar, a curator's name) are never items of their own.
      const pages = carousel.querySelector(':scope .carousel_items');
      const items = pages
        ? [...pages.children].flatMap((page) => (page.matches('a[href]') ? [page] : [...page.children]))
        : [...carousel.children];
      return items.filter((item) => item.querySelector('img'));
    };

    /*
     * Whether the tile is the slot's whole content (the slot wraps only it, through single-child
     * wrappers), so the slot can carry the tile's hover shadow as its own layer: the tile clips
     * its art, which would clip a layer inside it. Where both are laid out, their boxes must
     * match too; anything else keeps the tile's own shadow.
     */
    const fillsSlot = (slot, tile) => {
      if (tile === slot) return false;
      let node = slot;
      while (node !== tile && node.childElementCount === 1) node = node.firstElementChild;
      if (node !== tile) return false;
      const a = slot.getBoundingClientRect();
      const b = tile.getBoundingClientRect();
      if (!a.width || !b.width) return true;
      return Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 &&
        Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1;
    };

    // A carousel's tiles: their marks now; returns the [slot, tile] pairs whose fit is read later
    const markTiles = (carousel) => {
      const pairs = [];
      for (const slot of slotsOf(carousel)) {
        const img = slot.querySelector('img');
        if (!img) continue;
        const link = slot.matches('a[href]') ? slot : img.closest('a[href]');
        const tile = link && slot.contains(link) ? link : slot;
        mark(slot, 'data-se-slot');
        mark(tile, 'data-se-tile');
        pairs.push([slot, tile]);
        const art = img.parentElement && img.parentElement !== tile && img.parentElement !== slot ? img.parentElement : img;
        mark(art, 'data-se-tile-art');

        const price = slot.querySelector(PRICE);
        if (!price) continue;
        tagPrice(price);
        const bar = price.parentElement;
        if (bar === tile && art !== img && !price.closest('[data-reactroot], .carousel__slide')) {
          // Classic capsule: the price sits in the link under the art. It moves into the art box
          // (server-rendered markup, not React's) so it rides the art's corner like the others.
          life.move(price, art); // destroy() puts it back
        } else if (bar && bar !== tile && bar !== slot && !bar.contains(img)) {
          markPriceBar(bar);
        }
      }
      return pairs;
    };

    const tagArrowsAndPips = (root) => {
      for (const [side, selector] of Object.entries(ARROW)) {
        for (const arrow of root.querySelectorAll(selector)) mark(arrow, 'data-se-arrow', side);
      }
      for (const pips of root.querySelectorAll(PIPS)) mark(pips, 'data-se-pips');
    };

    /*
     * A batch of carousels in three steps, each over all of them: the marks that need no layout,
     * then every read (the backdrops' computed styles and the tiles' boxes), then the marks those
     * decide. Shelf by shelf, each read paid a style pass after the shelf before had marked its
     * own: two passes a shelf on a page of a dozen.
     */
    const tagShelves = (carousels) => {
      const shelves = [];
      for (const carousel of carousels) {
        if (carousel.closest(SKIP) || carousel.closest('[data-se-slot]')) continue;
        // "Recommended by the community" (one large review card per page) and the category tiles
        // are not rows of game tiles; front/sections.css styles them by class.
        const byClass = carousel.closest(BY_CLASS);
        if (byClass) {
          for (const price of byClass.querySelectorAll(PRICE)) tagPrice(price);
          tagArrowsAndPips(byClass);
          continue;
        }
        const found = findShelf(carousel);
        if (!found || found.shelf.closest(SKIP)) continue;
        const { shelf, heading } = found;

        const head = headRowOf(shelf, heading, carousel);
        mark(head, 'data-se-shelf-head');
        mark(heading, 'data-se-shelf-title');
        // Its buttons: links and buttons, and Steam's Follow (a div); not a link around a picture (a
        // developer's avatar beside the title)
        for (const button of head.querySelectorAll('a[href], button, .FollowButton')) {
          if (heading.contains(button) || button.querySelector('img')) continue;
          mark(button, 'data-se-shelf-more', button.matches('.FollowButton') ? 'toggle' : '');
        }
        shelves.push({ carousel, shelf, head });
      }

      // Steam's backdrop (the blue panel): any painted box between the shelf and the carousel,
      // from the container itself (the four-packs paint the panel on it).
      for (const entry of shelves) {
        entry.panels = [];
        for (let node = entry.carousel; node && node !== entry.shelf; node = node.parentElement) {
          if (!node.contains(entry.head) && visibleBackdrop(node)) entry.panels.push(node);
        }
      }
      for (const entry of shelves) {
        for (const node of entry.panels) mark(node, 'data-se-shelf-panel');
        mark(entry.shelf, 'data-se-shelf', entry.panels.length ? 'panel' : 'bare');
        entry.pairs = markTiles(entry.carousel);
      }

      const pairs = shelves.flatMap((entry) => entry.pairs);
      const fills = pairs.map(([slot, tile]) => fillsSlot(slot, tile));
      pairs.forEach(([slot], i) => (fills[i] ? mark(slot, 'data-se-tile-fill') : unmark(slot, 'data-se-tile-fill')));
      for (const entry of shelves) tagArrowsAndPips(entry.shelf);
    };

    /** Carousels in or around the given nodes. */
    const carouselsIn = (nodes) => {
      const found = new Set();
      for (const node of nodes) {
        if (node.nodeType !== 1 || !node.isConnected) continue;
        const outer = node.closest(CAROUSEL);
        if (outer) found.add(outer);
        // A heading that renders after its carousel: rescan its module.
        const scopeNode = !outer && (node.matches(HEADING) || node.querySelector(HEADING)) ?node.closest(MODULE) ?? node.parentElement : node;
        for (const inner of scopeNode.querySelectorAll(CAROUSEL)) found.add(inner);
      }
      return found;
    };

    const root = () => document.querySelector(ROOT) ?? document.body;
    /*
     * A game page's event block ("<game> is part of an event"): its own layout (the event's name
     * and dates, Explore event, its banner, three games in a grid), no carousel. Tagged as a
     * shelf by Steam's stable class names: the heading its title, the event's panel its panel,
     * Explore event its button, each game a slot with its tile, art and price strip, the banner
     * data-se-event-banner, Steam's blurred backdrop data-se-event-backdrop (rows.css).
     */
    const EVENT = '[data-featuretarget="store-sale-crosspromo"]';
    const tagEvents = () => {
      if (!isApp) return;
      for (const block of document.querySelectorAll(EVENT)) {
        const title = block.querySelector('.SaleSectionHeader');
        const panel = block.querySelector('.SaleSectionForCustomCSS');
        const grid = panel?.querySelector('.SaleSectionContainer');
        if (!title || !panel || !grid) continue;
        mark(block, 'data-se-shelf', 'panel');
        mark(title.closest('.SaleSectionLabelCtn') ?? title, 'data-se-shelf-head');
        mark(title, 'data-se-shelf-title');
        mark(panel, 'data-se-shelf-panel');
        // Steam's blurred copies of the banner behind the panel (the child whose children carry
        // inline background images): the card's own ground instead
        const backdrop = [...panel.children].find((child) => child.querySelector(':scope > [style*="background-image"]'));
        if (backdrop) mark(backdrop, 'data-se-event-backdrop');
        // Its links outside the games: the banner (a picture), the event's name when it links,
        // then Explore event (two copies: desktop and narrow-window), always outside the title
        const links = [...panel.querySelectorAll('a[href]')].filter((link) => !grid.contains(link));
        const banner = links.find((link) => link.querySelector('img'));
        if (banner) mark(banner, 'data-se-event-banner');
        for (const link of links) {
          if (link !== banner && !title.contains(link)) mark(link, 'data-se-shelf-more');
        }
        for (const slot of grid.children) {
          const tile = slot.querySelector('a[href]');
          if (!tile) continue;
          mark(slot, 'data-se-slot');
          mark(tile, 'data-se-tile');
          const art = tile.querySelector('.CapsuleImageCtn');
          if (art) mark(art, 'data-se-tile-art');
          // The price's own wrapper is its strip, as on the front page's React tiles (tagShelves)
          const price = tile.querySelector('.StoreSalePriceWidgetContainer');
          if (!price) continue;
          tagPrice(price);
          if (price.parentElement !== tile) markPriceBar(price.parentElement);
        }
      }
    };

    const scanAll = () => {
      const container = root();
      if (container) tagShelves(container.querySelectorAll(CAROUSEL));
      tagEvents();
    };

    /*
     * Discounts & Events: an event's chip is one text line ("Up to -80%"), not a price widget.
     * Its label and percentage go into attributes so front/sections.css can draw them as the
     * shared chip's caption and discount badge; Steam's own text node is left untouched (React
     * owns it).
     */
    const EVENT_CHIP = '#module_discounts_and_events .cV6I71ujCms- > *';
    const UP_TO = /^(.*?)\s*(-\d+\s*%)$/;
    const tagEventChips = () => {
      for (const chip of document.querySelectorAll(EVENT_CHIP)) {
        const match = !chip.childElementCount && UP_TO.exec(chip.textContent.trim());
        if (!match) {
          dom.unmark(chip, 'data-se-upto');
          dom.unmark(chip, 'data-se-upto-label');
          continue;
        }
        mark(chip, 'data-se-upto', match[2].replace(/\s+/g, ''));
        mark(chip, 'data-se-upto-label', match[1]);
      }
    };

    life.observe((records) => {
      const container = root();
      const added = records.flatMap((record) => [...record.addedNodes]).filter((node) => container?.contains(node));
      tagShelves(carouselsIn(added));
      if (isFront && added.length) tagEventChips();
      if (isApp && added.length) tagEvents();
    });
    dom.ready().then(() => {
      if (!life.alive) return;
      scanAll();
      if (isFront) tagEventChips();
    });
    scanAll();
    if (isFront) tagEventChips();

    const ATTRS = [
      'data-se-shelf', 'data-se-shelf-head', 'data-se-shelf-title', 'data-se-shelf-more', 'data-se-shelf-panel',
      'data-se-slot', 'data-se-tile-fill', 'data-se-tile', 'data-se-tile-art', 'data-se-price-bar', 'data-se-arrow', 'data-se-pips',
      'data-se-upto', 'data-se-upto-label', 'data-se-event-banner', 'data-se-event-backdrop', 'data-se-tile-foot', 'data-se-tile-extra',
    ];

    return () => {
      life.destroy();
      for (const node of document.querySelectorAll(ATTRS.map((name) => `[${name}]`).join(', '))) {
        for (const name of ATTRS) node.removeAttribute(name);
      }
    };
  });
})();
