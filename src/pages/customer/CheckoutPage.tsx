import React, {useMemo, useState} from 'react';
import {Award, CheckCircle2, MapPin, Package, ShieldCheck, Truck} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {DeliveryMethod, Order, PaymentMethod} from '../../types/pharmacy';
import {formatCurrency} from '../../utils/format';
import {calculateSmartCart} from '../../utils/promotionsEngine';
import {ProductImage} from '../../components/Shared';

export function CheckoutPage() {
  const {
    locale,
    cart,
    products,
    promotions,
    settings,
    loyaltyConfig,
    loyaltySnapshot,
    customerProfile,
    placeOrder,
    navigateCustomer,
  } = usePharmacy();
  const isRtl = locale === 'ar';
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);

  const [customerName, setCustomerName] = useState(
    customerProfile.loggedIn ? customerProfile.name : '',
  );
  const [phone, setPhone] = useState(customerProfile.loggedIn ? customerProfile.phone : '');
  const [address, setAddress] = useState(customerProfile.address || '');
  const [notes, setNotes] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('delivery');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const calc = useMemo(
    () =>
      calculateSmartCart({
        cart,
        products,
        promotions,
        settings,
        deliveryMethod,
        validOrdersCount: loyaltySnapshot.validOrderCount,
        customerTier: loyaltySnapshot.tier,
      }),
    [cart, products, promotions, settings, deliveryMethod, loyaltySnapshot.validOrderCount, loyaltySnapshot.tier],
  );

  const canRedeemLoyalty =
    loyaltyConfig.enabled && loyaltySnapshot.balance >= loyaltyConfig.minRedeemPoints;
  const loyaltyDiscountValue =
    useLoyaltyPoints && canRedeemLoyalty
      ? Math.min(calc.subtotalAfterDiscounts, loyaltySnapshot.maxRedeemableValueLyd)
      : 0;
  const finalTotal = Math.max(
    0,
    Number((calc.subtotalAfterDiscounts - loyaltyDiscountValue + calc.deliveryFee).toFixed(2)),
  );

  const handleMethodChange = (method: DeliveryMethod) => {
    setDeliveryMethod(method);
    setPaymentMethod(method === 'pickup' ? 'pickup_payment' : 'cod');
    setErrors((prev) => ({...prev, address: ''}));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (customerName.trim().length < 2) {
      nextErrors.customerName = isRtl ? 'يرجى إدخال الاسم الكامل.' : 'Please enter your full name.';
    }
    if (phone.replace(/[^\d+]/g, '').length < 7) {
      nextErrors.phone = isRtl ? 'يرجى إدخال رقم هاتف صحيح.' : 'Please enter a valid phone number.';
    }
    if (deliveryMethod === 'delivery' && address.trim().length < 5) {
      nextErrors.address = isRtl ? 'يرجى إدخال عنوان التوصيل بوضوح.' : 'Please enter your address.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const order = placeOrder({
      customerName,
      phone,
      address,
      notes,
      deliveryMethod,
      paymentMethod,
      redeemPoints: useLoyaltyPoints && canRedeemLoyalty ? loyaltySnapshot.balance : 0,
    });
    if (order) {
      setConfirmedOrder(order);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-6 sm:p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E6F4EF] text-[#267E66] flex items-center justify-center mb-4">
            <CheckCircle2 className="w-8 h-8 animate-icon-pop" />
          </div>
          <p className="text-xs font-bold text-[#267E66]">
            {isRtl ? 'طلب تجريبي محلي — تم الحفظ في متصفحك' : 'Local Demo Order Saved'}
          </p>
          <h1 className="text-2xl font-extrabold text-[#1E3140] mt-2">
            {isRtl ? 'تم استلام طلبك التجريبي بنجاح' : 'Order placed successfully'}
          </h1>
          <p className="text-sm text-[#536878] mt-1">
            {isRtl ? 'رقم الطلب:' : 'Order #:'}{' '}
            <span className="font-mono font-bold text-[#1D6F8A] tabular-nums">{confirmedOrder.orderNumber}</span>
          </p>

          {confirmedOrder.loyaltyPointsEarned ? (
            <div className="mt-4 inline-flex items-center gap-2 bg-[#EAF6F2] text-[#1E6652] px-4 py-2 rounded-xl text-xs font-bold">
              <Award className="w-4 h-4" />
              <span>اكتسبت {confirmedOrder.loyaltyPointsEarned} نقطة ولاء تجريبية من هذا الطلب!</span>
            </div>
          ) : null}

          <div className="mt-6 text-start bg-[#F7FAFC] rounded-xl border border-[#DCE7EE] p-5 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-[#6C808F]">العميل:</span>
              <span className="font-semibold text-[#1E3140]">{confirmedOrder.customerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6C808F]">طريقة الاستلام:</span>
              <span className="font-semibold text-[#1E3140]">{confirmedOrder.address}</span>
            </div>
            {(confirmedOrder.discountTotal || 0) > 0 && (
              <div className="flex justify-between text-[#267E66]">
                <span>إجمالي العروض والباقات المطبقة:</span>
                <span className="font-bold tabular-nums">-{cur(confirmedOrder.discountTotal || 0)}</span>
              </div>
            )}
            {(confirmedOrder.loyaltyDiscount || 0) > 0 && (
              <div className="flex justify-between text-[#267E66]">
                <span>خصم استبدال نقاط الولاء:</span>
                <span className="font-bold tabular-nums">-{cur(confirmedOrder.loyaltyDiscount || 0)}</span>
              </div>
            )}
            <div className="pt-3 border-t border-[#DCE7EE] flex justify-between text-base font-extrabold text-[#1D6F8A]">
              <span>الإجمالي النهائي:</span>
              <span className="tabular-nums">{cur(confirmedOrder.total)}</span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigateCustomer('orders')}
              className="btn-press px-5 py-2.5 rounded-xl bg-[#1D6F8A] text-white text-sm font-bold"
            >
              {isRtl ? 'عرض سجل طلباتي' : 'View My Orders'}
            </button>
            <button
              type="button"
              onClick={() => navigateCustomer('account')}
              className="btn-press px-5 py-2.5 rounded-xl bg-[#E6F4EF] text-[#1E6652] text-sm font-bold"
            >
              {isRtl ? 'نقاط الولاء' : 'Loyalty Points'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (calc.lines.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <Package className="w-12 h-12 text-[#1D6F8A] mx-auto mb-3" />
        <h1 className="text-xl font-bold text-[#1E3140]">
          {isRtl ? 'لا توجد منتجات متوفرة في السلة' : 'No available items in cart'}
        </h1>
        <button
          type="button"
          onClick={() => navigateCustomer('shop')}
          className="mt-5 px-5 py-2.5 rounded-xl bg-[#1D6F8A] text-white text-sm font-bold"
        >
          {isRtl ? 'تصفح المنتجات' : 'Browse Catalog'}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E3140]">
          {isRtl ? 'إتمام الطلب (دفع عند الاستلام)' : 'Checkout (COD)'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'لا توجد بوابات دفع إلكتروني. تُطبق العروض والباقات ونقاط الولاء تلقائياً.'
            : 'Promotions, bundles, and loyalty rewards apply automatically.'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start" noValidate>
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-7 space-y-6">
          <div>
            <h2 className="text-base font-bold text-[#1E3140] mb-3">1. طريقة الاستلام</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleMethodChange('delivery')}
                className={`btn-press p-4 rounded-xl border text-start flex items-start gap-3 ${
                  deliveryMethod === 'delivery'
                    ? 'bg-[#EDF5F9] border-[#1D6F8A]'
                    : 'bg-white border-[#DCE7EE]'
                }`}
              >
                <Truck className="w-5 h-5 text-[#1D6F8A] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-[#1E3140]">توصيل إلى العنوان</div>
                  <div className="text-xs text-[#6C808F] tabular-nums">
                    {calc.freeDeliveryUnlocked ? 'مجاني لهذا الطلب' : cur(settings.deliveryFee)}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleMethodChange('pickup')}
                className={`btn-press p-4 rounded-xl border text-start flex items-start gap-3 ${
                  deliveryMethod === 'pickup'
                    ? 'bg-[#EAF6F2] border-[#267E66]'
                    : 'bg-white border-[#DCE7EE]'
                }`}
              >
                <MapPin className="w-5 h-5 text-[#267E66] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-[#1E3140]">استلام من الصيدلية</div>
                  <div className="text-xs text-[#6C808F]">مجاني · الدفع عند الاستلام</div>
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-[#EDF3F7]">
            <h2 className="text-base font-bold text-[#1E3140]">2. بيانات التواصل التجريبية</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#354B5C] mb-1">الاسم الكامل *</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    setErrors((p) => ({...p, customerName: ''}));
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                />
                {errors.customerName && <p className="text-xs text-[#9E424F] mt-1">{errors.customerName}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-[#354B5C] mb-1">رقم الهاتف *</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setErrors((p) => ({...p, phone: ''}));
                  }}
                  placeholder="091 000 0000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm text-end"
                />
                {errors.phone && <p className="text-xs text-[#9E424F] mt-1">{errors.phone}</p>}
              </div>
            </div>

            {deliveryMethod === 'delivery' && (
              <div>
                <label className="block text-sm font-medium text-[#354B5C] mb-1">عنوان التوصيل *</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    setErrors((p) => ({...p, address: ''}));
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                />
                {errors.address && <p className="text-xs text-[#9E424F] mt-1">{errors.address}</p>}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-[#354B5C] mb-1">ملاحظات (اختياري)</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
              />
            </div>
          </div>

          {/* Loyalty Redemption Option */}
          {canRedeemLoyalty && (
            <label className="flex items-start gap-3 p-4 rounded-xl bg-[#EAF6F2] border border-[#CBE5DB] cursor-pointer">
              <input
                type="checkbox"
                checked={useLoyaltyPoints}
                onChange={(e) => setUseLoyaltyPoints(e.target.checked)}
                className="w-4 h-4 mt-1 accent-[#267E66]"
              />
              <div className="text-sm">
                <span className="font-bold text-[#1E3140]">
                  استبدال رصيد نقاط الولاء ({loyaltySnapshot.balance} نقطة)
                </span>
                <p className="text-xs text-[#1E6652] mt-0.5 tabular-nums">
                  يمنحك خصماً فورياً بقيمة {cur(loyaltySnapshot.maxRedeemableValueLyd)} على هذا الطلب التجريبي.
                </p>
              </div>
            </label>
          )}

          <button
            type="submit"
            className="btn-press w-full py-3.5 px-5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-bold"
          >
            {isRtl ? `تأكيد الطلب التجريبي (${cur(finalTotal)})` : `Confirm Demo Order (${cur(finalTotal)})`}
          </button>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-[#1E3140]">ملخص الطلب والعروض المطبقة</h2>
          <div className="divide-y divide-[#EDF3F7] max-h-72 overflow-y-auto">
            {calc.lines.map((l) => (
              <div key={l.product.id} className="py-3 flex items-center gap-3">
                <div className="w-14 h-14 rounded-lg bg-[#EDF5F9] overflow-hidden shrink-0">
                  <ProductImage src={l.product.image} alt={l.product.nameAr} className="w-full h-full" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#1E3140] truncate">{l.product.nameAr}</p>
                  <p className="text-xs text-[#6C808F] tabular-nums">
                    {l.quantity} × {cur(l.unitPrice)}
                  </p>
                </div>
                <span className="text-sm font-bold text-[#1E3140] tabular-nums">{cur(l.lineFinalTotal)}</span>
              </div>
            ))}
          </div>

          {calc.appliedPromotions.length > 0 && (
            <div className="bg-[#EAF6F2] rounded-xl p-3 space-y-1 text-xs text-[#1E6652]">
              <p className="font-bold">العروض المطبقة تلقائياً:</p>
              {calc.appliedPromotions.map((pr, idx) => (
                <div key={`${pr.id}-${idx}`} className="flex justify-between gap-2">
                  <span className="truncate">{pr.nameAr}</span>
                  <span className="font-bold tabular-nums shrink-0">-{cur(pr.savings)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[#DCE7EE] space-y-2 text-sm">
            <div className="flex justify-between text-[#536878]">
              <span>المجموع قبل الخصم</span>
              <span className="tabular-nums">{cur(calc.originalSubtotal)}</span>
            </div>
            {calc.totalDiscount > 0 && (
              <div className="flex justify-between text-[#267E66] font-semibold">
                <span>إجمالي الخصومات</span>
                <span className="tabular-nums">-{cur(calc.totalDiscount)}</span>
              </div>
            )}
            {loyaltyDiscountValue > 0 && (
              <div className="flex justify-between text-[#267E66] font-semibold">
                <span>خصم نقاط الولاء</span>
                <span className="tabular-nums">-{cur(loyaltyDiscountValue)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#536878]">
              <span>التوصيل</span>
              <span className="tabular-nums font-semibold">
                {calc.deliveryFee === 0 ? 'مجاني' : cur(calc.deliveryFee)}
              </span>
            </div>
            <div className="pt-2 border-t border-[#EDF3F7] flex justify-between text-base font-extrabold text-[#1D6F8A]">
              <span>الإجمالي المستحق</span>
              <span className="tabular-nums">{cur(finalTotal)}</span>
            </div>
          </div>

          <div className="flex items-start gap-2 pt-2 text-xs text-[#6C808F]">
            <ShieldCheck className="w-4 h-4 text-[#267E66] shrink-0 mt-0.5" />
            <span>طلب تجريبي محلي بدون بوابة دفع إلكتروني.</span>
          </div>
        </aside>
      </form>
    </div>
  );
}
