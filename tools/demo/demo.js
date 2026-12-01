// The demo pages' clock (tools/record.js draws them frame by frame).
//
// A scene says its size and length and its steps: demo.scene({ width, height, duration }) and
// demo.at(ms, fn). demo.seek(t) runs the steps due by t (in order), then sets every animation and
// transition on the page (CSS ones and element.animate) to where it is at t, counted from the step
// that started it, and holds it there: a frame shows the page at its moment whatever time the
// screenshot takes. The drawn pointer (shell.js) is followed by the real mouse (tools/record.js), so
// :hover works as in Steam. Opened in a browser by hand, demo.play() runs the scene in real time.
'use strict';
(() => {
  const steps = [];
  let size = { width: 1120, height: 680, duration: 4000 };
  let done = 0; // steps run
  let now = 0; // the time of the last step run
  const born = new WeakMap(); // animation → the time it started

  const adopt = (t) => {
    for (const a of document.getAnimations()) {
      if (!born.has(a)) born.set(a, t);
    }
  };

  const demo = {
    loaded: false,
    scene(o) {
      size = { ...size, ...o };
    },
    at(ms, fn) {
      steps.push({ ms, fn });
      steps.sort((a, b) => a.ms - b.ms);
    },
    info() {
      return size;
    },
    // Fonts and every picture decoded
    async ready() {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
      adopt(0);
      return true;
    },
    seek(t) {
      while (done < steps.length && steps[done].ms <= t) {
        const s = steps[done++];
        adopt(now); // what was running before this step keeps its own start
        now = s.ms;
        s.fn();
        void document.body.offsetWidth; // style now, so the step's transitions start
        adopt(now);
      }
      adopt(t); // started since the last frame (a hover): from this frame on
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = Math.max(0, t - born.get(a));
      }
      // Where the drawn pointer is now: tools/record.js moves the real (invisible) mouse there, so :hover follows it
      const cur = document.querySelector('.demo-cursor');
      if (!cur || cur.hidden) return null;
      const [x, y] = getComputedStyle(cur).translate.split(' ').map(parseFloat);
      return { x: (x || 0) + 2, y: (y || 0) + 2 };
    },
    // What the scene starts with is already there: the entrances running now are taken as done
    // (called from a step; endless animations keep their start)
    settle() {
      void document.body.offsetWidth;
      for (const a of document.getAnimations()) {
        if (Number.isFinite(a.effect?.getComputedTiming().endTime)) born.set(a, -1e6);
      }
    },
    play() {
      const start = performance.now();
      const tick = () => {
        const t = performance.now() - start;
        demo.seek(t);
        if (t < size.duration) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
  };
  window.demo = demo;
  addEventListener('load', () => {
    demo.loaded = true;
  });
})();
