import { toEnglishDigits, toPersianDigits } from './formatters';
import {
  getTehranGregorianDateKey,
  getTehranJalaliParts,
  jalaliToGregorianDate,
  resolveOrderDate,
} from './salesAnalytics';

export type DateRangePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'prev_month'
  | 'custom';

export const DATE_RANGE_PRESET_OPTIONS: ReadonlyArray<{
  value: DateRangePreset;
  label: string;
}> = [
  { value: 'all', label: 'همه زمان‌ها' },
  { value: 'today', label: 'امروز' },
  { value: 'yesterday', label: 'دیروز' },
  { value: 'last_7_days', label: '۷ روز اخیر' },
  { value: 'last_30_days', label: '۳۰ روز اخیر' },
  { value: 'this_month', label: 'این ماه (شمسی)' },
  { value: 'prev_month', label: 'ماه گذشته (شمسی)' },
  { value: 'custom', label: 'بازه دلخواه' },
];

export interface DateRangeBounds {
  fromKey: string | null;
  toKey: string | null;
}

export function normalizeSearchText(raw: string | null | undefined): string {
  if (!raw) return '';
  return toEnglishDigits(String(raw))
    .replace(/[\u200c\u200e\u200f\u202a-\u202e]/g, ' ')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[أإ]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeCodeSearch(raw: string | null | undefined): string {
  return normalizeSearchText(raw).replace(/^#+/, '').replace(/\s+/g, '');
}

export function parseCustomDateInputToGregorianKey(
  raw: string | null | undefined
): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = toEnglishDigits(raw).trim();
  if (!cleaned) return null;

  // Standard Gregorian YYYY-MM-DD or YYYY/MM/DD
  const match = cleaned.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (match) {
    const y = Number.parseInt(match[1], 10);
    const m = Number.parseInt(match[2], 10);
    const d = Number.parseInt(match[3], 10);

    // Jalali year entered manually (1300..1550)
    if (y >= 1300 && y <= 1550) {
      const dt = jalaliToGregorianDate(y, m, d, 12, 0);
      return dt ? getTehranGregorianDateKey(dt) : null;
    }

    // Gregorian year (1900..2200)
    if (y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const parsed = resolveOrderDate({ createdAt: cleaned });
  return parsed ? getTehranGregorianDateKey(parsed) : null;
}

export function formatGregorianKeyToJalali(gregorianKey: string | null | undefined): string {
  if (!gregorianKey) return '';
  const match = toEnglishDigits(gregorianKey).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const dt = new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00+03:30`);
  if (Number.isNaN(dt.getTime())) return '';
  const { year, month, day } = getTehranJalaliParts(dt);
  return toPersianDigits(
    `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`
  );
}

function shiftGregorianKey(baseKey: string, deltaDays: number): string {
  const dt = new Date(`${baseKey}T12:00:00+03:30`);
  if (Number.isNaN(dt.getTime())) return baseKey;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return getTehranGregorianDateKey(dt);
}

export function resolveDateRangeBounds(
  preset: DateRangePreset,
  dateFrom?: string,
  dateTo?: string,
  now = new Date()
): DateRangeBounds {
  if (preset === 'all') {
    const manualFrom = parseCustomDateInputToGregorianKey(dateFrom);
    const manualTo = parseCustomDateInputToGregorianKey(dateTo);
    if (!manualFrom && !manualTo) {
      return { fromKey: null, toKey: null };
    }
    return normalizeBoundsOrder(manualFrom, manualTo);
  }

  if (preset === 'custom') {
    const fromKey = parseCustomDateInputToGregorianKey(dateFrom);
    const toKey = parseCustomDateInputToGregorianKey(dateTo);
    return normalizeBoundsOrder(fromKey, toKey);
  }

  const todayKey = getTehranGregorianDateKey(now);

  if (preset === 'today') {
    return { fromKey: todayKey, toKey: todayKey };
  }

  if (preset === 'yesterday') {
    const yesterdayKey = shiftGregorianKey(todayKey, -1);
    return { fromKey: yesterdayKey, toKey: yesterdayKey };
  }

  if (preset === 'last_7_days') {
    return { fromKey: shiftGregorianKey(todayKey, -6), toKey: todayKey };
  }

  if (preset === 'last_30_days') {
    return { fromKey: shiftGregorianKey(todayKey, -29), toKey: todayKey };
  }

  const jalaliNow = getTehranJalaliParts(now);

  if (preset === 'this_month') {
    const startDt = jalaliToGregorianDate(jalaliNow.year, jalaliNow.month, 1, 12, 0);
    return {
      fromKey: startDt ? getTehranGregorianDateKey(startDt) : shiftGregorianKey(todayKey, -29),
      toKey: todayKey,
    };
  }

  if (preset === 'prev_month') {
    const prevMonth = jalaliNow.month === 1 ? 12 : jalaliNow.month - 1;
    const prevYear = jalaliNow.month === 1 ? jalaliNow.year - 1 : jalaliNow.year;
    const prevMonthLength = prevMonth <= 6 ? 31 : prevMonth <= 11 ? 30 : 29;
    const startDt = jalaliToGregorianDate(prevYear, prevMonth, 1, 12, 0);
    let endDt = jalaliToGregorianDate(prevYear, prevMonth, prevMonthLength, 12, 0);
    // For Esfand in a Jalali leap year (month=12, day 30 belongs to prevMonth)
    if (prevMonth === 12) {
      const day30 = jalaliToGregorianDate(prevYear, 12, 30, 12, 0);
      if (day30 && getTehranJalaliParts(day30).month === 12) {
        endDt = day30;
      }
    }
    return {
      fromKey: startDt ? getTehranGregorianDateKey(startDt) : null,
      toKey: endDt ? getTehranGregorianDateKey(endDt) : null,
    };
  }

  return { fromKey: null, toKey: null };
}

function normalizeBoundsOrder(
  fromKey: string | null,
  toKey: string | null
): DateRangeBounds {
  if (fromKey && toKey && fromKey > toKey) {
    return { fromKey: toKey, toKey: fromKey };
  }
  return { fromKey, toKey };
}

export function resolveRecordDate(
  candidates: Array<string | null | undefined>
): Date | null {
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    const resolved = resolveOrderDate({ createdAt: raw });
    if (resolved) return resolved;
  }
  return null;
}

export function matchesDateRange(
  candidates: Array<string | null | undefined>,
  bounds: DateRangeBounds
): boolean {
  if (!bounds.fromKey && !bounds.toKey) return true;
  const dt = resolveRecordDate(candidates);
  if (!dt) return false;
  const key = getTehranGregorianDateKey(dt);
  if (bounds.fromKey && key < bounds.fromKey) return false;
  if (bounds.toKey && key > bounds.toKey) return false;
  return true;
}

export function paginateSlice<T>(
  items: ReadonlyArray<T>,
  page: number,
  pageSize: number
): {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
} {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  return {
    items: items.slice((safePage - 1) * safeSize, safePage * safeSize),
    total,
    page: safePage,
    pageSize: safeSize,
    totalPages,
  };
}
