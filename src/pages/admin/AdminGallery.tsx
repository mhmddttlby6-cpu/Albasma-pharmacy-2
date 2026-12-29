import React, {useMemo, useState} from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  ImagePlus,
  Images,
  Pencil,
  Save,
  Upload,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {GALLERY_CATEGORY_LABELS, IMAGE_PRESETS} from '../../data/seedData';
import {GalleryCategory, GalleryItem} from '../../types/pharmacy';
import {ProductImage} from '../../components/Shared';

type FilterTab = 'active' | 'hidden' | 'archived' | 'all';

interface GalleryDraft {
  id: string;
  isNew: boolean;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  imageUrl: string;
  category: GalleryCategory;
  order: number;
  visible: boolean;
  archived: boolean;
  mediaId?: string;
}

const CATEGORY_KEYS = Object.keys(GALLERY_CATEGORY_LABELS) as GalleryCategory[];

function makeEmptyDraft(nextOrder: number): GalleryDraft {
  return {
    id: `gal-${Date.now()}`,
    isNew: true,
    titleAr: '',
    titleEn: '',
    descriptionAr: '',
    descriptionEn: '',
    imageUrl: '',
    category: 'interior',
    order: nextOrder,
    visible: true,
    archived: false,
  };
}

export function AdminGallery() {
  const {
    locale,
    galleryItems,
    adminAuth,
    remoteSync,
    uploadMediaAsset,
    saveGalleryItem,
    reorderGalleryItems,
    toggleGalleryItemVisible,
    archiveGalleryItem,
    restoreGalleryItem,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [filter, setFilter] = useState<FilterTab>('active');
  const [draft, setDraft] = useState<GalleryDraft | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const sortedAll = useMemo(
    () => [...galleryItems].sort((a, b) => (a.order || 0) - (b.order || 0)),
    [galleryItems],
  );

  const counts = useMemo(() => {
    const active = sortedAll.filter((g) => !g.archived && g.visible).length;
    const hidden = sortedAll.filter((g) => !g.archived && !g.visible).length;
    const archived = sortedAll.filter((g) => g.archived).length;
    return {active, hidden, archived, all: sortedAll.length};
  }, [sortedAll]);

  const filteredItems = useMemo(() => {
    if (filter === 'active') return sortedAll.filter((g) => !g.archived && g.visible);
    if (filter === 'hidden') return sortedAll.filter((g) => !g.archived && !g.visible);
    if (filter === 'archived') return sortedAll.filter((g) => g.archived);
    return sortedAll;
  }, [sortedAll, filter]);

  const openNew = () => {
    setFormError('');
    setDraft(makeEmptyDraft(sortedAll.length + 1));
  };

  const openEdit = (item: GalleryItem) => {
    setFormError('');
    setDraft({
      id: item.id,
      isNew: false,
      titleAr: item.titleAr,
      titleEn: item.titleEn || '',
      descriptionAr: item.descriptionAr || '',
      descriptionEn: item.descriptionEn || '',
      imageUrl: item.imageUrl,
      category: item.category,
      order: item.order,
      visible: item.visible,
      archived: item.archived,
      mediaId: item.mediaId,
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !draft) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      notify(
        isRtl
          ? 'صيغة الصورة غير مدعومة. استخدم JPEG أو PNG أو WebP فقط.'
          : 'Unsupported image type. Use JPEG, PNG, or WebP only.',
        'warning',
      );
      return;
    }

    if (adminAuth.status === 'authenticated') {
      setUploading(true);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'banner',
        entityId: draft.id,
        sortOrder: draft.order,
        maxDimension: 1200,
      });
      setUploading(false);
      if (uploaded?.imageUrl) {
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                imageUrl: uploaded.imageUrl,
                mediaId: uploaded.id,
              }
            : prev,
        );
        setFormError('');
      }
      return;
    }

    if (file.size > 700 * 1024) {
      notify(
        isRtl
          ? 'حجم الصورة كبير للتخزين المحلي (الحد الأقصى 700 كيلوبايت). عند الاتصال بلوحة الإدارة تُرفع الصور المضغوطة تلقائياً إلى Google Drive.'
          : 'Image is too large for localStorage (max 700KB).',
        'warning',
      );
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      notify(isRtl ? 'تعذّرت قراءة ملف الصورة.' : 'Failed to read image file.', 'warning');
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => (prev ? {...prev, imageUrl: reader.result as string} : prev));
        setFormError('');
        notify(
          isRtl
            ? 'تم تحميل معاينة الصورة. اضغط حفظ لإضافتها إلى المعرض.'
            : 'Preview loaded. Click Save to add it to the gallery.',
          'info',
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (!draft.titleAr.trim()) {
      setFormError(isRtl ? 'يرجى إدخال عنوان عربي للصورة.' : 'Please enter an Arabic title.');
      return;
    }
    if (!draft.imageUrl.trim()) {
      setFormError(isRtl ? 'يرجى رفع صورة أو اختيار رابط HTTPS أو صورة جاهزة.' : 'Please upload or select an image.');
      return;
    }
    if (adminAuth.status === 'authenticated' && draft.imageUrl.startsWith('data:')) {
      setFormError(
        isRtl
          ? 'صور data URL لا تُزامَن مركزياً. استخدم زر الرفع إلى Google Drive أو أدخل رابط HTTPS.'
          : 'Data URLs cannot sync centrally. Upload to Google Drive or enter an HTTPS URL.',
      );
      return;
    }
    if (
      !draft.imageUrl.startsWith('https://') &&
      !draft.imageUrl.startsWith('/') &&
      !draft.imageUrl.startsWith('data:image/')
    ) {
      setFormError(
        isRtl ? 'استخدم رابط HTTPS آمن أو ارفع صورة مباشرة.' : 'Use a safe HTTPS URL or upload a file.',
      );
      return;
    }

    setSaving(true);
    const ok = await saveGalleryItem({
      id: draft.id,
      titleAr: draft.titleAr.trim(),
      titleEn: draft.titleEn.trim(),
      descriptionAr: draft.descriptionAr.trim(),
      descriptionEn: draft.descriptionEn.trim(),
      imageUrl: draft.imageUrl.trim(),
      category: draft.category,
      order: draft.order,
      visible: draft.visible,
      archived: draft.archived,
      mediaId: draft.mediaId,
    });
    setSaving(false);
    if (ok) {
      setDraft(null);
      setFormError('');
    }
  };

  const moveItemByDelta = (id: string, delta: -1 | 1) => {
    const idx = sortedAll.findIndex((g) => g.id === id);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= sortedAll.length) return;
    const next = [...sortedAll];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    void reorderGalleryItems(next);
  };

  const handleDropOnItem = (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const fromIdx = sortedAll.findIndex((g) => g.id === draggedId);
    const toIdx = sortedAll.findIndex((g) => g.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const next = [...sortedAll];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    void reorderGalleryItems(next);
    setDraggedId(null);
    setDragOverId(null);
  };

  const tabs: {id: FilterTab; label: string; count: number}[] = [
    {id: 'active', label: isRtl ? 'المعروضة بالرئيسية' : 'Visible', count: counts.active},
    {id: 'hidden', label: isRtl ? 'مخفية' : 'Hidden', count: counts.hidden},
    {id: 'archived', label: isRtl ? 'مؤرشفة' : 'Archived', count: counts.archived},
    {id: 'all', label: isRtl ? 'الكل' : 'All', count: counts.all},
  ];

  return (
    <div className="fade-enter space-y-6 max-w-6xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3140]">
            {isRtl ? 'إدارة معرض صور الصيدلية' : 'Pharmacy Photo Gallery'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'أضف صور المرافق والخدمات والعروض ورتبها بالسحب والإفلات لتظهر أسفل الصورة الرئيسية.'
              : 'Upload, describe, toggle, and reorder photos shown directly below the homepage hero image.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="btn-press inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-bold whitespace-nowrap shrink-0"
        >
          <ImagePlus className="w-4 h-4" />
          <span>{isRtl ? 'إضافة صورة جديدة' : 'Add Photo'}</span>
        </button>
      </div>

      {/* Sync scope notice */}
      <div className="p-3.5 rounded-xl bg-[#EDF5F9] border border-[#D3E5EF] text-xs text-[#1E4B61]">
        {adminAuth.status === 'authenticated'
          ? remoteSync.gallerySyncedFromRemote
            ? isRtl
              ? 'مزامنة مركزية مفعّلة: الصور تُحفظ في Google Drive، والعناوين والأوصاف والترتيب وحالة الإظهار/الأرشفة تُحفظ في صف galleryItems داخل ورقة Settings الحالية (دون تعديل أي أعمدة) وتظهر لجميع الزوار عبر كل الأجهزة.'
              : 'Central sync active: images store in Google Drive and titles, descriptions, ordering, and visibility persist in the Settings sheet (galleryItems) across all devices.'
            : isRtl
            ? 'سيتم حفظ بيانات المعرض في صف galleryItems داخل ورقة Settings عند أول تعديل (دون تغيير أي أعمدة). لإظهارها للزوار غير المسجلين على كل الأجهزة، تأكد من وجود galleryItems: true داخل PUBLIC_SETTING_KEYS في مشروع Apps Script المباشر.'
            : 'Gallery metadata writes to the Settings sheet (galleryItems) on save. Ensure galleryItems: true is deployed in Apps Script PUBLIC_SETTING_KEYS for public visitors across devices.'
          : isRtl
          ? 'الوضع المحلي: تُحفظ الصور والإعدادات داخل متصفحك فقط. عند تسجيل الدخول إلى الإدارة مع ربط Cloudflare Worker تُرفع الصور إلى Google Drive وتُزامَن بيانات المعرض مركزياً في Google Sheets.'
          : 'Local mode: stored in browser only. Authenticated Worker mode uploads images to Google Drive and syncs metadata centrally in Google Sheets.'}
      </div>

      {/* Editor Modal / Inline Form */}
      {draft && (
        <form
          onSubmit={(e) => void handleSaveDraft(e)}
          className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EDF3F7]">
            <h2 className="text-base font-bold text-[#1E3140]">
              {draft.isNew
                ? isRtl
                  ? 'إضافة صورة جديدة للمعرض'
                  : 'Add Gallery Photo'
                : isRtl
                ? 'تعديل بيانات الصورة'
                : 'Edit Gallery Photo'}
            </h2>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#536878] hover:bg-[#EDF5F9]"
              aria-label={isRtl ? 'إغلاق النموذج' : 'Close form'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Preview & Upload */}
            <div className="lg:col-span-5 space-y-3">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[#DCE7EE] bg-[#EDF5F9] flex items-center justify-center">
                {draft.imageUrl ? (
                  <ProductImage
                    src={draft.imageUrl}
                    alt={draft.titleAr || 'معاينة'}
                    className="w-full h-full"
                  />
                ) : (
                  <div className="text-center text-[#6C808F] p-4 space-y-1.5">
                    <Images className="w-8 h-8 mx-auto opacity-60" strokeWidth={1.5} />
                    <p className="text-xs font-medium">
                      {isRtl ? 'معاينة الصورة قبل الحفظ' : 'Live preview before saving'}
                    </p>
                  </div>
                )}
              </div>

              <label
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#1D6F8A] bg-[#EDF5F9] hover:bg-[#DCECF4] text-[#1D6F8A] text-sm font-bold btn-press ${
                  uploading ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>
                  {uploading
                    ? isRtl
                      ? 'جاري الرفع إلى Drive...'
                      : 'Uploading to Drive...'
                    : isRtl
                    ? 'رفع صورة (JPEG / PNG / WebP)'
                    : 'Upload Image (JPEG / PNG / WebP)'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={(e) => void handleFileUpload(e)}
                  className="hidden"
                />
              </label>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                  {isRtl ? 'أو رابط صورة مباشر (HTTPS)' : 'Or direct HTTPS image URL'}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={draft.imageUrl.startsWith('data:') ? '' : draft.imageUrl}
                  onChange={(e) => {
                    setDraft({...draft, imageUrl: e.target.value});
                    setFormError('');
                  }}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-[#354B5C] mb-1.5">
                  {isRtl ? 'أو اختر من الصور الجاهزة:' : 'Or pick a bundled photo:'}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setDraft({...draft, imageUrl: preset.url});
                        setFormError('');
                      }}
                      className={`rounded-lg overflow-hidden border-2 transition-colors aspect-[4/3] ${
                        draft.imageUrl === preset.url
                          ? 'border-[#1D6F8A]'
                          : 'border-transparent hover:border-[#B6CEDB]'
                      }`}
                      title={preset.labelAr}
                    >
                      <img
                        src={preset.url}
                        alt={preset.labelAr}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Metadata Fields */}
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    {isRtl ? 'عنوان الصورة (عربي) *' : 'Title (Arabic) *'}
                  </label>
                  <input
                    type="text"
                    value={draft.titleAr}
                    onChange={(e) => {
                      setDraft({...draft, titleAr: e.target.value});
                      setFormError('');
                    }}
                    placeholder={isRtl ? 'مثال: ركن العناية بالبشرة' : 'e.g. Skincare Corner'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    Title (English)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.titleEn}
                    onChange={(e) => setDraft({...draft, titleEn: e.target.value})}
                    placeholder="Optional English title"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    {isRtl ? 'التصنيف' : 'Category'}
                  </label>
                  <select
                    value={draft.category}
                    onChange={(e) =>
                      setDraft({...draft, category: e.target.value as GalleryCategory})
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                  >
                    {CATEGORY_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {isRtl ? GALLERY_CATEGORY_LABELS[key].ar : GALLERY_CATEGORY_LABELS[key].en}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#1E3140] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.visible}
                      onChange={(e) =>
                        setDraft({...draft, visible: e.target.checked, archived: false})
                      }
                      className="w-4 h-4 accent-[#1D6F8A]"
                    />
                    <span>{isRtl ? 'عرض الصورة في الصفحة الرئيسية' : 'Show on homepage'}</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                  {isRtl ? 'وصف مختصر (عربي — اختياري)' : 'Short Description (Arabic — optional)'}
                </label>
                <textarea
                  rows={2}
                  value={draft.descriptionAr}
                  onChange={(e) => setDraft({...draft, descriptionAr: e.target.value})}
                  placeholder={isRtl ? 'وصف قصير يظهر أسفل الصورة وفي نافذة التكبير' : 'Short caption'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                  Short Description (English — optional)
                </label>
                <textarea
                  rows={2}
                  dir="ltr"
                  value={draft.descriptionEn}
                  onChange={(e) => setDraft({...draft, descriptionEn: e.target.value})}
                  placeholder="Optional English caption"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                />
              </div>

              {formError && (
                <p className="text-xs font-semibold text-[#9E424F] bg-[#FBEFF1] px-3 py-2 rounded-lg">
                  {formError}
                </p>
              )}

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={uploading || saving}
                  className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-bold disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {saving
                      ? isRtl
                        ? 'جاري الحفظ والمزامنة...'
                        : 'Saving...'
                      : isRtl
                      ? 'حفظ الصورة'
                      : 'Save Photo'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="btn-press px-4 py-2.5 rounded-xl border border-[#DCE7EE] bg-white text-[#536878] text-sm font-semibold"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#DCE7EE] pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors tabular-nums ${
              filter === tab.id
                ? 'bg-[#1D6F8A] text-white'
                : 'bg-white border border-[#DCE7EE] text-[#536878] hover:bg-[#EDF5F9]'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* Gallery Items List */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-12 text-center space-y-2">
          <Images className="w-10 h-10 text-[#6C808F] mx-auto opacity-60" strokeWidth={1.5} />
          <p className="text-sm font-bold text-[#1E3140]">
            {isRtl ? 'لا توجد صور في هذا التصنيف حالياً' : 'No photos in this view'}
          </p>
          <p className="text-xs text-[#6C808F]">
            {isRtl
              ? 'يمكنك إضافة صور جديدة للمعرض في أي وقت دون أي تأثير على الصفحة الرئيسية.'
              : 'Add new photos whenever ready — an empty gallery hides cleanly on the homepage.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const fullIdx = sortedAll.findIndex((g) => g.id === item.id);
            const catLabel = GALLERY_CATEGORY_LABELS[item.category]
              ? isRtl
                ? GALLERY_CATEGORY_LABELS[item.category].ar
                : GALLERY_CATEGORY_LABELS[item.category].en
              : item.category;

            return (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDraggedId(item.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverId(item.id);
                }}
                onDragLeave={() => setDragOverId(null)}
                onDrop={() => handleDropOnItem(item.id)}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                className={`bg-white rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-4 transition-colors ${
                  dragOverId === item.id
                    ? 'border-[#1D6F8A] bg-[#EDF5F9]'
                    : 'border-[#DCE7EE]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className="hidden sm:flex text-[#8AA0B0] cursor-grab shrink-0"
                    title={isRtl ? 'اسحب لإعادة الترتيب' : 'Drag to reorder'}
                  >
                    <GripVertical className="w-5 h-5" />
                  </span>

                  <div className="w-24 sm:w-28 aspect-[4/3] rounded-xl overflow-hidden bg-[#EDF5F9] border border-[#EDF3F7] shrink-0">
                    <ProductImage
                      src={item.imageUrl}
                      alt={item.titleAr}
                      className="w-full h-full"
                    />
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="text-sm font-bold text-[#1E3140] truncate">
                        {isRtl ? item.titleAr : item.titleEn || item.titleAr}
                      </h3>
                      <span className="text-xs font-semibold text-[#6C808F] tabular-nums">
                        #{fullIdx + 1}
                      </span>
                    </div>
                    <p className="text-xs text-[#6C808F] truncate">
                      {catLabel}
                      {item.archived ? (
                        <>
                          <span className="mx-1.5 opacity-50">·</span>
                          <span className="text-[#9E424F] font-semibold">
                            {isRtl ? 'مؤرشفة' : 'Archived'}
                          </span>
                        </>
                      ) : item.visible ? (
                        <>
                          <span className="mx-1.5 opacity-50">·</span>
                          <span className="text-[#1E7A46] font-semibold">
                            {isRtl ? 'ظاهرة بالرئيسية' : 'Visible'}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="mx-1.5 opacity-50">·</span>
                          <span className="text-[#A66316] font-semibold">
                            {isRtl ? 'مخفية' : 'Hidden'}
                          </span>
                        </>
                      )}
                    </p>
                    {(isRtl ? item.descriptionAr : item.descriptionEn || item.descriptionAr) && (
                      <p className="text-xs text-[#536878] line-clamp-1">
                        {isRtl ? item.descriptionAr : item.descriptionEn || item.descriptionAr}
                      </p>
                    )}
                  </div>
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveItemByDelta(item.id, -1)}
                    disabled={fullIdx <= 0}
                    aria-label={isRtl ? 'نقل لأعلى' : 'Move up'}
                    className="btn-press w-9 h-9 rounded-lg border border-[#DCE7EE] bg-white hover:bg-[#EDF5F9] text-[#536878] flex items-center justify-center disabled:opacity-35"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItemByDelta(item.id, 1)}
                    disabled={fullIdx === -1 || fullIdx >= sortedAll.length - 1}
                    aria-label={isRtl ? 'نقل لأسفل' : 'Move down'}
                    className="btn-press w-9 h-9 rounded-lg border border-[#DCE7EE] bg-white hover:bg-[#EDF5F9] text-[#536878] flex items-center justify-center disabled:opacity-35"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>

                  {!item.archived && (
                    <button
                      type="button"
                      onClick={() => void toggleGalleryItemVisible(item.id)}
                      className="btn-press px-3 h-9 rounded-lg border border-[#DCE7EE] bg-white hover:bg-[#EDF5F9] text-[#1E3140] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {item.visible ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>{isRtl ? 'إخفاء' : 'Hide'}</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 text-[#1E7A46]" />
                          <span>{isRtl ? 'إظهار' : 'Show'}</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="btn-press px-3 h-9 rounded-lg border border-[#DCE7EE] bg-white hover:bg-[#EDF5F9] text-[#1D6F8A] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'تعديل' : 'Edit'}</span>
                  </button>

                  {item.archived ? (
                    <button
                      type="button"
                      onClick={() => void restoreGalleryItem(item.id)}
                      className="btn-press px-3 h-9 rounded-lg bg-[#EAF6F2] text-[#1E6652] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      <span>{isRtl ? 'استعادة' : 'Restore'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void archiveGalleryItem(item.id)}
                      className="btn-press px-3 h-9 rounded-lg bg-[#FBEFF1] text-[#9E424F] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>{isRtl ? 'أرشفة' : 'Archive'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
