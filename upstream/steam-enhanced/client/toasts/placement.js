/*
 * Toasts: where the toast window goes, wrapping Steam's moves and sizes.
 *
 * Part of client/toasts/ (see context.js).
 */
((SE) => {
  const ns = window.__seToastsParts;
  if (!ns) return;
  const { mark, run, unmark } = SE;
  const { BOX, GLASS, IN_GAME, LINUX, SNUG, SURFACE, ZOOM, isStage, note } = ns;
  // The room around the tray for its shadow; none on Linux, where it would draw black, nor
  // blurred, where it would blur too (context.js)
  const PAD = SNUG ? { x: 0, top: 0, bottom: 0 } : { x: BOX.padX, top: BOX.padTop, bottom: BOX.padBottom };
  const { live } = ns;
  // Blurred, the window opens at the card's own height (card.css .se-tst-stage), no strip yet
  if (GLASS) live.trayH = Math.ceil(124 * ZOOM);

  /* ---------- Placement ---------- */

  /*
   * Steam sizes and places the toast window itself (its corner). The window is moved to the
   * bottom centre of the work area and sized to the tray plus its shadow. The standard
   * window API is tried first, then SteamClient.Window; whichever lands is remembered.
   * If Steam already gives the window the whole work area, the tray is placed by CSS alone.
   */
  /*
   * Ways to move the window, tried in turn until one lands (then remembered).
   * Steam's MoveTo applies the display scale itself (asked for x, it lands at x × 1.5 on a
   * 150% display), and that isn't documented: the first move is measured, and the ratio it
   * shows is divided out from then on. Resizing uses the standard API, which Steam allows.
   */
  const scWindow = () => window.SteamClient?.Window;
  const sane = (r) => Number.isFinite(r) && r > 0.2 && r < 5;

  // The ratio is the same for every toast window, so it's kept in Steam's shared context
  // (this window's opener) once measured; later toasts land in one move.
  const shared = () => run(() => window.opener) || window;

  // Measured with the display's dpi and a strict x/y check; the key's version keeps values
  // measured any other way from being read.
  const MOVE_RATIO = `__seToastMoveRatio.v3:${SURFACE}`;
  const getRatio = () => run(() => shared()[MOVE_RATIO]) || null;
  const setRatio = (r) => run(() => { shared()[MOVE_RATIO] = r; });
  // Steam passes the display's scale with every move; the theme's own moves do the same.
  const DPI = () => window.devicePixelRatio || 1;

  // Steam moves the window a moment after MoveTo returns: wait until it really has moved
  // (Steam's own small corner adjustments don't count).
  const MOVED = 40;
  const movedFrom = (from) => Math.abs(window.screenX - from.x) > MOVED || Math.abs(window.screenY - from.y) > MOVED;
  async function settle(from, t, ms = 1200) {
    for (const end = Date.now() + ms; Date.now() < end; ) {
      await sleep(50);
      if (landed(t) || movedFrom(from)) {
        await sleep(80); // let it finish
        return;
      }
    }
  }

  // A new toast window opens mid-screen and Steam then moves it to its corner: wait for that
  // to finish (position unchanged for a few checks), so Steam doesn't undo our move.
  async function steamPlaced(ms = 1500) {
    let last = { x: window.screenX, y: window.screenY };
    let still = 0;
    for (const end = Date.now() + ms; Date.now() < end && still < 4; ) {
      await sleep(60);
      const now = { x: window.screenX, y: window.screenY };
      still = now.x === last.x && now.y === last.y ? still + 1 : 0;
      last = now;
    }
  }

  const MOVERS = [
    // Through Steam's own moves (see holdSpot); skipped while MoveTo isn't wrapped.
    { name: "Steam's moves", steam: true, hold: true, move: (t) => spotMove(t) },
    {
      name: 'SteamClient MoveTo',
      steam: true,
      async move(t) {
        const W = scWindow();
        const known = getRatio();
        const from = { x: window.screenX, y: window.screenY };
        if (known) {
          W.MoveTo(Math.round(t.x / known.x), Math.round(t.y / known.y), DPI());
          return settle(from, t);
        }
        W.MoveTo(t.x, t.y, DPI());
        await settle(from, t);
        if (landed(t)) {
          setRatio({ x: 1, y: 1 });
          return undefined;
        }
        if (!movedFrom(from)) return undefined; // didn't move
        const r = { x: window.screenX / t.x, y: window.screenY / t.y };
        if (!sane(r.x) || !sane(r.y)) return undefined;
        const again = { x: window.screenX, y: window.screenY };
        W.MoveTo(Math.round(t.x / r.x), Math.round(t.y / r.y), DPI());
        await settle(again, t);
        if (landed(t)) setRatio(r);
        return undefined;
      },
    },
    {
      name: 'window.moveTo',
      move(t) {
        const from = { x: window.screenX, y: window.screenY };
        window.moveTo(t.x, t.y);
        return settle(from, t, 600);
      },
    },
  ];

  let placeWarned = false;

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  async function applyMove(i, t) {
    await Promise.resolve(run(() => MOVERS[i].move(t))).catch(() => {});
  }

  /*
   * Steam sizes its toast window to its own toast and undoes a standard resize. Its ResizeTo
   * holds, but applies the display scale itself (asked for 544 it gives 816 at 150%): the first
   * resize is measured and that ratio divided out, as for MoveTo, and shared with later toasts.
   */
  const sized = (t) => Math.abs(window.innerWidth - t.w) <= 4 && Math.abs(window.innerHeight - t.h) <= 4;
  const SIZE_RATIO = `__seToastSizeRatio:${SURFACE}`;
  const getSizeRatio = () => run(() => shared()[SIZE_RATIO]) || null;
  const setSizeRatio = (r) => run(() => { shared()[SIZE_RATIO] = r; });
  async function resized(from, t, ms = 900) {
    for (const end = Date.now() + ms; Date.now() < end; ) {
      await sleep(50);
      if (sized(t) || Math.abs(window.innerWidth - from.w) > 4 || Math.abs(window.innerHeight - from.h) > 4) {
        await sleep(60);
        return;
      }
    }
  }
  const SIZERS = [
    {
      name: 'SteamClient ResizeTo',
      steam: true,
      async size(t) {
        const W = scWindow();
        const known = getSizeRatio();
        const from = { w: window.innerWidth, h: window.innerHeight };
        if (known) {
          W.ResizeTo(Math.round(t.w / known.x), Math.round(t.h / known.y), false);
          return resized(from, t);
        }
        W.ResizeTo(t.w, t.h, false);
        await resized(from, t);
        if (sized(t)) {
          setSizeRatio({ x: 1, y: 1 });
          return undefined;
        }
        const r = { x: window.innerWidth / t.w, y: window.innerHeight / t.h };
        if (!sane(r.x) || !sane(r.y) || (Math.abs(r.x - 1) < 0.02 && Math.abs(r.y - 1) < 0.02)) return undefined;
        const again = { w: window.innerWidth, h: window.innerHeight };
        W.ResizeTo(Math.round(t.w / r.x), Math.round(t.h / r.y), false);
        await resized(again, t);
        if (sized(t)) setSizeRatio(r);
        return undefined;
      },
    },
    {
      name: 'window.resizeTo',
      size(t) {
        const from = { w: window.innerWidth, h: window.innerHeight };
        window.resizeTo(t.w, t.h);
        return resized(from, t, 600);
      },
    },
  ];

  const sizeAttempts = [];
  async function ensureSize(t) {
    if (sized(t)) return true;
    const order = live.sizer >= 0 ? [live.sizer] : SIZERS.map((_, i) => i);
    for (const i of order) {
      if (SIZERS[i].steam && typeof scWindow()?.ResizeTo !== 'function') continue;
      await Promise.resolve(run(() => SIZERS[i].size(t))).catch(() => {});
      sizeAttempts.push({ sizer: SIZERS[i].name, w: window.innerWidth, h: window.innerHeight });
      if (sized(t)) {
        live.sizer = i;
        note(`sized ${window.innerWidth}×${window.innerHeight} by ${SIZERS[i].name}`);
        return true;
      }
    }
    // The tray then scales down to the window (fit()): a stage drawn small
    note(`couldn't size: window ${window.innerWidth}×${window.innerHeight}, wanted ${t.w}×${t.h}, tried ${sizeAttempts.map((a) => `${a.sizer} → ${a.w}×${a.h}`).join(', ') || 'nothing'}`);
    return false;
  }

  /*
   * The screen to place on. A new overlay toast window reads a 1×1 screen until the overlay
   * sizes it, often after Steam's slide-in moves (the only moves the overlay takes) are over;
   * the game's overlay window (SP Overlay, same overlay) is sized from the start, so its screen
   * stands in. In game the whole screen is usable (no taskbar).
   */
  const OVERLAY_ID = /_uid(\d+)$/.exec(window.name || '')?.[1] || '';
  function overlayScreen() {
    for (const win of SE.owners()) {
      const list = run(() => win.SteamUIStore?.WindowStore?.OverlayWindows);
      if (!Array.isArray(list)) continue;
      const mine = list.filter(inst => !OVERLAY_ID || String(run(() => inst.params.browserInfo.m_unPID)) === OVERLAY_ID);
      for (const inst of [...mine, ...list]) {
        const s = run(() => inst.BrowserWindow.screen);
        if (s?.width > 200) return s;
      }
    }
    return null;
  }
  // On Linux (XWayland) a new window reads the screen at 0,0, the leftmost, not its own: a desktop
  // toast takes the main window's (issue #75)
  const mainScreen = () => {
    const s = LINUX && !IN_GAME ? run(() => SE.mainWindow()?.BrowserWindow?.screen) : null;
    return s?.width > 200 ? s : null;
  };
  const placeScreen = () => mainScreen() || (window.screen.width > 200 ? window.screen : (IN_GAME && overlayScreen()) || window.screen);
  const placeable = () => placeScreen().width > 200;

  // trayH: the tray's height now when SNUG (followTray, kept in live.trayH so every re-placing,
  // restack()'s too, keeps it), else its tallest (with the queue strip)
  function wanted(trayH = (SNUG && live.trayH) || BOX.trayH) {
    const s = placeScreen();
    const w = BOX.trayW + PAD.x * 2;
    const h = PAD.top + trayH + PAD.bottom;
    const left = s.availLeft ?? 0;
    const top = s.availTop ?? 0;
    const where = SE.settings?.get('stage-position');
    // "Stage position: Corner" (client/shared/settings/settings.js): `lift` in from the work area's right
    const x = where === 'corner'
      ? Math.round(left + s.availWidth - BOX.lift + PAD.x - w)
      : Math.round(left + (s.availWidth - w) / 2);
    // "Stage position: Top": `lift` under the work area's top instead
    if (where === 'top') return { x, y: Math.round(top + BOX.lift - PAD.top), w, h };
    // Every toast window goes to the same spot; only the stage draws anything there.
    const bottom = top + s.availHeight - BOX.lift + PAD.bottom;
    return { x, y: Math.round(bottom - h), w, h };
  }

  const fullArea = () => window.innerWidth >= screen.availWidth - 8 && window.innerHeight >= screen.availHeight / 2;
  const landed = (t) => Math.abs(window.screenX - t.x) <= 4 && Math.abs(window.screenY - t.y) <= 4;

  /*
   * Where the tray sits in the window: its own small window → just above the bottom pad;
   * a work-area window → `lift` up. If the window stays smaller than the tray (it couldn't be
   * moved or sized), the tray scales down to fit rather than being cut off.
   */
  function fit() {
    if (!live.dock) return;
    const full = fullArea();
    const bottom = full ? BOX.lift : live.mover >= 0 ? PAD.bottom : 4;
    // SNUG: the tray fills its window, whose height follows it (followTray): only its width counts
    const scale = SNUG
      ? Math.min(1, window.innerWidth / BOX.trayW)
      : Math.min(1, (window.innerWidth - 8) / BOX.trayW, (window.innerHeight - bottom - 4) / BOX.trayH);
    live.dock.style.setProperty('--se-tst-bottom', `${bottom}px`);
    // The tray's right inset at Stage position: Corner (options/toasts/stage-corner.css)
    live.dock.style.setProperty('--se-tst-side', `${full ? BOX.lift : PAD.x}px`);
    live.dock.style.setProperty('--se-tst-scale', String(Math.max(0.5, Math.round(scale * 1000) / 1000)));
    followTray();
  }

  /*
   * SNUG: nothing past the tray may show (Linux: black; blurred: blur), so the window takes the tray's height as it
   * changes (the queue strip comes and goes), its foot kept on the spot. Observed on the dock: as
   * tall as the tray, and never animated (the tray is, as it opens and closes).
   */
  function followTray() {
    if (!SNUG || !live.dock || live.trayFollow) return;
    let last = GLASS ? live.trayH : 0;
    live.trayFollow = new ResizeObserver(([entry]) => {
      const h = Math.ceil(entry.contentRect.height);
      if (!h || Math.abs(h - last) < 2) return;
      if (GLASS && live.mover < 0) return; // never placed: the window is as Steam made it
      last = h;
      live.trayH = h;
      const t = wanted(h);
      live.target = t;
      if (LINUX) {
        moveRaw(t);
        ensureSize(t);
        return;
      }
      // Ours, so no drift to hide the tray for (guardPlace)
      fixing = true;
      applyMove(live.mover, t).then(() => ensureSize(t)).finally(() => { fixing = false; });
    });
    live.trayFollow.observe(live.dock);
  }

  async function place() {
    try {
      await moveWindow();
    } finally {
      fit();
    }
  }

  async function moveWindow() {
    if (live.mover === -2) return;
    if (IN_GAME && live.spotHold) return placeInGame();
    // A new overlay window reads a 1×1 screen until the overlay sizes it.
    for (const end = Date.now() + 2000; Date.now() < end && !(screen.width > 200 && window.outerWidth > 1); ) await sleep(50);
    if (fullArea()) return;
    if (LINUX) return placeUnseen();
    if (!live.steamRect) {
      await steamPlaced();
      live.steamRect = { x: window.screenX, y: window.screenY, w: window.outerWidth, h: window.outerHeight };
    }
    live.target = wanted();
    note(`placing (desktop): Steam put the window at ${live.steamRect.x},${live.steamRect.y} ${live.steamRect.w}×${live.steamRect.h}, spot ${live.target.x},${live.target.y}`);
    if (landed(live.target)) {
      if (live.mover < 0) live.mover = 0;
      note('already on the spot');
      await ensureSize(live.target);
      return;
    }
    const order = live.mover >= 0 ? [live.mover] : MOVERS.map((_, i) => i);
    for (const i of order) {
      if (MOVERS[i].hold && !live.spotHold) continue;
      if (MOVERS[i].steam && typeof scWindow()?.MoveTo !== 'function') continue;
      await applyMove(i, live.target);
      live.attempts.push({ mover: MOVERS[i].name, x: window.screenX, y: window.screenY, ratio: getRatio() });
      if (landed(live.target)) {
        live.mover = i;
        note(`landed at ${window.screenX},${window.screenY} by ${MOVERS[i].name}`);
        // Then the size; a resize can shift the window, so it's put back if it did.
        if (await ensureSize(live.target) && !landed(live.target)) await applyMove(i, live.target);
        return;
      }
    }
    if (live.mover >= 0) return;
    note(`gave up: window at ${window.screenX},${window.screenY}, tried ${live.attempts.map((a) => a.mover).join(', ') || 'nothing'}`);
    live.mover = -2;
    // Couldn't land it: put the window back as Steam had it (size and spot), so it stays on
    // screen in Steam's corner and the tray scales down to fit.
    const sr = getSizeRatio();
    if (sr && typeof scWindow()?.ResizeTo === 'function') {
      run(() => scWindow().ResizeTo(Math.round(live.steamRect.w / sr.x), Math.round(live.steamRect.h / sr.y), false));
    } else {
      run(() => window.resizeTo(live.steamRect.w, live.steamRect.h));
    }
    const r = getRatio();
    if (r && typeof scWindow()?.MoveTo === 'function') {
      run(() => scWindow().MoveTo(Math.round(live.steamRect.x / r.x), Math.round(live.steamRect.y / r.y), DPI()));
    } else {
      run(() => window.moveTo(live.steamRect.x, live.steamRect.y));
    }
    if (!placeWarned) {
      placeWarned = true;
      console.warn('[Steam Enhanced] Toasts: could not move the toast window; showing it where Steam put it.', { want: live.target, attempts: live.attempts });
    }
  }

  /*
   * Linux: the window's place reads 0,0 wherever it is (context.js), so a move can't be checked.
   * Steam's own moves already go to the spot (holdSpot); one more is sent and taken as landed.
   * Its size can be read, so the resize is still checked (ensureSize).
   */
  // One move to t as asked, unscaled: Steam's MoveTo, else the window's own
  function moveRaw(t) {
    const W = scWindow();
    run(() => (typeof W?.MoveTo === 'function' ? W.MoveTo(t.x, t.y, DPI()) : window.moveTo(t.x, t.y)));
  }

  async function placeUnseen() {
    live.target = wanted();
    const t = live.target;
    moveRaw(t);
    await sleep(120);
    live.mover = 0;
    note(`placing (position unreadable): sent to ${t.x},${t.y}, taken as landed`);
    await ensureSize(t);
  }

  /*
   * In game only Steam's own moves count (see holdSpot), so nothing is moved from here: wait for
   * Steam's redirected moves to land the window on the spot, then size it (resizing is taken any
   * time). If they never do (Steam's moves were over before the spot was known, or the overlay
   * ignored them), the window can't host the stage; see noStageFallback().
   */
  async function placeInGame() {
    if (!placeable()) for (const end = Date.now() + 2000; Date.now() < end && !placeable(); ) await sleep(50);
    live.target ||= placeable() ? wanted() : null;
    const s = placeScreen();
    note(`placing: screen ${placeable() ? `${s.width}×${s.height}` : 'unknown'}, window at ${window.screenX},${window.screenY} ${window.outerWidth}×${window.outerHeight}, Steam moves so far ${live.spotHold?.moves ?? 0}`);
    // Steam's slide-in moves land a window within ~300 ms; past this, they won't. On Linux the
    // window's place reads 0,0 (context.js), so a landing can't be seen: a Steam move sent to the
    // spot is taken as landed, as placeUnseen does on the desktop
    const done = () => (LINUX ? live.spotHold?.sent > 0 : landed(live.target));
    if (live.target) for (const end = Date.now() + 1200; Date.now() < end && !done(); ) await sleep(50);
    live.attempts.push({ mover: MOVERS[0].name, x: window.screenX, y: window.screenY, ratio: getRatio() });
    if (!live.target || !done()) {
      note(`gave up: window at ${window.screenX},${window.screenY}, spot ${live.target ? `${live.target.x},${live.target.y}` : 'unknown'}, Steam moves ${live.spotHold?.moves ?? 0}`);
      live.mover = -2;
      return;
    }
    note(`landed at ${window.screenX},${window.screenY} after ${live.spotHold?.moves ?? 0} Steam moves`);
    live.mover = 0;
    await ensureSize(live.target);
  }

  /*
   * Placing through Steam's own moves. Steam moves its toast windows with this window's MoveTo,
   * every frame while one slides in (about 300 ms) and when the stack changes. In game the
   * overlay only takes a move made inside one of those calls; a separate one is ignored. So
   * MoveTo is wrapped and every Steam move is sent to the stage's spot instead, from Steam's very
   * first move: the spot only needs the screen's size. Steam's units are taken as the window's
   * (1:1 on the desktop and in game) until a move lands elsewhere, which corrects the ratio.
   */

  let spotCalibrating = false;
  const MOVES_NOTED = 8; // Steam moves every frame while sliding in: the recorder takes the first few

  function ratioFrom(sx, sy) {
    const rx = sx ? window.screenX / sx : NaN;
    const ry = sy ? window.screenY / sy : NaN;
    if (sane(rx) && sane(ry)) return Math.abs(rx - ry) / ry < 0.02 ? { x: rx, y: ry } : null;
    if (sane(ry) && Math.abs(sx) < 50) return { x: ry, y: ry };
    return null;
  }

  // Wait until the window has moved and then held still (x and y can land in separate steps).
  async function stillAfter(from) {
    for (const end = Date.now() + 600; Date.now() < end; ) {
      await sleep(30);
      if (window.screenX !== from.x || window.screenY !== from.y) break;
    }
    let last = { x: window.screenX, y: window.screenY };
    for (let still = 0, end = Date.now() + 400; still < 3 && Date.now() < end; ) {
      await sleep(30);
      still = window.screenX === last.x && window.screenY === last.y ? still + 1 : 0;
      last = { x: window.screenX, y: window.screenY };
    }
  }

  const toSpot = (r, dpi) => run(() => live.spotHold.native.call(live.spotHold.W, Math.round(live.target.x / r.x), Math.round(live.target.y / r.y), dpi));

  const UNIT = Object.freeze({ x: 1, y: 1 });
  const screenSized = () => screen.width > 200 && window.outerWidth > 1; // overlay windows start 1×1

  // After a redirected move: keep the ratio it shows (1 if it landed on the spot as sent).
  async function checkSpot(sent) {
    spotCalibrating = true;
    try {
      await stillAfter({ x: window.screenX, y: window.screenY });
      if (!live.spotHold || !screenSized()) return;
      const r = landed(live.target) ? UNIT : ratioFrom(sent.x, sent.y);
      if (r) setRatio(r);
    } finally {
      spotCalibrating = false;
    }
  }

  function holdSpot() {
    const W = scWindow();
    if (!W || typeof W.MoveTo !== 'function') return;
    // In game the loader has held Steam's moves since the window opened (client/loader.js
    // moveHold): it hands them over here, so none placed the window before this ran
    const early = run(() => window.__seClient?.moveHold) || null;
    const native = early?.native || W.MoveTo;
    const wrapped = function MoveTo(x, y, dpi, ...rest) {
      live.spotHold.lastDpi = dpi;
      const n = ++live.spotHold.moves;
      const logged = n <= MOVES_NOTED;
      if (live.mover === -2) {
        if (logged) note(`Steam move ${n}: ${x},${y}, passed on (placing gave up)`);
        return native.call(this, x, y, dpi, ...rest);
      }
      if (!live.target && placeable()) live.target = wanted();
      if (!live.target) {
        if (logged) note(`Steam move ${n}: ${x},${y}, passed on (spot unknown: screen not sized)`);
        return native.call(this, x, y, dpi, ...rest);
      }
      const known = getRatio();
      const r = known || UNIT;
      /*
       * Until the window lands, each move a pixel off the last: the overlay places a window itself
       * when Steam shows it (ShowWindow, at Steam's end of slide), and when that comes after a
       * redirected move it keeps drawing the window there while holding the spot as its
       * position, dropping every later move to that same spot. Landed, the moves stay put.
       */
      const nudge = landed(live.target) ? 0 : n % 2;
      const sent = { x: Math.round(live.target.x / r.x) + nudge, y: Math.round(live.target.y / r.y) };
      if (logged) note(`Steam move ${n}: ${x},${y} → spot ${sent.x},${sent.y}`);
      const out = native.call(this, sent.x, sent.y, dpi, ...rest);
      live.spotHold.sent++;
      if (!known && !spotCalibrating) checkSpot(sent);
      return out;
    };
    live.spotHold = { W, native, wrapped, lastDpi: undefined, moves: 0, sent: 0, early };
    if (early) {
      early.take(wrapped);
      note(`holding Steam's moves from the loader (${early.held()} held before; window at ${window.screenX},${window.screenY} ${window.outerWidth}×${window.outerHeight})`);
      return;
    }
    run(() => { W.MoveTo = wrapped; });
    if (W.MoveTo !== wrapped) run(() => Object.defineProperty(W, 'MoveTo', { value: wrapped, configurable: true, writable: true }));
    if (W.MoveTo !== wrapped) live.spotHold = null;
    note(live.spotHold ? `holding Steam's moves (window at ${window.screenX},${window.screenY})` : "couldn't wrap Steam's MoveTo");
  }

  /*
   * The first mover (desktop): Steam's redirected moves have usually placed the window already;
   * otherwise one move to the spot, which the desktop takes (in game only Steam's own count).
   */
  async function spotMove(t) {
    if (!live.spotHold || landed(t)) return;
    for (const end = Date.now() + 600; Date.now() < end && spotCalibrating; ) await sleep(50);
    const from = { x: window.screenX, y: window.screenY };
    toSpot(getRatio() || UNIT, live.spotHold.lastDpi ?? DPI());
    if (!landed(t)) await stillAfter(from);
  }

  /*
   * Steam re-stacks its toast windows whenever one comes or goes, moving the stage back to its
   * corner. Checked every frame while the tray is up (two screenX/Y reads, no layout): the moment the window is off its spot the
   * tray is hidden, the window is moved back, and the tray shows again. If Steam keeps winning
   * (more than FIGHTS_MAX moves in 10 s), the tray shows where Steam put it rather than vanish.
   */
  const FIGHTS_MAX = 10;

  let fixing = false;
  let fights = [];
  // Not on Linux: the window's place can't be read there, so every frame would look like a drift
  const guarding = () => !LINUX && isStage() && !!live.tray?.hasAttribute('data-show') && live.mover >= 0 && !!live.target;
  function guardPlace() {
    if (!fixing && (!landed(live.target) || (live.sizer >= 0 && !sized(live.target)))) {
      const now = Date.now();
      fights = fights.filter(t => now - t < 10000);
      if (fights.length < FIGHTS_MAX) {
        fights.push(now);
        fixing = true;
        mark(live.dock, 'data-placing');
        Promise.resolve(landed(live.target) || applyMove(live.mover, live.target))
          .then(() => ensureSize(live.target))
          .finally(() => {
            fixing = false;
            fit();
            unmark(live.dock, 'data-placing');
          });
      }
    }
  }
  // A frame loop that runs only while guarding() holds; watchPlace() starts it again.
  const guardLoop = () => {
    let frame = 0;
    const tick = () => {
      frame = 0;
      if (!guarding()) return;
      guardPlace();
      frame = requestAnimationFrame(tick);
    };
    return {
      refresh: () => { if (!frame) tick(); },
      disconnect: () => { cancelAnimationFrame(frame); frame = 0; },
    };
  };
  const watchPlace = () => {
    live.placeGuard ||= guardLoop();
    live.placeGuard.refresh();
  };

  function restack() {
    if (!live.tray?.hasAttribute('data-show') || live.mover < 0 || live.replaceTimer) return;
    live.replaceTimer = setTimeout(() => {
      live.replaceTimer = 0;
      live.target = wanted();
      Promise.resolve(landed(live.target) || applyMove(live.mover, live.target))
        .then(() => ensureSize(live.target))
        .then(fit);
      fit();
    }, 60);
  }

  function onWindowResize() {
    fit();
    restack();
  }

  Object.assign(ns, { MOVERS, SIZERS, fit, getRatio, getSizeRatio, holdSpot, onWindowResize, place, shared, sizeAttempts, watchPlace });
})(window.__se);
