import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {CheckCircle2, Eye, Gift, MessageCircle, RefreshCw, Search, X, XCircle} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  decideAdminGiftPoints,
  listAdminOrdersEnriched,
  updateAdminOrderStatus,
} from '../../services/adminApi';
import {GiftPointApprovalStatus, Order, OrderStatus} from '../../types/pharmacy';
import {formatCurrency, formatDateTime, ORDER_STATUS_META} from '../../utils/format';
import {PRICE_ON_INQUIRY_AR} from '../../utils/productMeta';

const ALL_STATUSES: OrderStatus[] = [
  'new',
  'awaiting_confirmation',
  'pending',
  'preparing',
  'confirmed',
  'ready',
  'delivered',
  'cancelled',
];

export function AdminOrders() {
  const {
    locale,
    orders: localOrders,
    requests,
    settings,
    adminAuth,
    updateOrderStatus,
    updateRequestStatus,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [tab, setTab] = useState<'orders' | 'requests'>('orders');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [serverOrders, setServerOrders] = useState<Order[] | null>(null);
  const [loadingServer, setLoadingServer] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [gpBusyKey, setGpBusyKey] = useState<string | null>(null);

  const loadServerOrders = useCallback(async () => {
    if (adminAuth.status !== 'authenticated') return;
    setLoadingServer(true);
    try {
      const res = await listAdminOrdersEnriched();
      if (res.ok && Array.isArray(res.data)) {
        setServerOrders(res.data);
      }
    } catch {
      // Keep local fallback quietly if backend unreachable
    } finally {
      setLoadingServer(false);
    }
  }, [adminAuth.status]);

  useEffect(() => {
    void loadServerOrders();
  }, [loadServerOrders]);

  const orders = useMemo(() => {
    if (!serverOrders) return localOrders;
    const serverIds = new Set(serverOrders.map((o) => o.id));
    const merged = [...serverOrders, ...localOrders.filter((o) => !serverIds.has(o.id))];
    merged.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return merged;
  }, [serverOrders, localOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (q) {
        return `${o.orderNumber} ${o.customerName} ${o.phone} ${o.address} ${o.customerId || ''}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  const activeSelectedOrder = selectedOrder
    ? orders.find((o) => o.id === selectedOrder.id) || selectedOrder
    : null;

  const handleStatusChange = async (order: Order, nextStatus: OrderStatus) => {
    const isServerOrder = Boolean(serverOrders?.some((o) => o.id === order.id));
    if (isServerOrder && adminAuth.status === 'authenticated') {
      setBusyOrderId(order.id);
      try {
        const res = await updateAdminOrderStatus(order.id, nextStatus);
        if (res.ok) {
          setServerOrders((prev) =>
            prev ? prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus } : o)) : prev,
          );
          notify(`تم تحديث حالة الطلب إلى «${ORDER_STATUS_META[nextStatus].labelAr}».`, 'success');
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'تعذّر تحديث حالة الطلب.', 'warning');
      } finally {
        setBusyOrderId(null);
      }
    }
    updateOrderStatus(order.id, nextStatus);
  };

  const handleGiftPointDecision = async (
    order: Order,
    productId: string,
    approvalStatus: GiftPointApprovalStatus,
  ) => {
    if (order.status !== 'delivered') {
      notify('لا يمكن احتساب نقاط الهدايا إلا بعد وصول حالة الطلب إلى «تم التسليم».', 'warning');
      return;
    }
    const key = `${order.id}:${productId}`;
    setGpBusyKey(key);
    try {
      const res = await decideAdminGiftPoints({
        orderId: order.id,
        sourceType: 'product',
        sourceId: productId,
        approvalStatus,
        notes:
          approvalStatus === 'approved'
            ? 'موافقة العميل على نقاط الهدايا بعد التسليم'
            : 'رفض العميل لنقاط الهدايا',
      });
      if (res.ok && res.data?.record) {
        const rec = res.data.record;
        setServerOrders((prev) =>
          prev
            ? prev.map((o) =>
                o.id === order.id
                  ? {
                      ...o,
                      giftPointsRecords: [
                        ...(o.giftPointsRecords || []).filter((r) => r.entryId !== rec.entryId),
                        rec,
                      ],
                    }
                  : o,
              )
            : prev,
        );
        notify(
          approvalStatus === 'approved'
            ? `تم اعتماد نقاط الهدايا (+${rec.points}).`
            : 'تم تسجيل رفض العميل لنقاط الهدايا.',
          'success',
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تسجيل قرار نقاط الهدايا.', 'warning');
    } finally {
      setGpBusyKey(null);
    }
  };

  return (
    <div className="fade-enter space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3140]">
            {isRtl ? 'إدارة الطلبات وطلبات واتساب' : 'Orders & Product Requests'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'إدارة الطلبات وحالاتها ونقاط الهدايا (تُمنح فقط بعد التسليم وموافقة العميل).'
              : 'Manage order statuses, WhatsApp orders, and gift points after delivery.'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          {adminAuth.status === 'authenticated' && (
            <button
              type="button"
              onClick={() => void loadServerOrders()}
              disabled={loadingServer}
              className="min-h-[38px] px-3 rounded-xl border border-[#DCE7EE] bg-white text-xs font-bold text-[#354B5C] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingServer ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          )}
          <div className="flex items-center gap-1 p-1 bg-[#EDF5F9] rounded-xl">
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap tabular-nums ${
                tab === 'orders' ? 'bg-white text-[#1D6F8A] shadow-sm font-semibold' : 'text-[#536878]'
              }`}
            >
              {isRtl ? `الطلبات (${orders.length})` : `Orders (${orders.length})`}
            </button>
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap tabular-nums ${
                tab === 'requests' ? 'bg-white text-[#1D6F8A] shadow-sm font-semibold' : 'text-[#536878]'
              }`}
            >
              {isRtl ? `طلبات التوفير (${requests.length})` : `Requests (${requests.length})`}
            </button>
          </div>
        </div>
      </div>

      {tab === 'orders' ? (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 flex items-center bg-white border border-[#DCE7EE] rounded-xl px-3">
              <Search className="w-4 h-4 text-[#6C808F] shrink-0" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isRtl ? 'ابحث برقم الطلب، اسم العميل، الهاتف، أو معرف الحساب...' : 'Search order #, customer, phone...'}
                className="w-full py-2.5 px-2.5 text-sm bg-transparent focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[#DCE7EE] text-sm font-medium text-[#1E3140] focus:border-[#1D6F8A] focus:outline-none"
            >
              <option value="all">{isRtl ? 'جميع الحالات' : 'All Statuses'}</option>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {isRtl ? ORDER_STATUS_META[s].labelAr : ORDER_STATUS_META[s].labelEn}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#F7FAFC] text-xs text-[#536878] border-b border-[#DCE7EE]">
                    <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'رقم الطلب' : 'Order #'}</th>
                    <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'العميل' : 'Customer'}</th>
                    <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'المصدر' : 'Source'}</th>
                    <th className="text-end px-4 py-3 font-semibold">{isRtl ? 'الإجمالي' : 'Total'}</th>
                    <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'تحديث الحالة' : 'Status'}</th>
                    <th className="text-end px-4 py-3 font-semibold">{isRtl ? 'التفاصيل' : 'View'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF3F7]">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#6C808F]">
                        {isRtl ? 'لا توجد طلبات مطابقة.' : 'No orders found.'}
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const meta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.pending;
                      return (
                        <tr key={order.id} className="hover:bg-[#F7FAFC]">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-mono font-bold text-[#1D6F8A] tabular-nums">{order.orderNumber}</div>
                            <div className="text-[11px] text-[#879AA8]">{formatDateTime(order.createdAt, locale)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-[#1E3140]">{order.customerName}</div>
                            {order.phone && (
                              <div dir="ltr" className="text-xs text-[#6C808F] text-end sm:text-start tabular-nums">
                                {order.phone}
                              </div>
                            )}
                            {order.customerId && (
                              <span dir="ltr" className="inline-block text-[10px] font-mono bg-[#EDF5F9] text-[#1D6F8A] px-1.5 py-0.5 rounded mt-0.5">
                                {order.customerId}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs whitespace-nowrap">
                            {order.source === 'whatsapp' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E6F8EE] text-[#166534] font-bold">
                                <MessageCircle className="w-3 h-3" />
                                <span>واتساب</span>
                              </span>
                            ) : (
                              <span className="text-[#536878]">
                                {order.deliveryMethod === 'pickup' ? 'استلام' : 'المتجر'}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-end whitespace-nowrap">
                            <div className="font-semibold text-[#1E3140] tabular-nums">
                              {formatCurrency(order.total, locale, settings.currencyAr, settings.currencyEn)}
                            </div>
                            {order.hasHiddenPriceItems && (
                              <div className="text-[10px] text-[#8C5B12] font-semibold">
                                + {PRICE_ON_INQUIRY_AR}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <select
                              disabled={busyOrderId === order.id}
                              value={order.status}
                              onChange={(e) => void handleStatusChange(order, e.target.value as OrderStatus)}
                              className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-transparent focus:border-[#1D6F8A] focus:outline-none ${meta.bgClass} ${meta.textClass}`}
                            >
                              {ALL_STATUSES.map((s) => (
                                <option key={s} value={s} className="bg-white text-[#1E3140]">
                                  {isRtl ? ORDER_STATUS_META[s].labelAr : ORDER_STATUS_META[s].labelEn}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 text-end whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(order)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#1D6F8A] hover:bg-[#E5F1F6]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{isRtl ? 'عرض' : 'Details'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F7FAFC] text-xs text-[#536878] border-b border-[#DCE7EE]">
                  <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'المنتج المطلوب' : 'Product'}</th>
                  <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'العميل / الهاتف' : 'Customer'}</th>
                  <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'التاريخ' : 'Date'}</th>
                  <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'الحالة' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF3F7]">
                {requests.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-sm text-[#6C808F]">
                      {isRtl ? 'لا توجد طلبات توفير حالياً.' : 'No product requests yet.'}
                    </td>
                  </tr>
                ) : (
                  requests.map((req) => (
                    <tr key={req.id} className="hover:bg-[#F7FAFC]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1E3140]">{req.productName}</p>
                        <p className="text-xs text-[#6C808F]">
                          {[req.brand, req.strengthOrSize].filter(Boolean).join(' · ')}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-[#1E3140]">{req.customerName}</div>
                        <div dir="ltr" className="text-[#6C808F] tabular-nums">
                          {req.phone}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#6C808F] whitespace-nowrap">
                        {formatDateTime(req.createdAt, locale)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <select
                          value={req.status}
                          onChange={(e) =>
                            updateRequestStatus(req.id, e.target.value as 'new' | 'reviewed' | 'fulfilled')
                          }
                          className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-[#EDF5F9] text-[#1D6F8A] border border-transparent focus:border-[#1D6F8A] focus:outline-none"
                        >
                          <option value="new">{isRtl ? 'جديد' : 'New'}</option>
                          <option value="reviewed">{isRtl ? 'قيد المراجعة' : 'Reviewed'}</option>
                          <option value="fulfilled">{isRtl ? 'تم التوفير' : 'Fulfilled'}</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Order Detail Modal */}
      {activeSelectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4" role="dialog" aria-modal="true">
          <div className="fade-enter bg-white rounded-2xl border border-[#DCE7EE] max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE7EE]">
              <div>
                <h3 className="text-lg font-bold text-[#1E3140] font-mono tabular-nums">
                  {activeSelectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-[#6C808F]">{formatDateTime(activeSelectedOrder.createdAt, locale)}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded-lg hover:bg-[#EDF5F9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-sm space-y-1.5 text-[#536878]">
              <p>
                <strong className="text-[#1E3140]">العميل:</strong> {activeSelectedOrder.customerName}
              </p>
              {activeSelectedOrder.phone && (
                <p>
                  <strong className="text-[#1E3140]">الهاتف:</strong>{' '}
                  <span dir="ltr" className="tabular-nums">{activeSelectedOrder.phone}</span>
                </p>
              )}
              <p>
                <strong className="text-[#1E3140]">العنوان / الاستلام:</strong> {activeSelectedOrder.address}
              </p>
              {activeSelectedOrder.notes && (
                <p>
                  <strong className="text-[#1E3140]">ملاحظات:</strong> {activeSelectedOrder.notes}
                </p>
              )}
            </div>

            {activeSelectedOrder.whatsappMessage && (
              <div className="p-3 rounded-xl bg-[#E6F8EE] border border-[#BFE8CF] space-y-1">
                <p className="text-xs font-bold text-[#166534] inline-flex items-center gap-1">
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>رسالة واتساب المحفوظة</span>
                </p>
                <p className="text-xs text-[#1E3140] whitespace-pre-wrap leading-relaxed">
                  {activeSelectedOrder.whatsappMessage}
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-[#EDF3F7] divide-y divide-[#EDF3F7] text-sm">
              {activeSelectedOrder.items.map((item) => {
                const decided = activeSelectedOrder.giftPointsRecords?.find(
                  (r) => r.sourceType === 'product' && r.sourceId === item.productId,
                );
                const gpBusy = gpBusyKey === `${activeSelectedOrder.id}:${item.productId}`;
                return (
                  <div key={item.productId} className="py-2.5 space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span>
                        {item.nameAr} × <strong className="tabular-nums">{item.quantity}</strong>
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(item.price * item.quantity, locale, settings.currencyAr, settings.currencyEn)}
                      </span>
                    </div>

                    {activeSelectedOrder.status === 'delivered' &&
                      activeSelectedOrder.customerId &&
                      adminAuth.status === 'authenticated' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {decided ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                                decided.approvalStatus === 'approved'
                                  ? 'bg-[#E6F4EF] text-[#1E6652]'
                                  : 'bg-[#FBEFF1] text-[#9E424F]'
                              }`}
                            >
                              <Gift className="w-3 h-3" />
                              {decided.approvalStatus === 'approved'
                                ? `تم اعتماد نقاط الهدايا (+${decided.points})`
                                : 'رفض العميل نقاط الهدايا'}
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={gpBusy}
                                onClick={() =>
                                  void handleGiftPointDecision(activeSelectedOrder, item.productId, 'approved')
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E6F4EF] hover:bg-[#D1EBDF] text-[#1E6652] text-[11px] font-bold disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>موافقة نقاط الهدايا</span>
                              </button>
                              <button
                                type="button"
                                disabled={gpBusy}
                                onClick={() =>
                                  void handleGiftPointDecision(activeSelectedOrder, item.productId, 'refused')
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FBEFF1] hover:bg-[#F3D8DD] text-[#9E424F] text-[11px] font-bold disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>رفض العميل</span>
                              </button>
                            </>
                          )}
                        </div>
                      )}
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#DCE7EE] flex items-center justify-between text-base font-bold text-[#1D6F8A]">
              <span>الإجمالي</span>
              <span className="tabular-nums">
                {formatCurrency(activeSelectedOrder.total, locale, settings.currencyAr, settings.currencyEn)}
              </span>
            </div>

            <div className="pt-2">
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">تغيير حالة الطلب</label>
              <div className="flex flex-wrap gap-2">
                {ALL_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={busyOrderId === activeSelectedOrder.id}
                    onClick={() => void handleStatusChange(activeSelectedOrder, s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                      activeSelectedOrder.status === s
                        ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                        : 'bg-[#F7FAFC] text-[#536878] border-[#DCE7EE] hover:bg-[#EDF5F9]'
                    }`}
                  >
                    {isRtl ? ORDER_STATUS_META[s].labelAr : ORDER_STATUS_META[s].labelEn}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
