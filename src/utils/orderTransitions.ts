import type { OrderStatus } from '../types/admin';

export const ORDER_ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ['pending_payment', 'paid', 'cancelled', 'expired'],
  paid: ['paid', 'preparing', 'shipped', 'cancelled'],
  preparing: ['preparing', 'shipped', 'delivered', 'cancelled'],
  shipped: ['shipped', 'delivered', 'returned'],
  delivered: ['delivered', 'returned'],
  cancelled: ['cancelled'],
  expired: ['expired'],
  returned: ['returned'],
};

export const ORDER_FULFILLMENT_EDITABLE_STATUSES: readonly OrderStatus[] = [
  'pending_payment',
  'paid',
  'preparing',
  'shipped',
  'delivered',
  'returned',
];

export const CANCELLABLE_ORDER_STATUSES: readonly OrderStatus[] = [
  'pending_payment',
  'paid',
  'preparing',
];

export function canTransitionOrderStatus(
  fromStatus: OrderStatus | string | undefined,
  toStatus: OrderStatus | string
): boolean {
  if (!fromStatus) return true;
  const allowed = ORDER_ALLOWED_TRANSITIONS[fromStatus as OrderStatus];
  if (!allowed) return true;
  return allowed.includes(toStatus as OrderStatus);
}

export function getAllowedNextStatuses(currentStatus: OrderStatus | string | undefined): OrderStatus[] {
  if (!currentStatus) return ['paid', 'preparing', 'shipped', 'delivered'];
  if (currentStatus === 'cancelled') return ['cancelled'];
  const allowed = ORDER_ALLOWED_TRANSITIONS[currentStatus as OrderStatus];
  if (!allowed) return [...ORDER_FULFILLMENT_EDITABLE_STATUSES];
  return allowed.filter((st) => st !== 'cancelled');
}

export const ORDER_FULFILLMENT_STEPS: readonly OrderStatus[] = [
  'paid',
  'preparing',
  'shipped',
  'delivered',
];

export const ORDER_NEXT_STEP_MAP: Partial<Record<OrderStatus, OrderStatus>> = {
  pending_payment: 'paid',
  paid: 'preparing',
  preparing: 'shipped',
  shipped: 'delivered',
};

export function getRecommendedNextOrderStatus(
  currentStatus: OrderStatus | string | undefined
): OrderStatus | null {
  if (!currentStatus) return 'preparing';
  const normalized = String(currentStatus).trim().toLowerCase() as OrderStatus;
  return ORDER_NEXT_STEP_MAP[normalized] ?? null;
}

export interface OrderTransitionMenuOption {
  status: OrderStatus;
  isCurrent: boolean;
  isRecommendedNext: boolean;
}

export function getOrderTransitionMenuOptions(
  currentStatus: OrderStatus | string | undefined
): OrderTransitionMenuOption[] {
  const allowed = getAllowedNextStatuses(currentStatus);
  const currentNorm = currentStatus ? (String(currentStatus).trim().toLowerCase() as OrderStatus) : undefined;
  const recommended = getRecommendedNextOrderStatus(currentNorm);

  // Order options clearly: recommended next step first after current (or right at top for quick scanning), then remaining allowed steps
  const sorted = [...allowed].sort((a, b) => {
    if (a === recommended && b !== recommended) return -1;
    if (b === recommended && a !== recommended) return 1;
    if (a === currentNorm && b !== currentNorm) return -1;
    if (b === currentNorm && a !== currentNorm) return 1;
    return 0;
  });

  return sorted.map((status) => ({
    status,
    isCurrent: status === currentNorm,
    isRecommendedNext: status === recommended,
  }));
}

export function canCancelOrder(status: OrderStatus | string | undefined): boolean {
  if (!status) return false;
  return CANCELLABLE_ORDER_STATUSES.includes(status as OrderStatus);
}

export function validateOrderCancellation(
  status: OrderStatus | string | undefined,
  reason: string
): string | null {
  if (!canCancelOrder(status)) {
    return 'فقط سفارش‌های در انتظار پرداخت، ثبت‌شده یا در حال آماده‌سازی قابل لغو هستند.';
  }
  const clean = reason.trim();
  if (clean.length < 4) {
    return 'وارد کردن دلیل لغو سفارش (حداقل ۴ کاراکتر) الزامی است.';
  }
  return null;
}
