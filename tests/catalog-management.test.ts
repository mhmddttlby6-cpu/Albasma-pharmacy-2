import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {afterEach, describe, it} from 'node:test';
import worker from '../worker/index';
import {buildSessionCookieHeader, createSessionToken} from '../worker/auth';
import type {Env} from '../worker/types';
import {
  validateBrandPayload,
  validateProductBatchPayload,
  validateProductMetaSetting,
  validateProductRelationPayload,
  validateReorderItemsPayload,
  validateSubcategoryPayload,
} from '../worker/validation';
import {
  getBatchExpiryStatus,
  normalizeSearchText,
  parseKeywordList,
  searchProductsCatalog,
  summarizeProductBatches,
} from '../src/utils/productSearch';
import {parseProductMetaSetting} from '../src/services/adminApi';
import type {Product, ProductBatch} from '../src/types/pharmacy';

const TEST_SHARED_KEY = 'test-shared-key-1234567890-catalog';
const TEST_ADMIN_SECRET = 'admin-passcode-catalog-123';
const TEST_SESSION_SECRET = 'session-secret-catalog-key-32-chars-minimum!';
const TEST_ORIGIN = 'https://albasma.example';

function makeEnv(): Env {
  return {
    ASSETS: {fetch: async () => new Response('asset', {status: 200})} as unknown as Fetcher,
    APPS_SCRIPT_URL: 'https://script.google.com/macros/s/TEST_CATALOG_ID/exec',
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
    const sheet = this;
    return {
      getValues() {
        const out: unknown[][] = [];
        for (let r = 0; r < numRows; r++) {
          const src = sheet.rows[row - 1 + r] || [];
          const rowOut: unknown[] = [];
          for (let c = 0; c < numCols; c++) {
            rowOut.push(src[col - 1 + c] ?? '');
          }
          out.push(rowOut);
        }
        return out;
      },
      getDisplayValues() {
        return this.getValues().map((r) => r.map((v) => String(v ?? '')));
      },
      setValues(values: unknown[][]) {
        for (let r = 0; r < values.length; r++) {
          const idx = row - 1 + r;
          while (sheet.rows.length <= idx) sheet.rows.push([]);
          for (let c = 0; c < values[r].length; c++) {
            sheet.rows[idx][col - 1 + c] = values[r][c];
          }
        }
      },
      setValue(value: unknown) {
        this.setValues([[value]]);
      },
      setFontWeight() {
        return this;
      },
      setFrozenRows() {
        return this;
      },
    };
  }
  setFrozenRows() {}
  getDataRange() {
    return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn()));
  }
}

function createGasContext(seedSheets: Record<string, unknown[][]>) {
  const sheets = new Map<string, MockSheet>();
  for (const [name, rows] of Object.entries(seedSheets)) {
    sheets.set(name, new MockSheet(name, rows));
  }
  const spreadsheet = {
    getSheetByName(name: string) {
      return sheets.get(name) || null;
    },
    insertSheet(name: string) {
      const s = new MockSheet(name, []);
      sheets.set(name, s);
      return s;
    },
    getSheets() {
      return Array.from(sheets.values());
    },
  };
  const lock = {
    tryLock: () => true,
    waitLock: () => true,
    releaseLock: () => {},
  };
  const props = new Map<string, string>([
    ['APPS_SCRIPT_SHARED_KEY', TEST_SHARED_KEY],
    ['SPREADSHEET_ID', 'mock-spreadsheet-id'],
  ]);
  const sandbox = {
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
    isNaN,
    isFinite,
    parseInt,
    parseFloat,
    encodeURIComponent,
    decodeURIComponent,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => spreadsheet,
      openById: () => spreadsheet,
      flush: () => {},
    },
    LockService: {
      getScriptLock: () => lock,
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => props.get(k) ?? null,
        setProperty: (k: string, v: string) => {
          props.set(k, v);
        },
      }),
    },
    Utilities: {
      getUuid: () => `uuid-${Math.random().toString(36).slice(2, 10)}`,
      base64Decode: (s: string) => Array.from(Buffer.from(s, 'base64')),
      newBlob: (bytes: number[], type: string, name: string) => ({bytes, type, name}),
      DigestAlgorithm: {SHA_256: 'SHA_256'},
      computeDigest: () => [1, 2, 3, 4],
    },
    ContentService: {
      MimeType: {JSON: 'application/json'},
      createTextOutput: (text: string) => {
        const out = {
          text,
          mime: 'text/plain',
          setMimeType(m: string) {
            out.mime = m;
            return out;
          },
          getContent() {
            return out.text;
          },
        };
        return out;
      },
    },
  };
  const code = fs.readFileSync(path.resolve('apps-script/Code.gs'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, {filename: 'apps-script/Code.gs'});
  return {sandbox, sheets};
}

const PRODUCT_HEADERS = [
  'id',
  'name',
  'categoryId',
  'description',
  'price',
  'stock',
  'imageUrl',
  'keywords',
  'featured',
  'active',
  'createdAt',
  'updatedAt',
];

const CATEGORY_HEADERS = ['id', 'name', 'description', 'imageUrl', 'active'];

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function sampleProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p-1',
    sku: 'ALB-1001',
    nameAr: 'بانادول إكسترا',
    nameEn: 'Panadol Extra',
    brand: 'GSK',
    brandId: 'b-gsk',
    categoryId: 'medicines',
    subcategoryId: 'painkillers',
    image: 'https://example.com/panadol.jpg',
    descriptionAr: 'مسكن للصداع والألم',
    descriptionEn: 'Pain reliever',
    price: 12,
    stock: 20,
    minStock: 5,
    unitAr: '24 قرص',
    unitEn: '24 tabs',
    active: true,
    featured: true,
    bestSeller: false,
    recentlyAdded: false,
    createdAt: '2026-01-01T00:00:00Z',
    batchNumber: 'B1',
    expirationDate: '2028-01-01',
    soldCount: 10,
    ...overrides,
  };
}

describe('productSearch utilities', () => {
  it('normalizes Arabic diacritics, hamza/alef, taa marbuta, yaa, and Arabic-Indic digits', () => {
    assert.equal(normalizeSearchText('أَدْوِيَةُ الْأَطْفَالِ ٥٠٠'), 'ادويه الاطفال 500');
    assert.equal(normalizeSearchText('مُستحضرات العنايةِ بـالبشرة'), 'مستحضرات العنايه بالبشره');
    assert.equal(normalizeSearchText('بنادول-إكسترا / 2026'), 'بنادول اكسترا 2026');
  });

  it('parses Arabic and English comma-separated keywords with deduplication', () => {
    const out = parseKeywordList('باراسيتامول، مسكن, باراسيتامول؛ صداع\nPanadol');
    assert.deepEqual(out, ['باراسيتامول', 'مسكن', 'صداع', 'Panadol']);
  });

  it('searches by barcode, SKU, active ingredient, Arabic synonym, and deduplicates', () => {
    const products = [
      {
        ...sampleProduct({id: 'p-1', sku: 'SKU-500', nameAr: 'بنادول أزرق', nameEn: 'Panadol'}),
        barcode: '6281234567890',
        activeIngredient: 'Paracetamol',
        searchSynonyms: ['مسكن صداع', 'خافض حرارة'],
      },
      {
        ...sampleProduct({id: 'p-1', sku: 'SKU-500', nameAr: 'بنادول أزرق', nameEn: 'Panadol'}),
      },
      {
        ...sampleProduct({id: 'p-2', sku: 'SKU-900', nameAr: 'فيتامين سي', nameEn: 'Vitamin C'}),
        barcode: '6289999999999',
        activeIngredient: 'Ascorbic Acid',
      },
    ];
    assert.deepEqual(
      searchProductsCatalog(products, '٦٢٨١٢٣٤٥٦٧٨٩٠').map((p) => p.id),
      ['p-1'],
    );
    assert.deepEqual(
      searchProductsCatalog(products, 'SKU-900').map((p) => p.id),
      ['p-2'],
    );
    assert.deepEqual(
      searchProductsCatalog(products, 'paracetamol').map((p) => p.id),
      ['p-1'],
    );
    assert.deepEqual(
      searchProductsCatalog(products, 'خافض حراره').map((p) => p.id),
      ['p-1'],
    );
  });

  it('classifies batch expiry status and summarizes non-expired quantities', () => {
    const now = new Date('2027-01-01T00:00:00Z');
    assert.equal(getBatchExpiryStatus('2026-12-31', 90, now).status, 'expired');
    assert.equal(getBatchExpiryStatus('2027-02-15', 90, now).status, 'expiring_soon');
    assert.equal(getBatchExpiryStatus('2028-05-01', 90, now).status, 'ok');
    assert.equal(getBatchExpiryStatus('', 90, now).status, 'no_date');

    const batches: ProductBatch[] = [
      {
        id: 'b1',
        productId: 'p-1',
        batchNumber: 'OLD',
        quantity: 10,
        expiryDate: '2025-01-01',
        purchaseDate: '2024-01-01',
        supplier: 'S1',
        costPrice: 5,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'b2',
        productId: 'p-1',
        batchNumber: 'NEW',
        quantity: 4,
        expiryDate: '2030-01-01',
        purchaseDate: '2026-01-01',
        supplier: 'S1',
        costPrice: 6,
        createdAt: '',
        updatedAt: '',
      },
    ];
    const summary = summarizeProductBatches(batches, 5, 90);
    assert.equal(summary.totalQuantity, 14);
    assert.equal(summary.activeNonExpiredQuantity, 4);
    assert.equal(summary.expiredCount, 1);
    assert.equal(summary.isLowStock, true);
  });
});

describe('Worker catalog validators & parseProductMetaSetting round-trip', () => {
  it('validates extended productMeta and drops unsafe URLs on client parse', () => {
    const raw = JSON.stringify({
      'p-1': {
        audiences: ['men'],
        priceVisible: false,
        deliveryAvailable: true,
        shortDescriptionAr: 'وصف مختصر',
        activeIngredient: 'Paracetamol',
        barcode: '6281234567890',
        searchSynonyms: ['صداع', 'حرارة'],
        extraImages: ['https://example.com/a.jpg', 'data:image/png;base64,xxx'],
        videoUrl: 'https://youtube.com/watch?v=123',
        previousPrice: 20,
        discountPrice: 15,
      },
    });
    const parsed = parseProductMetaSetting([{key: 'productMeta', value: raw}]);
    assert.ok(parsed);
    assert.equal(parsed['p-1'].deliveryEligible, true);
    assert.equal(parsed['p-1'].deliveryAvailable, true);
    assert.equal(parsed['p-1'].activeIngredient, 'Paracetamol');
    assert.equal(parsed['p-1'].barcode, '6281234567890');
    assert.deepEqual(parsed['p-1'].extraImages, ['https://example.com/a.jpg']);
    assert.equal(parsed['p-1'].videoUrl, 'https://youtube.com/watch?v=123');

    assert.throws(() =>
      validateProductMetaSetting(
        JSON.stringify({'p-1': {extraImages: ['data:image/png;base64,abc']}}),
      ),
    );
    assert.throws(() =>
      validateProductMetaSetting(JSON.stringify({'p-1': {videoUrl: 'javascript:alert(1)'}})),
    );
  });

  it('rejects self-relations, invalid relation types, and validates subcategory/brand/batch payloads', () => {
    assert.throws(() =>
      validateProductRelationPayload({
        productId: 'p-1',
        relatedProductId: 'p-1',
        relationType: 'similar',
      }),
    );
    assert.throws(() =>
      validateProductRelationPayload({
        productId: 'p-1',
        relatedProductId: 'p-2',
        relationType: 'invalid_type',
      }),
    );
    const rel = validateProductRelationPayload({
      productId: 'p-1',
      relatedProductId: 'p-2',
      relationType: 'alternative',
      sortOrder: 1,
    });
    assert.equal(rel.relationType, 'alternative');

    const sub = validateSubcategoryPayload({name: 'مسكنات', categoryId: 'medicines', sortOrder: 2});
    assert.equal(sub.name, 'مسكنات');

    const brand = validateBrandPayload({
      name: 'CeraVe',
      logoUrl: 'https://example.com/logo.png',
      coverImageUrl: 'https://example.com/cover.png',
    });
    assert.equal(brand.coverImageUrl, 'https://example.com/cover.png');

    const batch = validateProductBatchPayload({
      productId: 'p-1',
      batchNumber: 'B-2027',
      quantity: 15,
      expiryDate: '2027-12-31',
      costPrice: 8.5,
    });
    assert.equal(batch.quantity, 15);

    const reorder = validateReorderItemsPayload({items: [{id: 'a', sortOrder: 1}]});
    assert.equal(reorder.items.length, 1);
  });
});

describe('Apps Script VM + Worker integration for Catalog Management', () => {
  it('enforces existing headers, blocks batches on public GET, validates relations, and syncs non-expired batch stock', async () => {
    const {sandbox, sheets} = createGasContext({
      Products: [
        PRODUCT_HEADERS,
        ['p-1', 'Panadol', 'medicines', 'Desc', 10, 5, 'https://example.com/1.jpg', 'pain', true, true, '', ''],
        ['p-2', 'Brufen', 'medicines', 'Desc', 14, 8, 'https://example.com/2.jpg', 'pain', false, true, '', ''],
      ],
      Categories: [CATEGORY_HEADERS, ['medicines', 'الأدوية', 'desc', '', true]],
      Settings: [['key', 'value']],
      Offers: [['id', 'title', 'description', 'discountType', 'discountValue', 'startDate', 'endDate', 'active']],
      Media: [['id', 'entityType', 'entityId', 'imageUrl', 'driveFileId', 'sortOrder', 'active', 'createdAt']],
    });

    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(_input));
      if (!init?.method || init.method === 'GET') {
        const parameter: Record<string, string> = {};
        url.searchParams.forEach((v, k) => {
          parameter[k] = v;
        });
        const out = (sandbox as unknown as {doGet: (e: unknown) => {getContent: () => string}}).doGet({
          parameter,
        });
        return new Response(out.getContent(), {
          status: 200,
          headers: {'content-type': 'application/json'},
        });
      }
      const out = (sandbox as unknown as {doPost: (e: unknown) => {getContent: () => string}}).doPost({
        postData: {contents: String(init.body || '{}')},
      });
      return new Response(out.getContent(), {
        status: 200,
        headers: {'content-type': 'application/json'},
      });
    }) as typeof fetch;

    const env = makeEnv();

    // 1. Unauthenticated access to admin catalog endpoints is rejected (401)
    for (const ep of [
      '/api/admin/subcategories',
      '/api/admin/brands',
      '/api/admin/product-relations',
      '/api/admin/product-batches',
    ]) {
      const unauth = await worker.fetch(new Request(`${TEST_ORIGIN}${ep}`), env);
      assert.equal(unauth.status, 401, `Expected 401 for ${ep}`);
    }

    // 2. Public doGet blocks productbatches & batches strictly
    for (const blocked of ['productbatches', 'batches']) {
      const res = JSON.parse(
        (sandbox as unknown as {doGet: (e: unknown) => {getContent: () => string}})
          .doGet({parameter: {section: blocked}})
          .getContent(),
      );
      assert.equal(res.ok, false);
      assert.equal(res.error?.code, 'FORBIDDEN');
    }

    const {token} = await createSessionToken(TEST_SESSION_SECRET);
    const cookie = buildSessionCookieHeader(token, new URL(TEST_ORIGIN)).split(';')[0];
    const adminHeaders = {
      cookie,
      'content-type': 'application/json',
      origin: TEST_ORIGIN,
    };

    // 3. Create Subcategory & verify invalid parent category rejected
    const badSub = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/subcategories`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({name: 'Sub', categoryId: 'non-existent'}),
      }),
      env,
    );
    assert.ok(badSub.status >= 400);

    const okSubRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/subcategories`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({name: 'مسكنات', categoryId: 'medicines', sortOrder: 1}),
      }),
      env,
    );
    assert.equal(okSubRes.status, 200);
    const okSubJson = (await okSubRes.json()) as {ok: boolean; data: {id: string}};
    assert.equal(okSubJson.ok, true);

    // 4. Create Brand
    const okBrandRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/brands`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          name: 'CeraVe',
          coverImageUrl: 'https://example.com/cerave-cover.jpg',
          sortOrder: 1,
        }),
      }),
      env,
    );
    assert.equal(okBrandRes.status, 200);

    // 5. ProductRelations: create valid, reject duplicate, reject invalid product ID
    const relRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/product-relations`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          productId: 'p-1',
          relatedProductId: 'p-2',
          relationType: 'alternative',
        }),
      }),
      env,
    );
    assert.equal(relRes.status, 200);

    const dupRelRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/product-relations`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          productId: 'p-1',
          relatedProductId: 'p-2',
          relationType: 'alternative',
        }),
      }),
      env,
    );
    assert.ok(dupRelRes.status >= 400);

    // 6. ProductBatches: add expired + active batch, verify stock NOT overwritten until explicit sync
    await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/product-batches`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          productId: 'p-1',
          batchNumber: 'EXP-2020',
          quantity: 100,
          expiryDate: '2020-01-01',
          costPrice: 5,
        }),
      }),
      env,
    );
    await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/product-batches`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          productId: 'p-1',
          batchNumber: 'OK-2030',
          quantity: 12,
          expiryDate: '2030-01-01',
          costPrice: 6,
        }),
      }),
      env,
    );
    // Stock must remain 5 until explicitly synced
    assert.equal(sheets.get('Products')!.rows[1][5], 5);

    const syncRes = await worker.fetch(
      new Request(`${TEST_ORIGIN}/api/admin/product-batches/sync-stock`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({productId: 'p-1'}),
      }),
      env,
    );
    assert.equal(syncRes.status, 200);
    // Synced stock MUST be 12 (non-expired batch only!)
    assert.equal(sheets.get('Products')!.rows[1][5], 12);

    // 7. Public catalog includes subcategories, brands, productRelations, and NEVER batches
    const pubRes = await worker.fetch(new Request(`${TEST_ORIGIN}/api/catalog`), env);
    assert.equal(pubRes.status, 200);
    const pubJson = (await pubRes.json()) as {
      ok: boolean;
      data: {
        subcategories: unknown[];
        brands: unknown[];
        productRelations: unknown[];
        productBatches?: unknown;
      };
    };
    assert.equal(pubJson.ok, true);
    assert.equal(pubJson.data.subcategories.length, 1);
    assert.equal(pubJson.data.brands.length, 1);
    assert.equal(pubJson.data.productRelations.length, 1);
    assert.equal(pubJson.data.productBatches, undefined);

    // 8. Existing row-1 headers untouched
    assert.deepEqual(sheets.get('Products')!.rows[0], PRODUCT_HEADERS);
    assert.deepEqual(sheets.get('Categories')!.rows[0], CATEGORY_HEADERS);
  });
});
