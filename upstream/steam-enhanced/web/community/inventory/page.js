/*
 * Inventory (/id/<name>/inventory): the part CSS can't do alone. inventory/page.css styles the
 * page.
 *
 *   - Search: Steam's item filter is the shared search field (web/shared/search-field.css).
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();
    const filter = document.getElementById('filter_control');
    if (filter) $.search(filter, filter.closest('.filter_control_ctn'));
    return () => $.destroy();
  });
})();
