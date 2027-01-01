import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  EyeOff,
  History,
  Monitor,
  Move,
  Redo2,
  RotateCcw,
  Save,
  Send,
  ShoppingCart,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { usePharmacy } from '../../context/PharmacyContext';
import type {
  StorefrontSectionKey,
  VisualDuplicatedElement,
  VisualElementKind,
  VisualElementOverride,
  VisualStorefrontPayload,
} from '../../types/pharmacy';
import {
  createHistoryStack,
  EDITOR_COLOR_GROUPS,
  emptyVisualStorefrontPayload,
  getVisualElementStyle,
  getVisualIconShapeClass,
  isSafeVisualImageUrl,
  isValidHexColor,
  loadRecentEditorColors,
  pushHistory,
  pushRecentEditorColor,
  redoHistory,
  undoHistory,
} from '../../utils/visualEditor';
import { LogoMark } from '../Shared';

type PreviewDevice = 'mobile' | 'tablet' | 'desktop';

interface EditableDescriptor {
  id: string;
  labelAr: string;
  kind: VisualElementKind;
  removable: boolean;
  duplicatable: boolean;
  defaultText?: string;
  sectionKey?: StorefrontSectionKey;
}

// Element IDs match CustomerLayout.tsx and HomePage.tsx 1:1
const CORE_EDITABLE_ELEMENTS: EditableDescriptor[] = [
  { id: 'header-bar', labelAr: 'شريط الرأس (Header)', kind: 'banner', removable: false, duplicatable: false },
  { id: 'header-brand-name', labelAr: 'اسم الصيدلية', kind: 'text', removable: false, duplicatable: true, defaultText: 'صيدلية البسمة المركزية', sectionKey: 'quick_contact' },
  { id: 'header-cart-button', labelAr: 'زر السلة', kind: 'button', removable: false, duplicatable: false, defaultText: 'السلة' },
  { id: 'home-featured-heading', labelAr: 'عنوان المنتجات المميزة', kind: 'text', removable: true, duplicatable: true, defaultText: 'المنتجات المميزة', sectionKey: 'featured_products' },
  { id: 'home-view-all-btn', labelAr: 'زر عرض جميع المنتجات', kind: 'button', removable: true, duplicatable: true, defaultText: 'عرض جميع المنتجات', sectionKey: 'featured_products' },
  { id: 'section-quick_contact', labelAr: 'قسم التواصل ومحادثة الصيدلي', kind: 'section', removable: true, duplicatable: false, sectionKey: 'quick_contact' },
  { id: 'section-promo_carousel', labelAr: 'قسم الشرائح الترويجية', kind: 'banner', removable: true, duplicatable: false, sectionKey: 'promo_carousel' },
  { id: 'section-categories', labelAr: 'قسم الأقسام الرئيسية', kind: 'section', removable: true, duplicatable: false, sectionKey: 'categories' },
  { id: 'section-featured_products', labelAr: 'قسم المنتجات المميزة', kind: 'section', removable: true, duplicatable: false, sectionKey: 'featured_products' },
  { id: 'section-discounted_products', labelAr: 'قسم المنتجات المخفضة', kind: 'section', removable: true, duplicatable: false, sectionKey: 'discounted_products' },
  { id: 'section-new_arrivals', labelAr: 'قسم وصل حديثاً', kind: 'section', removable: true, duplicatable: false, sectionKey: 'new_arrivals' },
  { id: 'section-brands', labelAr: 'قسم العلامات التجارية', kind: 'section', removable: true, duplicatable: false, sectionKey: 'brands' },
  { id: 'section-trust_strip', labelAr: 'شريط الموقع وساعات العمل', kind: 'section', removable: true, duplicatable: false, sectionKey: 'trust_strip' },
];

const SECTION_LABELS: Record<StorefrontSectionKey, string> = {
  quick_contact: 'أزرار التواصل ومحادثة الصيدلي',
  promo_carousel: 'الشرائح الترويجية',
  categories: 'الأقسام الرئيسية',
  featured_products: 'المنتجات المميزة',
  discounted_products: 'المنتجات المخفضة',
  new_arrivals: 'وصل حديثاً',
  brands: 'العلامات التجارية',
  trust_strip: 'معلومات الموقع وساعات العمل',
};

type ColorPropertyKey = 'textColor' | 'iconColor' | 'bgColor' | 'borderColor';

const COLOR_TARGETS: Array<{ key: ColorPropertyKey; labelAr: string }> = [
  { key: 'textColor', labelAr: 'النص' },
  { key: 'iconColor', labelAr: 'الأيقونة' },
  { key: 'bgColor', labelAr: 'الخلفية' },
  { key: 'borderColor', labelAr: 'الحدود' },
];

function hydrateInitialVisual(
  draft: VisualStorefrontPayload,
  published: VisualStorefrontPayload,
  fallbackOrder: string[],
): VisualStorefrontPayload {
  const hasDraft =
    draft &&
    (Object.keys(draft.elements || {}).length > 0 ||
      (draft.sectionOrder && draft.sectionOrder.length > 0) ||
      (draft.duplicates && draft.duplicates.length > 0));
  const base: VisualStorefrontPayload = hasDraft
    ? JSON.parse(JSON.stringify(draft))
    : JSON.parse(JSON.stringify(published || emptyVisualStorefrontPayload()));
  if (!base.sectionOrder || base.sectionOrder.length === 0) {
    base.sectionOrder = [...fallbackOrder];
  }
  return base;
}

export function VisualStorefrontEditor() {
  const {
    settings,
    storefrontConfig,
    visualPublished,
    visualDraft,
    visualVersions,
    promoStripItems,
    categories,
    products,
    adminAuth,
    uploadMediaAsset,
    saveVisualDraft,
    publishVisualStorefront,
    restoreVisualVersion,
    notify,
  } = usePharmacy();

  const [history, setHistory] = useState(() =>
    createHistoryStack<VisualStorefrontPayload>(
      hydrateInitialVisual(visualDraft, visualPublished, storefrontConfig.sectionOrder || []),
    ),
  );
  const [selectedId, setSelectedId] = useState<string>('header-brand-name');
  const [device, setDevice] = useState<PreviewDevice>('mobile');
  const [previewMode, setPreviewMode] = useState(false);
  const [activeColorTarget, setActiveColorTarget] = useState<ColorPropertyKey>('textColor');
  const [customHex, setCustomHex] = useState('#1D6F8A');
  const [recentColors, setRecentColors] = useState<string[]>(() => loadRecentEditorColors());
  const [versionLabel, setVersionLabel] = useState('');
  const [busy, setBusy] = useState<'draft' | 'publish' | 'restore' | 'upload' | null>(null);
  const [showVersions, setShowVersions] = useState(false);

  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);

  const visual = history.present;
  const sectionOrder = (
    visual.sectionOrder.length > 0 ? visual.sectionOrder : storefrontConfig.sectionOrder
  ) as StorefrontSectionKey[];

  const commit = (next: VisualStorefrontPayload) => {
    setHistory((h) => pushHistory(h, { ...next, updatedAt: new Date().toISOString() }));
  };

  const patchElement = (id: string, patch: Partial<VisualElementOverride>) => {
    const dup = visual.duplicates.find((d) => d.id === id);
    if (dup) {
      commit({
        ...visual,
        duplicates: visual.duplicates.map((d) =>
          d.id === id ? { ...d, style: { ...d.style, ...patch } } : d,
        ),
      });
      return;
    }
    const prevEl = visual.elements[id] || {};
    commit({
      ...visual,
      elements: {
        ...visual.elements,
        [id]: { ...prevEl, ...patch },
      },
    });
  };

  const applyColor = (color: string) => {
    const clean = color.trim().toUpperCase();
    if (!isValidHexColor(clean)) {
      notify('صيغة اللون HEX غير صالحة (مثال: #1D6F8A).', 'warning');
      return;
    }
    patchElement(selectedId, { [activeColorTarget]: clean });
    setRecentColors((prev) => pushRecentEditorColor(clean, prev));
    setCustomHex(clean);
  };

  const duplicateElement = (desc: EditableDescriptor) => {
    if (!desc.duplicatable) return;
    const dupId = `dup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const existingOv = visual.elements[desc.id];
    const newDup: VisualDuplicatedElement = {
      id: dupId,
      sourceElementId: desc.id,
      sectionKey: desc.sectionKey || 'featured_products',
      kind: desc.kind,
      label: `${desc.labelAr} (نسخة)`,
      style: existingOv
        ? { ...existingOv }
        : { text: desc.defaultText || 'عنصر مكرر' },
      order: visual.duplicates.length + 1,
    };
    commit({
      ...visual,
      duplicates: [...visual.duplicates, newDup],
    });
    setSelectedId(dupId);
  };

  const removeDuplicatedElement = (dupId: string) => {
    commit({
      ...visual,
      duplicates: visual.duplicates.filter((d) => d.id !== dupId),
    });
    setSelectedId('header-brand-name');
  };

  const moveSection = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= sectionOrder.length) return;
    const copy = [...sectionOrder];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    commit({ ...visual, sectionOrder: copy });
  };

  const handleReplaceImage = async (file: File) => {
    if (adminAuth.status !== 'authenticated') {
      notify('يرجى تسجيل الدخول كمسؤول لرفع الصور.', 'warning');
      return;
    }
    setBusy('upload');
    const uploaded = await uploadMediaAsset({
      file,
      entityType: 'banner',
      entityId: `visual-${selectedId.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
      sortOrder: 0,
      preserveTransparency: true,
      maxDimension: 1200,
    });
    setBusy(null);
    if (uploaded?.imageUrl) {
      patchElement(selectedId, { imageUrl: uploaded.imageUrl });
    }
  };

  const handleSaveDraft = async () => {
    setBusy('draft');
    try {
      await saveVisualDraft({ ...visual, updatedAt: new Date().toISOString() });
    } finally {
      setBusy(null);
    }
  };

  const handlePublish = async () => {
    setBusy('publish');
    try {
      const label = versionLabel.trim() || `نسخة ${new Date().toLocaleString('ar-LY')}`;
      const ok = await publishVisualStorefront(
        { ...visual, sectionOrder, updatedAt: new Date().toISOString() },
        label,
      );
      if (ok) setVersionLabel('');
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async (versionId: string) => {
    setBusy('restore');
    try {
      const ok = await restoreVisualVersion(versionId);
      if (ok) {
        const target = visualVersions.find((v) => v.versionId === versionId);
        if (target?.payload) {
          commit(JSON.parse(JSON.stringify(target.payload)));
        }
        setShowVersions(false);
      }
    } finally {
      setBusy(null);
    }
  };

  // Dragging support inside preview canvas
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const active = dragRef.current;
      if (!active) return;
      const dx = Math.round(e.clientX - active.startX);
      const dy = Math.round(e.clientY - active.startY);
      const nextX = Math.max(-400, Math.min(400, active.origOffsetX + dx));
      const nextY = Math.max(-400, Math.min(400, active.origOffsetY + dy));
      setHistory((h) => {
        const dup = h.present.duplicates.find((d) => d.id === active.id);
        if (dup) {
          return {
            ...h,
            present: {
              ...h.present,
              duplicates: h.present.duplicates.map((d) =>
                d.id === active.id ? { ...d, style: { ...d.style, offsetX: nextX, offsetY: nextY } } : d,
              ),
            },
          };
        }
        return {
          ...h,
          present: {
            ...h.present,
            elements: {
              ...h.present.elements,
              [active.id]: {
                ...(h.present.elements[active.id] || {}),
                offsetX: nextX,
                offsetY: nextY,
              },
            },
          },
        };
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const dupDescriptor = visual.duplicates.find((d) => d.id === selectedId);
  const selectedOv: VisualElementOverride = dupDescriptor
    ? dupDescriptor.style
    : visual.elements[selectedId] || {};

  const startDrag = (id: string, e: React.PointerEvent) => {
    if (previewMode) return;
    e.stopPropagation();
    setSelectedId(id);
    const d = visual.duplicates.find((x) => x.id === id);
    const ov = d ? d.style : visual.elements[id];
    dragRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: ov?.offsetX || 0,
      origOffsetY: ov?.offsetY || 0,
    };
  };

  const selectedDesc: EditableDescriptor =
    CORE_EDITABLE_ELEMENTS.find((x) => x.id === selectedId) ||
    (dupDescriptor
      ? {
          id: dupDescriptor.id,
          labelAr: dupDescriptor.label,
          kind: dupDescriptor.kind,
          removable: true,
          duplicatable: false,
          defaultText: dupDescriptor.style.text,
        }
      : CORE_EDITABLE_ELEMENTS[0]);

  const previewWidthClass =
    device === 'mobile' ? 'max-w-[390px]' : device === 'tablet' ? 'max-w-[768px]' : 'w-full';

  const selectableProps = (id: string) => ({
    onClick: (e: React.MouseEvent) => {
      if (previewMode) return;
      e.stopPropagation();
      setSelectedId(id);
    },
    onPointerDown: (e: React.PointerEvent) => {
      if (previewMode || selectedId !== id) return;
      startDrag(id, e);
    },
    className: `${
      previewMode
        ? ''
        : selectedId === id
        ? 'ring-2 ring-[#1D6F8A] ring-offset-1 cursor-grab active:cursor-grabbing'
        : 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#1D6F8A]/60 cursor-pointer'
    }`,
  });

  const isVisible = (id: string) =>
    !visual.elements[id]?.deleted && !visual.elements[id]?.hidden;

  return (
    <div className="space-y-4">
      {/* Editor Top Action Toolbar */}
      <div className="bg-white rounded-2xl border border-[#DCE7EE] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#1E3140]">تصميم واجهة المتجر</h2>
          <p className="text-[11px] text-[#6C808F]">
            المسودات خاصة بالإدارة ولا تظهر للعملاء إلا بعد الضغط على «نشر التغييرات».
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Device switcher */}
          <div className="inline-flex rounded-xl border border-[#DCE7EE] p-0.5 bg-[#F7FAFC]">
            {(
              [
                { id: 'mobile', icon: Smartphone, label: 'جوال' },
                { id: 'tablet', icon: Tablet, label: 'تابلت' },
                { id: 'desktop', icon: Monitor, label: 'كمبيوتر' },
              ] as const
            ).map((d) => {
              const Icon = d.icon;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDevice(d.id)}
                  title={d.label}
                  className={`p-2 rounded-lg text-xs ${
                    device === d.id ? 'bg-white text-[#1D6F8A] shadow-sm' : 'text-[#6C808F]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={history.past.length === 0}
            onClick={() => setHistory((h) => undoHistory(h))}
            title="تراجع"
            className="p-2 rounded-xl border border-[#DCE7EE] text-[#354B5C] hover:bg-[#EDF5F9] disabled:opacity-35"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={history.future.length === 0}
            onClick={() => setHistory((h) => redoHistory(h))}
            title="إعادة"
            className="p-2 rounded-xl border border-[#DCE7EE] text-[#354B5C] hover:bg-[#EDF5F9] disabled:opacity-35"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setPreviewMode((p) => !p)}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl text-xs font-bold border ${
              previewMode
                ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                : 'bg-white text-[#354B5C] border-[#DCE7EE] hover:bg-[#EDF5F9]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{previewMode ? 'العودة للتحرير' : 'معاينة المتجر'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowVersions((s) => !s)}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl text-xs font-bold border border-[#DCE7EE] text-[#354B5C] hover:bg-[#EDF5F9]"
          >
            <History className="w-3.5 h-3.5" />
            <span>النسخ ({visualVersions.length})</span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleSaveDraft()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-[#EDF5F9] hover:bg-[#DCECF3] text-[#1D6F8A] text-xs font-bold disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{busy === 'draft' ? 'جاري...' : 'حفظ المسودة'}</span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handlePublish()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-xs font-bold disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{busy === 'publish' ? 'جاري النشر...' : 'نشر التغييرات'}</span>
          </button>
        </div>
      </div>

      {/* Restore Previous Versions Drawer */}
      {showVersions && (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#1E3140]">استعادة نسخة سابقة</h3>
            <input
              type="text"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              placeholder="اسم النسخة الجديدة عند النشر (اختياري)"
              className="min-h-[36px] px-3 rounded-xl border border-[#DCE7EE] text-xs w-64"
            />
          </div>
          {visualVersions.length === 0 ? (
            <p className="text-xs text-[#6C808F]">لا توجد نسخ منشورة سابقة بعد.</p>
          ) : (
            <div className="divide-y divide-[#EDF3F7] max-h-56 overflow-y-auto">
              {visualVersions.map((ver) => (
                <div key={ver.versionId} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#1E3140]">{ver.label}</p>
                    <p className="text-[10px] text-[#6C808F] tabular-nums">
                      {new Date(ver.savedAt).toLocaleString('ar-LY')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleRestore(ver.versionId)}
                    className="inline-flex items-center gap-1 min-h-[32px] px-3 rounded-lg bg-[#EDF5F9] hover:bg-[#DCECF3] text-[#1D6F8A] text-xs font-bold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>استعادة</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split Workspace: Interactive Canvas + Property Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Interactive Storefront Preview Canvas */}
        <div className={previewMode ? 'xl:col-span-12' : 'xl:col-span-7'}>
          <div className="bg-[#EBF2F6] rounded-2xl border border-[#CBD9E2] p-3 sm:p-5 overflow-x-auto">
            <div
              className={`${previewWidthClass} mx-auto bg-white rounded-2xl shadow-lg border border-[#DCE7EE] overflow-hidden transition-all`}
              style={{ direction: 'rtl' }}
            >
              {/* 1. Header Bar */}
              <div
                {...selectableProps('header-bar')}
                style={getVisualElementStyle(visual.elements['header-bar'])}
                className={`px-3 py-2.5 border-b border-[#DCE7EE] flex items-center justify-between gap-2 ${selectableProps('header-bar').className}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <LogoMark className="w-8 h-8 shrink-0" logoUrl={settings.logoUrl} />
                  {isVisible('header-brand-name') && (
                    <span
                      {...selectableProps('header-brand-name')}
                      style={getVisualElementStyle(visual.elements['header-brand-name'])}
                      className={`text-sm font-extrabold text-[#1E3140] truncate px-1 rounded ${selectableProps('header-brand-name').className}`}
                    >
                      {visual.elements['header-brand-name']?.text || settings.nameAr}
                    </span>
                  )}
                </div>
                {isVisible('header-cart-button') && (
                  <button
                    type="button"
                    {...selectableProps('header-cart-button')}
                    style={getVisualElementStyle(visual.elements['header-cart-button'])}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EDF5F9] text-[#1D6F8A] text-xs font-bold shrink-0 ${getVisualIconShapeClass(visual.elements['header-cart-button']?.iconShape)} ${selectableProps('header-cart-button').className}`}
                  >
                    <ShoppingCart
                      style={{
                        color: visual.elements['header-cart-button']?.iconColor,
                        width: visual.elements['header-cart-button']?.iconSizePx || 16,
                        height: visual.elements['header-cart-button']?.iconSizePx || 16,
                      }}
                    />
                    <span>{visual.elements['header-cart-button']?.text || 'السلة'}</span>
                  </button>
                )}
              </div>

              {/* 2. Promotional Strip directly under header/logo */}
              <div className="px-3 py-2 border-b border-[#E5EEF3] bg-[#F6FAFC] flex gap-2 overflow-x-auto no-scrollbar">
                {(promoStripItems.length > 0
                  ? promoStripItems.filter((i) => i.enabled).slice(0, 4)
                  : [
                      { id: 'p1', titleAr: 'عروض الأسبوع', bgColor: '#E8F4FA', textColor: '#1D6F8A' },
                      { id: 'p2', titleAr: 'توصيل سريع', bgColor: '#E7F6F0', textColor: '#1E6652' },
                      { id: 'p3', titleAr: 'اسأل الصيدلي', bgColor: '#FDF0F2', textColor: '#9D4F6B' },
                    ]
                ).map((item) => (
                  <span
                    key={item.id}
                    style={{
                      backgroundColor: item.bgColor,
                      color: item.textColor,
                    }}
                    className="shrink-0 px-3 py-1.5 rounded-lg border border-[#DCE7EE] text-[11px] font-bold"
                  >
                    {item.titleAr}
                  </span>
                ))}
              </div>

              {/* 3. Dynamic Storefront Sections in configured order */}
              <div className="p-3 space-y-3 bg-[#F6F9FB]">
                {sectionOrder.map((secKey) => {
                  const secId = `section-${secKey}`;
                  if (!isVisible(secId)) return null;
                  const ov = visual.elements[secId];
                  return (
                    <div
                      key={secKey}
                      {...selectableProps(secId)}
                      style={getVisualElementStyle(ov)}
                      className={`bg-white rounded-xl border border-[#DCE7EE] p-3 space-y-2 ${selectableProps(secId).className}`}
                    >
                      {secKey === 'categories' && (
                        <>
                          <p className="text-xs font-extrabold text-[#1E3140]">
                            {ov?.text || storefrontConfig.categoriesHeadingAr || 'الأقسام الرئيسية'}
                          </p>
                          <div className="flex gap-2 overflow-hidden">
                            {(categories.slice(0, 4).length > 0
                              ? categories.slice(0, 4)
                              : [{ id: 'c1', nameAr: 'العناية' }, { id: 'c2', nameAr: 'الفيتامينات' }]
                            ).map((c) => (
                              <div key={c.id} className="w-16 text-center shrink-0">
                                <div className="w-11 h-11 mx-auto rounded-full bg-[#EBF4F8] border border-[#DCE7EE]" />
                                <p className="text-[10px] font-semibold text-[#354B5C] mt-1 truncate">
                                  {c.nameAr}
                                </p>
                              </div>
                            ))}
                          </div>
                        </>
                      )}

                      {secKey === 'featured_products' && (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            {isVisible('home-featured-heading') && (
                              <p
                                {...selectableProps('home-featured-heading')}
                                style={getVisualElementStyle(visual.elements['home-featured-heading'])}
                                className={`text-xs font-extrabold text-[#1E3140] px-1 rounded ${selectableProps('home-featured-heading').className}`}
                              >
                                {visual.elements['home-featured-heading']?.text ||
                                  storefrontConfig.featuredHeadingAr ||
                                  'المنتجات المميزة'}
                              </p>
                            )}
                            {isVisible('home-view-all-btn') && (
                              <span
                                {...selectableProps('home-view-all-btn')}
                                style={getVisualElementStyle(visual.elements['home-view-all-btn'])}
                                className={`text-[10px] font-bold text-[#1D6F8A] bg-[#EBF4F8] px-2.5 py-1 rounded-lg ${selectableProps('home-view-all-btn').className}`}
                              >
                                {visual.elements['home-view-all-btn']?.text ||
                                  storefrontConfig.viewAllProductsLabelAr ||
                                  'عرض الكل'}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {(products.slice(0, 2).length > 0
                              ? products.slice(0, 2)
                              : [{ id: 'pr1', nameAr: 'منتج تجريبي', price: 25 }]
                            ).map((p) => (
                              <div key={p.id} className="border border-[#E5EEF3] rounded-lg p-2 bg-[#FBFDFF]">
                                <div className="h-14 rounded bg-[#EBF4F8] mb-1.5" />
                                <p className="text-[10px] font-bold text-[#1E3140] truncate">{p.nameAr}</p>
                                <p className="text-[10px] font-extrabold text-[#1D6F8A]">{p.price} د.ل</p>
                              </div>
                            ))}
                          </div>
                        </>
                      )}

                      {secKey !== 'categories' && secKey !== 'featured_products' && (
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold text-[#354B5C]">
                            {ov?.text || SECTION_LABELS[secKey]}
                          </p>
                          {ov?.imageUrl && (
                            <img src={ov.imageUrl} alt="" className="h-8 w-14 rounded object-cover" />
                          )}
                        </div>
                      )}

                      {/* Render any duplicated elements targeting this section */}
                      {visual.duplicates
                        .filter((d) => d.sectionKey === secKey)
                        .map((dup) => (
                          <div
                            key={dup.id}
                            {...selectableProps(dup.id)}
                            style={getVisualElementStyle(dup.style)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0F7FA] border border-[#DCE7EE] text-xs font-bold text-[#1E3140] ${selectableProps(dup.id).className}`}
                          >
                            {dup.style.text || dup.label}
                          </div>
                        ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Inspector Panel */}
        {!previewMode && (
          <div className="xl:col-span-5 space-y-4">
            <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-[#1D6F8A]">العنصر المحدد</span>
                  <h3 className="text-sm font-extrabold text-[#1E3140]">{selectedDesc.labelAr}</h3>
                </div>
                <div className="flex items-center gap-1">
                  {selectedDesc.duplicatable && (
                    <button
                      type="button"
                      onClick={() => duplicateElement(selectedDesc)}
                      title="تكرار العنصر"
                      className="p-2 rounded-lg bg-[#EDF5F9] text-[#1D6F8A] hover:bg-[#DCECF3]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => patchElement(selectedId, { hidden: !selectedOv.hidden })}
                    title={selectedOv.hidden ? 'إظهار' : 'إخفاء'}
                    className="p-2 rounded-lg bg-[#F7FAFC] text-[#536878] hover:bg-[#EDF5F9]"
                  >
                    {selectedOv.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  {selectedDesc.removable && !dupDescriptor && (
                    <button
                      type="button"
                      onClick={() => patchElement(selectedId, { deleted: !selectedOv.deleted })}
                      title={selectedOv.deleted ? 'استعادة العنصر' : 'حذف العنصر'}
                      className={`p-2 rounded-lg ${
                        selectedOv.deleted
                          ? 'bg-[#E6F4EF] text-[#1E6652]'
                          : 'bg-[#FBEFF1] text-[#9E424F]'
                      }`}
                    >
                      {selectedOv.deleted ? <RotateCcw className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  {dupDescriptor && (
                    <button
                      type="button"
                      onClick={() => removeDuplicatedElement(dupDescriptor.id)}
                      title="حذف النسخة"
                      className="p-2 rounded-lg bg-[#FBEFF1] text-[#9E424F]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Text editing */}
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#354B5C]">النص</span>
                <input
                  type="text"
                  maxLength={300}
                  value={selectedOv.text ?? selectedDesc.defaultText ?? ''}
                  onChange={(e) => patchElement(selectedId, { text: e.target.value })}
                  className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#DCE7EE] text-xs"
                />
              </label>

              {/* Font size & weight */}
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#354B5C] tabular-nums">
                    حجم الخط: {selectedOv.fontSizePx || 14}px
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={56}
                    value={selectedOv.fontSizePx || 14}
                    onChange={(e) => patchElement(selectedId, { fontSizePx: Number(e.target.value) })}
                    className="w-full accent-[#1D6F8A]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#354B5C]">سُمك الخط</span>
                  <select
                    value={selectedOv.fontWeight || 700}
                    onChange={(e) =>
                      patchElement(selectedId, { fontWeight: Number(e.target.value) })
                    }
                    className="w-full min-h-[36px] px-2 rounded-xl border border-[#DCE7EE] text-xs"
                  >
                    <option value={400}>عادي (400)</option>
                    <option value={500}>متوسط (500)</option>
                    <option value={600}>نصف عريض (600)</option>
                    <option value={700}>عريض (700)</option>
                    <option value={800}>عريض جداً (800)</option>
                  </select>
                </label>
              </div>

              {/* Independent Color Palette */}
              <div className="space-y-2.5 pt-2 border-t border-[#EDF3F7]">
                <div className="flex flex-wrap items-center gap-1">
                  {COLOR_TARGETS.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setActiveColorTarget(t.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                        activeColorTarget === t.key
                          ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                          : 'bg-[#F7FAFC] text-[#536878] border-[#DCE7EE]'
                      }`}
                    >
                      {t.labelAr}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={customHex}
                    onChange={(e) => setCustomHex(e.target.value)}
                    placeholder="#1D6F8A"
                    className="flex-1 min-h-[34px] px-2.5 rounded-lg border border-[#DCE7EE] text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => applyColor(customHex)}
                    className="min-h-[34px] px-3 rounded-lg bg-[#1D6F8A] text-white text-xs font-bold"
                  >
                    تطبيق
                  </button>
                </div>

                {recentColors.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-[#6C808F]">المستخدمة مؤخراً</span>
                    <div className="flex flex-wrap gap-1.5">
                      {recentColors.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => applyColor(hex)}
                          title={hex}
                          style={{ backgroundColor: hex }}
                          className="w-6 h-6 rounded-md border border-[#CBD9E2] shadow-inner"
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2 max-h-44 overflow-y-auto pe-1">
                  {EDITOR_COLOR_GROUPS.map((group) => (
                    <div key={group.id}>
                      <p className="text-[10px] font-bold text-[#536878] mb-1">{group.labelAr}</p>
                      <div className="grid grid-cols-8 gap-1">
                        {group.colors.map((hex) => {
                          const isActive =
                            (selectedOv[activeColorTarget] || '').toUpperCase() === hex.toUpperCase();
                          return (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => applyColor(hex)}
                              title={hex}
                              style={{ backgroundColor: hex }}
                              className="h-6 rounded border border-black/10 flex items-center justify-center"
                            >
                              {isActive && <Check className="w-3 h-3 text-white drop-shadow" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Icon shape & size */}
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#EDF3F7]">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#354B5C]">شكل الأيقونة / الزر</span>
                  <select
                    value={selectedOv.iconShape || 'none'}
                    onChange={(e) =>
                      patchElement(selectedId, {
                        iconShape: e.target.value as VisualElementOverride['iconShape'],
                      })
                    }
                    className="w-full min-h-[36px] px-2 rounded-xl border border-[#DCE7EE] text-xs"
                  >
                    <option value="none">افتراضي</option>
                    <option value="circle">دائري</option>
                    <option value="rounded">دائري الحواف</option>
                    <option value="square">مربع</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#354B5C] tabular-nums">
                    حجم الأيقونة: {selectedOv.iconSizePx || 16}px
                  </span>
                  <input
                    type="range"
                    min={12}
                    max={72}
                    value={selectedOv.iconSizePx || 16}
                    onChange={(e) => patchElement(selectedId, { iconSizePx: Number(e.target.value) })}
                    className="w-full accent-[#1D6F8A]"
                  />
                </label>
              </div>

              {/* Replace image */}
              <div className="space-y-1.5 pt-2 border-t border-[#EDF3F7]">
                <span className="text-[11px] font-bold text-[#354B5C]">صورة مخصصة للعنصر (اختياري)</span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-[#EDF5F9] text-[#1D6F8A] text-[11px] font-bold cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{busy === 'upload' ? 'جاري...' : 'رفع'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleReplaceImage(file);
                      }}
                    />
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={selectedOv.imageUrl || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (isSafeVisualImageUrl(val)) patchElement(selectedId, { imageUrl: val });
                    }}
                    placeholder="https://..."
                    className="flex-1 min-h-[34px] px-2.5 rounded-lg border border-[#DCE7EE] text-xs"
                  />
                </div>
              </div>

              {/* Resize & Reposition */}
              <div className="space-y-2 pt-2 border-t border-[#EDF3F7]">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#354B5C]">
                    <Move className="w-3.5 h-3.5" />
                    <span>الحجم والموضع (يمكنك السحب داخل المعاينة)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => patchElement(selectedId, { offsetX: 0, offsetY: 0, widthPx: undefined, heightPx: undefined })}
                    className="text-[10px] font-bold text-[#1D6F8A] hover:underline"
                  >
                    إعادة تعيين
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-[#6C808F] tabular-nums">إزاحة X: {selectedOv.offsetX || 0}px</span>
                    <input
                      type="range"
                      min={-200}
                      max={200}
                      value={selectedOv.offsetX || 0}
                      onChange={(e) => patchElement(selectedId, { offsetX: Number(e.target.value) })}
                      className="w-full accent-[#1D6F8A]"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-[#6C808F] tabular-nums">إزاحة Y: {selectedOv.offsetY || 0}px</span>
                    <input
                      type="range"
                      min={-200}
                      max={200}
                      value={selectedOv.offsetY || 0}
                      onChange={(e) => patchElement(selectedId, { offsetY: Number(e.target.value) })}
                      className="w-full accent-[#1D6F8A]"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-[#6C808F] tabular-nums">الارتفاع الأدنى: {selectedOv.heightPx || 0}px</span>
                    <input
                      type="range"
                      min={0}
                      max={300}
                      step={4}
                      value={selectedOv.heightPx || 0}
                      onChange={(e) => patchElement(selectedId, { heightPx: Number(e.target.value) || undefined })}
                      className="w-full accent-[#1D6F8A]"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-[#6C808F] tabular-nums">الاستدارة: {selectedOv.borderRadiusPx ?? 12}px</span>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      value={selectedOv.borderRadiusPx ?? 12}
                      onChange={(e) => patchElement(selectedId, { borderRadiusPx: Number(e.target.value) })}
                      className="w-full accent-[#1D6F8A]"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Section Reorder List */}
            <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 space-y-2">
              <h3 className="text-xs font-extrabold text-[#1E3140]">ترتيب وإخفاء الأقسام</h3>
              {sectionOrder.map((key, idx) => {
                const secId = `section-${key}`;
                const hidden = visual.elements[secId]?.deleted || visual.elements[secId]?.hidden;
                return (
                  <div
                    key={key}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-xs ${
                      hidden ? 'bg-[#F7FAFC] border-[#E5EEF3] opacity-60' : 'bg-white border-[#DCE7EE]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(secId)}
                      className="font-bold text-[#1E3140] truncate text-start flex-1"
                    >
                      {idx + 1}. {SECTION_LABELS[key] || key}
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        className="p-1 rounded hover:bg-[#EDF5F9] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sectionOrder.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        className="p-1 rounded hover:bg-[#EDF5F9] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => patchElement(secId, { hidden: !visual.elements[secId]?.hidden })}
                        className="p-1 rounded hover:bg-[#EDF5F9]"
                      >
                        {hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-[#267E66]" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
