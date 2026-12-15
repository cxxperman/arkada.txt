/*
 * Navigation, part 3 of 6 (window.__seNavParts; client/navigation/title-bar-search.js names the
 * parts): the command center, the panel under the title bar's search (the Search setting).
 * ns.commands: show(field, input) opens it or redraws it for what's typed, key(event) is the
 * field's keydown, left() its blur, close().
 *
 * Focus never leaves the field: the panel can be a popup window (over a Store or Community page),
 * which takes none. So the keys come from the field, the row they're on is marked
 * (data-se-active), and a press on the panel doesn't blur it.
 * Keys: Up and Down move, Enter opens, Ctrl+Enter plays or installs, Esc clears then closes.
 */
((SE) => {
  const ns = window.__seNavParts;
  if (!ns) return;
  const { run, t } = SE;

  const SHEETS = ['core/scrollbars.css', 'client/navigation/command-center.css'];
  const GAP = 6;
  const WIDTH_MIN = 440;
  const HEIGHT_MAX = 560;
  const LIST_ID = 'se-cmd-list';
  const HOLD_MS = 500; // how long after opening, or a key, a web page can take the focus (left())
  const BACK_MS = 300; // how long that focus has to come back

  let layer = null; // the open panel (SE.layer.panel)
  let box = null; // its root, kept across redraws
  let find = null; // what it searches, read as it opens
  let field = null;
  let input = null;
  let rows = []; // [{ row, node }], top to bottom
  let active = 0;
  let over = false; // the pointer is on the panel
  let frame = 0;
  let heldAt = -Infinity; // when the field was last opened or typed in
  let backTimer = 0;

  const isOpen = () => Boolean(layer && !layer.released);

  /* ---------- Drawing ---------- */

  const make = (doc, tag, className, text) => {
    const node = doc.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  // The name with what was typed marked: the text as a whole, else each word where a word starts
  function drawName(node, label, typed) {
    const low = label.toLowerCase();
    const text = typed.trim().toLowerCase();
    const spans = [];
    if (text && low.length === label.length) {
      const at = low.indexOf(text);
      if (at >= 0) spans.push([at, at + text.length]);
      else {
        for (const part of text.split(/\s+/)) {
          const start = low.startsWith(part) ? 0 : low.indexOf(` ${part}`) + 1;
          if (start || low.startsWith(part)) spans.push([start, start + part.length]);
        }
      }
    }
    let done = 0;
    for (const [from, to] of spans.sort((a, b) => a[0] - b[0])) {
      if (from < done) continue;
      node.append(label.slice(done, from), make(node.ownerDocument, 'mark', '', label.slice(from, to)));
      done = to;
    }
    node.append(label.slice(done));
  }

  function drawPicture(doc, row) {
    const tile = make(doc, 'span', 'se-cmd-tile');
    tile.setAttribute('aria-hidden', 'true');
    const glyph = () => {
      tile.style.setProperty('--se-cmd-icon', `var(${row.icon || '--se-icon-link'})`);
      tile.setAttribute('data-glyph', '');
    };
    if (row.face) {
      tile.dataset.state = row.face.state;
      if (row.face.avatar) {
        const img = doc.createElement('img');
        img.alt = '';
        img.addEventListener('error', () => img.replaceWith(make(doc, 'b', '', row.face.initials)), { once: true });
        img.src = row.face.avatar;
        tile.append(img);
      } else tile.append(make(doc, 'b', '', row.face.initials));
    } else if (row.art?.length) {
      const img = SE.art.img(row.art, '', () => {
        img.remove();
        glyph();
      });
      tile.append(img);
    } else glyph();
    return tile;
  }

  function drawRow(doc, row, index, typed) {
    const node = make(doc, 'div', 'se-cmd-row');
    node.id = `${LIST_ID}-${index}`;
    node.setAttribute('role', 'option');
    node.dataset.row = index;
    const words = make(doc, 'span', 'se-cmd-words');
    const name = make(doc, 'span', 'se-cmd-name');
    drawName(name, row.label, typed);
    words.append(name);
    if (row.sub) words.append(make(doc, 'span', 'se-cmd-sub', row.sub));
    node.append(drawPicture(doc, row), words);
    if (row.action) {
      const action = make(doc, 'span', 'se-cmd-action', row.action.label);
      action.title = 'Ctrl+Enter';
      node.append(action);
    } else if (row.verb) node.append(make(doc, 'span', 'se-cmd-verb', row.verb));
    const key = make(doc, 'kbd', 'se-cmd-key', 'Enter');
    key.setAttribute('aria-hidden', 'true');
    node.append(key);
    return node;
  }

  function draw() {
    if (!box) return;
    const doc = box.ownerDocument;
    const typed = input.value;
    rows = [];
    const nodes = [];
    for (const group of find(typed)) {
      const section = make(doc, 'div', 'se-cmd-group');
      section.setAttribute('role', 'group');
      section.setAttribute('aria-label', group.title);
      const title = make(doc, 'div', 'se-cmd-title', group.title);
      title.setAttribute('aria-hidden', 'true');
      section.append(title);
      for (const row of group.rows) {
        const node = drawRow(doc, row, rows.length, typed);
        rows.push({ row, node });
        section.append(node);
      }
      nodes.push(section);
    }
    box.replaceChildren(...nodes);
    box.scrollTop = 0;
    light(0);
  }

  function light(index, { scroll = false } = {}) {
    active = index;
    rows.forEach(({ node }, at) => {
      SE.attr(node, 'data-se-active', at === index ? '' : null);
      node.setAttribute('aria-selected', String(at === index));
    });
    const node = rows[index]?.node;
    if (scroll) node?.scrollIntoView({ block: 'nearest' });
    // A row in a popup window is another document's: the field can't name it
    SE.attr(input, 'aria-activedescendant', node?.ownerDocument === document ? node.id : null);
  }

  /* ---------- Opening and closing ---------- */

  const rowAt = (event) => event.target.closest?.('.se-cmd-row');

  function build(container) {
    const doc = container.ownerDocument;
    box = make(doc, 'div', 'se-cmd');
    box.id = LIST_ID;
    box.setAttribute('role', 'listbox');
    box.setAttribute('aria-label', t('Search'));
    const at = field.getBoundingClientRect();
    box.style.setProperty('--se-cmd-w', `${Math.round(Math.max(at.width, WIDTH_MIN))}px`);
    box.style.setProperty('--se-cmd-h', `${Math.round(Math.min(HEIGHT_MAX, innerHeight - at.bottom - 4 * GAP))}px`);
    box.addEventListener('pointerdown', (event) => event.preventDefault());
    box.addEventListener('mousedown', (event) => event.preventDefault()); // this one keeps the focus
    // A move, not a hover: rows redrawn under a still pointer don't take the keys' place
    box.addEventListener('pointermove', (event) => {
      over = true;
      const index = Number(rowAt(event)?.dataset.row ?? -1);
      if (index >= 0 && index !== active) light(index);
    });
    box.addEventListener('pointerleave', () => {
      over = false;
      if (document.activeElement !== input || !document.hasFocus()) close();
    });
    box.addEventListener('click', (event) => {
      const index = Number(rowAt(event)?.dataset.row ?? -1);
      if (index >= 0) choose(index, Boolean(event.target.closest('.se-cmd-action')));
    });
    container.append(box);
    draw();
    return () => {
      box = null;
    };
  }

  // Under the field, centred on it when the panel is the wider
  const under = (width) => {
    const at = field.getBoundingClientRect();
    return { left: at.left + (at.width - width) / 2, top: at.bottom + GAP };
  };

  function show(bar, from) {
    field = bar;
    input = from;
    if (isOpen()) {
      // One redraw a frame, however fast the typing
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        draw();
      });
      return;
    }
    find = ns.commandSource().find;
    over = false;
    layer = SE.layer?.panel({ sheets: SHEETS, room: true, avoid: field }) || null;
    if (!layer) return;
    for (const [name, value] of [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-controls', LIST_ID], ['aria-expanded', 'true']]) {
      input.setAttribute(name, value);
    }
    addEventListener('resize', close);
    heldAt = performance.now();
    layer.show(under, build);
  }

  function close() {
    if (!layer) return;
    const open = layer;
    layer = null;
    cancelAnimationFrame(frame);
    clearTimeout(backTimer);
    frame = 0;
    rows = [];
    find = null;
    removeEventListener('resize', close);
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    open.release();
    ns.search.clearField();
  }

  // Done with the field: its blur closes the panel
  function leave() {
    over = false;
    input.blur();
    close();
  }

  function choose(index, second = false) {
    const row = rows[index]?.row;
    if (!row) return;
    const go = (second && row.action?.run) || row.run;
    leave();
    run(go);
  }

  /* ---------- The field ---------- */

  function key(event) {
    heldAt = performance.now();
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!input.value) {
        leave();
        return;
      }
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step && event.key !== 'Enter') return;
    event.preventDefault();
    if (!isOpen()) {
      show(field, input);
      return;
    }
    // What's lit must answer what's typed: a redraw still waiting runs first
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      draw();
    }
    if (step) {
      if (rows.length) light((active + step + rows.length) % rows.length, { scroll: true });
    } else choose(active, event.ctrlKey || event.metaKey);
  }

  /*
   * Over a Store or Community page, the page takes the focus ~200 ms after a popup window opens
   * (popup-layer.js raise()), and again as one is resized for new results: the window blurs, the
   * field still its active element. Taken back, or the panel would close as it opens and the keys
   * go to the page. Focus that doesn't come back closes it, as any other blur does.
   */
  const takenByPage = () =>
    isOpen() && document.activeElement === input && performance.now() - heldAt < HOLD_MS && SE.browserShown();

  function takeBack() {
    clearTimeout(backTimer);
    backTimer = setTimeout(() => {
      run(() => SE.global('MainWindowBrowserManager').m_browser.SetFocus(false));
      run(() => window.SteamClient.Window.SetKeyFocus(true));
      input.focus({ preventScroll: true });
      backTimer = setTimeout(() => document.hasFocus() || leave(), BACK_MS);
    }, 0);
  }

  // Focus gone elsewhere, another window too (left out of the field, or coming back would open the
  // panel again). A press on the panel's own window can take it on the way to its click.
  function left() {
    if (takenByPage()) takeBack();
    else if (!over) leave();
  }

  ns.commands = { show, key, left, close };
})(window.__se);
