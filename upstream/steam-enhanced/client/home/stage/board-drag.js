/*
 * Dragging a board panel by its heading to another place among the ones showing (board.js; the Panels
 * menu's rows, stage-settings.js, reach every panel, by the keyboard too). A press on a heading that
 * moves 4 px becomes a drag: the panel follows the pointer, the others slide to where they would
 * be. Their sizes are read once, as the drag starts; after that only transforms are written, and the
 * grid itself is put in order on the drop. Escape, or the window losing focus, puts it back.
 *   ns.dragPanel.start(event, cellsEl, onDrop)  a mousedown in the cells; onDrop(types) with their new order
 *   ns.dragPanel.active()                       a drag is under way: the board leaves its cells alone
 *   ns.dragPanel.cancel()
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;

  const DRAG_START = 4;
  let drag = null; // { end } from the press on, and moving once it's a drag

  function start(e, cellsEl, onDrop) {
    if (e.button !== 0 || drag || cellsEl.children.length < 2) return;
    if (!e.target.closest('.se-hs-ohead') || e.target.closest('button')) return;
    const cell = e.target.closest('.se-hs-cell');
    if (!cell) return;
    const cells = [...cellsEl.children];
    const others = cells.filter((other) => other !== cell);
    const startX = e.clientX;
    let boxes = null; // cell → { left, width }
    let order = cells;

    const begin = () => {
      boxes = new Map(cells.map((each) => {
        const { left, width } = each.getBoundingClientRect();
        return [each, { left, width }];
      }));
      drag.moving = true;
      ns.closeMenu();
      SE.mark(cellsEl, 'data-dragging');
      SE.mark(cell, 'data-dragging');
    };

    const move = (ev) => {
      if (!drag.moving) {
        if (Math.abs(ev.clientX - startX) < DRAG_START) return;
        begin();
      }
      ev.preventDefault();
      const first = boxes.get(cells[0]).left;
      const own = boxes.get(cell);
      const room = others.reduce((sum, other) => sum + boxes.get(other).width, 0);
      const left = Math.max(first, Math.min(first + room, own.left + ev.clientX - startX));
      cell.style.translate = `${left - own.left}px`;
      // Its place: the one whose left edge is nearest to its own
      let at = 0;
      let edge = first;
      let nearest = Math.abs(left - first);
      others.forEach((other, i) => {
        edge += boxes.get(other).width;
        if (Math.abs(left - edge) >= nearest) return;
        nearest = Math.abs(left - edge);
        at = i + 1;
      });
      order = [...others.slice(0, at), cell, ...others.slice(at)];
      let x = first;
      for (const each of order) {
        const { left: from, width } = boxes.get(each);
        if (each !== cell) each.style.translate = `${x - from}px`;
        x += width;
      }
    };

    const end = (drop) => {
      removeEventListener('mousemove', move, true);
      removeEventListener('mouseup', up, true);
      removeEventListener('keydown', key, true);
      removeEventListener('blur', cancel);
      const { moving } = drag;
      drag = null;
      if (!moving) return;
      SE.unmark(cellsEl, 'data-dragging');
      SE.unmark(cell, 'data-dragging');
      for (const each of cells) each.style.translate = '';
      if (drop && order.some((each, i) => each !== cells[i])) onDrop(order.map((each) => each.dataset.panel));
      // A pass that came during the drag left the cells alone
      else ns.schedule();
    };
    const up = () => end(true);
    const key = (ev) => {
      if (ev.key !== 'Escape' || !drag.moving) return;
      ev.preventDefault();
      ev.stopPropagation();
      end(false);
    };

    drag = { end, moving: false };
    addEventListener('mousemove', move, true);
    addEventListener('mouseup', up, true);
    addEventListener('keydown', key, true);
    addEventListener('blur', cancel);
  }

  const active = () => Boolean(drag?.moving);
  const cancel = () => drag?.end(false);

  ns.dragPanel = { start, active, cancel };
})(window.__se);
