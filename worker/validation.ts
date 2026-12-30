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
