/*
 * Game page: your review's form as a dialog (a part: web.parts.reviewDialog, used by app/owned.js;
 * app/review.css draws it). Steam's form (#review_container, its stats card's) moves into the
 * dialog while it's open and back when it closes: its scripts find their parts by id, so posting,
 * voting and Steam's own "Would you recommend…?" prompt (a Steam modal, above the dialog) work as
 * on Steam's page. The dialog adds its head (the game's header art, Steam's own title, your hours),
 * an Options toggle over Steam's settings, Cancel, and stands the theme's dropdown in for
 * Visibility and Language (web/shared/select.js). Esc, Cancel, the close button and a click on the
 * scrim close it.
 *
 *   const dialog = createReviewDialog(dom, $, { form, appid, hours });
 *   dialog.open(opener)   opener: the button focus goes back to
 *   dialog.onClose(fn)    after each close (the banner refolds Steam's card)
 */
(() => {
  'use strict';
  const web = window.__seWeb;

  const createReviewDialog = (dom, $, { form, appid, hours }) => {
    const { el, squash, t } = dom;
    const text = (node) => squash(node?.textContent);
    const create = form.querySelector('#review_create') ?? form;

    const art = el('img', { class: 'se-review-dialog__art', alt: '' });
    dom.firstLoaded(dom.artURLs(appid, 'header')).then((url) => {
      if (url && $.alive) art.src = url;
    });
    const titleId = 'se-review-title';
    const close = el('button', { class: 'se-review-dialog__close', type: 'button', 'aria-label': t('Close'), title: t('Close') });
    const body = el('div', { class: 'se-review-dialog__body' });
    const dialog = el('div', { class: 'se-review-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId }, [
      el('div', { class: 'se-review-dialog__head' }, [
        art,
        el('div', { class: 'se-review-dialog__heading' }, [
          el('h2', { class: 'se-review-dialog__title', id: titleId, text: text(create.querySelector(':scope > h2')) || t('Write a review') }),
          hours ? el('span', { class: 'se-review-dialog__hours', text: hours }) : null,
        ]),
        close,
      ]),
      body,
    ]);
    const scrim = el('div', { class: 'se-review-dialog-scrim' });

    // Our controls inside Steam's form: the Options toggle and Cancel (app/review.css places them)
    const options = el('button', { class: 'se-review-dialog__options', type: 'button', 'aria-expanded': 'false', text: t('Options') });
    const cancel = el('button', { class: 'se-review-dialog__cancel', type: 'button', text: t('Cancel') });
    $.listen(options, 'click', () => {
      const open = !dialog.hasAttribute('data-se-options-open');
      dialog.toggleAttribute('data-se-options-open', open);
      options.setAttribute('aria-expanded', String(open));
    });

    // Visibility and Language: Steam's dselects, the theme's dropdown standing in (once)
    let selectsDone = false;
    const enhanceSelects = async () => {
      if (selectsDone) return;
      selectsDone = true;
      const select = await Promise.resolve(web.parts.select);
      for (const trigger of form.querySelectorAll('.dselect_container > button.trigger')) {
        const list = document.getElementById(trigger.id.replace(/_trigger$/, '_droplist')); // dselect's pair
        const name = text(trigger.closest('.controlblock')?.querySelector('.controltext')).replace(/:\s*$/, '');
        if (list) select.enhanceDivSelect(dom, $, trigger, list, { option: 'li > a', name });
      }
    };

    let home = null; // [parent, next sibling] Steam put the form at
    let opener = null;
    const closers = new Set();

    const onKey = (event) => {
      if (event.key === 'Escape' && !document.querySelector('.newmodal')) hide();
    };

    function hide() {
      if (!home) return;
      const [parent, next] = home;
      home = null;
      parent.insertBefore(form, next?.parentElement === parent ? next : null);
      options.remove();
      cancel.remove();
      scrim.remove();
      dialog.remove();
      document.removeEventListener('keydown', onKey);
      opener?.focus({ preventScroll: true });
      for (const fn of closers) fn();
    }

    const show = (from) => {
      if (home) return;
      opener = from ?? null;
      home = [form.parentElement, form.nextSibling];
      body.append(form);
      create.append(options, cancel);
      document.body.append(scrim, dialog);
      document.addEventListener('keydown', onKey);
      enhanceSelects();
      form.querySelector('textarea')?.focus();
    };

    $.listen(close, 'click', hide);
    $.listen(cancel, 'click', hide);
    $.listen(scrim, 'click', hide);
    $.add(hide);

    return {
      open: show,
      onClose(fn) {
        closers.add(fn);
      },
    };
  };

  web.parts.reviewDialog = { createReviewDialog };
})();
