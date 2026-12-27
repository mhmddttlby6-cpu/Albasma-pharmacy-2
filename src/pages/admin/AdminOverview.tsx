import React, {useMemo} from 'react';
import {AlertTriangle, ClipboardList, Package, TrendingUp, Clock} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  formatCurrency,
  formatDateTime,
  getExpiryState,
  getStockState,
  ORDER_STATUS_META,
} from '../../utils/format';

export function AdminOverview() {
  const {locale, products, orders, categories, settings, navigateAdmin} = usePharmacy();
  const isRtl = locale === 'ar';

  const metrics = useMemo(() => {
    const activeOrders = orders.filter((o) => o.status !== 'cancelled');
    const demoSales = activeOrders.reduce((sum, o) => sum + o.total, 0);
    const lowStock = products.filter((p) => getStockState(p) === 'low' || getStockState(p) === 'out');
    const expiring = products.filter((p) => {
      const s = getExpiryState(p.expirationDate, 90);
      return s === 'soon' || s === 'expired';
    });
    return {
      totalProducts: products.length,
      totalOrders: orders.length,
      demoSales,
      lowStockCount: lowStock.length,
      expiringCount: expiring.length,
      lowStock,
      expiring,
    };
  }, [products, orders]);

  // Simple SVG bar chart: Orders total grouped by status
  const statusBars = useMemo(() => {
    const keys = ['pending', 'confirmed', 'preparing', 'ready', 'delivered'] as const;
    const data = keys.map((status) => ({
      status,
      label: isRtl ? ORDER_STATUS_META[status].labelAr : ORDER_STATUS_META[status].labelEn,
      count: orders.filter((o) => o.status === status).length,
    }));
    const max = Math.max(1, ...data.map((d) => d.count));
    return {data, max};
  }, [orders, isRtl]);

  // Horizontal category inventory distribution
  const categoryBars = useMemo(() => {
    const data = categories.map((cat) => ({
      id: cat.id,
      label: isRtl ? cat.nameAr : cat.nameEn,
      stock: products
        .filter((p) => p.categoryId === cat.id)
        .reduce((sum, p) => sum + p.stock, 0),
    }));
    const max = Math.max(1, ...data.map((d) => d.stock));
    return {data: data.sort((a, b) => b.stock - a.stock), max};
  }, [categories, products, isRtl]);

  const kpis = [
    {
      label: isRtl ? 'إجمالي المنتجات' : 'Total Products',
      value: metrics.totalProducts.toString(),
      sub: isRtl ? `${products.filter((p) => p.active).length} منتج نشط` : 'Active items',
      icon: Package,
      tone: 'bg-[#E5F1F6] text-[#1D6F8A]',
      onClick: () => navigateAdmin('products'),
    },
    {
      label: isRtl ? 'إجمالي الطلبات' : 'Total Orders',
      value: metrics.totalOrders.toString(),
      sub: isRtl ? 'طلبات تجريبية محلية' : 'Local demo orders',
      icon: ClipboardList,
      tone: 'bg-[#E6F4EF] text-[#267E66]',
      onClick: () => navigateAdmin('orders'),
    },
    {
      label: isRtl ? 'ملخص المبيعات (تجريبي)' : 'Demo Sales Summary',
      value: formatCurrency(metrics.demoSales, locale, settings.currencyAr, settings.currencyEn),
      sub: isRtl ? 'باستثناء الطلبات الملغاة' : 'Excluding cancelled',
      icon: TrendingUp,
      tone: 'bg-[#E6F4EF] text-[#1E6652]',
      onClick: () => navigateAdmin('reports'),
    },
    {
      label: isRtl ? 'منخفض / نفد المخزون' : 'Low / Out of Stock',
      value: metrics.lowStockCount.toString(),
      sub: isRtl ? 'يتطلب مراجعة التوريد' : 'Needs restock review',
      icon: AlertTriangle,
      tone: 'bg-[#FDF4E6] text-[#A66316]',
      onClick: () => navigateAdmin('inventory'),
    },
    {
      label: isRtl ? 'قرب انتهاء / منتهي' : 'Expiring / Expired',
      value: metrics.expiringCount.toString(),
      sub: isRtl ? 'خلال 90 يوماً أو سابقاً' : 'Within 90 days',
      icon: Clock,
      tone: 'bg-[#FBEFF1] text-[#9E424F]',
      onClick: () => navigateAdmin('inventory'),
    },
  ];

  return (
    <div className="fade-enter space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1E3140]">
          {isRtl ? 'نظرة عامة على الصيدلية' : 'Pharmacy Overview'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'مؤشرات فورية محسوبة من البيانات التجريبية المحفوظة محلياً.'
            : 'Live summary computed from local demo data.'}
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="text-start bg-white rounded-2xl border border-[#DCE7EE] hover:border-[#B6CFDD] p-4 transition-colors flex flex-col gap-3"
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${kpi.tone}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#6C808F]">{kpi.label}</p>
                <p className="text-xl font-bold text-[#1E3140] mt-1 tabular-nums">{kpi.value}</p>
                <p className="text-[11px] text-[#879AA8] mt-0.5">{kpi.sub}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Orders by Status (SVG Bar Chart) */}
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#1E3140] mb-1">
            {isRtl ? 'توزيع الطلبات حسب الحالة' : 'Orders by Status'}
          </h2>
          <p className="text-xs text-[#6C808F] mb-5">
            {isRtl ? 'عدد الطلبات التجريبية في كل مرحلة' : 'Demo order count per stage'}
          </p>
          <div className="h-52 flex items-end justify-between gap-3 pt-4 px-2 border-b border-[#EDF3F7]">
            {statusBars.data.map((bar) => {
              const heightPct = Math.max(8, (bar.count / statusBars.max) * 100);
              return (
                <div key={bar.status} className="flex-1 flex flex-col items-center justify-end h-full gap-2">
                  <span className="text-xs font-bold text-[#1E3140] tabular-nums">{bar.count}</span>
                  <div
                    className="w-full max-w-[44px] rounded-t-lg bg-gradient-to-t from-[#1D6F8A] to-[#4F9CB4] transition-all duration-300"
                    style={{height: `${heightPct}%`}}
                    title={`${bar.label}: ${bar.count}`}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between gap-2 pt-2.5 text-[11px] text-[#536878] text-center">
            {statusBars.data.map((bar) => (
              <span key={bar.status} className="flex-1 truncate">
                {bar.label}
              </span>
            ))}
          </div>
        </div>

        {/* Inventory Units by Category */}
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#1E3140] mb-1">
            {isRtl ? 'الكمية المتوفرة حسب القسم' : 'Stock Units by Category'}
          </h2>
          <p className="text-xs text-[#6C808F] mb-5">
            {isRtl ? 'إجمالي الوحدات الحالية في المخزون التجريبي' : 'Current demo units on hand'}
          </p>
          <div className="space-y-3">
            {categoryBars.data.map((row) => {
              const pct = Math.max(4, Math.round((row.stock / categoryBars.max) * 100));
              return (
                <div key={row.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[#354B5C] truncate">{row.label}</span>
                    <span className="font-semibold text-[#1E3140] tabular-nums">{row.stock}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#EDF5F9] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#267E66] transition-all duration-300"
                      style={{width: `${pct}%`}}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Orders + Inventory Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#1E3140]">
              {isRtl ? 'أحدث الطلبات' : 'Recent Orders'}
            </h2>
            <button
              type="button"
              onClick={() => navigateAdmin('orders')}
              className="text-xs font-semibold text-[#1D6F8A] hover:underline"
            >
              {isRtl ? 'عرض الكل' : 'View all'}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-[#6C808F] border-b border-[#DCE7EE]">
                  <th className="text-start py-2.5 font-medium">{isRtl ? 'رقم الطلب' : 'Order'}</th>
                  <th className="text-start py-2.5 font-medium">{isRtl ? 'العميل' : 'Customer'}</th>
                  <th className="text-start py-2.5 font-medium">{isRtl ? 'الحالة' : 'Status'}</th>
                  <th className="text-end py-2.5 font-medium">{isRtl ? 'الإجمالي' : 'Total'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF3F7]">
                {orders.slice(0, 5).map((order) => {
                  const meta = ORDER_STATUS_META[order.status];
                  return (
                    <tr key={order.id} className="hover:bg-[#F7FAFC]">
                      <td className="py-3 font-mono text-xs font-semibold text-[#1D6F8A] tabular-nums whitespace-nowrap">
                        {order.orderNumber}
                      </td>
                      <td className="py-3 text-[#1E3140]">
                        <div className="font-medium truncate max-w-[160px]">{order.customerName}</div>
                        <div className="text-[11px] text-[#6C808F]">{formatDateTime(order.createdAt, locale)}</div>
                      </td>
                      <td className="py-3 whitespace-nowrap">
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-md ${meta.bgClass} ${meta.textClass}`}>
                          {isRtl ? meta.labelAr : meta.labelEn}
                        </span>
                      </td>
                      <td className="py-3 text-end font-semibold text-[#1E3140] tabular-nums whitespace-nowrap">
                        {formatCurrency(order.total, locale, settings.currencyAr, settings.currencyEn)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-[#1E3140]">
              {isRtl ? 'تنبيهات المخزون والصلاحية' : 'Stock & Expiry Alerts'}
            </h2>
            <button
              type="button"
              onClick={() => navigateAdmin('inventory')}
              className="text-xs font-semibold text-[#1D6F8A] hover:underline"
            >
              {isRtl ? 'إدارة المخزون' : 'Manage'}
            </button>
          </div>

          <div className="divide-y divide-[#EDF3F7]">
            {[...metrics.expiring.slice(0, 3), ...metrics.lowStock.slice(0, 3)]
              .filter((item, idx, arr) => arr.findIndex((a) => a.id === item.id) === idx)
              .slice(0, 5)
              .map((prod) => {
                const exp = getExpiryState(prod.expirationDate, 90);
                const stock = getStockState(prod);
                return (
                  <div key={prod.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1E3140] truncate">{prod.nameAr}</p>
                      <p className="text-xs text-[#6C808F] font-mono tabular-nums mt-0.5">
                        {prod.batchNumber} · {prod.expirationDate}
                      </p>
                    </div>
                    <div className="text-end shrink-0 space-y-1">
                      {exp === 'expired' && (
                        <span className="block text-[11px] font-semibold text-[#9E424F]">
                          {isRtl ? 'منتهي الصلاحية' : 'Expired'}
                        </span>
                      )}
                      {exp === 'soon' && (
                        <span className="block text-[11px] font-semibold text-[#A66316]">
                          {isRtl ? 'قرب الانتهاء' : 'Expiring soon'}
                        </span>
                      )}
                      {stock === 'out' && (
                        <span className="block text-[11px] font-semibold text-[#9E424F]">
                          {isRtl ? 'نفد المخزون' : 'Out of stock'}
                        </span>
                      )}
                      {stock === 'low' && (
                        <span className="block text-[11px] font-semibold text-[#A66316] tabular-nums">
                          {isRtl ? `متبقي ${prod.stock}` : `${prod.stock} left`}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
}
