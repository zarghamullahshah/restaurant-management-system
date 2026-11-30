/* The Copper Kitchen — dish costing page (manager). */

'use strict';

var state = loadState();

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function statusPill(pct) {
  if (pct >= 50) return '<span class="pill pill-ok">Healthy</span>';
  if (pct >= 30) return '<span class="pill pill-busy">Watch</span>';
  return '<span class="pill pill-low">Thin</span>';
}

function renderCosting() {
  var report = costingReport(state);
  var avg = report.length
    ? Math.round(report.reduce(function (s, r) { return s + r.marginPct; }, 0) / report.length)
    : 0;
  document.getElementById('avg-margin').textContent = report.length ? avg + '%' : '—';
  document.getElementById('thin-dish').textContent = report.length
    ? report[0].name + ' (' + report[0].marginPct + '%)' : '—';

  var watch = thinMarginDishes(state, 30);
  document.getElementById('watch-list').innerHTML = watch.map(function (r) {
    return '<li><strong>' + esc(r.name) + '</strong> — costs ' + formatRs(r.cost) +
      ', sells for ' + formatRs(r.price) + ', keeps ' + formatRs(r.marginRs) +
      ' (' + r.marginPct + '%)</li>';
  }).join('');
  document.getElementById('watch-empty').hidden = watch.length > 0;

  document.getElementById('cost-body').innerHTML = report.map(function (r) {
    return '<tr><td><strong>' + esc(r.name) + '</strong></td>' +
      '<td>' + esc(r.category) + '</td>' +
      '<td>' + formatRs(r.cost) + '</td>' +
      '<td>' + formatRs(r.price) + '</td>' +
      '<td>' + formatRs(r.marginRs) + '</td>' +
      '<td>' + r.marginPct + '%</td>' +
      '<td>' + statusPill(r.marginPct) + '</td></tr>';
  }).join('');

  var nocost = state.menu.filter(function (dish) { return dishCost(state, dish.id) === null; });
  document.getElementById('nocost-note').textContent = nocost.length
    ? 'No recipe yet: ' + nocost.map(function (d) { return d.name; }).join(', ') +
      ' — add one below once the ingredients are stocked.'
    : 'Every dish on the menu has a recipe.';
}

/* ---- recipe editor ---- */

var editorDishId = null;

function fillDishSelect() {
  var sel = document.getElementById('recipe-dish');
  sel.innerHTML = state.menu.map(function (dish) {
    return '<option value="' + dish.id + '">' + esc(dish.name) + ' — ' + formatRs(dish.price) + '</option>';
  }).join('');
}

function fillIngredientSelect() {
  var sel = document.getElementById('add-ingredient');
  sel.innerHTML = state.ingredients.map(function (g) {
    return '<option value="' + g.id + '">' + esc(g.name) + ' (' + formatRs(g.costPerUnit) + ' / ' + esc(g.unit) + ')</option>';
  }).join('');
}

function renderEditor() {
  var dish = state.menu.find(function (d) { return d.id === editorDishId; });
  if (!dish) return;
  var lines = recipeFor(state, dish.id) || [];
  document.getElementById('recipe-lines').innerHTML = lines.length ? lines.map(function (l, i) {
    var g = ingredientById(state, l.ingredientId);
    return '<div class="field"><label>' + esc(g ? g.name : l.ingredientId) + ' (' + esc(g ? g.unit : '') + ' per serving)</label>' +
      '<span class="count-cell"><input type="number" min="0.01" step="0.01" value="' + l.qty + '" data-line-qty="' + i + '" aria-label="Quantity for ' + esc(g ? g.name : l.ingredientId) + '">' +
      '<button class="btn btn-ghost" type="button" data-remove-line="' + i + '">Remove</button></span></div>';
  }).join('') : '<p class="sub">No recipe yet — add the ingredients one serving uses.</p>';
  var m = dishMargin(state, dish.id);
  document.getElementById('recipe-cost').textContent = m
    ? 'One serving costs ' + formatRs(m.cost) + ' and sells for ' + formatRs(m.price) +
      ' — margin ' + formatRs(m.marginRs) + ' (' + m.marginPct + '%).'
    : 'No recipe yet, so this dish has no cost.';
}

document.getElementById('recipe-dish').addEventListener('change', function (e) {
  editorDishId = e.target.value;
  renderEditor();
});

document.getElementById('add-line').addEventListener('click', function () {
  var dish = state.menu.find(function (d) { return d.id === editorDishId; });
  if (!dish) return;
  var lines = (recipeFor(state, dish.id) || []).slice();
  var ingId = document.getElementById('add-ingredient').value;
  var qty = Number(document.getElementById('add-qty').value);
  if (!ingId || !(qty > 0)) return;
  if (lines.some(function (l) { return l.ingredientId === ingId; })) return; // already in the recipe
  lines.push({ ingredientId: ingId, qty: qty });
  if (setRecipe(state, dish.id, lines)) { saveState(state); renderEditor(); }
});

document.getElementById('recipe-lines').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-remove-line]');
  if (!btn) return;
  var lines = (recipeFor(state, editorDishId) || []).slice();
  lines.splice(Number(btn.getAttribute('data-remove-line')), 1);
  if (setRecipe(state, editorDishId, lines)) { saveState(state); renderEditor(); }
});

document.getElementById('recipe-form').addEventListener('submit', function (e) {
  e.preventDefault();
  var lines = (recipeFor(state, editorDishId) || []).slice();
  document.querySelectorAll('[data-line-qty]').forEach(function (input, i) {
    if (lines[i]) lines[i].qty = Number(input.value);
  });
  if (setRecipe(state, editorDishId, lines)) {
    saveState(state);
    renderEditor();
    renderCosting();
  }
});

fillDishSelect();
fillIngredientSelect();
editorDishId = state.menu.length ? state.menu[0].id : null;
renderEditor();
renderCosting();
