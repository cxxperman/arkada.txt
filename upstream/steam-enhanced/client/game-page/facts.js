/*
 * More of the game's facts, in the band under the description and features (layout.css places
 * them): Steam's review standing, Metacritic, when it joined your library, whose copy you play
 * (Steam Families, play-bar-copy.js) and Steam Deck support, each a label over its value like the
 * developer and publisher above. Only what Steam has for the
 * game; none, no row. Steam's own Deck compatibility bar under the band steps out: the Steam
 * Deck verdict opens its dialog.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { appIdOf, CONTAINER, day, drop, own } = ns;

  const { C, esc, t } = SE;

  const FEATURES = `.${C.FeaturesList}`;
  const DECK_BAR = `.${C.DeckVerifiedInfo}`;
  // Steam's review score, 1 to 9 (sort-labels.js reads the same)
  const REVIEWS = [
    '', t('Overwhelmingly Negative'), t('Very Negative'), t('Negative'), t('Mostly Negative'), t('Mixed'),
    t('Mostly Positive'), t('Positive'), t('Very Positive'), t('Overwhelmingly Positive'),
  ];
  // Steam Deck compatibility: 0 unknown, 1 unsupported, 2 playable, 3 verified
  const DECK = ['', t('Unsupported'), t('Playable'), t('Verified')];

  // [label, value, tone] for each fact Steam has; the copy's value is [words, can change]
  function factsOf(app, c) {
    const out = [];
    const score = SE.run(() => app.review_score);
    const pct = SE.run(() => app.review_percentage);
    if (REVIEWS[score] && pct) {
      out.push([t('Reviews'), `${REVIEWS[score]} · ${pct}%`, score >= 6 ? 'positive' : score === 5 ? 'mixed' : 'bad']);
    }
    const mc = SE.run(() => app.metacritic_score);
    if (mc > 0) out.push(['Metacritic', String(mc), mc >= 70 ? 'good' : mc >= 50 ? 'mixed' : 'bad']);
    const bought = SE.run(() => app.rt_purchased_time);
    // A copy borrowed from your Steam Family isn't yours: no date it joined your library
    if (bought > 0 && !SE.run(() => app.BIsBorrowed())) out.push([t('In library since'), day(bought), '']);
    const row = ns.copyRow?.(c);
    if (row) out.push([t('Copy [game copy]'), [ns.copyWords(row), !!row.querySelector(ns.CHOOSE)], 'copy']);
    const compat = SE.run(() => app.steam_deck_compat_category);
    if (DECK[compat]) out.push(['Steam Deck', DECK[compat], compat === 3 ? 'good' : compat === 2 ? 'mixed' : 'bad']);
    return out;
  }

  // Steam's Deck bar is hidden (overview.css); its Details button, still mounted, is what the Steam
  // Deck fact presses
  function deckDetails(c) {
    const bar = c.querySelector(DECK_BAR);
    return (bar && [...bar.querySelectorAll('button, [role="button"], .DialogButton')].pop()) || null;
  }

  // The Steam Deck verdict pressed: Steam's own Details button, found then; the copy's Change:
  // Steam's own link
  function onDetails(e) {
    const c = e.target.closest?.(CONTAINER);
    if (!c) return;
    if (e.target.closest('.se-gp-fact-change')) ns.changeCopy(c);
    else if (e.target.closest('.se-gp-fact-link')) deckDetails(c)?.click();
  }

  function valueHTML(label, value, tone, details) {
    // The Steam Deck verdict opens Steam's compatibility dialog
    if (label === 'Steam Deck' && details) {
      return `<button type="button" class="se-gp-fact-value se-gp-fact-link">${esc(value)}</button>`;
    }
    if (tone === 'copy') {
      const [words, canChange] = value;
      const change = canChange ? ` <button type="button" class="se-gp-fact-change">${esc(t('Change'))}</button>` : '';
      return `<span class="se-gp-fact-value">${esc(words)}${change}</span>`;
    }
    return `<span class="se-gp-fact-value">${esc(value)}</span>`;
  }

  function placeFacts() {
    for (const c of document.querySelectorAll(CONTAINER)) {
      const features = c.querySelector(FEATURES);
      const details = deckDetails(c);
      let row = c.querySelector('.se-gp-facts');
      const appid = features && appIdOf(features);
      const app = appid && SE.run(() => SE.appStore()?.GetAppOverviewByAppID(appid));
      const facts = app ? factsOf(app, c) : [];
      if (!facts.length) {
        drop(row);
        continue;
      }
      if (!row) {
        row = own('div', 'se-gp-facts');
        row.addEventListener('click', onDetails);
      }
      const html = facts
        .map(
          ([label, value, tone]) =>
            `<div class="se-gp-fact"${tone ? ` data-tone="${tone}"` : ''}>` +
            `<span class="se-gp-fact-label">${esc(label)}</span>` +
            valueHTML(label, value, tone, details) +
            '</div>'
        )
        .join('');
      if (row.__seHtml !== html) {
        row.__seHtml = html;
        row.innerHTML = html;
      }
      if (features.nextElementSibling !== row) features.after(row);
    }
  }

  Object.assign(ns, { placeFacts });
})(window.__se);
