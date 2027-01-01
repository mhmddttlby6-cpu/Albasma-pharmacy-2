import React from 'react';
import {Baby, Heart, RotateCcw, Smile, User, Users} from 'lucide-react';
import {ProductAudienceFilter} from '../types/pharmacy';
import {PRODUCT_AUDIENCE_FILTERS} from '../utils/productMeta';

const AUDIENCE_ICONS: Record<ProductAudienceFilter, React.ComponentType<{className?: string}>> = {
  men: User,
  women: Heart,
  children: Smile,
  seniors: Users,
  babies_diapers: Baby,
};

export function AudienceFilterBar({
  selected,
  onSelect,
  matchCount,
  isRtl = true,
  compact = false,
}: {
  selected: ProductAudienceFilter | null;
  onSelect: (next: ProductAudienceFilter | null) => void;
  matchCount?: number;
  isRtl?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 sm:gap-2 ${compact ? '' : 'py-1'}`}
      role="group"
      aria-label={isRtl ? 'تصفية المنتجات حسب الفئة' : 'Filter products by audience'}
    >
      {PRODUCT_AUDIENCE_FILTERS.map((opt) => {
        const Icon = AUDIENCE_ICONS[opt.id];
        const active = selected === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(active ? null : opt.id)}
            aria-pressed={active}
            className={`btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs sm:text-[13px] font-bold whitespace-nowrap transition-colors ${
              active
                ? 'bg-[var(--theme-primary)] text-white border-[var(--theme-primary)] shadow-xs'
                : 'bg-white text-[#354B5C] border-[#DCE7EE] hover:border-[var(--theme-primary)]/45 hover:bg-[#F4F9FB]'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{isRtl ? opt.labelAr : opt.labelEn}</span>
            {active && matchCount !== undefined && (
              <span className="tabular-nums text-[11px] bg-white/20 px-1.5 py-0.5 rounded-md leading-none">
                {matchCount}
              </span>
            )}
          </button>
        );
      })}

      {selected && (
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="btn-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F0F5F8] hover:bg-[#E2ECF2] text-[#1D6F8A] text-xs font-bold whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span>{isRtl ? 'العودة لكل المنتجات' : 'All products'}</span>
        </button>
      )}
    </div>
  );
}
