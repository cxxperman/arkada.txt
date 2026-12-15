/*
 * Game page: system requirements as one table (app/about.css .se-sysreq): Minimum and Recommended
 * side by side, a row per requirement (OS, Processor, Memory…), each value against the other.
 * Read from each OS tab's .game_area_sys_req (Steam's, game.css): its two lists
 * (.game_area_sys_req_leftCol / _rightCol, or _full alone), each a ul headed by a <strong>
 * ("Minimum:") over li rows of a <strong> label ("OS:") and its value; a row with no label
 * ("Requires a 64-bit processor…") stays a line across the table. Steam's lists are hidden
 * ([data-se-sysreq]) while the table stands for them; the words are all Steam's.
 * The description's banners: Steam writes each picture at its own width, all one size in its 780px
 * column but not in the card's wider one, so those made for the whole column are marked to fill it.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const BLOCK = '.game_description_column .game_area_sys_req';
  const MARK = 'data-se-sysreq';
  const BANNER = 'data-se-banner';
  const BANNER_MIN = 600; // px: Steam's column was 616, then 780; an icon or a small picture keeps its size

  web.define(async (dom) => {
    const { el, squash } = dom;
    await dom.ready();

    const $ = dom.scope();
    const text = (node) => squash(node?.textContent);
    const bare = (words) => words.replace(/[:：]\s*$/, '');
    const tables = new Map(); // block → its table

    /** A list as { title, rows: [{ label, value }], notes: [text] }. */
    const readList = (col) => {
      const list = col.querySelector('ul');
      if (!list) return null;
      const title = bare(text(list.querySelector(':scope > strong')));
      const rows = [];
      const notes = [];
      for (const item of list.querySelectorAll('li')) {
        const strong = item.querySelector(':scope > strong');
        const label = bare(text(strong));
        const value = squash(text(item).slice(text(strong).length));
        if (label && value) rows.push({ label, value });
        else if (text(item)) notes.push(text(item));
      }
      return { title, rows, notes };
    };

    const build = (block) => {
      const cols = [...block.querySelectorAll(':scope > .game_area_sys_req_leftCol, :scope > .game_area_sys_req_rightCol, :scope > .game_area_sys_req_full')]
        .map(readList)
        .filter((list) => list && list.rows.length);
      if (!cols.length) return null;
      const labels = [...new Set(cols.flatMap((list) => list.rows.map((row) => row.label)))];
      const notes = [...new Set(cols.flatMap((list) => list.notes))];
      const table = el('div', { class: 'se-sysreq', role: 'table' }, [
        el('span', { class: 'se-sysreq__corner', role: 'columnheader' }),
        ...cols.map((list, i) => el('span', { class: 'se-sysreq__head', role: 'columnheader', 'data-se-rec': i > 0 ? '' : null, text: list.title })),
        ...notes.map((note) => el('span', { class: 'se-sysreq__note', text: note })),
        ...labels.flatMap((label) => [
          el('span', { class: 'se-sysreq__label', role: 'rowheader', text: label }),
          ...cols.map((list) => {
            const value = list.rows.find((row) => row.label === label)?.value;
            return value ? el('span', { role: 'cell', text: value }) : el('span', { class: 'se-sysreq__none', role: 'cell', text: '—' });
          }),
        ]),
      ]);
      table.style.setProperty('--se-sysreq-cols', String(cols.length));
      return table;
    };

    const pass = () => {
      for (const picture of document.querySelectorAll(`.game_description_column .game_area_description .bb_img_ctn:not([${BANNER}]) .bb_img[width]`)) {
        if (Number(picture.getAttribute('width')) >= BANNER_MIN) picture.closest('.bb_img_ctn').setAttribute(BANNER, '');
      }
      for (const block of document.querySelectorAll(BLOCK)) {
        const known = tables.get(block);
        if (known?.isConnected) continue;
        const table = build(block);
        if (!table) continue;
        block.append(table);
        block.setAttribute(MARK, '');
        tables.set(block, table);
      }
    };

    pass();
    $.observe(pass, { filter: (record) => !!record.target.closest?.('.game_description_column') && !record.target.closest('.se-sysreq') });
    $.add(() => {
      for (const [block, table] of tables) {
        table.remove();
        block.removeAttribute(MARK);
      }
      tables.clear();
      for (const box of document.querySelectorAll(`.game_description_column [${BANNER}]`)) box.removeAttribute(BANNER);
    });

    return () => $.destroy();
  });
})();
