import React, {useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  MapPin,
  MessageCircle,
  PackageCheck,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  User,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {DEFAULT_MEN_THEME, DEFAULT_WOMEN_THEME, PHARMACY_IMAGES} from '../../data/seedData';
import {useSwipe} from '../../hooks/useSwipe';
import {HomeSectionConfig, ShoppingMode} from '../../types/pharmacy';
import {
  matchesShoppingMode,
  searchAndRankProducts,
  SUGGESTED_SEARCH_QUERIES,
} from '../../utils/arabicSearch';
import {buildWhatsAppLink, formatCurrency} from '../../utils/format';
import {getEffectiveWhatsAppNumber} from '../../utils/whatsapp';
import {getActivePromotions, resolveProductPrice} from '../../utils/promotionsEngine';
import {PharmacyGallery} from '../../components/PharmacyGallery';
import {ProductCard} from '../../components/ProductCard';
import {PromoCarousel} from '../../components/PromoCarousel';
import {CategoryImage, LogoMark, ProductImage, SkeletonCard} from '../../components/Shared';

const MATCH_REASON_LABELS = {
  name: 'اسم المنتج',
  description: 'الوصف',
  category: 'القسم',
  attributes: 'المواصفات',
  keywords: 'كلمة بحث',
} as const;

export function HomePage() {
  const {
    locale,
    shoppingMode,
    setShoppingMode,
    categories,
    brands,
    products,
    promotions,
    homeSections,
    recentlyViewed,
    settings,
    loyaltyConfig,
    navigateCustomer,
    addBundleToCart,
    isRouteLoading,
  } = usePharmacy();

  const [searchTerm, setSearchTerm] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const isRtl = locale === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);

  const menTheme = settings.menTheme || DEFAULT_MEN_THEME;
  const womenTheme = settings.womenTheme || DEFAULT_WOMEN_THEME;
  const logoHeightPx = Math.max(48, Math.min(160, settings.logoSizePx || 88));

  // Products & categories filtered gently by active mode (keeping 'shared' always visible)
  const allActiveProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const modeProducts = useMemo(
    () => allActiveProducts.filter((p) => matchesShoppingMode(p.targetAudience, shoppingMode)),
    [allActiveProducts, shoppingMode],
  );
  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => c.active && matchesShoppingMode(c.targetAudience, shoppingMode))
        .sort((a, b) => a.order - b.order),
    [categories, shoppingMode],
  );
  const featuredBrands = useMemo(
    () => brands.filter((b) => b.active).sort((a, b) => Number(b.featured) - Number(a.featured)),
    [brands],
  );
  const activePromos = useMemo(
    () =>
      getActivePromotions(promotions).filter((p) =>
        matchesShoppingMode(p.targetAudience, shoppingMode),
      ),
    [promotions, shoppingMode],
  );
  const bundlePromos = useMemo(
    () => activePromos.filter((p) => p.type === 'bundle' && (p.productIds?.length || 0) >= 2),
    [activePromos],
  );
  const seasonalPromos = useMemo(
    () =>
      activePromos.filter((p) =>
        ['category_discount', 'brand_discount', 'buy_x_get_y_free', 'multi_unit'].includes(p.type),
      ),
    [activePromos],
  );

  // Instant live Arabic search results across ALL active products
  const liveSearchResults = useMemo(() => {
    if (!searchTerm.trim()) return [];
    return searchAndRankProducts(products, categories, searchTerm, {
      onlyActive: true,
      shoppingMode: 'all',
    }).slice(0, 7);
  }, [products, categories, searchTerm]);

  const orderedSections = useMemo(
    () => [...homeSections].filter((s) => s.visible).sort((a, b) => a.order - b.order),
    [homeSections],
  );

  const handleModeSwipe = useSwipe(
    () => setShoppingMode(isRtl ? 'women' : 'men'),
    () => setShoppingMode(isRtl ? 'men' : 'women'),
  );

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    navigateCustomer('shop', {filter: {search: searchTerm.trim()}});
  };

  const applySuggestedSearch = (q: string) => {
    setSearchTerm(q);
    setSearchFocused(true);
  };

  const whatsappUrl = buildWhatsAppLink(
    getEffectiveWhatsAppNumber(settings.whatsapp),
    isRtl ? `مرحباً، أود الاستفسار من ${settings.nameAr}` : `Hello from ${settings.nameEn}`,
  );

  const modePromoTitle =
    shoppingMode === 'women'
      ? settings.womenPromoTitleAr || womenTheme.subtitleAr
      : settings.menPromoTitleAr || menTheme.subtitleAr;
  const modePromoSubtitle =
    shoppingMode === 'women'
      ? settings.womenPromoSubtitleAr || womenTheme.subtitleAr
      : settings.menPromoSubtitleAr || menTheme.subtitleAr;

  const renderProductList = (
    list: typeof modeProducts,
    style: HomeSectionConfig['displayStyle'],
  ) => {
    if (isRouteLoading) {
      return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {Array.from({length: 4}).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      );
    }
    if (style === 'scroll') {
      return (
        <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory">
          {list.map((p) => (
            <div key={p.id} className="w-[220px] sm:w-[255px] shrink-0 snap-start">
              <ProductCard product={p} />
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
        {list.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    );
  };

  const renderSection = (sec: HomeSectionConfig) => {
    const title = isRtl ? sec.titleAr : sec.titleEn;

    switch (sec.id) {
      case 'main_banner':
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-8">
            <div
              className="theme-transition rounded-2xl border border-[var(--theme-border-tint)] p-4 sm:p-6 lg:p-7 grid grid-cols-1 lg:grid-cols-12 items-center gap-6 lg:gap-8"
              style={{
                background: 'linear-gradient(to left, var(--theme-soft), #FFFFFF 60%, var(--theme-accent-soft))',
              }}
            >
              <div className="lg:col-span-5 space-y-3 text-center lg:text-start order-2 lg:order-1">
                <p className="text-xs font-bold text-[var(--theme-accent)]">
                  {settings.city}
                  <span className="mx-2 opacity-40">·</span>
                  <span>
                    {isRtl
                      ? `توصيل مجاني فوق ${cur(settings.freeDeliveryThreshold)}`
                      : `Free delivery over ${cur(settings.freeDeliveryThreshold)}`}
                  </span>
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1E3140] leading-snug">
                  {modePromoTitle}
                </h2>
                <p className="text-sm sm:text-base text-[#536878] leading-relaxed">{modePromoSubtitle}</p>
                <div className="pt-2 flex flex-wrap justify-center lg:justify-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigateCustomer('shop')}
                    className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-sm font-bold whitespace-nowrap"
                  >
                    <span>{isRtl ? 'تسوق الآن' : 'Shop Now'}</span>
                    <ArrowIcon className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateCustomer('shop', {filter: {onlyOffers: true}})}
                    className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[var(--theme-border-tint)] text-[var(--theme-accent)] text-sm font-bold whitespace-nowrap hover:bg-[var(--theme-accent-soft)]"
                  >
                    <Tag className="w-4 h-4" />
                    <span>{isRtl ? 'العروض والباقات' : 'Offers'}</span>
                  </button>
                  {whatsappUrl ? (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--theme-border-tint)] bg-white hover:bg-[var(--theme-soft)] text-[#1E3140] text-sm font-semibold whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 text-[#1E7A46]" />
                      <span>{isRtl ? 'واتساب' : 'WhatsApp'}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigateCustomer('request')}
                      className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--theme-border-tint)] bg-white hover:bg-[var(--theme-soft)] text-[#1E3140] text-sm font-semibold whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 text-[var(--theme-primary)]" />
                      <span>{isRtl ? 'اطلب منتجاً غير متوفر' : 'Request Item'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 order-1 lg:order-2 w-full">
                <div className="aspect-[16/10] sm:aspect-[16/9] w-full rounded-2xl overflow-hidden border border-[var(--theme-border-tint)] bg-white shadow-sm">
                  <ProductImage
                    src={PHARMACY_IMAGES.hero}
                    alt={isRtl ? settings.nameAr : settings.nameEn}
                    className="w-full h-full"
                  />
                </div>
              </div>
            </div>

            {/* Horizontal swipe/drag gallery directly below the main pharmacy image */}
            <PharmacyGallery />
          </section>
        );

      // Carousel is always pinned directly below the logo & Men/Women mode selector
      case 'carousel':
        return null;

      case 'categories':
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
                {sec.subtitleAr && isRtl && (
                  <p className="text-sm text-[#6C808F] mt-0.5">{sec.subtitleAr}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigateCustomer('shop')}
                className="text-sm font-bold text-[var(--theme-primary)] hover:underline whitespace-nowrap"
              >
                {isRtl ? 'عرض الكل' : 'View All'}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {activeCategories.map((cat) => {
                const count = modeProducts.filter(
                  (p) => p.categoryId === cat.id || p.extraCategoryIds?.includes(cat.id),
                ).length;
                const iconStyle =
                  cat.accentTone === 'mint'
                    ? {backgroundColor: 'var(--theme-accent-soft)', color: 'var(--theme-accent)'}
                    : {backgroundColor: 'var(--theme-soft)', color: 'var(--theme-primary)'};
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => navigateCustomer('shop', {filter: {categoryId: cat.id}})}
                    className="theme-transition btn-press hover-icon-wiggle group text-start bg-white rounded-2xl border border-[var(--theme-border-tint)] hover:border-[var(--theme-primary)]/40 p-4 hover:-translate-y-0.5 hover:shadow-sm flex flex-col gap-2.5"
                  >
                    <CategoryImage
                      src={cat.image}
                      alt={isRtl ? cat.nameAr : cat.nameEn}
                      iconName={cat.iconName}
                      accentTone={cat.accentTone}
                      style={iconStyle}
                      className="theme-transition w-11 h-11 rounded-xl shrink-0"
                      iconClassName="w-5 h-5 wiggle-target"
                    />
                    <div>
                      <h3 className="text-[15px] font-bold text-[#1E3140] group-hover:text-[var(--theme-primary)] transition-colors">
                        {isRtl ? cat.nameAr : cat.nameEn}
                      </h3>
                      <p className="text-xs text-[#6C808F] mt-0.5 tabular-nums">
                        {count} {isRtl ? 'منتج' : 'items'} · {cat.subcategories.length}{' '}
                        {isRtl ? 'تصنيف فرعي' : 'sub'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );

      case 'subcategory_shortcuts': {
        const shortcuts = activeCategories.flatMap((c) =>
          c.subcategories.slice(0, 2).map((s) => ({catId: c.id, sub: s})),
        );
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-7">
            <h2 className="text-sm font-bold text-[#536878] mb-3">{title}</h2>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {shortcuts.map(({catId, sub}) => (
                <button
                  key={`${catId}-${sub.id}`}
                  type="button"
                  onClick={() =>
                    navigateCustomer('shop', {filter: {categoryId: catId, subcategoryId: sub.id}})
                  }
                  className="btn-press px-3.5 py-2 rounded-xl bg-white border border-[var(--theme-border-tint)] hover:border-[var(--theme-primary)] hover:text-[var(--theme-primary)] text-xs font-semibold text-[#354B5C] whitespace-nowrap shrink-0 transition-colors"
                >
                  {isRtl ? sub.nameAr : sub.nameEn}
                </button>
              ))}
            </div>
          </section>
        );
      }

      case 'special_offers': {
        const discounted = modeProducts
          .filter((p) => resolveProductPrice(p, promotions).discountAmount > 0)
          .slice(0, 8);
        if (discounted.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
                {sec.subtitleAr && isRtl && (
                  <p className="text-sm text-[#6C808F] mt-0.5">{sec.subtitleAr}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigateCustomer('shop', {filter: {onlyOffers: true}})}
                className="text-sm font-bold text-[var(--theme-accent)] hover:underline whitespace-nowrap"
              >
                {isRtl ? 'كل العروض' : 'All Offers'}
              </button>
            </div>
            {renderProductList(discounted, sec.displayStyle)}
          </section>
        );
      }

      case 'bundles':
        if (bundlePromos.length === 0) return null;
        return (
          <section id="section-bundles" key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="mb-5">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
              {sec.subtitleAr && isRtl && (
                <p className="text-sm text-[#6C808F] mt-0.5">{sec.subtitleAr}</p>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {bundlePromos.map((bundle) => {
                const items = (bundle.productIds || [])
                  .map((id) => products.find((p) => p.id === id))
                  .filter((p): p is NonNullable<typeof p> => Boolean(p));
                const origSum = items.reduce((s, p) => s + p.price, 0);
                const bundlePrice = bundle.bundlePrice || Math.max(0, origSum - bundle.discountValue);
                return (
                  <div
                    key={bundle.id}
                    className="theme-transition rounded-2xl border border-[var(--theme-border-tint)] p-5 sm:p-6 flex flex-col gap-4"
                    style={{
                      background:
                        'linear-gradient(to left, var(--theme-accent-soft), #FFFFFF 55%, var(--theme-soft))',
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-[var(--theme-accent)]">
                          {isRtl
                            ? `وفّر ${cur(Math.max(0, origSum - bundlePrice))}`
                            : `Save ${cur(Math.max(0, origSum - bundlePrice))}`}
                        </span>
                        <h3 className="text-lg font-extrabold text-[#1E3140] mt-1">
                          {isRtl ? bundle.nameAr : bundle.nameEn}
                        </h3>
                        <p className="text-xs sm:text-sm text-[#536878] mt-1">
                          {bundle.descriptionAr}
                        </p>
                      </div>
                      <PackageCheck className="w-7 h-7 text-[var(--theme-accent)] shrink-0" />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigateCustomer('product', {productId: item.id})}
                          className="bg-white rounded-xl border border-[var(--theme-border-tint)] p-2 text-start hover:border-[var(--theme-primary)] transition-colors"
                        >
                          <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[var(--theme-soft)] mb-1.5">
                            <ProductImage src={item.image} alt={item.nameAr} className="w-full h-full" />
                          </div>
                          <p className="text-[11px] font-bold text-[#1E3140] line-clamp-2 leading-tight">
                            {isRtl ? item.nameAr : item.nameEn}
                          </p>
                        </button>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-[var(--theme-border-tint)] flex flex-wrap items-center justify-between gap-3 mt-auto">
                      <div>
                        <span className="text-xl font-extrabold text-[var(--theme-primary)] tabular-nums">
                          {cur(bundlePrice)}
                        </span>
                        <span className="ms-2 text-xs text-[#6C808F] line-through tabular-nums">
                          {cur(origSum)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) =>
                          addBundleToCart(bundle.productIds || [], bundle.nameAr, e.currentTarget)
                        }
                        className="btn-press px-4 py-2.5 rounded-xl bg-[var(--theme-accent)] hover:opacity-90 text-white text-xs sm:text-sm font-bold whitespace-nowrap"
                      >
                        {isRtl ? 'إضافة الباقة كاملة للسلة' : 'Add Full Bundle'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );

      case 'best_sellers': {
        const list = [...modeProducts].sort((a, b) => b.soldCount - a.soldCount).slice(0, 8);
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
              <button
                type="button"
                onClick={() => navigateCustomer('shop', {filter: {sort: 'popular'}})}
                className="text-sm font-bold text-[var(--theme-primary)] hover:underline"
              >
                {isRtl ? 'عرض المزيد' : 'More'}
              </button>
            </div>
            {renderProductList(list, sec.displayStyle)}
          </section>
        );
      }

      case 'popular_brands':
        return (
          <section
            key={sec.id}
            className="theme-transition bg-white border-y border-[var(--theme-border-tint)] mt-10 py-10"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
                <button
                  type="button"
                  onClick={() => navigateCustomer('brands')}
                  className="text-sm font-bold text-[var(--theme-primary)] hover:underline"
                >
                  {isRtl ? 'جميع العلامات التجارية' : 'All Brands'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {featuredBrands.slice(0, 6).map((brand) => {
                  const count = modeProducts.filter(
                    (p) =>
                      p.brandId === brand.id || p.brand.toLowerCase() === brand.name.toLowerCase(),
                  ).length;
                  return (
                    <button
                      key={brand.id}
                      type="button"
                      onClick={() => navigateCustomer('brand', {brandId: brand.id})}
                      className="btn-press bg-[var(--theme-canvas-tint)] hover:bg-[var(--theme-soft)] rounded-2xl border border-[var(--theme-border-tint)] p-4 text-center flex flex-col items-center justify-center gap-1.5"
                    >
                      {brand.logo ? (
                        <img
                          src={brand.logo}
                          alt={brand.name}
                          className="w-10 h-10 object-contain rounded-lg"
                        />
                      ) : (
                        <span className="text-sm font-extrabold text-[var(--theme-primary)] tracking-tight">
                          {brand.name}
                        </span>
                      )}
                      <span className="text-xs text-[#536878] font-medium">
                        {isRtl ? brand.nameAr : brand.name}
                      </span>
                      <span className="text-[11px] text-[#879AA8] tabular-nums">
                        {count} {isRtl ? 'منتج' : 'items'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'most_requested': {
        const list = [...modeProducts]
          .sort((a, b) => (b.requestCount || 0) - (a.requestCount || 0))
          .slice(0, 6);
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] mb-5">{title}</h2>
            {renderProductList(list, sec.displayStyle)}
          </section>
        );
      }

      case 'new_arrivals': {
        const list = [...modeProducts]
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 8);
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
              <button
                type="button"
                onClick={() => navigateCustomer('shop', {filter: {sort: 'newest'}})}
                className="text-sm font-bold text-[var(--theme-primary)] hover:underline"
              >
                {isRtl ? 'الأحدث' : 'Newest'}
              </button>
            </div>
            {renderProductList(list, sec.displayStyle)}
          </section>
        );
      }

      case 'recommended': {
        const custom = sec.selectedProductIds?.length
          ? modeProducts.filter((p) => sec.selectedProductIds?.includes(p.id))
          : modeProducts.filter((p) => p.featured);
        const list = custom.length > 0 ? custom : allActiveProducts.filter((p) => p.featured);
        if (list.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] mb-5">{title}</h2>
            {renderProductList(list.slice(0, 8), sec.displayStyle)}
          </section>
        );
      }

      case 'frequently_together': {
        const pair = [
          allActiveProducts.find((p) => p.id === 'prod-101'),
          allActiveProducts.find((p) => p.id === 'prod-102'),
        ].filter((p): p is NonNullable<typeof p> => Boolean(p));
        if (pair.length < 2) return null;
        const pairIds = pair.map((p) => p.id);
        const sum = pair.reduce((s, p) => s + resolveProductPrice(p, promotions).finalPrice, 0);
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="bg-white rounded-2xl border border-[var(--theme-border-tint)] p-5 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="space-y-1 text-center md:text-start">
                <h2 className="text-lg sm:text-xl font-extrabold text-[#1E3140]">{title}</h2>
                <p className="text-sm text-[#536878]">
                  {isRtl
                    ? 'روتين يومي متكامل يُطلَب معاً غالباً من العملاء.'
                    : 'A common daily routine frequently ordered together.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {pair.map((p, idx) => (
                  <React.Fragment key={p.id}>
                    <button
                      type="button"
                      onClick={() => navigateCustomer('product', {productId: p.id})}
                      className="w-24 sm:w-28 bg-[var(--theme-canvas-tint)] rounded-xl border border-[var(--theme-border-tint)] p-2 hover:border-[var(--theme-primary)] transition-colors"
                    >
                      <div className="aspect-[4/3] rounded-lg overflow-hidden mb-1">
                        <ProductImage src={p.image} alt={p.nameAr} className="w-full h-full" />
                      </div>
                      <p className="text-[10px] font-bold text-[#1E3140] truncate">{p.brand}</p>
                    </button>
                    {idx === 0 && (
                      <span className="text-xl font-bold text-[var(--theme-primary)]">+</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
              <button
                type="button"
                onClick={(e) => addBundleToCart(pairIds, 'روتين العناية اليومية', e.currentTarget)}
                className="btn-press px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-sm font-bold whitespace-nowrap tabular-nums"
              >
                {isRtl ? `أضف المنتجين (${cur(sum)})` : `Add Both (${cur(sum)})`}
              </button>
            </div>
          </section>
        );
      }

      case 'similar_picks': {
        const list = modeProducts
          .filter((p) => p.categoryId === 'skin-care' || p.categoryId === 'hair-care')
          .slice(0, 6);
        if (list.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] mb-5">{title}</h2>
            {renderProductList(list, sec.displayStyle)}
          </section>
        );
      }

      case 'recently_viewed': {
        const viewed = recentlyViewed
          .map((id) => allActiveProducts.find((p) => p.id === id))
          .filter((p): p is NonNullable<typeof p> => Boolean(p));
        if (viewed.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] mb-5">{title}</h2>
            {renderProductList(viewed, sec.displayStyle)}
          </section>
        );
      }

      case 'seasonal_campaigns':
        if (seasonalPromos.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] mb-5">{title}</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {seasonalPromos.slice(0, 3).map((promo, idx) => (
                <div
                  key={promo.id}
                  className="theme-transition rounded-2xl border border-[var(--theme-border-tint)] p-5 flex flex-col"
                  style={{
                    backgroundColor: idx % 2 === 0 ? 'var(--theme-soft)' : 'var(--theme-accent-soft)',
                  }}
                >
                  <span className="text-xs font-bold text-[var(--theme-accent)] tabular-nums">
                    {promo.discountType === 'percent'
                      ? `خصم ${promo.discountValue}%`
                      : `وفر ${cur(promo.discountValue)}`}
                    <span className="mx-1.5 opacity-40">·</span>
                    <span className="text-[#536878]">حتى {promo.endDate}</span>
                  </span>
                  <h3 className="text-base font-extrabold text-[#1E3140] mt-2">{promo.nameAr}</h3>
                  <p className="text-xs text-[#536878] mt-1.5 leading-relaxed flex-1">
                    {promo.descriptionAr}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateCustomer('shop', {filter: {onlyOffers: true}})}
                    className="mt-4 self-start text-xs font-bold text-[var(--theme-primary)] hover:underline"
                  >
                    {isRtl ? 'استعراض المنتجات المؤهلة' : 'Browse Eligible Items'}
                  </button>
                </div>
              ))}
            </div>
            {loyaltyConfig.enabled && loyaltyConfig.seasonalMessageAr && (
              <div className="mt-5 rounded-2xl bg-white border border-[var(--theme-border-tint)] p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-[#354B5C]">
                  {loyaltyConfig.seasonalMessageAr}
                </p>
                <button
                  type="button"
                  onClick={() => navigateCustomer('account')}
                  className="btn-press px-4 py-2 rounded-xl bg-[var(--theme-accent-soft)] text-[var(--theme-accent)] text-xs font-bold whitespace-nowrap"
                >
                  {isRtl ? 'عرض نقاط الولاء' : 'View Loyalty Points'}
                </button>
              </div>
            )}
          </section>
        );

      default:
        return null;
    }
  };

  const carouselEnabled = homeSections.find((s) => s.id === 'carousel')?.visible !== false;

  return (
    <div>
      {/* Prominent Storefront Top Masthead: Large Logo + Men/Women Mode Selector + Smart Search */}
      <section className="theme-transition bg-white border-b border-[var(--theme-border-tint)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-7 md:pt-8 md:pb-8 flex flex-col items-center text-center">
          {/* 1. Large, admin-manageable pharmacy logo */}
          <div className="flex flex-col items-center gap-2.5">
            <LogoMark
              logoUrl={settings.logoUrl}
              heightPx={logoHeightPx}
              framed={Boolean(settings.logoUrl)}
              alt={isRtl ? settings.nameAr : settings.nameEn}
            />
            <h1 className="text-xl sm:text-2xl md:text-[26px] font-extrabold text-[#1E3140] tracking-tight leading-tight">
              {isRtl ? settings.nameAr : settings.nameEn}
            </h1>
          </div>

          {/* 2. Men & Women Shopping Mode Buttons (tap OR swipe horizontally) */}
          <div
            className="mt-5 w-full max-w-md"
            onTouchStart={handleModeSwipe.onTouchStart}
            onTouchEnd={handleModeSwipe.onTouchEnd}
            role="tablist"
            aria-label={isRtl ? 'اختيار نمط التسوق: الرجال أو النساء' : 'Select shopping mode'}
          >
            <div className="theme-transition grid grid-cols-2 gap-2 p-1.5 rounded-2xl border border-[var(--theme-border-tint)] bg-[var(--theme-canvas-tint)]">
              {(
                [
                  {
                    id: 'men' as ShoppingMode,
                    label: isRtl ? menTheme.labelAr || 'الرجال' : 'Men',
                    icon: User,
                    theme: menTheme,
                  },
                  {
                    id: 'women' as ShoppingMode,
                    label: isRtl ? womenTheme.labelAr || 'النساء' : 'Women',
                    icon: Sparkles,
                    theme: womenTheme,
                  },
                ] as const
              ).map((tab) => {
                const active = shoppingMode === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setShoppingMode(tab.id)}
                    style={
                      active
                        ? {
                            backgroundColor: tab.theme.primary,
                            color: '#FFFFFF',
                            boxShadow: '0 4px 12px rgba(30,49,64,0.14)',
                          }
                        : {
                            color: '#435866',
                          }
                    }
                    className={`btn-press py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-sm sm:text-[15px] font-extrabold transition-all ${
                      active ? '' : 'hover:bg-white/80'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'animate-icon-pop' : ''}`} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#6C808F] mt-2">
              {isRtl
                ? 'اضغط أو اسحب يميناً/يساراً للتبديل · المنتجات المشتركة متاحة في الوضعين دائماً'
                : 'Tap or swipe to switch · Shared items remain visible in both modes'}
            </p>
          </div>

          {/* 3. Live Advanced Arabic Search with instant dropdown & suggested queries */}
          <div ref={searchBoxRef} className="mt-5 w-full max-w-2xl relative text-start">
            <form onSubmit={handleHeroSearch}>
              <div className="theme-transition flex items-center bg-[var(--theme-canvas-tint)] border border-[var(--theme-border-tint)] focus-within:border-[var(--theme-primary)] focus-within:bg-white focus-within:ring-2 focus-within:ring-[var(--theme-primary)]/15 rounded-2xl p-1.5">
                <Search className="w-5 h-5 text-[#6C808F] mx-2.5 shrink-0" />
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
                      ? 'ابحث بالاسم، الوصف، القسم، المواصفات، أو الكلمات المفتاحية (مثل: بشرة حساسة، قياس الضغط)...'
                      : 'Search by name, description, category, attributes, or keywords...'
                  }
                  className="flex-1 bg-transparent text-sm text-[#1E3140] placeholder:text-[#6C808F] py-2 focus:outline-none min-w-0"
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
                  className="btn-press px-4 sm:px-5 py-2 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-sm font-bold whitespace-nowrap shrink-0"
                >
                  {isRtl ? 'بحث' : 'Search'}
                </button>
              </div>
            </form>

            {/* Instant Search Results Dropdown */}
            {searchFocused && searchTerm.trim().length > 0 && (
              <div className="animate-modal-pop absolute inset-x-0 top-full mt-2 bg-white rounded-2xl border border-[var(--theme-border-tint)] shadow-xl z-40 overflow-hidden">
                {liveSearchResults.length === 0 ? (
                  <div className="p-5 text-center space-y-2">
                    <p className="text-sm font-bold text-[#1E3140]">
                      {isRtl
                        ? `لم نجد منتجات مطابقة لعبارة «${searchTerm}»`
                        : `No matching products for "${searchTerm}"`}
                    </p>
                    <p className="text-xs text-[#6C808F]">
                      {isRtl
                        ? 'جرب كلمة أخرى مثل: بشرة حساسة، ترطيب، واقي شمس، شامبو، أو قياس الضغط.'
                        : 'Try another keyword such as moisturizer, sunscreen, shampoo, or blood pressure.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#EDF3F7]">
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
                          className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-[var(--theme-canvas-tint)] text-start transition-colors"
                        >
                          <div className="w-11 h-11 rounded-lg overflow-hidden bg-[var(--theme-soft)] shrink-0">
                            <ProductImage
                              src={product.image}
                              alt={product.nameAr}
                              focal={product.imageFocal}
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
                            {cur(pricing.finalPrice)}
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
                      className="w-full py-2.5 px-4 bg-[var(--theme-soft)] text-xs font-bold text-[var(--theme-primary)] hover:opacity-90 text-center"
                    >
                      {isRtl
                        ? `عرض كل نتائج البحث عن «${searchTerm}»`
                        : `View all results for "${searchTerm}"`}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Suggested Search Chips */}
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 justify-start sm:justify-center">
              {SUGGESTED_SEARCH_QUERIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => applySuggestedSearch(q)}
                  className="btn-press px-2.5 py-1 rounded-lg bg-[var(--theme-soft)] hover:bg-[var(--theme-accent-soft)] text-[#354B5C] hover:text-[var(--theme-primary)] text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Prominent Homepage Pharmacy Image Carousel directly below logo & mode selector */}
      {carouselEnabled && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
          <PromoCarousel />
        </section>
      )}

      {/* Ordered customizable sections */}
      {orderedSections.map((sec) => renderSection(sec))}

      {/* Constant concise Pharmacy Trust & Location Footer Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-white rounded-2xl border border-[var(--theme-border-tint)] p-6">
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{backgroundColor: 'var(--theme-soft)', color: 'var(--theme-primary)'}}
            >
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1E3140]">
                {isRtl ? 'موقع الصيدلية' : 'Location'}
              </h3>
              <p className="text-xs sm:text-sm text-[#536878] mt-1">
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
              <h3 className="text-sm font-bold text-[#1E3140]">{isRtl ? 'ساعات العمل' : 'Hours'}</h3>
              <p className="text-xs sm:text-sm text-[#536878] mt-1">{settings.openingHours}</p>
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
              <h3 className="text-sm font-bold text-[#1E3140]">
                {isRtl ? 'تنبيه مهني' : 'Safety Notice'}
              </h3>
              <p className="text-xs sm:text-sm text-[#536878] mt-1">
                {isRtl
                  ? 'لا يقدم الموقع تشخيصاً أو وصفات علاجية. استشر الصيدلي دائماً.'
                  : 'No diagnosis or dosing advice. Always consult a pharmacist.'}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
