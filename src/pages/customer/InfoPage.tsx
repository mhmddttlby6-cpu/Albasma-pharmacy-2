import React, {useState} from 'react';
import {ChevronDown, ChevronUp, Clock, MapPin, MessageCircle, Phone, ShieldCheck} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {FAQ_ITEMS} from '../../data/seedData';
import {buildWhatsAppLink} from '../../utils/format';
import {getEffectiveWhatsAppNumber} from '../../utils/whatsapp';

export function InfoPage() {
  const {locale, settings, navigateCustomer} = usePharmacy();
  const [openFaq, setOpenFaq] = useState<string>(FAQ_ITEMS[0].id);
  const isRtl = locale === 'ar';

  const whatsappUrl = buildWhatsAppLink(
    getEffectiveWhatsAppNumber(settings.whatsapp),
    isRtl
      ? `مرحباً، أرغب في التواصل مع ${settings.nameAr}`
      : `Hello, I would like to contact ${settings.nameEn}`,
  );

  return (
    <div className="fade-enter max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1E3140]">
          {isRtl ? 'التواصل والموقع والأسئلة الشائعة' : 'Contact, Location & FAQ'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'جميع بيانات التواصل والعنوان وساعات العمل قابلة للتعديل من إعدادات لوحة الإدارة.'
            : 'All contact details, address, and opening hours are configurable from Admin Settings.'}
        </p>
      </div>

      {/* Contact + Location */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-6 space-y-5">
          <h2 className="text-lg font-bold text-[#1E3140]">
            {isRtl ? settings.nameAr : settings.nameEn}
          </h2>

          <div className="space-y-4 text-sm text-[#536878]">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#E5F1F6] text-[#1D6F8A] flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4" />
              </div>
              <div>
                <span className="block text-xs text-[#6C808F]">{isRtl ? 'الهاتف' : 'Phone'}</span>
                {settings.phone.trim() ? (
                  <span dir="ltr" className="font-semibold text-[#1E3140] tabular-nums">
                    {settings.phone}
                  </span>
                ) : (
                  <span className="text-xs text-[#6C808F]">
                    {isRtl ? 'لم يُضبط رقم الهاتف بعد (يمكن إضافته من إعدادات الإدارة)' : 'Not configured yet (set in Admin Settings)'}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#E6F4EF] text-[#267E66] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <span className="block text-xs text-[#6C808F]">{isRtl ? 'ساعات العمل' : 'Opening Hours'}</span>
                <span className="font-semibold text-[#1E3140]">{settings.openingHours}</span>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#EDF5F9] text-[#1D6F8A] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <span className="block text-xs text-[#6C808F]">{isRtl ? 'العنوان' : 'Address'}</span>
                <span className="font-semibold text-[#1E3140]">
                  {settings.address}، {settings.city}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-sm font-semibold transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{isRtl ? 'مراسلة عبر واتساب' : 'Message on WhatsApp'}</span>
              </a>
            ) : (
              <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-[#6C808F] text-xs font-medium">
                <MessageCircle className="w-4 h-4" />
                <span>{isRtl ? 'أضف رقم واتساب من إعدادات الإدارة لتفعيل المراسلة المباشرة' : 'Add WhatsApp number in Admin Settings'}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => navigateCustomer('request')}
              className="px-4 py-2.5 rounded-xl bg-[#EDF5F9] hover:bg-[#DFEEF5] text-[#1D6F8A] text-sm font-semibold transition-colors"
            >
              {isRtl ? 'طلب توفير منتج' : 'Request Product'}
            </button>
          </div>
        </div>

        {/* Clean visual address card (no paid Maps API required) */}
        <div className="bg-gradient-to-br from-[#EDF5F9] via-[#F7FAFC] to-[#EAF6F2] rounded-2xl border border-[#DCE7EE] p-6 flex flex-col justify-between min-h-[260px]">
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#1D6F8A]">
              {isRtl ? 'موقع الفرع الرئيسي' : 'Main Branch Location'}
            </span>
            <h3 className="text-xl font-bold text-[#1E3140]">{settings.city}</h3>
            <p className="text-sm text-[#536878]">{settings.address}</p>
          </div>

          {/* Minimalist stylized street grid illustration (zero external paid APIs) */}
          <div className="relative h-32 mt-5 rounded-xl bg-white/80 border border-[#DCE7EE] overflow-hidden flex items-center justify-center">
            <svg viewBox="0 0 320 120" className="w-full h-full opacity-80" aria-hidden="true">
              <path d="M0 30 H320 M0 70 H320 M0 100 H320" stroke="#DCE7EE" strokeWidth="4" />
              <path d="M60 0 V120 M160 0 V120 M250 0 V120" stroke="#DCE7EE" strokeWidth="5" />
              <path d="M20 110 Q110 75 160 60 T300 20" stroke="#B7D7E5" strokeWidth="7" fill="none" />
              <circle cx="160" cy="60" r="18" fill="#E6F4EF" />
              <circle cx="160" cy="60" r="7" fill="#1D6F8A" />
            </svg>
            <div className="absolute bottom-2.5 bg-white/95 border border-[#DCE7EE] px-3 py-1 rounded-lg text-xs font-medium text-[#1E3140]">
              {settings.nameAr}
            </div>
          </div>
        </div>
      </div>

      {/* FAQ Accordion */}
      <section>
        <h2 className="text-xl font-bold text-[#1E3140] mb-4">
          {isRtl ? 'الأسئلة الشائعة' : 'Frequently Asked Questions'}
        </h2>
        <div className="bg-white rounded-2xl border border-[#DCE7EE] divide-y divide-[#EDF3F7]">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openFaq === item.id;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? '' : item.id)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-start hover:bg-[#F7FAFC] transition-colors"
                >
                  <span className="text-sm sm:text-[15px] font-semibold text-[#1E3140]">
                    {isRtl ? item.questionAr : item.questionEn}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#1D6F8A] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#6C808F] shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-[#536878] leading-relaxed">
                    {isRtl ? item.answerAr : item.answerEn}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Safety disclaimer */}
      <div className="bg-[#EAF6F2] rounded-2xl border border-[#CBE5DB] p-5 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#267E66] shrink-0 mt-0.5" />
        <p className="text-sm text-[#1E5344] leading-relaxed">
          {isRtl
            ? 'تنبيه سلامة: هذه المنصة مخصصة للتعريف بمنتجات الصيدلية وتسهيل الطلبات التجريبية فقط، ولا تقدم تشخيصاً طبياً أو توصيات علاجية أو تحديداً للجرعات. يُرجى استشارة الطبيب أو الصيدلي المختص دائماً.'
            : 'Safety Notice: This platform is for product browsing and demo order management only. It does not provide medical diagnosis, treatment recommendations, or dosing advice.'}
        </p>
      </div>
    </div>
  );
}
