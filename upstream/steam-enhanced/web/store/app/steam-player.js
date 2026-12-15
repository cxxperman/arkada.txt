/*
 * Game page (/app/<id>/...): Steam's media player, kept rendered but off the layout
 * (app/steam-player.css) for the fullscreen view the summary strip's trailer tiles open
 * (app/trailers.js). The strip shows the screenshots and trailers; the player's column's parent
 * ([data-se-player-host]) takes no room. The player is paused whenever its fullscreen view is
 * closed, so the off-page player never plays on.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const ROOT_FLAG = 'se-app-player-on';
  const HOST = 'data-se-player-host';

  web.define(async (dom) => {
    const { ready, scope, mark, unmark } = dom;
    await ready();

    const life = scope();
    const media = document.querySelector('.page_top_area .game_media_and_summary_ctn');
    const player = media?.querySelector('.highlight_ctn')?.closest('.leftcol') ?? media?.querySelector('.leftcol');
    const host = player?.parentElement;
    if (!host) return () => life.destroy();

    mark(host, HOST);
    document.documentElement.classList.add(ROOT_FLAG);

    const pauseAll = () => player.querySelectorAll('video').forEach((video) => video.pause());
    const popover = player.querySelector('[popover]');
    if (popover) {
      life.listen(popover, 'toggle', (event) => {
        if (event.newState === 'closed') pauseAll();
      });
    }
    // Steam autoplays the first trailer once it loads; stop it while no fullscreen view is up
    // (Steam's own: its [popover] open, or the browser's fullscreen on one of its parts).
    const viewing = () => Boolean(popover?.matches(':popover-open') || (document.fullscreenElement && player.contains(document.fullscreenElement)));
    life.listen(player, 'play', () => {
      if (!viewing()) pauseAll();
    }, true);
    life.listen(document, 'fullscreenchange', () => {
      if (!viewing()) pauseAll();
    });
    pauseAll();

    return () => {
      life.destroy();
      unmark(host, HOST);
      document.documentElement.classList.remove(ROOT_FLAG);
    };
  });
})();
