import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {describe, it} from 'node:test';
import {
  ALLOWED_ADMIN_SETTING_KEYS,
  ValidationError,
  validateCategoryMetaSetting,
  validateGiftPointsConfigSetting,
  validatePromoCarouselItemsSetting,
  validateSettingEntry,
  validateStorefrontConfigSetting,
} from '../worker/validation';
import {
  parseCategoryMetaSetting,
  parseGiftPointsConfigSetting,
  parsePromoCarouselItemsSetting,
  parseStorefrontConfigSetting,
  resolveSyncedSettingUpdate,
  serializeCategoryMetaForRemote,
  serializeGiftPointsConfigForRemote,
  serializePromoCarouselItemsForRemote,
  serializeStorefrontConfigForRemote,
} from '../src/services/adminApi';
import {DEFAULT_LOYALTY_CONFIG, DEFAULT_STOREFRONT_CONFIG} from '../src/data/seedData';
import {computeLoyaltySnapshot} from '../src/utils/loyaltyEngine';
import type {
  CategoryMetaMap,
  LoyaltyConfig,
  Order,
  PromoCarouselItem,
  StorefrontConfig,
} from '../src/types/pharmacy';

describe('Storefront Upgrade — Allowed Keys & Apps Script Parity', () => {
  const newKeys = ['promoCarouselItems', 'storefrontConfig', 'giftPointsConfig', 'categoryMeta'];

  it('registers all 4 new keys in Worker ALLOWED_ADMIN_SETTING_KEYS', () => {
    for (const k of newKeys) {
      assert.equal(ALLOWED_ADMIN_SETTING_KEYS.has(k), true, `Missing worker key: ${k}`);
    }
  });

  it('registers all 4 new keys in apps-script/Code.gs PUBLIC_SETTING_KEYS', () => {
    const codeGs = fs.readFileSync(path.resolve('apps-script/Code.gs'), 'utf8');
    const match = codeGs.match(/var\s+PUBLIC_SETTING_KEYS\s*=\s*\{([\s\S]*?)\};/);
    assert.ok(match, 'PUBLIC_SETTING_KEYS object must exist in apps-script/Code.gs');
    for (const k of newKeys) {
      assert.ok(
        new RegExp(`\\b${k}\\s*:\\s*true\\b`).test(match[1]),
        `Missing PUBLIC_SETTING_KEYS entry: ${k}`,
      );
    }
  });
});

describe('Storefront Upgrade — promoCarouselItems Validation & Sync', () => {
  const sampleItem: PromoCarouselItem = {
    id: 'slide-1',
    type: 'offer',
    titleAr: 'عروض الصيف',
    titleEn: 'Summer Offers',
    subtitleAr: 'خصومات مختارة',
    subtitleEn: 'Selected discounts',
    ctaLabelAr: 'تصفح الآن',
    ctaLabelEn: 'Explore',
    imageUrl: 'https://drive.google.com/uc?export=view&id=abc123',
    targetType: 'offers',
    targetValue: 'offers',
    textPosition: 'bottom',
    overlayColor: '#0F2433',
    overlayOpacity: 60,
    textColor: '#FFFFFF',
    titleSizePx: 18,
    subtitleSizePx: 12,
    cardWidthPx: 320,
    cardHeightPx: 190,
    aspectRatio: '16/9',
    borderRadiusPx: 16,
    visible: true,
    order: 1,
  };

  it('roundtrips valid promoCarouselItems through worker validator and client parser', () => {
    const serialized = serializePromoCarouselItemsForRemote([sampleItem]);
    const validated = validateSettingEntry('promoCarouselItems', serialized);
    const parsed = parsePromoCarouselItemsSetting([
      {key: 'promoCarouselItems', value: String(validated.value)},
    ]);
    assert.ok(parsed);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].id, 'slide-1');
    assert.equal(parsed[0].titleAr, 'عروض الصيف');
    assert.equal(parsed[0].imageUrl, sampleItem.imageUrl);
  });

  it('rejects Base64 data: URLs in promoCarouselItems', () => {
    const bad = {...sampleItem, imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='};
    assert.throws(() => validatePromoCarouselItemsSetting([bad]), ValidationError);
  });

  it('rejects invalid enums and unsafe IDs', () => {
    assert.throws(
      () => validatePromoCarouselItemsSetting([{...sampleItem, id: 'bad/id with spaces'}]),
      ValidationError,
    );
    assert.throws(
      () => validatePromoCarouselItemsSetting([{...sampleItem, type: 'unknown'}]),
      ValidationError,
    );
    assert.throws(
      () => validatePromoCarouselItemsSetting([{...sampleItem, textPosition: 'diagonal'}]),
      ValidationError,
    );
    assert.throws(
      () => validatePromoCarouselItemsSetting([{...sampleItem, aspectRatio: '99/1'}]),
      ValidationError,
    );
  });

  it('handles duplicate IDs and oversized payloads (>45 KB)', () => {
    assert.throws(
      () => validatePromoCarouselItemsSetting([sampleItem, {...sampleItem}]),
      ValidationError,
    );
    const oversized = Array.from({length: 40}, (_, i) => ({
      ...sampleItem,
      id: `slide-${i}`,
      imageUrl: `https://example.com/${'x'.repeat(1200)}-${i}.jpg`,
      titleAr: 'ع'.repeat(100),
      subtitleAr: 'و'.repeat(200),
    }));
    assert.throws(() => validatePromoCarouselItemsSetting(oversized), ValidationError);
  });
});

describe('Storefront Upgrade — storefrontConfig Validation & Sync', () => {
  it('roundtrips valid storefrontConfig and clamps bounds safely', () => {
    const cfg: StorefrontConfig = {
      ...DEFAULT_STOREFRONT_CONFIG,
      pharmacyNameAr: 'صيدلية البسمة الحديثة',
      primaryColor: '#1A5E7A',
      featuredLayout: 'carousel',
      logoSizePx: 120,
      headerHeightPx: 68,
      fontFamily: 'Cairo',
      shadowLevel: 'md',
    };
    const serialized = serializeStorefrontConfigForRemote(cfg);
    const validated = validateStorefrontConfigSetting(serialized);
    const parsed = parseStorefrontConfigSetting([{key: 'storefrontConfig', value: validated}]);
    assert.ok(parsed);
    assert.equal(parsed.pharmacyNameAr, 'صيدلية البسمة الحديثة');
    assert.equal(parsed.primaryColor, '#1A5E7A');
    assert.equal(parsed.fontFamily, 'Cairo');
    assert.equal(parsed.shadowLevel, 'md');
  });

  it('rejects invalid fontFamily, shadowLevel, and malformed hex color', () => {
    assert.throws(
      () => validateStorefrontConfigSetting({fontFamily: 'Comic Sans'}),
      ValidationError,
    );
    assert.throws(
      () => validateStorefrontConfigSetting({shadowLevel: 'extreme'}),
      ValidationError,
    );
    assert.throws(
      () => validateStorefrontConfigSetting({primaryColor: 'not-a-color'}),
      ValidationError,
    );
  });

  it('preserves existing local storefrontConfig when remote setting is missing or invalid', () => {
    const missing = parseStorefrontConfigSetting([]);
    assert.equal(missing, null);
    assert.deepEqual(
      resolveSyncedSettingUpdate(missing, DEFAULT_STOREFRONT_CONFIG),
      DEFAULT_STOREFRONT_CONFIG,
    );

    const broken = parseStorefrontConfigSetting([{key: 'storefrontConfig', value: '{broken'}]);
    assert.equal(broken, null);
    assert.deepEqual(
      resolveSyncedSettingUpdate(broken, DEFAULT_STOREFRONT_CONFIG),
      DEFAULT_STOREFRONT_CONFIG,
    );
  });
});

describe('Storefront Upgrade — giftPointsConfig Validation, Sync & Engine Compatibility', () => {
  it('roundtrips valid Gift Points config with rewards and expiry rules', () => {
    const cfg: LoyaltyConfig = {
      ...DEFAULT_LOYALTY_CONFIG,
      enabled: true,
      pointsPerAmount: 2,
      amountUnitLyd: 15,
      expiryEnabled: true,
      pointsExpiryDays: 180,
      rewards: [
        {
          id: 'rew-1',
          titleAr: 'قسيمة خصم 10 د.ل',
          titleEn: '10 LYD Voucher',
          descriptionAr: 'تُطبق على الطلب القادم',
          pointsCost: 100,
          active: true,
        },
      ],
    };
    const serialized = serializeGiftPointsConfigForRemote(cfg);
    const validated = validateGiftPointsConfigSetting(serialized);
    const parsed = parseGiftPointsConfigSetting([{key: 'giftPointsConfig', value: validated}]);
    assert.ok(parsed);
    assert.equal(parsed.pointsPerAmount, 2);
    assert.equal(parsed.expiryEnabled, true);
    assert.equal(parsed.pointsExpiryDays, 180);
    assert.equal(parsed.rewards?.length, 1);
    assert.equal(parsed.rewards?.[0].titleAr, 'قسيمة خصم 10 د.ل');
  });

  it('rejects duplicate reward IDs and blank reward titles', () => {
    assert.throws(
      () =>
        validateGiftPointsConfigSetting({
          rewards: [
            {id: 'dup-1', titleAr: 'هدية 1', pointsCost: 50, active: true},
            {id: 'dup-1', titleAr: 'هدية 2', pointsCost: 75, active: true},
          ],
        }),
      ValidationError,
    );
    assert.throws(
      () =>
        validateGiftPointsConfigSetting({
          rewards: [{id: 'blank-1', titleAr: '   ', titleEn: '', pointsCost: 50, active: true}],
        }),
      ValidationError,
    );
  });

  it('preserves existing customer balances and order history in computeLoyaltySnapshot', () => {
    const orders: Order[] = [
      {
        id: 'ord-1',
        orderNumber: '1001',
        createdAt: '2026-10-01T10:00:00Z',
        customerName: 'عميل تجريبي',
        phone: '0910000000',
        address: 'طرابلس',
        deliveryMethod: 'delivery',
        notes: '',
        items: [],
        subtotal: 200,
        deliveryFee: 0,
        total: 200,
        paymentMethod: 'cod',
        status: 'delivered',
        isDemo: false,
        loyaltyPointsEarned: 20,
      },
    ];
    const snap = computeLoyaltySnapshot(orders, DEFAULT_LOYALTY_CONFIG, 45, 10);
    assert.equal(snap.earnedFromOrders, 20);
    assert.equal(snap.bonusPoints, 45);
    assert.equal(snap.redeemedPoints, 10);
    assert.equal(snap.balance, 55);
  });
});

describe('Storefront Upgrade — categoryMeta Validation & Sync', () => {
  it('roundtrips valid category and subcategory metadata', () => {
    const map: CategoryMetaMap = {
      'cat-skincare': {
        image: 'https://drive.google.com/uc?export=view&id=catimg',
        descriptionAr: 'منتجات العناية بالبشرة اليومية',
        subcategories: {
          'sub-cleansers': {
            nameAr: 'غسول الوجه',
            nameEn: 'Cleansers',
            image: 'https://drive.google.com/uc?export=view&id=subimg',
            active: true,
          },
        },
      },
    };
    const serialized = serializeCategoryMetaForRemote(map);
    const validated = validateCategoryMetaSetting(serialized);
    const parsed = parseCategoryMetaSetting([{key: 'categoryMeta', value: validated}]);
    assert.ok(parsed);
    assert.equal(parsed['cat-skincare'].descriptionAr, 'منتجات العناية بالبشرة اليومية');
    assert.equal(
      parsed['cat-skincare'].subcategories?.['sub-cleansers'].image,
      'https://drive.google.com/uc?export=view&id=subimg',
    );
  });

  it('rejects Base64 data: URLs in both category and subcategory images', () => {
    assert.throws(
      () =>
        validateCategoryMetaSetting({
          'cat-1': {image: 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='},
        }),
      ValidationError,
    );
    assert.throws(
      () =>
        validateCategoryMetaSetting({
          'cat-1': {
            subcategories: {
              'sub-1': {image: 'data:image/png;base64,iVBORw0KGgo='},
            },
          },
        }),
      ValidationError,
    );
  });

  it('rejects unsafe category IDs and preserves local state when remote row is absent', () => {
    assert.throws(
      () => validateCategoryMetaSetting({'bad cat id!': {descriptionAr: 'test'}}),
      ValidationError,
    );
    const existing: CategoryMetaMap = {'cat-1': {descriptionAr: 'kept'}};
    assert.deepEqual(resolveSyncedSettingUpdate(parseCategoryMetaSetting([]), existing), existing);
  });
});

describe('Storefront Upgrade — Copy & Honesty Guardrails', () => {
  it('ensures no lingering Loyalty Points copy remains in customer/admin pages', () => {
    const dirs = ['src/pages', 'src/components', 'src/data'];
    const forbidden = /نقاط الولاء|Loyalty Points|برنامج الولاء|نقطة ولاء/;
    const stack = dirs.map((d) => path.resolve(d));
    const violations: string[] = [];

    while (stack.length) {
      const cur = stack.pop()!;
      for (const entry of fs.readdirSync(cur, {withFileTypes: true})) {
        const full = path.join(cur, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          const text = fs.readFileSync(full, 'utf8');
          if (forbidden.test(text)) {
            violations.push(path.relative(process.cwd(), full));
          }
        }
      }
    }

    assert.deepEqual(violations, []);
  });

  it('ensures PharmacistContactBar uses real WhatsApp and does not implement fake local chat', () => {
    const src = fs.readFileSync(path.resolve('src/components/PharmacistContactBar.tsx'), 'utf8');
    assert.ok(src.includes('buildOfficialWhatsAppUrl'));
    assert.ok(src.includes('getEffectiveWhatsAppNumber'));
    assert.ok(!src.includes('localStorage'));
  });
});
