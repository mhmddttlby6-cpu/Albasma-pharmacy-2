import React, {useEffect, useMemo, useRef, useState} from 'react';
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
import {searchAndRankProducts, SUGGESTED_SEARCH_QUERIES} from '../../utils/arabicSearch';
import {useAutoCarousel} from '../../hooks/useAutoCarousel';
import {useSwipeGuidance} from '../../hooks/useSwipeGuidance';
import {formatCurrency} from '../../utils/format';
import {resolveProductPrice} from '../../utils/promotionsEngine';
import {ProductCard} from '../../components/ProductCard';
import {CategoryImage, ProductImage, SkeletonCard} from '../../components/Shared';

const MATCH_REASON_LABELS = {
  name: 'اسم المنتج',
  description: 'الوصف',
  category: 'القسم',
  attributes: 'المواصفات',
  keywords: 'كلمة بحث',
} as const;

type HomeSortOption = 'featured' | 'popular' | 'newest' | 'price-asc' | 'price-desc';

const HOME_INITIAL_PRODUCT_LIMIT = 9;
const CAROUSEL_ITEM_LIMIT = 12;

export function HomePage() {
  const {
    locale,
    categories,
    brands,
    products,
    promotions,
    settings,
    navigateCustomer,
    isRouteLoading,
    remoteSync,
    refreshPublicCatalog,
  } = usePharmacy();

  const [searchTerm, setSearchTerm] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<HomeSortOption>('featured');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const categoriesTrackRef = useRef<HTMLDivElement | null>(null);
  const subcategoriesTrackRef = useRef<HTMLDivElement | null>(null);
  const discountsTrackRef = useRef<HTMLDivElement | null>(null);
  const newArrivalsTrackRef = useRef<HTMLDivElement | null>(null);
  const brandsTrackRef = useRef<HTMLDivElement | null>(null);

  const isRtl = locale === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);

  const {guidanceClass: categoriesGuidance} = useSwipeGuidance(categoriesTrackRef, isRtl, true, categories.length);
  const {guidanceClass: subcategoriesGuidance} = useSwipeGuidance(subcategoriesTrackRef, isRtl, true, categories.length);
  const {guidanceClass: discountsGuidance} = useSwipeGuidance(discountsTrackRef, isRtl, true, products.length);
  const {guidanceClass: newArrivalsGuidance} = useSwipeGuidance(newArrivalsTrackRef, isRtl, true, products.length);
  const {guidanceClass: brandsGuidance} = useSwipeGuidance(brandsTrackRef, isRtl, true, brands.length);

  const allActiveProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const activeCategories = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.order - b.order),
    [categories],
  );
  const selectedCategory = useMemo(
    () => activeCategories.find((c) => c.id === selectedCategoryId) || null,
    [activeCategories, selectedCategoryId],
  );

  // Subcategories row for the selected category (or across active categories when viewing "All")
  const horizontalSubcategories = useMemo(() => {
    if (selectedCategory) {
      return selectedCategory.subcategories.map((sub) => ({
        ...sub,
        parentCategoryId: selectedCategory.id,
      }));
    }
    const items: Array<{id: string; nameAr: string; nameEn: string; parentCategoryId: string}> = [];
    const seen = new Set<string>();
    for (const cat of activeCategories) {
      for (const sub of cat.subcategories) {
        const key = `${cat.id}:${sub.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          items.push({
            id: sub.id,
            nameAr: sub.nameAr,
            nameEn: sub.nameEn,
            parentCategoryId: cat.id,
          });
        }
      }
    }
    return items.slice(0, 18);
  }, [activeCategories, selectedCategory]);

  // Main product grid (filtered by search, category, subcategory, and sort)
  const gridProducts = useMemo(() => {
    const trimmedSearch = searchTerm.trim();
    const base = trimmedSearch
      ? searchAndRankProducts(products, categories, trimmedSearch, {
          onlyActive: true,
          shoppingMode: 'all',
        }).map((r) => r.product)
      : allActiveProducts;

    const list =
      selectedCategoryId === 'all'
        ? base
        : base.filter((p) => {
            const inCat =
              p.categoryId === selectedCategoryId ||
              Boolean(p.extraCategoryIds?.includes(selectedCategoryId));
            if (!inCat) return false;
            if (selectedSubcategoryId !== 'all' && p.subcategoryId !== selectedSubcategoryId) {
              return false;
            }
            return true;
          });

    if (trimmedSearch && sortBy === 'featured') {
      return list;
    }

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'popular':
          return b.soldCount - a.soldCount;
        case 'newest': {
          const ta = Date.parse(a.createdAt || '');
          const tb = Date.parse(b.createdAt || '');
          const va = Number.isFinite(ta) ? ta : 0;
          const vb = Number.isFinite(tb) ? tb : 0;
          return vb - va;
        }
        case 'price-asc':
          return resolveProductPrice(a, promotions).finalPrice - resolveProductPrice(b, promotions).finalPrice;
        case 'price-desc':
          return resolveProductPrice(b, promotions).finalPrice - resolveProductPrice(a, promotions).finalPrice;
        default:
          return Number(b.featured) - Number(a.featured) || b.soldCount - a.soldCount;
      }
    });
  }, [
    allActiveProducts,
    categories,
    products,
    promotions,
    searchTerm,
    selectedCategoryId,
    selectedSubcategoryId,
    sortBy,
  ]);

  const displayedGridProducts = showAllProducts
    ? gridProducts
    : gridProducts.slice(0, HOME_INITIAL_PRODUCT_LIMIT);

  const hasMoreProducts = gridProducts.length > HOME_INITIAL_PRODUCT_LIMIT;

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

  // New arrivals carousel: strictly genuine flags (recentlyAdded === true) or valid parseable createdAt dates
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

  // Automatic staggered carousel movement (viewport-aware, pauses on touch/scroll momentum, respects reduced motion)
  useAutoCarousel(discountsTrackRef, {
    isRtl,
    intervalMs: 2600,
    enabled: discountedProducts.length > 1,
  });
  useAutoCarousel(newArrivalsTrackRef, {
    isRtl,
    intervalMs: 3200,
    enabled: newArrivalProducts.length > 1,
  });
  useAutoCarousel(brandsTrackRef, {
    isRtl,
    intervalMs: 3800,
    enabled: activeBrands.length > 1,
  });

  // Instant live Arabic search results across all active products
  const liveSearchResults = useMemo(() => {
    if (!searchTerm.trim()) return [];
    return searchAndRankProducts(products, categories, searchTerm, {
      onlyActive: true,
      shoppingMode: 'all',
    }).slice(0, 7);
  }, [products, categories, searchTerm]);

  const handleSelectCategory = (catId: string) => {
    setSelectedCategoryId(catId);
    setSelectedSubcategoryId('all');
    setSortBy('featured');
    setShowAllProducts(false);
  };

  const handleSelectSubcategory = (parentCategoryId: string, subId: string) => {
    setSelectedCategoryId(parentCategoryId);
    setSelectedSubcategoryId(subId);
    setShowAllProducts(false);
  };

  useEffect(() => {
    setShowAllProducts(false);
  }, [searchTerm, sortBy]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    navigateCustomer('shop', {filter: {search: searchTerm.trim()}});
  };

  const applySuggestedSearch = (q: string) => {
    setSearchTerm(q);
    setSearchFocused(true);
  };

  return (
    <div>
      {/* 3. Sticky Prominent Search Bar directly under Pharmacy Logo/Name header */}
      <div className="sticky top-14 sm:top-16 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2EBF0]">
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
                  placeholder={isRtl ? 'ابحث عن دواء أو منتج...' : 'Search for a medicine or product...'}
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

            {/* Instant Search Results Dropdown */}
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

            {/* Compact Suggested Search Links */}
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
                      onClick={() => applySuggestedSearch(q)}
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

      {/* 4. Main Categories & Subcategories Icons (Tour Inside Pharmacy section completely removed) */}
      <section
        className="bg-white border-b border-[#E2EBF0]"
        aria-label={isRtl ? 'الأقسام الرئيسية والفرعية' : 'Categories and subcategories'}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-3.5">
          <div
            ref={categoriesTrackRef}
            className={`flex flex-nowrap items-start gap-3 sm:gap-5 overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain pb-0.5 ${categoriesGuidance}`}
          >
            {/* "All" button */}
            <button
              type="button"
              onClick={() => handleSelectCategory('all')}
              className="btn-press group flex flex-col items-center gap-1.5 w-[70px] sm:w-[82px] shrink-0 focus-visible:outline-none"
            >
              <div
                className={`w-14 h-14 sm:w-[60px] sm:h-[60px] rounded-2xl flex items-center justify-center transition-all border ${
                  selectedCategoryId === 'all'
                    ? 'bg-[var(--theme-primary)] text-white border-[var(--theme-primary)] shadow-xs'
                    : 'bg-[#F4F7FA] text-[#536878] border-[#E2EBF0] group-hover:border-[var(--theme-primary)]/40'
                }`}
              >
                <LayoutGrid className="w-6 h-6 sm:w-6.5 sm:h-6.5" />
              </div>
              <span
                className={`text-xs sm:text-[13px] leading-tight text-center line-clamp-1 ${
                  selectedCategoryId === 'all'
                    ? 'font-extrabold text-[var(--theme-primary)]'
                    : 'font-bold text-[#536878]'
                }`}
              >
                {isRtl ? 'الكل' : 'All'}
              </span>
            </button>

            {activeCategories.length === 0 ? (
              <div className="flex items-center px-2 h-14 sm:h-[60px] text-xs sm:text-sm text-[#6C808F] whitespace-nowrap">
                {isRtl ? 'لا توجد أقسام مضافة حالياً' : 'No categories added yet'}
              </div>
            ) : (
              activeCategories.map((cat, idx) => {
                const active = selectedCategoryId === cat.id;
                const showTapHint = selectedCategoryId === 'all' && idx === 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className="btn-press group flex flex-col items-center gap-1.5 w-[70px] sm:w-[82px] shrink-0 focus-visible:outline-none"
                  >
                    <div
                      className={`rounded-2xl p-0.5 transition-all border-2 ${
                        active
                          ? 'border-[var(--theme-primary)] bg-[var(--theme-soft)] shadow-xs'
                          : 'border-transparent bg-transparent group-hover:border-[#CBD9E2]'
                      } ${showTapHint ? 'animate-tap-attention' : ''}`}
                    >
                      <CategoryImage
                        src={cat.image}
                        alt={isRtl ? cat.nameAr : cat.nameEn}
                        iconName={cat.iconName}
                        accentTone={cat.accentTone}
                        className="w-[52px] h-[52px] sm:w-14 sm:h-14 rounded-[14px]"
                        iconClassName="w-6 h-6 sm:w-6.5 sm:h-6.5"
                      />
                    </div>
                    <span
                      className={`text-xs sm:text-[13px] leading-tight text-center line-clamp-1 w-full ${
                        active
                          ? 'font-extrabold text-[var(--theme-primary)]'
                          : 'font-bold text-[#354B5C]'
                      }`}
                    >
                      {isRtl ? cat.nameAr : cat.nameEn}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Subcategory horizontal scroll row */}
        {horizontalSubcategories.length > 0 && (
          <div className="border-t border-[#EFF4F7] bg-[#F8FBFD]">
            <div
              ref={subcategoriesTrackRef}
              className={`max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain ${subcategoriesGuidance}`}
            >
              {selectedCategory && (
                <button
                  type="button"
                  onClick={() => setSelectedSubcategoryId('all')}
                  className={`btn-press px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors border ${
                    selectedSubcategoryId === 'all'
                      ? 'bg-[var(--theme-accent)] text-white border-[var(--theme-accent)]'
                      : 'bg-white text-[#536878] border-[#DCE6EC] hover:border-[var(--theme-accent)]/50'
                  }`}
                >
                  {isRtl ? `كل ${selectedCategory.nameAr}` : `All ${selectedCategory.nameEn}`}
                </button>
              )}
              {horizontalSubcategories.map((sub) => {
                const subActive =
                  selectedCategoryId === sub.parentCategoryId &&
                  selectedSubcategoryId === sub.id;
                return (
                  <button
                    key={`${sub.parentCategoryId}-${sub.id}`}
                    type="button"
                    onClick={() => handleSelectSubcategory(sub.parentCategoryId, sub.id)}
                    className={`btn-press px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                      subActive
                        ? 'bg-[var(--theme-accent)] text-white border-[var(--theme-accent)]'
                        : 'bg-white text-[#435866] border-[#DCE6EC] hover:border-[var(--theme-accent)]/50'
                    }`}
                  >
                    {isRtl ? sub.nameAr : sub.nameEn}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 5–6. Main Product Grid (3 columns on mobile, max 9 initially) + More Button */}
      <section className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-4 sm:pt-5 pb-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="min-w-0 flex items-baseline gap-2">
            <h1 className="text-lg sm:text-2xl font-extrabold text-[#1E3140] truncate leading-tight">
              {searchTerm.trim()
                ? isRtl
                  ? `نتائج «${searchTerm.trim()}»`
                  : `Results for "${searchTerm.trim()}"`
                : selectedCategory
                ? selectedSubcategoryId !== 'all'
                  ? (() => {
                      const sub = selectedCategory.subcategories.find(
                        (s) => s.id === selectedSubcategoryId,
                      );
                      return sub
                        ? isRtl
                          ? sub.nameAr
                          : sub.nameEn
                        : isRtl
                        ? selectedCategory.nameAr
                        : selectedCategory.nameEn;
                    })()
                  : isRtl
                  ? selectedCategory.nameAr
                  : selectedCategory.nameEn
                : isRtl
                ? 'المنتجات المتوفرة'
                : 'Products'}
            </h1>
            <span className="text-xs sm:text-sm text-[#6C808F] font-semibold tabular-nums shrink-0">
              ({gridProducts.length})
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as HomeSortOption)}
              aria-label={isRtl ? 'ترتيب المنتجات' : 'Sort products'}
              className="h-8 px-2.5 rounded-lg bg-white border border-[#DCE6EC] text-[11px] sm:text-xs font-semibold text-[#1E3140] focus:border-[var(--theme-primary)] focus:outline-none"
            >
              <option value="featured">{isRtl ? 'المميزة' : 'Featured'}</option>
              <option value="popular">{isRtl ? 'الأكثر مبيعاً' : 'Popular'}</option>
              <option value="newest">{isRtl ? 'الأحدث' : 'Newest'}</option>
              <option value="price-asc">{isRtl ? 'الأقل سعراً' : 'Price: Low'}</option>
              <option value="price-desc">{isRtl ? 'الأعلى سعراً' : 'Price: High'}</option>
            </select>
            {(selectedCategory || searchTerm.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  handleSelectCategory('all');
                }}
                className="btn-press h-8 px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#EFF5F9] hover:bg-[#E2EEF4] text-[#1D6F8A] text-[11px] font-bold whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isRtl ? 'الكل' : 'All'}</span>
              </button>
            )}
          </div>
        </div>

        {isRouteLoading || (remoteSync.catalogStatus === 'loading' && allActiveProducts.length === 0) ? (
          <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-1.5 sm:gap-3 lg:gap-3.5">
            {Array.from({length: HOME_INITIAL_PRODUCT_LIMIT}).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : displayedGridProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2EBF0] p-8 text-center space-y-2.5">
            <p className="text-sm sm:text-base font-bold text-[#1E3140]">
              {allActiveProducts.length === 0 && remoteSync.catalogStatus === 'error'
                ? isRtl
                  ? 'تعذّر تحميل المنتجات من الخادم حالياً'
                  : 'Could not load products from the server'
                : allActiveProducts.length === 0 && remoteSync.catalogStatus === 'unavailable'
                ? isRtl
                  ? 'تعذّر الاتصال بواجهة المتجر (/api/catalog) في بيئة الاستضافة الحالية'
                  : 'Catalog API (/api/catalog) is unavailable on this host'
                : allActiveProducts.length === 0
                ? isRtl
                  ? 'لا توجد منتجات متوفرة حالياً'
                  : 'No products available yet'
                : searchTerm.trim()
                ? isRtl
                  ? `لا توجد منتجات مطابقة لعبارة «${searchTerm.trim()}»`
                  : `No products matching "${searchTerm.trim()}"`
                : isRtl
                ? 'لا توجد منتجات في هذا التصنيف حالياً'
                : 'No products in this category yet'}
            </p>
            <p className="text-xs text-[#6C808F]">
              {allActiveProducts.length === 0 && remoteSync.catalogStatus === 'error'
                ? remoteSync.error ||
                  (isRtl
                    ? 'تحقق من الاتصال بالإنترنت أو حاول إعادة تحميل الكتالوج.'
                    : 'Please check your connection and retry loading the catalog.')
                : allActiveProducts.length === 0 && remoteSync.catalogStatus === 'unavailable'
                ? isRtl
                  ? 'يجب فتح المتجر عبر استضافة Cloudflare Worker المربوطة بـ Google Apps Script لعرض المنتجات الحية.'
                  : 'Open the storefront via the Cloudflare Worker connected to Google Apps Script to load live products.'
                : allActiveProducts.length === 0
                ? isRtl
                  ? 'ستظهر المنتجات الحقيقية هنا فور إضافتها من لوحة الإدارة أو مزامنة البيانات.'
                  : 'Products will appear here once added from the admin dashboard or synced from Google Sheets.'
                : isRtl
                ? 'يمكنك تجربة كلمة بحث أخرى أو اختيار تصنيف آخر.'
                : 'Try another keyword or category filter.'}
            </p>
            {allActiveProducts.length === 0 &&
              (remoteSync.catalogStatus === 'error' || remoteSync.catalogStatus === 'unavailable') && (
                <div className="flex flex-wrap justify-center gap-2 pt-1">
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
            {allActiveProducts.length > 0 && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    handleSelectCategory('all');
                  }}
                  className="btn-press px-4 py-2 rounded-xl bg-[#EFF5F9] text-xs font-bold text-[#1D6F8A]"
                >
                  {isRtl ? 'عرض كل المنتجات' : 'Show All Products'}
                </button>
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() =>
                      navigateCustomer('shop', {
                        filter: {
                          categoryId: selectedCategory.id,
                          subcategoryId:
                            selectedSubcategoryId !== 'all' ? selectedSubcategoryId : undefined,
                        },
                      })
                    }
                    className="btn-press px-4 py-2 rounded-xl bg-[var(--theme-primary)] text-xs font-bold text-white"
                  >
                    {isRtl ? 'فتح الفلاتر المتقدمة' : 'Open Full Catalog'}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-1.5 sm:gap-3 lg:gap-3.5">
              {displayedGridProducts.map((p) => (
                <ProductCard key={p.id} product={p} compact />
              ))}
            </div>

            {hasMoreProducts && !showAllProducts && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllProducts(true)}
                  className="btn-press min-w-[168px] px-8 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-sm font-bold shadow-xs"
                >
                  {isRtl ? 'المزيد' : 'More'}
                </button>
              </div>
            )}

            {showAllProducts && hasMoreProducts && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAllProducts(false)}
                  className="btn-press px-5 py-2.5 rounded-xl bg-[#EFF5F9] hover:bg-[#E2EEF4] text-[#1D6F8A] text-xs sm:text-sm font-bold"
                >
                  {isRtl ? 'عرض أقل' : 'Show Less'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigateCustomer('shop', {
                      filter: {
                        ...(searchTerm.trim() ? {search: searchTerm.trim()} : {}),
                        ...(selectedCategory
                          ? {
                              categoryId: selectedCategory.id,
                              subcategoryId:
                                selectedSubcategoryId !== 'all' ? selectedSubcategoryId : undefined,
                            }
                          : {}),
                        sort: sortBy,
                      },
                    })
                  }
                  className="btn-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-[#CBD9E2] hover:bg-[#EFF5F9] text-xs sm:text-sm font-bold text-[#1E3140]"
                >
                  <span>{isRtl ? 'الكتالوج الكامل والفلاتر' : 'Full Catalog & Filters'}</span>
                  <ArrowIcon className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* 7. Discounted Products Horizontal Carousel (strictly genuine discounts, auto-scrolls every 2s) */}
      {discountedProducts.length > 0 && (
        <section
          className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-6 sm:pt-8"
          aria-label={isRtl ? 'المنتجات المخفضة' : 'Discounted Products'}
        >
          <div className="flex items-center justify-between gap-3 mb-3.5">
            <h2 className="text-lg sm:text-2xl font-extrabold text-[#1E3140] leading-tight">
              {isRtl ? 'المنتجات المخفضة' : 'Discounted Products'}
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
              <div
                key={p.id}
                className="w-[130px] sm:w-[168px] lg:w-[188px] shrink-0 snap-start"
              >
                <ProductCard product={p} compact />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. New Arrivals Horizontal Carousel (strictly genuine recentlyAdded or valid createdAt, auto-scrolls every 2s) */}
      {newArrivalProducts.length > 0 && (
        <section
          className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-6 sm:pt-8"
          aria-label={isRtl ? 'وصل حديثاً' : 'New Arrivals'}
        >
          <div className="flex items-center justify-between gap-3 mb-3.5">
            <h2 className="text-lg sm:text-2xl font-extrabold text-[#1E3140] leading-tight">
              {isRtl ? 'وصل حديثاً' : 'New Arrivals'}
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
              <div
                key={p.id}
                className="w-[130px] sm:w-[168px] lg:w-[188px] shrink-0 snap-start"
              >
                <ProductCard product={p} compact />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 9. Brands Section — Image-Based Cards with Semi-Transparent Bottom Overlay */}
      {activeBrands.length > 0 && (
        <section
          className="bg-white border-y border-[#E2EBF0] mt-7 sm:mt-9 py-6 sm:py-8"
          aria-label={isRtl ? 'العلامات التجارية' : 'Brands'}
        >
          <div className="max-w-7xl mx-auto px-2.5 sm:px-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-lg sm:text-2xl font-extrabold text-[#1E3140] leading-tight">
                {isRtl ? 'العلامات التجارية' : 'Brands'}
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
      )}

      {/* Trust & Pharmacy Location Strip */}
      <section className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-8">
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
    </div>
  );
}
