import type { OrderRecord } from '../types/admin';
import {
  resolveOrderPaymentMethodSummary,
  resolveOrderShippingSummary,
  type PaymentMethodLookupItem,
  type ShippingMethodLookupItem,
} from './formatters';

export interface OrderFilterCriteria {
  shippingCarrier?: string | 'all';
  paymentMethod?: string | 'all';
}

export function matchesOrderCarrierAndPaymentFilter(
  order: OrderRecord,
  criteria: OrderFilterCriteria,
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
