import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  createCustomerConversation,
  fetchCustomerMessages,
  formatRecoveryCode,
  generateClientMessageId,
  getBrowserNotificationStatus,
  loadSavedChatSessions,
  lookupCustomerConversations,
  markCustomerConversationRead,
  recoverCustomerConversation,
  removeChatSessionPointer,
  requestBrowserNotificationPermission,
  saveChatSessionPointer,
  sendCustomerChatMessage,
  showBrowserChatNotification,
} from '../../services/chatApi';
import type {
  ChatConversation,
  ChatMessage,
  ChatSessionPointer,
} from '../../types/pharmacy';

const STATUS_BADGES = {
  pending: {
    ar: 'بانتظار رد الصيدلي',
    en: 'Waiting for pharmacist',
    cls: 'bg-[#FDF4E6] text-[#8C5B12] border-[#EEDAB6]',
  },
  open: {
    ar: 'تم الرد / مفتوحة',
    en: 'Replied / Open',
    cls: 'bg-[#E6F4EF] text-[#1E6652] border-[#CBE5DB]',
  },
  closed: {
    ar: 'مغلقة',
    en: 'Closed',
    cls: 'bg-[#EEF2F6] text-[#536878] border-[#D4DEE6]',
  },
} as const;

function formatUtcTime(iso: string, locale: 'ar' | 'en'): string {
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

export function ChatPage() {
  const {locale, settings, customerProfile, notify} = usePharmacy();
  const isRtl = locale === 'ar';

  const [sessions, setSessions] = useState<ChatSessionPointer[]>(() =>
    loadSavedChatSessions(),
  );
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [view, setView] = useState<'list' | 'new' | 'recover' | 'thread'>(() =>
    loadSavedChatSessions().length > 0 ? 'list' : 'new',
  );
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);

  // New conversation form
  const [name, setName] = useState(
    customerProfile.loggedIn && customerProfile.name !== 'عميل تجريبي'
      ? customerProfile.name
      : '',
  );
  const [phone, setPhone] = useState(customerProfile.phone || '');
  const [initialMessage, setInitialMessage] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const createClientMsgIdRef = useRef<string>(generateClientMessageId());

  // Recovery form
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recovering, setRecovering] = useState(false);
  const [recoverError, setRecoverError] = useState<string | null>(null);

  // Composer
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const pendingClientMsgIdRef = useRef<string>(generateClientMessageId());

  // Recovery copy banner
  const [copiedCode, setCopiedCode] = useState(false);
  const [notifPermission, setNotifPermission] = useState(() =>
    getBrowserNotificationStatus(),
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastUnreadRef = useRef<Record<string, number>>({});
  const pollFailuresRef = useRef(0);

  const activeSession = activeConvId
    ? sessions.find((s) => s.conversationId === activeConvId) || null
    : null;

  const refreshConversationList = useCallback(
    async (pointerList?: ChatSessionPointer[]) => {
      const target = pointerList ?? sessions;
      if (target.length === 0) {
        setConversations([]);
        setListError(null);
        return;
      }
      setLoadingList(true);
      setListError(null);
      try {
        const fetched = await lookupCustomerConversations(
          target.map((s) => ({
            conversationId: s.conversationId,
            accessToken: s.accessToken,
          })),
        );
        setConversations(fetched);
      } catch (err) {
        setListError(
          err instanceof Error
            ? err.message
            : isRtl
            ? 'تعذّر تحميل المحادثات حالياً.'
            : 'Unable to load conversations right now.',
        );
      } finally {
        setLoadingList(false);
      }
    },
    [sessions, isRtl],
  );

  useEffect(() => {
    void refreshConversationList(sessions);
    // Only on initial mount or when session count changes explicitly via actions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadMessages = useCallback(
    async (
      convId: string,
      token: string,
      opts?: {silent?: boolean; older?: boolean; before?: string | null},
    ) => {
      if (opts?.older) setLoadingOlder(true);
      else if (!opts?.silent) setLoadingMessages(true);
      if (!opts?.silent) setThreadError(null);

      try {
        const page = await fetchCustomerMessages(convId, token, {
          limit: 30,
          before: opts?.older ? opts.before : undefined,
        });
        pollFailuresRef.current = 0;

        setActiveConv(page.conversation);
        setConversations((prev) => {
          const exists = prev.some(
            (c) => c.conversationId === page.conversation.conversationId,
          );
          if (!exists) return [page.conversation, ...prev];
          return prev.map((c) =>
            c.conversationId === page.conversation.conversationId
              ? page.conversation
              : c,
          );
        });

        const prevUnread = lastUnreadRef.current[convId] || 0;
        if (
          opts?.silent &&
          page.conversation.unreadForCustomer > prevUnread &&
          document.visibilityState === 'hidden'
        ) {
          showBrowserChatNotification(
            isRtl ? 'رد جديد من الصيدلي' : 'New pharmacist reply',
            page.conversation.lastMessagePreview ||
              (isRtl ? 'لديك رسالة جديدة.' : 'You have a new message.'),
          );
        }
        lastUnreadRef.current[convId] = page.conversation.unreadForCustomer;

        if (opts?.older) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.messageId));
            const prepended = page.messages.filter((m) => !seen.has(m.messageId));
            return [...prepended, ...prev];
          });
          setHasMore(page.hasMore);
          setNextBefore(page.nextBefore);
        } else {
          setMessages((prev) => {
            // Preserve already-loaded older messages when polling latest page
            const incomingIds = new Set(page.messages.map((m) => m.messageId));
            const keptOlder = prev.filter((m) => !incomingIds.has(m.messageId));
            const merged = [...keptOlder, ...page.messages];
            merged.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            return merged;
          });
          if (!opts?.silent) {
            setHasMore(page.hasMore);
            setNextBefore(page.nextBefore);
            setTimeout(
              () => messagesEndRef.current?.scrollIntoView({behavior: 'smooth'}),
              80,
            );
          }
        }

        // Automatically mark pharmacist replies as read when customer is viewing thread
        if (
          page.conversation.unreadForCustomer > 0 &&
          document.visibilityState === 'visible'
        ) {
          void markCustomerConversationRead(convId, token).catch(() => {
            // Non-fatal
          });
        }
      } catch (err) {
        pollFailuresRef.current += 1;
        if (!opts?.silent) {
          setThreadError(
            err instanceof Error
              ? err.message
              : isRtl
              ? 'تعذّر تحميل الرسائل.'
              : 'Failed to load messages.',
          );
        }
      } finally {
        setLoadingMessages(false);
        setLoadingOlder(false);
      }
    },
    [isRtl],
  );

  // Periodic polling while viewing a conversation (pauses when tab is hidden)
  useEffect(() => {
    if (view !== 'thread' || !activeConvId || !activeSession?.accessToken) return;
    let timer: number | undefined;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const backoff = Math.min(4, Math.pow(2, pollFailuresRef.current));
      const delayMs = 10000 * backoff;
      timer = window.setTimeout(() => {
        if (cancelled) return;
        if (document.visibilityState === 'visible') {
          void loadMessages(activeConvId, activeSession.accessToken, {
            silent: true,
          }).finally(scheduleNext);
        } else {
          scheduleNext();
        }
      }, delayMs);
    };
    scheduleNext();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadMessages(activeConvId, activeSession.accessToken, {silent: true});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [view, activeConvId, activeSession?.accessToken, loadMessages]);

  const openConversation = (convId: string) => {
    const sess = sessions.find((s) => s.conversationId === convId);
    if (!sess) return;
    setActiveConvId(convId);
    const known = conversations.find((c) => c.conversationId === convId) || null;
    setActiveConv(known);
    setMessages([]);
    setHasMore(false);
    setNextBefore(null);
    setSendError(null);
    setView('thread');
    void loadMessages(convId, sess.accessToken);
  };

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (name.trim().length < 2) {
      setCreateError(
        isRtl ? 'يرجى إدخال الاسم الكامل (حرفان على الأقل).' : 'Please enter your name.',
      );
      return;
    }
    if (phone.trim().length < 6) {
      setCreateError(
        isRtl ? 'يرجى إدخال رقم هاتف صحيح.' : 'Please enter a valid phone number.',
      );
      return;
    }
    setCreating(true);
    try {
      const res = await createCustomerConversation({
        customerName: name.trim(),
        customerPhone: phone.trim(),
        initialMessage: initialMessage.trim() || undefined,
        clientMessageId: initialMessage.trim()
          ? createClientMsgIdRef.current
          : undefined,
      });
      createClientMsgIdRef.current = generateClientMessageId();
      const updated = saveChatSessionPointer({
        conversationId: res.conversation.conversationId,
        accessToken: res.accessToken,
        customerName: res.conversation.customerName,
        savedAt: new Date().toISOString(),
      });
      setSessions(updated);
      setConversations((prev) => [
        res.conversation,
        ...prev.filter(
          (c) => c.conversationId !== res.conversation.conversationId,
        ),
      ]);
      setActiveConvId(res.conversation.conversationId);
      setActiveConv(res.conversation);
      setMessages(res.initialMessage ? [res.initialMessage] : []);
      setInitialMessage('');
      setHasMore(false);
      setNextBefore(null);
      setView('thread');
      notify(
        isRtl
          ? 'تم بدء المحادثة وحفظها بأمان. احتفظ برمز الاستعادة للوصول إليها من أي جهاز.'
          : 'Conversation started safely. Save your recovery code for cross-device access.',
        'success',
      );
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'تعذّر بدء المحادثة الآن.'
          : 'Unable to start conversation.',
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRecoverConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoverError(null);
    const trimmed = recoveryInput.trim();
    if (!trimmed.includes('.')) {
      setRecoverError(
        isRtl
          ? 'صيغة رمز الاستعادة غير صحيحة. يجب أن يبدأ بمعرف المحادثة متبوعاً بنقطة والرمز السري.'
          : 'Invalid recovery code format.',
      );
      return;
    }
    setRecovering(true);
    try {
      const res = await recoverCustomerConversation(trimmed);
      const updated = saveChatSessionPointer({
        conversationId: res.conversation.conversationId,
        accessToken: res.accessToken,
        customerName: res.conversation.customerName,
        savedAt: new Date().toISOString(),
      });
      setSessions(updated);
      setConversations((prev) => [
        res.conversation,
        ...prev.filter(
          (c) => c.conversationId !== res.conversation.conversationId,
        ),
      ]);
      setRecoveryInput('');
      setActiveConvId(res.conversation.conversationId);
      setActiveConv(res.conversation);
      setView('thread');
      void loadMessages(res.conversation.conversationId, res.accessToken);
      notify(
        isRtl ? 'تمت استعادة المحادثة بنجاح!' : 'Conversation recovered successfully!',
        'success',
      );
    } catch (err) {
      setRecoverError(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'تعذّر التحقق من رمز الاستعادة.'
          : 'Could not verify recovery code.',
      );
    } finally {
      setRecovering(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || !activeSession?.accessToken) return;
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await sendCustomerChatMessage(
        activeConvId,
        activeSession.accessToken,
        {
          messageText: text,
          clientMessageId: pendingClientMsgIdRef.current,
        },
      );
      // Only rotate idempotency key after server accepts the message.
      pendingClientMsgIdRef.current = generateClientMessageId();
      setDraft('');
      setActiveConv(res.conversation);
      setConversations((prev) =>
        prev.map((c) =>
          c.conversationId === res.conversation.conversationId
            ? res.conversation
            : c,
        ),
      );
      setMessages((prev) => {
        if (prev.some((m) => m.messageId === res.message.messageId)) return prev;
        return [...prev, res.message];
      });
      setTimeout(
        () => messagesEndRef.current?.scrollIntoView({behavior: 'smooth'}),
        60,
      );
    } catch (err) {
      setSendError(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'لم يتم إرسال الرسالة. يمكنك إعادة المحاولة بأمان دون تكرار.'
          : 'Message not sent. You can safely retry without duplicating it.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleCopyRecoveryCode = async () => {
    if (!activeConvId || !activeSession?.accessToken) return;
    const code = formatRecoveryCode(activeConvId, activeSession.accessToken);
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      notify(
        isRtl
          ? 'تم نسخ رمز الاستعادة السري. احفظه في مكان آمن.'
          : 'Secret recovery code copied.',
        'success',
      );
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      notify(
        isRtl ? 'تعذّر النسخ التلقائي. انسخ الرمز يدوياً.' : 'Please copy the code manually.',
        'warning',
      );
    }
  };

  const handleEnableNotifications = async () => {
    const result = await requestBrowserNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      notify(
        isRtl ? 'تم تفعيل تنبيهات المتصفح لردود الصيدلي.' : 'Browser notifications enabled.',
        'success',
      );
    }
  };

  const handleForgetLocalSession = (convId: string) => {
    const next = removeChatSessionPointer(convId);
    setSessions(next);
    setConversations((prev) => prev.filter((c) => c.conversationId !== convId));
    if (activeConvId === convId) {
      setActiveConvId(null);
      setActiveConv(null);
      setMessages([]);
      setView(next.length > 0 ? 'list' : 'new');
    }
  };

  const statusMeta = activeConv ? STATUS_BADGES[activeConv.status] : null;

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#E8F2F6] text-[#1D6F8A] flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-[#1E3140] truncate">
              {isRtl ? 'محادثة الصيدلي' : 'Chat with Pharmacist'}
            </h1>
            <p className="text-xs text-[#6C808F]">
              {isRtl
                ? `جميع الرسائل محفوظة في ${settings.nameAr} ويمكنك المتابعة حتى عند عدم اتصال الصيدلي.`
                : `Messages are stored persistently with ${settings.nameEn}, even when the pharmacist is offline.`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {notifPermission !== 'unsupported' && notifPermission !== 'denied' && (
            <button
              type="button"
              onClick={() => void handleEnableNotifications()}
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 btn-press ${
                notifPermission === 'granted'
                  ? 'bg-[#E6F4EF] border-[#CBE5DB] text-[#1E6652]'
                  : 'bg-[#F7FAFC] border-[#DCE7EE] text-[#354B5C]'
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
                  ? 'تفعيل التنبيهات'
                  : 'Enable alerts'}
              </span>
            </button>
          )}
          {view !== 'new' && (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setView('new');
              }}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-xs font-bold inline-flex items-center gap-1.5 btn-press"
            >
              <Plus className="w-4 h-4" />
              <span>{isRtl ? 'محادثة جديدة' : 'New Chat'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Switch Tabs */}
      {view !== 'thread' && (
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setView('list');
              void refreshConversationList();
            }}
            className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold border transition-colors ${
              view === 'list'
                ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                : 'bg-white text-[#354B5C] border-[#DCE7EE]'
            }`}
          >
            {isRtl ? `محادثاتي (${sessions.length})` : `My Chats (${sessions.length})`}
          </button>
          <button
            type="button"
            onClick={() => setView('new')}
            className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold border transition-colors ${
              view === 'new'
                ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                : 'bg-white text-[#354B5C] border-[#DCE7EE]'
            }`}
          >
            {isRtl ? 'بدء محادثة' : 'Start Chat'}
          </button>
          <button
            type="button"
            onClick={() => setView('recover')}
            className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-bold border transition-colors inline-flex items-center justify-center gap-1 ${
              view === 'recover'
                ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                : 'bg-white text-[#354B5C] border-[#DCE7EE]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{isRtl ? 'استعادة محادثة' : 'Recover'}</span>
          </button>
        </div>
      )}

      {/* VIEW: List saved conversations */}
      {view === 'list' && (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#1E3140]">
              {isRtl ? 'المحادثات المحفوظة على هذا الجهاز' : 'Your Conversations'}
            </h2>
            <button
              type="button"
              onClick={() => void refreshConversationList()}
              disabled={loadingList}
              className="min-h-[40px] px-3 rounded-lg bg-[#F7FAFC] border border-[#DCE7EE] text-xs font-semibold text-[#354B5C] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              <span>{isRtl ? 'تحديث' : 'Refresh'}</span>
            </button>
          </div>

          {listError && (
            <div className="p-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-semibold">
              {listError}
            </div>
          )}

          {sessions.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <MessageCircle className="w-10 h-10 text-[#9FB4C2] mx-auto" />
              <p className="text-sm text-[#6C808F]">
                {isRtl
                  ? 'لا توجد محادثات على هذا الجهاز بعد. ابدأ محادثة جديدة أو استخدم رمز الاستعادة.'
                  : 'No conversations on this device yet.'}
              </p>
            </div>
          ) : loadingList && conversations.length === 0 ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#6C808F]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{isRtl ? 'جاري جلب محادثاتك من الخادم...' : 'Loading conversations...'}</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {conversations.length === 0 && (
                <p className="text-xs text-[#6C808F] bg-[#F7FAFC] p-3 rounded-xl">
                  {isRtl
                    ? 'لم يتم العثور على بيانات المحادثات في الخادم (قد تكون المحادثة قديمة أو الرمز غير مطابق).'
                    : 'No matching conversations returned from the server.'}
                </p>
              )}
              {conversations.map((conv) => {
                const badge = STATUS_BADGES[conv.status];
                return (
                  <button
                    key={conv.conversationId}
                    type="button"
                    onClick={() => openConversation(conv.conversationId)}
                    className="w-full text-start p-4 rounded-xl border border-[#DCE7EE] hover:border-[#1D6F8A] bg-[#FBFDFF] transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#1E3140] truncate">
                        {conv.customerName}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {conv.unreadForCustomer > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#267E66] text-white text-[11px] font-bold tabular-nums">
                            {conv.unreadForCustomer}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${badge.cls}`}
                        >
                          {isRtl ? badge.ar : badge.en}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[#536878] truncate">
                      {conv.lastMessagePreview ||
                        (isRtl ? 'لا توجد رسائل بعد.' : 'No messages yet.')}
                    </p>
                    <p className="text-[11px] text-[#879AA8] tabular-nums">
                      {formatUtcTime(conv.lastMessageAt || conv.createdAt, locale)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW: Start New Conversation */}
      {view === 'new' && (
        <form
          onSubmit={(e) => void handleCreateConversation(e)}
          className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#EDF5F9] text-[#284B63] text-xs leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#1D6F8A] shrink-0 mt-0.5" />
            <span>
              {isRtl
                ? 'خصوصية وأمان: عند بدء المحادثة يتم إنشاء رمز وصول سري فريد يُحفظ مشفّراً على الخادم. لا يمكن لأي شخص آخر الوصول إلى محادثتك باستخدام رقم الهاتف وحده.'
                : 'Privacy: A unique secret access token is generated for your conversation and stored hashed on the server. Nobody can access your chat using your phone number alone.'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-[#354B5C] mb-1.5">
                {isRtl ? 'الاسم الكامل *' : 'Full Name *'}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isRtl ? 'مثال: أحمد علي' : 'Your name'}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#354B5C] mb-1.5">
                {isRtl ? 'رقم الهاتف *' : 'Phone Number *'}
              </label>
              <input
                type="tel"
                dir="ltr"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="091 000 0000"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm text-end"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#354B5C] mb-1.5">
              {isRtl ? 'رسالتك الأولى للصيدلي' : 'First message to pharmacist'}
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={initialMessage}
              onChange={(e) => setInitialMessage(e.target.value)}
              placeholder={
                isRtl
                  ? 'اكتب استفسارك حول الدواء أو المنتج أو الجرعة...'
                  : 'Ask about a medicine, dosage, or product...'
              }
              className="w-full px-3.5 py-3 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm resize-none"
            />
          </div>

          {createError && (
            <div className="p-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-semibold">
              {createError}
            </div>
          )}

          <button
            type="submit"
            disabled={creating}
            className="btn-press w-full min-h-[48px] rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            {creating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isRtl ? 'جاري فتح المحادثة...' : 'Starting...'}</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>{isRtl ? 'بدء المحادثة مع الصيدلي' : 'Start Conversation'}</span>
              </>
            )}
          </button>
        </form>
      )}

      {/* VIEW: Cross-device recovery */}
      {view === 'recover' && (
        <form
          onSubmit={(e) => void handleRecoverConversation(e)}
          className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-[#1E3140]">
              {isRtl ? 'استعادة محادثة من جهاز آخر' : 'Recover Conversation'}
            </h2>
            <p className="text-xs text-[#6C808F] leading-relaxed">
              {isRtl
                ? 'أدخل رمز الاستعادة السري الخاص بمحادثتك (يظهر داخل المحادثة بصيغة معرف.رمز). لا تُقبل أرقام الهواتف وحدها لحماية خصوصيتك.'
                : 'Paste your private conversation recovery code to continue from another device. Phone numbers alone cannot unlock conversations.'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#354B5C] mb-1.5">
              {isRtl ? 'رمز الاستعادة السري' : 'Recovery Code'}
            </label>
            <textarea
              rows={2}
              dir="ltr"
              required
              value={recoveryInput}
              onChange={(e) => setRecoveryInput(e.target.value)}
              placeholder="conv-xxxxxxxxxxxx.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              className="w-full px-3.5 py-3 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs font-mono"
            />
          </div>

          {recoverError && (
            <div className="p-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-semibold">
              {recoverError}
            </div>
          )}

          <button
            type="submit"
            disabled={recovering}
            className="btn-press w-full min-h-[48px] rounded-xl bg-[#267E66] hover:bg-[#1E6652] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            {recovering ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            <span>{isRtl ? 'استعادة وفتح المحادثة' : 'Verify & Restore Chat'}</span>
          </button>
        </form>
      )}

      {/* VIEW: Active Message Thread */}
      {view === 'thread' && activeConvId && activeSession && (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden flex flex-col">
          {/* Thread Header */}
          <div className="p-3.5 sm:p-4 border-b border-[#DCE7EE] flex flex-wrap items-center justify-between gap-2 bg-[#FBFDFF]">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setView('list');
                  void refreshConversationList();
                }}
                className="min-h-[42px] min-w-[42px] rounded-xl bg-[#F0F5F9] text-[#1E3140] inline-flex items-center justify-center btn-press"
                aria-label={isRtl ? 'رجوع' : 'Back'}
              >
                <ArrowRight className={`w-4 h-4 ${isRtl ? '' : 'rotate-180'}`} />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-extrabold text-[#1E3140] truncate">
                    {activeConv?.customerName || activeSession.customerName || (isRtl ? 'محادثة الصيدلي' : 'Chat')}
                  </h2>
                  {statusMeta && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${statusMeta.cls}`}
                    >
                      {isRtl ? statusMeta.ar : statusMeta.en}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#6C808F] font-mono" dir="ltr">
                  {activeConvId}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopyRecoveryCode()}
                className="min-h-[40px] px-2.5 rounded-xl bg-[#EFF5F9] text-[#1D6F8A] text-[11px] font-bold inline-flex items-center gap-1 btn-press"
                title={isRtl ? 'نسخ رمز الاستعادة السري' : 'Copy recovery code'}
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{isRtl ? 'رمز الاستعادة' : 'Recovery'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void loadMessages(activeConvId, activeSession.accessToken)
                }
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F0F5F9] text-[#354B5C] inline-flex items-center justify-center btn-press"
                aria-label={isRtl ? 'تحديث الرسائل' : 'Refresh messages'}
              >
                <RefreshCw
                  className={`w-4 h-4 ${loadingMessages ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          </div>

          {/* Offline / Waiting Status Notice */}
          {activeConv?.status === 'pending' && (
            <div className="px-4 py-2.5 bg-[#FDF4E6] border-b border-[#EEDAB6] text-[#7D4B10] text-xs flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                {isRtl
                  ? 'رسالتك محفوظة وبانتظار رد الصيدلي. يمكنك إرسال رسائل إضافية في أي وقت حتى وإن كان الصيدلي غير متصل.'
                  : 'Your message is saved and waiting for the pharmacist. You can keep sending messages even when offline.'}
              </span>
            </div>
          )}

          {activeConv?.status === 'closed' && (
            <div className="px-4 py-2.5 bg-[#EEF2F6] border-b border-[#D4DEE6] text-[#536878] text-xs">
              {isRtl
                ? 'تم إغلاق هذه المحادثة. إرسال رسالة جديدة سيعيد فتحها تلقائياً للصيدلي.'
                : 'This conversation is closed. Sending a new message will reopen it for the pharmacist.'}
            </div>
          )}

          {/* Messages Feed */}
          <div className="p-4 space-y-3 min-h-[300px] max-h-[58vh] overflow-y-auto bg-[#F5F9FC]">
            {hasMore && (
              <div className="text-center">
                <button
                  type="button"
                  disabled={loadingOlder}
                  onClick={() =>
                    void loadMessages(activeConvId, activeSession.accessToken, {
                      older: true,
                      before: nextBefore,
                    })
                  }
                  className="min-h-[38px] px-4 rounded-xl bg-white border border-[#DCE7EE] text-xs font-bold text-[#1D6F8A] inline-flex items-center gap-1.5"
                >
                  {loadingOlder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isRtl ? 'تحميل رسائل أقدم' : 'Load older messages'}</span>
                </button>
              </div>
            )}

            {threadError && (
              <div className="p-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-semibold">
                {threadError}
              </div>
            )}

            {loadingMessages && messages.length === 0 ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#6C808F]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isRtl ? 'جاري تحميل الرسائل...' : 'Loading messages...'}</span>
              </div>
            ) : messages.length === 0 ? (
              <p className="text-center text-xs text-[#6C808F] py-10">
                {isRtl
                  ? 'لا توجد رسائل بعد. اكتب سؤالك بالأسفل وسيرد عليك الصيدلي.'
                  : 'No messages yet. Write your question below.'}
              </p>
            ) : (
              messages.map((msg) => {
                const isCustomer = msg.senderType === 'customer';
                return (
                  <div
                    key={msg.messageId}
                    className={`flex ${isCustomer ? 'justify-start' : 'justify-end'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs ${
                        isCustomer
                          ? 'bg-[#1D6F8A] text-white rounded-se-sm'
                          : 'bg-white text-[#1E3140] border border-[#DCE7EE] rounded-ss-sm'
                      }`}
                    >
                      <p className="text-[10px] font-bold opacity-80 mb-0.5">
                        {isCustomer
                          ? isRtl
                            ? 'أنت'
                            : 'You'
                          : isRtl
                          ? 'الصيدلي'
                          : 'Pharmacist'}
                      </p>
                      <p>{msg.messageText}</p>
                      <div
                        className={`mt-1 flex items-center gap-1 text-[10px] tabular-nums ${
                          isCustomer ? 'text-white/75' : 'text-[#879AA8]'
                        }`}
                      >
                        <span>{formatUtcTime(msg.createdAt, locale)}</span>
                        {isCustomer &&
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

          {/* Composer */}
          <form
            onSubmit={(e) => void handleSendMessage(e)}
            className="p-3 border-t border-[#DCE7EE] bg-white space-y-2"
          >
            {sendError && (
              <p className="text-xs text-[#9E424F] font-semibold px-1">{sendError}</p>
            )}
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                maxLength={2000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={isRtl ? 'اكتب رسالتك للصيدلي...' : 'Write a message...'}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm resize-none"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="min-h-[48px] min-w-[48px] px-4 rounded-xl bg-[#267E66] hover:bg-[#1E6652] disabled:opacity-50 text-white font-bold inline-flex items-center justify-center gap-1.5 btn-press shrink-0"
                aria-label={isRtl ? 'إرسال' : 'Send'}
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#879AA8] px-1">
              <span>{draft.length}/2000</span>
              <button
                type="button"
                onClick={() => handleForgetLocalSession(activeConvId)}
                className="underline hover:text-[#9E424F]"
              >
                {isRtl ? 'إزالة من هذا الجهاز فقط' : 'Remove from this device'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
