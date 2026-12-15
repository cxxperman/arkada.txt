/*
 * Native list clicks, context menus, the hover flyout, and the per-frame sync pass.
 */
((SE) => {
  const ns = window.__seFriendsDockParts;
  if (!ns) return;
  const { app, COPY, ctx, filterFly, flyHTML, moreFlyHTML, railModel, state, store } = ns;
  const { live } = ns;

  const { mainWindow, run } = SE;

  // Steam's own click already routed this chat a moment ago (live.lastNativeRoute)
  const justRouted = (id, uid) => {
    const route = live.lastNativeRoute;
    return Boolean(route) && (route.id === id || route.uid === uid) && performance.now() - route.at < 350;
  };

  function onNativeFriendClick(event) {
    if (event.type === 'dblclick' || event.detail > 1) {
      if (
        event.target.closest?.('.friendsListContainer .friend, .friendlist .friend') ||
        (event.target.closest?.(
          '.friendsListContainer .ChatRoomListGroupItem_header, .friendlist .ChatRoomListGroupItem_header'
        ) &&
          !event.target.closest?.('.openGroupButton, .ContextMenuButton'))
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      return;
    }
    if (event.button != null && event.button !== 0) return;

    const groupHeader = event.target.closest?.('.ChatRoomListGroupItem_header');
    if (
      groupHeader &&
      groupHeader.closest('.friendsListContainer, .friendlist') &&
      ns.steamHost.contains(groupHeader) &&
      !event.target.closest('.openGroupButton, .ContextMenuButton, button, a, input, textarea')
    ) {
      const group = ns.resolveGroupFromRow(groupHeader);
      const uid = group && ns.groupUniqueId(group);
      if (group && uid && (justRouted(uid, uid) || ns.openChosenChat(uid, group))) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      return;
    }

    const row = event.target.closest?.('.friend');
    if (
      !row ||
      !row.closest('.friendsListContainer, .friendlist') ||
      !ns.steamHost.contains(row) ||
      row.closest('.currentUserContainer') ||
      event.target.closest('button, a, input, textarea')
    ) {
      return;
    }
    const friend = SE.fromProps?.(row, 20, (props) => (props.friend?.accountid != null ? props.friend : null));
    const fid = friend && String(friend.accountid);
    if (friend && ns.findFriend(friend.accountid) && (justRouted(fid, `f${fid}`) || ns.openChosenChat(friend.accountid))) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  function onNativeChannelClick(event) {
    if (event.button != null && event.button !== 0) return;
    const channel = event.target.closest?.(
      '.ChatRoomListGroupItemChatRooms .chatRoomVoiceChannel, .ChatRoomListGroupItemChatRooms .chatRoomTextChannel'
    );
    if (
      !channel ||
      !ns.steamHost.contains(channel) ||
      event.target.closest('.ContextMenuButton, button, a, input, textarea')
    ) {
      return;
    }
    const group = ns.resolveGroupFromRow(channel);
    const uid = group && ns.groupUniqueId(group);
    if (!group || !uid) return;
    if (!justRouted(uid, uid)) ns.openChosenChat(uid, group);
  }

  function openChat(id) {
    const a = app();
    const f = ns.findFriend(id);
    if (!a || !f) return;
    if (!ns.openChosenChat(id)) {
      if (SE.railMode()) ns.reportChatError();
      else run(() => f.OpenChatDialog(ctx(a)));
    }
  }

  function openGroup(id) {
    const a = app();
    const g = ns.findGroup(id);
    if (!a || !g) return;
    const uid = ns.groupUniqueId(g);
    if (uid && ns.openChosenChat(uid, g, ctx(a))) return;
    if (SE.railMode()) ns.reportChatError();
    else run(() => a.UIStore.ShowAndOrActivateChatRoomGroup(ctx(a), g, true));
  }

  const steamURL = (url) => run(() => window.SteamClient.URL.ExecuteSteamURL(url));

  // An individual account's SteamID64 is this plus its 32-bit account id
  const STEAMID64_BASE = 76561197960265728n;

  function applyMode(m) {
    state.mode = m;
    hideFly(true);
    state.sig = '';
    ns.place();
    // The title bar's Friends & Chat button mirrors the dock's state (data-se-dock: open, rail, hidden)
    window.__seHeaderActions?.syncFriendsButton?.();
  }

  /*
   * Small windows (1400 px and under) fold the dock to its rail (client/shared/window-fold.js).
   * Expanding it there holds it open until the window crosses the breakpoint; the saved
   * choice is only changed on a big window, and comes back once the window grows again.
   */
  const savedMode = () => store.get('se-fdock', 'open');
  const foldedMode = () => (live.fold.held ? 'open' : 'rail');
  live.fold = SE.windowFold(SE.columns.dock.foldAt, () => {
    if (!state.destroyed) applyMode(live.fold.small ? foldedMode() : savedMode());
  });
  if (live.fold.small) state.mode = foldedMode();

  function setMode(m) {
    if (live.fold.small) {
      if ((m === 'open') !== live.fold.held) live.fold.toggle();
    } else {
      store.set('se-fdock', m);
    }
    applyMode(m);
  }

  /*
   * The dock's menus (a friend's, a group chat's): the popup layer's menu (client/shared/popups/popup-layer.js),
   * in the page on the Library, in a popup window above a Store or Community page. It handles
   * keys and outside clicks itself.
   */
  live.menu = null;
  // The dock's stylesheets, from the loader's list (its .css is in before any script runs): what a
  // popup window showing dock marks copies (here, chat-popup.js, friend-card.js)
  const DOCK_SHEETS = [...(window.__seClient?.sheets?.keys() || [])].filter((file) =>
    /^client\/friends\/friends-dock[^/]*\.css$/.test(file)
  );
  ns.dockSheets = DOCK_SHEETS;

  function hideMenu() {
    live.menu?.release();
    live.menu = null;
  }

  // At (x, y), kept a margin inside the main window.
  function showMenu(items, x, y) {
    hideMenu();
    const margin = SE.px('--se-space-2');
    const spot = (w, h) => ({
      left: Math.max(margin, Math.min(x, innerWidth - w - margin)),
      top: Math.max(margin, Math.min(y, innerHeight - h - margin)),
    });
    live.menu = SE.layer?.menu(items, spot, { sheets: DOCK_SHEETS }) || null;
  }

  const sourceOf = (fn) => Function.prototype.toString.call(fn);
  // Steam's own friend menu (sp.js: show(browserContext, context, friend, event), a forced popup),
  // A function a Steam module exports, found once (SE.findModule's key): the module's source holds
  // every one of marks, the function's own source passes test
  const exportBySource = (key, marks, test) =>
    SE.findModule(key, (src, id, req) => {
      if (!marks.every((mark) => src.includes(mark))) return null;
      return Object.values(run(() => req(id)) || {}).find((v) => typeof v === 'function' && test(sourceOf(v))) || null;
    });

  // found once by its source: the friend menu's props and bForcePopup
  const steamFriendMenuFn = () =>
    exportBySource('friends-dock:friend-menu', ['bForcePopup', 'browserContext:'], (s) =>
      s.includes('bForcePopup') && /browserContext:[\w$]+,context:[\w$]+,friend:[\w$]+,ownerWindow:/.test(s));
  // The friends UI's browser context for a window (what Steam's rows hand the friend menu): the
  // getter, not the setter beside it in the same module (`win.__FriendsUIBrowserContext = …`,
  // which threw here, so the rail fell back to the theme's short menu)
  const browserContextFn = () =>
    exportBySource('friends-dock:browser-context-get', ['__FriendsUIBrowserContext'], (s) =>
      s.includes('__FriendsUIBrowserContext') && !/__FriendsUIBrowserContext\s*=/.test(s));

  /*
   * A friend's menu: Steam's own (Voice, Favorite, Manage, Trading...; drawn in the theme's look by
   * client/friends/friend-menu.js), opened as a friends list row opens it, from the right-click's
   * own window (the rail's, or a flyout's popup window: Steam's context-menu windows, which may
   * carry no browser context of their own, so the main window's). No right-click event, or Steam's
   * pieces not found: the theme's short menu (Message, Profile, the game they play)
   */
  function friendMenu(id, x, y, event) {
    const f = ns.findFriend(id);
    if (!f) return;
    const view = event?.view;
    const show = view ? steamFriendMenuFn() : null;
    const contextOf = show && browserContextFn();
    if (show && contextOf) {
      try {
        show(contextOf(view.__FriendsUIBrowserContext ? view : window), {}, f, event);
        return;
      } catch { /* Steam's menu threw (its pieces changed): the theme's below */ }
    }
    const appid = run(() => f.persona.m_unGamePlayedAppID) || 0;
    const items = [
      // Glyphs and hints as the friend menu's rows (client/friends/friend-menu.css, friend-menu.js)
      { label: COPY.message, icon: '--se-icon-bubble', hint: COPY.messageHint, run: () => openChat(id) },
      {
        label: COPY.profile,
        icon: '--se-icon-user',
        hint: COPY.profileHint,
        // The SteamID64 from the account id, opened as Steam's own menus open a page
        // (SE.openPage: also after a game has run)
        run: () => {
          const account = run(() => f.accountid) ?? run(() => f.persona.GetAccountID());
          if (account) SE.openPage(`https://steamcommunity.com/profiles/${STEAMID64_BASE + BigInt(account)}/`);
        },
      },
    ];
    if (appid) {
      items.push({
        label: COPY.viewGame(run(() => f.persona.GetCurrentGameName()) || ''),
        icon: '--se-icon-library',
        hint: COPY.viewGameHint,
        run: () => {
          const m = mainWindow();
          run(() => m.Navigate(`/library/app/${appid}`));
        },
      });
    }
    showMenu(items, x, y);
  }

  // Steam's leave-a-group function (asks first: "Leave … ?"), found once in its bundle by the confirm it shows
  const leaveGroupFn = () =>
    exportBySource('friends-dock:leave-group', ['#Chat_Actions_LeaveChatRoomGroup_Confirm'], (s) => s.includes('LeaveChatRoomGroup_Confirm'));

  // Steam's own group chat menu (sp.js: show(event, group, context), the browser context read from
  // the event), found once by its source: the props it hands the menu
  const steamGroupMenuFn = () =>
    exportBySource('friends-dock:group-menu', ['BIsClanChatRoom', 'onSelected:this.LeaveChatRoomGroup'], (s) =>
      s.includes('BIsClanChatRoom') && /group:[\w$]+,clan:[\w$]+,context:[\w$]+,ownerWindow:/.test(s));

  /*
   * A group chat's menu: Steam's own (as the friends list opens it, so the expanded dock's and the
   * rail's are one), from a right-click in this window. Elsewhere, or Steam's piece not found, the
   * theme's: Open, Favorite or Unfavorite (Steam's favorites, { chat }), Leave in red through
   * Steam's own confirm (no row when that can't be found: a group is never left unasked)
   */
  function groupMenu(id, x, y, event) {
    const a = app();
    const g = ns.findGroup(id);
    if (!a || !g) return;
    const show = event?.view === window ? steamGroupMenuFn() : null;
    if (show) {
      try {
        show(event, g, {});
        return;
      } catch { /* Steam's menu threw (its pieces changed): the theme's below */ }
    }
    const favorites = run(() => a.FriendStore.FavoritesStore);
    const favorite = Boolean(run(() => favorites.BIsFavorited({ chat: g })));
    const items = [
      { label: COPY.openGroup, icon: '--se-icon-bubble', hint: COPY.openGroupHint, run: () => openGroup(id) },
      {
        label: favorite ? COPY.unfavorite : COPY.favorite,
        icon: '--se-icon-heart',
        hint: favorite ? COPY.unfavoriteHint : COPY.favoriteHint,
        run: () => run(() => (favorite ? favorites.RemoveFromFavorites({ chat: g }) : favorites.AddToFavorites({ chat: g }))),
      },
    ];
    const leave = leaveGroupFn();
    if (leave) {
      items.push(
        { separator: true },
        // Steam's function takes the DOM window its confirm opens over (the dock's: the main window)
        { label: COPY.leaveGroup, icon: '--se-icon-sign-out', hint: COPY.leaveGroupHint, danger: true, run: () => run(leave, window, g) }
      );
    }
    showMenu(items, x, y);
  }

  // Steam's game menu in the friends list (the game's art, friends playing, Store Page, Community
  // Hub: show(browserContext, appid, event), what a friend's in-game icon opens), found once by its
  // source: the props it hands the menu
  const steamGameMenuFn = () =>
    exportBySource('friends-dock:game-menu', ['OnShowGameIconContextMenu'], (s) =>
      /browserContext:[\w$]+,appid:[\w$]+,ownerWindow:/.test(s));

  /*
   * A game's right-click (a rail tile, the theme list's game row, a flyout's head): Steam's friends
   * list game menu, as the expanded dock opens it. Steam's piece not found: the Library's game menu
   * (SE.openGameMenu), for a game in your library. A non-Steam game (no appid) has none.
   */
  function gameMenu(key, event) {
    const appid = Number(state.data?.games.find((g) => g.key === key)?.appid) || 0;
    if (!appid) return;
    const show = steamGameMenuFn();
    const contextOf = show && browserContextFn();
    if (show && contextOf) {
      try {
        show(contextOf(event.view?.__FriendsUIBrowserContext ? event.view : window), appid, event);
        return;
      } catch { /* Steam's menu threw (its pieces changed): the Library's below */ }
    }
    const app = run(() => SE.appStore()?.GetAppOverviewByAppID(appid));
    if (app) SE.openGameMenu?.(app, event);
  }

  // A right-click on a friend or a group: its menu at (x, y), main-window pixels (event: the
  // right-click)
  function rowMenu(row, x, y, event) {
    if (row.dataset.friend) friendMenu(row.dataset.friend, x, y, event);
    else groupMenu(row.dataset.group, x, y, event);
  }

  // Rows are divs with role=button: Enter and Space press them, as on a button.
  function pressRow(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button]')) {
      e.preventDefault();
      e.target.click();
    }
  }

  /*
   * Over a browser page the flyout is drawn for real in a popup window (a popup-layer panel,
   * client/shared/popups/popup-layer.js): the dock's own element, in the main window, would sit under the
   * page's browser view. Same markup and listeners as the dock's own. Returns false when no
   * window could open, and the dock's element shows instead.
   */
  live.flyPanel = null;

  function showFlyPanel(key, html, tile) {
    let entry = live.flyPanel;
    if (entry && !entry.panel.released && entry.key === key && entry.html === html) return true;
    if (!entry || entry.panel.released) {
      const panel = SE.layer?.panel({ sheets: DOCK_SHEETS });
      if (!panel) return false;
      entry = live.flyPanel = { panel, key: '', html: '' };
    }
    entry.key = key;
    entry.html = html;
    const refocus = flySearchFocused();
    ns.friendCard?.leaveFly();
    ns.fly.classList.remove('se-fd-show');
    const right = ns.dock.getBoundingClientRect().left - SE.px('--se-space-3');
    const top = tile.getBoundingClientRect().top - SE.px('--se-fd-fly-lift');
    entry.panel.show({ right, top }, (container) => {
      container.insertAdjacentHTML('beforeend', `<div class="se-fd-fly se-fd-show">${html}</div>`);
      const card = container.lastElementChild;
      entry.card = card;
      wireFlySearch(card);
      restoreFlySearch(card, refocus);
      for (const type of ns.interactionEvents) card.addEventListener(type, ns.markDockInteraction, true);
      card.addEventListener('keydown', pressRow);
      card.addEventListener('mouseenter', () => clearTimeout(state.flyTimer));
      card.addEventListener('mouseleave', () => hideFly());
      card.addEventListener('click', openFlyRow);
      card.addEventListener('contextmenu', (event) => {
        // Never Chromium's own menu (Back, View page source...) in the card's window
        event.preventDefault();
        const row = event.target.closest('[data-friend], [data-group]');
        if (row) {
          // The theme's menu is placed in main-window pixels: the card's corner there, plus the point in it
          const box = card.getBoundingClientRect();
          rowMenu(row, right - box.width + event.clientX - box.left, top + event.clientY - box.top, event);
        } else if (event.target.closest('.se-fd-flyhead')) {
          gameMenu(entry.key, event);
        }
      });
    });
    return true;
  }

  /*
   * The "+N" flyout's search, in the dock's flyout or a popup card: it filters as you type,
   * Escape closes, and the flyout stays open while the search has the focus or the pointer is
   * over it. Rebuilt markup (the list changed) gets the text back and, if it had it, the focus.
   */
  const flyRoot = () => live.flyPanel?.card || ns.fly;

  function flySearchFocused() {
    const root = flyRoot();
    const active = root.ownerDocument.activeElement;
    return Boolean(active?.matches?.('.se-fd-flysearch input') && root.contains(active));
  }

  function restoreFlySearch(root, refocus) {
    const input = root.querySelector('.se-fd-flysearch input');
    if (!input) return;
    input.value = state.flyQuery;
    filterFly(root, state.flyQuery);
    if (refocus) input.focus();
  }

  function wireFlySearch(el) {
    el.addEventListener('input', (event) => {
      if (!event.target.matches('.se-fd-flysearch input')) return;
      state.flyQuery = event.target.value;
      filterFly(el, state.flyQuery);
    });
    el.addEventListener('keydown', (event) => {
      if (!event.target.matches('.se-fd-flysearch input')) return;
      event.stopPropagation();
      if (event.key === 'Escape') hideFly(true);
    });
    el.addEventListener('focusout', (event) => {
      if (!el.contains(event.relatedTarget)) hideFly();
    });
  }

  // A flyout's row: a friend's chat or a group's
  function openFlyRow(event) {
    const row = event.target.closest('[data-friend], [data-group]');
    if (!row) return;
    event.stopPropagation();
    ns.friendCard?.leaveFly();
    if (row.dataset.friend) openChat(row.dataset.friend);
    else openGroup(row.dataset.group);
  }

  // A rail tile's flyout (data-fly): a game's players, or a "+N" tile's rest ("more:<section>")
  function flyFor(key) {
    if (!state.data) return '';
    if (key.startsWith('more:')) {
      const sec = railModel(state.data).find((s) => s.key === key.slice(5));
      return sec?.rest.length ? moreFlyHTML(sec) : '';
    }
    const g = state.data.games.find((x) => x.key === key);
    return g ? flyHTML(g) : '';
  }

  function showFly(key, keep) {
    const html = flyFor(key);
    const tile = ns.dock.querySelector(`[data-fly="${CSS.escape(key)}"]`);
    if (!html || !tile) return hideFly(true);
    clearTimeout(state.flyTimer);
    if (key !== state.flyKey) state.flyQuery = '';
    state.flyKey = key;
    if (SE.browserShown() && showFlyPanel(key, html, tile)) return undefined;
    live.flyPanel?.panel.release();
    live.flyPanel = null;
    if (!keep || ns.fly.dataset.key !== key || ns.fly.__seHtml !== html) {
      const refocus = flySearchFocused();
      ns.friendCard?.leaveFly();
      ns.fly.innerHTML = html;
      ns.fly.dataset.key = key;
      // A property, not an attribute: a long "+N" list's markup would wake every attribute observer
      ns.fly.__seHtml = html;
      restoreFlySearch(ns.fly, refocus);
    }
    // Reads first (the tile, the card's height, the tokens), then the one write.
    const r = tile.getBoundingClientRect();
    const margin = SE.px('--se-space-2');
    const top = Math.max(margin, Math.min(r.top - SE.px('--se-fd-fly-lift'), innerHeight - ns.fly.offsetHeight - margin));
    ns.fly.style.top = `${top}px`;
    ns.fly.classList.add('se-fd-show');
    return undefined;
  }

  function hideFly(now) {
    if (!now && (flySearchFocused() || flyRoot().matches(':hover'))) return;
    clearTimeout(state.flyTimer);
    const go = () => {
      ns.friendCard?.leaveFly();
      state.flyKey = null;
      ns.fly.classList.remove('se-fd-show');
      live.flyPanel?.panel.release();
      live.flyPanel = null;
    };
    if (now) go();
    else state.flyTimer = setTimeout(go, 220);
  }

  // A click that navigates (a page icon, a store or community link): the open chat stays put.
  function noteNavigation(e) {
    const navigation = e.target.closest?.('.se-menu-icon, a[href]');
    const href = navigation?.getAttribute('href') || navigation?.dataset?.url || '';
    if (
      navigation &&
      (navigation.matches('.se-menu-icon') ||
        /^(?:https?:\/\/(?:store\.steampowered\.com|steamcommunity\.com)(?:\/|$)|steam:\/\/(?:store|openurl)\/|\/(?:library|store|community)\b)/i.test(
          href
        ))
    ) {
      state.chatNavigationUntil = performance.now() + 1500;
    }
  }

  function onContext(e) {
    // A game: its tile or row, or the head of the flyout showing its players
    const head = e.target.closest?.('.se-fd-flyhead') && ns.fly.contains(e.target) ? ns.fly.dataset.key : '';
    const row = e.target.closest?.('[data-friend], [data-group], [data-game]');
    if (row && ns.steamHost.contains(row)) return; // Steam's own list: its own menus
    const game = row?.dataset.game || (head && !head.startsWith('more:') ? head : '');
    if (!game && (!row || !(ns.dock.contains(row) || ns.fly.contains(row)))) return;
    e.preventDefault();
    e.stopPropagation();
    if (game) gameMenu(game, e);
    else rowMenu(row, e.clientX, e.clientY, e);
  }

  live.frame = 0;

  function sync() {
    if (live.frame) cancelAnimationFrame(live.frame);
    live.frame = 0;
    if (state.destroyed) return;
    ns.syncChatTabs();
    ns.keepLibraryManagers();
    ns.resumeOverlayChat();
    ns.place();
  }

  // For callers outside the observer (navigation, focus, native events): one pass next frame.
  function schedule() {
    if (!state.destroyed && !live.frame) live.frame = requestAnimationFrame(sync);
  }

  Object.assign(ns, {
    noteNavigation, hideFly, hideMenu, onContext, onNativeChannelClick,
    onNativeFriendClick, openChat, openFlyRow, openGroup, wireFlySearch, pressRow, schedule, setMode, showFly,
    steamURL, sync,
  });
})(window.__se);
