/*
 * Augmented Steam in a package or bundle page's right column (/sub/<id>, /bundle/<id>): on a
 * game page the extension wraps its external links (a.es_app_btn) in div.appPage, which
 * app/side.css and compat/augmented-steam/app.css draw as the "Other sites" card of chips; on a
 * package or bundle page it inserts those links bare into .rightcol.game_meta_data. Wrapping
 * them in div.appPage gives both pages the same card; destroy() puts the links back where the
 * extension placed them.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const COL = '.page_content > .rightcol.game_meta_data';
  const BARE = `${COL} > a.es_app_btn`;

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();
    const moved = []; // [link, parent, nextSibling]
    let card = null;

    const pass = () => {
      const links = [...document.querySelectorAll(BARE)];
      if (!links.length) return;
      const col = links[0].parentElement;
      if (!card || !card.isConnected) {
        card = dom.el('div', { class: 'appPage', 'data-se-own': '' });
        col.insertBefore(card, links[0]);
      }
      for (const link of links) {
        moved.push([link, col, link.nextSibling]);
        card.append(link);
      }
    };

    pass();
    $.observe(pass, { filter: (record) => !!record.target.closest?.(COL) });
    $.add(() => {
      for (const [link, parent, next] of moved.reverse()) {
        if (parent.isConnected) parent.insertBefore(link, next?.parentElement === parent ? next : null);
      }
      moved.length = 0;
      card?.remove();
      card = null;
    });

    return () => $.destroy();
  });
})();
