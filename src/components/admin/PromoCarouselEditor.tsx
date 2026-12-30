import React, {useEffect, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  PromoAspectRatio,
  PromoCarouselItem,
  PromoCarouselItemType,
  PromoCarouselTargetType,
  PromoTextPosition,
} from '../../types/pharmacy';
import {PromoCarouselCardPreview} from '../TopPromoCarousel';

const TYPE_OPTIONS: Array<{value: PromoCarouselItemType; labelAr: string; labelEn: string}> = [
  {value: 'offer', labelAr: 'عرض خاص', labelEn: 'Offer'},
  {value: 'discount', labelAr: 'تخفيض', labelEn: 'Discount'},
  {value: 'bundle', labelAr: 'باقة', labelEn: 'Bundle'},
  {value: 'event', labelAr: 'فعالية', labelEn: 'Event'},
  {value: 'seasonal', labelAr: 'حملة موسمية', labelEn: 'Seasonal'},
  {value: 'custom', labelAr: 'مخصص', labelEn: 'Custom'},
];

const TARGET_OPTIONS: Array<{value: PromoCarouselTargetType; labelAr: string; labelEn: string}> = [
  {value: 'offers', labelAr: 'صفحة العروض', labelEn: 'Offers'},
  {value: 'discounts', labelAr: 'صفحة التخفيضات', labelEn: 'Discounts'},
  {value: 'bundles', labelAr: 'صفحة الباقات', labelEn: 'Bundles'},
  {value: 'events', labelAr: 'صفحة الفعاليات', labelEn: 'Events'},
  {value: 'shop', labelAr: 'جميع المنتجات', labelEn: 'All Products'},
  {value: 'category', labelAr: 'قسم محدد (ID)', labelEn: 'Category (ID)'},
  {value: 'product', labelAr: 'منتج محدد (ID)', labelEn: 'Product (ID)'},
  {value: 'brands', labelAr: 'العلامات التجارية', labelEn: 'Brands'},
  {value: 'brand', labelAr: 'علامة محددة (ID)', labelEn: 'Brand (ID)'},
  {value: 'request', labelAr: 'طلب منتج', labelEn: 'Request Item'},
  {value: 'info', labelAr: 'تواصل معنا', labelEn: 'Contact'},
  {value: 'url', labelAr: 'رابط خارجي HTTPS', labelEn: 'External HTTPS URL'},
];

const ASPECT_OPTIONS: PromoAspectRatio[] = ['16/9', '16/7', '21/9', '4/3', '3/2', '1/1'];

export function PromoCarouselEditor() {
  const {
    locale,
    promoCarouselItems,
    adminAuth,
    remoteSync,
    categories,
    brands,
    uploadMediaAsset,
    savePromoCarouselItems,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [draft, setDraft] = useState<PromoCarouselItem[]>(() =>
    [...promoCarouselItems].sort((a, b) => (a.order || 0) - (b.order || 0)),
  );
  const [activeId, setActiveId] = useState<string | null>(() => promoCarouselItems[0]?.id || null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const sorted = [...promoCarouselItems].sort((a, b) => (a.order || 0) - (b.order || 0));
    setDraft(sorted);
    if (sorted.length > 0 && !activeId) {
      setActiveId(sorted[0].id);
    }
  }, [promoCarouselItems]);

  const activeItem = draft.find((i) => i.id === activeId) || draft[0] || null;
  const isRemoteSynced = adminAuth.status === 'authenticated' && remoteSync.mode === 'remote';

  const addItem = () => {
    const next: PromoCarouselItem = {
      id: `promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'offer',
      titleAr: 'عنوان العرض الجديد',
      titleEn: 'New Promotion',
      subtitleAr: '',
      subtitleEn: '',
      ctaLabelAr: 'تصفح الآن',
      ctaLabelEn: 'Explore',
      imageUrl: '',
      targetType: 'offers',
      targetValue: '',
      textPosition: 'bottom',
      overlayColor: '#0F2433',
      overlayOpacity: 58,
      textColor: '#FFFFFF',
      titleSizePx: 18,
      subtitleSizePx: 12,
      cardWidthPx: 320,
      cardHeightPx: 190,
      aspectRatio: '16/9',
      borderRadiusPx: 16,
      visible: true,
      order: draft.length + 1,
    };
    setDraft((prev) => [...prev, next]);
    setActiveId(next.id);
  };

  const patchItem = (id: string, patch: Partial<PromoCarouselItem>) => {
    setDraft((prev) => prev.map((i) => (i.id === id ? {...i, ...patch} : i)));
  };

  const moveItem = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= draft.length) return;
    const copy = [...draft];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setDraft(copy.map((i, n) => ({...i, order: n + 1})));
  };

  const deleteItem = (id: string) => {
    const next = draft.filter((i) => i.id !== id).map((i, n) => ({...i, order: n + 1}));
    setDraft(next);
    if (activeId === id) setActiveId(next[0]?.id || null);
  };

  const handleUploadImage = async (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (adminAuth.status === 'authenticated') {
      setUploadingId(itemId);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'promotion',
        entityId: itemId,
        sortOrder: 0,
        maxDimension: 1280,
      });
      setUploadingId(null);
      if (uploaded?.imageUrl) {
        patchItem(itemId, {imageUrl: uploaded.imageUrl});
      }
      return;
    }

    if (file.size > 450 * 1024) {
      notify('للتخزين المحلي المؤقت، اختر صورة أصغر من 450 كيلوبايت أو سجّل الدخول للرفع إلى Drive.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        patchItem(itemId, {imageUrl: reader.result});
        notify('تم تحميل معاينة الصورة محلياً.', 'info');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await savePromoCarouselItems(draft);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sync Banner */}
      <div
        className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs leading-relaxed ${
          isRemoteSynced
            ? 'bg-[#E6F4EF] border-[#C6E4D9] text-[#1E6652]'
            : 'bg-[#FDF4E6] border-[#EEDAB6] text-[#7D4B10]'
        }`}
      >
        {isRemoteSynced ? <Cloud className="w-4 h-4 shrink-0 mt-0.5" /> : <CloudOff className="w-4 h-4 shrink-0 mt-0.5" />}
        <span>
          {isRemoteSynced
            ? 'متصل بـ Google Sheets (مفتاح promoCarouselItems): التغييرات تُنشر لجميع أجهزة العملاء فور الضغط على حفظ.'
            : 'المزامنة المركزية غير متاحة حالياً. التغييرات تُحفظ محلياً في هذا المتصفح فقط.'}
        </span>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={addItem}
          className="btn-press inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-white border border-[#DCE7EE] hover:bg-[#EDF5F9] text-sm font-bold text-[#1E3140]"
        >
          <Plus className="w-4 h-4" />
          <span>{isRtl ? 'إضافة شريحة ترويجية' : 'Add Promo Slide'}</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="btn-press inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#267E66] hover:bg-[#1E6652] disabled:opacity-60 text-white text-sm font-bold"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'جاري النشر...' : isRtl ? 'حفظ ونشر الشرائح' : 'Save & Publish Slides'}</span>
        </button>
      </div>

      {draft.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-[#C3D5E0] p-8 text-center space-y-2">
          <p className="text-sm font-bold text-[#1E3140]">
            لا توجد شرائح ترويجية بعد.
          </p>
          <p className="text-xs text-[#6C808F]">
            اضغط «إضافة شريحة ترويجية» لإنشاء إعلان بصورة ونص شفاف يظهر في أعلى الصفحة الرئيسية.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Slides List */}
          <div className="lg:col-span-4 space-y-2">
            {draft.map((item, idx) => {
              const selected = activeItem?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => setActiveId(item.id)}
                  className={`cursor-pointer rounded-2xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                    selected
                      ? 'bg-[#E5F1F6] border-[#1D6F8A]'
                      : 'bg-white border-[#DCE7EE] hover:bg-[#F7FAFC]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#1E3140] truncate">
                      {idx + 1}. {item.titleAr || item.titleEn || 'شريحة بدون عنوان'}
                    </p>
                    <p className="text-[11px] text-[#6C808F]">
                      {TYPE_OPTIONS.find((t) => t.value === item.type)?.labelAr} · {item.visible ? 'ظاهرة' : 'مخفية'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      className="p-2 rounded-lg text-[#536878] hover:bg-white disabled:opacity-30"
                      aria-label="نقل للأعلى"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draft.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      className="p-2 rounded-lg text-[#536878] hover:bg-white disabled:opacity-30"
                      aria-label="نقل للأسفل"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => patchItem(item.id, {visible: !item.visible})}
                      className="p-2 rounded-lg text-[#536878] hover:bg-white"
                      aria-label={item.visible ? 'إخفاء' : 'إظهار'}
                    >
                      {item.visible ? <Eye className="w-4 h-4 text-[#267E66]" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteItem(item.id)}
                      className="p-2 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                      aria-label="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Slide Editor + Live Preview */}
          {activeItem && (
            <div className="lg:col-span-8 space-y-5">
              {/* Live Preview */}
              <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#1E3140]">
                    معاينة حية قبل الحفظ والنشر
                  </span>
                  <span className="text-[11px] text-[#6C808F] tabular-nums">
                    {activeItem.cardWidthPx}×{activeItem.cardHeightPx}px · شفافية {activeItem.overlayOpacity}%
                  </span>
                </div>
                <div className="overflow-x-auto pb-1">
                  <PromoCarouselCardPreview item={activeItem} locale={locale} />
                </div>
              </div>

              {/* Editor Form */}
              <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label
                    className={`btn-press inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-bold ${
                      uploadingId === activeItem.id ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                    }`}
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {uploadingId === activeItem.id
                        ? 'جاري الرفع إلى Drive...'
                        : 'رفع صورة من الهاتف'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingId === activeItem.id}
                      onChange={(e) => void handleUploadImage(activeItem.id, e)}
                      className="hidden"
                    />
                  </label>

                  <input
                    type="url"
                    dir="ltr"
                    value={activeItem.imageUrl && !activeItem.imageUrl.startsWith('data:') ? activeItem.imageUrl : ''}
                    onChange={(e) => patchItem(activeItem.id, {imageUrl: e.target.value})}
                    placeholder="https://... (رابط صورة بديل)"
                    className="flex-1 min-w-[200px] min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">النوع</span>
                    <select
                      value={activeItem.type}
                      onChange={(e) => patchItem(activeItem.id, {type: e.target.value as PromoCarouselItemType})}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                    >
                      {TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.labelAr}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">الوجهة عند النقر</span>
                    <select
                      value={activeItem.targetType}
                      onChange={(e) => patchItem(activeItem.id, {targetType: e.target.value as PromoCarouselTargetType})}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                    >
                      {TARGET_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.labelAr}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {(activeItem.targetType === 'category' ||
                  activeItem.targetType === 'brand' ||
                  activeItem.targetType === 'product' ||
                  activeItem.targetType === 'url') && (
                  <div>
                    <label className="block text-xs font-bold text-[#354B5C] mb-1">
                      قيمة الوجهة ({activeItem.targetType})
                    </label>
                    {activeItem.targetType === 'category' ? (
                      <select
                        value={activeItem.targetValue || ''}
                        onChange={(e) => patchItem(activeItem.id, {targetValue: e.target.value})}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                      >
                        <option value="">اختر قسماً...</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nameAr}
                          </option>
                        ))}
                      </select>
                    ) : activeItem.targetType === 'brand' ? (
                      <select
                        value={activeItem.targetValue || ''}
                        onChange={(e) => patchItem(activeItem.id, {targetValue: e.target.value})}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                      >
                        <option value="">اختر علامة...</option>
                        {brands.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.nameAr || b.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        dir="ltr"
                        value={activeItem.targetValue || ''}
                        onChange={(e) => patchItem(activeItem.id, {targetValue: e.target.value})}
                        placeholder={activeItem.targetType === 'url' ? 'https://example.com' : 'product-id'}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                      />
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">العنوان (عربي)</span>
                    <input
                      type="text"
                      value={activeItem.titleAr}
                      onChange={(e) => patchItem(activeItem.id, {titleAr: e.target.value})}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">Title (English)</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={activeItem.titleEn}
                      onChange={(e) => patchItem(activeItem.id, {titleEn: e.target.value})}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">الوصف المختصر (عربي)</span>
                    <input
                      type="text"
                      value={activeItem.subtitleAr || ''}
                      onChange={(e) => patchItem(activeItem.id, {subtitleAr: e.target.value})}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">Subtitle (English)</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={activeItem.subtitleEn || ''}
                      onChange={(e) => patchItem(activeItem.id, {subtitleEn: e.target.value})}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">نص الزر (عربي)</span>
                    <input
                      type="text"
                      value={activeItem.ctaLabelAr || ''}
                      onChange={(e) => patchItem(activeItem.id, {ctaLabelAr: e.target.value})}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">CTA Label (English)</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={activeItem.ctaLabelEn || ''}
                      onChange={(e) => patchItem(activeItem.id, {ctaLabelEn: e.target.value})}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                    />
                  </label>
                </div>

                {/* Colors, Position & Transparency */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#EDF3F7]">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">موضع النص</span>
                    <select
                      value={activeItem.textPosition}
                      onChange={(e) => patchItem(activeItem.id, {textPosition: e.target.value as PromoTextPosition})}
                      className="w-full min-h-[42px] px-2.5 rounded-xl border border-[#DCE7EE] text-xs font-semibold"
                    >
                      <option value="bottom">أسفل الصورة</option>
                      <option value="center">منتصف الصورة</option>
                      <option value="top">أعلى الصورة</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">نسبة الأبعاد</span>
                    <select
                      value={activeItem.aspectRatio}
                      onChange={(e) => patchItem(activeItem.id, {aspectRatio: e.target.value as PromoAspectRatio})}
                      className="w-full min-h-[42px] px-2.5 rounded-xl border border-[#DCE7EE] text-xs font-semibold"
                    >
                      {ASPECT_OPTIONS.map((ar) => (
                        <option key={ar} value={ar}>
                          {ar}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">لون الخلفية</span>
                    <input
                      type="color"
                      value={activeItem.overlayColor}
                      onChange={(e) => patchItem(activeItem.id, {overlayColor: e.target.value})}
                      className="w-full h-[42px] rounded-xl border border-[#DCE7EE] p-1 cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">لون النص</span>
                    <input
                      type="color"
                      value={activeItem.textColor}
                      onChange={(e) => patchItem(activeItem.id, {textColor: e.target.value})}
                      className="w-full h-[42px] rounded-xl border border-[#DCE7EE] p-1 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Sliders for Dimensions, Font Sizes, Radius & Opacity */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#EDF3F7]">
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C] tabular-nums">
                      شفافية خلفية النص: {activeItem.overlayOpacity}%
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={95}
                      value={activeItem.overlayOpacity}
                      onChange={(e) => patchItem(activeItem.id, {overlayOpacity: Number(e.target.value)})}
                      className="w-full accent-[#1D6F8A]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C] tabular-nums">
                      استدارة الحواف: {activeItem.borderRadiusPx}px
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={36}
                      value={activeItem.borderRadiusPx}
                      onChange={(e) => patchItem(activeItem.id, {borderRadiusPx: Number(e.target.value)})}
                      className="w-full accent-[#1D6F8A]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C] tabular-nums">
                      عرض البطاقة: {activeItem.cardWidthPx}px
                    </span>
                    <input
                      type="range"
                      min={200}
                      max={720}
                      step={10}
                      value={activeItem.cardWidthPx}
                      onChange={(e) => patchItem(activeItem.id, {cardWidthPx: Number(e.target.value)})}
                      className="w-full accent-[#1D6F8A]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C] tabular-nums">
                      ارتفاع البطاقة: {activeItem.cardHeightPx}px
                    </span>
                    <input
                      type="range"
                      min={110}
                      max={400}
                      step={5}
                      value={activeItem.cardHeightPx}
                      onChange={(e) => patchItem(activeItem.id, {cardHeightPx: Number(e.target.value)})}
                      className="w-full accent-[#1D6F8A]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C] tabular-nums">
                      حجم العنوان: {activeItem.titleSizePx}px
                    </span>
                    <input
                      type="range"
                      min={12}
                      max={32}
                      value={activeItem.titleSizePx}
                      onChange={(e) => patchItem(activeItem.id, {titleSizePx: Number(e.target.value)})}
                      className="w-full accent-[#1D6F8A]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C] tabular-nums">
                      حجم الوصف: {activeItem.subtitleSizePx}px
                    </span>
                    <input
                      type="range"
                      min={10}
                      max={20}
                      value={activeItem.subtitleSizePx}
                      onChange={(e) => patchItem(activeItem.id, {subtitleSizePx: Number(e.target.value)})}
                      className="w-full accent-[#1D6F8A]"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
