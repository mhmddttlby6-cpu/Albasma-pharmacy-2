import React, {useMemo, useState} from 'react';
import {
  Check,
  Copy,
  Info,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Trash2,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {formatCurrency} from '../../utils/format';
import {
  isPricePubliclyVisible,
  PRICE_ON_INQUIRY_AR,
  PRICE_ON_INQUIRY_EN,
} from '../../utils/productMeta';
import {createWhatsAppOrderRecord, loadSavedChatAccount} from '../../services/chatApi';
import {createOrderIdempotencyKey} from '../../utils/checkoutPricing';
import {
  buildOfficialWhatsAppUrl,
  buildWhatsAppOrderMessage,
  getEffectiveWhatsAppNumber,
} from '../../utils/whatsapp';
import {ProductImage} from '../../components/Shared';

function roundMoney(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function CheckoutPage() {
  const {
    locale,
    settings,
    remoteSync,
    smartCart,
    updateCartQty,
    removeFromCart,
    navigateCustomer,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);

  const [waCopied, setWaCopied] = useState(false);

  const waItems = useMemo(
    () =>
      smartCart.lines.map((l) => {
        const lineTotal = roundMoney(l.lineFinalTotal);
        const unitPrice = l.quantity > 0 ? roundMoney(lineTotal / l.quantity) : roundMoney(l.unitPrice);
        return {
          productId: l.product.id,
          name: isRtl ? l.product.nameAr : l.product.nameEn,
          quantity: l.quantity,
          unitPrice,
          lineTotal,
          priceVisible: isPricePubliclyVisible(l.product),
        };
      }),
    [smartCart.lines, isRtl],
  );

  const hasHiddenPriceItems = useMemo(
    () => waItems.some((item) => item.priceVisible === false),
    [waItems],
  );

  const productsTotal = useMemo(
    () =>
      roundMoney(
        waItems.reduce(
          (sum, item) => (item.priceVisible === false ? sum : sum + item.lineTotal),
          0,
        ),
      ),
    [waItems],
  );

  const cartSignature = useMemo(
    () => waItems.map((it) => `${it.productId}:${it.quantity}`).join('|'),
    [waItems],
  );
  const idempotencyKeyRef = React.useRef<{sig: string; key: string}>({sig: '', key: ''});
  const getStableIdempotencyKey = () => {
    if (idempotencyKeyRef.current.sig !== cartSignature || !idempotencyKeyRef.current.key) {
      idempotencyKeyRef.current = {sig: cartSignature, key: createOrderIdempotencyKey()};
    }
    return idempotencyKeyRef.current.key;
  };

  const waMessage = useMemo(() => {
    if (waItems.length === 0) return '';
    return buildWhatsAppOrderMessage({
      pharmacyName: settings.nameAr || 'صيدلية البسمة المركزية',
      items: waItems,
      currencyAr: settings.currencyAr || 'د.ل',
    });
  }, [waItems, settings.nameAr, settings.currencyAr]);

  const effectiveWaNumber = getEffectiveWhatsAppNumber(settings.whatsapp);
  const waOrderUrl =
    waItems.length > 0 && effectiveWaNumber
      ? buildOfficialWhatsAppUrl(effectiveWaNumber, waMessage)
      : '';

  const handleCopyWaMessage = async () => {
    if (!waMessage) return;
    try {
      await navigator.clipboard.writeText(waMessage);
      setWaCopied(true);
      notify(
        isRtl
          ? 'تم نسخ رسالة الطلب. الصقها في محادثة واتساب الصيدلية لإرسالها.'
          : 'Order message copied.',
        'success',
      );
      window.setTimeout(() => setWaCopied(false), 2500);
    } catch {
      notify(
        isRtl ? 'تعذّر النسخ التلقائي. يمكنك تحديد النص ونسخه يدوياً.' : 'Could not copy automatically.',
        'warning',
      );
    }
  };

  if (smartCart.lines.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Package className="w-12 h-12 text-[#1D6F8A] mx-auto" />
        <h1 className="text-xl font-bold text-[#1E3140]">
          {isRtl ? 'لا توجد منتجات في السلة حالياً' : 'No products in your cart'}
        </h1>
        <p className="text-sm text-[#6C808F]">
          {isRtl
            ? 'أضف المنتجات المطلوبة أولاً ثم أرسلها مباشرة عبر واتساب.'
            : 'Add products first, then send your order directly via WhatsApp.'}
        </p>
        <button
          type="button"
          onClick={() => navigateCustomer('shop')}
          className="btn-press px-5 py-2.5 rounded-xl bg-[#1D6F8A] text-white text-sm font-bold"
        >
          {isRtl ? 'تصفح المنتجات' : 'Browse Products'}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E3140]">
          {isRtl ? 'إرسال طلب المنتجات عبر واتساب' : 'Order Products via WhatsApp'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'الطلب يتم عبر واتساب فقط دون الحاجة لإدخال الاسم أو رقم الهاتف أو العنوان داخل الموقع.'
            : 'Orders are placed exclusively via WhatsApp — no personal or delivery forms required here.'}
        </p>
      </div>

      {/* Honest draft notice */}
      <div className="p-4 rounded-2xl bg-[#EDF5F9] border border-[#CFE1EC] text-[#1E4B61] text-xs sm:text-sm flex items-start gap-2.5 leading-relaxed">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#1D6F8A]" />
        <span>
          {isRtl
            ? 'ملاحظة مهمة: فتح واتساب ينشئ مسودة رسالة بالمنتجات فقط ولا يُعدّ طلباً مؤكداً. يتم تأكيد التوفر والسعر وتفاصيل التوصيل مباشرة مع الصيدلي بعد إرسال الرسالة.'
            : 'Important: Opening WhatsApp creates a draft message only and does not confirm an order. Availability, pricing, and delivery are confirmed with the pharmacist after sending.'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Selected Products List */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#1E3140]">
              {isRtl ? 'المنتجات المختارة' : 'Selected Products'}
            </h2>
            <span className="text-xs font-bold text-[#6C808F] tabular-nums">
              {waItems.length} {isRtl ? 'منتج' : 'items'}
            </span>
          </div>

          <div className="divide-y divide-[#EDF3F7]">
            {smartCart.lines.map((line) => {
              const lineTotal = roundMoney(line.lineFinalTotal);
              const unitPrice = line.quantity > 0 ? roundMoney(lineTotal / line.quantity) : roundMoney(line.unitPrice);
              const name = isRtl ? line.product.nameAr : line.product.nameEn;
              return (
                <div key={line.product.id} className="py-3.5 flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl bg-[#EDF5F9] overflow-hidden shrink-0">
                    <ProductImage src={line.product.image} alt={name} className="w-full h-full" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-sm font-bold text-[#1E3140] line-clamp-2">{name}</p>
                    <p className="text-xs text-[#6C808F] tabular-nums">
                      {!isPricePubliclyVisible(line.product)
                        ? isRtl
                          ? PRICE_ON_INQUIRY_AR
                          : PRICE_ON_INQUIRY_EN
                        : isRtl
                        ? `سعر الوحدة: ${cur(unitPrice)}`
                        : `Unit: ${cur(unitPrice)}`}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <div className="inline-flex items-center border border-[#DCE7EE] rounded-lg bg-[#F7FAFC]">
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.product.id, line.quantity - 1)}
                          className="w-8 h-8 flex items-center justify-center text-[#536878]"
                          aria-label={isRtl ? 'إنقاص الكمية' : 'Decrease quantity'}
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-bold tabular-nums">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.product.id, line.quantity + 1)}
                          disabled={line.quantity >= line.product.stock}
                          className="w-8 h-8 flex items-center justify-center text-[#536878] disabled:opacity-40"
                          aria-label={isRtl ? 'زيادة الكمية' : 'Increase quantity'}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(line.product.id)}
                        className="p-2 text-[#6C808F] hover:text-[#9E424F]"
                        aria-label={isRtl ? 'حذف المنتج' : 'Remove item'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <span className="block text-sm font-extrabold text-[#1E3140] tabular-nums">
                      {!isPricePubliclyVisible(line.product)
                        ? isRtl
                          ? PRICE_ON_INQUIRY_AR
                          : PRICE_ON_INQUIRY_EN
                        : cur(lineTotal)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#DCE7EE] flex items-center justify-between gap-3">
            <span className="text-base font-bold text-[#1E3140]">
              {isRtl ? 'إجمالي المنتجات' : 'Products Total'}
            </span>
            <span className="text-end">
              <span className="block text-xl font-extrabold text-[#1D6F8A] tabular-nums">
                {hasHiddenPriceItems && productsTotal === 0
                  ? isRtl
                    ? PRICE_ON_INQUIRY_AR
                    : PRICE_ON_INQUIRY_EN
                  : cur(productsTotal)}
              </span>
              {hasHiddenPriceItems && productsTotal > 0 && (
                <span className="block text-xs font-semibold text-[#6C808F]">
                  + {isRtl ? PRICE_ON_INQUIRY_AR : PRICE_ON_INQUIRY_EN}
                </span>
              )}
            </span>
          </div>
        </section>

        {/* WhatsApp Message Preview & Send Actions */}
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-[#1E3140]">
            {isRtl ? 'معاينة رسالة واتساب' : 'WhatsApp Message Preview'}
          </h2>

          <pre
            dir="rtl"
            className="p-3.5 rounded-xl bg-[#F5F9FC] border border-[#DCE7EE] text-xs text-[#1E3140] whitespace-pre-wrap break-words leading-relaxed font-sans max-h-80 overflow-y-auto"
          >
            {waMessage}
          </pre>

          {!effectiveWaNumber && (
            <p className="text-xs text-[#7D4B10] bg-[#FDF4E6] rounded-xl p-3 leading-relaxed">
              {remoteSync.error
                ? isRtl
                  ? 'تعذّر تحميل رقم واتساب الصيدلية مؤقتاً. يمكنك نسخ رسالة الطلب أدناه أو تحديث الصفحة.'
                  : 'Could not load the pharmacy WhatsApp number temporarily. Copy the message below or refresh.'
                : isRtl
                ? 'رقم واتساب الصيدلية غير مضاف بعد. أضفه من إعدادات الإدارة أو استخدم زر نسخ الرسالة.'
                : 'Pharmacy WhatsApp number is not set. Add it in Admin Settings or copy the message.'}
            </p>
          )}

          <div className="space-y-2.5">
            {waOrderUrl ? (
              <a
                href={waOrderUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  const savedAcc = loadSavedChatAccount();
                  void createWhatsAppOrderRecord(
                    {
                      idempotencyKey: getStableIdempotencyKey(),
                      whatsappMessage: waMessage,
                      items: waItems.map((it) => ({productId: it.productId, quantity: it.quantity})),
                    },
                    savedAcc?.accessToken,
                  ).catch(() => {
                    // Non-blocking: customer can still send via WhatsApp even if offline
                  });
                  notify(
                    isRtl
                      ? 'تم فتح مسودة الطلب في واتساب وحفظ طلب مبدئي بانتظار التأكيد — لا يُؤكد إلا بعد رد الصيدلي.'
                      : 'WhatsApp draft opened — order is pending until confirmed by the pharmacist.',
                    'info',
                  );
                }}
                className="btn-press w-full min-h-[50px] px-4 rounded-xl bg-[#1E7A46] hover:bg-[#176238] text-white text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <span>{isRtl ? 'إرسال الطلب عبر واتساب' : 'Send Order via WhatsApp'}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() =>
                  notify(
                    isRtl
                      ? 'أضف رقم واتساب الصيدلية في الإعدادات المركزية أو انسخ الرسالة أدناه.'
                      : 'Add the pharmacy WhatsApp number in Settings or copy the message below.',
                    'warning',
                  )
                }
                className="btn-press w-full min-h-[50px] px-4 rounded-xl bg-[#1E7A46]/70 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <span>{isRtl ? 'إرسال الطلب عبر واتساب' : 'Send Order via WhatsApp'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopyWaMessage()}
              className="btn-press w-full min-h-[44px] px-4 rounded-xl border border-[#DCE7EE] bg-white hover:bg-[#F7FAFC] text-[#1E3140] text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              {waCopied ? <Check className="w-4 h-4 text-[#1E7A46]" /> : <Copy className="w-4 h-4" />}
              <span>
                {waCopied
                  ? isRtl
                    ? 'تم نسخ رسالة الطلب'
                    : 'Copied'
                  : isRtl
                  ? 'نسخ رسالة الطلب'
                  : 'Copy Order Message'}
              </span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
