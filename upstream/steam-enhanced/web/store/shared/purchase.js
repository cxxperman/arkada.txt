/*
 * Purchase boxes (shared/purchase.css): every price in them, and in a bundle's item rows
 * (.tab_item, package/), is tagged [data-se-price] for the shared chip (shared/ui-price.css), a
 * discount's block and a plain price alike. Steam rewrites a box's price when an edition's
 * dropdown changes, so new prices are tagged as they arrive.
 *
 * Each box also gets its meta line (.se-buy-meta), where the line under its title ends: Steam's
 * deal line (.game_purchase_discount_countdown) and platform icons (.game_area_purchase_platform,
 * floated to the box's corner by Steam) moved into it, the box's last line before its action.
 * Every button but the box's main one (Add to Cart, else its first: a demo's Download) is marked
 * [data-se-secondary] (Augmented Steam's Package info, a bundle's info, a free licence's Add to
 * Library, a span with Steam's onclick), so the box keeps one filled button.
 * A pack's and a bundle's covers (Steam's 120×45 small capsules) are drawn larger, so each takes
 * its game's header art (460×215, the Store's current file), its first that loads.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const AREA = ':is(#game_area_purchase, .game_area_purchase)';
  const PRICE = `${AREA} .discount_block:not(.empty), ${AREA} .game_purchase_price, .tab_item .discount_block:not(.empty)`;
  const BOX = `${AREA} .game_area_purchase_game`;
  const CART = '.btn_addtocart > a[href*="ToCart("]';
  const BUTTON = '.btn_addtocart > a, .btn_addtocart > span[onclick]';
  const COVER = `${AREA} .package_contents_capsule a img, ${AREA} .bundle_contents_preview_img`;

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();
    const tagged = new Set();

    const tagPrices = () => {
      for (const price of document.querySelectorAll(PRICE)) {
        dom.tagPrice(price);
        tagged.add(price);
      }
      for (const price of tagged) if (!price.isConnected) tagged.delete(price);
    };
    const moved = []; // [node, its parent, its next sibling], to put back
    const putIn = (meta, node) => {
      if (!node || node.parentElement === meta) return;
      moved.push([node, node.parentElement, node.nextSibling]);
      meta.append(node);
    };

    const tidyBoxes = () => {
      for (const box of document.querySelectorAll(BOX)) {
        const deal = box.querySelector(':scope > .game_purchase_discount_countdown');
        const platforms = box.querySelector(':scope > .game_area_purchase_platform');
        let meta = box.querySelector(':scope > .se-buy-meta');
        if (!meta && (deal || platforms)) {
          meta = dom.el('div', { class: 'se-buy-meta' });
          // At the deal's place, else just before the action bar (Steam's form comes before the title).
          box.insertBefore(meta, deal ?? box.querySelector(':scope > .game_purchase_action'));
          $.add(() => meta.remove());
        }
        if (meta) {
          putIn(meta, deal);
          putIn(meta, platforms);
        }
        const action = box.querySelector(':scope > .game_purchase_action');
        const buttons = action ? [...action.querySelectorAll(BUTTON)] : [];
        const main = buttons.find((button) => button.matches(CART)) ?? buttons[0];
        for (const button of buttons) {
          if (button !== main && !button.hasAttribute('data-se-secondary')) $.mark(button, 'data-se-secondary');
        }
      }
    };

    const sharpened = new Map(); // cover → Steam's own src
    const sharpenCovers = () => {
      for (const img of document.querySelectorAll(COVER)) {
        if (sharpened.has(img)) continue;
        const link = img.closest('a');
        const appid = link?.dataset.dsAppid || /\/app\/(\d+)/.exec(link?.href ?? '')?.[1];
        if (!appid) continue;
        sharpened.set(img, img.getAttribute('src'));
        dom.firstLoaded(dom.artURLs(appid, 'header')).then((url) => {
          if (url && $.alive && img.isConnected) img.src = url;
        });
      }
    };

    tagPrices();
    tidyBoxes();
    sharpenCovers();
    $.observe(() => {
      tagPrices();
      tidyBoxes();
      sharpenCovers();
    }, { filter: (record) => !!record.target.closest?.(`${AREA}, .tab_item`) });
    $.add(() => {
      for (const price of tagged) dom.untagPrice(price);
      tagged.clear();
      // Back where Steam put them, last moved first.
      for (const [node, parent, next] of moved.reverse()) {
        if (parent.isConnected) parent.insertBefore(node, next?.parentElement === parent ? next : null);
      }
      moved.length = 0;
      for (const [img, src] of sharpened) if (src) img.src = src;
      sharpened.clear();
    });

    return () => $.destroy();
  });
})();
