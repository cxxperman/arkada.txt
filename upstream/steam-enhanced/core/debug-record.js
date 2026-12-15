/*
 * Debug mode's Record (Theme settings › Developer), for a client window and a web page alike: a
 * timed trace for what throws no error, jitter, flashing and stalls, returned as text for the
 * debug report. The client's main window runs it through client/shared/debug-record.js (which adds
 * Steam's virtual grids); a themed page in its browser view loads it when the client asks
 * (core/core.js). Nothing runs until a recording starts, and all of it stops when the time is up.
 * While it runs:
 *   - the scroll box that scrolls: a step back while scrolling down (or the reverse)
 *   - Chromium's layout shifts (the elements that moved), long tasks and slow frames, a slow
 *     frame with its style and layout time and the script files that ran in it
 *   - elements whose src, class or style keep changing, and pictures loaded again and again
 *   - what the caller samples each frame (sample) and adds to the summary (lines)
 * No text from the page is kept, only tags, classes and the theme's marks.
 */
(() => {
  if (window.__seRecorder) return;
  const MAX_EVENTS = 300;
  const CHURN_SHOWN = 12;
  const CHURN_MIN = 6; // changes in the recording before an element counts as churning
  const run = (fn) => {
    try {
      return fn();
    } catch {
      return undefined; // one sample that failed: the recording goes on
    }
  };

  // An element as its tag, first classes and the theme's marks: no text, no ids
  const describe = (el) => {
    if (!el?.tagName) return '?';
    const classes = [...el.classList].slice(0, 3).join('.');
    const marks = [...el.attributes].filter((a) => a.name.startsWith('data-se-')).map((a) => a.name.slice(8)).slice(0, 3);
    return `${el.tagName.toLowerCase()}${classes ? `.${classes}` : ''}${marks.length ? `[${marks.join(',')}]` : ''}`;
  };
  const path = (el) => [el?.parentElement, el].filter(Boolean).map(describe).join(' > ');

  let current = null; // the recording running: { stop() }

  /**
   * record(seconds, { where, onTick(left), sample(note), lines(), scrub(text) }) → the text.
   * where: what is recorded, for the summary; sample: run each frame (the caller's own reads);
   * lines: the caller's summary lines; scrub: takes the user's own paths out of addresses.
   */
  const record = (seconds, { where = '', onTick, sample, lines, scrub = String } = {}) =>
    new Promise((resolve) => {
      current?.stop();
      const started = performance.now();
      const events = [];
      const note = (text) => {
        if (events.length < MAX_EVENTS) events.push(`${((performance.now() - started) / 1000).toFixed(3)}s ${text}`);
      };
      const counts = { frames: 0, slow: 0, worstFrame: 0, longTasks: 0, longWorst: 0, longTotal: 0, shifts: 0, scrollBack: 0 };
      const short = (url) => scrub(String(url || '').replace(/^[a-z]+:\/\/[^/]+/i, '').replace(/\?.*$/, '')).slice(-80);

      /* The scroll box: a step against the way it was going */
      let scroller = null;
      let lastTop = null;
      let way = 0;
      const onScroll = (event) => {
        const box = event.target === document ? document.scrollingElement : event.target;
        if (!(box instanceof Element)) return;
        if (box !== scroller) {
          scroller = box;
          lastTop = box.scrollTop;
          way = 0;
          note(`scrolling ${path(box)}`);
        }
      };
      const sampleScroll = () => {
        if (!scroller) return;
        const top = scroller.scrollTop;
        const step = top - lastTop;
        if (step && way && Math.sign(step) !== way && Math.abs(step) > 2) {
          counts.scrollBack++;
          note(`scroll stepped ${step > 0 ? '+' : ''}${Math.round(step)}px against the way it went`);
        }
        if (step) way = Math.sign(step);
        lastTop = top;
      };

      /* Frames */
      let lastFrame = performance.now();
      let frame = 0;
      const tick = (now) => {
        const gap = now - lastFrame;
        lastFrame = now;
        counts.frames++;
        if (gap > 50) {
          counts.slow++;
          if (gap > 100) note(`frame took ${Math.round(gap)}ms`);
        }
        counts.worstFrame = Math.max(counts.worstFrame, gap);
        run(sampleScroll);
        if (sample) run(() => sample(note));
        frame = requestAnimationFrame(tick);
      };

      /* Chromium's own reports */
      const observers = [];
      const observe = (type, fn) => {
        try {
          const po = new PerformanceObserver((list) => list.getEntries().forEach((entry) => run(() => fn(entry))));
          po.observe({ type, buffered: false });
          observers.push(po);
        } catch { /* this Chromium lacks the entry type: left out of the report */ }
      };
      observe('longtask', (entry) => {
        counts.longTasks++;
        counts.longWorst = Math.max(counts.longWorst, entry.duration);
        counts.longTotal += entry.duration;
        note(`long task ${Math.round(entry.duration)}ms`);
      });
      // What a slow frame spent its time on: style and layout, and the scripts that ran (their
      // file, never the page's text), so a long task names its cause
      const file = (url) => (url ? url.split(/[?#]/)[0].split('/').slice(-2).join('/') : 'no file');
      observe('long-animation-frame', (entry) => {
        if (entry.duration < 100) return;
        const end = entry.startTime + entry.duration;
        const style = entry.styleAndLayoutStart ? end - entry.styleAndLayoutStart : 0;
        const forced = (entry.scripts || []).reduce((sum, s) => sum + (s.forcedStyleAndLayoutDuration || 0), 0);
        const scripts = [...(entry.scripts || [])].sort((a, b) => b.duration - a.duration).slice(0, 3)
          .map((s) => `${file(s.sourceURL)} ${s.invokerType || ''} ${Math.round(s.duration)}ms`);
        note(`frame ${Math.round(entry.duration)}ms: style and layout ${Math.round(style)}ms, forced ${Math.round(forced)}ms; ${scripts.join(', ') || 'no script'}`);
      });
      observe('layout-shift', (entry) => {
        if (entry.hadRecentInput) return;
        counts.shifts++;
        for (const source of (entry.sources || []).slice(0, 3)) {
          const dy = Math.round(source.currentRect.top - source.previousRect.top);
          const dx = Math.round(source.currentRect.left - source.previousRect.left);
          note(`layout shift ${path(source.node)} moved ${dx},${dy}px`);
        }
      });

      /* Churn: attribute changes per element (a MutationObserver of its own: the window's shared
         one counts only a feature's area, and this wants the whole page, only while it records) */
      const churn = new Map(); // element → { src, class, style, srcs: Set, toggled: Map }
      const changes = new MutationObserver((records) => {
        for (const m of records) {
          if (churn.size > 4000 && !churn.has(m.target)) continue;
          let entry = churn.get(m.target);
          if (!entry) churn.set(m.target, (entry = { src: 0, class: 0, style: 0, srcs: new Set(), toggled: new Map() }));
          entry[m.attributeName]++;
          if (m.attributeName === 'src' && entry.srcs.size < 8) entry.srcs.add(short(m.target.getAttribute('src')));
          if (m.attributeName === 'class') {
            const before = new Set(String(m.oldValue || '').split(/\s+/).filter(Boolean));
            for (const name of m.target.classList) if (!before.has(name)) entry.toggled.set(name, (entry.toggled.get(name) || 0) + 1);
          }
        }
      });
      changes.observe(document.documentElement, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['src', 'class', 'style'] });

      /* Pictures loaded: the same address again means it was dropped and fetched anew */
      const loads = new Map();
      const onLoad = (event) => {
        if (event.target?.tagName !== 'IMG') return;
        const src = short(event.target.currentSrc || event.target.src);
        loads.set(src, (loads.get(src) || 0) + 1);
      };

      addEventListener('scroll', onScroll, { capture: true, passive: true });
      addEventListener('load', onLoad, true);
      frame = requestAnimationFrame(tick);
      let left = seconds;
      onTick?.(left);
      // A second's countdown for the button, and the end
      const clock = setInterval(() => {
        left--;
        if (left <= 0) stop();
        else onTick?.(left);
      }, 1000);

      const stop = () => {
        if (current?.stop !== stop) return;
        current = null;
        clearInterval(clock);
        cancelAnimationFrame(frame);
        removeEventListener('scroll', onScroll, { capture: true });
        removeEventListener('load', onLoad, true);
        changes.disconnect();
        observers.forEach((po) => po.disconnect());
        const took = (performance.now() - started) / 1000;
        const churning = [...churn]
          .map(([el, e]) => ({ el, e, total: e.src + e.class + e.style }))
          .filter((c) => c.total >= CHURN_MIN)
          .sort((a, b) => b.total - a.total)
          .slice(0, CHURN_SHOWN)
          .map(({ el, e, total }) => {
            const parts = ['src', 'class', 'style'].filter((k) => e[k]).map((k) => `${k} ${e[k]}`).join(', ');
            const toggled = [...e.toggled].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, n]) => `${name} ×${n}`).join(', ');
            const srcs = e.srcs.size > 1 ? `; ${e.srcs.size} addresses: ${[...e.srcs].slice(0, 3).join(' | ')}` : '';
            return `  ${(total / took).toFixed(1)}/s ${path(el)} (${parts}${toggled ? `; classes added: ${toggled}` : ''}${srcs})`;
          });
        const reloaded = [...loads].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([src, n]) => `  ×${n} ${src}`);
        resolve([
          `Recording: ${took.toFixed(1)} s, ${where || 'this window'} at ${innerWidth}×${innerHeight}`,
          `  ${counts.frames} frames (${counts.slow} over 50ms, worst ${Math.round(counts.worstFrame)}ms); ${counts.longTasks} long tasks (worst ${Math.round(counts.longWorst)}ms, ${Math.round(counts.longTotal)}ms in all)`,
          `  ${[...(run(() => lines?.()) || []), `scroll steps against the way: ${counts.scrollBack}`, `layout shifts: ${counts.shifts}`].join('; ')}`,
          churning.length ? 'Elements changing most:' : 'Elements changing most: none',
          ...churning,
          reloaded.length ? 'Pictures loaded more than once:' : 'Pictures loaded more than once: none',
          ...reloaded,
          `Events${events.length >= MAX_EVENTS ? ` (first ${MAX_EVENTS})` : ''}:`,
          ...events.map((e) => `  ${e}`),
        ].join('\n'));
      };
      current = { stop };
    });

  window.__seRecorder = {
    record,
    running: () => Boolean(current),
    stop: () => current?.stop(),
  };
})();
