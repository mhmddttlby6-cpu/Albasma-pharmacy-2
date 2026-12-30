import React, {useMemo, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit2,
  Eye,
  EyeOff,
  ImagePlus,
  LayoutTemplate,
  List,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {IMAGE_PRESETS} from '../../data/seedData';
import {
  HomeSectionConfig,
  PromoBanner,
  TopNavIconName,
  TopNavItemConfig,
  TopNavTargetRoute,
  TopNavTone,
} from '../../types/pharmacy';
import {TOP_NAV_ICON_MAP, TOP_NAV_TONE_STYLES} from '../../components/TopPromoNavStrip';
import {ConfirmModal} from '../../components/Shared';

const TOP_NAV_TARGET_OPTIONS: Array<{value: TopNavTargetRoute; labelAr: string; labelEn: string}> = [
  {value: 'offers', labelAr: 'صفحة العروض', labelEn: 'Offers'},
  {value: 'discounts', labelAr: 'صفحة التخفيضات', labelEn: 'Discounts'},
  {value: 'bundles', labelAr: 'صفحة الباقات', labelEn: 'Bundles'},
  {value: 'events', labelAr: 'صفحة الفعاليات', labelEn: 'Events'},
  {value: 'seasonal', labelAr: 'الحملات الموسمية (الفعاليات)', labelEn: 'Seasonal Campaigns'},
  {value: 'brands', labelAr: 'العلامات التجارية', labelEn: 'Brands'},
  {value: 'shop', labelAr: 'جميع الأقسام والمنتجات', labelEn: 'All Products'},
  {value: 'request', labelAr: 'طلب توفير منتج', labelEn: 'Request Item'},
  {value: 'info', labelAr: 'تواصل معنا', labelEn: 'Contact'},
];

const TOP_NAV_ICON_OPTIONS: Array<{value: TopNavIconName; labelAr: string}> = [
  {value: 'tag', labelAr: 'وسم'},
  {value: 'percent', labelAr: 'نسبة خصم'},
  {value: 'package', labelAr: 'باقة'},
  {value: 'calendar', labelAr: 'تقويم'},
  {value: 'sparkles', labelAr: 'بريق'},
  {value: 'award', labelAr: 'وسام'},
  {value: 'grid', labelAr: 'شبكة'},
  {value: 'pill', labelAr: 'دواء'},
  {value: 'info', labelAr: 'معلومات'},
  {value: 'heart', labelAr: 'قلب'},
  {value: 'user', labelAr: 'مستخدم'},
  {value: 'megaphone', labelAr: 'إعلان'},
  {value: 'star', labelAr: 'نجمة'},
  {value: 'gift', labelAr: 'هدية'},
];

const TOP_NAV_QUICK_PRESETS: Array<Omit<TopNavItemConfig, 'id' | 'order'>> = [
  {labelAr: 'العروض', labelEn: 'Offers', target: 'offers', iconName: 'tag', tone: 'blue', visible: true},
  {labelAr: 'التخفيضات', labelEn: 'Discounts', target: 'discounts', iconName: 'percent', tone: 'mint', visible: true},
  {labelAr: 'الباقات', labelEn: 'Bundles', target: 'bundles', iconName: 'package', tone: 'teal', visible: true},
  {labelAr: 'الفعاليات', labelEn: 'Events', target: 'events', iconName: 'calendar', tone: 'slate', visible: true},
  {labelAr: 'الحملات الموسمية', labelEn: 'Seasonal', target: 'seasonal', iconName: 'sparkles', tone: 'amber', visible: true},
  {labelAr: 'العلامات التجارية', labelEn: 'Brands', target: 'brands', iconName: 'award', tone: 'blue', visible: true},
  {labelAr: 'الأقسام', labelEn: 'Catalog', target: 'shop', iconName: 'grid', tone: 'teal', visible: true},
  {labelAr: 'طلب منتج', labelEn: 'Request', target: 'request', iconName: 'pill', tone: 'mint', visible: true},
  {labelAr: 'تواصل معنا', labelEn: 'Contact', target: 'info', iconName: 'info', tone: 'slate', visible: true},
];

export function AdminHomeBuilder() {
  const {
    locale,
    banners,
    homeSections,
    topNavItems,
    categories,
    brands,
    products,
    adminAuth,
    uploadMediaAsset,
    saveBanner,
    deleteBanner,
    reorderBanners,
    saveHomeSections,
    saveTopNavItems,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [tab, setTab] = useState<'top-nav' | 'sections' | 'banners'>('top-nav');
  const [draftSections, setDraftSections] = useState<HomeSectionConfig[]>(() =>
    [...homeSections].sort((a, b) => a.order - b.order),
  );
  const [draftTopNav, setDraftTopNav] = useState<TopNavItemConfig[]>(() =>
    [...topNavItems].sort((a, b) => a.order - b.order),
  );
  const [editingBanner, setEditingBanner] = useState<(Omit<PromoBanner, 'id'> & {id?: string}) | null>(
    null,
  );
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [deleteBannerTarget, setDeleteBannerTarget] = useState<PromoBanner | null>(null);
  const [editingSectionProducts, setEditingSectionProducts] = useState<string | null>(null);

  const sortedBanners = useMemo(
    () => [...banners].sort((a, b) => (a.order || 0) - (b.order || 0)),
    [banners],
  );

  const moveSection = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= draftSections.length) return;
    const next = [...draftSections];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setDraftSections(next.map((s, i) => ({...s, order: i + 1})));
  };

  const updateSection = (id: string, patch: Partial<HomeSectionConfig>) => {
    setDraftSections((prev) => prev.map((s) => (s.id === id ? {...s, ...patch} : s)));
  };

  const handleSaveSections = () => {
    saveHomeSections(draftSections);
  };

  const addTopNavItem = (preset?: Omit<TopNavItemConfig, 'id' | 'order'>) => {
    const newItem: TopNavItemConfig = preset
      ? {
          ...preset,
          id: `topnav-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          order: draftTopNav.length + 1,
        }
      : {
          id: `topnav-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          labelAr: '',
          labelEn: '',
          target: 'offers',
          iconName: 'tag',
          tone: 'blue',
          visible: true,
          order: draftTopNav.length + 1,
        };
    setDraftTopNav((prev) => [...prev, newItem]);
  };

  const updateTopNavItem = (id: string, patch: Partial<TopNavItemConfig>) => {
    setDraftTopNav((prev) => prev.map((item) => (item.id === id ? {...item, ...patch} : item)));
  };

  const moveTopNavItem = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= draftTopNav.length) return;
    const next = [...draftTopNav];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setDraftTopNav(next.map((item, i) => ({...item, order: i + 1})));
  };

  const removeTopNavItem = (id: string) => {
    setDraftTopNav((prev) =>
      prev.filter((item) => item.id !== id).map((item, i) => ({...item, order: i + 1})),
    );
  };

  const handleSaveTopNav = () => {
    const cleaned = draftTopNav
      .map((item, i) => ({
        ...item,
        labelAr: item.labelAr.trim(),
        labelEn: item.labelEn.trim() || item.labelAr.trim(),
        order: i + 1,
      }))
      .filter((item) => item.labelAr || item.labelEn);
    if (cleaned.length !== draftTopNav.length) {
      setDraftTopNav(cleaned);
    }
    saveTopNavItems(cleaned);
  };

  const openNewBanner = () => {
    const today = new Date().toISOString().split('T')[0];
    const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
    setEditingBanner({
      id: `ban-${Date.now()}`,
      titleAr: '',
      titleEn: '',
      subtitleAr: '',
      subtitleEn: '',
      ctaLabelAr: 'تسوق الآن',
      ctaLabelEn: 'Shop Now',
      image: IMAGE_PRESETS[5].url,
      targetType: 'offers',
      targetValue: '',
      accentTone: 'blue',
      startDate: today,
      endDate: nextMonth,
      order: sortedBanners.length + 1,
      active: true,
    });
  };

  const moveBanner = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= sortedBanners.length) return;
    const next = [...sortedBanners];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    reorderBanners(next);
    notify(isRtl ? 'تم تحديث ترتيب البانرات.' : 'Banner order updated.', 'info');
  };

  const handleBannerImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingBanner) return;

    if (adminAuth.status === 'authenticated') {
      const entityId = editingBanner.id || `ban-${Date.now()}`;
      setUploadingBanner(true);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'banner',
        entityId,
        sortOrder: 0,
      });
      setUploadingBanner(false);
      if (uploaded?.imageUrl) {
        setEditingBanner((prev) =>
          prev ? {...prev, id: prev.id || entityId, image: uploaded.imageUrl} : null,
        );
      }
      return;
    }

    if (file.size > 600 * 1024) {
      notify(
        isRtl
          ? 'حجم الصورة كبير للتخزين المحلي. اختر صورة أصغر من 600 كيلوبايت.'
          : 'Banner image too large (max 600KB).',
        'warning',
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      notify(
        isRtl
          ? 'تعذّرت قراءة صورة البانر. تأكد من أن الملف صورة صالحة.'
          : 'Failed to read banner image file.',
        'warning',
      );
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditingBanner((prev) => (prev ? {...prev, image: reader.result as string} : null));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBanner) return;
    if (!editingBanner.titleAr.trim()) {
      notify(isRtl ? 'يرجى إدخال عنوان البانر.' : 'Banner title is required.', 'warning');
      return;
    }
    saveBanner({
      ...editingBanner,
      titleAr: editingBanner.titleAr.trim(),
      titleEn: editingBanner.titleEn.trim() || editingBanner.titleAr.trim(),
      subtitleAr: editingBanner.subtitleAr.trim(),
      subtitleEn: editingBanner.subtitleEn.trim(),
      ctaLabelAr: editingBanner.ctaLabelAr.trim() || 'تسوق الآن',
      ctaLabelEn: editingBanner.ctaLabelEn.trim() || 'Shop Now',
    });
    setEditingBanner(null);
  };

  const toggleProductForSection = (sectionId: string, prodId: string) => {
    setDraftSections((prev) =>
      prev.map((s) => {
        if (s.id !== sectionId) return s;
        const cur = s.selectedProductIds || [];
        const next = cur.includes(prodId) ? cur.filter((id) => id !== prodId) : [...cur, prodId];
        return {...s, selectedProductIds: next};
      }),
    );
  };

  const activeSectionPicker = draftSections.find((s) => s.id === editingSectionProducts);

  return (
    <div className="fade-enter space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3140]">
            {isRtl ? 'منشئ الصفحة الرئيسية والبانرات' : 'Home Page Builder & Banners'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'إدارة شريط التنقل العلوي، ترتيب أقسام الرئيسية، وجدولة البانرات الإعلانية.'
              : 'Configure the top promotional strip, reorder home sections, and schedule promo banners.'}
          </p>
        </div>
        {tab === 'top-nav' ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => addTopNavItem()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-[#DCE7EE] hover:bg-[#EDF5F9] text-[#1E3140] text-sm font-semibold btn-press whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isRtl ? 'عنصر مخصص' : 'Add Item'}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveTopNav}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{isRtl ? 'حفظ الشريط العلوي' : 'Save Top Strip'}</span>
            </button>
          </div>
        ) : tab === 'sections' ? (
          <button
            type="button"
            onClick={handleSaveSections}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{isRtl ? 'حفظ ترتيب الأقسام' : 'Save Layout'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={openNewBanner}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press whitespace-nowrap"
          >
            <ImagePlus className="w-4 h-4" />
            <span>{isRtl ? 'إضافة بانر جديد' : 'Add Banner'}</span>
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap bg-white p-1 rounded-xl border border-[#DCE7EE] gap-0.5">
        <button
          type="button"
          onClick={() => setTab('top-nav')}
          className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'top-nav' ? 'bg-[#E5F1F6] text-[#1D6F8A]' : 'text-[#536878] hover:text-[#1E3140]'
          }`}
        >
          <List className="w-4 h-4" />
          <span>{isRtl ? `شريط التنقل العلوي (${draftTopNav.length})` : `Top Strip (${draftTopNav.length})`}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('sections')}
          className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'sections' ? 'bg-[#E5F1F6] text-[#1D6F8A]' : 'text-[#536878] hover:text-[#1E3140]'
          }`}
        >
          <LayoutTemplate className="w-4 h-4" />
          <span>{isRtl ? `أقسام الرئيسية (${draftSections.length})` : `Sections (${draftSections.length})`}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('banners')}
          className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'banners' ? 'bg-[#E5F1F6] text-[#1D6F8A]' : 'text-[#536878] hover:text-[#1E3140]'
          }`}
        >
          <ImagePlus className="w-4 h-4" />
          <span>{isRtl ? `البانرات والشرائح (${banners.length})` : `Banners (${banners.length})`}</span>
        </button>
      </div>

      {tab === 'top-nav' ? (
        <div className="space-y-4">
          {/* Quick-add presets (only added when admin clicks) */}
          <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h2 className="text-sm font-bold text-[#1E3140]">
                {isRtl ? 'إضافة سريعة من العناصر المقترحة' : 'Quick-Add Suggested Items'}
              </h2>
              <span className="text-[11px] text-[#6C808F]">
                {isRtl
                  ? 'لا يظهر أي عنصر في أعلى الصفحة الرئيسية حتى تضيفه وتفعّله وتضغط حفظ.'
                  : 'Nothing appears on the storefront until you add, enable, and save it.'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {TOP_NAV_QUICK_PRESETS.map((preset) => {
                const Icon = TOP_NAV_ICON_MAP[preset.iconName];
                const tone = TOP_NAV_TONE_STYLES[preset.tone];
                return (
                  <button
                    key={`${preset.target}-${preset.labelEn}`}
                    type="button"
                    onClick={() => addTopNavItem(preset)}
                    className="btn-press inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-bold hover:opacity-90"
                    style={{backgroundColor: tone.bg, borderColor: tone.border, color: tone.iconColor}}
                  >
                    <Plus className="w-3 h-3 shrink-0" />
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[#1E3140]">{isRtl ? preset.labelAr : preset.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live preview */}
          <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 space-y-2">
            <p className="text-xs font-bold text-[#536878]">
              {isRtl ? 'معاينة الشريط في أعلى الصفحة الرئيسية:' : 'Live Top Strip Preview:'}
            </p>
            {draftTopNav.filter((i) => i.visible && (i.labelAr.trim() || i.labelEn.trim())).length === 0 ? (
              <p className="text-xs text-[#879AA8] py-2">
                {isRtl
                  ? 'الشريط مخفي حالياً لعدم وجود عناصر مفعّلة.'
                  : 'Strip is hidden because no items are enabled.'}
              </p>
            ) : (
              <div className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar py-1">
                {draftTopNav
                  .filter((i) => i.visible && (i.labelAr.trim() || i.labelEn.trim()))
                  .map((item) => {
                    const Icon = TOP_NAV_ICON_MAP[item.iconName];
                    const tone = TOP_NAV_TONE_STYLES[item.tone];
                    return (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-bold whitespace-nowrap shrink-0"
                        style={{backgroundColor: tone.bg, borderColor: tone.border, color: tone.iconColor}}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-[#1E3140]">{isRtl ? item.labelAr || item.labelEn : item.labelEn || item.labelAr}</span>
                      </span>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Editable items list */}
          {draftTopNav.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-[#C3D5E0] p-8 text-center space-y-2">
              <p className="text-sm font-bold text-[#1E3140]">
                {isRtl ? 'لم تتم إضافة عناصر لشريط التنقل العلوي بعد' : 'No top strip items yet'}
              </p>
              <p className="text-xs text-[#6C808F]">
                {isRtl
                  ? 'استخدم أزرار الإضافة السريعة أعلاه أو أضف عنصراً مخصصاً ثم اضغط «حفظ الشريط العلوي».'
                  : 'Use the quick-add buttons above or add a custom item, then save.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {draftTopNav.map((item, idx) => (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl border p-4 transition-colors ${
                    item.visible ? 'border-[#DCE7EE]' : 'border-[#E6EDF2] opacity-75'
                  }`}
                >
                  <div className="flex flex-col xl:flex-row xl:items-center gap-3">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="w-7 h-7 rounded-lg bg-[#EDF5F9] text-[#1D6F8A] text-xs font-bold flex items-center justify-center tabular-nums">
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTopNavItem(idx, -1)}
                        className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                        aria-label="نقل للأعلى"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftTopNav.length - 1}
                        onClick={() => moveTopNavItem(idx, 1)}
                        className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                        aria-label="نقل للأسفل"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 min-w-0">
                      <input
                        type="text"
                        value={item.labelAr}
                        onChange={(e) => updateTopNavItem(item.id, {labelAr: e.target.value})}
                        placeholder={isRtl ? 'الاسم بالعربية *' : 'Arabic label'}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE7EE] text-sm font-semibold text-[#1E3140]"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={item.labelEn}
                        onChange={(e) => updateTopNavItem(item.id, {labelEn: e.target.value})}
                        placeholder="English label"
                        className="px-3 py-1.5 rounded-lg border border-[#DCE7EE] text-xs text-[#536878]"
                      />
                      <select
                        value={item.target}
                        onChange={(e) => updateTopNavItem(item.id, {target: e.target.value as TopNavTargetRoute})}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE7EE] text-xs font-medium text-[#354B5C]"
                      >
                        {TOP_NAV_TARGET_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {isRtl ? opt.labelAr : opt.labelEn}
                          </option>
                        ))}
                      </select>
                      <select
                        value={item.iconName}
                        onChange={(e) => updateTopNavItem(item.id, {iconName: e.target.value as TopNavIconName})}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE7EE] text-xs font-medium text-[#354B5C]"
                      >
                        {TOP_NAV_ICON_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.labelAr}
                          </option>
                        ))}
                      </select>
                      <select
                        value={item.tone}
                        onChange={(e) => updateTopNavItem(item.id, {tone: e.target.value as TopNavTone})}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE7EE] text-xs font-medium text-[#354B5C]"
                      >
                        {(Object.keys(TOP_NAV_TONE_STYLES) as TopNavTone[]).map((toneKey) => (
                          <option key={toneKey} value={toneKey}>
                            {TOP_NAV_TONE_STYLES[toneKey].labelAr}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateTopNavItem(item.id, {visible: !item.visible})}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                          item.visible
                            ? 'bg-[#E6F4EF] text-[#1E6652]'
                            : 'bg-[#EDF3F7] text-[#6C808F]'
                        }`}
                      >
                        {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{item.visible ? 'مفعّل' : 'مخفي'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTopNavItem(item.id)}
                        className="p-1.5 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                        aria-label="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="text-[11px] text-[#6C808F]">
            {isRtl
              ? 'ملاحظة: إعدادات شريط التنقل العلوي تُحفظ حالياً محلياً في المتصفح (لا يوجد تبويب مخصص لها في Google Sheets بعد).'
              : 'Note: Top strip configuration is stored locally in browser storage (no dedicated Google Sheets tab exists yet).'}
          </p>
        </div>
      ) : tab === 'sections' ? (
        <div className="space-y-2.5">
          {draftSections.map((sec, idx) => (
            <div
              key={sec.id}
              className={`bg-white rounded-2xl border p-4 transition-colors ${
                sec.visible ? 'border-[#DCE7EE]' : 'border-[#E6EDF2] opacity-75'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                <div className="flex items-center gap-2 shrink-0">
                  <span className="w-7 h-7 rounded-lg bg-[#EDF5F9] text-[#1D6F8A] text-xs font-bold flex items-center justify-center tabular-nums">
                    {idx + 1}
                  </span>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSection(idx, -1)}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    aria-label="نقل للأعلى"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draftSections.length - 1}
                    onClick={() => moveSection(idx, 1)}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    aria-label="نقل للأسفل"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2.5 min-w-0">
                  <input
                    type="text"
                    value={sec.titleAr}
                    onChange={(e) => updateSection(sec.id, {titleAr: e.target.value})}
                    className="px-3 py-1.5 rounded-lg border border-[#DCE7EE] text-sm font-semibold text-[#1E3140]"
                    placeholder="عنوان القسم بالعربية"
                  />
                  <input
                    type="text"
                    value={sec.subtitleAr || ''}
                    onChange={(e) => updateSection(sec.id, {subtitleAr: e.target.value})}
                    className="px-3 py-1.5 rounded-lg border border-[#DCE7EE] text-xs text-[#536878]"
                    placeholder="وصف فرعي اختياري"
                  />
                  <select
                    value={sec.displayStyle}
                    onChange={(e) =>
                      updateSection(sec.id, {
                        displayStyle: e.target.value as HomeSectionConfig['displayStyle'],
                      })
                    }
                    className="px-3 py-1.5 rounded-lg border border-[#DCE7EE] text-xs font-medium text-[#354B5C]"
                  >
                    <option value="scroll">شريط تمرير أفقي</option>
                    <option value="grid">شبكة بطاقات</option>
                    <option value="banner">بانر / عرض واسع</option>
                  </select>
                </div>

                <div className="flex items-center gap-2 shrink-0 justify-end">
                  {['best_sellers', 'recommended', 'seasonal_campaigns'].includes(sec.id) && (
                    <button
                      type="button"
                      onClick={() => setEditingSectionProducts(sec.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#EDF5F9] hover:bg-[#DFEEF5] text-[11px] font-semibold text-[#1D6F8A] whitespace-nowrap"
                    >
                      منتجات مخصصة ({sec.selectedProductIds?.length || 0})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => updateSection(sec.id, {visible: !sec.visible})}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                      sec.visible
                        ? 'bg-[#E6F4EF] text-[#1E6652]'
                        : 'bg-[#EDF3F7] text-[#6C808F]'
                    }`}
                  >
                    {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{sec.visible ? 'ظاهر' : 'مخفي'}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {sortedBanners.map((b, idx) => (
            <div
              key={b.id}
              className="bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden flex flex-col sm:flex-row"
            >
              <div className="sm:w-56 h-36 sm:h-auto bg-[#EDF5F9] shrink-0 overflow-hidden">
                <img src={b.image} alt={b.titleAr} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-bold text-[#1E3140]">{b.titleAr}</h2>
                      <p className="text-xs text-[#536878] mt-1">{b.subtitleAr}</p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap ${
                        b.active ? 'bg-[#E6F4EF] text-[#1E6652]' : 'bg-[#EDF3F7] text-[#6C808F]'
                      }`}
                    >
                      {b.active ? 'نشط' : 'مخفي'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] text-[#6C808F] mt-2 tabular-nums">
                    <span>الزر: {b.ctaLabelAr}</span>
                    <span>الهدف: {b.targetType}</span>
                    <span>
                      الفترة: {b.startDate} → {b.endDate}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-1 pt-2 border-t border-[#EDF3F7]">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveBanner(idx, -1)}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sortedBanners.length - 1}
                    onClick={() => moveBanner(idx, 1)}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => saveBanner({...b, active: !b.active})}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9]"
                  >
                    {b.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingBanner({...b})}
                    className="p-1.5 rounded-lg text-[#1D6F8A] hover:bg-[#E5F1F6]"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteBannerTarget(b)}
                    className="p-1.5 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Custom Section Product Picker Modal */}
      {activeSectionPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4" role="dialog" aria-modal="true">
          <div className="animate-modal-pop bg-white rounded-2xl border border-[#DCE7EE] max-w-lg w-full max-h-[85vh] flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-[#DCE7EE] flex items-center justify-between">
              <h3 className="font-bold text-[#1E3140]">منتجات قسم «{activeSectionPicker.titleAr}»</h3>
              <button
                type="button"
                onClick={() => setEditingSectionProducts(null)}
                className="p-1 rounded-lg hover:bg-[#EDF5F9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2 flex-1">
              <p className="text-xs text-[#6C808F] mb-2">
                إذا لم تختر منتجات محددة، سيعرض القسم تلقائياً أنسب المنتجات حسب القاعدة الافتراضية.
              </p>
              {products.map((p) => {
                const checked = activeSectionPicker.selectedProductIds?.includes(p.id) || false;
                return (
                  <label
                    key={p.id}
                    className={`flex items-center gap-3 p-2 rounded-xl border cursor-pointer ${
                      checked ? 'bg-[#E5F1F6] border-[#1D6F8A]' : 'bg-[#F7FAFC] border-[#EDF3F7]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProductForSection(activeSectionPicker.id, p.id)}
                      className="accent-[#1D6F8A]"
                    />
                    <img src={p.image} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#1E3140] truncate">{p.nameAr}</p>
                      <p className="text-[11px] text-[#6C808F] truncate">{p.brand}</p>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="p-4 border-t border-[#DCE7EE] flex justify-end">
              <button
                type="button"
                onClick={() => setEditingSectionProducts(null)}
                className="px-4 py-2 rounded-xl bg-[#1D6F8A] text-white text-xs font-semibold"
              >
                تم
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Banner Add/Edit Modal */}
      {editingBanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveBanner}
            className="animate-modal-pop bg-white rounded-2xl border border-[#DCE7EE] max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-[#DCE7EE] flex items-center justify-between z-10">
              <h2 className="text-lg font-bold text-[#1E3140]">
                {editingBanner.id ? 'تعديل البانر الإعلاني' : 'إضافة بانر جديد'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingBanner(null)}
                className="p-1.5 rounded-lg hover:bg-[#EDF5F9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">العنوان الرئيسي *</label>
                <input
                  type="text"
                  value={editingBanner.titleAr}
                  onChange={(e) => setEditingBanner({...editingBanner, titleAr: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">النص الفرعي</label>
                <input
                  type="text"
                  value={editingBanner.subtitleAr}
                  onChange={(e) => setEditingBanner({...editingBanner, subtitleAr: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">نص الزر (CTA)</label>
                  <input
                    type="text"
                    value={editingBanner.ctaLabelAr}
                    onChange={(e) => setEditingBanner({...editingBanner, ctaLabelAr: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">لون السمة</label>
                  <select
                    value={editingBanner.accentTone}
                    onChange={(e) =>
                      setEditingBanner({
                        ...editingBanner,
                        accentTone: e.target.value as PromoBanner['accentTone'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  >
                    <option value="blue">أزرق طبي هادئ</option>
                    <option value="mint">أخضر نعناعي</option>
                    <option value="dark">متدرج داكن ناعم</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">وجهة الضغط</label>
                  <select
                    value={editingBanner.targetType}
                    onChange={(e) =>
                      setEditingBanner({
                        ...editingBanner,
                        targetType: e.target.value as PromoBanner['targetType'],
                        targetValue: '',
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  >
                    <option value="offers">صفحة العروض</option>
                    <option value="bundles">الباقات</option>
                    <option value="shop">المتجر الكامل</option>
                    <option value="category">قسم محدد</option>
                    <option value="brand">علامة تجارية محددة</option>
                    <option value="request">طلب توفير منتج</option>
                  </select>
                </div>

                {editingBanner.targetType === 'category' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#354B5C] mb-1">اختر القسم</label>
                    <select
                      value={editingBanner.targetValue || ''}
                      onChange={(e) => setEditingBanner({...editingBanner, targetValue: e.target.value})}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                    >
                      <option value="">-- اختر قسماً --</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nameAr}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {editingBanner.targetType === 'brand' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#354B5C] mb-1">اختر العلامة</label>
                    <select
                      value={editingBanner.targetValue || ''}
                      onChange={(e) => setEditingBanner({...editingBanner, targetValue: e.target.value})}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                    >
                      <option value="">-- اختر علامة --</option>
                      {brands.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.nameAr}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ البدء</label>
                  <input
                    type="date"
                    value={editingBanner.startDate}
                    onChange={(e) => setEditingBanner({...editingBanner, startDate: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ الانتهاء</label>
                  <input
                    type="date"
                    value={editingBanner.endDate}
                    onChange={(e) => setEditingBanner({...editingBanner, endDate: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-semibold text-[#354B5C]">صورة البانر</label>
                  <label className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#1D6F8A] hover:underline ${uploadingBanner ? 'opacity-60 pointer-events-none' : 'cursor-pointer'}`}>
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingBanner
                        ? isRtl
                          ? 'جاري الرفع إلى Drive...'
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
                      disabled={uploadingBanner}
                      onChange={(e) => void handleBannerImageUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="flex items-center gap-3">
                  {editingBanner.image && (
                    <img
                      src={editingBanner.image}
                      alt={editingBanner.titleAr || 'معاينة البانر'}
                      referrerPolicy="no-referrer"
                      className="w-20 h-12 rounded-lg object-cover border border-[#DCE7EE] shrink-0"
                    />
                  )}
                  <input
                    type="url"
                    dir="ltr"
                    value={editingBanner.image && !editingBanner.image.startsWith('data:') ? editingBanner.image : ''}
                    onChange={(e) => setEditingBanner({...editingBanner, image: e.target.value})}
                    placeholder="https://example.com/banner.jpg"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-xs focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setEditingBanner({...editingBanner, image: preset.url})}
                      className={`aspect-[16/10] rounded-lg overflow-hidden border-2 ${
                        editingBanner.image === preset.url ? 'border-[#1D6F8A]' : 'border-transparent'
                      }`}
                    >
                      <img src={preset.url} alt={preset.labelAr} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-[#354B5C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingBanner.active}
                  onChange={(e) => setEditingBanner({...editingBanner, active: e.target.checked})}
                  className="accent-[#267E66]"
                />
                <span>إظهار البانر بالصفحة الرئيسية</span>
              </label>
            </div>

            <div className="sticky bottom-0 bg-[#F7FAFC] px-6 py-4 border-t border-[#DCE7EE] flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingBanner(null)}
                className="px-4 py-2 rounded-xl bg-white border border-[#DCE7EE] text-sm font-medium text-[#536878]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press"
              >
                حفظ البانر
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteBannerTarget)}
        title="حذف البانر؟"
        message={`هل تريد حذف البانر «${deleteBannerTarget?.titleAr || ''}»؟`}
        confirmLabel="حذف"
        danger
        onCancel={() => setDeleteBannerTarget(null)}
        onConfirm={() => {
          if (deleteBannerTarget) deleteBanner(deleteBannerTarget.id);
          setDeleteBannerTarget(null);
        }}
      />
    </div>
  );
}
