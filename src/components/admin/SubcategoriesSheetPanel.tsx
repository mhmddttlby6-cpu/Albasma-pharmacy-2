import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  Edit2,
  Plus,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  archiveAdminSubcategory,
  createAdminSubcategory,
  listAdminSubcategories,
  reorderAdminSubcategories,
  updateAdminSubcategory,
} from '../../services/adminApi';
import type {SubcategoryRecord} from '../../types/pharmacy';
import {CategoryImage, ConfirmModal} from '../Shared';

interface SubFormState {
  id?: string;
  name: string;
  description: string;
  categoryId: string;
  originalCategoryId?: string;
  imageUrl: string;
  sortOrder: number;
  active: boolean;
}

export function SubcategoriesSheetPanel() {
  const {categories, products, productMeta, adminAuth, uploadMediaAsset, notify} = usePharmacy();
  const [rows, setRows] = useState<SubcategoryRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterCat, setFilterCat] = useState('all');
  const [editing, setEditing] = useState<SubFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<SubcategoryRecord | null>(null);

  const isRemote = adminAuth.status === 'authenticated';

  const loadRows = useCallback(async () => {
    if (!isRemote) return;
    setLoading(true);
    try {
      const res = await listAdminSubcategories();
      if (res.ok && Array.isArray(res.data)) {
        setRows([...res.data].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)));
      }
    } catch {
      notify('تعذّر تحميل جدول الأقسام الفرعية حالياً.', 'warning');
    } finally {
      setLoading(false);
    }
  }, [isRemote, notify]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const countProductsInSub = useCallback(
    (subId: string) =>
      products.filter(
        (p) => p.subcategoryId === subId || productMeta[p.id]?.subcategoryId === subId,
      ).length,
    [products, productMeta],
  );

  const filtered = useMemo(() => {
    const list = filterCat === 'all' ? rows : rows.filter((r) => r.categoryId === filterCat);
    return [...list].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  }, [rows, filterCat]);

  const openNew = () => {
    const defaultCatId =
      filterCat !== 'all' ? filterCat : categories[0]?.id || '';
    setEditing({
      name: '',
      description: '',
      categoryId: defaultCatId,
      imageUrl: '',
      sortOrder: rows.length + 1,
      active: true,
    });
  };

  const openEdit = (row: SubcategoryRecord) => {
    setEditing({
      id: row.id,
      name: row.name,
      description: row.description || '',
      categoryId: row.categoryId,
      originalCategoryId: row.categoryId,
      imageUrl: row.imageUrl || '',
      sortOrder: row.sortOrder || 0,
      active: row.active !== false,
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editing) return;
    if (!isRemote) {
      notify('يجب تسجيل الدخول كمشرف لرفع صور الأقسام الفرعية إلى Google Drive.', 'warning');
      return;
    }
    setUploading(true);
    const uploaded = await uploadMediaAsset({
      file,
      entityType: 'category',
      entityId: editing.id || `sub-${Date.now()}`,
      sortOrder: 0,
    });
    setUploading(false);
    if (uploaded?.imageUrl) {
      setEditing((prev) => (prev ? {...prev, imageUrl: uploaded.imageUrl} : null));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name.trim()) {
      notify('يرجى إدخال اسم القسم الفرعي.', 'warning');
      return;
    }
    if (!editing.categoryId) {
      notify('يرجى اختيار القسم الرئيسي التابع له.', 'warning');
      return;
    }
    const rawImg = editing.imageUrl.trim();
    if (rawImg && !(rawImg.startsWith('https://') || (rawImg.startsWith('/') && !rawImg.startsWith('//')))) {
      notify('رابط الصورة يجب أن يبدأ بـ https:// أو / (لا يُسمح بـ data:).', 'warning');
      return;
    }

    setSaving(true);
    try {
      if (editing.id) {
        const res = await updateAdminSubcategory(editing.id, {
          name: editing.name.trim(),
          description: editing.description.trim(),
          categoryId: editing.categoryId,
          imageUrl: rawImg,
          sortOrder: Math.max(0, Math.floor(Number(editing.sortOrder) || 0)),
          active: editing.active,
        });
        if (res.ok && res.data) {
          notify('تم تحديث القسم الفرعي في جدول Subcategories.', 'success');
          setEditing(null);
          await loadRows();
        }
      } else {
        const res = await createAdminSubcategory({
          name: editing.name.trim(),
          description: editing.description.trim(),
          categoryId: editing.categoryId,
          imageUrl: rawImg,
          sortOrder: Math.max(0, Math.floor(Number(editing.sortOrder) || 0)),
          active: editing.active,
        });
        if (res.ok && res.data) {
          notify('تم إنشاء القسم الفرعي في جدول Subcategories.', 'success');
          setEditing(null);
          await loadRows();
        }
      }
    } catch {
      notify('تعذّر حفظ القسم الفرعي في Google Sheets.', 'warning');
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= filtered.length) return;
    const next = [...filtered];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    const items = next.map((item, idx) => ({id: item.id, sortOrder: idx + 1}));
    try {
      const res = await reorderAdminSubcategories(items);
      if (res.ok) {
        notify('تم تحديث ترتيب الأقسام الفرعية.', 'success');
        await loadRows();
      }
    } catch {
      notify('تعذّر حفظ الترتيب الجديد.', 'warning');
    }
  };

  const handleArchiveConfirm = async () => {
    if (!archiveTarget) return;
    try {
      const res = await archiveAdminSubcategory(archiveTarget.id);
      if (res.ok) {
        notify('تمت أرشفة القسم الفرعي بأمان مع الاحتفاظ بالسجل.', 'success');
        await loadRows();
      }
    } catch {
      notify('تعذّرت أرشفة القسم الفرعي.', 'warning');
    } finally {
      setArchiveTarget(null);
    }
  };

  if (!isRemote) {
    return (
      <section className="bg-white rounded-2xl border border-[#DCE7EE] p-5 text-xs text-[#6C808F]">
        إدارة جدول الأقسام الفرعية المستقل (<span className="font-mono">Subcategories</span>) متاحة بعد تسجيل الدخول كمشرف ومزامنة الخادم.
      </section>
    );
  }

  const movedParentProductCount =
    editing?.id && editing.originalCategoryId && editing.categoryId !== editing.originalCategoryId
      ? countProductsInSub(editing.id)
      : 0;

  return (
    <section className="bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#1E3140]">
            الأقسام الفرعية المستقلة (<span className="font-mono text-sm">Subcategories</span>)
          </h2>
          <p className="text-xs text-[#6C808F] mt-0.5 tabular-nums">
            {rows.length} سجل في ورقة Subcategories · ربط مباشر بالأقسام الرئيسية دون تعديل جدول Categories الأساسي
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadRows()}
            disabled={loading}
            className="p-2 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-50"
            aria-label="تحديث"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-xs font-bold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>قسم فرعي جديد</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <select
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
          className="px-3 py-2 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-xs font-semibold text-[#1E3140]"
        >
          <option value="all">كل الأقسام الرئيسية</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nameAr}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="text-xs text-[#6C808F] text-center py-6 bg-[#F7FAFC] rounded-xl border border-dashed border-[#DCE7EE]">
          {loading
            ? 'جاري تحميل الأقسام الفرعية...'
            : 'لا توجد سجلات مضافة في ورقة Subcategories بعد. يمكنك إضافة أول قسم فرعي من الزر أعلاه.'}
        </p>
      ) : (
        <div className="divide-y divide-[#EDF3F7] border border-[#DCE7EE] rounded-xl overflow-hidden">
          {filtered.map((row, idx) => {
            const parent = categories.find((c) => c.id === row.categoryId);
            const count = countProductsInSub(row.id);
            return (
              <div
                key={row.id}
                className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  row.active === false ? 'bg-[#F7FAFC] opacity-70' : 'bg-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CategoryImage
                    src={row.imageUrl}
                    alt={row.name}
                    iconName={parent?.iconName || 'Package'}
                    accentTone={parent?.accentTone || 'blue'}
                    className="w-11 h-11 rounded-xl shrink-0 border border-[#DCE7EE]"
                    iconClassName="w-4 h-4"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[#1E3140] truncate">{row.name}</span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#EDF5F9] text-[#1D6F8A] font-medium">
                        {parent?.nameAr || row.categoryId}
                      </span>
                      <span className="text-[11px] text-[#6C808F] tabular-nums">
                        ({count} منتج)
                      </span>
                      {row.active === false && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FBEFF1] text-[#9E424F]">
                          مؤرشف
                        </span>
                      )}
                    </div>
                    {row.description && (
                      <p className="text-xs text-[#6C808F] truncate mt-0.5">{row.description}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    title="نقل للأعلى"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === filtered.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    title="نقل للأسفل"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(row)}
                    className="p-1.5 rounded-lg text-[#1D6F8A] hover:bg-[#E5F1F6]"
                    title="تعديل"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  {row.active !== false && (
                    <button
                      type="button"
                      onClick={() => setArchiveTarget(row)}
                      className="p-1.5 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                      title="أرشفة"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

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
                {editing.id ? 'تعديل قسم فرعي' : 'إضافة قسم فرعي جديد'}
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
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">اسم القسم الفرعي *</label>
                <input
                  type="text"
                  value={editing.name}
                  onChange={(e) => setEditing({...editing, name: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">القسم الرئيسي *</label>
                <select
                  value={editing.categoryId}
                  onChange={(e) => setEditing({...editing, categoryId: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameAr}
                    </option>
                  ))}
                </select>
                {movedParentProductCount > 0 && (
                  <p className="mt-1.5 flex items-start gap-1.5 text-[11px] font-medium text-[#8C5B12] bg-[#FDF4E6] p-2 rounded-lg">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      تنبيه: يوجد {movedParentProductCount} منتج مرتبط بهذا القسم الفرعي؛ تغيير القسم الرئيسي قد يؤثر على ظهورها في التنقل.
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">الوصف (اختياري)</label>
                <textarea
                  rows={2}
                  value={editing.description}
                  onChange={(e) => setEditing({...editing, description: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#354B5C]">صورة القسم الفرعي</label>
                  <label
                    className={`inline-flex items-center gap-1 text-xs font-semibold text-[#1D6F8A] hover:underline ${
                      uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploading ? 'جاري الرفع...' : 'رفع إلى Drive'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploading}
                      onChange={(e) => void handleImageUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="url"
                  dir="ltr"
                  value={editing.imageUrl}
                  onChange={(e) => setEditing({...editing, imageUrl: e.target.value})}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-xs"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#354B5C]">
                  <input
                    type="checkbox"
                    checked={editing.active}
                    onChange={(e) => setEditing({...editing, active: e.target.checked})}
                    className="accent-[#267E66]"
                  />
                  <span>نشط</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#354B5C]">
                  <span>الترتيب:</span>
                  <input
                    type="number"
                    min={0}
                    value={editing.sortOrder}
                    onChange={(e) =>
                      setEditing({...editing, sortOrder: Number(e.target.value) || 0})
                    }
                    className="w-16 px-2 py-1 rounded-lg border border-[#DCE7EE] text-xs tabular-nums"
                  />
                </label>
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
                disabled={saving || uploading}
                className="px-4 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-xs font-bold disabled:opacity-60"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="أرشفة القسم الفرعي؟"
        message={
          archiveTarget
            ? countProductsInSub(archiveTarget.id) > 0
              ? `يوجد ${countProductsInSub(archiveTarget.id)} منتج مرتبط بـ «${archiveTarget.name}». ستتم أرشفته (active = false) فقط دون حذف السجل أو المنتجات.`
              : `سيتم إخفاء «${archiveTarget.name}» (active = false) مع الاحتفاظ بسجله في ورقة Subcategories.`
            : ''
        }
        confirmLabel="أرشفة"
        danger
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => void handleArchiveConfirm()}
      />
    </section>
  );
}
