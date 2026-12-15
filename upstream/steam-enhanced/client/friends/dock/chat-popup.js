/*
 * The chat flyout: Steam's chat in a native popup window or a portal, its geometry and
 * navigation, and the minimized chat chip.
 */
((SE) => {
  const ns = window.__seFriendsDockParts;
  if (!ns) return;
  const {
    avatar, chatError, chatErrorText, closeGroupPanels, desktopChatFocused, disposeGroupFlyouts,
    dock, findEmbed, findFriend, findGroup, groupAvatar, interactionEvents,
    keepLibraryManagers, markDockInteraction, onStore, place, requestChatHandoff, schedule, state,
    STATE, usableAvatar,
  } = ns;
  const { live } = ns;

  const { C, mainWindow, run, t } = SE;

  const steamHost = document.createElement('div');

  const chatBack = document.createElement('button');

  const chatMinimize = document.createElement('button');

  const chatChip = document.createElement('button');

  const chipAvatar = document.createElement('span');
  const chipText = document.createElement('span');
  const chipName = document.createElement('span');
  const chipCount = document.createElement('span');
  const chipChevron = document.createElement('span');

  live.chatPopup = null;
  const layer = SE.layer;
  let popupFailure = false;
  // What the chat popup's window copies from the main window: the base tokens and icons, the
  // dock's files (friends-dock-chat*.css size the host and place its buttons), and every
  // stylesheet the loader adds from the Friends list's and the chat's folders.
  const CHAT_SHEETS = new Set([
    'core/tokens.css', 'core/icons-nav.css', 'core/icons-ui.css', 'core/scrollbars.css',
    ...ns.dockSheets,
  ]);
  const CHAT_FOLDERS = /^client\/friends\/(?:list|chat)\/[^/]+\.css$/;
  const SHOW_MS = 600; // the longest the chat's window settles: its loading pill hidden, its content waiting
  const SIZE_MS = 100; // the longest its content waits for the window to take the chat's size

  let portalTarget = null;
  let chatRenderer = null;
  const chatRoot = () => live.chatPopup?.chatHost || steamHost;

  function findChatAncestry(panel) {
    let chatFiber;
    let parent;
    let ownerContext;
    let modalContext;

    for (let fiber = panel && SE.fiber(panel); fiber; fiber = fiber.return) {
      const instance = fiber.stateNode;
      const props = fiber.memoizedProps;
      if (fiber.tag === 10 && props?.value?.ownerWindow && !ownerContext) {
        ownerContext = { Type: fiber.type, value: props.value };
      }
      if (!modalContext && props?.browserInfo && 'bUsePopups' in props && typeof fiber.type !== 'string') {
        modalContext = {
          Type: fiber.elementType || fiber.type,
          browserInfo: props.browserInfo,
          DialogWrapper: props.DialogWrapper,
          bUseDialogElement: props.bUseDialogElement,
        };
      }
      if (!chatFiber && typeof instance?.OnChatTabRef === 'function' && instance.props?.tabs) {
        chatFiber = fiber;
        continue;
      }
      if (
        chatFiber &&
        typeof instance?.forceUpdate === 'function' &&
        instance.props?.tabset === chatFiber.stateNode.props.tabs &&
        !parent
      ) {
        parent = instance;
      }
    }

    if (!chatFiber || !parent) {
      throw new Error(panel ? 'Chat component not found in React ancestry' : 'Chat panel has not mounted');
    }
    if (!ownerContext || !modalContext) {
      throw new Error('Steam popup context providers unavailable');
    }
    return { chatFiber, parent, ownerContext, modalContext };
  }

  function setChatPortal(target, runtime) {
    if (target && !chatRenderer) {
      const { chatFiber, parent, ownerContext, modalContext } = findChatAncestry(
        steamHost.querySelector('.multiChatDialog')
      );
      const jsx = findEmbed()?.jsx;
      if (!jsx) throw new Error('Steam JSX runtime unavailable');
      const type = chatFiber.type;
      const tabs = chatFiber.stateNode.props.tabs;
      const ref = parent.m_refChatDialog || chatFiber.ref;
      const patches = [];

      try {
        for (const name of ['jsx', 'jsxs']) {
          const ownDesc = Object.getOwnPropertyDescriptor(jsx, name);
          if (!ownDesc || typeof ownDesc.value !== 'function' || !ownDesc.writable) continue;
          const original = ownDesc.value;
          const wrapper = function (Type, props, ...rest) {
            const element = original.call(this, Type, props, ...rest);
            const matches = props?.tabs === tabs && (ref ? props.ref === ref : Type === type);
            if (!portalTarget || !matches) return element;
            chatRenderer.matches++;
            const ownerWindow = portalTarget.ownerDocument.defaultView;

            // Rebase Steam's window and manager context providers to the popup document
            // so dialogs/context menus spawned from chat do not target the Library window.
            const localManagers = runtime.React.createElement(
              modalContext.Type,
              {
                browserInfo: modalContext.browserInfo,
                DialogWrapper: modalContext.DialogWrapper,
                bUseDialogElement: modalContext.bUseDialogElement,
                bUsePopups: true,
                bOnlyPopups: true,
                bRenderOverlayAtRoot: false,
                bRegisterManagersWithWindow: true,
                refModalManager: live.chatPopup?.modalRef,
                refContextMenuManager: live.chatPopup?.menuRef,
              },
              element
            );
            const content = runtime.React.createElement(
              ownerContext.Type,
              { value: { ...ownerContext.value, ownerWindow } },
              localManagers
            );
            return runtime.createPortal(content, portalTarget, 'se-chat-flyout');
          };
          Object.defineProperty(jsx, name, { ...ownDesc, value: wrapper });
          patches.push({ name, own: ownDesc, wrapper });
        }
        if (!patches.length) throw new Error('Steam JSX runtime is read-only');
        chatRenderer = { parent, jsx, patches, matches: 0, flushSync: runtime.flushSync };
      } catch (error) {
        for (const patch of patches) Object.defineProperty(jsx, patch.name, patch.own);
        throw error;
      }
    }
    portalTarget = target;
    if (chatRenderer) chatRenderer.flushSync(() => chatRenderer.parent.forceUpdate());
  }

  function restoreChatRenderer() {
    portalTarget = null;
    if (!chatRenderer) return;
    const { jsx, patches } = chatRenderer;
    for (const patch of patches) {
      if (jsx[patch.name] === patch.wrapper) {
        Object.defineProperty(jsx, patch.name, patch.own);
      }
    }
    chatRenderer = null;
  }

  function returnChatHost(entry) {
    if (entry.restored) return;
    entry.restored = true;
    clearTimeout(entry.portalTimer);
    clearTimeout(entry.revealTimer);
    entry.settle = null;
    try {
      setChatPortal(null);
    } catch (error) {
      console.warn('[Steam Enhanced] return chat portal', error);
    } finally {
      run(restoreChatRenderer);
      for (const type of interactionEvents) {
        run(() => entry.chatHost?.removeEventListener(type, markDockInteraction, true));
      }
      run(() => entry.chatObserver?.disconnect());
      run(() => entry.detachChatEnhancements?.());
      run(() => entry.detachFrame?.());
      run(disposeGroupFlyouts);
      run(() => dock.append(...[ns.chatFrame?.grips, chatBack, chatMinimize, chatChip].filter(Boolean)));
    }
  }

  function closeChatPopup() {
    const entry = live.chatPopup;
    if (!entry) return;
    live.chatPopup = null;
    returnChatHost(entry);
    layer?.close(entry);
  }

  function chatGeometry(minimized) {
    const group =
      Boolean(chatRoot().querySelector('.MultiUserChat:not([data-activechat="false"])')) ||
      Boolean(run(() => state.dockTabs?.activeTab?.GetChatRoomGroup?.()) || run(() => state.dockTabs?.activeTab?.m_group)) ||
      Boolean(findGroup(state.activeChatFriend));
    const frame = ns.chatFrame?.rect();
    const key = [innerWidth, innerHeight, minimized, group, dock.dataset.mode, dock.isConnected, dock.hidden, JSON.stringify(frame)].join('|');
    if (state.geometryCache?.key !== key) state.geometryCache = { key, value: measureChat(minimized, group, frame) };
    return state.geometryCache.value;
  }

  function measureChat(minimized, group, frame) {
    const style = getComputedStyle(dock);
    const pixels = (name) => parseFloat(style.getPropertyValue(name)) || 0;
    const edge = pixels('--se-chat-edge');
    // Moved or sized (chat-frame.js): its rect, fitted already; the chip at its bottom right
    if (frame) {
      const width = minimized ? Math.min(pixels('--se-chat-chip-width'), frame.width) : frame.width;
      const height = minimized ? pixels('--se-chat-chip-height') : frame.height;
      const left = innerWidth - frame.right - width;
      return { width, height, edge, bottom: frame.bottom, left, top: innerHeight - frame.bottom - height };
    }
    const bottom = pixels('--se-chat-bottom');
    const rect = dock.getBoundingClientRect();
    const dockWidth = rect.width;
    const maximumWidth = pixels(minimized ? '--se-chat-chip-width' : group ? '--se-chat-group-width' : '--se-chat-width');
    const width = Math.max(1, Math.min(maximumWidth, innerWidth - dockWidth - edge * 2));
    const height = minimized
      ? pixels('--se-chat-chip-height')
      : Math.max(1, Math.min(pixels('--se-chat-max-height'), innerHeight - pixels('--se-chat-height-clearance')));
    const left = Math.max(edge, rect.left - edge - width);
    const top = Math.max(0, innerHeight - bottom - height);
    return { width, height, edge, bottom, left, top };
  }

  function resizeChatPopup(entry, minimized, geometry) {
    entry.minimized = minimized;
    entry.width = geometry.width;
    entry.height = geometry.height;
    entry.left = geometry.left;
    entry.top = geometry.top;

    // The host sizes itself from these (friends-dock.css .se-fd-popup-host); the window from
    // layer.place below. A window still mounting has no node yet: mountChatPopupDocument sizes it
    const node = entry.node;
    if (!node) return;
    node.style.setProperty('--se-chat-host-width', `${entry.width}px`);
    node.style.setProperty('--se-chat-host-height', `${entry.height}px`);
    node.style.setProperty('--se-chat-height', `${entry.height}px`);
    // The chat fills the window at any width (a moved chat's own, chat-frame.js)
    node.style.setProperty('--se-chat-width', `${entry.width}px`);
    node.style.setProperty('--se-chat-group-width', `${entry.width}px`);

    SE.attr(node, 'data-chat-minimized', minimized ? '1' : null);

    // Beside the dock, from where the dock is now; a moved chat where it was put
    const moved = Boolean(ns.chatFrame?.rect());
    const left = moved ? geometry.left : Math.max(geometry.edge, dock.getBoundingClientRect().left - geometry.edge - entry.width);
    const top = moved ? geometry.top : Math.max(0, innerHeight - geometry.bottom - entry.height);
    layer.place(entry, { left, top, width: entry.width, height: entry.height });
  }

  let restoringChat = false;
  let overlayWasEnabled = false;
  live.chatNavigation = null;
  let navigationFrame = 0;

  function cancelChatNavigation() {
    live.chatNavigation = null;
    if (navigationFrame) cancelAnimationFrame(navigationFrame);
    navigationFrame = 0;
  }

  function beginChatNavigation(kind, destination) {
    if (dock.dataset.chat !== '1') return;
    const saved = live.chatNavigation?.minimized ?? (dock.dataset.chatMinimized === '1');
    cancelChatNavigation();
    const transaction = (live.chatNavigation = {
      minimized: saved,
      kind,
      destination: typeof destination === 'string' ? destination : '',
      signature: '',
      stable: 0,
      deadline: performance.now() + 1200,
    });
    closeChatPopup();

    const settle = () => {
      navigationFrame = 0;
      if (state.destroyed || live.chatNavigation !== transaction || dock.dataset.chat !== '1') return;
      const path = run(() => mainWindow()?.LocationPathName) || '';
      let requested = '';
      let current = '';
      for (const owner of SE.owners()) {
        const manager = run(() => owner.MainWindowBrowserManager);
        requested ||= run(() => manager?.m_URLRequested) || '';
        current ||= run(() => manager?.m_URL) || '';
      }
      const browser = onStore();
      const ready =
        transaction.kind === 'route'
          ? !transaction.destination || path === transaction.destination || path.startsWith(`${transaction.destination}/`)
          : browser &&
            (!transaction.destination ||
              current === transaction.destination ||
              (!current && requested === transaction.destination));
      const sigStr = JSON.stringify([path, requested, current, browser]);
      transaction.stable = ready && sigStr === transaction.signature ? transaction.stable + 1 : 0;
      transaction.signature = sigStr;
      if (transaction.stable < 2 && performance.now() < transaction.deadline) {
        navigationFrame = requestAnimationFrame(settle);
        return;
      }
      live.chatNavigation = null;
      requestChatHandoff();
      if (transaction.minimized) {
        dock.dataset.chatMinimized = '1';
        chatChip.hidden = false;
        chatBack.hidden = true;
      } else {
        resetMinimized();
        chatBack.hidden = false;
      }
      placeRestoring();
    };
    navigationFrame = requestAnimationFrame(settle);
  }

  function mountChatPopupDocument(node, entry, runtime) {
    if (live.chatPopup !== entry || entry.restored) return;
    const doc = node.ownerDocument;

    // Copied even when a `.*` patch may already reach the popup: a duplicate href is skipped.
    // Picked by file from the loader's list, so a file added to those folders comes along.
    // (copyStyles also brings the language's CSS texts, core/i18n.js)
    const links = layer.copyStyles(doc, (file) => Boolean(file) && (CHAT_SHEETS.has(file) || CHAT_FOLDERS.test(file)));

    window.__seChat?.attachDocument(doc);
    const detachScrollbars = window.__seScrollbars?.attach(doc);
    entry.detachChatEnhancements = () => {
      window.__seChat?.detachDocument(doc);
      detachScrollbars?.();
    };

    node.className = 'se-fdock se-fd-popup-host';
    node.dataset.mode = 'rail';
    node.dataset.chat = '1';
    node.style.setProperty('--se-chat-host-width', `${entry.width}px`);
    node.style.setProperty('--se-chat-host-height', `${entry.height}px`);
    node.style.setProperty('--se-chat-height', `${entry.height}px`);
    node.style.setProperty('--se-chat-right', '0px');
    node.style.setProperty('--se-chat-bottom', '0px');
    node.style.setProperty('--se-chat-edge', '0px');
    if (entry.minimized) node.dataset.chatMinimized = '1';
    node.append(chatChip);

    const shell = doc.createElement('div');
    shell.className = 'se-fd-steam friendsui-container client_chat_frame fullheight';
    shell.innerHTML = '<div class="chat_main"><div class="chat_main_flex"></div></div>';
    node.append(shell, ...[ns.chatFrame?.grips].filter(Boolean), chatBack, chatMinimize);
    entry.chatHost = shell;
    entry.detachFrame = ns.chatFrame?.attach(shell);
    for (const type of interactionEvents) {
      shell.addEventListener(type, markDockInteraction, true);
    }
    // Own observer on purpose: the chat popup's own shell (its own window), while it is open; its
    // class changes too while it settles (the history's loading pill, below)
    entry.chatObserver = new MutationObserver((records) => {
      if (records.some((record) => record.type === 'childList')) schedule();
      entry.settle?.();
    });
    entry.chatObserver.observe(shell, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

    /*
     * The window shows before the chat in it is ready. Its content waits for its stylesheets
     * and the portal, then for the window to take the chat's size (a group's is wider), at most
     * SIZE_MS more. Steam loads the history again in the new window: its loading pill and
     * scroll button stay unseen until that load is done (data-se-settling,
     * friends-dock-chat-rail.css), so the chat never waits on the network. SHOW_MS caps it all.
     */
    const root = doc.documentElement;
    const win = doc.defaultView;
    root.style.visibility = 'hidden';
    node.dataset.seSettling = '';
    let loading = links.length;
    let shown = false;
    const settled = () => {
      if (entry.settle !== settle) return;
      entry.settle = null;
      clearTimeout(entry.revealTimer);
      clearTimeout(entry.sizeTimer);
      win.removeEventListener('resize', settle);
      root.style.removeProperty('visibility');
      delete node.dataset.seSettling;
      if (!entry.closed) entry.chatObserver.observe(shell, { childList: true, subtree: true });
    };
    const show = () => {
      shown = true;
      clearTimeout(entry.sizeTimer);
      root.style.removeProperty('visibility');
      settle();
    };
    const settle = () => {
      if (entry.settle !== settle || loading || !entry.committed) return;
      if (!shown) {
        const sized = Math.abs(win.innerWidth - entry.width) <= 2 && Math.abs(win.innerHeight - entry.height) <= 2;
        if (!sized) {
          entry.sizeTimer ||= setTimeout(show, SIZE_MS);
          return;
        }
        show();
        return;
      }
      if (!shell.querySelector('.LoadingOlderMessages:not(.Hidden)')) settled();
    };
    entry.settle = settle;
    win.addEventListener('resize', settle);
    const loaded = () => {
      loading -= 1;
      settle();
    };
    for (const link of links) {
      link.addEventListener('load', loaded, { once: true });
      link.addEventListener('error', loaded, { once: true });
    }
    entry.revealTimer = setTimeout(settled, SHOW_MS);

    let attempts = 0;
    const attach = () => {
      if (live.chatPopup !== entry || entry.restored || state.destroyed) return;
      try {
        setChatPortal(shell.querySelector('.chat_main_flex'), runtime);
        if (!shell.querySelector('.multiChatDialog')) {
          throw new Error(`Chat portal has not committed (${chatRenderer?.matches || 0} matches)`);
        }
        entry.committed = true;
        entry.settle?.();
      } catch (error) {
        if (++attempts < 20 && /not mounted|not found in React ancestry|has not committed/.test(error.message)) {
          entry.portalTimer = setTimeout(attach, attempts < 5 ? 16 : 50);
          return;
        }
        queueMicrotask(() => {
          if (live.chatPopup !== entry) return;
          closeChatPopup();
          failPopup(t('Unable to separate chat: {reason}.', { reason: error.message }));
          console.warn('[Steam Enhanced] chat portal', error);
        });
      }
    };
    queueMicrotask(attach);

    resizeChatPopup(entry, entry.minimized, chatGeometry(entry.minimized));
  }

  function syncChatOverlay(enabled) {
    if (live.chatNavigation) return;
    const enteringBrowser = enabled && !overlayWasEnabled;
    if (enabled !== overlayWasEnabled && dock.dataset.chat === '1') {
      state.chatNavigationUntil = performance.now() + 1500;
    }
    overlayWasEnabled = enabled;
    const minimized = dock.dataset.chatMinimized === '1';

    if (!enabled || dock.dataset.chat !== '1') {
      closeChatPopup();
      popupFailure = false;
      return;
    }

    const geometry = chatGeometry(minimized);
    if (
      live.chatPopup &&
      live.chatPopup.minimized === minimized &&
      live.chatPopup.width === geometry.width &&
      live.chatPopup.height === geometry.height &&
      live.chatPopup.left === geometry.left &&
      live.chatPopup.top === geometry.top
    ) {
      return;
    }
    if (live.chatPopup?.node && !live.chatPopup.restored && !live.chatPopup.closed) {
      resizeChatPopup(live.chatPopup, minimized, geometry);
      return;
    }
    if (
      !minimized &&
      !restoringChat &&
      !enteringBrowser &&
      performance.now() > state.chatNavigationUntil &&
      !desktopChatFocused()
    ) {
      return;
    }

    closeChatPopup();
    if (popupFailure) return;
    keepLibraryManagers();
    const runtime = layer?.runtime();
    if (!runtime) {
      failPopup(t('Steam chat popup unavailable ({reason}). Return to Library to use the flyout.', { reason: layer?.missing() || 'popup layer' }));
      return;
    }
    /*
     * The chat gets a window of its own (layer.own), not a menu window: Steam's menus over the
     * page take the active menu window down, and the chat with it. Its state rides on that
     * window's entry: one object for the window and the chat (layer.place, the close callback,
     * flyouts.js's visibility check).
     */
    const { width, height, left, top } = geometry;
    const entry = {
      minimized,
      width,
      height,
      left,
      top,
      restored: false,
      modalRef: { current: null },
      menuRef: { current: null },
    };
    // Set before the window opens: Steam writes its document within own(), which mounts the chat
    live.chatPopup = entry;
    const made = layer.own({
      name: 'SteamEnhancedChat',
      rect: { left, top, width, height },
      entry,
      onMount: (node) => mountChatPopupDocument(node, entry, runtime),
      // Steam closed it: the chat goes back to the dock, and the dock is placed again
      onClose() {
        if (live.chatPopup !== entry) return;
        live.chatPopup = null;
        returnChatHost(entry);
        queueMicrotask(() => state.destroyed || place());
      },
    });
    if (!made) {
      live.chatPopup = null;
      failPopup(t('Unable to create the Steam chat popup. Return to Library to use the flyout.'));
    }
  }

  const TAB_NAME = ['.ChatTabName', '.chatTabName', C.ChatTabContent_ChatRoomName, C.playerName]
    .filter(Boolean)
    .map((cls) => (cls.startsWith('.') ? cls : `.${cls}`))
    .join(', ');

  let chipSignature = '';

  function resetMinimized() {
    delete dock.dataset.chatMinimized;
    chatChip.hidden = true;
    chipSignature = '';
  }

  function updateChatChip() {
    if (dock.dataset.chatMinimized !== '1' || !state.dockTabs) return;
    const count = state.dockTabs.tabCount;

    const active = chatRoot().querySelector(`.chatTab.active, .${C.ChatTab}.${C.ChatTab_Active}`);
    const friend = findFriend(state.activeChatFriend);
    const group = !friend ? findGroup(state.activeChatFriend) : null;
    const name =
      active
        ?.querySelector(TAB_NAME)
        ?.textContent?.trim() ||
      run(() => friend.display_name) ||
      run(() => group.name) ||
      chatRoot()
        .querySelector('.chatWindow.MultiUserChat:not([data-activechat="false"]) .chatRoomGroupHeaderName')
        ?.textContent.trim() ||
      t('Chat');
    const url =
      active?.querySelector('.avatarHolder img, .ChatRoomGroupAvatar img')?.getAttribute('src') ||
      run(() => friend.persona.avatar_url_medium) ||
      run(() => group.avatar_url_medium) ||
      chatRoot()
        .querySelector('.chatWindow.MultiUserChat:not([data-activechat="false"]) .ChatRoomGroupAvatar img')
        ?.getAttribute('src') ||
      '';
    const isGroup = Boolean(group && !friend);
    const art = isGroup ? usableAvatar(url) : url;
    const status = friend ? STATE[run(() => friend.persona.m_ePersonaState)] || 'online' : 'online';
    const sigStr = JSON.stringify([name, art, status, isGroup, count]);
    if (sigStr === chipSignature) return;
    chipSignature = sigStr;
    chipName.textContent = name;
    chipCount.textContent = t.n(count, '{n} chat', '{n} chats');
    chipAvatar.innerHTML = isGroup ? groupAvatar(name, art) : avatar(art, status, 30);
    chatChip.setAttribute('aria-label', t('Restore {name}, {chats}', { name, chats: chipCount.textContent }));
  }

  // place() while restoring a chat (restoringChat tells the placing it's no new open)
  function placeRestoring() {
    restoringChat = true;
    try {
      place();
    } finally {
      restoringChat = false;
    }
  }

  // The popup can't be had: its error shows, and the dock stops trying (popupFailure)
  function failPopup(text) {
    popupFailure = true;
    chatErrorText.textContent = text;
    chatError.hidden = false;
  }

  function restoreChat() {
    if (dock.dataset.chat !== '1' || !state.dockTabs?.tabCount) return;
    resetMinimized();
    chatBack.hidden = false;
    placeRestoring();
    run(() => state.dockTabs.FocusTextInput?.());
  }

  function minimizeChat() {
    cancelChatNavigation();
    if (dock.dataset.chat !== '1' || dock.dataset.chatMinimized === '1' || !state.dockTabs?.tabCount) return;
    dock.dataset.chatMinimized = '1';
    chatBack.hidden = true;
    chatChip.hidden = false;
    closeGroupPanels();
    updateChatChip();
    place();
    if (steamHost.contains(document.activeElement)) {
      document.activeElement?.blur?.();
    }
  }

  Object.assign(ns, {
    beginChatNavigation, cancelChatNavigation, chatBack, chatChip, chatGeometry, chatMinimize,
    chatRoot, chipAvatar, chipChevron, chipCount, chipName, chipText, closeChatPopup, minimizeChat,
    resetMinimized, resizeChatPopup, restoreChat, restoreChatRenderer, steamHost,
    syncChatOverlay, updateChatChip,
  });
})(window.__se);
