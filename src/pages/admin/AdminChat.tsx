import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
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
import type {
  ChatConversation,
  ChatConversationStatus,
  ChatMessage,
} from '../../types/pharmacy';

const STATUS_BADGE: Record<ChatConversationStatus, {ar: string; en: string; cls: string}> = {
  pending: {ar: 'بانتظار الرد', en: 'Pending', cls: 'bg-[#FDF4E6] text-[#8C5B12] border-[#EEDAB6]'},
  open: {ar: 'مفتوحة', en: 'Open', cls: 'bg-[#E6F4EF] text-[#1E6652] border-[#CBE5DB]'},
  closed: {ar: 'مغلقة', en: 'Closed', cls: 'bg-[#EEF2F6] text-[#536878] border-[#D4DEE6]'},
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
  const {locale, notify} = usePharmacy();
  const isRtl = locale === 'ar';

  const [statusFilter, setStatusFilter] = useState<'all' | ChatConversationStatus>('all');
  const [search, setSearch] = useState('');
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<ChatConversationStatus, number>>({
    open: 0,
    pending: 0,
    closed: 0,
  });
  const [totalUnread, setTotalUnread] = useState(0);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);

  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [replyText, setReplyText] = useState('');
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
    [statusFilter, search, activeConvId, isRtl],
  );

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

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

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId) return;
    const text = replyText.trim();
    if (!text) return;
    setSending(true);
    try {
      const res = await sendAdminChatReply(activeConvId, {
        messageText: text,
        clientMessageId: clientMsgIdRef.current,
      });
      clientMsgIdRef.current = generateClientMessageId();
      setReplyText('');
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
              ? 'جميع المحادثات والرسائل محفوظة في Google Sheets (ConversationsStore / MessagesStore).'
              : 'All conversations are stored persistently in Google Sheets.'}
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
            onClick={() => void loadInbox()}
            disabled={loadingInbox}
            className="min-h-[42px] px-3.5 rounded-xl bg-white border border-[#DCE7EE] text-xs font-bold text-[#354B5C] inline-flex items-center gap-1.5 btn-press"
          >
            <RefreshCw className={`w-4 h-4 ${loadingInbox ? 'animate-spin' : ''}`} />
            <span>{isRtl ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Main Split View (Android stacks cleanly) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Inbox Sidebar */}
        <section
          className={`lg:col-span-5 bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden ${
            activeConvId ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="p-3.5 border-b border-[#DCE7EE] space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#879AA8] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isRtl ? 'ابحث بالاسم أو رقم الهاتف...' : 'Search name or phone...'}
                className="w-full min-h-[44px] ps-9 pe-3 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  {id: 'all', label: isRtl ? 'الكل' : 'All', count: statusCounts.open + statusCounts.pending + statusCounts.closed},
                  {id: 'pending', label: isRtl ? 'بانتظار' : 'Pending', count: statusCounts.pending},
                  {id: 'open', label: isRtl ? 'مفتوحة' : 'Open', count: statusCounts.open},
                  {id: 'closed', label: isRtl ? 'مغلقة' : 'Closed', count: statusCounts.closed},
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[40px] px-1.5 rounded-lg text-[11px] font-bold transition-colors ${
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
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${badge.cls}`}>
                          {isRtl ? badge.ar : badge.en}
                        </span>
                      </div>
                    </div>
                    <p
                      dir={conv.customerPhone ? 'ltr' : undefined}
                      className={`text-[11px] text-[#6C808F] ${conv.customerPhone ? 'text-end tabular-nums' : ''}`}
                    >
                      {conv.customerPhone || (isRtl ? 'محادثة مجهولة (بدون رقم هاتف)' : 'Anonymous (no phone)')}
                    </p>
                    <p className="text-xs text-[#354B5C] truncate">
                      {conv.lastMessagePreview || (isRtl ? 'لا توجد رسائل بعد.' : 'No messages yet.')}
                    </p>
                    <p className="text-[10px] text-[#879AA8] tabular-nums">
                      {formatTime(conv.lastMessageAt || conv.createdAt, locale)}
                    </p>
                  </button>
                );
              })
            )}
          </div>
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
                {isRtl ? 'اختر محادثة من القائمة لعرض الرسائل والرد.' : 'Select a conversation to reply.'}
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
                      <p
                        dir={activeConv.customerPhone ? 'ltr' : undefined}
                        className={`text-xs text-[#6C808F] ${activeConv.customerPhone ? 'text-end tabular-nums' : ''}`}
                      >
                        {activeConv.customerPhone || (isRtl ? 'محادثة مجهولة (بدون رقم هاتف)' : 'Anonymous (no phone)')}
                      </p>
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
                    className="min-h-[40px] px-3 rounded-xl bg-[#EFF5F9] text-[#1D6F8A] text-xs font-bold inline-flex items-center gap-1 btn-press"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'تحديد كمقروء' : 'Mark Read'}</span>
                  </button>
                  {activeConv.status !== 'closed' ? (
                    <button
                      type="button"
                      disabled={statusBusy}
                      onClick={() => void handleStatusChange('closed')}
                      className="min-h-[40px] px-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-bold disabled:opacity-50 btn-press"
                    >
                      {isRtl ? 'إغلاق المحادثة' : 'Close'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={statusBusy}
                      onClick={() => void handleStatusChange('open')}
                      className="min-h-[40px] px-3 rounded-xl bg-[#E6F4EF] text-[#1E6652] text-xs font-bold disabled:opacity-50 btn-press"
                    >
                      {isRtl ? 'إعادة فتح المحادثة' : 'Reopen'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void loadThread(activeConvId)}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F0F5F9] text-[#354B5C] inline-flex items-center justify-center btn-press"
                    aria-label={isRtl ? 'تحديث' : 'Refresh'}
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingMsgs ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              <div className="flex-1 p-4 space-y-3 min-h-[280px] max-h-[55vh] overflow-y-auto bg-[#F5F9FC]">
                {hasMore && (
                  <div className="text-center">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={() =>
                        void loadThread(activeConvId, {older: true, before: nextBefore})
                      }
                      className="min-h-[38px] px-4 rounded-xl bg-white border border-[#DCE7EE] text-xs font-bold text-[#1D6F8A] inline-flex items-center gap-1.5"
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
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs ${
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
                          <p>{msg.messageText}</p>
                          <div
                            className={`mt-1 flex items-center gap-1 text-[10px] tabular-nums ${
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

              <form
                onSubmit={(e) => void handleSendReply(e)}
                className="p-3 border-t border-[#DCE7EE] bg-white space-y-2"
              >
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
                    disabled={sending || !replyText.trim()}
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
    </div>
  );
}
