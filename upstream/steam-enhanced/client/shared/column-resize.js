/*
 * Column resize: the drag handle on a column's edge, for the columns whose width is a setting
 * ("Game list width" and "Friends dock width": Fixed | Adjustable, client/shared/settings/settings.js).
 *
 * The handle writes the width to a user variable on <html> (--se-list-w-user, --se-fd-w-user)
 * and to localStorage, as a share of the window: the variable is a clamp() of that share in vw
 * between the column's least and most, so the column follows the window as it's resized with no
 * script running (a width saved in px by older versions is turned into a share when first read).
 * The column reads that variable only when its setting is Adjustable
 * (options/library/game-list-adjustable.css, options/friends/dock-adjustable.css), which also
 * shows the handle: Fixed ignores a stored width with no script involved.
 *
 * Drag the edge, or focus it and use the arrow keys (Shift for bigger steps). Double-click
 * goes back to the default width. Drawn as a seam along the edge and a grip bar with three
 * dots, plus a width chip while held or focused (client/shared/column-resize.css); the held
 * handle carries [data-dragging].
 *
 * SE.columns: the two columns themselves, what each is kept under, its limits and the window width
 * it folds at (list, dock).
 */
((SE) => {
  if (!SE || SE.columnResize) return;

  const COLUMNS = {
    list: {
      col: 'list',
      side: 'right',
      cssVar: '--se-list-w-user',
      storageKey: 'se-list-w',
      hiddenKey: 'se-list-hidden',
      min: 260,
      max: { px: 560, share: 0.4 },
      foldAt: 1000, // hides (client/navigation/title-bar.js)
    },
    dock: {
      col: 'dock',
      side: 'left',
      cssVar: '--se-fd-w-user',
      storageKey: 'se-fd-w',
      hiddenKey: 'se-fdock-hidden',
      modeKey: 'se-fdock', // open | rail
      min: 280,
      max: { px: 520, share: 0.4 },
      foldAt: 1400, // folds to its rail (client/friends/dock/ui.js)
    },
  };

  const STEP = 16;
  const STEP_BIG = 64;

  const kept = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null; /* storage refused: as if nothing was kept */
    }
  };

  // The saved share of the window's width; an older px width (over 1) becomes one ({ legacy })
  const readStored = (key) => {
    const value = Number(kept(key));
    if (!Number.isFinite(value) || value <= 0) return null;
    return value > 1 ? { share: value / innerWidth, legacy: true } : { share: value, legacy: false };
  };

  const writeStored = (key, value) => {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(value));
    } catch { /* storage refused (full or blocked): kept in memory only */ }
  };

  // A share of the window's width as the column's width, held to its least and most
  const widthCSS = ({ min, max }, share) =>
    `clamp(${min}px, ${(share * 100).toFixed(3)}vw, min(${max.px}px, ${max.share * 100}vw))`;

  // The dragged widths at once, before a column's handle is made, so the columns open at them
  for (const spec of Object.values(COLUMNS)) {
    const stored = readStored(spec.storageKey);
    if (stored) SE.cssVar(document.documentElement, spec.cssVar, widthCSS(spec, stored.share));
  }

  SE.columns = { ...COLUMNS };

  // A resize handle: the seam along the edge, the grip bar with its three dots, and the width chip
  // shown while held (its last child). The columns' and Home's panel edges (board-resize.js)
  SE.columnHandle = (col, side, label) => {
    const handle = document.createElement('div');
    handle.className = 'se-col-resize';
    handle.dataset.col = col;
    handle.dataset.side = side;
    handle.tabIndex = 0;
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', label);
    handle.innerHTML =
      '<span class="se-col-seam"></span>' +
      '<span class="se-col-grip"><i></i><i></i><i></i></span>' +
      '<span class="se-col-chip" aria-hidden="true"></span>';
    return handle;
  };

  /**
   * @param {{
   *   col: string,            data-col on the handle, the hook the setting's file shows it by
   *   side: 'left' | 'right', the column edge it sits on; dragging away from the column grows it
   *   cssVar: string,         the user width variable, set on <html>
   *   storageKey: string,
   *   label: string,
   *   min: number,            its least width, px
   *   max: { px, share },     its most: px, or that share of the window if less
   *   measure: () => number,  the column's width as drawn
   * }} spec
   * @returns {{ handle: HTMLElement, destroy(): void }}
   */
  SE.columnResize = (spec) => {
    const root = document.documentElement;
    const handle = SE.columnHandle(spec.col, spec.side, spec.label);
    const chip = handle.lastElementChild;

    // The width set, as a share of the window's width (null: the column's default)
    let share = null;
    let frame = 0;
    let drag = null;

    const maxNow = () => Math.min(spec.max.px, innerWidth * spec.max.share);
    // A width in px held to the column's least and most
    const hold = (px) => Math.min(Math.max(px, spec.min), Math.max(spec.min, maxNow()));
    // The width it draws at now (the CSS clamp below, worked out)
    const widthNow = () => (share == null ? spec.measure() : hold(share * innerWidth));
    // A width in px, held, as a share of the window
    const toShare = (px) => hold(px) / innerWidth;
    const SHARE_DIGITS = 5;

    const showWidth = (px) => SE.setText(chip, `${Math.round(px)} px`);

    const apply = (value) => {
      share = value;
      if (drag || handle.matches(':focus-visible')) showWidth(widthNow());
      SE.cssVar(root, spec.cssVar, value == null ? null : widthCSS(spec, value));
      SE.attr(handle, 'aria-valuemin', spec.min);
      SE.attr(handle, 'aria-valuemax', Math.round(maxNow()));
      SE.attr(handle, 'aria-valuenow', value == null ? null : Math.round(widthNow()));
    };

    // The width a queued frame will draw, kept so a release before that frame saves it
    let pending = null;
    const applySoon = (value) => {
      pending = value;
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        apply(pending);
      });
    };

    const commit = () =>
      writeStored(spec.storageKey, share == null ? null : Number(share.toFixed(SHARE_DIGITS)));

    const grow = (dx) => (spec.side === 'right' ? dx : -dx);

    const onPointerDown = (event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();
      event.stopPropagation();
      drag = { x: event.clientX, from: widthNow() };
      showWidth(drag.from);
      handle.setPointerCapture(event.pointerId);
      handle.setAttribute('data-dragging', '');
      root.setAttribute('data-se-col-resizing', '');
    };

    const onPointerMove = (event) => {
      if (drag) applySoon(toShare(drag.from + grow(event.clientX - drag.x)));
    };

    const onPointerEnd = () => {
      if (!drag) return;
      drag = null;
      handle.removeAttribute('data-dragging');
      root.removeAttribute('data-se-col-resizing');
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        apply(pending);
      }
      commit();
    };

    const onDoubleClick = () => {
      apply(null);
      commit();
    };

    const onKeyDown = (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const dx = (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? STEP_BIG : STEP);
      apply(toShare(widthNow() + grow(dx)));
      commit();
    };

    handle.addEventListener('pointerdown', onPointerDown);
    handle.addEventListener('pointermove', onPointerMove);
    handle.addEventListener('pointerup', onPointerEnd);
    handle.addEventListener('pointercancel', onPointerEnd);
    handle.addEventListener('lostpointercapture', onPointerEnd);
    handle.addEventListener('dblclick', onDoubleClick);
    handle.addEventListener('keydown', onKeyDown);
    handle.addEventListener('focus', () => showWidth(widthNow()));

    const stored = readStored(spec.storageKey);
    apply(stored?.share ?? null);
    // An older px width is saved back as its share
    if (stored?.legacy) commit();

    return {
      handle,
      destroy() {
        if (frame) cancelAnimationFrame(frame);
        drag = null;
        root.removeAttribute('data-se-col-resizing');
        SE.cssVar(root, spec.cssVar, null);
        handle.remove();
      },
    };
  };
})(window.__se);
