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
  // Admin-only pharmacy contact keys (intentionally EXCLUDED from public doGet settings)
  'phone',
  'whatsapp',
  'address',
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
