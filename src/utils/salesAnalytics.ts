import type {
  DashboardGranularity,
  DashboardMetrics,
  OrderRecord,
  OrderStatus,
  OrderStatusBreakdown,
  RevenueSeriesPoint,
} from '../types/admin';
import { toEnglishDigits, toPersianDigits } from './formatters';

const TEHRAN_TZ = 'Asia/Tehran';

export const PERSIAN_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export interface JalaliParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface PeriodicSalesMetrics {
  todayRevenue: number;
  todayOrders: number;
  monthlyRevenue: number;
  monthlyOrders: number;
  annualRevenue: number;
  annualOrders: number;
  confirmedRevenue: number;
  confirmedOrders: number;
  averageOrderValue: number;
  currentMonthLabel: string;
  currentYearLabel: string;
}

const jalaliPartsFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian', {
  timeZone: TEHRAN_TZ,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

const tehranGregorianFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TEHRAN_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getTehranJalaliParts(date: Date): JalaliParts {
  const parts = jalaliPartsFormatter.formatToParts(date);
  let year = 1400;
  let month = 1;
  let day = 1;

  for (const part of parts) {
    if (part.type === 'year') {
      const parsed = Number.parseInt(toEnglishDigits(part.value), 10);
      if (Number.isFinite(parsed)) year = parsed;
    } else if (part.type === 'month') {
      const parsed = Number.parseInt(toEnglishDigits(part.value), 10);
      if (Number.isFinite(parsed)) month = parsed;
    } else if (part.type === 'day') {
      const parsed = Number.parseInt(toEnglishDigits(part.value), 10);
      if (Number.isFinite(parsed)) day = parsed;
    }
  }

  return { year, month, day };
}

export function getTehranGregorianDateKey(date: Date): string {
  const formatted = toEnglishDigits(tehranGregorianFormatter.format(date));
  // en-CA yields YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
    return formatted;
  }
  return date.toISOString().slice(0, 10);
}

export function formatJalaliMonthLabel(year: number, month: number, includeYear = true): string {
  const monthName = PERSIAN_MONTH_NAMES[(month - 1 + 12) % 12] || '';
  if (!includeYear) return monthName;
  return `${monthName} ${toPersianDigits(year)}`;
}

export function formatJalaliShortMonthYearLabel(year: number, month: number): string {
  const monthName = PERSIAN_MONTH_NAMES[(month - 1 + 12) % 12] || '';
  const shortYear = String(year).slice(-2);
  return `${monthName} ${toPersianDigits(shortYear)}`;
}

export function resolveOrderDate(
  order: Pick<OrderRecord, 'createdAtIso' | 'createdAt' | 'updatedAt'>
): Date | null {
  const candidates = [order.createdAtIso, order.createdAt, order.updatedAt];
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = toEnglishDigits(raw).trim();
    if (!trimmed) continue;
    // Skip obvious Jalali display strings like 1405/09/10 that JS Date cannot parse as Gregorian
    if (/^1[34]\d{2}[/-]\d{1,2}[/-]\d{1,2}/.test(trimmed)) {
      continue;
    }
    const dt = new Date(trimmed);
    if (!Number.isNaN(dt.getTime())) {
      return dt;
    }
  }
  return null;
}

export function isRevenueEligibleOrder(
  order: Pick<OrderRecord, 'status' | 'paymentStatus'>
): boolean {
  if (
    order.status === 'cancelled' ||
    order.status === 'expired' ||
    order.status === 'returned'
  ) {
    return false;
  }
  if (order.paymentStatus === 'failed' || order.paymentStatus === 'refunded') {
    return false;
  }
  if (order.status === 'pending_payment' && order.paymentStatus !== 'paid') {
    return false;
  }
  return true;
}

function getSafeOrderAmount(order: Pick<OrderRecord, 'totalAmount'>): number {
  return Number.isFinite(order.totalAmount) ? Math.max(0, Math.round(order.totalAmount)) : 0;
}

export function computePeriodicSalesMetrics(
  orders: OrderRecord[],
  now: Date = new Date()
): PeriodicSalesMetrics {
  const nowJalali = getTehranJalaliParts(now);

  let todayRevenue = 0;
  let todayOrders = 0;
  let monthlyRevenue = 0;
  let monthlyOrders = 0;
  let annualRevenue = 0;
  let annualOrders = 0;
  let confirmedRevenue = 0;
  let confirmedOrders = 0;

  for (const order of orders) {
    if (!isRevenueEligibleOrder(order)) continue;
    const amount = getSafeOrderAmount(order);
    confirmedRevenue += amount;
    confirmedOrders += 1;

    const dt = resolveOrderDate(order);
    if (!dt) continue;
    const jp = getTehranJalaliParts(dt);

    if (jp.year === nowJalali.year) {
      annualRevenue += amount;
      annualOrders += 1;

      if (jp.month === nowJalali.month) {
        monthlyRevenue += amount;
        monthlyOrders += 1;

        if (jp.day === nowJalali.day) {
          todayRevenue += amount;
          todayOrders += 1;
        }
      }
    }
  }

  const averageOrderValue =
    confirmedOrders > 0 ? Math.round(confirmedRevenue / confirmedOrders) : 0;

  return {
    todayRevenue,
    todayOrders,
    monthlyRevenue,
    monthlyOrders,
    annualRevenue,
    annualOrders,
    confirmedRevenue,
    confirmedOrders,
    averageOrderValue,
    currentMonthLabel: formatJalaliMonthLabel(nowJalali.year, nowJalali.month, true),
    currentYearLabel: toPersianDigits(nowJalali.year),
  };
}

export function mergeServerAndOrderPeriodicMetrics(
  serverMetrics: DashboardMetrics,
  orderMetrics: PeriodicSalesMetrics
): PeriodicSalesMetrics {
  const todayRevenue = serverMetrics.todayRevenue ?? orderMetrics.todayRevenue;
  const todayOrders = serverMetrics.todayOrders ?? orderMetrics.todayOrders;
  const monthlyRevenue = serverMetrics.monthlyRevenue ?? orderMetrics.monthlyRevenue;
  const monthlyOrders = serverMetrics.monthlyOrders ?? orderMetrics.monthlyOrders;
  const annualRevenue = serverMetrics.annualRevenue ?? orderMetrics.annualRevenue;
  const annualOrders = serverMetrics.annualOrders ?? orderMetrics.annualOrders;
  const confirmedRevenue = serverMetrics.confirmedRevenue ?? orderMetrics.confirmedRevenue;
  const averageOrderValue =
    serverMetrics.averageOrderValue ??
    (orderMetrics.averageOrderValue > 0
      ? orderMetrics.averageOrderValue
      : serverMetrics.totalOrders > 0
        ? Math.round(confirmedRevenue / serverMetrics.totalOrders)
        : 0);

  return {
    todayRevenue,
    todayOrders,
    monthlyRevenue,
    monthlyOrders,
    annualRevenue,
    annualOrders,
    confirmedRevenue,
    confirmedOrders: orderMetrics.confirmedOrders || serverMetrics.totalOrders,
    averageOrderValue,
    currentMonthLabel: orderMetrics.currentMonthLabel,
    currentYearLabel: orderMetrics.currentYearLabel,
  };
}

function addDays(date: Date, deltaDays: number): Date {
  return new Date(date.getTime() + deltaDays * 86_400_000);
}

function shiftJalaliMonth(year: number, month: number, deltaMonths: number): { year: number; month: number } {
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

function parseAnchorEndDate(dateTo?: string, fallback: Date = new Date()): Date {
  if (!dateTo || !/^\d{4}-\d{2}-\d{2}$/.test(dateTo.trim())) {
    return fallback;
  }
  const parsed = new Date(`${dateTo.trim()}T12:00:00+03:30`);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export function buildRevenueSeriesFromOrders(
  orders: OrderRecord[],
  granularity: DashboardGranularity,
  options?: {
    dateFrom?: string;
    dateTo?: string;
    now?: Date;
  }
): RevenueSeriesPoint[] {
  const now = options?.now ?? new Date();
  const dateFrom = options?.dateFrom?.trim() || '';
  const dateTo = options?.dateTo?.trim() || '';

  const datedOrders = orders
    .filter((order) => isRevenueEligibleOrder(order))
    .map((order) => {
      const dt = resolveOrderDate(order);
      if (!dt) return null;
      const gKey = getTehranGregorianDateKey(dt);
      if (dateFrom && gKey < dateFrom) return null;
      if (dateTo && gKey > dateTo) return null;
      return {
        order,
        dt,
        gKey,
        jalali: getTehranJalaliParts(dt),
        amount: getSafeOrderAmount(order),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const endDate = parseAnchorEndDate(dateTo, now);

  if (granularity === 'daily') {
    let dayCount = 14;
    if (dateFrom && dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom) && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
      const startMs = new Date(`${dateFrom}T12:00:00+03:30`).getTime();
      const endMs = endDate.getTime();
      if (Number.isFinite(startMs) && endMs >= startMs) {
        dayCount = Math.min(31, Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1));
      }
    }

    const buckets = new Map<string, RevenueSeriesPoint>();
    const orderedKeys: string[] = [];
    for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
      const dayDate = addDays(endDate, -offset);
      const gKey = getTehranGregorianDateKey(dayDate);
      const jp = getTehranJalaliParts(dayDate);
      const label = `${toPersianDigits(jp.day)} ${PERSIAN_MONTH_NAMES[jp.month - 1]}`;
      orderedKeys.push(gKey);
      buckets.set(gKey, { label, revenue: 0, ordersCount: 0 });
    }

    for (const item of datedOrders) {
      const bucket = buckets.get(item.gKey);
      if (bucket) {
        bucket.revenue += item.amount;
        bucket.ordersCount += 1;
      }
    }

    return orderedKeys.map((k) => buckets.get(k)!);
  }

  if (granularity === 'weekly') {
    const weekCount = 8;
    const endKey = getTehranGregorianDateKey(endDate);
    const weekRanges: Array<{ startKey: string; endKey: string; point: RevenueSeriesPoint }> = [];

    for (let w = weekCount - 1; w >= 0; w -= 1) {
      const wEnd = addDays(endDate, -w * 7);
      const wStart = addDays(wEnd, -6);
      const jpStart = getTehranJalaliParts(wStart);
      const jpEnd = getTehranJalaliParts(wEnd);
      const label =
        jpStart.month === jpEnd.month
          ? `${toPersianDigits(jpStart.day)} تا ${toPersianDigits(jpEnd.day)} ${PERSIAN_MONTH_NAMES[jpEnd.month - 1]}`
          : `${toPersianDigits(jpStart.day)} ${PERSIAN_MONTH_NAMES[jpStart.month - 1]}–${toPersianDigits(jpEnd.day)} ${PERSIAN_MONTH_NAMES[jpEnd.month - 1]}`;

      weekRanges.push({
        startKey: getTehranGregorianDateKey(wStart),
        endKey: getTehranGregorianDateKey(wEnd),
        point: { label, revenue: 0, ordersCount: 0 },
      });
    }

    for (const item of datedOrders) {
      if (item.gKey > endKey) continue;
      for (const range of weekRanges) {
        if (item.gKey >= range.startKey && item.gKey <= range.endKey) {
          range.point.revenue += item.amount;
          range.point.ordersCount += 1;
          break;
        }
      }
    }

    return weekRanges.map((r) => r.point);
  }

  if (granularity === 'monthly') {
    const endJalali = getTehranJalaliParts(endDate);
    const monthBuckets = new Map<string, RevenueSeriesPoint>();
    const keys: string[] = [];

    for (let mOffset = 11; mOffset >= 0; mOffset -= 1) {
      const { year, month } = shiftJalaliMonth(endJalali.year, endJalali.month, -mOffset);
      const key = `${year}-${String(month).padStart(2, '0')}`;
      keys.push(key);
      monthBuckets.set(key, {
        label: formatJalaliShortMonthYearLabel(year, month),
        revenue: 0,
        ordersCount: 0,
      });
    }

    for (const item of datedOrders) {
      const key = `${item.jalali.year}-${String(item.jalali.month).padStart(2, '0')}`;
      const bucket = monthBuckets.get(key);
      if (bucket) {
        bucket.revenue += item.amount;
        bucket.ordersCount += 1;
      }
    }

    return keys.map((k) => monthBuckets.get(k)!);
  }

  // annual
  const endJalaliYear = getTehranJalaliParts(endDate).year;
  let minYear = endJalaliYear - 2;
  for (const item of datedOrders) {
    if (item.jalali.year < minYear && item.jalali.year >= endJalaliYear - 5) {
      minYear = item.jalali.year;
    }
  }

  const yearBuckets = new Map<number, RevenueSeriesPoint>();
  const yearKeys: number[] = [];
  for (let y = minYear; y <= endJalaliYear; y += 1) {
    yearKeys.push(y);
    yearBuckets.set(y, {
      label: toPersianDigits(y),
      revenue: 0,
      ordersCount: 0,
    });
  }

  for (const item of datedOrders) {
    const bucket = yearBuckets.get(item.jalali.year);
    if (bucket) {
      bucket.revenue += item.amount;
      bucket.ordersCount += 1;
    }
  }

  return yearKeys.map((y) => yearBuckets.get(y)!);
}

export function areRevenueSeriesEqual(
  a: RevenueSeriesPoint[] | undefined | null,
  b: RevenueSeriesPoint[] | undefined | null
): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      a[i].label !== b[i].label ||
      a[i].revenue !== b[i].revenue ||
      a[i].ordersCount !== b[i].ordersCount
    ) {
      return false;
    }
  }
  return true;
}

export function resolveDashboardSeries(params: {
  serverSeries?: RevenueSeriesPoint[] | null;
  dailyBaselineSeries?: RevenueSeriesPoint[] | null;
  orders: OrderRecord[];
  granularity: DashboardGranularity;
  dateFrom?: string;
  dateTo?: string;
  now?: Date;
}): RevenueSeriesPoint[] {
  const safeServer = Array.isArray(params.serverSeries) ? params.serverSeries : [];
  const hasOrders = params.orders.length > 0;
  const hasDateFilter = Boolean(params.dateFrom?.trim() || params.dateTo?.trim());

  if (safeServer.length > 0) {
    if (
      hasOrders &&
      Array.isArray(params.dailyBaselineSeries) &&
      params.dailyBaselineSeries.length > 0 &&
      (params.granularity !== 'daily' || hasDateFilter) &&
      areRevenueSeriesEqual(safeServer, params.dailyBaselineSeries)
    ) {
      return buildRevenueSeriesFromOrders(params.orders, params.granularity, {
        dateFrom: params.dateFrom,
        dateTo: params.dateTo,
        now: params.now,
      });
    }

    if (hasOrders) {
      const serverRevenueSum = safeServer.reduce(
        (sum, p) => sum + (Number.isFinite(p.revenue) ? Math.max(0, p.revenue) : 0),
        0
      );
      const serverOrdersSum = safeServer.reduce(
        (sum, p) => sum + (Number.isFinite(p.ordersCount) ? Math.max(0, p.ordersCount) : 0),
        0
      );

      if (serverRevenueSum === 0 && serverOrdersSum === 0) {
        const computed = buildRevenueSeriesFromOrders(params.orders, params.granularity, {
          dateFrom: params.dateFrom,
          dateTo: params.dateTo,
          now: params.now,
        });
        if (computed.some((p) => p.revenue > 0 || p.ordersCount > 0)) {
          return computed;
        }
      }
    }

    return safeServer;
  }

  if (hasOrders) {
    return buildRevenueSeriesFromOrders(params.orders, params.granularity, {
      dateFrom: params.dateFrom,
      dateTo: params.dateTo,
      now: params.now,
    });
  }

  return [];
}

const ORDERED_STATUS_KEYS: readonly OrderStatus[] = [
  'pending_payment',
  'paid',
  'preparing',
  'shipped',
  'delivered',
  'cancelled',
  'expired',
  'returned',
];

export function resolveStatusBreakdown(
  serverBreakdown: OrderStatusBreakdown[] | undefined | null,
  orders: OrderRecord[]
): OrderStatusBreakdown[] {
  const safeServer = Array.isArray(serverBreakdown)
    ? serverBreakdown
        .filter((item) => Boolean(item && item.status))
        .map((item) => ({
          status: item.status,
          count: Number.isFinite(item.count) ? Math.max(0, Math.round(item.count)) : 0,
        }))
    : [];

  const serverTotal = safeServer.reduce((sum, item) => sum + item.count, 0);
  if (safeServer.length > 0 && serverTotal > 0) {
    return safeServer;
  }

  if (orders.length > 0) {
    const counts = new Map<OrderStatus, number>();
    for (const order of orders) {
      if (!order?.status) continue;
      counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
    }

    const result: OrderStatusBreakdown[] = [];
    for (const status of ORDERED_STATUS_KEYS) {
      const count = counts.get(status) ?? 0;
      if (count > 0) {
        result.push({ status, count });
        counts.delete(status);
      }
    }
    for (const [status, count] of counts.entries()) {
      if (count > 0) {
        result.push({ status, count });
      }
    }
    if (result.length > 0) {
      return result;
    }
  }

  return safeServer;
}
