/*
 * The art behind a rebuilt dialog's top (.se-dialog-art) and its game capsules
 * (.se-dialog-capsules), styled in client/dialogs/dialogs-rebuilt.css: a game's art in the game and
 * collection dialogs, a friend's or a group's in the friend and group dialogs; also used beyond
 * client/dialogs/ (the Settings window's pages, client/shared/mini-profile.js). Both work through a game's copies with Steam's own list first
 * (SE.heroURLs / SE.headerURLs, SE.art in core/runtime-art.js), so newer games' hashed art loads,
 * and both are marked [data-ready] once their image has loaded.
 *
 *   SE.dialogArt.hero(host, appid, className?)  appends the art to host; null when there is none
 *   SE.dialogArt.friend(host, accountId, url)   a friend's profile background as the art (its
 *                                               video when it moves), else their picture (url)
 *                                               blurred
 *   SE.dialogArt.picture(host, url)             a small picture (a face, a group's) as the art,
 *                                               blurred into a wash
 *   SE.dialogArt.capsules(appids)               the first three games' capsules, fanned
 *   SE.dialogArt.fitWindow(root, { shrink })    grows a popped-out dialog's window to the
 *                                               rebuilt dialog, taller or wider (shrink: or
 *                                               sheds the height it doesn't use); returns
 *                                               the cancel
 *   SE.dialogArt.names(names)                   several games' names: "A and B", "A, B and 3 more"
 *   SE.dialogArt.buttonBoxes(...buttons)        marks the boxes holding a footer's buttons
 *                                               [data-se-dlg-buttons] (not the footer itself);
 *                                               returns them, for the unmark
 */
((SE) => {
  const MAX_CAPSULES = 3;
  const GROW_MS = 300; // a window's resize, at most
  const { el, t } = SE;

  // An image through its copies inside `box`, which is marked ready on load; on failure onFail
  // (by default, the box dropped)
  const fill = (box, urls, onFail = () => box.remove()) => {
    const img = SE.art.img(urls, '', onFail);
    img.addEventListener('load', () => SE.mark(box, 'data-ready'), { once: true });
    box.append(img);
  };

  const hero = (host, appid, className = '') => {
    const urls = SE.run(() => SE.heroURLs(appid)) || [];
    if (!host || !urls.length) return null;
    const art = el('div', `${className} se-dialog-art`.trim());
    art.setAttribute('aria-hidden', 'true');
    fill(art, urls);
    host.append(art);
    return art;
  };

  const picture = (host, url) => {
    if (!host || !url) return null;
    const art = el('div', 'se-dialog-art');
    art.setAttribute('aria-hidden', 'true');
    art.dataset.kind = 'avatar';
    fill(art, [url]);
    host.append(art);
    return art;
  };

  const friend = (host, accountId, avatarUrl) => {
    if (!host) return null;
    const art = el('div', 'se-dialog-art');
    art.setAttribute('aria-hidden', 'true');
    host.append(art);
    // No background, or it failed: their picture, blurred into a wash (dialogs-rebuilt.css)
    const blurred = () => {
      if (!art.isConnected) return;
      art.replaceChildren();
      if (!avatarUrl) return art.remove();
      art.dataset.kind = 'avatar';
      fill(art, [avatarUrl]);
    };
    SE.run(() => SE.profileBackground(accountId))?.then((bg) => {
      if (!art.isConnected) return;
      // Reduced motion: the still when there is one, else the video's first frame
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (bg?.video && !(calm && bg.still)) {
        const video = document.createElement('video');
        Object.assign(video, { src: bg.video, muted: true, loop: true, autoplay: !calm, playsInline: true });
        video.addEventListener('loadeddata', () => SE.mark(art, 'data-ready'), { once: true });
        video.addEventListener('error', blurred, { once: true });
        art.append(video);
      } else if (bg?.still) {
        fill(art, [bg.still], blurred);
      } else {
        blurred();
      }
    }, blurred);
    return art;
  };

  const capsules = (appids) => {
    const stack = el('div', 'se-dialog-capsules');
    stack.setAttribute('aria-hidden', 'true');
    for (const appid of appids.slice(0, MAX_CAPSULES)) {
      const urls = SE.run(() => SE.headerURLs(appid)) || [];
      if (!urls.length) continue;
      const capsule = el('div', 'se-dialog-capsule');
      fill(capsule, urls);
      stack.append(capsule);
    }
    return stack;
  };

  /*
   * Popped out, a dialog is its window, sized by Steam to its own dialog: the window grows to fit
   * the rebuilt one, next frame once it is laid out (SteamClient's ResizeTo takes CSS pixels with
   * `true`, as Settings sizes its window in client/settings/dialog/window.js). With shrink, a
   * window taller than the rebuilt dialog sheds the room between its body's lowest part and its
   * footer (pinned to the window's foot), down to the footer's usual gap.
   * ResizeTo keeps the window's top left corner, so a grown one moves back by half of what it
   * gained, to the middle Steam opened it on. Not with shrink: that one is fitted again while in
   * use, and its top would jump under the pointer.
   */
  const recentre = async (place, was, grown, gainedW, gainedH) => {
    try {
      const { x, y } = await was;
      place.move(x - (gainedW * devicePixelRatio) / 2, y - (gainedH * devicePixelRatio) / 2);
      await Promise.all([grown, place.read()]); // sized, and answered once it has moved
    } catch { /* the window closed meanwhile, or Steam dropped the call: it stays where it grew */ }
  };
  const fitWindow = (root, { shrink = false } = {}) => {
    const frame = requestAnimationFrame(() => fit(root, shrink));
    return () => cancelAnimationFrame(frame);
  };
  const fit = (root, shrink) => {
    const win = window.SteamClient?.Window;
    if (document.title === 'Steam' || !win?.ResizeTo) return undefined;
    // A body that scrolls hides its overflow from the dialog's own height: add what it hides
    const body = root.querySelector('.DialogBody');
    const hidden = body ? body.scrollHeight - body.clientHeight : 0;
    const box = root.getBoundingClientRect();
    const need = Math.ceil(Math.max(box.top + root.scrollHeight, innerHeight + hidden));
    // A dialog wider than Steam's (its min-width) is cut at the window's right edge: the same
    // margin both sides
    const needW = Math.ceil(Math.max(2 * Math.max(box.left, 0) + root.scrollWidth, innerWidth));
    if (need > innerHeight + 1 || needW > innerWidth + 1) {
      const width = Math.min(needW, screen.availWidth || needW);
      const height = Math.min(need, screen.availHeight || need);
      const [gainedW, gainedH] = [width - innerWidth, height - innerHeight]; // read before the resize
      const place = shrink ? null : SE.windowPlace(window);
      const was = place?.read(); // asked before the resize too
      const grown = new Promise((done) => {
        addEventListener('resize', done, { once: true });
        setTimeout(done, GROW_MS);
      });
      SE.run(() => win.ResizeTo(width, height, true));
      return place && recentre(place, was, grown, gainedW, gainedH);
    }
    if (!shrink) return undefined;
    const footer = root.querySelector('.DialogFooter');
    const parts = [...(root.querySelector('.DialogBody')?.children || [])].filter((node) => node.getClientRects().length);
    if (!footer || !parts.length) return undefined;
    const bottom = Math.max(...parts.map((node) => node.getBoundingClientRect().bottom));
    const slack = Math.floor(footer.getBoundingClientRect().top - bottom - SE.px('--se-space-6'));
    if (slack > 8) SE.run(() => win.ResizeTo(innerWidth, innerHeight - slack, true));
    return undefined;
  };

  // The first two names, then how many more
  const names = (list) => {
    const shown = list.slice(0, 2).filter(Boolean);
    const more = list.length - shown.length;
    const vars = { first: shown[0] ?? '', second: shown[1], n: more.toLocaleString() };
    if (shown.length < 2) return more ? t.n(more, '{first} and {n} more', '{first} and {n} more', vars) : vars.first;
    return more ? t.n(more, '{first}, {second} and {n} more', '{first}, {second} and {n} more', vars) : t('{first} and {second}', vars);
  };

  // The box a footer's buttons sit in, marked for a rule keyed by it: as `.DialogFooter :has(>
  // .DialogButton)` it was tried on every element of every window
  const buttonBoxes = (...buttons) => {
    const boxes = new Set();
    for (const button of buttons) {
      const box = button?.parentElement;
      if (box && !box.matches('.DialogFooter') && box.closest('.DialogFooter')) boxes.add(box);
    }
    for (const box of boxes) SE.mark(box, 'data-se-dlg-buttons');
    return [...boxes];
  };

  SE.dialogArt = { hero, friend, picture, capsules, fitWindow, names, buttonBoxes };
})(window.__se);
