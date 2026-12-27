import React, {useEffect, useMemo, useState} from 'react';
import {RotateCcw, Search, SlidersHorizontal, X} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {TargetAudience} from '../../types/pharmacy';
import {
  AUDIENCE_LABELS,
  matchesShoppingMode,
  searchAndRankProducts,
  SUGGESTED_SEARCH_QUERIES,
} from '../../utils/arabicSearch';
import {getStockState} from '../../utils/format';
import {resolveProductPrice} from '../../utils/promotionsEngine';
import {ProductCard} from '../../components/ProductCard';
import {SkeletonCard} from '../../components/Shared';

const PAGE_SIZE = 12;

export function CatalogPage() {
  const {
    locale,
    shoppingMode,
    products,
    categories,
    brands,
    promotions,
    catalogIntent,
    clearCatalogIntent,
    navigateCustomer,
    isRouteLoading,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [search, setSearch] = useState(catalogIntent.search || '');
  const [selectedCategory, setSelectedCategory] = useState<string>(catalogIntent.categoryId || 'all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(catalogIntent.subcategoryId || 'all');
  const [selectedBrand, setSelectedBrand] = useState<string>(catalogIntent.brandId || 'all');
  const [onlyOffers, setOnlyOffers] = useState<boolean>(Boolean(catalogIntent.onlyOffers));
  const [onlyInStock, setOnlyInStock] = useState<boolean>(false);
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'mode' | TargetAudience>('all');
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
      if (catalogIntent.sort) setSortBy(catalogIntent.sort);
      setVisibleCount(PAGE_SIZE);
      clearCatalogIntent();
    }
  }, [catalogIntent, clearCatalogIntent]);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.order - b.order),
    [categories],
  );
  const activeCategoryObj = activeCategories.find((c) => c.id === selectedCategory);

  const filteredProducts = useMemo(() => {
    const trimmed = search.trim();
    const rankedMap = new Map<string, number>();

    let baseList = products.filter((p) => p.active);
    if (trimmed) {
      const ranked = searchAndRankProducts(products, categories, trimmed, {
        onlyActive: true,
        shoppingMode: 'all',
      });
      ranked.forEach((r, idx) => rankedMap.set(r.product.id, idx));
      baseList = ranked.map((r) => r.product);
    }

    const list = baseList.filter((p) => {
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
      if (selectedSubcategory !== 'all' && p.subcategoryId !== selectedSubcategory) return false;
      if (
        selectedBrand !== 'all' &&
        p.brandId !== selectedBrand &&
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
    categories,
    search,
    audienceFilter,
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

  const displayedProducts = filteredProducts.slice(0, visibleCount);
  const hasFilters =
    search !== '' ||
    audienceFilter !== 'all' ||
    selectedCategory !== 'all' ||
    selectedSubcategory !== 'all' ||
    selectedBrand !== 'all' ||
    onlyOffers ||
    onlyInStock;

  const resetFilters = () => {
    setSearch('');
    setAudienceFilter('all');
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSelectedBrand('all');
    setOnlyOffers(false);
    setOnlyInStock(false);
    setSortBy('featured');
    setVisibleCount(PAGE_SIZE);
  };

  const FiltersPanel = (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-bold text-[#1E3140] mb-3">
          {isRtl ? 'الأقسام الرئيسية والفرعية' : 'Categories'}
        </h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSelectedSubcategory('all');
              setVisibleCount(PAGE_SIZE);
            }}
            className={`w-full text-start px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-between ${
              selectedCategory === 'all'
                ? 'bg-[#E5F1F6] text-[#1D6F8A] font-bold'
                : 'text-[#536878] hover:bg-[#EDF5F9]'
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
                  onClick={() => {
                    setSelectedCategory(cat.id);
                    setSelectedSubcategory('all');
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`w-full text-start px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-between ${
                    active
                      ? 'bg-[#E5F1F6] text-[#1D6F8A] font-bold'
                      : 'text-[#536878] hover:bg-[#EDF5F9]'
                  }`}
                >
                  <span className="truncate">{isRtl ? cat.nameAr : cat.nameEn}</span>
                  <span className="text-xs tabular-nums opacity-75">{count}</span>
                </button>
                {active && cat.subcategories.length > 0 && (
                  <div className="mt-1 ms-3 ps-3 border-s border-[#DCE7EE] space-y-0.5 max-h-60 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => setSelectedSubcategory('all')}
                      className={`w-full text-start px-2.5 py-1.5 rounded-md text-xs ${
                        selectedSubcategory === 'all'
                          ? 'text-[#267E66] font-bold bg-[#EAF6F2]'
                          : 'text-[#6C808F] hover:text-[#1E3140]'
                      }`}
                    >
                      {isRtl ? 'كل الأقسام الفرعية' : 'All Subcategories'}
                    </button>
                    {cat.subcategories.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSelectedSubcategory(sub.id)}
                        className={`w-full text-start px-2.5 py-1.5 rounded-md text-xs ${
                          selectedSubcategory === sub.id
                            ? 'text-[#267E66] font-bold bg-[#EAF6F2]'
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

      <div className="pt-4 border-t border-[#EDF3F7]">
        <label className="block text-sm font-bold text-[#1E3140] mb-2">
          {isRtl ? 'العلامة التجارية' : 'Brand'}
        </label>
        <select
          value={selectedBrand}
          onChange={(e) => {
            setSelectedBrand(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
          className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-sm text-[#1E3140]"
        >
          <option value="all">{isRtl ? 'جميع العلامات التجارية' : 'All Brands'}</option>
          {brands.filter((b) => b.active).map((b) => (
            <option key={b.id} value={b.id}>
              {isRtl ? `${b.nameAr} (${b.name})` : b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="pt-4 border-t border-[#EDF3F7] space-y-3">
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
          className="btn-press w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#EDF5F9] hover:bg-[#DFEEF5] text-sm font-semibold text-[#1D6F8A]"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{isRtl ? 'إعادة ضبط الفلاتر' : 'Reset Filters'}</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Header */}
      <div className="mb-5">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E3140]">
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
        <p className="text-sm text-[#6C808F] mt-1">
          {activeCategoryObj
            ? isRtl
              ? activeCategoryObj.descriptionAr
              : activeCategoryObj.descriptionEn
            : isRtl
            ? 'تصفح 8 أقسام رئيسية بتصنيفات فرعية دقيقة وبحث سريع.'
            : 'Browse 8 hierarchical categories and subcategories.'}
        </p>

        {/* Subcategory quick chips when inside a category */}
        {activeCategoryObj && activeCategoryObj.subcategories.length > 0 && (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedSubcategory('all')}
              className={`btn-press px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 ${
                selectedSubcategory === 'all'
                  ? 'bg-[#267E66] text-white border-[#267E66]'
                  : 'bg-white text-[#536878] border-[#DCE7EE]'
              }`}
            >
              {isRtl ? 'الكل' : 'All'}
            </button>
            {activeCategoryObj.subcategories.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSelectedSubcategory(sub.id)}
                className={`btn-press px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 ${
                  selectedSubcategory === sub.id
                    ? 'bg-[#267E66] text-white border-[#267E66]'
                    : 'bg-white text-[#536878] border-[#DCE7EE]'
                }`}
              >
                {isRtl ? sub.nameAr : sub.nameEn}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Toolbar */}
      <div className="space-y-3 mb-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 flex items-center bg-white border border-[var(--theme-border-tint)] focus-within:border-[var(--theme-primary)] rounded-xl px-3">
            <Search className="w-4 h-4 text-[#6C808F] shrink-0" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder={
                isRtl
                  ? 'ابحث باسم المنتج، الوصف، القسم، المواصفات، أو الكلمات المفتاحية...'
                  : 'Search name, description, category, attributes, or keywords...'
              }
              className="w-full py-2.5 px-2.5 text-sm bg-transparent focus:outline-none"
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="text-[#6C808F]">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="btn-press lg:hidden inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[var(--theme-border-tint)] text-sm font-semibold text-[#1E3140]"
            >
              <SlidersHorizontal className="w-4 h-4 text-[var(--theme-primary)]" />
              <span>{isRtl ? 'تصفية' : 'Filters'}</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[var(--theme-border-tint)] text-sm font-semibold text-[#1E3140]"
            >
              <option value="featured">{isRtl ? 'الترتيب: الأعلى صلة / المميزة' : 'Sort: Relevance / Featured'}</option>
              <option value="popular">{isRtl ? 'الترتيب: الأكثر مبيعاً' : 'Sort: Popular'}</option>
              <option value="newest">{isRtl ? 'الترتيب: الأحدث' : 'Sort: Newest'}</option>
              <option value="price-asc">{isRtl ? 'السعر: من الأقل للأعلى' : 'Price: Low to High'}</option>
              <option value="price-desc">{isRtl ? 'السعر: من الأعلى للأقل' : 'Price: High to Low'}</option>
              <option value="name">{isRtl ? 'الترتيب: حسب الاسم' : 'Sort: Name'}</option>
            </select>
          </div>
        </div>

        {/* Shopping Mode Filter & Suggested Arabic Searches */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                {id: 'all', label: isRtl ? 'الكل' : 'All'},
                {
                  id: 'mode',
                  label: isRtl
                    ? `حسب وضعي (${shoppingMode === 'women' ? 'النساء' : 'الرجال'})`
                    : `My Mode (${shoppingMode})`,
                },
                {id: 'men', label: isRtl ? AUDIENCE_LABELS.men.ar : AUDIENCE_LABELS.men.en},
                {id: 'women', label: isRtl ? AUDIENCE_LABELS.women.ar : AUDIENCE_LABELS.women.en},
                {id: 'shared', label: isRtl ? AUDIENCE_LABELS.shared.ar : AUDIENCE_LABELS.shared.en},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setAudienceFilter(opt.id);
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`btn-press px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                  audienceFilter === opt.id
                    ? 'bg-[var(--theme-primary)] text-white border-[var(--theme-primary)]'
                    : 'bg-white text-[#536878] border-[var(--theme-border-tint)] hover:bg-[var(--theme-soft)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span className="hidden sm:inline text-[#C3D5E0]">|</span>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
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
                className="btn-press px-2.5 py-1 rounded-lg bg-[var(--theme-soft)] text-[#354B5C] hover:text-[var(--theme-primary)] text-[11px] font-semibold whitespace-nowrap shrink-0"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="hidden lg:block lg:col-span-3 bg-white rounded-2xl border border-[#DCE7EE] p-5 sticky top-24">
          {FiltersPanel}
        </aside>

        <div className="lg:col-span-9">
          <div className="flex items-center justify-between text-xs text-[#6C808F] mb-4">
            <span className="tabular-nums">
              {isRtl
                ? `عرض ${displayedProducts.length} من أصل ${filteredProducts.length} منتج`
                : `Showing ${displayedProducts.length} of ${filteredProducts.length}`}
            </span>
            {hasFilters && (
              <button type="button" onClick={resetFilters} className="text-[#1D6F8A] font-semibold hover:underline">
                {isRtl ? 'مسح الفلاتر' : 'Clear filters'}
              </button>
            )}
          </div>

          {isRouteLoading ? (
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
              {Array.from({length: 6}).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          ) : displayedProducts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#DCE7EE] p-12 text-center">
              <h3 className="text-lg font-bold text-[#1E3140]">
                {isRtl ? 'لا توجد منتجات مطابقة' : 'No matching products'}
              </h3>
              <div className="flex flex-wrap justify-center gap-3 mt-5">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="btn-press px-4 py-2.5 rounded-xl bg-[#EDF5F9] text-sm font-semibold text-[#1D6F8A]"
                >
                  {isRtl ? 'إعادة ضبط الفلاتر' : 'Reset'}
                </button>
                <button
                  type="button"
                  onClick={() => navigateCustomer('request')}
                  className="btn-press px-4 py-2.5 rounded-xl bg-[#1D6F8A] text-sm font-semibold text-white"
                >
                  {isRtl ? 'طلب توفير منتج' : 'Request Product'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {displayedProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>

              {filteredProducts.length > visibleCount && (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="btn-press px-6 py-2.5 rounded-xl bg-white border border-[#C3D5E0] hover:bg-[#EDF5F9] text-sm font-bold text-[#1E3140]"
                  >
                    {isRtl
                      ? `عرض المزيد (${filteredProducts.length - visibleCount} متبقٍ)`
                      : `Load More (${filteredProducts.length - visibleCount})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-[#1E3140]/35" onClick={() => setMobileFiltersOpen(false)} />
          <div className="relative w-80 max-w-[85vw] bg-white h-full overflow-y-auto p-5 shadow-xl">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#DCE7EE]">
              <h2 className="text-base font-bold text-[#1E3140]">{isRtl ? 'تصفية المنتجات' : 'Filters'}</h2>
              <button type="button" onClick={() => setMobileFiltersOpen(false)} className="p-1.5 rounded-lg hover:bg-[#EDF5F9]">
                <X className="w-5 h-5" />
              </button>
            </div>
            {FiltersPanel}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="w-full mt-6 py-2.5 rounded-xl bg-[#1D6F8A] text-white text-sm font-bold"
            >
              {isRtl ? `عرض النتائج (${filteredProducts.length})` : `Show Results (${filteredProducts.length})`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
