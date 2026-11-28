/**
 * ═══════════════════════════════════════════════════════════
 *  VELIRRA POS — Google Apps Script (code.js)
 *
 *  DEPLOY INSTRUCTIONS:
 *  1. Go to script.google.com and create a new project
 *  2. Paste this entire file into the editor
 *  3. Click Deploy → New Deployment
 *  4. Type: Web App
 *  5. Execute as: Me
 *  6. Who has access: Anyone
 *  7. Click Deploy and copy the Web App URL
 *  8. Paste that URL into Velirra POS Settings → Script URL
 *
 *  SHEET SETUP (create these tabs in your Google Sheet):
 *  - Products  : ID | Name | Brand | Category | Size | Price | Cost | Stock | LowAlert | Description
 *  - Sales     : ID | DateTime | Customer | Items | Payment | Discount | Total | Profit
 *  - Expenses  : ID | Date | Category | Description | Amount
 * ═══════════════════════════════════════════════════════════
 */

// ── Entry point for POST requests from the POS app ──
function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const action  = payload.action;
    const data    = payload.data;

    let result;
    if      (action === 'addSale')       result = addSale(data);
    else if (action === 'addProduct')    result = addProduct(data);
    else if (action === 'updateProduct') result = updateProduct(data);
    else if (action === 'deleteProduct') result = deleteProduct(data.id);
    else if (action === 'addExpense')    result = addExpense(data);
    else if (action === 'deleteExpense') result = deleteExpense(data.id);
    else if (action === 'updateStock')   result = updateStock(data.id, data.stock);
    else                                 result = { success: false, error: 'Unknown action: ' + action };

    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({ success: false, error: err.message });
  }
}

// ── Entry point for GET requests (health check) ──
function doGet(e) {
  return jsonResponse({ success: true, message: 'Velirra POS script is running.' });
}

// ─────────────────────────────────────────────
//  SALES
// ─────────────────────────────────────────────

function addSale(data) {
  const sheet = getSheet('Sales');
  const headers = getHeaders(sheet);

  // Avoid duplicate IDs
  if (rowExists(sheet, headers, 'ID', data.id)) {
    return { success: false, error: 'Sale ID already exists: ' + data.id };
  }

  const row = buildRow(headers, {
    'ID':       data.id,
    'DateTime': data.dateTime,
    'Customer': data.customer || '',
    'Items':    data.items,
    'Payment':  data.payment,
    'Discount': data.discount,
    'Total':    data.total,
    'Profit':   data.profit,
  });

  sheet.appendRow(row);

  // Also decrement stock for each sold item
  if (data.items) {
    try {
      const items = JSON.parse(data.items);
      items.forEach(function(item) {
        decrementStock(item.id, item.qty);
      });
    } catch (err) { /* items may already be a string */ }
  }

  return { success: true, message: 'Sale recorded', id: data.id };
}

// ─────────────────────────────────────────────
//  PRODUCTS
// ─────────────────────────────────────────────

function addProduct(data) {
  const sheet   = getSheet('Products');
  const headers = getHeaders(sheet);

  if (rowExists(sheet, headers, 'ID', data.id)) {
    return updateProduct(data);
  }

  const row = buildRow(headers, {
    'ID':          data.id,
    'Name':        data.name,
    'Brand':       data.brand        || '',
    'Category':    data.category,
    'Size':        data.size         || '',
    'Price':       data.price,
    'Cost':        data.cost         || '',
    'Stock':       data.stock,
    'LowAlert':    data.lowAlert     || 5,
    'Description': data.description  || '',
  });

  sheet.appendRow(row);
  return { success: true, message: 'Product added', id: data.id };
}

function updateProduct(data) {
  const sheet   = getSheet('Products');
  const headers = getHeaders(sheet);
  const rowIdx  = findRow(sheet, headers, 'ID', data.id);

  if (rowIdx === -1) {
    return addProduct(data);
  }

  const colMap = {
    'Name':        data.name,
    'Brand':       data.brand        || '',
    'Category':    data.category,
    'Size':        data.size         || '',
    'Price':       data.price,
    'Cost':        data.cost         || '',
    'Stock':       data.stock,
    'LowAlert':    data.lowAlert     || 5,
    'Description': data.description  || '',
  };

  Object.keys(colMap).forEach(function(col) {
    const colIdx = headers.indexOf(col);
    if (colIdx !== -1) {
      sheet.getRange(rowIdx, colIdx + 1).setValue(colMap[col]);
    }
  });

  return { success: true, message: 'Product updated', id: data.id };
}

function deleteProduct(id) {
  const sheet   = getSheet('Products');
  const headers = getHeaders(sheet);
  const rowIdx  = findRow(sheet, headers, 'ID', id);

  if (rowIdx === -1) return { success: false, error: 'Product not found: ' + id };
  sheet.deleteRow(rowIdx);
  return { success: true, message: 'Product deleted', id: id };
}

function updateStock(id, newStock) {
  const sheet   = getSheet('Products');
  const headers = getHeaders(sheet);
  const rowIdx  = findRow(sheet, headers, 'ID', id);

  if (rowIdx === -1) return { success: false, error: 'Product not found: ' + id };

  const colIdx = headers.indexOf('Stock');
  if (colIdx !== -1) sheet.getRange(rowIdx, colIdx + 1).setValue(newStock);
  return { success: true, message: 'Stock updated', id: id, stock: newStock };
}

function decrementStock(productId, qty) {
  const sheet   = getSheet('Products');
  const headers = getHeaders(sheet);
  const rowIdx  = findRow(sheet, headers, 'ID', productId);
  if (rowIdx === -1) return;

  const stockCol = headers.indexOf('Stock');
  if (stockCol === -1) return;

  const cell       = sheet.getRange(rowIdx, stockCol + 1);
  const current    = parseInt(cell.getValue()) || 0;
  const newStock   = Math.max(0, current - qty);
  cell.setValue(newStock);
}

// ─────────────────────────────────────────────
//  EXPENSES
// ─────────────────────────────────────────────

function addExpense(data) {
  const sheet   = getSheet('Expenses');
  const headers = getHeaders(sheet);

  if (rowExists(sheet, headers, 'ID', data.id)) {
    return { success: false, error: 'Expense ID already exists: ' + data.id };
  }

  const row = buildRow(headers, {
    'ID':          data.id,
    'Date':        data.date,
    'Category':    data.category,
    'Description': data.description,
    'Amount':      data.amount,
  });

  sheet.appendRow(row);
  return { success: true, message: 'Expense added', id: data.id };
}

function deleteExpense(id) {
  const sheet   = getSheet('Expenses');
  const headers = getHeaders(sheet);
  const rowIdx  = findRow(sheet, headers, 'ID', id);

  if (rowIdx === -1) return { success: false, error: 'Expense not found: ' + id };
  sheet.deleteRow(rowIdx);
  return { success: true, message: 'Expense deleted', id: id };
}

// ─────────────────────────────────────────────
//  UTILITY HELPERS
// ─────────────────────────────────────────────

/**
 * Get a sheet by name. Auto-creates it with a header row if missing.
 */
function getSheet(name) {
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  let sheet   = ss.getSheetByName(name);

  if (!sheet) {
    sheet = ss.insertSheet(name);
    // Write default headers
    const defaultHeaders = {
      'Products': ['ID','Name','Brand','Category','Size','Price','Cost','Stock','LowAlert','Description'],
      'Sales':    ['ID','DateTime','Customer','Items','Payment','Discount','Total','Profit'],
      'Expenses': ['ID','Date','Category','Description','Amount'],
    };
    if (defaultHeaders[name]) {
      sheet.appendRow(defaultHeaders[name]);
      sheet.getRange(1, 1, 1, defaultHeaders[name].length)
        .setFontWeight('bold')
        .setBackground('#1a3a2e')
        .setFontColor('#ffffff');
      sheet.setFrozenRows(1);
    }
  }
  return sheet;
}

/**
 * Returns the first-row header values as a lowercase-trimmed array.
 */
function getHeaders(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return [];
  return sheet.getRange(1, 1, 1, lastCol)
    .getValues()[0]
    .map(function(h) { return String(h).trim(); });
}

/**
 * Build a row array aligned to the sheet headers.
 */
function buildRow(headers, dataMap) {
  return headers.map(function(h) {
    return dataMap.hasOwnProperty(h) ? dataMap[h] : '';
  });
}

/**
 * Find the 1-indexed row number where column `colName` equals `value`.
 * Returns -1 if not found.
 */
function findRow(sheet, headers, colName, value) {
  const colIdx = headers.indexOf(colName);
  if (colIdx === -1) return -1;

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;

  const colData = sheet.getRange(2, colIdx + 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < colData.length; i++) {
    if (String(colData[i][0]).trim() === String(value).trim()) {
      return i + 2; // 1-indexed, offset by header row
    }
  }
  return -1;
}

/**
 * Returns true if a row with the given value in colName already exists.
 */
function rowExists(sheet, headers, colName, value) {
  return findRow(sheet, headers, colName, value) !== -1;
}

/**
 * Returns a JSON ContentService response.
 */
function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
