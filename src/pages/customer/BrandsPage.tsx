import React, {useMemo, useState} from 'react';
import {ArrowLeft, ArrowRight, Search, Tag} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {Brand, Product} from '../../types/pharmacy';
import {getActivePromotions, resolveProductPrice} from '../../utils/promotionsEngine';
import {normalizeSearchText} from '../../utils/productSearch';
import {ProductCard} from '../../components/ProductCard';

function productMatchesBrand(product: Product, brand: Brand, metaBrandId?: string): boolean {
  if (product.brandId && product.brandId === brand.id) return true;
  if (metaBrandId && metaBrandId === brand.id) return true;
  const pBrand = (product.brand || '').trim().toLowerCase();
  if (!pBrand) return false;
  const enName = brand.name.trim().toLowerCase();
  const arName = (brand.nameAr || '').trim().toLowerCase();
  return (Boolean(enName) && pBrand === enName) || (Boolean(arName) && pBrand === arName);
}

export function BrandsPage() {
  const {locale, brands, categories, products, productMeta, promotions, activeBrandId, customerRoute, navigateCustomer} =
    usePharmacy();
  const isRtl = locale === 'ar';
  const BackArrow = isRtl ? ArrowRight : ArrowLeft;

  const [catFilter, setCatFilter] = useState('all');
  const [brandQuery, setBrandQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'price-asc' | 'price-desc' | 'newest'>('popular');

  const activeBrands = useMemo(
    () => brands.filter((b) => b.active).sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [brands],
  );
  const filteredBrands = useMemo(() => {
    const q = normalizeSearchText(brandQuery);
    if (!q) return activeBrands;
    return activeBrands.filter((b) =>
      normalizeSearchText(`${b.nameAr} ${b.name} ${b.descriptionAr} ${b.descriptionEn}`).includes(q),
    );
  }, [activeBrands, brandQuery]);
  const selectedBrand = customerRoute === 'brand' ? activeBrands.find((b) => b.id === activeBrandId) : null;

  const brandProducts = useMemo(() => {
    if (!selectedBrand) return [];
    const list = products.filter((p) => {
      if (!p.active) return false;
      if (!productMatchesBrand(p, selectedBrand, productMeta[p.id]?.brandId)) return false;
      if (catFilter !== 'all' && p.categoryId !== catFilter && !p.extraCategoryIds?.includes(catFilter)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'price-asc':
          return resolveProductPrice(a, promotions).finalPrice - resolveProductPrice(b, promotions).finalPrice;
        case 'price-desc':
          return resolveProductPrice(b, promotions).finalPrice - resolveProductPrice(a, promotions).finalPrice;
        case 'newest': {
          const ta = Date.parse(a.createdAt || '');
          const tb = Date.parse(b.createdAt || '');
          const va = Number.isFinite(ta) ? ta : 0;
          const vb = Number.isFinite(tb) ? tb : 0;
          return vb - va;
        }
        default:
          return b.soldCount - a.soldCount;
      }
    });
  }, [selectedBrand, products, catFilter, sortBy, promotions]);

  if (customerRoute === 'brand' && !selectedBrand) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-4">
        <button
          type="button"
          onClick={() => navigateCustomer('brands')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#536878] hover:text-[#1D6F8A]"
        >
          <BackArrow className="w-4 h-4" />
          <span>{isRtl ? 'العودة إلى العلامات التجارية' : 'Back to Brands'}</span>
        </button>
        <div className="bg-white rounded-2xl border border-[#E2EBF0] p-10 text-center space-y-2">
          <h1 className="text-lg font-extrabold text-[#1E3140]">
            {isRtl ? 'لم يتم العثور على هذه العلامة التجارية' : 'Brand not found'}
          </h1>
          <p className="text-xs sm:text-sm text-[#6C808F]">
            {isRtl
              ? 'قد تكون هذه العلامة غير نشطة أو تمت إزالتها.'
              : 'This brand may be inactive or removed.'}
          </p>
        </div>
      </div>
    );
  }

  if (selectedBrand) {
    const brandPromos = getActivePromotions(promotions).filter(
      (pr) =>
        pr.type === 'brand_discount' &&
        pr.brandIds?.some((bid) => {
          const normalized = bid.trim().toLowerCase();
          if (!normalized) return false;
          return (
            bid === selectedBrand.id ||
            normalized === selectedBrand.name.trim().toLowerCase() ||
            (Boolean(selectedBrand.nameAr) && normalized === selectedBrand.nameAr.trim().toLowerCase())
          );
        }),
    );

    const activeCategories = categories.filter((c) => c.active);
    const displayName = isRtl ? selectedBrand.nameAr || selectedBrand.name : selectedBrand.name || selectedBrand.nameAr;

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <button
          type="button"
          onClick={() => navigateCustomer('brands')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#536878] hover:text-[#1D6F8A]"
        >
          <BackArrow className="w-4 h-4" />
          <span>{isRtl ? 'العودة إلى العلامات التجارية' : 'Back to Brands'}</span>
        </button>

        {/* Image-based brand banner header with overlaid brand name */}
        <div className="relative rounded-2xl overflow-hidden border border-[#DCE7EE] bg-gradient-to-br from-[#EAF3F8] to-[#DCEBF2] h-36 sm:h-48">
          {(selectedBrand.coverImageUrl || selectedBrand.logo) && (
            <img
              src={selectedBrand.coverImageUrl || selectedBrand.logo}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0F2433]/40 via-transparent to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 px-4 sm:px-6 py-3 sm:py-4 bg-[#0F2433]/55 backdrop-blur-[4px] border-t border-white/15 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <h1 className="text-xl sm:text-3xl font-extrabold text-white truncate drop-shadow-xs">
                {displayName}
              </h1>
              {(isRtl ? selectedBrand.descriptionAr : selectedBrand.descriptionEn) && (
                <p className="text-xs sm:text-sm text-white/90 line-clamp-2 max-w-2xl">
                  {isRtl ? selectedBrand.descriptionAr : selectedBrand.descriptionEn}
                </p>
              )}
            </div>
            {brandPromos.length > 0 && (
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E6652] bg-[#EAF6F2]/95 px-3 py-1.5 rounded-lg shrink-0 self-start sm:self-end">
                <Tag className="w-3.5 h-3.5" />
                <span>{brandPromos[0].nameAr}</span>
              </div>
            )}
          </div>
        </div>

        {/* Category filter & sort */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setCatFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 ${
                catFilter === 'all'
                  ? 'bg-[var(--theme-primary)] text-white border-[var(--theme-primary)]'
                  : 'bg-white text-[#536878] border-[#E2EBF0]'
              }`}
            >
              {isRtl ? 'كل الأقسام' : 'All Categories'}
            </button>
            {activeCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCatFilter(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 ${
                  catFilter === cat.id
                    ? 'bg-[var(--theme-primary)] text-white border-[var(--theme-primary)]'
                    : 'bg-white text-[#536878] border-[#E2EBF0]'
                }`}
              >
                {isRtl ? cat.nameAr : cat.nameEn}
              </button>
            ))}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-9 px-3 rounded-lg bg-white border border-[#E2EBF0] text-xs font-semibold text-[#1E3140]"
          >
            <option value="popular">{isRtl ? 'الأكثر طلباً' : 'Most Popular'}</option>
            <option value="newest">{isRtl ? 'الأحدث' : 'Newest'}</option>
            <option value="price-asc">{isRtl ? 'السعر: الأقل أولاً' : 'Price: Low to High'}</option>
            <option value="price-desc">{isRtl ? 'السعر: الأعلى أولاً' : 'Price: High to Low'}</option>
          </select>
        </div>

        {brandProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2EBF0] p-10 text-center space-y-2">
            <p className="text-sm sm:text-base font-bold text-[#1E3140]">
              {isRtl
                ? `لا توجد منتجات متوفرة حالياً للعلامة «${displayName}»`
                : `No products available yet for ${displayName}`}
            </p>
            <p className="text-xs text-[#6C808F]">
              {catFilter !== 'all'
                ? isRtl
                  ? 'جرب اختيار «كل الأقسام» لعرض جميع منتجات هذه العلامة.'
                  : 'Try selecting "All Categories" to view all items from this brand.'
                : isRtl
                ? 'ستظهر المنتجات هنا فور ربطها بهذه العلامة التجارية.'
                : 'Products will appear here once linked to this brand.'}
            </p>
            {catFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setCatFilter('all')}
                className="btn-press mt-1 px-4 py-2 rounded-xl bg-[#EFF5F9] text-xs font-bold text-[#1D6F8A]"
              >
                {isRtl ? 'عرض كل أقسام العلامة' : 'Show All Categories'}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5 lg:gap-4">
            {brandProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E3140]">
            {isRtl ? 'العلامات التجارية والشركات' : 'Brands & Manufacturers'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'اختر علامة تجارية لاستعراض منتجاتها والعروض المرتبطة بها.'
              : 'Select a brand to browse its products and active promotions.'}
          </p>
        </div>
        {activeBrands.length > 0 && (
          <div className="flex items-center bg-white border border-[#DCE7EE] rounded-xl px-3 w-full sm:w-72">
            <Search className="w-4 h-4 text-[#6C808F] shrink-0" />
            <input
              type="search"
              value={brandQuery}
              onChange={(e) => setBrandQuery(e.target.value)}
              placeholder={isRtl ? 'ابحث عن علامة تجارية...' : 'Search brands...'}
              className="w-full py-2.5 px-2 text-sm bg-transparent focus:outline-none"
            />
          </div>
        )}
      </div>

      {filteredBrands.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2EBF0] p-10 text-center space-y-2">
          <h2 className="text-base font-bold text-[#1E3140]">
            {isRtl ? 'لا توجد علامات تجارية مضافة حالياً' : 'No brands added yet'}
          </h2>
          <p className="text-xs sm:text-sm text-[#6C808F]">
            {isRtl
              ? 'ستظهر العلامات التجارية هنا فور إضافتها من لوحة الإدارة.'
              : 'Brands will appear here once added from the admin dashboard.'}
          </p>
          <button
            type="button"
            onClick={() => navigateCustomer('shop')}
            className="btn-press mt-2 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] text-white text-sm font-bold"
          >
            {isRtl ? 'تصفح المنتجات' : 'Browse Products'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {filteredBrands.map((brand) => {
            const displayName = isRtl ? brand.nameAr || brand.name : brand.name || brand.nameAr;
            const img = brand.coverImageUrl || brand.logo;
            return (
              <button
                key={brand.id}
                type="button"
                onClick={() => navigateCustomer('brand', {brandId: brand.id})}
                aria-label={displayName}
                className="btn-press group relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-[#DCE7EE] bg-gradient-to-br from-[#EAF3F8] to-[#DCEBF2] text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)]"
              >
                {img ? (
                  <img
                    src={img}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#1D6F8A]/15 via-[#E6F4EF] to-[#DCEBF2]" />
                )}
                <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-[#0F2433]/55 backdrop-blur-[4px] border-t border-white/15">
                  <span className="block text-sm sm:text-base font-extrabold text-white leading-tight line-clamp-1 drop-shadow-xs">
                    {displayName}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
