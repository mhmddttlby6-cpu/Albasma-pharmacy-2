import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  MessageCircle,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { usePharmacy } from '../../context/PharmacyContext';
import type {
  PromoStripDestinationType,
  PromoStripItem,
  PromoStripItemKind,
  PromoStripSettings,
} from '../../types/pharmacy';
import { isSafeVisualImageUrl } from '../../utils/visualEditor';

const ITEM_KINDS: Array<{ value: PromoStripItemKind; labelAr: string }> = [
  { value: 'image', labelAr: 'صورة فقط' },
  { value: 'image_text', labelAr: 'صورة ونص' },
  { value: 'product', labelAr: 'منتج' },
  { value: 'offer', labelAr: 'عرض' },
  { value: 'discount', labelAr: 'خصم' },
  { value: 'bundle', labelAr: 'باقة' },
  { value: 'event', labelAr: 'فعالية / موسم' },
];

const DEST_TYPES: Array<{ value: PromoStripDestinationType; labelAr: string }> = [
  { value: 'category', labelAr: 'قسم رئيسي' },
  { value: 'subcategory', labelAr: 'قسم فرعي' },
  { value: 'product', labelAr: 'منتج محدد' },
  { value: 'offer', labelAr: 'العروض' },
  { value: 'bundle', labelAr: 'الباقات' },
  { value: 'search', labelAr: 'بحث' },
  { value: 'chat', labelAr: 'محادثة الصيدلي' },
  { value: 'route', labelAr: 'صفحة داخل المتجر' },
];

const INTERNAL_ROUTES: Array<{ value: string; labelAr: string }> = [
  { value: '/shop', labelAr: 'كل المنتجات' },
  { value: '/offers', labelAr: 'العروض' },
  { value: '/discounts', labelAr: 'التخفيضات' },
  { value: '/bundles', labelAr: 'الباقات' },
  { value: '/events', labelAr: 'الفعاليات' },
  { value: '/brands', labelAr: 'العلامات التجارية' },
  { value: '/favorites', labelAr: 'المفضلة' },
  { value: '/orders', labelAr: 'طلباتي' },
  { value: '/chat', labelAr: 'محادثة الصيدلي' },
  { value: '/account', labelAr: 'حسابي' },
];

function createEmptyItem(order: number): PromoStripItem {
  return {
    id: `strip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'image_text',
    titleAr: 'عرض جديد',
    subtitleAr: '',
    badgeAr: '',
    imageUrl: '',
    bgColor: '#EBF4F8',
    textColor: '#1E3140',
    accentColor: '#1D6F8A',
    destinationType: 'offer',
    destinationValue: '',
    chatPrefillMessage: '',
    enabled: true,
    order,
  };
}

export function PromoStripEditor() {
  const {
    promoStripItems,
    promoStripSettings,
    categories,
    products,
    offers,
    adminAuth,
    uploadMediaAsset,
    savePromoStrip,
    notify,
  } = usePharmacy();

  const [items, setItems] = useState<PromoStripItem[]>(promoStripItems || []);
  const [stripSettings, setStripSettings] = useState<PromoStripSettings>(promoStripSettings);
  const [selectedId, setSelectedId] = useState<string | null>(promoStripItems?.[0]?.id || null);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  useEffect(() => {
    setItems(promoStripItems || []);
    setStripSettings(promoStripSettings);
  }, [promoStripItems, promoStripSettings]);

  const selectedItem = items.find((i) => i.id === selectedId) || null;

  const updateItem = (id: string, patch: Partial<PromoStripItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleAdd = () => {
    const next = createEmptyItem(items.length + 1);
    setItems((prev) => [...prev, next]);
    setSelectedId(next.id);
  };

  const handleDelete = (id: string) => {
    setItems((prev) => {
      const filtered = prev.filter((it) => it.id !== id).map((it, idx) => ({ ...it, order: idx + 1 }));
      if (selectedId === id) setSelectedId(filtered[0]?.id || null);
      return filtered;
    });
  };

  const handleMove = (index: number, delta: number) => {
    setItems((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy.map((it, idx) => ({ ...it, order: idx + 1 }));
    });
  };

  const handleImageUpload = async (item: PromoStripItem, file: File) => {
    if (adminAuth.status === 'authenticated') {
      setUploadingId(item.id);
      const uploaded = await uploadMediaAsset({
        file,
        entityType: 'banner',
        entityId: `promo-strip-${item.id}`,
        sortOrder: item.order,
        preserveTransparency: true,
        maxDimension: 960,
      });
      setUploadingId(null);
      if (uploaded?.imageUrl) {
        updateItem(item.id, { imageUrl: uploaded.imageUrl });
      }
      return;
    }
    notify('يرجى تسجيل الدخول كمسؤول لرفع الصور إلى التخزين المركزي.', 'warning');
  };

  const handleSave = async () => {
    for (const item of items) {
      if (item.imageUrl && !isSafeVisualImageUrl(item.imageUrl)) {
        notify(`رابط الصورة في العنصر "${item.titleAr}" غير آمن. استخدم HTTPS أو مسار محلي.`, 'warning');
        return;
      }
    }
    setSaving(true);
    try {
      const normalized = items.map((it, idx) => ({ ...it, order: idx + 1 }));
      await savePromoStrip(normalized, stripSettings);
    } finally {
      setSaving(false);
    }
  };

  const allSubcategories = categories.flatMap((c) =>
    (c.subcategories || []).map((s) => ({ catId: c.id, catName: c.nameAr, subId: s.id, subName: s.nameAr })),
  );

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#1E3140]">
              الشريط الترويجي أسفل الشعار مباشرة
            </h2>
            <p className="text-xs text-[#6C808F] mt-0.5">
              يظهر مباشرة أسفل شعار الصيدلية والهيدر، ويدعم السحب والتمرير التلقائي وفتح محادثة الصيدلي.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAdd}
              className="btn-press inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#EDF5F9] hover:bg-[#DCECF3] text-[#1D6F8A] text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة بطاقة</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="btn-press inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#267E66] hover:bg-[#1E6652] disabled:opacity-60 text-white text-xs font-bold"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ الشريط'}</span>
            </button>
          </div>
        </div>

        {/* Global strip settings */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-3 border-t border-[#EDF3F7]">
          <label className="flex items-center gap-2 text-xs font-bold text-[#354B5C] cursor-pointer">
            <input
              type="checkbox"
              checked={stripSettings.enabled}
              onChange={(e) => setStripSettings((s) => ({ ...s, enabled: e.target.checked }))}
              className="w-4 h-4 accent-[#267E66]"
            />
            <span>تفعيل الشريط</span>
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-[#354B5C] cursor-pointer">
            <input
              type="checkbox"
              checked={stripSettings.autoplay}
              onChange={(e) => setStripSettings((s) => ({ ...s, autoplay: e.target.checked }))}
              className="w-4 h-4 accent-[#267E66]"
            />
            <span>تمرير تلقائي</span>
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-[#354B5C] cursor-pointer">
            <input
              type="checkbox"
              checked={stripSettings.showArrows}
              onChange={(e) => setStripSettings((s) => ({ ...s, showArrows: e.target.checked }))}
              className="w-4 h-4 accent-[#267E66]"
            />
            <span>أسهم التنقل</span>
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#536878] tabular-nums">
              السرعة: {(stripSettings.intervalMs / 1000).toFixed(1)} ث
            </span>
            <input
              type="range"
              min={1500}
              max={15000}
              step={500}
              value={stripSettings.intervalMs}
              onChange={(e) =>
                setStripSettings((s) => ({ ...s, intervalMs: Number(e.target.value) }))
              }
              className="w-full accent-[#1D6F8A]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#536878] tabular-nums">
              الارتفاع: {stripSettings.heightPx}px
            </span>
            <input
              type="range"
              min={44}
              max={180}
              step={4}
              value={stripSettings.heightPx}
              onChange={(e) =>
                setStripSettings((s) => ({ ...s, heightPx: Number(e.target.value) }))
              }
              className="w-full accent-[#1D6F8A]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-[#536878] tabular-nums">
              عرض البطاقة: {stripSettings.cardWidthPx}px
            </span>
            <input
              type="range"
              min={120}
              max={420}
              step={10}
              value={stripSettings.cardWidthPx}
              onChange={(e) =>
                setStripSettings((s) => ({ ...s, cardWidthPx: Number(e.target.value) }))
              }
              className="w-full accent-[#1D6F8A]"
            />
          </label>
        </div>

        {/* Live strip preview */}
        {items.length > 0 && (
          <div className="pt-3 border-t border-[#EDF3F7]">
            <p className="text-[11px] font-bold text-[#6C808F] mb-2">معاينة حية للشريط</p>
            <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1">
              {items.filter((i) => i.enabled).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  style={{
                    backgroundColor: item.bgColor,
                    color: item.textColor,
                    height: `${stripSettings.heightPx}px`,
                    minWidth: `${Math.min(260, stripSettings.cardWidthPx)}px`,
                    borderRadius: `${stripSettings.borderRadiusPx}px`,
                  }}
                  className={`shrink-0 flex items-center gap-2 px-3 border border-[#DCE7EE] text-start transition-all ${
                    selectedId === item.id ? 'ring-2 ring-[#1D6F8A] ring-offset-1' : ''
                  }`}
                >
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt={item.titleAr}
                      className="h-full max-h-[80%] w-auto rounded-lg object-cover shrink-0"
                    />
                  )}
                  {item.kind !== 'image' && (
                    <div className="min-w-0">
                      {item.badgeAr && (
                        <span
                          style={{ backgroundColor: item.accentColor }}
                          className="inline-block text-[9px] font-bold text-white px-1.5 py-0.5 rounded mb-0.5"
                        >
                          {item.badgeAr}
                        </span>
                      )}
                      <p className="text-xs font-extrabold whitespace-nowrap">{item.titleAr || 'عنوان'}</p>
                      {item.subtitleAr && (
                        <p className="text-[10px] opacity-80 whitespace-nowrap">{item.subtitleAr}</p>
                      )}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Editor grid: list + inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Items list */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] p-4 space-y-2">
          <h3 className="text-sm font-extrabold text-[#1E3140] mb-2">
            عناصر الشريط ({items.length})
          </h3>
          {items.length === 0 ? (
            <p className="text-xs text-[#6C808F] py-6 text-center">
              لا توجد عناصر مخصصة بعد. اضغط «إضافة بطاقة» لإنشاء أول عنصر.
            </p>
          ) : (
            items.map((item, idx) => (
              <div
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={`p-3 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  selectedId === item.id
                    ? 'border-[#1D6F8A] bg-[#F2F8FB]'
                    : 'border-[#DCE7EE] bg-white hover:bg-[#F7FAFC]'
                } ${!item.enabled ? 'opacity-60' : ''}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-6 h-6 rounded-lg border border-black/10 shrink-0"
                    style={{ backgroundColor: item.bgColor }}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1E3140] truncate">
                      {item.titleAr || 'صورة بدون عنوان'}
                    </p>
                    <p className="text-[10px] text-[#6C808F]">
                      {ITEM_KINDS.find((k) => k.value === item.kind)?.labelAr} ·{' '}
                      {DEST_TYPES.find((d) => d.value === item.destinationType)?.labelAr}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#E6EFF4] disabled:opacity-30"
                    aria-label="تحريك للأعلى"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#E6EFF4] disabled:opacity-30"
                    aria-label="تحريك للأسفل"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateItem(item.id, { enabled: !item.enabled })}
                    className="p-1.5 rounded-lg text-[#536878] hover:bg-[#E6EFF4]"
                    aria-label="إظهار أو إخفاء"
                  >
                    {item.enabled ? <Eye className="w-3.5 h-3.5 text-[#267E66]" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="p-1.5 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                    aria-label="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Item Inspector */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 space-y-4">
          {!selectedItem ? (
            <p className="text-xs text-[#6C808F] py-10 text-center">
              اختر عنصراً من القائمة لتعديل خصائصه.
            </p>
          ) : (
            <>
              <h3 className="text-sm font-extrabold text-[#1E3140]">تعديل العنصر المحدد</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#354B5C]">نوع العنصر</span>
                  <select
                    value={selectedItem.kind}
                    onChange={(e) =>
                      updateItem(selectedItem.id, { kind: e.target.value as PromoStripItemKind })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE7EE] text-xs font-medium"
                  >
                    {ITEM_KINDS.map((k) => (
                      <option key={k.value} value={k.value}>{k.labelAr}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#354B5C]">الوجهة عند الضغط</span>
                  <select
                    value={selectedItem.destinationType}
                    onChange={(e) =>
                      updateItem(selectedItem.id, {
                        destinationType: e.target.value as PromoStripDestinationType,
                        destinationValue: e.target.value === 'route' ? '/offers' : '',
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE7EE] text-xs font-medium"
                  >
                    {DEST_TYPES.map((d) => (
                      <option key={d.value} value={d.value}>{d.labelAr}</option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#354B5C]">العنوان (عربي)</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={selectedItem.titleAr}
                    onChange={(e) => updateItem(selectedItem.id, { titleAr: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE7EE] text-xs"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[#354B5C]">شارة قصيرة (اختياري)</span>
                  <input
                    type="text"
                    maxLength={40}
                    value={selectedItem.badgeAr || ''}
                    onChange={(e) => updateItem(selectedItem.id, { badgeAr: e.target.value })}
                    placeholder="مثال: خصم 20%"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE7EE] text-xs"
                  />
                </label>
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-bold text-[#354B5C]">نص فرعي (اختياري)</span>
                  <input
                    type="text"
                    maxLength={160}
                    value={selectedItem.subtitleAr || ''}
                    onChange={(e) => updateItem(selectedItem.id, { subtitleAr: e.target.value })}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE7EE] text-xs"
                  />
                </label>
              </div>

              {/* Dynamic destination target selector */}
              <div className="p-3 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] space-y-2.5">
                {selectedItem.destinationType === 'category' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">اختر القسم</span>
                    <select
                      value={selectedItem.destinationValue}
                      onChange={(e) =>
                        updateItem(selectedItem.id, { destinationValue: e.target.value })
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCE7EE] text-xs bg-white"
                    >
                      <option value="">-- اختر قسماً --</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.nameAr}</option>
                      ))}
                    </select>
                  </label>
                )}

                {selectedItem.destinationType === 'subcategory' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">اختر القسم الفرعي</span>
                    <select
                      value={selectedItem.destinationValue}
                      onChange={(e) =>
                        updateItem(selectedItem.id, { destinationValue: e.target.value })
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCE7EE] text-xs bg-white"
                    >
                      <option value="">-- اختر قسماً فرعياً --</option>
                      {allSubcategories.map((s) => (
                        <option key={`${s.catId}:${s.subId}`} value={`${s.catId}:${s.subId}`}>
                          {s.catName} ← {s.subName}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {selectedItem.destinationType === 'product' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">اختر المنتج</span>
                    <select
                      value={selectedItem.destinationValue}
                      onChange={(e) => updateItem(selectedItem.id, { destinationValue: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCE7EE] text-xs bg-white"
                    >
                      <option value="">-- اختر منتجاً --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.nameAr}</option>
                      ))}
                    </select>
                  </label>
                )}

                {selectedItem.destinationType === 'offer' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">عرض محدد (أو اتركه فارغاً لصفحة العروض)</span>
                    <select
                      value={selectedItem.destinationValue}
                      onChange={(e) => updateItem(selectedItem.id, { destinationValue: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCE7EE] text-xs bg-white"
                    >
                      <option value="">جميع العروض</option>
                      {offers.map((o) => (
                        <option key={o.id} value={o.id}>{o.titleAr}</option>
                      ))}
                    </select>
                  </label>
                )}

                {selectedItem.destinationType === 'search' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">كلمة البحث</span>
                    <input
                      type="text"
                      value={selectedItem.destinationValue}
                      onChange={(e) => updateItem(selectedItem.id, { destinationValue: e.target.value })}
                      placeholder="مثال: واقي شمس"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCE7EE] text-xs bg-white"
                    />
                  </label>
                )}

                {selectedItem.destinationType === 'route' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-bold text-[#354B5C]">الصفحة الداخلية</span>
                    <select
                      value={selectedItem.destinationValue || '/shop'}
                      onChange={(e) => updateItem(selectedItem.id, { destinationValue: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#DCE7EE] text-xs bg-white"
                    >
                      {INTERNAL_ROUTES.map((r) => (
                        <option key={r.value} value={r.value}>{r.labelAr}</option>
                      ))}
                    </select>
                  </label>
                )}

                {selectedItem.destinationType === 'bundle' && (
                  <p className="text-xs text-[#536878]">يوجّه العميل مباشرة إلى صفحة الباقات.</p>
                )}

                {selectedItem.destinationType === 'chat' && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D6F8A]">
                      <MessageCircle className="w-4 h-4" />
                      <span>فتح محادثة الصيدلي (فارغة أو برسالة تمهيدية قابلة للتعديل)</span>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={selectedItem.chatPrefillMessage || ''}
                      onChange={(e) =>
                        updateItem(selectedItem.id, { chatPrefillMessage: e.target.value })
                      }
                      placeholder="اتركه فارغاً لفتح محادثة جديدة، أو اكتب رسالة تمهيدية قابلة للتعديل للعميل..."
                      className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] text-xs bg-white"
                    />
                  </div>
                )}
              </div>

              {/* Image upload or URL */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-[#354B5C]">صورة البطاقة (اختيارية)</span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="btn-press inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-[#1D6F8A] text-white text-xs font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingId === selectedItem.id ? 'جاري الرفع...' : 'رفع صورة'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingId === selectedItem.id}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleImageUpload(selectedItem, file);
                      }}
                    />
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={selectedItem.imageUrl || ''}
                    onChange={(e) => updateItem(selectedItem.id, { imageUrl: e.target.value })}
                    placeholder="https://..."
                    className="flex-1 min-w-[180px] min-h-[38px] px-3 rounded-xl border border-[#DCE7EE] text-xs"
                  />
                </div>
              </div>

              {/* Colors */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { key: 'bgColor', label: 'لون الخلفية' },
                  { key: 'textColor', label: 'لون النص' },
                  { key: 'accentColor', label: 'لون التمييز والشارة' },
                ].map((c) => (
                  <label key={c.key} className="block space-y-1">
                    <span className="text-[11px] font-bold text-[#354B5C]">{c.label}</span>
                    <div className="flex items-center gap-1.5 border border-[#DCE7EE] rounded-xl p-1">
                      <input
                        type="color"
                        value={String(selectedItem[c.key as keyof PromoStripItem] || '#1D6F8A')}
                        onChange={(e) =>
                          updateItem(selectedItem.id, { [c.key]: e.target.value } as Partial<PromoStripItem>)
                        }
                        className="w-7 h-7 rounded cursor-pointer border-0"
                      />
                      <span className="text-[10px] font-mono truncate">
                        {String(selectedItem[c.key as keyof PromoStripItem] || '')}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
