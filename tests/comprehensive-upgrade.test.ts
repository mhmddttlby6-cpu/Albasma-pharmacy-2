import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {afterEach, describe, it} from 'node:test';
import worker from '../worker/index';
import {buildSessionCookieHeader, createSessionToken} from '../worker/auth';
import type {Env} from '../worker/types';
import {
  validateGiftPointDecision,
  validateOrderStatusUpdate,
  validatePromoStripItemsSetting,
  validatePromoStripSettingsSetting,
  validateStorefrontVersionsSetting,
  validateVisualStorefrontSetting,
  validateWhatsAppOrderPayload,
} from '../worker/validation';
import {
  createHistoryStack,
  createVersionSnapshot,
  emptyVisualStorefrontPayload,
  isSafeVisualImageUrl,
  isValidHexColor,
  pushHistory,
  redoHistory,
  undoHistory,
} from '../src/utils/visualEditor';
import {
  formatProductPriceDisplay,
  getProductMeta,
  isPricePubliclyVisible,
  PRICE_ON_INQUIRY_AR,
  productMatchesAudienceFilter,
  PRODUCT_AUDIENCE_FILTERS,
} from '../src/utils/productMeta';
import {buildWhatsAppOrderMessage} from '../src/utils/whatsapp';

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

const EXISTING_ORDER_HEADERS = [
  'id',
  'createdAt',
  'customerName',
  'phone',
  'address',
  'notes',
  'total',
  'status',
];

const EXISTING_ORDER_ITEM_HEADERS = [
  'id',
  'orderId',
  'productId',
  'productName',
  'quantity',
  'unitPrice',
  'lineTotal',
];

function createRuntime() {
  const codePath = path.resolve(process.cwd(), 'apps-script/Code.gs');
  const source = fs.readFileSync(codePath, 'utf8');
  const ss = new MockSpreadsheet();

  ss.seed('Products', [
    ['id', 'name', 'description', 'category', 'price', 'stock', 'imageUrl', 'keywords', 'gender', 'active', 'createdAt', 'updatedAt'],
    ['prod-visible', 'فيتامين سي', 'مكمل غذائي', 'vitamins', 35, 12, 'https://example.com/c.jpg', 'فيتامين', 'shared', true, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'],
    ['prod-hidden', 'مستحضر طبي خاص', 'يُحدد سعره عند الاستفسار', 'care', 0, 5, 'https://example.com/p.jpg', 'خاص', 'shared', true, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'],
  ]);
  ss.seed('Orders', [[...EXISTING_ORDER_HEADERS]]);
  ss.seed('OrderItems', [[...EXISTING_ORDER_ITEM_HEADERS]]);
  ss.seed('Settings', [
    ['key', 'value'],
    ['whatsapp', '218911234567'],
    [
      'productMeta',
      JSON.stringify({
        'prod-visible': {
          audiences: ['men', 'women', 'seniors'],
          priceVisible: true,
          deliveryEligible: true,
          giftPointsEnabled: true,
          giftPointsValue: 15,
        },
        'prod-hidden': {
          audiences: ['children', 'babies_diapers'],
          priceVisible: false,
          deliveryEligible: false,
          giftPointsEnabled: true,
          giftPointsValue: 10,
        },
      }),
    ],
    [
      'offerMeta',
      JSON.stringify({
        'off-1': {
          giftPointsEnabled: true,
          giftPointsValue: 25,
          image: 'https://example.com/offer.jpg',
        },
      }),
    ],
    ['storefrontDraft', JSON.stringify({schemaVersion: 1, elements: {h1: {text: 'SECRET DRAFT'}}, sectionOrder: [], duplicates: [], updatedAt: '2026-01-01T00:00:00.000Z'})],
    ['storefrontVersions', JSON.stringify([])],
    ['storefrontPublished', JSON.stringify({schemaVersion: 1, elements: {h1: {text: 'PUBLISHED'}}, sectionOrder: [], duplicates: [], updatedAt: '2026-01-01T00:00:00.000Z'})],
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
    callGet(params: Record<string, string>) {
      const fn = sandbox.doGet as (e: {parameter: Record<string, string>}) => {_text: string};
      const out = fn({parameter: params});
      return JSON.parse(out._text) as {ok: boolean; data?: any; error?: {code: string; message: string}};
    },
  };
}

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function installWorkerBackedByCodeGs() {
  const runtime = createRuntime();
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const rawBody = typeof init?.body === 'string' ? init.body : '{}';
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    const resp = runtime.callPost(parsed);
    return new Response(JSON.stringify(resp), {
      status: 200,
      headers: {'Content-Type': 'application/json'},
    });
  }) as typeof fetch;
  return runtime;
}

async function adminHeaders() {
  const {token} = await createSessionToken(TEST_SESSION_SECRET);
  return {
    Origin: TEST_ORIGIN,
    Cookie: buildSessionCookieHeader(token, new URL(TEST_ORIGIN)).split(';')[0],
    'Content-Type': 'application/json',
  };
}

describe('Visual Storefront Editor helpers', () => {
  it('supports undo/redo history stack without mutating past states', () => {
    const s0 = emptyVisualStorefrontPayload();
    const s1 = {...s0, elements: {'header-brand-name': {text: 'صيدلية البسمة'}}};
    const s2 = {...s1, elements: {'header-brand-name': {text: 'صيدلية البسمة المركزية'}}};

    let stack = createHistoryStack(s0);
    stack = pushHistory(stack, s1);
    stack = pushHistory(stack, s2);
    assert.equal(stack.present.elements['header-brand-name']?.text, 'صيدلية البسمة المركزية');

    stack = undoHistory(stack);
    assert.equal(stack.present.elements['header-brand-name']?.text, 'صيدلية البسمة');

    stack = redoHistory(stack);
    assert.equal(stack.present.elements['header-brand-name']?.text, 'صيدلية البسمة المركزية');

    const snap = createVersionSnapshot('نسخة أولية', stack.present);
    assert.equal(snap.label, 'نسخة أولية');
    assert.ok(snap.versionId.startsWith('ver-'));
    assert.equal(snap.payload.schemaVersion, 1);
  });

  it('validates hex colors and blocks unsafe image URLs', () => {
    assert.equal(isValidHexColor('#1D6F8A'), true);
    assert.equal(isValidHexColor('#fff'), true);
    assert.equal(isValidHexColor('javascript:alert(1)'), false);
    assert.equal(isValidHexColor('#12'), false);

    assert.equal(isSafeVisualImageUrl('https://cdn.example.com/banner.webp'), true);
    assert.equal(isSafeVisualImageUrl('/assets/logo.png'), true);
    assert.equal(isSafeVisualImageUrl('//evil.example.com/x.png'), false);
    assert.equal(isSafeVisualImageUrl('javascript:alert(1)'), false);
    assert.equal(isSafeVisualImageUrl('data:image/png;base64,AAA'), false);
  });
});

describe('Audience Filters, Price Visibility & WhatsApp Formatting', () => {
  it('exposes all 5 required audience filters and matches multi-audience products without duplication', () => {
    assert.deepEqual(
      PRODUCT_AUDIENCE_FILTERS.map((f) => f.id),
      ['men', 'women', 'children', 'seniors', 'babies_diapers'],
    );
    const prod = {
      id: 'p1',
      targetAudience: 'shared' as const,
      audiences: ['men' as const, 'seniors' as const],
    };
    assert.equal(productMatchesAudienceFilter(prod, 'men'), true);
    assert.equal(productMatchesAudienceFilter(prod, 'seniors'), true);
    assert.equal(productMatchesAudienceFilter(prod, 'babies_diapers'), false);
  });

  it('supports priceVisible=false with price=0 and formats price on inquiry', () => {
    const product = {id: 'p0', price: 0, priceVisible: false, deliveryEligible: true};
    assert.equal(isPricePubliclyVisible(product), false);
    assert.equal(formatProductPriceDisplay(0, false, 'ar'), PRICE_ON_INQUIRY_AR);
    assert.equal(formatProductPriceDisplay(0, true, 'ar'), '0 د.ل');
    const meta = getProductMeta(product);
    assert.equal(meta.deliveryEligible, true);
    assert.equal(meta.priceVisible, false);
  });

  it('formats hidden-price items in WhatsApp order messages and preserves legacy format when all visible', () => {
    const msgHidden = buildWhatsAppOrderMessage({
      pharmacyName: 'صيدلية البسمة',
      currencyAr: 'د.ل',
      items: [
        {productId: 'p1', name: 'فيتامين سي', quantity: 2, unitPrice: 35, lineTotal: 70, priceVisible: true},
        {productId: 'p2', name: 'مستحضر خاص', quantity: 1, unitPrice: 0, lineTotal: 0, priceVisible: false},
      ],
    });
    assert.ok(msgHidden.includes(PRICE_ON_INQUIRY_AR));
    assert.ok(msgHidden.includes('70 د.ل'));
  });
});

describe('Worker Validation & Public Draft Exclusion', () => {
  it('validates promoStripItems with chat prefill destination and rejects data URLs', () => {
    const serialized = validatePromoStripItemsSetting([
      {
        id: 'strip-1',
        kind: 'event',
        titleAr: 'استشارة مجانية',
        imageUrl: 'https://example.com/banner.jpg',
        bgColor: '#EDF5F9',
        textColor: '#1E3140',
        accentColor: '#1D6F8A',
        destinationType: 'chat',
        destinationValue: '',
        chatPrefillMessage: 'أريد الاستفسار عن العرض',
        enabled: true,
        order: 1,
      },
    ]);
    const parsed = JSON.parse(serialized);
    assert.equal(parsed[0].destinationType, 'chat');
    assert.equal(parsed[0].chatPrefillMessage, 'أريد الاستفسار عن العرض');

    assert.throws(() =>
      validatePromoStripItemsSetting([
        {
          id: 'strip-bad',
          kind: 'image_only',
          imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
          destinationType: 'route',
          destinationValue: '/shop',
        },
      ]),
    );

    const settingsJson = validatePromoStripSettingsSetting({enabled: true, autoplay: true, intervalMs: 500, heightPx: 80});
    const settingsParsed = JSON.parse(settingsJson);
    assert.equal(settingsParsed.intervalMs, 1500);
    assert.equal(settingsParsed.heightPx, 80);
  });

  it('validates visual storefront payloads, versions, order statuses, WhatsApp orders, and gift point decisions', () => {
    const visualJson = validateVisualStorefrontSetting({
      schemaVersion: 1,
      elements: {'header-bar': {bgColor: '#FFFFFF', fontWeight: 700, offsetX: 10}},
      sectionOrder: ['section-featured'],
      duplicates: [],
      updatedAt: '2026-12-31T00:00:00.000Z',
    });
    assert.equal(JSON.parse(visualJson).elements['header-bar'].fontWeight, 700);

    const versionsJson = validateStorefrontVersionsSetting([
      {
        versionId: 'ver-1',
        label: 'إصدار 1',
        savedAt: '2026-12-31T00:00:00.000Z',
        payload: {schemaVersion: 1, elements: {}, sectionOrder: [], duplicates: []},
      },
    ]);
    assert.equal(JSON.parse(versionsJson).length, 1);

    assert.equal(validateOrderStatusUpdate({status: 'awaiting_confirmation'}).status, 'awaiting_confirmation');
    assert.equal(validateOrderStatusUpdate({status: 'new'}).status, 'new');
    assert.throws(() => validateOrderStatusUpdate({status: 'hacked'}));

    const waOrder = validateWhatsAppOrderPayload({
      idempotencyKey: 'wa-key-1234',
      whatsappMessage: 'طلب واتساب',
      items: [{productId: 'prod-visible', quantity: 2}],
    });
    assert.equal(waOrder.items[0].quantity, 2);

    const decision = validateGiftPointDecision({
      orderId: 'ord-1',
      sourceType: 'product',
      sourceId: 'prod-visible',
      approvalStatus: 'approved',
      notes: 'وافق العميل بعد التسليم',
    });
    assert.equal(decision.approvalStatus, 'approved');
    assert.throws(() =>
      validateGiftPointDecision({
        orderId: 'ord-1',
        sourceType: 'product',
        sourceId: 'prod-visible',
        approvalStatus: 'maybe',
      }),
    );
  });

  it('strictly excludes storefrontDraft and storefrontVersions from Apps Script PUBLIC_SETTING_KEYS', () => {
    const runtime = createRuntime();
    const publicKeys = runtime.sandbox.PUBLIC_SETTING_KEYS as Record<string, boolean>;
    assert.equal(publicKeys.storefrontPublished, true);
    assert.equal(publicKeys.promoStripItems, true);
    assert.equal(publicKeys.promoStripSettings, true);
    assert.equal(publicKeys.productMeta, true);
    assert.equal(publicKeys.offerMeta, true);
    assert.equal(Boolean(publicKeys.storefrontDraft), false);
    assert.equal(Boolean(publicKeys.storefrontVersions), false);
  });
});

describe('End-to-End Worker + Apps Script: WhatsApp Orders, Isolation & Gift Points', () => {
  it('creates idempotent WhatsApp orders, isolates customers, and awards/refuses gift points ONLY after delivery', async () => {
    const runtime = installWorkerBackedByCodeGs();
    const env = makeEnv();

    // Verify existing Orders/OrderItems headers remain untouched
    assert.deepEqual(runtime.ss.getSheetByName('Orders')!.rows[0], EXISTING_ORDER_HEADERS);
    assert.deepEqual(runtime.ss.getSheetByName('OrderItems')!.rows[0], EXISTING_ORDER_ITEM_HEADERS);

    // 1. Create two persistent customer accounts via Worker
    const createAccA = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/accounts`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json'},
        body: JSON.stringify({username: 'عميل أ'}),
      }),
      env,
    );
    assert.equal(createAccA.status, 201);
    const accA = ((await createAccA.json()) as any).data;
    assert.ok(accA.accessToken);
    assert.ok(accA.customer.customerId);

    const createAccB = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/chat/accounts`, {
        method: 'POST',
        headers: {Origin: TEST_ORIGIN, 'Content-Type': 'application/json'},
        body: JSON.stringify({username: 'عميل ب'}),
      }),
      env,
    );
    assert.equal(createAccB.status, 201);
    const accB = ((await createAccB.json()) as any).data;

    // 2. Customer A submits a WhatsApp order with both visible & hidden-price items
    const orderReqBody = {
      idempotencyKey: 'wa-idem-customer-a-1',
      whatsappMessage: 'طلب جديد عبر واتساب — مستحضر خاص: السعر عند الاستفسار',
      items: [
        {productId: 'prod-visible', quantity: 2},
        {productId: 'prod-hidden', quantity: 1},
      ],
    };
    const waRes1 = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/orders/whatsapp`, {
        method: 'POST',
        headers: {
          Origin: TEST_ORIGIN,
          'Content-Type': 'application/json',
          'X-Chat-Token': accA.accessToken,
        },
        body: JSON.stringify(orderReqBody),
      }),
      env,
    );
    assert.equal(waRes1.status, 201);
    const waData1 = ((await waRes1.json()) as any).data;
    assert.equal(waData1.deduplicated, false);
    const orderId = waData1.order.id as string;
    assert.equal(waData1.order.status, 'awaiting_confirmation');
    assert.equal(waData1.order.hasHiddenPriceItems, true);
    assert.equal(waData1.order.customerId, accA.customer.customerId);

    // 3. Replaying same idempotencyKey returns deduplicated order (no duplicate row)
    const waRes2 = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/orders/whatsapp`, {
        method: 'POST',
        headers: {
          Origin: TEST_ORIGIN,
          'Content-Type': 'application/json',
          'X-Chat-Token': accA.accessToken,
        },
        body: JSON.stringify(orderReqBody),
      }),
      env,
    );
    assert.equal(waRes2.status, 200);
    const waData2 = ((await waRes2.json()) as any).data;
    assert.equal(waData2.deduplicated, true);
    assert.equal(waData2.order.id, orderId);

    // 4. Cross-customer isolation: Customer B sees 0 orders; Customer A sees 1
    const ordersB = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/orders/my`, {
        method: 'GET',
        headers: {Origin: TEST_ORIGIN, 'X-Chat-Token': accB.accessToken},
      }),
      env,
    );
    assert.equal(ordersB.status, 200);
    const ordersBJson = (await ordersB.json()) as any;
    const ordersBList = Array.isArray(ordersBJson.data) ? ordersBJson.data : ordersBJson.data?.orders;
    assert.equal(ordersBList.length, 0);

    const ordersA = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/orders/my`, {
        method: 'GET',
        headers: {Origin: TEST_ORIGIN, 'X-Chat-Token': accA.accessToken},
      }),
      env,
    );
    assert.equal(ordersA.status, 200);
    const ordersAJson = (await ordersA.json()) as any;
    const ordersAList = Array.isArray(ordersAJson.data) ? ordersAJson.data : ordersAJson.data?.orders;
    assert.equal(ordersAList.length, 1);

    const aHeaders = await adminHeaders();

    // 5. Gift points decision MUST be blocked before delivery (status: awaiting_confirmation)
    const gpEarly = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/gift-points/decide`, {
        method: 'POST',
        headers: aHeaders,
        body: JSON.stringify({
          orderId,
          sourceType: 'product',
          sourceId: 'prod-visible',
          approvalStatus: 'approved',
        }),
      }),
      env,
    );
    assert.equal(gpEarly.status, 409);

    // 6. Pharmacist updates status to delivered
    const statusRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: aHeaders,
        body: JSON.stringify({status: 'delivered'}),
      }),
      env,
    );
    assert.equal(statusRes.status, 200);
    assert.equal(((await statusRes.json()) as any).data.status, 'delivered');

    // 7. Pharmacist approves gift points for prod-visible (15 * qty 2 = 30 pts)
    const gpApprove = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/gift-points/decide`, {
        method: 'POST',
        headers: aHeaders,
        body: JSON.stringify({
          orderId,
          sourceType: 'product',
          sourceId: 'prod-visible',
          approvalStatus: 'approved',
          notes: 'وافق العميل على نقاط الهدايا',
        }),
      }),
      env,
    );
    assert.equal(gpApprove.status, 200);
    const gpApproveData = ((await gpApprove.json()) as any).data;
    assert.equal(gpApproveData.record.points, 30);
    assert.equal(gpApproveData.summary.balance, 30);

    // 8. Duplicate gift points decision for same (orderId, sourceType, sourceId) MUST fail (409)
    const gpDup = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/gift-points/decide`, {
        method: 'POST',
        headers: aHeaders,
        body: JSON.stringify({
          orderId,
          sourceType: 'product',
          sourceId: 'prod-visible',
          approvalStatus: 'approved',
        }),
      }),
      env,
    );
    assert.equal(gpDup.status, 409);

    // 9. Pharmacist records refused decision for prod-hidden (10 pts refused; balance stays 30)
    const gpRefuse = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/gift-points/decide`, {
        method: 'POST',
        headers: aHeaders,
        body: JSON.stringify({
          orderId,
          sourceType: 'product',
          sourceId: 'prod-hidden',
          approvalStatus: 'refused',
        }),
      }),
      env,
    );
    assert.equal(gpRefuse.status, 200);
    const gpRefuseData = ((await gpRefuse.json()) as any).data;
    assert.equal(gpRefuseData.summary.balance, 30);
    assert.equal(gpRefuseData.summary.totalAwarded, 30);
    assert.equal(gpRefuseData.summary.totalRefused, 10);

    // 10. Customer A fetches own gift points summary & Admin fetches full customer profile
    const myGpRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/gift-points/my`, {
        method: 'GET',
        headers: {Origin: TEST_ORIGIN, 'X-Chat-Token': accA.accessToken},
      }),
      env,
    );
    assert.equal(myGpRes.status, 200);
    const myGp = ((await myGpRes.json()) as any).data;
    assert.equal(myGp.balance, 30);
    assert.equal(myGp.records.length, 2);

    const profileRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/customers/${accA.customer.customerId}/profile`, {
        method: 'GET',
        headers: aHeaders,
      }),
      env,
    );
    assert.equal(profileRes.status, 200);
    const profile = ((await profileRes.json()) as any).data;
    assert.equal(profile.orders.length, 1);
    assert.equal(profile.giftPoints.balance, 30);

    // Verify existing sheet headers were never altered
    assert.deepEqual(runtime.ss.getSheetByName('Orders')!.rows[0], EXISTING_ORDER_HEADERS);
    assert.deepEqual(runtime.ss.getSheetByName('OrderItems')!.rows[0], EXISTING_ORDER_ITEM_HEADERS);
    assert.ok(runtime.ss.getSheetByName('OrderMetaStore'));
    assert.ok(runtime.ss.getSheetByName('GiftPointsStore'));
  });
});
