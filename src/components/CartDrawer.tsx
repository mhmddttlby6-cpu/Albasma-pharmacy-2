import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {DeliveryMethod} from '../types/pharmacy';
import {formatCurrency} from '../utils/format';
import {calculateSmartCart, resolveProductPrice} from '../utils/promotionsEngine';
import {
  buildOfficialWhatsAppUrl,
  buildWhatsAppOrderMessage,
  getEffectiveWhatsAppNumber,
  validateCustomerPhone,
} from '../utils/whatsapp';
import {ProductImage} from './Shared';

export function CartDrawer() {
  const {
    locale,
    cart,
    cartOpen,
    setCartOpen,
    products,
    promotions,
    settings,
    remoteSync,
    smartCart,
    loyaltySnapshot,
    customerProfile,
    addToCart,
    addBundleToCart,
    updateCartQty,
    removeFromCart,
    navigateCustomer,
    notify,
  } = usePharmacy();

  const [waOpen, setWaOpen] = useState(false);
  const [waName, setWaName] = useState('');
  const [waPhone, setWaPhone] = useState('');
  const [waMethod, setWaMethod] = useState<DeliveryMethod>('delivery');
  const [waAddress, setWaAddress] = useState('');
  const [waNotes, setWaNotes] = useState('');
  const [waCopied, setWaCopied] = useState(false);
  const [waTouched, setWaTouched] = useState(false);

  const isRtl = locale === 'ar';
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);

  const waCalc = useMemo(
    () =>
      calculateSmartCart({
        cart,
        products,
        promotions,
        settings,
        deliveryMethod: waMethod,
        validOrdersCount: loyaltySnapshot.validOrderCount,
        customerTier: loyaltySnapshot.tier,
      }),
    [cart, products, promotions, settings, waMethod, loyaltySnapshot.validOrderCount, loyaltySnapshot.tier],
  );

  const effectiveWaNumber = getEffectiveWhatsAppNumber(settings.whatsapp);
  const waErrors = useMemo(() => {
    const errs: {name?: string; phone?: string; address?: string} = {};
    if (waName.trim().length < 2) {
      errs.name = isRtl ? 'أدخل الاسم الكامل (حرفين على الأقل).' : 'Enter your full name.';
    }
    if (!validateCustomerPhone(waPhone)) {
      errs.phone = isRtl ? 'أدخل رقم هاتف صحيح.' : 'Enter a valid phone number.';
    }
    if (waMethod === 'delivery' && waAddress.trim().length < 5) {
      errs.address = isRtl ? 'أدخل عنوان التوصيل بوضوح.' : 'Enter delivery address.';
    }
    return errs;
  }, [waName, waPhone, waMethod, waAddress, isRtl]);

  const waFormValid =
    waCalc.lines.length > 0 && !waErrors.name && !waErrors.phone && !waErrors.address;

  const waMessage = useMemo(() => {
    if (waCalc.lines.length === 0) return '';
    return buildWhatsAppOrderMessage({
      pharmacyName: isRtl ? settings.nameAr : settings.nameEn,
      items: waCalc.lines.map((l) => ({
        name: isRtl ? l.product.nameAr : l.product.nameEn,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineTotal: l.lineFinalTotal,
        promoLabel: l.appliedPromoName,
      })),
      originalSubtotal: waCalc.originalSubtotal,
      totalDiscount: waCalc.totalDiscount,
      deliveryFee: waCalc.deliveryFee,
      total: waCalc.totalBeforeLoyaltyPoints,
      deliveryMethod: waMethod,
      customerName: waName.trim() || (isRtl ? 'غير محدد' : 'Not provided'),
      customerPhone: waPhone.trim() || (isRtl ? 'غير محدد' : 'Not provided'),
      address: waAddress.trim(),
      notes: waNotes.trim(),
      currencyAr: settings.currencyAr,
      currencyEn: settings.currencyEn,
      locale,
    });
  }, [waCalc, isRtl, settings.nameAr, settings.nameEn, settings.currencyAr, settings.currencyEn, waMethod, waName, waPhone, waAddress, waNotes, locale]);

  const waOrderUrl =
    waFormValid && effectiveWaNumber
      ? buildOfficialWhatsAppUrl(effectiveWaNumber, waMessage)
      : '';

  const openWhatsAppPanel = () => {
    if (!waOpen) {
      if (!waName && customerProfile.loggedIn && customerProfile.name) {
        setWaName(customerProfile.name);
      }
      if (!waPhone && customerProfile.loggedIn && customerProfile.phone) {
        setWaPhone(customerProfile.phone);
      }
      if (!waAddress && customerProfile.address) {
        setWaAddress(customerProfile.address);
      }
    }
    setWaOpen((prev) => !prev);
  };

  const handleCopyWaMessage = async () => {
    setWaTouched(true);
    if (!waFormValid || !waMessage) return;
    try {
      await navigator.clipboard.writeText(waMessage);
      setWaCopied(true);
      notify(isRtl ? 'تم نسخ نص الطلب. يمكنك لصقه وإرساله في واتساب.' : 'Order message copied.', 'success');
      window.setTimeout(() => setWaCopied(false), 2500);
    } catch {
      notify(isRtl ? 'تعذّر النسخ التلقائي. يمكنك تحديد النص ونسخه.' : 'Could not copy automatically.', 'warning');
    }
  };

  if (!cartOpen) return null;

  const freeDeliveryMsg = smartCart.freeDeliveryUnlocked
    ? settings.freeDeliveryUnlockedMsgAr || 'ممتاز! حصلت على التوصيل المجاني 🎉'
    : (settings.freeDeliveryBeforeMsgAr || 'أضف منتجات بقيمة {amount} للحصول على توصيل مجاني!').replace(
        '{amount}',
        cur(smartCart.remainingForFreeDelivery),
      );

  const minOrderMsg = smartCart.minOrderUnlocked
    ? (settings.minOrderUnlockedMsgAr || 'تهانينا! تم تفعيل خصم {percent}% على الطلب.').replace(
        '{percent}',
        String(smartCart.minOrderDiscountPercent),
      )
    : (settings.minOrderBeforeMsgAr || 'أضف {amount} لتحصل على خصم {percent}% على طلبك.')
        .replace('{amount}', cur(smartCart.remainingForMinOrderDiscount))
        .replace('{percent}', String(smartCart.minOrderDiscountPercent));

  // Unfinished bundle recommendations inside cart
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
              {isRtl ? 'سلة التسوق الذكية' : 'Smart Cart'}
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
          {/* Smart incentive progress bars */}
          {smartCart.lines.length > 0 && (
            <div className="space-y-2.5">
              {/* Free delivery progress */}
              <div
                className={`rounded-xl p-3 border text-xs transition-colors ${
                  smartCart.freeDeliveryUnlocked
                    ? 'bg-[#EAF6F2] border-[#B4DFCF] text-[#175242]'
                    : 'bg-[#EDF5F9] border-[#D3E5EF] text-[#1E4B61]'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold mb-1.5">
                  {smartCart.freeDeliveryUnlocked ? (
                    <CheckCircle2 className="w-4 h-4 text-[#267E66] shrink-0 animate-icon-pop" />
                  ) : (
                    <Truck className="w-4 h-4 text-[#1D6F8A] shrink-0" />
                  )}
                  <span>{freeDeliveryMsg}</span>
                </div>
                <div className="h-2 rounded-full bg-white/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      smartCart.freeDeliveryUnlocked ? 'bg-[#267E66]' : 'bg-[#1D6F8A] animate-progress-shimmer'
                    }`}
                    style={{width: `${smartCart.freeDeliveryProgress}%`}}
                  />
                </div>
              </div>

              {/* Minimum-order discount progress */}
              {smartCart.minOrderDiscountThreshold > 0 && smartCart.minOrderDiscountPercent > 0 && (
                <div
                  className={`rounded-xl p-3 border text-xs transition-colors ${
                    smartCart.minOrderUnlocked
                      ? 'bg-[#EAF6F2] border-[#B4DFCF] text-[#175242]'
                      : 'bg-[#F7FAFC] border-[#DCE7EE] text-[#405868]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold mb-1.5">
                    <Tag className={`w-3.5 h-3.5 shrink-0 ${smartCart.minOrderUnlocked ? 'text-[#267E66]' : 'text-[#1D6F8A]'}`} />
                    <span>{minOrderMsg}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#DCE7EE] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        smartCart.minOrderUnlocked ? 'bg-[#267E66]' : 'bg-[#3C91AE]'
                      }`}
                      style={{width: `${smartCart.minOrderProgress}%`}}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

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
                  ? 'تصفح أقسام صيدلية البسمة واستفد من الباقات وعروض التوفير.'
                  : 'Browse categories and enjoy active promotions and bundles.'}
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
                          <span className="block text-sm font-bold text-[#1E3140] tabular-nums">
                            {cur(line.lineFinalTotal)}
                          </span>
                          {line.lineSavings > 0 && (
                            <span className="block text-[11px] text-[#6C808F] line-through tabular-nums">
                              {cur(line.lineOriginalTotal)}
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

          {/* Smart recommended items to reach free delivery / discount */}
          {smartCart.lines.length > 0 &&
            (!smartCart.freeDeliveryUnlocked || !smartCart.minOrderUnlocked) &&
            smartCart.recommendedToUnlock.length > 0 && (
              <div className="pt-3 border-t border-[#EDF3F7] space-y-2.5">
                <h3 className="text-xs font-bold text-[#1E3140]">
                  {isRtl ? 'أضف منتجاً للوصول للمزايا بشكل أسرع' : 'Complete your cart to unlock savings'}
                </h3>
                <div className="space-y-2">
                  {smartCart.recommendedToUnlock.slice(0, 2).map((prod) => {
                    const price = resolveProductPrice(prod, promotions).finalPrice;
                    return (
                      <div
                        key={prod.id}
                        className="flex items-center gap-2.5 p-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC]"
                      >
                        <div className="w-11 h-11 rounded-lg bg-white overflow-hidden shrink-0">
                          <ProductImage src={prod.image} alt={prod.nameAr} className="w-full h-full" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-[#1E3140] truncate">{prod.nameAr}</p>
                          <p className="text-xs font-bold text-[#1D6F8A] tabular-nums">{cur(price)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => addToCart(prod.id, 1, e.currentTarget)}
                          className="btn-press px-2.5 py-1.5 rounded-lg bg-white border border-[#C3D5E0] text-[#1D6F8A] text-xs font-semibold shrink-0"
                        >
                          + {isRtl ? 'أضف' : 'Add'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
        </div>

        {/* Footer totals & applied savings */}
        {smartCart.lines.length > 0 && (
          <div className="p-5 border-t border-[#DCE7EE] bg-[#F7FAFC] space-y-2.5">
            {smartCart.totalDiscount > 0 && (
              <div className="p-2.5 rounded-xl bg-[#EAF6F2] text-[#1E6652] text-xs flex items-center justify-between font-semibold">
                <span>{isRtl ? 'إجمالي التوفير المطبق:' : 'Total Savings:'}</span>
                <span className="tabular-nums">-{cur(smartCart.totalDiscount)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-xs text-[#536878]">
              <span>{isRtl ? 'المجموع الفرعي قبل الخصومات' : 'Original Subtotal'}</span>
              <span className="tabular-nums">{cur(smartCart.originalSubtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#6C808F]">
              <span>{isRtl ? 'التوصيل داخل المدينة' : 'City Delivery'}</span>
              <span className="tabular-nums font-semibold text-[#267E66]">
                {smartCart.deliveryFee === 0 ? (isRtl ? 'مجاني' : 'Free') : cur(smartCart.deliveryFee)}
              </span>
            </div>
            <div className="pt-2 border-t border-[#DCE7EE] flex items-center justify-between">
              <span className="text-sm font-bold text-[#1E3140]">
                {isRtl ? 'الإجمالي المستحق' : 'Estimated Total'}
              </span>
              <span className="text-lg font-extrabold text-[#1D6F8A] tabular-nums">
                {cur(smartCart.totalBeforeLoyaltyPoints)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCartOpen(false);
                navigateCustomer('checkout');
              }}
              className="btn-press w-full py-3 px-4 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-bold transition-colors"
            >
              {isRtl ? 'متابعة إتمام الطلب (دفع عند الاستلام)' : 'Proceed to Checkout (COD)'}
            </button>

            <button
              type="button"
              onClick={openWhatsAppPanel}
              aria-expanded={waOpen}
              className="btn-press w-full py-2.5 px-4 rounded-xl border border-[#1E7A46] bg-[#EDF7F1] hover:bg-[#DCF0E4] text-[#145A32] text-sm font-bold transition-colors inline-flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{isRtl ? 'اطلب عبر واتساب' : 'Order via WhatsApp'}</span>
            </button>

            {waOpen && (
              <div className="mt-2 p-3.5 rounded-xl bg-white border border-[#DCE7EE] space-y-2.5 max-h-72 overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#1E3140]">
                    {isRtl ? 'بيانات الطلب عبر واتساب' : 'WhatsApp Order Details'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setWaOpen(false)}
                    className="text-xs text-[#6C808F] hover:text-[#1E3140]"
                  >
                    {isRtl ? 'إخفاء' : 'Hide'}
                  </button>
                </div>

                {!effectiveWaNumber && (
                  <p className="text-[11px] text-[#7D4B10] bg-[#FDF4E6] rounded-lg p-2">
                    {remoteSync.error
                      ? isRtl
                        ? 'تعذّر تحميل رقم واتساب الصيدلية مؤقتاً. يمكنك نسخ رسالة الطلب أدناه أو تحديث الصفحة.'
                        : 'Could not load the pharmacy WhatsApp number temporarily. You can copy the message below or refresh.'
                      : isRtl
                      ? 'رقم واتساب الصيدلية غير مضاف حالياً. يمكنك تجهيز الرسالة ونسخها، أو إضافة الرقم من إعدادات الإدارة.'
                      : 'Pharmacy WhatsApp number is not set. You can copy the order message or configure the number in Admin Settings.'}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWaMethod('delivery')}
                    className={`py-1.5 px-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1 ${
                      waMethod === 'delivery'
                        ? 'bg-[#EDF5F9] border-[#1D6F8A] text-[#1D6F8A]'
                        : 'bg-[#F7FAFC] border-[#DCE7EE] text-[#536878]'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'توصيل' : 'Delivery'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWaMethod('pickup')}
                    className={`py-1.5 px-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1 ${
                      waMethod === 'pickup'
                        ? 'bg-[#EAF6F2] border-[#267E66] text-[#1E6652]'
                        : 'bg-[#F7FAFC] border-[#DCE7EE] text-[#536878]'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'استلام' : 'Pickup'}</span>
                  </button>
                </div>

                <div>
                  <input
                    type="text"
                    value={waName}
                    onChange={(e) => setWaName(e.target.value)}
                    placeholder={isRtl ? 'الاسم الكامل *' : 'Full name *'}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
                  />
                  {waTouched && waErrors.name && (
                    <p className="text-[11px] text-[#9E424F] mt-0.5">{waErrors.name}</p>
                  )}
                </div>

                <div>
                  <input
                    type="tel"
                    dir="ltr"
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder={isRtl ? 'رقم الهاتف *' : 'Phone number *'}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-xs text-end"
                  />
                  {waTouched && waErrors.phone && (
                    <p className="text-[11px] text-[#9E424F] mt-0.5">{waErrors.phone}</p>
                  )}
                </div>

                {waMethod === 'delivery' && (
                  <div>
                    <input
                      type="text"
                      value={waAddress}
                      onChange={(e) => setWaAddress(e.target.value)}
                      placeholder={isRtl ? 'عنوان التوصيل *' : 'Delivery address *'}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
                    />
                    {waTouched && waErrors.address && (
                      <p className="text-[11px] text-[#9E424F] mt-0.5">{waErrors.address}</p>
                    )}
                  </div>
                )}

                <textarea
                  rows={2}
                  value={waNotes}
                  onChange={(e) => setWaNotes(e.target.value)}
                  placeholder={isRtl ? 'ملاحظات إضافية (اختياري)' : 'Notes (optional)'}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
                />

                <p className="text-[11px] text-[#536878] bg-[#F7FAFC] rounded-lg p-2">
                  {isRtl
                    ? 'لن يُعتمد أو يُؤكَّد الطلب تلقائياً. يبقى الطلب بانتظار تأكيد الصيدلية بعد إرسال الرسالة عبر واتساب.'
                    : 'Your order is not confirmed yet. It stays pending pharmacy confirmation after sending the WhatsApp message.'}
                </p>

                <div className="flex gap-2">
                  {waOrderUrl ? (
                    <a
                      href={waOrderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        notify(
                          isRtl
                            ? 'تم فتح واتساب برسالة الطلب — الطلب بانتظار تأكيد الصيدلية بعد الإرسال.'
                            : 'WhatsApp opened — order awaits confirmation after sending.',
                          'info',
                        )
                      }
                      className="btn-press flex-1 py-2.5 px-3 rounded-lg bg-[#1E7A46] hover:bg-[#176238] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>{isRtl ? 'إرسال الطلب عبر واتساب' : 'Send via WhatsApp'}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setWaTouched(true);
                        if (!effectiveWaNumber && waFormValid) {
                          notify(
                            isRtl
                              ? 'أضف رقم واتساب الصيدلية من إعدادات الإدارة أو انسخ الرسالة.'
                              : 'Configure WhatsApp number in Admin Settings or copy the message.',
                            'warning',
                          );
                        }
                      }}
                      className="btn-press flex-1 py-2.5 px-3 rounded-lg bg-[#1E7A46]/70 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>{isRtl ? 'إرسال عبر واتساب' : 'Send via WhatsApp'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyWaMessage()}
                    className="btn-press px-3 py-2.5 rounded-lg border border-[#DCE7EE] bg-white hover:bg-[#F7FAFC] text-[#1E3140] text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                    title={isRtl ? 'نسخ نص الطلب' : 'Copy order message'}
                    aria-label={isRtl ? 'نسخ نص الطلب' : 'Copy order message'}
                  >
                    {waCopied ? <Check className="w-4 h-4 text-[#1E7A46]" /> : <Copy className="w-4 h-4" />}
                    <span>{waCopied ? (isRtl ? 'نُسخ' : 'Copied') : isRtl ? 'نسخ' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
