import { Offer, Promotion, PromotionType } from '../types/pharmacy';
import type { SheetSettingRow } from '../services/adminApi';

const PENDING_ORDER_KEY_STORAGE = 'albasma_pending_order_idempotency_v1';
const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;

const SERVER_VERIFIABLE_PROMO_TYPES = new Set<PromotionType>([
  'product_discount',
  'category_discount',
  'brand_discount',
  'group_discount',
  'buy_x_get_y_free',
  'buy_x_get_discount',
  'multi_unit',
  'bundle',
  'min_order_discount',
  'free_delivery',
]);

const DEFINITIVE_PRE_WRITE_ERROR_CODES = new Set<string>([
  'VALIDATION_ERROR',
  'INSUFFICIENT_STOCK',
  'NOT_FOUND',
  'CONFLICT',
  'EMPTY_CART',
  'RATE_LIMITED',
  'CSRF_REJECTED',
  'METHOD_NOT_ALLOWED',
  'SCHEMA_MISMATCH',
  'LOCK_TIMEOUT',
  'BACKEND_UNAVAILABLE',
]);

export interface PendingOrderIdempotency {
  key: string;
  cartSignature: string;
  mayHaveSubmitted: boolean;
  createdAt: string;
}

/**
 * Generates a collision-resistant idempotency key compatible with Apps Script
 * and Worker SAFE_IDENTIFIER validation (<= 80 chars).
 * Never uses Math.random().
 */
export function createOrderIdempotencyKey(): string {
  const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `ord-${cryptoApi.randomUUID()}`.slice(0, 80);
  }
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoApi.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `ord-${hex}`.slice(0, 80);
  }
  // Last-resort monotonic timestamp key (non-predictable environments without Web Crypto).
  return `ord-${Date.now().toString(36)}-${Math.floor(performance.now() * 1000).toString(36)}`.slice(0, 80);
}

export function isValidIdempotencyKey(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 80 && SAFE_ID_RE.test(value);
}

export function isDefinitivePreWriteOrderError(code?: string): boolean {
  if (!code) return false;
  return DEFINITIVE_PRE_WRITE_ERROR_CODES.has(code);
}

function getSafeSessionStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Storage unavailable (private mode / sandbox).
  }
  return null;
}

export function loadPendingOrderIdempotency(storage?: Storage | null): PendingOrderIdempotency | null {
  const store = storage ?? getSafeSessionStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(PENDING_ORDER_KEY_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingOrderIdempotency>;
    if (!isValidIdempotencyKey(parsed.key)) return null;
    return {
      key: parsed.key,
      cartSignature: typeof parsed.cartSignature === 'string' ? parsed.cartSignature : '',
      mayHaveSubmitted: Boolean(parsed.mayHaveSubmitted),
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function savePendingOrderIdempotency(
  entry: PendingOrderIdempotency,
  storage?: Storage | null,
): void {
  const store = storage ?? getSafeSessionStorage();
  if (!store) return;
  try {
    store.setItem(PENDING_ORDER_KEY_STORAGE, JSON.stringify(entry));
  } catch {
    // Best-effort persistence.
  }
}

export function clearPendingOrderIdempotency(storage?: Storage | null): void {
  const store = storage ?? getSafeSessionStorage();
  if (!store) return;
  try {
    store.removeItem(PENDING_ORDER_KEY_STORAGE);
  } catch {
    // Best-effort cleanup.
  }
}

/**
 * Parses the optional `promotionsConfig` JSON row from Google Sheets `Settings`.
 * Filters strictly to server-verifiable promotion types so checkout pricing
 * matches Apps Script `calculateOrderPricingServer_()` identically.
 */
export function parsePromotionsConfigSetting(rows: SheetSettingRow[]): Promotion[] {
  const entry = rows.find((r) => String(r.key || '').trim() === 'promotionsConfig');
  if (!entry) return [];

  let parsed: unknown = entry.value;
  if (typeof parsed === 'string') {
    const trimmed = parsed.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];

  const out: Promotion[] = [];
  for (let i = 0; i < parsed.length && out.length < 100; i++) {
    const raw = parsed[i];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const p = raw as Record<string, unknown>;
    const type = String(p.type || '').trim() as PromotionType;
    if (!SERVER_VERIFIABLE_PROMO_TYPES.has(type)) continue;

    const discountType = String(p.discountType || 'percent').trim() === 'fixed' ? 'fixed' : 'percent';
    let discountValue = Number(p.discountValue);
    if (!Number.isFinite(discountValue) || discountValue < 0) discountValue = 0;
    if (discountType === 'percent' && discountValue > 100) discountValue = 100;

    const activeRaw = p.active;
    const active =
      activeRaw === undefined
        ? true
        : activeRaw === true ||
          String(activeRaw).trim().toLowerCase() === 'true' ||
          String(activeRaw).trim() === '1' ||
          String(activeRaw).trim().toLowerCase() === 'yes';

    out.push({
      id: String(p.id || `promo-${i}`).trim(),
      nameAr: String(p.nameAr || p.titleAr || p.name || '').trim(),
      nameEn: String(p.nameEn || p.titleEn || p.nameAr || p.titleAr || '').trim(),
      descriptionAr: String(p.descriptionAr || p.nameAr || p.titleAr || '').trim(),
      descriptionEn: typeof p.descriptionEn === 'string' ? p.descriptionEn.trim() : undefined,
      type,
      discountType,
      discountValue,
      maxDiscount:
        p.maxDiscount !== undefined && p.maxDiscount !== null && Number(p.maxDiscount) > 0
          ? Number(p.maxDiscount)
          : undefined,
      minOrderValue:
        p.minOrderValue !== undefined && p.minOrderValue !== null && Number(p.minOrderValue) > 0
          ? Number(p.minOrderValue)
          : undefined,
      minQty:
        p.minQty !== undefined && p.minQty !== null && Number(p.minQty) > 0
          ? Math.floor(Number(p.minQty))
          : undefined,
      freeQty:
        p.freeQty !== undefined && p.freeQty !== null && Number(p.freeQty) > 0
          ? Math.floor(Number(p.freeQty))
          : undefined,
      bundlePrice:
        p.bundlePrice !== undefined && p.bundlePrice !== null && Number(p.bundlePrice) > 0
          ? Number(p.bundlePrice)
          : undefined,
      priority: Number.isFinite(Number(p.priority)) ? Number(p.priority) : 0,
      active,
      startDate: p.startDate ? String(p.startDate).trim() : '',
      endDate: p.endDate ? String(p.endDate).trim() : '',
      productIds: Array.isArray(p.productIds)
        ? p.productIds.map((x) => String(x || '').trim()).filter(Boolean)
        : [],
      categoryIds: Array.isArray(p.categoryIds)
        ? p.categoryIds.map((x) => String(x || '').trim()).filter(Boolean)
        : [],
      brandIds: Array.isArray(p.brandIds)
        ? p.brandIds.map((x) => String(x || '').trim()).filter(Boolean)
        : [],
      targetAudience: 'shared',
    });
  }
  return out;
}

/**
 * Mirrors Apps Script `offersToOrderPromotions_()` so synced Google Sheets
 * `Offers` rows evaluate identically in Checkout and on the server.
 */
export function offersToServerPromotions(offers: Offer[]): Promotion[] {
  const out: Promotion[] = [];
  for (let i = 0; i < offers.length; i++) {
    const offer = offers[i];
    if (!offer || !offer.active) continue;
    let pct = Number(offer.discountPercent);
    if (!Number.isFinite(pct) || pct <= 0) continue;
    if (pct > 100) pct = 100;
    const productIds = Array.isArray(offer.productIds)
      ? offer.productIds.map((s) => String(s || '').trim()).filter(Boolean)
      : [];
    const catId = offer.categoryId ? String(offer.categoryId).trim() : '';
    const categoryIds = catId ? [catId] : [];
    if (productIds.length === 0 && categoryIds.length === 0) continue;

    out.push({
      id: `offer-${String(offer.id || i).trim()}`,
      nameAr: offer.titleAr || 'عرض خاص',
      nameEn: offer.titleEn || offer.titleAr || 'Special offer',
      descriptionAr: offer.descriptionAr || offer.titleAr || '',
      descriptionEn: offer.descriptionEn || offer.titleEn || '',
      type: productIds.length > 0 ? 'group_discount' : 'category_discount',
      discountType: 'percent',
      discountValue: pct,
      priority: -1,
      active: true,
      startDate: offer.startDate || '',
      endDate: offer.endDate || '',
      productIds,
      categoryIds,
      brandIds: [],
      targetAudience: offer.targetAudience || 'shared',
    });
  }
  return out;
}

/**
 * Builds the exact list of server-verifiable promotions (excluding un-synced
 * local demo seeds, repeat_purchase, and loyalty_offer).
 */
export function buildServerVerifiablePromotions(
  syncedPromotionsConfig: Promotion[],
  syncedOffers: Offer[],
): Promotion[] {
  const safeSynced = syncedPromotionsConfig.filter((p) => SERVER_VERIFIABLE_PROMO_TYPES.has(p.type));
  return [...safeSynced, ...offersToServerPromotions(syncedOffers)];
}
