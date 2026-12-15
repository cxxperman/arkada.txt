/*
 * Continues achievements.js, listed right after it: achievements in the activity feed, with the
 * card's tips on each, and a day's whole list drawn in place of Steam's "+N".
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { drop, ICON_WRAP, live, tipped, toAch, withTip } = ns;
  const { C, fromProps, mark, props: propsOf, unmark } = SE;

  const noop = () => {};
  noop.__se = true;
  const tipHosts = new Set();
  live.muteAll = null;

  function muteHost(h) {
    const p = propsOf(h);
    if (p) {
      for (const k of ['onMouseEnter', 'onPointerEnter']) {
        if (typeof p[k] === 'function' && !p[k].__se) p[k] = noop;
      }
    }
  }

  function featuredData(icon, host) {
    const clone = icon.closest('.se-ach-clone');
    if (clone?.__seAch) return clone.__seAch;
    const isA = (x) =>
      x &&
      typeof x === 'object' &&
      (typeof x.name === 'string' || typeof x.strName === 'string' || 'icon_achieved' in x);

    for (const start of [icon, host]) {
      const found = fromProps(start, 25, (p) => {
        const tc = p.toolTipContent?.props;
        const x = isA(tc?.achievement) ? tc.achievement : isA(p.achievement) ? p.achievement : null;
        if (!x) return null;
        // The current icon component gets the global rate beside the achievement, not on it.
        return { x, prog: tc && tc.achievement === x ? tc.progress : p.progress, rate: p.globalUnlockPercentage };
      });
      if (!found) continue;
      const { x, prog, rate } = found;
      const out = toAch(
        {
          ...x,
          name: x.name ?? x.strName,
          description: x.description ?? x.strDescription,
          icon_achieved: x.icon_achieved ?? x.strImage ?? x.icon,
        },
        false,
        prog?.achievements || (prog && x.internal_key !== undefined ? { [x.internal_key]: prog } : null)
      );
      if (!out.rt && typeof prog?.unlock_time === 'number') out.rt = prog.unlock_time;
      if (!out.rt && typeof x.rtUnlocked === 'number') out.rt = x.rtUnlocked;
      if (x.bAchieved === false) out.locked = true;
      if (!out.icon) out.icon = icon.querySelector('img')?.src || '';
      if (typeof out.flAchieved !== 'number' && typeof rate === 'number') out.flAchieved = rate;
      return out;
    }

    const scope = icon.closest('[role="link"]') || icon.closest(`.${C.Featured}`) || host.parentElement || host;
    const img = icon.querySelector('img');
    const name = scope.querySelector(`.${C.Featured_Name}`)?.textContent || img?.alt || '';
    const desc = scope.querySelector(`.${C.Desc}`)?.textContent || '';
    return name ? { name, description: desc, icon: img?.currentSrc || img?.src || '', locked: false, rt: 0 } : null;
  }

  const FEED_ACH = `:is(.${C.PrimaryAchievement}, .PrimaryAchievement)`;

  function placeAchFeatured() {
    for (const sec of document.querySelectorAll('[data-se-sec="activity"]')) {
      for (const icon of sec.querySelectorAll(ICON_WRAP)) {
        if (!icon.closest(FEED_ACH)) continue;
        let host = null;
        for (let n = icon; n && n !== sec; n = n.parentElement) {
          const p = propsOf(n);
          if (p && (p.onMouseEnter || p.onPointerEnter)) {
            host = n;
            break;
          }
        }
        host = host || icon.closest('[role="link"]') || icon;
        const a = featuredData(icon, host);
        if (!a) continue;
        /*
         * Steam's hover target is only the icon (AchievementHoverContainer); the tip opens from
         * the whole tile, name and description included (the description is clipped to two lines).
         */
        const tile = icon.closest(FEED_ACH) || host;
        host.__seAch = tile.__seAch = a;
        muteHost(host);
        tipHosts.add(host);
        if (tipped.has(tile)) continue;
        withTip(tile, () => (icon.isConnected ? icon : tile), () => muteHost(host));
      }
    }
    for (const h of tipHosts) {
      if (!h.isConnected) tipHosts.delete(h);
    }
    if (!live.muteAll && tipHosts.size) {
      live.muteAll = () => {
        for (const h of tipHosts) muteHost(h);
      };
      // pointerout precedes the compat mouse events, so one listener re-mutes before either enter.
      document.addEventListener('pointerout', live.muteAll, true);
    }
  }

  const ACH_GRID = `:is(.${C.ActivityAchievementUnlocked}, .ActivityAchievementUnlocked)`;
  const ACH_REST = `:is(.${C.AppActivityDay_RemainderContainer}, .RemainderContainer)`;
  const ACH_NAME = `:is(.${C.Featured_Name}, .Name)`;
  const ACH_DESC = `:is(.${C.Desc}, .Desc, .Description)`;

  function placeFeedAchAll() {
    for (const grid of document.querySelectorAll(`[data-se-sec="activity"] ${ACH_GRID}`)) {
      const rest = [...grid.children].find((c) => c.querySelector(ACH_REST) || c.matches(ACH_REST));
      const list = fromProps(grid, 8, (p) => (p.event?.achievements?.length ? p.event.achievements : undefined));
      const steamTiles = [...grid.children].filter(
        (c) => !c.classList.contains('se-ach-clone') && c !== rest && (c.matches(FEED_ACH) || c.querySelector(FEED_ACH))
      );
      const extra = list ? [...list].slice(steamTiles.length) : [];
      const key = extra.map((x) => x.strID).join(',');
      if (!rest || !extra.length || !steamTiles.length) {
        grid.querySelectorAll(':scope > .se-ach-clone').forEach(drop);
        if (rest) unmark(rest, 'data-se-hidden');
        continue;
      }
      mark(rest, 'data-se-hidden');
      if (grid.__seAchKey === key && grid.querySelector(':scope > .se-ach-clone')) continue;
      grid.__seAchKey = key;
      grid.querySelectorAll(':scope > .se-ach-clone').forEach(drop);
      const tpl = steamTiles[0];
      for (const x of extra) {
        const tile = tpl.cloneNode(true);
        tile.classList.add('se-ach-clone');
        tile.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
        tile.querySelectorAll('[data-se-tip], [data-se-fr-pic]').forEach((el) => {
          el.removeAttribute('data-se-tip');
          el.removeAttribute('data-se-fr-pic');
        });
        const img = tile.querySelector('img');
        if (img) {
          img.removeAttribute('srcset');
          img.src = x.strImage || '';
          img.alt = x.strName || '';
        }
        const nm = tile.querySelector(ACH_NAME);
        const ds = tile.querySelector(ACH_DESC);
        if (nm) nm.textContent = x.strName || '';
        if (ds) ds.textContent = x.strDescription || '';
        const a = toAch({ ...x, name: x.strName, description: x.strDescription, icon_achieved: x.strImage }, false, null);
        if (typeof x.rtUnlocked === 'number') a.rt = x.rtUnlocked;
        tile.__seAch = a;
        grid.insertBefore(tile, rest);
      }
    }
  }

  Object.assign(ns, {
    placeAchFeatured, placeFeedAchAll, tipHosts,
    // The feed's achievement parts, for feed-groups.js
    ACH_GRID, ACH_REST, ACH_TILE: FEED_ACH,
  });
})(window.__se);
