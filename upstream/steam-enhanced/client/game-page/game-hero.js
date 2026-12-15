/*
 * Game page: a game without hero art (Steam marks its banner NoArt and draws nothing in it): the
 * game's cover, large and blurred, in the art's place (game-hero.css), the banner as tall as with
 * art of its own. Only once the page's art hold has let go (page-reveal.js): Steam says NoArt too
 * until it has a game's images, and a late one then takes its place back. A game without a cover
 * either keeps Steam's bare banner.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { appIdOf, drop, own } = ns;
  const { C, mark, unmark } = SE;

  const HEADER = `.${C.AppDetailsOverviewPanel_Header}`;
  const BANNER = `${HEADER} .${C.TopCapsule}`;
  const HERO = 'se-gp-hero';
  const ON = 'data-se-cover-hero';

  function clear(banner) {
    drop(banner.querySelector(`:scope > .${HERO}`));
    unmark(banner, ON);
  }

  function placeGameHero() {
    for (const banner of document.querySelectorAll(BANNER)) {
      const header = banner.closest(HEADER);
      const appid = banner.classList.contains(C.NoArt) && !header.matches('[data-se-art-wait]') ? appIdOf(header) : 0;
      const box = banner.querySelector(`:scope > .${HERO}`);
      if (!appid) {
        if (box) clear(banner);
        continue;
      }
      const app = SE.run(() => SE.appStore().GetAppOverviewByAppID(appid));
      // A non-Steam game has nothing on Steam's CDN: its own art only
      const urls = SE.coverURLs(app, SE.appStore(), { steam: SE.isShortcut(app) });
      // Built again when its addresses change: a cover set on the open page (a shortcut's custom
      // art) comes under a new address, and the last box gave up on the old ones
      const key = `${appid} ${urls[0] || ''}`;
      if (box?.dataset.app === key) continue;
      clear(banner);
      if (!urls.length) continue;
      const next = own('div', HERO);
      next.dataset.app = key;
      next.setAttribute('aria-hidden', 'true');
      // No copy of it loads: the box stays, empty, so it isn't tried at every pass
      next.append(SE.art.img(urls, `${HERO}-img`, () => unmark(banner, ON)));
      banner.prepend(next);
      mark(banner, ON);
    }
  }

  Object.assign(ns, { placeGameHero });
})(window.__se);
