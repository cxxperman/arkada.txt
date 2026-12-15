/*
 * Part of the Friends dock (main.js): the chat flyout moved and sized (Friends › Chat placement,
 * Movable). Drag a chat's header to move it, an edge or corner to size it; double-click the
 * header puts it back beside the dock.
 *
 * Kept in localStorage (KEY) as the chat's distance from the window's right and bottom edges and
 * its size, in px, so it keeps its place from the window's bottom right as the window resizes;
 * fitted into the window as it's used. The Library's chat reads it through the dock's chat
 * variables (friends-dock-chat.css); over a Store or Community page its window is placed from the
 * same rect (chat-popup.js measureChat). The grips go wherever the chat's buttons go: the dock, or
 * the chat's own window.
 */
((SE) => {
  const ns = window.__seFriendsDockParts;
  if (!ns) return;
  ns.chatFrame?.destroy(); // run again (a dev reload): the last run's grips and listeners go
  const { dock, live, state } = ns;
  const { run } = SE;

  const KEY = 'se-chat-frame';
  const MIN_W = 320;
  const MIN_H = 280;
  const DRAG_PX = 4; // a press on the header that moves less is a click
  const HEADER = '.se-chat-head, .chatRoomGroupHeader, .chatHeader, .ChatTabs';
  const CONTROL = 'button, a, input, textarea, select, [role="button"], [contenteditable], .se-fd-chat-back';
  const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

  const movable = () => SE.settings?.get('chat-frame') === 'movable';

  function read() {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY));
      return ['right', 'bottom', 'width', 'height'].every((k) => Number.isFinite(kept?.[k])) ? kept : null;
    } catch {
      return null; /* storage refused or unreadable: none kept */
    }
  }
  let kept = read();

  // A rect fitted into the main window, the dock's edge from it on every side but the bottom
  function fit(frame) {
    const edge = parseFloat(getComputedStyle(dock).getPropertyValue('--se-chat-edge')) || 0;
    const width = Math.round(Math.max(Math.min(MIN_W, innerWidth - edge * 2), Math.min(frame.width, innerWidth - edge * 2)));
    const height = Math.round(Math.max(Math.min(MIN_H, innerHeight - edge), Math.min(frame.height, innerHeight - edge)));
    return {
      width,
      height,
      right: Math.round(Math.max(edge, Math.min(frame.right, innerWidth - width - edge))),
      bottom: Math.round(Math.max(0, Math.min(frame.bottom, innerHeight - height - edge))),
    };
  }

  // The chat's rect in the main window while one is kept and the setting is Movable, else null
  const rect = () => (movable() && kept ? fit(kept) : null);

  // The dock's chat variables follow the rect (friends-dock-chat.css), or go back to its own
  function apply() {
    const frame = rect();
    const px = (value) => (frame ? `${value}px` : null);
    SE.cssVar(dock, '--se-chat-right', px(frame?.right));
    SE.cssVar(dock, '--se-chat-bottom', px(frame?.bottom));
    SE.cssVar(dock, '--se-chat-width', px(frame?.width));
    SE.cssVar(dock, '--se-chat-group-width', px(frame?.width));
    SE.cssVar(dock, '--se-chat-max-height', px(frame?.height));
    SE.cssVar(dock, '--se-chat-height-clearance', frame ? '0px' : null);
    grips.hidden = !movable();
  }

  // A new rect, shown at once: the Library's chat by its variables, a page's chat by its window
  function show() {
    apply();
    const entry = live.chatPopup;
    if (entry?.node && !entry.restored && !entry.closed) {
      const minimized = dock.dataset.chatMinimized === '1';
      ns.resizeChatPopup(entry, minimized, ns.chatGeometry(minimized));
    }
  }

  function store() {
    try {
      if (kept) localStorage.setItem(KEY, JSON.stringify(kept));
      else localStorage.removeItem(KEY);
    } catch { /* storage refused (full or blocked): kept until Steam restarts */ }
  }

  // Where the chat is now, kept or beside the dock (measured as chat-popup.js places it)
  function current() {
    const frame = rect();
    if (frame) return frame;
    const { left, top, width, height } = ns.chatGeometry(false);
    return { right: innerWidth - left - width, bottom: innerHeight - top - height, width, height };
  }

  /*
   * A press to move the chat (no edge) or size it (an edge's letters). Follows the pointer in
   * screen pixels, so it holds while the chat's own window moves under it; a move waits for the
   * main window's next frame. A header press starts only once it has moved DRAG_PX.
   */
  function press(event, edge) {
    if (!movable() || event.button !== 0 || !event.isPrimary || dock.dataset.chatMinimized === '1') return;
    const target = event.currentTarget;
    const doc = target.ownerDocument;
    const startX = event.screenX;
    const startY = event.screenY;
    let from = null;
    let last = null;
    let frame = 0;

    const step = () => {
      frame = 0;
      const dx = last.screenX - startX;
      const dy = last.screenY - startY;
      const next = { ...from };
      if (!edge) {
        next.right = from.right - dx;
        next.bottom = from.bottom - dy;
      } else {
        if (edge.includes('w')) next.width = Math.max(MIN_W, from.width - dx);
        if (edge.includes('e')) {
          next.width = Math.max(MIN_W, from.width + dx);
          next.right = from.right - (next.width - from.width);
        }
        if (edge.includes('n')) next.height = Math.max(MIN_H, from.height - dy);
        if (edge.includes('s')) {
          next.height = Math.max(MIN_H, from.height + dy);
          next.bottom = from.bottom - (next.height - from.height);
        }
      }
      kept = fit(next);
      show();
    };
    const begin = () => {
      from = current();
      // A header press may have started a text selection before it became a drag
      run(() => doc.getSelection().removeAllRanges());
      run(() => target.setPointerCapture(event.pointerId));
      SE.attr(grips, 'data-dragging', '');
    };
    const move = (moved) => {
      if (moved.pointerId !== event.pointerId) return;
      if (!from) {
        if (Math.hypot(moved.screenX - startX, moved.screenY - startY) < DRAG_PX) return;
        begin();
      }
      moved.preventDefault();
      last = moved;
      frame ||= requestAnimationFrame(step);
    };
    const end = (ended) => {
      if (ended.pointerId !== event.pointerId) return;
      doc.removeEventListener('pointermove', move, true);
      doc.removeEventListener('pointerup', end, true);
      doc.removeEventListener('pointercancel', end, true);
      drags.delete(stop);
      if (frame) {
        cancelAnimationFrame(frame);
        step();
      }
      SE.attr(grips, 'data-dragging', null);
      if (from) store();
    };
    const stop = () => end({ pointerId: event.pointerId });
    drags.add(stop);
    doc.addEventListener('pointermove', move, true);
    doc.addEventListener('pointerup', end, true);
    doc.addEventListener('pointercancel', end, true);
    if (edge) {
      event.preventDefault();
      begin();
    }
  }
  const drags = new Set();

  const onHeader = (event) => {
    const header = event.target.closest?.(HEADER);
    return Boolean(header && !event.target.closest(CONTROL));
  };

  // The header's presses and double-click, on a chat root (the dock's Steam host, the chat window's shell)
  function attach(root) {
    const down = (event) => {
      if (onHeader(event)) press(event, '');
    };
    const reset = (event) => {
      if (!movable() || !kept || !onHeader(event)) return;
      kept = null;
      store();
      show();
    };
    root.addEventListener('pointerdown', down);
    root.addEventListener('dblclick', reset);
    return () => {
      root.removeEventListener('pointerdown', down);
      root.removeEventListener('dblclick', reset);
    };
  }

  // The edges and corners: a box over the chat's (friends-dock-chat-rail.css), shown while Movable
  const grips = document.createElement('div');
  grips.className = 'se-fd-chat-grips';
  grips.setAttribute('aria-hidden', 'true');
  for (const edge of EDGES) {
    const grip = document.createElement('div');
    grip.className = 'se-fd-chat-grip';
    grip.dataset.edge = edge;
    grip.addEventListener('pointerdown', (event) => press(event, edge));
    grips.append(grip);
  }
  // Beside the chat's buttons when they're placed already (run again); else main.js places it
  if (ns.chatBack.parentNode) ns.chatBack.before(grips);

  const detachHost = attach(ns.steamHost);
  // Movable on or off, or the window resized: the chat refitted
  const offSettings = SE.settings?.on(() => {
    if (!state.destroyed) show();
  });
  const onResize = () => {
    if (rect()) show();
  };
  addEventListener('resize', onResize);
  apply();

  ns.chatFrame = {
    grips,
    rect,
    attach,
    destroy() {
      for (const stop of [...drags]) stop();
      detachHost();
      offSettings?.();
      removeEventListener('resize', onResize);
      grips.remove();
      for (const name of ['--se-chat-right', '--se-chat-bottom', '--se-chat-width', '--se-chat-group-width', '--se-chat-max-height', '--se-chat-height-clearance']) {
        SE.cssVar(dock, name, null);
      }
    },
  };
})(window.__se);
