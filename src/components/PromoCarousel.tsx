import React, {useEffect, useMemo, useState} from 'react';
import {ArrowLeft, ArrowRight, ChevronLeft, ChevronRight} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {useSwipe} from '../hooks/useSwipe';
import {PromoBanner} from '../types/pharmacy';
import {ProductImage} from './Shared';

export function PromoCarousel() {
  const {locale, banners, navigateCustomer} = usePharmacy();
  const isRtl = locale === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const activeBanners = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return banners
      .filter((b) => {
        if (!b.active) return false;
        if (b.startDate && new Date(b.startDate) > today) return false;
        if (b.endDate) {
          const end = new Date(b.endDate);
          end.setHours(23, 59, 59, 999);
          if (end < today) return false;
        }
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }, [banners]);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = activeBanners.length;
  const safeIndex = count > 0 ? index % count : 0;

  useEffect(() => {
    if (count <= 1 || paused) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  const goNext = () => setIndex((prev) => (prev + 1) % Math.max(1, count));
  const goPrev = () => setIndex((prev) => (prev - 1 + Math.max(1, count)) % Math.max(1, count));

  const swipe = useSwipe(
    () => (isRtl ? goPrev() : goNext()),
    () => (isRtl ? goNext() : goPrev()),
  );

  if (count === 0) return null;

  const handleAction = (banner: PromoBanner) => {
    switch (banner.targetType) {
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
  const bgTone =
    current.accentTone === 'mint'
      ? 'from-[#E6F4EF] via-[#F2FAF7] to-[#FFFFFF]'
      : 'from-[#E5F1F6] via-[#F3F8FB] to-[#FFFFFF]';

  return (
    <div
      className={`relative rounded-2xl border border-[#DCE7EE] overflow-hidden bg-gradient-to-l ${bgTone}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        setPaused(true);
        swipe.onTouchStart(e);
      }}
      onTouchEnd={swipe.onTouchEnd}
    >
      <div
        key={current.id}
        className={`grid grid-cols-1 md:grid-cols-12 items-stretch min-h-[240px] md:min-h-[270px] ${
          isRtl ? 'page-slide-rtl' : 'page-slide-ltr'
        }`}
      >
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <h3 className="text-xl sm:text-2xl font-extrabold text-[#1E3140] leading-snug">
            {isRtl ? current.titleAr : current.titleEn}
          </h3>
          <p className="text-sm sm:text-[15px] text-[#536878] mt-2.5 leading-relaxed max-w-xl">
            {isRtl ? current.subtitleAr : current.subtitleEn}
          </p>
          <div className="mt-5">
            <button
              type="button"
              onClick={() => handleAction(current)}
              className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold transition-colors"
            >
              <span>{isRtl ? current.ctaLabelAr : current.ctaLabelEn}</span>
              <ArrowIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="md:col-span-5 relative h-44 md:h-auto overflow-hidden">
          <ProductImage
            src={current.image}
            alt={isRtl ? current.titleAr : current.titleEn}
            className="w-full h-full"
          />
        </div>
      </div>

      {/* Navigation arrows & indicators */}
      {count > 1 && (
        <div className="absolute bottom-3 inset-x-4 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-1.5 pointer-events-auto bg-white/85 backdrop-blur-sm px-2 py-1.5 rounded-full border border-[#DCE7EE]">
            {activeBanners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setIndex(i)}
                className={`h-2 rounded-full transition-all duration-200 ${
                  i === safeIndex ? 'w-6 bg-[#1D6F8A]' : 'w-2 bg-[#B8CBD6] hover:bg-[#7A99AB]'
                }`}
                aria-label={`الانتقال إلى الشريحة ${i + 1}`}
              />
            ))}
          </div>

          <div className="hidden sm:flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={isRtl ? goNext : goPrev}
              className="btn-press w-8 h-8 rounded-full bg-white/90 border border-[#DCE7EE] flex items-center justify-center text-[#1E3140] hover:bg-white shadow-sm"
              aria-label="السابق"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={isRtl ? goPrev : goNext}
              className="btn-press w-8 h-8 rounded-full bg-white/90 border border-[#DCE7EE] flex items-center justify-center text-[#1E3140] hover:bg-white shadow-sm"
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
