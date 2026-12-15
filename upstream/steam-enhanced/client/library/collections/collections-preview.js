/*
 * Continues client/library/collections/collections.js: a collection's hero header previews the
 * game under the pointer, beside its hover card. Resting on a cover (Grid and Wide view) or a row
 * (List view, collections-list.js)
 * crossfades the header's art to that game's hero, and its name and summary give way to the
 * game's name, when it was last played and for how long, its achievements and its friends
 * playing (collections-preview.css). The chips, sort and view switch stay. Leaving the games
 * brings the collection back after a moment (moving between covers doesn't flicker).
 *
 * Only while the header is on screen (an IntersectionObserver; the Collection header setting
 * can keep it there, options/library/collection-header-*.css). Not while the collection is being
 * renamed.
 *
 * Friends playing: Steam's friend store's group for the game (FriendGroupStore.GetGameGroup, the
 * list Steam's card draws its faces from), the first FACES faces before the count; a friend
 * without a picture (Steam's "?") as their initials. No request either.
 *
 * Achievements read Steam's own cache (appAchievementProgressCache, filled as the Library sorts
 * or shows them), so no request; worded and toned as on the game page
 * (client/game-page/achievements.js, SE.rarity.progressTone).
 */
((SE) => {
  const P = window.__seCollectionsParts;
  if (!P) return;
  P.preview?.destroy();
  const { C, appOf, t } = SE;
  const { el, COPY } = P;

  // A cover in Grid or Wide view, a row in List view
  const COVER = `[data-se-cpage="collection"] .${C.LibraryItemBox}, [data-se-cpage="collection"] .se-clist-row[data-app]`;
  // A List row is the theme's, with no React props: its game by its appid (collections-list.js,
  // listed after this file)
  const gameOf = (node) => (node.dataset.app ? P.list?.appOfRow(node) : appOf(node));
  const HEADER = '[data-se-cbanner="collection"]';
  const RENAMING = `input.${C.CollectionName}`;
  const ON = 'data-se-preview';
  // A pointer at rest, as Steam's hover card waits for: at 150 ms a pointer sweeping over the grid
  // swapped the whole header's art at nearly every cover, a flashing band over the page
  const SHOW_MS = 450;
  const BACK_MS = 600; // off the covers this long: the collection's own header again
  const ALMOST = 3; // "3 left" from here down, as the game page's "Almost there"
  const FACES = 3;

  let header = null; // the page's header, watched for being on screen
  let headerShown = false;
  let friends = new Map(); // appid → friends playing, from the base's games
  let hot = null; // the cover under the pointer
  let shown = 0; // the appid the header shows, 0 for the collection
  let showTimer = 0;
  let backTimer = 0;

  const progress = (appid) => {
    const ach = SE.run(() => SE.global('appAchievementProgressCache')?.m_achievementProgress?.mapCache?.get(appid));
    const total = ach?.total;
    return total > 0 ? { got: Math.min(total, ach.unlocked || 0), total } : null;
  };

  const achievements = ({ got, total }) => {
    const left = total - got;
    const box = el('span', 'se-cpv-ach');
    if (!left) box.dataset.seTone = 'done';
    const val = el('b', '', !got ? t('Not started') : !left ? t('All {total}', { total }) : `${got} / ${total}`);
    if (!got) val.dataset.seTone = 'muted';
    box.append(el('span', '', left ? t('Achievements') : t('Mastered')), val);
    if (got && left && left <= ALMOST) box.append(el('span', '', t('{n} left', { n: left })));
    if (got && left) {
      const meter = el('span', 'se-cpv-meter');
      const bar = el('i');
      bar.style.transform = `scaleX(${got / total})`;
      bar.style.background = SE.rarity.progressTone(got / total);
      meter.append(bar);
      box.append(meter);
    }
    return box;
  };

  const playing = (appid) =>
    SE.run(() => SE.global('g_FriendsUIApp', (a) => a.FriendStore).FriendStore.FriendGroupStore.GetGameGroup(appid)?.member_list) || [];

  const face = (friend) => {
    const persona = SE.run(() => friend.persona);
    const url = SE.run(() => persona.avatar_url_medium) || '';
    const tile = el('span', 'se-cpv-face');
    if (url && !SE.isDefaultAvatar?.(url)) {
      const img = el('img');
      img.alt = '';
      img.src = url;
      tile.append(img);
    } else {
      const name = SE.run(() => friend.display_name) || SE.run(() => persona.m_strPlayerName) || '';
      tile.textContent = SE.initials(name);
    }
    return tile;
  };

  const friendsLine = (appid) => {
    const members = playing(appid);
    const n = members.length || friends.get(appid) || 0;
    if (!n) return null;
    const line = el('span', 'se-cpv-friends');
    if (members.length) {
      const faces = el('span', 'se-cpv-faces');
      faces.append(...members.slice(0, FACES).map(face));
      line.append(faces);
    } else line.append(el('i'));
    line.append(el('span', '', COPY.friendsSub(n)));
    return line;
  };

  // The game's art and text in the header, built once per game shown
  const draw = (app) => {
    // Over the collection's art and its artwork (collections-art.js)
    const under = header.querySelector(':scope > .se-cart') || header.querySelector(':scope > .se-cb-art');
    const art = P.own(header, 'se-cpv-art', () => el('div', 'se-cpv-art'), under?.nextSibling);
    art.textContent = '';
    art.append(SE.art.img(SE.heroURLs(app.appid), 'se-cb-hero', () => art.prepend(P.coverImg(app, 'se-cb-blur'))));

    const text = P.own(header, 'se-cpv', () => el('div', 'se-cpv'));
    text.textContent = '';
    const facts = el('div', 'se-cpv-facts', null);
    facts.append(el('span', '', P.lastLine(app) || COPY.never));
    const ach = progress(app.appid);
    if (ach) facts.append(achievements(ach));
    const pals = friendsLine(app.appid);
    if (pals) facts.append(pals);
    text.append(el('div', 'se-cpv-name', app.display_name || ''), facts);
  };

  const show = (cover) => {
    if (!header?.isConnected || !headerShown || header.querySelector(RENAMING)) return;
    const app = gameOf(cover);
    if (!app) return;
    if (shown !== app.appid) {
      shown = app.appid;
      draw(app);
    }
    header.setAttribute(ON, '');
  };

  const back = () => {
    clearTimeout(backTimer);
    backTimer = 0;
    shown = 0;
    header?.removeAttribute(ON);
  };

  const onOver = (event) => {
    const cover = event.target instanceof Element ? event.target.closest(COVER) : null;
    if (cover === hot) return;
    hot = cover;
    clearTimeout(showTimer);
    showTimer = 0;
    if (!cover) {
      // Between covers or off the grid: the collection again unless a cover is entered soon
      if (shown && !backTimer) backTimer = setTimeout(back, BACK_MS);
      return;
    }
    clearTimeout(backTimer);
    backTimer = 0;
    showTimer = setTimeout(() => {
      showTimer = 0;
      if (hot === cover && cover.isConnected) show(cover);
    }, SHOW_MS);
  };

  // The header previews only while it's on screen
  const seen = new IntersectionObserver((entries) => {
    headerShown = entries[entries.length - 1].isIntersecting;
    if (!headerShown) back();
  });

  let started = false;

  P.preview = {
    // The base calls it on a collection page, in every view, with the page and its games
    start(page, games) {
      friends = new Map(games.map((g) => [g.app.appid, g.friends]));
      if (!started) {
        started = true;
        document.addEventListener('pointerover', onOver, true);
      }
      const next = page.querySelector(HEADER);
      if (next === header) return;
      if (header) seen.unobserve(header);
      back();
      header = next;
      headerShown = false;
      if (header) seen.observe(header);
    },
    // The part's listener, observer, timers and marks; it stays registered (the base's destroy() runs this)
    reset() {
      started = false;
      document.removeEventListener('pointerover', onOver, true);
      seen.disconnect();
      clearTimeout(showTimer);
      showTimer = 0;
      back();
      hot = null;
      header = null;
      headerShown = false;
      document.querySelectorAll('.se-cpv, .se-cpv-art').forEach((e) => e.remove());
      document.querySelectorAll(`[${ON}]`).forEach((e) => e.removeAttribute(ON));
    },
    // Before this file runs again: reset, and the old part let go
    destroy() {
      P.preview.reset();
      delete P.preview;
    },
  };
})(window.__se);
