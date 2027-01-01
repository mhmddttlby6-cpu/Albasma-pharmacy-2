import { ApiClientError, apiRequest } from './apiClient';
import type {
  AdminChatCustomersList,
  AdminChatInbox,
  ChatAccountSessionPointer,
  ChatAttachmentRef,
  ChatConversation,
  ChatConversationStatus,
  ChatCustomerAccount,
  ChatMessage,
  ChatMessagesPage,
  ChatSessionPointer,
  ChatWhatsAppActionInput,
  CustomerGiftPointsSummary,
  Order,
} from '../types/pharmacy';

/**
 * Lightweight device pointer stores ONLY.
 * Stores permanent customer account credentials (and legacy conversation IDs)
 * so customers return seamlessly without losing their account or conversations.
 * Message history is NEVER stored in localStorage as the source of truth.
 */
const CHAT_SESSIONS_KEY = 'albasma_chat_sessions_v1';
const CHAT_ACCOUNT_KEY = 'albasma_chat_account_v1';
const MAX_SAVED_SESSIONS = 25;

export function loadSavedChatAccount(): ChatAccountSessionPointer | null {
  try {
    const raw = window.localStorage.getItem(CHAT_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChatAccountSessionPointer>;
    if (
      parsed &&
      typeof parsed.customerId === 'string' &&
      parsed.customerId.length > 0 &&
      typeof parsed.accessToken === 'string' &&
      parsed.accessToken.length >= 32
    ) {
      return {
        customerId: parsed.customerId,
        accessToken: parsed.accessToken,
        username: typeof parsed.username === 'string' ? parsed.username : '',
        savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveChatAccountPointer(pointer: ChatAccountSessionPointer): void {
  try {
    window.localStorage.setItem(CHAT_ACCOUNT_KEY, JSON.stringify(pointer));
  } catch {
    // Ignore blocked/quota storage errors cleanly
  }
}

export function clearChatAccountPointer(): void {
  try {
    window.localStorage.removeItem(CHAT_ACCOUNT_KEY);
  } catch {
    // Ignore
  }
}

export function loadSavedChatSessions(): ChatSessionPointer[] {
  try {
    const raw = window.localStorage.getItem(CHAT_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ChatSessionPointer =>
          Boolean(item) &&
          typeof item.conversationId === 'string' &&
          typeof item.accessToken === 'string' &&
          item.conversationId.length > 0 &&
          item.accessToken.length >= 32,
      )
      .slice(0, MAX_SAVED_SESSIONS);
  } catch {
    return [];
  }
}

export function saveChatSessionPointer(pointer: ChatSessionPointer): ChatSessionPointer[] {
  const existing = loadSavedChatSessions().filter(
    (s) => s.conversationId !== pointer.conversationId,
  );
  const next = [pointer, ...existing].slice(0, MAX_SAVED_SESSIONS);
  try {
    window.localStorage.setItem(CHAT_SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function removeChatSessionPointer(conversationId: string): ChatSessionPointer[] {
  const next = loadSavedChatSessions().filter((s) => s.conversationId !== conversationId);
  try {
    window.localStorage.setItem(CHAT_SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function generateClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `cm-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  }
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return `cm-${hex}`;
}

export function formatRecoveryCode(conversationId: string, accessToken: string): string {
  return `${conversationId}.${accessToken}`;
}

async function customerChatFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH';
    accessToken?: string;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const method = options.method || 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'albasma-chat',
  };
  if (options.accessToken) {
    headers['X-Chat-Token'] = options.accessToken;
  }
  let body: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body,
      credentials: 'same-origin',
      signal: options.signal,
    });
  } catch {
    throw new ApiClientError(0, 'BACKEND_UNAVAILABLE', 'تعذّر الاتصال بالخادم. تحقق من الإنترنت وحاول مجدداً.');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new ApiClientError(
      response.status,
      'BACKEND_UNAVAILABLE',
      'خدمة المحادثة غير متاحة حالياً في بيئة الاستضافة الحالية.',
    );
  }

  let parsed: { ok?: boolean; data?: T; error?: { code?: string; message?: string } };
  try {
    parsed = (await response.json()) as {
      ok?: boolean;
      data?: T;
      error?: { code?: string; message?: string };
    };
  } catch {
    throw new ApiClientError(response.status, 'INVALID_RESPONSE', 'استجابة الخادم غير صالحة.');
  }

  if (!response.ok || parsed.ok === false) {
    throw new ApiClientError(
      response.status,
      parsed.error?.code || 'REQUEST_FAILED',
      parsed.error?.message || 'تعذّر تنفيذ الطلب.',
    );
  }

  return parsed.data as T;
}

/* ---------------- Permanent Customer Account API ---------------- */

export async function createCustomerAccount(username = ''): Promise<{
  customer: ChatCustomerAccount;
  conversations: ChatConversation[];
  accessToken: string;
  recoveryCode: string;
}> {
  return customerChatFetch('/api/chat/accounts', {
    method: 'POST',
    body: username.trim() ? { username: username.trim() } : {},
  });
}

export async function fetchCustomerAccount(accessToken: string): Promise<{
  customer: ChatCustomerAccount;
  conversations: ChatConversation[];
}> {
  return customerChatFetch('/api/chat/account', {
    method: 'GET',
    accessToken,
  });
}

export async function updateCustomerAccountUsername(
  accessToken: string,
  username: string,
): Promise<{
  customer: ChatCustomerAccount;
  conversations: ChatConversation[];
}> {
  return customerChatFetch('/api/chat/account', {
    method: 'PATCH',
    accessToken,
    body: { username },
  });
}

export async function recoverCustomerAccount(recoveryCode: string): Promise<{
  customer: ChatCustomerAccount;
  conversations: ChatConversation[];
  accessToken: string;
  recoveryCode: string;
}> {
  return customerChatFetch('/api/chat/accounts/recover', {
    method: 'POST',
    body: { recoveryCode },
  });
}

export async function linkLegacyConversationToAccount(
  accountAccessToken: string,
  conversationId: string,
  legacyAccessToken: string,
): Promise<{
  linked: boolean;
  alreadyLinked: boolean;
  customer: ChatCustomerAccount;
  conversation: ChatConversation;
}> {
  return customerChatFetch('/api/chat/account/link-conversation', {
    method: 'POST',
    accessToken: accountAccessToken,
    body: { conversationId, legacyAccessToken },
  });
}

/* ---------------- Customer Chat API ---------------- */

export async function createCustomerConversation(input: {
  customerName?: string;
  customerPhone?: string;
  initialMessage?: string;
  initialAttachment?: ChatAttachmentRef;
  clientMessageId?: string;
  accountAccessToken?: string;
} = {}): Promise<{
  conversation: ChatConversation;
  initialMessage: ChatMessage | null;
  accessToken: string;
  recoveryCode: string;
}> {
  const { accountAccessToken, ...body } = input;
  return customerChatFetch('/api/chat/conversations', {
    method: 'POST',
    accessToken: accountAccessToken,
    body,
  });
}

export async function lookupCustomerConversations(
  items: Array<{ conversationId: string; accessToken: string }>,
): Promise<ChatConversation[]> {
  if (items.length === 0) return [];
  return customerChatFetch<ChatConversation[]>('/api/chat/conversations/lookup', {
    method: 'POST',
    body: { items },
  });
}

export async function recoverCustomerConversation(
  recoveryCode: string,
): Promise<{
  conversation: ChatConversation;
  accessToken: string;
  recoveryCode: string;
}> {
  return customerChatFetch('/api/chat/conversations/recover', {
    method: 'POST',
    body: { recoveryCode },
  });
}

export async function fetchCustomerMessages(
  conversationId: string,
  accessToken: string,
  options?: { limit?: number; before?: string | null; signal?: AbortSignal },
): Promise<ChatMessagesPage> {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.before) params.set('before', options.before);
  const qs = params.toString();
  return customerChatFetch<ChatMessagesPage>(
    `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages${qs ? `?${qs}` : ''}`,
    {
      method: 'GET',
      accessToken,
      signal: options?.signal,
    },
  );
}

export async function sendCustomerChatMessage(
  conversationId: string,
  accessToken: string,
  input: {
    messageText?: string;
    attachment?: ChatAttachmentRef;
    clientMessageId: string;
  },
): Promise<{
  message: ChatMessage;
  conversation: ChatConversation;
  deduplicated: boolean;
}> {
  return customerChatFetch(
    `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: 'POST',
      accessToken,
      body: input,
    },
  );
}

export async function markCustomerConversationRead(
  conversationId: string,
  accessToken: string,
): Promise<{ conversation: ChatConversation; markedCount: number; readAt: string }> {
  return customerChatFetch(
    `/api/chat/conversations/${encodeURIComponent(conversationId)}/read`,
    {
      method: 'POST',
      accessToken,
    },
  );
}

/* ---------------- Admin Pharmacist Inbox API ---------------- */

export async function fetchAdminChatInbox(options?: {
  status?: ChatConversationStatus | 'all';
  customerId?: string;
  search?: string;
  limit?: number;
  offset?: number;
  signal?: AbortSignal;
}): Promise<AdminChatInbox> {
  const params = new URLSearchParams();
  if (options?.status && options.status !== 'all') params.set('status', options.status);
  if (options?.customerId?.trim()) params.set('customerId', options.customerId.trim());
  if (options?.search?.trim()) params.set('search', options.search.trim());
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.offset) params.set('offset', String(options.offset));
  const qs = params.toString();
  const res = await apiRequest<AdminChatInbox>(
    `/api/admin/chat/conversations${qs ? `?${qs}` : ''}`,
    { method: 'GET', signal: options?.signal },
  );
  return (
    res.data || {
      conversations: [],
      totalCount: 0,
      totalUnreadAdmin: 0,
      statusCounts: { open: 0, pending: 0, closed: 0 },
    }
  );
}

export async function fetchAdminChatMessages(
  conversationId: string,
  options?: { limit?: number; before?: string | null; signal?: AbortSignal },
): Promise<ChatMessagesPage> {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.before) params.set('before', options.before);
  const qs = params.toString();
  const res = await apiRequest<ChatMessagesPage>(
    `/api/admin/chat/conversations/${encodeURIComponent(conversationId)}/messages${qs ? `?${qs}` : ''}`,
    { method: 'GET', signal: options?.signal },
  );
  if (!res.data) {
    throw new ApiClientError(502, 'INVALID_RESPONSE', 'استجابة الخادم غير مكتملة.');
  }
  return res.data;
}

export async function fetchAdminChatCustomers(options?: {
  search?: string;
  limit?: number;
  offset?: number;
  signal?: AbortSignal;
}): Promise<AdminChatCustomersList> {
  const params = new URLSearchParams();
  if (options?.search?.trim()) params.set('search', options.search.trim());
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.offset) params.set('offset', String(options.offset));
  const qs = params.toString();
  const res = await apiRequest<AdminChatCustomersList>(
    `/api/admin/chat/customers${qs ? `?${qs}` : ''}`,
    { method: 'GET', signal: options?.signal },
  );
  return res.data || { customers: [], totalCount: 0 };
}

export async function sendAdminChatReply(
  conversationId: string,
  input: {
    messageText?: string;
    attachment?: ChatAttachmentRef;
    whatsappAction?: ChatWhatsAppActionInput;
    clientMessageId: string;
  },
): Promise<{
  message: ChatMessage;
  conversation: ChatConversation;
  deduplicated: boolean;
}> {
  const res = await apiRequest<{
    message: ChatMessage;
    conversation: ChatConversation;
    deduplicated: boolean;
  }>(`/api/admin/chat/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'POST',
    body: input,
  });
  if (!res.data) {
    throw new ApiClientError(502, 'INVALID_RESPONSE', 'تعذّر إرسال الرد.');
  }
  return res.data;
}

export async function markAdminConversationRead(
  conversationId: string,
): Promise<{ conversation: ChatConversation; markedCount: number; readAt: string }> {
  const res = await apiRequest<{
    conversation: ChatConversation;
    markedCount: number;
    readAt: string;
  }>(`/api/admin/chat/conversations/${encodeURIComponent(conversationId)}/read`, {
    method: 'POST',
  });
  if (!res.data) {
    throw new ApiClientError(502, 'INVALID_RESPONSE', 'تعذّر تحديث حالة القراءة.');
  }
  return res.data;
}

export async function updateAdminConversationStatus(
  conversationId: string,
  status: ChatConversationStatus,
): Promise<{ conversation: ChatConversation }> {
  const res = await apiRequest<{ conversation: ChatConversation }>(
    `/api/admin/chat/conversations/${encodeURIComponent(conversationId)}/status`,
    {
      method: 'PATCH',
      body: { status },
    },
  );
  if (!res.data) {
    throw new ApiClientError(502, 'INVALID_RESPONSE', 'تعذّر تحديث حالة المحادثة.');
  }
  return res.data;
}

/* ---------------- Progressive Browser Notifications ---------------- */

export function getBrowserNotificationStatus():
  | 'unsupported'
  | 'default'
  | 'granted'
  | 'denied' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  'unsupported' | 'default' | 'granted' | 'denied'
> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showBrowserChatNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body });
  } catch {
    // Some mobile webviews disallow Notification constructor even if permission granted
  }
}

/* ---------------- Customer WhatsApp Orders & Gift Points ---------------- */

export async function createWhatsAppOrderRecord(
  input: {
    idempotencyKey: string;
    customerName?: string;
    customerPhone?: string;
    deliveryAddress?: string;
    notes?: string;
    whatsappMessage: string;
    items: Array<{ productId: string; quantity: number }>;
  },
  accessToken?: string,
): Promise<{
  id: string;
  status: string;
  customerId?: string;
  source?: string;
  subtotal?: number;
  total?: number;
  hasHiddenPriceItems?: boolean;
  deduplicated?: boolean;
}> {
  return customerChatFetch('/api/orders/whatsapp', {
    method: 'POST',
    accessToken,
    body: input,
  });
}

export async function fetchMyOrders(accessToken: string): Promise<Order[]> {
  const res = await customerChatFetch<Order[] | { orders?: Order[] }>('/api/orders/my', {
    method: 'GET',
    accessToken,
  });
  if (Array.isArray(res)) return res;
  if (res && Array.isArray(res.orders)) return res.orders;
  return [];
}

export async function fetchMyGiftPoints(accessToken: string): Promise<CustomerGiftPointsSummary> {
  return customerChatFetch<CustomerGiftPointsSummary>('/api/gift-points/my', {
    method: 'GET',
    accessToken,
  });
}

