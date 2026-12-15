/*
 * Store config: which files each store page gets (store.steampowered.com), and the page
 * classes their CSS is scoped to. core/core.js hands it to web/shared/site-loader.js, which puts
 * the common files first (common: 'full') and requests every file with ?v=<theme version>.
 *
 * <html> gets .se-store and one class per matched page (.se-store-front, .se-store-charts ...),
 * plus .se-store-rows on pages with game rows. Every file below a page's own folder is scoped
 * to that page's class; a page's scripts stop when you navigate away from it.
 *
 * Layout:
 *   shared/     every store page: layout, Steam's controls (ui.css), store dialog content
 *               (modals.css; the dialog itself is web/shared/modals.css), the store bar (nav),
 *               Steam's "Set a reminder" menu (reminder.css/js),
 *               sale-page sections (sale);
 *               account.css: the account pages' cards, chips, icons, row links, green buttons;
 *               rows.css/js: the game rows of the front page, Explore and a game or package page's foot;
 *               item-row.css: Steam's game rows (the front page's and Explore's lists, a bundle's items);
 *               features.css: Steam's feature rows and DRM / anti-cheat notices (app/, package/)
 *   front/      the store front (/)
 *   app/        game pages (/app/<id>/...); the parts summary.js uses (player, viewer,
 *               trailers, details) are listed before it; hero.js reaches its LIVE chip's
 *               (player, viewer, broadcast.js) only on a click, so they come after it
 *   explore/    New On Steam (/explore/new/), Upcoming (/explore/upcoming/), the Discovery
 *               Queue page (/explore/)
 *   charts/     Steam Charts (/charts/...)
 *   calendar/   Your Personal Calendar (/personalcalendar)
 *   recommender/ Interactive Recommender (/recommender/)
 *   labs/       Steam Labs (/labs/)
 *   curators/   Curators home (/curators/)
 *   giftcards/  Steam gift cards (/digitalgiftcards/...)
 *   itemstore/  A game's item store (/itemstore/<appid>/...)
 *   about/      About Steam, the download page (/about/)
 *   hwsurvey/   Steam Hardware & Software Survey (/hwsurvey/...)
 *   stats/      Steam & Game Stats (/stats/...)
 *   package/    A bundle's or package's page (/bundle/<id>, /sub/<id>); its purchase box is
 *               shared/purchase.*, which a game's page loads too
 *   creator/    Steam's curator template: a curator's page (/curator/<id>), a developer's,
 *               publisher's or franchise's, a game's DLC hub (/dlc/<appid>/...)
 *   agecheck/   Age check gate (/agecheck/app|sub|bundle/<id>)
 *   cart/       Shopping cart (/cart/)
 *   wishlist/   Wishlist (/wishlist/id/<name>/, /wishlist/profiles/<steamid>/, your own at /wishlist/)
 *   search/     Search results (/search/)
 *   nextfest/   Steam Next Fest (/sale/nextfest/)
 *   awards/     The Steam Awards: results.* (/steamawards/2016 ...), archive.* (/steamawards/archive)
 *   replay/     Steam Replay (/replay/<steamid>/<year>)
 *   marketing/  Marketing messages (/marketingmessages/)
 *   reviews/    Introducing Steam Reviews (/reviews/: the hub's "About Reviews")
 *   communityrecs/ The Community Recommends (/communityrecommendations/, and its filtered
 *               /communityrecommendations/trendingreviews/?...)
 *   news/       Steam News Hub (/news/...)
 *   points/     The Points Shop (/points/shop/...)
 *   legal/      legal.*: Legal Info (/legal/), Video Policy (/video_policy);
 *               agreement.*: Subscriber Agreement (/subscriber_agreement/), Privacy Policy
 *   account/    page.*: every account page (/account/..., Add funds, Phone, Family View): the
 *               header, page colour and Steam ID chip; table.*: the account tables' toolbar and
 *               sticky header. One folder per sub-page on top of it: history/ licenses/
 *               funds/ redeem/ phone/ parental/
 *   vendor/     hls.js (app/player.js)
 */
(() => {
  'use strict';

  const isFront = (path) => path === '/';
  const isExplore = (path) => /^\/explore(?:\/(?:new|upcoming))?\/?$/i.test(path);
  const isApp = (path) => /^\/app\/\d+(?:\/|$)/i.test(path);
  const isPackage = (path) => /^\/(?:bundle|sub)\/\d+(?:\/|$)/i.test(path);

  window.__seWeb.configure({
    siteClass: 'se-store',
    common: 'full',
    pages: {
      front: { test: isFront, root: 'se-store-front' },
      app: { test: isApp, root: 'se-store-app' },
      explore: { test: isExplore, root: 'se-store-explore' },
      charts: { test: (path) => /^\/charts(?:\/|$)/i.test(path), root: 'se-store-charts' },
      calendar: { test: (path) => /^\/personalcalendar\/?$/i.test(path), root: 'se-store-calendar' },
      recommender: { test: (path) => /^\/recommender\/?$/i.test(path), root: 'se-store-recommender' },
      labs: { test: (path) => /^\/labs\/?$/i.test(path), root: 'se-store-labs' },
      package: { test: isPackage, root: 'se-store-package' },
      giftcards: { test: (path) => /^\/digitalgiftcards(?:\/|$)/i.test(path), root: 'se-store-giftcards' },
      itemstore: { test: (path) => /^\/itemstore\/\d+(?:\/|$)/i.test(path), root: 'se-store-itemstore' },
      about: { test: (path) => /^\/about\/?$/i.test(path), root: 'se-store-about' },
      hwsurvey: { test: (path) => /^\/hwsurvey(?:\/|$)/i.test(path), root: 'se-store-hwsurvey' },
      stats: { test: (path) => /^\/stats(?:\/|$)/i.test(path), root: 'se-store-stats' },
      curators: { test: (path) => /^\/curators\/?$/i.test(path), root: 'se-store-curators' },
      creator: { test: (path) => /^\/(?:dlc\/\d+|curator\/\d+|developer\/[^/]+|publisher\/[^/]+|franchise\/[^/]+)(?:\/|$)/i.test(path), root: 'se-store-creator' },
      agecheck: { test: (path) => /^\/agecheck\/(?:app|sub|bundle)\/\d+(?:\/|$)/i.test(path), root: 'se-store-agecheck' },
      cart: { test: (path) => /^\/cart\/?$/i.test(path), root: 'se-store-cart' },
      search: { test: (path) => /^\/search\/?$/i.test(path), root: 'se-store-search' },
      wishlist: { test: (path) => /^\/wishlist\/(?:(?:id|profiles)\/[^/]+\/?)?$/i.test(path), root: 'se-store-wishlist' },
      nextfest: { test: (path) => /^\/sale\/nextfest\/?$/i.test(path), root: 'se-store-nextfest' },
      // Its script sets .se-store-awards itself: it measures Steam's own layout first.
      awards: { test: (path) => /^\/steamawards\/\d{4}\/?$/i.test(path), root: null },
      awardsArchive: { test: (path) => /^\/steamawards\/archive\/?$/i.test(path), root: 'se-store-awards-archive' },
      replay: { test: (path) => /^\/replay(?:\/|$)/i.test(path), root: 'se-store-replay' },
      marketing: { test: (path) => /^\/marketingmessages(?:\/|$)/i.test(path), root: 'se-store-marketing' },
      reviews: { test: (path) => /^\/reviews\/?$/i.test(path), root: 'se-store-reviews' },
      communityrecs: { test: (path) => /^\/communityrecommendations(?:\/[\w-]+)*\/?$/i.test(path), root: 'se-store-communityrecs' },
      news: { test: (path) => /^\/news(?:\/|$)/i.test(path), root: 'se-store-news' },
      points: { test: (path) => /^\/points(?:\/|$)/i.test(path), root: 'se-store-points' },
      ssa: { test: (path) => /^\/(?:subscriber|privacy)_agreement(?:\/|$)/i.test(path), root: 'se-store-ssa' },
      legal: { test: (path) => /^\/(?:legal|video_policy)\/?$/i.test(path), root: 'se-store-legal' },
      account: { test: (path) => /^\/(?:account(?:\/[\w-]+)*|steamaccount\/addfunds|phone\/manage|parental(?:\/[\w-]+)?)\/?$/i.test(path), root: 'se-store-account' },
      accountHistory: { test: (path) => /^\/account\/history\/?$/i.test(path), root: 'se-store-account-history' },
      accountLicenses: { test: (path) => /^\/account\/licenses\/?$/i.test(path), root: 'se-store-account-licenses' },
      redeem: { test: (path) => /^\/account\/redeemwalletcode\/?$/i.test(path), root: 'se-store-redeem' },
      addFunds: { test: (path) => /^\/steamaccount\/addfunds\/?$/i.test(path), root: 'se-store-addfunds' },
      phone: { test: (path) => /^\/phone\/manage\/?$/i.test(path), root: 'se-store-phone' },
      parental: { test: (path) => /^\/parental(?:\/[\w-]+)?\/?$/i.test(path), root: 'se-store-parental' },
      // A game or package page's rows at its foot too (more from its developer, more like it)
      rows: { test: (path) => isFront(path) || isExplore(path) || isApp(path) || isPackage(path), root: 'se-store-rows' },
    },
    // Web pages › Sites › Store (the schema's web-store choices): a page's group, the first
    // holding one of its pages; anything else (About, the survey, legal pages…) is 'other'
    groups: [
      { key: 'front', pages: ['front'] },
      { key: 'games', pages: ['app', 'package', 'agecheck', 'itemstore'] },
      { key: 'wishlist', pages: ['wishlist'] },
      { key: 'account', pages: ['cart', 'account', 'giftcards'] },
      { key: 'events', pages: ['nextfest', 'awards', 'awardsArchive', 'replay'], test: (path) => /^\/sale\//i.test(path) },
      {
        key: 'browse',
        pages: ['explore', 'charts', 'search', 'curators', 'creator', 'recommender', 'labs', 'calendar', 'news', 'communityrecs', 'reviews', 'points'],
      },
    ],
    files: [
      { css: 'shared/layout.css' },
      { css: 'shared/ui.css' },
      { css: 'shared/ui-buttons.css' },
      { css: 'shared/ui-flags.css' },
      { css: 'shared/ui-price.css' },
      { css: 'shared/ui-hover.css' },
      // Every review score's chip (web.parts.review), before the pages that build one
      { js: 'shared/review.js' },
      { css: 'shared/modals.css' },
      // The Discovery Queue's modal, opened from any store page
      { css: 'shared/queue.css' },
      // Steam's "Set a reminder" menu, on any page with the button
      { css: 'shared/reminder.css', js: 'shared/reminder.js' },
      { css: 'shared/nav.css', js: 'shared/nav.js' },
      { css: 'shared/nav-panel.css' },
      { css: 'shared/nav-suggest.css' },
      { css: 'shared/sale/sale.css', js: 'shared/sale/sale.js' },
      { css: 'shared/sale/sale-tiers.css' },
      { css: 'shared/sale/sale-sections.css' },
      { css: 'shared/sale/sale-library.css' },
      { css: 'shared/sale/sale-controls.css' },
      { css: 'shared/sale/sale-browser.css' },
      { css: 'shared/account.css', on: ['account'] },
      { js: 'front/hero-takeover.js', on: ['front'] },
      { css: 'front/hero.css', js: 'front/hero.js', on: ['front'] },
      { css: 'shared/rows.css', js: 'shared/rows.js', on: ['rows'] },
      { css: 'shared/item-row.css', on: ['front', 'explore', 'package'] },
      { css: 'front/sections.css', js: 'front/sections.js', on: ['front'] },
      { css: 'front/tabs.css', js: 'front/tabs.js', on: ['front'] },
      { css: 'app/hero.css', js: 'app/hero.js', on: ['app'] },
      { js: '../shared/select.js', on: ['app', 'wishlist'] },
      { js: 'app/player.js', on: ['app'] },
      { js: 'app/viewer.js', on: ['app'] },
      { js: 'app/trailers.js', on: ['app'] },
      { css: 'app/summary.css', js: 'app/summary.js', on: ['app'] },
      { css: 'app/summary-details.css', on: ['app'] },
      { css: 'app/summary-actions.css', on: ['app'] },
      { css: 'app/summary-viewer.css', on: ['app'] },
      { css: 'app/review.css', js: 'app/review.js', on: ['app'] },
      { css: 'app/owned.css', js: 'app/owned.js', on: ['app'] },
      { css: 'app/broadcast-chat.css', js: 'app/broadcast-chat.js', on: ['app'] },
      { css: 'app/broadcast.css', js: 'app/broadcast.js', on: ['app'] },
      { css: 'app/steam-player.css', js: 'app/steam-player.js', on: ['app'] },
      { css: 'explore/page.css', js: 'explore/page.js', on: ['explore'] },
      { css: 'explore/tabs.css', on: ['explore'] },
      { css: 'charts/page.css', on: ['charts'] },
      { css: 'calendar/page.css', js: 'calendar/page.js', on: ['calendar'] },
      { css: 'recommender/page.css', js: 'recommender/page.js', on: ['recommender'] },
      { css: 'labs/page.css', js: 'labs/page.js', on: ['labs'] },
      { css: 'shared/purchase.css', js: 'shared/purchase.js', on: ['app', 'package'] },
      { css: '../../compat/augmented-steam/purchase.css', js: '../../compat/augmented-steam/purchase.js', on: ['app', 'package'] },
      { css: 'app/buy.css', js: 'app/buy.js', on: ['app'] }, // after the purchase boxes' own rules
      { css: 'app/dlc.css', js: 'app/dlc.js', on: ['app'] }, // after buy.css: its art's flag glyphs
      { css: 'app/events.css', js: 'app/events.js', on: ['app'] },
      { css: 'app/about.css', js: 'app/about.js', on: ['app'] },
      { css: 'app/user-reviews.css', js: 'app/user-reviews.js', on: ['app'] },
      { css: 'shared/features.css', on: ['app', 'package'] },
      { css: 'app/side.css', on: ['app'] }, // after summary.css
      { css: 'app/side-reasons.css', on: ['app'] },
      { css: 'app/side-features.css', on: ['app'] },
      { css: 'app/side-languages.css', on: ['app'] },
      { css: 'app/side-scores.css', on: ['app'] },
      { css: 'package/page.css', on: ['package'] },
      { css: '../../compat/augmented-steam/app.css', on: ['app', 'package'] }, // after side.css and package/page.css: their cards
      { js: '../../compat/augmented-steam/app.js', on: ['package'] },
      { css: '../../compat/steamdb/app.css', on: ['app', 'package'] },
      { css: '../../compat/achievement-guide/app.css', on: ['app'] },
      { css: '../../compat/hltb-for-steam/app.css', on: ['app'] },
      { css: 'curators/page.css', js: 'curators/page.js', on: ['curators'] },
      { css: 'giftcards/page.css', on: ['giftcards'] },
      { css: 'itemstore/page.css', on: ['itemstore'] },
      { css: 'about/page.css', on: ['about'] },
      { css: 'hwsurvey/page.css', on: ['hwsurvey'] },
      { css: 'stats/page.css', on: ['stats'] },
      { css: 'creator/page.css', js: 'creator/page.js', on: ['creator'] },
      { css: 'creator/featured.css', on: ['creator'] },
      { css: 'creator/browse.css', on: ['creator'] },
      { css: 'agecheck/page.css', js: 'agecheck/page.js', on: ['agecheck'] },
      { css: 'cart/page.css', js: 'cart/page.js', on: ['cart'] },
      { js: 'wishlist/data.js', on: ['wishlist'] },
      { js: 'wishlist/grid.js', on: ['wishlist'] },
      { css: 'wishlist/page.css', js: 'wishlist/page.js', on: ['wishlist'] },
      { css: 'wishlist/column.css', on: ['wishlist'] },
      { css: 'wishlist/grid.css', on: ['wishlist'] },
      { css: '../../compat/augmented-steam/wishlist.css', js: '../../compat/augmented-steam/wishlist.js', on: ['wishlist'] },
      { css: '../../compat/achievement-guide/wishlist.css', on: ['wishlist'] },
      { js: '../../compat/achievement-guide/guide.js', on: ['wishlist', 'app'] },
      { css: 'search/page.css', js: 'search/page.js', on: ['search'] },
      { css: 'nextfest/page.css', js: 'nextfest/page.js', on: ['nextfest'] },
      { css: 'awards/results.css', js: 'awards/results.js', on: ['awards'] },
      { css: 'awards/results-2017.css', on: ['awards'] },
      { css: 'awards/results-2022.css', on: ['awards'] },
      { css: 'awards/archive.css', js: 'awards/archive.js', on: ['awardsArchive'] },
      { css: 'replay/page.css', on: ['replay'] },
      { css: 'marketing/page.css', on: ['marketing'] },
      { css: 'reviews/page.css', on: ['reviews'] },
      { css: 'communityrecs/page.css', js: 'communityrecs/page.js', on: ['communityrecs'] },
      { css: 'news/page.css', js: 'news/page.js', on: ['news'] },
      { css: 'news/collections.css', on: ['news'] },
      { css: 'points/page.css', js: 'points/page.js', on: ['points'] },
      { css: 'legal/agreement.css', js: 'legal/agreement.js', on: ['ssa'] },
      { css: 'legal/legal.css', js: 'legal/legal.js', on: ['legal'] },
      { css: 'account/page.css', js: 'account/page.js', on: ['account'] },
      { css: 'account/settings.css', on: ['account'] },
      { css: 'account/tiles.css', on: ['account'] },
      { css: 'account/frame.css', on: ['account'] },
      { css: 'account/react.css', on: ['account'] },
      { css: 'account/newer.css', on: ['account'] },
      { css: 'account/table.css', js: 'account/table.js', on: ['accountHistory', 'accountLicenses'] },
      { css: 'account/history/page.css', js: 'account/history/page.js', on: ['accountHistory'] },
      { css: 'account/licenses/page.css', js: 'account/licenses/page.js', on: ['accountLicenses'] },
      { css: 'account/funds/page.css', js: 'account/funds/page.js', on: ['addFunds'] },
      { css: 'account/redeem/page.css', on: ['redeem'] },
      { css: 'account/phone/page.css', js: 'account/phone/page.js', on: ['phone'] },
      { css: 'account/parental/page.css', js: 'account/parental/page.js', on: ['parental'] },
    ],
  });
})();
