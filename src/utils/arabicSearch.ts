import {Category, Product, ShoppingMode, TargetAudience} from '../types/pharmacy';

export const SUGGESTED_SEARCH_QUERIES: string[] = [
  'بشرة حساسة',
  'بشرة جافة',
  'تساقط الشعر',
  'ترطيب',
  'واقي شمس',
  'شامبو',
  'قياس الضغط',
];

export const AUDIENCE_LABELS: Record<TargetAudience, {ar: string; en: string}> = {
  men: {ar: 'الرجال', en: 'Men'},
  women: {ar: 'النساء', en: 'Women'},
  shared: {ar: 'مشترك للجميع', en: 'Shared / All'},
};

/**
 * Normalizes Arabic & Latin text for forgiving search matching:
 * - Alef variants (أ إ آ ٱ) -> ا
 * - Taa marbuta (ة) -> ه
 * - Alef maqsura (ى) -> ي
 * - Hamza carriers (ؤ -> و, ئ -> ي)
 * - Removes Arabic diacritics (tashkeel) and tatweel (ـ)
 * - Collapses extra whitespace and lowercases Latin letters
 */
export function normalizeArabic(input: string): string {
  if (!input) return '';
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip tashkeel & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s+]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesShoppingMode(
  audience: TargetAudience | undefined,
  mode: ShoppingMode,
): boolean {
  if (!audience || audience === 'shared') return true;
  return audience === mode;
}

export interface SearchOptions {
  onlyActive?: boolean;
  shoppingMode?: ShoppingMode | 'all';
}

export interface RankedProductResult {
  product: Product;
  score: number;
  matchedIn: 'name' | 'description' | 'category' | 'attributes' | 'keywords';
}

/**
 * Ranks products strictly by relevance priority:
 * 1. Product name (exact/prefix/full phrase/token match) — highest weight
 * 2. Product description
 * 3. Category & subcategory names + attributes (brand, SKU, features, attributesAr)
 * 4. Admin-defined search keywords & tags
 *
 * Supports partial and multi-term Arabic/English queries without inventing medical claims.
 */
export function searchAndRankProducts(
  products: Product[],
  categories: Category[],
  query: string,
  options: SearchOptions = {},
): RankedProductResult[] {
  const normQuery = normalizeArabic(query);
  if (!normQuery) return [];

  const tokens = normQuery.split(' ').filter((t) => t.length > 0);
  if (tokens.length === 0) return [];

  const categoryMap = new Map<string, Category>();
  for (const cat of categories) {
    categoryMap.set(cat.id, cat);
  }

  const results: RankedProductResult[] = [];

  for (const product of products) {
    if (options.onlyActive !== false && !product.active) continue;
    if (
      options.shoppingMode &&
      options.shoppingMode !== 'all' &&
      !matchesShoppingMode(product.targetAudience, options.shoppingMode)
    ) {
      continue;
    }

    const nameNorm = normalizeArabic(`${product.nameAr} ${product.nameEn}`);
    const descNorm = normalizeArabic(`${product.descriptionAr} ${product.descriptionEn}`);

    const catIds = [product.categoryId, ...(product.extraCategoryIds || [])];
    const catParts: string[] = [];
    for (const cid of catIds) {
      const cat = categoryMap.get(cid);
      if (!cat) continue;
      catParts.push(cat.nameAr, cat.nameEn);
      const sub = cat.subcategories.find((s) => s.id === product.subcategoryId);
      if (sub) catParts.push(sub.nameAr, sub.nameEn);
    }
    const categoryNorm = normalizeArabic(catParts.join(' '));

    const attrParts = [
      product.brand,
      product.sku,
      product.unitAr,
      product.unitEn,
      ...(product.attributesAr || []),
      ...(product.featuresAr || []),
    ];
    const attrsNorm = normalizeArabic(attrParts.join(' '));

    const keywordParts = [...(product.searchKeywords || []), ...(product.tags || [])];
    const keywordsNorm = normalizeArabic(keywordParts.join(' '));

    const combinedNorm = `${nameNorm} ${descNorm} ${categoryNorm} ${attrsNorm} ${keywordsNorm}`;

    // Multi-term match requirement: all query tokens must appear somewhere across indexed fields
    const allTokensMatch = tokens.every((tok) => combinedNorm.includes(tok));
    if (!allTokensMatch) continue;

    let score = 0;
    let matchedIn: RankedProductResult['matchedIn'] = 'keywords';

    // 1. Product Name (Highest Priority: 1000+ range)
    const nameArNorm = normalizeArabic(product.nameAr);
    const nameEnNorm = normalizeArabic(product.nameEn);
    if (nameArNorm === normQuery || nameEnNorm === normQuery) {
      score += 1200;
      matchedIn = 'name';
    } else if (nameArNorm.startsWith(normQuery) || nameEnNorm.startsWith(normQuery)) {
      score += 1050;
      matchedIn = 'name';
    } else if (nameNorm.includes(normQuery)) {
      score += 900;
      matchedIn = 'name';
    } else {
      const nameTokenHits = tokens.filter((tok) => nameNorm.includes(tok)).length;
      if (nameTokenHits > 0) {
        score += nameTokenHits * 240;
        matchedIn = 'name';
      }
    }

    // 2. Description (Priority 2: 300+ range)
    if (descNorm.includes(normQuery)) {
      score += 320;
      if (matchedIn === 'keywords') matchedIn = 'description';
    } else {
      const descTokenHits = tokens.filter((tok) => descNorm.includes(tok)).length;
      if (descTokenHits > 0) {
        score += descTokenHits * 90;
        if (matchedIn === 'keywords') matchedIn = 'description';
      }
    }

    // 3. Category/Subcategory & Attributes (Priority 3: 150+ range)
    if (categoryNorm.includes(normQuery)) {
      score += 190;
      if (matchedIn === 'keywords') matchedIn = 'category';
    } else {
      const catHits = tokens.filter((tok) => categoryNorm.includes(tok)).length;
      if (catHits > 0) {
        score += catHits * 55;
        if (matchedIn === 'keywords') matchedIn = 'category';
      }
    }

    if (attrsNorm.includes(normQuery)) {
      score += 170;
      if (matchedIn === 'keywords') matchedIn = 'attributes';
    } else {
      const attrHits = tokens.filter((tok) => attrsNorm.includes(tok)).length;
      if (attrHits > 0) {
        score += attrHits * 45;
        if (matchedIn === 'keywords') matchedIn = 'attributes';
      }
    }

    // 4. Admin-defined search keywords & tags (Priority 4)
    if (keywordsNorm.includes(normQuery)) {
      score += 130;
    } else {
      const kwHits = tokens.filter((tok) => keywordsNorm.includes(tok)).length;
      if (kwHits > 0) {
        score += kwHits * 30;
      }
    }

    // Gentle tie-breaker favoring featured/in-stock products
    if (product.stock > 0) score += 8;
    if (product.featured) score += 4;

    results.push({product, score, matchedIn});
  }

  return results.sort((a, b) => b.score - a.score || b.product.soldCount - a.product.soldCount);
}
