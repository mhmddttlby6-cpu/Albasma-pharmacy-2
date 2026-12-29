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
var DEFAULT_DRIVE_ROOT_FOLDER_ID = '1KbA_RPcDR19pBixD4aQvzfElwSzE09dA';

var SHEET_NAMES = {
  PRODUCTS: 'Products',
  CATEGORIES: 'Categories',
  OFFERS: 'Offers',
  ORDERS: 'Orders',
  ORDER_ITEMS: 'OrderItems',
  SETTINGS: 'Settings',
  MEDIA: 'Media',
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
 * Review your Settings sheet rows before adding any contact keys below.
 * `phone` and `address` remain intentionally EXCLUDED until explicitly
 * verified. `whatsapp` is exposed here as the public pharmacy business
 * WhatsApp number managed centrally from Admin Settings.
 */
var PUBLIC_SETTING_KEYS = {
  storeName: true,
  storeNameAr: true,
  storeNameEn: true,
  nameAr: true,
  nameEn: true,
  logoUrl: true,
  logoSizePx: true,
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
  whatsapp: true,
  galleryItems: true,
};

/**
 * Explicitly approved public columns if an optional Offers sheet is added later.
 */
var OFFER_PUBLIC_COLUMNS = [
  'id',
  'title',
  'titleAr',
  'titleEn',
  'description',
  'descriptionAr',
  'descriptionEn',
  'discountPercent',
  'startDate',
  'endDate',
  'categoryId',
  'productIds',
  'targetAudience',
  'active',
];

var MEDIA_HEADERS = [
  'id',
  'driveFileId',
  'imageUrl',
  'entityType',
  'entityId',
  'fileName',
  'mimeType',
  'sizeBytes',
  'folderId',
  'folderName',
  'sortOrder',
  'sha256',
  'active',
  'createdAt',
];

var MEDIA_PUBLIC_COLUMNS = [
  'id',
  'imageUrl',
  'entityType',
  'entityId',
  'sortOrder',
  'active',
];

var MEDIA_ALLOWED_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

var MEDIA_FOLDER_BY_ENTITY = {
  product: 'products',
  category: 'categories',
  promotion: 'promotions',
  banner: 'banners',
  logo: 'storefront',
};

var PRIVATE_KEY_PATTERN_ = /(secret|token|password|passwd|apikey|api_key|credential|private|admin|webhook|script|shared_key|internal|auth)/i;
var SAFE_IDENTIFIER_PATTERN_ = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
var MIN_SHARED_KEY_LENGTH = 16;
var MAX_POST_BODY_BYTES = 102400; // 100 KB for standard JSON operations
var MAX_MEDIA_POST_BODY_BYTES = 2900000; // ~2.9 MB strictly for media.upload base64 payload
var MAX_MEDIA_BYTES = 2 * 1024 * 1024; // 2 MB decoded binary image max
var MAX_STOCK_DELTA = 100000;
var MAX_SETTING_VALUE_LENGTH = 45000;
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

    if (section === 'media') {
      var publicMedia = readPublicMedia_(ss);
      return jsonResponse({
        ok: true,
        section: 'media',
        count: publicMedia.length,
        data: publicMedia,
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
          media: readPublicMedia_(ss),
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
 * Authenticated POST JSON endpoint for Cloudflare Worker communication.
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
 * Phase 3 scope adds soft-delete archive ops (active = false, no row deletion),
 * active-product guard when archiving a category, and authenticated Offers CRUD
 * (creating the optional Offers tab on first authenticated write using OFFER_PUBLIC_COLUMNS).
 * Existing sheet names, headers, and PUBLIC_SETTING_KEYS remain strictly unchanged.
 */
function doPost(e) {
  try {
    var parsedInfo = parseJsonBodyWithLimit_(e, MAX_MEDIA_POST_BODY_BYTES);
    var body = parsedInfo ? parsedInfo.data : null;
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

    // Keep strict 100 KB limit for all non-upload POST operations.
    if (!(section === 'media' && op === 'upload') && parsedInfo.rawLength > MAX_POST_BODY_BYTES) {
      return errorResponse('PAYLOAD_TOO_LARGE', 'Request body exceeds maximum allowed size (100 KB).');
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
      if (op === 'archive') {
        return withWriteLock_(function () {
          var archived = setRecordActive_(ss, SHEET_NAMES.PRODUCTS, payload.id, false, true);
          return jsonResponse({ ok: true, section: 'products', op: 'archive', data: archived });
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
          var targetCatId = requireSafeIdentifier_(payload.id, 'id', 120);
          var nextCatActive = parseStrictBoolean_(payload.active, 'active');
          if (!nextCatActive) {
            assertCategoryHasNoActiveProducts_(ss, targetCatId);
          }
          var updatedCat = setRecordActive_(ss, SHEET_NAMES.CATEGORIES, targetCatId, nextCatActive, false);
          return jsonResponse({ ok: true, section: 'categories', op: 'setActive', data: updatedCat });
        });
      }
      if (op === 'archive') {
        return withWriteLock_(function () {
          var archiveCatId = requireSafeIdentifier_(payload.id, 'id', 120);
          assertCategoryHasNoActiveProducts_(ss, archiveCatId);
          var archivedCat = setRecordActive_(ss, SHEET_NAMES.CATEGORIES, archiveCatId, false, false);
          return jsonResponse({ ok: true, section: 'categories', op: 'archive', data: archivedCat });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for categories.');
    }

    // --- Offers (optional tab; returns [] if absent; created only on first authenticated write) ---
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
      if (op === 'upsert') {
        return withWriteLock_(function () {
          var savedOffer = upsertOffer_(ss, payload);
          return jsonResponse({ ok: true, section: 'offers', op: 'upsert', data: savedOffer });
        });
      }
      if (op === 'setActive') {
        return withWriteLock_(function () {
          var updatedOffer = setRecordActive_(ss, SHEET_NAMES.OFFERS, payload.id, payload.active, false);
          return jsonResponse({ ok: true, section: 'offers', op: 'setActive', data: updatedOffer });
        });
      }
      if (op === 'archive') {
        return withWriteLock_(function () {
          var archivedOffer = setRecordActive_(ss, SHEET_NAMES.OFFERS, payload.id, false, false);
          return jsonResponse({ ok: true, section: 'offers', op: 'archive', data: archivedOffer });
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
          ? allItems.filter(function (row) {
              return String(row.orderId === null || row.orderId === undefined ? '' : row.orderId).trim() === filterOrderId;
            })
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

    // --- Media / Google Drive Uploads (additive Media tab; per-file public view only) ---
    if (section === 'media') {
      if (op === 'list') {
        var mediaSheet = ss.getSheetByName(SHEET_NAMES.MEDIA);
        var allMedia = mediaSheet ? sheetToObjects(mediaSheet) : [];
        var filterType = normalizeSection_(payload.entityType);
        var filterEntityId = payload.entityId !== undefined ? String(payload.entityId).trim() : '';
        var filteredMedia = allMedia.filter(function (row) {
          if (filterType && normalizeSection_(row.entityType) !== filterType) return false;
          if (filterEntityId && String(row.entityId === null || row.entityId === undefined ? '' : row.entityId).trim() !== filterEntityId) return false;
          return true;
        });
        return jsonResponse({
          ok: true,
          section: 'media',
          op: 'list',
          exists: Boolean(mediaSheet),
          count: filteredMedia.length,
          data: filteredMedia,
        });
      }
      if (op === 'upload') {
        return withWriteLock_(function () {
          var uploaded = uploadMedia_(ss, payload);
          return jsonResponse({ ok: true, section: 'media', op: 'upload', data: uploaded });
        });
      }
      if (op === 'archive') {
        return withWriteLock_(function () {
          var archivedMedia = setRecordActive_(ss, SHEET_NAMES.MEDIA, payload.id, false, false);
          return jsonResponse({ ok: true, section: 'media', op: 'archive', data: archivedMedia });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for media.');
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

  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return [];
  var headerInfo = getSheetHeaders_(sheet);
  // Require an explicit "active" column so draft/internal rows are never exposed.
  if (headerInfo.indexByName.active === undefined) return [];

  var allowedCols = OFFER_PUBLIC_COLUMNS.filter(function (col) {
    return headerInfo.indexByName[col] !== undefined;
  });
  var rows = sheetToObjects(sheet);

  return rows
    .filter(function (row) { return isActiveFlag_(row.active); })
    .map(function (row) { return pickColumns_(row, allowedCols); });
}

/**
 * Reads ONLY explicitly allowlisted public storefront settings.
 * Any unlisted key, prototype key, or key matching a sensitive pattern is omitted.
 */
function readPublicSettings_(ss) {
  var sheet = requireSheet_(ss, SHEET_NAMES.SETTINGS);
  var rows = sheetToObjects(sheet);

  return rows
    .filter(function (row) {
      var k = String(row.key || '').trim();
      if (!k) return false;
      if (!Object.prototype.hasOwnProperty.call(PUBLIC_SETTING_KEYS, k) || PUBLIC_SETTING_KEYS[k] !== true) {
        return false;
      }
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

/**
 * Returns ONLY active Media records with strictly necessary public storefront fields.
 * Never creates the Media tab on GET and never exposes driveFileId, folderId, or fileName.
 */
function readPublicMedia_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.MEDIA);
  if (!sheet) return [];

  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return [];
  var headerInfo = getSheetHeaders_(sheet);
  if (headerInfo.indexByName.active === undefined || headerInfo.indexByName.imageUrl === undefined) {
    return [];
  }

  var rows = sheetToObjects(sheet);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (!isActiveFlag_(row.active)) continue;
    var url = String(row.imageUrl === null || row.imageUrl === undefined ? '' : row.imageUrl).trim();
    if (!url || (url.indexOf('https://') !== 0 && !(url.charAt(0) === '/' && url.charAt(1) !== '/'))) continue;
    var sortNum = Number(row.sortOrder);
    out.push({
      id: String(row.id || '').trim(),
      imageUrl: url,
      entityType: normalizeSection_(row.entityType),
      entityId: String(row.entityId || '').trim(),
      sortOrder: isFinite(sortNum) && sortNum >= 0 ? Math.floor(sortNum) : 0,
    });
  }
  out.sort(function (a, b) {
    return a.sortOrder - b.sortOrder;
  });
  return out;
}

/* ============================================================================
 * Write Operations (Protected by LockService; Preserve Exact Headers)
 * ========================================================================== */

function upsertProduct_(ss, payload) {
  var id = requireSafeIdentifier_(payload.id, 'id', 120);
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
  var existingRowIndex = findRowIndexByColumnValueStrict_(sheet, idCol, id);
  var existingObj = existingRowIndex ? rowArrayToObject_(sheet, existingRowIndex, headerInfo.headers) : {};

  var cleanDescription = toStringOrDefault_(payload.description, existingObj.description || '', 4000);
  var cleanCategory = toStringOrDefault_(payload.category, existingObj.category || '', 160);
  var cleanKeywords = toStringOrDefault_(payload.keywords, existingObj.keywords || '', 1000);
  // Preserve an existing legacy imageUrl on unrelated edits when payload.imageUrl is omitted.
  var nextImageUrl = payload.imageUrl !== undefined
    ? sanitizeUrlOrEmpty_(payload.imageUrl)
    : String(existingObj.imageUrl === undefined || existingObj.imageUrl === null ? '' : existingObj.imageUrl);
  var nextGender = sanitizeGender_(payload.gender !== undefined ? payload.gender : existingObj.gender);
  var nextActive = payload.active !== undefined
    ? parseStrictBoolean_(payload.active, 'active')
    : (existingRowIndex ? isActiveFlag_(existingObj.active) : true);
  var createdAt = existingObj.createdAt ? existingObj.createdAt : nowIso;

  var responseRecord = {
    id: id,
    name: name,
    description: cleanDescription,
    category: cleanCategory,
    price: price,
    stock: stock,
    imageUrl: nextImageUrl,
    keywords: cleanKeywords,
    gender: nextGender,
    active: nextActive,
    createdAt: createdAt,
    updatedAt: nowIso,
  };

  var sheetRecord = {
    id: id,
    name: sanitizeFormulaText_(name),
    description: sanitizeFormulaText_(cleanDescription),
    category: sanitizeFormulaText_(cleanCategory),
    price: price,
    stock: stock,
    imageUrl: payload.imageUrl !== undefined ? nextImageUrl : sanitizeFormulaText_(nextImageUrl),
    keywords: sanitizeFormulaText_(cleanKeywords),
    gender: nextGender,
    active: nextActive,
    createdAt: createdAt,
    updatedAt: nowIso,
  };

  writeObjectToRowPreservingHeaders_(sheet, headerInfo.headers, existingRowIndex, existingObj, sheetRecord);
  return responseRecord;
}

function upsertCategory_(ss, payload) {
  var id = requireSafeIdentifier_(payload.id, 'id', 120);
  var name = requireNonEmptyString_(payload.name, 'name', 200);

  var sheet = requireSheet_(ss, SHEET_NAMES.CATEGORIES);
  var headerInfo = getSheetHeaders_(sheet);
  var idCol = headerInfo.indexByName.id;
  if (idCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Categories sheet is missing required "id" header.');
  }

  var existingRowIndex = findRowIndexByColumnValueStrict_(sheet, idCol, id);
  var existingObj = existingRowIndex ? rowArrayToObject_(sheet, existingRowIndex, headerInfo.headers) : {};

  var cleanDescription = toStringOrDefault_(payload.description, existingObj.description || '', 2000);
  // Preserve an existing legacy imageUrl on unrelated edits when payload.imageUrl is omitted.
  var nextImageUrl = payload.imageUrl !== undefined
    ? sanitizeUrlOrEmpty_(payload.imageUrl)
    : String(existingObj.imageUrl === undefined || existingObj.imageUrl === null ? '' : existingObj.imageUrl);
  var nextActive = payload.active !== undefined
    ? parseStrictBoolean_(payload.active, 'active')
    : (existingRowIndex ? isActiveFlag_(existingObj.active) : true);

  if (!nextActive && existingRowIndex && isActiveFlag_(existingObj.active)) {
    assertCategoryHasNoActiveProducts_(ss, id);
  }

  var responseRecord = {
    id: id,
    name: name,
    description: cleanDescription,
    imageUrl: nextImageUrl,
    active: nextActive,
  };

  var sheetRecord = {
    id: id,
    name: sanitizeFormulaText_(name),
    description: sanitizeFormulaText_(cleanDescription),
    imageUrl: payload.imageUrl !== undefined ? nextImageUrl : sanitizeFormulaText_(nextImageUrl),
    active: nextActive,
  };

  writeObjectToRowPreservingHeaders_(sheet, headerInfo.headers, existingRowIndex, existingObj, sheetRecord);
  return responseRecord;
}

/**
 * Blocks archiving (active = false) a category while any active product references it.
 * Checks Products sheet rows under the caller's LockService write lock.
 */
function assertCategoryHasNoActiveProducts_(ss, categoryId) {
  var prodSheet = requireSheet_(ss, SHEET_NAMES.PRODUCTS);
  var rows = sheetToObjects(prodSheet);
  var target = String(categoryId).trim();
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (!isActiveFlag_(row.active)) continue;
    var rowCategory = String(row.category === null || row.category === undefined ? '' : row.category).trim();
    if (rowCategory === target) {
      throw makeAppError_(
        'CONFLICT',
        'Cannot archive category "' + target + '" while active products still reference it.'
      );
    }
  }
}

/**
 * Returns the optional Offers sheet, creating it on first authenticated write
 * with the exact OFFER_PUBLIC_COLUMNS headers. Never alters existing sheets.
 */
function ensureOffersSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.OFFERS);
  if (sheet) return sheet;

  sheet = ss.insertSheet(SHEET_NAMES.OFFERS);
  sheet.getRange(1, 1, 1, OFFER_PUBLIC_COLUMNS.length).setValues([OFFER_PUBLIC_COLUMNS]);
  return sheet;
}

function upsertOffer_(ss, payload) {
  var id = requireSafeIdentifier_(payload.id, 'id', 120);
  var rawTitleAr = payload.titleAr !== undefined ? payload.titleAr : payload.title;
  var rawTitle = payload.title !== undefined ? payload.title : rawTitleAr;
  var titleAr = requireNonEmptyString_(rawTitleAr, 'titleAr', 240);
  var title = toStringOrDefault_(rawTitle, titleAr, 240) || titleAr;
  var titleEn = toStringOrDefault_(payload.titleEn, titleAr, 240);

  var discountPercent = requirePercentNumber_(payload.discountPercent, 'discountPercent');
  var startDate = sanitizeDateOrEmpty_(payload.startDate, 'startDate');
  var endDate = sanitizeDateOrEmpty_(payload.endDate, 'endDate');
  if (startDate && endDate && endDate < startDate) {
    throw makeAppError_('VALIDATION_ERROR', 'endDate cannot be earlier than startDate.');
  }

  var categoryId = '';
  if (payload.categoryId !== undefined && payload.categoryId !== null && String(payload.categoryId).trim() !== '') {
    categoryId = requireSafeIdentifier_(payload.categoryId, 'categoryId', 120);
  }

  var normalizedProductIds = normalizeSafeIdList_(payload.productIds, 'productIds');

  var sheet = ensureOffersSheet_(ss);
  var headerInfo = getSheetHeaders_(sheet);
  var idCol = headerInfo.indexByName.id;
  if (idCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Offers sheet is missing required "id" header.');
  }

  var existingRowIndex = findRowIndexByColumnValueStrict_(sheet, idCol, id);
  var existingObj = existingRowIndex ? rowArrayToObject_(sheet, existingRowIndex, headerInfo.headers) : {};

  var rawDescAr = payload.descriptionAr !== undefined
    ? payload.descriptionAr
    : (payload.description !== undefined ? payload.description : existingObj.descriptionAr || existingObj.description || '');
  var descAr = toStringOrDefault_(rawDescAr, '', 2000);
  var desc = toStringOrDefault_(
    payload.description !== undefined ? payload.description : descAr,
    descAr,
    2000
  );
  var descEn = toStringOrDefault_(payload.descriptionEn, existingObj.descriptionEn || '', 2000);
  var nextAudience = sanitizeGender_(payload.targetAudience !== undefined ? payload.targetAudience : existingObj.targetAudience);
  var nextActive = payload.active !== undefined
    ? parseStrictBoolean_(payload.active, 'active')
    : (existingRowIndex ? isActiveFlag_(existingObj.active) : true);

  var nextCategoryId = payload.categoryId !== undefined
    ? categoryId
    : String(existingObj.categoryId === undefined || existingObj.categoryId === null ? '' : existingObj.categoryId).trim();
  var nextProductIds = payload.productIds !== undefined
    ? normalizedProductIds.join(',')
    : String(existingObj.productIds === undefined || existingObj.productIds === null ? '' : existingObj.productIds).trim();

  var responseRecord = {
    id: id,
    title: title,
    titleAr: titleAr,
    titleEn: titleEn,
    description: desc,
    descriptionAr: descAr,
    descriptionEn: descEn,
    discountPercent: discountPercent,
    startDate: startDate,
    endDate: endDate,
    categoryId: nextCategoryId,
    productIds: nextProductIds,
    targetAudience: nextAudience,
    active: nextActive,
  };

  var sheetRecord = {
    id: id,
    title: sanitizeFormulaText_(title),
    titleAr: sanitizeFormulaText_(titleAr),
    titleEn: sanitizeFormulaText_(titleEn),
    description: sanitizeFormulaText_(desc),
    descriptionAr: sanitizeFormulaText_(descAr),
    descriptionEn: sanitizeFormulaText_(descEn),
    discountPercent: discountPercent,
    startDate: startDate,
    endDate: endDate,
    categoryId: nextCategoryId,
    productIds: nextProductIds,
    targetAudience: nextAudience,
    active: nextActive,
  };

  writeObjectToRowPreservingHeaders_(sheet, headerInfo.headers, existingRowIndex, existingObj, sheetRecord);
  return responseRecord;
}

function setRecordActive_(ss, sheetName, rawId, rawActive, touchUpdatedAt) {
  var id = requireSafeIdentifier_(rawId, 'id', 120);
  var nextActive = parseStrictBoolean_(rawActive, 'active');

  var sheet = requireSheet_(ss, sheetName);
  var headerInfo = getSheetHeaders_(sheet);
  var idCol = headerInfo.indexByName.id;
  var activeCol = headerInfo.indexByName.active;
  if (idCol === undefined || activeCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', sheetName + ' sheet is missing required "id" or "active" header.');
  }

  var rowIndex = findRowIndexByColumnValueStrict_(sheet, idCol, id);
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
  var key = requireSafeIdentifier_(payload.key, 'key', 120);
  var value = payload.value === undefined || payload.value === null ? '' : payload.value;

  var rawString = '';
  var storedValue;
  if (typeof value === 'string') {
    if (value.length > MAX_SETTING_VALUE_LENGTH) {
      throw makeAppError_('VALIDATION_ERROR', 'Setting value exceeds maximum allowed length (' + MAX_SETTING_VALUE_LENGTH + ' chars).');
    }
    rawString = value;
    storedValue = sanitizeFormulaText_(rawString);
  } else if (typeof value === 'object') {
    rawString = JSON.stringify(value);
    if (rawString.length > MAX_SETTING_VALUE_LENGTH) {
      throw makeAppError_('VALIDATION_ERROR', 'Setting value exceeds maximum allowed length (' + MAX_SETTING_VALUE_LENGTH + ' chars).');
    }
    storedValue = sanitizeFormulaText_(rawString);
  } else if (typeof value === 'number') {
    if (!isFinite(value)) {
      throw makeAppError_('VALIDATION_ERROR', 'Setting numeric value must be finite.');
    }
    storedValue = value;
  } else if (typeof value === 'boolean') {
    storedValue = value;
  } else {
    throw makeAppError_('VALIDATION_ERROR', 'Unsupported setting value type.');
  }

  var sheet = requireSheet_(ss, SHEET_NAMES.SETTINGS);
  var headerInfo = getSheetHeaders_(sheet);
  var keyCol = headerInfo.indexByName.key;
  var valCol = headerInfo.indexByName.value;
  if (keyCol === undefined || valCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Settings sheet is missing required "key" or "value" header.');
  }

  var rowIndex = findRowIndexByColumnValueStrict_(sheet, keyCol, key);
  var existingObj = rowIndex ? rowArrayToObject_(sheet, rowIndex, headerInfo.headers) : {};
  var record = { key: key, value: storedValue };

  writeObjectToRowPreservingHeaders_(sheet, headerInfo.headers, rowIndex, existingObj, record);
  return { key: key, updated: true };
}

function adjustProductStock_(ss, payload) {
  var id = requireSafeIdentifier_(payload.productId !== undefined ? payload.productId : payload.id, 'productId', 120);
  var delta = requireNonZeroInteger_(payload.delta, 'delta', MAX_STOCK_DELTA);

  var sheet = requireSheet_(ss, SHEET_NAMES.PRODUCTS);
  var headerInfo = getSheetHeaders_(sheet);
  var idCol = headerInfo.indexByName.id;
  var stockCol = headerInfo.indexByName.stock;
  if (idCol === undefined || stockCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Products sheet is missing required "id" or "stock" header.');
  }

  var rowIndex = findRowIndexByColumnValueStrict_(sheet, idCol, id);
  if (!rowIndex) {
    throw makeAppError_('NOT_FOUND', 'Product not found.');
  }

  var rawCurrentStock = sheet.getRange(rowIndex, stockCol + 1).getValue();
  var currentStock = parseExistingStockOrThrow_(rawCurrentStock);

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
 * Google Drive Media Management (Additive Media Tab; Per-File Public View Only)
 * ========================================================================== */

/**
 * Manual setup helper: run once from Apps Script editor to trigger Google's
 * Drive permission prompt and confirm DRIVE_ROOT_FOLDER_ID is accessible.
 */
function checkDriveFolderAccess_() {
  var folder = openDriveRootFolder_();
  return {
    ok: true,
    folderName: folder.getName(),
    canRead: true,
  };
}

function openDriveRootFolder_() {
  var props = PropertiesService.getScriptProperties();
  var configured = String(props.getProperty('DRIVE_ROOT_FOLDER_ID') || '').trim();
  var folderId = configured || DEFAULT_DRIVE_ROOT_FOLDER_ID;
  if (!folderId) {
    throw makeAppError_('SERVER_MISCONFIGURED', 'DRIVE_ROOT_FOLDER_ID is not configured.');
  }
  try {
    return DriveApp.getFolderById(folderId);
  } catch (err) {
    throw makeAppError_('DRIVE_UNAVAILABLE', 'Configured Google Drive folder could not be accessed.');
  }
}

function getOrCreateMediaSubfolder_(rootFolder, folderName) {
  var iter = rootFolder.getFoldersByName(folderName);
  while (iter.hasNext()) {
    var existing = iter.next();
    if (!existing.isTrashed()) {
      return existing;
    }
  }
  // Subfolder inherits private permissions from root folder (never made public).
  return rootFolder.createFolder(folderName);
}

function ensureMediaSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.MEDIA);
  if (sheet) return sheet;
  sheet = ss.insertSheet(SHEET_NAMES.MEDIA);
  sheet.getRange(1, 1, 1, MEDIA_HEADERS.length).setValues([MEDIA_HEADERS]);
  return sheet;
}

function bytesToHex_(signedBytes) {
  var hex = '';
  for (var i = 0; i < signedBytes.length; i++) {
    var b = signedBytes[i] & 0xff;
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

function verifyImageMagicBytes_(signedBytes, mimeType) {
  if (!signedBytes || signedBytes.length < 12) return false;
  var b0 = signedBytes[0] & 0xff;
  var b1 = signedBytes[1] & 0xff;
  var b2 = signedBytes[2] & 0xff;
  var b3 = signedBytes[3] & 0xff;

  if (mimeType === 'image/jpeg') {
    return b0 === 0xff && b1 === 0xd8 && b2 === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      b0 === 0x89 && b1 === 0x50 && b2 === 0x4e && b3 === 0x47 &&
      (signedBytes[4] & 0xff) === 0x0d && (signedBytes[5] & 0xff) === 0x0a &&
      (signedBytes[6] & 0xff) === 0x1a && (signedBytes[7] & 0xff) === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46 && // RIFF
      (signedBytes[8] & 0xff) === 0x57 && (signedBytes[9] & 0xff) === 0x45 && // WE
      (signedBytes[10] & 0xff) === 0x42 && (signedBytes[11] & 0xff) === 0x50 // BP
    );
  }
  return false;
}

function buildPublicDriveThumbnailUrl_(fileId) {
  return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fileId) + '&sz=w1200';
}

function uploadMedia_(ss, payload) {
  var entityType = normalizeSection_(payload.entityType);
  if (!Object.prototype.hasOwnProperty.call(MEDIA_FOLDER_BY_ENTITY, entityType)) {
    throw makeAppError_('VALIDATION_ERROR', 'Unsupported entityType for media upload.');
  }
  var entityId = requireSafeIdentifier_(payload.entityId, 'entityId', 120);
  var mimeType = String(payload.mimeType || '').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(MEDIA_ALLOWED_MIME, mimeType)) {
    throw makeAppError_('VALIDATION_ERROR', 'Only JPEG, PNG, and WebP images are allowed.');
  }
  var ext = MEDIA_ALLOWED_MIME[mimeType];

  var dataBase64 = typeof payload.dataBase64 === 'string' ? payload.dataBase64.trim() : '';
  if (!dataBase64 || dataBase64.indexOf('data:') === 0) {
    throw makeAppError_('VALIDATION_ERROR', 'Raw base64 image data is required.');
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(dataBase64)) {
    throw makeAppError_('VALIDATION_ERROR', 'Image data is not valid base64.');
  }

  var sortOrder = 0;
  if (payload.sortOrder !== undefined && payload.sortOrder !== null && payload.sortOrder !== '') {
    sortOrder = requireNonNegativeInteger_(payload.sortOrder, 'sortOrder');
  }

  var bytes;
  try {
    bytes = Utilities.base64Decode(dataBase64);
  } catch (err) {
    throw makeAppError_('VALIDATION_ERROR', 'Failed to decode base64 image data.');
  }
  if (!bytes || bytes.length < 12) {
    throw makeAppError_('VALIDATION_ERROR', 'Image file is empty or invalid.');
  }
  if (bytes.length > MAX_MEDIA_BYTES) {
    throw makeAppError_('PAYLOAD_TOO_LARGE', 'Image file exceeds maximum allowed size (2 MB).');
  }
  if (!verifyImageMagicBytes_(bytes, mimeType)) {
    throw makeAppError_('VALIDATION_ERROR', 'Image file content does not match declared MIME type.');
  }

  var digestBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  var sha256 = bytesToHex_(digestBytes);

  var sheet = ensureMediaSheet_(ss);
  var headerInfo = getSheetHeaders_(sheet);
  if (headerInfo.indexByName.id === undefined || headerInfo.indexByName.driveFileId === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Media sheet is missing required headers.');
  }

  // Deduplicate identical active image uploads for the same entity (prevents duplicate Drive files).
  var existingRows = sheetToObjects(sheet);
  for (var i = 0; i < existingRows.length; i++) {
    var r = existingRows[i];
    if (!isActiveFlag_(r.active)) continue;
    if (
      normalizeSection_(r.entityType) === entityType &&
      String(r.entityId || '').trim() === entityId &&
      String(r.sha256 || '').trim() === sha256 &&
      String(r.driveFileId || '').trim() !== ''
    ) {
      var existingDriveId = String(r.driveFileId).trim();
      var stillAvailable = false;
      try {
        var existingFile = DriveApp.getFileById(existingDriveId);
        stillAvailable = !existingFile.isTrashed();
      } catch (ignore) {
        stillAvailable = false;
      }
      if (stillAvailable) {
        return {
          id: String(r.id || '').trim(),
          driveFileId: existingDriveId,
          imageUrl: String(r.imageUrl || buildPublicDriveThumbnailUrl_(existingDriveId)).trim(),
          entityType: entityType,
          entityId: entityId,
          fileName: String(r.fileName || '').trim(),
          mimeType: String(r.mimeType || mimeType).trim(),
          sizeBytes: Number(r.sizeBytes) || bytes.length,
          folderName: String(r.folderName || MEDIA_FOLDER_BY_ENTITY[entityType]).trim(),
          sortOrder: Number(r.sortOrder) || 0,
          active: true,
          deduplicated: true,
        };
      }
    }
  }

  var folderName = MEDIA_FOLDER_BY_ENTITY[entityType];
  var rootFolder = openDriveRootFolder_();
  var subfolder = getOrCreateMediaSubfolder_(rootFolder, folderName);

  var now = new Date();
  var nowIso = now.toISOString();
  var randSuffix = Math.random().toString(36).slice(2, 6);
  var safeEntityToken = entityId.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 40) || 'asset';
  var safeFileName = entityType + '_' + safeEntityToken + '_' + now.getTime() + '_' + randSuffix + '.' + ext;
  var mediaId = 'med-' + now.getTime() + '-' + randSuffix;

  var blob = Utilities.newBlob(bytes, mimeType, safeFileName);
  var createdFile;
  try {
    createdFile = subfolder.createFile(blob);
    // Grant public VIEW access ONLY to this individual image file (never to folders).
    createdFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (err) {
    throw makeAppError_('DRIVE_UPLOAD_FAILED', 'Failed to save image to Google Drive.');
  }

  var driveFileId = createdFile.getId();
  var imageUrl = buildPublicDriveThumbnailUrl_(driveFileId);
  var record = {
    id: mediaId,
    driveFileId: driveFileId,
    imageUrl: imageUrl,
    entityType: entityType,
    entityId: entityId,
    fileName: sanitizeFormulaText_(safeFileName),
    mimeType: mimeType,
    sizeBytes: bytes.length,
    folderId: subfolder.getId(),
    folderName: folderName,
    sortOrder: sortOrder,
    sha256: sha256,
    active: true,
    createdAt: nowIso,
  };

  try {
    writeObjectToRowPreservingHeaders_(sheet, headerInfo.headers, null, {}, record);
  } catch (sheetErr) {
    // Do NOT permanently delete Drive files automatically; flag description for admin review.
    try {
      createdFile.setDescription('ORPHAN_MEDIA_RECORD_FAILED:' + mediaId);
    } catch (ignore) {
      // No-op
    }
    throw sheetErr;
  }

  return {
    id: mediaId,
    driveFileId: driveFileId,
    imageUrl: imageUrl,
    entityType: entityType,
    entityId: entityId,
    fileName: safeFileName,
    mimeType: mimeType,
    sizeBytes: bytes.length,
    folderName: folderName,
    sortOrder: sortOrder,
    active: true,
    deduplicated: false,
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

/**
 * Finds a unique row by ID/key and throws CONFLICT if duplicates exist.
 */
function findRowIndexByColumnValueStrict_(sheet, colIndexZeroBased, targetValue) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  var values = sheet.getRange(2, colIndexZeroBased + 1, lastRow - 1, 1).getValues();
  var target = String(targetValue).trim();
  var matchedRow = null;
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0] === null || values[i][0] === undefined ? '' : values[i][0]).trim() === target) {
      if (matchedRow !== null) {
        throw makeAppError_(
          'CONFLICT',
          'Duplicate identifier detected in "' + sheet.getName() + '". Resolve duplicate rows before writing.'
        );
      }
      matchedRow = i + 2;
    }
  }
  return matchedRow;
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
    // Log internally only; do not tell external callers whether the secret is configured.
    console.error('[POST] SERVER_MISCONFIGURED');
    return {
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Unauthorized request.',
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
  var result = parseJsonBodyWithLimit_(e, MAX_POST_BODY_BYTES);
  return result ? result.data : null;
}

function parseJsonBodyWithLimit_(e, maxBytes) {
  if (!e || !e.postData || typeof e.postData.contents !== 'string') return null;
  var raw = e.postData.contents.trim();
  if (!raw) return null;
  if (raw.length > maxBytes) {
    throw makeAppError_('PAYLOAD_TOO_LARGE', 'Request body exceeds maximum allowed size.');
  }
  try {
    var parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return { data: parsed, rawLength: raw.length };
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

/**
 * Strict boolean parser for write operations.
 * Rejects unrecognized values instead of silently coercing them to false.
 */
function parseStrictBoolean_(value, fieldName) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  if (typeof value === 'string') {
    var s = value.trim().toLowerCase();
    if (s === 'true' || s === '1' || s === 'yes' || s === 'نعم') return true;
    if (s === 'false' || s === '0' || s === 'no' || s === 'لا') return false;
  }
  throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a valid boolean.');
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
  if (val === null || val === undefined || typeof val === 'boolean' || typeof val === 'object') {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a non-empty string.');
  }
  var s = String(val).trim();
  if (!s) throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" is required.');
  if (s.length > maxLen) throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" is too long.');
  return s;
}

/**
 * Validates identifiers/keys (IDs, setting keys) to prevent formula injection,
 * control characters, whitespace, and unsafe symbols while staying compatible
 * with app-generated IDs (e.g., prod-101, cat-1, promo-bundle-skin).
 */
function requireSafeIdentifier_(val, fieldName, maxLen) {
  var s = requireNonEmptyString_(val, fieldName, maxLen);
  if (/^[=+\-@\t\r\n]/.test(s) || !SAFE_IDENTIFIER_PATTERN_.test(s)) {
    throw makeAppError_(
      'VALIDATION_ERROR',
      'Field "' + fieldName + '" contains invalid characters.'
    );
  }
  return s;
}

function toStringOrDefault_(val, fallback, maxLen) {
  if (val === undefined || val === null) return String(fallback || '');
  var s = String(val).trim();
  return s.slice(0, maxLen);
}

function parseStrictFiniteNumber_(val, fieldName) {
  if (val === null || val === undefined || typeof val === 'boolean' || typeof val === 'object') {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a valid number.');
  }
  if (typeof val === 'string' && val.trim() === '') {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a valid number.');
  }
  var num = Number(val);
  if (!isFinite(num)) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a valid finite number.');
  }
  return num;
}

function requireNonNegativeNumber_(val, fieldName) {
  var num = parseStrictFiniteNumber_(val, fieldName);
  if (num < 0) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a non-negative number.');
  }
  return Number(num.toFixed(4));
}

function requireNonNegativeInteger_(val, fieldName) {
  var num = parseStrictFiniteNumber_(val, fieldName);
  if (Math.floor(num) !== num || num < 0) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a non-negative integer.');
  }
  return num;
}

function requirePercentNumber_(val, fieldName) {
  var num = parseStrictFiniteNumber_(val, fieldName);
  if (num < 0 || num > 100) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be between 0 and 100.');
  }
  return Number(num.toFixed(2));
}

function sanitizeDateOrEmpty_(val, fieldName) {
  if (val === undefined || val === null) return '';
  if (typeof val !== 'string') {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a date string (YYYY-MM-DD).');
  }
  var s = val.trim();
  if (!s) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must use YYYY-MM-DD format.');
  }
  var parsed = new Date(s + 'T00:00:00Z');
  if (isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== s) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" is not a valid calendar date.');
  }
  return s;
}

function normalizeSafeIdList_(val, fieldName) {
  if (val === undefined || val === null) return [];
  var rawList = [];
  if (Array.isArray(val)) {
    rawList = val;
  } else if (typeof val === 'string') {
    var trimmed = val.trim();
    if (!trimmed) return [];
    rawList = trimmed.split(',');
  } else {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be an array or comma-separated list of IDs.');
  }
  if (rawList.length > 200) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" contains too many items.');
  }
  var seen = {};
  var result = [];
  for (var i = 0; i < rawList.length; i++) {
    var item = rawList[i];
    if (item === null || item === undefined) continue;
    var s = String(item).trim();
    if (!s) continue;
    var safeId = requireSafeIdentifier_(s, fieldName, 120);
    if (!Object.prototype.hasOwnProperty.call(seen, safeId)) {
      seen[safeId] = true;
      result.push(safeId);
    }
  }
  return result;
}

function requireNonZeroInteger_(val, fieldName, maxAbs) {
  var num = parseStrictFiniteNumber_(val, fieldName);
  if (Math.floor(num) !== num || num === 0) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" must be a non-zero integer.');
  }
  if (maxAbs && Math.abs(num) > maxAbs) {
    throw makeAppError_('VALIDATION_ERROR', 'Field "' + fieldName + '" exceeds safe adjustment limit.');
  }
  return num;
}

function parseExistingStockOrThrow_(rawVal) {
  if (rawVal === null || rawVal === undefined || typeof rawVal === 'boolean' || typeof rawVal === 'object') {
    throw makeAppError_('DATA_CORRUPTION', 'Existing stock value is missing or invalid.');
  }
  if (typeof rawVal === 'string' && rawVal.trim() === '') {
    throw makeAppError_('DATA_CORRUPTION', 'Existing stock value is empty.');
  }
  var num = Number(rawVal);
  if (!isFinite(num) || Math.floor(num) !== num || num < 0) {
    throw makeAppError_('DATA_CORRUPTION', 'Existing stock value is corrupted and must be repaired in the sheet.');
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
  if (val === null || val === undefined) return '';
  if (typeof val !== 'string') {
    throw makeAppError_('VALIDATION_ERROR', 'imageUrl must be a string.');
  }
  var s = val.trim();
  if (!s) return '';
  if (s.length > 2000) throw makeAppError_('VALIDATION_ERROR', 'imageUrl is too long.');
  // Explicitly reject protocol-relative URLs (//host/...).
  if (s.indexOf('//') === 0) {
    throw makeAppError_('VALIDATION_ERROR', 'Protocol-relative image URLs are not allowed.');
  }
  if (s.indexOf('https://') === 0 || (s.charAt(0) === '/' && s.charAt(1) !== '/')) {
    return s;
  }
  throw makeAppError_('VALIDATION_ERROR', 'imageUrl must be an HTTPS URL or single-slash local path.');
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
