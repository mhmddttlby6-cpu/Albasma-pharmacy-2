import {Locale, OrderStatus, Product} from '../types/pharmacy';

/**
 * Resolves local `/src/assets/...` paths against Vite's BASE_URL so they work on
 * both Cloudflare Workers (`base: '/'`) and GitHub Pages subpath builds (`base: './'`).
 * Leaves external HTTPS URLs (e.g. Google Drive) and data URLs untouched.
 */
export function resolveAppAssetUrl(src: string | undefined): string {
  const trimmed = (src || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) {
    const base =
      typeof import.meta !== 'undefined' &&
      (import.meta as {env?: {BASE_URL?: string}}).env?.BASE_URL
        ? (import.meta as {env?: {BASE_URL?: string}}).env!.BASE_URL!
        : '/';
    if (base && base !== '/') {
      const prefix = base.endsWith('/') ? base : `${base}/`;
      return `${prefix}${trimmed.slice(1)}`;
    }
  }
  return trimmed;
}

export function formatCurrency(amount: number, locale: Locale = 'ar', currencyAr = 'د.ل', currencyEn = 'LYD'): string {
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return locale === 'ar' ? `${formatted} ${currencyAr}` : `${formatted} ${currencyEn}`;
}

export function formatDate(isoDate: string, locale: Locale = 'ar'): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString(locale === 'ar' ? 'ar-LY' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(isoDate: string, locale: Locale = 'ar'): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString(locale === 'ar' ? 'ar-LY' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export type StockState = 'out' | 'low' | 'ok';

export function getStockState(product: Pick<Product, 'stock' | 'minStock' | 'active'>): StockState {
  if (!product.active || product.stock <= 0) return 'out';
  if (product.stock <= product.minStock) return 'low';
  return 'ok';
}

export type ExpiryState = 'expired' | 'soon' | 'ok';

export function getDaysUntilExpiry(expirationDate: string): number {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const exp = new Date(expirationDate);
  exp.setHours(0, 0, 0, 0);
  return Math.round((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export function getExpiryState(expirationDate: string, soonDays = 90): ExpiryState {
  const days = getDaysUntilExpiry(expirationDate);
  if (days < 0) return 'expired';
  if (days <= soonDays) return 'soon';
  return 'ok';
}

export function getEffectivePrice(product: Pick<Product, 'price' | 'offerPrice'>): number {
  if (product.offerPrice !== null && product.offerPrice !== undefined && product.offerPrice > 0 && product.offerPrice < product.price) {
    return product.offerPrice;
  }
  return product.price;
}

export function hasActiveDiscount(product: Pick<Product, 'price' | 'offerPrice'>): boolean {
  return (
    product.offerPrice !== null &&
    product.offerPrice !== undefined &&
    product.offerPrice > 0 &&
    product.offerPrice < product.price
  );
}

export function getDiscountPercent(price: number, offerPrice: number): number {
  if (price <= 0 || offerPrice >= price) return 0;
  return Math.round(((price - offerPrice) / price) * 100);
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  {labelAr: string; labelEn: string; textClass: string; bgClass: string}
> = {
  new: {
    labelAr: 'جديد',
    labelEn: 'New',
    textClass: 'text-[#1D6F8A]',
    bgClass: 'bg-[#E5F1F6]',
  },
  awaiting_confirmation: {
    labelAr: 'بانتظار تأكيد الصيدلي',
    labelEn: 'Awaiting Confirmation',
    textClass: 'text-[#8C5B12]',
    bgClass: 'bg-[#FDF4E6]',
  },
  pending: {
    labelAr: 'قيد المراجعة',
    labelEn: 'Pending',
    textClass: 'text-[#8C5B12]',
    bgClass: 'bg-[#FDF4E6]',
  },
  confirmed: {
    labelAr: 'تم التأكيد',
    labelEn: 'Confirmed',
    textClass: 'text-[#1D6F8A]',
    bgClass: 'bg-[#E5F1F6]',
  },
  preparing: {
    labelAr: 'قيد التجهيز',
    labelEn: 'Preparing',
    textClass: 'text-[#1D6F8A]',
    bgClass: 'bg-[#EDF5F9]',
  },
  ready: {
    labelAr: 'جاهز للاستلام / التوصيل',
    labelEn: 'Ready',
    textClass: 'text-[#267E66]',
    bgClass: 'bg-[#E6F4EF]',
  },
  delivered: {
    labelAr: 'تم التسليم',
    labelEn: 'Delivered',
    textClass: 'text-[#1E6652]',
    bgClass: 'bg-[#E6F4EF]',
  },
  cancelled: {
    labelAr: 'ملغي',
    labelEn: 'Cancelled',
    textClass: 'text-[#9E424F]',
    bgClass: 'bg-[#FBEFF1]',
  },
};

export function buildWhatsAppLink(whatsappNumber: string, message: string): string {
  const digits = String(whatsappNumber ?? '').replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\s\-().+]/g, '');
  if (!digits || !/^\d+$/.test(digits)) return '';
  const cleanNumber = digits.startsWith('00') ? digits.slice(2) : digits;
  if (cleanNumber.startsWith('0') || cleanNumber.length < 7 || cleanNumber.length > 15) return '';
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`;
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]): void {
  const neutralizeFormula = (value: string): string => {
    const trimmed = value.replace(/^ +/, '');
    if (/^[=+\-@\t\r]/.test(value) || /^[=+\-@]/.test(trimmed)) {
      return `'${value}`;
    }
    return value;
  };
  const escape = (val: string | number | null | undefined) => {
    if (val === null || val === undefined) return '';
    // Keep actual JS numbers untouched so numeric columns stay usable in spreadsheets
    const raw = typeof val === 'number' ? String(val) : neutralizeFormula(String(val));
    if (/[",\n\r]/.test(raw)) {
      return `"${raw.replace(/"/g, '""')}"`;
    }
    return raw;
  };
  const csvBody = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  // Add UTF-8 BOM so Microsoft Excel & Google Sheets preserve Arabic text cleanly
  const blob = new Blob(['\uFEFF' + csvBody], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
