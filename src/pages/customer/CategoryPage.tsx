import React, {useMemo, useState} from 'react';
import {ArrowLeft, ArrowRight, RotateCcw} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {CategoryImage} from '../../components/Shared';
import {ProductCard} from '../../components/ProductCard';

export function CategoryPage() {
  const {
    locale,
    categories,
    subcategoriesSheet,
    products,
    productMeta,
    activeCategoryId,
    navigateCustomer,
  } = usePharmacy();
  const isRtl = locale === 'ar';
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  const category = useMemo(
    () => categories.find((c) => c.id === activeCategoryId) || null,
    [categories, activeCategoryId],
  );

  const [selectedSubId, setSelectedSubId] = useState<string>('all');

  const visibleSubcategories = useMemo(() => {
    if (!category) return [];
    const byId = new Map<string, {id: string; nameAr: string; nameEn: string; image?: string; iconName?: string; sortOrder: number}>();
    category.subcategories
      .filter((s) => s.active !== false)
      .forEach((s, idx) => {
        byId.set(s.id, {
          id: s.id,
          nameAr: s.nameAr,
          nameEn: s.nameEn,
          image: s.image,
          iconName: s.iconName,
          sortOrder: idx + 100,
        });
      });
    subcategoriesSheet
      .filter((s) => s.categoryId === category.id && s.active !== false)
      .forEach((s) => {
        byId.set(s.id, {
          id: s.id,
          nameAr: s.name,
          nameEn: s.name,
          image: s.imageUrl || byId.get(s.id)?.image,
          iconName: byId.get(s.id)?.iconName,
          sortOrder: s.sortOrder ?? 0,
        });
      });
    return Array.from(byId.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [category, subcategoriesSheet]);

  const categoryProducts = useMemo(() => {
    if (!category) return [];
    return products.filter((p) => {
      if (!p.active) return false;
      const inCat =
        p.categoryId === category.id || Boolean(p.extraCategoryIds?.includes(category.id));
      if (!inCat) return false;
      if (
        selectedSubId !== 'all' &&
        p.subcategoryId !== selectedSubId &&
        productMeta[p.id]?.subcategoryId !== selectedSubId
      ) {
        return false;
      }
      return true;
    });
  }, [category, products, productMeta, selectedSubId]);

  if (!category) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-[#1E3140]">
          {isRtl ? 'لم يتم العثور على القسم المطلوب' : 'Category not found'}
        </h1>
        <button
          type="button"
          onClick={() => navigateCustomer('shop')}
          className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] text-white text-sm font-bold"
        >
          <BackIcon className="w-4 h-4" />
          <span>{isRtl ? 'تصفح جميع المنتجات' : 'Browse All Products'}</span>
        </button>
      </div>
    );
  }

  const catName = isRtl ? category.nameAr || category.nameEn : category.nameEn || category.nameAr;
  const catDesc = isRtl ? category.descriptionAr : category.descriptionEn || category.descriptionAr;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-6">
      {/* Back button */}
      <button
        type="button"
        onClick={() => navigateCustomer('home')}
        className="btn-press inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#536878] hover:text-[var(--theme-primary)]"
      >
        <BackIcon className="w-4 h-4" />
        <span>{isRtl ? 'العودة للرئيسية' : 'Back to Home'}</span>
      </button>

      {/* Category Header Card (Image + Name + Description) */}
      <div className="bg-white rounded-2xl border border-[#E2EBF0] p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-5">
        <CategoryImage
          src={category.image}
          alt={catName}
          iconName={category.iconName}
          accentTone={category.accentTone}
          className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl shrink-0 border border-[#DCE7EE]"
          iconClassName="w-9 h-9"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] leading-tight">
            {catName}
          </h1>
          {catDesc && (
            <p className="text-xs sm:text-sm text-[#536878] leading-relaxed">
              {catDesc}
            </p>
          )}
          <p className="text-xs font-semibold text-[#6C808F] tabular-nums">
            {isRtl
              ? `${categoryProducts.length} منتج متوفر`
              : `${categoryProducts.length} available products`}
          </p>
        </div>
      </div>

      {/* Subcategories — 3-column grid on mobile */}
      {visibleSubcategories.length > 0 && (
        <section className="space-y-3" aria-label={isRtl ? 'الأقسام الفرعية' : 'Subcategories'}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#1E3140]">
              {isRtl ? 'الأقسام الفرعية' : 'Subcategories'}
            </h2>
            {selectedSubId !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedSubId('all')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--theme-primary)] hover:underline"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isRtl ? 'عرض الكل' : 'Show All'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
            {visibleSubcategories.map((sub) => {
              const subName = isRtl ? sub.nameAr || sub.nameEn : sub.nameEn || sub.nameAr;
              const active = selectedSubId === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() =>
                    navigateCustomer('shop', {
                      filter: {
                        categoryId: category.id,
                        subcategoryId: sub.id,
                      },
                    })
                  }
                  className={`btn-press group flex flex-col items-center gap-2 p-2.5 rounded-2xl border bg-white text-center transition-all ${
                    active
                      ? 'border-[var(--theme-primary)] bg-[var(--theme-soft)] shadow-xs'
                      : 'border-[#E2EBF0] hover:border-[var(--theme-primary)]/45'
                  }`}
                >
                  <CategoryImage
                    src={sub.image}
                    alt={subName}
                    iconName={sub.iconName || category.iconName}
                    accentTone={category.accentTone}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover"
                    iconClassName="w-6 h-6"
                  />
                  <span className="text-xs sm:text-[13px] font-bold text-[#1E3140] leading-snug line-clamp-2 w-full">
                    {subName}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Products inside this category */}
      <section className="space-y-3" aria-label={isRtl ? 'منتجات القسم' : 'Category Products'}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-extrabold text-[#1E3140]">
            {isRtl ? `منتجات ${catName}` : `${catName} Products`}
          </h2>
          <button
            type="button"
            onClick={() =>
              navigateCustomer('shop', {
                filter: {categoryId: category.id},
              })
            }
            className="text-xs sm:text-sm font-bold text-[var(--theme-primary)] hover:underline"
          >
            {isRtl ? 'فتح الفلاتر المتقدمة' : 'Full Filters'}
          </button>
        </div>

        {categoryProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2EBF0] p-8 text-center space-y-2">
            <p className="text-sm font-bold text-[#1E3140]">
              {isRtl ? 'لا توجد منتجات في هذا القسم حالياً' : 'No products in this category yet'}
            </p>
            <button
              type="button"
              onClick={() => navigateCustomer('shop')}
              className="btn-press mt-1 px-4 py-2 rounded-xl bg-[#EFF5F9] text-xs font-bold text-[#1D6F8A]"
            >
              {isRtl ? 'تصفح جميع المنتجات' : 'Browse All Products'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-1.5 sm:gap-3 lg:gap-3.5">
            {categoryProducts.map((p) => (
              <ProductCard key={p.id} product={p} compact />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
