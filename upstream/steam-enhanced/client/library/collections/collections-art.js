/*
 * Continues client/library/collections/collections.js: a collection's header art drawn from the
 * games inside it (the Header art setting, Theme settings › Collections), a layer over the lead
 * game's art (.se-cart, collections-art.css), under the hovered cover's preview:
 *   reel       one game at a time: its hero pushing in, its logo rising over it, then the next
 *   band       the heroes side by side in a band gliding sideways, without end
 *   duotone    the heroes as panels in the theme's accent, one at a time blooming into colour
 *   spotlight  the heroes as a collage in near darkness, a soft light roaming over it
 * The games played last come first, MAX at most. Art is Steam's own on disk (SE.heroURLs,
 * SE.logoURLs): no request. Paused while the header is off screen. Under reduced motion (the
 * system's or the Animations setting's) the header is marked data-se-cart-still: the first
 * game, no cycle, nothing moving (collections-art.css).
 */
((SE) => {
  const P = window.__seCollectionsParts;
  if (!P) return;
  P.art?.destroy();
  const { el } = P;

  const HEADER = '[data-se-cbanner="collection"]';
  const MODE = 'data-se-cart';
  const OFF = 'data-se-cart-off';
  const STILL = 'data-se-cart-still';
  const MODES = ['reel', 'band', 'duotone', 'spotlight'];
  const MAX = 12;
  const REEL_MS = 7000; // a game's time in the Reel
  const BLOOM_MS = 3200; // a panel's time in colour in Duotone
  const PANELS = 6; // Duotone's panels
  const BAND_MIN = 6; // the Band's panels, repeated up to at least this many before doubling
  const TILES = 12; // the Spotlight's collage

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || SE.settings?.get('motion') === 'reduced';
  const mode = () => {
    const m = SE.settings?.get('collection-art');
    return MODES.includes(m) ? m : 'reel';
  };

  let header = null;
  let layer = null;
  let apps = [];
  let key = '';
  let step = null; // the running mode's next step: () => void
  let timer = 0;
  let onScreen = true;

  // The games played last first, then the rest as Steam lists them
  const pick = (games) =>
    games
      .map((g) => g.app)
      .sort((a, b) => (b.rt_last_time_played || 0) - (a.rt_last_time_played || 0))
      .slice(0, MAX);

  // A game's hero in a box; the box goes when no copy of it loads
  const panel = (app, cls) => {
    const box = el('div', cls);
    box.append(SE.art.img(SE.heroURLs(app.appid), 'se-cart-hero', () => box.remove()));
    return box;
  };

  // Enough games to fill n places, in order, repeated
  const fill = (n) => Array.from({ length: Math.max(n, apps.length) }, (_, k) => apps[k % apps.length]);

  /* ---------- The modes ---------- */

  const reel = () => {
    for (const app of apps) {
      const slide = panel(app, 'se-cart-slide');
      const logo = SE.logoURLs(app.appid);
      if (logo.length) slide.append(SE.art.img(logo, 'se-cart-logo', null));
      layer.append(slide);
    }
    let at = 0;
    const show = () => {
      const slides = layer.querySelectorAll(':scope > .se-cart-slide');
      if (!slides.length) return;
      at %= slides.length;
      // The last one keeps its push while it fades under the next
      for (const s of layer.querySelectorAll(':scope > [data-was]')) s.removeAttribute('data-was');
      const was = layer.querySelector(':scope > [data-on]');
      was?.removeAttribute('data-on');
      was?.setAttribute('data-was', '');
      slides[at].setAttribute('data-on', '');
      at += 1;
    };
    show();
    return apps.length > 1 ? show : null;
  };

  const band = () => {
    const track = el('div', 'se-cart-track');
    const list = fill(BAND_MIN);
    // Twice over: the track moves by half its width and starts again where it began
    for (const app of [...list, ...list]) track.append(panel(app, 'se-cart-panel'));
    track.style.setProperty('--se-cart-n', String(list.length));
    layer.append(track);
    return null;
  };

  const duotone = () => {
    const row = el('div', 'se-cart-row');
    for (const app of fill(PANELS).slice(0, PANELS)) row.append(panel(app, 'se-cart-panel'));
    layer.append(row);
    let at = 0;
    const bloom = () => {
      const panels = row.children;
      if (!panels.length) return;
      row.querySelector(':scope > [data-on]')?.removeAttribute('data-on');
      panels[at % panels.length].setAttribute('data-on', '');
      at += 1;
    };
    bloom();
    return bloom;
  };

  const spotlight = () => {
    const grid = el('div', 'se-cart-grid');
    for (const app of fill(TILES).slice(0, TILES)) grid.append(panel(app, 'se-cart-panel'));
    layer.append(grid, el('div', 'se-cart-light'));
    return null;
  };

  const BUILD = { reel, band, duotone, spotlight };
  const EVERY = { reel: REEL_MS, duotone: BLOOM_MS };

  /* ---------- The cycle ---------- */

  const stop = () => {
    clearTimeout(timer);
    timer = 0;
  };

  // The running mode's steps, one timer at a time; none off screen or under reduced motion
  const run = () => {
    stop();
    const every = EVERY[mode()];
    if (!step || !every || !onScreen || still()) return;
    timer = setTimeout(() => {
      timer = 0;
      if (!layer?.isConnected) return;
      step();
      run();
    }, every);
  };

  const seen = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    SE.attr(layer, OFF, onScreen ? null : '');
    run();
  });

  const clear = () => {
    stop();
    step = null;
    if (header) {
      seen.unobserve(header);
      header.removeAttribute(MODE);
      header.removeAttribute(STILL);
    }
    layer?.remove();
    layer = null;
  };

  const draw = () => {
    if (!header?.isConnected) return;
    const m = mode();
    const next = `${m}|${apps.map((a) => a.appid).join(',')}`;
    if (next === key && layer?.isConnected) return;
    clear();
    key = next;
    header.setAttribute(MODE, m);
    SE.attr(header, STILL, still() ? '' : null);
    if (!apps.length) return;
    layer = el('div', 'se-cart');
    layer.dataset.mode = m;
    // Over the lead game's art, under the hovered cover's (collections-preview.js)
    const lead = header.querySelector(':scope > .se-cb-art');
    if (lead) lead.after(layer);
    else header.prepend(layer);
    step = BUILD[m]();
    onScreen = true;
    seen.observe(header);
    run();
  };

  // A setting changed (Header art, Animations) or the system's reduced motion: drawn again
  const redraw = () => {
    key = '';
    draw();
  };
  let offSettings = null;
  const listen = (on) => {
    if (on && !offSettings) {
      offSettings = SE.settings?.on(redraw) || (() => {});
      reduced.addEventListener('change', redraw);
    } else if (!on && offSettings) {
      offSettings();
      offSettings = null;
      reduced.removeEventListener('change', redraw);
    }
  };

  P.art = {
    // The base calls it on a collection page with its header and games
    start(page, games) {
      const next = page.querySelector(HEADER);
      if (next !== header) {
        clear();
        key = '';
        header = next;
      }
      apps = pick(games);
      listen(true);
      draw();
    },
    // The part's layer, observer, timer and marks; it stays registered (the base's destroy() runs this)
    reset() {
      listen(false);
      clear();
      header = null;
      apps = [];
      key = '';
      document.querySelectorAll('.se-cart').forEach((e) => e.remove());
      document.querySelectorAll(`[${MODE}], [${STILL}]`).forEach((e) => {
        e.removeAttribute(MODE);
        e.removeAttribute(STILL);
      });
    },
    // Before this file runs again: reset, and the old part let go
    destroy() {
      P.art.reset();
      seen.disconnect();
      delete P.art;
    },
  };
})(window.__se);
