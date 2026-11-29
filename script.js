/* ═══════════════════════════════════════════════
   VELIRRA POS — script.js  (complete)
   POS · Inventory · Orders · Analytics
═══════════════════════════════════════════════ */

// ──────────────────────────────────────────────
// 1. STATE
// ──────────────────────────────────────────────
var categories      = [];
var menuItems       = [];
var currentOrder    = [];
var expenses        = [];
var orders          = [];   // COD / prepaid / walk-in order tracking
var sales           = [];   // completed POS transactions

var currentCategory = 'all';
var paymentMethod   = 'cash';
var selectedColor   = { color: 'purple', icon: 'fa-spray-can' };
var selectedItem    = null;
var activeMainTab   = 'pos';
var analyticsPeriod = 'daily';
var charts          = {};   // Chart.js instances keyed by canvas id

var CFG = {
  storeName:   'Velirra Store',
  currency:    '$',
  receiptNote: 'Thank you for shopping at Velirra!',
  sheetId:     '',
  apiKey:      '',
  scriptUrl:   '',
};

var DEFAULT_CATEGORIES = [
  { id: 'perfumes',    name: 'Perfumes',    icon: 'fa-spray-can', color: 'purple' },
  { id: 'mist',        name: 'Mist',        icon: 'fa-wind',      color: 'teal'   },
  { id: 'ittar',       name: 'Ittar',       icon: 'fa-fire',      color: 'brown'  },
  { id: 'body-sprays', name: 'Body Sprays', icon: 'fa-leaf',      color: 'jade'   },
  { id: 'oils',        name: 'Oils',        icon: 'fa-tint',      color: 'yellow' },
  { id: 'chemicals',   name: 'Chemicals',   icon: 'fa-flask',     color: 'orange' },
];

var SIZE_PRESETS = {
  none:   { sizes: [] },
  ml:     { sizes: [{ key:'30ml', label:'30ml' }, { key:'50ml', label:'50ml' }, { key:'100ml', label:'100ml' }] },
  custom: { sizes: [{ key:'size1', label:'Size 1' }, { key:'size2', label:'Size 2' }, { key:'size3', label:'Size 3' }] },
};

var CAT_COLORS = ['#00A86B','#14b8a6','#92400e','#f59e0b','#f97316','#8b5cf6','#ec4899','#3b82f6'];
var CHART_PALETTE = ['#00A86B','#14b8a6','#8b5cf6','#f59e0b','#f97316','#ef4444','#ec4899','#3b82f6'];

// ──────────────────────────────────────────────
// 2. INIT
// ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {
  loadConfig();
  loadFromStorage();
  if (categories.length === 0) { categories = DEFAULT_CATEGORIES.slice(); saveToStorage(); }
  bindEvents();
  updateTopbarBrand();
  renderCategories();
  updateUI();
  updateCartBadge();
  setDefaultAnalyticsDates();
});

// ──────────────────────────────────────────────
// 3. EVENT BINDING
// ──────────────────────────────────────────────
function bindEvents() {
  el('globalSearch')  && el('globalSearch').addEventListener('input', renderMenu);
  el('categoryForm')  && el('categoryForm').addEventListener('submit', saveCategory);
  el('itemForm')      && el('itemForm').addEventListener('submit', saveItem);
  el('itemSizeType')  && el('itemSizeType').addEventListener('change', updateSizeOptions);
  el('uploadArea')    && el('uploadArea').addEventListener('click', function () { el('itemImage') && el('itemImage').click(); });
  el('itemImage')     && el('itemImage').addEventListener('change', previewImage);
  el('removeImage')   && el('removeImage').addEventListener('click', function (e) { e.stopPropagation(); removeImage(); });
  el('cashReceived')  && el('cashReceived').addEventListener('input', calculateChange);
  el('payBtn')        && el('payBtn').addEventListener('click', processPayment);
  el('expenseForm')   && el('expenseForm').addEventListener('submit', saveExpense);
  el('orderForm')     && el('orderForm').addEventListener('submit', saveOrder);

  ['discountValue','discountType','applyTax','applyService','manualTaxAmount','manualServiceAmount'].forEach(function (id) {
    el(id) && el(id).addEventListener('input', calculateTotals);
    el(id) && el(id).addEventListener('change', calculateTotals);
  });
  ['payCash','payCard','payTransfer'].forEach(function (id) {
    var btn = el(id);
    if (btn) btn.addEventListener('click', function () { setPayment(btn.dataset.method); });
  });
  document.querySelectorAll('#colorIconGrid .color-option').forEach(function (btn) {
    btn.addEventListener('click', function () { selectColorOption(btn); });
  });
  document.querySelectorAll('.modal').forEach(function (modal) {
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.classList.remove('active'); });
  });
}

// ──────────────────────────────────────────────
// 4. CONFIG  (brand-aware)
// ──────────────────────────────────────────────

/* Returns the brand object for a given id from config.js BRANDS array */
function getBrand(id) {
  if (typeof BRANDS === 'undefined') return null;
  return BRANDS.find(function (b) { return b.id === id; }) || BRANDS[0] || null;
}

/* Returns the currently active brand object */
function activeBrand() {
  var id = CFG.activeBrandId || (typeof DEFAULT_BRAND_ID !== 'undefined' ? DEFAULT_BRAND_ID : '');
  return getBrand(id) || (typeof BRANDS !== 'undefined' && BRANDS[0]) || null;
}

function saveConfig() { localStorage.setItem('velirra_cfg', JSON.stringify(CFG)); }

function loadConfig() {
  var s = localStorage.getItem('velirra_cfg');
  if (s) { try { CFG = Object.assign({}, CFG, JSON.parse(s)); } catch (e) {} }

  // If no brand was ever set, default to config.js DEFAULT_BRAND_ID
  if (!CFG.activeBrandId) {
    CFG.activeBrandId = (typeof DEFAULT_BRAND_ID !== 'undefined' ? DEFAULT_BRAND_ID : '');
  }

  // Merge active brand values from config.js into CFG (config.js always wins for Sheets fields)
  applyBrandToCFG(CFG.activeBrandId);
}

/*
  Copies the brand's sheetId / apiKey / scriptUrl from config.js into the live CFG.
  storeName / currency / receiptNote can be overridden by the user via Settings.
*/
function applyBrandToCFG(brandId) {
  var brand = getBrand(brandId);
  if (!brand) return;
  CFG.activeBrandId = brand.id;
  // Only overwrite Sheets credentials from config.js — user-editable fields keep their saved values
  if (brand.sheetId)   CFG.sheetId   = brand.sheetId;
  if (brand.apiKey)    CFG.apiKey    = brand.apiKey;
  if (brand.scriptUrl) CFG.scriptUrl = brand.scriptUrl;
  // Apply display defaults only if the user has never set them
  if (!CFG.storeName   || CFG.storeName   === 'Velirra Store') CFG.storeName   = brand.name;
  if (!CFG.currency    || CFG.currency    === '$')             CFG.currency    = brand.currency   || '$';
  if (!CFG.receiptNote || CFG.receiptNote === '')              CFG.receiptNote = brand.receiptNote || '';
}

function onBrandChange() {
  var sel = el('cfg-brand-select');
  if (!sel) return;
  var newId = sel.value;
  applyBrandToCFG(newId);
  saveConfig();
  populateSettingsForm();         // refresh the form fields with the new brand's values
  updateBrandActiveInfo(newId);
  showToast('Switched to ' + (getBrand(newId) || {}).name, 'success');
  // Update the logo/greeting in the topbar
  updateTopbarBrand();
}

function updateBrandActiveInfo(brandId) {
  var infoEl = el('brand-active-info');
  var nameEl = el('brand-active-name');
  var brand  = getBrand(brandId);
  if (infoEl) infoEl.style.display = brand ? 'block' : 'none';
  if (nameEl && brand) nameEl.textContent = brand.name;
  var labelEl = el('cfg-brand-label');
  if (labelEl && brand) labelEl.textContent = brand.name;
}

function updateTopbarBrand() {
  var brand = activeBrand();
  if (!brand) return;
  // Update the logo text
  var h1 = document.querySelector('.logo-text h1');
  if (h1) h1.textContent = brand.name + ' POS';
  // Update page title
  document.title = brand.name + ' POS';
}

function populateSettingsForm() {
  setVal('cfg-store-name',  CFG.storeName);
  setVal('cfg-currency',    CFG.currency);
  setVal('cfg-receipt-note',CFG.receiptNote);
  setVal('cfg-sheet-id',    CFG.sheetId);
  setVal('cfg-api-key',     CFG.apiKey);
  setVal('cfg-script-url',  CFG.scriptUrl);

  // Populate brand dropdown from config.js BRANDS
  var sel = el('cfg-brand-select');
  if (sel && typeof BRANDS !== 'undefined') {
    sel.innerHTML = BRANDS.map(function (b) {
      return '<option value="' + b.id + '"' + (b.id === CFG.activeBrandId ? ' selected' : '') + '>' + b.name + '</option>';
    }).join('');
  }

  updateBrandActiveInfo(CFG.activeBrandId);
  renderBrandsOverview();
}

function renderBrandsOverview() {
  var cont = el('brands-overview'); if (!cont) return;
  if (typeof BRANDS === 'undefined' || !BRANDS.length) {
    cont.innerHTML = '<p style="color:var(--gray-400);font-size:12px;">No brands defined in config.js.</p>';
    return;
  }
  cont.innerHTML = '<div style="display:flex;flex-direction:column;gap:8px;">' +
    BRANDS.map(function (b) {
      var isActive = b.id === CFG.activeBrandId;
      return '<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;background:' + (isActive ? 'var(--jade-soft)' : 'var(--gray-50)') + ';border-radius:var(--radius-sm);border:1.5px solid ' + (isActive ? 'var(--jade)' : 'var(--gray-200)') + ';">' +
        '<div style="flex:1;">' +
          '<strong style="font-size:13px;color:var(--gray-800);">' + b.name + '</strong>' +
          '<div style="font-size:11px;color:var(--gray-500);margin-top:2px;">Currency: ' + (b.currency || '—') + ' &nbsp;·&nbsp; Sheet: ' + (b.sheetId ? b.sheetId.slice(0,16)+'…' : '<em>not set</em>') + ' &nbsp;·&nbsp; Script: ' + (b.scriptUrl ? '✓ set' : '<em>not set</em>') + '</div>' +
        '</div>' +
        (isActive
          ? '<span style="font-size:11px;font-weight:600;color:var(--jade-dark);"><i class="fas fa-check-circle"></i> Active</span>'
          : '<button class="btn-outline" style="padding:4px 12px;font-size:11px;" onclick="switchBrand(\'' + b.id + '\')">Switch</button>') +
      '</div>';
    }).join('') + '</div>';
}

function switchBrand(brandId) {
  applyBrandToCFG(brandId);
  saveConfig();
  populateSettingsForm();
  updateTopbarBrand();
  showToast('Switched to ' + (getBrand(brandId) || {}).name, 'success');
}

function openSettings() { populateSettingsForm(); openModal('settingsModal'); }

function saveStoreSettings() {
  CFG.storeName   = getVal('cfg-store-name')   || activeBrand().name || 'Velirra Store';
  CFG.currency    = getVal('cfg-currency')     || '$';
  CFG.receiptNote = getVal('cfg-receipt-note') || '';
  saveConfig(); showToast('Store settings saved', 'success');
}

function saveAndTestSheets() {
  // Persist user-entered values back to CFG (overrides config.js for this session)
  CFG.sheetId   = getVal('cfg-sheet-id')   || '';
  CFG.apiKey    = getVal('cfg-api-key')    || '';
  CFG.scriptUrl = getVal('cfg-script-url') || '';
  saveConfig();
  var statusEl = el('sheets-status');
  if (!CFG.sheetId || !CFG.apiKey) {
    if (statusEl) { statusEl.textContent = '⚠ Fill in Sheet ID and API Key'; statusEl.style.color = 'var(--yellow)'; } return;
  }
  if (statusEl) { statusEl.textContent = 'Testing…'; statusEl.style.color = 'var(--gray-500)'; }
  fetch('https://sheets.googleapis.com/v4/spreadsheets/' + CFG.sheetId + '?key=' + CFG.apiKey)
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (data.error) throw new Error(data.error.message);
      if (statusEl) { statusEl.textContent = '✓ Connected: "' + (data.properties && data.properties.title) + '"'; statusEl.style.color = 'var(--jade)'; }
      showToast('Google Sheets connected!', 'success');
    })
    .catch(function (err) { if (statusEl) { statusEl.textContent = '✗ ' + err.message; statusEl.style.color = 'var(--red)'; } });
}

// ──────────────────────────────────────────────
// 5. STORAGE
// ──────────────────────────────────────────────
function saveToStorage() {
  localStorage.setItem('velirra_categories', JSON.stringify(categories));
  localStorage.setItem('velirra_menu',       JSON.stringify(menuItems));
  localStorage.setItem('velirra_expenses',   JSON.stringify(expenses));
  localStorage.setItem('velirra_orders',     JSON.stringify(orders));
  localStorage.setItem('velirra_sales',      JSON.stringify(sales));
}
function loadFromStorage() {
  try {
    var c = localStorage.getItem('velirra_categories');
    var m = localStorage.getItem('velirra_menu');
    var e = localStorage.getItem('velirra_expenses');
    var o = localStorage.getItem('velirra_orders');
    var s = localStorage.getItem('velirra_sales');
    if (c) categories = JSON.parse(c);
    if (m) menuItems  = JSON.parse(m);
    if (e) expenses   = JSON.parse(e);
    if (o) orders     = JSON.parse(o);
    if (s) sales      = JSON.parse(s);
  } catch (e) {}
}

// ──────────────────────────────────────────────
// 6. UI STATE
// ──────────────────────────────────────────────
function updateUI() {
  var hasItems    = menuItems.length > 0;
  var emptyState  = el('emptyState');
  var menuSection = el('menuSection');
  if (emptyState)  emptyState.style.display  = hasItems ? 'none' : 'flex';
  if (menuSection) menuSection.style.display = hasItems ? 'block' : 'none';
  if (hasItems) { renderCategories(); renderMenu(); }
}

// ──────────────────────────────────────────────
// 7. TAB SWITCHING
// ──────────────────────────────────────────────
function switchMainTab(tab) {
  activeMainTab = tab;
  ['pos','inventory','orders','analytics'].forEach(function (t) {
    var panel = el('mainTab-' + t);
    var btn   = el('tabBtn' + t.charAt(0).toUpperCase() + t.slice(1));
    if (panel) panel.style.display = t === tab ? '' : 'none';
    if (btn)   btn.classList.toggle('active', t === tab);
  });
  el('btnBuildMenu') && (el('btnBuildMenu').style.display = tab === 'pos' ? '' : 'none');
  el('btnCart')      && (el('btnCart').style.display      = tab === 'pos' ? '' : 'none');
  if (tab === 'inventory') refreshInventoryTab();
  if (tab === 'orders')    refreshOrdersTab();
  if (tab === 'analytics') setTimeout(refreshAnalytics, 50);
}

// ──────────────────────────────────────────────
// 8. CATEGORY MANAGEMENT
// ──────────────────────────────────────────────
function openCategoryManager() { openModal('categoryModal'); renderCategoryGrid(); }
function selectColorOption(btn) {
  document.querySelectorAll('#colorIconGrid .color-option').forEach(function (b) { b.classList.remove('active'); });
  btn.classList.add('active');
  selectedColor = { color: btn.dataset.color, icon: btn.dataset.icon };
}
function saveCategory(e) {
  e.preventDefault();
  var name = getVal('catName').trim();
  if (!name) { showToast('Enter a category name', 'error'); return; }
  var id = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  if (categories.find(function (c) { return c.id === id; })) { showToast('Category already exists', 'error'); return; }
  categories.push({ id: id, name: name, icon: selectedColor.icon, color: selectedColor.color });
  saveToStorage();
  el('categoryForm').reset();
  selectedColor = { color: 'purple', icon: 'fa-spray-can' };
  document.querySelectorAll('#colorIconGrid .color-option').forEach(function (b, i) { b.classList.toggle('active', i === 0); });
  renderCategoryGrid(); renderCategories(); updateUI();
  showToast('"' + name + '" created!', 'success');
}
function renderCategoryGrid() {
  var grid = el('categoryGrid');
  if (!grid) return;
  if (!categories.length) { grid.innerHTML = '<p style="color:var(--gray-400);text-align:center;padding:20px;font-size:13px;">No categories yet.</p>'; return; }
  grid.innerHTML = categories.map(function (cat) {
    var count = menuItems.filter(function (i) { return i.category === cat.id; }).length;
    return '<div class="category-card-manage"><div class="cat-actions"><button class="btn-icon" onclick="deleteCategory(\'' + cat.id + '\')"><i class="fas fa-trash" style="font-size:11px;color:var(--red)"></i></button></div>' +
      '<div class="cat-icon gradient-' + cat.color + '"><i class="fas ' + cat.icon + '"></i></div><h4>' + cat.name + '</h4><span>' + count + ' products</span></div>';
  }).join('');
}
function deleteCategory(id) {
  if (!confirm('Delete this category? All products in it will also be removed.')) return;
  categories = categories.filter(function (c) { return c.id !== id; });
  menuItems  = menuItems.filter(function (i) { return i.category !== id; });
  saveToStorage(); renderCategoryGrid(); renderCategories(); updateUI();
  showToast('Category deleted', 'warning');
}
function renderCategories() {
  var list = el('categoryList');
  if (!list) return;
  var html = '<div class="category-item ' + (currentCategory === 'all' ? 'active' : '') + '" onclick="selectCategory(\'all\')">' +
    '<div class="category-icon" style="background:linear-gradient(135deg,#6b7280,#4b5563);"><i class="fas fa-border-all"></i></div>' +
    '<div class="category-info"><h4>All Products</h4><span>' + menuItems.length + ' items</span></div></div>';
  categories.forEach(function (cat) {
    var count = menuItems.filter(function (i) { return i.category === cat.id; }).length;
    html += '<div class="category-item ' + (currentCategory === cat.id ? 'active' : '') + '" onclick="selectCategory(\'' + cat.id + '\')">' +
      '<div class="category-icon gradient-' + cat.color + '"><i class="fas ' + cat.icon + '"></i></div>' +
      '<div class="category-info"><h4>' + cat.name + '</h4><span>' + count + ' items</span></div></div>';
  });
  list.innerHTML = html;
  var sel = el('itemCategory');
  if (sel) sel.innerHTML = '<option value="">Select category...</option>' +
    categories.map(function (c) { return '<option value="' + c.id + '">' + c.name + '</option>'; }).join('');
}
function selectCategory(id) {
  currentCategory = id;
  var cat = categories.find(function (c) { return c.id === id; });
  setElText('currentCategoryTitle', id === 'all' ? 'All Products' : (cat ? cat.name : 'Products'));
  renderCategories(); renderMenu();
}

// ──────────────────────────────────────────────
// 9. PRODUCT MANAGEMENT
// ──────────────────────────────────────────────
function openMenuBuilder() {
  if (!categories.length) { showToast('Create a category first!', 'error'); openCategoryManager(); return; }
  openItemAdder(null);
}
function openItemAdder(itemData) {
  if (!categories.length) { showToast('Create a category first!', 'error'); return; }
  el('itemForm').reset(); setVal('itemEditId', '');
  el('imagePreview') && (el('imagePreview').style.display = 'none', el('imagePreview').src = '');
  el('uploadPlaceholder') && (el('uploadPlaceholder').style.display = 'flex');
  el('removeImage') && (el('removeImage').style.display = 'none');
  el('itemSizeType').value = 'none';
  el('sizePricesContainer').style.display = 'none';
  el('basePriceRow').style.display = 'grid';
  setElText('itemModalTitle', '<i class="fas fa-plus-circle"></i> Add Perfume');
  if (itemData) {
    setVal('itemEditId', itemData.id); setVal('itemName', itemData.name || '');
    setVal('itemBrand', itemData.brand || ''); setVal('itemCategory', itemData.category || '');
    setVal('itemPrice', itemData.price || ''); setVal('itemCost', itemData.cost || '');
    setVal('itemStock', itemData.stock !== undefined ? itemData.stock : '');
    setVal('itemDescription', itemData.description || '');
    if (itemData.image) {
      el('imagePreview').src = itemData.image; el('imagePreview').style.display = 'block';
      el('uploadPlaceholder').style.display = 'none'; el('removeImage').style.display = 'flex';
    }
    setElText('itemModalTitle', '<i class="fas fa-edit"></i> Edit Perfume');
  }
  openModal('itemModal');
}
function previewImage(e) {
  var file = e.target.files[0]; if (!file) return;
  var reader = new FileReader();
  reader.onload = function (ev) {
    el('imagePreview') && (el('imagePreview').src = ev.target.result, el('imagePreview').style.display = 'block');
    el('uploadPlaceholder') && (el('uploadPlaceholder').style.display = 'none');
    el('removeImage') && (el('removeImage').style.display = 'flex');
  };
  reader.readAsDataURL(file);
}
function removeImage() {
  el('itemImage') && (el('itemImage').value = '');
  el('imagePreview') && (el('imagePreview').style.display = 'none', el('imagePreview').src = '');
  el('uploadPlaceholder') && (el('uploadPlaceholder').style.display = 'flex');
  el('removeImage') && (el('removeImage').style.display = 'none');
}
function updateSizeOptions() {
  var type = getVal('itemSizeType');
  el('sizePricesContainer').style.display = type === 'none' ? 'none' : 'block';
  el('basePriceRow').style.display        = type === 'none' ? 'grid' : 'none';
  if (type === 'none') return;
  el('sizeInputs').innerHTML = SIZE_PRESETS[type].sizes.map(function (s) {
    return '<div class="size-price-row"><label>' + s.label + '</label>' +
      '<div class="input-prefix"><span>' + CFG.currency + '</span>' +
      '<input type="number" class="size-price-input" data-size="' + s.key + '" placeholder="0.00" min="0" step="0.01"/></div></div>';
  }).join('');
}
function collectSizePrices() {
  var type = getVal('itemSizeType');
  if (type === 'none') return null;
  var prices = {}; var selected = [];
  SIZE_PRESETS[type].sizes.forEach(function (s) {
    var inp = document.querySelector('.size-price-input[data-size="' + s.key + '"]');
    var val = parseFloat(inp && inp.value);
    if (val > 0) { prices[s.key] = val; selected.push(s.key); }
  });
  if (!selected.length) { showToast('Enter at least one size price', 'error'); return undefined; }
  return { type: type, prices: prices, selectedSizes: selected };
}
function saveItem(e) {
  e.preventDefault();
  var editId = getVal('itemEditId'), name = getVal('itemName').trim(), brand = getVal('itemBrand').trim();
  var category = getVal('itemCategory'), desc = getVal('itemDescription').trim();
  var stock = parseInt(getVal('itemStock')) || 0, cost = parseFloat(getVal('itemCost')) || 0;
  var imgEl = el('imagePreview'), image = imgEl && imgEl.style.display !== 'none' ? imgEl.src : null;
  if (!name)     { showToast('Product name is required', 'error'); return; }
  if (!category) { showToast('Select a category', 'error'); return; }
  var sizeType = getVal('itemSizeType'), price = 0, sizes = null;
  if (sizeType === 'none') {
    price = parseFloat(getVal('itemPrice'));
    if (!price || price <= 0) { showToast('Enter a valid price', 'error'); return; }
  } else {
    var result = collectSizePrices(); if (result === undefined) return;
    sizes = result; if (sizes) price = Math.min.apply(null, Object.values(sizes.prices));
  }
  if (editId) {
    var idx = menuItems.findIndex(function (p) { return String(p.id) === String(editId); });
    if (idx >= 0) menuItems[idx] = Object.assign({}, menuItems[idx], { name:name, brand:brand, price:price, cost:cost, stock:stock, category:category, description:desc, image: image || menuItems[idx].image, sizes:sizes });
    saveToStorage(); closeModal('itemModal'); renderMenu(); renderCategories(); updateUI();
    showToast(name + ' updated!', 'success');
  } else {
    var item = { id: Date.now(), name:name, brand:brand, price:price, cost:cost, stock:stock, category:category, description:desc, image:image, sizes:sizes };
    menuItems.push(item); saveToStorage(); pushProductToSheets(item);
    closeModal('itemModal'); renderMenu(); renderCategories(); updateUI();
    showToast(name + ' added!', 'success');
  }
}
function deleteItem(itemId, event) {
  event.stopPropagation(); if (!confirm('Delete this product?')) return;
  menuItems = menuItems.filter(function (i) { return i.id !== itemId; });
  saveToStorage(); renderMenu(); renderCategories(); showToast('Product deleted', 'warning');
}

// ──────────────────────────────────────────────
// 10. RENDER MENU
// ──────────────────────────────────────────────
function renderMenu() {
  var grid = el('menuGrid'); if (!grid) return;
  var q = (el('globalSearch') ? el('globalSearch').value : '').toLowerCase();
  var items = currentCategory === 'all' ? menuItems.slice() : menuItems.filter(function (i) { return i.category === currentCategory; });
  if (q) items = items.filter(function (i) { return i.name.toLowerCase().indexOf(q) >= 0 || (i.brand || '').toLowerCase().indexOf(q) >= 0; });
  if (!items.length) {
    grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:48px;color:var(--gray-400);"><i class="fas fa-search" style="font-size:32px;margin-bottom:12px;display:block;opacity:.4;"></i><p style="font-size:14px;">No products found</p></div>';
    return;
  }
  grid.innerHTML = items.map(function (item) {
    var cat   = categories.find(function (c) { return c.id === item.category; });
    var oos   = typeof item.stock === 'number' && item.stock === 0;
    var low   = !oos && typeof item.stock === 'number' && item.stock > 0 && item.stock <= 5;
    var badge = oos ? '<span class="out-of-stock-badge">Out of Stock</span>' : low ? '<span class="low-stock-badge">Low: ' + item.stock + '</span>' : '';
    var sizeTags = '';
    if (item.sizes && item.sizes.selectedSizes && item.sizes.selectedSizes.length) {
      var preset = SIZE_PRESETS[item.sizes.type];
      sizeTags = '<div class="size-options-preview">' + item.sizes.selectedSizes.map(function (k) {
        var s = preset && preset.sizes.find(function (x) { return x.key === k; });
        return s ? '<span class="size-tag">' + s.label + '</span>' : '';
      }).join('') + '</div>';
    }
    var priceDisplay = item.sizes
      ? CFG.currency + fmt(Math.min.apply(null, Object.values(item.sizes.prices))) + '<sub>+</sub>'
      : CFG.currency + fmt(item.price);
    return '<div class="menu-card" onclick="handleItemClick(' + item.id + ')">' +
      '<div class="menu-image">' +
        (item.image ? '<img src="' + item.image + '" alt="' + item.name + '" />' : '<div class="menu-image-placeholder"><i class="fas ' + (cat ? cat.icon : 'fa-spray-can') + '"></i></div>') +
        badge + '<button class="delete-btn" onclick="deleteItem(' + item.id + ',event)"><i class="fas fa-trash"></i></button>' +
      '</div><div class="menu-info"><h3>' + item.name + '</h3>' +
      (item.brand ? '<div class="menu-brand">' + item.brand + '</div>' : '') + sizeTags +
      '<p>' + (item.description || 'No description') + '</p>' +
      '<div class="menu-footer"><span class="menu-price">' + priceDisplay + '</span>' +
      '<button class="btn-add" onclick="event.stopPropagation();handleItemClick(' + item.id + ')"><i class="fas fa-plus"></i></button></div></div></div>';
  }).join('');
}

// ──────────────────────────────────────────────
// 11. CART
// ──────────────────────────────────────────────
function handleItemClick(itemId) {
  var item = menuItems.find(function (i) { return i.id === itemId; }); if (!item) return;
  if (typeof item.stock === 'number' && item.stock === 0) { showToast('Out of stock', 'error'); return; }
  if (item.sizes && item.sizes.selectedSizes && item.sizes.selectedSizes.length > 1) {
    showSizeSelection(item);
  } else if (item.sizes && item.sizes.selectedSizes && item.sizes.selectedSizes.length === 1) {
    var k = item.sizes.selectedSizes[0], preset = SIZE_PRESETS[item.sizes.type];
    var sObj = preset && preset.sizes.find(function (s) { return s.key === k; });
    addToCart(item, { key: k, label: sObj ? sObj.label : k, price: item.sizes.prices[k] });
  } else { addToCart(item, null); }
}
function showSizeSelection(item) {
  selectedItem = item;
  var preset = SIZE_PRESETS[item.sizes.type];
  var html = '<h4 style="margin-bottom:16px;font-size:15px;font-weight:700;">' + item.name + '</h4><div class="size-selector">';
  item.sizes.selectedSizes.forEach(function (k) {
    var sObj = preset && preset.sizes.find(function (s) { return s.key === k; }), price = item.sizes.prices[k];
    if (sObj && price > 0) html += '<button type="button" class="size-btn" onclick="selectSizeAndAdd(\'' + k + '\',' + price + ')"><span class="size-label">' + sObj.label + '</span><span class="size-price">' + CFG.currency + fmt(price) + '</span></button>';
  });
  html += '</div>';
  el('sizeSelectionContent').innerHTML = html; openModal('sizeSelectionModal');
}
function selectSizeAndAdd(sizeKey, price) {
  if (!selectedItem) return;
  var preset = SIZE_PRESETS[selectedItem.sizes.type];
  var sObj = preset && preset.sizes.find(function (s) { return s.key === sizeKey; });
  addToCart(selectedItem, { key: sizeKey, label: sObj ? sObj.label : sizeKey, price: price });
  closeModal('sizeSelectionModal'); selectedItem = null;
}
function addToCart(item, sizeInfo) {
  var price = sizeInfo ? sizeInfo.price : item.price, sizeKey = sizeInfo ? sizeInfo.key : null;
  var existing = currentOrder.find(function (c) { return c.id === item.id && c.sizeKey === sizeKey; });
  if (existing) { existing.quantity++; }
  else currentOrder.push({ id: item.id, name: item.name, brand: item.brand || '', price: price, cost: item.cost || 0, image: item.image, quantity: 1, sizeKey: sizeKey, sizeLabel: sizeInfo ? sizeInfo.label : null });
  updateCartDisplay(); updateCartBadge();
  if (window.innerWidth <= 900) { el('cartSidebar') && el('cartSidebar').classList.add('open'); }
  showToast(item.name + (sizeInfo ? ' (' + sizeInfo.label + ')' : '') + ' added', 'success');
}
function updateQty(id, sizeKey, delta) {
  var realKey = sizeKey === '' ? null : sizeKey;
  var idx = currentOrder.findIndex(function (c) { return c.id === id && c.sizeKey === realKey; }); if (idx < 0) return;
  currentOrder[idx].quantity += delta;
  if (currentOrder[idx].quantity <= 0) currentOrder.splice(idx, 1);
  updateCartDisplay(); updateCartBadge();
}
function toggleCart() { el('cartSidebar') && el('cartSidebar').classList.toggle('open'); }
function updateCartBadge() {
  var badge = el('cartBadge');
  if (badge) badge.textContent = currentOrder.reduce(function (s, i) { return s + i.quantity; }, 0);
}
function updateCartDisplay() {
  var container = el('cartItems'); if (!container) return;
  if (!currentOrder.length) {
    container.innerHTML = '<div class="cart-empty"><i class="fas fa-shopping-bag"></i><p>Cart is empty</p></div>';
    calculateTotals(); return;
  }
  container.innerHTML = currentOrder.map(function (item) {
    return '<div class="cart-item">' +
      (item.image ? '<img src="' + item.image + '" alt="' + item.name + '" />' : '<div class="cart-img-placeholder"><i class="fas fa-spray-can"></i></div>') +
      '<div class="cart-item-info"><h4>' + item.name + '</h4>' + (item.sizeLabel ? '<span class="size-badge">' + item.sizeLabel + '</span>' : '') +
      '<span>' + CFG.currency + fmt(item.price) + ' each</span>' +
      '<div class="cart-item-actions"><button class="qty-btn" onclick="updateQty(' + item.id + ',\'' + (item.sizeKey || '') + '\',-1)"><i class="fas fa-minus"></i></button>' +
      '<span class="qty-num">' + item.quantity + '</span>' +
      '<button class="qty-btn" onclick="updateQty(' + item.id + ',\'' + (item.sizeKey || '') + '\',1)"><i class="fas fa-plus"></i></button></div></div>' +
      '<div class="cart-item-price">' + CFG.currency + fmt(item.price * item.quantity) + '</div></div>';
  }).join('');
  calculateTotals();
}

// ──────────────────────────────────────────────
// 12. TOTALS & PAYMENT
// ──────────────────────────────────────────────
function calculateTotals() {
  var subtotal = currentOrder.reduce(function (s, i) { return s + i.price * i.quantity; }, 0);
  var discVal  = parseFloat(el('discountValue') ? el('discountValue').value : 0) || 0;
  var discType = el('discountType')  ? el('discountType').value  : 'fixed';
  var discount = discType === 'percent' ? subtotal * (discVal / 100) : discVal;
  var applyTax = el('applyTax')    && el('applyTax').checked;
  var applySvc = el('applyService') && el('applyService').checked;
  var taxPct   = applyTax ? (parseFloat(el('manualTaxAmount')     && el('manualTaxAmount').value)     || 0) : 0;
  var svcPct   = applySvc ? (parseFloat(el('manualServiceAmount') && el('manualServiceAmount').value) || 0) : 0;
  var taxable  = subtotal - discount, taxAmt = taxable * (taxPct / 100), svcAmt = taxable * (svcPct / 100);
  var total    = Math.max(0, taxable + taxAmt + svcAmt);
  setElText('subtotal',       CFG.currency + fmt(subtotal));
  setElText('discountAmount', '-' + CFG.currency + fmt(discount));
  setElText('chargeAmount',   CFG.currency + fmt(total));
  if (el('payBtn')) el('payBtn').disabled = !currentOrder.length || total <= 0;
  calculateChange();
  return { subtotal: subtotal, discount: discount, taxAmt: taxAmt, svcAmt: svcAmt, total: total, taxPct: taxPct, svcPct: svcPct };
}
function setPayment(method) {
  paymentMethod = method;
  document.querySelectorAll('.payment-btn').forEach(function (btn) { btn.classList.toggle('active', btn.dataset.method === method); });
  el('cashDetails') && el('cashDetails').classList.toggle('show', method === 'cash');
}
function calculateChange() {
  var total    = parseFloat((el('chargeAmount') ? el('chargeAmount').textContent : '0').replace(/[^0-9.]/g, '')) || 0;
  var received = parseFloat(el('cashReceived') ? el('cashReceived').value : 0) || 0;
  setElText('changeAmount', CFG.currency + fmt(Math.max(0, received - total)));
}

// ──────────────────────────────────────────────
// 13. CHECKOUT
// ──────────────────────────────────────────────
function processPayment() {
  if (!currentOrder.length) return;
  var totals   = calculateTotals();
  var customer = getVal('customerName').trim();
  var sid      = 'TX-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  var sale = {
    id: sid, dateTime: new Date().toISOString(), customer: customer,
    items: currentOrder.map(function (i) { return { id: i.id, name: i.name, sizeLabel: i.sizeLabel, price: i.price, cost: i.cost, quantity: i.quantity }; }),
    payment: paymentMethod, discount: totals.discount, taxAmt: totals.taxAmt, svcAmt: totals.svcAmt,
    total: totals.total, profit: currentOrder.reduce(function (s, i) { return s + (i.price - i.cost) * i.quantity; }, 0) - totals.discount,
    taxPct: totals.taxPct, svcPct: totals.svcPct,
  };
  currentOrder.forEach(function (ci) {
    var p = menuItems.find(function (x) { return x.id === ci.id; });
    if (p && typeof p.stock === 'number') p.stock = Math.max(0, p.stock - ci.quantity);
  });
  sales.push(sale);

  // ── Mirror this POS sale into Order Tracking ──
  // Type = walk-in, Status = delivered (it was paid on the spot)
  var posOrder = {
    id:           sale.id,
    date:         sale.dateTime.slice(0, 10),
    customerName: sale.customer || 'Walk-in Customer',
    phone:        '',
    city:         '',
    address:      '',
    type:         'walkin',
    status:       'delivered',
    tracking:     '',
    notes:        'POS sale — ' + sale.payment + ' payment',
    items:        sale.items.map(function (i) {
      return { name: i.name + (i.sizeLabel ? ' (' + i.sizeLabel + ')' : ''), qty: i.quantity, price: i.price };
    }),
    discount:     sale.discount,
    shipping:     0,
    total:        sale.total,
    createdAt:    sale.dateTime,
    fromPOS:      true,   // flag so it shows as POS origin in the orders table
  };
  orders.push(posOrder);

  saveToStorage(); showReceipt(sale); pushSaleToSheets(sale); pushOrderToSheets(posOrder);
  currentOrder = [];
  ['discountValue','customerName','cashReceived','manualTaxAmount','manualServiceAmount'].forEach(function (id) { el(id) && (el(id).value = ''); });
  el('applyTax')     && (el('applyTax').checked     = false);
  el('applyService') && (el('applyService').checked  = false);
  updateCartDisplay(); updateCartBadge(); renderMenu();
  showToast('Sale completed!', 'success');
}

// ──────────────────────────────────────────────
// 14. RECEIPT
// ──────────────────────────────────────────────
function showReceipt(sale) {
  var el2 = el('receiptContent'); if (!el2) return;
  var rawSub = sale.items.reduce(function (s, i) { return s + i.price * i.quantity; }, 0);
  el2.innerHTML =
    '<div class="receipt-header"><h2>' + CFG.storeName.toUpperCase() + '</h2>' +
    '<p>' + new Date(sale.dateTime).toLocaleString() + '</p><p>Receipt #' + sale.id.slice(-8) + '</p>' +
    (sale.customer ? '<p>Customer: ' + sale.customer + '</p>' : '') + '</div>' +
    '<div class="receipt-items">' + sale.items.map(function (i) {
      return '<div class="receipt-item"><span>' + i.name + (i.sizeLabel ? ' (' + i.sizeLabel + ')' : '') + ' \xd7' + i.quantity + '</span><span>' + CFG.currency + fmt(i.price * i.quantity) + '</span></div>';
    }).join('') + '</div>' +
    '<div class="receipt-summary">' +
    '<div class="receipt-row"><span>Subtotal</span><span>' + CFG.currency + fmt(rawSub) + '</span></div>' +
    (sale.discount > 0 ? '<div class="receipt-row"><span>Discount</span><span>-' + CFG.currency + fmt(sale.discount) + '</span></div>' : '') +
    (sale.taxAmt > 0   ? '<div class="receipt-row"><span>Tax (' + sale.taxPct + '%)</span><span>' + CFG.currency + fmt(sale.taxAmt) + '</span></div>' : '') +
    (sale.svcAmt > 0   ? '<div class="receipt-row"><span>Service (' + sale.svcPct + '%)</span><span>' + CFG.currency + fmt(sale.svcAmt) + '</span></div>' : '') +
    '<div class="receipt-row total"><span>TOTAL</span><span>' + CFG.currency + fmt(sale.total) + '</span></div>' +
    '<div class="receipt-row"><span>Payment</span><span>' + sale.payment.toUpperCase() + '</span></div>' +
    '</div><div class="receipt-footer">' + CFG.receiptNote + '</div>';
  openModal('receiptModal');
}
function printReceipt() { window.print(); }

// ──────────────────────────────────────────────
// 15. GOOGLE SHEETS
// ──────────────────────────────────────────────
function syncProductsFromSheets() {
  if (!CFG.sheetId || !CFG.apiKey) { showToast('Configure Google Sheets in Settings first', 'warning'); return; }
  showToast('Syncing products…');
  fetch('https://sheets.googleapis.com/v4/spreadsheets/' + CFG.sheetId + '/values/Products!A2:I1000?key=' + CFG.apiKey)
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (data.error) throw new Error(data.error.message);
      var rows = data.values || [];
      if (!rows.length) { showToast('No products found in sheet', 'warning'); return; }
      menuItems = rows.map(function (r) {
        return { id: parseInt(r[0]) || Date.now(), name: r[1] || 'Unnamed', brand: r[2] || '', category: (r[3] || '').toLowerCase(), size: r[4] || '', price: parseFloat(r[5]) || 0, cost: parseFloat(r[6]) || 0, stock: parseInt(r[7]) || 0, description: r[8] || '', image: null, sizes: null };
      });
      saveToStorage(); renderMenu(); renderCategories();
      showToast('Synced ' + menuItems.length + ' products', 'success');
    })
    .catch(function (err) { showToast('Sync failed: ' + err.message, 'error'); });
}
function sheetPost(action, data) {
  if (!CFG.scriptUrl) return;
  fetch(CFG.scriptUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: action, data: data }) }).catch(function () {});
}
function pushSaleToSheets(sale) {
  sheetPost('addSale', { id: sale.id, dateTime: sale.dateTime, customer: sale.customer, items: JSON.stringify(sale.items.map(function (i) { return i.name + (i.sizeLabel ? ' (' + i.sizeLabel + ')' : '') + ' x' + i.quantity; })), payment: sale.payment, discount: sale.discount, total: sale.total, profit: sale.profit });
}
function pushProductToSheets(p) {
  sheetPost('addProduct', { id: p.id, name: p.name, brand: p.brand, category: p.category, size: '', price: p.price, cost: p.cost, stock: p.stock, description: p.description });
}
function pushExpenseToSheets(exp) {
  sheetPost('addExpense', { id: exp.id, date: exp.date, category: exp.category, description: exp.description, amount: exp.amount });
}
function pushOrderToSheets(o) {
  sheetPost('addOrder', { id: o.id, date: o.date, customerName: o.customerName, phone: o.phone, city: o.city, address: o.address, items: JSON.stringify(o.items.map(function (i) { return i.name + ' x' + i.qty; })), discount: o.discount, shipping: o.shipping, total: o.total, type: o.type, status: o.status, tracking: o.tracking || '', notes: o.notes || '' });
}

// ──────────────────────────────────────────────
// 16. INVENTORY TAB
// ──────────────────────────────────────────────
function refreshInventoryTab() {
  renderInventoryStats(); renderInventoryTable(''); renderExpenseTable();
  renderStockByCategory(); renderExpenseBreakdown(); populateAdjProductSelect();
}
function renderInventoryStats() {
  var total = menuItems.length;
  var inStk = menuItems.filter(function (p) { return typeof p.stock === 'number' && p.stock > 5; }).length;
  var low   = menuItems.filter(function (p) { return typeof p.stock === 'number' && p.stock > 0 && p.stock <= 5; }).length;
  var out   = menuItems.filter(function (p) { return typeof p.stock === 'number' && p.stock === 0; }).length;
  var value = menuItems.reduce(function (s, p) { return s + (p.price || 0) * (p.stock || 0); }, 0);
  setElText('statTotalProducts', total); setElText('statInStock', inStk); setElText('statLowStock', low);
  setElText('statOutStock', out); setElText('statInventoryValue', CFG.currency + fmt(value));
}
function renderInventoryTable(filter) {
  var tbody = el('inventoryTableBody'); if (!tbody) return;
  var q = (filter || '').toLowerCase();
  var list = q ? menuItems.filter(function (p) { return p.name.toLowerCase().indexOf(q) >= 0 || (p.brand || '').toLowerCase().indexOf(q) >= 0; }) : menuItems.slice();
  if (!list.length) { tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--gray-400);">No products yet. <button class="btn-primary gradient-jade" onclick="openMenuBuilder()" style="margin-left:8px;padding:6px 14px;font-size:12px;">Add first product</button></td></tr>'; return; }
  tbody.innerHTML = list.map(function (p) {
    var cat    = categories.find(function (c) { return c.id === p.category; });
    var margin = p.cost && p.price ? (((p.price - p.cost) / p.price) * 100).toFixed(0) + '%' : '—';
    var oos    = typeof p.stock === 'number' && p.stock === 0;
    var low    = !oos && typeof p.stock === 'number' && p.stock <= 5;
    var pill   = oos ? '<span class="stock-pill out">Out of Stock</span>' : low ? '<span class="stock-pill low">Low (' + p.stock + ')</span>' : '<span class="stock-pill in">In Stock</span>';
    var catHtml = cat ? '<span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;"><span style="width:18px;height:18px;border-radius:4px;display:grid;place-items:center;font-size:9px;color:white;" class="gradient-' + cat.color + '"><i class="fas ' + cat.icon + '"></i></span>' + cat.name + '</span>' : '—';
    return '<tr><td><strong>' + p.name + '</strong><br><small style="color:var(--gray-400);">' + (p.brand || '—') + '</small></td>' +
      '<td>' + catHtml + '</td>' +
      '<td style="font-weight:600;color:var(--jade-dark);">' + CFG.currency + fmt(p.price) + '</td>' +
      '<td>' + (p.cost ? CFG.currency + fmt(p.cost) : '—') + '</td>' +
      '<td style="color:var(--gray-500);font-size:12px;">' + margin + '</td>' +
      '<td><strong>' + (typeof p.stock === 'number' ? p.stock : '—') + '</strong></td>' +
      '<td>' + pill + '</td>' +
      '<td><button class="btn-outline" style="padding:4px 10px;font-size:11px;" onclick="editFromInv(' + p.id + ')">Edit</button> <button style="padding:4px 10px;font-size:11px;border:1.5px solid var(--red);color:var(--red);background:transparent;border-radius:var(--radius-sm);cursor:pointer;" onclick="deleteFromInv(' + p.id + ')">Delete</button></td></tr>';
  }).join('');
}
function filterInventoryTable() { renderInventoryTable(el('invSearch') ? el('invSearch').value : ''); }
function editFromInv(id) {
  var item = menuItems.find(function (p) { return p.id === id; }); if (!item) return;
  switchMainTab('pos'); setTimeout(function () { openItemAdder(item); }, 50);
}
function deleteFromInv(id) {
  if (!confirm('Delete this product?')) return;
  menuItems = menuItems.filter(function (p) { return p.id !== id; });
  saveToStorage(); refreshInventoryTab(); renderMenu(); renderCategories(); showToast('Product deleted', 'warning');
}
function renderStockByCategory() {
  var cont = el('stockByCat'); if (!cont) return;
  if (!categories.length) { cont.innerHTML = '<p style="color:var(--gray-400);font-size:12px;">No categories yet.</p>'; return; }
  cont.innerHTML = categories.map(function (cat, i) {
    var count = menuItems.filter(function (p) { return p.category === cat.id; }).reduce(function (s, p) { return s + (p.stock || 0); }, 0);
    return '<div class="stock-cat-row"><span class="stock-cat-dot" style="background:' + CAT_COLORS[i % CAT_COLORS.length] + ';"></span><span class="stock-cat-name">' + cat.name + '</span><span class="stock-cat-count">' + count + '</span></div>';
  }).join('');
}
function populateAdjProductSelect() {
  var sel = el('adjProduct'); if (!sel) return;
  sel.innerHTML = '<option value="">Select product…</option>' +
    menuItems.map(function (p) { return '<option value="' + p.id + '">' + p.name + (p.brand ? ' — ' + p.brand : '') + ' (' + (p.stock !== undefined ? p.stock : 0) + ')</option>'; }).join('');
}
function applyStockAdjustment() {
  var id = parseInt(el('adjProduct') ? el('adjProduct').value : 0);
  var amount = parseInt(el('adjAmount') ? el('adjAmount').value : 0);
  var mode   = el('adjMode') ? el('adjMode').value : 'add';
  if (!id || isNaN(amount) || amount < 0) { showToast('Select a product and enter a valid quantity', 'error'); return; }
  var p = menuItems.find(function (x) { return x.id === id; }); if (!p) return;
  var before = p.stock || 0;
  p.stock = mode === 'add' ? before + amount : mode === 'set' ? amount : Math.max(0, before - amount);
  saveToStorage(); refreshInventoryTab(); renderMenu();
  showToast('Stock updated: ' + p.name + ' → ' + p.stock, 'success');
  el('adjAmount') && (el('adjAmount').value = ''); el('adjProduct') && (el('adjProduct').value = '');
}

// ──────────────────────────────────────────────
// 17. EXPENSES
// ──────────────────────────────────────────────
function openAddExpense() {
  el('expenseForm') && el('expenseForm').reset();
  var d = el('expDate'); if (d) d.value = new Date().toISOString().slice(0, 10);
  openModal('expenseModal');
}
function saveExpense(e) {
  e.preventDefault();
  var date = getVal('expDate'), cat = getVal('expCategory'), desc = getVal('expDesc').trim();
  var amount = parseFloat(getVal('expAmount'));
  if (!date || !cat || !desc || isNaN(amount) || amount <= 0) { showToast('Fill in all expense fields', 'error'); return; }
  var exp = { id: 'EXP-' + Date.now(), date: date, category: cat, description: desc, amount: amount };
  expenses.push(exp); saveToStorage(); pushExpenseToSheets(exp);
  closeModal('expenseModal'); renderExpenseTable(); renderExpenseBreakdown();
  showToast('Expense recorded', 'success');
}
function renderExpenseTable() {
  var tbody = el('expenseTableBody'); if (!tbody) return;
  var sorted = expenses.slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
  if (!sorted.length) { tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:28px;color:var(--gray-400);">No expenses recorded yet.</td></tr>'; }
  else tbody.innerHTML = sorted.map(function (exp) {
    return '<tr><td>' + exp.date + '</td><td>' + exp.category + '</td><td>' + exp.description + '</td>' +
      '<td style="font-weight:600;color:var(--red);">' + CFG.currency + fmt(exp.amount) + '</td>' +
      '<td><button style="padding:3px 10px;font-size:11px;border:1.5px solid var(--red);color:var(--red);background:transparent;border-radius:var(--radius-sm);cursor:pointer;" onclick="deleteExpense(\'' + exp.id + '\')">Delete</button></td></tr>';
  }).join('');
  var thisMonth  = new Date().toISOString().slice(0, 7);
  var monthTotal = expenses.filter(function (ex) { return ex.date.startsWith(thisMonth); }).reduce(function (s, ex) { return s + ex.amount; }, 0);
  setElText('expTotalMonth', CFG.currency + fmt(monthTotal));
}
function deleteExpense(id) {
  if (!confirm('Delete this expense?')) return;
  expenses = expenses.filter(function (e) { return e.id !== id; });
  saveToStorage(); renderExpenseTable(); renderExpenseBreakdown(); showToast('Expense deleted', 'warning');
}
function renderExpenseBreakdown() {
  var cont = el('expBreakdown'); if (!cont) return;
  if (!expenses.length) { cont.innerHTML = '<p style="color:var(--gray-400);font-size:12px;">No expenses yet.</p>'; return; }
  var map = {};
  expenses.forEach(function (e) { map[e.category] = (map[e.category] || 0) + e.amount; });
  cont.innerHTML = Object.keys(map).map(function (k) { return [k, map[k]]; }).sort(function (a, b) { return b[1] - a[1]; })
    .map(function (row) { return '<div class="exp-break-row"><span class="exp-break-cat">' + row[0] + '</span><span class="exp-break-amt">' + CFG.currency + fmt(row[1]) + '</span></div>'; }).join('');
}

// ══════════════════════════════════════════════
// 18. ORDER TRACKING
// ══════════════════════════════════════════════
function refreshOrdersTab() {
  renderOrdersKPIs();
  renderOrdersTable(orders);
  populateOrderProductSelect();
}

// ── KPIs ──
function renderOrdersKPIs() {
  var pending    = orders.filter(function (o) { return o.status === 'pending'; });
  var processing = orders.filter(function (o) { return o.status === 'processing'; }).length;
  var dispatched = orders.filter(function (o) { return o.status === 'dispatched'; }).length;
  var delivered  = orders.filter(function (o) { return o.status === 'delivered'; }).length;
  var cancelled  = orders.filter(function (o) { return o.status === 'cancelled'; }).length;
  var pendingCOD = orders.filter(function (o) { return o.type === 'cod' && o.status !== 'delivered' && o.status !== 'cancelled'; })
                         .reduce(function (s, o) { return s + (o.total || 0); }, 0);
  setElText('kpiPending',    pending.length);
  setElText('kpiProcessing', processing);
  setElText('kpiDispatched', dispatched);
  setElText('kpiDelivered',  delivered);
  setElText('kpiCancelled',  cancelled);
  setElText('kpiPendingCOD', CFG.currency + fmt(pendingCOD));
}

// ── Render table ──
function renderOrdersTable(list) {
  var tbody = el('ordersTableBody'); if (!tbody) return;
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:36px;color:var(--gray-400);"><i class="fas fa-truck" style="font-size:28px;display:block;margin-bottom:10px;opacity:.3;"></i>No orders yet.</td></tr>';
    return;
  }
  tbody.innerHTML = list.slice().sort(function (a, b) { return b.date.localeCompare(a.date); }).map(function (o) {
    var itemsSummary = o.items ? o.items.map(function (i) { return i.name + ' x' + i.qty; }).join(', ') : '—';
    var statusOpts   = ['pending','processing','dispatched','delivered','cancelled'].map(function (s) {
      return '<option value="' + s + '"' + (o.status === s ? ' selected' : '') + '>' + s.charAt(0).toUpperCase() + s.slice(1) + '</option>';
    }).join('');
    return '<tr>' +
      '<td style="font-family:monospace;font-size:11px;">' + o.id + '</td>' +
      '<td>' + o.date + '</td>' +
      '<td><strong>' + o.customerName + '</strong></td>' +
      '<td>' + (o.phone || '—') + '</td>' +
      '<td>' + (o.city || '—') + '</td>' +
      '<td style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + itemsSummary + '">' + itemsSummary + '</td>' +
      '<td style="font-weight:700;color:var(--jade-dark);">' + CFG.currency + fmt(o.total) + '</td>' +
      '<td><span class="order-type-pill ' + o.type + '">' + o.type.toUpperCase() + '</span>' +
        (o.fromPOS ? ' <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:4px;background:rgba(0,168,107,.12);color:var(--jade-dark);margin-left:4px;">POS</span>' : '') +
      '</td>' +
      '<td><select class="status-select-inline" onchange="quickUpdateStatus(\'' + o.id + '\',this.value)">' + statusOpts + '</select></td>' +
      '<td style="white-space:nowrap;">' +
        '<button class="btn-outline" style="padding:3px 9px;font-size:11px;" onclick="viewOrderDetail(\'' + o.id + '\')">View</button> ' +
        '<button class="btn-outline" style="padding:3px 9px;font-size:11px;" onclick="editOrder(\'' + o.id + '\')">Edit</button> ' +
        '<button style="padding:3px 9px;font-size:11px;border:1.5px solid var(--red);color:var(--red);background:transparent;border-radius:var(--radius-sm);cursor:pointer;" onclick="deleteOrder(\'' + o.id + '\')">Del</button>' +
      '</td></tr>';
  }).join('');
}

// ── Filter ──
function filterOrders() {
  var q      = (el('orderSearch')       ? el('orderSearch').value.toLowerCase()       : '');
  var status = (el('orderStatusFilter') ? el('orderStatusFilter').value               : 'all');
  var type   = (el('orderTypeFilter')   ? el('orderTypeFilter').value                 : 'all');
  var from   = (el('orderDateFrom')     ? el('orderDateFrom').value                   : '');
  var to     = (el('orderDateTo')       ? el('orderDateTo').value                     : '');
  var list = orders.filter(function (o) {
    if (status !== 'all' && o.status !== status) return false;
    if (type   !== 'all' && o.type   !== type)   return false;
    if (from && o.date < from) return false;
    if (to   && o.date > to)   return false;
    if (q && o.id.toLowerCase().indexOf(q) < 0 && o.customerName.toLowerCase().indexOf(q) < 0 && (o.phone || '').indexOf(q) < 0) return false;
    return true;
  });
  renderOrdersTable(list);
}

// ── Add / Edit ──
function openAddOrder() {
  el('orderForm') && el('orderForm').reset();
  setVal('orderEditId', '');
  setElText('orderModalTitle', '<i class="fas fa-plus"></i> New Order');
  setVal('ordDate', new Date().toISOString().slice(0, 10));
  setVal('ordStatus', 'pending');
  setVal('ordType', 'cod');
  el('orderItemsList').innerHTML = '';
  addOrderItemRow();
  setVal('ordDiscount', '0');
  setVal('ordShipping', '0');
  setElText('ordTotalDisplay', CFG.currency + '0.00');
  openModal('orderModal');
}
function editOrder(id) {
  var o = orders.find(function (x) { return x.id === id; }); if (!o) return;
  el('orderForm') && el('orderForm').reset();
  setVal('orderEditId', o.id);
  setElText('orderModalTitle', '<i class="fas fa-edit"></i> Edit Order');
  setVal('ordCustomerName', o.customerName || ''); setVal('ordPhone', o.phone || '');
  setVal('ordCity', o.city || ''); setVal('ordAddress', o.address || '');
  setVal('ordDate', o.date); setVal('ordType', o.type); setVal('ordStatus', o.status);
  setVal('ordTracking', o.tracking || ''); setVal('ordNotes', o.notes || '');
  setVal('ordDiscount', o.discount || 0); setVal('ordShipping', o.shipping || 0);
  el('orderItemsList').innerHTML = '';
  (o.items || []).forEach(function (item) { addOrderItemRow(item); });
  calcOrderTotal();
  openModal('orderModal');
}
function saveOrder(e) {
  e.preventDefault();
  var editId       = getVal('orderEditId');
  var customerName = getVal('ordCustomerName').trim();
  var phone        = getVal('ordPhone').trim();
  if (!customerName || !phone) { showToast('Customer name and phone are required', 'error'); return; }
  var rows = document.querySelectorAll('.order-item-row');
  var items = [];
  rows.forEach(function (row) {
    var nameEl = row.querySelector('.ord-item-name');
    var qtyEl  = row.querySelector('.ord-item-qty');
    var priceEl= row.querySelector('.ord-item-price');
    var name   = nameEl ? nameEl.value.trim() : '';
    var qty    = parseInt(qtyEl  ? qtyEl.value  : 1) || 1;
    var price  = parseFloat(priceEl ? priceEl.value : 0) || 0;
    if (name) items.push({ name: name, qty: qty, price: price });
  });
  if (!items.length) { showToast('Add at least one item', 'error'); return; }
  var subtotal = items.reduce(function (s, i) { return s + i.price * i.qty; }, 0);
  var discount = parseFloat(getVal('ordDiscount')) || 0;
  var shipping = parseFloat(getVal('ordShipping')) || 0;
  var total    = Math.max(0, subtotal - discount + shipping);
  var o = {
    id:           editId || ('ORD-' + Date.now()),
    date:         getVal('ordDate'),
    customerName: customerName, phone: phone,
    city:         getVal('ordCity').trim(), address: getVal('ordAddress').trim(),
    type:         getVal('ordType'), status: getVal('ordStatus'),
    tracking:     getVal('ordTracking').trim(), notes: getVal('ordNotes').trim(),
    items: items, discount: discount, shipping: shipping, total: total,
    createdAt:    editId ? (orders.find(function (x) { return x.id === editId; }) || {}).createdAt || new Date().toISOString() : new Date().toISOString(),
  };
  if (editId) {
    var idx = orders.findIndex(function (x) { return x.id === editId; });
    if (idx >= 0) orders[idx] = o; else orders.push(o);
  } else { orders.push(o); pushOrderToSheets(o); }
  saveToStorage(); closeModal('orderModal'); refreshOrdersTab();
  showToast('Order ' + (editId ? 'updated' : 'created') + '!', 'success');
}
function deleteOrder(id) {
  if (!confirm('Delete this order?')) return;
  orders = orders.filter(function (o) { return o.id !== id; });
  saveToStorage(); refreshOrdersTab(); showToast('Order deleted', 'warning');
}
function quickUpdateStatus(id, status) {
  var o = orders.find(function (x) { return x.id === id; }); if (!o) return;
  o.status = status; saveToStorage(); renderOrdersKPIs();
  showToast('Status updated to ' + status, 'success');
}

// ── Item rows in order form ──
function populateOrderProductSelect() {
  // used dynamically when adding rows — no-op here (products loaded at runtime in addOrderItemRow)
}
function addOrderItemRow(prefill) {
  var list = el('orderItemsList'); if (!list) return;
  if (!list.querySelector('.order-item-row-labels')) {
    var labels = document.createElement('div');
    labels.className = 'order-item-row-labels';
    labels.innerHTML = '<span>Product / Name</span><span>Qty</span><span>Unit Price</span><span>Line Total</span><span></span>';
    list.appendChild(labels);
  }
  var row = document.createElement('div');
  row.className = 'order-item-row';
  var productOptions = '<option value="">Custom…</option>' + menuItems.map(function (p) { return '<option value="' + p.name + '" data-price="' + p.price + '">' + p.name + (p.brand ? ' — ' + p.brand : '') + '</option>'; }).join('');
  row.innerHTML =
    '<select class="ord-item-name" onchange="onOrderItemSelect(this)">' + productOptions + '</select>' +
    '<input type="number" class="ord-item-qty"   value="' + (prefill ? prefill.qty   : 1)     + '" min="1" step="1"    oninput="calcOrderTotal()" />' +
    '<input type="number" class="ord-item-price" value="' + (prefill ? prefill.price : 0)     + '" min="0" step="0.01" oninput="calcOrderTotal()" />' +
    '<input type="text"   class="ord-item-total" value="' + CFG.currency + fmt(prefill ? prefill.price * prefill.qty : 0) + '" readonly style="background:var(--gray-50);color:var(--jade-dark);font-weight:600;" />' +
    '<button type="button" class="remove-row-btn" onclick="this.closest(\'.order-item-row\').remove();calcOrderTotal();"><i class="fas fa-times"></i></button>';
  if (prefill) {
    var nameEl = row.querySelector('.ord-item-name');
    var matchOpt = Array.from(nameEl.options).find(function (opt) { return opt.value === prefill.name; });
    if (matchOpt) nameEl.value = prefill.name;
    else { matchOpt = new Option(prefill.name, prefill.name); nameEl.appendChild(matchOpt); nameEl.value = prefill.name; }
  }
  list.appendChild(row);
  calcOrderTotal();
}
function onOrderItemSelect(sel) {
  var opt   = sel.options[sel.selectedIndex];
  var price = parseFloat(opt.dataset.price) || 0;
  var row   = sel.closest('.order-item-row');
  if (price > 0) { row.querySelector('.ord-item-price').value = price; }
  calcOrderTotal();
}
function calcOrderTotal() {
  var rows     = document.querySelectorAll('.order-item-row');
  var subtotal = 0;
  rows.forEach(function (row) {
    var qty   = parseFloat(row.querySelector('.ord-item-qty')   ? row.querySelector('.ord-item-qty').value   : 0) || 0;
    var price = parseFloat(row.querySelector('.ord-item-price') ? row.querySelector('.ord-item-price').value : 0) || 0;
    var line  = qty * price; subtotal += line;
    var tot   = row.querySelector('.ord-item-total');
    if (tot) tot.value = CFG.currency + fmt(line);
  });
  var discount = parseFloat(el('ordDiscount') ? el('ordDiscount').value : 0) || 0;
  var shipping = parseFloat(el('ordShipping') ? el('ordShipping').value : 0) || 0;
  var total    = Math.max(0, subtotal - discount + shipping);
  setElText('ordTotalDisplay', CFG.currency + fmt(total));
}

// ── View detail ──
function viewOrderDetail(id) {
  var o = orders.find(function (x) { return x.id === id; }); if (!o) return;
  var body = el('orderDetailBody'); if (!body) return;
  var statusClass = o.status;
  body.innerHTML =
    '<div class="order-detail-section">' +
    '<h4><i class="fas fa-hashtag"></i> Order ' + o.id + ' &nbsp;<span class="order-status-pill ' + statusClass + '">' + o.status + '</span> <span class="order-type-pill ' + o.type + '">' + o.type.toUpperCase() + '</span></h4>' +
    '<div class="order-detail-grid">' +
      df('Date', o.date) + df('Created', new Date(o.createdAt || o.date).toLocaleString()) +
      df('Tracking No.', o.tracking || '—') + df('Notes', o.notes || '—') +
    '</div></div>' +
    '<div class="order-detail-section">' +
    '<h4><i class="fas fa-user"></i> Customer</h4>' +
    '<div class="order-detail-grid">' +
      df('Name', o.customerName) + df('Phone', o.phone || '—') +
      df('City', o.city || '—') + df('Address', o.address || '—') +
    '</div></div>' +
    '<div class="order-detail-section">' +
    '<h4><i class="fas fa-box"></i> Items</h4>' +
    '<table class="inv-table"><thead><tr><th>Product</th><th>Qty</th><th>Unit Price</th><th>Line Total</th></tr></thead>' +
    '<tbody>' + (o.items || []).map(function (i) {
      return '<tr><td>' + i.name + '</td><td>' + i.qty + '</td><td>' + CFG.currency + fmt(i.price) + '</td><td><strong>' + CFG.currency + fmt(i.price * i.qty) + '</strong></td></tr>';
    }).join('') + '</tbody></table></div>' +
    '<div class="order-detail-section">' +
    '<h4><i class="fas fa-calculator"></i> Totals</h4>' +
    '<div class="order-detail-grid">' +
      df('Subtotal', CFG.currency + fmt((o.items || []).reduce(function (s, i) { return s + i.price * i.qty; }, 0))) +
      df('Discount', '-' + CFG.currency + fmt(o.discount || 0)) +
      df('Shipping', CFG.currency + fmt(o.shipping || 0)) +
      '<div class="order-detail-field" style="border:2px solid var(--jade);"><label>TOTAL</label><span style="font-size:18px;color:var(--jade-dark);">' + CFG.currency + fmt(o.total) + '</span></div>' +
    '</div></div>';
  openModal('orderDetailModal');
}
function df(label, value) {
  return '<div class="order-detail-field"><label>' + label + '</label><span>' + (value || '—') + '</span></div>';
}
function printOrderDetail() { window.print(); }

// ══════════════════════════════════════════════
// 19. ANALYTICS
// ══════════════════════════════════════════════
function setDefaultAnalyticsDates() {
  var today = new Date().toISOString().slice(0, 10);
  el('analyticsTo')   && (el('analyticsTo').value   = today);
  el('analyticsFrom') && (el('analyticsFrom').value  = today);
}

function setAnalyticsPeriod(period, btn) {
  analyticsPeriod = period;
  document.querySelectorAll('.period-btn').forEach(function (b) { b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
  var now = new Date(), from = new Date(now), to = new Date(now);
  if (period === 'daily')   { /* today */ }
  if (period === 'weekly')  { from.setDate(from.getDate() - 6); }
  if (period === 'monthly') { from.setDate(1); }
  if (period === 'yearly')  { from.setMonth(0, 1); }
  el('analyticsFrom') && (el('analyticsFrom').value = from.toISOString().slice(0, 10));
  el('analyticsTo')   && (el('analyticsTo').value   = to.toISOString().slice(0, 10));
  refreshAnalytics();
}

function refreshAnalytics() {
  var from = el('analyticsFrom') ? el('analyticsFrom').value : '';
  var to   = el('analyticsTo')   ? el('analyticsTo').value   : '';

  // Filter POS sales
  var filteredSales = sales.filter(function (s) {
    var d = s.dateTime.slice(0, 10);
    return (!from || d >= from) && (!to || d <= to);
  });

  // Filter orders (for order-side analytics)
  var filteredOrders = orders.filter(function (o) {
    return (!from || o.date >= from) && (!to || o.date <= to);
  });

  // Filter expenses
  var filteredExpenses = expenses.filter(function (e) {
    return (!from || e.date >= from) && (!to || e.date <= to);
  });

  // ── KPI Calculations ──
  var totalOrderCount  = filteredSales.length;
  var totalRevenue     = filteredSales.reduce(function (s, t) { return s + t.total; }, 0);
  var grossProfit      = filteredSales.reduce(function (s, t) { return s + (t.profit || 0); }, 0);
  var totalExpenseAmt  = filteredExpenses.reduce(function (s, e) { return s + e.amount; }, 0);
  var netProfit        = grossProfit - totalExpenseAmt;

  // Cost per perfume sold (avg cost of items in filtered sales)
  var totalItemsSold = 0, totalCostOfGoods = 0;
  filteredSales.forEach(function (s) {
    s.items.forEach(function (i) {
      totalItemsSold   += i.quantity;
      totalCostOfGoods += (i.cost || 0) * i.quantity;
    });
  });
  var avgCostPerPerfume = totalItemsSold > 0 ? totalCostOfGoods / totalItemsSold : 0;

  setElText('anTotalOrders',       totalOrderCount);
  setElText('anTotalRevenue',      CFG.currency + fmt(totalRevenue));
  setElText('anGrossProfit',       CFG.currency + fmt(grossProfit));
  setElText('anTotalExpenses',     CFG.currency + fmt(totalExpenseAmt));
  setElText('anNetProfit',         CFG.currency + fmt(netProfit));
  setElText('anAvgCostPerPerfume', CFG.currency + fmt(avgCostPerPerfume));

  // Color net profit
  var netEl = el('anNetProfit');
  if (netEl) netEl.style.color = netProfit >= 0 ? 'var(--jade-dark)' : 'var(--red)';

  renderTransactionTable(filteredSales);
  buildSalesChart(filteredSales, from, to);
  buildCategoryChart(filteredSales);
  buildPaymentChart(filteredSales);
  buildOrderStatusChart(filteredOrders.concat(orders.filter(function(o){ return (!from||o.date>=from)&&(!to||o.date<=to); })));
  buildTopProductsChart(filteredSales);
}

// ── Transaction table ──
function renderTransactionTable(list) {
  var tbody = el('txTableBody'); if (!tbody) return;
  var q = (el('txSearch') ? el('txSearch').value.toLowerCase() : '');
  var rows = list.filter(function (s) {
    return !q || s.id.toLowerCase().indexOf(q) >= 0 || (s.customer || '').toLowerCase().indexOf(q) >= 0;
  }).slice().sort(function (a, b) { return b.dateTime.localeCompare(a.dateTime); });

  if (!rows.length) { tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px;color:var(--gray-400);">No transactions in this period.</td></tr>'; return; }
  tbody.innerHTML = rows.map(function (s) {
    var itemSummary = s.items.map(function (i) { return i.name + ' x' + i.quantity; }).join(', ');
    return '<tr>' +
      '<td style="font-family:monospace;font-size:11px;">' + s.id.slice(-10) + '</td>' +
      '<td>' + new Date(s.dateTime).toLocaleString() + '</td>' +
      '<td>' + (s.customer || '—') + '</td>' +
      '<td style="max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + itemSummary + '">' + itemSummary + '</td>' +
      '<td style="text-transform:capitalize;">' + s.payment + '</td>' +
      '<td>' + (s.discount > 0 ? '-' + CFG.currency + fmt(s.discount) : '—') + '</td>' +
      '<td style="font-weight:700;">' + CFG.currency + fmt(s.total) + '</td>' +
      '<td style="font-weight:700;color:' + (s.profit >= 0 ? 'var(--jade-dark)' : 'var(--red)') + ';">' + CFG.currency + fmt(s.profit) + '</td>' +
      '</tr>';
  }).join('');
}
function filterTransactions() { refreshAnalytics(); }

// ── Chart helpers ──
function destroyChart(id) {
  if (charts[id]) { charts[id].destroy(); delete charts[id]; }
}
function buildChart(id, type, data, options) {
  destroyChart(id);
  var canvas = el(id); if (!canvas) return;
  charts[id] = new Chart(canvas, { type: type, data: data, options: Object.assign({ responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font: { family: 'Inter', size: 11 }, color: '#6b7280', boxWidth: 10 } } } }, options || {}) });
}

// ── Sales line/bar chart ──
function buildSalesChart(filteredSales, from, to) {
  var dateMap = {};
  filteredSales.forEach(function (s) {
    var d = s.dateTime.slice(0, 10);
    dateMap[d] = (dateMap[d] || 0) + s.total;
  });
  var days = dateBetween(from || new Date().toISOString().slice(0, 10), to || new Date().toISOString().slice(0, 10));
  var labels = days.map(shortDate);
  var values = days.map(function (d) { return dateMap[d] || 0; });
  buildChart('chartSales', 'line', {
    labels: labels,
    datasets: [{ label: 'Revenue', data: values, borderColor: '#00A86B', backgroundColor: 'rgba(0,168,107,.1)', fill: true, tension: .4, pointRadius: 3, borderWidth: 2.5 }],
  }, {
    plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return CFG.currency + fmt(c.raw); } } } },
    scales: {
      x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 } } },
      y: { grid: { color: 'rgba(0,0,0,.04)' }, ticks: { color: '#94a3b8', font: { size: 10 }, callback: function (v) { return CFG.currency + v; } } },
    },
  });
}

// ── Category revenue donut ──
function buildCategoryChart(filteredSales) {
  var catMap = {};
  filteredSales.forEach(function (s) {
    s.items.forEach(function (i) {
      var p = menuItems.find(function (x) { return x.id === i.id; });
      var catId = p ? p.category : 'unknown';
      var cat   = categories.find(function (c) { return c.id === catId; });
      var label = cat ? cat.name : 'Other';
      catMap[label] = (catMap[label] || 0) + i.price * i.quantity;
    });
  });
  var labels = Object.keys(catMap), values = Object.values(catMap);
  buildChart('chartCategory', 'doughnut', {
    labels: labels,
    datasets: [{ data: values, backgroundColor: CHART_PALETTE.slice(0, labels.length), borderWidth: 0 }],
  }, { cutout: '60%', plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: function (c) { return ' ' + CFG.currency + fmt(c.raw); } } } } });
}

// ── Payment methods ──
function buildPaymentChart(filteredSales) {
  var map = { cash: 0, card: 0, transfer: 0 };
  filteredSales.forEach(function (s) { map[s.payment] = (map[s.payment] || 0) + s.total; });
  var labels = ['Cash', 'Card', 'Transfer'], values = [map.cash, map.card, map.transfer];
  buildChart('chartPayment', 'doughnut', {
    labels: labels,
    datasets: [{ data: values, backgroundColor: ['#00A86B','#3b82f6','#8b5cf6'], borderWidth: 0 }],
  }, { cutout: '60%', plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: function (c) { return ' ' + CFG.currency + fmt(c.raw); } } } } });
}

// ── Order status split (uses orders array) ──
function buildOrderStatusChart(ordList) {
  var map = { pending: 0, processing: 0, dispatched: 0, delivered: 0, cancelled: 0 };
  ordList.forEach(function (o) { if (map[o.status] !== undefined) map[o.status]++; });
  var labels = ['Pending','Processing','Dispatched','Delivered','Cancelled'];
  var values = [map.pending, map.processing, map.dispatched, map.delivered, map.cancelled];
  var colors = ['#f59e0b','#f97316','#3b82f6','#00A86B','#ef4444'];
  buildChart('chartOrderStatus', 'pie', {
    labels: labels,
    datasets: [{ data: values, backgroundColor: colors, borderWidth: 0 }],
  }, { plugins: { legend: { position: 'bottom' } } });
}

// ── Top products bar ──
function buildTopProductsChart(filteredSales) {
  var pMap = {};
  filteredSales.forEach(function (s) {
    s.items.forEach(function (i) {
      pMap[i.name] = (pMap[i.name] || 0) + i.price * i.quantity;
    });
  });
  var sorted = Object.keys(pMap).map(function (k) { return [k, pMap[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 7);
  var labels = sorted.map(function (r) { return r[0]; }), values = sorted.map(function (r) { return r[1]; });
  buildChart('chartTopProducts', 'bar', {
    labels: labels,
    datasets: [{ label: 'Revenue', data: values, backgroundColor: '#00A86B', borderRadius: 4 }],
  }, {
    indexAxis: 'y',
    plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return ' ' + CFG.currency + fmt(c.raw); } } } },
    scales: {
      x: { grid: { color: 'rgba(0,0,0,.04)' }, ticks: { color: '#94a3b8', font: { size: 10 }, callback: function (v) { return CFG.currency + v; } } },
      y: { grid: { display: false }, ticks: { color: '#374151', font: { size: 10 } } },
    },
  });
}

// ── CSV export ──
function exportAnalyticsCSV() {
  var from = el('analyticsFrom') ? el('analyticsFrom').value : '';
  var to   = el('analyticsTo')   ? el('analyticsTo').value   : '';
  var list = sales.filter(function (s) { var d = s.dateTime.slice(0, 10); return (!from || d >= from) && (!to || d <= to); });
  if (!list.length) { showToast('No data to export', 'warning'); return; }
  var rows = [['ID','Date','Customer','Items','Payment','Discount','Total','Profit']];
  list.forEach(function (s) {
    rows.push([s.id, new Date(s.dateTime).toLocaleString(), s.customer || '', s.items.map(function (i) { return i.name + ' x' + i.quantity; }).join('; '), s.payment, s.discount, s.total, s.profit]);
  });
  var csv  = rows.map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
  var blob = new Blob([csv], { type: 'text/csv' });
  var url  = URL.createObjectURL(blob);
  var a    = document.createElement('a'); a.href = url; a.download = 'velirra_analytics.csv'; a.click();
  URL.revokeObjectURL(url);
  showToast('CSV downloaded', 'success');
}

// ══════════════════════════════════════════════
// 20. MODALS
// ══════════════════════════════════════════════
function openModal(id)  { var m = el(id); if (m) m.classList.add('active'); }
function closeModal(id) { var m = el(id); if (m) m.classList.remove('active'); }

// ══════════════════════════════════════════════
// 21. TOAST
// ══════════════════════════════════════════════
function showToast(message, type, duration) {
  type = type || 'success'; duration = duration || 3200;
  var container = el('toastContainer'); if (!container) return;
  var icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', warning: 'fa-exclamation-triangle' };
  var toast = document.createElement('div');
  toast.className = 'toast ' + type;
  toast.innerHTML = '<i class="fas ' + (icons[type] || 'fa-info-circle') + '"></i><span>' + message + '</span>';
  container.appendChild(toast);
  setTimeout(function () { toast.style.animation = 'toastOut .2s ease forwards'; setTimeout(function () { toast.remove(); }, 220); }, duration);
}

// ══════════════════════════════════════════════
// 22. HELPERS
// ══════════════════════════════════════════════
function fmt(n)             { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function el(id)             { return document.getElementById(id); }
function getVal(id)         { var e = el(id); return e ? e.value : ''; }
function setVal(id, val)    { var e = el(id); if (e) e.value = val || ''; }
function setElText(id, txt) { var e = el(id); if (e) e.innerHTML = txt; }

function dateBetween(from, to) {
  var dates = [], cur = new Date(from + 'T00:00:00'), end = new Date(to + 'T00:00:00');
  while (cur <= end) { dates.push(cur.toISOString().slice(0, 10)); cur.setDate(cur.getDate() + 1); }
  return dates;
}
function shortDate(d) {
  var dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
