/*
 * Menu windows, Shadowed on Linux (an experiment: GitHub #6). Steam asks for a see-through window
 * (its Composited flag) for context menus and tooltips on Windows alone, so on Linux the shadow's
 * room and the rounded corners draw black. With Shadowed chosen there, the theme adds the flag as
 * the window is made: every popup goes through the popup manager class's CreatePopup. Whether the
 * window then is see-through is up to Steam and the desktop's compositor; Solid, the default, is
 * left as it was. Steam keeps a menu's window once made, so a change of the setting reaches those
 * after a Reload UI.
 */
((SE) => {
  const KEY = '__seSeeThroughMenus';
  window[KEY]?.destroy?.();
  if (!/\bLinux\b/.test(navigator.userAgent)) return;

  // Steam's window flags (sp.js), as its own table of window kinds combines them
  const TOOLTIP = 4; // TooltipHint
  const COMPOSITED = 256;
  const NOT_FOCUSABLE = 512; // a notification's, which a standalone menu's flags are otherwise like
  const MENU = 65536; // PopUpMenuHint: a menu
  const STANDALONE = 8 | 16384 | 262144 | 1048576 | 4194304; // a menu of its own (the tray's)

  const isMenu = (flags) =>
    Boolean(flags & (TOOLTIP | MENU)) || ((flags & STANDALONE) === STANDALONE && !(flags & NOT_FOCUSABLE));

  const manager = [...SE.owners()].map((owner) => SE.run(() => owner.g_PopupManager)).find(Boolean);
  const Popups = manager?.constructor;
  const original = Popups?.CreatePopup;
  if (typeof original !== 'function') return;

  const create = function (name, params, ...rest) {
    const flags = Number(params?.eCreationFlags) || 0;
    const add = isMenu(flags) && SE.run(() => SE.settings.get('popups')) === 'shadowed';
    return original.call(this, name, add ? { ...params, eCreationFlags: flags | COMPOSITED } : params, ...rest);
  };
  Popups.CreatePopup = create;

  // The class lives in Steam's shared page, which outlives this window
  const destroy = () => {
    removeEventListener('pagehide', destroy);
    if (Popups.CreatePopup === create) Popups.CreatePopup = original;
    delete window[KEY];
  };
  addEventListener('pagehide', destroy);
  window[KEY] = { destroy };
})(window.__se);
