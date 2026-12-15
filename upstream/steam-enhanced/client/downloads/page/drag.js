/*
 * Reordering the queue: grips, keyboard moves, and the pointer drag (with Steam's own held off).
 */
((SE) => {
  const ns = window.__seDownloadsParts;
  if (!ns) return;
  const { C, t } = SE;
  const { ITEM, PAGE_SELECTOR, QUEUE, RBD_HANDLE, ROW, ROW_ART, appIdFromArt, clickTarget, handlerOf, mountedNodes, press, setAttr, steamDownloads } = ns;
  const { live } = ns;

  // ---------------------------------------------------------------------------------------
  // Queue reordering: a grip on each row still to come. The row lifts and follows the pointer, the
  // others slide aside, a line marks the landing spot in Up Next, for its own rows and for a
  // Scheduled or Unscheduled one (which goes home when dropped anywhere else); dropping on the
  // transfer at the top downloads it now. Steam's own drag is held off on these rows so the two
  // never fight.
  // ---------------------------------------------------------------------------------------
  const SORT_SECTION = `${QUEUE} .${C.Section}:not(.${C.Completed})`;
  // Steam draws its sections in a fixed order, Up Next first and even when empty
  const UP_NEXT = `${QUEUE} > .${C.Section}:first-child`;
  const rowsOf = (section) => [...(section?.querySelectorAll(`:scope ${ITEM}:not([data-se-dl-ghost])`) || [])];
  const GRIP_ICON = '<svg viewBox="0 0 12 20" aria-hidden="true"><circle cx="3" cy="4" r="1.6"/><circle cx="9" cy="4" r="1.6"/>' +
    '<circle cx="3" cy="10" r="1.6"/><circle cx="9" cy="10" r="1.6"/><circle cx="3" cy="16" r="1.6"/><circle cx="9" cy="16" r="1.6"/></svg>';
  const rbdHandles = new Map();

  const itemAppId = (item) => item.getAttribute('data-rbd-draggable-id') || appIdFromArt(item.querySelector(`${ROW_ART} img`)?.currentSrc || item.querySelector(`${ROW_ART} img`)?.src);

  function syncGrips(page) {
    for (const section of page.querySelectorAll(SORT_SECTION)) {
      const items = rowsOf(section).filter((item) => item.querySelector(ROW));
      const sortable = items.length > 1 || !section.matches(UP_NEXT);
      for (const item of items) {
        const card = item.querySelector(ROW);
        let grip = card?.querySelector(':scope > .se-dl-grip');
        if (!sortable || !card) {
          grip?.remove();
          setAttr(card, 'data-se-dl-sortable', null);
          continue;
        }
        if (!grip) {
          grip = document.createElement('button');
          grip.type = 'button';
          grip.className = 'se-dl-grip';
          grip.setAttribute('aria-label', t('Drag to reorder'));
          grip.innerHTML = GRIP_ICON;
          grip.addEventListener('pointerdown', startDrag);
          grip.addEventListener('keydown', moveByKey);
          card.prepend(grip);
          mountedNodes.add(grip);
        }
        // A grip is never an action (an earlier build could tag it as one)
        if (grip.hasAttribute('data-se-dl-action')) {
          grip.removeAttribute('data-se-dl-action');
          grip.removeAttribute('data-se-dl-text');
          grip.querySelectorAll('.se-dl-icon, .se-dl-label').forEach((el) => el.remove());
        }
        setAttr(card, 'data-se-dl-sortable', '1');
        // Steam's own drag (react-beautiful-dnd) finds its handle by this attribute; without it
        // Steam never starts a drag of its own here. The value goes back on destroy.
        if (item.hasAttribute(RBD_HANDLE)) {
          rbdHandles.set(item, item.getAttribute(RBD_HANDLE));
          item.removeAttribute(RBD_HANDLE);
        }
      }
    }
  }

  /*
   * Steam's queue API: SetQueueIndex(appid, place, client), as Steam's own drag calls it (the
   * client the page shows, the download store's: this PC's or a remote one). The place is Steam's
   * queue index, not the row's: the game downloading is 0, Up Next starts at 1 (and a scheduled
   * one is -1), so the moved game takes the index of the game whose row it lands on, else (a
   * scheduled one, or one the feed hasn't listed) of the nearest row back towards where it came
   * from that has one, else (an arrow key's step onto such a row) of the next one past it. Older
   * builds moved a queued app one place at a time, a jump being that many single moves.
   * `from` -1: a game from another section, put in at `to` (past the last row: the queue's end).
   */
  function moveInQueue(appid, from, to, items) {
    const api = steamDownloads();
    if (!appid || from === to || !api) return false;
    if (typeof api.SetQueueIndex === 'function') {
      const store = SE.global('downloadsStore', (s) => 'CurrentViewingRemoteClientID' in s);
      // Steam's store list while the feed has none yet (downloads-card.js)
      const queued = SE.downloadFeed?.queue(SE.run(() => store?.m_DownloadItems)) || [];
      const indexOf = (row) => Number(queued.find((it) => Number(it.appid) === Number(itemAppId(row)))?.queue_index);
      if (from < 0) {
        const at = to < items.length ? indexOf(items[to]) : SE.run(() => store.QueuedTransfers.length);
        if (!Number.isInteger(at) || at < 0) return false;
        const client = store?.CurrentViewingRemoteClientID;
        SE.run(() => api.SetQueueIndex(Number(appid), at, client));
        // First in a paused queue: started, as Steam's drop does
        if (at === 0 && SE.run(() => store.CurrentViewingDownloadOverview.paused)) SE.run(() => api.EnableAllDownloads(true, client));
        return true;
      }
      const dir = to > from ? 1 : -1;
      let place = NaN;
      for (let at = to; at !== from && !(place >= 0); at -= dir) place = indexOf(items[at]);
      for (let at = to + dir; at >= 0 && at < items.length && !(place >= 0); at += dir) place = indexOf(items[at]);
      if (!Number.isInteger(place) || place < 0) return false;
      SE.run(() => api.SetQueueIndex(Number(appid), place, store?.CurrentViewingRemoteClientID));
      return true;
    }
    if (from < 0) return false;
    const name = to < from ? 'MoveAppUpdateUp' : 'MoveAppUpdateDown';
    if (typeof api[name] !== 'function') return false;
    for (let step = Math.abs(to - from); step > 0; step--) SE.run(() => api[name](Number(appid)));
    return true;
  }

  // "Download now": Steam's own handler on the row's Download button
  function downloadNow(item) {
    const button = item.querySelector('[data-se-dl-action="download"]');
    const handler = handlerOf(button) || handlerOf(clickTarget(button));
    if (handler) SE.run(() => handler({ type: 'click', target: button, currentTarget: button, preventDefault() {}, stopPropagation() {} }));
    else press(clickTarget(button));
  }

  // Keyboard: arrow keys move the row one place; up from another section, to Up Next's end
  function moveByKey(event) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const item = event.currentTarget.closest(ITEM);
    const items = rowsOf(item?.closest(QUEUE)?.querySelector(UP_NEXT));
    const from = items.indexOf(item);
    const up = event.key === 'ArrowUp';
    const to = from < 0 ? items.length : from + (up ? -1 : 1);
    if (!item || to < 0 || (from < 0 ? !up : to >= items.length)) return;
    event.preventDefault();
    moveInQueue(itemAppId(item), from, to, items);
  }

  // From the grip: lifts at once
  function startDrag(event) {
    if (event.button !== 0 || live.drag) return;
    event.preventDefault();
    event.stopPropagation();
    beginDrag(event.currentTarget.closest(ITEM), event, event.currentTarget);
  }

  function beginDrag(item, event, captor) {
    const section = item?.closest(SORT_SECTION);
    const page = item?.closest(PAGE_SELECTOR);
    const list = item?.closest(QUEUE);
    const upNext = list?.querySelector(UP_NEXT);
    if (!section || !page || !upNext || live.drag) return;
    const items = rowsOf(upNext);
    const rects = items.map((el) => el.getBoundingClientRect());
    const from = items.indexOf(item); // -1: from Scheduled or Unscheduled
    const origin = item.getBoundingClientRect();
    const gap = items.length > 1 ? Math.max(0, (rects[1].top - rects[0].bottom)) : 8;
    const listBox = list.getBoundingClientRect();
    const heroTop = page.querySelector('.se-dlh')?.getBoundingClientRect().top ?? Infinity;
    // What else slides down for a row from another section: all that lies between it and Up Next
    const between = [];
    if (from < 0) {
      for (let el = upNext.nextElementSibling; el && el !== section; el = el.nextElementSibling) between.push(el);
      const rows = rowsOf(section);
      between.push(...section.querySelectorAll(`:scope > .${C.SectionTitle}`), ...rows.slice(0, rows.indexOf(item)));
    }
    const upNextEnd = upNext.getBoundingClientRect().bottom;
    const titleEnd = upNext.querySelector(`.${C.SectionTitle}`)?.getBoundingClientRect().bottom ?? upNextEnd;
    const endTop = (rects.at(-1)?.bottom ?? titleEnd) + gap; // a row added after the last

    // The lifted card: a copy that floats above the page, so the scrolling queue cannot clip it
    // on its way to the transfer at the top. The original stays in the list as the landing slot.
    const ghost = item.cloneNode(true);
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    for (const name of ghost.getAttributeNames()) if (name.startsWith('data-rbd-')) ghost.removeAttribute(name);
    ghost.removeAttribute('tabindex');
    ghost.removeAttribute('role');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.setAttribute('data-se-dl-ghost', '');
    Object.assign(ghost.style, { left: `${origin.left}px`, top: `${origin.top}px`, width: `${origin.width}px` });
    section.append(ghost);

    live.drag = {
      item, items, rects, from, to: from, step: origin.height + gap, page, ghost, list, between, origin, upNextEnd, endTop,
      listTop: listBox.top, listBottom: listBox.bottom, heroTop, scroll: list.scrollTop, frame: 0,
      startY: event.clientY, y: event.clientY, pointerId: event.pointerId, captor, now: false,
    };
    SE.run(() => captor.setPointerCapture(event.pointerId));
    setAttr(item, 'data-se-dl-dragging', '1');
    setAttr(list, 'data-se-dl-sorting', '1');
    list.addEventListener('scroll', placeDrag, { passive: true });
    addEventListener('pointermove', moveDrag, true);
    addEventListener('pointerup', endDrag, true);
    addEventListener('pointercancel', cancelDrag, true);
    addEventListener('keydown', escapeDrag, true);
  }

  function moveDrag(event) {
    if (!live.drag || event.pointerId !== live.drag.pointerId) return;
    live.drag.y = event.clientY;
    placeDrag();
    if (!live.drag.frame) live.drag.frame = requestAnimationFrame(scrollAtEdge);
  }

  // Held near the list's top or bottom edge, the list scrolls on its own: Up Next can be far above
  const EDGE = 48;
  const EDGE_SPEED = 0.7; // px per ms, at the edge itself
  function scrollAtEdge(time) {
    const drag = live.drag;
    if (!drag) return;
    drag.frame = 0;
    const into = drag.now ? 0 : Math.max(0, drag.y - (drag.listBottom - EDGE)) - Math.max(0, drag.listTop + EDGE - drag.y);
    const last = drag.time;
    drag.time = into ? time : 0;
    if (!into) return;
    if (last) drag.list.scrollTop += Math.max(-1, Math.min(1, into / EDGE)) * EDGE_SPEED * Math.min(50, time - last);
    drag.frame = requestAnimationFrame(scrollAtEdge);
  }

  function placeDrag() {
    const drag = live.drag;
    if (!drag) return;
    const { item, items, rects, from, step, page, ghost, between, origin } = drag;
    const dy = drag.y - drag.startY;
    ghost.style.transform = `translateY(${dy}px)`;

    // Above the queue, over the transfer: download now
    drag.now = drag.y >= drag.heroTop && drag.y < drag.listTop;
    setAttr(page.querySelector('.se-dlh'), 'data-drop', drag.now ? '1' : null);
    setAttr(ghost, 'data-now', drag.now ? '1' : null);

    // Landing index: how many of the other cards' middles the lifted card's middle has passed,
    // both where they were when it lifted (the list may have scrolled since)
    const middle = origin.top + origin.height / 2 + dy + drag.list.scrollTop - drag.scroll;
    let to = 0;
    rects.forEach((rect, index) => {
      if (index !== from && middle > rect.top + rect.height / 2) to++;
    });
    const away = from < 0 && middle > drag.upNextEnd + step / 2; // still by its own section
    drag.to = drag.now || away ? from : to;

    // The others slide aside; the slot moves to where the card will land
    const entering = from < 0 && drag.to >= 0;
    items.forEach((el, index) => {
      let shift = 0;
      if (el === item) shift = (drag.to - from) * step;
      else if (from < 0) shift = entering && index >= drag.to ? step : 0;
      else if (index > from && index <= drag.to) shift = -step;
      else if (index < from && index >= drag.to) shift = step;
      el.style.transform = shift ? `translateY(${shift}px)` : '';
    });
    for (const el of between) el.style.transform = entering ? `translateY(${step}px)` : '';
    if (from < 0) item.style.transform = entering ? `translateY(${(rects[drag.to]?.top ?? drag.endTop) - origin.top}px)` : '';
  }

  function finishDrag(commit) {
    if (!live.drag) return;
    const { item, items, between, list, page, ghost, from, to, now, frame, captor, pointerId } = live.drag;
    live.drag = null;
    cancelAnimationFrame(frame);
    list.removeEventListener('scroll', placeDrag);
    removeEventListener('pointermove', moveDrag, true);
    removeEventListener('pointerup', endDrag, true);
    removeEventListener('pointercancel', cancelDrag, true);
    removeEventListener('keydown', escapeDrag, true);
    SE.run(() => captor.releasePointerCapture(pointerId));
    ghost.remove();
    setAttr(page.querySelector('.se-dlh'), 'data-drop', null);
    if (commit && now) downloadNow(item);
    else if (commit && to !== from) moveInQueue(itemAppId(item), from, to, items);
    // Settle back; Steam re-renders the new order
    setAttr(item, 'data-se-dl-dragging', null);
    setAttr(list, 'data-se-dl-sorting', null);
    for (const el of [...items, ...between, item]) el.style.transform = '';
  }

  const endDrag = (event) => live.drag && event.pointerId === live.drag.pointerId && finishDrag(true);
  const cancelDrag = () => finishDrag(false);
  const escapeDrag = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      finishDrag(false);
    }
  };

  // The whole card drags too (past a few pixels, so a click is still a click). Steam's own drag
  // on queue cards stays off: it would run alongside this one and drop on targets this layout
  // hides. Listening on the window, in capture, gets ahead of Steam's handlers.
  const DRAG_SLOP = 5;
  let pending = null;
  const NATIVE_DRAG_EVENTS = ['dragstart', 'mousedown', 'pointerdown', 'touchstart'];

  const holdNativeDrag = (event) => {
    const target = event.target;
    const item = target instanceof Element && target.closest(`${SORT_SECTION} ${ITEM}`);
    if (!item || item.hasAttribute('data-se-dl-ghost')) return;
    if (target.closest('.se-dl-grip, [data-se-dl-action], [data-se-dl-bar]')) return;
    if (event.type === 'dragstart' || event.type === 'mousedown') event.preventDefault();
    event.stopPropagation();
    if (event.type === 'pointerdown' && event.button === 0 && !live.drag && item.querySelector('.se-dl-grip')) {
      pending = { item, x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    }
  };

  const watchPending = (event) => {
    if (!pending || event.pointerId !== pending.pointerId) return;
    if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) < DRAG_SLOP) return;
    const { item, y } = pending;
    pending = null;
    beginDrag(item, { clientY: y, pointerId: event.pointerId }, item);
    moveDrag(event);
  };
  const dropPending = () => {
    pending = null;
  };

  Object.assign(ns, { NATIVE_DRAG_EVENTS, SORT_SECTION, dropPending, finishDrag, holdNativeDrag, rbdHandles, syncGrips, watchPending });
})(window.__se);
