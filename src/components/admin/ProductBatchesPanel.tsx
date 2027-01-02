import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Edit2, Plus, RefreshCw, X} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  createAdminProductBatch,
  listAdminProductBatches,
  syncProductStockFromBatches,
  updateAdminProductBatch,
} from '../../services/adminApi';
import type {ProductBatch} from '../../types/pharmacy';
import {getBatchExpiryStatus} from '../../utils/productSearch';
import {ConfirmModal} from '../Shared';

interface BatchFormState {
  id?: string;
  productId: string;
  batchNumber: string;
  quantity: string;
  expiryDate: string;
  purchaseDate: string;
  supplier: string;
  costPrice: string;
}

type BatchFilter = 'all' | 'expired' | 'expiring_soon' | 'ok';

export function ProductBatchesPanel() {
  const {products, adminAuth, notify, refreshAdminData} = usePharmacy();
  const isRemote = adminAuth.status === 'authenticated';

  const [batches, setBatches] = useState<ProductBatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<BatchFilter>('all');
  const [productFilter, setProductFilter] = useState('all');
  const [editing, setEditing] = useState<BatchFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [syncTargetProductId, setSyncTargetProductId] = useState<string | null>(null);

  const loadBatches = useCallback(async () => {
    if (!isRemote) return;
    setLoading(true);
    try {
      const res = await listAdminProductBatches();
      if (res.ok && Array.isArray(res.data)) {
        setBatches(res.data);
      }
    } catch {
      notify('تعذّر تحميل سجل التشغيلات من الخادم.', 'warning');
    } finally {
      setLoading(false);
    }
  }, [isRemote, notify]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const enriched = useMemo(
    () =>
      batches.map((b) => ({
        batch: b,
        status: getBatchExpiryStatus(b.expiryDate, 90).status,
        product: productMap.get(b.productId),
      })),
    [batches, productMap],
  );

  const counts = useMemo(
    () => ({
      all: enriched.length,
      expired: enriched.filter((x) => x.status === 'expired').length,
      expiring_soon: enriched.filter((x) => x.status === 'expiring_soon').length,
      ok: enriched.filter((x) => x.status === 'ok' || x.status === 'no_date').length,
    }),
    [enriched],
  );

  const filtered = useMemo(() => {
    return enriched.filter(({batch, status}) => {
      if (productFilter !== 'all' && batch.productId !== productFilter) return false;
      if (filter === 'expired') return status === 'expired';
      if (filter === 'expiring_soon') return status === 'expiring_soon';
      if (filter === 'ok') return status === 'ok' || status === 'no_date';
      return true;
    });
  }, [enriched, filter, productFilter]);

  const openNew = () => {
    const defaultPid = productFilter !== 'all' ? productFilter : products[0]?.id || '';
    setEditing({
      productId: defaultPid,
      batchNumber: '',
      quantity: '10',
      expiryDate: '',
      purchaseDate: new Date().toISOString().slice(0, 10),
      supplier: '',
      costPrice: '0',
    });
  };

  const openEdit = (b: ProductBatch) => {
    setEditing({
      id: b.id,
      productId: b.productId,
      batchNumber: b.batchNumber,
      quantity: String(b.quantity),
      expiryDate: b.expiryDate || '',
      purchaseDate: b.purchaseDate || '',
      supplier: b.supplier || '',
      costPrice: String(b.costPrice ?? 0),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.productId || !editing.batchNumber.trim()) {
      notify('يرجى اختيار المنتج وإدخال رقم التشغيلة.', 'warning');
      return;
    }
    const qty = Math.floor(Number(editing.quantity));
    const cost = Number(editing.costPrice || 0);
    if (!Number.isFinite(qty) || qty < 0) {
      notify('الكمية يجب أن تكون صفراً أو أكثر.', 'warning');
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      notify('سعر التكلفة يجب أن يكون صفراً أو أكثر.', 'warning');
      return;
    }

    setSaving(true);
    try {
      if (editing.id) {
        const res = await updateAdminProductBatch(editing.id, {
          batchNumber: editing.batchNumber.trim(),
          quantity: qty,
          expiryDate: editing.expiryDate.trim(),
          purchaseDate: editing.purchaseDate.trim(),
          supplier: editing.supplier.trim(),
          costPrice: cost,
        });
        if (res.ok) {
          notify('تم تحديث بيانات التشغيلة مع الاحتفاظ بالسجل.', 'success');
          setEditing(null);
          await loadBatches();
        }
      } else {
        const res = await createAdminProductBatch({
          productId: editing.productId,
          batchNumber: editing.batchNumber.trim(),
          quantity: qty,
          expiryDate: editing.expiryDate.trim(),
          purchaseDate: editing.purchaseDate.trim(),
          supplier: editing.supplier.trim(),
          costPrice: cost,
        });
        if (res.ok) {
          notify('تم إضافة التشغيلة بنجاح إلى ورقة ProductBatches.', 'success');
          setEditing(null);
          await loadBatches();
        }
      }
    } catch {
      notify('تعذّر حفظ التشغيلة في Google Sheets.', 'warning');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSyncStock = async () => {
    if (!syncTargetProductId) return;
    try {
      const res = await syncProductStockFromBatches(syncTargetProductId);
      if (res.ok) {
        notify('تمت مزامنة رصيد المنتج من مجموع التشغيلات غير المنتهية الصلاحية.', 'success');
        await refreshAdminData();
      }
    } catch {
      notify('تعذّرت مزامنة المخزون من التشغيلات.', 'warning');
    } finally {
      setSyncTargetProductId(null);
    }
  };

  if (!isRemote) {
    return (
      <section className="bg-white rounded-2xl border border-[#DCE7EE] p-5 text-xs text-[#6C808F]">
        إدارة التشغيلات وتواريخ الصلاحية التفصيلية (<span className="font-mono">ProductBatches</span>) سرية للمشرف فقط وتتطلب تسجيل الدخول.
      </section>
    );
  }

  return (
    <section className="bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#1E3140]">
            التشغيلات وتواريخ الصلاحية (<span className="font-mono text-sm">ProductBatches</span>)
          </h2>
          <p className="text-xs text-[#6C808F] mt-0.5">
            سجل خاص بالمشرف فقط — لا يظهر للعملاء، ولا يُغيّر رصيد المنتجات تلقائياً إلا عند طلب المزامنة صراحةً.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadBatches()}
            disabled={loading}
            className="p-2 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-50"
            aria-label="تحديث"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-xs font-bold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة تشغيلة</span>
          </button>
        </div>
      </div>

      {/* Summary & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {[
            {id: 'all' as const, label: 'الكل', count: counts.all},
            {id: 'expired' as const, label: 'منتهية', count: counts.expired},
            {id: 'expiring_soon' as const, label: 'قريبة الانتهاء (90 يوم)', count: counts.expiring_soon},
            {id: 'ok' as const, label: 'صالحة / غير محددة', count: counts.ok},
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border tabular-nums ${
                filter === tab.id
                  ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                  : 'bg-[#F7FAFC] text-[#536878] border-[#DCE7EE]'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#F7FAFC] border border-[#DCE7EE] text-xs font-semibold text-[#1E3140] max-w-[210px]"
          >
            <option value="all">كل المنتجات</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nameAr}
              </option>
            ))}
          </select>
          {productFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setSyncTargetProductId(productFilter)}
              className="px-3 py-1.5 rounded-lg bg-[#FDF4E6] border border-[#EEDAB6] text-[#8C5B12] text-xs font-bold whitespace-nowrap"
            >
              مزامنة المخزون
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto border border-[#DCE7EE] rounded-xl">
        <table className="w-full text-xs sm:text-sm">
          <thead>
            <tr className="bg-[#F7FAFC] text-[11px] text-[#536878] border-b border-[#DCE7EE]">
              <th className="text-start px-3 py-2.5 font-semibold">المنتج</th>
              <th className="text-start px-3 py-2.5 font-semibold">التشغيلة</th>
              <th className="text-end px-3 py-2.5 font-semibold">الكمية</th>
              <th className="text-start px-3 py-2.5 font-semibold">الصلاحية</th>
              <th className="text-start px-3 py-2.5 font-semibold">المورد</th>
              <th className="text-end px-3 py-2.5 font-semibold">التكلفة</th>
              <th className="text-end px-3 py-2.5 font-semibold">إجراء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF3F7]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-xs text-[#6C808F]">
                  {loading ? 'جاري تحميل التشغيلات...' : 'لا توجد تشغيلات مطابقة للفلتر.'}
                </td>
              </tr>
            ) : (
              filtered.map(({batch, status, product}) => (
                <tr key={batch.id} className="hover:bg-[#F7FAFC]">
                  <td className="px-3 py-2.5 font-semibold text-[#1E3140] max-w-[200px] truncate">
                    {product?.nameAr || batch.productId}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs text-[#354B5C] whitespace-nowrap">
                    {batch.batchNumber}
                  </td>
                  <td className="px-3 py-2.5 text-end font-bold tabular-nums">{batch.quantity}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                    <span className="block text-xs text-[#1E3140]">{batch.expiryDate || '—'}</span>
                    {status === 'expired' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#9E424F]">
                        <AlertTriangle className="w-3 h-3" /> منتهية
                      </span>
                    )}
                    {status === 'expiring_soon' && (
                      <span className="text-[10px] font-bold text-[#A66316]">قريبة الانتهاء</span>
                    )}
                    {status === 'ok' && <span className="text-[10px] font-semibold text-[#267E66]">صالحة</span>}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-[#536878]">{batch.supplier || '—'}</td>
                  <td className="px-3 py-2.5 text-end text-xs tabular-nums text-[#536878]">
                    {batch.costPrice > 0 ? batch.costPrice.toFixed(2) : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-end whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEdit(batch)}
                      className="p-1.5 rounded-lg text-[#1D6F8A] hover:bg-[#E5F1F6]"
                      title="تعديل التشغيلة"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="animate-modal-pop bg-white rounded-2xl border border-[#DCE7EE] max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1E3140]">
                {editing.id ? 'تعديل تشغيلة' : 'إضافة تشغيلة جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 rounded-lg hover:bg-[#EDF5F9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">المنتج *</label>
                <select
                  disabled={Boolean(editing.id)}
                  value={editing.productId}
                  onChange={(e) => setEditing({...editing, productId: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm disabled:opacity-60"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nameAr}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">رقم التشغيلة *</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.batchNumber}
                    onChange={(e) => setEditing({...editing, batchNumber: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">الكمية *</label>
                  <input
                    type="number"
                    min="0"
                    value={editing.quantity}
                    onChange={(e) => setEditing({...editing, quantity: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ الانتهاء</label>
                  <input
                    type="date"
                    value={editing.expiryDate}
                    onChange={(e) => setEditing({...editing, expiryDate: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ التوريد</label>
                  <input
                    type="date"
                    value={editing.purchaseDate}
                    onChange={(e) => setEditing({...editing, purchaseDate: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">المورد (اختياري)</label>
                  <input
                    type="text"
                    value={editing.supplier}
                    onChange={(e) => setEditing({...editing, supplier: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">سعر التكلفة (خاص بالإدارة)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editing.costPrice}
                    onChange={(e) => setEditing({...editing, costPrice: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EDF3F7]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-[#EDF5F9] text-xs font-bold text-[#536878]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-xs font-bold disabled:opacity-60"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ التشغيلة'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(syncTargetProductId)}
        title="مزامنة المخزون من التشغيلات؟"
        message={`سيتم تحديث حقل stock للمنتج «${productMap.get(syncTargetProductId || '')?.nameAr || ''}» ليعادل مجموع كميات التشغيلات غير المنتهية الصلاحية فقط. لن يتم حذف أي تشغيلة.`}
        confirmLabel="مزامنة الرصيد"
        onCancel={() => setSyncTargetProductId(null)}
        onConfirm={() => void handleConfirmSyncStock()}
      />
    </section>
  );
}
