/*
 * Purchase History (/account/history/): one long .wallet_history_table, grown by Steam's
 * "Load More Transactions" button (rows arrive by AJAX in front of tr#more_history). Rebuilt as:
 *
 *   - the account tables' toolbar and sticky header (account/table.js): search over items,
 *     types, payments and dates, a chip per transaction type ("Purchase", "Market
 *     Transactions", "Refund" ...), and a count
 *   - long item lists folded after a few lines behind a "+N more" toggle
 *   - wallet changes tagged up or down, so credits and spends read at a glance
 *   - Steam's "Problem with a transaction?" hint under the toolbar (its icon: page.css)
 *
 * Types are the rows' own words, numbers stripped ("9 Market Transactions"). Nothing of
 * Steam's moves; destroy() takes the theme's parts and marks back off.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const ITEMS_SHOWN = 4; // item lines before a row folds

  web.define(async (dom) => {
    const { t } = dom;
    const [{ mountTable }] = await Promise.all([Promise.resolve(web.parts.table), dom.ready()]);
    const table = document.querySelector('#main_content table.wallet_history_table');
    const body = table?.tBodies[0];
    if (!body) return () => {};

    const $ = dom.scope();

    /* ---------- Rows ---------- */

    const foldItems = (row) => {
      const cell = row.querySelector('td.wht_items');
      const lines = cell ? [...cell.children].filter((child) => child.matches('div') && !child.hasAttribute(dom.OWN)) : [];
      if (lines.length <= ITEMS_SHOWN + 1) return; // folding one line away saves nothing
      const rest = lines.length - ITEMS_SHOWN;
      for (const line of lines.slice(ITEMS_SHOWN)) $.mark(line, 'data-se-history-extra');
      const more = dom.el('button', { class: 'se-history-more', type: 'button', 'aria-expanded': 'false', text: t.n(rest, '+{n} more', '+{n} more') });
      more.addEventListener('click', (event) => {
        event.stopPropagation(); // rows open Steam's help page on click
        const open = more.getAttribute('aria-expanded') !== 'true';
        more.setAttribute('aria-expanded', String(open));
        more.textContent = open ? t('Show less') : t.n(rest, '+{n} more', '+{n} more');
        if (open) $.mark(cell, 'data-se-history-open');
        else dom.unmark(cell, 'data-se-history-open');
      });
      cell.append($.owned(more));
    };

    const tagChange = (row) => {
      const cell = row.querySelector('td.wht_wallet_change');
      const text = dom.squash(cell?.textContent);
      if (text) $.mark(cell, 'data-se-history-change', /^[+＋]/.test(text) ? 'up' : 'down');
    };

    const view = mountTable(dom, $, {
      table,
      head: table.tHead,
      rows: () => [...body.rows].filter((row) => row.matches('tr.wallet_table_row')),
      typeOf: (row) => {
        const label = row.querySelector('td.wht_type > div:not(.wth_payment)')?.textContent ?? '';
        return dom.squash(label.replace(/^[\d.,\s]+/, '')) || null;
      },
      onRow: (row) => {
        foldItems(row);
        tagChange(row);
      },
      watch: body, // "Load More Transactions" inserts rows in front of tr#more_history
      placeholder: t('Search items, types and payments'),
      searchLabel: t('Search purchase history'),
      typesLabel: t('Transaction type'),
      emptyText: t('No transactions match.'),
      countText: (total) => t.n(total, '{n} transaction', '{n} transactions'),
    });

    $.mark(document.documentElement, 'data-se-history-ready');

    return () => {
      $.destroy();
      view.destroy();
    };
  });
})();
