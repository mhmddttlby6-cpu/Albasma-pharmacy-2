import React, {useState} from 'react';
import {Edit2, Eye, EyeOff, Plus, Star, Trash2, Upload, X} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {Brand} from '../../types/pharmacy';
import {ConfirmModal} from '../../components/Shared';

export function AdminBrands() {
  const {locale, brands, products, saveBrand, deleteBrand, notify} = usePharmacy();
  const isRtl = locale === 'ar';

  const [editing, setEditing] = useState<Brand | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null);

  const countProducts = (brand: Brand) =>
    products.filter(
      (p) => p.brandId === brand.id || p.brand.toLowerCase() === brand.name.toLowerCase(),
    ).length;

  const openNew = () => {
    setEditing({
      id: `brand-${Date.now()}`,
      name: '',
      nameAr: '',
      logo: '',
      descriptionAr: '',
      descriptionEn: '',
      featured: false,
      active: true,
    });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    if (file.size > 350 * 1024) {
      notify(
        isRtl
          ? 'حجم الشعار كبير للتخزين المحلي. اختر صورة أصغر من 350 كيلوبايت.'
          : 'Logo file too large for localStorage (max 350KB).',
        'warning',
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      notify(
        isRtl
          ? 'تعذّرت قراءة شعار العلامة التجارية. تأكد من أن الملف صورة صالحة.'
          : 'Failed to read brand logo file.',
        'warning',
      );
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditing((prev) => (prev ? {...prev, logo: reader.result as string} : null));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name.trim() && !editing.nameAr.trim()) {
      notify(isRtl ? 'يرجى إدخال اسم العلامة التجارية.' : 'Brand name is required.', 'warning');
      return;
    }
    saveBrand({
      ...editing,
      name: editing.name.trim() || editing.nameAr.trim(),
      nameAr: editing.nameAr.trim() || editing.name.trim(),
      descriptionAr: editing.descriptionAr.trim(),
      descriptionEn: editing.descriptionEn.trim(),
    });
    setEditing(null);
  };

  return (
    <div className="fade-enter space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3140]">
            {isRtl ? 'العلامات التجارية والشركات المصنعة' : 'Brands & Manufacturers'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'إدارة دليل العلامات التجارية، رفع الشعارات، وتحديد العلامات المميزة بالصفحة الرئيسية.'
              : 'Manage brands directory, upload logos, and feature brands on the home page.'}
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{isRtl ? 'إضافة علامة تجارية' : 'Add Brand'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {brands.map((brand) => {
          const count = countProducts(brand);
          return (
            <div
              key={brand.id}
              className={`bg-white rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                brand.active ? 'border-[#DCE7EE]' : 'border-[#E6EDF2] opacity-75'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] flex items-center justify-center overflow-hidden shrink-0">
                  {brand.logo ? (
                    <img src={brand.logo} alt={brand.name} className="w-full h-full object-contain p-1" />
                  ) : (
                    <span className="text-sm font-bold text-[#1D6F8A]">
                      {(brand.name || brand.nameAr).slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-bold text-[#1E3140] truncate">{brand.nameAr}</h2>
                    {brand.featured && (
                      <Star className="w-3.5 h-3.5 text-[#D18B28] fill-[#D18B28] shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-[#6C808F] truncate" dir="ltr">
                    {brand.name}
                  </p>
                  <p className="text-[11px] text-[#536878] mt-1 tabular-nums">
                    {count} {isRtl ? 'منتج مرتبط' : 'linked products'}
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#6C808F] line-clamp-2 min-h-[2rem]">
                {brand.descriptionAr || (isRtl ? 'بدون وصف إضافي' : 'No description')}
              </p>

              <div className="pt-3 border-t border-[#EDF3F7] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => saveBrand({...brand, featured: !brand.featured})}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                    brand.featured
                      ? 'bg-[#FDF4E6] text-[#8C5B12]'
                      : 'bg-[#F7FAFC] text-[#6C808F] hover:bg-[#EDF5F9]'
                  }`}
                >
                  <Star className={`w-3 h-3 ${brand.featured ? 'fill-current' : ''}`} />
                  <span>{brand.featured ? (isRtl ? 'مميزة' : 'Featured') : isRtl ? 'تمييز' : 'Feature'}</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => saveBrand({...brand, active: !brand.active})}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9]"
                    aria-label={brand.active ? 'إخفاء' : 'إظهار'}
                  >
                    {brand.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing({...brand})}
                    className="p-1.5 rounded-lg text-[#1D6F8A] hover:bg-[#E5F1F6]"
                    aria-label="تعديل"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(brand)}
                    className="p-1.5 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                    aria-label="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="animate-modal-pop bg-white rounded-2xl border border-[#DCE7EE] max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="px-6 py-4 border-b border-[#DCE7EE] flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#1E3140]">
                {brands.some((b) => b.id === editing.id)
                  ? isRtl
                    ? 'تعديل العلامة التجارية'
                    : 'Edit Brand'
                  : isRtl
                  ? 'إضافة علامة تجارية جديدة'
                  : 'New Brand'}
              </h2>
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">الاسم (بالعربية) *</label>
                  <input
                    type="text"
                    value={editing.nameAr}
                    onChange={(e) => setEditing({...editing, nameAr: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">Brand Name (English) *</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.name}
                    onChange={(e) => setEditing({...editing, name: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#354B5C]">شعار العلامة التجارية</label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D6F8A] cursor-pointer hover:underline">
                    <Upload className="w-3.5 h-3.5" />
                    <span>رفع شعار محلي</span>
                    <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                  </label>
                </div>
                {editing.logo ? (
                  <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE]">
                    <img src={editing.logo} alt="logo" className="w-12 h-12 object-contain bg-white rounded-lg border border-[#DCE7EE] p-1" />
                    <button
                      type="button"
                      onClick={() => setEditing({...editing, logo: ''})}
                      className="text-xs text-[#9E424F] hover:underline"
                    >
                      إزالة الشعار
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-[#879AA8] bg-[#F7FAFC] p-3 rounded-xl border border-dashed border-[#C3D5E0]">
                    سيظهر رمز نصي أنيق تلقائياً حتى يتم رفع صورة شعار.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">وصف مختصر (عربي)</label>
                <textarea
                  rows={2}
                  value={editing.descriptionAr}
                  onChange={(e) => setEditing({...editing, descriptionAr: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-5 text-sm text-[#354B5C]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.active}
                    onChange={(e) => setEditing({...editing, active: e.target.checked})}
                    className="accent-[#267E66]"
                  />
                  <span>نشطة في المتجر</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.featured}
                    onChange={(e) => setEditing({...editing, featured: e.target.checked})}
                    className="accent-[#1D6F8A]"
                  />
                  <span>عرض في العلامات المميزة</span>
                </label>
              </div>
            </div>

            <div className="bg-[#F7FAFC] px-6 py-4 border-t border-[#DCE7EE] flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-white border border-[#DCE7EE] text-sm font-medium text-[#536878]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press"
              >
                حفظ العلامة
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف العلامة التجارية؟"
        message={`هل تريد حذف «${deleteTarget?.nameAr || ''}» من دليل العلامات التجارية؟`}
        confirmLabel="حذف"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteBrand(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
