/* VELIRRA POS — script.js (Part 1: State, Config, POS, Cart, Checkout) */

// ─────────────────────────────────────────────
// 1. STATE
// ─────────────────────────────────────────────
var categories = [], menuItems = [], currentOrder = [], expenses = [], orders = [], sales = [];
var currentCategory = 'all', paymentMethod = 'cash', selectedColor = { color: 'purple', icon: 'fa-spray-can' };
var selectedItem = null, activeMainTab = 'pos', analyticsPeriod = 'daily', charts = {};
var CFG = { storeName: 'Velirra Store', currency: 'Rs.', receiptNote: 'Thank you for shopping at Velirra!', sheetId: '', apiKey: '', scriptUrl: '', activeBrandId: '' };

var DEFAULT_CATEGORIES = [
  { id: 'perfumes',    name: 'Perfumes',     icon: 'fa-spray-can', color: 'purple' },
  { id: 'mist',        name: 'Mist',         icon: 'fa-wind',      color: 'teal'   },
  { id: 'ittar',       name: 'Ittar',        icon: 'fa-fire',      color: 'brown'  },
  { id: 'body-sprays', name: 'Body Sprays',  icon: 'fa-leaf',      color: 'jade'   },
  { id: 'oils',        name: 'Oils',         icon: 'fa-tint',      color: 'yellow' },
  { id: 'chemicals',   name: 'Chemicals',    icon: 'fa-flask',     color: 'blue'   }
];

var SIZE_PRESETS = {
  none:   { sizes: [] },
  ml:     { sizes: [{ key: '30ml', label: '30ml' }, { key: '50ml', label: '50ml' }, { key: '100ml', label: '100ml' }] },
  custom: { sizes: [{ key: 'size1', label: 'Size 1' }, { key: 'size2', label: 'Size 2' }, { key: 'size3', label: 'Size 3' }] }
};

var CAT_COLORS   = ['#00A86B','#14b8a6','#92400e','#f59e0b','#f97316','#8b5cf6','#ec4899','#3b82f6'];
var CHART_PALETTE = ['#00A86B','#14b8a6','#8b5cf6','#f59e0b','#f97316','#ef4444','#ec4899','#3b82f6'];
var IMGBB_API_KEY = 'c64bdf9b051e440356c814b990048bd6';
var pendingImageFile = null;

// ─────────────────────────────────────────────
// 2. HELPERS
// ─────────────────────────────────────────────
function el(id) { return document.getElementById(id); }
function getVal(id) { var e = el(id); return e ? e.value : ''; }
function setVal(id, val) { var e = el(id); if (e) e.value = val || ''; }
function setElText(id, txt) { var e = el(id); if (e) e.innerHTML = txt; }
function str(v) { return v !== undefined && v !== null ? String(v) : ''; }
function num(v) { return parseFloat(v) || 0; }
function fmt(n) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function openModal(id) { var m = el(id); if (m) m.classList.add('active'); }
function closeModal(id) { var m = el(id); if (m) m.classList.remove('active'); }
function setStatus(msg) { var e = el('statusText'); if (e) e.innerHTML = msg; }

function showToast(message, type, duration) {
  type = type || 'success';
  duration = duration || 3200;
  var container = el('toastContainer');
  if (!container) return;
  var icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', warning: 'fa-exclamation-triangle' };
  var toast = document.createElement('div');
  toast.className = 'toast ' + type;
  toast.innerHTML = '<i class="fas ' + (icons[type] || 'fa-info-circle') + '"></i><span>' + message + '</span>';
  container.appendChild(toast);
  setTimeout(function () {
    toast.style.animation = 'toastOut .2s ease forwards';
    setTimeout(function () { toast.remove(); }, 220);
  }, duration);
}

function dateBetween(from, to) {
  var dates = [], cur = new Date(from + 'T00:00:00'), end = new Date(to + 'T00:00:00');
  while (cur <= end) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

function shortDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// ─────────────────────────────────────────────
// 3. INIT
// ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {
  loadConfig();
  loadFromStorage();
  if (!categories || categories.length === 0) {
    categories = DEFAULT_CATEGORIES.slice();
  }
  updateTopbarBrand();
  renderCategories();
  updateUI();
  updateCartBadge();
  setDefaultAnalyticsDates();
  bindEvents();
  startupSync();

  // Auto sync when returning to the tab or unlocking phone
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      startupSync();
    }
  });
});

// ─────────────────────────────────────────────
// 4. STARTUP SYNC
// ─────────────────────────────────────────────
function startupSync(showFeedback) {
  if (!CFG.scriptUrl) {
    setStatus('Offline — no script URL configured');
    if (showFeedback) showToast('No script URL configured', 'warning');
    return;
  }
  setStatus('Syncing…');
  var syncIcon = el('syncIcon');
  if (syncIcon) syncIcon.classList.add('fa-spin');

  fetch(CFG.scriptUrl + '?action=getAll')
    .then(function (res) { return res.json(); })
    .then(function (data) {
      if (syncIcon) syncIcon.classList.remove('fa-spin');
      // Always overwrite from sheet — sheet is the source of truth.
      if (data.categories !== undefined) {
        categories = data.categories.length ? data.categories.map(parseCatRow) : [];
        if (categories.length === 0) categories = DEFAULT_CATEGORIES.slice();
      }
      if (data.products !== undefined)  menuItems = data.products.length  ? data.products.map(parseProductRow)  : [];
      if (data.sales    !== undefined)  sales     = data.sales.length     ? data.sales.map(parseSaleRow)        : [];
      if (data.orders   !== undefined)  orders    = data.orders.length    ? data.orders.map(parseOrderRow)      : [];
      if (data.expenses !== undefined)  expenses  = data.expenses.length  ? data.expenses.map(parseExpRow)      : [];

      saveToStorage();
      setStatus('Synced');
      renderCategories();
      renderMenu();
      updateUI();
      if (activeMainTab === 'inventory') refreshInventoryTab();
      else if (activeMainTab === 'orders')    refreshOrdersTab();
      else if (activeMainTab === 'analytics') refreshAnalytics();
      if (showFeedback) showToast('Synced with Google Sheet', 'success');
    })
    .catch(function (err) {
      if (syncIcon) syncIcon.classList.remove('fa-spin');
      console.warn('Startup sync failed — using local cache:', err);
      setStatus('Offline — using local cache');
      if (showFeedback) showToast('Sync failed — check internet', 'error');
    });
}

function parseCatRow(r) {
  return {
    id:    str(r.ID),
    name:  str(r.Name),
    icon:  str(r.Icon)  || 'fa-spray-can',
    color: str(r.Color) || 'jade'
  };
}

function parseProductRow(r) {
  // code.js sends back a Sizes JSON string built from flat sheet columns
  var sizes = [];
  try { sizes = r.Sizes ? JSON.parse(r.Sizes) : []; } catch (e) { sizes = []; }
  if (!Array.isArray(sizes)) sizes = [];

  // If sizes array wasn't provided or empty, check for ml or custom flat columns directly
  if (sizes.length === 0) {
    var mlKeys = ['30ml', '50ml', '100ml'];
    for (var m = 0; m < mlKeys.length; m++) {
      var k = mlKeys[m];
      var p = num(r['Price_' + k]);
      if (p > 0) {
        sizes.push({
          key:   k,
          label: k,
          price: p,
          cost:  num(r['Cost_' + k]),
          stock: num(r['Stock_' + k])
        });
      }
    }
    if (sizes.length === 0) {
      var customKeys = ['S1', 'S2', 'S3'];
      for (var c = 0; c < customKeys.length; c++) {
        var ck = customKeys[c];
        var cp = num(r['Price_' + ck]);
        if (cp > 0) {
          sizes.push({
            key:   ck,
            label: str(r['Label_' + ck]) || ck,
            price: cp,
            cost:  num(r['Cost_' + ck]),
            stock: num(r['Stock_' + ck])
          });
        }
      }
    }
  }

  var sizeType = str(r.SizeType) || (sizes.length ? (sizes[0].key === '30ml' || sizes[0].key === '50ml' || sizes[0].key === '100ml' ? 'ml' : 'custom') : 'none');

  // Robust price / cost / stock extraction across different header versions
  var rawPrice = r.Price_Single !== undefined && r.Price_Single !== '' ? r.Price_Single : (r.Price !== undefined && r.Price !== '' ? r.Price : (r.price !== undefined ? r.price : 0));
  var rawCost  = r.Cost_Single  !== undefined && r.Cost_Single  !== '' ? r.Cost_Single  : (r.Cost  !== undefined && r.Cost  !== '' ? r.Cost  : (r.cost  !== undefined ? r.cost  : 0));
  var rawStock = r.Stock_Single !== undefined && r.Stock_Single !== '' ? r.Stock_Single : (r.Stock !== undefined && r.Stock !== '' ? r.Stock : (r.stock !== undefined ? r.stock : 0));

  var singlePrice = num(rawPrice);
  var singleCost  = num(rawCost);
  var singleStock = num(rawStock);

  var firstSizePrice = sizes.length ? num(sizes[0].price) : singlePrice;
  var firstSizeCost  = sizes.length ? num(sizes[0].cost)  : singleCost;

  // Calculate total stock if item has sizes
  var totalSizeStock = 0;
  if (sizes.length > 0) {
    for (var si = 0; si < sizes.length; si++) {
      totalSizeStock += num(sizes[si].stock);
    }
  }

  return {
    id:          str(r.ID || r.id),
    name:        str(r.Name || r.name),
    brand:       str(r.Brand || r.brand),
    category:    str(r.Category || r.category),
    price:       sizes.length ? firstSizePrice : singlePrice,
    cost:        sizes.length ? firstSizeCost  : singleCost,
    stock:       sizes.length ? totalSizeStock : singleStock,
    lowAlert:    num(r.LowAlert || r.lowAlert) || 5,
    description: str(r.Description || r.description),
    sizes:       sizes,
    sizeType:    sizeType,
    image:       str(r.Image || r.image || '')
  };
}

function parseSaleRow(r) {
  var items = [];
  try { items = r.Items ? JSON.parse(r.Items) : []; } catch (e) { items = []; }
  return {
    id:         str(r.ID),
    dateTime:   str(r.DateTime),
    customer:   str(r.Customer),
    items:      items,
    payment:    str(r.Payment),
    discount:   num(r.Discount),
    taxAmt:     num(r.TaxAmt),
    svcAmt:     num(r.SvcAmt),
    total:      num(r.Total),
    profit:     num(r.Profit),
    taxPct:     num(r.TaxPct),
    svcPct:     num(r.SvcPct)
  };
}

function parseOrderRow(r) {
  var items = [];
  try { items = r.Items ? JSON.parse(r.Items) : []; } catch (e) { items = []; }
  return {
    id:           str(r.ID),
    date:         str(r.Date),
    customerName: str(r.CustomerName),
    phone:        str(r.Phone),
    city:         str(r.City),
    address:      str(r.Address),
    type:         str(r.Type),
    status:       str(r.Status),
    tracking:     str(r.Tracking),
    notes:        str(r.Notes),
    items:        items,
    discount:     num(r.Discount),
    shipping:     num(r.Shipping),
    total:        num(r.Total),
    createdAt:    str(r.CreatedAt),
    fromPOS:      (r.FromPOS === true || r.FromPOS === 'true' || r.FromPOS === 'TRUE')
  };
}

function parseExpRow(r) {
  return {
    id:          str(r.ID),
    date:        str(r.Date),
    category:    str(r.Category),
    description: str(r.Description),
    amount:      num(r.Amount)
  };
}

// ─────────────────────────────────────────────
// 5. EVENT BINDING
// ─────────────────────────────────────────────
function bindEvents() {
  var gs = el('globalSearch');
  if (gs) gs.addEventListener('input', renderMenu);

  var catForm = el('categoryForm');
  if (catForm) catForm.addEventListener('submit', saveCategory);

  var itemForm = el('itemForm');
  if (itemForm) itemForm.addEventListener('submit', saveItem);

  var sizeType = el('itemSizeType');
  if (sizeType) sizeType.addEventListener('change', updateSizeOptions);

  var uploadArea = el('uploadArea');
  var itemImage  = el('itemImage');
  if (uploadArea && itemImage) {
    uploadArea.addEventListener('click', function (e) {
      if (e.target !== el('removeImage') && !el('removeImage').contains(e.target)) {
        itemImage.click();
      }
    });
  }
  if (itemImage) itemImage.addEventListener('change', previewImage);

  var removeImg = el('removeImage');
  if (removeImg) removeImg.addEventListener('click', function (e) {
    e.stopPropagation();
    removeImage();
  });

  var cashRec = el('cashReceived');
  if (cashRec) cashRec.addEventListener('input', calculateChange);

  var payBtn = el('payBtn');
  if (payBtn) payBtn.addEventListener('click', processPayment);

  var expForm = el('expenseForm');
  if (expForm) expForm.addEventListener('submit', saveExpense);

  var ordForm = el('orderForm');
  if (ordForm) ordForm.addEventListener('submit', saveOrder);

  var discVal  = el('discountValue');
  var discType = el('discountType');
  var appTax   = el('applyTax');
  var appSvc   = el('applyService');
  var manTax   = el('manualTaxAmount');
  var manSvc   = el('manualServiceAmount');
  if (discVal)  discVal.addEventListener('input',  calculateTotals);
  if (discType) discType.addEventListener('change', calculateTotals);
  if (appTax)   appTax.addEventListener('change',  calculateTotals);
  if (appSvc)   appSvc.addEventListener('change',  calculateTotals);
  if (manTax)   manTax.addEventListener('input',   calculateTotals);
  if (manSvc)   manSvc.addEventListener('input',   calculateTotals);

  var payCash     = el('payCash');
  var payCard     = el('payCard');
  var payTransfer = el('payTransfer');
  if (payCash)     payCash.addEventListener('click',     function () { setPayment('cash'); });
  if (payCard)     payCard.addEventListener('click',     function () { setPayment('card'); });
  if (payTransfer) payTransfer.addEventListener('click', function () { setPayment('transfer'); });

  var grid = el('colorIconGrid');
  if (grid) {
    var opts = grid.querySelectorAll('.color-option');
    for (var i = 0; i < opts.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { selectColorOption(btn); });
      })(opts[i]);
    }
  }

  var modals = document.querySelectorAll('.modal');
  for (var j = 0; j < modals.length; j++) {
    (function (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal(modal.id);
      });
    })(modals[j]);
  }
}

// ─────────────────────────────────────────────
// 6. CONFIG & BRAND
// ─────────────────────────────────────────────
function getBrand(id) {
  if (!window.BRANDS) return null;
  for (var i = 0; i < BRANDS.length; i++) {
    if (BRANDS[i].id === id) return BRANDS[i];
  }
  return null;
}

function activeBrand() {
  return getBrand(CFG.activeBrandId) || (BRANDS && BRANDS.length ? BRANDS[0] : null);
}

function applyBrandToCFG(brandId) {
  var b = getBrand(brandId);
  if (!b) return;
  CFG.sheetId     = b.sheetId     || '';
  CFG.apiKey      = b.apiKey      || '';
  CFG.scriptUrl   = b.scriptUrl   || '';
  CFG.currency    = b.currency    || 'Rs.';
  CFG.receiptNote = b.receiptNote || 'Thank you!';
  CFG.activeBrandId = brandId;
}

function loadConfig() {
  var saved = localStorage.getItem('velirra_cfg');
  if (saved) {
    try {
      var parsed = JSON.parse(saved);
      CFG.storeName   = parsed.storeName   || CFG.storeName;
      CFG.currency    = parsed.currency    || CFG.currency;
      CFG.receiptNote = parsed.receiptNote || CFG.receiptNote;
      CFG.activeBrandId = parsed.activeBrandId || '';
    } catch (e) {}
  }
  var brandId = CFG.activeBrandId;
  if (!brandId && window.DEFAULT_BRAND_ID) brandId = DEFAULT_BRAND_ID;
  if (!brandId && window.BRANDS && BRANDS.length) brandId = BRANDS[0].id;
  applyBrandToCFG(brandId);
  CFG.activeBrandId = brandId;
}

function saveConfig() {
  localStorage.setItem('velirra_cfg', JSON.stringify({
    storeName:    CFG.storeName,
    currency:     CFG.currency,
    receiptNote:  CFG.receiptNote,
    activeBrandId: CFG.activeBrandId
  }));
}

function onBrandChange() {
  var sel = el('cfg-brand-select');
  if (!sel) return;
  var brandId = sel.value;
  applyBrandToCFG(brandId);
  CFG.activeBrandId = brandId;
  saveConfig();
  updateBrandActiveInfo(brandId);
  updateTopbarBrand();
  var lbl = el('cfg-brand-label');
  if (lbl) {
    var b = getBrand(brandId);
    lbl.innerHTML = b ? b.name : 'Active Brand';
  }
  setVal('cfg-sheet-id',  CFG.sheetId);
  setVal('cfg-api-key',   CFG.apiKey);
  setVal('cfg-script-url', CFG.scriptUrl);
  setVal('cfg-currency',  CFG.currency);
}

function updateBrandActiveInfo(brandId) {
  var div  = el('brand-active-info');
  var name = el('brand-active-name');
  var b = getBrand(brandId);
  if (!b) { if (div) div.style.display = 'none'; return; }
  if (div) div.style.display = 'block';
  if (name) name.innerHTML = b.name;
}

function updateTopbarBrand() {
  var b = activeBrand();
  var h1 = document.querySelector('.logo-text h1');
  if (h1) h1.innerHTML = b ? b.name + ' POS' : 'Velirra POS';
  document.title = b ? b.name + ' POS' : 'Velirra POS';
}

function populateSettingsForm() {
  setVal('cfg-store-name',  CFG.storeName);
  setVal('cfg-currency',    CFG.currency);
  setVal('cfg-receipt-note', CFG.receiptNote);
  setVal('cfg-sheet-id',    CFG.sheetId);
  setVal('cfg-api-key',     CFG.apiKey);
  setVal('cfg-script-url',  CFG.scriptUrl);

  var sel = el('cfg-brand-select');
  if (sel && window.BRANDS) {
    sel.innerHTML = '';
    for (var i = 0; i < BRANDS.length; i++) {
      var opt = document.createElement('option');
      opt.value = BRANDS[i].id;
      opt.textContent = BRANDS[i].name;
      if (BRANDS[i].id === CFG.activeBrandId) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  var lbl = el('cfg-brand-label');
  if (lbl) {
    var b = getBrand(CFG.activeBrandId);
    lbl.innerHTML = b ? b.name : 'Active Brand';
  }

  updateBrandActiveInfo(CFG.activeBrandId);
  renderBrandsOverview();
}

function renderBrandsOverview() {
  var cont = el('brands-overview');
  if (!cont || !window.BRANDS) return;
  var html = '';
  for (var i = 0; i < BRANDS.length; i++) {
    var b = BRANDS[i];
    var isActive = (b.id === CFG.activeBrandId);
    var border = isActive ? 'border:2px solid var(--jade);' : 'border:1px solid var(--gray-200);';
    html += '<div style="padding:12px 14px;border-radius:8px;margin-bottom:10px;background:var(--gray-50);' + border + '">';
    html += '<div style="display:flex;justify-content:space-between;align-items:center;">';
    html += '<div>';
    html += '<strong style="font-size:14px;">' + b.name + '</strong>';
    html += '<span style="margin-left:8px;font-size:11px;color:var(--gray-400);">' + b.currency + '</span>';
    if (isActive) html += ' <span style="font-size:11px;background:var(--jade-soft);color:var(--jade);padding:2px 8px;border-radius:20px;font-weight:600;">Active</span>';
    html += '</div>';
    if (!isActive) {
      html += '<button class="btn-outline" style="font-size:12px;padding:4px 12px;" onclick="switchBrand(\'' + b.id + '\')">Switch</button>';
    }
    html += '</div>';
    html += '<div style="margin-top:6px;font-size:11px;color:var(--gray-500);">';
    html += b.scriptUrl ? '<span style="color:var(--jade);"><i class="fas fa-check-circle"></i> Script configured</span>' : '<span style="color:var(--gray-400);"><i class="fas fa-times-circle"></i> No script URL</span>';
    html += '</div>';
    html += '</div>';
  }
  cont.innerHTML = html;
}

function switchBrand(brandId) {
  applyBrandToCFG(brandId);
  CFG.activeBrandId = brandId;
  saveConfig();
  updateTopbarBrand();
  populateSettingsForm();
  showToast('Switched to ' + (getBrand(brandId) ? getBrand(brandId).name : brandId), 'success');
}

function openSettings() {
  populateSettingsForm();
  openModal('settingsModal');
}

function saveStoreSettings() {
  CFG.storeName   = getVal('cfg-store-name')   || CFG.storeName;
  CFG.currency    = getVal('cfg-currency')      || CFG.currency;
  CFG.receiptNote = getVal('cfg-receipt-note')  || CFG.receiptNote;
  saveConfig();
  updateTopbarBrand();
  showToast('Store settings saved', 'success');
}

function saveAndTestSheets() {
  CFG.sheetId   = getVal('cfg-sheet-id');
  CFG.apiKey    = getVal('cfg-api-key');
  CFG.scriptUrl = getVal('cfg-script-url');
  saveConfig();
  var statusEl = el('sheets-status');
  if (statusEl) statusEl.innerHTML = 'Testing…';
  if (!CFG.scriptUrl) {
    if (statusEl) statusEl.innerHTML = '<span style="color:red;">No script URL set.</span>';
    return;
  }
  fetch(CFG.scriptUrl + '?action=getAll')
    .then(function (res) { return res.json(); })
    .then(function () {
      if (statusEl) statusEl.innerHTML = '<span style="color:var(--jade)"><i class="fas fa-check-circle"></i> Connected!</span>';
      showToast('Google Sheets connected!', 'success');
    })
    .catch(function () {
      if (statusEl) statusEl.innerHTML = '<span style="color:red;"><i class="fas fa-times-circle"></i> Connection failed.</span>';
      showToast('Connection failed — check URL', 'error');
    });
}

// ─────────────────────────────────────────────
// 7. STORAGE
// ─────────────────────────────────────────────
function saveToStorage() {
  localStorage.setItem('velirra_categories', JSON.stringify(categories));
  localStorage.setItem('velirra_menu',       JSON.stringify(menuItems));
  localStorage.setItem('velirra_expenses',   JSON.stringify(expenses));
  localStorage.setItem('velirra_orders',     JSON.stringify(orders));
  localStorage.setItem('velirra_sales',      JSON.stringify(sales));
  // Timestamp so startupSync knows recent local writes exist
  localStorage.setItem('velirra_last_write', Date.now().toString());
}

function loadFromStorage() {
  try {
    var c = localStorage.getItem('velirra_categories');
    if (c) categories = JSON.parse(c);
    var m = localStorage.getItem('velirra_menu');
    if (m) menuItems = JSON.parse(m);
    var ex = localStorage.getItem('velirra_expenses');
    if (ex) expenses = JSON.parse(ex);
    var o = localStorage.getItem('velirra_orders');
    if (o) orders = JSON.parse(o);
    var s = localStorage.getItem('velirra_sales');
    if (s) sales = JSON.parse(s);
    // Note: local storage is only a fallback cache.
    // startupSync() always overwrites with fresh sheet data on load.
  } catch (e) {
    console.warn('loadFromStorage error:', e);
  }
}

// ─────────────────────────────────────────────
// 8. SHEETS WRITE
// ─────────────────────────────────────────────
function sheetPost(action, data) {
  if (!CFG.scriptUrl) return Promise.reject(new Error('No script URL configured'));
  // Serialize any array/object fields that need to stay as JSON
  var payload = { action: action, data: data };
  return fetch(CFG.scriptUrl, {
    method:  'POST',
    headers: { 'Content-Type': 'text/plain' },
    body:    JSON.stringify(payload)
  })
  .then(function (res) { return res.json(); })
  .catch(function (e) {
    console.warn('sheetPost error:', action, e);
    throw e;
  });
}

function syncProductsFromSheets() {
  if (!CFG.scriptUrl) { showToast('No script URL configured', 'warning'); return; }
  setStatus('Syncing products…');
  fetch(CFG.scriptUrl + '?action=getAll')
    .then(function (res) { return res.json(); })
    .then(function (data) {
      if (data.products && data.products.length) {
        menuItems = data.products.map(parseProductRow);
        saveToStorage();
        renderMenu();
        updateUI();
        if (activeMainTab === 'inventory') refreshInventoryTab();
        setStatus('Synced');
        showToast('Products synced from sheet', 'success');
      } else {
        setStatus('No products in sheet');
        showToast('No products found in sheet', 'warning');
      }
    })
    .catch(function () {
      setStatus('Sync failed');
      showToast('Sync failed', 'error');
    });
}

// ─────────────────────────────────────────────
// 9. UI STATE
// ─────────────────────────────────────────────
function updateUI() {
  var empty   = el('emptyState');
  var section = el('menuSection');
  if (!empty || !section) return;
  if (menuItems.length === 0) {
    empty.style.display   = 'flex';
    section.style.display = 'none';
  } else {
    empty.style.display   = 'none';
    section.style.display = 'block';
    renderMenu();
  }
}

// ─────────────────────────────────────────────
// 10. TAB SWITCHING
// ─────────────────────────────────────────────
function switchMainTab(tab) {
  activeMainTab = tab;
  var tabs = ['pos', 'inventory', 'orders', 'analytics'];
  for (var i = 0; i < tabs.length; i++) {
    var panel = el('mainTab-' + tabs[i]);
    var btn   = el('tabBtn' + tabs[i].charAt(0).toUpperCase() + tabs[i].slice(1));
    if (panel) panel.style.display = (tabs[i] === tab) ? '' : 'none';
    if (btn) {
      if (tabs[i] === tab) btn.classList.add('active');
      else btn.classList.remove('active');
    }
  }
  var btnBuild = el('btnBuildMenu');
  var btnCart  = el('btnCart');
  if (btnBuild) btnBuild.style.display = (tab === 'pos') ? '' : 'none';
  if (btnCart)  btnCart.style.display  = (tab === 'pos') ? '' : 'none';

  if (tab === 'inventory') refreshInventoryTab();
  else if (tab === 'orders')    refreshOrdersTab();
  else if (tab === 'analytics') refreshAnalytics();
}

// ─────────────────────────────────────────────
// 11. CATEGORIES
// ─────────────────────────────────────────────
function openCategoryManager() {
  renderCategoryGrid();
  openModal('categoryModal');
}

function selectColorOption(btn) {
  var grid = el('colorIconGrid');
  if (!grid) return;
  var opts = grid.querySelectorAll('.color-option');
  for (var i = 0; i < opts.length; i++) opts[i].classList.remove('active');
  btn.classList.add('active');
  selectedColor = { color: btn.getAttribute('data-color'), icon: btn.getAttribute('data-icon') };
}

function saveCategory(e) {
  e.preventDefault();
  var name = getVal('catName').trim();
  if (!name) { showToast('Category name required', 'error'); return; }
  var id = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  var cat = {
    id:    id + '-' + Date.now(),
    name:  name,
    icon:  selectedColor.icon,
    color: selectedColor.color
  };
  categories.push(cat);
  saveToStorage();
  sheetPost('addCategory', cat);
  setVal('catName', '');
  renderCategoryGrid();
  renderCategories();
  showToast('Category "' + name + '" created', 'success');
}

function renderCategoryGrid() {
  var grid = el('categoryGrid');
  if (!grid) return;
  var html = '';
  for (var i = 0; i < categories.length; i++) {
    var c = categories[i];
    html += '<div class="cat-grid-item cat-' + c.color + '">';
    html += '<i class="fas ' + c.icon + '"></i>';
    html += '<span>' + c.name + '</span>';
    html += '<button class="btn-delete-cat" onclick="deleteCategory(\'' + c.id + '\')" title="Delete"><i class="fas fa-trash"></i></button>';
    html += '</div>';
  }
  grid.innerHTML = html || '<p style="color:var(--gray-400);font-size:13px;">No categories yet.</p>';
}

function deleteCategory(id) {
  if (!confirm('Delete this category? All products in it will also be removed.')) return;
  categories = categories.filter(function (c) { return c.id !== id; });
  menuItems  = menuItems.filter(function (m) { return m.category !== id; });
  saveToStorage();
  sheetPost('deleteCategory', { id: id });
  renderCategoryGrid();
  renderCategories();
  renderMenu();
  updateUI();
  showToast('Category deleted', 'success');
  // Re-sync after a delay to confirm sheet deletion propagated
  setTimeout(startupSync, 2000);
}

function renderCategories() {
  var list = el('categoryList');
  if (!list) return;
  var html = '<div class="cat-item' + (currentCategory === 'all' ? ' active' : '') + '" onclick="selectCategory(\'all\')">';
  html += '<i class="fas fa-th"></i><span>All</span></div>';
  for (var i = 0; i < categories.length; i++) {
    var c = categories[i];
    html += '<div class="cat-item cat-' + c.color + (currentCategory === c.id ? ' active' : '') + '" onclick="selectCategory(\'' + c.id + '\')">';
    html += '<i class="fas ' + c.icon + '"></i><span>' + c.name + '</span></div>';
  }
  list.innerHTML = html;

  var catSel = el('itemCategory');
  if (catSel) {
    var prev = catSel.value;
    catSel.innerHTML = '<option value="">Select category…</option>';
    for (var j = 0; j < categories.length; j++) {
      var opt = document.createElement('option');
      opt.value = categories[j].id;
      opt.textContent = categories[j].name;
      catSel.appendChild(opt);
    }
    if (prev) catSel.value = prev;
  }
}

function selectCategory(id) {
  currentCategory = id;
  var items = el('categoryList').querySelectorAll('.cat-item');
  for (var i = 0; i < items.length; i++) items[i].classList.remove('active');
  var title = el('currentCategoryTitle');
  if (id === 'all') {
    items[0].classList.add('active');
    if (title) title.innerHTML = 'All Products';
  } else {
    for (var j = 0; j < categories.length; j++) {
      if (categories[j].id === id) {
        items[j + 1].classList.add('active');
        if (title) title.innerHTML = categories[j].name;
        break;
      }
    }
  }
  renderMenu();
}

// ─────────────────────────────────────────────
// 12. PRODUCTS
// ─────────────────────────────────────────────
function openMenuBuilder() {
  openItemAdder(null);
}

function openItemAdder(itemData) {
  var isEdit = itemData && itemData.id;
  el('itemModalTitle').innerHTML = isEdit ? '<i class="fas fa-edit"></i> Edit Product' : '<i class="fas fa-plus-circle"></i> Add Perfume';
  setVal('itemEditId',       isEdit ? itemData.id : '');
  setVal('itemName',         isEdit ? itemData.name : '');
  setVal('itemBrand',        isEdit ? itemData.brand : '');
  setVal('itemCategory',     isEdit ? itemData.category : '');
  setVal('itemStock',        isEdit ? itemData.stock : '');
  setVal('itemDescription',  isEdit ? itemData.description : '');

  var sizeType = el('itemSizeType');
  if (isEdit && itemData.sizes && itemData.sizes.length) {
    if (itemData.sizes[0] && (itemData.sizes[0].key === '30ml' || itemData.sizes[0].key === '50ml' || itemData.sizes[0].key === '100ml')) {
      sizeType.value = 'ml';
    } else {
      sizeType.value = 'custom';
    }
  } else {
    sizeType.value = 'none';
  }

  var imgPrev = el('imagePreview');
  var imgPlaceholder = el('uploadPlaceholder');
  var removeBtn = el('removeImage');
  pendingImageFile = null;
  if (isEdit && itemData.image) {
    imgPrev.src = itemData.image;
    imgPrev.style.display = 'block';
    imgPlaceholder.style.display = 'none';
    removeBtn.style.display = 'block';
  } else {
    imgPrev.src = '';
    imgPrev.style.display = 'none';
    imgPlaceholder.style.display = 'flex';
    removeBtn.style.display = 'none';
  }

  updateSizeOptions();

  if (isEdit && itemData.sizes && itemData.sizes.length) {
    for (var i = 0; i < itemData.sizes.length; i++) {
      var s = itemData.sizes[i];
      setVal('price_' + s.key, s.price);
      setVal('cost_'  + s.key, s.cost);
      setVal('stock_' + s.key, s.stock);
    }
  } else {
    setVal('itemPrice', isEdit ? itemData.price : '');
    setVal('itemCost',  isEdit ? itemData.cost  : '');
  }

  openModal('itemModal');
}

function previewImage(e) {
  var file = e.target.files[0];
  if (!file) return;
  pendingImageFile = file;
  var reader = new FileReader();
  reader.onload = function (ev) {
    var img = el('imagePreview');
    img.src = ev.target.result;
    img.style.display = 'block';
    el('uploadPlaceholder').style.display = 'none';
    el('removeImage').style.display = 'block';
  };
  reader.readAsDataURL(file);
}

function removeImage() {
  pendingImageFile = null;
  el('imagePreview').src = '';
  el('imagePreview').style.display = 'none';
  el('uploadPlaceholder').style.display = 'flex';
  el('removeImage').style.display = 'none';
  el('itemImage').value = '';
}

function uploadToImgBB(file) {
  var formData = new FormData();
  formData.append('image', file);
  return fetch('https://api.imgbb.com/1/upload?key=' + IMGBB_API_KEY, {
    method: 'POST',
    body: formData
  })
  .then(function (res) { return res.json(); })
  .then(function (data) {
    if (data && data.success && data.data && data.data.url) {
      return data.data.url;
    } else {
      var errMsg = (data && data.error && data.error.message) ? data.error.message : 'ImgBB upload failed';
      throw new Error(errMsg);
    }
  });
}

function updateSizeOptions() {
  var typeVal    = getVal('itemSizeType');
  var container  = el('sizePricesContainer');
  var baseRow    = el('basePriceRow');
  var sizeInputs = el('sizeInputs');

  if (typeVal === 'none') {
    container.style.display = 'none';
    baseRow.style.display   = 'flex';
    return;
  }
  container.style.display = 'block';
  baseRow.style.display   = 'none';

  var preset = SIZE_PRESETS[typeVal];
  var html = '<div style="display:grid;grid-template-columns:80px 1fr 1fr 1fr;gap:8px 10px;align-items:center;">';
  html += '<span style="font-size:11px;font-weight:700;color:var(--gray-500);text-transform:uppercase;">Size</span>';
  html += '<span style="font-size:11px;font-weight:700;color:var(--gray-500);text-transform:uppercase;">Sell Price</span>';
  html += '<span style="font-size:11px;font-weight:700;color:var(--gray-500);text-transform:uppercase;">Cost Price</span>';
  html += '<span style="font-size:11px;font-weight:700;color:var(--gray-500);text-transform:uppercase;">Stock</span>';

  for (var i = 0; i < preset.sizes.length; i++) {
    var s = preset.sizes[i];
    html += '<span style="font-size:13px;font-weight:600;color:var(--gray-700);">' + s.label + '</span>';
    html += '<div class="input-prefix"><span>' + CFG.currency + '</span><input type="number" id="price_' + s.key + '" placeholder="0.00" min="0" step="0.01" /></div>';
    html += '<div class="input-prefix"><span>' + CFG.currency + '</span><input type="number" id="cost_'  + s.key + '" placeholder="0.00" min="0" step="0.01" /></div>';
    html += '<input type="number" id="stock_' + s.key + '" placeholder="0" min="0" style="padding:9px 10px;border:2px solid var(--gray-200);border-radius:var(--radius);font-size:13px;width:100%;" />';
  }
  html += '</div>';
  sizeInputs.innerHTML = html;
}
function collectSizePrices() {
  var typeVal = getVal('itemSizeType');
  if (typeVal === 'none') return undefined;
  var preset = SIZE_PRESETS[typeVal];
  var prices = {}, costs = {}, stocks = {}, selectedSizes = [];
  for (var i = 0; i < preset.sizes.length; i++) {
    var s = preset.sizes[i];
    var p = num(getVal('price_' + s.key));
    var c = num(getVal('cost_'  + s.key));
    if (p <= 0) { showToast('Enter sell price for ' + s.label, 'error'); return undefined; }
    prices[s.key] = p;
    costs[s.key]  = c;
    stocks[s.key] = num(getVal('stock_' + s.key));
    selectedSizes.push(s);
  }
  return { type: typeVal, prices: prices, costs: costs, stocks: stocks, selectedSizes: selectedSizes };
}

function saveItem(e) {
  e.preventDefault();
  var name = getVal('itemName').trim();
  if (!name) { showToast('Product name required', 'error'); return; }
  var catVal = getVal('itemCategory');
  if (!catVal) { showToast('Select a category', 'error'); return; }

  var typeVal = getVal('itemSizeType');
  var sizeData = (typeVal !== 'none') ? collectSizePrices() : undefined;
  if (typeVal !== 'none' && !sizeData) return;

  var basePrice = num(getVal('itemPrice'));
  var baseCost  = num(getVal('itemCost'));
  if (typeVal === 'none' && basePrice <= 0) { showToast('Enter a sell price', 'error'); return; }

  var submitBtn = el('itemForm') ? el('itemForm').querySelector('button[type="submit"]') : null;
  var originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
  }

  var imgEl = el('imagePreview');
  var existingImgUrl = (imgEl && imgEl.style.display !== 'none') ? imgEl.src : '';

  var imagePromise;
  if (pendingImageFile) {
    showToast('Uploading image to ImgBB...', 'info', 2000);
    imagePromise = uploadToImgBB(pendingImageFile);
  } else {
    imagePromise = Promise.resolve(existingImgUrl);
  }

  imagePromise
    .then(function (finalImageUrl) {
      pendingImageFile = null;

      var editId = getVal('itemEditId');
      var isEdit = !!editId;

      var sizesArr = [];
      if (sizeData) {
        for (var i = 0; i < sizeData.selectedSizes.length; i++) {
          var s = sizeData.selectedSizes[i];
          sizesArr.push({
            key:   s.key,
            label: s.label,
            price: sizeData.prices[s.key],
            cost:  sizeData.costs[s.key],
            stock: sizeData.stocks[s.key]
          });
        }
      }

      var item = {
        id:          isEdit ? editId : 'prod-' + Date.now(),
        name:        name,
        brand:       getVal('itemBrand').trim(),
        category:    catVal,
        price:       typeVal === 'none' ? basePrice : (sizesArr.length ? sizesArr[0].price : 0),
        cost:        typeVal === 'none' ? baseCost  : (sizesArr.length ? sizesArr[0].cost  : 0),
        stock:       typeVal === 'none' ? num(getVal('itemStock')) : 0,
        lowAlert:    5,
        description: getVal('itemDescription').trim(),
        sizes:       sizesArr,
        image:       finalImageUrl || ''
      };

      if (isEdit) {
        for (var k = 0; k < menuItems.length; k++) {
          if (menuItems[k].id === editId) { menuItems[k] = item; break; }
        }
        sheetPost('updateProduct', {
          id: item.id, name: item.name, brand: item.brand, category: item.category,
          price: item.price, cost: item.cost, stock: item.stock,
          description: item.description, sizes: JSON.stringify(sizesArr),
          sizeType: typeVal, image: item.image
        });
        showToast('Product updated', 'success');
      } else {
        menuItems.push(item);
        sheetPost('addProduct', {
          id: item.id, name: item.name, brand: item.brand, category: item.category,
          price: item.price, cost: item.cost, stock: item.stock,
          description: item.description, sizes: JSON.stringify(sizesArr),
          sizeType: typeVal, image: item.image
        });
        showToast('Product "' + name + '" added', 'success');
      }

      saveToStorage();
      renderMenu();
      updateUI();
      renderCategories();
      closeModal('itemModal');
    })
    .catch(function (err) {
      console.error('Image upload error:', err);
      showToast('Image upload failed: ' + (err.message || 'Error'), 'error');
    })
    .finally(function () {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml;
      }
    });
}

function deleteItem(itemId, event) {
  if (event) event.stopPropagation();
  if (!confirm('Delete this product?')) return;
  menuItems = menuItems.filter(function (m) { return m.id !== itemId; });
  saveToStorage();
  sheetPost('deleteProduct', { id: itemId });
  renderMenu();
  updateUI();
  renderCategories();
  if (activeMainTab === 'inventory') refreshInventoryTab();
  showToast('Product deleted', 'success');
  setTimeout(startupSync, 2000);
}

// ─────────────────────────────────────────────
// 13. RENDER MENU
// ─────────────────────────────────────────────
function renderMenu() {
  var grid = el('menuGrid');
  if (!grid) return;
  var search = getVal('globalSearch').toLowerCase();
  var filtered = menuItems.filter(function (item) {
    var matchCat = (currentCategory === 'all' || item.category === currentCategory);
    var matchSearch = !search || item.name.toLowerCase().indexOf(search) !== -1 ||
                      (item.brand && item.brand.toLowerCase().indexOf(search) !== -1) ||
                      (item.description && item.description.toLowerCase().indexOf(search) !== -1);
    return matchCat && matchSearch;
  });

  if (filtered.length === 0) {
    grid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--gray-400);padding:40px;">No products found.</p>';
    return;
  }

  var html = '';
  for (var i = 0; i < filtered.length; i++) {
    var item = filtered[i];
    var totalStock = item.stock || 0;
    if (item.sizes && item.sizes.length) {
      totalStock = 0;
      for (var s = 0; s < item.sizes.length; s++) totalStock += num(item.sizes[s].stock);
    }
    var stockBadge = '';
    if (totalStock === 0) stockBadge = '<span class="stock-badge out">Out of Stock</span>';
    else if (totalStock <= 5) stockBadge = '<span class="stock-badge low">Low Stock</span>';

    var catObj = null;
    for (var c = 0; c < categories.length; c++) {
      if (categories[c].id === item.category) { catObj = categories[c]; break; }
    }
    var iconColor = catObj ? catObj.color : 'jade';
    var iconClass = catObj ? catObj.icon  : 'fa-spray-can';

    var imgHtml = '';
    if (item.image) {
      imgHtml = '<img src="' + item.image + '" alt="' + item.name + '" class="product-img" />';
    } else {
      imgHtml = '<div class="product-icon-placeholder cat-' + iconColor + '"><i class="fas ' + iconClass + '"></i></div>';
    }

    var sizeTags = '';
    if (item.sizes && item.sizes.length) {
      for (var t = 0; t < item.sizes.length; t++) {
        sizeTags += '<span class="size-tag">' + item.sizes[t].label + '</span>';
      }
    }

    var displayPrice = item.price;
    var priceSuffix = (item.sizes && item.sizes.length > 1) ? '+' : '';

    html += '<div class="product-card' + (totalStock === 0 ? ' out-of-stock' : '') + '" onclick="handleItemClick(\'' + item.id + '\')">';
    html += '<div class="product-card-img">' + imgHtml + '</div>';
    html += stockBadge;
    html += '<button class="btn-delete-product" onclick="deleteItem(\'' + item.id + '\', event)" title="Delete"><i class="fas fa-trash"></i></button>';
    html += '<div class="product-card-body">';
    html += '<div class="product-name">' + item.name + '</div>';
    if (item.brand) html += '<div class="product-brand">' + item.brand + '</div>';
    if (sizeTags) html += '<div class="size-tags">' + sizeTags + '</div>';
    if (item.description) html += '<div class="product-desc">' + item.description + '</div>';
    html += '<div class="product-footer">';
    html += '<span class="product-price">' + CFG.currency + ' ' + fmt(displayPrice) + priceSuffix + '</span>';
    html += '<button class="btn-add-to-cart" onclick="handleItemClick(\'' + item.id + '\')" title="Add to cart"><i class="fas fa-plus"></i></button>';
    html += '</div>';
    html += '</div>';
    html += '</div>';
  }
  grid.innerHTML = html;
}

// ─────────────────────────────────────────────
// 14. CART
// ─────────────────────────────────────────────
function handleItemClick(itemId) {
  var item = null;
  for (var i = 0; i < menuItems.length; i++) {
    if (menuItems[i].id === itemId) { item = menuItems[i]; break; }
  }
  if (!item) return;

  var totalStock = item.stock || 0;
  if (item.sizes && item.sizes.length) {
    totalStock = 0;
    for (var s = 0; s < item.sizes.length; s++) totalStock += num(item.sizes[s].stock);
  }
  if (totalStock === 0) { showToast('Out of stock', 'warning'); return; }

  if (item.sizes && item.sizes.length > 1) {
    showSizeSelection(item);
  } else if (item.sizes && item.sizes.length === 1) {
    var sz = item.sizes[0];
    addToCart(item, { key: sz.key, label: sz.label, price: sz.price, cost: sz.cost });
  } else {
    addToCart(item, null);
  }
}

function showSizeSelection(item) {
  var html = '<div class="size-selector">';
  html += '<p style="font-size:13px;color:var(--gray-500);margin-bottom:12px;">Choose size for <strong>' + item.name + '</strong></p>';
  html += '<div class="size-btn-grid">';
  for (var i = 0; i < item.sizes.length; i++) {
    var s = item.sizes[i];
    var avail = num(s.stock) > 0 ? '' : ' disabled style="opacity:.45;cursor:not-allowed;"';
    html += '<button class="size-select-btn" ' + avail + ' onclick="selectSizeAndAdd(\'' + item.id + '\',\'' + s.key + '\',' + s.price + ',' + s.cost + ')">';
    html += '<span class="size-label">' + s.label + '</span>';
    html += '<span class="size-price">' + CFG.currency + ' ' + fmt(s.price) + '</span>';
    html += '</button>';
  }
  html += '</div></div>';
  el('sizeSelectionContent').innerHTML = html;
  openModal('sizeSelectionModal');
}

function selectSizeAndAdd(itemId, sizeKey, price, cost) {
  var item = null;
  for (var i = 0; i < menuItems.length; i++) {
    if (menuItems[i].id === itemId) { item = menuItems[i]; break; }
  }
  if (!item) return;
  var sizeObj = null;
  for (var j = 0; j < item.sizes.length; j++) {
    if (item.sizes[j].key === sizeKey) { sizeObj = item.sizes[j]; break; }
  }
  if (!sizeObj) return;
  closeModal('sizeSelectionModal');
  addToCart(item, { key: sizeKey, label: sizeObj.label, price: price, cost: cost });
}

function addToCart(item, sizeInfo) {
  var key = item.id + (sizeInfo ? '_' + sizeInfo.key : '');
  var price = sizeInfo ? sizeInfo.price : item.price;
  var cost  = sizeInfo ? sizeInfo.cost  : item.cost;

  for (var i = 0; i < currentOrder.length; i++) {
    if (currentOrder[i].cartKey === key) {
      currentOrder[i].qty += 1;
      currentOrder[i].total = currentOrder[i].qty * price;
      updateCartDisplay();
      calculateTotals();
      updateCartBadge();
      showToast(item.name + (sizeInfo ? ' (' + sizeInfo.label + ')' : '') + ' qty updated', 'success', 1200);
      return;
    }
  }

  currentOrder.push({
    cartKey:  key,
    id:       item.id,
    name:     item.name,
    brand:    item.brand,
    category: item.category,
    sizeKey:  sizeInfo ? sizeInfo.key   : null,
    sizeLabel:sizeInfo ? sizeInfo.label : null,
    price:    price,
    cost:     cost,
    qty:      1,
    total:    price
  });

  updateCartDisplay();
  calculateTotals();
  updateCartBadge();
  showToast(item.name + (sizeInfo ? ' (' + sizeInfo.label + ')' : '') + ' added to cart', 'success', 1200);

  var cart = el('cartSidebar');
  if (cart && !cart.classList.contains('open')) cart.classList.add('open');
}

function updateQty(cartKey, delta) {
  for (var i = 0; i < currentOrder.length; i++) {
    if (currentOrder[i].cartKey === cartKey) {
      currentOrder[i].qty += delta;
      if (currentOrder[i].qty <= 0) {
        currentOrder.splice(i, 1);
      } else {
        currentOrder[i].total = currentOrder[i].qty * currentOrder[i].price;
      }
      break;
    }
  }
  updateCartDisplay();
  calculateTotals();
  updateCartBadge();
}

function toggleCart() {
  var cart = el('cartSidebar');
  if (cart) cart.classList.toggle('open');
}

function updateCartBadge() {
  var total = 0;
  for (var i = 0; i < currentOrder.length; i++) total += currentOrder[i].qty;
  var badge = el('cartBadge');
  if (badge) badge.innerHTML = total;
  var payBtn = el('payBtn');
  if (payBtn) payBtn.disabled = (currentOrder.length === 0);
}

function updateCartDisplay() {
  var container = el('cartItems');
  if (!container) return;
  if (currentOrder.length === 0) {
    container.innerHTML = '<div class="cart-empty"><i class="fas fa-shopping-bag"></i><p>Cart is empty</p></div>';
    return;
  }
  var html = '';
  for (var i = 0; i < currentOrder.length; i++) {
    var ci = currentOrder[i];
    html += '<div class="cart-item">';
    html += '<div class="cart-item-info">';
    html += '<span class="cart-item-name">' + ci.name + (ci.sizeLabel ? ' <small>(' + ci.sizeLabel + ')</small>' : '') + '</span>';
    html += '<span class="cart-item-price">' + CFG.currency + ' ' + fmt(ci.price) + '</span>';
    html += '</div>';
    html += '<div class="cart-item-qty">';
    html += '<button onclick="updateQty(\'' + ci.cartKey + '\',-1)"><i class="fas fa-minus"></i></button>';
    html += '<span>' + ci.qty + '</span>';
    html += '<button onclick="updateQty(\'' + ci.cartKey + '\',1)"><i class="fas fa-plus"></i></button>';
    html += '</div>';
    html += '<span class="cart-item-total">' + CFG.currency + ' ' + fmt(ci.total) + '</span>';
    html += '</div>';
  }
  container.innerHTML = html;
}

// ─────────────────────────────────────────────
// 15. TOTALS & PAYMENT
// ─────────────────────────────────────────────
function calculateTotals() {
  var subtotal = 0;
  for (var i = 0; i < currentOrder.length; i++) subtotal += currentOrder[i].total;

  var discVal  = num(getVal('discountValue'));
  var discType = getVal('discountType');
  var discount = 0;
  if (discType === 'percent') discount = subtotal * discVal / 100;
  else discount = discVal;
  if (discount > subtotal) discount = subtotal;

  var afterDisc = subtotal - discount;

  var applyTax = el('applyTax') && el('applyTax').checked;
  var applySvc = el('applyService') && el('applyService').checked;
  var taxPct = applyTax ? num(getVal('manualTaxAmount')) : 0;
  var svcPct = applySvc ? num(getVal('manualServiceAmount')) : 0;

  var taxAmt = afterDisc * taxPct / 100;
  var svcAmt = afterDisc * svcPct / 100;
  var total  = afterDisc + taxAmt + svcAmt;

  var profit = 0;
  for (var j = 0; j < currentOrder.length; j++) {
    profit += (currentOrder[j].price - currentOrder[j].cost) * currentOrder[j].qty;
  }
  profit -= discount;

  setElText('subtotal',       CFG.currency + ' ' + fmt(subtotal));
  setElText('discountAmount', '- ' + CFG.currency + ' ' + fmt(discount));
  setElText('chargeAmount',   CFG.currency + ' ' + fmt(total));

  calculateChange(total);

  return { subtotal: subtotal, discount: discount, taxPct: taxPct, svcPct: svcPct, taxAmt: taxAmt, svcAmt: svcAmt, total: total, profit: profit };
}

function setPayment(method) {
  paymentMethod = method;
  var btns = ['payCash', 'payCard', 'payTransfer'];
  var methods = ['cash', 'card', 'transfer'];
  var colors = ['jade', 'blue', 'purple'];
  for (var i = 0; i < btns.length; i++) {
    var b = el(btns[i]);
    if (!b) continue;
    b.classList.remove('active');
    if (methods[i] === method) b.classList.add('active');
  }
  var cashDetails = el('cashDetails');
  if (cashDetails) cashDetails.style.display = (method === 'cash') ? 'block' : 'none';
}

function calculateChange(forcedTotal) {
  var total;
  if (forcedTotal !== undefined) {
    total = forcedTotal;
  } else {
    var t = calculateTotals();
    total = t.total;
  }
  var received = num(getVal('cashReceived'));
  var change = received - total;
  var changeEl = el('changeAmount');
  if (changeEl) changeEl.innerHTML = CFG.currency + ' ' + fmt(change < 0 ? 0 : change);
}

// ─────────────────────────────────────────────
// 16. CHECKOUT
// ─────────────────────────────────────────────
function processPayment() {
  if (currentOrder.length === 0) { showToast('Cart is empty', 'warning'); return; }

  var totals = calculateTotals();
  var customer = getVal('customerName').trim() || 'Walk-in Customer';
  var now = new Date();
  var dateTime = now.toISOString().replace('T', ' ').slice(0, 19);
  var saleId = 'TX-' + Date.now();

  var itemsArr = [];
  for (var i = 0; i < currentOrder.length; i++) {
    var ci = currentOrder[i];
    itemsArr.push({
      id:        ci.id,
      name:      ci.name,
      brand:     ci.brand,
      category:  ci.category,
      sizeKey:   ci.sizeKey,
      sizeLabel: ci.sizeLabel,
      qty:       ci.qty,
      price:     ci.price,
      cost:      ci.cost,
      total:     ci.total
    });
  }

  // Deduct stock
  for (var j = 0; j < currentOrder.length; j++) {
    var ci2 = currentOrder[j];
    for (var k = 0; k < menuItems.length; k++) {
      if (menuItems[k].id === ci2.id) {
        if (ci2.sizeKey && menuItems[k].sizes && menuItems[k].sizes.length) {
          for (var s = 0; s < menuItems[k].sizes.length; s++) {
            if (menuItems[k].sizes[s].key === ci2.sizeKey) {
              menuItems[k].sizes[s].stock = Math.max(0, (menuItems[k].sizes[s].stock || 0) - ci2.qty);
            }
          }
        } else {
          menuItems[k].stock = Math.max(0, (menuItems[k].stock || 0) - ci2.qty);
        }
        break;
      }
    }
  }

  var sale = {
    id:        saleId,
    dateTime:  dateTime,
    customer:  customer,
    items:     itemsArr,
    payment:   paymentMethod,
    discount:  totals.discount,
    taxAmt:    totals.taxAmt,
    svcAmt:    totals.svcAmt,
    total:     totals.total,
    profit:    totals.profit,
    taxPct:    totals.taxPct,
    svcPct:    totals.svcPct
  };
  sales.push(sale);

  var orderId = 'ORD-' + Date.now();
  var posOrder = {
    id:           orderId,
    date:         now.toISOString().slice(0, 10),
    customerName: customer,
    phone:        '',
    city:         '',
    address:      '',
    type:         'walkin',
    status:       'pending',
    tracking:     '',
    notes:        '',
    items:        itemsArr,
    discount:     totals.discount,
    shipping:     0,
    total:        totals.total,
    createdAt:    dateTime,
    fromPOS:      true,
    saleId:       saleId
  };
  orders.push(posOrder);

  saveToStorage();

  sheetPost('addSale', {
    id:        saleId,
    dateTime:  dateTime,
    customer:  customer,
    items:     JSON.stringify(itemsArr),
    payment:   paymentMethod,
    discount:  totals.discount,
    taxAmt:    totals.taxAmt,
    svcAmt:    totals.svcAmt,
    total:     totals.total,
    profit:    totals.profit,
    taxPct:    totals.taxPct,
    svcPct:    totals.svcPct
  });

  sheetPost('addOrder', {
    id:           orderId,
    date:         posOrder.date,
    customerName: customer,
    phone:        '',
    city:         '',
    address:      '',
    type:         'walkin',
    status:       'pending',
    tracking:     '',
    notes:        '',
    items:        JSON.stringify(itemsArr),
    discount:     totals.discount,
    shipping:     0,
    total:        totals.total,
    createdAt:    dateTime,
    fromPOS:      true,
    saleId:       saleId
  });

  showReceipt(sale);

  // Reset
  currentOrder = [];
  setVal('customerName',        '');
  setVal('discountValue',       '');
  setVal('cashReceived',        '');
  setVal('manualTaxAmount',     '');
  setVal('manualServiceAmount', '');
  if (el('applyTax'))     el('applyTax').checked     = false;
  if (el('applyService')) el('applyService').checked = false;
  setPayment('cash');
  updateCartDisplay();
  updateCartBadge();
  calculateTotals();
  renderMenu();
}

// ─────────────────────────────────────────────
// 17. RECEIPT
// ─────────────────────────────────────────────
function showReceipt(sale) {
  var html = '';
  html += '<div class="receipt-header">';
  html += '<h2>' + CFG.storeName + '</h2>';
  html += '<p>' + sale.dateTime + '</p>';
  html += '<p><strong>ID:</strong> ' + sale.id + '</p>';
  html += '<p><strong>Customer:</strong> ' + sale.customer + '</p>';
  html += '<p><strong>Payment:</strong> ' + sale.payment.charAt(0).toUpperCase() + sale.payment.slice(1) + '</p>';
  html += '</div>';
  html += '<div class="receipt-divider"></div>';
  html += '<table class="receipt-items">';
  html += '<thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>';
  for (var i = 0; i < sale.items.length; i++) {
    var it = sale.items[i];
    var label = it.name + (it.sizeLabel ? ' (' + it.sizeLabel + ')' : '');
    html += '<tr>';
    html += '<td>' + label + '</td>';
    html += '<td>' + it.qty + '</td>';
    html += '<td>' + CFG.currency + ' ' + fmt(it.price) + '</td>';
    html += '<td>' + CFG.currency + ' ' + fmt(it.total) + '</td>';
    html += '</tr>';
  }
  html += '</tbody></table>';
  html += '<div class="receipt-divider"></div>';
  html += '<div class="receipt-totals">';
  html += '<div class="receipt-row"><span>Subtotal</span><span>' + CFG.currency + ' ' + fmt(sale.total + sale.discount - sale.taxAmt - sale.svcAmt) + '</span></div>';
  if (sale.discount > 0) html += '<div class="receipt-row"><span>Discount</span><span>- ' + CFG.currency + ' ' + fmt(sale.discount) + '</span></div>';
  if (sale.taxAmt  > 0) html += '<div class="receipt-row"><span>Tax (' + sale.taxPct + '%)</span><span>' + CFG.currency + ' ' + fmt(sale.taxAmt) + '</span></div>';
  if (sale.svcAmt  > 0) html += '<div class="receipt-row"><span>Service (' + sale.svcPct + '%)</span><span>' + CFG.currency + ' ' + fmt(sale.svcAmt) + '</span></div>';
  html += '<div class="receipt-row total"><span>Total</span><strong>' + CFG.currency + ' ' + fmt(sale.total) + '</strong></div>';
  html += '</div>';
  html += '<div class="receipt-footer"><p>' + CFG.receiptNote + '</p></div>';

  el('receiptContent').innerHTML = html;
  openModal('receiptModal');
}

function printReceipt() {
  window.print();
}
