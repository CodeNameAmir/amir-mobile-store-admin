import test from 'node:test';
import assert from 'node:assert/strict';
import type { OrderRecord } from '../types/admin';
import { matchesOrderCarrierAndPaymentFilter } from './orderFilters';

function makeSampleOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  return {
    orderCode: 'AMIR-100',
    shaparakRef: '',
    customerName: 'رضا احمدی',
    customerPhone: '09121112233',
    city: 'تهران',
    shippingAddress: 'خیابان ولیعصر، پلاک ۱',
    postalCode: '1234567890',
    deliverySlot: 'standard',
    shippingCarrier: 'tipax',
    shippingMethod: 'tipax',
    paymentMethod: 'snappay_demo',
    couponCode: null,
    subtotal: 20_000_000,
    productDiscount: 0,
    couponDiscount: 0,
    shippingCost: 145_000,
    totalAmount: 20_145_000,
    status: 'paid',
    paymentStatus: 'paid',
    deliveryPin: '1234',
    imeiSample: '',
    items: [],
    createdAt: '۱۴۰۵/۰۱/۰۱',
    ...overrides,
  };
}

test('matchesOrderCarrierAndPaymentFilter matches standard, legacy alias, and custom carrier/payment values', () => {
  const tipaxSnappay = makeSampleOrder();
  const courierOnline = makeSampleOrder({
    orderCode: 'AMIR-101',
    deliverySlot: 'express',
    shippingCarrier: 'tehran_courier',
    shippingMethod: 'tehran_courier',
    paymentMethod: 'online_demo',
    shaparakRef: 'SH-123',
  });
  const pishtazCod = makeSampleOrder({
    orderCode: 'AMIR-102',
    deliverySlot: 'standard',
    shippingCarrier: 'pishtaz',
    shippingMethod: 'pishtaz',
    paymentMethod: 'cod_demo',
    paymentStatus: 'unpaid',
  });
  const customCarrier = makeSampleOrder({
    orderCode: 'AMIR-103',
    deliverySlot: 'standard',
    shippingCarrier: 'chapar_post',
    shippingMethod: 'chapar_post',
    paymentMethod: 'online_demo',
  });

  assert.equal(
    matchesOrderCarrierAndPaymentFilter(tipaxSnappay, {
      shippingCarrier: 'tipax',
      paymentMethod: 'snappay_demo',
    }),
    true
  );
  assert.equal(
    matchesOrderCarrierAndPaymentFilter(tipaxSnappay, {
      shippingCarrier: 'pishtaz',
      paymentMethod: 'all',
    }),
    false
  );
  assert.equal(
    matchesOrderCarrierAndPaymentFilter(courierOnline, {
      shippingCarrier: 'tehran_courier',
      paymentMethod: 'online_demo',
    }),
    true
  );
  assert.equal(
    matchesOrderCarrierAndPaymentFilter(pishtazCod, {
      shippingCarrier: 'pishtaz',
      paymentMethod: 'cod_demo',
    }),
    true
  );
  assert.equal(
    matchesOrderCarrierAndPaymentFilter(customCarrier, {
      shippingCarrier: 'chapar_post',
      paymentMethod: 'online_demo',
    }),
    true
  );
});
