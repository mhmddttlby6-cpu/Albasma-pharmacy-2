import React from 'react';
import {Heart} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {ProductCard} from '../../components/ProductCard';

export function FavoritesPage() {
  const {locale, products, favorites, navigateCustomer} = usePharmacy();
  const isRtl = locale === 'ar';
  const savedProducts = products.filter((p) => favorites.includes(p.id));

  return (
    <div className="fade-enter max-w-7xl mx-auto px-3 sm:px-6 py-6 sm:py-8">
      <div className="mb-5">
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#1E3140]">
          {isRtl ? 'المنتجات المفضلة' : 'Favorites'}
        </h1>
        <p className="text-xs sm:text-sm text-[#6C808F] mt-1 tabular-nums">
          {savedProducts.length > 0
            ? isRtl
              ? `لديك ${savedProducts.length} منتج محفوظ في متصفحك.`
              : `You have ${savedProducts.length} saved items.`
            : isRtl
            ? 'قائمة المفضلة محفوظة محلياً لتسهيل الوصول لمنتجاتك المتكررة.'
            : 'Saved locally in your browser for quick access.'}
        </p>
      </div>

      {savedProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2EBF0] p-10 sm:p-12 text-center">
          <div className="w-13 h-13 mx-auto rounded-2xl bg-[#EFF5F9] text-[var(--theme-primary)] flex items-center justify-center mb-3.5">
            <Heart className="w-6 h-6" strokeWidth={1.6} />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[#1E3140]">
            {isRtl ? 'لم تقم بحفظ أي منتج بعد' : 'No saved items yet'}
          </h2>
          <p className="text-xs sm:text-sm text-[#6C808F] mt-1.5 max-w-md mx-auto">
            {isRtl
              ? 'اضغط على أيقونة القلب في بطاقة أي منتج لإضافته هنا.'
              : 'Tap the heart icon on any product card to save it here.'}
          </p>
          <button
            type="button"
            onClick={() => navigateCustomer('shop')}
            className="btn-press mt-5 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-sm font-bold min-h-[44px]"
          >
            {isRtl ? 'تصفح المنتجات' : 'Browse Catalog'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5 lg:gap-4">
          {savedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
