import test from 'node:test';
import assert from 'node:assert/strict';
import type { OrderRecord, RevenueSeriesPoint } from '../types/admin';
import {
  buildRevenueSeriesFromOrders,
  computeNiceChartScale,
  computePeriodicSalesMetrics,
  getTehranJalaliParts,
  isRevenueEligibleOrder,
  mergeServerAndOrderPeriodicMetrics,
  reconcileDashboardMetrics,
  resolveDashboardSeries,
  resolveOrderDate,
  resolveStatusBreakdown,
} from './salesAnalytics';

function makeOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  return {
    orderCode: 'AMIR-100',
    shaparakRef: 'SH-100',
    customerName: 'علی رضایی',
    customerPhone: '09120000000',
    city: 'تهران',
    shippingAddress: 'خیابان ولیعصر',
    postalCode: '1234567890',
    deliverySlot: 'express',
    couponCode: null,
    subtotal: 10_000_000,
    productDiscount: 0,
    couponDiscount: 0,
    shippingCost: 0,
    totalAmount: 10_000_000,
    status: 'paid',
    paymentStatus: 'paid',
    deliveryPin: '1234',
    imeiSample: '350000000000001',
    items: [],
    createdAt: '2026-12-01T08:00:00.000Z',
    createdAtIso: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

test('isRevenueEligibleOrder excludes cancelled, expired, returned, failed, and unpaid pending_payment', () => {
  assert.equal(isRevenueEligibleOrder(makeOrder({ status: 'paid' })), true);
  assert.equal(isRevenueEligibleOrder(makeOrder({ status: 'delivered' })), true);
  assert.equal(isRevenueEligibleOrder(makeOrder({ status: 'cancelled' })), false);
  assert.equal(isRevenueEligibleOrder(makeOrder({ status: 'expired' })), false);
  assert.equal(isRevenueEligibleOrder(makeOrder({ status: 'returned' })), false);
  assert.equal(isRevenueEligibleOrder(makeOrder({ status: 'paid', paymentStatus: 'refunded' })), false);
  assert.equal(isRevenueEligibleOrder(makeOrder({ status: 'pending_payment', paymentStatus: 'unpaid' })), false);
  assert.equal(isRevenueEligibleOrder(makeOrder({ status: 'pending_payment', paymentStatus: 'paid' })), true);
});

test('computePeriodicSalesMetrics calculates Tehran today, monthly, annual, and AOV accurately', () => {
  // 2026-12-01 in Tehran is 1405-09-10 (Azar 1405)
  const now = new Date('2026-12-01T10:00:00+03:30');
  const nowJalali = getTehranJalaliParts(now);

  const sameMonthEarlierDay = new Date('2026-11-25T10:00:00+03:30'); // Azar 4, 1405
  const sameYearEarlierMonth = new Date('2026-06-15T10:00:00+03:30'); // Khordad 1405
  const previousYear = new Date('2025-11-25T10:00:00+03:30'); // Azar 1404

  const orders: OrderRecord[] = [
    makeOrder({
      orderCode: 'ORD-TODAY-1',
      totalAmount: 40_000_000,
      createdAtIso: now.toISOString(),
      createdAt: now.toISOString(),
    }),
    makeOrder({
      orderCode: 'ORD-TODAY-CANCELLED',
      status: 'cancelled',
      totalAmount: 99_000_000,
      createdAtIso: now.toISOString(),
      createdAt: now.toISOString(),
    }),
    makeOrder({
      orderCode: 'ORD-MONTH-1',
      totalAmount: 25_000_000,
      createdAtIso: sameMonthEarlierDay.toISOString(),
      createdAt: sameMonthEarlierDay.toISOString(),
    }),
    makeOrder({
      orderCode: 'ORD-YEAR-1',
      totalAmount: 15_000_000,
      createdAtIso: sameYearEarlierMonth.toISOString(),
      createdAt: sameYearEarlierMonth.toISOString(),
    }),
    makeOrder({
      orderCode: 'ORD-PREV-YEAR',
      totalAmount: 20_000_000,
      createdAtIso: previousYear.toISOString(),
      createdAt: previousYear.toISOString(),
    }),
  ];

  const metrics = computePeriodicSalesMetrics(orders, now);
  assert.equal(metrics.todayRevenue, 40_000_000);
  assert.equal(metrics.todayOrders, 1);
  assert.equal(metrics.monthlyRevenue, 65_000_000);
  assert.equal(metrics.monthlyOrders, 2);
  assert.equal(metrics.annualRevenue, 80_000_000);
  assert.equal(metrics.annualOrders, 3);
  assert.equal(metrics.confirmedRevenue, 100_000_000);
  assert.equal(metrics.confirmedOrders, 4);
  assert.equal(metrics.averageOrderValue, 25_000_000);
  assert.ok(metrics.currentYearLabel.length > 0);
  assert.ok(nowJalali.year >= 1404);
});

test('buildRevenueSeriesFromOrders generates daily, weekly, monthly, and annual Persian buckets', () => {
  const now = new Date('2026-12-01T10:00:00+03:30');
  const orders: OrderRecord[] = [
    makeOrder({
      orderCode: 'O1',
      totalAmount: 30_000_000,
      createdAtIso: now.toISOString(),
    }),
    makeOrder({
      orderCode: 'O2',
      totalAmount: 10_000_000,
      createdAtIso: '2025-12-01T10:00:00+03:30',
    }),
  ];

  const daily = buildRevenueSeriesFromOrders(orders, 'daily', { now });
  assert.equal(daily.length, 14);
  assert.equal(daily[daily.length - 1].revenue, 30_000_000);
  assert.equal(daily[daily.length - 1].ordersCount, 1);

  const weekly = buildRevenueSeriesFromOrders(orders, 'weekly', { now });
  assert.equal(weekly.length, 8);
  assert.equal(weekly[weekly.length - 1].revenue, 30_000_000);

  const monthly = buildRevenueSeriesFromOrders(orders, 'monthly', { now });
  assert.equal(monthly.length, 12);
  assert.equal(monthly[monthly.length - 1].revenue, 30_000_000);

  const annual = buildRevenueSeriesFromOrders(orders, 'annual', { now });
  assert.ok(annual.length >= 3);
  assert.equal(annual[annual.length - 1].revenue, 30_000_000);
  assert.equal(annual[annual.length - 2].revenue, 10_000_000);
});

test('resolveDashboardSeries falls back to order-computed series when backend ignores granularity', () => {
  const now = new Date('2026-12-01T10:00:00+03:30');
  const staticDaily: RevenueSeriesPoint[] = [
    { label: '۹ آذر', revenue: 100, ordersCount: 1 },
    { label: '۱۰ آذر', revenue: 200, ordersCount: 2 },
  ];
  const orders = [
    makeOrder({
      orderCode: 'O1',
      totalAmount: 5_000_000,
      createdAtIso: now.toISOString(),
    }),
  ];

  const monthlyResolved = resolveDashboardSeries({
    serverSeries: staticDaily,
    dailyBaselineSeries: staticDaily,
    orders,
    granularity: 'monthly',
    now,
  });

  assert.equal(monthlyResolved.length, 12);
  assert.equal(monthlyResolved[11].revenue, 5_000_000);

  const merged = mergeServerAndOrderPeriodicMetrics(
    {
      totalProducts: 5,
      inStockProducts: 5,
      outOfStockProducts: 0,
      lowStockCount: 0,
      totalOrders: 1,
      pendingOrdersCount: 1,
      totalCustomers: 1,
      confirmedRevenue: 5_000_000,
    },
    computePeriodicSalesMetrics(orders, now)
  );
  assert.equal(merged.todayRevenue, 5_000_000);
  assert.equal(merged.monthlyRevenue, 5_000_000);

  const zeroServerDaily: RevenueSeriesPoint[] = [
    { label: '۹ آذر', revenue: 0, ordersCount: 0 },
    { label: '۱۰ آذر', revenue: 0, ordersCount: 0 },
  ];
  const dailyFallback = resolveDashboardSeries({
    serverSeries: zeroServerDaily,
    orders,
    granularity: 'daily',
    now,
  });
  assert.equal(dailyFallback.length, 14);
  assert.equal(dailyFallback[13].revenue, 5_000_000);
  assert.equal(dailyFallback[13].ordersCount, 1);

  const emptyOrdersKeepServer = resolveDashboardSeries({
    serverSeries: zeroServerDaily,
    orders: [],
    granularity: 'daily',
    now,
  });
  assert.equal(emptyOrdersKeepServer.length, 2);
});

test('resolveStatusBreakdown falls back to computing status counts from orders when server breakdown is empty or zeroed', () => {
  const orders: OrderRecord[] = [
    makeOrder({ orderCode: 'O1', status: 'paid' }),
    makeOrder({ orderCode: 'O2', status: 'paid' }),
    makeOrder({ orderCode: 'O3', status: 'delivered' }),
    makeOrder({ orderCode: 'O4', status: 'cancelled' }),
  ];

  assert.deepEqual(resolveStatusBreakdown([], orders), [
    { status: 'paid', count: 2 },
    { status: 'delivered', count: 1 },
    { status: 'cancelled', count: 1 },
  ]);

  assert.deepEqual(
    resolveStatusBreakdown([{ status: 'paid', count: 0 }], orders),
    [
      { status: 'paid', count: 2 },
      { status: 'delivered', count: 1 },
      { status: 'cancelled', count: 1 },
    ]
  );

  assert.deepEqual(
    resolveStatusBreakdown([{ status: 'shipped', count: 5 }], orders),
    [{ status: 'shipped', count: 5 }]
  );

  // When serverBreakdown is incomplete (orders.length > serverTotal), recompute from orders
  assert.deepEqual(
    resolveStatusBreakdown([{ status: ' Paid ', count: 1 } as unknown as { status: 'paid'; count: number }], orders),
    [
      { status: 'paid', count: 2 },
      { status: 'delivered', count: 1 },
      { status: 'cancelled', count: 1 },
    ]
  );
});

test('resolveOrderDate parses numeric Jalali and Persian month-name dates without createdAtIso', () => {
  const numericJalali = resolveOrderDate({
    createdAt: '۱۴۰۵/۰۹/۱۰، ۱۴:۳۰',
  });
  assert.ok(numericJalali);
  assert.deepEqual(getTehranJalaliParts(numericJalali), { year: 1405, month: 9, day: 10 });

  const namedJalali = resolveOrderDate({
    createdAt: '۱۱ آذر ۱۴۰۵،\u200f ۱۴:۲۰',
  });
  assert.ok(namedJalali);
  assert.deepEqual(getTehranJalaliParts(namedJalali), { year: 1405, month: 9, day: 11 });
});

test('buildRevenueSeriesFromOrders auto-anchors to latest order when recent window is empty', () => {
  const now = new Date('2026-12-01T10:00:00+03:30');
  const olderOrders = [
    makeOrder({
      orderCode: 'OLD-1',
      totalAmount: 45_000_000,
      createdAt: '۱۱ مهر ۱۴۰۴، ۱۴:۰۰',
      createdAtIso: undefined,
    }),
  ];

  const daily = buildRevenueSeriesFromOrders(olderOrders, 'daily', { now });
  assert.equal(daily.length, 14);
  assert.equal(daily.reduce((s, p) => s + p.revenue, 0), 45_000_000);

  const weekly = buildRevenueSeriesFromOrders(olderOrders, 'weekly', { now });
  assert.equal(weekly.length, 8);
  assert.equal(weekly.reduce((s, p) => s + p.revenue, 0), 45_000_000);

  const monthly = buildRevenueSeriesFromOrders(olderOrders, 'monthly', { now });
  assert.equal(monthly.length, 12);
  assert.equal(monthly.reduce((s, p) => s + p.revenue, 0), 45_000_000);

  const annual = buildRevenueSeriesFromOrders(olderOrders, 'annual', { now });
  assert.equal(annual.reduce((s, p) => s + p.revenue, 0), 45_000_000);
});

test('resolveDashboardSeries replaces zero-revenue server points and daily-shaped monthly responses without baseline', () => {
  const now = new Date('2026-12-01T10:00:00+03:30');
  const orders = [
    makeOrder({
      orderCode: 'O-1',
      totalAmount: 18_000_000,
      createdAtIso: now.toISOString(),
    }),
  ];

  // Server returned ordersCount > 0 but revenue = 0
  const zeroRevSeries: RevenueSeriesPoint[] = [
    { label: '۱۰ آذر', revenue: 0, ordersCount: 2 },
  ];
  const fixedDaily = resolveDashboardSeries({
    serverSeries: zeroRevSeries,
    orders,
    granularity: 'daily',
    now,
  });
  assert.equal(fixedDaily.length, 14);
  assert.equal(fixedDaily[13].revenue, 18_000_000);

  // Server returned daily-shaped labels for monthly granularity with no dailyBaselineSeries
  const dailyShapedForMonthly: RevenueSeriesPoint[] = [
    { label: '۹ آذر', revenue: 5_000_000, ordersCount: 1 },
    { label: '۱۰ آذر', revenue: 7_000_000, ordersCount: 1 },
  ];
  const fixedMonthly = resolveDashboardSeries({
    serverSeries: dailyShapedForMonthly,
    dailyBaselineSeries: [],
    orders,
    granularity: 'monthly',
    now,
  });
  assert.equal(fixedMonthly.length, 12);
  assert.equal(fixedMonthly[11].revenue, 18_000_000);
});

test('computeNiceChartScale produces clean rounded intervals covering the maximum value', () => {
  const scale = computeNiceChartScale(612_400_000, 4);
  assert.equal(scale.step, 200_000_000);
  assert.equal(scale.max, 800_000_000);
  assert.deepEqual(scale.ticks, [0, 200_000_000, 400_000_000, 600_000_000, 800_000_000]);

  const zeroScale = computeNiceChartScale(0, 4);
  assert.equal(zeroScale.ticks[0], 0);
  assert.ok(zeroScale.max > 0);
});

test('reconcileDashboardMetrics corrects confirmedRevenue when backend summed cancelled or unpaid orders', () => {
  const orders: OrderRecord[] = [
    makeOrder({ orderCode: 'O-1', status: 'delivered', paymentStatus: 'paid', totalAmount: 200_000_000 }),
    makeOrder({ orderCode: 'O-2', status: 'shipped', paymentStatus: 'paid', totalAmount: 100_000_000 }),
    makeOrder({ orderCode: 'O-3', status: 'cancelled', paymentStatus: 'refunded', totalAmount: 500_000_000 }),
    makeOrder({ orderCode: 'O-4', status: 'pending_payment', paymentStatus: 'unpaid', totalAmount: 400_000_000 }),
  ];

  const reconciled = reconcileDashboardMetrics(
    {
      totalProducts: 10,
      inStockProducts: 10,
      outOfStockProducts: 0,
      lowStockCount: 0,
      totalOrders: 4,
      pendingOrdersCount: 0,
      totalCustomers: 2,
      // Naive server total summed all 4 orders including cancelled & unpaid
      confirmedRevenue: 1_200_000_000,
    },
    orders,
    { ordersLoadedCompletely: true }
  );

  assert.equal(reconciled.confirmedRevenue, 300_000_000);
  assert.equal(reconciled.confirmedOrdersCount, 2);
  assert.equal(reconciled.cancelledOrdersCount, 1);
  assert.equal(reconciled.pendingPaymentCount, 1);
  assert.equal(reconciled.averageOrderValue, 150_000_000);
  assert.equal(reconciled.reconciledFromOrders, true);

  // When server series included cancelled/unpaid revenue, ordersLoadedCompletely rebuilds clean chart series
  const now = new Date('2026-12-01T10:00:00+03:30');
  const dirtySeries: RevenueSeriesPoint[] = [
    { label: '۱۰ آذر', revenue: 1_200_000_000, ordersCount: 4 },
  ];
  const cleanSeries = resolveDashboardSeries({
    serverSeries: dirtySeries,
    orders: orders.map((o) => ({ ...o, createdAtIso: now.toISOString(), createdAt: now.toISOString() })),
    ordersLoadedCompletely: true,
    granularity: 'daily',
    now,
  });
  assert.equal(cleanSeries.reduce((s, p) => s + p.revenue, 0), 300_000_000);
  assert.equal(cleanSeries.reduce((s, p) => s + p.ordersCount, 0), 2);
});


