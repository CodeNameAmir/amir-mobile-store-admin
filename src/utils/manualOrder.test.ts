import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeManualOrderTotals,
  generateManualOrderCode,
  normalizeIranianPhone,
  validateManualOrderInput,
} from './manualOrder';

test('generateManualOrderCode produces ASCII uppercase AMIR-M- code', () => {
  const code = generateManualOrderCode(new Date('2026-12-01T10:00:00Z'));
  assert.match(code, /^AMIR-M-261201-\d{4}$/);
});

test('computeManualOrderTotals calculates subtotal, product discount, tax, and final payable amount', () => {
  const totals = computeManualOrderTotals(
    [
      { unitPrice: 45_000_000, originalUnitPrice: 48_000_000, qty: 2 },
      { unitPrice: 1_500_000, originalUnitPrice: 1_500_000, qty: 1 },
    ],
    250_000,
    1_000_000,
    500_000
  );

  assert.equal(totals.subtotal, 97_500_000);
  assert.equal(totals.itemsSellingTotal, 91_500_000);
  assert.equal(totals.productDiscount, 6_000_000);
  assert.equal(totals.shippingCost, 250_000);
  assert.equal(totals.couponDiscount, 1_000_000);
  assert.equal(totals.taxAmount, 500_000);
  assert.equal(totals.totalAmount, 91_250_000);
});

test('validateManualOrderInput enforces customer fields, Persian digit normalization, taxAmount, and items', () => {
  assert.equal(normalizeIranianPhone('۰۹۱۲-۳۴۵ ۶۷۸۹'), '09123456789');

  const validErrors = validateManualOrderInput({
    customerName: 'سارا محمدی',
    customerPhone: '۰۹۱۲۳۴۵۶۷۸۹',
    city: 'تهران',
    shippingAddress: 'خیابان شریعتی، نرسیده به میرداماد، پلاک ۱۲',
    shippingCost: 0,
    couponDiscount: 0,
    taxAmount: 150_000,
    totalAmount: 45_150_000,
    items: [
      {
        productId: 'iphone-16',
        nameFa: 'آیفون ۱۶',
        brand: 'Apple',
        colorName: 'مشکی',
        storageLabel: '128GB',
        warranty: '۱۸ ماهه شرکتی',
        unitPrice: 45_000_000,
        qty: 1,
      },
    ],
  });
  assert.deepEqual(validErrors, {});

  const invalidErrors = validateManualOrderInput({
    customerName: 'ا',
    customerPhone: '123',
    city: '',
    shippingAddress: 'کم',
    shippingCost: -100,
    couponDiscount: 0,
    taxAmount: -50,
    totalAmount: 0,
    items: [],
  });
  assert.ok(invalidErrors.customerName);
  assert.ok(invalidErrors.customerPhone);
  assert.ok(invalidErrors.city);
  assert.ok(invalidErrors.shippingAddress);
  assert.ok(invalidErrors.items);
  assert.ok(invalidErrors.shippingCost);
  assert.ok(invalidErrors.taxAmount);
});
