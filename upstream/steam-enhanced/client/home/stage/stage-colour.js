/*
 * Game colours on Home (Appearance › Game colours): the stage and the board in the featured game's
 * colours, the game page's own (client/game-page/game-colour.js colourTokens). Set on those two
 * boxes alone, never on the window: the stage changes game every few seconds, and a palette swap
 * restyles everything it's set over (KNOWN-AND-LEFT.md, Game colours' switch cost).
 *
 * Eased from one game's colours to the next, as the art crossfades: each eased token points at a
 * registered colour of its own (--se-hs-tint-*, stage-hero.css @property) that the stage
 * transitions (the board takes them at once: easing restyled all its panels every frame). A game without colours of its own eases back to the palette's. The first paint on a
 * box is at once ([data-se-tinted] comes a frame later): from nothing, it would fade in from
 * transparent.
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { live } = ns;

  /*
   * Tokens core/tokens.css derives on :root, where they keep the palette's accent: the ones Home's
   * stylesheets read, derived again here (the same formulas as there)
   */
  const DERIVED = [
    ['--se-accent', 'var(--se-color-accent)'],
    ['--se-accent-strong', 'color-mix(in srgb, var(--se-accent) 55%, transparent)'],
    ['--se-eyebrow-color', 'var(--se-accent)'],
    ['--se-focus-outline', '2px solid var(--se-accent)'],
    ['--se-install', 'color-mix(in srgb, var(--se-accent) 62%, var(--se-bg-ink))'],
    ['--se-install-fill', 'linear-gradient(180deg, color-mix(in srgb, var(--se-install) 72%, var(--se-accent) 28%), var(--se-install))'],
  ];

  // The tokens eased (game-colour.js tokensOf's colours), each through its registered tint
  const EASED = ['--se-color-accent', '--se-bg', '--se-sidebar', '--se-surface', '--se-surface-2', '--se-hover', '--se-selected', '--se-field'];
  const tintOf = (name) => `--se-hs-tint-${name.slice('--se-'.length)}`;
  const TINTED = 'data-se-tinted';

  const set = new Map(); // box → the token names set on it
  let palette = null; // { key, values }: the palette's own eased colours, read under its options
  let tinting = 0; // the frame the boxes take their transitions in
  let primed = null; // the first paint's wait (SE.afterLayout)

  function paintBox(box, tokens) {
    const names = new Set(tokens.map(([name]) => name));
    for (const name of set.get(box) || []) {
      if (!names.has(name)) SE.cssVar(box, name, null);
    }
    for (const [name, value] of tokens) SE.cssVar(box, name, value);
    set.set(box, names);
    if (!tokens.length) SE.attr(box, TINTED, null);
  }

  // The palette's colours to ease back to: read from the window's root (Home has no game's palette)
  function paletteColours() {
    const key = document.getElementById('se-options')?.textContent || '';
    if (palette?.key !== key) {
      const root = getComputedStyle(document.documentElement);
      palette = { key, values: EASED.map((name) => [name, root.getPropertyValue(name).trim()]).filter(([, value]) => value) };
    }
    return palette.values;
  }

  // A game's tokens as set on the boxes: each eased one through its tint
  function easedTokens(own) {
    const colours = new Map(own || paletteColours());
    const tokens = (own || []).filter(([name]) => !EASED.includes(name));
    for (const name of EASED) {
      if (!colours.has(name)) continue;
      tokens.push([tintOf(name), colours.get(name)], [name, `var(${tintOf(name)})`]);
    }
    return [...tokens, ...DERIVED];
  }

  /** The game on show's colours, or the palette's; the next game's read ahead. */
  function paintColour() {
    if (!live.stage || !live.apps.length) return;
    const colours = window.__seGamePageParts?.colourTokens;
    if (!colours) return;
    // The first call reads the palette's surfaces (a computed style): once Steam has laid Home out
    if (!primed) {
      primed = SE.afterLayout(document.documentElement, () => {
        primed.ready = true;
        paintColour();
      });
    }
    if (!primed.ready) return;
    const own = colours(live.apps[live.selected]?.appid, paintColour);
    const next = live.apps[(live.selected + 1) % live.apps.length];
    colours(next.appid, () => { /* kept for its turn */ });
    const boxes = boxesOf();
    for (const box of [...set.keys()]) {
      if (!boxes.includes(box)) set.delete(box);
    }
    // Nothing eased yet and none of the game's own: the window's palette, nothing set
    const tokens = own || boxes.some((box) => set.get(box)?.size) ? easedTokens(own) : [];
    for (const box of boxes) paintBox(box, tokens);
    // The stage's first colours at once, its next ones eased; the board's always at once (stage-hero.css)
    const still = boxes.filter((box) => box === live.stage && set.get(box)?.size && !box.hasAttribute(TINTED));
    if (!still.length) return;
    cancelAnimationFrame(tinting);
    tinting = requestAnimationFrame(() => {
      for (const box of still) if (set.get(box)?.size) SE.attr(box, TINTED, '');
    });
  }

  const boxesOf = () => [live.stage, live.stage?.parentElement?.querySelector(':scope > .se-hs-board')].filter(Boolean);

  /** destroy(): the palette's colours back on both boxes. */
  function stopColour() {
    primed?.cancel();
    primed = null;
    cancelAnimationFrame(tinting);
    for (const box of set.keys()) paintBox(box, []);
    set.clear();
  }

  Object.assign(ns, { paintColour, stopColour });
})(window.__se);
