import type { ManualOrderInput, ManualOrderItemInput } from '../types/admin';
import { toEnglishDigits } from './formatters';

export interface ManualOrderTotals {
  subtotal: number;
  itemsSellingTotal: number;
  productDiscount: number;
  shippingCost: number;
  couponDiscount: number;
  taxAmount: number;
  totalAmount: number;
}

export function generateManualOrderCode(now: Date = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `AMIR-M-${yy}${mm}${dd}-${rand}`;
}

export function normalizeIranianPhone(raw: string): string {
  return toEnglishDigits(raw || '')
    .trim()
    .replace(/[\s\-()]/g, '');
}

export function computeManualOrderTotals(
  items: Pick<ManualOrderItemInput, 'unitPrice' | 'originalUnitPrice' | 'qty'>[],
  shippingCost = 0,
  couponDiscount = 0,
  taxAmount = 0
): ManualOrderTotals {
  let subtotal = 0;
  let itemsSellingTotal = 0;

  for (const item of items) {
    const qty = Number.isFinite(item.qty) ? Math.max(1, Math.trunc(item.qty)) : 1;
    const unitPrice = Number.isFinite(item.unitPrice) ? Math.max(0, Math.round(item.unitPrice)) : 0;
    const orig =
      item.originalUnitPrice !== undefined && Number.isFinite(item.originalUnitPrice)
        ? Math.max(unitPrice, Math.round(item.originalUnitPrice))
        : unitPrice;

    subtotal += orig * qty;
    itemsSellingTotal += unitPrice * qty;
  }

  const productDiscount = Math.max(0, subtotal - itemsSellingTotal);
  const safeShipping = Number.isFinite(shippingCost) ? Math.max(0, Math.round(shippingCost)) : 0;
  const safeCouponDiscount = Number.isFinite(couponDiscount)
    ? Math.max(0, Math.round(couponDiscount))
    : 0;
  const safeTaxAmount = Number.isFinite(taxAmount) ? Math.max(0, Math.round(taxAmount)) : 0;
  const totalAmount = Math.max(
    0,
    itemsSellingTotal - safeCouponDiscount + safeShipping + safeTaxAmount
  );

  return {
    subtotal,
    itemsSellingTotal,
    productDiscount,
    shippingCost: safeShipping,
    couponDiscount: safeCouponDiscount,
    taxAmount: safeTaxAmount,
    totalAmount,
  };
}

export function validateManualOrderInput(
  input: Pick<
    ManualOrderInput,
    | 'customerName'
    | 'customerPhone'
    | 'city'
    | 'shippingAddress'
    | 'shippingCost'
    | 'couponDiscount'
    | 'taxAmount'
    | 'totalAmount'
    | 'items'
  >
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!input.customerName || input.customerName.trim().length < 2) {
    errors.customerName = 'نام خریدار باید حداقل ۲ کاراکتر باشد.';
  }

  const normalizedPhone = normalizeIranianPhone(input.customerPhone);
  if (
    !normalizedPhone ||
    !/^(09\d{9}|9\d{9}|\+989\d{9}|0\d{9,10})$/.test(normalizedPhone)
  ) {
    errors.customerPhone = 'شماره تماس معتبر وارد کنید (مثلاً 09123456789).';
  }

  if (!input.city || input.city.trim().length < 2) {
    errors.city = 'نام شهر مقصد الزامی است.';
  }

  if (!input.shippingAddress || input.shippingAddress.trim().length < 5) {
    errors.shippingAddress = 'نشانی کامل تحویل سفارش (حداقل ۵ کاراکتر) را وارد کنید.';
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    errors.items = 'حداقل یک کالا باید به سفارش اضافه شود.';
  } else {
    const hasInvalid = input.items.some(
      (item) =>
        !item.nameFa ||
        item.nameFa.trim().length < 2 ||
        !Number.isInteger(item.qty) ||
        item.qty < 1 ||
        !Number.isFinite(item.unitPrice) ||
        item.unitPrice < 0
    );
    if (hasInvalid) {
      errors.items = 'نام کالا، تعداد (حداقل ۱) و قیمت واحد هر ردیف باید معتبر باشد.';
    }
  }

  if (input.shippingCost !== undefined && (!Number.isFinite(input.shippingCost) || input.shippingCost < 0)) {
    errors.shippingCost = 'هزینه ارسال نمی‌تواند منفی باشد.';
  }

  if (
    input.couponDiscount !== undefined &&
    (!Number.isFinite(input.couponDiscount) || input.couponDiscount < 0)
  ) {
    errors.couponDiscount = 'مبلغ تخفیف نمی‌تواند منفی باشد.';
  }

  if (
    input.taxAmount !== undefined &&
    (!Number.isFinite(input.taxAmount) || input.taxAmount < 0)
  ) {
    errors.taxAmount = 'مبلغ مالیات نمی‌تواند منفی باشد.';
  }

  if (!Number.isFinite(input.totalAmount) || input.totalAmount < 0) {
    errors.totalAmount = 'مبلغ نهایی سفارش معتبر نیست.';
  }

  return errors;
}
