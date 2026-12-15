/*
 * Which Home shows: the theme's, or Steam's own (the Home setting, SE.settings: the title bar's
 * Home switch, client/header/header-actions.js; the settings window's Home tab). stage.js asks
 * homeMode(). A change reaches the stage through stage-settings.js's settings listener.
 */
((SE) => {
  const ns = window.__seHomeStageParts;
  if (!ns) return;

  const homeMode = () => (SE.settings?.get('home') === 'steam' ? 'steam' : 'theme');

  // The choice kept before the settings window (localStorage se-home-mode): moved in once
  const OLD_KEY = 'se-home-mode';
  SE.run(() => {
    if (localStorage.getItem(OLD_KEY) === 'steam') SE.settings?.set('home', 'steam');
    localStorage.removeItem(OLD_KEY);
  });

  Object.assign(ns, { homeMode });
})(window.__se);
