/*
 * Steam Achievement Guide on the wishlist and a game page: what compat/achievement-guide/
 * wishlist.css and app.css can't tell from the panel's markup.
 *
 *   - Its yes / no stats (Online, Paid DLC required…) are marked as flags
 *     (data-se-guide-flag="yes" | "no"), apart from the numbers; a stat of 0 or N/A is marked
 *     (data-se-guide-none) for Compact view, which leaves those and the "no" flags out.
 *   - Its guide links are grouped by site (.se-guide-site), so a site's guides (PSNProfiles #1
 *     and #2) share a line.
 *   - Its filter dialog's dropdowns (Preset, When a value is N/A) become the theme's
 *     (web/shared/select.js), its own kept hidden as the source of truth.
 *
 * destroy() takes the marks away and puts the links back in their order, ungrouped.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const BOX = '.achievement-guide .stat-box';
  const LINKS = '.achievement-guide .guide-links-container';
  const FLAG = 'data-se-guide-flag';
  const NONE = 'data-se-guide-none';
  const COLOR = 'data-se-guide-color';
  const COLOR_VAR = '--se-guide-color';
  const NEUTRAL = 'rgb(102, 102, 102)'; // Achievement Guide's #666 for unknown / N/A
  const NOTHING = /^(0|n\/a)$/i;
  const GROUPED = 'data-se-guide-grouped';
  const YES_NO = /^(yes|no)$/i;
  const FILTER_SELECTS = 'dialog.stg-filter-dialog select';

  const siteOf = (link) => {
    try { return new URL(link.href).hostname.replace(/^www\./, ''); }
    catch { return ''; /* no address: a group of its own */ }
  };

  web.define(async (dom) => {
    const [{ enhanceSelect }] = await Promise.all([Promise.resolve(web.parts.select), dom.ready()]);
    const $ = dom.scope();
    const marked = new Set();
    const grouped = new Map(); // container → its links in the extension's order

    const group = (container) => {
      const links = [...container.querySelectorAll(':scope > a')];
      const sites = new Map();
      for (const link of links) {
        const site = siteOf(link) || link;
        if (!sites.has(site)) sites.set(site, dom.el('span', { class: 'se-guide-site' }));
        sites.get(site).append(link);
      }
      container.append(...sites.values());
      container.setAttribute(GROUPED, '');
      grouped.set(container, links);
    };

    const pass = () => {
      for (const box of document.querySelectorAll(`${BOX}:not([${FLAG}], [${NONE}])`)) {
        const value = dom.squash(box.querySelector('.stat-value')?.textContent);
        if (YES_NO.test(value)) box.setAttribute(FLAG, value.toLowerCase());
        else if (NOTHING.test(value)) box.setAttribute(NONE, '');
        else continue;
        marked.add(box);
      }
      for (const box of document.querySelectorAll(`${BOX}:not([${COLOR}])`)) {
        const color = box.style.backgroundColor;
        if (!color || color === NEUTRAL) continue;
        box.style.setProperty(COLOR_VAR, color);
        box.setAttribute(COLOR, '');
        marked.add(box);
      }
      for (const container of document.querySelectorAll(`${LINKS}:not([${GROUPED}])`)) group(container);
      // Idempotent: enhanceSelect skips a select it has already done
      for (const select of document.querySelectorAll(FILTER_SELECTS)) enhanceSelect(dom, $, select);
      for (const box of marked) if (!box.isConnected) marked.delete(box);
      for (const container of grouped.keys()) if (!container.isConnected) grouped.delete(container);
    };
    $.add(() => {
      for (const box of marked) {
        box.removeAttribute(FLAG);
        box.removeAttribute(NONE);
        box.removeAttribute(COLOR);
        box.style.removeProperty(COLOR_VAR);
      }
      marked.clear();
      for (const [container, links] of grouped) {
        const sites = container.querySelectorAll(':scope > .se-guide-site');
        container.append(...links);
        sites.forEach((site) => site.remove());
        container.removeAttribute(GROUPED);
      }
      grouped.clear();
    });

    pass();
    $.observe(pass, { filter: (record) => record.type === 'childList' && record.addedNodes.length > 0 });

    return () => $.destroy();
  });
})();
