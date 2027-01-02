import React, {useState} from 'react';
import {Cloud, CloudOff, Edit2, Eye, EyeOff, Plus, Star, Trash2, Upload, X} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {Brand} from '../../types/pharmacy';
import {ConfirmModal} from '../../components/Shared';
import {
  archiveAdminBrandSheet,
  createAdminBrandSheet,
  listAdminBrandsSheet,
  updateAdminBrandSheet,
} from '../../services/adminApi';

export function AdminBrands() {
  const {
    locale,
    brands,
    products,
    adminAuth,
    remoteSync,
    mediaAssets,
    uploadMediaAsset,
    saveBrand,
    deleteBrand,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [editing, setEditing] = useState<Brand | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Brand | null>(null);
  const [syncingSheet, setSyncingSheet] = useState(false);

  const countProducts = (brand: Brand) => {
    const enName = brand.name.trim().toLowerCase();
    const arName = (brand.nameAr || '').trim().toLowerCase();
    return products.filter((p) => {
      if (p.brandId && p.brandId === brand.id) return true;
      const pBrand = (p.brand || '').trim().toLowerCase();
      if (!pBrand) return false;
      return (enName && pBrand === enName) || (arName && pBrand === arName);
    }).length;
  };

  const openNew = () => {
    setEditing({
      id: `brand-${Date.now()}`,
      name: '',
      nameAr: '',
      logo: '',
      coverImageUrl: '',
      descriptionAr: '',
      descriptionEn: '',
      sortOrder: brands.length + 1,
      featured: false,
      active: true,
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editing) return;

    if (adminAuth.status === 'authenticated') {
      setUploadingImage(true);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'banner',
        entityId: `brand-img-${editing.id}`,
        sortOrder: 0,
      });
      setUploadingImage(false);
      if (uploaded?.imageUrl) {
        setEditing((prev) => (prev ? {...prev, logo: uploaded.imageUrl} : null));
      }
      return;
    }

    if (file.size > 350 * 1024) {
      notify(
        isRtl
          ? 'حجم الصورة كبير للتخزين المحلي. اختر صورة أصغر من 350 كيلوبايت أو سجّل الدخول للرفع إلى Drive.'
          : 'Image file too large for localStorage (max 350KB).',
        'warning',
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      notify(
        isRtl
          ? 'تعذّرت قراءة صورة العلامة التجارية. تأكد من أن الملف صورة صالحة.'
          : 'Failed to read brand image file.',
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

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editing) return;
    if (adminAuth.status === 'authenticated') {
      setUploadingCover(true);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'banner',
        entityId: `brand-cover-${editing.id}`,
        sortOrder: 1,
      });
      setUploadingCover(false);
      if (uploaded?.imageUrl) {
        setEditing((prev) => (prev ? {...prev, coverImageUrl: uploaded.imageUrl} : null));
      }
      return;
    }
    notify('سجّل الدخول كمشرف لرفع صورة الغلاف إلى Google Drive.', 'warning');
  };

  const syncBrandToSheet = async (brand: Brand) => {
    if (adminAuth.status !== 'authenticated') return;
    try {
      const safeLogo = brand.logo && !brand.logo.startsWith('data:') ? brand.logo : '';
      const safeCover =
        brand.coverImageUrl && !brand.coverImageUrl.startsWith('data:') ? brand.coverImageUrl : '';
      const listRes = await listAdminBrandsSheet();
      const exists = listRes.ok && Array.isArray(listRes.data) && listRes.data.some((b) => b.id === brand.id);
      if (exists) {
        await updateAdminBrandSheet(brand.id, {
          name: brand.nameAr || brand.name,
          description: brand.descriptionAr || brand.descriptionEn || '',
          logoUrl: safeLogo,
          coverImageUrl: safeCover,
          sortOrder: brand.sortOrder ?? 0,
          active: brand.active !== false,
        });
      } else {
        await createAdminBrandSheet({
          id: brand.id,
          name: brand.nameAr || brand.name,
          description: brand.descriptionAr || brand.descriptionEn || '',
          logoUrl: safeLogo,
          coverImageUrl: safeCover,
          sortOrder: brand.sortOrder ?? 0,
          active: brand.active !== false,
        });
      }
    } catch {
      // Settings.brands remains primary backward-compatible store; ignore additive sheet sync errors silently
    }
  };

  const handleSyncAllBrands = async () => {
    if (adminAuth.status !== 'authenticated' || brands.length === 0) return;
    setSyncingSheet(true);
    try {
      const listRes = await listAdminBrandsSheet();
      const existingIds = new Set(
        listRes.ok && Array.isArray(listRes.data) ? listRes.data.map((b) => b.id) : [],
      );
      let count = 0;
      for (const brand of brands) {
        const safeLogo = brand.logo && !brand.logo.startsWith('data:') ? brand.logo : '';
        const safeCover =
          brand.coverImageUrl && !brand.coverImageUrl.startsWith('data:') ? brand.coverImageUrl : '';
        if (existingIds.has(brand.id)) {
          await updateAdminBrandSheet(brand.id, {
            name: brand.nameAr || brand.name,
            description: brand.descriptionAr || brand.descriptionEn || '',
            logoUrl: safeLogo,
            coverImageUrl: safeCover,
            sortOrder: brand.sortOrder ?? 0,
            active: brand.active !== false,
          });
        } else {
          await createAdminBrandSheet({
            id: brand.id,
            name: brand.nameAr || brand.name,
            description: brand.descriptionAr || brand.descriptionEn || '',
            logoUrl: safeLogo,
            coverImageUrl: safeCover,
            sortOrder: brand.sortOrder ?? 0,
            active: brand.active !== false,
          });
        }
        count += 1;
      }
      notify(`تمت مزامنة ${count} علامة تجارية مع ورقة Brands بنجاح.`, 'success');
    } catch {
      notify('تعذّرت مزامنة العلامات التجارية مع ورقة Brands.', 'warning');
    } finally {
      setSyncingSheet(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name.trim() && !editing.nameAr.trim()) {
      notify(isRtl ? 'يرجى إدخال اسم العلامة التجارية.' : 'Brand name is required.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const payload: Brand = {
        ...editing,
        name: editing.name.trim() || editing.nameAr.trim(),
        nameAr: editing.nameAr.trim() || editing.name.trim(),
        coverImageUrl: (editing.coverImageUrl || '').trim(),
        sortOrder: Math.max(0, Math.floor(Number(editing.sortOrder) || 0)),
        descriptionAr: editing.descriptionAr.trim(),
        descriptionEn: editing.descriptionEn.trim(),
      };
      const ok = await saveBrand(payload);
      if (ok) {
        await syncBrandToSheet(payload);
        setEditing(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const isRemoteSynced =
    adminAuth.status === 'authenticated' && remoteSync.mode === 'remote';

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
        <div className="flex flex-wrap items-center gap-2">
          {adminAuth.status === 'authenticated' && brands.length > 0 && (
            <button
              type="button"
              disabled={syncingSheet}
              onClick={() => void handleSyncAllBrands()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#EAF6F2] hover:bg-[#D5ECE4] text-[#1E6652] text-xs font-bold whitespace-nowrap disabled:opacity-60"
            >
              <Cloud className="w-4 h-4" />
              <span>{syncingSheet ? 'جاري المزامنة...' : 'مزامنة مع ورقة Brands'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{isRtl ? 'إضافة علامة تجارية' : 'Add Brand'}</span>
          </button>
        </div>
      </div>

      {/* Sync status banner */}
      <div
        className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs leading-relaxed ${
          isRemoteSynced
            ? 'bg-[#E6F4EF] border-[#C6E4D9] text-[#1E6652]'
            : 'bg-[#FDF4E6] border-[#EEDAB6] text-[#7D4B10]'
        }`}
      >
        {isRemoteSynced ? (
          <Cloud className="w-4 h-4 shrink-0 mt-0.5" />
        ) : (
          <CloudOff className="w-4 h-4 shrink-0 mt-0.5" />
        )}
        <span>
          {isRemoteSynced
            ? isRtl
              ? 'متصل بـ Google Sheets (ورقة Settings / المفتاح brands): يتم حفظ بيانات العلامات التجارية ومزامنتها عبر جميع الأجهزة. الصور المرفوعة تُخزن في Google Drive (لا يُسمح بصور Base64).'
              : 'Connected to Google Sheets (Settings / brands): brand metadata syncs across all devices. Uploaded images are stored in Google Drive (Base64 URLs rejected).'
            : isRtl
            ? 'تنبيه: المزامنة المركزية غير متاحة حالياً أو لست مسجّل الدخول كمشرف. التعديلات ستُحفظ محلياً في هذا المتصفح فقط ولن تظهر للأجهزة الأخرى.'
            : 'Notice: Remote sync is unavailable or you are not signed in as admin. Brand changes will be saved locally in this browser only.'}
        </span>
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
              <div className="space-y-2.5">
                <div className="relative aspect-[16/9] w-full rounded-xl overflow-hidden bg-gradient-to-br from-[#EAF3F8] to-[#DCEBF2] border border-[#DCE7EE]">
                  {brand.logo ? (
                    <img
                      src={brand.logo}
                      alt={brand.nameAr || brand.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <span className="text-lg font-extrabold text-[#1D6F8A]/50 tracking-tight">
                        {(brand.name || brand.nameAr).slice(0, 12)}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-[#0F2433]/55 backdrop-blur-[4px] border-t border-white/15 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-sm font-extrabold text-white truncate drop-shadow-xs">{brand.nameAr}</h2>
                        {brand.featured && (
                          <Star className="w-3.5 h-3.5 text-[#F6C564] fill-[#F6C564] shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-white/85 truncate" dir="ltr">
                        {brand.name}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold text-white bg-white/15 px-2 py-0.5 rounded-md tabular-nums shrink-0">
                      {count} {isRtl ? 'منتج' : 'items'}
                    </span>
                  </div>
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

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-semibold text-[#354B5C]">صورة العلامة التجارية</label>
                  <label
                    className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#1D6F8A] hover:underline ${
                      uploadingImage ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingImage
                        ? isRtl
                          ? 'جاري الرفع إلى Drive...'
                          : 'Uploading...'
                        : adminAuth.status === 'authenticated'
                        ? isRtl
                          ? 'رفع صورة إلى Google Drive'
                          : 'Upload to Google Drive'
                        : isRtl
                        ? 'رفع صورة محلية'
                        : 'Upload local image'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingImage}
                      onChange={(e) => void handleLogoUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Live card overlay preview */}
                <div className="relative aspect-[16/9] w-full rounded-xl overflow-hidden bg-gradient-to-br from-[#EAF3F8] to-[#DCEBF2] border border-[#DCE7EE]">
                  {editing.logo ? (
                    <img
                      src={editing.logo}
                      alt={editing.nameAr || editing.name || 'معاينة'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#6C808F] px-4 text-center">
                      {isRtl
                        ? 'ستظهر صورة العلامة التجارية هنا مع اسمها فوق الصورة.'
                        : 'Brand image preview with overlaid name.'}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 px-3 py-2 bg-[#0F2433]/55 backdrop-blur-[4px] border-t border-white/15">
                    <span className="block text-sm font-extrabold text-white truncate drop-shadow-xs">
                      {editing.nameAr || editing.name || (isRtl ? 'اسم العلامة' : 'Brand Name')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    dir="ltr"
                    value={editing.logo && !editing.logo.startsWith('data:') ? editing.logo : ''}
                    onChange={(e) => setEditing({...editing, logo: e.target.value})}
                    placeholder="https://example.com/brand-cover.jpg"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-xs focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
                  />
                  {editing.logo && (
                    <button
                      type="button"
                      onClick={() => setEditing({...editing, logo: ''})}
                      className="px-2.5 py-2 rounded-lg border border-[#F0D5DA] text-xs text-[#9E424F] hover:bg-[#FBEFF1] shrink-0"
                    >
                      إزالة
                    </button>
                  )}
                </div>

                {/* Pick from existing Google Drive media library */}
                {mediaAssets.filter((m) => m.imageUrl).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#6C808F]">
                      {isRtl ? 'أو اختر من مكتبة الصور المرفوعة:' : 'Or pick from uploaded media:'}
                    </p>
                    <div className="grid grid-cols-5 gap-1.5 max-h-24 overflow-y-auto p-1 rounded-lg bg-[#F7FAFC] border border-[#E6EDF2]">
                      {mediaAssets
                        .filter((m) => m.imageUrl)
                        .slice(0, 20)
                        .map((asset) => (
                          <button
                            key={asset.id}
                            type="button"
                            onClick={() => setEditing({...editing, logo: asset.imageUrl})}
                            className={`aspect-[4/3] rounded-md overflow-hidden border-2 ${
                              editing.logo === asset.imageUrl ? 'border-[#1D6F8A]' : 'border-transparent'
                            }`}
                          >
                            <img
                              src={asset.imageUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#354B5C]">صورة الغلاف (Cover Image — اختياري)</label>
                  <label
                    className={`inline-flex items-center gap-1 text-xs font-medium text-[#1D6F8A] hover:underline ${
                      uploadingCover ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingCover ? 'جاري الرفع...' : 'رفع غلاف'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingCover}
                      onChange={(e) => void handleCoverUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  type="url"
                  dir="ltr"
                  value={editing.coverImageUrl && !editing.coverImageUrl.startsWith('data:') ? editing.coverImageUrl : ''}
                  onChange={(e) => setEditing({...editing, coverImageUrl: e.target.value})}
                  placeholder="https://example.com/brand-banner.jpg"
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-xs focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">وصف مختصر (عربي)</label>
                  <textarea
                    rows={2}
                    value={editing.descriptionAr}
                    onChange={(e) => setEditing({...editing, descriptionAr: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">الترتيب</label>
                  <input
                    type="number"
                    min={0}
                    value={editing.sortOrder ?? 0}
                    onChange={(e) => setEditing({...editing, sortOrder: Number(e.target.value) || 0})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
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
                disabled={saving || uploadingImage}
                className="px-5 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] disabled:opacity-60 text-white text-sm font-semibold btn-press"
              >
                {saving ? (isRtl ? 'جاري الحفظ...' : 'Saving...') : isRtl ? 'حفظ العلامة' : 'Save Brand'}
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
          if (deleteTarget) {
            void deleteBrand(deleteTarget.id);
            if (adminAuth.status === 'authenticated') {
              void archiveAdminBrandSheet(deleteTarget.id).catch(() => {});
            }
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
