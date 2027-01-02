import type {
  Offer,
  OfferMetaEntry,
  OfferMetaMap,
  Product,
  ProductAudienceFilter,
  ProductMetaEntry,
  ProductMetaMap,
} from '../types/pharmacy';

export const PRODUCT_AUDIENCE_FILTERS: Array<{
  id: ProductAudienceFilter;
  labelAr: string;
  labelEn: string;
}> = [
  {id: 'men', labelAr: 'الرجال', labelEn: 'Men'},
  {id: 'women', labelAr: 'النساء', labelEn: 'Women'},
  {id: 'children', labelAr: 'الأطفال', labelEn: 'Children'},
  {id: 'seniors', labelAr: 'كبار السن', labelEn: 'Seniors'},
  {id: 'babies_diapers', labelAr: 'الرضّع والحفاضات', labelEn: 'Babies & Diapers'},
];

export const PRICE_ON_INQUIRY_AR = 'السعر عند الاستفسار';
export const PRICE_ON_INQUIRY_EN = 'Price on inquiry';

export function getProductMeta(
  product: Pick<Product, 'id' | 'targetAudience' | 'priceVisible' | 'deliveryEligible' | 'giftPointsEnabled' | 'giftPointsValue' | 'audiences'>,
  productMeta?: ProductMetaMap,
): {
  audiences: ProductAudienceFilter[];
  priceVisible: boolean;
  deliveryEligible: boolean;
  giftPointsEnabled: boolean;
  giftPointsValue: number;
} {
  const entry = productMeta?.[product.id];
  const rawAudiences =
    entry?.audiences !== undefined
      ? entry.audiences
      : product.audiences !== undefined
      ? product.audiences
      : deriveDefaultAudiences(product.targetAudience);

  const validSet = new Set<ProductAudienceFilter>(PRODUCT_AUDIENCE_FILTERS.map((f) => f.id));
  const audiences = Array.from(new Set(rawAudiences.filter((a): a is ProductAudienceFilter => validSet.has(a))));

  const priceVisible =
    entry?.priceVisible !== undefined
      ? Boolean(entry.priceVisible)
      : product.priceVisible !== undefined
      ? Boolean(product.priceVisible)
      : true;

  const deliveryEligible =
    entry?.deliveryAvailable !== undefined
      ? Boolean(entry.deliveryAvailable)
      : entry?.deliveryEligible !== undefined
      ? Boolean(entry.deliveryEligible)
      : product.deliveryEligible !== undefined
      ? Boolean(product.deliveryEligible)
      : false;

  const giftPointsEnabled =
    entry?.giftPointsEnabled !== undefined
      ? Boolean(entry.giftPointsEnabled)
      : product.giftPointsEnabled !== undefined
      ? Boolean(product.giftPointsEnabled)
      : false;

  const rawPoints =
    entry?.giftPointsValue !== undefined
      ? Number(entry.giftPointsValue)
      : product.giftPointsValue !== undefined
      ? Number(product.giftPointsValue)
      : 0;
  const giftPointsValue = Number.isFinite(rawPoints) && rawPoints > 0 ? Math.round(rawPoints) : 0;

  return {
    audiences,
    priceVisible,
    deliveryEligible,
    giftPointsEnabled,
    giftPointsValue,
  };
}

export function deriveDefaultAudiences(
  targetAudience?: 'men' | 'women' | 'shared',
): ProductAudienceFilter[] {
  if (targetAudience === 'men') return ['men'];
  if (targetAudience === 'women') return ['women'];
  return [];
}

export function productMatchesAudienceFilter(
  product: Pick<Product, 'id' | 'targetAudience' | 'audiences'>,
  filter: ProductAudienceFilter,
  productMeta?: ProductMetaMap,
): boolean {
  const meta = getProductMeta(product, productMeta);
  if (meta.audiences.includes(filter)) return true;
  if (meta.audiences.length === 0) {
    if (filter === 'men' && product.targetAudience === 'men') return true;
    if (filter === 'women' && product.targetAudience === 'women') return true;
  }
  return false;
}

export function applyProductMetaToProduct(product: Product, productMeta?: ProductMetaMap): Product {
  const meta = getProductMeta(product, productMeta);
  return {
    ...product,
    audiences: meta.audiences,
    priceVisible: meta.priceVisible,
    deliveryEligible: meta.deliveryEligible,
    giftPointsEnabled: meta.giftPointsEnabled,
    giftPointsValue: meta.giftPointsValue,
  };
}

export function getOfferMeta(
  offer: Pick<Offer, 'id' | 'giftPointsEnabled' | 'giftPointsValue' | 'image'>,
  offerMeta?: OfferMetaMap,
): Required<OfferMetaEntry> {
  const entry = offerMeta?.[offer.id];
  const giftPointsEnabled =
    entry?.giftPointsEnabled !== undefined
      ? Boolean(entry.giftPointsEnabled)
      : Boolean(offer.giftPointsEnabled);
  const rawPoints =
    entry?.giftPointsValue !== undefined
      ? Number(entry.giftPointsValue)
      : Number(offer.giftPointsValue ?? 0);
  return {
    giftPointsEnabled,
    giftPointsValue: Number.isFinite(rawPoints) && rawPoints > 0 ? Math.round(rawPoints) : 0,
    image: (entry?.image ?? offer.image ?? '').trim(),
  };
}

export function isPricePubliclyVisible(
  product: Pick<Product, 'id' | 'priceVisible'>,
  productMeta?: ProductMetaMap,
): boolean {
  const entry = productMeta?.[product.id];
  if (entry?.priceVisible !== undefined) return Boolean(entry.priceVisible);
  if (product.priceVisible !== undefined) return Boolean(product.priceVisible);
  return true;
}

export function formatProductPriceDisplay(
  price: number,
  visible: boolean,
  locale: 'ar' | 'en',
  currencyAr = 'د.ل',
  currencyEn = 'LYD',
): string {
  if (!visible) {
    return locale === 'ar' ? PRICE_ON_INQUIRY_AR : PRICE_ON_INQUIRY_EN;
  }
  const num = Number.isFinite(price) && price >= 0 ? price : 0;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return locale === 'ar' ? `${formatted} ${currencyAr}` : `${formatted} ${currencyEn}`;
}
