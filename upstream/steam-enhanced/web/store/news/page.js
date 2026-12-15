/*
 * Steam News Hub (/news/...): the part CSS can't do alone. news/page.css styles the page.
 *
 *   - Search: the top bar's field is tagged for the shared search look
 *     (web/shared/search-field.css). React draws the bar after load, so it's tagged once there.
 *   - Top bar height: the day headings stick under the sticky bar, so its height (it wraps on a
 *     narrow window) goes to the hub's grid as --se-news-bar, from a ResizeObserver's entries.
 *   - Search suggestions' game art: Steam's 120px capsule, blurry at 150% scale, gives way to the
 *     game's wide header (its id from the capsule's address); destroy() puts Steam's back.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const INPUT = '.LJ2a4Je-OMo- input.DialogInput';
  const BAR = '._1-sUXu7fTvU-';
  const GRID = '.QiZCPwhEAvE-';
  const BAR_VAR = '--se-news-bar';
  const SUGGEST_ART = '.JjeIVeB00KI- img[src*="/apps/"]';
  const APP_IN_URL = /\/apps\/(\d+)\//;

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();

    let bar = null;
    let grid = null;
    const sizes = new ResizeObserver(([entry]) => {
      const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
      grid?.style.setProperty(BAR_VAR, `${Math.round(height)}px`);
    });
    const watchBar = () => {
      const next = document.querySelector(BAR);
      if (next === bar) return;
      if (bar) sizes.unobserve(bar);
      grid?.style.removeProperty(BAR_VAR);
      bar = next;
      grid = bar?.closest(GRID) ?? null;
      if (bar) sizes.observe(bar);
    };
    $.add(() => {
      sizes.disconnect();
      grid?.style.removeProperty(BAR_VAR);
    });

    // Per image: Steam's src (to put back) and the header put in its place. React may reuse an
    // image for another game as the query changes: a src that's neither is a new game.
    const swapped = new Map();
    const sharpen = () => {
      for (const img of document.querySelectorAll(SUGGEST_ART)) {
        const src = img.getAttribute('src');
        const known = swapped.get(img);
        if (known && (src === known.steam || src === known.ours)) continue;
        const appid = APP_IN_URL.exec(src)?.[1];
        if (!appid) continue;
        const entry = { steam: src, ours: null };
        swapped.set(img, entry);
        dom.firstLoaded(dom.artURLs(appid, 'header')).then((url) => {
          if (!url || swapped.get(img) !== entry || img.getAttribute('src') !== entry.steam) return;
          entry.ours = url;
          img.src = url;
        });
      }
      for (const img of swapped.keys()) if (!img.isConnected) swapped.delete(img);
    };
    $.add(() => {
      for (const [img, { steam, ours }] of swapped) if (ours && img.getAttribute('src') === ours) img.src = steam;
      swapped.clear();
    });

    const pass = () => {
      $.search(document.querySelector(INPUT));
      watchBar();
      sharpen();
    };
    pass();
    $.observe(pass, { filter: (record) => record.type === 'childList' && record.addedNodes.length > 0 });

    return () => $.destroy();
  });
})();
