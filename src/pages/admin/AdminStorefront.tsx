import React, {useEffect, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutTemplate,
  Maximize2,
  Palette,
  RotateCcw,
  Save,
  Sliders,
  Star,
  Type,
  Upload,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  DEFAULT_MEN_THEME,
  DEFAULT_STOREFRONT_CONFIG,
  DEFAULT_WOMEN_THEME,
} from '../../data/seedData';
import {
  StorefrontConfig,
  StorefrontFontFamily,
  StorefrontSectionKey,
  StorefrontShadowLevel,
  TargetAudience,
  ThemePalette,
} from '../../types/pharmacy';
import {LogoMark, ProductImage} from '../../components/Shared';
import {PromoCarouselEditor} from '../../components/admin/PromoCarouselEditor';
import {PromoStripEditor} from '../../components/admin/PromoStripEditor';
import {VisualStorefrontEditor} from '../../components/admin/VisualStorefrontEditor';

type StorefrontTab =
  | 'visual'
  | 'promo_strip'
  | 'promo_carousel'
  | 'layout'
  | 'sizes'
  | 'design'
  | 'content'
  | 'featured'
  | 'logo'
  | 'themes';

const SECTION_LABELS: Record<StorefrontSectionKey, {ar: string; en: string}> = {
  quick_contact: {ar: 'أزرار التواصل ومحادثة الصيدلي', en: 'Contact & Pharmacist Chat'},
  promo_carousel: {ar: 'الشرائح الترويجية العلوية', en: 'Top Promo Carousel'},
  categories: {ar: 'الأقسام الرئيسية', en: 'Main Categories'},
  featured_products: {ar: 'المنتجات المميزة', en: 'Featured Products'},
  discounted_products: {ar: 'المنتجات المخفضة', en: 'Discounted Products'},
  new_arrivals: {ar: 'وصل حديثاً', en: 'New Arrivals'},
  brands: {ar: 'العلامات التجارية', en: 'Brands'},
  trust_strip: {ar: 'معلومات الموقع وساعات العمل', en: 'Location & Hours'},
};

export function AdminStorefront() {
  const {
    locale,
    settings,
    storefrontConfig,
    products,
    adminAuth,
    remoteSync,
    uploadMediaAsset,
    updateSettings,
    saveStorefrontConfig,
    saveProduct,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [tab, setTab] = useState<StorefrontTab>('visual');
  const [draft, setDraft] = useState<StorefrontConfig>(storefrontConfig || DEFAULT_STOREFRONT_CONFIG);
  const [savingConfig, setSavingConfig] = useState(false);

  // Sync draft when remote settings hydrate
  useEffect(() => {
    setDraft(storefrontConfig || DEFAULT_STOREFRONT_CONFIG);
  }, [storefrontConfig]);

  // --- Logo draft state ---
  const [logoUrlDraft, setLogoUrlDraft] = useState<string>(settings.logoUrl || '');
  const [logoSizeDraft, setLogoSizeDraft] = useState<number>(settings.logoSizePx || 88);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // --- Themes draft state ---
  const [menThemeDraft, setMenThemeDraft] = useState<ThemePalette>(settings.menTheme || DEFAULT_MEN_THEME);
  const [womenThemeDraft, setWomenThemeDraft] = useState<ThemePalette>(settings.womenTheme || DEFAULT_WOMEN_THEME);

  const isRemoteSynced = adminAuth.status === 'authenticated' && remoteSync.mode === 'remote';

  const patchDraft = (patch: Partial<StorefrontConfig>) => {
    setDraft((prev) => ({...prev, ...patch}));
  };

  const moveSection = (idx: number, delta: number) => {
    const order = [...draft.sectionOrder];
    const target = idx + delta;
    if (target < 0 || target >= order.length) return;
    const [moved] = order.splice(idx, 1);
    order.splice(target, 0, moved);
    patchDraft({sectionOrder: order});
  };

  const toggleSectionVisibility = (key: StorefrontSectionKey) => {
    patchDraft({
      sectionVisibility: {
        ...draft.sectionVisibility,
        [key]: draft.sectionVisibility[key] === false ? true : false,
      },
    });
  };

  const toggleFeaturedSelection = (prodId: string) => {
    const current = draft.featuredProductIds || [];
    const exists = current.includes(prodId);
    patchDraft({
      featuredProductIds: exists ? current.filter((id) => id !== prodId) : [...current, prodId],
    });
  };

  const handlePublishConfig = async () => {
    setSavingConfig(true);
    try {
      await saveStorefrontConfig(draft);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (adminAuth.status === 'authenticated') {
      setUploadingLogo(true);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'logo',
        entityId: 'pharmacy-logo',
        sortOrder: 0,
        preserveTransparency: true,
        maxDimension: 640,
      });
      setUploadingLogo(false);
      if (uploaded?.imageUrl) setLogoUrlDraft(uploaded.imageUrl);
      return;
    }
    if (file.size > 450 * 1024) {
      notify('حجم الشعار كبير للتخزين المحلي. يُنصح بأصغر من 450 كيلوبايت.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLogoUrlDraft(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const tabs: {id: StorefrontTab; label: string; icon: typeof Palette}[] = [
    {id: 'visual', label: 'تصميم واجهة المتجر', icon: Palette},
    {id: 'promo_strip', label: 'الشريط أسفل الشعار', icon: Sliders},
    {id: 'promo_carousel', label: 'الشرائح الترويجية', icon: Sliders},
    {id: 'layout', label: 'التخطيط والأقسام', icon: LayoutTemplate},
    {id: 'sizes', label: 'الأحجام والأبعاد', icon: Maximize2},
    {id: 'design', label: 'الألوان والخطوط', icon: Palette},
    {id: 'content', label: 'النصوص (AR/EN)', icon: Type},
    {id: 'featured', label: 'المنتجات المميزة', icon: Star},
    {id: 'logo', label: 'الشعار', icon: ImageIcon},
    {id: 'themes', label: 'ثيم الرجال/النساء', icon: Palette},
  ];

  const showPublishBar =
    tab === 'layout' || tab === 'sizes' || tab === 'design' || tab === 'content' || tab === 'featured';

  return (
    <div className="fade-enter space-y-5 pb-20">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#1E3140]">
          {isRtl ? 'محرر مظهر ومحتوى المتجر الموحّد' : 'Unified Storefront Appearance & Content Editor'}
        </h1>
        <p className="text-xs sm:text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'تحكم كامل في الشرائح الترويجية، التخطيط، الأحجام، الألوان، الخطوط، والنصوص العربية والإنجليزية مع معاينة حية.'
            : 'Control promotional slides, layout, sizes, colors, typography, and AR/EN copy with live preview.'}
        </p>
      </div>

      {/* Sync status banner */}
      {showPublishBar && (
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
              ? 'متصل بـ Google Sheets (مفتاح storefrontConfig): أي نشر سيظهر تلقائياً على جميع أجهزة العملاء.'
              : 'المزامنة المركزية غير متاحة حالياً. التعديلات تُحفظ محلياً في هذا المتصفح فقط.'}
          </span>
        </div>
      )}

      {/* Horizontal scrollable mobile-friendly tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`btn-press inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold border whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                  : 'bg-white text-[#536878] border-[#DCE7EE] hover:bg-[#EDF5F9]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* === TAB 0: VISUAL STOREFRONT EDITOR === */}
      {tab === 'visual' && <VisualStorefrontEditor />}

      {/* === TAB 0.5: PROMO STRIP UNDER LOGO EDITOR === */}
      {tab === 'promo_strip' && <PromoStripEditor />}

      {/* === TAB 1: PROMO CAROUSEL EDITOR === */}
      {tab === 'promo_carousel' && <PromoCarouselEditor />}

      {/* === TAB 2: LAYOUT & SECTIONS === */}
      {tab === 'layout' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 space-y-3">
            <h2 className="text-base font-extrabold text-[#1E3140]">ترتيب وإظهار أقسام الصفحة الرئيسية</h2>
            <div className="space-y-2">
              {draft.sectionOrder.map((key, idx) => {
                const visible = draft.sectionVisibility[key] !== false;
                return (
                  <div
                    key={key}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                      visible ? 'bg-white border-[#DCE7EE]' : 'bg-[#F7FAFC] border-[#E6EDF2] opacity-75'
                    }`}
                  >
                    <span className="text-sm font-bold text-[#1E3140] truncate">
                      {idx + 1}. {SECTION_LABELS[key]?.ar || key}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        className="p-2 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                        aria-label="نقل للأعلى"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.sectionOrder.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        className="p-2 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                        aria-label="نقل للأسفل"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSectionVisibility(key)}
                        className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-bold ${
                          visible ? 'bg-[#E6F4EF] text-[#1E6652]' : 'bg-[#EDF3F7] text-[#6C808F]'
                        }`}
                      >
                        {visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                        <span className="hidden sm:inline">{visible ? 'ظاهر' : 'مخفي'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 space-y-4">
            <h2 className="text-base font-extrabold text-[#1E3140]">خيارات العرض والتمرير</h2>

            <label className="flex items-center justify-between gap-2 text-sm font-semibold text-[#1E3140] cursor-pointer">
              <span>إظهار شريط الروابط العلوي</span>
              <input
                type="checkbox"
                checked={draft.showTopStrip !== false}
                onChange={(e) => patchDraft({showTopStrip: e.target.checked})}
                className="w-5 h-5 accent-[#267E66]"
              />
            </label>

            <label className="flex items-center justify-between gap-2 text-sm font-semibold text-[#1E3140] cursor-pointer">
              <span>تحريك الكاروسيل تلقائياً</span>
              <input
                type="checkbox"
                checked={draft.carouselAutoplay !== false}
                onChange={(e) => patchDraft({carouselAutoplay: e.target.checked})}
                className="w-5 h-5 accent-[#267E66]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#354B5C]">نمط قسم المنتجات المميزة</span>
              <select
                value={draft.featuredLayout}
                onChange={(e) => patchDraft({featuredLayout: e.target.value as 'carousel' | 'grid'})}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
              >
                <option value="carousel">كاروسيل أفقي قابل للسحب</option>
                <option value="grid">شبكة عمودية</option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#354B5C]">أعمدة الموبايل</span>
                <select
                  value={draft.featuredMobileCols}
                  onChange={(e) => patchDraft({featuredMobileCols: Number(e.target.value) === 2 ? 2 : 3})}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                >
                  <option value={2}>2 منتجات</option>
                  <option value={3}>3 منتجات</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#354B5C]">أعمدة الكمبيوتر</span>
                <select
                  value={draft.featuredDesktopCols}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    patchDraft({featuredDesktopCols: n === 4 ? 4 : n === 6 ? 6 : 5});
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                >
                  <option value={4}>4 أعمدة</option>
                  <option value={5}>5 أعمدة</option>
                  <option value={6}>6 أعمدة</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#354B5C] tabular-nums">
                سرعة الكاروسيل: {(draft.carouselIntervalMs / 1000).toFixed(1)} ثانية
              </span>
              <input
                type="range"
                min={1800}
                max={9000}
                step={200}
                value={draft.carouselIntervalMs}
                onChange={(e) => patchDraft({carouselIntervalMs: Number(e.target.value)})}
                className="w-full accent-[#1D6F8A]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#354B5C] tabular-nums">
                المسافة العمودية بين الأقسام: {draft.sectionPaddingYPx}px
              </span>
              <input
                type="range"
                min={8}
                max={48}
                step={2}
                value={draft.sectionPaddingYPx}
                onChange={(e) => patchDraft({sectionPaddingYPx: Number(e.target.value)})}
                className="w-full accent-[#1D6F8A]"
              />
            </label>
          </div>
        </div>
      )}

      {/* === TAB 3: SIZES === */}
      {tab === 'sizes' && (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
          {[
            {key: 'headerHeightPx', label: 'ارتفاع الشريط العلوي (Header)', min: 48, max: 96},
            {key: 'logoSizePx', label: 'حجم الشعار', min: 36, max: 160},
            {key: 'categoryIconSizePx', label: 'حجم أيقونات الأقسام', min: 40, max: 88},
            {key: 'categoryCardWidthPx', label: 'عرض بطاقة القسم', min: 60, max: 120},
            {key: 'productCardWidthPx', label: 'عرض بطاقة المنتج (في الكاروسيل)', min: 126, max: 240},
            {key: 'productImageHeightPx', label: 'ارتفاع صورة المنتج', min: 90, max: 220},
            {key: 'promoHeightPx', label: 'ارتفاع الشرائح الترويجية الافتراضي', min: 120, max: 360},
            {key: 'buttonHeightPx', label: 'ارتفاع الأزرار', min: 32, max: 54},
          ].map((item) => {
            const val = Number(draft[item.key as keyof StorefrontConfig] || item.min);
            return (
              <label key={item.key} className="block space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-[#354B5C]">
                  <span>{item.label}</span>
                  <span className="text-[#1D6F8A] tabular-nums">{val}px</span>
                </div>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={2}
                  value={val}
                  onChange={(e) => patchDraft({[item.key]: Number(e.target.value)} as Partial<StorefrontConfig>)}
                  className="w-full accent-[#1D6F8A]"
                />
              </label>
            );
          })}
        </div>
      )}

      {/* === TAB 4: COLORS, TYPOGRAPHY & DESIGN === */}
      {tab === 'design' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-6 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                {key: 'primaryColor', label: 'اللون الأساسي'},
                {key: 'primaryHoverColor', label: 'عند التمرير'},
                {key: 'accentColor', label: 'لون ثانوي'},
                {key: 'backgroundColor', label: 'خلفية الصفحة'},
                {key: 'surfaceColor', label: 'لون البطاقات'},
                {key: 'textColor', label: 'لون النصوص'},
                {key: 'buttonBgColor', label: 'خلفية الأزرار'},
                {key: 'buttonTextColor', label: 'نص الأزرار'},
                {key: 'borderColor', label: 'لون الحدود'},
              ].map((c) => {
                const value = String(draft[c.key as keyof StorefrontConfig] || '#1D6F8A');
                return (
                  <label key={c.key} className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">{c.label}</span>
                    <div className="flex items-center gap-2 border border-[#DCE7EE] rounded-xl p-1.5">
                      <input
                        type="color"
                        value={value}
                        onChange={(e) => patchDraft({[c.key]: e.target.value} as Partial<StorefrontConfig>)}
                        className="w-8 h-8 rounded cursor-pointer border-0"
                      />
                      <span className="text-[11px] font-mono truncate">{value}</span>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#EDF3F7]">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#354B5C]">الخط العربي</span>
                <select
                  value={draft.fontFamily}
                  onChange={(e) => patchDraft({fontFamily: e.target.value as StorefrontFontFamily})}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                >
                  <option value="Tajawal">Tajawal (الافتراضي)</option>
                  <option value="Cairo">Cairo</option>
                  <option value="IBM Plex Sans Arabic">IBM Plex Sans Arabic</option>
                  <option value="system">خط النظام</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#354B5C]">مستوى الظل</span>
                <select
                  value={draft.shadowLevel}
                  onChange={(e) => patchDraft({shadowLevel: e.target.value as StorefrontShadowLevel})}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                >
                  <option value="none">بدون ظل</option>
                  <option value="sm">ناعم (افتراضي)</option>
                  <option value="md">واضح</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#354B5C] tabular-nums">
                  استدارة الحواف: {draft.borderRadiusPx}px
                </span>
                <input
                  type="range"
                  min={0}
                  max={28}
                  value={draft.borderRadiusPx}
                  onChange={(e) => patchDraft({borderRadiusPx: Number(e.target.value)})}
                  className="w-full accent-[#1D6F8A]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#354B5C] tabular-nums">
                  حجم العناوين: {draft.headingSizePx}px
                </span>
                <input
                  type="range"
                  min={16}
                  max={32}
                  value={draft.headingSizePx}
                  onChange={(e) => patchDraft({headingSizePx: Number(e.target.value)})}
                  className="w-full accent-[#1D6F8A]"
                />
              </label>
            </div>
          </div>

          {/* Live Design Preview Card */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] p-4 space-y-3">
            <span className="text-xs font-extrabold text-[#1E3140]">معاينة حية للتصميم قبل النشر</span>
            <div
              className="p-4 space-y-3 border"
              style={{
                backgroundColor: draft.backgroundColor,
                borderColor: draft.borderColor,
                borderRadius: `${draft.borderRadiusPx}px`,
                color: draft.textColor,
              }}
            >
              <p className="font-extrabold" style={{fontSize: `${draft.headingSizePx}px`}}>
                {draft.featuredHeadingAr}
              </p>
              <div
                className="p-3 border space-y-2"
                style={{
                  backgroundColor: draft.surfaceColor,
                  borderColor: draft.borderColor,
                  borderRadius: `${Math.max(4, draft.borderRadiusPx - 2)}px`,
                }}
              >
                <p className="text-sm font-bold">منتج معاينة تجريبي للتنسيق</p>
                <p className="text-xs" style={{color: draft.mutedTextColor}}>
                  25.00 د.ل
                </p>
                <span
                  className="inline-flex items-center justify-center px-4 font-bold text-xs"
                  style={{
                    backgroundColor: draft.buttonBgColor,
                    color: draft.buttonTextColor,
                    borderRadius: `${Math.max(4, draft.borderRadiusPx - 4)}px`,
                    height: `${draft.buttonHeightPx}px`,
                  }}
                >
                  {draft.viewAllProductsLabelAr}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_STOREFRONT_CONFIG)}
              className="btn-press inline-flex items-center gap-1.5 text-xs font-bold text-[#536878] hover:text-[#1D6F8A]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الإعدادات الافتراضية</span>
            </button>
          </div>
        </div>
      )}

      {/* === TAB 5: TEXT & CONTENT (AR/EN INDEPENDENTLY) === */}
      {tab === 'content' && (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#1E3140]">تخصيص النصوص والعناوين (عربي / إنجليزي)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {[
              {ar: 'pharmacyNameAr', en: 'pharmacyNameEn', label: 'اسم الصيدلية'},
              {ar: 'searchPlaceholderAr', en: 'searchPlaceholderEn', label: 'نص البحث'},
              {ar: 'featuredHeadingAr', en: 'featuredHeadingEn', label: 'عنوان المنتجات المميزة'},
              {ar: 'viewAllProductsLabelAr', en: 'viewAllProductsLabelEn', label: 'زر عرض جميع المنتجات'},
              {ar: 'categoriesHeadingAr', en: 'categoriesHeadingEn', label: 'عنوان الأقسام'},
              {ar: 'discountedHeadingAr', en: 'discountedHeadingEn', label: 'عنوان المخفضة'},
              {ar: 'newArrivalsHeadingAr', en: 'newArrivalsHeadingEn', label: 'عنوان وصل حديثاً'},
              {ar: 'brandsHeadingAr', en: 'brandsHeadingEn', label: 'عنوان العلامات التجارية'},
              {ar: 'contactPharmacyLabelAr', en: 'contactPharmacyLabelEn', label: 'زر تواصل مع الصيدلية'},
              {ar: 'chatPharmacistLabelAr', en: 'chatPharmacistLabelEn', label: 'زر محادثة الصيدلي'},
              {ar: 'navHomeLabelAr', en: 'navHomeLabelEn', label: 'رابط الرئيسية'},
              {ar: 'navShopLabelAr', en: 'navShopLabelEn', label: 'رابط المنتجات'},
              {ar: 'navOffersLabelAr', en: 'navOffersLabelEn', label: 'رابط العروض'},
              {ar: 'navAccountLabelAr', en: 'navAccountLabelEn', label: 'رابط حسابي'},
            ].map((pair) => (
              <React.Fragment key={pair.ar}>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#354B5C]">{pair.label} (عربي)</span>
                  <input
                    type="text"
                    value={String(draft[pair.ar as keyof StorefrontConfig] || '')}
                    onChange={(e) => patchDraft({[pair.ar]: e.target.value} as Partial<StorefrontConfig>)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#354B5C]">{pair.label} (English)</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={String(draft[pair.en as keyof StorefrontConfig] || '')}
                    onChange={(e) => patchDraft({[pair.en]: e.target.value} as Partial<StorefrontConfig>)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE7EE] text-sm"
                  />
                </label>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* === TAB 6: FEATURED PRODUCTS === */}
      {tab === 'featured' && (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-[#1E3140]">اختيار منتجات الكاروسيل المميزة وتخصيص الفئة</h2>
            <p className="text-xs text-[#6C808F]">
              المنتجات المختارة بالعلامة الخضراء تظهر أولاً في كاروسيل الرئيسية ({draft.featuredProductIds.length} محدد).
            </p>
          </div>
          <div className="divide-y divide-[#EDF3F7] max-h-[520px] overflow-y-auto">
            {products.map((p) => {
              const inList = (draft.featuredProductIds || []).includes(p.id);
              return (
                <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#EDF5F9] shrink-0">
                      <ProductImage src={p.image} alt={p.nameAr} className="w-full h-full" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1E3140] truncate">{p.nameAr}</p>
                      <p className="text-[11px] text-[#6C808F]">{p.brand}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFeaturedSelection(p.id)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border ${
                        inList
                          ? 'bg-[#E6F4EF] text-[#1E6652] border-[#C6E4D9]'
                          : 'bg-[#F7FAFC] text-[#536878] border-[#DCE7EE]'
                      }`}
                    >
                      {inList ? 'في الكاروسيل ✓' : '+ للكاروسيل'}
                    </button>
                    <select
                      value={p.targetAudience || 'shared'}
                      onChange={(e) => void saveProduct({...p, targetAudience: e.target.value as TargetAudience})}
                      className="min-h-[38px] px-2.5 rounded-xl border border-[#DCE7EE] text-xs font-medium"
                    >
                      <option value="shared">مشترك</option>
                      <option value="men">الرجال</option>
                      <option value="women">النساء</option>
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === TAB 7: LOGO === */}
      {tab === 'logo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE7EE] p-5 space-y-4">
            <h2 className="text-base font-extrabold text-[#1E3140]">إعدادات شعار الصيدلية</h2>
            <div className="flex flex-wrap items-center gap-3">
              <label className={`btn-press inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#1D6F8A] text-white text-sm font-bold ${uploadingLogo ? 'opacity-60' : 'cursor-pointer'}`}>
                <Upload className="w-4 h-4" />
                <span>{uploadingLogo ? 'جاري الرفع...' : 'رفع شعار جديد'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingLogo}
                  onChange={(e) => void handleLogoUpload(e)}
                  className="hidden"
                />
              </label>
              {logoUrlDraft && (
                <button
                  type="button"
                  onClick={() => setLogoUrlDraft('')}
                  className="min-h-[44px] px-4 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-sm font-bold"
                >
                  استعادة الافتراضي
                </button>
              )}
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-[#354B5C] tabular-nums">ارتفاع الشعار: {logoSizeDraft}px</span>
              <input
                type="range"
                min={48}
                max={160}
                step={4}
                value={logoSizeDraft}
                onChange={(e) => setLogoSizeDraft(Number(e.target.value))}
                className="w-full accent-[#1D6F8A]"
              />
            </label>
            <button
              type="button"
              onClick={() => void updateSettings({...settings, logoUrl: logoUrlDraft, logoSizePx: logoSizeDraft})}
              className="btn-press inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#267E66] text-white text-sm font-bold"
            >
              <Save className="w-4 h-4" />
              <span>حفظ الشعار</span>
            </button>
          </div>
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] p-5 flex flex-col items-center justify-center gap-3 min-h-[180px]">
            <LogoMark logoUrl={logoUrlDraft} heightPx={logoSizeDraft} framed={Boolean(logoUrlDraft)} alt={settings.nameAr} />
            <p className="text-sm font-extrabold text-[#1E3140]">{settings.nameAr}</p>
          </div>
        </div>
      )}

      {/* === TAB 8: MEN / WOMEN THEMES === */}
      {tab === 'themes' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {[
              {label: 'ثيم الرجال', value: menThemeDraft, set: setMenThemeDraft, def: DEFAULT_MEN_THEME},
              {label: 'ثيم النساء', value: womenThemeDraft, set: setWomenThemeDraft, def: DEFAULT_WOMEN_THEME},
            ].map((t) => (
              <div key={t.label} className="bg-white rounded-2xl border border-[#DCE7EE] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-[#1E3140]">{t.label}</h2>
                  <button
                    type="button"
                    onClick={() => t.set(t.def)}
                    className="text-xs font-bold text-[#536878] hover:text-[#1D6F8A] inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>افتراضي</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(['primary', 'primaryHover', 'accent', 'soft'] as const).map((k) => (
                    <label key={k} className="block space-y-1">
                      <span className="text-xs font-bold text-[#354B5C]">{k}</span>
                      <input
                        type="color"
                        value={t.value[k]}
                        onChange={(e) => t.set({...t.value, [k]: e.target.value})}
                        className="w-full h-10 rounded-xl border border-[#DCE7EE] p-1 cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void updateSettings({...settings, menTheme: menThemeDraft, womenTheme: womenThemeDraft})}
            className="btn-press inline-flex items-center gap-2 min-h-[44px] px-6 rounded-xl bg-[#267E66] text-white text-sm font-bold"
          >
            <Save className="w-4 h-4" />
            <span>حفظ الثيمات</span>
          </button>
        </div>
      )}

      {/* Sticky Mobile-Friendly Save & Publish Bar */}
      {showPublishBar && (
        <div className="fixed bottom-3 inset-x-3 sm:inset-x-auto sm:end-6 z-40">
          <div className="bg-white/95 backdrop-blur-md border border-[#CBD9E2] shadow-xl rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-[#536878]">
              {isRemoteSynced ? 'جاهز للنشر عبر جميع الأجهزة' : 'حفظ محلي مؤقت'}
            </span>
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handlePublishConfig()}
              className="btn-press inline-flex items-center gap-2 min-h-[42px] px-5 rounded-xl bg-[#267E66] hover:bg-[#1E6652] disabled:opacity-60 text-white text-sm font-bold whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{savingConfig ? 'جاري النشر...' : 'حفظ ونشر الواجهة'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
