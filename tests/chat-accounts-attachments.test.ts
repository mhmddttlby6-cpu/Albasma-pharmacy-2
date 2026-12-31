import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {afterEach, describe, it} from 'node:test';
import worker from '../worker/index';
import {buildSessionCookieHeader, createSessionToken} from '../worker/auth';
import type {Env} from '../worker/types';
import {resolveSafeInternalRoute} from '../src/components/ChatMessageCard';
import {buildOfficialWhatsAppUrl} from '../src/utils/whatsapp';

const TEST_SHARED_KEY = 'test-shared-key-1234567890-abcdef';
const TEST_ADMIN_SECRET = 'admin-passcode-123456';
const TEST_SESSION_SECRET = 'session-secret-key-at-least-32-chars-long-xyz';
const TEST_ORIGIN = 'https://albasma.example';

function makeEnv(): Env {
  return {
    ASSETS: {fetch: async () => new Response('asset', {status: 200})} as unknown as Fetcher,
    APPS_SCRIPT_URL: 'https://script.google.com/macros/s/TEST_DEPLOYMENT_ID/exec',
    APPS_SCRIPT_SHARED_KEY: TEST_SHARED_KEY,
    ADMIN_SECRET: TEST_ADMIN_SECRET,
    SESSION_SECRET: TEST_SESSION_SECRET,
  };
}

class MockSheet {
  name: string;
  rows: unknown[][];

  constructor(name: string, initialRows: unknown[][] = []) {
    this.name = name;
    this.rows = initialRows.map((r) => [...r]);
  }
  getLastRow() {
    return this.rows.length;
  }
  getLastColumn() {
    return this.rows.reduce((m, r) => Math.max(m, r.length), 0);
  }
  appendRow(values: unknown[]) {
    this.rows.push([...values]);
  }
  getRange(row: number, col: number, numRows = 1, numCols = 1) {
    const self = this;
    return {
      getValues() {
        const out: unknown[][] = [];
        for (let r = 0; r < numRows; r++) {
          const srcRow = self.rows[row - 1 + r] || [];
          const slice: unknown[] = [];
          for (let c = 0; c < numCols; c++) {
            const v = srcRow[col - 1 + c];
            slice.push(v === undefined ? '' : v);
          }
          out.push(slice);
        }
        return out;
      },
      setValues(vals: unknown[][]) {
        for (let r = 0; r < vals.length; r++) {
          const idx = row - 1 + r;
          while (self.rows.length <= idx) self.rows.push([]);
          for (let c = 0; c < vals[r].length; c++) {
            self.rows[idx][col - 1 + c] = vals[r][c];
          }
        }
      },
      getValue() {
        const srcRow = self.rows[row - 1] || [];
        return srcRow[col - 1] === undefined ? '' : srcRow[col - 1];
      },
      setValue(v: unknown) {
        while (self.rows.length <= row - 1) self.rows.push([]);
        self.rows[row - 1][col - 1] = v;
      },
      setNumberFormat() {},
    };
  }
}

class MockSpreadsheet {
  sheets = new Map<string, MockSheet>();

  seed(name: string, rows: unknown[][]) {
    this.sheets.set(name, new MockSheet(name, rows));
  }
  getSheetByName(name: string) {
    return this.sheets.get(name) || null;
  }
  insertSheet(name: string) {
    const s = new MockSheet(name);
    this.sheets.set(name, s);
    return s;
  }
}

/**
 * Loads the REAL apps-script/Code.gs into a clean Node VM context so tests
 * exercise the exact production doPost/doGet logic and sheet header definitions.
 */
function createAppsScriptRuntime() {
  const codePath = path.resolve(process.cwd(), 'apps-script/Code.gs');
  const source = fs.readFileSync(codePath, 'utf8');
  const ss = new MockSpreadsheet();

  ss.seed('Products', [
    ['id', 'name', 'description', 'category', 'price', 'stock', 'imageUrl', 'keywords', 'gender', 'active', 'createdAt', 'updatedAt'],
    ['prod-1', 'كريم مرطب للوجه', 'مرطب طبي مناسب للبشرة الجافة', 'skincare', 45, 10, 'https://example.com/cream.jpg', 'كريم', 'shared', true, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'],
    ['prod-inactive', 'منتج مؤرشف', 'غير نشط', 'skincare', 20, 0, '', '', 'shared', false, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'],
  ]);
  ss.seed('Offers', [
    ['id', 'title', 'titleAr', 'titleEn', 'description', 'descriptionAr', 'descriptionEn', 'discountPercent', 'startDate', 'endDate', 'categoryId', 'productIds', 'targetAudience', 'active'],
    ['off-1', 'عرض العناية بالبشرة', 'عرض العناية بالبشرة', 'Skincare Offer', 'خصم خاص على مستحضرات العناية', 'خصم خاص على مستحضرات العناية', 'Special discount', 20, '2026-01-01', '2026-12-31', 'skincare', 'prod-1', 'shared', true],
  ]);
  ss.seed('Settings', [
    ['key', 'value'],
    ['whatsapp', '218911234567'],
    ['promotionsConfig', JSON.stringify([{id: 'promo-bundle-1', nameAr: 'باقة الشتاء', descriptionAr: 'منتجان بسعر واحد', type: 'bundle', discountType: 'percent', discountValue: 15, bundlePrice: 80, active: true}])],
    ['promoCarouselItems', JSON.stringify([{id: 'slide-1', titleAr: 'تخفيضات الصيف', subtitleAr: 'تصل إلى 30%', imageUrl: 'https://example.com/summer.jpg', targetType: 'discounts', targetValue: '', visible: true}])],
  ]);

  const sandbox: Record<string, unknown> = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    encodeURIComponent,
    decodeURIComponent,
    isFinite,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => (k === 'APPS_SCRIPT_SHARED_KEY' ? TEST_SHARED_KEY : k === 'SPREADSHEET_ID' ? 'MOCK_SS' : null),
      }),
    },
    SpreadsheetApp: {
      openById: () => ss,
      getActiveSpreadsheet: () => ss,
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {},
      }),
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
    },
    ContentService: {
      MimeType: {JSON: 'application/json'},
      createTextOutput: (txt: string) => ({
        _text: txt,
        setMimeType() {
          return this;
        },
      }),
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, {filename: 'Code.gs'});

  return {
    source,
    ss,
    sandbox,
    callPost(body: Record<string, unknown>) {
      const fn = sandbox.doPost as (e: {postData: {contents: string}}) => {_text: string};
      const out = fn({postData: {contents: JSON.stringify(body)}});
      return JSON.parse(out._text) as {ok: boolean; data?: any; error?: {code: string; message: string}};
    },
  };
}

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function installWorkerBackedByRealCodeGs() {
  const runtime = createAppsScriptRuntime();
  const capturedBodies: string[] = [];

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const rawBody = typeof init?.body === 'string' ? init.body : '{}';
    capturedBodies.push(rawBody);
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    const resp = runtime.callPost(parsed);
    return new Response(JSON.stringify(resp), {
      status: 200,
      headers: {'Content-Type': 'application/json'},
    });
  }) as typeof fetch;

  return {runtime, capturedBodies};
}

async function adminHeaders() {
  const {token} = await createSessionToken(TEST_SESSION_SECRET);
  return {
    Origin: TEST_ORIGIN,
    Cookie: buildSessionCookieHeader(token, new URL(TEST_ORIGIN)).split(';')[0],
    'Content-Type': 'application/json',
  };
}

describe('Apps Script schema integrity & static checks', () => {
  it('preserves existing chat headers, adds exact CustomersStore headers, and compiles cleanly', () => {
    const {source, sandbox} = createAppsScriptRuntime();
    // Compile check via Function constructor
    assert.doesNotThrow(() => new Function(source));

    assert.deepEqual(
      Array.from(sandbox.CONVERSATIONS_STORE_HEADERS as string[]),
      [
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
      ],
    );
    assert.deepEqual(
      Array.from(sandbox.MESSAGES_STORE_HEADERS as string[]),
      [
        'messageId',
        'conversationId',
        'senderType',
        'messageText',
        'createdAt',
        'readAt',
        'messageStatus',
      ],
    );
    assert.deepEqual(
      Array.from(sandbox.CUSTOMERS_STORE_HEADERS as string[]),
      [
        'customerId',
        'username',
        'credentialHash',
        'status',
        'conversationIdsJson',
        'createdAt',
        'updatedAt',
        'lastSeenAt',
      ],
    );

    // Zero duplicate top-level function declarations
    const fnMatches = Array.from(source.matchAll(/^function\s+([A-Za-z0-9_]+)\s*\(/gm)).map((m) => m[1]);
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const name of fnMatches) {
      if (seen.has(name)) dupes.push(name);
      seen.add(name);
    }
    assert.deepEqual(dupes, [], `Duplicate functions found: ${dupes.join(', ')}`);
  });
});

describe('Persistent customer accounts, multi-conversations, and recovery', () => {
  it('creates an automatic permanent account with zero personal data, hashes credentials, supports username updates, multiple chats, and cross-device recovery', async () => {
    const {runtime, capturedBodies} = installWorkerBackedByRealCodeGs();
    const env = makeEnv();

    // 1. Auto-create account with empty body
    const createRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/accounts`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json'},
        body: '{}',
      }),
      env,
    );
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as any;
    assert.equal(created.ok, true);
    assert.match(created.data.customer.customerId, /^cust-[a-f0-9]{20}$/);
    assert.equal(created.data.customer.username, '');
    assert.ok(created.data.accessToken.length >= 40);
    assert.equal(
      created.data.recoveryCode,
      `${created.data.customer.customerId}.${created.data.accessToken}`,
    );

    // Confirm raw credential never crosses into Apps Script or CustomersStore
    assert.equal(
      capturedBodies.some((b) => b.includes(created.data.accessToken)),
      false,
    );
    const custSheet = runtime.ss.getSheetByName('CustomersStore')!;
    assert.ok(custSheet);
    assert.match(String(custSheet.rows[1][2]), /^[a-f0-9]{64}$/);
    assert.notEqual(String(custSheet.rows[1][2]), created.data.accessToken);

    const tokenA = created.data.accessToken as string;
    const customerIdA = created.data.customer.customerId as string;

    // 2. Create 2 conversations under the same permanent account
    const conv1Res = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/conversations`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json', 'X-Chat-Token': tokenA},
        body: JSON.stringify({initialMessage: 'سؤالي الأول'}),
      }),
      env,
    );
    assert.equal(conv1Res.status, 201);
    const conv1 = (await conv1Res.json()) as any;
    const conv1Id = conv1.data.conversation.conversationId as string;

    const conv2Res = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/conversations`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json', 'X-Chat-Token': tokenA},
        body: JSON.stringify({initialMessage: 'سؤالي الثاني'}),
      }),
      env,
    );
    assert.equal(conv2Res.status, 201);
    const conv2 = (await conv2Res.json()) as any;
    const conv2Id = conv2.data.conversation.conversationId as string;

    // 3. Update optional username & verify sync to conversations
    const patchRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/account`, {
        method: 'PATCH',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json', 'X-Chat-Token': tokenA},
        body: JSON.stringify({username: 'أم عمر'}),
      }),
      env,
    );
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as any;
    assert.equal(patched.data.customer.username, 'أم عمر');
    assert.equal(patched.data.conversations.length, 2);

    // 4. Cross-device recovery succeeds with valid code and rejects bad code uniformly
    const badRecover = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/accounts/recover`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json'},
        body: JSON.stringify({recoveryCode: `${customerIdA}.${'a'.repeat(43)}`}),
      }),
      env,
    );
    assert.equal(badRecover.status, 403);
    assert.equal(((await badRecover.json()) as any).error.code, 'INVALID_RECOVERY_CODE');

    const goodRecover = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/accounts/recover`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json'},
        body: JSON.stringify({recoveryCode: created.data.recoveryCode}),
      }),
      env,
    );
    assert.equal(goodRecover.status, 200);
    const recovered = (await goodRecover.json()) as any;
    assert.equal(recovered.data.customer.customerId, customerIdA);
    assert.equal(recovered.data.customer.username, 'أم عمر');
    assert.deepEqual(
      recovered.data.conversations.map((c: any) => c.conversationId).sort(),
      [conv1Id, conv2Id].sort(),
    );

    // 5. Cross-customer isolation: Customer B cannot read or post into Customer A's conversation
    const custBRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/accounts`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json'},
        body: '{}',
      }),
      env,
    );
    const custB = (await custBRes.json()) as any;
    const tokenB = custB.data.accessToken as string;

    const hijackRead = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/conversations/${conv1Id}/messages`, {
        method: 'GET',
        headers: {'X-Chat-Token': tokenB},
      }),
      env,
    );
    assert.equal(hijackRead.status, 403);

    // 6. Admin customer accounts endpoint requires auth
    const unauthAdmin = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/chat/customers`, {method: 'GET'}),
      env,
    );
    assert.equal(unauthAdmin.status, 401);

    const aHeaders = await adminHeaders();
    const adminCustRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/chat/customers?search=${encodeURIComponent(customerIdA)}`, {
        method: 'GET',
        headers: aHeaders,
      }),
      env,
    );
    assert.equal(adminCustRes.status, 200);
    const adminCustJson = (await adminCustRes.json()) as any;
    assert.equal(adminCustJson.data.customers.length, 1);
    assert.equal(adminCustJson.data.customers[0].username, 'أم عمر');
    assert.equal(adminCustJson.data.customers[0].conversationCount, 2);
  });

  it('keeps legacy anonymous conversations working and allows safe linking into a permanent account', async () => {
    installWorkerBackedByRealCodeGs();
    const env = makeEnv();

    // Legacy anonymous conversation (no account token)
    const legacyRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/conversations`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json'},
        body: JSON.stringify({initialMessage: 'محادثة قديمة مجهولة'}),
      }),
      env,
    );
    assert.equal(legacyRes.status, 201);
    const legacy = (await legacyRes.json()) as any;
    const legacyConvId = legacy.data.conversation.conversationId as string;
    const legacyToken = legacy.data.accessToken as string;

    // Create permanent account and try linking with WRONG token first
    const accRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/accounts`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json'},
        body: '{}',
      }),
      env,
    );
    const acc = (await accRes.json()) as any;
    const accToken = acc.data.accessToken as string;

    const badLink = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/account/link-conversation`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json', 'X-Chat-Token': accToken},
        body: JSON.stringify({conversationId: legacyConvId, legacyAccessToken: 'x'.repeat(43)}),
      }),
      env,
    );
    assert.equal(badLink.status, 403);

    // Valid link succeeds and account can now read messages using its OWN credential
    const goodLink = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/account/link-conversation`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json', 'X-Chat-Token': accToken},
        body: JSON.stringify({conversationId: legacyConvId, legacyAccessToken: legacyToken}),
      }),
      env,
    );
    assert.equal(goodLink.status, 200);
    assert.equal(((await goodLink.json()) as any).data.linked, true);

    const msgsRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/conversations/${legacyConvId}/messages`, {
        method: 'GET',
        headers: {'X-Chat-Token': accToken},
      }),
      env,
    );
    assert.equal(msgsRes.status, 200);
    const msgsJson = (await msgsRes.json()) as any;
    assert.equal(msgsJson.data.messages[0].messageText, 'محادثة قديمة مجهولة');
  });
});

describe('Product/offer attachments & pharmacist-only WhatsApp action buttons', () => {
  it('resolves real product/offer snapshots, rejects missing refs, blocks customer WhatsApp actions (403), and allows pharmacist WhatsApp buttons without auto-creating orders', async () => {
    const {runtime} = installWorkerBackedByRealCodeGs();
    const env = makeEnv();
    const aHeaders = await adminHeaders();

    const acc = (await (
      await worker.fetch(
        new Request(`${TEST_ORIGIN}/api/chat/accounts`, {
          method: 'POST',
          headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json'},
          body: '{}',
        }),
        env,
      )
    ).json()) as any;
    const accToken = acc.data.accessToken as string;

    const conv = (await (
      await worker.fetch(
        new Request(`${TEST_ORIGIN}/api/chat/conversations`, {
          method: 'POST',
          headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json', 'X-Chat-Token': accToken},
          body: JSON.stringify({}),
        }),
        env,
      )
    ).json()) as any;
    const convId = conv.data.conversation.conversationId as string;

    // Customer attaches real product (no text needed)
    const prodMsgRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/conversations/${convId}/messages`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json', 'X-Chat-Token': accToken},
        body: JSON.stringify({attachment: {type: 'product', id: 'prod-1'}}),
      }),
      env,
    );
    assert.equal(prodMsgRes.status, 201);
    const prodMsg = (await prodMsgRes.json()) as any;
    assert.equal(prodMsg.data.message.attachment.name, 'كريم مرطب للوجه');
    assert.equal(prodMsg.data.message.attachment.price, 45);
    assert.equal(prodMsg.data.message.attachment.linkPath, '/product/prod-1');

    // Customer tries non-existent / inactive product -> 404
    const missingProdRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/conversations/${convId}/messages`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json', 'X-Chat-Token': accToken},
        body: JSON.stringify({attachment: {type: 'product', id: 'prod-inactive'}}),
      }),
      env,
    );
    assert.equal(missingProdRes.status, 404);

    // Customer tries to send a WhatsApp action button -> STRICTLY 403 FORBIDDEN
    const customerWaRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/conversations/${convId}/messages`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json', 'X-Chat-Token': accToken},
        body: JSON.stringify({
          messageText: 'محاولة غير مصرح بها',
          whatsappAction: {purpose: 'complete_purchase'},
        }),
      }),
      env,
    );
    assert.equal(customerWaRes.status, 403);

    // Pharmacist attaches real offer from Offers sheet + promoCarouselItems + sends WhatsApp action button
    const offerReplyRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/chat/conversations/${convId}/messages`, {
        method: 'POST',
        headers: aHeaders,
        body: JSON.stringify({
          messageText: 'هذا العرض متاح حالياً ويمكنك إتمام الطلب عبر واتساب.',
          attachment: {type: 'offer', id: 'off-1'},
          whatsappAction: {
            purpose: 'complete_purchase',
            label: 'إتمام الطلب الآن عبر واتساب',
            message: 'مرحباً صيدلية البسمة، أود إتمام طلبي لمنتج كريم مرطب للوجه.',
          },
        }),
      }),
      env,
    );
    assert.equal(offerReplyRes.status, 201);
    const offerReply = (await offerReplyRes.json()) as any;
    assert.equal(offerReply.data.message.attachment.name, 'عرض العناية بالبشرة');
    assert.equal(offerReply.data.message.attachment.discountLabel, 'خصم 20%');
    assert.equal(offerReply.data.message.whatsappAction.purpose, 'complete_purchase');

    // Bundle promotion from Settings.promotionsConfig resolves to /bundles
    const bundleRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/chat/conversations/${convId}/messages`, {
        method: 'POST',
        headers: aHeaders,
        body: JSON.stringify({attachment: {type: 'offer', id: 'promo-bundle-1'}}),
      }),
      env,
    );
    assert.equal(bundleRes.status, 201);
    const bundleMsg = (await bundleRes.json()) as any;
    assert.equal(bundleMsg.data.message.attachment.linkPath, '/bundles');
    assert.equal(bundleMsg.data.message.attachment.price, 80);

    // Carousel slide from Settings.promoCarouselItems resolves to /discounts
    const slideRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/chat/conversations/${convId}/messages`, {
        method: 'POST',
        headers: aHeaders,
        body: JSON.stringify({attachment: {type: 'offer', id: 'slide-1'}}),
      }),
      env,
    );
    assert.equal(slideRes.status, 201);
    assert.equal(((await slideRes.json()) as any).data.message.attachment.linkPath, '/discounts');

    // Verify no Orders sheet was ever created/mutated by WhatsApp action
    assert.equal(runtime.ss.getSheetByName('Orders'), null);

    // Safe internal link resolver rejects external/protocol-relative/javascript URLs
    assert.deepEqual(resolveSafeInternalRoute('/product/prod-1'), {
      route: 'product',
      opts: {productId: 'prod-1'},
    });
    assert.deepEqual(resolveSafeInternalRoute('javascript:alert(1)'), {route: 'offers'});
    assert.deepEqual(resolveSafeInternalRoute('//evil.example/x'), {route: 'offers'});

    // WhatsApp URL uses settings.whatsapp cleanly
    assert.equal(
      buildOfficialWhatsAppUrl('218911234567', 'مرحباً'),
      'https://wa.me/218911234567?text=%D9%85%D8%B1%D8%AD%D8%A8%D8%A7%D9%8B',
    );
  });
});
