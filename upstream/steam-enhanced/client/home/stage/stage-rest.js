/*
 * Home at rest (the Rest setting, off by default): with nothing
 * touched for 30 seconds to 5 minutes, everything but the game's logo fades out, the logo glides into the
 * lower left corner and the art shows in its own light. The games keep switching, slower
 * (REST_SECONDS, stage.js restartCycle), unless Auto-switch is off. Any pointer move, key, scroll
 * or press wakes it; a press or key that does only wakes it, so nothing hidden is pressed by
 * accident. Never while a game runs, a menu is open or Home is out of sight.
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { live } = ns;

  const REST_SECONDS = 30;
  // Blocked (a game running, a menu open): looked at again this often; at rest, so is whether it still may
  const AGAIN_MS = 5000;
  const EDGE = 24; // the logo's room under it at rest (--se-space-5, as the stage's sides)
  const EVENTS = ['pointermove', 'pointerdown', 'wheel', 'keydown'];

  let delay = 0; // ms untouched before resting, 0 while off
  let touched = 0;
  let timer = 0;
  let resting = false;
  let pointer = ''; // where it last was: Chromium also fires a move when the page moves under it
  let swallow = false;


  function mayRest() {
    return (
      document.visibilityState === 'visible' &&
      !live.scope?.hasAttribute('data-se-hs-event') &&
      !document.querySelector('.se-placed, .se-menu') &&
      !SE.run(() => SE.global('SteamUIStore').RunningApps.length) &&
      SE.visible(live.stage)
    );
  }

  // The logo's way down to the corner. offsetTop, not its rect: a transform it already has doesn't count
  function placeLogo() {
    const title = live.stage?.querySelector('.se-hs-title');
    const art = live.stage?.querySelector('.se-hs-art');
    if (!resting || !title || !art) return;
    const down = SE.still() ? 0 : Math.max(0, art.offsetHeight - EDGE - (title.offsetTop + title.offsetHeight));
    SE.cssVar(live.stage, '--se-hs-rest-y', `${down}px`);
  }

  /*
   * The art, sized for the room over the panels, as large as with none under it (stage-hero.css's
   * .se-hs-hero: 3.1 times the stage's height, 140% of its width at most, 190% without panels; 240% in
   * a portrait window): grown by a transform, not laid out again.
   */
  function placeArt() {
    const art = live.stage?.querySelector('.se-hs-art');
    if (!resting || !art) return;
    const { offsetWidth: w, offsetHeight: view } = art;
    const portrait = innerHeight > innerWidth;
    const heroW = (h, most) => Math.max(w, Math.min(h * 3.1, w * most));
    const now = heroW(live.stage.offsetHeight, portrait ? 2.4 : ns.boardLine() ? 1.9 : 1.4);
    const full = heroW(view, portrait ? 2.4 : 1.9);
    SE.cssVar(live.stage, '--se-hs-rest-scale', now > 0 ? Math.max(1, full / now).toFixed(3) : null);
  }

  // On the stage and the board, never Home's root (its rules would restyle all of Steam's Home); but
  // the pointer's hiding: over the board, which takes no pointer at rest, the root is what's under it
  function setResting(on) {
    if (resting === on) return;
    resting = on;
    for (const el of [live.stage, live.stage?.parentElement?.querySelector(':scope > .se-hs-board')]) {
      SE.attr(el, 'data-se-hs-rest', on ? '' : null);
    }
    if (live.scope) live.scope.style.cursor = on ? 'none' : '';
    if (on) {
      ns.dropHoverCards?.(); // a pointer left on a panel holds its card open
      placeLogo();
      placeArt();
    }
    if (!live.stage?.isConnected || !live.apps.length) return;
    // Its own beat; awake, the timer under the thumbnail starts over with it
    if (!on) ns.select(live.selected);
    ns.restartCycle();
  }

  /** The game on show changed (stage.js select): its logo can stand at another height. */
  function paintRest() {
    if (resting && live.stage) SE.afterLayout(live.stage, placeLogo);
  }

  function arm(ms) {
    clearTimeout(timer);
    timer = delay ? setTimeout(() => SE.settled(check), ms) : 0;
  }

  // One timer, not one per pointer move: when it's due it looks at how long ago the last touch was
  function check() {
    if (!delay || !live.stage?.isConnected) return;
    const left = delay - (performance.now() - touched);
    if (!resting && left > 0) {
      arm(left);
      return;
    }
    setResting(mayRest());
    arm(AGAIN_MS);
  }

  function onTouch(event) {
    if (event.type === 'pointermove') {
      const at = `${event.screenX},${event.screenY}`;
      if (at === pointer) return;
      pointer = at;
    }
    // A press that made no click (a right one) leaves nothing to swallow
    if (event.type === 'pointerdown') swallow = false;
    touched = performance.now();
    if (!resting) return;
    const pressed = event.type === 'pointerdown' || event.type === 'keydown';
    // On the board a key alone: it takes no pointer at rest, but what has the focus there would be pressed
    const on = live.stage?.contains(event.target) || event.target.closest?.('.se-hs-board');
    if (pressed && on) {
      event.preventDefault();
      event.stopImmediatePropagation();
      swallow = event.type === 'pointerdown';
    }
    setResting(false);
    arm(delay);
  }

  // The click of a press that woke it
  function onClick(event) {
    if (!swallow) return;
    swallow = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  const onResize = () => setResting(false);

  /** Each pass with Home on show: listening while the setting is on. */
  function startRest() {
    const next = (Number(SE.settings?.get('stage-rest')) || 0) * 60000;
    if (next === delay) return;
    stopRest();
    if (!next) return;
    delay = next;
    touched = performance.now();
    for (const type of EVENTS) addEventListener(type, onTouch, { capture: true, passive: type === 'pointermove' || type === 'wheel' });
    addEventListener('click', onClick, true);
    addEventListener('resize', onResize);
    arm(delay);
  }

  /** teardown(): Home gone. */
  function stopRest() {
    clearTimeout(timer);
    timer = 0;
    delay = 0;
    swallow = false;
    for (const type of EVENTS) removeEventListener(type, onTouch, true);
    removeEventListener('click', onClick, true);
    removeEventListener('resize', onResize);
    setResting(false);
  }

  Object.assign(ns, { paintRest, restSeconds: () => (resting ? REST_SECONDS : 0), startRest, stopRest });
})(window.__se);
