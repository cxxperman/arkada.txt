/*
 * The queue rows' small text, short and one quiet style (downloads-queue.css): sizes as
 * "296 MB of 121 GB" (the numbers brighter than their units), the percentage as "1%", a
 * scheduled update as "Starts Monday, 6:54 AM", a finished one as "Done yesterday, 11:47 PM";
 * the row's state word ("Next") as a chip after the game's name; "In queue" for a queued one
 * Steam says nothing of; a row with nothing downloaded yet marked (data-se-dl-zero: no bar).
 * Steam's own text stays as the source, hidden (data-se-dl-said): each pass reads it and writes
 * the theme's beside it, only when it changed.
 */
((SE) => {
  const ns = window.__seDownloadsParts;
  if (!ns) return;
  const { C, t } = SE;
  const { QUEUE, ROW, mountedNodes, parseAmount, setAttr, sizeNodes } = ns;

  const SIZES = `.${C.ProgressDetails} > div`;
  const VALUE = `.${C.Value}`;
  const PERCENT = `.${C.ActiveItemLiveRegion_Progress}`;
  // The status column's plain lines (a scheduled time, a finish time); its State block is Steam's
  const STATUS_LINE = `.${C.SectionItemStatus} > div:not([class])`;
  const DONE_SECTION = `.${C.Completed}`;
  // Steam's state word over the row's progress ("Next"), and the name it goes after
  const STATE_WORD = `.${C.SectionItemStatus} .${C.State} > span`;
  const NAME = `.${C.ActiveItemLiveRegion_Name}`;
  const DETAILS = `.${C.DetailsAndType}`;

  // "Yesterday 11:47 PM" → "yesterday, 11:47 PM" (after a word of the theme's)
  const when = (text) => text.trim()
    .replace(/^(Today|Yesterday|Tomorrow)\b/, (word) => word.toLowerCase())
    .replace(/^(.*\S)\s+(\d{1,2}:\d{2}.*)$/, '$1, $2');

  // The theme's text right after Steam's, which goes out of sight
  function ownAfter(source, className) {
    let el = source.nextElementSibling;
    if (!el?.classList.contains(className)) {
      el = document.createElement('span');
      el.className = className;
      source.after(el);
      mountedNodes.add(el);
    }
    setAttr(source, 'data-se-dl-said', '1');
    return el;
  }

  function writeSizes(said) {
    const texts = [...said.querySelectorAll(VALUE)].map((value) => value.textContent);
    if (!texts.length) return;
    const el = ownAfter(said, 'se-dl-meta');
    const key = texts.join('|');
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.replaceChildren(...sizeNodes(texts));
  }

  // Steam's line no longer says it (a % gone, a time gone): its own text back, the theme's out
  function writeText(said, className, text) {
    if (!text) {
      const el = said.nextElementSibling;
      if (el?.classList.contains(className)) {
        el.remove();
        mountedNodes.delete(el);
      }
      setAttr(said, 'data-se-dl-said', null);
      return;
    }
    const el = ownAfter(said, className);
    if (el.textContent !== text) el.textContent = text;
  }

  function writeChip(row) {
    const word = row.querySelector(STATE_WORD);
    const name = row.querySelector(NAME);
    let chip = name?.parentElement.querySelector(':scope > .se-dl-next');
    const text = word?.textContent.trim();
    if (!text || !name) {
      chip?.remove();
      return;
    }
    setAttr(word, 'data-se-dl-said', '1');
    if (!chip) {
      chip = document.createElement('span');
      chip.className = 'se-dl-next';
      name.after(chip);
      mountedNodes.add(chip);
    }
    if (chip.textContent !== text) chip.textContent = text;
  }

  // A queued row with no line of Steam's at all (no sizes, no state): "In queue", so it reads whole
  function writeQueued(row) {
    const details = row.querySelector(DETAILS);
    if (!details) return;
    let note = details.querySelector(':scope > .se-dl-queued');
    const quiet = !row.closest(DONE_SECTION) && ![...details.children].some((child) => child !== note) && !row.querySelector(STATUS_LINE);
    if (!quiet) {
      note?.remove();
      return;
    }
    if (!note) {
      note = document.createElement('span');
      note.className = 'se-dl-queued';
      note.textContent = t('In queue');
      details.append(note);
      mountedNodes.add(note);
    }
  }

  function writeRowText(page) {
    const queue = page.querySelector(QUEUE);
    if (!queue) return;
    for (const row of queue.querySelectorAll(ROW)) {
      writeChip(row);
      writeQueued(row);
    }
    for (const said of queue.querySelectorAll(SIZES)) writeSizes(said);
    for (const said of queue.querySelectorAll(PERCENT)) {
      const pct = /\d+(?:[.,]\d+)?\s*%/.exec(said.textContent)?.[0].replace(/\s+/, '');
      writeText(said, 'se-dl-pct', pct);
      // Nothing downloaded yet: no empty track and "0%"
      setAttr(said.closest(ROW), 'data-se-dl-zero', pct && parseAmount(pct.replace('%', '')) === 0 ? '1' : null);
    }
    for (const said of queue.querySelectorAll(STATUS_LINE)) {
      const text = said.textContent.trim();
      // A finished one's line: Steam's word, a colon, then the time ("Completed: Yesterday 11:47 PM")
      if (said.closest(DONE_SECTION)) {
        const at = text.indexOf(': ');
        writeText(said, 'se-dl-when', at > 0 ? t('Done {when}', { when: when(text.slice(at + 2)) }) : '');
      } else {
        writeText(said, 'se-dl-when', /\d{1,2}:\d{2}/.test(text) ? t('Starts {when}', { when: when(text) }) : '');
      }
    }
  }

  Object.assign(ns, { writeRowText });
})(window.__se);
