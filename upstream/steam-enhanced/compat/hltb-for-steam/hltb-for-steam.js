/*
 * HowLongToBeat data and progress card for the Steam library game page.
 */
((SE) => {
  const LOCAL_PLUGIN = 'hltb-for-steam';
  const STORE_PLUGIN = 'hltb-for-millennium';
  const WIDGET = `#${LOCAL_PLUGIN}, #${STORE_PLUGIN}`;

  function createCard({ C, esc, fromProps, appIdOf, appStore, own, drop, schedule }) {
    const STAT = `.${C.InPage} .${C.GameStat}`;

    function playtimeText(c) {
      const stats = [...c.querySelectorAll(STAT)];
      const el =
        stats.find((s) => /play\s*time|playtime/i.test(s.querySelector(`.${C.PlayBarLabel}`)?.textContent || '')) ||
        stats.find((s) => s.matches(`.${C.PlayBar_Playtime}:not([id])`));
      return el?.querySelector(`.${C.PlayBarDetailLabel}`)?.textContent || '';
    }

    // Steam's play time text ("1,234.5 hours"): its thousands separators go, then a comma is the decimal point
    function hours(text) {
      const t = String(text || '').replace(/½/g, '.5').replace(/(\d)[.,\s](?=\d{3}(?!\d))/g, '$1').replace(',', '.');
      const n = parseFloat((t.match(/\d+(?:\.\d+)?/) || [])[0]);
      if (!isFinite(n)) return NaN;
      return /min/i.test(t) ? n / 60 : n;
    }

    const { t } = SE;
    const fmt = (n) => (n >= 1000 ? n.toFixed(0) : n.toFixed(1)).replace(/\.0$/, '');
    const hrs = (n) => t('{h} h', { h: fmt(n) });
    // A stage's words by its kind (times[i][1]): its segment's label, its full name
    const STAGE = () => ({ main: t('Main'), plus: t('+ Extras'), all: t('Completionist') });
    const FULL = () => ({ main: t('Main story'), plus: t('Main + extras'), all: t('Completionist') });
    const TICK =
      '<svg class="se-hltb-tick" viewBox="0 0 16 16" aria-hidden="true"><rect width="16" height="16" rx="4"/><path d="M4.5 8.2l2.3 2.3 4.7-4.9"/></svg>';

    /*
     * The big line, then a segment per stage. The big line: your hours against the next stage's
     * time and the hours left to it; before you play, the first stage's length; past the last,
     * your hours in gold and how far past it you are. A segment's width follows its stage's
     * length on a square-root scale (a 150 h stage doesn't crowd out a 2 h one; a label never
     * shrinks, so each stays on one line). The stage you're in is lit and fills as you get
     * through it; passed ones are full, muted and ticked; ahead ones empty and faint.
     */
    function hltbHtml(times, vals, played, link) {
      const you = isFinite(played) && played > 0;
      const last = vals[vals.length - 1];
      const beyond = you && played >= last;
      const k = you ? vals.findIndex((v) => played < v) : 0;
      const stage = STAGE();
      const stageName = (i) => stage[times[i][1]];
      const toGoal = (i, h) =>
        ({
          main: t('{h} h to the main story', { h }),
          plus: t('{h} h to main + extras', { h }),
          all: t('{h} h to completionist', { h }),
        })[times[i][1]];
      let big;
      let sub;
      if (!you) {
        big = `<b>${esc(hrs(vals[0]))}</b><span class="se-hltb-of">${esc(t('to beat'))}</span>`;
        sub = esc(t('{name} · not played yet', { name: FULL()[times[0][1]] }));
      } else if (beyond) {
        big = `<b>${esc(hrs(played))}</b>`;
        sub = esc(t('{stage} +{h} h', { stage: stageName(vals.length - 1), h: fmt(played - last) }));
      } else {
        big = `<b>${esc(hrs(played))}</b><span class="se-hltb-of">/ ${esc(hrs(vals[k]))}</span>`;
        sub = esc(toGoal(k, fmt(vals[k] - played)));
      }
      let prev = 0;
      const stages = vals
        .map((v, i) => {
          const len = v - prev;
          const fill = you ? Math.max(0, Math.min(1, (played - prev) / len)) : 0;
          prev = v;
          const state = you && played >= v ? 'passed' : i === k ? 'current' : 'ahead';
          return (
            `<div class="se-hltb-stage" data-state="${state}" style="flex-grow: ${Math.sqrt(len).toFixed(3)}">` +
            `<span class="se-hltb-bar">${state === 'current' ? `<span class="se-hltb-fill" style="--se-fill: ${fill.toFixed(4)}"></span>` : ''}</span>` +
            `<span class="se-hltb-label"><span class="se-hltb-lab">${esc(stageName(i))}</span>` +
            `<span class="se-hltb-val">${esc(hrs(v))}${state === 'passed' ? TICK : ''}</span></span></div>`
          );
        })
        .join('');
      return (
        `<div class="se-hltb-head"><span class="se-hltb-title">${esc(t('How long to beat'))}</span>` +
        (link ? `<button type="button" class="se-hltb-link" aria-label="${esc(t('View all times on HowLongToBeat'))}">${esc(t('View all times'))}</button>` : '') +
        '</div>' +
        `<div class="se-hltb-row"${beyond ? ' data-beyond' : ''}>` +
        `<div class="se-hltb-big"><span class="se-hltb-hours">${big}</span><span class="se-hltb-sub">${sub}</span></div>` +
        `<div class="se-hltb-stages">${stages}</div></div>`
      );
    }

    // A stage's tip: its time, and what it adds to the stage before it
    function stageTip(times, vals, i) {
      const vars = { name: FULL()[times[i][1]], h: fmt(vals[i]), more: i ? fmt(vals[i] - vals[i - 1]) : '' };
      if (!i) return t('{name}: {h} h', vars);
      return times[i - 1][1] === 'main'
        ? t('{name}: {h} h, {more} h after the main story', vars)
        : t('{name}: {h} h, {more} h after main + extras', vars);
    }

    const tips = SE.nativeTips?.({ direction: 'top' });
    const tipBucket = [];

    // The card's one listener: its link opens the game's HowLongToBeat page
    function onCardClick(event) {
      const card = event.currentTarget;
      if (event.target.closest('.se-hltb-link') && card.dataset.seHltbGame) {
        SE.openPage(`https://howlongtobeat.com/game/${card.dataset.seHltbGame}`);
      }
    }

    const hltbResults = new Map();
    const hltbRequests = new Set(); // appids asked for, until their answer
    let destroyed = false;
    let activePlugin;

    async function requestHltb(plugin, appid, name, refresh = false) {
      let result = await window.__sePluginRpc.call(
        plugin, 'GetHltbData', [appid, name || null, refresh]
      );
      for (let depth = 0; typeof result === 'string' && depth < 2; depth++) result = JSON.parse(result);
      if (result?.success !== true) throw new Error(result?.error || 'HLTB plugin returned an invalid response');
      return result;
    }

    async function findHltbBackend(appid, name) {
      const preferred = activePlugin ??
        (document.getElementById(STORE_PLUGIN) && !document.getElementById(LOCAL_PLUGIN)
          ? STORE_PLUGIN
          : LOCAL_PLUGIN);

      try {
        return { plugin: preferred, result: await requestHltb(preferred, appid, name) };
      } catch {
        if (destroyed) return null;
        const fallback = preferred === LOCAL_PLUGIN ? STORE_PLUGIN : LOCAL_PLUGIN;
        return { plugin: fallback, result: await requestHltb(fallback, appid, name) };
      }
    }

    function loadHltb(appid, name) {
      if (hltbRequests.has(appid)) return;
      hltbRequests.add(appid);
      (async () => {
        try {
          const backend = await findHltbBackend(appid, name);
          if (destroyed || !backend) return;
          const { plugin, result } = backend;
          activePlugin = plugin;
          hltbResults.set(appid, { data: result.data, expires: Date.now() + 300000 });
          schedule();
          // Use the plugin's stale cache immediately, then refresh it once.
          if (result.fromCache && (result.isStale || !result.data?.game_id)) {
            const fresh = await requestHltb(plugin, appid, name, true);
            if (!destroyed) hltbResults.set(appid, { data: fresh.data, expires: Date.now() + 300000 });
          }
        } catch (error) {
          if (!destroyed) {
            const cached = hltbResults.get(appid);
            hltbResults.set(appid, { data: cached?.data, expires: Date.now() + 60000 });
            console.warn('[Steam Enhanced] HLTB plugin:', error);
          }
        } finally {
          hltbRequests.delete(appid);
          while (hltbResults.size > 200) hltbResults.delete(hltbResults.keys().next().value);
          if (!destroyed) schedule();
        }
      })();
    }

    function placeHltb(c) {
      const appid = appIdOf(c);
      let card = c.querySelector(':scope > .se-hltb-card');
      if (!Number.isSafeInteger(appid) || appid <= 0) {
        drop(card);
        return;
      }
      const cached = hltbResults.get(appid);
      const overview = appStore?.()?.GetAppOverviewByAppID(appid);
      if ((!cached || cached.expires <= Date.now()) && window.__sePluginRpc) {
        const name = overview?.display_name ||
          fromProps(c, 120, (p) => p.overview?.display_name || p.appOverview?.display_name);
        loadHltb(appid, name);
      }
      // Each stage builds on the one before: a time not above it (HLTB's averages can dip) would
      // draw a negative stage, so it goes
      let floor = 0;
      const times = [
        [cached?.data?.comp_main, 'main'],
        [cached?.data?.comp_plus, 'plus'],
        [cached?.data?.comp_100, 'all'],
      ].filter(([value]) => typeof value === 'number' && isFinite(value) && value > floor && (floor = value));
      if (!times.length) {
        drop(card);
        return;
      }
      const vals = times.map(([value]) => value);
      // The overview's minutes; a non-Steam game's stay 0, so its time is read from the play bar
      const minutes = overview?.minutes_playtime_forever;
      const played = minutes > 0 ? minutes / 60 : hours(playtimeText(c));
      if (!card) {
        card = own('div', 'se-hltb-card');
        card.dataset.seSec = 'hltb';
        card.addEventListener('click', onCardClick);
      }
      const game = Number(cached.data.game_id);
      const link = Number.isSafeInteger(game) && game > 0;
      const sig = JSON.stringify([appid, times, played, link && game]);
      if (card.dataset.sig !== sig) {
        card.dataset.sig = sig;
        if (link) card.dataset.seHltbGame = String(game);
        else delete card.dataset.seHltbGame;
        card.innerHTML = hltbHtml(times, vals, played, link);
        tips?.drop(tipBucket);
        card.querySelectorAll('.se-hltb-stage').forEach((stage, i) => tips?.tip(stage, stageTip(times, vals, i), { bucket: tipBucket }));
      }
      if (card.parentElement !== c) c.appendChild(card);
    }

    addEventListener('se-plugin-rpc-ready', schedule);

    return {
      place: placeHltb,
      destroy() {
        destroyed = true;
        tips?.destroy();
        hltbResults.clear();
        hltbRequests.clear();
        removeEventListener('se-plugin-rpc-ready', schedule);
      },
    };
  }

  // Parts the game page reads (client/game-page/layout.js, play-bar.js); the card it makes has its own destroy()
  window.__seHltbParts = { createCard, widgetSelector: WIDGET };
  dispatchEvent(new Event('se-hltb-ready'));
})(window.__se);
