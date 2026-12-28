import React, {useState} from 'react';
import {Calendar, Edit2, Eye, EyeOff, Gift, Percent, Plus, Trash2, X} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {LoyaltyTierId, Promotion, PromotionType, TargetAudience} from '../../types/pharmacy';
import {AUDIENCE_LABELS} from '../../utils/arabicSearch';
import {isPromotionCurrentlyActive, PROMOTION_TYPE_LABELS} from '../../utils/promotionsEngine';
import {ConfirmModal} from '../../components/Shared';
import {SyncedOffersPanel} from '../../components/SyncedOffersPanel';

const ALL_PROMO_TYPES = Object.keys(PROMOTION_TYPE_LABELS) as PromotionType[];

interface PromoFormState {
  id?: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  type: PromotionType;
  discountType: 'percent' | 'fixed';
  discountValue: string;
  bundlePrice: string;
  minQty: string;
  freeQty: string;
  minOrderValue: string;
  maxDiscount: string;
  minOrdersCount: string;
  minLoyaltyTier: LoyaltyTierId;
  productIds: string[];
  categoryIds: string[];
  brandIds: string[];
  startDate: string;
  endDate: string;
  priority: string;
  active: boolean;
  targetAudience: TargetAudience;
}

export function AdminPromotions() {
  const {
    locale,
    promotions,
    products,
    categories,
    brands,
    settings,
    savePromotion,
    deletePromotion,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [filterType, setFilterType] = useState<'all' | PromotionType>('all');
  const [editing, setEditing] = useState<PromoFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Promotion | null>(null);

  const visiblePromos = promotions
    .filter((p) => (filterType === 'all' ? true : p.type === filterType))
    .sort((a, b) => (b.priority || 0) - (a.priority || 0));

  const openNew = () => {
    const today = new Date().toISOString().split('T')[0];
    const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
    setEditing({
      nameAr: '',
      nameEn: '',
      descriptionAr: '',
      type: 'product_discount',
      discountType: 'percent',
      discountValue: '15',
      bundlePrice: '',
      minQty: '2',
      freeQty: '1',
      minOrderValue: '120',
      maxDiscount: '',
      minOrdersCount: '2',
      minLoyaltyTier: 'silver',
      productIds: [],
      categoryIds: [],
      brandIds: [],
      startDate: today,
      endDate: nextMonth,
      priority: '10',
      active: true,
      targetAudience: 'shared',
    });
  };

  const openEdit = (p: Promotion) => {
    setEditing({
      id: p.id,
      nameAr: p.nameAr,
      nameEn: p.nameEn,
      descriptionAr: p.descriptionAr,
      type: p.type,
      discountType: p.discountType,
      discountValue: String(p.discountValue ?? 0),
      bundlePrice: p.bundlePrice ? String(p.bundlePrice) : '',
      minQty: p.minQty ? String(p.minQty) : '',
      freeQty: p.freeQty ? String(p.freeQty) : '',
      minOrderValue: p.minOrderValue ? String(p.minOrderValue) : '',
      maxDiscount: p.maxDiscount ? String(p.maxDiscount) : '',
      minOrdersCount: p.minOrdersCount ? String(p.minOrdersCount) : '',
      minLoyaltyTier: p.minLoyaltyTier || 'silver',
      productIds: p.productIds || [],
      categoryIds: p.categoryIds || [],
      brandIds: p.brandIds || [],
      startDate: p.startDate,
      endDate: p.endDate,
      priority: String(p.priority ?? 10),
      active: p.active,
      targetAudience: p.targetAudience || 'shared',
    });
  };

  const toggleId = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.nameAr.trim()) {
      notify(isRtl ? 'يرجى إدخال اسم العرض.' : 'Promotion title is required.', 'warning');
      return;
    }
    savePromotion({
      id: editing.id,
      nameAr: editing.nameAr.trim(),
      nameEn: editing.nameEn.trim() || editing.nameAr.trim(),
      descriptionAr: editing.descriptionAr.trim(),
      type: editing.type,
      discountType: editing.discountType,
      discountValue: Math.max(0, Number(editing.discountValue) || 0),
      bundlePrice: editing.bundlePrice ? Math.max(0, Number(editing.bundlePrice)) : undefined,
      minQty: editing.minQty ? Math.max(1, Number(editing.minQty)) : undefined,
      freeQty: editing.freeQty ? Math.max(1, Number(editing.freeQty)) : undefined,
      minOrderValue: editing.minOrderValue ? Math.max(0, Number(editing.minOrderValue)) : undefined,
      maxDiscount: editing.maxDiscount ? Math.max(0, Number(editing.maxDiscount)) : undefined,
      minOrdersCount: editing.minOrdersCount ? Math.max(1, Number(editing.minOrdersCount)) : undefined,
      minLoyaltyTier: editing.type === 'loyalty_offer' ? editing.minLoyaltyTier : undefined,
      productIds: editing.productIds,
      categoryIds: editing.categoryIds,
      brandIds: editing.brandIds,
      startDate: editing.startDate,
      endDate: editing.endDate,
      priority: Number(editing.priority) || 1,
      active: editing.active,
      targetAudience: editing.targetAudience,
    });
    setEditing(null);
  };

  const needsProducts =
    editing &&
    ['product_discount', 'group_discount', 'bundle', 'buy_x_get_y_free', 'buy_x_get_discount', 'multi_unit'].includes(
      editing.type,
    );
  const needsCategories = editing && editing.type === 'category_discount';
  const needsBrands = editing && editing.type === 'brand_discount';

  return (
    <div className="fade-enter space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3140]">
            {isRtl ? 'محرك العروض والباقات' : 'Promotions & Bundles Engine'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'تحكم في جميع أنواع الخصومات والباقات والتوصيل المجاني دون تكرار خصم غير مقصود (يُطبق العرض الأعلى أولوية).'
              : 'Configure all 12 promotion types, bundles, and thresholds with priority-based non-stacked pricing.'}
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{isRtl ? 'إنشاء عرض جديد' : 'Create Promotion'}</span>
        </button>
      </div>

      {/* Synced Google Sheets Offers (OFFER_PUBLIC_COLUMNS, soft delete) */}
      <SyncedOffersPanel />

      {/* Local 12-type promotions filter */}
      <div className="pt-2">
        <h2 className="text-sm font-bold text-[#1E3140] mb-3">
          {isRtl ? 'محرك العروض المحلية المتقدمة (12 نوعاً — يعمل محلياً)' : 'Advanced Local Promotions Engine (12 types)'}
        </h2>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setFilterType('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
            filterType === 'all'
              ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
              : 'bg-white text-[#536878] border-[#DCE7EE] hover:bg-[#EDF5F9]'
          }`}
        >
          {isRtl ? `الكل (${promotions.length})` : `All (${promotions.length})`}
        </button>
        {ALL_PROMO_TYPES.filter((t) => promotions.some((p) => p.type === t)).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilterType(t)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap border transition-colors ${
              filterType === t
                ? 'bg-[#E5F1F6] text-[#1D6F8A] border-[#1D6F8A]'
                : 'bg-white text-[#536878] border-[#DCE7EE] hover:bg-[#F7FAFC]'
            }`}
          >
            {isRtl ? PROMOTION_TYPE_LABELS[t].ar : PROMOTION_TYPE_LABELS[t].en}
          </button>
        ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visiblePromos.map((promo) => {
          const isLive = isPromotionCurrentlyActive(promo);
          return (
            <div
              key={promo.id}
              className="bg-white rounded-2xl border border-[#DCE7EE] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#E6F4EF] text-[#267E66] flex items-center justify-center shrink-0">
                      {promo.type === 'bundle' || promo.type === 'buy_x_get_y_free' ? (
                        <Gift className="w-4 h-4" />
                      ) : (
                        <Percent className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-bold text-[#1E3140] leading-snug">{promo.nameAr}</h2>
                      <p className="text-[11px] text-[#1D6F8A] font-medium mt-0.5">
                        {isRtl ? PROMOTION_TYPE_LABELS[promo.type].ar : PROMOTION_TYPE_LABELS[promo.type].en}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap ${
                        isLive
                          ? 'bg-[#E6F4EF] text-[#1E6652]'
                          : 'bg-[#EDF3F7] text-[#6C808F]'
                      }`}
                    >
                      {isLive ? (isRtl ? 'نشط الآن' : 'Live') : promo.active ? (isRtl ? 'مجدول/منتهي' : 'Scheduled/Ended') : isRtl ? 'موقوف' : 'Paused'}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#EDF5F9] text-[#1D6F8A] whitespace-nowrap">
                      {AUDIENCE_LABELS[promo.targetAudience || 'shared'].ar}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#536878] leading-relaxed">{promo.descriptionAr}</p>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#6C808F] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {promo.startDate} → {promo.endDate}
                  </span>
                  <span>
                    {isRtl ? 'الأولوية:' : 'Priority:'}{' '}
                    <strong className="text-[#1E3140]">{promo.priority}</strong>
                  </span>
                  {promo.type === 'bundle' && promo.bundlePrice ? (
                    <span className="text-[#267E66] font-semibold">
                      سعر الباقة: {promo.bundlePrice} {settings.currencyAr}
                    </span>
                  ) : promo.discountValue > 0 ? (
                    <span className="text-[#267E66] font-semibold">
                      خصم: {promo.discountValue}
                      {promo.discountType === 'percent' ? '%' : ` ${settings.currencyAr}`}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="pt-3 border-t border-[#EDF3F7] flex items-center justify-between gap-2">
                <div className="text-[11px] text-[#6C808F]">
                  {promo.productIds?.length ? `${promo.productIds.length} منتج · ` : ''}
                  {promo.categoryIds?.length ? `${promo.categoryIds.length} قسم · ` : ''}
                  {promo.brandIds?.length ? `${promo.brandIds.length} علامة` : ''}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => savePromotion({...promo, active: !promo.active})}
                    className="p-2 rounded-lg text-[#536878] hover:bg-[#EDF5F9]"
                    aria-label={promo.active ? 'إيقاف العرض' : 'تفعيل العرض'}
                  >
                    {promo.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(promo)}
                    className="p-2 rounded-lg text-[#1D6F8A] hover:bg-[#E5F1F6]"
                    aria-label="تعديل العرض"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(promo)}
                    className="p-2 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                    aria-label="حذف العرض"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add/Edit Promotion Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E3140]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="animate-modal-pop bg-white rounded-2xl border border-[#DCE7EE] max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-[#DCE7EE] flex items-center justify-between z-10">
              <h2 className="text-lg font-bold text-[#1E3140]">
                {editing.id ? (isRtl ? 'تعديل العرض' : 'Edit Promotion') : isRtl ? 'عرض ترويجي جديد' : 'New Promotion'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg hover:bg-[#EDF5F9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">عنوان العرض (عربي) *</label>
                  <input
                    type="text"
                    value={editing.nameAr}
                    onChange={(e) => setEditing({...editing, nameAr: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">نوع العرض</label>
                  <select
                    value={editing.type}
                    onChange={(e) => setEditing({...editing, type: e.target.value as PromotionType})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  >
                    {ALL_PROMO_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {isRtl ? PROMOTION_TYPE_LABELS[t].ar : PROMOTION_TYPE_LABELS[t].en}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">وصف العرض للعملاء</label>
                <textarea
                  rows={2}
                  value={editing.descriptionAr}
                  onChange={(e) => setEditing({...editing, descriptionAr: e.target.value})}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">الفئة المستهدفة للعرض</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['shared', 'men', 'women'] as TargetAudience[]).map((aud) => (
                    <button
                      key={aud}
                      type="button"
                      onClick={() => setEditing({...editing, targetAudience: aud})}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                        editing.targetAudience === aud
                          ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                          : 'bg-[#F7FAFC] text-[#536878] border-[#DCE7EE]'
                      }`}
                    >
                      {AUDIENCE_LABELS[aud].ar}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">نوع الخصم</label>
                  <select
                    value={editing.discountType}
                    onChange={(e) =>
                      setEditing({...editing, discountType: e.target.value as 'percent' | 'fixed'})
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm"
                  >
                    <option value="percent">نسبة %</option>
                    <option value="fixed">مبلغ ثابت</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">قيمة الخصم</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={editing.discountValue}
                    onChange={(e) => setEditing({...editing, discountValue: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">أقصى خصم (اختياري)</label>
                  <input
                    type="number"
                    min="0"
                    value={editing.maxDiscount}
                    onChange={(e) => setEditing({...editing, maxDiscount: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">الأولوية</label>
                  <input
                    type="number"
                    value={editing.priority}
                    onChange={(e) => setEditing({...editing, priority: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Conditional rule fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F7FAFC] p-3.5 rounded-xl border border-[#EDF3F7]">
                {editing.type === 'bundle' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                      سعر الباقة الإجمالي ({settings.currencyAr})
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={editing.bundlePrice}
                      onChange={(e) => setEditing({...editing, bundlePrice: e.target.value})}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-white text-sm tabular-nums"
                    />
                  </div>
                )}

                {['buy_x_get_y_free', 'buy_x_get_discount', 'multi_unit'].includes(editing.type) && (
                  <div>
                    <label className="block text-xs font-semibold text-[#354B5C] mb-1">أقل كمية (X)</label>
                    <input
                      type="number"
                      min="1"
                      value={editing.minQty}
                      onChange={(e) => setEditing({...editing, minQty: e.target.value})}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-white text-sm tabular-nums"
                    />
                  </div>
                )}

                {editing.type === 'buy_x_get_y_free' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#354B5C] mb-1">الكمية المجانية (Y)</label>
                    <input
                      type="number"
                      min="1"
                      value={editing.freeQty}
                      onChange={(e) => setEditing({...editing, freeQty: e.target.value})}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-white text-sm tabular-nums"
                    />
                  </div>
                )}

                {['min_order_discount', 'free_delivery', 'repeat_purchase', 'loyalty_offer'].includes(editing.type) && (
                  <div>
                    <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                      أقل قيمة للطلب ({settings.currencyAr})
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={editing.minOrderValue}
                      onChange={(e) => setEditing({...editing, minOrderValue: e.target.value})}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-white text-sm tabular-nums"
                    />
                  </div>
                )}

                {editing.type === 'repeat_purchase' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#354B5C] mb-1">رقم الطلب المؤهل</label>
                    <input
                      type="number"
                      min="2"
                      value={editing.minOrdersCount}
                      onChange={(e) => setEditing({...editing, minOrdersCount: e.target.value})}
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-white text-sm tabular-nums"
                    />
                  </div>
                )}

                {editing.type === 'loyalty_offer' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#354B5C] mb-1">أقل فئة ولاء</label>
                    <select
                      value={editing.minLoyaltyTier}
                      onChange={(e) =>
                        setEditing({...editing, minLoyaltyTier: e.target.value as LoyaltyTierId})
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] bg-white text-sm"
                    >
                      <option value="bronze">برونزي</option>
                      <option value="silver">فضي</option>
                      <option value="gold">ذهبي</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ البداية</label>
                  <input
                    type="date"
                    value={editing.startDate}
                    onChange={(e) => setEditing({...editing, startDate: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ الانتهاء</label>
                  <input
                    type="date"
                    value={editing.endDate}
                    onChange={(e) => setEditing({...editing, endDate: e.target.value})}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE7EE] text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Pickers */}
              {needsProducts && (
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                    اختر المنتجات المؤهلة ({editing.productIds.length})
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC]">
                    {products.map((prod) => (
                      <label key={prod.id} className="inline-flex items-center gap-2 text-xs text-[#354B5C] cursor-pointer py-1">
                        <input
                          type="checkbox"
                          checked={editing.productIds.includes(prod.id)}
                          onChange={() =>
                            setEditing({...editing, productIds: toggleId(editing.productIds, prod.id)})
                          }
                          className="accent-[#1D6F8A]"
                        />
                        <span className="truncate">{prod.nameAr}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {needsCategories && (
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                    اختر الأقسام المؤهلة ({editing.categoryIds.length})
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {categories.map((cat) => (
                      <label
                        key={cat.id}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                          editing.categoryIds.includes(cat.id)
                            ? 'bg-[#E5F1F6] border-[#1D6F8A] text-[#1D6F8A] font-semibold'
                            : 'bg-white border-[#DCE7EE] text-[#536878]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="hidden"
                          checked={editing.categoryIds.includes(cat.id)}
                          onChange={() =>
                            setEditing({...editing, categoryIds: toggleId(editing.categoryIds, cat.id)})
                          }
                        />
                        <span>{cat.nameAr}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {needsBrands && (
                <div>
                  <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                    اختر العلامات التجارية المؤهلة ({editing.brandIds.length})
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {brands.map((b) => (
                      <label
                        key={b.id}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                          editing.brandIds.includes(b.id)
                            ? 'bg-[#E5F1F6] border-[#1D6F8A] text-[#1D6F8A] font-semibold'
                            : 'bg-white border-[#DCE7EE] text-[#536878]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="hidden"
                          checked={editing.brandIds.includes(b.id)}
                          onChange={() =>
                            setEditing({...editing, brandIds: toggleId(editing.brandIds, b.id)})
                          }
                        />
                        <span>{b.nameAr}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-sm text-[#354B5C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({...editing, active: e.target.checked})}
                  className="accent-[#267E66]"
                />
                <span>تفعيل العرض مباشرة</span>
              </label>
            </div>

            <div className="sticky bottom-0 bg-[#F7FAFC] px-6 py-4 border-t border-[#DCE7EE] flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-white border border-[#DCE7EE] text-sm font-medium text-[#536878]"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press"
              >
                حفظ العرض
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف العرض الترويجي؟"
        message={`هل تريد حذف العرض «${deleteTarget?.nameAr || ''}»؟`}
        confirmLabel="حذف"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deletePromotion(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
