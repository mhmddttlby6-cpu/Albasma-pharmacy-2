/**
 * Strict server-side input validation and DTO mapping for Phase 3 admin routes.
 * Mirrors apps-script/Code.gs rules so invalid inputs fail fast with clean 400 errors.
 */

const SAFE_IDENTIFIER_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PRIVATE_SETTING_RE = /(secret|token|password|passwd|apikey|api_key|credential|private|admin|webhook|script|shared_key|internal|auth)/i;

const MAX_STOCK_DELTA = 100000;
const MAX_SETTING_VALUE_LEN = 45000;

export const ALLOWED_ADMIN_SETTING_KEYS = new Set<string>([
  'storeName',
  'storeNameAr',
  'storeNameEn',
  'nameAr',
  'nameEn',
  'logoUrl',
  'logoSizePx',
  'city',
  'openingHours',
  'currency',
  'currencyAr',
  'currencyEn',
  'deliveryFee',
  'freeDeliveryThreshold',
  'minOrderDiscountThreshold',
  'minOrderDiscountPercent',
  'deliveryNoteAr',
  'freeDeliveryBeforeMsgAr',
  'freeDeliveryUnlockedMsgAr',
  'minOrderBeforeMsgAr',
  'minOrderUnlockedMsgAr',
  'carouselAutoplay',
  'carouselIntervalMs',
  'menTheme',
  'womenTheme',
  'menPromoTitleAr',
  'menPromoSubtitleAr',
  'womenPromoTitleAr',
  'womenPromoSubtitleAr',
  'galleryItems',
  'topNavItems',
  'brands',
  'promoCarouselItems',
  'storefrontConfig',
  'storefrontPublished',
  'storefrontDraft',
  'storefrontVersions',
  'productMeta',
  'offerMeta',
  'promoStripItems',
  'promoStripSettings',
  'giftPointsConfig',
  'categoryMeta',
  // Public business WhatsApp number managed centrally from Admin Settings
  'whatsapp',
  // Admin-only pharmacy contact keys (intentionally EXCLUDED from public doGet settings)
  'phone',
  'address',
]);

const ALLOWED_GALLERY_CATEGORIES = new Set<string>([
  'interior',
  'exterior',
  'services',
  'products',
  'promotions',
  'team',
  'other',
]);
const MAX_GALLERY_ITEMS = 60;
const MAX_TOP_NAV_ITEMS = 24;
const MAX_BRANDS = 100;

const ALLOWED_TOP_NAV_TARGETS = new Set<string>([
  'offers',
  'discounts',
  'bundles',
  'events',
  'seasonal',
  'brands',
  'shop',
  'request',
  'info',
]);

const ALLOWED_TOP_NAV_ICONS = new Set<string>([
  'tag',
  'percent',
  'package',
  'calendar',
  'sparkles',
  'award',
  'grid',
  'pill',
  'info',
  'heart',
  'user',
  'megaphone',
  'star',
  'gift',
]);

const ALLOWED_TOP_NAV_TONES = new Set<string>([
  'blue',
  'mint',
  'teal',
  'slate',
  'amber',
]);

export class ValidationError extends Error {
  readonly field: string;

  constructor(field: string, message: string) {
    super(message);
    this.field = field;
  }
}

export function asRecord(input: unknown, field = 'body'): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError(field, 'Request body must be a JSON object.');
  }
  return input as Record<string, unknown>;
}

export function requireSafeId(value: unknown, field: string, maxLen = 120): string {
  if (typeof value !== 'string') {
    throw new ValidationError(field, `Field "${field}" must be a string.`);
  }
  const s = value.trim();
  if (!s || s.length > maxLen || /^[=+\-@\t\r\n]/.test(s) || !SAFE_IDENTIFIER_RE.test(s)) {
    throw new ValidationError(field, `Field "${field}" contains invalid characters.`);
  }
  return s;
}

function requireText(value: unknown, field: string, maxLen: number): string {
  if (typeof value !== 'string') {
    throw new ValidationError(field, `Field "${field}" must be a non-empty string.`);
  }
  const s = value.trim();
  if (!s || s.length > maxLen) {
    throw new ValidationError(field, `Field "${field}" must be between 1 and ${maxLen} characters.`);
  }
  return s;
}

function optionalText(value: unknown, field: string, maxLen: number): string | undefined {
  if (value === undefined) return undefined;
  if (value === null) return '';
  if (typeof value !== 'string') {
    throw new ValidationError(field, `Field "${field}" must be a string.`);
  }
  return value.trim().slice(0, maxLen);
}

function parseFiniteNumber(value: unknown, field: string): number {
  if (value === null || value === undefined || typeof value === 'boolean' || typeof value === 'object') {
    throw new ValidationError(field, `Field "${field}" must be a valid number.`);
  }
  if (typeof value === 'string' && value.trim() === '') {
    throw new ValidationError(field, `Field "${field}" must be a valid number.`);
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new ValidationError(field, `Field "${field}" must be a finite number.`);
  }
  return num;
}

function requireNonNegativeNumber(value: unknown, field: string): number {
  const num = parseFiniteNumber(value, field);
  if (num < 0) {
    throw new ValidationError(field, `Field "${field}" must be zero or greater.`);
  }
  return Number(num.toFixed(4));
}

function requireNonNegativeInteger(value: unknown, field: string): number {
  const num = parseFiniteNumber(value, field);
  if (!Number.isInteger(num) || num < 0) {
    throw new ValidationError(field, `Field "${field}" must be a non-negative integer.`);
  }
  return num;
}

export function requireStrictBoolean(value: unknown, field: string): boolean {
  if (typeof value === 'boolean') return value;
  throw new ValidationError(field, `Field "${field}" must be a boolean.`);
}

export function sanitizeImageUrl(value: unknown, field = 'imageUrl'): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new ValidationError(field, `Field "${field}" must be a string.`);
  }
  const s = value.trim();
  if (!s) return '';
  if (s.length > 2000) {
    throw new ValidationError(field, `Field "${field}" is too long.`);
  }
  if (s.startsWith('//')) {
    throw new ValidationError(field, 'Protocol-relative image URLs are not allowed.');
  }
  if (s.startsWith('https://') || (s.startsWith('/') && !s.startsWith('//'))) {
    return s;
  }
  throw new ValidationError(
    field,
    'Image URL must be an HTTPS URL or a local path starting with "/". Base64 data URLs are not supported yet.',
  );
}

function sanitizeGender(value: unknown): string {
  const s = String(value ?? '').trim().toLowerCase();
  if (s === 'men' || s === 'women' || s === 'shared' || s === 'all' || s === 'unisex') {
    return s;
  }
  if (s === 'رجالي' || s === 'نسائي' || s === 'مشترك' || s === 'الكل') {
    return s;
  }
  return 'shared';
}

function sanitizeDateOrEmpty(value: unknown, field: string): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new ValidationError(field, `Field "${field}" must be a YYYY-MM-DD date string.`);
  }
  const s = value.trim();
  if (!s) return '';
  if (!DATE_RE.test(s)) {
    throw new ValidationError(field, `Field "${field}" must use YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== s) {
    throw new ValidationError(field, `Field "${field}" is not a valid calendar date.`);
  }
  return s;
}

export function validateProductPayload(input: unknown, idOverride?: string): Record<string, unknown> {
  const obj = asRecord(input);
  const id = requireSafeId(idOverride ?? obj.id, 'id');
  const name = requireText(obj.name ?? obj.nameAr, 'name', 240);
  const price = requireNonNegativeNumber(obj.price, 'price');
  const stock = requireNonNegativeInteger(obj.stock, 'stock');

  const payload: Record<string, unknown> = {
    id,
    name,
    price,
    stock,
  };

  const description = optionalText(obj.description ?? obj.descriptionAr, 'description', 4000);
  if (description !== undefined) payload.description = description;

  const category = optionalText(obj.category ?? obj.categoryId, 'category', 160);
  if (category !== undefined) {
    payload.category = category ? requireSafeId(category, 'category', 160) : '';
  }

  const keywordsRaw = obj.keywords ?? (Array.isArray(obj.searchKeywords) ? obj.searchKeywords.join(', ') : undefined);
  const keywords = optionalText(keywordsRaw, 'keywords', 1000);
  if (keywords !== undefined) payload.keywords = keywords;

  if (obj.imageUrl !== undefined || obj.image !== undefined) {
    payload.imageUrl = sanitizeImageUrl(obj.imageUrl !== undefined ? obj.imageUrl : obj.image, 'imageUrl');
  }

  if (obj.gender !== undefined || obj.targetAudience !== undefined) {
    payload.gender = sanitizeGender(obj.gender !== undefined ? obj.gender : obj.targetAudience);
  }

  if (obj.active !== undefined) {
    payload.active = requireStrictBoolean(obj.active, 'active');
  }

  return payload;
}

export function validateCategoryPayload(input: unknown, idOverride?: string): Record<string, unknown> {
  const obj = asRecord(input);
  const id = requireSafeId(idOverride ?? obj.id, 'id');
  const name = requireText(obj.name ?? obj.nameAr, 'name', 200);

  const payload: Record<string, unknown> = {
    id,
    name,
  };

  const description = optionalText(obj.description ?? obj.descriptionAr, 'description', 2000);
  if (description !== undefined) payload.description = description;

  if (obj.imageUrl !== undefined || obj.image !== undefined) {
    payload.imageUrl = sanitizeImageUrl(obj.imageUrl !== undefined ? obj.imageUrl : obj.image, 'imageUrl');
  }

  if (obj.active !== undefined) {
    payload.active = requireStrictBoolean(obj.active, 'active');
  }

  return payload;
}

export function validateOfferPayload(input: unknown, idOverride?: string): Record<string, unknown> {
  const obj = asRecord(input);
  const id = requireSafeId(idOverride ?? obj.id, 'id');
  const titleAr = requireText(obj.titleAr ?? obj.title, 'titleAr', 240);
  const title = optionalText(obj.title, 'title', 240) || titleAr;
  const titleEn = optionalText(obj.titleEn, 'titleEn', 240) || titleAr;

  const discountRaw = parseFiniteNumber(obj.discountPercent, 'discountPercent');
  if (discountRaw < 0 || discountRaw > 100) {
    throw new ValidationError('discountPercent', 'discountPercent must be between 0 and 100.');
  }
  const discountPercent = Number(discountRaw.toFixed(2));

  const startDate = sanitizeDateOrEmpty(obj.startDate, 'startDate');
  const endDate = sanitizeDateOrEmpty(obj.endDate, 'endDate');
  if (startDate && endDate && endDate < startDate) {
    throw new ValidationError('endDate', 'endDate cannot be earlier than startDate.');
  }

  let categoryId = '';
  if (obj.categoryId !== undefined && obj.categoryId !== null && String(obj.categoryId).trim() !== '') {
    categoryId = requireSafeId(String(obj.categoryId), 'categoryId', 120);
  }

  const productIds: string[] = [];
  if (obj.productIds !== undefined && obj.productIds !== null) {
    const rawList = Array.isArray(obj.productIds)
      ? obj.productIds
      : typeof obj.productIds === 'string'
      ? obj.productIds.split(',')
      : null;
    if (!rawList) {
      throw new ValidationError('productIds', 'productIds must be an array or comma-separated string.');
    }
    if (rawList.length > 200) {
      throw new ValidationError('productIds', 'productIds cannot exceed 200 items.');
    }
    const seen = new Set<string>();
    for (const item of rawList) {
      const s = String(item ?? '').trim();
      if (!s) continue;
      const safe = requireSafeId(s, 'productIds', 120);
      if (!seen.has(safe)) {
        seen.add(safe);
        productIds.push(safe);
      }
    }
  }

  const descAr = optionalText(obj.descriptionAr ?? obj.description, 'descriptionAr', 2000) ?? '';
  const desc = optionalText(obj.description, 'description', 2000) ?? descAr;
  const descEn = optionalText(obj.descriptionEn, 'descriptionEn', 2000) ?? '';

  const payload: Record<string, unknown> = {
    id,
    title,
    titleAr,
    titleEn,
    description: desc,
    descriptionAr: descAr,
    descriptionEn: descEn,
    discountPercent,
    startDate,
    endDate,
    categoryId,
    productIds,
    targetAudience: sanitizeGender(obj.targetAudience),
  };

  if (obj.active !== undefined) {
    payload.active = requireStrictBoolean(obj.active, 'active');
  }

  return payload;
}

export function validateSettingEntry(key: string, value: unknown): { key: string; value: unknown } {
  const safeKey = requireSafeId(key, 'key', 120);
  if (!ALLOWED_ADMIN_SETTING_KEYS.has(safeKey) || PRIVATE_SETTING_RE.test(safeKey)) {
    throw new ValidationError('key', `Setting key "${safeKey}" is not allowed.`);
  }

  if (safeKey === 'logoUrl') {
    return { key: safeKey, value: sanitizeImageUrl(value, 'logoUrl') };
  }

  if (safeKey === 'galleryItems') {
    return { key: safeKey, value: validateGalleryItemsSetting(value) };
  }

  if (safeKey === 'topNavItems') {
    return { key: safeKey, value: validateTopNavItemsSetting(value) };
  }

  if (safeKey === 'brands') {
    return { key: safeKey, value: validateBrandsSetting(value) };
  }

  if (safeKey === 'promoCarouselItems') {
    return { key: safeKey, value: validatePromoCarouselItemsSetting(value) };
  }

  if (safeKey === 'storefrontConfig') {
    return { key: safeKey, value: validateStorefrontConfigSetting(value) };
  }

  if (safeKey === 'productMeta') {
    return { key: safeKey, value: validateProductMetaSetting(value) };
  }

  if (safeKey === 'offerMeta') {
    return { key: safeKey, value: validateOfferMetaSetting(value) };
  }

  if (safeKey === 'promoStripItems') {
    return { key: safeKey, value: validatePromoStripItemsSetting(value) };
  }

  if (safeKey === 'promoStripSettings') {
    return { key: safeKey, value: validatePromoStripSettingsSetting(value) };
  }

  if (safeKey === 'storefrontPublished' || safeKey === 'storefrontDraft') {
    return { key: safeKey, value: validateVisualStorefrontSetting(value, safeKey) };
  }

  if (safeKey === 'storefrontVersions') {
    return { key: safeKey, value: validateStorefrontVersionsSetting(value) };
  }

  if (safeKey === 'giftPointsConfig') {
    return { key: safeKey, value: validateGiftPointsConfigSetting(value) };
  }

  if (safeKey === 'categoryMeta') {
    return { key: safeKey, value: validateCategoryMetaSetting(value) };
  }

  if (safeKey === 'whatsapp') {
    return { key: safeKey, value: validateWhatsAppSetting(value) };
  }

  if (value === null || value === undefined) {
    return { key: safeKey, value: '' };
  }

  if (typeof value === 'string') {
    if (value.length > MAX_SETTING_VALUE_LEN) {
      throw new ValidationError(safeKey, 'Setting value exceeds maximum length.');
    }
    return { key: safeKey, value: value.trim() };
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new ValidationError(safeKey, 'Setting numeric value must be finite.');
    }
    return { key: safeKey, value };
  }

  if (typeof value === 'boolean') {
    return { key: safeKey, value };
  }

  if (typeof value === 'object') {
    const serialized = JSON.stringify(value);
    if (serialized.length > MAX_SETTING_VALUE_LEN) {
      throw new ValidationError(safeKey, 'Setting object exceeds maximum length.');
    }
    return { key: safeKey, value };
  }

  throw new ValidationError(safeKey, 'Unsupported setting value type.');
}

function validateWhatsAppSetting(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new ValidationError('whatsapp', 'WhatsApp number must be a string.');
  }
  const trimmed = String(value).trim();
  if (!trimmed) return '';
  // Reject letters or unexpected symbols; allow international formatting chars and bidi marks.
  const stripped = trimmed.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\s\-().+]/g, '');
  if (!/^\d+$/.test(stripped)) {
    throw new ValidationError(
      'whatsapp',
      'WhatsApp number must contain digits only in international format (with country code).',
    );
  }
  const normalized = stripped.startsWith('00') ? stripped.slice(2) : stripped;
  if (normalized.startsWith('0')) {
    throw new ValidationError(
      'whatsapp',
      'WhatsApp number must include the international country code without a leading local 0.',
    );
  }
  if (normalized.length < 7 || normalized.length > 15) {
    throw new ValidationError(
      'whatsapp',
      'WhatsApp international number must be between 7 and 15 digits.',
    );
  }
  return normalized;
}

function validateGalleryItemsSetting(value: unknown): string {
  let rawItems: unknown = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '[]';
    if (trimmed.length > MAX_SETTING_VALUE_LEN) {
      throw new ValidationError('galleryItems', 'Gallery setting exceeds maximum length.');
    }
    try {
      rawItems = JSON.parse(trimmed);
    } catch {
      throw new ValidationError('galleryItems', 'Gallery setting must be valid JSON.');
    }
  }
  if (!Array.isArray(rawItems)) {
    throw new ValidationError('galleryItems', 'Gallery setting must be a JSON array.');
  }
  if (rawItems.length > MAX_GALLERY_ITEMS) {
    throw new ValidationError('galleryItems', `Gallery cannot exceed ${MAX_GALLERY_ITEMS} items.`);
  }

  const seenIds = new Set<string>();
  const sanitized = rawItems.map((entry, idx) => {
    const obj = asRecord(entry, `galleryItems[${idx}]`);
    const id = requireSafeId(obj.id, `galleryItems[${idx}].id`, 120);
    if (seenIds.has(id)) {
      throw new ValidationError(`galleryItems[${idx}].id`, `Duplicate gallery item id "${id}".`);
    }
    seenIds.add(id);

    const titleAr = requireText(obj.titleAr, `galleryItems[${idx}].titleAr`, 160);
    const titleEn = optionalText(obj.titleEn, `galleryItems[${idx}].titleEn`, 160) ?? '';
    const descriptionAr = optionalText(obj.descriptionAr, `galleryItems[${idx}].descriptionAr`, 400) ?? '';
    const descriptionEn = optionalText(obj.descriptionEn, `galleryItems[${idx}].descriptionEn`, 400) ?? '';
    const imageUrl = sanitizeImageUrl(obj.imageUrl, `galleryItems[${idx}].imageUrl`);
    if (!imageUrl) {
      throw new ValidationError(`galleryItems[${idx}].imageUrl`, 'Gallery imageUrl is required.');
    }

    const rawCat = typeof obj.category === 'string' ? obj.category.trim().toLowerCase() : 'other';
    const category = ALLOWED_GALLERY_CATEGORIES.has(rawCat) ? rawCat : 'other';
    const order =
      obj.order !== undefined && obj.order !== null
        ? requireNonNegativeInteger(obj.order, `galleryItems[${idx}].order`)
        : idx + 1;
    const visible = obj.visible === undefined ? true : requireStrictBoolean(obj.visible, `galleryItems[${idx}].visible`);
    const archived = obj.archived === undefined ? false : requireStrictBoolean(obj.archived, `galleryItems[${idx}].archived`);
    const createdAt = optionalText(obj.createdAt, `galleryItems[${idx}].createdAt`, 40) ?? new Date().toISOString();

    const item: Record<string, unknown> = {
      id,
      titleAr,
      titleEn,
      descriptionAr,
      descriptionEn,
      imageUrl,
      category,
      order,
      visible,
      archived,
      createdAt,
    };

    if (obj.mediaId !== undefined && obj.mediaId !== null && String(obj.mediaId).trim() !== '') {
      item.mediaId = requireSafeId(String(obj.mediaId), `galleryItems[${idx}].mediaId`, 120);
    }

    return item;
  });

  const serialized = JSON.stringify(sanitized);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('galleryItems', 'Serialized gallery data exceeds maximum length (45 KB).');
  }
  return serialized;
}

function validateTopNavItemsSetting(value: unknown): string {
  let rawItems: unknown = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '[]';
    if (trimmed.length > MAX_SETTING_VALUE_LEN) {
      throw new ValidationError('topNavItems', 'Top navigation setting exceeds maximum length (45 KB).');
    }
    try {
      rawItems = JSON.parse(trimmed);
    } catch {
      throw new ValidationError('topNavItems', 'Top navigation setting must be valid JSON.');
    }
  }
  if (!Array.isArray(rawItems)) {
    throw new ValidationError('topNavItems', 'Top navigation setting must be a JSON array.');
  }
  if (rawItems.length > MAX_TOP_NAV_ITEMS) {
    throw new ValidationError('topNavItems', `Top navigation cannot exceed ${MAX_TOP_NAV_ITEMS} items.`);
  }

  const seenIds = new Set<string>();
  const sanitized = rawItems.map((entry, idx) => {
    const obj = asRecord(entry, `topNavItems[${idx}]`);
    const id = requireSafeId(obj.id, `topNavItems[${idx}].id`, 120);
    if (seenIds.has(id)) {
      throw new ValidationError(`topNavItems[${idx}].id`, `Duplicate top navigation item id "${id}".`);
    }
    seenIds.add(id);

    const labelAr = optionalText(obj.labelAr, `topNavItems[${idx}].labelAr`, 80) ?? '';
    const labelEn = optionalText(obj.labelEn, `topNavItems[${idx}].labelEn`, 80) ?? '';
    if (!labelAr && !labelEn) {
      throw new ValidationError(`topNavItems[${idx}].labelAr`, 'At least one label (labelAr or labelEn) is required.');
    }

    const rawTarget = typeof obj.target === 'string' ? obj.target.trim().toLowerCase() : '';
    if (!ALLOWED_TOP_NAV_TARGETS.has(rawTarget)) {
      throw new ValidationError(`topNavItems[${idx}].target`, `Invalid target route "${rawTarget}".`);
    }

    const rawIcon = typeof obj.iconName === 'string' ? obj.iconName.trim().toLowerCase() : '';
    if (!ALLOWED_TOP_NAV_ICONS.has(rawIcon)) {
      throw new ValidationError(`topNavItems[${idx}].iconName`, `Invalid icon name "${rawIcon}".`);
    }

    const rawTone = typeof obj.tone === 'string' ? obj.tone.trim().toLowerCase() : '';
    if (!ALLOWED_TOP_NAV_TONES.has(rawTone)) {
      throw new ValidationError(`topNavItems[${idx}].tone`, `Invalid tone "${rawTone}".`);
    }

    const visible = obj.visible === undefined ? true : requireStrictBoolean(obj.visible, `topNavItems[${idx}].visible`);
    const order =
      obj.order !== undefined && obj.order !== null
        ? requireNonNegativeInteger(obj.order, `topNavItems[${idx}].order`)
        : idx + 1;

    return {
      id,
      labelAr: labelAr || labelEn,
      labelEn: labelEn || labelAr,
      target: rawTarget,
      iconName: rawIcon,
      tone: rawTone,
      visible,
      order,
    };
  });

  const serialized = JSON.stringify(sanitized);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('topNavItems', 'Serialized top navigation data exceeds maximum length (45 KB).');
  }
  return serialized;
}

function validateBrandsSetting(value: unknown): string {
  let rawItems: unknown = value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '[]';
    if (trimmed.length > MAX_SETTING_VALUE_LEN) {
      throw new ValidationError('brands', 'Brands setting exceeds maximum length (45 KB).');
    }
    try {
      rawItems = JSON.parse(trimmed);
    } catch {
      throw new ValidationError('brands', 'Brands setting must be valid JSON.');
    }
  }
  if (!Array.isArray(rawItems)) {
    throw new ValidationError('brands', 'Brands setting must be a JSON array.');
  }
  if (rawItems.length > MAX_BRANDS) {
    throw new ValidationError('brands', `Brands cannot exceed ${MAX_BRANDS} items.`);
  }

  const seenIds = new Set<string>();
  const sanitized = rawItems.map((entry, idx) => {
    const obj = asRecord(entry, `brands[${idx}]`);
    const id = requireSafeId(obj.id, `brands[${idx}].id`, 120);
    if (seenIds.has(id)) {
      throw new ValidationError(`brands[${idx}].id`, `Duplicate brand id "${id}".`);
    }
    seenIds.add(id);

    const name = optionalText(obj.name, `brands[${idx}].name`, 120) ?? '';
    const nameAr = optionalText(obj.nameAr, `brands[${idx}].nameAr`, 120) ?? '';
    if (!name && !nameAr) {
      throw new ValidationError(`brands[${idx}].name`, 'At least one brand name (name or nameAr) is required.');
    }

    const descriptionAr = optionalText(obj.descriptionAr, `brands[${idx}].descriptionAr`, 500) ?? '';
    const descriptionEn = optionalText(obj.descriptionEn, `brands[${idx}].descriptionEn`, 500) ?? '';

    const rawLogo = obj.logo;
    if (typeof rawLogo === 'string' && rawLogo.trim().toLowerCase().startsWith('data:')) {
      throw new ValidationError(
        `brands[${idx}].logo`,
        'Base64 data URLs are not allowed for synchronized brand images. Upload to Google Drive or provide an HTTPS URL.',
      );
    }
    const logo = sanitizeImageUrl(rawLogo, `brands[${idx}].logo`);

    const featured = obj.featured === undefined ? false : requireStrictBoolean(obj.featured, `brands[${idx}].featured`);
    const active = obj.active === undefined ? true : requireStrictBoolean(obj.active, `brands[${idx}].active`);

    return {
      id,
      name: name || nameAr,
      nameAr: nameAr || name,
      logo,
      descriptionAr,
      descriptionEn,
      featured,
      active,
    };
  });

  const serialized = JSON.stringify(sanitized);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('brands', 'Serialized brands data exceeds maximum length (45 KB).');
  }
  return serialized;
}

const MAX_PROMO_CAROUSEL_ITEMS = 30;
const ALLOWED_PROMO_ITEM_TYPES = new Set(['offer', 'discount', 'bundle', 'event', 'seasonal', 'custom']);
const ALLOWED_PROMO_TARGET_TYPES = new Set([
  'offers',
  'discounts',
  'bundles',
  'events',
  'brands',
  'brand',
  'category',
  'product',
  'shop',
  'request',
  'info',
  'url',
]);
const ALLOWED_PROMO_TEXT_POSITIONS = new Set(['bottom', 'center', 'top']);
const ALLOWED_PROMO_ASPECT_RATIOS = new Set(['16/9', '16/7', '21/9', '4/3', '3/2', '1/1']);
const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function sanitizeHexColor(raw: unknown, field: string, fallback: string): string {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw !== 'string') {
    throw new ValidationError(field, `Field "${field}" must be a hex color string.`);
  }
  const trimmed = raw.trim();
  if (!HEX_COLOR_RE.test(trimmed)) {
    throw new ValidationError(field, `Field "${field}" must be a valid hex color.`);
  }
  return trimmed;
}

function clampInt(raw: unknown, field: string, min: number, max: number, fallback: number): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const num = parseFiniteNumber(raw, field);
  return Math.max(min, Math.min(max, Math.round(num)));
}

function rejectDataUrlImage(raw: unknown, field: string): string {
  if (typeof raw === 'string' && raw.trim().toLowerCase().startsWith('data:')) {
    throw new ValidationError(
      field,
      'Base64 data URLs are not allowed for synchronized images. Upload to Google Drive or provide an HTTPS URL.',
    );
  }
  return sanitizeImageUrl(raw, field);
}

function parseJsonSettingInput(value: unknown, field: string): unknown {
  if (typeof value === 'string') {
    if (value.length > MAX_SETTING_VALUE_LEN) {
      throw new ValidationError(field, `${field} setting exceeds maximum length (45 KB).`);
    }
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed);
    } catch {
      throw new ValidationError(field, `${field} setting must be valid JSON.`);
    }
  }
  return value;
}

export function validatePromoCarouselItemsSetting(value: unknown): string {
  const parsed = parseJsonSettingInput(value, 'promoCarouselItems');
  if (parsed === null) return '[]';
  if (!Array.isArray(parsed)) {
    throw new ValidationError('promoCarouselItems', 'promoCarouselItems setting must be a JSON array.');
  }
  if (parsed.length > MAX_PROMO_CAROUSEL_ITEMS) {
    throw new ValidationError('promoCarouselItems', `Cannot exceed ${MAX_PROMO_CAROUSEL_ITEMS} promo items.`);
  }

  const seen = new Set<string>();
  const sanitized = parsed.map((entry, idx) => {
    const obj = asRecord(entry, `promoCarouselItems[${idx}]`);
    const id = requireSafeId(obj.id, `promoCarouselItems[${idx}].id`, 120);
    if (seen.has(id)) {
      throw new ValidationError(`promoCarouselItems[${idx}].id`, `Duplicate promo item id "${id}".`);
    }
    seen.add(id);

    const type = String(obj.type ?? 'custom').trim().toLowerCase();
    if (!ALLOWED_PROMO_ITEM_TYPES.has(type)) {
      throw new ValidationError(`promoCarouselItems[${idx}].type`, `Invalid promo item type "${type}".`);
    }
    const targetType = String(obj.targetType ?? 'offers').trim().toLowerCase();
    if (!ALLOWED_PROMO_TARGET_TYPES.has(targetType)) {
      throw new ValidationError(`promoCarouselItems[${idx}].targetType`, `Invalid target type "${targetType}".`);
    }
    const textPosition = String(obj.textPosition ?? 'bottom').trim().toLowerCase();
    if (!ALLOWED_PROMO_TEXT_POSITIONS.has(textPosition)) {
      throw new ValidationError(`promoCarouselItems[${idx}].textPosition`, `Invalid text position "${textPosition}".`);
    }
    const aspectRatio = String(obj.aspectRatio ?? '16/9').trim();
    if (!ALLOWED_PROMO_ASPECT_RATIOS.has(aspectRatio)) {
      throw new ValidationError(`promoCarouselItems[${idx}].aspectRatio`, `Invalid aspect ratio "${aspectRatio}".`);
    }

    const rawTargetVal = optionalText(obj.targetValue, `promoCarouselItems[${idx}].targetValue`, 500) ?? '';
    let targetValue = rawTargetVal;
    if (targetType === 'url' && targetValue) {
      targetValue = sanitizeImageUrl(targetValue, `promoCarouselItems[${idx}].targetValue`);
    }

    return {
      id,
      type,
      titleAr: optionalText(obj.titleAr, `promoCarouselItems[${idx}].titleAr`, 120) ?? '',
      titleEn: optionalText(obj.titleEn, `promoCarouselItems[${idx}].titleEn`, 120) ?? '',
      subtitleAr: optionalText(obj.subtitleAr, `promoCarouselItems[${idx}].subtitleAr`, 220) ?? '',
      subtitleEn: optionalText(obj.subtitleEn, `promoCarouselItems[${idx}].subtitleEn`, 220) ?? '',
      ctaLabelAr: optionalText(obj.ctaLabelAr, `promoCarouselItems[${idx}].ctaLabelAr`, 60) ?? '',
      ctaLabelEn: optionalText(obj.ctaLabelEn, `promoCarouselItems[${idx}].ctaLabelEn`, 60) ?? '',
      imageUrl: rejectDataUrlImage(obj.imageUrl, `promoCarouselItems[${idx}].imageUrl`),
      targetType,
      targetValue,
      textPosition,
      overlayColor: sanitizeHexColor(obj.overlayColor, `promoCarouselItems[${idx}].overlayColor`, '#0F2433'),
      overlayOpacity: clampInt(obj.overlayOpacity, `promoCarouselItems[${idx}].overlayOpacity`, 0, 100, 58),
      textColor: sanitizeHexColor(obj.textColor, `promoCarouselItems[${idx}].textColor`, '#FFFFFF'),
      titleSizePx: clampInt(obj.titleSizePx, `promoCarouselItems[${idx}].titleSizePx`, 12, 36, 18),
      subtitleSizePx: clampInt(obj.subtitleSizePx, `promoCarouselItems[${idx}].subtitleSizePx`, 10, 24, 12),
      cardWidthPx: clampInt(obj.cardWidthPx, `promoCarouselItems[${idx}].cardWidthPx`, 180, 960, 320),
      cardHeightPx: clampInt(obj.cardHeightPx, `promoCarouselItems[${idx}].cardHeightPx`, 100, 520, 190),
      aspectRatio,
      borderRadiusPx: clampInt(obj.borderRadiusPx, `promoCarouselItems[${idx}].borderRadiusPx`, 0, 40, 16),
      visible: obj.visible === undefined ? true : requireStrictBoolean(obj.visible, `promoCarouselItems[${idx}].visible`),
      order: obj.order === undefined ? idx + 1 : requireNonNegativeInteger(obj.order, `promoCarouselItems[${idx}].order`),
    };
  });

  const serialized = JSON.stringify(sanitized);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('promoCarouselItems', 'Serialized promo carousel data exceeds maximum length (45 KB).');
  }
  return serialized;
}

const ALLOWED_SECTION_KEYS = new Set([
  'promo_carousel',
  'quick_contact',
  'categories',
  'featured_products',
  'discounted_products',
  'new_arrivals',
  'brands',
  'trust_strip',
]);
const ALLOWED_FONTS = new Set(['Tajawal', 'Cairo', 'IBM Plex Sans Arabic', 'system']);
const ALLOWED_SHADOWS = new Set(['none', 'sm', 'md']);

export function validateStorefrontConfigSetting(value: unknown): string {
  const parsed = parseJsonSettingInput(value, 'storefrontConfig');
  if (parsed === null) return '{}';
  const obj = asRecord(parsed, 'storefrontConfig');

  const out: Record<string, unknown> = {};

  if (Array.isArray(obj.sectionOrder)) {
    const order: string[] = [];
    for (const rawKey of obj.sectionOrder) {
      const k = String(rawKey || '').trim();
      if (ALLOWED_SECTION_KEYS.has(k) && !order.includes(k)) order.push(k);
    }
    for (const k of ALLOWED_SECTION_KEYS) {
      if (!order.includes(k)) order.push(k);
    }
    out.sectionOrder = order;
  }

  if (obj.sectionVisibility && typeof obj.sectionVisibility === 'object' && !Array.isArray(obj.sectionVisibility)) {
    const visRaw = obj.sectionVisibility as Record<string, unknown>;
    const vis: Record<string, boolean> = {};
    for (const k of ALLOWED_SECTION_KEYS) {
      if (visRaw[k] !== undefined) {
        vis[k] = requireStrictBoolean(visRaw[k], `storefrontConfig.sectionVisibility.${k}`);
      }
    }
    out.sectionVisibility = vis;
  }

  if (obj.featuredLayout === 'carousel' || obj.featuredLayout === 'grid') {
    out.featuredLayout = obj.featuredLayout;
  }
  if (obj.featuredMobileCols !== undefined) {
    out.featuredMobileCols = Number(obj.featuredMobileCols) === 2 ? 2 : 3;
  }
  if (obj.featuredDesktopCols !== undefined) {
    const n = Number(obj.featuredDesktopCols);
    out.featuredDesktopCols = n === 4 ? 4 : n === 6 ? 6 : 5;
  }
  if (obj.carouselAutoplay !== undefined) {
    out.carouselAutoplay = requireStrictBoolean(obj.carouselAutoplay, 'storefrontConfig.carouselAutoplay');
  }
  if (obj.carouselIntervalMs !== undefined) {
    out.carouselIntervalMs = clampInt(obj.carouselIntervalMs, 'storefrontConfig.carouselIntervalMs', 1500, 12000, 3600);
  }
  if (obj.showTopStrip !== undefined) {
    out.showTopStrip = requireStrictBoolean(obj.showTopStrip, 'storefrontConfig.showTopStrip');
  }

  const numericBounds: Array<[string, number, number, number]> = [
    ['sectionPaddingYPx', 4, 64, 20],
    ['sectionGapPx', 4, 36, 12],
    ['logoSizePx', 36, 160, 88],
    ['headerHeightPx', 48, 96, 60],
    ['categoryIconSizePx', 36, 92, 58],
    ['categoryCardWidthPx', 56, 130, 78],
    ['productCardWidthPx', 120, 260, 168],
    ['productImageHeightPx', 80, 240, 140],
    ['promoHeightPx', 110, 420, 190],
    ['buttonHeightPx', 28, 56, 36],
    ['borderRadiusPx', 0, 28, 14],
    ['headingSizePx', 15, 36, 22],
    ['bodySizePx', 12, 20, 14],
  ];
  for (const [key, min, max, fallback] of numericBounds) {
    if (obj[key] !== undefined) {
      out[key] = clampInt(obj[key], `storefrontConfig.${key}`, min, max, fallback);
    }
  }

  const colorKeys = [
    'primaryColor',
    'primaryHoverColor',
    'secondaryColor',
    'accentColor',
    'backgroundColor',
    'surfaceColor',
    'textColor',
    'mutedTextColor',
    'buttonBgColor',
    'buttonTextColor',
    'borderColor',
  ];
  for (const key of colorKeys) {
    if (obj[key] !== undefined && obj[key] !== '') {
      out[key] = sanitizeHexColor(obj[key], `storefrontConfig.${key}`, '#1D6F8A');
    }
  }

  if (obj.fontFamily !== undefined) {
    const f = String(obj.fontFamily).trim();
    if (!ALLOWED_FONTS.has(f)) {
      throw new ValidationError('storefrontConfig.fontFamily', `Invalid fontFamily "${f}".`);
    }
    out.fontFamily = f;
  }
  if (obj.shadowLevel !== undefined) {
    const s = String(obj.shadowLevel).trim();
    if (!ALLOWED_SHADOWS.has(s)) {
      throw new ValidationError('storefrontConfig.shadowLevel', `Invalid shadowLevel "${s}".`);
    }
    out.shadowLevel = s;
  }

  const textKeys = [
    'pharmacyNameAr',
    'pharmacyNameEn',
    'searchPlaceholderAr',
    'searchPlaceholderEn',
    'featuredHeadingAr',
    'featuredHeadingEn',
    'viewAllProductsLabelAr',
    'viewAllProductsLabelEn',
    'categoriesHeadingAr',
    'categoriesHeadingEn',
    'discountedHeadingAr',
    'discountedHeadingEn',
    'newArrivalsHeadingAr',
    'newArrivalsHeadingEn',
    'brandsHeadingAr',
    'brandsHeadingEn',
    'contactPharmacyLabelAr',
    'contactPharmacyLabelEn',
    'chatPharmacistLabelAr',
    'chatPharmacistLabelEn',
    'navHomeLabelAr',
    'navHomeLabelEn',
    'navShopLabelAr',
    'navShopLabelEn',
    'navOffersLabelAr',
    'navOffersLabelEn',
    'navCartLabelAr',
    'navCartLabelEn',
    'navAccountLabelAr',
    'navAccountLabelEn',
  ];
  for (const key of textKeys) {
    if (obj[key] !== undefined) {
      out[key] = optionalText(obj[key], `storefrontConfig.${key}`, 120) ?? '';
    }
  }

  if (Array.isArray(obj.featuredProductIds)) {
    const ids: string[] = [];
    for (const rawId of obj.featuredProductIds.slice(0, 60)) {
      const id = requireSafeId(rawId, 'storefrontConfig.featuredProductIds[]', 120);
      if (!ids.includes(id)) ids.push(id);
    }
    out.featuredProductIds = ids;
  }

  const serialized = JSON.stringify(out);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('storefrontConfig', 'Serialized storefront config exceeds maximum length (45 KB).');
  }
  return serialized;
}

const MAX_GIFT_REWARDS = 40;

export function validateGiftPointsConfigSetting(value: unknown): string {
  const parsed = parseJsonSettingInput(value, 'giftPointsConfig');
  if (parsed === null) return '{}';
  const obj = asRecord(parsed, 'giftPointsConfig');

  const rewardsRaw = Array.isArray(obj.rewards) ? obj.rewards : [];
  if (rewardsRaw.length > MAX_GIFT_REWARDS) {
    throw new ValidationError('giftPointsConfig.rewards', `Cannot exceed ${MAX_GIFT_REWARDS} rewards.`);
  }
  const seen = new Set<string>();
  const rewards = rewardsRaw.map((entry, idx) => {
    const r = asRecord(entry, `giftPointsConfig.rewards[${idx}]`);
    const id = requireSafeId(r.id, `giftPointsConfig.rewards[${idx}].id`, 120);
    if (seen.has(id)) {
      throw new ValidationError(`giftPointsConfig.rewards[${idx}].id`, `Duplicate reward id "${id}".`);
    }
    seen.add(id);
    const titleAr = optionalText(r.titleAr, `giftPointsConfig.rewards[${idx}].titleAr`, 120) ?? '';
    const titleEn = optionalText(r.titleEn, `giftPointsConfig.rewards[${idx}].titleEn`, 120) ?? '';
    if (!titleAr && !titleEn) {
      throw new ValidationError(`giftPointsConfig.rewards[${idx}].titleAr`, 'Reward title is required.');
    }
    return {
      id,
      titleAr: titleAr || titleEn,
      titleEn: titleEn || titleAr,
      descriptionAr: optionalText(r.descriptionAr, `giftPointsConfig.rewards[${idx}].descriptionAr`, 300) ?? '',
      descriptionEn: optionalText(r.descriptionEn, `giftPointsConfig.rewards[${idx}].descriptionEn`, 300) ?? '',
      pointsCost: clampInt(r.pointsCost, `giftPointsConfig.rewards[${idx}].pointsCost`, 1, 1000000, 100),
      active: r.active === undefined ? true : requireStrictBoolean(r.active, `giftPointsConfig.rewards[${idx}].active`),
    };
  });

  const out = {
    enabled: obj.enabled === undefined ? true : requireStrictBoolean(obj.enabled, 'giftPointsConfig.enabled'),
    pointsPerAmount: clampInt(obj.pointsPerAmount, 'giftPointsConfig.pointsPerAmount', 0, 10000, 1),
    amountUnitLyd: clampInt(obj.amountUnitLyd, 'giftPointsConfig.amountUnitLyd', 1, 100000, 10),
    redeemPointsUnit: clampInt(obj.redeemPointsUnit, 'giftPointsConfig.redeemPointsUnit', 1, 1000000, 100),
    redeemValueLyd: Math.max(0, Math.min(100000, Number(parseFiniteNumber(obj.redeemValueLyd ?? 15, 'giftPointsConfig.redeemValueLyd').toFixed(2)))),
    minRedeemPoints: clampInt(obj.minRedeemPoints, 'giftPointsConfig.minRedeemPoints', 1, 1000000, 50),
    silverThresholdPts: clampInt(obj.silverThresholdPts, 'giftPointsConfig.silverThresholdPts', 1, 1000000, 60),
    goldThresholdPts: clampInt(obj.goldThresholdPts, 'giftPointsConfig.goldThresholdPts', 2, 1000000, 150),
    repeatOrderDiscountPercent: Math.max(0, Math.min(100, Number(parseFiniteNumber(obj.repeatOrderDiscountPercent ?? 5, 'giftPointsConfig.repeatOrderDiscountPercent').toFixed(2)))),
    repeatOrderMinCount: clampInt(obj.repeatOrderMinCount, 'giftPointsConfig.repeatOrderMinCount', 1, 1000, 2),
    birthdayBonusPoints: clampInt(obj.birthdayBonusPoints, 'giftPointsConfig.birthdayBonusPoints', 0, 100000, 25),
    seasonalMessageAr: optionalText(obj.seasonalMessageAr, 'giftPointsConfig.seasonalMessageAr', 300) ?? '',
    expiryEnabled: obj.expiryEnabled === undefined ? false : requireStrictBoolean(obj.expiryEnabled, 'giftPointsConfig.expiryEnabled'),
    pointsExpiryDays: clampInt(obj.pointsExpiryDays, 'giftPointsConfig.pointsExpiryDays', 0, 3650, 0),
    rewards,
  };

  const serialized = JSON.stringify(out);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('giftPointsConfig', 'Serialized Gift Points config exceeds maximum length (45 KB).');
  }
  return serialized;
}

const MAX_CATEGORY_META_ENTRIES = 80;
const MAX_SUBCATEGORY_META_PER_CAT = 60;

export function validateCategoryMetaSetting(value: unknown): string {
  const parsed = parseJsonSettingInput(value, 'categoryMeta');
  if (parsed === null) return '{}';
  const obj = asRecord(parsed, 'categoryMeta');

  const keys = Object.keys(obj);
  if (keys.length > MAX_CATEGORY_META_ENTRIES) {
    throw new ValidationError('categoryMeta', `Cannot exceed ${MAX_CATEGORY_META_ENTRIES} categories.`);
  }

  const out: Record<string, unknown> = {};
  for (const rawCatId of keys) {
    const catId = requireSafeId(rawCatId, `categoryMeta.${rawCatId}`, 120);
    const entry = asRecord(obj[rawCatId], `categoryMeta.${catId}`);
    const cleanEntry: Record<string, unknown> = {};

    if (entry.image !== undefined) {
      cleanEntry.image = rejectDataUrlImage(entry.image, `categoryMeta.${catId}.image`);
    }
    if (entry.descriptionAr !== undefined) {
      cleanEntry.descriptionAr = optionalText(entry.descriptionAr, `categoryMeta.${catId}.descriptionAr`, 500) ?? '';
    }
    if (entry.descriptionEn !== undefined) {
      cleanEntry.descriptionEn = optionalText(entry.descriptionEn, `categoryMeta.${catId}.descriptionEn`, 500) ?? '';
    }
    if (entry.subcategories && typeof entry.subcategories === 'object' && !Array.isArray(entry.subcategories)) {
      const subObj = entry.subcategories as Record<string, unknown>;
      const subKeys = Object.keys(subObj);
      if (subKeys.length > MAX_SUBCATEGORY_META_PER_CAT) {
        throw new ValidationError(
          `categoryMeta.${catId}.subcategories`,
          `Cannot exceed ${MAX_SUBCATEGORY_META_PER_CAT} subcategories per category.`,
        );
      }
      const cleanSubs: Record<string, unknown> = {};
      for (const rawSubId of subKeys) {
        const subId = requireSafeId(rawSubId, `categoryMeta.${catId}.subcategories.${rawSubId}`, 120);
        const sub = asRecord(subObj[rawSubId], `categoryMeta.${catId}.subcategories.${subId}`);
        cleanSubs[subId] = {
          ...(sub.nameAr !== undefined
            ? { nameAr: optionalText(sub.nameAr, `categoryMeta.${catId}.subcategories.${subId}.nameAr`, 120) ?? '' }
            : {}),
          ...(sub.nameEn !== undefined
            ? { nameEn: optionalText(sub.nameEn, `categoryMeta.${catId}.subcategories.${subId}.nameEn`, 120) ?? '' }
            : {}),
          ...(sub.image !== undefined
            ? { image: rejectDataUrlImage(sub.image, `categoryMeta.${catId}.subcategories.${subId}.image`) }
            : {}),
          ...(sub.active !== undefined
            ? { active: requireStrictBoolean(sub.active, `categoryMeta.${catId}.subcategories.${subId}.active`) }
            : {}),
        };
      }
      cleanEntry.subcategories = cleanSubs;
    }

    out[catId] = cleanEntry;
  }

  const serialized = JSON.stringify(out);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('categoryMeta', 'Serialized category metadata exceeds maximum length (45 KB).');
  }
  return serialized;
}

export function validateStockAdjustment(input: unknown): { productId: string; delta: number } {
  const obj = asRecord(input);
  const productId = requireSafeId(obj.productId ?? obj.id, 'productId');
  const delta = parseFiniteNumber(obj.delta, 'delta');
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > MAX_STOCK_DELTA) {
    throw new ValidationError(
      'delta',
      `Field "delta" must be a non-zero integer within ±${MAX_STOCK_DELTA}.`,
    );
  }
  return { productId, delta };
}

export type MediaEntityType = 'product' | 'category' | 'promotion' | 'banner' | 'logo';
export type AllowedMediaMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export const ALLOWED_MEDIA_ENTITY_TYPES = new Set<MediaEntityType>([
  'product',
  'category',
  'promotion',
  'banner',
  'logo',
]);

export const ALLOWED_MEDIA_MIME_TYPES = new Set<AllowedMediaMimeType>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_MEDIA_BINARY_BYTES = 2 * 1024 * 1024; // 2 MB

function verifyMagicBytes(bytes: Uint8Array, mimeType: AllowedMediaMimeType): boolean {
  if (bytes.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && // RIFF
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 // WEBP
    );
  }
  return false;
}

export function validateMediaEntityType(value: unknown, field = 'entityType'): MediaEntityType {
  if (typeof value !== 'string') {
    throw new ValidationError(field, `Field "${field}" must be a string.`);
  }
  const normalized = value.trim().toLowerCase() as MediaEntityType;
  if (!ALLOWED_MEDIA_ENTITY_TYPES.has(normalized)) {
    throw new ValidationError(field, 'Unsupported media entityType.');
  }
  return normalized;
}

export function validateMediaUploadPayload(input: unknown): {
  entityType: MediaEntityType;
  entityId: string;
  mimeType: AllowedMediaMimeType;
  dataBase64: string;
  sortOrder?: number;
} {
  const obj = asRecord(input);
  const entityType = validateMediaEntityType(obj.entityType, 'entityType');
  const entityId = requireSafeId(obj.entityId, 'entityId', 120);

  if (typeof obj.mimeType !== 'string') {
    throw new ValidationError('mimeType', 'Field "mimeType" must be a string.');
  }
  const mimeType = obj.mimeType.trim().toLowerCase() as AllowedMediaMimeType;
  if (!ALLOWED_MEDIA_MIME_TYPES.has(mimeType)) {
    throw new ValidationError('mimeType', 'Only JPEG, PNG, and WebP images are allowed. SVG is blocked.');
  }

  if (typeof obj.dataBase64 !== 'string') {
    throw new ValidationError('dataBase64', 'Field "dataBase64" must be a base64 string.');
  }
  const dataBase64 = obj.dataBase64.trim();
  if (!dataBase64 || dataBase64.startsWith('data:')) {
    throw new ValidationError('dataBase64', 'Provide raw base64 image data without a data: URL prefix.');
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(dataBase64)) {
    throw new ValidationError('dataBase64', 'Image payload is not valid base64.');
  }

  // Decode and inspect magic bytes before forwarding to Google Apps Script.
  let decoded: Uint8Array;
  try {
    const binary = atob(dataBase64);
    if (binary.length < 12) {
      throw new ValidationError('dataBase64', 'Image payload is empty or invalid.');
    }
    if (binary.length > MAX_MEDIA_BINARY_BYTES) {
      throw new ValidationError('dataBase64', 'Image exceeds maximum allowed size (2 MB).');
    }
    decoded = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      decoded[i] = binary.charCodeAt(i);
    }
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError('dataBase64', 'Failed to decode base64 image data.');
  }

  if (!verifyMagicBytes(decoded, mimeType)) {
    throw new ValidationError('dataBase64', 'Image file signature does not match declared MIME type.');
  }

  const out: {
    entityType: MediaEntityType;
    entityId: string;
    mimeType: AllowedMediaMimeType;
    dataBase64: string;
    sortOrder?: number;
  } = {
    entityType,
    entityId,
    mimeType,
    dataBase64,
  };

  if (obj.sortOrder !== undefined && obj.sortOrder !== null && obj.sortOrder !== '') {
    out.sortOrder = requireNonNegativeInteger(obj.sortOrder, 'sortOrder');
  }

  return out;
}

const MAX_ORDER_ITEMS = 50;
const MAX_QTY_PER_ITEM = 99;

export interface ValidatedPublicOrderPayload {
  idempotencyKey: string;
  customerName: string;
  phone: string;
  deliveryMethod: 'delivery' | 'pickup';
  address: string;
  notes: string;
  items: Array<{ productId: string; quantity: number }>;
}

/**
 * Validates public checkout submissions strictly.
 * Intentionally ignores any client-submitted prices, totals, discounts, delivery fees, or status;
 * Apps Script recalculates all monetary values from trusted Google Sheets data.
 */
export function validatePublicOrderPayload(input: unknown): ValidatedPublicOrderPayload {
  const obj = asRecord(input);
  const idempotencyKey = requireSafeId(obj.idempotencyKey, 'idempotencyKey', 80);
  const customerName = requireText(obj.customerName, 'customerName', 120);
  if (customerName.length < 2) {
    throw new ValidationError('customerName', 'Customer name must be at least 2 characters.');
  }

  const rawPhone = typeof obj.phone === 'string' || typeof obj.phone === 'number' ? String(obj.phone).trim() : '';
  if (!rawPhone || rawPhone.length > 30) {
    throw new ValidationError('phone', 'Please provide a valid phone number.');
  }
  const phoneDigits = rawPhone.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\s\-().+]/g, '');
  if (!/^\d+$/.test(phoneDigits) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    throw new ValidationError('phone', 'Phone number must contain between 7 and 15 digits.');
  }

  const deliveryMethodRaw = typeof obj.deliveryMethod === 'string' ? obj.deliveryMethod.trim().toLowerCase() : '';
  if (deliveryMethodRaw !== 'delivery' && deliveryMethodRaw !== 'pickup') {
    throw new ValidationError('deliveryMethod', 'Delivery method must be "delivery" or "pickup".');
  }

  let address = '';
  if (deliveryMethodRaw === 'delivery') {
    address = requireText(obj.address, 'address', 300);
    if (address.length < 5) {
      throw new ValidationError('address', 'Delivery address must be at least 5 characters.');
    }
  } else {
    address = optionalText(obj.address, 'address', 300) ?? '';
  }

  const notes = optionalText(obj.notes, 'notes', 500) ?? '';

  if (!Array.isArray(obj.items) || obj.items.length === 0) {
    throw new ValidationError('items', 'Order must contain at least one item.');
  }
  if (obj.items.length > MAX_ORDER_ITEMS) {
    throw new ValidationError('items', `Order cannot exceed ${MAX_ORDER_ITEMS} items.`);
  }

  const qtyByProduct = new Map<string, number>();
  obj.items.forEach((rawItem, idx) => {
    const item = asRecord(rawItem, `items[${idx}]`);
    const productId = requireSafeId(item.productId, `items[${idx}].productId`, 120);
    const quantity = requireNonNegativeInteger(item.quantity, `items[${idx}].quantity`);
    if (quantity < 1 || quantity > MAX_QTY_PER_ITEM) {
      throw new ValidationError(`items[${idx}].quantity`, `Quantity must be between 1 and ${MAX_QTY_PER_ITEM}.`);
    }
    const nextQty = (qtyByProduct.get(productId) || 0) + quantity;
    if (nextQty > MAX_QTY_PER_ITEM) {
      throw new ValidationError(
        `items[${idx}].quantity`,
        `Combined quantity for a single product cannot exceed ${MAX_QTY_PER_ITEM}.`,
      );
    }
    qtyByProduct.set(productId, nextQty);
  });

  const items = Array.from(qtyByProduct.entries()).map(([productId, quantity]) => ({ productId, quantity }));

  return {
    idempotencyKey,
    customerName,
    phone: rawPhone,
    deliveryMethod: deliveryMethodRaw,
    address,
    notes,
    items,
  };
}

/* ============================================================================
 * Customer–Pharmacist Chat Validators
 * ========================================================================== */

const CHAT_TOKEN_REGEX = /^[A-Za-z0-9_-]{32,128}$/;
const CHAT_PHONE_REGEX = /^[0-9+\-\s()]{6,25}$/;
const ALLOWED_CHAT_STATUSES = new Set(['open', 'pending', 'closed']);

export const MAX_CHAT_MESSAGE_CHARS = 2000;
export const MAX_CHAT_NAME_CHARS = 80;
export const MAX_CHAT_USERNAME_CHARS = 60;
export const MAX_CHAT_WA_LABEL_CHARS = 80;
export const MAX_CHAT_WA_MESSAGE_CHARS = 1000;

const ALLOWED_CHAT_ATTACHMENT_TYPES = new Set(['product', 'offer']);
const ALLOWED_CHAT_WA_PURPOSES = new Set(['complete_purchase', 'contact_pharmacy', 'send_location']);

export interface ValidatedChatAttachmentInput {
  type: 'product' | 'offer';
  id: string;
}

export interface ValidatedChatWhatsAppActionInput {
  purpose: 'complete_purchase' | 'contact_pharmacy' | 'send_location';
  label?: string;
  message?: string;
}

function sanitizeChatString(raw: unknown, field: string, minLen: number, maxLen: number): string {
  if (typeof raw !== 'string') {
    throw new ValidationError(field, `${field} must be a string.`);
  }
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  // eslint-disable-next-line no-control-regex
  const cleaned = normalized.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (cleaned.length < minLen) {
    throw new ValidationError(field, `${field} must be at least ${minLen} characters.`);
  }
  if (cleaned.length > maxLen) {
    throw new ValidationError(field, `${field} cannot exceed ${maxLen} characters.`);
  }
  return cleaned;
}

export function validateChatUsername(raw: unknown, field = 'username'): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') {
    throw new ValidationError(field, 'اسم المستخدم يجب أن يكون نصاً.');
  }
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return sanitizeChatString(trimmed, field, 1, MAX_CHAT_USERNAME_CHARS);
}

export function validateChatAttachmentInput(raw: unknown): ValidatedChatAttachmentInput {
  const obj = asRecord(raw, 'attachment');
  const rawType = typeof obj.type === 'string' ? obj.type.trim().toLowerCase() : '';
  if (!ALLOWED_CHAT_ATTACHMENT_TYPES.has(rawType)) {
    throw new ValidationError('attachment.type', 'نوع المرفق غير مدعوم.');
  }
  const id = requireSafeId(obj.id, 'attachment.id', 120);
  return { type: rawType as 'product' | 'offer', id };
}

export function validateChatWhatsAppActionInput(raw: unknown): ValidatedChatWhatsAppActionInput {
  const obj = asRecord(raw, 'whatsappAction');
  const rawPurpose = typeof obj.purpose === 'string' ? obj.purpose.trim().toLowerCase() : '';
  if (!ALLOWED_CHAT_WA_PURPOSES.has(rawPurpose)) {
    throw new ValidationError('whatsappAction.purpose', 'نوع إجراء واتساب غير مدعوم.');
  }
  const out: ValidatedChatWhatsAppActionInput = {
    purpose: rawPurpose as 'complete_purchase' | 'contact_pharmacy' | 'send_location',
  };
  if (obj.label !== undefined && obj.label !== null && String(obj.label).trim() !== '') {
    out.label = sanitizeChatString(obj.label, 'whatsappAction.label', 1, MAX_CHAT_WA_LABEL_CHARS);
  }
  if (obj.message !== undefined && obj.message !== null && String(obj.message).trim() !== '') {
    out.message = sanitizeChatString(obj.message, 'whatsappAction.message', 1, MAX_CHAT_WA_MESSAGE_CHARS);
  }
  return out;
}

export function validateChatAccessToken(raw: unknown, field = 'accessToken'): string {
  if (typeof raw !== 'string') {
    throw new ValidationError(field, 'Valid conversation access token is required.');
  }
  const token = raw.trim();
  if (!CHAT_TOKEN_REGEX.test(token)) {
    throw new ValidationError(field, 'Invalid conversation access token format.');
  }
  return token;
}

export function validateCreateChatConversationPayload(input: unknown): {
  customerName: string;
  customerPhone: string;
  initialMessage: string;
  initialAttachment?: ValidatedChatAttachmentInput;
  clientMessageId?: string;
} {
  const obj = asRecord(input);
  let customerName = 'زائر الصيدلية';
  if (obj.customerName !== undefined && obj.customerName !== null && String(obj.customerName).trim() !== '') {
    customerName = sanitizeChatString(obj.customerName, 'customerName', 1, MAX_CHAT_NAME_CHARS);
  }

  let rawPhone = '';
  if (obj.customerPhone !== undefined && obj.customerPhone !== null && String(obj.customerPhone).trim() !== '') {
    rawPhone = sanitizeChatString(obj.customerPhone, 'customerPhone', 6, 25);
    if (!CHAT_PHONE_REGEX.test(rawPhone)) {
      throw new ValidationError('customerPhone', 'رقم الهاتف المدخل غير صالح.');
    }
  }

  let initialMessage = '';
  if (obj.initialMessage !== undefined && obj.initialMessage !== null && String(obj.initialMessage).trim() !== '') {
    initialMessage = sanitizeChatString(obj.initialMessage, 'initialMessage', 1, MAX_CHAT_MESSAGE_CHARS);
  }

  let initialAttachment: ValidatedChatAttachmentInput | undefined;
  if (obj.initialAttachment !== undefined && obj.initialAttachment !== null) {
    initialAttachment = validateChatAttachmentInput(obj.initialAttachment);
  }

  let clientMessageId: string | undefined;
  if (obj.clientMessageId !== undefined && obj.clientMessageId !== null && String(obj.clientMessageId).trim() !== '') {
    clientMessageId = requireSafeId(obj.clientMessageId, 'clientMessageId', 120);
  }

  return { customerName, customerPhone: rawPhone, initialMessage, initialAttachment, clientMessageId };
}

export function validateChatMessagePayload(
  input: unknown,
  options: { allowWhatsAppAction?: boolean } = {},
): {
  messageText: string;
  clientMessageId?: string;
  attachment?: ValidatedChatAttachmentInput;
  whatsappAction?: ValidatedChatWhatsAppActionInput;
} {
  const obj = asRecord(input);
  let messageText = '';
  if (obj.messageText !== undefined && obj.messageText !== null && String(obj.messageText).trim() !== '') {
    messageText = sanitizeChatString(obj.messageText, 'messageText', 1, MAX_CHAT_MESSAGE_CHARS);
  }

  let attachment: ValidatedChatAttachmentInput | undefined;
  if (obj.attachment !== undefined && obj.attachment !== null) {
    attachment = validateChatAttachmentInput(obj.attachment);
  }

  let whatsappAction: ValidatedChatWhatsAppActionInput | undefined;
  if (options.allowWhatsAppAction && obj.whatsappAction !== undefined && obj.whatsappAction !== null) {
    whatsappAction = validateChatWhatsAppActionInput(obj.whatsappAction);
  }

  if (!messageText && !attachment && !whatsappAction) {
    throw new ValidationError('messageText', 'يرجى كتابة رسالة أو إرفاق منتج أو عرض.');
  }

  let clientMessageId: string | undefined;
  if (obj.clientMessageId !== undefined && obj.clientMessageId !== null && String(obj.clientMessageId).trim() !== '') {
    clientMessageId = requireSafeId(obj.clientMessageId, 'clientMessageId', 120);
  }
  return { messageText, clientMessageId, attachment, whatsappAction };
}

export function validateChatLookupPayload(input: unknown): Array<{ conversationId: string; accessToken: string }> {
  const obj = asRecord(input);
  if (!Array.isArray(obj.items)) {
    throw new ValidationError('items', 'items must be an array.');
  }
  if (obj.items.length > 25) {
    throw new ValidationError('items', 'Cannot look up more than 25 conversations at once.');
  }
  return obj.items.map((raw, idx) => {
    const item = asRecord(raw, `items[${idx}]`);
    const conversationId = requireSafeId(item.conversationId, `items[${idx}].conversationId`, 120);
    const accessToken = validateChatAccessToken(item.accessToken, `items[${idx}].accessToken`);
    return { conversationId, accessToken };
  });
}

export function parseChatRecoveryCode(input: unknown): { conversationId: string; accessToken: string } {
  const obj = asRecord(input);
  if (typeof obj.recoveryCode === 'string' && obj.recoveryCode.trim()) {
    const raw = obj.recoveryCode.trim();
    const dotIdx = raw.indexOf('.');
    if (dotIdx <= 0 || dotIdx === raw.length - 1) {
      throw new ValidationError('recoveryCode', 'Invalid recovery code format.');
    }
    const conversationId = requireSafeId(raw.slice(0, dotIdx).trim(), 'conversationId', 120);
    const accessToken = validateChatAccessToken(raw.slice(dotIdx + 1).trim(), 'accessToken');
    return { conversationId, accessToken };
  }
  const conversationId = requireSafeId(obj.conversationId, 'conversationId', 120);
  const accessToken = validateChatAccessToken(obj.accessToken, 'accessToken');
  return { conversationId, accessToken };
}

export function parseCustomerRecoveryCode(input: unknown): { customerId: string; accessToken: string } {
  const obj = asRecord(input);
  if (typeof obj.recoveryCode === 'string' && obj.recoveryCode.trim()) {
    const raw = obj.recoveryCode.trim();
    const dotIdx = raw.indexOf('.');
    if (dotIdx <= 0 || dotIdx === raw.length - 1) {
      throw new ValidationError('recoveryCode', 'صيغة رمز استعادة الحساب غير صالحة.');
    }
    const customerId = requireSafeId(raw.slice(0, dotIdx).trim(), 'customerId', 120);
    const accessToken = validateChatAccessToken(raw.slice(dotIdx + 1).trim(), 'accessToken');
    return { customerId, accessToken };
  }
  const customerId = requireSafeId(obj.customerId, 'customerId', 120);
  const accessToken = validateChatAccessToken(obj.accessToken, 'accessToken');
  return { customerId, accessToken };
}

export function validateLinkLegacyConversationPayload(input: unknown): {
  conversationId: string;
  legacyAccessToken: string;
} {
  const obj = asRecord(input);
  if (typeof obj.recoveryCode === 'string' && obj.recoveryCode.trim()) {
    const parsed = parseChatRecoveryCode({ recoveryCode: obj.recoveryCode });
    return { conversationId: parsed.conversationId, legacyAccessToken: parsed.accessToken };
  }
  const conversationId = requireSafeId(obj.conversationId, 'conversationId', 120);
  const legacyAccessToken = validateChatAccessToken(obj.legacyAccessToken, 'legacyAccessToken');
  return { conversationId, legacyAccessToken };
}

export function validateChatStatus(raw: unknown): 'open' | 'pending' | 'closed' {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!ALLOWED_CHAT_STATUSES.has(s)) {
    throw new ValidationError('status', 'Status must be open, pending, or closed.');
  }
  return s as 'open' | 'pending' | 'closed';
}

export function validateChatPagination(url: URL): { limit: number; before: string } {
  const rawLimit = Number(url.searchParams.get('limit') || '40');
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 40;
  const rawBefore = (url.searchParams.get('before') || '').trim();
  const before = rawBefore && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(rawBefore) ? rawBefore : '';
  return { limit, before };
}

// ─── Comprehensive Storefront, Meta, Promo Strip, Visual Editor, Orders & Gift Points Validators ───

const ALLOWED_AUDIENCE_FILTERS = new Set(['men', 'women', 'children', 'seniors', 'babies_diapers']);

export function validateProductMetaSetting(value: unknown): string {
  const parsed = parseJsonSettingInput(value, 'productMeta');
  if (parsed === null) return '{}';
  const obj = asRecord(parsed, 'productMeta');
  const keys = Object.keys(obj);
  if (keys.length > 500) {
    throw new ValidationError('productMeta', 'Cannot exceed 500 product metadata entries.');
  }
  const out: Record<string, unknown> = {};
  for (const rawId of keys) {
    const id = requireSafeId(rawId, `productMeta.${rawId}`, 120);
    const entry = asRecord(obj[rawId], `productMeta.${id}`);
    const clean: Record<string, unknown> = {};
    if (Array.isArray(entry.audiences)) {
      const auds: string[] = [];
      for (const a of entry.audiences) {
        const s = String(a || '').trim().toLowerCase();
        if (ALLOWED_AUDIENCE_FILTERS.has(s) && !auds.includes(s)) auds.push(s);
      }
      clean.audiences = auds;
    }
    if (entry.priceVisible !== undefined) {
      clean.priceVisible = requireStrictBoolean(entry.priceVisible, `productMeta.${id}.priceVisible`);
    }
    if (entry.deliveryEligible !== undefined) {
      clean.deliveryEligible = requireStrictBoolean(entry.deliveryEligible, `productMeta.${id}.deliveryEligible`);
    }
    if (entry.giftPointsEnabled !== undefined) {
      clean.giftPointsEnabled = requireStrictBoolean(entry.giftPointsEnabled, `productMeta.${id}.giftPointsEnabled`);
    }
    if (entry.giftPointsValue !== undefined && entry.giftPointsValue !== null && entry.giftPointsValue !== '') {
      clean.giftPointsValue = clampInt(entry.giftPointsValue, `productMeta.${id}.giftPointsValue`, 0, 100000, 0);
    }
    if (entry.deliveryAvailable !== undefined) {
      const da = requireStrictBoolean(entry.deliveryAvailable, `productMeta.${id}.deliveryAvailable`);
      clean.deliveryEligible = da;
      clean.deliveryAvailable = da;
    }
    // Extended basic & pharmaceutical metadata (admin-entered only, never fabricated)
    const strFields: Array<[string, number]> = [
      ['shortDescriptionAr', 300],
      ['shortDescriptionEn', 300],
      ['detailedDescriptionAr', 2500],
      ['detailedDescriptionEn', 2500],
      ['subcategoryId', 120],
      ['brandId', 120],
      ['barcode', 80],
      ['sku', 80],
      ['manufacturer', 160],
      ['countryOfOrigin', 100],
      ['activeIngredient', 300],
      ['strength', 120],
      ['dosageForm', 120],
      ['packageSize', 120],
      ['storageInstructions', 600],
      ['usageInstructions', 1200],
      ['warnings', 1200],
      ['discountStartDate', 30],
      ['discountEndDate', 30],
    ];
    for (const [k, maxLen] of strFields) {
      if (entry[k] !== undefined && entry[k] !== null) {
        const val = optionalText(entry[k], `productMeta.${id}.${k}`, maxLen);
        if (val !== undefined) clean[k] = val;
      }
    }
    if (entry.prescriptionRequired !== undefined) {
      clean.prescriptionRequired = requireStrictBoolean(entry.prescriptionRequired, `productMeta.${id}.prescriptionRequired`);
    }
    if (entry.featured !== undefined) {
      clean.featured = requireStrictBoolean(entry.featured, `productMeta.${id}.featured`);
    }
    if (entry.isNewArrival !== undefined) {
      clean.isNewArrival = requireStrictBoolean(entry.isNewArrival, `productMeta.${id}.isNewArrival`);
    }
    if (entry.previousPrice !== undefined && entry.previousPrice !== null && entry.previousPrice !== '') {
      const pp = parseFiniteNumber(entry.previousPrice, `productMeta.${id}.previousPrice`);
      if (pp < 0) throw new ValidationError(`productMeta.${id}.previousPrice`, 'السعر السابق يجب أن يكون صفراً أو أكبر.');
      clean.previousPrice = Math.round(pp * 100) / 100;
    }
    if (entry.discountPrice !== undefined && entry.discountPrice !== null && entry.discountPrice !== '') {
      const dp = parseFiniteNumber(entry.discountPrice, `productMeta.${id}.discountPrice`);
      if (dp < 0) throw new ValidationError(`productMeta.${id}.discountPrice`, 'سعر الخصم يجب أن يكون صفراً أو أكبر.');
      clean.discountPrice = Math.round(dp * 100) / 100;
    }
    if (Array.isArray(entry.searchSynonyms)) {
      clean.searchSynonyms = entry.searchSynonyms
        .slice(0, 40)
        .map((s) => String(s || '').trim().slice(0, 80))
        .filter(Boolean);
    }
    if (Array.isArray(entry.tags)) {
      clean.tags = entry.tags
        .slice(0, 30)
        .map((s) => String(s || '').trim().slice(0, 60))
        .filter(Boolean);
    }
    if (Array.isArray(entry.extraImages)) {
      clean.extraImages = entry.extraImages
        .slice(0, 12)
        .map((u, idx) => rejectDataUrlImage(u, `productMeta.${id}.extraImages[${idx}]`))
        .filter(Boolean);
    }
    if (entry.videoUrl !== undefined && entry.videoUrl !== null && String(entry.videoUrl).trim() !== '') {
      clean.videoUrl = rejectDataUrlImage(entry.videoUrl, `productMeta.${id}.videoUrl`);
    }
    out[id] = clean;
  }
  const serialized = JSON.stringify(out);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('productMeta', 'Serialized productMeta exceeds maximum length (45 KB).');
  }
  return serialized;
}

export function validateOfferMetaSetting(value: unknown): string {
  const parsed = parseJsonSettingInput(value, 'offerMeta');
  if (parsed === null) return '{}';
  const obj = asRecord(parsed, 'offerMeta');
  const keys = Object.keys(obj);
  if (keys.length > 300) {
    throw new ValidationError('offerMeta', 'Cannot exceed 300 offer metadata entries.');
  }
  const out: Record<string, unknown> = {};
  for (const rawId of keys) {
    const id = requireSafeId(rawId, `offerMeta.${rawId}`, 120);
    const entry = asRecord(obj[rawId], `offerMeta.${id}`);
    const clean: Record<string, unknown> = {};
    if (entry.giftPointsEnabled !== undefined) {
      clean.giftPointsEnabled = requireStrictBoolean(entry.giftPointsEnabled, `offerMeta.${id}.giftPointsEnabled`);
    }
    if (entry.giftPointsValue !== undefined && entry.giftPointsValue !== null && entry.giftPointsValue !== '') {
      clean.giftPointsValue = clampInt(entry.giftPointsValue, `offerMeta.${id}.giftPointsValue`, 0, 100000, 0);
    }
    if (entry.image !== undefined) {
      clean.image = rejectDataUrlImage(entry.image, `offerMeta.${id}.image`);
    }
    out[id] = clean;
  }
  const serialized = JSON.stringify(out);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('offerMeta', 'Serialized offerMeta exceeds maximum length (45 KB).');
  }
  return serialized;
}

const ALLOWED_PROMO_STRIP_KINDS = new Set([
  'image',
  'image_text',
  'product',
  'offer',
  'discount',
  'bundle',
  'event',
]);

const ALLOWED_PROMO_STRIP_DESTINATIONS = new Set([
  'category',
  'subcategory',
  'product',
  'offer',
  'bundle',
  'search',
  'chat',
  'route',
]);

function sanitizeSafeRouteOrUrl(raw: unknown, field: string): string {
  if (raw === undefined || raw === null) return '';
  const s = String(raw).trim();
  if (!s) return '';
  if (s.length > 500) {
    throw new ValidationError(field, `Field "${field}" is too long.`);
  }
  if (/^(javascript|data|vbscript):/i.test(s) || s.startsWith('//')) {
    throw new ValidationError(field, 'Unsafe destination URL.');
  }
  if (s.startsWith('/') || s.startsWith('https://')) {
    return s;
  }
  throw new ValidationError(field, 'Destination must start with "/" or "https://".');
}

export function validatePromoStripItemsSetting(value: unknown): string {
  const parsed = parseJsonSettingInput(value, 'promoStripItems');
  if (parsed === null) return '[]';
  if (!Array.isArray(parsed)) {
    throw new ValidationError('promoStripItems', 'promoStripItems must be a JSON array.');
  }
  if (parsed.length > 30) {
    throw new ValidationError('promoStripItems', 'Cannot exceed 30 promo strip items.');
  }
  const seen = new Set<string>();
  const sanitized = parsed.map((entry, idx) => {
    const obj = asRecord(entry, `promoStripItems[${idx}]`);
    const id = requireSafeId(obj.id, `promoStripItems[${idx}].id`, 120);
    if (seen.has(id)) {
      throw new ValidationError(`promoStripItems[${idx}].id`, `Duplicate promo strip item id "${id}".`);
    }
    seen.add(id);
    const kind = String(obj.kind ?? 'image_text').trim().toLowerCase();
    if (!ALLOWED_PROMO_STRIP_KINDS.has(kind)) {
      throw new ValidationError(`promoStripItems[${idx}].kind`, `Invalid promo strip kind "${kind}".`);
    }
    const destinationType = String(obj.destinationType ?? 'route').trim().toLowerCase();
    if (!ALLOWED_PROMO_STRIP_DESTINATIONS.has(destinationType)) {
      throw new ValidationError(`promoStripItems[${idx}].destinationType`, `Invalid destinationType "${destinationType}".`);
    }
    const destinationValue =
      destinationType === 'route'
        ? sanitizeSafeRouteOrUrl(obj.destinationValue, `promoStripItems[${idx}].destinationValue`)
        : (optionalText(obj.destinationValue, `promoStripItems[${idx}].destinationValue`, 300) ?? '');

    return {
      id,
      kind,
      titleAr: optionalText(obj.titleAr, `promoStripItems[${idx}].titleAr`, 100) ?? '',
      subtitleAr: optionalText(obj.subtitleAr, `promoStripItems[${idx}].subtitleAr`, 160) ?? '',
      badgeAr: optionalText(obj.badgeAr, `promoStripItems[${idx}].badgeAr`, 40) ?? '',
      imageUrl: rejectDataUrlImage(obj.imageUrl, `promoStripItems[${idx}].imageUrl`),
      bgColor: sanitizeHexColor(obj.bgColor, `promoStripItems[${idx}].bgColor`, '#F0F9FF'),
      textColor: sanitizeHexColor(obj.textColor, `promoStripItems[${idx}].textColor`, '#0F2433'),
      accentColor: sanitizeHexColor(obj.accentColor, `promoStripItems[${idx}].accentColor`, '#1D6F8A'),
      destinationType,
      destinationValue,
      chatPrefillMessage: optionalText(obj.chatPrefillMessage, `promoStripItems[${idx}].chatPrefillMessage`, 500) ?? '',
      enabled: obj.enabled === undefined ? true : requireStrictBoolean(obj.enabled, `promoStripItems[${idx}].enabled`),
      order: obj.order === undefined ? idx + 1 : requireNonNegativeInteger(obj.order, `promoStripItems[${idx}].order`),
    };
  });

  const serialized = JSON.stringify(sanitized);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('promoStripItems', 'Serialized promoStripItems exceeds maximum length (45 KB).');
  }
  return serialized;
}

export function validatePromoStripSettingsSetting(value: unknown): string {
  const parsed = parseJsonSettingInput(value, 'promoStripSettings');
  if (parsed === null) return '{}';
  const obj = asRecord(parsed, 'promoStripSettings');
  const out = {
    enabled: obj.enabled === undefined ? true : requireStrictBoolean(obj.enabled, 'promoStripSettings.enabled'),
    autoplay: obj.autoplay === undefined ? true : requireStrictBoolean(obj.autoplay, 'promoStripSettings.autoplay'),
    intervalMs: clampInt(obj.intervalMs, 'promoStripSettings.intervalMs', 1500, 15000, 4000),
    heightPx: clampInt(obj.heightPx, 'promoStripSettings.heightPx', 44, 180, 68),
    cardWidthPx: clampInt(obj.cardWidthPx, 'promoStripSettings.cardWidthPx', 120, 420, 210),
    borderRadiusPx: clampInt(obj.borderRadiusPx, 'promoStripSettings.borderRadiusPx', 0, 32, 12),
    showArrows: obj.showArrows === undefined ? true : requireStrictBoolean(obj.showArrows, 'promoStripSettings.showArrows'),
  };
  return JSON.stringify(out);
}

const ALLOWED_VISUAL_ICON_SHAPES = new Set(['none', 'circle', 'rounded', 'square']);
const ALLOWED_VISUAL_KINDS = new Set(['text', 'icon', 'image', 'button', 'banner', 'section']);

function sanitizeVisualOverride(raw: unknown, field: string): Record<string, unknown> {
  const obj = asRecord(raw, field);
  const out: Record<string, unknown> = {};
  if (obj.text !== undefined) out.text = optionalText(obj.text, `${field}.text`, 300) ?? '';
  if (obj.hidden !== undefined) out.hidden = requireStrictBoolean(obj.hidden, `${field}.hidden`);
  if (obj.deleted !== undefined) out.deleted = requireStrictBoolean(obj.deleted, `${field}.deleted`);
  if (obj.fontSizePx !== undefined && obj.fontSizePx !== null && obj.fontSizePx !== '') {
    out.fontSizePx = clampInt(obj.fontSizePx, `${field}.fontSizePx`, 10, 56, 16);
  }
  if (obj.fontWeight !== undefined && obj.fontWeight !== null && obj.fontWeight !== '') {
    const fw = clampInt(obj.fontWeight, `${field}.fontWeight`, 300, 900, 600);
    out.fontWeight = Math.round(fw / 100) * 100;
  }
  if (obj.textColor !== undefined && obj.textColor !== '') out.textColor = sanitizeHexColor(obj.textColor, `${field}.textColor`, '#0F2433');
  if (obj.iconColor !== undefined && obj.iconColor !== '') out.iconColor = sanitizeHexColor(obj.iconColor, `${field}.iconColor`, '#1D6F8A');
  if (obj.bgColor !== undefined && obj.bgColor !== '') out.bgColor = sanitizeHexColor(obj.bgColor, `${field}.bgColor`, '#FFFFFF');
  if (obj.borderColor !== undefined && obj.borderColor !== '') out.borderColor = sanitizeHexColor(obj.borderColor, `${field}.borderColor`, '#E2E8F0');
  if (obj.borderRadiusPx !== undefined && obj.borderRadiusPx !== null && obj.borderRadiusPx !== '') {
    out.borderRadiusPx = clampInt(obj.borderRadiusPx, `${field}.borderRadiusPx`, 0, 48, 12);
  }
  if (obj.iconSizePx !== undefined && obj.iconSizePx !== null && obj.iconSizePx !== '') {
    out.iconSizePx = clampInt(obj.iconSizePx, `${field}.iconSizePx`, 12, 72, 22);
  }
  if (obj.iconShape !== undefined && obj.iconShape !== '') {
    const shape = String(obj.iconShape).trim().toLowerCase();
    if (!ALLOWED_VISUAL_ICON_SHAPES.has(shape)) {
      throw new ValidationError(`${field}.iconShape`, `Invalid iconShape "${shape}".`);
    }
    out.iconShape = shape;
  }
  if (obj.imageUrl !== undefined) {
    out.imageUrl = rejectDataUrlImage(obj.imageUrl, `${field}.imageUrl`);
  }
  if (obj.widthPx !== undefined && obj.widthPx !== null && obj.widthPx !== '') {
    out.widthPx = clampInt(obj.widthPx, `${field}.widthPx`, 24, 1200, 200);
  }
  if (obj.heightPx !== undefined && obj.heightPx !== null && obj.heightPx !== '') {
    out.heightPx = clampInt(obj.heightPx, `${field}.heightPx`, 20, 600, 48);
  }
  if (obj.offsetX !== undefined && obj.offsetX !== null && obj.offsetX !== '') {
    out.offsetX = clampInt(obj.offsetX, `${field}.offsetX`, -400, 400, 0);
  }
  if (obj.offsetY !== undefined && obj.offsetY !== null && obj.offsetY !== '') {
    out.offsetY = clampInt(obj.offsetY, `${field}.offsetY`, -400, 400, 0);
  }
  return out;
}

function sanitizeVisualPayloadObj(raw: unknown, field: string): Record<string, unknown> {
  const obj = asRecord(raw, field);
  const elements: Record<string, unknown> = {};
  if (obj.elements && typeof obj.elements === 'object' && !Array.isArray(obj.elements)) {
    const elEntries = Object.entries(obj.elements as Record<string, unknown>);
    if (elEntries.length > 150) {
      throw new ValidationError(`${field}.elements`, 'Cannot exceed 150 visual element overrides.');
    }
    for (const [k, v] of elEntries) {
      const safeKey = requireSafeId(k, `${field}.elements.${k}`, 100);
      elements[safeKey] = sanitizeVisualOverride(v, `${field}.elements.${safeKey}`);
    }
  }
  const sectionOrder: string[] = [];
  if (Array.isArray(obj.sectionOrder)) {
    for (const rawKey of obj.sectionOrder.slice(0, 20)) {
      const k = requireSafeId(rawKey, `${field}.sectionOrder[]`, 80);
      if (!sectionOrder.includes(k)) sectionOrder.push(k);
    }
  }
  const duplicates: Array<Record<string, unknown>> = [];
  if (Array.isArray(obj.duplicates)) {
    for (let i = 0; i < Math.min(30, obj.duplicates.length); i++) {
      const d = asRecord(obj.duplicates[i], `${field}.duplicates[${i}]`);
      const id = requireSafeId(d.id, `${field}.duplicates[${i}].id`, 100);
      const sourceElementId = requireSafeId(d.sourceElementId, `${field}.duplicates[${i}].sourceElementId`, 100);
      const sectionKey = requireSafeId(d.sectionKey, `${field}.duplicates[${i}].sectionKey`, 80);
      const kind = String(d.kind ?? 'text').trim().toLowerCase();
      if (!ALLOWED_VISUAL_KINDS.has(kind)) {
        throw new ValidationError(`${field}.duplicates[${i}].kind`, `Invalid kind "${kind}".`);
      }
      const style = sanitizeVisualOverride(d.style ?? {}, `${field}.duplicates[${i}].style`);
      duplicates.push({
        id,
        sourceElementId,
        sectionKey,
        kind,
        label: optionalText(d.label, `${field}.duplicates[${i}].label`, 120) ?? '',
        style,
        order: d.order === undefined ? i + 1 : requireNonNegativeInteger(d.order, `${field}.duplicates[${i}].order`),
      });
    }
  }
  return {
    schemaVersion: 1,
    elements,
    sectionOrder,
    duplicates,
    updatedAt: optionalText(obj.updatedAt, `${field}.updatedAt`, 40) ?? new Date().toISOString(),
  };
}

export function validateVisualStorefrontSetting(value: unknown, field = 'storefrontPublished'): string {
  const parsed = parseJsonSettingInput(value, field);
  if (parsed === null) return '';
  const sanitized = sanitizeVisualPayloadObj(parsed, field);
  const serialized = JSON.stringify(sanitized);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError(field, `Serialized ${field} exceeds maximum length (45 KB).`);
  }
  return serialized;
}

export function validateStorefrontVersionsSetting(value: unknown): string {
  const parsed = parseJsonSettingInput(value, 'storefrontVersions');
  if (parsed === null) return '[]';
  if (!Array.isArray(parsed)) {
    throw new ValidationError('storefrontVersions', 'storefrontVersions must be a JSON array.');
  }
  const versions = parsed.slice(0, 12).map((entry, idx) => {
    const v = asRecord(entry, `storefrontVersions[${idx}]`);
    const versionId = requireSafeId(v.versionId, `storefrontVersions[${idx}].versionId`, 120);
    const label = optionalText(v.label, `storefrontVersions[${idx}].label`, 100) ?? versionId;
    const savedAt = optionalText(v.savedAt, `storefrontVersions[${idx}].savedAt`, 40) ?? new Date().toISOString();
    const payload = sanitizeVisualPayloadObj(v.payload, `storefrontVersions[${idx}].payload`);
    return { versionId, label, savedAt, payload };
  });
  const serialized = JSON.stringify(versions);
  if (serialized.length > MAX_SETTING_VALUE_LEN) {
    throw new ValidationError('storefrontVersions', 'Serialized storefrontVersions exceeds maximum length (45 KB).');
  }
  return serialized;
}

const ALLOWED_ORDER_STATUS_UPDATES = new Set([
  'new',
  'awaiting_confirmation',
  'pending',
  'preparing',
  'confirmed',
  'ready',
  'delivered',
  'cancelled',
]);

export function validateOrderStatusUpdate(input: unknown): { status: string } {
  const obj = asRecord(input);
  const status = String(obj.status ?? '').trim().toLowerCase();
  if (!ALLOWED_ORDER_STATUS_UPDATES.has(status)) {
    throw new ValidationError('status', 'حالة الطلب المحددة غير صالحة.');
  }
  return { status };
}

export function validateWhatsAppOrderPayload(input: unknown): {
  idempotencyKey: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  notes: string;
  whatsappMessage: string;
  items: Array<{ productId: string; quantity: number }>;
} {
  const obj = asRecord(input);
  const idempotencyKey = requireSafeId(obj.idempotencyKey, 'idempotencyKey', 120);
  const customerName = optionalText(obj.customerName, 'customerName', 160) || 'عميل واتساب';
  const customerPhone = optionalText(obj.customerPhone, 'customerPhone', 40) || '';
  const deliveryAddress = optionalText(obj.deliveryAddress, 'deliveryAddress', 400) || '';
  const notes = optionalText(obj.notes, 'notes', 500) || '';
  const whatsappMessage = optionalText(obj.whatsappMessage, 'whatsappMessage', 4000) || '';

  if (!Array.isArray(obj.items) || obj.items.length === 0) {
    throw new ValidationError('items', 'يجب أن يحتوي الطلب على منتج واحد على الأقل.');
  }
  if (obj.items.length > 50) {
    throw new ValidationError('items', 'لا يمكن تجاوز 50 منتجاً في الطلب الواحد.');
  }
  const items = obj.items.map((raw, idx) => {
    const it = asRecord(raw, `items[${idx}]`);
    const productId = requireSafeId(it.productId, `items[${idx}].productId`, 120);
    const qty = parseFiniteNumber(it.quantity, `items[${idx}].quantity`);
    if (!Number.isInteger(qty) || qty < 1 || qty > 999) {
      throw new ValidationError(`items[${idx}].quantity`, 'كمية المنتج يجب أن تكون عدداً صحيحاً بين 1 و 999.');
    }
    return { productId, quantity: qty };
  });

  return { idempotencyKey, customerName, customerPhone, deliveryAddress, notes, whatsappMessage, items };
}

export function validateGiftPointDecision(input: unknown): {
  orderId: string;
  sourceType: 'product' | 'offer';
  sourceId: string;
  approvalStatus: 'approved' | 'refused';
  notes: string;
} {
  const obj = asRecord(input);
  const orderId = requireSafeId(obj.orderId, 'orderId', 120);
  const rawType = String(obj.sourceType ?? 'product').trim().toLowerCase();
  if (rawType !== 'product' && rawType !== 'offer') {
    throw new ValidationError('sourceType', 'sourceType must be product or offer.');
  }
  const sourceId = requireSafeId(obj.sourceId, 'sourceId', 120);
  const rawDecision = String(obj.approvalStatus ?? '').trim().toLowerCase();
  if (rawDecision !== 'approved' && rawDecision !== 'refused') {
    throw new ValidationError('approvalStatus', 'قرار نقاط الهدايا يجب أن يكون approved أو refused.');
  }
  const notes = optionalText(obj.notes, 'notes', 500) || '';
  return { orderId, sourceType: rawType, sourceId, approvalStatus: rawDecision, notes };
}

// ─── Hierarchical Catalog Validators (Subcategories, Brands, Relations, Batches) ───

const ALLOWED_RELATION_TYPES = new Set(['similar', 'alternative', 'complementary']);

export function validateReorderItemsPayload(input: unknown): {
  items: Array<{ id: string; sortOrder: number }>;
} {
  const obj = asRecord(input);
  if (!Array.isArray(obj.items) || obj.items.length === 0) {
    throw new ValidationError('items', 'يجب تمرير قائمة العناصر لإعادة الترتيب.');
  }
  if (obj.items.length > 200) {
    throw new ValidationError('items', 'لا يمكن إعادة ترتيب أكثر من 200 عنصر دفعة واحدة.');
  }
  const items = obj.items.map((raw, idx) => {
    const it = asRecord(raw, `items[${idx}]`);
    return {
      id: requireSafeId(it.id, `items[${idx}].id`, 120),
      sortOrder: requireNonNegativeInteger(it.sortOrder, `items[${idx}].sortOrder`),
    };
  });
  return { items };
}

export function validateSubcategoryPayload(input: unknown, idOverride?: string): Record<string, unknown> {
  const obj = asRecord(input);
  const out: Record<string, unknown> = {};
  if (idOverride) {
    out.id = requireSafeId(idOverride, 'id', 120);
  } else if (obj.id !== undefined && obj.id !== '') {
    out.id = requireSafeId(obj.id, 'id', 120);
  }
  if (!idOverride || obj.name !== undefined) {
    const name = optionalText(obj.name, 'name', 140) || '';
    if (!name) throw new ValidationError('name', 'اسم القسم الفرعي مطلوب.');
    out.name = name;
  }
  if (obj.description !== undefined) out.description = optionalText(obj.description, 'description', 500) ?? '';
  if (!idOverride || obj.categoryId !== undefined) {
    out.categoryId = requireSafeId(obj.categoryId, 'categoryId', 120);
  }
  if (obj.imageUrl !== undefined) out.imageUrl = rejectDataUrlImage(obj.imageUrl, 'imageUrl');
  if (obj.sortOrder !== undefined) out.sortOrder = requireNonNegativeInteger(obj.sortOrder, 'sortOrder');
  if (obj.active !== undefined) out.active = requireStrictBoolean(obj.active, 'active');
  return out;
}

export function validateBrandPayload(input: unknown, idOverride?: string): Record<string, unknown> {
  const obj = asRecord(input);
  const out: Record<string, unknown> = {};
  if (idOverride) {
    out.id = requireSafeId(idOverride, 'id', 120);
  } else if (obj.id !== undefined && obj.id !== '') {
    out.id = requireSafeId(obj.id, 'id', 120);
  }
  if (!idOverride || obj.name !== undefined) {
    const name = optionalText(obj.name, 'name', 140) || '';
    if (!name) throw new ValidationError('name', 'اسم العلامة التجارية مطلوب.');
    out.name = name;
  }
  if (obj.description !== undefined) out.description = optionalText(obj.description, 'description', 600) ?? '';
  if (obj.logoUrl !== undefined) out.logoUrl = rejectDataUrlImage(obj.logoUrl, 'logoUrl');
  if (obj.coverImageUrl !== undefined) out.coverImageUrl = rejectDataUrlImage(obj.coverImageUrl, 'coverImageUrl');
  if (obj.sortOrder !== undefined) out.sortOrder = requireNonNegativeInteger(obj.sortOrder, 'sortOrder');
  if (obj.active !== undefined) out.active = requireStrictBoolean(obj.active, 'active');
  return out;
}

export function validateProductRelationPayload(input: unknown, idOverride?: string): Record<string, unknown> {
  const obj = asRecord(input);
  const out: Record<string, unknown> = {};
  if (idOverride) {
    out.id = requireSafeId(idOverride, 'id', 120);
  }
  if (!idOverride) {
    const productId = requireSafeId(obj.productId, 'productId', 120);
    const relatedProductId = requireSafeId(obj.relatedProductId, 'relatedProductId', 120);
    if (productId === relatedProductId) {
      throw new ValidationError('relatedProductId', 'لا يمكن ربط المنتج بنفسه.');
    }
    out.productId = productId;
    out.relatedProductId = relatedProductId;
  }
  if (!idOverride || obj.relationType !== undefined) {
    const rt = String(obj.relationType ?? '').trim().toLowerCase();
    if (!ALLOWED_RELATION_TYPES.has(rt)) {
      throw new ValidationError('relationType', 'نوع العلاقة يجب أن يكون similar أو alternative أو complementary.');
    }
    out.relationType = rt;
  }
  if (obj.sortOrder !== undefined) out.sortOrder = requireNonNegativeInteger(obj.sortOrder, 'sortOrder');
  if (obj.active !== undefined) out.active = requireStrictBoolean(obj.active, 'active');
  return out;
}

export function validateProductBatchPayload(input: unknown, idOverride?: string): Record<string, unknown> {
  const obj = asRecord(input);
  const out: Record<string, unknown> = {};
  if (idOverride) {
    out.id = requireSafeId(idOverride, 'id', 120);
  }
  if (!idOverride) {
    out.productId = requireSafeId(obj.productId, 'productId', 120);
  }
  if (!idOverride || obj.batchNumber !== undefined) {
    const bn = optionalText(obj.batchNumber, 'batchNumber', 80) || '';
    if (!bn) throw new ValidationError('batchNumber', 'رقم التشغيلة مطلوب.');
    out.batchNumber = bn;
  }
  if (!idOverride || obj.quantity !== undefined) {
    out.quantity = requireNonNegativeInteger(obj.quantity, 'quantity');
  }
  if (obj.expiryDate !== undefined) out.expiryDate = optionalText(obj.expiryDate, 'expiryDate', 30) ?? '';
  if (obj.purchaseDate !== undefined) out.purchaseDate = optionalText(obj.purchaseDate, 'purchaseDate', 30) ?? '';
  if (obj.supplier !== undefined) out.supplier = optionalText(obj.supplier, 'supplier', 140) ?? '';
  if (obj.costPrice !== undefined && obj.costPrice !== '' && obj.costPrice !== null) {
    const cp = parseFiniteNumber(obj.costPrice, 'costPrice');
    if (cp < 0) throw new ValidationError('costPrice', 'سعر التكلفة يجب أن يكون صفراً أو أكبر.');
    out.costPrice = Math.round(cp * 100) / 100;
  }
  return out;
}

