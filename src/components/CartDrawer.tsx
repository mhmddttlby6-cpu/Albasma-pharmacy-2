import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {formatCurrency} from '../utils/format';
import {isPricePubliclyVisible, PRICE_ON_INQUIRY_AR, PRICE_ON_INQUIRY_EN} from '../utils/productMeta';
import {createWhatsAppOrderRecord, loadSavedChatAccount} from '../services/chatApi';
import {createOrderIdempotencyKey} from '../utils/checkoutPricing';
import {
  buildOfficialWhatsAppUrl,
  buildWhatsAppOrderMessage,
  getEffectiveWhatsAppNumber,
} from '../utils/whatsapp';
import {ProductImage} from './Shared';

function roundMoney(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function CartDrawer() {
  const {
    locale,
    cart,
    cartOpen,
    setCartOpen,
    settings,
    remoteSync,
    smartCart,
    addBundleToCart,
    updateCartQty,
    removeFromCart,
    navigateCustomer,
    notify,
  } = usePharmacy();

  const [waCopied, setWaCopied] = useState(false);

  const isRtl = locale === 'ar';
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);

  const effectiveWaNumber = getEffectiveWhatsAppNumber(settings.whatsapp);

  // Products-only items and total matching the exact WhatsApp order template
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

  const waMessage = useMemo(() => {
    if (waItems.length === 0) return '';
    return buildWhatsAppOrderMessage({
      pharmacyName: settings.nameAr || 'صيدلية البسمة المركزية',
      items: waItems,
      currencyAr: settings.currencyAr || 'د.ل',
    });
  }, [waItems, settings.nameAr, settings.currencyAr]);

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
          ? 'تم نسخ رسالة الطلب. يمكنك لصقها وإرسالها في واتساب الصيدلية.'
          : 'Order message copied.',
        'success',
      );
      window.setTimeout(() => setWaCopied(false), 2500);
    } catch {
      notify(
        isRtl ? 'تعذّر النسخ التلقائي. يمكنك مراجعة الطلب ونسخه يدوياً.' : 'Could not copy automatically.',
        'warning',
      );
    }
  };

  if (!cartOpen) return null;

  const suggestedBundles = smartCart.eligibleBundles.filter((b) => {
    const ids = b.productIds || [];
    const inCartCount = ids.filter((id) => smartCart.lines.some((l) => l.product.id === id)).length;
    return inCartCount < ids.length;
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="سلة التسوق">
      <div
        className="absolute inset-0 bg-[#1E3140]/35 backdrop-blur-[1px]"
        onClick={() => setCartOpen(false)}
      />

      <aside
        className={`relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-s border-[#DCE7EE] ${
          isRtl ? 'slide-drawer-rtl' : 'slide-drawer-ltr'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DCE7EE]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#1D6F8A]" />
            <h2 className="text-base font-bold text-[#1E3140]">
              {isRtl ? 'سلة المنتجات' : 'Shopping Cart'}
            </h2>
            <span className="text-xs text-[#6C808F] tabular-nums">({cart.length})</span>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            className="btn-press w-9 h-9 rounded-lg flex items-center justify-center text-[#536878] hover:bg-[#EDF5F9] transition-colors"
            aria-label="إغلاق السلة"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Unavailable alert */}
          {smartCart.unavailableItems.length > 0 && (
            <div className="p-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1">
                <p className="font-semibold">
                  {isRtl
                    ? 'منتجات غير متوفرة حالياً ولن تُحتسب ضمن الطلب:'
                    : 'Unavailable items excluded from total:'}
                </p>
                {smartCart.unavailableItems.map((u) => (
                  <div key={u.productId} className="flex items-center justify-between gap-2">
                    <span className="truncate">{u.product?.nameAr || 'منتج غير متاح'}</span>
                    <button
                      type="button"
                      onClick={() => removeFromCart(u.productId)}
                      className="underline shrink-0"
                    >
                      {isRtl ? 'حذف' : 'Remove'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Empty state */}
          {smartCart.lines.length === 0 && smartCart.unavailableItems.length === 0 ? (
            <div className="py-14 flex flex-col items-center justify-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-[#EDF5F9] flex items-center justify-center text-[#1D6F8A] mb-4">
                <ShoppingBag className="w-7 h-7" strokeWidth={1.5} />
              </div>
              <h3 className="text-base font-bold text-[#1E3140]">
                {isRtl ? 'السلة فارغة حالياً' : 'Your cart is empty'}
              </h3>
              <p className="text-sm text-[#6C808F] mt-1 max-w-[240px]">
                {isRtl
                  ? 'أضف المنتجات التي تحتاجها ثم اطلبها مباشرة عبر واتساب.'
                  : 'Add products to your cart and order them directly via WhatsApp.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigateCustomer('shop');
                }}
                className="btn-press mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D6F8A] hover:bg-[#175A70] rounded-xl transition-colors"
              >
                {isRtl ? 'تصفح المنتجات' : 'Browse Products'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#EDF3F7]">
              {smartCart.lines.map((line) => {
                const name = isRtl ? line.product.nameAr : line.product.nameEn;
                return (
                  <div key={line.product.id} className="py-3.5 flex gap-3">
                    <div className="w-20 h-20 rounded-xl bg-[#EDF5F9] overflow-hidden shrink-0">
                      <ProductImage
                        src={line.product.image}
                        alt={name}
                        focal={line.product.imageFocal}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCartOpen(false);
                            navigateCustomer('product', {productId: line.product.id});
                          }}
                          className="text-start text-sm font-bold text-[#1E3140] line-clamp-2 hover:text-[#1D6F8A]"
                        >
                          {name}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFromCart(line.product.id)}
                          className="text-[#6C808F] hover:text-[#9E424F] p-1 rounded shrink-0"
                          aria-label="حذف المنتج"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {line.appliedPromoName && line.lineSavings > 0 && (
                        <p className="text-[11px] font-semibold text-[#267E66] mt-0.5 truncate">
                          {line.appliedPromoName}
                        </p>
                      )}

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-[#DCE7EE] rounded-lg bg-[#F7FAFC]">
                          <button
                            type="button"
                            onClick={() => updateCartQty(line.product.id, line.quantity - 1)}
                            className="w-7 h-7 flex items-center justify-center text-[#536878] hover:text-[#1E3140]"
                            aria-label="إنقاص الكمية"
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
                            className="w-7 h-7 flex items-center justify-center text-[#536878] hover:text-[#1E3140] disabled:opacity-40"
                            aria-label="زيادة الكمية"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-end leading-tight">
                          {isPricePubliclyVisible(line.product) ? (
                            <>
                              <span className="block text-sm font-bold text-[#1E3140] tabular-nums">
                                {cur(line.lineFinalTotal)}
                              </span>
                              {line.lineSavings > 0 && (
                                <span className="block text-[11px] text-[#6C808F] line-through tabular-nums">
                                  {cur(line.lineOriginalTotal)}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="block text-xs font-bold text-[#8C5B12]">
                              {isRtl ? PRICE_ON_INQUIRY_AR : PRICE_ON_INQUIRY_EN}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Bundle suggestions inside cart */}
          {suggestedBundles.length > 0 && (
            <div className="pt-3 border-t border-[#EDF3F7] space-y-2">
              <h3 className="text-xs font-bold text-[#1E3140]">
                {isRtl ? 'باقات توفير يمكنك إضافتها' : 'Bundles You Can Unlock'}
              </h3>
              {suggestedBundles.slice(0, 1).map((bundle) => (
                <div
                  key={bundle.id}
                  className="rounded-xl bg-[#EAF6F2] border border-[#CBE5DB] p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1E3140] truncate">{bundle.nameAr}</p>
                    <p className="text-[11px] text-[#1E6652] mt-0.5 tabular-nums">
                      {bundle.bundlePrice ? `سعر الباقة: ${cur(bundle.bundlePrice)}` : bundle.descriptionAr}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addBundleToCart(bundle.productIds || [], bundle.nameAr)}
                    className="btn-press px-3 py-1.5 rounded-lg bg-[#267E66] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    {isRtl ? 'إضافة الباقة' : 'Add Bundle'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer — WhatsApp-only ordering (no personal info or delivery fee) */}
        {smartCart.lines.length > 0 && (
          <div className="p-5 border-t border-[#DCE7EE] bg-[#F7FAFC] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#1E3140]">
                {hasHiddenPriceItems
                  ? isRtl ? 'إجمالي المسعّر' : 'Priced Subtotal'
                  : isRtl ? 'إجمالي المنتجات' : 'Products Total'}
              </span>
              <div className="text-end">
                <span className="text-lg font-extrabold text-[#1D6F8A] tabular-nums">
                  {cur(productsTotal)}
                </span>
                {hasHiddenPriceItems && (
                  <p className="text-[10px] font-bold text-[#8C5B12]">
                    + {isRtl ? PRICE_ON_INQUIRY_AR : PRICE_ON_INQUIRY_EN}
                  </p>
                )}
              </div>
            </div>

            {!effectiveWaNumber && (
              <p className="text-[11px] text-[#7D4B10] bg-[#FDF4E6] rounded-lg p-2.5 leading-relaxed">
                {remoteSync.error
                  ? isRtl
                    ? 'تعذّر تحميل رقم واتساب الصيدلية مؤقتاً. يمكنك نسخ رسالة الطلب أدناه أو تحديث الصفحة.'
                    : 'Could not load the pharmacy WhatsApp number temporarily. You can copy the message below or refresh.'
                  : isRtl
                  ? 'رقم واتساب الصيدلية غير مضاف بعد. أضفه من إعدادات الإدارة، أو انسخ رسالة الطلب أدناه.'
                  : 'Pharmacy WhatsApp number is not set. Add it in Admin Settings or copy the message below.'}
              </p>
            )}

            <div className="flex gap-2">
              {waOrderUrl ? (
                <a
                  href={waOrderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    const savedAcc = loadSavedChatAccount();
                    void createWhatsAppOrderRecord(
                      {
                        idempotencyKey: createOrderIdempotencyKey(),
                        whatsappMessage: waMessage,
                        items: waItems.map((it) => ({productId: it.productId, quantity: it.quantity})),
                      },
                      savedAcc?.accessToken,
                    ).catch(() => {
                      // Non-blocking: customer can still complete via WhatsApp even if offline
                    });
                    notify(
                      isRtl
                        ? 'تم فتح مسودة الطلب في واتساب وحفظ طلب مبدئي بانتظار التأكيد — لا يُعتبر مؤكداً إلا بعد رد الصيدلي.'
                        : 'WhatsApp draft opened — order awaits pharmacist confirmation.',
                      'info',
                    );
                  }}
                  className="btn-press flex-1 min-h-[46px] px-4 rounded-xl bg-[#1E7A46] hover:bg-[#176238] text-white text-sm font-bold transition-colors inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{isRtl ? 'اطلب عبر واتساب' : 'Order via WhatsApp'}</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    notify(
                      isRtl
                        ? 'رقم واتساب الصيدلية غير مهيأ بعد في الإعدادات. يمكنك نسخ رسالة الطلب مؤقتاً.'
                        : 'Pharmacy WhatsApp number is not configured yet. You can copy the order message.',
                      'warning',
                    )
                  }
                  className="btn-press flex-1 min-h-[46px] px-4 rounded-xl bg-[#1E7A46]/70 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{isRtl ? 'اطلب عبر واتساب' : 'Order via WhatsApp'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleCopyWaMessage()}
                className="btn-press min-h-[46px] px-3.5 rounded-xl border border-[#DCE7EE] bg-white hover:bg-[#EDF5F9] text-[#1E3140] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                title={isRtl ? 'نسخ نص الطلب' : 'Copy order message'}
                aria-label={isRtl ? 'نسخ نص الطلب' : 'Copy order message'}
              >
                {waCopied ? <Check className="w-4 h-4 text-[#1E7A46]" /> : <Copy className="w-4 h-4" />}
                <span>{waCopied ? (isRtl ? 'نُسخ' : 'Copied') : isRtl ? 'نسخ' : 'Copy'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setCartOpen(false);
                navigateCustomer('checkout');
              }}
              className="btn-press w-full min-h-[40px] px-3 rounded-xl bg-white hover:bg-[#EDF5F9] border border-[#DCE7EE] text-[#1D6F8A] text-xs font-bold transition-colors"
            >
              {isRtl ? 'مراجعة تفاصيل الطلب قبل الإرسال' : 'Review Order Before Sending'}
            </button>

            <p className="text-[11px] text-[#6C808F] text-center leading-relaxed">
              {isRtl
                ? 'فتح واتساب ينشئ مسودة فقط ولا يؤكد الطلب تلقائياً. يتم الاتفاق على التوصيل والتأكيد عبر واتساب.'
                : 'Opening WhatsApp creates a draft only. Delivery and confirmation happen directly on WhatsApp.'}
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
