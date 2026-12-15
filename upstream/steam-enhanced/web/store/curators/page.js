/*
 * Curators home (/curators/): the part CSS can't do alone. curators/page.css styles the page.
 *
 *   - Prices: every price is tagged [data-se-price] for the shared chip (shared/ui-price.css).
 *     Steam pages the recommendations in place, so new prices are tagged as they arrive.
 *   - Art: every header capsule (the highlight, the recommendations, the spotlight, a suggested
 *     curator's reviews), drawn wider than Steam's 460px file, takes the 2x header, so it isn't blurry;
 *     Steam's file stays when there's none. destroy() puts Steam's back.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const PRICE = '.discount_block:not(.empty)';
  // Every header capsule on the page: each is drawn wider than 460px at 150% scale or more
  const WIDE_ART = [
    '.store_capsule[data-ds-appid] .capsule > img',
    '.highlighted_app_header[data-ds-appid] img.highlighted_app_capsule_image',
  ].join(', ');
  const AREA = '.page_content_ctn';

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();
    const tagged = new Set();

    const tagPrices = () => {
      for (const price of document.querySelectorAll(`${AREA} ${PRICE}`)) {
        dom.tagPrice(price);
        tagged.add(price);
      }
      for (const price of tagged) if (!price.isConnected) tagged.delete(price);
    };
    // Steam's src per swapped image, to put back
    const swapped = new Map();
    const sharpen = () => {
      for (const img of document.querySelectorAll(WIDE_ART)) {
        if (swapped.has(img)) continue;
        swapped.set(img, img.getAttribute('src'));
        const appid = img.closest('[data-ds-appid]').getAttribute('data-ds-appid');
        dom.firstLoaded(dom.artURLs(appid, 'header2x')).then((url) => {
          if (url && swapped.has(img)) img.src = url;
        });
      }
      for (const img of swapped.keys()) if (!img.isConnected) swapped.delete(img);
    };

    const pass = () => {
      tagPrices();
      sharpen();
    };
    pass();
    $.observe(pass, { filter: (record) => !!record.target.closest?.(AREA) });
    $.add(() => {
      for (const price of tagged) dom.untagPrice(price);
      tagged.clear();
      for (const [img, src] of swapped) if (src) img.src = src;
      swapped.clear();
    });

    return () => $.destroy();
  });
})();
