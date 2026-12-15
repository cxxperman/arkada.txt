/*
 * Achievements card: progress rings, rarity tiers, icon rows that fill the card, unlock tooltips,
 * the progress banner and the latest unlock. Continued by achievements-feed.js (the activity
 * feed's achievements), listed right after it.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { day, drop, listed, own, parseCount, placePopup, routeApp, schedule, steamClient, when } = ns;
  const { live } = ns;

  const { C, esc, fromProps, mark, cssVar: setVar, unmark } = SE;

  function placeAchRings() {
    // The play bar's stat: its trophy turns gold once every achievement is unlocked, a still glow
    // behind it and three stars twinkling in turn (.se-ach-shine, play-bar.css)
    for (const el of document.querySelectorAll(`.${C.InPage} .${C.MiniAchievements}`)) {
      const n = parseCount(el.querySelector(`.${C.AchievementCountLabel}`)?.textContent);
      const shine = el.querySelector(':scope > .se-ach-shine');
      if (n && n[0] >= n[1]) {
        mark(el, 'data-se-ach-done');
        if (!shine) {
          const s = own('span', 'se-ach-shine');
          s.setAttribute('aria-hidden', 'true');
          s.innerHTML = '<i></i><i></i><i></i>';
          el.prepend(s);
        }
      } else {
        unmark(el, 'data-se-ach-done');
        drop(shine);
      }
    }
    for (const el of document.querySelectorAll(`.${C.HighlightDiv}`)) {
      const n = parseCount(el.querySelector(`.${C.UnlockedLabel}`)?.textContent);
      if (!n) continue;
      setVar(el, '--se-pct', String(Math.min(100, Math.round((100 * n[0]) / n[1]))));
      mark(el, 'data-se-count', `${n[0]}/${n[1]}`);
    }
  }

  /* ---------- Rarity tiers ---------- */

  // Tier by global unlock rate (flAchieved: % of players), shared with the toasts (SE.rarity in core.js).
  const { TIERS, tierOf, fmtPct } = SE.rarity;

  // One sparkle per tier rank (unlocked only) and the tier's initial (SE.rarity.fx).
  const tierFx = SE.rarity.fx;
  // Tiers or the plain % (the Rarity tiers setting): part of every cache key below, so a change redraws
  const tiersMode = () => (tierOf(1) ? 'tiers' : 'plain');

  function decorateTier(el, a) {
    const t = tierOf(a?.flAchieved);
    const sig = t ? `${t.id}:${a.locked ? 1 : 0}` : '';
    const fx = el.querySelector(':scope > .se-ach-fx');
    if (el.__seTier === sig && Boolean(fx) === Boolean(t)) return;
    el.__seTier = sig;
    drop(fx);
    SE.attr(el, 'data-se-tier', t?.id);
    SE.attr(el, 'data-se-tier-locked', t && a.locked ? '' : null);
    if (t) el.appendChild(tierFx(t, a.locked));
  }

  function toAch(a, locked, prog) {
    const hide = locked && a.hidden;
    const pct = [a.global_achieved_percent, a.flAchieved, a.percent, a.unlock_percent].find(
      (v) => typeof v === 'number'
    );
    return {
      name: hide ? SE.t('Hidden achievement') : a.name || a.api_name || '',
      description: hide ? '' : a.description || a.desc || '',
      icon: hide ? '' : (locked ? a.icon_unachieved : a.icon_achieved) || a.icon_achieved || '',
      id: a.api_name || a.internal_name || a.strID || '',
      flAchieved: pct,
      hidden: hide,
      locked,
      rt: (prog && a.internal_key !== undefined && prog[a.internal_key]?.unlock_time) || 0,
    };
  }

  let tip = null;

  function showTip(host, anchor = host) {
    const a = host.__seAch;
    if (!a) return;
    const pct = typeof a.flAchieved === 'number' ? a.flAchieved : NaN;
    const tier = tierOf(pct);
    if (!tip) tip = own('div', 'se-ach-tip');
    const img = a.icon ? `<img src="${esc(a.icon)}" alt="">` : '<span class="se-ach-q">?</span>';
    const whenStr = esc(a.locked ? SE.t('Locked') : a.rt ? SE.t('Unlocked {when}', { when: when(a.rt) }) : SE.t('Unlocked'));
    tip.innerHTML =
      `<div class="se-ach-tip-main"><div class="se-ach-tip-ico${a.locked ? ' se-locked' : ''}">${img}</div>` +
      `<div class="se-ach-tip-text"><div class="se-ach-tip-name">${esc(a.name)}</div>${a.description ? `<div class="se-ach-tip-desc">${esc(a.description)}</div>` : ''}</div></div>` +
      // A friend's unlock in the feed says how it stands with you (feed-groups.js sets mine)
      (a.mine === undefined
        ? ''
        : `<div class="se-ach-tip-mine"${a.mine ? ' data-got' : ''}>${esc(a.mine ? (a.mine.rt ? SE.t('You unlocked it {when}', { when: day(a.mine.rt) }) : SE.t('You unlocked it')) : SE.t('You haven’t unlocked it yet'))}</div>`) +
      `<div class="se-ach-tip-info"><div class="se-ach-tip-when">${whenStr}</div>` +
      (tier
        ? `<div class="se-ach-tip-pct" data-se-tier="${tier.id}">${esc(tier.name)} · ${esc(SE.t('{pct}% of players', { pct: fmtPct(pct) }))}</div>`
        : Number.isFinite(pct)
          ? `<div class="se-ach-tip-pct">${esc(SE.t('{pct}% of players', { pct: fmtPct(pct) }))}</div>` // Rarity tiers off
          : '') +
      '</div>';
    tip.toggleAttribute('data-locked', Boolean(a.locked));
    placePopup(tip, anchor);
  }

  const hideTip = () => tip?.removeAttribute('data-on');

  /*
   * Tips by delegation: each element with a tip is kept here with its anchor and what entering it
   * does first (a feed tile mutes Steam's own hover); four listeners on the document show and hide
   * them, in capture (Steam's React handlers can stop the bubbling). On each element they were
   * four listeners per icon, ~600 on a game page with a long feed. destroy() takes them off
   * (unbindTips); a re-run starts a new map.
   */
  const tipped = new WeakMap(); // element → { anchor, enter }
  const tippedOf = (node) => {
    for (let n = node; n && n.nodeType === 1; n = n.parentElement) if (tipped.has(n)) return n;
    return null;
  };
  const enterTip = (event) => {
    const el = tippedOf(event.target);
    if (!el || el.contains(event.relatedTarget)) return;
    const { anchor, enter } = tipped.get(el);
    if (event.type === 'mouseover') enter?.();
    showTip(el, anchor?.() || el);
  };
  const leaveTip = (event) => {
    const el = tippedOf(event.target);
    if (el && !el.contains(event.relatedTarget)) hideTip();
  };
  const TIP_EVENTS = [['mouseover', enterTip], ['focusin', enterTip], ['mouseout', leaveTip], ['focusout', leaveTip]];
  let tipsListening = false;
  function unbindTips() {
    if (!tipsListening) return;
    tipsListening = false;
    for (const [type, fn] of TIP_EVENTS) document.removeEventListener(type, fn, true);
  }
  function withTip(el, anchor, enter) {
    tipped.set(el, { anchor, enter });
    if (tipsListening) return;
    tipsListening = true;
    for (const [type, fn] of TIP_EVENTS) document.addEventListener(type, fn, true);
  }

  const ACH_ROW = `.${C.IconRow}`;
  const ACH_ITEM = `.${C.ItemWrapper}`;
  const ACH_LOCKED = `.${C.UnachievedSection}`;
  // Steam draws achievement icons with two components: the legacy one (activity feed) and the
  // current one (card rows, latest unlock). The current one takes the rate as a separate prop.
  const ICON_WRAP = `:is(.${C.AchievementIconWrapper}, .${C.HiddenLabel_AchievementIconWrapper})`;

  const rowList = (row, locked) =>
    fromProps(row, 30, (p) => {
      const l = p.achievements;
      if (
        !Array.isArray(l) ||
        !l.length ||
        typeof l[0] !== 'object' ||
        !('icon_achieved' in l[0] || 'icon_unachieved' in l[0])
      ) {
        return null;
      }
      return l.map((a) => toAch(a, locked, p.progress?.achievements));
    });

  const fiberAppId = (el) =>
    fromProps(el, 120, (p) =>
      [
        p.overview?.appid,
        p.appid,
        p.appId,
        p.unAppID,
        p.nAppID,
        p.app?.appid,
        p.details?.unAppID,
        p.appDetails?.unAppID,
        p.appOverview?.appid,
      ].find((v) => typeof v === 'number' && v > 0)
    );

  /*
   * A 120-deep fiber walk per card on every pass adds up, so the answer is kept per element
   * for as long as Steam's route names the same app (switching games changes the route; React
   * may reuse the same nodes for the next game).
   */
  const appIds = new WeakMap();
  const appIdOf = (el) => {
    const routeId = routeApp();
    if (routeId && appIds.get(el) === routeId) return routeId;
    const fromFiber = fiberAppId(el);
    // Cache only an answer the route agrees with: a reused node can still hold the last game.
    if (routeId && fromFiber === routeId) appIds.set(el, routeId);
    return fromFiber || routeId;
  };

  // One fetch of the player's achievements per app, shared by the icon rows and the banner.
  // Re-fetched when the card's "x/y" label changes (a new unlock).
  const asked = new Map();

  function digest(all) {
    const to = (a) => ({
      id: a.strID || '',
      name: a.strName || a.strID || '',
      description: a.strDescription || '',
      icon: a.strImage || '',
      flAchieved: a.flAchieved,
      rt: a.rtUnlocked || 0,
      hidden: Boolean(a.bHidden),
      locked: !a.bAchieved,
    });
    const unlocked = all
      .filter((a) => a.bAchieved)
      .map(to)
      .sort((a, b) => b.rt - a.rt);
    const locked = all
      .filter((a) => !a.bAchieved)
      .map(to)
      .sort((a, b) => a.hidden - b.hidden || (b.flAchieved || 0) - (a.flAchieved || 0));

    const tiers = TIERS.map((t) => ({ ...t, got: 0, total: 0 }));
    // Each tier's count, and a rarity inside it (the banner's tile draws the tier's effects from it)
    for (const a of [...unlocked, ...locked]) {
      const t = tierOf(a.flAchieved);
      if (!t) continue;
      const slot = tiers[TIERS.indexOf(t)];
      slot.total++;
      if (!a.locked) slot.got++;
      slot.pct ??= a.flAchieved;
    }
    const times = unlocked.map((a) => a.rt).filter((rt) => rt > 0);
    const rarest = unlocked
      .filter((a) => typeof a.flAchieved === 'number')
      .reduce((best, a) => (!best || a.flAchieved < best.flAchieved ? a : best), null);

    return {
      all,
      unlocked,
      locked,
      pct: new Map(all.map((a) => [a.strID, a.flAchieved])),
      // Each achievement as the feed asks about it: yours or not, when, secret, how rare
      byId: new Map(all.map((a) => [a.strID, { got: Boolean(a.bAchieved), rt: a.rtUnlocked || 0, hidden: Boolean(a.bHidden), pct: a.flAchieved }])),
      summary: {
        got: unlocked.length,
        total: all.length,
        tiers,
        first: times.length ? Math.min(...times) : 0,
        last: times.length ? Math.max(...times) : 0,
        rarest,
        recent: unlocked.slice(0, RECENT),
        remaining: locked,
      },
    };
  }

  const ASKED_MAX = 40;
  const RECENT = 3; // the latest unlocks under the banner

  /*
   * A non-Steam game's achievements: a plugin's (Steam Cartridges), in Steam's own details store;
   * SteamClient has none for it. A locked hidden one is listed whole there, so it's named here as
   * Steam's are; a rate of 0 is one the plugin doesn't know (it would make every one Legendary).
   */
  const ownLists = new WeakMap(); // the store's list → { key, data }
  function ownAchData(appid, key) {
    const list = SE.run(() => SE.global('appDetailsStore').GetAchievements(appid));
    if (!Array.isArray(list?.vecAchieved)) return null;
    const had = ownLists.get(list);
    if (had?.key === key) return had.data;
    const all = new Map();
    for (const a of [...list.vecAchieved, ...(list.vecUnachieved || []), ...(list.vecHidden || [])]) {
      if (all.has(a.strID)) continue;
      const secret = a.bHidden && !a.bAchieved;
      all.set(a.strID, {
        ...a,
        ...(secret ? { strName: SE.t('Hidden achievement'), strDescription: '', strImage: '' } : null),
        flAchieved: a.flAchieved || undefined,
      });
    }
    const data = all.size ? digest([...all.values()]) : null;
    ownLists.set(list, { key, data });
    return data;
  }

  // Steam's server can refuse or miss a request: asked again after each of these, then not until a
  // pass ASK_AGAIN_MS later (once failed, the card kept Steam's plain look for the session)
  const RETRY_MS = [500, 1500];
  const ASK_AGAIN_MS = 30000;
  const ownRun = (live.achRun = {}); // gone with destroy() (main.js), or this file run again
  const alive = () => live.achRun === ownRun;
  async function askAchievements(sc, appid) {
    for (let i = 0; ; i++) {
      try {
        let r = await sc.Apps.GetMyAchievementsForApp(String(appid));
        if (typeof r === 'string') r = JSON.parse(r);
        if (r?.result === 1 && Array.isArray(r.data?.rgAchievements)) return r.data.rgAchievements;
      } catch { /* refused, or an answer that isn't JSON: asked again below */ }
      if (i >= RETRY_MS.length || !alive()) return null;
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS[i]));
    }
  }

  function achData(appid, key) {
    if (SE.isShortcut(SE.run(() => SE.appStore().GetAppOverviewByAppID(appid)))) return ownAchData(appid, key);
    const sc = steamClient();
    if (!appid || !sc) return null;
    const had = asked.get(appid);
    const failed = had && !had.data && !had.waiting && performance.now() - had.at > ASK_AGAIN_MS;
    if (had && had.key === key && !failed) return had.data;
    const entry = { key, data: had?.data || null, waiting: true, at: 0 };
    asked.delete(appid);
    asked.set(appid, entry);
    if (asked.size > ASKED_MAX) asked.delete(asked.keys().next().value);

    askAchievements(sc, appid).then((all) => {
      if (!alive()) return;
      if (all) entry.data = digest(all);
      entry.waiting = false;
      entry.at = performance.now();
      schedule();
    });
    return entry.data;
  }

  const unlockedKey = (el) =>
    el
      .closest('[data-se-sec="achievements"]')
      ?.querySelector(`.${C.UnlockedLabel}`)
      ?.textContent.replace(/\s+/g, ' ') || '';

  // A card's data asked again when its unlocked count or the tiers setting changes
  const achKey = (el) => `${unlockedKey(el)}|${tiersMode()}`;
  const clientLists = (row) => achData(appIdOf(row), achKey(row));

  // The player's achievements for the page's game, for the feed: the same fetch the card's rows
  // use (the same key, read from its own page's Achievements card: Steam keeps the page you left
  // mounted), so neither asks again
  const myAchievements = (el) => {
    const label = el.closest(ns.CONTAINER)?.querySelector(`[data-se-sec="achievements"] .${C.UnlockedLabel}`);
    return achData(appIdOf(el), `${label?.textContent.replace(/\s+/g, ' ') || ''}|${tiersMode()}`);
  };

  /*
   * Steam's achievement objects no longer carry the global unlock rate (the row fetches it on
   * its own), so missing rates come from the player's achievement data, matched by API name.
   * Returns how many entries have a rate, which re-keys a row once the data arrives.
   */
  function withRates(list, el) {
    let rated = 0;
    let rates;
    for (const a of list) {
      if (typeof a.flAchieved !== 'number' && a.id) {
        rates ??= clientLists(el)?.pct || null;
        const pct = rates?.get(a.id);
        if (typeof pct === 'number') a.flAchieved = pct;
      }
      if (typeof a.flAchieved === 'number') rated++;
    }
    return rated;
  }

  const achRows = new Map();
  live.achSizer = undefined;
  const ICON = 64; // every game's icons: as many 64 px columns as the card fits, stretched to it
  const ICON_GAP = 8; // .se-ach-row gap, --se-space-2
  const ICON_LEAST = 32; // a row more only while its icons stay this big: a short card keeps fewer rows
  // The Achievement rows setting: 1 to 3
  const iconRows = () => Math.min(3, Number(SE.settings?.get('ach-rows')) || 3);

  // Columns for icons no larger than `size` px (they stretch to the width)
  const colsFor = (w, size) => Math.ceil((w + ICON_GAP) / (Math.max(1, size) + ICON_GAP) - 1e-6);

  /*
   * As many columns as ICON-sized icons fit the card's width, and the setting's rows: the icons
   * shrink so that many fit the room it has (mine.__seRoom, px of height; none known with no band),
   * using no more rows than the list needs (the fewest that show it all, at the largest size), nor
   * more than keep the icons ICON_LEAST px. A list that runs over ends in "+N".
   */
  function iconGrid(count, w, room) {
    const most = iconRows();
    const natural = Math.max(1, Math.floor((w + ICON_GAP) / (ICON + ICON_GAP)));
    let grid;
    for (let rows = 1; rows <= most; rows++) {
      const size = (room - (rows - 1) * ICON_GAP) / rows;
      if (rows > 1 && room > 0 && size < ICON_LEAST) break;
      const cols = room > 0 ? Math.max(natural, colsFor(w, size)) : natural;
      grid = { cols, rows: Math.min(rows, Math.ceil(count / cols)) };
      if (count <= cols * rows) break;
    }
    return grid;
  }

  // Clicks go to Steam's own row (hidden, still mounted), which opens the achievements page.
  const opener = (root) => () => root.querySelector(`${ACH_ITEM} [role="link"], ${ACH_ITEM}, ${ICON_WRAP}`)?.click();

  // An achievement's icon: its tier's effects, locked dimmed, the theme's tip on hover
  function achButton(a, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'se-ach-ico';
    b.toggleAttribute('data-locked', Boolean(a.locked));
    b.__seAch = a;
    b.innerHTML = a.icon ? `<img src="${esc(a.icon)}" alt="" loading="lazy">` : '<span class="se-ach-q">?</span>';
    decorateTier(b, a);
    const tier = tierOf(a.flAchieved);
    b.setAttribute('aria-label', tier ? `${a.name}, ${tier.name}` : a.name);
    withTip(b);
    b.addEventListener('click', onClick);
    return b;
  }

  /*
   * A grid as wide as the card (--se-ach-cols columns, the icons stretched to them); the last
   * cell "+N" when the list runs over. The width comes from the row's ResizeObserver (read there,
   * after layout): the page's pass reading it forced a layout on every pass.
   */
  function fillAchRow(mine) {
    const list = mine.__seList || [];
    const w = mine.__seW;
    if (!w) return;
    const { cols: fits, rows } = iconGrid(list.length, w, fitRecent(mine, list.length, w));
    const room = fits * rows;
    const n = list.length > room ? room - 1 : list.length;
    const key = `${n}/${fits}/${list.length}/${mine.__seSig}`;
    if (mine.dataset.seKey === key) return;
    mine.dataset.seKey = key;
    mine.style.setProperty('--se-ach-cols', String(fits));
    mine.textContent = '';

    const steam = mine.__seSteam;
    const openSteam = opener(steam);
    for (const a of list.slice(0, n)) mine.appendChild(achButton(a, openSteam));
    if (n < list.length) {
      const m = document.createElement('button');
      m.type = 'button';
      m.className = 'se-ach-more';
      m.textContent = `+${list.length - n}`;
      m.addEventListener('click', () => {
        const more = steam.querySelector(`.${C.Featured_RemainderContainer}`) || steam.lastElementChild;
        if (more) more.click();
        else openSteam();
      });
      mine.appendChild(m);
    }
  }

  /*
   * The height the icons have: the band's (layout.js measures it, live.bandH) under the heading,
   * the banner and Steam's set rows ("1 base game set", "11 DLC sets": a game
   * whose achievements come in sets), as tall as they are (in a narrow column, 1080p's, the
   * banner's tiers take a line of their own). 0 without a band. The recent unlocks are left out:
   * fitRecent takes them off it, or hides them.
   */
  const ACH_FRAME = 96; // the heading, the banner's and the recent unlocks' margins, the grid's padding
  const ACH_GROUPS = C.GroupsSection;
  const ACH_ABOVE = `.se-ach-banner, .se-ach-recent, .${ACH_GROUPS}`;

  function iconRoom(row) {
    const sec = row.closest('[data-se-sec="achievements"]');
    const band = live.bandH?.get(sec.closest(ns.CONTAINER)) || 0;
    if (!band) return 0;
    // The section as it's drawn, whatever the band was measured at
    const height = sec.__seAchH || band;
    let above = 0;
    for (const el of sec.querySelectorAll(ACH_ABOVE)) if (!el.matches('.se-ach-recent')) above += el.__seH || 0;
    return Math.max(1, height - ACH_FRAME - above);
  }

  /*
   * The room the icons get: the recent unlocks step aside (data-se-ach-crowded, achievements.css)
   * when that buys the grid a row the Achievement rows setting asks for (a short card, 1080p's);
   * else they stay and the icons take what's under them. Decided from their height as last shown,
   * so hiding them doesn't undo the choice.
   */
  function fitRecent(mine, count, w) {
    const room = mine.__seRoom || 0;
    const recent = mine.closest('[data-se-sec="achievements"]')?.querySelector('.se-ach-recent');
    const h = recent?.__seShownH || 0;
    if (!room || !h) return room;
    const kept = Math.max(1, room - h);
    const hide = iconGrid(count, w, room).rows > iconGrid(count, w, kept).rows;
    SE.attr(recent, 'data-se-ach-crowded', hide ? '' : null);
    return hide ? room : kept;
  }

  /*
   * The grids' widths, and the heights of what stands over them (which change the rows that fit),
   * from the observer's entries: reading them here forced a layout once Steam's own observers had
   * changed the page. A grid has no side padding, so its content box is its clientWidth.
   */
  function onAchSizes(entries) {
    const grids = new Set();
    for (const { target, contentBoxSize, borderBoxSize, contentRect } of entries) {
      if (!target.isConnected) continue;
      if (target.matches(ACH_ABOVE)) {
        target.__seH = borderBoxSize?.[0]?.blockSize ?? contentRect.height;
        if (target.__seH > 0) target.__seShownH = target.__seH;
        const sec = target.closest('[data-se-sec="achievements"]');
        for (const mine of sec?.querySelectorAll('.se-ach-row') || []) grids.add(mine);
      } else if (target.matches('[data-se-sec="achievements"]')) {
        // The section's own (contain: size: the icons don't change it)
        target.__seAchH = contentRect.height;
        for (const mine of target.querySelectorAll('.se-ach-row')) grids.add(mine);
      } else {
        target.__seW = contentBoxSize?.[0]?.inlineSize ?? contentRect.width;
        grids.add(target);
      }
    }
    for (const mine of grids) {
      if (!achRows.has(mine.__seSteam)) continue;
      mine.__seRoom = iconRoom(mine.__seSteam);
      fillAchRow(mine);
    }
  }

  function watchAchSize(el) {
    live.achSizer ??= new ResizeObserver(onAchSizes);
    live.achSizer.observe(el);
  }

  /*
   * The card's sparkles (grid, banner, recent unlocks) stop while it's off screen
   * (data-se-ach-off, achievements.css): dozens of endless twinkles nobody sees.
   */
  live.achSight = undefined;
  function watchAchSight(sec) {
    live.achSight ??= new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) SE.attr(target, 'data-se-ach-off', isIntersecting ? null : '');
    });
    live.achSight.observe(sec);
  }

  // Rarest first; no rate yet (it comes with the player's data) sorts last
  const rarity = (a) => (typeof a.flAchieved === 'number' ? a.flAchieved : 101);

  // A row's achievements: Steam's own list, else the player's data
  function listOfRow(row, locked) {
    const list = rowList(row, locked);
    if (list?.length) return list;
    const api = clientLists(row);
    return api && (locked ? api.locked : api.unlocked);
  }

  /*
   * One grid per card: the unlocked (rarest first), then the locked, all one size. It replaces the
   * card's first row; the locked section, its label too, steps out (data-se-ach-merged) once its
   * achievements are in that grid. A card with nothing unlocked keeps its one locked row as it is.
   */
  function placeAchIcons() {
    const seen = new Set();
    for (const sec of document.querySelectorAll('[data-se-sec="achievements"]')) {
      const rows = [...sec.querySelectorAll(ACH_ROW)];
      const row = rows[0];
      const lockedSec = sec.querySelector(ACH_LOCKED);
      if (!row) {
        if (lockedSec) unmark(lockedSec, 'data-se-ach-merged');
        if (lockedSec) unmark(lockedSec, 'data-se-ach-alone');
        continue;
      }
      const locked = Boolean(row.closest(ACH_LOCKED));
      let list = listOfRow(row, locked);
      let merged = false;
      if (list?.length && !locked) {
        list = [...list].sort((a, b) => rarity(a) - rarity(b));
        const rest = rows.slice(1).filter((r) => r.closest(ACH_LOCKED)).flatMap((r) => listOfRow(r, true) || []);
        if (rest.length) {
          list = [...list, ...rest];
          merged = true;
        }
      }
      SE.attr(lockedSec, 'data-se-ach-merged', merged ? '' : null);
      // The grid in the locked section itself (nothing unlocked in Steam's rows): it sits as the
      // merged grid does, without the section's label and divider (achievements.css)
      SE.attr(lockedSec, 'data-se-ach-alone', locked ? '' : null);
      const groups = sec.querySelector(`.${ACH_GROUPS}`);
      // Watched once per observer (a JS reload makes a new one)
      if (groups && groups.__seSizer !== live.achSizer) {
        watchAchSize(groups);
        groups.__seSizer = live.achSizer;
      }
      const room = iconRoom(row);
      let mine = achRows.get(row);
      if (!list?.length) {
        if (mine) dropAchRow(row, mine);
        unmark(row, 'data-se-replaced');
        continue;
      }
      seen.add(row);
      if (!mine) {
        mine = own('div', 'se-ach-row');
        if (locked) mine.dataset.locked = '';
        achRows.set(row, mine);
        watchAchSize(mine);
        watchAchSize(sec);
        watchAchSight(sec);
      }
      const rated = withRates(list, row);
      mine.__seList = list;
      mine.__seSteam = row;
      mine.__seRoom = room;
      mine.__seSig = `${list.length}:${list[0]?.name || ''}:${list.filter((a) => a.locked).length}:${rated}:${Math.round(room)}:${tiersMode()}`;
      if (row.nextElementSibling !== mine) row.after(mine);
      mark(row, 'data-se-replaced');
      fillAchRow(mine);
    }
    for (const [row, mine] of achRows) {
      if (!seen.has(row) || !row.isConnected) dropAchRow(row, mine);
    }
  }

  function dropSized(el) {
    if (el) live.achSizer?.unobserve(el);
    drop(el);
  }

  function dropAchRow(row, mine) {
    dropSized(mine);
    achRows.delete(row);
  }

  /* ---------- Progress banner ---------- */

  // Replaces Steam's ring + bar with one banner: "In progress" while unlocking, "Mastered" at 100%.
  const CUP = 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4';

  function bannerText(s) {
    const left = s.total - s.got;
    if (!left) {
      const when = s.last ? SE.t('Completed {day}', { day: day(s.last) }) : SE.t('Completed');
      const days = s.first && s.last ? Math.round((s.last - s.first) / 86400) : 0;
      return {
        eyebrow: SE.t('Mastered'),
        title: SE.t('All {total} achievements unlocked', { total: s.total }),
        sub: days > 0 ? `${when} · ${SE.t.n(days, '{n} day after your first unlock', '{n} days after your first unlock')}` : when,
      };
    }
    const pct = Math.floor((100 * s.got) / s.total);
    const stage = left <= 3 ? SE.t('Almost there') : pct < 25 ? SE.t('Just started') : SE.t('In progress');
    let sub = SE.t('{left} to go', { left });
    if (left <= 3) {
      const named = s.remaining.filter((a) => !a.hidden).map((a) => a.name);
      const hidden = s.remaining.length - named.length;
      if (hidden) named.push(SE.t.n(hidden, 'a hidden achievement', '{n} hidden achievements'));
      sub = SE.t('{left} to go: {names}', { left, names: listed(named) });
    } else if (s.rarest) {
      sub += ` · ${SE.t('Rarest so far: {name}, {pct}% of players', { name: s.rarest.name, pct: fmtPct(s.rarest.flAchieved) })}`;
    } else if (!s.got) {
      sub += ` · ${SE.t('Nothing unlocked yet')}`;
    }
    return {
      eyebrow: `${stage} · ${pct}%`,
      title: SE.t('{got} of {total} achievements unlocked', { got: s.got, total: s.total }),
      sub,
    };
  }

  function bannerHtml(s, done) {
    const { eyebrow, title, sub } = bannerText(s);
    return (
      '<span class="se-ach-banner-emblem" aria-hidden="true">' +
      `<svg viewBox="0 0 24 24"><path d="${CUP}"/></svg>` +
      (done ? '<i class="se-ach-spark"></i>'.repeat(4) : '') +
      '</span>' +
      '<div class="se-ach-banner-text">' +
      `<span class="se-ach-banner-eyebrow">${esc(eyebrow)}</span>` +
      `<span class="se-ach-banner-title">${esc(title)}</span>` +
      `<span class="se-ach-banner-sub">${esc(sub)}</span>` +
      '</div>'
    );
  }

  // A tier's tile: the grid's icon tile with the tier's effects, a trophy in the tier's colour
  // (locked while none of the tier is unlocked); a click opens the achievements page
  function tierTile(t, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'se-ach-ico se-ach-tier-tile';
    b.innerHTML = '<i class="se-ach-tier-trophy" aria-hidden="true"></i>';
    b.setAttribute('aria-label', SE.t('{tier}: {got} of {total}', { tier: t.name, got: t.got, total: t.total }));
    decorateTier(b, { flAchieved: t.pct, locked: !t.got });
    b.addEventListener('click', onClick);
    return b;
  }

  // The tiers on the banner's right: each its tile over the tier's count
  function bannerTiers(s, sec) {
    const tiers = s.tiers.filter((t) => t.total);
    if (!tiers.length) return null;
    const box = SE.el('div', 'se-ach-banner-tiers');
    const open = opener(sec);
    for (const t of tiers) {
      const tier = SE.el('span', 'se-ach-banner-tier');
      tier.dataset.seTier = t.id;
      tier.setAttribute('aria-label', SE.t('{tier}: {got} of {total}', { tier: t.name, got: t.got, total: t.total }));
      const count = SE.el('span', 'se-ach-banner-count');
      count.innerHTML = t.got === t.total ? `${t.total}` : `${t.got}<small>/${t.total}</small>`;
      tier.append(tierTile(t, open), count);
      box.appendChild(tier);
    }
    return box;
  }

  const banners = new Map();

  /*
   * Recent unlocks under the banner, in place of Steam's latest-unlock tile (hidden,
   * achievements.css): a line each, the newest first; each icon the grid's, its tip (with the
   * description) and click.
   */
  function bannerRecent(s, sec) {
    if (!s.recent.length) return null;
    const box = own('div', 'se-ach-recent');
    const first = tierOf(s.recent[0].flAchieved);
    if (first) box.dataset.seTier = first.id;
    const eyebrow = SE.el('span', 'se-ach-recent-eyebrow', s.recent.length > 1 ? SE.t('Recent unlocks') : SE.t('Latest unlock'));
    box.appendChild(eyebrow);
    const open = opener(sec);
    for (const a of s.recent) {
      const t = tierOf(a.flAchieved);
      const rate = typeof a.flAchieved === 'number' ? SE.t('{pct}% of players', { pct: fmtPct(a.flAchieved) }) : '';
      const row = SE.el('div', 'se-ach-recent-row');
      if (t) row.dataset.seTier = t.id;
      const text = SE.el('div', 'se-ach-recent-text');
      text.innerHTML =
        `<span class="se-ach-recent-name">${esc(a.name)}</span>` +
        (a.rt ? `<span class="se-ach-recent-when">${esc(day(a.rt))}</span>` : '') +
        `<span class="se-ach-recent-meta">${t ? `<b>${esc(t.name)}</b>${rate ? ' · ' : ''}` : ''}${esc(rate)}</span>`;
      row.append(achButton(a, open), text);
      box.appendChild(row);
    }
    return box;
  }

  /*
   * The card stays hidden while it has no banner of the theme's (layout.css): Steam's plain card
   * showed for a moment as the page built, and again on a return to the page, when Steam renders
   * the card's insides anew in the same element. One whose banner can't be drawn (its data never
   * comes) is marked data-se-ach-ready after READY_MS and shows as Steam's; a pass looks then. With the data
   * still asked for it stays hidden up to READY_MOST_MS: plain, it changed under you as they came.
   */
  const READY_MS = 700;
  const READY_MOST_MS = 4000;
  live.achWaits = new Map(); // card → [first seen, its timer, whether that's the last]

  function revealLate() {
    for (const sec of document.querySelectorAll('[data-se-sec="achievements"]:not([data-se-ach-ready])')) {
      if (sec.querySelector('.se-ach-banner')) continue;
      const wait = live.achWaits.get(sec);
      if (!wait) live.achWaits.set(sec, [performance.now(), setTimeout(schedule, READY_MS)]);
      else {
        const waited = performance.now() - wait[0];
        if (waited < READY_MS) continue;
        if (waited >= READY_MOST_MS || !asked.get(appIdOf(sec))?.waiting) mark(sec, 'data-se-ach-ready');
        else if (!wait[2]) {
          clearTimeout(wait[1]);
          wait[1] = setTimeout(schedule, READY_MOST_MS - waited);
          wait[2] = true;
        }
      }
    }
    // Its banner came after all: the mark goes, or the card's next render would show plain at once
    for (const sec of document.querySelectorAll('[data-se-sec="achievements"][data-se-ach-ready]')) {
      if (sec.querySelector('.se-ach-banner')) unmark(sec, 'data-se-ach-ready');
    }
    // A wait ends with its card's banner too: a later render of the card starts a new one
    for (const [sec, [, timer]] of live.achWaits) {
      const done = sec.hasAttribute('data-se-ach-ready') || sec.querySelector('.se-ach-banner');
      if (sec.isConnected && !done) continue;
      clearTimeout(timer);
      live.achWaits.delete(sec);
    }
  }

  /*
   * The achievements Steam's card counts: its "by status" query (sp.js `ay`: every unlocked one, and
   * the locked ones of sets the player can earn, so not those of DLC they don't own), the result of
   * a QueryObserver in the card's hooks. null when not found: every achievement counts then.
   */
  const steamCounted = (hl) =>
    fromProps(hl, 30, (p, f) => {
      for (let h = f.memoizedState; h && typeof h === 'object' && 'next' in h; h = h.next) {
        const d = h.memoizedState?.getCurrentResult?.()?.data;
        if (Array.isArray(d?.unlocked) && Array.isArray(d.locked)) return [...d.unlocked, ...d.locked];
      }
      return null;
    }, { live: true });

  // The player's data cut to what Steam counts, digested once per data and list size
  const counted = new WeakMap(); // data → { size, data }
  function countedData(data, hl) {
    const list = data && steamCounted(hl);
    if (!list?.length || list.length >= data.all.length) return data;
    const had = counted.get(data);
    if (had?.size === list.length) return had.data;
    const keys = new Set(list.map((a) => a.api_name));
    const kept = data.all.filter((a) => keys.has(a.strID));
    // Steam's names not the player data's (a schema change): every achievement counts
    const cut = kept.length === list.length ? digest(kept) : data;
    counted.set(data, { size: list.length, data: cut });
    return cut;
  }

  function placeAchBanner() {
    const seen = new Set();
    for (const hl of document.querySelectorAll(`[data-se-sec="achievements"] .${C.HighlightDiv}`)) {
      const s = countedData(achData(appIdOf(hl), achKey(hl)), hl)?.summary;
      let el = banners.get(hl);
      if (!s?.total) {
        if (el) {
          dropSized(el.__seRecent);
          dropSized(el);
          banners.delete(hl);
        }
        unmark(hl, 'data-se-replaced');
        continue;
      }
      seen.add(hl);
      if (!el) {
        el = own('div', 'se-ach-banner');
        el.setAttribute('role', 'group');
        banners.set(hl, el);
        watchAchSize(el);
      }
      const done = s.got === s.total;
      const sig = `${s.got}/${s.total}/${s.last}/${tiersMode()}`;
      // A new summary too: after a Rarity tiers change, the fresh one lands under the same sig
      if (el.__seSig !== sig || el.__seSum !== s) {
        el.__seSig = sig;
        el.__seSum = s;
        el.toggleAttribute('data-done', done);
        el.setAttribute('aria-label', SE.t('Achievements: {got} of {total} unlocked', { got: s.got, total: s.total }));
        el.style.setProperty('--se-banner', done ? 'var(--se-gold)' : SE.rarity.progressTone(s.got / s.total));
        el.innerHTML = bannerHtml(s, done);
        const sec = hl.closest('[data-se-sec="achievements"]');
        const tiers = bannerTiers(s, sec);
        if (tiers) el.appendChild(tiers);
        dropSized(el.__seRecent);
        el.__seRecent = bannerRecent(s, sec);
        if (el.__seRecent) watchAchSize(el.__seRecent);
      }
      // Banner, Steam's summary (hidden), then the recent unlocks: placed around the summary, so
      // neither placing moves the other (a move every pass restarted the sparkles' animation)
      if (hl.previousElementSibling !== el) hl.before(el);
      if (el.__seRecent && hl.nextElementSibling !== el.__seRecent) hl.after(el.__seRecent);
      mark(hl, 'data-se-replaced');
    }
    revealLate();
    for (const [hl, el] of banners) {
      if (!seen.has(hl) || !hl.isConnected) {
        dropSized(el.__seRecent);
        dropSized(el);
        banners.delete(hl);
      }
    }
  }

  Object.assign(ns, {
    unbindTips,
    achRows, appIdOf, banners, myAchievements, placeAchBanner, placeAchIcons, placeAchRings,
    // For achievements-feed.js
    ICON_WRAP, tipped, toAch, withTip,
  });
})(window.__se);
