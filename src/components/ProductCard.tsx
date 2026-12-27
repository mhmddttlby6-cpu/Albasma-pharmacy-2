import React, {useRef, useState} from 'react';
import {Heart, ShoppingBag} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {Product} from '../types/pharmacy';
import {formatCurrency, getStockState} from '../utils/format';
import {resolveProductPrice} from '../utils/promotionsEngine';
import {ProductImage} from './Shared';

export function ProductCard({product}: {product: Product}) {
  const {
    locale,
    categories,
    promotions,
    settings,
    navigateCustomer,
    addToCart,
    toggleFavorite,
    isFavorite,
  } = usePharmacy();

  const imgContainerRef = useRef<HTMLDivElement | null>(null);
  const [heartPulse, setHeartPulse] = useState(false);
  const [addPulse, setAddPulse] = useState(false);

  const category = categories.find((c) => c.id === product.categoryId);
  const stockState = getStockState(product);
  const pricing = resolveProductPrice(product, promotions);
  const favored = isFavorite(product.id);
  const name = locale === 'ar' ? product.nameAr : product.nameEn;
  const categoryName = category ? (locale === 'ar' ? category.nameAr : category.nameEn) : '';

  const handleFav = (e: React.MouseEvent) => {
    e.stopPropagation();
    setHeartPulse(true);
    toggleFavorite(product.id);
    window.setTimeout(() => setHeartPulse(false), 450);
  };

  const handleAdd = () => {
    setAddPulse(true);
    addToCart(product.id, 1, imgContainerRef.current);
    window.setTimeout(() => setAddPulse(false), 400);
  };

  return (
    <article className="theme-transition group flex flex-col bg-white rounded-2xl border border-[var(--theme-border-tint)] overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-md hover:border-[var(--theme-primary)]/40">
      {/* Image lead */}
      <div ref={imgContainerRef} className="relative aspect-[4/3] bg-[#EDF5F9] overflow-hidden">
        <button
          type="button"
          onClick={() => navigateCustomer('product', {productId: product.id})}
          className="block w-full h-full text-start focus-visible:outline-none"
          aria-label={name}
        >
          <ProductImage
            src={product.image}
            alt={name}
            focal={product.imageFocal}
            fallbackTitle={name}
            className="w-full h-full transition-transform duration-300 group-hover:scale-[1.04]"
          />
        </button>

        {/* Favorite button with heartbeat animation */}
        <button
          type="button"
          onClick={handleFav}
          className={`btn-press absolute top-2.5 end-2.5 w-9 h-9 rounded-full flex items-center justify-center transition-colors bg-white/95 hover:bg-white shadow-sm ${
            favored ? 'text-[#9E424F]' : 'text-[#536878]'
          }`}
          aria-label={favored ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
          aria-pressed={favored}
        >
          <Heart
            className={`w-4 h-4 ${heartPulse ? 'animate-heart-beat' : ''}`}
            fill={favored ? 'currentColor' : 'none'}
          />
        </button>

        {/* Clean single discount indicator */}
        {pricing.discountPercent > 0 && (
          <div className="absolute bottom-2.5 start-2.5 bg-white/95 text-[var(--theme-accent)] text-xs font-bold px-2 py-0.5 rounded-md tabular-nums shadow-sm">
            -{pricing.discountPercent}%
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-col flex-1 p-3.5 sm:p-4">
        <div className="flex items-center gap-1.5 text-xs text-[#6C808F] truncate">
          <span className="font-semibold text-[#536878] truncate">{product.brand}</span>
          {categoryName && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{categoryName}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigateCustomer('product', {productId: product.id})}
          className="text-start mt-1.5 text-[15px] font-bold text-[#1E3140] leading-snug line-clamp-2 min-h-[2.6rem] hover:text-[var(--theme-primary)] transition-colors"
        >
          {name}
        </button>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
          <span
            className={
              stockState === 'out'
                ? 'text-[#9E424F] font-semibold'
                : stockState === 'low'
                ? 'text-[#A66316] font-semibold'
                : 'text-[#267E66] font-semibold'
            }
          >
            {stockState === 'out'
              ? locale === 'ar'
                ? 'غير متوفر حالياً'
                : 'Out of stock'
              : stockState === 'low'
              ? locale === 'ar'
                ? `كمية محدودة (${product.stock})`
                : `Low (${product.stock})`
              : locale === 'ar'
              ? 'متوفر'
              : 'In stock'}
          </span>
          <span className="text-[#6C808F] truncate">
            {locale === 'ar' ? product.unitAr : product.unitEn}
          </span>
        </div>

        <div className="mt-auto pt-3 flex items-center justify-between gap-2 border-t border-[#EDF3F7]">
          <div className="flex flex-col leading-tight min-w-0">
            <span className="text-[16px] font-extrabold text-[#1E3140] tabular-nums">
              {formatCurrency(pricing.finalPrice, locale, settings.currencyAr, settings.currencyEn)}
            </span>
            {pricing.discountAmount > 0 && (
              <span className="text-xs text-[#6C808F] line-through tabular-nums">
                {formatCurrency(pricing.originalPrice, locale, settings.currencyAr, settings.currencyEn)}
              </span>
            )}
          </div>

          {stockState === 'out' ? (
            <button
              type="button"
              onClick={() => navigateCustomer('request')}
              className="btn-press px-3 py-2 text-xs font-semibold text-[var(--theme-primary)] bg-[var(--theme-soft)] hover:opacity-90 rounded-lg whitespace-nowrap shrink-0"
            >
              {locale === 'ar' ? 'اطلب توفيره' : 'Request'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              className="btn-press inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] rounded-lg whitespace-nowrap shrink-0"
            >
              <ShoppingBag className={`w-3.5 h-3.5 ${addPulse ? 'animate-icon-pop' : ''}`} />
              <span>{locale === 'ar' ? 'أضف للسلة' : 'Add'}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
