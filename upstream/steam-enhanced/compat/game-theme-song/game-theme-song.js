/*
 * Game Theme Song (github.com/BambooFury/Game-Theme-Song): its window, paired with
 * game-theme-song.css. (Its play bar button is named by client/game-page/play-bar.js.)
 *
 * The window is a Steam dialog titled "Game Theme Song" whose parts carry inline styles and
 * hardly any classes, so this names them for the CSS:
 *
 *   form > [data-se-gts-root] > div
 *     tabs (.se-seg, four buttons, the chosen one aria-pressed)
 *     div > div > [data-se-gts-page="now | settings | downloaded | custom"]
 *
 * A part is told by its place and by what it holds, never by its words (the plugin follows
 * Steam's language). The plugin's Material icons get the theme's by their shape; one this doesn't
 * know keeps its own.
 */
((SE) => {
  const KEY = '__seGameThemeSong';
  window[KEY]?.destroy?.();
  if (document.title !== 'Game Theme Song') return;

  const WINDOW = 'data-se-gts';
  const ROOT = 'data-se-gts-root';
  const PAGE = 'data-se-gts-page';
  const PART = 'data-se-gts-part';
  const ICON = 'data-se-gts-icon';
  const MARKS = [ROOT, PAGE, PART, ICON];
  const TABS = [
    ['now', 'music'],
    ['settings', 'settings'],
    ['downloaded', 'install'],
    ['custom', 'library'],
  ];

  // The start of each Material icon's outline (react-icons/md)
  const SHAPES = [
    [/^m?6 18l? ?8\.5-6/i, 'refresh'], // MdSkipNext: "Find another"
    [/^M6 6h12v12H6/, 'stop'],
    [/^M12 2C6\.48 2 2 6\.48/, 'check-circle'],
    [/^M15\.5 14h-/, 'search'],
    [/^M14 2H6c-1\.1/, 'folder'], // MdUploadFile: picks a file
    [/^M6 19c0 1\.1/, 'trash'],
    [/^M12 3v10\.55/, 'music'],
  ];

  const iconOf = (svg) => {
    for (const path of svg.querySelectorAll('path')) {
      const d = path.getAttribute('d') || '';
      const hit = SHAPES.find(([shape]) => shape.test(d));
      if (hit) return hit[1];
    }
    return null;
  };

  const part = (el, name) => SE.attr(el, PART, name);

  // The large icon, a title and a line: "No game open", "Searching…", an empty list
  const markEmpty = (el) => part(el, el && el.firstElementChild?.querySelector(':scope > svg') ? 'empty' : null);

  // A search field: its label becomes the field's placeholder (the label stays for a screen reader)
  function markSearch(page) {
    for (const group of page.querySelectorAll('.DialogInputLabelGroup')) {
      part(group, 'search');
      const input = group.querySelector('input');
      const label = group.querySelector('.DialogLabel')?.textContent.trim();
      if (input && label) SE.mark(input, 'placeholder', label);
    }
  }

  function markNow(page) {
    for (const child of page.children) {
      if (!child.matches('.DialogHeader, .DialogBody')) markEmpty(child);
    }
    for (const child of page.querySelectorAll(':scope > .DialogBody > div:not([class])')) {
      const buttons = child.querySelectorAll(':scope > button');
      if (!buttons.length) {
        part(child, child.firstElementChild ? 'bar' : 'error');
        continue;
      }
      part(child, 'actions');
      // "Keep this song" stands before "Set custom song"; with a file input between, that one
      // is "Set default song"
      const keep = child.querySelector(':scope > input') ? null : buttons[buttons.length - 2];
      for (const button of buttons) part(button, button === keep ? 'primary' : null);
    }
  }

  function markSettings(page) {
    for (const child of page.children) {
      if (!child.matches(`.${SE.C.Field}`)) part(child, 'block');
    }
  }

  function markDownloaded(page) {
    const body = page.querySelector(':scope > .DialogBody');
    part(body?.querySelector(':scope > div:not([class])'), 'list');
    part(body?.querySelector(':scope > button'), 'clear');
  }

  function markCustom(page) {
    const [head, tools, list] = page.children;
    part(head, 'head');
    part(tools, 'tools');
    part(list, 'list');
    // The search's error: the one line there with an icon of its own
    for (const child of tools?.children || []) {
      if (child.matches('div:not([class])')) part(child, 'error');
    }
    for (const child of list?.children || []) {
      if (child.matches(`.${SE.C.Field}`)) continue;
      markEmpty(child);
      if (!child.hasAttribute(PART)) part(child, 'note');
    }
  }

  const MARKERS = { now: markNow, settings: markSettings, downloaded: markDownloaded, custom: markCustom };

  function update() {
    const root = document.querySelector('.DialogContent_InnerWidth > form > div');
    const frame = root?.firstElementChild;
    const tabs = frame?.firstElementChild;
    const buttons = [...(tabs?.querySelectorAll(':scope > button') || [])];
    if (buttons.length !== TABS.length) return;

    SE.mark(root, ROOT);
    tabs.classList.add('se-seg');
    part(tabs, 'tabs');
    // The plugin shows the chosen tab at full opacity, the rest faded
    const chosen = buttons.findIndex((button) => Number(button.style.opacity) === 1);
    buttons.forEach((button, i) => {
      SE.mark(button, 'aria-pressed', String(i === chosen));
      SE.attr(button.querySelector(':scope > svg'), ICON, TABS[i][1]);
    });

    const page = frame.children[1]?.firstElementChild?.firstElementChild;
    const name = TABS[chosen]?.[0];
    if (!page || !name) return;
    SE.mark(page, PAGE, name);
    MARKERS[name](page);
    markSearch(page);
    for (const svg of page.querySelectorAll('svg')) {
      if (!svg.closest('.DialogCheckbox')) SE.attr(svg, ICON, iconOf(svg));
    }
  }

  SE.mark(document.documentElement, WINDOW);
  // sync: marked before the paint, so a tab never shows in the plugin's look first
  const watcher = SE.watch(update, { sync: true });
  update();

  window[KEY] = {
    destroy() {
      watcher.disconnect();
      const tabs = document.querySelector(`[${PART}="tabs"]`);
      tabs?.classList.remove('se-seg');
      tabs?.querySelectorAll('button').forEach((button) => SE.unmark(button, 'aria-pressed'));
      document.querySelectorAll(`[${PART}="search"] input`).forEach((input) => SE.unmark(input, 'placeholder'));
      for (const name of MARKS) document.querySelectorAll(`[${name}]`).forEach((el) => SE.unmark(el, name));
      SE.unmark(document.documentElement, WINDOW);
      delete window[KEY];
    },
  };
})(window.__se);
