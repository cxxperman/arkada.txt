/*
 * Game page summary (/app/<id>/...), right under the hero and its row of Steam's own Wishlist,
 * Follow, Ignore and View Your Queue buttons: a band of two columns (the overview card: the
 * game's wide cover, the short description, the glance block's facts and the popular tags; the
 * screenshots and trailers), ending with the window's first screen (the hero gives up the
 * height).
 *
 * Read from Steam's page (the glance's originals are hidden; the right column's further down stay):
 *   description         the glance block (.glance_ctn): its snippet, then its popular tags as
 *                       chips under it, the last a "+" that opens Steam's tag dialog
 *   facts               the glance block's review and date rows (Steam's and the extensions')
 *   cover               the game's wide header art (dom.artURLs), cropped to the band's room
 *   trailers            Steam's media carousel (app/trailers.js): tiles under the screenshots
 *                       that open Steam's own fullscreen player on that trailer
 *   buy                 #game_area_purchase: a Buy button with the first offer's price joins
 *                       Steam's buttons and scrolls down to the purchase boxes; for an owned
 *                       game it becomes Steam's "Play Now" / "Install" and clicks that link
 *   screenshots         the highlight player (it stays; the tiles open app/viewer.js)
 * Late parts fill in when they arrive; each part is rebuilt only when its content changes.
 * The buttons stay where Steam put them (.queue_and_playtime): Steam places their menus from
 * their own ancestors, so moving them misplaces the menus. app/summary.css reorders the page
 * instead (hero with the buttons at its foot, strip, media) and styles them; the row's height
 * is measured here (--se-app-actions-h) so the hero makes room for it.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const ROOT_FLAG = 'se-app-summary-on';

  web.define(async (dom) => {
    const { el, squash, ready, scope, t } = dom;
    const [{ createViewer }, { findCarousel, readTrailers, readTrailerMedia, openTrailer }, { createPlayer }] = await Promise.all([
      Promise.resolve(web.parts.viewer),
      Promise.resolve(web.parts.trailers),
      Promise.resolve(web.parts.player),
      ready(),
    ]);

    const life = scope();
    const media = document.querySelector('.page_top_area .game_media_and_summary_ctn');
    const glance = document.querySelector('.glance_ctn');
    if (!media || !glance) return () => life.destroy();

    const text = (node) => squash(node?.textContent);

    /* ---------- Left: overview ---------- */

    const description = text(glance.querySelector('.game_description_snippet'));

    /*
     * The popular tags under the description, as links to their store pages, on one line: as many
     * as fit, the rest hidden whole (fitTags); the "+" right after the last one clicks Steam's
     * own, which opens the tag dialog (see all tags, add your own).
     */
    const MAX_TAGS = 12;
    const tagLinks = [...glance.querySelectorAll('.glance_tags.popular_tags a.app_tag')]
      .map((tag) => ({ label: text(tag), href: tag.href }))
      .filter((tag) => tag.label)
      .slice(0, MAX_TAGS)
      .map((tag) => el('a', { class: 'se-app-summary__tag', href: tag.href, text: tag.label }));
    const steamPlus = glance.querySelector('.glance_tags .app_tag.add_button');
    const tagButton = steamPlus
      ? el('button', { class: 'se-app-summary__tag se-app-summary__tag--more', type: 'button', text: '+', 'aria-label': t('Tags'), title: t('Tags') })
      : null;
    if (tagButton) life.listen(tagButton, 'click', () => steamPlus.click());
    const tags = tagLinks.length || tagButton
      ? el('div', { class: 'se-app-summary__tags', 'aria-label': t('Popular tags') }, [...tagLinks, tagButton])
      : null;

    /*
     * The tags that fit the line beside the "+", from widths read once with all of them shown (a
     * chip's width never changes); refitted when the line's width does (its ResizeObserver entry:
     * no layout read of its own after the first).
     */
    let tagWidths = null;
    let tagGap = 0;
    const fitTags = ([entry]) => {
      if (!tagWidths) {
        tagWidths = tagLinks.map((tag) => tag.offsetWidth);
        tagGap = parseFloat(getComputedStyle(tags).columnGap) || 0;
      }
      let room = entry.contentRect.width - (tagButton ? tagButton.offsetWidth + tagGap : 0);
      tagLinks.forEach((tag, index) => {
        room -= tagWidths[index] + (index ? tagGap : 0);
        tag.hidden = room < 0;
      });
    };
    if (tags && tagLinks.length) {
      const tagFit = new ResizeObserver(fitTags);
      tagFit.observe(tags);
      life.add(() => tagFit.disconnect());
    }

    /*
     * The glance block's facts, as Steam and the extensions write them there: every row with a
     * .subtitle label beside its value (its review list's rows, #userReviews: recent, all or
     * English, SteamDB's rating; the release date; the developer and publisher, .dev_row; an
     * extension's last update and support), in the block's order. Review rows outside its list
     * (other scopes) are left out, and only the first row of each label is kept (the block
     * repeats some). A review's words become the store's review chip (shared/review.js); a value
     * of links keeps them; any other value, its text. They run under the cover in lined-up
     * columns (summary.css).
     */
    const { chip, toneOf, countIn } = web.parts.review;

    /*
     * A tip in Steam's own look (jQuery v_tooltip, the store's .store_tooltip) when the page has it,
     * else a plain title; → set(tip). Steam reads data-tooltip-text each time it shows
     * (destroyWhenDone) and shows nothing while it's empty; placed from the document, so it hangs
     * off <body>.
     */
    const tipper = (node) => {
      const $J = window.$J;
      let steam = typeof $J?.fn?.v_tooltip === 'function';
      if (steam) {
        try {
          $J(node).v_tooltip({ tooltipClass: 'store_tooltip', dataAttr: 'data-tooltip-text', defaultType: 'text', tooltipParent: document.body });
        } catch {
          steam = false; // Steam's tooltip changed: a plain title
        }
      }
      return (tip) => {
        const name = steam ? 'data-tooltip-text' : 'title';
        if (tip) node.setAttribute(name, tip);
        else node.removeAttribute(name);
      };
    };
    // A row's own tip as text (Steam's review rows: data-tooltip-html, "97% of the 1,237 user
    // reviews…"; an extension's rating: its tooltip attribute or title), whichever node carries it
    const TIPPED = '[data-tooltip-html], [data-tooltip-text], [title]';
    const tipOf = (row) => {
      const node = row.matches(TIPPED) ? row : row.querySelector(TIPPED);
      const raw = node?.getAttribute('data-tooltip-html') ?? node?.getAttribute('data-tooltip-text') ?? node?.getAttribute('title') ?? '';
      return raw ? squash(new DOMParser().parseFromString(raw, 'text/html').body.textContent) : '';
    };
    const facts = el('div', { class: 'se-app-summary__facts' });
    let factsKey = '';
    const syncFacts = () => {
      const seen = new Set();
      // A rating as "86.27% (1,024,977)" (SteamDB's): the review chip too, in the colour its
      // extension gives the share (a style read, no layout; only on rows that are ratings)
      const rating = (value) => /^(\d+(?:[.,]\d+)?)\s*%\s*\(([\d.,\s]+)\)$/.exec(value);
      const rows = [...glance.querySelectorAll('.subtitle')].map((subtitle) => {
        const row = subtitle.parentElement;
        if (!row || row.closest('.glance_tags_ctn') || (row.matches('.user_reviews_summary_row') && !row.closest('#userReviews'))) return null;
        const label = text(subtitle).replace(/:$/, '');
        const value = row.querySelector('.summary, .date') ?? subtitle.nextElementSibling;
        if (!value) return null;
        const words = row.querySelector('.game_review_summary');
        if (!label || !text(value) || seen.has(label.toLowerCase())) return null;
        seen.add(label.toLowerCase());
        const links = [...value.querySelectorAll('a[href]')]
          .map((link) => ({ href: link.href, label: text(link) }))
          .filter((link) => /^https?:/.test(link.href) && link.label);
        // A value that is a link as a whole (a last update to its history, a review row to its
        // reviews): the same link on what's drawn, where it is
        const whole = value.closest('a[href]');
        const href = whole && row.contains(whole) && /^https?:/.test(whole.href) ? whole.href : null;
        const share = words ? null : rating(text(value));
        const colour = share ? getComputedStyle(value.querySelector('*') ?? value).color : '';
        return { label, value: text(value), links, href, review: words ? text(words) : '', tone: words ? toneOf(words) : '', share, colour, tip: words || share ? tipOf(row) : '' };
      }).filter(Boolean);
      const key = JSON.stringify(rows);
      if (key === factsKey) return;
      factsKey = key;
      const fact = (row) => {
        const { share } = row;
        let value;
        if (share) {
          value = chip({ tone: 'none', label: `${share[1]}%`, count: share[2].trim(), href: row.href });
          if (row.colour) value.style.color = row.colour; // SteamDB's own (its count stays muted)
        }
        else if (row.review) value = chip({ tone: row.tone, label: row.review, count: countIn(row.value.replace(row.review, '')), href: row.href });
        // A value of links (Support's Website, Get Help) keeps them, a comma between each
        else if (row.links.length) {
          value = el('span', { class: 'se-app-summary__fact-value' }, row.links.flatMap((link, i) => [
            i ? ', ' : null,
            el('a', { href: link.href, text: link.label }),
          ]));
        } else if (row.href) {
          value = el('span', { class: 'se-app-summary__fact-value' }, [el('a', { href: row.href, text: row.value })]);
        } else value = el('span', { class: 'se-app-summary__fact-value', text: row.value });
        // A rating keeps the tip Steam or its extension gave the row
        if (row.tip) tipper(value)(row.tip);
        return el('div', { class: 'se-app-summary__fact' }, [
          el('span', { class: 'se-app-summary__fact-label', text: row.label }),
          value,
        ]);
      };
      // Each kind on a row of its own: the facts of links (developer, publisher, support) on top,
      // then the ratings, then the dates; the first of a kind starts its row ([data-se-row-start],
      // summary.css)
      const kindOf = (row) => (row.review || row.share ? 'rating' : row.links.length ? 'links' : 'plain');
      const KINDS = ['links', 'rating', 'plain'];
      const ordered = KINDS.flatMap((kind) => rows.filter((row) => kindOf(row) === kind));
      facts.replaceChildren(...ordered.map((row, i) => {
        const node = fact(row);
        if (i && kindOf(row) !== kindOf(ordered[i - 1])) node.setAttribute('data-se-row-start', '');
        return node;
      }));
      facts.hidden = !rows.length;
    };

    // The game's wide cover, whole at its own shape, as large as the card's room allows (summary.css).
    const appId = /^\/app\/(\d+)/i.exec(location.pathname)?.[1] ?? '';
    const coverImg = el('img', { alt: '', decoding: 'async' });
    const cover = el('div', { class: 'se-app-summary__cover', 'aria-hidden': 'true', hidden: true }, [coverImg]);
    if (appId) {
      dom.firstLoaded(dom.artURLs(appId, 'header2x')).then((url) => url ?? dom.firstLoaded(dom.artURLs(appId, 'header'))).then((url) => {
        if (!url || !life.alive) return;
        coverImg.src = url;
        cover.hidden = false;
      });
    }

    /*
     * The cover beside the description, at the art's own shape (460×215) and never cropped: 65%
     * of the row's width, the description keeping the rest. Its height follows from its width,
     * set from the row's size (its ResizeObserver entry, no layout read).
     */
    const COVER_RATIO = 460 / 215;
    const COVER_SHARE = 0.65;
    const overviewTop = el('div', { class: 'se-app-summary__overview-top' }, [
      cover,
      el('div', { class: 'se-app-summary__overview-side' }, [
        description ? el('p', { class: 'se-app-summary__desc', text: description }) : null,
      ]),
    ]);
    const coverFit = new ResizeObserver(([entry]) => {
      const coverHeight = Math.floor((entry.contentRect.width * COVER_SHARE) / COVER_RATIO);
      dom.setVar(cover, '--se-cover-h', `${coverHeight}px`);
      dom.setVar(cover, '--se-cover-w', `${Math.floor(coverHeight * COVER_RATIO)}px`);
    });
    coverFit.observe(overviewTop);
    life.add(() => coverFit.disconnect());

    // "About this game" is Steam's description section further down, so this is the overview.
    const leftCell = el('div', { class: 'se-app-summary__cell' }, [
      el('div', { class: 'se-app-summary__overview' }, [
        el('h2', { class: 'se-app-summary__heading', text: t('Overview') }),
        overviewTop,
        facts,
        tags,
      ]),
    ]);

    /* ---------- Middle: screenshots ---------- */

    // The first SHOTS screenshots; with more, the last tile reads "+N". Re-read on every page change.
    const SHOTS = 6;
    // A screenshot's file stem (ss_<hex>, or pre-2011 numeric 0000002354), optional size suffix and extension.
    const SHOT_URL = /\/([^/?#]+?)(?:_thumb|\.\d+x\d+)?\.(jpe?g|png)(?=[?#]|$)/i;

    /**
     * Steam's screenshots in page order: the React carousel's data-props first (Steam's own
     * 600×338 and 1920×1080 URLs), then its non-trailer strip images, classic player links and
     * strip thumbnails, and any ss_ nodes.
     */
    const readShots = () => {
      const found = new Map();
      const add = (id, tile, full) => {
        const key = id.toLowerCase();
        if (!found.has(key)) found.set(key, { id, tile, full });
      };
      const carousel = findCarousel();
      try {
        const props = JSON.parse(carousel?.dataset.props ?? '{}').screenshots;
        if (Array.isArray(props)) {
          for (const shot of props) {
            const full = shot?.full || shot?.standard || shot?.thumbnail || '';
            const tile = shot?.standard || shot?.full || shot?.thumbnail || '';
            const stem = SHOT_URL.exec(full)?.[1] || shot?.name || '';
            if (stem && tile && full) add(stem, tile, full);
          }
        }
      } catch { /* malformed carousel data-props: fall back to the DOM below */ }

      const stripImgs = [...(carousel?.querySelectorAll(':scope > div > div > :not([popover]) img') ?? [])]
        .filter((img) => !img.parentElement?.querySelector('svg'));
      const roots = [document.getElementById('highlight_player_area'), media].filter(Boolean);
      const domNodes = roots.flatMap((root) => [
        ...root.querySelectorAll('.highlight_screenshot a[href], .highlight_strip_screenshot img[src], a[href*="ss_"], img[src*="ss_"]'),
      ]);
      for (const node of [...stripImgs, ...domNodes]) {
        const url = node.href || node.src;
        const match = SHOT_URL.exec(url);
        if (!match) continue;
        const [, stem, ext] = match;
        add(stem, url.replace(SHOT_URL, `/${stem}.600x338.${ext}`), url.replace(SHOT_URL, `/${stem}.1920x1080.${ext}`));
      }
      return [...found.values()];
    };

    const viewer = createViewer(dom, { createPlayer });
    let shotList = [];
    const shots = el('div', { class: 'se-app-summary__shots', role: 'list', 'aria-label': t('Screenshots') });
    /* ---------- Middle, under the screenshots: trailers ---------- */

    /*
     * Trailer tiles set like the screenshots (app/trailers.js reads Steam's media carousel): the
     * first TRAILERS, the last reading "+N" when there are more. A tile opens the viewer on that
     * trailer, playing in the theme's player (app/player.js) with every trailer in its rail.
     * A trailer it can't play (no sources found, or no HLS support: see app/player.js) opens in
     * Steam's own fullscreen player instead.
     */
    const playTrailer = async (i) => {
      const media = await readTrailerMedia();
      if (!media[i]?.hls && !media[i]?.mp4) {
        openTrailer(i);
        return;
      }
      const items = media.map((trailer) => ({
        tile: trailer.thumb,
        full: trailer.thumb,
        title: trailer.title,
        // A trailer without sources still goes to the player, which fails it over to Steam's.
        video: { hls: trailer.hls, mp4: trailer.mp4 },
      }));
      viewer.open(items, i, {
        noun: 'Trailer',
        onFail: (at) => {
          viewer.close();
          openTrailer(at);
        },
      });
    };
    const TRAILERS = 3;
    const trailerTiles = el('div', { class: 'se-app-summary__shots se-app-summary__shots--trailers', role: 'list', 'aria-label': t('Trailers') });
    const trailersCount = el('span', { class: 'se-app-summary__count' });
    const trailerGroup = el('div', { class: 'se-app-summary__group', role: 'region', 'aria-labelledby': 'se-app-trailers-title' }, [
      el('div', { class: 'se-app-summary__head' }, [
        el('h2', { class: 'se-app-summary__heading', id: 'se-app-trailers-title', text: t('Trailers') }),
        trailersCount,
      ]),
      trailerTiles,
    ]);

    // Screenshots under a heading like the other sections, with the count beside it.
    const shotsCount = el('span', { class: 'se-app-summary__count' });
    const gallery = el('div', { class: 'se-app-summary__group', role: 'region', 'aria-labelledby': 'se-app-shots-title' }, [
      el('div', { class: 'se-app-summary__head' }, [
        el('h2', { class: 'se-app-summary__heading', id: 'se-app-shots-title', text: t('Screenshots') }),
        shotsCount,
      ]),
      shots,
    ]);
    const middleCell = el('div', { class: 'se-app-summary__cell' }, [gallery, trailerGroup]);

    const syncTrailers = () => {
      const list = readTrailers();
      render(trailerTiles, list.map((trailer) => `${trailer.title}|${trailer.thumb}`).join('\n'), () =>
        list.slice(0, TRAILERS).map((trailer, i) => {
          const more = i === TRAILERS - 1 && list.length > TRAILERS ? list.length - TRAILERS + 1 : 0;
          const tile = el('button', {
            class: 'se-app-summary__shot se-app-summary__trailer',
            type: 'button',
            role: 'listitem',
            title: trailer.title,
            'aria-label': more
              ? t.n(more - 1, 'Play {title}, and {n} more trailer', 'Play {title}, and {n} more trailers', { title: trailer.title })
              : t('Play {title}', { title: trailer.title }),
          }, [
            el('img', { src: trailer.thumb, alt: '', loading: 'lazy', decoding: 'async' }),
            more
              ? el('span', { class: 'se-app-summary__shot-more', text: `+${more}`, 'aria-hidden': 'true' })
              : el('span', { class: 'se-app-summary__trailer-play', 'aria-hidden': 'true' }),
            more ? null : el('span', { class: 'se-app-summary__trailer-title', text: trailer.title, 'aria-hidden': 'true' }),
          ]);
          tile.addEventListener('click', () => playTrailer(i));
          return tile;
        }),
      );
      trailersCount.textContent = list.length > 1 ? String(list.length) : '';
      trailerGroup.hidden = trailerTiles.hidden;
      syncMiddle();
    };

    /** The middle column shows when it has screenshots or trailers; the strip is one or two columns. */
    const syncMiddle = () => {
      gallery.hidden = shots.hidden;
      shotsCount.textContent = shotList.length > 1 ? String(shotList.length) : '';
      middleCell.hidden = gallery.hidden && trailerGroup.hidden;
      strip.dataset.seCols = middleCell.hidden ? '1' : '2';
    };


    /** Rebuild `target` from `build()` only when `key` changed since last time. */
    const keys = new WeakMap();
    const render = (target, key, build) => {
      if (keys.get(target) === key) return;
      keys.set(target, key);
      target.replaceChildren(...(key ? build() : []));
      target.hidden = !key;
    };

    const syncShots = () => {
      const list = readShots();
      shotList = list;
      // Rebuild only when the set of ids changes; every tile opens the viewer on the full list.
      render(shots, list.map((shot) => shot.id).join(','), () =>
        list.slice(0, SHOTS).map((shot, i) => {
          const more = i === SHOTS - 1 && list.length > SHOTS ? list.length - SHOTS + 1 : 0;
          const tile = el('button', {
            class: 'se-app-summary__shot',
            type: 'button',
            role: 'listitem',
            'aria-label': more
              ? t.n(more - 1, 'Screenshot {at}, and {n} more', 'Screenshot {at}, and {n} more', { at: i + 1 })
              : t('Screenshot {at} of {count}', { at: i + 1, count: list.length }),
          }, [
            el('img', { src: shot.tile, alt: '', loading: 'lazy', decoding: 'async' }),
            more ? el('span', { class: 'se-app-summary__shot-more', text: `+${more}`, 'aria-hidden': 'true' }) : null,
          ]);
          tile.addEventListener('click', () => viewer.open(shotList, i));
          return tile;
        }),
      );
      syncMiddle();
    };

    /* ---------- Buy: joins Steam's buttons, scrolls to the purchase boxes ---------- */

    /*
     * The first offer's price (the game itself; Steam lists demos and free weekends above it in
     * their own boxes): "-20% $23.99", "$29.99", or Steam's own words for free games ("Free to
     * Play"). With no purchase area (unreleased, delisted) there is no Buy button.
     * Two controls: the store's price chip (shared/ui-price.css: badge, was over now, then SteamDB's
     * low), which opens SteamDB's page as its own block does, else scrolls to the purchase boxes;
     * then the filled Buy. An owned game's Play Now keeps the chip, its price to gift it at.
     */
    const priceChip = el('button', { class: 'se-app-buy__chip', type: 'button', 'data-se-price': '' });
    const buyButton = el('button', { class: 'se-app-buy__label', type: 'button' });
    const buyGroup = el('span', { class: 'se-app-buy' }, [priceChip, buyButton]);

    // Its tip in Steam's own look (tipper, above)
    const setTip = tipper(priceChip);
    const toPurchase = () => document.getElementById('game_area_purchase')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    buyButton.addEventListener('click', () => {
      if (buyGroup.dataset.seMode === 'play') findPlay()?.click();
      else toPurchase();
    });
    priceChip.addEventListener('click', () => {
      const steamdb = document.querySelector('#game_area_purchase a.steamdb_prices');
      if (steamdb) steamdb.click();
      else toPurchase();
    });

    /** The first offer's price, and SteamDB's low when it shows one: { offer, priced, low, atLow, lowText }. */
    const readPrice = (purchase) => {
      const offer = purchase ? readOffer() : null;
      const priced = /\d/.test(offer?.price ?? '');
      const low = priced ? readLow() : null;
      const atLow = low ? atLowest(low, offer.price) : false;
      return { offer, priced, low, atLow, lowText: low ? lowLabel(low, atLow) : '' };
    };

    /** The chip: badge, was over now, then the low; empty draws nothing (ui-price.css). */
    const fillChip = ({ offer, priced, low, atLow }, label) => {
      priceChip.replaceChildren(...(offer?.price ? [
        priced && offer.pct ? el('span', { 'data-se-price-pct': '', text: offer.pct }) : null,
        el('span', { 'data-se-price-amounts': '' }, [
          priced && offer.was ? el('span', { 'data-se-price-was': '', text: offer.was }) : null,
          el('span', { 'data-se-price-now': '', text: offer.price }),
        ]),
        low ? lowPair(low, atLow) : null,
      ].filter(Boolean) : []));
      priceChip.setAttribute('aria-label', low?.full || label); // SteamDB's line: the chip opens its page
      setTip(low?.full ?? ''); // SteamDB's whole line, also where the low is cut (narrow windows)
    };

    const readOffer = () => {
      const box = document.querySelector('#game_area_purchase .game_area_purchase_game:not(.demo_above_purchase):not(.free_weekend)');
      const action = box?.querySelector('.game_purchase_action');
      if (!action) return null;
      return {
        pct: text(action.querySelector('.discount_pct')),
        was: text(action.querySelector('.discount_original_price')),
        price: text(action.querySelector('.discount_final_price')) || text(action.querySelector('.game_purchase_price')),
      };
    };

    /*
     * SteamDB's lowest recorded price, when its extension is installed: a.steamdb_prices above the
     * purchase boxes, .steamdb_prices_top ("… lowest recorded price is <b>$19.59</b> …") and
     * .steamdb_prices_bottom ("Price seen on Nov 24, 2026 (12 days ago)", Intl's medium date), both
     * "…" until its API answers.
     */
    const lowDates = new Map(); // SteamDB's date line → its day, found once
    const readLow = () => {
      const top = document.querySelector('#game_area_purchase .steamdb_prices_top');
      const price = text(top?.querySelector('b'));
      if (!/\d/.test(price)) return null;
      const line = text(top.parentElement?.querySelector('.steamdb_prices_bottom'));
      if (!lowDates.has(line)) lowDates.set(line, dom.findDate(line, { dateStyle: 'medium' })?.day ?? null);
      const day = lowDates.get(line);
      const date = day ? dom.shortDay(day) : '';
      return { price, date, full: [text(top), line].filter(Boolean).join(' · ') };
    };

    /** Today's price at or under the low; same currency, so the digits compare. */
    const atLowest = (low, price) => {
      const digits = (value) => Number(value.replace(/\D/g, ''));
      return digits(price) <= digits(low.price);
    };

    /** The low read out: "Lowest ever · Nov 24", or "Low $19.59 · Nov 24" above it. */
    const lowLabel = (low, atLow) => {
      if (low.date) return atLow ? t('Lowest ever · {date}', { date: low.date }) : t('Low {price} · {date}', { price: low.price, date: low.date });
      return atLow ? t('Lowest ever') : t('Low {price}', { price: low.price });
    };

    /** The low as the price chip's last pair: "Lowest ever" over its date, or "Low" over its price. */
    const lowPair = (low, atLow) =>
      el('span', { class: 'se-app-buy__low', 'data-se-at-low': atLow ? '' : null }, [
        el('span', { text: atLow ? t('Lowest ever') : t('Low') }),
        atLow && !low.date ? null : el('span', { text: atLow ? low.date : low.price }),
      ]);

    /** An owned game's launch / install link (Steam's "Play Now" / "Install"), if the page has one. */
    const findPlay = () =>
      document.querySelector('.queue_and_playtime a[href^="steam://run/"], .queue_and_playtime a[href^="steam://install/"], .queue_and_playtime a[href^="steam://launch/"]') ??
      document.querySelector('.game_area_already_owned_btn a[href]');

    const syncBuy = () => {
      const purchase = document.getElementById('game_area_purchase');
      const row = document.getElementById('queueActionsCtn');
      const play = findPlay();

      // Owned: the button plays (or installs) through Steam's own link instead of buying; the
      // chip stays only for a price (a free game's words say nothing to an owner).
      if (play && row) {
        const label = text(play) || t('Play');
        const shown = readPrice(purchase);
        if (!shown.priced) shown.offer = null;
        const key = JSON.stringify(['play', label, shown.offer, shown.lowText]);
        if (buyGroup.dataset.seKey !== key) {
          buyGroup.dataset.seKey = key;
          fillChip(shown, shown.offer?.price ?? '');
          buyButton.replaceChildren(label);
          buyButton.dataset.seIcon = 'play';
          buyButton.removeAttribute('aria-label');
        }
        buyGroup.dataset.seMode = 'play';
        if (row.firstElementChild !== buyGroup) row.prepend(buyGroup);
        document.documentElement.classList.add('se-app-has-buy', 'se-app-owned');
        return;
      }
      delete buyGroup.dataset.seMode;
      document.documentElement.classList.remove('se-app-owned');

      if (!purchase || !row) {
        buyGroup.remove();
        document.documentElement.classList.remove('se-app-has-buy');
        return;
      }
      const shown = readPrice(purchase);
      const { offer, priced } = shown;
      const key = JSON.stringify([offer, shown.lowText]);
      if (buyGroup.dataset.seKey !== key) {
        buyGroup.dataset.seKey = key;
        // A free game's chip holds Steam's words ("Free to Play"), and Buy reads Play.
        const buys = priced || !offer?.price;
        buyButton.replaceChildren(buys ? t('Buy') : t('Play'));
        buyButton.dataset.seIcon = buys ? 'cart' : 'play';
        const { price, was } = offer ?? {};
        const label = priced
          ? (was ? t('Buy, {price}, was {was}', { price, was }) : t('Buy, {price}', { price }))
          : price ? t('Play, {price}', { price }) : t('Buy');
        buyButton.setAttribute('aria-label', label);
        fillChip(shown, label);
      }
      if (row.firstElementChild !== buyGroup) row.prepend(buyGroup);
      document.documentElement.classList.add('se-app-has-buy');
    };


    /** Each part syncs on its own: one failing (Steam changed its markup) leaves the rest working. */
    const PARTS = [
      ['screenshots', syncShots],
      ['trailers', syncTrailers],
      ['buy', syncBuy],
      ['facts', syncFacts],
    ];
    const sync = () => {
      for (const [name, part] of PARTS) {
        try {
          part();
        } catch (error) {
          console.error(`[Steam Enhanced] app/summary.js ${name}:`, error);
        }
      }
    };

    /* ---------- Assemble ---------- */

    const strip = el('div', { class: 'se-app-summary__strip', 'data-se-cols': '1' }, [leftCell, middleCell]);
    const section = el('section', { class: 'se-app-summary', 'aria-label': t('Summary') }, [strip]);
    media.before(section);
    document.documentElement.classList.add(ROOT_FLAG);

    sync();
    life.observe(sync);

    /*
     * The first screen ends with the strip, as the client's game page ends at its achievements
     * panel: the hero takes the height the window leaves above the strip (--se-app-hero-fit,
     * app/summary.css, between a floor and its own default), so the trailers show in full
     * unscrolled; its title, chips and action bar sit at its foot, so they rise with the cards.
     * Read after layout when the strip or the window resizes; the hero's own change moves the
     * strip without resizing it, so it settles in one step.
     */
    const FIT_GAP = 16; // under the strip to the window's foot: the cards' own gap (--se-space-4)
    const fitHost = document.querySelector('.page_content_ctn') ?? document.documentElement;
    const fitHero = dom.afterLayout(() => {
      const hero = document.querySelector('.se-app-hero');
      if (!hero || !strip.isConnected) return;
      const gap = window.innerHeight - FIT_GAP - (strip.getBoundingClientRect().bottom + window.scrollY);
      if (Math.abs(gap) >= 1) dom.setVar(fitHost, '--se-app-hero-fit', `${Math.round(hero.offsetHeight + gap)}px`);
    });
    const fitWatch = new ResizeObserver(fitHero);
    fitWatch.observe(strip);
    life.listen(window, 'resize', fitHero);
    life.add(() => {
      fitHero.cancel();
      fitWatch.disconnect();
      fitHost.style.removeProperty('--se-app-hero-fit');
    });

    /*
     * The buttons' own wrapper in .queue_and_playtime (which also holds an owned game's library
     * banner and review form): tagged so app/summary.css moves only it into the hero, and its
     * height measured so the hero makes room for it.
     */
    const actions = document.getElementById('queueCtn')?.closest('.queue_and_playtime > *');
    if (actions) {
      actions.setAttribute('data-se-actions', '');
      life.add(() => actions.removeAttribute('data-se-actions'));
      // Set on the nearest box holding both readers (the hero in .page_top_area, the row), not
      // <html>: an inherited var there restyles the whole page on every change.
      const host = actions.closest('.page_content_ctn') ?? document.documentElement;
      const measure = new ResizeObserver(() => dom.setVar(host, '--se-app-actions-h', `${Math.ceil(actions.offsetHeight)}px`));
      measure.observe(actions);
      life.add(() => {
        measure.disconnect();
        host.style.removeProperty('--se-app-actions-h');
      });

      // Steam spaces each label from its icon with &nbsp;s ("View Your Queue&nbsp;&nbsp;&nbsp;"),
      // which CSS can't collapse: with the icons hidden they pushed the words off centre
      const trimmed = [];
      for (const label of actions.querySelectorAll('#queueActionsCtn .btnv6_blue_hoverfade > span')) {
        for (const node of label.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE || node.data.trim() === node.data) continue;
          trimmed.push([node, node.data]);
          node.data = node.data.trim();
        }
      }
      life.add(() => {
        for (const [node, data] of trimmed) node.data = data;
      });
    }

    /*
     * An owned game's library banner, Play / stats and review form share .queue_and_playtime
     * with the buttons; they stay there, after the strip (app/summary.css), each tagged
     * [data-se-owned-part] for its look.
     */
    const ownedHome = actions?.parentElement;
    const ownedParts = ownedHome
      // .se-app-banner: app/owned.js's own banner, there when it ran first
      ? [...ownedHome.children].filter((child) => child !== actions && !child.matches('.game_background_lighten, .se-app-banner, script, style'))
      : [];
    for (const part of ownedParts) life.mark(part, 'data-se-owned-part');

    return () => {
      life.destroy();
      viewer.destroy();
      section.remove();
      if (steamTip) $J(priceChip).trigger('mouseleave').unbind('.tooltip').removeData(['tooltip.settings', 'tooltip.id', 'tooltip.element']);
      buyGroup.remove();
      document.documentElement.classList.remove('se-app-has-buy', 'se-app-owned');
      document.documentElement.classList.remove(ROOT_FLAG);
    };
  });
})();
