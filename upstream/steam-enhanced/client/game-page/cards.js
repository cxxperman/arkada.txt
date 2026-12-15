/*
 * Left-column cards and card headings: the heading links, DLC grid (from details.vecDLC),
 * Trading Card badge state and the hidden Community card.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { BODY, day, drop, HEADING, isWide, live, own, placePopup, routeApp, SEEK, sharedParent, srcOf } = ns;

  const { C, esc, fromProps, mark, unmark } = SE;

  const LINKED = ['achievements', 'review', 'controller', 'notes', 'dlc', 'cards', 'screenshots', 'workshop'];
  const AT_FOOT = new Set(['cards', 'screenshots']);

  function mainButton(sec, head) {
    const btn = [...sec.querySelectorAll(`${BODY} > :is(.DialogButton, button):not(.se-ach-view)`)].pop() || null;
    if (sec.dataset.seSec === 'achievements') {
      return btn && btn.nextElementSibling && !btn.nextElementSibling.classList.contains('se-ach-view') ? null : btn;
    }
    return (
      btn ||
      [...sec.querySelectorAll('.DialogButton, button')]
        .filter((b) => !b.classList.contains('se-ach-view') && !head.contains(b))
        .pop() ||
      null
    );
  }

  function placeHeadingLinks() {
    for (const sec of document.querySelectorAll(LINKED.map((k) => `[data-se-sec="${k}"]`).join(', '))) {
      const head = sec.querySelector(HEADING);
      const btn = head && mainButton(sec, head);
      let link = sec.querySelector('.se-ach-view:not(.se-ach-manager)');
      if (!btn) {
        drop(link);
        drop(sec.querySelector('.se-ach-manager'));
        continue;
      }
      if (!link) {
        link = own('button', 'se-ach-view');
        link.type = 'button';
        link.addEventListener('click', (e) => {
          e.stopPropagation();
          link.__seBtn?.click();
        });
      }
      link.__seBtn = btn;
      const text = btn.textContent.trim();
      SE.setText(link, text);
      const atFoot = AT_FOOT.has(sec.dataset.seSec);
      link.classList.toggle('se-link-foot', atFoot);
      if (atFoot) {
        const body = btn.closest(BODY) || btn.parentElement;
        if (link.parentElement !== body || link.nextElementSibling) body.appendChild(link);
        unmark(head, 'data-se-has-link');
      } else {
        if (link.parentElement !== head) head.appendChild(link);
        mark(head, 'data-se-has-link');
      }
      mark(btn, 'data-se-replaced');
      if (sec.dataset.seSec === 'achievements') placeAchManager(head, link, btn);
    }
  }

  /*
   * Achievement Manager plugin (compat/achievement-manager): its button goes beside Steam's
   * "View My Achievements", which the theme hides behind its own heading link, so the plugin
   * finds nothing to stand beside. The theme gives it a second heading link instead, before
   * View My Achievements, that opens the plugin: its own API (__achievementManager.open) when the
   * theme can reach it, else its steam://achievementmanager/open/<appid> link. Only while the plugin is on (Millennium marks <html> with its id), and never next to a
   * button the plugin placed itself.
   */
  const AM_PLUGIN = 'achievement-manager';
  const validId = (v) => {
    const id = Number(v);
    return Number.isSafeInteger(id) && id > 0 ? id : undefined;
  };
  // The game: from Steam's button's props, else the library route (/app/<id>)
  const amAppId = (btn) =>
    (btn && fromProps(btn, 60, (p) => validId(p.appid || p.appID || p.unAppID || p.overview?.appid || p.details?.unAppID))) ||
    [...SE.owners()]
      .map((o) => {
        try {
          return /\/app\/(\d+)/.exec(o.MainWindowBrowserManager?.m_lastLocation?.pathname || o.location?.pathname || '')?.[1];
        } catch {
          return undefined;
        }
      })
      .map(validId)
      .find(Boolean);
  // The plugin's own API (window.__achievementManager in Steam's shared context), else its steam:// link
  const amName = (btn) =>
    (btn && fromProps(btn, 60, (p) => p.overview?.display_name || p.details?.strDisplayName || undefined)) || '';
  const amOpen = (id, name) => {
    const api = SE.global('__achievementManager', (a) => typeof a?.open === 'function');
    if (api) return api.open(id, name);
    SE.global('SteamClient')?.URL?.ExecuteSteamURL?.(`steam://achievementmanager/open/${id}`);
  };

  function placeAchManager(head, link, btn) {
    let am = head.querySelector(':scope > .se-ach-manager');
    const on = document.documentElement.classList.contains(AM_PLUGIN) && !document.querySelector('[data-achievement-manager]');
    if (!on) {
      drop(am);
      return;
    }
    if (!am) {
      am = own('button', 'se-ach-view se-ach-manager');
      am.type = 'button';
      am.textContent = 'Achievement Manager';
      am.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = amAppId(am.__seBtn);
        if (!id) return console.warn('[Steam Enhanced] Achievement Manager: no game found for this page');
        try {
          amOpen(id, amName(am.__seBtn));
        } catch (err) {
          console.warn('[Steam Enhanced] Achievement Manager: could not open', err);
        }
      });
    }
    am.__seBtn = btn;
    if (am.nextElementSibling !== link) head.insertBefore(am, link);
  }

  const LEFT_CARDS = ['dlc', 'additionalcontent', 'cards', 'screenshots', 'workshop'];
  const BADGE = `.${C.InnerContainerLower_BadgeSection}, .${C.AppActivityDay_BadgeSection}, .BadgeSection`;
  const isWorded = (b) =>
    b.textContent.trim().length > 2 && !b.classList.contains('se-ach-view') && !b.classList.contains('se-dlc-tile');

  function placeLeftCards() {
    for (const k of LEFT_CARDS) {
      for (const sec of document.querySelectorAll(`[data-se-sec="${k}"]`)) {
        // Never the badge: with a card's art failed, it and one card made the whole body the grid
        const imgs = [...sec.querySelectorAll('img')].filter(
          (i) => !i.closest(`.se-dlc-grid, ${BADGE}`) && isWide(i, 40)
        );
        if (k !== 'workshop' && k !== 'additionalcontent') {
          const g = imgs.length > 1 ? sharedParent(imgs[imgs.length - 2], imgs[imgs.length - 1], sec) : null;
          for (const old of sec.querySelectorAll('[data-se-cgrid]')) {
            if (old !== g) unmark(old, 'data-se-cgrid');
          }
          if (g) mark(g, 'data-se-cgrid');
        }
        if (k === 'workshop' && imgs.length) {
          const worded = [...sec.querySelectorAll('.DialogButton, button')].filter(
            (b) => b.textContent.trim().length > 2
          );
          let a = imgs[0];
          while (
            a.parentElement &&
            a.parentElement !== sec &&
            !worded.some((b) => a.parentElement.contains(b)) &&
            !a.parentElement.querySelector(HEADING)
          ) {
            a = a.parentElement;
          }
          if (a !== sec) mark(a, 'data-se-hidden');
        }
        for (const b of sec.querySelectorAll('.DialogButton, button')) {
          if (!isWorded(b)) continue;
          mark(b, 'data-se-textbtn');
          for (let w = b.parentElement; w && w !== sec && !w.matches(BODY); w = w.parentElement) {
            mark(w, 'data-se-btnwrap');
          }
        }
      }
    }
  }

  function dlcList(sec) {
    const pick = (p) => (Array.isArray(p.details?.vecDLC) ? p.details.vecDLC : null);
    const found = fromProps(sec.querySelector(`.${C.AppDetailsSection}, .AppDetailsSection`) || sec, 12, pick);
    if (found) return found;
    for (
      let el = sec.querySelector('[data-se-cgrid]') || sec.querySelector('img');
      el && sec.contains(el);
      el = el.parentElement
    ) {
      const v = fromProps(el, 12, pick);
      if (v) return v;
    }
    return null;
  }

  const dlcSort = (a, b) =>
    a.bAvailableOnStore && !b.bAvailableOnStore
      ? -1
      : b.bAvailableOnStore && !a.bAvailableOnStore
        ? 1
        : a.rtPurchaseDate == b.rtPurchaseDate
          ? String(a.strName).localeCompare(String(b.strName))
          : b.rtPurchaseDate - a.rtPurchaseDate;

  let label = null;

  function showLabel(el, text, sub) {
    if (!text) return;
    if (!label) label = own('div', 'se-tip-label');
    label.innerHTML = `<div>${esc(text)}</div>${sub ? `<div class="se-tip-sub">${esc(sub)}</div>` : ''}`;
    placePopup(label, el);
  }

  const hideLabel = () => label?.removeAttribute('data-on');

  /*
   * A DLC tile: its header through its copies; a DLC with no art anywhere (one not on the Store, an
   * activation key's) shows the game's own header, as the other tiles show theirs (game: { name,
   * art }, the page's game; its name in the hover label). Without that either: its short name.
   */
  function dlcTile(d, tpl, steamGrid, game) {
    const id = String(d.unAppID);
    const file = d.strHeaderFilename;
    const rt = d.rtStoreAssetModifyTime || 0;
    const STORE = 'https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps';
    const urls = [
      ...new Set(
        [
          file && tpl?.base ? `${tpl.base}/${id}/${file}?c=${rt}` : '',
          file ? `${STORE}/${id}/${file}` : '',
          tpl?.base ? `${tpl.base}/${id}/header.jpg` : '',
          `${STORE}/${id}/header.jpg`,
          `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/header.jpg`,
          // Steam's own drawn picture, when it's this DLC's
          tpl?.src.includes(`/${id}/`) ? tpl.src : '',
        ].filter(Boolean)
      ),
    ];

    const title = d.strName || '';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'se-dlc-tile';
    b.setAttribute('aria-label', title);
    b.__seName = title;
    b.toggleAttribute('data-owned', d.rtPurchaseDate > 0);
    const added =
      d.rtPurchaseDate > 0 ? SE.t('Added {day}', { day: day(d.rtPurchaseDate) }) : '';
    b.addEventListener('mouseenter', () => {
      if (!b.dataset.seDlcMore) showLabel(b, title, added);
    });
    b.addEventListener('mouseleave', hideLabel);

    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    let k = 0;
    let tries = urls;
    img.onerror = () => {
      if (++k < tries.length) {
        img.src = tries[k];
        return;
      }
      if (tries !== urls || !game?.art.length) {
        img.remove();
        b.classList.add('se-dlc-noart');
        return;
      }
      tries = game.art;
      k = 0;
      img.src = tries[0];
    };
    img.src = urls[0];

    const name = document.createElement('span');
    name.className = 'se-dlc-name';
    name.textContent = SE.dlcName(title, game?.name);
    b.append(img, name);

    b.addEventListener('click', (e) => {
      e.stopPropagation();
      // The "+N" tile opens Steam's DLC page, as the heading's link does
      if (b.dataset.seDlcMore) {
        b.closest('[data-se-sec]')?.querySelector('.se-ach-view:not(.se-ach-manager)')?.click();
        return;
      }
      const steamImg = [...steamGrid.querySelectorAll('img')].find((i) => srcOf(i).includes(`/apps/${id}/`));
      if (steamImg) (steamImg.closest('[role="link"], [tabindex]') || steamImg).click();
      else SE.openPage(`https://store.steampowered.com/app/${id}`);
    });
    return b;
  }

  /*
   * The DLC grid shows three rows, its last tile "+N" for the rest: four across, three in a column
   * narrower than NARROW_DLC (data-se-narrow, cards.css), from a ResizeObserver entry's width.
   */
  const DLC_ROWS = 3;
  const NARROW_DLC = 520;
  live.dlcSizer = undefined;

  function fitDlc(grid) {
    const w = grid.__seW;
    if (!w) return;
    const narrow = w < NARROW_DLC;
    grid.toggleAttribute('data-se-narrow', narrow);
    const room = (narrow ? 3 : 4) * DLC_ROWS;
    const tiles = [...grid.children];
    const shown = tiles.length > room ? room - 1 : tiles.length;
    tiles.forEach((t, i) => {
      t.toggleAttribute('data-se-dlc-cut', i > shown);
      const more = i === shown ? tiles.length - shown : 0;
      if (more) {
        t.dataset.seDlcMore = `+${more}`;
        t.setAttribute('aria-label', SE.t.n(more, '{n} more DLC', '{n} more DLC'));
      } else if (t.dataset.seDlcMore) {
        delete t.dataset.seDlcMore;
        t.setAttribute('aria-label', t.__seName || '');
      }
    });
  }

  function placeDlcAll() {
    for (const sec of document.querySelectorAll('[data-se-sec="dlc"]')) {
      let steamGrid = [...sec.querySelectorAll('[data-se-cgrid]')].find((g) => !g.closest('.se-dlc-grid')) || null;
      if (!steamGrid) {
        const only = [...sec.querySelectorAll('img')].find((i) => !i.closest('.se-dlc-grid'));
        const box = only?.parentElement?.closest('[id]');
        steamGrid = box && sec.contains(box) && !box.contains(sec.querySelector(HEADING)) ? box : null;
      }
      let mine = sec.querySelector('.se-dlc-grid');
      const list = dlcList(sec);
      if (!steamGrid || !list || !list.length) {
        drop(mine);
        if (steamGrid) unmark(steamGrid, 'data-se-replaced');
        continue;
      }
      const drawn = [...steamGrid.querySelectorAll('img')].map(srcOf).find(Boolean) || '';
      const m = drawn.match(/^(.*)\/(\d+)\/[^/]+$/) || drawn.split('?')[0].match(/^(.*)\/(\d+)\/[^/]+$/);
      const tpl = drawn ? { src: drawn, base: m ? m[1] : '' } : null;
      const sorted = list.slice().sort(dlcSort);
      const sig =
        sorted.map((d) => `${d.unAppID}:${d.rtPurchaseDate > 0 ? 1 : 0}`).join(',') + `|${tpl?.src || ''}`;
      if (!mine) {
        mine = own('div', 'se-dlc-grid');
        live.dlcSizer ??= new ResizeObserver((entries) => {
          for (const entry of entries) {
            // Removed (a removed box reports one last resize): let go
            if (!entry.target.isConnected) {
              live.dlcSizer.unobserve(entry.target);
              continue;
            }
            entry.target.__seW = entry.contentRect.width;
            fitDlc(entry.target);
          }
        });
        live.dlcSizer.observe(mine);
      }
      if (mine.dataset.sig !== sig) {
        mine.dataset.sig = sig;
        mine.textContent = '';
        const appid = routeApp();
        const game = appid ? { name: SE.gameName(appid), art: SE.headerURLs(appid) } : null;
        for (const d of sorted) mine.appendChild(dlcTile(d, tpl, steamGrid, game));
        fitDlc(mine);
      }
      if (steamGrid.nextElementSibling !== mine) steamGrid.after(mine);
      mark(steamGrid, 'data-se-replaced');
    }
  }

  function placeBadge() {
    for (const b of document.querySelectorAll(`[data-se-sec="cards"] :is(${BADGE})`)) {
      const maxed = `:is(.${C.BadgeMaxed}, .BadgeMaxed)`;
      const st = b.querySelector(`:is(.${C.InnerContainerLower_EmptyCircle}, .${C.AppActivityDay_EmptyCircle}, .EmptyCircle)`)
        ? 'none'
        : b.matches(maxed) || b.querySelector(maxed)
          ? 'maxed'
          : 'crafted';
      mark(b, 'data-se-badge', st);
    }
  }

  function placeHideCommunity() {
    for (const el of document.querySelectorAll(
      `:is(.${C.CommunityContentContainer}, .CommunityContentContainer)`
    )) {
      mark(el.closest(`.${SEEK}`) || el, 'data-se-hidden');
    }
  }

  Object.assign(ns, {
    LEFT_CARDS, LINKED, placeBadge, placeDlcAll, placeHeadingLinks, placeHideCommunity,
    placeLeftCards,
  });
})(window.__se);
