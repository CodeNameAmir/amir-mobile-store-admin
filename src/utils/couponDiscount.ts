import type { CouponItem } from '../types/admin';

export interface CouponOrderLineItem {
  productId: string;
  slug?: string;
  nameFa?: string;
  unitPrice: number;
  qty: number;
}

export interface CouponItemDiscount {
  index: number;
  productId: string;
  eligible: boolean;
  lineTotal: number;
  discountAmount: number;
}

export interface CouponEvaluationResult {
  valid: boolean;
  error?: string;
  cartSubtotal: number;
  eligibleSubtotal: number;
  discountAmount: number;
  isProductRestricted: boolean;
  matchedProductIds: string[];
  itemDiscounts: CouponItemDiscount[];
}

export interface EvaluateCouponOptions {
  userId?: string | null;
  now?: Date;
}

function normalizeToken(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

export function evaluateCouponForOrderItems(
  coupon: Pick<
    CouponItem,
    | 'code'
    | 'discountType'
    | 'discountValue'
    | 'maxDiscount'
    | 'minOrderAmount'
    | 'isActive'
    | 'startsAt'
    | 'expiresAt'
    | 'usageLimit'
    | 'usedCount'
    | 'allowedUserIds'
    | 'allowedProductIds'
    | 'allowedProducts'
  >,
  items: CouponOrderLineItem[],
  options: EvaluateCouponOptions = {}
): CouponEvaluationResult {
  const now = options.now ?? new Date();

  const normalizedLines = items.map((item, index) => {
    const qty = Number.isFinite(item.qty) ? Math.max(1, Math.trunc(item.qty)) : 1;
    const unitPrice = Number.isFinite(item.unitPrice)
      ? Math.max(0, Math.round(item.unitPrice))
      : 0;
    return {
      index,
      productId: String(item.productId || '').trim(),
      slug: item.slug ? String(item.slug).trim() : '',
      lineTotal: unitPrice * qty,
    };
  });

  const cartSubtotal = normalizedLines.reduce((sum, l) => sum + l.lineTotal, 0);

  const allowedProductSet = new Set<string>();
  for (const pid of coupon.allowedProductIds ?? []) {
    const tok = normalizeToken(pid);
    if (tok) allowedProductSet.add(tok);
  }
  for (const prod of coupon.allowedProducts ?? []) {
    const tok = normalizeToken(prod.id);
    if (tok) allowedProductSet.add(tok);
  }
  const isProductRestricted = allowedProductSet.size > 0;

  const emptyResult = (error: string): CouponEvaluationResult => ({
    valid: false,
    error,
    cartSubtotal,
    eligibleSubtotal: 0,
    discountAmount: 0,
    isProductRestricted,
    matchedProductIds: [],
    itemDiscounts: normalizedLines.map((l) => ({
      index: l.index,
      productId: l.productId,
      eligible: false,
      lineTotal: l.lineTotal,
      discountAmount: 0,
    })),
  });

  if (!coupon.isActive) {
    return emptyResult('این کد تخفیف در حال حاضر غیرفعال است.');
  }

  if (coupon.startsAt) {
    const startsMs = new Date(coupon.startsAt).getTime();
    if (Number.isFinite(startsMs) && now.getTime() < startsMs) {
      return emptyResult('زمان شروع اعتبار این کد تخفیف هنوز فرا نرسیده است.');
    }
  }

  if (coupon.expiresAt) {
    const expiresMs = new Date(coupon.expiresAt).getTime();
    if (Number.isFinite(expiresMs) && now.getTime() > expiresMs) {
      return emptyResult('مهلت استفاده از این کد تخفیف به پایان رسیده است.');
    }
  }

  if (
    coupon.usageLimit !== null &&
    coupon.usageLimit !== undefined &&
    coupon.usageLimit > 0 &&
    (coupon.usedCount ?? 0) >= coupon.usageLimit
  ) {
    return emptyResult('سقف مجاز استفاده از این کد تخفیف تکمیل شده است.');
  }

  const allowedUsers = (coupon.allowedUserIds ?? []).map((u) => String(u).trim()).filter(Boolean);
  if (allowedUsers.length > 0) {
    const userId = options.userId ? String(options.userId).trim() : '';
    if (!userId) {
      return emptyResult('این کد تخفیف اختصاصی است؛ ابتدا مشتری مجاز را انتخاب کنید.');
    }
    if (!allowedUsers.includes(userId)) {
      return emptyResult('این کد تخفیف برای مشتری انتخاب‌شده مجاز نیست.');
    }
  }

  if (normalizedLines.length === 0 || cartSubtotal <= 0) {
    return emptyResult('ابتدا حداقل یک کالا با مبلغ معتبر به سفارش اضافه کنید.');
  }

  const lineEligibility = normalizedLines.map((line) => {
    if (!isProductRestricted) return true;
    const idTok = normalizeToken(line.productId);
    const slugTok = normalizeToken(line.slug);
    return (
      (idTok !== '' && allowedProductSet.has(idTok)) ||
      (slugTok !== '' && allowedProductSet.has(slugTok))
    );
  });

  const eligibleLines = normalizedLines.filter((_, idx) => lineEligibility[idx]);
  const eligibleSubtotal = eligibleLines.reduce((sum, l) => sum + l.lineTotal, 0);

  if (isProductRestricted && eligibleLines.length === 0) {
    return emptyResult(
      'این کد تخفیف فقط برای محصولات منتخب معتبر است و هیچ‌کدام از آن‌ها در سفارش وجود ندارد.'
    );
  }

  if (eligibleSubtotal <= 0) {
    return emptyResult('مبلغ کالاهای مشمول این کد تخفیف برای اعمال تخفیف کافی نیست.');
  }

  if (coupon.minOrderAmount > 0 && cartSubtotal < coupon.minOrderAmount) {
    return emptyResult(
      `حداقل مبلغ سفارش برای استفاده از این کد تخفیف رعایت نشده است.`
    );
  }

  let discountAmount = 0;
  if (coupon.discountType === 'percent') {
    const pct = Math.max(0, Math.min(100, Number(coupon.discountValue) || 0));
    discountAmount = Math.round((eligibleSubtotal * pct) / 100);
    if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined && coupon.maxDiscount > 0) {
      discountAmount = Math.min(discountAmount, Math.round(coupon.maxDiscount));
    }
  } else {
    discountAmount = Math.max(0, Math.round(Number(coupon.discountValue) || 0));
  }

  // Never let the discount exceed the subtotal of the eligible products
  discountAmount = Math.max(0, Math.min(discountAmount, eligibleSubtotal));

  // Distribute discount strictly across eligible lines; non-eligible lines always get 0
  const itemDiscounts: CouponItemDiscount[] = normalizedLines.map((line, idx) => ({
    index: line.index,
    productId: line.productId,
    eligible: lineEligibility[idx],
    lineTotal: line.lineTotal,
    discountAmount: 0,
  }));

  if (discountAmount > 0 && eligibleLines.length > 0) {
    let allocated = 0;
    let largestIdx = eligibleLines[0].index;
    let largestTotal = -1;

    for (const line of eligibleLines) {
      if (line.lineTotal > largestTotal) {
        largestTotal = line.lineTotal;
        largestIdx = line.index;
      }
      const share = Math.floor((discountAmount * line.lineTotal) / eligibleSubtotal);
      itemDiscounts[line.index].discountAmount = share;
      allocated += share;
    }

    const remainder = discountAmount - allocated;
    if (remainder > 0) {
      itemDiscounts[largestIdx].discountAmount += remainder;
    }
  }

  const matchedProductIds = Array.from(
    new Set(eligibleLines.map((l) => l.productId).filter(Boolean))
  );

  return {
    valid: true,
    cartSubtotal,
    eligibleSubtotal,
    discountAmount,
    isProductRestricted,
    matchedProductIds,
    itemDiscounts,
  };
}
