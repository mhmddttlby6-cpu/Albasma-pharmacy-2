import React, {useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  LayoutGrid,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {StorefrontSectionKey, ProductAudienceFilter} from '../../types/pharmacy';
import {searchAndRankProducts, SUGGESTED_SEARCH_QUERIES} from '../../utils/arabicSearch';
import {useAutoCarousel} from '../../hooks/useAutoCarousel';
import {useSwipeGuidance} from '../../hooks/useSwipeGuidance';
import {formatCurrency} from '../../utils/format';
import {
  isPricePubliclyVisible,
  PRICE_ON_INQUIRY_AR,
  PRICE_ON_INQUIRY_EN,
  PRODUCT_AUDIENCE_FILTERS,
  productMatchesAudienceFilter,
} from '../../utils/productMeta';
import {getVisualElementStyle} from '../../utils/visualEditor';
import {resolveProductPrice} from '../../utils/promotionsEngine';
import {AudienceFilterBar} from '../../components/AudienceFilterBar';
import {ProductCard} from '../../components/ProductCard';
import {CategoryImage, ProductImage, SkeletonCard} from '../../components/Shared';
import {TopPromoCarousel} from '../../components/TopPromoCarousel';
import {PharmacistContactBar} from '../../components/PharmacistContactBar';
import {DEFAULT_STOREFRONT_CONFIG} from '../../data/seedData';

const MATCH_REASON_LABELS = {
  name: 'اسم المنتج',
  description: 'الوصف',
  category: 'القسم',
  attributes: 'المواصفات',
  keywords: 'كلمة بحث',
} as const;

const CAROUSEL_ITEM_LIMIT = 14;

export function HomePage() {
  const {
    locale,
    categories,
    brands,
    products,
    promotions,
    settings,
    storefrontConfig,
    visualPublished,
    navigateCustomer,
    isRouteLoading,
    remoteSync,
    refreshPublicCatalog,
  } = usePharmacy();

  const [searchTerm, setSearchTerm] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedAudience, setSelectedAudience] = useState<ProductAudienceFilter | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const categoriesTrackRef = useRef<HTMLDivElement | null>(null);
  const featuredTrackRef = useRef<HTMLDivElement | null>(null);
  const discountsTrackRef = useRef<HTMLDivElement | null>(null);
  const newArrivalsTrackRef = useRef<HTMLDivElement | null>(null);
  const brandsTrackRef = useRef<HTMLDivElement | null>(null);

  const isRtl = locale === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);
  const cfg = storefrontConfig || DEFAULT_STOREFRONT_CONFIG;

  const {guidanceClass: categoriesGuidance} = useSwipeGuidance(
    categoriesTrackRef,
    isRtl,
    true,
    categories.length,
  );
  const {guidanceClass: featuredGuidance} = useSwipeGuidance(
    featuredTrackRef,
    isRtl,
    cfg.featuredLayout !== 'grid',
    products.length,
  );
  const {guidanceClass: discountsGuidance} = useSwipeGuidance(
    discountsTrackRef,
    isRtl,
    true,
    products.length,
  );
  const {guidanceClass: newArrivalsGuidance} = useSwipeGuidance(
    newArrivalsTrackRef,
    isRtl,
    true,
    products.length,
  );
  const {guidanceClass: brandsGuidance} = useSwipeGuidance(
    brandsTrackRef,
    isRtl,
    true,
    brands.length,
  );

  const allActiveProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const audienceMatches = useMemo(
    () =>
      selectedAudience
        ? allActiveProducts.filter((p) => productMatchesAudienceFilter(p, selectedAudience))
        : [],
    [allActiveProducts, selectedAudience],
  );
  const audienceRemaining = useMemo(
    () =>
      selectedAudience
        ? allActiveProducts.filter((p) => !productMatchesAudienceFilter(p, selectedAudience))
        : [],
    [allActiveProducts, selectedAudience],
  );
  const activeAudienceLabel = selectedAudience
    ? PRODUCT_AUDIENCE_FILTERS.find((f) => f.id === selectedAudience)?.[isRtl ? 'labelAr' : 'labelEn'] || ''
    : '';
  const activeCategories = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.order - b.order),
    [categories],
  );

  // Featured products: respects explicit storefrontConfig.featuredProductIds first, then product.featured flag, then falls back to active products
  const featuredProducts = useMemo(() => {
    const manualIds = Array.isArray(cfg.featuredProductIds) ? cfg.featuredProductIds : [];
    if (manualIds.length > 0) {
      const byId = new Map(allActiveProducts.map((p) => [p.id, p]));
      const picked = manualIds
        .map((id) => byId.get(id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));
      if (picked.length > 0) return picked.slice(0, CAROUSEL_ITEM_LIMIT);
    }
    const flagged = allActiveProducts.filter((p) => p.featured);
    if (flagged.length > 0) return flagged.slice(0, CAROUSEL_ITEM_LIMIT);
    return allActiveProducts.slice(0, CAROUSEL_ITEM_LIMIT);
  }, [allActiveProducts, cfg.featuredProductIds]);

  // Discounted products carousel: strictly genuine discounts resolved by promotionsEngine
  const discountedProducts = useMemo(
    () =>
      allActiveProducts
        .filter((p) => resolveProductPrice(p, promotions).discountAmount > 0)
        .sort(
          (a, b) =>
            resolveProductPrice(b, promotions).discountPercent -
            resolveProductPrice(a, promotions).discountPercent,
        )
        .slice(0, CAROUSEL_ITEM_LIMIT),
    [allActiveProducts, promotions],
  );

  // New arrivals carousel: strictly genuine flags or valid parseable createdAt dates
  const newArrivalProducts = useMemo(() => {
    const eligible = allActiveProducts
      .map((p) => {
        const parsedTime = p.createdAt ? Date.parse(p.createdAt) : Number.NaN;
        const hasValidDate = Number.isFinite(parsedTime);
        return {
          product: p,
          hasValidDate,
          timestamp: hasValidDate ? parsedTime : -1,
          isRecentlyAdded: Boolean(p.recentlyAdded),
        };
      })
      .filter((entry) => entry.isRecentlyAdded || entry.hasValidDate);

    eligible.sort((a, b) => {
      if (a.hasValidDate && b.hasValidDate) return b.timestamp - a.timestamp;
      if (a.hasValidDate !== b.hasValidDate) return a.hasValidDate ? -1 : 1;
      return 0;
    });

    return eligible.slice(0, CAROUSEL_ITEM_LIMIT).map((entry) => entry.product);
  }, [allActiveProducts]);

  // Active brands for homepage image-based cards section
  const activeBrands = useMemo(
    () => brands.filter((b) => b.active).sort((a, b) => Number(b.featured) - Number(a.featured)),
    [brands],
  );

  const autoplayEnabled = cfg.carouselAutoplay !== false;
  const baseInterval = Math.max(1800, cfg.carouselIntervalMs || 3600);

  useAutoCarousel(featuredTrackRef, {
    isRtl,
    intervalMs: baseInterval,
    enabled: autoplayEnabled && cfg.featuredLayout !== 'grid' && featuredProducts.length > 1,
  });
  useAutoCarousel(discountsTrackRef, {
    isRtl,
    intervalMs: Math.max(2000, baseInterval - 400),
    enabled: autoplayEnabled && discountedProducts.length > 1,
  });
  useAutoCarousel(newArrivalsTrackRef, {
    isRtl,
    intervalMs: baseInterval + 300,
    enabled: autoplayEnabled && newArrivalProducts.length > 1,
  });
  useAutoCarousel(brandsTrackRef, {
    isRtl,
    intervalMs: baseInterval + 700,
    enabled: autoplayEnabled && activeBrands.length > 1,
  });

  const liveSearchResults = useMemo(() => {
    if (!searchTerm.trim()) return [];
    return searchAndRankProducts(products, categories, searchTerm, {
      onlyActive: true,
      shoppingMode: 'all',
    }).slice(0, 7);
  }, [products, categories, searchTerm]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    navigateCustomer('shop', {filter: {search: searchTerm.trim()}});
  };

  const publishedOrder = visualPublished?.sectionOrder || [];
  const baseOrder: StorefrontSectionKey[] =
    Array.isArray(cfg.sectionOrder) && cfg.sectionOrder.length > 0
      ? cfg.sectionOrder
      : DEFAULT_STOREFRONT_CONFIG.sectionOrder;
  const sectionOrder: StorefrontSectionKey[] =
    publishedOrder.length > 0
      ? [
          ...(publishedOrder.filter((k) => baseOrder.includes(k as StorefrontSectionKey)) as StorefrontSectionKey[]),
          ...baseOrder.filter((k) => !publishedOrder.includes(k)),
        ]
      : baseOrder;

  const visualElements = visualPublished?.elements || {};
  const isElementHidden = (id: string) => Boolean(visualElements[id]?.hidden || visualElements[id]?.deleted);
  const getElText = (id: string, fallback: string) => visualElements[id]?.text?.trim() || fallback;

  const isVisible = (key: StorefrontSectionKey) =>
    cfg.sectionVisibility?.[key] !== false && !isElementHidden(`section-${key}`);

  const headingStyle = {
    fontSize: `${Math.max(16, Math.min(34, cfg.headingSizePx || 22))}px`,
  };
  const sectionPadStyle = {
    paddingTop: `${Math.max(8, Math.min(48, cfg.sectionPaddingYPx || 20))}px`,
    paddingBottom: `${Math.max(4, Math.min(32, Math.round((cfg.sectionPaddingYPx || 20) * 0.4)))}px`,
  };

  const mobileGridColsClass = cfg.featuredMobileCols === 2 ? 'grid-cols-2' : 'grid-cols-3';
  const desktopGridColsClass =
    cfg.featuredDesktopCols === 4
      ? 'lg:grid-cols-4'
      : cfg.featuredDesktopCols === 6
      ? 'lg:grid-cols-6'
      : 'lg:grid-cols-5';

  const cardWidthStyle = {width: `${Math.max(126, Math.min(240, cfg.productCardWidthPx || 168))}px`};

  const renderSection = (key: StorefrontSectionKey) => {
    if (!isVisible(key)) return null;

    switch (key) {
      case 'quick_contact':
        return <PharmacistContactBar key={key} />;

      case 'promo_carousel':
        return <TopPromoCarousel key={key} />;

      case 'categories':
        return (
          <section
            key={key}
            className="bg-white border-y border-[#E2EBF0] mt-2"
            aria-label={isRtl ? cfg.categoriesHeadingAr : cfg.categoriesHeadingEn}
          >
            <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-extrabold text-[#1E3140] leading-tight" style={headingStyle}>
                  {isRtl ? cfg.categoriesHeadingAr || 'الأقسام الرئيسية' : cfg.categoriesHeadingEn || 'Categories'}
                </h2>
                <button
                  type="button"
                  onClick={() => navigateCustomer('shop')}
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[var(--theme-primary)] hover:underline whitespace-nowrap shrink-0"
                >
                  <span>{isRtl ? 'كل المنتجات' : 'All Products'}</span>
                  <ArrowIcon className="w-4 h-4" />
                </button>
              </div>

              <div
                ref={categoriesTrackRef}
                className={`flex flex-nowrap items-start gap-3 sm:gap-5 overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain pb-0.5 ${categoriesGuidance}`}
              >
                <button
                  type="button"
                  onClick={() => navigateCustomer('shop')}
                  className="btn-press group flex flex-col items-center gap-1.5 shrink-0 focus-visible:outline-none"
                  style={{width: `${Math.max(64, Math.min(120, cfg.categoryCardWidthPx || 78))}px`}}
                >
                  <div
                    className="rounded-2xl flex items-center justify-center transition-all border bg-[var(--theme-soft)] text-[var(--theme-primary)] border-[var(--theme-primary)]/25 group-hover:border-[var(--theme-primary)]"
                    style={{
                      width: `${Math.max(44, Math.min(84, cfg.categoryIconSizePx || 58))}px`,
                      height: `${Math.max(44, Math.min(84, cfg.categoryIconSizePx || 58))}px`,
                    }}
                  >
                    <LayoutGrid className="w-6 h-6" />
                  </div>
                  <span className="text-xs sm:text-[13px] font-bold text-[#1E3140] leading-tight text-center line-clamp-1">
                    {isRtl ? 'الكل' : 'All'}
                  </span>
                </button>

                {activeCategories.length === 0 ? (
                  <div className="flex items-center px-2 h-14 text-xs sm:text-sm text-[#6C808F] whitespace-nowrap">
                    {isRtl ? 'لا توجد أقسام مضافة حالياً' : 'No categories added yet'}
                  </div>
                ) : (
                  activeCategories.map((cat) => {
                    const catName = isRtl ? cat.nameAr || cat.nameEn : cat.nameEn || cat.nameAr;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => navigateCustomer('category', {categoryId: cat.id})}
                        className="btn-press group flex flex-col items-center gap-1.5 shrink-0 focus-visible:outline-none"
                        style={{width: `${Math.max(64, Math.min(120, cfg.categoryCardWidthPx || 78))}px`}}
                      >
                        <div className="rounded-2xl p-0.5 transition-all border-2 border-transparent group-hover:border-[var(--theme-primary)]/45">
                          <CategoryImage
                            src={cat.image}
                            alt={catName}
                            iconName={cat.iconName}
                            accentTone={cat.accentTone}
                            className="rounded-[14px]"
                            iconClassName="w-6 h-6"
                            style={{
                              width: `${Math.max(44, Math.min(84, cfg.categoryIconSizePx || 58))}px`,
                              height: `${Math.max(44, Math.min(84, cfg.categoryIconSizePx || 58))}px`,
                            }}
                          />
                        </div>
                        <span className="text-xs sm:text-[13px] font-bold text-[#354B5C] leading-tight text-center line-clamp-2 w-full">
                          {catName}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </section>
        );

      case 'featured_products':
        return (
          <section
            key={key}
            className="max-w-7xl mx-auto px-2.5 sm:px-6"
            style={sectionPadStyle}
            aria-label={isRtl ? cfg.featuredHeadingAr : cfg.featuredHeadingEn}
          >
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div className="min-w-0 flex items-baseline gap-2">
                <h1
                  data-visual-id="home-featured-heading"
                  className="font-extrabold text-[#1E3140] truncate leading-tight"
                  style={{...headingStyle, ...getVisualElementStyle(visualElements['home-featured-heading'])}}
                >
                  {getElText(
                    'home-featured-heading',
                    isRtl ? cfg.featuredHeadingAr || 'المنتجات المميزة' : cfg.featuredHeadingEn || 'Featured Products',
                  )}
                </h1>
                <span className="text-xs sm:text-sm text-[#6C808F] font-semibold tabular-nums shrink-0">
                  ({allActiveProducts.length})
                </span>
              </div>
              <button
                type="button"
                data-visual-id="home-view-all-btn"
                onClick={() => navigateCustomer('shop')}
                style={getVisualElementStyle(visualElements['home-view-all-btn'])}
                className="btn-press inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[var(--theme-primary)] hover:underline whitespace-nowrap shrink-0"
              >
                <span>
                  {getElText(
                    'home-view-all-btn',
                    isRtl ? cfg.viewAllProductsLabelAr || 'عرض جميع المنتجات' : cfg.viewAllProductsLabelEn || 'View All Products',
                  )}
                </span>
                <ArrowIcon className="w-4 h-4" />
              </button>
            </div>

            {isRouteLoading || (remoteSync.catalogStatus === 'loading' && allActiveProducts.length === 0) ? (
              <div className="flex flex-nowrap gap-2.5 overflow-hidden">
                {Array.from({length: 5}).map((_, i) => (
                  <div key={i} className="w-[144px] sm:w-[168px] shrink-0">
                    <SkeletonCard />
                  </div>
                ))}
              </div>
            ) : featuredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2EBF0] p-8 text-center space-y-2.5">
                <p className="text-sm sm:text-base font-bold text-[#1E3140]">
                  {remoteSync.catalogStatus === 'error'
                    ? isRtl
                      ? 'تعذّر تحميل المنتجات من الخادم حالياً'
                      : 'Could not load products from the server'
                    : remoteSync.catalogStatus === 'unavailable'
                    ? isRtl
                      ? 'تعذّر الاتصال بواجهة المتجر (/api/catalog) في بيئة الاستضافة الحالية'
                      : 'Catalog API (/api/catalog) is unavailable on this host'
                    : isRtl
                    ? 'لا توجد منتجات متوفرة حالياً'
                    : 'No products available yet'}
                </p>
                <p className="text-xs text-[#6C808F]">
                  {remoteSync.catalogStatus === 'error'
                    ? remoteSync.error ||
                      (isRtl
                        ? 'تحقق من الاتصال بالإنترنت أو حاول إعادة تحميل الكتالوج.'
                        : 'Please check your connection and retry loading the catalog.')
                    : remoteSync.catalogStatus === 'unavailable'
                    ? isRtl
                      ? 'يجب فتح المتجر عبر استضافة Cloudflare Worker المربوطة بـ Google Apps Script لعرض المنتجات الحية.'
                      : 'Open the storefront via the Cloudflare Worker connected to Google Apps Script to load live products.'
                    : isRtl
                    ? 'ستظهر المنتجات الحقيقية هنا فور إضافتها من لوحة الإدارة أو مزامنة البيانات.'
                    : 'Products will appear here once added from the admin dashboard or synced from Google Sheets.'}
                </p>
                {(remoteSync.catalogStatus === 'error' || remoteSync.catalogStatus === 'unavailable') && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => void refreshPublicCatalog()}
                      className="btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-xs font-bold text-white"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isRtl ? 'إعادة المحاولة' : 'Retry'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {cfg.featuredLayout === 'grid' ? (
                  <div className={`grid ${mobileGridColsClass} sm:grid-cols-3 md:grid-cols-4 ${desktopGridColsClass} gap-2 sm:gap-3`}>
                    {featuredProducts.map((p) => (
                      <ProductCard key={p.id} product={p} compact />
                    ))}
                  </div>
                ) : (
                  <div
                    ref={featuredTrackRef}
                    className={`flex flex-nowrap gap-2 sm:gap-3 overflow-x-auto no-scrollbar snap-x snap-proximity touch-pan-x overscroll-x-contain scroll-smooth pb-2 ${featuredGuidance}`}
                  >
                    {featuredProducts.map((p) => (
                      <div key={p.id} className="shrink-0 snap-start" style={cardWidthStyle}>
                        <ProductCard product={p} compact />
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => navigateCustomer('shop')}
                    className="btn-press inline-flex items-center justify-center gap-2 min-w-[200px] px-7 py-2.5 rounded-xl text-white text-sm font-bold shadow-xs"
                    style={{
                      backgroundColor: 'var(--sf-btn-bg, var(--theme-primary))',
                      color: 'var(--sf-btn-text, #FFFFFF)',
                      minHeight: `${Math.max(38, cfg.buttonHeightPx || 42)}px`,
                    }}
                  >
                    <span>
                      {isRtl
                        ? cfg.viewAllProductsLabelAr || 'عرض جميع المنتجات'
                        : cfg.viewAllProductsLabelEn || 'View All Products'}
                    </span>
                    <ArrowIcon className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </section>
        );

      case 'discounted_products':
        if (discountedProducts.length === 0) return null;
        return (
          <section
            key={key}
            className="max-w-7xl mx-auto px-2.5 sm:px-6"
            style={sectionPadStyle}
            aria-label={isRtl ? cfg.discountedHeadingAr : cfg.discountedHeadingEn}
          >
            <div className="flex items-center justify-between gap-3 mb-3.5">
              <h2 className="font-extrabold text-[#1E3140] leading-tight" style={headingStyle}>
                {isRtl ? cfg.discountedHeadingAr || 'المنتجات المخفضة' : cfg.discountedHeadingEn || 'Discounted Products'}
              </h2>
              <button
                type="button"
                onClick={() => navigateCustomer('discounts')}
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[var(--theme-accent)] hover:underline whitespace-nowrap shrink-0"
              >
                <span>{isRtl ? 'عرض الكل' : 'View All'}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>
            </div>
            <div
              ref={discountsTrackRef}
              className={`flex flex-nowrap gap-2 sm:gap-3 overflow-x-auto no-scrollbar snap-x snap-proximity touch-pan-x overscroll-x-contain scroll-smooth pb-2 ${discountsGuidance}`}
            >
              {discountedProducts.map((p) => (
                <div key={p.id} className="shrink-0 snap-start" style={cardWidthStyle}>
                  <ProductCard product={p} compact />
                </div>
              ))}
            </div>
          </section>
        );

      case 'new_arrivals':
        if (newArrivalProducts.length === 0) return null;
        return (
          <section
            key={key}
            className="max-w-7xl mx-auto px-2.5 sm:px-6"
            style={sectionPadStyle}
            aria-label={isRtl ? cfg.newArrivalsHeadingAr : cfg.newArrivalsHeadingEn}
          >
            <div className="flex items-center justify-between gap-3 mb-3.5">
              <h2 className="font-extrabold text-[#1E3140] leading-tight" style={headingStyle}>
                {isRtl ? cfg.newArrivalsHeadingAr || 'وصل حديثاً' : cfg.newArrivalsHeadingEn || 'New Arrivals'}
              </h2>
              <button
                type="button"
                onClick={() => navigateCustomer('shop', {filter: {sort: 'newest'}})}
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[var(--theme-primary)] hover:underline whitespace-nowrap shrink-0"
              >
                <span>{isRtl ? 'عرض الكل' : 'View All'}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>
            </div>
            <div
              ref={newArrivalsTrackRef}
              className={`flex flex-nowrap gap-2 sm:gap-3 overflow-x-auto no-scrollbar snap-x snap-proximity touch-pan-x overscroll-x-contain scroll-smooth pb-2 ${newArrivalsGuidance}`}
            >
              {newArrivalProducts.map((p) => (
                <div key={p.id} className="shrink-0 snap-start" style={cardWidthStyle}>
                  <ProductCard product={p} compact />
                </div>
              ))}
            </div>
          </section>
        );

      case 'brands':
        if (activeBrands.length === 0) return null;
        return (
          <section
            key={key}
            className="bg-white border-y border-[#E2EBF0] mt-5 py-6 sm:py-8"
            aria-label={isRtl ? cfg.brandsHeadingAr : cfg.brandsHeadingEn}
          >
            <div className="max-w-7xl mx-auto px-2.5 sm:px-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="font-extrabold text-[#1E3140] leading-tight" style={headingStyle}>
                  {isRtl ? cfg.brandsHeadingAr || 'العلامات التجارية' : cfg.brandsHeadingEn || 'Brands'}
                </h2>
                <button
                  type="button"
                  onClick={() => navigateCustomer('brands')}
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[var(--theme-primary)] hover:underline whitespace-nowrap shrink-0"
                >
                  <span>{isRtl ? 'جميع العلامات' : 'All Brands'}</span>
                  <ArrowIcon className="w-4 h-4" />
                </button>
              </div>
              <div
                ref={brandsTrackRef}
                className={`flex flex-nowrap gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar snap-x snap-proximity touch-pan-x overscroll-x-contain scroll-smooth pb-1.5 ${brandsGuidance}`}
              >
                {activeBrands.slice(0, 12).map((brand) => {
                  const displayName = isRtl ? brand.nameAr || brand.name : brand.name || brand.nameAr;
                  return (
                    <button
                      key={brand.id}
                      type="button"
                      onClick={() => navigateCustomer('brand', {brandId: brand.id})}
                      aria-label={displayName}
                      className="btn-press group relative w-[154px] sm:w-[196px] lg:w-[210px] shrink-0 snap-start aspect-[16/10] rounded-xl overflow-hidden border border-[#DCE7EE] bg-gradient-to-br from-[#EAF3F8] to-[#DCEBF2] text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)]"
                    >
                      {brand.logo ? (
                        <img
                          src={brand.logo}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#1D6F8A]/15 via-[#E6F4EF] to-[#DCEBF2]" />
                      )}
                      <div className="absolute inset-x-0 bottom-0 px-2.5 sm:px-3 py-1.5 sm:py-2 bg-[#0F2433]/55 backdrop-blur-[4px] border-t border-white/15">
                        <span className="block text-xs sm:text-sm font-extrabold text-white leading-tight line-clamp-1 drop-shadow-xs">
                          {displayName}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'trust_strip':
        return (
          <section key={key} className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-7 pb-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 bg-white rounded-2xl border border-[#E2EBF0] p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{backgroundColor: 'var(--theme-soft)', color: 'var(--theme-primary)'}}
                >
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[15px] sm:text-base font-extrabold text-[#1E3140]">
                    {isRtl ? 'موقع الصيدلية' : 'Location'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#536878] mt-0.5">
                    {settings.address}، {settings.city}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{backgroundColor: 'var(--theme-accent-soft)', color: 'var(--theme-accent)'}}
                >
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[15px] sm:text-base font-extrabold text-[#1E3140]">
                    {isRtl ? 'ساعات العمل' : 'Hours'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#536878] mt-0.5">{settings.openingHours}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{backgroundColor: 'var(--theme-soft)', color: 'var(--theme-primary)'}}
                >
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[15px] sm:text-base font-extrabold text-[#1E3140]">
                    {isRtl ? 'تنبيه مهني' : 'Safety Notice'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#536878] mt-0.5">
                    {isRtl
                      ? 'لا يقدم الموقع تشخيصاً أو وصفات علاجية. استشر الصيدلي دائماً.'
                      : 'No diagnosis or dosing advice. Always consult a pharmacist.'}
                  </p>
                </div>
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div>
      {/* Sticky Prominent Search Bar directly under header */}
      <div
        className="sticky z-30 bg-white/95 backdrop-blur-md border-b border-[#E2EBF0]"
        style={{top: `${Math.max(52, Math.min(96, cfg.headerHeightPx || 60))}px`}}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 sm:py-2">
          <div ref={searchBoxRef} className="relative">
            <form onSubmit={handleHeroSearch}>
              <div className="flex items-center bg-[#F4F7FA] border border-[#DCE6EC] focus-within:border-[var(--theme-primary)] focus-within:bg-white focus-within:ring-2 focus-within:ring-[var(--theme-primary)]/15 rounded-full ps-3 pe-1 h-10 sm:h-11 transition-colors">
                <Search className="w-4 h-4 text-[#6C808F] shrink-0" />
                <input
                  type="search"
                  value={searchTerm}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder={
                    isRtl
                      ? cfg.searchPlaceholderAr || 'ابحث عن دواء أو منتج...'
                      : cfg.searchPlaceholderEn || 'Search for a medicine or product...'
                  }
                  aria-label={isRtl ? 'ابحث عن دواء أو منتج' : 'Search products'}
                  className="flex-1 bg-transparent text-sm text-[#1E3140] placeholder:text-[#788D9B] px-2 py-1.5 focus:outline-none min-w-0"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="p-1.5 text-[#6C808F] hover:text-[#1E3140]"
                    aria-label="مسح البحث"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  className="btn-press h-8 px-3.5 sm:px-4 rounded-full bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-xs font-bold whitespace-nowrap shrink-0"
                >
                  {isRtl ? 'بحث' : 'Search'}
                </button>
              </div>
            </form>

            {searchFocused && searchTerm.trim().length > 0 && (
              <div className="animate-modal-pop absolute inset-x-0 top-full mt-2 bg-white rounded-2xl border border-[#E2EBF0] shadow-xl z-40 overflow-hidden">
                {liveSearchResults.length === 0 ? (
                  <div className="p-5 text-center space-y-2">
                    <p className="text-sm font-bold text-[#1E3140]">
                      {isRtl
                        ? `لم نجد منتجات مطابقة لعبارة «${searchTerm}»`
                        : `No matching products for "${searchTerm}"`}
                    </p>
                    <p className="text-xs text-[#6C808F]">
                      {isRtl
                        ? 'جرب كلمة أخرى مثل: فيتامين، بشرة حساسة، واقي شمس، أو قياس الضغط.'
                        : 'Try another keyword such as vitamin, sunscreen, or blood pressure.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#EFF4F7] max-h-[65vh] overflow-y-auto">
                    {liveSearchResults.map(({product, matchedIn}) => {
                      const pricing = resolveProductPrice(product, promotions);
                      return (
                        <button
                          key={product.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setSearchFocused(false);
                            navigateCustomer('product', {productId: product.id});
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-[#F6F9FB] text-start transition-colors"
                        >
                          <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#F5F8FA] p-1 shrink-0">
                            <ProductImage
                              src={product.image}
                              alt={product.nameAr}
                              focal={product.imageFocal}
                              fit="contain"
                              className="w-full h-full"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-[#1E3140] truncate">
                              {isRtl ? product.nameAr : product.nameEn}
                            </p>
                            <p className="text-[11px] text-[#6C808F] truncate">
                              {product.brand} · {isRtl ? `مطابقة في ${MATCH_REASON_LABELS[matchedIn]}` : matchedIn}
                            </p>
                          </div>
                          <span className="text-sm font-extrabold text-[var(--theme-primary)] tabular-nums shrink-0">
                            {isPricePubliclyVisible(product)
                              ? cur(pricing.finalPrice)
                              : isRtl
                              ? PRICE_ON_INQUIRY_AR
                              : PRICE_ON_INQUIRY_EN}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSearchFocused(false);
                        navigateCustomer('shop', {filter: {search: searchTerm.trim()}});
                      }}
                      className="w-full py-2.5 px-4 bg-[#EAF3F7] text-xs font-bold text-[var(--theme-primary)] hover:opacity-90 text-center"
                    >
                      {isRtl
                        ? `عرض كل نتائج البحث عن «${searchTerm}»`
                        : `View all results for "${searchTerm}"`}
                    </button>
                  </div>
                )}
              </div>
            )}

            {searchFocused && !searchTerm.trim() && (
              <div className="animate-modal-pop absolute inset-x-0 top-full mt-2 bg-white rounded-2xl border border-[#E2EBF0] shadow-lg p-3 z-40">
                <p className="text-[11px] font-bold text-[#6C808F] mb-2">
                  {isRtl ? 'عمليات بحث شائعة' : 'Popular searches'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_SEARCH_QUERIES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSearchTerm(q);
                        setSearchFocused(true);
                      }}
                      className="btn-press px-3 py-1.5 rounded-lg bg-[#EFF5F9] hover:bg-[#E2EEF4] text-[#354B5C] hover:text-[var(--theme-primary)] text-xs font-semibold"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Multi-audience customer filter strip (no duplicate products) */}
      <div className="bg-white border-b border-[#E8F0F4]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2">
          <AudienceFilterBar
            selected={selectedAudience}
            onSelect={setSelectedAudience}
            matchCount={selectedAudience ? audienceMatches.length : undefined}
            isRtl={isRtl}
            compact
          />
        </div>
      </div>

      {/* When an audience filter is selected: matching products first, remaining catalog below */}
      {selectedAudience ? (
        <div className="max-w-7xl mx-auto px-2.5 sm:px-6 py-5 space-y-8">
          <section className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#1E3140]">
                {isRtl
                  ? `منتجات ${activeAudienceLabel} (${audienceMatches.length})`
                  : `${activeAudienceLabel} Products (${audienceMatches.length})`}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedAudience(null)}
                className="text-xs sm:text-sm font-bold text-[var(--theme-primary)] hover:underline"
              >
                {isRtl ? 'العودة لكل المنتجات' : 'Back to all products'}
              </button>
            </div>
            {audienceMatches.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2EBF0] p-6 text-center text-sm text-[#536878]">
                {isRtl
                  ? `لا توجد منتجات مصنفة ضمن «${activeAudienceLabel}» حالياً. يمكنك تصفح باقي منتجات المتجر بالأسفل.`
                  : `No products tagged for "${activeAudienceLabel}" yet. Browse the rest of the catalog below.`}
              </div>
            ) : (
              <div className={`grid ${mobileGridColsClass === 'grid-cols-3' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} md:grid-cols-4 ${desktopGridColsClass} gap-2.5 sm:gap-3.5`}>
                {audienceMatches.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            )}
          </section>

          {audienceRemaining.length > 0 && (
            <section className="space-y-3.5 pt-4 border-t border-[#E2EBF0]">
              <h3 className="text-base sm:text-lg font-extrabold text-[#354B5C]">
                {isRtl
                  ? `باقي منتجات المتجر (${audienceRemaining.length})`
                  : `Browse Rest of Catalog (${audienceRemaining.length})`}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
                {audienceRemaining.map((p) => (
                  <ProductCard key={p.id} product={p} compact />
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* Configurable Homepage Sections */
        sectionOrder.map((secKey) => renderSection(secKey))
      )}
    </div>
  );
}
