import React, {useMemo, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutTemplate,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {DEFAULT_MEN_THEME, DEFAULT_WOMEN_THEME, IMAGE_PRESETS} from '../../data/seedData';
import {
  HomeSectionConfig,
  PromoBanner,
  TargetAudience,
  ThemePalette,
} from '../../types/pharmacy';
import {AUDIENCE_LABELS} from '../../utils/arabicSearch';
import {PromoCarousel} from '../../components/PromoCarousel';
import {ConfirmModal, LogoMark, ProductImage} from '../../components/Shared';

type StorefrontTab = 'logo' | 'themes' | 'carousel' | 'sections';

interface BannerFormState {
  id?: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  ctaLabelAr: string;
  ctaLabelEn: string;
  image: string;
  targetType: PromoBanner['targetType'];
  targetValue: string;
  accentTone: 'blue' | 'mint' | 'dark';
  targetAudience: TargetAudience;
  startDate: string;
  endDate: string;
  order: number;
  active: boolean;
}

export function AdminStorefront() {
  const {
    locale,
    settings,
    banners,
    products,
    categories,
    brands,
    homeSections,
    adminAuth,
    uploadMediaAsset,
    updateSettings,
    saveBanner,
    deleteBanner,
    reorderBanners,
    saveHomeSections,
    saveProduct,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [tab, setTab] = useState<StorefrontTab>('logo');

  // --- Logo draft state (preview before saving!) ---
  const [logoUrlDraft, setLogoUrlDraft] = useState<string>(settings.logoUrl || '');
  const [logoSizeDraft, setLogoSizeDraft] = useState<number>(settings.logoSizePx || 88);

  // --- Themes & promo labels draft state ---
  const [menThemeDraft, setMenThemeDraft] = useState<ThemePalette>(
    settings.menTheme || DEFAULT_MEN_THEME,
  );
  const [womenThemeDraft, setWomenThemeDraft] = useState<ThemePalette>(
    settings.womenTheme || DEFAULT_WOMEN_THEME,
  );
  const [menPromoTitle, setMenPromoTitle] = useState(settings.menPromoTitleAr || 'ركن العناية للرجال');
  const [menPromoSubtitle, setMenPromoSubtitle] = useState(
    settings.menPromoSubtitleAr || '',
  );
  const [womenPromoTitle, setWomenPromoTitle] = useState(
    settings.womenPromoTitleAr || 'ركن العناية للنساء',
  );
  const [womenPromoSubtitle, setWomenPromoSubtitle] = useState(
    settings.womenPromoSubtitleAr || '',
  );

  // --- Carousel settings & slides state ---
  const [autoplayDraft, setAutoplayDraft] = useState<boolean>(
    settings.carouselAutoplay !== false,
  );
  const [intervalSecDraft, setIntervalSecDraft] = useState<number>(
    Math.round((settings.carouselIntervalMs || 5000) / 1000),
  );
  const [previewMode, setPreviewMode] = useState<'all' | 'men' | 'women'>('all');
  const [editingBanner, setEditingBanner] = useState<BannerFormState | null>(null);
  const [deleteBannerTarget, setDeleteBannerTarget] = useState<PromoBanner | null>(null);

  // --- Home sections draft state ---
  const [sectionsDraft, setSectionsDraft] = useState<HomeSectionConfig[]>(() =>
    [...homeSections].sort((a, b) => a.order - b.order),
  );

  const sortedBanners = useMemo(
    () => [...banners].sort((a, b) => a.order - b.order),
    [banners],
  );

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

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
      if (uploaded?.imageUrl) {
        setLogoUrlDraft(uploaded.imageUrl);
      }
      return;
    }

    if (file.size > 450 * 1024) {
      notify(
        'حجم الشعار كبير للتخزين المحلي. يُنصح بصورة PNG/WebP/JPG أصغر من 450 كيلوبايت.',
        'warning',
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      notify('تعذّرت قراءة ملف الشعار. يرجى اختيار ملف صورة صالح.', 'warning');
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoUrlDraft(reader.result);
        notify('تم تحميل معاينة الشعار. اضغط «حفظ إعدادات الشعار» للتطبيق على المتجر.', 'info');
      }
    };
    reader.readAsDataURL(file);
  };

  const saveLogoSettings = () => {
    updateSettings({
      ...settings,
      logoUrl: logoUrlDraft,
      logoSizePx: Math.max(48, Math.min(160, logoSizeDraft)),
    });
  };

  const saveThemeSettings = () => {
    updateSettings({
      ...settings,
      menTheme: menThemeDraft,
      womenTheme: womenThemeDraft,
      menPromoTitleAr: menPromoTitle.trim() || 'ركن العناية للرجال',
      menPromoSubtitleAr: menPromoSubtitle.trim(),
      womenPromoTitleAr: womenPromoTitle.trim() || 'ركن العناية للنساء',
      womenPromoSubtitleAr: womenPromoSubtitle.trim(),
    });
  };

  const saveCarouselSettings = () => {
    const clampedSec = Math.max(2, Math.min(15, Number(intervalSecDraft) || 5));
    setIntervalSecDraft(clampedSec);
    updateSettings({
      ...settings,
      carouselAutoplay: autoplayDraft,
      carouselIntervalMs: clampedSec * 1000,
    });
  };

  const openNewBanner = () => {
    const today = new Date().toISOString().split('T')[0];
    const future = new Date(Date.now() + 60 * 86400000).toISOString().split('T')[0];
    setEditingBanner({
      id: `ban-${Date.now()}`,
      titleAr: '',
      titleEn: '',
      subtitleAr: '',
      subtitleEn: '',
      ctaLabelAr: 'تصفح الآن',
      ctaLabelEn: 'Explore',
      image: IMAGE_PRESETS[0].url,
      targetType: 'offers',
      targetValue: '',
      accentTone: 'blue',
      targetAudience: 'shared',
      startDate: today,
      endDate: future,
      order: sortedBanners.length + 1,
      active: true,
    });
  };

  const openEditBanner = (b: PromoBanner) => {
    setEditingBanner({
      id: b.id,
      titleAr: b.titleAr,
      titleEn: b.titleEn,
      subtitleAr: b.subtitleAr,
      subtitleEn: b.subtitleEn,
      ctaLabelAr: b.ctaLabelAr,
      ctaLabelEn: b.ctaLabelEn,
      image: b.image,
      targetType: b.targetType,
      targetValue: b.targetValue || '',
      accentTone: b.accentTone,
      targetAudience: b.targetAudience || 'shared',
      startDate: b.startDate,
      endDate: b.endDate,
      order: b.order,
      active: b.active,
    });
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
      notify('حجم الصورة كبير للتخزين المحلي. يرجى اختيار صورة أقل من 600 كيلوبايت.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      notify('تعذّرت قراءة ملف صورة الشريحة. يرجى اختيار صورة صالحة.', 'warning');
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
      notify('يرجى إدخال عنوان الشريحة بالعربية.', 'warning');
      return;
    }
    saveBanner({
      ...editingBanner,
      titleAr: editingBanner.titleAr.trim(),
      titleEn: editingBanner.titleEn.trim() || editingBanner.titleAr.trim(),
      subtitleAr: editingBanner.subtitleAr.trim(),
      subtitleEn: editingBanner.subtitleEn.trim(),
      ctaLabelAr: editingBanner.ctaLabelAr.trim() || 'تصفح الآن',
      ctaLabelEn: editingBanner.ctaLabelEn.trim() || 'Explore',
      targetValue: editingBanner.targetValue || undefined,
    });
    setEditingBanner(null);
  };

  const moveBanner = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= sortedBanners.length) return;
    const next = [...sortedBanners];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    reorderBanners(next);
  };

  const moveSection = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= sectionsDraft.length) return;
    const next = [...sectionsDraft];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setSectionsDraft(next.map((s, i) => ({...s, order: i + 1})));
  };

  const toggleProductFeatured = (prodId: string) => {
    const p = products.find((x) => x.id === prodId);
    if (!p) return;
    saveProduct({...p, featured: !p.featured});
  };

  const updateProductAudience = (prodId: string, audience: TargetAudience) => {
    const p = products.find((x) => x.id === prodId);
    if (!p) return;
    saveProduct({...p, targetAudience: audience});
  };

  const tabs: {id: StorefrontTab; label: string; icon: typeof Palette}[] = [
    {id: 'logo', label: 'الشعار وحجمه', icon: ImageIcon},
    {id: 'themes', label: 'ألوان الرجال والنساء', icon: Palette},
    {id: 'carousel', label: 'كاروسيل الرئيسية', icon: LayoutTemplate},
    {id: 'sections', label: 'الأقسام والمنتجات المميزة', icon: Star},
  ];

  return (
    <div className="fade-enter space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1E3140]">
          {isRtl ? 'تخصيص واجهة المتجر' : 'Storefront Customization'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'تحكم في شعار الصيدلية، ثيمات الرجال والنساء، صور الكاروسيل، ترتيب أقسام الرئيسية، والمنتجات المميزة (تُحفظ محلياً في المتصفح).'
            : 'Manage pharmacy logo, Men/Women themes, carousel slides, homepage section order, and featured products.'}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border whitespace-nowrap ${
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

      {/* === TAB 1: LOGO MANAGEMENT === */}
      {tab === 'logo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE7EE] p-6 space-y-5">
            <h2 className="text-lg font-bold text-[#1E3140]">إعدادات شعار الصيدلية</h2>
            <p className="text-xs text-[#6C808F] leading-relaxed">
              {adminAuth.status === 'authenticated'
                ? 'تُضغط الشعارات (PNG شفافة، WebP، JPG) وتُرفع بأمان إلى مجلد storefront في Google Drive مع حظر ملفات SVG للحماية.'
                : 'يدعم ملفات PNG الشفافة، WebP، وJPG مع الحفاظ التلقائي على الأبعاد دون تشويه (محلياً أقل من 450KB).'}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <label className={`btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold ${uploadingLogo ? 'opacity-60 pointer-events-none' : 'cursor-pointer'}`}>
                <Upload className="w-4 h-4" />
                <span>
                  {uploadingLogo
                    ? 'جاري الرفع إلى Drive...'
                    : logoUrlDraft
                    ? 'استبدال الشعار'
                    : 'رفع شعار جديد'}
                </span>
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
                  className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-sm font-semibold hover:opacity-90"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>استعادة الشعار الافتراضي</span>
                </button>
              )}
            </div>

            <input
              type="url"
              dir="ltr"
              value={logoUrlDraft && !logoUrlDraft.startsWith('data:') ? logoUrlDraft : ''}
              onChange={(e) => setLogoUrlDraft(e.target.value)}
              placeholder="https://example.com/logo.png (اختياري)"
              className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
            />

            <div>
              <label className="block text-sm font-semibold text-[#1E3140] mb-2 tabular-nums">
                ارتفاع الشعار في أعلى الصفحة الرئيسية: <strong className="text-[#1D6F8A]">{logoSizeDraft}px</strong>
              </label>
              <input
                type="range"
                min={48}
                max={160}
                step={4}
                value={logoSizeDraft}
                onChange={(e) => setLogoSizeDraft(Number(e.target.value))}
                className="w-full accent-[#1D6F8A]"
              />
              <div className="flex justify-between text-[11px] text-[#6C808F] mt-1 tabular-nums">
                <span>48px (مدمج)</span>
                <span>88px (افتراضي)</span>
                <span>160px (كبير بارز)</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EDF3F7] flex justify-end">
              <button
                type="button"
                onClick={saveLogoSettings}
                className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-sm font-bold"
              >
                <Save className="w-4 h-4" />
                <span>حفظ إعدادات الشعار</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] p-6 flex flex-col items-center justify-center text-center gap-4">
            <span className="text-xs font-bold text-[#6C808F]">معاينة حية قبل الحفظ</span>
            <div className="w-full py-8 px-4 rounded-2xl bg-[#F7FAFC] border border-dashed border-[#C3D5E0] flex flex-col items-center justify-center gap-3 min-h-[200px]">
              <LogoMark
                logoUrl={logoUrlDraft}
                heightPx={logoSizeDraft}
                framed={Boolean(logoUrlDraft)}
                alt={settings.nameAr}
              />
              <p className="text-base font-extrabold text-[#1E3140]">{settings.nameAr}</p>
            </div>
          </div>
        </div>
      )}

      {/* === TAB 2: MEN & WOMEN THEMES === */}
      {tab === 'themes' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Men Theme Card */}
            <div className="bg-white rounded-2xl border border-[#DCE7EE] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#1E3140]">ثيم قسم الرجال</h2>
                <button
                  type="button"
                  onClick={() => setMenThemeDraft(DEFAULT_MEN_THEME)}
                  className="text-xs font-semibold text-[#536878] hover:text-[#1D6F8A] inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>افتراضي</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#354B5C]">اللون الأساسي</span>
                  <div className="flex items-center gap-2 border border-[#DCE7EE] rounded-lg p-1.5">
                    <input
                      type="color"
                      value={menThemeDraft.primary}
                      onChange={(e) => setMenThemeDraft({...menThemeDraft, primary: e.target.value})}
                      className="w-8 h-8 rounded cursor-pointer border-0"
                    />
                    <span className="text-xs font-mono">{menThemeDraft.primary}</span>
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#354B5C]">لون التمرير (Hover)</span>
                  <div className="flex items-center gap-2 border border-[#DCE7EE] rounded-lg p-1.5">
                    <input
                      type="color"
                      value={menThemeDraft.primaryHover}
                      onChange={(e) =>
                        setMenThemeDraft({...menThemeDraft, primaryHover: e.target.value})
                      }
                      className="w-8 h-8 rounded cursor-pointer border-0"
                    />
                    <span className="text-xs font-mono">{menThemeDraft.primaryHover}</span>
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#354B5C]">اللون الثانوي (Accent)</span>
                  <div className="flex items-center gap-2 border border-[#DCE7EE] rounded-lg p-1.5">
                    <input
                      type="color"
                      value={menThemeDraft.accent}
                      onChange={(e) => setMenThemeDraft({...menThemeDraft, accent: e.target.value})}
                      className="w-8 h-8 rounded cursor-pointer border-0"
                    />
                    <span className="text-xs font-mono">{menThemeDraft.accent}</span>
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#354B5C]">خلفية هادئة (Soft)</span>
                  <div className="flex items-center gap-2 border border-[#DCE7EE] rounded-lg p-1.5">
                    <input
                      type="color"
                      value={menThemeDraft.soft}
                      onChange={(e) => setMenThemeDraft({...menThemeDraft, soft: e.target.value})}
                      className="w-8 h-8 rounded cursor-pointer border-0"
                    />
                    <span className="text-xs font-mono">{menThemeDraft.soft}</span>
                  </div>
                </label>
              </div>

              <div className="space-y-3 pt-2 border-t border-[#EDF3F7]">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">اسم الزر</label>
                  <input
                    type="text"
                    value={menThemeDraft.labelAr}
                    onChange={(e) => setMenThemeDraft({...menThemeDraft, labelAr: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    عنوان القسم الترويجي للرجال
                  </label>
                  <input
                    type="text"
                    value={menPromoTitle}
                    onChange={(e) => setMenPromoTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    وصف القسم الترويجي للرجال
                  </label>
                  <textarea
                    rows={2}
                    value={menPromoSubtitle}
                    onChange={(e) => setMenPromoSubtitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-xs"
                  />
                </div>
              </div>

              {/* Live mini preview */}
              <div
                className="p-4 rounded-xl border flex items-center justify-between gap-3"
                style={{backgroundColor: menThemeDraft.soft, borderColor: menThemeDraft.borderTint}}
              >
                <div>
                  <p className="text-xs font-bold" style={{color: menThemeDraft.accent}}>
                    معاينة ثيم {menThemeDraft.labelAr}
                  </p>
                  <p className="text-sm font-extrabold text-[#1E3140] mt-0.5">{menPromoTitle}</p>
                </div>
                <span
                  className="px-3.5 py-2 rounded-lg text-white text-xs font-bold shrink-0"
                  style={{backgroundColor: menThemeDraft.primary}}
                >
                  أضف للسلة
                </span>
              </div>
            </div>

            {/* Women Theme Card */}
            <div className="bg-white rounded-2xl border border-[#DCE7EE] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#1E3140]">ثيم قسم النساء</h2>
                <button
                  type="button"
                  onClick={() => setWomenThemeDraft(DEFAULT_WOMEN_THEME)}
                  className="text-xs font-semibold text-[#536878] hover:text-[#1D6F8A] inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>افتراضي</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#354B5C]">اللون الأساسي</span>
                  <div className="flex items-center gap-2 border border-[#DCE7EE] rounded-lg p-1.5">
                    <input
                      type="color"
                      value={womenThemeDraft.primary}
                      onChange={(e) =>
                        setWomenThemeDraft({...womenThemeDraft, primary: e.target.value})
                      }
                      className="w-8 h-8 rounded cursor-pointer border-0"
                    />
                    <span className="text-xs font-mono">{womenThemeDraft.primary}</span>
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#354B5C]">لون التمرير (Hover)</span>
                  <div className="flex items-center gap-2 border border-[#DCE7EE] rounded-lg p-1.5">
                    <input
                      type="color"
                      value={womenThemeDraft.primaryHover}
                      onChange={(e) =>
                        setWomenThemeDraft({...womenThemeDraft, primaryHover: e.target.value})
                      }
                      className="w-8 h-8 rounded cursor-pointer border-0"
                    />
                    <span className="text-xs font-mono">{womenThemeDraft.primaryHover}</span>
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#354B5C]">اللون الثانوي (Accent)</span>
                  <div className="flex items-center gap-2 border border-[#DCE7EE] rounded-lg p-1.5">
                    <input
                      type="color"
                      value={womenThemeDraft.accent}
                      onChange={(e) =>
                        setWomenThemeDraft({...womenThemeDraft, accent: e.target.value})
                      }
                      className="w-8 h-8 rounded cursor-pointer border-0"
                    />
                    <span className="text-xs font-mono">{womenThemeDraft.accent}</span>
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#354B5C]">خلفية هادئة (Soft)</span>
                  <div className="flex items-center gap-2 border border-[#DCE7EE] rounded-lg p-1.5">
                    <input
                      type="color"
                      value={womenThemeDraft.soft}
                      onChange={(e) =>
                        setWomenThemeDraft({...womenThemeDraft, soft: e.target.value})
                      }
                      className="w-8 h-8 rounded cursor-pointer border-0"
                    />
                    <span className="text-xs font-mono">{womenThemeDraft.soft}</span>
                  </div>
                </label>
              </div>

              <div className="space-y-3 pt-2 border-t border-[#EDF3F7]">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">اسم الزر</label>
                  <input
                    type="text"
                    value={womenThemeDraft.labelAr}
                    onChange={(e) =>
                      setWomenThemeDraft({...womenThemeDraft, labelAr: e.target.value})
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    عنوان القسم الترويجي للنساء
                  </label>
                  <input
                    type="text"
                    value={womenPromoTitle}
                    onChange={(e) => setWomenPromoTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                    وصف القسم الترويجي للنساء
                  </label>
                  <textarea
                    rows={2}
                    value={womenPromoSubtitle}
                    onChange={(e) => setWomenPromoSubtitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-xs"
                  />
                </div>
              </div>

              <div
                className="p-4 rounded-xl border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: womenThemeDraft.soft,
                  borderColor: womenThemeDraft.borderTint,
                }}
              >
                <div>
                  <p className="text-xs font-bold" style={{color: womenThemeDraft.accent}}>
                    معاينة ثيم {womenThemeDraft.labelAr}
                  </p>
                  <p className="text-sm font-extrabold text-[#1E3140] mt-0.5">{womenPromoTitle}</p>
                </div>
                <span
                  className="px-3.5 py-2 rounded-lg text-white text-xs font-bold shrink-0"
                  style={{backgroundColor: womenThemeDraft.primary}}
                >
                  أضف للسلة
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={saveThemeSettings}
              className="btn-press inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-sm font-bold"
            >
              <Save className="w-4 h-4" />
              <span>حفظ ثيمات الرجال والنساء</span>
            </button>
          </div>
        </div>
      )}

      {/* === TAB 3: HOMEPAGE CAROUSEL === */}
      {tab === 'carousel' && (
        <div className="space-y-6">
          {/* Autoplay & duration bar */}
          <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#1E3140] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoplayDraft}
                  onChange={(e) => setAutoplayDraft(e.target.checked)}
                  className="w-4 h-4 accent-[#1D6F8A]"
                />
                <span>تشغيل تلقائي للشرائح (Autoplay)</span>
              </label>

              <label className="inline-flex items-center gap-2 text-sm text-[#354B5C]">
                <span>مدة العرض:</span>
                <input
                  type="number"
                  min={2}
                  max={15}
                  value={intervalSecDraft}
                  onChange={(e) => setIntervalSecDraft(Number(e.target.value))}
                  className="w-16 px-2.5 py-1.5 rounded-lg border border-[#DCE7EE] text-center tabular-nums text-sm"
                />
                <span>ثوانٍ</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={saveCarouselSettings}
                className="btn-press inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-xs sm:text-sm font-bold"
              >
                <Save className="w-4 h-4" />
                <span>حفظ الإعدادات</span>
              </button>
              <button
                type="button"
                onClick={openNewBanner}
                className="btn-press inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-xs sm:text-sm font-bold"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة شريحة</span>
              </button>
            </div>
          </div>

          {/* Live Carousel Preview */}
          <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#1E3140]">معاينة حية للكاروسيل</span>
              <div className="flex items-center gap-1.5">
                {(['all', 'men', 'women'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPreviewMode(m)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                      previewMode === m
                        ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                        : 'bg-[#F7FAFC] text-[#536878] border-[#DCE7EE]'
                    }`}
                  >
                    {m === 'all' ? 'الكل' : AUDIENCE_LABELS[m].ar}
                  </button>
                ))}
              </div>
            </div>
            <PromoCarousel
              previewBanners={sortedBanners}
              autoplayOverride={autoplayDraft}
              intervalOverride={Math.max(2, intervalSecDraft) * 1000}
              modeOverride={previewMode}
            />
          </div>

          {/* Slides List */}
          <div className="space-y-3">
            {sortedBanners.map((b, idx) => (
              <div
                key={b.id}
                className={`bg-white rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  b.active ? 'border-[#DCE7EE]' : 'border-[#E6EDF2] opacity-70'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-24 h-16 rounded-xl overflow-hidden bg-[#EDF5F9] shrink-0">
                    <ProductImage src={b.image} alt={b.titleAr} className="w-full h-full" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-[#1E3140] truncate">{b.titleAr}</h3>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#EDF5F9] text-[#1D6F8A]">
                        {AUDIENCE_LABELS[b.targetAudience || 'shared'].ar}
                      </span>
                      {!b.active && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-[#EDF3F7] text-[#6C808F]">
                          معطّلة
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#6C808F] mt-0.5 truncate">
                      الرابط: {b.targetType} {b.targetValue ? `(${b.targetValue})` : ''} · {b.startDate} → {b.endDate}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveBanner(idx, -1)}
                    className="p-2 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    aria-label="أعلى"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sortedBanners.length - 1}
                    onClick={() => moveBanner(idx, 1)}
                    className="p-2 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    aria-label="أسفل"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => saveBanner({...b, active: !b.active})}
                    className="p-2 rounded-lg text-[#267E66] hover:bg-[#E6F4EF]"
                    aria-label="تفعيل/تعطيل"
                  >
                    {b.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditBanner(b)}
                    className="p-2 rounded-lg text-[#1D6F8A] hover:bg-[#E5F1F6]"
                    aria-label="تعديل"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteBannerTarget(b)}
                    className="p-2 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                    aria-label="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === TAB 4: SECTIONS ORDER & FEATURED PRODUCTS === */}
      {tab === 'sections' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#1E3140]">ترتيب وإظهار أقسام الرئيسية</h2>
                <p className="text-xs text-[#6C808F]">
                  أعد ترتيب الأقسام أو أخفِ أي قسم (يُعرض الكاروسيل دائماً أسفل الشعار وزر الرجال/النساء ما لم يتم إخفاؤه).
                </p>
              </div>
              <button
                type="button"
                onClick={() => saveHomeSections(sectionsDraft)}
                className="btn-press inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-sm font-bold"
              >
                <Save className="w-4 h-4" />
                <span>حفظ ترتيب الأقسام</span>
              </button>
            </div>

            <div className="divide-y divide-[#EDF3F7]">
              {sectionsDraft.map((sec, idx) => (
                <div key={sec.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="text-xs font-mono text-[#879AA8] w-5 tabular-nums">{idx + 1}</span>
                    <input
                      type="text"
                      value={sec.titleAr}
                      onChange={(e) =>
                        setSectionsDraft((prev) =>
                          prev.map((s) => (s.id === sec.id ? {...s, titleAr: e.target.value} : s)),
                        )
                      }
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[#DCE7EE] text-sm"
                    />
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sectionsDraft.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      className="p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9] disabled:opacity-30"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSectionsDraft((prev) =>
                          prev.map((s) => (s.id === sec.id ? {...s, visible: !s.visible} : s)),
                        )
                      }
                      className={`p-1.5 rounded-lg ${
                        sec.visible ? 'text-[#267E66] bg-[#E6F4EF]' : 'text-[#6C808F] bg-[#EDF3F7]'
                      }`}
                    >
                      {sec.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Featured & Targeting Control */}
          <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#1E3140]">المنتجات المميزة وتخصيص الفئة (رجال / نساء / مشترك)</h2>
              <p className="text-xs text-[#6C808F]">
                تحكم سريع بالمنتجات التي تظهر كمميزة في الرئيسية وفي أي وضع تسوق تظهر.
              </p>
            </div>
            <div className="divide-y divide-[#EDF3F7] max-h-96 overflow-y-auto">
              {products.map((p) => (
                <div key={p.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#EDF5F9] shrink-0">
                      <ProductImage src={p.image} alt={p.nameAr} className="w-full h-full" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1E3140] truncate">{p.nameAr}</p>
                      <p className="text-[11px] text-[#6C808F]">{p.brand}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={p.targetAudience || 'shared'}
                      onChange={(e) =>
                        updateProductAudience(p.id, e.target.value as TargetAudience)
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[#DCE7EE] text-xs font-medium"
                    >
                      <option value="shared">مشترك</option>
                      <option value="men">الرجال</option>
                      <option value="women">النساء</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => toggleProductFeatured(p.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                        p.featured
                          ? 'bg-[#FDF4E6] text-[#A66316] border-[#EED2A3]'
                          : 'bg-[#F7FAFC] text-[#6C808F] border-[#DCE7EE]'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" fill={p.featured ? 'currentColor' : 'none'} />
                      <span>{p.featured ? 'مميز' : 'عادي'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Banner Create/Edit Modal */}
      {editingBanner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveBanner}
            className="animate-modal-pop bg-white rounded-2xl border border-[#DCE7EE] max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-[#DCE7EE] flex items-center justify-between z-10">
              <h2 className="text-lg font-bold text-[#1E3140]">
                {editingBanner.id ? 'تعديل شريحة الكاروسيل' : 'إضافة شريحة جديدة'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">العنوان (عربي) *</label>
                  <input
                    type="text"
                    value={editingBanner.titleAr}
                    onChange={(e) =>
                      setEditingBanner({...editingBanner, titleAr: e.target.value})
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">الفئة المستهدفة</label>
                  <select
                    value={editingBanner.targetAudience}
                    onChange={(e) =>
                      setEditingBanner({
                        ...editingBanner,
                        targetAudience: e.target.value as TargetAudience,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  >
                    <option value="shared">مشترك (يظهر في الوضعين)</option>
                    <option value="men">الرجال فقط</option>
                    <option value="women">النساء فقط</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">الوصف المختصر</label>
                <textarea
                  rows={2}
                  value={editingBanner.subtitleAr}
                  onChange={(e) =>
                    setEditingBanner({...editingBanner, subtitleAr: e.target.value})
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">نص الزر</label>
                  <input
                    type="text"
                    value={editingBanner.ctaLabelAr}
                    onChange={(e) =>
                      setEditingBanner({...editingBanner, ctaLabelAr: e.target.value})
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">نوع الرابط</label>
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
                    <option value="offers">العروض والتخفيضات</option>
                    <option value="bundles">الباقات المجمعة</option>
                    <option value="product">منتج محدد</option>
                    <option value="category">قسم محدد</option>
                    <option value="brand">علامة تجارية</option>
                    <option value="shop">المتجر الكامل</option>
                    <option value="request">طلب دواء غير متوفر</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">نبرة الخلفية</label>
                  <select
                    value={editingBanner.accentTone}
                    onChange={(e) =>
                      setEditingBanner({
                        ...editingBanner,
                        accentTone: e.target.value as 'blue' | 'mint',
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  >
                    <option value="blue">أساسية ناعمة</option>
                    <option value="mint">ثانوية هادئة</option>
                  </select>
                </div>
              </div>

              {/* Conditional Destination Selector */}
              {editingBanner.targetType === 'product' && (
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">اختر المنتج المستهدف</label>
                  <select
                    value={editingBanner.targetValue}
                    onChange={(e) =>
                      setEditingBanner({...editingBanner, targetValue: e.target.value})
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  >
                    <option value="">-- اختر منتجاً --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nameAr}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editingBanner.targetType === 'category' && (
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">اختر القسم</label>
                  <select
                    value={editingBanner.targetValue}
                    onChange={(e) =>
                      setEditingBanner({...editingBanner, targetValue: e.target.value})
                    }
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
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">اختر العلامة التجارية</label>
                  <select
                    value={editingBanner.targetValue}
                    onChange={(e) =>
                      setEditingBanner({...editingBanner, targetValue: e.target.value})
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  >
                    <option value="">-- اختر علامة --</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nameAr} ({b.name})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Image upload & presets */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-semibold text-[#354B5C]">صورة الشريحة</label>
                  <label className={`inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D6F8A] hover:underline ${uploadingBanner ? 'opacity-60 pointer-events-none' : 'cursor-pointer'}`}>
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingBanner
                        ? 'جاري الرفع إلى Drive...'
                        : adminAuth.status === 'authenticated'
                        ? 'رفع إلى Google Drive'
                        : 'رفع صورة محلية'}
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
                      alt={editingBanner.titleAr || 'معاينة الشريحة'}
                      referrerPolicy="no-referrer"
                      className="w-20 h-12 rounded-lg object-cover border border-[#DCE7EE] shrink-0"
                    />
                  )}
                  <input
                    type="url"
                    dir="ltr"
                    value={editingBanner.image && !editingBanner.image.startsWith('data:') ? editingBanner.image : ''}
                    onChange={(e) => setEditingBanner({...editingBanner, image: e.target.value})}
                    placeholder="https://example.com/slide.jpg"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-xs focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setEditingBanner({...editingBanner, image: preset.url})}
                      className={`aspect-[4/3] rounded-lg overflow-hidden border-2 ${
                        editingBanner.image === preset.url
                          ? 'border-[#1D6F8A]'
                          : 'border-transparent hover:border-[#C3D5E0]'
                      }`}
                    >
                      <img src={preset.url} alt={preset.labelAr} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ البداية</label>
                  <input
                    type="date"
                    value={editingBanner.startDate}
                    onChange={(e) =>
                      setEditingBanner({...editingBanner, startDate: e.target.value})
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ الانتهاء</label>
                  <input
                    type="date"
                    value={editingBanner.endDate}
                    onChange={(e) =>
                      setEditingBanner({...editingBanner, endDate: e.target.value})
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-[#354B5C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingBanner.active}
                  onChange={(e) =>
                    setEditingBanner({...editingBanner, active: e.target.checked})
                  }
                  className="accent-[#267E66]"
                />
                <span>تفعيل هذه الشريحة في الكاروسيل</span>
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
                className="px-5 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold"
              >
                حفظ الشريحة
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteBannerTarget)}
        title="حذف شريحة الكاروسيل؟"
        message={`هل تريد حذف الشريحة «${deleteBannerTarget?.titleAr || ''}»؟`}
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
