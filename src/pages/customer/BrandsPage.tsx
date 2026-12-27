import React, {useMemo, useState} from 'react';
import {ArrowLeft, ArrowRight, Tag} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {getActivePromotions, resolveProductPrice} from '../../utils/promotionsEngine';
import {ProductCard} from '../../components/ProductCard';

export function BrandsPage() {
  const {locale, brands, categories, products, promotions, activeBrandId, customerRoute, navigateCustomer} =
    usePharmacy();
  const isRtl = locale === 'ar';
  const BackArrow = isRtl ? ArrowRight : ArrowLeft;

  const [catFilter, setCatFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'popular' | 'price-asc' | 'price-desc' | 'newest'>('popular');

  const activeBrands = useMemo(() => brands.filter((b) => b.active), [brands]);
  const selectedBrand = customerRoute === 'brand' ? activeBrands.find((b) => b.id === activeBrandId) : null;

  const brandProducts = useMemo(() => {
    if (!selectedBrand) return [];
    const list = products.filter((p) => {
      if (!p.active) return false;
      const matchesBrand =
        p.brandId === selectedBrand.id || p.brand.toLowerCase() === selectedBrand.name.toLowerCase();
      if (!matchesBrand) return false;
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
        case 'newest':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        default:
          return b.soldCount - a.soldCount;
      }
    });
  }, [selectedBrand, products, catFilter, sortBy, promotions]);

  if (selectedBrand) {
    const brandPromos = getActivePromotions(promotions).filter(
      (pr) =>
        pr.type === 'brand_discount' &&
        pr.brandIds?.some((bid) => bid === selectedBrand.id || bid.toLowerCase() === selectedBrand.name.toLowerCase()),
    );

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <button
          type="button"
          onClick={() => navigateCustomer('brands')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#536878] hover:text-[#1D6F8A]"
        >
          <BackArrow className="w-4 h-4" />
          <span>{isRtl ? 'العودة إلى العلامات التجارية' : 'Back to Brands'}</span>
        </button>

        {/* Brand header */}
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-6 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="w-20 h-20 rounded-2xl bg-[#EDF5F9] border border-[#DCE7EE] flex items-center justify-center shrink-0 overflow-hidden">
            {selectedBrand.logo ? (
              <img src={selectedBrand.logo} alt={selectedBrand.name} className="w-full h-full object-contain p-2" />
            ) : (
              <span className="text-sm font-extrabold text-[#1D6F8A] text-center px-2">{selectedBrand.name}</span>
            )}
          </div>
          <div className="flex-1">
            <h1 className="text-2xl font-extrabold text-[#1E3140]">
              {isRtl ? `${selectedBrand.nameAr} — ${selectedBrand.name}` : selectedBrand.name}
            </h1>
            <p className="text-sm text-[#536878] mt-1">
              {isRtl ? selectedBrand.descriptionAr : selectedBrand.descriptionEn}
            </p>
            {brandPromos.length > 0 && (
              <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#1E6652] bg-[#EAF6F2] px-3 py-1 rounded-lg">
                <Tag className="w-3.5 h-3.5" />
                <span>{brandPromos[0].nameAr}</span>
              </div>
            )}
          </div>
        </div>

        {/* Category filter & sort */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setCatFilter('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap ${
                catFilter === 'all'
                  ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                  : 'bg-white text-[#536878] border-[#DCE7EE]'
              }`}
            >
              {isRtl ? 'كل الأقسام' : 'All Categories'}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCatFilter(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap ${
                  catFilter === cat.id
                    ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                    : 'bg-white text-[#536878] border-[#DCE7EE]'
                }`}
              >
                {isRtl ? cat.nameAr : cat.nameEn}
              </button>
            ))}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#DCE7EE] text-xs font-semibold text-[#1E3140]"
          >
            <option value="popular">{isRtl ? 'الأكثر طلباً' : 'Most Popular'}</option>
            <option value="newest">{isRtl ? 'الأحدث' : 'Newest'}</option>
            <option value="price-asc">{isRtl ? 'السعر: الأقل أولاً' : 'Price: Low to High'}</option>
            <option value="price-desc">{isRtl ? 'السعر: الأعلى أولاً' : 'Price: High to Low'}</option>
          </select>
        </div>

        {brandProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#DCE7EE] p-12 text-center text-sm text-[#6C808F]">
            {isRtl ? 'لا توجد منتجات ضمن هذا التصنيف لهذه العلامة التجارية.' : 'No products found for this filter.'}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {activeBrands.map((brand) => {
          const count = products.filter(
            (p) =>
              p.active && (p.brandId === brand.id || p.brand.toLowerCase() === brand.name.toLowerCase()),
          ).length;
          return (
            <button
              key={brand.id}
              type="button"
              onClick={() => navigateCustomer('brand', {brandId: brand.id})}
              className="btn-press text-start bg-white rounded-2xl border border-[#DCE7EE] hover:border-[#1D6F8A] p-5 flex items-start gap-4 transition-all hover:shadow-sm"
            >
              <div className="w-16 h-16 rounded-xl bg-[#EDF5F9] flex items-center justify-center shrink-0 overflow-hidden">
                {brand.logo ? (
                  <img src={brand.logo} alt={brand.name} className="w-full h-full object-contain p-1.5" />
                ) : (
                  <span className="text-xs font-extrabold text-[#1D6F8A] text-center px-1">{brand.name}</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-extrabold text-[#1E3140]">
                  {isRtl ? brand.nameAr : brand.name}
                </h2>
                <p className="text-xs text-[#6C808F] font-medium">
                  {brand.name} · <span className="tabular-nums">{count} {isRtl ? 'منتج' : 'items'}</span>
                </p>
                <p className="text-xs text-[#536878] mt-1.5 line-clamp-2 leading-relaxed">
                  {isRtl ? brand.descriptionAr : brand.descriptionEn}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
