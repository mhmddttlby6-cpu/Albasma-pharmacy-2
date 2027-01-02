import React, {useMemo, useState} from 'react';
import {ArrowDownCircle, ArrowUpCircle, X} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {Product} from '../../types/pharmacy';
import {getDaysUntilExpiry, getExpiryState, getStockState} from '../../utils/format';
import {ProductBatchesPanel} from '../../components/admin/ProductBatchesPanel';

type InvFilter = 'all' | 'low' | 'out' | 'soon' | 'expired';

export function AdminInventory() {
  const {locale, products, movements, adjustStock} = usePharmacy();
  const isRtl = locale === 'ar';

  const [filter, setFilter] = useState<InvFilter>('all');
  const [modalProduct, setModalProduct] = useState<Product | null>(null);
  const [moveType, setMoveType] = useState<'in' | 'out'>('in');
  const [qty, setQty] = useState('10');
  const [batch, setBatch] = useState('');
  const [expDate, setExpDate] = useState('');
  const [reason, setReason] = useState('');

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const s = getStockState(p);
      const e = getExpiryState(p.expirationDate, 90);
      if (filter === 'low') return s === 'low';
      if (filter === 'out') return s === 'out';
      if (filter === 'soon') return e === 'soon';
      if (filter === 'expired') return e === 'expired';
      return true;
    });
  }, [products, filter]);

  const counts = useMemo(
    () => ({
      all: products.length,
      low: products.filter((p) => getStockState(p) === 'low').length,
      out: products.filter((p) => getStockState(p) === 'out').length,
      soon: products.filter((p) => getExpiryState(p.expirationDate, 90) === 'soon').length,
      expired: products.filter((p) => getExpiryState(p.expirationDate, 90) === 'expired').length,
    }),
    [products],
  );

  const openAdjust = (product: Product, type: 'in' | 'out') => {
    setModalProduct(product);
    setMoveType(type);
    setQty('5');
    setBatch(product.batchNumber);
    setExpDate(product.expirationDate);
    setReason(type === 'in' ? 'توريد دفعة جديدة' : 'صرف أو تسوية جردية');
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalProduct) return;
    const numQty = Math.max(1, Math.floor(Number(qty) || 0));
    const ok = await adjustStock({
      productId: modalProduct.id,
      type: moveType,
      quantity: numQty,
      batchNumber: batch,
      reason,
      expirationDate: expDate,
    });
    if (ok) {
      setModalProduct(null);
    }
  };

  return (
    <div className="fade-enter space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1E3140]">
          {isRtl ? 'المخزون والتشغيلات والصلاحية' : 'Inventory, Batches & Expiration'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'راقب مستويات المخزون، أرقام التشغيلات (Batch)، وتواريخ الانتهاء وسجل الحركات.'
            : 'Track current stock, thresholds, batch numbers, expiration dates, and stock movements.'}
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          {id: 'all' as const, label: isRtl ? 'الكل' : 'All', count: counts.all},
          {id: 'low' as const, label: isRtl ? 'منخفض المخزون' : 'Low Stock', count: counts.low},
          {id: 'out' as const, label: isRtl ? 'نفد المخزون' : 'Out of Stock', count: counts.out},
          {id: 'soon' as const, label: isRtl ? 'قرب الانتهاء (90 يوم)' : 'Expiring Soon', count: counts.soon},
          {id: 'expired' as const, label: isRtl ? 'منتهي الصلاحية' : 'Expired', count: counts.expired},
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap tabular-nums ${
              filter === tab.id
                ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                : 'bg-white text-[#536878] border-[#DCE7EE] hover:bg-[#EDF5F9]'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* Inventory Table */}
      <div className="bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F7FAFC] text-xs text-[#536878] border-b border-[#DCE7EE]">
                <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'المنتج' : 'Product'}</th>
                <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'رقم التشغيلة' : 'Batch'}</th>
                <th className="text-start px-4 py-3 font-semibold">{isRtl ? 'تاريخ الانتهاء' : 'Expiry'}</th>
                <th className="text-end px-4 py-3 font-semibold">{isRtl ? 'الرصيد / الحد' : 'Stock / Min'}</th>
                <th className="text-end px-4 py-3 font-semibold">{isRtl ? 'تعديل الرصيد' : 'Adjust'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3F7]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-[#6C808F]">
                    {isRtl ? 'لا توجد عناصر ضمن هذا الفلتر.' : 'No items match this filter.'}
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const s = getStockState(p);
                  const e = getExpiryState(p.expirationDate, 90);
                  const days = getDaysUntilExpiry(p.expirationDate);
                  return (
                    <tr key={p.id} className="hover:bg-[#F7FAFC]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1E3140] max-w-[260px] truncate">{p.nameAr}</p>
                        <p className="text-xs text-[#6C808F] font-mono">{p.sku}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#354B5C] whitespace-nowrap">
                        {p.batchNumber}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-xs font-medium text-[#1E3140] tabular-nums">{p.expirationDate}</div>
                        <div
                          className={`text-[11px] font-semibold tabular-nums ${
                            e === 'expired'
                              ? 'text-[#9E424F]'
                              : e === 'soon'
                              ? 'text-[#A66316]'
                              : 'text-[#267E66]'
                          }`}
                        >
                          {e === 'expired'
                            ? isRtl
                              ? `منتهي منذ ${Math.abs(days)} يوم`
                              : `Expired ${Math.abs(days)}d ago`
                            : e === 'soon'
                            ? isRtl
                              ? `متبقي ${days} يوم`
                              : `${days}d remaining`
                            : isRtl
                            ? 'صالح'
                            : 'Valid'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-end whitespace-nowrap tabular-nums">
                        <span
                          className={`font-bold ${
                            s === 'out'
                              ? 'text-[#9E424F]'
                              : s === 'low'
                              ? 'text-[#A66316]'
                              : 'text-[#1E3140]'
                          }`}
                        >
                          {p.stock}
                        </span>
                        <span className="text-[#879AA8] text-xs"> / {p.minStock}</span>
                      </td>
                      <td className="px-4 py-3 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAdjust(p, 'in')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E6F4EF] hover:bg-[#D5ECE4] text-[#1E6652] text-xs font-semibold"
                          >
                            <ArrowDownCircle className="w-3.5 h-3.5" />
                            <span>{isRtl ? 'إدخال' : 'In'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openAdjust(p, 'out')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EDF5F9] hover:bg-[#DFEEF5] text-[#1D6F8A] text-xs font-semibold"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" />
                            <span>{isRtl ? 'سحب' : 'Out'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Movement Ledger */}
      <section className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6">
        <h2 className="text-base font-semibold text-[#1E3140] mb-4">
          {isRtl ? 'سجل حركات المخزون (إدخال / سحب)' : 'Stock Movement Log'}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-[#6C808F] border-b border-[#DCE7EE]">
                <th className="text-start py-2.5 font-medium">{isRtl ? 'التاريخ' : 'Date'}</th>
                <th className="text-start py-2.5 font-medium">{isRtl ? 'المنتج' : 'Product'}</th>
                <th className="text-start py-2.5 font-medium">{isRtl ? 'النوع' : 'Type'}</th>
                <th className="text-end py-2.5 font-medium">{isRtl ? 'الكمية' : 'Qty'}</th>
                <th className="text-start py-2.5 font-medium ps-4">{isRtl ? 'التشغيلة' : 'Batch'}</th>
                <th className="text-start py-2.5 font-medium">{isRtl ? 'السبب' : 'Reason'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3F7]">
              {movements.slice(0, 12).map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 text-xs text-[#6C808F] tabular-nums whitespace-nowrap">{m.date}</td>
                  <td className="py-2.5 font-medium text-[#1E3140] max-w-[200px] truncate">{m.productNameAr}</td>
                  <td className="py-2.5 whitespace-nowrap">
                    <span
                      className={`text-xs font-semibold ${
                        m.type === 'in' ? 'text-[#267E66]' : 'text-[#1D6F8A]'
                      }`}
                    >
                      {m.type === 'in' ? (isRtl ? 'إدخال +' : 'In +') : isRtl ? 'سحب -' : 'Out -'}
                    </span>
                  </td>
                  <td className="py-2.5 text-end font-semibold tabular-nums">{m.quantity}</td>
                  <td className="py-2.5 ps-4 font-mono text-xs text-[#536878] whitespace-nowrap">{m.batchNumber}</td>
                  <td className="py-2.5 text-xs text-[#536878]">{m.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Detailed ProductBatches Google Sheet (admin-only) */}
      <ProductBatchesPanel />

      {/* Stock Adjustment Modal */}
      {modalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAdjustSubmit} className="fade-enter bg-white rounded-2xl border border-[#DCE7EE] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1E3140]">
                {moveType === 'in' ? 'إضافة مخزون (توريد)' : 'سحب مخزون (صرف / تسوية)'}
              </h3>
              <button type="button" onClick={() => setModalProduct(null)} className="p-1 rounded-lg hover:bg-[#EDF5F9]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#536878]">
              {modalProduct.nameAr} · الرصيد الحالي:{' '}
              <strong className="tabular-nums">{modalProduct.stock}</strong>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">الكمية</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums focus:border-[#1D6F8A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">رقم التشغيلة</label>
                <input
                  type="text"
                  dir="ltr"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm font-mono focus:border-[#1D6F8A] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ الانتهاء</label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums focus:border-[#1D6F8A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1">سبب الحركة</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalProduct(null)}
                className="px-4 py-2 rounded-xl bg-[#EDF5F9] text-sm font-medium text-[#536878]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className={`px-5 py-2 rounded-xl text-sm font-semibold text-white ${
                  moveType === 'in' ? 'bg-[#267E66] hover:bg-[#1E6652]' : 'bg-[#1D6F8A] hover:bg-[#175A70]'
                }`}
              >
                تسجيل الحركة
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
