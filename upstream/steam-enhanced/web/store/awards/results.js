/*
 * The Steam Awards results pages (/steamawards/2016 ...).
 *
 * Server-rendered years (body.steamawards, .steamawards_page) get html.se-store-awards for
 * awards/results.css, plus the parts that stylesheet can't make on its own:
 *  - a "Winner" chip on each award's winning game ([data-se-award-winner-chip]);
 *  - the award's number on its card ([data-se-award-index], "01", "02" ...);
 *  - on the 2017–2018 layout, [data-se-vote] on the nominee label that is actually showing
 *    ("Your Vote"): Steam renders the label on every nominee and hides it on all but yours.
 *    Measured before the root class goes on, since the stylesheet hides every label;
 *  - [data-se-avatars] on awards whose nominees aren't games (Best Developer: studios with
 *    square logos), laid out as square tiles with the name as a caption;
 *  - sharper game art: these pages ask for small capsules, drawn several times larger on a
 *    high-DPI screen. Each game image is swapped for the app's 616x353 capsule as it nears the
 *    viewport ([data-se-hires]; the original stays if the app has none).
 * Years drawn by the React store (2022 on) only get html.se-store-awards-react once their
 * awards root has rendered; awards/results.css styles them from their hashed classes.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  web.define(async (dom) => {
    const { scope, t } = dom;
    const life = scope();
    const root = document.documentElement;

    // The page's layout can only be told apart once the document is parsed.
    await dom.ready();

    const page = document.querySelector('.steamawards_page');
    if (!page) {
      const REACT_ROOT = '.P0s12fkKEIs-';
      const REACT_CLASS = 'se-store-awards-react';
      const found = () => {
        if (!document.querySelector(REACT_ROOT)) return false;
        root.classList.add(REACT_CLASS);
        return true;
      };
      if (!found()) {
        const watch = scope();
        watch.observe(() => found() && watch.destroy());
        watch.timeout(() => watch.destroy(), 20000);
        life.add(() => watch.destroy());
      }
      return () => {
        life.destroy();
        root.classList.remove(REACT_CLASS);
      };
    }

    const ROOT_CLASS = 'se-store-awards';

    const shown = (node) =>
      node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && node.getBoundingClientRect().width > 0;
    // Awards whose nominees aren't store apps (studios, publishers): their links don't go to /app/.
    const avatarAwards = [...page.querySelectorAll('.vote_category_ctn')].filter((award) => {
      const links = [...award.querySelectorAll('.category_nominations_ctn .nomination_app_link, .category_winner_ctn > a')];
      return links.length > 0 && links.every((link) => !/\/app\/\d+/.test(link.href));
    });
    const votes = [...page.querySelectorAll('.vote_category_ctn .category_nominations_ctn > div.category_nomination > div')].filter((label) => {
      if (avatarAwards.some((award) => award.contains(label))) return false;
      const text = label.querySelector('span') ?? label;
      return text.textContent.trim() !== '' && shown(text);
    });
    for (const award of avatarAwards) life.mark(award, 'data-se-avatars');
    for (const label of votes) life.mark(label, 'data-se-vote');
    root.classList.add(ROOT_CLASS);
    life.add(() => root.classList.remove(ROOT_CLASS));

    [...page.querySelectorAll('.results_list .vote_result_ctn')].forEach((card, index) => {
      life.mark(card, 'data-se-award-index', String(index + 1).padStart(2, '0'));
      const winner = card.querySelector('.results_carousel .winner');
      if (winner && !winner.querySelector('[data-se-award-winner-chip]')) {
        winner.append(life.owned(dom.el('span', { 'data-se-award-winner-chip': true, 'aria-hidden': 'true', text: t('Winner') })));
      }
    });

    /* ---------- Sharper art, loaded as it nears the viewport ---------- */

    const APP_ART = [
      '.category_nominations_ctn img.category_nomination',
      '.category_winner_ctn > a > img:not(.category_winner_trophy)',
      '.results_carousel :is(.winner, .runnerup) img',
    ].join(', ');
    const appId = (img) =>
      /\/app\/(\d+)/.exec(img.closest('a')?.href ?? '')?.[1] ?? /\/apps\/(\d+)\//.exec(img.currentSrc || img.src)?.[1];

    // The game's main capsule, its current file (dom.artURLs)
    const sharpen = async (img) => {
      const appid = appId(img);
      const sharp = appid && (await dom.artURLs(appid, 'capsule'))[0];
      if (!life.alive || !sharp || img.getAttribute('src') === sharp) return;
      const probe = new Image();
      probe.onload = () => {
        if (!life.alive || !probe.naturalWidth) return;
        const original = img.getAttribute('src');
        img.setAttribute('data-se-hires', '');
        img.src = sharp;
        life.add(() => {
          img.src = original;
          img.removeAttribute('data-se-hires');
        });
      };
      probe.src = sharp;
    };
    const near = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        near.unobserve(entry.target);
        sharpen(entry.target);
      }
    }, { rootMargin: '600px 0px' });
    page.querySelectorAll(APP_ART).forEach((img) => near.observe(img));
    life.add(() => near.disconnect());

    return () => life.destroy();
  });
})();
