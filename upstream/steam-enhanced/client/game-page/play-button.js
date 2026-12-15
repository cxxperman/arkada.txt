/*
 * Game page › the main button (Play, Install, Stop…), a face in its action's colour: an icon and
 * Steam's word, over the game's state (ready: when it was last played) (play-button.css).
 * Steam's status line moves into the button: its detail becomes the value and its progress fills
 * the face. Steam's button stays the button (its click, focus, words and right-click menu);
 * the theme marks it (data-se-pb-tone, -icon, -still) and adds the icon, label and value.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { own } = ns;
  const { live } = ns;
  const { C, mark, t, unmark } = SE;

  const CONTAINER = `.${C.PlayButtonContainer}`;
  const BUTTON = `.${C.ButtonChild_PlayButton}`;
  const THROBBER = `.${C.ThrobberContainer}`;
  const ROW = `.${C.AchievementCountLabel_Row}`;
  const IN_PAGE = `.${C.InPage}`; // the page's play bar; the compact bar is outside it
  const COMPACT = C.StickyHeader; // the compact bar, shown once the page scrolls past
  const STATUS = `.${C.StatusAndStats} > .${C.DetailsSection}`;
  // Steam's word in the button, and the status line's parts
  const TEXT = `.${C.ButtonText}`;
  const STATUS_WORD = `.${C.DetailsSectionStatus}`;
  const STATUS_EXTRA = `.${C.DetailsSectionExtra}`;
  const PROGRESS_FILL = `.${C.DetailsProgressBar}`;
  const SPACE = `[data-se-stat="space"] .${C.PlayBarDetailLabel}`;
  const STAT_ITEM = `.${C.GameStatsSection} > *`;
  const FACE = 'se-pb';
  // A launch Steam has just started (busy, the game's last played time within this): the play colour
  const LAUNCH_MS = 120000;
  // A value longer than this is cut short in the button (one width, play-button.css): its whole text as a tip
  const LONG = 18;
  const tipped = new Map(); // a button's text → its tip's bucket (the page's button and the compact bar's)
  // Steam's display_status (EDisplayStatus, sp.js) for work that removes rather than adds:
  // Uninstalling (2), Terminating (36). Grey, as nothing comes of it to play.
  const GREY_STATUS = new Set([2, 36]);

  const textOf = (el) => el?.textContent.replace(/\s+/g, ' ').trim() || '';

  // Steam's status line beside the button: its word, its detail and its progress (0 to 1, or null)
  function statusOf(container) {
    const section = container.closest(ROW)?.querySelector(STATUS);
    if (!section) return null;
    const fill = section.querySelector(PROGRESS_FILL);
    const at = parseFloat(fill?.style.width);
    return {
      kind: section.dataset.seStatus || 'info',
      word: textOf(section.querySelector(STATUS_WORD)),
      detail: textOf(section.querySelector(STATUS_EXTRA)),
      at: Number.isFinite(at) ? Math.max(0, Math.min(1, at / 100)) : null,
    };
  }

  // The colour (tone) and glyph for the button's state, and whether there is anything to press
  function lookOf(container, button, status, overview) {
    if (container.matches('[data-se-action="stop"]')) return ['stop', 'stop', false];
    if (container.matches(`.${C.Green}`)) return ['play', 'play', false];
    if (button.querySelector(THROBBER)) {
      const launching = Date.now() - (overview?.rt_last_time_played || 0) * 1000 < LAUNCH_MS;
      const grey = status?.kind === 'blocked' || GREY_STATUS.has(overview?.selected_per_client_data?.display_status);
      return [launching ? 'play' : grey ? 'neutral' : 'install', 'spin', true];
    }
    if (container.matches(`.${C.Disabled}`)) return ['neutral', 'block', true];
    // A failed update or download (DownloadFailed, UpdateFailed): red, pressing retries
    if (status?.kind === 'error') return ['error', 'refresh', false];
    // Cloud error or out of date (CloudError, CloudOutOfDate): amber, a problem to look at
    if (status?.kind === 'cloud') return ['warn', 'warning', false];
    if (status?.kind === 'paused') return ['install', 'play', false];
    if (status?.kind === 'queued') return ['install', 'clock', false];
    if (status?.kind === 'busy') return ['install', 'pause', false];
    // Not installed: Steam draws Space Required in the stats (play-bar.js marks it); else Update
    const missing = status?.kind === 'required' || Boolean(container.closest(ROW)?.querySelector(SPACE));
    return ['install', missing ? 'install' : 'refresh', false];
  }

  /*
   * A download's place in the value, short (the button is one narrow width): from Steam's download
   * feed (SE.downloadFeed). Paused: "46% · 63.5 GB left" (the percentage Steam's, as the face shows
   * it; the bytes the feed's). Downloading (this game the active one): "12.4 MB/s · 1 min". '' leaves
   * Steam's detail.
   */
  function pausedValue(status, overview) {
    const feed = SE.downloadFeed;
    const appid = Number(overview?.appid);
    const item = feed?.queue().find((it) => Number(it.appid) === appid);
    const { done = 0, total = 0 } = feed?.bytesOf(item) || {};
    const at = status.at ?? (total ? done / total : null);
    if (at == null) return '';
    const left = total > done ? ` · ${t('{size} left', { size: SE.bytes(total - done, { short: true }) })}` : '';
    return `${Math.floor(at * 100)}%${left}`;
  }

  function downloadValue(overview) {
    const feed = SE.downloadFeed;
    const now = feed?.overview;
    if (!now || now.paused || Number(now.update_appid) !== Number(overview?.appid)) return '';
    const rate = Number(now.update_network_bytes_per_second) || 0;
    // The time alone: the speed beside it says it's still going
    const left = feed.timeLeft(Number(now.overall_estimated_time_remaining_sec ?? now.update_seconds_remaining) || 0, { bare: true });
    return [rate ? feed.speed(rate) : '', left].filter(Boolean).join(' · ');
  }

  function valueOf(container, label, status, overview, tone) {
    if (status?.kind === 'paused') {
      const paused = pausedValue(status, overview);
      if (paused) return paused;
    }
    if (status?.kind === 'busy') {
      const downloading = downloadValue(overview);
      if (downloading) return downloading;
    }
    // Short, as the rest (the button is one narrow width): Steam's own line for it runs long
    if (status?.kind === 'queued') return t('In queue');
    if (status) {
      if (status.detail) return status.detail;
      return status.word && status.word !== label ? status.word : '';
    }
    if (tone === 'stop') {
      const rt = overview?.rt_last_time_played;
      return rt ? t('Started {time}', { time: new Date(rt * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }) : '';
    }
    return '';
  }

  // With no state from Steam: a ready game's last play, a game to install its size (Steam's Space
  // Required, also a stat), so the small word never stands alone
  function restingValue(container, overview, tone, glyph, still) {
    if (still) return '';
    if (tone === 'play' && glyph === 'play') return lastPlayedValue(overview);
    // Not while Steam still says "Loading…" (held by play-bar.js)
    if (glyph === 'install') return textOf(container.closest(ROW)?.querySelector(`${SPACE}:not([data-se-loading])`));
    return '';
  }

  // The stat the button's value repeats (Last Played, Space Required: play-bar.js's kinds) out of
  // the page's play bar while the button says it (play-button.css): its item in the stats row (a
  // clickable one's button, else the stat), so no empty wrapper keeps its gap; the other one back
  function sayInButton(container, kind) {
    const row = container.closest(ROW);
    if (!row) return;
    const stat = kind ? row.querySelector(`[data-se-stat="${kind}"]`) : null;
    const item = stat?.closest(STAT_ITEM) || stat;
    for (const el of row.querySelectorAll('[data-se-pb-said]')) if (el !== item) unmark(el, 'data-se-pb-said');
    if (item) mark(item, 'data-se-pb-said');
  }

  // A ready game's value, short: "Played today", "Played 3 days ago", "Never played" (also Home's)
  function lastPlayedValue(overview) {
    const rt = Number(overview?.rt_last_time_played) || 0;
    if (!rt) return t('Never played');
    const day = SE.day(rt, { recent: true });
    if (day === t('Today')) return t('Played today');
    if (day === t('Yesterday')) return t('Played yesterday');
    return t('Played {day}', { day });
  }

  // The icon: a glyph, or the spinner
  function iconOf(button) {
    let icon = button.querySelector(`:scope > .${FACE}-icon`);
    if (!icon) {
      icon = own('span', `${FACE}-icon`);
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = '<i class="se-pb-glyph"></i><i class="se-pb-spin se-spin-arc"></i>';
    }
    return icon;
  }

  function textBox(button) {
    let box = button.querySelector(`:scope > .${FACE}-text`);
    if (!box) {
      box = own('span', `${FACE}-text`);
      box.append(own('span', `${FACE}-label`), own('span', `${FACE}-value`));
    }
    return box;
  }

  function fallbackLabel(button) {
    const clone = button.cloneNode(true);
    for (const el of clone.querySelectorAll(`.${FACE}-icon, .${FACE}-text`)) el.remove();
    return textOf(clone);
  }

  function placeFace(container) {
    const button = container.querySelector(BUTTON);
    if (!button) return;
    const overview = SE.appOf(container);
    const status = statusOf(container);
    const [tone, glyph, still] = lookOf(container, button, status, overview);
    const label = textOf(button.querySelector(TEXT)) || status?.word || fallbackLabel(button);
    const steamValue = valueOf(container, label, status, overview, tone);
    const resting = steamValue ? '' : restingValue(container, overview, tone, glyph, still);
    const value = steamValue || resting;
    // The compact bar shows the word alone: its stats keep theirs
    if (container.closest(IN_PAGE)) sayInButton(container, resting ? (glyph === 'install' ? 'space' : 'last') : '');

    mark(container, 'data-se-pb-tone', tone);
    mark(container, 'data-se-pb-icon', glyph);
    if (still) mark(container, 'data-se-pb-still');
    else unmark(container, 'data-se-pb-still');

    const icon = iconOf(button);
    const ring = status?.at != null && glyph !== 'spin';
    // On the container: Steam's button inside paints the progress on its face (play-button.css)
    SE.cssVar(container, '--se-pb-at', ring ? status.at : null);
    const box = textBox(button);
    SE.setText(box.querySelector(`:scope > .${FACE}-label`), label);
    // By its class: the tip's own node goes last in the box (SE.nativeTips), and read as the value
    // it never matched, so every pass rewrote the tip, and its change ran the next pass (~8 a second)
    const valueEl = box.querySelector(`:scope > .${FACE}-value`);
    if (valueEl.textContent !== value) {
      valueEl.textContent = value;
      tipLong(box, value);
    }
    // Appended last: React inserts its own children before ours
    if (button.lastElementChild !== box || box.previousElementSibling !== icon) button.append(icon, box);
  }

  // Steam's own tip with the whole value, on the text (not the button: the tip's host would
  // follow ours there and the order check above would move them every pass): a long one, cut
  // short in the button (the page's and the compact bar's alike)
  function tipLong(box, value) {
    for (const [el, bucket] of tipped) {
      if (el !== box && el.isConnected) continue;
      live.pbTips?.drop(bucket);
      tipped.delete(el);
    }
    if (!value || value.length <= LONG) return;
    live.pbTips ??= SE.nativeTips({ direction: 'top' });
    const bucket = [];
    tipped.set(box, bucket);
    live.pbTips.tip(box, value, { bucket });
  }

  // The game page's two bars only: Steam's Play button elsewhere (a Downloads row) keeps its own
  // face (client/downloads/downloads-buttons.css)
  function placePlayButton() {
    for (const container of document.querySelectorAll(CONTAINER)) {
      if (container.closest(`${IN_PAGE}, .${COMPACT}`)) placeFace(container);
    }
  }

  Object.assign(ns, { placePlayButton, lastPlayedValue });
})(window.__se);
