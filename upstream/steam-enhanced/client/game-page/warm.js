/*
 * Game page › a game warmed before its page opens. Resting the pointer on a game (a cover, a game
 * list row, a shelf's art), or a keyboard's or controller's focus there, asks Steam for what its
 * page waits on: the details (registering loads them; the hero waits for them), the description
 * and developers. Once per game a session. Its art isn't loaded ahead: a 4K hero decoded for every
 * game rested on spiked the client's CPU, disk and memory.
 */
((SE) => {
  window.__seGameWarm?.destroy();

  const { run } = SE;
  const DWELL_MS = 200; // at rest this long on a game: a press is likely, a pass across a grid isn't

  const warmed = new Set(); // appids
  const waits = new Set(); // details still coming ({ cancel() })
  let target = null;
  let timer = 0;

  // The game an element was drawn for: Steam's (its props) or the theme's (data-appid)
  function appidAt(el) {
    const own = Number(el.closest?.('[data-appid]')?.dataset.appid);
    if (own) return own;
    const app = SE.appOf(el);
    return app && !SE.isShortcut(app) ? app.appid : 0;
  }

  function warm(appid) {
    if (!appid || warmed.has(appid)) return;
    warmed.add(appid);
    const store = run(() => SE.global('appDetailsStore'));
    run(() => store?.GetDescriptions(appid));
    run(() => store?.GetAssociations(appid));
    let wait = null;
    let done = false;
    wait = SE.withArtDetails(appid, () => {
      done = true;
      if (wait) waits.delete(wait);
    });
    if (!done) waits.add(wait);
  }

  function rest() {
    timer = 0;
    if (target?.isConnected) run(() => warm(appidAt(target)));
  }

  function onPoint(event) {
    if (event.target === target) return;
    target = event.target;
    clearTimeout(timer);
    timer = setTimeout(rest, DWELL_MS);
  }

  document.addEventListener('pointerover', onPoint, { capture: true, passive: true });
  document.addEventListener('focusin', onPoint, true);

  window.__seGameWarm = {
    destroy() {
      document.removeEventListener('pointerover', onPoint, { capture: true });
      document.removeEventListener('focusin', onPoint, true);
      clearTimeout(timer);
      for (const wait of waits) wait.cancel();
      waits.clear();
      target = null;
      delete window.__seGameWarm;
    },
  };
})(window.__se);
