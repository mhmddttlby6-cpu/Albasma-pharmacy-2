import {
  CartItem,
  LoyaltyTierId,
  PharmacySettings,
  Product,
  Promotion,
  PromotionType,
} from '../types/pharmacy';

export const PROMOTION_TYPE_LABELS: Record<PromotionType, {ar: string; en: string}> = {
  product_discount: {ar: 'خصم على منتج محدد', en: 'Individual Product Discount'},
  category_discount: {ar: 'خصم على قسم كامل', en: 'Category-Wide Discount'},
  brand_discount: {ar: 'خصم على علامة تجارية', en: 'Brand-Wide Discount'},
  group_discount: {ar: 'خصم على مجموعة منتجات', en: 'Selected Group Discount'},
  buy_x_get_discount: {ar: 'اشترِ X واحصل على خصم', en: 'Buy X Get Discount'},
  buy_x_get_y_free: {ar: 'اشترِ X واحصل على Y مجاناً', en: 'Buy X Get Y Free'},
  bundle: {ar: 'باقة بسعر مخفض', en: 'Discounted Bundle'},
  multi_unit: {ar: 'خصم الكميات المتعددة', en: 'Multi-Unit Discount'},
  min_order_discount: {ar: 'خصم عند تجاوز حد الطلب', en: 'Minimum Order Discount'},
  repeat_purchase: {ar: 'مكافأة الطلب المتكرر', en: 'Repeat Purchase Offer'},
  loyalty_offer: {ar: 'عرض خاص لأعضاء الولاء', en: 'Loyalty Tier Offer'},
  free_delivery: {ar: 'توصيل مجاني فوق حد معين', en: 'Free Delivery Threshold'},
};

const TIER_RANK: Record<LoyaltyTierId, number> = {
  bronze: 1,
  silver: 2,
  gold: 3,
};

export function isPromotionCurrentlyActive(promo: Promotion, now = new Date()): boolean {
  if (!promo.active) return false;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  if (promo.startDate) {
    const start = new Date(promo.startDate);
    start.setHours(0, 0, 0, 0);
    if (today < start) return false;
  }
  if (promo.endDate) {
    const end = new Date(promo.endDate);
    end.setHours(23, 59, 59, 999);
    if (today > end) return false;
  }
  return true;
}

export function getActivePromotions(promotions: Promotion[]): Promotion[] {
  return promotions
    .filter((p) => isPromotionCurrentlyActive(p))
    .sort((a, b) => (b.priority || 0) - (a.priority || 0));
}

function productMatchesPromo(product: Product, promo: Promotion): boolean {
  const hasProductMatch = promo.productIds?.includes(product.id);
  const allCats = [product.categoryId, ...(product.extraCategoryIds || [])];
  const hasCatMatch = promo.categoryIds?.some((cid) => allCats.includes(cid));
  const hasBrandMatch =
    promo.brandIds?.some((bid) => bid === product.brandId || bid.toLowerCase() === product.brand.toLowerCase());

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

export interface ProductPriceResolution {
  originalPrice: number;
  finalPrice: number;
  discountAmount: number;
  discountPercent: number;
  appliedPromo?: Promotion;
  appliedLabel?: string;
}

/**
 * Computes best single non-stacked item price for display.
 * Prevents accidental double-discounting by choosing the highest-priority valid promotion
 * (or the product's own offerPrice if no higher-priority campaign exists).
 */
export function resolveProductPrice(
  product: Product,
  promotions: Promotion[],
): ProductPriceResolution {
  const originalPrice = product.price;
  const activePromos = getActivePromotions(promotions);

  // Check manual offerPrice as baseline
  let bestFinal =
    product.offerPrice !== null &&
    product.offerPrice !== undefined &&
    product.offerPrice > 0 &&
    product.offerPrice < originalPrice
      ? product.offerPrice
      : originalPrice;
  let appliedPromo: Promotion | undefined;
  let appliedLabel: string | undefined = bestFinal < originalPrice ? 'سعر العرض' : undefined;

  for (const promo of activePromos) {
    if (!['product_discount', 'category_discount', 'brand_discount', 'group_discount'].includes(promo.type)) {
      continue;
    }
    if (!productMatchesPromo(product, promo)) continue;
    const rawDiscount =
      promo.discountType === 'percent'
        ? (originalPrice * promo.discountValue) / 100
        : promo.discountValue;
    const capped = promo.maxDiscount ? Math.min(rawDiscount, promo.maxDiscount) : rawDiscount;
    const candidate = Math.max(0, Number((originalPrice - capped).toFixed(2)));
    // Priority-first: first matching valid campaign wins without double-discounting
    if (candidate < originalPrice) {
      bestFinal = candidate;
      appliedPromo = promo;
      appliedLabel = promo.nameAr;
      break;
    }
  }

  const discountAmount = Math.max(0, Number((originalPrice - bestFinal).toFixed(2)));
  const discountPercent =
    originalPrice > 0 && discountAmount > 0 ? Math.round((discountAmount / originalPrice) * 100) : 0;

  return {
    originalPrice,
    finalPrice: bestFinal,
    discountAmount,
    discountPercent,
    appliedPromo,
    appliedLabel,
  };
}

export interface CartLineCalculation {
  product: Product;
  quantity: number;
  originalUnitPrice: number;
  unitPrice: number;
  lineOriginalTotal: number;
  lineFinalTotal: number;
  lineSavings: number;
  appliedPromoName?: string;
  freeUnits?: number;
}

export interface CartCalculationResult {
  lines: CartLineCalculation[];
  unavailableItems: {productId: string; product?: Product; quantity: number}[];
  originalSubtotal: number;
  itemsSubtotal: number;
  itemSavings: number;
  bundleDiscount: number;
  orderLevelDiscount: number;
  repeatDiscount: number;
  loyaltyTierDiscount: number;
  totalDiscount: number;
  subtotalAfterDiscounts: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  freeDeliveryUnlocked: boolean;
  remainingForFreeDelivery: number;
  freeDeliveryProgress: number;
  minOrderDiscountThreshold: number;
  minOrderDiscountPercent: number;
  minOrderUnlocked: boolean;
  remainingForMinOrderDiscount: number;
  minOrderProgress: number;
  totalBeforeLoyaltyPoints: number;
  appliedPromotions: {id: string; nameAr: string; savings: number; type: string}[];
  eligibleBundles: Promotion[];
  recommendedToUnlock: Product[];
}

export function calculateSmartCart(input: {
  cart: CartItem[];
  products: Product[];
  promotions: Promotion[];
  settings: PharmacySettings;
  deliveryMethod?: 'delivery' | 'pickup';
  validOrdersCount?: number;
  customerTier?: LoyaltyTierId;
}): CartCalculationResult {
  const {
    cart,
    products,
    promotions,
    settings,
    deliveryMethod = 'delivery',
    validOrdersCount = 0,
    customerTier = 'bronze',
  } = input;

  const activePromos = getActivePromotions(promotions);
  const unavailableItems: {productId: string; product?: Product; quantity: number}[] = [];
  const lines: CartLineCalculation[] = [];
  const appliedPromotions: {id: string; nameAr: string; savings: number; type: string}[] = [];

  // 1. Resolve available items & unit-level promotions (single best non-stacked promo)
  for (const item of cart) {
    const product = products.find((p) => p.id === item.productId);
    if (!product || !product.active || product.stock <= 0) {
      unavailableItems.push({productId: item.productId, product, quantity: item.quantity});
      continue;
    }

    const qty = Math.min(item.quantity, product.stock);
    const resolved = resolveProductPrice(product, promotions);
    let lineFinal = resolved.finalPrice * qty;
    let appliedName = resolved.appliedLabel;
    let freeUnits = 0;

    // Check quantity-based promotions (BOGO / buy_x_get_discount / multi_unit) without stacking
    for (const promo of activePromos) {
      if (!productMatchesPromo(product, promo)) continue;
      if (promo.type === 'buy_x_get_y_free' && promo.minQty && promo.freeQty) {
        const groupSize = promo.minQty + promo.freeQty;
        const groups = Math.floor(qty / groupSize);
        if (groups > 0) {
          freeUnits = groups * promo.freeQty;
          const candidateTotal = Math.max(0, (qty - freeUnits) * product.price);
          if (candidateTotal < lineFinal) {
            lineFinal = candidateTotal;
            appliedName = `${promo.nameAr} (${freeUnits} مجاناً)`;
            appliedPromotions.push({
              id: promo.id,
              nameAr: promo.nameAr,
              savings: Number((product.price * qty - candidateTotal).toFixed(2)),
              type: promo.type,
            });
          }
          break;
        }
      } else if (
        (promo.type === 'buy_x_get_discount' || promo.type === 'multi_unit') &&
        promo.minQty &&
        qty >= promo.minQty
      ) {
        const baseTotal = product.price * qty;
        const raw = promo.discountType === 'percent' ? (baseTotal * promo.discountValue) / 100 : promo.discountValue;
        const capped = promo.maxDiscount ? Math.min(raw, promo.maxDiscount) : raw;
        const candidateTotal = Math.max(0, Number((baseTotal - capped).toFixed(2)));
        if (candidateTotal < lineFinal) {
          lineFinal = candidateTotal;
          appliedName = promo.nameAr;
          appliedPromotions.push({
            id: promo.id,
            nameAr: promo.nameAr,
            savings: Number((baseTotal - candidateTotal).toFixed(2)),
            type: promo.type,
          });
        }
        break;
      }
    }

    const lineOriginal = product.price * qty;
    const lineSavings = Math.max(0, Number((lineOriginal - lineFinal).toFixed(2)));
    if (lineSavings > 0 && resolved.appliedPromo && !appliedPromotions.some((p) => p.id === resolved.appliedPromo?.id)) {
      appliedPromotions.push({
        id: resolved.appliedPromo.id,
        nameAr: resolved.appliedPromo.nameAr,
        savings: lineSavings,
        type: resolved.appliedPromo.type,
      });
    }

    lines.push({
      product,
      quantity: qty,
      originalUnitPrice: product.price,
      unitPrice: Number((lineFinal / qty).toFixed(2)),
      lineOriginalTotal: lineOriginal,
      lineFinalTotal: Number(lineFinal.toFixed(2)),
      lineSavings,
      appliedPromoName: appliedName,
      freeUnits,
    });
  }

  const originalSubtotal = Number(lines.reduce((s, l) => s + l.lineOriginalTotal, 0).toFixed(2));
  const itemsSubtotal = Number(lines.reduce((s, l) => s + l.lineFinalTotal, 0).toFixed(2));
  const itemSavings = Math.max(0, Number((originalSubtotal - itemsSubtotal).toFixed(2)));

  // 2. Bundle offers (when all bundle products are present in cart)
  let bundleDiscount = 0;
  const eligibleBundles = activePromos.filter((p) => p.type === 'bundle' && (p.productIds?.length || 0) >= 2);
  for (const bundle of eligibleBundles) {
    const reqIds = bundle.productIds || [];
    const hasAll = reqIds.every((id) => lines.some((l) => l.product.id === id && l.quantity >= 1));
    if (hasAll) {
      const currentBundleSum = reqIds.reduce((sum, id) => {
        const line = lines.find((l) => l.product.id === id);
        return sum + (line ? line.unitPrice : 0);
      }, 0);
      const targetPrice =
        bundle.bundlePrice && bundle.bundlePrice > 0
          ? bundle.bundlePrice
          : bundle.discountType === 'percent'
          ? currentBundleSum * (1 - bundle.discountValue / 100)
          : Math.max(0, currentBundleSum - bundle.discountValue);
      const diff = Math.max(0, Number((currentBundleSum - targetPrice).toFixed(2)));
      if (diff > 0) {
        bundleDiscount += diff;
        appliedPromotions.push({
          id: bundle.id,
          nameAr: bundle.nameAr,
          savings: diff,
          type: 'bundle',
        });
      }
    }
  }

  const afterBundles = Math.max(0, Number((itemsSubtotal - bundleDiscount).toFixed(2)));

  // 3. Minimum-order discount threshold (from promotion or settings)
  const minOrderPromo = activePromos.find((p) => p.type === 'min_order_discount');
  const minOrderDiscountThreshold = minOrderPromo?.minOrderValue || settings.minOrderDiscountThreshold || 0;
  const minOrderDiscountPercent = minOrderPromo?.discountValue || settings.minOrderDiscountPercent || 0;
  const minOrderUnlocked =
    minOrderDiscountThreshold > 0 && minOrderDiscountPercent > 0 && afterBundles >= minOrderDiscountThreshold;
  const remainingForMinOrderDiscount = Math.max(0, Number((minOrderDiscountThreshold - afterBundles).toFixed(2)));
  const minOrderProgress =
    minOrderDiscountThreshold > 0 ? Math.min(100, Math.round((afterBundles / minOrderDiscountThreshold) * 100)) : 0;

  let orderLevelDiscount = 0;
  if (minOrderUnlocked) {
    const raw =
      minOrderPromo && minOrderPromo.discountType === 'fixed'
        ? minOrderPromo.discountValue
        : (afterBundles * minOrderDiscountPercent) / 100;
    const capped = minOrderPromo?.maxDiscount ? Math.min(raw, minOrderPromo.maxDiscount) : raw;
    orderLevelDiscount = Number(capped.toFixed(2));
    appliedPromotions.push({
      id: minOrderPromo?.id || 'min-order-rule',
      nameAr: minOrderPromo?.nameAr || `خصم تجاوز ${minOrderDiscountThreshold} ${settings.currencyAr}`,
      savings: orderLevelDiscount,
      type: 'min_order_discount',
    });
  }

  // 4. Repeat purchase offer
  let repeatDiscount = 0;
  const repeatPromo = activePromos.find((p) => p.type === 'repeat_purchase');
  if (
    repeatPromo &&
    afterBundles > 0 &&
    validOrdersCount + 1 >= (repeatPromo.minOrdersCount || 2) &&
    afterBundles >= (repeatPromo.minOrderValue || 0)
  ) {
    const raw =
      repeatPromo.discountType === 'percent'
        ? (afterBundles * repeatPromo.discountValue) / 100
        : repeatPromo.discountValue;
    const capped = repeatPromo.maxDiscount ? Math.min(raw, repeatPromo.maxDiscount) : raw;
    repeatDiscount = Number(capped.toFixed(2));
    appliedPromotions.push({
      id: repeatPromo.id,
      nameAr: repeatPromo.nameAr,
      savings: repeatDiscount,
      type: 'repeat_purchase',
    });
  }

  // 5. Loyalty tier offer
  let loyaltyTierDiscount = 0;
  const loyaltyPromo = activePromos.find((p) => p.type === 'loyalty_offer');
  if (
    loyaltyPromo &&
    afterBundles > 0 &&
    TIER_RANK[customerTier] >= TIER_RANK[loyaltyPromo.minLoyaltyTier || 'silver'] &&
    afterBundles >= (loyaltyPromo.minOrderValue || 0)
  ) {
    const raw =
      loyaltyPromo.discountType === 'percent'
        ? (afterBundles * loyaltyPromo.discountValue) / 100
        : loyaltyPromo.discountValue;
    const capped = loyaltyPromo.maxDiscount ? Math.min(raw, loyaltyPromo.maxDiscount) : raw;
    loyaltyTierDiscount = Number(capped.toFixed(2));
    appliedPromotions.push({
      id: loyaltyPromo.id,
      nameAr: loyaltyPromo.nameAr,
      savings: loyaltyTierDiscount,
      type: 'loyalty_offer',
    });
  }

  // Prevent total extra order discounts from exceeding subtotal
  const extraDiscounts = Math.min(afterBundles, Number((orderLevelDiscount + repeatDiscount + loyaltyTierDiscount).toFixed(2)));
  const subtotalAfterDiscounts = Math.max(0, Number((afterBundles - extraDiscounts).toFixed(2)));
  const totalDiscount = Number((itemSavings + bundleDiscount + extraDiscounts).toFixed(2));

  // 6. Free delivery threshold
  const freeDeliveryPromo = activePromos.find((p) => p.type === 'free_delivery');
  const freeDeliveryThreshold = freeDeliveryPromo?.minOrderValue || settings.freeDeliveryThreshold || 100;
  const freeDeliveryUnlocked =
    deliveryMethod === 'pickup' || (subtotalAfterDiscounts >= freeDeliveryThreshold && freeDeliveryThreshold > 0);
  const remainingForFreeDelivery = Math.max(0, Number((freeDeliveryThreshold - subtotalAfterDiscounts).toFixed(2)));
  const freeDeliveryProgress =
    freeDeliveryThreshold > 0 ? Math.min(100, Math.round((subtotalAfterDiscounts / freeDeliveryThreshold) * 100)) : 100;
  const deliveryFee =
    deliveryMethod === 'pickup' || freeDeliveryUnlocked || lines.length === 0 ? 0 : settings.deliveryFee;

  // 7. Recommend products to help reach free delivery or min-order threshold
  const gap = Math.max(
    freeDeliveryUnlocked ? 0 : remainingForFreeDelivery,
    minOrderUnlocked ? 0 : remainingForMinOrderDiscount,
  );
  const inCartIds = new Set(lines.map((l) => l.product.id));
  const recommendedToUnlock = products
    .filter((p) => p.active && p.stock > 0 && !inCartIds.has(p.id))
    .sort((a, b) => {
      if (gap > 0) {
        const aFit = Math.abs(resolveProductPrice(a, promotions).finalPrice - gap);
        const bFit = Math.abs(resolveProductPrice(b, promotions).finalPrice - gap);
        return aFit - bFit;
      }
      return b.soldCount - a.soldCount;
    })
    .slice(0, 3);

  return {
    lines,
    unavailableItems,
    originalSubtotal,
    itemsSubtotal,
    itemSavings,
    bundleDiscount,
    orderLevelDiscount,
    repeatDiscount,
    loyaltyTierDiscount,
    totalDiscount,
    subtotalAfterDiscounts,
    deliveryFee,
    freeDeliveryThreshold,
    freeDeliveryUnlocked,
    remainingForFreeDelivery,
    freeDeliveryProgress,
    minOrderDiscountThreshold,
    minOrderDiscountPercent,
    minOrderUnlocked,
    remainingForMinOrderDiscount,
    minOrderProgress,
    totalBeforeLoyaltyPoints: Number((subtotalAfterDiscounts + deliveryFee).toFixed(2)),
    appliedPromotions,
    eligibleBundles,
    recommendedToUnlock,
  };
}
