/*
 * One look for every store review score (shared/ui.css .se-review): the score in its tone's
 * colour, then a muted "· 1,234 reviews". web.parts.review.chip({ tone, label, count, href })
 * builds one (front/hero.js, app/hero.js, search/page.js). Steam's own summaries, in the ranked
 * tabs' and Explore's previews (.tab_review_summary) and the game hover card
 * (.hover_review_summary), and the newer store build's (.ReviewScore > .jZgodbCVsZk-: its game
 * hover card, BTK10mOu.css; the Discovery Queue's card) are drawn as one here: Steam's nodes stay, hidden, as the source
 * ([data-se-review]), and a summary is redrawn when its words change (Steam reuses them).
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const TONES = ['positive', 'mixed', 'negative'];

  // Steam's tone class on its words (.game_review_summary.positive …), 'none' without one
  const toneOf = (node) => TONES.find((name) => node?.classList.contains(name)) ?? 'none';

  const SUMMARY = '.tab_review_summary, .hover_review_summary';
  // The newer build's: a.ReviewScore > .jZgodbCVsZk- (its tone a hashed class) > label, "(845 … Reviews)";
  // the Discovery Queue's: a.ReviewScore > .tool-tip-source > ._4nNWbL6J2cI- > the same two, and its
  // games' hover card the same without the tooltip box
  const NEWER = '.ReviewScore';
  const NEWER_WORDS = ':scope > .jZgodbCVsZk-, :scope > ._4nNWbL6J2cI-, :scope > .tool-tip-source > ._4nNWbL6J2cI-';
  const NEWER_LABEL = '.bVsoJRSuCQI-, .VYzpavMEA5M-';
  const NEWER_COUNT = '._2nb60BYT6xM-, .S8JsHzHuIMA-';
  const NEWER_POSITIVE = ['pcNbwAL-ARI-', 'I-L7P5K0HUM-'];
  // Only the positive tone's class is known: the others are told by Steam's colour for them
  const NEWER_TONES = [['positive', [102, 192, 244]], ['mixed', [185, 160, 116]], ['negative', [163, 76, 37]]];
  const newerTone = (words) => {
    if (NEWER_POSITIVE.some((name) => words.classList.contains(name))) return 'positive';
    const rgb = (getComputedStyle(words).color.match(/\d+/g) || []).slice(0, 3).map(Number);
    if (rgb.length < 3) return 'none';
    const off = ([, c]) => c.reduce((sum, v, i) => sum + (v - rgb[i]) ** 2, 0);
    const [name, c] = NEWER_TONES.reduce((best, next) => (off(next) < off(best) ? next : best));
    return off([name, c]) < 2000 ? name : 'none';
  };
  // "(1,234)", "(608 reviews)" → "1,234"
  const countIn = (text) => /\d(?:[\d,.\s]*\d)?/.exec(text ?? '')?.[0].trim() ?? '';
  // A tooltip's "…of the 1,234 user reviews…" → "1,234"
  const countInTip = (tip) => /(\d[\d,.]*)\s+user reviews/i.exec(tip ?? '')?.[1] ?? '';

  const chip = ({ tone, label, count, href }) => {
    const { el, t } = web.dom;
    // count is Steam's formatted number ("1,234"): its digits pick the plural, its text is shown
    const reviews = Number(String(count).replace(/\D/g, ''));
    return el(href ? 'a' : 'span', { class: 'se-review', 'data-se-tone': tone, href }, [
      label,
      count && el('span', { class: 'se-review__count', text: t.n(reviews, '{n} review', '{n} reviews', { n: count }) }),
    ]);
  };

  web.parts.review = { chip, toneOf, countIn, countInTip };

  web.define((dom) => {
    const { mark, unmark, squash } = dom;
    const life = dom.scope();

    const draw = (summary) => {
      const words = summary.querySelector('.game_review_summary');
      if (!words) return;
      const own = summary.querySelector(':scope > .se-review');
      const label = squash(words.textContent);
      const tone = toneOf(words);
      const key = `${tone}|${label}`;
      if (own?.getAttribute('data-se-review-key') === key) return;
      // The count is what Steam writes after its words ("(25)", "(608 reviews)"), else the tooltip's
      const rest = [...summary.childNodes]
        .filter((node) => node !== own && node !== words && !node.classList?.contains('title'))
        .map((node) => node.textContent)
        .join(' ');
      const count = countIn(rest) || countInTip(summary.getAttribute('data-tooltip-html'));
      const next = chip({ tone, label, count });
      next.setAttribute('data-se-review-key', key);
      if (own) own.replaceWith(next);
      else summary.append(next);
      mark(summary, 'data-se-review');
    };

    const drawNewer = (summary) => {
      const words = summary.querySelector(NEWER_WORDS);
      if (!words) return;
      const own = summary.querySelector(':scope > .se-review');
      const count = words.querySelector(NEWER_COUNT);
      // Its label element, else the row's own words but the count (a card whose label has no class of its own)
      const label = squash(words.querySelector(NEWER_LABEL)?.textContent
        ?? [...words.childNodes].filter((node) => node !== count).map((node) => node.textContent).join(' '));
      if (!label) return;
      const tone = newerTone(words);
      const key = `${tone}|${label}`;
      if (own?.getAttribute('data-se-review-key') === key) return;
      const next = chip({ tone, label, count: countIn(count?.textContent) });
      next.setAttribute('data-se-review-key', key);
      if (own) own.replaceWith(next);
      else summary.append(next);
      mark(summary, 'data-se-review');
    };

    const pass = () => {
      for (const summary of document.querySelectorAll(SUMMARY)) draw(summary);
      for (const summary of document.querySelectorAll(NEWER)) drawNewer(summary);
    };

    life.observe(pass, {
      // .thT7nQQQA-w-: the newer build's hover layer, where its card (and review line) is drawn;
      // .FullModalOverlay: the Discovery Queue's modal, its cards drawn as it opens; .SaleSectionCtn:
      // a sale page's sections, drawn as they scroll in (a carousel's details panel swaps its game)
      filter: (record) => Boolean(record.target.closest?.(`${SUMMARY}, ${NEWER}, #tab_preview_container, #global_hover, .thT7nQQQA-w-, .FullModalOverlay, .SaleSectionCtn`)),
    });
    dom.ready().then(() => life.alive && pass());

    return () => {
      life.destroy();
      for (const summary of document.querySelectorAll('[data-se-review]')) {
        summary.querySelector(':scope > .se-review')?.remove();
        unmark(summary, 'data-se-review');
      }
    };
  });
})();
