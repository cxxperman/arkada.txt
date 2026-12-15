/*
 * Interactive Recommender (/recommender/): what page.css can't do alone. A result row's price
 * (the build's newer widget, .Cj7J5QHbL-0-, drawn while the row is hovered) is tagged for the
 * shared price chip (web/store/shared/ui-price.css). React draws rows as the results change, so
 * every observer pass tags what's new.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const PRICES = '.htPc-GmCgHs- .Cj7J5QHbL-0-';

  web.define(async (dom) => {
    const $ = dom.scope();
    const tag = () => {
      for (const price of document.querySelectorAll(`${PRICES}:not([data-se-price])`)) dom.tagPrice(price);
    };
    tag();
    $.observe(tag);
    $.add(() => {
      for (const price of document.querySelectorAll(`${PRICES}[data-se-price]`)) dom.untagPrice(price);
    });
    return () => $.destroy();
  });
})();
