import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  buildOfficialWhatsAppUrl,
  buildWhatsAppOrderMessage,
  getEffectiveWhatsAppNumber,
} from '../src/utils/whatsapp';

describe('WhatsApp-Only Product Order Message Format', () => {
  it('matches the exact requested Arabic template with zero trailing text', () => {
    const message = buildWhatsAppOrderMessage({
      pharmacyName: 'صيدلية البسمة المركزية',
      items: [
        {productId: 'p1', name: 'بنادول إكسترا', quantity: 2, unitPrice: 12.5, lineTotal: 25},
        {productId: 'p2', name: 'فيتامين د 5000 وحدة', quantity: 1, unitPrice: 30, lineTotal: 30},
      ],
      currencyAr: 'د.ل',
    });

    const expected = [
      '🟢 طلب منتجات – صيدلية البسمة المركزية',
      '',
      '📦 المنتجات المطلوبة:',
      '',
      '1. بنادول إكسترا',
      '   الكمية: 2',
      '   سعر الوحدة: 12.5',
      '   الإجمالي: 25',
      '',
      '2. فيتامين د 5000 وحدة',
      '   الكمية: 1',
      '   سعر الوحدة: 30',
      '   الإجمالي: 30',
      '',
      '━━━━━━━━━━━━',
      '💰 إجمالي المنتجات: 55 د.ل',
    ].join('\n');

    assert.equal(message, expected);
  });

  it('strictly omits personal details, delivery info, discounts, notes, and confirmation text', () => {
    const message = buildWhatsAppOrderMessage({
      pharmacyName: 'صيدلية البسمة المركزية',
      items: [{productId: 'p1', name: 'باراسيتامول 500', quantity: 3, unitPrice: 5.5, lineTotal: 16.5}],
      customerName: 'أحمد الليبي',
      customerPhone: '0912345678',
      address: 'طرابلس - حي الأندلس',
      deliveryMethod: 'delivery',
      deliveryFee: 10,
      totalDiscount: 4,
      loyaltyDiscount: 2,
      notes: 'اتصل قبل الوصول',
    });

    assert.equal(message.includes('أحمد الليبي'), false);
    assert.equal(message.includes('0912345678'), false);
    assert.equal(message.includes('حي الأندلس'), false);
    assert.equal(message.includes('اتصل قبل الوصول'), false);
    assert.equal(message.includes('التوصيل'), false);
    assert.equal(message.includes('الخصم'), false);
    assert.equal(message.includes('تنبيه'), false);
    assert.ok(message.endsWith('💰 إجمالي المنتجات: 16.5 د.ل'));
  });

  it('aggregates duplicate products cleanly and avoids floating-point artifacts', () => {
    const message = buildWhatsAppOrderMessage({
      items: [
        {productId: 'dup-1', name: 'كريم مرطب', quantity: 1, unitPrice: 19.99, lineTotal: 19.99},
        {productId: 'dup-1', name: 'كريم مرطب', quantity: 2, unitPrice: 19.99, lineTotal: 39.98},
        {productId: 'p-float', name: 'شامبو طبي', quantity: 3, unitPrice: 0.1, lineTotal: 0.3},
      ],
    });

    assert.ok(message.includes('1. كريم مرطب\n   الكمية: 3\n   سعر الوحدة: 19.99\n   الإجمالي: 59.97'));
    assert.ok(message.includes('2. شامبو طبي\n   الكمية: 3\n   سعر الوحدة: 0.1\n   الإجمالي: 0.3'));
    assert.equal(message.includes('3.'), false);
    assert.ok(message.endsWith('💰 إجمالي المنتجات: 60.27 د.ل'));
  });

  it('encodes Arabic WhatsApp messages safely using encodeURIComponent and settings.whatsapp', () => {
    const message = buildWhatsAppOrderMessage({
      items: [{productId: 'p1', name: 'فيتامين سي 1000', quantity: 1, unitPrice: 20, lineTotal: 20}],
    });
    const url = buildOfficialWhatsAppUrl('+218 91-234-5678', message);
    assert.ok(url.startsWith('https://wa.me/218912345678?text='));
    const encodedPart = url.split('?text=')[1];
    assert.equal(decodeURIComponent(encodedPart), message);

    assert.equal(buildOfficialWhatsAppUrl('', message), '');
    assert.equal(buildOfficialWhatsAppUrl('0912345678', message), '');
    assert.equal(getEffectiveWhatsAppNumber('+218 92 000 1122'), '218920001122');
    assert.equal(getEffectiveWhatsAppNumber('invalid'), '');
  });
});
