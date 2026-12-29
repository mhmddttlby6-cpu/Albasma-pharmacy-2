import React, {useState} from 'react';
import {MessageCircle, ShieldAlert} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {buildWhatsAppLink, formatDateTime} from '../../utils/format';
import {getEffectiveWhatsAppNumber} from '../../utils/whatsapp';

export function RequestMedicinePage() {
  const {locale, requests, settings, submitMedicineRequest} = usePharmacy();
  const isRtl = locale === 'ar';

  const [productName, setProductName] = useState('');
  const [brand, setBrand] = useState('');
  const [strengthOrSize, setStrengthOrSize] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (productName.trim().length < 2) {
      next.productName = isRtl ? 'يرجى كتابة اسم المنتج أو الدواء.' : 'Please enter the product name.';
    }
    if (customerName.trim().length < 2) {
      next.customerName = isRtl ? 'يرجى إدخال اسمك.' : 'Please enter your name.';
    }
    if (phone.replace(/[^\d+]/g, '').length < 7) {
      next.phone = isRtl ? 'يرجى إدخال رقم هاتف صحيح.' : 'Please enter a valid phone number.';
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    submitMedicineRequest({
      productName: productName.trim(),
      brand: brand.trim(),
      strengthOrSize: strengthOrSize.trim(),
      customerName: customerName.trim(),
      phone: phone.trim(),
      notes: notes.trim(),
    });
    setProductName('');
    setBrand('');
    setStrengthOrSize('');
    setCustomerName('');
    setPhone('');
    setNotes('');
    setErrors({});
  };

  const whatsappUrl = buildWhatsAppLink(
    getEffectiveWhatsAppNumber(settings.whatsapp),
    isRtl
      ? `مرحباً، أبحث عن منتج غير متوفر في ${settings.nameAr}: ${productName || ''}`
      : `Hello, I am looking for an unavailable product at ${settings.nameEn}: ${productName || ''}`,
  );

  return (
    <div className="fade-enter max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1E3140]">
          {isRtl ? 'طلب توفير دواء أو منتج غير متوفر' : 'Request Unavailable Medicine or Product'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'أرسل اسم المنتج المطلوب ليتم مراجعة توفره. لا ترفع أو تدخل بيانات مرضية حساسة في هذه النسخة التجريبية.'
            : 'Submit the name of an unavailable product. Do not share sensitive patient or prescription data.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-7 space-y-4"
          noValidate
        >
          <div className="p-3.5 rounded-xl bg-[#FDF4E6] text-[#7D4B10] text-xs flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#A66316]" />
            <span>
              {isRtl
                ? 'نموذج تجريبي محفوظ محلياً في متصفحك. يُرجى استخدام أسماء تجارية عامة فقط دون إدخال تفاصيل وصفات طبية خاصة.'
                : 'Demo form stored in localStorage only. Do not submit confidential medical or prescription information.'}
            </span>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#354B5C] mb-1.5">
              {isRtl ? 'اسم المنتج أو المستحضر *' : 'Product Name *'}
            </label>
            <input
              type="text"
              value={productName}
              onChange={(e) => {
                setProductName(e.target.value);
                setErrors((p) => ({...p, productName: ''}));
              }}
              placeholder={isRtl ? 'مثال: واقي شمس طبي غير دهني' : 'e.g. Mineral Sunscreen SPF 50+'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
            />
            {errors.productName && <p className="text-xs text-[#9E424F] mt-1">{errors.productName}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#354B5C] mb-1.5">
                {isRtl ? 'الشركة المصنعة (اختياري)' : 'Brand (optional)'}
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#354B5C] mb-1.5">
                {isRtl ? 'الحجم أو العبوة (اختياري)' : 'Size / Pack (optional)'}
              </label>
              <input
                type="text"
                value={strengthOrSize}
                onChange={(e) => setStrengthOrSize(e.target.value)}
                placeholder={isRtl ? 'مثال: 100 مل أو 30 قطعة' : 'e.g. 100ml'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#354B5C] mb-1.5">
                {isRtl ? 'اسم العميل *' : 'Customer Name *'}
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setErrors((p) => ({...p, customerName: ''}));
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
              />
              {errors.customerName && <p className="text-xs text-[#9E424F] mt-1">{errors.customerName}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-[#354B5C] mb-1.5">
                {isRtl ? 'رقم الهاتف *' : 'Phone Number *'}
              </label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setErrors((p) => ({...p, phone: ''}));
                }}
                placeholder="091 000 0000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm text-end focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
              />
              {errors.phone && <p className="text-xs text-[#9E424F] mt-1">{errors.phone}</p>}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#354B5C] mb-1.5">
              {isRtl ? 'ملاحظات عامة' : 'Notes'}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              className="flex-1 py-3 px-5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {isRtl ? 'حفظ الطلب محلياً' : 'Submit Demo Request'}
            </button>
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-[#E6F4EF] hover:bg-[#D5ECE4] text-[#1E6652] text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{isRtl ? 'إرسال عبر واتساب' : 'Ask via WhatsApp'}</span>
              </a>
            )}
          </div>
        </form>

        {/* Recent local requests */}
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#1E3140] mb-4">
            {isRtl ? 'الطلبات المحفوظة مؤخراً' : 'Recent Demo Requests'}
          </h2>
          {requests.length === 0 ? (
            <p className="text-sm text-[#6C808F]">{isRtl ? 'لا توجد طلبات مسجلة بعد.' : 'No requests yet.'}</p>
          ) : (
            <div className="divide-y divide-[#EDF3F7]">
              {requests.map((req) => (
                <div key={req.id} className="py-3.5 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#1E3140]">{req.productName}</p>
                    <span className="text-[11px] font-medium text-[#1D6F8A] bg-[#E5F1F6] px-2 py-0.5 rounded shrink-0">
                      {req.status === 'fulfilled'
                        ? isRtl
                          ? 'تم التوفير'
                          : 'Fulfilled'
                        : req.status === 'reviewed'
                        ? isRtl
                          ? 'تمت المراجعة'
                          : 'Reviewed'
                        : isRtl
                        ? 'جديد'
                        : 'New'}
                    </span>
                  </div>
                  <p className="text-xs text-[#6C808F]">
                    {[req.brand, req.strengthOrSize, req.customerName].filter(Boolean).join(' · ')}
                  </p>
                  <p className="text-[11px] text-[#879AA8]">{formatDateTime(req.createdAt, locale)}</p>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
