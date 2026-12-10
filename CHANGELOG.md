# Changelog

All notable changes to The Copper Kitchen are recorded here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions are dated while the project is pre-1.0.

## [Unreleased]

- Login prints no PINs, Three.js is vendored, steppers are tappable
  (2026-12-09): the login card printed every demo PIN — they live
  in the README now, not on the screen. The landing loaded Three.js
  from unpkg while a feature card promised "No internet needed";
  three.module.js and RoomEnvironment.js are vendored under
  js/vendor/ and the importmap points at them, so the page loads
  with the network blocked. Menu quantity steppers grew from 26px
  to 36px tap targets, and the kitchen display finally has an h1.

### Fixed
- No more invented testimonials (2026-12-07): the landing carried three named "owners" with monogram avatars and a five-star "Trusted on real floors in Lahore, Karachi & Islamabad" line — none of it verifiable. The hero trust row is gone; the three quotes stay, now labelled as samples shipped with the demo. Every footer now carries the address (Main Boulevard, Gulberg, Lahore), a tel: link (0321-5550100) and the hours (daily 12:00–23:00), so the booking page's "call us" finally names a number. The biryani line stays: Chicken Biryani leads the seeded day's orders at 17 servings, so "the dashboard's most-ordered dish" is now a checkable fact, pinned by a test.
- Landing hero numbers are honest now (2026-12-07): the hero claimed Rs 18,450, 23 bills and 6 of 8 tables busy while a fresh browser's manager dashboard showed Rs 0, 0 bills and 0 of 8. The seed now closes a real day — 23 bills priced from the menu with the app's own 5% tax (Rs 27,126) — with open orders on six tables, and the hero reads the same state as the dashboard, so both agree on a fresh load. Tests 51/51.
- Guest Add buttons and active category chips now use copper-dark `#93531f` like every other primary button: white on copper `#b26a2b` was 4.2:1, below AA at their size. The header "Book a table" button was checked the same way — white on copper-dark is ~6:1 in both nav states (transparent over the hero, and the scrolled dark bar), since the button is an opaque pill; a contrast test now pins all three.
- Hero floating cards sit on a solid white background now, not a translucent one: the old `rgba(255,255,255,0.94)` + `backdrop-filter` treatment could wash out inside the 3D tilt, where the filter does not always paint — so the revenue, order and bill cards read as dark text on a light card in any browser.
- Cart bar no longer stays visible with stale totals after ordering: `.cart-bar`'s `display:flex` beat the UA stylesheet's `[hidden]` rule, so `hidden=true` never hid it. A global `[hidden] { display: none !important; }` rule now enforces hiding everywhere. The cart icon and a send icon were added to the bar and the "Send order" button.
- Returning visitors now see the new dish photos: the stored menu is backfilled with any photo a dish gained since their first visit, instead of keeping the old placeholder initials forever.
- Online orders are visible to the manager and kitchen the moment a guest places one: the dashboard has a new "Online orders" stat and a "New online orders" list (ref, guest, dishes, total, time, status), and the kitchen pass notes how many orders are waiting for the waiter to accept. Until then they made no bill and occupied no table, so the dashboard read all zeros.
- Waiter board status text no longer contradicts itself: an accepted order now reads "Sent to the kitchen — waiting to start" / "In the kitchen · preparing" / "Ready — waiting to be served" / "Served" by ticket stage, instead of "In the kitchen · new (merged into the table's order · bill closes at the table)".
- Hero floating cards: white-on-white text fixed — the cards now set a dark text colour instead of inheriting the hero's cream.
- Primary buttons: copper `#b26a2b` with white text was ~4.2:1, below AA; they now use copper-dark `#93531f` (~6:1) across the landing, guest and staff pages.
- Test fix: the `revenueByDay` fixture used 19:00Z, which is past midnight in PKT so the bill landed on the next local day — the fixture now uses 14:00Z (19:00 PKT, inside opening hours). Bills are attributed by local day, which is correct for the restaurant.

### Added
- Guest-side icons: the menu's Add buttons carry a plus icon, every category filter carries its own small icon (grid, cloche, pot, bowl, glass, ice cream), the "Send order" button uses a send icon, and each How-it-works step pairs its number with an icon (table, bill, tick) — all inline SVG in the staff-side style, no emoji, no icon font. The sticky cart bar's cart icon and the feature cards' icons were already in place and are now covered by tests, along with the hero-card and button contrast checks (9 new tests).
- Dish costing (`costing.html`): every dish priced from its recipe — ingredient quantities per serving at today's supplier costs — with cost, menu price, margin in rupees and percent, a watch list for dishes under 30% margin (Mutton Pulao earns 2% at current prices), and a recipe editor so the manager can rework a dish. New pure costing functions in the store (`dishCost`, `dishMargin`, `costingReport`, `thinMarginDishes`, `setRecipe`), covered by 7 new tests.
- Stock room (`stock.html`): 12 seeded ingredients with on-hand counts,
  reorder levels and supplier costs, a running-low list ordered by
  urgency, total stock value, manual shelf counts, and supplier purchase
  orders — place an order against a supplier, receive it and the shelves
  update (receiving twice is blocked). New pure stock functions in the
  store (`lowStockItems`, `stockValue`, `newPurchaseOrder`,
  `receivePurchaseOrder`, `setStockCount`), covered by 9 new tests.
- Staff rota (`shifts.html`): six named staff (waiters, chefs, cashier),
  assign/remove shifts per day with overlap checks, day totals, staff
  with no shift that day, and weekly hours per person (Monday–Sunday).
  The manager dashboard shows who is on shift today. New pure rota
  functions in the store (`shiftMinutes`, `hasShiftConflict`,
  `shiftsOn`, `staffWeekHours`), covered by 4 new tests.
- Reports page (`reports.html`): 14-day revenue chart, revenue by category,
  best sellers, average bill and best day, with a 14-day CSV download.
  New pure reporting functions in the store (`revenueByDay`,
  `revenueByCategory`, `averageOrderValue`), covered by 3 new tests.
- No-show marking on the bookings inbox: a confirmed or waiting booking
  whose guests never arrive can be marked no-show, with its own filter.
- A longer, more cinematic landing journey: a scroll-scrubbed manifesto
  statement, three dish spotlights, an illustrated service timeline
  whose line draws as you scroll, an FAQ accordion and a giant-type
  finale.
- Guest online ordering: cart and checkout on the menu page (dine-in or
  takeaway), a waiter-side online inbox, takeaway tickets on the kitchen
  display, sale recording on handover, and order tracking by phone.
- Staff login with three role workspaces — Manager, Chef (kitchen
  display) and Waiter (floor system) — linked by live kitchen tickets.
- Cinematic landing experience: loader intro, inertia smooth scrolling,
  masked-word headline reveals, scroll-driven horizontal gallery and a
  chapter rail.

### Changed
- Project reorganised into `css/`, `js/` and `docs/`; architecture
  documented in `docs/ARCHITECTURE.md`.

## [2026-11-25] — Initial release

### Added
- Immersive landing page with 3D hero, kitchen film band, real
  photography and a hand-drawn SVG logo.
- Guest system: live menu and table booking with reference lookup.
- Manager system: dashboard, tables & orders, bookings inbox, menu
  editor and sales history with CSV export.
- Shared data layer (`store`) with discount-before-tax billing;
  10 unit tests.
