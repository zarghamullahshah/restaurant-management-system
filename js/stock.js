/* The Copper Kitchen — stock room page (manager). */

'use strict';

var state = loadState();

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderStock() {
  var low = lowStockItems(state);
  document.getElementById('stock-value').textContent = formatRs(stockValue(state));
  document.getElementById('low-summary').textContent = low.length
    ? low.length + (low.length === 1 ? ' item is' : ' items are') + ' at or below the reorder level.'
    : '';
  document.getElementById('low-list').innerHTML = low.map(function (g) {
    return '<li>' + esc(g.name) + ' — ' + g.onHand + ' ' + g.unit + ' left (reorder at ' + g.lowAt + ')</li>';
  }).join('');
  document.getElementById('low-empty').hidden = low.length > 0;

  document.getElementById('stock-body').innerHTML = state.ingredients.map(function (g) {
    var isLow = g.onHand <= g.lowAt;
    var sup = supplierById(state, g.supplierId);
    return '<tr><td><strong>' + esc(g.name) + '</strong></td>' +
      '<td>' + g.onHand + ' ' + g.unit + '</td><td>' + g.lowAt + ' ' + g.unit + '</td>' +
      '<td><span class="pill ' + (isLow ? 'pill-low' : 'pill-ok') + '">' + (isLow ? 'Low' : 'OK') + '</span></td>' +
      '<td>' + formatRs(g.onHand * g.costPerUnit) + '</td>' +
      '<td>' + esc(sup ? sup.name : '—') + '</td>' +
      '<td><span class="count-cell"><input type="number" min="0" step="1" value="' + g.onHand + '" data-count-for="' + g.id + '" aria-label="Count for ' + esc(g.name) + '">' +
      '<button class="btn btn-ghost" data-set-count="' + g.id + '">Set</button></span></td></tr>';
  }).join('');

  document.getElementById('po-body').innerHTML = state.purchaseOrders.slice().reverse().map(function (po) {
    var sup = supplierById(state, po.supplierId);
    var lines = po.lines.map(function (l) {
      var g = ingredientById(state, l.ingredientId);
      return g ? g.name + ' × ' + l.qty + ' ' + g.unit : l.ingredientId;
    }).join(', ');
    var when = new Date(po.orderedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    return '<tr><td><strong>' + po.ref + '</strong><br><span class="sub">' + when + '</span></td>' +
      '<td>' + esc(sup ? sup.name : '—') + '</td><td>' + esc(lines) + '</td>' +
      '<td><strong>' + formatRs(po.total) + '</strong></td>' +
      '<td><span class="pill ' + (po.status === 'received' ? 'pill-ok' : 'pill-busy') + '">' + po.status + '</span></td>' +
      '<td>' + (po.status === 'ordered'
        ? '<button class="btn btn-green" data-receive="' + po.id + '">Receive</button>' : '') + '</td></tr>';
  }).join('');
  document.getElementById('po-empty').hidden = state.purchaseOrders.length > 0;
}

function poLineRow() {
  var wrap = document.createElement('div');
  wrap.className = 'po-line';
  wrap.innerHTML = '<div class="field"><label>Ingredient</label><select class="po-ingredient">' +
    state.ingredients.map(function (g) {
      return '<option value="' + g.id + '">' + esc(g.name) + ' (' + formatRs(g.costPerUnit) + '/' + g.unit + ')</option>';
    }).join('') + '</select></div>' +
    '<div class="field qty"><label>Qty</label><input type="number" class="po-qty" min="1" step="1" value="10"></div>' +
    '<button type="button" class="btn btn-ghost po-remove">Remove</button>';
  wrap.querySelector('.po-remove').addEventListener('click', function () {
    if (document.querySelectorAll('.po-line').length > 1) { wrap.remove(); updatePoTotal(); }
  });
  wrap.querySelector('.po-qty').addEventListener('input', updatePoTotal);
  wrap.querySelector('.po-ingredient').addEventListener('change', updatePoTotal);
  return wrap;
}

function updatePoTotal() {
  var lines = [];
  document.querySelectorAll('.po-line').forEach(function (row) {
    lines.push({
      ingredientId: row.querySelector('.po-ingredient').value,
      qty: parseInt(row.querySelector('.po-qty').value, 10) || 0
    });
  });
  document.getElementById('po-total').textContent = formatRs(purchaseOrderTotal(state, lines));
}

document.getElementById('po-supplier').innerHTML = state.suppliers.map(function (s) {
  return '<option value="' + s.id + '">' + esc(s.name) + ' — ' + esc(s.supplies) + '</option>';
}).join('');
document.getElementById('po-lines').appendChild(poLineRow());
updatePoTotal();

document.getElementById('stock-body').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-set-count]');
  if (!btn) return;
  var input = document.querySelector('[data-count-for="' + btn.getAttribute('data-set-count') + '"]');
  var next = setStockCount(state, btn.getAttribute('data-set-count'), input.value);
  if (next === null) return;
  saveState(state);
  renderStock();
  toast('Count updated');
});

document.getElementById('po-body').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-receive]');
  if (!btn) return;
  if (receivePurchaseOrder(state, btn.getAttribute('data-receive'))) {
    saveState(state);
    renderStock();
    toast('Order received — shelves updated');
  }
});

document.getElementById('po-form').addEventListener('submit', function (e) {
  e.preventDefault();
  var lines = [];
  document.querySelectorAll('.po-line').forEach(function (row) {
    lines.push({
      ingredientId: row.querySelector('.po-ingredient').value,
      qty: parseInt(row.querySelector('.po-qty').value, 10) || 0
    });
  });
  var po = newPurchaseOrder(state, document.getElementById('po-supplier').value, lines);
  if (!po) { toast('Add at least one line with a quantity'); return; }
  saveState(state);
  renderStock();
  document.getElementById('po-lines').innerHTML = '';
  document.getElementById('po-lines').appendChild(poLineRow());
  updatePoTotal();
  toast('Order ' + po.ref + ' placed — ' + formatRs(po.total));
});

document.getElementById('po-lines').insertAdjacentHTML('afterend',
  '<button type="button" class="btn btn-ghost" id="po-add-line" style="margin-bottom:14px">+ Add another line</button>');
document.getElementById('po-add-line').addEventListener('click', function () {
  document.getElementById('po-lines').appendChild(poLineRow());
  updatePoTotal();
});

renderStock();
