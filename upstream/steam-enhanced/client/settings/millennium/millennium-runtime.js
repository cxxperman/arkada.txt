/*
 * Continues millennium-window.js (see its header), listed before it: Steam's React, its modal
 * manager and its dialog frame, found once per window, and a theme dialog drawn in that frame.
 * The base reads these from window.__seMillenniumWindowParts. No listeners.
 */
((SE) => {
  const isComponent = (value) => typeof value === 'function' || Boolean(value?.$$typeof);

  const isReact = (value) =>
    Boolean(value) &&
    typeof value.createElement === 'function' &&
    typeof value.cloneElement === 'function' &&
    typeof value.useState === 'function';

  // The registry of modal managers that has one for this window able to open legacy popups.
  const managerRegistry = (value) => {
    try {
      const registry = value?.m_mapModalManager;
      return typeof registry?.get(window)?.ShowLegacyPopupModal === 'function' ? registry : null;
    } catch {
      return null;
    }
  };

  // A module's export, or the first of its named exports, that passes `test`.
  const fromExports = (exp, test) => {
    if (!exp) return null;
    const hit = SE.run(() => test(exp));
    if (hit) return hit === true ? exp : hit;
    for (const value of SE.run(() => Object.values(exp)) || []) {
      const found = SE.run(() => test(value));
      if (found) return found === true ? value : found;
    }
    return null;
  };

  // Loaded modules first (cheap), then a one-time source scan cached by core's findModule.
  const fromModules = (key, needle, test) => {
    for (const req of SE.requires()) {
      for (const module of Object.values(req.c || {})) {
        const hit = fromExports(module?.exports, test);
        if (hit) return hit;
      }
    }
    return SE.findModule(key, (src, id, req) => needle(src) && fromExports(req(id), test));
  };

  // Found once per window: React and the modal managers never change after the client loads.
  let runtimeParts = null;

  function findRuntime(requireManager = true, onMissing = null) {
    let React = runtimeParts?.React || SE.global('SP_REACT', isReact);
    React ||= fromModules(
      'se-mill-react',
      (src) => src.includes('createElement') && src.includes('useState') && src.includes('Fragment'),
      isReact
    );
    let modalManagers = runtimeParts?.modalManagers;
    if (React && requireManager && !modalManagers) {
      modalManagers = fromModules('se-mill-modal', (src) => src.includes('Stomping CModalManager'), managerRegistry);
    }
    if (React) runtimeParts = { React, modalManagers };
    const manager = modalManagers?.get(window);

    if (!React || (requireManager && !manager)) {
      onMissing?.(!React ? 'Steam React runtime was not found.' : 'Registered Library popup manager was not found.');
      return null;
    }

    return {
      React,
      modalManagers,
      showModal(element, owner, title, options, browser, actions) {
        let handle;
        const content = React.cloneElement(element, { closeModal: () => handle?.Close() });
        handle = manager.ShowLegacyPopupModal(
          title,
          content,
          { ...options, browserContext: browser || owner.browserInfo },
          actions
        );
        return handle;
      },
    };
  }

  /*
   * Steam's ModalPosition: the frame of every in-window dialog (the dim behind it, Esc and a
   * click outside through onEscKeypress). Millennium exports it, but finds it by a search that
   * can miss on a newer Steam (its ModalRoot already does), so Steam's modules are the fallback:
   * the module that draws ModalPosition's Content class, its component reading the frame from
   * context. The class's name is joined at run time: written whole, dev/classmap.py maps it as
   * a class this file uses.
   */
  const FRAME_CONTENT = ['ModalPosition', 'Content'].join('_');
  function modalFrame() {
    const exported = window.MILLENNIUM_API?.ModalPosition;
    if (isComponent(exported)) return exported;
    return fromModules(
      'se-mill-modal-position',
      (src) => src.includes(FRAME_CONTENT) && src.includes('onEscKeypress'),
      (value) => typeof value === 'function' && String(value).includes('.ModalPosition')
    );
  }

  // Opens a dialog in this window: Millennium's showModal (Steam's, never popped out), else the
  // window's own modal manager, as Steam's showModal does for an in-window dialog
  function showInWindow(element, onClosed) {
    const show = window.MILLENNIUM_API?.showModal;
    if (typeof show === 'function') return show(element, window, { bNeverPopOut: true, fnOnClose: onClosed });
    const manager = findRuntime()?.modalManagers?.get(window);
    if (typeof manager?.ShowModal !== 'function') throw new Error('No modal manager in the main window.');
    const handle = manager.ShowModal(element);
    handle?.ClosedPromise?.then?.(onClosed, onClosed);
    return handle;
  }

  /*
   * A theme dialog over the main window in Steam's frame (the dim, Esc and a click outside
   * close it): build(box, close) fills the theme's box once React has placed it and returns its
   * destroy, run when the dialog goes. → { close() }, or null when Steam's parts weren't found
   */
  function themeDialog(className, build) {
    const React = findRuntime(false)?.React;
    const Frame = React && modalFrame();
    if (!Frame) return null;
    let handle = null;
    let gone = false; // Steam closed it
    let wanted = false; // close() came before Steam handed the handle
    const close = () => {
      wanted = true;
      if (handle && !gone) SE.run(() => handle.Close());
    };
    const Host = () => {
      const ref = React.useRef(null);
      React.useEffect(() => {
        const destroy = SE.run(() => build(ref.current, close));
        return () => SE.run(() => destroy?.());
      }, []);
      return React.createElement('div', { ref, className, role: 'dialog', 'aria-modal': 'true' });
    };
    const element = React.createElement(Frame, { onEscKeypress: close, bHideCloseIcon: true }, React.createElement(Host));
    try {
      window.__seFriendsDock?.prepareModal?.();
      Promise.resolve(showInWindow(element, () => { gone = true; })).then(
        (result) => {
          handle = result;
          if (wanted && !gone) SE.run(() => result?.Close());
        },
        (error) => {
          gone = true;
          console.warn('[Steam Enhanced] Theme dialog:', error);
        }
      );
    } catch (error) {
      console.warn('[Steam Enhanced] Theme dialog:', error);
      return null;
    }
    return { close };
  }

  window.__seMillenniumWindowParts = { findRuntime, isComponent, modalFrame, showInWindow, themeDialog };
})(window.__se);
