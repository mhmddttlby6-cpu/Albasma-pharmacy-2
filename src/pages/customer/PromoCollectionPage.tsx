import React, {useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Package,
  Percent,
  ShoppingBag,
  Sparkles,
  Tag,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {PromoBanner, Promotion} from '../../types/pharmacy';
import {matchesShoppingMode} from '../../utils/arabicSearch';
import {formatCurrency} from '../../utils/format';
import {
  getActivePromotions,
  PROMOTION_TYPE_LABELS,
  resolveProductPrice,
} from '../../utils/promotionsEngine';
import {ProductCard} from '../../components/ProductCard';
import {ProductImage, SkeletonCard} from '../../components/Shared';

export type PromoCollectionType = 'offers' | 'discounts' | 'bundles' | 'events';

interface PromoTabMeta {
  id: PromoCollectionType;
  labelAr: string;
  labelEn: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  icon: React.ComponentType<{className?: string}>;
  activeBg: string;
  activeText: string;
  softBg: string;
  accentText: string;
}

const PROMO_TABS: PromoTabMeta[] = [
  {
    id: 'offers',
    labelAr: 'العروض',
    labelEn: 'Offers',
    titleAr: 'العروض الترويجية النشطة',
    titleEn: 'Active Offers & Promotions',
    subtitleAr: 'جميع العروض الفعّالة والمنتجات المشمولة بها من بيانات الصيدلية.',
    subtitleEn: 'All currently active pharmacy offers and eligible products.',
    icon: Tag,
    activeBg: '#1D6F8A',
    activeText: '#FFFFFF',
    softBg: '#E9F3F7',
    accentText: '#1D6F8A',
  },
  {
    id: 'discounts',
    labelAr: 'التخفيضات',
    labelEn: 'Discounts',
    titleAr: 'المنتجات المخفضة',
    titleEn: 'Discounted Products',
    subtitleAr: 'المنتجات التي يتوفر عليها تخفيض فعلي على السعر حالياً.',
    subtitleEn: 'Products with active price reductions.',
    icon: Percent,
    activeBg: '#267E66',
    activeText: '#FFFFFF',
    softBg: '#E8F5F0',
    accentText: '#1E6652',
  },
  {
    id: 'bundles',
    labelAr: 'الباقات',
    labelEn: 'Bundles',
    titleAr: 'الباقات والمجموعات',
    titleEn: 'Bundles & Packages',
    subtitleAr: 'باقات المنتجات المتكاملة المتوفرة حالياً بسعر موحد أو خصم مخصص.',
    subtitleEn: 'Combined product packages currently available.',
    icon: Package,
    activeBg: '#1E7581',
    activeText: '#FFFFFF',
    softBg: '#E7F4F6',
    accentText: '#1B6670',
  },
  {
    id: 'events',
    labelAr: 'الفعاليات',
    labelEn: 'Events',
    titleAr: 'الفعاليات والحملات الموسمية',
    titleEn: 'Events & Seasonal Campaigns',
    subtitleAr: 'الحملات الموسمية النشطة والعروض الخاصة بالمناسبات المتاحة حالياً.',
    subtitleEn: 'Active seasonal campaigns and pharmacy announcements.',
    icon: CalendarDays,
    activeBg: '#4A6590',
    activeText: '#FFFFFF',
    softBg: '#EEF2FA',
    accentText: '#3E567C',
  },
];

function isBannerCurrentlyActive(banner: PromoBanner): boolean {
  if (!banner.active) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (banner.startDate) {
    const start = new Date(banner.startDate);
    start.setHours(0, 0, 0, 0);
    if (today < start) return false;
  }
  if (banner.endDate) {
    const end = new Date(banner.endDate);
    end.setHours(23, 59, 59, 999);
    if (today > end) return false;
  }
  return true;
}

export function PromoCollectionPage({section}: {section: PromoCollectionType}) {
  const {
    locale,
    shoppingMode,
    products,
    promotions,
    banners,
    loyaltyConfig,
    settings,
    navigateCustomer,
    addBundleToCart,
    isRouteLoading,
  } = usePharmacy();

  const [discountSort, setDiscountSort] = useState<'discount' | 'price-asc' | 'price-desc' | 'popular'>(
    'discount',
  );

  const isRtl = locale === 'ar';
  const BackArrow = isRtl ? ArrowRight : ArrowLeft;
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);
  const meta = PROMO_TABS.find((t) => t.id === section) || PROMO_TABS[0];

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const activePromos = useMemo(
    () =>
      getActivePromotions(promotions).filter((p) =>
        matchesShoppingMode(p.targetAudience, shoppingMode),
      ),
    [promotions, shoppingMode],
  );

  // Discounts: strictly products with an actual active price reduction via resolveProductPrice
  const discountedProducts = useMemo(() => {
    const list = activeProducts
      .map((product) => ({
        product,
        pricing: resolveProductPrice(product, promotions),
      }))
      .filter((entry) => entry.pricing.discountAmount > 0);

    return list.sort((a, b) => {
      switch (discountSort) {
        case 'price-asc':
          return a.pricing.finalPrice - b.pricing.finalPrice;
        case 'price-desc':
          return b.pricing.finalPrice - a.pricing.finalPrice;
        case 'popular':
          return b.product.soldCount - a.product.soldCount;
        default:
          return (
            b.pricing.discountPercent - a.pricing.discountPercent ||
            b.pricing.discountAmount - a.pricing.discountAmount
          );
      }
    });
  }, [activeProducts, promotions, discountSort]);

  // Offers: all active promotions + products matched by any active promotion
  const offerProducts = useMemo(() => {
    const ids = new Set<string>();
    const catIds = new Set<string>();
    const brandIds = new Set<string>();
    for (const promo of activePromos) {
      promo.productIds?.forEach((id) => ids.add(id));
      promo.categoryIds?.forEach((id) => catIds.add(id));
      promo.brandIds?.forEach((id) => brandIds.add(id.toLowerCase()));
    }
    return activeProducts.filter((p) => {
      const priceRes = resolveProductPrice(p, promotions);
      if (priceRes.discountAmount > 0) return true;
      if (ids.has(p.id)) return true;
      if (catIds.has(p.categoryId) || p.extraCategoryIds?.some((c) => catIds.has(c))) return true;
      if (
        (p.brandId && brandIds.has(p.brandId.toLowerCase())) ||
        brandIds.has(p.brand.toLowerCase())
      ) {
        return true;
      }
      return false;
    });
  }, [activeProducts, activePromos, promotions]);

  // Bundles: strictly existing bundle promotions with at least 2 real products
  const bundlePromos = useMemo(
    () => activePromos.filter((p) => p.type === 'bundle' && (p.productIds?.length || 0) >= 2),
    [activePromos],
  );

  // Events / Seasonal Campaigns: reuse existing seasonal campaign promotions, active banners & loyalty seasonal message
  const seasonalPromos = useMemo(
    () =>
      activePromos.filter((p) =>
        ['category_discount', 'brand_discount', 'buy_x_get_y_free', 'multi_unit'].includes(p.type),
      ),
    [activePromos],
  );
  const activeEventBanners = useMemo(
    () =>
      banners
        .filter((b) => isBannerCurrentlyActive(b) && matchesShoppingMode(b.targetAudience, shoppingMode))
        .sort((a, b) => a.order - b.order),
    [banners, shoppingMode],
  );

  const handleBannerNavigate = (banner: PromoBanner) => {
    switch (banner.targetType) {
      case 'product':
        if (banner.targetValue) navigateCustomer('product', {productId: banner.targetValue});
        else navigateCustomer('shop');
        break;
      case 'category':
        navigateCustomer('shop', {filter: {categoryId: banner.targetValue}});
        break;
      case 'brand':
        navigateCustomer('brand', {brandId: banner.targetValue});
        break;
      case 'offers':
        navigateCustomer('offers');
        break;
      case 'bundles':
        navigateCustomer('bundles');
        break;
      case 'request':
        navigateCustomer('request');
        break;
      default:
        navigateCustomer('shop');
    }
  };

  const formatPromoBenefit = (promo: Promotion) => {
    if (promo.type === 'bundle' && promo.bundlePrice && promo.bundlePrice > 0) {
      return isRtl ? `سعر الباقة ${cur(promo.bundlePrice)}` : `Bundle ${cur(promo.bundlePrice)}`;
    }
    if (promo.type === 'buy_x_get_y_free' && promo.minQty && promo.freeQty) {
      return isRtl
        ? `اشترِ ${promo.minQty} واحصل على ${promo.freeQty} مجاناً`
        : `Buy ${promo.minQty}, get ${promo.freeQty} free`;
    }
    if (promo.type === 'free_delivery') {
      return promo.minOrderValue
        ? isRtl
          ? `توصيل مجاني فوق ${cur(promo.minOrderValue)}`
          : `Free delivery over ${cur(promo.minOrderValue)}`
        : isRtl
        ? 'توصيل مجاني'
        : 'Free delivery';
    }
    if (promo.discountValue > 0) {
      return promo.discountType === 'percent'
        ? isRtl
          ? `خصم ${promo.discountValue}%`
          : `${promo.discountValue}% off`
        : isRtl
        ? `وفر ${cur(promo.discountValue)}`
        : `Save ${cur(promo.discountValue)}`;
    }
    return PROMOTION_TYPE_LABELS[promo.type][isRtl ? 'ar' : 'en'];
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Compact back button + 4-tab promotional switcher */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => navigateCustomer('home')}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#536878] hover:text-[var(--theme-primary)]"
        >
          <BackArrow className="w-4 h-4" />
          <span>{isRtl ? 'العودة للرئيسية' : 'Back to Home'}</span>
        </button>

        <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5 bg-white p-1.5 rounded-2xl border border-[#E2EBF0]">
          {PROMO_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === section;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateCustomer(tab.id)}
                style={
                  active
                    ? {backgroundColor: tab.activeBg, color: tab.activeText}
                    : {color: '#435866'}
                }
                className={`btn-press flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-sm font-bold transition-all min-h-[44px] ${
                  active ? 'shadow-xs' : 'hover:bg-[#F4F7FA]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{isRtl ? tab.labelAr : tab.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section Title Header */}
      <div
        className="rounded-2xl border border-[#E2EBF0] px-4 py-3.5 sm:px-6 sm:py-4 flex items-center gap-3.5"
        style={{backgroundColor: meta.softBg}}
      >
        <div
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0"
          style={{backgroundColor: meta.activeBg, color: '#FFFFFF'}}
        >
          <meta.icon className="w-5 h-5 sm:w-6 sm:h-6" />
        </div>
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-extrabold text-[#1E3140] leading-snug">
            {isRtl ? meta.titleAr : meta.titleEn}
          </h1>
          <p className="text-xs sm:text-sm text-[#536878] mt-0.5">
            {isRtl ? meta.subtitleAr : meta.subtitleEn}
          </p>
        </div>
      </div>

      {/* 1. OFFERS */}
      {section === 'offers' && (
        <div className="space-y-6">
          {activePromos.length === 0 && offerProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2EBF0] p-10 text-center space-y-2.5">
              <p className="text-base font-bold text-[#1E3140]">
                {isRtl ? 'لا توجد عروض نشطة حالياً' : 'No active offers right now'}
              </p>
              <p className="text-xs sm:text-sm text-[#6C808F]">
                {isRtl
                  ? 'يمكنك تصفح جميع المنتجات المتوفرة أو العودة لاحقاً لمتابعة العروض الجديدة.'
                  : 'Browse all available products or check back later for new offers.'}
              </p>
              <button
                type="button"
                onClick={() => navigateCustomer('home')}
                className="btn-press mt-2 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] text-white text-sm font-bold"
              >
                {isRtl ? 'تصفح المنتجات' : 'Browse Products'}
              </button>
            </div>
          ) : (
            <>
              {activePromos.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#1E3140]">
                    {isRtl
                      ? `العروض المتاحة (${activePromos.length})`
                      : `Active Promotions (${activePromos.length})`}
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activePromos.map((promo) => (
                      <div
                        key={promo.id}
                        className="bg-white rounded-2xl border border-[#E2EBF0] p-4 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-[#1D6F8A] bg-[#E9F3F7] px-2 py-0.5 rounded-md tabular-nums">
                            {formatPromoBenefit(promo)}
                          </span>
                          {promo.endDate && (
                            <span className="text-[#6C808F] tabular-nums">
                              {isRtl ? `حتى ${promo.endDate}` : `Until ${promo.endDate}`}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-extrabold text-[#1E3140]">
                          {isRtl ? promo.nameAr : promo.nameEn}
                        </h3>
                        <p className="text-xs text-[#536878] leading-relaxed flex-1">
                          {isRtl ? promo.descriptionAr : promo.descriptionEn || promo.descriptionAr}
                        </p>
                        <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-[#6C808F]">
                          <span>{PROMOTION_TYPE_LABELS[promo.type][isRtl ? 'ar' : 'en']}</span>
                          {promo.type === 'bundle' && (promo.productIds?.length || 0) >= 2 && (
                            <button
                              type="button"
                              onClick={() => navigateCustomer('bundles')}
                              className="font-bold text-[#1D6F8A] hover:underline"
                            >
                              {isRtl ? 'عرض الباقة' : 'View Bundle'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {offerProducts.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#1E3140]">
                    {isRtl
                      ? `المنتجات المشمولة بالعروض (${offerProducts.length})`
                      : `Eligible Products (${offerProducts.length})`}
                  </h2>
                  {isRouteLoading ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
                      {Array.from({length: 5}).map((_, i) => (
                        <SkeletonCard key={i} />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
                      {offerProducts.map((p) => (
                        <ProductCard key={p.id} product={p} />
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* 2. DISCOUNTS */}
      {section === 'discounts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-semibold text-[#536878] tabular-nums">
              {isRtl
                ? `${discountedProducts.length} منتج بتخفيض فعلي`
                : `${discountedProducts.length} discounted products`}
            </p>
            {discountedProducts.length > 0 && (
              <select
                value={discountSort}
                onChange={(e) => setDiscountSort(e.target.value as typeof discountSort)}
                aria-label={isRtl ? 'ترتيب التخفيضات' : 'Sort discounts'}
                className="h-9 px-3 rounded-lg bg-white border border-[#DCE6EC] text-xs font-semibold text-[#1E3140]"
              >
                <option value="discount">{isRtl ? 'الأعلى خصماً' : 'Highest Discount'}</option>
                <option value="price-asc">{isRtl ? 'السعر: الأقل أولاً' : 'Price: Low to High'}</option>
                <option value="price-desc">{isRtl ? 'السعر: الأعلى أولاً' : 'Price: High to Low'}</option>
                <option value="popular">{isRtl ? 'الأكثر مبيعاً' : 'Popular'}</option>
              </select>
            )}
          </div>

          {isRouteLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
              {Array.from({length: 6}).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          ) : discountedProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2EBF0] p-10 text-center space-y-2.5">
              <p className="text-base font-bold text-[#1E3140]">
                {isRtl ? 'لا توجد تخفيضات أسعار حالياً' : 'No discounted items right now'}
              </p>
              <p className="text-xs sm:text-sm text-[#6C808F]">
                {isRtl
                  ? 'لا توجد منتجات بسعر مخفض في الوقت الحالي. تصفح العروض الأخرى أو الكتالوج الكامل.'
                  : 'There are currently no products with active price reductions.'}
              </p>
              <button
                type="button"
                onClick={() => navigateCustomer('shop')}
                className="btn-press mt-2 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] text-white text-sm font-bold"
              >
                {isRtl ? 'تصفح الكتالوج' : 'Browse Catalog'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
              {discountedProducts.map(({product}) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. BUNDLES */}
      {section === 'bundles' && (
        <div className="space-y-4">
          {bundlePromos.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2EBF0] p-10 text-center space-y-2.5">
              <p className="text-base font-bold text-[#1E3140]">
                {isRtl ? 'لا توجد باقات متاحة حالياً' : 'No bundles available right now'}
              </p>
              <p className="text-xs sm:text-sm text-[#6C808F]">
                {isRtl
                  ? 'ستظهر الباقات والمجموعات هنا تلقائياً بمجرد تفعيلها من إدارة الصيدلية.'
                  : 'Active bundles configured by the pharmacy will appear here automatically.'}
              </p>
              <button
                type="button"
                onClick={() => navigateCustomer('offers')}
                className="btn-press mt-2 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] text-white text-sm font-bold"
              >
                {isRtl ? 'استعراض العروض النشطة' : 'View Active Offers'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {bundlePromos.map((bundle) => {
                const items = (bundle.productIds || [])
                  .map((id) => activeProducts.find((p) => p.id === id))
                  .filter((p): p is NonNullable<typeof p> => Boolean(p));
                if (items.length === 0) return null;

                const originalSum = items.reduce((s, p) => s + p.price, 0);
                const resolvedSum = items.reduce(
                  (s, p) => s + resolveProductPrice(p, promotions).finalPrice,
                  0,
                );
                const targetPrice =
                  bundle.bundlePrice && bundle.bundlePrice > 0
                    ? bundle.bundlePrice
                    : bundle.discountType === 'percent'
                    ? Number((resolvedSum * (1 - bundle.discountValue / 100)).toFixed(2))
                    : Math.max(0, Number((resolvedSum - bundle.discountValue).toFixed(2)));
                const savings = Math.max(0, Number((originalSum - targetPrice).toFixed(2)));

                return (
                  <div
                    key={bundle.id}
                    className="bg-white rounded-2xl border border-[#E2EBF0] p-4 sm:p-5 flex flex-col gap-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-extrabold text-[#1E3140]">
                          {isRtl ? bundle.nameAr : bundle.nameEn}
                        </h2>
                        <p className="text-xs text-[#536878] mt-1 leading-relaxed">
                          {isRtl ? bundle.descriptionAr : bundle.descriptionEn || bundle.descriptionAr}
                        </p>
                      </div>
                      {bundle.endDate && (
                        <span className="text-[11px] text-[#6C808F] whitespace-nowrap tabular-nums">
                          {isRtl ? `حتى ${bundle.endDate}` : `Until ${bundle.endDate}`}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {items.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => navigateCustomer('product', {productId: p.id})}
                          className="bg-[#F5F8FA] rounded-xl border border-[#EBF1F5] hover:border-[#1E7581]/50 p-2 text-start transition-colors"
                        >
                          <div className="aspect-square max-h-[104px] mx-auto rounded-lg overflow-hidden p-1 mb-1.5 flex items-center justify-center">
                            <ProductImage
                              src={p.image}
                              alt={isRtl ? p.nameAr : p.nameEn}
                              fit="contain"
                              className="w-full h-full"
                            />
                          </div>
                          <p className="text-[11px] font-bold text-[#1E3140] line-clamp-2 leading-tight">
                            {isRtl ? p.nameAr : p.nameEn}
                          </p>
                        </button>
                      ))}
                    </div>

                    <div className="mt-auto pt-3 border-t border-[#EFF4F7] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-col leading-tight">
                        <div className="flex items-baseline gap-2">
                          <span className="text-lg font-extrabold text-[#1E7581] tabular-nums">
                            {cur(targetPrice)}
                          </span>
                          {originalSum > targetPrice && (
                            <span className="text-xs text-[#879AA8] line-through tabular-nums">
                              {cur(originalSum)}
                            </span>
                          )}
                        </div>
                        {savings > 0 && (
                          <span className="text-[11px] font-bold text-[#267E66] tabular-nums">
                            {isRtl ? `توفر ${cur(savings)}` : `Save ${cur(savings)}`}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) =>
                          addBundleToCart(
                            items.map((i) => i.id),
                            bundle.nameAr,
                            e.currentTarget,
                          )
                        }
                        className="btn-press inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#1E7581] hover:bg-[#18606A] text-white text-xs sm:text-sm font-bold whitespace-nowrap"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>{isRtl ? 'إضافة الباقة للسلة' : 'Add Bundle'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. EVENTS & SEASONAL CAMPAIGNS */}
      {section === 'events' && (
        <div className="space-y-6">
          {/* Loyalty seasonal announcement when configured */}
          {loyaltyConfig.enabled && loyaltyConfig.seasonalMessageAr && (
            <div className="rounded-2xl bg-[#EEF2FA] border border-[#DCE4F2] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#4A6590] text-white flex items-center justify-center shrink-0">
                  <Sparkles className="w-4.5 h-4.5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3E567C]">
                    {isRtl ? 'رسالة الموسم ونقاط الهدايا' : 'Seasonal Gift Points Note'}
                  </p>
                  <p className="text-sm font-semibold text-[#1E3140] mt-0.5">
                    {loyaltyConfig.seasonalMessageAr}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigateCustomer('account')}
                className="btn-press px-3.5 py-2 rounded-xl bg-white border border-[#CED9EC] text-xs font-bold text-[#3E567C] whitespace-nowrap"
              >
                {isRtl ? 'عرض نقاط الهدايا' : 'View Gift Points'}
              </button>
            </div>
          )}

          {/* Active seasonal campaign promotions */}
          {seasonalPromos.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm sm:text-base font-extrabold text-[#1E3140]">
                {isRtl
                  ? `الحملات الموسمية النشطة (${seasonalPromos.length})`
                  : `Seasonal Campaigns (${seasonalPromos.length})`}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {seasonalPromos.map((promo, idx) => (
                  <div
                    key={promo.id}
                    className="rounded-2xl border border-[#E2EBF0] p-4 flex flex-col gap-2"
                    style={{
                      backgroundColor: idx % 2 === 0 ? '#F2F7FA' : '#EDF6F2',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#267E66] tabular-nums">
                        {formatPromoBenefit(promo)}
                      </span>
                      {promo.endDate && (
                        <span className="text-[#536878] tabular-nums">
                          {isRtl ? `حتى ${promo.endDate}` : `Until ${promo.endDate}`}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-extrabold text-[#1E3140]">
                      {isRtl ? promo.nameAr : promo.nameEn}
                    </h3>
                    <p className="text-xs text-[#536878] leading-relaxed flex-1">
                      {isRtl ? promo.descriptionAr : promo.descriptionEn || promo.descriptionAr}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateCustomer('discounts')}
                      className="mt-1 self-start text-xs font-bold text-[#1D6F8A] hover:underline"
                    >
                      {isRtl ? 'عرض المنتجات المخفضة' : 'Browse Discounted Items'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Active promotional banners (existing real banner announcements) */}
          {activeEventBanners.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm sm:text-base font-extrabold text-[#1E3140]">
                {isRtl ? 'الحملات والإعلانات الحالية' : 'Current Campaigns'}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeEventBanners.map((banner) => (
                  <button
                    key={banner.id}
                    type="button"
                    onClick={() => handleBannerNavigate(banner)}
                    className="btn-press text-start bg-white rounded-2xl border border-[#E2EBF0] hover:border-[#4A6590]/50 overflow-hidden flex flex-col sm:flex-row transition-all"
                  >
                    {banner.image && (
                      <div className="sm:w-36 h-32 sm:h-auto shrink-0 bg-[#F5F8FA] overflow-hidden">
                        <ProductImage
                          src={banner.image}
                          alt={isRtl ? banner.titleAr : banner.titleEn}
                          className="w-full h-full"
                        />
                      </div>
                    )}
                    <div className="p-4 flex flex-col justify-center gap-1.5 min-w-0">
                      <h3 className="text-sm font-extrabold text-[#1E3140] leading-snug">
                        {isRtl ? banner.titleAr : banner.titleEn}
                      </h3>
                      <p className="text-xs text-[#536878] line-clamp-2 leading-relaxed">
                        {isRtl ? banner.subtitleAr : banner.subtitleEn}
                      </p>
                      <span className="mt-1 text-xs font-bold text-[#1D6F8A]">
                        {isRtl ? banner.ctaLabelAr : banner.ctaLabelEn}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Honest empty state if no seasonal campaigns, banners, or loyalty message exist */}
          {seasonalPromos.length === 0 &&
            activeEventBanners.length === 0 &&
            !(loyaltyConfig.enabled && loyaltyConfig.seasonalMessageAr) && (
              <div className="bg-white rounded-2xl border border-[#E2EBF0] p-10 text-center space-y-2.5">
                <p className="text-base font-bold text-[#1E3140]">
                  {isRtl ? 'لا توجد فعاليات أو حملات موسمية حالياً' : 'No active events or campaigns'}
                </p>
                <p className="text-xs sm:text-sm text-[#6C808F]">
                  {isRtl
                    ? 'ستظهر هنا الحملات الموسمية والإعلانات النشطة عند إضافتها من لوحة الإدارة.'
                    : 'Seasonal campaigns and active announcements will appear here once configured.'}
                </p>
                <button
                  type="button"
                  onClick={() => navigateCustomer('home')}
                  className="btn-press mt-2 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] text-white text-sm font-bold"
                >
                  {isRtl ? 'العودة للرئيسية' : 'Back to Home'}
                </button>
              </div>
            )}
        </div>
      )}
    </div>
  );
}
