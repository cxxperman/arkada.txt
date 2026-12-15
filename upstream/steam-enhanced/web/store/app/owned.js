/*
 * Game page: an owned game's banner (app/owned.css), first in the right column: "In library",
 * the hours played and your review.
 * Read once from Steam's owned parts in .queue_and_playtime (server-drawn; posting or editing a
 * review reloads the page):
 *   .game_area_already_owned        the "In library" flag, its words
 *   #my_activity .hours_played       "0.1 hrs last two weeks / 492.9 hrs on record"
 *   #my_activity .details_block a    View your stats, View global gameplay stats
 *   #recommendation_success          your posted review: .reviewDate, .review_box > .header (how many
 *                                    found it helpful), .thumb img (icon_thumbsUp / _thumbsDown),
 *                                    .review_controls_right a (#recommendation_submit: Edit review,
 *                                    which shows the form; View your review)
 * Steam's bar and stats card hide behind it; its review form (#review_container) opens as a
 * dialog (app/review.js) from Write a review or Edit review.
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const FLAG = 'se-app-banner-on';
  const MARK = 'data-se-in-banner';

  web.define(async (dom) => {
    const { el, squash, ready, scope, t } = dom;
    const [{ createReviewDialog }] = await Promise.all([Promise.resolve(web.parts.reviewDialog), ready()]);

    const life = scope();
    const owned = document.querySelector('.queue_and_playtime > .game_area_already_owned');
    const appid = /^\/app\/(\d+)/i.exec(location.pathname)?.[1];
    if (!owned || !appid) return () => life.destroy();

    const text = (node) => squash(node?.textContent);

    /* ---------- Play: In library, hours ---------- */

    const activity = document.getElementById('my_activity');
    // Steam's own split: "<recent> / <on record>", or the record alone
    const hoursLine = text(activity?.querySelector('.hours_played'));
    const hoursParts = hoursLine ? hoursLine.split(' / ') : [];
    const record = hoursParts.at(-1) ?? '';
    const recent = hoursParts.length > 1 ? hoursParts[0] : '';
    const total = record.match(/\d[\d.,]*/)?.[0];

    const statLinks = [...(activity?.querySelectorAll('.details_block a[href]') ?? [])]
      .filter((link) => text(link))
      .map((link) => el('a', { class: 'se-app-banner__link', href: link.href, text: text(link) }));

    const play = el('div', { class: 'se-app-banner__play' }, [
      el('a', {
        class: 'se-app-banner__flag',
        href: `steam://nav/games/details/${appid}`,
        text: text(owned.querySelector('.ds_flag')) || t('In Library'),
      }),
      total
        ? el('span', { class: 'se-app-banner__hours', title: hoursLine, text: t('{n} h', { n: total }) })
        : el('span', { class: 'se-app-banner__line', text: text(owned.querySelector('.already_in_library')) }),
      recent ? el('span', { class: 'se-app-banner__sub', text: recent }) : null,
      statLinks.length ? el('span', { class: 'se-app-banner__links' }, statLinks) : null,
    ]);

    /* ---------- Your review, or the form's button ---------- */

    const posted = document.getElementById('recommendation_success');
    const form = document.getElementById('review_container');
    const thumb = posted?.querySelector('.thumb img');
    const down = /thumbsDown/i.test(thumb?.src ?? '');
    const controls = [...(posted?.querySelectorAll('.review_controls_right a') ?? [])].filter((link) => text(link));

    const dialog = form ? createReviewDialog(dom, life, { form, appid, hours: hoursLine }) : null;

    /** A review control as ours: a page link stays a link; Edit review (a script) clicks Steam's,
        which shows the form, then opens it as the dialog. */
    const steamButton = (link) => {
      if (link.id !== 'recommendation_submit' && /^https?:/i.test(link.getAttribute('href') ?? '')) {
        return el('a', { class: 'se-app-banner__btn', href: link.href, text: text(link) });
      }
      const button = el('button', { class: 'se-app-banner__btn', type: 'button', 'aria-haspopup': 'dialog', text: text(link) });
      life.listen(button, 'click', () => {
        link.click();
        dialog?.open(button);
      });
      return button;
    };
    // Closed after Edit review: Steam's form hidden again, as before it was opened
    if (posted) dialog?.onClose(() => {
      form.style.display = 'none';
    });

    let review = null;
    let actions = [];
    if (posted && thumb) {
      review = el('div', { class: 'se-app-banner__review' }, [
        el('span', { class: 'se-app-banner__thumb', 'data-se-down': down ? '' : null, 'aria-hidden': 'true' }),
        el('div', { class: 'se-app-banner__said' }, [
          el('strong', { class: 'se-app-banner__verdict', text: down ? t("You don't recommend it") : t('You recommend it') }),
          el('span', { class: 'se-app-banner__sub', text: text(posted.querySelector('.reviewDate')) }),
          el('span', { class: 'se-app-banner__sub', text: text(posted.querySelector('.review_box > .header')) }),
        ]),
      ]);
      actions = controls.map(steamButton);
    } else if (form && form.style.display !== 'none') {
      // Not reviewed yet: Steam's form waits folded, opened as the dialog by Write a review
      review = el('div', { class: 'se-app-banner__review' }, [
        el('span', { class: 'se-app-banner__thumb', 'data-se-none': '', 'aria-hidden': 'true' }),
        el('div', { class: 'se-app-banner__said' }, [
          el('strong', { class: 'se-app-banner__verdict', text: t('Not reviewed yet') }),
          el('span', { class: 'se-app-banner__sub', text: t('Your review helps others decide') }),
        ]),
      ]);
      const write = el('button', { class: 'se-app-banner__btn', type: 'button', 'data-se-primary': '', 'aria-haspopup': 'dialog', text: t('Write a review') });
      life.listen(write, 'click', () => dialog.open(write));
      actions = [write];
    }

    /* ---------- Assemble ---------- */

    const banner = el('section', { class: 'se-app-banner', 'aria-label': t('Your game') }, [
      el('div', { class: 'se-app-banner__body' }, [
        play,
        review,
        actions.length ? el('div', { class: 'se-app-banner__actions' }, actions) : null,
      ]),
    ]);

    const rightCol = document.querySelector('.page_content.middle_page > .rightcol.game_meta_data');
    if (rightCol) rightCol.prepend(banner);
    else owned.before(banner);
    for (const node of [owned, activity?.parentElement, posted]) {
      if (node) life.mark(node, MARK);
    }
    document.documentElement.classList.add(FLAG);

    return () => {
      life.destroy();
      banner.remove();
      document.documentElement.classList.remove(FLAG);
    };
  });
})();
