/*
 * Downloads page: syncs active-transfer telemetry into attributes, paints the downloading
 * game's art behind the page and its logo over it, and mounts the Library list beside it.
 *
 * Plain scripts, listed part by part in client/loader.js and run in this order, sharing
 * window.__seDownloadsParts (values parts reassign live on its `live`):
 * - shared.js    copy, selectors and the attribute helper (this one; it also closes a
 *                previous Downloads and skips windows without a body)
 * - native.js    Steam's own Library list beside the page
 * - library.js   the theme's game list, when Steam's can't be shown
 * - backdrop.js  the game's art and logo
 * - read.js      reading Steam's transfer block
 * - hero.js      the hero: graph, stats, links, logo, and its sync
 * - transfer.js  Steam's download store and its controls
 * - queue.js     the queue rows' action buttons
 * - row-text.js  the queue rows' small text, short and quiet
 * - drag.js      reordering the queue
 * - pass.js      the update pass and its scheduling
 * - support.js   support helpers
 * - main.js      the drag guards, Steam's overview subscription, the watchers, and the API
 */
((SE) => {
  window.__seDownloads?.destroy();
  if (!document.body) return;
  const ns = (window.__seDownloadsParts = {
    live: { overviewSubscription: null, liveOverview: null, drag: null, matches: [], restoreLibraryRoute: undefined, frame: 0 },
  });
  const { C, t } = SE;
  const { live } = ns;

  const COPY = {
    title: t('Downloads'),
    now: t('Now downloading'),
    paused: t('Paused'),
    of: t('of'),
  };
  const PAGE_SELECTOR = `.${C.DownloadsPage}:not(.${C.BasicUI})`;
  const ROW = `.${C.SectionItem}`;
  const LINKS_ROW = `.${C.DetailsAndType}`;
  const setAttr = (el, name, val) => SE.attr(el, name, val || null);

  /*
   * Steam's number in any language's form: "1,024.5" and "1.024,5" (the last mark the decimal one
   * when both show), "636,5", "1,024" (one mark before three digits: grouping, as Steam writes
   * one decimal). NaN when it isn't one.
   */
  function parseAmount(text) {
    const s = String(text).trim();
    const dec = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
    const marks = s.match(/[.,]/g) || [];
    const grouping = new Set(marks).size === 1 && (marks.length > 1 || s.length - dec - 1 === 3);
    if (dec < 0 || grouping) return /^\d[\d.,]*$/.test(s) ? Number(s.replace(/[.,]/g, '')) : NaN;
    return Number(`${s.slice(0, dec).replace(/[.,]/g, '')}.${s.slice(dec + 1)}`);
  }

  // "296.4 MB" → ['296', 'MB']: whole numbers from 10 up, one decimal under
  function sizeParts(text) {
    const match = /^([\d.,]+)\s*(\S.*)$/.exec(String(text).trim());
    if (!match) return [String(text).trim(), ''];
    const n = parseAmount(match[1]);
    if (!Number.isFinite(n)) return [match[1], match[2]];
    return [String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10), match[2]];
  }

  // Sizes as nodes, "296 MB of 121 GB": each number its own span (.se-dl-num, brighter than its unit)
  const sizeNodes = (texts) => texts.map(sizeParts).flatMap(([num, unit], i) => {
    const number = document.createElement('span');
    number.className = 'se-dl-num';
    number.textContent = num;
    return [...(i ? [document.createTextNode(` ${COPY.of} `)] : []), number, document.createTextNode(unit ? ` ${unit}` : '')];
  });

  Object.assign(ns, { COPY, LINKS_ROW, PAGE_SELECTOR, ROW, parseAmount, setAttr, sizeNodes });
})(window.__se);
