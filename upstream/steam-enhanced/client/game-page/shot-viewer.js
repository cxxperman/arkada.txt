/*
 * Game page › the screenshot viewer: a feed tile opens it in place of Steam's (shot-viewer.css).
 * One card over the dimmed page: the picture in a frame of one size for every screenshot, its edges
 * stepping, and joined to it a panel with who shared it and when, the game and which of the post's
 * it is with Open in Steam, the caption, Like and Comment, then the post's comments (copies of the
 * feed's, read-only) or an invitation to be the first, and "Add a comment…" at its foot; the post's
 * screenshots as a strip under the card (none for a lone screenshot). Esc, ✕ or a click on the
 * backdrop close it; ← → step.
 *
 * Likes and comments stay Steam's: Like clicks the entry's own button; "Add a comment…" posts
 * through the entry's own comment thread (Steam's PostCommentToThread, as its reply box does) and
 * the copies follow once the feed shows it; Open in Steam opens Steam's viewer on that screenshot.
 * Without a thread to post to, the box closes the viewer and opens the entry's reply box instead.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { formatTime, live, own } = ns;
  const { C, esc } = SE;

  const ROOT = 'se-sv';
  const EVENT = `:is(.${C.Event}, .Event)`;
  const COMMENT = `:is(.${C.Comment}, .Comment)`;
  const CONTROLS = `:is(.${C.CommentControls}, .CommentControls)`;
  const NAME = `:is(.${C.ActorName}, .ActorName)`;
  const AVATAR = `:is(.${C.EventActorAvatar}, .EventActorAvatar) img`;
  const THREAD = `:is(.${C.CommentThread}, .CommentThread)`;
  const COMMENT_AVATAR = ':is(.CommentAvatar, [class*="CommentAvatar"])';
  const EMO = `[data-se-sec="activity"] :is(.${C.EmoticonButton}, .EmoticonButton)`;

  // A persona among a component's props (the friend's, the player's, the commenter's)
  const personaIn = (p) =>
    [p.persona, p.friend?.persona, p.player?.persona, p.user?.persona, p.comment?.persona].find(
      (x) => x && typeof x === 'object' && 'm_ePersonaState' in x
    );

  const ICON_LIKE =
    '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H4v-9h3zM7 11l4-8c1.5 0 2.5 1 2.2 2.6L12.6 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7" fill="currentColor" fill-opacity=".32" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/></svg>';
  const ICON_COMMENT =
    '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="currentColor" fill-opacity=".32" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/></svg>';

  live.shotViewer = undefined;

  const countOf = (entry, kind) => entry?.querySelector(`[data-se-rate="${kind}"] [data-se-rate-count]`)?.getAttribute('data-se-rate-count') || '0';

  // Who shared the post and when, from its feed entry
  function postInfo(entry) {
    const ev = entry && (entry.matches(EVENT) ? entry : entry.querySelector(`:scope > ${EVENT}`));
    const event = ev && ns.eventOf?.(ev);
    const rt = event?.rtEventTime || 0;
    const appid = event?.appid;
    const game = SE.gameName(appid);
    const pic = entry?.querySelector(AVATAR);
    return {
      // Their status ring, as the feed draws it on the same picture (activity.js)
      state: pic?.getAttribute('data-se-fr-state') || '',
      game: game || '',
      name: entry?.querySelector(NAME)?.textContent.trim() || '',
      avatar: pic?.currentSrc || pic?.src || '',
      when: rt ? formatTime(rt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '',
    };
  }

  // The entry's comment thread (Steam's CommentThread store, its root's props)
  const threadOf = (entry) => {
    const el = entry?.querySelector(THREAD);
    return el ? SE.fromProps(el, 3, (p) => (typeof p.commentThread?.PostCommentToThread === 'function' ? p.commentThread : undefined)) : undefined;
  };
  const commentCount = (entry) => entry?.querySelectorAll(COMMENT).length || 0;

  // The post's comments, copied from the feed (read-only: liking them stays in the feed)
  function commentsOf(entry) {
    const out = document.createElement('div');
    out.className = `${ROOT}-comments`;
    for (const c of entry?.querySelectorAll(COMMENT) || []) {
      const copy = c.cloneNode(true);
      copy.querySelectorAll(`${CONTROLS}, [id]`).forEach((el) => (el.matches(CONTROLS) ? el.remove() : el.removeAttribute('id')));
      // The commenter's status ring, read from the feed's comment (its persona in the props)
      const pic = c.querySelector(`${COMMENT_AVATAR} img`);
      const pr = pic && SE.fromProps(pic, 10, personaIn);
      const twin = copy.querySelector(`${COMMENT_AVATAR} img`);
      if (pr && twin) twin.setAttribute('data-se-fr-state', ns.frState(pr));
      out.append(copy);
    }
    return out;
  }

  function show(v) {
    const shot = v.shots[v.i];
    const img = v.root.querySelector(`.${ROOT}-img`);
    img.__seUrls = [...(shot?.urls || [])];
    img.src = img.__seUrls.shift() || '';
    v.root.querySelector(`.${ROOT}-when`).textContent = v.info.when;
    v.root.querySelector(`.${ROOT}-game`).textContent = [v.info.game, v.shots.length > 1 ? SE.t('{at} of {count}', { at: v.i + 1, count: v.shots.length }) : ''].filter(Boolean).join(' · ');
    const cap = v.root.querySelector(`.${ROOT}-cap`);
    cap.textContent = shot?.cap || '';
    cap.hidden = !shot?.cap;
    v.root.querySelectorAll(`.${ROOT}-thumb`).forEach((t, k) => t.toggleAttribute('data-on', k === v.i));
    v.root.querySelector(`.${ROOT}-thumb[data-on]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    v.root.querySelector(`.${ROOT}-prev`).disabled = v.i === 0;
    v.root.querySelector(`.${ROOT}-next`).disabled = v.i === v.shots.length - 1;
    syncCounts(v);
  }

  function syncCounts(v) {
    v.root.querySelector(`.${ROOT}-like b`).textContent = countOf(v.entry, 'like');
    v.root.querySelector(`.${ROOT}-like`).toggleAttribute('data-on', Boolean(v.entry?.querySelector('[data-se-rate="like"][data-se-rated]')));
    v.root.querySelector(`.${ROOT}-comment b`).textContent = countOf(v.entry, 'comment');
  }

  function step(v, d) {
    const i = Math.max(0, Math.min(v.shots.length - 1, v.i + d));
    if (i === v.i) return;
    v.i = i;
    show(v);
  }

  function close() {
    const v = live.shotViewer;
    if (!v) return;
    live.shotViewer = undefined;
    document.removeEventListener('keydown', v.onKey, true);
    clearTimeout(v.wait);
    clearTimeout(v.likeTimer);
    v.root.remove();
    v.back?.focus?.();
  }

  function onClick(v, e) {
    const t = e.target;
    if (t === v.root) return close();
    const b = t.closest('button');
    if (!b) return;
    if (b.matches(`.${ROOT}-close`)) close();
    else if (b.matches(`.${ROOT}-prev`)) step(v, -1);
    else if (b.matches(`.${ROOT}-next`)) step(v, 1);
    else if (b.matches(`.${ROOT}-thumb`)) {
      v.i = Number(b.dataset.i);
      show(v);
    } else if (b.matches(`.${ROOT}-open`)) {
      const { car, i } = v;
      close();
      ns.openShot(car, i);
    } else if (b.matches(`.${ROOT}-like`)) {
      v.entry?.querySelector('[data-se-rate="like"]')?.click();
      // Steam updates the count a moment later
      clearTimeout(v.likeTimer);
      v.likeTimer = setTimeout(() => syncCounts(v), 400);
    } else if (b.matches(`.${ROOT}-comment`)) {
      v.root.querySelector(`.${ROOT}-field`)?.focus();
    } else if (b.matches(`.${ROOT}-send`)) {
      post(v);
    } else if (b.matches(`.${ROOT}-emo`)) {
      openEmoticons(v, b);
    }
  }

  // Steam's emoticon button component (the feed's post box has one): its instance, whose click
  // opens Steam's picker with the OnEmoticonSelected it reads at that moment
  function emoticonButton() {
    const el = document.querySelector(EMO);
    if (!el) return null;
    let f = SE.fiber(el);
    for (let i = 0; f && i < 8; f = f.return, i++) {
      if (typeof f.stateNode?.OnEmoticonClick === 'function') return f.stateNode;
    }
    return null;
  }

  // Steam's own picker, its choice typed into the viewer's box: the feed's button opened with our
  // OnEmoticonSelected for that one click (it reads it as it builds the picker), then put back
  function openEmoticons(v, button) {
    const inst = emoticonButton();
    if (!inst) return;
    const field = v.root.querySelector(`.${ROOT}-field`);
    const insert = (name) => {
      if (live.shotViewer !== v) return;
      const code = `:${name}:`;
      const at = field.selectionStart ?? field.value.length;
      field.setRangeText(code, at, field.selectionEnd ?? at, 'end');
      field.focus();
      sizeField(field);
      syncSend(v);
    };
    const before = inst.props;
    // A real click on our button, so Steam places its picker by it (the event's own target and
    // point; a stand-in object opened it at the window's corner). Not bubbling: the viewer's own
    // click handler would take it again
    const open = (e) => {
      inst.props = { ...before, OnEmoticonSelected: insert };
      try {
        inst.OnEmoticonClick(e);
      } catch { /* Steam's picker changed: the button does nothing */ } finally {
        inst.props = before;
      }
    };
    const r = button.getBoundingClientRect();
    button.addEventListener('click', open, { once: true });
    button.dispatchEvent(new MouseEvent('click', { clientX: r.left + r.width / 2, clientY: r.top, view: window }));
  }

  // Steam's reply box in the feed: the way to comment when the viewer finds no thread to post to
  function replyInFeed(v) {
    const { entry } = v;
    close();
    if (entry?.hasAttribute('data-se-comments')) entry.setAttribute('data-se-comments', 'open');
    entry?.querySelector('[data-se-rate="comment"]')?.click();
    entry?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // The comments (or the invitation to be the first) between the actions and the box
  function fillComments(v) {
    const side = v.root.querySelector(`.${ROOT}-side`);
    side.querySelector(`:scope > .${ROOT}-comments`)?.remove();
    const label = side.querySelector(`:scope > .${ROOT}-label, :scope > .${ROOT}-empty`);
    const comments = commentsOf(v.entry);
    v.count = comments.childElementCount;
    if (v.count) {
      label.className = `${ROOT}-label`;
      label.textContent = SE.t('Comments');
      label.after(comments);
    } else {
      label.className = `${ROOT}-empty`;
      label.innerHTML = `<b>${esc(SE.t('No comments yet'))}</b><span>${esc(SE.t('Be the first to say something.'))}</span>`;
    }
  }

  async function post(v) {
    const field = v.root.querySelector(`.${ROOT}-field`);
    const text = field.value.trim();
    if (!text || v.sending) return;
    const thread = threadOf(v.entry);
    if (!thread) return replyInFeed(v);
    v.sending = true;
    v.root.querySelector(`.${ROOT}-reply`).setAttribute('data-busy', '');
    try {
      await thread.PostCommentToThread(text);
      field.value = '';
      sizeField(field);
    } catch { /* Steam refused the post: the text stays in the box to try again */ }
    v.sending = false;
    v.root.querySelector(`.${ROOT}-reply`)?.removeAttribute('data-busy');
    syncSend(v);
    waitForComment(v, 0);
  }

  // Steam fetches the thread again after a post; the copies follow once the feed shows the new one.
  // A few tries, 400 ms apart: the feed has no event for it
  function waitForComment(v, tries) {
    if (live.shotViewer !== v) return;
    if (commentCount(v.entry) > v.count) {
      fillComments(v);
      syncCounts(v);
      return;
    }
    if (tries < 10) v.wait = setTimeout(() => waitForComment(v, tries + 1), 400);
  }

  function sizeField(field) {
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, 160)}px`;
  }

  function syncSend(v) {
    const field = v.root.querySelector(`.${ROOT}-field`);
    v.root.querySelector(`.${ROOT}-send`).disabled = v.sending || !field.value.trim();
  }

  function viewerHtml(v) {
    const thumbs = v.shots
      .map((s, k) => `<button type="button" class="${ROOT}-thumb" data-i="${k}" aria-label="${esc(SE.t('Screenshot {n}', { n: k + 1 }))}"><img alt="" loading="lazy" src="${esc(s.urls.at(-1) || '')}"></button>`)
      .join('');
    return (
      `<div class="${ROOT}-stage">` +
      `<img class="${ROOT}-img" alt="">` +
      `<button type="button" class="${ROOT}-nav ${ROOT}-prev" aria-label="${esc(SE.t('Previous screenshot'))}"></button>` +
      `<button type="button" class="${ROOT}-nav ${ROOT}-next" aria-label="${esc(SE.t('Next screenshot'))}"></button>` +
      `<div class="${ROOT}-strip">${thumbs}</div>` +
      '</div>' +
      `<aside class="${ROOT}-side">` +
      `<div class="${ROOT}-head">` +
      (v.info.avatar
        ? `<img class="${ROOT}-av" alt="" src="${esc(v.info.avatar)}"${v.info.state ? ` data-se-fr-state="${esc(v.info.state)}"` : ''}>`
        : '') +
      `<div class="${ROOT}-who"><div class="${ROOT}-name">${esc(v.info.name)}</div><div class="${ROOT}-when"></div></div>` +
      `<button type="button" class="${ROOT}-close" aria-label="${esc(SE.t('Close'))}"></button>` +
      '</div>' +
      `<div class="${ROOT}-meta"><span class="${ROOT}-game"></span><button type="button" class="${ROOT}-open">${esc(SE.t('Open in Steam'))}</button></div>` +
      `<div class="${ROOT}-cap"></div>` +
      `<div class="${ROOT}-acts">` +
      `<button type="button" class="${ROOT}-act ${ROOT}-like">${ICON_LIKE}<span>${esc(SE.t('Like'))}</span><b></b></button>` +
      `<button type="button" class="${ROOT}-act ${ROOT}-comment">${ICON_COMMENT}<span>${esc(SE.t('Comment'))}</span><b></b></button>` +
      '</div>' +
      `<div class="${ROOT}-label">${esc(SE.t('Comments'))}</div>` +
      '</aside>'
    );
  }

  function openShotViewer(car, i) {
    close();
    const shots = ns.shotsOf(car);
    if (!shots.length) return ns.openShot(car, i);
    const entry = car.closest('[data-se-kind]');
    const root = own('div', ROOT);
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', SE.t('Screenshot'));
    // The frame at most 2560×1440 screen pixels, whatever the display scale: a 1440p screenshot
    // shows pixel for pixel (shot-viewer.css shrinks it in a smaller window)
    root.style.setProperty('--se-sv-max', `${Math.round(2560 / (window.devicePixelRatio || 1))}px`);
    const v = { root, car, entry, shots, i: Math.min(i, shots.length - 1), info: postInfo(entry), back: document.activeElement };
    root.innerHTML = viewerHtml(v);
    const side = root.querySelector(`.${ROOT}-side`);
    if (shots.length < 2) root.setAttribute('data-se-sv-one', '');
    // The box: a field that grows with its text, Post beside it once there is text (Enter posts,
    // Shift+Enter a new line)
    const reply = own('div', `${ROOT}-reply`);
    reply.innerHTML =
      `<textarea class="${ROOT}-field" rows="1" placeholder="${esc(SE.t('Add a comment…'))}" aria-label="${esc(SE.t('Add a comment'))}"></textarea>` +
      `<button type="button" class="${ROOT}-emo" aria-label="${esc(SE.t('Emoticons'))}"></button>` +
      `<button type="button" class="${ROOT}-send" aria-label="${esc(SE.t('Post'))}" disabled></button>`;
    // Steam's picker needs the feed's emoticon button; without one there is no way to open it
    if (!emoticonButton()) reply.querySelector(`.${ROOT}-emo`).hidden = true;
    side.append(reply);
    fillComments(v);
    const field = reply.querySelector(`.${ROOT}-field`);
    field.addEventListener('input', () => {
      sizeField(field);
      syncSend(v);
    });
    field.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      e.preventDefault();
      post(v);
    });
    // A picture that fails tries the next copy
    root.querySelector(`.${ROOT}-img`).addEventListener('error', (e) => {
      const next = e.target.__seUrls?.shift();
      if (next) e.target.src = next;
    });
    root.addEventListener('click', (e) => onClick(v, e));
    v.onKey = (e) => {
      // Typing a comment: the arrows move the caret, not the screenshot
      if (e.key !== 'Escape' && e.target.closest?.(`.${ROOT}-field`)) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') step(v, -1);
      else if (e.key === 'ArrowRight') step(v, 1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('keydown', v.onKey, true);
    document.body.append(root);
    live.shotViewer = v;
    show(v);
    // Focus inside the dialog for Esc and Tab, on the dialog itself: on ✕ its ring showed at every
    // open by mouse
    root.tabIndex = -1;
    root.focus({ preventScroll: true });
  }

  Object.assign(ns, { closeShotViewer: close, openShotViewer });
})(window.__se);
