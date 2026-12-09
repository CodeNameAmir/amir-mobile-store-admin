import test from 'node:test';
import assert from 'node:assert/strict';
import type { OrderRecord } from '../types/admin';
import {
  filterAndSortOrders,
  matchesOrderCarrierAndPaymentFilter,
  matchesOrderFilters,
  matchesOrderPaymentStatusFilter,
  matchesOrderSearch,
} from './orderFilters';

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
    createdAtIso: '2026-03-21T10:00:00Z',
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

test('matchesOrderSearch matches orderCode with hash/Persian digits, phone, tracking code, and item names/SKUs', () => {
  const order = makeSampleOrder({
    orderCode: 'AMIR-1042',
    customerName: 'سارا محمدی',
    customerPhone: '09123456789',
    trackingCode: 'POST-987654',
    items: [
      {
        key: 'item-1',
        productId: 'iphone-16-pro',
        sku: 'APL-16PRO-256-NAT',
        slug: 'iphone-16-pro',
        nameFa: 'آیفون ۱۶ پرو مکس',
        brand: 'Apple',
        image: '',
        colorName: 'تیتانیوم طبیعی',
        colorHex: '#9a948c',
        storageLabel: '256GB',
        warranty: '۱۸ ماهه',
        qty: 1,
        unitPrice: 89_000_000,
        originalUnitPrice: 92_000_000,
        stockCount: 5,
      },
    ],
  });

  assert.equal(matchesOrderSearch(order, '#AMIR-1042'), true);
  assert.equal(matchesOrderSearch(order, 'amir-1042'), true);
  assert.equal(matchesOrderSearch(order, '۱۰۴۲'), true);
  assert.equal(matchesOrderSearch(order, '۰۹۱۲۳۴۵۶۷۸۹'), true);
  assert.equal(matchesOrderSearch(order, 'POST-987654'), true);
  assert.equal(matchesOrderSearch(order, 'APL-16PRO'), true);
  assert.equal(matchesOrderSearch(order, 'آیفون ۱۶'), true);
  assert.equal(matchesOrderSearch(order, 'AMIR-9999'), false);
});

test('matchesOrderPaymentStatusFilter, matchesOrderFilters, and filterAndSortOrders handle multi-criteria and date ranges', () => {
  const orders: OrderRecord[] = [
    makeSampleOrder({
      orderCode: 'AMIR-201',
      city: 'تهران',
      totalAmount: 15_000_000,
      status: 'paid',
      paymentStatus: 'paid',
      trackingCode: 'TRK-11',
      createdAt: '۱۴۰۵/۰۹/۱۵',
      createdAtIso: '2026-12-06T09:00:00Z',
    }),
    makeSampleOrder({
      orderCode: 'AMIR-202',
      city: 'اصفهان',
      totalAmount: 45_000_000,
      status: 'shipped',
      paymentStatus: 'paid',
      trackingCode: '',
      createdAt: '۱۴۰۵/۰۹/۱۷',
      createdAtIso: '2026-12-08T14:00:00Z',
    }),
    makeSampleOrder({
      orderCode: 'AMIR-203',
      city: 'تهران',
      totalAmount: 8_000_000,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      trackingCode: '',
      createdAt: '۱۴۰۵/۰۹/۱۰',
      createdAtIso: '2026-12-01T10:00:00Z',
    }),
  ];

  assert.equal(matchesOrderPaymentStatusFilter(orders[2], 'unpaid'), true);
  assert.equal(matchesOrderPaymentStatusFilter(orders[0], 'paid'), true);

  assert.equal(
    matchesOrderFilters(orders[0], {
      city: 'تهران',
      trackingStatus: 'with_tracking',
      minAmount: 10_000_000,
      maxAmount: 25_000_000,
      datePreset: 'custom',
      dateFrom: '2026-12-05',
      dateTo: '2026-12-07',
    }),
    true
  );

  const byAmountDesc = filterAndSortOrders(orders, {
    paymentStatus: 'paid',
    sort: 'amount_desc',
  });
  assert.deepEqual(
    byAmountDesc.map((o) => o.orderCode),
    ['AMIR-202', 'AMIR-201']
  );

  const last7Days = filterAndSortOrders(
    orders,
    { datePreset: 'last_7_days', sort: 'newest' },
    undefined,
    undefined,
    new Date('2026-12-09T12:00:00+03:30')
  );
  assert.deepEqual(
    last7Days.map((o) => o.orderCode),
    ['AMIR-202', 'AMIR-201']
  );
});
