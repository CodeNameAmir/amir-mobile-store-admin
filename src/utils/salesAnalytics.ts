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

export interface ReconciledDashboardMetrics extends DashboardMetrics {
  confirmedOrdersCount: number;
  reconciledFromOrders: boolean;
}

export interface NiceChartScale {
  max: number;
  step: number;
  ticks: number[];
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

const JALALI_MONTH_ALIASES: ReadonlyArray<{ pattern: RegExp; month: number }> = [
  { pattern: /فروردین/, month: 1 },
  { pattern: /اردیبهشت/, month: 2 },
  { pattern: /خرداد/, month: 3 },
  { pattern: /تیر/, month: 4 },
  { pattern: /مرداد/, month: 5 },
  { pattern: /شهریور/, month: 6 },
  { pattern: /مهر/, month: 7 },
  { pattern: /آبان/, month: 8 },
  { pattern: /آذر/, month: 9 },
  { pattern: /دی/, month: 10 },
  { pattern: /بهمن/, month: 11 },
  { pattern: /اسفند/, month: 12 },
];

export function jalaliToGregorianDate(
  jy: number,
  jm: number,
  jd: number,
  hour = 12,
  minute = 0
): Date | null {
  if (
    !Number.isInteger(jy) ||
    !Number.isInteger(jm) ||
    !Number.isInteger(jd) ||
    jy < 1300 ||
    jy > 1550 ||
    jm < 1 ||
    jm > 12 ||
    jd < 1 ||
    jd > 31
  ) {
    return null;
  }

  let gy: number;
  let jyAdj = jy;
  if (jyAdj > 979) {
    gy = 1600;
    jyAdj -= 979;
  } else {
    gy = 621;
  }

  let days =
    365 * jyAdj +
    Math.floor(jyAdj / 33) * 8 +
    Math.floor(((jyAdj % 33) + 3) / 4) +
    78 +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);

  gy += 400 * Math.floor(days / 146097);
  days %= 146097;

  if (days > 36524) {
    days -= 1;
    gy += 100 * Math.floor(days / 36524);
    days %= 36524;
    if (days >= 365) days += 1;
  }

  gy += 4 * Math.floor(days / 1461);
  days %= 1461;

  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }

  let gd = days + 1;
  const isLeap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const salA = [0, 31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 1;
  while (gm <= 12 && gd > salA[gm]) {
    gd -= salA[gm];
    gm += 1;
  }

  const hh = String(Math.min(23, Math.max(0, hour))).padStart(2, '0');
  const mm = String(Math.min(59, Math.max(0, minute))).padStart(2, '0');
  const iso = `${String(gy).padStart(4, '0')}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}T${hh}:${mm}:00+03:30`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseJalaliDateString(raw: string): Date | null {
  const cleaned = toEnglishDigits(raw)
    .replace(/[\u200e\u200f\u202a-\u202e]/g, ' ')
    .trim();

  const timeMatch = cleaned.match(/(?:^|[\sT،,])(\d{1,2}):(\d{2})(?::\d{2})?/);
  const hour = timeMatch ? Number.parseInt(timeMatch[1], 10) : 12;
  const minute = timeMatch ? Number.parseInt(timeMatch[2], 10) : 0;

  // Numeric Jalali: 1405/09/11 or 1405-09-11 (optionally followed by time)
  const numericMatch = cleaned.match(/^(1[34]\d{2})[/-](\d{1,2})[/-](\d{1,2})(?:\b|[\sT،,]|$)/);
  if (numericMatch) {
    return jalaliToGregorianDate(
      Number.parseInt(numericMatch[1], 10),
      Number.parseInt(numericMatch[2], 10),
      Number.parseInt(numericMatch[3], 10),
      hour,
      minute
    );
  }

  // Persian formatted Jalali: "11 آذر 1405، 14:20"
  for (const { pattern, month } of JALALI_MONTH_ALIASES) {
    if (!pattern.test(cleaned)) continue;
    const yearMatch = cleaned.match(/\b(1[34]\d{2})\b/);
    if (!yearMatch) continue;
    const withoutYear = cleaned.replace(yearMatch[1], ' ').replace(/\d{1,2}:\d{2}(?::\d{2})?/, ' ');
    const dayMatch = withoutYear.match(/\b(\d{1,2})\b/);
    if (!dayMatch) continue;
    return jalaliToGregorianDate(
      Number.parseInt(yearMatch[1], 10),
      month,
      Number.parseInt(dayMatch[1], 10),
      hour,
      minute
    );
  }

  return null;
}

export function resolveOrderDate(
  order: Pick<OrderRecord, 'createdAtIso' | 'createdAt' | 'updatedAt'>
): Date | null {
  const candidates = [order.createdAtIso, order.createdAt, order.updatedAt];
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = toEnglishDigits(raw)
      .replace(/[\u200e\u200f\u202a-\u202e]/g, ' ')
      .trim();
    if (!trimmed || trimmed === '—' || trimmed === '-') continue;

    // Handle Jalali numeric or Persian-month dates cleanly instead of passing them to Date()
    if (/^1[34]\d{2}[/-]\d{1,2}[/-]\d{1,2}/.test(trimmed) || JALALI_MONTH_ALIASES.some((m) => m.pattern.test(trimmed))) {
      const jalaliDt = parseJalaliDateString(trimmed);
      if (jalaliDt) return jalaliDt;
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

export function computeNiceChartScale(
  maxDataValue: number,
  tickCount = 4
): NiceChartScale {
  const safeIntervals = Math.max(2, Math.floor(tickCount));
  const safeMax = Number.isFinite(maxDataValue) && maxDataValue > 0 ? maxDataValue : 0;
  if (safeMax <= 0) {
    const step = 10_000_000;
    const ticks = Array.from({ length: safeIntervals + 1 }, (_, i) => i * step);
    return { max: step * safeIntervals, step, ticks };
  }

  const rawStep = safeMax / safeIntervals;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  const niceMultipliers = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  let chosen = 10;
  for (const mult of niceMultipliers) {
    if (mult >= normalized - 1e-9 && mult * magnitude * safeIntervals >= safeMax - 1e-6) {
      chosen = mult;
      break;
    }
  }
  const step = Math.max(1, Math.round(chosen * magnitude));
  const max = step * safeIntervals;
  const ticks = Array.from({ length: safeIntervals + 1 }, (_, i) => i * step);
  return { max, step, ticks };
}

export function computePeriodicSalesMetrics(
  orders: OrderRecord[],
  now: Date = new Date(),
  options?: { dateFrom?: string; dateTo?: string }
): PeriodicSalesMetrics {
  const nowJalali = getTehranJalaliParts(now);
  const dateFrom = options?.dateFrom?.trim() || '';
  const dateTo = options?.dateTo?.trim() || '';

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
    const dt = resolveOrderDate(order);
    if ((dateFrom || dateTo) && dt) {
      const gKey = getTehranGregorianDateKey(dt);
      if (dateFrom && gKey < dateFrom) continue;
      if (dateTo && gKey > dateTo) continue;
    }

    const amount = getSafeOrderAmount(order);
    confirmedRevenue += amount;
    confirmedOrders += 1;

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

export function reconcileDashboardMetrics(
  serverMetrics: DashboardMetrics,
  orders: OrderRecord[],
  options?: { ordersLoadedCompletely?: boolean; dateFrom?: string; dateTo?: string }
): ReconciledDashboardMetrics {
  const dateFrom = options?.dateFrom?.trim() || '';
  const dateTo = options?.dateTo?.trim() || '';
  const hasDateFilter = Boolean(dateFrom || dateTo);

  if (orders.length === 0) {
    return {
      ...serverMetrics,
      confirmedOrdersCount: Math.max(0, serverMetrics.totalOrders - (serverMetrics.cancelledOrdersCount ?? 0)),
      reconciledFromOrders: false,
    };
  }

  let confirmedOrdersCount = 0;
  let confirmedRevenue = 0;
  let cancelledOrdersCount = 0;
  let expiredOrdersCount = 0;
  let pendingPaymentCount = 0;
  let pendingOrdersCount = 0;
  let filteredTotalOrders = 0;

  for (const order of orders) {
    const dt = resolveOrderDate(order);
    if (hasDateFilter && dt) {
      const gKey = getTehranGregorianDateKey(dt);
      if (dateFrom && gKey < dateFrom) continue;
      if (dateTo && gKey > dateTo) continue;
    }
    filteredTotalOrders += 1;
    const st = String(order.status || '').trim().toLowerCase();
    if (st === 'cancelled') cancelledOrdersCount += 1;
    else if (st === 'expired') expiredOrdersCount += 1;
    else if (st === 'pending_payment') pendingPaymentCount += 1;
    else if (st === 'paid' || st === 'preparing') pendingOrdersCount += 1;

    if (isRevenueEligibleOrder(order)) {
      confirmedOrdersCount += 1;
      confirmedRevenue += getSafeOrderAmount(order);
    }
  }

  const allOrdersAvailable =
    Boolean(options?.ordersLoadedCompletely) ||
    serverMetrics.totalOrders === 0 ||
    orders.length >= serverMetrics.totalOrders;

  if (!allOrdersAvailable && !hasDateFilter) {
    const estConfirmedCount = Math.max(
      confirmedOrdersCount,
      serverMetrics.totalOrders -
        (serverMetrics.cancelledOrdersCount ?? 0) -
        (serverMetrics.expiredOrdersCount ?? 0) -
        (serverMetrics.pendingPaymentCount ?? 0)
    );
    return {
      ...serverMetrics,
      confirmedOrdersCount: estConfirmedCount,
      reconciledFromOrders: false,
    };
  }

  const nextTotalOrders = hasDateFilter
    ? filteredTotalOrders
    : Math.max(serverMetrics.totalOrders, orders.length);

  return {
    ...serverMetrics,
    totalOrders: nextTotalOrders,
    confirmedRevenue,
    confirmedOrdersCount,
    pendingOrdersCount: hasDateFilter
      ? pendingOrdersCount
      : Math.max(pendingOrdersCount, serverMetrics.pendingOrdersCount),
    pendingPaymentCount:
      hasDateFilter || serverMetrics.pendingPaymentCount === undefined
        ? pendingPaymentCount
        : serverMetrics.pendingPaymentCount,
    cancelledOrdersCount:
      hasDateFilter || serverMetrics.cancelledOrdersCount === undefined
        ? cancelledOrdersCount
        : serverMetrics.cancelledOrdersCount,
    expiredOrdersCount:
      hasDateFilter || serverMetrics.expiredOrdersCount === undefined
        ? expiredOrdersCount
        : serverMetrics.expiredOrdersCount,
    averageOrderValue:
      confirmedOrdersCount > 0 ? Math.round(confirmedRevenue / confirmedOrdersCount) : 0,
    reconciledFromOrders: true,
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

interface DatedOrderEntry {
  order: OrderRecord;
  dt: Date;
  gKey: string;
  jalali: JalaliParts;
  amount: number;
}

function buildBucketsForAnchor(
  datedOrders: DatedOrderEntry[],
  granularity: DashboardGranularity,
  endDate: Date,
  dateFrom: string,
  dateTo: string
): RevenueSeriesPoint[] {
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
    if (item.jalali.year < minYear && item.jalali.year >= endJalaliYear - 10) {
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
    .map((order): DatedOrderEntry | null => {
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
    .filter((item): item is DatedOrderEntry => item !== null);

  const endDate = parseAnchorEndDate(dateTo, now);
  const series = buildBucketsForAnchor(datedOrders, granularity, endDate, dateFrom, dateTo);

  // If no explicit date range was requested and the current window has zero orders
  // even though dated orders exist (e.g. orders from an earlier month/year),
  // anchor the window to the most recent eligible order so the chart reflects real sales.
  if (
    !dateFrom &&
    !dateTo &&
    datedOrders.length > 0 &&
    series.every((pt) => pt.revenue === 0 && pt.ordersCount === 0)
  ) {
    let latestDt = datedOrders[0].dt;
    for (const item of datedOrders) {
      if (item.dt.getTime() > latestDt.getTime()) {
        latestDt = item.dt;
      }
    }
    return buildBucketsForAnchor(datedOrders, granularity, latestDt, '', '');
  }

  return series;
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

function doesSeriesMatchGranularity(
  series: RevenueSeriesPoint[],
  granularity: DashboardGranularity
): boolean {
  if (granularity === 'daily' || series.length === 0) return true;
  const labels = series.map((pt) => toEnglishDigits(pt.label || '').trim());

  if (granularity === 'weekly') {
    return labels.some(
      (lbl) => lbl.includes('تا') || lbl.includes('هفته') || lbl.includes('–') || /\d+\s*-\s*\d+/.test(lbl)
    );
  }

  if (granularity === 'monthly') {
    // Reject obvious daily labels like "10 آذر" or "1405/09/10"
    const looksDaily = labels.every(
      (lbl) => /^\d{1,2}\s+/.test(lbl) || /^\d{4}[/-]\d{1,2}[/-]\d{1,2}/.test(lbl)
    );
    return !looksDaily;
  }

  if (granularity === 'annual') {
    return labels.some((lbl) => /^(1[34]\d{2}|20\d{2})$/.test(lbl));
  }

  return true;
}

export function resolveDashboardSeries(params: {
  serverSeries?: RevenueSeriesPoint[] | null;
  dailyBaselineSeries?: RevenueSeriesPoint[] | null;
  orders: OrderRecord[];
  ordersLoadedCompletely?: boolean;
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
      ((Array.isArray(params.dailyBaselineSeries) &&
        params.dailyBaselineSeries.length > 0 &&
        (params.granularity !== 'daily' || hasDateFilter) &&
        areRevenueSeriesEqual(safeServer, params.dailyBaselineSeries)) ||
        (params.granularity !== 'daily' && !doesSeriesMatchGranularity(safeServer, params.granularity)))
    ) {
      const computed = buildRevenueSeriesFromOrders(params.orders, params.granularity, {
        dateFrom: params.dateFrom,
        dateTo: params.dateTo,
        now: params.now,
      });
      if (computed.some((p) => p.revenue > 0 || p.ordersCount > 0)) {
        return computed;
      }
    }

    if (hasOrders) {
      const serverRevenueSum = safeServer.reduce(
        (sum, p) => sum + (Number.isFinite(p.revenue) ? Math.max(0, p.revenue) : 0),
        0
      );

      if (serverRevenueSum === 0 || params.ordersLoadedCompletely) {
        const computed = buildRevenueSeriesFromOrders(params.orders, params.granularity, {
          dateFrom: params.dateFrom,
          dateTo: params.dateTo,
          now: params.now,
        });
        if (serverRevenueSum === 0 && computed.some((p) => p.revenue > 0 || p.ordersCount > 0)) {
          return computed;
        }
        // If all orders were loaded from server and server series disagrees significantly
        // (for instance backend summed cancelled/unpaid orders into chart buckets), prefer eligible orders series
        if (params.ordersLoadedCompletely && computed.length > 0) {
          const computedSum = computed.reduce((s, p) => s + p.revenue, 0);
          if (Math.abs(serverRevenueSum - computedSum) > 1000) {
            return computed;
          }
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
          status: String(item.status).trim().toLowerCase() as OrderStatus,
          count: Number.isFinite(item.count) ? Math.max(0, Math.round(item.count)) : 0,
        }))
    : [];

  const serverTotal = safeServer.reduce((sum, item) => sum + item.count, 0);
  if (safeServer.length > 0 && serverTotal > 0 && orders.length <= serverTotal) {
    return safeServer;
  }

  if (orders.length > 0) {
    const counts = new Map<OrderStatus, number>();
    for (const order of orders) {
      if (!order?.status) continue;
      const st = String(order.status).trim().toLowerCase() as OrderStatus;
      counts.set(st, (counts.get(st) ?? 0) + 1);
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
