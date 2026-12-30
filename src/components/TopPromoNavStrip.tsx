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
  Package,
  Percent,
  Pill,
  Sparkles,
  Star,
  Tag,
  User,
} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {useSwipeGuidance} from '../hooks/useSwipeGuidance';
import {TopNavIconName, TopNavTargetRoute, TopNavTone} from '../types/pharmacy';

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

export function TopPromoNavStrip() {
  const {locale, topNavItems, navigateCustomer} = usePharmacy();
  const isRtl = locale === 'ar';

  const stripRef = useRef<HTMLDivElement | null>(null);
  const [scrollCue, setScrollCue] = useState<{canStart: boolean; canEnd: boolean}>({
    canStart: false,
    canEnd: false,
  });
  const {guidanceClass} = useSwipeGuidance(stripRef, isRtl, true, topNavItems.length);

  const enabledItems = useMemo(
    () =>
      [...topNavItems]
        .filter((item) => item.visible && (item.labelAr.trim() || item.labelEn.trim()))
        .sort((a, b) => (a.order || 0) - (b.order || 0)),
    [topNavItems],
  );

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
  }, [updateScrollCue, enabledItems.length, locale]);

  if (enabledItems.length === 0) {
    return null;
  }

  return (
    <div
      className="bg-white border-b border-[#E8F0F4]"
      aria-label={isRtl ? 'شريط التنقل والعروض السريع' : 'Quick promotional navigation'}
    >
      <div className="relative max-w-7xl mx-auto px-2.5 sm:px-6 py-1.5">
        {scrollCue.canStart && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 start-0 w-8 z-10 flex items-center justify-start ps-1"
            style={{
              background: isRtl
                ? 'linear-gradient(to left, rgba(255,255,255,0.96), rgba(255,255,255,0))'
                : 'linear-gradient(to right, rgba(255,255,255,0.96), rgba(255,255,255,0))',
            }}
          >
            {isRtl ? (
              <ChevronRight className="w-3.5 h-3.5 text-[#6C808F]" />
            ) : (
              <ChevronLeft className="w-3.5 h-3.5 text-[#6C808F]" />
            )}
          </div>
        )}

        {scrollCue.canEnd && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 end-0 w-8 z-10 flex items-center justify-end pe-1"
            style={{
              background: isRtl
                ? 'linear-gradient(to right, rgba(255,255,255,0.96), rgba(255,255,255,0))'
                : 'linear-gradient(to left, rgba(255,255,255,0.96), rgba(255,255,255,0))',
            }}
          >
            {isRtl ? (
              <ChevronLeft className="w-3.5 h-3.5 text-[#6C808F]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[#6C808F]" />
            )}
          </div>
        )}

        <div
          ref={stripRef}
          onScroll={updateScrollCue}
          className={`flex flex-nowrap items-center sm:justify-center gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory touch-pan-x overscroll-x-contain py-0.5 ${guidanceClass}`}
        >
          {enabledItems.map((item, idx) => {
            const Icon = TOP_NAV_ICON_MAP[item.iconName] || Tag;
            const tone = TOP_NAV_TONE_STYLES[item.tone] || TOP_NAV_TONE_STYLES.blue;
            const label = isRtl ? item.labelAr || item.labelEn : item.labelEn || item.labelAr;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateCustomer(resolveTopNavDestination(item.target))}
                className="btn-press snap-start shrink-0 inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-full border text-xs sm:text-[13px] font-bold whitespace-nowrap transition-opacity hover:opacity-90 focus-visible:outline-none"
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
