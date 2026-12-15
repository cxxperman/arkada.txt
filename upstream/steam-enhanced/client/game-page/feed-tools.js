/*
 * Game page › the activity feed's right-click menu, over the entries feed-groups.js tags: a
 * friend's entry opens the theme's menu (View profile, Copy profile link). Your own entries keep
 * Steam's menu (it deletes a post).
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { live, STEAM_ID_BASE } = ns;

  const ENTRY = '[data-se-sec="activity"] [data-se-feed-list] > [data-se-kind]';

  const profileUrl = (accountId) => `https://steamcommunity.com/profiles/${BigInt(accountId) + STEAM_ID_BASE}`;

  function onFeedMenu(event) {
    const entry = event.target.closest?.(`${ENTRY}[data-se-actor]:not([data-se-mine])`);
    if (!entry || event.target.closest('input, textarea, [contenteditable="true"]') || !SE.layer?.menu) return;
    event.preventDefault();
    event.stopPropagation();
    const id = entry.dataset.seActor;
    const url = profileUrl(id);
    const { clientX: x, clientY: y } = event;
    live.feedMenu?.release();
    live.feedMenu =
      SE.layer.menu(
        [
          { label: SE.t('View profile'), icon: '--se-icon-user', run: () => SE.openPage(url) },
          { label: SE.t('Copy profile link'), icon: '--se-icon-copy', run: () => SE.copy(url) },
        ],
        (w, h) => ({
          left: Math.max(0, Math.min(x, innerWidth - w)),
          top: y + h <= innerHeight ? y : Math.max(0, y - h),
        })
      ) || undefined;
  }

  function stopFeedTools() {
    live.feedMenu?.release();
    live.feedMenu = undefined;
  }

  Object.assign(ns, { onFeedMenu, stopFeedTools });
})(window.__se);
