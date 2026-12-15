/*
 * Scroll to top, on every Store and Community page: the library game page's button
 * (client/game-page/activity-feed.css) brought to the web. A 48px rounded-square dark button in
 * the bottom-right corner with an arrow, its edge traced in the accent colour by how far down the
 * page you are. It rises in once you've scrolled past the first screen and drops away again near
 * the top.
 *
 * Both sites scroll the window on every page (the store's client-side navigations included),
 * so one button lives for the whole page; its progress is --se-scroll (0..1) on the button.
 * Steam's own (the hub's "Back to top") is hidden where the theme's stands in.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const SHOW_AFTER = 0.6; // of the window's height

  /*
   * The progress trace (scroll-top.css strokes it): the button's edge in a 48-unit box, from top
   * centre, clockwise, half --se-top-ring (3px) in from the edge, its corners --se-top-radius
   * less that (the Corners setting's: 0 draws them square). `d` stays an attribute: set from CSS,
   * Chromium ignores pathLength. Numbers only, nothing from the page; the game page's copy is
   * client/game-page/page.js's.
   */
  const traceSVG = (radius) => {
    const h = 1.5, far = 48 - h;
    const r = Math.min(22.5, Math.max(0, (parseFloat(radius) || 0) - h));
    const a = `A${r} ${r} 0 0 1`;
    const d = `M24 ${h}H${far - r}${a} ${far} ${h + r}V${far - r}${a} ${far - r} ${far}H${h + r}${a} ${h} ${far - r}V${h + r}${a} ${h + r} ${h}Z`;
    return `<svg class="se-top-trace" viewBox="0 0 48 48" aria-hidden="true"><path d="${d}" pathLength="100"/></svg>`;
  };

  web.define((dom) => {
    const $ = dom.scope();

    const face = dom.el('span', { class: 'se-top-face' });
    const button = dom.el('button', { class: 'se-top', type: 'button', 'aria-label': dom.t('Scroll to top'), title: dom.t('Scroll to top') }, face);
    $.listen(button, 'click', () => {
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
    });

    /*
     * The page's height comes with <body>'s ResizeObserver entries (pages grow after load: rows,
     * React routes), never a read: read in a frame callback, or even right after layout once
     * Steam's own ResizeObserver callbacks had redrawn, it paid the style pass of a page still
     * being drawn on every growth. The scroll position is read after the next layout too: read
     * in the scroll event it paid whatever the page had changed since (~180 ms over a profile's
     * scroll, up to 25 ms a read); the trace is written there.
     */
    let pageH = 0;
    let corner = null; // the --se-top-radius the trace was drawn for
    const update = dom.afterLayout(() => {
      const y = scrollY;
      const range = pageH - innerHeight;
      const progress = range > 0 ? Math.min(1, Math.max(0, y / range)) : 0;
      const shown = y > innerHeight * SHOW_AFTER;
      if (shown) drawTrace(); // its read before the writes
      dom.setVar(button, '--se-scroll', progress.toFixed(4));
      button.toggleAttribute('data-shown', shown);
    });
    // The trace's corners read on every pass while shown (after layout: no style pass), not once
    // at load: the Corners setting's sheet is an @import (core/core.js) that may land after the
    // first layout, and it can change while the page is open
    function drawTrace() {
      const radius = getComputedStyle(button).getPropertyValue('--se-top-radius').trim();
      if (radius === corner) return;
      corner = radius;
      face.querySelector(':scope > .se-top-trace')?.remove();
      face.insertAdjacentHTML('beforeend', traceSVG(radius));
    }
    // A settings change's sheet in (<style id="se-options">, core/core.js): new corners drawn at once
    $.listen(document, 'load', (e) => e.target.id === 'se-options' && update(), { capture: true });
    $.listen(window, 'scroll', update, { passive: true });
    $.listen(window, 'resize', update, { passive: true });
    $.add(update.cancel);

    (document.body ?? document.documentElement).append(button);
    $.add(() => button.remove());
    const page = document.body ?? document.documentElement;
    // The page scrolls <body>'s box and its margins: those read once, in the first entry (right
    // after a layout), as no site changes them later
    let margins = null;
    const resize = new ResizeObserver(([entry]) => {
      if (margins === null) {
        const style = getComputedStyle(page);
        margins = (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
      }
      pageH = (entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height) + margins;
      update();
    });
    resize.observe(page);
    $.add(() => resize.disconnect());

    return () => $.destroy();
  });
})();
