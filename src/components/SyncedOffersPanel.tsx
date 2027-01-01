import React, { useState } from 'react';
import { Calendar, Edit2, Eye, EyeOff, Plus, Tag, Trash2, Upload, X } from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { Offer, TargetAudience } from '../types/pharmacy';
import { AUDIENCE_LABELS } from '../utils/arabicSearch';
import { ConfirmModal, ProductImage } from './Shared';

interface OfferFormState {
  id?: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  discountPercent: string;
  startDate: string;
  endDate: string;
  categoryId: string;
  productIdsText: string;
  targetAudience: TargetAudience;
  image: string;
  active: boolean;
  giftPointsEnabled: boolean;
  giftPointsValue: string;
}

export function SyncedOffersPanel() {
  const {
    locale,
    offers,
    offerMeta,
    categories,
    remoteSync,
    adminAuth,
    uploadMediaAsset,
    saveOffer,
    saveOfferMeta,
    toggleOfferActive,
    deleteOffer,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [editing, setEditing] = useState<OfferFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Offer | null>(null);

  const openNew = () => {
    const today = new Date().toISOString().split('T')[0];
    const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
    setEditing({
      id: `off-${Date.now()}`,
      titleAr: '',
      titleEn: '',
      descriptionAr: '',
      descriptionEn: '',
      discountPercent: '10',
      startDate: today,
      endDate: nextMonth,
      categoryId: '',
      productIdsText: '',
      targetAudience: 'shared',
      image: '',
      active: true,
      giftPointsEnabled: false,
      giftPointsValue: '0',
    });
  };

  const openEdit = (offer: Offer) => {
    setEditing({
      id: offer.id,
      titleAr: offer.titleAr,
      titleEn: offer.titleEn,
      descriptionAr: offer.descriptionAr,
      descriptionEn: offer.descriptionEn,
      discountPercent: String(offer.discountPercent ?? 0),
      startDate: offer.startDate || '',
      endDate: offer.endDate || '',
      categoryId: offer.categoryId || '',
      productIdsText: (offer.productIds || []).join(', '),
      targetAudience: offer.targetAudience || 'shared',
      image: offer.image || '',
      active: offer.active,
      giftPointsEnabled: Boolean(offerMeta[offer.id]?.giftPointsEnabled ?? offer.giftPointsEnabled),
      giftPointsValue: String(offerMeta[offer.id]?.giftPointsValue ?? offer.giftPointsValue ?? 0),
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editing) return;

    if (adminAuth.status === 'authenticated') {
      const entityId = editing.id || `off-${Date.now()}`;
      setUploadingImage(true);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'promotion',
        entityId,
        sortOrder: 0,
      });
      setUploadingImage(false);
      if (uploaded?.imageUrl) {
        setEditing((prev) => (prev ? { ...prev, id: prev.id || entityId, image: uploaded.imageUrl } : null));
      }
      return;
    }

    if (file.size > 500 * 1024) {
      notify(
        isRtl
          ? 'حجم الصورة كبير للتخزين المحلي. اختر صورة أصغر من 500 كيلوبايت.'
          : 'Offer image too large for localStorage (max 500KB).',
        'warning',
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      notify(isRtl ? 'تعذّرت قراءة صورة العرض.' : 'Failed to read offer image.', 'warning');
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditing((prev) => (prev ? { ...prev, image: reader.result as string } : null));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const pct = Number(editing.discountPercent);
    if (!editing.titleAr.trim()) {
      notify(isRtl ? 'يرجى إدخال عنوان العرض بالعربية.' : 'Arabic offer title is required.', 'warning');
      return;
    }
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      notify(isRtl ? 'نسبة الخصم يجب أن تكون بين 0 و 100.' : 'Discount must be between 0 and 100.', 'warning');
      return;
    }
    if (editing.startDate && editing.endDate && editing.endDate < editing.startDate) {
      notify(isRtl ? 'تاريخ النهاية لا يمكن أن يسبق تاريخ البداية.' : 'End date cannot precede start date.', 'warning');
      return;
    }
    const productIds = editing.productIdsText
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    const ok = await saveOffer({
      id: editing.id,
      titleAr: editing.titleAr.trim(),
      titleEn: editing.titleEn.trim() || editing.titleAr.trim(),
      descriptionAr: editing.descriptionAr.trim(),
      descriptionEn: editing.descriptionEn.trim(),
      discountPercent: pct,
      startDate: editing.startDate,
      endDate: editing.endDate,
      categoryId: editing.categoryId || undefined,
      productIds,
      targetAudience: editing.targetAudience,
      image: editing.image.trim() || undefined,
      active: editing.active,
    });
    if (ok && editing.id) {
      await saveOfferMeta({
        ...offerMeta,
        [editing.id]: {
          giftPointsEnabled: editing.giftPointsEnabled,
          giftPointsValue: Math.max(0, Math.floor(Number(editing.giftPointsValue) || 0)),
        },
      });
    }
    setSaving(false);
    if (ok) setEditing(null);
  };

  return (
    <section className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E6F4EF] text-[#267E66] flex items-center justify-center shrink-0">
            <Tag className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#1E3140]">
              {isRtl ? 'عروض Google Sheets (ورقة Offers)' : 'Google Sheets Offers'}
            </h2>
            <p className="text-xs text-[#6C808F] mt-0.5">
              {remoteSync.offersSheetExists
                ? isRtl
                  ? 'ورقة Offers نشطة ومزامنة عبر Worker بأرشفة آمنة (active = false).'
                  : 'Offers sheet is active with soft archiving (active = false).'
                : isRtl
                ? 'سيتم إنشاء ورقة Offers تلقائياً عند إضافة أول عرض مصادق عليه دون تعديل الأوراق الحالية.'
                : 'The Offers sheet will be created automatically on the first authenticated write.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-xs font-semibold whitespace-nowrap btn-press"
        >
          <Plus className="w-4 h-4" />
          <span>{isRtl ? 'إضافة عرض متزامن' : 'Add Synced Offer'}</span>
        </button>
      </div>

      {offers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#C3D5E0] bg-[#F7FAFC] py-8 px-4 text-center text-xs text-[#6C808F]">
          {isRtl ? 'لا توجد عروض مسجلة في ورقة Offers بعد.' : 'No offers stored in the Offers sheet yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {offers.map((offer) => (
            <div
              key={offer.id}
              className={`rounded-xl border p-4 space-y-2.5 ${
                offer.active ? 'border-[#DCE7EE] bg-white' : 'border-[#E6EDF2] bg-[#F7FAFC] opacity-80'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  {offer.image && (
                    <ProductImage
                      src={offer.image}
                      alt={offer.titleAr}
                      className="w-12 h-12 rounded-xl border border-[#DCE7EE] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-[#1E3140] truncate">{offer.titleAr}</h3>
                    <p className="text-[11px] text-[#6C808F] font-mono">{offer.id}</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#267E66] bg-[#E6F4EF] px-2 py-0.5 rounded-md tabular-nums whitespace-nowrap">
                  {offer.discountPercent}%
                </span>
              </div>

              {offer.descriptionAr && (
                <p className="text-xs text-[#536878] line-clamp-2">{offer.descriptionAr}</p>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6C808F] tabular-nums">
                {(offer.startDate || offer.endDate) && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {offer.startDate || '—'} → {offer.endDate || '—'}
                  </span>
                )}
                <span>{AUDIENCE_LABELS[offer.targetAudience || 'shared'].ar}</span>
                <span className={offer.active ? 'text-[#267E66] font-semibold' : 'text-[#879AA8] font-semibold'}>
                  {offer.active ? (isRtl ? 'نشط' : 'Active') : isRtl ? 'مؤرشف' : 'Archived'}
                </span>
                {(offerMeta[offer.id]?.giftPointsEnabled || offer.giftPointsEnabled) &&
                  (offerMeta[offer.id]?.giftPointsValue ?? offer.giftPointsValue ?? 0) > 0 && (
                    <span className="px-2 py-0.5 rounded bg-[#FDF4E6] text-[#8C5B12] font-bold">
                      نقاط الهدايا: +{offerMeta[offer.id]?.giftPointsValue ?? offer.giftPointsValue}
                    </span>
                  )}
              </div>

              <div className="pt-2 border-t border-[#EDF3F7] flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={() => void toggleOfferActive(offer.id)}
                  className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9]"
                  title={offer.active ? 'إخفاء العرض' : 'تفعيل العرض'}
                >
                  {offer.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(offer)}
                  className="p-1.5 rounded-lg text-[#1D6F8A] hover:bg-[#E5F1F6]"
                  title="تعديل العرض"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveTarget(offer)}
                  className="p-1.5 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                  title="أرشفة العرض"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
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
            className="fade-enter bg-white rounded-2xl border border-[#DCE7EE] max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-[#DCE7EE] flex items-center justify-between z-10">
              <h3 className="text-base font-bold text-[#1E3140]">
                {offers.some((o) => o.id === editing.id)
                  ? isRtl
                    ? 'تعديل عرض Google Sheets'
                    : 'Edit Synced Offer'
                  : isRtl
                  ? 'إضافة عرض جديد (Offers)'
                  : 'New Synced Offer'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-[#EDF5F9]"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">العنوان (عربي) *</label>
                  <input
                    type="text"
                    required
                    value={editing.titleAr}
                    onChange={(e) => setEditing({ ...editing, titleAr: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">Title (English)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.titleEn}
                    onChange={(e) => setEditing({ ...editing, titleEn: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">نسبة الخصم % *</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    required
                    value={editing.discountPercent}
                    onChange={(e) => setEditing({ ...editing, discountPercent: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">الفئة المستهدفة</label>
                  <select
                    value={editing.targetAudience}
                    onChange={(e) =>
                      setEditing({ ...editing, targetAudience: e.target.value as TargetAudience })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm bg-white focus:border-[#1D6F8A] focus:outline-none"
                  >
                    <option value="shared">مشترك (الكل)</option>
                    <option value="men">رجالي</option>
                    <option value="women">نسائي</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ البداية</label>
                  <input
                    type="date"
                    value={editing.startDate}
                    onChange={(e) => setEditing({ ...editing, startDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ النهاية</label>
                  <input
                    type="date"
                    value={editing.endDate}
                    onChange={(e) => setEditing({ ...editing, endDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">القسم (اختياري)</label>
                  <select
                    value={editing.categoryId}
                    onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm bg-white focus:border-[#1D6F8A] focus:outline-none"
                  >
                    <option value="">بدون تحديد قسم</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {isRtl ? cat.nameAr : cat.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    معرّفات المنتجات (مفصولة بفاصلة)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.productIdsText}
                    onChange={(e) => setEditing({ ...editing, productIdsText: e.target.value })}
                    placeholder="prod-101, prod-102"
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-xs font-mono focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">الوصف (عربي)</label>
                <textarea
                  rows={2}
                  value={editing.descriptionAr}
                  onChange={(e) => setEditing({ ...editing, descriptionAr: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                />
              </div>

              {/* Optional offer image saved in Media tab (Offers sheet headers untouched) */}
              <div className="space-y-2 bg-[#F7FAFC] border border-[#DCE7EE] rounded-xl p-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-semibold text-[#354B5C]">
                    {isRtl ? 'صورة العرض (اختياري — تُربط عبر ورقة Media)' : 'Offer Image (Optional — stored via Media sheet)'}
                  </label>
                  <div className="flex items-center gap-3">
                    {editing.image && (
                      <button
                        type="button"
                        onClick={() => setEditing({ ...editing, image: '' })}
                        className="text-xs font-medium text-[#9E424F] hover:underline"
                      >
                        {isRtl ? 'إزالة الصورة' : 'Remove'}
                      </button>
                    )}
                    <label className={`inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D6F8A] hover:underline ${uploadingImage ? 'opacity-60 pointer-events-none' : 'cursor-pointer'}`}>
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingImage
                          ? isRtl
                            ? 'جاري الرفع...'
                            : 'Uploading...'
                          : adminAuth.status === 'authenticated'
                          ? isRtl
                            ? 'رفع إلى Google Drive'
                            : 'Upload to Drive'
                          : isRtl
                          ? 'رفع صورة محلية'
                          : 'Upload local image'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingImage}
                        onChange={(e) => void handleImageUpload(e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {editing.image ? (
                    <ProductImage
                      src={editing.image}
                      alt={editing.titleAr || 'معاينة العرض'}
                      className="w-16 h-12 rounded-lg border border-[#DCE7EE] shrink-0"
                    />
                  ) : null}
                  <input
                    type="url"
                    dir="ltr"
                    value={editing.image && !editing.image.startsWith('data:') ? editing.image : ''}
                    onChange={(e) => setEditing({ ...editing, image: e.target.value })}
                    placeholder="https://example.com/offer.jpg (optional)"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#DCE7EE] bg-white text-xs focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="bg-[#FDF9F0] border border-[#EEDAB6] rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label className="flex items-center justify-between gap-2 text-xs font-bold text-[#7D4B10] cursor-pointer">
                  <span>تفعيل نقاط الهدايا لهذا العرض</span>
                  <input
                    type="checkbox"
                    checked={editing.giftPointsEnabled}
                    onChange={(e) => setEditing({ ...editing, giftPointsEnabled: e.target.checked })}
                    className="w-4 h-4 accent-[#267E66]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#7D4B10]">عدد نقاط الهدايا</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    disabled={!editing.giftPointsEnabled}
                    value={editing.giftPointsValue}
                    onChange={(e) => setEditing({ ...editing, giftPointsValue: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#EEDAB6] bg-white text-xs tabular-nums disabled:opacity-50"
                  />
                </label>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-[#354B5C]">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="accent-[#267E66]"
                />
                <span>{isRtl ? 'عرض نشط في المتجر' : 'Active in storefront'}</span>
              </label>
            </div>

            <div className="sticky bottom-0 bg-[#F7FAFC] px-6 py-4 border-t border-[#DCE7EE] flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-white border border-[#DCE7EE] text-sm font-medium text-[#536878]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#267E66] hover:bg-[#1E6652] disabled:opacity-60 text-white text-sm font-semibold btn-press"
              >
                {saving ? (isRtl ? 'جاري الحفظ...' : 'Saving...') : isRtl ? 'حفظ العرض' : 'Save Offer'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="أرشفة العرض؟"
        message={`سيتم إخفاء العرض «${archiveTarget?.titleAr || ''}» (active = false) مع الاحتفاظ بالصف في ورقة Offers.`}
        confirmLabel="أرشفة"
        danger
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) void deleteOffer(archiveTarget.id);
          setArchiveTarget(null);
        }}
      />
    </section>
  );
}
