import React, {useEffect, useMemo, useState} from 'react';
import {LayoutGrid, RotateCcw, Search, SlidersHorizontal, X} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {ProductAudienceFilter, TargetAudience} from '../../types/pharmacy';
import {
  matchesShoppingMode,
  searchAndRankProducts,
  SUGGESTED_SEARCH_QUERIES,
} from '../../utils/arabicSearch';
import {searchProductsCatalog} from '../../utils/productSearch';
import {getStockState} from '../../utils/format';
import {PRODUCT_AUDIENCE_FILTERS, productMatchesAudienceFilter} from '../../utils/productMeta';
import {resolveProductPrice} from '../../utils/promotionsEngine';
import {AudienceFilterBar} from '../../components/AudienceFilterBar';
import {ProductCard} from '../../components/ProductCard';
import {CategoryImage, SkeletonCard} from '../../components/Shared';

const PAGE_SIZE = 12;

export function CatalogPage() {
  const {
    locale,
    shoppingMode,
    products,
    categories,
    subcategoriesSheet,
    productMeta,
    brands,
    promotions,
    catalogIntent,
    clearCatalogIntent,
    navigateCustomer,
    isRouteLoading,
    remoteSync,
    refreshPublicCatalog,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [search, setSearch] = useState(catalogIntent.search || '');
  const [selectedCategory, setSelectedCategory] = useState<string>(catalogIntent.categoryId || 'all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(catalogIntent.subcategoryId || 'all');
  const [selectedBrand, setSelectedBrand] = useState<string>(catalogIntent.brandId || 'all');
  const [onlyOffers, setOnlyOffers] = useState<boolean>(Boolean(catalogIntent.onlyOffers));
  const [onlyInStock, setOnlyInStock] = useState<boolean>(false);
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'mode' | TargetAudience>('all');
  const [customerAudience, setCustomerAudience] = useState<ProductAudienceFilter | null>(
    catalogIntent.audienceFilter || null,
  );
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'price-asc' | 'price-desc' | 'name' | 'popular'>(
    catalogIntent.sort || 'featured',
  );
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    if (Object.keys(catalogIntent).length > 0) {
      setSearch(catalogIntent.search || '');
      setSelectedCategory(catalogIntent.categoryId || 'all');
      setSelectedSubcategory(catalogIntent.subcategoryId || 'all');
      setSelectedBrand(catalogIntent.brandId || 'all');
      setOnlyOffers(Boolean(catalogIntent.onlyOffers));
      if (catalogIntent.audienceFilter !== undefined) {
        setCustomerAudience(catalogIntent.audienceFilter || null);
      }
      if (catalogIntent.sort) setSortBy(catalogIntent.sort);
      setVisibleCount(PAGE_SIZE);
      clearCatalogIntent();
    }
  }, [catalogIntent, clearCatalogIntent]);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.order - b.order),
    [categories],
  );
  const activeProductsCount = useMemo(
    () => products.filter((p) => p.active).length,
    [products],
  );
  const activeCategoryObj = activeCategories.find((c) => c.id === selectedCategory);

  const activeCategorySubcategories = useMemo(() => {
    if (!activeCategoryObj) return [];
    const byId = new Map<string, {id: string; nameAr: string; nameEn: string}>();
    for (const sub of activeCategoryObj.subcategories) {
      if (sub.active === false) continue;
      byId.set(sub.id, {id: sub.id, nameAr: sub.nameAr, nameEn: sub.nameEn});
    }
    const sheetSubs = subcategoriesSheet
      .filter((s) => s.categoryId === activeCategoryObj.id && s.active !== false)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    for (const s of sheetSubs) {
      if (!byId.has(s.id)) {
        byId.set(s.id, {id: s.id, nameAr: s.name, nameEn: s.name});
      }
    }
    return Array.from(byId.values());
  }, [activeCategoryObj, subcategoriesSheet]);

  const filteredProducts = useMemo(() => {
    const trimmed = search.trim();
    const rankedMap = new Map<string, number>();

    let baseList = products.filter((p) => p.active);
    if (trimmed) {
      const activeEnriched = baseList.map((p) => {
        const m = productMeta[p.id];
        return {
          ...p,
          sku: m?.sku || p.sku,
          barcode: m?.barcode,
          manufacturer: m?.manufacturer,
          activeIngredient: m?.activeIngredient,
          searchSynonyms: m?.searchSynonyms,
          tags: [...(p.tags || []), ...(m?.tags || [])],
        };
      });
      const extRanked = searchProductsCatalog(activeEnriched, trimmed, brands);
      const legacyRanked = searchAndRankProducts(products, categories, trimmed, {
        onlyActive: true,
        shoppingMode: 'all',
      });
      const byId = new Map(baseList.map((p) => [p.id, p]));
      const merged: typeof baseList = [];
      const seenIds = new Set<string>();
      for (const r of extRanked) {
        const orig = byId.get(r.id);
        if (orig && !seenIds.has(orig.id)) {
          seenIds.add(orig.id);
          rankedMap.set(orig.id, merged.length);
          merged.push(orig);
        }
      }
      for (const r of legacyRanked) {
        if (!seenIds.has(r.product.id)) {
          seenIds.add(r.product.id);
          rankedMap.set(r.product.id, merged.length);
          merged.push(r.product);
        }
      }
      baseList = merged;
    }

    const list = baseList.filter((p) => {
      const meta = productMeta[p.id];
      if (customerAudience && !productMatchesAudienceFilter(p, customerAudience, productMeta)) {
        return false;
      }
      if (audienceFilter === 'mode' && !matchesShoppingMode(p.targetAudience, shoppingMode)) {
        return false;
      }
      if (
        audienceFilter !== 'all' &&
        audienceFilter !== 'mode' &&
        (p.targetAudience || 'shared') !== audienceFilter
      ) {
        return false;
      }
      if (
        selectedCategory !== 'all' &&
        p.categoryId !== selectedCategory &&
        !p.extraCategoryIds?.includes(selectedCategory)
      ) {
        return false;
      }
      if (
        selectedSubcategory !== 'all' &&
        p.subcategoryId !== selectedSubcategory &&
        meta?.subcategoryId !== selectedSubcategory
      ) {
        return false;
      }
      if (
        selectedBrand !== 'all' &&
        p.brandId !== selectedBrand &&
        meta?.brandId !== selectedBrand &&
        p.brand.toLowerCase() !== selectedBrand.toLowerCase()
      ) {
        return false;
      }
      if (onlyOffers && resolveProductPrice(p, promotions).discountAmount <= 0) return false;
      if (onlyInStock && getStockState(p) === 'out') return false;
      return true;
    });

    // When searching with default sort, strictly keep priority ranking from arabicSearch
    if (trimmed && sortBy === 'featured') {
      return [...list].sort(
        (a, b) => (rankedMap.get(a.id) ?? 9999) - (rankedMap.get(b.id) ?? 9999),
      );
    }

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'price-asc':
          return resolveProductPrice(a, promotions).finalPrice - resolveProductPrice(b, promotions).finalPrice;
        case 'price-desc':
          return resolveProductPrice(b, promotions).finalPrice - resolveProductPrice(a, promotions).finalPrice;
        case 'newest':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'popular':
          return b.soldCount - a.soldCount;
        case 'name':
          return (isRtl ? a.nameAr : a.nameEn).localeCompare(isRtl ? b.nameAr : b.nameEn);
        default:
          return Number(b.featured) - Number(a.featured) || b.soldCount - a.soldCount;
      }
    });
  }, [
    products,
    productMeta,
    brands,
    categories,
    search,
    audienceFilter,
    customerAudience,
    shoppingMode,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    onlyOffers,
    onlyInStock,
    sortBy,
    isRtl,
    promotions,
  ]);

  const remainingAfterAudience = useMemo(() => {
    if (!customerAudience) return [];
    const matchedIds = new Set(filteredProducts.map((p) => p.id));
    return products.filter((p) => p.active && !matchedIds.has(p.id));
  }, [customerAudience, filteredProducts, products]);

  const activeAudienceLabel = customerAudience
    ? PRODUCT_AUDIENCE_FILTERS.find((f) => f.id === customerAudience)?.[isRtl ? 'labelAr' : 'labelEn'] || ''
    : '';

  const displayedProducts = filteredProducts.slice(0, visibleCount);
  const hasFilters =
    search !== '' ||
    customerAudience !== null ||
    audienceFilter !== 'all' ||
    selectedCategory !== 'all' ||
    selectedSubcategory !== 'all' ||
    selectedBrand !== 'all' ||
    onlyOffers ||
    onlyInStock;

  const activeFilterCount =
    (customerAudience !== null ? 1 : 0) +
    (audienceFilter !== 'all' ? 1 : 0) +
    (selectedBrand !== 'all' ? 1 : 0) +
    (onlyOffers ? 1 : 0) +
    (onlyInStock ? 1 : 0);

  const resetFilters = () => {
    setSearch('');
    setCustomerAudience(null);
    setAudienceFilter('all');
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setOnlyOffers(false);
    setOnlyInStock(false);
    setSortBy('featured');
    setVisibleCount(PAGE_SIZE);
  };

  const selectCategory = (catId: string) => {
    setSelectedCategory(catId);
    setSelectedSubcategory('all');
    setVisibleCount(PAGE_SIZE);
  };

  const FiltersPanel = (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-bold text-[#1E3140] mb-2.5">
          {isRtl ? 'الأقسام الرئيسية والفرعية' : 'Categories'}
        </h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => selectCategory('all')}
            className={`w-full text-start px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-between ${
              selectedCategory === 'all'
                ? 'bg-[var(--theme-soft)] text-[var(--theme-primary)] font-bold'
                : 'text-[#536878] hover:bg-[#F4F7FA]'
            }`}
          >
            <span>{isRtl ? 'جميع المنتجات' : 'All Products'}</span>
            <span className="text-xs tabular-nums opacity-75">
              {products.filter((p) => p.active).length}
            </span>
          </button>
          {activeCategories.map((cat) => {
            const count = products.filter(
              (p) => p.active && (p.categoryId === cat.id || p.extraCategoryIds?.includes(cat.id)),
            ).length;
            const active = selectedCategory === cat.id;
            return (
              <div key={cat.id}>
                <button
                  type="button"
                  onClick={() => selectCategory(cat.id)}
                  className={`w-full text-start px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-between ${
                    active
                      ? 'bg-[var(--theme-soft)] text-[var(--theme-primary)] font-bold'
                      : 'text-[#536878] hover:bg-[#F4F7FA]'
                  }`}
                >
                  <span className="truncate">{isRtl ? cat.nameAr : cat.nameEn}</span>
                  <span className="text-xs tabular-nums opacity-75">{count}</span>
                </button>
                {active && cat.subcategories.length > 0 && (
                  <div className="mt-1 ms-3 ps-3 border-s border-[#E2EBF0] space-y-0.5 max-h-60 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubcategory('all');
                        setVisibleCount(PAGE_SIZE);
                      }}
                      className={`w-full text-start px-2.5 py-1.5 rounded-md text-xs ${
                        selectedSubcategory === 'all'
                          ? 'text-[var(--theme-accent)] font-bold bg-[var(--theme-accent-soft)]'
                          : 'text-[#6C808F] hover:text-[#1E3140]'
                      }`}
                    >
                      {isRtl ? 'كل الأقسام الفرعية' : 'All Subcategories'}
                    </button>
                    {cat.subcategories.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setSelectedSubcategory(sub.id);
                          setVisibleCount(PAGE_SIZE);
                        }}
                        className={`w-full text-start px-2.5 py-1.5 rounded-md text-xs ${
                          selectedSubcategory === sub.id
                            ? 'text-[var(--theme-accent)] font-bold bg-[var(--theme-accent-soft)]'
                            : 'text-[#6C808F] hover:text-[#1E3140]'
                        }`}
                      >
                        {isRtl ? sub.nameAr : sub.nameEn}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="pt-4 border-t border-[#EFF4F7]">
        <label className="block text-sm font-bold text-[#1E3140] mb-2">
          {isRtl ? 'العلامة التجارية' : 'Brand'}
        </label>
        <select
          value={selectedBrand}
          onChange={(e) => {
            setSelectedBrand(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
          className="w-full px-3 py-2 rounded-lg border border-[#E2EBF0] bg-[#F6F9FB] text-sm text-[#1E3140] focus:border-[var(--theme-primary)] focus:outline-none"
        >
          <option value="all">{isRtl ? 'جميع العلامات التجارية' : 'All Brands'}</option>
          {brands.filter((b) => b.active).map((b) => (
            <option key={b.id} value={b.id}>
              {isRtl ? `${b.nameAr} (${b.name})` : b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="pt-4 border-t border-[#EFF4F7] space-y-3">
        <label className="flex items-center gap-2.5 cursor-pointer text-sm text-[#354B5C]">
          <input
            type="checkbox"
            checked={onlyOffers}
            onChange={(e) => {
              setOnlyOffers(e.target.checked);
              setVisibleCount(PAGE_SIZE);
            }}
            className="w-4 h-4 accent-[#267E66]"
          />
          <span>{isRtl ? 'عرض العروض والخصومات فقط' : 'Discounted items only'}</span>
        </label>
        <label className="flex items-center gap-2.5 cursor-pointer text-sm text-[#354B5C]">
          <input
            type="checkbox"
            checked={onlyInStock}
            onChange={(e) => {
              setOnlyInStock(e.target.checked);
              setVisibleCount(PAGE_SIZE);
            }}
            className="w-4 h-4 accent-[#1D6F8A]"
          />
          <span>{isRtl ? 'المتوفر بالمخزون فقط' : 'In stock only'}</span>
        </label>
      </div>

      {hasFilters && (
        <button
          type="button"
          onClick={resetFilters}
          className="btn-press w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#EFF5F9] hover:bg-[#E2EEF4] text-sm font-semibold text-[var(--theme-primary)]"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{isRtl ? 'إعادة ضبط الفلاتر' : 'Reset Filters'}</span>
        </button>
      )}
    </div>
  );

  return (
    <div>
      {/* 1. Sticky Prominent Search Bar directly under header */}
      <div className="sticky top-14 sm:top-16 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2EBF0]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5">
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center bg-[#F4F7FA] border border-[#DCE6EC] focus-within:border-[var(--theme-primary)] focus-within:bg-white focus-within:ring-2 focus-within:ring-[var(--theme-primary)]/15 rounded-full ps-3.5 pe-2 h-11 transition-colors min-w-0">
              <Search className="w-4.5 h-4.5 text-[#6C808F] shrink-0" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder={isRtl ? 'ابحث عن دواء أو منتج...' : 'Search for a medicine or product...'}
                aria-label={isRtl ? 'ابحث عن دواء أو منتج' : 'Search products'}
                className="flex-1 bg-transparent text-sm text-[#1E3140] placeholder:text-[#788D9B] px-2.5 py-2 focus:outline-none min-w-0"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className="p-1.5 text-[#6C808F] hover:text-[#1E3140]"
                  aria-label="مسح البحث"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="btn-press lg:hidden relative inline-flex items-center justify-center gap-1.5 h-11 px-3.5 rounded-full bg-white border border-[#E2EBF0] text-xs font-bold text-[#1E3140] shrink-0"
              aria-label={isRtl ? 'تصفية المنتجات' : 'Filter products'}
            >
              <SlidersHorizontal className="w-4 h-4 text-[var(--theme-primary)]" />
              <span className="hidden sm:inline">{isRtl ? 'تصفية' : 'Filter'}</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--theme-primary)] text-white text-[10px] font-bold tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 2. Horizontal Scrollable Real-Category Strip */}
      <section
        className="bg-white border-b border-[#E2EBF0]"
        aria-label={isRtl ? 'الأقسام الرئيسية' : 'Main categories'}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3">
          <div className="flex items-start gap-3 sm:gap-5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => selectCategory('all')}
              className="btn-press group flex flex-col items-center gap-1.5 w-[64px] sm:w-[74px] shrink-0 focus-visible:outline-none"
            >
              <div
                className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center transition-all border ${
                  selectedCategory === 'all'
                    ? 'bg-[var(--theme-primary)] text-white border-[var(--theme-primary)] shadow-sm'
                    : 'bg-[#F4F7FA] text-[#536878] border-[#E2EBF0] group-hover:border-[var(--theme-primary)]/40'
                }`}
              >
                <LayoutGrid className="w-5 h-5" />
              </div>
              <span
                className={`text-[11px] sm:text-xs leading-tight text-center line-clamp-2 ${
                  selectedCategory === 'all'
                    ? 'font-extrabold text-[var(--theme-primary)]'
                    : 'font-semibold text-[#536878]'
                }`}
              >
                {isRtl ? 'الكل' : 'All'}
              </span>
            </button>

            {activeCategories.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => selectCategory(cat.id)}
                  className="btn-press group flex flex-col items-center gap-1.5 w-[64px] sm:w-[74px] shrink-0 focus-visible:outline-none"
                >
                  <div
                    className={`rounded-2xl p-0.5 transition-all border-2 ${
                      isSelected
                        ? 'border-[var(--theme-primary)] bg-[var(--theme-soft)] shadow-xs'
                        : 'border-transparent bg-transparent group-hover:border-[#CBD9E2]'
                    }`}
                  >
                    <CategoryImage
                      src={cat.image}
                      alt={isRtl ? cat.nameAr : cat.nameEn}
                      iconName={cat.iconName}
                      accentTone={cat.accentTone}
                      className="w-12 h-12 sm:w-13 sm:h-13 rounded-[14px]"
                      iconClassName="w-5 h-5"
                    />
                  </div>
                  <span
                    className={`text-[11px] sm:text-xs leading-tight text-center line-clamp-2 ${
                      isSelected
                        ? 'font-extrabold text-[var(--theme-primary)]'
                        : 'font-semibold text-[#536878]'
                    }`}
                  >
                    {isRtl ? cat.nameAr : cat.nameEn}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 3. Compact Subcategory Row when a category is selected */}
          {activeCategoryObj && activeCategorySubcategories.length > 0 && (
            <div className="mt-3 pt-2.5 border-t border-[#EFF4F7] flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedSubcategory('all');
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`btn-press px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 min-h-[34px] ${
                  selectedSubcategory === 'all'
                    ? 'bg-[var(--theme-accent)] text-white border-[var(--theme-accent)]'
                    : 'bg-[#F6F9FB] text-[#536878] border-[#E2EBF0] hover:bg-[#EDF3F7]'
                }`}
              >
                {isRtl ? 'كل الفرعي' : 'All'}
              </button>
              {activeCategorySubcategories.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setSelectedSubcategory(sub.id);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`btn-press px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 min-h-[34px] ${
                    selectedSubcategory === sub.id
                      ? 'bg-[var(--theme-accent)] text-white border-[var(--theme-accent)]'
                      : 'bg-[#F6F9FB] text-[#536878] border-[#E2EBF0] hover:bg-[#EDF3F7]'
                  }`}
                >
                  {isRtl ? sub.nameAr : sub.nameEn}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Main Catalog Area */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-7">
        {/* Heading + compact sort & audience controls */}
        <div className="flex flex-col gap-3 mb-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] truncate">
                {activeCategoryObj
                  ? isRtl
                    ? activeCategoryObj.nameAr
                    : activeCategoryObj.nameEn
                  : onlyOffers
                  ? isRtl
                    ? 'العروض والتخفيضات النشطة'
                    : 'Active Offers'
                  : isRtl
                  ? 'الأقسام وكتالوج المنتجات'
                  : 'Categories & Catalog'}
              </h1>
              {activeCategoryObj?.descriptionAr && (
                <p className="text-xs sm:text-sm text-[#6C808F] mt-0.5 line-clamp-1">
                  {isRtl ? activeCategoryObj.descriptionAr : activeCategoryObj.descriptionEn}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label={isRtl ? 'ترتيب المنتجات' : 'Sort products'}
                className="h-9 px-3 rounded-lg bg-white border border-[#E2EBF0] text-xs sm:text-sm font-semibold text-[#1E3140] focus:border-[var(--theme-primary)] focus:outline-none"
              >
                <option value="featured">{isRtl ? 'الأعلى صلة / المميزة' : 'Relevance / Featured'}</option>
                <option value="popular">{isRtl ? 'الأكثر مبيعاً' : 'Popular'}</option>
                <option value="newest">{isRtl ? 'الأحدث' : 'Newest'}</option>
                <option value="price-asc">{isRtl ? 'السعر: الأقل أولاً' : 'Price: Low to High'}</option>
                <option value="price-desc">{isRtl ? 'السعر: الأعلى أولاً' : 'Price: High to Low'}</option>
                <option value="name">{isRtl ? 'حسب الاسم' : 'Name'}</option>
              </select>
            </div>
          </div>

          {/* 5 Customer Audience Filters + Suggested Arabic Searches */}
          <div className="flex flex-col gap-2">
            <AudienceFilterBar
              selected={customerAudience}
              onSelect={(next) => {
                setCustomerAudience(next);
                setVisibleCount(PAGE_SIZE);
              }}
              matchCount={customerAudience ? filteredProducts.length : undefined}
              isRtl={isRtl}
              compact
            />

            <span className="hidden sm:inline text-[#CBD8E1]">|</span>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <span className="text-[11px] font-semibold text-[#6C808F] whitespace-nowrap">
                {isRtl ? 'بحث مقترح:' : 'Suggestions:'}
              </span>
              {SUGGESTED_SEARCH_QUERIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setSearch(q);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className="btn-press px-2.5 py-1 rounded-lg bg-[#EFF5F9] text-[#354B5C] hover:text-[var(--theme-primary)] text-[11px] font-semibold whitespace-nowrap shrink-0"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          <aside className="hidden lg:block lg:col-span-3 bg-white rounded-2xl border border-[#E2EBF0] p-4 sticky top-[132px]">
            {FiltersPanel}
          </aside>

          <div className="lg:col-span-9 min-w-0">
            <div className="flex items-center justify-between text-xs text-[#6C808F] mb-3">
              <span className="tabular-nums">
                {isRtl
                  ? `عرض ${displayedProducts.length} من أصل ${filteredProducts.length} منتج`
                  : `Showing ${displayedProducts.length} of ${filteredProducts.length}`}
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[var(--theme-primary)] font-semibold hover:underline"
                >
                  {isRtl ? 'مسح الفلاتر' : 'Clear filters'}
                </button>
              )}
            </div>

            {isRouteLoading || (remoteSync.catalogStatus === 'loading' && activeProductsCount === 0) ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5 lg:gap-4">
                {Array.from({length: 8}).map((_, i) => (
                  <SkeletonCard key={i} />
                ))}
              </div>
            ) : displayedProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2EBF0] p-8 sm:p-12 text-center">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EFF5F9] text-[var(--theme-primary)] flex items-center justify-center mb-3">
                  <Search className="w-5 h-5" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#1E3140]">
                  {activeProductsCount === 0 && remoteSync.catalogStatus === 'error'
                    ? isRtl
                      ? 'تعذّر تحميل المنتجات من الخادم حالياً'
                      : 'Could not load products from the server'
                    : activeProductsCount === 0 && remoteSync.catalogStatus === 'unavailable'
                    ? isRtl
                      ? 'تعذّر الاتصال بواجهة المتجر (/api/catalog) في بيئة الاستضافة الحالية'
                      : 'Catalog API (/api/catalog) is unavailable on this host'
                    : isRtl
                    ? 'لا توجد منتجات مطابقة'
                    : 'No matching products'}
                </h3>
                <p className="text-xs sm:text-sm text-[#6C808F] mt-1 max-w-md mx-auto">
                  {activeProductsCount === 0 && remoteSync.catalogStatus === 'error'
                    ? remoteSync.error ||
                      (isRtl
                        ? 'تحقق من الاتصال بالإنترنت أو حاول إعادة تحميل الكتالوج.'
                        : 'Please check your connection and retry loading the catalog.')
                    : activeProductsCount === 0 && remoteSync.catalogStatus === 'unavailable'
                    ? isRtl
                      ? 'يجب فتح المتجر عبر استضافة Cloudflare Worker المربوطة بـ Google Apps Script لعرض المنتجات الحية.'
                      : 'Open the storefront via the Cloudflare Worker connected to Google Apps Script to load live products.'
                    : search.trim()
                    ? isRtl
                      ? `لم نعثر على نتائج مطابقة لعبارة «${search.trim()}». جرب تعديل البحث أو إزالة الفلاتر.`
                      : `No results matched "${search.trim()}". Try editing your search or clearing filters.`
                    : isRtl
                    ? 'جرب اختيار قسم آخر أو إعادة ضبط الفلاتر لعرض جميع المنتجات.'
                    : 'Try another category or reset filters to browse all products.'}
                </p>
                <div className="flex flex-wrap justify-center gap-2.5 mt-5">
                  {activeProductsCount === 0 &&
                  (remoteSync.catalogStatus === 'error' || remoteSync.catalogStatus === 'unavailable') ? (
                    <button
                      type="button"
                      onClick={() => void refreshPublicCatalog()}
                      className="btn-press inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-sm font-semibold text-white min-h-[44px]"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{isRtl ? 'إعادة المحاولة' : 'Retry'}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="btn-press px-4 py-2.5 rounded-xl bg-[#EFF5F9] hover:bg-[#E2EEF4] text-sm font-semibold text-[var(--theme-primary)] min-h-[44px]"
                      >
                        {isRtl ? 'إعادة ضبط الفلاتر' : 'Reset'}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateCustomer('request')}
                        className="btn-press px-4 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-sm font-semibold text-white min-h-[44px]"
                      >
                        {isRtl ? 'طلب توفير منتج' : 'Request Product'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5 lg:gap-4">
                  {displayedProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>

                {filteredProducts.length > visibleCount && (
                  <div className="mt-7 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                      className="btn-press px-6 py-2.5 rounded-xl bg-white border border-[#DCE6EC] hover:bg-[#EFF5F9] text-sm font-bold text-[#1E3140] min-h-[44px]"
                    >
                      {isRtl
                        ? `عرض المزيد (${filteredProducts.length - visibleCount} متبقٍ)`
                        : `Load More (${filteredProducts.length - visibleCount})`}
                    </button>
                  </div>
                )}

                {customerAudience && remainingAfterAudience.length > 0 && (
                  <section className="mt-10 pt-6 border-t border-[#E2EBF0] space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base sm:text-lg font-extrabold text-[#354B5C]">
                        {isRtl
                          ? `تصفح باقي منتجات المتجر غير المصنفة ضمن «${activeAudienceLabel}» (${remainingAfterAudience.length})`
                          : `Browse Remaining Products (${remainingAfterAudience.length})`}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setCustomerAudience(null)}
                        className="text-xs font-bold text-[var(--theme-primary)] hover:underline whitespace-nowrap"
                      >
                        {isRtl ? 'العودة لكل المنتجات' : 'Back to all'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
                      {remainingAfterAudience.map((p) => (
                        <ProductCard key={p.id} product={p} compact />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-[#1E3140]/35" onClick={() => setMobileFiltersOpen(false)} />
          <div className="relative w-80 max-w-[86vw] bg-white h-full overflow-y-auto p-5 shadow-xl flex flex-col">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#E2EBF0]">
              <h2 className="text-base font-bold text-[#1E3140]">{isRtl ? 'تصفية المنتجات' : 'Filters'}</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-[#EFF5F9]"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1">{FiltersPanel}</div>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="btn-press w-full mt-5 py-3 rounded-xl bg-[var(--theme-primary)] text-white text-sm font-bold min-h-[44px]"
            >
              {isRtl ? `عرض النتائج (${filteredProducts.length})` : `Show Results (${filteredProducts.length})`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
