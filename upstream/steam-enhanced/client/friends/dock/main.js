/*
 * Builds the dock's elements and wires every listener in the order the single file did, then
 * starts the watchers and exposes window.__seFriendsDock.
 */
((SE) => {
  const ns = window.__seFriendsDockParts;
  if (!ns) return;
  const {
    app, browserClickListeners, cancelChatNavigation, chatBack, chatChip, chatError, chatErrorText,
    chatMinimize, chipAvatar, chipChevron, chipCount, chipName, chipText, closeChat,
    closeChatPopup, closedSections, noteNavigation, deadAvatars, dismissChatError, disposeSteam, dock,
    fly, flyoutOwnedTabs, gameInForeground, hideFly, hideMenu, installChatRouting,
    interactionEvents, keepLibraryManagers, markDesktopInteraction, markDockInteraction,
    minimizeChat, onAvatarError, onContext, onDesktopChatFocus, onLibrary,
    onNativeChannelClick, onNativeFriendClick, onSearch, onStore, openChat, openFlyRow, openFriendNotification,
    openGames, openGroup, own, pendingOverlayChats, place, pressRow, releaseFlyoutTabs, render,
    requestChatHandoff, resetMinimized, restoreChat, restoreChatRenderer, restoreChatRouting,
    resumeOverlayChat, schedule, setMode, showFly, state, steamHost,
    steamURL, store, svg, sync, syncBrowserClicks, syncChatTabs, unguardLibraryManagers, wireFlySearch, live,
  } = ns;

  const { run, t } = SE;
  // The listeners outside the dock's own nodes (and a few on them), let go of at once by destroy()
  const listening = new AbortController();
  const { signal } = listening;

  /* ---------- Setup: the dock's elements and listeners, in the order they were wired ---------- */

  dock.className = 'se-fdock';
  dock.setAttribute('aria-label', t('Friends'));
  own.className = 'se-fd-own';
  dock.appendChild(own);
  /* The left-edge resize handle, shown by the "Friends dock width" setting's Adjustable file
     (client/shared/column-resize.js); the rail keeps its own width */
  const dockResize = SE.columnResize?.({
    ...SE.columns.dock,
    label: t('Resize Friends'),
    measure: () => dock.getBoundingClientRect().width,
  });
  if (dockResize) dock.appendChild(dockResize.handle);
  dock.addEventListener('error', onAvatarError, true);
  fly.className = 'se-fd-fly';
  own.addEventListener('input', onSearch);
  own.addEventListener('compositionend', onSearch);
  own.addEventListener('keydown', (event) => {
    if (!event.target.matches('.se-fd-search input')) return;
    event.stopPropagation();
    if (event.key === 'Escape') {
      state.filter = '';
      state.searchText = '';
      state.searching = false;
      render();
    }
  });
  steamHost.className = 'se-fd-steam friendsui-container client_chat_frame fullheight';
  chatBack.type = 'button';
  chatBack.className = 'se-fd-chat-back';
  chatBack.textContent = '×';
  chatBack.setAttribute('aria-label', t('Close chat'));
  chatBack.hidden = true;
  if (ns.chatFrame) dock.appendChild(ns.chatFrame.grips);
  dock.appendChild(chatBack);
  chatMinimize.type = 'button';
  chatMinimize.className = 'se-fd-chat-back se-fd-chat-minimize';
  chatMinimize.textContent = '−';
  chatMinimize.hidden = true;
  chatMinimize.setAttribute('aria-label', t('Minimize chat'));
  dock.appendChild(chatMinimize);
  chatChip.type = 'button';
  chatChip.className = 'se-fd-chat-chip';
  chatChip.hidden = true;
  chipAvatar.className = 'se-fd-chat-chip-avatar';
  chipText.className = 'se-fd-chat-chip-text';
  chipName.className = 'se-fd-chat-chip-name';
  chipCount.className = 'se-fd-chat-chip-count';
  chipChevron.className = 'se-fd-chat-chip-chevron';
  chipChevron.innerHTML = svg('chev', 16);
  chipText.append(chipName, chipCount);
  chatChip.append(chipAvatar, chipText, chipChevron);
  /* The chip can sit outside the dock (Store/Community pages), so it listens too */
  chatChip.addEventListener('error', onAvatarError, true);
  dock.append(chatChip);
  chatChip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.stopPropagation();
    if (dock.dataset.chatMinimized === '1') restoreChat();
  });
  chatChip.addEventListener('click', (event) => {
    event.stopPropagation();
    if (dock.dataset.chatMinimized === '1') restoreChat();
  });
  chatMinimize.addEventListener('click', minimizeChat);
  chatBack.addEventListener('click', closeChat);
  addEventListener('beforeunload', releaseFlyoutTabs, { signal });
  chatError.className = 'se-fd-chat-error';
  chatError.setAttribute('role', 'alert');
  chatError.hidden = true;
  dismissChatError.type = 'button';
  dismissChatError.textContent = '×';
  dismissChatError.setAttribute('aria-label', t('Dismiss chat error'));
  dismissChatError.addEventListener('click', () => {
    chatError.hidden = true;
    place();
  });
  chatError.append(chatErrorText, dismissChatError);
  dock.append(chatError);
  for (const type of interactionEvents) {
    steamHost.addEventListener(type, markDockInteraction, { capture: true, signal });
    dock.addEventListener(type, markDockInteraction, { capture: true, signal });
    fly.addEventListener(type, markDockInteraction, { capture: true, signal });
    document.addEventListener(type, markDesktopInteraction, { capture: true, signal });
  }
  document.addEventListener('contextmenu', markDesktopInteraction, { capture: true, signal });
  steamHost.addEventListener('click', onNativeFriendClick, { capture: true, signal });
  steamHost.addEventListener('dblclick', onNativeFriendClick, { capture: true, signal });
  steamHost.addEventListener('click', onNativeChannelClick, { signal });
  steamHost.addEventListener('mouseover', ns.friendCard.over, { signal });
  steamHost.addEventListener('mouseout', ns.friendCard.out, { signal });
  steamHost.addEventListener('pointerdown', ns.friendCard.press, { capture: true, signal });

  dock.addEventListener('mouseover', ns.friendCard.overRail, { signal });
  dock.addEventListener('mouseout', ns.friendCard.outRail, { signal });
  dock.addEventListener('pointerdown', ns.friendCard.pressRail, { signal });
  dock.addEventListener('click', (e) => {
    if (steamHost.contains(e.target)) return;
    const el = e.target.closest('[data-act], [data-fly], [data-game], [data-friend], [data-group], [data-section]');
    if (!el || !dock.contains(el)) return;
    e.stopPropagation();
    const act = el.dataset.act;
    if (act === 'add') return steamURL('steam://friends/add');
    if (act === 'search') {
      state.searching = !state.searching;
      if (!state.searching) {
        state.filter = '';
        state.searchText = '';
      }
      state.sig = '';
      return render();
    }
    if (el.dataset.section) {
      const k = el.dataset.section;
      if (closedSections.has(k)) closedSections.delete(k);
      else closedSections.add(k);
      state.sig = '';
      return render();
    }
    // A rail tile with a flyout: a click (or Enter) shows it, as hovering does
    if (el.dataset.fly && state.mode === 'rail') return showFly(el.dataset.fly);
    if (el.dataset.friend) return openChat(el.dataset.friend);
    if (el.dataset.group) return openGroup(el.dataset.group);
    if (el.dataset.game && state.mode !== 'rail') {
      const k = el.dataset.game;
      if (openGames.has(k)) openGames.delete(k);
      else openGames.add(k);
      state.sig = '';
      return render();
    }
    return undefined;
  });
  own.addEventListener('keydown', pressRow);
  fly.addEventListener('keydown', pressRow);
  dock.addEventListener('mouseover', (e) => {
    const tile = e.target.closest('[data-fly]');
    if (tile && state.mode === 'rail') showFly(tile.dataset.fly);
  });
  dock.addEventListener('mouseout', (e) => {
    if (e.target.closest('[data-fly]') && !e.relatedTarget?.closest?.('[data-fly], .se-fd-fly')) {
      hideFly();
    }
  });
  fly.addEventListener('mouseenter', () => clearTimeout(state.flyTimer));
  fly.addEventListener('mouseleave', () => hideFly());
  fly.addEventListener('click', openFlyRow);
  fly.addEventListener('mouseover', ns.friendCard.overFly, { signal });
  fly.addEventListener('mouseout', ns.friendCard.outFly, { signal });
  wireFlySearch(fly);
  dock.addEventListener('contextmenu', onContext);
  fly.addEventListener('contextmenu', onContext);
  addEventListener('click', noteNavigation, { capture: true, signal });



  /*
   * Page changes drive placement; the dock's own subtree (Steam's list, a chat's messages) only
   * matters for the chat tabs, so it gets its own throttled subscriber.
   */
  const watcher = SE.watch(sync, { ignore: SE.inSide, throttle: 100 });
  const chatWatcher = SE.watch(syncChatTabs, { scope: '.se-fd-steam', throttle: 100 });
  window.addEventListener('focus', onDesktopChatFocus, { signal });
  document.addEventListener('visibilitychange', requestChatHandoff, { signal });
  // The chat's own window goes with the main window and comes back with it (dock.js place)
  document.addEventListener('visibilitychange', place, { signal });

  // Offline friends and Offline group members, changed: the theme's own list (shown when Steam's
  // can't be) drops or brings back its Offline section, and group members lists redraw
  let offlineFriends = SE.settings?.get('offline-friends');
  const offSettings = SE.settings?.on(() => {
    const next = SE.settings.get('offline-friends');
    if (next !== offlineFriends) {
      offlineFriends = next;
      state.sig = '';
      render();
    }
    ns.syncGroupFlyouts();
    ns.place(); // Game list › Beside the Store / Beside Community
  });
  // The browser view moving between the Store and Community (url-bar.js's address text): the game
  // list beside it follows that site's setting
  const addressWatch = SE.watch(() => ns.place(), { scope: '[data-se-urlbar="url"]', characterData: true });
  const focusRegistration = run(() => window.SteamClient?.System?.UI?.RegisterForFocusChangeEvents?.((event) => {
    const focused = event?.focusedApp;
    state.foregroundApp = focused ? { appid: Number(focused.appid), pid: Number(focused.pid) } : null;
    if (gameInForeground()) state.focusedBrowserView = null;
    requestChatHandoff();
    schedule();
  }));
  const notificationRegistration = run(() => window.SteamClient?.Messaging?.RegisterForMessages?.(
    'SteamEnhanced.Chat',
    (channel, message, accountId) => {
      if (channel === 'SteamEnhanced.Chat' && message === 'OpenFriendNotification') {
        openFriendNotification(accountId);
      }
    },
  ));
  let lastConnection = '';
  let lastFullRefresh = 0;

  function refreshFriends() {
    syncBrowserClicks();
    syncChatTabs();
    installChatRouting();
    resumeOverlayChat();
    const a = app();
    const connected = run(() => a.CMInterface.BIsConnected()) ?? run(() => a.CMInterface.logged_on);
    if (connected) run(() => a.FriendStore.EnsureFriendsListLoaded?.(false));

    const connection = JSON.stringify([
      run(() => a.CMInterface.logged_on),
      run(() => a.ready_to_render),
      run(() => a.FriendStore.self.persona.m_ePersonaState),
      run(() => a.FriendStore.all_friends.length),
    ]);
    const changed = connection !== lastConnection;
    lastConnection = connection;
    if (!changed && performance.now() - lastFullRefresh < 2000) return;
    lastFullRefresh = performance.now();
    if (changed) state.readAt = -Infinity;
    keepLibraryManagers();
    if (dock.isConnected) render();
    place();
  }

  // SteamClient has no friends-list or persona event (it lives in FriendStore); refreshFriends()
  // compares a signature and does a full pass at most every 2 s. Rail mode, dock showing only.
  const timer = SE.poll(refreshFriends, 1000, {
    active: () =>
      SE.railMode() &&
      (pendingOverlayChats.size || (!state.dockHidden && (onLibrary() || onStore() || dock.dataset.chat === '1'))),
  });

  installChatRouting();
  syncBrowserClicks();
  place();

  window.__seFriendsDock = {
    prepareModal: keepLibraryManagers,
    // The dock's state, for the title bar's Friends & Chat button (client/header/header-actions.js)
    get mode() {
      return state.mode;
    },
    get hidden() {
      return Boolean(state.dockHidden);
    },
    // A friend's chat, by account id (the command center)
    openChat,
    toggleMode() {
      if (state.destroyed) return undefined;
      setMode(state.mode === 'rail' ? 'open' : 'rail');
      return state.mode;
    },
    toggle() {
      if (state.destroyed) return undefined;
      state.dockHidden = !state.dockHidden;
      if (!state.dockHidden) state.allowNativeWindow = false;
      store.set('se-fdock-hidden', state.dockHidden ? '1' : '0');
      hideMenu();
      hideFly(true);
      place();
      window.__seHeaderActions?.syncFriendsButton?.();
      return !state.dockHidden;
    },
    openWindow(openNative) {
      state.allowNativeWindow = true;
      pendingOverlayChats.clear();
      chatError.hidden = true;
      closeChatPopup();
      restoreChatRenderer();
      delete dock.dataset.chat;
      resetMinimized();
      chatBack.hidden = true;
      state.activeChatFriend = null;
      flyoutOwnedTabs.clear();
      run(() => app()?.UIStore.SerializePopupState?.());
      ns.releaseChatContext();
      state.manualWindowOpen++;
      try {
        return openNative();
      } finally {
        state.manualWindowOpen--;
      }
    },
    destroy() {
      if (state.destroyed) return;
      state.destroyed = true;
      for (const [browser, listener] of browserClickListeners) {
        run(() => browser.off?.('message', listener));
      }
      browserClickListeners.clear();
      cancelChatNavigation();
      ns.holdChatError();
      hideFly(true);
      watcher.disconnect();
      chatWatcher.disconnect();
      live.localObserver?.disconnect();
      live.releaseBar?.();
      timer?.disconnect();
      if (live.frame) cancelAnimationFrame(live.frame);
      listening.abort();
      offSettings?.();
      addressWatch.disconnect();
      run(() => focusRegistration?.unregister?.());
      run(() => notificationRegistration?.unregister?.());
      hideMenu();
      closeChatPopup();
      releaseFlyoutTabs();
      disposeSteam();
      unguardLibraryManagers();
      ns.showOfflineMembers?.();
      restoreChatRouting();
      ns.friendCard.dispose();
      dockResize?.destroy();
      ns.chatFrame?.destroy();
      live.fold?.destroy();
      dock.remove();
      fly.remove();
      own.textContent = '';
      fly.textContent = '';
      state.data = null;
      state.sig = '';
      openGames.clear();
      closedSections.clear();
      deadAvatars.clear();
      state.geometryCache = null;
      delete document.body.dataset.seFdock;
      document.body.removeAttribute('data-se-store-list');
      delete window.__seFriendsDock;
    },
  };
})(window.__se);
