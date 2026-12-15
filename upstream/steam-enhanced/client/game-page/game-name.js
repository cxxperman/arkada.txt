/*
 * Game page: the name of a game without a logo. Steam draws it as one line of SVG text, smaller the
 * longer it is, which can't wrap; the theme's own text stands in before it, one style for every
 * game (game-name.css, which hides Steam's beside it).
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { own } = ns;

  const TITLE = `svg.${SE.C.SVGTitle}`;
  const NAME = 'se-gp-name';

  function placeGameName() {
    // Steam's title gone (the next game has a logo): the name with it
    for (const name of document.querySelectorAll(`.${NAME}`)) {
      if (!name.nextElementSibling?.matches(TITLE)) name.remove();
    }
    for (const title of document.querySelectorAll(TITLE)) {
      const text = title.querySelector('text')?.textContent.trim();
      let name = title.previousElementSibling;
      if (!name?.classList.contains(NAME)) name = null;
      if (!text) {
        name?.remove();
        continue;
      }
      if (!name) {
        name = own('div', NAME);
        title.before(name);
      }
      if (name.textContent !== text) name.textContent = text;
    }
  }

  Object.assign(ns, { placeGameName });
})(window.__se);
