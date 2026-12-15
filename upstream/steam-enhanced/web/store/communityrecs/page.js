/*
 * The Community Recommends (/communityrecommendations/): the part CSS can't do alone.
 * communityrecs/page.css styles the page.
 *
 *   - Prices: every game's price is tagged [data-se-price] for the shared chip
 *     (shared/ui-price.css). Steam loads the games as the filters change, so new prices are
 *     tagged as they arrive.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const PRICE = '.reviewed_app .discount_block:not(.empty)';
  const AREA = '#reviewed_apps';

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();
    const tagged = new Set();

    const tagPrices = () => {
      for (const price of document.querySelectorAll(`${AREA} ${PRICE}`)) {
        if (tagged.has(price)) continue;
        dom.tagPrice(price);
        tagged.add(price);
      }
      for (const price of tagged) if (!price.isConnected) tagged.delete(price);
    };
    tagPrices();
    $.observe(tagPrices, { filter: (record) => !!record.target.closest?.(AREA) });
    $.add(() => {
      for (const price of tagged) dom.untagPrice(price);
      tagged.clear();
    });

    return () => $.destroy();
  });
})();
