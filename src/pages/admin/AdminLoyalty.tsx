import React, {useState} from 'react';
import {Award, Gift, Save, Sparkles} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {LoyaltyConfig} from '../../types/pharmacy';
import {TIER_META} from '../../utils/loyaltyEngine';

export function AdminLoyalty() {
  const {locale, loyaltyConfig, loyaltySnapshot, settings, updateLoyaltyConfig} = usePharmacy();
  const isRtl = locale === 'ar';

  const [form, setForm] = useState<LoyaltyConfig>({...loyaltyConfig});

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateLoyaltyConfig({
      ...form,
      pointsPerAmount: Math.max(0, Number(form.pointsPerAmount) || 0),
      amountUnitLyd: Math.max(1, Number(form.amountUnitLyd) || 1),
      redeemPointsUnit: Math.max(1, Number(form.redeemPointsUnit) || 1),
      redeemValueLyd: Math.max(0, Number(form.redeemValueLyd) || 0),
      minRedeemPoints: Math.max(1, Number(form.minRedeemPoints) || 1),
      silverThresholdPts: Math.max(1, Number(form.silverThresholdPts) || 1),
      goldThresholdPts: Math.max(2, Number(form.goldThresholdPts) || 2),
      repeatOrderDiscountPercent: Math.max(0, Math.min(100, Number(form.repeatOrderDiscountPercent) || 0)),
      repeatOrderMinCount: Math.max(1, Number(form.repeatOrderMinCount) || 1),
      birthdayBonusPoints: Math.max(0, Number(form.birthdayBonusPoints) || 0),
    });
  };

  const tierMeta = TIER_META[loyaltySnapshot.tier];

  return (
    <div className="fade-enter space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1E3140]">
          {isRtl ? 'إعدادات برنامج الولاء والمكافآت' : 'Loyalty Program Rules'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'تحكم في قواعد كسب واستبدال النقاط، مستويات العملاء، والرسائل الموسمية (تُحسب محلياً من الطلبات التجريبية).'
            : 'Configure earning/redemption rates, tier thresholds, and seasonal rewards (computed locally from demo orders).'}
        </p>
      </div>

      {/* Live Snapshot Preview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4">
          <div className="flex items-center gap-2 text-xs text-[#6C808F] mb-1">
            <Award className="w-4 h-4 text-[#1D6F8A]" />
            <span>رصيد العميل التجريبي الحالي</span>
          </div>
          <p className="text-2xl font-bold text-[#1E3140] tabular-nums">{loyaltySnapshot.balance} نقطة</p>
          <span className={`inline-block mt-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-md ${tierMeta.bgClass} ${tierMeta.colorClass}`}>
            الفئة: {tierMeta.labelAr}
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4">
          <div className="flex items-center gap-2 text-xs text-[#6C808F] mb-1">
            <Gift className="w-4 h-4 text-[#267E66]" />
            <span>قيمة الاستبدال المتاحة</span>
          </div>
          <p className="text-2xl font-bold text-[#267E66] tabular-nums">
            {loyaltySnapshot.maxRedeemableValueLyd} {settings.currencyAr}
          </p>
          <p className="text-[11px] text-[#6C808F] mt-1 tabular-nums">
            الطلبات الصالحة: {loyaltySnapshot.validOrderCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4">
          <div className="flex items-center gap-2 text-xs text-[#6C808F] mb-1">
            <Sparkles className="w-4 h-4 text-[#8C5B12]" />
            <span>معدل الكسب الحالي</span>
          </div>
          <p className="text-lg font-bold text-[#1E3140] tabular-nums">
            {form.pointsPerAmount} نقطة / {form.amountUnitLyd} {settings.currencyAr}
          </p>
          <p className="text-[11px] text-[#6C808F] mt-1">
            الاستبدال: {form.redeemPointsUnit} نقطة = {form.redeemValueLyd} {settings.currencyAr}
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-[#DCE7EE] p-6 space-y-5">
        <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#1E3140] cursor-pointer">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => setForm({...form, enabled: e.target.checked})}
            className="w-4 h-4 accent-[#267E66]"
          />
          <span>تفعيل برنامج الولاء والنقاط في المتجر</span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#EDF3F7]">
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">عدد النقاط المكتسبة</label>
            <input
              type="number"
              min="0"
              value={form.pointsPerAmount}
              onChange={(e) => setForm({...form, pointsPerAmount: Number(e.target.value)})}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
              لكل مبلغ إنفاق ({settings.currencyAr})
            </label>
            <input
              type="number"
              min="1"
              value={form.amountUnitLyd}
              onChange={(e) => setForm({...form, amountUnitLyd: Number(e.target.value)})}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">وحدة استبدال النقاط</label>
            <input
              type="number"
              min="1"
              value={form.redeemPointsUnit}
              onChange={(e) => setForm({...form, redeemPointsUnit: Number(e.target.value)})}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
              قيمة الخصم المقابلة ({settings.currencyAr})
            </label>
            <input
              type="number"
              min="0"
              value={form.redeemValueLyd}
              onChange={(e) => setForm({...form, redeemValueLyd: Number(e.target.value)})}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">الحد الأدنى للاستبدال (نقطة)</label>
            <input
              type="number"
              min="1"
              value={form.minRedeemPoints}
              onChange={(e) => setForm({...form, minRedeemPoints: Number(e.target.value)})}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#EDF3F7]">
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">نقاط الفئة الفضية (Silver)</label>
            <input
              type="number"
              min="1"
              value={form.silverThresholdPts}
              onChange={(e) => setForm({...form, silverThresholdPts: Number(e.target.value)})}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">نقاط الفئة الذهبية (Gold)</label>
            <input
              type="number"
              min="2"
              value={form.goldThresholdPts}
              onChange={(e) => setForm({...form, goldThresholdPts: Number(e.target.value)})}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">خصم الطلب المتكرر (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              value={form.repeatOrderDiscountPercent}
              onChange={(e) => setForm({...form, repeatOrderDiscountPercent: Number(e.target.value)})}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">ابتداءً من الطلب رقم</label>
            <input
              type="number"
              min="1"
              value={form.repeatOrderMinCount}
              onChange={(e) => setForm({...form, repeatOrderMinCount: Number(e.target.value)})}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">مكافأة يوم الميلاد (نقطة)</label>
            <input
              type="number"
              min="0"
              value={form.birthdayBonusPoints}
              onChange={(e) => setForm({...form, birthdayBonusPoints: Number(e.target.value)})}
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">رسالة موسمية تظهر في صفحة الولاء</label>
          <input
            type="text"
            value={form.seasonalMessageAr}
            onChange={(e) => setForm({...form, seasonalMessageAr: e.target.value})}
            className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press"
          >
            <Save className="w-4 h-4" />
            <span>حفظ قواعد الولاء</span>
          </button>
        </div>
      </form>
    </div>
  );
}
