/*
 * Your Personal Calendar (/personalcalendar): what page.css can't do alone. React draws the page
 * after it loads and again when a filter changes, so every observer pass repeats both (each
 * writes only on change):
 *
 *   - the filter bar's tag field becomes the shared search field (web/shared/search-field.css);
 *   - each Upcoming date ("December 8", Steam's words) is read as the day it names and marked with
 *     its month, day and weekday (data-se-cal-month, -day, -weekday), which its date tile draws as
 *     "Tue · December" over a large day;
 *   - a day with one game draws its portrait hero capsule, which the tiles' landscape shape cut to
 *     a strip: it shows the game's main capsule instead (616×353, the tiles' shape), Steam's own
 *     address kept in data-se-cal-src and put back on teardown.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  // The tag field's <input> (Steam's newer text field, BaGSzaWJ.css's filter bar .mNU4nhHun4w-)
  const TAG_FIELD = '.mNU4nhHun4w- .uAYuL5yu4SA- input.TIKXN-ViOCk-';
  // Upcoming's day cells' dates (.Q8hjz6kcb8w-: the Upcoming section; .TUgCewSfXl0-: a date)
  const DATES = '.Q8hjz6kcb8w- .TUgCewSfXl0-';
  const DATE_PARTS = ['month', 'day', 'weekday'];
  // A single game's portrait art in an Upcoming day
  const HERO_ART = '.Q8hjz6kcb8w- .HeroCapsuleImageContainer img';

  web.define(async (dom) => {
    const $ = dom.scope();

    /*
     * Steam's printed dates → their parts, every day from a week ago to a year on: the browser prints
     * them in Steam's language, or in its own ("8 December" for British English). Read back from the
     * text, no language's order or joining words matter ("8 de diciembre", "12月8日").
     */
    const printed = new Map();
    for (const locale of new Set([window.__seI18n.locale, navigator.language])) {
      const whole = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric' });
      const month = new Intl.DateTimeFormat(locale, { month: 'long' });
      const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });
      const day = new Date();
      day.setHours(12, 0, 0, 0);
      day.setDate(day.getDate() - 7);
      for (let i = 0; i < 365; i++, day.setDate(day.getDate() + 1)) {
        const text = whole.format(day);
        if (printed.has(text)) continue;
        const number = whole.formatToParts(day).find((part) => part.type === 'day').value;
        printed.set(text, { month: month.format(day), day: number, weekday: weekday.format(day) });
      }
    }

    // A date not printed that way keeps Steam's own text (page.css)
    const markDates = () => {
      for (const date of document.querySelectorAll(DATES)) {
        const parts = printed.get(date.textContent.trim());
        for (const name of DATE_PARTS) {
          if (parts) dom.mark(date, `data-se-cal-${name}`, parts[name]);
          else dom.unmark(date, `data-se-cal-${name}`);
        }
      }
    };

    const capsules = new Map(); // appid -> promise of its main capsule's address (null: none loads)
    const landscapeArt = () => {
      for (const img of document.querySelectorAll(HERO_ART)) {
        const appid = img.closest('a')?.href.match(/\/app\/(\d+)/)?.[1];
        if (!appid) continue;
        if (!capsules.has(appid)) capsules.set(appid, dom.firstLoaded(dom.artURLs(appid, 'capsule')));
        capsules.get(appid).then((url) => {
          if (!url || !img.isConnected || img.src === url) return;
          if (!img.hasAttribute('data-se-cal-src')) dom.mark(img, 'data-se-cal-src', img.getAttribute('src') || '');
          img.removeAttribute('srcset');
          img.src = url;
        });
      }
    };

    const pass = () => {
      $.search(document.querySelector(TAG_FIELD));
      markDates();
      landscapeArt();
    };
    pass();
    $.observe(pass);
    // The marks live only on the Upcoming section's dates, so they're cleared from there
    $.add(() => {
      for (const date of document.querySelectorAll(DATES)) {
        for (const name of DATE_PARTS) dom.unmark(date, `data-se-cal-${name}`);
      }
      for (const img of document.querySelectorAll(`${HERO_ART}[data-se-cal-src]`)) {
        img.src = img.getAttribute('data-se-cal-src');
        dom.unmark(img, 'data-se-cal-src');
      }
    });
    return () => $.destroy();
  });
})();
