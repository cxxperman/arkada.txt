/*
 * A sorted cover's line in the theme's words, where Steam's says too much, too little or nothing
 * (Home's shelf chips, client/home/sort-tags.js; a collection page's cover labels and List view,
 * client/library/collections/collections-grid.js and collections-list.js):
 *   Hours Played     "493 h", "23 min"; never played: "Not played"
 *   Achievements     "22%" (and a fill of as much); none yet or none to get: muted ("0%", "—")
 *   Size on Disk     "108 GB", "562 MB"; the drive ("C:") only when the games sit on more than one
 *   Steam Review     Steam draws none: the game's score, "94%", toned by the review
 * Other orders keep Steam's words: SE.sortLabel.of gives null for them. Orders are Steam's
 * ESortOption values (a showcase's or a collection grid's eSortBy).
 */
((SE) => {
  const { t } = SE;
  const SORT = Object.freeze({ achievements: 2, hours: 4, size: 8, review: 11 });

  const hours = (app) => {
    const m = app.minutes_playtime_forever || 0;
    if (!m) return { text: t('Not played'), tone: 'muted' };
    return { text: m < 60 ? t('{m} min', { m }) : t('{h} h', { h: Math.round(m / 60).toLocaleString() }) };
  };

  // Steam's own label holds the progress ("22%", or "No Achievements": no digit); without one, the
  // game's percentage as Steam's grid item gives it (negative: none to get)
  const achievements = (steamTag, ach) => {
    let pct;
    if (steamTag) {
      const match = steamTag.textContent.match(/\d+/);
      if (!match) return { text: '—', tone: 'muted' };
      pct = Number(match[0]);
    } else if (typeof ach === 'number') {
      if (ach < 0) return { text: '—', tone: 'muted' };
      pct = Math.round(ach);
    } else return null;
    pct = Math.min(100, pct);
    return { text: `${pct}%`, tone: pct ? null : 'muted', fill: `${pct}%` };
  };

  const size = (app, drives) => {
    // None: a non-Steam game (installed, but Steam knows no size), not "0 B"
    if (!Number(app.size_on_disk)) return null;
    const text = SE.bytes(app.size_on_disk, { short: true });
    if (!text) return null;
    return { text: drives > 1 && app.library_id != null ? `${app.library_id} ${text}` : text };
  };

  // Steam's review score (1 Overwhelmingly Negative … 9 Overwhelmingly Positive)
  const review = (app) => {
    const pct = SE.run(() => app.review_percentage);
    const score = SE.run(() => app.review_score);
    if (!pct || !score) return null;
    return { text: `${pct}%`, tone: score >= 6 ? 'good' : score === 5 ? 'mixed' : 'bad' };
  };

  // How many drives the games sit on (Size on Disk names the drive only past one)
  const drives = (apps) => new Set(apps.map((app) => app?.library_id).filter((id) => id != null)).size;

  // { text, tone?, fill? } for an order the theme writes, else null; `ach`: the achievement
  // percentage where no Steam label is drawn (List view)
  const of = (sort, app, steamTag, { drives: count = 1, ach } = {}) => {
    if (!app) return null;
    if (sort === SORT.hours) return hours(app);
    if (sort === SORT.achievements) return achievements(steamTag, ach);
    if (sort === SORT.size) return size(app, count);
    if (sort === SORT.review) return review(app);
    return null;
  };

  SE.sortLabel = Object.freeze({ SORT, of, drives, writes: (sort) => Object.values(SORT).includes(sort) });
})(window.__se);
