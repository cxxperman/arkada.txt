/*
 * Window backdrop on a Store or Community page in Steam's main window (Appearance › Window
 * backdrop, Game art): Steam's browser view can't be see-through, so the page draws the client's
 * backdrop behind itself (web/shared/backdrop.css).
 *
 * The page names its game to the client (SteamEnhanced.BackdropFor: its appid, 0 for none, and its
 * current hero and header, dom.artURLs) as it loads and on every navigation; the client answers
 * with the picture it shows, blurred and dimmed already (SteamEnhanced.Backdrop: a small JPEG, or
 * appid 0 while the setting is off), through core/core.js (the se-client-message event), and
 * again whenever the game or the setting changes (client/game-page/backdrop.js).
 * [data-se-backdrop] on <html> while a picture shows. A page in any other view never hears back.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const ASK = 'SteamEnhanced.BackdropFor';
  const ANSWER = 'SteamEnhanced.Backdrop';
  const ON = 'data-se-backdrop';
  // A game's own page: the Store's and the age check's, its Community hub, a review of it
  const GAME = /^\/(?:agecheck\/)?app\/(\d+)|\/recommended\/(\d+)/;
  const IMAGE = /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i;
  const LEAVE_MS = 600; // a fade out's end at the latest: its transitionend unheard (a hidden page draws none)

  web.define(async (dom) => {
    const view = window.SteamClient?.BrowserView;
    if (typeof view?.PostMessageToParent !== 'function') return () => {};
    await dom.ready();
    const $ = dom.scope();
    const root = document.documentElement;
    let layer = null;
    let asked = '';
    let leaving = null; // while the layer fades out: cancels the fade

    const ask = async () => {
      const match = GAME.exec(location.pathname);
      const appid = Number(match?.[1] || match?.[2]) || 0;
      if (String(appid) === asked) return;
      asked = String(appid);
      const urls = appid ? [...(await dom.artURLs(appid, 'hero')), ...(await dom.artURLs(appid, 'header'))] : [];
      if (!$.alive || asked !== String(appid)) return;
      try {
        view.PostMessageToParent(ASK, JSON.stringify({ appid, urls }));
      } catch { /* Steam's window API refused (view closing): the page stays as it is */ }
    };

    // Two images take turns, so a new game fades over the last
    const show = (image) => {
      if (!layer?.isConnected) {
        layer = dom.el('div', { class: 'se-web-backdrop', 'aria-hidden': 'true' }, [dom.el('img', { alt: '' }), dom.el('img', { alt: '' })]);
        document.body.prepend(layer);
      }
      const last = layer.querySelector('[data-on]');
      const next = [...layer.children].find((img) => img !== last);
      next.onload = () => {
        if (!$.alive) return;
        leaving?.();
        last?.removeAttribute('data-on');
        next.setAttribute('data-on', '');
        dom.mark(root, ON);
      };
      next.src = image;
    };

    const drop = () => {
      leaving?.();
      dom.unmark(root, ON);
      layer?.remove();
      layer = null;
    };

    // The layer fades out over the grounds still let through, then they take their colour back
    const hide = () => {
      if (leaving) return;
      if (!layer?.isConnected || !root.hasAttribute(ON)) {
        drop();
        return;
      }
      const fading = layer;
      const onEnd = (event) => {
        if (event.target === fading && event.propertyName === 'opacity') drop();
      };
      const timer = setTimeout(drop, LEAVE_MS);
      fading.addEventListener('transitionend', onEnd);
      dom.mark(fading, 'data-leaving');
      leaving = () => {
        clearTimeout(timer);
        fading.removeEventListener('transitionend', onEnd);
        dom.unmark(fading, 'data-leaving');
        leaving = null;
      };
    };

    $.listen(window, 'se-client-message', (event) => {
      if (event.detail?.message !== ANSWER) return;
      let answer = null;
      try {
        answer = JSON.parse(event.detail.args);
      } catch { /* not the client's JSON: nothing to show */ }
      if (answer?.appid && IMAGE.test(answer.image || '')) show(answer.image);
      else hide();
    });
    // The Store's own navigations keep the page (React Router): its game may change
    if (window.navigation) $.listen(window.navigation, 'currententrychange', ask);
    $.listen(window, 'popstate', ask);
    ask();

    return () => {
      $.destroy();
      drop();
    };
  });
})();
