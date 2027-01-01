import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Boxes,
  ClipboardList,
  FolderTree,
  Images,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquareText,
  Package,
  Palette,
  Percent,
  RefreshCw,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {AdminSection} from '../../types/pharmacy';
import {LogoMark} from '../../components/Shared';
import {fetchAdminChatInbox, showBrowserChatNotification} from '../../services/chatApi';

const NAV_ITEMS: {id: AdminSection; labelAr: string; labelEn: string; icon: typeof LayoutDashboard}[] = [
  {id: 'overview', labelAr: 'نظرة عامة', labelEn: 'Overview', icon: LayoutDashboard},
  {id: 'storefront', labelAr: 'تصميم واجهة المتجر', labelEn: 'Storefront Design', icon: Palette},
  {id: 'products', labelAr: 'إدارة المنتجات', labelEn: 'Products', icon: Package},
  {id: 'categories', labelAr: 'الأقسام والفروع', labelEn: 'Categories', icon: FolderTree},
  {id: 'brands', labelAr: 'العلامات التجارية', labelEn: 'Brands', icon: Sparkles},
  {id: 'promotions', labelAr: 'العروض والباقات', labelEn: 'Promotions', icon: Percent},
  {id: 'home-builder', labelAr: 'الرئيسية والبانرات', labelEn: 'Home & Banners', icon: LayoutTemplate},
  {id: 'gallery', labelAr: 'معرض الصور', labelEn: 'Gallery', icon: Images},
  {id: 'inventory', labelAr: 'المخزون والصلاحية', labelEn: 'Inventory', icon: Boxes},
  {id: 'orders', labelAr: 'إدارة الطلبات', labelEn: 'Orders', icon: ClipboardList},
  {id: 'chat', labelAr: 'محادثات الصيدلي', labelEn: 'Pharmacist Chat', icon: MessageCircle},
  {id: 'inquiries', labelAr: 'الاستفسارات والطلبات', labelEn: 'Inquiries', icon: MessageSquareText},
  {id: 'loyalty', labelAr: 'نقاط الهدايا', labelEn: 'Gift Points', icon: Award},
  {id: 'reports', labelAr: 'التقارير والتصدير', labelEn: 'Reports', icon: BarChart3},
  {id: 'settings', labelAr: 'الإعدادات والشعار', labelEn: 'Settings', icon: Settings},
];

export function AdminLayout({children}: {children: React.ReactNode}) {
  const {
    locale,
    adminSection,
    navigateAdmin,
    navigateCustomer,
    settings,
    orders,
    requests,
    inquiries,
    remoteSync,
    refreshAdminData,
    logoutAdmin,
    adminAuth,
  } = usePharmacy();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const lastUnreadChatRef = useRef<number | null>(null);
  const isRtl = locale === 'ar';

  useEffect(() => {
    if (adminAuth.status !== 'authenticated') return;
    let active = true;
    const pollUnread = async () => {
      try {
        const inbox = await fetchAdminChatInbox({limit: 1});
        if (!active) return;
        setUnreadChatCount(inbox.totalUnreadAdmin);
        if (
          lastUnreadChatRef.current !== null &&
          inbox.totalUnreadAdmin > lastUnreadChatRef.current
        ) {
          showBrowserChatNotification(
            isRtl ? 'رسالة جديدة في محادثات الصيدلي' : 'New customer chat message',
            isRtl
              ? `يوجد ${inbox.totalUnreadAdmin} رسالة غير مقروءة.`
              : `${inbox.totalUnreadAdmin} unread chat message(s).`,
          );
        }
        lastUnreadChatRef.current = inbox.totalUnreadAdmin;
      } catch {
        // Silent background polling
      }
    };
    void pollUnread();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void pollUnread();
    }, 25000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [adminAuth.status, isRtl]);

  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;
  const newRequestsCount = requests.filter((r) => r.status === 'new').length;
  const newInquiriesCount = inquiries.filter((q) => q.status === 'new').length;
  const activeItem = NAV_ITEMS.find((n) => n.id === adminSection) || NAV_ITEMS[0];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-white">
      <div className="px-5 h-16 flex items-center justify-between border-b border-[#DCE7EE] shrink-0">
        <button
          type="button"
          onClick={() => navigateAdmin('overview')}
          className="flex items-center gap-2.5 text-start min-w-0 btn-press"
        >
          <LogoMark className="w-8 h-8 shrink-0" logoUrl={settings.logoUrl} />
          <span className="text-[15px] font-bold text-[#1E3140] truncate">
            {isRtl ? 'إدارة البسمة' : 'Albasma Admin'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[#536878] hover:bg-[#EDF5F9]"
          aria-label="إغلاق القائمة"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Live sync notice */}
      <div
        className={`mx-4 mt-4 p-3 rounded-xl text-[11px] leading-relaxed ${
          remoteSync.error
            ? 'bg-[#FBEFF1] text-[#9E424F]'
            : remoteSync.mode === 'remote'
            ? 'bg-[#E6F4EF] text-[#1E6652]'
            : 'bg-[#FDF4E6] text-[#7D4B10]'
        }`}
      >
        {remoteSync.error
          ? isRtl
            ? `تنبيه مزامنة: ${remoteSync.error}`
            : `Sync warning: ${remoteSync.error}`
          : remoteSync.mode === 'remote'
          ? isRtl
            ? 'متصل بقاعدة Google Sheets عبر Cloudflare Worker. المنتجات والأقسام والعروض والإعدادات تُحفظ مركزياً.'
            : 'Connected to Google Sheets via Cloudflare Worker. Core CRUD syncs centrally.'
          : isRtl
          ? 'جاري انتظار مزامنة البيانات من Google Sheets.'
          : 'Waiting to synchronize with Google Sheets.'}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="قائمة لوحة الإدارة">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = adminSection === item.id;
          const count =
            item.id === 'orders'
              ? pendingOrdersCount
              : item.id === 'chat'
              ? unreadChatCount
              : item.id === 'inquiries'
              ? newInquiriesCount + newRequestsCount
              : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                navigateAdmin(item.id);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-colors btn-press ${
                active
                  ? 'bg-[#E5F1F6] text-[#1D6F8A] font-semibold'
                  : 'text-[#536878] hover:bg-[#F7FAFC] hover:text-[#1E3140]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{isRtl ? item.labelAr : item.labelEn}</span>
              </span>
              {count > 0 && (
                <span className="text-[11px] font-semibold bg-[#1D6F8A] text-white px-1.5 py-0.5 rounded-md tabular-nums">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#DCE7EE] space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => void logoutAdmin()}
          className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-[#FBEFF1] hover:bg-[#F4DDE1] text-xs font-semibold text-[#9E424F] transition-colors btn-press"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{isRtl ? 'تسجيل الخروج' : 'Sign Out'}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateCustomer('home')}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-[#C3D5E0] bg-[#F7FAFC] hover:bg-[#EDF5F9] text-xs font-semibold text-[#1E3140] transition-colors btn-press"
        >
          <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? '' : 'rotate-180'}`} />
          <span>{isRtl ? 'العودة إلى متجر العملاء' : 'Back to Storefront'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7FAFC] text-[#1E3140]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 border-e border-[#DCE7EE] shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-[#1E3140]/35" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-xl border-e border-[#DCE7EE]">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#DCE7EE] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#536878] hover:bg-[#EDF5F9]"
              aria-label="فتح القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#6C808F] truncate">
              <span className="hidden sm:inline">{isRtl ? settings.nameAr : settings.nameEn}</span>
              <span className="hidden sm:inline mx-2">/</span>
              <span className="font-semibold text-[#1E3140]">
                {isRtl ? activeItem.labelAr : activeItem.labelEn}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshAdminData()}
              disabled={remoteSync.loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE7EE] bg-white hover:bg-[#F7FAFC] text-xs font-semibold text-[#354B5C] disabled:opacity-50 btn-press"
              title={isRtl ? 'تحديث من Google Sheets' : 'Refresh from Google Sheets'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${remoteSync.loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isRtl ? 'مزامنة' : 'Sync'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigateCustomer('home')}
              className="px-3.5 py-1.5 rounded-lg bg-[#EDF5F9] hover:bg-[#DFEEF5] text-xs font-semibold text-[#1D6F8A] whitespace-nowrap shrink-0 transition-colors btn-press"
            >
              {isRtl ? 'عرض المتجر' : 'View Store'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
