/*
 * Augmented Steam on the wishlist (compat/augmented-steam/wishlist.css styles what's marked):
 *
 *   - IsThereAnyDeal's price line, which it appends to the row under the card, moves into the
 *     card, shown as a panel under the price chip while that's hovered.
 *   - The dialog its Empty wishlist button opens: its OK is marked the danger button
 *     (data-se-danger), as the dialog's markup doesn't say it destroys.
 *
 * destroy() puts each line back at the row's end and takes the mark away.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const LINE = '.itad-pricing';
  const CARD = '[data-se-wl="card"]';
  const EMPTY = '[data-se-wl="page"] > :not([data-se-wl]) > div > button.destructive';
  const DIALOG_OK = 'body > .container > .modal .buttons > button.primary';
  const DANGER = 'data-se-danger';

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();
    const moved = new Map(); // line → the row it came from
    let emptyAsked = false; // Empty wishlist was pressed: the next dialog is its confirm
    let danger = null;

    const pass = () => {
      for (const line of document.querySelectorAll(LINE)) {
        const row = line.parentElement;
        if (!row || row.closest(CARD)) continue;
        const card = row.querySelector(CARD);
        if (!card) continue;
        moved.set(line, row);
        card.append(line);
      }
      for (const line of moved.keys()) if (!line.isConnected) moved.delete(line);
      if (emptyAsked) {
        const ok = document.querySelector(DIALOG_OK);
        if (ok) {
          emptyAsked = false;
          danger = ok;
          ok.setAttribute(DANGER, '');
        }
      }
    };
    $.listen(document, 'click', (event) => {
      if (event.target.closest?.(EMPTY)) emptyAsked = true;
    }, true);
    $.add(() => {
      for (const [line, row] of moved) if (line.isConnected && row.isConnected) row.append(line);
      moved.clear();
      danger?.removeAttribute(DANGER);
      danger = null;
    });

    pass();
    $.observe(pass, { filter: (record) => record.type === 'childList' && record.addedNodes.length > 0 });

    return () => $.destroy();
  });
})();
