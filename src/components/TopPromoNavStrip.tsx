import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Award,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Gift,
  Heart,
  Info,
  LayoutGrid,
  Megaphone,
  MessageCircle,
  Package,
  Percent,
  Pill,
  Sparkles,
  Star,
  Tag,
  User,
} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {useAutoCarousel} from '../hooks/useAutoCarousel';
import {useSwipeGuidance} from '../hooks/useSwipeGuidance';
import {PromoStripItem, TopNavIconName, TopNavTargetRoute, TopNavTone} from '../types/pharmacy';

export const TOP_NAV_ICON_MAP: Record<TopNavIconName, React.ComponentType<{className?: string}>> = {
  tag: Tag,
  percent: Percent,
  package: Package,
  calendar: CalendarDays,
  sparkles: Sparkles,
  award: Award,
  grid: LayoutGrid,
  pill: Pill,
  info: Info,
  heart: Heart,
  user: User,
  megaphone: Megaphone,
  star: Star,
  gift: Gift,
};

export const TOP_NAV_TONE_STYLES: Record<TopNavTone, {bg: string; border: string; iconColor: string; labelAr: string}> = {
  blue: {bg: '#E8F3F8', border: '#CBE2EC', iconColor: '#1D6F8A', labelAr: 'أزرق طبي'},
  mint: {bg: '#E6F4EF', border: '#C6E4D9', iconColor: '#267E66', labelAr: 'أخضر نعناعي'},
  teal: {bg: '#E7F4F6', border: '#C6E2E7', iconColor: '#1E7581', labelAr: 'فيروزي هادئ'},
  slate: {bg: '#EEF2FA', border: '#D4DDF0', iconColor: '#4A6590', labelAr: 'رمادي مزرق'},
  amber: {bg: '#FCF4E6', border: '#EEDAB6', iconColor: '#9C6B1D', labelAr: 'كهرماني دافئ'},
};

function resolveTopNavDestination(target: TopNavTargetRoute) {
  return target === 'seasonal' ? 'events' : target;
}

export function TopPromoNavStrip({previewMode = false}: {previewMode?: boolean}) {
  const {
    locale,
    topNavItems,
    promoStripItems,
    promoStripSettings,
    navigateCustomer,
    openChatWithDraft,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const stripRef = useRef<HTMLDivElement | null>(null);
  const [scrollCue, setScrollCue] = useState<{canStart: boolean; canEnd: boolean}>({
    canStart: false,
    canEnd: false,
  });

  const activePromoItems = useMemo(
    () => [...promoStripItems].filter((i) => i.enabled).sort((a, b) => a.order - b.order),
    [promoStripItems],
  );

  const hasRichStrip = promoStripSettings.enabled && activePromoItems.length > 0;

  const enabledNavItems = useMemo(
    () =>
      [...topNavItems]
        .filter((item) => item.visible && (item.labelAr.trim() || item.labelEn.trim()))
        .sort((a, b) => (a.order || 0) - (b.order || 0)),
    [topNavItems],
  );

  const totalCount = hasRichStrip ? activePromoItems.length : enabledNavItems.length;
  const {guidanceClass} = useSwipeGuidance(stripRef, isRtl, true, totalCount);

  useAutoCarousel(stripRef, {
    isRtl,
    intervalMs: Math.max(1800, promoStripSettings.intervalMs || 4200),
    enabled: !previewMode && hasRichStrip && promoStripSettings.autoplay && activePromoItems.length > 1,
  });

  const updateScrollCue = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const absScroll = Math.abs(el.scrollLeft);
    const hasOverflow = maxScroll > 4;
    setScrollCue({
      canStart: hasOverflow && absScroll > 4,
      canEnd: hasOverflow && absScroll < maxScroll - 4,
    });
  }, []);

  useEffect(() => {
    updateScrollCue();
    window.addEventListener('resize', updateScrollCue);
    return () => window.removeEventListener('resize', updateScrollCue);
  }, [updateScrollCue, totalCount, locale]);

  const scrollByDir = (dir: 'prev' | 'next') => {
    const el = stripRef.current;
    if (!el) return;
    const step = Math.max(180, promoStripSettings.cardWidthPx || 210);
    const sign = dir === 'next' ? (isRtl ? -1 : 1) : (isRtl ? 1 : -1);
    el.scrollBy({left: sign * step, behavior: 'smooth'});
  };

  const handleRichClick = (item: PromoStripItem) => {
    if (previewMode) return;
    const val = (item.destinationValue || '').trim();
    switch (item.destinationType) {
      case 'category':
        if (val) navigateCustomer('category', {categoryId: val});
        else navigateCustomer('shop');
        return;
      case 'subcategory':
        navigateCustomer('shop', {filter: val ? {subcategoryId: val} : undefined});
        return;
      case 'product':
        if (val) navigateCustomer('product', {productId: val});
        else navigateCustomer('shop');
        return;
      case 'offer':
        navigateCustomer('offers');
        return;
      case 'bundle':
        navigateCustomer('bundles');
        return;
      case 'search':
        navigateCustomer('shop', {filter: {search: val}});
        return;
      case 'chat':
        openChatWithDraft(item.chatPrefillMessage || '');
        return;
      case 'route': {
        if (val.startsWith('https://')) {
          window.open(val, '_blank', 'noopener,noreferrer');
          return;
        }
        const routeKey = val.replace(/^\/+/, '').split('/')[0] || 'home';
        if (routeKey === 'chat') {
          openChatWithDraft(item.chatPrefillMessage || '');
          return;
        }
        const validRoutes = new Set([
          'home', 'shop', 'offers', 'discounts', 'bundles', 'events',
          'brands', 'favorites', 'orders', 'account', 'request', 'info',
        ]);
        if (validRoutes.has(routeKey)) {
          navigateCustomer(routeKey as Parameters<typeof navigateCustomer>[0]);
        } else {
          navigateCustomer('shop');
        }
        return;
      }
      default:
        navigateCustomer('shop');
    }
  };

  if (totalCount === 0) return null;

  return (
    <div
      data-visual-id="promo-strip-wrapper"
      className="bg-white border-b border-[#E8F0F4]"
      aria-label={isRtl ? 'الشريط الترويجي السريع' : 'Promotional strip'}
    >
      <div className="relative max-w-7xl mx-auto px-2.5 sm:px-6 py-2">
        {hasRichStrip && promoStripSettings.showArrows && scrollCue.canStart && (
          <button
            type="button"
            onClick={() => scrollByDir('prev')}
            aria-label={isRtl ? 'السابق' : 'Previous'}
            className="hidden sm:flex items-center justify-center w-7 h-7 rounded-full bg-white/95 border border-[#DCE6EC] shadow-sm text-[#354B5C] hover:text-[var(--theme-primary)] absolute top-1/2 -translate-y-1/2 start-1 z-10"
          >
            {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}

        {hasRichStrip && promoStripSettings.showArrows && scrollCue.canEnd && (
          <button
            type="button"
            onClick={() => scrollByDir('next')}
            aria-label={isRtl ? 'التالي' : 'Next'}
            className="hidden sm:flex items-center justify-center w-7 h-7 rounded-full bg-white/95 border border-[#DCE6EC] shadow-sm text-[#354B5C] hover:text-[var(--theme-primary)] absolute top-1/2 -translate-y-1/2 end-1 z-10"
          >
            {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        )}

        <div
          ref={stripRef}
          onScroll={updateScrollCue}
          className={`flex flex-nowrap items-center gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory touch-pan-x overscroll-x-contain py-0.5 ${
            !hasRichStrip ? 'sm:justify-center' : ''
          } ${guidanceClass}`}
        >
          {hasRichStrip
            ? activePromoItems.map((item) => {
                const isImageOnly = item.kind === 'image' && Boolean(item.imageUrl);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleRichClick(item)}
                    className="btn-press snap-start shrink-0 relative overflow-hidden border border-[#E2EBF0] text-start transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[var(--theme-primary)]"
                    style={{
                      width: `${promoStripSettings.cardWidthPx}px`,
                      height: `${promoStripSettings.heightPx}px`,
                      borderRadius: `${promoStripSettings.borderRadiusPx}px`,
                      backgroundColor: item.bgColor || '#F0F9FF',
                      color: item.textColor || '#0F2433',
                    }}
                  >
                    {isImageOnly ? (
                      <img
                        src={item.imageUrl}
                        alt={item.titleAr || 'عرض ترويجي'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center gap-2.5 px-2.5 py-1.5">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.titleAr || ''}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-lg object-cover shrink-0 bg-white/60"
                          />
                        ) : (
                          <span
                            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-white"
                            style={{backgroundColor: item.accentColor || '#1D6F8A'}}
                          >
                            {item.destinationType === 'chat' ? (
                              <MessageCircle className="w-4 h-4" />
                            ) : (
                              <Sparkles className="w-4 h-4" />
                            )}
                          </span>
                        )}
                        <div className="min-w-0 flex-1 leading-tight">
                          {item.badgeAr && (
                            <span
                              className="inline-block text-[9.5px] font-bold px-1.5 py-0.5 rounded mb-0.5 text-white leading-none"
                              style={{backgroundColor: item.accentColor || '#1D6F8A'}}
                            >
                              {item.badgeAr}
                            </span>
                          )}
                          <p className="text-xs font-extrabold truncate">{item.titleAr || item.subtitleAr}</p>
                          {item.titleAr && item.subtitleAr && (
                            <p className="text-[10.5px] opacity-80 truncate">{item.subtitleAr}</p>
                          )}
                        </div>
                      </div>
                    )}
                  </button>
                );
              })
            : enabledNavItems.map((item, idx) => {
                const Icon = TOP_NAV_ICON_MAP[item.iconName] || Tag;
                const tone = TOP_NAV_TONE_STYLES[item.tone] || TOP_NAV_TONE_STYLES.blue;
                const label = isRtl ? item.labelAr || item.labelEn : item.labelEn || item.labelAr;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => !previewMode && navigateCustomer(resolveTopNavDestination(item.target))}
                    className="btn-press snap-start shrink-0 inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border text-xs sm:text-[13px] font-bold whitespace-nowrap transition-opacity hover:opacity-90 focus-visible:outline-none"
                    style={{
                      backgroundColor: tone.bg,
                      borderColor: tone.border,
                      color: tone.iconColor,
                    }}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${idx === 0 ? 'animate-tap-attention' : ''}`} />
                    <span className="text-[#1E3140]">{label}</span>
                  </button>
                );
              })}
        </div>
      </div>
    </div>
  );
}
