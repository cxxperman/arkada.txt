/*
 * The theme's settings menu (SE.settingsMenu), for controls that stay open and need focus (rows
 * that run and close go in the action menu, SE.layer.menu): one at a time, over the page by
 * the button that opened it (the title bar's Home switch, a Home panel's ⋯), in the theme's
 * menu language (the game-type menu, client/navigation/sidebar-icons.css): a header (the
 * title, a control at its right if given), rows that light up on hover with a mark at their
 * end, Reset as the last row. Styled by client/shared/popups/menu.css; the picker
 * (client/shared/popups/picker.js) draws in the same classes and SE.placePop places both.
 * It closes on Escape, a click outside or its button again; every change applies at once.
 *   SE.settingsMenu  { open, close, place, repaint, height(), side() } and the row builders.
 * A row the caller can use:
 *   segment()     a label and a segmented control (data-set / data-val)
 *   open(anchor, { label, title, head, paint, foot, side, onClick })
 *     head()         markup at the title's right (a segmented control), repainted with the body
 *     paint()        the body's markup, called on open and on repaint()
 *     onClick(e)     a click inside
 *     onKeyDown(e), onMouseDown(e)  a key or a press inside (a list the caller lets you reorder)
 *     foot           rows in the footer (markup, painted once)
 *     side           'below' or 'above' its button, when it takes a popup's place (placePop)
 * Over a Store or Community page (a native view over the window, which nothing in the page can
 * draw above) it opens in a popup layer window instead (SE.layer.panel, client/shared/popups/
 * popup-layer-panel.js), placed and sized by that window; a popup window never takes focus, so
 * the main window still hears Escape and a click elsewhere in it closes the menu.
 */
((SE) => {
  if (SE.settingsMenu) return;

  const esc = SE.esc;

  let menu = null;
  let anchor = null;
  let opts = null;
  // Below or above its button, kept while open (placePop)
  let side = null;
  // Its popup layer window over a browser page (null in the page), and the watch closing it with the page
  let layer = null;
  let pageGone = null;
  // The theme files styling it in a layer window, beside the base ones (tokens, fonts, icons)
  const SHEETS = ['core/motion.css', 'core/icons-ui-settings.css', 'client/shared/segmented.css', 'client/shared/popups/menu.css', 'client/shared/popups/picker.css'];
  const EDGE = 12; // its distance from the window's edges, as placePop keeps

  function closeMenu() {
    if (!menu && !layer) return;
    menu?.remove();
    menu = null;
    layer?.release();
    layer = null;
    pageGone?.disconnect();
    pageGone = null;
    opts = null;
    side = null;
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('resize', placeMenu);
    anchor?.setAttribute('aria-expanded', 'false');
    anchor = null;
  }

  function onOutside(e) {
    if (menu && !menu.contains(e.target) && !anchor?.contains(e.target)) closeMenu();
  }

  function onKey(e) {
    if (e.key !== 'Escape' || !menu) return;
    e.stopPropagation();
    const a = anchor;
    closeMenu();
    a?.focus();
  }


  function placeMenu() {
    if (!menu || !anchor?.isConnected) {
      closeMenu();
      return;
    }
    // A layer window places itself as the menu's size changes
    if (layer) return;
    side = SE.placePop(menu, anchor, side);
  }

  /** Repaint the body, keeping focus on the control that had it (by its data attribute). */
  function repaintMenu() {
    if (!menu) return;
    const active = menu.ownerDocument.activeElement;
    const d = active && menu.contains(active) ? active.dataset : {};
    const key = d.set ? `[data-set="${d.set}"][data-val="${d.val}"]`
      : d.act ? `[data-act="${d.act}"]`
      : d.panel ? `[data-panel="${d.panel}"]` : null;
    menu.querySelector('.se-mn-body').innerHTML = opts.paint();
    menu.querySelector('.se-mn-head').innerHTML = opts.head?.() || '';
    placeMenu();
    if (key) menu.querySelector(key)?.focus();
  }

  function openMenu(button, options) {
    if (menu && anchor === button) {
      closeMenu();
      return;
    }
    closeMenu();
    SE.picker?.close();
    anchor = button;
    opts = options;
    side = options.side || null;
    anchor.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey, true);
    addEventListener('resize', placeMenu);
    const build = (doc) => {
      const el = doc.createElement('div');
      el.className = 'se-mn';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', options.label);
      el.innerHTML =
        `<div class="se-mn-sum"><span class="se-mn-title">${esc(options.title)}</span><span class="se-mn-head"></span></div>` +
        '<div class="se-mn-body"></div>' +
        (options.foot ? `<div class="se-mn-foot">${options.foot}</div>` : '');
      el.addEventListener('click', (e) => opts?.onClick?.(e));
      el.addEventListener('keydown', (e) => opts?.onKeyDown?.(e));
      el.addEventListener('mousedown', (e) => opts?.onMouseDown?.(e));
      return el;
    };
    layer = SE.browserShown() ? SE.layer?.panel({ sheets: SHEETS, room: true, avoid: button }) || null : null;
    if (!layer) {
      menu = build(document);
      menu.classList.add('se-placed');
      document.body.appendChild(menu);
      repaintMenu();
      menu.querySelector('[data-on], button')?.focus();
      return;
    }
    // Below its button, its right edge on the button's (the layer keeps it inside the window);
    // built once the window is ready, which can be after this returns
    const r = button.getBoundingClientRect();
    const own = layer;
    own.show({ right: r.right, top: r.bottom + SE.placePop.gap }, (container) => {
      if (layer !== own) return null;
      menu = build(container.ownerDocument);
      // .se-placed's look without its place, nor its caps by the window's size (the layer window
      // takes the menu's size, so those would hold it at the window's first one)
      menu.style.cssText = `display: flex; flex-direction: column; box-sizing: border-box; color: var(--se-text); max-height: ${innerHeight - r.bottom - SE.placePop.gap - EDGE}px`;
      container.append(menu);
      repaintMenu();
      return null;
    });
    // Gone with the page under it, or its window
    pageGone = SE.watch(() => (layer && !layer.released && SE.browserShown()) || closeMenu(), { throttle: 100 });
  }

  /* ---------- Rows ---------- */

  /** A segmented control alone: options [[value, text]], the one matching `value` on. */
  const segButtons = (key, label, options, value) =>
    `<div class="se-seg" role="group" aria-label="${esc(label)}">${options
      .map(([id, text]) => {
        const on = String(value) === String(id);
        return `<button type="button" data-set="${key}" data-val="${esc(id)}" aria-pressed="${on}"${on ? ' data-on' : ''}>${esc(text)}</button>`;
      })
      .join('')}</div>`;

  // A row's icon: a --se-icon-* name, drawn in the row's colour
  const icon = (name) => (name ? `<span class="se-mn-icon" style="--se-mn-icon: var(--se-icon-${name})"></span>` : '');

  /** A label (an icon before it if given) and a segmented control. */
  const segment = (key, label, options, value, iconName) =>
    `<div class="se-mn-field">${icon(iconName)}<span class="se-mn-label">${esc(label)}</span>${segButtons(key, label, options, value)}</div>`;

  SE.settingsMenu = {
    open: openMenu, close: closeMenu, place: placeMenu, repaint: repaintMenu,
    height: () => menu?.offsetHeight || 0, side: () => side,
    segment,
  };
})(window.__se);
