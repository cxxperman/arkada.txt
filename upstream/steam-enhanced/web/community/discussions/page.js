/*
 * Discussions:
 *   - Label chips: Steam writes topic labels as "PINNED:" / "MOVED:"; the trailing colon is
 *     dropped so they read as chips. Restored on destroy.
 *   - OP chip: an "OP" chip on the topic starter's replies. The starter is the opening post's
 *     author link (.forum_op .forum_op_author); each reply whose author link points to the same
 *     profile gets [data-se-op], which shared/ui.css draws as the chip.
 *
 *   - Paging: page bars marked top or bottom; the page size moves into the bottom one, the top
 *     one's "..." is wrapped (.se-page-gap) for page.css to hide.
 *   - Search: the side column's field takes the shared search field look.
 *
 * Topics and replies page in place, so new ones are handled as they arrive.
 *
 * Classes are Steam's (SteamTracking: steamcommunity.com/public/css/skin_1/forums.css).
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const profileKey = (href) => {
    if (!href) return ''; // a link without an address: no profile, not this page's
    try {
      return new URL(href, location.href).pathname.replace(/\/+$/, '').toLowerCase();
    } catch {
      return '';
    }
  };

  web.define((dom) => {
    const $ = dom.scope();

    const tag = () => {
      const op = document.querySelector('.forum_op .forum_op_author[href], .forum_op a.forum_op_author');
      const key = op ? profileKey(op.getAttribute('href')) : '';
      if (!key) return;
      for (const comment of document.querySelectorAll('.forumtopic_comments .commentthread_comment, .commentthread_comments .commentthread_comment')) {
        const link = comment.querySelector('.commentthread_author_link[href]');
        const mine = Boolean(link) && profileKey(link.getAttribute('href')) === key;
        if (mine) dom.mark(comment, 'data-se-op');
        else dom.unmark(comment, 'data-se-op');
      }
    };

    $.add(() => {
      for (const comment of document.querySelectorAll('[data-se-op]')) comment.removeAttribute('data-se-op');
    });

    const labels = new Map(); // label -> original text

    const tidyLabels = () => {
      for (const label of document.querySelectorAll('.forum_topic_label')) {
        if (labels.has(label)) continue;
        const text = label.textContent;
        const tidy = text.replace(/\s*:\s*$/, '');
        if (tidy === text || label.childElementCount) continue;
        labels.set(label, text);
        label.textContent = tidy;
      }
    };

    $.add(() => {
      for (const [label, text] of labels) if (label.isConnected) label.textContent = text;
      labels.clear();
    });

    // The side column's search: the shared search field, Steam's image button its magnifier
    const tagSearch = () => {
      const input = document.querySelector('.discussionSearchText');
      const box = input?.closest('.discussionSearchTextContainer');
      if (box) $.search(input, box, box.querySelector('.discussionSearchTextSubmitImg'));
    };

    // A topic's hover tooltip and its tooltip frames, marked: page.css keys their insides by it (a
    // :has(.topic_hover_text) over them restyled the page for every node inserted)
    const TIP = '.forum_topic_tooltip, .community_tooltip, [id^="tooltip-"]';
    const tips = new Set();
    const tagTips = () => {
      for (const tip of tips) if (!tip.isConnected) tips.delete(tip);
      for (const text of document.querySelectorAll('.topic_hover_text')) {
        for (let tip = text.closest(TIP); tip; tip = tip.parentElement?.closest(TIP)) {
          if (tips.has(tip)) continue;
          dom.mark(tip, 'data-se-topic-tip');
          tips.add(tip);
        }
      }
    };
    $.add(() => {
      for (const tip of tips) dom.unmark(tip, 'data-se-topic-tip');
      tips.clear();
    });

    // The page bars, a forum list's and a topic's, marked top or bottom (page.css draws the top one
    // as a stepper); the page size ("Per page: 15 30 50") into the bottom one, at its end. A list's
    // bars carry Steam's header / footer classes, a topic's only their ids (…_pagectn, …_fpagectn)
    const SIZES = ':scope > .forum_pagesize_options, :scope > .commentthread_pagination_ctn > .forum_pagesize_options';
    const tagPaging = () => {
      for (const bar of document.querySelectorAll('.forum_paging')) {
        if (bar.hasAttribute('data-se-paging')) continue;
        const top = bar.classList.contains('forum_paging_header') || bar.id.endsWith('_pagectn');
        const bottom = bar.classList.contains('forum_paging_footer') || bar.id.endsWith('_fpagectn');
        if (!top && !bottom) continue;
        $.mark(bar, 'data-se-paging', top ? 'top' : 'bottom');
        const sizes = bottom && bar.parentElement?.querySelector(SIZES);
        if (sizes) $.move(sizes, bar);
      }
      // The top bar's "..." between Steam's page links is bare text, which kept a gap in the
      // stepper even at no font size: wrapped (.se-page-gap, as the hub's Guides tab does) so
      // page.css can hide it. Steam rewrites the links on every page, so each pass looks again
      for (const links of document.querySelectorAll('.forum_paging[data-se-paging="top"] .commentthread_pagelinks')) {
        for (const node of [...links.childNodes]) {
          if (node.nodeType !== Node.TEXT_NODE || !dom.squash(node.data)) continue;
          const span = dom.el('span', { class: 'se-page-gap', text: dom.squash(node.data) });
          node.replaceWith(span);
          $.add(() => span.replaceWith(node));
        }
      }
    };

    const scan = () => {
      tag();
      tidyLabels();
      tagPaging();
      tagSearch();
      tagTips();
    };

    $.observe(scan);
    scan();

    return () => $.destroy();
  });
})();
