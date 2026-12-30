import React from 'react';
import {MessageCircle, PhoneCall} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {buildOfficialWhatsAppUrl, getEffectiveWhatsAppNumber} from '../utils/whatsapp';

export function PharmacistContactBar() {
  const {locale, settings, storefrontConfig, navigateCustomer, notify} = usePharmacy();
  const isRtl = locale === 'ar';

  const waNumber = getEffectiveWhatsAppNumber(settings.whatsapp);
  const defaultWaMsg = isRtl
    ? `مرحباً ${settings.nameAr}، أود التواصل مع الصيدلية بخصوص استفسار أو طلب.`
    : `Hello ${settings.nameEn}, I would like to contact the pharmacy.`;
  const waUrl = buildOfficialWhatsAppUrl(waNumber, defaultWaMsg);

  const contactLabel = isRtl
    ? storefrontConfig.contactPharmacyLabelAr || 'تواصل مع الصيدلية'
    : storefrontConfig.contactPharmacyLabelEn || 'Contact Pharmacy';
  const chatLabel = isRtl
    ? storefrontConfig.chatPharmacistLabelAr || 'محادثة الصيدلي'
    : storefrontConfig.chatPharmacistLabelEn || 'Chat with Pharmacist';

  const handleContactPharmacy = () => {
    if (waUrl) {
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    notify(
      isRtl
        ? 'رقم واتساب الصيدلية غير مهيأ بعد في الإعدادات المركزية. يمكنك استخدام صفحة التواصل معنا.'
        : 'Pharmacy WhatsApp number is not configured yet. Opening contact page.',
      'info',
    );
    navigateCustomer('info');
  };

  return (
    <section
      className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-2.5 pb-1"
      aria-label={isRtl ? 'التواصل السريع مع الصيدلية' : 'Quick pharmacy contact'}
    >
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={handleContactPharmacy}
          className="btn-press flex items-center justify-center gap-2 px-3 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-xs sm:text-sm font-bold shadow-xs"
          style={{minHeight: `${Math.max(40, storefrontConfig.buttonHeightPx || 42)}px`}}
        >
          <PhoneCall className="w-4 h-4 shrink-0" />
          <span className="truncate">{contactLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => navigateCustomer('chat')}
          className="btn-press flex items-center justify-center gap-2 px-3 rounded-xl bg-white hover:bg-[#EFF5F9] text-[var(--theme-primary)] border border-[#CBD9E2] text-xs sm:text-sm font-bold"
          style={{minHeight: `${Math.max(40, storefrontConfig.buttonHeightPx || 42)}px`}}
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span className="truncate">{chatLabel}</span>
        </button>
      </div>
    </section>
  );
}
