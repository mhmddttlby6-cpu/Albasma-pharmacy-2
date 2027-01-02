import { apiRequest, ApiJsonResponse } from './apiClient';
import type { PublicMediaAsset } from './mediaApi';
import {
  AdminCustomerFullProfile,
  Brand,
  Category,
  CategoryMetaMap,
  GalleryCategory,
  GalleryItem,
  GiftPointApprovalStatus,
  GiftPointRecord,
  GiftRewardItem,
  LoyaltyConfig,
  Offer,
  OfferMetaMap,
  Order,
  OrderStatus,
  PharmacySettings,
  Product,
  ProductAudienceFilter,
  ProductMetaMap,
  PromoAspectRatio,
  PromoCarouselItem,
  PromoCarouselItemType,
  PromoCarouselTargetType,
  PromoStripItem,
  PromoStripSettings,
  PromoTextPosition,
  StorefrontConfig,
  StorefrontFontFamily,
  StorefrontSectionKey,
  StorefrontShadowLevel,
  TargetAudience,
  TopNavIconName,
  TopNavItemConfig,
  TopNavTargetRoute,
  TopNavTone,
  VisualStorefrontPayload,
  VisualStorefrontVersion,
} from '../types/pharmacy';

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
  subcategories?: import('../types/pharmacy').SubcategoryRecord[];
  brands?: SheetBrandRow[];
  productRelations?: import('../types/pharmacy').ProductRelation[];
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

/**
 * Prefers a verified remote Google Drive media URL when a product's primary image
 * is empty or still points at a local `/src/assets/images/` preset placeholder.
 */
export function resolveProductPrimaryImage(currentImage: string | undefined, mediaUrls: string[]): string {
  const trimmed = (currentImage || '').trim();
  const firstMedia = mediaUrls.map((u) => (u || '').trim()).find(Boolean) || '';
  if (!trimmed) return firstMedia;
  if (trimmed.startsWith('/src/assets/images/') && firstMedia) {
    return firstMedia;
  }
  return trimmed;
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

const VALID_TOP_NAV_TARGETS = new Set<TopNavTargetRoute>([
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

const VALID_TOP_NAV_ICONS = new Set<TopNavIconName>([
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

const VALID_TOP_NAV_TONES = new Set<TopNavTone>([
  'blue',
  'mint',
  'teal',
  'slate',
  'amber',
]);

/**
 * Keeps existing state intact when a remote setting key is absent or malformed (`null`),
 * ensuring empty local defaults or partial responses never overwrite valid remote data.
 */
export function resolveSyncedSettingUpdate<T>(remoteValue: T | null, currentValue: T): T {
  return remoteValue !== null ? remoteValue : currentValue;
}

/**
 * Parses centralized `topNavItems` JSON from Google Sheets `Settings`.
 * Returns `null` if the key is absent or malformed (so local/current state is preserved safely).
 */
export function parseTopNavItemsSetting(rows: SheetSettingRow[]): TopNavItemConfig[] | null {
  const entry = rows.find((r) => String(r.key || '').trim() === 'topNavItems');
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

  const out: TopNavItemConfig[] = [];
  const seen = new Set<string>();
  parsed.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const obj = raw as Record<string, unknown>;
    const id = String(obj.id || '').trim();
    const labelAr = String(obj.labelAr || '').trim();
    const labelEn = String(obj.labelEn || '').trim();
    if (!id || seen.has(id) || (!labelAr && !labelEn)) return;

    const rawTarget = String(obj.target || '').trim().toLowerCase() as TopNavTargetRoute;
    const rawIcon = String(obj.iconName || '').trim().toLowerCase() as TopNavIconName;
    const rawTone = String(obj.tone || '').trim().toLowerCase() as TopNavTone;
    if (!VALID_TOP_NAV_TARGETS.has(rawTarget)) return;
    if (!VALID_TOP_NAV_ICONS.has(rawIcon)) return;
    if (!VALID_TOP_NAV_TONES.has(rawTone)) return;

    seen.add(id);
    const orderNum = Number(obj.order);
    out.push({
      id,
      labelAr: labelAr || labelEn,
      labelEn: labelEn || labelAr,
      target: rawTarget,
      iconName: rawIcon,
      tone: rawTone,
      visible: parseBoolFlag(obj.visible, true),
      order: Number.isFinite(orderNum) && orderNum >= 0 ? Math.floor(orderNum) : idx + 1,
    });
  });

  return out.sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function serializeTopNavItemsForRemote(items: TopNavItemConfig[]): string {
  const normalized = [...items]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((item, idx) => ({
      id: item.id.trim(),
      labelAr: (item.labelAr || item.labelEn).trim(),
      labelEn: (item.labelEn || item.labelAr).trim(),
      target: item.target,
      iconName: item.iconName,
      tone: item.tone,
      visible: Boolean(item.visible),
      order: idx + 1,
    }));
  return JSON.stringify(normalized);
}

/**
 * Parses centralized `brands` JSON from Google Sheets `Settings`.
 * Rejects Base64 data URLs and unsafe non-HTTPS image URLs.
 * Returns `null` if the key is absent or malformed (preserving current state safely).
 */
export function parseBrandsSetting(rows: SheetSettingRow[]): Brand[] | null {
  const entry = rows.find((r) => String(r.key || '').trim() === 'brands');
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

  const out: Brand[] = [];
  const seen = new Set<string>();
  parsed.forEach((raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const obj = raw as Record<string, unknown>;
    const id = String(obj.id || '').trim();
    const name = String(obj.name || '').trim();
    const nameAr = String(obj.nameAr || '').trim();
    if (!id || seen.has(id) || (!name && !nameAr)) return;

    const rawLogo = typeof obj.logo === 'string' ? obj.logo.trim() : '';
    const logo = rawLogo && isRemoteSafeImageUrl(rawLogo) ? rawLogo : '';

    seen.add(id);
    out.push({
      id,
      name: name || nameAr,
      nameAr: nameAr || name,
      logo,
      descriptionAr: typeof obj.descriptionAr === 'string' ? obj.descriptionAr.trim() : '',
      descriptionEn: typeof obj.descriptionEn === 'string' ? obj.descriptionEn.trim() : '',
      featured: parseBoolFlag(obj.featured, false),
      active: parseBoolFlag(obj.active, true),
    });
  });

  return out;
}

export function serializeBrandsForRemote(items: Brand[]): string {
  const normalized = items.map((brand) => ({
    id: brand.id.trim(),
    name: (brand.name || brand.nameAr).trim(),
    nameAr: (brand.nameAr || brand.name).trim(),
    logo: brand.logo ? brand.logo.trim() : '',
    descriptionAr: (brand.descriptionAr || '').trim(),
    descriptionEn: (brand.descriptionEn || '').trim(),
    featured: Boolean(brand.featured),
    active: Boolean(brand.active),
  }));
  return JSON.stringify(normalized);
}

/**
 * Backfills missing `brand.logo` URLs from legacy Google Drive assets stored as
 * `entityType: 'banner'` with `entityId: 'brand-img-<brandId>'`.
 * Never overwrites an existing brand.logo URL.
 */
export function mergeBrandMediaBackfill(brands: Brand[], activeMedia: PublicMediaAsset[]): Brand[] {
  const remoteBrandMedia = activeMedia
    .filter((m) => m.entityType === 'banner' && String(m.entityId || '').startsWith('brand-img-') && m.imageUrl)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  if (remoteBrandMedia.length === 0) return brands;

  const latestBrandImageById = new Map<string, string>();
  for (const asset of remoteBrandMedia) {
    const brandId = String(asset.entityId).slice('brand-img-'.length);
    if (brandId) {
      latestBrandImageById.set(brandId, asset.imageUrl);
    }
  }
  return brands.map((brand) => {
    if (brand.logo) return brand;
    const url = latestBrandImageById.get(brand.id);
    return url ? {...brand, logo: url} : brand;
  });
}

const VALID_PROMO_ITEM_TYPES = new Set<PromoCarouselItemType>([
  'offer',
  'discount',
  'bundle',
  'event',
  'seasonal',
  'custom',
]);
const VALID_PROMO_TARGET_TYPES = new Set<PromoCarouselTargetType>([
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
const VALID_PROMO_TEXT_POSITIONS = new Set<PromoTextPosition>(['bottom', 'center', 'top']);
const VALID_PROMO_ASPECT_RATIOS = new Set<PromoAspectRatio>([
  '16/9',
  '16/7',
  '21/9',
  '4/3',
  '3/2',
  '1/1',
]);
const VALID_STOREFRONT_SECTIONS = new Set<StorefrontSectionKey>([
  'promo_carousel',
  'quick_contact',
  'categories',
  'featured_products',
  'discounted_products',
  'new_arrivals',
  'brands',
  'trust_strip',
]);
const VALID_STOREFRONT_FONTS = new Set<StorefrontFontFamily>([
  'Tajawal',
  'Cairo',
  'IBM Plex Sans Arabic',
  'system',
]);
const VALID_STOREFRONT_SHADOWS = new Set<StorefrontShadowLevel>(['none', 'sm', 'md']);
const SAFE_HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function parseJsonRowObject(rows: SheetSettingRow[], key: string): unknown | undefined {
  const entry = rows.find((r) => String(r.key || '').trim() === key);
  if (!entry) return undefined;
  let parsed: unknown = entry.value;
  if (typeof parsed === 'string') {
    const trimmed = parsed.trim();
    if (!trimmed) return null;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return undefined;
    }
  }
  return parsed;
}

export function parsePromoCarouselItemsSetting(rows: SheetSettingRow[]): PromoCarouselItem[] | null {
  const parsed = parseJsonRowObject(rows, 'promoCarouselItems');
  if (parsed === undefined) return null;
  if (parsed === null) return [];
  if (!Array.isArray(parsed)) return null;

  const out: PromoCarouselItem[] = [];
  const seen = new Set<string>();
  parsed.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const obj = raw as Record<string, unknown>;
    const id = String(obj.id || '').trim();
    if (!id || seen.has(id)) return;
    const rawImage = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';
    const imageUrl = rawImage && isRemoteSafeImageUrl(rawImage) ? rawImage : '';
    const type = String(obj.type || 'custom').trim().toLowerCase() as PromoCarouselItemType;
    const targetType = String(obj.targetType || 'offers').trim().toLowerCase() as PromoCarouselTargetType;
    const textPosition = String(obj.textPosition || 'bottom').trim().toLowerCase() as PromoTextPosition;
    const aspectRatio = String(obj.aspectRatio || '16/9').trim() as PromoAspectRatio;
    const overlayColor = typeof obj.overlayColor === 'string' && SAFE_HEX_RE.test(obj.overlayColor.trim())
      ? obj.overlayColor.trim()
      : '#0F2433';
    const textColor = typeof obj.textColor === 'string' && SAFE_HEX_RE.test(obj.textColor.trim())
      ? obj.textColor.trim()
      : '#FFFFFF';

    seen.add(id);
    out.push({
      id,
      type: VALID_PROMO_ITEM_TYPES.has(type) ? type : 'custom',
      titleAr: String(obj.titleAr || '').trim(),
      titleEn: String(obj.titleEn || '').trim(),
      subtitleAr: String(obj.subtitleAr || '').trim(),
      subtitleEn: String(obj.subtitleEn || '').trim(),
      ctaLabelAr: String(obj.ctaLabelAr || '').trim(),
      ctaLabelEn: String(obj.ctaLabelEn || '').trim(),
      imageUrl,
      targetType: VALID_PROMO_TARGET_TYPES.has(targetType) ? targetType : 'offers',
      targetValue: String(obj.targetValue || '').trim(),
      textPosition: VALID_PROMO_TEXT_POSITIONS.has(textPosition) ? textPosition : 'bottom',
      overlayColor,
      overlayOpacity: Math.max(0, Math.min(100, Math.round(Number(obj.overlayOpacity ?? 58) || 0))),
      textColor,
      titleSizePx: Math.max(12, Math.min(36, Math.round(Number(obj.titleSizePx ?? 18) || 18))),
      subtitleSizePx: Math.max(10, Math.min(24, Math.round(Number(obj.subtitleSizePx ?? 12) || 12))),
      cardWidthPx: Math.max(180, Math.min(960, Math.round(Number(obj.cardWidthPx ?? 320) || 320))),
      cardHeightPx: Math.max(100, Math.min(520, Math.round(Number(obj.cardHeightPx ?? 190) || 190))),
      aspectRatio: VALID_PROMO_ASPECT_RATIOS.has(aspectRatio) ? aspectRatio : '16/9',
      borderRadiusPx: Math.max(0, Math.min(40, Math.round(Number(obj.borderRadiusPx ?? 16) || 16))),
      visible: parseBoolFlag(obj.visible, true),
      order: Number.isFinite(Number(obj.order)) ? Math.floor(Number(obj.order)) : idx + 1,
    });
  });

  return out.sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function serializePromoCarouselItemsForRemote(items: PromoCarouselItem[]): string {
  const normalized = [...items]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((item, idx) => ({
      ...item,
      id: item.id.trim(),
      imageUrl: item.imageUrl ? item.imageUrl.trim() : '',
      order: idx + 1,
    }));
  return JSON.stringify(normalized);
}

export function parseStorefrontConfigSetting(rows: SheetSettingRow[]): Partial<StorefrontConfig> | null {
  const parsed = parseJsonRowObject(rows, 'storefrontConfig');
  if (parsed === undefined || parsed === null) return null;
  if (typeof parsed !== 'object' || Array.isArray(parsed)) return null;

  const obj = parsed as Record<string, unknown>;
  const out: Partial<StorefrontConfig> = {};

  if (Array.isArray(obj.sectionOrder)) {
    const order: StorefrontSectionKey[] = [];
    for (const raw of obj.sectionOrder) {
      const k = String(raw || '').trim() as StorefrontSectionKey;
      if (VALID_STOREFRONT_SECTIONS.has(k) && !order.includes(k)) order.push(k);
    }
    for (const k of VALID_STOREFRONT_SECTIONS) {
      if (!order.includes(k)) order.push(k);
    }
    out.sectionOrder = order;
  }

  if (obj.sectionVisibility && typeof obj.sectionVisibility === 'object' && !Array.isArray(obj.sectionVisibility)) {
    const rawVis = obj.sectionVisibility as Record<string, unknown>;
    const vis: Partial<Record<StorefrontSectionKey, boolean>> = {};
    for (const k of VALID_STOREFRONT_SECTIONS) {
      if (rawVis[k] !== undefined) vis[k] = parseBoolFlag(rawVis[k], true);
    }
    out.sectionVisibility = vis as Record<StorefrontSectionKey, boolean>;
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
  if (obj.carouselAutoplay !== undefined) out.carouselAutoplay = parseBoolFlag(obj.carouselAutoplay, true);
  if (obj.showTopStrip !== undefined) out.showTopStrip = parseBoolFlag(obj.showTopStrip, true);

  const numKeys: Array<keyof StorefrontConfig> = [
    'carouselIntervalMs',
    'sectionPaddingYPx',
    'sectionGapPx',
    'logoSizePx',
    'headerHeightPx',
    'categoryIconSizePx',
    'categoryCardWidthPx',
    'productCardWidthPx',
    'productImageHeightPx',
    'promoHeightPx',
    'buttonHeightPx',
    'borderRadiusPx',
    'headingSizePx',
    'bodySizePx',
  ];
  for (const key of numKeys) {
    const val = Number(obj[key]);
    if (obj[key] !== undefined && Number.isFinite(val)) {
      (out as Record<string, unknown>)[key] = Math.round(val);
    }
  }

  const colorKeys: Array<keyof StorefrontConfig> = [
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
    const raw = obj[key];
    if (typeof raw === 'string' && SAFE_HEX_RE.test(raw.trim())) {
      (out as Record<string, unknown>)[key] = raw.trim();
    }
  }

  if (typeof obj.fontFamily === 'string' && VALID_STOREFRONT_FONTS.has(obj.fontFamily as StorefrontFontFamily)) {
    out.fontFamily = obj.fontFamily as StorefrontFontFamily;
  }
  if (typeof obj.shadowLevel === 'string' && VALID_STOREFRONT_SHADOWS.has(obj.shadowLevel as StorefrontShadowLevel)) {
    out.shadowLevel = obj.shadowLevel as StorefrontShadowLevel;
  }

  const textKeys: Array<keyof StorefrontConfig> = [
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
    if (typeof obj[key] === 'string') {
      (out as Record<string, unknown>)[key] = (obj[key] as string).trim();
    }
  }

  if (Array.isArray(obj.featuredProductIds)) {
    out.featuredProductIds = obj.featuredProductIds
      .map((id) => String(id || '').trim())
      .filter(Boolean);
  }

  return out;
}

export function serializeStorefrontConfigForRemote(cfg: StorefrontConfig): string {
  return JSON.stringify(cfg);
}

export function parseGiftPointsConfigSetting(rows: SheetSettingRow[]): Partial<LoyaltyConfig> | null {
  const parsed = parseJsonRowObject(rows, 'giftPointsConfig');
  if (parsed === undefined || parsed === null) return null;
  if (typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  const out: Partial<LoyaltyConfig> = {};

  if (obj.enabled !== undefined) out.enabled = parseBoolFlag(obj.enabled, true);
  if (obj.expiryEnabled !== undefined) out.expiryEnabled = parseBoolFlag(obj.expiryEnabled, false);
  const numFields: Array<keyof LoyaltyConfig> = [
    'pointsPerAmount',
    'amountUnitLyd',
    'redeemPointsUnit',
    'redeemValueLyd',
    'minRedeemPoints',
    'silverThresholdPts',
    'goldThresholdPts',
    'repeatOrderDiscountPercent',
    'repeatOrderMinCount',
    'birthdayBonusPoints',
    'pointsExpiryDays',
  ];
  for (const key of numFields) {
    const num = Number(obj[key]);
    if (obj[key] !== undefined && Number.isFinite(num)) {
      (out as Record<string, unknown>)[key] = num;
    }
  }
  if (typeof obj.seasonalMessageAr === 'string') {
    out.seasonalMessageAr = obj.seasonalMessageAr.trim();
  }
  if (Array.isArray(obj.rewards)) {
    const rewards: GiftRewardItem[] = [];
    const seen = new Set<string>();
    for (const raw of obj.rewards) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const r = raw as Record<string, unknown>;
      const id = String(r.id || '').trim();
      const titleAr = String(r.titleAr || '').trim();
      const titleEn = String(r.titleEn || '').trim();
      if (!id || seen.has(id) || (!titleAr && !titleEn)) continue;
      seen.add(id);
      rewards.push({
        id,
        titleAr: titleAr || titleEn,
        titleEn: titleEn || titleAr,
        descriptionAr: String(r.descriptionAr || '').trim(),
        descriptionEn: String(r.descriptionEn || '').trim(),
        pointsCost: Math.max(1, Math.round(Number(r.pointsCost || 100))),
        active: parseBoolFlag(r.active, true),
      });
    }
    out.rewards = rewards;
  }
  return out;
}

export function serializeGiftPointsConfigForRemote(cfg: LoyaltyConfig): string {
  return JSON.stringify({
    enabled: Boolean(cfg.enabled),
    pointsPerAmount: Math.max(0, Math.round(Number(cfg.pointsPerAmount) || 0)),
    amountUnitLyd: Math.max(1, Math.round(Number(cfg.amountUnitLyd) || 1)),
    redeemPointsUnit: Math.max(1, Math.round(Number(cfg.redeemPointsUnit) || 1)),
    redeemValueLyd: Math.max(0, Number(cfg.redeemValueLyd) || 0),
    minRedeemPoints: Math.max(1, Math.round(Number(cfg.minRedeemPoints) || 1)),
    silverThresholdPts: Math.max(1, Math.round(Number(cfg.silverThresholdPts) || 1)),
    goldThresholdPts: Math.max(2, Math.round(Number(cfg.goldThresholdPts) || 2)),
    repeatOrderDiscountPercent: Math.max(0, Math.min(100, Number(cfg.repeatOrderDiscountPercent) || 0)),
    repeatOrderMinCount: Math.max(1, Math.round(Number(cfg.repeatOrderMinCount) || 1)),
    birthdayBonusPoints: Math.max(0, Math.round(Number(cfg.birthdayBonusPoints) || 0)),
    seasonalMessageAr: (cfg.seasonalMessageAr || '').trim(),
    expiryEnabled: Boolean(cfg.expiryEnabled),
    pointsExpiryDays: Math.max(0, Math.round(Number(cfg.pointsExpiryDays) || 0)),
    rewards: Array.isArray(cfg.rewards) ? cfg.rewards : [],
  });
}

export function parseCategoryMetaSetting(rows: SheetSettingRow[]): CategoryMetaMap | null {
  const parsed = parseJsonRowObject(rows, 'categoryMeta');
  if (parsed === undefined) return null;
  if (parsed === null) return {};
  if (typeof parsed !== 'object' || Array.isArray(parsed)) return null;

  const obj = parsed as Record<string, unknown>;
  const out: CategoryMetaMap = {};
  for (const [catId, rawEntry] of Object.entries(obj)) {
    const cleanCatId = catId.trim();
    if (!cleanCatId || !rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) continue;
    const entry = rawEntry as Record<string, unknown>;
    const rawCatImg = typeof entry.image === 'string' ? entry.image.trim() : '';
    const cleanSubs: Record<string, {nameAr?: string; nameEn?: string; image?: string; active?: boolean}> = {};
    if (entry.subcategories && typeof entry.subcategories === 'object' && !Array.isArray(entry.subcategories)) {
      for (const [subId, rawSub] of Object.entries(entry.subcategories as Record<string, unknown>)) {
        const cleanSubId = subId.trim();
        if (!cleanSubId || !rawSub || typeof rawSub !== 'object' || Array.isArray(rawSub)) continue;
        const sub = rawSub as Record<string, unknown>;
        const rawSubImg = typeof sub.image === 'string' ? sub.image.trim() : '';
        cleanSubs[cleanSubId] = {
          ...(typeof sub.nameAr === 'string' ? {nameAr: sub.nameAr.trim()} : {}),
          ...(typeof sub.nameEn === 'string' ? {nameEn: sub.nameEn.trim()} : {}),
          ...(rawSubImg && isRemoteSafeImageUrl(rawSubImg) ? {image: rawSubImg} : {}),
          ...(sub.active !== undefined ? {active: parseBoolFlag(sub.active, true)} : {}),
        };
      }
    }
    out[cleanCatId] = {
      ...(rawCatImg && isRemoteSafeImageUrl(rawCatImg) ? {image: rawCatImg} : {}),
      ...(typeof entry.descriptionAr === 'string' ? {descriptionAr: entry.descriptionAr.trim()} : {}),
      ...(typeof entry.descriptionEn === 'string' ? {descriptionEn: entry.descriptionEn.trim()} : {}),
      ...(Object.keys(cleanSubs).length > 0 ? {subcategories: cleanSubs} : {}),
    };
  }
  return out;
}

export function serializeCategoryMetaForRemote(map: CategoryMetaMap): string {
  const clean: CategoryMetaMap = {};
  for (const [catId, entry] of Object.entries(map)) {
    const cleanCatId = catId.trim();
    if (!cleanCatId || !entry) continue;
    const cleanSubs: Record<string, {nameAr?: string; nameEn?: string; image?: string; active?: boolean}> = {};
    if (entry.subcategories) {
      for (const [subId, sub] of Object.entries(entry.subcategories)) {
        const cleanSubId = subId.trim();
        if (!cleanSubId || !sub) continue;
        const safeSubImg = sub.image && isRemoteSafeImageUrl(sub.image.trim()) ? sub.image.trim() : undefined;
        cleanSubs[cleanSubId] = {
          ...(sub.nameAr !== undefined ? {nameAr: sub.nameAr.trim()} : {}),
          ...(sub.nameEn !== undefined ? {nameEn: sub.nameEn.trim()} : {}),
          ...(safeSubImg ? {image: safeSubImg} : {}),
          ...(sub.active !== undefined ? {active: Boolean(sub.active)} : {}),
        };
      }
    }
    const safeCatImg = entry.image && isRemoteSafeImageUrl(entry.image.trim()) ? entry.image.trim() : undefined;
    clean[cleanCatId] = {
      ...(safeCatImg ? {image: safeCatImg} : {}),
      ...(entry.descriptionAr !== undefined ? {descriptionAr: entry.descriptionAr.trim()} : {}),
      ...(entry.descriptionEn !== undefined ? {descriptionEn: entry.descriptionEn.trim()} : {}),
      ...(Object.keys(cleanSubs).length > 0 ? {subcategories: cleanSubs} : {}),
    };
  }
  return JSON.stringify(clean);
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

// ─── Parsers & Serializers for New Synchronized Storefront Settings ───

const VALID_AUDIENCES = new Set<ProductAudienceFilter>(['men', 'women', 'children', 'seniors', 'babies_diapers']);

export function parseProductMetaSetting(rows: SheetSettingRow[]): ProductMetaMap | null {
  const parsed = parseJsonRowObject(rows, 'productMeta');
  if (parsed === undefined) return null;
  if (parsed === null) return {};
  if (typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const out: ProductMetaMap = {};
  const strField = (v: unknown, max = 2000): string | undefined => {
    if (typeof v !== 'string') return undefined;
    const t = v.trim();
    return t ? t.slice(0, max) : undefined;
  };
  const strArrayField = (v: unknown, maxItems = 60, maxLen = 120): string[] | undefined => {
    if (!Array.isArray(v)) return undefined;
    const items = Array.from(
      new Set(
        v
          .map((item) => (typeof item === 'string' ? item.trim().slice(0, maxLen) : ''))
          .filter(Boolean),
      ),
    ).slice(0, maxItems);
    return items.length > 0 ? items : undefined;
  };
  const numField = (v: unknown): number | undefined => {
    if (v === undefined || v === null || v === '') return undefined;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };

  for (const [id, raw] of Object.entries(parsed as Record<string, unknown>)) {
    const cleanId = id.trim();
    if (!cleanId || !raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const obj = raw as Record<string, unknown>;
    const audiences = Array.isArray(obj.audiences)
      ? obj.audiences
          .map((a) => String(a || '').trim().toLowerCase() as ProductAudienceFilter)
          .filter((a) => VALID_AUDIENCES.has(a))
      : undefined;
    const ptsNum = Number(obj.giftPointsValue);
    const deliveryVal =
      obj.deliveryAvailable !== undefined
        ? parseBoolFlag(obj.deliveryAvailable, false)
        : obj.deliveryEligible !== undefined
        ? parseBoolFlag(obj.deliveryEligible, false)
        : undefined;
    const extraImages = Array.isArray(obj.extraImages)
      ? obj.extraImages
          .map((u) => (typeof u === 'string' ? u.trim() : ''))
          .filter((u) => u && isRemoteSafeImageUrl(u))
          .slice(0, 20)
      : undefined;
    const rawVideo = typeof obj.videoUrl === 'string' ? obj.videoUrl.trim() : '';
    const videoUrl = rawVideo && /^https:\/\//i.test(rawVideo) ? rawVideo.slice(0, 500) : undefined;
    const previousPrice = numField(obj.previousPrice);
    const discountPrice = numField(obj.discountPrice);

    const entry: import('../types/pharmacy').ProductMetaEntry = {
      ...(audiences ? { audiences } : {}),
      ...(obj.priceVisible !== undefined ? { priceVisible: parseBoolFlag(obj.priceVisible, true) } : {}),
      ...(deliveryVal !== undefined ? { deliveryEligible: deliveryVal, deliveryAvailable: deliveryVal } : {}),
      ...(obj.giftPointsEnabled !== undefined ? { giftPointsEnabled: parseBoolFlag(obj.giftPointsEnabled, false) } : {}),
      ...(Number.isFinite(ptsNum) && ptsNum >= 0 ? { giftPointsValue: Math.round(ptsNum) } : {}),
      ...(strField(obj.shortDescriptionAr, 600) ? { shortDescriptionAr: strField(obj.shortDescriptionAr, 600) } : {}),
      ...(strField(obj.shortDescriptionEn, 600) ? { shortDescriptionEn: strField(obj.shortDescriptionEn, 600) } : {}),
      ...(strField(obj.detailedDescriptionAr, 4000) ? { detailedDescriptionAr: strField(obj.detailedDescriptionAr, 4000) } : {}),
      ...(strField(obj.detailedDescriptionEn, 4000) ? { detailedDescriptionEn: strField(obj.detailedDescriptionEn, 4000) } : {}),
      ...(strField(obj.subcategoryId, 120) ? { subcategoryId: strField(obj.subcategoryId, 120) } : {}),
      ...(strField(obj.brandId, 120) ? { brandId: strField(obj.brandId, 120) } : {}),
      ...(strField(obj.barcode, 80) ? { barcode: strField(obj.barcode, 80) } : {}),
      ...(strField(obj.sku, 80) ? { sku: strField(obj.sku, 80) } : {}),
      ...(strField(obj.manufacturer, 200) ? { manufacturer: strField(obj.manufacturer, 200) } : {}),
      ...(strField(obj.countryOfOrigin, 120) ? { countryOfOrigin: strField(obj.countryOfOrigin, 120) } : {}),
      ...(strField(obj.activeIngredient, 400) ? { activeIngredient: strField(obj.activeIngredient, 400) } : {}),
      ...(strField(obj.strength, 120) ? { strength: strField(obj.strength, 120) } : {}),
      ...(strField(obj.dosageForm, 120) ? { dosageForm: strField(obj.dosageForm, 120) } : {}),
      ...(strField(obj.packageSize, 120) ? { packageSize: strField(obj.packageSize, 120) } : {}),
      ...(obj.prescriptionRequired !== undefined
        ? { prescriptionRequired: parseBoolFlag(obj.prescriptionRequired, false) }
        : {}),
      ...(strField(obj.storageInstructions, 1000)
        ? { storageInstructions: strField(obj.storageInstructions, 1000) }
        : {}),
      ...(strField(obj.usageInstructions, 1500) ? { usageInstructions: strField(obj.usageInstructions, 1500) } : {}),
      ...(strField(obj.warnings, 1500) ? { warnings: strField(obj.warnings, 1500) } : {}),
      ...(strArrayField(obj.searchSynonyms, 60, 120)
        ? { searchSynonyms: strArrayField(obj.searchSynonyms, 60, 120) }
        : {}),
      ...(strArrayField(obj.tags, 40, 80) ? { tags: strArrayField(obj.tags, 40, 80) } : {}),
      ...(extraImages && extraImages.length > 0 ? { extraImages } : {}),
      ...(videoUrl ? { videoUrl } : {}),
      ...(previousPrice !== undefined ? { previousPrice } : {}),
      ...(discountPrice !== undefined ? { discountPrice } : {}),
      ...(strField(obj.discountStartDate, 40) ? { discountStartDate: strField(obj.discountStartDate, 40) } : {}),
      ...(strField(obj.discountEndDate, 40) ? { discountEndDate: strField(obj.discountEndDate, 40) } : {}),
      ...(obj.featured !== undefined ? { featured: parseBoolFlag(obj.featured, false) } : {}),
      ...(obj.isNewArrival !== undefined ? { isNewArrival: parseBoolFlag(obj.isNewArrival, false) } : {}),
    };
    out[cleanId] = entry;
  }
  return out;
}

export function serializeProductMetaForRemote(map: ProductMetaMap): string {
  return JSON.stringify(map);
}

export function parseOfferMetaSetting(rows: SheetSettingRow[]): OfferMetaMap | null {
  const parsed = parseJsonRowObject(rows, 'offerMeta');
  if (parsed === undefined) return null;
  if (parsed === null) return {};
  if (typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const out: OfferMetaMap = {};
  for (const [id, raw] of Object.entries(parsed as Record<string, unknown>)) {
    const cleanId = id.trim();
    if (!cleanId || !raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const obj = raw as Record<string, unknown>;
    const ptsNum = Number(obj.giftPointsValue);
    const img = typeof obj.image === 'string' && isRemoteSafeImageUrl(obj.image) ? obj.image.trim() : undefined;
    out[cleanId] = {
      ...(obj.giftPointsEnabled !== undefined ? { giftPointsEnabled: parseBoolFlag(obj.giftPointsEnabled, false) } : {}),
      ...(Number.isFinite(ptsNum) && ptsNum >= 0 ? { giftPointsValue: Math.round(ptsNum) } : {}),
      ...(img !== undefined ? { image: img } : {}),
    };
  }
  return out;
}

export function serializeOfferMetaForRemote(map: OfferMetaMap): string {
  return JSON.stringify(map);
}

export function parsePromoStripItemsSetting(rows: SheetSettingRow[]): PromoStripItem[] | null {
  const parsed = parseJsonRowObject(rows, 'promoStripItems');
  if (parsed === undefined) return null;
  if (parsed === null) return [];
  if (!Array.isArray(parsed)) return null;
  const out: PromoStripItem[] = [];
  const seen = new Set<string>();
  parsed.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const obj = raw as Record<string, unknown>;
    const id = String(obj.id || '').trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    const rawImg = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';
    const imageUrl = rawImg && isRemoteSafeImageUrl(rawImg) ? rawImg : '';
    out.push({
      id,
      kind: (String(obj.kind || 'image_text').trim().toLowerCase() as PromoStripItem['kind']),
      titleAr: String(obj.titleAr || '').trim(),
      subtitleAr: String(obj.subtitleAr || '').trim(),
      badgeAr: String(obj.badgeAr || '').trim(),
      imageUrl,
      bgColor: typeof obj.bgColor === 'string' && SAFE_HEX_RE.test(obj.bgColor.trim()) ? obj.bgColor.trim() : '#F0F9FF',
      textColor: typeof obj.textColor === 'string' && SAFE_HEX_RE.test(obj.textColor.trim()) ? obj.textColor.trim() : '#0F2433',
      accentColor: typeof obj.accentColor === 'string' && SAFE_HEX_RE.test(obj.accentColor.trim()) ? obj.accentColor.trim() : '#1D6F8A',
      destinationType: (String(obj.destinationType || 'route').trim().toLowerCase() as PromoStripItem['destinationType']),
      destinationValue: String(obj.destinationValue || '').trim(),
      chatPrefillMessage: String(obj.chatPrefillMessage || '').trim(),
      enabled: parseBoolFlag(obj.enabled, true),
      order: Number.isFinite(Number(obj.order)) ? Math.floor(Number(obj.order)) : idx + 1,
    });
  });
  return out.sort((a, b) => a.order - b.order);
}

export function serializePromoStripItemsForRemote(items: PromoStripItem[]): string {
  return JSON.stringify([...items].sort((a, b) => a.order - b.order).map((it, idx) => ({ ...it, order: idx + 1 })));
}

export const DEFAULT_PROMO_STRIP_SETTINGS: PromoStripSettings = {
  enabled: true,
  autoplay: true,
  intervalMs: 4200,
  heightPx: 68,
  cardWidthPx: 210,
  borderRadiusPx: 12,
  showArrows: true,
};

export function parsePromoStripSettingsSetting(rows: SheetSettingRow[]): PromoStripSettings | null {
  const parsed = parseJsonRowObject(rows, 'promoStripSettings');
  if (parsed === undefined || parsed === null) return null;
  if (typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  return {
    enabled: parseBoolFlag(obj.enabled, DEFAULT_PROMO_STRIP_SETTINGS.enabled),
    autoplay: parseBoolFlag(obj.autoplay, DEFAULT_PROMO_STRIP_SETTINGS.autoplay),
    intervalMs: Math.max(1500, Math.min(15000, Math.round(Number(obj.intervalMs ?? DEFAULT_PROMO_STRIP_SETTINGS.intervalMs)))),
    heightPx: Math.max(44, Math.min(180, Math.round(Number(obj.heightPx ?? DEFAULT_PROMO_STRIP_SETTINGS.heightPx)))),
    cardWidthPx: Math.max(120, Math.min(420, Math.round(Number(obj.cardWidthPx ?? DEFAULT_PROMO_STRIP_SETTINGS.cardWidthPx)))),
    borderRadiusPx: Math.max(0, Math.min(32, Math.round(Number(obj.borderRadiusPx ?? DEFAULT_PROMO_STRIP_SETTINGS.borderRadiusPx)))),
    showArrows: parseBoolFlag(obj.showArrows, DEFAULT_PROMO_STRIP_SETTINGS.showArrows),
  };
}

export function parseVisualStorefrontSetting(
  rows: SheetSettingRow[],
  key: 'storefrontPublished' | 'storefrontDraft',
): VisualStorefrontPayload | null {
  const parsed = parseJsonRowObject(rows, key);
  if (parsed === undefined || parsed === null) return null;
  if (typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  return {
    schemaVersion: 1,
    elements: (obj.elements && typeof obj.elements === 'object' && !Array.isArray(obj.elements)
      ? (obj.elements as VisualStorefrontPayload['elements'])
      : {}),
    sectionOrder: Array.isArray(obj.sectionOrder)
      ? obj.sectionOrder.map((k) => String(k || '').trim()).filter(Boolean)
      : [],
    duplicates: Array.isArray(obj.duplicates)
      ? (obj.duplicates as VisualStorefrontPayload['duplicates'])
      : [],
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
  };
}

export function parseStorefrontVersionsSetting(rows: SheetSettingRow[]): VisualStorefrontVersion[] | null {
  const parsed = parseJsonRowObject(rows, 'storefrontVersions');
  if (parsed === undefined) return null;
  if (parsed === null) return [];
  if (!Array.isArray(parsed)) return null;
  return parsed as VisualStorefrontVersion[];
}

// ─── Admin Orders, Customer Profile & Gift Points API ───

export async function listAdminOrdersEnriched(): Promise<ApiJsonResponse<Order[]>> {
  const res = await apiRequest<Order[] | { orders?: Order[] }>('/api/admin/orders', { method: 'GET' });
  const list = Array.isArray(res.data)
    ? res.data
    : res.data && Array.isArray(res.data.orders)
    ? res.data.orders
    : [];
  return { ...res, data: list };
}

export function updateAdminOrderStatus(
  orderId: string,
  status: OrderStatus,
): Promise<ApiJsonResponse<{ orderId: string; status: OrderStatus; updatedAt: string }>> {
  return apiRequest(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    body: { status },
  });
}

export function fetchAdminCustomerProfile(
  customerId: string,
): Promise<ApiJsonResponse<AdminCustomerFullProfile>> {
  return apiRequest<AdminCustomerFullProfile>(
    `/api/admin/customers/${encodeURIComponent(customerId)}/profile`,
    { method: 'GET' },
  );
}

export function listAdminGiftPoints(filter?: {
  customerId?: string;
  orderId?: string;
}): Promise<ApiJsonResponse<GiftPointRecord[]>> {
  const params = new URLSearchParams();
  if (filter?.customerId) params.set('customerId', filter.customerId);
  if (filter?.orderId) params.set('orderId', filter.orderId);
  const qs = params.toString();
  return apiRequest<GiftPointRecord[]>(`/api/admin/gift-points${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
}

export function decideAdminGiftPoints(input: {
  orderId: string;
  sourceType: 'product' | 'offer';
  sourceId: string;
  approvalStatus: GiftPointApprovalStatus;
  notes?: string;
}): Promise<ApiJsonResponse<{ record: GiftPointRecord; deduplicated?: boolean }>> {
  return apiRequest('/api/admin/gift-points/decide', {
    method: 'POST',
    body: input,
  });
}

// ─── Hierarchical Catalog API: Subcategories, Brands, Relations & Batches ───

export function listAdminSubcategories(): Promise<
  ApiJsonResponse<import('../types/pharmacy').SubcategoryRecord[]>
> {
  return apiRequest('/api/admin/subcategories', { method: 'GET' });
}

export function createAdminSubcategory(input: {
  id?: string;
  name: string;
  description?: string;
  categoryId: string;
  imageUrl?: string;
  sortOrder?: number;
  active?: boolean;
}): Promise<ApiJsonResponse<import('../types/pharmacy').SubcategoryRecord>> {
  return apiRequest('/api/admin/subcategories', { method: 'POST', body: input });
}

export function updateAdminSubcategory(
  id: string,
  patch: Partial<import('../types/pharmacy').SubcategoryRecord>,
): Promise<ApiJsonResponse<import('../types/pharmacy').SubcategoryRecord>> {
  return apiRequest(`/api/admin/subcategories/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: patch,
  });
}

export function archiveAdminSubcategory(id: string): Promise<ApiJsonResponse<{ id: string; active: boolean }>> {
  return apiRequest(`/api/admin/subcategories/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
  });
}

export function reorderAdminSubcategories(
  items: Array<{ id: string; sortOrder: number }>,
): Promise<ApiJsonResponse<{ updated: Array<{ id: string; sortOrder: number }> }>> {
  return apiRequest('/api/admin/subcategories/reorder', {
    method: 'POST',
    body: { items },
  });
}

export interface SheetBrandRow {
  id: string;
  name: string;
  description: string;
  logoUrl: string;
  coverImageUrl: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export function listAdminBrandsSheet(): Promise<ApiJsonResponse<SheetBrandRow[]>> {
  return apiRequest('/api/admin/brands', { method: 'GET' });
}

export function createAdminBrandSheet(input: {
  id?: string;
  name: string;
  description?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  sortOrder?: number;
  active?: boolean;
}): Promise<ApiJsonResponse<SheetBrandRow>> {
  return apiRequest('/api/admin/brands', { method: 'POST', body: input });
}

export function updateAdminBrandSheet(
  id: string,
  patch: Partial<SheetBrandRow>,
): Promise<ApiJsonResponse<SheetBrandRow>> {
  return apiRequest(`/api/admin/brands/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: patch,
  });
}

export function archiveAdminBrandSheet(id: string): Promise<ApiJsonResponse<{ id: string; active: boolean }>> {
  return apiRequest(`/api/admin/brands/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
  });
}

export function reorderAdminBrandsSheet(
  items: Array<{ id: string; sortOrder: number }>,
): Promise<ApiJsonResponse<{ updated: Array<{ id: string; sortOrder: number }> }>> {
  return apiRequest('/api/admin/brands/reorder', {
    method: 'POST',
    body: { items },
  });
}

export function listAdminProductRelations(
  productId?: string,
): Promise<ApiJsonResponse<import('../types/pharmacy').ProductRelation[]>> {
  const qs = productId ? `?productId=${encodeURIComponent(productId)}` : '';
  return apiRequest(`/api/admin/product-relations${qs}`, { method: 'GET' });
}

export function createAdminProductRelation(input: {
  productId: string;
  relatedProductId: string;
  relationType: import('../types/pharmacy').ProductRelationType;
  sortOrder?: number;
}): Promise<ApiJsonResponse<import('../types/pharmacy').ProductRelation>> {
  return apiRequest('/api/admin/product-relations', { method: 'POST', body: input });
}

export function deleteAdminProductRelation(
  id: string,
): Promise<ApiJsonResponse<import('../types/pharmacy').ProductRelation>> {
  return apiRequest(`/api/admin/product-relations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function reorderAdminProductRelations(
  items: Array<{ id: string; sortOrder: number }>,
): Promise<ApiJsonResponse<{ updated: Array<{ id: string; sortOrder: number }> }>> {
  return apiRequest('/api/admin/product-relations/reorder', {
    method: 'POST',
    body: { items },
  });
}

export function listAdminProductBatches(
  productId?: string,
): Promise<ApiJsonResponse<import('../types/pharmacy').ProductBatch[]>> {
  const qs = productId ? `?productId=${encodeURIComponent(productId)}` : '';
  return apiRequest(`/api/admin/product-batches${qs}`, { method: 'GET' });
}

export function createAdminProductBatch(input: {
  productId: string;
  batchNumber: string;
  quantity: number;
  expiryDate?: string;
  purchaseDate?: string;
  supplier?: string;
  costPrice?: number;
}): Promise<ApiJsonResponse<import('../types/pharmacy').ProductBatch>> {
  return apiRequest('/api/admin/product-batches', { method: 'POST', body: input });
}

export function updateAdminProductBatch(
  id: string,
  patch: Partial<import('../types/pharmacy').ProductBatch>,
): Promise<ApiJsonResponse<import('../types/pharmacy').ProductBatch>> {
  return apiRequest(`/api/admin/product-batches/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: patch,
  });
}

export function syncProductStockFromBatches(
  productId: string,
): Promise<ApiJsonResponse<{ productId: string; stock: number }>> {
  return apiRequest('/api/admin/product-batches/sync-stock', {
    method: 'POST',
    body: { productId },
  });
}


