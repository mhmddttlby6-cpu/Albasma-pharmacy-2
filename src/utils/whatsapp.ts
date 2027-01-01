import {DeliveryMethod, Locale} from '../types/pharmacy';

export interface WhatsAppOrderItem {
  productId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal?: number;
  promoLabel?: string;
  priceVisible?: boolean;
}

/**
 * Product-only WhatsApp order payload.
 * Legacy optional fields are accepted solely for call-site compatibility and
 * are intentionally ignored so personal/delivery details never enter WhatsApp messages.
 */
export interface WhatsAppOrderPayload {
  pharmacyName?: string;
  items: WhatsAppOrderItem[];
  originalSubtotal?: number;
  totalDiscount?: number;
  loyaltyDiscount?: number;
  deliveryFee?: number;
  total?: number;
  deliveryMethod?: DeliveryMethod;
  customerName?: string;
  customerPhone?: string;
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

const WHATSAPP_DIVIDER = '━━━━━━━━━━━━';
const DEFAULT_PHARMACY_TITLE = 'صيدلية البسمة المركزية';

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatAmount(value: number): string {
  const rounded = roundMoney(value);
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/\.?0+$/, '');
}

/**
 * Strips formatting characters (spaces, dashes, parens, Unicode bidi marks)
 * and normalizes a phone number into digits suitable for https://wa.me/<digits>.
 */
export function normalizeInternationalPhone(raw: string | undefined | null): string {
  if (!raw) return '';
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
 * Legacy helper kept for compatibility with other phone validation callers.
 */
export function validateCustomerPhone(raw: string | undefined | null): boolean {
  const digits = normalizeInternationalPhone(raw);
  return digits.length >= 7 && digits.length <= 15;
}

/**
 * Generates the exact products-only Arabic WhatsApp order message.
 * Strictly omits personal data, delivery method/fee/address, notes, and any trailing text.
 */
export function buildWhatsAppOrderMessage(payload: WhatsAppOrderPayload): string {
  const pharmacyTitle = payload.pharmacyName?.trim() || DEFAULT_PHARMACY_TITLE;
  const currency = payload.currencyAr?.trim() || 'د.ل';

  // Aggregate duplicate entries safely (by productId if available, otherwise name + unitPrice)
  const aggregated: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    priceVisible: boolean;
  }> = [];
  const indexByKey = new Map<string, number>();

  for (const rawItem of payload.items || []) {
    const qty = Number(rawItem.quantity);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const cleanName = String(rawItem.name || '').trim();
    if (!cleanName) continue;

    const priceVisible = rawItem.priceVisible !== false;
    const unitPrice = priceVisible ? roundMoney(Number(rawItem.unitPrice) || 0) : 0;
    const key = rawItem.productId
      ? `id:${rawItem.productId}`
      : `name:${cleanName.toLowerCase()}::${priceVisible ? unitPrice : 'hidden'}`;

    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      const current = aggregated[existingIdx];
      current.quantity += qty;
      current.priceVisible = current.priceVisible && priceVisible;
      current.subtotal = current.priceVisible ? roundMoney(current.unitPrice * current.quantity) : 0;
    } else {
      const computedSubtotal = !priceVisible
        ? 0
        : rawItem.lineTotal !== undefined && Number.isFinite(rawItem.lineTotal)
        ? roundMoney(rawItem.lineTotal)
        : roundMoney(unitPrice * qty);
      indexByKey.set(key, aggregated.length);
      aggregated.push({
        name: cleanName,
        quantity: qty,
        unitPrice: priceVisible && qty > 0 ? roundMoney(computedSubtotal / qty) : unitPrice,
        subtotal: computedSubtotal,
        priceVisible,
      });
    }
  }

  let productsTotal = 0;
  let hasHiddenPrice = false;
  const lines: string[] = [
    `🟢 طلب منتجات – ${pharmacyTitle}`,
    '',
    '📦 المنتجات المطلوبة:',
    '',
  ];

  aggregated.forEach((item, idx) => {
    if (!item.priceVisible) {
      hasHiddenPrice = true;
      lines.push(`${idx + 1}. ${item.name}`);
      lines.push(`   الكمية: ${formatAmount(item.quantity)}`);
      lines.push('   السعر: السعر عند الاستفسار');
      lines.push('');
      return;
    }
    productsTotal = roundMoney(productsTotal + item.subtotal);
    lines.push(`${idx + 1}. ${item.name}`);
    lines.push(`   الكمية: ${formatAmount(item.quantity)}`);
    lines.push(`   سعر الوحدة: ${formatAmount(item.unitPrice)}`);
    lines.push(`   الإجمالي: ${formatAmount(item.subtotal)}`);
    lines.push('');
  });

  lines.push(WHATSAPP_DIVIDER);
  if (hasHiddenPrice) {
    lines.push(`💰 إجمالي المنتجات المسعّرة: ${formatAmount(productsTotal)} ${currency} (+ منتجات السعر عند الاستفسار)`);
  } else {
    lines.push(`💰 إجمالي المنتجات: ${formatAmount(productsTotal)} ${currency}`);
  }

  return lines.join('\n');
}
