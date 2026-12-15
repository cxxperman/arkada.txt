/*
 * Header: play bar icons, stat kinds, a non-Steam game's stats, the game status, the "and N more" developer names,
 * labels, the main button's STOP state and the game logo sized to its visible pixels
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
  // Game Theme Song's button (compat/game-theme-song/), built from Manage's classes, and on Linux
  // from the info button's: told before either
  const THEME_SONG = '[title="Game Theme Song"], .gts-music-btn';
  const ICONS = [
    ['heart', (el) => Boolean(el.closest(FAVORITE)) || Boolean(el.querySelector(FAVORITE))],
    ['music', (el) => holds(el, THEME_SONG)],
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
    SE.attr(tile, 'data-se-icon', hit?.[0]);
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
      // Last Played's parent passes bIsApplicationOrTool (play-button.js moves it into the button)
      if ('bIsApplicationOrTool' in p) return 'last';
      const d = p.details;
      if (!d) continue;
      const plain = !stat.icon && !stat.classNames && !stat.strTooltip;
      return plain && !d.bHasAnyLocalContent && d.lDiskSpaceRequiredBytes > 0
        ? 'space'
        : null;
    }
    return null;
  }

  /*
   * Size on Disk's stat (the plugin's, compat/steam-size-on-disk): Last Played's component with an
   * icon, not clickable. Steam's Cloud Status is built the same, in its container and button
   * (ClickablePlayBarItem); ProtonDB Library Badges' is marked .pdb-stat-icon. Clicked, it opens
   * the game's Installed Files in Game Properties (its size, Browse, Verify), lit when hovered.
   */
  const LAST_PLAYED = C.LastPlayed;
  const SIZE_ICONS = [C.PlaytimeIcon, C.PlaytimeIconForced];
  const CLOUD = C.PlayBarCloudStatusContainer;
  const isSize = (el) =>
    el.classList.contains(LAST_PLAYED) &&
    !el.closest(`button, .${CLOUD}`) &&
    [...el.children].some((c) => SIZE_ICONS.some((k) => c.classList.contains(k)) && !c.classList.contains('pdb-stat-icon'));

  function sizeStatOpen(event) {
    const el = event.target.closest?.('[data-se-stat="size"]');
    if (!el || (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ')) return;
    const appid = SE.fromProps(el, 12, (p) => p.overview?.appid || p.details?.unAppID || undefined);
    if (!appid) return;
    event.preventDefault();
    SE.steamCall('Apps', 'OpenAppSettingsDialog', appid, 'localfiles');
  }

  function placeStatKinds() {
    for (const el of document.querySelectorAll(GAME_STAT)) {
      const size = isSize(el);
      const kind = size ? 'size' : statKind(el);
      SE.attr(el, 'data-se-stat', kind || null);
      if (size && !el.hasAttribute('tabindex')) {
        el.tabIndex = 0;
        el.setAttribute('role', 'button');
      }
    }
    placeStatLoading();
  }

  /*
   * A stat's value while Steam still says "Loading…" (its #Loading, in the client's language) is
   * held (data-se-loading, play-bar.css) and fades in once it's real. Steam swaps the words in
   * place, a text change the page's watch doesn't see: while one is held a look comes every
   * LOADING_MS, for LOADING_CAP at most (a value Steam never fills then shows as Steam has it).
   */
  const STAT_VALUE = `.${C.InPage} .${C.PlayBarDetailLabel}`;
  const LOADING_MS = 400;
  const LOADING_CAP = 8000;
  const bare = (text) => text.replace(/[.…\s]+$/u, '').trim().toLowerCase();
  let loadingWord;
  live.loadingLook = 0;
  let loadingSince = 0;

  function loadingText() {
    loadingWord ??= bare(
      SE.run(() => SE.global('LocalizationManager', (m) => typeof m.LocalizeString === 'function')?.LocalizeString('#Loading', true)) ||
        'Loading'
    );
    return loadingWord;
  }

  function placeStatLoading() {
    let loading = false;
    const late = loadingSince && performance.now() - loadingSince > LOADING_CAP;
    for (const el of document.querySelectorAll(STAT_VALUE)) {
      const text = bare(el.textContent);
      const waiting = text === loadingText() || text === 'loading';
      loading ||= waiting;
      if (waiting && !late) mark(el, 'data-se-loading');
      else unmark(el, 'data-se-loading');
    }
    clearTimeout(live.loadingLook);
    // The cap runs from the first value held to the last one filled
    if (!loading) loadingSince = 0;
    else if (!late) {
      loadingSince ||= performance.now();
      live.loadingLook = setTimeout(ns.schedule, LOADING_MS);
    }
  }

  /*
   * A non-Steam game's stats. Steam draws Last Played and Play Time only once it has been played
   * (nPlaytimeForever), and a shortcut has no cloud, achievements or install size: the bar held
   * PLAY alone. The theme adds the program it runs (strShortcutExe, the whole path as its tip)
   * and, until Steam's own stats show (a minute played), Last played: its date or Never.
   */
  const SC_STAT = 'se-sc-stat';
  const SC_ROW = `.${C.InPage} .${C.GameStatsSection}`;
  // Steam keeps the target quoted ("C:\…\app.exe")
  const unquote = (path) => String(path || '').trim().replace(/^\x22([^\x22]*)\x22.*$/, '$1');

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
      const text = SE.el('span', `${SC_STAT}-text`);
      text.append(SE.el('span', C.PlayBarLabel), SE.el('span', C.PlayBarDetailLabel));
      el.append(text);
    }
    SE.setText(el.firstChild.firstChild, label);
    SE.setText(el.firstChild.lastChild, value);
    SE.attr(el, 'data-se-tip', tip || null);
    // After Steam's stats only: a badge with an id (the player count, a plugin's) that also keeps
    // itself last would trade places with ours on every pass, a flicker
    let next = el.nextElementSibling;
    while (next?.classList.contains(SC_STAT)) next = next.nextElementSibling;
    if (el.parentNode !== row || (next && !next.id)) row.appendChild(el);
    return el;
  }

  function placeShortcutStats() {
    for (const row of document.querySelectorAll(SC_ROW)) {
      const props = SE.fromProps(row, 4, (p) => (p.details && p.overview ? p : undefined), { live: true });
      const shortcut = SE.isShortcut(props?.overview);
      const path = shortcut ? unquote(props.details.strShortcutExe) : '';
      // Steam's Last Played needs a minute of play too; a shorter run still sets the date
      const { nPlaytimeForever: minutes, rtLastTimePlayed: last } = props?.details ?? {};
      const played = last >= 31536000 ? SE.day(last, { recent: true }) : SE.t('Never');
      scStat(row, 'played', SE.t('Last played'), shortcut && !minutes ? played : '');
      scStat(row, 'program', SE.t('Program'), path.split(/[\\/]/).pop(), path);
    }
  }

  /*
   * Game status (Launching, Installing, Update Queued…): Steam's DetailsSection, one markup for
   * every state. Its kind comes from the overview's display_status (EDisplayStatus) and is marked
   * data-se-status for the main button (play-button.js), which shows the status in the line's place.
   */
  const STATUS = `.${C.StatusAndStats} > .${C.DetailsSection}`;
  const STATUS_KINDS = new Map([
    ...[1, 2, 3, 5, 6, 7, 8, 36].map((s) => [s, 'busy']),
    ...[19, 23].map((s) => [s, 'queued']),
    ...[18, 22].map((s) => [s, 'paused']),
    ...[20, 24].map((s) => [s, 'required']),
    ...[38, 39].map((s) => [s, 'error']),
    ...[34, 35].map((s) => [s, 'cloud']),
    ...[12, 14, 17, 21, 25, 26].map((s) => [s, 'blocked']),
  ]);

  function statusKind(section) {
    const overview = SE.fromProps(section, 6, (p) => p.overview);
    return overview ? statusKindOf(overview) : 'busy';
  }

  // A game's kind of status from its overview (Home's main button too, client/home/stage/play-state.js)
  function statusKindOf(overview) {
    if (overview.BIsAppBlocked?.()) return 'blocked';
    return STATUS_KINDS.get(overview.selected_per_client_data?.display_status) ?? 'info';
  }

  function placeStatus() {
    for (const section of document.querySelectorAll(STATUS)) mark(section, 'data-se-status', statusKind(section));
  }

  const SHOW_FIRST = 1;

  /*
   * "and 7 more" opens the other names as the theme's action menu (under it, placed as the links'
   * menu: play-bar-links.js placeBy); each row clicks Steam's own name, so its page opens as
   * Steam's link does. The details row never grows. A press while open closes it.
   */
  function onMoreNames(event) {
    const link = event.currentTarget;
    event.stopPropagation();
    ns.toggleMenu('namesMenu', link, () =>
      [...(link.parentElement?.querySelectorAll(`:scope > ${NAME}`) || [])]
        .slice(SHOW_FIRST)
        .map((name) => ({ label: name.textContent.trim(), icon: '--se-icon-store', run: () => name.click() }))
        .filter((item) => item.label));
  }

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
        link.setAttribute('aria-haspopup', 'menu');
        link.addEventListener('click', onMoreNames);
      }
      list.classList.add('se-assoc-collapsed');
      const labelStr = SE.t('and {hidden} more', { hidden });
      if (link.textContent !== labelStr) link.textContent = labelStr;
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

  function placePlayAction() {
    for (const el of document.querySelectorAll(PLAY_CONTAINER)) {
      if (!el.matches(PLAY_GREEN) && SE.isRunning(SE.appOf(el)?.appid)) mark(el, 'data-se-action', 'stop');
      else unmark(el, 'data-se-action');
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
   * Each logo's trim kept across restarts (localStorage `se-logo-crops`, [address, crop] oldest
   * first; '' for a logo with nothing to trim, such as an opaque custom logo; an unreadable logo
   * isn't kept, so it's tried again): a logo seen before takes its
   * size at once, while a new one waits for the idle moment its read needs, which comes only once
   * Steam stops building the page (page-reveal.js holds the logo until then).
   */
  const CROPS_KEY = 'se-logo-crops';
  const CROPS_MAX = 300;
  const savedCrops = new Map();
  try {
    const saved = JSON.parse(localStorage.getItem(CROPS_KEY));
    if (Array.isArray(saved)) {
      for (const [source, crop] of saved) if (typeof source === 'string' && typeof crop === 'string') savedCrops.set(source, crop);
    }
  } catch { /* storage refused or unreadable: trims are read again */ }

  function saveCrop(source, crop) {
    savedCrops.delete(source);
    savedCrops.set(source, crop);
    while (savedCrops.size > CROPS_MAX) savedCrops.delete(savedCrops.keys().next().value);
    try {
      localStorage.setItem(CROPS_KEY, JSON.stringify([...savedCrops]));
    } catch { /* storage refused: kept for this session only */ }
  }

  /*
   * Pixel reads must stay on the CPU. A default 2D canvas is GPU-backed, and reading it back
   * (getImageData) stalls Steam's GPU process; at 4K the whole main window then repaints
   * black for about a second while every tile is rastered again. `willReadFrequently`
   * keeps the canvas in software. Every sample is small enough to read in a millisecond or
   * two, so it's read at once: an idle callback waited up to its 1 s timeout while Steam built
   * the page.
   */
  const LOGO_SAMPLE = 512;

  /*
   * The art shrunk to `max` px on its long side, off the main thread: createImageBitmap decodes
   * and scales a fetched file (a Blob) there, while from an <img> it works on the main thread.
   * Drawn full size into the canvas, the decode and scale took ~140 ms of one idle callback, a
   * long task. A file the fetch can't have (no CORS) is shrunk from the image itself. An image
   * still loading (its size unknown) is fetched at `max` px wide, its height kept in proportion.
   */
  const sameOrigin = (url) => {
    try {
      return new URL(url, location.href).origin === location.origin;
    } catch {
      return false; /* not a URL: fetched */
    }
  };

  async function sampleOf(img, source, max) {
    const scale = img.naturalWidth ? Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)) : 0;
    const size = scale
      ? {
        resizeWidth: Math.max(1, Math.round(img.naturalWidth * scale)),
        resizeHeight: Math.max(1, Math.round(img.naturalHeight * scale)),
        resizeQuality: 'low',
      }
      : { resizeWidth: max, resizeQuality: 'low' };
    // A drawn image of this window's own origin is read as it is: a fetch of its address isn't
    // served from the image's copy, and a big hero downloaded again took seconds
    if (scale && sameOrigin(img.currentSrc || img.src)) {
      try {
        return await createImageBitmap(img, size);
      } catch { /* not readable as drawn: fetched below */ }
    }
    try {
      const response = await fetch(source);
      if (response.ok) return await createImageBitmap(await response.blob(), size);
    } catch { /* a file the fetch can't have: shrunk from the image below */ }
    return createImageBitmap(img, size);
  }

  // A sample's pixels ({ data, width, height }), or null when the canvas can't be had
  function pixelsOf(bitmap) {
    const { width, height } = bitmap;
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    try {
      if (!ctx) return null;
      ctx.drawImage(bitmap, 0, 0);
      return { data: ctx.getImageData(0, 0, width, height).data, width, height };
    } finally {
      // Free the backing stores now rather than at the next GC.
      canvas.width = canvas.height = 0;
      bitmap.close();
    }
  }

  /*
   * measure(pixels) on the art shrunk to `max` px; null when the art can't be read. Steam may
   * load remote artwork without CORS: an anonymous copy then gives pixel access.
   */
  async function readArt(img, source, max, measure) {
    const read = async (from) => {
      const pixels = pixelsOf(await sampleOf(from, source, max));
      return pixels ? measure(pixels) : null;
    };
    try {
      return await read(img);
    } catch (error) {
      if (error.name !== 'SecurityError') return null;
    }
    const copy = new Image();
    copy.crossOrigin = 'anonymous';
    copy.src = source;
    try {
      await copy.decode();
      return await read(copy);
    } catch {
      return null;
    }
  }

  function measureLogoCrop({ data, width, height }) {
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

  // The trim, '' when the logo has no clear edge, null when its pixels can't be read
  const readLogoCrop = (img, source) => readArt(img, source, LOGO_SAMPLE, measureLogoCrop);
  // Its own address, also while it shows its untagged copy on an HDR screen (core/runtime-art.js)
  const logoSrc = (img) => SE.logoSource?.(img) ?? srcOf(img);

  function sizeLogo(img) {
    const source = logoSrc(img);
    if (logoSources.get(img) === source) return;
    img.style.removeProperty(LOGO_CROP);
    // A logo trimmed before: its trim at once, before it has even loaded
    if (source && savedCrops.has(source)) {
      logoSources.set(img, source);
      setVar(img, LOGO_CROP, savedCrops.get(source));
      img.__seLogoDone = source;
      return;
    }
    if (!source || !img.complete || !img.naturalWidth) return;

    logoSources.set(img, source);
    if (!logoCrops.has(source)) {
      if (logoCrops.size >= 80) logoCrops.delete(logoCrops.keys().next().value);
      logoCrops.set(source, readLogoCrop(img, source));
    }
    logoCrops.get(source).then(crop => {
      if (crop && logoSizingActive && img.isConnected && img.matches(LOGO) && logoSrc(img) === source) {
        setVar(img, LOGO_CROP, crop);
      }
      // Trimmed (or nothing to trim): the logo may show now (page-reveal.js); kept for next time
      img.__seLogoDone = source;
      if (crop != null && logoSizingActive) saveCrop(source, crop);
      ns.schedule();
    });
  }

  // The logo at its final size: loaded, and trimmed when trimming is on
  const logoSettled = (img) =>
    !logoSizingActive || !centredLogo() || (img.complete && img.__seLogoDone === logoSrc(img));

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
    LOGO, LOGO_CROP, logoSettled, onLogoLoad, readArt, placeLabels, placeMoreNames, placePlayAction, placePlayBarIcons,
    placeShortcutStats, placeStatKinds, placeStatus, sizeLogos, sizeStatOpen, statusKindOf, stopLogos,
  });
})(window.__se);
