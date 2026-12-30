import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {describe, it} from 'node:test';
import {
  ALLOWED_ADMIN_SETTING_KEYS,
  ValidationError,
  validateSettingEntry,
} from '../worker/validation';
import {
  mergeBrandMediaBackfill,
  parseBrandsSetting,
  parseTopNavItemsSetting,
  resolveProductPrimaryImage,
  resolveSyncedSettingUpdate,
  serializeBrandsForRemote,
  serializeTopNavItemsForRemote,
} from '../src/services/adminApi';
import {resolveAppAssetUrl} from '../src/utils/format';
import {computeNextCarouselScrollLeft} from '../src/hooks/useAutoCarousel';
import {computeRtlPeekOffset} from '../src/hooks/useSwipeGuidance';
import type {Brand, TopNavItemConfig} from '../src/types/pharmacy';

describe('Priority 2 — Worker settings validation (topNavItems & brands)', () => {
  it('includes topNavItems and brands in ALLOWED_ADMIN_SETTING_KEYS', () => {
    assert.equal(ALLOWED_ADMIN_SETTING_KEYS.has('topNavItems'), true);
    assert.equal(ALLOWED_ADMIN_SETTING_KEYS.has('brands'), true);
  });

  it('validates and normalizes valid topNavItems JSON string and array', () => {
    const items: TopNavItemConfig[] = [
      {
        id: 'nav-1',
        labelAr: 'العروض',
        labelEn: 'Offers',
        target: 'offers',
        iconName: 'tag',
        tone: 'blue',
        visible: true,
        order: 1,
      },
      {
        id: 'nav-2',
        labelAr: 'التخفيضات',
        labelEn: '',
        target: 'discounts',
        iconName: 'percent',
        tone: 'mint',
        visible: false,
        order: 2,
      },
    ];
    const fromArray = validateSettingEntry('topNavItems', items);
    const parsedFromArray = JSON.parse(String(fromArray.value));
    assert.equal(parsedFromArray.length, 2);
    assert.equal(parsedFromArray[1].labelEn, 'التخفيضات');

    const fromString = validateSettingEntry('topNavItems', JSON.stringify(items));
    assert.equal(fromString.value, fromArray.value);

    const fromEmpty = validateSettingEntry('topNavItems', '   ');
    assert.equal(fromEmpty.value, '[]');
  });

  it('rejects duplicate IDs, unsafe IDs, invalid target/icon/tone, missing labels, and >24 topNavItems', () => {
    const base = {
      id: 'nav-ok',
      labelAr: 'العروض',
      labelEn: 'Offers',
      target: 'offers',
      iconName: 'tag',
      tone: 'blue',
      visible: true,
      order: 1,
    };

    assert.throws(() => validateSettingEntry('topNavItems', [base, base]), ValidationError);
    assert.throws(() => validateSettingEntry('topNavItems', [{...base, id: '=BAD()'}]), ValidationError);
    assert.throws(() => validateSettingEntry('topNavItems', [{...base, labelAr: '', labelEn: ''}]), ValidationError);
    assert.throws(() => validateSettingEntry('topNavItems', [{...base, target: 'admin'}]), ValidationError);
    assert.throws(() => validateSettingEntry('topNavItems', [{...base, iconName: 'unknown-icon'}]), ValidationError);
    assert.throws(() => validateSettingEntry('topNavItems', [{...base, tone: 'neon'}]), ValidationError);
    assert.throws(() => validateSettingEntry('topNavItems', [{...base, visible: 'yes'}]), ValidationError);

    const tooMany = Array.from({length: 25}, (_, i) => ({...base, id: `nav-${i}`}));
    assert.throws(() => validateSettingEntry('topNavItems', tooMany), ValidationError);
  });

  it('rejects oversized (>45 KB) topNavItems and brands payloads', () => {
    const hugeBrands = Array.from({length: 90}, (_, i) => ({
      id: `brand-${i}`,
      name: `Brand ${i}`,
      nameAr: `علامة ${i}`,
      logo: `https://example.com/images/brand-${i}.webp`,
      descriptionAr: 'و'.repeat(480),
      descriptionEn: 'd'.repeat(480),
      featured: false,
      active: true,
    }));
    assert.throws(() => validateSettingEntry('brands', hugeBrands), ValidationError);

    const hugeString = 'x'.repeat(46000);
    assert.throws(() => validateSettingEntry('topNavItems', hugeString), ValidationError);
    assert.throws(() => validateSettingEntry('brands', hugeString), ValidationError);
  });

  it('validates brands and rejects Base64 data URLs and invalid/oversized logo URLs', () => {
    const validBrand: Brand = {
      id: 'brand-1',
      name: 'La Roche-Posay',
      nameAr: 'لاروش بوزيه',
      logo: 'https://lh3.googleusercontent.com/d/abc123',
      descriptionAr: 'عناية طبية بالبشرة',
      descriptionEn: 'Dermatological skincare',
      featured: true,
      active: true,
    };

    const ok = validateSettingEntry('brands', [validBrand]);
    const parsed = JSON.parse(String(ok.value));
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].logo, validBrand.logo);

    const relativeOk = validateSettingEntry('brands', [{...validBrand, id: 'brand-2', logo: '/images/brand.png'}]);
    assert.equal(JSON.parse(String(relativeOk.value))[0].logo, '/images/brand.png');

    // Reject Base64 data URLs
    assert.throws(
      () => validateSettingEntry('brands', [{...validBrand, logo: 'data:image/png;base64,iVBORw0KGgo='}]),
      ValidationError,
    );
    // Reject HTTP, javascript:, protocol-relative, and >2000-char URLs
    assert.throws(
      () => validateSettingEntry('brands', [{...validBrand, logo: 'http://insecure.example.com/a.png'}]),
      ValidationError,
    );
    assert.throws(
      () => validateSettingEntry('brands', [{...validBrand, logo: 'javascript:alert(1)'}]),
      ValidationError,
    );
    assert.throws(
      () => validateSettingEntry('brands', [{...validBrand, logo: '//cdn.example.com/a.png'}]),
      ValidationError,
    );
    assert.throws(
      () => validateSettingEntry('brands', [{...validBrand, logo: `https://example.com/${'a'.repeat(2010)}.png`}]),
      ValidationError,
    );
    // Reject duplicate IDs and missing names
    assert.throws(() => validateSettingEntry('brands', [validBrand, validBrand]), ValidationError);
    assert.throws(() => validateSettingEntry('brands', [{...validBrand, name: '', nameAr: ''}]), ValidationError);
  });

  it('rejects disallowed or private setting keys', () => {
    assert.throws(() => validateSettingEntry('adminSecret', 'value'), ValidationError);
    assert.throws(() => validateSettingEntry('unknownKey', 'value'), ValidationError);
  });
});

describe('Priority 2 — Cross-device hydration & Drive brand-image compatibility', () => {
  it('roundtrips topNavItems across devices in sorted order', () => {
    const items: TopNavItemConfig[] = [
      {
        id: 'nav-b',
        labelAr: 'الباقات',
        labelEn: 'Bundles',
        target: 'bundles',
        iconName: 'package',
        tone: 'teal',
        visible: true,
        order: 2,
      },
      {
        id: 'nav-a',
        labelAr: 'العروض',
        labelEn: 'Offers',
        target: 'offers',
        iconName: 'tag',
        tone: 'blue',
        visible: true,
        order: 1,
      },
    ];
    const serialized = serializeTopNavItemsForRemote(items);
    const hydrated = parseTopNavItemsSetting([{key: 'topNavItems', value: serialized}]);
    assert.ok(hydrated);
    assert.deepEqual(
      hydrated.map((i) => i.id),
      ['nav-a', 'nav-b'],
    );
  });

  it('hydrates brands and strips Base64/unsafe URLs safely', () => {
    const brands: Brand[] = [
      {
        id: 'b-1',
        name: 'CeraVe',
        nameAr: 'سيرافي',
        logo: 'https://lh3.googleusercontent.com/d/xyz',
        descriptionAr: 'مرطبات',
        descriptionEn: 'Moisturizers',
        featured: true,
        active: true,
      },
    ];
    const serialized = serializeBrandsForRemote(brands);
    const hydrated = parseBrandsSetting([{key: 'brands', value: serialized}]);
    assert.ok(hydrated);
    assert.equal(hydrated[0].logo, 'https://lh3.googleusercontent.com/d/xyz');

    const unsafe = parseBrandsSetting([
      {
        key: 'brands',
        value: JSON.stringify([{...brands[0], logo: 'data:image/jpeg;base64,/9j/4AAQ='}]),
      },
    ]);
    assert.ok(unsafe);
    assert.equal(unsafe[0].logo, '');
  });

  it('prevents empty local defaults or malformed remote data from overwriting existing state', () => {
    const existingBrands: Brand[] = [
      {
        id: 'b-keep',
        name: 'Eucerin',
        nameAr: 'يوسيرين',
        logo: 'https://example.com/eucerin.png',
        descriptionAr: '',
        descriptionEn: '',
        featured: false,
        active: true,
      },
    ];
    // Missing key returns null -> keeps existingBrands
    assert.equal(parseBrandsSetting([]), null);
    assert.deepEqual(resolveSyncedSettingUpdate(parseBrandsSetting([]), existingBrands), existingBrands);

    // Malformed JSON returns null -> keeps existingBrands
    assert.equal(parseBrandsSetting([{key: 'brands', value: '{broken'}]), null);
    assert.deepEqual(
      resolveSyncedSettingUpdate(parseBrandsSetting([{key: 'brands', value: '{broken'}]), existingBrands),
      existingBrands,
    );

    // Explicit empty array from remote IS honored
    const explicitEmpty = parseBrandsSetting([{key: 'brands', value: '[]'}]);
    assert.deepEqual(explicitEmpty, []);
    assert.deepEqual(resolveSyncedSettingUpdate(explicitEmpty, existingBrands), []);
  });

  it('backfills missing brand.logo from legacy Google Drive brand-img- assets without overwriting existing logos', () => {
    const brands: Brand[] = [
      {
        id: 'b-empty',
        name: 'Bioderma',
        nameAr: 'بيوديرما',
        logo: '',
        descriptionAr: '',
        descriptionEn: '',
        featured: false,
        active: true,
      },
      {
        id: 'b-has-logo',
        name: 'Vichy',
        nameAr: 'فيشي',
        logo: 'https://example.com/existing-vichy.png',
        descriptionAr: '',
        descriptionEn: '',
        featured: false,
        active: true,
      },
    ];

    const media = [
      {
        id: 'm1',
        entityType: 'banner' as const,
        entityId: 'brand-img-b-empty',
        imageUrl: 'https://lh3.googleusercontent.com/d/older',
        sortOrder: 1,
      },
      {
        id: 'm2',
        entityType: 'banner' as const,
        entityId: 'brand-img-b-empty',
        imageUrl: 'https://lh3.googleusercontent.com/d/newer',
        sortOrder: 2,
      },
      {
        id: 'm3',
        entityType: 'banner' as const,
        entityId: 'brand-img-b-has-logo',
        imageUrl: 'https://lh3.googleusercontent.com/d/should-not-overwrite',
        sortOrder: 1,
      },
    ];

    const result = mergeBrandMediaBackfill(brands, media);
    assert.equal(result[0].logo, 'https://lh3.googleusercontent.com/d/newer');
    assert.equal(result[1].logo, 'https://example.com/existing-vichy.png');
  });
});

describe('Priority 5 — RTL carousel scrolling & swipe guidance helpers', () => {
  it('advances LTR scrollLeft positively and wraps to 0 at end', () => {
    const step1 = computeNextCarouselScrollLeft({
      scrollLeft: 0,
      scrollWidth: 1000,
      clientWidth: 400,
      step: 200,
      isRtl: false,
    });
    assert.deepEqual(step1, {left: 200, wrapped: false});

    const wrap = computeNextCarouselScrollLeft({
      scrollLeft: 595,
      scrollWidth: 1000,
      clientWidth: 400,
      step: 200,
      isRtl: false,
    });
    assert.deepEqual(wrap, {left: 0, wrapped: true});
  });

  it('advances RTL scrollLeft negatively and wraps to 0 at end', () => {
    const step1 = computeNextCarouselScrollLeft({
      scrollLeft: 0,
      scrollWidth: 1000,
      clientWidth: 400,
      step: 180,
      isRtl: true,
    });
    assert.deepEqual(step1, {left: -180, wrapped: false});

    const clampEnd = computeNextCarouselScrollLeft({
      scrollLeft: -500,
      scrollWidth: 1000,
      clientWidth: 400,
      step: 250,
      isRtl: true,
    });
    assert.deepEqual(clampEnd, {left: -600, wrapped: false});

    const wrap = computeNextCarouselScrollLeft({
      scrollLeft: -598,
      scrollWidth: 1000,
      clientWidth: 400,
      step: 250,
      isRtl: true,
    });
    assert.deepEqual(wrap, {left: 0, wrapped: true});
  });

  it('returns 0 when carousel does not overflow', () => {
    assert.deepEqual(
      computeNextCarouselScrollLeft({
        scrollLeft: 0,
        scrollWidth: 380,
        clientWidth: 400,
        step: 180,
        isRtl: true,
      }),
      {left: 0, wrapped: false},
    );
  });

  it('computes RTL-safe peek offset without shifting container box via CSS transform', () => {
    assert.equal(computeRtlPeekOffset(true, 32), -32);
    assert.equal(computeRtlPeekOffset(false, 32), 32);

    const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    assert.equal(css.includes('swipe-guidance-rtl'), false);
    assert.equal(css.includes('swipe-guidance-ltr'), false);
  });
});

describe('Structural safety & backend contracts', () => {
  it('exposes topNavItems and brands in Apps Script PUBLIC_SETTING_KEYS', () => {
    const codeGs = fs.readFileSync(path.resolve('apps-script/Code.gs'), 'utf8');
    assert.match(codeGs, /PUBLIC_SETTING_KEYS\s*=\s*\{[\s\S]*topNavItems:\s*true[\s\S]*brands:\s*true/);
  });

  it('protects /api/admin/settings writes behind requireAdminSession in Cloudflare Worker', () => {
    const workerSrc = fs.readFileSync(path.resolve('worker/index.ts'), 'utf8');
    assert.match(workerSrc, /requireAdminSession\(/);
    assert.match(workerSrc, /\/api\/admin\/settings/);
  });

  it('confirms Frequently Purchased Together is completely removed from ProductDetailPage.tsx', () => {
    const src = fs.readFileSync(path.resolve('src/pages/customer/ProductDetailPage.tsx'), 'utf8');
    assert.equal(src.includes('frequentlyTogether'), false);
    assert.equal(src.includes('Frequently Purchased Together'), false);
    assert.equal(src.includes('يُشترى معاً بشكل متكرر'), false);
  });

  it('confirms reduced-motion listeners exist in both carousel and swipe-guidance hooks', () => {
    const autoCarousel = fs.readFileSync(path.resolve('src/hooks/useAutoCarousel.ts'), 'utf8');
    const swipeGuidance = fs.readFileSync(path.resolve('src/hooks/useSwipeGuidance.ts'), 'utf8');
    assert.match(autoCarousel, /prefers-reduced-motion:\s*reduce/);
    assert.match(autoCarousel, /addEventListener\?\.\('change'/);
    assert.match(swipeGuidance, /prefers-reduced-motion:\s*reduce/);
    assert.match(swipeGuidance, /addEventListener\?\.\('change'/);
    assert.match(swipeGuidance, /ResizeObserver/);
  });
});

describe('Catalog image resolution & local preset upgrade', () => {
  it('upgrades /src/assets/images/ placeholder to verified Drive media URL without overwriting real HTTPS URLs', () => {
    const driveUrl = 'https://drive.google.com/thumbnail?id=1GvudsJYxOfCef1vi3EFAsWVvGtIwQWxh&sz=w1200';
    assert.equal(
      resolveProductPrimaryImage('/src/assets/images/product_medicines_supplies_1798333768900.jpg', [driveUrl]),
      driveUrl,
    );
    assert.equal(
      resolveProductPrimaryImage('', [driveUrl]),
      driveUrl,
    );
    assert.equal(
      resolveProductPrimaryImage('https://drive.google.com/thumbnail?id=existing&sz=w1200', [driveUrl]),
      'https://drive.google.com/thumbnail?id=existing&sz=w1200',
    );
    assert.equal(
      resolveProductPrimaryImage('/src/assets/images/product_medicines_supplies_1798333768900.jpg', []),
      '/src/assets/images/product_medicines_supplies_1798333768900.jpg',
    );
  });

  it('keeps external URLs untouched in resolveAppAssetUrl', () => {
    const url = 'https://drive.google.com/thumbnail?id=abc&sz=w1200';
    assert.equal(resolveAppAssetUrl(url), url);
    assert.equal(resolveAppAssetUrl(''), '');
    assert.equal(
      resolveAppAssetUrl('/src/assets/images/product_medicines_supplies_1798333768900.jpg'),
      '/src/assets/images/product_medicines_supplies_1798333768900.jpg',
    );
  });
});

