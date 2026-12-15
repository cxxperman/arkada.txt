/*
 * The runtime every Steam window needs (window.__se): React fiber helpers, the shared
 * MutationObserver (SE.watch), views, layers, tokens and the rest. The class map it reads
 * (SE.C) is core/classmap.js. skin.json patches core/core.js and client/loader.js into each
 * window; the loader adds classmap.js, then this file, before any other script.
 *
 * Parts, listed in this order: this file (part 1 of 4), core/runtime-steam.js (Steam's windows,
 * modules and calls, what the main window shows), core/runtime-text.js (elements, icons, escaping
 * and the date, size and amount labels), then core/runtime-art.js (games, their art and
 * achievement rarity tiers).
 */
(() => {
  if (window.__se) return;

  // The class map (core/classmap.js, loaded just before this file)
  const C = window.__seClassMap || {};

  /*
   * Debug mode (Theme settings › Developer, client/shared/debug-report.js turns it on in each
   * window): the errors SE.run would swallow are logged to the console and kept for the debug
   * report, in localStorage so every window's land in one list. Off, nothing is kept.
   */
  const DEBUG_KEY = 'se-debug-log';
  const DEBUG_MAX = 200;
  let debugOn = false;
  let debugQueue = [];
  let debugTimer = 0;
  // A window's kind, never its title (a chat window's title is a friend's name)
  const windowKind = () => {
    const title = document.title;
    if (title === 'Steam') return 'main';
    if (/^SP Overlay:/.test(title)) return 'overlay';
    if (/^notificationtoasts_/.test(title)) return 'toast';
    if (/Menu$/.test(title)) return 'menu';
    return 'window';
  };
  // No user's own paths: a Windows profile folder or a home folder becomes <path>
  const scrub = (text) => String(text || '').replace(/[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s:\x27\x22]+/gi, '<path>').replace(/\/(?:home|Users)\/[^/\s:\x27\x22]+/g, '<path>');
  const flushDebug = () => {
    debugTimer = 0;
    const fresh = debugQueue;
    debugQueue = [];
    try {
      const kept = JSON.parse(localStorage.getItem(DEBUG_KEY) || '[]');
      localStorage.setItem(DEBUG_KEY, JSON.stringify([...kept, ...fresh].slice(-DEBUG_MAX)));
    } catch { /* storage refused or the list unreadable: this batch is dropped */ }
  };
  const noteError = (err, where = '', win = windowKind()) => {
    if (!debugOn) return;
    console.warn('[Steam Enhanced]', where || 'caught', err);
    const stack = String(err?.stack || '').split('\n').slice(1, 4).map((line) => line.trim()).join(' | ');
    debugQueue.push({ at: Date.now(), win, where, message: scrub(err?.message ?? err), stack: scrub(stack) });
    // One write a second at most: an error inside an observer pass can repeat every frame
    debugTimer ||= setTimeout(flushDebug, 1000);
  };
  const debug = {
    get on() {
      return debugOn;
    },
    set(on) {
      debugOn = Boolean(on);
      if (debugOn) return;
      clearTimeout(debugTimer);
      debugTimer = 0;
      debugQueue = [];
    },
    note: noteError,
    errors: () => {
      try {
        return JSON.parse(localStorage.getItem(DEBUG_KEY) || '[]');
      } catch {
        return []; // unreadable: as if empty
      }
    },
    clear: () => {
      try {
        localStorage.removeItem(DEBUG_KEY);
      } catch { /* storage refused: nothing kept to clear */ }
    },
    scrub,
  };

  const run = (fn, ...args) => {
    try {
      return fn(...args);
    } catch (err) {
      if (debugOn) noteError(err);
      return undefined;
    }
  };

  // Cache the React expando suffix after the first hit to avoid Object.keys() on hot paths.
  let fiberKeyHint = '';
  let propsKeyHint = '';

  const fiberKey = (el) => {
    if (!el) return undefined;
    if (fiberKeyHint && el[fiberKeyHint] !== undefined) return fiberKeyHint;
    const key = Object.keys(el).find(
      k => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
    );
    if (key) fiberKeyHint = key;
    return key;
  };

  const fiber = (el) => {
    const key = fiberKey(el);
    return key ? el[key] : null;
  };

  const liveFiber = (target) => {
    const nodeFiber = target && (target.nodeType ? fiber(target) : target);
    if (!nodeFiber) return null;
    let rootFiber = nodeFiber;
    while (rootFiber.return) rootFiber = rootFiber.return;
    const root = rootFiber.stateNode;
    return root?.current && root.current !== rootFiber && nodeFiber.alternate
      ? nodeFiber.alternate
      : nodeFiber;
  };

  const props = (el) => {
    if (!el) return null;
    if (propsKeyHint && el[propsKeyHint] !== undefined) return el[propsKeyHint];
    const key = Object.keys(el).find(
      k => k.startsWith('__reactProps$') || k.startsWith('__reactEventHandlers$')
    );
    if (key) propsKeyHint = key;
    return key ? el[key] : null;
  };

  // The first value `selector(props, fiber)` gives up el's fiber chain; `live` starts from the
  // current tree (liveFiber), for this render's props and hooks rather than the stale alternate's
  const fromProps = (el, maxDepth, selector, { live = false } = {}) => {
    for (let cur = live ? liveFiber(el) : fiber(el), depth = 0; cur && depth < maxDepth; cur = cur.return, depth++) {
      const memoized = cur.memoizedProps;
      if (!memoized || typeof memoized !== 'object') continue;
      const val = selector(memoized, cur);
      if (val !== undefined && val !== null) return val;
    }
    return undefined;
  };

  // The app (overview) a Library element was drawn for: a game row, a cover, a hover card;
  // { live }: from its live props (an element Steam redraws for another game)
  const isApp = (v) => v && typeof v === 'object' && typeof v.appid === 'number' && 'display_name' in v;
  const appOf = (el, { live = false } = {}) =>
    fromProps(el, 16, (q) => {
      for (const k of ['app', 'overview', 'appOverview']) {
        if (isApp(q[k])) return q[k];
      }
      for (const v of Object.values(q)) {
        if (isApp(v)) return v;
      }
      return null;
    }, { live });

  const findDown = (el, predicate, limit = 600) => {
    const start = fiber(el);
    const stack = start ? [start.child] : [];
    let visited = 0;
    while (stack.length && visited++ < limit) {
      const cur = stack.pop();
      if (!cur) continue;
      const memoized = cur.memoizedProps;
      if (memoized && typeof memoized === 'object' && predicate(memoized)) return memoized;
      if (cur.sibling) stack.push(cur.sibling);
      if (cur.child) stack.push(cur.child);
    }
    return null;
  };

  // Sets a custom property only when it changes (no style invalidation for a no-op write).
  const cssVar = (el, name, value) => {
    if (!el) return;
    if (value == null || value === '') {
      if (el.style.getPropertyValue(name)) el.style.removeProperty(name);
    } else if (el.style.getPropertyValue(name) !== String(value)) {
      el.style.setProperty(name, String(value));
    }
  };

  // A token's value from core/tokens.css, read off the root: px as a number, a duration in ms.
  const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  /*
   * Where a tip (a w × h box) goes beside its anchor's rect: on `side` ('top', 'bottom', 'left',
   * 'right'), centred on the anchor, kept TIP_EDGE inside the window (`win`, this one by default).
   * opts.flip: a top or bottom tip without room on its side takes the other. Returns
   * { left, top, side }; the caller writes it (its own box, a popup-layer spot, Steam's tip).
   */
  const TIP_EDGE = 8;
  const tipSpot = (rect, w, h, side = 'bottom', { gap = px('--se-space-2'), flip = false, win = window } = {}) => {
    const vw = win.document.documentElement.clientWidth || win.innerWidth;
    const vh = win.innerHeight;
    if (flip && side === 'top' && rect.top - gap - h < TIP_EDGE) side = 'bottom';
    else if (flip && side === 'bottom' && rect.bottom + gap + h > vh - TIP_EDGE) side = 'top';
    const midX = rect.left + rect.width / 2 - w / 2;
    const midY = rect.top + rect.height / 2 - h / 2;
    const at = {
      top: [midX, rect.top - gap - h],
      bottom: [midX, rect.bottom + gap],
      left: [rect.left - gap - w, midY],
      right: [rect.right + gap, midY],
    }[side];
    const clamp = (v, size, room) => Math.round(Math.max(TIP_EDGE, Math.min(room - size - TIP_EDGE, v)));
    return { left: clamp(at[0], w, vw), top: clamp(at[1], h, vh), side };
  };
  // Tokens read as numbers, kept per name: each read restyles <html>, the whole document after a
  // <body> class change (a menu opening paid ~47 ms). Only a theme setting re-points one
  // (options/: hover delays, Solid's popup room), so the settings store's changes clear them
  const kept = new Map();
  let keptFor = null;
  const keptToken = (name, parse) => {
    const settings = window.__se?.settings;
    if (settings !== keptFor) {
      // A new store (first use, or settings.js reloaded): its listeners start empty
      keptFor = settings;
      kept.clear();
      settings?.on(() => {
        kept.clear();
        // The new options sheet loads after this (client/loader.js applyOptions): again once it has
        const latest = [...document.querySelectorAll('style#se-options')].pop();
        latest?.addEventListener('load', () => kept.clear(), { once: true });
      });
    }
    if (kept.has(name)) return kept.get(name);
    const value = token(name);
    const out = parse(value);
    // Empty: the stylesheet isn't in yet, so read again next time
    if (value) kept.set(name, out);
    return out;
  };
  // A length token in px; a duration token in ms
  const px = (name) => keptToken(name, (value) => parseFloat(value) || 0);
  const ms = (name) => keptToken(name, (value) => {
    const n = parseFloat(value) || 0;
    return /ms$/.test(value) ? n : n * 1000;
  });

  /*
   * Hover intent: a popup that opens after the pointer rests on its trigger, so a pointer
   * passing over a list opens nothing. delay: a duration token's name (read at the first wait
   * that finds it, so the stylesheet needn't be in yet when a feature starts) or ms;
   * --se-hover-delay by default. enter(node, ...args) starts
   * the wait for node; show(node, ...args) runs once it ends. left(event) is true when a
   * mouseout takes the pointer out of the current node.
   */
  const hoverIntent = (show, delay) => {
    let node = null;
    let timer = 0;
    const cancel = () => {
      clearTimeout(timer);
      timer = 0;
      node = null;
    };
    return {
      get node() {
        return node;
      },
      enter(next, ...args) {
        cancel();
        node = next;
        timer = setTimeout(() => {
          timer = 0;
          show(next, ...args);
        }, typeof delay === 'number' ? delay : ms(delay || '--se-hover-delay'));
      },
      cancel,
      left: (event) => Boolean(node && node.contains(event.target) && !node.contains(event.relatedTarget)),
    };
  };

  const mark = (el, name, value = '') => {
    if (el && el.getAttribute(name) !== value) el.setAttribute(name, value);
  };

  const unmark = (el, name) => {
    if (el && el.hasAttribute(name)) el.removeAttribute(name);
  };

  const attr = (el, name, value) => {
    if (!el) return;
    if (value == null || value === false) unmark(el, name);
    else mark(el, name, String(value));
  };

  // Multiplexed document.body MutationObserver shared across feature modules.
  // Filters out no-op attribute/characterData writes to prevent observer feedback loops.
  const subscribers = [];
  const pendingSubs = new Set();
  let observer = null;
  let observerConfigKey = '';
  let scheduledFrame = 0;
  // How far past its time a throttle's timer counts as lost (enqueueSubscriber)
  const TIMER_LOST_MS = 1000;

  const hasRecordChanged = (record) => {
    if (record.type === 'attributes') {
      // An attributes record's target is always an Element (DOM spec)
      return record.target.getAttributeNS(record.attributeNamespace, record.attributeName) !== record.oldValue;
    }
    if (record.type === 'characterData') return record.target.data !== record.oldValue;
    return true;
  };

  // Per-dispatch memo of ignore/scope verdicts, so 20 subscribers sharing SE.inside(SE.SIDE)
  // walk closest() once per record target instead of once each.
  let verdicts = null;
  const verdict = (key, node, test) => {
    if (!verdicts) verdicts = new Map(); // a nested dispatch (takeRecords in a sync sub) cleared it
    let byNode = verdicts.get(key);
    if (!byNode) verdicts.set(key, (byNode = new Map()));
    let result = byNode.get(node);
    if (result === undefined) byNode.set(node, (result = !!run(test, node)));
    return result;
  };

  /*
   * A scope root that mounts or unmounts is a change for that scope too: its parent, the
   * record's target, sits outside it. Each added or removed element is tested once against every
   * subscriber's scope together (most of Steam's nodes hold none: one query settles all of them),
   * and only then against the one scope, each answer kept for the dispatch: tested per
   * subscriber, a page switch's large subtrees were searched once for each scope.
   */
  let allScopes = null; // every subscriber's scope as one selector list; null: build it again
  const scopesList = () =>
    (allScopes ??= [...new Set(subscribers.map((sub) => sub.scope).filter(Boolean))].join(', '));
  const holdsAnyScope = (node) => {
    const all = scopesList();
    return all ? verdict(' any', node, (el) => el.matches(all) || !!el.querySelector(all)) : false;
  };
  const holders = new Map(); // scope → its "holds one" test, built once
  const holdsScope = (scope) => {
    let test = holders.get(scope);
    if (!test) holders.set(scope, (test = (el) => el.matches(scope) || !!el.querySelector(scope)));
    return test;
  };
  const touchesScope = (scope, record) => {
    const test = holdsScope(scope);
    for (const list of [record.addedNodes, record.removedNodes]) {
      for (const node of list) {
        if (node.nodeType === 1 && holdsAnyScope(node) && verdict(` in ${scope}`, node, test)) return true;
      }
    }
    return false;
  };

  // A record a subscriber hears: its kind, not in what it ignores, and in its scope (the target
  // inside it, or a node holding it added or removed)
  const matchesSubscriber = (sub, record) => {
    const typeMatches =
      record.type === 'childList' ||
      (record.type === 'attributes'
        ? sub.attributes.includes(record.attributeName)
        : sub.characterData);
    if (!typeMatches) return false;
    const node = record.target;
    if (sub.changesIn && record.type !== 'childList' && !verdict(sub.changesIn, node, inside(sub.changesIn))) {
      return false;
    }
    // The scope first: its verdicts are shared by every subscriber with that scope, and it turns
    // away most records; an ignore's are its own
    if (
      sub.scope &&
      !verdict(sub.scope, node, inside(sub.scope)) &&
      !(record.type === 'childList' && touchesScope(sub.scope, record))
    ) {
      return false;
    }
    return !(sub.ignore && verdict(sub.ignore, node, sub.ignore));
  };

  // A subscriber's callback; one that throws is reported, the rest still run
  const warnRun = (fn, arg) => {
    try {
      fn(arg);
    } catch (err) {
      console.warn('[Steam Enhanced]', err);
    }
  };

  const invokeSubscriber = (sub) => {
    sub.last = performance.now();
    warnRun(sub.fn);
  };

  const flushFrame = () => {
    scheduledFrame = 0;
    const due = subscribers.filter(sub => pendingSubs.has(sub));
    pendingSubs.clear();
    for (const sub of due) invokeSubscriber(sub);
  };

  const enqueueSubscriber = (sub) => {
    if (sub.throttle) {
      const now = performance.now();
      // After Reload UI during a voice call, the main window drops timers set in its first
      // moments: one long overdue is taken as lost, or the subscriber would wait on it for good
      if (sub.timer && now < sub.due + TIMER_LOST_MS) return;
      clearTimeout(sub.timer);
      sub.timer = 0;
      const remaining = sub.last + sub.throttle - now;
      if (remaining > 0) {
        sub.due = now + remaining;
        sub.timer = setTimeout(() => {
          sub.timer = 0;
          enqueueSubscriber(sub);
        }, remaining);
        return;
      }
    }
    pendingSubs.add(sub);
    if (!scheduledFrame) scheduledFrame = requestAnimationFrame(flushFrame);
  };

  const dispatchRecords = (records, excludedSub) => {
    if (!records.length) return;
    const activeRecords = [];
    const mutatedAttrs = new Set();
    let hasChildList = false;
    let hasCharData = false;

    for (const record of records) {
      if (!hasRecordChanged(record)) continue;
      activeRecords.push(record);
      if (record.type === 'childList') hasChildList = true;
      else if (record.type === 'attributes') mutatedAttrs.add(record.attributeName);
      else hasCharData = true;
    }
    if (!activeRecords.length) return;

    verdicts = new Map();
    for (const sub of subscribers) {
      if (sub === excludedSub) continue;
      const filtered = !!(sub.ignore || sub.scope || sub.changesIn);
      if (
        !filtered &&
        !hasChildList &&
        !(hasCharData && sub.characterData) &&
        !sub.attributes.some(attrName => mutatedAttrs.has(attrName))
      ) {
        continue;
      }
      if (sub.records) {
        // Its records, read once: a subscriber that takes them gets them filtered here
        const matched = activeRecords.filter(record => matchesSubscriber(sub, record));
        if (!filtered || matched.length) warnRun(sub.fn, matched);
        continue;
      }
      if (filtered && !activeRecords.some(record => matchesSubscriber(sub, record))) continue;
      if (sub.sync && !sub.throttle) {
        invokeSubscriber(sub);
      } else {
        enqueueSubscriber(sub);
      }
    }
    verdicts = null;
  };

  let waitingForBody = false;
  const syncObserver = () => {
    if (!document.body) {
      if (!waitingForBody) {
        waitingForBody = true;
        addEventListener('DOMContentLoaded', () => {
          waitingForBody = false;
          syncObserver();
        }, { once: true });
      }
      return;
    }
    if (!subscribers.length) {
      if (observer) {
        observer.disconnect();
        observer = null;
        observerConfigKey = '';
      }
      return;
    }
    const attrs = [...new Set(subscribers.flatMap(sub => sub.attributes))].sort();
    const watchText = subscribers.some(sub => sub.characterData);
    const key = attrs.join(',') + (watchText ? '|text' : '');
    if (observer && key === observerConfigKey) return;

    if (observer) dispatchRecords(observer.takeRecords());
    else observer = new MutationObserver(records => dispatchRecords(records));

    observerConfigKey = key;
    observer.disconnect();
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      ...(watchText ? { characterData: true, characterDataOldValue: true } : {}),
      ...(attrs.length ? { attributes: true, attributeOldValue: true, attributeFilter: attrs } : {}),
    });
  };

  /*
   * Subscribes to body mutations. Non-sync subscribers are already coalesced into one rAF, so
   * callers don't need their own frame scheduling. Options:
   *   scope       only mutations inside this selector count (cheapest way to stay quiet)
   *   ignore      node => true to skip mutations under that node
   *   attributes  attribute names to watch (each widens the shared observer: keep it short)
   *   changesIn   attribute and text changes count only inside this selector (nodes added or
   *               removed still count anywhere): a class watched for one area, not every hover
   *   characterData, throttle (ms), sync (run inside the observer callback), records (get them)
   */
  const watch = (fn, opts = {}) => {
    const sub = {
      scope: typeof opts.scope === 'string' && opts.scope ? opts.scope : null,
      changesIn: typeof opts.changesIn === 'string' && opts.changesIn ? opts.changesIn : null,
      fn,
      attributes: opts.attributes || [],
      characterData: !!opts.characterData,
      sync: !!opts.sync,
      records: !!opts.records,
      throttle: Math.max(0, Number(opts.throttle) || 0),
      ignore: typeof opts.ignore === 'function' ? opts.ignore : null,
      last: -Infinity,
      timer: 0,
    };
    subscribers.push(sub);
    allScopes = null;
    syncObserver();
    // Out of the queue, its throttle's timer cleared (clearTimeout(0) does nothing)
    const unqueue = () => {
      pendingSubs.delete(sub);
      clearTimeout(sub.timer);
      sub.timer = 0;
    };
    return {
      disconnect() {
        const idx = subscribers.indexOf(sub);
        if (idx < 0) return;
        subscribers.splice(idx, 1);
        allScopes = null;
        unqueue();
        syncObserver();
      },
      takeRecords() {
        if (observer) dispatchRecords(observer.takeRecords(), sub);
        unqueue();
        return [];
      },
    };
  };

  // One predicate per selector, so verdicts are shared between subscribers using the same one.
  const insideCache = new Map();
  const inside = (selector) => {
    let test = insideCache.get(selector);
    if (!test) {
      test = (node) => {
        const el = node?.nodeType === 1 ? node : node?.parentElement;
        return !!el?.closest?.(selector);
      };
      insideCache.set(selector, test);
    }
    return test;
  };

  // High-frequency chrome regions excluded by content-area observers.
  const SIDE = `.${C.TopBar}, .${C.GameListHomeAndSearch_Container}, .se-fdock, .se-fd-fly, .se-fd-menu`;

  // checkVisibility() answers "has a box" from style alone; getClientRects() forced a layout,
  // and polls ask this every tick
  const hasBox = (el) => (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0);
  const visible = (target) => {
    const nodes = typeof target === 'string' ? document.querySelectorAll(target) : [target];
    return [...nodes].some(el => el?.isConnected && !el.closest('[hidden]') && hasBox(el));
  };

  /*
   * fn runs once right after the window's next layout: a ResizeObserver's first callback on el,
   * which Chromium calls once layout is done, so reading geometry or visibility there costs
   * nothing. For reads that would otherwise land mid-build (a page still drawing, a big grid
   * redrawing under a scroll) and force a style pass and a layout of their own. Returns
   * `{ cancel() }`, for a feature whose destroy() must keep a queued fn from running.
   */
  const afterLayoutQueue = new Map(); // el → [fn]
  let afterLayoutObserver = null;
  const afterLayout = (el, fn) => {
    afterLayoutObserver ??= new ResizeObserver((entries) => {
      for (const { target } of entries) {
        afterLayoutObserver.unobserve(target);
        const fns = afterLayoutQueue.get(target) || [];
        afterLayoutQueue.delete(target);
        for (const queued of fns) run(queued);
      }
    });
    if (!afterLayoutQueue.has(el)) afterLayoutQueue.set(el, []);
    afterLayoutQueue.get(el).push(fn);
    afterLayoutObserver.observe(el);
    return {
      cancel() {
        const fns = afterLayoutQueue.get(el);
        const at = fns ? fns.indexOf(fn) : -1;
        if (at < 0) return;
        fns.splice(at, 1);
        if (fns.length) return;
        afterLayoutQueue.delete(el);
        afterLayoutObserver.unobserve(el);
      },
    };
  };

  /*
   * One step of a feature's pass, run at once: `SE.perfStep('measure', () => measure())`. The
   * profiler (dev/perf.js) times each name as a row of its own ("step measure"), so a slow pass
   * shows which step costs; without it this is only the call.
   */
  const perfStep = (name, fn) => fn();

  /*
   * Custom properties for a few boxes, in one rule of a <style> of their own (`id`) aimed at
   * those boxes (`scopes`, selectors) at no weight (:where()), so any rule of the theme on the same
   * box still wins, as it won over the inherited value. On <body> an inherited value restyled
   * the whole window per change; here only the scoped boxes and what they hold. `set(name,
   * value)` (null or '' removes), `get(name)`, `clear()`.
   */
  const scopedVars = (id, scopes) => {
    const values = new Map();
    let sheet = null;
    const selector = scopes.map((scope) => `:where(${scope})`).join(',');
    const write = () => {
      const text = values.size ? `${selector}{${[...values].map(([k, v]) => `${k}:${v}`).join(';')}}` : '';
      if (!sheet) {
        if (!text) return;
        sheet = document.createElement('style');
        sheet.id = id;
      }
      if (!sheet.isConnected) document.head.append(sheet);
      if (sheet.textContent !== text) sheet.textContent = text;
    };
    return {
      set(name, value) {
        if (value == null || value === '') {
          if (!values.delete(name)) return;
        } else {
          if (values.get(name) === String(value)) return;
          values.set(name, String(value));
        }
        write();
      },
      get: (name) => values.get(name) ?? null,
      clear() {
        values.clear();
        write();
      },
    };
  };

  /*
   * The title bar's measured sizes (the search box's place, the views' and brand's widths, the
   * Steam button's, the announcement colours: title-bar.js, title-bar-search.js,
   * header-actions.js), read in the title bar, the Library sidebar's header (its search box and
   * Filters panel) and Friends Panel's root
   */
  const chromeVars = scopedVars('se-chrome-vars', [`.${C.TopBar}`, '.se-sidebar-icons', '#sfp-root']);

  /*
   * Elements' rects without a layout of their own: an IntersectionObserver's first entries,
   * taken at the window's next rendering. Read at once, or even right after layout, they paid the
   * layout Steam leaves pending while it builds a page or as a scroll ends (~30-50 ms on Home).
   * fn gets them in els' order. Returns `{ cancel() }`.
   */
  const rectsOf = (els, fn) => {
    const io = new IntersectionObserver((entries) => {
      io.disconnect();
      const rects = new Map(entries.map((entry) => [entry.target, entry.boundingClientRect]));
      run(() => fn(els.map((el) => rects.get(el))));
    });
    for (const el of els) io.observe(el);
    return { cancel: () => io.disconnect() };
  };

  /*
   * fn runs right after this window's next layout (afterLayout on <html>, which always has a
   * box), for timer-driven visibility and geometry reads: a timer lands mid-build as often as
   * not, and its read paid the pending style pass. While the window scrolls it waits for the
   * scroll to stop (SCROLL_QUIET_MS without a scroll event): Steam redraws Home's shelves and
   * big grids all through a scroll from ResizeObservers of its own, which run before this one,
   * so a read there still paid a layout of the page (a Home scroll's polls, ~170 ms in 8 s).
   * A window that draws no frame (occluded) runs fn after SETTLE_BACKSTOP_MS instead. Another
   * window's document can't be observed from here: fn runs at once.
   */
  const SETTLE_BACKSTOP_MS = 1000;
  const SCROLL_QUIET_MS = 150;
  let scrollQuietAt = 0;
  // Kept for the window's life, as the runtime is: one timestamp per scroll event
  addEventListener('scroll', () => { scrollQuietAt = performance.now() + SCROLL_QUIET_MS; }, { capture: true, passive: true });
  const scrolling = () => performance.now() < scrollQuietAt;
  const settled = (fn, doc = document) => {
    if (doc !== document) {
      run(fn);
      return;
    }
    let done = false;
    let backstop = 0;
    let waiting = null; // the one afterLayout wait: each arm replaces it, or they'd multiply
    const attempt = () => {
      if (done) return;
      // Still scrolling: tried again after a later layout (armed from a frame, not from inside
      // the observer's callback, where a new observation of <html> waits a frame and Chromium
      // reports the loop)
      if (scrolling()) {
        requestAnimationFrame(arm);
        return;
      }
      done = true;
      clearTimeout(backstop);
      run(fn);
    };
    const arm = () => {
      if (done) return;
      clearTimeout(backstop);
      backstop = setTimeout(attempt, SETTLE_BACKSTOP_MS);
      waiting?.cancel();
      waiting = afterLayout(document.documentElement, attempt);
    };
    arm();
  };

  const poll = (fn, delay, opts = {}) => {
    const doc = opts.document || document;
    const win = doc.defaultView;
    // While inactive, re-check `active` every 0.5-1.5 s, scaled to the poll's own
    // delay, so an idle poll's layout read stays rare. Watchers call refresh() to wake it sooner.
    const idleInterval = Number(opts.idle) || Math.min(Math.max(delay, 500), 1500);
    let lastWake = 0;
    let timer = null;
    let stopped = false;
    let isActive = false;
    let dueAt = 0;
    const arm = (ms) => {
      dueAt = performance.now() + ms;
      timer = setTimeout(tick, ms);
    };

    const isDocumentVisible = () => !win?.closed && doc.visibilityState !== 'hidden';

    // `active` usually asks visibility and fn often reads layout: both wait for the next
    // layout (settled), where a timer landing mid-build no longer pays the style pass.
    // A refresh() while a pass waits joins it: that pass then runs fn too
    let settling = false;
    let runPending = false;
    const pass = () => {
      const runFn = runPending;
      settling = false;
      runPending = false;
      if (stopped || !isDocumentVisible()) {
        isActive = false;
        return;
      }
      isActive = !opts.active || !!run(opts.active);
      if (isActive && runFn) {
        try {
          fn();
        } catch (err) {
          console.warn('[Steam Enhanced]', err);
        }
      }
      if (!stopped && timer === null) arm(isActive ? delay : idleInterval);
    };
    const tick = (runFn = true) => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (stopped || !isDocumentVisible()) {
        isActive = false;
        return;
      }
      runPending ||= runFn;
      if (settling) return;
      settling = true;
      settled(pass, doc);
    };

    const wake = () => {
      const now = performance.now();
      // A timer long past its time was lost (TIMER_LOST_MS): waking runs the poll again
      const lost = timer !== null && now > dueAt + TIMER_LOST_MS;
      if (stopped || !isDocumentVisible() || (timer !== null && isActive && !lost)) return;
      if (timer !== null && now - lastWake < 100) return; // resize fires per frame
      lastWake = now;
      tick();
    };

    const wakeEvents = ['resize', 'focus', 'pageshow'];
    doc.addEventListener('visibilitychange', wake);
    for (const type of wakeEvents) win?.addEventListener?.(type, wake);

    // The first pass only asks `active`, to pick the first delay: callers run fn themselves
    tick(false);

    return {
      refresh: wake,
      disconnect() {
        stopped = true;
        if (timer !== null) clearTimeout(timer);
        timer = null;
        doc.removeEventListener('visibilitychange', wake);
        for (const type of wakeEvents) win?.removeEventListener?.(type, wake);
      },
    };
  };

  /* ---------- Small shared helpers ---------- */

  // Listener tied to a dialog's cleanup list: adds it now, removes it when the list runs.
  const listenInto = (list) => (target, type, fn, options) => {
    target.addEventListener(type, fn, options);
    list.push(() => target.removeEventListener(type, fn, options));
  };

  // A labelled try: attempt(fn, fallback) runs fn and, if it throws, warns under `label` and
  // returns `fallback`. One per feature: const attempt = SE.attempt('Install');
  const attempt = (label) => (fn, fallback) => {
    try {
      return fn();
    } catch (err) {
      if (debugOn) noteError(err, label); // logs it too
      else console.warn(`[Steam Enhanced] ${label}:`, err);
      return fallback;
    }
  };

  // Copies text to the clipboard of `win`: the async API, else a selected textarea (some Steam
  // windows refuse the API). Resolves true once copied.
  const copy = async (text, win = window) => {
    try {
      await win.navigator.clipboard.writeText(text);
      return true;
    } catch { /* the clipboard refused: the caller says so */ }
    const doc = win.document;
    const area = doc.createElement('textarea');
    area.value = text;
    area.readOnly = true;
    area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
    (doc.body ?? doc.documentElement).append(area);
    area.select();
    let copied = false;
    try {
      copied = doc.execCommand('copy');
    } catch { /* the clipboard refused: the caller says so */ }
    area.remove();
    return copied;
  };

  // The theme's version, from its own skin.json: fetched once per window. Resolves null if the
  // manifest can't be read.
  const coreSrc =
    document.currentScript?.src ||
    [...document.scripts].find(script => /\/core\/core\.js(?:[?#]|$)/.test(script.src))?.src;
  let versionRequest = null;
  const themeVersion = () =>
    (versionRequest ??= coreSrc
      ? fetch(new URL('../skin.json', coreSrc), { cache: 'no-store' })
          .then(response => response.json())
          .then(skin => (typeof skin?.version === 'string' && skin.version ? skin.version : null))
          .catch(() => null)
      : Promise.resolve(null));

  /*
   * Runs fn at most once per frame while `root`'s subtree changes. Changes on or inside nodes
   * `ignore(node)` claims (the theme's own) don't count. options: attributes (names to watch),
   * characterData. Returns { schedule, disconnect }; schedule() queues a run by hand.
   */
  const onChange = (root, fn, { attributes = null, characterData = false, ignore = null } = {}) => {
    // A subscriber on the window's one shared observer (watch), kept to mutations inside root;
    // the theme's own nodes (ignore) don't count, added or removed
    let frame = 0;
    const theirs = (node) => !ignore || !ignore(node);
    const schedule = () => {
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          fn();
        });
      }
    };
    const sub = watch((records) => {
      const changed = records.some(
        record =>
          theirs(record.target) &&
          (record.type !== 'childList' || [...record.addedNodes, ...record.removedNodes].some(theirs))
      );
      if (changed) schedule();
    }, {
      records: true,
      attributes: attributes || [],
      characterData,
      ignore: (node) => !root.isConnected || !root.contains(node),
    });
    return {
      schedule,
      disconnect() {
        sub.disconnect();
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
      },
    };
  };

  /*
   * One view per root. find() lists the roots on the page; create(root) builds a view (an object
   * with destroy()) or returns nothing to try that root again on the next scan. Scans run on
   * page changes (SE.watch with `options`), and a view whose root has left the page is
   * destroyed. Returns { views, scan, destroy }; views maps root -> view.
   */
  const mount = (label, find, create, options = {}) => {
    const tryIt = attempt(label);
    const views = new Map();
    // A view that subscribes while it's made can widen the shared observer, which hands over its
    // pending records at once and runs this scan again: a root being made is skipped
    const making = new Set();
    const scan = () => {
      for (const [root, view] of views) {
        if (root.isConnected) continue;
        views.delete(root);
        tryIt(() => view.destroy());
      }
      for (const root of tryIt(find, [])) {
        if (!root || views.has(root) || making.has(root)) continue;
        making.add(root);
        const view = tryIt(() => create(root), null);
        making.delete(root);
        if (view) views.set(root, view);
      }
    };
    const watcher = watch(scan, options);
    scan();
    return {
      views,
      scan,
      destroy() {
        watcher.disconnect();
        for (const view of views.values()) tryIt(() => view.destroy());
        views.clear();
      },
    };
  };

  window.__se = {
    C,
    run,
    fiber,
    liveFiber,
    props,
    fromProps,
    appOf,
    findDown,
    cssVar,
    px,
    tipSpot,
    hoverIntent,
    mark,
    unmark,
    attr,
    watch,
    visible,
    afterLayout,
    settled,
    scrolling,
    rectsOf,
    scopedVars,
    chromeVars,
    perfStep,
    poll,
    inside,
    attempt,
    listenInto,
    copy,
    debug,
    themeVersion,
    onChange,
    mount,
    SIDE,
    inSide: inside(SIDE),
  };
  dispatchEvent(new Event('se-core'));
})();
