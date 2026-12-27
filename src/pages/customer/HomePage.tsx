import React, {useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  MapPin,
  MessageCircle,
  PackageCheck,
  Search,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {PHARMACY_IMAGES} from '../../data/seedData';
import {HomeSectionConfig} from '../../types/pharmacy';
import {buildWhatsAppLink, formatCurrency} from '../../utils/format';
import {getActivePromotions, resolveProductPrice} from '../../utils/promotionsEngine';
import {ProductCard} from '../../components/ProductCard';
import {PromoCarousel} from '../../components/PromoCarousel';
import {CategoryIcon, ProductImage, SkeletonCard} from '../../components/Shared';

export function HomePage() {
  const {
    locale,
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
  const isRtl = locale === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const activeCategories = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.order - b.order),
    [categories],
  );
  const featuredBrands = useMemo(
    () => brands.filter((b) => b.active).sort((a, b) => Number(b.featured) - Number(a.featured)),
    [brands],
  );
  const activePromos = useMemo(() => getActivePromotions(promotions), [promotions]);
  const bundlePromos = useMemo(
    () => activePromos.filter((p) => p.type === 'bundle' && (p.productIds?.length || 0) >= 2),
    [activePromos],
  );
  const seasonalPromos = useMemo(
    () => activePromos.filter((p) => ['category_discount', 'brand_discount', 'buy_x_get_y_free', 'multi_unit'].includes(p.type)),
    [activePromos],
  );

  const orderedSections = useMemo(
    () => [...homeSections].filter((s) => s.visible).sort((a, b) => a.order - b.order),
    [homeSections],
  );

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigateCustomer('shop', {filter: {search: searchTerm.trim()}});
  };

  const whatsappUrl = buildWhatsAppLink(
    settings.whatsapp,
    isRtl ? `مرحباً، أود الاستفسار من ${settings.nameAr}` : `Hello from ${settings.nameEn}`,
  );

  const renderProductList = (list: typeof activeProducts, style: HomeSectionConfig['displayStyle']) => {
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
          <section key={sec.id} className="bg-white border-b border-[#DCE7EE]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 md:py-11">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center">
                  <p className="text-xs sm:text-sm font-semibold text-[#267E66] mb-2.5">
                    {settings.city}
                    <span className="mx-2 text-[#C3D5E0]">·</span>
                    <span className="text-[#536878]">
                      {isRtl
                        ? `توصيل مجاني فوق ${cur(settings.freeDeliveryThreshold)}`
                        : `Free delivery over ${cur(settings.freeDeliveryThreshold)}`}
                    </span>
                  </p>
                  <h1
                    className="text-[clamp(1.85rem,3.4vw,2.85rem)] font-extrabold text-[#1E3140] leading-[1.22] tracking-tight"
                    style={{textWrap: 'balance'}}
                  >
                    {isRtl
                      ? 'رعاية يومية موثوقة لأسرتك في صيدلية البسمة المركزية'
                      : 'Trusted daily health care at Central Al-Basma Pharmacy'}
                  </h1>
                  <p className="mt-3.5 text-[15px] text-[#536878] leading-relaxed max-w-xl">
                    {isRtl
                      ? '8 أقسام هرمية شاملة، عروض وباقات محسوبة تلقائياً، برنامج ولاء تجريبي، وتواصل سريع مع الصيدلية.'
                      : '8 hierarchical categories, automatic promo & bundle savings, demo loyalty rewards, and fast pharmacy support.'}
                  </p>

                  <form onSubmit={handleHeroSearch} className="mt-5 max-w-xl">
                    <div className="flex items-center bg-[#F7FAFC] border border-[#C3D5E0] focus-within:border-[#1D6F8A] focus-within:ring-2 focus-within:ring-[#1D6F8A]/15 rounded-xl p-1.5 transition-all">
                      <Search className="w-5 h-5 text-[#6C808F] mx-2 shrink-0" />
                      <input
                        type="search"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder={isRtl ? 'ابحث عن منتج، علامة تجارية، أو قسم...' : 'Search products or brands...'}
                        className="flex-1 bg-transparent text-sm text-[#1E3140] placeholder:text-[#6C808F] py-2 focus:outline-none min-w-0"
                      />
                      <button
                        type="submit"
                        className="btn-press px-4 py-2 rounded-lg bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold whitespace-nowrap shrink-0"
                      >
                        {isRtl ? 'بحث' : 'Search'}
                      </button>
                    </div>
                  </form>

                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => navigateCustomer('shop')}
                      className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-bold whitespace-nowrap"
                    >
                      <span>{isRtl ? 'تسوق الآن' : 'Shop Now'}</span>
                      <ArrowIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateCustomer('shop', {filter: {onlyOffers: true}})}
                      className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E6F4EF] hover:bg-[#D5ECE4] text-[#1E6652] text-sm font-bold whitespace-nowrap"
                    >
                      <Tag className="w-4 h-4" />
                      <span>{isRtl ? 'العروض والباقات' : 'Offers'}</span>
                    </button>
                    {whatsappUrl ? (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#DCE7EE] bg-white hover:bg-[#EDF5F9] text-[#1E3140] text-sm font-semibold whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4 text-[#267E66]" />
                        <span>{isRtl ? 'واتساب' : 'WhatsApp'}</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigateCustomer('info')}
                        className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#DCE7EE] bg-white hover:bg-[#EDF5F9] text-[#1E3140] text-sm font-semibold whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4 text-[#1D6F8A]" />
                        <span>{isRtl ? 'تواصل معنا' : 'Contact Us'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="relative h-60 sm:h-72 lg:h-full lg:min-h-[340px] rounded-2xl overflow-hidden bg-[#EDF5F9] border border-[#DCE7EE]">
                    <ProductImage
                      src={PHARMACY_IMAGES.hero}
                      alt={settings.nameAr}
                      className="w-full h-full"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1E3140]/75 via-[#1E3140]/30 to-transparent p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-white">
                        <div>
                          <p className="text-sm font-bold">{isRtl ? settings.nameAr : settings.nameEn}</p>
                          <p className="text-xs text-white/90">{settings.openingHours}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigateCustomer('request')}
                          className="btn-press px-3.5 py-2 rounded-lg bg-white/95 hover:bg-white text-[#1E3140] text-xs font-bold whitespace-nowrap"
                        >
                          {isRtl ? 'طلب دواء غير متوفر' : 'Request Item'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        );

      case 'carousel':
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-8">
            <PromoCarousel />
          </section>
        );

      case 'categories':
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
                {sec.subtitleAr && isRtl && <p className="text-sm text-[#6C808F] mt-0.5">{sec.subtitleAr}</p>}
              </div>
              <button
                type="button"
                onClick={() => navigateCustomer('shop')}
                className="text-sm font-bold text-[#1D6F8A] hover:underline whitespace-nowrap"
              >
                {isRtl ? 'عرض الكل' : 'View All'}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {activeCategories.map((cat) => {
                const count = activeProducts.filter(
                  (p) => p.categoryId === cat.id || p.extraCategoryIds?.includes(cat.id),
                ).length;
                const iconSurface =
                  cat.accentTone === 'mint'
                    ? 'bg-[#E6F4EF] text-[#267E66]'
                    : 'bg-[#E5F1F6] text-[#1D6F8A]';
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => navigateCustomer('shop', {filter: {categoryId: cat.id}})}
                    className="btn-press hover-icon-wiggle group text-start bg-white rounded-2xl border border-[#DCE7EE] hover:border-[#B6CFDD] p-4 transition-all hover:-translate-y-0.5 hover:shadow-sm flex flex-col gap-2.5"
                  >
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${iconSurface}`}>
                      <CategoryIcon name={cat.iconName} className="w-5 h-5 wiggle-target" />
                    </div>
                    <div>
                      <h3 className="text-[15px] font-bold text-[#1E3140] group-hover:text-[#1D6F8A] transition-colors">
                        {isRtl ? cat.nameAr : cat.nameEn}
                      </h3>
                      <p className="text-xs text-[#6C808F] mt-0.5 tabular-nums">
                        {count} {isRtl ? 'منتج' : 'items'} · {cat.subcategories.length} {isRtl ? 'تصنيف فرعي' : 'sub'}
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
                  onClick={() => navigateCustomer('shop', {filter: {categoryId: catId, subcategoryId: sub.id}})}
                  className="btn-press px-3.5 py-2 rounded-xl bg-white border border-[#DCE7EE] hover:border-[#1D6F8A] hover:text-[#1D6F8A] text-xs font-semibold text-[#354B5C] whitespace-nowrap shrink-0 transition-colors"
                >
                  {isRtl ? sub.nameAr : sub.nameEn}
                </button>
              ))}
            </div>
          </section>
        );
      }

      case 'special_offers': {
        const discounted = activeProducts
          .filter((p) => resolveProductPrice(p, promotions).discountAmount > 0)
          .slice(0, 8);
        if (discounted.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="flex items-end justify-between gap-4 mb-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
                {sec.subtitleAr && isRtl && <p className="text-sm text-[#6C808F] mt-0.5">{sec.subtitleAr}</p>}
              </div>
              <button
                type="button"
                onClick={() => navigateCustomer('shop', {filter: {onlyOffers: true}})}
                className="text-sm font-bold text-[#267E66] hover:underline whitespace-nowrap"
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
              {sec.subtitleAr && isRtl && <p className="text-sm text-[#6C808F] mt-0.5">{sec.subtitleAr}</p>}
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
                    className="bg-gradient-to-l from-[#EAF6F2] via-white to-[#EDF5F9] rounded-2xl border border-[#CBE5DB] p-5 sm:p-6 flex flex-col gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-[#267E66]">
                          {isRtl ? `وفّر ${cur(Math.max(0, origSum - bundlePrice))}` : `Save ${cur(Math.max(0, origSum - bundlePrice))}`}
                        </span>
                        <h3 className="text-lg font-extrabold text-[#1E3140] mt-1">
                          {isRtl ? bundle.nameAr : bundle.nameEn}
                        </h3>
                        <p className="text-xs sm:text-sm text-[#536878] mt-1">{bundle.descriptionAr}</p>
                      </div>
                      <PackageCheck className="w-7 h-7 text-[#267E66] shrink-0" />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigateCustomer('product', {productId: item.id})}
                          className="bg-white rounded-xl border border-[#DCE7EE] p-2 text-start hover:border-[#1D6F8A] transition-colors"
                        >
                          <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#EDF5F9] mb-1.5">
                            <ProductImage src={item.image} alt={item.nameAr} className="w-full h-full" />
                          </div>
                          <p className="text-[11px] font-bold text-[#1E3140] line-clamp-2 leading-tight">
                            {isRtl ? item.nameAr : item.nameEn}
                          </p>
                        </button>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-[#DCE7EE] flex flex-wrap items-center justify-between gap-3 mt-auto">
                      <div>
                        <span className="text-xl font-extrabold text-[#1D6F8A] tabular-nums">{cur(bundlePrice)}</span>
                        <span className="ms-2 text-xs text-[#6C808F] line-through tabular-nums">{cur(origSum)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => addBundleToCart(bundle.productIds || [], bundle.nameAr, e.currentTarget)}
                        className="btn-press px-4 py-2.5 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-xs sm:text-sm font-bold whitespace-nowrap"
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
        const list = [...activeProducts].sort((a, b) => b.soldCount - a.soldCount).slice(0, 8);
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
              <button
                type="button"
                onClick={() => navigateCustomer('shop', {filter: {sort: 'popular'}})}
                className="text-sm font-bold text-[#1D6F8A] hover:underline"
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
          <section key={sec.id} className="bg-white border-y border-[#DCE7EE] mt-10 py-10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
                <button
                  type="button"
                  onClick={() => navigateCustomer('brands')}
                  className="text-sm font-bold text-[#1D6F8A] hover:underline"
                >
                  {isRtl ? 'جميع العلامات التجارية' : 'All Brands'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {featuredBrands.slice(0, 6).map((brand) => {
                  const count = activeProducts.filter(
                    (p) => p.brandId === brand.id || p.brand.toLowerCase() === brand.name.toLowerCase(),
                  ).length;
                  return (
                    <button
                      key={brand.id}
                      type="button"
                      onClick={() => navigateCustomer('brand', {brandId: brand.id})}
                      className="btn-press bg-[#F7FAFC] hover:bg-[#EDF5F9] rounded-2xl border border-[#DCE7EE] hover:border-[#B6CFDD] p-4 text-center transition-all flex flex-col items-center justify-center gap-1.5"
                    >
                      {brand.logo ? (
                        <img src={brand.logo} alt={brand.name} className="w-10 h-10 object-contain rounded-lg" />
                      ) : (
                        <span className="text-sm font-extrabold text-[#1D6F8A] tracking-tight">
                          {brand.name}
                        </span>
                      )}
                      <span className="text-xs text-[#536878] font-medium">{isRtl ? brand.nameAr : brand.name}</span>
                      <span className="text-[11px] text-[#879AA8] tabular-nums">{count} {isRtl ? 'منتج' : 'items'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'most_requested': {
        const list = [...activeProducts].sort((a, b) => (b.requestCount || 0) - (a.requestCount || 0)).slice(0, 6);
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] mb-5">{title}</h2>
            {renderProductList(list, sec.displayStyle)}
          </section>
        );
      }

      case 'new_arrivals': {
        const list = [...activeProducts]
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 8);
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">{title}</h2>
              <button
                type="button"
                onClick={() => navigateCustomer('shop', {filter: {sort: 'newest'}})}
                className="text-sm font-bold text-[#1D6F8A] hover:underline"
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
          ? activeProducts.filter((p) => sec.selectedProductIds?.includes(p.id))
          : activeProducts.filter((p) => p.featured);
        if (custom.length === 0) return null;
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] mb-5">{title}</h2>
            {renderProductList(custom.slice(0, 6), sec.displayStyle)}
          </section>
        );
      }

      case 'frequently_together': {
        const pair = [activeProducts.find((p) => p.id === 'prod-101'), activeProducts.find((p) => p.id === 'prod-102')].filter(
          (p): p is NonNullable<typeof p> => Boolean(p),
        );
        if (pair.length < 2) return null;
        const pairIds = pair.map((p) => p.id);
        const sum = pair.reduce((s, p) => s + resolveProductPrice(p, promotions).finalPrice, 0);
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-6">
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
                      className="w-24 sm:w-28 bg-[#F7FAFC] rounded-xl border border-[#DCE7EE] p-2 hover:border-[#1D6F8A] transition-colors"
                    >
                      <div className="aspect-[4/3] rounded-lg overflow-hidden mb-1">
                        <ProductImage src={p.image} alt={p.nameAr} className="w-full h-full" />
                      </div>
                      <p className="text-[10px] font-bold text-[#1E3140] truncate">{p.brand}</p>
                    </button>
                    {idx === 0 && <span className="text-xl font-bold text-[#1D6F8A]">+</span>}
                  </React.Fragment>
                ))}
              </div>
              <button
                type="button"
                onClick={(e) => addBundleToCart(pairIds, 'روتين العناية اليومية', e.currentTarget)}
                className="btn-press px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-bold whitespace-nowrap tabular-nums"
              >
                {isRtl ? `أضف المنتجين (${cur(sum)})` : `Add Both (${cur(sum)})`}
              </button>
            </div>
          </section>
        );
      }

      case 'similar_picks': {
        const list = activeProducts.filter((p) => p.categoryId === 'skin-care' || p.categoryId === 'hair-care').slice(0, 6);
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] mb-5">{title}</h2>
            {renderProductList(list, sec.displayStyle)}
          </section>
        );
      }

      case 'recently_viewed': {
        const viewed = recentlyViewed
          .map((id) => activeProducts.find((p) => p.id === id))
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
        return (
          <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] mb-5">{title}</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {seasonalPromos.slice(0, 3).map((promo, idx) => (
                <div
                  key={promo.id}
                  className={`rounded-2xl border p-5 flex flex-col ${
                    idx % 2 === 0 ? 'bg-[#EDF5F9] border-[#D3E5EF]' : 'bg-[#EAF6F2] border-[#CBE5DB]'
                  }`}
                >
                  <span className="text-xs font-bold text-[#267E66] tabular-nums">
                    {promo.discountType === 'percent' ? `خصم ${promo.discountValue}%` : `وفر ${cur(promo.discountValue)}`}
                    <span className="mx-1.5 text-[#9BB4C2]">·</span>
                    <span className="text-[#536878]">حتى {promo.endDate}</span>
                  </span>
                  <h3 className="text-base font-extrabold text-[#1E3140] mt-2">{promo.nameAr}</h3>
                  <p className="text-xs text-[#536878] mt-1.5 leading-relaxed flex-1">{promo.descriptionAr}</p>
                  <button
                    type="button"
                    onClick={() => navigateCustomer('shop', {filter: {onlyOffers: true}})}
                    className="mt-4 self-start text-xs font-bold text-[#1D6F8A] hover:underline"
                  >
                    {isRtl ? 'استعراض المنتجات المؤهلة' : 'Browse Eligible Items'}
                  </button>
                </div>
              ))}
            </div>
            {loyaltyConfig.enabled && loyaltyConfig.seasonalMessageAr && (
              <div className="mt-5 rounded-2xl bg-white border border-[#DCE7EE] p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-[#354B5C]">{loyaltyConfig.seasonalMessageAr}</p>
                <button
                  type="button"
                  onClick={() => navigateCustomer('account')}
                  className="btn-press px-4 py-2 rounded-xl bg-[#E6F4EF] text-[#1E6652] text-xs font-bold whitespace-nowrap"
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

  return (
    <div>
      {orderedSections.map((sec) => renderSection(sec))}

      {/* Constant concise Pharmacy Trust & Location Footer Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-white rounded-2xl border border-[#DCE7EE] p-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E5F1F6] text-[#1D6F8A] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1E3140]">{isRtl ? 'موقع الصيدلية' : 'Location'}</h3>
              <p className="text-xs sm:text-sm text-[#536878] mt-1">
                {settings.address}، {settings.city}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E6F4EF] text-[#267E66] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1E3140]">{isRtl ? 'ساعات العمل' : 'Hours'}</h3>
              <p className="text-xs sm:text-sm text-[#536878] mt-1">{settings.openingHours}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EDF5F9] text-[#1D6F8A] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1E3140]">{isRtl ? 'تنبيه مهني' : 'Safety Notice'}</h3>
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
