import type { DeliverySlot, OrderRecord, OrderStatus } from '../types/admin';
import {
  resolveOrderPaymentMethodSummary,
  resolveOrderPaymentSummary,
  resolveOrderShippingSummary,
  type PaymentMethodLookupItem,
  type ShippingMethodLookupItem,
} from './formatters';
import {
  matchesDateRange,
  normalizeCodeSearch,
  normalizeSearchText,
  resolveDateRangeBounds,
  type DateRangePreset,
} from './dateRangeFilters';
import { resolveOrderDate } from './salesAnalytics';

export type OrderPaymentFilter =
  | 'all'
  | 'paid'
  | 'unpaid'
  | 'pending'
  | 'failed'
  | 'refunded';

export type OrderTrackingFilter = 'all' | 'with_tracking' | 'without_tracking';

export type OrderSortOption = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';

export interface OrderFilterCriteria {
  search?: string;
  status?: OrderStatus | 'all';
  paymentStatus?: OrderPaymentFilter;
  deliverySlot?: DeliverySlot | 'all';
  shippingCarrier?: string | 'all';
  paymentMethod?: string | 'all';
  city?: string | 'all';
  trackingStatus?: OrderTrackingFilter;
  minAmount?: number | null;
  maxAmount?: number | null;
  datePreset?: DateRangePreset;
  dateFrom?: string;
  dateTo?: string;
  sort?: OrderSortOption;
}

export function matchesOrderCarrierAndPaymentFilter(
  order: OrderRecord,
  criteria: Pick<OrderFilterCriteria, 'shippingCarrier' | 'paymentMethod'>,
  customShippingMethods?: ReadonlyArray<ShippingMethodLookupItem>,
  customPaymentMethods?: ReadonlyArray<PaymentMethodLookupItem>
): boolean {
  if (criteria.shippingCarrier && criteria.shippingCarrier !== 'all') {
    const targetCarrier = criteria.shippingCarrier.trim().toLowerCase();
    const rawOrderCarrier = (order.shippingCarrier ?? order.shippingMethod ?? '')
      .trim()
      .toLowerCase();
    const resolvedCarrier = resolveOrderShippingSummary(order, customShippingMethods)
      .code.trim()
      .toLowerCase();

    if (rawOrderCarrier !== targetCarrier && resolvedCarrier !== targetCarrier) {
      return false;
    }
  }

  if (criteria.paymentMethod && criteria.paymentMethod !== 'all') {
    const targetPm = criteria.paymentMethod.trim().toLowerCase();
    const rawOrderPm = (order.paymentMethod ?? '').trim().toLowerCase();
    const resolvedPm = resolveOrderPaymentMethodSummary(order, customPaymentMethods)
      .code.trim()
      .toLowerCase();

    if (rawOrderPm !== targetPm && resolvedPm !== targetPm) {
      return false;
    }
  }

  return true;
}

export function matchesOrderSearch(order: OrderRecord, rawQuery: string | undefined): boolean {
  const query = normalizeSearchText(rawQuery);
  if (!query) return true;

  const codeQuery = normalizeCodeSearch(rawQuery);
  const normalizedOrderCode = normalizeCodeSearch(order.orderCode);
  if (codeQuery && normalizedOrderCode.includes(codeQuery)) {
    return true;
  }

  const searchableParts: Array<string | null | undefined> = [
    order.orderCode,
    order.customerName,
    order.customerPhone,
    order.city,
    order.shippingAddress,
    order.postalCode,
    order.trackingCode,
    order.shaparakRef,
    order.couponCode,
    order.adminNote,
    order.imeiSample,
  ];

  if (Array.isArray(order.items)) {
    for (const item of order.items) {
      searchableParts.push(
        item.nameFa,
        item.brand,
        item.sku,
        item.partNumber,
        item.colorName,
        item.storageLabel,
        item.assignedImei
      );
    }
  }

  const phoneDigits = normalizeCodeSearch(order.customerPhone).replace(/\D/g, '');
  const queryDigits = codeQuery.replace(/\D/g, '');
  if (queryDigits.length >= 4 && phoneDigits.includes(queryDigits)) {
    return true;
  }

  const terms = query.split(' ').filter(Boolean);
  const haystack = searchableParts
    .map((p) => normalizeSearchText(p))
    .filter(Boolean)
    .join(' ');

  return terms.every((term) => {
    const termCode = term.replace(/^#+/, '');
    if (termCode && normalizedOrderCode.includes(termCode)) return true;
    return haystack.includes(term);
  });
}

export function matchesOrderPaymentStatusFilter(
  order: OrderRecord,
  paymentFilter: OrderPaymentFilter | undefined
): boolean {
  if (!paymentFilter || paymentFilter === 'all') return true;
  const resolved = resolveOrderPaymentSummary(order).status;
  if (paymentFilter === 'paid') return resolved === 'paid';
  if (paymentFilter === 'unpaid') return resolved === 'unpaid';
  if (paymentFilter === 'pending') {
    return resolved === 'pending' || resolved === 'pending_gateway';
  }
  if (paymentFilter === 'failed') return resolved === 'failed';
  if (paymentFilter === 'refunded') return resolved === 'refunded';
  return true;
}

export function matchesOrderFilters(
  order: OrderRecord,
  criteria: OrderFilterCriteria,
  customShippingMethods?: ReadonlyArray<ShippingMethodLookupItem>,
  customPaymentMethods?: ReadonlyArray<PaymentMethodLookupItem>,
  now = new Date()
): boolean {
  if (!matchesOrderSearch(order, criteria.search)) {
    return false;
  }

  if (criteria.status && criteria.status !== 'all') {
    if (order.status !== criteria.status) return false;
  }

  if (!matchesOrderPaymentStatusFilter(order, criteria.paymentStatus)) {
    return false;
  }

  if (criteria.deliverySlot && criteria.deliverySlot !== 'all') {
    if (order.deliverySlot !== criteria.deliverySlot) return false;
  }

  if (
    !matchesOrderCarrierAndPaymentFilter(
      order,
      criteria,
      customShippingMethods,
      customPaymentMethods
    )
  ) {
    return false;
  }

  if (criteria.city && criteria.city !== 'all') {
    const targetCity = normalizeSearchText(criteria.city);
    const orderCity = normalizeSearchText(order.city);
    if (!orderCity.includes(targetCity)) return false;
  }

  if (criteria.trackingStatus && criteria.trackingStatus !== 'all') {
    const hasTracking = Boolean(order.trackingCode && order.trackingCode.trim().length > 0);
    if (criteria.trackingStatus === 'with_tracking' && !hasTracking) return false;
    if (criteria.trackingStatus === 'without_tracking' && hasTracking) return false;
  }

  const amount = Number.isFinite(order.totalAmount) ? order.totalAmount : 0;
  if (
    typeof criteria.minAmount === 'number' &&
    Number.isFinite(criteria.minAmount) &&
    criteria.minAmount > 0 &&
    amount < criteria.minAmount
  ) {
    return false;
  }
  if (
    typeof criteria.maxAmount === 'number' &&
    Number.isFinite(criteria.maxAmount) &&
    criteria.maxAmount > 0 &&
    amount > criteria.maxAmount
  ) {
    return false;
  }

  const preset = criteria.datePreset ?? 'all';
  if (preset !== 'all' || criteria.dateFrom || criteria.dateTo) {
    const bounds = resolveDateRangeBounds(preset, criteria.dateFrom, criteria.dateTo, now);
    if (!matchesDateRange([order.createdAtIso, order.createdAt, order.updatedAt], bounds)) {
      return false;
    }
  }

  return true;
}

export function sortOrders(
  orders: ReadonlyArray<OrderRecord>,
  sort: OrderSortOption = 'newest'
): OrderRecord[] {
  const list = [...orders];
  list.sort((a, b) => {
    if (sort === 'amount_desc') {
      return (b.totalAmount || 0) - (a.totalAmount || 0);
    }
    if (sort === 'amount_asc') {
      return (a.totalAmount || 0) - (b.totalAmount || 0);
    }
    const ta = resolveOrderDate(a)?.getTime() ?? 0;
    const tb = resolveOrderDate(b)?.getTime() ?? 0;
    if (sort === 'oldest') {
      return ta !== tb ? ta - tb : a.orderCode.localeCompare(b.orderCode);
    }
    return tb !== ta ? tb - ta : b.orderCode.localeCompare(a.orderCode);
  });
  return list;
}

export function filterAndSortOrders(
  orders: ReadonlyArray<OrderRecord>,
  criteria: OrderFilterCriteria,
  customShippingMethods?: ReadonlyArray<ShippingMethodLookupItem>,
  customPaymentMethods?: ReadonlyArray<PaymentMethodLookupItem>,
  now = new Date()
): OrderRecord[] {
  const filtered = orders.filter((order) =>
    matchesOrderFilters(order, criteria, customShippingMethods, customPaymentMethods, now)
  );
  return sortOrders(filtered, criteria.sort ?? 'newest');
}
