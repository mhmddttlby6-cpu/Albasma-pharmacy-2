import React from 'react';
import {Heart} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {ProductCard} from '../../components/ProductCard';

export function FavoritesPage() {
  const {locale, products, favorites, navigateCustomer} = usePharmacy();
  const isRtl = locale === 'ar';
  const savedProducts = products.filter((p) => favorites.includes(p.id));

  return (
    <div className="fade-enter max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1E3140]">
          {isRtl ? 'المنتجات المفضلة' : 'Favorites'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1 tabular-nums">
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
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-12 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#EDF5F9] text-[#1D6F8A] flex items-center justify-center mb-4">
            <Heart className="w-7 h-7" strokeWidth={1.5} />
          </div>
          <h2 className="text-lg font-semibold text-[#1E3140]">
            {isRtl ? 'لم تقم بحفظ أي منتج بعد' : 'No saved items yet'}
          </h2>
          <p className="text-sm text-[#6C808F] mt-1.5 max-w-md mx-auto">
            {isRtl
              ? 'اضغط على أيقونة القلب في بطاقة أي منتج لإضافته هنا.'
              : 'Tap the heart icon on any product card to save it here.'}
          </p>
          <button
            type="button"
            onClick={() => navigateCustomer('shop')}
            className="mt-5 px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold"
          >
            {isRtl ? 'تصفح المنتجات' : 'Browse Catalog'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {savedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
