/*
 * The edges of the board's panels (board.js), dragged to share the row's columns out another way, one
 * of the board's 12 at a time: between two panels, at the first one's left and the last one's right,
 * where the row may leave columns open. The panel an edge moves into gets narrower down to its least,
 * then is pushed along into the columns open at that end of the row, the panels past it with it; the
 * rest keep their widths. A drag is always worked out from the row as it was, so going back undoes it.
 * Looks and works as the game list's and the Friends dock's (client/shared/column-resize.css, its
 * handle's markup): the arrow keys too, Escape puts a drag back, a double-click makes the two even
 * (the left edge: closes the open columns; the right: back to the panel's own width).
 *   ns.panelEdge(cell, edge, { own, row, set })  its handle, put in the cell; edge 'between' (the cell
 *       and the one before it), 'start' or 'end'; own: the panel's own width; row() → the row as set,
 *       { types, spans, open, rest } (open: the columns open before it, rest: after), or null; set(row)
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;
  const { t } = SE;

  const COLUMNS = 12;
  const LEAST = 3; // a panel's least columns

  // Edge `at` (0: the first panel's left, spans.length: the last one's right) moved by `by` columns, or
  // as many as there are: { by, row }
  function moveEdge(row, at, by) {
    const next = { ...row, spans: [...row.spans] };
    const right = by > 0;
    const giver = right ? at : at - 1; // the panel moved into; none past the row's ends
    const spare = giver in next.spans ? next.spans[giver] - LEAST : 0;
    const side = right ? 'rest' : 'open';
    const other = right ? 'open' : 'rest';
    const taker = right ? at - 1 : at; // the panel that grows, else the open columns behind the edge
    const moved = Math.min(Math.abs(by), spare + row[side]);
    const narrower = Math.min(moved, spare);
    if (narrower) next.spans[giver] -= narrower;
    next[side] -= moved - narrower;
    if (taker in next.spans) next.spans[taker] += moved;
    else next[other] += moved;
    return { by: right ? moved : -moved, row: next };
  }

  function panelEdge(cell, edge, { own, row, set }) {
    const root = document.documentElement;
    // side: its chip's (placed by stage-tray.css)
    const handle = SE.columnHandle(`panel-${edge}`, edge === 'start' ? 'right' : 'left', edge === 'between' ? t('Panel widths') : t('Panel width'));
    const chip = handle.lastElementChild;
    let drag = null; // { x, from: the row as it was, column: px, by: the columns moved so far }

    const atOf = ({ types }) => types.indexOf(cell.dataset.panel) + (edge === 'end' ? 1 : 0);

    function show(now) {
      const at = atOf(now);
      const left = now.spans[at - 1];
      const right = now.spans[at];
      SE.setText(chip, edge === 'between' ? `${left} : ${right}` : t('{n} of {total}', { n: edge === 'start' ? right : left, total: COLUMNS }));
      const place = now.open + now.spans.slice(0, at).reduce((sum, span) => sum + span, 0);
      SE.attr(handle, 'aria-valuemin', String(place + moveEdge(now, at, -COLUMNS).by));
      SE.attr(handle, 'aria-valuemax', String(place + moveEdge(now, at, COLUMNS).by));
      SE.attr(handle, 'aria-valuenow', String(place));
    }

    // Moved from the row as it was; the columns it did move
    function move(from, want, was = 0) {
      const { by, row: next } = moveEdge(from, atOf(from), want);
      if (by !== was) {
        show(next);
        set(next);
      }
      return by;
    }

    function end(restore) {
      if (!drag) return;
      const { from, by } = drag;
      drag = null;
      SE.unmark(handle, 'data-dragging');
      root.removeAttribute('data-se-col-resizing');
      removeEventListener('keydown', onEscape, true);
      if (restore) move(from, 0, by);
    }

    function onEscape(e) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      end(true);
    }

    handle.addEventListener('pointerdown', (e) => {
      const from = e.button === 0 && e.isPrimary ? row() : null;
      if (!from) return;
      e.preventDefault();
      e.stopPropagation();
      // The one read of a drag: a column's width
      drag = { x: e.clientX, from, by: 0, column: cell.parentElement.clientWidth / COLUMNS };
      show(from);
      handle.setPointerCapture(e.pointerId);
      SE.mark(handle, 'data-dragging');
      root.setAttribute('data-se-col-resizing', '');
      addEventListener('keydown', onEscape, true);
    });
    handle.addEventListener('pointermove', (e) => {
      if (drag) drag.by = move(drag.from, Math.round((e.clientX - drag.x) / drag.column), drag.by);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      handle.addEventListener(type, () => end(false));
    }
    // How far a double-click moves it
    const USUAL = {
      between: ({ spans }, at) => Math.ceil((spans[at - 1] + spans[at]) / 2) - spans[at - 1],
      start: ({ open }) => -open,
      end: ({ spans }, at) => own - spans[at - 1],
    };
    handle.addEventListener('dblclick', () => {
      const now = row();
      if (now) move(now, USUAL[edge](now, atOf(now)));
    });
    handle.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const now = row();
      if (now) move(now, e.key === 'ArrowRight' ? 1 : -1);
    });
    handle.addEventListener('focus', () => {
      const now = row();
      if (now) show(now);
    });
    cell.append(handle);
  }

  Object.assign(ns, { PANEL_LEAST: LEAST, panelEdge });
})(window.__se);
