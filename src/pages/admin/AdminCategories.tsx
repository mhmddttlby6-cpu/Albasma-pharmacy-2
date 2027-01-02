import React, {useMemo, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit2,
  Eye,
  EyeOff,
  FolderPlus,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {IMAGE_PRESETS} from '../../data/seedData';
import {Category, Subcategory, TargetAudience} from '../../types/pharmacy';
import {AUDIENCE_LABELS} from '../../utils/arabicSearch';
import {LOCAL_ONLY_CATEGORY_FIELDS} from '../../services/adminApi';
import {CategoryIcon, CategoryImage, ConfirmModal} from '../../components/Shared';
import {SubcategoriesSheetPanel} from '../../components/admin/SubcategoriesSheetPanel';

const ICON_OPTIONS = [
  'Pill',
  'Sparkles',
  'Droplets',
  'Smile',
  'Wind',
  'Baby',
  'Stethoscope',
  'Bandage',
  'Activity',
  'Leaf',
  'Package',
];

export function AdminCategories() {
  const {
    locale,
    categories,
    products,
    adminAuth,
    categoryMeta,
    uploadMediaAsset,
    saveCategory,
    saveCategoryMeta,
    deleteCategory,
    reorderCategories,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => (a.order || 0) - (b.order || 0)),
    [categories],
  );

  const [editing, setEditing] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingSubId, setUploadingSubId] = useState<string | null>(null);
  const [newSubAr, setNewSubAr] = useState('');
  const [newSubEn, setNewSubEn] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  const countProductsInCat = (catId: string) =>
    products.filter((p) => p.categoryId === catId || p.extraCategoryIds?.includes(catId)).length;

  const openNewCategory = () => {
    setEditing({
      id: `cat-${Date.now()}`,
      slug: `category-${Date.now().toString().slice(-4)}`,
      nameAr: '',
      nameEn: '',
      descriptionAr: '',
      descriptionEn: '',
      subcategories: [],
      iconName: 'Package',
      image: '',
      accentTone: 'blue',
      targetAudience: 'shared',
      order: sortedCategories.length + 1,
      active: true,
    });
    setNewSubAr('');
    setNewSubEn('');
  };

  const openEditCategory = (cat: Category) => {
    setEditing({
      ...cat,
      subcategories: cat.subcategories.map((s) => ({...s})),
    });
    setNewSubAr('');
    setNewSubEn('');
  };

  const moveCategory = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= sortedCategories.length) return;
    const next = [...sortedCategories];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    reorderCategories(next);
    notify(isRtl ? 'تم تحديث ترتيب الأقسام.' : 'Category order updated.', 'info');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editing) return;

    if (adminAuth.status === 'authenticated') {
      setUploadingImage(true);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'category',
        entityId: editing.id,
        sortOrder: 0,
      });
      setUploadingImage(false);
      if (uploaded?.imageUrl) {
        setEditing((prev) => (prev ? {...prev, image: uploaded.imageUrl} : null));
      }
      return;
    }

    if (file.size > 500 * 1024) {
      notify(
        isRtl
          ? 'حجم الصورة كبير للتخزين المحلي. اختر صورة أقل من 500 كيلوبايت.'
          : 'Image too large for localStorage (max 500KB).',
        'warning',
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      notify(
        isRtl
          ? 'تعذّرت قراءة صورة القسم. تأكد من أن الملف صورة صالحة.'
          : 'Failed to read category image file.',
        'warning',
      );
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditing((prev) => (prev ? {...prev, image: reader.result as string} : null));
      }
    };
    reader.readAsDataURL(file);
  };

  const addSubcategory = () => {
    if (!editing) return;
    const ar = newSubAr.trim();
    if (!ar) {
      notify(isRtl ? 'أدخل اسم القسم الفرعي أولاً.' : 'Enter subcategory name first.', 'warning');
      return;
    }
    const sub: Subcategory = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      nameAr: ar,
      nameEn: newSubEn.trim() || ar,
      active: true,
    };
    setEditing({...editing, subcategories: [...editing.subcategories, sub]});
    setNewSubAr('');
    setNewSubEn('');
  };

  const updateSub = (subId: string, patch: Partial<Subcategory>) => {
    if (!editing) return;
    setEditing({
      ...editing,
      subcategories: editing.subcategories.map((s) => (s.id === subId ? {...s, ...patch} : s)),
    });
  };

  const removeSub = (subId: string) => {
    if (!editing) return;
    setEditing({
      ...editing,
      subcategories: editing.subcategories.filter((s) => s.id !== subId),
    });
  };

  const handleSubImageUpload = async (subId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editing) return;
    if (adminAuth.status === 'authenticated') {
      setUploadingSubId(subId);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'category',
        entityId: subId,
        sortOrder: 0,
      });
      setUploadingSubId(null);
      if (uploaded?.imageUrl) {
        updateSub(subId, {image: uploaded.imageUrl});
      }
      return;
    }
    if (file.size > 400 * 1024) {
      notify(
        isRtl ? 'حجم الصورة كبير للتخزين المحلي. اختر صورة أصغر من 400 كيلوبايت.' : 'Image too large for local storage.',
        'warning',
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSub(subId, {image: reader.result});
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.nameAr.trim()) {
      notify(isRtl ? 'يرجى إدخال اسم القسم بالعربية.' : 'Arabic category name is required.', 'warning');
      return;
    }
    setSaving(true);
    const cleanCat: Category = {
      ...editing,
      nameAr: editing.nameAr.trim(),
      nameEn: editing.nameEn.trim() || editing.nameAr.trim(),
      slug: editing.slug.trim() || editing.id,
      descriptionAr: editing.descriptionAr.trim(),
      descriptionEn: editing.descriptionEn.trim(),
      image: (editing.image || '').trim(),
    };
    const ok = await saveCategory(cleanCat);
    if (ok) {
      const subsMeta: Record<string, {nameAr?: string; nameEn?: string; image?: string; active?: boolean}> = {};
      for (const s of cleanCat.subcategories) {
        subsMeta[s.id] = {
          nameAr: s.nameAr,
          nameEn: s.nameEn,
          ...(s.image && !s.image.startsWith('data:') ? {image: s.image} : {}),
          active: s.active !== false,
        };
      }
      await saveCategoryMeta({
        ...categoryMeta,
        [cleanCat.id]: {
          ...(cleanCat.image && !cleanCat.image.startsWith('data:') ? {image: cleanCat.image} : {}),
          descriptionAr: cleanCat.descriptionAr,
          descriptionEn: cleanCat.descriptionEn,
          subcategories: subsMeta,
        },
      });
    }
    setSaving(false);
    if (ok) setEditing(null);
  };

  return (
    <div className="fade-enter space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3140]">
            {isRtl ? 'الأقسام والأقسام الفرعية' : 'Categories & Subcategories'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? `تُزامَن الأعمدة الـ 5 الأساسية (id, name, description, imageUrl, active). حقول محلية فقط: ${LOCAL_ONLY_CATEGORY_FIELDS.join(' · ')}`
              : `Syncs 5 core columns. Frontend-only fields: ${LOCAL_ONLY_CATEGORY_FIELDS.join(' · ')}`}
          </p>
        </div>
        <button
          type="button"
          onClick={openNewCategory}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press whitespace-nowrap"
        >
          <FolderPlus className="w-4 h-4" />
          <span>{isRtl ? 'إضافة قسم رئيسي' : 'Add Category'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {sortedCategories.map((cat, idx) => {
          const count = countProductsInCat(cat.id);
          return (
            <div
              key={cat.id}
              className={`bg-white rounded-2xl border p-4 sm:p-5 transition-colors ${
                cat.active ? 'border-[#DCE7EE]' : 'border-[#E6EDF2] opacity-75'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <CategoryImage
                    src={cat.image}
                    alt={isRtl ? cat.nameAr : cat.nameEn}
                    iconName={cat.iconName}
                    accentTone={cat.accentTone}
                    className="w-12 h-12 rounded-xl shrink-0 border border-[#DCE7EE]"
                    iconClassName="w-5 h-5"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg ${
                          cat.accentTone === 'mint'
                            ? 'bg-[#E6F4EF] text-[#267E66]'
                            : 'bg-[#EDF5F9] text-[#1D6F8A]'
                        }`}
                      >
                        <CategoryIcon name={cat.iconName} className="w-3.5 h-3.5" />
                      </span>
                      <h2 className="font-bold text-[#1E3140]">{isRtl ? cat.nameAr : cat.nameEn}</h2>
                      <span className="text-xs text-[#6C808F] tabular-nums">
                        ({count} {isRtl ? 'منتج' : 'items'})
                      </span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#EDF5F9] text-[#1D6F8A]">
                        {AUDIENCE_LABELS[cat.targetAudience || 'shared'].ar}
                      </span>
                      {!cat.active && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#EDF3F7] text-[#6C808F]">
                          {isRtl ? 'مخفي' : 'Hidden'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6C808F] mt-1 line-clamp-1">
                      {cat.descriptionAr || (isRtl ? 'بدون وصف إضافي' : 'No description')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveCategory(idx, -1)}
                    className="p-2 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    aria-label="نقل للأعلى"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sortedCategories.length - 1}
                    onClick={() => moveCategory(idx, 1)}
                    className="p-2 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    aria-label="نقل للأسفل"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => saveCategory({...cat, active: !cat.active})}
                    className={`p-2 rounded-lg ${
                      cat.active
                        ? 'text-[#267E66] hover:bg-[#E6F4EF]'
                        : 'text-[#6C808F] hover:bg-[#EDF5F9]'
                    }`}
                    aria-label={cat.active ? 'إخفاء القسم' : 'إظهار القسم'}
                  >
                    {cat.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditCategory(cat)}
                    className="p-2 rounded-lg text-[#1D6F8A] hover:bg-[#E5F1F6]"
                    aria-label="تعديل القسم"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(cat)}
                    className="p-2 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                    aria-label="حذف القسم"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {cat.subcategories.length > 0 && (
                <div className="mt-3.5 pt-3 border-t border-[#EDF3F7] flex flex-wrap gap-1.5">
                  {cat.subcategories.map((sub) => (
                    <span
                      key={sub.id}
                      className={`text-[11px] px-2.5 py-1 rounded-lg border ${
                        sub.active === false
                          ? 'bg-[#F7FAFC] text-[#879AA8] border-[#E6EDF2] line-through'
                          : 'bg-[#F7FAFC] text-[#354B5C] border-[#DCE7EE]'
                      }`}
                    >
                      {isRtl ? sub.nameAr : sub.nameEn}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Independent Subcategories Google Sheet manager */}
      <SubcategoriesSheetPanel />

      {/* Category Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="animate-modal-pop bg-white rounded-2xl border border-[#DCE7EE] max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-[#DCE7EE] flex items-center justify-between z-10">
              <h2 className="text-lg font-bold text-[#1E3140]">
                {categories.some((c) => c.id === editing.id)
                  ? isRtl
                    ? 'تعديل القسم وفروعه'
                    : 'Edit Category'
                  : isRtl
                  ? 'إضافة قسم جديد'
                  : 'New Category'}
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

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">اسم القسم (عربي) *</label>
                  <input
                    type="text"
                    value={editing.nameAr}
                    onChange={(e) => setEditing({...editing, nameAr: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">Category Name (English)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.nameEn}
                    onChange={(e) => setEditing({...editing, nameEn: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">الوصف المختصر (عربي)</label>
                  <input
                    type="text"
                    value={editing.descriptionAr}
                    onChange={(e) => setEditing({...editing, descriptionAr: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm focus:border-[#1D6F8A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">السمة اللونية</label>
                  <select
                    value={editing.accentTone}
                    onChange={(e) =>
                      setEditing({...editing, accentTone: e.target.value as 'blue' | 'mint'})
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  >
                    <option value="blue">{isRtl ? 'أزرق طبي فاتح' : 'Light Medical Blue'}</option>
                    <option value="mint">{isRtl ? 'أخضر نعناعي هادئ' : 'Soft Mint Green'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">الفئة المستهدفة (رجال / نساء / مشترك)</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['shared', 'men', 'women'] as TargetAudience[]).map((aud) => (
                    <button
                      key={aud}
                      type="button"
                      onClick={() => setEditing({...editing, targetAudience: aud})}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                        (editing.targetAudience || 'shared') === aud
                          ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                          : 'bg-[#F7FAFC] text-[#536878] border-[#DCE7EE]'
                      }`}
                    >
                      {AUDIENCE_LABELS[aud].ar}
                    </button>
                  ))}
                </div>
              </div>

              {/* Icon picker */}
              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-2">أيقونة القسم</label>
                <div className="flex flex-wrap gap-2">
                  {ICON_OPTIONS.map((iconName) => (
                    <button
                      key={iconName}
                      type="button"
                      onClick={() => setEditing({...editing, iconName})}
                      className={`p-2.5 rounded-xl border transition-colors ${
                        editing.iconName === iconName
                          ? 'bg-[#E5F1F6] border-[#1D6F8A] text-[#1D6F8A]'
                          : 'bg-[#F7FAFC] border-[#DCE7EE] text-[#536878] hover:border-[#C3D5E0]'
                      }`}
                      title={iconName}
                    >
                      <CategoryIcon name={iconName} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Image picker / upload (optional) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                  <label className="text-xs font-semibold text-[#354B5C]">
                    {isRtl ? 'صورة القسم (اختياري)' : 'Category Image (Optional)'}
                  </label>
                  <div className="flex items-center gap-3">
                    {editing.image && (
                      <button
                        type="button"
                        onClick={() => setEditing({...editing, image: ''})}
                        className="text-xs font-medium text-[#9E424F] hover:underline"
                      >
                        {isRtl ? 'إزالة الصورة' : 'Remove image'}
                      </button>
                    )}
                    <label className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#1D6F8A] hover:underline ${uploadingImage ? 'opacity-60 pointer-events-none' : 'cursor-pointer'}`}>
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
                <div className="flex items-center gap-3 mb-2">
                  <CategoryImage
                    src={editing.image}
                    alt={editing.nameAr || (isRtl ? 'معاينة القسم' : 'Category preview')}
                    iconName={editing.iconName}
                    accentTone={editing.accentTone}
                    className="w-12 h-12 rounded-xl shrink-0 border border-[#DCE7EE]"
                    iconClassName="w-5 h-5"
                  />
                  <div className="flex-1 min-w-0">
                    <input
                      type="url"
                      dir="ltr"
                      value={editing.image && !editing.image.startsWith('data:') ? editing.image : ''}
                      onChange={(e) => setEditing({...editing, image: e.target.value})}
                      placeholder={
                        isRtl
                          ? 'https://example.com/category.jpg (اختياري)'
                          : 'https://example.com/category.jpg (optional)'
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-xs focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
                    />
                    <p className="text-[11px] text-[#6C808F] mt-1">
                      {isRtl
                        ? 'عند ترك حقل الصورة فارغاً، تُعرض أيقونة القسم الافتراضية تلقائياً.'
                        : 'If left empty, the category icon placeholder is shown automatically.'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setEditing({...editing, image: preset.url})}
                      className={`aspect-[4/3] rounded-lg overflow-hidden border-2 ${
                        editing.image === preset.url ? 'border-[#1D6F8A]' : 'border-transparent'
                      }`}
                    >
                      <img src={preset.url} alt={preset.labelAr} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Subcategories editor */}
              <div className="pt-3 border-t border-[#EDF3F7] space-y-3">
                <label className="block text-xs font-semibold text-[#354B5C]">
                  الأقسام الفرعية ({editing.subcategories.length})
                </label>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newSubAr}
                    onChange={(e) => setNewSubAr(e.target.value)}
                    placeholder="اسم القسم الفرعي (عربي)"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={newSubEn}
                    onChange={(e) => setNewSubEn(e.target.value)}
                    placeholder="Subcategory (English)"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                  <button
                    type="button"
                    onClick={addSubcategory}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E6F4EF] hover:bg-[#D5ECE4] text-[#1E6652] text-xs font-semibold whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pe-1">
                  {editing.subcategories.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-[#F7FAFC] border border-[#EDF3F7] rounded-xl p-2"
                    >
                      <label
                        className={`relative w-11 h-11 rounded-lg overflow-hidden border border-[#DCE7EE] shrink-0 ${
                          uploadingSubId === sub.id ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                        }`}
                        title={isRtl ? 'رفع صورة القسم الفرعي' : 'Upload subcategory image'}
                      >
                        <CategoryImage
                          src={sub.image}
                          alt={sub.nameAr}
                          iconName={sub.iconName || editing.iconName}
                          accentTone={editing.accentTone}
                          className="w-full h-full"
                          iconClassName="w-4 h-4"
                        />
                        <span className="absolute inset-x-0 bottom-0 bg-[#0F2433]/65 text-white text-[9px] text-center py-0.5 leading-none">
                          {uploadingSubId === sub.id ? '...' : isRtl ? 'صورة' : 'Img'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={uploadingSubId === sub.id}
                          onChange={(e) => void handleSubImageUpload(sub.id, e)}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="text"
                        value={sub.nameAr}
                        onChange={(e) => updateSub(sub.id, {nameAr: e.target.value})}
                        className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-lg border border-[#DCE7EE] bg-white text-xs"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={sub.nameEn}
                        onChange={(e) => updateSub(sub.id, {nameEn: e.target.value})}
                        className="flex-1 min-w-[110px] px-2.5 py-1.5 rounded-lg border border-[#DCE7EE] bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => updateSub(sub.id, {active: sub.active === false})}
                        className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9]"
                        title={sub.active === false ? 'إظهار' : 'إخفاء'}
                      >
                        {sub.active === false ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSub(sub.id)}
                        className="p-1.5 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                        title="حذف الفرع"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {editing.subcategories.length === 0 && (
                    <p className="text-xs text-[#879AA8] text-center py-3">
                      لا توجد أقسام فرعية مضافة بعد.
                    </p>
                  )}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-[#354B5C]">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({...editing, active: e.target.checked})}
                  className="accent-[#267E66]"
                />
                <span>{isRtl ? 'إظهار هذا القسم للعملاء في المتجر' : 'Visible in storefront'}</span>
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
                className="px-5 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] disabled:opacity-60 text-white text-sm font-semibold btn-press"
              >
                {saving ? (isRtl ? 'جاري الحفظ...' : 'Saving...') : isRtl ? 'حفظ القسم' : 'Save Category'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="أرشفة القسم؟"
        message={`سيتم إخفاء قسم «${deleteTarget?.nameAr || ''}» (active = false) مع الاحتفاظ بالصف في Google Sheets. يمنع النظام الأرشفة إذا كانت هناك منتجات نشطة مرتبطة به.`}
        confirmLabel="أرشفة"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void deleteCategory(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
