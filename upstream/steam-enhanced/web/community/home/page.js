/*
 * Community home (/): what home/page.css can't do alone.
 *
 *   - Searches: Find hubs and Find people in the shared search field, Steam's image button its
 *     magnifier.
 *   - Steam's prompt ("Search for products") is the field's value: its own focus and blur handlers
 *     clear it and put it back. While the field holds it, it's marked [data-se-prompt], so the
 *     prompt reads as a placeholder.
 *
 * The feed, tabs and masonry are hub/page.js's (the home matches the hub page too).
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const FIELDS = '#appHubsSearchText, #SearchPlayers';

  web.define(async (dom) => {
    const $ = dom.scope();
    await dom.ready(); // both fields: the parser may have reached only the first
    const fields = [...document.querySelectorAll(FIELDS)];

    const prompt = (input) => {
      if (input.value === input.defaultValue) dom.mark(input, 'data-se-prompt');
      else dom.unmark(input, 'data-se-prompt');
    };

    for (const input of fields) {
      $.search(input, input.form, input.form?.querySelector('input[type="image"]'));
      prompt(input);
    }

    // focusin and focusout come after the field's own focus and blur, so Steam's handlers have run
    const sync = (event) => {
      if (fields.includes(event.target)) prompt(event.target);
    };
    for (const type of ['focusin', 'focusout', 'input']) $.listen(document, type, sync);
    $.add(() => {
      for (const input of fields) dom.unmark(input, 'data-se-prompt');
    });

    return () => $.destroy();
  });
})();
