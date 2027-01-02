import type {Brand, Product, ProductBatch} from '../types/pharmacy';

/**
 * Normalizes Arabic and Latin text for flexible search matching WITHOUT
 * mutating any displayed product names or stored records.
 */
export function normalizeSearchText(raw: string | undefined | null): string {
  if (!raw) return '';
  let s = String(raw).trim().toLowerCase();

  // Convert Arabic-Indic digits (٠-٩) and Extended Arabic-Indic digits (۰-۹) to ASCII 0-9
  s = s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  s = s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

  // Strip Arabic diacritics (tashkeel) and tatweel (kashida)
  s = s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u0640]/g, '');

  // Normalize common Arabic letter variants
  s = s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');

  // Collapse punctuation & whitespace
  s = s.replace(/[.,;:/\\|'"`~!?()\[\]{}_\-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s;
}

export interface SearchableProduct extends Product {
  barcode?: string;
  manufacturer?: string;
  activeIngredient?: string;
  searchSynonyms?: string[];
}

/**
 * Builds a normalized search index string for a single product covering:
 * - Name (AR/EN)
 * - Brand (AR/EN + resolved Brand entity)
 * - Barcode & SKU
 * - Active ingredient & manufacturer
 * - Keywords, synonyms, tags
 * - Short/detailed descriptions
 */
export function buildProductSearchFields(
  product: SearchableProduct,
  brands?: Brand[],
): {
  exactCodes: string[];
  nameText: string;
  brandText: string;
  ingredientText: string;
  keywordsText: string;
  descriptionText: string;
} {
  const brandObj = brands?.find(
    (b) =>
      (product.brandId && b.id === product.brandId) ||
      (product.brand && b.name.toLowerCase() === product.brand.toLowerCase()),
  );

  const exactCodes = [product.barcode, product.sku, product.id]
    .map((v) => normalizeSearchText(v))
    .filter(Boolean);

  const nameText = normalizeSearchText(`${product.nameAr || ''} ${product.nameEn || ''}`);
  const brandText = normalizeSearchText(
    `${product.brand || ''} ${brandObj?.name || ''} ${brandObj?.nameAr || ''} ${product.manufacturer || ''}`,
  );
  const ingredientText = normalizeSearchText(product.activeIngredient || '');
  const keywordsText = normalizeSearchText(
    [
      ...(product.searchKeywords || []),
      ...(product.searchSynonyms || []),
      ...(product.tags || []),
    ].join(' '),
  );
  const descriptionText = normalizeSearchText(
    `${product.descriptionAr || ''} ${product.descriptionEn || ''}`,
  );

  return {
    exactCodes,
    nameText,
    brandText,
    ingredientText,
    keywordsText,
    descriptionText,
  };
}

/**
 * Scores a product against a normalized query; returns 0 when it does not match.
 */
export function scoreProductMatch(
  product: SearchableProduct,
  rawQuery: string,
  brands?: Brand[],
): number {
  const q = normalizeSearchText(rawQuery);
  if (!q) return 1;

  const tokens = q.split(' ').filter(Boolean);
  if (tokens.length === 0) return 1;

  const fields = buildProductSearchFields(product, brands);

  // Fast exact barcode / SKU match gets highest score
  if (fields.exactCodes.some((code) => code === q || code.includes(q))) {
    return 100;
  }

  const combined = `${fields.nameText} ${fields.brandText} ${fields.ingredientText} ${fields.keywordsText} ${fields.descriptionText} ${fields.exactCodes.join(' ')}`;

  // Every token must match at least one field
  for (const tok of tokens) {
    if (!combined.includes(tok)) return 0;
  }

  let score = 10;
  if (fields.nameText.startsWith(q)) score += 60;
  else if (fields.nameText.includes(q)) score += 40;
  if (fields.ingredientText.includes(q)) score += 35;
  if (fields.brandText.includes(q)) score += 25;
  if (fields.keywordsText.includes(q)) score += 20;
  if (fields.descriptionText.includes(q)) score += 5;
  return score;
}

/**
 * Searches products cleanly, returning deduplicated matches ordered by relevance.
 */
export function searchProductsCatalog<T extends SearchableProduct>(
  products: T[],
  query: string,
  brands?: Brand[],
): T[] {
  const trimmed = String(query || '').trim();
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const p of products) {
    if (!p?.id || seen.has(p.id)) continue;
    seen.add(p.id);
    unique.push(p);
  }
  if (!trimmed) return unique;

  return unique
    .map((p) => ({product: p, score: scoreProductMatch(p, trimmed, brands)}))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.product);
}

/**
 * Parses comma-separated keywords (supporting Arabic comma "،" and English comma ","),
 * trimming and deduplicating while preserving original display text.
 */
export function parseKeywordList(raw: string | string[] | undefined): string[] {
  if (!raw) return [];
  const parts = Array.isArray(raw) ? raw : String(raw).split(/[,،;؛\n]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const clean = String(part || '').trim();
    if (!clean) continue;
    const norm = normalizeSearchText(clean);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(clean);
  }
  return out;
}

export type BatchExpiryStatus = 'expired' | 'expiring_soon' | 'ok' | 'no_date';

/**
 * Classifies a batch's expiry status using UTC calendar days.
 */
export function getBatchExpiryStatus(
  expiryDate: string | undefined,
  soonDays = 90,
  nowDate = new Date(),
): {status: BatchExpiryStatus; daysRemaining: number | null} {
  const clean = String(expiryDate || '').trim().slice(0, 10);
  if (!clean || !/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return {status: 'no_date', daysRemaining: null};
  }
  const expMs = Date.parse(`${clean}T00:00:00Z`);
  if (!Number.isFinite(expMs)) return {status: 'no_date', daysRemaining: null};
  const todayUtc = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate());
  const days = Math.round((expMs - todayUtc) / (1000 * 60 * 60 * 24));
  if (days < 0) return {status: 'expired', daysRemaining: days};
  if (days <= soonDays) return {status: 'expiring_soon', daysRemaining: days};
  return {status: 'ok', daysRemaining: days};
}

export function summarizeProductBatches(
  batches: ProductBatch[],
  lowStockThreshold = 5,
  soonDays = 90,
): {
  totalQuantity: number;
  activeNonExpiredQuantity: number;
  expiredCount: number;
  expiringSoonCount: number;
  isLowStock: boolean;
} {
  let totalQuantity = 0;
  let activeNonExpiredQuantity = 0;
  let expiredCount = 0;
  let expiringSoonCount = 0;

  for (const b of batches) {
    const qty = Number.isFinite(Number(b.quantity)) && Number(b.quantity) > 0 ? Number(b.quantity) : 0;
    totalQuantity += qty;
    const {status} = getBatchExpiryStatus(b.expiryDate, soonDays);
    if (status === 'expired' && qty > 0) {
      expiredCount += 1;
    } else {
      activeNonExpiredQuantity += qty;
      if (status === 'expiring_soon' && qty > 0) expiringSoonCount += 1;
    }
  }

  return {
    totalQuantity,
    activeNonExpiredQuantity,
    expiredCount,
    expiringSoonCount,
    isLowStock: activeNonExpiredQuantity <= lowStockThreshold,
  };
}
