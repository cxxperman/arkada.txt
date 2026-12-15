/*
 * The theme's video player, for trailers and a live broadcast in the game page viewer
 * (app/viewer.js).
 *
 *   const player = createPlayer(dom);
 *   stage.append(player.element);
 *   await player.load({ hls, mp4, poster, title, label, sound, onLost });   // true once its media is in
 *   // sound: { volume, muted, onChange(volume, muted) }, where a stream keeps its own (a live
 *   // broadcast's, shared with Steam's player); without it the player keeps the last one's
 *   player.status(text);   // a line over the video ('' clears it), as while it loads
 *   player.hold({ poster, label });   // no media yet: the poster, the spinner and "Loading…", no
 *                                      // controls, until load() (a live stream Steam is starting)
 *   player.unload();  player.destroy();
 *   createPlayer(dom, { onPip(on) })   // hears the video go into the browser's picture-in-picture
 *                                      // window and come back; player.paused() says if it's stopped
 *
 * Steam streams trailers as HLS (and DASH). HLS plays through hls.js (its classic build,
 * web/store/vendor/hls.min.js, added on first use), else natively where the browser can.
 * A plain MP4 / WebM plays as is. load() resolves false when nothing here can play the trailer,
 * and onLost() runs when one that was playing breaks and nothing else can take over, so the
 * caller can fall back to Steam's own player.
 *
 * Controls: play / pause, seek (with buffered range), time, mute + volume, quality (HLS levels,
 * "Auto" first), picture-in-picture (where the browser has it), fullscreen, and Stats: a panel
 * over the video of what the stream and the video report (resolution and frame rate, quality and
 * its bitrate, measured bandwidth, buffer ahead, behind live, dropped frames, codecs), opened by
 * its button, the I key or the player's right-click menu (Stats, picture-in-picture). A live stream (hls.js's live playlist, or the browser's endless
 * duration) adds back and ahead 15 s and Go live; its seek bar runs over what the stream keeps,
 * its time says how far behind the live edge it plays. Keys while the player has focus: Space / K play-pause, M mute,
 * F fullscreen, I stats, J / L back / forward 10 s. The bar fades out while playing and the pointer
 * rests; any movement brings it back.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  /**
   * hls.js, its classic (UMD) build: a plain script that sets window.Hls. Added only when a
   * trailer first needs it, resolved against this script, with its ?v=.
   */
  const VENDOR = '../vendor/hls.min.js';
  const SELF = document.currentScript?.src;
  /**
   * How long a source may stay silent (nothing arriving) before its metadata, until the next is
   * tried: one that is only slow keeps its turn. hls.js gets longer, as it retries on its own.
   */
  const QUIET_MS = 10000;
  const HLS_QUIET_MS = 30000;
  const IDLE_MS = 2200;
  const STEP_S = 10;
  const STATS_MS = 1000;
  const LIVE_STEP_S = 15;
  /** Within this of the live edge counts as live (hls.js's edge already sits a few segments back). */
  const EDGE_S = 5;

  /** hls.js, added once from the theme's vendor folder. */
  let hlsLibrary = null;

  const addVendor = () =>
    new Promise((resolve) => {
      if (window.Hls || !SELF) {
        resolve();
        return;
      }
      const url = new URL(VENDOR, SELF);
      url.search = new URL(SELF).search;
      const script = document.createElement('script');
      script.src = url.href;
      script.dataset.seFeature = 'hls';
      script.addEventListener('load', resolve, { once: true });
      script.addEventListener('error', resolve, { once: true });
      (document.head ?? document.documentElement).append(script);
    });

  const loadHls = () => {
    // A page with an AMD loader would take the build as a module instead: then window.Hls stays
    // unset and trailers use Steam's player, as when the file fails.
    hlsLibrary ??= addVendor().then(() => {
      if (window.Hls?.isSupported?.()) return window.Hls;
      console.warn('[Steam Enhanced] hls.js unavailable; trailers fall back to Steam\'s player');
      return null;
    });
    return hlsLibrary;
  };

  const time = (seconds) => {
    if (!Number.isFinite(seconds)) return '0:00';
    const s = Math.floor(seconds % 60);
    const m = Math.floor(seconds / 60) % 60;
    const h = Math.floor(seconds / 3600);
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  };

  const createPlayer = (dom, { onPip } = {}) => {
    const { el, scope, t } = dom;
    const life = scope();
    let hls = null;
    let ticket = 0;
    let waiting = null; // the source waited for (mediaReady): { alive(), done(ok) }
    let broken = null; // what a media error means for the source in the player

    const video = el('video', { class: 'se-player__video', playsInline: true, preload: 'metadata' });
    const button = (mod, label) => el('button', { class: `se-player__btn se-player__btn--${mod}`, type: 'button', 'aria-label': label, title: label });

    const play = button('play', t('Play'));
    const mute = button('mute', t('Mute'));
    const volume = el('input', { class: 'se-player__volume', type: 'range', min: '0', max: '1', step: '0.05', value: '1', 'aria-label': t('Volume') });
    const clock = el('span', { class: 'se-player__time', 'aria-hidden': 'true' });
    const seek = el('input', { class: 'se-player__seek', type: 'range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': t('Seek') });
    const quality = el('select', { class: 'se-player__quality', 'aria-label': t('Quality') });
    const full = button('full', t('Fullscreen'));
    const pip = button('pip', t('Picture-in-picture'));
    pip.hidden = !document.pictureInPictureEnabled;
    const statsButton = button('stats', t('Stats'));
    statsButton.setAttribute('aria-pressed', 'false');
    const statsRows = el('dl', { class: 'se-player__stats-rows' });
    const statsClose = el('button', { class: 'se-player__stats-close', type: 'button', 'aria-label': t('Close'), title: t('Close') });
    const stats = el('div', { class: 'se-player__stats', role: 'region', 'aria-label': t('Video stats'), hidden: true }, [
      el('div', { class: 'se-player__stats-head' }, [el('span', { text: t('Video stats') }), statsClose]),
      statsRows,
    ]);
    const menuStats = el('button', { class: 'se-player__menu-item', type: 'button', role: 'menuitemcheckbox', 'aria-checked': 'false' }, [t('Stats')]);
    const menuPip = el('button', { class: 'se-player__menu-item', type: 'button', role: 'menuitem', hidden: !document.pictureInPictureEnabled }, [t('Picture-in-picture')]);
    const menu = el('div', { class: 'se-player__menu', role: 'menu', hidden: true }, [menuStats, menuPip]);
    // A live stream's: 15 s back and ahead (the number on the button, as on Steam's), and back to the edge
    const step = (mod, label) => {
      const node = button(mod, label);
      node.append(el('span', { class: 'se-player__step', text: String(LIVE_STEP_S) }));
      return node;
    };
    const back = step('back', t.n(LIVE_STEP_S, 'Back {n} second', 'Back {n} seconds'));
    const ahead = step('ahead', t.n(LIVE_STEP_S, 'Ahead {n} second', 'Ahead {n} seconds'));
    const goLive = el('button', { class: 'se-player__live', type: 'button' });
    const big = button('big', t('Play'));
    const status = el('div', { class: 'se-player__status', role: 'status' });

    const bar = el('div', { class: 'se-player__bar' }, [
      seek,
      el('div', { class: 'se-player__row' }, [
        back,
        play,
        ahead,
        el('div', { class: 'se-player__sound' }, [mute, volume]),
        clock,
        goLive,
        el('span', { class: 'se-player__spacer' }),
        quality,
        statsButton,
        pip,
        full,
      ]),
    ]);
    const element = el('div', { class: 'se-player', tabIndex: 0, 'data-se-paused': '' }, [video, big, status, stats, menu, bar]);

    // Quality: the web's one dropdown (web/shared/select.js) over the <select>, which stays hidden
    // as its source
    const qualityMenu = window.__seWeb?.parts?.select?.enhanceSelect(dom, life, quality);
    const showQuality = (shown) => {
      quality.hidden = !shown;
      if (qualityMenu?.root) qualityMenu.root.hidden = !shown;
    };

    /* ---------- State → controls ---------- */

    const renderPlay = () => {
      const paused = video.paused;
      element.toggleAttribute('data-se-paused', paused);
      const label = paused ? t('Play') : t('Pause');
      play.setAttribute('aria-label', label);
      play.title = label;
    };

    /** What a live stream keeps, [start, end] in the video's time; null before it has any. */
    let live = false;
    const liveRange = () => {
      const kept = video.seekable;
      return kept.length ? [kept.start(0), kept.end(kept.length - 1)] : null;
    };
    const liveEdge = () => hls?.liveSyncPosition ?? liveRange()?.[1] ?? null;

    const setLive = (on) => {
      if (live === on) return;
      live = on;
      element.toggleAttribute('data-se-live', on);
      renderTime();
    };

    const renderLive = () => {
      const range = liveRange();
      const span = range ? Math.max(1, range[1] - range[0]) : 0;
      if (range && document.activeElement !== seek) {
        seek.value = String(Math.round(((video.currentTime - range[0]) / span) * 1000));
      }
      const buffered = video.buffered.length ? video.buffered.end(video.buffered.length - 1) : 0;
      seek.style.setProperty('--se-played', `${(Number(seek.value) / 10).toFixed(2)}%`);
      seek.style.setProperty('--se-buffered', range ? `${Math.min(100, ((buffered - range[0]) / span) * 100).toFixed(2)}%` : '0%');
      const edge = liveEdge();
      const behind = edge == null ? 0 : Math.max(0, edge - video.currentTime);
      const atEdge = behind < EDGE_S;
      element.toggleAttribute('data-se-edge', atEdge);
      clock.textContent = atEdge ? '' : `−${time(behind)}`;
      goLive.textContent = atEdge ? t('Live') : t('Go live');
    };

    const renderTime = () => {
      if (live) {
        renderLive();
        return;
      }
      const duration = video.duration;
      if (document.activeElement !== seek && Number.isFinite(duration) && duration > 0) {
        seek.value = String(Math.round((video.currentTime / duration) * 1000));
      }
      const buffered = video.buffered.length ? video.buffered.end(video.buffered.length - 1) : 0;
      seek.style.setProperty('--se-played', `${(Number(seek.value) / 10).toFixed(2)}%`);
      seek.style.setProperty('--se-buffered', Number.isFinite(duration) && duration > 0 ? `${((buffered / duration) * 100).toFixed(2)}%` : '0%');
      clock.textContent = `${time(video.currentTime)} / ${time(duration)}`;
    };

    const renderSound = () => {
      const silent = video.muted || video.volume === 0;
      element.toggleAttribute('data-se-muted', silent);
      const label = silent ? t('Unmute') : t('Mute');
      mute.setAttribute('aria-label', label);
      mute.title = label;
      volume.value = String(video.muted ? 0 : video.volume);
      volume.style.setProperty('--se-level', `${Number(volume.value) * 100}%`);
    };

    const setStatus = (text) => {
      status.textContent = text;
      status.hidden = !text;
    };

    /** HLS levels as the quality menu: "Auto", then each height, highest first. */
    const renderLevels = () => {
      const levels = hls?.levels ?? [];
      showQuality(levels.length >= 2);
      if (levels.length < 2) return;
      const options = levels
        .map((level, i) => ({ i, height: level.height || 0 }))
        .filter((level) => level.height)
        .sort((a, b) => b.height - a.height);
      quality.replaceChildren(
        el('option', { value: '-1', text: t('Auto') }),
        ...options.map((level) => el('option', { value: String(level.i), text: `${level.height}p` })),
      );
      quality.value = String(hls.autoLevelEnabled ? -1 : hls.currentLevel);
      qualityMenu?.();
    };

    /* ---------- Controls → video ---------- */

    const toggle = () => (video.paused ? video.play().catch(() => {}) : video.pause());
    const toggleFull = () => (document.fullscreenElement === element ? document.exitFullscreen() : element.requestFullscreen?.());

    life.listen(play, 'click', toggle);
    life.listen(big, 'click', toggle);
    life.listen(video, 'click', toggle);
    life.listen(video, 'dblclick', toggleFull);
    life.listen(full, 'click', toggleFull);
    life.listen(pip, 'click', () => {
      if (document.pictureInPictureElement === video) document.exitPictureInPicture().catch(() => { /* already out */ });
      else video.requestPictureInPicture?.().catch(() => { /* refused (no media yet): stays in place */ });
    });
    for (const [type, on] of [['enterpictureinpicture', true], ['leavepictureinpicture', false]]) {
      life.listen(video, type, () => {
        element.toggleAttribute('data-se-pip', on);
        onPip?.(on);
      });
    }
    life.listen(mute, 'click', () => {
      if (video.muted || video.volume === 0) {
        video.muted = false;
        if (video.volume === 0) video.volume = 0.5;
      } else {
        video.muted = true;
      }
    });
    life.listen(volume, 'input', () => {
      video.volume = Number(volume.value);
      video.muted = video.volume === 0;
    });
    life.listen(seek, 'input', () => {
      const range = live ? liveRange() : null;
      if (range) video.currentTime = range[0] + (Number(seek.value) / 1000) * (range[1] - range[0]);
      else if (!live && Number.isFinite(video.duration)) video.currentTime = (Number(seek.value) / 1000) * video.duration;
      renderTime();
    });
    const jump = (seconds) => {
      const range = liveRange();
      const to = video.currentTime + seconds;
      video.currentTime = range ? Math.min(Math.max(to, range[0]), liveEdge() ?? range[1]) : to;
    };
    life.listen(back, 'click', () => jump(-LIVE_STEP_S));
    life.listen(ahead, 'click', () => jump(LIVE_STEP_S));
    life.listen(goLive, 'click', () => {
      const edge = liveEdge();
      if (edge != null) video.currentTime = edge;
      start();
    });
    life.listen(quality, 'change', () => {
      if (hls) hls.currentLevel = Number(quality.value); // -1: back to automatic
    });

    for (const type of ['play', 'pause', 'ended']) life.listen(video, type, renderPlay);
    for (const type of ['timeupdate', 'durationchange', 'progress', 'seeked', 'loadedmetadata']) life.listen(video, type, renderTime);
    // The browser's own HLS gives a live stream an endless duration
    life.listen(video, 'loadedmetadata', () => {
      if (video.duration === Infinity) setLive(true);
    });
    life.listen(video, 'volumechange', renderSound);
    let onSound = null; // the loaded source's sound keeper
    life.listen(video, 'volumechange', () => onSound?.(video.volume, video.muted));
    life.listen(video, 'waiting', () => element.setAttribute('data-se-waiting', ''));
    for (const type of ['playing', 'canplay', 'pause']) life.listen(video, type, () => element.removeAttribute('data-se-waiting'));
    life.listen(document, 'fullscreenchange', () => element.toggleAttribute('data-se-full', document.fullscreenElement === element));

    /* Keys while focus is in the player (the viewer keeps ← / → for stepping between trailers). */
    life.listen(element, 'keydown', (event) => {
      if (event.target === volume || event.target === seek || event.target === quality) return;
      if (event.target.closest?.('.se-player__menu, .se-player__stats')) return; // their buttons take their own keys

      const key = event.key.toLowerCase();
      if (key === ' ' || key === 'k') toggle();
      else if (key === 'm') mute.click();
      else if (key === 'f') toggleFull();
      else if (key === 'i') showStats(stats.hidden);
      else if (key === 'j') video.currentTime = Math.max(0, video.currentTime - STEP_S);
      else if (key === 'l') video.currentTime = Math.min(video.duration || Infinity, video.currentTime + STEP_S);
      else return;
      event.preventDefault();
      event.stopPropagation();
    });

    /* ---------- Stats ---------- */

    const locale = window.__seI18n?.locale;
    const unit = (name, digits) => new Intl.NumberFormat(locale, { style: 'unit', unit: name, unitDisplay: 'short', maximumFractionDigits: digits });
    const secondsOf = unit('second', 1);
    const rateOf = unit('megabit-per-second', 2);
    const countOf = new Intl.NumberFormat(locale);

    /** The rows: only what the source reports (a file has no levels, a trailer no live edge) */
    const readStats = () => {
      const rows = [];
      const add = (label, value) => {
        if (value) rows.push([label, value]);
      };
      const level = hls?.levels?.[hls.currentLevel];
      if (video.videoWidth) {
        const fps = Math.round(level?.frameRate || Number(level?.attrs?.['FRAME-RATE']) || 0);
        add(t('Resolution'), `${video.videoWidth}×${video.videoHeight}${fps ? ` · ${t('{fps} fps', { fps })}` : ''}`);
      }
      if (level) {
        const name = [level.height ? `${level.height}p` : '', hls.autoLevelEnabled ? `(${t('Auto')})` : ''].filter(Boolean).join(' ');
        add(t('Quality'), [name, level.bitrate ? rateOf.format(level.bitrate / 1e6) : ''].filter(Boolean).join(' · '));
      }
      if (hls && Number.isFinite(hls.bandwidthEstimate)) add(t('Bandwidth'), rateOf.format(hls.bandwidthEstimate / 1e6));
      if (video.readyState) {
        let aheadS = 0;
        for (let i = 0; i < video.buffered.length; i += 1) {
          if (video.buffered.start(i) <= video.currentTime + 0.1 && video.buffered.end(i) >= video.currentTime) aheadS = video.buffered.end(i) - video.currentTime;
        }
        add(t('Buffer'), secondsOf.format(aheadS));
      }
      const edge = live ? liveEdge() : null;
      if (edge != null) add(t('Behind live'), secondsOf.format(Math.max(0, edge - video.currentTime)));
      const frames = video.getVideoPlaybackQuality?.();
      if (frames?.totalVideoFrames) {
        add(t('Dropped frames'), t('{dropped} of {total}', { dropped: countOf.format(frames.droppedVideoFrames), total: countOf.format(frames.totalVideoFrames) }));
      }
      add(t('Codecs'), [level?.videoCodec, level?.audioCodec].filter(Boolean).join(' · '));
      return rows;
    };
    const renderStats = () => {
      statsRows.replaceChildren(...readStats().flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { text: value })]));
    };

    let statsTimer = 0;
    const showStats = (open) => {
      stats.hidden = !open;
      statsButton.setAttribute('aria-pressed', String(open));
      clearInterval(statsTimer);
      statsTimer = 0;
      if (!open) return;
      renderStats();
      // No event tells of a new bandwidth estimate or dropped frames: read once a second while shown
      statsTimer = setInterval(renderStats, STATS_MS);
    };
    life.add(() => clearInterval(statsTimer));
    life.listen(statsButton, 'click', () => showStats(stats.hidden));
    life.listen(statsClose, 'click', () => {
      showStats(false);
      element.focus({ preventScroll: true });
    });

    /* The right-click menu, at the pointer, kept inside the player (the bar keeps the browser's own) */
    const closeMenu = () => {
      menu.hidden = true;
    };
    life.listen(element, 'contextmenu', (event) => {
      if (event.target.closest?.('.se-player__bar, .se-player__menu')) return;
      event.preventDefault();
      menuStats.setAttribute('aria-checked', String(!stats.hidden));
      menu.hidden = false;
      // Read on the click itself, once: the player's box and the menu's size
      const box = element.getBoundingClientRect();
      const x = Math.min(event.clientX - box.left, box.width - menu.offsetWidth - 8);
      const y = Math.min(event.clientY - box.top, box.height - menu.offsetHeight - 8);
      menu.style.setProperty('--se-menu-x', `${Math.max(8, x)}px`);
      menu.style.setProperty('--se-menu-y', `${Math.max(8, y)}px`);
      menuStats.focus({ preventScroll: true });
    });
    life.listen(menuStats, 'click', () => {
      closeMenu();
      showStats(stats.hidden);
      element.focus({ preventScroll: true });
    });
    life.listen(menuPip, 'click', () => {
      closeMenu();
      pip.click();
    });
    life.listen(menu, 'keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation(); // the viewer's Esc waits for the next press
      closeMenu();
      element.focus({ preventScroll: true });
    });
    life.listen(document, 'pointerdown', (event) => {
      if (!menu.hidden && !menu.contains(event.target)) closeMenu();
    }, true);

    /* The bar rests out of sight while playing and the pointer is still. */

    let idle = 0;
    const wake = () => {
      element.removeAttribute('data-se-idle');
      clearTimeout(idle);
      idle = setTimeout(() => {
        if (!video.paused && !bar.matches(':hover, :focus-within')) element.setAttribute('data-se-idle', '');
      }, IDLE_MS);
    };
    life.listen(element, 'pointermove', wake);
    life.listen(element, 'keydown', wake);
    life.listen(video, 'play', wake);
    life.add(() => clearTimeout(idle));

    /* ---------- Loading ---------- */

    life.listen(video, 'error', () => broken?.());

    const start = () => video.play().catch(() => renderPlay()); // autoplay may be refused: the big play button stays

    const dropSource = () => {
      const old = hls;
      hls = null; // before destroy(): whatever it still reports belongs to no one
      broken = null;
      old?.destroy();
      showQuality(false);
    };

    const unload = () => {
      ticket += 1;
      dropSource();
      waiting?.done(false);
      setLive(false);
      video.pause();
      video.removeAttribute('src');
      video.removeAttribute('poster');
      video.load();
      setStatus('');
      element.removeAttribute('data-se-held');
      element.removeAttribute('data-se-waiting');
      renderPlay();
      renderTime();
    };

    /** Nothing to play yet: the poster under the spinner, its words in the status line */
    const hold = ({ poster, label } = {}) => {
      unload();
      if (poster) video.poster = poster;
      if (label) element.setAttribute('aria-label', label);
      element.setAttribute('data-se-held', '');
      element.setAttribute('data-se-waiting', '');
      setStatus(t('Loading…'));
    };

    /** True once the source's metadata is in; false when done(false) ends it or nothing arrives for `quiet` ms. */
    const mediaReady = (quiet) =>
      new Promise((resolve) => {
        const wait = scope();
        let timer = 0;
        const done = (ok) => {
          if (!wait.alive) return;
          wait.destroy();
          waiting = null;
          resolve(ok);
        };
        const alive = () => {
          clearTimeout(timer);
          timer = setTimeout(() => done(false), quiet);
        };
        wait.add(() => clearTimeout(timer));
        wait.listen(video, 'loadedmetadata', () => done(true));
        wait.listen(video, 'progress', alive);
        waiting = { alive, done };
        alive();
      });

    /** A file (or the browser's own HLS) as the source. `lost(at, going)`: it broke after it was ready. */
    const openFile = (url, lost) => {
      broken = () => {
        const at = video.currentTime;
        const going = !video.paused;
        broken = null;
        if (waiting) waiting.done(false);
        else lost(at, going);
      };
      const ready = mediaReady(QUIET_MS);
      video.src = url;
      return ready;
    };

    /**
     * A stream through hls.js. A fatal error gets one try at recovery per kind (the network: load
     * on; the media: hls.js re-attaches and carries on from where it was), then the source is given up.
     */
    const openStream = async (manifest, mine, lost) => {
      const Hls = await loadHls();
      if (!Hls || mine !== ticket) return false;
      const { Events, ErrorTypes } = Hls;
      const stream = new Hls({ capLevelToPlayerSize: true, startLevel: -1 });
      hls = stream;
      const tried = new Set();
      let kept = 0; // where a media recovery left off, until the video is back there

      const recover = (type, at, going) => {
        if (tried.has(type)) return false;
        tried.add(type);
        const parsed = stream.levels?.length > 0;
        if (type === ErrorTypes.NETWORK_ERROR) {
          if (parsed) stream.startLoad();
          else stream.loadSource(manifest);
        } else if (type === ErrorTypes.MEDIA_ERROR && parsed) {
          kept = at;
          stream.recoverMediaError();
          if (going) start(); // re-attaching pauses the video
        } else return false;
        waiting?.alive();
        return true;
      };
      const fail = (type) => {
        if (hls !== stream) return;
        const at = video.currentTime || kept;
        const going = !video.paused;
        if (recover(type, at, going)) return;
        dropSource();
        if (waiting) waiting.done(false);
        else lost(at, going);
      };

      broken = () => fail(ErrorTypes.MEDIA_ERROR);
      stream.on(Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        console.warn('[Steam Enhanced] trailer stream failed:', data.type, data.details);
        fail(data.type);
      });
      stream.on(Events.MANIFEST_PARSED, renderLevels);
      // A live playlist: the live controls; each refresh moves the edge, so the time follows it
      // while paused too (no timeupdate then)
      stream.on(Events.LEVEL_LOADED, (_, data) => {
        if (hls !== stream) return;
        if (data.details?.live) setLive(true);
        if (live) renderTime();
      });
      stream.on(Events.LEVEL_SWITCHED, () => {
        if (quality.value !== '-1') {
          quality.value = String(stream.currentLevel);
          qualityMenu?.();
        }
      });
      for (const event of [Events.MANIFEST_LOADED, Events.LEVEL_LOADED, Events.FRAG_LOADING, Events.FRAG_LOADED]) {
        stream.on(event, () => waiting?.alive());
      }

      const ready = mediaReady(HLS_QUIET_MS);
      stream.loadSource(manifest);
      stream.attachMedia(video);
      const ok = await ready;
      if (!ok && hls === stream) dropSource();
      return ok && mine === ticket;
    };

    /**
     * Load a trailer and start it. Order: hls.js (adaptive, with the quality menu), the
     * browser's own HLS where it claims it (Chromium can answer "maybe" yet never load, so it is
     * timed out), then MP4 / WebM. Resolves true once a source's media is in, false when nothing
     * here can play it. A source that breaks later hands over to the next one, from where it was;
     * with none left, onLost().
     */
    const load = async ({ hls: manifest, mp4, poster, title, label, sound, onLost } = {}) => {
      unload();
      const mine = ticket;
      onSound = null; // set after its own values, so they aren't written back
      if (sound) {
        if (Number.isFinite(sound.volume)) video.volume = Math.min(1, Math.max(0, sound.volume));
        if (typeof sound.muted === 'boolean') video.muted = sound.muted;
        onSound = sound.onChange ?? null;
      }

      if (poster) video.poster = poster;
      element.setAttribute('aria-label', label ?? (title ? t('Trailer: {title}', { title }) : t('Trailer')));

      const sources = [];
      const next = async (at, going) => {
        setStatus(t('Loading…'));
        while (sources.length) {
          const ok = await sources.shift()();
          if (mine !== ticket) return false;
          if (!ok) continue;
          setStatus('');
          renderSound();
          if (at > 0) video.currentTime = at;
          if (going) start();
          return true;
        }
        dropSource();
        setStatus('');
        return false;
      };
      const lost = async (at, going) => {
        const ok = await next(at, going);
        if (!ok && mine === ticket) onLost?.();
      };

      if (manifest) {
        sources.push(() => openStream(manifest, mine, lost));
        if (video.canPlayType('application/vnd.apple.mpegurl')) sources.push(() => openFile(manifest, lost));
      }
      if (mp4) sources.push(() => openFile(mp4, lost));
      return next(0, true);
    };

    renderPlay();
    renderTime();
    renderSound();
    showQuality(false);
    setStatus('');

    return {
      element,
      load,
      unload,
      focus: () => element.focus({ preventScroll: true }),
      status: setStatus,
      hold,
      paused: () => video.paused,
      destroy() {
        unload();
        life.destroy();
        element.remove();
      },
    };
  };

  web.parts.player = { createPlayer };
})();
