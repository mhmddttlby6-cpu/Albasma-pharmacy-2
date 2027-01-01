import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CheckCircle2,
  Gift,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Tag,
  UserCircle2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  ChatAttachmentCard,
  ChatAttachmentPickerModal,
  ChatWhatsAppActionButton,
} from '../../components/ChatMessageCard';
import {
  fetchAdminChatCustomers,
  fetchAdminChatInbox,
  fetchAdminChatMessages,
  generateClientMessageId,
  getBrowserNotificationStatus,
  markAdminConversationRead,
  requestBrowserNotificationPermission,
  sendAdminChatReply,
  showBrowserChatNotification,
  updateAdminConversationStatus,
} from '../../services/chatApi';
import {
  decideAdminGiftPoints,
  fetchAdminCustomerProfile,
  updateAdminOrderStatus,
} from '../../services/adminApi';
import {ORDER_STATUS_META} from '../../utils/format';
import {getEffectiveWhatsAppNumber} from '../../utils/whatsapp';
import type {
  AdminChatCustomer,
  AdminCustomerFullProfile,
  ChatAttachmentRef,
  ChatConversation,
  ChatConversationStatus,
  ChatMessage,
  ChatWhatsAppActionInput,
  ChatWhatsAppActionPurpose,
  GiftPointApprovalStatus,
  OrderStatus,
} from '../../types/pharmacy';

const STATUS_BADGE: Record<ChatConversationStatus, {ar: string; en: string; cls: string}> = {
  pending: {ar: 'بانتظار الرد', en: 'Pending', cls: 'bg-[#FDF4E6] text-[#8C5B12] border-[#EEDAB6]'},
  open: {ar: 'مفتوحة', en: 'Open', cls: 'bg-[#E6F4EF] text-[#1E6652] border-[#CBE5DB]'},
  closed: {ar: 'مغلقة', en: 'Closed', cls: 'bg-[#EEF2F6] text-[#536878] border-[#D4DEE6]'},
};

const WA_PURPOSE_PRESETS: Record<
  ChatWhatsAppActionPurpose,
  {titleAr: string; labelAr: string; messageAr: string; Icon: React.ComponentType<{className?: string}>}
> = {
  complete_purchase: {
    titleAr: 'إتمام الشراء',
    labelAr: 'إتمام الطلب عبر واتساب',
    messageAr: 'مرحباً صيدلية البسمة، أود إتمام طلبي بعد التنسيق مع الصيدلي.',
    Icon: ShoppingBag,
  },
  contact_pharmacy: {
    titleAr: 'التواصل مع الصيدلية',
    labelAr: 'التواصل مع الصيدلية عبر واتساب',
    messageAr: 'مرحباً صيدلية البسمة، أود التواصل معكم للاستفسار.',
    Icon: MessageCircle,
  },
  send_location: {
    titleAr: 'إرسال الموقع',
    labelAr: 'إرسال الموقع عبر واتساب',
    messageAr: 'مرحباً صيدلية البسمة، سأرسل لكم موقعي الآن لإتمام التوصيل.',
    Icon: MapPin,
  },
};

function formatTime(iso: string, locale: 'ar' | 'en'): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(locale === 'ar' ? 'ar-LY' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: 'short',
  });
}

export function AdminChat() {
  const {
    locale,
    settings,
    products,
    offers,
    promotions,
    promoCarouselItems,
    navigateCustomer,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';
  const currency = isRtl ? settings.currencyAr || 'د.ل' : settings.currencyEn || 'LYD';
  const hasWhatsAppConfigured = Boolean(getEffectiveWhatsAppNumber(settings.whatsapp));

  const [sidebarTab, setSidebarTab] = useState<'conversations' | 'customers'>('conversations');
  const [statusFilter, setStatusFilter] = useState<'all' | ChatConversationStatus>('all');
  const [customerIdFilter, setCustomerIdFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<ChatConversationStatus, number>>({
    open: 0,
    pending: 0,
    closed: 0,
  });
  const [totalUnread, setTotalUnread] = useState(0);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);

  const [customers, setCustomers] = useState<AdminChatCustomer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [customersError, setCustomersError] = useState<string | null>(null);
  const [profileCustomerId, setProfileCustomerId] = useState<string | null>(null);
  const [customerProfileData, setCustomerProfileData] = useState<AdminCustomerFullProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileBusyKey, setProfileBusyKey] = useState<string | null>(null);

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Composer + Attachments + Pharmacist-only WhatsApp Action Builder
  const [replyText, setReplyText] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<{
    ref: ChatAttachmentRef;
    name: string;
  } | null>(null);
  const [pendingWaAction, setPendingWaAction] = useState<ChatWhatsAppActionInput | null>(null);
  const [pickerMode, setPickerMode] = useState<'product' | 'offer' | null>(null);
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waPurpose, setWaPurpose] = useState<ChatWhatsAppActionPurpose>('complete_purchase');
  const [waLabel, setWaLabel] = useState(WA_PURPOSE_PRESETS.complete_purchase.labelAr);
  const [waMessage, setWaMessage] = useState(WA_PURPOSE_PRESETS.complete_purchase.messageAr);

  const [sending, setSending] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const clientMsgIdRef = useRef(generateClientMessageId());
  const prevUnreadRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [notifPermission, setNotifPermission] = useState(() =>
    getBrowserNotificationStatus(),
  );

  const loadInbox = useCallback(
    async (opts?: {silent?: boolean}) => {
      if (!opts?.silent) setLoadingInbox(true);
      setInboxError(null);
      try {
        const res = await fetchAdminChatInbox({
          status: statusFilter,
          customerId: customerIdFilter || undefined,
          search,
          limit: 100,
        });
        setConversations(res.conversations);
        setStatusCounts(res.statusCounts);
        setTotalUnread(res.totalUnreadAdmin);

        if (
          prevUnreadRef.current !== null &&
          res.totalUnreadAdmin > prevUnreadRef.current
        ) {
          showBrowserChatNotification(
            isRtl ? 'رسالة عميل جديدة' : 'New customer chat message',
            isRtl
              ? `لديك ${res.totalUnreadAdmin} رسالة غير مقروءة.`
              : `You have ${res.totalUnreadAdmin} unread messages.`,
          );
        }
        prevUnreadRef.current = res.totalUnreadAdmin;

        if (activeConvId) {
          const match = res.conversations.find((c) => c.conversationId === activeConvId);
          if (match) setActiveConv(match);
        }
      } catch (err) {
        if (!opts?.silent) {
          setInboxError(
            err instanceof Error
              ? err.message
              : isRtl
              ? 'تعذّر تحميل صندوق المحادثات.'
              : 'Unable to load chat inbox.',
          );
        }
      } finally {
        setLoadingInbox(false);
      }
    },
    [statusFilter, customerIdFilter, search, activeConvId, isRtl],
  );

  const loadCustomers = useCallback(async () => {
    setLoadingCustomers(true);
    setCustomersError(null);
    try {
      const res = await fetchAdminChatCustomers({
        search: customerSearch,
        limit: 100,
      });
      setCustomers(res.customers);
    } catch (err) {
      setCustomersError(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'تعذّر تحميل حسابات العملاء.'
          : 'Unable to load customer accounts.',
      );
    } finally {
      setLoadingCustomers(false);
    }
  }, [customerSearch, isRtl]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    if (sidebarTab === 'customers') {
      void loadCustomers();
    }
  }, [sidebarTab, loadCustomers]);

  const loadThread = useCallback(
    async (
      convId: string,
      opts?: {silent?: boolean; older?: boolean; before?: string | null},
    ) => {
      if (opts?.older) setLoadingOlder(true);
      else if (!opts?.silent) setLoadingMsgs(true);
      try {
        const page = await fetchAdminChatMessages(convId, {
          limit: 40,
          before: opts?.older ? opts.before : undefined,
        });
        setActiveConv(page.conversation);
        setConversations((prev) =>
          prev.map((c) =>
            c.conversationId === page.conversation.conversationId ? page.conversation : c,
          ),
        );
        if (opts?.older) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.messageId));
            return [...page.messages.filter((m) => !seen.has(m.messageId)), ...prev];
          });
          setHasMore(page.hasMore);
          setNextBefore(page.nextBefore);
        } else {
          setMessages((prev) => {
            const ids = new Set(page.messages.map((m) => m.messageId));
            const merged = [...prev.filter((m) => !ids.has(m.messageId)), ...page.messages];
            merged.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            return merged;
          });
          if (!opts?.silent) {
            setHasMore(page.hasMore);
            setNextBefore(page.nextBefore);
            setTimeout(
              () => messagesEndRef.current?.scrollIntoView({behavior: 'smooth'}),
              60,
            );
          }
        }
      } catch (err) {
        if (!opts?.silent) {
          notify(
            err instanceof Error
              ? err.message
              : isRtl
              ? 'تعذّر تحميل سجل المحادثة.'
              : 'Failed to load conversation.',
            'warning',
          );
        }
      } finally {
        setLoadingMsgs(false);
        setLoadingOlder(false);
      }
    },
    [isRtl, notify],
  );

  // Periodic polling (pauses when tab hidden)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadInbox({silent: true});
      if (activeConvId) void loadThread(activeConvId, {silent: true});
    }, 12000);
    return () => window.clearInterval(id);
  }, [loadInbox, loadThread, activeConvId]);

  const handleSelectConv = (conv: ChatConversation) => {
    setActiveConvId(conv.conversationId);
    setActiveConv(conv);
    setMessages([]);
    setHasMore(false);
    setNextBefore(null);
    void loadThread(conv.conversationId);
    if (conv.unreadForAdmin > 0) {
      void markAdminConversationRead(conv.conversationId)
        .then((res) => {
          setActiveConv(res.conversation);
          setConversations((prev) =>
            prev.map((c) =>
              c.conversationId === res.conversation.conversationId ? res.conversation : c,
            ),
          );
          setTotalUnread((u) => Math.max(0, u - conv.unreadForAdmin));
        })
        .catch(() => {
          // Non-fatal
        });
    }
  };

  const openCustomerProfile = useCallback(async (customerId: string) => {
    setProfileCustomerId(customerId);
    setLoadingProfile(true);
    setCustomerProfileData(null);
    try {
      const res = await fetchAdminCustomerProfile(customerId);
      if (res.ok && res.data) {
        setCustomerProfileData(res.data);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحميل ملف العميل.', 'warning');
    } finally {
      setLoadingProfile(false);
    }
  }, [notify]);

  const handleProfileOrderStatus = async (orderId: string, nextStatus: OrderStatus) => {
    setProfileBusyKey(`order:${orderId}`);
    try {
      const res = await updateAdminOrderStatus(orderId, nextStatus);
      if (res.ok && profileCustomerId) {
        notify(`تم تحديث حالة الطلب إلى «${ORDER_STATUS_META[nextStatus].labelAr}».`, 'success');
        await openCustomerProfile(profileCustomerId);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحديث حالة الطلب.', 'warning');
    } finally {
      setProfileBusyKey(null);
    }
  };

  const handleProfileGiftDecision = async (
    orderId: string,
    sourceId: string,
    approvalStatus: GiftPointApprovalStatus,
  ) => {
    setProfileBusyKey(`gp:${orderId}:${sourceId}`);
    try {
      const res = await decideAdminGiftPoints({
        orderId,
        sourceType: 'product',
        sourceId,
        approvalStatus,
        notes:
          approvalStatus === 'approved'
            ? 'موافقة العميل على نقاط الهدايا بعد التسليم'
            : 'رفض العميل لنقاط الهدايا',
      });
      if (res.ok && profileCustomerId) {
        notify(
          approvalStatus === 'approved'
            ? 'تم اعتماد نقاط الهدايا وإضافتها إلى سجل العميل.'
            : 'تم تسجيل رفض العميل لنقاط الهدايا.',
          'success',
        );
        await openCustomerProfile(profileCustomerId);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تسجيل قرار نقاط الهدايا.', 'warning');
    } finally {
      setProfileBusyKey(null);
    }
  };

  const handleSelectCustomerAccount = (cust: AdminChatCustomer) => {
    setCustomerIdFilter(cust.customerId);
    setStatusFilter('all');
    setSearch('');
    setSidebarTab('conversations');
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId) return;
    const text = replyText.trim();
    if (!text && !pendingAttachment && !pendingWaAction) return;
    setSending(true);
    try {
      const res = await sendAdminChatReply(activeConvId, {
        messageText: text || undefined,
        attachment: pendingAttachment?.ref,
        whatsappAction: pendingWaAction || undefined,
        clientMessageId: clientMsgIdRef.current,
      });
      clientMsgIdRef.current = generateClientMessageId();
      setReplyText('');
      setPendingAttachment(null);
      setPendingWaAction(null);
      setActiveConv(res.conversation);
      setMessages((prev) => {
        if (prev.some((m) => m.messageId === res.message.messageId)) return prev;
        return [...prev, res.message];
      });
      void loadInbox({silent: true});
      setTimeout(
        () => messagesEndRef.current?.scrollIntoView({behavior: 'smooth'}),
        60,
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'تعذّر إرسال الرد.'
          : 'Failed to send reply.',
        'warning',
      );
    } finally {
      setSending(false);
    }
  };

  const handleMarkRead = async () => {
    if (!activeConvId) return;
    try {
      const res = await markAdminConversationRead(activeConvId);
      setActiveConv(res.conversation);
      void loadInbox({silent: true});
      notify(isRtl ? 'تم تحديد المحادثة كمقروءة.' : 'Marked as read.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error', 'warning');
    }
  };

  const handleStatusChange = async (next: ChatConversationStatus) => {
    if (!activeConvId) return;
    setStatusBusy(true);
    try {
      const res = await updateAdminConversationStatus(activeConvId, next);
      setActiveConv(res.conversation);
      void loadInbox({silent: true});
      notify(
        next === 'closed'
          ? isRtl
            ? 'تم إغلاق المحادثة.'
            : 'Conversation closed.'
          : isRtl
          ? 'تم إعادة فتح المحادثة.'
          : 'Conversation reopened.',
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error', 'warning');
    } finally {
      setStatusBusy(false);
    }
  };

  const handleOpenWaModal = () => {
    const preset = WA_PURPOSE_PRESETS[waPurpose];
    setWaLabel(pendingWaAction?.label || preset.labelAr);
    setWaMessage(pendingWaAction?.message || preset.messageAr);
    setWaModalOpen(true);
  };

  const handleWaPurposeChange = (next: ChatWhatsAppActionPurpose) => {
    setWaPurpose(next);
    const preset = WA_PURPOSE_PRESETS[next];
    setWaLabel(preset.labelAr);
    setWaMessage(preset.messageAr);
  };

  const handleConfirmWaAction = (e: React.FormEvent) => {
    e.preventDefault();
    const preset = WA_PURPOSE_PRESETS[waPurpose];
    setPendingWaAction({
      purpose: waPurpose,
      label: waLabel.trim() || preset.labelAr,
      message: waMessage.trim() || preset.messageAr,
    });
    setWaModalOpen(false);
  };

  const handleEnableNotif = async () => {
    const res = await requestBrowserNotificationPermission();
    setNotifPermission(res);
  };

  return (
    <div className="fade-enter space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3140] flex items-center gap-2">
            <span>{isRtl ? 'محادثات الصيدلي والعملاء' : 'Pharmacist Chat Inbox'}</span>
            {totalUnread > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#9E424F] text-white text-xs font-extrabold tabular-nums">
                {totalUnread}
              </span>
            )}
          </h1>
          <p className="text-sm text-[#6C808F] mt-1">
            {isRtl
              ? 'إدارة حسابات العملاء ومحادثاتهم الدائمة، مع إرفاق المنتجات والعروض وأزرار واتساب.'
              : 'Manage customer accounts, conversations, product/offer cards, and WhatsApp actions.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {notifPermission !== 'unsupported' && notifPermission !== 'denied' && (
            <button
              type="button"
              onClick={() => void handleEnableNotif()}
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 btn-press ${
                notifPermission === 'granted'
                  ? 'bg-[#E6F4EF] border-[#CBE5DB] text-[#1E6652]'
                  : 'bg-white border-[#DCE7EE] text-[#354B5C]'
              }`}
            >
              {notifPermission === 'granted' ? (
                <Bell className="w-4 h-4" />
              ) : (
                <BellOff className="w-4 h-4" />
              )}
              <span>
                {notifPermission === 'granted'
                  ? isRtl
                    ? 'التنبيهات مفعلة'
                    : 'Alerts on'
                  : isRtl
                  ? 'تفعيل تنبيهات الرسائل'
                  : 'Enable alerts'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void loadInbox();
              if (sidebarTab === 'customers') void loadCustomers();
            }}
            disabled={loadingInbox || loadingCustomers}
            className="min-h-[42px] px-3.5 rounded-xl bg-white border border-[#DCE7EE] text-xs font-bold text-[#354B5C] inline-flex items-center gap-1.5 btn-press"
          >
            <RefreshCw
              className={`w-4 h-4 ${loadingInbox || loadingCustomers ? 'animate-spin' : ''}`}
            />
            <span>{isRtl ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Sidebar: Conversations & Customer Accounts */}
        <section
          className={`lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden ${
            activeConvId ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Sidebar Mode Switch */}
          <div className="grid grid-cols-2 border-b border-[#DCE7EE] bg-[#F7FAFC]">
            <button
              type="button"
              onClick={() => setSidebarTab('conversations')}
              className={`min-h-[44px] text-xs font-bold inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                sidebarTab === 'conversations'
                  ? 'border-[#1D6F8A] text-[#1D6F8A] bg-white'
                  : 'border-transparent text-[#536878]'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span>{isRtl ? 'المحادثات' : 'Conversations'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('customers')}
              className={`min-h-[44px] text-xs font-bold inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                sidebarTab === 'customers'
                  ? 'border-[#1D6F8A] text-[#1D6F8A] bg-white'
                  : 'border-transparent text-[#536878]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>{isRtl ? 'حسابات العملاء' : 'Customers'}</span>
            </button>
          </div>

          {sidebarTab === 'conversations' ? (
            <>
              <div className="p-3.5 border-b border-[#DCE7EE] space-y-2.5">
                {customerIdFilter && (
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#E8F2F6] text-[#1D6F8A] text-[11px] font-bold">
                    <span className="truncate font-mono" dir="ltr">
                      {customerIdFilter}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCustomerIdFilter('')}
                      className="p-0.5 rounded hover:bg-white"
                      aria-label={isRtl ? 'إلغاء التصفية' : 'Clear filter'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="relative">
                  <Search className="w-4 h-4 text-[#879AA8] absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      isRtl ? 'ابحث باسم المستخدم أو معرف العميل...' : 'Search username or ID...'
                    }
                    className="w-full min-h-[42px] ps-9 pe-3 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                  />
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      {
                        id: 'all',
                        label: isRtl ? 'الكل' : 'All',
                        count: statusCounts.open + statusCounts.pending + statusCounts.closed,
                      },
                      {id: 'pending', label: isRtl ? 'بانتظار' : 'Pending', count: statusCounts.pending},
                      {id: 'open', label: isRtl ? 'مفتوحة' : 'Open', count: statusCounts.open},
                      {id: 'closed', label: isRtl ? 'مغلقة' : 'Closed', count: statusCounts.closed},
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                        statusFilter === tab.id
                          ? 'bg-[#1D6F8A] text-white'
                          : 'bg-[#F0F5F9] text-[#536878]'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  ))}
                </div>
              </div>

              {inboxError && (
                <div className="m-3 p-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-semibold">
                  {inboxError}
                </div>
              )}

              <div className="divide-y divide-[#EDF3F7] max-h-[65vh] overflow-y-auto">
                {loadingInbox && conversations.length === 0 ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#6C808F]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isRtl ? 'جاري التحميل...' : 'Loading...'}</span>
                  </div>
                ) : conversations.length === 0 ? (
                  <div className="py-12 text-center space-y-2 px-4">
                    <MessageCircle className="w-9 h-9 text-[#9FB4C2] mx-auto" />
                    <p className="text-sm text-[#6C808F]">
                      {isRtl ? 'لا توجد محادثات مطابقة.' : 'No matching conversations.'}
                    </p>
                  </div>
                ) : (
                  conversations.map((conv) => {
                    const badge = STATUS_BADGE[conv.status];
                    const selected = conv.conversationId === activeConvId;
                    return (
                      <button
                        key={conv.conversationId}
                        type="button"
                        onClick={() => handleSelectConv(conv)}
                        className={`w-full text-start p-4 transition-colors space-y-1.5 ${
                          selected ? 'bg-[#E8F2F6]' : 'hover:bg-[#F7FAFC]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#1E3140] truncate">
                            {conv.customerName || (isRtl ? 'زائر الصيدلية' : 'Visitor')}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {conv.unreadForAdmin > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-[#9E424F] text-white text-[11px] font-bold tabular-nums">
                                {conv.unreadForAdmin}
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${badge.cls}`}
                            >
                              {isRtl ? badge.ar : badge.en}
                            </span>
                          </div>
                        </div>

                        {conv.customerId && (
                          <p
                            dir="ltr"
                            className="inline-block px-1.5 py-0.5 rounded bg-[#F0F5F9] text-[#536878] text-[10px] font-mono"
                          >
                            {conv.customerId}
                          </p>
                        )}

                        <p className="text-xs text-[#354B5C] truncate">
                          {conv.lastMessagePreview ||
                            (isRtl ? 'لا توجد رسائل بعد.' : 'No messages yet.')}
                        </p>
                        <p className="text-[10px] text-[#879AA8] tabular-nums">
                          {formatTime(conv.lastMessageAt || conv.createdAt, locale)}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <>
              <div className="p-3.5 border-b border-[#DCE7EE]">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#879AA8] absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder={
                      isRtl ? 'ابحث باسم المستخدم أو معرف العميل...' : 'Search customer accounts...'
                    }
                    className="w-full min-h-[42px] ps-9 pe-3 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
                  />
                </div>
              </div>

              {customersError && (
                <div className="m-3 p-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-semibold">
                  {customersError}
                </div>
              )}

              <div className="divide-y divide-[#EDF3F7] max-h-[65vh] overflow-y-auto">
                {loadingCustomers && customers.length === 0 ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#6C808F]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isRtl ? 'جاري تحميل الحسابات...' : 'Loading accounts...'}</span>
                  </div>
                ) : customers.length === 0 ? (
                  <div className="py-12 text-center space-y-2 px-4">
                    <Users className="w-9 h-9 text-[#9FB4C2] mx-auto" />
                    <p className="text-sm text-[#6C808F]">
                      {isRtl ? 'لا توجد حسابات عملاء مسجلة بعد.' : 'No customer accounts yet.'}
                    </p>
                  </div>
                ) : (
                  customers.map((cust) => (
                    <div
                      key={cust.customerId}
                      className="p-4 hover:bg-[#F7FAFC] transition-colors space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#1E3140] truncate">
                          {cust.username || (isRtl ? 'زائر الصيدلية' : 'Visitor')}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {cust.unreadForAdmin > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-[#9E424F] text-white text-[10px] font-bold tabular-nums">
                              {cust.unreadForAdmin}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-[#E8F2F6] text-[#1D6F8A] text-[10px] font-bold tabular-nums">
                            {cust.conversationCount} {isRtl ? 'محادثة' : 'chats'}
                          </span>
                        </div>
                      </div>
                      <p dir="ltr" className="text-[11px] text-[#536878] font-mono text-end">
                        {cust.customerId}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <p className="text-[10px] text-[#879AA8] tabular-nums">
                          {isRtl ? 'آخر نشاط: ' : 'Last seen: '}
                          {formatTime(cust.lastMessageAt || cust.lastSeenAt || cust.createdAt, locale)}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openCustomerProfile(cust.customerId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1D6F8A] text-white text-[11px] font-bold"
                          >
                            <UserCircle2 className="w-3.5 h-3.5" />
                            <span>ملف العميل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectCustomerAccount(cust)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EDF5F9] text-[#1D6F8A] text-[11px] font-bold"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>المحادثات</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {/* Active Conversation Panel */}
        <section
          className={`lg:col-span-7 bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden flex flex-col min-h-[420px] ${
            activeConvId ? 'block' : 'hidden lg:flex'
          }`}
        >
          {!activeConvId || !activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-[#6C808F] gap-2">
              <MessageCircle className="w-10 h-10 text-[#9FB4C2]" />
              <p className="text-sm font-semibold">
                {isRtl
                  ? 'اختر محادثة أو حساب عميل من القائمة لعرض الرسائل والرد.'
                  : 'Select a conversation to reply.'}
              </p>
            </div>
          ) : (
            <>
              <div className="p-3.5 sm:p-4 border-b border-[#DCE7EE] bg-[#FBFDFF] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => setActiveConvId(null)}
                      className="lg:hidden min-h-[42px] min-w-[42px] rounded-xl bg-[#F0F5F9] text-[#1E3140] inline-flex items-center justify-center"
                      aria-label={isRtl ? 'العودة للقائمة' : 'Back to inbox'}
                    >
                      <ArrowRight className={`w-4 h-4 ${isRtl ? '' : 'rotate-180'}`} />
                    </button>
                    <div className="min-w-0">
                      <h2 className="text-sm font-extrabold text-[#1E3140] truncate">
                        {activeConv.customerName || (isRtl ? 'زائر الصيدلية' : 'Visitor')}
                      </h2>
                      <div className="flex items-center gap-2 flex-wrap">
                        {activeConv.customerId && (
                          <span
                            dir="ltr"
                            className="text-[11px] font-mono text-[#1D6F8A] bg-[#E8F2F6] px-1.5 py-0.5 rounded"
                          >
                            {activeConv.customerId}
                          </span>
                        )}
                        {activeConv.customerPhone && (
                          <span dir="ltr" className="text-xs text-[#6C808F] tabular-nums">
                            {activeConv.customerPhone}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-bold ${
                      STATUS_BADGE[activeConv.status].cls
                    }`}
                  >
                    {isRtl ? STATUS_BADGE[activeConv.status].ar : STATUS_BADGE[activeConv.status].en}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleMarkRead()}
                    className="min-h-[38px] px-3 rounded-xl bg-[#EFF5F9] text-[#1D6F8A] text-xs font-bold inline-flex items-center gap-1 btn-press"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'تحديد كمقروء' : 'Mark Read'}</span>
                  </button>
                  {activeConv.customerId && (
                    <button
                      type="button"
                      onClick={() => void openCustomerProfile(activeConv.customerId!)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#E8F2F6] text-[#1D6F8A] text-xs font-bold inline-flex items-center gap-1 btn-press"
                    >
                      <UserCircle2 className="w-3.5 h-3.5" />
                      <span>{isRtl ? 'ملف العميل والطلبات' : 'Customer Profile'}</span>
                    </button>
                  )}
                  {activeConv.status !== 'closed' ? (
                    <button
                      type="button"
                      disabled={statusBusy}
                      onClick={() => void handleStatusChange('closed')}
                      className="min-h-[38px] px-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-bold disabled:opacity-50 btn-press"
                    >
                      {isRtl ? 'إغلاق المحادثة' : 'Close'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={statusBusy}
                      onClick={() => void handleStatusChange('open')}
                      className="min-h-[38px] px-3 rounded-xl bg-[#E6F4EF] text-[#1E6652] text-xs font-bold disabled:opacity-50 btn-press"
                    >
                      {isRtl ? 'إعادة فتح المحادثة' : 'Reopen'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void loadThread(activeConvId)}
                    className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F0F5F9] text-[#354B5C] inline-flex items-center justify-center btn-press"
                    aria-label={isRtl ? 'تحديث' : 'Refresh'}
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingMsgs ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 p-4 space-y-3 min-h-[280px] max-h-[55vh] overflow-y-auto bg-[#F5F9FC]">
                {hasMore && (
                  <div className="text-center">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={() =>
                        void loadThread(activeConvId, {older: true, before: nextBefore})
                      }
                      className="min-h-[36px] px-4 rounded-xl bg-white border border-[#DCE7EE] text-xs font-bold text-[#1D6F8A] inline-flex items-center gap-1.5"
                    >
                      {loadingOlder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{isRtl ? 'تحميل رسائل أقدم' : 'Load older messages'}</span>
                    </button>
                  </div>
                )}

                {loadingMsgs && messages.length === 0 ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#6C808F]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isRtl ? 'جاري تحميل الرسائل...' : 'Loading messages...'}</span>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isPharmacist = msg.senderType === 'pharmacist';
                    return (
                      <div
                        key={msg.messageId}
                        className={`flex ${isPharmacist ? 'justify-start' : 'justify-end'}`}
                      >
                        <div
                          className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words shadow-xs ${
                            isPharmacist
                              ? 'bg-[#267E66] text-white rounded-se-sm'
                              : 'bg-white text-[#1E3140] border border-[#DCE7EE] rounded-ss-sm'
                          }`}
                        >
                          <p className="text-[10px] font-bold opacity-80 mb-0.5">
                            {isPharmacist
                              ? isRtl
                                ? 'الصيدلي (أنت)'
                                : 'Pharmacist'
                              : activeConv.customerName}
                          </p>

                          {msg.messageText && (
                            <p className="whitespace-pre-wrap">{msg.messageText}</p>
                          )}

                          {msg.attachment && (
                            <ChatAttachmentCard
                              attachment={msg.attachment}
                              locale={locale}
                              currency={currency}
                              isDarkBubble={isPharmacist}
                              onNavigate={navigateCustomer}
                            />
                          )}

                          {isPharmacist && msg.whatsappAction && (
                            <ChatWhatsAppActionButton
                              action={msg.whatsappAction}
                              whatsappNumber={settings.whatsapp}
                              locale={locale}
                            />
                          )}

                          <div
                            className={`mt-1.5 flex items-center gap-1 text-[10px] tabular-nums ${
                              isPharmacist ? 'text-white/75' : 'text-[#879AA8]'
                            }`}
                          >
                            <span>{formatTime(msg.createdAt, locale)}</span>
                            {isPharmacist &&
                              (msg.readAt ? (
                                <CheckCheck className="w-3.5 h-3.5" />
                              ) : (
                                <Check className="w-3 h-3" />
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Pharmacist Composer */}
              <form
                onSubmit={(e) => void handleSendReply(e)}
                className="p-3 border-t border-[#DCE7EE] bg-white space-y-2"
              >
                {(pendingAttachment || pendingWaAction) && (
                  <div className="flex flex-wrap gap-2">
                    {pendingAttachment && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#EDF5F9] border border-[#CFE0EA] text-xs font-bold text-[#1E3140]">
                        {pendingAttachment.ref.type === 'product' ? (
                          <Package className="w-3.5 h-3.5 text-[#1D6F8A]" />
                        ) : (
                          <Tag className="w-3.5 h-3.5 text-[#8C5B12]" />
                        )}
                        <span className="max-w-[180px] truncate">{pendingAttachment.name}</span>
                        <button
                          type="button"
                          onClick={() => setPendingAttachment(null)}
                          className="p-0.5 hover:bg-white rounded"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    {pendingWaAction && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#E6F8EE] border border-[#BFE8CF] text-xs font-bold text-[#166534]">
                        <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
                        <span className="max-w-[200px] truncate">
                          {pendingWaAction.label || WA_PURPOSE_PRESETS[pendingWaAction.purpose].labelAr}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingWaAction(null)}
                          className="p-0.5 hover:bg-white rounded"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setPickerMode('product')}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#EFF5F9] hover:bg-[#E1ECF4] text-[#1D6F8A] text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'إرفاق منتج' : 'Product'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerMode('offer')}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#FDF4E6] hover:bg-[#F9E9CE] text-[#8C5B12] text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'إرفاق عرض' : 'Offer'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenWaModal}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#E6F8EE] hover:bg-[#D4F3E1] text-[#166534] text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
                    <span>{isRtl ? 'زر واتساب' : 'WhatsApp Button'}</span>
                  </button>
                </div>

                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={isRtl ? 'اكتب رد الصيدلي هنا...' : 'Write your reply...'}
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm resize-none"
                  />
                  <button
                    type="submit"
                    disabled={
                      sending || (!replyText.trim() && !pendingAttachment && !pendingWaAction)
                    }
                    className="min-h-[48px] min-w-[48px] px-4 rounded-xl bg-[#267E66] hover:bg-[#1E6652] disabled:opacity-50 text-white font-bold inline-flex items-center justify-center gap-1.5 btn-press shrink-0"
                    aria-label={isRtl ? 'إرسال الرد' : 'Send reply'}
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      {/* Product / Offer Attachment Picker */}
      {pickerMode && (
        <ChatAttachmentPickerModal
          mode={pickerMode}
          products={products}
          offers={offers}
          promotions={promotions}
          promoCarouselItems={promoCarouselItems}
          locale={locale}
          currency={currency}
          onClose={() => setPickerMode(null)}
          onSelect={(ref, name) => {
            setPendingAttachment({ref, name});
            setPickerMode(null);
          }}
        />
      )}

      {/* Pharmacist-Only WhatsApp Action Builder Modal */}
      {waModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2433]/45 flex items-center justify-center p-4"
          onClick={() => setWaModalOpen(false)}
        >
          <form
            onSubmit={handleConfirmWaAction}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-[#DCE7EE] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#1E3140]">
                {isRtl ? 'إدراج زر واتساب للعميل' : 'Insert WhatsApp Action Button'}
              </h3>
              <button
                type="button"
                onClick={() => setWaModalOpen(false)}
                className="p-1 rounded-lg bg-[#F0F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!hasWhatsAppConfigured && (
              <div className="p-3 rounded-xl bg-[#FDF4E6] border border-[#EEDAB6] text-[#7D4B10] text-xs font-semibold">
                {isRtl
                  ? 'تنبيه: رقم واتساب الصيدلية غير مهيأ حالياً في الإعدادات. يمكنك حفظ الزر لكنه لن يفتح رابطاً حتى يتم ضبط الرقم.'
                  : 'Warning: Pharmacy WhatsApp number is not configured in Settings yet.'}
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(WA_PURPOSE_PRESETS) as ChatWhatsAppActionPurpose[]).map((key) => {
                const preset = WA_PURPOSE_PRESETS[key];
                const Icon = preset.Icon;
                const active = waPurpose === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleWaPurposeChange(key)}
                    className={`p-2.5 rounded-xl border text-[11px] font-bold flex flex-col items-center gap-1 transition-colors ${
                      active
                        ? 'bg-[#E6F8EE] border-[#25D366] text-[#166534]'
                        : 'bg-[#F7FAFC] border-[#DCE7EE] text-[#536878]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-center leading-tight">{preset.titleAr}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#354B5C] mb-1">
                {isRtl ? 'نص الزر' : 'Button label'}
              </label>
              <input
                type="text"
                maxLength={80}
                value={waLabel}
                onChange={(e) => setWaLabel(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#354B5C] mb-1">
                {isRtl ? 'الرسالة الجاهزة في واتساب' : 'Prepared WhatsApp message'}
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm resize-none"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[#25D366] hover:bg-[#1EBE5B] text-white text-xs font-extrabold"
              >
                {isRtl ? 'إرفاق الزر مع الرد' : 'Attach button'}
              </button>
              <button
                type="button"
                onClick={() => setWaModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl bg-[#F0F5F9] text-[#354B5C] text-xs font-bold"
              >
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Complete Admin Customer Profile Modal */}
      {profileCustomerId && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2433]/50 flex items-center justify-center p-4"
          onClick={() => setProfileCustomerId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-[#DCE7EE] shadow-xl p-5 space-y-5"
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#DCE7EE]">
              <div>
                <h3 className="text-base font-extrabold text-[#1E3140]">ملف العميل الشامل</h3>
                <p dir="ltr" className="text-xs font-mono text-[#1D6F8A] mt-0.5">{profileCustomerId}</p>
              </div>
              <button
                type="button"
                onClick={() => setProfileCustomerId(null)}
                className="p-1.5 rounded-lg bg-[#F0F5F9] hover:bg-[#E2EBF0]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingProfile ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#6C808F]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري تحميل بيانات العميل...</span>
              </div>
            ) : !customerProfileData ? (
              <p className="text-xs text-[#6C808F] py-6 text-center">تعذّر العثور على بيانات هذا العميل.</p>
            ) : (
              <>
                {/* Account & Gift Points KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE]">
                    <p className="text-[10px] font-bold text-[#6C808F]">اسم المستخدم</p>
                    <p className="text-sm font-extrabold text-[#1E3140] truncate mt-0.5">
                      {customerProfileData.customer.username}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#E6F4EF] border border-[#C6E4D9]">
                    <p className="text-[10px] font-bold text-[#1E6652]">رصيد نقاط الهدايا</p>
                    <p className="text-lg font-extrabold text-[#1E6652] tabular-nums">
                      {customerProfileData.giftPoints.balance}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#EDF5F9] border border-[#CFE0EA]">
                    <p className="text-[10px] font-bold text-[#1D6F8A]">إجمالي الطلبات</p>
                    <p className="text-lg font-extrabold text-[#1D6F8A] tabular-nums">
                      {customerProfileData.orders.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBEFF1] border border-[#F0D5DA]">
                    <p className="text-[10px] font-bold text-[#9E424F]">نقاط مرفوضة</p>
                    <p className="text-lg font-extrabold text-[#9E424F] tabular-nums">
                      {customerProfileData.giftPoints.totalRefused}
                    </p>
                  </div>
                </div>

                {/* Orders History & Status/Gift Points Actions */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-extrabold text-[#1E3140]">
                    طلبات العميل ({customerProfileData.orders.length})
                  </h4>
                  {customerProfileData.orders.length === 0 ? (
                    <p className="text-xs text-[#6C808F]">لا توجد طلبات مرتبطة بهذا الحساب بعد.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {customerProfileData.orders.map((ord) => (
                        <div key={ord.id} className="p-3 rounded-xl border border-[#DCE7EE] bg-[#FBFDFF] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-mono text-xs font-extrabold text-[#1D6F8A]">
                                {ord.orderNumber}
                              </span>
                              <span className="text-[10px] text-[#6C808F] ms-2">
                                {formatTime(ord.createdAt, locale)}
                              </span>
                            </div>
                            <select
                              disabled={profileBusyKey === `order:${ord.id}`}
                              value={ord.status}
                              onChange={(e) =>
                                void handleProfileOrderStatus(ord.id, e.target.value as OrderStatus)
                              }
                              className={`text-[11px] font-bold px-2 py-1 rounded-lg border ${ORDER_STATUS_META[ord.status]?.bgClass || ''} ${ORDER_STATUS_META[ord.status]?.textClass || ''}`}
                            >
                              {(['new', 'awaiting_confirmation', 'preparing', 'confirmed', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
                                <option key={s} value={s} className="bg-white text-[#1E3140]">
                                  {ORDER_STATUS_META[s].labelAr}
                                </option>
                              ))}
                            </select>
                          </div>

                          {ord.items.map((it) => {
                            const decided = customerProfileData.giftPoints.records.find(
                              (r) => r.orderId === ord.id && r.sourceType === 'product' && r.sourceId === it.productId,
                            );
                            const gpKey = `gp:${ord.id}:${it.productId}`;
                            return (
                              <div key={it.productId} className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-[#EDF3F7]">
                                <span>{it.nameAr} × {it.quantity}</span>
                                {ord.status === 'delivered' ? (
                                  decided ? (
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${decided.approvalStatus === 'approved' ? 'bg-[#E6F4EF] text-[#1E6652]' : 'bg-[#FBEFF1] text-[#9E424F]'}`}>
                                      {decided.approvalStatus === 'approved' ? `معتمد (+${decided.points})` : 'مرفوض'}
                                    </span>
                                  ) : (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={profileBusyKey === gpKey}
                                        onClick={() => void handleProfileGiftDecision(ord.id, it.productId, 'approved')}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#E6F4EF] text-[#1E6652] text-[10px] font-bold"
                                      >
                                        <CheckCircle2 className="w-3 h-3" />
                                        <span>موافقة</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={profileBusyKey === gpKey}
                                        onClick={() => void handleProfileGiftDecision(ord.id, it.productId, 'refused')}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#FBEFF1] text-[#9E424F] text-[10px] font-bold"
                                      >
                                        <XCircle className="w-3 h-3" />
                                        <span>رفض</span>
                                      </button>
                                    </div>
                                  )
                                ) : (
                                  <span className="text-[10px] text-[#879AA8]">تُتاح نقاط الهدايا بعد التسليم</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Auditable Gift Points Ledger */}
                <div className="space-y-2">
                  <h4 className="text-xs font-extrabold text-[#1E3140] inline-flex items-center gap-1">
                    <Gift className="w-3.5 h-3.5 text-[#267E66]" />
                    <span>سجل نقاط الهدايا ({customerProfileData.giftPoints.records.length})</span>
                  </h4>
                  {customerProfileData.giftPoints.records.length === 0 ? (
                    <p className="text-xs text-[#6C808F]">لا توجد حركات مسجلة في سجل نقاط الهدايا.</p>
                  ) : (
                    <div className="divide-y divide-[#EDF3F7] border border-[#DCE7EE] rounded-xl overflow-hidden">
                      {customerProfileData.giftPoints.records.map((rec) => (
                        <div key={rec.entryId} className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-white">
                          <div>
                            <p className="font-bold text-[#1E3140]">{rec.sourceName}</p>
                            <p className="text-[10px] text-[#6C808F]">
                              طلب {rec.orderId} · {formatTime(rec.decidedAt || rec.createdAt, locale)}
                            </p>
                          </div>
                          <span className={`px-2 py-0.5 rounded font-bold tabular-nums ${rec.approvalStatus === 'approved' ? 'bg-[#E6F4EF] text-[#1E6652]' : 'bg-[#FBEFF1] text-[#9E424F]'}`}>
                            {rec.approvalStatus === 'approved' ? `+${rec.points}` : 'رفض العميل'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Conversations Quick Jump */}
                <div className="space-y-2">
                  <h4 className="text-xs font-extrabold text-[#1E3140]">
                    المحادثات ({customerProfileData.conversations.length})
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {customerProfileData.conversations.map((conv) => (
                      <button
                        key={conv.conversationId}
                        type="button"
                        onClick={() => {
                          setProfileCustomerId(null);
                          setCustomerIdFilter(customerProfileData.customer.customerId);
                          setSidebarTab('conversations');
                          handleSelectConv(conv);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#EDF5F9] hover:bg-[#DCECF3] text-[#1D6F8A] text-xs font-bold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span className="truncate max-w-[180px]">
                          {conv.lastMessagePreview || 'فتح المحادثة'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
