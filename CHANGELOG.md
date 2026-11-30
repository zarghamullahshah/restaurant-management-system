# Changelog

All notable changes to The Copper Kitchen are recorded here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions are dated while the project is pre-1.0.

## [Unreleased]

### Added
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
