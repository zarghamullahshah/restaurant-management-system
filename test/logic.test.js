const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { TAX_RATE, computeBill, orderSubtotal, lineTotal, popularItems, billsOn, formatRs,
  seedState, loadState, SEED_MENU, ticketFor, openTicket, setTicketStatus, clearTicket,
  newOrderRef, onlineOrderTotal, priceOrderLines, tableStatus,
  revenueByDay, revenueByCategory, averageOrderValue,
  shiftMinutes, hasShiftConflict, shiftsOn, weekStartStr, staffWeekHours,
  SEED_INGREDIENTS, SEED_SUPPLIERS, ingredientById, supplierById,
  lowStockItems, stockValue, newPurchaseOrderRef, purchaseOrderTotal,
  newPurchaseOrder, receivePurchaseOrder, setStockCount,
  SEED_RECIPES, recipeFor, dishCost, dishMargin, costingReport,
  thinMarginDishes, setRecipe } = require('../js/store.js');

test('lineTotal multiplies price by quantity', () => {
  assert.equal(lineTotal({ price: 350, qty: 3 }), 1050);
  assert.equal(lineTotal({ price: 120, qty: 1 }), 120);
});

test('orderSubtotal sums line totals', () => {
  assert.equal(orderSubtotal([{ price: 100, qty: 2 }, { price: 50, qty: 4 }]), 400);
  assert.equal(orderSubtotal([]), 0);
});

test('computeBill applies 5% tax with no discount', () => {
  const bill = computeBill([{ name: 'Biryani', price: 350, qty: 2 }], 0);
  assert.equal(bill.subtotal, 700);
  assert.equal(bill.discount, 0);
  assert.equal(bill.tax, 35);
  assert.equal(bill.total, 735);
  assert.equal(bill.itemCount, 2);
});

test('computeBill applies discount before tax', () => {
  const bill = computeBill([{ name: 'Karahi', price: 1000, qty: 1 }], 10);
  assert.equal(bill.subtotal, 1000);
  assert.equal(bill.discount, 100);
  assert.equal(bill.tax, 45); // 5% of 900
  assert.equal(bill.total, 945);
});

test('computeBill clamps discount to 0-100 and handles empty orders', () => {
  const over = computeBill([{ name: 'X', price: 200, qty: 1 }], 250);
  assert.equal(over.discountPct, 100);
  assert.equal(over.total, 0);
  const empty = computeBill([], 0);
  assert.deepEqual([empty.subtotal, empty.tax, empty.total, empty.itemCount], [0, 0, 0, 0]);
});

test('computeBill counts items across lines', () => {
  const bill = computeBill([{ price: 10, qty: 2 }, { price: 20, qty: 3 }], 0);
  assert.equal(bill.itemCount, 5);
});

test('tax rate is 5%', () => {
  assert.equal(TAX_RATE, 0.05);
});

test('popularItems ranks dishes by quantity ordered', () => {
  const bills = [
    { lines: [{ name: 'Biryani', qty: 2 }, { name: 'Naan', qty: 4 }] },
    { lines: [{ name: 'Biryani', qty: 1 }, { name: 'Kheer', qty: 1 }] },
  ];
  assert.deepEqual(popularItems(bills), [
    { name: 'Naan', qty: 4 },
    { name: 'Biryani', qty: 3 },
    { name: 'Kheer', qty: 1 },
  ]);
  assert.deepEqual(popularItems([]), []);
});

test('billsOn filters by calendar day', () => {
  const day = new Date(2026, 10, 25, 12, 0);
  const bills = [
    { closedAt: new Date(2026, 10, 25, 9, 15).toISOString() },
    { closedAt: new Date(2026, 10, 24, 21, 40).toISOString() },
    { closedAt: new Date(2026, 10, 25, 23, 59).toISOString() },
  ];
  assert.equal(billsOn(bills, day).length, 2);
});

test('formatRs formats with Rs prefix and thousands separators', () => {
  assert.equal(formatRs(735), 'Rs 735');
  assert.equal(formatRs(12500), 'Rs 12,500');
});

test('kitchen ticket opens as new and keeps its placedAt on reopen', () => {
  const s = seedState();
  assert.equal(ticketFor(s, 't1'), null);
  const t = openTicket(s, 't1', 'Ali Raza');
  assert.equal(t.status, 'new');
  assert.equal(t.byName, 'Ali Raza');
  assert.ok(t.placedAt);
  const again = openTicket(s, 't1', 'Someone Else');
  assert.equal(again.placedAt, t.placedAt);
  assert.equal(again.byName, 'Ali Raza');
});

test('kitchen ticket flows new -> preparing -> ready -> served, then reopens fresh', () => {
  const s = seedState();
  openTicket(s, 't2', 'Waiter');
  setTicketStatus(s, 't2', 'preparing');
  assert.equal(ticketFor(s, 't2').status, 'preparing');
  setTicketStatus(s, 't2', 'ready');
  setTicketStatus(s, 't2', 'served');
  const fresh = openTicket(s, 't2', 'Waiter');
  assert.equal(fresh.status, 'new');
});

test('clearTicket removes the ticket (bill closed / order cleared)', () => {
  const s = seedState();
  openTicket(s, 't3', 'Waiter');
  clearTicket(s, 't3');
  assert.equal(ticketFor(s, 't3'), null);
  clearTicket(s, 't3'); // clearing twice is a no-op, not an error
});

test('online order refs are ORD-#### and unique against existing orders', () => {
  const existing = [{ ref: 'ORD-1234' }];
  for (let i = 0; i < 40; i++) {
    const ref = newOrderRef(existing);
    assert.match(ref, /^ORD-\d{4}$/);
    assert.notEqual(ref, 'ORD-1234');
    existing.push({ ref });
  }
});

test('online order total prices lines from the live menu plus 5% tax', () => {
  const s = seedState();
  const biryani = s.menu.find((m) => m.name === 'Chicken Biryani (Single)');
  const order = { lines: [{ itemId: biryani.id, qty: 2 }] };
  // 2 x 350 = 700 subtotal, tax = 35, total 735
  assert.equal(onlineOrderTotal(s, order), 735);
  assert.equal(priceOrderLines(s, order.lines)[0].name, 'Chicken Biryani (Single)');
});

test('revenueByDay returns every day in the range, oldest first', () => {
  const bills = [
    { closedAt: '2026-11-26T12:00:00.000Z', total: 1000, lines: [] },
    { closedAt: '2026-11-26T14:00:00.000Z', total: 500, lines: [] },
    { closedAt: '2026-11-24T12:00:00.000Z', total: 700, lines: [] }
  ];
  const days = revenueByDay(bills, 3, '2026-11-26');
  assert.deepEqual(days.map((d) => d.date), ['2026-11-24', '2026-11-25', '2026-11-26']);
  assert.deepEqual(days.map((d) => d.total), [700, 0, 1500]);
  assert.deepEqual(days.map((d) => d.count), [1, 0, 2]);
});

test('revenueByCategory groups by menu category, removed dishes go to Other', () => {
  const menu = [
    { name: 'Chicken Biryani (Single)', category: 'Mains' },
    { name: 'Mint Margarita', category: 'Drinks' }
  ];
  const bills = [{
    total: 1000,
    lines: [
      { name: 'Chicken Biryani (Single)', price: 350, qty: 2 },
      { name: 'Mint Margarita', price: 250, qty: 1 },
      { name: 'Old Dish (gone)', price: 100, qty: 1 }
    ]
  }];
  const cats = revenueByCategory(bills, menu);
  assert.equal(cats[0].category, 'Mains');
  assert.equal(cats[0].total, 700);
  assert.equal(cats[0].qty, 2);
  assert.equal(cats.find((c) => c.category === 'Other').total, 100);
  assert.deepEqual(revenueByCategory([], menu), []);
});

test('averageOrderValue rounds and returns 0 with no bills', () => {
  assert.equal(averageOrderValue([{ total: 100 }, { total: 101 }]), 101); // 100.5 -> 101
  assert.equal(averageOrderValue([]), 0);
});

test('shiftMinutes counts the shift, and 0 when it ends before it starts', () => {
  assert.equal(shiftMinutes({ start: '10:00', end: '18:00' }), 480);
  assert.equal(shiftMinutes({ start: '12:30', end: '22:00' }), 570);
  assert.equal(shiftMinutes({ start: '18:00', end: '10:00' }), 0);
  assert.equal(shiftMinutes({ start: '10:00', end: '10:00' }), 0);
});

test('hasShiftConflict catches overlaps for the same person and day only', () => {
  const shifts = [{ staffId: 'st1', date: '2026-11-27', start: '10:00', end: '18:00' }];
  assert.equal(hasShiftConflict(shifts, 'st1', '2026-11-27', '12:00', '20:00'), true);
  assert.equal(hasShiftConflict(shifts, 'st1', '2026-11-27', '08:00', '10:00'), false); // back-to-back
  assert.equal(hasShiftConflict(shifts, 'st1', '2026-11-27', '18:00', '22:00'), false); // back-to-back
  assert.equal(hasShiftConflict(shifts, 'st2', '2026-11-27', '12:00', '20:00'), false); // other person
  assert.equal(hasShiftConflict(shifts, 'st1', '2026-11-28', '12:00', '20:00'), false); // other day
});

test('shiftsOn returns one day, earliest start first', () => {
  const shifts = [
    { staffId: 'st1', date: '2026-11-27', start: '12:00', end: '22:00' },
    { staffId: 'st2', date: '2026-11-27', start: '10:00', end: '18:00' },
    { staffId: 'st1', date: '2026-11-28', start: '10:00', end: '18:00' }
  ];
  const day = shiftsOn(shifts, '2026-11-27');
  assert.equal(day.length, 2);
  assert.equal(day[0].staffId, 'st2');
  assert.equal(day[1].staffId, 'st1');
});

test('staffWeekHours sums Monday to Sunday, weekStartStr finds the Monday', () => {
  assert.equal(weekStartStr('2026-11-27'), '2026-11-23'); // Friday -> Monday
  assert.equal(weekStartStr('2026-11-23'), '2026-11-23'); // Monday stays
  assert.equal(weekStartStr('2026-11-29'), '2026-11-23'); // Sunday still that week
  const shifts = [
    { staffId: 'st1', date: '2026-11-23', start: '10:00', end: '18:00' }, // 8 h
    { staffId: 'st1', date: '2026-11-25', start: '12:00', end: '22:00' }, // 10 h
    { staffId: 'st1', date: '2026-11-30', start: '10:00', end: '18:00' }, // next week, ignored
    { staffId: 'st2', date: '2026-11-23', start: '10:00', end: '18:00' }
  ];
  assert.equal(staffWeekHours(shifts, 'st1', '2026-11-23'), 18);
  assert.equal(staffWeekHours(shifts, 'st2', '2026-11-23'), 8);
  assert.equal(staffWeekHours([], 'st1', '2026-11-23'), 0);
});

test('seed stock starts with four items below reorder level', () => {
  const st = seedState();
  const low = lowStockItems(st);
  assert.equal(low.length, 4);
  assert.deepEqual(low.map((g) => g.id), ['ing2', 'ing6', 'ing1', 'ing5']);
});

test('lowStockItems is empty when everything is above its level', () => {
  const st = seedState();
  st.ingredients.forEach((g) => { g.onHand = g.lowAt + 10; });
  assert.equal(lowStockItems(st).length, 0);
});

test('stockValue sums on-hand times cost', () => {
  const st = { ingredients: [
    { id: 'a', onHand: 10, costPerUnit: 100 },
    { id: 'b', onHand: 2, costPerUnit: 250 },
  ] };
  assert.equal(stockValue(st), 1500);
  assert.equal(stockValue({ ingredients: [] }), 0);
});

test('purchaseOrderTotal prices lines off the shelf cost', () => {
  const st = seedState();
  assert.equal(purchaseOrderTotal(st, [
    { ingredientId: 'ing1', qty: 10 }, { ingredientId: 'ing3', qty: 5 },
  ]), 10 * 620 + 5 * 420);
  assert.equal(purchaseOrderTotal(st, [{ ingredientId: 'nope', qty: 3 }]), 0);
});

test('newPurchaseOrderRef is PO-#### and unique', () => {
  const refs = new Set();
  for (let i = 0; i < 50; i++) refs.add(newPurchaseOrderRef([...refs].map((r) => ({ ref: r }))));
  assert.equal(refs.size, 50);
  refs.forEach((r) => assert.match(r, /^PO-\d{4}$/));
});

test('newPurchaseOrder rejects an unknown supplier or empty lines', () => {
  const st = seedState();
  assert.equal(newPurchaseOrder(st, 'nope', [{ ingredientId: 'ing1', qty: 5 }]), null);
  assert.equal(newPurchaseOrder(st, 'sup1', []), null);
  assert.equal(newPurchaseOrder(st, 'sup1', [{ ingredientId: 'ing1', qty: 0 }]), null);
  assert.equal(st.purchaseOrders.length, 0);
});

test('newPurchaseOrder totals and stores the order', () => {
  const st = seedState();
  const po = newPurchaseOrder(st, 'sup1', [
    { ingredientId: 'ing1', qty: 10 }, { ingredientId: 'ing2', qty: 2 },
  ]);
  assert.equal(po.status, 'ordered');
  assert.equal(po.total, 10 * 620 + 2 * 2400);
  assert.equal(po.receivedAt, null);
  assert.equal(st.purchaseOrders.length, 1);
});

test('receivePurchaseOrder adds stock once and never twice', () => {
  const st = seedState();
  const before = ingredientById(st, 'ing1').onHand;
  const po = newPurchaseOrder(st, 'sup1', [{ ingredientId: 'ing1', qty: 10 }]);
  assert.equal(receivePurchaseOrder(st, po.id), true);
  assert.equal(ingredientById(st, 'ing1').onHand, before + 10);
  assert.equal(po.status, 'received');
  assert.ok(po.receivedAt);
  assert.equal(receivePurchaseOrder(st, po.id), false);
  assert.equal(ingredientById(st, 'ing1').onHand, before + 10);
  assert.equal(receivePurchaseOrder(st, 'missing'), false);
});

test('setStockCount sets the shelf count and clamps at zero', () => {
  const st = seedState();
  assert.equal(setStockCount(st, 'ing1', 25), 25);
  assert.equal(setStockCount(st, 'ing1', -4), 0);
  assert.equal(setStockCount(st, 'ing1', 3.7), 3);
  assert.equal(setStockCount(st, 'nope', 5), null);
});

test('dishCost prices a serving off supplier costs', () => {
  const st = seedState();
  assert.equal(dishCost(st, 'm4'), 552); // chicken karahi (half)
  assert.equal(dishCost(st, 'm9'), 56); // roghni naan
  assert.equal(dishCost(st, 'm14'), 95); // soft drink can
});

test('dishCost is null for a dish with no recipe', () => {
  const st = seedState();
  assert.equal(dishCost(st, 'm8'), null); // grilled fish: no fish stocked
  assert.equal(dishCost(st, 'm3'), null); // loaded fries: no potatoes stocked
  assert.equal(dishCost(st, 'nope'), null);
});

test('dishMargin gives rupees and percent on the menu price', () => {
  const st = seedState();
  assert.deepEqual(dishMargin(st, 'm4'), { cost: 552, price: 1450, marginRs: 898, marginPct: 62 });
  assert.deepEqual(dishMargin(st, 'm5'), { cost: 765, price: 780, marginRs: 15, marginPct: 2 });
  assert.equal(dishMargin(st, 'm8'), null);
});

test('thinMarginDishes flags the dishes earning under 30%', () => {
  const st = seedState();
  const thin = thinMarginDishes(st).map((r) => r.name);
  assert.deepEqual(thin, ['Mutton Pulao', 'Soft Drink (Can)', 'Chicken Biryani (Single)', 'Mineral Water (1.5L)']);
  assert.equal(thinMarginDishes(st, 25).length, 3);
  assert.equal(thinMarginDishes(st, 1).length, 0);
});

test('costingReport covers the costed dishes, thinnest first', () => {
  const st = seedState();
  const report = costingReport(st);
  assert.equal(report.length, 16);
  assert.equal(report[0].name, 'Mutton Pulao');
  assert.equal(report[report.length - 1].name, 'Kulfa Falooda');
  assert.ok(report.every((r) => r.cost > 0 && r.price > r.cost));
});

test('setRecipe reprices a dish and rejects bad lines', () => {
  const st = seedState();
  assert.equal(setRecipe(st, 'm8', [{ ingredientId: 'ing1', qty: 0.4 }]), true);
  assert.equal(dishCost(st, 'm8'), 248);
  assert.equal(setRecipe(st, 'm8', [{ ingredientId: 'ing99', qty: 0.4 }]), false);
  assert.equal(setRecipe(st, 'm8', [{ ingredientId: 'ing1', qty: 0 }]), false);
  assert.equal(setRecipe(st, 'nope', [{ ingredientId: 'ing1', qty: 0.4 }]), false);
  assert.equal(dishCost(st, 'm8'), 248); // failed writes change nothing
});

test('setRecipe with an empty list clears the recipe', () => {
  const st = seedState();
  assert.equal(setRecipe(st, 'm6', []), true);
  assert.equal(dishCost(st, 'm6'), null);
  assert.equal(recipeFor(st, 'm6').length, 0);
});

test('loadState backfills dish photos for returning visitors', () => {
  // Simulate a browser that first visited before the 15 dish photos were
  // wired in: stored menu has only the 4 original photos.
  const old = seedState();
  old.menu.forEach((m) => { delete m.photo; });
  old.menu.find((m) => m.id === 'm4').photo = 'assets/dish-karahi.jpg';
  global.localStorage = {
    _v: JSON.stringify(old),
    getItem(k) { return k === 'copper-kitchen-v1' ? this._v : null; },
    setItem() {},
  };
  const loaded = loadState();
  assert.equal(loaded.menu.filter((m) => m.photo).length, SEED_MENU.length);
  assert.equal(loaded.menu.find((m) => m.id === 'm1').photo, 'assets/dish-tikka.jpg');
  assert.equal(loaded.menu.find((m) => m.id === 'm4').photo, 'assets/dish-karahi.jpg');
  delete global.localStorage;
});

/* ---------- Guest-side icons & contrast (static source checks) ---------- */

function repoFile(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}
function cssBlock(css, selector) {
  const i = css.indexOf(selector);
  assert.notEqual(i, -1, selector + ' not found in stylesheet');
  const open = css.indexOf('{', i);
  const close = css.indexOf('}', open);
  assert.ok(open !== -1 && close !== -1, selector + ' has no rule block');
  return css.slice(open + 1, close);
}
function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}
/* WCAG relative luminance and contrast ratio, for the AA checks below. */
function luminance(hex) {
  const c = hex.replace('#', '');
  const rgb = [0, 2, 4].map((k) => parseInt(c.slice(k, k + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function contrastRatio(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

test('guest Add buttons carry a plus icon, not a bare + sign', () => {
  const menuJs = repoFile('js/menu.js');
  assert.ok(menuJs.includes('M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z'), 'plus icon path present');
  assert.ok(menuJs.includes('data-add'), 'Add buttons still rendered');
  assert.ok(!menuJs.includes('Add +</button>'), 'no text-only Add + button left');
});

test('every category filter carries its own icon', () => {
  const menuJs = repoFile('js/menu.js');
  ['All', 'Starters', 'Mains', 'Breads & Rice', 'Drinks', 'Desserts'].forEach((c) => {
    assert.ok(menuJs.includes("'" + c + "': 'M"), 'icon path for ' + c);
  });
  assert.ok(menuJs.includes('<svg viewBox="0 0 24 24"'), 'chips render an svg');
});

test('send order button carries a send icon', () => {
  const html = repoFile('menu.html');
  const i = html.indexOf('id="place-order"');
  assert.notEqual(i, -1, 'place-order button exists');
  const btn = html.slice(i, html.indexOf('</button>', i));
  assert.ok(btn.includes('<svg'), 'send button has an icon');
  assert.ok(btn.includes('M2.01 21L23 12 2.01 3 2 10l15 2-15 2z'), 'send (paper plane) path');
});

test('sticky cart bar carries a cart icon', () => {
  const html = repoFile('menu.html');
  const i = html.indexOf('id="cart-bar"');
  assert.notEqual(i, -1, 'cart bar exists');
  const bar = html.slice(i, html.indexOf('</button>', i));
  assert.ok(bar.includes('<svg'), 'cart bar has an icon');
  assert.ok(bar.includes('M7 18c-1.1 0'), 'cart path');
});

test('feature cards carry icons (six of them)', () => {
  const html = repoFile('index.html');
  assert.equal(countOccurrences(html, 'class="feature-icon"'), 6);
});

test('how-it-works steps pair their number with an icon', () => {
  const html = repoFile('index.html');
  assert.equal(countOccurrences(html, 'class="step-icon"'), 3);
  assert.equal(countOccurrences(html, 'class="step-no"'), 3);
  assert.ok(html.includes('M3 5h18v3H3zM5 8h2v11H5zM17 8h2v11h-2z'), 'table icon on step 1');
  assert.ok(html.includes('M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z'), 'tick icon on step 3');
});

test('hero float cards use dark text on a solid light card', () => {
  const css = repoFile('css/landing.css');
  const card = cssBlock(css, '.float-card {');
  assert.ok(card.includes('color: var(--ink)'), 'dark text colour set on the card');
  assert.ok(card.includes('background: var(--surface)'), 'solid light background');
  assert.ok(!card.includes('backdrop-filter'), 'no translucent backdrop-filter treatment');
  assert.ok(!card.includes('rgba(255,255,255'), 'no translucent white background');
  const strong = cssBlock(css, '.float-card strong {');
  assert.ok(strong.includes('color: var(--ink)'), 'card headline explicitly dark');
});

test('primary buttons meet AA contrast: white on copper-dark', () => {
  const landing = repoFile('css/landing.css');
  const m = landing.match(/--copper-dark:\s*(#[0-9a-fA-F]{6})/);
  assert.ok(m, 'copper-dark token defined');
  const ratio = contrastRatio('#ffffff', m[1]);
  assert.ok(ratio >= 4.5, 'white on ' + m[1] + ' is ' + ratio.toFixed(2) + ':1');
  // The header "Book a table" button is a .btn-primary: an opaque pill, so
  // its label contrast is the same in both nav states (transparent top bar
  // and scrolled dark bar).
  const btn = cssBlock(landing, '.btn-primary {');
  assert.ok(btn.includes('background: var(--copper-dark)'), 'landing primary uses copper-dark');
  assert.ok(btn.includes('color: #fff'), 'landing primary label is white');
  const guest = repoFile('css/customer.css');
  assert.ok(cssBlock(guest, '.btn-primary {').includes('background: var(--copper-dark)'),
    'guest primary uses copper-dark too');
});

test('guest Add buttons and active chips meet AA contrast too', () => {
  const css = repoFile('css/customer.css');
  assert.ok(cssBlock(css, '.add-btn {').includes('background: var(--copper-dark)'),
    'Add button uses copper-dark, not copper');
  assert.ok(cssBlock(css, '.chip.is-on {').includes('background: var(--copper-dark)'),
    'active chip uses copper-dark, not copper');
  assert.ok(contrastRatio('#ffffff', '#93531f') >= 4.5, 'white on copper-dark passes AA');
});

/* The landing hero used to claim revenue, bills and busy tables that
   the dashboard contradicted (Rs 0, 0 bills, 0 of 8 on a fresh
   browser). The seed now closes a real day — 23 bills priced from
   the menu with the app's own 5% tax — and the hero reads the same
   state as the dashboard, so the two agree. */
test('seed closes 23 real bills today, priced from the menu', () => {
  const s = seedState();
  const todays = billsOn(s.bills, new Date());
  assert.equal(todays.length, 23);
  assert.deepEqual(todays.map((b) => b.id), Array.from({ length: 23 }, (_, i) => i + 1));
  const today = new Date().toDateString();
  todays.forEach((b) => {
    assert.equal(new Date(b.closedAt).toDateString(), today, 'bill ' + b.id + ' is not dated today');
    assert.equal(b.total, computeBill(b.lines, b.discountPct).total, 'bill ' + b.id + ' total does not recompute');
    b.lines.forEach((l) => {
      const dish = s.menu.find((m) => m.name === l.name);
      assert.ok(dish, 'bill ' + b.id + ' line is not a menu dish: ' + l.name);
      assert.equal(l.price, dish.price, 'bill ' + b.id + ' line price is not the menu price');
    });
  });
  const tables = new Set(todays.map((b) => b.tableName));
  assert.ok(tables.size >= 6, 'closed bills cover only ' + tables.size + ' tables');
});

test('seed floor has six tables occupied, Table 4 and Family Hall A free', () => {
  const s = seedState();
  const busy = s.tables.filter((t) => tableStatus(s, t.id) === 'occupied');
  assert.equal(busy.length, 6);
  assert.equal(tableStatus(s, 't4'), 'free');
  assert.equal(tableStatus(s, 't7'), 'free');
  // Open orders are taken at the table, not yet sent to the kitchen.
  assert.equal(ticketFor(s, 't1'), null);
});

test('landing fallback numbers match the seeded day and the hero reads the store', () => {
  const s = seedState();
  const todays = billsOn(s.bills, new Date());
  const revenue = todays.reduce((sum, b) => sum + b.total, 0);
  const html = repoFile('index.html');
  assert.ok(html.includes('id="mock-today">' + formatRs(revenue) + '<'), 'hero Today does not match the seed revenue');
  assert.ok(html.includes('data-count="' + revenue + '"'), 'revenue counter does not match the seed revenue');
  assert.ok(html.includes('>23 bills closed<'), 'hero bill count is not 23');
  assert.ok(html.includes('id="mock-busy">6 of 8<'), 'hero busy count is not 6 of 8');
  assert.ok(html.indexOf('js/store.js') !== -1 && html.indexOf('js/store.js') < html.indexOf('js/landing.js'),
    'landing does not load the store before its own script');
  const landing = repoFile('js/landing.js');
  assert.ok(landing.includes('loadState()'), 'landing does not read the store');
  assert.ok(landing.includes('billsOn('), 'landing does not filter today\'s bills');
  assert.ok(landing.includes('mock-today'), 'landing does not wire the hero Today stat');
  assert.ok(landing.includes('float-revenue-note'), 'landing does not wire the revenue note');
});

/* The landing once carried invented social proof — three named
   testimonials with monogram avatars and a five-star "Trusted on
   real floors in Lahore, Karachi & Islamabad" line — and the footers
   had no way to reach the restaurant at all. The quotes stay, now
   labelled as samples with no invented people, and every footer
   carries the address, a tel: link and the hours. The biryani line
   stays too, but only because the seeded day proves it: Chicken
   Biryani leads the day's orders. */
test('no invented testimonials; footers carry real contact details', () => {
  const html = repoFile('index.html');
  ['Imran Sheikh', 'Sana Tariq', 'Bilal Ahmed', 'Trusted on real floors',
    '★★★★★', 'review-ava', 'hero-trust'].forEach((frag) => {
    assert.ok(!html.includes(frag), 'landing still carries invented proof: ' + frag);
  });
  assert.ok(html.includes('Sample quotes shipped with the demo'),
    'reviews section does not say the quotes are samples');
  ['index.html', 'booking.html', 'menu.html'].forEach((page) => {
    const foot = repoFile(page);
    assert.ok(foot.includes('href="tel:+923215550100"'), page + ' footer has no tel: link');
    assert.ok(foot.includes('Main Boulevard, Gulberg, Lahore'), page + ' footer has no address');
    assert.ok(foot.includes('Daily 12:00–23:00'), page + ' footer has no hours');
  });
  assert.ok(repoFile('booking.html').includes('Call <a href="tel:+923215550100">0321-5550100</a> and quote your reference'),
    'booking page still says "call us" with no number');
});

test('biryani is the seeded day\'s most-ordered dish', () => {
  const st = seedState();
  const counts = {};
  st.bills.forEach((b) => b.lines.forEach((l) => {
    counts[l.name] = (counts[l.name] || 0) + l.qty;
  }));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  assert.equal(top[0], 'Chicken Biryani (Single)');
  assert.equal(top[1], 17);
  assert.ok(repoFile('index.html').includes("the dashboard's most-ordered dish, most days"),
    'biryani line missing from the landing');
});

/* The login card printed every demo PIN, the landing loaded Three.js
   from a CDN while promising "No internet needed", the menu steppers
   were 26px tap targets, and the kitchen display had no h1. */
test('login prints no PINs, three.js is vendored, steppers are 36px, chef has an h1', () => {
  const login = repoFile('login.html');
  assert.ok(!login.includes('Demo PINs'), 'login still prints the demo PINs');
  ['1234', '2345', '3456'].forEach((pin) => {
    assert.ok(!login.includes(pin), 'login still prints PIN ' + pin);
  });
  const landing = repoFile('index.html');
  assert.ok(!landing.includes('unpkg.com'), 'landing still loads a script from unpkg');
  assert.ok(landing.includes('"three": "./js/vendor/three.module.js"'), 'importmap does not point at the vendored three.js');
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'js/vendor/three.module.js')), 'vendored three.module.js missing');
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'js/vendor/environments/RoomEnvironment.js')), 'vendored RoomEnvironment.js missing');
  const vendor = fs.readFileSync(path.join(__dirname, '..', 'js/vendor/three.module.js'), 'utf8');
  assert.ok(vendor.includes('Three.js Authors'), 'vendored three.js does not look like three.js');
  const css = repoFile('css/customer.css');
  const qty = css.match(/\.qty-mini button \{[^}]*width: (\d+)px; height: (\d+)px;/);
  assert.ok(qty && Number(qty[1]) >= 36 && Number(qty[2]) >= 36, 'menu steppers are not 36px or bigger');
  const chef = repoFile('chef.html');
  assert.equal((chef.match(/<h1/g) || []).length, 1, 'chef page should have exactly one h1');
  assert.ok(chef.includes('<h1 class="kt-title">Kitchen Display</h1>'), 'chef h1 missing');
});
