/*
 * Game page › play bar copy: Steam Families' copy row under the bar ("From your Steam library.
 * Change preferred copy", Steam's SharedLibrary row, shown when the family holds more than one
 * copy) made the bar a row taller, and its words were cut short there. They move to the info card
 * as a fact (facts.js): "Copy" over Steam's own words for whose copy it is, and a "Change" that
 * clicks Steam's own link, so its chooser and the copy Steam launches stay Steam's. Steam's row
 * stays, hidden (data-se-copy-row, play-bar.css), as the source of truth.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { CONTAINER } = ns;

  const { C, mark, unmark } = SE;

  const SHARED_ROW = `.${C.SharedLibrary}`;
  const CHOOSE = `.${C.ChooseButton}`;
  const marked = new Set();

  // The page's copy row, if the family holds more than one copy
  const copyRow = (c) => c.querySelector(SHARED_ROW);

  // Steam's words for whose copy it is: the row's text without its button's, no closing stop
  function copyWords(row) {
    let text = '';
    for (const node of row.childNodes) {
      if (node.nodeType === 1 && node.matches(CHOOSE)) continue;
      text += node.textContent;
    }
    return text.replace(/\s+/g, ' ').trim().replace(/[.。]$/u, '');
  }

  // The fact's Change pressed: Steam's own link, found then
  const changeCopy = (c) => copyRow(c)?.querySelector(CHOOSE)?.click();

  function placeCopy() {
    const rows = new Set();
    for (const row of document.querySelectorAll(SHARED_ROW)) {
      if (!row.closest(CONTAINER)) continue;
      rows.add(row);
      mark(row, 'data-se-copy-row');
    }
    // A row Steam keeps but no longer on a game page shows again
    for (const row of marked) if (!rows.has(row)) unmark(row, 'data-se-copy-row');
    marked.clear();
    for (const row of rows) marked.add(row);
  }

  Object.assign(ns, { placeCopy, copyRow, copyWords, changeCopy, CHOOSE });
})(window.__se);
