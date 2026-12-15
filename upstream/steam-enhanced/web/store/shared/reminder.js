/*
 * Steam's "Set a reminder" menu (shared/reminder.css styles it): its pop-up on <body> starts with
 * a copy of the button, meant to cover the page's button exactly. That copy is what a click
 * closes the menu on, as Steam's full-window layer lies over the page's own button. Steam places
 * the pop-up from its stock button size, so with the theme's button the copy lands off the real
 * one: the pop-up is moved by the difference (--se-reminder-x / -y, read by reminder.css),
 * measured from where the copy is now, so it settles in one pass. The real button is the open
 * one ([aria-expanded="true"]) outside the pop-up.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const MENU = '._8D33ZtA7ymg-';
  const BUTTON = '.RemindMeWidget';
  const X = '--se-reminder-x';
  const Y = '--se-reminder-y';

  web.define(async (dom) => {
    await dom.ready();
    const $ = dom.scope();

    const align = () => {
      const menu = [...document.querySelectorAll(MENU)].find((node) => node.querySelector(BUTTON));
      if (!menu) return;
      const anchor = [...document.querySelectorAll(`${BUTTON}[aria-expanded="true"]`)].find((node) => !menu.contains(node));
      if (!anchor) return;
      const target = anchor.getBoundingClientRect();
      const current = menu.querySelector(BUTTON).getBoundingClientRect();
      if (!target.width || !current.width) return;
      const dx = target.left + target.width / 2 - (current.left + current.width / 2);
      const dy = target.top - current.top;
      const x = parseFloat(menu.style.getPropertyValue(X)) || 0;
      const y = parseFloat(menu.style.getPropertyValue(Y)) || 0;
      if (Math.abs(dx) > 0.5) dom.setVar(menu, X, `${Math.round(x + dx)}px`);
      if (Math.abs(dy) > 0.5) dom.setVar(menu, Y, `${Math.round(y + dy)}px`);
    };
    $.add(() => {
      for (const menu of document.querySelectorAll(MENU)) {
        menu.style.removeProperty(X);
        menu.style.removeProperty(Y);
      }
    });

    // Steam appends the pop-up to <body>, then opens it with classes ("visible ready") and may
    // restyle it as it settles: only those records matter, not the page's own changes.
    $.observe(align, {
      attributes: ['class', 'style'],
      filter: (record) => (record.type === 'attributes' ? !!record.target.matches?.(MENU) : record.target === document.body),
    });
    const alignSoon = dom.perFrame(align);
    $.listen(window, 'resize', alignSoon);
    $.add(alignSoon.cancel); // a resize's frame left over would put the menu's place back after destroy
    align();

    return () => $.destroy();
  });
})();
