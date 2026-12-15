/*
 * A game page's live broadcast in the theme's viewer (app/viewer.js) and player (app/player.js,
 * hls.js), opened by the hero's LIVE chip (app/hero.js).
 *
 *   const live = createLive(dom);
 *   live.open({ title, onFail });   // onFail: no stream here, or hls.js can't play it
 *                                            // (the caller falls back to Steam's own player)
 *   live.destroy();
 *
 * The stream as Steam's own player gets it (broadcastwatchstore chunk): the page's streamers (the
 * first shown, as Steam's bar shows it; with two or more, a dropdown of them in the title's place)
 * from #application_config's data-broadcast_available_for_page, or,
 * as on a game page, which leaves it out, broadcast/ajaxgetstreamersforpage; then
 * CHAT_BASE_URL broadcast/getbroadcastmpd/ (Steam's viewer token kept in localStorage
 * broadcastSettings, as Steam keeps it, with its volume and mute, nVolume and bMuted, which the
 * player starts from and keeps there, so both players share them) gives the HLS address;
 while it plays, broadcast/heartbeat/
 * every heartbeat_interval keeps the viewer counted, broadcast/getbroadcastinfo/ every
 * update_interval its title, viewers and whether it's still on, and broadcast/stopwatching/ ends
 * it. The viewer opens at once, the player held on the stream's still (Steam's list's
 * thumbnail_http_address) while Steam starts the stream; a stream that breaks after it played is
 * asked for again, as Steam's player does (up to RECONNECTS times an opening), the player's status
 * line saying what Steam answers (starting, not started yet, waiting for the broadcaster, ended);
 * one hls.js can't play at all, or that can't be had again, goes to Steam's player. The header:
 * LIVE and the title, then the viewers,
 Share (copies the broadcast's Community address), Pop out (opens it)
 * and Chat, which shows or hides the chat beside the video (app/broadcast-chat.js), running only
 * while it shows. Whether it shows is kept (localStorage se-live-chat).
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  /** Steam's watch location for a store page's broadcast (broadcast_embeddable's) */
  const WATCH_LOCATION = 6;
  /** How long Steam waits for a stream that's still starting before it gives up */
  const WAIT_MS = 60000;
  /** Times a dropped stream is asked for again before Steam's player takes over */
  const RECONNECTS = 3;
  const COPIED_MS = 2000;
  const CHAT_KEY = 'se-live-chat';

  const pageData = (name) => {
    try {
      return JSON.parse(document.getElementById('application_config')?.dataset[name] ?? 'null');
    } catch {
      return null; /* unreadable: no stream here */
    }
  };

  /**
   * The page's streamers, in Steam's order (its bar shows the first): [{ steamid (64-bit; from an
   * account ID in the public universe when only that is given), thumbnail (the stream's still),
   * title (the broadcast's, '' when it has none), viewers }].
   */
  const streamersOf = async (config) => {
    let list = pageData('broadcast_available_for_page');
    const appid = /\/app\/(\d+)/.exec(location.pathname)?.[1];
    if (!list && appid) {
      try {
        const url = new URL('broadcast/ajaxgetstreamersforpage', config.STORE_BASE_URL ?? location.origin);
        url.search = new URLSearchParams({ appid, cc: config.COUNTRY ?? '', l: config.LANGUAGE ?? '' });
        const response = await fetch(url, { credentials: 'same-origin' });
        list = response.ok ? await response.json() : null;
      } catch {
        list = null; /* offline or refused: no stream here */
      }
    }
    return (list?.filtered ?? []).map((one) => {
      const id = one?.steamid ?? one?.broadcaststeamid ?? (one?.accountid ? 76561197960265728n + BigInt(one.accountid) : null);
      return id ? {
        steamid: String(id),
        thumbnail: one.thumbnail_http_address ?? '',
        title: String(one.store_title || one.title || ''),
        viewers: Number(one.viewer_count) || 0,
      } : null;
    }).filter(Boolean);
  };

  const SETTINGS = 'broadcastSettings';
  const viewerToken = () => {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS) ?? 'null')?.ulViewerToken || '0';
    } catch {
      return '0'; /* storage refused: Steam's default */
    }
  };
  /** Steam's broadcast settings with some changed, the rest kept */
  const keepSettings = (changes) => {
    try {
      const settings = JSON.parse(localStorage.getItem(SETTINGS) ?? 'null') ?? {};
      if (Object.entries(changes).every(([key, value]) => settings[key] === value)) return;
      localStorage.setItem(SETTINGS, JSON.stringify({ ...settings, ...changes }));
    } catch { /* storage refused: Steam's player keeps its own */ }
  };
  const keepToken = (token) => keepSettings({ ulViewerToken: token });
  /** The volume and mute Steam's player keeps (nVolume 0 to 1, bMuted), shared with it */
  const broadcastSound = () => {
    let settings = null;
    try {
      settings = JSON.parse(localStorage.getItem(SETTINGS) ?? 'null');
    } catch { /* storage refused: the player's own */ }
    return {
      volume: Number(settings?.nVolume),
      muted: typeof settings?.bMuted === 'boolean' ? settings.bMuted : undefined,
      onChange: (volume, muted) => keepSettings({ nVolume: volume, bMuted: muted }),
    };
  };

  /**
   * One watch of the stream: start({ patient, streamer }) → { state: 'ready', hls, watchURL, steamid,
   * broadcastid }, { state: 'ended' } or null; stop() ends it. onWait(kind) hears each answer still
   * waiting ('waiting', 'waiting_for_start', 'waiting_for_reconnect'); patient waits past
   * WAIT_MS for a broadcast that hasn't started or is reconnecting (while the viewer is open).
   */
  const createSession = (onInfo, onWait) => {
    const config = pageData('config') ?? {};
    const base = config.CHAT_BASE_URL;
    let steamid = null;
    let stopped = false;
    let watching = null; // { steamid, broadcastid, viewertoken } once ready
    const timers = new Set();
    const later = (ms, fn) => {
      const id = setTimeout(() => {
        timers.delete(id);
        if (!stopped) fn();
      }, ms);
      timers.add(id);
    };

    const get = async (path, params, credentials) => {
      try {
        const url = new URL(path, base);
        for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
        const response = await fetch(url, { credentials: credentials ? 'include' : 'same-origin' });
        return response.ok ? await response.json() : null;
      } catch {
        return null; /* offline or refused: the caller treats it as no answer */
      }
    };
    const post = (path, fields) => {
      const body = new FormData();
      for (const [key, value] of Object.entries(fields)) body.append(key, String(value));
      fetch(new URL(path, base), { method: 'POST', body }).catch(() => { /* a missed beat: the next one counts */ });
    };

    const heartbeat = (seconds) => {
      later(seconds * 1000, () => {
        post('broadcast/heartbeat/', watching);
        heartbeat(seconds);
      });
    };
    const info = async () => {
      const data = await get('broadcast/getbroadcastinfo/', { steamid, broadcastid: watching.broadcastid, location: WATCH_LOCATION });
      if (stopped || data?.success !== 1) return;
      onInfo({ title: data.title, viewers: Number(data.viewer_count) || 0, online: data.is_online !== false });
      if (data.update_interval > 0) later(data.update_interval * 1000, info);
    };

    const start = async ({ patient = false, streamer } = {}) => {
      steamid = base ? (streamer ?? (await streamersOf(config))[0])?.steamid : null;
      if (!steamid || stopped) return null;
      const began = Date.now();
      let data = null;
      while (!stopped) {
        data = await get('broadcast/getbroadcastmpd/', {
          steamid,
          broadcastid: 0,
          viewertoken: viewerToken(),
          watchlocation: WATCH_LOCATION,
          sessionid: window.g_sessionID ?? '',
          is_webrtc: false,
        }, true);
        if (data?.viewertoken) keepToken(String(data.viewertoken));
        // Still starting or reconnecting: asked again after its retry, as Steam does, for a minute
        // (a broadcast not started or reconnecting, as long as a patient caller waits)
        const kind = data?.success ?? '';
        if (!/^waiting/.test(kind)) break;
        if (Date.now() - began > WAIT_MS && !(patient && kind !== 'waiting')) break;
        onWait?.(kind);
        await new Promise((resolve) => later(data.retry || 5000, resolve));
      }
      if (stopped) return null;
      if (data?.success === 'end') return { state: 'ended' };
      if (data?.success !== 'ready' || !data.hls_url) return null;
      watching = { steamid, broadcastid: data.broadcastid, viewertoken: viewerToken() };
      if (data.heartbeat_interval > 0) heartbeat(data.heartbeat_interval);
      info();
      const community = config.COMMUNITY_BASE_URL ?? 'https://steamcommunity.com/';
      return {
        state: 'ready',
        hls: data.hls_url,
        watchURL: new URL(`broadcast/watch/${steamid}`, community).href,
        steamid,
        broadcastid: data.broadcastid,
      };
    };

    const stop = () => {
      if (stopped) return;
      stopped = true;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      if (watching) post('broadcast/stopwatching', watching);
    };

    return { start, stop };
  };

  const createLive = (dom) => {
    const { el, setText, t } = dom;
    const life = dom.scope();
    let viewer = null;
    let session = null;
    let watchURL = '';
    let copiedTimer = 0;

    const title = el('span', { class: 'se-live-head__title' });
    // Two broadcasts or more on the page: the title becomes the web's dropdown of them
    const pick = el('select', { 'aria-label': t('Broadcast') });
    const picker = el('span', { class: 'se-live-head__picker', hidden: true }, [pick]);
    const lead = el('div', { class: 'se-live-head' }, [el('span', { class: 'se-live-head__badge', text: t('Live') }), title, picker]);
    let streamers = [];
    let chosen = 0;
    let renderPick = null;
    const viewers = el('span', { class: 'se-viewer__tool se-viewer__tool--viewers', hidden: true });
    const shareWord = el('span', { text: t('Share') });
    const share = el('button', { class: 'se-viewer__tool se-viewer__tool--share', type: 'button' }, [shareWord]);
    const popOut = el('button', { class: 'se-viewer__tool se-viewer__tool--pop-out', type: 'button' }, [el('span', { text: t('Pop out') })]);
    const chatButton = el('button', { class: 'se-viewer__tool se-viewer__tool--chat', type: 'button' }, [el('span', { text: t('Chat') })]);
    const chat = el('div', { class: 'se-viewer__aside' });
    let chatOf = null; // { steamid, broadcastid } of the stream shown
    let chatPart = null;

    const chatShown = () => {
      try {
        return localStorage.getItem(CHAT_KEY) !== 'off';
      } catch {
        return true; /* storage refused: shown, as by default */
      }
    };
    const dropChat = () => {
      chatPart?.destroy();
      chatPart = null;
    };
    /** The chat beside the video, reading only while it shows. */
    const showChat = (shown) => {
      chat.hidden = !shown;
      chatButton.setAttribute('aria-pressed', String(shown));
      const { createChat } = web.parts.broadcastChat ?? {};
      if (!shown || !chatOf || !createChat) {
        dropChat();
        return;
      }
      if (chatPart) return;
      chatPart = createChat(dom, chatOf);
      chat.append(chatPart.element);
    };
    life.listen(chatButton, 'click', () => {
      const shown = chat.hidden;
      try {
        localStorage.setItem(CHAT_KEY, shown ? 'on' : 'off');
      } catch { /* storage refused: the choice lasts this visit */ }
      showChat(shown);
    });

    life.listen(share, 'click', async () => {
      const copied = await dom.copy(watchURL);
      setText(shareWord, copied ? t('Link copied') : t('Share'));
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => setText(shareWord, t('Share')), COPIED_MS);
    });
    life.listen(popOut, 'click', () => {
      window.open(watchURL, '_blank', 'noopener');
      viewer?.close();
    });
    life.add(() => clearTimeout(copiedTimer));

    const end = () => {
      session?.stop();
      session = null;
    };

    /** What Steam's answer means, in the player's status line */
    const WAITING = {
      waiting: () => t('Starting the broadcast…'),
      waiting_for_start: () => t("The broadcast hasn't started yet"),
      waiting_for_reconnect: () => t('Waiting for the broadcaster to reconnect…'),
    };
    const say = (text) => viewer?.status(text);
    const ended = () => {
      end();
      say(t('This broadcast has ended'));
    };
    const onInfo = ({ title: named, viewers: count, online }) => {
      if (named) setText(title, named);
      setText(viewers, t.n(count, '{n} viewer', '{n} viewers', { n: count.toLocaleString(window.__seI18n?.locale) }));
      viewers.hidden = false;
      if (!online) ended();
    };

    /**
     * The viewer, opened at once on the stream's still (the player held, saying what Steam
     * answers while it starts the stream), then on the stream once Steam has it; again in the
     * open viewer after it dropped. `opening` counts the viewer's closes: a watch whose viewer
     * closed meanwhile stops.
     */
    let reconnects = 0;
    let opening = 0;
    let poster = '';
    const label = () => t('Live broadcast: {title}', { title: title.textContent });
    const show = (video, onFail) => {
      viewer.open([{ video, full: poster }], 0, {
        label: t('Live broadcast'),
        lead,
        tools: [viewers, share, popOut, chatButton],
        aside: chat,
        onClose: () => {
          opening += 1;
          dropChat(); // the chat stops with the viewer
          chatOf = null;
          end(); // whichever watch is current: a reconnect still asking stops too
        },
        // Dropped after it played: asked for again; hls.js can't play it at all, or it keeps
        // dropping: the viewer closes and the caller falls back to Steam's player
        onFail: (_, lost) => {
          if (lost && reconnects < RECONNECTS) {
            reconnects += 1;
            watch({ streamer: streamers[chosen], onFail, again: true }); // the one picked, not the page's first
            return;
          }
          end();
          viewer.close();
          onFail?.();
        },
      });
    };

    const watch = async ({ streamer, onFail, again = false }) => {
      end();
      const mine = createSession(onInfo, (kind) => say(WAITING[kind]?.() ?? ''));
      session = mine;
      if (again) say(t('Reconnecting…'));
      const stream = await mine.start({ patient: true, streamer });
      if (session !== mine || !life.alive) return;
      if (stream?.state === 'ended') {
        ended();
        return;
      }
      if (stream?.state !== 'ready') {
        end();
        viewer.close();
        onFail?.();
        return;
      }
      watchURL = stream.watchURL;
      // The chat stays while the broadcast is the same one
      if (chatOf?.broadcastid !== stream.broadcastid) {
        dropChat();
        chatOf = { steamid: stream.steamid, broadcastid: stream.broadcastid };
      }
      showChat(chatShown());
      show({ hls: stream.hls, label: label(), sound: broadcastSound() }, onFail);
    };

    const nameOf = (one, at) => one.title || t('Broadcast {n}', { n: at + 1 });
    const fillPicker = () => {
      const several = streamers.length > 1;
      picker.hidden = !several;
      title.hidden = several;
      if (!several) return;
      pick.replaceChildren(...streamers.map((one, at) => el('option', {
        value: String(at),
        text: `${nameOf(one, at)} · ${t.n(one.viewers, '{n} viewer', '{n} viewers', { n: one.viewers.toLocaleString(window.__seI18n?.locale) })}`,
      })));
      pick.value = String(chosen);
      renderPick ??= web.parts.select?.enhanceSelect(dom, life, pick);
      renderPick?.();
    };

    /** Show streamers[at]: held on its still at once, then its stream */
    let fallback = null;
    const watchStreamer = async (at) => {
      const streamer = streamers[at];
      chosen = at;
      reconnects = 0;
      poster = streamer.thumbnail;
      setText(title, nameOf(streamer, at));
      viewers.hidden = true;
      dropChat();
      chatOf = null;
      show({ held: true, label: label() }, fallback);
      await watch({ streamer, onFail: fallback });
    };
    life.listen(pick, 'change', () => {
      const at = Number(pick.value);
      if (at !== chosen && streamers[at]) watchStreamer(at);
    });

    const open = async ({ title: name, onFail } = {}) => {
      end();
      const { createViewer } = await Promise.resolve(web.parts.viewer);
      const { createPlayer } = await Promise.resolve(web.parts.player);
      if (!life.alive) return;
      setText(title, name ?? '');
      viewers.hidden = true;
      poster = '';
      streamers = [];
      fallback = onFail;
      fillPicker();
      viewer ??= createViewer(dom, { createPlayer });
      // Open at once, held; the still once the streamer is known
      show({ held: true, label: label() }, onFail);
      const mine = opening;
      streamers = await streamersOf(pageData('config') ?? {});
      if (mine !== opening || !life.alive) return;
      if (!streamers.length) {
        viewer.close();
        onFail?.();
        return;
      }
      chosen = 0;
      // The first is the one Steam's bar shows: the chip's title names it when Steam's list doesn't
      if (!streamers[0].title && name) streamers[0].title = name;
      fillPicker();
      await watchStreamer(0);
    };

    return {
      open,
      destroy() {
        end();
        dropChat();
        viewer?.destroy();
        life.destroy();
      },
    };
  };

  web.parts.broadcast = { createLive };
})();
