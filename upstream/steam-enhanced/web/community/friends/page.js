/*
 * Friends (/id/<name>/friends, /groups, /following): the part CSS can't do alone.
 * friends/page.css styles the page.
 *
 *   - Search: each tab's search box is the shared search field (web/shared/search-field.css).
 *     Steam loads a tab's content in place, so each new box is tagged as it arrives.
 *   - Nav: the left column marked as a nav (data-se-nav), so its rows keep their own hover
 *     (web/shared/base.css brightens every other text link).
 *   - Header: the profile's background as a cover, read from its page once per session.
 *   - Groups: each state (Online, Offline…) and its friends wrapped as one card.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const FIELDS = '.friends_search_text_box, .groups_search_text_box';
  const ART_VAR = '--se-friends-art';
  const cssUrl = (value) => value?.match(/url\((['"]?)(.*?)\1\)/)?.[2] || null;

  web.define(async (dom) => {
    const $ = dom.scope();
    const { el, setVar } = dom;
    await dom.ready();

    const cover = el('div', { class: 'se-friends-cover', 'aria-hidden': 'true' });
    let dead = false;
    $.add(() => {
      dead = true;
      cover.remove();
    });

    const resumeVideo = () => {
      const video = cover.querySelector('video');
      if (video?.paused) video.play?.().catch(() => {});
    };

    const onVisibility = () => {
      if (!dead && !document.hidden) resumeVideo();
    };
    document.addEventListener('visibilitychange', onVisibility);
    $.add(() => document.removeEventListener('visibilitychange', onVisibility));

    const applyBg = (bg) => {
      if (dead || !bg) return;
      if (bg.art) setVar(cover, ART_VAR, dom.cssURL(bg.art));
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (bg.video && !still && !cover.querySelector('video')) {
        const video = el('video', { src: bg.video, autoplay: '', loop: '', muted: '', playsinline: '' });
        video.muted = true;
        video.loop = true;
        video.autoplay = true;
        video.playsInline = true;
        if (bg.art) video.poster = bg.art;
        video.addEventListener('ended', () => {
          if (dead) return;
          video.currentTime = 0;
          video.play?.().catch(() => {});
        });
        cover.append(video);
        video.play?.().catch(() => {});
      }
    };

    const loadBg = async () => {
      const base = location.pathname.match(/^(\/(?:id|profiles)\/[^/]+)/i)?.[1];
      if (!base) return;
      const cacheKey = `se-friends-bg:${base.toLowerCase()}`;
      try {
        const cached = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
        if (cached && (cached.art || cached.video)) {
          applyBg(cached);
          return;
        }
      } catch { /* storage refused or unreadable: ask the page */ }
      try {
        const res = await fetch(`${base}/`, { credentials: 'same-origin' });
        if (!res.ok || dead) return;
        const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
        const page = doc.querySelector('div.profile_page');
        const vid = page?.querySelector('.profile_animated_background video');
        const video = vid?.getAttribute('src') || vid?.querySelector('source[src]')?.getAttribute('src') || '';
        const art = vid?.getAttribute('poster') || cssUrl(page?.style.backgroundImage) || '';
        if (art || video) {
          const bg = { art, video };
          try { sessionStorage.setItem(cacheKey, JSON.stringify(bg)); } catch { /* storage refused: asked again next time */ }
          applyBg(bg);
        }
      } catch { /* keep fallback gradient */ }
    };

    const movedBars = [];
    const wrappedBars = [];
    $.add(() => {
      for (const { bar, anchor } of movedBars.splice(0)) {
        if (bar.isConnected && anchor.isConnected) anchor.after(bar);
      }
      for (const bar of wrappedBars.splice(0)) {
        if (!bar.isConnected) continue;
        while (bar.firstChild) bar.before(bar.firstChild);
        bar.remove();
      }
    });

    const scan = () => {
      const header = document.querySelector('.friends_header_bg');
      if (header && cover.parentElement !== header) {
        header.prepend(cover);
        resumeVideo();
      }
      for (const input of document.querySelectorAll(FIELDS)) {
        let bar = input.closest('.searchBarContainer');
        if (!bar) {
          bar = el('div', { class: 'searchBarContainer' });
          input.before(bar);
          bar.append(input);
          wrappedBars.push(bar);
        }
        $.search(input, bar);
        if (!bar.closest('.title_bar')) {
          const titleBar = bar.parentElement?.querySelector(':scope > .title_bar');
          if (titleBar) {
            titleBar.append(bar);
            movedBars.push({ bar, anchor: titleBar });
          }
        }
      }
      const nav = document.querySelector('.friends_nav');
      if (nav && !nav.hasAttribute('data-se-nav')) $.mark(nav, 'data-se-nav', 'friends'); // once: each mark keeps an undo
    };
    scan();
    loadBg();
    // Only a change inside the friends area can bring a new box
    $.observe(scan, { filter: (record) => !!record.target.closest?.('.friends_container') });

    return () => $.destroy();
  });
})();
