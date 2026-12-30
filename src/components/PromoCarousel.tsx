import React, {useEffect, useMemo, useState} from 'react';
import {ArrowLeft, ArrowRight, ChevronLeft, ChevronRight} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {useSwipe} from '../hooks/useSwipe';
import {PromoBanner, ShoppingMode} from '../types/pharmacy';
import {matchesShoppingMode} from '../utils/arabicSearch';
import {ProductImage} from './Shared';

export function PromoCarousel({
  previewBanners,
  autoplayOverride,
  intervalOverride,
  modeOverride,
}: {
  previewBanners?: PromoBanner[];
  autoplayOverride?: boolean;
  intervalOverride?: number;
  modeOverride?: ShoppingMode | 'all';
} = {}) {
  const {locale, banners, settings, shoppingMode, navigateCustomer} = usePharmacy();
  const isRtl = locale === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const isPreview = Boolean(previewBanners);

  const activeMode = modeOverride ?? shoppingMode;
  const autoplay = autoplayOverride ?? settings.carouselAutoplay ?? true;
  const intervalMs = Math.max(2000, Math.min(15000, intervalOverride ?? 2000));

  const activeBanners = useMemo(() => {
    const source = previewBanners ?? banners;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return source
      .filter((b) => {
        if (!b.active) return false;
        if (!isPreview) {
          if (b.startDate && new Date(b.startDate) > today) return false;
          if (b.endDate) {
            const end = new Date(b.endDate);
            end.setHours(23, 59, 59, 999);
            if (end < today) return false;
          }
        }
        if (activeMode !== 'all' && !matchesShoppingMode(b.targetAudience, activeMode)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }, [banners, previewBanners, isPreview, activeMode]);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = activeBanners.length;
  const safeIndex = count > 0 ? index % count : 0;

  useEffect(() => {
    setIndex(0);
  }, [activeMode]);

  useEffect(() => {
    if (!autoplay || count <= 1 || paused) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [autoplay, intervalMs, count, paused]);

  const goNext = () => setIndex((prev) => (prev + 1) % Math.max(1, count));
  const goPrev = () => setIndex((prev) => (prev - 1 + Math.max(1, count)) % Math.max(1, count));

  const swipe = useSwipe(
    () => (isRtl ? goPrev() : goNext()),
    () => (isRtl ? goNext() : goPrev()),
  );

  if (count === 0) return null;

  const handleAction = (banner: PromoBanner) => {
    if (isPreview) return;
    switch (banner.targetType) {
      case 'product':
        if (banner.targetValue) {
          navigateCustomer('product', {productId: banner.targetValue});
        } else {
          navigateCustomer('shop');
        }
        break;
      case 'category':
        navigateCustomer('shop', {filter: {categoryId: banner.targetValue}});
        break;
      case 'brand':
        navigateCustomer('brand', {brandId: banner.targetValue});
        break;
      case 'offers':
        navigateCustomer('shop', {filter: {onlyOffers: true}});
        break;
      case 'request':
        navigateCustomer('request');
        break;
      case 'bundles':
        document.getElementById('section-bundles')?.scrollIntoView({behavior: 'smooth'});
        break;
      default:
        navigateCustomer('shop');
    }
  };

  const current = activeBanners[safeIndex];

  return (
    <div
      className="theme-transition relative rounded-2xl border border-[#DCE7EE] overflow-hidden shadow-xs bg-[#EAF3F8]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        setPaused(true);
        swipe.onTouchStart(e);
      }}
      onTouchEnd={(e) => {
        swipe.onTouchEnd(e);
        window.setTimeout(() => setPaused(false), 2200);
      }}
    >
      <div
        key={current.id}
        onClick={() => handleAction(current)}
        className={`relative w-full h-[200px] sm:h-[250px] md:h-[300px] overflow-hidden ${
          !isPreview ? 'cursor-pointer' : ''
        } ${isRtl ? 'page-slide-rtl' : 'page-slide-ltr'}`}
      >
        <ProductImage
          src={current.image}
          alt={isRtl ? current.titleAr : current.titleEn}
          className="w-full h-full object-cover"
        />

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0F2433]/65 via-[#0F2433]/15 to-transparent"
        />

        <div className="absolute inset-x-0 bottom-0 px-4 sm:px-6 py-3 sm:py-4 bg-[#0F2433]/55 backdrop-blur-[4px] border-t border-white/15 flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
          <div className="min-w-0">
            <h3 className="text-base sm:text-xl font-extrabold text-white leading-snug drop-shadow-xs line-clamp-1">
              {isRtl ? current.titleAr : current.titleEn}
            </h3>
            {(isRtl ? current.subtitleAr : current.subtitleEn) && (
              <p className="text-[11px] sm:text-sm text-white/90 mt-0.5 leading-snug max-w-2xl line-clamp-2">
                {isRtl ? current.subtitleAr : current.subtitleEn}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleAction(current);
            }}
            className="btn-press self-start sm:self-end inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-white/95 hover:bg-white text-[#1E3140] text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
          >
            <span>{isRtl ? current.ctaLabelAr : current.ctaLabelEn}</span>
            <ArrowIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </div>

      {/* Slide indicators & navigation controls */}
      {count > 1 && (
        <div className="absolute top-3 inset-x-3.5 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-1.5 pointer-events-auto bg-[#0F2433]/45 backdrop-blur-sm px-2.5 py-1.5 rounded-full border border-white/20">
            {activeBanners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIndex(i);
                }}
                className={`h-2 rounded-full transition-all duration-200 ${
                  i === safeIndex
                    ? 'w-6 bg-[var(--theme-primary)]'
                    : 'w-2 bg-[#B8CBD6] hover:bg-[#7A99AB]'
                }`}
                aria-label={`الانتقال إلى الشريحة ${i + 1}`}
              />
            ))}
          </div>

          <div className="hidden sm:flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                isRtl ? goNext() : goPrev();
              }}
              className="btn-press w-8 h-8 rounded-full bg-white/90 border border-[var(--theme-border-tint)] flex items-center justify-center text-[#1E3140] hover:bg-white shadow-sm"
              aria-label="السابق"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                isRtl ? goPrev() : goNext();
              }}
              className="btn-press w-8 h-8 rounded-full bg-white/90 border border-[var(--theme-border-tint)] flex items-center justify-center text-[#1E3140] hover:bg-white shadow-sm"
              aria-label="التالي"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
