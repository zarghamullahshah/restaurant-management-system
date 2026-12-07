/* The Copper Kitchen — shared data layer
   Used by BOTH systems: the customer pages (menu, booking) and the manager
   pages (dashboard, orders, menu editor, bookings, sales) all read and write
   the same store, so a booking a guest makes shows up in the manager's inbox
   and a dish the manager edits is what the guest sees.

   Storage: localStorage on this device (key copper-kitchen-v1).
   Billing logic is pure and unit tested (test/logic.test.js). */

'use strict';

/* ================= Pure logic (unit-tested) ================= */

var TAX_RATE = 0.05; // 5% — discount is applied BEFORE tax

function roundRs(n) { return Math.round(n); }

function lineTotal(line) { return line.price * line.qty; }

function orderSubtotal(lines) {
  return lines.reduce(function (sum, l) { return sum + lineTotal(l); }, 0);
}

/* lines: [{name, price, qty}] -> full bill breakdown */
function computeBill(lines, discountPct) {
  var pct = Math.min(100, Math.max(0, Number(discountPct) || 0));
  var subtotal = orderSubtotal(lines);
  var discount = roundRs(subtotal * pct / 100);
  var taxable = subtotal - discount;
  var tax = roundRs(taxable * TAX_RATE);
  return {
    subtotal: subtotal,
    discountPct: pct,
    discount: discount,
    tax: tax,
    total: taxable + tax,
    itemCount: lines.reduce(function (s, l) { return s + l.qty; }, 0)
  };
}

/* bills -> [{name, qty}] most ordered first */
function popularItems(bills) {
  var counts = {};
  bills.forEach(function (b) {
    b.lines.forEach(function (l) { counts[l.name] = (counts[l.name] || 0) + l.qty; });
  });
  return Object.keys(counts)
    .map(function (name) { return { name: name, qty: counts[name] }; })
    .sort(function (a, b) { return b.qty - a.qty; });
}

function billsOn(bills, date) {
  var key = date.toDateString();
  return bills.filter(function (b) { return new Date(b.closedAt).toDateString() === key; });
}

function formatRs(n) { return 'Rs ' + Number(n).toLocaleString('en-PK'); }

function ymd(d) {
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

/* bills -> last `days` days ending on endDateStr (YYYY-MM-DD, default
   today): [{date, total, count}] oldest first; days with no bills read 0. */
function revenueByDay(bills, days, endDateStr) {
  var end = new Date((endDateStr || todayStr()) + 'T00:00:00');
  var out = [];
  for (var i = days - 1; i >= 0; i--) {
    var d = new Date(end);
    d.setDate(d.getDate() - i);
    var dayBills = billsOn(bills, d);
    out.push({
      date: ymd(d),
      total: dayBills.reduce(function (s, b) { return s + b.total; }, 0),
      count: dayBills.length
    });
  }
  return out;
}

/* bills + menu -> [{category, total, qty}] best first. Bill lines are
   matched to menu items by name; lines from dishes since removed from
   the menu fall under 'Other'. */
function revenueByCategory(bills, menu) {
  var byName = {};
  menu.forEach(function (m) { byName[m.name] = m.category; });
  var totals = {};
  bills.forEach(function (b) {
    b.lines.forEach(function (l) {
      var cat = byName[l.name] || 'Other';
      if (!totals[cat]) totals[cat] = { category: cat, total: 0, qty: 0 };
      totals[cat].total += l.price * l.qty;
      totals[cat].qty += l.qty;
    });
  });
  return Object.keys(totals).map(function (k) { return totals[k]; })
    .sort(function (a, b) { return b.total - a.total; });
}

/* Average bill value across a set of bills; 0 when there are none. */
function averageOrderValue(bills) {
  if (!bills.length) return 0;
  return Math.round(bills.reduce(function (s, b) { return s + b.total; }, 0) / bills.length);
}

function todayStr() {
  var d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function addDaysStr(dateStr, n) {
  var d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return ymd(d);
}

/* ---- Staff rota ----
   staff: { id, name, role } — the team on the rota.
   shifts: { id, staffId, date (YYYY-MM-DD), start/end (HH:MM) } */
var SEED_STAFF = [
  { id: 'st1', name: 'Ali Raza', role: 'Waiter' },
  { id: 'st2', name: 'Bilal Ahmed', role: 'Waiter' },
  { id: 'st3', name: 'Sana Malik', role: 'Chef' },
  { id: 'st4', name: 'Usman Tariq', role: 'Chef' },
  { id: 'st5', name: 'Ayesha Noor', role: 'Cashier' },
  { id: 'st6', name: 'Hassan Raza', role: 'Waiter' }
];

function hhmmToMin(hhmm) {
  var p = String(hhmm || '').split(':');
  return Number(p[0]) * 60 + Number(p[1]);
}

/* Minutes in one shift; 0 when the end is not after the start. */
function shiftMinutes(shift) {
  var mins = hhmmToMin(shift.end) - hhmmToMin(shift.start);
  return mins > 0 ? mins : 0;
}

/* True when the new shift would overlap one the same person already
   works that day (back-to-back shifts are fine). */
function hasShiftConflict(shifts, staffId, date, start, end) {
  var s = hhmmToMin(start), e = hhmmToMin(end);
  return shifts.some(function (sh) {
    return sh.staffId === staffId && sh.date === date &&
      s < hhmmToMin(sh.end) && hhmmToMin(sh.start) < e;
  });
}

/* One day's shifts, earliest start first. */
function shiftsOn(shifts, date) {
  return shifts.filter(function (sh) { return sh.date === date; })
    .sort(function (a, b) { return hhmmToMin(a.start) - hhmmToMin(b.start); });
}

/* Monday (YYYY-MM-DD) of the week containing dateStr. */
function weekStartStr(dateStr) {
  var d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return ymd(d);
}

/* Hours one person is rostered Monday to Sunday of the week starting
   weekStart, to one decimal place. */
function staffWeekHours(shifts, staffId, weekStart) {
  var end = addDaysStr(weekStart, 6);
  var mins = shifts.reduce(function (sum, sh) {
    if (sh.staffId === staffId && sh.date >= weekStart && sh.date <= end) return sum + shiftMinutes(sh);
    return sum;
  }, 0);
  return Math.round(mins / 60 * 10) / 10;
}

function staffById(state, id) { return state.staff.find(function (s) { return s.id === id; }); }

function newBookingRef(existing) {
  var ref;
  do { ref = 'CK-' + Math.floor(1000 + Math.random() * 9000); }
  while (existing.some(function (b) { return b.ref === ref; }));
  return ref;
}

/* ================= Seed data ================= */

var CATEGORIES = ['Starters', 'Mains', 'Breads & Rice', 'Drinks', 'Desserts'];

/* Photos live in assets/ — only dishes with real photography carry one. */
var SEED_MENU = [
  { id: 'm1', name: 'Chicken Tikka (Leg Quarter)', category: 'Starters', price: 420, available: true, photo: 'assets/dish-tikka.jpg' },
  { id: 'm2', name: 'Seekh Kebab (4 pcs)', category: 'Starters', price: 550, available: true, photo: 'assets/dish-grill.jpg' },
  { id: 'm3', name: 'Loaded Fries', category: 'Starters', price: 380, available: true, photo: 'assets/dish-fries.jpg' },
  { id: 'm19', name: 'Crispy Samosa (2 pcs)', category: 'Starters', price: 150, available: true, photo: 'assets/dish-samosa.jpg' },
  { id: 'm4', name: 'Chicken Karahi (Half)', category: 'Mains', price: 1450, available: true, photo: 'assets/dish-karahi.jpg' },
  { id: 'm5', name: 'Mutton Pulao', category: 'Mains', price: 780, available: true, photo: 'assets/dish-pulao.jpg' },
  { id: 'm6', name: 'Chicken Biryani (Single)', category: 'Mains', price: 350, available: true, photo: 'assets/dish-biryani.jpg' },
  { id: 'm7', name: 'Daal Mash Fry', category: 'Mains', price: 480, available: true, photo: 'assets/dish-daal.jpg' },
  { id: 'm8', name: 'Grilled Fish Fillet', category: 'Mains', price: 1250, available: true, photo: 'assets/dish-fish.jpg' },
  { id: 'm9', name: 'Roghni Naan', category: 'Breads & Rice', price: 90, available: true, photo: 'assets/dish-roghni.jpg' },
  { id: 'm10', name: 'Garlic Naan', category: 'Breads & Rice', price: 110, available: true, photo: 'assets/dish-garlic-naan.jpg' },
  { id: 'm11', name: 'Zeera Rice', category: 'Breads & Rice', price: 260, available: true, photo: 'assets/dish-zeera-rice.jpg' },
  { id: 'm12', name: 'Mint Margarita', category: 'Drinks', price: 250, available: true, photo: 'assets/dish-margarita.jpg' },
  { id: 'm13', name: 'Fresh Lime Soda', category: 'Drinks', price: 180, available: true, photo: 'assets/dish-lime.jpg' },
  { id: 'm14', name: 'Soft Drink (Can)', category: 'Drinks', price: 120, available: true, photo: 'assets/dish-soft-drink.jpg' },
  { id: 'm15', name: 'Mineral Water (1.5L)', category: 'Drinks', price: 150, available: true, photo: 'assets/dish-water.jpg' },
  { id: 'm16', name: 'Shahi Kheer', category: 'Desserts', price: 220, available: true, photo: 'assets/dish-kheer.jpg' },
  { id: 'm17', name: 'Gulab Jamun (2 pcs)', category: 'Desserts', price: 200, available: true, photo: 'assets/dish-gulab-jamun.jpg' },
  { id: 'm18', name: 'Kulfa Falooda', category: 'Desserts', price: 420, available: true, photo: 'assets/dish-falooda.jpg' }
];

var SEED_TABLES = [
  { id: 't1', name: 'Table 1', seats: 2 }, { id: 't2', name: 'Table 2', seats: 2 },
  { id: 't3', name: 'Table 3', seats: 4 }, { id: 't4', name: 'Table 4', seats: 4 },
  { id: 't5', name: 'Table 5', seats: 6 }, { id: 't6', name: 'Table 6', seats: 4 },
  { id: 't7', name: 'Family Hall A', seats: 10 }, { id: 't8', name: 'Family Hall B', seats: 8 }
];

/* ================= Stock room ================= */

/* costPerUnit is what the kitchen pays the supplier; onHand/lowAt are
   in the ingredient's unit. Four items start below their reorder
   level, so the stock page opens with a real to-order list. */
var SEED_SUPPLIERS = [
  { id: 'sup1', name: 'Al-Madina Meat House', phone: '0300 1112233', supplies: 'Chicken, mutton' },
  { id: 'sup2', name: 'Punjab Grain Merchants', phone: '0301 4455667', supplies: 'Rice, flour, pulses, oil' },
  { id: 'sup3', name: 'FreshDairy & Beverages', phone: '0322 7788990', supplies: 'Milk, soft drinks, water' }
];

var SEED_INGREDIENTS = [
  { id: 'ing1', name: 'Chicken (whole)', unit: 'kg', onHand: 18, lowAt: 20, costPerUnit: 620, supplierId: 'sup1' },
  { id: 'ing2', name: 'Mutton', unit: 'kg', onHand: 6, lowAt: 8, costPerUnit: 2400, supplierId: 'sup1' },
  { id: 'ing3', name: 'Basmati rice', unit: 'kg', onHand: 42, lowAt: 25, costPerUnit: 420, supplierId: 'sup2' },
  { id: 'ing4', name: 'Wheat flour (atta)', unit: 'kg', onHand: 30, lowAt: 20, costPerUnit: 180, supplierId: 'sup2' },
  { id: 'ing5', name: 'Cooking oil', unit: 'L', onHand: 9, lowAt: 10, costPerUnit: 650, supplierId: 'sup2' },
  { id: 'ing6', name: 'Desi ghee', unit: 'kg', onHand: 4, lowAt: 5, costPerUnit: 1450, supplierId: 'sup2' },
  { id: 'ing7', name: 'Onions', unit: 'kg', onHand: 25, lowAt: 15, costPerUnit: 120, supplierId: 'sup2' },
  { id: 'ing8', name: 'Tomatoes', unit: 'kg', onHand: 12, lowAt: 10, costPerUnit: 160, supplierId: 'sup2' },
  { id: 'ing9', name: 'Milk', unit: 'L', onHand: 14, lowAt: 10, costPerUnit: 260, supplierId: 'sup3' },
  { id: 'ing10', name: 'Soft drink cans', unit: 'pcs', onHand: 96, lowAt: 48, costPerUnit: 95, supplierId: 'sup3' },
  { id: 'ing11', name: 'Mineral water (1.5L)', unit: 'pcs', onHand: 60, lowAt: 36, costPerUnit: 110, supplierId: 'sup3' },
  { id: 'ing12', name: 'Green chillies', unit: 'kg', onHand: 3, lowAt: 2, costPerUnit: 300, supplierId: 'sup2' }
];

function ingredientById(state, id) { return (state.ingredients || []).find(function (g) { return g.id === id; }); }
function supplierById(state, id) { return (state.suppliers || []).find(function (s) { return s.id === id; }); }

/* Items at or below their reorder level, most urgent first
   (lowest on-hand as a share of the reorder level). */
function lowStockItems(state) {
  return (state.ingredients || []).filter(function (g) { return g.onHand <= g.lowAt; })
    .sort(function (a, b) { return (a.onHand / a.lowAt) - (b.onHand / b.lowAt); });
}

function stockValue(state) {
  return (state.ingredients || []).reduce(function (s, g) { return s + g.onHand * g.costPerUnit; }, 0);
}

function newPurchaseOrderRef(existing) {
  var ref;
  do { ref = 'PO-' + Math.floor(1000 + Math.random() * 9000); }
  while (existing.some(function (p) { return p.ref === ref; }));
  return ref;
}

function purchaseOrderTotal(state, lines) {
  return (lines || []).reduce(function (s, l) {
    var g = ingredientById(state, l.ingredientId);
    return s + (g ? g.costPerUnit * l.qty : 0);
  }, 0);
}

/* lines: [{ ingredientId, qty }] — only positive quantities count.
   Returns the order, or null when nothing valid was ordered. */
function newPurchaseOrder(state, supplierId, lines) {
  if (!supplierById(state, supplierId)) return null;
  var clean = (lines || []).filter(function (l) {
    return l.qty > 0 && ingredientById(state, l.ingredientId);
  }).map(function (l) { return { ingredientId: l.ingredientId, qty: l.qty }; });
  if (!clean.length) return null;
  if (!Array.isArray(state.purchaseOrders)) state.purchaseOrders = [];
  var po = {
    id: 'po' + Date.now().toString(36),
    ref: newPurchaseOrderRef(state.purchaseOrders),
    supplierId: supplierId, lines: clean,
    total: purchaseOrderTotal(state, clean),
    status: 'ordered', orderedAt: new Date().toISOString(), receivedAt: null
  };
  state.purchaseOrders.push(po);
  return po;
}

/* Receiving an order adds its quantities to the shelves. Returns
   false when the order is unknown or already received, so a double
   tap can never double the stock. */
function receivePurchaseOrder(state, poId) {
  var po = (state.purchaseOrders || []).find(function (p) { return p.id === poId; });
  if (!po || po.status === 'received') return false;
  po.lines.forEach(function (l) {
    var g = ingredientById(state, l.ingredientId);
    if (g) g.onHand += l.qty;
  });
  po.status = 'received';
  po.receivedAt = new Date().toISOString();
  return true;
}

/* Manual shelf count after a stock-take; clamps at zero. Returns the
   new on-hand, or null for an unknown ingredient. */
function setStockCount(state, ingredientId, count) {
  var g = ingredientById(state, ingredientId);
  if (!g) return null;
  g.onHand = Math.max(0, Math.floor(Number(count) || 0));
  return g.onHand;
}


/* ================= Dish costing ================= */

/* Recipe: what one serving of a dish uses, in the ingredient's unit.
   Only dishes whose ingredients are actually stocked get a recipe;
   fish, fries and lime soda have none yet — the manager adds them
   on the costing page once the ingredients exist. */
var SEED_RECIPES = {
  m1:  [{ ingredientId: 'ing1', qty: 0.35 }, { ingredientId: 'ing5', qty: 0.05 }, { ingredientId: 'ing12', qty: 0.02 }],
  m2:  [{ ingredientId: 'ing1', qty: 0.25 }, { ingredientId: 'ing5', qty: 0.03 }, { ingredientId: 'ing7', qty: 0.05 }],
  m19: [{ ingredientId: 'ing4', qty: 0.1 }, { ingredientId: 'ing5', qty: 0.05 }],
  m4:  [{ ingredientId: 'ing1', qty: 0.6 }, { ingredientId: 'ing5', qty: 0.1 }, { ingredientId: 'ing8', qty: 0.15 }, { ingredientId: 'ing7', qty: 0.1 }, { ingredientId: 'ing12', qty: 0.02 }, { ingredientId: 'ing6', qty: 0.05 }],
  m5:  [{ ingredientId: 'ing2', qty: 0.25 }, { ingredientId: 'ing3', qty: 0.3 }, { ingredientId: 'ing5', qty: 0.05 }, { ingredientId: 'ing7', qty: 0.05 }],
  m6:  [{ ingredientId: 'ing1', qty: 0.2 }, { ingredientId: 'ing3', qty: 0.25 }, { ingredientId: 'ing5', qty: 0.04 }, { ingredientId: 'ing7', qty: 0.05 }, { ingredientId: 'ing8', qty: 0.05 }],
  m7:  [{ ingredientId: 'ing6', qty: 0.05 }, { ingredientId: 'ing5', qty: 0.05 }, { ingredientId: 'ing7', qty: 0.1 }, { ingredientId: 'ing8', qty: 0.1 }, { ingredientId: 'ing12', qty: 0.02 }],
  m9:  [{ ingredientId: 'ing4', qty: 0.15 }, { ingredientId: 'ing6', qty: 0.02 }],
  m10: [{ ingredientId: 'ing4', qty: 0.15 }, { ingredientId: 'ing5', qty: 0.02 }],
  m11: [{ ingredientId: 'ing3', qty: 0.2 }, { ingredientId: 'ing5', qty: 0.02 }],
  m12: [{ ingredientId: 'ing9', qty: 0.2 }],
  m14: [{ ingredientId: 'ing10', qty: 1 }],
  m15: [{ ingredientId: 'ing11', qty: 1 }],
  m16: [{ ingredientId: 'ing9', qty: 0.3 }, { ingredientId: 'ing3', qty: 0.05 }],
  m17: [{ ingredientId: 'ing9', qty: 0.15 }, { ingredientId: 'ing6', qty: 0.02 }],
  m18: [{ ingredientId: 'ing9', qty: 0.25 }, { ingredientId: 'ing3', qty: 0.05 }]
};

function recipeFor(state, dishId) {
  return (state.recipes && state.recipes[dishId]) || null;
}

/* Cost of one serving at today's supplier prices, whole rupees.
   Null when the dish has no recipe or a recipe line points at an
   ingredient that no longer exists. */
function dishCost(state, dishId) {
  var lines = recipeFor(state, dishId);
  if (!lines || !lines.length) return null;
  var cost = 0;
  for (var i = 0; i < lines.length; i++) {
    var g = ingredientById(state, lines[i].ingredientId);
    if (!g) return null;
    cost += lines[i].qty * g.costPerUnit;
  }
  return roundRs(cost);
}

/* { cost, price, marginRs, marginPct } or null when uncosted. */
function dishMargin(state, dishId) {
  var dish = menuItem(state, dishId);
  if (!dish) return null;
  var cost = dishCost(state, dishId);
  if (cost === null) return null;
  var marginRs = dish.price - cost;
  return { cost: cost, price: dish.price, marginRs: marginRs,
    marginPct: Math.round(marginRs / dish.price * 100) };
}

/* Every costed dish, thinnest margin first. */
function costingReport(state) {
  return state.menu.map(function (dish) {
    var m = dishMargin(state, dish.id);
    return m ? { dishId: dish.id, name: dish.name, category: dish.category,
      price: m.price, cost: m.cost, marginRs: m.marginRs, marginPct: m.marginPct } : null;
  }).filter(Boolean).sort(function (a, b) { return a.marginPct - b.marginPct; });
}

/* Dishes earning under pct% on the menu price (default 30). */
function thinMarginDishes(state, pct) {
  var threshold = (pct === undefined) ? 30 : pct;
  return costingReport(state).filter(function (row) { return row.marginPct < threshold; });
}

/* Replace a dish's recipe. Lines must name stocked ingredients with
   a quantity above zero; an empty list clears the recipe. Returns
   false for an unknown dish or a bad line, and changes nothing. */
function setRecipe(state, dishId, lines) {
  if (!menuItem(state, dishId) || !Array.isArray(lines)) return false;
  var clean = [];
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i];
    if (!ingredientById(state, l.ingredientId)) return false;
    var qty = Number(l.qty);
    if (!(qty > 0)) return false;
    clean.push({ ingredientId: l.ingredientId, qty: qty });
  }
  if (!state.recipes) state.recipes = {};
  state.recipes[dishId] = clean;
  return true;
}

/* ================= State ================= */

var STORE_KEY = 'copper-kitchen-v1';

/* A service already happened today, and one is in progress: 23 bills
   closed between noon and close, spread across all 8 tables, priced
   from the real menu with the same 5% tax the app charges — and open
   orders on six tables, so the floor is busy. The landing hero and
   the manager dashboard read the same state, so a fresh browser
   shows the same revenue, bill count and busy tables in both places.
   [tableId, 'HH:MM', [[itemId, qty], ...]] — latest bill last. */
var SEED_BILL_PLANS = [
  ['t1', '12:05', [['m6', 2], ['m13', 2]]],
  ['t2', '12:20', [['m1', 1], ['m10', 2], ['m14', 1]]],
  ['t3', '12:35', [['m6', 2], ['m9', 2], ['m12', 1]]],
  ['t5', '12:50', [['m2', 1], ['m11', 1], ['m13', 1]]],
  ['t4', '13:10', [['m5', 1], ['m10', 2], ['m15', 1]]],
  ['t6', '13:25', [['m7', 1], ['m9', 2], ['m14', 1]]],
  ['t8', '13:40', [['m6', 3], ['m12', 1]]],
  ['t7', '14:00', [['m4', 1], ['m9', 4], ['m13', 2]]],
  ['t1', '14:20', [['m3', 1], ['m16', 1], ['m14', 1]]],
  ['t2', '14:45', [['m6', 2], ['m17', 1], ['m15', 1]]],
  ['t5', '15:05', [['m1', 1], ['m10', 2]]],
  ['t3', '15:30', [['m5', 1], ['m13', 1]]],
  ['t6', '15:55', [['m19', 2], ['m14', 2]]],
  ['t4', '16:20', [['m7', 1], ['m11', 1], ['m12', 1]]],
  ['t8', '16:45', [['m6', 2], ['m10', 2], ['m13', 1]]],
  ['t7', '17:10', [['m2', 1], ['m6', 1], ['m15', 1]]],
  ['t1', '17:35', [['m8', 1], ['m9', 2]]],
  ['t2', '18:00', [['m4', 1], ['m6', 1]]],
  ['t5', '18:25', [['m1', 1], ['m3', 1]]],
  ['t6', '18:50', [['m6', 3], ['m10', 3], ['m14', 1]]],
  ['t3', '19:15', [['m7', 1], ['m11', 1], ['m16', 1]]],
  ['t8', '19:45', [['m2', 1], ['m18', 1], ['m13', 1]]],
  ['t4', '21:47', [['m4', 1], ['m6', 1]]]  // the hero's "just now" bill
];

/* Open orders on six tables — the floor mid-service. Table 4 just
   closed its bill and Family Hall A is free for the night. The orders
   are taken at the table, not yet sent to the kitchen, so no kitchen
   tickets exist for them yet. */
var SEED_OPEN_ORDERS = {
  t1: [['m6', 1], ['m13', 1]],
  t2: [['m1', 1], ['m10', 2]],
  t3: [['m2', 1], ['m11', 1]],
  t5: [['m7', 1], ['m9', 2]],
  t6: [['m6', 2], ['m14', 1]],
  t8: [['m4', 1], ['m10', 2]]
};

function seedBills() {
  var today = todayStr();
  var menuState = { menu: SEED_MENU };
  var tableState = { tables: SEED_TABLES };
  return SEED_BILL_PLANS.map(function (p, i) {
    var raw = p[2].map(function (l) { return { itemId: l[0], qty: l[1] }; });
    var lines = priceOrderLines(menuState, raw);
    var bill = computeBill(lines, 0);
    return {
      id: i + 1, tableName: tableById(tableState, p[0]).name,
      lines: lines, subtotal: bill.subtotal, discountPct: 0,
      discount: 0, tax: bill.tax, total: bill.total,
      itemCount: bill.itemCount, closedAt: today + 'T' + p[1] + ':00'
    };
  });
}

function seedOpenOrders() {
  var orders = {};
  Object.keys(SEED_OPEN_ORDERS).forEach(function (tableId) {
    orders[tableId] = SEED_OPEN_ORDERS[tableId].map(function (l) {
      return { itemId: l[0], qty: l[1] };
    });
  });
  return orders;
}

function seedState() {
  return {
    menu: JSON.parse(JSON.stringify(SEED_MENU)),
    tables: JSON.parse(JSON.stringify(SEED_TABLES)),
    orders: seedOpenOrders(), // tableId -> [{ itemId, qty }] — six tables mid-service
    discounts: {},   // tableId -> discount %
    bills: seedBills(), // { id, tableName, lines, subtotal, discountPct, discount, tax, total, itemCount, closedAt }
    bookings: [],    // { id, ref, name, phone, guests, date, time, area, notes, status, tableId }
    kitchen: {},     // tableId -> { status: new|preparing|ready|served, placedAt, byName }
    onlineOrders: [], // { id, ref, name, phone, type, tableId, lines, notes, status, placedAt, kitchenKey }
    staff: JSON.parse(JSON.stringify(SEED_STAFF)),
    shifts: [        // { id, staffId, date, start, end } — the staff rota
      { id: 'sh1', staffId: 'st1', date: todayStr(), start: '10:00', end: '18:00' },
      { id: 'sh2', staffId: 'st3', date: todayStr(), start: '12:00', end: '22:00' },
      { id: 'sh3', staffId: 'st2', date: addDaysStr(todayStr(), 1), start: '10:00', end: '18:00' }
    ],
    ingredients: JSON.parse(JSON.stringify(SEED_INGREDIENTS)),
    suppliers: JSON.parse(JSON.stringify(SEED_SUPPLIERS)),
    purchaseOrders: [], // { id, ref, supplierId, lines, total, status, orderedAt, receivedAt }
    recipes: JSON.parse(JSON.stringify(SEED_RECIPES)) // dishId -> [{ ingredientId, qty }] per serving
  };
}

function loadState() {
  try {
    var raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      var s = JSON.parse(raw);
      if (s && s.menu && s.tables) {
        if (!s.orders) s.orders = {};
        if (!s.discounts) s.discounts = {};
        if (!Array.isArray(s.bills)) s.bills = [];
        if (!Array.isArray(s.bookings)) s.bookings = [];
        if (!s.kitchen) s.kitchen = {};
        if (!Array.isArray(s.onlineOrders)) s.onlineOrders = [];
        if (!Array.isArray(s.staff)) s.staff = JSON.parse(JSON.stringify(SEED_STAFF));
        if (!Array.isArray(s.shifts)) s.shifts = [];
        if (!Array.isArray(s.ingredients)) s.ingredients = JSON.parse(JSON.stringify(SEED_INGREDIENTS));
        if (!Array.isArray(s.suppliers)) s.suppliers = JSON.parse(JSON.stringify(SEED_SUPPLIERS));
        if (!Array.isArray(s.purchaseOrders)) s.purchaseOrders = [];
        if (!s.recipes) s.recipes = JSON.parse(JSON.stringify(SEED_RECIPES));
        /* Returning visitors keep their stored menu, so a dish that gained
           a photo after their first visit would stay a placeholder forever.
           Backfill missing photos from the seed by id; never overwrite a
           photo the stored menu already has. */
        if (Array.isArray(s.menu)) {
          s.menu.forEach(function (m) {
            if (m && !m.photo) {
              var seed = SEED_MENU.find(function (d) { return d.id === m.id; });
              if (seed && seed.photo) m.photo = seed.photo;
            }
          });
        }
        return s;
      }
    }
  } catch (e) { /* fall through to seed */ }
  return seedState();
}

function saveState(state) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
}

function menuItem(state, id) { return state.menu.find(function (m) { return m.id === id; }); }
function tableById(state, id) { return state.tables.find(function (t) { return t.id === id; }); }
function orderLines(state, tableId) { return state.orders[tableId] || []; }

function pricedLines(state, tableId) {
  return orderLines(state, tableId).map(function (l) {
    var item = menuItem(state, l.itemId);
    return { name: item ? item.name : '(removed dish)', price: item ? item.price : 0, qty: l.qty };
  });
}

function tableStatus(state, tableId) {
  return orderLines(state, tableId).length ? 'occupied' : 'free';
}

/* ---- Kitchen tickets: the link between waiters and the chef ----
   A ticket opens when the first dish lands on a table, moves
   new -> preparing -> ready (chef) -> served (waiter), and closes
   with the bill. */
function ticketFor(state, tableId) { return (state.kitchen || {})[tableId] || null; }

function openTicket(state, tableId, byName) {
  if (!state.kitchen) state.kitchen = {};
  var t = state.kitchen[tableId];
  if (!t || t.status === 'served') {
    t = { status: 'new', placedAt: new Date().toISOString(), byName: byName || '' };
    state.kitchen[tableId] = t;
  }
  return t;
}

function setTicketStatus(state, tableId, status) {
  var t = ticketFor(state, tableId);
  if (t) t.status = status;
  return t;
}

function clearTicket(state, tableId) {
  if (state.kitchen) delete state.kitchen[tableId];
}

/* ---- Guest online orders ----
   A guest builds a cart on the menu page and places an order. Staff
   accept it from the waiter floor: dine-in orders merge into the
   table's running order; takeaway orders get their own kitchen
   ticket under the key 'tk-<orderId>'. */
function newOrderRef(existing) {
  var ref;
  do { ref = 'ORD-' + Math.floor(1000 + Math.random() * 9000); }
  while (existing.some(function (o) { return o.ref === ref; }));
  return ref;
}

function priceOrderLines(state, lines) {
  return (lines || []).map(function (l) {
    var item = menuItem(state, l.itemId);
    return { name: item ? item.name : '(removed dish)', price: item ? item.price : 0, qty: l.qty };
  });
}

function onlineOrderTotal(state, order) {
  return computeBill(priceOrderLines(state, order.lines), 0).total;
}

function orderTotal(state, tableId) {
  return computeBill(pricedLines(state, tableId), state.discounts[tableId] || 0).total;
}

/* Node export for the logic tests; harmless in the browser. */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    TAX_RATE: TAX_RATE, SEED_MENU: SEED_MENU, SEED_TABLES: SEED_TABLES,
    CATEGORIES: CATEGORIES, lineTotal: lineTotal, orderSubtotal: orderSubtotal,
    computeBill: computeBill, popularItems: popularItems, billsOn: billsOn,
    formatRs: formatRs, todayStr: todayStr, newBookingRef: newBookingRef,
    revenueByDay: revenueByDay, revenueByCategory: revenueByCategory,
    averageOrderValue: averageOrderValue, SEED_STAFF: SEED_STAFF,
    hhmmToMin: hhmmToMin, shiftMinutes: shiftMinutes,
    hasShiftConflict: hasShiftConflict, shiftsOn: shiftsOn,
    addDaysStr: addDaysStr, weekStartStr: weekStartStr,
    staffWeekHours: staffWeekHours, staffById: staffById,
    seedState: seedState, loadState: loadState, pricedLines: pricedLines, orderTotal: orderTotal,
    tableStatus: tableStatus, ticketFor: ticketFor, openTicket: openTicket,
    setTicketStatus: setTicketStatus, clearTicket: clearTicket,
    newOrderRef: newOrderRef, priceOrderLines: priceOrderLines,
    onlineOrderTotal: onlineOrderTotal,
    SEED_INGREDIENTS: SEED_INGREDIENTS, SEED_SUPPLIERS: SEED_SUPPLIERS,
    ingredientById: ingredientById, supplierById: supplierById,
    lowStockItems: lowStockItems, stockValue: stockValue,
    newPurchaseOrderRef: newPurchaseOrderRef, purchaseOrderTotal: purchaseOrderTotal,
    newPurchaseOrder: newPurchaseOrder, receivePurchaseOrder: receivePurchaseOrder,
    setStockCount: setStockCount,
    SEED_RECIPES: SEED_RECIPES, recipeFor: recipeFor,
    dishCost: dishCost, dishMargin: dishMargin,
    costingReport: costingReport, thinMarginDishes: thinMarginDishes,
    setRecipe: setRecipe
  };
}
