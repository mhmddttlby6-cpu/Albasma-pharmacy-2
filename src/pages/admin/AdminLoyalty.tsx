import React, {useEffect, useState} from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Cloud,
  Gift,
  Minus,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {GiftRewardItem, LoyaltyConfig, LoyaltyTransaction} from '../../types/pharmacy';
import {TIER_META} from '../../utils/loyaltyEngine';

const TX_TYPE_LABELS: Record<LoyaltyTransaction['type'], {ar: string; en: string; cls: string}> = {
  earn: {ar: 'كسب', en: 'Earned', cls: 'bg-[#E6F4EF] text-[#1E6652]'},
  redeem: {ar: 'استبدال', en: 'Redeemed', cls: 'bg-[#FBEFF1] text-[#9E424F]'},
  bonus: {ar: 'مكافأة', en: 'Bonus', cls: 'bg-[#FDF4E6] text-[#8C5B12]'},
  adjust: {ar: 'تعديل يدوي', en: 'Adjustment', cls: 'bg-[#E5F1F6] text-[#1D6F8A]'},
  expire: {ar: 'انتهاء صلاحية', en: 'Expired', cls: 'bg-[#EEF2F6] text-[#536878]'},
};

export function AdminLoyalty() {
  const {
    locale,
    loyaltyConfig,
    loyaltySnapshot,
    loyaltyTransactions,
    customerProfile,
    settings,
    remoteSync,
    adminAuth,
    updateLoyaltyConfig,
    adjustGiftPointsBalance,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [form, setForm] = useState<LoyaltyConfig>({
    ...loyaltyConfig,
    expiryEnabled: Boolean(loyaltyConfig.expiryEnabled),
    pointsExpiryDays: loyaltyConfig.pointsExpiryDays || 0,
    rewards: Array.isArray(loyaltyConfig.rewards) ? loyaltyConfig.rewards : [],
  });
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync from remote hydration only when the admin has no unsaved edits.
  useEffect(() => {
    if (!dirty) {
      setForm({
        ...loyaltyConfig,
        expiryEnabled: Boolean(loyaltyConfig.expiryEnabled),
        pointsExpiryDays: loyaltyConfig.pointsExpiryDays || 0,
        rewards: Array.isArray(loyaltyConfig.rewards) ? loyaltyConfig.rewards : [],
      });
    }
  }, [loyaltyConfig, dirty]);

  const updateForm = (patch: Partial<LoyaltyConfig>) => {
    setForm((prev) => ({...prev, ...patch}));
    setDirty(true);
  };

  // New reward draft
  const [newRewardTitleAr, setNewRewardTitleAr] = useState('');
  const [newRewardTitleEn, setNewRewardTitleEn] = useState('');
  const [newRewardDescAr, setNewRewardDescAr] = useState('');
  const [newRewardPoints, setNewRewardPoints] = useState<number>(50);

  // Manual balance adjustment
  const [adjMode, setAdjMode] = useState<'add' | 'deduct'>('add');
  const [adjAmount, setAdjAmount] = useState<string>('');
  const [adjReason, setAdjReason] = useState<string>('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const normalizedRewards: GiftRewardItem[] = (form.rewards || []).map((r) => ({
        ...r,
        id: r.id,
        titleAr: r.titleAr.trim(),
        titleEn: r.titleEn.trim() || r.titleAr.trim(),
        descriptionAr: (r.descriptionAr || '').trim() || undefined,
        descriptionEn: (r.descriptionEn || '').trim() || undefined,
        pointsCost: Math.max(1, Math.round(Number(r.pointsCost) || 1)),
        active: Boolean(r.active),
      }));

      const ok = await updateLoyaltyConfig({
        ...form,
        pointsPerAmount: Math.max(0, Number(form.pointsPerAmount) || 0),
        amountUnitLyd: Math.max(1, Number(form.amountUnitLyd) || 1),
        redeemPointsUnit: Math.max(1, Number(form.redeemPointsUnit) || 1),
        redeemValueLyd: Math.max(0, Number(form.redeemValueLyd) || 0),
        minRedeemPoints: Math.max(1, Number(form.minRedeemPoints) || 1),
        silverThresholdPts: Math.max(1, Number(form.silverThresholdPts) || 1),
        goldThresholdPts: Math.max(2, Number(form.goldThresholdPts) || 2),
        repeatOrderDiscountPercent: Math.max(
          0,
          Math.min(100, Number(form.repeatOrderDiscountPercent) || 0),
        ),
        repeatOrderMinCount: Math.max(1, Number(form.repeatOrderMinCount) || 1),
        birthdayBonusPoints: Math.max(0, Number(form.birthdayBonusPoints) || 0),
        expiryEnabled: Boolean(form.expiryEnabled),
        pointsExpiryDays: Math.max(0, Math.round(Number(form.pointsExpiryDays) || 0)),
        rewards: normalizedRewards,
      });
      if (ok) {
        setDirty(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddReward = () => {
    const titleAr = newRewardTitleAr.trim();
    if (!titleAr) return;
    const cost = Math.max(1, Math.round(Number(newRewardPoints) || 1));
    const item: GiftRewardItem = {
      id: `reward-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      titleAr,
      titleEn: newRewardTitleEn.trim() || titleAr,
      descriptionAr: newRewardDescAr.trim() || undefined,
      pointsCost: cost,
      active: true,
    };
    updateForm({rewards: [...(form.rewards || []), item]});
    setNewRewardTitleAr('');
    setNewRewardTitleEn('');
    setNewRewardDescAr('');
    setNewRewardPoints(50);
  };

  const handleUpdateReward = (id: string, patch: Partial<GiftRewardItem>) => {
    updateForm({
      rewards: (form.rewards || []).map((r) => (r.id === id ? {...r, ...patch} : r)),
    });
  };

  const handleDeleteReward = (id: string) => {
    updateForm({
      rewards: (form.rewards || []).filter((r) => r.id !== id),
    });
  };

  const handleManualAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = Math.round(Number(adjAmount) || 0);
    if (raw <= 0) return;
    const delta = adjMode === 'add' ? raw : -raw;
    adjustGiftPointsBalance(delta, adjReason);
    setAdjAmount('');
    setAdjReason('');
  };

  const tierMeta = TIER_META[loyaltySnapshot.tier];
  const rewardsList = form.rewards || [];
  const isRemoteAuth = adminAuth.status === 'authenticated';

  return (
    <div className="fade-enter space-y-6 max-w-4xl pb-24 sm:pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3140]">
            {isRtl ? 'إعدادات نقاط الهدايا والمكافآت' : 'Gift Points & Rewards'}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'تحكم في قواعد كسب واستبدال نقاط الهدايا، المكافآت المتاحة، صلاحية النقاط، والتعديلات اليدوية.'
              : 'Configure Gift Points earning/redemption rules, available rewards, expiry rules, and manual adjustments.'}
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold ${
            isRemoteAuth
              ? 'bg-[#E6F4EF] text-[#1E6652]'
              : 'bg-[#FDF4E6] text-[#8C5B12]'
          }`}
        >
          <Cloud className="w-4 h-4 shrink-0" />
          <span>
            {isRemoteAuth
              ? remoteSync.giftPointsSyncedFromRemote
                ? isRtl
                  ? 'متزامن عبر جميع الأجهزة'
                  : 'Synced across devices'
                : isRtl
                ? 'جاهز للمزامنة عبر Google Sheets'
                : 'Ready to sync via Google Sheets'
              : isRtl
              ? 'وضع محلي فقط — سجّل الدخول للمزامنة'
              : 'Local only — sign in to sync'}
          </span>
        </div>
      </div>

      {/* Live Snapshot Preview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4">
          <div className="flex items-center gap-2 text-xs text-[#6C808F] mb-1">
            <Award className="w-4 h-4 text-[#1D6F8A]" />
            <span>{isRtl ? 'رصيد نقاط الهدايا (هذا الجهاز)' : 'Gift Points Balance (Local)'}</span>
          </div>
          <p className="text-2xl font-bold text-[#1E3140] tabular-nums">
            {loyaltySnapshot.balance} {isRtl ? 'نقطة' : 'pts'}
          </p>
          <span
            className={`inline-block mt-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-md ${tierMeta.bgClass} ${tierMeta.colorClass}`}
          >
            {isRtl ? `الفئة: ${tierMeta.labelAr}` : `Tier: ${tierMeta.labelEn}`}
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4">
          <div className="flex items-center gap-2 text-xs text-[#6C808F] mb-1">
            <Gift className="w-4 h-4 text-[#267E66]" />
            <span>{isRtl ? 'قيمة الاستبدال المتاحة' : 'Redeemable Value'}</span>
          </div>
          <p className="text-2xl font-bold text-[#267E66] tabular-nums">
            {loyaltySnapshot.maxRedeemableValueLyd}{' '}
            {isRtl ? settings.currencyAr : settings.currencyEn}
          </p>
          <p className="text-[11px] text-[#6C808F] mt-1 tabular-nums">
            {isRtl
              ? `الطلبات الصالحة: ${loyaltySnapshot.validOrderCount}`
              : `Eligible orders: ${loyaltySnapshot.validOrderCount}`}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4">
          <div className="flex items-center gap-2 text-xs text-[#6C808F] mb-1">
            <Sparkles className="w-4 h-4 text-[#8C5B12]" />
            <span>{isRtl ? 'معدل الكسب والصلاحية' : 'Earn Rate & Expiry'}</span>
          </div>
          <p className="text-lg font-bold text-[#1E3140] tabular-nums">
            {form.pointsPerAmount} {isRtl ? 'نقطة' : 'pts'} / {form.amountUnitLyd}{' '}
            {isRtl ? settings.currencyAr : settings.currencyEn}
          </p>
          <p className="text-[11px] text-[#6C808F] mt-1">
            {form.expiryEnabled && (form.pointsExpiryDays || 0) > 0
              ? isRtl
                ? `تنتهي بعد ${form.pointsExpiryDays} يوم`
                : `Expires after ${form.pointsExpiryDays} days`
              : isRtl
              ? 'بدون تاريخ انتهاء'
              : 'No expiration'}
          </p>
        </div>
      </div>

      {/* Main Synced Configuration Form */}
      <form
        id="gift-points-form"
        onSubmit={(e) => void handleSave(e)}
        className="space-y-6"
      >
        {/* Rules Card */}
        <section className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#1E3140]">
              {isRtl ? 'قواعد الكسب والاستبدال' : 'Earning & Redemption Rules'}
            </h2>
            <label className="inline-flex items-center gap-2.5 min-h-[44px] px-3 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-sm font-semibold text-[#1E3140] cursor-pointer">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => updateForm({enabled: e.target.checked})}
                className="w-5 h-5 accent-[#267E66]"
              />
              <span>{isRtl ? 'تفعيل برنامج نقاط الهدايا' : 'Enable Gift Points'}</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#EDF3F7]">
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                {isRtl ? 'عدد نقاط الهدايا المكتسبة' : 'Points Earned'}
              </label>
              <input
                type="number"
                min="0"
                value={form.pointsPerAmount}
                onChange={(e) => updateForm({pointsPerAmount: Number(e.target.value)})}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                {isRtl
                  ? `لكل مبلغ إنفاق (${settings.currencyAr})`
                  : `Per Spend Amount (${settings.currencyEn})`}
              </label>
              <input
                type="number"
                min="1"
                value={form.amountUnitLyd}
                onChange={(e) => updateForm({amountUnitLyd: Number(e.target.value)})}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                {isRtl ? 'وحدة استبدال النقاط' : 'Redeem Unit (pts)'}
              </label>
              <input
                type="number"
                min="1"
                value={form.redeemPointsUnit}
                onChange={(e) => updateForm({redeemPointsUnit: Number(e.target.value)})}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                {isRtl
                  ? `قيمة الخصم المقابلة (${settings.currencyAr})`
                  : `Monetary Value (${settings.currencyEn})`}
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={form.redeemValueLyd}
                onChange={(e) => updateForm({redeemValueLyd: Number(e.target.value)})}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                {isRtl ? 'الحد الأدنى للاستبدال (نقطة)' : 'Minimum Redeem Points'}
              </label>
              <input
                type="number"
                min="1"
                value={form.minRedeemPoints}
                onChange={(e) => updateForm({minRedeemPoints: Number(e.target.value)})}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#EDF3F7]">
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                {isRtl ? 'نقاط الفئة الفضية (Silver)' : 'Silver Tier Threshold'}
              </label>
              <input
                type="number"
                min="1"
                value={form.silverThresholdPts}
                onChange={(e) => updateForm({silverThresholdPts: Number(e.target.value)})}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                {isRtl ? 'نقاط الفئة الذهبية (Gold)' : 'Gold Tier Threshold'}
              </label>
              <input
                type="number"
                min="2"
                value={form.goldThresholdPts}
                onChange={(e) => updateForm({goldThresholdPts: Number(e.target.value)})}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                {isRtl ? 'خصم الطلب المتكرر (%)' : 'Repeat Order Discount (%)'}
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={form.repeatOrderDiscountPercent}
                onChange={(e) =>
                  updateForm({repeatOrderDiscountPercent: Number(e.target.value)})
                }
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                {isRtl ? 'ابتداءً من الطلب رقم' : 'Starting From Order #'}
              </label>
              <input
                type="number"
                min="1"
                value={form.repeatOrderMinCount}
                onChange={(e) => updateForm({repeatOrderMinCount: Number(e.target.value)})}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
                {isRtl ? 'مكافأة يوم الميلاد (نقطة)' : 'Birthday Bonus Points'}
              </label>
              <input
                type="number"
                min="0"
                value={form.birthdayBonusPoints}
                onChange={(e) => updateForm({birthdayBonusPoints: Number(e.target.value)})}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
          </div>

          {/* Expiration rules */}
          <div className="pt-4 border-t border-[#EDF3F7] space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#1E3140]">
              <Clock className="w-4 h-4 text-[#1D6F8A]" />
              <span>{isRtl ? 'قواعد صلاحية النقاط' : 'Expiration Rules'}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <label className="inline-flex items-center gap-2.5 min-h-[44px] px-3.5 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-sm font-semibold text-[#1E3140] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.expiryEnabled)}
                  onChange={(e) =>
                    updateForm({
                      expiryEnabled: e.target.checked,
                      pointsExpiryDays:
                        e.target.checked && (!form.pointsExpiryDays || form.pointsExpiryDays < 1)
                          ? 180
                          : form.pointsExpiryDays || 0,
                    })
                  }
                  className="w-5 h-5 accent-[#1D6F8A]"
                />
                <span>{isRtl ? 'تفعيل انتهاء صلاحية نقاط الهدايا' : 'Enable Points Expiration'}</span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-[#354B5C] mb-1">
                  {isRtl ? 'عدد أيام الصلاحية قبل الانتهاء' : 'Days Until Expiry'}
                </label>
                <input
                  type="number"
                  min="0"
                  max="3650"
                  disabled={!form.expiryEnabled}
                  value={form.pointsExpiryDays || 0}
                  onChange={(e) =>
                    updateForm({pointsExpiryDays: Math.max(0, Number(e.target.value))})
                  }
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums disabled:opacity-50"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#6C808F]">
              {isRtl
                ? 'تظهر سياسة الصلاحية للعملاء في صفحة نقاط الهدايا وتُحفظ دون مسح أي أرصدة سابقة.'
                : 'The expiry policy is displayed to customers on their Gift Points page without erasing existing balances.'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
              {isRtl
                ? 'رسالة موسمية تظهر في صفحة نقاط الهدايا'
                : 'Seasonal message shown on the Gift Points page'}
            </label>
            <input
              type="text"
              value={form.seasonalMessageAr}
              onChange={(e) => updateForm({seasonalMessageAr: e.target.value})}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
            />
          </div>
        </section>

        {/* Available Rewards CRUD Card */}
        <section className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gift className="w-5 h-5 text-[#267E66]" />
              <h2 className="text-base font-bold text-[#1E3140]">
                {isRtl ? 'المكافآت المتاحة للاستبدال' : 'Available Gift Rewards'}
              </h2>
            </div>
            <span className="text-xs font-semibold text-[#6C808F] tabular-nums">
              {rewardsList.length}
            </span>
          </div>

          {rewardsList.length === 0 ? (
            <p className="text-xs text-[#6C808F] bg-[#F7FAFC] border border-dashed border-[#DCE7EE] rounded-xl p-4 text-center">
              {isRtl
                ? 'لا توجد مكافآت مضافة بعد. أضف مكافأة جديدة أدناه لتظهر للعملاء في صفحة حسابهم.'
                : 'No rewards added yet. Add a reward below to show it on the customer account page.'}
            </p>
          ) : (
            <div className="space-y-3">
              {rewardsList.map((reward) => (
                <div
                  key={reward.id}
                  className="rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] p-3.5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-semibold text-[#536878] mb-1">
                        {isRtl ? 'عنوان المكافأة (عربي)' : 'Reward Title (AR)'}
                      </label>
                      <input
                        type="text"
                        value={reward.titleAr}
                        onChange={(e) =>
                          handleUpdateReward(reward.id, {titleAr: e.target.value})
                        }
                        className="w-full min-h-[42px] px-3 rounded-lg border border-[#DCE7EE] bg-white text-sm"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-semibold text-[#536878] mb-1">
                        {isRtl ? 'العنوان بالإنجليزية' : 'Reward Title (EN)'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={reward.titleEn}
                        onChange={(e) =>
                          handleUpdateReward(reward.id, {titleEn: e.target.value})
                        }
                        className="w-full min-h-[42px] px-3 rounded-lg border border-[#DCE7EE] bg-white text-sm"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#536878] mb-1">
                        {isRtl ? 'التكلفة (نقطة)' : 'Points Cost'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={reward.pointsCost}
                        onChange={(e) =>
                          handleUpdateReward(reward.id, {
                            pointsCost: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-full min-h-[42px] px-3 rounded-lg border border-[#DCE7EE] bg-white text-sm tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={reward.descriptionAr || ''}
                      onChange={(e) =>
                        handleUpdateReward(reward.id, {descriptionAr: e.target.value})
                      }
                      placeholder={isRtl ? 'وصف مختصر للمكافأة (اختياري)' : 'Short description (optional)'}
                      className="flex-1 min-w-[200px] min-h-[40px] px-3 rounded-lg border border-[#DCE7EE] bg-white text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg bg-white border border-[#DCE7EE] text-xs font-semibold text-[#1E3140] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={reward.active}
                          onChange={(e) =>
                            handleUpdateReward(reward.id, {active: e.target.checked})
                          }
                          className="w-4 h-4 accent-[#267E66]"
                        />
                        <span>{isRtl ? 'مفعل' : 'Active'}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDeleteReward(reward.id)}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg bg-[#FBEFF1] text-[#9E424F] hover:bg-[#F5DCE0] btn-press"
                        aria-label={isRtl ? 'حذف المكافأة' : 'Delete reward'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add Reward Form */}
          <div className="rounded-xl border border-dashed border-[#B7D5E2] bg-[#F2F8FB] p-4 space-y-3">
            <p className="text-xs font-bold text-[#1D6F8A]">
              {isRtl ? 'إضافة مكافأة جديدة' : 'Add New Reward'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                type="text"
                value={newRewardTitleAr}
                onChange={(e) => setNewRewardTitleAr(e.target.value)}
                placeholder={isRtl ? 'مثال: قسيمة خصم 10 د.ل' : 'Arabic title (e.g. 10 LYD voucher)'}
                className="sm:col-span-5 min-h-[44px] px-3.5 rounded-xl border border-[#DCE7EE] bg-white text-sm"
              />
              <input
                type="text"
                dir="ltr"
                value={newRewardTitleEn}
                onChange={(e) => setNewRewardTitleEn(e.target.value)}
                placeholder={isRtl ? 'English title (optional)' : 'English title'}
                className="sm:col-span-4 min-h-[44px] px-3.5 rounded-xl border border-[#DCE7EE] bg-white text-sm"
              />
              <input
                type="number"
                min="1"
                value={newRewardPoints}
                onChange={(e) => setNewRewardPoints(Number(e.target.value))}
                placeholder={isRtl ? 'النقاط' : 'Points'}
                className="sm:col-span-3 min-h-[44px] px-3.5 rounded-xl border border-[#DCE7EE] bg-white text-sm tabular-nums"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <input
                type="text"
                value={newRewardDescAr}
                onChange={(e) => setNewRewardDescAr(e.target.value)}
                placeholder={isRtl ? 'تفاصيل أو شروط الاستبدال (اختياري)' : 'Description (optional)'}
                className="flex-1 min-w-[200px] min-h-[44px] px-3.5 rounded-xl border border-[#DCE7EE] bg-white text-xs"
              />
              <button
                type="button"
                onClick={handleAddReward}
                disabled={!newRewardTitleAr.trim()}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#267E66] hover:bg-[#1E6652] disabled:opacity-50 text-white text-sm font-bold btn-press"
              >
                <Plus className="w-4 h-4" />
                <span>{isRtl ? 'إضافة المكافأة' : 'Add Reward'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Save Bar (desktop inline + mobile sticky) */}
        <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 bg-white/95 backdrop-blur border border-[#DCE7EE] shadow-md rounded-2xl p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#536878]">
            {dirty ? (
              <span className="text-[#8C5B12]">
                {isRtl ? 'لديك تغييرات غير محفوظة في قواعد نقاط الهدايا.' : 'You have unsaved Gift Points changes.'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[#1E6652]">
                <CheckCircle2 className="w-4 h-4" />
                {isRtl ? 'كل الإعدادات محفوظة.' : 'All settings saved.'}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] disabled:opacity-60 text-white text-sm font-bold btn-press"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? isRtl
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isRtl
                ? 'حفظ إعدادات نقاط الهدايا'
                : 'Save Gift Points Settings'}
            </span>
          </button>
        </div>
      </form>

      {/* Manual Customer Balance Adjustment (preserves existing balance & history) */}
      <section className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#1E3140]">
            {isRtl ? 'تعديل يدوي لرصيد نقاط الهدايا' : 'Manual Gift Points Adjustment'}
          </h2>
          <p className="text-xs text-[#6C808F] mt-0.5">
            {isRtl
              ? `العميل الحالي على هذا الجهاز: ${customerProfile.name || 'ضيف'} — الرصيد الحالي: ${loyaltySnapshot.balance} نقطة. يتم تسجيل كل تعديل في السجل دون حذف الحركات السابقة.`
              : `Current local customer: ${customerProfile.name || 'Guest'} — Balance: ${loyaltySnapshot.balance} pts. Every adjustment is appended to history without deleting past records.`}
          </p>
        </div>

        <form onSubmit={handleManualAdjust} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3 flex gap-1 p-1 rounded-xl bg-[#F0F5F9]">
            <button
              type="button"
              onClick={() => setAdjMode('add')}
              className={`flex-1 min-h-[40px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                adjMode === 'add' ? 'bg-[#267E66] text-white' : 'text-[#536878]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isRtl ? 'إضافة' : 'Add'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAdjMode('deduct')}
              className={`flex-1 min-h-[40px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                adjMode === 'deduct' ? 'bg-[#9E424F] text-white' : 'text-[#536878]'
              }`}
            >
              <Minus className="w-3.5 h-3.5" />
              <span>{isRtl ? 'خصم' : 'Deduct'}</span>
            </button>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[#354B5C] mb-1">
              {isRtl ? 'عدد النقاط' : 'Points'}
            </label>
            <input
              type="number"
              min="1"
              value={adjAmount}
              onChange={(e) => setAdjAmount(e.target.value)}
              placeholder="25"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-semibold text-[#354B5C] mb-1">
              {isRtl ? 'سبب التعديل' : 'Reason'}
            </label>
            <input
              type="text"
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder={isRtl ? 'مثال: مكافأة ترحيبية أو تعويض عميل' : 'e.g. Goodwill bonus'}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={!adjAmount || Number(adjAmount) <= 0}
              className="w-full min-h-[44px] rounded-xl bg-[#1E3140] hover:bg-[#152430] disabled:opacity-45 text-white text-sm font-bold btn-press"
            >
              {isRtl ? 'تطبيق' : 'Apply'}
            </button>
          </div>
        </form>
      </section>

      {/* Immutable Transaction Log */}
      <section className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#1E3140]">
            {isRtl ? 'سجل حركات نقاط الهدايا' : 'Gift Points History'}
          </h2>
          <span className="text-xs text-[#6C808F] tabular-nums">
            {loyaltyTransactions.length}
          </span>
        </div>

        {loyaltyTransactions.length === 0 ? (
          <p className="text-sm text-[#6C808F] py-3">
            {isRtl ? 'لا توجد حركات مسجلة بعد.' : 'No transactions recorded yet.'}
          </p>
        ) : (
          <div className="divide-y divide-[#EDF3F7]">
            {loyaltyTransactions.slice(0, 20).map((tx) => {
              const meta = TX_TYPE_LABELS[tx.type] || TX_TYPE_LABELS.adjust;
              return (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${meta.cls}`}
                      >
                        {isRtl ? meta.ar : meta.en}
                      </span>
                      <p className="text-sm font-medium text-[#1E3140] truncate">
                        {tx.descriptionAr}
                      </p>
                    </div>
                    <p className="text-[11px] text-[#879AA8] mt-0.5 tabular-nums">
                      {tx.date}
                      {tx.orderNumber ? ` · #${tx.orderNumber}` : ''}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold tabular-nums shrink-0 ${
                      tx.points >= 0 ? 'text-[#267E66]' : 'text-[#9E424F]'
                    }`}
                  >
                    {tx.points >= 0 ? `+${tx.points}` : tx.points}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
