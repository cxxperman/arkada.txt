/*
 * The changelog dialog (changelog.css): the newest CHANGELOG.md entry, read from the installed
 * theme so the notes live in one place, over the main window in Steam's dialog frame
 * (__seMillenniumWindow.themeDialog): the mark, What's new and the version over its date, the
 * entry's summary, its changes under their area labels, a link to the full changelog on GitHub
 * and Got it. Opens by itself once after the theme updates to a new version (localStorage
 * se-changelog-seen; a first install only notes the version), once the window shows (the
 * startup cover and the splash gone), and from Theme settings' version line
 * (window.__seChangelog.open()).
 */
((SE) => {
  window.__seChangelog?.destroy();
  const SEEN = 'se-changelog-seen';
  const FULL = 'https://github.com/NVHT/Steam-Enhanced/blob/main/CHANGELOG.md';
  const FILE = document.currentScript?.src ? new URL('../../CHANGELOG.md', document.currentScript.src).href : null;

  /*
   * The newest entry: `## 1.6.6 · Nov 29, 2026`, a `>` summary, then `**Area**` labels each over
   * its `- ` items, up to the entry's end (`<br>`, or the next entry's anchor)
   */
  function parse(text) {
    const lines = text.split(/\r?\n/);
    const at = lines.findIndex((line) => /^## \d/.test(line));
    if (at < 0) return null;
    const [version, date = ''] = lines[at].slice(3).split('·').map((part) => part.trim());
    const entry = { version, date, summary: '', groups: [] };
    for (const line of lines.slice(at + 1)) {
      if (/^<br>|^<a name=|^<details>|^## /.test(line.trim())) break;
      const label = line.match(/^\*\*(.+)\*\*\s*$/);
      if (line.startsWith('>')) entry.summary += `${entry.summary ? ' ' : ''}${line.replace(/^>\s?/, '')}`;
      else if (label) entry.groups.push({ label: label[1], items: [] });
      else if (/^- /.test(line) && entry.groups.length) entry.groups.at(-1).items.push(line.slice(2));
    }
    return entry.version ? entry : null;
  }

  let request = null;
  const newest = () =>
    (request ??= FILE
      ? fetch(FILE, { cache: 'no-store' })
          .then((response) => (response.ok ? response.text() : ''))
          .then(parse)
          .catch(() => null)
      : Promise.resolve(null));

  // Markdown's inline marks as nodes: **bold**, `code`, [a link](…) as its words
  function inline(doc, text) {
    const frag = doc.createDocumentFragment();
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/);
    for (const part of parts) {
      if (!part) continue;
      let node;
      if (/^\*\*.+\*\*$/.test(part)) node = Object.assign(doc.createElement('b'), { textContent: part.slice(2, -2) });
      else if (/^`.+`$/.test(part)) node = Object.assign(doc.createElement('code'), { textContent: part.slice(1, -1) });
      else node = doc.createTextNode(part.replace(/^\[([^\]]+)\]\([^)]+\)$/, '$1'));
      frag.append(node);
    }
    return frag;
  }

  function draw(box, entry, close) {
    const doc = box.ownerDocument;
    const make = (tag, className, text) => {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    };

    const head = make('header', 'se-chlog-head');
    const mark = make('span', 'se-chlog-mark');
    mark.setAttribute('aria-hidden', 'true');
    const titles = make('div', 'se-chlog-titles');
    const title = make('h2', 'se-chlog-title', `Steam Enhanced ${entry.version}`);
    title.id = 'se-chlog-title';
    titles.append(make('div', 'se-chlog-eyebrow', "What's new"), title);
    head.append(mark, titles);
    if (entry.date) head.append(make('span', 'se-chlog-date', entry.date));
    box.setAttribute('aria-labelledby', title.id);

    const body = make('div', 'se-chlog-body');
    if (entry.summary) body.append(make('p', 'se-chlog-summary', entry.summary));
    for (const group of entry.groups) {
      const section = make('section', 'se-chlog-group');
      const list = make('ul', 'se-chlog-list');
      for (const item of group.items) {
        const row = make('li');
        row.append(inline(doc, item));
        list.append(row);
      }
      section.append(make('h3', 'se-chlog-label', group.label), list);
      body.append(section);
    }

    const foot = make('footer', 'se-chlog-foot');
    const full = make('button', 'se-chlog-full', 'Full changelog');
    full.type = 'button';
    full.addEventListener('click', () => {
      SE.steamCall('System', 'OpenInSystemBrowser', `${FULL}#v${entry.version.replace(/\./g, '-')}`);
    });
    const ok = make('button', 'se-chlog-ok', 'Got it');
    ok.type = 'button';
    ok.addEventListener('click', close);
    foot.append(full, ok);

    box.append(head, body, foot);
    ok.focus({ preventScroll: true });
  }

  let open = null; // the dialog on screen
  function show() {
    if (open) return true;
    const dialogs = window.__seMillenniumWindow?.themeDialog;
    if (!dialogs) return false;
    newest().then((entry) => {
      if (!entry || open) return;
      open = dialogs('se-chlog', (box, close) => {
        draw(box, entry, close);
        return () => {
          open = null;
        };
      });
    });
    return true;
  }

  const seen = () => {
    try {
      return localStorage.getItem(SEEN);
    } catch {
      return null; /* storage refused: treated as a first install, nothing shown */
    }
  };
  const note = (version) => {
    try {
      localStorage.setItem(SEEN, version);
    } catch { /* storage refused: the dialog may show again next start */ }
  };

  // The window shown: the loader's startup cover lifted (data-se-styled) and the splash gone
  const root = document.documentElement;
  const shown = () => root.hasAttribute('data-se-styled') && !document.getElementById('se-entrance');
  let watcher = null;
  let alive = true;

  SE.themeVersion?.().then((version) => {
    if (!version || !alive) return;
    const last = seen();
    if (last === version) return;
    note(version);
    if (!last) return; // a first install: nothing changed for this user
    const go = () => {
      watcher?.disconnect();
      watcher = null;
      SE.settled(() => alive && show());
    };
    if (shown()) return go();
    // Its own observer, on <html> only, until the window shows: the cover's mark and the splash
    // live there, outside the shared observer's <body>
    watcher = new MutationObserver(() => shown() && go());
    watcher.observe(root, { attributes: true, attributeFilter: ['data-se-styled'], childList: true });
  });

  window.__seChangelog = {
    open: show,
    destroy() {
      alive = false;
      watcher?.disconnect();
      open?.close();
      open = null;
      delete window.__seChangelog;
    },
  };
})(window.__se);
