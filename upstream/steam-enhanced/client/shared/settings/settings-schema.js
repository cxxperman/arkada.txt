/*
 * The theme's settings, part 2 of 3 (client/shared/settings/settings.js names what they do), listed between
 * settings-palette.js and settings.js: the schema, every setting and its choices. Shared with
 * settings.js on window.__seSettingsSchemaParts.
 */
((SE) => {
  // The palette's presets (settings-palette.js, listed just before)
  const { PRESETS } = window.__seSettingsPaletteParts || {};
  if (!PRESETS) return;
  const { t } = SE;

  // A choice: its value, its label, the option stylesheet it switches on (none for the
  // default) and its name in Millennium's old Conditions (`from`, for the first run: the English,
  // given beside a translated label)
  const opt = (v, label, file = null, from = label) => ({ v, label, file, from });
  const ON = opt('on', t('On'), null, 'yes');
  const off = (file) => opt('off', t('Off'), file, 'no');

  /*
   * Each setting: key, tab, label, hint, and its choices. def: its default, else the first
   * choice (type 'multi': any of them on, all by default; type 'text': a string).
   * section: the heading its tab groups it under; requires: [[key, value], ...] the settings it
   * applies with (the window hides it otherwise, and a section left empty; a 'multi' setting holds
   * a value while that choice is on);
   * visual: its choices drawn as pictures
   * (client/settings/theme/theme-settings-pictures.css); hide (multi): a selector, % standing for a
   * choice (or { choice: selector }, a Steam class through SE.C), whose matches go while that choice is off (client/loader.js applyOptions); type
   * 'text': a kept string, no choices, drawn as a button opening the theme's picker (picker: its
   * choices, client/settings/theme/theme-settings-data.js PICKERS). scope says where its stylesheets
   * go: client windows (the default), web pages, or both. from: its name in Millennium's old
   * Conditions. The palette's choices are the presets and Custom (its colours under the key
   * 'palette-custom').
   */
  // What's New's settings apply while Steam's Home shows it
  const WHATS_NEW_SHOWN = [['home', 'steam'], ['steam-home-parts', 'whatsnew']];

  const SCHEMA = [
    {
      key: 'font', section: 'Look', tab: 'Appearance', label: t('Font'), from: 'Font', scope: 'both',
      hint: t('The typeface everywhere, web pages too.'),
      values: [
        opt('sn-pro', 'SN Pro'),
        opt('xmind', 'Xmind', 'options/appearance/font-xmind.css'),
        opt('motiva', 'Motiva Sans', 'options/appearance/font-motiva-sans.css', 'Steam (Motiva Sans)'),
        opt('custom', t('Custom')),
      ],
    },
    {
      key: 'font-custom', section: 'Look', requires: [['font', 'custom']], tab: 'Appearance', label: t('Custom font'), type: 'text', scope: 'both',
      placeholder: t('Font name'),
      hint: t('The name of a font installed on your computer, web pages too.'),
      values: [], def: '',
    },
    {
      key: 'palette', tab: 'Appearance', label: t('Colours'),
      hint: t('A colour preset, or Custom to set each colour yourself. Client windows and web pages.'),
      values: [...PRESETS.map((preset) => opt(preset.v, preset.label)), opt('custom', t('Custom'))],
    },
    {
      key: 'game-colour', section: 'Look', tab: 'Appearance', label: t('Game colours'),
      hint: t("On a game's page and Home's stage, the accent and a faint tint come from the game's art."),
      values: [opt('on', t('On')), opt('off', t('Off'))],
      def: 'off',
    },
    {
      key: 'corners', section: 'Look', tab: 'Appearance', label: t('Corners'), from: 'Corners', scope: 'both',
      hint: t('How round corners are, web pages too.'),
      values: [
        opt('square', t('Square'), 'options/appearance/corners-square.css', 'Square'), opt('sharp', t('Sharp'), 'options/appearance/corners-sharp.css', 'Sharp'),
        opt('default', t('Default'), null, 'Default'), opt('round', t('Round'), 'options/appearance/corners-round.css', 'Round'),
      ],
      def: 'default',
    },
    {
      key: 'avatars', section: 'Look', tab: 'Appearance', label: t('Avatars'), scope: 'both',
      hint: t('The shape of profile pictures, web pages too.'),
      values: [
        opt('square', t('Square'), 'options/appearance/avatars-square.css'), opt('rounded', t('Rounded')),
        opt('circle', t('Circle'), 'options/appearance/avatars-circle.css'),
      ],
      def: 'rounded',
    },
    {
      key: 'contrast', section: 'Accessibility', tab: 'Appearance', label: t('Contrast'), scope: 'both',
      hint: t('High: brighter secondary text and stronger lines.'),
      values: [opt('standard', t('Standard')), opt('high', t('High'), 'options/appearance/contrast-high.css')],
    },
    {
      key: 'focus-ring', section: 'Accessibility', tab: 'Appearance', label: t('Focus ring'), scope: 'both',
      hint: t('The accent outline shown around a control when navigating with the keyboard.'),
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/appearance/focus-ring-off.css')],
    },
    {
      key: 'motion', section: 'Accessibility', tab: 'Appearance', label: t('Animations'), from: 'Animations', scope: 'both',
      hint: t('Reduced: hovers and panels change at once; spinners still play.'),
      values: [opt('full', t('Full'), null, 'Full'), opt('reduced', t('Reduced'), 'options/appearance/motion-reduced.css', 'Reduced')],
    },
    {
      key: 'glass', section: 'Glass & art', tab: 'Appearance', label: t('Glass effects'), from: 'Glass effects', scope: 'both',
      hint: t('The frosted blur behind panels and bars. Off is lighter on slower PCs.'),
      values: [opt('on', t('On'), null, 'On'), opt('off', t('Off'), 'options/appearance/glass-off.css', 'Off')],
    },
    {
      key: 'backdrop', section: 'Glass & art', requires: [['glass', 'on']], tab: 'Appearance', label: t('Window backdrop'),
      hint: t("Game art: on a game's page, Home and Store or Community pages, the game's art, blurred, fills the window, with the page, game list and Friends dock straight on it."),
      // Desktop: Acrylic or Mica behind Steam's windows (Material), with the companion plugin (Blurred windows)
      values: [
        opt('off', t('Off')), opt('art', t('Game art'), 'options/appearance/backdrop-art.css'),
        opt('clear', t('Desktop'), 'options/appearance/backdrop-art.css'),
      ], // client/game-page/backdrop.js
    },
    {
      key: 'blur-windows', section: 'Glass & art', requires: [['glass', 'on'], ['backdrop', 'clear']], tab: 'Appearance', label: t('Blurred windows'),
      type: 'multi', // client/shared/window-blur.js
      hint: t('The windows the desktop shows through, blurred. Needs the Steam Enhanced Companion plugin, on Windows. A window open now may need to be opened again.'),
      values: [
        opt('main', t('Main window')), opt('friends', t('Friends and chat')), opt('dialogs', t('Settings and dialogs')), opt('menus', t('Menus')),
        opt('toasts', t('Toasts')),
      ],
    },
    {
      key: 'blur-material', section: 'Glass & art', requires: [['glass', 'on'], ['backdrop', 'clear']], tab: 'Appearance', label: t('Material'),
      hint: t('Acrylic blurs whatever is behind the window; Mica shows your wallpaper, tinted. Mica needs Windows 11, else Acrylic is used.'),
      // Mica brings Windows' own tint: its file lays a lighter one and stands in for Acrylic tint
      values: [
        opt('acrylic', t('Acrylic')), opt('mica', t('Mica'), 'options/appearance/material-mica.css'),
      ], // client/shared/window-blur.js
    },
    {
      key: 'see-through-tint', section: 'Glass & art', requires: [['glass', 'on'], ['backdrop', 'clear'], ['blur-material', 'acrylic']], tab: 'Appearance', label: t('Acrylic tint'),
      hint: t('How dark the glass is. Light shows the most of the desktop, best over a dark one; Strong keeps text easiest to read.'),
      values: [
        opt('medium', t('Medium')), opt('light', t('Light'), 'options/appearance/see-through-light.css'),
        opt('strong', t('Strong'), 'options/appearance/see-through-strong.css'),
      ],
    },
    {
      key: 'backdrop-web', section: 'Glass & art', requires: [['glass', 'on'], ['backdrop', 'art']], tab: 'Appearance', label: t('Backdrop on web pages'),
      hint: t("Store and Community pages in the main window: the game's art behind the page too, the page as a browser draws it, or no art in the window at all while a page shows."),
      values: [opt('off', t('Off')), opt('browser', t('Browser look')), opt('art', t('Game art'))], // client/game-page/backdrop.js
      def: 'art',
    },
    {
      key: 'game-art', section: 'Glass & art', tab: 'Appearance', label: t('Game art'),
      hint: t("A game's art behind the top of its dialogs and Game Properties."),
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/appearance/game-art-off.css')],
    },
    {
      // Steam asks for a see-through menu window on Windows alone (STEAM-NOTES.md): elsewhere its
      // transparent parts can draw black, the shadow's room and what's past the rounded corners. Solid
      // there unless chosen otherwise.
      key: 'popups', section: 'Menus', tab: 'Appearance', label: t('Menu windows'),
      hint: t('A black border round menus? Solid: no see-through window behind them, so no shadow either.'),
      values: [opt('shadowed', t('Shadowed')), opt('solid', t('Solid'), 'options/appearance/popups-solid.css')],
      def: /\bWindows\b/.test(navigator.userAgent) ? 'shadowed' : 'solid',
    },
    {
      key: 'menu-hints', section: 'Menus', tab: 'Appearance', label: t('Menu hints'),
      hint: t("The short line under each menu row's name."),
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/appearance/menu-hints-off.css')],
    },
    {
      key: 'tray-games', section: 'Menus', tab: 'Appearance', label: t('Tray games'),
      hint: t("Your recent games in the tray menu: each with its name and when you played it, or icons alone, five to a line."),
      values: [opt('names', t('Names')), opt('icons', t('Icons'), 'options/appearance/tray-games-icons.css')],
    },
    {
      key: 'click-opens', section: 'Clicks and menus', tab: 'Navigation', label: t('Click opens'),
      hint: t("What a click on a rail button, Friends or Downloads opens: its page or its menu. A right-click opens the other."),
      values: [opt('page', t('Page')), opt('menu', t('Menu'))],
    },
    {
      key: 'menu-hover', section: 'Clicks and menus', tab: 'Navigation', label: t('Menus open on hover'),
      hint: t("A rail button's menu, or the downloads card, opens when the pointer rests on it."),
      values: [opt('off', t('Off')), opt('on', t('On'))],
    },
    {
      key: 'hover-delay', section: 'Clicks and menus', requires: [['menu-hover', 'on']], tab: 'Navigation', label: t('Hover delay'),
      hint: t('How long the pointer rests before the menu opens.'),
      values: [
        opt('short', t('Short'), 'options/navigation/hover-short.css'), opt('default', t('Default')),
        opt('long', t('Long'), 'options/navigation/hover-long.css'),
      ],
      def: 'default',
    },
    {
      key: 'rail-buttons', section: 'Rail', tab: 'Navigation', label: t('Rail buttons'), type: 'multi',
      hint: t('The buttons the rail shows; the rest close up. Settings and your avatar always stay.'),
      values: [
        opt('store', t('Store')), opt('library', t('Library')), opt('community', t('Community')),
        opt('profile', t('Profile')), opt('alerts', t('Alerts')), opt('news', t('News')), opt('games', t('Games')),
        opt('downloads', t('Downloads')), opt('home', t('Home')), opt('friends', t('Friends')),
      ],
    },
    {
      key: 'rail-labels', section: 'Rail', tab: 'Navigation', label: t('Rail labels'),
      hint: t("Each rail button's name under its icon."),
      values: [opt('off', t('Off')), opt('on', t('On'), 'options/appearance/rail-labels.css')],
    },
    {
      // client/navigation/rail-recent.js
      key: 'rail-recent', section: 'Rail', tab: 'Navigation', label: t('Recent games'),
      hint: t("Your last played games in the rail's free space between its page and foot buttons, as many as fit. A click plays the game, a right click opens its menu."),
      values: [off(), ON],
    },
    {
      key: 'avatar-name', section: 'Rail', tab: 'Navigation', label: t('Under avatar'),
      hint: t('Under the avatar at the foot of the rail: your name, your Steam Wallet balance (blurred until you point at it), or both.'),
      values: [
        opt('on', t('Name')), opt('wallet', t('Wallet')), opt('both', t('Both'), 'options/navigation/avatar-both.css'),
        opt('off', t('Off'), 'options/navigation/avatar-name-off.css'),
      ],
    },
    {
      key: 'game-count', section: 'Title bar', tab: 'Navigation', label: t('Game count'),
      hint: t("How many games the Library shows, under the theme's name."),
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/navigation/game-count-off.css')],
    },
    {
      // client/navigation/title-bar-search.js, read as you type
      key: 'search', section: 'Title bar', tab: 'Navigation', label: t('Search'),
      hint: t("The title bar's search. Command center: games, friends, pages, settings and actions, in a panel under it. Game list: it filters the game list."),
      values: [opt('command', t('Command center')), opt('list', t('Game list'))],
    },
    {
      key: 'shortcuts', section: 'Keyboard', tab: 'Navigation', label: t('Keyboard shortcuts'),
      hint: t("The theme's Ctrl shortcuts, such as Ctrl+R for Reload UI, and their keys beside menu rows."),
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/navigation/shortcuts-off.css')],
    },
    {
      // The whole start as one: the sign-in window's background (client/startup/startup.js) and how
      // the main window then comes in (client/loader.js)
      key: 'startup', section: 'Entrance', visual: true, tab: 'Startup', label: t('Startup style'),
      hint: t('From signing in to the Library, as one.'),
      values: [
        { ...opt('sparks', t('Sparks')), line: t('Sparks build the logo, which settles into the Library.') },
        { ...opt('splash', t('Splash')), line: t('The art of your last games. One opens into Home.') },
        { ...opt('quiet', t('Quiet')), line: t('A plain background, then a fade.') },
        { ...opt('steam', 'Steam'), line: t("Steam's own wall of games, then the window at once.") },
      ],
    },
    {
      key: 'startup-wait', section: 'Entrance', tab: 'Startup', label: t('Wait for Library'),
      hint: t('Until ready: the main window stays covered until the Library settles, up to 3 s.'),
      values: [opt('ready', t('Until ready')), opt('now', t('At once'))],
    },
    {
      key: 'spinner', section: 'Loading', visual: true, tab: 'Startup', label: t('Loading spinner'), from: 'Loading spinner', scope: 'both',
      hint: t('Everywhere: client windows and web pages.'),
      values: [
        opt('refined', t('Refined'), null, 'Refined'),
        opt('classic', t('Classic'), 'options/startup/spinner-classic.css', 'Classic'),
      ],
    },
    /*
     * Home: which Home shows, and the Home stage's own settings (client/home/stage/stage-settings.js
     * reads them).
     */
    {
      key: 'home', section: 'Home', visual: true, tab: 'Home', label: t('Home'),
      hint: t("The theme's stage and panels, or Steam's own Home."),
      values: [opt('theme', t('Stage')), opt('steam', t("Steam's"))],
    },
    {
      key: 'steam-home-parts', section: "Steam's Home", requires: [['home', 'steam']], tab: 'Home',
      label: t('Parts'), type: 'multi', hint: t("The parts Steam's Home shows; the rest go."),
      // Steam's own classes (no stable attribute on them): What's New (its Updates container), and the
      // Add shelf row
      hide: { whatsnew: `.${SE.C.UpdatesContainer}`, addshelf: `.${SE.C.AddShowcaseRow}` },
      values: [opt('whatsnew', t("What's New")), opt('addshelf', t('Add shelf'))],
    },
    // What's New, its own group under Steam's Home (client/home/whats-new.css, options/home/)
    {
      key: 'whats-new-art', section: "What's New", requires: WHATS_NEW_SHOWN, tab: 'Home',
      label: t('Pictures'), hint: t('Off: each news item as its title, game and date only.'),
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/home/whats-new-art-off.css')],
    },
    {
      key: 'whats-new-summary', section: "What's New", requires: [...WHATS_NEW_SHOWN, ['whats-new-art', 'on']],
      tab: 'Home', label: t('Summary on hover'), hint: t("A news item's summary, rising over its picture when you point at it."),
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/home/whats-new-summary-off.css')],
    },
    {
      key: 'whats-new-cards', section: "What's New", requires: WHATS_NEW_SHOWN, tab: 'Home',
      label: t('Cards across'), hint: t('How many news items fill the row, 6 at least. Auto: more on a wider window.'),
      values: [
        opt('auto', t('Auto')), opt('6', '6', 'options/home/whats-new-6.css'), opt('8', '8', 'options/home/whats-new-8.css'),
        opt('10', '10', 'options/home/whats-new-10.css'),
      ],
    },
    {
      key: 'stage-source', section: 'Featured games', requires: [['home', 'theme']], tab: 'Home', label: t('Games'),
      hint: t('Which games the stage features: recently played, favorites, a collection, recently added, or random ones from your library, new each time you come back to Home.'),
      values: [opt('recent', t('Recent')), opt('favorites', t('Favorites')), opt('collection', t('Collection')), opt('added', t('Added')), opt('random', t('Random'))],
    },
    {
      key: 'stage-collection', section: 'Featured games', requires: [['home', 'theme'], ['stage-source', 'collection']],
      tab: 'Home', type: 'text', picker: 'collection', label: t('Collection'), hint: t('The collection the stage features.'),
      values: [], def: '',
    },
    {
      key: 'stage-count', section: 'Featured games', requires: [['home', 'theme']], tab: 'Home', label: t('How many'),
      hint: t('How many games the stage cycles through.'),
      values: [opt('4', '4'), opt('6', '6'), opt('8', '8'), opt('10', '10')],
      def: '6',
    },
    {
      key: 'stage-details', section: 'Featured games', requires: [['home', 'theme']], tab: 'Home', label: t('Details'),
      type: 'multi', hint: t('What the stage shows about a game.'),
      values: [
        opt('logo', t('Logo')), opt('by', t('Developer')), opt('reviews', t('Reviews')), opt('live', t('Playing now')),
        opt('desc', t('Description')), opt('hours', t('Hours')), opt('ach', t('Achievements')), opt('last', t('Last played')),
      ],
    },
    {
      key: 'stage-nav', section: 'Switching games', requires: [['home', 'theme']], tab: 'Home', label: t('Game picker'),
      hint: t('Under the stage: thumbnails, dots, or nothing.'),
      values: [opt('thumbs', t('Thumbnails')), opt('dots', t('Dots')), opt('none', t('Hidden'))],
    },
    {
      key: 'stage-cycle', section: 'Switching games', requires: [['home', 'theme']], tab: 'Home', label: t('Auto-switch'),
      hint: t('How long each game stays before the next.'),
      values: [opt('off', t('Off')), opt('slow', t('20 s')), opt('normal', t('10 s')), opt('fast', t('6 s'))],
      def: 'normal',
    },
    {
      key: 'stage-rest', section: 'Switching games', requires: [['home', 'theme']], tab: 'Home', label: t('Rest'),
      hint: t('With Home untouched this long, only the art and the logo stay. Any move brings the rest back.'),
      values: [opt('off', t('Off')), opt('0.5', t('30 s')), opt('1', t('1 min')), opt('5', t('5 min'))], // minutes (stage-rest.js)
      def: 'off',
    },
    {
      key: 'panel-style', section: 'Panels', requires: [['home', 'theme']], tab: 'Home', label: t('Panel style'),
      hint: t("The panels under the stage: open on the page with thin lines between, or each in a card."),
      values: [opt('open', t('Open [state]')), opt('cards', t('Cards'), 'options/home/panels-cards.css')],
      def: 'cards',
    },
    {
      key: 'panels-hover', section: 'Panels', requires: [['home', 'theme']], tab: 'Home', label: t('Hidden panels'),
      hint: t('With the panels hidden: Show panels opens them, or pointing at their line raises them over the art until you move away.'),
      values: [opt('click', t('Click')), opt('hover', t('Hover'), 'options/home/panels-hover.css')],
    },
    {
      key: 'stage-motion', section: 'Background art', visual: true, requires: [['home', 'theme']], tab: 'Home', label: t('Background'),
      hint: t('The art behind the featured game; always still when motion is reduced.'),
      values: [opt('zoom', t('Zoom')), opt('parallax', t('Parallax')), opt('shots', t('Screenshots')), opt('trailer', t('Micro-trailer')),
        opt('trailer-full', t('Full trailer')), opt('still', t('Still'))],
    },
    {
      key: 'game-sections', section: 'Game page', tab: 'Library', label: t('Game page sections'), type: 'multi',
      hint: t("The sections a game's page shows; the rest go."),
      // client/game-page/layout.js tags each section; the cover and the info card, the band's anchor and
      // its pieces, aren't tagged: it marks the page instead (data-se-gp-off, layout-missing.css)
      hide: '[data-se-sec="%"]',
      values: [
        opt('cover', t('Cover')), opt('info', t('Info card')), opt('hltb', t('How Long To Beat')),
        opt('achievements', t('Achievements')), opt('friends', t('Friends who play')), opt('news', t('News')), opt('reviewask', t('Post-game summary')), opt('activity', t('Activity')),
        opt('screenshots', t('Screenshots')), opt('cards', t('Trading cards')), opt('dlc', t('DLC')), opt('additionalcontent', t('Additional content')), opt('controller', t('Controller')),
        opt('workshop', t('Workshop')), opt('review', t('My review')), opt('notes', t('Notes')),
        opt('notice', t('Notices')),
      ],
    },
    {
      key: 'play-bar-style', section: 'Game page', tab: 'Library', label: t('Play bar'),
      hint: t('Play, the stats and the buttons under the logo: in a frosted card, or open on the art.'),
      values: [opt('open', t('Open [state]'), 'options/library/play-bar-open.css'), opt('card', t('Card'))],
      def: 'card',
    },
    {
      key: 'play-button', section: 'Game page', tab: 'Library', label: t('Play button'),
      hint: t("The main button's face, on a game page and Home: solid in its state's colour, or a faint tint of it."),
      values: [opt('solid', t('Solid')), opt('tint', t('Tint'), 'options/library/play-button-tint.css')],
      def: 'solid',
    },
    {
      key: 'section-style', section: 'Game page', tab: 'Library', label: t('Section style'),
      hint: t("A game page's sections: open on the page with thin lines between, or each in a card."),
      values: [opt('open', t('Open [state]')), opt('cards', t('Cards'), 'options/library/sections-cards.css')],
      def: 'cards',
    },
    {
      key: 'side-cards', section: 'Game page', tab: 'Library', label: t('Side cards'),
      hint: t('Under the cover and description: Friends who play, your review, Notes and the other short cards on the right of News and Activity, or on the left.'),
      values: [opt('right', t('Right')), opt('left', t('Left'), 'options/library/side-cards-left.css')],
      def: 'left',
    },
    {
      key: 'rarity-tiers', section: 'Game page', tab: 'Library', label: t('Rarity tiers'),
      hint: t('Achievements grouped by rarity (Legendary to Common). Still: no twinkling, in toasts too; Off shows the plain % of players.'),
      values: [opt('on', t('On')), opt('still', t('Still'), 'options/library/rarity-tiers-still.css'), opt('off', t('Off'))],
    },
    {
      key: 'ach-rows', section: 'Game page', tab: 'Library', label: t('Achievement rows'),
      hint: t("Rows of icons in the achievements card; more rows, smaller icons. The rest are behind +N."),
      values: [opt('1', '1'), opt('2', '2'), opt('3', '3')],
      def: '3',
    },
    {
      key: 'logo-place', section: 'Game page', tab: 'Library', label: t('Logo place'),
      hint: t("Centred near the art's foot; where Steam puts it (Move and size the logo, in the art's right-click menu); or Free, anywhere over the art (Move the logo, in the same menu)."),
      values: [
        opt('centred', t('Centred'), 'options/library/logo-centred.css'), opt('steam', t("Steam's")),
        opt('free', t('Free [placement]'), 'options/library/logo-free.css', 'Free'),
      ],
    },
    {
      key: 'downloads-style', section: 'Downloads', tab: 'Library', label: t('Panel style'),
      hint: t('The Downloads page\'s queue, speed figures and graph: each in a card, or open on the page with a thin line over it.'),
      values: [opt('open', t('Open [state]'), 'options/library/downloads-open.css'), opt('cards', t('Cards'))],
      def: 'cards',
    },
    {
      key: 'game-list-icons', section: 'Game list', tab: 'Library', label: t('Game icons'),
      hint: t("Each game's small icon before its name in the list."),
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/library/game-icons-off.css')],
    },
    {
      // client/friends/dock/dock.js (data-se-store-list)
      key: 'game-list-store', section: 'Game list', tab: 'Library', label: t('Beside the Store'),
      hint: t('The game list beside Store pages. Off: the Store takes the whole window, as in Steam.'),
      values: [opt('on', t('On')), opt('off', t('Off'))],
    },
    {
      key: 'game-list-community', section: 'Game list', tab: 'Library', label: t('Beside Community'),
      hint: t('The game list beside Community pages and profiles. Off: they take the whole window, as in Steam.'),
      values: [opt('on', t('On')), opt('off', t('Off'))],
    },
    {
      key: 'game-list-downloads', section: 'Game list', tab: 'Library', label: t('Beside Downloads'),
      hint: t('The game list beside the Downloads page. Off: Downloads takes the whole window, as in Steam.'),
      values: [opt('on', t('On')), opt('off', t('Off'))], // client/downloads/page/pass.js
    },
    {
      key: 'cover-chips', section: 'Covers', tab: 'Library', label: t('Status chips'),
      hint: t("A chip in each cover's corner: ready to play, not installed, or updating. Off hides Steam's Play and Install buttons too."),
      // client/library/cover-state.js draws them
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/library/cover-chips-off.css')],
    },
    {
      key: 'cover-chips-show', section: 'Covers', requires: [['cover-chips', 'on']], tab: 'Library', label: t('Show chips'),
      hint: t("On hover: a cover's chip shows only while you point at it; a download's always shows."),
      values: [opt('hover', t('On hover'), 'options/library/cover-chips-hover.css'), opt('always', t('Always'))],
    },
    {
      key: 'cover-friends', section: 'Covers', tab: 'Library', label: t('Friends playing'),
      hint: t("Friends in the game, as faces or a count in a cover's corner. Its hover card still lists them."),
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/library/cover-friends-off.css')],
    },
    {
      key: 'deck-badge-show', section: 'Covers', tab: 'Library', label: t('Steam Deck badge'),
      hint: t("How a game runs on Steam Deck, in a cover's corner. On hover: while you point at the cover, as Steam shows it."),
      values: [opt('hover', t('On hover')), opt('always', t('Always'), 'options/library/deck-badge-always.css')],
    },
    {
      key: 'release-chips', section: 'Covers', tab: 'Library', label: t('Release chips'),
      hint: t("Coming soon, ready to pre-load, or new to your library, in a cover's top corner. Off hides Steam's banner too."),
      values: [opt('on', t('On')), opt('off', t('Off'))], // client/library/cover-state.js
    },
    {
      key: 'dim-uninstalled', section: 'Covers', tab: 'Library', label: t('Dim uninstalled games'),
      hint: t("Covers of games that aren't installed fade back until you point at one."),
      def: 'off',
      values: [opt('on', t('On'), 'options/library/dim-uninstalled.css'), opt('off', t('Off'))],
    },
    {
      key: 'collection-header', section: 'Header', tab: 'Collections', label: t('Collection header'),
      hint: t("As a collection's page scrolls: its header scrolls away, folds to a slim band that stays, or stays whole. Pointing at a cover shows that game in it while it's on screen."),
      def: 'collapse',
      values: [
        opt('scroll', t('Scrolls away')),
        opt('collapse', t('Folds'), 'options/library/collection-header-collapse.css'),
        opt('full', t('Stays'), 'options/library/collection-header-full.css'),
      ],
    },
    {
      key: 'collection-art', section: 'Header', visual: true, tab: 'Collections', label: t('Header art'),
      hint: t("Art from the games inside: one at a time with its logo, a gliding band, panels in the accent, or a light roaming a collage. Still when motion is reduced."),
      def: 'reel',
      values: [opt('reel', t('Reel')), opt('band', t('Band')), opt('duotone', t('Duotone')), opt('spotlight', t('Spotlight'))],
    },
    {
      key: 'game-list-width', section: 'Game list', tab: 'Library', label: t('Game list width'), from: 'Game list width',
      hint: t("Adjustable: drag the list's right edge (double-click resets)."),
      values: [opt('fixed', t('Fixed'), null, 'Fixed'), opt('adjustable', t('Adjustable'), 'options/library/game-list-adjustable.css', 'Adjustable')],
    },
    {
      key: 'dock-start', section: 'Dock', tab: 'Friends', label: t('Dock at startup'),
      hint: t('How the Friends dock starts each time Steam does.'),
      values: [opt('last', t('As left')), opt('open', t('Open [state]')), opt('folded', t('Folded'))],
    },
    {
      key: 'offline-friends', section: 'Dock', tab: 'Friends', label: t('Offline friends'),
      hint: t("The dock's Offline section and offline friends in your categories. The Friends window still lists everyone."),
      values: [opt('hidden', t('Hidden'), 'options/friends/offline-hidden.css'), opt('shown', t('Shown'))],
    },
    {
      key: 'dock-width', section: 'Dock', tab: 'Friends', label: t('Friends dock width'), from: 'Friends dock width',
      hint: t("Adjustable: drag the dock's left edge (double-click resets)."),
      values: [opt('fixed', t('Fixed'), null, 'Fixed'), opt('adjustable', t('Adjustable'), 'options/friends/dock-adjustable.css', 'Adjustable')],
    },
    {
      key: 'chat-open', section: 'Chats', tab: 'Friends', label: t('Chats open in'),
      hint: t("Dock: a chat opens beside the dock. Window: in Steam's own chat window."),
      values: [opt('dock', t('Dock')), opt('window', t('Window'))],
    },
    {
      key: 'chat-frame', section: 'Chats', requires: [['chat-open', 'dock']], tab: 'Friends', label: t('Chat placement'),
      hint: t("Movable: drag a chat's header to move it and its edges to size it. Double-click the header to put it back."),
      values: [opt('docked', t('Beside the dock')), opt('movable', t('Movable'))],
    },
    {
      key: 'offline-members', section: 'Chats', tab: 'Friends', label: t('Offline group members'),
      hint: t("Offline members in a group chat's member list."),
      values: [opt('hidden', t('Hidden')), opt('shown', t('Shown'))],
    },
    {
      key: 'friend-menu-games', section: 'Friend menu', tab: 'Friends', label: t('Game actions'),
      hint: t("A friend's right-click menu: Join game, Watch, their game's pages and your game's invites."),
      values: [opt('shown', t('Shown')), opt('hidden', t('Hidden'))],
    },
    {
      key: 'hover-cards', section: 'Friend cards', tab: 'Friends', label: t('Friend cards'),
      hint: t("A friend's card when the pointer rests on them, in the dock, the friends list and Home."),
      values: [opt('on', t('On')), opt('off', t('Off'))],
    },
    {
      key: 'hover-card-delay', section: 'Friend cards', requires: [['hover-cards', 'on']], tab: 'Friends',
      label: t('Card delay'), hint: t('How long the pointer rests before the card shows.'),
      values: [
        opt('short', t('Short'), 'options/friends/card-delay-short.css'), opt('default', t('Default')),
        opt('long', t('Long'), 'options/friends/card-delay-long.css'),
      ],
      def: 'default',
    },
    {
      key: 'profile-backgrounds', section: 'Friend cards', tab: 'Friends', label: t('Profile backgrounds'),
      hint: t("Friends' profile backgrounds in cards, dialogs and toasts. Still and Off save bandwidth."),
      values: [
        opt('video', t('Video')), opt('still', t('Still'), 'options/friends/backgrounds-still.css'),
        opt('off', t('Off'), 'options/friends/backgrounds-off.css'),
      ],
    },
    {
      key: 'toasts', section: 'Toasts', visual: true, tab: 'Toasts', label: t('Restyle toasts'), from: 'Notification toasts',
      hint: t("Steam's notification toasts in the theme's design."),
      values: [ON, off()],
    },
    {
      key: 'toasts-in-game', section: 'Toasts', visual: true, requires: [['toasts', 'on']], tab: 'Toasts', label: t('Toasts in game'), from: 'Toasts in game',
      hint: t("The restyled toasts over a running game too; Off leaves Steam's own there."),
      values: [ON, off()],
    },
    {
      key: 'stage-position', section: 'Look', visual: true, requires: [['toasts', 'on']],
      tab: 'Toasts', label: t('Stage position'), hint: t("Where the Stage card sits: the screen's bottom or top centre, or the bottom-right corner."),
      values: [
        opt('bottom', t('Bottom')), opt('top', t('Top'), 'options/toasts/stage-top.css'),
        opt('corner', t('Corner'), 'options/toasts/stage-corner.css'),
      ],
    },
    {
      key: 'toast-ach-art', section: 'Look', visual: true, requires: [['toasts', 'on']],
      tab: 'Toasts', label: t('Achievement art'), hint: t("Behind an achievement toast: the game's art, or the achievement's icon."),
      values: [opt('game', t('Game art')), opt('icon', t('Icon only'))],
    },
    {
      key: 'toast-hover', section: 'Timing', requires: [['toasts', 'on']], tab: 'Toasts', label: t('Pause on hover'),
      hint: t('A toast you point at waits until the pointer leaves.'),
      values: [opt('on', t('On')), opt('off', t('Off'), 'options/toasts/hover-off.css')],
    },
    {
      key: 'toast-time', section: 'Timing', requires: [['toasts', 'on']], tab: 'Toasts',
      label: t('Time on screen'), hint: t("How long each toast stays, against Steam's own."),
      values: [opt('steam', t("Steam's")), opt('shorter', t('Shorter')), opt('longer', t('Longer'))],
    },
    {
      key: 'toast-queue', section: 'Timing', visual: true, requires: [['toasts', 'on']],
      tab: 'Toasts', label: t('Queue'), hint: t('The toasts waiting behind the Stage card.'),
      values: [
        opt('strip', t('Thumbnails')), opt('count', t('Count only'), 'options/toasts/queue-count.css'),
        opt('hidden', t('Hidden'), 'options/toasts/queue-hidden.css'),
      ],
    },
    {
      key: 'overlay', section: 'Look', visual: true, tab: 'Overlay', label: t('Restyle the overlay'), from: 'In-game overlay restyle',
      hint: t("The in-game overlay in the theme's design, from its next opening."),
      values: [ON, off()],
    },
    {
      key: 'overlay-darkness', section: 'Look', visual: true, requires: [['overlay', 'on']], tab: 'Overlay', label: t('Overlay darkness'), from: 'Overlay darkness',
      hint: t('The backdrop behind the overlay. Its own Darkness slider overrides it.'),
      values: [opt('default', t('Default'), null, 'Default'), opt('light', t('Light'), 'options/overlay/darkness-light.css', 'Light'), opt('dark', t('Dark'), 'options/overlay/darkness-dark.css', 'Dark')],
    },
    {
      // The page groups: each site loader's `groups` (web/store/loader.js, web/community/loader.js),
      // read by core/core.js as a page loads
      key: 'web-store', section: 'Sites', tab: 'Web pages', label: t('Store'), type: 'multi',
      hint: t("The Store's pages the theme restyles; the rest look as Steam draws them, from their next page."),
      values: [
        opt('front', t('Front page')), opt('games', t('Game pages')), opt('browse', t('Browse & search')),
        opt('wishlist', t('Wishlist')), opt('account', t('Account & cart')), opt('events', t('Events & sales')),
        opt('other', t('Other pages')),
      ],
    },
    {
      key: 'web-community', section: 'Sites', tab: 'Web pages', label: t('Community'), type: 'multi',
      hint: t("The Community's pages the theme restyles; the rest look as Steam draws them, from their next page."),
      values: [
        opt('profiles', t('Profiles')), opt('workshop', t('Workshop')), opt('market', t('Market & inventory')),
        opt('discussions', t('Discussions & guides')), opt('hubs', t('Hubs & activity')), opt('groups', t('Groups')),
        opt('other', t('Other pages')),
      ],
    },
    {
      key: 'web-others', section: 'Sites', tab: 'Web pages', label: t('Other sites'), type: 'multi',
      hint: t('Support, restyled or as Steam draws it, from its next page.'),
      values: [opt('help', t('Support'))],
    },
    {
      key: 'page-width', section: 'Layout', scope: 'web', tab: 'Web pages', label: t('Page width'),
      hint: t('How wide Store and Community pages run on a wide screen.'),
      values: [
        opt('default', t('Default')),
        opt('steam', t('Steam'), 'options/web/width-steam.css'),
        opt('wide', t('Edge to edge'), 'options/web/width-wide.css'),
      ],
    },
    {
      // The Store game page (web/store/app/); the Library's is section-style
      key: 'store-section-style', section: 'Layout', scope: 'web', tab: 'Web pages', label: t('Section style'),
      hint: t("A game page's sections: open on the page with thin lines between, or each in a card."),
      values: [opt('open', t('Open [state]'), 'options/web/store-sections-open.css'), opt('cards', t('Cards'))],
      def: 'cards',
    },
    {
      // The Store game page's hero (web/store/app/hero.js)
      key: 'store-title', section: 'Layout', scope: 'web', tab: 'Web pages', label: t('Game title'),
      hint: t("A game page's title over its art: its name in the theme's type, the game's own logo, or the logo with the name under it. A game with no logo keeps its name."),
      values: [
        opt('name', t('Name')), opt('logo', t('Logo'), 'options/web/store-title-logo.css'),
        opt('both', t('Logo and name'), 'options/web/store-title-both.css'),
      ],
    },
    {
      key: 'guide-colours', section: 'Extensions', scope: 'web', tab: 'Web pages', label: t('Achievement Guide colours'),
      hint: t("Show Steam Achievement Guide's stat colours on its tiles and chips instead of keeping them plain."),
      values: [opt('off', t('Off')), opt('on', t('On'), 'options/web/guide-colours.css')],
    },
    {
      // client/settings/theme/theme-settings.js
      key: 'theme-settings-open', tab: 'Millennium', label: t('Theme settings open in'),
      hint: t('Window: a window of its own. Overlay: a dialog over the client. Page: filling the main window beside the rail.'),
      values: [opt('window', t('Window')), opt('overlay', t('Overlay')), opt('page', t('Page'))],
    },
    {
      key: 'millennium-open', tab: 'Millennium', label: t('Settings open in'),
      hint: t('Window: a window of its own. Overlay: a dialog over the client. Page: inside the main window, as Millennium does.'),
      values: [opt('window', t('Window')), opt('overlay', t('Overlay')), opt('page', t('Page'))],
    },
    {
      // client/settings/millennium/millennium-window.js (Window), client/settings/library-manager/
      key: 'library-manager-open', tab: 'Millennium', label: t('Library Manager opens in'),
      hint: t('Window: a window of its own. Overlay: a dialog over the client. Page: filling the main window beside the rail.'),
      values: [
        opt('window', t('Window')), opt('overlay', t('Overlay')),
        opt('page', t('Page'), 'options/millennium/library-manager-page.css'),
      ],
      def: 'overlay',
    },
    {
      // client/shared/debug-report.js: Steam's own switch (setDevMode)
      key: 'steam-dev-mode', section: 'Steam', tab: 'Developer', label: t('Steam developer mode'),
      hint: t("Steam's own developer features: its console and the developer entries in its menus. This changes Steam's setting, not the theme."),
      values: [off(), ON],
    },
    {
      // core/runtime.js SE.debug, client/shared/debug-report.js
      key: 'debug-mode', section: 'Theme', tab: 'Developer', label: t('Debug mode'),
      hint: t("Keeps the errors the theme would otherwise skip quietly, and logs them to Steam's console, for a bug report. Off, nothing is kept."),
      values: [off(), ON],
    },
  ];
  // A 'multi' setting is a set of the choices turned on (all by default), kept in list order
  for (const item of SCHEMA) item.def ??= item.type === 'multi' ? item.values.map((c) => c.v) : item.values[0].v;

  window.__seSettingsSchemaParts = { SCHEMA };
})(window.__se);
