import React, {useRef, useState} from 'react';
import {Heart, ShoppingBag} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {Product} from '../types/pharmacy';
import {formatCurrency, getStockState} from '../utils/format';
import {resolveProductPrice} from '../utils/promotionsEngine';
import {ProductImage} from './Shared';

export function ProductCard({
  product,
  compact = false,
}: {
  product: Product;
  compact?: boolean;
}) {
  const {
    locale,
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

  const stockState = getStockState(product);
  const pricing = resolveProductPrice(product, promotions);
  const favored = isFavorite(product.id);
  const name = locale === 'ar' ? product.nameAr : product.nameEn;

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
    <article className="theme-transition group h-full min-w-0 flex flex-col bg-white rounded-xl border border-[#E2EBF0] overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-[var(--theme-primary)]/35">
      {/* Proportional uncropped product image container */}
      <div
        ref={imgContainerRef}
        className={`relative w-full bg-[#F5F8FA] overflow-hidden flex items-center justify-center ${
          compact
            ? 'aspect-square max-h-[104px] sm:max-h-[146px] p-1.5 sm:p-2.5'
            : 'aspect-[4/3] sm:aspect-square max-h-[138px] sm:max-h-[178px] p-2 sm:p-3'
        }`}
      >
        <button
          type="button"
          onClick={() => navigateCustomer('product', {productId: product.id})}
          className="w-full h-full flex items-center justify-center focus-visible:outline-none"
          aria-label={name}
        >
          <ProductImage
            src={product.image}
            alt={name}
            focal={product.imageFocal}
            fit="contain"
            fallbackTitle={name}
            className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>

        {/* Favorite button */}
        <button
          type="button"
          onClick={handleFav}
          className={`btn-press absolute rounded-full flex items-center justify-center transition-colors bg-white/95 hover:bg-white shadow-xs border border-[#E2EBF0]/90 before:absolute before:-inset-1.5 before:content-[''] ${
            compact ? 'top-1 end-1 w-6 h-6 sm:w-7.5 sm:h-7.5' : 'top-1.5 end-1.5 w-7.5 h-7.5 sm:w-8 sm:h-8'
          } ${favored ? 'text-[#9E424F]' : 'text-[#6C808F] hover:text-[#1E3140]'}`}
          aria-label={favored ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
          aria-pressed={favored}
        >
          <Heart
            className={`${compact ? 'w-3 h-3 sm:w-3.5 sm:h-3.5' : 'w-3.5 h-3.5'} ${
              heartPulse ? 'animate-heart-beat' : ''
            }`}
            fill={favored ? 'currentColor' : 'none'}
          />
        </button>

        {/* Single subtle discount indicator when a discount exists */}
        {pricing.discountPercent > 0 && (
          <span
            className={`absolute bg-[#E7F4EF]/95 text-[#1E6652] font-bold rounded-md tabular-nums ${
              compact
                ? 'bottom-1 start-1 text-[9px] sm:text-[10px] px-1 py-0.5 leading-none'
                : 'top-1.5 start-1.5 text-[10.5px] px-1.5 py-0.5'
            }`}
          >
            -{pricing.discountPercent}%
          </span>
        )}
      </div>

      {/* Card details */}
      <div className={`flex flex-col flex-1 min-w-0 ${compact ? 'p-1.5 sm:p-2.5' : 'p-2 sm:p-3'}`}>
        {product.brand && (
          <span
            className={`font-medium text-[#6C808F] truncate ${
              compact ? 'hidden sm:block text-[10.5px]' : 'text-[11px]'
            }`}
          >
            {product.brand}
          </span>
        )}

        <button
          type="button"
          onClick={() => navigateCustomer('product', {productId: product.id})}
          className={`text-start font-bold text-[#1E3140] line-clamp-2 hover:text-[var(--theme-primary)] transition-colors ${
            compact
              ? 'text-[10.5px] sm:text-[12.5px] leading-[1.3] min-h-[1.8rem] sm:min-h-[2.05rem] sm:mt-0.5'
              : 'mt-0.5 text-[13px] sm:text-[14px] leading-[1.35] min-h-[2.35rem]'
          }`}
        >
          {name}
        </button>

        {!compact && (
          <div className="mt-1 flex items-center justify-between gap-1.5 text-[11px]">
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
                  ? 'غير متوفر'
                  : 'Out of stock'
                : stockState === 'low'
                ? locale === 'ar'
                  ? `متبقي ${product.stock}`
                  : `Low (${product.stock})`
                : locale === 'ar'
                ? 'متوفر'
                : 'In stock'}
            </span>
            {(locale === 'ar' ? product.unitAr : product.unitEn) && (
              <span className="text-[#879AA8] truncate">
                {locale === 'ar' ? product.unitAr : product.unitEn}
              </span>
            )}
          </div>
        )}

        <div
          className={`mt-auto border-t border-[#EFF4F7] ${
            compact
              ? 'pt-1.5 sm:pt-2 flex flex-col gap-1.5'
              : 'pt-2.5 flex items-center justify-between gap-2'
          }`}
        >
          <div className={`flex flex-col leading-tight min-w-0 ${compact ? 'min-h-[1.85rem] justify-end' : ''}`}>
            <span
              className={`font-extrabold text-[var(--theme-primary)] tabular-nums truncate ${
                compact ? 'text-[10.5px] sm:text-[13.5px]' : 'text-[14px] sm:text-[15px]'
              }`}
            >
              {formatCurrency(pricing.finalPrice, locale, settings.currencyAr, settings.currencyEn)}
            </span>
            {pricing.discountAmount > 0 && (
              <span
                className={`text-[#879AA8] line-through tabular-nums truncate ${
                  compact ? 'text-[9px] sm:text-[10.5px]' : 'text-[11px]'
                }`}
              >
                {formatCurrency(pricing.originalPrice, locale, settings.currencyAr, settings.currencyEn)}
              </span>
            )}
          </div>

          {stockState === 'out' ? (
            <button
              type="button"
              onClick={() => navigateCustomer('request')}
              className={`btn-press font-bold text-[var(--theme-primary)] bg-[var(--theme-soft)] hover:opacity-90 rounded-lg whitespace-nowrap ${
                compact
                  ? 'w-full h-8 px-1.5 text-[10.5px] sm:text-[11px]'
                  : 'h-8 px-2.5 text-[11px] shrink-0'
              }`}
            >
              {locale === 'ar' ? 'اطلب' : 'Request'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              className={`btn-press inline-flex items-center justify-center gap-1 font-bold text-white bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] rounded-lg whitespace-nowrap ${
                compact
                  ? 'w-full h-8 px-1.5 sm:px-2.5 text-[10.5px] sm:text-xs'
                  : 'h-8 sm:h-9 px-2.5 sm:px-3 text-[11px] sm:text-xs shrink-0'
              }`}
              aria-label={locale === 'ar' ? `إضافة ${name} للسلة` : `Add ${name} to cart`}
            >
              <ShoppingBag
                className={`${compact ? 'w-3 h-3 sm:w-3.5 sm:h-3.5' : 'w-3.5 h-3.5'} shrink-0 ${
                  addPulse ? 'animate-icon-pop' : ''
                }`}
              />
              <span>{locale === 'ar' ? 'أضف' : 'Add'}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
