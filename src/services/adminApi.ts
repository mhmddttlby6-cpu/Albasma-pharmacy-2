import { apiRequest, ApiJsonResponse } from './apiClient';
import type { PublicMediaAsset } from './mediaApi';
import { Category, GalleryCategory, GalleryItem, Offer, PharmacySettings, Product, TargetAudience } from '../types/pharmacy';

/**
 * Field synchronization matrix matching the confirmed Google Sheets schemas.
 * Existing sheet headers are unchanged in Phase 3.
 */
export const SYNCED_PRODUCT_FIELDS = [
  'id',
  'name (nameAr)',
  'description (descriptionAr)',
  'category (categoryId)',
  'price',
  'stock',
  'imageUrl (image)',
  'keywords (searchKeywords)',
  'gender (targetAudience)',
  'active',
  'createdAt',
  'updatedAt',
] as const;

export const LOCAL_ONLY_PRODUCT_FIELDS = [
  'nameEn',
  'sku',
  'brand / brandId',
  'subcategoryId / extraCategoryIds',
  'images[] (additional gallery images)',
  'descriptionEn',
  'offerPrice',
  'minStock',
  'unitAr / unitEn',
  'batchNumber / expirationDate',
  'featured / bestSeller / recentlyAdded',
  'featuresAr / attributesAr / usageInfoAr / warningsAr / storageAr / tags',
] as const;

export const SYNCED_CATEGORY_FIELDS = [
  'id',
  'name (nameAr)',
  'description (descriptionAr)',
  'imageUrl (image)',
  'active',
] as const;

export const LOCAL_ONLY_CATEGORY_FIELDS = [
  'nameEn',
  'slug',
  'descriptionEn',
  'subcategories[]',
  'iconName',
  'accentTone',
  'targetAudience',
  'order',
] as const;

export const ADMIN_ONLY_SETTING_KEYS = ['phone', 'address'] as const;

export interface SheetProductRow {
  id?: string;
  name?: string;
  description?: string;
  category?: string;
  price?: number | string;
  stock?: number | string;
  imageUrl?: string;
  keywords?: string;
  gender?: string;
  active?: boolean | string | number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SheetCategoryRow {
  id?: string;
  name?: string;
  description?: string;
  imageUrl?: string;
  active?: boolean | string | number;
}

export interface SheetOfferRow {
  id?: string;
  title?: string;
  titleAr?: string;
  titleEn?: string;
  description?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  discountPercent?: number | string;
  startDate?: string;
  endDate?: string;
  categoryId?: string;
  productIds?: string;
  targetAudience?: string;
  active?: boolean | string | number;
}

export interface SheetSettingRow {
  key?: string;
  value?: unknown;
}

export interface PublicCatalogResponse {
  products: SheetProductRow[];
  categories: SheetCategoryRow[];
  offers: SheetOfferRow[];
  settings: SheetSettingRow[];
  media?: PublicMediaAsset[];
}

export interface AdminSessionResponse {
  ok: true;
  authenticated: boolean;
  configured: boolean;
  expiresAt?: number;
}

function parseBoolFlag(value: unknown, fallback = true): boolean {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  if (typeof value === 'string') {
    const s = value.trim().toLowerCase();
    if (s === 'true' || s === '1' || s === 'yes' || s === 'active' || s === 'نعم') return true;
    if (s === 'false' || s === '0' || s === 'no' || s === 'inactive' || s === 'لا') return false;
  }
  return fallback;
}

function normalizeAudience(value: unknown): TargetAudience {
  const s = String(value ?? '').trim().toLowerCase();
  if (s === 'men' || s === 'رجالي') return 'men';
  if (s === 'women' || s === 'نسائي') return 'women';
  return 'shared';
}

export function isRemoteSafeImageUrl(url: string | undefined): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('//')) return false;
  return trimmed.startsWith('https://') || trimmed.startsWith('/');
}

export function mapSheetProductToFrontend(row: SheetProductRow, existing?: Product): Product {
  const id = String(row.id || existing?.id || '').trim();
  const name = String(row.name ?? existing?.nameAr ?? '').trim();
  const description = String(row.description ?? existing?.descriptionAr ?? '').trim();
  const categoryId = String(row.category ?? existing?.categoryId ?? '').trim();
  const priceNum = Number(row.price);
  const stockNum = Number(row.stock);
  const imageUrl = String(row.imageUrl ?? existing?.image ?? '').trim();
  const keywordsRaw = String(row.keywords ?? '').trim();
  const keywords = keywordsRaw
    ? keywordsRaw.split(/[,،]/).map((k) => k.trim()).filter(Boolean)
    : existing?.searchKeywords || [];

  return {
    id,
    sku: existing?.sku || id,
    nameAr: name,
    nameEn: existing?.nameEn || name,
    brand: existing?.brand || '',
    brandId: existing?.brandId,
    categoryId,
    subcategoryId: existing?.subcategoryId || '',
    extraCategoryIds: existing?.extraCategoryIds || [],
    image: imageUrl || existing?.image || '',
    images: imageUrl ? [imageUrl] : existing?.images || [],
    descriptionAr: description,
    descriptionEn: existing?.descriptionEn || '',
    featuresAr: existing?.featuresAr,
    attributesAr: existing?.attributesAr,
    usageInfoAr: existing?.usageInfoAr,
    warningsAr: existing?.warningsAr,
    storageAr: existing?.storageAr,
    tags: existing?.tags,
    searchKeywords: keywords,
    targetAudience: normalizeAudience(row.gender ?? existing?.targetAudience),
    price: Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : existing?.price || 0,
    offerPrice: existing?.offerPrice ?? null,
    stock: Number.isFinite(stockNum) && stockNum >= 0 ? Math.floor(stockNum) : existing?.stock || 0,
    minStock: existing?.minStock ?? 5,
    unitAr: existing?.unitAr || 'عبوة',
    unitEn: existing?.unitEn || 'Unit',
    active: parseBoolFlag(row.active, existing?.active ?? true),
    featured: existing?.featured ?? false,
    bestSeller: existing?.bestSeller ?? false,
    recentlyAdded: existing?.recentlyAdded ?? false,
    createdAt: String(row.createdAt || existing?.createdAt || new Date().toISOString().split('T')[0]),
    batchNumber: existing?.batchNumber || '',
    expirationDate: existing?.expirationDate || '',
    soldCount: existing?.soldCount ?? 0,
    requestCount: existing?.requestCount ?? 0,
    requiresPharmacistNote: existing?.requiresPharmacistNote,
  };
}

export function mapFrontendProductToSheetPayload(product: {
  id: string;
  nameAr: string;
  descriptionAr: string;
  categoryId: string;
  price: number;
  stock: number;
  image: string;
  searchKeywords?: string[];
  targetAudience?: TargetAudience;
  active: boolean;
}) {
  return {
    id: product.id.trim(),
    name: product.nameAr.trim(),
    description: product.descriptionAr.trim(),
    category: product.categoryId.trim(),
    price: Number(product.price),
    stock: Math.floor(Number(product.stock)),
    imageUrl: (product.image || '').trim(),
    keywords: (product.searchKeywords || []).join(', '),
    gender: product.targetAudience || 'shared',
    active: Boolean(product.active),
  };
}

export function mapSheetCategoryToFrontend(row: SheetCategoryRow, existing?: Category, index = 0): Category {
  const id = String(row.id || existing?.id || '').trim();
  const name = String(row.name ?? existing?.nameAr ?? '').trim();
  const description = String(row.description ?? existing?.descriptionAr ?? '').trim();
  const imageUrl = String(row.imageUrl ?? existing?.image ?? '').trim();

  return {
    id,
    slug: existing?.slug || id,
    nameAr: name,
    nameEn: existing?.nameEn || name,
    descriptionAr: description,
    descriptionEn: existing?.descriptionEn || '',
    subcategories: existing?.subcategories || [],
    iconName: existing?.iconName || 'Package',
    image: imageUrl || existing?.image || '',
    accentTone: existing?.accentTone || 'blue',
    targetAudience: existing?.targetAudience || 'shared',
    order: existing?.order ?? index + 1,
    active: parseBoolFlag(row.active, existing?.active ?? true),
  };
}

export function mapFrontendCategoryToSheetPayload(cat: Category) {
  return {
    id: cat.id.trim(),
    name: cat.nameAr.trim(),
    description: (cat.descriptionAr || '').trim(),
    imageUrl: (cat.image || '').trim(),
    active: Boolean(cat.active),
  };
}

export function mapSheetOfferToFrontend(row: SheetOfferRow, existing?: Offer): Offer {
  const id = String(row.id || existing?.id || '').trim();
  const titleAr = String(row.titleAr || row.title || existing?.titleAr || '').trim();
  const titleEn = String(row.titleEn || titleAr || existing?.titleEn || '').trim();
  const descAr = String(row.descriptionAr || row.description || existing?.descriptionAr || '').trim();
  const descEn = String(row.descriptionEn || existing?.descriptionEn || '').trim();
  const pct = Number(row.discountPercent);
  const prodRaw = String(row.productIds || '').trim();
  const productIds = prodRaw
    ? prodRaw.split(',').map((s) => s.trim()).filter(Boolean)
    : existing?.productIds || [];

  return {
    id,
    titleAr,
    titleEn,
    descriptionAr: descAr,
    descriptionEn: descEn,
    discountPercent: Number.isFinite(pct) ? pct : existing?.discountPercent || 0,
    startDate: String(row.startDate || existing?.startDate || ''),
    endDate: String(row.endDate || existing?.endDate || ''),
    categoryId: String(row.categoryId || existing?.categoryId || '').trim() || undefined,
    productIds,
    targetAudience: normalizeAudience(row.targetAudience ?? existing?.targetAudience),
    active: parseBoolFlag(row.active, existing?.active ?? true),
  };
}

export function mapFrontendOfferToSheetPayload(offer: Offer) {
  return {
    id: offer.id.trim(),
    title: offer.titleAr.trim(),
    titleAr: offer.titleAr.trim(),
    titleEn: (offer.titleEn || offer.titleAr).trim(),
    description: (offer.descriptionAr || '').trim(),
    descriptionAr: (offer.descriptionAr || '').trim(),
    descriptionEn: (offer.descriptionEn || '').trim(),
    discountPercent: Number(offer.discountPercent),
    startDate: (offer.startDate || '').trim(),
    endDate: (offer.endDate || '').trim(),
    categoryId: (offer.categoryId || '').trim(),
    productIds: offer.productIds || [],
    targetAudience: offer.targetAudience || 'shared',
    active: Boolean(offer.active),
  };
}

const STRING_SETTING_KEYS: (keyof PharmacySettings)[] = [
  'nameAr',
  'nameEn',
  'logoUrl',
  'phone',
  'whatsapp',
  'address',
  'city',
  'openingHours',
  'currencyAr',
  'currencyEn',
  'deliveryNoteAr',
  'freeDeliveryBeforeMsgAr',
  'freeDeliveryUnlockedMsgAr',
  'minOrderBeforeMsgAr',
  'minOrderUnlockedMsgAr',
  'menPromoTitleAr',
  'menPromoSubtitleAr',
  'womenPromoTitleAr',
  'womenPromoSubtitleAr',
];

const NUMBER_SETTING_KEYS: (keyof PharmacySettings)[] = [
  'deliveryFee',
  'freeDeliveryThreshold',
  'minOrderDiscountThreshold',
  'minOrderDiscountPercent',
  'logoSizePx',
  'carouselIntervalMs',
];

export function mergeSheetSettings(rows: SheetSettingRow[], base: PharmacySettings): PharmacySettings {
  const next: PharmacySettings = { ...base };
  const presentKeys = new Set(
    rows.map((r) => String(r.key || '').trim()).filter(Boolean),
  );
  for (const row of rows) {
    const key = String(row.key || '').trim();
    if (!key) continue;
    const val = row.value;

    // Support both canonical nameAr/nameEn/currencyAr and sheet aliases when canonical key is absent
    if (key === 'storeNameAr' && !presentKeys.has('nameAr') && typeof val === 'string') {
      next.nameAr = val;
      continue;
    }
    if (key === 'storeNameEn' && !presentKeys.has('nameEn') && typeof val === 'string') {
      next.nameEn = val;
      continue;
    }
    if (key === 'currency' && !presentKeys.has('currencyAr') && typeof val === 'string') {
      next.currencyAr = val;
      continue;
    }

    if ((STRING_SETTING_KEYS as string[]).includes(key)) {
      if (typeof val === 'string' || typeof val === 'number') {
        (next as unknown as Record<string, unknown>)[key] = String(val);
      }
      continue;
    }

    if ((NUMBER_SETTING_KEYS as string[]).includes(key)) {
      const n = Number(val);
      if (Number.isFinite(n)) {
        (next as unknown as Record<string, unknown>)[key] = n;
      }
      continue;
    }

    if (key === 'carouselAutoplay') {
      next.carouselAutoplay = parseBoolFlag(val, base.carouselAutoplay ?? true);
      continue;
    }

    if ((key === 'menTheme' || key === 'womenTheme') && typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        if (parsed && typeof parsed === 'object') {
          next[key] = parsed;
        }
      } catch {
        // Ignore malformed theme JSON
      }
    }
  }
  return next;
}

export function buildSettingsPatchForRemote(settings: PharmacySettings): Record<string, unknown> {
  return {
    nameAr: settings.nameAr,
    nameEn: settings.nameEn,
    logoUrl: settings.logoUrl || '',
    phone: settings.phone,
    whatsapp: settings.whatsapp,
    address: settings.address,
    city: settings.city,
    openingHours: settings.openingHours,
    currencyAr: settings.currencyAr,
    currencyEn: settings.currencyEn,
    deliveryFee: Number(settings.deliveryFee) || 0,
    freeDeliveryThreshold: Number(settings.freeDeliveryThreshold) || 0,
    minOrderDiscountThreshold: Number(settings.minOrderDiscountThreshold) || 0,
    minOrderDiscountPercent: Number(settings.minOrderDiscountPercent) || 0,
    deliveryNoteAr: settings.deliveryNoteAr,
    freeDeliveryBeforeMsgAr: settings.freeDeliveryBeforeMsgAr,
    freeDeliveryUnlockedMsgAr: settings.freeDeliveryUnlockedMsgAr,
    minOrderBeforeMsgAr: settings.minOrderBeforeMsgAr,
    minOrderUnlockedMsgAr: settings.minOrderUnlockedMsgAr,
  };
}

const VALID_GALLERY_CATEGORIES = new Set<GalleryCategory>([
  'interior',
  'exterior',
  'services',
  'products',
  'promotions',
  'team',
  'other',
]);

/**
 * Parses the centralized `galleryItems` JSON row from Google Sheets `Settings`.
 * Returns `null` when the key is absent (so older backends fall back safely to Drive media + local state).
 * Returns `GalleryItem[]` (including empty `[]`) when the key exists, making Sheets authoritative across all devices.
 */
export function parseGalleryItemsSetting(rows: SheetSettingRow[]): GalleryItem[] | null {
  const entry = rows.find((r) => String(r.key || '').trim() === 'galleryItems');
  if (!entry) return null;

  let parsed: unknown = entry.value;
  if (typeof parsed === 'string') {
    const trimmed = parsed.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed)) return null;

  const out: GalleryItem[] = [];
  const seen = new Set<string>();
  parsed.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const obj = raw as Record<string, unknown>;
    const id = String(obj.id || '').trim();
    const imageUrl = String(obj.imageUrl || '').trim();
    const titleAr = String(obj.titleAr || '').trim();
    if (!id || seen.has(id) || !imageUrl || !titleAr) return;
    if (!isRemoteSafeImageUrl(imageUrl)) return;
    seen.add(id);

    const rawCat = String(obj.category || 'other').trim().toLowerCase() as GalleryCategory;
    const category: GalleryCategory = VALID_GALLERY_CATEGORIES.has(rawCat) ? rawCat : 'other';
    const orderNum = Number(obj.order);

    out.push({
      id,
      titleAr,
      titleEn: typeof obj.titleEn === 'string' ? obj.titleEn : '',
      descriptionAr: typeof obj.descriptionAr === 'string' ? obj.descriptionAr : '',
      descriptionEn: typeof obj.descriptionEn === 'string' ? obj.descriptionEn : '',
      imageUrl,
      category,
      order: Number.isFinite(orderNum) && orderNum >= 0 ? Math.floor(orderNum) : idx + 1,
      visible: parseBoolFlag(obj.visible, true),
      archived: parseBoolFlag(obj.archived, false),
      mediaId: typeof obj.mediaId === 'string' && obj.mediaId.trim() ? obj.mediaId.trim() : undefined,
      createdAt:
        typeof obj.createdAt === 'string' && obj.createdAt.trim()
          ? obj.createdAt.trim()
          : new Date().toISOString(),
    });
  });

  return out.sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function serializeGalleryItemsForRemote(items: GalleryItem[]): string {
  const normalized = [...items]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((item, idx) => {
      const clean: Record<string, unknown> = {
        id: item.id.trim(),
        titleAr: item.titleAr.trim(),
        titleEn: (item.titleEn || '').trim(),
        descriptionAr: (item.descriptionAr || '').trim(),
        descriptionEn: (item.descriptionEn || '').trim(),
        imageUrl: item.imageUrl.trim(),
        category: item.category,
        order: idx + 1,
        visible: Boolean(item.visible),
        archived: Boolean(item.archived),
        createdAt: item.createdAt || new Date().toISOString(),
      };
      if (item.mediaId?.trim()) {
        clean.mediaId = item.mediaId.trim();
      }
      return clean;
    });
  return JSON.stringify(normalized);
}

// --- Public Storefront API ---
export function fetchPublicCatalog(): Promise<ApiJsonResponse<PublicCatalogResponse>> {
  return apiRequest<PublicCatalogResponse>('/api/catalog', { method: 'GET' });
}

// --- Admin Auth API ---
export function fetchAdminSession(): Promise<AdminSessionResponse> {
  return apiRequest<AdminSessionResponse>('/api/admin/session', { method: 'GET' }) as Promise<AdminSessionResponse>;
}

export function loginAdminRequest(passcode: string): Promise<AdminSessionResponse> {
  return apiRequest<AdminSessionResponse>('/api/admin/login', {
    method: 'POST',
    body: { passcode },
  }) as Promise<AdminSessionResponse>;
}

export function logoutAdminRequest(): Promise<ApiJsonResponse> {
  return apiRequest('/api/admin/logout', { method: 'POST', body: {} });
}

// --- Admin CRUD API ---
export function listAdminProducts(): Promise<ApiJsonResponse<SheetProductRow[]>> {
  return apiRequest<SheetProductRow[]>('/api/admin/products', { method: 'GET' });
}

export function upsertAdminProduct(
  payload: ReturnType<typeof mapFrontendProductToSheetPayload>,
): Promise<ApiJsonResponse<SheetProductRow>> {
  return apiRequest<SheetProductRow>('/api/admin/products', {
    method: 'POST',
    body: payload,
  });
}

export function setAdminProductActive(id: string, active: boolean): Promise<ApiJsonResponse<{ id: string; active: boolean }>> {
  return apiRequest(`/api/admin/products/${encodeURIComponent(id)}/active`, {
    method: 'PATCH',
    body: { active },
  });
}

export function archiveAdminProduct(id: string): Promise<ApiJsonResponse<{ id: string; active: boolean }>> {
  return apiRequest(`/api/admin/products/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
    body: {},
  });
}

export function listAdminCategories(): Promise<ApiJsonResponse<SheetCategoryRow[]>> {
  return apiRequest<SheetCategoryRow[]>('/api/admin/categories', { method: 'GET' });
}

export function upsertAdminCategory(
  payload: ReturnType<typeof mapFrontendCategoryToSheetPayload>,
): Promise<ApiJsonResponse<SheetCategoryRow>> {
  return apiRequest<SheetCategoryRow>('/api/admin/categories', {
    method: 'POST',
    body: payload,
  });
}

export function setAdminCategoryActive(id: string, active: boolean): Promise<ApiJsonResponse<{ id: string; active: boolean }>> {
  return apiRequest(`/api/admin/categories/${encodeURIComponent(id)}/active`, {
    method: 'PATCH',
    body: { active },
  });
}

export function archiveAdminCategory(id: string): Promise<ApiJsonResponse<{ id: string; active: boolean }>> {
  return apiRequest(`/api/admin/categories/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
    body: {},
  });
}

export function listAdminOffers(): Promise<ApiJsonResponse<SheetOfferRow[]>> {
  return apiRequest<SheetOfferRow[]>('/api/admin/offers', { method: 'GET' });
}

export function upsertAdminOffer(
  payload: ReturnType<typeof mapFrontendOfferToSheetPayload>,
): Promise<ApiJsonResponse<SheetOfferRow>> {
  return apiRequest<SheetOfferRow>('/api/admin/offers', {
    method: 'POST',
    body: payload,
  });
}

export function setAdminOfferActive(id: string, active: boolean): Promise<ApiJsonResponse<{ id: string; active: boolean }>> {
  return apiRequest(`/api/admin/offers/${encodeURIComponent(id)}/active`, {
    method: 'PATCH',
    body: { active },
  });
}

export function archiveAdminOffer(id: string): Promise<ApiJsonResponse<{ id: string; active: boolean }>> {
  return apiRequest(`/api/admin/offers/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
    body: {},
  });
}

export function listAdminSettings(): Promise<ApiJsonResponse<SheetSettingRow[]>> {
  return apiRequest<SheetSettingRow[]>('/api/admin/settings', { method: 'GET' });
}

export function saveAdminSettings(settingsPatch: Record<string, unknown>): Promise<ApiJsonResponse> {
  return apiRequest('/api/admin/settings', {
    method: 'PUT',
    body: { settings: settingsPatch },
  });
}

export function adjustAdminStock(
  productId: string,
  delta: number,
): Promise<ApiJsonResponse<{ productId: string; previousStock: number; delta: number; stock: number }>> {
  return apiRequest('/api/admin/inventory/adjust', {
    method: 'POST',
    body: { productId, delta },
  });
}

// --- Public Order Creation API (Phase 1) ---
export interface PublicOrderRequestPayload {
  idempotencyKey: string;
  customerName: string;
  phone: string;
  deliveryMethod: 'delivery' | 'pickup';
  address: string;
  notes?: string;
  items: Array<{ productId: string; quantity: number }>;
}

export interface PublicOrderItemResponse {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  subtotal: number;
}

export interface PublicOrderResponseData {
  id: string;
  status: string;
  subtotal?: number;
  discountTotal?: number;
  deliveryFee?: number;
  total: number;
  appliedPromotions?: Array<{ id: string; nameAr: string; savings: number; type: string }>;
  itemCount: number;
  items?: PublicOrderItemResponse[];
  createdAt: string;
  deduplicated?: boolean;
}

export function submitPublicOrder(
  payload: PublicOrderRequestPayload,
): Promise<ApiJsonResponse<PublicOrderResponseData>> {
  return apiRequest<PublicOrderResponseData>('/api/orders', {
    method: 'POST',
    body: payload,
  });
}
