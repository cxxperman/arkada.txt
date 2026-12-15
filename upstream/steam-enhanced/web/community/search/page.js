/*
 * Community search (/search/...): the part CSS can't do alone. search/page.css styles the page.
 *
 *   - Search: Steam's box is the shared search field (web/shared/search-field.css).
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const FIELD = 'input.community_search_text_box, #asearch_text_box';

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();
    for (const input of document.querySelectorAll(FIELD)) $.search(input);
    return () => $.destroy();
  });
})();
