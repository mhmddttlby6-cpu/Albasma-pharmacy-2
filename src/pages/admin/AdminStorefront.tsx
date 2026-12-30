import React, {useState} from 'react';
import {
  Image as ImageIcon,
  Palette,
  RotateCcw,
  Save,
  Star,
  Upload,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {DEFAULT_MEN_THEME, DEFAULT_WOMEN_THEME} from '../../data/seedData';
import {TargetAudience, ThemePalette} from '../../types/pharmacy';
import {LogoMark, ProductImage} from '../../components/Shared';

type StorefrontTab = 'logo' | 'themes' | 'featured';

export function AdminStorefront() {
  const {
    locale,
    settings,
    products,
    adminAuth,
    uploadMediaAsset,
    updateSettings,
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

  const [uploadingLogo, setUploadingLogo] = useState(false);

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
    {id: 'featured', label: 'المنتجات المميزة', icon: Star},
  ];

  return (
    <div className="fade-enter space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1E3140]">
          {isRtl ? 'تخصيص واجهة المتجر' : 'Storefront Customization'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'تحكم في شعار الصيدلية، ثيمات الرجال والنساء، والمنتجات المميزة.'
            : 'Manage pharmacy logo, Men/Women themes, and featured products.'}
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

      {/* === TAB 3: FEATURED PRODUCTS & AUDIENCE TARGETING === */}
      {tab === 'featured' && (
        <div className="space-y-6">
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
    </div>
  );
}
