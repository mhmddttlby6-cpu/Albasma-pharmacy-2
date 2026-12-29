import React, {useEffect, useRef, useState} from 'react';
import {
  Bell,
  Clock,
  Heart,
  Home,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import {usePharmacy} from '../context/PharmacyContext';
import {buildWhatsAppLink, formatDateTime} from '../utils/format';
import {getEffectiveWhatsAppNumber} from '../utils/whatsapp';
import {CartDrawer} from './CartDrawer';
import {FloatingWhatsAppButton} from './FloatingWhatsAppButton';
import {FlyingCartOverlay, LogoMark} from './Shared';

export function CustomerLayout({children}: {children: React.ReactNode}) {
  const {
    locale,
    setLocale,
    customerRoute,
    navigateCustomer,
    navigateAdmin,
    cartCount,
    cartBounceKey,
    setCartOpen,
    favorites,
    settings,
    notifications,
    unreadNotificationsCount,
    markNotificationsRead,
    requestBrowserNotificationPermission,
    flyingItem,
    registerCartTarget,
  } = usePharmacy();

  const [bannerOpen, setBannerOpen] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const [bouncing, setBouncing] = useState(false);
  const cartBtnRef = useRef<HTMLButtonElement | null>(null);
  const isRtl = locale === 'ar';

  useEffect(() => {
    registerCartTarget(cartBtnRef.current);
  }, [registerCartTarget]);

  useEffect(() => {
    if (cartBounceKey === 0) return;
    setBouncing(true);
    const t = window.setTimeout(() => setBouncing(false), 500);
    return () => window.clearTimeout(t);
  }, [cartBounceKey]);

  const whatsappUrl = buildWhatsAppLink(
    getEffectiveWhatsAppNumber(settings.whatsapp),
    isRtl
      ? `مرحباً، أود الاستفسار من ${settings.nameAr}`
      : `Hello, I have an inquiry for ${settings.nameEn}`,
  );

  const navItems = [
    {route: 'home' as const, labelAr: 'الرئيسية', labelEn: 'Home'},
    {route: 'shop' as const, labelAr: 'الأقسام', labelEn: 'Catalog'},
    {route: 'brands' as const, labelAr: 'العلامات', labelEn: 'Brands'},
    {route: 'account' as const, labelAr: 'حسابي', labelEn: 'Account'},
    {route: 'info' as const, labelAr: 'تواصل معنا', labelEn: 'Contact'},
  ];

  return (
    <div className="theme-transition min-h-screen flex flex-col bg-[var(--theme-canvas-tint)] text-[#1E3140]">
      {/* Slim dismissible prototype notice + notifications access */}
      {bannerOpen && (
        <div className="theme-transition bg-[var(--theme-soft)] border-b border-[var(--theme-border-tint)] text-[#405868] text-xs">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-8 flex items-center justify-between gap-3">
            <span className="truncate">
              {isRtl
                ? 'نسخة تجريبية محلية (localStorage) — بيانات الطلبات والولاء محفوظة في متصفحك فقط.'
                : 'Local demo prototype — orders and loyalty history are stored in your browser only.'}
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    if (!notifOpen) markNotificationsRead();
                  }}
                  className="inline-flex items-center gap-1 text-[var(--theme-primary)] font-semibold hover:underline whitespace-nowrap"
                  aria-label="الإشعارات"
                >
                  <Bell className={`w-3.5 h-3.5 ${unreadNotificationsCount > 0 ? 'animate-icon-wiggle' : ''}`} />
                  <span className="tabular-nums">{unreadNotificationsCount}</span>
                </button>

                {notifOpen && (
                  <div className="animate-modal-pop absolute end-0 top-7 w-72 sm:w-80 bg-white rounded-2xl border border-[#DCE7EE] shadow-xl z-50 overflow-hidden text-start">
                    <div className="px-4 py-3 border-b border-[#EDF3F7] flex items-center justify-between">
                      <span className="text-sm font-bold text-[#1E3140]">
                        {isRtl ? 'الإشعارات' : 'Notifications'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-[#6C808F] hover:text-[#1E3140]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#EDF3F7]">
                      {notifications.slice(0, 6).map((n) => (
                        <div key={n.id} className="p-3.5 space-y-1">
                          <p className="text-xs font-bold text-[#1E3140]">{n.titleAr}</p>
                          <p className="text-[11px] text-[#536878] leading-relaxed">{n.messageAr}</p>
                          <p className="text-[10px] text-[#879AA8]">{formatDateTime(n.createdAt, locale)}</p>
                        </div>
                      ))}
                    </div>
                    <div className="p-3 bg-[#F7FAFC] border-t border-[#EDF3F7]">
                      <button
                        type="button"
                        onClick={() => requestBrowserNotificationPermission()}
                        className="w-full py-2 px-3 rounded-lg bg-[#E5F1F6] hover:bg-[#D4E7EF] text-[#1D6F8A] text-xs font-semibold transition-colors"
                      >
                        {isRtl ? 'تفعيل إشعارات المتصفح (اختياري)' : 'Enable browser notifications'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setBannerOpen(false)}
                className="text-[#536878] hover:text-[#1E3140] p-0.5 shrink-0"
                aria-label="إخفاء الشريط"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean 3-zone Top Bar Contract */}
      <header className="theme-transition sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[var(--theme-border-tint)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Prominent Logo + Single-line Brand Title */}
          <button
            type="button"
            onClick={() => navigateCustomer('home')}
            className="btn-press flex items-center gap-2.5 text-[#1E3140] whitespace-nowrap shrink-0 focus-visible:outline-none"
          >
            <LogoMark
              className="w-9 h-9 shrink-0"
              logoUrl={settings.logoUrl}
              alt={isRtl ? settings.nameAr : settings.nameEn}
            />
            <span className="text-[17px] sm:text-[18px] font-extrabold tracking-tight whitespace-nowrap">
              {isRtl ? settings.nameAr : settings.nameEn}
            </span>
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#536878]" aria-label="التنقل الرئيسي">
            {navItems.map((item) => {
              const active =
                customerRoute === item.route ||
                (item.route === 'brands' && customerRoute === 'brand');
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => navigateCustomer(item.route)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'text-[var(--theme-primary)] border-[var(--theme-primary)]'
                      : 'border-transparent hover:text-[#1E3140] hover:border-[var(--theme-border-tint)]'
                  }`}
                >
                  {isRtl ? item.labelAr : item.labelEn}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action button (Cart with bounce animation) */}
          <div className="flex items-center shrink-0">
            <button
              ref={cartBtnRef}
              type="button"
              onClick={() => setCartOpen(true)}
              className={`btn-press inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-sm font-semibold whitespace-nowrap shrink-0 ${
                bouncing ? 'animate-cart-bounce' : ''
              }`}
              aria-label="فتح سلة التسوق"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{isRtl ? 'السلة' : 'Cart'}</span>
              <span className="tabular-nums text-xs bg-white/20 px-1.5 py-0.5 rounded">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main content with RTL-aware page slide */}
      <main
        key={`${customerRoute}-${isRtl ? 'rtl' : 'ltr'}`}
        className={`flex-1 pb-20 md:pb-0 ${isRtl ? 'page-slide-rtl' : 'page-slide-ltr'}`}
      >
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-[#DCE7EE] mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <LogoMark className="w-8 h-8" logoUrl={settings.logoUrl} alt={settings.nameAr} />
                <span className="text-base font-extrabold text-[#1E3140]">
                  {isRtl ? settings.nameAr : settings.nameEn}
                </span>
              </div>
              <p className="text-sm text-[#536878] leading-relaxed">
                {isRtl
                  ? 'تجربة تسوق صيدلانية متكاملة تشمل الأقسام الهرمية، العلامات التجارية، الباقات، وبرنامج الولاء التجريبي.'
                  : 'Complete pharmacy experience featuring categories, brands, bundles, and demo loyalty rewards.'}
              </p>
              <div className="flex items-start gap-2 pt-1 text-xs text-[#6C808F]">
                <ShieldCheck className="w-4 h-4 text-[#267E66] shrink-0 mt-0.5" />
                <span>
                  {isRtl
                    ? 'الاستفسارات الدوائية يجيب عليها الصيدلي المختص فقط.'
                    : 'Medicine-related questions require a qualified pharmacist.'}
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-[#1E3140] mb-3">
                {isRtl ? 'روابط سريعة' : 'Quick Links'}
              </h3>
              <ul className="space-y-2 text-sm text-[#536878]">
                <li>
                  <button type="button" onClick={() => navigateCustomer('shop')} className="hover:text-[#1D6F8A]">
                    {isRtl ? 'جميع الأقسام والمنتجات' : 'All Categories'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateCustomer('brands')} className="hover:text-[#1D6F8A]">
                    {isRtl ? 'العلامات التجارية' : 'Brands'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateCustomer('favorites')} className="hover:text-[#1D6F8A]">
                    {isRtl ? `المفضلة (${favorites.length})` : `Favorites (${favorites.length})`}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateCustomer('orders')} className="hover:text-[#1D6F8A]">
                    {isRtl ? 'سجل طلباتي التجريبية' : 'My Demo Orders'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateCustomer('request')} className="hover:text-[#1D6F8A]">
                    {isRtl ? 'طلب توفير منتج غير متوفر' : 'Request Unavailable Item'}
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-bold text-[#1E3140] mb-3">
                {isRtl ? 'معلومات التواصل' : 'Contact Details'}
              </h3>
              <ul className="space-y-2.5 text-sm text-[#536878]">
                <li className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#1D6F8A] shrink-0 mt-0.5" />
                  <span>
                    {settings.address}، {settings.city}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#267E66] shrink-0" />
                  <span>{settings.openingHours}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#1D6F8A] shrink-0" />
                  {settings.phone.trim() ? (
                    <span dir="ltr" className="tabular-nums">
                      {settings.phone}
                    </span>
                  ) : (
                    <span className="text-xs text-[#6C808F]">
                      {isRtl ? 'رقم الهاتف يُحدد من إعدادات الإدارة' : 'Phone set in Admin Settings'}
                    </span>
                  )}
                </li>
              </ul>
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-press inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-lg bg-[#E6F4EF] hover:bg-[#D5ECE4] text-[#1E6652] text-sm font-semibold"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{isRtl ? 'تواصل عبر واتساب' : 'WhatsApp'}</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateCustomer('info')}
                  className="btn-press inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-lg bg-[#EDF5F9] hover:bg-[#DFEEF5] text-[#1D6F8A] text-sm font-semibold"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{isRtl ? 'صفحة التواصل والأسئلة' : 'Contact & Help'}</span>
                </button>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#1E3140]">
                {isRtl ? 'الإدارة واللغة' : 'Admin & Language'}
              </h3>
              <button
                type="button"
                onClick={() => navigateAdmin('overview')}
                className="btn-press w-full py-2.5 px-4 rounded-xl border border-[#C3D5E0] bg-[#F7FAFC] hover:bg-[#EDF5F9] text-sm font-semibold text-[#1E3140]"
              >
                {isRtl ? 'لوحة الإدارة الشاملة (/admin)' : 'Open Admin (/admin)'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLocale('ar')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    locale === 'ar'
                      ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                      : 'bg-white text-[#536878] border-[#DCE7EE]'
                  }`}
                >
                  العربية (RTL)
                </button>
                <button
                  type="button"
                  onClick={() => setLocale('en')}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    locale === 'en'
                      ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                      : 'bg-white text-[#536878] border-[#DCE7EE]'
                  }`}
                >
                  English (LTR)
                </button>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[#EDF3F7] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6C808F]">
            <span>
              © {new Date().getFullYear()} {settings.nameAr} — {settings.nameEn}
            </span>
            <span>
              {isRtl ? 'نموذج محلي تجريبي (localStorage)' : 'Local Demo Prototype'}
            </span>
          </div>
        </div>
      </footer>

      {/* Android-optimized Bottom Navigation Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#DCE7EE] h-14 px-1 grid grid-cols-5 items-center"
        aria-label="تنقل الهاتف"
      >
        {[
          {id: 'home' as const, icon: Home, label: isRtl ? 'الرئيسية' : 'Home'},
          {id: 'shop' as const, icon: LayoutGrid, label: isRtl ? 'الأقسام' : 'Shop'},
          {id: 'favorites' as const, icon: Heart, label: isRtl ? 'المفضلة' : 'Saved', count: favorites.length},
          {id: 'account' as const, icon: User, label: isRtl ? 'حسابي' : 'Account'},
          {id: 'info' as const, icon: MessageCircle, label: isRtl ? 'تواصل' : 'Help'},
        ].map((tab) => {
          const active = customerRoute === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigateCustomer(tab.id)}
              className={`btn-press flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold transition-colors ${
                active ? 'text-[var(--theme-primary)]' : 'text-[#6C808F]'
              }`}
            >
              <div className="relative">
                <Icon
                  className={`w-5 h-5 ${active ? 'animate-icon-pop' : ''}`}
                  strokeWidth={active ? 2.3 : 1.7}
                />
                {tab.count ? (
                  <span className="absolute -top-1 -end-2 text-[9px] leading-none bg-[var(--theme-accent)] text-white px-1 py-0.5 rounded-full tabular-nums">
                    {tab.count}
                  </span>
                ) : null}
              </div>
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <FloatingWhatsAppButton />
      <CartDrawer />
      <FlyingCartOverlay item={flyingItem} />
    </div>
  );
}
