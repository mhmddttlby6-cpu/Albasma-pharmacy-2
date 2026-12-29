import {DeliveryMethod, Locale} from '../types/pharmacy';
import {formatCurrency} from './format';

export interface WhatsAppOrderItem {
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  promoLabel?: string;
}

export interface WhatsAppOrderPayload {
  pharmacyName: string;
  items: WhatsAppOrderItem[];
  originalSubtotal: number;
  totalDiscount: number;
  loyaltyDiscount?: number;
  deliveryFee: number;
  total: number;
  deliveryMethod: DeliveryMethod;
  customerName: string;
  customerPhone: string;
  address?: string;
  notes?: string;
  currencyAr?: string;
  currencyEn?: string;
  locale?: Locale;
}

export interface WhatsAppValidationResult {
  valid: boolean;
  /** Pure international digits (no +, spaces, dashes, or leading 00). */
  normalized: string;
  isEmpty: boolean;
  errorAr?: string;
  errorEn?: string;
}

/**
 * Strips formatting characters (spaces, dashes, parens, Unicode bidi marks)
 * and normalizes a phone number into digits suitable for https://wa.me/<digits>.
 */
export function normalizeInternationalPhone(raw: string | undefined | null): string {
  if (!raw) return '';
  // Remove invisible bidi/control marks, whitespace, and punctuation; keep digits only.
  const stripped = String(raw).replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\s\-().+]/g, '');
  if (!/^\d+$/.test(stripped)) {
    const digitsOnly = stripped.replace(/[^\d]/g, '');
    return digitsOnly.startsWith('00') ? digitsOnly.slice(2) : digitsOnly;
  }
  return stripped.startsWith('00') ? stripped.slice(2) : stripped;
}

/**
 * Validates a WhatsApp phone number against E.164 international format:
 * - Empty value is treated as valid-optional (WhatsApp buttons gracefully stay disabled/hidden).
 * - Non-empty must contain 7 to 15 digits, cannot start with '0' after removing '00',
 *   and must contain only allowed phone characters.
 */
export function validateWhatsAppNumber(raw: string | undefined | null): WhatsAppValidationResult {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return {valid: true, normalized: '', isEmpty: true};
  }

  // Reject letters or unexpected symbols.
  const cleanedForCharCheck = trimmed.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\s\-().+]/g, '');
  if (!/^\d+$/.test(cleanedForCharCheck)) {
    return {
      valid: false,
      normalized: '',
      isEmpty: false,
      errorAr: 'يجب أن يحتوي رقم واتساب على أرقام فقط وبالصيغة الدولية (مثال: +2189XXXXXXXX).',
      errorEn: 'WhatsApp number must contain digits only in international format (e.g. +2189XXXXXXXX).',
    };
  }

  const normalized = cleanedForCharCheck.startsWith('00')
    ? cleanedForCharCheck.slice(2)
    : cleanedForCharCheck;

  if (normalized.startsWith('0')) {
    return {
      valid: false,
      normalized,
      isEmpty: false,
      errorAr: 'أدخل الرقم بالصيغة الدولية متضمناً رمز الدولة بدون صفر محلي (مثال: +2189XXXXXXXX).',
      errorEn: 'Enter the number in international format with country code and no leading local 0.',
    };
  }

  if (normalized.length < 7 || normalized.length > 15) {
    return {
      valid: false,
      normalized,
      isEmpty: false,
      errorAr: 'يجب أن يتراوح طول الرقم الدولي بين 7 و 15 رقماً.',
      errorEn: 'International phone number must be between 7 and 15 digits.',
    };
  }

  return {valid: true, normalized, isEmpty: false};
}

/**
 * Resolves the effective pharmacy WhatsApp number strictly from the centrally
 * managed Admin Settings (`settings.whatsapp` stored in Google Sheets).
 * Never reads build-time env vars and never returns a hardcoded fallback number.
 */
export function getEffectiveWhatsAppNumber(settingsWhatsapp?: string | null): string {
  const fromSettings = validateWhatsAppNumber(settingsWhatsapp);
  if (fromSettings.valid && !fromSettings.isEmpty) {
    return fromSettings.normalized;
  }
  return '';
}

/**
 * Builds an official WhatsApp Click-to-Chat URL:
 *   https://wa.me/INTERNATIONAL_NUMBER?text=ENCODED_MESSAGE
 * Returns '' if the phone number is empty or invalid.
 */
export function buildOfficialWhatsAppUrl(rawNumber: string | undefined | null, message: string): string {
  const check = validateWhatsAppNumber(rawNumber);
  if (!check.valid || check.isEmpty) return '';
  return `https://wa.me/${check.normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Validates customer phone input inside the Cart / Checkout WhatsApp form.
 */
export function validateCustomerPhone(raw: string | undefined | null): boolean {
  const digits = normalizeInternationalPhone(raw);
  return digits.length >= 7 && digits.length <= 15;
}

/**
 * Generates a clean, properly formatted Arabic (or English) WhatsApp order message
 * that explicitly marks the order as pending pharmacy confirmation.
 */
export function buildWhatsAppOrderMessage(payload: WhatsAppOrderPayload): string {
  const locale = payload.locale ?? 'ar';
  const isRtl = locale === 'ar';
  const cur = (n: number) =>
    formatCurrency(n, locale, payload.currencyAr || 'د.ل', payload.currencyEn || 'LYD');

  const lines: string[] = [];

  if (isRtl) {
    lines.push(`مرحباً، أود تقديم طلب جديد من ${payload.pharmacyName}:`);
    lines.push('');
    lines.push('--- بيانات العميل ---');
    lines.push(`الاسم: ${payload.customerName.trim()}`);
    lines.push(`رقم الهاتف: ${payload.customerPhone.trim()}`);
    lines.push(
      `طريقة الاستلام: ${payload.deliveryMethod === 'pickup' ? 'استلام من الصيدلية' : 'توصيل إلى العنوان'}`,
    );
    if (payload.deliveryMethod === 'delivery' && payload.address?.trim()) {
      lines.push(`عنوان التوصيل: ${payload.address.trim()}`);
    }
    lines.push('');
    lines.push('--- المنتجات المطلوبة ---');
    payload.items.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. ${item.name} — الكمية: ${item.quantity} × ${cur(item.unitPrice)} = ${cur(item.lineTotal)}`,
      );
      if (item.promoLabel) {
        lines.push(`   (عرض مطبق: ${item.promoLabel})`);
      }
    });
    lines.push('');
    lines.push('--- ملخص الحساب ---');
    lines.push(`المجموع قبل الخصم: ${cur(payload.originalSubtotal)}`);
    if (payload.totalDiscount > 0) {
      lines.push(`إجمالي الخصومات: -${cur(payload.totalDiscount)}`);
    }
    if ((payload.loyaltyDiscount || 0) > 0) {
      lines.push(`خصم نقاط الولاء: -${cur(payload.loyaltyDiscount || 0)}`);
    }
    lines.push(
      `التوصيل: ${payload.deliveryFee === 0 ? 'مجاني' : cur(payload.deliveryFee)}`,
    );
    lines.push(`الإجمالي المطلوب: ${cur(payload.total)}`);
    if (payload.notes?.trim()) {
      lines.push('');
      lines.push(`ملاحظات العميل: ${payload.notes.trim()}`);
    }
    lines.push('');
    lines.push('تنبيه: هذا الطلب بانتظار تأكيد الصيدلية وتوفر المنتجات بعد استلام الرسالة.');
  } else {
    lines.push(`Hello, I would like to place an order with ${payload.pharmacyName}:`);
    lines.push('');
    lines.push('--- Customer Details ---');
    lines.push(`Name: ${payload.customerName.trim()}`);
    lines.push(`Phone: ${payload.customerPhone.trim()}`);
    lines.push(
      `Method: ${payload.deliveryMethod === 'pickup' ? 'Pharmacy Pickup' : 'Delivery'}`,
    );
    if (payload.deliveryMethod === 'delivery' && payload.address?.trim()) {
      lines.push(`Address: ${payload.address.trim()}`);
    }
    lines.push('');
    lines.push('--- Order Items ---');
    payload.items.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. ${item.name} — Qty: ${item.quantity} × ${cur(item.unitPrice)} = ${cur(item.lineTotal)}`,
      );
      if (item.promoLabel) {
        lines.push(`   (Applied offer: ${item.promoLabel})`);
      }
    });
    lines.push('');
    lines.push('--- Totals ---');
    lines.push(`Subtotal: ${cur(payload.originalSubtotal)}`);
    if (payload.totalDiscount > 0) {
      lines.push(`Discounts: -${cur(payload.totalDiscount)}`);
    }
    if ((payload.loyaltyDiscount || 0) > 0) {
      lines.push(`Loyalty Discount: -${cur(payload.loyaltyDiscount || 0)}`);
    }
    lines.push(`Delivery: ${payload.deliveryFee === 0 ? 'Free' : cur(payload.deliveryFee)}`);
    lines.push(`Estimated Total: ${cur(payload.total)}`);
    if (payload.notes?.trim()) {
      lines.push('');
      lines.push(`Notes: ${payload.notes.trim()}`);
    }
    lines.push('');
    lines.push('Note: This order is pending pharmacy confirmation after sending this message.');
  }

  return lines.join('\n');
}
