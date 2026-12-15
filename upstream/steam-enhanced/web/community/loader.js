/*
 * Community config: which files each Steam Community page gets (steamcommunity.com). core/core.js
 * hands it to web/shared/site-loader.js, which puts the common files first (common: 'full':
 * tokens, level badges, the web base, the friend card, Steam's dialogs, the dropdown, scroll to
 * top, the spinner) and requests every file with ?v=<theme version>.
 *
 * <html> gets .se-community and one class per matched page (.se-community-dmca ...). Every
 * page but Steam's own apps (web chat, mini profile frames, broadcasts) also matches `ui`
 * (.se-community-ui): the shared frame, buttons, avatars, menus, comments and footer, so a page
 * with no folder of its own still takes the theme's look.
 *
 * Layout:
 *   shared/        ui.css: what every page shares; bbcode.css: Steam's
 *                  formatted text (guides, posts, comments, reviews, profiles); small-header.css: the
 *                  profile sub-page header card (inventory, activity settings, edit profile);
 *                  compose.js: the comment box's formatting row
 *   dmca/          Notice of Copyright Infringement (/dmca/create/)
 *   profile/       Profile (/id/<name>, /profiles/<steamid>)
 *   activity/      Friend Activity and My Activity (/id/<name>/home, /id/<name>/myactivity)
 *   activity-settings/  Friend Activity Settings (/id/<name>/blotteredit)
 *   inventory/     Item inventory (/id/<name>/inventory)
 *   edit-profile/  Edit Profile (/id/<name>/edit/info, /edit/avatar... every tab)
 *   hub/           Community Hub (/app/<id> and its tabs), and the header card of every shared
 *                  item (/sharedfiles/filedetails/); news.css/js: announcement cards and
 *                  the News tab's reader; guides.css/js: the Guides tab on top of page.css
 *   home/          Community home (/, "Community Activity"): the hub's feed and tabs (it matches
 *                  the hub page too), its own header on top
 *   discussions/   Discussions (/discussions/, hub and group forums, topics); home.css/js:
 *                  the Discussions home (/discussions/) on top of page.css
 *   market/        Community Market home (/market/)
 *   review/        A user's review of a game (/id/<name>/recommended/<appid>), also shown in the
 *                  hub's review popup (?insideModal=1)
 *   guides-home/   Steam Guides, the page that explains guides (/guides)
 *   badges/        Badges (/id/<name>/badges, a badge's page, a game's cards /gamecards/<appid>)
 *                  and the Booster Pack Creator (/tradingcards/boostercreator)
 *   achievements/  Achievements and stats (/id/<name>/stats/<game>/..., the global /stats/<game>/...)
 *   friends/       Friends and its tabs (/id/<name>/friends/...), /groups, /following,
 *                  /followedgames
 *   games/         A profile's games list (/id/<name>/games), Steam's React page
 *   workshop/      Workshop (/workshop/, /app/<id>/workshop/, browse and /sharedfiles/ lists,
 *                  /id/<name>/myworkshopfiles) and a workshop item's or collection's page
 *   media/         A profile's screenshots, artwork (/images) and videos, and the header they
 *                  share with /myworkshopfiles
 *   groups/        A Steam group (/groups/<name> and its tabs; its forums are discussions/)
 *   trades/        Trade offers (/id/<name>/tradeoffers and its lists)
 *   trade/         The trade window (/tradeoffer/new/, /tradeoffer/<id>/)
 *   search/        Community search (/search/users/, /search/groups/, /search/)
 *   guide/         A guide (/sharedfiles/filedetails/?id=<id>). Every shared item (guides,
 *                  screenshots, workshop items) gets the hub's header card (hub/); guide/ only
 *                  restyles the page when it holds a guide
 */
(() => {
  'use strict';

  // /id/<name> or /profiles/<steamid>, then the rest of the path ('' on the profile itself)
  const PROFILE = /^\/(?:id|profiles)\/[^/]+(\/.*)?$/i;
  const profileRest = (path) => {
    const match = path.match(PROFILE);
    return match ? (match[1] ?? '').replace(/\/+$/, '') : null;
  };

  const isProfile = (path) => profileRest(path) === '';
  const isActivity = (path) =>
    /^\/(?:home|myactivity)$/i.test(profileRest(path) ?? '') || /^\/my\/(?:home|myactivity)(?:\/|$)/i.test(path);
  const isActivitySettings = (path) => /^\/blotteredit$/i.test(profileRest(path) ?? '');
  const isInventory = (path) => /^\/inventory(?:\/|$)/i.test(profileRest(path) ?? '');
  const isEditProfile = (path) => /^\/edit(?:\/|$)/i.test(profileRest(path) ?? '');
  const isHub = (path) => /^\/app\/\d+(?:\/|$)/i.test(path);
  const isHubGuides = (path) => /^\/app\/\d+\/guides(?:\/|$)/i.test(path);
  const isDiscussions = (path) =>
    /^\/discussions(?:\/|$)/i.test(path) ||
    /^\/(?:app\/\d+|groups\/[^/]+)\/(?:discussions|tradingforum|eventcomments)(?:\/|$)/i.test(path);
  const isDiscussionsHome = (path) => /^\/discussions\/?$/i.test(path);
  const isMarket = (path) => /^\/market\/?$/i.test(path);
  const isReview = (path) => /^\/recommended\/\d+$/i.test(profileRest(path) ?? '');
  const isSharedFile = (path) => /^\/sharedfiles\/filedetails\/?$/i.test(path);
  const isBadges = (path) =>
    /^\/(?:badges|gamecards)(?:\/|$)/i.test(profileRest(path) ?? '') || /^\/tradingcards\/boostercreator(?:\/|$)/i.test(path);
  const isAchievements = (path) => /^\/stats(?:\/|$)/i.test(profileRest(path) ?? path);
  const isFriends = (path) => /^\/(?:friends|groups|following|followedgames)(?:\/|$)/i.test(profileRest(path) ?? '');
  const isGames = (path) => /^\/games(?:\/|$)/i.test(profileRest(path) ?? '');
  const isWorkshop = (path) =>
    /^\/(?:workshop|app\/\d+\/workshop)(?:\/|$)/i.test(path) ||
    /^\/sharedfiles\/(?!filedetails)/i.test(path) ||
    /^\/myworkshopfiles(?:\/|$)/i.test(profileRest(path) ?? '');
  const isMedia = (path) => /^\/(?:screenshots|images|videos|myworkshopfiles)(?:\/|$)/i.test(profileRest(path) ?? '');
  const isGroup = (path) => /^\/groups\/[^/]+(?:\/|$)/i.test(path);
  const isTrades = (path) => /^\/tradeoffers(?:\/|$)/i.test(profileRest(path) ?? '');
  const isTrade = (path) => /^\/tradeoffer\/(?:new|\d+)(?:\/|$)/i.test(path);
  const isSearch = (path) => /^\/search(?:\/|$)/i.test(path);
  const isGuidesHome = (path) => /^\/guides\/?$/i.test(path);
  const isHome = (path) => path === '/';

  // Steam's own apps draw their own frame: the shared look stays off them
  const isApp = (path) => /^\/(?:chat|miniprofile|broadcast)(?:\/|$)/i.test(path);

  window.__seWeb.configure({
    siteClass: 'se-community',
    common: 'full',
    pages: {
      ui: { test: (path) => !isApp(path), root: 'se-community-ui' },
      dmca: { test: (path) => /^\/dmca(?:\/|$)/i.test(path), root: 'se-community-dmca' },
      profile: { test: isProfile, root: 'se-community-profile' },
      activity: { test: isActivity, root: 'se-community-activity' },
      activitySettings: { test: isActivitySettings, root: 'se-community-activity-settings' },
      inventory: { test: isInventory, root: 'se-community-inventory' },
      editProfile: { test: isEditProfile, root: 'se-community-edit-profile' },
      // The Community home's feed, tabs and page width are the hub's: home/ adds its header
      hub: { test: (path) => isHub(path) || isSharedFile(path) || isHome(path), root: 'se-community-hub' },
      home: { test: isHome, root: 'se-community-home' },
      hubGuides: { test: isHubGuides, root: 'se-community-hub-guides' },
      discussions: { test: isDiscussions, root: 'se-community-discussions' },
      discussionsHome: { test: isDiscussionsHome, root: 'se-community-discussions-home' },
      market: { test: isMarket, root: 'se-community-market' },
      review: { test: isReview, root: 'se-community-review' },
      sharedFile: { test: isSharedFile, root: 'se-community-sharedfile' },
      guidesHome: { test: isGuidesHome, root: 'se-community-guides-home' },
      badges: { test: isBadges, root: 'se-community-badges' },
      achievements: { test: isAchievements, root: 'se-community-achievements' },
      friends: { test: isFriends, root: 'se-community-friends' },
      games: { test: isGames, root: 'se-community-games' },
      workshop: { test: isWorkshop, root: 'se-community-workshop' },
      media: { test: isMedia, root: 'se-community-media' },
      groups: { test: isGroup, root: 'se-community-groups' },
      trades: { test: isTrades, root: 'se-community-trades' },
      trade: { test: isTrade, root: 'se-community-trade' },
      search: { test: isSearch, root: 'se-community-search' },
    },
    // Web pages › Sites › Community (the schema's web-community choices): a page's group, the
    // first holding one of its pages (so a hub's or group's forum is a discussion, a shared file a
    // workshop page); anything else (search, DMCA…) is 'other'
    groups: [
      { key: 'discussions', pages: ['discussions', 'discussionsHome', 'guidesHome', 'hubGuides'] },
      { key: 'workshop', pages: ['workshop', 'sharedFile'] },
      { key: 'market', pages: ['market', 'inventory', 'trades', 'trade'] },
      { key: 'groups', pages: ['groups'] },
      {
        key: 'profiles',
        pages: ['profile', 'editProfile', 'friends', 'games', 'badges', 'achievements', 'media', 'review', 'activitySettings'],
      },
      { key: 'hubs', pages: ['hub', 'home', 'activity'] },
    ],
    files: [
      { css: 'shared/ui.css', on: ['ui'] },
      { css: 'shared/ui-comments.css', on: ['ui'] },
      { css: 'shared/bbcode.css', on: ['ui'] },
      { css: 'shared/ui-friends.css', on: ['ui'] },
      { css: 'shared/ui-icons.css', on: ['ui'] },
      { css: 'shared/ui-tooltips.css', on: ['ui'] },
      { css: 'shared/ui-footer.css', on: ['ui'] },
      { js: 'shared/compose.js', on: ['ui'] },
      { css: 'shared/small-header.css', on: ['inventory', 'activitySettings', 'editProfile', 'review', 'badges', 'achievements', 'trades'] },
      { css: 'dmca/page.css', js: 'dmca/page.js', on: ['dmca'] },
      { js: 'shared/icons.js', on: ['profile', 'activity'] },
      { css: 'profile/page.css', js: 'profile/page.js', on: ['profile'] },
      { css: 'profile/columns.css', on: ['profile'] },
      { css: 'profile/showcases.css', on: ['profile'] },
      { css: 'profile/recent.css', on: ['profile'] },
      { css: 'profile/side.css', on: ['profile'] },
      { css: 'activity/page.css', js: 'activity/page.js', on: ['activity'] },
      { css: 'activity-settings/page.css', js: 'activity-settings/page.js', on: ['activitySettings'] },
      { css: 'inventory/page.css', js: 'inventory/page.js', on: ['inventory'] },
      { css: 'edit-profile/page.css', js: 'edit-profile/page.js', on: ['editProfile'] },
      { js: '../shared/select.js', on: ['hub', 'hubGuides', 'discussionsHome'] },
      { css: 'hub/page.css', js: 'hub/page.js', on: ['hub'] },
      { css: 'hub/toolbar.css', on: ['hub'] },
      { css: 'hub/feed.css', on: ['hub'] },
      { css: 'hub/posts.css', on: ['hub'] },
      { css: 'hub/chrome.css', on: ['hub'] },
      { css: 'hub/news.css', js: 'hub/news.js', on: ['hub'] },
      { css: 'hub/guides.css', js: 'hub/guides.js', on: ['hubGuides'] },
      { css: 'home/page.css', js: 'home/page.js', on: ['home'] },
      { css: 'discussions/page.css', js: 'discussions/page.js', on: ['discussions'] },
      { css: 'discussions/topics.css', on: ['discussions'] },
      { js: 'shared/tips.js', on: ['discussionsHome'] },
      { css: 'discussions/home.css', js: 'discussions/home.js', on: ['discussionsHome'] },
      { css: 'discussions/home-tabs.css', on: ['discussionsHome'] },
      { css: 'discussions/home-forums.css', on: ['discussionsHome'] },
      { css: 'discussions/home-games.css', on: ['discussionsHome'] },
      { css: 'market/page.css', js: 'market/page.js', on: ['market'] },
      { css: 'market/tabs.css', on: ['market'] },
      { css: 'market/listings.css', on: ['market'] },
      { css: 'market/history.css', on: ['market'] },
      { css: 'market/sidebar.css', on: ['market'] },
      { css: 'review/page.css', js: 'review/page.js', on: ['review'] },
      { css: 'guide/page.css', js: 'guide/page.js', on: ['sharedFile'] },
      { css: 'workshop/page.css', on: ['workshop', 'sharedFile'] },
      { css: 'media/page.css', on: ['media'] },
      { css: 'groups/page.css', on: ['groups'] },
      { css: 'trades/page.css', on: ['trades'] },
      { css: 'trade/page.css', on: ['trade'] },
      { css: 'search/page.css', js: 'search/page.js', on: ['search'] },
      { css: 'guides-home/page.css', js: 'guides-home/page.js', on: ['guidesHome'] },
      { css: 'badges/page.css', on: ['badges'] },
      { css: 'achievements/page.css', on: ['achievements'] },
      { css: 'friends/page.css', js: 'friends/page.js', on: ['friends'] },
      { css: 'games/page.css', js: 'games/page.js', on: ['games'] },
    ],
  });
})();
