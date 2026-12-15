/*
 * Game page: the purchase boxes (#game_area_purchase) as one "Buy" card (app/buy.css): a heading,
 * then each offer as a row divided by a hairline: its art, Steam's title and lines, its price and
 * button, and its deal strip (compat/augmented-steam/purchase.js) under it.
 *   art   a box with its games' covers (a bundle's .bundle_contents_preview, a pack's
 *         .package_contents_capsules_ctn): up to six as a two-column mosaic, each a link to its game, past six five and a "+N" tile for
 *         the rest (Steam's strip of them hidden); any other box: the game's header art
 * The area also holds the DLC section (#gameAreaDLCSection) after the boxes, so the card is drawn
 * by its parts, which never move: the heading (put before the first box) and each row
 * ([data-se-buy-row], the first [data-se-buy-first], the last "last", also a level down in Steam's
 * editions container) paint their piece of it. Between the first box and the last, Steam's section
 * headings are labels in the card ([data-se-buy-label]) and anything else of its own ("See all 7
 * bundles.", also after the last box: then the card's foot, "foot") a quiet band of it
 * ([data-se-buy-extra]); the DLC section after them stays outside.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const AREA = '#game_area_purchase';
  const CARD = 'data-se-buy-card';
  const ROW = 'data-se-buy-row';
  const HIDDEN = 'data-se-buy-hidden';
  const BOX = '.game_area_purchase_game';
  // A row: a box's wrapper, or a box of its own (a demo's)
  // (Steam puts a game's editions in .editions_purchase_options_container, a level down)
  const EDITIONS = '.editions_purchase_options_container';
  const ROW_AT = ['.game_area_purchase_game_wrapper', BOX];
  const ROWS = [':scope >', `:scope > ${EDITIONS} >`].flatMap((at) => ROW_AT.map((row) => `${at} ${row}`)).join(', ');
  // A section heading of Steam's among the offers ("Madden Points"; a game's editions, with their
  // Compare Editions button): a label in the card, [data-se-buy-label]
  const LABELS = 'h2, .game_purchase_options_editions_header';
  // What may lie between rows: a box's strip, the extensions' folded blocks, empty spacers, labels
  const ROW_PARTS = [...ROW_AT, '.se-deal-strip', '.itad-pricing', LABELS, 'script', 'style', ':empty'].join(', ');
  const FIRST = 'data-se-buy-first';
  const LABEL = 'data-se-buy-label';
  const EXTRA = 'data-se-buy-extra';
  const COVER_STRIPS = '.bundle_contents_preview, .package_contents_capsules_ctn';
  const COVERS = 'a.bundle_contents_preview_item, div.package_contents_capsule > a';
  const STACK = 6; // as many as Steam's own strip shows; past six, five and a "+N" tile

  web.define(async (dom) => {
    const { el, t } = dom;
    await dom.ready();

    const $ = dom.scope();
    const area = document.querySelector(AREA);
    const appid = /^\/app\/(\d+)/i.exec(location.pathname)?.[1];
    if (!area || !appid) return () => $.destroy();

    const title = el('h2', { class: 'se-app-summary__heading se-buy-title', text: t('Buy') });
    const arts = new Map(); // box → { node, key }
    const hidden = new Set(); // Steam's cover strips the stacks stand for

    /** An image that takes a game's header art once it loads (Steam's small capsule until then). */
    const art = (src, id, alt = '') => {
      const img = el('img', { src: src || null, alt, loading: 'lazy', decoding: 'async' });
      dom.firstLoaded(dom.artURLs(id, 'header')).then((url) => {
        if (url && $.alive) img.src = url;
      });
      return img;
    };

    /** How many items a box holds: its covers, or Steam's "Includes 172 items:" when its strip
        lists fewer (it draws only the first few). The first number in that bold lead, any language. */
    const itemCount = (box, covers) => {
      const lead = box.querySelector('.package_contents > b')?.textContent ?? '';
      const listed = Number(/\d[\d.,\s]*/.exec(lead)?.[0].replace(/\D/g, '') || 0);
      return Math.max(covers.length, listed);
    };

    /** A cover's flag as Steam's strip shows it: owned, else wishlisted. */
    const flagOf = (link) => (link.classList.contains('ds_owned') ? 'owned' : link.classList.contains('ds_wishlist') ? 'wishlist' : null);

    const buildArt = (covers, total = covers.length) => {
      if (!covers.length) return el('div', { class: 'se-buy-art', 'aria-hidden': 'true' }, [art(null, appid)]);
      const fits = total <= STACK;
      const shown = covers.slice(0, fits ? STACK : STACK - 1).map((link) => {
        const img = link.querySelector('img');
        const id = link.dataset.dsAppid || /\/app\/(\d+)/.exec(link.href)?.[1];
        const src = img?.currentSrc || img?.src || '';
        const cover = el('a', { class: 'se-buy-art__cover', href: link.href, 'data-se-flag': flagOf(link) }, [id ? art(src, id, img?.alt ?? '') : el('img', { src, alt: img?.alt ?? '' })]);
        // Steam's hover card, bound as Steam binds its own covers (dynamicstore.js), so it opens
        // beside our tile: an app's, else a package's
        const pkg = link.dataset.dsPackageid;
        try {
          window.GStoreItemData?.BindHoverEvents(window.$J(cover), id ? Number(id) : null, pkg ? Number(pkg) : null);
        } catch { /* Steam's store script changed: the tile still links to the game */ }
        return cover;
      });
      const more = total - shown.length;
      return el('div', { class: 'se-buy-art', 'data-se-stack': String(fits ? shown.length : STACK) }, [
        ...shown,
        more > 0 ? el('span', { class: 'se-buy-art__more', text: `+${more}`, 'aria-hidden': 'true' }) : null,
      ]);
    };

    /** An art node out, through jQuery when there: its covers' hover bindings go with it. */
    const drop = (node) => (window.$J ? window.$J(node).remove() : node.remove());

    const syncArt = (box) => {
      const strip = box.querySelector(COVER_STRIPS);
      const covers = strip ? [...strip.querySelectorAll(COVERS)] : [];
      const total = itemCount(box, covers);
      const key = `${total}|${covers.map((link) => link.href).join('|')}` || 'game';
      const known = arts.get(box);
      if (known?.key === key && known.node.parentElement === box) return;
      if (known) drop(known.node);
      const node = buildArt(covers, total);
      box.prepend(node);
      arts.set(box, { node, key });
      if (strip && covers.length && !hidden.has(strip)) {
        hidden.add(strip);
        strip.setAttribute(HIDDEN, '');
      }
    };

    const clearArt = () => {
      for (const { node } of arts.values()) drop(node);
      arts.clear();
      for (const strip of hidden) strip.removeAttribute(HIDDEN);
      hidden.clear();
    };

    const marked = new Set(); // rows

    const unmarkRows = () => {
      for (const row of marked) {
        row.removeAttribute(ROW);
        row.removeAttribute(FIRST);
        row.removeAttribute(LABEL);
        row.removeAttribute(EXTRA);
      }
      marked.clear();
    };

    const pass = () => {
      const rows = [...area.querySelectorAll(ROWS)];
      const children = [...area.children]
        .flatMap((child) => (child.matches(EDITIONS) ? [...child.children] : [child]))
        .filter((child) => child !== title);
      if (!rows.length) {
        if (area.hasAttribute(CARD)) area.removeAttribute(CARD);
        title.remove();
        unmarkRows();
        clearArt();
        return;
      }
      if (!area.hasAttribute(CARD)) area.setAttribute(CARD, '');
      // Before the first row's container (editions sit a level down), its label when Steam puts it
      // right above it, and any ITAD block before the row (compat/augmented-steam/purchase.js)
      let head = rows[0].parentElement?.matches(EDITIONS) ? rows[0].parentElement : rows[0];
      while (head.previousElementSibling?.matches('.itad-pricing')) head = head.previousElementSibling;
      if (head.previousElementSibling?.matches(LABELS)) head = head.previousElementSibling;
      if (title.nextElementSibling !== head) head.before(title);
      const first = head.matches(EDITIONS) ? children.findIndex((child) => child.parentElement === head) : children.indexOf(head);
      const between = first >= 0 ? children.slice(first, children.indexOf(rows.at(-1)) + 1) : [];
      for (const row of marked) {
        if (!rows.includes(row)) {
          row.removeAttribute(ROW);
          row.removeAttribute(FIRST);
        }
      }
      // After the last box, up to the DLC section: Steam's own lines ("See all 7 bundles."), the
      // card's foot band after its last row
      const after = children.slice(children.indexOf(rows.at(-1)) + 1);
      const end = after.findIndex((child) => child.matches('.game_area_dlc_section'));
      const tail = (end < 0 ? after : after.slice(0, end)).filter((child) => !child.matches(ROW_PARTS) && !child.matches('[style*="none"]'));
      const labels = between.filter((child) => child.matches(LABELS));
      // First under the heading or a section heading: no hairline above it
      const heads = new Set([rows[0], ...labels.map((label) => between.slice(between.indexOf(label)).find((child) => rows.includes(child)))]);
      rows.forEach((row, i) => {
        const value = i === rows.length - 1 && !tail.length ? 'last' : '';
        if (row.getAttribute(ROW) !== value) row.setAttribute(ROW, value);
        if (row.hasAttribute(FIRST) !== heads.has(row)) row.toggleAttribute(FIRST, heads.has(row));
        marked.add(row);
      });
      for (const label of labels) {
        if (!label.hasAttribute(LABEL)) label.setAttribute(LABEL, '');
        marked.add(label);
      }
      for (const extra of [...between.filter((child) => !child.matches(ROW_PARTS)), ...tail]) {
        const foot = extra === tail.at(-1);
        if (extra.getAttribute(EXTRA) !== (foot ? 'foot' : '')) extra.setAttribute(EXTRA, foot ? 'foot' : '');
        marked.add(extra);
      }
      for (const box of area.querySelectorAll(BOX)) syncArt(box);
      for (const box of arts.keys()) {
        if (!box.isConnected) arts.delete(box);
      }
    };

    pass();
    $.observe(pass, { filter: (record) => record.target === area || (!!record.target.closest?.(AREA) && !record.target.closest('.se-buy-art')) });
    $.add(() => {
      area.removeAttribute(CARD);
      title.remove();
      unmarkRows();
      clearArt();
    });

    return () => $.destroy();
  });
})();
