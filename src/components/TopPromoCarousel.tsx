import React, {useMemo, useRef} from 'react';
import {ArrowLeft, ArrowRight} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {PromoCarouselItem} from '../types/pharmacy';
import {useAutoCarousel} from '../hooks/useAutoCarousel';
import {useSwipeGuidance} from '../hooks/useSwipeGuidance';
import {resolveAppAssetUrl} from '../utils/format';

function hexToRgba(hex: string, opacityPercent: number): string {
  const clean = (hex || '#0F2433').replace('#', '').trim();
  const alpha = Math.max(0, Math.min(1, opacityPercent / 100));
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(15, 36, 51, ${alpha})`;
}

const PROMO_TYPE_LABELS: Record<PromoCarouselItem['type'], {ar: string; en: string}> = {
  offer: {ar: 'عرض خاص', en: 'Offer'},
  discount: {ar: 'تخفيض', en: 'Discount'},
  bundle: {ar: 'باقة', en: 'Bundle'},
  event: {ar: 'فعالية', en: 'Event'},
  seasonal: {ar: 'موسمي', en: 'Seasonal'},
  custom: {ar: 'إعلان', en: 'Promo'},
};

export function PromoCarouselCardPreview({
  item,
  locale,
  fullWidth = false,
  onClick,
}: {
  item: PromoCarouselItem;
  locale: 'ar' | 'en';
  fullWidth?: boolean;
  onClick?: () => void;
}) {
  const isRtl = locale === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const title = (isRtl ? item.titleAr || item.titleEn : item.titleEn || item.titleAr).trim();
  const subtitle = (isRtl ? item.subtitleAr || item.subtitleEn : item.subtitleEn || item.subtitleAr)?.trim();
  const cta = (isRtl ? item.ctaLabelAr || item.ctaLabelEn : item.ctaLabelEn || item.ctaLabelAr)?.trim();
  const resolvedImg = item.imageUrl ? resolveAppAssetUrl(item.imageUrl) : '';

  const positionClass =
    item.textPosition === 'top'
      ? 'inset-x-0 top-0'
      : item.textPosition === 'center'
      ? 'inset-0 flex items-center justify-center'
      : 'inset-x-0 bottom-0';

  const overlayBg = hexToRgba(item.overlayColor || '#0F2433', item.overlayOpacity ?? 58);

  const aspectValue =
    item.aspectRatio === '16/7'
      ? '16 / 7'
      : item.aspectRatio === '21/9'
      ? '21 / 9'
      : item.aspectRatio === '4/3'
      ? '4 / 3'
      : item.aspectRatio === '3/2'
      ? '3 / 2'
      : item.aspectRatio === '1/1'
      ? '1 / 1'
      : '16 / 9';

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative overflow-hidden border border-[#DCE7EE] bg-gradient-to-br from-[#1D6F8A]/15 via-[#EAF3F7] to-[#DCEBF2] text-start block shrink-0 ${
        onClick ? 'btn-press cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)]' : ''
      }`}
      style={{
        width: fullWidth ? '100%' : `${Math.max(180, Math.min(960, item.cardWidthPx || 320))}px`,
        height: item.cardHeightPx ? `${Math.max(100, Math.min(520, item.cardHeightPx))}px` : undefined,
        aspectRatio: item.cardHeightPx ? undefined : aspectValue,
        borderRadius: `${Math.max(0, Math.min(40, item.borderRadiusPx ?? 16))}px`,
      }}
    >
      {resolvedImg ? (
        <img
          src={resolvedImg}
          alt={title || PROMO_TYPE_LABELS[item.type]?.[locale] || 'Promotion'}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-[#1D6F8A] via-[#24798E] to-[#267E66]" />
      )}

      {(title || subtitle || cta) && (
        <div
          className={`absolute ${positionClass} ${
            item.textPosition === 'center' ? 'p-4 text-center' : 'px-3.5 py-2.5 sm:px-4 sm:py-3'
          } backdrop-blur-[3px]`}
          style={{
            backgroundColor: item.textPosition === 'center' ? hexToRgba(item.overlayColor || '#0F2433', Math.min(85, item.overlayOpacity ?? 52)) : overlayBg,
            color: item.textColor || '#FFFFFF',
          }}
        >
          <div className={item.textPosition === 'center' ? 'max-w-[90%] space-y-1' : 'space-y-0.5'}>
            {title && (
              <p
                className="font-extrabold leading-tight line-clamp-2 drop-shadow-xs"
                style={{fontSize: `${Math.max(12, Math.min(36, item.titleSizePx || 18))}px`}}
              >
                {title}
              </p>
            )}
            {subtitle && (
              <p
                className="opacity-95 leading-snug line-clamp-2"
                style={{fontSize: `${Math.max(10, Math.min(24, item.subtitleSizePx || 12))}px`}}
              >
                {subtitle}
              </p>
            )}
            {cta && (
              <span
                className="inline-flex items-center gap-1 mt-1 text-xs font-bold underline underline-offset-4"
                style={{color: item.textColor || '#FFFFFF'}}
              >
                <span>{cta}</span>
                <ArrowIcon className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
        </div>
      )}
    </Wrapper>
  );
}

export function TopPromoCarousel() {
  const {locale, promoCarouselItems, storefrontConfig, navigateCustomer} = usePharmacy();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const isRtl = locale === 'ar';

  const visibleItems = useMemo(
    () =>
      [...promoCarouselItems]
        .filter((i) => i.visible && (i.imageUrl || i.titleAr.trim() || i.titleEn.trim()))
        .sort((a, b) => (a.order || 0) - (b.order || 0)),
    [promoCarouselItems],
  );

  const {guidanceClass} = useSwipeGuidance(trackRef, isRtl, visibleItems.length > 1, visibleItems.length);

  useAutoCarousel(trackRef, {
    isRtl,
    intervalMs: Math.max(1500, storefrontConfig.carouselIntervalMs || 3800),
    enabled: Boolean(storefrontConfig.carouselAutoplay) && visibleItems.length > 1,
  });

  if (visibleItems.length === 0) return null;

  const handleOpen = (item: PromoCarouselItem) => {
    const val = (item.targetValue || '').trim();
    switch (item.targetType) {
      case 'offers':
        navigateCustomer('offers');
        break;
      case 'discounts':
        navigateCustomer('discounts');
        break;
      case 'bundles':
        navigateCustomer('bundles');
        break;
      case 'events':
        navigateCustomer('events');
        break;
      case 'brands':
        navigateCustomer('brands');
        break;
      case 'brand':
        navigateCustomer(val ? 'brand' : 'brands', val ? {brandId: val} : undefined);
        break;
      case 'category':
        navigateCustomer(val ? 'category' : 'shop', val ? {categoryId: val} : undefined);
        break;
      case 'product':
        navigateCustomer(val ? 'product' : 'shop', val ? {productId: val} : undefined);
        break;
      case 'request':
        navigateCustomer('request');
        break;
      case 'info':
        navigateCustomer('info');
        break;
      case 'url':
        if (val && /^https?:\/\//i.test(val)) {
          window.open(val, '_blank', 'noopener,noreferrer');
        }
        break;
      default:
        navigateCustomer('shop');
    }
  };

  return (
    <section
      className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-3 pb-1"
      aria-label={isRtl ? 'العروض والحملات الترويجية' : 'Promotional Carousel'}
    >
      <div
        ref={trackRef}
        className={`flex flex-nowrap gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar snap-x snap-proximity touch-pan-x overscroll-x-contain scroll-smooth pb-1 ${guidanceClass}`}
      >
        {visibleItems.map((item) => (
          <div key={item.id} className="snap-start shrink-0">
            <PromoCarouselCardPreview
              item={{
                ...item,
                cardHeightPx: item.cardHeightPx || storefrontConfig.promoHeightPx || 190,
              }}
              locale={locale}
              onClick={() => handleOpen(item)}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
