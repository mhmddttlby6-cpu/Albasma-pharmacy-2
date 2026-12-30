import React, {useEffect, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  List,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  TopNavIconName,
  TopNavItemConfig,
  TopNavTargetRoute,
  TopNavTone,
} from '../../types/pharmacy';
import {TOP_NAV_ICON_MAP, TOP_NAV_TONE_STYLES} from '../../components/TopPromoNavStrip';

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
    topNavItems,
    adminAuth,
    remoteSync,
    saveTopNavItems,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [draftTopNav, setDraftTopNav] = useState<TopNavItemConfig[]>(() =>
    [...topNavItems].sort((a, b) => (a.order || 0) - (b.order || 0)),
  );
  const [saving, setSaving] = useState(false);

  // Sync local draft whenever remote/context topNavItems update (e.g. after remote hydration).
  useEffect(() => {
    setDraftTopNav([...topNavItems].sort((a, b) => (a.order || 0) - (b.order || 0)));
  }, [topNavItems]);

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

  const handleSaveTopNav = async () => {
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
    setSaving(true);
    try {
      await saveTopNavItems(cleaned);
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
          <h1 className="text-2xl font-bold text-[#1E3140] flex items-center gap-2">
            <List className="w-6 h-6 text-[#1D6F8A]" />
            <span>{isRtl ? 'شريط التنقل العلوي للصفحة الرئيسية' : 'Homepage Top Navigation Strip'}</span>
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'إدارة الروابط والعروض التي تظهر في الشريط العلوي القابل للسحب فوق مربع البحث مباشرة.'
              : 'Configure the horizontally scrollable promotional strip above the homepage search bar.'}
          </p>
        </div>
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
            disabled={saving}
            onClick={() => void handleSaveTopNav()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] disabled:opacity-60 text-white text-sm font-semibold btn-press whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? isRtl
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isRtl
                ? 'حفظ الشريط العلوي'
                : 'Save Top Strip'}
            </span>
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
              ? 'متصل بـ Google Sheets (ورقة Settings / المفتاح topNavItems): أي حفظ هنا سيظهر تلقائياً لجميع العملاء على مختلف الأجهزة.'
              : 'Connected to Google Sheets (Settings / topNavItems): saved changes sync across all customer devices.'
            : isRtl
            ? 'تنبيه: المزامنة المركزية غير متاحة حالياً أو لست مسجّل الدخول كمشرف. التعديلات ستُحفظ محلياً في هذا المتصفح فقط ولن تظهر للأجهزة الأخرى حتى تتصل بالخادم.'
            : 'Notice: Remote sync is unavailable or you are not signed in as admin. Changes will be saved in this browser only and will not appear on other devices.'}
        </span>
      </div>

      {/* Fixed layout note */}
      <p className="text-xs text-[#536878] bg-[#F4F8FB] border border-[#DCE7EE] rounded-xl px-3.5 py-2.5 leading-relaxed">
        {isRtl
          ? 'تعتمد الصفحة الرئيسية ترتيباً ثابتاً ومُحسَّناً للموبايل (الشريط العلوي ← الشعار ← البحث ← الأقسام ← شبكة المنتجات ← المخفضة ← وصل حديثاً ← العلامات التجارية)، لذا تم إخفاء تبويبي ترتيب الأقسام والبانرات غير المستخدمين لمنع الإعدادات المضللة.'
          : 'The storefront uses the fixed mobile-first layout (Top Strip → Header → Search → Categories → Product Grid → Discounted → New Arrivals → Brands), so the unused section-order and banner tabs are removed.'}
      </p>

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
                    aria-label={isRtl ? 'نقل للأعلى' : 'Move up'}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draftTopNav.length - 1}
                    onClick={() => moveTopNavItem(idx, 1)}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    aria-label={isRtl ? 'نقل للأسفل' : 'Move down'}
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
                    <span>{item.visible ? (isRtl ? 'مفعّل' : 'Visible') : isRtl ? 'مخفي' : 'Hidden'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeTopNavItem(item.id)}
                    className="p-1.5 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                    aria-label={isRtl ? 'حذف' : 'Delete'}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
