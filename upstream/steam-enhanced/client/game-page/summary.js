/*
 * Game page › the Post-Game Summary as feed entries: Steam's summary (a carousel of its items, a
 * date heading each day's first, separators between kinds and days) laid out like the feed under
 * it, one entry a day, newest first: your picture, a line saying what you did ("You unlocked 2
 * achievements and took 3 screenshots") and the day, then the day's items by kind (recording and
 * clips, achievements, screenshots, trading cards), each kind under a small label, four across.
 * Steam's items stay where it put them (React keeps its carousel); CSS grid order files them
 * (spotlights.css), each marked with its kind (data-se-pgs-kind) and given its place (inline
 * order); the theme adds a heading per day and a label per kind. Steam's close button stays, over
 * the first day's right end.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { frState, listed, own } = ns;
  const { C, mark, run, t, unmark } = SE;

  const SUMMARY = `.${C.GamePlaySummaryContainer}`;
  const ITEM = `.${C.SummaryContainer}`;
  const DAY_HEAD = `.${C.EventHeaderBlock}`;
  const HEAD = 'se-pgs-head';
  const SUB = 'se-pgs-sub';
  // Kinds in the order a day shows them; each item's kind told by Steam's own part in it
  const KINDS = [
    { kind: 'clips', label: t('Recording and clips'), find: `.${C.PostGameSummaryClip}, .${C.PostGameSummaryHighlightGroup}` },
    { kind: 'achievements', label: t('Achievements'), find: `.${C.SummaryAchievementStack}, .${C.SummaryAchievement}` },
    { kind: 'screenshots', label: t('Screenshots'), find: `.${C.SummaryScreenshot}` },
    { kind: 'cards', label: t('Trading cards'), find: `.${C.SummaryTradingCard}` },
  ];
  // A day's places: its heading, then each kind's label and items (CSS order, whole numbers)
  const DAY_STEP = 100;
  const KIND_STEP = 10;
  const filed = new WeakMap(); // scroller → the key it was filed for
  const ordered = new Set(); // Steam's items given an order

  // What a day held, as the feed says what a friend did; after "You" (the [you] keys: a verb
  // agreeing with it, where Home's friend activity has the same English for a friend)
  const said = (day) => {
    const n = day.counts;
    return listed(
      [
        n.achievements && t.n(n.achievements, 'unlocked {n} achievement [you]', 'unlocked {n} achievements [you]'),
        n.screenshots && t.n(n.screenshots, 'took {n} screenshot [you]', 'took {n} screenshots [you]'),
        n.clips && t.n(n.clips, 'saved {n} clip [you]', 'saved {n} clips [you]'),
        n.recording && t('recorded gameplay [you]'),
        n.cards && t.n(n.cards, 'got {n} trading card [you]', 'got {n} trading cards [you]'),
      ].filter(Boolean),
    ) || t('played [you]');
  };

  function readDays(items) {
    const days = [];
    let day = null;
    for (const item of items) {
      const name = item.querySelector(DAY_HEAD)?.textContent.trim();
      if (name || !day) {
        day = { name: name || '', items: [], counts: {} };
        days.push(day);
      }
      const k = KINDS.findIndex(({ find }) => item.querySelector(find));
      const kind = KINDS[k < 0 ? 0 : k].kind;
      day.items.push({ item, kind });
      // Not drawn yet (the recording waits for its preview): placed with the clips, counted once it is
      if (k < 0) continue;
      const n = day.counts;
      if (kind === 'achievements') n.achievements = (n.achievements || 0) + Math.max(1, item.querySelectorAll(`.${C.SummaryAchievement}`).length);
      else if (kind === 'clips' && item.querySelector(`.${C.PostGameSummaryHighlightGroup}`)) n.recording = 1;
      else n[kind] = (n[kind] || 0) + 1;
    }
    return days;
  }

  function headOf(day, first) {
    const head = own('div', HEAD);
    const me = ns.myPersona?.();
    const pic = document.createElement('img');
    pic.className = 'se-pgs-av';
    pic.alt = '';
    const src = run(() => me.avatar_url_medium);
    if (src) pic.src = src;
    if (me) mark(pic, 'data-se-fr-state', frState(me));
    const line = document.createElement('span');
    line.className = 'se-pgs-line';
    line.innerHTML = `<b>${SE.esc(t('You'))}</b> ${SE.esc(said(day))}`;
    const when = document.createElement('span');
    when.className = 'se-pgs-when';
    when.textContent = day.name;
    head.append(pic, line, when);
    if (first) head.setAttribute('data-se-pgs-first', '');
    return head;
  }

  function file(scroller, days) {
    for (const el of scroller.querySelectorAll(`:scope > .${HEAD}, :scope > .${SUB}`)) el.remove();
    days.forEach((day, d) => {
      const base = d * DAY_STEP;
      const head = headOf(day, d === 0);
      head.style.order = String(base);
      scroller.append(head);
      KINDS.forEach(({ kind, label }, k) => {
        const mine = day.items.filter((x) => x.kind === kind);
        if (!mine.length) return;
        const at = base + (k + 1) * KIND_STEP;
        const sub = own('div', SUB);
        sub.setAttribute('data-se-pgs-kind', kind);
        sub.textContent = label;
        sub.style.order = String(at);
        scroller.append(sub);
        for (const { item } of mine) {
          mark(item, 'data-se-pgs-kind', kind);
          item.style.order = String(at + 1);
          ordered.add(item);
        }
      });
    });
  }

  function placeSummary() {
    for (const item of ordered) if (!item.isConnected) ordered.delete(item);
    for (const box of document.querySelectorAll(SUMMARY)) {
      const items = [...box.querySelectorAll(ITEM)];
      const scroller = items[0]?.parentElement;
      if (!scroller) continue;
      mark(box, 'data-se-pgs');
      mark(scroller, 'data-se-pgs-list');
      // Steam's wrappers in between clip their overflow: the day's picture sits in the list's indent
      for (let el = scroller.parentElement; el && el !== box; el = el.parentElement) mark(el, 'data-se-pgs-wrap');
      const days = readDays(items);
      const me = ns.myPersona?.();
      // What each day says is part of it: an item drawn late (the recording) changes it, not the kinds
      const key = `${run(() => me.avatar_url_medium) || ''}|${days.map((d) => `${d.name}:${said(d)}:${d.items.map((x) => x.kind).join()}`).join('|')}`;
      // Filed again when Steam's items change, or ours were lost (Steam re-rendered its carousel)
      if (filed.get(scroller) === key && scroller.querySelector(`:scope > .${HEAD}`)) continue;
      filed.set(scroller, key);
      file(scroller, days);
    }
  }

  function clearSummary() {
    for (const item of ordered) {
      item.style.removeProperty('order');
      unmark(item, 'data-se-pgs-kind');
    }
    ordered.clear();
  }

  Object.assign(ns, { clearSummary, placeSummary });
})(window.__se);
