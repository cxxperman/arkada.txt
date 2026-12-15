/*
 * Game page: the DLC section ("Content For This Game", #gameAreaDLCSection, in the purchase area
 * after the offers) as a card (app/dlc.css): its heading and Browse all, Augmented Steam's select
 * options (#es_dlc_option_panel, moved to the foot), a row per DLC, then a foot: Steam's pager,
 * those options, Augmented Steam's Add selected (#es_selected_btn) and Steam's Add all
 * (#dlc_purchase_action).
 * Each row (a.game_area_dlc_row, id dlc_row_<appid>) gets:
 *   art       the DLC's header art, drawn at its start (Steam gives art only to highlighted DLC),
 *             with its owned or wishlisted glyph (the Buy card's, app/buy.css [data-se-flag]).
 *             Appended, placed by CSS order: Augmented Steam puts its checkbox in the row's first
 *             child, and skips a row whose first child isn't a div (FDLCCheckboxes.ts)
 *   checkbox  Augmented Steam's (label.es_dlc_label, inside the name or a highlighted row's
 *             capsule) moved into the row, drawn after the price (app/dlc.css), still its own input
 * Steam's rows, buttons and totals stay its own; destroy() puts the checkboxes back.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const SECTION = '#gameAreaDLCSection';
  const CARD = 'data-se-dlc-card';
  const ROW = 'a.game_area_dlc_row';

  web.define(async (dom) => {
    const { el } = dom;
    await dom.ready();

    const $ = dom.scope();
    const section = document.querySelector(SECTION);
    if (!section) return () => $.destroy();

    const arts = new Map(); // row → its art
    const priced = new Set(); // prices tagged as the store's chip
    const moved = []; // [label, parent, next sibling] Augmented Steam put each checkbox at

    const flagOf = (row) => (row.classList.contains('ds_owned') ? 'owned' : row.classList.contains('ds_wishlist') ? 'wishlist' : null);

    const syncRow = (row) => {
      const appid = /dlc_row_(\d+)/.exec(row.id)?.[1];
      let art = arts.get(row);
      if (appid && (!art || art.parentElement !== row)) {
        art?.remove();
        const img = el('img', { alt: '', loading: 'lazy', decoding: 'async' });
        art = el('span', { class: 'se-dlc-art se-buy-art__cover', 'aria-hidden': 'true' }, [img]);
        dom.firstLoaded(dom.artURLs(appid, 'header')).then((url) => {
          if (url && $.alive) img.src = url;
        });
        row.append(art); // never first: see above
        arts.set(row, art);
      }
      // The glyph follows Steam's marks (owned, wishlisted), which change as you add to them
      const flag = flagOf(row);
      if (art && art.getAttribute('data-se-flag') !== flag) {
        if (flag) art.setAttribute('data-se-flag', flag);
        else art.removeAttribute('data-se-flag');
      }
      // A price is the store's price chip, as a sale's is (shared/ui-price.css), words ("Free",
      // "N/A") too, their words muted
      const price = row.querySelector(':scope > .game_area_dlc_price');
      const sale = price?.querySelector('.discount_block');
      if (sale && !priced.has(sale)) {
        dom.tagPrice(sale);
        priced.add(sale);
      } else if (price && !sale) {
        const words = !/\d/.test(price.textContent);
        if (price.hasAttribute('data-se-dlc-words') !== words) price.toggleAttribute('data-se-dlc-words', words);
        if (!priced.has(price)) {
          dom.tagPrice(price);
          priced.add(price);
        }
      }
      const label = row.querySelector('label.es_dlc_label');
      if (label && label.parentElement !== row) {
        moved.push([label, label.parentElement, label.nextSibling]);
        row.prepend(label);
      }
    };

    const pass = () => {
      if (!section.hasAttribute(CARD)) section.setAttribute(CARD, '');
      // Augmented Steam's select options, from under the heading to the foot beside Add selected
      const panel = section.querySelector(':scope > #es_dlc_option_panel');
      const table = section.querySelector('.tableView');
      if (panel && table) {
        moved.push([panel, panel.parentElement, panel.nextSibling]);
        table.append(panel);
      }
      for (const row of section.querySelectorAll(ROW)) syncRow(row);
      for (const [row, art] of arts) {
        if (!row.isConnected) {
          art.remove();
          arts.delete(row);
        }
      }
    };

    pass();
    $.observe(pass, { filter: (record) => !!record.target.closest?.(SECTION) && !record.target.closest('.se-dlc-art') });
    $.add(() => {
      section.removeAttribute(CARD);
      for (const price of section.querySelectorAll('[data-se-dlc-words]')) price.removeAttribute('data-se-dlc-words');
      for (const price of priced) dom.untagPrice(price);
      priced.clear();
      for (const art of arts.values()) art.remove();
      arts.clear();
      for (const [label, parent, next] of moved.reverse()) {
        if (parent.isConnected) parent.insertBefore(label, next?.parentElement === parent ? next : null);
      }
      moved.length = 0;
    });

    return () => $.destroy();
  });
})();
