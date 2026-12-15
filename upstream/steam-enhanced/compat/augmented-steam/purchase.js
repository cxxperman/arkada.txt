/*
 * Augmented Steam on a game page's purchase boxes (compat/augmented-steam/purchase.css styles
 * what's built and marked):
 *
 *   - IsThereAnyDeal's prices (.itad-pricing, put before each box's wrapper: per row a label link,
 *     .itad-pricing__price, then .itad-pricing__main with the cut, a voucher, "at <shop>" and, for
 *     the historical low, its day in the browser's short date; the current best's main is a link
 *     to the shop through ITAD's redirect) become one quiet line under the box: "Lowest price
 *     ever" in green when Steam's price now is the low, else Best now · Lowest. Its own block is
 *     hidden.
 *   - SteamDB's ID tags (a.steamdb_link, its extension, put first in .game_purchase_action: a
 *     sub's, a free licence's, a bundle's, a demo's or joined playtest's app ID, its link to /sub/,
 *     /bundle/ or /app/) join the strip, each still opening SteamDB, a copy button
 *     beside it; its own tags are hidden.
 *   - The regional prices Augmented Steam shows on hovering a price (.es_regional--onmouse on
 *     <body>) are only restyled: it still decides when they show and where.
 * Each link in the strip clicks the extension's own, which opens it as the extension does.
 * destroy() removes the strips and shows the blocks again.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const AREA = ':is(#game_area_purchase, .game_area_purchase)';
  const BOX = `${AREA} .game_area_purchase_game`;
  const FOLDED = 'data-se-folded';

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();
    const { el, squash, t } = dom;
    const text = (node) => squash(node?.textContent);
    /** A SteamDB tag's words by the page it links to. */
    const ID_LABEL = {
      app: (id) => t('App {id}', { id }),
      bundle: (id) => t('Bundle {id}', { id }),
      sub: (id) => t('Sub {id}', { id }),
    };
    /** A tag's words with its number as the bright part, as a deal's price ("Sub **734193**"). */
    const idWords = (kind, id) => {
      const [before, after = ''] = ID_LABEL[kind]('\u0000').split('\u0000');
      return [before, el('span', { class: 'se-deal-strip__id', text: id }), after];
    };
    const strips = new Map(); // box → { strip, key }
    const days = new Map(); // ITAD's low line → its day, found once

    /** A price's own amount, without Augmented Steam's converted one in brackets. */
    const amount = (price) => Number(price.split(' (')[0].replace(/\D/g, ''));

    /** IsThereAnyDeal's block before the box (or its wrapper): { best, low }, each { label, link, price, cut, where }. */
    const readDeals = (box) => {
      const block = (box.closest('.game_area_purchase_game_wrapper') ?? box).previousElementSibling;
      if (!block?.matches('.itad-pricing')) return null;
      const rows = {};
      for (const price of block.querySelectorAll(':scope > .itad-pricing__price')) {
        const main = price.nextElementSibling;
        const cut = text(main?.querySelector('.itad-pricing__cut'));
        let where = squash(text(main).replace(cut, ''));
        // Its DRM in brackets ("at Microsoft Store (Microsoft Store)") goes when it only repeats the shop
        const drm = text(main?.querySelector('.itad-pricing__drm'));
        const drmName = drm.replace(/^\((.*)\)$/, '$1').trim();
        if (drm && squash(where.replace(drm, '')).endsWith(drmName)) where = squash(where.replace(drm, ''));
        const row = { block, label: price.previousElementSibling, link: main?.matches('a') ? main : null, price: text(price), cut, where };
        if (row.link) rows.best = row;
        else rows.low = row;
      }
      if (rows.low) {
        if (!days.has(rows.low.where)) days.set(rows.low.where, dom.findDate(rows.low.where));
        const found = days.get(rows.low.where);
        if (found) rows.low.where = [squash(rows.low.where.replace(found.printed, '')), dom.shortDay(found.day)].join(' · ');
      }
      return rows.best || rows.low ? rows : null;
    };

    /** A strip link that clicks the extension's own. */
    const relay = (source, className, children) => {
      const link = el('a', { class: className, href: source.href || '#' }, children);
      link.addEventListener('click', (event) => {
        event.preventDefault();
        source.click();
      });
      return link;
    };

    // The price alone: its cut repeats what the box's own price chip shows; kept as its tooltip
    const priceOf = (row) => el('span', { class: 'se-deal-strip__price', title: row.cut || null, text: row.price });

    /** A deal: its label (ITAD's page), price, then where ("at GOG · Jun 17"). */
    const chip = (deal, label, attrs = {}) => el('span', { class: 'se-deal-strip__chip', ...attrs }, [
      relay(deal.label, 'se-deal-strip__label', label),
      priceOf(deal),
      deal.link ? relay(deal.link, 'se-deal-strip__where', deal.where) : el('span', { class: 'se-deal-strip__where', text: deal.where }),
    ]);

    const dealsPart = ({ best, low }) => {
      // Steam's price now is the lowest ever: one green chip, the low's shop and day in it. The
      // best's link goes through ITAD's redirect, so its shop is told by name ("at Steam").
      const steamNow = best && /(^|\s)Steam$/.test(best.where);
      if (steamNow && low && amount(best.price) <= amount(low.price)) {
        return el('span', { class: 'se-deal-strip__part' }, [chip(low, t('Lowest price ever'), { 'data-se-at-low': '' })]);
      }
      return el('span', { class: 'se-deal-strip__part' }, [
        best ? chip(best, t('Best now')) : null,
        low ? chip(low, t('Lowest')) : null,
      ]);
    };

    const pass = () => {
      for (const box of document.querySelectorAll(BOX)) {
        const deals = readDeals(box);
        const tags = [...box.querySelectorAll('.game_purchase_action a.steamdb_link:not([hidden])')]
          .map((tag) => ({ tag, id: text(tag.querySelector('.steamdb_link_id')), kind: /\/(app|bundle)\//.exec(tag.pathname)?.[1] ?? 'sub' }))
          .filter(({ id }) => id);
        const key = JSON.stringify([deals && [deals.best, deals.low].map((row) => row && [row.price, row.cut, row.where]), tags.map(({ id }) => id)]);
        const known = strips.get(box);
        if (known?.key === key && known.strip.isConnected) continue;
        known?.strip.remove();
        if (deals) $.mark(deals.best?.block ?? deals.low.block, FOLDED);
        for (const { tag } of tags) $.mark(tag, FOLDED);
        if (!deals && !tags.length) {
          strips.delete(box);
          continue;
        }
        const strip = el('div', { class: 'se-deal-strip' }, [
          deals ? dealsPart(deals) : null,
          tags.length
            ? el('span', { class: 'se-deal-strip__ids' }, tags.map(({ tag, id, kind }) =>
              el('span', { class: 'se-deal-strip__sub' }, [
                relay(tag, '', idWords(kind, id)),
                dom.copyButton({ text: id, label: t('Copy {label}', { label: ID_LABEL[kind](id) }) }),
              ])))
            : null,
        ]);
        box.after(strip);
        strips.set(box, { strip, key });
      }
      for (const [box, { strip }] of strips) {
        if (!box.isConnected) {
          strip.remove();
          strips.delete(box);
        }
      }
    };

    pass();
    $.observe(pass, { filter: (record) => !!record.target.closest?.(AREA) && !record.target.closest('.se-deal-strip') });
    $.add(() => {
      for (const { strip } of strips.values()) strip.remove();
      strips.clear();
    });

    return () => $.destroy();
  });
})();
