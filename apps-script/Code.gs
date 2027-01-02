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
  CONVERSATIONS_STORE: 'ConversationsStore',
  MESSAGES_STORE: 'MessagesStore',
  CUSTOMERS_STORE: 'CustomersStore',
  ORDER_META_STORE: 'OrderMetaStore',
  GIFT_POINTS_STORE: 'GiftPointsStore',
  SUBCATEGORIES: 'Subcategories',
  BRANDS: 'Brands',
  PRODUCT_RELATIONS: 'ProductRelations',
  PRODUCT_BATCHES: 'ProductBatches',
};

/**
 * Additive headers for persistent Customer–Pharmacist Chat.
 * Created safely on first chat write; never alters existing sheets or headers.
 */
var CONVERSATIONS_STORE_HEADERS = [
  'conversationId',
  'customerName',
  'customerPhone',
  'accessTokenHash',
  'status',
  'createdAt',
  'updatedAt',
  'lastMessageAt',
  'lastMessagePreview',
  'unreadForAdmin',
  'unreadForCustomer',
];

var MESSAGES_STORE_HEADERS = [
  'messageId',
  'conversationId',
  'senderType',
  'messageText',
  'createdAt',
  'readAt',
  'messageStatus',
];

var CUSTOMERS_STORE_HEADERS = [
  'customerId',
  'username',
  'credentialHash',
  'status',
  'conversationIdsJson',
  'createdAt',
  'updatedAt',
  'lastSeenAt',
];

/**
 * Additive metadata sheet for WhatsApp & account-linked orders.
 * Existing Orders (8 cols) and OrderItems (7 cols) headers remain untouched.
 */
var ORDER_META_STORE_HEADERS = [
  'orderId',
  'customerId',
  'idempotencyKey',
  'source',
  'whatsappMessage',
  'workflowStatus',
  'hasHiddenPriceItems',
  'updatedAt',
  'createdAt',
];

/**
 * Additive auditable ledger for Gift Points ("نقاط الهدايا").
 * Points are ONLY recorded after delivery confirmation and explicit customer decision.
 */
var GIFT_POINTS_STORE_HEADERS = [
  'entryId',
  'customerId',
  'orderId',
  'sourceType',
  'sourceId',
  'sourceName',
  'points',
  'approvalStatus',
  'notes',
  'decidedBy',
  'decidedAt',
  'createdAt',
];

/**
 * Additive catalog management sheets. Created lazily on first authenticated
 * write; existing sheet names and row-1 headers remain strictly untouched.
 */
var SUBCATEGORIES_HEADERS = [
  'id',
  'name',
  'description',
  'categoryId',
  'imageUrl',
  'sortOrder',
  'active',
  'createdAt',
  'updatedAt',
];

var BRANDS_HEADERS = [
  'id',
  'name',
  'description',
  'logoUrl',
  'coverImageUrl',
  'active',
  'sortOrder',
  'createdAt',
  'updatedAt',
];

var PRODUCT_RELATIONS_HEADERS = [
  'id',
  'productId',
  'relatedProductId',
  'relationType',
  'sortOrder',
  'active',
  'createdAt',
];

var PRODUCT_BATCHES_HEADERS = [
  'id',
  'productId',
  'batchNumber',
  'quantity',
  'expiryDate',
  'purchaseDate',
  'supplier',
  'costPrice',
  'createdAt',
  'updatedAt',
];

var VALID_RELATION_TYPES_ = {
  similar: true,
  alternative: true,
  complementary: true,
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
  topNavItems: true,
  brands: true,
  promotionsConfig: true,
  promoCarouselItems: true,
  storefrontConfig: true,
  storefrontPublished: true,
  giftPointsConfig: true,
  categoryMeta: true,
  productMeta: true,
  offerMeta: true,
  promoStripItems: true,
  promoStripSettings: true,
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
var ORDER_LOCK_TIMEOUT_MS = 8000; // Must stay strictly below Worker POST /api/orders timeout (25000ms)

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
    if (
      section === 'orders' ||
      section === 'orderitems' ||
      section === 'inventory' ||
      section === 'system' ||
      section === 'productbatches' ||
      section === 'batches'
    ) {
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

    if (section === 'subcategories') {
      var publicSubcats = readPublicSubcategories_(ss);
      return jsonResponse({
        ok: true,
        section: 'subcategories',
        count: publicSubcats.length,
        data: publicSubcats,
      });
    }

    if (section === 'brands') {
      var publicBrands = readPublicBrands_(ss);
      return jsonResponse({
        ok: true,
        section: 'brands',
        count: publicBrands.length,
        data: publicBrands,
      });
    }

    if (section === 'productrelations') {
      var filterProdId = params.productId ? String(params.productId).trim() : '';
      var publicRels = readPublicProductRelations_(ss, filterProdId);
      return jsonResponse({
        ok: true,
        section: 'productrelations',
        count: publicRels.length,
        data: publicRels,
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
          subcategories: readPublicSubcategories_(ss),
          brands: readPublicBrands_(ss),
          productRelations: readPublicProductRelations_(ss, ''),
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

    // --- Orders & OrderItems (admin list; public order creation via validated Worker POST; status update deferred to Phase 2) ---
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
      if (op === 'create') {
        return withWriteLock_(function () {
          var createdOrder = createOrder_(ss, payload);
          return jsonResponse({ ok: true, section: 'orders', op: 'create', data: createdOrder });
        }, ORDER_LOCK_TIMEOUT_MS);
      }
      if (op === 'createWhatsAppOrder') {
        return withWriteLock_(function () {
          var waOrder = createWhatsAppOrder_(ss, payload);
          return jsonResponse({ ok: true, section: 'orders', op: 'createWhatsAppOrder', data: waOrder });
        }, ORDER_LOCK_TIMEOUT_MS);
      }
      if (op === 'listCustomerOrders') {
        var custOrders = listCustomerOrders_(ss, payload);
        return jsonResponse({ ok: true, section: 'orders', op: 'listCustomerOrders', data: custOrders });
      }
      if (op === 'listAdminOrdersEnriched') {
        var enrichedOrders = listAdminOrdersEnriched_(ss, payload);
        return jsonResponse({ ok: true, section: 'orders', op: 'listAdminOrdersEnriched', data: enrichedOrders });
      }
      if (op === 'updateStatus') {
        return withWriteLock_(function () {
          var updatedOrd = updateOrderWorkflowStatus_(ss, payload);
          return jsonResponse({ ok: true, section: 'orders', op: 'updateStatus', data: updatedOrd });
        }, ORDER_LOCK_TIMEOUT_MS);
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for orders.');
    }

    // --- Gift Points auditable ledger ("نقاط الهدايا") ---
    if (section === 'giftpoints') {
      if (op === 'listCustomer') {
        var custGp = listCustomerGiftPoints_(ss, payload);
        return jsonResponse({ ok: true, section: 'giftpoints', op: 'listCustomer', data: custGp });
      }
      if (op === 'adminList') {
        var allGp = adminListGiftPoints_(ss, payload);
        return jsonResponse({ ok: true, section: 'giftpoints', op: 'adminList', data: allGp });
      }
      if (op === 'adminDecide') {
        return withWriteLock_(function () {
          var decidedGp = adminDecideGiftPoints_(ss, payload);
          return jsonResponse({ ok: true, section: 'giftpoints', op: 'adminDecide', data: decidedGp });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for giftpoints.');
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

    // --- Hierarchical Subcategories ---
    if (section === 'subcategories') {
      if (op === 'list') {
        var subcatRows = readAllAdditiveSheetRows_(ss, SHEET_NAMES.SUBCATEGORIES);
        return jsonResponse({ ok: true, section: 'subcategories', op: 'list', count: subcatRows.length, data: subcatRows });
      }
      if (op === 'create') {
        return withWriteLock_(function () {
          var createdSub = createSubcategory_(ss, payload);
          return jsonResponse({ ok: true, section: 'subcategories', op: 'create', data: createdSub });
        });
      }
      if (op === 'update') {
        return withWriteLock_(function () {
          var updatedSub = updateSubcategory_(ss, payload);
          return jsonResponse({ ok: true, section: 'subcategories', op: 'update', data: updatedSub });
        });
      }
      if (op === 'setActive') {
        return withWriteLock_(function () {
          var toggledSub = setRecordActive_(ss, SHEET_NAMES.SUBCATEGORIES, payload.id, payload.active, true);
          return jsonResponse({ ok: true, section: 'subcategories', op: 'setActive', data: toggledSub });
        });
      }
      if (op === 'archive') {
        return withWriteLock_(function () {
          var archivedSub = setRecordActive_(ss, SHEET_NAMES.SUBCATEGORIES, payload.id, false, true);
          return jsonResponse({ ok: true, section: 'subcategories', op: 'archive', data: archivedSub });
        });
      }
      if (op === 'reorder') {
        return withWriteLock_(function () {
          var reorderedSub = reorderAdditiveRecords_(ss, SHEET_NAMES.SUBCATEGORIES, SUBCATEGORIES_HEADERS, payload.items);
          return jsonResponse({ ok: true, section: 'subcategories', op: 'reorder', data: reorderedSub });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for subcategories.');
    }

    // --- Brands ---
    if (section === 'brands') {
      if (op === 'list') {
        var brandRows = readAllAdditiveSheetRows_(ss, SHEET_NAMES.BRANDS);
        return jsonResponse({ ok: true, section: 'brands', op: 'list', count: brandRows.length, data: brandRows });
      }
      if (op === 'create') {
        return withWriteLock_(function () {
          var createdBrand = createBrand_(ss, payload);
          return jsonResponse({ ok: true, section: 'brands', op: 'create', data: createdBrand });
        });
      }
      if (op === 'update') {
        return withWriteLock_(function () {
          var updatedBrand = updateBrand_(ss, payload);
          return jsonResponse({ ok: true, section: 'brands', op: 'update', data: updatedBrand });
        });
      }
      if (op === 'setActive') {
        return withWriteLock_(function () {
          var toggledBrand = setRecordActive_(ss, SHEET_NAMES.BRANDS, payload.id, payload.active, true);
          return jsonResponse({ ok: true, section: 'brands', op: 'setActive', data: toggledBrand });
        });
      }
      if (op === 'archive') {
        return withWriteLock_(function () {
          var archivedBrand = setRecordActive_(ss, SHEET_NAMES.BRANDS, payload.id, false, true);
          return jsonResponse({ ok: true, section: 'brands', op: 'archive', data: archivedBrand });
        });
      }
      if (op === 'reorder') {
        return withWriteLock_(function () {
          var reorderedBrand = reorderAdditiveRecords_(ss, SHEET_NAMES.BRANDS, BRANDS_HEADERS, payload.items);
          return jsonResponse({ ok: true, section: 'brands', op: 'reorder', data: reorderedBrand });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for brands.');
    }

    // --- Product Relations (similar / alternative / complementary) ---
    if (section === 'productrelations') {
      if (op === 'list') {
        var relRows = readAllAdditiveSheetRows_(ss, SHEET_NAMES.PRODUCT_RELATIONS);
        var relProdFilter = payload && payload.productId ? String(payload.productId).trim() : '';
        if (relProdFilter) {
          relRows = relRows.filter(function (r) { return String(r.productId || '').trim() === relProdFilter; });
        }
        return jsonResponse({ ok: true, section: 'productrelations', op: 'list', count: relRows.length, data: relRows });
      }
      if (op === 'create') {
        return withWriteLock_(function () {
          var createdRel = createProductRelation_(ss, payload);
          return jsonResponse({ ok: true, section: 'productrelations', op: 'create', data: createdRel });
        });
      }
      if (op === 'update') {
        return withWriteLock_(function () {
          var updatedRel = updateProductRelation_(ss, payload);
          return jsonResponse({ ok: true, section: 'productrelations', op: 'update', data: updatedRel });
        });
      }
      if (op === 'delete') {
        return withWriteLock_(function () {
          var removedRel = deactivateProductRelation_(ss, payload.id);
          return jsonResponse({ ok: true, section: 'productrelations', op: 'delete', data: removedRel });
        });
      }
      if (op === 'reorder') {
        return withWriteLock_(function () {
          var reorderedRel = reorderAdditiveRecords_(ss, SHEET_NAMES.PRODUCT_RELATIONS, PRODUCT_RELATIONS_HEADERS, payload.items);
          return jsonResponse({ ok: true, section: 'productrelations', op: 'reorder', data: reorderedRel });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for productrelations.');
    }

    // --- Product Batches & Expiry (Admin-only, never exposed on GET) ---
    if (section === 'productbatches') {
      if (op === 'list') {
        var batchRows = readAllAdditiveSheetRows_(ss, SHEET_NAMES.PRODUCT_BATCHES);
        var batchProdFilter = payload && payload.productId ? String(payload.productId).trim() : '';
        if (batchProdFilter) {
          batchRows = batchRows.filter(function (r) { return String(r.productId || '').trim() === batchProdFilter; });
        }
        return jsonResponse({ ok: true, section: 'productbatches', op: 'list', count: batchRows.length, data: batchRows });
      }
      if (op === 'create') {
        return withWriteLock_(function () {
          var createdBatch = createProductBatch_(ss, payload);
          return jsonResponse({ ok: true, section: 'productbatches', op: 'create', data: createdBatch });
        });
      }
      if (op === 'update') {
        return withWriteLock_(function () {
          var updatedBatch = updateProductBatch_(ss, payload);
          return jsonResponse({ ok: true, section: 'productbatches', op: 'update', data: updatedBatch });
        });
      }
      if (op === 'syncProductStock') {
        return withWriteLock_(function () {
          var syncedStock = syncProductStockFromBatches_(ss, payload);
          return jsonResponse({ ok: true, section: 'productbatches', op: 'syncProductStock', data: syncedStock });
        });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for productbatches.');
    }

    // --- Persistent Customer–Pharmacist Chat (ConversationsStore & MessagesStore) ---
    if (section === 'chat') {
      if (op === 'createConversation') {
        return withWriteLock_(function () {
          var createdConv = createChatConversation_(ss, payload);
          return jsonResponse({ ok: true, section: 'chat', op: 'createConversation', data: createdConv });
        });
      }
      if (op === 'listCustomerConversations') {
        var foundConvs = listCustomerChatConversations_(ss, payload);
        return jsonResponse({
          ok: true,
          section: 'chat',
          op: 'listCustomerConversations',
          count: foundConvs.length,
          data: foundConvs,
        });
      }
      if (op === 'verifyCustomerConversation') {
        var verifiedConv = verifyCustomerChatConversation_(ss, payload);
        return jsonResponse({ ok: true, section: 'chat', op: 'verifyCustomerConversation', data: verifiedConv });
      }
      if (op === 'sendCustomerMessage') {
        return withWriteLock_(function () {
          var sentCustMsg = sendChatMessage_(ss, payload, 'customer');
          return jsonResponse({ ok: true, section: 'chat', op: 'sendCustomerMessage', data: sentCustMsg });
        });
      }
      if (op === 'getCustomerMessages') {
        var custMsgs = getChatMessages_(ss, payload, 'customer');
        return jsonResponse({ ok: true, section: 'chat', op: 'getCustomerMessages', data: custMsgs });
      }
      if (op === 'markCustomerRead') {
        return withWriteLock_(function () {
          var custRead = markChatRead_(ss, payload, 'customer');
          return jsonResponse({ ok: true, section: 'chat', op: 'markCustomerRead', data: custRead });
        });
      }
      if (op === 'adminListConversations') {
        var inbox = adminListChatConversations_(ss, payload);
        return jsonResponse({ ok: true, section: 'chat', op: 'adminListConversations', data: inbox });
      }
      if (op === 'adminGetMessages') {
        var adminMsgs = getChatMessages_(ss, payload, 'pharmacist');
        return jsonResponse({ ok: true, section: 'chat', op: 'adminGetMessages', data: adminMsgs });
      }
      if (op === 'adminSendReply') {
        return withWriteLock_(function () {
          var replyResult = sendChatMessage_(ss, payload, 'pharmacist');
          return jsonResponse({ ok: true, section: 'chat', op: 'adminSendReply', data: replyResult });
        });
      }
      if (op === 'adminMarkRead') {
        return withWriteLock_(function () {
          var adminRead = markChatRead_(ss, payload, 'pharmacist');
          return jsonResponse({ ok: true, section: 'chat', op: 'adminMarkRead', data: adminRead });
        });
      }
      if (op === 'adminSetStatus') {
        return withWriteLock_(function () {
          var updatedConv = adminSetChatStatus_(ss, payload);
          return jsonResponse({ ok: true, section: 'chat', op: 'adminSetStatus', data: updatedConv });
        });
      }
      if (op === 'createCustomerAccount') {
        return withWriteLock_(function () {
          var createdAcc = createCustomerAccount_(ss, payload);
          return jsonResponse({ ok: true, section: 'chat', op: 'createCustomerAccount', data: createdAcc });
        });
      }
      if (op === 'getCustomerAccount') {
        var accData = getCustomerAccount_(ss, payload);
        return jsonResponse({ ok: true, section: 'chat', op: 'getCustomerAccount', data: accData });
      }
      if (op === 'updateCustomerUsername') {
        return withWriteLock_(function () {
          var updatedAcc = updateCustomerUsername_(ss, payload);
          return jsonResponse({ ok: true, section: 'chat', op: 'updateCustomerUsername', data: updatedAcc });
        });
      }
      if (op === 'verifyCustomerAccount') {
        var verifiedAcc = verifyCustomerAccount_(ss, payload);
        return jsonResponse({ ok: true, section: 'chat', op: 'verifyCustomerAccount', data: verifiedAcc });
      }
      if (op === 'linkLegacyConversation') {
        return withWriteLock_(function () {
          var linkedResult = linkLegacyConversation_(ss, payload);
          return jsonResponse({ ok: true, section: 'chat', op: 'linkLegacyConversation', data: linkedResult });
        });
      }
      if (op === 'adminListCustomers') {
        var customersList = adminListCustomers_(ss, payload);
        return jsonResponse({ ok: true, section: 'chat', op: 'adminListCustomers', data: customersList });
      }
      if (op === 'adminGetCustomerProfile') {
        var profileData = adminGetCustomerProfile_(ss, payload);
        return jsonResponse({ ok: true, section: 'chat', op: 'adminGetCustomerProfile', data: profileData });
      }
      return errorResponse('UNSUPPORTED_OP', 'Unsupported operation for chat.');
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

function parseOrderPromotionsConfig_(rawValue) {
  if (rawValue === null || rawValue === undefined) return [];
  var parsed = rawValue;
  if (typeof rawValue === 'string') {
    var trimmed = rawValue.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch (ignore) {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  var allowedTypes = {
    product_discount: true,
    category_discount: true,
    brand_discount: true,
    group_discount: true,
    buy_x_get_y_free: true,
    buy_x_get_discount: true,
    multi_unit: true,
    bundle: true,
    min_order_discount: true,
    free_delivery: true,
  };
  var out = [];
  for (var i = 0; i < parsed.length && out.length < 100; i++) {
    var p = parsed[i];
    if (!p || typeof p !== 'object' || Array.isArray(p)) continue;
    var type = String(p.type || '').trim();
    if (!Object.prototype.hasOwnProperty.call(allowedTypes, type)) continue;
    var discountType = String(p.discountType || 'percent').trim() === 'fixed' ? 'fixed' : 'percent';
    var discountValue = Number(p.discountValue);
    if (!isFinite(discountValue) || discountValue < 0) discountValue = 0;
    if (discountType === 'percent' && discountValue > 100) discountValue = 100;
    var maxDiscount = p.maxDiscount !== undefined && p.maxDiscount !== null && Number(p.maxDiscount) > 0
      ? Number(p.maxDiscount)
      : undefined;
    var minOrderValue = p.minOrderValue !== undefined && p.minOrderValue !== null && Number(p.minOrderValue) > 0
      ? Number(p.minOrderValue)
      : undefined;
    var minQty = p.minQty !== undefined && p.minQty !== null && Number(p.minQty) > 0
      ? Math.floor(Number(p.minQty))
      : undefined;
    var freeQty = p.freeQty !== undefined && p.freeQty !== null && Number(p.freeQty) > 0
      ? Math.floor(Number(p.freeQty))
      : undefined;
    var bundlePrice = p.bundlePrice !== undefined && p.bundlePrice !== null && Number(p.bundlePrice) > 0
      ? Number(p.bundlePrice)
      : undefined;
    out.push({
      id: String(p.id || ('promo-' + i)).trim(),
      nameAr: String(p.nameAr || p.titleAr || p.name || '').trim(),
      type: type,
      discountType: discountType,
      discountValue: discountValue,
      maxDiscount: maxDiscount,
      minOrderValue: minOrderValue,
      minQty: minQty,
      freeQty: freeQty,
      bundlePrice: bundlePrice,
      priority: isFinite(Number(p.priority)) ? Number(p.priority) : 0,
      active: isActiveFlag_(p.active !== undefined ? p.active : true),
      startDate: p.startDate ? String(p.startDate).trim() : '',
      endDate: p.endDate ? String(p.endDate).trim() : '',
      productIds: Array.isArray(p.productIds) ? p.productIds.map(function (x) { return String(x || '').trim(); }).filter(Boolean) : [],
      categoryIds: Array.isArray(p.categoryIds) ? p.categoryIds.map(function (x) { return String(x || '').trim(); }).filter(Boolean) : [],
      brandIds: Array.isArray(p.brandIds) ? p.brandIds.map(function (x) { return String(x || '').trim(); }).filter(Boolean) : [],
    });
  }
  return out;
}

function readOrderPricingSettings_(ss) {
  var defaults = {
    deliveryFee: 0,
    freeDeliveryThreshold: 100, // Matches promotionsEngine.ts default when unset or 0
    minOrderDiscountThreshold: 0,
    minOrderDiscountPercent: 0,
    promotions: [],
  };
  var sheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);
  if (!sheet) return defaults;
  var rows = sheetToObjects(sheet);
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i].key || '').trim();
    if (k === 'promotionsConfig') {
      defaults.promotions = parseOrderPromotionsConfig_(rows[i].value);
      continue;
    }
    if (
      k !== 'deliveryFee' &&
      k !== 'freeDeliveryThreshold' &&
      k !== 'minOrderDiscountThreshold' &&
      k !== 'minOrderDiscountPercent'
    ) {
      continue;
    }
    var n = Number(rows[i].value);
    if (!isFinite(n) || n < 0) continue;
    if (k === 'minOrderDiscountPercent') {
      defaults[k] = Math.min(100, Number(n.toFixed(2)));
    } else if (k === 'freeDeliveryThreshold') {
      defaults[k] = n > 0 ? Number(n.toFixed(2)) : 100;
    } else {
      defaults[k] = Number(n.toFixed(2));
    }
  }
  return defaults;
}

function offersToOrderPromotions_(offerRows) {
  var out = [];
  if (!Array.isArray(offerRows)) return out;
  for (var i = 0; i < offerRows.length; i++) {
    var row = offerRows[i];
    if (!row || !isActiveFlag_(row.active)) continue;
    var pct = Number(row.discountPercent);
    if (!isFinite(pct) || pct <= 0) continue;
    if (pct > 100) pct = 100;
    var rawProdIds = row.productIds;
    var productIds = [];
    if (Array.isArray(rawProdIds)) {
      productIds = rawProdIds.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
    } else if (rawProdIds !== undefined && rawProdIds !== null && String(rawProdIds).trim()) {
      productIds = String(rawProdIds).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    }
    var catId = String(row.categoryId || '').trim();
    var categoryIds = catId ? [catId] : [];
    if (productIds.length === 0 && categoryIds.length === 0) continue;
    out.push({
      id: 'offer-' + String(row.id || i).trim(),
      nameAr: String(row.titleAr || row.title || 'عرض خاص').trim(),
      type: productIds.length > 0 ? 'group_discount' : 'category_discount',
      discountType: 'percent',
      discountValue: pct,
      priority: -1,
      active: true,
      startDate: row.startDate ? String(row.startDate).trim() : '',
      endDate: row.endDate ? String(row.endDate).trim() : '',
      productIds: productIds,
      categoryIds: categoryIds,
      brandIds: [],
    });
  }
  return out;
}

function isOrderPromoActive_(promo, now) {
  if (!promo || !promo.active) return false;
  var today = new Date(now ? now.getTime() : Date.now());
  today.setHours(0, 0, 0, 0);
  if (promo.startDate) {
    var start = new Date(promo.startDate);
    if (!isNaN(start.getTime())) {
      start.setHours(0, 0, 0, 0);
      if (today < start) return false;
    }
  }
  if (promo.endDate) {
    var end = new Date(promo.endDate);
    if (!isNaN(end.getTime())) {
      end.setHours(23, 59, 59, 999);
      if (today > end) return false;
    }
  }
  return true;
}

function orderProductMatchesPromo_(product, promo) {
  var pIds = promo.productIds || [];
  var cIds = promo.categoryIds || [];
  var bIds = promo.brandIds || [];
  var hasProductMatch = pIds.indexOf(product.id) !== -1;
  var prodCategory = String(product.categoryId || product.category || '').trim();
  var extraCats = Array.isArray(product.extraCategoryIds) ? product.extraCategoryIds : [];
  var hasCatMatch = false;
  for (var ci = 0; ci < cIds.length; ci++) {
    if (cIds[ci] === prodCategory || extraCats.indexOf(cIds[ci]) !== -1) {
      hasCatMatch = true;
      break;
    }
  }
  var prodBrand = String(product.brand || '').trim().toLowerCase();
  var prodBrandId = String(product.brandId || '').trim();
  var hasBrandMatch = false;
  for (var bi = 0; bi < bIds.length; bi++) {
    var bid = String(bIds[bi] || '');
    if ((prodBrandId && bid === prodBrandId) || (prodBrand && bid.toLowerCase() === prodBrand)) {
      hasBrandMatch = true;
      break;
    }
  }
  switch (promo.type) {
    case 'product_discount':
    case 'group_discount':
    case 'bundle':
    case 'buy_x_get_y_free':
    case 'buy_x_get_discount':
    case 'multi_unit':
      return Boolean(hasProductMatch || hasCatMatch || hasBrandMatch);
    case 'category_discount':
      return Boolean(hasCatMatch);
    case 'brand_discount':
      return Boolean(hasBrandMatch);
    default:
      return false;
  }
}

/**
 * Mirrors src/utils/promotionsEngine.ts calculateSmartCart() for all
 * server-verifiable promotion types (unit discounts, BOGO, multi-unit,
 * bundles, minimum-order discount, and free-delivery threshold).
 * Customer-specific local-only discounts (repeat_purchase, loyalty_offer,
 * loyalty point redemption) are intentionally NOT trusted from the browser.
 */
function calculateOrderPricingServer_(input) {
  var items = input.items || [];
  var promotions = input.promotions || [];
  var pricing = input.pricing || {
    deliveryFee: 0,
    freeDeliveryThreshold: 100,
    minOrderDiscountThreshold: 0,
    minOrderDiscountPercent: 0,
  };
  var deliveryMethod = input.deliveryMethod === 'pickup' ? 'pickup' : 'delivery';
  var now = input.now || new Date();

  var activePromos = promotions
    .filter(function (p) { return isOrderPromoActive_(p, now); })
    .sort(function (a, b) { return (Number(b.priority) || 0) - (Number(a.priority) || 0); });

  var appliedPromotions = [];
  var resolvedLines = [];
  var originalSubtotal = 0;
  var itemsSubtotal = 0;

  for (var i = 0; i < items.length; i++) {
    var entry = items[i];
    var product = entry.product;
    var qty = entry.quantity;
    var originalPrice = Number(product.price);
    var bestFinal = originalPrice;
    var appliedPromo = null;

    for (var up = 0; up < activePromos.length; up++) {
      var uPromo = activePromos[up];
      if (
        uPromo.type !== 'product_discount' &&
        uPromo.type !== 'category_discount' &&
        uPromo.type !== 'brand_discount' &&
        uPromo.type !== 'group_discount'
      ) {
        continue;
      }
      if (!orderProductMatchesPromo_(product, uPromo)) continue;
      var rawDisc = uPromo.discountType === 'percent'
        ? (originalPrice * uPromo.discountValue) / 100
        : uPromo.discountValue;
      var cappedDisc = uPromo.maxDiscount ? Math.min(rawDisc, uPromo.maxDiscount) : rawDisc;
      var candidate = Math.max(0, Number((originalPrice - cappedDisc).toFixed(2)));
      if (candidate < originalPrice) {
        bestFinal = candidate;
        appliedPromo = uPromo;
        break;
      }
    }

    var lineFinal = Number((bestFinal * qty).toFixed(2));
    var qtyPromoApplied = false;

    for (var qp = 0; qp < activePromos.length; qp++) {
      var qPromo = activePromos[qp];
      if (!orderProductMatchesPromo_(product, qPromo)) continue;
      if (qPromo.type === 'buy_x_get_y_free' && qPromo.minQty && qPromo.freeQty) {
        var groupSize = qPromo.minQty + qPromo.freeQty;
        var groups = Math.floor(qty / groupSize);
        if (groups > 0) {
          var freeUnits = groups * qPromo.freeQty;
          var candidateTotal = Math.max(0, Number(((qty - freeUnits) * originalPrice).toFixed(2)));
          if (candidateTotal < lineFinal) {
            lineFinal = candidateTotal;
            qtyPromoApplied = true;
            appliedPromotions.push({
              id: qPromo.id,
              nameAr: qPromo.nameAr,
              savings: Number((originalPrice * qty - candidateTotal).toFixed(2)),
              type: qPromo.type,
            });
          }
          break;
        }
      } else if (
        (qPromo.type === 'buy_x_get_discount' || qPromo.type === 'multi_unit') &&
        qPromo.minQty &&
        qty >= qPromo.minQty
      ) {
        var baseTotal = originalPrice * qty;
        var rawQDisc = qPromo.discountType === 'percent'
          ? (baseTotal * qPromo.discountValue) / 100
          : qPromo.discountValue;
        var cappedQDisc = qPromo.maxDiscount ? Math.min(rawQDisc, qPromo.maxDiscount) : rawQDisc;
        var candidateQTotal = Math.max(0, Number((baseTotal - cappedQDisc).toFixed(2)));
        if (candidateQTotal < lineFinal) {
          lineFinal = candidateQTotal;
          qtyPromoApplied = true;
          appliedPromotions.push({
            id: qPromo.id,
            nameAr: qPromo.nameAr,
            savings: Number((baseTotal - candidateQTotal).toFixed(2)),
            type: qPromo.type,
          });
        }
        break;
      }
    }

    var lineOriginal = Number((originalPrice * qty).toFixed(2));
    var lineSavings = Math.max(0, Number((lineOriginal - lineFinal).toFixed(2)));
    if (!qtyPromoApplied && lineSavings > 0 && appliedPromo) {
      var existsPromo = false;
      for (var ep = 0; ep < appliedPromotions.length; ep++) {
        if (appliedPromotions[ep].id === appliedPromo.id) {
          existsPromo = true;
          break;
        }
      }
      if (!existsPromo) {
        appliedPromotions.push({
          id: appliedPromo.id,
          nameAr: appliedPromo.nameAr,
          savings: lineSavings,
          type: appliedPromo.type,
        });
      }
    }

    var effectiveUnitPrice = qty > 0 ? Number((lineFinal / qty).toFixed(2)) : originalPrice;
    originalSubtotal = Number((originalSubtotal + lineOriginal).toFixed(2));
    itemsSubtotal = Number((itemsSubtotal + lineFinal).toFixed(2));

    resolvedLines.push({
      productId: product.id,
      productName: product.name || product.id,
      quantity: qty,
      originalUnitPrice: originalPrice,
      price: effectiveUnitPrice,
      subtotal: Number(lineFinal.toFixed(2)),
      lineSavings: lineSavings,
    });
  }

  var itemSavings = Math.max(0, Number((originalSubtotal - itemsSubtotal).toFixed(2)));

  // 2. Bundle offers (when all bundle products are present in cart)
  var bundleDiscount = 0;
  for (var bi = 0; bi < activePromos.length; bi++) {
    var bundle = activePromos[bi];
    if (bundle.type !== 'bundle' || !bundle.productIds || bundle.productIds.length < 2) continue;
    var reqIds = bundle.productIds;
    var hasAll = true;
    var currentBundleSum = 0;
    for (var ri = 0; ri < reqIds.length; ri++) {
      var foundLine = null;
      for (var fl = 0; fl < resolvedLines.length; fl++) {
        if (resolvedLines[fl].productId === reqIds[ri] && resolvedLines[fl].quantity >= 1) {
          foundLine = resolvedLines[fl];
          break;
        }
      }
      if (!foundLine) {
        hasAll = false;
        break;
      }
      currentBundleSum += foundLine.price;
    }
    if (!hasAll) continue;
    var targetPrice = bundle.bundlePrice && bundle.bundlePrice > 0
      ? bundle.bundlePrice
      : bundle.discountType === 'percent'
      ? currentBundleSum * (1 - bundle.discountValue / 100)
      : Math.max(0, currentBundleSum - bundle.discountValue);
    var diff = Math.max(0, Number((currentBundleSum - targetPrice).toFixed(2)));
    if (diff > 0) {
      bundleDiscount = Number((bundleDiscount + diff).toFixed(2));
      appliedPromotions.push({
        id: bundle.id,
        nameAr: bundle.nameAr,
        savings: diff,
        type: 'bundle',
      });
    }
  }

  var afterBundles = Math.max(0, Number((itemsSubtotal - bundleDiscount).toFixed(2)));

  // 3. Minimum-order discount (promotion overrides Settings rule)
  var minOrderPromo = null;
  for (var mp = 0; mp < activePromos.length; mp++) {
    if (activePromos[mp].type === 'min_order_discount') {
      minOrderPromo = activePromos[mp];
      break;
    }
  }
  var minOrderThreshold = (minOrderPromo && minOrderPromo.minOrderValue) || pricing.minOrderDiscountThreshold || 0;
  var minOrderValue = (minOrderPromo && minOrderPromo.discountValue) || pricing.minOrderDiscountPercent || 0;
  var orderLevelDiscount = 0;
  if (minOrderThreshold > 0 && minOrderValue > 0 && afterBundles >= minOrderThreshold) {
    var rawMinDisc = minOrderPromo && minOrderPromo.discountType === 'fixed'
      ? minOrderPromo.discountValue
      : (afterBundles * minOrderValue) / 100;
    var cappedMinDisc = minOrderPromo && minOrderPromo.maxDiscount
      ? Math.min(rawMinDisc, minOrderPromo.maxDiscount)
      : rawMinDisc;
    orderLevelDiscount = Number(cappedMinDisc.toFixed(2));
    appliedPromotions.push({
      id: (minOrderPromo && minOrderPromo.id) || 'min-order-rule',
      nameAr: (minOrderPromo && minOrderPromo.nameAr) || ('خصم تجاوز ' + minOrderThreshold),
      savings: orderLevelDiscount,
      type: 'min_order_discount',
    });
  }

  var extraDiscounts = Math.min(afterBundles, orderLevelDiscount);
  var subtotalAfterDiscounts = Math.max(0, Number((afterBundles - extraDiscounts).toFixed(2)));
  var totalDiscount = Number((itemSavings + bundleDiscount + extraDiscounts).toFixed(2));

  // 4. Free delivery threshold (default 100, matching promotionsEngine.ts)
  var freeDeliveryPromo = null;
  for (var fp = 0; fp < activePromos.length; fp++) {
    if (activePromos[fp].type === 'free_delivery') {
      freeDeliveryPromo = activePromos[fp];
      break;
    }
  }
  var freeDeliveryThreshold = (freeDeliveryPromo && freeDeliveryPromo.minOrderValue) || pricing.freeDeliveryThreshold || 100;
  var freeDeliveryUnlocked =
    deliveryMethod === 'pickup' || (subtotalAfterDiscounts >= freeDeliveryThreshold && freeDeliveryThreshold > 0);
  var serverDeliveryFee =
    deliveryMethod === 'pickup' || freeDeliveryUnlocked || resolvedLines.length === 0
      ? 0
      : Math.max(0, Number((pricing.deliveryFee || 0).toFixed(2)));
  var serverTotal = Math.max(0, Number((subtotalAfterDiscounts + serverDeliveryFee).toFixed(2)));

  return {
    lines: resolvedLines,
    originalSubtotal: originalSubtotal,
    itemsSubtotal: itemsSubtotal,
    itemSavings: itemSavings,
    bundleDiscount: bundleDiscount,
    orderLevelDiscount: orderLevelDiscount,
    discountTotal: totalDiscount,
    subtotalAfterDiscounts: subtotalAfterDiscounts,
    deliveryFee: serverDeliveryFee,
    freeDeliveryThreshold: freeDeliveryThreshold,
    freeDeliveryUnlocked: freeDeliveryUnlocked,
    total: serverTotal,
    appliedPromotions: appliedPromotions,
  };
}

function formatSheetPhoneCell_(phone) {
  var s = sanitizeFormulaText_(String(phone === null || phone === undefined ? '' : phone).trim());
  if (!s) return '';
  // Preserve leading zeros in Google Sheets (e.g., 0912345678 must not become 912345678).
  if (s.charAt(0) !== "'" && /^0\d/.test(s)) {
    return "'" + s;
  }
  return s;
}

function buildRowArrayPreservingHeaders_(headers, obj) {
  return headers.map(function (header) {
    if (!header) return '';
    return Object.prototype.hasOwnProperty.call(obj, header) ? obj[header] : '';
  });
}

function countRowsMatchingColumn_(sheet, colIndexZeroBased, targetValue) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  var values = sheet.getRange(2, colIndexZeroBased + 1, lastRow - 1, 1).getValues();
  var target = String(targetValue).trim();
  var count = 0;
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0] === null || values[i][0] === undefined ? '' : values[i][0]).trim() === target) {
      count++;
    }
  }
  return count;
}

function deleteRowsMatchingColumn_(sheet, colIndexZeroBased, targetValue) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  var values = sheet.getRange(2, colIndexZeroBased + 1, lastRow - 1, 1).getValues();
  var target = String(targetValue).trim();
  for (var i = values.length - 1; i >= 0; i--) {
    if (String(values[i][0] === null || values[i][0] === undefined ? '' : values[i][0]).trim() === target) {
      sheet.deleteRow(i + 2);
    }
  }
}

function normalizeOrderPhone_(rawPhone) {
  if (typeof rawPhone !== 'string' && typeof rawPhone !== 'number') {
    throw makeAppError_('VALIDATION_ERROR', 'Customer phone is required.');
  }
  var trimmed = String(rawPhone).trim();
  if (!trimmed || trimmed.length > 30) {
    throw makeAppError_('VALIDATION_ERROR', 'Customer phone must be a valid phone number.');
  }
  var stripped = trimmed.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\s\-().+]/g, '');
  if (!/^\d+$/.test(stripped) || stripped.length < 7 || stripped.length > 15) {
    throw makeAppError_('VALIDATION_ERROR', 'Customer phone must contain between 7 and 15 digits.');
  }
  return trimmed;
}

function createOrder_(ss, payload) {
  var orderId = requireSafeIdentifier_(payload.idempotencyKey, 'idempotencyKey', 80);
  var customerName = requireNonEmptyString_(payload.customerName, 'customerName', 120);
  if (customerName.length < 2) {
    throw makeAppError_('VALIDATION_ERROR', 'Customer name must be at least 2 characters.');
  }
  var phone = normalizeOrderPhone_(payload.phone);

  var deliveryMethod = String(payload.deliveryMethod || 'delivery').trim().toLowerCase();
  if (deliveryMethod !== 'delivery' && deliveryMethod !== 'pickup') {
    throw makeAppError_('VALIDATION_ERROR', 'deliveryMethod must be "delivery" or "pickup".');
  }

  var address = '';
  if (deliveryMethod === 'pickup') {
    address = 'استلام من الصيدلية';
  } else {
    address = requireNonEmptyString_(payload.address, 'address', 300);
    if (address.length < 5) {
      throw makeAppError_('VALIDATION_ERROR', 'Delivery address must be at least 5 characters.');
    }
  }

  var customerNotes = '';
  if (payload.notes !== undefined && payload.notes !== null) {
    if (typeof payload.notes !== 'string') {
      throw makeAppError_('VALIDATION_ERROR', 'Field "notes" must be a string.');
    }
    customerNotes = payload.notes.trim().slice(0, 500);
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw makeAppError_('VALIDATION_ERROR', 'Order must include at least one item.');
  }
  if (payload.items.length > 50) {
    throw makeAppError_('VALIDATION_ERROR', 'Order cannot exceed 50 line items.');
  }

  // Aggregate quantities by productId to prevent bypassing stock checks via duplicate lines.
  var requestedQtyByProduct = {};
  var requestedProductOrder = [];
  for (var i = 0; i < payload.items.length; i++) {
    var rawItem = payload.items[i];
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      throw makeAppError_('VALIDATION_ERROR', 'Each order item must be an object.');
    }
    var productId = requireSafeIdentifier_(rawItem.productId, 'items[' + i + '].productId', 120);
    var qty = requireNonNegativeInteger_(rawItem.quantity, 'items[' + i + '].quantity');
    if (qty < 1 || qty > 99) {
      throw makeAppError_('VALIDATION_ERROR', 'Item quantity must be an integer between 1 and 99.');
    }
    if (!Object.prototype.hasOwnProperty.call(requestedQtyByProduct, productId)) {
      requestedQtyByProduct[productId] = qty;
      requestedProductOrder.push(productId);
    } else {
      var combinedQty = requestedQtyByProduct[productId] + qty;
      if (combinedQty > 99) {
        throw makeAppError_('VALIDATION_ERROR', 'Combined quantity for a single product cannot exceed 99.');
      }
      requestedQtyByProduct[productId] = combinedQty;
    }
  }

  var ordersSheet = requireSheet_(ss, SHEET_NAMES.ORDERS);
  var itemsSheet = requireSheet_(ss, SHEET_NAMES.ORDER_ITEMS);
  var productsSheet = requireSheet_(ss, SHEET_NAMES.PRODUCTS);

  var ordersHeaderInfo = getSheetHeaders_(ordersSheet);
  var itemsHeaderInfo = getSheetHeaders_(itemsSheet);
  var productsHeaderInfo = getSheetHeaders_(productsSheet);

  var requiredOrderCols = ['id', 'customerName', 'phone', 'address', 'total', 'status', 'notes', 'createdAt'];
  for (var oc = 0; oc < requiredOrderCols.length; oc++) {
    if (ordersHeaderInfo.indexByName[requiredOrderCols[oc]] === undefined) {
      throw makeAppError_('SCHEMA_MISMATCH', 'Orders sheet is missing required "' + requiredOrderCols[oc] + '" header.');
    }
  }
  var requiredItemCols = ['id', 'orderId', 'productId', 'productName', 'quantity', 'price', 'subtotal'];
  for (var ic = 0; ic < requiredItemCols.length; ic++) {
    if (itemsHeaderInfo.indexByName[requiredItemCols[ic]] === undefined) {
      throw makeAppError_('SCHEMA_MISMATCH', 'OrderItems sheet is missing required "' + requiredItemCols[ic] + '" header.');
    }
  }
  var prodIdCol = productsHeaderInfo.indexByName.id;
  var prodPriceCol = productsHeaderInfo.indexByName.price;
  var prodStockCol = productsHeaderInfo.indexByName.stock;
  var prodNameCol = productsHeaderInfo.indexByName.name;
  var prodActiveCol = productsHeaderInfo.indexByName.active;
  if (
    prodIdCol === undefined ||
    prodPriceCol === undefined ||
    prodStockCol === undefined ||
    prodNameCol === undefined ||
    prodActiveCol === undefined
  ) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Products sheet is missing required headers.');
  }

  // Idempotency check BEFORE any validation of stock or sheet mutation.
  var existingOrderRowIndex = findRowIndexByColumnValueStrict_(
    ordersSheet,
    ordersHeaderInfo.indexByName.id,
    orderId
  );
  if (existingOrderRowIndex) {
    var existingOrder = rowArrayToObject_(ordersSheet, existingOrderRowIndex, ordersHeaderInfo.headers);
    var existingItemCount = countRowsMatchingColumn_(itemsSheet, itemsHeaderInfo.indexByName.orderId, orderId);
    return {
      id: orderId,
      status: String(existingOrder.status || 'pending'),
      total: Number(existingOrder.total) || 0,
      itemCount: existingItemCount,
      createdAt: String(existingOrder.createdAt || ''),
      deduplicated: true,
    };
  }

  // Guard against orphaned OrderItems from an interrupted previous attempt.
  var orphanCount = countRowsMatchingColumn_(itemsSheet, itemsHeaderInfo.indexByName.orderId, orderId);
  if (orphanCount > 0) {
    throw makeAppError_(
      'CONFLICT',
      'An incomplete order attempt with this identifier already exists. Please start a new order.'
    );
  }

  // Single read of Products sheet for strict lookup, duplicate check, pricing, and stock verification.
  var prodLastRow = productsSheet.getLastRow();
  var prodCategoryCol = productsHeaderInfo.indexByName.category;
  var prodBrandCol = productsHeaderInfo.indexByName.brand;
  var prodBrandIdCol = productsHeaderInfo.indexByName.brandId;
  var updatedAtCol = productsHeaderInfo.indexByName.updatedAt;
  var productById = {};
  if (prodLastRow >= 2) {
    var prodValues = productsSheet.getRange(2, 1, prodLastRow - 1, productsHeaderInfo.headers.length).getValues();
    for (var pr = 0; pr < prodValues.length; pr++) {
      var pRow = prodValues[pr];
      var pid = String(pRow[prodIdCol] === null || pRow[prodIdCol] === undefined ? '' : pRow[prodIdCol]).trim();
      if (!pid) continue;
      if (Object.prototype.hasOwnProperty.call(productById, pid)) {
        if (Object.prototype.hasOwnProperty.call(requestedQtyByProduct, pid)) {
          throw makeAppError_('CONFLICT', 'Duplicate product identifier detected in Products sheet.');
        }
        continue;
      }
      productById[pid] = {
        id: pid,
        rowIndex: pr + 2,
        name: String(pRow[prodNameCol] === null || pRow[prodNameCol] === undefined ? '' : pRow[prodNameCol]).trim(),
        category: prodCategoryCol !== undefined ? String(pRow[prodCategoryCol] === null || pRow[prodCategoryCol] === undefined ? '' : pRow[prodCategoryCol]).trim() : '',
        brand: prodBrandCol !== undefined ? String(pRow[prodBrandCol] === null || pRow[prodBrandCol] === undefined ? '' : pRow[prodBrandCol]).trim() : '',
        brandId: prodBrandIdCol !== undefined ? String(pRow[prodBrandIdCol] === null || pRow[prodBrandIdCol] === undefined ? '' : pRow[prodBrandIdCol]).trim() : '',
        price: pRow[prodPriceCol],
        stock: pRow[prodStockCol],
        active: pRow[prodActiveCol],
        updatedAt: updatedAtCol !== undefined ? pRow[updatedAtCol] : '',
      };
    }
  }

  var validatedLineInputs = [];
  var stockUpdates = [];

  for (var li = 0; li < requestedProductOrder.length; li++) {
    var targetId = requestedProductOrder[li];
    var qtyReq = requestedQtyByProduct[targetId];
    if (!Object.prototype.hasOwnProperty.call(productById, targetId)) {
      throw makeAppError_('NOT_FOUND', 'One or more requested products were not found.');
    }
    var prod = productById[targetId];
    if (!isActiveFlag_(prod.active)) {
      throw makeAppError_('CONFLICT', 'Product "' + (prod.name || targetId) + '" is currently unavailable.');
    }
    var unitPrice = requireNonNegativeNumber_(prod.price, 'price');
    var currentStock = parseExistingStockOrThrow_(prod.stock);
    if (currentStock < qtyReq) {
      throw makeAppError_(
        'INSUFFICIENT_STOCK',
        'Insufficient stock for "' + (prod.name || targetId) + '". Available: ' + currentStock + '.'
      );
    }

    validatedLineInputs.push({
      product: {
        id: targetId,
        name: prod.name || targetId,
        category: prod.category,
        categoryId: prod.category,
        brand: prod.brand,
        brandId: prod.brandId,
        price: unitPrice,
      },
      quantity: qtyReq,
    });

    stockUpdates.push({
      rowIndex: prod.rowIndex,
      previousStock: currentStock,
      previousUpdatedAt: prod.updatedAt,
      nextStock: currentStock - qtyReq,
    });
  }

  var pricing = readOrderPricingSettings_(ss);
  var activeOfferRows = [];
  try {
    activeOfferRows = readPublicOffers_(ss);
  } catch (ignoreOffersErr) {
    activeOfferRows = [];
  }
  var serverPromotions = (pricing.promotions || []).concat(offersToOrderPromotions_(activeOfferRows));
  var priced = calculateOrderPricingServer_({
    items: validatedLineInputs,
    promotions: serverPromotions,
    pricing: pricing,
    deliveryMethod: deliveryMethod,
  });

  var resolvedItems = priced.lines.map(function (line, idx) {
    return {
      id: orderId + '-i' + (idx + 1),
      orderId: orderId,
      productId: line.productId,
      productName: line.productName,
      quantity: line.quantity,
      price: line.price,
      subtotal: line.subtotal,
    };
  });

  var serverSubtotal = priced.originalSubtotal;
  var serverDiscount = priced.discountTotal;
  var serverDeliveryFee = priced.deliveryFee;
  var serverTotal = priced.total;

  var createdAt = new Date().toISOString();
  var noteParts = [
    deliveryMethod === 'pickup' ? 'Method: pickup' : 'Method: delivery',
    'Subtotal: ' + serverSubtotal,
  ];
  if (serverDiscount > 0) noteParts.push('Discount: ' + serverDiscount);
  noteParts.push('Delivery: ' + serverDeliveryFee);
  if (customerNotes) noteParts.push('Note: ' + customerNotes);
  var combinedNotes = sanitizeFormulaText_(noteParts.join(' | '));

  var itemRowArrays = resolvedItems.map(function (item) {
    return buildRowArrayPreservingHeaders_(itemsHeaderInfo.headers, {
      id: item.id,
      orderId: item.orderId,
      productId: item.productId,
      productName: sanitizeFormulaText_(item.productName),
      quantity: item.quantity,
      price: item.price,
      subtotal: item.subtotal,
    });
  });

  var phoneCellValue = formatSheetPhoneCell_(phone);
  var orderRecord = {
    id: orderId,
    customerName: sanitizeFormulaText_(customerName),
    phone: phoneCellValue,
    address: sanitizeFormulaText_(address),
    total: serverTotal,
    status: 'pending',
    notes: combinedNotes,
    createdAt: createdAt,
  };

  var appliedStockUpdates = [];

  try {
    // 1. Write all OrderItems rows in a single batch call.
    var itemStartRow = itemsSheet.getLastRow() + 1;
    itemsSheet
      .getRange(itemStartRow, 1, itemRowArrays.length, itemsHeaderInfo.headers.length)
      .setValues(itemRowArrays);

    // 2. Write the parent Orders row aligned strictly to existing headers.
    writeObjectToRowPreservingHeaders_(ordersSheet, ordersHeaderInfo.headers, null, {}, orderRecord);

    // Enforce explicit plain-text cell format on Orders.phone so leading zeros are preserved.
    var writtenOrderRow = ordersSheet.getLastRow();
    var writtenId = writtenOrderRow >= 2
      ? String(ordersSheet.getRange(writtenOrderRow, ordersHeaderInfo.indexByName.id + 1).getValue() || '').trim()
      : '';
    if (writtenId !== orderId) {
      writtenOrderRow = findRowIndexByColumnValueStrict_(ordersSheet, ordersHeaderInfo.indexByName.id, orderId) || 0;
    }
    if (writtenOrderRow >= 2) {
      var phoneCell = ordersSheet.getRange(writtenOrderRow, ordersHeaderInfo.indexByName.phone + 1);
      phoneCell.setNumberFormat('@');
      phoneCell.setValue(phoneCellValue);
    }

    // 3. Decrement Products stock inside the same script lock.
    // Register each update BEFORE mutating so rollback restores even partially failed writes.
    for (var su = 0; su < stockUpdates.length; su++) {
      var upd = stockUpdates[su];
      appliedStockUpdates.push(upd);
      productsSheet.getRange(upd.rowIndex, prodStockCol + 1).setValue(upd.nextStock);
      if (updatedAtCol !== undefined) {
        productsSheet.getRange(upd.rowIndex, updatedAtCol + 1).setValue(createdAt);
      }
    }
  } catch (writeErr) {
    // Compensating rollback in reverse order. Both stock and updatedAt are restored.
    for (var rb = appliedStockUpdates.length - 1; rb >= 0; rb--) {
      var rbEntry = appliedStockUpdates[rb];
      try {
        productsSheet
          .getRange(rbEntry.rowIndex, prodStockCol + 1)
          .setValue(rbEntry.previousStock);
      } catch (ignoreStockRb) {}
      if (updatedAtCol !== undefined) {
        try {
          productsSheet
            .getRange(rbEntry.rowIndex, updatedAtCol + 1)
            .setValue(rbEntry.previousUpdatedAt);
        } catch (ignoreUpdatedAtRb) {}
      }
    }
    // Unconditionally clean up any partially written rows for this unique orderId.
    // Safe because existingOrderRowIndex === null and orphanCount === 0 were verified under lock.
    try {
      deleteRowsMatchingColumn_(ordersSheet, ordersHeaderInfo.indexByName.id, orderId);
    } catch (ignoreOrderRb) {}
    try {
      deleteRowsMatchingColumn_(itemsSheet, itemsHeaderInfo.indexByName.orderId, orderId);
    } catch (ignoreItemsRb) {}
    throw writeErr;
  }

  return {
    id: orderId,
    status: 'pending',
    subtotal: serverSubtotal,
    discountTotal: serverDiscount,
    deliveryFee: serverDeliveryFee,
    total: serverTotal,
    appliedPromotions: priced.appliedPromotions,
    itemCount: resolvedItems.length,
    items: resolvedItems,
    createdAt: createdAt,
    deduplicated: false,
  };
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

function withWriteLock_(fn, timeoutMs) {
  var lock = LockService.getScriptLock();
  var waitMs = typeof timeoutMs === 'number' && isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : LOCK_TIMEOUT_MS;
  var acquired = lock.tryLock(waitMs);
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

/* ============================================================================
 * Persistent Customer–Pharmacist Chat Helpers (ConversationsStore & MessagesStore)
 * - Strictly additive: never modifies, reorders, or deletes existing sheets.
 * - Stores ONLY SHA-256 accessTokenHash (never plaintext customer tokens).
 * - Uses withWriteLock_ on every mutation and constantTimeEquals_ for hash checks.
 * - All timestamps are stored as ISO-8601 UTC strings.
 * ========================================================================== */

var CHAT_MAX_MESSAGE_LENGTH = 2000;
var CHAT_MAX_STRUCTURED_MESSAGE_LENGTH = 3500;
var CHAT_MAX_NAME_LENGTH = 80;
var CHAT_MAX_USERNAME_LENGTH = 60;
var CHAT_MAX_PHONE_LENGTH = 30;
var CHAT_MAX_WA_LABEL_LENGTH = 80;
var CHAT_MAX_WA_MESSAGE_LENGTH = 1000;
var CHAT_PREVIEW_LENGTH = 120;
var CHAT_MSG_ENVELOPE_PREFIX = '[[ALBASMA_MSG_V1]]';
var CHAT_VALID_STATUSES = { open: true, pending: true, closed: true };
var CHAT_VALID_CUSTOMER_STATUSES = { active: true, suspended: true };
var CHAT_HASH_REGEX = /^[a-f0-9]{64}$/;
var CHAT_WA_DEFAULTS = {
  complete_purchase: {
    label: 'إتمام الطلب عبر واتساب',
    message: 'مرحباً صيدلية البسمة، أود إتمام طلبي بعد التنسيق مع الصيدلي.',
  },
  contact_pharmacy: {
    label: 'التواصل مع الصيدلية عبر واتساب',
    message: 'مرحباً صيدلية البسمة، أود التواصل معكم للاستفسار.',
  },
  send_location: {
    label: 'إرسال الموقع عبر واتساب',
    message: 'مرحباً صيدلية البسمة، سأرسل لكم موقعي الآن لإتمام التوصيل.',
  },
};

function ensureChatSheet_(ss, sheetName, expectedHeaders) {
  var sheet = ss.getSheetByName(sheetName);
  if (sheet) {
    // Verify non-empty row-1 headers without touching existing rows if already present.
    if (sheet.getLastRow() === 0 || sheet.getLastColumn() === 0) {
      sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    }
    return sheet;
  }
  sheet = ss.insertSheet(sheetName);
  sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
  return sheet;
}

function getHeaderIndexMap_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return {};
  var rawHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  for (var i = 0; i < rawHeaders.length; i++) {
    var key = String(rawHeaders[i] === null || rawHeaders[i] === undefined ? '' : rawHeaders[i]).trim();
    if (key) map[key] = i;
  }
  return map;
}

function sanitizeChatText_(raw, fieldName, maxLen, minLen) {
  var text = String(raw === null || raw === undefined ? '' : raw).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  // Strip invisible control chars except newline
  text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (minLen && text.length < minLen) {
    throw makeAppError_('VALIDATION_ERROR', fieldName + ' is too short.');
  }
  if (text.length > maxLen) {
    throw makeAppError_('VALIDATION_ERROR', fieldName + ' exceeds maximum length (' + maxLen + ').');
  }
  return text;
}

function requireTokenHash_(val) {
  var hash = String(val === null || val === undefined ? '' : val).trim().toLowerCase();
  if (!CHAT_HASH_REGEX.test(hash)) {
    throw makeAppError_('UNAUTHORIZED', 'Invalid conversation credentials.');
  }
  return hash;
}

function stripFormulaPrefix_(val) {
  var s = String(val === null || val === undefined ? '' : val);
  if (s.length >= 2 && s.charAt(0) === "'" && /^[=+\-@\t\r]/.test(s.charAt(1))) {
    return s.slice(1);
  }
  return s;
}

function toSafeInt_(val) {
  var n = Number(val);
  if (!isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

function isSafeChatLinkPath_(val) {
  var s = String(val === null || val === undefined ? '' : val).trim();
  if (!s || s.length > 300) return false;
  if (s.charAt(0) !== '/' || s.indexOf('//') === 0) return false;
  if (/[\u0000-\u001F\u007F\s]/.test(s)) return false;
  return true;
}

function isSafeChatImageUrl_(val) {
  var s = String(val === null || val === undefined ? '' : val).trim();
  if (!s) return '';
  if (s.length > 2000) return '';
  if (s.indexOf('//') === 0) return '';
  if (/^https:\/\//i.test(s) || /^http:\/\//i.test(s) || s.charAt(0) === '/') {
    return s;
  }
  return '';
}

function parseJsonArraySafe_(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string') return [];
  var trimmed = raw.trim();
  if (!trimmed) return [];
  try {
    var parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed : [];
  } catch (ignoreErr) {
    return [];
  }
}

function parseConversationIdsJson_(raw) {
  var arr = parseJsonArraySafe_(raw);
  var out = [];
  var seen = {};
  for (var i = 0; i < arr.length; i++) {
    var id = String(arr[i] === null || arr[i] === undefined ? '' : arr[i]).trim();
    if (!id || id.length > 120 || !SAFE_IDENTIFIER_PATTERN_.test(id)) continue;
    if (seen[id]) continue;
    seen[id] = true;
    out.push(id);
  }
  return out;
}

function readSettingsRawMap_(ss) {
  var map = {};
  var sheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);
  if (!sheet) return map;
  var rows = sheetToObjects(sheet);
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i].key || '').trim();
    if (k) map[k] = rows[i].value;
  }
  return map;
}

function derivePromoTargetLinkPath_(targetType, targetValue) {
  var t = String(targetType || '').trim().toLowerCase();
  var v = String(targetValue || '').trim();
  if (t === 'product' && v) return '/product/' + encodeURIComponent(v);
  if (t === 'category' && v) return '/category/' + encodeURIComponent(v);
  if (t === 'brand' && v) return '/brand/' + encodeURIComponent(v);
  if (t === 'discounts') return '/discounts';
  if (t === 'bundles') return '/bundles';
  if (t === 'events') return '/events';
  if (t === 'brands') return '/brands';
  if (t === 'shop') return '/shop';
  if (t === 'request') return '/request';
  if (t === 'info') return '/info';
  return '/offers';
}

function resolveChatAttachmentSnapshot_(ss, rawAttachment) {
  if (!rawAttachment || typeof rawAttachment !== 'object' || Array.isArray(rawAttachment)) {
    throw makeAppError_('VALIDATION_ERROR', 'Invalid attachment payload.');
  }
  var type = String(rawAttachment.type || '').trim().toLowerCase();
  var id = requireSafeIdentifier_(rawAttachment.id, 'attachment.id', 120);

  if (type === 'product') {
    var prodSheet = ss.getSheetByName(SHEET_NAMES.PRODUCTS);
    if (!prodSheet) {
      throw makeAppError_('NOT_FOUND', 'Attached product was not found.');
    }
    var prodRows = sheetToObjects(prodSheet);
    var foundProd = null;
    for (var i = 0; i < prodRows.length; i++) {
      var pr = prodRows[i];
      if (String(pr.id || '').trim() === id && isActiveFlag_(pr.active)) {
        foundProd = pr;
        break;
      }
    }
    if (!foundProd) {
      throw makeAppError_('NOT_FOUND', 'Attached product was not found.');
    }
    var settingsForProdMeta = readSettingsRawMap_(ss);
    var prodMetaMap = parseJsonObjectSafe_(settingsForProdMeta.productMeta);
    var prodMetaEntry = (prodMetaMap && typeof prodMetaMap[id] === 'object' && prodMetaMap[id]) ? prodMetaMap[id] : {};
    var priceVisibleFlag = prodMetaEntry.priceVisible === undefined ? true : Boolean(prodMetaEntry.priceVisible);
    var deliveryEligibleFlag = Boolean(prodMetaEntry.deliveryEligible);
    var giftPtsEnabledFlag = Boolean(prodMetaEntry.giftPointsEnabled);
    var giftPtsValNum = Number(prodMetaEntry.giftPointsValue);
    var safeGiftPts = (isFinite(giftPtsValNum) && giftPtsValNum > 0) ? Math.round(giftPtsValNum) : 0;
    var rawPrice = Number(foundProd.price);
    var safePrice = (priceVisibleFlag && isFinite(rawPrice) && rawPrice >= 0) ? Math.round(rawPrice * 100) / 100 : null;
    return {
      type: 'product',
      id: id,
      name: String(foundProd.name || id).trim().slice(0, 160),
      description: String(foundProd.description || '').trim().slice(0, 240),
      price: safePrice,
      originalPrice: null,
      imageUrl: isSafeChatImageUrl_(foundProd.imageUrl || foundProd.image || ''),
      linkPath: '/product/' + encodeURIComponent(id),
      discountLabel: '',
      priceVisible: priceVisibleFlag,
      deliveryEligible: deliveryEligibleFlag,
      giftPointsEnabled: giftPtsEnabledFlag,
      giftPointsValue: safeGiftPts,
    };
  }

  if (type === 'offer') {
    var settingsForOfferMeta = readSettingsRawMap_(ss);
    var offerMetaMap = parseJsonObjectSafe_(settingsForOfferMeta.offerMeta);
    var offerMetaEntry = (offerMetaMap && typeof offerMetaMap[id] === 'object' && offerMetaMap[id]) ? offerMetaMap[id] : {};
    var offGiftEnabled = Boolean(offerMetaEntry.giftPointsEnabled);
    var offGiftNum = Number(offerMetaEntry.giftPointsValue);
    var safeOffGift = (isFinite(offGiftNum) && offGiftNum > 0) ? Math.round(offGiftNum) : 0;

    // 1. Check dedicated Offers sheet (active records only)
    var offerRows = readPublicOffers_(ss);
    for (var oi = 0; oi < offerRows.length; oi++) {
      var off = offerRows[oi];
      if (String(off.id || '').trim() === id) {
        var offPct = Number(off.discountPercent);
        var offDiscountLabel = (isFinite(offPct) && offPct > 0) ? ('خصم ' + offPct + '%') : '';
        return {
          type: 'offer',
          id: id,
          name: String(off.titleAr || off.title || off.titleEn || id).trim().slice(0, 160),
          description: String(off.descriptionAr || off.description || off.descriptionEn || '').trim().slice(0, 240),
          price: null,
          originalPrice: null,
          imageUrl: isSafeChatImageUrl_(off.image || off.imageUrl || offerMetaEntry.image || ''),
          linkPath: '/offers',
          discountLabel: offDiscountLabel,
          giftPointsEnabled: offGiftEnabled,
          giftPointsValue: safeOffGift,
        };
      }
    }

    // 2. Check Settings -> promotionsConfig and promoCarouselItems
    var settingsMap = readSettingsRawMap_(ss);
    var promotions = parseJsonArraySafe_(settingsMap.promotionsConfig);
    for (var pi = 0; pi < promotions.length; pi++) {
      var promo = promotions[pi];
      if (!promo || typeof promo !== 'object') continue;
      if (String(promo.id || '').trim() !== id) continue;
      if (promo.active === false) continue;
      var promoType = String(promo.type || '').trim().toLowerCase();
      var promoLink = '/offers';
      if (promoType === 'bundle') promoLink = '/bundles';
      else if (
        promoType === 'product_discount' ||
        promoType === 'category_discount' ||
        promoType === 'brand_discount' ||
        promoType === 'group_discount' ||
        promoType === 'min_order_discount'
      ) {
        promoLink = '/discounts';
      }
      var promoVal = Number(promo.discountValue);
      var promoLabel = '';
      if (isFinite(promoVal) && promoVal > 0) {
        promoLabel = promo.discountType === 'fixed' ? ('خصم ' + promoVal + ' د.ل') : ('خصم ' + promoVal + '%');
      }
      return {
        type: 'offer',
        id: id,
        name: String(promo.nameAr || promo.nameEn || promo.name || id).trim().slice(0, 160),
        description: String(promo.descriptionAr || promo.descriptionEn || promo.description || '').trim().slice(0, 240),
        price: (isFinite(Number(promo.bundlePrice)) && Number(promo.bundlePrice) > 0) ? Math.round(Number(promo.bundlePrice) * 100) / 100 : null,
        originalPrice: null,
        imageUrl: isSafeChatImageUrl_(promo.image || promo.imageUrl || ''),
        linkPath: promoLink,
        discountLabel: promoLabel,
      };
    }

    var carouselItems = parseJsonArraySafe_(settingsMap.promoCarouselItems);
    for (var ci = 0; ci < carouselItems.length; ci++) {
      var cItem = carouselItems[ci];
      if (!cItem || typeof cItem !== 'object') continue;
      if (String(cItem.id || '').trim() !== id) continue;
      if (cItem.visible === false) continue;
      return {
        type: 'offer',
        id: id,
        name: String(cItem.titleAr || cItem.titleEn || id).trim().slice(0, 160),
        description: String(cItem.subtitleAr || cItem.subtitleEn || '').trim().slice(0, 240),
        price: null,
        originalPrice: null,
        imageUrl: isSafeChatImageUrl_(cItem.imageUrl || ''),
        linkPath: derivePromoTargetLinkPath_(cItem.targetType, cItem.targetValue),
        discountLabel: '',
      };
    }

    throw makeAppError_('NOT_FOUND', 'Attached offer was not found.');
  }

  throw makeAppError_('VALIDATION_ERROR', 'Unsupported attachment type.');
}

function validateWhatsAppAction_(rawAction) {
  if (!rawAction || typeof rawAction !== 'object' || Array.isArray(rawAction)) {
    throw makeAppError_('VALIDATION_ERROR', 'Invalid WhatsApp action payload.');
  }
  var purpose = String(rawAction.purpose || '').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(CHAT_WA_DEFAULTS, purpose)) {
    throw makeAppError_('VALIDATION_ERROR', 'Unsupported WhatsApp action purpose.');
  }
  var defaults = CHAT_WA_DEFAULTS[purpose];
  var labelRaw = rawAction.label === undefined || rawAction.label === null ? '' : String(rawAction.label).trim();
  var label = labelRaw ? sanitizeChatText_(labelRaw, 'whatsappAction.label', CHAT_MAX_WA_LABEL_LENGTH, 1) : defaults.label;
  var msgRaw = rawAction.message === undefined || rawAction.message === null ? '' : String(rawAction.message).trim();
  var message = msgRaw ? sanitizeChatText_(msgRaw, 'whatsappAction.message', CHAT_MAX_WA_MESSAGE_LENGTH, 1) : defaults.message;
  return {
    purpose: purpose,
    label: label,
    message: message,
  };
}

function serializeChatEnvelope_(messageText, attachment, whatsappAction) {
  var text = String(messageText || '');
  if (!attachment && !whatsappAction) {
    return text;
  }
  var envelopeObj = { text: text };
  if (attachment) envelopeObj.attachment = attachment;
  if (whatsappAction) envelopeObj.whatsappAction = whatsappAction;
  var encoded = CHAT_MSG_ENVELOPE_PREFIX + JSON.stringify(envelopeObj);
  if (encoded.length > CHAT_MAX_STRUCTURED_MESSAGE_LENGTH) {
    throw makeAppError_('VALIDATION_ERROR', 'Structured message exceeds maximum allowed length.');
  }
  return encoded;
}

function parseChatEnvelope_(rawCellValue) {
  var stripped = stripFormulaPrefix_(rawCellValue);
  if (stripped.indexOf(CHAT_MSG_ENVELOPE_PREFIX) !== 0) {
    return {
      messageText: stripped,
      attachment: null,
      whatsappAction: null,
    };
  }
  var jsonPart = stripped.slice(CHAT_MSG_ENVELOPE_PREFIX.length);
  try {
    var parsed = JSON.parse(jsonPart);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { messageText: stripped, attachment: null, whatsappAction: null };
    }
    var attachment = null;
    if (parsed.attachment && typeof parsed.attachment === 'object' && !Array.isArray(parsed.attachment)) {
      var a = parsed.attachment;
      var aType = String(a.type || '').trim().toLowerCase();
      var aId = String(a.id || '').trim();
      var aLink = isSafeChatLinkPath_(a.linkPath) ? String(a.linkPath).trim() : '/offers';
      if ((aType === 'product' || aType === 'offer') && aId) {
        attachment = {
          type: aType,
          id: aId,
          name: String(a.name || aId).trim().slice(0, 160),
          description: String(a.description || '').trim().slice(0, 240),
          price: (typeof a.price === 'number' && isFinite(a.price) && a.price >= 0) ? a.price : null,
          originalPrice: (typeof a.originalPrice === 'number' && isFinite(a.originalPrice) && a.originalPrice >= 0) ? a.originalPrice : null,
          imageUrl: isSafeChatImageUrl_(a.imageUrl),
          linkPath: aLink,
          discountLabel: String(a.discountLabel || '').trim().slice(0, 60),
        };
      }
    }
    var whatsappAction = null;
    if (parsed.whatsappAction && typeof parsed.whatsappAction === 'object' && !Array.isArray(parsed.whatsappAction)) {
      var w = parsed.whatsappAction;
      var wPurpose = String(w.purpose || '').trim().toLowerCase();
      if (Object.prototype.hasOwnProperty.call(CHAT_WA_DEFAULTS, wPurpose)) {
        var defs = CHAT_WA_DEFAULTS[wPurpose];
        whatsappAction = {
          purpose: wPurpose,
          label: String(w.label || defs.label).trim().slice(0, CHAT_MAX_WA_LABEL_LENGTH),
          message: String(w.message || defs.message).trim().slice(0, CHAT_MAX_WA_MESSAGE_LENGTH),
        };
      }
    }
    return {
      messageText: String(parsed.text === undefined || parsed.text === null ? '' : parsed.text),
      attachment: attachment,
      whatsappAction: whatsappAction,
    };
  } catch (ignoreParseErr) {
    return {
      messageText: stripped,
      attachment: null,
      whatsappAction: null,
    };
  }
}

function buildChatMessagePreview_(messageText, attachment, whatsappAction) {
  var text = String(messageText || '').replace(/\s+/g, ' ').trim();
  if (text) {
    return text.length <= CHAT_PREVIEW_LENGTH ? text : text.slice(0, CHAT_PREVIEW_LENGTH - 1) + '…';
  }
  if (attachment && attachment.name) {
    var prefix = attachment.type === 'product' ? 'منتج: ' : 'عرض: ';
    var combined = prefix + attachment.name;
    return combined.length <= CHAT_PREVIEW_LENGTH ? combined : combined.slice(0, CHAT_PREVIEW_LENGTH - 1) + '…';
  }
  if (whatsappAction && whatsappAction.label) {
    var waCombined = 'واتساب: ' + whatsappAction.label;
    return waCombined.length <= CHAT_PREVIEW_LENGTH ? waCombined : waCombined.slice(0, CHAT_PREVIEW_LENGTH - 1) + '…';
  }
  return '';
}

function formatConversationPublic_(row, customerMeta) {
  var status = String(row.status || 'pending').trim().toLowerCase();
  if (!CHAT_VALID_STATUSES[status]) status = 'pending';
  var base = {
    conversationId: String(row.conversationId || '').trim(),
    customerName: stripFormulaPrefix_(row.customerName).trim() || 'زائر الصيدلية',
    customerPhone: stripFormulaPrefix_(row.customerPhone).trim(),
    status: status,
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
    lastMessageAt: String(row.lastMessageAt || ''),
    lastMessagePreview: stripFormulaPrefix_(row.lastMessagePreview),
    unreadForAdmin: toSafeInt_(row.unreadForAdmin),
    unreadForCustomer: toSafeInt_(row.unreadForCustomer),
  };
  if (customerMeta && customerMeta.customerId) {
    base.customerId = customerMeta.customerId;
    if (customerMeta.username) {
      base.customerName = customerMeta.username;
    }
  }
  return base;
}

function formatMessagePublic_(row) {
  var sender = String(row.senderType || 'customer').trim().toLowerCase();
  if (sender !== 'customer' && sender !== 'pharmacist') sender = 'customer';
  var parsed = parseChatEnvelope_(row.messageText);
  return {
    messageId: String(row.messageId || '').trim(),
    conversationId: String(row.conversationId || '').trim(),
    senderType: sender,
    messageText: parsed.messageText,
    attachment: parsed.attachment,
    whatsappAction: parsed.whatsappAction,
    createdAt: String(row.createdAt || ''),
    readAt: String(row.readAt || ''),
    messageStatus: String(row.messageStatus || 'sent').trim(),
  };
}

function formatCustomerPublic_(row) {
  var status = String(row.status || 'active').trim().toLowerCase();
  if (!CHAT_VALID_CUSTOMER_STATUSES[status]) status = 'active';
  return {
    customerId: String(row.customerId || '').trim(),
    username: stripFormulaPrefix_(row.username).trim(),
    status: status,
    conversationIds: parseConversationIdsJson_(row.conversationIdsJson),
    createdAt: String(row.createdAt || ''),
    updatedAt: String(row.updatedAt || ''),
    lastSeenAt: String(row.lastSeenAt || ''),
  };
}

function findCustomerRowById_(sheet, customerId) {
  if (!sheet) return null;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return null;
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) {
    return String(h === null || h === undefined ? '' : h).trim();
  });
  var idCol = headers.indexOf('customerId');
  if (idCol < 0) return null;
  for (var r = 1; r < values.length; r++) {
    var rowId = String(values[r][idCol] === null || values[r][idCol] === undefined ? '' : values[r][idCol]).trim();
    if (rowId === customerId) {
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        if (headers[c]) obj[headers[c]] = normalizeCellOutput_(values[r][c]);
      }
      return { rowNumber: r + 1, headers: headers, obj: obj };
    }
  }
  return null;
}

function findCustomerRowByCredentialHash_(sheet, providedHash) {
  if (!sheet || !CHAT_HASH_REGEX.test(providedHash)) return null;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return null;
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) {
    return String(h === null || h === undefined ? '' : h).trim();
  });
  var hashCol = headers.indexOf('credentialHash');
  if (hashCol < 0) return null;
  for (var r = 1; r < values.length; r++) {
    var storedHash = String(values[r][hashCol] === null || values[r][hashCol] === undefined ? '' : values[r][hashCol]).trim().toLowerCase();
    if (storedHash && CHAT_HASH_REGEX.test(storedHash) && constantTimeEquals_(providedHash, storedHash)) {
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        if (headers[c]) obj[headers[c]] = normalizeCellOutput_(values[r][c]);
      }
      return { rowNumber: r + 1, headers: headers, obj: obj };
    }
  }
  return null;
}

function writeCustomerRowPatch_(sheet, rowInfo, patch) {
  var headers = rowInfo.headers;
  var rowValues = sheet.getRange(rowInfo.rowNumber, 1, 1, headers.length).getValues()[0];
  var keys = Object.keys(patch);
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var colIdx = headers.indexOf(key);
    if (colIdx >= 0) {
      rowValues[colIdx] = patch[key];
      rowInfo.obj[key] = patch[key];
    }
  }
  sheet.getRange(rowInfo.rowNumber, 1, 1, headers.length).setValues([rowValues]);
}

function buildCustomerIdByConversationMap_(ss) {
  var map = {};
  var custSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS_STORE);
  if (!custSheet) return map;
  var rows = sheetToObjects(custSheet);
  for (var i = 0; i < rows.length; i++) {
    var cid = String(rows[i].customerId || '').trim();
    if (!cid) continue;
    var uname = stripFormulaPrefix_(rows[i].username).trim();
    var convIds = parseConversationIdsJson_(rows[i].conversationIdsJson);
    for (var j = 0; j < convIds.length; j++) {
      map[convIds[j]] = { customerId: cid, username: uname };
    }
  }
  return map;
}

function verifyCustomerOwnershipOrAccount_(ss, convRow, providedHash) {
  if (!convRow) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }
  var storedHash = String(convRow.obj.accessTokenHash || '').trim().toLowerCase();
  if (storedHash && CHAT_HASH_REGEX.test(storedHash) && constantTimeEquals_(providedHash, storedHash)) {
    return true;
  }
  // Check if providedHash belongs to an active CustomersStore account that owns this conversationId
  var custSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS_STORE);
  if (custSheet) {
    var custRow = findCustomerRowByCredentialHash_(custSheet, providedHash);
    if (custRow && String(custRow.obj.status || 'active').trim().toLowerCase() === 'active') {
      var targetConvId = String(convRow.obj.conversationId || '').trim();
      var owned = parseConversationIdsJson_(custRow.obj.conversationIdsJson);
      if (owned.indexOf(targetConvId) >= 0) {
        return true;
      }
    }
  }
  throw makeAppError_('FORBIDDEN', 'Unauthorized access to this conversation.');
}

function findConversationRow_(sheet, conversationId) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return null;

  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) {
    return String(h === null || h === undefined ? '' : h).trim();
  });
  var idCol = headers.indexOf('conversationId');
  if (idCol < 0) return null;

  for (var r = 1; r < values.length; r++) {
    var rowId = String(values[r][idCol] === null || values[r][idCol] === undefined ? '' : values[r][idCol]).trim();
    if (rowId === conversationId) {
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        if (headers[c]) obj[headers[c]] = normalizeCellOutput_(values[r][c]);
      }
      return { rowNumber: r + 1, headers: headers, obj: obj };
    }
  }
  return null;
}

function verifyConversationOwnership_(convRow, providedHash) {
  if (!convRow) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }
  var storedHash = String(convRow.obj.accessTokenHash || '').trim().toLowerCase();
  if (!storedHash || !CHAT_HASH_REGEX.test(storedHash) || !constantTimeEquals_(providedHash, storedHash)) {
    throw makeAppError_('FORBIDDEN', 'Unauthorized access to this conversation.');
  }
}

function writeConversationRowPatch_(sheet, rowInfo, patch) {
  var headers = rowInfo.headers;
  var rowValues = sheet.getRange(rowInfo.rowNumber, 1, 1, headers.length).getValues()[0];
  var keys = Object.keys(patch);
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var colIdx = headers.indexOf(key);
    if (colIdx >= 0) {
      rowValues[colIdx] = patch[key];
      rowInfo.obj[key] = patch[key];
    }
  }
  sheet.getRange(rowInfo.rowNumber, 1, 1, headers.length).setValues([rowValues]);
}

function buildMessagePreview_(text) {
  var singleLine = String(text || '').replace(/\s+/g, ' ').trim();
  if (singleLine.length <= CHAT_PREVIEW_LENGTH) return singleLine;
  return singleLine.slice(0, CHAT_PREVIEW_LENGTH - 1) + '…';
}

function createChatConversation_(ss, payload) {
  var convSheet = ensureChatSheet_(ss, SHEET_NAMES.CONVERSATIONS_STORE, CONVERSATIONS_STORE_HEADERS);
  var msgSheet = ensureChatSheet_(ss, SHEET_NAMES.MESSAGES_STORE, MESSAGES_STORE_HEADERS);

  var conversationId = requireSafeIdentifier_(payload.conversationId, 'conversationId', 120);
  var accessTokenHash = requireTokenHash_(payload.accessTokenHash);
  var rawCustomerId = payload.customerId === undefined || payload.customerId === null ? '' : String(payload.customerId).trim();
  var custSheet = null;
  var custRow = null;
  var customerMeta = null;

  if (rawCustomerId) {
    var safeCustomerId = requireSafeIdentifier_(rawCustomerId, 'customerId', 120);
    custSheet = ensureChatSheet_(ss, SHEET_NAMES.CUSTOMERS_STORE, CUSTOMERS_STORE_HEADERS);
    custRow = findCustomerRowById_(custSheet, safeCustomerId);
    if (!custRow) {
      throw makeAppError_('FORBIDDEN', 'Invalid customer account credentials.');
    }
    var storedAccHash = String(custRow.obj.credentialHash || '').trim().toLowerCase();
    var accStatus = String(custRow.obj.status || 'active').trim().toLowerCase();
    if (accStatus !== 'active' || !CHAT_HASH_REGEX.test(storedAccHash) || !constantTimeEquals_(accessTokenHash, storedAccHash)) {
      throw makeAppError_('FORBIDDEN', 'Invalid customer account credentials.');
    }
    customerMeta = {
      customerId: safeCustomerId,
      username: stripFormulaPrefix_(custRow.obj.username).trim(),
    };
  }

  var rawName = payload.customerName === undefined || payload.customerName === null ? '' : String(payload.customerName).trim();
  var customerName = rawName
    ? sanitizeChatText_(rawName, 'customerName', CHAT_MAX_NAME_LENGTH, 1)
    : ((customerMeta && customerMeta.username) ? customerMeta.username : 'زائر الصيدلية');
  var rawPhone = payload.customerPhone === undefined || payload.customerPhone === null ? '' : String(payload.customerPhone).trim();
  var customerPhone = rawPhone
    ? sanitizeChatText_(rawPhone, 'customerPhone', CHAT_MAX_PHONE_LENGTH, 6)
    : '';

  var existing = findConversationRow_(convSheet, conversationId);
  if (existing) {
    throw makeAppError_('CONFLICT', 'Conversation ID already exists.');
  }

  var initialMsgText = '';
  if (payload.initialMessage !== undefined && payload.initialMessage !== null && String(payload.initialMessage).trim() !== '') {
    initialMsgText = sanitizeChatText_(payload.initialMessage, 'initialMessage', CHAT_MAX_MESSAGE_LENGTH, 1);
  }
  var initialAttachment = null;
  if (payload.initialAttachment !== undefined && payload.initialAttachment !== null) {
    initialAttachment = resolveChatAttachmentSnapshot_(ss, payload.initialAttachment);
  }

  var hasInitialContent = Boolean(initialMsgText || initialAttachment);
  var nowIso = new Date().toISOString();
  var preview = hasInitialContent ? buildChatMessagePreview_(initialMsgText, initialAttachment, null) : '';
  var unreadForAdmin = hasInitialContent ? 1 : 0;

  var convValues = [
    conversationId,
    sanitizeFormulaText_(customerName),
    sanitizeFormulaText_(customerPhone),
    accessTokenHash,
    'pending',
    nowIso,
    nowIso,
    hasInitialContent ? nowIso : '',
    sanitizeFormulaText_(preview),
    unreadForAdmin,
    0,
  ];
  convSheet.appendRow(convValues);

  if (custSheet && custRow) {
    var ownedIds = parseConversationIdsJson_(custRow.obj.conversationIdsJson);
    if (ownedIds.indexOf(conversationId) === -1) {
      ownedIds.push(conversationId);
    }
    writeCustomerRowPatch_(custSheet, custRow, {
      conversationIdsJson: JSON.stringify(ownedIds),
      updatedAt: nowIso,
      lastSeenAt: nowIso,
    });
  }

  var initialMessageObj = null;
  if (hasInitialContent) {
    var clientMsgId = payload.clientMessageId ? requireSafeIdentifier_(payload.clientMessageId, 'clientMessageId', 120) : '';
    var msgId = clientMsgId ? 'msg-c-' + clientMsgId : 'msg-' + Utilities.getUuid().replace(/-/g, '').slice(0, 20);
    var encodedInitial = serializeChatEnvelope_(initialMsgText, initialAttachment, null);
    msgSheet.appendRow([
      msgId,
      conversationId,
      'customer',
      sanitizeFormulaText_(encodedInitial),
      nowIso,
      '',
      'sent',
    ]);
    initialMessageObj = {
      messageId: msgId,
      conversationId: conversationId,
      senderType: 'customer',
      messageText: initialMsgText,
      attachment: initialAttachment,
      whatsappAction: null,
      createdAt: nowIso,
      readAt: '',
      messageStatus: 'sent',
    };
  }

  return {
    conversation: formatConversationPublic_({
      conversationId: conversationId,
      customerName: customerName,
      customerPhone: customerPhone,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
      lastMessageAt: hasInitialContent ? nowIso : '',
      lastMessagePreview: preview,
      unreadForAdmin: unreadForAdmin,
      unreadForCustomer: 0,
    }, customerMeta),
    initialMessage: initialMessageObj,
  };
}

function listCustomerChatConversations_(ss, payload) {
  var convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSATIONS_STORE);
  if (!convSheet) return [];

  var items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) return [];
  if (items.length > 25) {
    throw makeAppError_('VALIDATION_ERROR', 'Cannot look up more than 25 conversations at once.');
  }

  var allRows = sheetToObjects(convSheet);
  var byId = {};
  for (var i = 0; i < allRows.length; i++) {
    var id = String(allRows[i].conversationId || '').trim();
    if (id) byId[id] = allRows[i];
  }

  var out = [];
  for (var j = 0; j < items.length; j++) {
    var entry = items[j];
    if (!entry || typeof entry !== 'object') continue;
    var reqId = String(entry.conversationId || '').trim();
    var reqHash = String(entry.accessTokenHash || '').trim().toLowerCase();
    if (!reqId || !CHAT_HASH_REGEX.test(reqHash)) continue;
    var row = byId[reqId];
    if (!row) continue;
    var storedHash = String(row.accessTokenHash || '').trim().toLowerCase();
    if (!storedHash || !CHAT_HASH_REGEX.test(storedHash)) continue;
    if (!constantTimeEquals_(reqHash, storedHash)) continue;
    out.push(formatConversationPublic_(row));
  }

  out.sort(function (a, b) {
    return String(b.lastMessageAt || b.updatedAt || b.createdAt).localeCompare(
      String(a.lastMessageAt || a.updatedAt || a.createdAt)
    );
  });
  return out;
}

function verifyCustomerChatConversation_(ss, payload) {
  var convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSATIONS_STORE);
  if (!convSheet) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }
  var conversationId = requireSafeIdentifier_(payload.conversationId, 'conversationId', 120);
  var accessTokenHash = requireTokenHash_(payload.accessTokenHash);
  var rowInfo = findConversationRow_(convSheet, conversationId);
  verifyConversationOwnership_(rowInfo, accessTokenHash);
  return { conversation: formatConversationPublic_(rowInfo.obj) };
}

function findMessageById_(msgSheet, conversationId, messageId) {
  var lastRow = msgSheet.getLastRow();
  var lastCol = msgSheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return null;

  var values = msgSheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) {
    return String(h === null || h === undefined ? '' : h).trim();
  });
  var msgIdCol = headers.indexOf('messageId');
  var convIdCol = headers.indexOf('conversationId');
  if (msgIdCol < 0 || convIdCol < 0) return null;

  for (var r = values.length - 1; r >= 1; r--) {
    var rowMsgId = String(values[r][msgIdCol] === null || values[r][msgIdCol] === undefined ? '' : values[r][msgIdCol]).trim();
    if (rowMsgId === messageId) {
      var rowConvId = String(values[r][convIdCol] === null || values[r][convIdCol] === undefined ? '' : values[r][convIdCol]).trim();
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        if (headers[c]) obj[headers[c]] = normalizeCellOutput_(values[r][c]);
      }
      return { rowNumber: r + 1, sameConversation: rowConvId === conversationId, obj: obj };
    }
  }
  return null;
}

function sendChatMessage_(ss, payload, senderType) {
  var convSheet = ensureChatSheet_(ss, SHEET_NAMES.CONVERSATIONS_STORE, CONVERSATIONS_STORE_HEADERS);
  var msgSheet = ensureChatSheet_(ss, SHEET_NAMES.MESSAGES_STORE, MESSAGES_STORE_HEADERS);

  var conversationId = requireSafeIdentifier_(payload.conversationId, 'conversationId', 120);
  var rowInfo = findConversationRow_(convSheet, conversationId);
  if (!rowInfo) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }

  if (senderType === 'customer') {
    var providedHash = requireTokenHash_(payload.accessTokenHash);
    verifyCustomerOwnershipOrAccount_(ss, rowInfo, providedHash);
    if (payload.whatsappAction !== undefined && payload.whatsappAction !== null) {
      throw makeAppError_('FORBIDDEN', 'Only pharmacists can send WhatsApp action buttons.');
    }
  }

  var rawMsgText = payload.messageText === undefined || payload.messageText === null ? '' : String(payload.messageText).trim();
  var messageText = rawMsgText
    ? sanitizeChatText_(rawMsgText, 'messageText', CHAT_MAX_MESSAGE_LENGTH, 1)
    : '';
  var attachment = null;
  if (payload.attachment !== undefined && payload.attachment !== null) {
    attachment = resolveChatAttachmentSnapshot_(ss, payload.attachment);
  }
  var whatsappAction = null;
  if (senderType === 'pharmacist' && payload.whatsappAction !== undefined && payload.whatsappAction !== null) {
    whatsappAction = validateWhatsAppAction_(payload.whatsappAction);
  }
  if (!messageText && !attachment && !whatsappAction) {
    throw makeAppError_('VALIDATION_ERROR', 'Message text, attachment, or WhatsApp action is required.');
  }

  var clientMsgId = payload.clientMessageId ? requireSafeIdentifier_(payload.clientMessageId, 'clientMessageId', 120) : '';
  var prefix = senderType === 'customer' ? 'msg-c-' : 'msg-p-';
  var msgId = clientMsgId ? prefix + clientMsgId : prefix + Utilities.getUuid().replace(/-/g, '').slice(0, 20);

  // Idempotency / duplicate-message check inside script lock.
  var existingMsg = findMessageById_(msgSheet, conversationId, msgId);
  if (existingMsg) {
    if (!existingMsg.sameConversation) {
      throw makeAppError_('CONFLICT', 'Message identifier already used.');
    }
    return {
      message: formatMessagePublic_(existingMsg.obj),
      conversation: formatConversationPublic_(rowInfo.obj),
      deduplicated: true,
    };
  }

  var nowIso = new Date().toISOString();
  var preview = buildChatMessagePreview_(messageText, attachment, whatsappAction);
  var encodedBody = serializeChatEnvelope_(messageText, attachment, whatsappAction);
  msgSheet.appendRow([
    msgId,
    conversationId,
    senderType,
    sanitizeFormulaText_(encodedBody),
    nowIso,
    '',
    'sent',
  ]);

  var nextStatus = senderType === 'customer' ? 'pending' : 'open';
  var unreadForAdmin = senderType === 'customer'
    ? toSafeInt_(rowInfo.obj.unreadForAdmin) + 1
    : 0;
  var unreadForCustomer = senderType === 'pharmacist'
    ? toSafeInt_(rowInfo.obj.unreadForCustomer) + 1
    : toSafeInt_(rowInfo.obj.unreadForCustomer);

  writeConversationRowPatch_(convSheet, rowInfo, {
    status: nextStatus,
    updatedAt: nowIso,
    lastMessageAt: nowIso,
    lastMessagePreview: sanitizeFormulaText_(preview),
    unreadForAdmin: unreadForAdmin,
    unreadForCustomer: unreadForCustomer,
  });

  return {
    message: {
      messageId: msgId,
      conversationId: conversationId,
      senderType: senderType,
      messageText: messageText,
      attachment: attachment,
      whatsappAction: whatsappAction,
      createdAt: nowIso,
      readAt: '',
      messageStatus: 'sent',
    },
    conversation: formatConversationPublic_(rowInfo.obj),
    deduplicated: false,
  };
}

function getChatMessages_(ss, payload, viewerRole) {
  var convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSATIONS_STORE);
  if (!convSheet) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }
  var conversationId = requireSafeIdentifier_(payload.conversationId, 'conversationId', 120);
  var rowInfo = findConversationRow_(convSheet, conversationId);
  if (!rowInfo) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }

  if (viewerRole === 'customer') {
    var providedHash = requireTokenHash_(payload.accessTokenHash);
    verifyCustomerOwnershipOrAccount_(ss, rowInfo, providedHash);
  }

  var msgSheet = ss.getSheetByName(SHEET_NAMES.MESSAGES_STORE);
  var limit = Math.max(1, Math.min(100, toSafeInt_(payload.limit) || 40));
  var before = String(payload.before || '').trim();

  var allMessages = [];
  if (msgSheet) {
    var rows = sheetToObjects(msgSheet);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (String(r.conversationId || '').trim() !== conversationId) continue;
      var formatted = formatMessagePublic_(r);
      if (before && formatted.createdAt >= before) continue;
      allMessages.push(formatted);
    }
  }

  allMessages.sort(function (a, b) {
    return a.createdAt.localeCompare(b.createdAt);
  });

  var hasMore = allMessages.length > limit;
  var slice = hasMore ? allMessages.slice(allMessages.length - limit) : allMessages;
  var nextBefore = hasMore && slice.length > 0 ? slice[0].createdAt : null;

  return {
    conversation: formatConversationPublic_(rowInfo.obj),
    messages: slice,
    hasMore: hasMore,
    nextBefore: nextBefore,
  };
}

function markChatRead_(ss, payload, readerRole) {
  var convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSATIONS_STORE);
  if (!convSheet) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }
  var conversationId = requireSafeIdentifier_(payload.conversationId, 'conversationId', 120);
  var rowInfo = findConversationRow_(convSheet, conversationId);
  if (!rowInfo) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }

  if (readerRole === 'customer') {
    var providedHash = requireTokenHash_(payload.accessTokenHash);
    verifyCustomerOwnershipOrAccount_(ss, rowInfo, providedHash);
  }

  var targetSender = readerRole === 'customer' ? 'pharmacist' : 'customer';
  var nowIso = new Date().toISOString();
  var markedCount = 0;

  var msgSheet = ss.getSheetByName(SHEET_NAMES.MESSAGES_STORE);
  if (msgSheet && msgSheet.getLastRow() >= 2 && msgSheet.getLastColumn() >= 1) {
    var range = msgSheet.getRange(1, 1, msgSheet.getLastRow(), msgSheet.getLastColumn());
    var values = range.getValues();
    var headers = values[0].map(function (h) {
      return String(h === null || h === undefined ? '' : h).trim();
    });
    var convCol = headers.indexOf('conversationId');
    var senderCol = headers.indexOf('senderType');
    var readAtCol = headers.indexOf('readAt');
    var statusCol = headers.indexOf('messageStatus');
    var changed = false;

    if (convCol >= 0 && senderCol >= 0 && readAtCol >= 0 && statusCol >= 0) {
      for (var r = 1; r < values.length; r++) {
        var rConv = String(values[r][convCol] || '').trim();
        var rSender = String(values[r][senderCol] || '').trim().toLowerCase();
        var rReadAt = String(values[r][readAtCol] || '').trim();
        if (rConv === conversationId && rSender === targetSender && !rReadAt) {
          values[r][readAtCol] = nowIso;
          values[r][statusCol] = 'read';
          changed = true;
          markedCount += 1;
        }
      }
      if (changed) {
        range.setValues(values);
      }
    }
  }

  var patch = { updatedAt: nowIso };
  if (readerRole === 'customer') {
    patch.unreadForCustomer = 0;
  } else {
    patch.unreadForAdmin = 0;
  }
  writeConversationRowPatch_(convSheet, rowInfo, patch);

  return {
    conversation: formatConversationPublic_(rowInfo.obj),
    markedCount: markedCount,
    readAt: nowIso,
  };
}

function adminListChatConversations_(ss, payload) {
  var convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSATIONS_STORE);
  if (!convSheet) {
    return {
      conversations: [],
      totalCount: 0,
      totalUnreadAdmin: 0,
      statusCounts: { open: 0, pending: 0, closed: 0 },
    };
  }

  var statusFilter = String(payload.status || '').trim().toLowerCase();
  var customerIdFilter = String(payload.customerId || '').trim();
  var search = String(payload.search || '').trim().toLowerCase();
  var limit = Math.max(1, Math.min(200, toSafeInt_(payload.limit) || 100));
  var offset = toSafeInt_(payload.offset);

  var customerMetaMap = buildCustomerIdByConversationMap_(ss);
  var rows = sheetToObjects(convSheet);
  var totalUnreadAdmin = 0;
  var statusCounts = { open: 0, pending: 0, closed: 0 };
  var filtered = [];

  for (var i = 0; i < rows.length; i++) {
    var rawConvId = String(rows[i].conversationId || '').trim();
    var meta = rawConvId ? customerMetaMap[rawConvId] : null;
    var conv = formatConversationPublic_(rows[i], meta);
    if (!conv.conversationId) continue;
    totalUnreadAdmin += conv.unreadForAdmin;
    statusCounts[conv.status] = (statusCounts[conv.status] || 0) + 1;

    if (customerIdFilter && conv.customerId !== customerIdFilter) continue;
    if (statusFilter && statusFilter !== 'all' && conv.status !== statusFilter) continue;
    if (search) {
      var hay = (
        conv.customerName +
        ' ' +
        conv.customerPhone +
        ' ' +
        (conv.customerId || '') +
        ' ' +
        conv.lastMessagePreview +
        ' ' +
        conv.conversationId
      ).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }
    filtered.push(conv);
  }

  filtered.sort(function (a, b) {
    return String(b.lastMessageAt || b.updatedAt || b.createdAt).localeCompare(
      String(a.lastMessageAt || a.updatedAt || a.createdAt)
    );
  });

  var page = filtered.slice(offset, offset + limit);
  return {
    conversations: page,
    totalCount: filtered.length,
    totalUnreadAdmin: totalUnreadAdmin,
    statusCounts: statusCounts,
  };
}

function adminSetChatStatus_(ss, payload) {
  var convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSATIONS_STORE);
  if (!convSheet) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }
  var conversationId = requireSafeIdentifier_(payload.conversationId, 'conversationId', 120);
  var nextStatus = String(payload.status || '').trim().toLowerCase();
  if (!CHAT_VALID_STATUSES[nextStatus]) {
    throw makeAppError_('VALIDATION_ERROR', 'Invalid conversation status.');
  }

  var rowInfo = findConversationRow_(convSheet, conversationId);
  if (!rowInfo) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }

  var nowIso = new Date().toISOString();
  writeConversationRowPatch_(convSheet, rowInfo, {
    status: nextStatus,
    updatedAt: nowIso,
  });

  var customerMetaMap = buildCustomerIdByConversationMap_(ss);
  return {
    conversation: formatConversationPublic_(rowInfo.obj, customerMetaMap[conversationId] || null),
  };
}

/* ============================================================================
 * Permanent Customer Account Operations (CustomersStore)
 * - Strictly stores SHA-256 credentialHash (never plaintext credential).
 * - Never exposes credentialHash in any API response.
 * ========================================================================== */

function listAccountConversations_(ss, custObj) {
  var convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSATIONS_STORE);
  if (!convSheet) return [];
  var customerId = String(custObj.customerId || '').trim();
  var username = stripFormulaPrefix_(custObj.username).trim();
  var ownedIds = parseConversationIdsJson_(custObj.conversationIdsJson);
  var ownedMap = {};
  for (var oi = 0; oi < ownedIds.length; oi++) ownedMap[ownedIds[oi]] = true;
  var storedHash = String(custObj.credentialHash || '').trim().toLowerCase();

  var rows = sheetToObjects(convSheet);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var cid = String(row.conversationId || '').trim();
    if (!cid) continue;
    var rowHash = String(row.accessTokenHash || '').trim().toLowerCase();
    var matches = Boolean(
      ownedMap[cid] ||
      (storedHash && CHAT_HASH_REGEX.test(storedHash) && rowHash && CHAT_HASH_REGEX.test(rowHash) && constantTimeEquals_(storedHash, rowHash))
    );
    if (!matches) continue;
    out.push(formatConversationPublic_(row, { customerId: customerId, username: username }));
  }
  out.sort(function (a, b) {
    return String(b.lastMessageAt || b.updatedAt || b.createdAt).localeCompare(
      String(a.lastMessageAt || a.updatedAt || a.createdAt)
    );
  });
  return out;
}

function createCustomerAccount_(ss, payload) {
  var custSheet = ensureChatSheet_(ss, SHEET_NAMES.CUSTOMERS_STORE, CUSTOMERS_STORE_HEADERS);
  var customerId = requireSafeIdentifier_(payload.customerId, 'customerId', 120);
  var credentialHash = requireTokenHash_(payload.credentialHash);
  var rawUsername = payload.username === undefined || payload.username === null ? '' : String(payload.username).trim();
  var username = rawUsername
    ? sanitizeChatText_(rawUsername, 'username', CHAT_MAX_USERNAME_LENGTH, 1)
    : '';

  var existing = findCustomerRowById_(custSheet, customerId);
  if (existing) {
    throw makeAppError_('CONFLICT', 'Customer account ID already exists.');
  }
  var nowIso = new Date().toISOString();
  custSheet.appendRow([
    customerId,
    sanitizeFormulaText_(username),
    credentialHash,
    'active',
    '[]',
    nowIso,
    nowIso,
    nowIso,
  ]);

  return {
    customer: formatCustomerPublic_({
      customerId: customerId,
      username: username,
      status: 'active',
      conversationIdsJson: '[]',
      createdAt: nowIso,
      updatedAt: nowIso,
      lastSeenAt: nowIso,
    }),
    conversations: [],
  };
}

function getCustomerAccount_(ss, payload) {
  var custSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS_STORE);
  if (!custSheet) {
    throw makeAppError_('FORBIDDEN', 'Invalid customer account credentials.');
  }
  var credentialHash = requireTokenHash_(payload.credentialHash);
  var custRow = findCustomerRowByCredentialHash_(custSheet, credentialHash);
  if (!custRow || String(custRow.obj.status || 'active').trim().toLowerCase() !== 'active') {
    throw makeAppError_('FORBIDDEN', 'Invalid customer account credentials.');
  }
  return {
    customer: formatCustomerPublic_(custRow.obj),
    conversations: listAccountConversations_(ss, custRow.obj),
  };
}

function updateCustomerUsername_(ss, payload) {
  var custSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS_STORE);
  if (!custSheet) {
    throw makeAppError_('FORBIDDEN', 'Invalid customer account credentials.');
  }
  var credentialHash = requireTokenHash_(payload.credentialHash);
  var custRow = findCustomerRowByCredentialHash_(custSheet, credentialHash);
  if (!custRow || String(custRow.obj.status || 'active').trim().toLowerCase() !== 'active') {
    throw makeAppError_('FORBIDDEN', 'Invalid customer account credentials.');
  }
  var rawUsername = payload.username === undefined || payload.username === null ? '' : String(payload.username).trim();
  var username = rawUsername
    ? sanitizeChatText_(rawUsername, 'username', CHAT_MAX_USERNAME_LENGTH, 1)
    : '';
  var nowIso = new Date().toISOString();

  writeCustomerRowPatch_(custSheet, custRow, {
    username: sanitizeFormulaText_(username),
    updatedAt: nowIso,
    lastSeenAt: nowIso,
  });

  // Sync display name on owned conversations for the pharmacist inbox
  var convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSATIONS_STORE);
  if (convSheet) {
    var ownedIds = parseConversationIdsJson_(custRow.obj.conversationIdsJson);
    var displayName = username || 'زائر الصيدلية';
    for (var i = 0; i < ownedIds.length; i++) {
      var convRow = findConversationRow_(convSheet, ownedIds[i]);
      if (convRow) {
        writeConversationRowPatch_(convSheet, convRow, {
          customerName: sanitizeFormulaText_(displayName),
          updatedAt: nowIso,
        });
      }
    }
  }

  return {
    customer: formatCustomerPublic_(custRow.obj),
    conversations: listAccountConversations_(ss, custRow.obj),
  };
}

function verifyCustomerAccount_(ss, payload) {
  var custSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS_STORE);
  if (!custSheet) {
    throw makeAppError_('FORBIDDEN', 'Invalid recovery credentials.');
  }
  var customerId = requireSafeIdentifier_(payload.customerId, 'customerId', 120);
  var credentialHash = requireTokenHash_(payload.credentialHash);
  var custRow = findCustomerRowById_(custSheet, customerId);
  if (!custRow) {
    throw makeAppError_('FORBIDDEN', 'Invalid recovery credentials.');
  }
  var storedHash = String(custRow.obj.credentialHash || '').trim().toLowerCase();
  var status = String(custRow.obj.status || 'active').trim().toLowerCase();
  if (status !== 'active' || !CHAT_HASH_REGEX.test(storedHash) || !constantTimeEquals_(credentialHash, storedHash)) {
    throw makeAppError_('FORBIDDEN', 'Invalid recovery credentials.');
  }
  return {
    customer: formatCustomerPublic_(custRow.obj),
    conversations: listAccountConversations_(ss, custRow.obj),
  };
}

function linkLegacyConversation_(ss, payload) {
  var custSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS_STORE);
  if (!custSheet) {
    throw makeAppError_('FORBIDDEN', 'Invalid customer account credentials.');
  }
  var accountHash = requireTokenHash_(payload.credentialHash);
  var custRow = findCustomerRowByCredentialHash_(custSheet, accountHash);
  if (!custRow || String(custRow.obj.status || 'active').trim().toLowerCase() !== 'active') {
    throw makeAppError_('FORBIDDEN', 'Invalid customer account credentials.');
  }

  var convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSATIONS_STORE);
  if (!convSheet) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }
  var conversationId = requireSafeIdentifier_(payload.conversationId, 'conversationId', 120);
  var legacyHash = requireTokenHash_(payload.legacyAccessTokenHash);
  var convRow = findConversationRow_(convSheet, conversationId);
  if (!convRow) {
    throw makeAppError_('NOT_FOUND', 'Conversation not found.');
  }
  var convStoredHash = String(convRow.obj.accessTokenHash || '').trim().toLowerCase();
  var ownsByLegacy = Boolean(convStoredHash && CHAT_HASH_REGEX.test(convStoredHash) && constantTimeEquals_(legacyHash, convStoredHash));
  var ownsByAccount = Boolean(convStoredHash && CHAT_HASH_REGEX.test(convStoredHash) && constantTimeEquals_(accountHash, convStoredHash));
  if (!ownsByLegacy && !ownsByAccount) {
    throw makeAppError_('FORBIDDEN', 'Unauthorized access to this conversation.');
  }

  var ownedIds = parseConversationIdsJson_(custRow.obj.conversationIdsJson);
  var alreadyLinked = ownedIds.indexOf(conversationId) >= 0;
  var nowIso = new Date().toISOString();
  if (!alreadyLinked) {
    ownedIds.push(conversationId);
    writeCustomerRowPatch_(custSheet, custRow, {
      conversationIdsJson: JSON.stringify(ownedIds),
      updatedAt: nowIso,
      lastSeenAt: nowIso,
    });
  }

  var username = stripFormulaPrefix_(custRow.obj.username).trim();
  if (username && stripFormulaPrefix_(convRow.obj.customerName).trim() === 'زائر الصيدلية') {
    writeConversationRowPatch_(convSheet, convRow, {
      customerName: sanitizeFormulaText_(username),
      updatedAt: nowIso,
    });
  }

  return {
    linked: true,
    alreadyLinked: alreadyLinked,
    customer: formatCustomerPublic_(custRow.obj),
    conversation: formatConversationPublic_(convRow.obj, {
      customerId: String(custRow.obj.customerId || '').trim(),
      username: username,
    }),
  };
}

function adminListCustomers_(ss, payload) {
  var custSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS_STORE);
  if (!custSheet) {
    return { customers: [], totalCount: 0 };
  }
  var search = String(payload.search || '').trim().toLowerCase();
  var limit = Math.max(1, Math.min(200, toSafeInt_(payload.limit) || 100));
  var offset = toSafeInt_(payload.offset);

  var convById = {};
  var convSheet = ss.getSheetByName(SHEET_NAMES.CONVERSATIONS_STORE);
  if (convSheet) {
    var convRows = sheetToObjects(convSheet);
    for (var ci = 0; ci < convRows.length; ci++) {
      var cid = String(convRows[ci].conversationId || '').trim();
      if (cid) convById[cid] = convRows[ci];
    }
  }

  var rows = sheetToObjects(custSheet);
  var filtered = [];
  for (var i = 0; i < rows.length; i++) {
    var pub = formatCustomerPublic_(rows[i]);
    if (!pub.customerId) continue;
    var unreadForAdmin = 0;
    var lastMessageAt = '';
    var validConvCount = 0;
    for (var j = 0; j < pub.conversationIds.length; j++) {
      var cRow = convById[pub.conversationIds[j]];
      if (!cRow) continue;
      validConvCount += 1;
      unreadForAdmin += toSafeInt_(cRow.unreadForAdmin);
      var cLast = String(cRow.lastMessageAt || cRow.updatedAt || cRow.createdAt || '');
      if (cLast && cLast > lastMessageAt) lastMessageAt = cLast;
    }
    if (search) {
      var hay = (pub.customerId + ' ' + pub.username + ' ' + pub.conversationIds.join(' ')).toLowerCase();
      if (hay.indexOf(search) === -1) continue;
    }
    filtered.push({
      customerId: pub.customerId,
      username: pub.username,
      status: pub.status,
      conversationIds: pub.conversationIds,
      conversationCount: validConvCount,
      unreadForAdmin: unreadForAdmin,
      lastMessageAt: lastMessageAt,
      createdAt: pub.createdAt,
      updatedAt: pub.updatedAt,
      lastSeenAt: pub.lastSeenAt,
    });
  }

  filtered.sort(function (a, b) {
    return String(b.lastMessageAt || b.lastSeenAt || b.updatedAt || b.createdAt).localeCompare(
      String(a.lastMessageAt || a.lastSeenAt || a.updatedAt || a.createdAt)
    );
  });

  return {
    customers: filtered.slice(offset, offset + limit),
    totalCount: filtered.length,
  };
}

/* ============================================================================
 * Additive WhatsApp Pending Orders, Extended Order Status, Gift Points Ledger
 * & Admin Customer Profile Helpers (preserves all existing sheet headers)
 * ========================================================================== */

var VALID_ORDER_WORKFLOW_STATUSES = {
  'new': true,
  awaiting_confirmation: true,
  pending: true,
  confirmed: true,
  preparing: true,
  ready: true,
  delivered: true,
  cancelled: true,
};

function parseJsonObjectSafe_(raw) {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  try {
    var parsed = JSON.parse(String(raw));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    return {};
  } catch (err) {
    return {};
  }
}

function getOrCreateAdditiveSheet_(ss, sheetName, expectedHeaders) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
  }
  return sheet;
}

function getOrderMetaMap_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.ORDER_META_STORE);
  var out = {};
  if (!sheet) return out;
  var rows = sheetToObjects(sheet);
  for (var i = 0; i < rows.length; i++) {
    var oid = String(rows[i].orderId || '').trim();
    if (!oid) continue;
    out[oid] = {
      orderId: oid,
      customerId: String(rows[i].customerId || '').trim(),
      idempotencyKey: String(rows[i].idempotencyKey || '').trim(),
      source: String(rows[i].source || 'checkout').trim(),
      whatsappMessage: stripFormulaPrefix_(rows[i].whatsappMessage || ''),
      workflowStatus: String(rows[i].workflowStatus || '').trim(),
      hasHiddenPriceItems: String(rows[i].hasHiddenPriceItems || '').toLowerCase() === 'true',
      updatedAt: String(rows[i].updatedAt || '').trim(),
      createdAt: String(rows[i].createdAt || '').trim(),
    };
  }
  return out;
}

function findCustomerByCredentialHashOptional_(ss, credentialHash) {
  var cleanHash = String(credentialHash || '').trim().toLowerCase();
  if (!cleanHash || cleanHash.length < 32) return null;
  var custSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS_STORE);
  if (!custSheet) return null;
  var rows = sheetToObjects(custSheet);
  for (var i = 0; i < rows.length; i++) {
    var storedHash = String(rows[i].credentialHash || '').trim().toLowerCase();
    var accStatus = String(rows[i].status || 'active').trim().toLowerCase();
    if (accStatus === 'active' && storedHash && CHAT_HASH_REGEX.test(storedHash) && constantTimeEquals_(storedHash, cleanHash)) {
      return rows[i];
    }
  }
  return null;
}

function readGiftPointsRows_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.GIFT_POINTS_STORE);
  if (!sheet) return [];
  var rows = sheetToObjects(sheet);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var eid = String(r.entryId || '').trim();
    if (!eid) continue;
    var pts = Number(r.points);
    out.push({
      entryId: eid,
      customerId: String(r.customerId || '').trim(),
      orderId: String(r.orderId || '').trim(),
      sourceType: String(r.sourceType || 'product').trim() === 'offer' ? 'offer' : 'product',
      sourceId: String(r.sourceId || '').trim(),
      sourceName: stripFormulaPrefix_(r.sourceName || ''),
      points: isFinite(pts) && pts >= 0 ? Math.round(pts) : 0,
      approvalStatus: String(r.approvalStatus || 'refused').trim() === 'approved' ? 'approved' : 'refused',
      notes: stripFormulaPrefix_(r.notes || ''),
      decidedBy: stripFormulaPrefix_(r.decidedBy || ''),
      decidedAt: String(r.decidedAt || '').trim(),
      createdAt: String(r.createdAt || '').trim(),
    });
  }
  return out;
}

function buildCustomerGiftPointsSummary_(ss, customerId) {
  var all = readGiftPointsRows_(ss);
  var records = [];
  var balance = 0;
  var totalAwarded = 0;
  var totalRefused = 0;
  for (var i = 0; i < all.length; i++) {
    if (all[i].customerId !== customerId) continue;
    records.push(all[i]);
    if (all[i].approvalStatus === 'approved') {
      balance += all[i].points;
      totalAwarded += all[i].points;
    } else {
      totalRefused += all[i].points;
    }
  }
  records.sort(function (a, b) {
    return String(b.decidedAt || b.createdAt).localeCompare(String(a.decidedAt || a.createdAt));
  });
  return {
    customerId: customerId,
    balance: balance,
    totalAwarded: totalAwarded,
    totalRefused: totalRefused,
    records: records,
  };
}

function formatEnrichedOrder_(orderRow, itemsByOrder, metaByOrder, gpByOrder) {
  var oid = String(orderRow.id || '').trim();
  var meta = metaByOrder[oid] || null;
  var itemsRaw = itemsByOrder[oid] || [];
  var mappedItems = [];
  for (var i = 0; i < itemsRaw.length; i++) {
    var it = itemsRaw[i];
    var qty = toSafeInt_(it.quantity) || 1;
    var priceNum = Number(it.price);
    var safePrice = isFinite(priceNum) && priceNum >= 0 ? Math.round(priceNum * 100) / 100 : 0;
    mappedItems.push({
      productId: String(it.productId || '').trim(),
      nameAr: stripFormulaPrefix_(it.productName || ''),
      nameEn: stripFormulaPrefix_(it.productName || ''),
      brand: '',
      price: safePrice,
      quantity: qty,
      image: '',
    });
  }
  var totalNum = Number(orderRow.total);
  var safeTotal = isFinite(totalNum) && totalNum >= 0 ? Math.round(totalNum * 100) / 100 : 0;
  var statusRaw = (meta && meta.workflowStatus) ? meta.workflowStatus : String(orderRow.status || 'new').trim().toLowerCase();
  if (!VALID_ORDER_WORKFLOW_STATUSES[statusRaw]) statusRaw = 'new';
  return {
    id: oid,
    orderNumber: oid,
    createdAt: String(orderRow.createdAt || (meta ? meta.createdAt : '') || '').trim(),
    customerName: stripFormulaPrefix_(orderRow.customerName || ''),
    phone: stripFormulaPrefix_(orderRow.phone || ''),
    address: stripFormulaPrefix_(orderRow.address || ''),
    notes: stripFormulaPrefix_(orderRow.notes || ''),
    deliveryMethod: String(orderRow.address || '').indexOf('استلام') !== -1 ? 'pickup' : 'delivery',
    paymentMethod: 'cod',
    items: mappedItems,
    subtotal: safeTotal,
    deliveryFee: 0,
    total: safeTotal,
    status: statusRaw,
    isDemo: false,
    customerId: meta ? meta.customerId : '',
    source: meta && meta.source === 'whatsapp' ? 'whatsapp' : 'checkout',
    whatsappMessage: meta ? meta.whatsappMessage : '',
    hasHiddenPriceItems: meta ? meta.hasHiddenPriceItems : false,
    idempotencyKey: meta ? meta.idempotencyKey : oid,
    giftPointsRecords: gpByOrder[oid] || [],
  };
}

function buildItemsByOrderMap_(ss) {
  var itemsSheet = ss.getSheetByName(SHEET_NAMES.ORDER_ITEMS);
  var map = {};
  if (!itemsSheet) return map;
  var rows = sheetToObjects(itemsSheet);
  for (var i = 0; i < rows.length; i++) {
    var oid = String(rows[i].orderId || '').trim();
    if (!oid) continue;
    if (!map[oid]) map[oid] = [];
    map[oid].push(rows[i]);
  }
  return map;
}

function buildGiftPointsByOrderMap_(ss) {
  var rows = readGiftPointsRows_(ss);
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    var oid = rows[i].orderId;
    if (!oid) continue;
    if (!map[oid]) map[oid] = [];
    map[oid].push(rows[i]);
  }
  return map;
}

function createWhatsAppOrder_(ss, payload) {
  var idempotencyKey = requireSafeIdentifier_(payload.idempotencyKey, 'idempotencyKey', 80);
  var metaSheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.ORDER_META_STORE, ORDER_META_STORE_HEADERS);
  var ordersSheet = requireSheet_(ss, SHEET_NAMES.ORDERS);
  var itemsSheet = requireSheet_(ss, SHEET_NAMES.ORDER_ITEMS);
  var productsSheet = requireSheet_(ss, SHEET_NAMES.PRODUCTS);

  var ordersHeaderInfo = getSheetHeaders_(ordersSheet);
  var itemsHeaderInfo = getSheetHeaders_(itemsSheet);
  var metaHeaderInfo = getSheetHeaders_(metaSheet);

  // Verify optional customer account via credentialHash (never trust raw customerId!)
  var linkedCustomer = null;
  if (payload.credentialHash) {
    linkedCustomer = findCustomerByCredentialHashOptional_(ss, payload.credentialHash);
    if (!linkedCustomer) {
      throw makeAppError_('FORBIDDEN', 'Customer account credential is invalid.');
    }
  }
  var verifiedCustomerId = linkedCustomer ? String(linkedCustomer.customerId || '').trim() : '';

  // Idempotency check BEFORE mutating anything
  var existingMetaRows = sheetToObjects(metaSheet);
  for (var em = 0; em < existingMetaRows.length; em++) {
    if (String(existingMetaRows[em].idempotencyKey || '').trim() === idempotencyKey) {
      var existingId = String(existingMetaRows[em].orderId || '').trim();
      var existingOrders = sheetToObjects(ordersSheet);
      var existingRow = null;
      for (var eo = 0; eo < existingOrders.length; eo++) {
        if (String(existingOrders[eo].id || '').trim() === existingId) {
          existingRow = existingOrders[eo];
          break;
        }
      }
      if (existingRow) {
        return {
          deduplicated: true,
          order: formatEnrichedOrder_(
            existingRow,
            buildItemsByOrderMap_(ss),
            getOrderMetaMap_(ss),
            buildGiftPointsByOrderMap_(ss)
          ),
        };
      }
    }
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw makeAppError_('VALIDATION_ERROR', 'Order must include at least one product.');
  }
  if (payload.items.length > 50) {
    throw makeAppError_('VALIDATION_ERROR', 'Order cannot exceed 50 items.');
  }

  // Aggregate & verify every product strictly from server Products sheet + productMeta
  var qtyByProduct = {};
  var productOrder = [];
  for (var i = 0; i < payload.items.length; i++) {
    var ri = payload.items[i];
    if (!ri || typeof ri !== 'object' || Array.isArray(ri)) {
      throw makeAppError_('VALIDATION_ERROR', 'Invalid order item.');
    }
    var pid = requireSafeIdentifier_(ri.productId, 'items[' + i + '].productId', 120);
    var qty = requireNonNegativeInteger_(ri.quantity, 'items[' + i + '].quantity');
    if (qty < 1 || qty > 99) {
      throw makeAppError_('VALIDATION_ERROR', 'Item quantity must be between 1 and 99.');
    }
    if (!Object.prototype.hasOwnProperty.call(qtyByProduct, pid)) {
      qtyByProduct[pid] = qty;
      productOrder.push(pid);
    } else {
      qtyByProduct[pid] = Math.min(99, qtyByProduct[pid] + qty);
    }
  }

  var allProducts = sheetToObjects(productsSheet);
  var prodById = {};
  for (var p = 0; p < allProducts.length; p++) {
    var pRowId = String(allProducts[p].id || '').trim();
    if (pRowId && isActiveFlag_(allProducts[p].active)) {
      prodById[pRowId] = allProducts[p];
    }
  }

  var settingsMap = readSettingsRawMap_(ss);
  var prodMetaMap = parseJsonObjectSafe_(settingsMap.productMeta);
  var currencyAr = String(settingsMap.currencyAr || settingsMap.currency || 'د.ل').trim();
  var pharmacyTitle = String(settingsMap.nameAr || settingsMap.storeNameAr || 'صيدلية البسمة المركزية').trim();

  var resolvedItems = [];
  var serverTotal = 0;
  var hasHiddenPriceItems = false;

  for (var idx = 0; idx < productOrder.length; idx++) {
    var prodId = productOrder[idx];
    var prod = prodById[prodId];
    if (!prod) {
      throw makeAppError_('NOT_FOUND', 'Product "' + prodId + '" is not active or does not exist.');
    }
    var pMeta = (prodMetaMap && typeof prodMetaMap[prodId] === 'object' && prodMetaMap[prodId]) ? prodMetaMap[prodId] : {};
    var priceVisible = pMeta.priceVisible === undefined ? true : Boolean(pMeta.priceVisible);
    var rawUnitPrice = Number(prod.price);
    var unitPrice = (isFinite(rawUnitPrice) && rawUnitPrice >= 0) ? Math.round(rawUnitPrice * 100) / 100 : 0;
    var itemQty = qtyByProduct[prodId];
    if (!priceVisible) {
      hasHiddenPriceItems = true;
    }
    var displayUnitPrice = priceVisible ? unitPrice : 0;
    var lineSubtotal = Math.round(displayUnitPrice * itemQty * 100) / 100;
    serverTotal = Math.round((serverTotal + lineSubtotal) * 100) / 100;
    resolvedItems.push({
      productId: prodId,
      name: stripFormulaPrefix_(prod.name || prodId),
      quantity: itemQty,
      unitPrice: displayUnitPrice,
      subtotal: lineSubtotal,
      priceVisible: priceVisible,
    });
  }

  // Build authoritative WhatsApp message preserving hidden price honesty
  var msgLines = [
    '🟢 طلب منتجات – ' + pharmacyTitle,
    '',
    '📦 المنتجات المطلوبة:',
    '',
  ];
  for (var m = 0; m < resolvedItems.length; m++) {
    var riObj = resolvedItems[m];
    msgLines.push((m + 1) + '. ' + riObj.name);
    msgLines.push('   الكمية: ' + riObj.quantity);
    if (riObj.priceVisible) {
      msgLines.push('   سعر الوحدة: ' + riObj.unitPrice + ' ' + currencyAr);
      msgLines.push('   الإجمالي: ' + riObj.subtotal + ' ' + currencyAr);
    } else {
      msgLines.push('   السعر: السعر عند الاستفسار');
    }
    msgLines.push('');
  }
  msgLines.push('━━━━━━━━━━━━');
  if (hasHiddenPriceItems) {
    msgLines.push('💰 الإجمالي التقديري للمنتجات الظاهرة: ' + serverTotal + ' ' + currencyAr + ' (يُستكمل التسعير مع الصيدلي)');
  } else {
    msgLines.push('💰 إجمالي المنتجات: ' + serverTotal + ' ' + currencyAr);
  }
  var whatsappMessage = msgLines.join('\n');

  var nowIso = new Date().toISOString();
  var orderId = idempotencyKey;
  var customerName = (linkedCustomer && stripFormulaPrefix_(linkedCustomer.username || '').trim())
    ? stripFormulaPrefix_(linkedCustomer.username).trim()
    : 'طلب واتساب';

  // Write to existing Orders sheet preserving exact headers
  var orderRowArr = new Array(ordersHeaderInfo.headers.length);
  for (var oc = 0; oc < orderRowArr.length; oc++) orderRowArr[oc] = '';
  if (ordersHeaderInfo.indexByName.id !== undefined) orderRowArr[ordersHeaderInfo.indexByName.id] = orderId;
  if (ordersHeaderInfo.indexByName.customerName !== undefined) orderRowArr[ordersHeaderInfo.indexByName.customerName] = sanitizeFormulaText_(customerName);
  if (ordersHeaderInfo.indexByName.phone !== undefined) orderRowArr[ordersHeaderInfo.indexByName.phone] = '';
  if (ordersHeaderInfo.indexByName.address !== undefined) orderRowArr[ordersHeaderInfo.indexByName.address] = 'طلب عبر واتساب (بانتظار التأكيد)';
  if (ordersHeaderInfo.indexByName.total !== undefined) orderRowArr[ordersHeaderInfo.indexByName.total] = serverTotal;
  if (ordersHeaderInfo.indexByName.status !== undefined) orderRowArr[ordersHeaderInfo.indexByName.status] = 'awaiting_confirmation';
  if (ordersHeaderInfo.indexByName.notes !== undefined) orderRowArr[ordersHeaderInfo.indexByName.notes] = sanitizeFormulaText_(verifiedCustomerId ? ('whatsapp:' + verifiedCustomerId) : 'whatsapp:anonymous');
  if (ordersHeaderInfo.indexByName.createdAt !== undefined) orderRowArr[ordersHeaderInfo.indexByName.createdAt] = nowIso;
  ordersSheet.appendRow(orderRowArr);

  // Write each line item to existing OrderItems sheet
  for (var li = 0; li < resolvedItems.length; li++) {
    var lineItem = resolvedItems[li];
    var itemRowArr = new Array(itemsHeaderInfo.headers.length);
    for (var ic = 0; ic < itemRowArr.length; ic++) itemRowArr[ic] = '';
    var itemId = orderId + '-i' + (li + 1);
    if (itemsHeaderInfo.indexByName.id !== undefined) itemRowArr[itemsHeaderInfo.indexByName.id] = itemId;
    if (itemsHeaderInfo.indexByName.orderId !== undefined) itemRowArr[itemsHeaderInfo.indexByName.orderId] = orderId;
    if (itemsHeaderInfo.indexByName.productId !== undefined) itemRowArr[itemsHeaderInfo.indexByName.productId] = lineItem.productId;
    if (itemsHeaderInfo.indexByName.productName !== undefined) itemRowArr[itemsHeaderInfo.indexByName.productName] = sanitizeFormulaText_(lineItem.name);
    if (itemsHeaderInfo.indexByName.quantity !== undefined) itemRowArr[itemsHeaderInfo.indexByName.quantity] = lineItem.quantity;
    if (itemsHeaderInfo.indexByName.price !== undefined) itemRowArr[itemsHeaderInfo.indexByName.price] = lineItem.unitPrice;
    if (itemsHeaderInfo.indexByName.subtotal !== undefined) itemRowArr[itemsHeaderInfo.indexByName.subtotal] = lineItem.subtotal;
    itemsSheet.appendRow(itemRowArr);
  }

  // Write linkage metadata to additive OrderMetaStore sheet
  var metaRowArr = new Array(metaHeaderInfo.headers.length);
  for (var mc = 0; mc < metaRowArr.length; mc++) metaRowArr[mc] = '';
  if (metaHeaderInfo.indexByName.orderId !== undefined) metaRowArr[metaHeaderInfo.indexByName.orderId] = orderId;
  if (metaHeaderInfo.indexByName.customerId !== undefined) metaRowArr[metaHeaderInfo.indexByName.customerId] = verifiedCustomerId;
  if (metaHeaderInfo.indexByName.idempotencyKey !== undefined) metaRowArr[metaHeaderInfo.indexByName.idempotencyKey] = idempotencyKey;
  if (metaHeaderInfo.indexByName.source !== undefined) metaRowArr[metaHeaderInfo.indexByName.source] = 'whatsapp';
  if (metaHeaderInfo.indexByName.whatsappMessage !== undefined) metaRowArr[metaHeaderInfo.indexByName.whatsappMessage] = sanitizeFormulaText_(whatsappMessage);
  if (metaHeaderInfo.indexByName.workflowStatus !== undefined) metaRowArr[metaHeaderInfo.indexByName.workflowStatus] = 'awaiting_confirmation';
  if (metaHeaderInfo.indexByName.hasHiddenPriceItems !== undefined) metaRowArr[metaHeaderInfo.indexByName.hasHiddenPriceItems] = hasHiddenPriceItems ? 'true' : 'false';
  if (metaHeaderInfo.indexByName.updatedAt !== undefined) metaRowArr[metaHeaderInfo.indexByName.updatedAt] = nowIso;
  if (metaHeaderInfo.indexByName.createdAt !== undefined) metaRowArr[metaHeaderInfo.indexByName.createdAt] = nowIso;
  metaSheet.appendRow(metaRowArr);

  var freshOrderRow = {
    id: orderId,
    customerName: customerName,
    phone: '',
    address: 'طلب عبر واتساب (بانتظار التأكيد)',
    total: serverTotal,
    status: 'awaiting_confirmation',
    notes: verifiedCustomerId ? ('whatsapp:' + verifiedCustomerId) : 'whatsapp:anonymous',
    createdAt: nowIso,
  };

  return {
    deduplicated: false,
    whatsappMessage: whatsappMessage,
    order: formatEnrichedOrder_(
      freshOrderRow,
      buildItemsByOrderMap_(ss),
      getOrderMetaMap_(ss),
      buildGiftPointsByOrderMap_(ss)
    ),
  };
}

function listCustomerOrders_(ss, payload) {
  var cust = findCustomerByCredentialHashOptional_(ss, payload.credentialHash);
  if (!cust) {
    throw makeAppError_('FORBIDDEN', 'Customer account credential is invalid.');
  }
  var customerId = String(cust.customerId || '').trim();
  var ordersSheet = ss.getSheetByName(SHEET_NAMES.ORDERS);
  if (!ordersSheet) return { orders: [] };
  var allOrders = sheetToObjects(ordersSheet);
  var itemsByOrder = buildItemsByOrderMap_(ss);
  var metaByOrder = getOrderMetaMap_(ss);
  var gpByOrder = buildGiftPointsByOrderMap_(ss);

  var out = [];
  for (var i = 0; i < allOrders.length; i++) {
    var oid = String(allOrders[i].id || '').trim();
    var meta = metaByOrder[oid];
    if (!meta || meta.customerId !== customerId) continue;
    out.push(formatEnrichedOrder_(allOrders[i], itemsByOrder, metaByOrder, gpByOrder));
  }
  out.sort(function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
  return { orders: out };
}

function listAdminOrdersEnriched_(ss, payload) {
  var ordersSheet = ss.getSheetByName(SHEET_NAMES.ORDERS);
  if (!ordersSheet) return { orders: [] };
  var allOrders = sheetToObjects(ordersSheet);
  var itemsByOrder = buildItemsByOrderMap_(ss);
  var metaByOrder = getOrderMetaMap_(ss);
  var gpByOrder = buildGiftPointsByOrderMap_(ss);
  var filterCustomerId = payload && payload.customerId ? String(payload.customerId).trim() : '';

  var out = [];
  for (var i = 0; i < allOrders.length; i++) {
    var enriched = formatEnrichedOrder_(allOrders[i], itemsByOrder, metaByOrder, gpByOrder);
    if (filterCustomerId && enriched.customerId !== filterCustomerId) continue;
    out.push(enriched);
  }
  out.sort(function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
  return { orders: out };
}

function updateOrderWorkflowStatus_(ss, payload) {
  var orderId = requireSafeIdentifier_(payload.orderId || payload.id, 'orderId', 120);
  var nextStatus = String(payload.status || '').trim().toLowerCase();
  if (!VALID_ORDER_WORKFLOW_STATUSES[nextStatus]) {
    throw makeAppError_('VALIDATION_ERROR', 'Invalid order status "' + nextStatus + '".');
  }

  var ordersSheet = requireSheet_(ss, SHEET_NAMES.ORDERS);
  var ordersHeaderInfo = getSheetHeaders_(ordersSheet);
  var idCol = ordersHeaderInfo.indexByName.id;
  var statusCol = ordersHeaderInfo.indexByName.status;
  if (idCol === undefined || statusCol === undefined) {
    throw makeAppError_('SCHEMA_MISMATCH', 'Orders sheet missing id or status column.');
  }
  var rowIndex = findRowIndexByColumnValueStrict_(ordersSheet, idCol, orderId);
  if (rowIndex === -1) {
    throw makeAppError_('NOT_FOUND', 'Order not found.');
  }
  var nowIso = new Date().toISOString();
  ordersSheet.getRange(rowIndex, statusCol + 1).setValue(nextStatus);

  var metaSheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.ORDER_META_STORE, ORDER_META_STORE_HEADERS);
  var metaHeaderInfo = getSheetHeaders_(metaSheet);
  var metaRowIdx = findRowIndexByColumnValueStrict_(metaSheet, metaHeaderInfo.indexByName.orderId, orderId);
  if (metaRowIdx !== -1) {
    if (metaHeaderInfo.indexByName.workflowStatus !== undefined) {
      metaSheet.getRange(metaRowIdx, metaHeaderInfo.indexByName.workflowStatus + 1).setValue(nextStatus);
    }
    if (metaHeaderInfo.indexByName.updatedAt !== undefined) {
      metaSheet.getRange(metaRowIdx, metaHeaderInfo.indexByName.updatedAt + 1).setValue(nowIso);
    }
  } else {
    var mArr = new Array(metaHeaderInfo.headers.length);
    for (var mi = 0; mi < mArr.length; mi++) mArr[mi] = '';
    if (metaHeaderInfo.indexByName.orderId !== undefined) mArr[metaHeaderInfo.indexByName.orderId] = orderId;
    if (metaHeaderInfo.indexByName.idempotencyKey !== undefined) mArr[metaHeaderInfo.indexByName.idempotencyKey] = orderId;
    if (metaHeaderInfo.indexByName.source !== undefined) mArr[metaHeaderInfo.indexByName.source] = 'checkout';
    if (metaHeaderInfo.indexByName.workflowStatus !== undefined) mArr[metaHeaderInfo.indexByName.workflowStatus] = nextStatus;
    if (metaHeaderInfo.indexByName.updatedAt !== undefined) mArr[metaHeaderInfo.indexByName.updatedAt] = nowIso;
    if (metaHeaderInfo.indexByName.createdAt !== undefined) mArr[metaHeaderInfo.indexByName.createdAt] = nowIso;
    metaSheet.appendRow(mArr);
  }

  return { orderId: orderId, status: nextStatus, updatedAt: nowIso };
}

function listCustomerGiftPoints_(ss, payload) {
  var cust = findCustomerByCredentialHashOptional_(ss, payload.credentialHash);
  if (!cust) {
    throw makeAppError_('FORBIDDEN', 'Customer account credential is invalid.');
  }
  return buildCustomerGiftPointsSummary_(ss, String(cust.customerId || '').trim());
}

function adminListGiftPoints_(ss, payload) {
  var all = readGiftPointsRows_(ss);
  var filterCust = payload && payload.customerId ? String(payload.customerId).trim() : '';
  var filterOrd = payload && payload.orderId ? String(payload.orderId).trim() : '';
  var records = [];
  for (var i = 0; i < all.length; i++) {
    if (filterCust && all[i].customerId !== filterCust) continue;
    if (filterOrd && all[i].orderId !== filterOrd) continue;
    records.push(all[i]);
  }
  records.sort(function (a, b) {
    return String(b.decidedAt || b.createdAt).localeCompare(String(a.decidedAt || a.createdAt));
  });
  return { records: records, totalCount: records.length };
}

function adminDecideGiftPoints_(ss, payload) {
  var orderId = requireSafeIdentifier_(payload.orderId, 'orderId', 120);
  var sourceType = String(payload.sourceType || 'product').trim().toLowerCase();
  if (sourceType !== 'product' && sourceType !== 'offer') {
    throw makeAppError_('VALIDATION_ERROR', 'sourceType must be "product" or "offer".');
  }
  var sourceId = requireSafeIdentifier_(payload.sourceId, 'sourceId', 120);
  var decision = String(payload.decision || payload.approvalStatus || '').trim().toLowerCase();
  if (decision !== 'approved' && decision !== 'refused') {
    throw makeAppError_('VALIDATION_ERROR', 'decision must be "approved" or "refused".');
  }
  var notes = payload.notes ? String(payload.notes).trim().slice(0, 300) : '';

  // Strictly verify order exists, is DELIVERED, and has an associated customerId
  var ordersSheet = requireSheet_(ss, SHEET_NAMES.ORDERS);
  var orderRows = sheetToObjects(ordersSheet);
  var orderRow = null;
  for (var oi = 0; oi < orderRows.length; oi++) {
    if (String(orderRows[oi].id || '').trim() === orderId) {
      orderRow = orderRows[oi];
      break;
    }
  }
  if (!orderRow) {
    throw makeAppError_('NOT_FOUND', 'Order not found.');
  }
  var metaByOrder = getOrderMetaMap_(ss);
  var meta = metaByOrder[orderId];
  var effectiveStatus = (meta && meta.workflowStatus) ? meta.workflowStatus : String(orderRow.status || '').trim().toLowerCase();
  if (effectiveStatus !== 'delivered') {
    throw makeAppError_('CONFLICT', 'Gift points can only be decided after delivery is confirmed (status: delivered).');
  }
  var customerId = meta && meta.customerId ? meta.customerId : '';
  if (!customerId) {
    throw makeAppError_('CONFLICT', 'Order is not linked to a persistent customer account.');
  }

  // Prevent duplicate point award/decision for (orderId, sourceType, sourceId)
  var existingRecords = readGiftPointsRows_(ss);
  for (var ei = 0; ei < existingRecords.length; ei++) {
    var rec = existingRecords[ei];
    if (rec.orderId === orderId && rec.sourceType === sourceType && rec.sourceId === sourceId) {
      throw makeAppError_('CONFLICT', 'Gift points for this item and order have already been recorded.');
    }
  }

  // Compute eligible points strictly from server Settings (productMeta / offerMeta) — never trust frontend points
  var settingsMap = readSettingsRawMap_(ss);
  var points = 0;
  var sourceName = sourceId;
  if (sourceType === 'product') {
    var pMetaMap = parseJsonObjectSafe_(settingsMap.productMeta);
    var pMeta = (pMetaMap && typeof pMetaMap[sourceId] === 'object' && pMetaMap[sourceId]) ? pMetaMap[sourceId] : {};
    if (!pMeta.giftPointsEnabled || !(Number(pMeta.giftPointsValue) > 0)) {
      throw makeAppError_('VALIDATION_ERROR', 'Gift points are not enabled for this product.');
    }
    var itemQty = 1;
    var itemsByOrder = buildItemsByOrderMap_(ss);
    var orderItems = itemsByOrder[orderId] || [];
    var foundInOrder = false;
    for (var li = 0; li < orderItems.length; li++) {
      if (String(orderItems[li].productId || '').trim() === sourceId) {
        itemQty = Math.max(1, toSafeInt_(orderItems[li].quantity) || 1);
        sourceName = stripFormulaPrefix_(orderItems[li].productName || sourceId);
        foundInOrder = true;
        break;
      }
    }
    if (!foundInOrder) {
      throw makeAppError_('VALIDATION_ERROR', 'Product is not part of the specified order.');
    }
    points = Math.round(Number(pMeta.giftPointsValue)) * itemQty;
  } else {
    var oMetaMap = parseJsonObjectSafe_(settingsMap.offerMeta);
    var oMeta = (oMetaMap && typeof oMetaMap[sourceId] === 'object' && oMetaMap[sourceId]) ? oMetaMap[sourceId] : {};
    if (!oMeta.giftPointsEnabled || !(Number(oMeta.giftPointsValue) > 0)) {
      throw makeAppError_('VALIDATION_ERROR', 'Gift points are not enabled for this offer.');
    }
    points = Math.round(Number(oMeta.giftPointsValue));
    sourceName = payload.sourceName ? String(payload.sourceName).trim().slice(0, 140) : sourceId;
  }

  var gpSheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.GIFT_POINTS_STORE, GIFT_POINTS_STORE_HEADERS);
  var gpHeaderInfo = getSheetHeaders_(gpSheet);
  var nowIso = new Date().toISOString();
  var entryId = 'gp-' + orderId + '-' + sourceType + '-' + sourceId;

  var rowArr = new Array(gpHeaderInfo.headers.length);
  for (var ri = 0; ri < rowArr.length; ri++) rowArr[ri] = '';
  if (gpHeaderInfo.indexByName.entryId !== undefined) rowArr[gpHeaderInfo.indexByName.entryId] = entryId;
  if (gpHeaderInfo.indexByName.customerId !== undefined) rowArr[gpHeaderInfo.indexByName.customerId] = customerId;
  if (gpHeaderInfo.indexByName.orderId !== undefined) rowArr[gpHeaderInfo.indexByName.orderId] = orderId;
  if (gpHeaderInfo.indexByName.sourceType !== undefined) rowArr[gpHeaderInfo.indexByName.sourceType] = sourceType;
  if (gpHeaderInfo.indexByName.sourceId !== undefined) rowArr[gpHeaderInfo.indexByName.sourceId] = sourceId;
  if (gpHeaderInfo.indexByName.sourceName !== undefined) rowArr[gpHeaderInfo.indexByName.sourceName] = sanitizeFormulaText_(sourceName);
  if (gpHeaderInfo.indexByName.points !== undefined) rowArr[gpHeaderInfo.indexByName.points] = points;
  if (gpHeaderInfo.indexByName.approvalStatus !== undefined) rowArr[gpHeaderInfo.indexByName.approvalStatus] = decision;
  if (gpHeaderInfo.indexByName.notes !== undefined) rowArr[gpHeaderInfo.indexByName.notes] = sanitizeFormulaText_(notes);
  if (gpHeaderInfo.indexByName.decidedBy !== undefined) rowArr[gpHeaderInfo.indexByName.decidedBy] = 'pharmacist';
  if (gpHeaderInfo.indexByName.decidedAt !== undefined) rowArr[gpHeaderInfo.indexByName.decidedAt] = nowIso;
  if (gpHeaderInfo.indexByName.createdAt !== undefined) rowArr[gpHeaderInfo.indexByName.createdAt] = nowIso;
  gpSheet.appendRow(rowArr);

  return {
    record: {
      entryId: entryId,
      customerId: customerId,
      orderId: orderId,
      sourceType: sourceType,
      sourceId: sourceId,
      sourceName: sourceName,
      points: points,
      approvalStatus: decision,
      notes: notes,
      decidedBy: 'pharmacist',
      decidedAt: nowIso,
      createdAt: nowIso,
    },
    summary: buildCustomerGiftPointsSummary_(ss, customerId),
  };
}

function adminGetCustomerProfile_(ss, payload) {
  var customerId = requireSafeIdentifier_(payload.customerId, 'customerId', 120);
  var custSheet = ss.getSheetByName(SHEET_NAMES.CUSTOMERS_STORE);
  if (!custSheet) {
    throw makeAppError_('NOT_FOUND', 'Customer account not found.');
  }
  var custRows = sheetToObjects(custSheet);
  var foundCust = null;
  for (var i = 0; i < custRows.length; i++) {
    if (String(custRows[i].customerId || '').trim() === customerId) {
      foundCust = custRows[i];
      break;
    }
  }
  if (!foundCust) {
    throw makeAppError_('NOT_FOUND', 'Customer account not found.');
  }
  var customerPub = formatCustomerPublic_(foundCust);
  var conversations = listAccountConversations_(ss, foundCust);
  var ordersResult = listAdminOrdersEnriched_(ss, { customerId: customerId });
  var giftPoints = buildCustomerGiftPointsSummary_(ss, customerId);
  return {
    customer: customerPub,
    conversations: conversations,
    orders: ordersResult.orders,
    giftPoints: giftPoints,
  };
}

/* ============================================================================
 * Additive Catalog Management Helpers (Subcategories, Brands, Relations, Batches)
 * ========================================================================== */

function readAllAdditiveSheetRows_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheetToObjects(sheet);
}

function readPublicSubcategories_(ss) {
  var rows = readAllAdditiveSheetRows_(ss, SHEET_NAMES.SUBCATEGORIES);
  return rows
    .filter(function (r) { return isActiveFlag_(r.active); })
    .map(function (r) { return pickColumns_(r, SUBCATEGORIES_HEADERS); })
    .sort(function (a, b) { return (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0); });
}

function readPublicBrands_(ss) {
  var rows = readAllAdditiveSheetRows_(ss, SHEET_NAMES.BRANDS);
  return rows
    .filter(function (r) { return isActiveFlag_(r.active); })
    .map(function (r) { return pickColumns_(r, BRANDS_HEADERS); })
    .sort(function (a, b) { return (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0); });
}

function readPublicProductRelations_(ss, filterProductId) {
  var rows = readAllAdditiveSheetRows_(ss, SHEET_NAMES.PRODUCT_RELATIONS);
  return rows
    .filter(function (r) {
      if (!isActiveFlag_(r.active)) return false;
      if (filterProductId && String(r.productId || '').trim() !== filterProductId) return false;
      return true;
    })
    .map(function (r) { return pickColumns_(r, PRODUCT_RELATIONS_HEADERS); })
    .sort(function (a, b) { return (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0); });
}

function recordExistsById_(ss, sheetName, id) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return false;
  var rows = sheetToObjects(sheet);
  var target = String(id || '').trim();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id || '').trim() === target) return true;
  }
  return false;
}

function sanitizeSafeSheetUrl_(raw) {
  var s = String(raw === null || raw === undefined ? '' : raw).trim();
  if (!s) return '';
  if (s.indexOf('https://') === 0 || (s.charAt(0) === '/' && s.charAt(1) !== '/')) {
    return s;
  }
  throw makeAppError_('VALIDATION_ERROR', 'URL must start with https:// or /.');
}

function reorderAdditiveRecords_(ss, sheetName, headers, items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw makeAppError_('VALIDATION_ERROR', 'items array is required.');
  }
  var sheet = getOrCreateAdditiveSheet_(ss, sheetName, headers);
  var info = getSheetHeaders_(sheet);
  if (info.indexByName.id === undefined || info.indexByName.sortOrder === undefined) {
    throw makeAppError_('SCHEMA_ERROR', sheetName + ' is missing id or sortOrder columns.');
  }
  var rowById = {};
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var values = sheet.getRange(2, 1, lastRow - 1, info.headers.length).getValues();
    for (var i = 0; i < values.length; i++) {
      var id = String(values[i][info.indexByName.id] || '').trim();
      if (id) rowById[id] = i + 2;
    }
  }
  var updated = [];
  var nowIso = new Date().toISOString();
  for (var j = 0; j < items.length; j++) {
    var it = items[j];
    if (!it || typeof it !== 'object') continue;
    var recId = requireSafeIdentifier_(it.id, 'id', 120);
    var orderNum = toSafeInt_(it.sortOrder);
    if (orderNum === null || orderNum < 0) continue;
    var rowNum = rowById[recId];
    if (!rowNum) continue;
    sheet.getRange(rowNum, info.indexByName.sortOrder + 1).setValue(orderNum);
    if (info.indexByName.updatedAt !== undefined) {
      sheet.getRange(rowNum, info.indexByName.updatedAt + 1).setValue(nowIso);
    }
    updated.push({ id: recId, sortOrder: orderNum });
  }
  return { updated: updated };
}

function appendObjectToAdditiveSheet_(sheet, headers, obj) {
  var info = getSheetHeaders_(sheet);
  var rowArr = new Array(info.headers.length);
  for (var i = 0; i < rowArr.length; i++) rowArr[i] = '';
  for (var k = 0; k < headers.length; k++) {
    var h = headers[k];
    if (info.indexByName[h] !== undefined && Object.prototype.hasOwnProperty.call(obj, h)) {
      rowArr[info.indexByName[h]] = obj[h];
    }
  }
  sheet.appendRow(rowArr);
  return obj;
}

function updateRowInAdditiveSheet_(sheet, targetId, patch) {
  var info = getSheetHeaders_(sheet);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  var values = sheet.getRange(2, 1, lastRow - 1, info.headers.length).getValues();
  var foundIdx = -1;
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][info.indexByName.id] || '').trim() === targetId) {
      foundIdx = i;
      break;
    }
  }
  if (foundIdx === -1) return null;
  var rowValues = values[foundIdx].slice();
  var keys = Object.keys(patch);
  for (var k = 0; k < keys.length; k++) {
    var key = keys[k];
    if (info.indexByName[key] !== undefined && patch[key] !== undefined) {
      rowValues[info.indexByName[key]] = patch[key];
    }
  }
  sheet.getRange(foundIdx + 2, 1, 1, info.headers.length).setValues([rowValues]);
  var out = {};
  for (var h = 0; h < info.headers.length; h++) {
    var col = info.headers[h];
    if (col) out[col] = normalizeCellOutput_(rowValues[h]);
  }
  return out;
}

function createSubcategory_(ss, payload) {
  var id = requireSafeIdentifier_(payload.id || ('sub-' + Utilities.getUuid().slice(0, 12)), 'id', 120);
  var name = sanitizeFormulaText_(String(payload.name || '').trim().slice(0, 140));
  if (!name) throw makeAppError_('VALIDATION_ERROR', 'Subcategory name is required.');
  var categoryId = requireSafeIdentifier_(payload.categoryId, 'categoryId', 120);
  if (!recordExistsById_(ss, SHEET_NAMES.CATEGORIES, categoryId)) {
    throw makeAppError_('VALIDATION_ERROR', 'Parent category does not exist.');
  }
  var sheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.SUBCATEGORIES, SUBCATEGORIES_HEADERS);
  if (recordExistsById_(ss, SHEET_NAMES.SUBCATEGORIES, id)) {
    throw makeAppError_('CONFLICT', 'Subcategory id already exists.');
  }
  var nowIso = new Date().toISOString();
  var rec = {
    id: id,
    name: name,
    description: sanitizeFormulaText_(String(payload.description || '').trim().slice(0, 500)),
    categoryId: categoryId,
    imageUrl: sanitizeSafeSheetUrl_(payload.imageUrl),
    sortOrder: Math.max(0, toSafeInt_(payload.sortOrder) || 0),
    active: payload.active === undefined ? true : Boolean(payload.active),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return appendObjectToAdditiveSheet_(sheet, SUBCATEGORIES_HEADERS, rec);
}

function updateSubcategory_(ss, payload) {
  var id = requireSafeIdentifier_(payload.id, 'id', 120);
  var sheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.SUBCATEGORIES, SUBCATEGORIES_HEADERS);
  var patch = { updatedAt: new Date().toISOString() };
  if (payload.name !== undefined) {
    var cleanName = sanitizeFormulaText_(String(payload.name || '').trim().slice(0, 140));
    if (!cleanName) throw makeAppError_('VALIDATION_ERROR', 'Subcategory name cannot be empty.');
    patch.name = cleanName;
  }
  if (payload.description !== undefined) {
    patch.description = sanitizeFormulaText_(String(payload.description || '').trim().slice(0, 500));
  }
  if (payload.categoryId !== undefined) {
    var catId = requireSafeIdentifier_(payload.categoryId, 'categoryId', 120);
    if (!recordExistsById_(ss, SHEET_NAMES.CATEGORIES, catId)) {
      throw makeAppError_('VALIDATION_ERROR', 'Parent category does not exist.');
    }
    patch.categoryId = catId;
  }
  if (payload.imageUrl !== undefined) patch.imageUrl = sanitizeSafeSheetUrl_(payload.imageUrl);
  if (payload.sortOrder !== undefined) patch.sortOrder = Math.max(0, toSafeInt_(payload.sortOrder) || 0);
  if (payload.active !== undefined) patch.active = Boolean(payload.active);
  var updated = updateRowInAdditiveSheet_(sheet, id, patch);
  if (!updated) throw makeAppError_('NOT_FOUND', 'Subcategory not found.');
  return updated;
}

function createBrand_(ss, payload) {
  var id = requireSafeIdentifier_(payload.id || ('brand-' + Utilities.getUuid().slice(0, 12)), 'id', 120);
  var name = sanitizeFormulaText_(String(payload.name || '').trim().slice(0, 140));
  if (!name) throw makeAppError_('VALIDATION_ERROR', 'Brand name is required.');
  var sheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.BRANDS, BRANDS_HEADERS);
  if (recordExistsById_(ss, SHEET_NAMES.BRANDS, id)) {
    throw makeAppError_('CONFLICT', 'Brand id already exists.');
  }
  var nowIso = new Date().toISOString();
  var rec = {
    id: id,
    name: name,
    description: sanitizeFormulaText_(String(payload.description || '').trim().slice(0, 600)),
    logoUrl: sanitizeSafeSheetUrl_(payload.logoUrl),
    coverImageUrl: sanitizeSafeSheetUrl_(payload.coverImageUrl),
    active: payload.active === undefined ? true : Boolean(payload.active),
    sortOrder: Math.max(0, toSafeInt_(payload.sortOrder) || 0),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return appendObjectToAdditiveSheet_(sheet, BRANDS_HEADERS, rec);
}

function updateBrand_(ss, payload) {
  var id = requireSafeIdentifier_(payload.id, 'id', 120);
  var sheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.BRANDS, BRANDS_HEADERS);
  var patch = { updatedAt: new Date().toISOString() };
  if (payload.name !== undefined) {
    var cleanName = sanitizeFormulaText_(String(payload.name || '').trim().slice(0, 140));
    if (!cleanName) throw makeAppError_('VALIDATION_ERROR', 'Brand name cannot be empty.');
    patch.name = cleanName;
  }
  if (payload.description !== undefined) {
    patch.description = sanitizeFormulaText_(String(payload.description || '').trim().slice(0, 600));
  }
  if (payload.logoUrl !== undefined) patch.logoUrl = sanitizeSafeSheetUrl_(payload.logoUrl);
  if (payload.coverImageUrl !== undefined) patch.coverImageUrl = sanitizeSafeSheetUrl_(payload.coverImageUrl);
  if (payload.active !== undefined) patch.active = Boolean(payload.active);
  if (payload.sortOrder !== undefined) patch.sortOrder = Math.max(0, toSafeInt_(payload.sortOrder) || 0);
  var updated = updateRowInAdditiveSheet_(sheet, id, patch);
  if (!updated) throw makeAppError_('NOT_FOUND', 'Brand not found.');
  return updated;
}

function createProductRelation_(ss, payload) {
  var productId = requireSafeIdentifier_(payload.productId, 'productId', 120);
  var relatedProductId = requireSafeIdentifier_(payload.relatedProductId, 'relatedProductId', 120);
  if (productId === relatedProductId) {
    throw makeAppError_('VALIDATION_ERROR', 'A product cannot be related to itself.');
  }
  var relationType = String(payload.relationType || '').trim().toLowerCase();
  if (!VALID_RELATION_TYPES_[relationType]) {
    throw makeAppError_('VALIDATION_ERROR', 'Invalid relationType. Use similar, alternative, or complementary.');
  }
  if (!recordExistsById_(ss, SHEET_NAMES.PRODUCTS, productId)) {
    throw makeAppError_('VALIDATION_ERROR', 'Source product does not exist.');
  }
  if (!recordExistsById_(ss, SHEET_NAMES.PRODUCTS, relatedProductId)) {
    throw makeAppError_('VALIDATION_ERROR', 'Related product does not exist.');
  }
  var sheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.PRODUCT_RELATIONS, PRODUCT_RELATIONS_HEADERS);
  var existing = readAllAdditiveSheetRows_(ss, SHEET_NAMES.PRODUCT_RELATIONS);
  for (var i = 0; i < existing.length; i++) {
    var r = existing[i];
    if (
      isActiveFlag_(r.active) &&
      String(r.productId || '').trim() === productId &&
      String(r.relatedProductId || '').trim() === relatedProductId &&
      String(r.relationType || '').trim().toLowerCase() === relationType
    ) {
      throw makeAppError_('CONFLICT', 'This product relation already exists.');
    }
  }
  var id = requireSafeIdentifier_(payload.id || ('rel-' + Utilities.getUuid().slice(0, 12)), 'id', 120);
  var rec = {
    id: id,
    productId: productId,
    relatedProductId: relatedProductId,
    relationType: relationType,
    sortOrder: Math.max(0, toSafeInt_(payload.sortOrder) || 0),
    active: true,
    createdAt: new Date().toISOString(),
  };
  return appendObjectToAdditiveSheet_(sheet, PRODUCT_RELATIONS_HEADERS, rec);
}

function updateProductRelation_(ss, payload) {
  var id = requireSafeIdentifier_(payload.id, 'id', 120);
  var sheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.PRODUCT_RELATIONS, PRODUCT_RELATIONS_HEADERS);
  var patch = {};
  if (payload.relationType !== undefined) {
    var rt = String(payload.relationType || '').trim().toLowerCase();
    if (!VALID_RELATION_TYPES_[rt]) {
      throw makeAppError_('VALIDATION_ERROR', 'Invalid relationType.');
    }
    patch.relationType = rt;
  }
  if (payload.sortOrder !== undefined) patch.sortOrder = Math.max(0, toSafeInt_(payload.sortOrder) || 0);
  if (payload.active !== undefined) patch.active = Boolean(payload.active);
  var updated = updateRowInAdditiveSheet_(sheet, id, patch);
  if (!updated) throw makeAppError_('NOT_FOUND', 'Product relation not found.');
  return updated;
}

function deactivateProductRelation_(ss, rawId) {
  var id = requireSafeIdentifier_(rawId, 'id', 120);
  var sheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.PRODUCT_RELATIONS, PRODUCT_RELATIONS_HEADERS);
  var updated = updateRowInAdditiveSheet_(sheet, id, { active: false });
  if (!updated) throw makeAppError_('NOT_FOUND', 'Product relation not found.');
  return updated;
}

function createProductBatch_(ss, payload) {
  var productId = requireSafeIdentifier_(payload.productId, 'productId', 120);
  if (!recordExistsById_(ss, SHEET_NAMES.PRODUCTS, productId)) {
    throw makeAppError_('VALIDATION_ERROR', 'Product does not exist.');
  }
  var batchNumber = sanitizeFormulaText_(String(payload.batchNumber || '').trim().slice(0, 80));
  if (!batchNumber) throw makeAppError_('VALIDATION_ERROR', 'batchNumber is required.');
  var qty = toSafeInt_(payload.quantity);
  if (qty === null || qty < 0) {
    throw makeAppError_('VALIDATION_ERROR', 'quantity must be a non-negative integer.');
  }
  var costRaw = payload.costPrice !== undefined && payload.costPrice !== '' && payload.costPrice !== null ? Number(payload.costPrice) : 0;
  if (!isFinite(costRaw) || costRaw < 0) {
    throw makeAppError_('VALIDATION_ERROR', 'costPrice must be a non-negative number.');
  }
  var id = requireSafeIdentifier_(payload.id || ('bat-' + Utilities.getUuid().slice(0, 12)), 'id', 120);
  var sheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.PRODUCT_BATCHES, PRODUCT_BATCHES_HEADERS);
  var nowIso = new Date().toISOString();
  var rec = {
    id: id,
    productId: productId,
    batchNumber: batchNumber,
    quantity: qty,
    expiryDate: sanitizeFormulaText_(String(payload.expiryDate || '').trim().slice(0, 30)),
    purchaseDate: sanitizeFormulaText_(String(payload.purchaseDate || '').trim().slice(0, 30)),
    supplier: sanitizeFormulaText_(String(payload.supplier || '').trim().slice(0, 140)),
    costPrice: Math.round(costRaw * 100) / 100,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return appendObjectToAdditiveSheet_(sheet, PRODUCT_BATCHES_HEADERS, rec);
}

function updateProductBatch_(ss, payload) {
  var id = requireSafeIdentifier_(payload.id, 'id', 120);
  var sheet = getOrCreateAdditiveSheet_(ss, SHEET_NAMES.PRODUCT_BATCHES, PRODUCT_BATCHES_HEADERS);
  var patch = { updatedAt: new Date().toISOString() };
  if (payload.batchNumber !== undefined) {
    var bn = sanitizeFormulaText_(String(payload.batchNumber || '').trim().slice(0, 80));
    if (!bn) throw makeAppError_('VALIDATION_ERROR', 'batchNumber cannot be empty.');
    patch.batchNumber = bn;
  }
  if (payload.quantity !== undefined) {
    var qty = toSafeInt_(payload.quantity);
    if (qty === null || qty < 0) throw makeAppError_('VALIDATION_ERROR', 'quantity must be a non-negative integer.');
    patch.quantity = qty;
  }
  if (payload.expiryDate !== undefined) patch.expiryDate = sanitizeFormulaText_(String(payload.expiryDate || '').trim().slice(0, 30));
  if (payload.purchaseDate !== undefined) patch.purchaseDate = sanitizeFormulaText_(String(payload.purchaseDate || '').trim().slice(0, 30));
  if (payload.supplier !== undefined) patch.supplier = sanitizeFormulaText_(String(payload.supplier || '').trim().slice(0, 140));
  if (payload.costPrice !== undefined && payload.costPrice !== '' && payload.costPrice !== null) {
    var cp = Number(payload.costPrice);
    if (!isFinite(cp) || cp < 0) throw makeAppError_('VALIDATION_ERROR', 'costPrice must be non-negative.');
    patch.costPrice = Math.round(cp * 100) / 100;
  }
  var updated = updateRowInAdditiveSheet_(sheet, id, patch);
  if (!updated) throw makeAppError_('NOT_FOUND', 'Batch record not found.');
  return updated;
}

function syncProductStockFromBatches_(ss, payload) {
  var productId = requireSafeIdentifier_(payload.productId, 'productId', 120);
  if (!recordExistsById_(ss, SHEET_NAMES.PRODUCTS, productId)) {
    throw makeAppError_('NOT_FOUND', 'Product does not exist.');
  }
  var batches = readAllAdditiveSheetRows_(ss, SHEET_NAMES.PRODUCT_BATCHES);
  var todayStr = new Date().toISOString().slice(0, 10);
  var totalNonExpired = 0;
  for (var i = 0; i < batches.length; i++) {
    if (String(batches[i].productId || '').trim() !== productId) continue;
    var exp = String(batches[i].expiryDate || '').trim().slice(0, 10);
    if (exp && exp < todayStr) continue;
    var q = toSafeInt_(batches[i].quantity);
    if (q !== null && q > 0) totalNonExpired += q;
  }
  var prodSheet = requireSheet_(ss, SHEET_NAMES.PRODUCTS);
  var info = getSheetHeaders_(prodSheet);
  var lastRow = prodSheet.getLastRow();
  var values = prodSheet.getRange(2, 1, lastRow - 1, info.headers.length).getValues();
  for (var r = 0; r < values.length; r++) {
    if (String(values[r][info.indexByName.id] || '').trim() === productId) {
      prodSheet.getRange(r + 2, info.indexByName.stock + 1).setValue(totalNonExpired);
      if (info.indexByName.updatedAt !== undefined) {
        prodSheet.getRange(r + 2, info.indexByName.updatedAt + 1).setValue(new Date().toISOString());
      }
      return { productId: productId, stock: totalNonExpired };
    }
  }
  throw makeAppError_('NOT_FOUND', 'Product row not found.');
}




