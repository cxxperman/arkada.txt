/*
 * Game page › play bar links: the game's links (Store page, DLC, Community hub…) in a "⋯" button
 * at the end of the bar, opening the theme's action menu in groups: the Store's, the
 * Community's, then the rest (Support, a plugin's). Steam's row under the bar (LinksSection)
 * stays, hidden (data-se-links, play-bar.css), as the source of truth: each row clicks Steam's own
 * link, so opening it and its parental lock stay Steam's. A link is told by its props: `link` (a
 * Steam URL name) or `url` (an address Steam built); one the theme doesn't know gets the plain
 * link icon.
 */
((SE) => {
  const ns = window.__seGamePageParts;
  if (!ns) return;
  const { CONTAINER, drop, own } = ns;
  const { live } = ns;

  const { C, fromProps, mark, unmark } = SE;

  // Run again (a dev reload): the last run's menu, tip and button go, drawn again by this one
  live.linksMenu?.release();
  live.linksMenu = undefined;
  live.linkTips?.destroy();
  live.linkTips = undefined;
  document.querySelectorAll('.se-links-more').forEach(drop);

  const LINKS_SECTION = C.LinksSection;
  const LINK_ANCHOR = C.Anchor;
  const ROW = `.${C.InPage} .${C.AchievementCountLabel_Row}`;
  const MORE = 'se-links-more';
  const tipBucket = [];

  // Steam's URL names (sp.js, the links' `link`)
  const BY_NAME = {
    GameHub: 'hub',
    GameHubDiscussions: 'discussions',
    GameHubGuides: 'guides',
    SteamWorkshopPage: 'workshop',
    CommunityMarketApp: 'market',
    HelpAppPage: 'support',
  };
  // Each kind's group (0 Store, 1 Community, else 2) and icon token
  const GROUP_OF = { store: 0, dlc: 0, points: 0, hub: 1, discussions: 1, guides: 1, workshop: 1, market: 1 };
  const ICON_OF = {
    store: '--se-icon-store',
    dlc: '--se-icon-puzzle',
    points: '--se-icon-points',
    hub: '--se-icon-community',
    discussions: '--se-icon-bubble',
    guides: '--se-icon-book',
    workshop: '--se-icon-workshop',
    market: '--se-icon-tag',
    support: '--se-icon-help',
  };

  // Each kind's line under its name (the Menu hints setting shows or hides it, like every menu's)
  const HINT_OF = {
    store: SE.t("The game's store page"),
    dlc: SE.t('Add-ons for this game'),
    points: SE.t('Profile items for this game'),
    hub: SE.t('News, art and broadcasts'),
    discussions: SE.t("Players' forums"),
    guides: SE.t('Walkthroughs and tips'),
    workshop: SE.t('Mods and community items'),
    market: SE.t('Cards and items for sale'),
    support: SE.t('Help with this game'),
  };

  // The Points Shop's address holds /app/ too, so it is told first
  function kindOf(props) {
    if (props.link) return BY_NAME[props.link] || 'link';
    const url = String(props.url || '');
    if (/\/points\//i.test(url)) return 'points';
    if (/\/dlc\//i.test(url)) return 'dlc';
    if (/\/app\//i.test(url)) return 'store';
    return 'link';
  }

  const linkOf = (anchor) =>
    fromProps(anchor, 4, (p) => (typeof p.label === 'string' && ('link' in p || 'url' in p) ? p : undefined));

  const sectionOf = (el) => el.closest(CONTAINER)?.querySelector(`:scope > .${LINKS_SECTION}`);

  // Steam's links as they are now, each with its anchor: React may have drawn them again since
  function linksIn(section) {
    const links = [];
    for (const anchor of section?.querySelectorAll(`.${LINK_ANCHOR}`) || []) {
      const props = linkOf(anchor);
      if (props) links.push({ anchor, kind: kindOf(props), label: props.label });
    }
    return links;
  }

  function itemsOf(links) {
    const sorted = links
      .map((link, at) => ({ ...link, at, set: GROUP_OF[link.kind] ?? 2 }))
      .sort((a, b) => a.set - b.set || a.at - b.at);
    const items = [];
    sorted.forEach((link, i) => {
      if (i && link.set !== sorted[i - 1].set) items.push({ separator: true });
      items.push({
        label: link.label,
        hint: HINT_OF[link.kind],
        icon: ICON_OF[link.kind] || '--se-icon-link',
        run: () => link.anchor.click(),
      });
    });
    return items;
  }

  // Under the button, its start edge on the button's; above it when the window has no room below
  function placeBy(button) {
    return (width, height) => {
      const r = button.getBoundingClientRect();
      const gap = SE.placePop?.gap ?? 6;
      const below = r.bottom + gap;
      const top = below + height <= innerHeight ? below : Math.max(0, r.top - gap - height);
      return { left: Math.max(0, Math.min(r.left, innerWidth - width)), top };
    };
  }

  // The button toggles: a press while open closes (the menu leaves its owner's presses to it)
  function onMoreClick(event) {
    const button = event.currentTarget;
    event.stopPropagation();
    ns.toggleMenu('linksMenu', button, () => itemsOf(linksIn(sectionOf(button))));
  }

  function placeLinks() {
    for (const row of document.querySelectorAll(ROW)) {
      const section = sectionOf(row);
      let button = row.querySelector(`:scope > .${MORE}`);
      if (!section?.querySelector(`.${LINK_ANCHOR}`)) {
        drop(button);
        if (section) unmark(section, 'data-se-links');
        continue;
      }
      if (!button) {
        button = own('button', MORE);
        button.type = 'button';
        button.setAttribute('aria-label', SE.t('Links'));
        button.setAttribute('aria-haspopup', 'menu');
        button.addEventListener('click', onMoreClick);
        // Above the button: the menu opens under it. One bar in the page at a time: the last
        // page's tip goes with its button
        live.linkTips ??= SE.nativeTips({ direction: 'top' });
        live.linkTips.drop(tipBucket);
        live.linkTips.tip(button, SE.t('Links'), { bucket: tipBucket });
      }
      // Appended last: React inserts its own children before ours
      if (row.lastElementChild !== button) row.appendChild(button);
      mark(section, 'data-se-links');
    }
  }

  Object.assign(ns, { placeBy, placeLinks });
})(window.__se);
