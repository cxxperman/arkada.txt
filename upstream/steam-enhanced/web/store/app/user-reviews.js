/*
 * Game page: Customer reviews (app/user-reviews.css), Steam's React section in #app_reviews_hash.
 * Two parts the CSS can't draw, both read from Steam's Review Type filter (its radio rows, in a
 * popover that stays closed, "All (8,347)", "Positive (7,385)", "Negative (962)"):
 *   - All, Positive and Negative as chips in the filter row (.se-ur-type); a chip clicks Steam's
 *     own radio, so Steam filters and keeps the state, and Review Type's dropdown hides
 *     ([data-se-ur-menu]);
 *   - the share of positive reviews as a bar in the summary (.se-ur-share).
 * Steam re-renders the section on every filter change: each observer pass puts back what's gone.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const ROOT = '#app_reviews_hash';
  const FILTERS = '.nS3iAoyO-XI-';
  const FILTER = '.IAqNJdOEnoc-';
  const SUMMARY_ROWS = '._38qGmWwIuS8-';
  const COUNT = '.jB7WOPGD9-8-';

  web.define(async (dom) => {
    const { el, squash, ready, scope, t } = dom;
    await ready();
    const life = scope();
    const chips = new Map(); // a Review Type radio's value -> its chip
    let share = null;

    const countOf = (label) => Number(label?.querySelector(COUNT)?.textContent.replace(/\D/g, '')) || 0;
    const sync = () => {
      for (const [value, chip] of chips) {
        const input = document.querySelector(`${ROOT} input[name="review_type"][value="${value}"]`);
        chip.setAttribute('aria-pressed', String(Boolean(input?.checked)));
      }
    };

    const update = () => {
      const root = document.querySelector(ROOT);
      const radios = [...(root?.querySelectorAll('input[name="review_type"]') ?? [])];
      const menu = radios[0]?.closest(FILTER);
      const bar = menu?.closest(FILTERS);
      if (!bar) return;
      if (!menu.hasAttribute('data-se-ur-menu')) life.mark(menu, 'data-se-ur-menu'); // once: each mark adds an undo step

      // The chips, before the first dropdown; rebuilt only when Steam's bar lost them
      const first = [...chips.values()][0];
      if (!first?.isConnected || first.parentElement !== bar) {
        chips.clear();
        const row = radios.map((input) => {
          const label = input.closest('label');
          const name = squash(label?.textContent.replace(label.querySelector(COUNT)?.textContent ?? '', ''));
          const count = countOf(label);
          const chip = el('button', { type: 'button', class: 'se-ur-type', 'aria-pressed': 'false' }, [
            name,
            count ? el('span', { class: 'se-ur-type__count', text: count.toLocaleString(window.__seI18n?.locale) }) : null,
          ]);
          chip.addEventListener('click', () => {
            document.querySelector(`${ROOT} input[name="review_type"][value="${input.value}"]`)?.click();
            sync();
          });
          chips.set(input.value, chip);
          return chip;
        });
        bar.prepend(...row);
      }
      // Counts follow the other filters (Language, Purchase Type…): taken again each pass
      for (const input of radios) {
        const counter = chips.get(input.value)?.querySelector('.se-ur-type__count');
        const text = countOf(input.closest('label')).toLocaleString(window.__seI18n?.locale);
        if (counter && counter.textContent !== text) counter.textContent = text;
      }
      sync();

      // The share bar, at the top of the summary's right side
      const labels = radios.map((input) => input.closest('label'));
      const total = countOf(labels.find((label) => label?.querySelector('input[value="all"]')));
      const positive = countOf(labels.find((label) => label?.querySelector('input[value="positive"]')));
      const rows = root.querySelector(SUMMARY_ROWS);
      if (!rows || !total) return;
      const pct = Math.round((positive / total) * 100);
      if (!share?.isConnected || share.parentElement !== rows) {
        share = el('div', { class: 'se-ur-share' }, [
          el('span', { class: 'se-ur-share__label' }),
          el('span', { class: 'se-ur-share__bar' }, el('span', { class: 'se-ur-share__fill' })),
        ]);
        rows.prepend(share);
      }
      const label = t('{n}% positive', { n: pct });
      if (share.firstChild.textContent !== label) share.firstChild.textContent = label;
      share.style.setProperty('--se-ur-share', String(pct / 100));
    };

    update();
    life.observe(update, { filter: (record) => Boolean(record.target.parentElement?.closest(ROOT) || record.target.closest?.(ROOT)) });

    return () => {
      for (const chip of chips.values()) chip.remove();
      share?.remove();
      life.destroy();
    };
  });
})();
