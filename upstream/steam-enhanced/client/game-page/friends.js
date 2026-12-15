/*
 * "Friends who play" card: the group shown, avatar stacks, status rings and the footer. The first of
 * the side cards under the band (client/game-page/layout.css): who plays now and recently, then the
 * stacks and "View all".
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { BODY, isWide, own, schedule, sharedParent, srcOf } = ns;
  const { live } = ns;

  const { C, esc, fromProps, mark, t, unmark } = SE;


  const FR_SUB = `:is(.${C.Subsection}, .Subsection)`;
  const FR_HEAD = `:is(.${C.SubsectionHeader}, .SubsectionHeader)`;
  const FR_ITEM = `:is(.${C.FriendsSection_AvatarAndLabel}, .AvatarAndLabel)`;
  const FR_INGAME = `.${C.InGame}, .InGame`;
  const FR_RECENT = `.${C.Recent}, .Recent`;
  const FR_GROUPS = ['recent', 'ever', 'wishlist']; // one shown at a time (data-se-fr-tab), the first it has

  function frKind(sub, subs) {
    const byTag = fromProps(sub, 4, (p) => {
      const tag = p.strHeaderTag;
      if (typeof tag !== 'string') return null;
      const kind = /InGameNow/.test(tag)
        ? 'ingame'
        : /PlayedRecently/.test(tag)
          ? 'recent'
          : /Wishlist/.test(tag)
            ? 'wishlist'
            : /FriendsPlayed/.test(tag)
              ? 'ever'
              : null;
      return kind && [kind, p.cFriends];
    });
    if (byTag) return byTag;
    const n =
      parseInt((sub.querySelector(FR_HEAD)?.textContent.match(/\d[\d,.]*/) || ['0'])[0].replace(/\D/g, ''), 10) || 0;
    if (sub.matches(FR_INGAME)) return ['ingame', n];
    if (sub.matches(FR_RECENT)) return ['recent', n];
    const rest = subs.filter((x) => !x.matches(`${FR_INGAME}, ${FR_RECENT}`));
    return [
      rest.indexOf(sub) === 0 && rest.length > 1
        ? 'ever'
        : /wish/i.test(sub.textContent.slice(0, 120))
          ? 'wishlist'
          : 'ever',
      n,
    ];
  }

  function frState(pr) {
    const game = (pr.m_gameid && pr.m_gameid !== '0') || pr.m_unGamePlayedAppID > 0;
    const ps = pr.m_ePersonaState;
    return !ps && !game ? 'offline' : `${game ? 'ingame' : 'online'}${ps === 3 || ps === 4 ? '-away' : ''}`;
  }

  const emptyOf = (el) => !el.querySelector('img, svg') && !el.closest('svg') && !el.textContent.trim();

  /*
   * What's marked already, by its shape (child count): the page's pass runs on every change in
   * the window (a feed loading under a scroll: ~5 a second), and each walked every avatar's
   * subtree again (~2 ms a pass with a few hundred friends). A friend's state is read every pass:
   * it changes with no new markup, but from their persona found once (Steam's live object, so the
   * state read is current). On `live`: the base's destroy() takes the marks off and starts it
   * afresh (main.js).
   */
  live.frShapes = new WeakMap(); // avatar → its child count, grid → `${avatars}|${children}`, when marked
  const personas = new WeakMap(); // avatar picture → its friend's persona
  const personaOf = (av, img) => {
    let pr = personas.get(img);
    if (!pr) {
      pr = fromProps(av, 8, (p) => p.friend?.persona) || fromProps(img, 8, (p) => p.friend?.persona);
      if (pr) personas.set(img, pr);
    }
    return pr;
  };

  // A friend online marks their row ([data-se-fr-on]: friends.css greens the name), so no :has()
  // over the picture there restyles the window for every node inserted
  function markOnline(img) {
    const item = img.closest('[data-se-fr-grid] > *');
    if (!item) return;
    if (/^online/.test(img.getAttribute('data-se-fr-state') || '')) mark(item, 'data-se-fr-on');
    else unmark(item, 'data-se-fr-on');
  }

  function frMark(sub) {
    let imgs = [...sub.querySelectorAll('[data-status-position] img')].filter((i) => !/frame/i.test(i.className));
    if (!imgs.length) {
      imgs = [...sub.querySelectorAll('img')].filter(
        (i) => !/frame/i.test(i.className) && isWide(i, 24, true)
      );
    }
    for (const img of imgs) {
      const av = img.closest('[data-status-position]') || img.parentElement;
      if (!av || !sub.contains(av)) continue;
      if (live.frShapes.get(av) !== av.childElementCount) {
        live.frShapes.set(av, av.childElementCount);
        mark(img, 'data-se-fr-pic');
        mark(av, 'data-se-fr-av');
        for (const ch of av.querySelectorAll('*')) {
          // Not the picture nor anything holding it, and empty: the status dot
          if (ch.tagName !== 'IMG' && !ch.querySelector('img') && !ch.textContent.trim()) mark(ch, 'data-se-fr-status');
        }
      }
      const pr = personaOf(av, img);
      if (pr) mark(img, 'data-se-fr-state', frState(pr));
      markOnline(img);
    }
    if (!imgs.length) return;
    const one = imgs.length === 1 && imgs[0].closest(FR_ITEM);
    const grid =
      imgs.length > 1 ? sharedParent(imgs[0], imgs[1], sub) : one && sub.contains(one) ? one.parentElement : null;
    if (!grid || grid === sub) return;
    const shape = `${imgs.length}|${grid.childElementCount}`;
    if (live.frShapes.get(grid) === shape) return;
    live.frShapes.set(grid, shape);
    mark(grid, 'data-se-fr-grid');

    for (let w = grid.parentElement; w && w !== sub; w = w.parentElement) mark(w, 'data-se-fr-wrap');
    for (const img of imgs) {
      for (let w = img.parentElement; w && w !== grid && grid.contains(w); w = w.parentElement) {
        mark(w, 'data-se-fr-avwrap');
      }
      markOnline(img);
    }
    [...grid.children].forEach((item) => {
      for (const el of item.querySelectorAll('div, span')) {
        if (!el.hasAttribute('data-se-fr-status') && emptyOf(el)) mark(el, 'data-se-fr-status');
      }
    });
  }

  // The first k distinct pictures (a stack shows six of a few hundred)
  const avatarSrcs = (sub, k) => {
    const srcs = new Set();
    for (const img of sub.querySelectorAll('img[data-se-fr-pic]')) {
      const src = srcOf(img);
      if (src) srcs.add(src);
      if (srcs.size >= k) break;
    }
    return [...srcs];
  };

  function frFoot(sec, subs, counts) {
    let foot = sec.querySelector('.se-fr-foot');
    if (!foot) foot = own('div', 'se-fr-foot');
    const btn = sec.querySelector(`${BODY} > :is(.DialogButton, button):last-child`);
    const stacks = [
      ['ever', (n) => t.n(n, '{n} played before', '{n} played before')],
      ['wishlist', (n) => t.n(n, '{n} wishlisted', '{n} wishlisted')],
    ]
      .map(([k, words]) => [subs.find((x) => x.dataset.seFr === k), k, counts[k], words])
      .filter((x) => x[0] && x[2]);
    const sig =
      stacks.map(([sub, , n]) => `${n}:${avatarSrcs(sub, 6).join(',')}`).join('|') +
      `|${Boolean(btn)}|${btn?.textContent || ''}`;

    if (foot.dataset.sig !== sig) {
      foot.dataset.sig = sig;
      foot.textContent = '';
      for (const [sub, k, n, words] of stacks) {
        const st = document.createElement('button');
        st.type = 'button';
        st.className = 'se-fr-stack';
        st.innerHTML = `<span class="se-fr-faces">${avatarSrcs(sub, 6)
          .map((u) => `<img src="${esc(u)}" alt="">`)
          .join('')}</span><span>${esc(words(n))}</span>`;
        st.addEventListener('click', (e) => {
          e.stopPropagation();
          // A stack opens the whole list, Steam's own; without it, its group here and back
          if (foot.__seBtn) {
            foot.__seBtn.click();
            return;
          }
          sec.dataset.seFrTab = sec.dataset.seFrTab === k ? 'recent' : k;
          schedule();
        });
        foot.appendChild(st);
      }
      if (btn) {
        const a = document.createElement('button');
        a.type = 'button';
        a.className = 'se-fr-all';
        a.textContent = btn.textContent.trim();
        a.addEventListener('click', (e) => {
          e.stopPropagation();
          foot.__seBtn?.click();
        });
        foot.appendChild(a);
      }
    }
    foot.__seBtn = btn;
    if (btn) mark(btn, 'data-se-replaced');
    const lastSub = subs[subs.length - 1];
    if (!foot.childElementCount) foot.remove();
    else if (lastSub.nextElementSibling !== foot) lastSub.after(foot);
  }

  // Friends shown: whole rows at each of the list's column counts, 1 to 3 (friends.css). "View all"
  // has the rest
  const SHOWN = 6;

  /*
   * Steam's "played before" group is pictures only (each friend's name in its aria-label): shown as
   * the list (no one played recently), each gets the name and a quiet line.
   */
  function labelEver(item) {
    if (item.querySelector(':scope > .se-fr-label')) return;
    const label = own('span', 'se-fr-label');
    label.innerHTML = `<b>${esc(item.getAttribute('aria-label') || '')}</b><span>${esc(t('Played before'))}</span>`;
    item.appendChild(label);
  }

  function cutFriends(sec, tab) {
    const shown = { recent: '[data-se-fr="ingame"], [data-se-fr="recent"]', ever: '[data-se-fr="ever"]' }[tab];
    if (!shown) return;
    const friends = [...sec.querySelectorAll(shown)].flatMap((sub) => [...(sub.querySelector('[data-se-fr-grid]')?.children || [])]);
    friends.forEach((el, i) => {
      if (i >= SHOWN) mark(el, 'data-se-fr-cut');
      else {
        unmark(el, 'data-se-fr-cut');
        if (tab === 'ever') labelEver(el);
      }
    });
  }

  function placeFriends() {
    for (const sec of document.querySelectorAll('[data-se-sec="friends"]')) {
      const subs = [...sec.querySelectorAll(FR_SUB)];
      if (!subs.length) {
        unmark(sec, 'data-se-fr-tab'); // signed out of Friends: Steam's sign-in button alone (friends.css)
        continue;
      }
      const counts = {};
      for (const sub of subs) {
        const [kind, n] = frKind(sub, subs);
        mark(sub, 'data-se-fr', kind);
        counts[kind] = (counts[kind] || 0) + (n || 0);
        frMark(sub);
      }
      const groups = FR_GROUPS.filter((k) => counts[k] || (k === 'recent' && counts.ingame));
      let tab = sec.dataset.seFrTab;
      if (!groups.includes(tab)) tab = groups[0] || 'recent';
      mark(sec, 'data-se-fr-tab', tab);
      frFoot(sec, subs, counts);
      cutFriends(sec, tab);
    }
  }

  /*
   * Signed out of Friends & Chat, the section's one button posts a message nothing in Steam's UI
   * answers: the click signs in as the Friends list's Sign In does, to the status last chosen.
   */
  const ONLINE = 1; // EPersonaState
  function onFriendsSignIn(e) {
    if (!e.target.closest?.('[data-se-sec="friends"]:not([data-se-fr-tab]) .DialogButton')) return;
    SE.run(() => {
      const store = SE.global('g_FriendsUIApp', (app) => app.FriendStore).FriendStore;
      store.SetUserPersonaState(store.GetPersonaStatePreference() || ONLINE);
    });
  }

  /*
   * A friend's avatar pointed at: their friend card beside it (the Friends dock's,
   * client/friends/dock/friend-card.js), as on Home's Friend activity. The account id is read once
   * per avatar from Steam's props.
   */
  const FR_AV = '[data-se-sec="friends"] [data-se-fr-av]';
  const friendCard = () => window.__seFriendsDockParts?.friendCard;
  const accounts = new WeakMap(); // avatar → its friend's account id (0: none found)
  const accountOf = (av) => {
    if (!accounts.has(av)) {
      const id = fromProps(av, 8, (p) => p.friend?.accountid || p.friend?.m_unAccountID || p.friend?.persona?.m_unAccountID);
      accounts.set(av, Number(id) || 0);
    }
    return accounts.get(av);
  };

  function onFriendOver(e) {
    const av = e.target.closest?.(FR_AV);
    const id = av && accountOf(av);
    if (id) friendCard()?.showFor(av, id);
  }

  function onFriendOut(e) {
    if (e.target.closest?.(FR_AV)) friendCard()?.leaveFor(e);
  }

  Object.assign(ns, { emptyOf, frState, onFriendOut, onFriendOver, onFriendsSignIn, placeFriends });
})(window.__se);
