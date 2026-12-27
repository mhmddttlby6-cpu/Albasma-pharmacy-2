import React, {useMemo} from 'react';
import {Download} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {exportToCsv, formatCurrency, getEffectivePrice, getExpiryState} from '../../utils/format';

export function AdminReports() {
  const {locale, products, categories, orders, offers, settings, notify} = usePharmacy();
  const isRtl = locale === 'ar';

  const summary = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const totalSales = validOrders.reduce((s, o) => s + o.total, 0);
    const avgOrder = validOrders.length > 0 ? totalSales / validOrders.length : 0;
    const totalStockValue = products.reduce((s, p) => s + getEffectivePrice(p) * p.stock, 0);
    const bestSellers = [...products].sort((a, b) => b.soldCount - a.soldCount).slice(0, 6);
    const slowMovers = [...products].sort((a, b) => a.soldCount - b.soldCount).slice(0, 6);
    const expiringReport = products
      .filter((p) => getExpiryState(p.expirationDate, 120) !== 'ok')
      .sort((a, b) => new Date(a.expirationDate).getTime() - new Date(b.expirationDate).getTime());

    const byCategory = categories.map((cat) => {
      const catProducts = products.filter((p) => p.categoryId === cat.id);
      const stockUnits = catProducts.reduce((s, p) => s + p.stock, 0);
      const stockValue = catProducts.reduce((s, p) => s + getEffectivePrice(p) * p.stock, 0);
      const soldUnits = catProducts.reduce((s, p) => s + p.soldCount, 0);
      return {id: cat.id, name: isRtl ? cat.nameAr : cat.nameEn, count: catProducts.length, stockUnits, stockValue, soldUnits};
    });

    return {totalSales, avgOrder, totalStockValue, bestSellers, slowMovers, expiringReport, byCategory};
  }, [products, categories, orders, isRtl]);

  const handleExportProductsSheet = () => {
    exportToCsv(
      'Albasma_Products.csv',
      ['SKU', 'NameAr', 'NameEn', 'Brand', 'CategoryId', 'PriceLYD', 'OfferPriceLYD', 'Stock', 'MinStock', 'BatchNumber', 'ExpirationDate', 'Active'],
      products.map((p) => [
        p.sku,
        p.nameAr,
        p.nameEn,
        p.brand,
        p.categoryId,
        p.price,
        p.offerPrice ?? '',
        p.stock,
        p.minStock,
        p.batchNumber,
        p.expirationDate,
        p.active ? 'TRUE' : 'FALSE',
      ]),
    );
    notify('تم تصدير ملف Products CSV جاهز لـ Google Sheets أو Excel.');
  };

  const handleExportCategoriesSheet = () => {
    exportToCsv(
      'Albasma_Categories.csv',
      ['Id', 'NameAr', 'NameEn', 'DescriptionAr', 'Active'],
      categories.map((c) => [c.id, c.nameAr, c.nameEn, c.descriptionAr, c.active ? 'TRUE' : 'FALSE']),
    );
    notify('تم تصدير ملف Categories CSV.');
  };

  const handleExportOffersSheet = () => {
    exportToCsv(
      'Albasma_Offers.csv',
      ['Id', 'TitleAr', 'DiscountPercent', 'StartDate', 'EndDate', 'CategoryId', 'Active'],
      offers.map((o) => [o.id, o.titleAr, o.discountPercent, o.startDate, o.endDate, o.categoryId || '', o.active ? 'TRUE' : 'FALSE']),
    );
    notify('تم تصدير ملف Offers CSV.');
  };

  return (
    <div className="fade-enter space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3140]">
            {isRtl ? 'التقارير والتحليلات التجريبية' : 'Reports & Exports'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'ملخصات محسوبة من البيانات المحلية مع إمكانية التصدير إلى ملفات CSV متوافقة مع Google Sheets.'
              : 'Computed locally with one-click CSV exports ready for Google Sheets.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportProductsSheet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Products.csv</span>
          </button>
          <button
            type="button"
            onClick={handleExportCategoriesSheet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E6F4EF] hover:bg-[#D5ECE4] text-[#1E6652] text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Categories.csv</span>
          </button>
          <button
            type="button"
            onClick={handleExportOffersSheet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#C3D5E0] hover:bg-[#EDF5F9] text-[#1E3140] text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Offers.csv</span>
          </button>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5">
          <p className="text-xs text-[#6C808F]">{isRtl ? 'إجمالي المبيعات (تجريبي)' : 'Demo Sales Total'}</p>
          <p className="text-2xl font-bold text-[#1D6F8A] mt-1 tabular-nums">
            {formatCurrency(summary.totalSales, locale, settings.currencyAr, settings.currencyEn)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5">
          <p className="text-xs text-[#6C808F]">{isRtl ? 'متوسط قيمة الطلب' : 'Average Order Value'}</p>
          <p className="text-2xl font-bold text-[#267E66] mt-1 tabular-nums">
            {formatCurrency(summary.avgOrder, locale, settings.currencyAr, settings.currencyEn)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5">
          <p className="text-xs text-[#6C808F]">{isRtl ? 'القيمة التقديرية للمخزون الحالي' : 'Estimated Stock Value'}</p>
          <p className="text-2xl font-bold text-[#1E3140] mt-1 tabular-nums">
            {formatCurrency(summary.totalStockValue, locale, settings.currencyAr, settings.currencyEn)}
          </p>
        </div>
      </div>

      {/* Best Sellers & Slow Movers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5">
          <h2 className="text-base font-semibold text-[#1E3140] mb-4">
            {isRtl ? 'المنتجات الأكثر مبيعاً' : 'Best-Selling Products'}
          </h2>
          <div className="divide-y divide-[#EDF3F7] text-sm">
            {summary.bestSellers.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-[#1E3140] truncate">{p.nameAr}</p>
                  <p className="text-xs text-[#6C808F]">{p.brand}</p>
                </div>
                <span className="font-bold text-[#267E66] tabular-nums shrink-0">
                  {p.soldCount} {isRtl ? 'مبيع' : 'sold'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5">
          <h2 className="text-base font-semibold text-[#1E3140] mb-4">
            {isRtl ? 'المنتجات بطيئة الحركة' : 'Slow-Moving Products'}
          </h2>
          <div className="divide-y divide-[#EDF3F7] text-sm">
            {summary.slowMovers.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-[#1E3140] truncate">{p.nameAr}</p>
                  <p className="text-xs text-[#6C808F] tabular-nums">
                    {isRtl ? `متوفر: ${p.stock}` : `Stock: ${p.stock}`}
                  </p>
                </div>
                <span className="font-semibold text-[#A66316] tabular-nums shrink-0">
                  {p.soldCount} {isRtl ? 'مبيع' : 'sold'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Category summary */}
      <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 overflow-x-auto">
        <h2 className="text-base font-semibold text-[#1E3140] mb-4">
          {isRtl ? 'ملخص حسب القسم' : 'Category Summary'}
        </h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-[#6C808F] border-b border-[#DCE7EE]">
              <th className="text-start py-2.5 font-semibold">{isRtl ? 'القسم' : 'Category'}</th>
              <th className="text-end py-2.5 font-semibold">{isRtl ? 'عدد الأصناف' : 'SKUs'}</th>
              <th className="text-end py-2.5 font-semibold">{isRtl ? 'وحدات المخزون' : 'Units'}</th>
              <th className="text-end py-2.5 font-semibold">{isRtl ? 'إجمالي المبيعات (كمية)' : 'Sold'}</th>
              <th className="text-end py-2.5 font-semibold">{isRtl ? 'قيمة المخزون' : 'Stock Value'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF3F7]">
            {summary.byCategory.map((row) => (
              <tr key={row.id}>
                <td className="py-2.5 font-medium text-[#1E3140]">{row.name}</td>
                <td className="py-2.5 text-end tabular-nums">{row.count}</td>
                <td className="py-2.5 text-end tabular-nums">{row.stockUnits}</td>
                <td className="py-2.5 text-end tabular-nums text-[#267E66] font-medium">{row.soldUnits}</td>
                <td className="py-2.5 text-end tabular-nums font-semibold">
                  {formatCurrency(row.stockValue, locale, settings.currencyAr, settings.currencyEn)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Expiration Report */}
      <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 overflow-x-auto">
        <h2 className="text-base font-semibold text-[#1E3140] mb-4">
          {isRtl ? 'تقرير الصلاحية (منتهي أو خلال 120 يوماً)' : 'Expiration Report (120 Days)'}
        </h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-[#6C808F] border-b border-[#DCE7EE]">
              <th className="text-start py-2.5 font-semibold">{isRtl ? 'المنتج' : 'Product'}</th>
              <th className="text-start py-2.5 font-semibold">{isRtl ? 'رقم التشغيلة' : 'Batch'}</th>
              <th className="text-start py-2.5 font-semibold">{isRtl ? 'تاريخ الانتهاء' : 'Expiry'}</th>
              <th className="text-end py-2.5 font-semibold">{isRtl ? 'الكمية' : 'Stock'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF3F7]">
            {summary.expiringReport.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-sm text-[#6C808F]">
                  {isRtl ? 'لا توجد دفعات منتهية أو قريبة من الانتهاء.' : 'No expiring batches.'}
                </td>
              </tr>
            ) : (
              summary.expiringReport.map((p) => {
                const state = getExpiryState(p.expirationDate, 120);
                return (
                  <tr key={p.id}>
                    <td className="py-2.5 font-medium text-[#1E3140]">{p.nameAr}</td>
                    <td className="py-2.5 font-mono text-xs text-[#536878]">{p.batchNumber}</td>
                    <td className={`py-2.5 text-xs font-semibold tabular-nums ${state === 'expired' ? 'text-[#9E424F]' : 'text-[#A66316]'}`}>
                      {p.expirationDate} ({state === 'expired' ? 'منتهي' : 'قرب الانتهاء'})
                    </td>
                    <td className="py-2.5 text-end font-semibold tabular-nums">{p.stock}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
