import React from 'react';
import {MessageCircle, PhoneCall} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';

export function PharmacistContactBar() {
  const {locale, storefrontConfig, navigateCustomer} = usePharmacy();
  const isRtl = locale === 'ar';

  const contactLabel = isRtl
    ? storefrontConfig.contactPharmacyLabelAr || 'تواصل مع الصيدلية'
    : storefrontConfig.contactPharmacyLabelEn || 'Contact Pharmacy';
  const chatLabel = isRtl
    ? storefrontConfig.chatPharmacistLabelAr || 'محادثة الصيدلي'
    : storefrontConfig.chatPharmacistLabelEn || 'Chat with Pharmacist';

  const handleOpenChat = () => {
    navigateCustomer('chat');
  };

  return (
    <section
      className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-2.5 pb-1"
      aria-label={isRtl ? 'التواصل السريع مع الصيدلية' : 'Quick pharmacy contact'}
    >
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={handleOpenChat}
          className="btn-press flex items-center justify-center gap-2 px-3 rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-xs sm:text-sm font-bold shadow-xs"
          style={{minHeight: `${Math.max(40, storefrontConfig.buttonHeightPx || 42)}px`}}
        >
          <PhoneCall className="w-4 h-4 shrink-0" />
          <span className="truncate">{contactLabel}</span>
        </button>

        <button
          type="button"
          onClick={handleOpenChat}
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
