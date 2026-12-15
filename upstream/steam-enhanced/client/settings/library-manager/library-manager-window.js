/*
 * Library Manager opens in › Window (Theme settings › Millennium, `library-manager-open`):
 * Millennium's drawer in a Steam popup window of its own. Millennium mounts the drawer as its
 * state component (the drawer's context provider, which reads the plugin and theme lists itself)
 * around the drawer. Both are read once from the main window's drawer and rendered again in the
 * popup (millennium-window.js's popup runtime), the drawer opened there (its context's openMenu) and
 * the window closed with it. Ctrl+2, Millennium's shortcut, opens the window instead of the main
 * window's drawer while Window is chosen. The theme's Library Manager files run in the popup too
 * (client/loader.js, by its title); [data-se-lm-window] on its <html> lets library-manager.css fill it.
 * Page: the drawer's place over Steam's page area, measured as it opens (placePage).
 *   window.__seLibraryManagerWindow  { open() → whether it opened (false: the drawer as before), placePage(), destroy() }
 */
((SE) => {
  window.__seLibraryManagerWindow?.destroy();

  const TITLE = 'Library Manager'; // client/loader.js picks the popup's files by it
  let handle = null;

  const chosen = () => SE.settings?.get('library-manager-open') === 'window';

  // Millennium's state component and drawer, and the drawer's context, from the main window's drawer:
  // the context provider is the fiber whose value can open the drawer; its child is the drawer, its
  // parent the state
  function drawerParts() {
    const el = document.querySelector('.MillenniumDesktopSidebar');
    for (let fiber = SE.liveFiber(el), depth = 0; fiber && depth < 10; fiber = fiber.return, depth++) {
      const value = fiber.memoizedProps?.value;
      // The provider's type: its context (React 19), or an object holding it (older React)
      const context = fiber.type?._context || (fiber.type?.$$typeof && fiber.type);
      if (!context || typeof value?.openMenu !== 'function' || !('isOpen' in value)) continue;
      const drawer = fiber.child?.type;
      const state = fiber.return?.type;
      return typeof drawer === 'function' && typeof state === 'function' ? { context, drawer, state } : null;
    }
    return null;
  }

  // The window's own, among Steam's popups (marked by Opener)
  function popupWindow() {
    for (const owner of SE.owners()) {
      for (const entry of SE.run(() => owner.g_PopupManager?.m_mapPopups?.values()) || []) {
        const win = entry.window;
        if (win && !win.closed && win.document?.documentElement.hasAttribute('data-se-lm-window')) return win;
      }
    }
    return null;
  }

  function open() {
    if (handle) {
      const win = popupWindow();
      if (win) {
        window.__seMillenniumWindow?.raise?.(win); // behind Steam or another window: brought forward
        return true;
      }
      // Gone without a close callback: let go of it and open anew
      SE.run(() => handle.Close());
      handle = null;
    }
    const runtime = window.__seMillenniumWindow?.popupRuntime?.();
    const parts = drawerParts();
    if (!runtime?.React || typeof runtime.showModal !== 'function' || !parts) return false;
    const { React } = runtime;
    const { context, drawer, state } = parts;
    let result = null;

    // Inside Millennium's state: opens the drawer at once, and closes the window once it closes
    // (its close button, Ctrl+2 in the window, a click outside it)
    function Opener() {
      const value = React.useContext(context);
      const opened = React.useRef(false);
      const markWindow = React.useCallback((node) => {
        if (!node) return;
        node.ownerDocument.documentElement.setAttribute('data-se-lm-window', '');
        // Opened from another popup (Millennium's): over it, not behind
        window.__seMillenniumWindow?.raise?.(node.ownerDocument.defaultView);
      }, []);
      React.useEffect(() => {
        if (value.isOpen) opened.current = true;
        else if (!opened.current) value.openMenu();
        else result?.Close();
      }, [value.isOpen]);
      return React.createElement('div', { ref: markWindow, style: { display: 'contents' } }, React.createElement(drawer));
    }

    const release = () => {
      if (handle === result) handle = null;
    };
    try {
      result = runtime.showModal(React.createElement(state, null, React.createElement(Opener)), window, TITLE, {
        bForcePopOut: true,
        bNeverPopOut: false,
        bHideMainWindowForPopouts: false,
        popupWidth: 1180,
        popupHeight: 780,
        strTitle: TITLE,
        fnOnClose: release,
      }, undefined, { bHideActions: false });
    } catch {
      return false; // Steam's popup refused: the drawer as before
    }
    if (typeof result?.Close !== 'function') return false;
    handle = result;
    result.ClosedPromise?.then?.(release, release);
    return true;
  }

  /*
   * Page: the drawer over Steam's page area (its content frame, right of the game list when that
   * shows), where Millennium's settings page sits (options/millennium/library-manager-page.css).
   * Measured as it opens (library-manager.js) and as the window resizes while it's open.
   */
  const pageVars = SE.scopedVars('se-lm-page', ['.MillenniumDesktopSidebar[data-se-lmx]']);
  let measure = null;
  let pageOpen = false;
  function placePage() {
    measure?.cancel();
    measure = null;
    const frame = document.querySelector(`.${SE.C.ContentFrame}`);
    if (SE.settings?.get('library-manager-open') !== 'page' || !frame) return pageVars.clear();
    pageOpen = true;
    const list = frame.querySelector(`.${SE.C.LeftListSizableContainer}`);
    measure = SE.rectsOf(list ? [frame, list] : [frame], ([f, l]) => {
      measure = null;
      const left = l?.width > 0 ? l.right : f.left;
      pageVars.set('--se-lm-page-inset', `${f.top}px ${innerWidth - f.right}px ${innerHeight - f.bottom}px ${left}px`);
    });
  }
  const onResize = () => {
    if (pageOpen && document.querySelector('.MillenniumDesktopSidebar[data-se-open]')) placePage();
    else pageOpen = false;
  };
  addEventListener('resize', onResize);

  // Ctrl+2 while Window is chosen: the window, ahead of Millennium's own handler on the document
  const onKey = (event) => {
    if (!event.ctrlKey || event.altKey || event.shiftKey || event.key !== '2' || !chosen()) return;
    if (!open()) return; // no window: Millennium opens its drawer as before
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  addEventListener('keydown', onKey, true);

  // Another place chosen while the window is up: it closes
  const offSettings = SE.settings?.on(() => {
    if (!chosen()) handle?.Close();
  });

  window.__seLibraryManagerWindow = {
    open: () => chosen() && open(),
    placePage,
    destroy() {
      removeEventListener('keydown', onKey, true);
      removeEventListener('resize', onResize);
      measure?.cancel();
      pageVars.clear();
      offSettings?.();
      handle?.Close();
      handle = null;
      delete window.__seLibraryManagerWindow;
    },
  };
})(window.__se);
