<p align="center">
  <img src="assets/logo.png" alt="" width="56"><br>
  <b>Steam Enhanced</b> · Changelog
</p>

<p align="center">
  <sub>What each version added. Steam Enhanced installs and updates through Millennium: see the <a href="README.md#install">README</a>.</sub>
</p>

| Version | Date | In short |
| --- | --- | --- |
| [**1.6.7**](#v1-6-7) | Nov 29, 2026 | What's new after each update, friends' game icons, flicker fixes |
| [**1.6.6**](#v1-6-6) | Nov 29, 2026 | Game pages build without overlapping cards or a flash of Steam's look |
| [**1.6.5**](#v1-6-5) | Nov 29, 2026 | Non-Steam games get stats and launch, the logo over the fade, a logo you place |
| [**1.6.4**](#v1-6-4) | Nov 28, 2026 | Fixes from your reports, Join game, your wallet on the rail, What's New on Home |
| [**1.6.3**](#v1-6-3) | Nov 28, 2026 | Collection pages with Wide and List views, a lighter Home and Store |
| [**1.6.2**](#v1-6-2) | Nov 27, 2026 | Fixes from your reports, a tidier Library Home, an overlay that clicks |
| [**1.6.1**](#v1-6-1) | Nov 27, 2026 | Taskbar Preferences, readable hover rows, the dock's full friend menu |
| [**1.6.0**](#v1-6-0) | Nov 26, 2026 | A faster client and Store, the stage's collection in Theme settings |
| [**1.5.7**](#v1-5-7) | Nov 26, 2026 | Cover chips, Home shelves and What's New redone, Brew Hub 1.2, a tidier Store game page |
| [**1.5.6**](#v1-5-6) | Nov 26, 2026 | Offline friends in the dock, tip and header fixes |
| [**1.5.5**](#v1-5-5) | Nov 26, 2026 | Fixes from your reports, logo and offline friends settings |
| [**1.5.4**](#v1-5-4) | Nov 26, 2026 | Millennium's settings work with Millennium 3.7 |
| [**1.5.3**](#v1-5-3) | Nov 26, 2026 | The store's hero: no blank tiles, cleaner promotions |
| [**1.5.2**](#v1-5-2) | Nov 26, 2026 | Toasts in game show every time, fullscreen too |
| [**1.5.1**](#v1-5-1) | Nov 25, 2026 | Linux menus without black edges, Square corners |
| [**1.5.0**](#v1-5-0) | Nov 25, 2026 | Every Steam Settings page redesigned, a start on any page, a cleaner theme |
| [**1.4.5**](#v1-4-5) | Nov 24, 2026 | The Friends window opens on the screen you left it |
| [**1.4.4**](#v1-4-4) | Nov 24, 2026 | The Friends window reopens where you left it |
| [**1.4.3**](#v1-4-3) | Nov 24, 2026 | Fixes: the overlay's Exit game?, review colours, centred labels |
| [**1.4.2**](#v1-4-2) | Nov 24, 2026 | A Home tab and switch, Linux menu fix, splash and startup fixes |
| [**1.4.1**](#v1-4-1) | Nov 24, 2026 | Stage toasts in the corner, Click opens Page first, core icons on the web |
| [**1.4.0**](#v1-4-0) | Nov 24, 2026 | Theme settings in a window of their own, colour presets, a quality pass |
| [**1.3.6**](#v1-3-6) | Nov 23, 2026 | Friend chats as bubbles, group chat and dialog redesigns, a new startup |
| [**1.3.5**](#v1-3-5) | Nov 22, 2026 | Friends and tray menus, Game Properties, shortcuts, a faster client |
| [**1.3.0**](#v1-3-0) | Nov 21, 2026 | Library Home drawn by the theme, library menus, a contrast and focus pass |
| [**1.2.1**](#v1-2-1) | Nov 20, 2026 | Two fixes |
| [**1.2.0**](#v1-2-0) | Nov 18, 2026 | Appearance settings, the Store and Community redesigned, one look for icons and menus |
| [**1.1.0**](#v1-1-0) | Nov 15, 2026 | Settings in Millennium, six plugins themed, one loading spinner |
| [**1.0.0**](#v1-0-0) | Nov 13, 2026 | The first public release |

<br>

<a name="v1-6-7"></a>

## 1.6.7 · Nov 29, 2026

> After Millennium updates the theme, a dialog now says what changed. Friends' games show their icons in the dock, Home shows every game's logo, and covers and rail buttons stop misbehaving.

**New**
- **What's new**: after an update, the newest changelog entry opens once in a dialog; Theme settings' version line opens it any time.

**Fixes**
- **Friends dock**: the game a friend is playing shows its icon instead of an empty square.
- **Home**: newer games show their logo, and the logo sits above the dark fade behind the game's facts.
- **Covers**: no more blinking in a collection's Wide view, and Home's wide first card no longer flips between two games.
- **Rail**: right after Reload UI, hovering a rail button no longer opens Steam's own small menu.
- **Game list**: hovering the selected game no longer shows Steam's blue behind it.
- **Theme settings**: the What's new line under the title can be clicked.

<br>

<a name="v1-6-6"></a>

<details>
<summary><b>1.6.6</b> · Nov 29, 2026 · Game pages build cleanly: switching between games no longer stacks a page's cards on top of each other, and the Achievements card no longer shows Steam's plain look first.</summary>
<br>

**Fixes**
- **Game pages**: switching back and forth between games could leave a page's cards on top of each other (DLC over Achievements and the activity feed); cards now take their place as Steam adds them, before they're drawn.
- **Achievements card**: it appears in the theme's look straight away, while a page builds and when you come back to it.

**Under the hood**
- Three folders tidied: the Settings window's stylesheets sit with its scripts, the settings system and the menus have folders of their own, and the dialogs are grouped by kind.

</details>

<a name="v1-6-5"></a>

<details>
<summary><b>1.6.5</b> · Nov 29, 2026 · Fixes for what you reported on GitHub: non-Steam games get a full play bar and launch from anywhere, logos sit above the art's fade with the play bar moved below the art, and a new Logo place lets you put a game's logo wherever you like.</summary>
<br>

**New**
- **Logo place: Free**: Theme settings › Library › Logo place; right-click a game's art › Move the logo to drag it anywhere over the art and size it from any corner. It snaps to the middle, thirds and edges (hold Shift to place it freely), the arrow keys nudge it and + / − size it, and each game keeps its own place.

**Fixes**
- **Non-Steam games**: the play bar shows the program a game runs and when you last played it, and no longer a player count; PLAY on the Home stage and on covers launches them.
- **Game page logos**: they sit above the art's fade, no longer darkened; the centred logo is a little bigger.
- **Game page play bar**: it sits below the art, clear of the logo, and the art fades into the page without a line or a band of the last game's colours.
- **Move and size the logo**: its Done button is no longer dimmed.

**Performance**
- **Game pages**: the logo's place is worked out only when it changes, and the art no longer scrolls on a 3D layer of its own.

</details>

<a name="v1-6-4"></a>

<details>
<summary><b>1.6.4</b> · Nov 28, 2026 · Fixes for what you reported in the Discord thread, and three things you asked for: Join game back in a friend's menu, your Steam Wallet under your avatar, and What's New as a Home panel. Typing in library search and opening menus get lighter too.</summary>
<br>

**New**
- **Join game**: a friend's right-click menu shows their game again (Join or Launch, Watch, its pages and your game's invites); Theme settings › Friends › Game actions hides them.
- **Wallet on the rail**: Theme settings › Navigation › Under avatar shows your name, your Steam Wallet balance, or both; the balance stays blurred until you point at it.
- **What's New on Home**: a Home stage panel of your games' news, added from the Home switch's right-click menu.

**Fixes**
- **Toasts**: a friend's game in a toast shows their game's art, not the one you're playing.
- **Store game pages**: the release date is a chip of its own under the title, easy to find.
- **Store menus**: no more dimmed page or flicker while a menu opens and closes.
- **Home stage**: a non-Steam game shows the hours you played it.
- **Rail buttons**: the Games chip shows the gamepad the rail uses.

**Performance**
- **Library search**: what you type reaches Steam after the letter shows, a burst as one search: no stalls while typing.
- **Menus and the Friends dock**: no forced layouts when a rail menu opens or the window is restored; the Store's back-to-top button reads the scroll once.

</details>

<a name="v1-6-3"></a>

<details>
<summary><b>1.6.3</b> · Nov 28, 2026 · Collection pages grow into a place of their own: a header that previews the game you point at, and Wide and List views beside the grid. Home scrolls and hovers lighter, the Store's pages restyle faster, and every window gets overlay scrollbars.</summary>
<br>

**Collection pages**
- **Header**: pointing at a cover shows that game in the header (its art, last played, achievements, friends); a new Collections tab in Theme settings sets whether the header scrolls away, folds to a band or stays, and its art.
- **Wide view**: each game's wide header art, sharp at high DPI.
- **List view**: a table with a column for every sort order; click a heading to sort, right-click a row for the game's menu, Play and Install in the theme's look. Big collections build and scroll smoothly.
- **Dynamic collections**: the filter editor looks like Library Filters, across the page; the sort picker stays in the header while it's open.
- **Ready to play**: when the Library shows only ready-to-play games, a button beside the sort picker (on Home shelves too) turns it off.

**Library**
- **Hover cards**: a card stays on its own game's cover when you move quickly; a download shows as a line under the name.
- **Cover chips**: one progress mark for the game downloading, queued games only on hover; the release chip lines up with the sort tag.
- **Covers**: the next rows load ahead of Steam's grids, so scrolled-to covers show at once.

**Performance**
- **Home**: no window-wide restyles while hovering covers, and no layout reads while scrolling (forced layouts ~25 to ~2 ms/s).
- **Store**: the front page's style passes cost about a third of before.
- **Main window**: cheaper style passes and menu checks on a big Home.

**Everywhere**
- **Scrollbars**: overlay thumbs in every window, shown while a box scrolls; no more gutters.

**Fixes**
- **Startup**: "Connecting…" no longer stays over the account chooser; four or more accounts fit on one row.

**Under the hood**
- Theme settings' picture drawings and the collection pages' parts in files of their own; the profiler's CSS probe finishes again and covers web pages.

</details>

<a name="v1-6-2"></a>

<details>
<summary><b>1.6.2</b> · Nov 27, 2026 · Fixes for the five bugs you reported this week, an in-game overlay whose buttons all answer the mouse, and a calmer Library Home: even spacing, sort labels written from the game, and counts that read the same everywhere.</summary>
<br>

**Overlay**
- **Clicks**: Back to game, Exit game and the foot of the column answer the mouse again; Steam's empty toolbar area no longer lies over them.
- **Game Recording**: the timeline sits beside the theme's column instead of over it, and no longer fills the middle of the overlay with a grey box.
- **Settings**: Steam's settings window keeps its size instead of growing while open.
- **Back to game**: shows the overlay shortcut you set in Steam, not always Shift+Tab.
- **Exit game?**: no black corners around the dialog.

**Library Home**
- **Spacing**: even sides and even room above every shelf; Add shelf moves beside Arrange shelves in What's New's header.
- **Sort labels**: a sorted shelf's label is a corner chip written from the game ("493 h", "Not played", a review's score).
- **Collections**: a tile's count is a chip and names take two lines; a one-game collection shows its cover larger.
- **Counts**: one format everywhere, "3,760 of 3,973" when filtered.
- **Hover cards**: no zero play time ("Not played yet"), names on two lines over a deeper fade.
- **Sort picker**: only the chosen row is marked; picking no longer pops a cover's card.
- **Shelves**: Recent Games and Play Next keep their gaps after the Home stage.

**Fixes**
- **Store search**: hidden, ignored and wishlisted games stay hidden when you filter them out (#15).
- **Store trailers**: the quality list opens upward, all its choices in view (#16).
- **Profiles**: a long Steam ID or profile link stays in the card, cut with an ellipsis (#17).
- **Downloads**: the button reads "Downloading 1 of 2 · 21%", not "1 of 221%" (#18).
- **Friend Activity**: a daily summary's picture no longer covers the friend's name, and its chip sits at the line's end (#19).

</details>

<a name="v1-6-1"></a>

<details>
<summary><b>1.6.1</b> · Nov 27, 2026 · Steam's Taskbar Preferences now shows the tray menu its switches build, and the tray follows them. Text on a hovered or selected row is easier to read everywhere, and the dock's right-click opens Steam's full friend menu.</summary>
<br>

**Settings**
- **Taskbar Preferences**: beside the switches, the tray menu they build; hovering a switch lights what it changes.

**Tray**
- **Statuses**: the header offers only the statuses Steam made rows for, Offline too; pages and modes share one set of tiles.
- **Downloads**: the download line opens Downloads.

**Friends**
- **Dock**: right-clicking a friend opens Steam's full friend menu (Voice, Favorite, Manage, Trading) in the theme's look.

**Readability**
- **Hover and selected rows**: faint text, labels and offline names switch to the muted tone, so they pass contrast in every colour preset, in the client and on web pages.
- **Offline**: the offline colour passes contrast on raised surfaces too.

**Fixes**
- **Millennium Settings**: the Extend label stays with Brew Hub's page or in another language.
- **Brew Hub**: its settings page works from the keyboard, and Copy ticks once it copies.
- **Store**: a bundle slide in the hero no longer shows one of its games' art; the Discovery Queue banner's arrow follows the colour preset.
- **Toasts**: on Linux, in-game toasts no longer fall back to compact after a wait.

**Under the hood**
- Motion uses the theme's easing tokens everywhere; files near 40 KB are split by section; timers and observers that could run after a feature stopped are cancelled.
- Dev tools: the dialog launcher, element picker, profiler, dev reload and toast preview each do more.

</details>

<a name="v1-6-0"></a>

<details>
<summary><b>1.6.0</b> · Nov 26, 2026 · A release for speed and care. The theme stops making Steam lay pages out again while it is still building them, so game pages, Downloads, Settings and the Store do a fraction of the work they did. About a thousand style rules are written so Chromium can look them up instead of testing every element. The code underneath is easier to keep right, and Theme settings can now pick the Home stage's collection.</summary>
<br>

**Faster** (the theme's own work, measured with its profiler, 1.5.7 → 1.6.0)
- **Store**: the front page 49 → 4 ms, a sale page 72 → 10 ms, a game's page 38 → 14 ms.
- **Game page**: 24 → 16 ms to open, with almost no forced layout (9 → 1 ms).
- **Library**: dragging a game into a collection 80 → 43 ms; four returns to Home 34 → 28 ms.
- **Downloads**: 28 → 15 ms during a download, the speed graph redrawn only for a new sample; opening the page 10 → 8 ms.
- **Settings**: six Steam Settings pages 6.4 → 3.6 ms.
- **Styles**: selectors keyed by `:is()` written out across the client and web pages, nearly halving the cost of the theme's rules in each style pass.

**Home**
- **Featured games**: choosing Collection in Theme settings shows a Collection row to pick it, in the same searchable list as Home's shelves. The Games row has the stage's icon.

**Fixes**
- **What's New**: 6 cards across keeps three-line summaries on a wide window.
- **Scroll to top**: on a Store or Community page that opens already scrolled, the button shows at once.
- **Community**: avatar rings in a profile's small header use the theme's online and in-game colours.
- **Support**: the error strip follows the colour preset.
- **Store**: 1.5.0's cached game details are cleared from storage.
- **Overlay notes**: links in notes open only web addresses.
- **Live views** (downloads, the overlay, news): a refresh asked for right away is no longer put off until the next tick.

**Under the hood**
- Reads of size and position wait for layout or come from resize observers; the profiler times web pages too, arming a site and loading first on its next visit.
- Duplicate animations share one set of keyframes; long procedures are split by what they do; every empty `catch` says why.
- The class map is rebuilt from the installed client; the settings list lives in its own file; the dev reload loads on first use.
- `dev/css-check.py` finds `:is()` keys Chromium can't index and writes them out (`--fix-is`); `dev/audit.py` flags timers, observers and catches without a reason.

</details>

<br>

<a name="v1-5-7"></a>

<details>
<summary><b>1.5.7</b> · Nov 26, 2026 · Library covers say at a glance what's ready to play, Home's shelves and What's New are easier to arrange and read, Brew Hub 1.2 looks native again, Millennium Settings can open as a window, an overlay or a page, and a Store game page keeps its long extras out of the way.</summary>
<br>

**Library**
- **Covers**: one chip in each cover's corner says ready, not installed or updating, with a progress ring; click it to play or install. Coming soon, pre-load and new to library get a chip of their own.
- **Covers**: Library settings for the chips, friends playing, the Steam Deck badge (on hover or always) and dimming uninstalled games.
- **Home shelves**: Arrange shelves from a button, each shelf drawn beside its card, ↑/↓ to move it. A shelf's name opens a searchable picker with Remove shelf, and expanding a shelf slides the ones below smoothly.
- **Home shelves**: resting on a cover opens its card sideways, the covers beside it making room. Sort by is one button naming the order.
- **What's New**: cards end level and fill the row, their summary rising over the art on hover, with settings for pictures, the summary and how many cards fit across. Its settings show a preview of what "Only show product updates" keeps.

**Store**
- **Game page**: Early Access, the developers' AI and mature content notes are chips in the hero, each opening its text in a dialog; the bug-report banner's discussions link moves into the Early Access one.
- **Game page**: review quotes and developers' promo sections wait behind one Read more.
- **Game page**: a game not out yet shows its release date as a row in Buy.

**Millennium**
- **Settings open in**: a new Millennium tab in the theme's settings. Window keeps Millennium Settings in a window of its own; Overlay opens it as a dialog over the client (Esc or a click outside closes it); Page shows it inside the main window, as Millennium does.

**Plugins**
- **Brew Hub 1.2**: its new Unofficial tab (plugins from GitHub) in the theme's look: the add field where search sits, cards with their versions and release state, GitHub and Link buttons, and Remove from list.
- **Brew Hub**: Details leaves no gaps for a missing picture, description or latest change; README sections and tables, and the plugin's own settings page (its narrow layout, "copied" note and copy box), match the theme.

**Fixes**
- **Brew Hub 1.2**: no longer makes the client redraw every couple of seconds, and Millennium Settings keeps its pages with it installed.
- **Settings**: the current page's accent bar shows again in Steam Settings, Game Properties and Millennium Settings; the theme's settings window marks its current tab the same way.
- **Store hero**: a sale's slide no longer repeats its art in a small card over the art's own title or offers a wishlist heart; its bar names the sale over its tagline, beside View in store.
- **Store game page**: the summary strip ends level with the trailers instead of stretching far below them.
- **Friends dock**: over a Store or Community page, its menus open whole and no longer close at once under a friend's card.
- **Game page**: opens and scrolls more smoothly, with no long pause while the logo is measured.
- **Theme settings**: settings that don't apply are hidden until they do; opening Theme settings again brings its window to the front.

</details>

<br>

<a name="v1-5-6"></a>

<details>
<summary><b>1.5.6</b> · Nov 26, 2026 · Offline friends now really shows them in the dock, open or folded.</summary>
<br>

**Fixes**
- **Offline friends**: Shown lists offline friends in the dock (Steam's Offline section and your categories) and in the folded dock, behind a "+N"; Hidden keeps the dock as before. The Friends window lists everyone.
- **Friends list**: a folded Offline header no longer shows a "Sorting alphabetically" tip for a hidden button, and fills its row.
- **Rail**: a menu opened on hover no longer shows its button's tip over it.
- **Theme settings**: Logo place and the offline settings have their own icons.

</details>

<br>

<a name="v1-5-5"></a>

<details>
<summary><b>1.5.5</b> · Nov 26, 2026 · Fixes from your reports, a setting for where a game's logo sits, and two for offline friends.</summary>
<br>

**Library**
- **Logo place**: a new setting (Library › Game page). Centred keeps the logo above the play bar; Steam's leaves it where Steam puts it, and Move and size the logo works (#14).

**Friends**
- **Offline friends**: the dock's Offline section folded, open, or hidden (#14).
- **Offline group members**: a group chat's members list with or without them (#14).

**Fixes**
- **Game page**: on Linux, the Steam Play compatibility line shows under the Description instead of behind the art (#10).
- **Library**: on Linux and macOS, the filter buttons' icons match what each does (#12).
- **Store**: a game's languages no longer stack one letter per line on narrow pages; the column headers show as icons there (#13).
- **Discussions**: the search field no longer covers Start a New Discussion (#14).
- **Friends dock**: View profile opens the profile (#14).
- **Toasts**: the stage works on Linux.

</details>

<br>

<a name="v1-5-4"></a>

<details>
<summary><b>1.5.4</b> · Nov 26, 2026 · Millennium's settings switch pages and keep the theme's look on Millennium 3.7 (beta).</summary>
<br>

**Fixes**
- **Millennium settings**: on Millennium 3.7, clicking a page no longer leaves you on General.
- **Millennium settings**: every page keeps the theme's design on Millennium 3.7; the Themes page no longer shows Millennium's plain card.

</details>

<br>

<a name="v1-5-3"></a>

<details>
<summary><b>1.5.3</b> · Nov 26, 2026 · The store's front page hero shows only art Steam provides, so no more blank tiles, and a promotion like the Steam Awards shows as its own art with one button.</summary>
<br>

**Fixes**
- **Store hero**: a promotion (the Steam Awards) no longer shows an empty white box where the logo goes (#11); art comes only from what Steam lists for each game, never guessed file names.
- **Store hero**: the large title shows at its full size when a game has no logo.

**Store**
- **Store hero**: a promotion shows its art and "View in store" alone, the button in the same place as on every other slide; tab names and the slide count read on pale art.

</details>

<br>

<a name="v1-5-2"></a>

<details>
<summary><b>1.5.2</b> · Nov 26, 2026 · Toasts in a game show on the stage every time, in fullscreen too, instead of only sometimes.</summary>
<br>

**Fixes**
- **Toasts in game**: the stage now lands in its place in a game's overlay every time; before, the overlay could keep the window in Steam's corner, and the toast never showed.
- **Toasts in game**: a toast that still can't take the stage shows as a compact card for Steam's full time, instead of closing unseen.

</details>

<br>

<a name="v1-5-1"></a>

<details>
<summary><b>1.5.1</b> · Nov 25, 2026 · Menus in their own window lose their black edges on Linux, and Corners gains a Square choice.</summary>
<br>

**Fixes**
- **Menu windows**: Solid, the default on Linux, now applies without being chosen; the Steam menu keeps no strip on its left, and a menu's window is filled behind it, so nothing past its corners shows black. Buttons and cards in menus keep the Corners setting's radius (#6).

**Settings**
- **Corners**: a Square choice; the choices now run from Square to Round.
- **Appearance**: Fine-tune grouped: font, corners, contrast and animations, then glass and game art, then menus.

</details>

<br>

<a name="v1-5-0"></a>

<details>
<summary><b>1.5.0</b> · Nov 25, 2026 · Every page of Steam's Settings has its own design: a card on top that shows what the page's settings do, drawn from Steam's own rows. Steam can start on a Store or Community page with the theme's Library beside it, the Friends window keeps its screen, and the whole theme went through a quality pass.</summary>
<br>

**Settings**
- **A card for every page**: Account, Friends & Chat, Family, Security, Notifications, Interface, Store, Library, Downloads, Storage, Cloud, In Game, Accessibility, Controller, Game Recording, Voice, Remote Play, Broadcast and Music each open with a card that shows the page's effect instead of repeating its rows: a preview, your games, a wireframe or a picture.
- **In Game**: the performance monitor and a toast drawn where they'll show, following the page's switches.
- **Accessibility**: a slice of the Library at your UI scale, with high contrast and reduced motion.
- **Controller**: Steam's own drawings of its hardware, lit for the kinds connected; a controller's Details shows its face buttons as games will (layout, Nintendo swap, universal glyphs, rumble); Advanced Settings maps which controller families go through Steam Input; Add a new controller shows the cable and the Puck's note.
- **Security**: Steam Guard's state as a phone with its code; Deauthorize marked as the dangerous one in any language.
- **Interface**: the start page and the beta badge read in any language.
- **Steam's Home**: with Home set to Steam's, the Home tab shows its own settings instead of the stage's: hide What's New or the Add shelf row.
- **One copy button**: Settings, Game Properties, group chat invites and System Information share one, ticked once copied.

**Client**
- **Start on a page**: with Start Up Location on the Store or Community, the Library loads once under the splash so the theme's game list is there beside the page, and the splash draws the page you start on.
- **Splash with Steam's Home**: Steam's Home drawn as the wireframe (What's New, a shelf, Add shelf) with the greeting and no game's art, in the startup window's background too (Splash art applies with the theme's Home). With no art, the words sit in the box's outline alone.
- **Toasts**: one card for every kind, with the Compact sample in Settings › Notifications in each kind's colour.
- **Menus over the Store and Community**: they open reliably, after Reload UI too.

**Fixes**
- **Friends window**: it reopens where you left it, on either screen, including a second screen with another scale (#4); after Reload UI it no longer reopens by itself.
- **Store**: the front page's event dots follow Steam's renamed class.
- **Announcements**: a post is dated by when it came out, not by its event's date, so a post about an event months ahead (Next Fest) no longer sits on top as new.
- **Game page**: clickable stats no longer show Steam's hover tile.
- **Wishlist**: a review summary the theme can't read is no longer shown as positive.
- **Focus rings**: back on the Store's front page tiles, navigation buttons, Next Fest and Replay.
- **Library Manager**: its reload asks first during a voice call, as the theme's Reload UI does.

**Under the hood**
- A release audit of every file changed since 1.4.0: dead code and CSS removed, raw colours, spacing, durations and blurs moved onto tokens, the web pages' controls onto the shared button, field, chip and card tokens, and stale comments rewritten.
- Fewer layout reads: the legal pages, purchase history, the Store's account and game pages and Community discussions no longer read layout on every scroll or change.
- Features clean up only their own marks when they unload: a JS reload (a theming aid) keeps the rail's buttons.

</details>

<br>

<a name="v1-4-5"></a>

<details>
<summary><b>1.4.5</b> · Nov 24, 2026 · The Friends window opens where you left it every time, a second screen included.</summary>
<br>

**Fixes**
- **Friends window**: the theme keeps its place and screen and opens it there every time, from the dock's Open chat window too; if that screen is gone, it opens where Steam puts it (#4).

</details>

<br>

<a name="v1-4-4"></a>

<details>
<summary><b>1.4.4</b> · Nov 24, 2026 · A Friends window left open when Steam closes comes back at startup, where you left it.</summary>
<br>

**Fixes**
- **Friends window**: left open when Steam closes, it reopens at startup in its last place, a second screen included, as in plain Steam (#4).

</details>

<br>

<a name="v1-4-3"></a>

<details>
<summary><b>1.4.3</b> · Nov 24, 2026 · The overlay's Exit game? shows in full, positive review scores keep their colour under any preset, and button and chip labels sit centred.</summary>
<br>

**Fixes**
- **Overlay**: Exit game? opens in a window sized to Steam's smaller dialog and was cut off, buttons included; its window now fits the dialog.
- **Store**: positive review scores no longer follow the colour preset (mixed and negative never did).
- **Store game page**: the Buy row's labels are centred, View Your Queue included.
- **Game page**: the feature chips' labels (Single-Player, Achievements…) are centred.

**Under the hood**
- The element picker (a theming aid) captures again.

</details>

<br>

<a name="v1-4-2"></a>

<details>
<summary><b>1.4.2</b> · Nov 24, 2026 · Home gets its own settings tab and a switch in the title bar, menus stop showing black on Linux, and the splash and startup screens show the right game and account.</summary>
<br>

**Settings**
- **Home tab**: the Home stage's games, details, picker, auto-switch and background, and Steam's own Home as a choice, all in the settings window (the stage's menu edits the same).
- **Home switch**: a button beside Friends & Chat turns the theme's Home on or off; a right click opens the stage's menu.
- **Menu windows**: Solid drops the shadow and rounded corners around menus in their own window; on by default on Linux, where they showed black (#6).
- **Menu hints** and **Keyboard shortcuts**: each can be turned off. The Downloads card opens on hover with Menus open on hover.
- The settings window also opens from the Steam menu and Millennium's Library Manager.

**Fixes**
- The startup bar shows your account while Steam signs in.
- The splash shows the game Home's stage opens on, so its art moves into the stage for every Games choice.

**Under the hood**
- Files past 40 KB are split into parts beside them.

</details>

<br>

<a name="v1-4-1"></a>

<details>
<summary><b>1.4.1</b> · Nov 24, 2026 · A corner for the Stage toast, page-first rail clicks, and the Store, Community and Help drawing the theme's own icons.</summary>
<br>

**Settings**
- **Stage position**: a new Corner choice puts the Stage toast at the bottom right, where Steam shows its own.
- **Click opens**: now starts at Page; a right-click still opens the menu.
- Toasts, the overlay and startup read their settings directly, without a style read each time.

**Look**
- Store, Community and Help icons use the theme's duotone set, following the text colour and the colour presets.
- System Information and the System Report show the theme's hardware icons.

**Under the hood**
- Shared helpers replace copies across the client; Home's panels no longer measure on every update.
- A toast preview for development (`dev/`), and the README shows the web pages.

</details>

<a name="v1-4-0"></a>

<details>
<summary><b>1.4.0</b> · Nov 24, 2026 · The theme's settings move out of Millennium into a window of their own, with colour presets, new options for every area, and a pass over the whole theme for leaks, speed and consistency.</summary>
<br>

**Settings**
- **Theme settings**: a window of its own, from the rail's Settings menu or <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>`</kbd>, with a search and a tab per area. Changes apply at once, everywhere.
- **Moved from Millennium**: the options under Millennium → Themes → Steam Enhanced are gone; your choices there carry over on the first start.
- **Colours**: thirteen presets, or Custom to set each colour yourself, with a contrast mark on each.
- **New options**: high contrast, game art in dialogs, the rail's buttons, labels and hover menus, when the splash shows and its art, a still startup background, game page sections, rarity tiers, game icons, how the Friends dock starts and where chats open, friend cards and profile backgrounds, the toasts' place, time, queue and achievement art, the overlay's first view, panels, views, clock and play time, which sites are themed and page width.

**Fixes and polish**
- The overlay no longer opens blank when its last view was switched off.
- Achievements on a game page no longer leave observers behind.
- Friends' header art and avatars load for newer games, and Steam's "?" picture no longer shows as an avatar on Home.
- Rebuilt dialogs (About Steam, Add a Non-Steam Game, EULA, install, uninstall, System Information) show from their first frame.
- Search fields on Community guides and discussions are the theme's own, with a focus ring; the new-topic form shows focus too.
- Store account, wallet, phone, purchase history and licenses pages, sale trailers and Community buttons use the shared buttons, cards and menus.
- 32 px hit targets on the library's page arrows, Home's buttons, call tools and Store account pages.

**Under the hood**
- Theme updates no longer read layout while Steam changes the page: Home's stage, notifications, the friends list, the emoticon picker, Steam Settings, dialogs and SteamGridDB measure only when something resizes.
- Teardown cleans up everything it adds, for live reloads.
- Colours, corners, timing and stacking follow the theme's tokens throughout; dead rules and stale notes removed.

</details>

<a name="v1-3-6"></a>

<details>
<summary><b>1.3.6</b> · Nov 23, 2026 · Friend chats as bubbles with a call bar, group chats in the dock, Group Settings and a dozen dialogs rebuilt, and a new startup.</summary>
<br>

**Friends**
- **Chats**: one-to-one chats as bubbles, with a rail of your open chats and a call bar for voice.
- **Friends dock**: group chats with a call bar and menus for their channels and members. The chat header's buttons share one line.
- **Menus**: the voice channel, message and member menus match the rest.
- **Group Settings**: led by the chat, its pages as tabs, every page in the theme's cards, rows and switches. Invite links show their time left and copy in one click.
- **Notifications** for a group chat: the levels as clear choices, each saying what it does.

**Dialogs**
- Rebuilt: a friend's Nickname and Notifications, Report content, Steam's friend picker (now a checklist), CD Keys and the Hardware Survey.
- Delete and revoke confirms are a compact card with a red action.

**Client**
- **Startup**: a new mark, a two-step bar, the Library drawn in as a wireframe, and a welcome back into the Library. Failed sign-ins and Steam Guard restyled.
- Store and Community pages and Steam links open after a game has run.
- Reload UI asks first during a voice call.

**Fixes and polish**
- Menus over a Store page stay on top of it.
- Startup no longer stalls after a reload during a voice call.
- The game page's Status stat lines up, and Play shows when it's busy.
- One look for initials tiles and eyebrows; missing focus and fallback states added.
- The link icon is duotone like the rest.

**Under the hood**
- Header, splash and web images recorded by one script (`dev/brand-art.js`).
- A startup preview and a dialog launcher for development (`dev/`).
- Duplicated helpers and styles folded into their shared versions.

</details>

<a name="v1-3-5"></a>

<details>
<summary><b>1.3.5</b> · Nov 22, 2026 · Friends menus and the tray menu in the theme's style, Game Properties redesigned, new keyboard shortcuts, and a faster client.</summary>
<br>

**Library**
- **Game Properties**: a redesign. Every setting row has the same layout and an icon of its own, and the game's hero art runs across the top of the window.
- **Right-click menus**: Home's and the game page's small menus and the text menu now match the game menu. The game menu also handles non-Steam games.
- **Dialogs**: Mark as Private and Exit Game rebuilt like the other dialogs, with the game's art, its name and a clear red action.

**Friends**
- **Friends dock**: the folded rail is in labelled sections (Chats, Favorites, Playing, Online, Groups), each person shown once. The rest go in a searchable flyout.
- **Menus**: the friend menu and the friends list's game, category and group chat menus all use the library menus' style.

**Client**
- **Tray menu**: you and your status first, then the download in progress, your recent games, Steam's pages as icon tiles, and Exit Steam in red.
- **Shortcuts**: <kbd>Ctrl</kbd>+<kbd>`</kbd> opens Steam Settings, <kbd>Ctrl</kbd>+<kbd>1</kbd> Millennium, <kbd>Ctrl</kbd>+<kbd>R</kbd> reloads the UI and <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> restarts Steam. The Settings and Steam menus show them on their rows.
- **Account menu**: each row says what it does.
- **Notifications**: tidier times, sale art and avatars.

**Plugins**
- **Brew Hub 1.1.0** support.

**Fixes and polish**
- Restart Steam works from every window.
- A game's Play row keeps its green when the menu has no bar.
- The friends dock keeps its list when the game list scrolls.
- Popups over Store pages get the theme's look.
- Exit Game and Delete Collection share one red button. A group's initials match in the dock and in its menu.
- 32 px hit targets and readable highlighted rows throughout.

**Under the hood**
- Each window loads the theme's stylesheets through a single import, so a full style pass is faster (about 58 ms down to 43 ms on Home).
- The theme's update passes no longer force layouts.
- A performance profiler for client windows (`dev/perf.js`, <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>).
- One segmented control, danger button, card and chip everywhere. Shared helpers for library art, relative times and initials.

</details>

<a name="v1-3-0"></a>

<details>
<summary><b>1.3.0</b> · Nov 21, 2026 · A theme-drawn Library Home, rebuilt library menus and collection dialogs, and a release-wide pass on contrast, focus and motion.</summary>
<br>

**Library**
- **Library Home**: a cinematic stage for your recent games, favourites, a collection or your newest additions, over a board of panels: Favorites, Collections, Recently added and Friend activity. It fits the window, never scrolls, and you set all of it up from its own menus.
- **Right-click menus**: a game's menu has no submenus: Play, Favorite, Files, Hide and Uninstall sit in a bar over the rows, and Collections opens the theme's picker. Collection menus match.
- **New Collection** and **Delete Collection** dialogs rebuilt.
- **Library Filters**: one row of chips per section and a Clear button, over Store pages too.
- **Columns**: the game list and Friends dock scale with the window, fold away on small windows, and keep an adjusted width as a share of the window.

**Client**
- **Announcements** on the rail, with a news feed and right-click shortcuts.
- **Steam menus** keep their shadow, stay open when a Store page takes the focus back, and keep the windows they open in front.
- **Friends & Chat**: a click opens the menu, a right-click shows or folds the dock.
- **Game page**: a red Stop state for the play button.

**Store**
- **Store front**: event takeover art and a full-width take-under banner.
- **Steam Charts**: whole rows clickable again after Steam changed its markup.

**Plugins**
- **Brew Hub** support.

**Fixes and polish**
- Count badges, play buttons and faint labels now meet WCAG AA contrast.
- Every control the theme builds shows keyboard focus and has a 32 px target.
- Reduced motion also covers the library menus, the overlay's views and the snooze glow.
- The Game Properties settings icon is back, Brew Hub's Refresh hides when it should, and New Collection keeps the type you picked.
- Listeners, videos and background checks are released when they're done, and pause while Steam is hidden.

**Under the hood**
- The settings menu and the picker live in one shared place, and every image works through one fallback chain.
- New release checks: an audit of the whole theme and a design check of its rules.

</details>

<a name="v1-2-1"></a>

<details>
<summary><b>1.2.1</b> · Nov 20, 2026 · Two fixes on top of 1.2.0.</summary>
<br>

**Fixes**

- **Menus with reduced motion**: with Steam's Reduce Motion or the theme's Animations: Reduced on, the theme's menus (the rail's page menus, Announcements, Downloads, Settings) opened in the wrong place, and over a Store or Community page some didn't show at all. They now open where they belong.
- **Library Manager settings**: the segmented controls and switches (Animations, Corners, Glass effects...) snapped back to their old value after a click. They now keep the value you pick.

</details>

<a name="v1-2-0"></a>

<details>
<summary><b>1.2.0</b> · Nov 18, 2026 · Appearance settings, a redesigned Store and Community, and one look for every icon, menu and search box.</summary>
<br>

**Settings**
- **Appearance tab**: Font (SN Pro by default, Xmind or Steam's Motiva Sans), Animations, Glass effects and Corners.
- **Library Home stage**: cycling speed, tray, height, strip and details, each a setting.
- **Adjustable widths**: drag the game list or the Friends dock to the width you want.
- **Web pages**: keep the theme on the Store and Community, or switch back to Steam's own.

**Client**
- **Navigation rail**: Store, Library, Community and Profile open menus of their pages, with the one you're on lit.
- **Downloads card** from the rail, a redesigned **account menu** and **Steam menu**, and tips on every title-bar button.
- **Title-bar search** with the game-type picker, and one search field across the client.
- **Millennium settings** and the **Library Manager** redesigned.
- **Game page**: status as a stat, clickable stats and achievement tips across the whole tile.
- **Icons**: duotone, in the text colour everywhere.

**Store**
- **Wishlist** around an options column, with a grid view.
- **Search**, **Cart**, **Age check** and **Checkout** redesigned.

**Community**
- **Reviews**, **guides**, comment threads and the hub header redesigned; hub Group Chat opens in the Friends dock.
- **Formatted text** (quotes, code, tables, spoilers) in one look on guides, posts, comments, reviews and profiles.
- **One search field** and **one breadcrumb trail** across the Store, Community and Support.

**Under the hood**
- Type and spacing on token scales, a split core, and large files split into parts.

</details>

<a name="v1-1-0"></a>

<details>
<summary><b>1.1.0</b> · Nov 15, 2026 · Theme settings inside Millennium, six plugins themed to match, and one loading spinner everywhere.</summary>
<br>

**Settings**
- **Theme settings in Millennium**: Startup, Library, Overlay and Toasts tabs, no files to edit.
- **Accent colour**: pick it in Millennium's colour picker and the whole theme follows.
- **Loading spinner**: one spinner across the client and the web, in five styles (Refined by default). The splash screen follows your choice.

**Plugin support**, each themed to match when installed
- **[[Extendium](https://github.com/BossSloth/Extendium)](https://github.com/BossSloth/Extendium)**: Chrome extensions inside Steam's browser.
- **[[Size on Disk](https://github.com/k0d13/steam-size-on-disk)](https://github.com/k0d13/steam-size-on-disk)**: disk space per installed game.
- **[[Player Count](https://github.com/swindlesmccoop/playercount-badge)](https://github.com/swindlesmccoop/playercount-badge)**: live player counts, replacing the theme's own.
- **[[ProtonDB Library Badges](https://github.com/Yohlo/protondb-library-badges)](https://github.com/Yohlo/protondb-library-badges)**: compatibility tiers for Linux and Steam Deck.
- **[[Achievement Manager](https://github.com/madmaxgrey/AchievementManager)](https://github.com/madmaxgrey/AchievementManager)**: unlock and lock achievements.
- **[[SteamGridDB](https://github.com/DevsNate/SteamGridDB-Millennium)](https://github.com/DevsNate/SteamGridDB-Millennium)**: custom grids, heroes, logos and icons, with a redesigned window.

**Client**
- **Window cover and splash entrance** when Steam starts.
- **Menus**: submenus sized to the themed menu.
- **Overlay**: Settings fills its window, with a lighter modal veil.

**Community**
- **Market** and **Discussions home** redesigned, with smooth trailer playback.

**Under the hood**
- One shared token set for client and web, scoped client loading, and a full audit: dead code removed, performance and memory-leak fixes.

</details>

<a name="v1-0-0"></a>

<details>
<summary><b>1.0.0</b> · Nov 13, 2026 · The Steam you always wanted. The first public release of Steam Enhanced, a Millennium theme that imagines what the Steam desktop client should look like.</summary>
<br>

**Client**
- **Library Home**: a cinematic hero stage over your recent games, with a glass tray of news, favourites and collections.
- **Game pages**: two columns, HowLongToBeat bars and achievement rarity tiers. Finish a game and it turns gold: *Mastered*.
- **Collections**: one view for one or all collections, grid or list, with drag and drop.
- **Friends dock**: grouped by game, collapsible to a slim rail, with Steam chat beside it.
- **Downloads**: live network and disk speed on a running graph, with Up Next underneath.
- **In-game overlay**: playtime stats, a rail of views and a drawer for the open one.
- **Startup, toasts, notifications, settings and dialogs**, all redesigned.

**Store, Community & Support**
- A cinema store front, redesigned game pages, browse pages, account pages and legal documents.
- Profiles, Activity, Hubs, Discussions and Inventory on the Community.
- Every Steam Support page.

</details>
