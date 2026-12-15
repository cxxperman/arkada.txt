/*
 * Emoticon picker: finds it and marks its parts for core/emoticon-picker.css.
 *
 * The picker's CSS module classes can't be relied on (they did not match the client), so it is
 * found by what it holds: emoticon or sticker images and a search field, in a box of popup size.
 * Runs in every window, as Steam may open it in a popup of its own; it does nothing where no
 * picker is open. Marks:
 * - data-se-epicker: the picker; data-se-epicker-frame: wrappers hugging it (Steam's slate
 *   popup frame), so only one card shows;
 * - data-se-epicker-part="tabs" | "search" | "body" | "preview": its children holding those, so
 *   the panel can be laid out anew (tabs, search, the emoticons: the child holding the most;
 *   Steam's hover preview: another child holding one, hidden as the footer stands in);
 * - data-se-epicker-strip and data-se-epicker-tab: the tab strip and its tabs (the strip's
 *   children drawn with an icon); data-se-active: the open tab, the one carrying a class more
 *   than its siblings, else the one under Steam's underline; data-se-epicker-name: a tab's name
 *   (Steam's tooltip), drawn as the tab; data-se-epicker-tabbed: two tabs or more;
 * - data-se-epicker-item: an emoticon or sticker tile (the outermost wrapper holding only it);
 * - data-se-epicker-search: the search field;
 * - data-se-label: a section title (short uppercase text), and the theme's label per game
 *   (.se-epicker-group) filing the emoticons by game; data-se-epicker-grouped: Steam's title of the
 *   list so filed, hidden;
 * - data-se-epicker-host: the outermost box (a frame, else the picker), shifted over the chat's
 *   emoji button (--se-epicker-shift, read once when it opens).
 * And adds a foot bar (.se-epicker-foot): the emoticon under the pointer (else the last one),
 * its :code: and its game; and, with two sections or more,
 * a rail (.se-epicker-rail; data-se-epicker-railed on the picker): a button per section label, a
 * game's icon (else its first emoticon), jumping to it, the one in view marked (an
 * IntersectionObserver on the labels: no layout read on scroll); data-se-epicker-recent: the
 * Recent section's label, a clock before it.
 * The filing by game is emoticon-picker-games.js, listed before this file.
 */
((SE) => {
  window.__seEmoticonPicker?.destroy();
  const createGames = window.__seEmoticonPickerParts?.games;
  if (!document.body || !createGames) return;
  /* Toasts and the gamepad UIs never hold the desktop picker (Big Picture draws its own) */
  if (/^(?:notificationtoasts_|Steam Big Picture Mode$|QuickAccess_|MainMenu_)/.test(document.title)) return;

  const ART = 'img[src*="emoticon" i], img[src*="sticker" i]';
  const ROOT = 'data-se-epicker';
  const FRAME = 'data-se-epicker-frame';
  const PART = 'data-se-epicker-part';
  const STRIP = 'data-se-epicker-strip';
  const TAB = 'data-se-epicker-tab';
  const ITEM = 'data-se-epicker-item';
  const ACTIVE = 'data-se-active';
  const LABEL = 'data-se-label';
  const SEARCH = 'data-se-epicker-search';
  const SEARCH_BOX = 'data-se-epicker-search-box';
  const HOST = 'data-se-epicker-host';
  const TIP = 'data-se-epicker-tip';
  const TABBED = 'data-se-epicker-tabbed';
  const GROUPED = 'data-se-epicker-grouped';
  const RAILED = 'data-se-epicker-railed';
  const LIST = 'data-se-epicker-list';
  const RECENT = 'data-se-epicker-recent';
  const RECENT_TAB = 'data-se-epicker-recent-tab';
  const SWITCHING = 'data-se-epicker-switching';
  const RECENTS = 'se-epicker-recents';
  const TAB_NAME = 'data-se-epicker-name';
  // The picker's own marks; ACTIVE and LABEL are shared names, so only the nodes marked here
  // (sharedMarks) lose them on destroy
  const ATTRS = [ROOT, FRAME, PART, STRIP, TAB, ITEM, SEARCH, SEARCH_BOX, HOST, TIP, TABBED, GROUPED, RAILED, TAB_NAME, LIST, RECENT, RECENT_TAB, SWITCHING];
  const sharedMarks = new Set();
  const FOOT = 'se-epicker-foot';
  const RAIL = 'se-epicker-rail';
  const rails = new Map(); // picker → { key, observer }
  const EDGE = 8;
  /* Emoticons in chat lines and reactions, never in a picker */
  const MESSAGES = '.ChatMessageBlock, .msg, .chatHistory';
  const ROOT_CLIMB = 10;
  const FRAME_CLIMB = 3;
  const FRAME_SLACK = 16;
  const MAX_W = 720;
  const MAX_H = 760;
  const ART_LIMIT = 400;
  const LABEL_LIMIT = 300;
  const LABEL_MAX_LENGTH = 48;
  const checkedLabels = new WeakSet();
  /* Images known not to be in a picker (chat messages): skipped on later passes */
  const elsewhere = new WeakSet();

  const fits = (r) => r.width > 0 && r.width <= MAX_W && r.height <= MAX_H;
  const hasOwnText = (el) => [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim());

  /*
   * From an emoticon image up to the box that also holds the search field, at popup size.
   * An image whose boxes outgrow a popup before reaching one (a chat message) is remembered.
   */
  const pickerOf = (img) => {
    // A chat message's, or the theme's own (a web page's theme markup carries [data-se-own]:
    // the live viewer's chat and its picker, web/store/app/broadcast-chat.js)
    if (img.closest(MESSAGES) || img.closest('[data-se-own]')) {
      elsewhere.add(img);
      return null;
    }
    // Structure first, with no layout: an image with no field within ROOT_CLIMB levels is never
    // in a picker (measuring the activity feed's emoticons forced a game page's first layout)
    let near = false;
    for (let node = img.parentElement, i = 0; node && node !== document.body && i < ROOT_CLIMB; node = node.parentElement, i++) {
      if (node.querySelector('input')) {
        near = true;
        break;
      }
    }
    if (!near) {
      elsewhere.add(img);
      return null;
    }
    for (let node = img.parentElement, i = 0; node && node !== document.body && i < ROOT_CLIMB; node = node.parentElement, i++) {
      const r = node.getBoundingClientRect();
      if (!r.width) return null;
      if (!fits(r)) {
        elsewhere.add(img);
        return null;
      }
      /* The composer's textarea means this is a chat, not the picker */
      if (node.querySelector('textarea')) {
        elsewhere.add(img);
        return null;
      }
      if (node.querySelector('input')) return node;
    }
    elsewhere.add(img);
    return null;
  };

  const markFrames = (root) => {
    const r = root.getBoundingClientRect();
    for (let node = root.parentElement, i = 0; node && node !== document.body && i < FRAME_CLIMB; node = node.parentElement, i++) {
      const p = node.getBoundingClientRect();
      const hugs = ['left', 'right', 'top', 'bottom'].every((k) => Math.abs(p[k] - r[k]) <= FRAME_SLACK);
      if (!hugs) break;
      SE.mark(node, FRAME);
    }
  };

  /*
   * An emoticon's tile: the outermost wrapper that holds only the image, so the theme's hover
   * is the only one (Steam paints its own on one of those wrappers). Never the list itself, which
   * holds only the image too when one emoticon is left in it (a search, a first recent one): the
   * theme's Recent list, or Steam's, drawn right under the component given its renderItem.
   * Images counted, not children: Steam adds a child to the hovered EmoticonItem, and stopping
   * below it moved the list's mark there, every tile losing its size (the picker flickered).
   */
  const isList = (node) => {
    if (node.parentElement?.classList.contains(RECENTS)) return true;
    for (let f = SE.fiber(node)?.return; f && typeof f.type !== 'string'; f = f.return) {
      if (typeof f.memoizedProps?.renderItem === 'function') return true;
    }
    return false;
  };
  const TILE_CLIMB = 4;
  const tileOf = (img) => {
    let tile = img;
    for (let i = 0; i < TILE_CLIMB; i++) {
      const parent = tile.parentElement;
      if (!parent || parent.hasAttribute(ROOT) || parent.querySelectorAll('img').length !== 1 || isList(parent)) break;
      tile = parent;
    }
    return tile;
  };

  // Tiles and lists never nest: a mark around another is stale, from when one emoticon was left.
  // Not marked over one, so a pass only writes what changed
  const holds = (node, name) => !!node.querySelector(`[${name}]`);
  const dropOuter = (root, name) => {
    for (const node of root.querySelectorAll(`[${name}]:has([${name}])`)) node.removeAttribute(name);
  };

  /* The tabs: the element holding the most children drawn with an icon (and no artwork) */
  const findStrip = (root) => {
    const counts = new Map();
    for (const svg of root.querySelectorAll('svg')) {
      let tab = svg;
      while (tab.parentElement && tab.parentElement !== root && tab.parentElement.childElementCount === 1) tab = tab.parentElement;
      const strip = tab.parentElement;
      if (!strip || strip === root || tab.querySelector('img') || tab.closest(`[${ITEM}]`)) continue;
      counts.set(strip, (counts.get(strip) || 0) + 1);
    }
    let best = null;
    let most = 1;
    for (const [strip, count] of counts) {
      if (count > most) {
        best = strip;
        most = count;
      }
    }
    return best;
  };

  /*
   * The underline is measured only when it or the tabs changed (its style or class, a tab
   * replaced): an observer pass otherwise reuses the last answer, reading no geometry.
   */
  const underlineCache = new WeakMap(); // strip → { line, key, tabs, tab }
  const underlinedTab = (strip, tabs) => {
    const line = [...strip.children].find(child => !tabs.includes(child));
    const key = line ? `${line.className}|${line.getAttribute('style') || ''}` : '';
    const last = underlineCache.get(strip);
    if (last && last.line === line && last.key === key && last.tabs.length === tabs.length && last.tabs.every((tab, i) => tab === tabs[i])) {
      return last.tab;
    }
    const tab = measureUnderline(line, tabs);
    // Kept only once found: an opening picker can measure before its first layout
    if (tab) underlineCache.set(strip, { line, key, tabs, tab });
    return tab;
  };

  const measureUnderline = (line, tabs) => {
    const r = line?.getBoundingClientRect();
    if (!r?.width) return null;
    const mid = r.left + r.width / 2;
    return tabs.find(tab => {
      const t = tab.getBoundingClientRect();
      return mid >= t.left && mid <= t.right;
    });
  };

  const openTab = (strip, tabs) => {
    const counts = tabs.map(tab => tab.classList.length);
    const fewest = Math.min(...counts);
    const marked = tabs.filter((_, i) => counts[i] > fewest);
    return marked.length === 1 ? marked[0] : underlinedTab(strip, tabs);
  };

  /* An emoticon's code (":steamsad:") or a sticker's name, from its image */
  const nameOf = (img) => {
    const src = img.getAttribute('src') || '';
    const file = src.split(/[?#]/)[0].split('/').filter(Boolean).pop() || '';
    const name = (img.getAttribute('alt') || img.title || SE.run(() => decodeURIComponent(file)) || file).replace(/^:|:$/g, '');
    return /sticker/i.test(src) ? name : `:${name}:`;
  };

  // The pane follows the pointer over the emoticons and keeps the last one when it leaves them
  const HINT = SE.t('Point at one to see its code');
  const onOver = (event) => {
    const item = event.target.closest?.(`[${ITEM}]`);
    const foot = event.currentTarget.querySelector(`:scope > .${FOOT}`);
    const img = item && (item.matches('img') ? item : item.querySelector('img'));
    if (!img || !foot) return;
    const [preview, text] = foot.children;
    const [label, from] = text.children;
    const large = largeOf(img);
    if (preview.getAttribute('src') !== large) {
      preview.__seSmall = img.currentSrc || img.src;
      preview.src = large;
    }
    preview.hidden = false;
    SE.setText(label, nameOf(img));
    // The game it comes with, once its list is read (stickers have none)
    const appid = itemApps.get(itemKey(img));
    const game = appid ? gameName(appid) : '';
    SE.setText(from, game ? SE.t('from {game}', { game }) : '');
  };

  // The pane's art: Steam's large copy of an emoticon (54 px, /emoticonlarge/), not the small one
  // scaled up; a sticker is large already
  const largeOf = (img) => {
    const src = img.currentSrc || img.src;
    return src.replace(/\/economy\/emoticon\//, '/economy/emoticonlarge/');
  };

  // A large copy that fails falls back to the small one (the preview's and the sharpened tiles')
  const onPreviewError = (event) => {
    const small = event.target.__seSmall;
    if (small && event.target.getAttribute('src') !== small) event.target.src = small;
  };

  const addFoot = (root) => {
    if (root.querySelector(`:scope > .${FOOT}`)) return;
    const foot = document.createElement('div');
    foot.className = FOOT;
    foot.innerHTML = `<img alt="" hidden><div><span>${SE.esc(HINT)}</span><span></span></div>`;
    foot.firstElementChild.addEventListener('error', onPreviewError);
    root.append(foot);
    root.addEventListener('pointerover', onOver);
  };

  /*
   * The sections' rail down the left, two sections or more (Steam's tabs stand across the top):
   * rebuilt only when the labels change. A game's button shows its icon, else its first emoticon;
   * Recent (Steam's first section of its own) a clock, beside its label too; another section's,
   * the first emoticon after it. On another tab every game follows, opening the Emoticons tab at
   * it. The label in view (the first one showing) marks its button; the list's last tile in view
   * (scrolled to the bottom) marks the last.
   */
  const placeRail = (root, arts, tabs, open) => {
    let rail = root.querySelector(`:scope > .${RAIL}`);
    const labels = [...root.querySelectorAll(`[${LABEL}]:not([${GROUPED}])`)];
    // Chat's Recently Used open (for the moment before the Emoticons tab takes over): every game
    // still listed, a click opening the Emoticons tab at it (the first tab without Steam's clock)
    const emoticonsTab = tabs.find((tab) => !tab.querySelector(`.${SE.C.Clock}`));
    const onRecent = !!open && open !== emoticonsTab && !!open.querySelector(`.${SE.C.Clock}`);
    const others = onRecent ? gamesOf(root, arts) : [];
    const key = [games.version(), ...labels.map((l) => l.textContent), ...others.map((g) => `${g.appid}:${g.name}`)].join('|');
    const known = rails.get(root);
    const many = labels.length + others.length > 1;
    SE.attr(root, RAILED, many ? '' : null);
    if (known?.key === key && (rail || !many)) return;
    known?.observer.disconnect();
    rails.delete(root);
    if (!many) {
      rail?.remove();
      return;
    }
    if (!rail) {
      rail = document.createElement('div');
      rail.className = RAIL;
      root.append(rail);
    }
    rail.textContent = '';
    // Recent: the theme's section atop chat's Emoticons, else Steam's own section left beside a
    // list filed by game (outside chat); a tab of Steam's sections alone (Stickers) has none
    const filed = !!root.querySelector(`[${GROUPED}]`);
    const recent = labels.find((l) => l.closest(`.${RECENTS}`) || (filed && !l.classList.contains(GROUP)));
    for (const l of labels) SE.attr(l, RECENT, l === recent ? '' : null);
    const buttons = labels.map((label) => {
      // A game's label stands apart from its emoticons in the markup (CSS order places it)
      const first = label.__seFirst || arts.find((img) => label.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_FOLLOWING);
      const b = document.createElement('button');
      b.type = 'button';
      b.title = label.textContent.trim();
      b.setAttribute('aria-label', b.title);
      const own = first ? [first.currentSrc || first.src] : [];
      const urls = label.__seApp ? [...gameIcons(label.__seApp), ...own] : own;
      if (label === recent) b.append(Object.assign(document.createElement('span'), { className: 'se-epicker-clock' }));
      else if (urls.length) b.append(SE.art.img(urls, ''));
      b.addEventListener('click', () => label.scrollIntoView({ block: 'start', behavior: 'smooth' }));
      rail.append(b);
      return b;
    });
    for (const g of others) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = g.name || SE.t('Game');
      b.setAttribute('aria-label', b.title);
      b.append(SE.art.img([...gameIcons(g.appid), g.art], ''));
      b.addEventListener('click', () => {
        jumpTo.set(root, g.appid);
        emoticonsTab.click();
      });
      rail.append(b);
    }
    // The last section's last tile: a game's own (CSS order), else the last in the markup
    const end = labels.at(-1)?.__seLast || [...root.querySelectorAll(`[${ITEM}]`)].pop();
    const showing = new Set();
    const observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) showing.add(e.target);
        else showing.delete(e.target);
      }
      const at = end && showing.has(end) ? labels.length - 1 : labels.findIndex((l) => showing.has(l));
      if (!buttons[at]) return; // between labels, deep in a section: the last mark stands
      buttons.forEach((b, i) => b.toggleAttribute('data-on', i === at));
      // A long rail (a game each) keeps the marked button in view; read after layout, as an
      // observer's callback runs
      const b = buttons[at];
      const top = b.offsetTop - buttons[0].offsetTop;
      if (top < rail.scrollTop || top + b.offsetHeight > rail.scrollTop + rail.clientHeight) {
        rail.scrollTop = top - (rail.clientHeight - b.offsetHeight) / 2;
      }
    });
    labels.forEach((l) => observer.observe(l));
    if (end) observer.observe(end);
    buttons[0]?.setAttribute('data-on', '');
    rails.set(root, { key, observer });
  };

  /*
   * Over the chat's emoji button: the outermost box moves sideways so its right edge meets the
   * nearest emoji button's, kept inside the window. Read once, when the picker opens.
   */
  const place = (root) => {
    let host = root;
    for (let node = root.parentElement; node?.hasAttribute(FRAME); node = node.parentElement) host = node;
    SE.mark(host, HOST);
    const r = host.getBoundingClientRect();
    let best = null;
    for (const button of document.querySelectorAll('.EmoticonPickerButton, .se-sv-emo')) {
      const b = button.getBoundingClientRect();
      if (!b.width) continue;
      const far = Math.abs(b.right - r.right) + Math.abs(b.top - r.bottom);
      if (!best || far < best.far) best = { far, right: b.right };
    }
    if (!best) return;
    const shift = Math.min(Math.max(best.right - r.right, EDGE - r.left), innerWidth - EDGE - r.right);
    SE.cssVar(host, '--se-epicker-shift', `${Math.round(shift)}px`);
  };

  /*
   * Steam's lists show its 18 px emoticons; the tiles show the 54 px copies at 32 px, so they stay
   * sharp. Steam sets an item's src once (an unchanged prop isn't written again), so the swap
   * holds; one that fails goes back. Every tile of a list, past the art limit too.
   */
  const sharpened = new Set();
  const sharpen = (arts) => {
    for (const img of sharpened) if (!img.isConnected) sharpened.delete(img);
    const lists = new Set(arts.map((img) => tileOf(img).parentElement));
    for (const list of lists) {
      if (!list) continue;
      // A sticker list's tiles are drawn larger (emoticon-picker.css)
      if (!holds(list, LIST)) SE.attr(list, LIST, list.querySelector('img[src*="sticker" i]') ? 'sticker' : '');
      for (const img of list.querySelectorAll('img[src*="/economy/emoticon/"]')) {
        if (img.__seSmall) continue;
        img.__seSmall = img.getAttribute('src');
        sharpened.add(img);
        img.addEventListener('error', onPreviewError, { once: true });
        img.loading = 'lazy';
        img.src = img.__seSmall.replace('/economy/emoticon/', '/economy/emoticonlarge/');
      }
    }
  };

  /*
   * Chat's Recently Used and Emoticons as one tab, as in other chat apps: Steam's Recently Used
   * tab (the one with its clock) is hidden and, when Steam opens on it, the Emoticons tab opens
   * instead (the picker drawn only once it has); the Emoticons tab gets a Recent section on top,
   * the theme's tiles for Steam's recent emoticons, each sent through Steam's own list's
   * onItemSelect, as its tile's would be. Hidden while searching (Steam's list filters itself).
   * Recent stickers stay in Steam's Stickers tab.
   */
  const placeRecents = (root, tabs, open, body) => {
    const recentTab = tabs.find((tab) => tab.querySelector(`.${SE.C.Clock}`));
    const emoticonsTab = tabs.find((tab) => tab !== recentTab);
    let section = root.querySelector(`.${RECENTS}`);
    if (recentTab) SE.mark(recentTab, RECENT_TAB);
    const switching = !!recentTab && open === recentTab && !!emoticonsTab;
    SE.attr(root, SWITCHING, switching ? '' : null);
    if (switching) emoticonsTab.click();
    const store = recentTab && open === emoticonsTab && body ? storeOf(root) : null;
    const recent = store ? SE.run(() => store.recent_emoticons) || [] : [];
    if (!recent.length) {
      section?.remove();
      return;
    }
    if (!section || section.parentElement !== body) {
      section?.remove();
      section = document.createElement('div');
      section.className = RECENTS;
      section.innerHTML = `<div ${LABEL} ${RECENT}></div><div ${LIST}></div>`;
      section.addEventListener('click', onRecentPick);
      section.addEventListener('keydown', onRecentKey);
      body.prepend(section);
    }
    const [label, list] = section.children;
    SE.setText(label, recentTab.getAttribute(TAB_NAME) || SE.t('Recent'));
    section.hidden = !!root.querySelector(`[${SEARCH}]`)?.value;
    const key = recent.map((e) => e.name).join('|');
    if (section.__seKey === key) return;
    section.__seKey = key;
    // The emoticon objects, for Steam's onItemSelect; art from a Steam tile's origin
    section.__seItems = recent;
    const sample = root.querySelector(`[${LIST}] img[data-emoticon]`);
    const origin = (sample && SE.run(() => new URL(sample.currentSrc || sample.src).origin)) || 'https://community.steamstatic.com';
    list.innerHTML = recent
      .map((e, i) => {
        const name = String(e.name).replace(/^:|:$/g, '');
        return `<div tabindex="0" role="button" data-se-recent-at="${i}"><img alt="${SE.esc(name)}" data-emoticon="${SE.esc(name)}" src="${SE.esc(`${origin}/economy/emoticonlarge/${encodeURIComponent(name)}`)}"></div>`;
      })
      .join('');
  };

  // Steam's own handler for its list's picks (A's onItemSelect), up its first list's props
  const pickRecent = (tile) => {
    const section = tile.closest(`.${RECENTS}`);
    const item = section?.__seItems?.[Number(tile.dataset.seRecentAt)];
    const steamList = section?.parentElement?.querySelector(`[${LIST}]:not(.${RECENTS}, .${RECENTS} *)`);
    const select = steamList && SE.fromProps(steamList, 6, (p) => (typeof p.onItemSelect === 'function' ? p.onItemSelect : null));
    if (item && select) SE.run(() => select(item));
  };

  const onRecentPick = (event) => {
    const tile = event.target.closest?.('[data-se-recent-at]');
    if (tile) pickRecent(tile);
  };

  const onRecentKey = (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const tile = event.target.closest?.('[data-se-recent-at]');
    if (!tile) return;
    event.preventDefault();
    pickRecent(tile);
  };

  const sync = (root) => {
    // Its frames found at its own size, before the compact card (emoticon-picker.css) resizes it
    const opening = !root.hasAttribute(ROOT);
    if (opening) markFrames(root);
    SE.mark(root, ROOT);
    addFoot(root);
    if (opening) requestAnimationFrame(() => !dead && root.isConnected && place(root));

    // Steam's emoticons only: the theme's pane and rail show emoticons too
    const arts = [...root.querySelectorAll(ART)].filter((img) => !img.closest(`.${FOOT}, .${RAIL}, .${GROUP}`)).slice(0, ART_LIMIT);
    for (const img of arts) {
      const tile = tileOf(img);
      if (!holds(tile, ITEM)) SE.mark(tile, ITEM);
    }
    dropOuter(root, ITEM);
    sharpen(arts);
    dropOuter(root, LIST);

    const strip = findStrip(root);
    const tabs = strip ? [...strip.children].filter(child => child.querySelector('svg')) : [];
    // Two tabs or more stand across the top (chat's Recent, Emoticons, Stickers, Effects)
    SE.attr(root, TABBED, tabs.length > 1 ? '' : null);
    for (const tab of tabs) {
      SE.mark(tab, TAB);
      // Its name drawn beside the icon (Steam's tab is the icon alone, the name its tooltip)
      SE.attr(tab, TAB_NAME, tab.querySelector('[title]')?.title || null);
    }
    if (strip) SE.mark(strip, STRIP);
    const open = strip ? openTab(strip, tabs) : null;
    for (const tab of tabs) {
      SE.attr(tab, ACTIVE, tab === open ? '' : null);
      if (tab === open) sharedMarks.add(tab);
    }

    const search = root.querySelector('input');
    if (search) SE.mark(search, SEARCH);
    // Steam's box around the field inside its part, for emoticon-picker.css (as a :has() rule,
    // tried on every element of every window)
    const box = search?.parentElement;
    if (box && box !== root && box.parentElement !== root) SE.mark(box, SEARCH_BOX);
    // The emoticons: the child with the most; another child with any is Steam's hover preview
    const children = [...root.children].filter((child) => !child.matches(`.${FOOT}, .${RAIL}`));
    const held = children.map((child) => arts.filter((img) => child.contains(img)).length);
    const most = Math.max(0, ...held);
    children.forEach((child, i) => {
      const role =
        (strip && child.contains(strip) && 'tabs') ||
        (search && child.contains(search) && 'search') ||
        (held[i] && held[i] === most && 'body') ||
        (held[i] && 'preview') ||
        null;
      SE.attr(child, PART, role);
    });

    placeRecents(root, tabs, open, root.querySelector(`:scope > [${PART}="body"]`));

    const nodes = root.getElementsByTagName('*');
    // Labels first (below), the rail from them after
    for (let i = 0; i < nodes.length && i < LABEL_LIMIT; i++) {
      const el = nodes[i];
      if (checkedLabels.has(el) || !hasOwnText(el)) continue;
      checkedLabels.add(el);
      if (el.closest(`[${STRIP}], [${ITEM}]`) || el.textContent.length > LABEL_MAX_LENGTH) continue;
      // A style read (no layout), once per node: checkedLabels skips it on later passes
      if (getComputedStyle(el).textTransform === 'uppercase') {
        SE.mark(el, LABEL);
        sharedMarks.add(el);
      }
    }
    groupByGame(root, arts, [...root.querySelectorAll(`[${LABEL}]:not(.${GROUP})`)]);
    placeRail(root, arts, tabs, open);
  };

  // The emoticons filed by game (emoticon-picker-games.js)
  const games = createGames({ tileOf, update: () => update(), GROUPED, LABEL, RECENTS });
  const { GROUP, gameIcons, gameName, gamesOf, groupByGame, itemApps, itemKey, jumpTo, storeOf } = games;
  let dead = false;

  /*
   * Steam's hover card for an emoticon (EmoticonHover: the emoticon large, its :code: and its set)
   * floats in a layer of its own over the picker; while a picker is open the foot bar says the same,
   * so it's hidden then (in chat, with no picker, it stays)
   */
  const HOVER_CARD = `.${SE.C.EmoticonHover}`;
  const markCards = (open) => {
    for (const card of document.querySelectorAll(HOVER_CARD)) SE.attr(card, TIP, open ? '' : null);
  };

  const update = () => {
    for (const el of sharedMarks) {
      if (!el.isConnected) sharedMarks.delete(el);
    }
    // A closed picker's rail lets go of its labels
    for (const [root, { observer }] of rails) {
      if (root.isConnected) continue;
      observer.disconnect();
      rails.delete(root);
    }
    const roots = new Set(document.querySelectorAll(`[${ROOT}]`));
    for (const img of fresh) {
      if (!img.isConnected || elsewhere.has(img) || img.closest(`[${ROOT}], .GamepadMode`)) {
        fresh.delete(img);
        continue;
      }
      const root = pickerOf(img);
      // Kept only while not laid out yet (no width): pickerOf settles every other image
      if (root || elsewhere.has(img)) fresh.delete(img);
      if (root) roots.add(root);
    }
    for (const root of roots) {
      if (root.isConnected) sync(root);
    }
    markCards([...roots].some((root) => root.isConnected));
  };

  // Emoticon images added since the last pass: only these are measured (the whole window's were, per change)
  const fresh = new Set(document.querySelectorAll(ART));
  const collect = (records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches(ART)) fresh.add(node);
        else if (node.firstElementChild) for (const img of node.querySelectorAll(ART)) fresh.add(img);
      }
    }
  };
  // Runs in the observer's callback, before the throttled update it feeds
  const collector = SE.watch(collect, { records: true });
  /* 50 ms keeps an opening picker styled within a few frames while typing in chat stays cheap */
  const watcher = SE.watch(update, { throttle: 50 });
  update();

  window.__seEmoticonPicker = {
    destroy() {
      watcher.disconnect();
      collector.disconnect();
      fresh.clear();
      dead = true;
      games.destroy();
      for (const img of sharpened) {
        img.removeEventListener('error', onPreviewError);
        img.src = img.__seSmall;
        delete img.__seSmall;
      }
      sharpened.clear();
      for (const root of document.querySelectorAll(`[${ROOT}]`)) root.removeEventListener('pointerover', onOver);
      for (const { observer } of rails.values()) observer.disconnect();
      rails.clear();
      for (const el of document.querySelectorAll(`.${FOOT}, .${RAIL}, .${GROUP}, .${RECENTS}`)) el.remove();
      for (const host of document.querySelectorAll(`[${HOST}]`)) host.style.removeProperty('--se-epicker-shift');
      const selector = ATTRS.map(name => `[${name}]`).join(', ');
      for (const el of document.querySelectorAll(selector)) {
        for (const name of ATTRS) el.removeAttribute(name);
      }
      for (const el of sharedMarks) {
        el.removeAttribute(ACTIVE);
        el.removeAttribute(LABEL);
      }
      sharedMarks.clear();
      delete window.__seEmoticonPicker;
    },
  };
})(window.__se);
