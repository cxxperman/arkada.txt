/*
 * Games (/id/<name>/games): the part CSS can't do alone. games/page.css styles the page.
 *
 *   - Search: the list's search box is the shared search field (web/shared/search-field.css).
 *     Steam's React page draws it after load and may draw it again, so it's tagged as it arrives.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  // The search box (hashed, from the page report: games/page.css lists the page's classes)
  const BOX = '.BuguuDRxadQ-';

  web.define(async (dom) => {
    const $ = dom.scope();

    const scan = () => {
      for (const box of document.querySelectorAll(BOX)) $.search(box.querySelector('input'), box);
    };
    scan();
    $.observe(scan);

    return () => $.destroy();
  });
})();
