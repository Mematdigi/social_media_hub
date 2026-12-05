# UI refresh + responsive pass (main_server_backup)

The yuvraj_social design system was merged into main_server_backup. All of main's features are kept: Credits, Admin, AI costs, AI media generator, thumbnails, media retention and AI-Agent video/credits.

## How the merge was done
The Oct 31 repomix snapshot in yuvraj_social was used as the common ancestor for a 3-way merge.
- Files that only yuvraj changed now use yuvraj's version.
- Files that both branches changed were merged automatically (git merge-file). The few conflicts (App.js, Sidebar.jsx) were resolved by hand.
- `AIAgent.jsx` (it has no common ancestor): yuvraj's UI was used, and main's video, credits, 402 handling and starter prompt were added back.
- `services/api.js` is main's version, unchanged.

## New / rewritten
- `components/layout/PageWrapper.jsx`: the app shell.
  - Phones (<768): top bar with a hamburger that opens a drawer, plus a bottom tab bar.
  - Tablets (768–1023): an icon rail that expands as an overlay.
  - Desktop (≥1024): a full sidebar that can collapse; the choice is remembered in localStorage.
  - Background scroll is locked while the drawer is open. Esc, the overlay or a route change closes it. Includes a skip link.
  - New `fill` prop for full-height pages.
- `components/layout/Sidebar.jsx`: presentational now. Keeps Credits & plans, the Admin link (admins only), the AI-credits card and the unread badge.
- `components/layout/MobileBottomNav.jsx` (new): Home, Posts, Create, AI Agent and Inbox, with an unread badge and safe-area padding.
- `components/layout/useShellData.js` (new): shared polling for unread count and credits, cached so the badges don't flicker. Also includes the `useViewport` hook.
- `assets/scss/_responsive.scss` (new):
  - Shell CSS variables, page gutters and `.sh-fill`.
  - Styles for the bottom nav and `.sh-sticky-bottom`.
  - `.sh-hscroll` and `.sh-table-scroll`.
  - Text-wrapping guards.
  - A 16px input font on phones so iOS doesn't zoom in.
  - Keeps popovers and the datepicker inside the viewport.
- From yuvraj (theme, components): `_theme.scss`, `PageHeader`, `RouteFallback`, `routes/lazyPages.js` (lazy routes; Credits and Admin were added), and the dashboard `AIAssistant`.

## Pages restyled for the main-only features
- Credits: PageHeader, card grids, and a test checkout that opens as a bottom sheet on phones. The history table scrolls inside its card.
- Admin and the AI costs tab: responsive stat grid, tabs that scroll sideways, tables that scroll inside their cards, stacked forms, and a cost modal that opens as a bottom sheet.
- AI media generator: opens as a bottom sheet on phones with full-width actions.
- Thumbnail picker, DeleteAccount and the "Generate with AI" button.
- AI Agent and Inbox now use `fill`, so only their inner panels scroll. The AI Agent chat history is a drawer below 1024px. The Inbox filters column appears only from 1280px; below that they open as a drawer or sheet.

## Verification done
- esbuild bundle of the whole app: 0 errors and 0 missing exports.
- Shell harness (real components, mocked APIs, Tailwind v4 approximation):
  - Dashboard shell, Accounts, Credits, AI Agent and Inbox at 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920 px.
  - No horizontal overflow and no JS errors.
  - The drawer opens, locks scrolling, and closes on navigation.

Not verified here: a real `craco build` (npm was offline in the build sandbox), and a visual pass of the other pages (Dashboard, Posts, Create/Edit, Scheduler, Analytics, Login/Register and the legal pages). Those pages use yuvraj's responsive markup. Run `yarn install && yarn build` and click through them once on a phone.

## Second-pass QA (all routes × 320/375/390/430/768/1024/1280/1440)
Every route was rendered, including the Posts feed, the Scheduler list view, the Inbox thread view and all 7 Admin tabs. Each render was checked automatically for:
- horizontal overflow,
- controls overlapping each other,
- clipped text,
- crashes.

Screenshots of every route were then reviewed by eye.

Fixes made:
- **Dashboard:** the floating "Ask AI" button sat behind the mobile tab bar. It now floats above it, and the page reserves space for it.
- **Phone layout:** pages were 64px taller than the screen because the tab-bar space was counted twice. That space now lives on `.sh-shell__col`.
- **Scheduler list:** between 768 and 1279px the table hid the Status and Actions columns. Those widths now use the card view in 2 columns; the table shows from 1280px.
- **Scheduler filter chips:** at 320px they bled 4px past the edge because of a hard-coded `-mx-4`. They now follow the page gutter variable.
- **Analytics:** stat values broke mid-number ("326.\n9K") at 320 and 1024px. Values no longer wrap, the 4-column grid starts at 1280px, labels wrap, and the icon is hidden below 400px.
- **Admin → Users & credits (also requests, Credits payments and requests):** the name/email column collapsed to about 1 character wide at 768px. It now has a minimum width, so the row wraps instead.
- **Admin → AI costs:**
  - two tables had no scroll container and pushed the page wider than the screen; they are now wrapped;
  - the "Add model" row overflowed at 320px.
- **PageHeader:** title and actions sit side by side only from 1024px, and subtitles wrap to 2 lines instead of being cut off. The Scheduler and Analytics action rows were aligned to match.
- **Posts status tabs:** they fit at 320px.
- **Chat composers:** long placeholders stay on one line with an ellipsis.
- **Dashboard stat labels:** they wrap to 2 lines instead of being truncated.
- **Skip link:** it now appears only on keyboard focus.

Result: 0 automated issues on any route at any width, 0 JS errors, and the esbuild bundle has 0 errors. The legal pages' SCSS was reviewed by reading it; it uses fluid widths.
