/*
 * Header: play bar icons, stat kinds, a non-Steam game's stats, the game status, the "and N more" developer names,
 * labels, the main button's STOP and busy states and the game logo sized to its visible pixels
 * (--se-logo-crop).
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { APP_BUTTONS, ASSOCIATION, drop, NAME, own, RIGHT_CONTROLS, srcOf } = ns;

  const { C, fiber: fiberOf, mark, cssVar: setVar, unmark } = SE;

  const FAVORITE = `.${C.FavoriteButton}`;
  const UNIT = `.${C.MenuButtonContainer}, .${C.PlayBar_MenuButton}, ${FAVORITE}`;
  const TILE = `.${C.PlayBar_MenuButton}, ${FAVORITE}`;
  const holds = (el, sel) => el.matches(sel) || Boolean(el.querySelector(sel));
  const ICONS = [
    ['heart', (el) => Boolean(el.closest(FAVORITE)) || Boolean(el.querySelector(FAVORITE))],
    ['gear', (el) => el.matches(`.${C.MenuButtonContainer}`) && !el.matches('[id], [role="button"]')],
    ['pad', (el) => holds(el, `.${C.ControllerConfigButton}`)],
    ['info', (el) => holds(el, `.${C.GameInfoButton}, .${C.DotDotDot}`)],
  ];

  /*
   * A control Steam gives no class (a plugin's) is a button by its size: icon-sized, holding an
   * icon. Its size comes from a ResizeObserver's entry, never a read: measured in the page's
   * pass, the first read paid the style pass of a page still being drawn, and Steam's own
   * ResizeObserver callbacks dirty it again before any after-layout read. Until its entry
   * arrives a control counts as a wrapper (walked into); the entry marks the bar again.
   */
  const buttonLike = new WeakMap();
  const sized = new WeakSet();
  const { live } = ns;
  live.iconSizer = undefined;
  function isButton(el) {
    if (el.matches(UNIT)) return true;
    const known = buttonLike.get(el);
    if (known !== undefined) return known;
    if (!sized.has(el)) {
      sized.add(el);
      live.iconSizer ??= new ResizeObserver(onIconSizes);
      live.iconSizer.observe(el);
    }
    return false;
  }

  function onIconSizes(entries) {
    let found = false;
    for (const { target, borderBoxSize } of entries) {
      const { inlineSize: w, blockSize: h } = borderBoxSize?.[0] ?? {};
      // Not drawn yet: its next size comes as another entry. Removed: let it go.
      if (!w && target.isConnected) continue;
      live.iconSizer.unobserve(target);
      if (!w) continue;
      const known = w >= 20 && w <= 64 && h >= 20 && h <= 64 && Boolean(target.querySelector('svg, img'));
      buttonLike.set(target, known);
      found ||= known;
    }
    if (found) placePlayBarIcons();
  }

  function markIcon(el) {
    const tile = el.matches(TILE) ? el : el.querySelector(`:scope > :is(${TILE})`) || el.querySelector(TILE) || el;
    const hit = ICONS.find(([, test]) => test(el));
    if (hit) mark(tile, 'data-se-icon', hit[0]);
    else unmark(tile, 'data-se-icon');
  }

  function placePlayBarIcons() {
    for (const controls of document.querySelectorAll(RIGHT_CONTROLS)) {
      if (!controls.querySelector(APP_BUTTONS)) continue;
      const widget = window.__seHltbParts?.widgetSelector;
      const walk = (el) => {
        for (const child of el.children) {
          if (widget && child.matches(widget)) continue;
          if (isButton(child)) markIcon(child);
          else walk(child);
        }
      };
      walk(controls);
    }
  }

  /*
   * Play bar stats Steam gives no class of their own. "Space Required" shares Last Played's
   * classes, so it is told apart by its React parents: the stat itself (label, no icon,
   * tooltip or classNames) rendered by a component that reads only `details`, while nothing
   * of the game is on disk. Last Played's parent passes bIsApplicationOrTool; the beta stat
   * has a tooltip.
   */
  const GAME_STAT = `.${C.GameStatsSection} .${C.GameStat}`;

  function statKind(el) {
    let stat = null;
    for (let cur = fiberOf(el), depth = 0; cur && depth < 10; cur = cur.return, depth++) {
      const p = cur.memoizedProps;
      if (!p || typeof p !== 'object') continue;
      if (!stat) {
        if ('label' in p) stat = p;
        continue;
      }
      const d = p.details;
      if (!d) continue;
      const plain = !stat.icon && !stat.classNames && !stat.strTooltip;
      return plain && !('bIsApplicationOrTool' in p) && !d.bHasAnyLocalContent && d.lDiskSpaceRequiredBytes > 0
        ? 'space'
        : null;
    }
    return null;
  }

  function placeStatKinds() {
    for (const el of document.querySelectorAll(GAME_STAT)) {
      const kind = statKind(el);
      if (kind) mark(el, 'data-se-stat', kind);
      else unmark(el, 'data-se-stat');
    }
  }

  /*
   * A non-Steam game's stats. Steam draws Last Played and Play Time only once it has been played
   * (nPlaytimeForever), and a shortcut has no cloud, achievements or install size: the bar held
   * PLAY alone. The theme adds the program it runs (strShortcutExe, the whole path as its tip)
   * and, until Steam's own stats show (a minute played), Last played: its date or Never.
   */
  const SHORTCUT = 1073741824; // k_EAppType_Shortcut
  const SC_STAT = 'se-sc-stat';
  const SC_ROW = `.${C.InPage} .${C.GameStatsSection}`;
  // Steam keeps the target quoted ("C:\…\app.exe")
  const unquote = (path) => String(path || '').trim().replace(/^"([^"]*)".*$/, '$1');

  function scStat(row, kind, label, value, tip) {
    let el = row.querySelector(`:scope > .${SC_STAT}[data-se-sc="${kind}"]`);
    if (!value) {
      drop(el);
      return;
    }
    if (!el) {
      el = own('div', `${SC_STAT} ${C.GameStat}`);
      el.dataset.seSc = kind;
      // Inside our own stat, so plain elements: own() would list Steam's label classes for
      // destroy() to remove
      const text = document.createElement('span');
      text.className = `${SC_STAT}-text`;
      for (const name of [C.PlayBarLabel, C.PlayBarDetailLabel]) {
        const part = document.createElement('span');
        part.className = name;
        text.append(part);
      }
      text.firstChild.textContent = label;
      el.append(text);
    }
    const valueEl = el.firstChild.lastChild;
    if (valueEl.textContent !== value) valueEl.textContent = value;
    if (tip) mark(el, 'data-se-tip', tip);
    else unmark(el, 'data-se-tip');
    // After Steam's stats only: a badge with an id (the player count, a plugin's) that also keeps
    // itself last would trade places with ours on every pass, a flicker
    let next = el.nextElementSibling;
    while (next?.classList.contains(SC_STAT)) next = next.nextElementSibling;
    if (el.parentNode !== row || (next && !next.id)) row.appendChild(el);
  }

  function placeShortcutStats() {
    for (const row of document.querySelectorAll(SC_ROW)) {
      const props = SE.fromProps(row, 4, (p) => (p.details && p.overview ? p : undefined), { live: true });
      const shortcut = props?.overview.app_type === SHORTCUT;
      const path = shortcut ? unquote(props.details.strShortcutExe) : '';
      // Steam's Last Played needs a minute of play too; a shorter run still sets the date
      const { nPlaytimeForever: minutes, rtLastTimePlayed: last } = props?.details ?? {};
      const played = last >= 31536000 ? SE.day(last, { recent: true }) : 'Never';
      scStat(row, 'played', 'Last played', shortcut && !minutes ? played : '');
      scStat(row, 'program', 'Program', path.split(/[\\/]/).pop(), path);
    }
  }

  /*
   * Game status (Launching, Installing, Update Queued…): Steam's DetailsSection, one markup for
   * every state. Its kind comes from the overview's display_status (EDisplayStatus): busy states
   * turn the theme's spinner ring (.se-spin-arc, so they follow the Loading spinner setting), the
   * rest get a still icon by data-se-status (play-bar.css).
   */
  const STATUS = `.${C.StatusAndStats} > .${C.DetailsSection}`;
  const STATUS_KINDS = new Map([
    ...[1, 2, 3, 5, 6, 7, 8, 36].map((s) => [s, 'busy']),
    ...[19, 23].map((s) => [s, 'queued']),
    ...[18, 22].map((s) => [s, 'paused']),
    ...[20, 24].map((s) => [s, 'required']),
    ...[38, 39].map((s) => [s, 'error']),
    ...[12, 14, 17, 21, 25, 26].map((s) => [s, 'blocked']),
  ]);
  const SPIN = 'se-status-spin';

  function statusKind(section) {
    const overview = SE.fromProps(section, 6, (p) => p.overview);
    if (!overview) return 'busy';
    if (overview.BIsAppBlocked?.()) return 'blocked';
    return STATUS_KINDS.get(overview.selected_per_client_data?.display_status) ?? 'info';
  }

  function placeStatus() {
    for (const section of document.querySelectorAll(STATUS)) {
      const kind = statusKind(section);
      mark(section, 'data-se-status', kind);
      // Only a bar under the status (Starting / Stopping download): no detail text to show
      const value = section.querySelector(`.${C.PlayBarDetailLabel}`);
      if (value && !value.textContent.trim()) mark(section, 'data-se-bare');
      else unmark(section, 'data-se-bare');
      let spin = section.querySelector(`:scope > .${SPIN}`);
      if (kind !== 'busy') {
        drop(spin);
        continue;
      }
      // Appended last: React inserts its own children before ours, and the grid places them all.
      if (!spin) {
        spin = own('span', `${SPIN} se-spin-arc`);
        spin.setAttribute('aria-hidden', 'true');
      }
      if (section.lastElementChild !== spin) section.appendChild(spin);
    }
  }

  const SHOW_FIRST = 1;

  function placeMoreNames() {
    for (const list of document.querySelectorAll(ASSOCIATION)) {
      const hidden = list.querySelectorAll(`:scope > ${NAME}`).length - SHOW_FIRST;
      let link = list.querySelector(':scope > .se-assoc-more');
      if (hidden < 2) {
        drop(link);
        list.classList.remove('se-assoc-collapsed');
        continue;
      }
      if (!link) {
        link = own('button', 'se-assoc-more');
        link.type = 'button';
        link.addEventListener('click', (e) => {
          e.stopPropagation();
          const collapsed = list.classList.toggle('se-assoc-collapsed');
          link.textContent = collapsed ? `and ${list.dataset.seMoreCount} more` : 'show less';
        });
        list.classList.add('se-assoc-collapsed');
      }
      list.dataset.seMoreCount = String(hidden);
      if (list.classList.contains('se-assoc-collapsed')) {
        const labelStr = `and ${hidden} more`;
        if (link.textContent !== labelStr) link.textContent = labelStr;
      }
      if (list.lastElementChild !== link) list.appendChild(link);
    }
  }

  /*
   * The main button's state Steam gives no class for: STOP (this game is running) is drawn
   * like Install (not Green). Marked data-se-action="stop" for play-bar.css's red recipe. The
   * game is the button's own (its props' overview): the client's URL carries no app id.
   */
  const PLAY_CONTAINER = `.${C.PlayButtonContainer}`;
  const PLAY_GREEN = `.${C.Green}`;

  /*
   * No action while Steam works on the game (Validating…): Steam draws an empty button with
   * only its throbber. The button is marked data-se-busy and gets the theme's ring and the
   * game's status word (the Status stat's, Steam's own and localized) in place of the throbber.
   */
  const PLAY_BUTTON = `.${C.ButtonChild_PlayButton}`;
  const PLAY_THROBBER = `.${C.ThrobberContainer}`;
  const PLAY_ROW = `.${C.AchievementCountLabel_Row}`;
  const BUSY = 'se-play-busy';

  function placeBusy(container) {
    const button = container.querySelector(`:scope > ${PLAY_BUTTON}`);
    let busy = button?.querySelector(`:scope > .${BUSY}`);
    if (!button?.querySelector(PLAY_THROBBER)) {
      drop(busy);
      unmark(container, 'data-se-busy');
      return;
    }
    const word = container.closest(PLAY_ROW)?.querySelector(`${STATUS} > div`)?.textContent.trim() || '';
    if (!busy) {
      busy = own('span', BUSY);
      busy.append(own('i', `${BUSY}-ring se-spin-arc`), own('span', `${BUSY}-word`));
      busy.firstChild.setAttribute('aria-hidden', 'true');
    }
    if (busy.lastChild.textContent !== word) busy.lastChild.textContent = word;
    // Appended last: React inserts its own children before ours
    if (button.lastElementChild !== busy) button.appendChild(busy);
    mark(container, 'data-se-busy');
  }

  function placePlayAction() {
    for (const el of document.querySelectorAll(PLAY_CONTAINER)) {
      if (!el.matches(PLAY_GREEN) && SE.isRunning(SE.appOf(el)?.appid)) mark(el, 'data-se-action', 'stop');
      else unmark(el, 'data-se-action');
      placeBusy(el);
    }
  }

  function placeLabels() {
    for (const labelEl of document.querySelectorAll(`.${C.ConciseContainer_Container} .${C.Label}`)) {
      const word = labelEl.textContent.trim().replace(/\s*[:：]\s*$/, '');
      if (word) mark(labelEl, 'data-se-label', word);
    }
  }

  const LOGO = `.${C.AppDetailsOverviewPanel_Header} .${C.BoxSizer} img.${C.TitleLogo}`;
  const LOGO_CROP = '--se-logo-crop';
  const logoCrops = new Map();
  const logoSources = new WeakMap();
  let logoSizingActive = CSS.supports('object-view-box', 'inset(1%)');

  /*
   * Pixel reads must stay on the CPU. A default 2D canvas is GPU-backed, and reading it back
   * (getImageData) stalls Steam's GPU process; at 4K the whole main window then repaints
   * black for about a second while every tile is rastered again. `willReadFrequently`
   * keeps the canvas in software, and the read waits for an idle moment so it never lands
   * in the frames that draw the page.
   */
  const LOGO_SAMPLE = 512;
  const whenIdle = (fn) => new Promise((resolve, reject) => {
    const run = () => {
      try {
        resolve(fn());
      } catch (error) {
        reject(error);
      }
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1000 });
    else setTimeout(run, 200);
  });

  /*
   * The logo shrunk to the sample's size off the main thread: createImageBitmap decodes and scales
   * a fetched file (a Blob) there, while from an <img> it works on the main thread. Drawn full
   * size into the canvas, the decode and scale took ~140 ms of one idle callback, a long task.
   * A file the fetch can't have (no CORS) is shrunk from the image itself.
   */
  async function sampleOf(img, source) {
    const scale = Math.min(1, LOGO_SAMPLE / Math.max(img.naturalWidth, img.naturalHeight));
    const size = {
      resizeWidth: Math.max(1, Math.round(img.naturalWidth * scale)),
      resizeHeight: Math.max(1, Math.round(img.naturalHeight * scale)),
      resizeQuality: 'low',
    };
    try {
      const response = await fetch(source);
      if (response.ok) return await createImageBitmap(await response.blob(), size);
    } catch { /* art that won't load: drawn uncropped */ }
    return createImageBitmap(img, size);
  }

  function measureLogoCrop(bitmap) {
    const { width, height } = bitmap;
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      bitmap.close();
      return '';
    }
    let data;
    try {
      ctx.drawImage(bitmap, 0, 0);
      ({ data } = ctx.getImageData(0, 0, width, height));
    } finally {
      // Free the backing stores now rather than at the next GC.
      canvas.width = canvas.height = 0;
      bitmap.close();
    }

    let left = width;
    let right = -1;
    let top = height;
    let bottom = -1;
    for (let y = 0, alpha = 3; y < height; y++) {
      for (let x = 0; x < width; x++, alpha += 4) {
        if (!data[alpha]) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    if (right < 0) return '';

    // Leave one sample pixel at a cropped edge to protect fine antialiasing.
    const insets = [
      Math.max(0, top - 1) / height,
      Math.max(0, width - right - 2) / width,
      Math.max(0, height - bottom - 2) / height,
      Math.max(0, left - 1) / width,
    ];
    return insets.some(Boolean) ? `inset(${insets.map(value => `${value * 100}%`).join(' ')})` : '';
  }

  async function readLogoCrop(img, source) {
    try {
      const bitmap = await sampleOf(img, source);
      return await whenIdle(() => measureLogoCrop(bitmap));
    } catch (error) {
      if (error.name !== 'SecurityError') return '';
    }

    // Steam may load remote artwork without CORS. Try an anonymous copy for pixel access.
    const copy = new Image();
    copy.crossOrigin = 'anonymous';
    copy.src = source;
    try {
      await copy.decode();
      const bitmap = await sampleOf(copy, source);
      return await whenIdle(() => measureLogoCrop(bitmap));
    } catch {
      return '';
    }
  }

  function sizeLogo(img) {
    const source = srcOf(img);
    if (logoSources.get(img) === source) return;
    img.style.removeProperty(LOGO_CROP);
    if (!source || !img.complete || !img.naturalWidth) return;

    logoSources.set(img, source);
    if (!logoCrops.has(source)) {
      if (logoCrops.size >= 80) logoCrops.delete(logoCrops.keys().next().value);
      logoCrops.set(source, readLogoCrop(img, source));
    }
    logoCrops.get(source).then(crop => {
      if (crop && logoSizingActive && img.isConnected && img.matches(LOGO) && srcOf(img) === source) {
        setVar(img, LOGO_CROP, crop);
      }
    });
  }

  // The centred and free logos are trimmed (options/library/logo-centred.css, logo-free.css): Steam's
  // place draws it whole
  const centredLogo = () => SE.settings?.get('logo-place') !== 'steam';

  function sizeLogos() {
    if (logoSizingActive && centredLogo()) document.querySelectorAll(LOGO).forEach(sizeLogo);
  }

  function onLogoLoad(event) {
    const img = event.target;
    if (!logoSizingActive || !centredLogo() || !img.matches?.(LOGO)) return;
    logoSources.delete(img);
    sizeLogo(img);
  }

  /** destroy(): stop sizing logos and forget the measured crops. */
  function stopLogos() {
    logoSizingActive = false;
    logoCrops.clear();
  }

  Object.assign(ns, {
    LOGO_CROP, onLogoLoad, placeLabels, placeMoreNames, placePlayAction, placePlayBarIcons,
    placeShortcutStats, placeStatKinds, placeStatus, sizeLogos, stopLogos,
  });
})(window.__se);
