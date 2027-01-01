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
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Tag,
  UserCircle2,
  X,
} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {
  ChatAttachmentCard,
  ChatAttachmentPickerModal,
  ChatWhatsAppActionButton,
} from '../../components/ChatMessageCard';
import {
  clearChatAccountPointer,
  createCustomerAccount,
  createCustomerConversation,
  fetchCustomerAccount,
  fetchCustomerMessages,
  formatRecoveryCode,
  generateClientMessageId,
  getBrowserNotificationStatus,
  linkLegacyConversationToAccount,
  loadSavedChatAccount,
  loadSavedChatSessions,
  markCustomerConversationRead,
  recoverCustomerAccount,
  removeChatSessionPointer,
  requestBrowserNotificationPermission,
  saveChatAccountPointer,
  sendCustomerChatMessage,
  showBrowserChatNotification,
  updateCustomerAccountUsername,
} from '../../services/chatApi';
import type {
  ChatAccountSessionPointer,
  ChatAttachmentRef,
  ChatConversation,
  ChatCustomerAccount,
  ChatMessage,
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
  const {
    locale,
    settings,
    products,
    offers,
    promotions,
    promoCarouselItems,
    pendingChatAttachment,
    pendingChatDraftText,
    clearPendingChatIntent,
    navigateCustomer,
    notify,
  } = usePharmacy();
  const isRtl = locale === 'ar';
  const currency = isRtl ? settings.currencyAr || 'د.ل' : settings.currencyEn || 'LYD';

  // Permanent customer account state
  const [accountPointer, setAccountPointer] = useState<ChatAccountSessionPointer | null>(null);
  const [account, setAccount] = useState<ChatCustomerAccount | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  // Conversations and active thread state
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [view, setView] = useState<'thread' | 'list' | 'recover'>('thread');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [creatingConv, setCreatingConv] = useState(false);

  // Username editor modal
  const [usernameModalOpen, setUsernameModalOpen] = useState(false);
  const [usernameDraft, setUsernameDraft] = useState('');
  const [savingUsername, setSavingUsername] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);

  // Recovery code modal (for saving/copying account recovery code)
  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Account recovery form (cross-device restore)
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recovering, setRecovering] = useState(false);
  const [recoverError, setRecoverError] = useState<string | null>(null);

  // Composer & attachment picker
  const [draft, setDraft] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<{
    ref: ChatAttachmentRef;
    name: string;
    imageUrl: string;
  } | null>(null);
  const [pickerMode, setPickerMode] = useState<'product' | 'offer' | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const pendingClientMsgIdRef = useRef<string>(generateClientMessageId());

  const [notifPermission, setNotifPermission] = useState(() =>
    getBrowserNotificationStatus(),
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastUnreadRef = useRef<Record<string, number>>({});
  const pollFailuresRef = useRef(0);
  const initStartedRef = useRef(false);

  // Consume navigation intents from Product Details ("اسأل الصيدلي") or Promo Strip ("محادثة الصيدلي")
  useEffect(() => {
    if (!pendingChatAttachment && !pendingChatDraftText) return;
    if (pendingChatAttachment) {
      if (pendingChatAttachment.type === 'product') {
        const prod = products.find((p) => p.id === pendingChatAttachment.id);
        setPendingAttachment({
          ref: pendingChatAttachment,
          name: prod ? (isRtl ? prod.nameAr : prod.nameEn || prod.nameAr) : pendingChatAttachment.id,
          imageUrl: prod?.image || '',
        });
      } else {
        const off = offers.find((o) => o.id === pendingChatAttachment.id);
        setPendingAttachment({
          ref: pendingChatAttachment,
          name: off ? (isRtl ? off.titleAr : off.titleEn || off.titleAr) : pendingChatAttachment.id,
          imageUrl: off?.image || '',
        });
      }
    }
    if (pendingChatDraftText) {
      setDraft(pendingChatDraftText);
    }
    setView('thread');
    clearPendingChatIntent();
  }, [pendingChatAttachment, pendingChatDraftText, clearPendingChatIntent, products, offers, isRtl]);

  const adoptLegacySessionsIfAny = useCallback(
    async (accToken: string): Promise<ChatConversation[]> => {
      const legacy = loadSavedChatSessions();
      if (legacy.length === 0) return [];
      const adopted: ChatConversation[] = [];
      for (const sess of legacy) {
        try {
          const res = await linkLegacyConversationToAccount(
            accToken,
            sess.conversationId,
            sess.accessToken,
          );
          if (res.conversation) adopted.push(res.conversation);
          removeChatSessionPointer(sess.conversationId);
        } catch {
          // Leave untouched if legacy session is gone or belongs elsewhere
        }
      }
      return adopted;
    },
    [],
  );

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

  const bootstrapAccountAndChat = useCallback(async () => {
    setBootstrapping(true);
    setBootstrapError(null);
    try {
      let pointer = loadSavedChatAccount();
      let currentAccount: ChatCustomerAccount | null = null;
      let convs: ChatConversation[] = [];

      if (pointer) {
        try {
          const fetched = await fetchCustomerAccount(pointer.accessToken);
          currentAccount = fetched.customer;
          convs = fetched.conversations || [];
          saveChatAccountPointer({
            customerId: fetched.customer.customerId,
            accessToken: pointer.accessToken,
            username: fetched.customer.username || '',
            savedAt: new Date().toISOString(),
          });
        } catch (err) {
          const status = (err as {status?: number})?.status;
          if (status === 401 || status === 403) {
            clearChatAccountPointer();
            pointer = null;
          } else {
            throw err;
          }
        }
      }

      if (!pointer || !currentAccount) {
        const created = await createCustomerAccount();
        pointer = {
          customerId: created.customer.customerId,
          accessToken: created.accessToken,
          username: created.customer.username || '',
          savedAt: new Date().toISOString(),
        };
        saveChatAccountPointer(pointer);
        currentAccount = created.customer;
        convs = created.conversations || [];
      }

      // Seamlessly adopt any legacy anonymous chats saved on this device
      const adopted = await adoptLegacySessionsIfAny(pointer.accessToken);
      if (adopted.length > 0) {
        const seen = new Set(convs.map((c) => c.conversationId));
        convs = [...adopted.filter((c) => !seen.has(c.conversationId)), ...convs];
        convs.sort((a, b) =>
          String(b.lastMessageAt || b.updatedAt || b.createdAt).localeCompare(
            String(a.lastMessageAt || a.updatedAt || a.createdAt),
          ),
        );
      }

      // Ensure customer immediately lands inside a ready conversation
      if (convs.length === 0) {
        const newConv = await createCustomerConversation({
          accountAccessToken: pointer.accessToken,
        });
        convs = [newConv.conversation];
      }

      setAccountPointer(pointer);
      setAccount(currentAccount);
      setConversations(convs);
      const latest = convs[0];
      setActiveConvId(latest.conversationId);
      setActiveConv(latest);
      setView('thread');
      await loadMessages(latest.conversationId, pointer.accessToken);
    } catch (err) {
      setBootstrapError(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'تعذّر تهيئة حساب المحادثة حالياً. يرجى المحاولة مجدداً.'
          : 'Unable to initialize your chat account right now.',
      );
    } finally {
      setBootstrapping(false);
    }
  }, [adoptLegacySessionsIfAny, loadMessages, isRtl]);

  useEffect(() => {
    if (initStartedRef.current) return;
    initStartedRef.current = true;
    void bootstrapAccountAndChat();
  }, [bootstrapAccountAndChat]);

  const refreshAccountConversations = useCallback(async () => {
    if (!accountPointer) return;
    setLoadingList(true);
    try {
      const fetched = await fetchCustomerAccount(accountPointer.accessToken);
      setAccount(fetched.customer);
      setConversations(fetched.conversations || []);
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'تعذّر تحديث قائمة المحادثات.'
          : 'Failed to refresh conversations.',
        'warning',
      );
    } finally {
      setLoadingList(false);
    }
  }, [accountPointer, isRtl, notify]);

  // Periodic polling while viewing a conversation (pauses when tab hidden)
  useEffect(() => {
    if (view !== 'thread' || !activeConvId || !accountPointer?.accessToken) return;
    let timer: number | undefined;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const backoff = Math.min(4, Math.pow(2, pollFailuresRef.current));
      const delayMs = 10000 * backoff;
      timer = window.setTimeout(() => {
        if (cancelled) return;
        if (document.visibilityState === 'visible') {
          void loadMessages(activeConvId, accountPointer.accessToken, {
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
        void loadMessages(activeConvId, accountPointer.accessToken, {silent: true});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [view, activeConvId, accountPointer?.accessToken, loadMessages]);

  const handleOpenConversation = (conv: ChatConversation) => {
    if (!accountPointer) return;
    setActiveConvId(conv.conversationId);
    setActiveConv(conv);
    setMessages([]);
    setHasMore(false);
    setNextBefore(null);
    setSendError(null);
    setView('thread');
    void loadMessages(conv.conversationId, accountPointer.accessToken);
  };

  const handleCreateNewConversation = async () => {
    if (!accountPointer || creatingConv) return;
    setCreatingConv(true);
    try {
      const res = await createCustomerConversation({
        accountAccessToken: accountPointer.accessToken,
      });
      setConversations((prev) => [
        res.conversation,
        ...prev.filter((c) => c.conversationId !== res.conversation.conversationId),
      ]);
      setActiveConvId(res.conversation.conversationId);
      setActiveConv(res.conversation);
      setMessages(res.initialMessage ? [res.initialMessage] : []);
      setHasMore(false);
      setNextBefore(null);
      setSendError(null);
      setThreadError(null);
      setView('thread');
      notify(
        isRtl ? 'تم فتح محادثة جديدة ضمن حسابك.' : 'New conversation started.',
        'success',
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'تعذّر إنشاء محادثة جديدة.'
          : 'Unable to create conversation.',
        'warning',
      );
    } finally {
      setCreatingConv(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || !accountPointer?.accessToken) return;
    const text = draft.trim();
    if (!text && !pendingAttachment) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await sendCustomerChatMessage(
        activeConvId,
        accountPointer.accessToken,
        {
          messageText: text || undefined,
          attachment: pendingAttachment?.ref,
          clientMessageId: pendingClientMsgIdRef.current,
        },
      );
      pendingClientMsgIdRef.current = generateClientMessageId();
      setDraft('');
      setPendingAttachment(null);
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
          : 'Message not sent. You can safely retry.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountPointer) return;
    setSavingUsername(true);
    setUsernameError(null);
    try {
      const res = await updateCustomerAccountUsername(
        accountPointer.accessToken,
        usernameDraft.trim(),
      );
      setAccount(res.customer);
      setConversations(res.conversations || []);
      const updatedPointer: ChatAccountSessionPointer = {
        ...accountPointer,
        username: res.customer.username,
        savedAt: new Date().toISOString(),
      };
      setAccountPointer(updatedPointer);
      saveChatAccountPointer(updatedPointer);
      setUsernameModalOpen(false);
      notify(
        res.customer.username
          ? isRtl
            ? 'تم حفظ اسم المستخدم بنجاح.'
            : 'Username saved.'
          : isRtl
          ? 'تم إزالة اسم المستخدم (سيظهر كزائر).'
          : 'Username cleared.',
        'success',
      );
    } catch (err) {
      setUsernameError(
        err instanceof Error
          ? err.message
          : isRtl
          ? 'تعذّر تحديث اسم المستخدم.'
          : 'Could not update username.',
      );
    } finally {
      setSavingUsername(false);
    }
  };

  const handleRecoverAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoverError(null);
    const trimmed = recoveryInput.trim();
    if (!trimmed.includes('.')) {
      setRecoverError(
        isRtl
          ? 'صيغة رمز الاستعادة غير صحيحة. يجب أن يكون بالصيغة: معرف_الحساب.الرمز_السري'
          : 'Invalid account recovery code format.',
      );
      return;
    }
    setRecovering(true);
    try {
      const res = await recoverCustomerAccount(trimmed);
      const pointer: ChatAccountSessionPointer = {
        customerId: res.customer.customerId,
        accessToken: res.accessToken,
        username: res.customer.username || '',
        savedAt: new Date().toISOString(),
      };
      saveChatAccountPointer(pointer);
      setAccountPointer(pointer);
      setAccount(res.customer);
      let convs = res.conversations || [];
      if (convs.length === 0) {
        const created = await createCustomerConversation({
          accountAccessToken: res.accessToken,
        });
        convs = [created.conversation];
      }
      setConversations(convs);
      setRecoveryInput('');
      setActiveConvId(convs[0].conversationId);
      setActiveConv(convs[0]);
      setView('thread');
      void loadMessages(convs[0].conversationId, res.accessToken);
      notify(
        isRtl
          ? 'تمت استعادة حسابك وجميع محادثاتك بنجاح!'
          : 'Account and conversations restored!',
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

  const handleCopyRecoveryCode = async () => {
    if (!accountPointer) return;
    const code = formatRecoveryCode(accountPointer.customerId, accountPointer.accessToken);
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      notify(
        isRtl
          ? 'تم نسخ رمز استعادة الحساب. احتفظ به في مكان آمن لفتحه من أي جهاز آخر.'
          : 'Account recovery code copied.',
        'success',
      );
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      notify(
        isRtl ? 'تعذّر النسخ التلقائي. انسخ الرمز يدوياً.' : 'Please copy manually.',
        'warning',
      );
    }
  };

  const handleEnableNotifications = async () => {
    const result = await requestBrowserNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      notify(
        isRtl ? 'تم تفعيل تنبيهات المتصفح لردود الصيدلي.' : 'Notifications enabled.',
        'success',
      );
    }
  };

  const statusMeta = activeConv ? STATUS_BADGES[activeConv.status] : null;
  const displayUsername = account?.username?.trim() || (isRtl ? 'زائر الصيدلية' : 'Pharmacy Visitor');
  const fullRecoveryCode = accountPointer
    ? formatRecoveryCode(accountPointer.customerId, accountPointer.accessToken)
    : '';

  if (bootstrapping) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-10 text-center space-y-3">
          <Loader2 className="w-8 h-8 text-[#1D6F8A] animate-spin mx-auto" />
          <p className="text-sm font-bold text-[#1E3140]">
            {isRtl ? 'جاري تجهيز حسابك ومحادثاتك...' : 'Preparing your chat account...'}
          </p>
          <p className="text-xs text-[#6C808F]">
            {isRtl
              ? 'لا حاجة لاسم أو رقم هاتف — سيتم حفظ محادثاتك تلقائياً.'
              : 'No personal details needed — your chats are saved automatically.'}
          </p>
        </div>
      </div>
    );
  }

  if (bootstrapError) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10">
        <div className="bg-white rounded-2xl border border-[#F2CFD5] p-6 text-center space-y-4">
          <MessageCircle className="w-10 h-10 text-[#9E424F] mx-auto" />
          <div className="space-y-1">
            <h1 className="text-base font-extrabold text-[#1E3140]">
              {isRtl ? 'تعذّر فتح محادثة الصيدلي' : 'Unable to open chat'}
            </h1>
            <p className="text-sm text-[#9E424F]">{bootstrapError}</p>
          </div>
          <button
            type="button"
            onClick={() => void bootstrapAccountAndChat()}
            className="min-h-[46px] px-6 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-bold inline-flex items-center gap-2 btn-press"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{isRtl ? 'إعادة المحاولة' : 'Retry'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-3.5">
      {/* Header + Account Bar */}
      <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#E8F2F6] text-[#1D6F8A] flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold text-[#1E3140] truncate">
                {isRtl ? 'محادثة الصيدلي' : 'Chat with Pharmacist'}
              </h1>
              <p className="text-xs text-[#6C808F] truncate">
                {isRtl
                  ? `حساب تلقائي دائم ومحفوظ في ${settings.nameAr}`
                  : `Permanent automatic account at ${settings.nameEn}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {notifPermission !== 'unsupported' && notifPermission !== 'denied' && (
              <button
                type="button"
                onClick={() => void handleEnableNotifications()}
                className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 btn-press ${
                  notifPermission === 'granted'
                    ? 'bg-[#E6F4EF] border-[#CBE5DB] text-[#1E6652]'
                    : 'bg-[#F7FAFC] border-[#DCE7EE] text-[#354B5C]'
                }`}
                aria-label={isRtl ? 'تنبيهات المتصفح' : 'Notifications'}
              >
                {notifPermission === 'granted' ? (
                  <Bell className="w-4 h-4" />
                ) : (
                  <BellOff className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setView('list');
                void refreshAccountConversations();
              }}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 btn-press ${
                view === 'list'
                  ? 'bg-[#1D6F8A] text-white border-[#1D6F8A]'
                  : 'bg-[#F7FAFC] text-[#354B5C] border-[#DCE7EE]'
              }`}
            >
              <span>{isRtl ? `محادثاتي (${conversations.length})` : `Chats (${conversations.length})`}</span>
            </button>
            <button
              type="button"
              disabled={creatingConv}
              onClick={() => void handleCreateNewConversation()}
              className="min-h-[40px] px-3 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1 btn-press"
            >
              {creatingConv ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>{isRtl ? 'محادثة جديدة' : 'New'}</span>
            </button>
          </div>
        </div>

        {/* Account Controls Strip (no internal ID or token shown in messages/public) */}
        <div className="pt-2.5 border-t border-[#EDF3F7] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <UserCircle2 className="w-5 h-5 text-[#1D6F8A] shrink-0" />
            <span className="text-xs font-bold text-[#1E3140] truncate">{displayUsername}</span>
            <button
              type="button"
              onClick={() => {
                setUsernameDraft(account?.username || '');
                setUsernameError(null);
                setUsernameModalOpen(true);
              }}
              className="min-h-[30px] px-2 rounded-lg bg-[#EFF5F9] hover:bg-[#E2EDF5] text-[#1D6F8A] text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Pencil className="w-3 h-3" />
              <span>
                {account?.username
                  ? isRtl
                    ? 'تعديل الاسم'
                    : 'Edit name'
                  : isRtl
                  ? 'إضافة اسم اختياري'
                  : 'Add username'}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setCopiedCode(false);
                setRecoveryModalOpen(true);
              }}
              className="min-h-[32px] px-2.5 rounded-lg bg-[#E6F4EF] hover:bg-[#D7ECE4] text-[#1E6652] text-[11px] font-bold inline-flex items-center gap-1"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{isRtl ? 'رمز استعادة الحساب' : 'Recovery Code'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRecoverError(null);
                setView(view === 'recover' ? 'thread' : 'recover');
              }}
              className="min-h-[32px] px-2.5 rounded-lg bg-[#F0F5F9] hover:bg-[#E4EDF4] text-[#354B5C] text-[11px] font-bold inline-flex items-center gap-1"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{isRtl ? 'استعادة من جهاز آخر' : 'Restore'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* VIEW: List all conversations owned by this account */}
      {view === 'list' && (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#1E3140]">
              {isRtl ? 'جميع محادثاتك المحفوظة' : 'Your Saved Conversations'}
            </h2>
            <button
              type="button"
              onClick={() => void refreshAccountConversations()}
              disabled={loadingList}
              className="min-h-[38px] px-3 rounded-lg bg-[#F7FAFC] border border-[#DCE7EE] text-xs font-semibold text-[#354B5C] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              <span>{isRtl ? 'تحديث' : 'Refresh'}</span>
            </button>
          </div>

          {conversations.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <MessageCircle className="w-10 h-10 text-[#9FB4C2] mx-auto" />
              <p className="text-sm text-[#6C808F]">
                {isRtl ? 'لا توجد محادثات بعد.' : 'No conversations yet.'}
              </p>
              <button
                type="button"
                disabled={creatingConv}
                onClick={() => void handleCreateNewConversation()}
                className="min-h-[44px] px-5 rounded-xl bg-[#1D6F8A] text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>{isRtl ? 'بدء محادثة جديدة' : 'Start Chat'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {conversations.map((conv) => {
                const badge = STATUS_BADGES[conv.status];
                const isSelected = conv.conversationId === activeConvId;
                return (
                  <button
                    key={conv.conversationId}
                    type="button"
                    onClick={() => handleOpenConversation(conv)}
                    className={`w-full text-start p-3.5 rounded-xl border transition-colors space-y-1.5 ${
                      isSelected
                        ? 'border-[#1D6F8A] bg-[#F1F8FC]'
                        : 'border-[#DCE7EE] hover:border-[#1D6F8A] bg-[#FBFDFF]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1E3140] truncate">
                        {conv.lastMessagePreview ||
                          (isRtl ? 'محادثة جديدة بدون رسائل بعد' : 'New conversation')}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {conv.unreadForCustomer > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#267E66] text-white text-[10px] font-bold tabular-nums">
                            {conv.unreadForCustomer}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${badge.cls}`}
                        >
                          {isRtl ? badge.ar : badge.en}
                        </span>
                      </div>
                    </div>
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

      {/* VIEW: Restore Account from another device */}
      {view === 'recover' && (
        <form
          onSubmit={(e) => void handleRecoverAccount(e)}
          className="bg-white rounded-2xl border border-[#DCE7EE] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#1E3140]">
              {isRtl ? 'استعادة حسابك من جهاز آخر' : 'Restore Account on This Device'}
            </h2>
            <button
              type="button"
              onClick={() => setView('thread')}
              className="min-h-[36px] min-w-[36px] rounded-lg bg-[#F0F5F9] text-[#354B5C] inline-flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#6C808F] leading-relaxed">
            {isRtl
              ? 'الصق رمز استعادة الحساب السري المحفوظ من جهازك السابق لاسترجاع جميع محادثاتك ورسائلك.'
              : 'Paste your private account recovery code from your previous device to restore all conversations.'}
          </p>
          <textarea
            rows={2}
            dir="ltr"
            required
            value={recoveryInput}
            onChange={(e) => setRecoveryInput(e.target.value)}
            placeholder="cust-xxxxxxxxxxxxxxxxxxxx.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            className="w-full px-3.5 py-3 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-xs font-mono"
          />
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
            <span>{isRtl ? 'استعادة الحساب والمحادثات' : 'Restore Account'}</span>
          </button>
        </form>
      )}

      {/* VIEW: Active Message Thread */}
      {view === 'thread' && activeConvId && accountPointer && (
        <div className="bg-white rounded-2xl border border-[#DCE7EE] overflow-hidden flex flex-col">
          {/* Thread Header */}
          <div className="p-3.5 border-b border-[#DCE7EE] flex flex-wrap items-center justify-between gap-2 bg-[#FBFDFF]">
            <div className="flex items-center gap-2 min-w-0">
              {conversations.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setView('list');
                    void refreshAccountConversations();
                  }}
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F0F5F9] text-[#1E3140] inline-flex items-center justify-center btn-press"
                  aria-label={isRtl ? 'المحادثات' : 'Conversations'}
                >
                  <ArrowRight className={`w-4 h-4 ${isRtl ? '' : 'rotate-180'}`} />
                </button>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-extrabold text-[#1E3140] truncate">
                    {isRtl ? `صيدلي ${settings.nameAr}` : `${settings.nameEn} Pharmacist`}
                  </h2>
                  {statusMeta && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${statusMeta.cls}`}
                    >
                      {isRtl ? statusMeta.ar : statusMeta.en}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#6C808F]">
                  {isRtl
                    ? 'يمكنك إرفاق المنتجات أو العروض للاستفسار عنها مباشرة.'
                    : 'Attach products or offers directly to ask about them.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                void loadMessages(activeConvId, accountPointer.accessToken)
              }
              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#F0F5F9] text-[#354B5C] inline-flex items-center justify-center btn-press"
              aria-label={isRtl ? 'تحديث الرسائل' : 'Refresh messages'}
            >
              <RefreshCw className={`w-4 h-4 ${loadingMessages ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Waiting / Closed banners */}
          {activeConv?.status === 'pending' && (
            <div className="px-4 py-2 bg-[#FDF4E6] border-b border-[#EEDAB6] text-[#7D4B10] text-xs flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                {isRtl
                  ? 'رسائلك محفوظة وبانتظار رد الصيدلي. يمكنك العودة في أي وقت لمتابعة الرد.'
                  : 'Your messages are saved and waiting for a pharmacist reply.'}
              </span>
            </div>
          )}
          {activeConv?.status === 'closed' && (
            <div className="px-4 py-2 bg-[#EEF2F6] border-b border-[#D4DEE6] text-[#536878] text-xs">
              {isRtl
                ? 'هذه المحادثة مغلقة حالياً. إرسال رسالة جديدة سيعيد فتحها تلقائياً.'
                : 'This conversation is closed. Sending a message will reopen it.'}
            </div>
          )}

          {/* Messages Stream */}
          <div className="p-3.5 sm:p-4 space-y-3 min-h-[320px] max-h-[58vh] overflow-y-auto bg-[#F5F9FC]">
            {hasMore && (
              <div className="text-center">
                <button
                  type="button"
                  disabled={loadingOlder}
                  onClick={() =>
                    void loadMessages(activeConvId, accountPointer.accessToken, {
                      older: true,
                      before: nextBefore,
                    })
                  }
                  className="min-h-[36px] px-4 rounded-xl bg-white border border-[#DCE7EE] text-xs font-bold text-[#1D6F8A] inline-flex items-center gap-1.5"
                >
                  {loadingOlder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isRtl ? 'تحميل رسائل أقدم' : 'Load older'}</span>
                </button>
              </div>
            )}

            {threadError && (
              <div className="p-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>{threadError}</span>
                <button
                  type="button"
                  onClick={() => void loadMessages(activeConvId, accountPointer.accessToken)}
                  className="min-h-[34px] px-3 rounded-lg bg-white border border-[#E6BAC2] text-[#9E424F] font-bold"
                >
                  {isRtl ? 'إعادة المحاولة' : 'Retry'}
                </button>
              </div>
            )}

            {loadingMessages && messages.length === 0 ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#6C808F]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isRtl ? 'جاري تحميل الرسائل...' : 'Loading messages...'}</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <MessageCircle className="w-9 h-9 text-[#9FB4C2] mx-auto" />
                <p className="text-xs font-semibold text-[#536878]">
                  {isRtl
                    ? 'مرحباً بك! اكتب سؤالك أو أرفق منتجاً أو عرضاً من الأسفل وسيرد عليك الصيدلي قريباً.'
                    : 'Welcome! Write your question or attach a product/offer below.'}
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isCustomer = msg.senderType === 'customer';
                return (
                  <div
                    key={msg.messageId}
                    className={`flex ${isCustomer ? 'justify-start' : 'justify-end'}`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words shadow-xs ${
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

                      {msg.messageText && (
                        <p className="whitespace-pre-wrap">{msg.messageText}</p>
                      )}

                      {msg.attachment && (
                        <ChatAttachmentCard
                          attachment={msg.attachment}
                          locale={locale}
                          currency={currency}
                          isDarkBubble={isCustomer}
                          onNavigate={navigateCustomer}
                        />
                      )}

                      {!isCustomer && msg.whatsappAction && (
                        <ChatWhatsAppActionButton
                          action={msg.whatsappAction}
                          whatsappNumber={settings.whatsapp}
                          locale={locale}
                        />
                      )}

                      <div
                        className={`mt-1.5 flex items-center gap-1 text-[10px] tabular-nums ${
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
            {pendingAttachment && (
              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#EDF5F9] border border-[#CFE0EA]">
                <div className="flex items-center gap-2 min-w-0">
                  {pendingAttachment.ref.type === 'product' ? (
                    <Package className="w-4 h-4 text-[#1D6F8A] shrink-0" />
                  ) : (
                    <Tag className="w-4 h-4 text-[#8C5B12] shrink-0" />
                  )}
                  <span className="text-xs font-bold text-[#1E3140] truncate">
                    {pendingAttachment.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingAttachment(null)}
                  className="p-1 rounded-lg hover:bg-white text-[#536878]"
                  aria-label={isRtl ? 'إزالة المرفق' : 'Remove attachment'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {sendError && (
              <p className="text-xs text-[#9E424F] font-semibold px-1">{sendError}</p>
            )}

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setPickerMode('product')}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#EFF5F9] hover:bg-[#E1ECF4] text-[#1D6F8A] text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Package className="w-3.5 h-3.5" />
                <span>{isRtl ? 'إضافة منتج' : 'Add product'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPickerMode('offer')}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#FDF4E6] hover:bg-[#F9E9CE] text-[#8C5B12] text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Tag className="w-3.5 h-3.5" />
                <span>{isRtl ? 'إرفاق عرض' : 'Attach offer'}</span>
              </button>
            </div>

            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                maxLength={2000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  pendingAttachment
                    ? isRtl
                      ? 'أضف رسالة اختيارية مع المرفق...'
                      : 'Optional note with attachment...'
                    : isRtl
                    ? 'اكتب رسالتك للصيدلي...'
                    : 'Write a message...'
                }
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm resize-none"
              />
              <button
                type="submit"
                disabled={sending || (!draft.trim() && !pendingAttachment)}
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
            <p className="text-[11px] text-[#879AA8] px-1">{draft.length}/2000</p>
          </form>
        </div>
      )}

      {/* Optional Username Modal */}
      {usernameModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2433]/45 flex items-center justify-center p-4"
          onClick={() => setUsernameModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSaveUsername(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl border border-[#DCE7EE] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#1E3140]">
                {isRtl ? 'اسم المستخدم (اختياري)' : 'Optional Username'}
              </h3>
              <button
                type="button"
                onClick={() => setUsernameModalOpen(false)}
                className="p-1 rounded-lg bg-[#F0F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#6C808F]">
              {isRtl
                ? 'يمكنك ترك الاسم فارغاً للمتابعة كزائر، أو إدخال اسم يساعد الصيدلي على تمييز محادثتك.'
                : 'Leave blank to remain anonymous, or enter a display name.'}
            </p>
            <input
              type="text"
              maxLength={60}
              value={usernameDraft}
              onChange={(e) => setUsernameDraft(e.target.value)}
              placeholder={isRtl ? 'مثال: أحمد، أم محمد...' : 'e.g. Sara...'}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm"
            />
            {usernameError && (
              <p className="text-xs text-[#9E424F] font-semibold">{usernameError}</p>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingUsername}
                className="flex-1 min-h-[44px] rounded-xl bg-[#1D6F8A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                {savingUsername && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isRtl ? 'حفظ' : 'Save'}</span>
              </button>
              <button
                type="button"
                onClick={() => setUsernameModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl bg-[#F0F5F9] text-[#354B5C] text-xs font-bold"
              >
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Secret Account Recovery Code Modal */}
      {recoveryModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2433]/45 flex items-center justify-center p-4"
          onClick={() => setRecoveryModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-[#DCE7EE] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#1E3140]">
                {isRtl ? 'رمز استعادة الحساب السري' : 'Secret Account Recovery Code'}
              </h3>
              <button
                type="button"
                onClick={() => setRecoveryModalOpen(false)}
                className="p-1 rounded-lg bg-[#F0F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#6C808F] leading-relaxed">
              {isRtl
                ? 'احتفظ بهذا الرمز بشكل خاص ولا تشاركه مع أي شخص. يتيح لك استعادة حسابك وجميع محادثاتك من أي جهاز آخر.'
                : 'Keep this code private. It restores your account and all conversations on another device.'}
            </p>
            <div
              dir="ltr"
              className="p-3 rounded-xl bg-[#F7FAFC] border border-[#DCE7EE] text-[11px] font-mono break-all select-all text-[#1E3140]"
            >
              {fullRecoveryCode}
            </div>
            <button
              type="button"
              onClick={() => void handleCopyRecoveryCode()}
              className="w-full min-h-[44px] rounded-xl bg-[#267E66] hover:bg-[#1E6652] text-white text-xs font-bold inline-flex items-center justify-center gap-2"
            >
              {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>
                {copiedCode
                  ? isRtl
                    ? 'تم النسخ!'
                    : 'Copied!'
                  : isRtl
                  ? 'نسخ رمز الاستعادة'
                  : 'Copy Recovery Code'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Product / Offer Attachment Picker Modal */}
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
          onSelect={(ref, name, imageUrl) => {
            setPendingAttachment({ref, name, imageUrl});
            setPickerMode(null);
          }}
        />
      )}
    </div>
  );
}
