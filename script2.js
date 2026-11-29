/* VELIRRA POS — script2.js (Part 2: Inventory, Expenses, Orders, Analytics) */

// ─────────────────────────────────────────────
// 18. INVENTORY TAB
// ─────────────────────────────────────────────
function refreshInventoryTab() {
  renderInventoryStats();
  renderInventoryTable('');
  renderStockByCategory();
  renderExpenseTable();
  renderExpenseBreakdown();
  populateAdjProductSelect();
}

function renderInventoryStats() {
  var total = menuItems.length;
  var inStock = 0, lowStock = 0, outStock = 0, invValue = 0;
  for (var i = 0; i < menuItems.length; i++) {
    var item = menuItems[i];
    var stk = 0;
    if (item.sizes && item.sizes.length) {
      for (var s = 0; s < item.sizes.length; s++) {
        stk += num(item.sizes[s].stock);
        invValue += num(item.sizes[s].stock) * num(item.sizes[s].cost || item.cost);
      }
    } else {
      stk = num(item.stock);
      invValue += stk * num(item.cost);
    }
    if (stk === 0)      outStock++;
    else if (stk <= 5)  lowStock++;
    else                inStock++;
  }
  setElText('statTotalProducts',  total);
  setElText('statInStock',        inStock);
  setElText('statLowStock',       lowStock);
  setElText('statOutStock',       outStock);
  setElText('statInventoryValue', CFG.currency + ' ' + fmt(invValue));
}

function renderInventoryTable(filter) {
  var tbody = el('inventoryTableBody');
  if (!tbody) return;
  var search = str(filter || getVal('invSearch')).toLowerCase();
  var html = '';

  for (var i = 0; i < menuItems.length; i++) {
    var item = menuItems[i];
    if (search && item.name.toLowerCase().indexOf(search) === -1 &&
        (item.brand || '').toLowerCase().indexOf(search) === -1) continue;

    var catObj = null;
    for (var c = 0; c < categories.length; c++) {
      if (categories[c].id === item.category) { catObj = categories[c]; break; }
    }
    var catName  = catObj ? catObj.name  : item.category;
    var catColor = catObj ? catObj.color : 'jade';
    var catIcon  = catObj ? catObj.icon  : 'fa-spray-can';
    var catHtml  = '<span class="cat-pill cat-' + catColor + '"><i class="fas ' + catIcon + '"></i> ' + catName + '</span>';

    // Actions are only on the first row of each product (rowspan)
    var actionHtml =
      '<button class="btn-icon-sm" onclick="editFromInv(\'' + item.id + '\')" title="Edit"><i class="fas fa-edit"></i></button> ' +
      '<button class="btn-icon-sm danger" onclick="deleteFromInv(\'' + item.id + '\')" title="Delete"><i class="fas fa-trash"></i></button>';

    if (item.sizes && item.sizes.length > 0) {
      // One row per size
      var rowCount = item.sizes.length;
      for (var s = 0; s < rowCount; s++) {
        var sz     = item.sizes[s];
        var stk    = num(sz.stock);
        var price  = num(sz.price);
        var cost   = num(sz.cost);
        var margin = price > 0 ? ((price - cost) / price * 100).toFixed(1) : '0.0';
        var statusHtml = stk === 0 ? '<span class="status-pill out">Out of Stock</span>'
                       : stk <= 5 ? '<span class="status-pill low">Low Stock</span>'
                       :             '<span class="status-pill in">In Stock</span>';

        html += '<tr>';

        if (s === 0) {
          // Product name + brand spans all size rows
          html += '<td rowspan="' + rowCount + '" style="vertical-align:middle;">';
          html += '<div style="font-weight:600;">' + item.name + '</div>';
          if (item.brand) html += '<div style="font-size:11px;color:var(--gray-400);">' + item.brand + '</div>';
          html += '</td>';
          // Category spans all rows
          html += '<td rowspan="' + rowCount + '" style="vertical-align:middle;">' + catHtml + '</td>';
        }

        html += '<td><span style="display:inline-block;padding:2px 8px;background:var(--jade-soft);color:var(--jade-dark);border-radius:4px;font-size:12px;font-weight:600;">' + sz.label + '</span></td>';
        html += '<td>' + CFG.currency + ' ' + fmt(price) + '</td>';
        html += '<td>' + CFG.currency + ' ' + fmt(cost)  + '</td>';
        html += '<td>' + margin + '%</td>';
        html += '<td><strong>' + stk + '</strong></td>';
        html += '<td>' + statusHtml + '</td>';

        if (s === 0) {
          // Restock + edit + delete span all rows
          html += '<td rowspan="' + rowCount + '" style="vertical-align:middle;">';
          html += '<button class="btn-icon-sm" onclick="openRestockModal(\'' + item.id + '\')" title="Restock"><i class="fas fa-plus-circle"></i></button> ';
          html += actionHtml;
          html += '</td>';
        }

        html += '</tr>';
      }
    } else {
      // Single-price product — one row
      var stk    = num(item.stock);
      var price  = num(item.price);
      var cost   = num(item.cost);
      var margin = price > 0 ? ((price - cost) / price * 100).toFixed(1) : '0.0';
      var statusHtml = stk === 0 ? '<span class="status-pill out">Out of Stock</span>'
                     : stk <= 5 ? '<span class="status-pill low">Low Stock</span>'
                     :             '<span class="status-pill in">In Stock</span>';

      html += '<tr>';
      html += '<td><div style="font-weight:600;">' + item.name + '</div>';
      if (item.brand) html += '<div style="font-size:11px;color:var(--gray-400);">' + item.brand + '</div>';
      html += '</td>';
      html += '<td>' + catHtml + '</td>';
      html += '<td><span style="font-size:12px;color:var(--gray-400);">Single</span></td>';
      html += '<td>' + CFG.currency + ' ' + fmt(price) + '</td>';
      html += '<td>' + CFG.currency + ' ' + fmt(cost)  + '</td>';
      html += '<td>' + margin + '%</td>';
      html += '<td><strong>' + stk + '</strong></td>';
      html += '<td>' + statusHtml + '</td>';
      html += '<td>';
      html += '<button class="btn-icon-sm" onclick="openRestockModal(\'' + item.id + '\')" title="Restock"><i class="fas fa-plus-circle"></i></button> ';
      html += actionHtml;
      html += '</td>';
      html += '</tr>';
    }
  }

  if (!html) html = '<tr><td colspan="9" style="text-align:center;color:var(--gray-400);padding:24px;">No products found.</td></tr>';
  tbody.innerHTML = html;
}

function filterInventoryTable() {
  renderInventoryTable(getVal('invSearch'));
}

function editFromInv(id) {
  var item = null;
  for (var i = 0; i < menuItems.length; i++) {
    if (menuItems[i].id === id) { item = menuItems[i]; break; }
  }
  if (!item) return;
  switchMainTab('pos');
  setTimeout(function () { openItemAdder(item); }, 100);
}

function deleteFromInv(id) {
  if (!confirm('Delete this product?')) return;
  menuItems = menuItems.filter(function (m) { return m.id !== id; });
  saveToStorage();
  sheetPost('deleteProduct', { id: id });
  renderInventoryTable('');
  renderInventoryStats();
  renderStockByCategory();
  renderMenu();
  updateUI();
  renderCategories();
  showToast('Product deleted', 'success');
  setTimeout(startupSync, 2000);
}

function renderStockByCategory() {
  var cont = el('stockByCat');
  if (!cont) return;
  var catStock = {};
  for (var i = 0; i < menuItems.length; i++) {
    var item = menuItems[i];
    var stk = 0;
    if (item.sizes && item.sizes.length) {
      for (var s = 0; s < item.sizes.length; s++) stk += num(item.sizes[s].stock);
    } else {
      stk = num(item.stock);
    }
    if (!catStock[item.category]) catStock[item.category] = { count: 0, stock: 0 };
    catStock[item.category].count++;
    catStock[item.category].stock += stk;
  }
  var html = '';
  for (var catId in catStock) {
    var catObj = null;
    for (var c = 0; c < categories.length; c++) {
      if (categories[c].id === catId) { catObj = categories[c]; break; }
    }
    var catName  = catObj ? catObj.name  : catId;
    var catColor = catObj ? catObj.color : 'jade';
    var catIcon  = catObj ? catObj.icon  : 'fa-spray-can';
    html += '<div class="stock-cat-row">';
    html += '<span class="cat-icon-sm cat-' + catColor + '"><i class="fas ' + catIcon + '"></i></span>';
    html += '<span class="cat-row-name">' + catName + '</span>';
    html += '<span class="cat-row-count">' + catStock[catId].count + ' products</span>';
    html += '<span class="cat-row-stock">' + catStock[catId].stock + ' units</span>';
    html += '</div>';
  }
  cont.innerHTML = html || '<p style="color:var(--gray-400);font-size:12px;">No data.</p>';
}

function populateAdjProductSelect() {
  var sel = el('adjProduct');
  if (!sel) return;
  sel.innerHTML = '<option value="">Select product / size…</option>';
  for (var i = 0; i < menuItems.length; i++) {
    var item = menuItems[i];
    if (item.sizes && item.sizes.length > 0) {
      // One option per size: value = "productId::sizeKey"
      for (var s = 0; s < item.sizes.length; s++) {
        var sz  = item.sizes[s];
        var opt = document.createElement('option');
        opt.value       = item.id + '::' + sz.key;
        opt.textContent = item.name + (item.brand ? ' — ' + item.brand : '') + ' [' + sz.label + '] (stock: ' + (sz.stock || 0) + ')';
        sel.appendChild(opt);
      }
    } else {
      var opt2 = document.createElement('option');
      opt2.value       = item.id + '::single';
      opt2.textContent = item.name + (item.brand ? ' — ' + item.brand : '') + ' (stock: ' + (item.stock || 0) + ')';
      sel.appendChild(opt2);
    }
  }
}

function applyStockAdjustment() {
  var selVal = getVal('adjProduct');
  var amount = num(getVal('adjAmount'));
  var mode   = getVal('adjMode');
  if (!selVal) { showToast('Select a product', 'warning'); return; }
  if (!amount && mode !== 'set') { showToast('Enter an amount', 'warning'); return; }

  var parts   = selVal.split('::');
  var prodId  = parts[0];
  var sizeKey = parts[1] || 'single';

  var found = false;
  for (var i = 0; i < menuItems.length; i++) {
    if (menuItems[i].id !== prodId) continue;
    var item = menuItems[i];

    if (sizeKey !== 'single' && item.sizes && item.sizes.length) {
      // Update the specific size
      for (var s = 0; s < item.sizes.length; s++) {
        if (item.sizes[s].key === sizeKey) {
          var cur = num(item.sizes[s].stock);
          if (mode === 'add')      item.sizes[s].stock = cur + amount;
          else if (mode === 'set') item.sizes[s].stock = amount;
          else if (mode === 'sub') item.sizes[s].stock = Math.max(0, cur - amount);
          found = true;
          break;
        }
      }
    } else {
      var cur2 = num(item.stock);
      if (mode === 'add')      item.stock = cur2 + amount;
      else if (mode === 'set') item.stock = amount;
      else if (mode === 'sub') item.stock = Math.max(0, cur2 - amount);
      found = true;
    }

    // Push to sheet — use setStock for set/sub, restockProduct for add
    if (found) {
      if (mode === 'add') {
        sheetPost('restockProduct', { id: prodId, restocks: [{ key: sizeKey, qty: amount }] });
      } else {
        // For set/sub, resend the whole product with updated sizes/stock
        var sizeTypeVal = (item.sizes && item.sizes.length > 0)
          ? (item.sizes[0].key === '30ml' || item.sizes[0].key === '50ml' || item.sizes[0].key === '100ml' ? 'ml' : 'custom')
          : 'none';
        sheetPost('updateProduct', {
          id: item.id, name: item.name, brand: item.brand, category: item.category,
          price: item.price, cost: item.cost, stock: item.stock,
          description: item.description, sizes: JSON.stringify(item.sizes || []),
          sizeType: sizeTypeVal, image: item.image || ''
        });
      }
    }
    break;
  }

  if (!found) { showToast('Product not found', 'error'); return; }

  saveToStorage();
  renderInventoryTable('');
  renderInventoryStats();
  renderStockByCategory();
  populateAdjProductSelect();
  setVal('adjAmount', '');
  setVal('adjProduct', '');
  showToast('Stock adjusted', 'success');
}

// ─────────────────────────────────────────────
// 19. EXPENSES
// ─────────────────────────────────────────────
function openAddExpense() {
  var today = new Date().toISOString().slice(0, 10);
  setVal('expDate', today);
  setVal('expCategory', '');
  setVal('expDesc', '');
  setVal('expAmount', '');
  openModal('expenseModal');
}

function saveExpense(e) {
  e.preventDefault();
  var date = getVal('expDate');
  var cat  = getVal('expCategory');
  var desc = getVal('expDesc').trim();
  var amt  = num(getVal('expAmount'));
  if (!date || !cat || !desc || amt <= 0) {
    showToast('Fill in all expense fields', 'error');
    return;
  }
  var exp = {
    id:          'EXP-' + Date.now(),
    date:        date,
    category:    cat,
    description: desc,
    amount:      amt
  };
  expenses.push(exp);
  saveToStorage();
  sheetPost('addExpense', exp);
  renderExpenseTable();
  renderExpenseBreakdown();
  closeModal('expenseModal');
  showToast('Expense saved', 'success');
}

function renderExpenseTable() {
  var tbody = el('expenseTableBody');
  if (!tbody) return;
  var sorted = expenses.slice().sort(function (a, b) { return b.date > a.date ? 1 : -1; });
  var now = new Date();
  var thisMonth = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  var monthTotal = 0;
  var html = '';
  for (var i = 0; i < sorted.length; i++) {
    var ex = sorted[i];
    if (ex.date && ex.date.slice(0, 7) === thisMonth) monthTotal += num(ex.amount);
    html += '<tr>';
    html += '<td>' + ex.date + '</td>';
    html += '<td><span class="cat-tag">' + ex.category + '</span></td>';
    html += '<td>' + ex.description + '</td>';
    html += '<td>' + CFG.currency + ' ' + fmt(ex.amount) + '</td>';
    html += '<td><button class="btn-icon-sm danger" onclick="deleteExpense(\'' + ex.id + '\')" title="Delete"><i class="fas fa-trash"></i></button></td>';
    html += '</tr>';
  }
  if (!html) html = '<tr><td colspan="5" style="text-align:center;color:var(--gray-400);padding:24px;">No expenses recorded.</td></tr>';
  tbody.innerHTML = html;
  setElText('expTotalMonth', CFG.currency + ' ' + fmt(monthTotal));
}

function deleteExpense(id) {
  if (!confirm('Delete this expense?')) return;
  expenses = expenses.filter(function (ex) { return ex.id !== id; });
  saveToStorage();
  sheetPost('deleteExpense', { id: id });
  renderExpenseTable();
  renderExpenseBreakdown();
  showToast('Expense deleted', 'success');
  setTimeout(startupSync, 2000);
}

function renderExpenseBreakdown() {
  var cont = el('expBreakdown');
  if (!cont) return;
  var grouped = {};
  var total = 0;
  for (var i = 0; i < expenses.length; i++) {
    var cat = expenses[i].category || 'Other';
    if (!grouped[cat]) grouped[cat] = 0;
    grouped[cat] += num(expenses[i].amount);
    total += num(expenses[i].amount);
  }
  var html = '';
  for (var catName in grouped) {
    var pct = total > 0 ? (grouped[catName] / total * 100).toFixed(1) : '0';
    html += '<div class="exp-break-row">';
    html += '<span class="exp-break-label">' + catName + '</span>';
    html += '<div class="exp-break-bar-wrap"><div class="exp-break-bar" style="width:' + pct + '%;"></div></div>';
    html += '<span class="exp-break-amt">' + CFG.currency + ' ' + fmt(grouped[catName]) + '</span>';
    html += '</div>';
  }
  cont.innerHTML = html || '<p style="color:var(--gray-400);font-size:12px;">No expenses yet.</p>';
}

// ─────────────────────────────────────────────
// 20. ORDER TRACKING
// ─────────────────────────────────────────────
function refreshOrdersTab() {
  renderOrdersKPIs();
  renderOrdersTable(orders);
  populateOrderProductSelect();
}

function renderOrdersKPIs() {
  var pending = 0, processing = 0, dispatched = 0, delivered = 0, cancelled = 0, pendingCOD = 0;
  for (var i = 0; i < orders.length; i++) {
    var o = orders[i];
    if      (o.status === 'pending')    pending++;
    else if (o.status === 'processing') processing++;
    else if (o.status === 'dispatched') dispatched++;
    else if (o.status === 'delivered')  delivered++;
    else if (o.status === 'cancelled')  cancelled++;

    // Pending COD = COD-type orders that are not yet delivered or cancelled
    // Also include walk-in POS orders that are still pending (not yet confirmed paid)
    var isPendingPayment = (o.status !== 'delivered' && o.status !== 'cancelled');
    var isCOD = (o.type === 'cod') || (o.type === 'walkin' && o.status === 'pending');
    if (isPendingPayment && isCOD) {
      pendingCOD += num(o.total);
    }
  }
  setElText('kpiPending',    pending);
  setElText('kpiProcessing', processing);
  setElText('kpiDispatched', dispatched);
  setElText('kpiDelivered',  delivered);
  setElText('kpiCancelled',  cancelled);
  setElText('kpiPendingCOD', CFG.currency + ' ' + fmt(pendingCOD));
}

function renderOrdersTable(list) {
  var tbody = el('ordersTableBody');
  if (!tbody) return;
  var sorted = list.slice().sort(function (a, b) { return b.date > a.date ? 1 : -1; });
  var html = '';
  for (var i = 0; i < sorted.length; i++) {
    var o = sorted[i];
    var itemsSummary = '';
    if (o.items && o.items.length) {
      var names = [];
      for (var j = 0; j < o.items.length && j < 2; j++) {
        names.push(o.items[j].name + (o.items[j].sizeLabel ? ' (' + o.items[j].sizeLabel + ')' : '') + ' x' + o.items[j].qty);
      }
      itemsSummary = names.join(', ');
      if (o.items.length > 2) itemsSummary += ' +' + (o.items.length - 2) + ' more';
    }

    var isCancelled = (o.status === 'cancelled');
    var totalHtml = isCancelled
      ? '<span style="text-decoration:line-through;color:var(--gray-400);">' + CFG.currency + ' ' + fmt(o.total) + '</span>'
      : CFG.currency + ' ' + fmt(o.total);

    var typeColors = { cod: 'orange', prepaid: 'teal', walkin: 'jade' };
    var typeColor = typeColors[o.type] || 'jade';
    var typePill = '<span class="type-pill ' + typeColor + '">' + (o.type || '').toUpperCase() + '</span>';
    var posBadge = o.fromPOS ? ' <span class="pos-badge">POS</span>' : '';

    var statusOptions = ['pending','processing','dispatched','delivered','cancelled'];
    var statusSelect = '<select class="status-inline" onchange="quickUpdateStatus(\'' + o.id + '\',this.value)">';
    for (var s = 0; s < statusOptions.length; s++) {
      statusSelect += '<option value="' + statusOptions[s] + '"' + (o.status === statusOptions[s] ? ' selected' : '') + '>' + statusOptions[s].charAt(0).toUpperCase() + statusOptions[s].slice(1) + '</option>';
    }
    statusSelect += '</select>';

    html += '<tr>';
    html += '<td><span style="font-family:monospace;font-size:12px;">' + o.id + '</span></td>';
    html += '<td>' + (o.date || '') + '</td>';
    html += '<td>' + o.customerName + posBadge + '</td>';
    html += '<td>' + (o.phone || '') + '</td>';
    html += '<td>' + (o.city  || '') + '</td>';
    html += '<td style="font-size:12px;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + itemsSummary + '">' + itemsSummary + '</td>';
    html += '<td>' + totalHtml + '</td>';
    html += '<td>' + typePill + '</td>';
    html += '<td>' + statusSelect + '</td>';
    html += '<td>';
    html += '<button class="btn-icon-sm" onclick="viewOrderDetail(\'' + o.id + '\')" title="View"><i class="fas fa-eye"></i></button> ';
    html += '<button class="btn-icon-sm" onclick="editOrder(\'' + o.id + '\')" title="Edit"><i class="fas fa-edit"></i></button> ';
    html += '<button class="btn-icon-sm danger" onclick="deleteOrder(\'' + o.id + '\')" title="Delete"><i class="fas fa-trash"></i></button>';
    html += '</td>';
    html += '</tr>';
  }
  if (!html) html = '<tr><td colspan="10" style="text-align:center;color:var(--gray-400);padding:24px;">No orders found.</td></tr>';
  tbody.innerHTML = html;
}

function filterOrders() {
  var search     = getVal('orderSearch').toLowerCase();
  var statusF    = getVal('orderStatusFilter');
  var typeF      = getVal('orderTypeFilter');
  var dateFrom   = getVal('orderDateFrom');
  var dateTo     = getVal('orderDateTo');

  var filtered = orders.filter(function (o) {
    if (statusF !== 'all' && o.status !== statusF) return false;
    if (typeF   !== 'all' && o.type   !== typeF)   return false;
    if (dateFrom && o.date < dateFrom) return false;
    if (dateTo   && o.date > dateTo)   return false;
    if (search) {
      var haystack = (o.id + ' ' + o.customerName + ' ' + (o.phone || '')).toLowerCase();
      if (haystack.indexOf(search) === -1) return false;
    }
    return true;
  });
  renderOrdersTable(filtered);
}

function openAddOrder() {
  setVal('orderEditId', '');
  el('orderModalTitle').innerHTML = '<i class="fas fa-plus"></i> New Order';
  setVal('ordCustomerName', '');
  setVal('ordPhone',    '');
  setVal('ordCity',     '');
  setVal('ordAddress',  '');
  setVal('ordDate',     new Date().toISOString().slice(0, 10));
  setVal('ordType',     'cod');
  setVal('ordStatus',   'pending');
  setVal('ordTracking', '');
  setVal('ordNotes',    '');
  setVal('ordDiscount', '0');
  setVal('ordShipping', '0');
  setElText('ordTotalDisplay', CFG.currency + ' 0.00');
  var list = el('orderItemsList');
  if (list) list.innerHTML = '';
  addOrderItemRow(null);
  openModal('orderModal');
}

function editOrder(id) {
  var order = null;
  for (var i = 0; i < orders.length; i++) {
    if (orders[i].id === id) { order = orders[i]; break; }
  }
  if (!order) return;
  setVal('orderEditId',     order.id);
  el('orderModalTitle').innerHTML = '<i class="fas fa-edit"></i> Edit Order';
  setVal('ordCustomerName', order.customerName);
  setVal('ordPhone',        order.phone);
  setVal('ordCity',         order.city);
  setVal('ordAddress',      order.address);
  setVal('ordDate',         order.date);
  setVal('ordType',         order.type);
  setVal('ordStatus',       order.status);
  setVal('ordTracking',     order.tracking);
  setVal('ordNotes',        order.notes);
  setVal('ordDiscount',     order.discount);
  setVal('ordShipping',     order.shipping);

  var list = el('orderItemsList');
  if (list) list.innerHTML = '';
  if (order.items && order.items.length) {
    for (var j = 0; j < order.items.length; j++) {
      addOrderItemRow(order.items[j]);
    }
  } else {
    addOrderItemRow(null);
  }
  calcOrderTotal();
  openModal('orderModal');
}

function saveOrder(e) {
  e.preventDefault();
  var custName = getVal('ordCustomerName').trim();
  var phone    = getVal('ordPhone').trim();
  if (!custName) { showToast('Customer name is required', 'error'); return; }
  if (!phone)    { showToast('Phone number is required', 'error'); return; }

  var rows = el('orderItemsList') ? el('orderItemsList').querySelectorAll('.order-item-row') : [];
  var items = [];
  for (var i = 0; i < rows.length; i++) {
    var prodSel = rows[i].querySelector('.ord-item-product');
    var qtySel  = rows[i].querySelector('.ord-item-qty');
    var priceSel = rows[i].querySelector('.ord-item-price');
    if (!prodSel || !prodSel.value) continue;
    var prodId = prodSel.value;
    var prodName = prodSel.options[prodSel.selectedIndex].text;
    var qty   = num(qtySel ? qtySel.value : 1) || 1;
    var price = num(priceSel ? priceSel.value : 0);
    items.push({ id: prodId, name: prodName, qty: qty, price: price, total: qty * price });
  }
  if (!items.length) { showToast('Add at least one item', 'error'); return; }

  var discount = num(getVal('ordDiscount'));
  var shipping = num(getVal('ordShipping'));
  var subtotal = 0;
  for (var j = 0; j < items.length; j++) subtotal += items[j].total;
  var total = Math.max(0, subtotal - discount + shipping);

  var editId = getVal('orderEditId');
  var isEdit = !!editId;
  var now    = new Date();
  var order  = {
    id:           isEdit ? editId : 'ORD-' + Date.now(),
    date:         getVal('ordDate'),
    customerName: custName,
    phone:        phone,
    city:         getVal('ordCity').trim(),
    address:      getVal('ordAddress').trim(),
    type:         getVal('ordType'),
    status:       getVal('ordStatus'),
    tracking:     getVal('ordTracking').trim(),
    notes:        getVal('ordNotes').trim(),
    items:        items,
    discount:     discount,
    shipping:     shipping,
    total:        total,
    createdAt:    isEdit ? '' : now.toISOString().replace('T', ' ').slice(0, 19),
    fromPOS:      false
  };

  if (isEdit) {
    for (var k = 0; k < orders.length; k++) {
      if (orders[k].id === editId) { orders[k] = order; break; }
    }
    sheetPost('updateOrder', order);
    showToast('Order updated', 'success');
  } else {
    orders.push(order);
    sheetPost('addOrder', {
      id: order.id, date: order.date, customerName: order.customerName,
      phone: order.phone, city: order.city, address: order.address,
      type: order.type, status: order.status, tracking: order.tracking,
      notes: order.notes, items: JSON.stringify(items),
      discount: order.discount, shipping: order.shipping, total: order.total,
      createdAt: order.createdAt, fromPOS: false
    });
    showToast('Order saved', 'success');
  }

  saveToStorage();
  renderOrdersKPIs();
  renderOrdersTable(orders);
  closeModal('orderModal');
}

function deleteOrder(id) {
  if (!confirm('Delete this order?')) return;
  orders = orders.filter(function (o) { return o.id !== id; });
  saveToStorage();
  sheetPost('deleteOrder', { id: id });
  renderOrdersKPIs();
  renderOrdersTable(orders);
  showToast('Order deleted', 'success');
  setTimeout(startupSync, 2000);
}

function quickUpdateStatus(id, status) {
  for (var i = 0; i < orders.length; i++) {
    if (orders[i].id === id) {
      orders[i].status = status;
      break;
    }
  }
  saveToStorage();
  sheetPost('updateOrderStatus', { id: id, status: status });
  renderOrdersKPIs();
}

var _orderItemRowCount = 0;
function addOrderItemRow(prefill) {
  var list = el('orderItemsList');
  if (!list) return;
  _orderItemRowCount++;

  if (_orderItemRowCount === 1 && list.children.length === 0) {
    var hdr = document.createElement('div');
    hdr.className = 'order-items-header';
    hdr.style.cssText = 'display:grid;grid-template-columns:2fr 60px 90px 80px 32px;gap:6px;font-size:11px;font-weight:600;color:var(--gray-500);margin-bottom:4px;padding:0 4px;';
    hdr.innerHTML = '<span>Product</span><span>Qty</span><span>Price</span><span>Line Total</span><span></span>';
    list.appendChild(hdr);
  }

  var row = document.createElement('div');
  row.className = 'order-item-row';
  row.style.cssText = 'display:grid;grid-template-columns:2fr 60px 90px 80px 32px;gap:6px;margin-bottom:6px;align-items:center;';

  var prodSelect = document.createElement('select');
  prodSelect.className = 'ord-item-product';
  prodSelect.style.cssText = 'font-size:12px;';
  prodSelect.innerHTML = '<option value="">Select product…</option>';
  for (var i = 0; i < menuItems.length; i++) {
    var opt = document.createElement('option');
    opt.value = menuItems[i].id;
    opt.setAttribute('data-price', menuItems[i].price);
    opt.textContent = menuItems[i].name + (menuItems[i].brand ? ' — ' + menuItems[i].brand : '');
    if (prefill && prefill.id === menuItems[i].id) opt.selected = true;
    prodSelect.appendChild(opt);
  }
  prodSelect.addEventListener('change', function () { onOrderItemSelect(this); calcOrderTotal(); });

  var qtyInput = document.createElement('input');
  qtyInput.type = 'number'; qtyInput.min = '1'; qtyInput.value = prefill ? prefill.qty : 1;
  qtyInput.className = 'ord-item-qty'; qtyInput.style.cssText = 'font-size:12px;';
  qtyInput.addEventListener('input', calcOrderTotal);

  var priceInput = document.createElement('input');
  priceInput.type = 'number'; priceInput.min = '0'; priceInput.step = '0.01';
  priceInput.value = prefill ? prefill.price : '';
  priceInput.className = 'ord-item-price'; priceInput.style.cssText = 'font-size:12px;';
  priceInput.addEventListener('input', calcOrderTotal);

  var lineTotal = document.createElement('input');
  lineTotal.type = 'text'; lineTotal.readOnly = true;
  lineTotal.value = prefill ? CFG.currency + ' ' + fmt(prefill.total) : '';
  lineTotal.className = 'ord-item-line'; lineTotal.style.cssText = 'font-size:12px;background:var(--gray-50);';

  var removeBtn = document.createElement('button');
  removeBtn.type = 'button'; removeBtn.innerHTML = '<i class="fas fa-times"></i>';
  removeBtn.className = 'btn-icon-sm danger';
  removeBtn.addEventListener('click', function () {
    list.removeChild(row);
    calcOrderTotal();
  });

  row.appendChild(prodSelect);
  row.appendChild(qtyInput);
  row.appendChild(priceInput);
  row.appendChild(lineTotal);
  row.appendChild(removeBtn);
  list.appendChild(row);
}

function onOrderItemSelect(sel) {
  var row = sel.parentNode;
  var priceInput = row.querySelector('.ord-item-price');
  if (!priceInput) return;
  var selectedOpt = sel.options[sel.selectedIndex];
  var price = selectedOpt ? num(selectedOpt.getAttribute('data-price')) : 0;
  priceInput.value = price;
  calcOrderTotal();
}

function calcOrderTotal() {
  var rows = el('orderItemsList') ? el('orderItemsList').querySelectorAll('.order-item-row') : [];
  var subtotal = 0;
  for (var i = 0; i < rows.length; i++) {
    var qty   = num(rows[i].querySelector('.ord-item-qty')   ? rows[i].querySelector('.ord-item-qty').value   : 0);
    var price = num(rows[i].querySelector('.ord-item-price') ? rows[i].querySelector('.ord-item-price').value : 0);
    var line  = qty * price;
    var ltEl  = rows[i].querySelector('.ord-item-line');
    if (ltEl) ltEl.value = CFG.currency + ' ' + fmt(line);
    subtotal += line;
  }
  var discount = num(getVal('ordDiscount'));
  var shipping = num(getVal('ordShipping'));
  var total = Math.max(0, subtotal - discount + shipping);
  setElText('ordTotalDisplay', CFG.currency + ' ' + fmt(total));
}

function populateOrderProductSelect() {
  // Rows are built dynamically via addOrderItemRow; this keeps any static selects updated.
}

function viewOrderDetail(id) {
  var order = null;
  for (var i = 0; i < orders.length; i++) {
    if (orders[i].id === id) { order = orders[i]; break; }
  }
  if (!order) return;

  var html = '';
  html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 20px;margin-bottom:16px;">';
  html += df('Order ID',    order.id);
  html += df('Date',        order.date);
  html += df('Customer',    order.customerName);
  html += df('Phone',       order.phone);
  html += df('City',        order.city);
  html += df('Address',     order.address);
  html += df('Type',        (order.type || '').toUpperCase());
  html += df('Status',      order.status ? order.status.charAt(0).toUpperCase() + order.status.slice(1) : '');
  html += df('Tracking',    order.tracking || '—');
  html += df('Created At',  order.createdAt || order.date);
  if (order.notes) html += df('Notes', order.notes);
  html += '</div>';

  html += '<table class="inv-table" style="margin-bottom:12px;">';
  html += '<thead><tr><th>Product</th><th>Size</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>';
  if (order.items && order.items.length) {
    for (var j = 0; j < order.items.length; j++) {
      var it = order.items[j];
      html += '<tr>';
      html += '<td>' + it.name + (it.brand ? ' <small style="color:var(--gray-400);">(' + it.brand + ')</small>' : '') + '</td>';
      html += '<td>' + (it.sizeLabel || '—') + '</td>';
      html += '<td>' + it.qty + '</td>';
      html += '<td>' + CFG.currency + ' ' + fmt(it.price) + '</td>';
      html += '<td>' + CFG.currency + ' ' + fmt(it.total) + '</td>';
      html += '</tr>';
    }
  }
  html += '</tbody></table>';

  var subtotal = 0;
  if (order.items) for (var k = 0; k < order.items.length; k++) subtotal += num(order.items[k].total);
  html += '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">';
  html += '<div style="font-size:13px;color:var(--gray-500);">Subtotal: <strong>' + CFG.currency + ' ' + fmt(subtotal) + '</strong></div>';
  if (order.discount) html += '<div style="font-size:13px;color:var(--gray-500);">Discount: <strong>- ' + CFG.currency + ' ' + fmt(order.discount) + '</strong></div>';
  if (order.shipping) html += '<div style="font-size:13px;color:var(--gray-500);">Shipping: <strong>' + CFG.currency + ' ' + fmt(order.shipping) + '</strong></div>';
  html += '<div style="font-size:16px;font-weight:700;color:var(--jade-dark);">Total: ' + CFG.currency + ' ' + fmt(order.total) + '</div>';
  html += '</div>';

  el('orderDetailBody').innerHTML = html;
  openModal('orderDetailModal');
}

function df(label, value) {
  return '<div style="margin-bottom:8px;"><span style="font-size:11px;color:var(--gray-400);display:block;">' + label + '</span><strong style="font-size:13px;">' + (value || '—') + '</strong></div>';
}

function printOrderDetail() {
  window.print();
}

// ─────────────────────────────────────────────
// 21. ANALYTICS
// ─────────────────────────────────────────────
function setDefaultAnalyticsDates() {
  var today = new Date().toISOString().slice(0, 10);
  setVal('analyticsFrom', today);
  setVal('analyticsTo',   today);
}

function setAnalyticsPeriod(period, btn) {
  analyticsPeriod = period;
  var btns = document.querySelectorAll('.period-btn');
  for (var i = 0; i < btns.length; i++) btns[i].classList.remove('active');
  if (btn) btn.classList.add('active');

  var now   = new Date();
  var today = now.toISOString().slice(0, 10);
  var from  = today;

  if (period === 'daily') {
    from = today;
  } else if (period === 'weekly') {
    var d = new Date(now);
    d.setDate(d.getDate() - 6);
    from = d.toISOString().slice(0, 10);
  } else if (period === 'monthly') {
    from = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-01';
  } else if (period === 'yearly') {
    from = now.getFullYear() + '-01-01';
  }

  setVal('analyticsFrom', from);
  setVal('analyticsTo',   today);
  refreshAnalytics();
}

function refreshAnalytics() {
  var from = getVal('analyticsFrom');
  var to   = getVal('analyticsTo');

  // Filter sales by date range
  var filteredSales = sales.filter(function (s) {
    var d = s.dateTime ? s.dateTime.slice(0, 10) : '';
    return d >= from && d <= to;
  });

  var filteredExpenses = expenses.filter(function (ex) {
    return ex.date >= from && ex.date <= to;
  });

  // Build lookup maps for order statuses linked to POS sales
  var deliveredSaleIds = {};
  var cancelledSaleIds = {};
  for (var i = 0; i < orders.length; i++) {
    var o = orders[i];
    if (o.saleId) {
      if (o.status === 'delivered')  deliveredSaleIds[o.saleId]  = true;
      if (o.status === 'cancelled')  cancelledSaleIds[o.saleId]  = true;
    }
  }

  // Analytics only counts:
  // - POS sales whose linked order is 'delivered'
  // - Non-POS sales (manual orders) always counted
  // - Cancelled orders are excluded entirely
  var activeSales = filteredSales.filter(function (s) {
    if (cancelledSaleIds[s.id]) return false;      // cancelled — skip
    // If this sale has a linked order, only count if delivered
    if (deliveredSaleIds[s.id]) return true;        // delivered — count
    // No linked order found = manual/non-POS sale — count it
    var hasLinkedOrder = false;
    for (var j = 0; j < orders.length; j++) {
      if (orders[j].saleId === s.id) { hasLinkedOrder = true; break; }
    }
    return !hasLinkedOrder; // count only if no linked order (manual sale)
  });

  var totalOrderCount = activeSales.length;
  var totalRevenue = 0, grossProfit = 0, totalCOGS = 0, totalItemsSold = 0;

  for (var j = 0; j < activeSales.length; j++) {
    var s = activeSales[j];
    totalRevenue += num(s.total);
    grossProfit  += num(s.profit);
    if (s.items) {
      for (var k = 0; k < s.items.length; k++) {
        totalCOGS      += num(s.items[k].cost) * num(s.items[k].qty);
        totalItemsSold += num(s.items[k].qty);
      }
    }
  }

  var totalExpenses = 0;
  for (var ex = 0; ex < filteredExpenses.length; ex++) totalExpenses += num(filteredExpenses[ex].amount);

  var netProfit         = grossProfit - totalExpenses;
  var avgCostPerPerfume = totalItemsSold > 0 ? totalCOGS / totalItemsSold : 0;

  setElText('anTotalOrders',       totalOrderCount);
  setElText('anTotalRevenue',      CFG.currency + ' ' + fmt(totalRevenue));
  setElText('anGrossProfit',       CFG.currency + ' ' + fmt(grossProfit));
  setElText('anTotalExpenses',     CFG.currency + ' ' + fmt(totalExpenses));
  setElText('anAvgCostPerPerfume', CFG.currency + ' ' + fmt(avgCostPerPerfume));

  var netEl = el('anNetProfit');
  if (netEl) {
    netEl.innerHTML = CFG.currency + ' ' + fmt(netProfit);
    netEl.style.color = netProfit >= 0 ? 'var(--jade)' : '#ef4444';
  }

  renderTransactionTable(activeSales);
  buildSalesChart(activeSales, from, to);
  buildCategoryChart(activeSales);
  buildPaymentChart(activeSales);
  buildOrderStatusChart(orders);
  buildTopProductsChart(activeSales);
}

function renderTransactionTable(list) {
  var search = getVal('txSearch').toLowerCase();
  var tbody = el('txTableBody');
  if (!tbody) return;
  var html = '';
  var filtered = list.filter(function (s) {
    if (!search) return true;
    return (s.id + ' ' + s.customer + ' ' + s.payment).toLowerCase().indexOf(search) !== -1;
  });
  for (var i = 0; i < filtered.length; i++) {
    var s = filtered[i];
    var itemsSummary = '';
    if (s.items && s.items.length) {
      var names = [];
      for (var j = 0; j < s.items.length && j < 2; j++) {
        names.push(s.items[j].name + ' x' + s.items[j].qty);
      }
      itemsSummary = names.join(', ');
      if (s.items.length > 2) itemsSummary += ' +' + (s.items.length - 2);
    }
    html += '<tr>';
    html += '<td><span style="font-family:monospace;font-size:11px;">' + s.id + '</span></td>';
    html += '<td>' + (s.dateTime ? s.dateTime.slice(0, 10) : '') + '</td>';
    html += '<td>' + (s.customer || '') + '</td>';
    html += '<td style="font-size:12px;">' + itemsSummary + '</td>';
    html += '<td>' + (s.payment ? s.payment.charAt(0).toUpperCase() + s.payment.slice(1) : '') + '</td>';
    html += '<td>' + (s.discount ? CFG.currency + ' ' + fmt(s.discount) : '—') + '</td>';
    html += '<td>' + CFG.currency + ' ' + fmt(s.total) + '</td>';
    html += '<td style="color:' + (num(s.profit) >= 0 ? 'var(--jade)' : '#ef4444') + ';">' + CFG.currency + ' ' + fmt(s.profit) + '</td>';
    html += '</tr>';
  }
  if (!html) html = '<tr><td colspan="8" style="text-align:center;color:var(--gray-400);padding:24px;">No transactions.</td></tr>';
  tbody.innerHTML = html;
}

function filterTransactions() {
  refreshAnalytics();
}

// Chart helpers
function destroyChart(id) {
  if (charts[id]) { charts[id].destroy(); delete charts[id]; }
}

function buildChart(id, type, data, options) {
  destroyChart(id);
  var canvas = el(id);
  if (!canvas) return;
  charts[id] = new Chart(canvas, { type: type, data: data, options: options || {} });
}

function buildSalesChart(saleList, from, to) {
  var dates = dateBetween(from, to);
  var dayMap = {};
  for (var i = 0; i < dates.length; i++) dayMap[dates[i]] = 0;
  for (var j = 0; j < saleList.length; j++) {
    var d = saleList[j].dateTime ? saleList[j].dateTime.slice(0, 10) : '';
    if (dayMap[d] !== undefined) dayMap[d] += num(saleList[j].total);
  }
  var labels = dates.map(function (d) { return dates.length > 7 ? d.slice(5) : shortDate(d); });
  var values = dates.map(function (d) { return dayMap[d]; });

  buildChart('chartSales', 'line', {
    labels: labels,
    datasets: [{
      label:           'Revenue',
      data:            values,
      borderColor:     '#00A86B',
      backgroundColor: 'rgba(0,168,107,.12)',
      fill:            true,
      tension:         0.4,
      pointRadius:     3
    }]
  }, {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      y: { beginAtZero: true, ticks: { callback: function (v) { return CFG.currency + ' ' + v; } } }
    }
  });
}

function buildCategoryChart(saleList) {
  var catRevenue = {};
  for (var i = 0; i < saleList.length; i++) {
    var s = saleList[i];
    if (!s.items) continue;
    for (var j = 0; j < s.items.length; j++) {
      var cat = s.items[j].category || 'Other';
      if (!catRevenue[cat]) catRevenue[cat] = 0;
      catRevenue[cat] += num(s.items[j].total);
    }
  }
  var labels = [], values = [];
  for (var c in catRevenue) {
    var catObj = null;
    for (var k = 0; k < categories.length; k++) {
      if (categories[k].id === c) { catObj = categories[k]; break; }
    }
    labels.push(catObj ? catObj.name : c);
    values.push(catRevenue[c]);
  }
  buildChart('chartCategory', 'doughnut', {
    labels: labels,
    datasets: [{ data: values, backgroundColor: CHART_PALETTE, borderWidth: 2 }]
  }, {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'right' } }
  });
}

function buildPaymentChart(saleList) {
  var pMap = { cash: 0, card: 0, transfer: 0 };
  for (var i = 0; i < saleList.length; i++) {
    var pm = saleList[i].payment || 'cash';
    if (pMap[pm] !== undefined) pMap[pm] += num(saleList[i].total);
    else pMap['cash'] += num(saleList[i].total);
  }
  buildChart('chartPayment', 'doughnut', {
    labels: ['Cash','Card','Transfer'],
    datasets: [{ data: [pMap.cash, pMap.card, pMap.transfer], backgroundColor: ['#00A86B','#3b82f6','#8b5cf6'], borderWidth: 2 }]
  }, {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom' } }
  });
}

function buildOrderStatusChart(orderList) {
  var sMap = { pending: 0, processing: 0, dispatched: 0, delivered: 0, cancelled: 0 };
  for (var i = 0; i < orderList.length; i++) {
    var st = orderList[i].status || 'pending';
    if (sMap[st] !== undefined) sMap[st]++;
  }
  buildChart('chartOrderStatus', 'pie', {
    labels: ['Pending','Processing','Dispatched','Delivered','Cancelled'],
    datasets: [{ data: [sMap.pending, sMap.processing, sMap.dispatched, sMap.delivered, sMap.cancelled],
      backgroundColor: ['#f59e0b','#f97316','#3b82f6','#00A86B','#ef4444'], borderWidth: 2 }]
  }, {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom' } }
  });
}

function buildTopProductsChart(saleList) {
  var prodMap = {};
  for (var i = 0; i < saleList.length; i++) {
    var s = saleList[i];
    if (!s.items) continue;
    for (var j = 0; j < s.items.length; j++) {
      var key = s.items[j].name + (s.items[j].sizeLabel ? ' (' + s.items[j].sizeLabel + ')' : '');
      if (!prodMap[key]) prodMap[key] = 0;
      prodMap[key] += num(s.items[j].total);
    }
  }
  var entries = [];
  for (var p in prodMap) entries.push({ name: p, revenue: prodMap[p] });
  entries.sort(function (a, b) { return b.revenue - a.revenue; });
  entries = entries.slice(0, 7);

  buildChart('chartTopProducts', 'bar', {
    labels: entries.map(function (e) { return e.name; }),
    datasets: [{
      label: 'Revenue',
      data:  entries.map(function (e) { return e.revenue; }),
      backgroundColor: CHART_PALETTE
    }]
  }, {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { beginAtZero: true, ticks: { callback: function (v) { return CFG.currency + ' ' + v; } } }
    }
  });
}

function exportAnalyticsCSV() {
  var from = getVal('analyticsFrom');
  var to   = getVal('analyticsTo');

  var filteredSales = sales.filter(function (s) {
    var d = s.dateTime ? s.dateTime.slice(0, 10) : '';
    return d >= from && d <= to;
  });

  var cancelledSaleIds = {};
  for (var i = 0; i < orders.length; i++) {
    var o = orders[i];
    if (o.status === 'cancelled' && o.fromPOS === true && o.saleId) {
      cancelledSaleIds[o.saleId] = true;
    }
  }
  var activeSales = filteredSales.filter(function (s) { return !cancelledSaleIds[s.id]; });

  var rows = ['ID,Date,Customer,Items,Payment,Discount,Tax,Service,Total,Profit'];
  for (var j = 0; j < activeSales.length; j++) {
    var s = activeSales[j];
    var itemsSummary = '';
    if (s.items) {
      var names = [];
      for (var k = 0; k < s.items.length; k++) names.push(s.items[k].name + ' x' + s.items[k].qty);
      itemsSummary = '"' + names.join('; ') + '"';
    }
    rows.push([
      s.id,
      s.dateTime ? s.dateTime.slice(0, 10) : '',
      '"' + (s.customer || '') + '"',
      itemsSummary,
      s.payment,
      s.discount,
      s.taxAmt,
      s.svcAmt,
      s.total,
      s.profit
    ].join(','));
  }

  var csv  = rows.join('\n');
  var blob = new Blob([csv], { type: 'text/csv' });
  var url  = URL.createObjectURL(blob);
  var a    = document.createElement('a');
  a.href     = url;
  a.download = 'velirra-analytics-' + from + '-to-' + to + '.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('CSV exported', 'success');
}

// ─────────────────────────────────────────────
// 22. RESTOCK
// ─────────────────────────────────────────────

function openRestockModal(productId) {
  var item = null;
  for (var i = 0; i < menuItems.length; i++) {
    if (menuItems[i].id === productId) { item = menuItems[i]; break; }
  }
  if (!item) return;

  setVal('restockProductId', item.id);
  setElText('restockProductName', item.name);
  setElText('restockProductBrand', item.brand || '');

  var fields = el('restockFields');
  if (!fields) return;

  var html = '';

  if (item.sizes && item.sizes.length > 0) {
    // Per-size restock rows
    html += '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px 10px;margin-bottom:4px;">';
    html += '<span style="font-size:10px;font-weight:700;color:var(--gray-400);text-transform:uppercase;">Size</span>';
    html += '<span style="font-size:10px;font-weight:700;color:var(--gray-400);text-transform:uppercase;">Current</span>';
    html += '<span style="font-size:10px;font-weight:700;color:var(--gray-400);text-transform:uppercase;">Add Qty</span>';
    html += '</div>';

    for (var j = 0; j < item.sizes.length; j++) {
      var s = item.sizes[j];
      html += '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px 10px;align-items:center;padding:8px;background:var(--gray-50);border-radius:var(--radius-sm);border:1px solid var(--gray-200);margin-bottom:6px;">';
      html += '<span style="font-size:13px;font-weight:600;color:var(--gray-800);">' + s.label + '</span>';
      html += '<span style="font-size:13px;color:var(--gray-600);">' + (s.stock || 0) + ' units</span>';
      html += '<div class="input-prefix" style="position:relative;">';
      html += '<input type="number" id="restock_' + s.key + '" placeholder="0" min="0" step="1"';
      html += ' style="width:100%;padding:7px 7px 7px 10px;border:1.5px solid var(--gray-200);border-radius:var(--radius-sm);font-size:13px;font-family:inherit;" />';
      html += '</div>';
      html += '</div>';
    }
  } else {
    // Single price item — one restock row
    html += '<div style="padding:10px;background:var(--gray-50);border-radius:var(--radius-sm);border:1px solid var(--gray-200);">';
    html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">';
    html += '<span style="font-size:13px;font-weight:600;">Current Stock</span>';
    html += '<span style="font-size:16px;font-weight:700;color:var(--jade-dark);">' + (item.stock || 0) + ' units</span>';
    html += '</div>';
    html += '<label style="font-size:12px;font-weight:600;color:var(--gray-600);display:block;margin-bottom:5px;">Add Quantity</label>';
    html += '<input type="number" id="restock_single" placeholder="0" min="0" step="1"';
    html += ' style="width:100%;padding:9px 11px;border:2px solid var(--gray-200);border-radius:var(--radius);font-size:14px;font-family:inherit;" />';
    html += '</div>';
  }

  fields.innerHTML = html;
  openModal('restockModal');
}

function applyRestock() {
  var productId = getVal('restockProductId');
  if (!productId) return;

  var item = null;
  for (var i = 0; i < menuItems.length; i++) {
    if (menuItems[i].id === productId) { item = menuItems[i]; break; }
  }
  if (!item) return;

  var restocks = [];
  var anyQty   = false;

  if (item.sizes && item.sizes.length > 0) {
    for (var j = 0; j < item.sizes.length; j++) {
      var s   = item.sizes[j];
      var qty = num(getVal('restock_' + s.key));
      if (qty > 0) {
        item.sizes[j].stock = num(item.sizes[j].stock) + qty;  // num() ensures we add not concatenate
        restocks.push({ key: s.key, qty: qty });
        anyQty = true;
      }
    }
  } else {
    var singleQty = num(getVal('restock_single'));
    if (singleQty > 0) {
      item.stock = num(item.stock) + singleQty;
      restocks.push({ key: 'single', qty: singleQty });
      anyQty = true;
    }
  }

  if (!anyQty) {
    showToast('Enter at least one quantity to add', 'warning');
    return;
  }

  // Update local state and push to sheet
  saveToStorage();
  sheetPost('restockProduct', { id: productId, restocks: restocks });

  closeModal('restockModal');
  renderInventoryTable('');
  renderInventoryStats();
  renderStockByCategory();
  populateAdjProductSelect();
  renderMenu();
  showToast('Restock applied for ' + item.name, 'success');
  // Do NOT call startupSync here — it would overwrite the updated stock
  // before the sheet has processed the write request.
}
