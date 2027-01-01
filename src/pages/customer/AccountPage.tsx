import React, {useEffect, useState} from 'react';
import {Award, CheckCircle2, Heart, LogOut, Package, ShieldAlert, User, XCircle} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {fetchMyGiftPoints, loadSavedChatAccount} from '../../services/chatApi';
import {CustomerGiftPointsSummary} from '../../types/pharmacy';
import {formatCurrency, formatDateTime} from '../../utils/format';
import {TIER_META} from '../../utils/loyaltyEngine';
import {ProductCard} from '../../components/ProductCard';

export function AccountPage() {
  const {
    locale,
    customerProfile,
    loyaltyConfig,
    loyaltySnapshot,
    loyaltyTransactions,
    orders,
    favorites,
    recentlyViewed,
    products,
    categories,
    settings,
    registerDemoCustomer,
    loginDemoCustomer,
    logoutDemoCustomer,
    updateCustomerProfile,
    navigateCustomer,
  } = usePharmacy();
  const isRtl = locale === 'ar';
  const cur = (n: number) => formatCurrency(n, locale, settings.currencyAr, settings.currencyEn);

  const [authTab, setAuthTab] = useState<'login' | 'register'>('register');
  const [name, setName] = useState(customerProfile.name === 'عميل تجريبي' ? '' : customerProfile.name);
  const [phone, setPhone] = useState(customerProfile.phone || '');
  const [city, setCity] = useState(customerProfile.city || 'طرابلس');
  const [address, setAddress] = useState(customerProfile.address || '');
  const [birthday, setBirthday] = useState(customerProfile.birthday || '');
  const [serverGiftPoints, setServerGiftPoints] = useState<CustomerGiftPointsSummary | null>(null);
  const [giftPointsLoading, setGiftPointsLoading] = useState(false);

  useEffect(() => {
    const acc = loadSavedChatAccount();
    if (!acc?.accessToken) return;
    let cancelled = false;
    setGiftPointsLoading(true);
    fetchMyGiftPoints(acc.accessToken)
      .then((summary) => {
        if (!cancelled && summary) setServerGiftPoints(summary);
      })
      .catch(() => {
        // Silently ignore if backend not updated or offline
      })
      .finally(() => {
        if (!cancelled) setGiftPointsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const recentProducts = recentlyViewed
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 4);

  const tierMeta = TIER_META[loyaltySnapshot.tier];

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || phone.trim().length < 6) return;
    registerDemoCustomer({name, phone, city, address, birthday});
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    loginDemoCustomer(phone);
  };

  const togglePrefCat = (catId: string) => {
    const exists = customerProfile.preferredCategories.includes(catId);
    const next = exists
      ? customerProfile.preferredCategories.filter((id) => id !== catId)
      : [...customerProfile.preferredCategories, catId];
    updateCustomerProfile({preferredCategories: next});
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1E3140]">
          {isRtl ? 'حساب العميل ونقاط الهدايا' : 'Customer Account & Gift Points'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'ملف العميل وتفضيلات التسوق وسجل نقاط الهدايا المحفوظ على هذا الجهاز.'
            : 'Customer profile, shopping preferences, and Gift Points balance saved on this device.'}
        </p>
      </div>

      {/* Privacy notice */}
      <div className="p-3.5 rounded-xl bg-[#EDF5F9] text-[#284B63] text-xs flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-[#1D6F8A] shrink-0 mt-0.5" />
        <span>
          {isRtl
            ? 'يتم حفظ بيانات الملف وسجل نقاط الهدايا محلياً في متصفحك. لا يتم حفظ أي كلمات مرور أو بيانات صحية حساسة.'
            : 'Profile and Gift Points history are stored locally in your browser. No passwords or sensitive health records are stored.'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Profile / Demo Auth Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] p-6 space-y-5">
          {!customerProfile.loggedIn ? (
            <>
              <div className="flex items-center gap-1 p-1 bg-[#EDF5F9] rounded-xl">
                <button
                  type="button"
                  onClick={() => setAuthTab('register')}
                  className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                    authTab === 'register' ? 'bg-white text-[#1D6F8A] shadow-sm' : 'text-[#536878]'
                  }`}
                >
                  {isRtl ? 'إنشاء ملف عميل' : 'Create Profile'}
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab('login')}
                  className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                    authTab === 'login' ? 'bg-white text-[#1D6F8A] shadow-sm' : 'text-[#536878]'
                  }`}
                >
                  {isRtl ? 'دخول برقم الهاتف' : 'Phone Sign-In'}
                </button>
              </div>

              {authTab === 'register' ? (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#354B5C] mb-1">الاسم الكامل *</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isRtl ? 'أدخل اسمك الكامل' : 'Enter your full name'}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#354B5C] mb-1">رقم الهاتف *</label>
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="091 000 0000"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm text-end"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#354B5C] mb-1">المدينة</label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#354B5C] mb-1">تاريخ الميلاد (اختياري)</label>
                      <input
                        type="date"
                        value={birthday}
                        onChange={(e) => setBirthday(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="btn-press w-full py-3 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-bold"
                  >
                    {isRtl ? 'إنشاء ملف العميل' : 'Create Profile'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="space-y-4">
                  <p className="text-xs text-[#6C808F]">
                    {isRtl
                      ? 'دخول سريع برقم الهاتف بدون كلمة مرور.'
                      : 'Quick sign-in with your phone number (no password stored).'}
                  </p>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="091 000 0000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm text-end"
                  />
                  <button
                    type="submit"
                    className="btn-press w-full py-3 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-bold"
                  >
                    {isRtl ? 'متابعة الدخول' : 'Sign In'}
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#E5F1F6] text-[#1D6F8A] flex items-center justify-center">
                    <User className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-[#1E3140]">{customerProfile.name}</h2>
                    <p dir="ltr" className="text-xs text-[#6C808F] tabular-nums">
                      {customerProfile.phone}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={logoutDemoCustomer}
                  className="p-2 rounded-lg text-[#9E424F] hover:bg-[#FBEFF1]"
                  aria-label="تسجيل خروج"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => navigateCustomer('orders')}
                  className="p-3 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-start hover:border-[#1D6F8A]"
                >
                  <Package className="w-4 h-4 text-[#1D6F8A] mb-1" />
                  <p className="text-xs text-[#6C808F]">{isRtl ? 'الطلبات' : 'Orders'}</p>
                  <p className="text-lg font-extrabold tabular-nums">{orders.length}</p>
                </button>
                <button
                  type="button"
                  onClick={() => navigateCustomer('favorites')}
                  className="p-3 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-start hover:border-[#1D6F8A]"
                >
                  <Heart className="w-4 h-4 text-[#9E424F] mb-1" />
                  <p className="text-xs text-[#6C808F]">{isRtl ? 'المفضلة' : 'Favorites'}</p>
                  <p className="text-lg font-extrabold tabular-nums">{favorites.length}</p>
                </button>
              </div>
            </div>
          )}

          {/* Shopping Preferences */}
          <div className="pt-4 border-t border-[#EDF3F7]">
            <h3 className="text-xs font-bold text-[#1E3140] mb-2.5">
              {isRtl ? 'الأقسام المفضلة للتسوق' : 'Preferred Shopping Categories'}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {categories.slice(0, 6).map((cat) => {
                const selected = customerProfile.preferredCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => togglePrefCat(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      selected
                        ? 'bg-[#E6F4EF] border-[#267E66] text-[#1E6652]'
                        : 'bg-white border-[#DCE7EE] text-[#536878]'
                    }`}
                  >
                    {isRtl ? cat.nameAr : cat.nameEn}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Gift Points Dashboard */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-gradient-to-l from-[#E6F4EF] via-white to-[#EDF5F9] rounded-2xl border border-[#CBE5DB] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-white border border-[#DCE7EE] flex items-center justify-center text-[#267E66]">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${tierMeta.bgClass} ${tierMeta.colorClass}`}>
                    {isRtl ? `المستوى: ${tierMeta.labelAr}` : `Tier: ${tierMeta.labelEn}`}
                  </span>
                  <h2 className="text-xl font-extrabold text-[#1E3140] mt-1">
                    {isRtl ? 'برنامج نقاط الهدايا والمكافآت' : 'Gift Points & Rewards'}
                  </h2>
                </div>
              </div>
              <div className="text-end">
                <p className="text-xs text-[#536878]">{isRtl ? 'رصيد النقاط الحالي' : 'Current Balance'}</p>
                <p className="text-3xl font-extrabold text-[#1D6F8A] tabular-nums">{loyaltySnapshot.balance}</p>
              </div>
            </div>

            {/* Rules summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-white/90 rounded-xl p-3 border border-[#DCE7EE]">
                <span className="text-[#6C808F] block">معدل الكسب</span>
                <span className="font-bold text-[#1E3140] tabular-nums">
                  {loyaltyConfig.pointsPerAmount} نقطة / {cur(loyaltyConfig.amountUnitLyd)}
                </span>
              </div>
              <div className="bg-white/90 rounded-xl p-3 border border-[#DCE7EE]">
                <span className="text-[#6C808F] block">قيمة الاستبدال</span>
                <span className="font-bold text-[#1E3140] tabular-nums">
                  {loyaltyConfig.redeemPointsUnit} نقطة = {cur(loyaltyConfig.redeemValueLyd)}
                </span>
              </div>
              <div className="bg-white/90 rounded-xl p-3 border border-[#DCE7EE]">
                <span className="text-[#6C808F] block">خصم الطلب المتكرر</span>
                <span className="font-bold text-[#267E66]">
                  {loyaltySnapshot.qualifiesForRepeatReward
                    ? `مؤهل لخصم ${loyaltyConfig.repeatOrderDiscountPercent}%`
                    : `بعد ${loyaltyConfig.repeatOrderMinCount} طلبات`}
                </span>
              </div>
            </div>

            {/* Progress bar to next reward */}
            <div>
              <div className="flex justify-between text-xs font-semibold text-[#354B5C] mb-1.5">
                <span>
                  {loyaltySnapshot.pointsToNextReward === 0
                    ? `يمكنك استبدال نقاطك الآن بقيمة تقديرية ${cur(loyaltySnapshot.maxRedeemableValueLyd)} عند إتمام الطلب!`
                    : `يتبقى ${loyaltySnapshot.pointsToNextReward} نقطة للوصول إلى حد الاستبدال (${loyaltyConfig.minRedeemPoints} نقطة)`}
                </span>
                <span className="tabular-nums">{loyaltySnapshot.progressToNextReward}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-white border border-[#DCE7EE] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#267E66] transition-all duration-300"
                  style={{width: `${loyaltySnapshot.progressToNextReward}%`}}
                />
              </div>
            </div>
            {loyaltyConfig.expiryEnabled && (loyaltyConfig.pointsExpiryDays || 0) > 0 && (
              <p className="text-xs text-[#536878] bg-white/80 rounded-xl px-3.5 py-2 border border-[#DCE7EE]">
                {isRtl
                  ? `صلاحية نقاط الهدايا: ${loyaltyConfig.pointsExpiryDays} يوماً من تاريخ الاكتساب.`
                  : `Gift Points expire ${loyaltyConfig.pointsExpiryDays} days after earning.`}
              </p>
            )}
          </div>

          {/* Available Gift Rewards */}
          {Array.isArray(loyaltyConfig.rewards) &&
            loyaltyConfig.rewards.some((r) => r.active) && (
              <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 space-y-3">
                <h3 className="text-base font-bold text-[#1E3140]">
                  {isRtl ? 'المكافآت المتاحة للاستبدال' : 'Available Rewards'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {loyaltyConfig.rewards
                    .filter((r) => r.active)
                    .map((reward) => {
                      const unlocked = loyaltySnapshot.balance >= reward.pointsCost;
                      return (
                        <div
                          key={reward.id}
                          className={`rounded-xl border p-3.5 space-y-1 ${
                            unlocked
                              ? 'bg-[#E6F4EF]/60 border-[#CBE5DB]'
                              : 'bg-[#F7FAFC] border-[#DCE7EE]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-bold text-[#1E3140]">
                              {isRtl ? reward.titleAr : reward.titleEn || reward.titleAr}
                            </p>
                            <span
                              className={`text-xs font-extrabold px-2 py-0.5 rounded-md tabular-nums shrink-0 ${
                                unlocked
                                  ? 'bg-[#267E66] text-white'
                                  : 'bg-[#E5F1F6] text-[#1D6F8A]'
                              }`}
                            >
                              {reward.pointsCost} {isRtl ? 'نقطة' : 'pts'}
                            </span>
                          </div>
                          {(reward.descriptionAr || reward.descriptionEn) && (
                            <p className="text-xs text-[#6C808F]">
                              {isRtl
                                ? reward.descriptionAr || reward.descriptionEn
                                : reward.descriptionEn || reward.descriptionAr}
                            </p>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

          {/* Server-verified Gift Points Ledger */}
          <div className="bg-white rounded-2xl border border-[#CBE5DB] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#1E3140]">
                  {isRtl ? 'رصيد وسجل نقاط الهدايا المعتمد' : 'Verified Gift Points Balance & Ledger'}
                </h3>
                <p className="text-xs text-[#6C808F] mt-0.5">
                  {isRtl
                    ? 'تُعتمد نقاط الهدايا فقط بعد تسليم الطلب وموافقة العميل.'
                    : 'Gift Points are awarded only after order delivery and customer approval.'}
                </p>
              </div>
              {serverGiftPoints && (
                <div className="text-end">
                  <span className="block text-[11px] text-[#6C808F]">
                    {isRtl ? 'الرصيد المعتمد' : 'Verified Balance'}
                  </span>
                  <span className="text-2xl font-extrabold text-[#267E66] tabular-nums">
                    {serverGiftPoints.balance}
                  </span>
                </div>
              )}
            </div>

            {giftPointsLoading ? (
              <p className="text-xs text-[#6C808F] py-2">
                {isRtl ? 'جاري تحميل سجل نقاط الهدايا...' : 'Loading Gift Points ledger...'}
              </p>
            ) : !serverGiftPoints ? (
              <p className="text-xs text-[#6C808F] bg-[#F7FAFC] rounded-xl p-3 border border-[#DCE7EE]">
                {isRtl
                  ? 'افتح محادثة الصيدلي مرة واحدة لتفعيل حسابك الدائم وربط طلباتك وسجل نقاط الهدايا.'
                  : 'Open the pharmacist chat once to activate your persistent account and link orders & Gift Points.'}
              </p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                  <div className="rounded-xl bg-[#E6F4EF]/70 border border-[#CBE5DB] p-2.5">
                    <span className="block text-[#536878]">{isRtl ? 'الرصيد' : 'Balance'}</span>
                    <span className="text-base font-extrabold text-[#1E6652] tabular-nums">
                      {serverGiftPoints.balance}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#EDF5F9] border border-[#DCE7EE] p-2.5">
                    <span className="block text-[#536878]">{isRtl ? 'معتمدة' : 'Approved'}</span>
                    <span className="text-base font-extrabold text-[#1D6F8A] tabular-nums">
                      {serverGiftPoints.totalAwarded}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FBEFF1]/70 border border-[#F0CED3] p-2.5">
                    <span className="block text-[#536878]">{isRtl ? 'مرفوضة' : 'Refused'}</span>
                    <span className="text-base font-extrabold text-[#9E424F] tabular-nums">
                      {serverGiftPoints.totalRefused}
                    </span>
                  </div>
                </div>

                {serverGiftPoints.records.length === 0 ? (
                  <p className="text-xs text-[#6C808F] py-2">
                    {isRtl ? 'لا توجد حركات نقاط هدايا معتمدة بعد.' : 'No verified Gift Points records yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#EDF3F7] text-sm">
                    {serverGiftPoints.records.map((rec) => {
                      const approved = rec.approvalStatus === 'approved';
                      return (
                        <div key={rec.entryId} className="py-2.5 flex items-start justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <p className="font-semibold text-[#1E3140] flex items-center gap-1.5">
                              {approved ? (
                                <CheckCircle2 className="w-4 h-4 text-[#267E66] shrink-0" />
                              ) : (
                                <XCircle className="w-4 h-4 text-[#9E424F] shrink-0" />
                              )}
                              <span className="truncate">{rec.sourceName}</span>
                            </p>
                            <p className="text-xs text-[#6C808F] tabular-nums">
                              {rec.orderId} · {formatDateTime(rec.decidedAt || rec.createdAt, locale)} ·{' '}
                              {approved
                                ? isRtl
                                  ? 'موافقة العميل'
                                  : 'Approved'
                                : isRtl
                                ? 'مرفوضة'
                                : 'Refused'}
                            </p>
                            {rec.notes && <p className="text-xs text-[#536878]">{rec.notes}</p>}
                          </div>
                          <span
                            className={`font-extrabold tabular-nums shrink-0 ${
                              approved ? 'text-[#267E66]' : 'text-[#9E424F] line-through'
                            }`}
                          >
                            +{rec.points}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Gift Points History (Local) */}
          <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5">
            <h3 className="text-base font-bold text-[#1E3140] mb-3">
              {isRtl ? 'سجل حركات نقاط الهدايا (محلي)' : 'Local Gift Points History'}
            </h3>
            {loyaltyTransactions.length === 0 ? (
              <p className="text-sm text-[#6C808F] py-3">
                {isRtl ? 'لا توجد حركات نقاط هدايا مسجلة بعد.' : 'No Gift Points transactions yet.'}
              </p>
            ) : (
              <div className="divide-y divide-[#EDF3F7] text-sm">
                {loyaltyTransactions.slice(0, 8).map((tx) => (
                  <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-[#1E3140]">{tx.descriptionAr}</p>
                      <p className="text-xs text-[#879AA8] tabular-nums">{tx.date}</p>
                    </div>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        tx.points >= 0 ? 'text-[#267E66]' : 'text-[#9E424F]'
                      }`}
                    >
                      {tx.points >= 0 ? `+${tx.points}` : tx.points}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recently Viewed */}
      {recentProducts.length > 0 && (
        <section>
          <h2 className="text-xl font-extrabold text-[#1E3140] mb-4">
            {isRtl ? 'منتجات شاهدتها مؤخراً' : 'Recently Viewed'}
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {recentProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
