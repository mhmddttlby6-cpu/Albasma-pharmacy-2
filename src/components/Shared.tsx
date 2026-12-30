import React, {useEffect, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  Baby,
  Bandage,
  CheckCircle2,
  Droplets,
  Info,
  Leaf,
  Package,
  PartyPopper,
  Pill,
  Smile,
  Sparkles,
  Stethoscope,
  Wind,
  X,
} from 'lucide-react';
import {FlyingItemState, ToastItem} from '../context/PharmacyContext';
import {resolveAppAssetUrl} from '../utils/format';

export function LogoMark({
  className = 'w-8 h-8',
  logoUrl,
  alt = 'صيدلية البسمة المركزية',
  heightPx,
  framed = false,
}: {
  className?: string;
  logoUrl?: string;
  alt?: string;
  heightPx?: number;
  framed?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  const resolvedLogoUrl = resolveAppAssetUrl(logoUrl);

  useEffect(() => {
    setFailed(false);
  }, [resolvedLogoUrl]);

  const sizeStyle = heightPx ? {height: `${heightPx}px`, maxWidth: 'min(100%, 340px)'} : undefined;

  if (resolvedLogoUrl && !failed) {
    return (
      <img
        src={resolvedLogoUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={sizeStyle}
        className={`${heightPx ? 'w-auto' : className} object-contain ${
          framed ? 'rounded-2xl bg-white border border-[var(--theme-border-tint)] p-1.5 shadow-sm' : 'rounded-xl'
        }`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={heightPx ? {height: `${heightPx}px`, width: `${heightPx}px`} : undefined}
      className={heightPx ? 'shrink-0' : className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" style={{fill: 'var(--theme-soft)'}} />
      <rect x="14.5" y="7" width="7" height="22" rx="3.5" style={{fill: 'var(--theme-primary)'}} />
      <rect x="7" y="14.5" width="22" height="7" rx="3.5" style={{fill: 'var(--theme-accent)'}} />
      <circle cx="18" cy="18" r="2.2" fill="#FFFFFF" />
    </svg>
  );
}

export function CategoryIcon({name, className = 'w-5 h-5'}: {name: string; className?: string}) {
  switch (name) {
    case 'Pill':
      return <Pill className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Stethoscope':
      return <Stethoscope className={className} />;
    case 'Bandage':
      return <Bandage className={className} />;
    case 'Baby':
      return <Baby className={className} />;
    case 'Leaf':
      return <Leaf className={className} />;
    case 'Activity':
      return <Activity className={className} />;
    case 'Droplets':
      return <Droplets className={className} />;
    case 'Wind':
      return <Wind className={className} />;
    case 'Smile':
      return <Smile className={className} />;
    default:
      return <Package className={className} />;
  }
}

export function ProductImage({
  src,
  alt,
  focal = 'center center',
  fit = 'cover',
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  focal?: string;
  fit?: 'cover' | 'contain';
  className?: string;
  fallbackTitle?: string;
}) {
  const resolvedSrc = resolveAppAssetUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F4F7FA] text-[#1D6F8A] p-3 text-center ${className}`}
      >
        <Package className="w-7 h-7 mb-1.5 opacity-60" strokeWidth={1.5} />
        <span className="text-[11px] font-medium text-[#6C808F] line-clamp-2">{fallbackTitle || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{objectPosition: focal}}
      className={`${fit === 'contain' ? 'object-contain' : 'object-cover'} ${className}`}
      loading="lazy"
    />
  );
}

export function CategoryImage({
  src,
  alt,
  iconName = 'Package',
  accentTone = 'blue',
  className = 'w-11 h-11 rounded-xl',
  iconClassName = 'w-5 h-5',
  style,
}: {
  src?: string;
  alt: string;
  iconName?: string;
  accentTone?: 'blue' | 'mint';
  className?: string;
  iconClassName?: string;
  style?: React.CSSProperties;
}) {
  const trimmed = resolveAppAssetUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [trimmed]);

  const fallbackColors =
    accentTone === 'mint'
      ? 'bg-gradient-to-br from-[#E6F4EF] to-[#D6ECE3] text-[#267E66]'
      : 'bg-gradient-to-br from-[#EDF5F9] to-[#E0EEF5] text-[#1D6F8A]';

  if (!trimmed || failed) {
    return (
      <div
        className={`flex items-center justify-center overflow-hidden ${fallbackColors} ${className}`}
        style={style}
        aria-hidden="true"
      >
        <CategoryIcon name={iconName} className={iconClassName} />
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-[#EDF5F9] ${className}`} style={style}>
      <img
        src={trimmed}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    </div>
  );
}

/** Smooth flying thumbnail overlay when adding a product to cart */
export function FlyingCartOverlay({item}: {item: FlyingItemState | null}) {
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    if (!item) {
      setMoved(false);
      return;
    }
    const raf = requestAnimationFrame(() => setMoved(true));
    return () => cancelAnimationFrame(raf);
  }, [item]);

  if (!item) return null;

  return (
    <div
      className="fixed z-[80] pointer-events-none rounded-xl overflow-hidden shadow-lg border-2 border-[#1D6F8A]"
      style={{
        left: 0,
        top: 0,
        width: 52,
        height: 52,
        transform: moved
          ? `translate(${item.endX - 26}px, ${item.endY - 26}px) scale(0.32)`
          : `translate(${item.startX - 26}px, ${item.startY - 26}px) scale(1)`,
        opacity: moved ? 0.25 : 1,
        transition: 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 560ms ease',
      }}
      aria-hidden="true"
    >
      <img src={item.image} alt="" className="w-full h-full object-cover" />
    </div>
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-20 md:bottom-6 start-4 z-[70] flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)]"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const toneStyles =
          toast.tone === 'celebrate'
            ? 'bg-[#E6F4EF] border-[#9AD2BE] text-[#175242] shadow-md'
            : toast.tone === 'warning'
            ? 'bg-[#FDF4E6] border-[#EED2A3] text-[#7D4B10]'
            : toast.tone === 'info'
            ? 'bg-[#EDF5F9] border-[#C9DCE6] text-[#1D4E63]'
            : 'bg-[#FFFFFF] border-[#C7E2D8] text-[#1E3140]';
        const Icon =
          toast.tone === 'celebrate'
            ? PartyPopper
            : toast.tone === 'warning'
            ? AlertTriangle
            : toast.tone === 'info'
            ? Info
            : CheckCircle2;
        const iconColor =
          toast.tone === 'celebrate'
            ? 'text-[#267E66] animate-icon-wiggle'
            : toast.tone === 'warning'
            ? 'text-[#A66316]'
            : toast.tone === 'info'
            ? 'text-[#1D6F8A]'
            : 'text-[#267E66]';

        return (
          <div
            key={toast.id}
            className={`animate-toast-in flex items-center gap-3 px-4 py-3 rounded-xl border shadow-sm ${toneStyles}`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
            <span className="text-sm font-medium flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-[#6C808F] hover:text-[#1E3140] p-0.5 rounded shrink-0"
              aria-label="إغلاق الإشعار"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="bg-white rounded-xl border border-[#E2EBF0] overflow-hidden flex flex-col">
      <div className="aspect-square skeleton-shimmer" />
      <div className="p-2.5 sm:p-3 space-y-2">
        <div className="h-2.5 w-14 rounded skeleton-shimmer" />
        <div className="h-3.5 w-4/5 rounded skeleton-shimmer" />
        <div className="h-3 w-1/2 rounded skeleton-shimmer" />
        <div className="flex items-center justify-between pt-2 border-t border-[#F0F4F7]">
          <div className="h-4 w-14 rounded skeleton-shimmer" />
          <div className="h-8 w-16 rounded-lg skeleton-shimmer" />
        </div>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'تأكيد',
  cancelLabel = 'إلغاء',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/35 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="animate-modal-pop bg-white rounded-2xl border border-[#DCE7EE] max-w-md w-full p-6 shadow-lg">
        <h3 id="confirm-modal-title" className="text-lg font-bold text-[#1E3140]">
          {title}
        </h3>
        <p className="text-sm text-[#536878] mt-2 leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-3 mt-6">
          <button
            type="button"
            onClick={onCancel}
            className="btn-press px-4 py-2 text-sm font-medium text-[#536878] bg-[#EDF5F9] hover:bg-[#DFEEF5] rounded-lg transition-colors whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`btn-press px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap ${
              danger ? 'bg-[#9E424F] hover:bg-[#843440]' : 'bg-[#1D6F8A] hover:bg-[#175A70]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
