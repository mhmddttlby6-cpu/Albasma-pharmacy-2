import React from 'react';
import {MessageCircle} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {buildOfficialWhatsAppUrl, getEffectiveWhatsAppNumber} from '../utils/whatsapp';

export function FloatingWhatsAppButton() {
  const {locale, settings, remoteSync, notify, navigateCustomer, cartOpen} = usePharmacy();
  const isRtl = locale === 'ar';

  // Hide while the cart drawer is open so it never overlaps cart footer actions.
  if (cartOpen) return null;

  const effectiveNumber = getEffectiveWhatsAppNumber(settings.whatsapp);
  const pharmacyName = isRtl ? settings.nameAr : settings.nameEn;
  const greeting = isRtl
    ? `مرحباً، أود التواصل مع ${pharmacyName} للاستفسار عن المنتجات أو الطلب.`
    : `Hello, I would like to contact ${pharmacyName} regarding products or an order.`;
  const waUrl = buildOfficialWhatsAppUrl(effectiveNumber, greeting);

  const label = isRtl ? 'تواصل عبر واتساب' : 'WhatsApp Us';

  if (!waUrl) {
    return (
      <button
        type="button"
        onClick={() => {
          notify(
            remoteSync.error
              ? isRtl
                ? 'تعذّر تحميل رقم واتساب الصيدلية مؤقتاً. يرجى المحاولة مجدداً أو تحديث الصفحة.'
                : 'Could not load the pharmacy WhatsApp number temporarily. Please refresh and try again.'
              : isRtl
              ? 'رقم واتساب الصيدلية غير مضاف بعد. يمكنك إضافته من إعدادات لوحة الإدارة.'
              : 'Pharmacy WhatsApp number is not configured yet. Add it in Admin Settings.',
            remoteSync.error ? 'warning' : 'info',
          );
          navigateCustomer('info');
        }}
        className="btn-press fixed bottom-20 end-4 md:bottom-6 md:end-6 z-30 h-12 min-w-12 px-3.5 rounded-full bg-[#1E7A46] hover:bg-[#176238] text-white shadow-lg flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E7A46]"
        aria-label={label}
        title={label}
      >
        <MessageCircle className="w-5 h-5 shrink-0" strokeWidth={2} />
        <span className="hidden md:inline text-sm font-bold whitespace-nowrap">{label}</span>
      </button>
    );
  }

  return (
    <a
      href={waUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className="btn-press fixed bottom-20 end-4 md:bottom-6 md:end-6 z-30 h-12 min-w-12 px-3.5 rounded-full bg-[#1E7A46] hover:bg-[#176238] text-white shadow-lg flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E7A46]"
    >
      <MessageCircle className="w-5 h-5 shrink-0" strokeWidth={2} />
      <span className="hidden md:inline text-sm font-bold whitespace-nowrap">{label}</span>
    </a>
  );
}
