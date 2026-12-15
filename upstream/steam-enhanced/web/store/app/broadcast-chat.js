/*
 * A live broadcast's chat, in the theme's look (the live viewer's column, app/broadcast.js).
 *
 *   const chat = createChat(dom, { steamid, broadcastid });
 *   column.append(chat.element);
 *   chat.destroy();
 *
 * As Steam's own store player chats (broadcast_embeddable chunk): CHAT_BASE_URL
 * broadcast/getchatinfo (with credentials) gives the chat's ID and its feed, view_url_template,
 * read with {0} the next request's time: its first answer says when to ask (initial_delay), each
 * later one when the next is due (next_request, in ms on the feed's clock). Sending goes as the
 * store sends its own account calls (main.js's browser API): POST /um/Broadcast/PostChatMessage/
 * on the store's own site, signed in by its cookies, the request and answer raw protobuf
 * (CBroadcast_PostChatMessage_Request / _Response), Steam's result in the x-eresult header.
 * Signed out (#application_config's data-userinfo logged_in), the chat reads and says so where
 * the field would be. Emoticons: a message carries one as ːnameː (U+02D0 on each side), drawn
 * from the Community CDN's economy/emoticonlarge/<name>; the picker beside the field lists the
 * account's own (CHAT_BASE_URL actions/EmoticonData, with credentials, as the store's emoticon
 * store reads them; signed out it answers []), most recently used first, and puts one at the
 * caret as Steam's picker does. Its foot is the theme's picker strip (core/emoticon-picker.css
 * .se-epicker-foot): the emoticon under the pointer, its code and its game, named by Steam's
 * community app list (ICommunityService/GetApps, no key) and kept in localStorage
 * se-emoticon-games, as core/emoticon-picker-games.js keeps them.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  /** Messages kept, as Steam keeps them */
  const KEEP = 150;
  const RETRY_MS = 1000;
  /** Within this of the bottom, the list follows new messages */
  const FOLLOW_PX = 48;
  /** Steam's results: muted in the chat, sending again too soon */
  const MUTED = 17;
  const COOLDOWN = 84;
  const GAMES_KEY = 'se-emoticon-games';
  const GAMES_API = 'https://api.steampowered.com/ICommunityService/GetApps/v1/';
  const GAMES_PER_ASK = 100;
  /** An emoticon in a message: its name between two U+02D0 */
  const EMOTICON = /\u02D0([^\u02D0\s]+)\u02D0/;

  const pageData = (name) => {
    try {
      return JSON.parse(document.getElementById('application_config')?.dataset[name] ?? 'null');
    } catch {
      return null; /* unreadable: treated as missing */
    }
  };

  /* ---------- PostChatMessage in protobuf ---------- */

  const varint = (value, out) => {
    let n = value >>> 0;
    while (n > 0x7f) {
      out.push((n & 0x7f) | 0x80);
      n >>>= 7;
    }
    out.push(n);
  };

  /** CBroadcast_PostChatMessage_Request { fixed64 chat_id = 1; string message = 2; uint32 instance_id = 3 } */
  const encodePost = (chatId, message, instance) => {
    const out = [0x09];
    let id = BigInt(chatId);
    for (let i = 0; i < 8; i += 1) {
      out.push(Number(id & 0xffn));
      id >>= 8n;
    }
    const text = new TextEncoder().encode(message);
    out.push(0x12);
    varint(text.length, out);
    out.push(...text);
    out.push(0x18);
    varint(instance, out);
    return Uint8Array.from(out);
  };

  /** CBroadcast_PostChatMessage_Response's varint fields: { result: 3, cooldown: 4 } */
  const decodeReply = (buffer) => {
    const bytes = new Uint8Array(buffer);
    const fields = {};
    let at = 0;
    const read = () => {
      let value = 0;
      let shift = 0;
      while (at < bytes.length) {
        const byte = bytes[at++];
        value += (byte & 0x7f) * 2 ** shift;
        shift += 7;
        if (byte < 0x80) break;
      }
      return value;
    };
    while (at < bytes.length) {
      const key = read();
      const wire = key & 7;
      if (wire === 0) {
        fields[Math.floor(key / 8)] = read();
      } else if (wire === 2) {
        const length = read(); // read first: `at += read()` would add to the place before the length
        at += length;
      }
      else if (wire === 1) at += 8;
      else if (wire === 5) at += 4;
      else break;
    }
    return { result: fields[3], cooldown: fields[4] };
  };

  const createChat = (dom, { steamid, broadcastid }) => {
    const { el, t } = dom;
    const life = dom.scope();
    const config = pageData('config') ?? {};
    const signedIn = !!pageData('userinfo')?.logged_in;
    const community = config.COMMUNITY_BASE_URL ?? 'https://steamcommunity.com/';
    const instance = Math.floor(Math.random() * 2 ** 32);
    const aborts = new AbortController();
    let timer = 0;
    let chatId = '';

    const list = el('div', { class: 'se-chat__list', role: 'log', 'aria-live': 'polite', 'aria-label': t('Broadcast chat') });
    const field = el('input', { class: 'se-chat__field', type: 'text', placeholder: t('Say something…'), 'aria-label': t('Message') });
    const send = el('button', { class: 'se-chat__send', type: 'submit', 'aria-label': t('Send'), title: t('Send') });
    const emojiButton = el('button', { class: 'se-chat__emoji', type: 'button', 'aria-label': t('Emoticons'), title: t('Emoticons'), 'aria-expanded': 'false' });
    const filter = el('input', { class: 'se-chat__filter', type: 'search', placeholder: t('Find an emoticon'), 'aria-label': t('Find an emoticon') });
    const filterBox = el('div', { class: 'se-chat__filter-box' }, [filter]);
    const grid = el('div', { class: 'se-chat__grid' });
    const preview = el('img', { alt: '', hidden: true });
    const code = el('span', { text: t('Point at one to see its code') });
    const from = el('span');
    const foot = el('div', { class: 'se-epicker-foot' }, [preview, el('div', {}, [code, from])]);
    const picker = el('div', { class: 'se-chat__picker', hidden: true }, [filterBox, grid, foot]);
    const form = el('form', { class: 'se-chat__form' }, [picker, emojiButton, field, send]);
    life.search(filter, filterBox);
    const signedOut = el('p', { class: 'se-chat__signed-out', text: t('Sign in to Steam to chat') });
    const element = el('div', { class: 'se-chat' }, [list]);

    const following = () => list.scrollHeight - list.scrollTop - list.clientHeight < FOLLOW_PX;
    const add = (nodes) => {
      if (!nodes.length) return;
      const follow = following();
      list.append(...nodes);
      while (list.childElementCount > KEEP) list.firstElementChild.remove();
      if (follow) list.scrollTop = list.scrollHeight;
    };
    const note = (text, tone) => el('p', { class: 'se-chat__note', 'data-tone': tone ?? null, text });
    const cdn = config.COMMUNITY_CDN_URL ?? 'https://community.akamai.steamstatic.com/';
    const emoticonURL = (name) => new URL(`economy/emoticonlarge/${encodeURIComponent(name)}`, cdn).href;
    /** A message's text, its ːnameː emoticons drawn (split with the group keeps each name at the odd places) */
    const withEmoticons = (text) => String(text ?? '').split(new RegExp(EMOTICON.source, 'g')).map((part, i) => (i % 2
      ? el('img', { class: 'se-chat__emoticon', src: emoticonURL(part), alt: `:${part}:`, title: `:${part}:`, loading: 'lazy' })
      : part));
    const message = ({ steamid: from, persona_name: name, msg }) => el('p', { class: 'se-chat__msg' }, [
      el('a', {
        class: 'se-chat__name',
        href: new URL(`profiles/${from}`, community).href,
        target: '_blank',
        rel: 'noopener',
        text: name || from,
      }),
      ' ',
      el('span', { class: 'se-chat__text' }, withEmoticons(msg)),
    ]);

    const later = (ms, fn) => {
      clearTimeout(timer);
      timer = setTimeout(fn, Math.max(0, ms));
    };
    life.add(() => {
      clearTimeout(timer);
      aborts.abort();
    });

    const getJSON = async (url, credentials) => {
      try {
        const response = await fetch(url, { credentials: credentials ? 'include' : 'same-origin', signal: aborts.signal });
        return response.ok ? await response.json() : null;
      } catch {
        return null; /* offline, refused or stopped: the caller tries again or stops */
      }
    };

    /* ---------- Reading: the feed, each answer saying when the next is due ---------- */

    const read = async (template) => {
      let next = 0; // the feed's clock, from its answers
      let start = 0; // when, on ours, the feed's first time falls
      let since = 0; // ms of the feed's clock since then
      const ask = async () => {
        const data = await getJSON(template.replace('{0}', String(next)));
        if (!life.alive) return;
        if (!data) {
          later(RETRY_MS, ask);
          return;
        }
        add((data.messages ?? []).map(message));
        if (!start || data.initial_delay) {
          start = performance.now() + (data.initial_delay ?? 0);
          since = 0;
        } else if (data.next_request > next) {
          since += data.next_request - next;
        }
        next = data.next_request ?? next;
        later(start + since - performance.now(), ask);
      };
      await ask();
    };

    const join = async () => {
      const base = config.CHAT_BASE_URL;
      if (!base) return;
      element.append(signedIn ? form : signedOut);
      const url = new URL('broadcast/getchatinfo', base);
      url.search = new URLSearchParams({ steamid, broadcastid, sessionid: window.g_sessionID ?? '', notoken: '1' });
      const info = await getJSON(url, true);
      if (!life.alive) return;
      if (!info?.chat_id || !info.view_url_template) {
        add([note(t("Couldn't load the chat"), 'error')]);
        return;
      }
      chatId = String(info.chat_id);
      if (info.blocked && signedIn) {
        form.remove();
        element.append(el('p', { class: 'se-chat__signed-out', text: t("You can't chat in this broadcast") }));
      }
      read(info.view_url_template);
    };

    /* ---------- Sending: your message shows once the feed brings it back ---------- */

    const post = async (text) => {
      try {
        const response = await fetch('/um/Broadcast/PostChatMessage/', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/octet-stream', 'Content-Type': 'application/octet-stream' },
          body: encodePost(chatId, text, instance),
          signal: aborts.signal,
        });
        if (!response.ok) return { result: 0 };
        const reply = decodeReply(await response.arrayBuffer());
        return { result: Number(response.headers.get('x-eresult')) || reply.result || 1, cooldown: reply.cooldown ?? 0 };
      } catch {
        return { result: 0 }; /* offline or stopped: said as not sent */
      }
    };

    life.listen(form, 'submit', async (event) => {
      event.preventDefault();
      const text = field.value.trim();
      if (!text || !chatId || form.hasAttribute('data-se-busy')) return;
      form.setAttribute('data-se-busy', '');
      const { result, cooldown } = await post(text);
      if (!life.alive) return;
      form.removeAttribute('data-se-busy');
      if (result === 1) {
        field.value = '';
        openPicker(false);
        return;
      }
      if (result === MUTED) add([note(t("You're muted in this chat"), 'error')]);
      else if (result === COOLDOWN) add([note(t.n(cooldown, 'Wait {n} second to send again', 'Wait {n} seconds to send again'), 'error')]);
      else add([note(t("Couldn't send your message"), 'error')]);
    });

    /* ---------- The emoticon picker ---------- */

    let emoticons = null; // the account's, once read: [{ name, used }]
    const readEmoticons = async () => {
      const data = config.CHAT_BASE_URL ? await getJSON(new URL('actions/EmoticonData', config.CHAT_BASE_URL), true) : null;
      // Names come as :name:; ^-led ones are chat flair, not emoticons
      return (data?.emoticons ?? [])
        .map((item) => ({ name: String(item.name ?? '').replace(/^:|:$/g, ''), used: item.time_last_used || 0, appid: item.appid || 0, raw: String(item.name ?? '') }))
        .filter((item) => item.name && !item.raw.startsWith('^'))
        .sort((a, b) => b.used - a.used || a.name.localeCompare(b.name))
        .map(({ name, used, appid }) => ({ name, used, appid }));
    };

    /* The games the emoticons come with: names kept from before, the rest asked for together */
    const games = (() => {
      try {
        return JSON.parse(localStorage.getItem(GAMES_KEY) ?? 'null') ?? {};
      } catch {
        return {}; /* storage refused: asked again */
      }
    })();
    const gameName = (appid) => {
      const known = games[appid];
      return typeof known === 'string' ? known : known?.name ?? '';
    };

    /** The foot follows the pointer over the emoticons and keeps the last one when it leaves */
    let shownInFoot = null;
    const showInFoot = (item) => {
      shownInFoot = item;
      const src = emoticonURL(item.name);
      if (preview.getAttribute('src') !== src) preview.src = src;
      preview.hidden = false;
      code.textContent = `:${item.name}:`;
      const game = gameName(item.appid);
      from.textContent = game ? t('from {game}', { game }) : '';
    };

    const nameGames = async (list) => {
      const ids = [...new Set(list.map(({ appid }) => appid).filter((id) => id && !gameName(id)))];
      if (!ids.length) return;
      for (let at = 0; at < ids.length && life.alive; at += GAMES_PER_ASK) {
        const query = ids.slice(at, at + GAMES_PER_ASK).map((id, n) => `appids%5B${n}%5D=${id}`).join('&');
        const data = await getJSON(`${GAMES_API}?${query}`);
        for (const app of data?.response?.apps ?? []) {
          if (app?.appid && typeof app.name === 'string') games[app.appid] = { name: app.name, icon: /^[0-9a-f]{40}$/.test(app.icon) ? app.icon : '' };
        }
      }
      try {
        localStorage.setItem(GAMES_KEY, JSON.stringify(games));
      } catch { /* storage refused: the games are asked again next time */ }
      if (life.alive && shownInFoot) showInFoot(shownInFoot);
    };
    const drawGrid = () => {
      const query = filter.value.trim().toLowerCase();
      const shown = (emoticons ?? []).filter(({ name }) => !query || name.toLowerCase().includes(query));
      if (!emoticons) grid.replaceChildren(note(t('Loading…')));
      else if (!emoticons.length) grid.replaceChildren(note(t('You have no emoticons')));
      else if (!shown.length) grid.replaceChildren(note(t('No emoticons match')));
      else {
        grid.replaceChildren(...shown.map(({ name }) => el('button', {
          class: 'se-chat__pick', type: 'button', title: `:${name}:`, 'aria-label': `:${name}:`, 'data-name': name,
        }, [el('img', { src: emoticonURL(name), alt: '', loading: 'lazy' })])));
      }
    };
    const openPicker = async (open) => {
      picker.hidden = !open;
      emojiButton.setAttribute('aria-expanded', String(open));
      if (!open) return;
      drawGrid();
      filter.focus();
      if (emoticons) return;
      emoticons = await readEmoticons();
      if (!life.alive) return;
      drawGrid();
      nameGames(emoticons);
    };
    life.listen(grid, 'pointerover', (event) => {
      const name = event.target.closest?.('.se-chat__pick')?.dataset.name;
      const item = name && emoticons?.find((one) => one.name === name);
      if (item && item !== shownInFoot) showInFoot(item);
    });

    life.listen(emojiButton, 'click', () => openPicker(picker.hidden));
    life.listen(filter, 'input', drawGrid);
    // A pick goes in at the caret, as Steam's picker puts it; the picker stays open for more
    life.listen(grid, 'click', (event) => {
      const name = event.target.closest?.('.se-chat__pick')?.dataset.name;
      if (!name) return;
      const at = field.selectionStart ?? field.value.length;
      const end = field.selectionEnd ?? at;
      const piece = `\u02D0${name}\u02D0`;
      field.setRangeText(piece, at, end, 'end');
      field.focus();
    });
    // Esc closes the picker first (the viewer's own Esc waits for the next press); so does a click outside
    life.listen(form, 'keydown', (event) => {
      if (event.key !== 'Escape' || picker.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      openPicker(false);
      emojiButton.focus();
    });
    life.listen(document, 'pointerdown', (event) => {
      if (!picker.hidden && !picker.contains(event.target) && !emojiButton.contains(event.target)) openPicker(false);
    });

    join();

    return {
      element,
      destroy() {
        life.destroy();
        element.remove();
      },
    };
  };

  web.parts.broadcastChat = { createChat };
})();
