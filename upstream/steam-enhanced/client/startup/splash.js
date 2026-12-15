/*
 * Splash, the main window's half (the Startup style of that name; its sign-in half is
 * startup.js). client/loader.js adds this ahead of the runtime, so nothing of SE is here: what it
 * draws was kept by the last run (splash-keep.js). Look: splash.css.
 *
 *   strips   where the sign-in window stood; the middle one widens into Home's stage, the others
 *            slide off to the sides
 *   lines    the Library as a wireframe at its real places, drawn out from the art
 *   words    "Welcome back", the game's logo where Home has it, a bar creeping toward 90%
 *   ready    the loader calls finish() once the Library has settled: the bar fills and turns gold
 *   leave    the words and lines fade off the built window; the art, by then over the stage's own,
 *            settles onto its real place and fades
 *
 * With no game kept (none played yet) it's the lines and "Welcome". Everything moves by transform
 * and opacity, so it stays smooth while the Library builds underneath.
 */
(() => {
  window.__seSplash?.destroy();
  const root = document.documentElement;
  const client = window.__seClient;
  if (root.hasAttribute('data-se-styled')) return;

  const MOVE_MS = 950;
  const LINES_MS = 600; // the lines' start, from the move's
  const WORDS_MS = 1150;
  const SHOWN_MS = 3000; // the least before Ready, so the whole of it is seen
  const CREEP_MS = 3200;
  const FILL_MS = 300;
  const READY_MS = 750;
  const LEAVE_MS = 460;
  const HOME_WAIT_MS = 3000; // finish() to Home's stage being there, at most
  const HIDDEN_MOST_MS = 10000; // a window still hidden by then opens plain later
  const INOUT = 'cubic-bezier(.65,0,.35,1)'; // --se-ease-inout: WAAPI takes no var()
  const OUT = 'cubic-bezier(.2,.8,.2,1)'; // --se-ease
  const FOOT = 60;
  const GAP = 2; // .se-strips' gap

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const home = (() => {
    try {
      return JSON.parse(localStorage.getItem('se-splash-home')) || {};
    } catch {
      return {}; // unreadable: the places below, and no words
    }
  })();
  // Before the theme's words load: the language's words kept from the last run, else none
  const words = { hello: '', back: '', loading: '', ready: '', count: '', ...home.words };
  const strips = client.splashGames();
  const main = strips.findIndex((strip) => strip.main);
  const game = strips[main] || null;
  // The art, ready before the window shows
  const hero = new Image();
  let heroIn = !game;
  if (game) {
    hero.className = 'se-hs-hero';
    hero.alt = '';
    hero.src = game.art;
    hero.decode().catch(() => { /* a picture that won't decode: the lines and words without it */ }).then(() => {
      heroIn = true;
    });
  }

  const make = (className, parent, tag = 'div') => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    parent?.append(node);
    return node;
  };
  const place = (node, [x, y, w, h]) =>
    Object.assign(node.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  // Held still (and redrawn for a window resized meanwhile), every move is at its end at once
  let instant = still;
  const run = (node, frames, duration, delay = 0, easing = 'linear') =>
    node.animate(frames, instant ? { duration: 1, fill: 'both' } : { duration, delay, easing, fill: 'both' });

  const layer = make('se-splash');
  layer.setAttribute('aria-hidden', 'true');
  const ground = make('se-splash-ground', layer);
  root.append(layer); // outside <body>: the loader watches the body to tell when the Library is built

  /*
   * Clocked by frames, not timers: after Reload UI during a voice call the main window drops its
   * timers for its first seconds. A hidden window has no frames, and starts once it's shown.
   */
  const jobs = new Set();
  const later = (ms, fn) => {
    const due = performance.now() + ms;
    const job = { frame: 0 };
    const tick = () => {
      if (performance.now() < due) {
        job.frame = requestAnimationFrame(tick);
        return;
      }
      jobs.delete(job);
      fn();
    };
    job.frame = requestAnimationFrame(tick);
    jobs.add(job);
  };
  // until(test, ms, fn): fn once test() holds, or after ms
  const until = (test, ms, fn) => {
    const most = performance.now() + ms;
    const look = () => (test() || performance.now() > most ? fn() : later(50, look));
    look();
  };

  let shownAt = 0;
  let finished = false;
  let creep = null; // the bar's way to 90%
  let pane = null;
  let target = null;
  let bar = null;
  let block = null;

  /* ---------- The places, from the window they were kept in to this one ---------- */

  const places = () => {
    const sx = innerWidth / (home.w || innerWidth);
    const sy = innerHeight / (home.h || innerHeight);
    const at = (box) => (Array.isArray(box) && box.length === 4 ? [box[0] * sx, box[1] * sy, box[2] * sx, box[3] * sy] : null);
    const [W, H] = [innerWidth, innerHeight];
    const list = at(home.list);
    const dock = at(home.dock);
    const left = list ? list[0] + list[2] : W * 0.18;
    const right = dock ? dock[0] : W * 0.85;
    const top = list?.[1] ?? 40;
    const stage = at(home.stage) || [left, top, right - left, (H - top) * 0.55];
    return {
      stage,
      list: list || (home.w ? null : [52, top, left - 52, H - top]),
      dock: dock || (home.w ? null : [right, top, W - right, H - top]),
      cells: (home.cells || []).map(at).filter(Boolean),
      title: at(home.title) || [stage[0] + 24, stage[1] + stage[3] * 0.4, Math.min(420, stage[2] * 0.5), stage[3] * 0.2],
      art: Math.max(stage[3], (home.art || 0) * sy),
    };
  };

  /* ---------- The strips, and the middle one into the stage ---------- */

  /*
   * The middle strip to the stage's box with nothing scaled but its picture: two boxes of the
   * larger size slide over each other, the first cutting the left and top edges, the second the
   * right and bottom, and what's inside slides back by as much, so the stage's picture stays put
   * as it's uncovered.
   */
  const openStage = (from, to, stageHeight, art, move) => {
    const size = [Math.max(from[2], to[2]), Math.max(from[3], to[3])];
    const slide = (node, x, y) =>
      move(node, [{ transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0px,0px)' }]);
    pane = make('se-splash-pane', layer);
    pane.style.transformOrigin = `${to[0]}px ${to[1]}px`;
    const first = make('se-splash-cut', pane);
    place(first, [to[0], to[1], ...size]);
    const second = make('se-splash-cut', first);
    place(second, [to[2] - size[0], to[3] - size[1], ...size]);
    const inner = make('se-splash-stage', second);
    place(inner, [size[0] - to[2], size[1] - to[3], to[2], to[3]]);
    slide(first, from[0] - to[0], from[1] - to[1]);
    slide(second, from[2] - to[2], from[3] - to[3]);
    slide(inner, to[0] + to[2] - from[0] - from[2], to[1] + to[3] - from[1] - from[3]);

    // The stage's own art classes (client/home/stage/stage-hero.css), so it hands over unchanged
    inner.style.setProperty('--se-hs-h', `${stageHeight}px`);
    inner.style.setProperty('--se-hs-vh', `${art}px`);
    if (home.heroMax) inner.style.setProperty('--se-hs-hero-max', home.heroMax);
    const frame = make('se-hs-art', inner);
    const picture = make('se-hs-layer', frame);
    picture.dataset.on = '';
    picture.style.setProperty('--se-hs-art', `url("${game.art}")`);
    picture.append(hero);
    move(make('se-hs-grade', frame), [{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }]);
    /*
     * The picture itself: from how the strip has it (as tall as the strip, its part by
     * object-position) to the stage's (its width by CSS, 1.04 grown from the top's middle)
     */
    const [w, h] = [hero.offsetWidth, hero.offsetHeight];
    if (!w || !h) return;
    const scale = Math.max(from[3] / h, from[2] / w);
    const x = from[0] + (from[2] - w * scale) * 0.652 + (w * scale) / 2 - (to[0] + hero.offsetLeft + w / 2);
    move(hero, [
      { transform: `translate(${x}px,${from[1] - to[1]}px) scale(${scale})` },
      { transform: 'translate(0px,0px) scale(1.04)' },
    ]);
  };

  // The sign-in window's place; with none before this one (a Reload UI), or on another screen, the middle
  const stripsPlace = () => {
    const box = client.signinPlace();
    const inside = box.x < innerWidth && box.x + box.w > 0 && box.y < innerHeight && box.y + box.h > 0;
    if (client.madeHidden && inside) return box;
    return { ...box, x: (innerWidth - box.w) / 2, y: (innerHeight - box.h) / 2 };
  };

  const openStrips = (stage, art, hold) => {
    const move = (node, frames) => run(node, frames, MOVE_MS, hold, INOUT);
    // A little past the stage's foot, where its grade has nearly reached the ground: no edge there
    const to = [stage[0], stage[1], stage[2], Math.min(art, stage[3] + FOOT)];
    const box = stripsPlace();
    const each = (box.w - GAP * (strips.length - 1)) / strips.length;
    const from = [box.x + main * (each + GAP), box.y, each, box.h];
    const row = make('se-strips se-splash-strips', layer);
    place(row, [box.x, box.y, box.w, box.h]);
    const off = box.w * 0.3;
    strips.forEach((strip, i) => {
      const node = make('se-strip', row, 'span');
      if (i === main) return; // its room, kept: openStage draws it
      const img = make('', node, 'img');
      img.alt = '';
      img.src = strip.art;
      const x = i < main ? to[0] - from[0] - off : to[0] + to[2] - from[0] - from[2] + off;
      move(node, [{ transform: 'translateX(0px)' }, { transform: `translateX(${x}px)` }]);
      run(node, [{ opacity: 1 }, { opacity: 0 }], MOVE_MS * 0.5, hold + MOVE_MS * 0.1);
    });
    openStage(from, to, stage[3], art, move);
    // The sign-in window's shade, over them all until the strip has opened
    const shade = make('se-splash-shade', layer);
    place(shade, [box.x - 1, box.y - 1, box.w + 2, box.h + 2]); // a pixel over: no bright hairline at its edges
    run(shade, [{ opacity: 1 }, { opacity: 0 }], MOVE_MS * 0.5, hold);
    if (!client.madeHidden) run(layer, [{ opacity: 0 }, { opacity: 1 }], 250);
  };

  /* ---------- The lines ---------- */

  const drawLines = ({ stage, list, dock, cells }, after) => {
    const wire = make('se-splash-wire', layer);
    const [cx, cy] = [stage[0] + stage[2] / 2, stage[1] + stage[3] / 2];
    const far = Math.hypot(innerWidth, innerHeight) / 2;
    // Later the farther from the art
    const turn = (x, y) => after + (Math.hypot(x - cx, y - cy) / far) * 750;
    const line = (x, y, w, h, origin, kind = '') => {
      const node = make('se-splash-line', wire, 'i');
      if (kind) node.dataset.kind = kind;
      place(node, [x, y, w, h]);
      node.style.transformOrigin = origin;
      run(node, [{ transform: w > h ? 'scaleX(0)' : 'scaleY(0)' }, { transform: 'none' }], 500, turn(x + w / 2, y + h / 2), OUT);
    };
    const box = ([x, y, w, h], round = '') => {
      const node = make('se-splash-box', wire, 'i');
      if (round) node.dataset.round = '';
      place(node, [x, y, w, h]);
      run(node, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], 400, turn(x + w / 2, y + h / 2), OUT);
    };
    const THICK = 1.5;
    // The same widths every start, uneven as names are
    const uneven = (i) => 0.42 + ((i * 37) % 29) / 100;

    line(0, stage[1], innerWidth, THICK, `${cx}px 0`);
    if (list) {
      const [x, y, w, h] = list;
      line(x + w, y, THICK, h, 'top');
      if (x > 20) {
        line(x, y, THICK, h, 'top');
        for (let i = 0; i < 5; i++) box([x / 2 - 9, y + 20 + i * 44, 18, 18]);
      }
      if (w > 120) {
        for (let i = 0; y + 34 + i * 32 < innerHeight - 20; i++) line(x + 20, y + 30 + i * 32, (w - 40) * uneven(i), 5, 'left', 'text');
      }
    }
    if (dock) {
      const [x, y, w, h] = dock;
      line(x, y, THICK, h, 'top');
      for (let i = 0; y + 60 + i * 46 < innerHeight - 10; i++) {
        const top = y + 22 + i * 46;
        box([x + 14, top, 28, 28], 'round');
        if (w > 140) line(x + 54, top + 11, (w - 80) * uneven(i + 3), 5, 'left', 'text');
      }
    }
    for (const [x, y, w, h] of cells) {
      line(x, y, w, THICK, 'left');
      line(x, y + h - THICK, w, THICK, 'left');
      line(x, y, THICK, h, 'top');
      line(x + w - THICK, y, THICK, h, 'top');
      if (h < 90) continue;
      line(x + 16, y + 20, Math.min(90, w * 0.4), 5, 'left', 'text');
      const each = (w - 32 - 16) / 3;
      const tall = Math.min(h - 60, each * 1.5);
      if (each > 20) for (let i = 0; i < 3; i++) box([x + 16 + i * (each + 8), y + 42, each, tall]);
    }
  };

  /* ---------- The words ---------- */

  const sayWords = ([x, y, w, h], after) => {
    block = make('se-splash-block', layer);
    place(block, game ? [x, y, w, h] : [x, y + h / 2, w, 0]); // no logo: the bar right under the greeting
    const rise = (node, delay) =>
      run(node, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], 500, after + delay, OUT);
    const hello = make('se-splash-hello', block, 'b');
    hello.textContent = game ? words.back : words.hello;
    rise(hello, 0);
    if (game) {
      const title = make('se-splash-title', block);
      const named = () => {
        title.textContent = game.name || '';
        title.dataset.name = '';
      };
      if (/^data:image\//.test(game.logo || '')) {
        const logo = make('', title, 'img');
        logo.alt = '';
        logo.addEventListener('error', named, { once: true });
        logo.src = game.logo;
      } else named();
      rise(title, 80);
    }
    const meta = make('se-splash-meta', block);
    rise(meta, 160);
    bar = make('', make('se-splash-bar', meta), 'i');
    make('', bar, 'b'); // its gold, over it
    const step = make('se-splash-step', meta);
    make('se-spin-arc', step, 'i');
    make('se-splash-tick', step, 'b');
    make('', step, 'span').textContent = words.loading;
    make('se-splash-count', step, 'em').textContent = words.count;
    creep = creeping(after);
  };
  const creeping = (delay) =>
    run(bar, [{ transform: 'scaleX(.04)' }, { transform: 'scaleX(.9)' }], CREEP_MS, delay, 'cubic-bezier(.2,.6,.3,1)');

  /* ---------- Its steps ---------- */

  const draw = () => {
    const at = places();
    target = at.stage;
    // A beat before anything moves: the window is on screen a little after it's told it's visible
    const hold = game ? (client.madeHidden ? 150 : 400) : 0;
    if (game) openStrips(at.stage, at.art, hold);
    drawLines(at, hold + (game ? LINES_MS : 100));
    sayWords(at.title, hold + (game ? WORDS_MS : 400));
  };

  const begin = () => {
    shownAt = performance.now();
    draw();
  };

  // The window resized while it's up (Steam puts back its last size): drawn again at its new places
  let resizeFrame = 0;
  const onResize = () => {
    if (!creep || resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      const time = creep.currentTime;
      layer.replaceChildren(ground);
      pane = null;
      instant = true;
      draw();
      instant = still;
      creep.cancel();
      creep = creeping(0);
      creep.currentTime = time;
    });
  };
  addEventListener('resize', onResize);

  const stageNow = () => document.querySelector('.se-hs-stage');
  const homeReady = () => {
    if (!home.stage) return true; // Steam's Home, or none kept to wait for
    const stage = stageNow();
    const hero = stage?.querySelector('.se-hs-layer[data-on] .se-hs-hero');
    return Boolean(hero?.complete && stage.offsetWidth);
  };

  const ready = () => {
    removeEventListener('resize', onResize);
    const { progress } = creep.effect.getComputedTiming();
    cancelAnimationFrame(resizeFrame);
    const got = still ? 0.9 : 0.04 + 0.86 * (progress ?? 0);
    creep.cancel();
    run(bar, [{ transform: `scaleX(${got})` }, { transform: 'scaleX(1)' }], FILL_MS, 0, INOUT);
    later(FILL_MS, () => {
      layer.dataset.ready = '';
      block.querySelector('.se-splash-step > span').textContent = words.ready;
      later(READY_MS, leave);
    });
  };

  const leave = () => {
    layer.dataset.leaving = ''; // clicks go through
    const stage = stageNow();
    const live = window.__seHomeStageParts?.live;
    const real = game && live?.apps?.[live.selected]?.appid === game.id ? stage?.getBoundingClientRect() : null;
    const fits = real?.width && target && Math.abs(real.width / target[2] - 1) < 0.3;
    const out = (node, duration, delay = 0) => run(node, [{ opacity: 1 }, { opacity: 0 }], duration, delay, INOUT);
    out(block.querySelector('.se-splash-hello'), 200);
    out(block.querySelector('.se-splash-meta'), 200);
    out(ground, 320);
    out(layer.querySelector('.se-splash-wire'), 320);
    // The logo and the art go last, over the same ones; on another game or page, with the rest
    const title = block.querySelector('.se-splash-title');
    if (title) out(title, fits ? 260 : 200, fits ? 160 : 0);
    if (pane) {
      if (fits) {
        run(pane, [{ transform: 'none' }, {
          transform: `translate(${real.left - target[0]}px,${real.top - target[1]}px) scale(${real.width / target[2]})`,
        }], 260, 0, INOUT);
      }
      out(pane, fits ? 300 : 320, fits ? 160 : 0);
    }
    later(LEAVE_MS + 40, destroy);
  };

  /* ---------- Shown, finished, gone ---------- */

  let starting = false;
  const shown = () => {
    if (document.visibilityState !== 'visible' || starting) return;
    starting = true;
    until(() => heroIn && getComputedStyle(layer).position === 'fixed', 1500, begin);
  };
  document.addEventListener('visibilitychange', shown);

  // The Library has settled (client/loader.js), maybe before this window was first shown
  let hiddenTimer = 0;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (document.visibilityState !== 'visible') {
      hiddenTimer = setTimeout(() => {
        if (document.visibilityState !== 'visible') destroy();
      }, HIDDEN_MOST_MS);
    }
    const go = () => {
      if (!shownAt) return later(50, go);
      const wait = Math.max(0, shownAt + (still ? 600 : SHOWN_MS) - performance.now());
      later(wait, () => until(homeReady, HOME_WAIT_MS, ready));
    };
    go();
  };

  function destroy() {
    for (const job of jobs) cancelAnimationFrame(job.frame);
    jobs.clear();
    clearTimeout(hiddenTimer);
    cancelAnimationFrame(resizeFrame);
    removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', shown);
    layer.remove();
    if (window.__seSplash === api) delete window.__seSplash;
  }

  const api = { finish, destroy };
  window.__seSplash = api;
  shown();
})();
