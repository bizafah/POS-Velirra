/**
 * ═══════════════════════════════════════════════════════════
 *  VELIRRA POS — Google Apps Script (code.js)  v2.0
 *
 *  DEPLOY INSTRUCTIONS:
 *  1. Go to script.google.com and open your project (or create new)
 *  2. Replace ALL existing code with this file
 *  3. Click Deploy → Manage Deployments → Edit existing deployment
 *     (or New Deployment if first time)
 *  4. Type: Web App | Execute as: Me | Access: Anyone
 *  5. Click Deploy and copy the Web App URL
 *  6. Paste URL into Velirra POS config.js → scriptUrl
 *
 *  SHEET TABS REQUIRED (auto-created if missing):
 *  - Categories : ID | Name | Icon | Color
 *  - Products   : ID | Name | Brand | Category | Price | Cost | Stock | LowAlert | Description | Sizes
 *  - Sales      : ID | DateTime | Customer | Items | Payment | Discount | TaxAmt | SvcAmt | Total | Profit
 *  - Orders     : ID | Date | CustomerName | Phone | City | Address | Type | Status | Tracking | Notes | Items | Discount | Shipping | Total | CreatedAt | FromPOS
 *  - Expenses   : ID | Date | Category | Description | Amount
 * ═══════════════════════════════════════════════════════════
 */

// ── CORS helper — allows browser fetch ──
function setCORSHeaders(output) {
  return output;
}

// ── POST entry point ──
function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var action  = payload.action;
    var data    = payload.data || {};
    var result;

    switch (action) {
      // ── READ ALL (startup sync) ──
      case 'getAll':          result = getAllData();              break;

      // ── CATEGORIES ──
      case 'addCategory':     result = addCategory(data);        break;
      case 'deleteCategory':  result = deleteCategory(data.id);  break;

      // ── PRODUCTS ──
      case 'addProduct':      result = upsertProduct(data, false); break;
      case 'updateProduct':   result = upsertProduct(data, true);  break;
      case 'deleteProduct':   result = deleteProduct(data.id);    break;
      case 'updateStock':     result = updateStock(data.id, data.stock); break;
      case 'restockSize':     result = restockSize(data.id, data.sizeKey, data.qty); break;

      // ── SALES ──
      case 'addSale':         result = addSale(data);            break;

      // ── ORDERS ──
      case 'addOrder':        result = upsertOrder(data, false);  break;
      case 'updateOrder':     result = upsertOrder(data, true);   break;
      case 'deleteOrder':     result = deleteOrder(data.id);      break;
      case 'updateOrderStatus': result = updateOrderStatus(data.id, data.status); break;

      // ── EXPENSES ──
      case 'addExpense':      result = addExpense(data);          break;
      case 'deleteExpense':   result = deleteExpense(data.id);    break;

      default:
        result = { success: false, error: 'Unknown action: ' + action };
    }

    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({ success: false, error: err.toString() });
  }
}

// ── GET entry point: health check OR getAll ──
function doGet(e) {
  var action = e.parameter && e.parameter.action;
  if (action === 'getAll') {
    try { return jsonResponse(getAllData()); }
    catch (err) { return jsonResponse({ success: false, error: err.toString() }); }
  }
  return jsonResponse({ success: true, message: 'Velirra POS script v2.0 is running.' });
}

// ═══════════════════════════════════════════
//  GET ALL — returns every sheet in one call
// ═══════════════════════════════════════════
function getAllData() {
  return {
    success:    true,
    categories: sheetToObjects('Categories'),
    products:   sheetToObjects('Products'),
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
    return { success: false, error: 'Category already exists: ' + data.id };
  sheet.appendRow(buildRow(headers, { 'ID': data.id, 'Name': data.name, 'Icon': data.icon || '', 'Color': data.color || '' }));
  return { success: true, message: 'Category added', id: data.id };
}

function deleteCategory(id) {
  return deleteRowById('Categories', id);
}

// ═══════════════════════════════════════════
//  PRODUCTS
// ═══════════════════════════════════════════
function upsertProduct(data, isUpdate) {
  var sheet   = getSheet('Products');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', data.id);

  var rowData = {
    'ID':          data.id,
    'Name':        data.name        || '',
    'Brand':       data.brand       || '',
    'Category':    data.category    || '',
    'Price':       data.price       || 0,
    'Cost':        data.cost        || 0,
    'Stock':       data.stock       !== undefined ? data.stock : 0,
    'LowAlert':    data.lowAlert    || 5,
    'Description': data.description || '',
    'Sizes':       data.sizes       ? JSON.stringify(data.sizes) : '',
  };

  if (rowIdx === -1) {
    sheet.appendRow(buildRow(headers, rowData));
    return { success: true, message: 'Product added', id: data.id };
  } else {
    updateRowFields(sheet, headers, rowIdx, rowData);
    return { success: true, message: 'Product updated', id: data.id };
  }
}

function deleteProduct(id) {
  return deleteRowById('Products', id);
}

function updateStock(id, newStock) {
  var sheet   = getSheet('Products');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', id);
  if (rowIdx === -1) return { success: false, error: 'Product not found: ' + id };
  var colIdx = headers.indexOf('Stock');
  if (colIdx !== -1) sheet.getRange(rowIdx, colIdx + 1).setValue(newStock);
  return { success: true, id: id, stock: newStock };
}

function restockSize(productId, sizeKey, addQty) {
  var sheet   = getSheet('Products');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', productId);
  if (rowIdx === -1) return { success: false, error: 'Product not found' };

  var sizesCol = headers.indexOf('Sizes');
  if (sizesCol === -1) return { success: false, error: 'No Sizes column' };

  var sizesRaw = sheet.getRange(rowIdx, sizesCol + 1).getValue();
  var sizes    = {};
  try { sizes = JSON.parse(sizesRaw || '{}'); } catch (e) {}

  if (!sizes.stock) sizes.stock = {};
  sizes.stock[sizeKey] = (parseInt(sizes.stock[sizeKey]) || 0) + parseInt(addQty);

  sheet.getRange(rowIdx, sizesCol + 1).setValue(JSON.stringify(sizes));
  return { success: true, productId: productId, sizeKey: sizeKey, newQty: sizes.stock[sizeKey] };
}

function decrementStock(productId, qty) {
  var sheet   = getSheet('Products');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', String(productId));
  if (rowIdx === -1) return;
  var stockCol = headers.indexOf('Stock');
  if (stockCol === -1) return;
  var cell    = sheet.getRange(rowIdx, stockCol + 1);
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
    return { success: false, error: 'Sale already exists: ' + data.id };

  sheet.appendRow(buildRow(headers, {
    'ID':       data.id,
    'DateTime': data.dateTime,
    'Customer': data.customer || '',
    'Items':    data.items    || '',
    'Payment':  data.payment  || '',
    'Discount': data.discount || 0,
    'TaxAmt':   data.taxAmt   || 0,
    'SvcAmt':   data.svcAmt   || 0,
    'Total':    data.total    || 0,
    'Profit':   data.profit   || 0,
  }));

  // Decrement stock for each item sold
  if (data.itemsArr) {
    try {
      var items = typeof data.itemsArr === 'string' ? JSON.parse(data.itemsArr) : data.itemsArr;
      items.forEach(function(item) { decrementStock(item.id, item.quantity); });
    } catch (err) {}
  }

  return { success: true, message: 'Sale recorded', id: data.id };
}

// ═══════════════════════════════════════════
//  ORDERS
// ═══════════════════════════════════════════
function upsertOrder(data, isUpdate) {
  var sheet   = getSheet('Orders');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', data.id);

  var rowData = {
    'ID':           data.id,
    'Date':         data.date         || '',
    'CustomerName': data.customerName || '',
    'Phone':        data.phone        || '',
    'City':         data.city         || '',
    'Address':      data.address      || '',
    'Type':         data.type         || 'cod',
    'Status':       data.status       || 'pending',
    'Tracking':     data.tracking     || '',
    'Notes':        data.notes        || '',
    'Items':        data.items        ? JSON.stringify(data.items) : '',
    'Discount':     data.discount     || 0,
    'Shipping':     data.shipping     || 0,
    'Total':        data.total        || 0,
    'CreatedAt':    data.createdAt    || new Date().toISOString(),
    'FromPOS':      data.fromPOS      ? 'true' : 'false',
  };

  if (rowIdx === -1) {
    sheet.appendRow(buildRow(headers, rowData));
    return { success: true, message: 'Order added', id: data.id };
  } else {
    updateRowFields(sheet, headers, rowIdx, rowData);
    return { success: true, message: 'Order updated', id: data.id };
  }
}

function deleteOrder(id) {
  return deleteRowById('Orders', id);
}

function updateOrderStatus(id, status) {
  var sheet   = getSheet('Orders');
  var headers = getHeaders(sheet);
  var rowIdx  = findRow(sheet, headers, 'ID', id);
  if (rowIdx === -1) return { success: false, error: 'Order not found: ' + id };
  var colIdx = headers.indexOf('Status');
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
    return { success: false, error: 'Expense already exists: ' + data.id };
  sheet.appendRow(buildRow(headers, {
    'ID':          data.id,
    'Date':        data.date,
    'Category':    data.category,
    'Description': data.description,
    'Amount':      data.amount,
  }));
  return { success: true, message: 'Expense added', id: data.id };
}

function deleteExpense(id) {
  return deleteRowById('Expenses', id);
}

// ═══════════════════════════════════════════
//  UTILITY HELPERS
// ═══════════════════════════════════════════

var SHEET_HEADERS = {
  'Categories': ['ID','Name','Icon','Color'],
  'Products':   ['ID','Name','Brand','Category','Price','Cost','Stock','LowAlert','Description','Sizes'],
  'Sales':      ['ID','DateTime','Customer','Items','Payment','Discount','TaxAmt','SvcAmt','Total','Profit'],
  'Orders':     ['ID','Date','CustomerName','Phone','City','Address','Type','Status','Tracking','Notes','Items','Discount','Shipping','Total','CreatedAt','FromPOS'],
  'Expenses':   ['ID','Date','Category','Description','Amount'],
};

function getSheet(name) {
  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    var hdrs = SHEET_HEADERS[name] || ['ID'];
    sheet.appendRow(hdrs);
    sheet.getRange(1, 1, 1, hdrs.length)
      .setFontWeight('bold')
      .setBackground('#00A86B')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }
  return sheet;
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
  return { success: true, message: sheetName + ' row deleted', id: id };
}

// Convert entire sheet to array of objects keyed by header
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
  }).filter(function(obj) { return obj['ID'] && String(obj['ID']).trim() !== ''; });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
