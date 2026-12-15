/*
 * The Points Shop (/points/shop/...): what points/page.css can't do alone.
 *  - The shop's title (The Points Shop, over the home's and your profile's hero) at the rail's
 *    top, on every page: a copy in Steam's words (the hero's, else the ones it last showed,
 *    localStorage se-pt-title), the hero's own hidden while the copy stands
 *    (data-se-pt-titled on the row). React owns the rail, so every pass puts it back.
 *  - A category's search box in the rail (Search Item Bundles…) in the shared search look
 *    (web/shared/search-field.css): React draws it anew on each category, so every pass tags
 *    the one there.
 *  - Your own profile's preview (/points/profile/<your id>): its picture marked
 *    data-se-pt-online for the theme's online ring. You're online while you browse it; Steam
 *    draws no status there, so someone else's profile gets none.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const INPUT = '#point_search';
  const AVATAR = '.avatarHolder:has(> .SZjygYPGg9E-)';
  const PROFILE = /^\/points\/profile\/(\d{17})/i;
  const ROW = '.Fif6UQy3x0E-';
  const RAIL = '.d7He2hxHNDQ-';
  const TITLE = '._3z-SJMDRMwU- .pGfRJrjVHOQ-';
  const TITLE_KEY = 'se-pt-title';

  // The title's words as Steam last showed them, per page language
  const lang = () => document.documentElement.lang || '';
  function storedTitle() {
    try {
      const saved = JSON.parse(localStorage.getItem(TITLE_KEY) ?? 'null');
      return saved?.lang === lang() ? saved.text : '';
    } catch {
      return ''; // a stored value that won't parse: none
    }
  }
  function storeTitle(text) {
    try {
      localStorage.setItem(TITLE_KEY, JSON.stringify({ lang: lang(), text }));
    } catch { /* storage refused (full or blocked): the next page asks the hero again */ }
  }

  // The signed-in Steam ID: the store's app config, else its global; null signed out
  function ownId() {
    try {
      const id = JSON.parse(document.getElementById('application_config')?.dataset.userinfo ?? 'null')?.steamid;
      if (id) return String(id);
    } catch { /* config that won't parse: the global below stands in */ }
    return window.g_steamID ? String(window.g_steamID) : null;
  }

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();
    const own = ownId();
    let words = storedTitle();
    const head = $.owned(dom.el('div', { class: 'se-pt-title' }, [dom.el('span', { class: 'se-pt-title-text' })]));
    let row = null;
    $.add(() => row?.removeAttribute('data-se-pt-titled'));

    const placeTitle = () => {
      const steam = dom.squash(document.querySelector(TITLE)?.textContent);
      if (steam && steam !== words) {
        words = steam;
        storeTitle(steam);
      }
      const rail = document.querySelector(RAIL);
      const next = rail?.closest(ROW) ?? null;
      if (row && row !== next) row.removeAttribute('data-se-pt-titled');
      row = next;
      if (!rail || !words) {
        head.remove();
        return;
      }
      const text = head.firstChild;
      if (text.textContent !== words) text.textContent = words;
      if (rail.firstChild !== head) rail.prepend(head);
      if (!row.hasAttribute('data-se-pt-titled')) row.setAttribute('data-se-pt-titled', '');
    };

    const pass = () => {
      $.search(document.querySelector(INPUT));
      placeTitle();
      const id = location.pathname.match(PROFILE)?.[1];
      const holder = own && id === own ? document.querySelector(AVATAR) : null;
      // Another profile in the same picture (the shop moves between pages without a load)
      for (const el of document.querySelectorAll('[data-se-pt-online]')) if (el !== holder) el.removeAttribute('data-se-pt-online');
      // Once per picture: each $.mark keeps an undo
      if (holder && !holder.hasAttribute('data-se-pt-online')) $.mark(holder, 'data-se-pt-online');
    };
    pass();
    $.observe(pass, { filter: (record) => record.type === 'childList' && record.addedNodes.length > 0 });

    return () => $.destroy();
  });
})();
