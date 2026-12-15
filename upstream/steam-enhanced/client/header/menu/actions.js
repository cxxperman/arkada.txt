/*
 * The Steam menu, in the Settings menu's language (client/header/steam-menu.css): groups under
 * headings, each row an icon, a name and a hint.
 *   Steam:  About Steam, Check for Updates, Theme settings
 *   Client: Big Picture Mode, Restart Steam, Reload UI
 *   Help:   Steam Support, System Information, System Report, Legal (Privacy Policy, Legal
 *           Information, Steam Subscriber Agreement)
 *   Exit
 * Every row is one of Steam's own menu items (its MenuItems, given the theme's row as children),
 * so its dialogs and links open as Steam's do. Steam's own rows (account, settings, backup,
 * Millennium's) are hidden: the rail covers them (the avatar's, the cog's and the Games menu).
 */
((SE) => {
  const ns = window.__seSteamMenuParts;
  if (!ns) return;
  const { configurations, heading } = ns;
  const { t } = SE;
  const { live } = ns;

  const h = (...args) => live.api.React.createElement(...args);

  const localized = (token, fallback) => {
    const text = SE.run(() => live.api.localize(token));
    return typeof text === 'string' && text && !text.startsWith('#') ? text : fallback;
  };

  /*
   * Steam's boxes around a row, marked as the row mounts (steam-menu.css keys its rules by these):
   * its item (data-se-sm-item, "plain" for a one-line row, "sub" for Legal's), Legal's label box
   * and arrow, and the list of plain rows. As :has() rules on the row they were tried on every
   * element of every window.
   */
  const markBoxes = (kind) => (el) => {
    const box = el?.parentElement;
    if (!box) return;
    if (kind !== 'sub') {
      box.setAttribute('data-se-sm-item', kind);
      if (kind === 'plain') box.parentElement?.setAttribute('data-se-sm-list', '');
      return;
    }
    box.setAttribute('data-se-sm-label', '');
    const item = box.parentElement;
    if (!item) return;
    item.setAttribute('data-se-sm-item', 'sub');
    for (const child of item.children) if (child !== box) child.setAttribute('data-se-sm-arrow', '');
  };
  const MARK = { row: markBoxes(''), plain: markBoxes('plain'), sub: markBoxes('sub') };

  // A Steam item drawn as the theme's row: its icon (a mask token), its name, a hint and its shortcut
  const row = (item, { label, hint, icon, keys }) => ({
    ...item,
    children: h(
      'span',
      // se-sm-plain: one line, no hint (Legal's rows), a plain row's height
      {
        className: hint ? 'se-sm-row' : 'se-sm-row se-sm-plain',
        style: { '--se-sm-mask': `var(${icon})` },
        ref: hint ? MARK.row : MARK.plain,
      },
      h(
        'span',
        { className: 'se-sm-text' },
        h('span', { className: 'se-sm-label' }, label || localized(item.name, item.name)),
        hint && h('span', { className: 'se-sm-hint' }, hint)
      ),
      keys && h('kbd', { className: 'se-menu-keys' }, keys)
    ),
  });

  /*
   * The rows are React elements, so they're built on first draw, once Steam's menu API is found
   * (client/header/menu/api.js); built at load, they'd run before it and leave no menu.
   */
  let lists = null;
  const itemLists = () => (lists ??= {
    steam: [
      row({ name: '#Menu_About', dialog: 'AboutSteam' }, { hint: t('Version and credits'), icon: '--se-icon-info' }),
      row(
        { name: '#Menu_CheckForSteamUpdates', dialog: 'CheckForUpdates' },
        { label: t('Check for Updates'), hint: t('Get the latest client'), icon: '--se-icon-install' }
      ),
      row(
        // The theme's settings window (client/settings/theme/), as the rail's Settings menu opens it
        { name: 'se-theme-settings', onClick: () => window.__seThemeSettings?.open() },
        { label: t('Theme settings'), hint: t('Look, startup, toasts, web pages'), icon: '--se-icon-sliders', keys: 'Ctrl+Shift+`' }
      ),
    ],
    client: [
      row(
        { name: '#Menu_BigPictureMode', steamURL: 'steam://open/bigpicture' },
        { label: t('Big Picture Mode'), hint: t('TV and controller mode'), icon: '--se-icon-tv' }
      ),
      row(
        // The action and its shortcut, and Reload UI's: client/header/header-shortcuts.js
        { name: 'se-restart', onClick: () => SE.restartSteam() },
        { label: t('Restart Steam'), hint: t('Close and reopen Steam'), icon: '--se-icon-restart', keys: 'Ctrl+Shift+R' }
      ),
      row(
        { name: 'se-reload', onClick: () => SE.reloadUI() },
        { label: t('Reload UI'), hint: t('Refresh the interface'), icon: '--se-icon-refresh', keys: 'Ctrl+R' }
      ),
    ],
    exit: [
      row({ name: '#Menu_Exit', steamURL: 'steam://exit' }, { hint: t('Quit Steam'), icon: '--se-icon-power' }),
    ],
  });

  // Help's rows, from Steam's own Help items (their names, dialogs and which ones show)
  const HELP_ROWS = {
    '#Menu_Support': { hint: t('Get help with an issue'), icon: '--se-icon-help' },
    '#Menu_SystemInfo': { hint: t("Your PC's hardware"), icon: '--se-icon-cpu' },
    '#Menu_SystemReport': { hint: t('Logs for troubleshooting'), icon: '--se-icon-report' },
    '#Menu_SRSI_Diagnostics': { hint: t('Runtime diagnostics'), icon: '--se-icon-cpu' },
  };
  // Legal's rows: one line each (an icon and Steam's name), in the submenu's own window
  const LEGAL_ROWS = {
    '#Menu_PrivacyPolicy': { icon: '--se-icon-shield' },
    '#Menu_LegalInfo': { icon: '--se-icon-scale' },
    '#Menu_SSA': { icon: '--se-icon-report' },
    '#Menu_SSA_China': { icon: '--se-icon-report' },
  };

  function SteamMenu() {
    if (!live.api) return null;
    const { steam, client, exit } = itemLists();
    const help = configurations().get('Help')?.props.menuItems || [];
    const byName = new Map(help.filter((item) => item?.name).map((item) => [item.name, item]));
    const helpItems = Object.entries(HELP_ROWS)
      .filter(([name]) => byName.has(name))
      .map(([name, look]) => row(byName.get(name), look));
    const legalItems = Object.entries(LEGAL_ROWS)
      .filter(([name]) => byName.has(name))
      .map(([name, look]) => row(byName.get(name), look));
    const itemClass = [live.api.menuStyles.MenuItem, live.api.menuStyles.Item].filter(Boolean).join(' ');

    return h(
      'div',
      { 'data-se-steam-menu': '', style: { display: 'contents' } },
      heading('Steam'),
      h(live.api.MenuItems, { menuItems: steam }),
      heading(t('Client'), true),
      h(live.api.MenuItems, { menuItems: client }),
      heading(t('Help'), true),
      h(live.api.MenuItems, { menuItems: helpItems }),
      legalItems.length > 0 &&
        live.api.SubMenu &&
        h(live.api.SubMenu, {
          className: itemClass,
          label: h(
            'span',
            // se-sm-sub: a submenu row, its arrow drawn at the row's end (Steam's is hidden)
            { className: 'se-sm-row se-sm-sub', style: { '--se-sm-mask': 'var(--se-icon-scale)' }, ref: MARK.sub },
            h(
              'span',
              { className: 'se-sm-text' },
              h('span', { className: 'se-sm-label' }, t('Legal')),
              h('span', { className: 'se-sm-hint' }, t('Privacy, terms, agreement'))
            )
          ),
          children: h(live.api.MenuItems, { menuItems: legalItems }),
        }),
      h('div', { className: 'se-sm-divider', role: 'separator' }),
      h(live.api.MenuItems, { menuItems: exit })
    );
  }

  Object.assign(ns, { SteamMenu });
})(window.__se);
