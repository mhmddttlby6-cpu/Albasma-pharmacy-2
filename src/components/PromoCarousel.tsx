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
  const intervalMs = Math.max(2000, Math.min(15000, intervalOverride ?? settings.carouselIntervalMs ?? 5000));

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
  const slideBgStyle =
    current.accentTone === 'mint'
      ? {background: 'linear-gradient(to left, var(--theme-accent-soft), #FFFFFF 70%)'}
      : {background: 'linear-gradient(to left, var(--theme-soft), #FFFFFF 72%)'};

  return (
    <div
      className="theme-transition relative rounded-2xl border border-[var(--theme-border-tint)] overflow-hidden shadow-xs"
      style={slideBgStyle}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        setPaused(true);
        swipe.onTouchStart(e);
      }}
      onTouchEnd={(e) => {
        swipe.onTouchEnd(e);
        window.setTimeout(() => setPaused(false), 1800);
      }}
    >
      <div
        key={current.id}
        onClick={() => handleAction(current)}
        className={`grid grid-cols-1 md:grid-cols-12 items-stretch min-h-[250px] md:min-h-[300px] ${
          !isPreview ? 'cursor-pointer' : ''
        } ${isRtl ? 'page-slide-rtl' : 'page-slide-ltr'}`}
      >
        <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-center">
          <h3 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] leading-snug">
            {isRtl ? current.titleAr : current.titleEn}
          </h3>
          <p className="text-sm sm:text-[15px] text-[#536878] mt-2.5 leading-relaxed max-w-xl">
            {isRtl ? current.subtitleAr : current.subtitleEn}
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleAction(current);
              }}
              className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-sm font-semibold"
            >
              <span>{isRtl ? current.ctaLabelAr : current.ctaLabelEn}</span>
              <ArrowIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="md:col-span-6 relative h-52 sm:h-60 md:h-auto overflow-hidden">
          <ProductImage
            src={current.image}
            alt={isRtl ? current.titleAr : current.titleEn}
            className="w-full h-full"
          />
        </div>
      </div>

      {/* Slide indicators & navigation controls */}
      {count > 1 && (
        <div className="absolute bottom-3 inset-x-4 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-1.5 pointer-events-auto bg-white/90 backdrop-blur-sm px-2.5 py-1.5 rounded-full border border-[var(--theme-border-tint)] shadow-xs">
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
