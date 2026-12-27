import React, {useState} from 'react';
import {ChevronDown, ChevronUp, Package} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {OrderStatus} from '../../types/pharmacy';
import {formatCurrency, formatDateTime, ORDER_STATUS_META} from '../../utils/format';

const STATUS_FLOW: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'ready', 'delivered'];

export function MyOrdersPage() {
  const {locale, orders, settings, navigateCustomer, navigateAdmin} = usePharmacy();
  const [expandedId, setExpandedId] = useState<string | null>(orders[0]?.id || null);
  const isRtl = locale === 'ar';

  return (
    <div className="fade-enter max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1E3140]">
            {isRtl ? 'طلباتي التجريبية' : 'My Demo Orders'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'جميع الطلبات هنا محلية للتجربة فقط. يمكنك تغيير حالتها من لوحة الإدارة لمشاهدة التحديث فوراً.'
              : 'All orders are stored locally for demo purposes. Update statuses from /admin to see live changes.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigateAdmin('orders')}
          className="self-start sm:self-auto text-xs font-semibold text-[#1D6F8A] hover:underline whitespace-nowrap"
        >
          {isRtl ? 'إدارة الطلبات (/admin)' : 'Manage in /admin'}
        </button>
      </div>

      {orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-12 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#EDF5F9] text-[#1D6F8A] flex items-center justify-center mb-4">
            <Package className="w-7 h-7" strokeWidth={1.5} />
          </div>
          <h2 className="text-lg font-semibold text-[#1E3140]">
            {isRtl ? 'لا توجد طلبات مسجلة حالياً' : 'No demo orders yet'}
          </h2>
          <button
            type="button"
            onClick={() => navigateCustomer('shop')}
            className="mt-5 px-5 py-2.5 rounded-xl bg-[#1D6F8A] text-white text-sm font-semibold"
          >
            {isRtl ? 'ابدأ التسوق' : 'Start Shopping'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const isExpanded = expandedId === order.id;
            const flowIdx = STATUS_FLOW.indexOf(order.status);

            return (
              <div key={order.id} className="bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : order.id)}
                  className="w-full p-5 flex flex-wrap items-center justify-between gap-4 text-start hover:bg-[#F7FAFC] transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-mono font-bold text-[#1D6F8A] tabular-nums">
                        {order.orderNumber}
                      </span>
                      <span className="text-[#C3D5E0]">·</span>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${meta.bgClass} ${meta.textClass}`}>
                        {isRtl ? meta.labelAr : meta.labelEn}
                      </span>
                    </div>
                    <p className="text-xs text-[#6C808F]">
                      {formatDateTime(order.createdAt, locale)} · {order.items.length}{' '}
                      {isRtl ? 'منتجات' : 'items'} · {order.customerName}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="text-base font-bold text-[#1E3140] tabular-nums">
                      {formatCurrency(order.total, locale, settings.currencyAr, settings.currencyEn)}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 text-[#6C808F]" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[#6C808F]" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-5 pb-5 pt-2 border-t border-[#EDF3F7] space-y-5">
                    {/* Status Timeline */}
                    {order.status !== 'cancelled' && (
                      <div className="grid grid-cols-5 gap-1.5 pt-2">
                        {STATUS_FLOW.map((step, idx) => {
                          const completed = idx <= flowIdx;
                          const stepMeta = ORDER_STATUS_META[step];
                          return (
                            <div key={step} className="space-y-1.5 text-center">
                              <div
                                className={`h-1.5 rounded-full transition-colors ${
                                  completed ? 'bg-[#267E66]' : 'bg-[#E3ECF1]'
                                }`}
                              />
                              <span
                                className={`block text-[10px] sm:text-xs leading-tight ${
                                  completed ? 'font-semibold text-[#1E3140]' : 'text-[#879AA8]'
                                }`}
                              >
                                {isRtl ? stepMeta.labelAr : stepMeta.labelEn}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Items */}
                    <div className="divide-y divide-[#EDF3F7] text-sm">
                      {order.items.map((item) => (
                        <div key={item.productId} className="py-2.5 flex justify-between gap-3">
                          <div>
                            <p className="font-medium text-[#1E3140]">
                              {isRtl ? item.nameAr : item.nameEn}
                            </p>
                            <p className="text-xs text-[#6C808F] tabular-nums">
                              {item.brand} · {item.quantity} ×{' '}
                              {formatCurrency(item.price, locale, settings.currencyAr, settings.currencyEn)}
                            </p>
                          </div>
                          <span className="font-semibold text-[#1E3140] tabular-nums shrink-0">
                            {formatCurrency(item.price * item.quantity, locale, settings.currencyAr, settings.currencyEn)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Details footer */}
                    <div className="bg-[#F7FAFC] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#536878]">
                      <div>
                        <span className="text-[#6C808F] block mb-0.5">{isRtl ? 'الاستلام' : 'Method'}</span>
                        <span className="font-semibold text-[#1E3140]">
                          {order.deliveryMethod === 'pickup'
                            ? isRtl
                              ? 'استلام من الصيدلية'
                              : 'Pharmacy Pickup'
                            : order.address}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6C808F] block mb-0.5">{isRtl ? 'الدفع' : 'Payment'}</span>
                        <span className="font-semibold text-[#1E3140]">
                          {order.paymentMethod === 'pickup_payment'
                            ? isRtl
                              ? 'الدفع عند الاستلام بالصيدلية'
                              : 'Pay at Pickup'
                            : isRtl
                            ? 'نقداً عند التوصيل'
                            : 'Cash on Delivery'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6C808F] block mb-0.5">{isRtl ? 'التوصيل / الإجمالي' : 'Delivery / Total'}</span>
                        <span className="font-semibold text-[#1E3140] tabular-nums">
                          {formatCurrency(order.deliveryFee, locale, settings.currencyAr, settings.currencyEn)} ·{' '}
                          {formatCurrency(order.total, locale, settings.currencyAr, settings.currencyEn)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
