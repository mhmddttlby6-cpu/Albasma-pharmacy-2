import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {afterEach, describe, it} from 'node:test';
import worker from '../worker/index';
import {
  buildSessionCookieHeader,
  createSessionToken,
  generateChatAccessToken,
  sha256Hex,
} from '../worker/auth';
import type {Env} from '../worker/types';
import {
  parseChatRecoveryCode,
  ValidationError,
  validateChatLookupPayload,
  validateChatMessagePayload,
  validateChatPagination,
  validateChatStatus,
  validateCreateChatConversationPayload,
} from '../worker/validation';
import {formatRecoveryCode, generateClientMessageId} from '../src/services/chatApi';

const TEST_SHARED_KEY = 'test-shared-key-1234567890-abcdef';
const TEST_ADMIN_SECRET = 'admin-passcode-123456';
const TEST_SESSION_SECRET = 'session-secret-key-at-least-32-chars-long-xyz';
const TEST_ORIGIN = 'https://albasma.example';

function makeTestEnv(): Env {
  return {
    ASSETS: {fetch: async () => new Response('asset', {status: 200})} as unknown as Fetcher,
    APPS_SCRIPT_URL: 'https://script.google.com/macros/s/TEST_DEPLOYMENT_ID/exec',
    APPS_SCRIPT_SHARED_KEY: TEST_SHARED_KEY,
    ADMIN_SECRET: TEST_ADMIN_SECRET,
    SESSION_SECRET: TEST_SESSION_SECRET,
  };
}

interface MockConvRow {
  conversationId: string;
  customerName: string;
  customerPhone: string;
  accessTokenHash: string;
  status: 'open' | 'pending' | 'closed';
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  unreadForAdmin: number;
  unreadForCustomer: number;
}

interface MockMsgRow {
  messageId: string;
  conversationId: string;
  senderType: 'customer' | 'pharmacist';
  messageText: string;
  createdAt: string;
  readAt: string;
  messageStatus: string;
}

/**
 * Stateful in-memory simulator matching apps-script/Code.gs chat contract,
 * also capturing every payload sent from Worker to verify shared-key auth
 * and confirm raw customer tokens NEVER cross into Apps Script.
 */
function installMockAppsScriptFetch() {
  const originalFetch = globalThis.fetch;
  const conversations = new Map<string, MockConvRow>();
  const messages: MockMsgRow[] = [];
  const capturedUpstreamBodies: string[] = [];

  const publicConv = (c: MockConvRow) => ({
    conversationId: c.conversationId,
    customerName: c.customerName,
    customerPhone: c.customerPhone,
    status: c.status,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    lastMessageAt: c.lastMessageAt,
    lastMessagePreview: c.lastMessagePreview,
    unreadForAdmin: c.unreadForAdmin,
    unreadForCustomer: c.unreadForCustomer,
  });

  const okResp = (data: unknown) =>
    new Response(JSON.stringify({ok: true, data}), {
      status: 200,
      headers: {'Content-Type': 'application/json'},
    });
  const errResp = (code: string, message: string) =>
    new Response(JSON.stringify({ok: false, error: {code, message}}), {
      status: 200,
      headers: {'Content-Type': 'application/json'},
    });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawBody = typeof init?.body === 'string' ? init.body : '{}';
    capturedUpstreamBodies.push(rawBody);
    const body = JSON.parse(rawBody) as {
      key?: string;
      section?: string;
      op?: string;
      payload?: Record<string, unknown>;
    };

    if (body.key !== TEST_SHARED_KEY) {
      return errResp('UNAUTHORIZED', 'Unauthorized request.');
    }
    assert.equal(body.section, 'chat');
    const p = body.payload || {};
    const nowIso = new Date().toISOString();

    switch (body.op) {
      case 'createConversation': {
        const id = String(p.conversationId);
        if (conversations.has(id)) return errResp('CONFLICT', 'Exists');
        const initialText = String(p.initialMessage || '').trim();
        const conv: MockConvRow = {
          conversationId: id,
          customerName: String(p.customerName),
          customerPhone: String(p.customerPhone),
          accessTokenHash: String(p.accessTokenHash),
          status: 'pending',
          createdAt: nowIso,
          updatedAt: nowIso,
          lastMessageAt: initialText ? nowIso : '',
          lastMessagePreview: initialText.slice(0, 120),
          unreadForAdmin: initialText ? 1 : 0,
          unreadForCustomer: 0,
        };
        conversations.set(id, conv);
        let initialMessage: MockMsgRow | null = null;
        if (initialText) {
          const msgId = p.clientMessageId
            ? `msg-c-${String(p.clientMessageId)}`
            : `msg-${messages.length + 1}`;
          initialMessage = {
            messageId: msgId,
            conversationId: id,
            senderType: 'customer',
            messageText: initialText,
            createdAt: nowIso,
            readAt: '',
            messageStatus: 'sent',
          };
          messages.push(initialMessage);
        }
        return okResp({conversation: publicConv(conv), initialMessage});
      }
      case 'listCustomerConversations': {
        const items = (p.items as Array<{conversationId: string; accessTokenHash: string}>) || [];
        const matched = items
          .map((item) => {
            const c = conversations.get(item.conversationId);
            if (!c || c.accessTokenHash !== item.accessTokenHash) return null;
            return publicConv(c);
          })
          .filter(Boolean);
        return okResp(matched);
      }
      case 'verifyCustomerConversation': {
        const c = conversations.get(String(p.conversationId));
        if (!c) return errResp('NOT_FOUND', 'Conversation not found.');
        if (c.accessTokenHash !== String(p.accessTokenHash)) {
          return errResp('FORBIDDEN', 'Unauthorized access to this conversation.');
        }
        return okResp({conversation: publicConv(c)});
      }
      case 'sendCustomerMessage':
      case 'adminSendReply': {
        const senderType = body.op === 'sendCustomerMessage' ? 'customer' : 'pharmacist';
        const c = conversations.get(String(p.conversationId));
        if (!c) return errResp('NOT_FOUND', 'Conversation not found.');
        if (senderType === 'customer' && c.accessTokenHash !== String(p.accessTokenHash)) {
          return errResp('FORBIDDEN', 'Unauthorized access to this conversation.');
        }
        const prefix = senderType === 'customer' ? 'msg-c-' : 'msg-p-';
        const msgId = p.clientMessageId
          ? `${prefix}${String(p.clientMessageId)}`
          : `${prefix}${messages.length + 1}`;
        const existing = messages.find((m) => m.messageId === msgId);
        if (existing) {
          if (existing.conversationId !== c.conversationId) {
            return errResp('CONFLICT', 'Message ID conflict');
          }
          return okResp({message: existing, conversation: publicConv(c), deduplicated: true});
        }
        const msg: MockMsgRow = {
          messageId: msgId,
          conversationId: c.conversationId,
          senderType,
          messageText: String(p.messageText),
          createdAt: new Date(Date.now() + messages.length).toISOString(),
          readAt: '',
          messageStatus: 'sent',
        };
        messages.push(msg);
        c.status = senderType === 'customer' ? 'pending' : 'open';
        c.updatedAt = msg.createdAt;
        c.lastMessageAt = msg.createdAt;
        c.lastMessagePreview = msg.messageText.slice(0, 120);
        if (senderType === 'customer') c.unreadForAdmin += 1;
        else {
          c.unreadForAdmin = 0;
          c.unreadForCustomer += 1;
        }
        return okResp({message: msg, conversation: publicConv(c), deduplicated: false});
      }
      case 'getCustomerMessages':
      case 'adminGetMessages': {
        const c = conversations.get(String(p.conversationId));
        if (!c) return errResp('NOT_FOUND', 'Conversation not found.');
        if (body.op === 'getCustomerMessages' && c.accessTokenHash !== String(p.accessTokenHash)) {
          return errResp('FORBIDDEN', 'Unauthorized access to this conversation.');
        }
        const limit = Number(p.limit || 40);
        const before = String(p.before || '');
        const list = messages
          .filter((m) => m.conversationId === c.conversationId && (!before || m.createdAt < before))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        const hasMore = list.length > limit;
        const slice = hasMore ? list.slice(list.length - limit) : list;
        return okResp({
          conversation: publicConv(c),
          messages: slice,
          hasMore,
          nextBefore: hasMore ? slice[0].createdAt : null,
        });
      }
      case 'markCustomerRead':
      case 'adminMarkRead': {
        const c = conversations.get(String(p.conversationId));
        if (!c) return errResp('NOT_FOUND', 'Conversation not found.');
        if (body.op === 'markCustomerRead' && c.accessTokenHash !== String(p.accessTokenHash)) {
          return errResp('FORBIDDEN', 'Unauthorized access to this conversation.');
        }
        const target = body.op === 'markCustomerRead' ? 'pharmacist' : 'customer';
        let markedCount = 0;
        for (const m of messages) {
          if (m.conversationId === c.conversationId && m.senderType === target && !m.readAt) {
            m.readAt = nowIso;
            m.messageStatus = 'read';
            markedCount += 1;
          }
        }
        if (body.op === 'markCustomerRead') c.unreadForCustomer = 0;
        else c.unreadForAdmin = 0;
        c.updatedAt = nowIso;
        return okResp({conversation: publicConv(c), markedCount, readAt: nowIso});
      }
      case 'adminListConversations': {
        const statusFilter = String(p.status || '');
        const search = String(p.search || '').toLowerCase();
        const all = Array.from(conversations.values());
        const statusCounts = {open: 0, pending: 0, closed: 0};
        let totalUnreadAdmin = 0;
        for (const c of all) {
          totalUnreadAdmin += c.unreadForAdmin;
          statusCounts[c.status] += 1;
        }
        const filtered = all
          .filter((c) => (!statusFilter || c.status === statusFilter))
          .filter((c) => {
            if (!search) return true;
            return `${c.customerName} ${c.customerPhone} ${c.lastMessagePreview}`
              .toLowerCase()
              .includes(search);
          })
          .map(publicConv);
        return okResp({
          conversations: filtered,
          totalCount: filtered.length,
          totalUnreadAdmin,
          statusCounts,
        });
      }
      case 'adminSetStatus': {
        const c = conversations.get(String(p.conversationId));
        if (!c) return errResp('NOT_FOUND', 'Conversation not found.');
        c.status = p.status as 'open' | 'pending' | 'closed';
        c.updatedAt = nowIso;
        return okResp({conversation: publicConv(c)});
      }
      default:
        return errResp('UNSUPPORTED_OP', `Unknown op: ${body.op}`);
    }
  }) as typeof fetch;

  return {
    conversations,
    messages,
    capturedUpstreamBodies,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

let mockHandle: ReturnType<typeof installMockAppsScriptFetch> | null = null;
afterEach(() => {
  mockHandle?.restore();
  mockHandle = null;
});

async function makeAdminCookieHeader(): Promise<string> {
  const {token} = await createSessionToken(TEST_SESSION_SECRET);
  return buildSessionCookieHeader(token, new URL(TEST_ORIGIN)).split(';')[0];
}

function makeReq(
  pathname: string,
  options: {
    method?: string;
    body?: unknown;
    ip?: string;
    headers?: Record<string, string>;
  } = {},
): Request {
  const headers: Record<string, string> = {
    'CF-Connecting-IP': options.ip || '10.0.0.1',
    Origin: TEST_ORIGIN,
    ...(options.headers || {}),
  };
  let body: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  return new Request(`${TEST_ORIGIN}${pathname}`, {
    method: options.method || 'GET',
    headers,
    body,
  });
}

describe('Customer–Pharmacist Chat — Schema & Apps Script Safeguards', () => {
  it('defines ConversationsStore and MessagesStore with exact requested headers in Code.gs', () => {
    const codeGs = fs.readFileSync(path.resolve('apps-script/Code.gs'), 'utf8');
    assert.ok(codeGs.includes("CONVERSATIONS_STORE: 'ConversationsStore'"));
    assert.ok(codeGs.includes("MESSAGES_STORE: 'MessagesStore'"));

    const expectedConvHeaders = [
      'conversationId',
      'customerName',
      'customerPhone',
      'accessTokenHash',
      'status',
      'createdAt',
      'updatedAt',
      'lastMessageAt',
      'lastMessagePreview',
      'unreadForAdmin',
      'unreadForCustomer',
    ];
    for (const h of expectedConvHeaders) {
      assert.ok(codeGs.includes(`'${h}'`), `Missing ConversationsStore header: ${h}`);
    }

    const expectedMsgHeaders = [
      'messageId',
      'conversationId',
      'senderType',
      'messageText',
      'createdAt',
      'readAt',
      'messageStatus',
    ];
    for (const h of expectedMsgHeaders) {
      assert.ok(codeGs.includes(`'${h}'`), `Missing MessagesStore header: ${h}`);
    }

    // Ensure locking, constant-time hash checks, and formula injection escaping exist
    assert.ok(codeGs.includes('withWriteLock_'));
    assert.ok(codeGs.includes('constantTimeEquals_'));
    assert.ok(codeGs.includes('sanitizeFormulaText_'));
  });

  it('validates chat payloads, pagination, statuses, and recovery codes strictly', () => {
    const anon = validateCreateChatConversationPayload({});
    assert.equal(anon.customerName, 'زائر الصيدلية');
    assert.equal(anon.customerPhone, '');

    const named = validateCreateChatConversationPayload({
      customerName: 'سالم محمد',
      customerPhone: '091 234 5678',
      initialMessage: 'مرحباً أحتاج استشارة',
      clientMessageId: 'cmsg-001',
    });
    assert.equal(named.customerName, 'سالم محمد');

    assert.throws(
      () => validateCreateChatConversationPayload({customerName: 'سالم', customerPhone: 'abc'}),
      ValidationError,
    );
    assert.throws(
      () => validateChatMessagePayload({messageText: 'x'.repeat(2001)}),
      ValidationError,
    );
    assert.throws(() => validateChatStatus('archived'), ValidationError);
    assert.equal(validateChatStatus('open'), 'open');
    assert.equal(validateChatStatus('pending'), 'pending');
    assert.equal(validateChatStatus('closed'), 'closed');

    const token = generateChatAccessToken();
    const parsed = parseChatRecoveryCode({recoveryCode: formatRecoveryCode('conv-1234', token)});
    assert.equal(parsed.conversationId, 'conv-1234');
    assert.equal(parsed.accessToken, token);
    assert.throws(() => parseChatRecoveryCode({recoveryCode: '0912345678'}), ValidationError);
    assert.throws(() => validateChatLookupPayload({items: 'bad'}), ValidationError);

    const pag = validateChatPagination(
      new URL('https://albasma.example/api/chat/conversations/conv-1/messages?limit=500&before=2026-12-30T10:00:00.000Z'),
    );
    assert.equal(pag.limit, 100);
    assert.equal(pag.before, '2026-12-30T10:00:00.000Z');
    assert.ok(generateClientMessageId().startsWith('cm-'));
  });
});

describe('Customer–Pharmacist Chat — End-to-End Worker Flow & Security', () => {
  it('creates conversation storing ONLY SHA-256 hash upstream, handles offline messages, replies, read counts, dedupe, status & recovery', async () => {
    mockHandle = installMockAppsScriptFetch();
    const env = makeTestEnv();
    const adminCookie = await makeAdminCookieHeader();

    // 1. Conversation creation
    const createRes = await worker.fetch(
      makeReq('/api/chat/conversations', {
        method: 'POST',
        ip: '198.51.100.1',
        body: {
          customerName: 'فاطمة سالم',
          customerPhone: '0921112233',
          initialMessage: 'السلام عليكم، هل يتوفر فيتامين د؟',
          clientMessageId: 'init-001',
        },
      }),
      env,
    );
    assert.equal(createRes.status, 201);
    const createdJson = (await createRes.json()) as {
      ok: boolean;
      data: {
        conversation: MockConvRow;
        accessToken: string;
        recoveryCode: string;
      };
    };
    assert.equal(createdJson.ok, true);
    const convId = createdJson.data.conversation.conversationId;
    const rawToken = createdJson.data.accessToken;
    const recoveryCode = createdJson.data.recoveryCode;
    const expectedHash = await sha256Hex(rawToken);

    // Ensure raw token NEVER crossed into Google Apps Script; only its hash is stored
    const storedConv = mockHandle.conversations.get(convId)!;
    assert.equal(storedConv.accessTokenHash, expectedHash);
    assert.equal(
      mockHandle.capturedUpstreamBodies.some((b) => b.includes(rawToken)),
      false,
      'Raw customer access token must NEVER be sent to Apps Script!',
    );

    // 2. Unauthorized access blocked (missing token -> 401, wrong token -> 403, admin without cookie -> 401)
    const noTokenRes = await worker.fetch(
      makeReq(`/api/chat/conversations/${convId}/messages`, {ip: '198.51.100.1'}),
      env,
    );
    assert.equal(noTokenRes.status, 401);

    const wrongToken = generateChatAccessToken();
    const wrongTokenRes = await worker.fetch(
      makeReq(`/api/chat/conversations/${convId}/messages`, {
        ip: '198.51.100.1',
        headers: {'X-Chat-Token': wrongToken},
      }),
      env,
    );
    assert.equal(wrongTokenRes.status, 403);

    const adminUnauthRes = await worker.fetch(
      makeReq('/api/admin/chat/conversations', {ip: '198.51.100.1'}),
      env,
    );
    assert.equal(adminUnauthRes.status, 401);

    // 3. Offline customer messages & duplicate request prevention
    const msg1Res = await worker.fetch(
      makeReq(`/api/chat/conversations/${convId}/messages`, {
        method: 'POST',
        ip: '198.51.100.1',
        headers: {'X-Chat-Token': rawToken},
        body: {messageText: 'التركيز المطلوب 5000 وحدة', clientMessageId: 'cust-msg-2'},
      }),
      env,
    );
    assert.equal(msg1Res.status, 201);

    // Duplicate retry with same clientMessageId -> 200 deduplicated, unread count unchanged
    const dupRes = await worker.fetch(
      makeReq(`/api/chat/conversations/${convId}/messages`, {
        method: 'POST',
        ip: '198.51.100.1',
        headers: {'X-Chat-Token': rawToken},
        body: {messageText: 'التركيز المطلوب 5000 وحدة', clientMessageId: 'cust-msg-2'},
      }),
      env,
    );
    assert.equal(dupRes.status, 200);
    const dupJson = (await dupRes.json()) as {data: {deduplicated: boolean; conversation: MockConvRow}};
    assert.equal(dupJson.data.deduplicated, true);
    assert.equal(dupJson.data.conversation.unreadForAdmin, 2);
    assert.equal(mockHandle.messages.length, 2);

    // 4. Cross-device access via recovery code (and rejection of invalid recovery code)
    const badRecover = await worker.fetch(
      makeReq('/api/chat/conversations/recover', {
        method: 'POST',
        ip: '203.0.113.55',
        body: {recoveryCode: `${convId}.${wrongToken}`},
      }),
      env,
    );
    assert.equal(badRecover.status, 403);

    const goodRecover = await worker.fetch(
      makeReq('/api/chat/conversations/recover', {
        method: 'POST',
        ip: '203.0.113.55',
        body: {recoveryCode},
      }),
      env,
    );
    assert.equal(goodRecover.status, 200);

    // Cross-conversation lookup rejects mismatched token
    const lookupRes = await worker.fetch(
      makeReq('/api/chat/conversations/lookup', {
        method: 'POST',
        ip: '203.0.113.55',
        body: {
          items: [
            {conversationId: convId, accessToken: rawToken},
            {conversationId: 'conv-other', accessToken: wrongToken},
          ],
        },
      }),
      env,
    );
    assert.equal(lookupRes.status, 200);
    const lookupJson = (await lookupRes.json()) as {data: MockConvRow[]};
    assert.equal(lookupJson.data.length, 1);
    assert.equal(lookupJson.data[0].conversationId, convId);

    // 5. Admin inbox lists conversation with unreadForAdmin = 2
    const inboxRes = await worker.fetch(
      makeReq('/api/admin/chat/conversations?status=pending&search=فاطمة', {
        ip: '198.51.100.9',
        headers: {Cookie: adminCookie},
      }),
      env,
    );
    assert.equal(inboxRes.status, 200);
    const inboxJson = (await inboxRes.json()) as {
      data: {conversations: MockConvRow[]; totalUnreadAdmin: number};
    };
    assert.equal(inboxJson.data.conversations.length, 1);
    assert.equal(inboxJson.data.totalUnreadAdmin, 2);

    // 6. Pharmacist replies -> status becomes open, unreadForAdmin = 0, unreadForCustomer = 1
    const replyRes = await worker.fetch(
      makeReq(`/api/admin/chat/conversations/${convId}/messages`, {
        method: 'POST',
        ip: '198.51.100.9',
        headers: {Cookie: adminCookie},
        body: {messageText: 'نعم متوفر في الصيدلية بسعر 25 د.ل', clientMessageId: 'pharm-1'},
      }),
      env,
    );
    assert.equal(replyRes.status, 201);
    const replyJson = (await replyRes.json()) as {data: {conversation: MockConvRow}};
    assert.equal(replyJson.data.conversation.status, 'open');
    assert.equal(replyJson.data.conversation.unreadForAdmin, 0);
    assert.equal(replyJson.data.conversation.unreadForCustomer, 1);

    // 7. Customer marks pharmacist reply as read
    const readRes = await worker.fetch(
      makeReq(`/api/chat/conversations/${convId}/read`, {
        method: 'POST',
        ip: '203.0.113.55',
        headers: {'X-Chat-Token': rawToken},
      }),
      env,
    );
    assert.equal(readRes.status, 200);
    const readJson = (await readRes.json()) as {data: {conversation: MockConvRow; markedCount: number}};
    assert.equal(readJson.data.markedCount, 1);
    assert.equal(readJson.data.conversation.unreadForCustomer, 0);

    // 8. Close and reopen conversation
    const closeRes = await worker.fetch(
      makeReq(`/api/admin/chat/conversations/${convId}/status`, {
        method: 'PATCH',
        ip: '198.51.100.9',
        headers: {Cookie: adminCookie},
        body: {status: 'closed'},
      }),
      env,
    );
    assert.equal(closeRes.status, 200);
    assert.equal(((await closeRes.json()) as {data: {conversation: MockConvRow}}).data.conversation.status, 'closed');

    // Customer messaging closed conversation reopens it as pending
    const reopenMsgRes = await worker.fetch(
      makeReq(`/api/chat/conversations/${convId}/messages`, {
        method: 'POST',
        ip: '203.0.113.55',
        headers: {'X-Chat-Token': rawToken},
        body: {messageText: 'سؤال إضافي لو سمحت', clientMessageId: 'cust-reopen-1'},
      }),
      env,
    );
    assert.equal(reopenMsgRes.status, 201);
    assert.equal(
      ((await reopenMsgRes.json()) as {data: {conversation: MockConvRow}}).data.conversation.status,
      'pending',
    );
  });

  it('enforces per-IP rate limiting on conversation creation and recovery attempts', async () => {
    mockHandle = installMockAppsScriptFetch();
    const env = makeTestEnv();

    // Create 10 conversations from same IP (allowed), 11th must return 429
    for (let i = 0; i < 10; i++) {
      const res = await worker.fetch(
        makeReq('/api/chat/conversations', {
          method: 'POST',
          ip: '192.0.2.77',
          body: {customerName: 'عميل اختبار', customerPhone: '0910000001'},
        }),
        env,
      );
      assert.equal(res.status, 201);
    }
    const limitedCreate = await worker.fetch(
      makeReq('/api/chat/conversations', {
        method: 'POST',
        ip: '192.0.2.77',
        body: {customerName: 'عميل اختبار', customerPhone: '0910000001'},
      }),
      env,
    );
    assert.equal(limitedCreate.status, 429);

    // 15 recovery attempts from another IP (403 uniform), 16th must return 429
    const dummyToken = generateChatAccessToken();
    for (let i = 0; i < 15; i++) {
      const res = await worker.fetch(
        makeReq('/api/chat/conversations/recover', {
          method: 'POST',
          ip: '192.0.2.88',
          body: {recoveryCode: `conv-missing.${dummyToken}`},
        }),
        env,
      );
      assert.equal(res.status, 403);
    }
    const limitedRecover = await worker.fetch(
      makeReq('/api/chat/conversations/recover', {
        method: 'POST',
        ip: '192.0.2.88',
        body: {recoveryCode: `conv-missing.${dummyToken}`},
      }),
      env,
    );
    assert.equal(limitedRecover.status, 429);
  });

  it('allows anonymous conversation creation without name or phone and stores only token hash', async () => {
    mockHandle = installMockAppsScriptFetch();
    const env = makeTestEnv();

    const anonRes = await worker.fetch(
      makeReq('/api/chat/conversations', {
        method: 'POST',
        ip: '192.0.2.99',
        body: {},
      }),
      env,
    );
    assert.equal(anonRes.status, 201);
    const anonJson = (await anonRes.json()) as {
      ok: boolean;
      data: {
        conversation: MockConvRow;
        accessToken: string;
        recoveryCode: string;
      };
    };
    assert.equal(anonJson.ok, true);
    assert.equal(anonJson.data.conversation.customerName, 'زائر الصيدلية');
    assert.equal(anonJson.data.conversation.customerPhone, '');
    assert.ok(anonJson.data.accessToken.length >= 32);

    const stored = mockHandle.conversations.get(anonJson.data.conversation.conversationId)!;
    assert.equal(stored.accessTokenHash, await sha256Hex(anonJson.data.accessToken));
    assert.equal(
      mockHandle.capturedUpstreamBodies.some((b) => b.includes(anonJson.data.accessToken)),
      false,
    );

    // Also allow completely empty HTTP body
    const emptyBodyRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/conversations`, {
        method: 'POST',
        headers: {'CF-Connecting-IP': '192.0.2.99', Origin: TEST_ORIGIN},
      }),
      env,
    );
    assert.equal(emptyBodyRes.status, 201);
  });

  it('returns meaningful Arabic errors instead of generic English masking when upstream fails', async () => {
    const originalFetch = globalThis.fetch;
    try {
      const env = makeTestEnv();
      const cases = [
        {code: 'INVALID_SECTION', expectedStatus: 400, mustInclude: 'Google Apps Script'},
        {code: 'UNSUPPORTED_OP', expectedStatus: 400, mustInclude: 'غير مدعومة'},
        {code: 'UNAUTHORIZED', expectedStatus: 401, mustInclude: 'تعذّر التحقق'},
        {code: 'LOCK_TIMEOUT', expectedStatus: 503, mustInclude: 'مشغول'},
        {code: 'INTERNAL_ERROR', expectedStatus: 502, mustInclude: 'خطأ داخلي'},
      ];

      for (let i = 0; i < cases.length; i++) {
        const c = cases[i];
        globalThis.fetch = (async () =>
          new Response(JSON.stringify({ok: false, error: {code: c.code, message: 'Raw upstream message'}}), {
            status: 200,
            headers: {'Content-Type': 'application/json'},
          })) as typeof fetch;

        const res = await worker.fetch(
          makeReq('/api/chat/conversations', {
            method: 'POST',
            ip: `203.0.113.${20 + i}`,
            body: {},
          }),
          env,
        );
        assert.equal(res.status, c.expectedStatus, `Unexpected status for ${c.code}`);
        const json = (await res.json()) as {ok: boolean; error: {code: string; message: string}};
        assert.equal(json.ok, false);
        assert.equal(json.error.code, c.code);
        assert.ok(
          !json.error.message.includes('Unable to complete the requested operation.'),
          `Error ${c.code} must not return generic masked message`,
        );
        assert.ok(
          json.error.message.includes(c.mustInclude),
          `Expected "${c.mustInclude}" in "${json.error.message}"`,
        );
        assert.equal(json.error.message.includes(TEST_SHARED_KEY), false);
      }
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

