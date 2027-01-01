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
import {getVisualElementStyle} from '../utils/visualEditor';
import {CartDrawer} from './CartDrawer';
import {FloatingWhatsAppButton} from './FloatingWhatsAppButton';
import {FlyingCartOverlay, LogoMark} from './Shared';
import {TopPromoNavStrip} from './TopPromoNavStrip';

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
    storefrontConfig,
    visualPublished,
    notifications,
    unreadNotificationsCount,
    markNotificationsRead,
    requestBrowserNotificationPermission,
    flyingItem,
    registerCartTarget,
  } = usePharmacy();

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

  const pharmacyDisplayName = isRtl
    ? storefrontConfig.pharmacyNameAr || settings.nameAr
    : storefrontConfig.pharmacyNameEn || settings.nameEn;

  const navItems = [
    {route: 'home' as const, labelAr: storefrontConfig.navHomeLabelAr || 'الرئيسية', labelEn: storefrontConfig.navHomeLabelEn || 'Home'},
    {route: 'shop' as const, labelAr: storefrontConfig.navShopLabelAr || 'الأقسام', labelEn: storefrontConfig.navShopLabelEn || 'Catalog'},
    {route: 'offers' as const, labelAr: storefrontConfig.navOffersLabelAr || 'العروض', labelEn: storefrontConfig.navOffersLabelEn || 'Offers'},
    {route: 'brands' as const, labelAr: storefrontConfig.brandsHeadingAr || 'العلامات', labelEn: storefrontConfig.brandsHeadingEn || 'Brands'},
    {route: 'account' as const, labelAr: storefrontConfig.navAccountLabelAr || 'حسابي', labelEn: storefrontConfig.navAccountLabelEn || 'Account'},
  ];

  const headerOverride = visualPublished?.elements?.['header-bar'];
  const brandOverride = visualPublished?.elements?.['header-brand-name'];
  const cartBtnOverride = visualPublished?.elements?.['header-cart-button'];
  const effectiveBrandName = brandOverride?.text?.trim() || pharmacyDisplayName;

  return (
    <div
      className="theme-transition min-h-screen flex flex-col overflow-x-clip"
      style={{
        backgroundColor: 'var(--sf-bg, #F6F9FB)',
        color: 'var(--sf-text, #1E3140)',
        fontFamily: 'var(--sf-font, inherit)',
      }}
    >
      {/* Compact Sticky Brand Header — Logo & Pharmacy Name at very top */}
      <header
        data-visual-id="header-bar"
        className="theme-transition sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E2EBF0]"
        style={getVisualElementStyle(headerOverride)}
      >
        <div
          className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-3 md:gap-8"
          style={{height: `${Math.max(52, Math.min(96, storefrontConfig.headerHeightPx || 60))}px`}}
        >
          {/* Zone 1: Pharmacy Logo + Name */}
          <button
            type="button"
            onClick={() => navigateCustomer('home')}
            className="btn-press flex items-center gap-2 text-[#1E3140] whitespace-nowrap shrink-0 focus-visible:outline-none min-w-0"
          >
            <LogoMark
              className="shrink-0"
              heightPx={Math.max(28, Math.min(52, Math.round((storefrontConfig.logoSizePx || 88) * 0.42)))}
              logoUrl={settings.logoUrl}
              alt={effectiveBrandName}
            />
            <span
              data-visual-id="header-brand-name"
              className="text-[15px] sm:text-[18px] font-extrabold tracking-tight truncate max-w-[190px] sm:max-w-none"
              style={getVisualElementStyle(brandOverride)}
            >
              {effectiveBrandName}
            </span>
          </button>

          {/* Zone 2: Clean single-line desktop nav links */}
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#536878]"
            aria-label="التنقل الرئيسي"
          >
            {navItems.map((item) => {
              const active =
                customerRoute === item.route ||
                (item.route === 'brands' && customerRoute === 'brand') ||
                (item.route === 'shop' && customerRoute === 'category');
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => navigateCustomer(item.route)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'text-[var(--theme-primary)] border-[var(--theme-primary)]'
                      : 'border-transparent hover:text-[#1E3140] hover:border-[#CBD9E2]'
                  }`}
                >
                  {isRtl ? item.labelAr : item.labelEn}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Notifications trigger + Cart button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  if (!notifOpen) markNotificationsRead();
                }}
                className="btn-press relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#536878] hover:bg-[#EFF5F9] hover:text-[#1E3140] transition-colors"
                aria-label="الإشعارات"
              >
                <Bell className={`w-4.5 h-4.5 ${unreadNotificationsCount > 0 ? 'animate-icon-wiggle' : ''}`} />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-1 end-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--theme-accent)] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="animate-modal-pop absolute end-0 top-11 w-72 sm:w-80 bg-white rounded-2xl border border-[#E2EBF0] shadow-xl z-50 overflow-hidden text-start">
                  <div className="px-4 py-3 border-b border-[#EFF4F7] flex items-center justify-between">
                    <span className="text-sm font-bold text-[#1E3140]">
                      {isRtl ? 'الإشعارات' : 'Notifications'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[#6C808F] hover:text-[#1E3140] p-1"
                      aria-label="إغلاق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#EFF4F7]">
                    {notifications.slice(0, 6).map((n) => (
                      <div key={n.id} className="p-3.5 space-y-1">
                        <p className="text-xs font-bold text-[#1E3140]">{n.titleAr}</p>
                        <p className="text-[11px] text-[#536878] leading-relaxed">{n.messageAr}</p>
                        <p className="text-[10px] text-[#879AA8]">{formatDateTime(n.createdAt, locale)}</p>
                      </div>
                    ))}
                  </div>
                  <div className="p-3 bg-[#F6F9FB] border-t border-[#EFF4F7]">
                    <button
                      type="button"
                      onClick={() => requestBrowserNotificationPermission()}
                      className="w-full py-2 px-3 rounded-lg bg-[#E8F2F6] hover:bg-[#D9EAF2] text-[#1D6F8A] text-xs font-semibold transition-colors"
                    >
                      {isRtl ? 'تفعيل إشعارات المتصفح (اختياري)' : 'Enable browser notifications'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              ref={cartBtnRef}
              type="button"
              data-visual-id="header-cart-button"
              onClick={() => setCartOpen(true)}
              style={getVisualElementStyle(cartBtnOverride)}
              className={`btn-press inline-flex items-center gap-1.5 sm:gap-2 h-9 sm:h-10 px-3 sm:px-4 rounded-xl bg-[var(--theme-primary)] hover:bg-[var(--theme-primary-hover)] text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 ${
                bouncing ? 'animate-cart-bounce' : ''
              }`}
              aria-label="فتح سلة التسوق"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{cartBtnOverride?.text?.trim() || (isRtl ? 'السلة' : 'Cart')}</span>
              <span className="tabular-nums text-[11px] bg-white/20 px-1.5 py-0.5 rounded-md leading-none">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Promotional Strip placed DIRECTLY UNDER the pharmacy logo & header */}
      {customerRoute === 'home' && storefrontConfig.showTopStrip !== false && <TopPromoNavStrip />}

      {/* Main content */}
      <main
        key={`${customerRoute}-${isRtl ? 'rtl' : 'ltr'}`}
        className={`flex-1 pb-20 md:pb-0 ${isRtl ? 'page-slide-rtl' : 'page-slide-ltr'}`}
      >
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-[#E2EBF0] mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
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
                  ? 'تجربة تسوق صيدلانية مريحة وموثوقة تشمل الأقسام الرئيسية والفرعية، العلامات التجارية، والباقات.'
                  : 'Comfortable, trustworthy pharmacy shopping with organized categories, brands, and bundles.'}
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
                    {isRtl ? 'سجل طلباتي' : 'My Orders'}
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
                  className="btn-press inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-lg bg-[#E7F4EF] hover:bg-[#D5ECE4] text-[#1E6652] text-sm font-semibold"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{isRtl ? 'تواصل عبر واتساب' : 'WhatsApp'}</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateCustomer('info')}
                  className="btn-press inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-lg bg-[#EFF5F9] hover:bg-[#E2EEF4] text-[#1D6F8A] text-sm font-semibold"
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
                className="btn-press w-full py-2.5 px-4 rounded-xl border border-[#CBD9E2] bg-[#F6F9FB] hover:bg-[#EFF5F9] text-sm font-semibold text-[#1E3140]"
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
                      : 'bg-white text-[#536878] border-[#E2EBF0]'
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
                      : 'bg-white text-[#536878] border-[#E2EBF0]'
                  }`}
                >
                  English (LTR)
                </button>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-5 border-t border-[#EFF4F7] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6C808F]">
            <span>
              © {new Date().getFullYear()} {settings.nameAr} — {settings.nameEn}
            </span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2EBF0] h-14 px-1 grid grid-cols-5 items-center"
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
              className={`btn-press flex flex-col items-center justify-center gap-0.5 py-1 min-h-[44px] text-[10px] font-semibold transition-colors ${
                active ? 'text-[var(--theme-primary)]' : 'text-[#6C808F]'
              }`}
            >
              <div className="relative">
                <Icon
                  className={`w-5 h-5 ${active ? 'animate-icon-pop' : ''}`}
                  strokeWidth={active ? 2.2 : 1.7}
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
