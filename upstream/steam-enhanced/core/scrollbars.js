/*
 * Overlay scrollbars (core/scrollbars.css hides every native bar): a box that scrolls gets a
 * thumb per scrollable axis, drawn over its inner edge in one fixed layer, shown while it
 * scrolls, kept while hovered or dragged, faded out after HIDE_DELAY_MS.
 *
 * Reads stay off the scroll events: a box's place and size are read once when it starts
 * scrolling and again only when a ResizeObserver, a window resize or an outer box's scroll says
 * they moved; each frame reads just its scroll offsets and lengths, before any write, right
 * after the window's own layout (a ResizeObserver's first callback on the layer), where they
 * cost nothing: read in an animation frame, Steam's scroll work earlier in it (a Home shelf
 * redrawing) had left the layout dirty, and the reads paid a layout of the page each.
 *
 * One mount per window; `attach(doc)` mounts another window's document that runs no theme
 * script of its own but has core/scrollbars.css (the dock's chat popup).
 */
(() => {
  window.__seScrollbars?.destroy();

  const HIDE_DELAY_MS = 900;
  const FADE_MS = 300; /* past the thumb's opacity transition (--se-dur-slow) */
  const MIN_THUMB = 40;

  /** Overlay scrollbars in one window; returns its teardown. */
  const mount = (win) => {
    const document = win.document;

    /** box → { box, page, axes: { y, x }, rect, cw, ch, cl, ct, sw, sh, sl, st, dirty, hover, drag, fading, timer } */
    const bars = new Map();
    /** thumb element → [state, axis] */
    const thumbs = new WeakMap();
    let layer = null;
    let frame = 0; // 1 while a draw waits for the next layout
    let drag = null;

    const pageBox = () => document.scrollingElement || document.documentElement;

    // Already after layout: drawn here (a new observation from inside this callback would wait
    // a frame, and Chromium reports the loop as an error)
    const resized = new win.ResizeObserver((entries) => {
      for (const entry of entries) {
        const state = bars.get(entry.target);
        if (state) state.dirty = true;
      }
      settle.disconnect();
      draw();
    });

    const settle = new win.ResizeObserver(() => {
      settle.disconnect();
      draw();
    });
    const schedule = () => {
      if (frame) return;
      frame = 1;
      settle.observe(ensureLayer());
    };

    const scrolls = (overflow, page) => overflow === 'auto' || overflow === 'scroll' || (page && overflow === 'visible');

    /** The axes a box may draw: those it scrolls by overflow, less those it opts out of. */
    const axesOf = (box, page) => {
      const style = win.getComputedStyle(box);
      if (style.scrollbarWidth === 'none') return { y: false, x: false };
      const opt = style.getPropertyValue('--se-bar').trim();
      if (opt === 'none') return { y: false, x: false };
      return {
        y: scrolls(style.overflowY, page),
        x: opt !== 'y' && scrolls(style.overflowX, page),
      };
    };

    const ensureLayer = () => {
      if (layer?.isConnected) return layer;
      layer = document.createElement('div');
      layer.className = 'se-sbars';
      layer.setAttribute('aria-hidden', 'true');
      layer.addEventListener('pointerdown', onDown);
      layer.addEventListener('pointerover', onOver);
      layer.addEventListener('pointerout', onOut);
      (document.body || document.documentElement).append(layer);
      return layer;
    };

    const thumbOf = (state, axis) => {
      let el = state[axis];
      if (el?.isConnected) return el;
      el = document.createElement('div');
      el.className = 'se-sbar';
      el.dataset.axis = axis;
      thumbs.set(el, [state, axis]);
      state[axis] = el;
      ensureLayer().append(el);
      return el;
    };

    const drop = (state) => {
      clearTimeout(state.timer);
      state.y?.remove();
      state.x?.remove();
      if (!state.page) resized.unobserve(state.box);
      bars.delete(state.box);
    };

    const fade = (state) => {
      if (state.hover || state.drag) return;
      state.y?.removeAttribute('data-on');
      state.x?.removeAttribute('data-on');
      state.fading = true;
      state.timer = setTimeout(() => drop(state), FADE_MS);
    };

    const arm = (state) => {
      state.fading = false;
      clearTimeout(state.timer);
      state.timer = setTimeout(() => fade(state), HIDE_DELAY_MS);
    };

    const start = (box) => {
      const page = box === pageBox();
      const state = { box, page, axes: axesOf(box, page), y: null, x: null, dirty: true, hover: false, drag: false, fading: false, timer: 0 };
      bars.set(box, state);
      if (!page) resized.observe(box);
      return state;
    };

    const onScroll = (event) => {
      const box = event.target === document ? pageBox() : event.target;
      if (!box || box.nodeType !== 1) return;
      const state = bars.get(box) || start(box);
      // An outer box's scroll moves the inner boxes on screen
      for (const other of bars.values()) if (other !== state && !other.dirty && box.contains(other.box)) other.dirty = true;
      state.live = true;
      arm(state);
      schedule();
    };

    const read = (state) => {
      const { box } = state;
      if (state.dirty) {
        state.dirty = false;
        state.rect = state.page ? { left: 0, top: 0 } : box.getBoundingClientRect();
        state.cw = box.clientWidth;
        state.ch = box.clientHeight;
        state.cl = state.page ? 0 : box.clientLeft;
        state.ct = state.page ? 0 : box.clientTop;
      }
      state.sw = box.scrollWidth;
      state.sh = box.scrollHeight;
      state.sl = box.scrollLeft;
      state.st = box.scrollTop;
    };

    /** One axis's thumb: its length and offset along the track, or null when nothing scrolls. */
    const measure = (track, total, offset) => {
      if (total <= track + 1) return null;
      const length = Math.min(track, Math.max(MIN_THUMB, (track * track) / total));
      const at = (Math.min(Math.max(offset, 0), total - track) / (total - track)) * (track - length);
      return { length, at, track };
    };

    const place = (state, axis, metrics) => {
      if (!state.axes[axis] || !metrics) {
        state[axis]?.removeAttribute('data-on');
        state[axis + 'm'] = null;
        return;
      }
      state[axis + 'm'] = metrics;
      const el = thumbOf(state, axis);
      const { rect, cl, ct, cw, ch } = state;
      const length = Math.round(metrics.length) + 'px';
      const [x, y] = axis === 'y'
        ? [rect.left + cl + cw, rect.top + ct + metrics.at]
        : [rect.left + cl + metrics.at, rect.top + ct + ch];
      const style = el.style;
      if (axis === 'y' ? style.height !== length : style.width !== length) style[axis === 'y' ? 'height' : 'width'] = length;
      style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      if (state.live) el.setAttribute('data-on', '');
    };

    const draw = () => {
      frame = 0;
      // A fading thumb stays where it was: its reads could only pay Steam's pending layout
      const live = [...bars.values()].filter((state) => state.box.isConnected && !state.fading);
      for (const state of live) read(state);
      for (const state of live) {
        place(state, 'y', measure(state.ch, state.sh, state.st));
        place(state, 'x', measure(state.cw, state.sw, state.sl));
        state.live = false;
      }
      // Gone boxes last: dropping one removes its thumbs, and a read after that paid a style pass (18 ms)
      for (const state of bars.values()) if (!state.box.isConnected) drop(state);
    };

    const onOver = (event) => {
      const hit = thumbs.get(event.target);
      if (!hit) return;
      hit[0].hover = true;
      clearTimeout(hit[0].timer);
    };

    const onOut = (event) => {
      const hit = thumbs.get(event.target);
      if (!hit || hit[0].drag) return;
      hit[0].hover = false;
      arm(hit[0]);
    };

    /** Dragging a thumb scrolls its box from the sizes the last frame read. */
    const onDown = (event) => {
      const hit = thumbs.get(event.target);
      if (!hit || event.button !== 0) return;
      const [state, axis] = hit;
      const metrics = state[axis + 'm'];
      if (!metrics) return;
      event.preventDefault();
      const el = event.target;
      el.setPointerCapture(event.pointerId);
      el.setAttribute('data-drag', '');
      state.drag = true;
      clearTimeout(state.timer);
      const total = axis === 'y' ? state.sh - state.ch : state.sw - state.cw;
      drag = {
        el,
        state,
        axis,
        from: axis === 'y' ? event.clientY : event.clientX,
        start: axis === 'y' ? state.st : state.sl,
        ratio: total / Math.max(1, metrics.track - metrics.length),
      };
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', endDrag);
      el.addEventListener('pointercancel', endDrag);
    };

    const onMove = (event) => {
      if (!drag) return;
      const delta = (drag.axis === 'y' ? event.clientY : event.clientX) - drag.from;
      drag.state.box[drag.axis === 'y' ? 'scrollTop' : 'scrollLeft'] = drag.start + delta * drag.ratio;
    };

    const endDrag = () => {
      if (!drag) return;
      const { el, state } = drag;
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', endDrag);
      el.removeEventListener('pointercancel', endDrag);
      el.removeAttribute('data-drag');
      state.drag = false;
      drag = null;
      if (!el.matches(':hover')) state.hover = false;
      arm(state);
    };


    const onResize = () => {
      for (const state of bars.values()) state.dirty = true;
      schedule();
    };

    win.addEventListener('scroll', onScroll, { capture: true, passive: true });
    win.addEventListener('resize', onResize, { passive: true });

    return () => {
      win.removeEventListener('scroll', onScroll, { capture: true });
      win.removeEventListener('resize', onResize);
      endDrag();
      settle.disconnect();
      for (const state of [...bars.values()]) drop(state);
      resized.disconnect();
      layer?.remove();
    };
  };

  const stopOwn = mount(window);
  /** another window's document → its teardown */
  const attached = new Map();

  window.__seScrollbars = {
    attach(doc) {
      const win = doc?.defaultView;
      if (!win || win === window || win.__seScrollbars || attached.has(doc)) return () => {};
      attached.set(doc, mount(win));
      return () => {
        attached.get(doc)?.();
        attached.delete(doc);
      };
    },
    destroy() {
      stopOwn();
      for (const stop of attached.values()) stop();
      attached.clear();
      delete window.__seScrollbars;
    },
  };
})();
