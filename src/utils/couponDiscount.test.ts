import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCouponForOrderItems } from './couponDiscount';
import type { CouponItem } from '../types/admin';

function makeCoupon(overrides: Partial<CouponItem> = {}): CouponItem {
  return {
    code: 'IPHONE10',
    discountType: 'percent',
    discountValue: 10,
    maxDiscount: null,
    minOrderAmount: 0,
    isActive: true,
    descriptionFa: 'تخفیف ویژه آیفون',
    usageLimit: null,
    usedCount: 0,
    ...overrides,
  };
}

test('product-specific percent coupon only discounts the allowed product in a mixed cart', () => {
  const coupon = makeCoupon({
    discountType: 'percent',
    discountValue: 10,
    allowedProductIds: ['iphone-16-pro'],
  });

  const result = evaluateCouponForOrderItems(coupon, [
    { productId: 'iphone-16-pro', nameFa: 'آیفون ۱۶ پرو', unitPrice: 80_000_000, qty: 1 },
    { productId: 'airpods-pro-2', nameFa: 'ایرپاد پرو ۲', unitPrice: 15_000_000, qty: 2 },
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.isProductRestricted, true);
  assert.equal(result.cartSubtotal, 110_000_000);
  assert.equal(result.eligibleSubtotal, 80_000_000);
  // 10% ONLY on 80,000,000 = 8,000,000 (NOT 11,000,000!)
  assert.equal(result.discountAmount, 8_000_000);
  assert.deepEqual(result.matchedProductIds, ['iphone-16-pro']);
  assert.equal(result.itemDiscounts[0].eligible, true);
  assert.equal(result.itemDiscounts[0].discountAmount, 8_000_000);
  assert.equal(result.itemDiscounts[1].eligible, false);
  assert.equal(result.itemDiscounts[1].discountAmount, 0);
});

test('product-specific fixed coupon never exceeds eligible product subtotal and never discounts other products', () => {
  const coupon = makeCoupon({
    code: 'CASE500',
    discountType: 'fixed',
    discountValue: 1_000_000,
    allowedProductIds: ['magsafe-case'],
  });

  const result = evaluateCouponForOrderItems(coupon, [
    { productId: 'magsafe-case', unitPrice: 400_000, qty: 1 },
    { productId: 'galaxy-s25', unitPrice: 60_000_000, qty: 1 },
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.eligibleSubtotal, 400_000);
  // Capped at 400,000 so the extra 600,000 never discounts galaxy-s25
  assert.equal(result.discountAmount, 400_000);
  assert.equal(result.itemDiscounts[0].discountAmount, 400_000);
  assert.equal(result.itemDiscounts[1].discountAmount, 0);
});

test('product-specific coupon is rejected when none of the allowed products are in the order', () => {
  const coupon = makeCoupon({
    allowedProductIds: ['iphone-16-pro'],
  });

  const result = evaluateCouponForOrderItems(coupon, [
    { productId: 'galaxy-s25', unitPrice: 60_000_000, qty: 1 },
  ]);

  assert.equal(result.valid, false);
  assert.equal(result.discountAmount, 0);
  assert.equal(result.eligibleSubtotal, 0);
  assert.ok(result.error);
});

test('unrestricted coupon (empty allowedProductIds) applies across all items in the cart', () => {
  const coupon = makeCoupon({
    code: 'ALL10',
    discountType: 'percent',
    discountValue: 10,
    allowedProductIds: [],
  });

  const result = evaluateCouponForOrderItems(coupon, [
    { productId: 'iphone-16-pro', unitPrice: 80_000_000, qty: 1 },
    { productId: 'airpods-pro-2', unitPrice: 10_000_000, qty: 1 },
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.isProductRestricted, false);
  assert.equal(result.eligibleSubtotal, 90_000_000);
  assert.equal(result.discountAmount, 9_000_000);
});

test('product-specific coupon matches by slug and enforces maxDiscount cap', () => {
  const coupon = makeCoupon({
    discountType: 'percent',
    discountValue: 20,
    maxDiscount: 5_000_000,
    allowedProductIds: ['iphone-16-pro-max'],
  });

  const result = evaluateCouponForOrderItems(coupon, [
    { productId: 'uuid-1', slug: 'iphone-16-pro-max', unitPrice: 90_000_000, qty: 1 },
    { productId: 'uuid-2', slug: 'watch-ultra', unitPrice: 40_000_000, qty: 1 },
  ]);

  assert.equal(result.valid, true);
  assert.equal(result.eligibleSubtotal, 90_000_000);
  assert.equal(result.discountAmount, 5_000_000);
  assert.equal(result.itemDiscounts[1].discountAmount, 0);
});
