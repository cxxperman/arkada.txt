/*
 * Steam started on a Store or Community page (Settings › Interface › Start Up Location): the
 * Library shown once, then the page again.
 *
 * Steam renders the Library only the first time it's shown, so a window that opens on a page has
 * none: the theme's game list beside the page (client/friends/dock/dock.js, data-se-store-list)
 * stays an empty column until the Library is visited. At startup the main window goes to Library
 * Home and, once its game list is there, back to the page it opened on (SE.openPage, the address
 * Steam's browser view asked for; the Library blanks the view, so the page loads again). Once
 * per window: after that Steam keeps the Library mounted under every page.
 *
 * Steam sets the main window's route and the page's address a while after this runs, so each
 * pass waits for both (and stops at once if the Library's list shows up on its own). `state`
 * says where it got to, for the element report (dev/inspector-report.js).
 */
((SE) => {
  window.__seStartOnPage?.destroy();
  if (!SE?.mainWindow) return;

  const { C, run } = SE;
  const LIST = `.${C.GameListHomeAndSearch_Container}`;
  const GIVE_UP_MS = 30000; // a startup that never settles: leave the window as it is

  const browserURL = () => {
    const manager = SE.global('MainWindowBrowserManager');
    return run(() => manager?.m_URLRequested || manager?.m_URL) || '';
  };

  const api = {
    state: 'waiting for the main window',
    destroy() {
      stop();
      delete window.__seStartOnPage;
    },
  };

  let watcher = null;
  let timer = 0;
  let back = ''; // the page to go back to, once the list is there

  function stop(state) {
    if (state) api.state = state;
    watcher?.disconnect();
    watcher = null;
    clearTimeout(timer);
    timer = 0;
  }

  function step() {
    if (!watcher) return;
    const list = document.querySelector(LIST);
    if (back) {
      // On Library Home: back to the page once the list has rendered
      if (!list) return;
      const url = back;
      stop(`back to ${url}`);
      SE.openPage(url);
      return;
    }
    if (list) {
      stop('the Library was already there');
      return;
    }
    if (!run(() => SE.mainWindow()?.LocationPathName)) return;
    if (!SE.browserShown()) {
      api.state = 'waiting for a page (the Library is showing)';
      return;
    }
    const url = browserURL();
    if (!/^https?:\/\//i.test(url)) {
      api.state = 'waiting for the page address';
      return;
    }
    back = url;
    api.state = SE.navigate('/library/home') ? 'showing the Library' : 'Steam would not show the Library';
  }

  watcher = SE.watch(step, { throttle: 100 });
  timer = setTimeout(() => stop(`gave up (${api.state})`), GIVE_UP_MS);
  step();

  window.__seStartOnPage = api;
})(window.__se);
