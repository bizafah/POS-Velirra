/**
 * ═══════════════════════════════════════════════════════════
 *  VELIRRA POS — Google Apps Script (code.js)  v3.0
 *
 *  DEPLOY INSTRUCTIONS:
 *  1. Go to script.google.com and open/create your project
 *  2. Replace ALL existing code with this file
 *  3. Deploy → New Deployment (or edit existing)
 *     Type: Web App | Execute as: Me | Access: Anyone
 *  4. Copy the Web App URL → paste into config.js → scriptUrl
 *
 *  SHEET TABS (auto-created with headers if missing):
 *
 *  Categories:
 *    ID | Name | Icon | Color
 *
 *  Products (flat per-size columns — no JSON blob):
 *    ID | Name | Brand | Category | Description | Image
 *    | Price_Single | Cost_Single | Stock_Single
 *    | Price_30ml   | Cost_30ml   | Stock_30ml
 *    | Price_50ml   | Cost_50ml   | Stock_50ml
 *    | Price_100ml  | Cost_100ml  | Stock_100ml
 *    | Price_S1     | Cost_S1     | Stock_S1   | Label_S1
 *    | Price_S2     | Cost_S2     | Stock_S2   | Label_S2
 *    | Price_S3     | Cost_S3     | Stock_S3   | Label_S3
 *    | SizeType     | LowAlert
 *
 *  Sales:
 *    ID | DateTime | Customer | Items | Payment
 *    | Discount | TaxAmt | SvcAmt | Total | Profit | TaxPct | SvcPct
 *
 *  Orders:
 *    ID | Date | CustomerName | Phone | City | Address
 *    | Type | Status | Tracking | Notes | Items
 *    | Discount | Shipping | Total | CreatedAt | FromPOS | SaleID
 *
 *  Expenses:
 *    ID | Date | Category | Description | Amount
 * ═══════════════════════════════════════════════════════════
 */

// ── Size key definitions ──
var SIZE_KEYS_ML     = ['30ml', '50ml', '100ml'];
var SIZE_KEYS_CUSTOM = ['S1', 'S2', 'S3'];

// ── POST entry point ──
function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var action  = payload.action;
    var data    = payload.data || {};
    var result;

    switch (action) {
      case 'getAll':              result = getAllData();                                         break;
      case 'addCategory':         result = addCategory(data);                                   break;
      case 'deleteCategory':      result = deleteRowById('Categories', data.id);                break;
      case 'addProduct':
      case 'updateProduct':       result = upsertProduct(data);                                 break;
      case 'deleteProduct':       result = deleteRowById('Products', data.id);                  break;
      case 'restockProduct':      result = restockProduct(data.id, data.restocks);             break;
      case 'updateStock':         result = updateSingleStock(data.id, data.stock);              break;
      case 'addSale':             result = addSale(data);                                       break;
      case 'addOrder':
      case 'updateOrder':         result = upsertOrder(data);                                   break;
      case 'deleteOrder':         result = deleteRowById('Orders', data.id);                    break;
      case 'updateOrderStatus':   result = updateOrderStatus(data.id, data.status);             break;
      case 'addExpense':          result = addExpense(data);                                     break;
      case 'deleteExpense':       result = deleteRowById('Expenses', data.id);                  break;
      default:
        result = { success: false, error: 'Unknown action: ' + action };
    }

    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({ success: false, error: err.toString() });
  }
}

// ── GET entry point ──
function doGet(e) {
  var action = e.parameter && e.parameter.action;
  if (action === 'getAll') {
    try { return jsonResponse(getAllData()); }
    catch (err) { return jsonResponse({ success: false, error: err.toString() }); }
  }
  return jsonResponse({ success: true, message: 'Velirra POS script v3.0 running.' });
}

// ═══════════════════════════════════════════
//  GET ALL
// ═══════════════════════════════════════════
function getAllData() {
  return {
    success:    true,
    categories: sheetToObjects('Categories'),
    products:   getProductsAsObjects(),   // uses flat→sizes conversion
    sales:      sheetToObjects('Sales'),
    orders:     sheetToObjects('Orders'),
    expenses:   sheetToObjects('Expenses'),
  };
}

// ═══════════════════════════════════════════
//  CATEGORIES
// ═══════════════════════════════════════════
function addCategory(data) {
  var sheet   = getSheet('Categories');
  var headers = getHeaders(sheet);
  if (rowExists(sheet, headers, 'ID', data.id))
    return { success: false, error: 'Category already exists' };
  sheet.appendRow(buildRow(headers, {
    'ID': data.id, 'Name': data.name,
    'Icon': data.icon || '', 'Color': data.color || ''
  }));
  return { success: true, id: data.id };
}

// ═══════════════════════════════════════════
//  PRODUCTS — flat columns
// ═══════════════════════════════════════════

/**
 * Converts the flat product sheet row into the app's product object format.
 * The app sends/receives a `sizes` array; the sheet stores flat columns.
 */
function getProductsAsObjects() {
  var sheet   = getSheet('Products');
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol === 0) return [];

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    .map(function(h) { return String(h).trim(); });
  var rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  return rows.map(function(row) {
    var obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });
    if (!obj['ID'] || String(obj['ID']).trim() === '') return null;

    var sizeType = String(obj['SizeType'] || 'none').trim();
    var sizes    = [];

    if (sizeType === 'ml') {
      SIZE_KEYS_ML.forEach(function(key) {
        var price = parseFloat(obj['Price_' + key]) || 0;
        if (price > 0) {
          sizes.push({
            key:   key,
            label: key,
            price: price,
            cost:  parseFloat(obj['Cost_'  + key]) || 0,
            stock: parseInt(obj['Stock_' + key])   || 0,
          });
        }
      });
    } else if (sizeType === 'custom') {
      SIZE_KEYS_CUSTOM.forEach(function(key) {
        var price = parseFloat(obj['Price_' + key]) || 0;
        var label = String(obj['Label_' + key] || '').trim() || key;
        if (price > 0) {
          sizes.push({
            key:   key,
            label: label,
            price: price,
            cost:  parseFloat(obj['Cost_'  + key]) || 0,
            stock: parseInt(obj['Stock_' + key])   || 0,
          });
        }
      });
    }

    return {
      ID:          String(obj['ID']),
      Name:        String(obj['Name']        || ''),
      Brand:       String(obj['Brand']       || ''),
      Category:    String(obj['Category']    || ''),
      Description: String(obj['Description'] || ''),
      Image:       String(obj['Image']       || ''),
      Price:       sizes.length ? sizes[0].price : (parseFloat(obj['Price_Single']) || 0),
      Cost:        sizes.length ? sizes[0].cost  : (parseFloat(obj['Cost_Single'])  || 0),
      Stock:       sizes.length ? 0              : (parseInt(obj['Stock_Single'])   || 0),
      LowAlert:    parseInt(obj['LowAlert']) || 5,
      SizeType:    sizeType,
      Sizes:       JSON.stringify(sizes),   // app still receives JSON sizes array
    };
  }).filter(Boolean);
}

function upsertProduct(data) {
  var sheet   = getSheet('Products');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', data.id);

  var sizes    = [];
  var sizeType = data.sizeType || 'none';
  try {
    sizes = data.sizes ? JSON.parse(data.sizes) : [];
    if (!Array.isArray(sizes)) sizes = [];
  } catch(e) { sizes = []; }

  // Build the flat row map
  var rowData = {
    'ID':          data.id          || '',
    'Name':        data.name        || '',
    'Brand':       data.brand       || '',
    'Category':    data.category    || '',
    'Description': data.description || '',
    'Image':       data.image       || '',
    'SizeType':    sizeType,
    'LowAlert':    data.lowAlert    || 5,
    // Single (no variant)
    'Price_Single': sizeType === 'none' ? (data.price || 0) : '',
    'Cost_Single':  sizeType === 'none' ? (data.cost  || 0) : '',
    'Stock_Single': sizeType === 'none' ? (data.stock || 0) : '',
  };

  // ml sizes
  SIZE_KEYS_ML.forEach(function(key) {
    var s = sizes.find(function(x) { return x.key === key; });
    rowData['Price_' + key] = s ? (s.price !== undefined ? s.price : '') : '';
    rowData['Cost_'  + key] = s ? (s.cost  !== undefined ? s.cost  : '') : '';
    rowData['Stock_' + key] = s ? (s.stock !== undefined ? Math.max(0, parseInt(s.stock) || 0) : 0) : '';
  });

  // custom sizes
  SIZE_KEYS_CUSTOM.forEach(function(key) {
    var s = sizes.find(function(x) { return x.key === key; });
    rowData['Price_' + key] = s ? (s.price !== undefined ? s.price : '') : '';
    rowData['Cost_'  + key] = s ? (s.cost  !== undefined ? s.cost  : '') : '';
    rowData['Stock_' + key] = s ? (s.stock !== undefined ? Math.max(0, parseInt(s.stock) || 0) : 0) : '';
    rowData['Label_' + key] = s ? (s.label || key) : '';
  });

  if (rowIdx === -1) {
    sheet.appendRow(buildRow(headers, rowData));
    return { success: true, message: 'Product added', id: data.id };
  } else {
    updateRowFields(sheet, headers, rowIdx, rowData);
    return { success: true, message: 'Product updated', id: data.id };
  }
}

/**
 * restockProduct — ONLY adds qty to specific size(s) or single stock.
 * data.restocks = [{ key: '30ml', qty: 10 }, { key: 'single', qty: 5 }]
 * qty must always be positive — this function only adds.
 */
function restockProduct(productId, restocks) {
  if (!restocks || !restocks.length) return { success: false, error: 'No restock data' };

  var sheet   = getSheet('Products');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', productId);
  if (rowIdx === -1) return { success: false, error: 'Product not found: ' + productId };

  var updated = [];

  restocks.forEach(function(r) {
    var sizeKey = r.key;
    var addQty  = Math.max(0, parseInt(r.qty) || 0);  // never negative
    if (addQty <= 0) return;

    var colName = sizeKey === 'single' ? 'Stock_Single' : ('Stock_' + sizeKey);
    var colIdx  = headers.indexOf(colName);
    if (colIdx === -1) return;

    var cell    = sheet.getRange(rowIdx, colIdx + 1);
    var current = Math.max(0, parseInt(cell.getValue()) || 0);
    var newVal  = current + addQty;
    cell.setValue(newVal);
    updated.push({ key: sizeKey, oldQty: current, newQty: newVal });
  });

  return { success: true, productId: productId, updated: updated };
}

function updateSingleStock(id, newStock) {
  var sheet   = getSheet('Products');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', id);
  if (rowIdx === -1) return { success: false, error: 'Product not found' };
  var colIdx = headers.indexOf('Stock_Single');
  if (colIdx === -1) colIdx = headers.indexOf('Stock'); // fallback
  if (colIdx !== -1) sheet.getRange(rowIdx, colIdx + 1).setValue(newStock);
  return { success: true, id: id, stock: newStock };
}

function decrementStockFlat(productId, sizeKey, qty) {
  var sheet   = getSheet('Products');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', String(productId));
  if (rowIdx === -1) return;

  var colName = (!sizeKey || sizeKey === 'single') ? 'Stock_Single' : ('Stock_' + sizeKey);
  var colIdx  = headers.indexOf(colName);
  if (colIdx === -1) {
    // fallback to old Stock column
    colIdx = headers.indexOf('Stock');
    if (colIdx === -1) return;
  }
  var cell    = sheet.getRange(rowIdx, colIdx + 1);
  var current = parseInt(cell.getValue()) || 0;
  cell.setValue(Math.max(0, current - qty));
}

// ═══════════════════════════════════════════
//  SALES
// ═══════════════════════════════════════════
function addSale(data) {
  var sheet   = getSheet('Sales');
  var headers = getHeaders(sheet);
  if (rowExists(sheet, headers, 'ID', data.id))
    return { success: false, error: 'Sale already exists' };

  sheet.appendRow(buildRow(headers, {
    'ID':       data.id,
    'DateTime': data.dateTime  || '',
    'Customer': data.customer  || '',
    'Items':    data.items     || '',
    'Payment':  data.payment   || '',
    'Discount': data.discount  || 0,
    'TaxAmt':   data.taxAmt    || 0,
    'SvcAmt':   data.svcAmt    || 0,
    'Total':    data.total     || 0,
    'Profit':   data.profit    || 0,
    'TaxPct':   data.taxPct    || 0,
    'SvcPct':   data.svcPct    || 0,
  }));

  // Decrement stock per item
  if (data.items) {
    try {
      var items = JSON.parse(data.items);
      if (Array.isArray(items)) {
        items.forEach(function(item) {
          decrementStockFlat(item.id, item.sizeKey || null, item.qty || 1);
        });
      }
    } catch(e) {}
  }

  return { success: true, id: data.id };
}

// ═══════════════════════════════════════════
//  ORDERS
// ═══════════════════════════════════════════
function upsertOrder(data) {
  var sheet   = getSheet('Orders');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', data.id);

  var rowData = {
    'ID':           data.id           || '',
    'Date':         data.date         || '',
    'CustomerName': data.customerName || '',
    'Phone':        data.phone        || '',
    'City':         data.city         || '',
    'Address':      data.address      || '',
    'Type':         data.type         || 'cod',
    'Status':       data.status       || 'pending',
    'Tracking':     data.tracking     || '',
    'Notes':        data.notes        || '',
    'Items':        typeof data.items === 'string' ? data.items : JSON.stringify(data.items || []),
    'Discount':     data.discount     || 0,
    'Shipping':     data.shipping     || 0,
    'Total':        data.total        || 0,
    'CreatedAt':    data.createdAt    || new Date().toISOString(),
    'FromPOS':      data.fromPOS ? 'true' : 'false',
    'SaleID':       data.saleId       || '',
  };

  if (rowIdx === -1) {
    sheet.appendRow(buildRow(headers, rowData));
    return { success: true, message: 'Order added', id: data.id };
  } else {
    updateRowFields(sheet, headers, rowIdx, rowData);
    return { success: true, message: 'Order updated', id: data.id };
  }
}

function updateOrderStatus(id, status) {
  var sheet   = getSheet('Orders');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', id);
  if (rowIdx === -1) return { success: false, error: 'Order not found' };
  var colIdx  = headers.indexOf('Status');
  if (colIdx !== -1) sheet.getRange(rowIdx, colIdx + 1).setValue(status);
  return { success: true, id: id, status: status };
}

// ═══════════════════════════════════════════
//  EXPENSES
// ═══════════════════════════════════════════
function addExpense(data) {
  var sheet   = getSheet('Expenses');
  var headers = getHeaders(sheet);
  if (rowExists(sheet, headers, 'ID', data.id))
    return { success: false, error: 'Expense already exists' };
  sheet.appendRow(buildRow(headers, {
    'ID':          data.id,
    'Date':        data.date,
    'Category':    data.category,
    'Description': data.description,
    'Amount':      data.amount,
  }));
  return { success: true, id: data.id };
}

// ═══════════════════════════════════════════
//  SHEET DEFINITIONS — flat Products columns
// ═══════════════════════════════════════════
var SHEET_HEADERS = {
  'Categories': [
    'ID','Name','Icon','Color'
  ],
  'Products': [
    'ID','Name','Brand','Category','Description','Image','SizeType','LowAlert',
    // Single (no size variant)
    'Price_Single','Cost_Single','Stock_Single',
    // ml bottle sizes
    'Price_30ml','Cost_30ml','Stock_30ml',
    'Price_50ml','Cost_50ml','Stock_50ml',
    'Price_100ml','Cost_100ml','Stock_100ml',
    // Custom sizes (S1, S2, S3) with editable labels
    'Price_S1','Cost_S1','Stock_S1','Label_S1',
    'Price_S2','Cost_S2','Stock_S2','Label_S2',
    'Price_S3','Cost_S3','Stock_S3','Label_S3',
  ],
  'Sales': [
    'ID','DateTime','Customer','Items','Payment',
    'Discount','TaxAmt','SvcAmt','Total','Profit','TaxPct','SvcPct'
  ],
  'Orders': [
    'ID','Date','CustomerName','Phone','City','Address',
    'Type','Status','Tracking','Notes','Items',
    'Discount','Shipping','Total','CreatedAt','FromPOS','SaleID'
  ],
  'Expenses': [
    'ID','Date','Category','Description','Amount'
  ],
};

// ═══════════════════════════════════════════
//  UTILITY HELPERS
// ═══════════════════════════════════════════
function getSheet(name) {
  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    var hdrs = SHEET_HEADERS[name] || ['ID'];
    sheet.appendRow(hdrs);
    formatSheetHeaders(sheet, name, hdrs);
    return sheet;
  }

  // Auto-migrate legacy headers if necessary (e.g. old Products format)
  if (name === 'Products') {
    ensureProductHeaders(sheet);
  }

  return sheet;
}

function formatSheetHeaders(sheet, name, hdrs) {
  sheet.getRange(1, 1, 1, hdrs.length)
    .setFontWeight('bold')
    .setBackground('#00A86B')
    .setFontColor('#ffffff');
  sheet.setFrozenRows(1);
  if (name === 'Products') {
    var stockCols = ['Stock_Single','Stock_30ml','Stock_50ml','Stock_100ml','Stock_S1','Stock_S2','Stock_S3'];
    stockCols.forEach(function(col) {
      var idx = hdrs.indexOf(col);
      if (idx !== -1) {
        sheet.getRange(1, idx + 1).setBackground('#f59e0b').setFontColor('#ffffff');
      }
    });
  }
}

/**
 * Checks if the Products sheet has the required flat columns (e.g. Price_Single).
 * If it has legacy headers (ID, Name, Brand, Category, Size, Price, Cost, Stock, ...),
 * it migrates the sheet in-place without losing existing data.
 */
function ensureProductHeaders(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    var hdrs = SHEET_HEADERS['Products'];
    sheet.appendRow(hdrs);
    formatSheetHeaders(sheet, 'Products', hdrs);
    return;
  }

  var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    .map(function(h) { return String(h).trim(); });

  // If Price_Single is already present, headers are up to date
  if (currentHeaders.indexOf('Price_Single') !== -1) {
    return;
  }

  // Need to migrate to current SHEET_HEADERS['Products']
  var targetHeaders = SHEET_HEADERS['Products'];
  var lastRow = sheet.getLastRow();

  var oldRows = [];
  if (lastRow >= 2) {
    var rawData = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    oldRows = rawData.map(function(row) {
      var obj = {};
      currentHeaders.forEach(function(h, idx) {
        obj[h] = row[idx];
      });
      return obj;
    });
  }

  // Clear sheet and rewrite with new target headers
  sheet.clear();
  sheet.appendRow(targetHeaders);
  formatSheetHeaders(sheet, 'Products', targetHeaders);

  if (oldRows.length > 0) {
    var newRows = oldRows.map(function(oldObj) {
      var sizeType = String(oldObj['SizeType'] || 'none').trim();
      var pSingle = oldObj['Price_Single'] !== undefined && oldObj['Price_Single'] !== '' ? oldObj['Price_Single'] : (oldObj['Price'] || '');
      var cSingle = oldObj['Cost_Single'] !== undefined && oldObj['Cost_Single'] !== '' ? oldObj['Cost_Single'] : (oldObj['Cost'] || '');
      var sSingle = oldObj['Stock_Single'] !== undefined && oldObj['Stock_Single'] !== '' ? oldObj['Stock_Single'] : (oldObj['Stock'] || '');

      var rowData = {
        'ID':          oldObj['ID'] || '',
        'Name':        oldObj['Name'] || '',
        'Brand':       oldObj['Brand'] || '',
        'Category':    oldObj['Category'] || '',
        'Description': oldObj['Description'] || '',
        'Image':       oldObj['Image'] || '',
        'SizeType':    sizeType,
        'LowAlert':    oldObj['LowAlert'] || 5,
        'Price_Single': pSingle,
        'Cost_Single':  cSingle,
        'Stock_Single': sSingle,
      };

      return buildRow(targetHeaders, rowData);
    });

    sheet.getRange(2, 1, newRows.length, targetHeaders.length).setValues(newRows);
  }
}

function getHeaders(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) return [];
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    .map(function(h) { return String(h).trim(); });
}

function buildRow(headers, dataMap) {
  return headers.map(function(h) {
    return dataMap.hasOwnProperty(h) ? dataMap[h] : '';
  });
}

function findRow(sheet, headers, colName, value) {
  var colIdx = headers.indexOf(colName);
  if (colIdx === -1) return -1;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var colData = sheet.getRange(2, colIdx + 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < colData.length; i++) {
    if (String(colData[i][0]).trim() === String(value).trim()) return i + 2;
  }
  return -1;
}

function rowExists(sheet, headers, colName, value) {
  return findRow(sheet, headers, colName, value) !== -1;
}

function updateRowFields(sheet, headers, rowIdx, dataMap) {
  Object.keys(dataMap).forEach(function(col) {
    var colIdx = headers.indexOf(col);
    if (colIdx !== -1) sheet.getRange(rowIdx, colIdx + 1).setValue(dataMap[col]);
  });
}

function deleteRowById(sheetName, id) {
  var sheet   = getSheet(sheetName);
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', id);
  if (rowIdx === -1) return { success: false, error: sheetName + ' row not found: ' + id };
  sheet.deleteRow(rowIdx);
  return { success: true, id: id };
}

function sheetToObjects(sheetName) {
  var sheet = getSheet(sheetName);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol === 0) return [];

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    .map(function(h) { return String(h).trim(); });
  var rows    = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  return rows.map(function(row) {
    var obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });
    return obj;
  }).filter(function(obj) {
    return obj['ID'] && String(obj['ID']).trim() !== '';
  });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
