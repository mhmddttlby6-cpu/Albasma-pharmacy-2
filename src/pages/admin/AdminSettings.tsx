import React, {useState} from 'react';
import {BellRing, ExternalLink, FileSpreadsheet, RotateCcw, Save, Send, Trash2, Upload} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {FUTURE_GOOGLE_SHEETS_CONFIG} from '../../services/dataRepository';
import {CustomerNotification, PharmacySettings} from '../../types/pharmacy';
import {buildOfficialWhatsAppUrl, validateWhatsAppNumber} from '../../utils/whatsapp';
import {ConfirmModal, LogoMark} from '../../components/Shared';

export function AdminSettings() {
  const {
    locale,
    settings,
    remoteSync,
    adminAuth,
    uploadMediaAsset,
    updateSettings,
    resetLocalDefaults,
    pushCustomerNotification,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';

  const [form, setForm] = useState<PharmacySettings>({...settings});
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const [ntfTitle, setNtfTitle] = useState('');
  const [ntfMessage, setNtfMessage] = useState('');
  const [ntfTone, setNtfTone] = useState<CustomerNotification['tone']>('offer');

  React.useEffect(() => {
    setForm({...settings});
  }, [settings]);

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
        setForm((prev) => ({...prev, logoUrl: uploaded.imageUrl}));
      }
      return;
    }

    if (file.size > 400 * 1024) {
      notify(
        isRtl
          ? 'حجم الشعار كبير للتخزين المحلي. يرجى اختيار صورة أصغر من 400 كيلوبايت.'
          : 'Logo file is too large for localStorage (max 400KB).',
        'warning',
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      notify(
        isRtl
          ? 'تعذّرت قراءة ملف الشعار. تأكد من أن الملف صورة صالحة وحاول مجدداً.'
          : 'Failed to read logo file. Please choose a valid image.',
        'warning',
      );
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({...prev, logoUrl: reader.result as string}));
        notify(isRtl ? 'تم تحميل الشعار — اضغط حفظ الإعدادات لتطبيقه.' : 'Logo loaded — click Save.', 'info');
      }
    };
    reader.readAsDataURL(file);
  };

  const whatsappCheck = validateWhatsAppNumber(form.whatsapp);
  const whatsappPreviewUrl =
    whatsappCheck.valid && !whatsappCheck.isEmpty
      ? buildOfficialWhatsAppUrl(
          whatsappCheck.normalized,
          isRtl
            ? `مرحباً، أود التواصل مع ${form.nameAr || 'صيدلية البسمة المركزية'}`
            : `Hello, I would like to contact ${form.nameEn || 'Central Al-Basma Pharmacy'}`,
        )
      : '';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const waValidation = validateWhatsAppNumber(form.whatsapp);
    if (!waValidation.valid) {
      notify(
        (isRtl ? waValidation.errorAr : waValidation.errorEn) || 'رقم واتساب غير صالح.',
        'warning',
      );
      return;
    }
    const normalizedWhatsapp = waValidation.isEmpty ? '' : waValidation.normalized;
    setSaving(true);
    const ok = await updateSettings({
      ...form,
      whatsapp: normalizedWhatsapp,
      deliveryFee: Math.max(0, Number(form.deliveryFee) || 0),
      freeDeliveryThreshold: Math.max(0, Number(form.freeDeliveryThreshold) || 0),
      minOrderDiscountThreshold: Math.max(0, Number(form.minOrderDiscountThreshold) || 0),
      minOrderDiscountPercent: Math.max(0, Math.min(100, Number(form.minOrderDiscountPercent) || 0)),
    });
    if (ok) {
      setForm((prev) => ({...prev, whatsapp: normalizedWhatsapp}));
    }
    setSaving(false);
  };

  const handleBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ntfTitle.trim() || !ntfMessage.trim()) {
      notify(isRtl ? 'أدخل عنوان ونص الإشعار.' : 'Enter notification title and message.', 'warning');
      return;
    }
    pushCustomerNotification({
      titleAr: ntfTitle.trim(),
      messageAr: ntfMessage.trim(),
      tone: ntfTone,
    });
    setNtfTitle('');
    setNtfMessage('');
    notify(isRtl ? 'تم إرسال الإشعار المحلي إلى جرس التنبيهات في المتجر.' : 'Local notification pushed.', 'success');
  };

  return (
    <div className="fade-enter space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1E3140]">
          {isRtl ? 'إعدادات الصيدلية والشعار' : 'Settings, Logo & Notifications'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {adminAuth.status === 'authenticated'
            ? isRtl
              ? 'الإعدادات الأساسية ورقم واتساب الصيدلية تُحفظ مركزياً في Google Sheets عبر Cloudflare Worker. حقلا (phone, address) يبقيان للإدارة فقط ولا يُعرضان في API العام.'
              : 'Core settings and the Pharmacy WhatsApp Number sync centrally to Google Sheets. phone and address remain admin-only.'
            : isRtl
            ? 'جميع التغييرات تُطبق مباشرة على متجر العملاء وتُحفظ محلياً في المتصفح.'
            : 'All changes immediately update the customer storefront and persist locally.'}
        </p>
      </div>

      {/* Main settings form */}
      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-7 space-y-6">
        {/* Logo upload area */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-[#EDF3F7]">
          <LogoMark className="w-16 h-16 shrink-0" logoUrl={form.logoUrl} />
          <div className="flex-1 space-y-1">
            <h2 className="text-sm font-bold text-[#1E3140]">
              {isRtl ? 'شعار صيدلية البسمة المركزية' : 'Pharmacy Logo'}
            </h2>
            <p className="text-xs text-[#6C808F]">
              {adminAuth.status === 'authenticated'
                ? isRtl
                  ? 'ارفع شعار الصيدلية (PNG / JPG / WebP — يُحفظ في Google Drive مع حظر SVG). إذا تُرك فارغاً يظهر الشعار الافتراضي.'
                  : 'Upload your pharmacy logo (PNG / JPG / WebP to Google Drive; SVG blocked). Defaults to the emblem.'
                : isRtl
                ? 'ارفع شعار الصيدلية (PNG / WebP / JPG أقل من 400KB). إذا تُرك فارغاً يظهر الشعار الافتراضي الأنيق.'
                : 'Upload your pharmacy logo (max 400KB). Defaults to the crisp medical cross emblem.'}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <label className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EDF5F9] hover:bg-[#DFEEF5] text-xs font-semibold text-[#1D6F8A] btn-press ${uploadingLogo ? 'opacity-60 pointer-events-none' : 'cursor-pointer'}`}>
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingLogo
                    ? isRtl
                      ? 'جاري الرفع إلى Drive...'
                      : 'Uploading...'
                    : isRtl
                    ? 'رفع شعار الصيدلية'
                    : 'Upload Logo'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingLogo}
                  onChange={(e) => void handleLogoUpload(e)}
                  className="hidden"
                />
              </label>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({...prev, logoUrl: ''}))}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isRtl ? 'العودة للشعار الافتراضي' : 'Reset Default'}</span>
                </button>
              )}
            </div>
            <div className="pt-2">
              <input
                type="url"
                dir="ltr"
                value={form.logoUrl && !form.logoUrl.startsWith('data:') ? form.logoUrl : ''}
                onChange={(e) => setForm((prev) => ({...prev, logoUrl: e.target.value}))}
                placeholder="https://example.com/logo.png (للمزامنة مع Google Sheets)"
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">اسم الصيدلية (عربي)</label>
            <input
              type="text"
              value={form.nameAr}
              onChange={(e) => setForm({...form, nameAr: e.target.value})}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">Pharmacy Name (English)</label>
            <input
              type="text"
              dir="ltr"
              value={form.nameEn}
              onChange={(e) => setForm({...form, nameEn: e.target.value})}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">رقم هاتف الصيدلية (اختياري)</label>
            <input
              type="text"
              dir="ltr"
              value={form.phone}
              onChange={(e) => setForm({...form, phone: e.target.value})}
              placeholder="مثال: +218 9X XXX XXXX"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
            />
            <p className="text-[11px] text-[#6C808F] mt-1">
              إذا تُرك فارغاً، لن يُعرض رقم هاتف وهمي للعملاء.
            </p>
          </div>
          <div>
            <label
              htmlFor="pharmacy-whatsapp-number"
              className="block text-xs font-semibold text-[#354B5C] mb-1.5"
            >
              {isRtl
                ? 'رقم واتساب الصيدلية (Pharmacy WhatsApp Number)'
                : 'Pharmacy WhatsApp Number'}
            </label>
            <input
              id="pharmacy-whatsapp-number"
              type="text"
              dir="ltr"
              value={form.whatsapp}
              onChange={(e) => setForm({...form, whatsapp: e.target.value})}
              placeholder="مثال: +218 9X XXX XXXX"
              className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7FAFC] text-sm tabular-nums ${
                !whatsappCheck.valid ? 'border-[#C66B77]' : 'border-[#DCE7EE]'
              }`}
            />
            {remoteSync.error && (
              <p className="text-[11px] text-[#9E424F] mt-1 font-medium">
                {isRtl
                  ? `تعذّر تحميل الإعدادات المركزية مؤقتاً: ${remoteSync.error}`
                  : `Temporary error loading central settings: ${remoteSync.error}`}
              </p>
            )}
            {!whatsappCheck.valid ? (
              <p className="text-[11px] text-[#9E424F] mt-1 font-medium">
                {isRtl ? whatsappCheck.errorAr : whatsappCheck.errorEn}
              </p>
            ) : !whatsappCheck.isEmpty ? (
              <div className="mt-1.5 p-2.5 rounded-lg bg-[#EDF7F1] border border-[#CFE8D8] space-y-1">
                <p className="text-[11px] text-[#145A32] font-semibold tabular-nums">
                  {isRtl
                    ? `الرقم الدولي الموحّد قبل الحفظ: ${whatsappCheck.normalized}`
                    : `Normalized international number: ${whatsappCheck.normalized}`}
                </p>
                {whatsappPreviewUrl && (
                  <a
                    href={whatsappPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E7A46] hover:underline break-all"
                  >
                    <span dir="ltr">https://wa.me/{whatsappCheck.normalized}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-[#6C808F] mt-1">
                {isRtl
                  ? 'أدخل الرقم متضمناً رمز الدولة الدولي. بعد الحفظ يُخزن مركزياً في Google Sheets ويُستخدم فوراً في جميع أزرار واتساب بالموقع دون إعادة بناء.'
                  : 'Enter the number with its international country code. Once saved, it syncs centrally to Google Sheets and updates all WhatsApp buttons immediately.'}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">العنوان</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({...form, address: e.target.value})}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">المدينة</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm({...form, city: e.target.value})}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">ساعات العمل</label>
          <input
            type="text"
            value={form.openingHours}
            onChange={(e) => setForm({...form, openingHours: e.target.value})}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
          />
        </div>

        {/* Smart Cart Thresholds & Messages */}
        <div className="pt-4 border-t border-[#EDF3F7] space-y-4">
          <h3 className="text-sm font-bold text-[#1E3140]">
            {isRtl ? 'قواعد السلة الذكية، التوصيل المجاني، والرسائل التحفيزية' : 'Smart Cart Thresholds & Messages'}
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#354B5C] mb-1">رسوم التوصيل</label>
              <input
                type="number"
                min="0"
                value={form.deliveryFee}
                onChange={(e) => setForm({...form, deliveryFee: Number(e.target.value)})}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#354B5C] mb-1">حد التوصيل المجاني</label>
              <input
                type="number"
                min="0"
                value={form.freeDeliveryThreshold}
                onChange={(e) => setForm({...form, freeDeliveryThreshold: Number(e.target.value)})}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#354B5C] mb-1">حد خصم الطلب</label>
              <input
                type="number"
                min="0"
                value={form.minOrderDiscountThreshold}
                onChange={(e) => setForm({...form, minOrderDiscountThreshold: Number(e.target.value)})}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#354B5C] mb-1">نسبة الخصم %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={form.minOrderDiscountPercent}
                onChange={(e) => setForm({...form, minOrderDiscountPercent: Number(e.target.value)})}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#354B5C] mb-1">العملة</label>
              <input
                type="text"
                value={form.currencyAr}
                onChange={(e) => setForm({...form, currencyAr: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#536878] mb-1">
                رسالة قبل التوصيل المجاني (استخدم {'{amount}'})
              </label>
              <input
                type="text"
                value={form.freeDeliveryBeforeMsgAr}
                onChange={(e) => setForm({...form, freeDeliveryBeforeMsgAr: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#536878] mb-1">
                رسالة تهنئة التوصيل المجاني
              </label>
              <input
                type="text"
                value={form.freeDeliveryUnlockedMsgAr}
                onChange={(e) => setForm({...form, freeDeliveryUnlockedMsgAr: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#536878] mb-1">
                رسالة قبل خصم الحد الأدنى ({'{amount}'}, {'{percent}'})
              </label>
              <input
                type="text"
                value={form.minOrderBeforeMsgAr}
                onChange={(e) => setForm({...form, minOrderBeforeMsgAr: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#536878] mb-1">
                رسالة تفعيل خصم الحد الأدنى ({'{percent}'})
              </label>
              <input
                type="text"
                value={form.minOrderUnlockedMsgAr}
                onChange={(e) => setForm({...form, minOrderUnlockedMsgAr: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#536878] mb-1">ملاحظة التوصيل للعملاء</label>
            <input
              type="text"
              value={form.deliveryNoteAr}
              onChange={(e) => setForm({...form, deliveryNoteAr: e.target.value})}
              className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] disabled:opacity-60 text-white text-sm font-semibold btn-press"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? isRtl
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isRtl
                ? 'حفظ الإعدادات'
                : 'Save Settings'}
            </span>
          </button>
        </div>
      </form>

      {/* Local Customer Notification Broadcast */}
      <form onSubmit={handleBroadcast} className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EDF5F9] text-[#1D6F8A] flex items-center justify-center shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#1E3140]">
              {isRtl ? 'إرسال إشعار محلي للعملاء' : 'Push Local Customer Notification'}
            </h2>
            <p className="text-xs text-[#6C808F]">
              {isRtl
                ? 'يظهر في جرس الإشعارات داخل المتجر، ويصل كإشعار متصفح فقط لمن فعّل الإذن صراحةً.'
                : 'Appears in the storefront bell menu; browser push only works when explicitly opted in.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={ntfTitle}
            onChange={(e) => setNtfTitle(e.target.value)}
            placeholder="عنوان الإشعار (مثال: عرض نهاية الأسبوع)"
            className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
          />
          <select
            value={ntfTone}
            onChange={(e) => setNtfTone(e.target.value as CustomerNotification['tone'])}
            className="px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
          >
            <option value="offer">عرض وتخفيض</option>
            <option value="loyalty">نقاط الهدايا</option>
            <option value="info">معلومة عامة</option>
            <option value="order">تحديث طلب</option>
          </select>
        </div>
        <textarea
          rows={2}
          value={ntfMessage}
          onChange={(e) => setNtfMessage(e.target.value)}
          placeholder="نص الإشعار الذي سيظهر للعملاء..."
          className="w-full px-3.5 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-sm font-semibold btn-press"
          >
            <Send className="w-4 h-4" />
            <span>{isRtl ? 'إرسال الإشعار المحلي' : 'Send Notification'}</span>
          </button>
        </div>
      </form>

      {/* Live Google Sheets Connection Status */}
      <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E6F4EF] text-[#267E66] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#1E3140]">
              {isRtl ? 'حالة الربط مع Google Sheets' : 'Google Sheets Connection Status'}
            </h2>
            <p className="text-xs text-[#6C808F]">
              {isRtl ? 'حالة الاتصال:' : 'Connection status:'}{' '}
              <strong className={remoteSync.mode === 'remote' ? 'text-[#267E66]' : 'text-[#A66316]'}>
                {remoteSync.mode === 'remote'
                  ? isRtl
                    ? 'متصل عبر Cloudflare Worker'
                    : 'Connected via Cloudflare Worker'
                  : isRtl
                  ? 'وضع محلي (localStorage فقط)'
                  : 'Local mode (localStorage only)'}
              </strong>
            </p>
          </div>
        </div>

        <div className="bg-[#F7FAFC] rounded-xl border border-[#EDF3F7] p-4 text-xs text-[#536878] space-y-1.5">
          <p>
            {isRtl ? 'المصنف المستهدف:' : 'Target Workbook:'}{' '}
            <span className="font-mono font-semibold text-[#1E3140]">
              {FUTURE_GOOGLE_SHEETS_CONFIG.workbookName}
            </span>
          </p>
          <p>
            {isRtl ? 'الأوراق النشطة:' : 'Synced Sheets:'}{' '}
            <span className="font-mono font-semibold text-[#1E3140]">
              Products (12 cols), Categories (5 cols), Offers ({remoteSync.offersSheetExists ? 'active' : 'created on first write'}), Media ({remoteSync.mediaSheetExists ? 'active' : 'created on first upload'}), Settings (includes galleryItems, topNavItems, brands)
            </span>
          </p>
          <p className="leading-relaxed">
            {isRtl
              ? 'تبقى حقول (phone, whatsapp, address) مستبعدة من نقطة القراءة العامة (/api/settings) وتُدار فقط عبر جلسة المشرف المحمية.'
              : 'phone, whatsapp, and address remain excluded from public /api/settings and are accessible only via authenticated admin routes.'}
          </p>
        </div>
      </div>

      {/* Reset local data */}
      <div className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#1E3140]">
            {isRtl ? 'إعادة ضبط البيانات المحلية' : 'Reset Local Data'}
          </h2>
          <p className="text-xs text-[#6C808F] mt-1">
            {isRtl
              ? 'يمسح هذا الإجراء البيانات المخزنة محلياً في هذا المتصفح ويعيد الإعدادات إلى حالتها الافتراضية دون التأثير على Google Sheets.'
              : 'Clears locally cached browser data and resets defaults without affecting Google Sheets.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FBEFF1] hover:bg-[#F4DDE1] text-[#9E424F] text-sm font-semibold whitespace-nowrap btn-press"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{isRtl ? 'إعادة الضبط' : 'Reset Local Data'}</span>
        </button>
      </div>

      <ConfirmModal
        open={confirmReset}
        title="إعادة ضبط البيانات المحلية؟"
        message="سيتم مسح البيانات المحلية المحفوظة في هذا المتصفح وإعادة الإعدادات إلى حالتها الافتراضية الفارغة."
        confirmLabel="نعم، إعادة الضبط"
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetLocalDefaults();
          setConfirmReset(false);
        }}
      />
    </div>
  );
}
