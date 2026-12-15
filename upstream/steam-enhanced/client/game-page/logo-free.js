/*
 * Game page: the logo placed freely (Logo place: Free, options/library/logo-free.css). Each game's
 * place is its logo's centre and width in % of the art (localStorage `se-logo-free`, appid →
 * { x, y, w }), written to the logo's box (BoxSizer) as --se-logo-x / -y / -w; a game with none
 * keeps the default the stylesheet gives (the box has the centred logo's shape, the logo fitted
 * inside). The editor, opened from the art's right-click menu
 * (client/library/home-menus.js: Move the logo), drags the logo anywhere over the art, sizes it
 * from any corner (the outline goes round the drawn logo), snaps it to the art's middles,
 * thirds and edges (Shift held: no snapping), nudges with the arrows and sizes with + and −, and
 * saves on Done or Enter (Esc cancels).
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { C, esc, mark, t, unmark } = SE;
  const { live, own, drop } = ns;

  const KEY = 'se-logo-free';
  const HEADER = `.${C.AppDetailsOverviewPanel_Header}`;
  const BOX = `.${C.BoxSizer}`;
  const VARS = ['--se-logo-x', '--se-logo-y', '--se-logo-w'];
  const SNAP = 1.5; // % of the art: a snap holds this close
  const LINES = [100 / 3, 50, 200 / 3]; // the art's thirds and middle, across and down
  const MARGIN = 3; // % of the art: the edges snap this far in
  const MIN_W = 8;
  const MAX_W = 90;
  const LOGO_RATIO = 760 / 225; // the box's shape, as options/library/logo-free.css draws it

  const free = () => SE.settings?.get('logo-place') === 'free';

  // The places, read from storage once: the page's pass asks for them on every class change
  let stored = null;

  function readAll() {
    if (stored) return stored;
    try {
      stored = JSON.parse(localStorage.getItem(KEY)) || {};
    } catch { /* storage refused or garbled: no places */
      stored = {};
    }
    return stored;
  }

  function writeAll(all) {
    stored = all;
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch { /* storage refused: the place lasts until Steam restarts */ }
  }

  const placeOf = (appid) => readAll()[appid] || null;

  function setPlace(appid, place) {
    const all = { ...readAll() };
    if (place) all[appid] = place;
    else delete all[appid];
    writeAll(all);
  }

  const round = (n) => Math.round(n * 10) / 10;

  // What each box was last given ('' for nothing): an unchanged place isn't written again, as each
  // write restyles the box
  const painted = new WeakMap();

  function paint(box, place) {
    const key = place ? `${place.x},${place.y},${place.w}` : '';
    if ((painted.get(box) ?? '') === key) return;
    painted.set(box, key);
    if (!place) {
      VARS.forEach((name) => box.style.removeProperty(name));
      return;
    }
    live.logoPainted = true;
    box.style.setProperty('--se-logo-x', `${place.x}%`);
    box.style.setProperty('--se-logo-y', `${place.y}%`);
    box.style.setProperty('--se-logo-w', `${place.w}%`);
  }

  // Each game page's logo box takes its game's saved place (none: the stylesheet's default)
  function placeFreeLogos() {
    const on = free();
    // The page being edited gone, or drawn for another game: the editor with it
    const header = live.logoEdit?.box.closest(HEADER);
    if (live.logoEdit && (!header?.isConnected || SE.appOf(header)?.appid !== live.logoEdit.appid)) closeEditor(false);
    // Off, with nothing placed since: nothing to undo either
    if (!on && !live.logoPainted) return;
    for (const header of document.querySelectorAll(HEADER)) {
      const box = header.querySelector(BOX);
      if (!box || live.logoEdit?.box === box) continue;
      const appid = on ? SE.appOf(header)?.appid : null;
      paint(box, appid ? placeOf(appid) : null);
    }
    if (!on) {
      live.logoPainted = false;
      closeEditor(false);
    }
  }

  /* ---------- The editor ---------- */

  // The shown game page's header (Steam keeps earlier pages mounted, hidden)
  const shownHeader = () => [...document.querySelectorAll(HEADER)].find((h) => SE.visible(h)) || null;

  // The place the box is drawn at now, in % of the art: its saved one, else measured
  function currentPlace(box, art) {
    const saved = placeOf(live.logoEdit?.appid);
    if (saved) return { ...saved };
    const a = art.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    return {
      x: round(((b.left + b.width / 2 - a.left) / a.width) * 100),
      y: round(((b.top + b.height / 2 - a.top) / a.height) * 100),
      w: round((b.width / a.width) * 100),
    };
  }

  /*
   * The logo's drawn part as a share of its box ({ w, h }, 0 to 1): the logo is fitted in the box
   * (contain) after its trim (--se-logo-crop, `inset(t% r% b% l%)`), so a tall logo fills the
   * box's height and a wide one its width. The outline and handles go round this part.
   */
  function fitOf(box) {
    const img = box.querySelector(`img.${C.TitleLogo}`);
    if (!img?.naturalWidth) return { w: 1, h: 1 };
    const [t = 0, r = 0, b = 0, l = 0] = (img.style.getPropertyValue('--se-logo-crop').match(/[\d.]+(?=%)/g) || [])
      .map((n) => Number(n) / 100);
    const shape = (img.naturalWidth * (1 - l - r)) / (img.naturalHeight * (1 - t - b));
    return shape >= LOGO_RATIO ? { w: 1, h: LOGO_RATIO / shape } : { w: shape / LOGO_RATIO, h: 1 };
  }

  /*
   * A place made whole: the width within its limits, snapped (unless Shift is held) and the drawn
   * logo kept on the art. Snaps: its centre to the art's middle and thirds, across and down, and
   * its edges to a margin in from the art's. `rect` is the art's, read once per gesture or key.
   * Returns the place and the guides to show ({ x, y }: % of the art, or null).
   */
  function settle(place, rect, fit, snap) {
    const tall = rect.width / LOGO_RATIO / rect.height; // the box's height per % of width
    const w = Math.min(MAX_W, 100 / tall, Math.max(MIN_W, place.w));
    const h = w * tall;
    const fw = w * fit.w;
    const fh = h * fit.h;
    let { x, y } = place;
    const guide = { x: null, y: null };
    if (snap) {
      // [where the line is, the place's x or y that puts the logo on it]; the nearest within SNAP wins
      const nearest = (now, options) => options.reduce((best, o) =>
        (Math.abs(o[1] - now) < SNAP && (!best || Math.abs(o[1] - now) < Math.abs(best[1] - now)) ? o : best), null);
      const sx = nearest(x, [...LINES.map((v) => [v, v]), [MARGIN, MARGIN + fw / 2], [100 - MARGIN, 100 - MARGIN - fw / 2]]);
      // Down: the drawn logo sits at the box's foot, so its centre is above the box's
      const toY = (centre) => centre + fh / 2 - h / 2;
      const sy = nearest(y, [...LINES.map((v) => [v, toY(v)]), [MARGIN, MARGIN + fh - h / 2], [100 - MARGIN, 100 - MARGIN - h / 2]]);
      if (sx) [guide.x, x] = sx;
      if (sy) [guide.y, y] = sy;
    }
    // The drawn logo stays on the art
    x = Math.min(100 - fw / 2, Math.max(fw / 2, x));
    y = Math.min(100 - h / 2, Math.max(fh - h / 2, y));
    return { place: { x: round(x), y: round(y), w: round(w) }, guide };
  }

  // The fit again (the trim is measured once the logo loads, play-bar.js) and the outline to it
  function refit(edit) {
    edit.fit = fitOf(edit.box);
    edit.outline.style.setProperty('--se-fit-w', `${edit.fit.w * 100}%`);
    edit.outline.style.setProperty('--se-fit-h', `${edit.fit.h * 100}%`);
  }

  function showGuides(edit, guide) {
    for (const axis of ['x', 'y']) {
      const line = edit.guides[axis];
      const at = guide?.[axis];
      line.toggleAttribute('data-on', at != null);
      if (at != null) line.style.setProperty(axis === 'x' ? 'left' : 'top', `${at}%`);
    }
  }

  // A place for the box, now: drawn on the next frame, a drag's moves coalesced into one; a drag
  // passes the art's rect it read at its start (no layout read per move)
  function apply(edit, next, snap, rect = edit.art.getBoundingClientRect()) {
    const { place, guide } = settle(next, rect, edit.fit, snap);
    edit.place = place;
    showGuides(edit, guide);
    if (edit.frame) return;
    edit.frame = requestAnimationFrame(() => {
      edit.frame = 0;
      paint(edit.box, edit.place);
    });
  }

  function editLogo() {
    if (!free()) return false;
    const header = shownHeader();
    const art = header?.querySelector(`.${C.TopCapsule}`);
    const box = header?.querySelector(BOX);
    const appid = header && SE.appOf(header)?.appid;
    if (!art || !box || !appid) return false;
    closeEditor(false);

    const layer = own('div', 'se-logo-edit');
    layer.innerHTML =
      '<span class="se-logo-edit-guide" data-axis="x" aria-hidden="true"></span>' +
      '<span class="se-logo-edit-guide" data-axis="y" aria-hidden="true"></span>' +
      '<div class="se-logo-edit-bar">' +
      `<span class="se-logo-edit-tip">${esc(t('Drag it, or a corner to size it · Shift: no snapping · Arrows, + and −'))}</span>` +
      `<button type="button" class="se-logo-edit-btn" data-act="reset">${esc(t('Reset'))}</button>` +
      `<button type="button" class="se-logo-edit-btn" data-act="cancel">${esc(t('Cancel'))}</button>` +
      `<button type="button" class="se-logo-edit-btn" data-act="done" data-primary>${esc(t('Done'))}</button>` +
      '</div>';
    art.appendChild(layer);
    // The outline round the drawn logo, a handle on each corner: the logo grows from its centre,
    // so any corner sizes it alike
    const outline = own('span', 'se-logo-edit-outline');
    outline.setAttribute('aria-hidden', 'true');
    for (const corner of ['tl', 'tr', 'bl', 'br']) {
      const handle = document.createElement('span');
      handle.className = 'se-logo-edit-handle';
      handle.dataset.corner = corner;
      outline.append(handle);
    }
    box.appendChild(outline);

    const edit = {
      appid, art, box, layer, outline, frame: 0, fit: fitOf(box), before: placeOf(appid), place: null, drag: null,
      guides: { x: layer.querySelector('[data-axis="x"]'), y: layer.querySelector('[data-axis="y"]') },
    };
    live.logoEdit = edit;
    refit(edit);
    edit.place = currentPlace(box, art);
    paint(box, edit.place);
    mark(box, 'data-se-logo-editing');
    mark(art, 'data-se-logo-editing');

    edit.onDown = (e) => startDrag(e, e.target.closest('.se-logo-edit-handle') ? 'size' : 'move');
    edit.onKey = (e) => {
      // Its page left (Steam keeps it mounted, hidden): the editor ends, the key is the new page's
      if (!SE.visible(box)) return closeEditor(false);
      // Typing elsewhere (the search box)
      if (e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
      const step = e.shiftKey ? 5 : 1;
      const nudge = { ArrowLeft: [-step, 0, 0], ArrowRight: [step, 0, 0], ArrowUp: [0, -step, 0], ArrowDown: [0, step, 0],
        '+': [0, 0, step], '=': [0, 0, step], '-': [0, 0, -step], '_': [0, 0, -step] }[e.key];
      if (e.key === 'Escape') closeEditor(false);
      else if (e.key === 'Enter' && !e.target.closest?.('[data-act]')) closeEditor(true);
      else if (nudge) {
        const [dx, dy, dw] = nudge;
        refit(edit);
        const p = edit.place;
        apply(edit, { x: p.x + dx, y: p.y + dy, w: p.w + dw }, false);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    edit.onClick = (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'done') closeEditor(true);
      else if (act === 'cancel') closeEditor(false);
      else if (act === 'reset') {
        setPlace(appid, null);
        edit.before = null;
        paint(box, null);
        edit.place = currentPlace(box, art);
        paint(box, edit.place);
      }
    };
    box.addEventListener('pointerdown', edit.onDown);
    layer.addEventListener('click', edit.onClick);
    document.addEventListener('keydown', edit.onKey, true);
    layer.querySelector('[data-act="done"]').focus();
    return true;
  }

  function startDrag(e, kind) {
    const edit = live.logoEdit;
    if (!edit || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    // Read once per gesture: the art doesn't move while you drag
    const rect = edit.art.getBoundingClientRect();
    const start = { ...edit.place, px: e.clientX, py: e.clientY };
    const cx = rect.left + (start.x / 100) * rect.width;
    refit(edit);
    edit.box.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const next = { ...edit.place };
      if (kind === 'move') {
        next.x = start.x + ((ev.clientX - start.px) / rect.width) * 100;
        next.y = start.y + ((ev.clientY - start.py) / rect.height) * 100;
      } else {
        // The corner is the drawn logo's: the box is wider by its share
        next.w = ((Math.abs(ev.clientX - cx) * 2) / rect.width / edit.fit.w) * 100;
      }
      apply(edit, next, kind === 'move' && !ev.shiftKey, rect);
    };
    const end = () => {
      edit.box.removeEventListener('pointermove', move);
      edit.box.removeEventListener('pointerup', end);
      edit.box.removeEventListener('pointercancel', end);
      cancelAnimationFrame(edit.frame);
      edit.frame = 0;
      paint(edit.box, edit.place);
      showGuides(edit, null);
      edit.drag = null;
    };
    edit.drag = end;
    edit.box.addEventListener('pointermove', move);
    edit.box.addEventListener('pointerup', end);
    edit.box.addEventListener('pointercancel', end);
  }

  function closeEditor(save) {
    const edit = live.logoEdit;
    if (!edit) return;
    live.logoEdit = null;
    edit.drag?.();
    cancelAnimationFrame(edit.frame);
    edit.box.removeEventListener('pointerdown', edit.onDown);
    edit.layer.removeEventListener('click', edit.onClick);
    document.removeEventListener('keydown', edit.onKey, true);
    drop(edit.layer);
    drop(edit.outline);
    unmark(edit.box, 'data-se-logo-editing');
    unmark(edit.art, 'data-se-logo-editing');
    if (save) setPlace(edit.appid, edit.place);
    paint(edit.box, save ? edit.place : edit.before);
  }

  /*
   * The art's menu: whether Move the logo can open (Free, a logo on the shown page) and whether the
   * shown game has a place of its own (Back to the default place). One look for the shown page: each
   * page's visibility check can pay a style pass while Steam builds the menu, and the menu asks
   * again on every change to its rows.
   */
  function logoMenu() {
    if (!free()) return { canEdit: false, placed: false };
    const header = shownHeader();
    const appid = header?.querySelector(BOX) ? SE.appOf(header)?.appid : null;
    return { canEdit: Boolean(appid), placed: Boolean(appid && placeOf(appid)) };
  }

  function resetLogo() {
    const header = shownHeader();
    const appid = header ? SE.appOf(header)?.appid : null;
    if (!appid) return;
    setPlace(appid, null);
    placeFreeLogos();
  }

  // destroy(): the editor closed and every logo given back to the stylesheet, the record with them
  function clearFreeLogos() {
    closeEditor(false);
    for (const box of document.querySelectorAll(`${HEADER} ${BOX}`)) {
      VARS.forEach((name) => box.style.removeProperty(name));
      painted.delete(box);
    }
    live.logoPainted = false;
  }

  live.logoEdit = null;
  live.logoPainted = false;
  Object.assign(ns, { clearFreeLogos, editLogo, logoMenu, placeFreeLogos, resetLogo });
})(window.__se);
