import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, X} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {GALLERY_CATEGORY_LABELS} from '../data/seedData';
import {GalleryItem} from '../types/pharmacy';
import {ProductImage} from './Shared';

export function PharmacyGallery() {
  const {locale, galleryItems} = usePharmacy();
  const isRtl = locale === 'ar';

  const visibleItems = useMemo(
    () =>
      galleryItems
        .filter((item) => item.visible && !item.archived && Boolean(item.imageUrl))
        .sort((a, b) => (a.order || 0) - (b.order || 0)),
    [galleryItems],
  );

  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    isDown: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({isDown: false, startX: 0, startScrollLeft: 0, moved: false});

  const [isDragging, setIsDragging] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const scrollTrack = useCallback(
    (direction: 'prev' | 'next') => {
      const el = trackRef.current;
      if (!el) return;
      const step = Math.max(260, Math.round(el.clientWidth * 0.72));
      // In RTL, logical "next" moves leftward (negative scrollLeft delta).
      const signed = direction === 'next' ? (isRtl ? -step : step) : isRtl ? step : -step;
      el.scrollBy({left: signed, behavior: 'smooth'});
    },
    [isRtl],
  );

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (!el || e.button !== 0) return;
    dragStateRef.current = {
      isDown: true,
      startX: e.pageX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    const state = dragStateRef.current;
    if (!el || !state.isDown) return;
    const delta = e.pageX - state.startX;
    if (Math.abs(delta) > 6) {
      state.moved = true;
    }
    el.scrollLeft = state.startScrollLeft - delta;
  };

  const stopDragging = () => {
    if (!dragStateRef.current.isDown) return;
    dragStateRef.current.isDown = false;
    setIsDragging(false);
  };

  const openLightbox = (idx: number) => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }
    setActiveIndex(idx);
  };

  const closeLightbox = useCallback(() => setActiveIndex(null), []);

  const showPrev = useCallback(() => {
    setActiveIndex((cur) => {
      if (cur === null || visibleItems.length === 0) return null;
      return (cur - 1 + visibleItems.length) % visibleItems.length;
    });
  }, [visibleItems.length]);

  const showNext = useCallback(() => {
    setActiveIndex((cur) => {
      if (cur === null || visibleItems.length === 0) return null;
      return (cur + 1) % visibleItems.length;
    });
  }, [visibleItems.length]);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowRight') {
        if (isRtl) showPrev();
        else showNext();
      }
      if (e.key === 'ArrowLeft') {
        if (isRtl) showNext();
        else showPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, closeLightbox, isRtl, showNext, showPrev]);

  // Empty gallery renders gracefully with zero visual clutter or errors.
  if (visibleItems.length === 0) {
    return null;
  }

  const activeItem: GalleryItem | null =
    activeIndex !== null ? visibleItems[activeIndex] ?? null : null;

  const PrevIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextIcon = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div className="pt-3 pb-1" aria-label={isRtl ? 'معرض صور الصيدلية' : 'Pharmacy Photo Gallery'}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-extrabold text-[#1E3140]">
            {isRtl ? 'جولة داخل صيدلية البسمة' : 'Inside Albasma Pharmacy'}
          </h3>
          <p className="text-xs text-[#6C808F]">
            {isRtl
              ? 'اسحب أفقياً لاستعراض المرافق والخدمات والأقسام'
              : 'Swipe or drag horizontally to explore our pharmacy'}
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollTrack('prev')}
            aria-label={isRtl ? 'الصور السابقة' : 'Previous photos'}
            className="btn-press w-9 h-9 rounded-full border border-[#DCE7EE] bg-white hover:bg-[#EDF5F9] text-[#1E3140] flex items-center justify-center transition-colors"
          >
            <PrevIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollTrack('next')}
            aria-label={isRtl ? 'الصور التالية' : 'Next photos'}
            className="btn-press w-9 h-9 rounded-full border border-[#DCE7EE] bg-white hover:bg-[#EDF5F9] text-[#1E3140] flex items-center justify-center transition-colors"
          >
            <NextIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopDragging}
        onMouseLeave={stopDragging}
        className={`flex gap-3 sm:gap-4 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory scroll-smooth select-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {visibleItems.map((item, idx) => {
          const title = isRtl ? item.titleAr : item.titleEn || item.titleAr;
          const desc = isRtl ? item.descriptionAr : item.descriptionEn || item.descriptionAr;
          const catLabel = GALLERY_CATEGORY_LABELS[item.category]
            ? isRtl
              ? GALLERY_CATEGORY_LABELS[item.category].ar
              : GALLERY_CATEGORY_LABELS[item.category].en
            : '';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openLightbox(idx)}
              className="group w-[235px] sm:w-[270px] lg:w-[290px] shrink-0 snap-start text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--theme-primary)] rounded-2xl"
            >
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden border border-[var(--theme-border-tint)] bg-[#EDF5F9]">
                <ProductImage
                  src={item.imageUrl}
                  alt={title}
                  className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03] pointer-events-none"
                />
              </div>
              <div className="pt-2 px-0.5 space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-[#1E3140] truncate group-hover:text-[var(--theme-primary)] transition-colors">
                  {title}
                </p>
                <p className="text-[11px] text-[#6C808F] truncate">
                  {catLabel}
                  {desc ? (
                    <>
                      <span className="mx-1.5 opacity-50">·</span>
                      <span>{desc}</span>
                    </>
                  ) : null}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Lightbox Modal */}
      {activeItem && activeIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-[#12202B]/85 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isRtl ? activeItem.titleAr : activeItem.titleEn || activeItem.titleAr}
          onClick={closeLightbox}
        >
          <div
            className="animate-modal-pop relative w-full max-w-4xl bg-white rounded-2xl overflow-hidden shadow-2xl border border-[#DCE7EE]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeLightbox}
              aria-label={isRtl ? 'إغلاق المعرض' : 'Close gallery'}
              className="btn-press absolute top-3 end-3 z-10 w-10 h-10 rounded-full bg-white/95 hover:bg-white text-[#1E3140] shadow-md flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="relative bg-[#0F1B24] aspect-[16/10] sm:aspect-[16/9] w-full flex items-center justify-center">
              <img
                src={activeItem.imageUrl}
                alt={isRtl ? activeItem.titleAr : activeItem.titleEn || activeItem.titleAr}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />

              {visibleItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={showPrev}
                    aria-label={isRtl ? 'الصورة السابقة' : 'Previous photo'}
                    className="btn-press absolute start-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 hover:bg-white text-[#1E3140] shadow-md flex items-center justify-center"
                  >
                    <PrevIcon className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={showNext}
                    aria-label={isRtl ? 'الصورة التالية' : 'Next photo'}
                    className="btn-press absolute end-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 hover:bg-white text-[#1E3140] shadow-md flex items-center justify-center"
                  >
                    <NextIcon className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white">
              <div className="min-w-0">
                <h4 className="text-base font-extrabold text-[#1E3140]">
                  {isRtl ? activeItem.titleAr : activeItem.titleEn || activeItem.titleAr}
                </h4>
                {(isRtl ? activeItem.descriptionAr : activeItem.descriptionEn || activeItem.descriptionAr) && (
                  <p className="text-sm text-[#536878] mt-0.5">
                    {isRtl
                      ? activeItem.descriptionAr
                      : activeItem.descriptionEn || activeItem.descriptionAr}
                  </p>
                )}
              </div>
              <div className="text-xs font-semibold text-[#6C808F] whitespace-nowrap shrink-0 tabular-nums">
                {GALLERY_CATEGORY_LABELS[activeItem.category]
                  ? isRtl
                    ? GALLERY_CATEGORY_LABELS[activeItem.category].ar
                    : GALLERY_CATEGORY_LABELS[activeItem.category].en
                  : ''}
                <span className="mx-2 opacity-40">·</span>
                {activeIndex + 1} / {visibleItems.length}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
