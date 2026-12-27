/**
 * Albasma Pharmacy (صيدلية البسمة المركزية) — Google Apps Script Backend (Phase 1 Reference)
 *
 * IMPORTANT:
 * - Reference file only. Review carefully before pasting into Google Apps Script.
 * - Do NOT hardcode secrets (e.g., APPS_SCRIPT_SHARED_KEY) in this file.
 * - Existing sheet names and row-1 headers are strictly preserved and never
 *   renamed, reordered, cleared, or deleted.
 *
 * Confirmed target spreadsheet ID (fallback if Script Property SPREADSHEET_ID is unset):
 *   199A50WKRiAd2aYVGt1BsAozeeHFwSXEWat2lHAidfQg
 *
 * Confirmed existing tabs and exact header order:
 *   - Products:   id, name, description, category, price, stock, imageUrl, keywords, gender, active, createdAt, updatedAt
 *   - Categories: id, name, description, imageUrl, active
 *   - Orders:     id, customerName, phone, address, total, status, notes, createdAt
 *   - OrderItems: id, orderId, productId, productName, quantity, price, subtotal
 *   - Settings:   key, value
 *
 * Optional tab (read gracefully if missing; never auto-created on GET):
 *   - Offers
 *
 * Script Properties to configure in Apps Script (Project Settings -> Script Properties):
 *   - SPREADSHEET_ID          (Recommended: 199A50WKRiAd2aYVGt1BsAozeeHFwSXEWat2lHAidfQg)
 *   - APPS_SCRIPT_SHARED_KEY  (Required for doPost; strong random secret >= 16 chars)
 */

var DEFAULT_SPREADSHEET_ID = '199A50WKRiAd2aYVGt1BsAozeeHFwSXEWat2lHAidfQg';

var SHEET_NAMES = {
  PRODUCTS: 'Products',
  CATEGORIES: 'Categories',
  OFFERS: 'Offers',
  ORDERS: 'Orders',
  ORDER_ITEMS: 'OrderItems',
  SETTINGS: 'Settings',
};

/**
 * Verified row-1 headers for the 5 existing sheets (exact names and order).
 * Used for schema validation and non-destructive row mapping only.
 */
var EXPECTED_HEADERS = {
  Products: [
    'id',
    'name',
    'description',
    'category',
    'price',
    'stock',
    'imageUrl',
    'keywords',
    'gender',
    'active',
    'createdAt',
    'updatedAt',
  ],
  Categories: ['id', 'name', 'description', 'imageUrl', 'active'],
  Orders: ['id', 'customerName', 'phone', 'address', 'total', 'status', 'notes', 'createdAt'],
  OrderItems: ['id', 'orderId', 'productId', 'productName', 'quantity', 'price', 'subtotal'],
  Settings: ['key', 'value'],
};

/**
 * Explicit allowlist of public storefront keys that may be returned by public doGet(?section=settings).
 * Default-deny: any key NOT listed here is treated as private and never exposed publicly.
 *
 * Review your Settings sheet rows before deploying to ensure any contact fields listed below
 * contain only public pharmacy business details (never personal/customer data or secrets).
 */
var PUBLIC_SETTING_KEYS = {
  storeName: true,
  storeNameAr: true,
  storeNameEn: true,
  nameAr: true,
  nameEn: true,
  logoUrl: true,
  logoSizePx: true,
  phone: true,
  whatsapp: true,
  address: true,
  city: true,
  openingHours: true,
  currency: true,
  currencyAr: true,
  currencyEn: true,
  deliveryFee: true,
  freeDeliveryThreshold: true,
  minOrderDiscountThreshold: true,
  minOrderDiscountPercent: true,
  deliveryNoteAr: true,
  freeDeliveryBeforeMsgAr: true,
  freeDeliveryUnlockedMsgAr: true,
  minOrderBeforeMsgAr: true,
  minOrderUnlockedMsgAr: true,
  carouselAutoplay: true,
  carouselIntervalMs: true,
  menTheme: true,
  womenTheme: true,
  menPromoTitleAr: true,
  menPromoSubtitleAr: true,
  womenPromoTitleAr: true,
  womenPromoSubtitleAr: true,
};

var PRIVATE_KEY_PATTERN_ = /(secret|token|password|passwd|apikey|api_key|credential|private|admin|webhook|script|shared_key|internal|auth)/i;
var MIN_SHARED_KEY_LENGTH = 16;
var LOCK_TIMEOUT_MS = 15000;

/* ============================================================================
 * Public Read-Only Entry Point: doGet(e)
 * ========================================================================== */

/**
 * Public GET endpoint.
 * Strictly returns ONLY public storefront data (active products, active categories,
 * active offers or [] if Offers sheet does not exist, and explicitly allowlisted public settings).
 * NEVER exposes Orders, OrderItems, customer phones/addresses, or private settings.
 *
 * Supported query parameters:
 *   ?section=products   -> active Products rows
 *   ?section=categories -> active Categories rows
 *   ?section=offers     -> active Offers rows (or [] if tab is absent)
 *   ?section=settings   -> allowlisted public Settings entries only
 *   ?section=health     -> basic liveness JSON (no IDs, secrets, or sheet data)
 *   (no section param)  -> combined public storefront payload
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var section = normalizeSection_(params.section);

    if (section === 'health') {
      return jsonResponse({
        ok: true,
        section: 'health',
        status: 'ok',
        timestamp: new Date().toISOString(),
      });
    }

    // Explicitly block non-public sections on GET.
    if (section === 'orders' || section === 'orderitems' || section === 'inventory' || section === 'system') {
      return errorResponse('FORBIDDEN', 'This section is not publicly accessible.');
    }

    var ss = openSpreadsheet_();

    if (section === 'products') {
      var products = readPublicProducts_(ss);
      return jsonResponse({
        ok: true,
        section: 'products',
        count: products.length,
        data: products,
      });
    }

    if (section === 'categories') {
      var categories = readPublicCategories_(ss);
      return jsonResponse({
        ok: true,
        section: 'categories',
        count: categories.length,
        data: categories,
      });
    }

    if (section === 'offers') {
      var offers = readPublicOffers_(ss);
      return jsonResponse({
        ok: true,
        section: 'offers',
        count: offers.length,
        data: offers,
      });
    }

    if (section === 'settings') {
      var settings = readPublicSettings_(ss);
      return jsonResponse({
        ok: true,
        section: 'settings',
        count: settings.length,
        data: settings,
      });
    }

    if (!section) {
      // Combined public storefront read (no private tabs or settings).
      return jsonResponse({
        ok: true,
        section: 'all',
        data: {
          products: readPublicProducts_(ss),
          categories: readPublicCategories_(ss),
          offers: readPublicOffers_(ss),
          settings: readPublicSettings_(ss),
        },
      });
    }

    return errorResponse('INVALID_SECTION', 'Unsupported section parameter.');
  } catch (err) {
    return handleUnexpectedError_(err, 'GET');
  }
}

/* ============================================================================
 * Authenticated Worker-to-Apps-Script Entry Point: doPost(e)
 * ========================================================================== */

/**
 * Authenticated POST JSON endpoint for future Cloudflare Worker communication.
 *
 * Expected JSON request body:
 *   {
 *     "key": "<APPS_SCRIPT_SHARED_KEY>",
 *     "section": "system | products | categories | offers | settings | orders | orderitems | inventory | media",
 *     "op": "<operation>",
 *     "payload": { ... }
 *   }
 *
 * Fail-closed: if APPS_SCRIPT_SHARED_KEY is missing or shorter than 16 characters
 * in Script Properties, all POST requests are rejected.
 *
 * Phase 1 scope intentionally implements safe foundation ops (ping, list, product/category
 * upsert, active toggle, settings read/set, stock adjustment) while deferring complex
 * order creation and Google Drive uploads to later approved phases.
 */
function doPost(e) {
  try {
    var body = parseJsonBody_(e);
    if (!body) {
      return errorResponse('INVALID_JSON', 'Request body must be valid JSON object.');
    }

    var authCheck = verifySharedKey_(body.key);
    if (!authCheck.ok) {
      return errorResponse(authCheck.code, authCheck.message);
    }

    var section = normalizeSection_(body.section);
    var op = normalizeOp_(body.op);
    var payload = (body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload))
      ? body.payload
      : {};

    if (!section || !op) {
      return errorResponse('INVALID_REQUEST', 'Both "section" and "op" are required.');
    }

    var ss = openSpreadsheet_();

    // --- System / Smoke Test (used in Phase 1.5 Worker POST verification) ---
    if (section === 'system') {
      if (op === 'ping') {
        return jsonResponse({
          ok: true,
          section: 'system',
          op: 'ping',
          timestamp: new Date().toISOString(),
          sheets: getSheetPresenceMap_(ss),
          headerCheck: getHeaderCompatibilityReport_(ss),
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for system.');
    }

    // --- Products ---
    if (section === 'products') {
      if (op === 'list') {
        var prodSheet = requireSheet_(ss, SHEET_NAMES.PRODUCTS);
        var allProducts = sheetToObjects(prodSheet);
        return jsonResponse({
          ok: true,
          section: 'products',
          op: 'list',
          count: allProducts.length,
          data: allProducts,
        });
      }
      if (op === 'upsert') {
        return withWriteLock_(function () {
          var saved = upsertProduct_(ss, payload);
          return jsonResponse({ ok: true, section: 'products', op: 'upsert', data: saved });
        });
      }
      if (op === 'setActive') {
        return withWriteLock_(function () {
          var updated = setRecordActive_(ss, SHEET_NAMES.PRODUCTS, payload.id, payload.active, true);
          return jsonResponse({ ok: true, section: 'products', op: 'setActive', data: updated });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for products.');
    }

    // --- Categories ---
    if (section === 'categories') {
      if (op === 'list') {
        var catSheet = requireSheet_(ss, SHEET_NAMES.CATEGORIES);
        var allCategories = sheetToObjects(catSheet);
        return jsonResponse({
          ok: true,
          section: 'categories',
          op: 'list',
          count: allCategories.length,
          data: allCategories,
        });
      }
      if (op === 'upsert') {
        return withWriteLock_(function () {
          var savedCat = upsertCategory_(ss, payload);
          return jsonResponse({ ok: true, section: 'categories', op: 'upsert', data: savedCat });
        });
      }
      if (op === 'setActive') {
        return withWriteLock_(function () {
          var updatedCat = setRecordActive_(ss, SHEET_NAMES.CATEGORIES, payload.id, payload.active, false);
          return jsonResponse({ ok: true, section: 'categories', op: 'setActive', data: updatedCat });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for categories.');
    }

    // --- Offers (optional tab; returns [] if absent) ---
    if (section === 'offers') {
      if (op === 'list') {
        var offersSheet = ss.getSheetByName(SHEET_NAMES.OFFERS);
        var allOffers = offersSheet ? sheetToObjects(offersSheet) : [];
        return jsonResponse({
          ok: true,
          section: 'offers',
          op: 'list',
          exists: Boolean(offersSheet),
          count: allOffers.length,
          data: allOffers,
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for offers.');
    }

    // --- Settings (admin read/write via authenticated Worker only) ---
    if (section === 'settings') {
      if (op === 'list') {
        var settingsSheet = requireSheet_(ss, SHEET_NAMES.SETTINGS);
        var allSettings = sheetToObjects(settingsSheet);
        return jsonResponse({
          ok: true,
          section: 'settings',
          op: 'list',
          count: allSettings.length,
          data: allSettings,
        });
      }
      if (op === 'set') {
        return withWriteLock_(function () {
          var savedSetting = upsertSetting_(ss, payload);
          return jsonResponse({ ok: true, section: 'settings', op: 'set', data: savedSetting });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for settings.');
    }

    // --- Orders & OrderItems (admin read-only in Phase 1; creation deferred) ---
    if (section === 'orders') {
      if (op === 'list') {
        var ordSheet = requireSheet_(ss, SHEET_NAMES.ORDERS);
        var allOrders = sheetToObjects(ordSheet);
        return jsonResponse({
          ok: true,
          section: 'orders',
          op: 'list',
          count: allOrders.length,
          data: allOrders,
        });
      }
      if (op === 'create' || op === 'updateStatus') {
        return errorResponse('NOT_IMPLEMENTED', 'Order write operations are deferred to a later approved phase.');
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for orders.');
    }

    if (section === 'orderitems') {
      if (op === 'list') {
        var itemsSheet = requireSheet_(ss, SHEET_NAMES.ORDER_ITEMS);
        var allItems = sheetToObjects(itemsSheet);
        var filterOrderId = payload.orderId !== undefined ? String(payload.orderId).trim() : '';
        var filteredItems = filterOrderId
          ? allItems.filter(function (row) { return String(row.orderId) === filterOrderId; })
          : allItems;
        return jsonResponse({
          ok: true,
          section: 'orderitems',
          op: 'list',
          count: filteredItems.length,
          data: filteredItems,
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for orderitems.');
    }

    // --- Inventory (safe atomic stock delta with LockService) ---
    if (section === 'inventory') {
      if (op === 'adjustStock') {
        return withWriteLock_(function () {
          var adjusted = adjustProductStock_(ss, payload);
          return jsonResponse({ ok: true, section: 'inventory', op: 'adjustStock', data: adjusted });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for inventory.');
    }

    // --- Media / Drive Uploads (explicitly deferred from Phase 1) ---
    if (section === 'media') {
      return errorResponse('NOT_IMPLEMENTED', 'Google Drive uploads are deferred to a later approved phase.');
    }

    return errorResponse('INVALID_SECTION', 'Unsupported section.');
  } catch (err) {
    return handleUnexpectedError_(err, 'POST');
  }
}

/* ============================================================================
 * Preserved Core Helpers: sheetToObjects(sheet) & jsonResponse(payload)
 * ========================================================================== */

/**
 * Converts a Google Sheet into an array of plain objects keyed by row-1 headers.
 * Preserves exact header names and order. Skips completely blank rows.
 */
function sheetToObjects(sheet) {
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var rawHeaders = values[0];
  var headers = rawHeaders.map(function (h) {
    return String(h === null || h === undefined ? '' : h).trim();
  });

  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var rowValues = values[r];
    var isBlank = true;
    for (var c = 0; c < headers.length; c++) {
      var cellVal = rowValues[c];
      if (cellVal !== '' && cellVal !== null && cellVal !== undefined) {
        isBlank = false;
        break;
      }
    }
    if (isBlank) continue;

    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var key = headers[j];
      if (!key) continue;
      obj[key] = normalizeCellOutput_(rowValues[j]);
    }
    rows.push(obj);
  }
  return rows;
}

/**
 * Serializes a payload as JSON using Apps Script ContentService.
 * Note: ContentService always returns HTTP 200 and cannot set custom status codes;
 * callers must inspect payload.ok and payload.error.code.
 */
function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ============================================================================
 * Public Read Helpers (Strictly Allowlisted / Filtered)
 * ========================================================================== */

function readPublicProducts_(ss) {
  var sheet = requireSheet_(ss, SHEET_NAMES.PRODUCTS);
  var rows = sheetToObjects(sheet);
  var allowed = EXPECTED_HEADERS.Products;

  return rows
    .filter(function (row) { return isActiveFlag_(row.active); })
    .map(function (row) {
      return pickColumns_(row, allowed);
    });
}

function readPublicCategories_(ss) {
  var sheet = requireSheet_(ss, SHEET_NAMES.CATEGORIES);
  var rows = sheetToObjects(sheet);
  var allowed = EXPECTED_HEADERS.Categories;

  return rows
    .filter(function (row) { return isActiveFlag_(row.active); })
    .map(function (row) {
      return pickColumns_(row, allowed);
    });
}

/**
 * Returns active offers if an Offers sheet exists; otherwise returns [] without error.
 * Never creates or modifies the spreadsheet.
 */
function readPublicOffers_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.OFFERS);
  if (!sheet) return [];
  var rows = sheetToObjects(sheet);

  return rows.filter(function (row) {
    // If an `active` column exists, require it to be truthy; otherwise include row as-is.
    if (Object.prototype.hasOwnProperty.call(row, 'active')) {
      return isActiveFlag_(row.active);
    }
    return true;
  });
}

/**
 * Reads ONLY explicitly allowlisted public storefront settings.
 * Any unlisted key or key matching a sensitive pattern is omitted.
 */
function readPublicSettings_(ss) {
  var sheet = requireSheet_(ss, SHEET_NAMES.SETTINGS);
  var rows = sheetToObjects(sheet);

  return rows
    .filter(function (row) {
      var k = String(row.key || '').trim();
      if (!k) return false;
      if (!PUBLIC_SETTING_KEYS[k]) return false;
      if (PRIVATE_KEY_PATTERN_.test(k)) return false;
      return true;
    })
    .map(function (row) {
      return {
        key: String(row.key).trim(),
        value: row.value,
      };
    });
}

/* ============================================================================
 * Write Operations (Protected by LockService; Preserve Exact Headers)
 * ========================================================================== */

function upsertProduct_(ss, payload) {
  var id = requireNonEmptyString_(payload.id, 'id', 120);
  var name = requireNonEmptyString_(payload.name, 'name', 240);
  var price = requireNonNegativeNumber_(payload.price, 'price');
  var stock = requireNonNegativeInteger_(payload.stock, 'stock');

  var sheet = requireSheet_(ss, SHEET_NAMES.PRODUCTS);
  var headerInfo = getSheetHeaders_(sheet);
  var idCol = headerInfo.indexByName.id;
  if (idCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Products sheet is missing required "id" header.');
  }

  var nowIso = new Date().toISOString();
  var existingRowIndex = findRowIndexByColumnValue_(sheet, idCol, id);
  var existingObj = existingRowIndex ? rowArrayToObject_(sheet, existingRowIndex, headerInfo.headers) : {};

  var record = {
    id: id,
    name: sanitizeFormulaText_(name),
    description: sanitizeFormulaText_(toStringOrDefault_(payload.description, existingObj.description || '', 4000)),
    category: sanitizeFormulaText_(toStringOrDefault_(payload.category, existingObj.category || '', 160)),
    price: price,
    stock: stock,
    imageUrl: sanitizeUrlOrEmpty_(payload.imageUrl !== undefined ? payload.imageUrl : existingObj.imageUrl),
    keywords: sanitizeFormulaText_(toStringOrDefault_(payload.keywords, existingObj.keywords || '', 1000)),
    gender: sanitizeGender_(payload.gender !== undefined ? payload.gender : existingObj.gender),
    active: payload.active !== undefined ? isActiveFlag_(payload.active) : (existingRowIndex ? isActiveFlag_(existingObj.active) : true),
    createdAt: existingObj.createdAt ? existingObj.createdAt : nowIso,
    updatedAt: nowIso,
  };

  writeObjectToRowPreservingHeaders_(sheet, headerInfo.headers, existingRowIndex, existingObj, record);
  return record;
}

function upsertCategory_(ss, payload) {
  var id = requireNonEmptyString_(payload.id, 'id', 120);
  var name = requireNonEmptyString_(payload.name, 'name', 200);

  var sheet = requireSheet_(ss, SHEET_NAMES.CATEGORIES);
  var headerInfo = getSheetHeaders_(sheet);
  var idCol = headerInfo.indexByName.id;
  if (idCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Categories sheet is missing required "id" header.');
  }

  var existingRowIndex = findRowIndexByColumnValue_(sheet, idCol, id);
  var existingObj = existingRowIndex ? rowArrayToObject_(sheet, existingRowIndex, headerInfo.headers) : {};

  var record = {
    id: id,
    name: sanitizeFormulaText_(name),
    description: sanitizeFormulaText_(toStringOrDefault_(payload.description, existingObj.description || '', 2000)),
    imageUrl: sanitizeUrlOrEmpty_(payload.imageUrl !== undefined ? payload.imageUrl : existingObj.imageUrl),
    active: payload.active !== undefined ? isActiveFlag_(payload.active) : (existingRowIndex ? isActiveFlag_(existingObj.active) : true),
  };

  writeObjectToRowPreservingHeaders_(sheet, headerInfo.headers, existingRowIndex, existingObj, record);
  return record;
}

function setRecordActive_(ss, sheetName, rawId, rawActive, touchUpdatedAt) {
  var id = requireNonEmptyString_(rawId, 'id', 120);
  var nextActive = isActiveFlag_(rawActive);

  var sheet = requireSheet_(ss, sheetName);
  var headerInfo = getSheetHeaders_(sheet);
  var idCol = headerInfo.indexByName.id;
  var activeCol = headerInfo.indexByName.active;
  if (idCol === undefined || activeCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', sheetName + ' sheet is missing required "id" or "active" header.');
  }

  var rowIndex = findRowIndexByColumnValue_(sheet, idCol, id);
  if (!rowIndex) {
    throw makeAppError_('NOT_FOUND', 'Record not found.');
  }

  sheet.getRange(rowIndex, activeCol + 1).setValue(nextActive);
  var updatedAt = null;
  if (touchUpdatedAt && headerInfo.indexByName.updatedAt !== undefined) {
    updatedAt = new Date().toISOString();
    sheet.getRange(rowIndex, headerInfo.indexByName.updatedAt + 1).setValue(updatedAt);
  }

  return {
    id: id,
    active: nextActive,
    updatedAt: updatedAt,
  };
}

function upsertSetting_(ss, payload) {
  var key = requireNonEmptyString_(payload.key, 'key', 120);
  var value = payload.value === undefined || payload.value === null ? '' : payload.value;
  var storedValue = typeof value === 'string'
    ? sanitizeFormulaText_(value.slice(0, 20000))
    : (typeof value === 'object' ? JSON.stringify(value) : value);

  if (typeof storedValue === 'string' && storedValue.length > 45000) {
    throw makeAppError_('VALIDATION_ERROR', 'Setting value exceeds safe cell length limit.');
  }

  var sheet = requireSheet_(ss, SHEET_NAMES.SETTINGS);
  var headerInfo = getSheetHeaders_(sheet);
  var keyCol = headerInfo.indexByName.key;
  var valCol = headerInfo.indexByName.value;
  if (keyCol === undefined || valCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Settings sheet is missing required "key" or "value" header.');
  }

  var rowIndex = findRowIndexByColumnValue_(sheet, keyCol, key);
  var existingObj = rowIndex ? rowArrayToObject_(sheet, rowIndex, headerInfo.headers) : {};
  var record = { key: key, value: storedValue };

  writeObjectToRowPreservingHeaders_(sheet, headerInfo.headers, rowIndex, existingObj, record);
  return { key: key, updated: true };
}

function adjustProductStock_(ss, payload) {
  var id = requireNonEmptyString_(payload.productId || payload.id, 'productId', 120);
  var delta = Number(payload.delta);
  if (!isFinite(delta) || Math.floor(delta) !== delta || delta === 0) {
    throw makeAppError_('VALIDATION_ERROR', 'delta must be a non-zero integer.');
  }

  var sheet = requireSheet_(ss, SHEET_NAMES.PRODUCTS);
  var headerInfo = getSheetHeaders_(sheet);
  var idCol = headerInfo.indexByName.id;
  var stockCol = headerInfo.indexByName.stock;
  if (idCol === undefined || stockCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Products sheet is missing required "id" or "stock" header.');
  }

  var rowIndex = findRowIndexByColumnValue_(sheet, idCol, id);
  if (!rowIndex) {
    throw makeAppError_('NOT_FOUND', 'Product not found.');
  }

  var currentStock = Number(sheet.getRange(rowIndex, stockCol + 1).getValue());
  if (!isFinite(currentStock)) currentStock = 0;

  var nextStock = currentStock + delta;
  if (nextStock < 0) {
    throw makeAppError_('INSUFFICIENT_STOCK', 'Stock cannot become negative.');
  }

  var updatedAt = new Date().toISOString();
  sheet.getRange(rowIndex, stockCol + 1).setValue(nextStock);
  if (headerInfo.indexByName.updatedAt !== undefined) {
    sheet.getRange(rowIndex, headerInfo.indexByName.updatedAt + 1).setValue(updatedAt);
  }

  return {
    productId: id,
    previousStock: currentStock,
    delta: delta,
    stock: nextStock,
    updatedAt: updatedAt,
  };
}

/* ============================================================================
 * Spreadsheet, Lock & Security Helpers
 * ========================================================================== */

function openSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var configuredId = String(props.getProperty('SPREADSHEET_ID') || '').trim();
  var spreadsheetId = configuredId || DEFAULT_SPREADSHEET_ID;

  if (!spreadsheetId) {
    throw makeAppError_('SERVER_MISCONFIGURED', 'SPREADSHEET_ID is not configured.');
  }

  try {
    return SpreadsheetApp.openById(spreadsheetId);
  } catch (err) {
    throw makeAppError_('SPREADSHEET_UNAVAILABLE', 'Configured spreadsheet could not be opened.');
  }
}

function requireSheet_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw makeAppError_('SHEET_NOT_FOUND', 'Required sheet "' + sheetName + '" was not found.');
  }
  return sheet;
}

function getSheetHeaders_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Sheet "' + sheet.getName() + '" has no header row.');
  }
  var raw = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var headers = [];
  var indexByName = {};
  for (var i = 0; i < raw.length; i++) {
    var name = String(raw[i] === null || raw[i] === undefined ? '' : raw[i]).trim();
    headers.push(name);
    if (name && indexByName[name] === undefined) {
      indexByName[name] = i;
    }
  }
  return { headers: headers, indexByName: indexByName };
}

function findRowIndexByColumnValue_(sheet, colIndexZeroBased, targetValue) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  var values = sheet.getRange(2, colIndexZeroBased + 1, lastRow - 1, 1).getValues();
  var target = String(targetValue).trim();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0] === null || values[i][0] === undefined ? '' : values[i][0]).trim() === target) {
      return i + 2; // 1-based sheet row index
    }
  }
  return null;
}

function rowArrayToObject_(sheet, rowIndexOneBased, headers) {
  var rowVals = sheet.getRange(rowIndexOneBased, 1, 1, headers.length).getValues()[0];
  var obj = {};
  for (var i = 0; i < headers.length; i++) {
    if (!headers[i]) continue;
    obj[headers[i]] = normalizeCellOutput_(rowVals[i]);
  }
  return obj;
}

/**
 * Writes a row aligned strictly to the sheet's existing headers (never reordering/renaming).
 * Preserves any extra unrecognized columns already stored on the row.
 */
function writeObjectToRowPreservingHeaders_(sheet, headers, existingRowIndex, existingObj, patchObj) {
  var rowArray = headers.map(function (header) {
    if (!header) return '';
    if (Object.prototype.hasOwnProperty.call(patchObj, header)) {
      return patchObj[header];
    }
    if (Object.prototype.hasOwnProperty.call(existingObj, header)) {
      return existingObj[header];
    }
    return '';
  });

  if (existingRowIndex) {
    sheet.getRange(existingRowIndex, 1, 1, headers.length).setValues([rowArray]);
  } else {
    sheet.appendRow(rowArray);
  }
}

function withWriteLock_(fn) {
  var lock = LockService.getScriptLock();
  var acquired = lock.tryLock(LOCK_TIMEOUT_MS);
  if (!acquired) {
    return errorResponse('LOCK_TIMEOUT', 'Another write is in progress. Please retry.');
  }
  try {
    return fn();
  } finally {
    try {
      lock.releaseLock();
    } catch (ignore) {
      // No-op if lock already released.
    }
  }
}

function verifySharedKey_(providedKey) {
  var expected = String(PropertiesService.getScriptProperties().getProperty('APPS_SCRIPT_SHARED_KEY') || '');
  if (!expected || expected.length < MIN_SHARED_KEY_LENGTH) {
    return {
      ok: false,
      code: 'SERVER_MISCONFIGURED',
      message: 'Server authentication property is not properly configured.',
    };
  }
  if (typeof providedKey !== 'string' || !constantTimeEquals_(providedKey, expected)) {
    return {
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Unauthorized request.',
    };
  }
  return { ok: true };
}

/**
 * Constant-time string comparison to reduce timing side-channel risk.
 */
function constantTimeEquals_(a, b) {
  var strA = String(a);
  var strB = String(b);
  var maxLen = Math.max(strA.length, strB.length);
  var diff = strA.length ^ strB.length;
  for (var i = 0; i < maxLen; i++) {
    var ca = i < strA.length ? strA.charCodeAt(i) : 0;
    var cb = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function getSheetPresenceMap_(ss) {
  var map = {};
  var keys = Object.keys(SHEET_NAMES);
  for (var i = 0; i < keys.length; i++) {
    var name = SHEET_NAMES[keys[i]];
    map[name] = Boolean(ss.getSheetByName(name));
  }
  return map;
}

function getHeaderCompatibilityReport_(ss) {
  var report = {};
  var names = Object.keys(EXPECTED_HEADERS);
  for (var i = 0; i < names.length; i++) {
    var sheetName = names[i];
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      report[sheetName] = { exists: false, exactMatch: false };
      continue;
    }
    var actual = sheet.getLastColumn() >= 1
      ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) {
          return String(h === null || h === undefined ? '' : h).trim();
        })
      : [];
    var expected = EXPECTED_HEADERS[sheetName];
    var exactMatch = actual.length === expected.length && expected.every(function (col, idx) {
      return actual[idx] === col;
    });
    report[sheetName] = {
      exists: true,
      exactMatch: exactMatch,
      columnCount: actual.length,
      missingHeaders: expected.filter(function (col) { return actual.indexOf(col) === -1; }),
    };
  }
  return report;
}

/* ============================================================================
 * Parsing, Validation & Sanitization Helpers
 * ========================================================================== */

function parseJsonBody_(e) {
  if (!e || !e.postData || typeof e.postData.contents !== 'string') return null;
  var raw = e.postData.contents.trim();
  if (!raw) return null;
  try {
    var parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : null;
  } catch (ignore) {
    return null;
  }
}

function normalizeSection_(val) {
  return String(val === null || val === undefined ? '' : val).trim().toLowerCase();
}

function normalizeOp_(val) {
  return String(val === null || val === undefined ? '' : val).trim();
}

function normalizeCellOutput_(value) {
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? '' : value.toISOString();
  }
  return value === null || value === undefined ? '' : value;
}

function isActiveFlag_(value) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value === null || value === undefined) return false;
  var s = String(value).trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes' || s === 'active' || s === 'نعم';
}

function pickColumns_(row, columns) {
  var out = {};
  for (var i = 0; i < columns.length; i++) {
    var col = columns[i];
    out[col] = Object.prototype.hasOwnProperty.call(row, col) ? row[col] : '';
  }
  return out;
}

function requireNonEmptyString_(val, fieldName, maxLen) {
  var s = String(val === null || val === undefined ? '' : val).trim();
  if (!s) throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" is required.');
  if (s.length > maxLen) throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" is too long.');
  return s;
}

function toStringOrDefault_(val, fallback, maxLen) {
  if (val === undefined || val === null) return String(fallback || '');
  var s = String(val).trim();
  return s.slice(0, maxLen);
}

function requireNonNegativeNumber_(val, fieldName) {
  var num = Number(val);
  if (!isFinite(num) || num < 0) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a non-negative number.');
  }
  return Number(num.toFixed(4));
}

function requireNonNegativeInteger_(val, fieldName) {
  var num = Number(val);
  if (!isFinite(num) || Math.floor(num) !== num || num < 0) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a non-negative integer.');
  }
  return num;
}

function sanitizeGender_(val) {
  var s = String(val === null || val === undefined ? '' : val).trim().toLowerCase();
  if (
    s === 'men' ||
    s === 'women' ||
    s === 'shared' ||
    s === 'all' ||
    s === 'unisex' ||
    s === 'رجالي' ||
    s === 'نسائي' ||
    s === 'مشترك' ||
    s === 'الكل'
  ) {
    return s;
  }
  return 'shared';
}

function sanitizeUrlOrEmpty_(val) {
  var s = String(val === null || val === undefined ? '' : val).trim();
  if (!s) return '';
  if (s.length > 2000) throw makeAppError_('VALIDATION_ERROR', 'imageUrl is too long.');
  if (s.indexOf('https://') === 0 || s.indexOf('http://') === 0 || s.indexOf('/') === 0) {
    return s;
  }
  throw makeAppError_('VALIDATION_ERROR', 'imageUrl must be an http(s) URL or root-relative path.');
}

/**
 * Prevents spreadsheet formula injection (=, +, -, @, tab, CR) on text cells.
 */
function sanitizeFormulaText_(text) {
  var s = String(text === null || text === undefined ? '' : text);
  if (!s) return '';
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function makeAppError_(code, message) {
  var err = new Error(message);
  err.appCode = code;
  return err;
}

function errorResponse(code, message) {
  return jsonResponse({
    ok: false,
    error: {
      code: code,
      message: message,
    },
  });
}

function handleUnexpectedError_(err, methodLabel) {
  var code = (err && err.appCode) ? String(err.appCode) : 'INTERNAL_ERROR';
  var safeMessage = (err && err.appCode)
    ? String(err.message)
    : 'Unexpected server error occurred.';
  // Log only non-sensitive error code and method (never request bodies, keys, or PII).
  console.error('[' + methodLabel + '] ' + code);
  return errorResponse(code, safeMessage);
}
