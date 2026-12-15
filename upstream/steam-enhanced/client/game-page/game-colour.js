/*
 * Game page › game colours (Appearance › Game colours): while a game's page is open, the theme's
 * accent and a faint tint of the main window's surfaces come from its hero art.
 *
 * At once: colours are kept by game across restarts (localStorage `se-game-colours`), so a game
 * seen before takes them in the pass that finds its page, before Steam has drawn its art. A game
 * not seen yet is read when the pointer rests on it (a game list row, a cover), from Steam's own
 * hero address (SE.heroURLs), so the click finds it read; else as soon as its page names its art.
 * The route (not the page, which Steam unmounts first) names the game: the colours change when
 * Steam navigates, in the frame it builds the page in. No crossfade: a View Transition held each
 * switch back 2-3x (KNOWN-AND-LEFT.md), and a click restyling the window before it went on
 * delayed it too.
 *
 * The art is read small (readArt, play-bar.js: decoded off the main thread, pixels on the CPU).
 * Its strongest hue becomes the accent at a fixed lightness, so the accent stays as legible as the
 * palette's (text on it, and it as text) whatever the art. The surfaces keep their own OKLab
 * lightness and only turn toward that hue, so every text contrast of the palette holds. One
 * <style> re-points the palette's tokens over se-options (`:root:root:root`, one id heavier than
 * paletteCSS's rule, client/loader.js): a palette for the whole window, like the Colours setting,
 * restyling it once per game opened. With Game colours off, the window backdrop (backdrop.js) takes
 * the accent alone. Off a game page, the palette comes back;
 * Home's stage and board take the featured game's on themselves alone (colourTokens).
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { backdropOn, live, readArt, routeApp, schedule, srcOf } = ns;
  const { C } = SE;

  // Run again (a dev reload): the last run's colours go, read again by this one
  live.gameColour?.stop();

  // The hero itself: the header's blurred copies (ImgBlur) can still be the last game's art
  const HEADER = `.${C.AppDetailsOverviewPanel_Header}`;
  const HERO = `${HEADER} img.${C.ImgSrc}:not(.${C.ImgBlur})`;
  // What the pointer rests on to read a game ahead: a game list row, a cover (Steam's grids and
  // Home's shelves draw it as a LibraryItemBox)
  const GAME = `.${C.GameListEntryContainer}, .${C.AppPortrait}, .${C.LibraryItemBox}`;
  const DWELL = 120; // ms resting on a game before it's read: a pointer passing by reads nothing
  const STORE_KEY = 'se-game-colours';
  const STORE_MAX = 400;
  const STYLE_ID = 'se-game-colour';
  const SAMPLE = 96; // px wide: ~3,000 pixels, enough for its main hue and under 1 ms to read
  const ACCENT_L = 0.78; // OKLab lightness: 8:1 under --se-bg-ink, 6:1 as text on --se-surface-2
  // The surfaces tinted, and how far each turns toward the game's hue (OKLab chroma)
  const SURFACES = [
    ['--se-bg', 0.022], ['--se-sidebar', 0.024], ['--se-surface', 0.024], ['--se-surface-2', 0.026],
    ['--se-hover', 0.03], ['--se-selected', 0.036], ['--se-field', 0.018],
  ];

  // --- OKLab (Björn Ottosson's matrices) ---
  const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

  function labOf(r8, g8, b8) {
    const r = toLinear(r8 / 255);
    const g = toLinear(g8 / 255);
    const b = toLinear(b8 / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }

  function linearOf(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  }

  // A lightness, chroma and hue as #rrggbb: chroma eased down until it fits sRGB (grey always does)
  function hexOf(L, chroma, hue) {
    const STEPS = 24;
    for (let i = 0; i <= STEPS; i++) {
      const c = chroma * (1 - i / STEPS);
      const rgb = linearOf(L, c * Math.cos(hue), c * Math.sin(hue));
      if (i < STEPS && rgb.some((v) => v < -1e-4 || v > 1 + 1e-4)) continue;
      return `#${rgb.map((v) => Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('')}`;
    }
    return '';
  }

  // --- The art's hue ---
  const BINS = 36;

  /*
   * The hue most of the art's coloured pixels share, weighted by chroma (squared: a vivid patch
   * outweighs a wide muddy one) and by how near mid-light they are (shadows and highlights say
   * little); `{ grey: true }` for art with next to no colour, which keeps the palette's accent.
   * Muted art (a dark teal, a brown) still counts: its hue is shown at the accent's own chroma.
   */
  function measureColour({ data }) {
    const weight = new Float64Array(BINS);
    const sumA = new Float64Array(BINS);
    const sumB = new Float64Array(BINS);
    const sumC = new Float64Array(BINS);
    let pixels = 0;
    let vivid = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 200) continue;
      pixels++;
      const [L, a, b] = labOf(data[i], data[i + 1], data[i + 2]);
      const c = Math.hypot(a, b);
      if (c < 0.02 || L < 0.15 || L > 0.96) continue;
      vivid++;
      const w = c * c * (1.2 - Math.abs(L - 0.6));
      const bin = Math.floor((Math.atan2(b, a) / (2 * Math.PI) + 1) * BINS) % BINS;
      weight[bin] += w;
      sumA[bin] += a * w;
      sumB[bin] += b * w;
      sumC[bin] += c * w;
    }
    if (!pixels) return null;
    if (vivid / pixels < 0.01) return { grey: true };
    // The strongest run of three neighbouring bins: one hue split across a bin edge still wins
    let best = 0;
    let bestWeight = -1;
    for (let i = 0; i < BINS; i++) {
      const w = weight[(i + BINS - 1) % BINS] + weight[i] + weight[(i + 1) % BINS];
      if (w > bestWeight) {
        bestWeight = w;
        best = i;
      }
    }
    let a = 0;
    let b = 0;
    let c = 0;
    for (const i of [best + BINS - 1, best, best + 1]) {
      a += sumA[i % BINS];
      b += sumB[i % BINS];
      c += sumC[i % BINS];
    }
    return { hue: Math.atan2(b, a), chroma: c / bestWeight };
  }

  // --- The window's palette ---
  const optionsKey = () => document.getElementById('se-options')?.textContent || '';

  function rgbOf(value) {
    const text = value.trim();
    let m = text.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    if (m) return m.slice(1).map((h) => parseInt(h, 16));
    m = text.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
    if (m) return m.slice(1).map((h) => parseInt(h + h, 16));
    m = text.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*1\s*)?\)$/i);
    return m ? m.slice(1).map(Number) : null;
  }

  let base = null; // the palette's surfaces ([token, turn, lab]), read with this part's rule out
  let baseKey = null; // the se-options they were read under: a new palette reads them again
  let shownCSS = ''; // the rule shown ('' for the palette's own)
  let alive = true;
  let dwell = 0;
  const reading = new Map(); // appid → the art address being read
  const failed = new Set(); // art that couldn't be read once loaded: not tried again this session
  const missed = new Set(); // games none of whose addresses could be read ahead: read only once drawn
  const waiting = new WeakSet(); // hero images a load is awaited on

  // appid → { source, colour } (colour: { hue, chroma } or { grey }), kept across restarts, oldest first
  const known = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (Array.isArray(saved)) {
      for (const [appid, source, hue, chroma] of saved) {
        if (typeof appid !== 'number' || typeof source !== 'string') continue;
        known.set(appid, { source, colour: typeof hue === 'number' ? { hue, chroma } : { grey: true } });
      }
    }
  } catch { /* storage refused or unreadable: colours are read again */ }

  function remember(appid, source, colour) {
    known.delete(appid);
    known.set(appid, { source, colour });
    while (known.size > STORE_MAX) known.delete(known.keys().next().value);
    const list = [...known].map(([id, { source: art, colour: c }]) =>
      (c.grey ? [id, art] : [id, art, +c.hue.toFixed(3), +c.chroma.toFixed(3)]));
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(list));
    } catch { /* storage refused: kept for this session only */ }
  }

  const styleEl = () => document.getElementById(STYLE_ID);

  // An art address in one form: SE.heroURLs gives some relative, a drawn image's are absolute
  const absolute = (url) => {
    try {
      return new URL(url, location.href).href;
    } catch {
      return url; /* not a URL: kept as given */
    }
  };

  function readBase() {
    const rootStyle = getComputedStyle(document.documentElement);
    const surfaces = [];
    for (const [name, turn] of SURFACES) {
      const rgb = rgbOf(rootStyle.getPropertyValue(name));
      if (rgb) surfaces.push([name, turn, labOf(...rgb)]);
    }
    return surfaces;
  }

  // The palette's tokens in a game's colour, [name, value]
  function tokensOf({ hue, chroma }) {
    const key = optionsKey();
    if (!base || key !== baseKey) {
      // Read with this part's rule out, then put back as it was
      const style = styleEl();
      if (style) style.disabled = true;
      base = readBase();
      baseKey = key;
      if (style) style.disabled = false;
    }
    const accent = hexOf(ACCENT_L, Math.min(0.16, Math.max(0.09, chroma * 1.2)), hue);
    const tokens = [['--se-color-accent', accent], ['--se-on-accent', 'var(--se-bg-ink)']];
    for (const [name, turn, [L, a, b]] of base) {
      // Most of the palette's own cast goes; the game's hue comes in at the surface's turn
      const ta = a * 0.4 + Math.cos(hue) * turn;
      const tb = b * 0.4 + Math.sin(hue) * turn;
      const tinted = hexOf(L, Math.hypot(ta, tb), Math.atan2(tb, ta));
      if (tinted) tokens.push([name, tinted]);
    }
    return tokens;
  }

  const coloursOn = () => SE.settings?.get('game-colour') !== 'off';
  const ACCENT_TOKENS = 2; // tokensOf's first two: the accent and the text on it
  const cssOf = (colour) =>
    `:root:root:root{${tokensOf(colour).slice(0, coloursOn() ? undefined : ACCENT_TOKENS).map((pair) => pair.join(':')).join(';')}}`;

  /*
   * A game's tokens for a box of its own rather than the window (Home's stage and board,
   * client/home/stage/stage-colour.js): null for the palette's own (Game colours off, grey art,
   * or not read yet: read now, onRead once it is)
   */
  function colourTokens(appid, onRead) {
    if (!alive || !coloursOn()) return null;
    const entry = known.get(appid);
    if (entry) return entry.colour.grey ? null : tokensOf(entry.colour);
    readAhead(appid).then(() => {
      if (alive && known.has(appid)) onRead();
    });
    return null;
  }

  /*
   * The rail's buttons ease their colours (nav-rail.css), on the main thread: with the palette
   * swapped they eased late, after Steam's build, apart from the rest of the window (seen in
   * Steam). For the frame the swap is styled in, they take the new colours at once.
   */
  const STILL_ID = 'se-game-colour-still';
  let stillFrame = 0;

  function holdStill() {
    if (!document.getElementById(STILL_ID)) {
      const still = document.createElement('style');
      still.id = STILL_ID;
      // !important: the rail's own rule is html body… :not(#se-none) (nav-rail.css)
      still.textContent = `.${C.SuperNavBar} .${C.SuperNav_MenuButton}{transition:none!important}`;
      document.head.append(still);
    }
    cancelAnimationFrame(stillFrame);
    stillFrame = requestAnimationFrame(() => {
      stillFrame = requestAnimationFrame(() => {
        stillFrame = 0;
        document.getElementById(STILL_ID)?.remove();
      });
    });
  }

  function swapStyle(css) {
    let style = styleEl();
    if ((style?.textContent || '') === css) return;
    holdStill();
    if (!css) return void style?.remove();
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.append(style);
    }
    style.textContent = css;
  }

  // The window's colours as `css` ('' for the palette's), at once. The tokens never animate
  // themselves: that would restyle the whole window every frame
  function show(css) {
    if (css === shownCSS) return;
    shownCSS = css;
    swapStyle(css);
  }

  const showColour = (colour) => show(colour.grey ? '' : cssOf(colour));

  const onHeroSettled = () => {
    if (alive) schedule();
  };

  // Reads a game's art (`img`: its hero, or a blank stand-in for art not drawn) and keeps its colour
  function read(appid, source, img) {
    reading.set(appid, source);
    const loaded = img.complete && img.naturalWidth > 0;
    readArt(img, source, SAMPLE, measureColour).then((colour) => {
      if (reading.get(appid) === source) reading.delete(appid);
      if (!alive) return;
      if (colour) {
        remember(appid, source, colour);
        schedule();
      } else if (loaded) {
        // A read from the drawn art failed: not tried again this session
        failed.add(source);
      }
    });
  }

  /*
   * A game not read yet, from Steam's hero addresses in its page's order. Before Steam has a
   * game's details its first address can be a bare name that 404s (core/runtime-art.js): the
   * next copy (the local one, the CDN's) is tried in turn.
   */
  const detailWaits = new Set(); // readAhead's waits for a game's details, cancelled by stop()
  async function readAhead(appid) {
    if (!appid || known.has(appid) || reading.has(appid) || missed.has(appid)) return;
    reading.set(appid, '');
    // Once Steam has the game's details (3 s at most): before, its first addresses are the bare
    // names, which can be a past season's art; the hero drawn then read again, its colours snapped
    // in over the window seconds after the page showed (seen in Steam)
    await new Promise((resolve) => {
      let settled = false;
      const wait = SE.withArtDetails(appid, () => {
        settled = true;
        detailWaits.delete(wait);
        resolve();
      });
      if (!settled) detailWaits.add(wait);
    });
    if (!alive || reading.get(appid) !== '') return;
    for (const source of ns.heroArt(appid).map(absolute)) {
      if (failed.has(source)) continue;
      const colour = await readArt(new Image(), source, SAMPLE, measureColour);
      if (!alive || reading.get(appid) !== '') return;
      if (!colour) continue;
      reading.delete(appid);
      remember(appid, source, colour);
      schedule();
      return;
    }
    reading.delete(appid);
    missed.add(appid);
  }

  /*
   * A pass step, and Steam's route changing: the colours of the routed game, the palette's off
   * a game page. The route names the game the moment Steam navigates, before its page is built
   * (it unmounts the old page first: read from the page, every switch went to the palette and back).
   */
  function placeGameColour() {
    const appid = coloursOn() || backdropOn() ? routeApp() : 0;
    if (!appid) return void show('');
    const entry = known.get(appid);
    // Known: shown now. Art other than what was read (a custom hero, another copy) is read again
    // below, these colours shown meanwhile; unknown, the last colours stay until it's read
    if (entry) showColour(entry.colour);
    // The newest header last: while Steam swaps pages, the leaving one is still before it
    const headers = document.querySelectorAll(HEADER);
    const header = headers[headers.length - 1];
    // Asked each pass, as logo-free.js does: Steam may draw the next game into the same header
    const img = header && SE.appOf(header)?.appid === appid ? header.querySelector(HERO) : null;
    const source = img ? absolute(srcOf(img)) : '';
    if (!source) return void readAhead(appid);
    if (img.complete && !img.naturalWidth) {
      if (!entry) show('');
      return;
    }
    if (entry?.source === source || failed.has(source) || reading.get(appid) === source) return;
    // Read at once from its address; a read that failed before the art was in is tried once
    // more when it is (the load event's pass)
    if (img.complete || !waiting.has(img)) read(appid, source, img);
    if (!img.complete && !waiting.has(img)) {
      waiting.add(img);
      img.addEventListener('load', onHeroSettled, { once: true });
      img.addEventListener('error', onHeroSettled, { once: true });
    }
  }

  // Steam's route changing: the step at once, not at the next page pass (main.js skips passes
  // while no game page is drawn, which is most of a switch)
  const unlisten = SE.run(() => SE.mainWindow().m_history.listen(() => {
    if (alive) placeGameColour();
  }));

  /*
   * The game a list row or cover was drawn for: a cover's props hold the app; a game list row's
   * wrapper only its `appid` (sp.js, the row's onClick holder), which appOf doesn't take.
   */
  const gameOf = (el) =>
    SE.appOf(el)?.appid || SE.fromProps(el, 8, (props) => (Number.isInteger(props.appid) && props.appid > 0 ? props.appid : null)) || 0;

  // The pointer resting on a game: its colours read ahead of the click
  function onOver(event) {
    clearTimeout(dwell);
    const game = event.target.closest?.(GAME);
    if (!game || !(coloursOn() || backdropOn())) return;
    dwell = setTimeout(() => {
      if (alive && game.isConnected) readAhead(gameOf(game));
    }, DWELL);
  }
  document.addEventListener('pointerover', onOver, { capture: true, passive: true });

  live.gameColour = {
    stop() {
      alive = false;
      for (const wait of detailWaits) wait.cancel();
      detailWaits.clear();
      clearTimeout(dwell);
      document.removeEventListener('pointerover', onOver, { capture: true });
      if (typeof unlisten === 'function') unlisten();
      show('');
      cancelAnimationFrame(stillFrame);
      document.getElementById(STILL_ID)?.remove();
    },
  };

  Object.assign(ns, { colourTokens, placeGameColour });
})(window.__se);

