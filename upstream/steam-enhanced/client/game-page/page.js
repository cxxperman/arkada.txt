/*
 * Page-wide parts: the scroll-to-top button and the review prompt.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { own, ownClasses } = ns;
  const { live } = ns;

  const { C, mark, cssVar: setVar } = SE;

  const TOP_BTN = `:is(.${C.ScrollToTopButton}, .ScrollToTopButton)`;

  /*
   * Steam shows the button only once its scroller is scrolled, so it is placed from scrolls,
   * never from the page's pass: there, the first read paid the style pass of a page still being
   * drawn. A scroller's first scroll places it at once (after that layout), later ones once they
   * settle; a window resize places every button. A scroller resizing (topSizer) places it again
   * once that settles too, and only while scrolled (the button may show): a page being built
   * resizes its scroller over and over.
   */
  live.topSizer = undefined;
  const placedFor = new WeakMap();
  const topChecked = new WeakSet(); // wrappers checked by anchorWrap; per instance, so a reload re-checks
  const lastProgress = new WeakMap(); // btn → its scroller's last progress (0 to 1)
  const traceCorner = new WeakMap(); // a button's face → the --se-top-radius its trace was drawn for

  // A button serves one scroller: the one it served before is let go, and so is a scroller Steam
  // removed (a removed box reports one last resize), so replaced pages aren't kept alive
  function watchScroller(btn, sc) {
    live.topSizer ??= new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (!entry.target.isConnected) {
          live.topSizer.unobserve(entry.target);
          continue;
        }
        const btn = topFor.get(entry.target);
        if (btn?.__seSc !== entry.target) continue;
        placedFor.delete(btn);
        // Scrolled (the button may show): placed once things settle, as after a scroll. Not
        // here: leaving a scrolled page resizes the scroller while the next one is drawn.
        if (lastProgress.get(btn) > 0) settleLater(entry.target);
      }
    });
    const old = btn.__seSc;
    if (old && old !== sc) live.topSizer.unobserve(old);
    btn.__seSc = sc;
    topFor.set(sc, btn);
    live.topSizer.observe(sc);
  }

  // The progress trace (activity-feed.css strokes it) in Steam's face, its corners the button's
  // (the Corners setting's), redrawn when they change; numbers only, swept on destroy with the
  // page's own nodes. Its line: web/shared/scroll-top.js's traceSVG
  ownClasses.add('se-top-trace');
  const traceSVG = (radius) => {
    const h = 1.5, far = 48 - h;
    const r = Math.min(22.5, Math.max(0, (parseFloat(radius) || 0) - h));
    const a = `A${r} ${r} 0 0 1`;
    const d = `M24 ${h}H${far - r}${a} ${far} ${h + r}V${far - r}${a} ${far - r} ${far}H${h + r}${a} ${h} ${far - r}V${h + r}${a} ${h + r} ${h}Z`;
    return `<svg class="se-top-trace" viewBox="0 0 48 48" aria-hidden="true"><path d="${d}" pathLength="100"/></svg>`;
  };

  // How far down its scroller is, as the button's edge trace shows it (0 to 1). The corners are
  // read first, with the caller's reads (after a write it would pay a style pass): read each time,
  // so a Corners change shows (onOptionsLoad)
  const setProgress = (btn, top, max) => {
    const face = btn.firstElementChild;
    const corner = face?.tagName === 'DIV' ? getComputedStyle(face).getPropertyValue('--se-top-radius').trim() : null;
    const at = max > 0 ? Math.min(1, Math.max(0, top / max)) : 0;
    lastProgress.set(btn, at);
    setVar(btn, '--se-scroll', at.toFixed(3));
    if (corner === null || traceCorner.get(face) === corner) return;
    traceCorner.set(face, corner);
    face.querySelector(':scope > .se-top-trace')?.remove();
    face.insertAdjacentHTML('beforeend', traceSVG(corner));
  };

  // A wrapper that isn't Steam's position box holds the button: it anchors it (one read each)
  function anchorWrap(wrap) {
    if (topChecked.has(wrap)) return;
    topChecked.add(wrap);
    if (
      !wrap.matches(`:is(.${C.ScrollToTopButtonPosition}, .ScrollToTopButtonPosition)`) &&
      getComputedStyle(wrap).position === 'static'
    ) {
      mark(wrap, 'data-se-top-host');
    }
  }

  function placeTop(btn) {
    const sc = btn.__seSc;
    if (!sc?.isConnected) return;
    placedFor.set(btn, sc);
    if (!servesScroller(btn, sc)) {
      live.topSizer?.unobserve(sc);
      btn.__seSc = null;
      return;
    }
    // Every read before the first write (the trace's): a read after it paid a style pass
    const top = sc.scrollTop;
    const max = sc.scrollHeight - sc.clientHeight;
    const wrap = btn.parentElement;
    if (!wrap) {
      setProgress(btn, top, max);
      return;
    }
    anchorWrap(wrap); // its one mark, once per wrapper, before its place is read
    const o = wrap.getBoundingClientRect();
    const r = sc.getBoundingClientRect();
    const bar = sc.offsetWidth - sc.clientWidth;
    setProgress(btn, top, max);
    setVar(btn, '--se-top-x', `${Math.round(r.right - o.left - bar - 48 - 20)}px`);
    setVar(btn, '--se-top-y', `${Math.round(Math.min(r.bottom, innerHeight) - o.top - 48 - 20)}px`);
  }

  /*
   * A button belongs to a scroller only if the scroller holds it, or sits under it. Without
   * this, scrolling the game list (also tall, and a near relative in the DOM) handed the
   * page's button the list's box, and the button was drawn in the header beside the list.
   */
  function servesScroller(btn, sc) {
    if (sc.contains(btn)) return true;
    const host = btn.parentElement?.parentElement;
    if (!host) return false;
    const a = sc.getBoundingClientRect();
    const b = host.getBoundingClientRect();
    const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    return a.width > 0 && overlap >= a.width * 0.5;
  }

  /*
   * The trace follows a scroll once it settles (SCROLL_SETTLE_MS after the last event), its reads
   * taken right after the next layout (SE.afterLayout). Read in the event, its frame or after its
   * paint, each cost a style pass and a layout while the page was still being drawn (a virtualized
   * grid redrawing under the scroll: Home's Uncategorized). A scroll doesn't move the scroller's
   * box or the button's place: those are measured on a scroller's first scroll, and when either
   * resizes (topSizer, onResizeTop).
   */
  const SCROLL_SETTLE_MS = 120;
  const scrolled = new Set(); // every scroller moved since the last settle, not just the last one
  live.scrollTimer = 0;
  live.layoutWaits = new Set(); // queued placeScrolled reads, cancelled by destroy (main.js)
  const topFor = new WeakMap();

  // Scrollers already scrolled once
  const tried = new WeakSet();

  function onAnyScroll(e) {
    const t = e.target === document ? document.scrollingElement : e.target;
    // A scroller's first scroll places its button now, before Steam shows it. Later ones wait to
    // settle: leaving a scrolled page scrolls its scroller back while the next page is drawn, and
    // a button placed before keeps that place meanwhile.
    if (t instanceof Element && !tried.has(t)) {
      tried.add(t);
      placeAfterLayout(t);
    }
    // Then debounced: the trace follows once the scroll has settled
    settleLater(t);
  }

  function settleLater(t) {
    if (t instanceof Element) scrolled.add(t);
    clearTimeout(live.scrollTimer);
    live.scrollTimer = setTimeout(() => {
      live.scrollTimer = 0;
      for (const el of scrolled) placeAfterLayout(el);
      scrolled.clear();
    }, SCROLL_SETTLE_MS);
  }

  function placeAfterLayout(t) {
    const wait = SE.afterLayout(t, () => {
      live.layoutWaits.delete(wait);
      // Read before placeScrolled writes the trace: read after, it forced a style pass of all Steam
      // had changed (up to ~47 ms a settle on a long feed)
      const atTop = live.bandStale && t.isConnected && t.scrollTop === 0;
      placeScrolled(t);
      // Back at the top with the band's size skipped while scrolled (layout.js)
      if (atTop) ns.refitBand?.();
    });
    live.layoutWaits.add(wait);
  }

  function placeScrolled(t) {
    if (!t.isConnected || t.closest(SE.SIDE)) return;
    const known = topFor.get(t);
    if (known && !known.isConnected) topFor.delete(t);
    if (known?.isConnected && known.__seSc === t && placedFor.get(known) === t) {
      setProgress(known, t.scrollTop, t.scrollHeight - t.clientHeight);
      return;
    }
    if (t.clientHeight < innerHeight * 0.6 || t.scrollHeight - t.clientHeight < 50) return;
    if (known?.isConnected && known.__seSc === t) {
      placeTop(known);
      return;
    }
    let best = null;
    let bestSteps = 7;
    for (const btn of document.querySelectorAll(TOP_BTN)) {
      if (!servesScroller(btn, t)) continue;
      let steps = 0;
      for (let n = btn.parentElement; n && steps < bestSteps; n = n.parentElement, steps++) {
        if (n === t || n.contains(t)) break;
      }
      if (steps < bestSteps) {
        best = btn;
        bestSteps = steps;
      }
    }
    if (!best) return;
    watchScroller(best, t);
    placeTop(best);
  }

  // A window resize, throttled to a frame: a drag fires resize many times between frames
  live.resizeFrame = 0;
  function onResizeTop() {
    if (live.resizeFrame) return;
    live.resizeFrame = requestAnimationFrame(() => {
      live.resizeFrame = 0;
      for (const btn of document.querySelectorAll(TOP_BTN)) placeTop(btn);
    });
  }

  const RV_BOX = `.${C.ReviewContainer}`;
  const RV_ROW = `.${C.WriteReviewContainer_RatingContainer}`;
  const RV_TIME = `.${C.WriteReviewContainer_Playtime}`;
  const RV_ASK = `.${C.RecommendGame}`;
  const RV_BTN = `:is(.${C.ReviewThumbButton}, .${C.CompactThumbButton})`;
  const RV_UP = `.${C.Up}`;
  const RV_DOWN = `.${C.Down}`;

  /*
   * No review yet, and no thumbs to pick from (the side card's short form: the playtime and one
   * "Write a review for …" button): the button is drawn as the card's foot link, as Edit My Review
   * is once there is one (cards.css data-se-rv-write)
   */
  function placeWriteReview() {
    for (const sec of document.querySelectorAll('[data-se-sec="review"]')) {
      for (const b of sec.querySelectorAll('button, .DialogButton')) {
        const write = !b.matches(`.se-ach-view, [data-se-replaced], ${RV_BTN}`) && !b.closest(RV_BOX) && !b.querySelector('svg, img');
        SE.attr(b, 'data-se-rv-write', write ? '' : null);
      }
    }
  }

  /*
   * The review prompt as your own entry atop the feed (overview.css): your picture with its status
   * ring, "You played it for 13 hours" as its headline, the question as its line, Yes / No / Maybe
   * Later in the likes row's look. Steam's words where they aren't English.
   */
  function placeReviewPrompt() {
    placeWriteReview();
    for (const box of document.querySelectorAll(RV_BOX)) {
      const time = box.querySelector(RV_TIME);
      const row = box.querySelector(RV_ROW);
      if (!time || !row) continue;
      let pic = box.querySelector(':scope > .se-rv-av');
      if (!pic) {
        pic = own('img', 'se-rv-av');
        pic.alt = '';
      }
      const me = ns.myPersona?.();
      const src = SE.run(() => me.avatar_url_medium);
      if (src && pic.getAttribute('src') !== src) pic.src = src;
      if (me) mark(pic, 'data-se-fr-state', ns.frState(me));
      if (box.firstElementChild !== pic) box.prepend(pic);
      const said = time.textContent.trim();
      const m = said.match(/^You[\x27’]ve played for ([\d.,]+)\s+(\S+)$/i);
      SE.attr(time, 'data-se-rv-text', m ? SE.t('played it for {amount} {unit}', { amount: m[1], unit: m[2] }) : null);
      const btns = [...box.querySelectorAll(RV_BTN)];
      const pics = btns.filter((b) => b.querySelector('svg, img'));
      btns.forEach((b, n) => {
        const kind = b.querySelector(RV_UP)
          ? 'up'
          : b.querySelector(RV_DOWN)
            ? 'down'
            : pics.length
              ? pics.includes(b)
                ? pics.indexOf(b)
                  ? 'down'
                  : 'up'
                : 'later'
              : ['up', 'down', 'later'][n];
        if (kind) mark(b, 'data-se-rv-btn', kind);
      });
      const ask = box.querySelector(RV_ASK);
      if (ask) {
        const recommend = /^Would you recommend this game to other players\?$/i.test(ask.textContent.trim());
        SE.attr(ask, 'data-se-rv-text', recommend ? SE.t('Would you recommend it? Your review helps other players decide.') : null);
      }
    }
  }

  // A settings change's sheet in (<style id="se-options">, client/loader.js applyOptions): the
  // buttons placed again, their traces redrawn for new corners at once, not on the next scroll
  const onOptionsLoad = (e) => {
    if (e.target.id === 'se-options') onResizeTop();
  };

  Object.assign(ns, { onAnyScroll, onOptionsLoad, onResizeTop, placeReviewPrompt });
})(window.__se);
