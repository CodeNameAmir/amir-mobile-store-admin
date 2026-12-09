// @ts-nocheck
/**
 * AMIR MOBILE STORE — Express Admin Phase Routes (Copy into your Render Backend repo)
 * Mount inside your existing authenticated `/api/admin` router (after requireAuth & requireAdmin).
 * Also register `app.use('/api', apiNotFoundJsonHandler)` BEFORE Express SPA `app.get('*')`
 * so unknown `/api/*` paths return JSON 404 instead of `index.html`.
 */
import type { NextFunction, Request, Response, Router } from 'express';
import express from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';

interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    email: string;
    role: string;
  };
}

export function apiNotFoundJsonHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: 'مسیر API درخواست‌شده در سرور یافت نشد.' });
}

export interface StorefrontCouponCartItem {
  productId?: string;
  product_id?: string;
  id?: string;
  slug?: string;
  unitPrice?: number;
  unit_price?: number;
  price?: number;
  qty?: number;
  quantity?: number;
}

export async function evaluateStorefrontCoupon(
  supabase: SupabaseClient,
  params: {
    code: string;
    userId?: string | null;
    items: StorefrontCouponCartItem[];
  }
) {
  const normalizedCode = String(params.code || '').trim().toUpperCase();
  if (!normalizedCode) {
    return {
      valid: false,
      status: 400,
      error: 'کد تخفیف وارد نشده است.',
      cartSubtotal: 0,
      eligibleSubtotal: 0,
      discountAmount: 0,
      isProductRestricted: false,
      matchedProductIds: [] as string[],
      itemDiscounts: [] as Array<{
        index: number;
        productId: string;
        eligible: boolean;
        lineTotal: number;
        discountAmount: number;
      }>,
    };
  }

  const { data: coupon, error } = await supabase
    .from('coupons')
    .select('*')
    .ilike('code', normalizedCode)
    .maybeSingle();

  if (error) throw error;
  if (!coupon) {
    return {
      valid: false,
      status: 404,
      error: 'کد تخفیف واردشده معتبر نیست.',
      cartSubtotal: 0,
      eligibleSubtotal: 0,
      discountAmount: 0,
      isProductRestricted: false,
      matchedProductIds: [] as string[],
      itemDiscounts: [],
    };
  }

  const rawItems = Array.isArray(params.items) ? params.items : [];
  const normalizedLines = rawItems.map((item, index) => {
    const productId = String(item?.productId ?? item?.product_id ?? item?.id ?? '').trim();
    const slug = String(item?.slug ?? '').trim();
    const qty = Math.max(1, Math.trunc(Number(item?.qty ?? item?.quantity ?? 1) || 1));
    const unitPrice = Math.max(
      0,
      Math.round(Number(item?.unitPrice ?? item?.unit_price ?? item?.price ?? 0) || 0)
    );
    return { index, productId, slug, qty, unitPrice, lineTotal: unitPrice * qty };
  });

  const cartSubtotal = normalizedLines.reduce((sum, line) => sum + line.lineTotal, 0);

  const rawAllowedProducts =
    coupon.allowed_product_ids ?? coupon.applicable_product_ids ?? [];
  const allowedProductTokens = new Set<string>(
    (Array.isArray(rawAllowedProducts) ? rawAllowedProducts : [])
      .map((id: unknown) => String(id || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const isProductRestricted = allowedProductTokens.size > 0;

  // Also resolve slugs <-> IDs from public.products so slug-based or id-based cart items match accurately
  if (isProductRestricted) {
    const productTokens = Array.from(
      new Set(
        normalizedLines
          .flatMap((l) => [l.productId, l.slug])
          .map((v) => v.trim())
          .filter(Boolean)
      )
    );
    const { data: catalogMatches } = await supabase
      .from('products')
      .select('id, slug')
      .or(
        [
          `id.in.(${Array.from(allowedProductTokens).map((t) => `"${t}"`).join(',')})`,
          ...(productTokens.length > 0
            ? [
                `id.in.(${productTokens.map((t) => `"${t}"`).join(',')})`,
                `slug.in.(${productTokens.map((t) => `"${t}"`).join(',')})`,
              ]
            : []),
        ].join(',')
      );
    for (const row of catalogMatches || []) {
      const idTok = String(row.id || '').trim().toLowerCase();
      const slugTok = String(row.slug || '').trim().toLowerCase();
      if (allowedProductTokens.has(idTok) || allowedProductTokens.has(slugTok)) {
        if (idTok) allowedProductTokens.add(idTok);
        if (slugTok) allowedProductTokens.add(slugTok);
      }
    }
  }

  const fail = (status: number, message: string) => ({
    valid: false,
    status,
    error: message,
    cartSubtotal,
    eligibleSubtotal: 0,
    discountAmount: 0,
    isProductRestricted,
    matchedProductIds: [] as string[],
    itemDiscounts: normalizedLines.map((l) => ({
      index: l.index,
      productId: l.productId,
      eligible: false,
      lineTotal: l.lineTotal,
      discountAmount: 0,
    })),
  });

  if (coupon.is_active === false) {
    return fail(400, 'این کد تخفیف غیرفعال است.');
  }

  const nowMs = Date.now();
  if (coupon.starts_at && new Date(coupon.starts_at).getTime() > nowMs) {
    return fail(400, 'زمان شروع اعتبار این کد تخفیف هنوز فرا نرسیده است.');
  }
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < nowMs) {
    return fail(400, 'مهلت استفاده از این کد تخفیف به پایان رسیده است.');
  }
  if (
    coupon.usage_limit != null &&
    Number(coupon.usage_limit) > 0 &&
    Number(coupon.used_count || 0) >= Number(coupon.usage_limit)
  ) {
    return fail(400, 'سقف مجاز استفاده از این کد تخفیف تکمیل شده است.');
  }

  const allowedUserIds = Array.isArray(coupon.allowed_user_ids)
    ? coupon.allowed_user_ids.map((u: unknown) => String(u || '').trim()).filter(Boolean)
    : [];
  const userId = params.userId ? String(params.userId).trim() : '';
  if (allowedUserIds.length > 0) {
    if (!userId || !allowedUserIds.includes(userId)) {
      return fail(403, 'این کد تخفیف برای حساب کاربری شما مجاز نیست.');
    }
  }

  if (coupon.first_purchase_only) {
    if (!userId) {
      return fail(401, 'این کد تخفیف ویژه اولین خرید است؛ ابتدا وارد حساب کاربری شوید.');
    }
    const { count: priorCount } = await supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .not('status', 'in', '(cancelled,expired,failed)');
    if ((priorCount ?? 0) > 0) {
      return fail(400, 'این کد تخفیف فقط برای اولین خرید معتبر است.');
    }
  }

  if (coupon.per_user_limit != null && Number(coupon.per_user_limit) > 0 && userId) {
    const { count: userUses } = await supabase
      .from('coupon_redemptions')
      .select('id', { count: 'exact', head: true })
      .eq('coupon_code', String(coupon.code))
      .eq('user_id', userId);
    if ((userUses ?? 0) >= Number(coupon.per_user_limit)) {
      return fail(400, 'سقف استفاده شما از این کد تخفیف تکمیل شده است.');
    }
  }

  if (normalizedLines.length === 0 || cartSubtotal <= 0) {
    return fail(400, 'سبد خرید برای اعمال کد تخفیف خالی است.');
  }

  const lineEligibility = normalizedLines.map((line) => {
    if (!isProductRestricted) return true;
    const idTok = line.productId.toLowerCase();
    const slugTok = line.slug.toLowerCase();
    return (
      (idTok !== '' && allowedProductTokens.has(idTok)) ||
      (slugTok !== '' && allowedProductTokens.has(slugTok))
    );
  });

  const eligibleLines = normalizedLines.filter((_, idx) => lineEligibility[idx]);
  const eligibleSubtotal = eligibleLines.reduce((sum, line) => sum + line.lineTotal, 0);

  if (isProductRestricted && eligibleLines.length === 0) {
    return fail(
      400,
      'این کد تخفیف فقط برای محصولات منتخب معتبر است و هیچ‌کدام در سبد خرید شما وجود ندارد.'
    );
  }

  if (eligibleSubtotal <= 0) {
    return fail(400, 'مبلغ کالاهای مشمول این کد تخفیف برای محاسبه تخفیف کافی نیست.');
  }

  const minOrderAmount = Math.max(0, Number(coupon.min_order_amount || 0));
  if (minOrderAmount > 0 && cartSubtotal < minOrderAmount) {
    return fail(400, 'مبلغ سبد خرید به حداقل نصاب لازم برای استفاده از این کد تخفیف نرسیده است.');
  }

  let discountAmount = 0;
  if (coupon.discount_type === 'percent') {
    const pct = Math.max(0, Math.min(100, Number(coupon.discount_value || 0)));
    discountAmount = Math.round((eligibleSubtotal * pct) / 100);
    if (coupon.max_discount != null && Number(coupon.max_discount) > 0) {
      discountAmount = Math.min(discountAmount, Math.round(Number(coupon.max_discount)));
    }
  } else {
    discountAmount = Math.max(0, Math.round(Number(coupon.discount_value || 0)));
  }

  // Strictly cap at eligibleSubtotal so non-eligible cart items NEVER receive discount
  discountAmount = Math.max(0, Math.min(discountAmount, eligibleSubtotal));

  const itemDiscounts = normalizedLines.map((line, idx) => ({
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

  return {
    valid: true,
    status: 200,
    couponCode: String(coupon.code),
    discountType: coupon.discount_type === 'fixed' ? 'fixed' : 'percent',
    discountValue: Number(coupon.discount_value || 0),
    cartSubtotal,
    eligibleSubtotal,
    discountAmount,
    isProductRestricted,
    matchedProductIds: Array.from(new Set(eligibleLines.map((l) => l.productId).filter(Boolean))),
    itemDiscounts,
  };
}

export function createPublicCouponRouter(deps: { supabase: SupabaseClient }): Router {
  const router = express.Router();
  const handleValidate = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const b = req.body || {};
      const items = Array.isArray(b.items) ? b.items : Array.isArray(b.cartItems) ? b.cartItems : [];
      const result = await evaluateStorefrontCoupon(deps.supabase, {
        code: String(b.code || b.couponCode || ''),
        userId: req.authUser?.id ?? (b.userId ? String(b.userId) : null),
        items,
      });
      if (!result.valid) {
        res.status(result.status || 400).json(result);
        return;
      }
      res.json(result);
    } catch (err) {
      next(err);
    }
  };
  router.post('/validate', handleValidate);
  router.post('/apply', handleValidate);
  return router;
}

export function createAdminPhaseRouter(deps: {
  supabase: SupabaseClient;
  sendEmail?: (params: {
    to: string;
    subject: string;
    html: string;
    text?: string;
    from?: string;
    replyTo?: string;
    reply_to?: string;
    idempotencyKey?: string;
    tags?: Array<{ name: string; value: string }>;
  }) => Promise<{
    sent?: boolean;
    delivered?: boolean;
    provider?: string;
    errorMessage?: string;
  }>;
  writeAuditLog?: (params: {
    adminId?: string;
    adminEmail?: string;
    action: string;
    targetType: string;
    targetId: string;
    details?: Record<string, unknown>;
  }) => Promise<void>;
}): Router {
  const router = express.Router();
  const { supabase } = deps;

  const escapeHtml = (raw: string): string =>
    raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const wrapRtlEmailHtml = (subject: string, bodyText: string, signature?: string): string => {
    const paragraphs = bodyText
      .split(/\n{2,}/)
      .map((p) => `<p style="margin:0 0 12px;line-height:1.8">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`)
      .join('');
    const footerText = escapeHtml((signature || 'فروشگاه موبایل امیر').trim() || 'فروشگاه موبایل امیر');
    return `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#f8fafc;padding:24px;color:#111827"><div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:24px"><h2 style="margin:0 0 16px;font-size:16px;color:#0f49bd">${escapeHtml(subject)}</h2><div style="font-size:14px;color:#374151">${paragraphs}</div><hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0"/><p style="margin:0;font-size:12px;color:#6b7280">${footerText}</p></div></div>`;
  };

  const logAction = async (
    req: AuthenticatedRequest,
    action: string,
    targetType: string,
    targetId: string,
    details: Record<string, unknown> = {}
  ) => {
    try {
      if (deps.writeAuditLog) {
        await deps.writeAuditLog({
          adminId: req.authUser?.id,
          adminEmail: req.authUser?.email,
          action,
          targetType,
          targetId,
          details,
        });
        return;
      }
      await supabase.from('admin_audit_logs').insert({
        admin_user_id: req.authUser?.id ?? null,
        admin_email: req.authUser?.email ?? 'admin@codenameamir.ir',
        action,
        target_type: targetType,
        target_id: targetId,
        details,
      });
    } catch {
      // Do not fail primary mutation if audit log insert throws
    }
  };

  const isValidSimpleEmail = (raw: unknown): boolean => {
    const val = String(raw ?? '').trim();
    return Boolean(val && val.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val));
  };

  const isUuidValue = (raw: unknown): boolean =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      String(raw ?? '').trim()
    );

  const extractReplyToInput = (
    body: Record<string, any> | undefined
  ): { replyTo?: string; invalid: boolean } => {
    const rawCandidate = body?.replyTo ?? body?.replyToEmail ?? body?.reply_to;
    if (rawCandidate === undefined || rawCandidate === null) {
      return { invalid: false };
    }
    const clean = String(rawCandidate).trim();
    if (!clean) return { invalid: false };
    if (!isValidSimpleEmail(clean)) {
      return { invalid: true };
    }
    return { replyTo: clean, invalid: false };
  };

  const loadEmailSettingsContext = async (): Promise<{
    storeName: string;
    fromEmail: string;
    fromHeader: string;
    replyToEmail?: string;
    footerSignature: string;
    emailSettings: Record<string, any>;
    resendKey: string;
  }> => {
    let storeName = 'فروشگاه موبایل امیر';
    let emailSettings: Record<string, any> = {};
    let supportEmail = '';
    try {
      const { data: settingsRows } = await supabase
        .from('store_settings')
        .select('key, value')
        .in('key', ['general_settings', 'admin_notification_settings']);
      for (const row of settingsRows || []) {
        if (row.key === 'general_settings') {
          if (row.value?.identity?.storeName) {
            storeName = String(row.value.identity.storeName).trim() || storeName;
          }
          supportEmail = String(
            row.value?.contact?.supportEmail || row.value?.contact?.email || ''
          ).trim();
        }
        if (row.key === 'admin_notification_settings') {
          emailSettings = row.value?.notifications?.email || row.value?.email || {};
        }
      }
    } catch {
      // Fallback safely to environment defaults
    }

    const fromEmail = String(
      emailSettings.fromEmail ||
        process.env.EMAIL_FROM ||
        process.env.RESEND_FROM ||
        process.env.RESEND_FROM_EMAIL ||
        process.env.MAIL_FROM ||
        process.env.SMTP_FROM ||
        'noreply@codenameamir.ir'
    ).trim();
    const senderName = String(emailSettings.senderName || storeName).trim();
    const fromHeader = senderName && !fromEmail.includes('<') ? `${senderName} <${fromEmail}>` : fromEmail;

    const replyToCandidates = [
      emailSettings.replyToEmail,
      supportEmail,
      process.env.EMAIL_REPLY_TO,
      process.env.RESEND_REPLY_TO,
    ];
    const replyToEmail = replyToCandidates
      .map((item) => String(item || '').trim())
      .find((item) => isValidSimpleEmail(item));

    const footerSignature = String(
      emailSettings.footerSignature || `با احترام، ${storeName}`
    ).trim();

    return {
      storeName,
      fromEmail,
      fromHeader,
      replyToEmail,
      footerSignature,
      emailSettings,
      resendKey: String(process.env.RESEND_API_KEY || '').trim(),
    };
  };

  // =========================================================================
  // Email Dispatch Helper (Uses injected server sendEmail or Resend API)
  // =========================================================================
  const sendTransactionalEmail = async (params: {
    to: string;
    subject: string;
    text: string;
    html?: string;
    replyTo?: string | null;
    idempotencyKey?: string;
    category?: string;
  }): Promise<{ delivered: boolean; provider: string; errorMessage?: string }> => {
    const emailCtx = await loadEmailSettingsContext();
    const effectiveReplyTo =
      params.replyTo && isValidSimpleEmail(params.replyTo)
        ? params.replyTo.trim()
        : emailCtx.replyToEmail;
    const html =
      params.html || wrapRtlEmailHtml(params.subject, params.text, emailCtx.footerSignature);

    if (deps.sendEmail) {
      const res = await deps.sendEmail({
        to: params.to,
        subject: params.subject,
        html,
        text: params.text,
        from: emailCtx.fromHeader,
        ...(effectiveReplyTo ? { replyTo: effectiveReplyTo, reply_to: effectiveReplyTo } : {}),
        ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
        ...(params.category ? { tags: [{ name: 'category', value: params.category }] } : {}),
      });
      const ok = Boolean(res?.delivered ?? res?.sent);
      return {
        delivered: ok,
        provider: res?.provider || (ok ? 'resend' : 'resend-error'),
        errorMessage: res?.errorMessage,
      };
    }

    if (!emailCtx.resendKey) {
      return { delivered: false, provider: 'sandbox-preview' };
    }

    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${emailCtx.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailCtx.fromHeader,
          to: [params.to],
          ...(effectiveReplyTo ? { reply_to: effectiveReplyTo } : {}),
          subject: params.subject,
          text: params.text,
          html,
        }),
      });
      if (!resp.ok) {
        const errPayload = await resp.json().catch(() => ({})) as Record<string, unknown>;
        const errMessage =
          (typeof errPayload?.message === 'string' && errPayload.message) ||
          (typeof errPayload?.error === 'string' && errPayload.error) ||
          `HTTP ${resp.status}`;
        console.error('[express-admin-phase-routes] Resend email error:', {
          status: resp.status,
          from: emailCtx.fromHeader,
          replyTo: effectiveReplyTo,
          to: params.to,
          errMessage,
        });
        return { delivered: false, provider: 'resend-error', errorMessage: errMessage };
      }
      return { delivered: true, provider: 'resend' };
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : 'Network error calling Resend';
      console.error('[express-admin-phase-routes] Resend fetch failed:', errMessage);
      return { delivered: false, provider: 'resend-error', errorMessage: errMessage };
    }
  };

  // =========================================================================
  // SMS Dispatch Helper (Kavenegar REST API, custom webhook, or safe preview)
  // =========================================================================
  const normalizeMobile = (raw: string): string => {
    const digits = String(raw || '').replace(/[\s\-()]/g, '');
    if (/^09\d{9}$/.test(digits)) return digits;
    if (/^\+989\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
    if (/^00989\d{9}$/.test(digits)) return `0${digits.slice(4)}`;
    if (/^989\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
    if (/^9\d{9}$/.test(digits)) return `0${digits}`;
    return digits;
  };

  const sendSmsMessage = async (params: {
    to: string;
    message: string;
  }): Promise<{ delivered: boolean; provider: string; errorMessage?: string }> => {
    const receptor = normalizeMobile(params.to);
    if (!/^09\d{9}$/.test(receptor)) {
      return { delivered: false, provider: 'validation', errorMessage: 'شماره موبایل معتبر نیست.' };
    }

    const kavenegarKey = String(process.env.KAVENEGAR_API_KEY || '').trim();
    if (kavenegarKey) {
      try {
        const sender = String(process.env.KAVENEGAR_SENDER || '').trim();
        const form = new URLSearchParams({
          receptor,
          message: params.message,
          ...(sender ? { sender } : {}),
        });
        const resp = await fetch(
          `https://api.kavenegar.com/v1/${encodeURIComponent(kavenegarKey)}/sms/send.json`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form.toString(),
          }
        );
        if (!resp.ok) {
          return { delivered: false, provider: 'kavenegar', errorMessage: `HTTP ${resp.status}` };
        }
        return { delivered: true, provider: 'kavenegar' };
      } catch (err) {
        return {
          delivered: false,
          provider: 'kavenegar',
          errorMessage: err instanceof Error ? err.message : 'خطای ارتباط با سامانه پیامک',
        };
      }
    }

    const webhookUrl = String(process.env.SMS_API_URL || '').trim();
    if (webhookUrl) {
      try {
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(process.env.SMS_API_KEY
              ? { Authorization: `Bearer ${String(process.env.SMS_API_KEY).trim()}` }
              : {}),
          },
          body: JSON.stringify({ to: receptor, message: params.message }),
        });
        if (!resp.ok) {
          return { delivered: false, provider: 'sms-webhook', errorMessage: `HTTP ${resp.status}` };
        }
        return { delivered: true, provider: 'sms-webhook' };
      } catch (err) {
        return {
          delivered: false,
          provider: 'sms-webhook',
          errorMessage: err instanceof Error ? err.message : 'خطای ارتباط با وب‌هوک پیامک',
        };
      }
    }

    return { delivered: false, provider: 'sandbox-preview' };
  };

  const normalizeIdList = (raw: unknown): string[] => {
    if (!Array.isArray(raw)) return [];
    const unique: string[] = [];
    for (const item of raw) {
      const id = String(item || '').trim();
      if (id && !unique.includes(id)) unique.push(id);
    }
    return unique;
  };

  // =========================================================================
  // 1. COUPONS & REDEMPTIONS (public.coupons + public.coupon_redemptions)
  // =========================================================================
  const hydrateCouponRows = async (coupons: any[]) => {
    const userIdSet = new Set<string>();
    const productIdSet = new Set<string>();
    for (const c of coupons) {
      const userIds = Array.isArray(c.allowed_user_ids) ? c.allowed_user_ids : [];
      for (const uid of userIds) {
        if (uid) userIdSet.add(String(uid));
      }
      const prodIds = Array.isArray(c.allowed_product_ids) ? c.allowed_product_ids : [];
      for (const pid of prodIds) {
        if (pid) productIdSet.add(String(pid));
      }
    }

    const userMap = new Map<string, Record<string, unknown>>();
    if (userIdSet.size > 0) {
      const { data: usersData } = await supabase
        .from('app_users')
        .select('id, full_name, email, phone')
        .in('id', Array.from(userIdSet));
      for (const u of usersData || []) {
        userMap.set(String(u.id), u);
      }
    }

    const productMap = new Map<string, Record<string, unknown>>();
    if (productIdSet.size > 0) {
      const { data: productsData } = await supabase
        .from('products')
        .select('id, name_fa, brand, price, image_url')
        .in('id', Array.from(productIdSet));
      for (const p of productsData || []) {
        productMap.set(String(p.id), p);
      }
    }

    return coupons.map((c) => {
      const userIds = Array.isArray(c.allowed_user_ids) ? c.allowed_user_ids.map(String) : [];
      const allowed_users = userIds
        .map((uid) => userMap.get(uid))
        .filter((u): u is Record<string, unknown> => Boolean(u));
      const productIds = Array.isArray(c.allowed_product_ids) ? c.allowed_product_ids.map(String) : [];
      const allowed_products = productIds
        .map((pid) => productMap.get(pid))
        .filter((p): p is Record<string, unknown> => Boolean(p));
      return {
        ...c,
        first_purchase_only: Boolean(c.first_purchase_only),
        allowed_user_ids: userIds,
        ...(allowed_users.length > 0 ? { allowed_users } : {}),
        allowed_product_ids: productIds,
        ...(allowed_products.length > 0 ? { allowed_products } : {}),
      };
    });
  };

  router.get('/coupons', async (_req, res, next) => {
    try {
      const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;

      const hydrated = await hydrateCouponRows(data || []);
      res.json({ coupons: hydrated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/coupons', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const code = String(b.code || '').trim().toUpperCase();
      if (!code) {
        res.status(400).json({ error: 'کد تخفیف الزامی است.' });
        return;
      }
      const allowedUserIds = normalizeIdList(b.allowedUserIds ?? b.allowed_user_ids);
      const allowedProductIds = normalizeIdList(
        b.allowedProductIds ??
          b.allowed_product_ids ??
          b.applicableProductIds ??
          b.applicable_product_ids ??
          b.productIds ??
          b.product_ids
      );
      const payload = {
        code,
        discount_type: b.discountType === 'fixed' ? 'fixed' : 'percent',
        discount_value: Math.max(0, Number(b.discountValue || 0)),
        max_discount: b.maxDiscount != null ? Number(b.maxDiscount) : null,
        min_order_amount: Math.max(0, Number(b.minOrderAmount || 0)),
        is_active: b.isActive !== false,
        description_fa: String(b.descriptionFa || '').trim(),
        starts_at: b.startsAt || null,
        expires_at: b.expiresAt || null,
        usage_limit: b.usageLimit != null ? Number(b.usageLimit) : null,
        per_user_limit: b.perUserLimit != null ? Number(b.perUserLimit) : null,
        first_purchase_only: Boolean(b.firstPurchaseOnly ?? b.first_purchase_only),
        allowed_user_ids: allowedUserIds,
        allowed_product_ids: allowedProductIds,
      };
      const { data, error } = await supabase.from('coupons').insert(payload).select('*').single();
      if (error) throw error;
      const [hydratedCoupon] = await hydrateCouponRows([data]);
      await logAction(req, 'coupon.create', 'coupon', code, payload);
      res.status(201).json({ coupon: hydratedCoupon || data });
    } catch (err) {
      next(err);
    }
  });

  const updateCouponHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const code = decodeURIComponent(String(req.params.code || '')).trim().toUpperCase();
      const b = req.body || {};
      const patch: Record<string, unknown> = {};
      if (b.discountType !== undefined) patch.discount_type = b.discountType === 'fixed' ? 'fixed' : 'percent';
      if (b.discountValue !== undefined) patch.discount_value = Math.max(0, Number(b.discountValue));
      if (b.maxDiscount !== undefined) patch.max_discount = b.maxDiscount != null ? Number(b.maxDiscount) : null;
      if (b.minOrderAmount !== undefined) patch.min_order_amount = Math.max(0, Number(b.minOrderAmount));
      if (b.isActive !== undefined) patch.is_active = Boolean(b.isActive);
      if (b.descriptionFa !== undefined) patch.description_fa = String(b.descriptionFa || '');
      if (b.startsAt !== undefined) patch.starts_at = b.startsAt || null;
      if (b.expiresAt !== undefined) patch.expires_at = b.expiresAt || null;
      if (b.usageLimit !== undefined) patch.usage_limit = b.usageLimit != null ? Number(b.usageLimit) : null;
      if (b.perUserLimit !== undefined) patch.per_user_limit = b.perUserLimit != null ? Number(b.perUserLimit) : null;
      if (b.firstPurchaseOnly !== undefined || b.first_purchase_only !== undefined) {
        patch.first_purchase_only = Boolean(b.firstPurchaseOnly ?? b.first_purchase_only);
      }
      if (b.allowedUserIds !== undefined || b.allowed_user_ids !== undefined) {
        patch.allowed_user_ids = normalizeIdList(b.allowedUserIds ?? b.allowed_user_ids);
      }
      const rawAllowedProducts =
        b.allowedProductIds ??
        b.allowed_product_ids ??
        b.applicableProductIds ??
        b.applicable_product_ids ??
        b.productIds ??
        b.product_ids;
      if (rawAllowedProducts !== undefined) {
        patch.allowed_product_ids = normalizeIdList(rawAllowedProducts);
      }

      const { data, error } = await supabase.from('coupons').update(patch).eq('code', code).select('*').single();
      if (error) throw error;
      const [hydratedCoupon] = await hydrateCouponRows([data]);
      await logAction(req, 'coupon.update', 'coupon', code, patch);
      res.json({ coupon: hydratedCoupon || data });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/coupons/:code', updateCouponHandler);
  router.put('/coupons/:code', updateCouponHandler);

  router.delete('/coupons/:code', async (req: AuthenticatedRequest, res, next) => {
    try {
      const code = decodeURIComponent(String(req.params.code || '')).trim().toUpperCase();
      const { error } = await supabase.from('coupons').delete().eq('code', code);
      if (error) throw error;
      await logAction(req, 'coupon.delete', 'coupon', code);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/coupons/:code/redemptions', async (req, res, next) => {
    try {
      const code = decodeURIComponent(String(req.params.code || '')).trim().toUpperCase();
      const { data, error } = await supabase
        .from('coupon_redemptions')
        .select('*')
        .eq('coupon_code', code)
        .order('redeemed_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      res.json({ redemptions: data || [] });
    } catch (err) {
      next(err);
    }
  });

  const sendCouponEmailHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const code = decodeURIComponent(String(req.params.code || '')).trim().toUpperCase();
      const b = req.body || {};
      const subject = String(b.subject || `کد تخفیف اختصاصی ${code} از فروشگاه موبایل امیر`).trim();
      const message = String(b.message || '').trim();
      const { replyTo, invalid: invalidReplyTo } = extractReplyToInput(b);
      if (!subject || !message) {
        res.status(400).json({ error: 'عنوان و متن پیام ایمیل الزامی است.' });
        return;
      }
      if (invalidReplyTo) {
        res.status(400).json({ error: 'نشانی ایمیل پاسخ (Reply-To) معتبر نیست.' });
        return;
      }

      const { data: couponRow } = await supabase
        .from('coupons')
        .select('*')
        .eq('code', code)
        .maybeSingle();

      const rawMode = String(b.recipientMode || 'selected').trim();
      const mode =
        rawMode === 'selected_users'
          ? 'selected'
          : rawMode === 'custom_contacts'
          ? 'custom'
          : rawMode;

      const allowedModes = new Set(['targeted', 'selected', 'custom', 'all_customers', 'newsletter']);
      if (!allowedModes.has(mode)) {
        res.status(400).json({ error: 'حالت انتخاب گیرندگان ایمیل معتبر نیست.' });
        return;
      }

      const emailSet = new Set<string>();
      const addValidEmail = (candidate: unknown) => {
        const clean = String(candidate || '').trim().toLowerCase();
        if (clean && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
          emailSet.add(clean);
        }
      };

      if (mode === 'targeted') {
        const ids = Array.isArray(couponRow?.allowed_user_ids)
          ? couponRow.allowed_user_ids.map(String).filter(Boolean)
          : [];
        if (ids.length === 0) {
          res.status(400).json({ error: 'برای این کد تخفیف کاربر اختصاصی تعریف نشده است.' });
          return;
        }
        const { data: users } = await supabase
          .from('app_users')
          .select('email')
          .in('id', ids);
        for (const u of users || []) addValidEmail(u.email);
      } else if (mode === 'selected') {
        const ids = Array.isArray(b.recipientUserIds)
          ? b.recipientUserIds.map(String).filter(Boolean)
          : [];
        const customEmails = Array.isArray(b.recipientEmails) ? b.recipientEmails : [];
        if (ids.length === 0 && customEmails.length === 0) {
          res.status(400).json({ error: 'حداقل یک کاربر یا نشانی ایمیل برای ارسال انتخاب کنید.' });
          return;
        }
        if (ids.length > 0) {
          const { data: users } = await supabase
            .from('app_users')
            .select('email')
            .in('id', ids);
          for (const u of users || []) addValidEmail(u.email);
        }
      } else if (mode === 'custom') {
        const customEmails = Array.isArray(b.recipientEmails) ? b.recipientEmails : [];
        if (customEmails.length === 0) {
          res.status(400).json({ error: 'حداقل یک نشانی ایمیل برای ارسال وارد کنید.' });
          return;
        }
      } else if (mode === 'all_customers') {
        const { data: users } = await supabase
          .from('app_users')
          .select('email, is_blocked')
          .limit(500);
        for (const u of users || []) {
          if (u.is_blocked !== true) addValidEmail(u.email);
        }
      } else if (mode === 'newsletter') {
        const { data: subs } = await supabase
          .from('newsletter_subscribers')
          .select('contact')
          .limit(500);
        for (const s of subs || []) addValidEmail(s.contact);
      }

      if (mode !== 'all_customers' && mode !== 'newsletter' && Array.isArray(b.recipientEmails)) {
        for (const e of b.recipientEmails) addValidEmail(e);
      }

      const recipients = Array.from(emailSet);
      if (recipients.length === 0) {
        res.status(400).json({ error: 'هیچ نشانی ایمیل معتبری برای ارسال یافت نشد.' });
        return;
      }

      let sentCount = 0;
      let failedCount = 0;
      let provider = 'sandbox-preview';
      let lastError: string | undefined;

      for (let i = 0; i < recipients.length; i += 1) {
        if (i > 0 && recipients.length > 1) {
          await new Promise((r) => setTimeout(r, 550));
        }
        const to = recipients[i];
        const result = await sendTransactionalEmail({
          to,
          subject,
          text: `${message}\n\nکد تخفیف شما: ${code}`,
          replyTo,
          idempotencyKey: `coupon-${code}-${Date.now()}-${i}`,
          category: 'coupon_campaign',
        });
        provider = result.provider;
        if (result.delivered || result.provider === 'sandbox-preview') {
          sentCount += 1;
        } else {
          failedCount += 1;
          if (result.errorMessage) lastError = result.errorMessage;
        }
      }

      await logAction(req, 'coupon.send_email', 'coupon', code, {
        mode,
        sentCount,
        failedCount,
        provider,
        ...(lastError ? { lastError } : {}),
      });

      if (sentCount === 0 && failedCount > 0) {
        res.status(502).json({
          error: lastError
            ? `خطا در ارسال ایمیل از طریق سرویس ایمیل: ${lastError}`
            : 'ارسال ایمیل از طریق سرویس Resend ناموفق بود. تنظیمات فرستنده و RESEND_API_KEY را در سرور بررسی کنید.',
          sentCount,
          failedCount,
          provider,
        });
        return;
      }

      res.json({
        sentCount,
        failedCount,
        provider,
        recipients,
        message:
          provider === 'sandbox-preview'
            ? `پیش‌نویس ارسال برای ${sentCount} مخاطب ثبت شد (برای ارسال واقعی RESEND_API_KEY را در سرور تنظیم کنید).`
            : `کد تخفیف با موفقیت برای ${sentCount} مخاطب ایمیل شد${
                failedCount > 0 ? ` (${failedCount} مورد ناموفق)` : ''
              }.`,
      });
    } catch (err) {
      next(err);
    }
  };
  router.post('/coupons/:code/send-email', sendCouponEmailHandler);
  router.post('/coupons/:code/email', sendCouponEmailHandler);

  // =========================================================================
  // 2. IMEI / DEVICE REGISTRY (public.product_devices)
  // =========================================================================
  router.get('/imei', async (req, res, next) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const status = String(req.query.status || '').trim();
      const productId = String(req.query.productId || '').trim();
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));

      let query = supabase
        .from('product_devices')
        .select('*, products(name_fa)')
        .order('created_at', { ascending: false });
      if (status) query = query.eq('status', status);
      if (productId) query = query.eq('product_id', productId);

      const { data, error } = await query;
      if (error) throw error;

      let items = (data || []).map((row) => ({
        ...row,
        product_name_fa: row.products?.name_fa ?? null,
      }));
      if (search) {
        items = items.filter((d) =>
          `${d.imei1} ${d.imei2 || ''} ${d.serial_number || ''} ${d.order_code || ''} ${d.product_id} ${d.product_name_fa || ''}`
            .toLowerCase()
            .includes(search)
        );
      }
      const total = items.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      res.json({
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total,
        page,
        pageSize,
        totalPages,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/imei/batch', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const productId = String(b.productId || '').trim();
      const entries = Array.isArray(b.imeis) ? b.imeis : [];
      if (!productId || entries.length === 0) {
        res.status(400).json({ error: 'شناسه محصول و فهرست IMEI الزامی است.' });
        return;
      }
      const rows = entries.map((item) => ({
        product_id: productId,
        variant_id: b.variantId || null,
        warehouse_id: b.warehouseId || null,
        sku: b.sku || null,
        imei1: String(item.imei1 || '').trim(),
        imei2: item.imei2 ? String(item.imei2).trim() : null,
        serial_number: item.serialNumber ? String(item.serialNumber).trim() : null,
        status: 'in_stock',
        note: item.note ? String(item.note).trim() : null,
      }));
      const { data, error } = await supabase.from('product_devices').insert(rows).select('*');
      if (error) throw error;
      await logAction(req, 'imei.batch_register', 'product', productId, { count: (data || []).length });
      res.status(201).json({ createdCount: (data || []).length, devices: data || [] });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/imei/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id || '');
      const b = req.body || {};
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (b.status !== undefined) patch.status = b.status;
      if (b.orderCode !== undefined) patch.order_code = b.orderCode || null;
      if (b.note !== undefined) patch.note = b.note || null;

      const { data, error } = await supabase
        .from('product_devices')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;
      await logAction(req, 'imei.update', 'product_device', id, patch);
      res.json({ device: data });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 3. PAYMENTS LEDGER & REFUNDS (public.payment_transactions + payment_refunds)
  // =========================================================================
  router.get('/payments', async (req, res, next) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const status = String(req.query.status || '').trim();
      const recon = String(req.query.reconciliationStatus || '').trim();
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 15));

      let query = supabase
        .from('payment_transactions')
        .select('*')
        .order('created_at', { ascending: false });
      if (status) query = query.eq('status', status);
      if (recon) query = query.eq('reconciliation_status', recon);

      const { data, error } = await query;
      if (error) throw error;
      let items = data || [];
      if (search) {
        items = items.filter((t) =>
          `${t.order_code} ${t.shaparak_ref || ''} ${t.authority || ''}`.toLowerCase().includes(search)
        );
      }
      const total = items.length;
      res.json({
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments/:id/refund', async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id || '');
      const b = req.body || {};
      const amountToman = Math.max(1, Number(b.amountToman || 0));
      const reason = String(b.reason || '').trim();
      if (!reason) {
        res.status(400).json({ error: 'علت استرداد وجه الزامی است.' });
        return;
      }
      const { data: tx, error: txErr } = await supabase
        .from('payment_transactions')
        .select('*')
        .eq('id', id)
        .single();
      if (txErr || !tx) {
        res.status(404).json({ error: 'تراکنش پرداخت یافت نشد.' });
        return;
      }

      const nextStatus = amountToman >= Number(tx.amount_toman) ? 'refunded' : 'partially_refunded';
      await supabase.from('payment_refunds').insert({
        transaction_id: tx.id,
        order_id: tx.order_id,
        order_code: tx.order_code,
        amount_toman: amountToman,
        reason,
        refund_ref: b.refundRef || null,
        status: 'completed',
        created_by: req.authUser?.id || null,
      });

      const { data: updated, error: updErr } = await supabase
        .from('payment_transactions')
        .update({ status: nextStatus })
        .eq('id', id)
        .select('*')
        .single();
      if (updErr) throw updErr;

      if (tx.order_code) {
        await supabase
          .from('orders')
          .update({ payment_status: nextStatus === 'refunded' ? 'refunded' : 'paid' })
          .eq('order_code', tx.order_code);
      }

      await logAction(req, 'payment.refund', 'payment', id, { amountToman, reason });
      res.json({ payment: updated });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/payments/:id/reconcile', async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id || '');
      const reconciliationStatus = String(req.body?.reconciliationStatus || '');
      if (!['unmatched', 'matched', 'discrepancy'].includes(reconciliationStatus)) {
        res.status(400).json({ error: 'وضعیت مغایرت‌گیری معتبر نیست.' });
        return;
      }
      const { data, error } = await supabase
        .from('payment_transactions')
        .update({ reconciliation_status: reconciliationStatus })
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;
      await logAction(req, 'payment.reconcile', 'payment', id, { reconciliationStatus });
      res.json({ payment: data });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 4. RETURNS / RMA WORKFLOW (public.order_returns)
  // =========================================================================
  router.get('/returns', async (req, res, next) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const status = String(req.query.status || '').trim();
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 15));

      let query = supabase.from('order_returns').select('*').order('created_at', { ascending: false });
      if (status) query = query.eq('status', status);
      const { data, error } = await query;
      if (error) throw error;

      let items = data || [];
      if (search) {
        items = items.filter((r) =>
          `${r.return_code} ${r.order_code} ${r.customer_name || ''} ${r.customer_phone || ''}`
            .toLowerCase()
            .includes(search)
        );
      }
      const total = items.length;
      res.json({
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/returns/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id || '');
      const b = req.body || {};
      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
        handled_by: req.authUser?.id || null,
      };
      if (b.status !== undefined) patch.status = b.status;
      if (b.adminNote !== undefined) patch.admin_note = b.adminNote;
      if (b.refundAmount !== undefined) patch.refund_amount = Math.max(0, Number(b.refundAmount));
      if (b.restoreStock !== undefined) patch.restore_stock = Boolean(b.restoreStock);

      const { data, error } = await supabase
        .from('order_returns')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;

      await logAction(req, 'return.update', 'order_return', id, patch);
      res.json({ returnRecord: data });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 5. SUPPORT TICKETS, REVIEWS, PRODUCT Q&A, NEWSLETTER
  // =========================================================================
  const dispatchTicketEmailsIfEnabled = async (opts: {
    previousTicket: Record<string, any>;
    updatedTicket: Record<string, any>;
    statusChanged: boolean;
    replyChanged: boolean;
    forceReplyDispatch?: boolean;
    replyToOverride?: string;
  }): Promise<{ statusChangedDispatched: boolean; replyDispatched: boolean }> => {
    const emailTo = String(opts.updatedTicket.email || '').trim();
    if (!emailTo || !isValidSimpleEmail(emailTo)) {
      return { statusChangedDispatched: false, replyDispatched: false };
    }

    const emailCtx = await loadEmailSettingsContext();
    if (!emailCtx.resendKey) {
      return { statusChangedDispatched: false, replyDispatched: false };
    }

    const emailSettings = emailCtx.emailSettings;
    if (emailSettings.enabled === false) {
      return { statusChangedDispatched: false, replyDispatched: false };
    }

    const replyTo =
      opts.replyToOverride && isValidSimpleEmail(opts.replyToOverride)
        ? opts.replyToOverride.trim()
        : emailCtx.replyToEmail;
    const signature = emailCtx.footerSignature;
    const storeName = emailCtx.storeName;
    const ticketCode = String(opts.updatedTicket.ticket_code || opts.updatedTicket.id);

    const statusLabels: Record<string, string> = {
      open: 'باز / در انتظار بررسی',
      in_progress: 'در حال بررسی کارشناس',
      resolved: 'پاسخ‌داده‌شده / بسته‌شده',
    };

    const sendResendEmail = async (subject: string, html: string): Promise<boolean> => {
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${emailCtx.resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: emailCtx.fromHeader,
            to: [emailTo],
            ...(replyTo ? { reply_to: replyTo } : {}),
            subject,
            html,
          }),
        });
        return resp.ok;
      } catch {
        return false;
      }
    };

    let statusChangedDispatched = false;
    let replyDispatched = false;

    const shouldSendReply =
      (opts.replyChanged || opts.forceReplyDispatch) &&
      Boolean(String(opts.updatedTicket.admin_reply || '').trim()) &&
      emailSettings.sendOnTicketReply !== false;

    const shouldSendStatus =
      opts.statusChanged && emailSettings.sendOnTicketStatusChanged !== false;

    if (shouldSendReply) {
      const statusText = statusLabels[String(opts.updatedTicket.status || 'open')] || 'به‌روزرسانی‌شده';
      const replyHtml = `<div dir="rtl" style="font-family:tahoma,sans-serif;line-height:1.8">
        <p>${String(opts.updatedTicket.full_name || 'کاربر')} گرامی،</p>
        <p>پاسخ کارشناس برای تیکت <strong>#${ticketCode}</strong> ثبت شد (وضعیت فعلی: <strong>${statusText}</strong>):</p>
        <blockquote style="background:#f6f6f7;padding:12px;border-radius:8px">${String(opts.updatedTicket.admin_reply)}</blockquote>
        <p style="color:#52565e;font-size:12px">${signature}</p>
      </div>`;
      replyDispatched = await sendResendEmail(
        `پاسخ کارشناس به تیکت #${ticketCode} — ${storeName}`,
        replyHtml
      );
    }

    if (shouldSendStatus && (!shouldSendReply || !replyDispatched)) {
      const statusText = statusLabels[String(opts.updatedTicket.status || 'open')] || 'به‌روزرسانی‌شده';
      const statusHtml = `<div dir="rtl" style="font-family:tahoma,sans-serif;line-height:1.8">
        <p>${String(opts.updatedTicket.full_name || 'کاربر')} گرامی،</p>
        <p>وضعیت تیکت پشتیبانی <strong>#${ticketCode}</strong> به «<strong>${statusText}</strong>» تغییر یافت.</p>
        <p style="color:#52565e;font-size:12px">${signature}</p>
      </div>`;
      statusChangedDispatched = await sendResendEmail(
        `تغییر وضعیت تیکت #${ticketCode} — ${storeName}`,
        statusHtml
      );
    } else if (shouldSendStatus && replyDispatched) {
      statusChangedDispatched = true;
    }

    return { statusChangedDispatched, replyDispatched };
  };

  const listTicketsHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const status = String(req.query.status || '').trim();
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 12));

      let query = supabase.from('support_tickets').select('*').order('created_at', { ascending: false });
      if (status) query = query.eq('status', status);
      const { data, error } = await query;
      if (error) throw error;

      let items = data || [];
      if (search) {
        items = items.filter((t) =>
          `${t.ticket_code} ${t.full_name} ${t.phone} ${t.email || ''} ${t.order_code || ''} ${t.message}`
            .toLowerCase()
            .includes(search)
        );
      }
      const total = items.length;
      res.json({
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err) {
      next(err);
    }
  };
  router.get('/tickets', listTicketsHandler);
  router.get('/support-tickets', listTicketsHandler);

  const getTicketHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '').trim();
      const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        res.status(404).json({ error: 'تیکت مورد نظر یافت نشد.' });
        return;
      }
      res.json({ ticket: data });
    } catch (err) {
      next(err);
    }
  };
  router.get('/tickets/:id', getTicketHandler);
  router.get('/support-tickets/:id', getTicketHandler);

  const updateTicketHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '').trim();
      const b = req.body || {};
      const { replyTo, invalid: invalidReplyTo } = extractReplyToInput(b);
      if (invalidReplyTo) {
        res.status(400).json({ error: 'نشانی ایمیل پاسخ (Reply-To) معتبر نیست.' });
        return;
      }

      const { data: existing, error: fetchErr } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) {
        res.status(404).json({ error: 'تیکت مورد نظر یافت نشد.' });
        return;
      }

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (b.status !== undefined) patch.status = b.status;
      if (b.priority !== undefined) patch.priority = b.priority;
      if (b.assignedTo !== undefined) patch.assigned_to = b.assignedTo;
      if (b.internalNote !== undefined) patch.internal_note = b.internalNote;
      if (b.slaDueAt !== undefined) patch.sla_due_at = b.slaDueAt;
      if (b.adminReply !== undefined) patch.admin_reply = b.adminReply;

      const { data, error } = await supabase
        .from('support_tickets')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;

      const statusChanged = b.status !== undefined && String(b.status) !== String(existing.status || '');
      const replyChanged =
        b.adminReply !== undefined &&
        Boolean(String(b.adminReply || '').trim()) &&
        String(b.adminReply || '').trim() !== String(existing.admin_reply || '').trim();

      const notifications = await dispatchTicketEmailsIfEnabled({
        previousTicket: existing,
        updatedTicket: data,
        statusChanged,
        replyChanged,
        replyToOverride: replyTo,
      });

      await logAction(req, 'ticket.update', 'support_ticket', id, { ...patch, notifications });
      res.json({ ticket: data, notifications });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/tickets/:id', updateTicketHandler);
  router.put('/tickets/:id', updateTicketHandler);
  router.patch('/support-tickets/:id', updateTicketHandler);
  router.put('/support-tickets/:id', updateTicketHandler);

  const replyTicketHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '').trim();
      const adminReply = String(req.body?.adminReply || '').trim();
      const nextStatus = req.body?.status ? String(req.body.status).trim() : undefined;
      const { replyTo, invalid: invalidReplyTo } = extractReplyToInput(req.body);
      if (!adminReply) {
        res.status(400).json({ error: 'متن پاسخ کارشناس نمی‌تواند خالی باشد.' });
        return;
      }
      if (invalidReplyTo) {
        res.status(400).json({ error: 'نشانی ایمیل پاسخ (Reply-To) معتبر نیست.' });
        return;
      }

      const { data: existing, error: fetchErr } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) {
        res.status(404).json({ error: 'تیکت مورد نظر یافت نشد.' });
        return;
      }

      const patch: Record<string, unknown> = {
        admin_reply: adminReply,
        updated_at: new Date().toISOString(),
      };
      if (nextStatus && ['open', 'in_progress', 'resolved'].includes(nextStatus)) {
        patch.status = nextStatus;
      }

      const { data, error } = await supabase
        .from('support_tickets')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;

      const statusChanged =
        Boolean(patch.status) && String(patch.status) !== String(existing.status || '');
      const notifications = await dispatchTicketEmailsIfEnabled({
        previousTicket: existing,
        updatedTicket: data,
        statusChanged,
        replyChanged: true,
        forceReplyDispatch: true,
        replyToOverride: replyTo,
      });

      await logAction(req, 'ticket.reply', 'support_ticket', id, {
        status: data.status,
        notifications,
      });
      res.json({ ticket: data, notifications });
    } catch (err) {
      next(err);
    }
  };
  router.post('/tickets/:id/reply', replyTicketHandler);
  router.post('/support-tickets/:id/reply', replyTicketHandler);

  router.get('/reviews', async (req, res, next) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const approved = String(req.query.approved || '');
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 12));

      let query = supabase
        .from('product_reviews')
        .select('*, products(name_fa)')
        .order('created_at', { ascending: false });
      if (approved === 'approved') query = query.eq('is_approved', true);
      if (approved === 'pending') query = query.eq('is_approved', false);

      const { data, error } = await query;
      if (error) throw error;
      let items = (data || []).map((r) => ({ ...r, product_name_fa: r.products?.name_fa ?? null }));
      if (search) {
        items = items.filter((r) =>
          `${r.author} ${r.comment} ${r.product_id} ${r.product_name_fa || ''}`.toLowerCase().includes(search)
        );
      }
      const total = items.length;
      res.json({
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/reviews/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id || '');
      const patch: Record<string, unknown> = {};
      if (req.body?.isApproved !== undefined) patch.is_approved = Boolean(req.body.isApproved);
      if (req.body?.verified !== undefined) patch.verified = Boolean(req.body.verified);
      const { data, error } = await supabase.from('product_reviews').update(patch).eq('id', id).select('*').single();
      if (error) throw error;
      await logAction(req, 'review.update', 'product_review', id, patch);
      res.json({ review: data });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/reviews/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id || '');
      const { error } = await supabase.from('product_reviews').delete().eq('id', id);
      if (error) throw error;
      await logAction(req, 'review.delete', 'product_review', id);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  const listQuestionsHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const published = String(req.query.published || '');
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 15));

      const { data, error } = await supabase.from('product_questions').select('*');
      if (error) {
        if (
          error.code === '42P01' ||
          error.code === 'PGRST205' ||
          error.code === '42703' ||
          error.code === 'PGRST204'
        ) {
          res.json({ items: [], total: 0, page, pageSize, totalPages: 1 });
          return;
        }
        throw error;
      }

      const rows = [...(data || [])].sort((a, b) => {
        const ta = new Date(String(a?.created_at || 0)).getTime();
        const tb = new Date(String(b?.created_at || 0)).getTime();
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
      });

      const productIds = Array.from(
        new Set(rows.map((q) => String(q.product_id || '').trim()).filter(Boolean))
      );
      const productNameMap = new Map<string, string>();
      if (productIds.length > 0) {
        try {
          const { data: prodRows } = await supabase
            .from('products')
            .select('id, name_fa')
            .in('id', productIds);
          for (const p of prodRows || []) {
            if (p?.id && p?.name_fa) {
              productNameMap.set(String(p.id), String(p.name_fa));
            }
          }
        } catch {
          // Product title enrichment is best-effort
        }
      }

      let items = rows.map((q) => ({
        ...q,
        question: q.question ?? q.question_text ?? q.body ?? '',
        answer: q.answer ?? q.answer_text ?? null,
        product_name_fa:
          q.product_name_fa ?? productNameMap.get(String(q.product_id || '')) ?? null,
      }));
      if (published === 'published') items = items.filter((q) => Boolean(q.is_published));
      if (published === 'unanswered') items = items.filter((q) => !q.answer);
      if (search) {
        items = items.filter((q) =>
          `${q.author_name || ''} ${q.question || ''} ${q.answer || ''} ${q.product_name_fa || ''}`
            .toLowerCase()
            .includes(search)
        );
      }
      const total = items.length;
      res.json({
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err) {
      next(err);
    }
  };
  router.get('/questions', listQuestionsHandler);
  router.get('/product-questions', listQuestionsHandler);

  const answerQuestionHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '');
      const b = req.body || {};
      const patch = {
        answer: String(b.answer || '').trim(),
        is_published: Boolean(b.isPublished),
        answered_by: req.authUser?.email || 'admin',
        answered_at: new Date().toISOString(),
      };
      const { data, error } = await supabase
        .from('product_questions')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;
      await logAction(req, 'question.answer', 'product_question', id, patch);
      res.json({ question: data });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/questions/:id', answerQuestionHandler);
  router.put('/questions/:id', answerQuestionHandler);
  router.patch('/product-questions/:id', answerQuestionHandler);
  router.put('/product-questions/:id', answerQuestionHandler);
  router.post('/questions/:id/answer', answerQuestionHandler);

  const deleteQuestionHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '');
      const { error } = await supabase.from('product_questions').delete().eq('id', id);
      if (error) throw error;
      await logAction(req, 'question.delete', 'product_question', id);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  };
  router.delete('/questions/:id', deleteQuestionHandler);
  router.delete('/product-questions/:id', deleteQuestionHandler);

  router.get('/newsletter', async (req, res, next) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 15));
      const { data, error } = await supabase
        .from('newsletter_subscribers')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      let items = data || [];
      if (search) items = items.filter((s) => String(s.contact || '').toLowerCase().includes(search));
      const total = items.length;
      res.json({
        items: items.slice((page - 1) * pageSize, page * pageSize),
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/newsletter/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id || '');
      const { error } = await supabase.from('newsletter_subscribers').delete().eq('id', id);
      if (error) throw error;
      await logAction(req, 'newsletter.delete', 'newsletter', id);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 6. CONTENT CMS: POSTS, BANNERS & FAQS (cms_posts / cms_banners / cms_faqs)
  // =========================================================================
  router.get('/content/posts', async (_req, res, next) => {
    try {
      const { data, error } = await supabase
        .from('cms_posts')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      res.json({ posts: data || [] });
    } catch (err) {
      next(err);
    }
  });

  router.post('/content/posts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const status = b.status === 'published' ? 'published' : 'draft';
      const payload = {
        slug: String(b.slug || '').trim().toLowerCase(),
        title_fa: String(b.titleFa || '').trim(),
        excerpt_fa: b.excerptFa || null,
        content_fa: String(b.contentFa || ''),
        cover_image: b.coverImage || null,
        category_fa: String(b.categoryFa || 'بررسی تخصصی'),
        status,
        seo_title: b.seoTitle || null,
        seo_description: b.seoDescription || null,
        published_at: status === 'published' ? new Date().toISOString() : null,
      };
      const { data, error } = await supabase.from('cms_posts').insert(payload).select('*').single();
      if (error) throw error;
      await logAction(req, 'cms.post_create', 'cms_post', String(data.id), { slug: payload.slug });
      res.status(201).json({ post: data });
    } catch (err) {
      next(err);
    }
  });

  const updatePostHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '');
      const b = req.body || {};
      const status = b.status === 'published' ? 'published' : 'draft';
      const patch = {
        slug: String(b.slug || '').trim().toLowerCase(),
        title_fa: String(b.titleFa || '').trim(),
        excerpt_fa: b.excerptFa || null,
        content_fa: String(b.contentFa || ''),
        cover_image: b.coverImage || null,
        category_fa: String(b.categoryFa || 'بررسی تخصصی'),
        status,
        seo_title: b.seoTitle || null,
        seo_description: b.seoDescription || null,
        published_at: status === 'published' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase.from('cms_posts').update(patch).eq('id', id).select('*').single();
      if (error) throw error;
      await logAction(req, 'cms.post_update', 'cms_post', id, { slug: patch.slug });
      res.json({ post: data });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/content/posts/:id', updatePostHandler);
  router.put('/content/posts/:id', updatePostHandler);

  router.delete('/content/posts/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id || '');
      const { error } = await supabase.from('cms_posts').delete().eq('id', id);
      if (error) throw error;
      await logAction(req, 'cms.post_delete', 'cms_post', id);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/content/banners', async (_req, res, next) => {
    try {
      const { data, error } = await supabase
        .from('cms_banners')
        .select('*')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      res.json({ banners: data || [] });
    } catch (err) {
      next(err);
    }
  });

  router.post('/content/banners', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const payload = {
        title_fa: String(b.titleFa || '').trim(),
        subtitle_fa: b.subtitleFa || null,
        image_url: String(b.imageUrl || '').trim(),
        link_url: b.linkUrl || null,
        placement: String(b.placement || 'home_hero'),
        sort_order: Number(b.sortOrder || 1),
        is_active: b.isActive !== false,
      };
      const { data, error } = await supabase.from('cms_banners').insert(payload).select('*').single();
      if (error) throw error;
      res.status(201).json({ banner: data });
    } catch (err) {
      next(err);
    }
  });

  const updateBannerHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '');
      const b = req.body || {};
      const patch = {
        title_fa: String(b.titleFa || '').trim(),
        subtitle_fa: b.subtitleFa || null,
        image_url: String(b.imageUrl || '').trim(),
        link_url: b.linkUrl || null,
        placement: String(b.placement || 'home_hero'),
        sort_order: Number(b.sortOrder || 1),
        is_active: b.isActive !== false,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase.from('cms_banners').update(patch).eq('id', id).select('*').single();
      if (error) throw error;
      res.json({ banner: data });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/content/banners/:id', updateBannerHandler);
  router.put('/content/banners/:id', updateBannerHandler);

  router.delete('/content/banners/:id', async (req, res, next) => {
    try {
      const { error } = await supabase.from('cms_banners').delete().eq('id', String(req.params.id || ''));
      if (error) throw error;
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/content/faqs', async (_req, res, next) => {
    try {
      const { data, error } = await supabase
        .from('cms_faqs')
        .select('*')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      res.json({ faqs: data || [] });
    } catch (err) {
      next(err);
    }
  });

  router.post('/content/faqs', async (req, res, next) => {
    try {
      const b = req.body || {};
      const payload = {
        category_fa: String(b.categoryFa || 'عمومی'),
        question_fa: String(b.questionFa || '').trim(),
        answer_fa: String(b.answerFa || '').trim(),
        sort_order: Number(b.sortOrder || 1),
        is_active: b.isActive !== false,
      };
      const { data, error } = await supabase.from('cms_faqs').insert(payload).select('*').single();
      if (error) throw error;
      res.status(201).json({ faq: data });
    } catch (err) {
      next(err);
    }
  });

  const updateFaqHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '');
      const b = req.body || {};
      const patch = {
        category_fa: String(b.categoryFa || 'عمومی'),
        question_fa: String(b.questionFa || '').trim(),
        answer_fa: String(b.answerFa || '').trim(),
        sort_order: Number(b.sortOrder || 1),
        is_active: b.isActive !== false,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase.from('cms_faqs').update(patch).eq('id', id).select('*').single();
      if (error) throw error;
      res.json({ faq: data });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/content/faqs/:id', updateFaqHandler);
  router.put('/content/faqs/:id', updateFaqHandler);

  router.delete('/content/faqs/:id', async (req, res, next) => {
    try {
      const { error } = await supabase.from('cms_faqs').delete().eq('id', String(req.params.id || ''));
      if (error) throw error;
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 7. SHIPPING METHODS, SUPPLIERS, PURCHASE ORDERS, NOTIFICATIONS & BULK
  // =========================================================================
  router.get('/shipping-methods', async (_req, res, next) => {
    try {
      const { data, error } = await supabase
        .from('shipping_methods')
        .select('*')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      res.json({ shippingMethods: data || [] });
    } catch (err) {
      next(err);
    }
  });

  router.post('/shipping-methods', async (req, res, next) => {
    try {
      const b = req.body || {};
      const payload = {
        code: String(b.code || '').trim(),
        name_fa: String(b.nameFa || '').trim(),
        carrier: String(b.carrier || 'post_pishtaz'),
        description_fa: String(b.descriptionFa || ''),
        base_cost_toman: Math.max(0, Number(b.baseCostToman || 0)),
        free_above_toman: b.freeAboveToman != null ? Number(b.freeAboveToman) : null,
        estimated_days: String(b.estimatedDays || '۱ تا ۳ روز کاری'),
        supported_cities: Array.isArray(b.supportedCities) ? b.supportedCities : [],
        is_express: Boolean(b.isExpress),
        is_active: b.isActive !== false,
        sort_order: Number(b.sortOrder || 10),
      };
      const { data, error } = await supabase.from('shipping_methods').insert(payload).select('*').single();
      if (error) throw error;
      res.status(201).json({ shippingMethod: data });
    } catch (err) {
      next(err);
    }
  });

  const updateShippingHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '');
      const b = req.body || {};
      const patch = {
        code: String(b.code || '').trim(),
        name_fa: String(b.nameFa || '').trim(),
        carrier: String(b.carrier || 'post_pishtaz'),
        description_fa: String(b.descriptionFa || ''),
        base_cost_toman: Math.max(0, Number(b.baseCostToman || 0)),
        free_above_toman: b.freeAboveToman != null ? Number(b.freeAboveToman) : null,
        estimated_days: String(b.estimatedDays || '۱ تا ۳ روز کاری'),
        supported_cities: Array.isArray(b.supportedCities) ? b.supportedCities : [],
        is_express: Boolean(b.isExpress),
        is_active: b.isActive !== false,
        sort_order: Number(b.sortOrder || 10),
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase.from('shipping_methods').update(patch).eq('id', id).select('*').single();
      if (error) throw error;
      res.json({ shippingMethod: data });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/shipping-methods/:id', updateShippingHandler);
  router.put('/shipping-methods/:id', updateShippingHandler);

  router.delete('/shipping-methods/:id', async (req, res, next) => {
    try {
      const { error } = await supabase.from('shipping_methods').delete().eq('id', String(req.params.id || ''));
      if (error) throw error;
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/products/bulk', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const ids: string[] = Array.isArray(b.productIds) ? b.productIds.map(String) : [];
      if (ids.length === 0) {
        res.status(400).json({ error: 'حداقل یک محصول انتخاب کنید.' });
        return;
      }
      let updatedCount = 0;
      const nowIso = new Date().toISOString();

      if (b.action === 'publish' || b.action === 'unpublish') {
        const { error } = await supabase
          .from('products')
          .update({ is_published: b.action === 'publish', updated_at: nowIso })
          .in('id', ids);
        if (error) throw error;
        updatedCount = ids.length;
      } else if (b.action === 'set_category' && (b.categoryId || b.category || b.value)) {
        const nextCategory = String(b.categoryId || b.category || b.value);
        const { error } = await supabase
          .from('products')
          .update({ category: nextCategory, category_id: nextCategory, updated_at: nowIso })
          .in('id', ids);
        if (error) throw error;
        updatedCount = ids.length;
      } else if (b.action === 'adjust_price_percent' || b.action === 'adjust_price_fixed') {
        const { data: rows, error } = await supabase
          .from('products')
          .select('id, price, original_price')
          .in('id', ids);
        if (error) throw error;
        const rawDelta = b.value ?? b.percentDelta ?? b.amountDeltaToman ?? 0;
        const delta = Number(rawDelta);
        if (!Number.isFinite(delta) || delta === 0) {
          res.status(400).json({ error: 'مقدار تغییر قیمت باید عددی غیرصفر باشد.' });
          return;
        }
        for (const r of rows || []) {
          const cur = Number(r.price || 0);
          const nextPrice =
            b.action === 'adjust_price_percent'
              ? Math.max(0, Math.round(cur * (1 + delta / 100)))
              : Math.max(0, Math.round(cur + delta));
          const originalPrice = Number(r.original_price || 0);
          const discountPercent =
            originalPrice > nextPrice && nextPrice > 0
              ? Math.min(99, Math.round(((originalPrice - nextPrice) / originalPrice) * 100))
              : 0;
          const { error: updErr } = await supabase
            .from('products')
            .update({
              price: nextPrice,
              discount_percent: discountPercent,
              price_updated_at: nowIso,
              updated_at: nowIso,
            })
            .eq('id', r.id);
          if (updErr) throw updErr;
          updatedCount += 1;
        }
      }
      await logAction(req, 'products.bulk', 'product', ids.join(','), b);
      res.json({ updatedCount });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 8. MANUAL ORDER CREATION, ORDER CANCELLATION & BRANDS CRUD
  // =========================================================================
  router.post('/orders', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const orderCode = String(b.orderCode || `AMIR-M-${Date.now().toString().slice(-6)}`).trim();
      const orderItems = Array.isArray(b.items) ? b.items : [];
      const couponCode = b.couponCode ? String(b.couponCode).trim().toUpperCase() : null;

      let resolvedCouponDiscount = Math.max(0, Number(b.couponDiscount || 0));
      let resolvedTotalAmount = Math.max(0, Number(b.totalAmount || 0));

      if (couponCode && b.couponDiscount === undefined) {
        const evalRes = await evaluateStorefrontCoupon(supabase, {
          code: couponCode,
          userId: b.userId ? String(b.userId) : null,
          items: orderItems,
        });
        if (!evalRes.valid) {
          res.status(evalRes.status || 400).json({ error: evalRes.error });
          return;
        }
        resolvedCouponDiscount = evalRes.discountAmount;
        if (b.totalAmount === undefined) {
          const itemsSellingTotal = orderItems.reduce(
            (sum: number, it: any) =>
              sum + Math.max(0, Number(it?.unitPrice ?? it?.price ?? 0)) * Math.max(1, Number(it?.qty ?? 1)),
            0
          );
          resolvedTotalAmount = Math.max(
            0,
            itemsSellingTotal - resolvedCouponDiscount + Math.max(0, Number(b.shippingCost || 0))
          );
        }
      }

      const payload = {
        order_code: orderCode,
        user_id: b.userId || null,
        customer_name: String(b.customerName || '').trim(),
        customer_phone: String(b.customerPhone || '').trim(),
        city: String(b.city || '').trim(),
        shipping_address: String(b.shippingAddress || '').trim(),
        postal_code: String(b.postalCode || '0000000000').trim(),
        delivery_slot: b.deliverySlot === 'standard' ? 'standard' : 'express',
        shipping_method: b.shippingMethod ? String(b.shippingMethod).trim() : b.deliverySlot === 'standard' ? 'pishtaz' : 'tehran_courier',
        payment_method: b.paymentMethod ? String(b.paymentMethod).trim() : null,
        coupon_code: couponCode,
        subtotal: Math.max(0, Number(b.subtotal || 0)),
        product_discount: Math.max(0, Number(b.productDiscount || 0)),
        coupon_discount: resolvedCouponDiscount,
        tax_amount: Math.max(0, Math.round(Number(b.taxAmount || 0))),
        shipping_cost: Math.max(0, Number(b.shippingCost || 0)),
        total_amount: resolvedTotalAmount,
        status: String(b.status || 'paid'),
        payment_status: String(b.paymentStatus || (b.status === 'pending_payment' ? 'unpaid' : 'paid')),
        shaparak_ref: String(b.shaparakRef || ''),
        delivery_pin: String(b.deliveryPin || ''),
        imei_sample: String(b.imeiSample || ''),
        admin_note: b.adminNote ? String(b.adminNote) : null,
        items: orderItems,
        created_at: b.createdAt || new Date().toISOString(),
      };
      if (payload.customer_name.length < 2 || !payload.customer_phone) {
        res.status(400).json({ error: 'نام و شماره تماس خریدار الزامی است.' });
        return;
      }
      const { data, error } = await supabase.from('orders').insert(payload).select('*').single();
      if (error) throw error;
      await logAction(req, 'order.create_manual', 'order', orderCode, { totalAmount: payload.total_amount });
      res.status(201).json({ order: data });
    } catch (err) {
      next(err);
    }
  });

  const cancelOrderHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const codeOrId = decodeURIComponent(String(req.params.orderCode || '')).trim();
      const b = req.body || {};
      const reason = String(b.reason || b.cancellationReason || '').trim() || 'لغو توسط مدیر';
      const restoreStock = b.restoreStock !== false;

      const patch: Record<string, unknown> = {
        status: 'cancelled',
        cancellation_reason: reason,
        cancelled_at: new Date().toISOString(),
        stock_restored: restoreStock,
        updated_at: new Date().toISOString(),
      };

      const { data: byCode } = await supabase
        .from('orders')
        .update(patch)
        .eq('order_code', codeOrId)
        .select('*')
        .maybeSingle();

      let updated = byCode;
      if (!updated) {
        const { data: byId, error: idErr } = await supabase
          .from('orders')
          .update(patch)
          .eq('id', codeOrId)
          .select('*')
          .maybeSingle();
        if (idErr) throw idErr;
        updated = byId;
      }

      if (!updated) {
        res.status(404).json({ error: 'سفارش مورد نظر یافت نشد.' });
        return;
      }

      await logAction(req, 'order.cancel', 'order', String(updated.order_code || codeOrId), {
        reason,
        restoreStock,
      });
      res.json({ order: updated });
    } catch (err) {
      next(err);
    }
  };
  router.post('/orders/:orderCode/cancel', cancelOrderHandler);
  router.patch('/orders/:orderCode/cancel', cancelOrderHandler);
  router.put('/orders/:orderCode/cancel', cancelOrderHandler);

  router.get('/brands', async (_req, res, next) => {
    try {
      const { data, error } = await supabase
        .from('brands')
        .select('*')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      res.json({ brands: data || [] });
    } catch (err) {
      next(err);
    }
  });

  router.post('/brands', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const slug = String(b.slug || b.name || '').trim().toLowerCase().replace(/\s+/g, '-');
      const payload = {
        name: String(b.name || '').trim(),
        label_fa: String(b.labelFa || b.name || '').trim(),
        slug,
        logo_url: String(b.logoUrl || ''),
        website_url: String(b.websiteUrl || ''),
        sort_order: Number(b.sortOrder || 0),
        is_featured: Boolean(b.isFeatured),
        is_active: b.isActive !== false,
      };
      const { data, error } = await supabase.from('brands').insert(payload).select('*').single();
      if (error) throw error;
      await logAction(req, 'brand.save', 'brand', String(data.id || slug), payload);
      res.status(201).json({ brand: data });
    } catch (err) {
      next(err);
    }
  });

  const updateBrandHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const id = String(req.params.id || '');
      const b = req.body || {};
      const patch = {
        name: String(b.name || '').trim(),
        label_fa: String(b.labelFa || b.name || '').trim(),
        slug: String(b.slug || '').trim().toLowerCase(),
        logo_url: String(b.logoUrl || ''),
        website_url: String(b.websiteUrl || ''),
        sort_order: Number(b.sortOrder || 0),
        is_featured: Boolean(b.isFeatured),
        is_active: b.isActive !== false,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase.from('brands').update(patch).eq('id', id).select('*').single();
      if (error) throw error;
      await logAction(req, 'brand.save', 'brand', id, patch);
      res.json({ brand: data });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/brands/:id', updateBrandHandler);
  router.put('/brands/:id', updateBrandHandler);

  router.delete('/brands/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id || '');
      const { error } = await supabase.from('brands').delete().eq('id', id);
      if (error) throw error;
      await logAction(req, 'brand.delete', 'brand', id);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 9. RBAC ROLES, CUSTOMER STATUS/ROLES/NOTES & CUSTOMER ORDERS HYDRATION
  // =========================================================================
  router.get('/roles', async (_req, res, next) => {
    try {
      const { data: roles, error } = await supabase
        .from('auth_roles')
        .select('*')
        .order('name', { ascending: true });
      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') {
          res.json({ roles: [] });
          return;
        }
        throw error;
      }

      const [{ data: rolePerms }, { data: userRoles }] = await Promise.all([
        supabase.from('auth_role_permissions').select('role_id, permission'),
        supabase.from('auth_user_roles').select('role_id'),
      ]);

      const permsMap = new Map<string, string[]>();
      for (const rp of rolePerms || []) {
        const rid = String(rp.role_id || '');
        const list = permsMap.get(rid) || [];
        if (rp.permission) list.push(String(rp.permission));
        permsMap.set(rid, list);
      }

      const countMap = new Map<string, number>();
      for (const ur of userRoles || []) {
        const rid = String(ur.role_id || '');
        countMap.set(rid, (countMap.get(rid) || 0) + 1);
      }

      res.json({
        roles: (roles || []).map((r) => ({
          ...r,
          permissions: permsMap.get(String(r.id)) || [],
          users_count: countMap.get(String(r.id)) || 0,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  const updateRolePermissionsHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const roleId = decodeURIComponent(String(req.params.id || '')).trim();
      const permissions = Array.isArray(req.body?.permissions)
        ? Array.from(new Set(req.body.permissions.map((p: unknown) => String(p).trim()).filter(Boolean)))
        : [];

      const { data: roleRow, error: roleErr } = await supabase
        .from('auth_roles')
        .select('*')
        .eq('id', roleId)
        .maybeSingle();
      if (roleErr) throw roleErr;
      if (!roleRow) {
        res.status(404).json({ error: 'نقش مورد نظر یافت نشد.' });
        return;
      }

      await supabase.from('auth_role_permissions').delete().eq('role_id', roleId);
      if (permissions.length > 0) {
        const { error: insErr } = await supabase
          .from('auth_role_permissions')
          .insert(permissions.map((permission) => ({ role_id: roleId, permission })));
        if (insErr) throw insErr;
      }

      await logAction(req, 'rbac.permissions_update', 'auth_role', roleId, { permissions });
      res.json({ role: { ...roleRow, permissions } });
    } catch (err) {
      next(err);
    }
  };
  router.put('/roles/:id/permissions', updateRolePermissionsHandler);
  router.patch('/roles/:id', updateRolePermissionsHandler);

  const loadCustomerAssignedRoles = async (userId: string) => {
    const { data: links, error: linksErr } = await supabase
      .from('auth_user_roles')
      .select('role_id')
      .eq('user_id', userId);
    if (linksErr) {
      throw linksErr;
    }
    const roleIds = (links || []).map((l) => String(l.role_id || '')).filter(Boolean);
    if (roleIds.length === 0) return [];
    const { data: roles, error: rolesErr } = await supabase
      .from('auth_roles')
      .select('*')
      .in('id', roleIds);
    if (rolesErr) {
      throw rolesErr;
    }
    return roles || [];
  };

  router.get('/customers', async (req, res, next) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const roleFilter = String(req.query.role || '').trim();
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 15));

      let usersQuery = supabase
        .from('app_users')
        .select('*')
        .order('created_at', { ascending: false });
      if (roleFilter === 'admin' || roleFilter === 'customer') {
        usersQuery = usersQuery.eq('role', roleFilter);
      }

      const [{ data: users, error: usersErr }, { data: links }, { data: roles }, { data: orders }] =
        await Promise.all([
          usersQuery,
          supabase.from('auth_user_roles').select('user_id, role_id'),
          supabase.from('auth_roles').select('*'),
          supabase
            .from('orders')
            .select('user_id, customer_phone, total_amount, status'),
        ]);
      if (usersErr) throw usersErr;

      const roleById = new Map<string, Record<string, unknown>>(
        (roles || []).map((r) => [String(r.id), r])
      );
      const userRolesMap = new Map<string, Record<string, unknown>[]>();
      for (const link of links || []) {
        const uid = String(link.user_id || '');
        const r = roleById.get(String(link.role_id || ''));
        if (uid && r) {
          const list = userRolesMap.get(uid) || [];
          list.push(r);
          userRolesMap.set(uid, list);
        }
      }

      let rows = (users || []).map((u) => {
        const uid = String(u.id);
        const tail = String(u.phone || '').replace(/\D/g, '').slice(-10);
        const userOrders = (orders || []).filter(
          (o) =>
            String(o.user_id || '') === uid ||
            (tail.length >= 10 && String(o.customer_phone || '').replace(/\D/g, '').endsWith(tail))
        );
        const totalSpent = userOrders
          .filter((o) => !['cancelled', 'expired', 'returned'].includes(String(o.status || '')))
          .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

        return {
          ...u,
          roles: userRolesMap.get(uid) || [],
          orders_count: userOrders.length,
          total_spent: totalSpent,
        };
      });

      if (search) {
        rows = rows.filter((u) =>
          `${u.full_name || ''} ${u.email || ''} ${u.phone || ''}`
            .toLowerCase()
            .includes(search)
        );
      }

      const total = rows.length;
      res.json({
        items: rows.slice((page - 1) * pageSize, page * pageSize),
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err) {
      next(err);
    }
  });

  const updateCustomerRoleHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const customerId = decodeURIComponent(String(req.params.id || '')).trim();
      const nextRole = String(req.body?.role || '').trim();
      if (nextRole !== 'admin' && nextRole !== 'customer') {
        res.status(400).json({ error: 'نقش انتخاب‌شده معتبر نیست.' });
        return;
      }

      if (req.authUser?.id && req.authUser.id === customerId && nextRole === 'customer') {
        res.status(400).json({ error: 'امکان تنزل سطح دسترسی حساب کاربری خودتان وجود ندارد.' });
        return;
      }

      const { data: currentUser, error: fetchErr } = await supabase
        .from('app_users')
        .select('*')
        .eq('id', customerId)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!currentUser) {
        res.status(404).json({ error: 'حساب کاربر یافت نشد.' });
        return;
      }

      if (currentUser.role === 'admin' && nextRole === 'customer') {
        const { count: adminCount } = await supabase
          .from('app_users')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'admin');
        if ((adminCount ?? 0) <= 1) {
          res.status(400).json({ error: 'امکان تنزل آخرین مدیر سیستم وجود ندارد.' });
          return;
        }
      }

      const { data: updated, error: updateErr } = await supabase
        .from('app_users')
        .update({ role: nextRole, updated_at: new Date().toISOString() })
        .eq('id', customerId)
        .select('*')
        .single();
      if (updateErr) throw updateErr;

      if (nextRole === 'customer') {
        await supabase.from('auth_user_roles').delete().eq('user_id', customerId);
      }

      const roles = nextRole === 'customer' ? [] : await loadCustomerAssignedRoles(customerId);
      await logAction(req, 'customer.role_update', 'user', customerId, {
        previousRole: currentUser.role,
        nextRole,
      });

      res.json({ customer: { ...updated, roles } });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/customers/:id/role', updateCustomerRoleHandler);
  router.put('/customers/:id/role', updateCustomerRoleHandler);
  router.post('/customers/:id/role', updateCustomerRoleHandler);
  router.patch('/users/:id/role', updateCustomerRoleHandler);
  router.put('/users/:id/role', updateCustomerRoleHandler);
  router.post('/users/:id/role', updateCustomerRoleHandler);

  const assignCustomerRolesHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const customerId = decodeURIComponent(String(req.params.id || '')).trim();
      const rawInputs = Array.isArray(req.body?.roleIds)
        ? req.body.roleIds
        : Array.isArray(req.body?.roles)
          ? req.body.roles
          : [];
      const tokens = Array.from(
        new Set(rawInputs.map((x: unknown) => String(x || '').trim()).filter(Boolean))
      );

      const { data: userRow, error: userErr } = await supabase
        .from('app_users')
        .select('*')
        .eq('id', customerId)
        .maybeSingle();
      if (userErr) throw userErr;
      if (!userRow) {
        res.status(404).json({ error: 'حساب کاربر یافت نشد.' });
        return;
      }

      let resolvedRoles: Record<string, unknown>[] = [];
      if (tokens.length > 0) {
        const { data: allRoles, error: rolesErr } = await supabase.from('auth_roles').select('*');
        if (rolesErr) throw rolesErr;
        resolvedRoles = (allRoles || []).filter(
          (r) => tokens.includes(String(r.id)) || tokens.includes(String(r.name))
        );
        if (resolvedRoles.length === 0) {
          res.status(400).json({
            error: 'هیچ‌یک از نقش‌های انتخاب‌شده در جدول نقش‌های دسترسی (auth_roles) یافت نشد.',
          });
          return;
        }
      }

      const { error: delErr } = await supabase
        .from('auth_user_roles')
        .delete()
        .eq('user_id', customerId);
      if (delErr) throw delErr;

      if (resolvedRoles.length > 0) {
        const assignedBy = isUuidValue(req.authUser?.id) ? String(req.authUser?.id).trim() : null;
        let { error: insErr } = await supabase.from('auth_user_roles').insert(
          resolvedRoles.map((r) => ({
            user_id: customerId,
            role_id: r.id,
            assigned_by: assignedBy,
          }))
        );
        // Retry without assigned_by if FK (23503) or UUID syntax (22P02) rejects actor id
        if (
          insErr &&
          assignedBy !== null &&
          ['23503', '22P02'].includes(String(insErr.code || ''))
        ) {
          const retry = await supabase.from('auth_user_roles').insert(
            resolvedRoles.map((r) => ({
              user_id: customerId,
              role_id: r.id,
              assigned_by: null,
            }))
          );
          insErr = retry.error;
        }
        if (insErr) throw insErr;
      }

      let effectiveUserRow = userRow;
      if (resolvedRoles.length > 0 && userRow.role !== 'admin') {
        const { data: promotedUser, error: promoteErr } = await supabase
          .from('app_users')
          .update({ role: 'admin', updated_at: new Date().toISOString() })
          .eq('id', customerId)
          .select('*')
          .single();
        if (promoteErr) throw promoteErr;
        if (promotedUser) effectiveUserRow = promotedUser;
      }

      const persistedRoles = await loadCustomerAssignedRoles(customerId);
      if (persistedRoles.length !== resolvedRoles.length) {
        res.status(500).json({
          error:
            'تغییر نقش‌های RBAC در جدول auth_user_roles ذخیره نشد. لطفاً ساختار جدول‌های RBAC و دسترسی پایگاه‌داده را بررسی کنید.',
        });
        return;
      }

      await logAction(req, 'rbac.role_assign', 'user', customerId, {
        roleIds: persistedRoles.map((r) => r.id),
        syncedPrimaryRole: effectiveUserRow.role,
      });

      res.json({
        customer: { ...effectiveUserRow, roles: persistedRoles },
        roles: persistedRoles,
      });
    } catch (err) {
      next(err);
    }
  };
  router.put('/customers/:id/roles', assignCustomerRolesHandler);
  router.patch('/customers/:id/roles', assignCustomerRolesHandler);
  router.post('/customers/:id/roles', assignCustomerRolesHandler);
  router.put('/users/:id/roles', assignCustomerRolesHandler);

  const updateCustomerStatusHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const customerId = decodeURIComponent(String(req.params.id || '')).trim();
      const b = req.body || {};

      if (req.authUser?.id && req.authUser.id === customerId && b.isBlocked === true) {
        res.status(400).json({ error: 'امکان مسدودسازی حساب کاربری خودتان وجود ندارد.' });
        return;
      }

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (b.isBlocked !== undefined) {
        patch.is_blocked = Boolean(b.isBlocked);
        if (b.isActive === undefined) patch.is_active = !Boolean(b.isBlocked);
      }
      if (b.isActive !== undefined) patch.is_active = Boolean(b.isActive);

      const { data: updated, error } = await supabase
        .from('app_users')
        .update(patch)
        .eq('id', customerId)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (!updated) {
        res.status(404).json({ error: 'حساب کاربر یافت نشد.' });
        return;
      }

      const roles = await loadCustomerAssignedRoles(customerId);
      await logAction(req, 'customer.status_update', 'user', customerId, patch);
      res.json({ customer: { ...updated, roles } });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/customers/:id/status', updateCustomerStatusHandler);
  router.put('/customers/:id/status', updateCustomerStatusHandler);
  router.post('/customers/:id/status', updateCustomerStatusHandler);
  router.patch('/users/:id/status', updateCustomerStatusHandler);

  router.patch('/customers/:id/notes', async (req: AuthenticatedRequest, res, next) => {
    try {
      const customerId = decodeURIComponent(String(req.params.id || '')).trim();
      const internalNote =
        req.body?.internalNote !== undefined && req.body.internalNote !== null
          ? String(req.body.internalNote).trim() || null
          : null;

      const { data: updated, error } = await supabase
        .from('app_users')
        .update({ internal_note: internalNote, updated_at: new Date().toISOString() })
        .eq('id', customerId)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (!updated) {
        res.status(404).json({ error: 'حساب کاربر یافت نشد.' });
        return;
      }

      await logAction(req, 'customer.note_update', 'user', customerId, { internalNote });
      res.json({ internalNote, customer: updated });
    } catch (err) {
      next(err);
    }
  });

  const patchCustomerHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const b = req.body || {};
      if (
        b.role !== undefined &&
        b.isBlocked === undefined &&
        b.isActive === undefined &&
        b.internalNote === undefined
      ) {
        await updateCustomerRoleHandler(req, res, next);
        return;
      }
      const customerId = decodeURIComponent(String(req.params.id || '')).trim();
      const { data: currentUser, error: fetchErr } = await supabase
        .from('app_users')
        .select('*')
        .eq('id', customerId)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!currentUser) {
        res.status(404).json({ error: 'حساب کاربر یافت نشد.' });
        return;
      }

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (b.role !== undefined) {
        const nextRole = String(b.role).trim();
        if (nextRole !== 'admin' && nextRole !== 'customer') {
          res.status(400).json({ error: 'نقش انتخاب‌شده معتبر نیست.' });
          return;
        }
        if (req.authUser?.id && req.authUser.id === customerId && nextRole === 'customer') {
          res.status(400).json({ error: 'امکان تنزل سطح دسترسی حساب کاربری خودتان وجود ندارد.' });
          return;
        }
        if (currentUser.role === 'admin' && nextRole === 'customer') {
          const { count: adminCount } = await supabase
            .from('app_users')
            .select('id', { count: 'exact', head: true })
            .eq('role', 'admin');
          if ((adminCount ?? 0) <= 1) {
            res.status(400).json({ error: 'امکان تنزل آخرین مدیر سیستم وجود ندارد.' });
            return;
          }
        }
        patch.role = nextRole;
      }
      if (b.isBlocked !== undefined) {
        if (req.authUser?.id && req.authUser.id === customerId && b.isBlocked === true) {
          res.status(400).json({ error: 'امکان مسدودسازی حساب کاربری خودتان وجود ندارد.' });
          return;
        }
        patch.is_blocked = Boolean(b.isBlocked);
        if (b.isActive === undefined) patch.is_active = !Boolean(b.isBlocked);
      }
      if (b.isActive !== undefined) {
        patch.is_active = Boolean(b.isActive);
      }
      if (b.internalNote !== undefined) {
        patch.internal_note = b.internalNote !== null ? String(b.internalNote).trim() || null : null;
      }

      const { data: updated, error: updErr } = await supabase
        .from('app_users')
        .update(patch)
        .eq('id', customerId)
        .select('*')
        .single();
      if (updErr) throw updErr;

      if (patch.role === 'customer') {
        await supabase.from('auth_user_roles').delete().eq('user_id', customerId);
      }

      const roles =
        updated.role === 'customer' ? [] : await loadCustomerAssignedRoles(customerId);
      await logAction(req, 'customer.patch', 'user', customerId, patch);
      res.json({ customer: { ...updated, roles } });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/customers/:id', patchCustomerHandler);
  router.patch('/users/:id', patchCustomerHandler);

  router.get('/customers/:id', async (req, res, next) => {
    try {
      const customerId = decodeURIComponent(String(req.params.id || '')).trim();
      const { data: userRow, error: userErr } = await supabase
        .from('app_users')
        .select('*')
        .eq('id', customerId)
        .maybeSingle();
      if (userErr) throw userErr;
      if (!userRow) {
        res.status(404).json({ error: 'پرونده مشتری یافت نشد.' });
        return;
      }

      const rawPhone = String(userRow.phone || '').replace(/\D/g, '');
      const phoneTail = rawPhone.length >= 10 ? rawPhone.slice(-10) : '';

      const [{ data: ordersByUser }, ordersByPhoneRes, roles] = await Promise.all([
        supabase
          .from('orders')
          .select('*')
          .eq('user_id', customerId)
          .order('created_at', { ascending: false }),
        phoneTail
          ? supabase
              .from('orders')
              .select('*')
              .ilike('customer_phone', `%${phoneTail}`)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] as Record<string, unknown>[] }),
        loadCustomerAssignedRoles(customerId),
      ]);

      const orderMap = new Map<string, Record<string, unknown>>();
      for (const ord of [...(ordersByUser || []), ...(ordersByPhoneRes.data || [])]) {
        const key = String(ord.order_code || ord.id || '');
        if (key && !orderMap.has(key)) orderMap.set(key, ord);
      }
      const orders = Array.from(orderMap.values());
      const totalSpent = orders
        .filter((o) => !['cancelled', 'expired', 'returned'].includes(String(o.status || '')))
        .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

      res.json({
        customer: {
          ...userRow,
          roles,
          orders_count: orders.length,
          total_spent: totalSpent,
          orders,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 10. BACK-IN-STOCK NOTIFICATIONS (public.product_stock_notifications)
  // =========================================================================
  const listBackInStockHandler = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const status = String(req.query.status || '').trim();
      const productId = String(req.query.productId || '').trim();
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));

      let query = supabase
        .from('product_stock_notifications')
        .select('*')
        .order('created_at', { ascending: false });
      if (status) query = query.eq('status', status);
      if (productId) query = query.eq('product_id', productId);

      const { data, error } = await query;
      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') {
          res.json({ subscriptions: [], total: 0, page, pageSize, totalPages: 1 });
          return;
        }
        throw error;
      }

      const rows = data || [];
      const pIds = Array.from(
        new Set(rows.map((r) => String(r.product_id || '').trim()).filter(Boolean))
      );
      const productMap = new Map<string, Record<string, unknown>>();
      if (pIds.length > 0) {
        const { data: prodRows } = await supabase
          .from('products')
          .select('id, name_fa, image_url, in_stock, stock_count')
          .in('id', pIds);
        for (const p of prodRows || []) {
          productMap.set(String(p.id), p);
        }
      }

      let items = rows.map((row) => {
        const prod = productMap.get(String(row.product_id || ''));
        const stockCount = prod ? Number(prod.stock_count ?? 0) : undefined;
        const inStock = prod ? Boolean(prod.in_stock) && (stockCount ?? 0) > 0 : undefined;
        return {
          ...row,
          product_name_fa: prod?.name_fa ?? null,
          product_image: prod?.image_url ?? null,
          product_in_stock: inStock,
          product_stock_count: stockCount,
        };
      });

      if (search) {
        items = items.filter((item) =>
          `${item.product_id} ${item.product_name_fa || ''} ${item.customer_name || ''} ${item.email || ''} ${item.phone || ''}`
            .toLowerCase()
            .includes(search)
        );
      }

      const total = items.length;
      res.json({
        subscriptions: items.slice((page - 1) * pageSize, page * pageSize),
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err) {
      next(err);
    }
  };
  router.get('/back-in-stock', listBackInStockHandler);
  router.get('/stock-notifications', listBackInStockHandler);

  const notifyBackInStockHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const b = req.body || {};
      const { replyTo, invalid: invalidReplyTo } = extractReplyToInput(b);
      if (invalidReplyTo) {
        res.status(400).json({ error: 'نشانی ایمیل پاسخ (Reply-To) معتبر نیست.' });
        return;
      }
      const subscriptionIds = Array.isArray(b.subscriptionIds)
        ? b.subscriptionIds.map(String).filter(Boolean)
        : [];
      const productId = b.productId ? String(b.productId).trim() : '';
      const onlyInStock = b.onlyInStock !== false;
      const customMessage = String(
        b.customMessage || 'کالای مورد نظر شما هم‌اکنون در فروشگاه موبایل امیر موجود شده است.'
      ).trim();

      let query = supabase.from('product_stock_notifications').select('*');
      if (subscriptionIds.length > 0) {
        query = query.in('id', subscriptionIds);
      } else {
        query = query.eq('status', 'pending');
        if (productId) query = query.eq('product_id', productId);
      }

      const { data: targets, error } = await query;
      if (error) throw error;

      const rows = targets || [];
      if (rows.length === 0) {
        res.json({
          notifiedCount: 0,
          failedCount: 0,
          message: 'درخواستی برای ارسال اطلاع‌رسانی یافت نشد.',
        });
        return;
      }

      const pIds = Array.from(new Set(rows.map((r) => String(r.product_id || '')).filter(Boolean)));
      const { data: prodRows } = await supabase
        .from('products')
        .select('id, name_fa, in_stock, stock_count')
        .in('id', pIds);
      const prodMap = new Map<string, Record<string, unknown>>();
      for (const p of prodRows || []) prodMap.set(String(p.id), p);

      const eligible = rows.filter((row) => {
        if (!onlyInStock) return true;
        const prod = prodMap.get(String(row.product_id || ''));
        return Boolean(prod && prod.in_stock && Number(prod.stock_count || 0) > 0);
      });

      let notifiedCount = 0;
      let failedCount = 0;
      let lastError: string | undefined;
      const notifiedIds: string[] = [];

      for (let i = 0; i < eligible.length; i += 1) {
        const row = eligible[i];
        if (i > 0 && eligible.length > 1) {
          await new Promise((r) => setTimeout(r, 550));
        }
        const prod = prodMap.get(String(row.product_id || ''));
        const productName = String(prod?.name_fa || row.product_id || 'محصول');
        if (row.email) {
          const emailRes = await sendTransactionalEmail({
            to: String(row.email),
            subject: `موجود شدن «${productName}» در فروشگاه موبایل امیر`,
            text: `${customMessage}\n\nمحصول: ${productName}`,
            replyTo,
            idempotencyKey: `stock-notify-${String(row.id)}-${Date.now()}`,
            category: 'back_in_stock',
          });
          if (!emailRes.delivered && emailRes.provider !== 'sandbox-preview') {
            failedCount += 1;
            if (emailRes.errorMessage) lastError = emailRes.errorMessage;
            continue;
          }
        }
        notifiedIds.push(String(row.id));
        notifiedCount += 1;
      }

      if (notifiedIds.length > 0) {
        const nowIso = new Date().toISOString();
        await supabase
          .from('product_stock_notifications')
          .update({ status: 'notified', notified_at: nowIso, updated_at: nowIso })
          .in('id', notifiedIds);
      }

      await logAction(req, 'stock_notification.notify', 'product_stock_notification', notifiedIds.join(','), {
        notifiedCount,
        failedCount,
        productId: productId || null,
        ...(lastError ? { lastError } : {}),
      });

      if (notifiedCount === 0 && failedCount > 0) {
        res.status(502).json({
          error: lastError
            ? `ارسال اطلاع‌رسانی ایمیلی ناموفق بود: ${lastError}`
            : 'ارسال اطلاع‌رسانی ایمیلی از طریق Resend ناموفق بود.',
          notifiedCount,
          failedCount,
        });
        return;
      }

      res.json({
        notifiedCount,
        failedCount,
        message:
          notifiedCount > 0
            ? `اطلاع‌رسانی برای ${notifiedCount} درخواست با موفقیت انجام شد${
                failedCount > 0 ? ` (${failedCount} مورد ناموفق)` : ''
              }.`
            : 'درخواست دارای موجودی برای اطلاع‌رسانی یافت نشد.',
      });
    } catch (err) {
      next(err);
    }
  };
  router.post('/back-in-stock/notify', notifyBackInStockHandler);
  router.post('/stock-notifications/notify', notifyBackInStockHandler);

  const deleteBackInStockHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const id = String(req.params.id || '');
      const { error } = await supabase.from('product_stock_notifications').delete().eq('id', id);
      if (error) throw error;
      await logAction(req, 'stock_notification.delete', 'product_stock_notification', id);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  };
  router.delete('/back-in-stock/:id', deleteBackInStockHandler);
  router.delete('/stock-notifications/:id', deleteBackInStockHandler);

  // =========================================================================
  // 11. MULTI-CHANNEL NOTIFICATIONS, PREFERENCES & BULK BROADCASTS
  // =========================================================================
  const VALID_NOTIFICATION_CHANNELS = ['in_site', 'sms', 'email', 'push'] as const;

  const parseChannelsInput = (raw: unknown): string[] => {
    if (!Array.isArray(raw)) return ['in_site'];
    const clean = raw
      .map((item) => String(item || '').trim().toLowerCase())
      .filter((ch) => (VALID_NOTIFICATION_CHANNELS as readonly string[]).includes(ch));
    return clean.length > 0 ? Array.from(new Set(clean)) : ['in_site'];
  };

  router.get('/notifications', async (req, res, next) => {
    try {
      const scope = String(req.query.scope || '').trim();
      const eventType = String(req.query.eventType || '').trim();
      const channel = String(req.query.channel || '').trim();
      const unreadOnly = String(req.query.unreadOnly || '') === 'true';
      const search = String(req.query.search || '').trim().toLowerCase();
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 50));

      let query = supabase
        .from('user_notifications')
        .select('*')
        .order('created_at', { ascending: false });
      if (scope && scope !== 'all') query = query.eq('audience_scope', scope);
      if (eventType && eventType !== 'all') query = query.eq('event_type', eventType);
      if (unreadOnly) query = query.eq('is_read', false);

      const { data, error } = await query;
      let rows: Record<string, unknown>[] = [];
      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') {
          const fallbackRes = await supabase
            .from('admin_notifications')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(50);
          rows = fallbackRes.data || [];
        } else {
          throw error;
        }
      } else {
        rows = data || [];
      }

      if (channel && channel !== 'all') {
        rows = rows.filter((r) => {
          const primary = String(r.channel || 'in_site');
          const arr = Array.isArray(r.channels) ? r.channels.map(String) : [];
          return primary === channel || arr.includes(channel);
        });
      }

      if (search) {
        rows = rows.filter((r) =>
          `${r.title || ''} ${r.description || ''} ${r.target_user_name || ''} ${r.target_email || ''} ${r.target_phone || ''}`
            .toLowerCase()
            .includes(search)
        );
      }

      const total = rows.length;
      const sliced = rows.slice((page - 1) * pageSize, page * pageSize);
      res.json({
        notifications: sliced,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err) {
      next(err);
    }
  });

  const markAllReadHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const scope = String(req.body?.scope || '').trim();
      const nowIso = new Date().toISOString();
      let query = supabase
        .from('user_notifications')
        .update({ is_read: true, read_at: nowIso })
        .eq('is_read', false);
      if (scope && scope !== 'all') query = query.eq('audience_scope', scope);
      const { data, error } = await query.select('id');
      if (error && error.code !== '42P01' && error.code !== 'PGRST205') throw error;

      await supabase.from('admin_notifications').update({ is_read: true }).eq('is_read', false);
      res.json({ ok: true, updatedCount: data?.length ?? 0 });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/notifications/read-all', markAllReadHandler);
  router.post('/notifications/read-all', markAllReadHandler);

  router.delete('/notifications/clear-read', async (req, res, next) => {
    try {
      const scope = String(req.query.scope || '').trim();
      let query = supabase.from('user_notifications').delete().eq('is_read', true);
      if (scope && scope !== 'all') query = query.eq('audience_scope', scope);
      const { data, error } = await query.select('id');
      if (error && error.code !== '42P01' && error.code !== 'PGRST205') throw error;

      await supabase.from('admin_notifications').delete().eq('is_read', true);
      res.json({ ok: true, deletedCount: data?.length ?? 0 });
    } catch (err) {
      next(err);
    }
  });

  router.get('/notifications/preferences', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.authUser?.id;
      if (!userId) {
        res.json({ preferences: {} });
        return;
      }
      const { data, error } = await supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (error && error.code !== '42P01' && error.code !== 'PGRST205') throw error;
      res.json({ preferences: data || {} });
    } catch (err) {
      next(err);
    }
  });

  const savePreferencesHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const userId = req.authUser?.id;
      const b = req.body || {};
      const nowIso = new Date().toISOString();

      if (!userId) {
        res.json({ preferences: { ...b, updatedAt: nowIso } });
        return;
      }

      const row = {
        user_id: userId,
        enabled: b.enabled !== false,
        channels: b.channels || { inSite: true, sms: true, email: true, push: true },
        events: b.events || {},
        quiet_hours_enabled: Boolean(b.quietHoursEnabled),
        quiet_hours_start: String(b.quietHoursStart || '23:00'),
        quiet_hours_end: String(b.quietHoursEnd || '08:00'),
        browser_push_subscribed: Boolean(b.browserPushSubscribed),
        updated_at: nowIso,
      };
      const { data, error } = await supabase
        .from('notification_preferences')
        .upsert(row, { onConflict: 'user_id' })
        .select('*')
        .maybeSingle();
      if (error) throw error;
      res.json({ preferences: data || row });
    } catch (err) {
      next(err);
    }
  };
  router.put('/notifications/preferences', savePreferencesHandler);
  router.patch('/notifications/preferences', savePreferencesHandler);

  const listNotificationLogsHandler = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const { data, error } = await supabase
        .from('notification_dispatch_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') {
          res.json({ logs: [] });
          return;
        }
        throw error;
      }
      res.json({ logs: data || [] });
    } catch (err) {
      next(err);
    }
  };
  router.get('/notifications/logs', listNotificationLogsHandler);
  router.get('/notification-logs', listNotificationLogsHandler);

  router.post('/notifications/push-subscribe', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const endpoint = String(b.endpoint || '').trim();
      if (!endpoint) {
        res.status(400).json({ error: 'شناسه endpoint برای اشتراک اعلان Push الزامی است.' });
        return;
      }
      const nowIso = new Date().toISOString();
      const { error } = await supabase.from('push_subscriptions').upsert(
        {
          user_id: req.authUser?.id || null,
          endpoint,
          keys: b.keys || {},
          user_agent: b.userAgent ? String(b.userAgent) : null,
          updated_at: nowIso,
        },
        { onConflict: 'endpoint' }
      );
      if (error && error.code !== '42P01' && error.code !== 'PGRST205') throw error;

      if (req.authUser?.id) {
        await supabase
          .from('notification_preferences')
          .update({ browser_push_subscribed: true, updated_at: nowIso })
          .eq('user_id', req.authUser.id);
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  const dispatchNotificationHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const b = req.body || {};
      const eventType = String(b.eventType || b.type || 'in_site').trim();
      const channels = parseChannelsInput(b.channels);
      const title = String(b.title || '').trim();
      const message = String(b.message || b.description || '').trim();
      const link = b.link ? String(b.link).trim() : null;
      const targetUserId = b.targetUserId ? String(b.targetUserId).trim() : null;
      const targetUserName = b.targetUserName ? String(b.targetUserName).trim() : null;
      const recipientEmail = b.recipientEmail ? String(b.recipientEmail).trim() : null;
      const recipientPhone = b.recipientPhone ? String(b.recipientPhone).trim() : null;
      const { replyTo, invalid: invalidReplyTo } = extractReplyToInput(b);

      if (!title || !message) {
        res.status(400).json({ error: 'عنوان و متن پیام اعلان الزامی هستند.' });
        return;
      }
      if (invalidReplyTo) {
        res.status(400).json({ error: 'نشانی ایمیل پاسخ (Reply-To) معتبر نیست.' });
        return;
      }

      const channelResults: Array<{
        channel: string;
        attempted: number;
        sent: number;
        failed: number;
        note?: string;
      }> = [];
      let sentCount = 0;
      let failedCount = 0;
      let createdNotification: Record<string, unknown> | undefined;

      const shouldPersistInSite = channels.includes('in_site') || channels.includes('push');
      if (shouldPersistInSite || channels.length > 0) {
        const { data: inserted, error: insErr } = await supabase
          .from('user_notifications')
          .insert({
            user_id: targetUserId,
            event_type: eventType,
            channel: channels[0] || 'in_site',
            channels,
            title,
            description: message,
            link,
            target_user_name: targetUserName,
            target_email: recipientEmail,
            target_phone: recipientPhone,
            audience_scope: targetUserId || targetUserName ? 'user' : 'admin',
            metadata: b.metadata || {},
          })
          .select('*')
          .maybeSingle();
        if (!insErr && inserted) {
          createdNotification = inserted;
        }
      }

      if (channels.includes('in_site')) {
        channelResults.push({ channel: 'in_site', attempted: 1, sent: 1, failed: 0 });
        sentCount += 1;
      }

      if (channels.includes('email')) {
        if (!recipientEmail) {
          channelResults.push({
            channel: 'email',
            attempted: 1,
            sent: 0,
            failed: 1,
            note: 'ایمیل گیرنده مشخص نشده است.',
          });
          failedCount += 1;
        } else {
          const emailRes = await sendTransactionalEmail({
            to: recipientEmail,
            subject: title,
            text: message,
            replyTo,
            idempotencyKey: `notif-${eventType}-${Date.now()}`,
            category: eventType,
          });
          const ok = emailRes.delivered || emailRes.provider === 'sandbox-preview';
          channelResults.push({
            channel: 'email',
            attempted: 1,
            sent: ok ? 1 : 0,
            failed: ok ? 0 : 1,
            note: emailRes.errorMessage || (emailRes.provider === 'sandbox-preview' ? 'حالت پیش‌نمایش سرور' : undefined),
          });
          if (ok) sentCount += 1;
          else failedCount += 1;
        }
      }

      if (channels.includes('sms')) {
        if (!recipientPhone) {
          channelResults.push({
            channel: 'sms',
            attempted: 1,
            sent: 0,
            failed: 1,
            note: 'شماره موبایل گیرنده مشخص نشده است.',
          });
          failedCount += 1;
        } else {
          const smsRes = await sendSmsMessage({ to: recipientPhone, message: `${title}\n${message}` });
          const ok = smsRes.delivered || smsRes.provider === 'sandbox-preview';
          channelResults.push({
            channel: 'sms',
            attempted: 1,
            sent: ok ? 1 : 0,
            failed: ok ? 0 : 1,
            note: smsRes.errorMessage || (smsRes.provider === 'sandbox-preview' ? 'حالت پیش‌نمایش پیامک' : undefined),
          });
          if (ok) sentCount += 1;
          else failedCount += 1;
        }
      }

      if (channels.includes('push')) {
        const { count } = await supabase
          .from('push_subscriptions')
          .select('*', { count: 'exact', head: true });
        channelResults.push({
          channel: 'push',
          attempted: 1,
          sent: 1,
          failed: 0,
          note: count && count > 0 ? `ارسال به ${count} اشتراک مرورگر` : 'ثبت در صف اعلان مرورگر',
        });
        sentCount += 1;
      }

      await supabase.from('notification_dispatch_logs').insert({
        event_type: eventType,
        channels,
        audience_mode: 'single',
        title,
        message,
        recipient_count: 1,
        sent_count: sentCount,
        failed_count: failedCount,
        created_by: req.authUser?.email || null,
      });

      await logAction(req, 'notification.dispatch', 'notification', String(createdNotification?.id || eventType), {
        eventType,
        channels,
        sentCount,
        failedCount,
      });

      res.status(201).json({
        notification: createdNotification,
        sentCount,
        failedCount,
        channelResults,
        message: 'اعلان با موفقیت ثبت و پردازش شد.',
      });
    } catch (err) {
      next(err);
    }
  };
  router.post('/notifications/dispatch', dispatchNotificationHandler);
  router.post('/notifications', dispatchNotificationHandler);

  const broadcastNotificationHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const b = req.body || {};
      const eventType = String(b.eventType || 'special_discount').trim();
      const channels = parseChannelsInput(b.channels);
      const rawAudienceMode = String(b.audienceMode || '').trim();
      const audienceMode =
        rawAudienceMode === 'selected' || rawAudienceMode === 'targeted'
          ? 'selected_users'
          : rawAudienceMode === 'custom'
          ? 'custom_contacts'
          : rawAudienceMode;

      const title = String(b.title || '').trim();
      const message = String(b.message || '').trim();
      const link = b.link ? String(b.link).trim() : null;
      const { replyTo, invalid: invalidReplyTo } = extractReplyToInput(b);

      if (!title || !message) {
        res.status(400).json({ error: 'عنوان و متن پیام گروهی الزامی هستند.' });
        return;
      }
      if (invalidReplyTo) {
        res.status(400).json({ error: 'نشانی ایمیل پاسخ (Reply-To) معتبر نیست.' });
        return;
      }

      const validAudienceModes = new Set([
        'selected_users',
        'custom_contacts',
        'newsletter',
        'all_customers',
      ]);
      if (!validAudienceModes.has(audienceMode)) {
        res.status(400).json({
          error: 'نوع مخاطبان ارسال گروهی مشخص یا معتبر نیست (از حالت انتخاب کاربران، مخاطبین دلخواه، خبرنامه یا همه مشتریان استفاده کنید).',
        });
        return;
      }

      const targets: Array<{
        userId?: string | null;
        name?: string | null;
        email?: string | null;
        phone?: string | null;
      }> = [];

      if (audienceMode === 'selected_users') {
        const ids = Array.isArray(b.recipientUserIds)
          ? Array.from(new Set(b.recipientUserIds.map(String).filter(Boolean)))
          : [];
        if (ids.length === 0) {
          res.status(400).json({ error: 'حداقل یک کاربر باید برای ارسال انتخاب شود.' });
          return;
        }
        const { data: users } = await supabase
          .from('app_users')
          .select('id, full_name, email, phone')
          .in('id', ids);
        for (const u of users || []) {
          targets.push({ userId: u.id, name: u.full_name, email: u.email, phone: u.phone });
        }
      } else if (audienceMode === 'newsletter') {
        const { data: subs } = await supabase
          .from('newsletter_subscribers')
          .select('contact')
          .limit(500);
        for (const s of subs || []) {
          const contact = String(s.contact || '').trim();
          if (!contact) continue;
          if (contact.includes('@')) targets.push({ email: contact });
          else targets.push({ phone: contact });
        }
      } else if (audienceMode === 'custom_contacts') {
        const emails = Array.isArray(b.customEmails) ? b.customEmails.map(String) : [];
        const phones = Array.isArray(b.customPhones) ? b.customPhones.map(String) : [];
        emails.forEach((em) => {
          const clean = em.trim();
          if (clean) targets.push({ email: clean });
        });
        phones.forEach((ph) => {
          const clean = ph.trim();
          if (clean) targets.push({ phone: clean });
        });
      } else if (audienceMode === 'all_customers') {
        const { data: users } = await supabase
          .from('app_users')
          .select('id, full_name, email, phone')
          .eq('is_blocked', false)
          .limit(1000);
        for (const u of users || []) {
          targets.push({ userId: u.id, name: u.full_name, email: u.email, phone: u.phone });
        }
      }

      if (targets.length === 0) {
        res.status(400).json({ error: 'هیچ مخاطب معتبری برای این ارسال یافت نشد.' });
        return;
      }

      const channelResults: Array<{
        channel: string;
        attempted: number;
        sent: number;
        failed: number;
        note?: string;
      }> = [];
      let totalSent = 0;
      let totalFailed = 0;

      if (channels.includes('in_site')) {
        const rows = targets.slice(0, 500).map((t) => ({
          user_id: t.userId || null,
          event_type: eventType,
          channel: 'in_site',
          channels,
          title,
          description: message,
          link,
          target_user_name: t.name || null,
          target_email: t.email || null,
          target_phone: t.phone || null,
          audience_scope: audienceMode === 'selected_users' || audienceMode === 'custom_contacts' ? 'user' : 'broadcast',
        }));
        const { error: insErr } = await supabase.from('user_notifications').insert(rows);
        const sent = insErr ? 0 : rows.length;
        const failed = insErr ? rows.length : 0;
        channelResults.push({ channel: 'in_site', attempted: rows.length, sent, failed });
        totalSent += sent;
        totalFailed += failed;
      }

      if (channels.includes('email')) {
        const uniqueEmails = Array.from(
          new Set(targets.map((t) => (t.email || '').trim().toLowerCase()).filter((e) => e.includes('@')))
        );
        let emailSent = 0;
        let emailFailed = 0;
        for (let i = 0; i < uniqueEmails.length; i += 1) {
          if (i > 0) await new Promise((r) => setTimeout(r, 350));
          const r = await sendTransactionalEmail({
            to: uniqueEmails[i],
            subject: title,
            text: message,
            replyTo,
            idempotencyKey: `broadcast-${Date.now()}-${i}`,
            category: eventType,
          });
          if (r.delivered || r.provider === 'sandbox-preview') emailSent += 1;
          else emailFailed += 1;
        }
        channelResults.push({
          channel: 'email',
          attempted: uniqueEmails.length,
          sent: emailSent,
          failed: emailFailed,
        });
        totalSent += emailSent;
        totalFailed += emailFailed;
      }

      if (channels.includes('sms')) {
        const uniquePhones = Array.from(
          new Set(targets.map((t) => normalizeMobile(t.phone || '')).filter((p) => /^09\d{9}$/.test(p)))
        );
        let smsSent = 0;
        let smsFailed = 0;
        for (const ph of uniquePhones) {
          const r = await sendSmsMessage({ to: ph, message: `${title}\n${message}` });
          if (r.delivered || r.provider === 'sandbox-preview') smsSent += 1;
          else smsFailed += 1;
        }
        channelResults.push({
          channel: 'sms',
          attempted: uniquePhones.length,
          sent: smsSent,
          failed: smsFailed,
        });
        totalSent += smsSent;
        totalFailed += smsFailed;
      }

      if (channels.includes('push')) {
        const { count } = await supabase
          .from('push_subscriptions')
          .select('*', { count: 'exact', head: true });
        const pushCount = Math.max(count || 0, targets.length > 0 ? 1 : 0);
        channelResults.push({
          channel: 'push',
          attempted: pushCount,
          sent: pushCount,
          failed: 0,
        });
        totalSent += pushCount;
      }

      await supabase.from('notification_dispatch_logs').insert({
        event_type: eventType,
        channels,
        audience_mode: audienceMode,
        title,
        message,
        recipient_count: targets.length,
        sent_count: totalSent,
        failed_count: totalFailed,
        created_by: req.authUser?.email || null,
      });

      await logAction(req, 'notification.broadcast', 'notification_broadcast', audienceMode, {
        eventType,
        channels,
        recipientCount: targets.length,
        sentCount: totalSent,
        failedCount: totalFailed,
      });

      res.json({
        sentCount: totalSent,
        failedCount: totalFailed,
        channelResults,
        message: `پیام گروهی برای ${targets.length} مخاطب پردازش شد.`,
      });
    } catch (err) {
      next(err);
    }
  };
  router.post('/notifications/broadcast', broadcastNotificationHandler);
  router.post('/messages/broadcast', broadcastNotificationHandler);

  router.patch('/notifications/:id/read', async (req, res, next) => {
    try {
      const id = String(req.params.id || '');
      const isRead = req.body?.isRead !== undefined ? Boolean(req.body.isRead) : true;
      const readAt = isRead ? new Date().toISOString() : null;
      const { error } = await supabase
        .from('user_notifications')
        .update({ is_read: isRead, read_at: readAt })
        .eq('id', id);
      if (error && error.code !== '42P01' && error.code !== 'PGRST205') throw error;

      await supabase.from('admin_notifications').update({ is_read: isRead }).eq('id', id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/notifications/:id', async (req, res, next) => {
    try {
      const id = String(req.params.id || '');
      const { error } = await supabase.from('user_notifications').delete().eq('id', id);
      if (error && error.code !== '42P01' && error.code !== 'PGRST205') throw error;

      await supabase.from('admin_notifications').delete().eq('id', id);
      res.json({ deleted: true, ok: true });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 11. SECTION 26: GENERAL STORE SETTINGS, RESET & PROMOTIONAL BANNERS
  // =========================================================================
  const isSafeStoreUrlServer = (
    rawUrl: unknown,
    opts?: { allowDataImage?: boolean; allowFaviconData?: boolean }
  ): boolean => {
    const trimmed = String(rawUrl ?? '').trim();
    if (!trimmed) return true;
    const lower = trimmed.toLowerCase();
    if (
      lower.startsWith('javascript:') ||
      lower.startsWith('vbscript:') ||
      lower.startsWith('data:text/') ||
      lower.startsWith('data:application/')
    ) {
      return false;
    }
    if (
      opts?.allowFaviconData &&
      /^data:image\/(png|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)
    ) {
      return trimmed.length <= 600_000;
    }
    if (
      opts?.allowDataImage &&
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)
    ) {
      return trimmed.length <= 2_500_000;
    }
    if (trimmed.startsWith('data:')) return false;
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
    return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed);
  };

  const isSimpleEmailServer = (raw: unknown): boolean => {
    const val = String(raw ?? '').trim();
    if (!val) return true;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  };

  const buildProviderStatus = (emailSettings?: Record<string, any>) => {
    const resendKey = String(process.env.RESEND_API_KEY || '').trim();
    const envFromAddress = String(
      process.env.EMAIL_FROM ||
        process.env.RESEND_FROM ||
        process.env.RESEND_FROM_EMAIL ||
        process.env.MAIL_FROM ||
        process.env.SMTP_FROM ||
        'noreply@codenameamir.ir'
    ).trim();
    const configuredFrom = String(emailSettings?.fromEmail || '').trim();
    const fromAddress = configuredFrom || envFromAddress;
    const usingTestSender =
      !resendKey ||
      fromAddress.toLowerCase().includes('onboarding@resend.dev') ||
      fromAddress.toLowerCase().includes('example.com');

    const kavenegarKey = String(process.env.KAVENEGAR_API_KEY || '').trim();
    const smsirKey = String(process.env.SMSIR_API_KEY || '').trim();
    const smsWebhookUrl = String(process.env.SMS_API_URL || '').trim();

    const smsProvider = kavenegarKey
      ? 'kavenegar'
      : smsirKey
        ? 'smsir'
        : smsWebhookUrl
          ? 'webhook'
          : 'disabled';
    const smsSender =
      String(
        process.env.KAVENEGAR_SENDER ||
          process.env.SMSIR_LINE_NUMBER ||
          process.env.SMS_SENDER ||
          ''
      ).trim() || null;

    return {
      email: {
        resendConfigured: Boolean(resendKey),
        fromAddress,
        usingTestSender,
      },
      sms: {
        smsConfigured: Boolean(kavenegarKey || smsirKey || smsWebhookUrl),
        provider: smsProvider,
        sender: smsSender,
      },
    };
  };

  const buildDefaultGeneralStoreSettings = () => {
    const defaultPhone = '021-88990011';
    const defaultFreeShipping = 5_000_000;
    const defaultAnnouncement =
      'ارسال رایگان برای سفارش‌های بالای ۵ میلیون تومان با گارانتی ۱۸ ماهه و رجیستری رسمی همتا';
    return {
      identity: {
        storeName: 'فروشگاه موبایل امیر',
        storeNameEn: 'Amir Mobile Store',
        tagline: 'تضمین اصالت، رجیستری رسمی همتا و گارانتی معتبر ۱۸ ماهه',
        logoUrl: '/logo.png',
        faviconUrl: '/favicon.ico',
      },
      contact: {
        phone: defaultPhone,
        secondaryPhone: '0912-8899011',
        email: 'info@codenameamir.ir',
        supportEmail: 'support@codenameamir.ir',
        addressFa: 'تهران، خیابان جمهوری، تقاطع حافظ، مجتمع تجاری چارسو، طبقه دوم، واحد ۲۰۴',
        postalCode: '1134813511',
        mapUrl: 'https://maps.google.com/?q=35.6976,51.4092',
        socialLinks: {
          instagram: 'https://instagram.com/amirmobilestore',
          telegram: 'https://t.me/amirmobilestore',
          whatsapp: 'https://wa.me/989128899011',
          aparat: '',
          youtube: '',
          linkedin: '',
          twitter: '',
          website: 'https://codenameamir.ir',
        },
      },
      schedule: {
        workingDaysFa: 'شنبه تا پنجشنبه',
        workingHoursFa: '۱۰:۰۰ تا ۲۱:۰۰',
        supportHoursFa: 'شنبه تا پنجشنبه ۹:۳۰ تا ۲۰:۰۰ · جمعه ۱۱:۰۰ تا ۱۷:۰۰',
        holidayNotice: 'در روزهای تعطیل رسمی ارسال مرسولات در اولین روز کاری بعد انجام می‌شود.',
        holidays: [],
      },
      currencyAndTax: {
        currencyCode: 'IRT',
        currencyLabel: 'تومان',
        priceDisplayUnit: 'toman',
        priceDisplaySuffix: 'تومان',
        defaultNumeralMode: 'fa',
        tax: {
          enabled: false,
          ratePercent: 10,
          labelFa: 'مالیات بر ارزش افزوده',
          includedInPrices: true,
        },
      },
      checkout: {
        minOrderAmount: 0,
        freeShippingThreshold: defaultFreeShipping,
        allowGuestCheckout: true,
        paymentMethods: [
          {
            id: 'online_demo',
            label: 'پرداخت آنلاین بانکی (شاپرک)',
            description: 'پرداخت امن با کلیه کارت‌های عضو شبکه شتاب',
            badgeText: 'پیشنهادی',
            isActive: true,
            minAmount: 10_000,
            maxAmount: null,
          },
          {
            id: 'snappay_demo',
            label: 'پرداخت اقساطی اسنپ‌پی',
            description: 'خرید اقساطی ۴ قسطه بدون ضامن و چک',
            badgeText: '۴ قسط',
            isActive: true,
            minAmount: 500_000,
            maxAmount: 100_000_000,
          },
          {
            id: 'cod_demo',
            label: 'پرداخت در محل (ویژه تهران)',
            description: 'تسویه با کارت‌خوان سیار هنگام تحویل مرسوله در شهر تهران',
            badgeText: 'تهران',
            isActive: true,
            minAmount: 0,
            maxAmount: 50_000_000,
          },
        ],
        shippingMethods: [
          {
            id: 'ship-tehran-courier',
            code: 'tehran_courier',
            label: 'پیک اکسپرس اختصاصی تهران',
            description: 'تحویل سریع همان‌روز با هماهنگی تلفنی در مناطق ۲۲ گانه تهران',
            deliverySlot: 'express',
            baseCostToman: 120_000,
            freeAboveToman: 10_000_000,
            estimatedDays: 'تحویل همان‌روز (۳ تا ۶ ساعت)',
            tehranOnly: true,
            isActive: true,
            sortOrder: 1,
          },
          {
            id: 'ship-tipax',
            code: 'tipax',
            label: 'ارسال سریع تیپاکس',
            description: 'تحویل درب منزل ویژه مراکز استان‌ها و شهرهای بزرگ با بیمه کامل',
            deliverySlot: 'standard',
            baseCostToman: 145_000,
            freeAboveToman: 15_000_000,
            estimatedDays: '۱ تا ۲ روز کاری',
            tehranOnly: false,
            isActive: true,
            sortOrder: 2,
          },
          {
            id: 'ship-pishtaz',
            code: 'pishtaz',
            label: 'پست پیشتاز سراسر کشور',
            description: 'ارسال بیمه‌شده به تمام شهرها و روستاهای ایران با کد رهگیری پستی',
            deliverySlot: 'standard',
            baseCostToman: 85_000,
            freeAboveToman: defaultFreeShipping,
            estimatedDays: '۲ تا ۴ روز کاری',
            tehranOnly: false,
            isActive: true,
            sortOrder: 3,
          },
        ],
      },
      notifications: {
        sms: {
          enabled: false,
          provider: 'disabled',
          senderNumber: '',
          sendOnOrderPlaced: true,
          sendOnPaymentResult: true,
          sendOnStatusChanged: true,
          sendOnBackInStock: true,
          orderPlacedTemplate:
            'مشتری گرامی، سفارش شما با کد {orderCode} در {storeName} با موفقیت ثبت شد.',
          statusChangedTemplate:
            'وضعیت سفارش {orderCode} به «{status}» تغییر یافت. فروشگاه موبایل امیر',
        },
        email: {
          enabled: true,
          senderName: 'فروشگاه موبایل امیر',
          fromEmail: 'noreply@codenameamir.ir',
          replyToEmail: 'support@codenameamir.ir',
          sendOnOrderPlaced: true,
          sendOnPaymentResult: true,
          sendOnStatusChanged: true,
          sendOnWelcome: true,
          sendOnTicketCreated: true,
          sendOnTicketStatusChanged: true,
          sendOnTicketReply: true,
          footerSignature: 'با احترام، تیم پشتیبانی فروشگاه موبایل امیر',
        },
      },
      homepage: {
        heroAutoplaySeconds: 6,
        showHeroSlider: true,
        showCategoryStrip: true,
        showFeaturedDeals: true,
        showSpecialDiscountBanner: true,
        showPopularProducts: true,
        showBrandsSection: true,
        showAnkerBanner: true,
        showInstallmentsBanner: true,
        showWhyUsSection: true,
        showRecentlyViewed: true,
        showBlogSection: true,
        showTestimonials: true,
        featuredDealsTitle: 'پیشنهادهای شگفت‌انگیز امروز',
        featuredDealsSubtitle: 'تخفیف‌های محدود روی گوشی‌ها و گجت‌های منتخب با گارانتی ۱۸ ماهه',
        specialDiscountBannerBadge: 'جشنواره ویژه',
        specialDiscountBannerTitle: 'تخفیف ویژه خرید گوشی‌های پرچم‌دار',
        specialDiscountBannerBody: 'ارسال اکسپرس رایگان و بیمه اصالت کالا در سفارش‌های جشنواره',
        popularProductsTitle: 'محبوب‌ترین گوشی‌ها و لوازم جانبی',
        brandsTitle: 'برندهای رسمی موجود در فروشگاه',
        blogTitle: 'راهنمای خرید و بررسی تخصصی موبایل',
      },
      menus: {
        headerLinks: [
          { id: 'menu-phones', label: 'گوشی موبایل', href: '/catalog?category=phones', categoryId: 'phones', accent: false, isActive: true, sortOrder: 1 },
          { id: 'menu-tablets', label: 'تبلت', href: '/catalog?category=tablets', categoryId: 'tablets', accent: false, isActive: true, sortOrder: 2 },
          { id: 'menu-watches', label: 'ساعت هوشمند', href: '/catalog?category=smartwatches', categoryId: 'smartwatches', accent: false, isActive: true, sortOrder: 3 },
          { id: 'menu-audio', label: 'هدفون و ایرپاد', href: '/catalog?category=audio', categoryId: 'audio', accent: false, isActive: true, sortOrder: 4 },
          { id: 'menu-deals', label: 'پیشنهاد ویژه', href: '/catalog?deals=true', accent: true, isActive: true, sortOrder: 5 },
          { id: 'menu-blog', label: 'وبلاگ', href: '/blog', accent: false, isActive: true, sortOrder: 6 },
        ],
      },
      footer: {
        aboutTitle: 'درباره فروشگاه موبایل امیر',
        aboutText:
          'فروشگاه تخصصی موبایل امیر عرضه کننده گوشی‌های هوشمند آیفون، سامسونگ، شیائومی و لوازم جانبی اورجینال با ضمانت رجیستری رسمی همتا و ۱۸ ماه گارانتی شرکتی است.',
        copyrightText: 'تمامی حقوق مادی و معنوی این وب‌سایت متعلق به فروشگاه موبایل امیر است.',
        rightTagline: 'تضمین اصالت، رجیستری رسمی و ارسال سریع به سراسر ایران',
        showTrustPillars: true,
        showNewsletter: true,
        newsletterTitle: 'عضویت در خبرنامه تخفیف‌ها',
        newsletterDescription: 'از کاهش قیمت گوشی‌ها و کدهای تخفیف ویژه زودتر از همه باخبر شوید.',
        quickLinks: [
          { id: 'fql-1', label: 'فروشگاه و کاتالوگ', href: '/catalog', isActive: true },
          { id: 'fql-2', label: 'مقالات و راهنمای خرید', href: '/blog', isActive: true },
          { id: 'fql-3', label: 'درباره ما', href: '/about', isActive: true },
          { id: 'fql-4', label: 'تماس با ما', href: '/contact', isActive: true },
        ],
        customerServiceLinks: [
          { id: 'fcs-1', label: 'پیگیری سفارش', href: '/track-order', isActive: true },
          { id: 'fcs-2', label: 'پرسش‌های متداول', href: '/faq', isActive: true },
          { id: 'fcs-3', label: 'شرایط گارانتی و مرجوعی', href: '/warranty-terms', isActive: true },
          { id: 'fcs-4', label: 'حریم خصوصی', href: '/privacy', isActive: true },
        ],
      },
      maintenance: {
        enabled: false,
        allowAdminBypass: true,
        title: 'فروشگاه در حال به‌روزرسانی فنی است',
        message: 'برای ارائه خدمات بهتر در حال ارتقای سرورها هستیم. به‌زودی با دسترس‌پذیری کامل بازمی‌گردیم.',
        expectedReturnLabel: 'بازگشت تا ساعاتی دیگر',
      },
      messages: {
        announcementActive: true,
        announcementText: defaultAnnouncement,
        announcementLink: '/catalog',
        topSecurityBadgeText: 'ضمانت اصالت و رجیستری رسمی همتا',
        holidayBannerMessage: 'به مناسبت تعطیلات رسمی، ارسال مرسولات از اولین روز کاری انجام خواهد شد.',
        cartNotice: 'قیمت نهایی سبد خرید تا ۱۵ دقیقه پس از ورود به صفحه تسویه رزرو می‌ماند.',
        checkoutNotice: 'لطفاً پیش از پرداخت، نشانی، کد پستی و شماره تماس گیرنده را دقیق بررسی کنید.',
        emptyCartMessage: 'سبد خرید شما در حال حاضر خالی است. برای انتخاب محصول به کاتالوگ بروید.',
        orderSuccessMessage: 'سفارش شما با موفقیت ثبت شد و کد رهگیری برایتان ارسال گردید.',
        outOfStockMessage: 'این محصول هم‌اکنون ناموجود است. می‌توانید در صف اطلاع‌رسانی موجودی ثبت‌نام کنید.',
      },
      supportPhone: defaultPhone,
      freeShippingThreshold: defaultFreeShipping,
      announcementText: defaultAnnouncement,
    };
  };

  const deepMergeSettings = (base: Record<string, any>, patch: Record<string, any>) => {
    const out: Record<string, any> = { ...base };
    for (const [k, v] of Object.entries(patch || {})) {
      if (v === undefined) continue;
      if (
        v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        base[k] &&
        typeof base[k] === 'object' &&
        !Array.isArray(base[k])
      ) {
        out[k] = deepMergeSettings(base[k], v);
      } else {
        out[k] = v;
      }
    }
    return out;
  };

  const normalizeMenuAccentServer = (value: unknown): boolean => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
      const cleaned = value.trim().toLowerCase();
      return !(
        !cleaned ||
        cleaned === 'false' ||
        cleaned === '0' ||
        cleaned === 'no' ||
        cleaned === 'none' ||
        cleaned === 'off' ||
        cleaned === 'normal' ||
        cleaned === 'default'
      );
    }
    return false;
  };

  const syncSettingsDerivedFields = (s: Record<string, any>) => ({
    ...s,
    ...(s.menus && Array.isArray(s.menus.headerLinks)
      ? {
          menus: {
            ...s.menus,
            headerLinks: s.menus.headerLinks.map((link: any, idx: number) => ({
              ...link,
              id: String(link?.id || `menu-${idx + 1}`),
              accent: normalizeMenuAccentServer(link?.accent),
              isActive: link?.isActive !== false,
              openInNewTab: Boolean(link?.openInNewTab),
              sortOrder: Number.isFinite(Number(link?.sortOrder))
                ? Math.floor(Number(link.sortOrder))
                : idx + 1,
            })),
          },
        }
      : {}),
    supportPhone: String(s.contact?.phone ?? s.supportPhone ?? ''),
    freeShippingThreshold: Math.max(
      0,
      Math.round(Number(s.checkout?.freeShippingThreshold ?? s.freeShippingThreshold ?? 0))
    ),
    announcementText: String(s.messages?.announcementText ?? s.announcementText ?? ''),
  });

  const loadFullStoreSettings = async () => {
    const defaults = buildDefaultGeneralStoreSettings();
    const { data, error } = await supabase
      .from('store_settings')
      .select('key, value, updated_at')
      .in('key', [
        'general_settings',
        'admin_notification_settings',
        'support_phone',
        'free_shipping_threshold',
        'announcement_text',
      ]);
    if (error) throw error;

    const map = new Map<string, any>((data || []).map((row: any) => [row.key, row.value]));
    const general = map.get('general_settings') || {};
    const adminNotif = map.get('admin_notification_settings') || {};
    let merged = deepMergeSettings(defaults, general);
    if (adminNotif && typeof adminNotif === 'object') {
      const notifPayload = adminNotif.notifications || adminNotif;
      merged = deepMergeSettings(merged, { notifications: notifPayload });
    }
    if (typeof map.get('support_phone') === 'string' && !general?.contact?.phone) {
      merged.contact.phone = map.get('support_phone');
    }
    if (
      map.get('free_shipping_threshold') !== undefined &&
      general?.checkout?.freeShippingThreshold === undefined
    ) {
      merged.checkout.freeShippingThreshold = Number(map.get('free_shipping_threshold')) || 0;
    }
    if (typeof map.get('announcement_text') === 'string' && !general?.messages?.announcementText) {
      merged.messages.announcementText = map.get('announcement_text');
    }
    return syncSettingsDerivedFields(merged);
  };

  const persistFullStoreSettings = async (settings: Record<string, any>) => {
    const synced = syncSettingsDerivedFields(settings);
    const now = new Date().toISOString();
    const { notifications, ...publicOnlySettings } = synced;

    const rows = [
      { key: 'general_settings', value: publicOnlySettings, updated_at: now },
      { key: 'admin_notification_settings', value: notifications, updated_at: now },
      { key: 'support_phone', value: synced.supportPhone, updated_at: now },
      { key: 'free_shipping_threshold', value: synced.freeShippingThreshold, updated_at: now },
      { key: 'announcement_text', value: synced.announcementText, updated_at: now },
    ];

    const { error } = await supabase.from('store_settings').upsert(rows, { onConflict: 'key' });
    if (error) throw error;

    // Sync checkout shipping methods (tehran_courier, tipax, pishtaz) with public.shipping_methods
    if (Array.isArray(synced.checkout?.shippingMethods)) {
      for (const sm of synced.checkout.shippingMethods) {
        if (!sm?.code) continue;
        await supabase.from('shipping_methods').upsert(
          {
            code: String(sm.code),
            name_fa: String(sm.label || sm.code),
            description_fa: String(sm.description || ''),
            is_express: sm.deliverySlot === 'express',
            base_cost_toman: Math.max(0, Math.round(Number(sm.baseCostToman || 0))),
            free_above_toman:
              sm.freeAboveToman !== null && sm.freeAboveToman !== undefined
                ? Math.max(0, Math.round(Number(sm.freeAboveToman)))
                : null,
            estimated_days: String(sm.estimatedDays || ''),
            supported_cities: sm.tehranOnly ? ['تهران'] : [],
            is_active: sm.isActive !== false,
            sort_order: Math.floor(Number(sm.sortOrder || 1)),
            updated_at: now,
          },
          { onConflict: 'code' }
        );
      }
    }

    return synced;
  };

  router.get('/settings', async (_req, res, next) => {
    try {
      const settings = await loadFullStoreSettings();
      res.json({ settings, providerStatus: buildProviderStatus(settings.notifications?.email) });
    } catch (err) {
      next(err);
    }
  });

  const saveSettingsHandler = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const patch = req.body && typeof req.body === 'object' ? req.body : {};
      const current = await loadFullStoreSettings();
      const merged = syncSettingsDerivedFields(deepMergeSettings(current, patch));

      if (!merged.identity?.storeName || String(merged.identity.storeName).trim().length < 2) {
        res.status(400).json({ error: 'نام فارسی فروشگاه الزامی است.' });
        return;
      }
      if (
        !isSafeStoreUrlServer(merged.identity?.logoUrl, { allowDataImage: true }) ||
        !isSafeStoreUrlServer(merged.identity?.faviconUrl, { allowFaviconData: true }) ||
        !isSafeStoreUrlServer(merged.contact?.mapUrl) ||
        !isSafeStoreUrlServer(merged.messages?.announcementLink)
      ) {
        res.status(400).json({ error: 'یک یا چند نشانی URL واردشده معتبر یا ایمن نیست.' });
        return;
      }
      if (
        !isSimpleEmailServer(merged.contact?.email) ||
        !isSimpleEmailServer(merged.contact?.supportEmail) ||
        !isSimpleEmailServer(merged.notifications?.email?.fromEmail) ||
        !isSimpleEmailServer(merged.notifications?.email?.replyToEmail)
      ) {
        res.status(400).json({ error: 'فرمت یک یا چند نشانی ایمیل معتبر نیست.' });
        return;
      }
      const taxRate = Number(merged.currencyAndTax?.tax?.ratePercent ?? 0);
      if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 50) {
        res.status(400).json({ error: 'نرخ مالیات باید بین ۰ تا ۵۰ درصد باشد.' });
        return;
      }
      const autoplay = Number(merged.homepage?.heroAutoplaySeconds ?? 6);
      if (!Number.isInteger(autoplay) || autoplay < 2 || autoplay > 20) {
        res.status(400).json({ error: 'زمان تعویض خودکار اسلایدر باید بین ۲ تا ۲۰ ثانیه باشد.' });
        return;
      }

      const saved = await persistFullStoreSettings(merged);
      await logAction(req, 'store_settings.update', 'store_settings', 'general_settings', {
        maintenanceEnabled: Boolean(saved.maintenance?.enabled),
        freeShippingThreshold: saved.freeShippingThreshold,
      });

      res.json({ settings: saved, providerStatus: buildProviderStatus(saved.notifications?.email) });
    } catch (err) {
      next(err);
    }
  };
  router.put('/settings', saveSettingsHandler);
  router.patch('/settings', saveSettingsHandler);

  router.post('/settings/reset', async (req: AuthenticatedRequest, res, next) => {
    try {
      const defaults = buildDefaultGeneralStoreSettings();
      const saved = await persistFullStoreSettings(defaults);
      await logAction(req, 'store_settings.reset', 'store_settings', 'general_settings');
      res.json({ settings: saved, providerStatus: buildProviderStatus(saved.notifications?.email) });
    } catch (err) {
      next(err);
    }
  });

  // Promotional Banners (/api/admin/banners -> public.cms_banners)
  const mapBannerRow = (row: any) => ({
    id: String(row.id),
    title: String(row.title_fa ?? row.title ?? ''),
    subtitle: String(row.subtitle_fa ?? row.subtitle ?? ''),
    imageUrl: String(row.image_url ?? row.imageUrl ?? ''),
    linkUrl: String(row.link_url ?? row.linkUrl ?? ''),
    ctaLabel: String(row.cta_label ?? row.ctaLabel ?? ''),
    placement: String(row.placement || 'home_middle'),
    sortOrder: Number(row.sort_order ?? 1),
    isActive: row.is_active !== false,
    badgeText: String(row.badge_text ?? row.badgeText ?? ''),
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  });

  const ALLOWED_BANNER_PLACEMENTS = new Set([
    'top_bar',
    'home_middle',
    'home_bottom',
    'catalog_top',
  ]);

  const listAllBanners = async () => {
    const { data, error } = await supabase
      .from('cms_banners')
      .select('*')
      .order('sort_order', { ascending: true });
    if (error) throw error;
    return (data || []).map(mapBannerRow);
  };

  router.get('/banners', async (_req, res, next) => {
    try {
      const banners = await listAllBanners();
      res.json({ banners });
    } catch (err) {
      next(err);
    }
  });

  router.post('/banners', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const title = String(b.title ?? b.titleFa ?? '').trim();
      const imageUrl = String(b.imageUrl ?? b.image_url ?? '').trim();
      const linkUrl = String(b.linkUrl ?? b.link_url ?? '').trim();
      const placement = String(b.placement || 'home_middle').trim();

      if (title.length < 2 || !imageUrl) {
        res.status(400).json({ error: 'عنوان و تصویر بنر الزامی است.' });
        return;
      }
      if (!isSafeStoreUrlServer(imageUrl, { allowDataImage: true }) || !isSafeStoreUrlServer(linkUrl)) {
        res.status(400).json({ error: 'نشانی تصویر یا لینک هدف بنر معتبر نیست.' });
        return;
      }
      if (!ALLOWED_BANNER_PLACEMENTS.has(placement)) {
        res.status(400).json({ error: 'جایگاه نمایش بنر نامعتبر است.' });
        return;
      }

      const payload = {
        title_fa: title,
        subtitle_fa: b.subtitle ?? b.subtitleFa ?? '',
        image_url: imageUrl,
        link_url: linkUrl,
        cta_label: String(b.ctaLabel ?? b.cta_label ?? ''),
        badge_text: String(b.badgeText ?? b.badge_text ?? ''),
        placement,
        sort_order: Math.max(0, Math.floor(Number(b.sortOrder ?? b.sort_order ?? 1))),
        is_active: b.isActive !== false,
      };

      const { data, error } = await supabase.from('cms_banners').insert(payload).select('*').single();
      if (error) throw error;
      const banner = mapBannerRow(data);
      const banners = await listAllBanners();
      await logAction(req, 'cms.banner_create', 'cms_banner', banner.id, { placement, title });
      res.status(201).json({ banner, banners });
    } catch (err) {
      next(err);
    }
  });

  const updateStoreBannerHandler = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const id = String(req.params.id || '').trim();
      const b = req.body || {};
      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (b.title !== undefined || b.titleFa !== undefined) {
        const title = String(b.title ?? b.titleFa ?? '').trim();
        if (title.length < 2) {
          res.status(400).json({ error: 'عنوان بنر باید حداقل ۲ کاراکتر باشد.' });
          return;
        }
        patch.title_fa = title;
      }
      if (b.subtitle !== undefined || b.subtitleFa !== undefined) {
        patch.subtitle_fa = String(b.subtitle ?? b.subtitleFa ?? '');
      }
      if (b.imageUrl !== undefined || b.image_url !== undefined) {
        const imageUrl = String(b.imageUrl ?? b.image_url ?? '').trim();
        if (!imageUrl || !isSafeStoreUrlServer(imageUrl, { allowDataImage: true })) {
          res.status(400).json({ error: 'نشانی تصویر بنر معتبر نیست.' });
          return;
        }
        patch.image_url = imageUrl;
      }
      if (b.linkUrl !== undefined || b.link_url !== undefined) {
        const linkUrl = String(b.linkUrl ?? b.link_url ?? '').trim();
        if (!isSafeStoreUrlServer(linkUrl)) {
          res.status(400).json({ error: 'لینک هدف بنر معتبر نیست.' });
          return;
        }
        patch.link_url = linkUrl;
      }
      if (b.ctaLabel !== undefined || b.cta_label !== undefined) {
        patch.cta_label = String(b.ctaLabel ?? b.cta_label ?? '');
      }
      if (b.badgeText !== undefined || b.badge_text !== undefined) {
        patch.badge_text = String(b.badgeText ?? b.badge_text ?? '');
      }
      if (b.placement !== undefined) {
        const placement = String(b.placement).trim();
        if (!ALLOWED_BANNER_PLACEMENTS.has(placement)) {
          res.status(400).json({ error: 'جایگاه نمایش بنر نامعتبر است.' });
          return;
        }
        patch.placement = placement;
      }
      if (b.sortOrder !== undefined || b.sort_order !== undefined) {
        patch.sort_order = Math.max(0, Math.floor(Number(b.sortOrder ?? b.sort_order ?? 0)));
      }
      if (b.isActive !== undefined || b.is_active !== undefined) {
        patch.is_active = Boolean(b.isActive ?? b.is_active);
      }

      const { data, error } = await supabase
        .from('cms_banners')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;
      const banner = mapBannerRow(data);
      const banners = await listAllBanners();
      await logAction(req, 'cms.banner_update', 'cms_banner', id);
      res.json({ banner, banners });
    } catch (err) {
      next(err);
    }
  };
  router.patch('/banners/:id', updateStoreBannerHandler);
  router.put('/banners/:id', updateStoreBannerHandler);

  router.delete('/banners/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id || '').trim();
      const { error } = await supabase.from('cms_banners').delete().eq('id', id);
      if (error) throw error;
      const banners = await listAllBanners();
      await logAction(req, 'cms.banner_delete', 'cms_banner', id);
      res.json({ ok: true, id, banners });
    } catch (err) {
      next(err);
    }
  });

  // =========================================================================
  // 11. INVENTORY WAREHOUSE STOCK & STOCK MOVEMENTS (Resilient Handlers)
  // =========================================================================
  const VALID_MOVEMENT_TYPES = new Set([
    'opening_balance',
    'purchase_inflow',
    'order_sale',
    'customer_return',
    'transfer_out',
    'transfer_in',
    'inventory_adjustment',
  ]);

  const mapWarehouseStockRow = (
    row: any,
    whMap: Map<string, any>,
    variantMap: Map<string, any>,
    productMap: Map<string, any>
  ) => {
    const wh = whMap.get(String(row.warehouse_id || ''));
    const variant = variantMap.get(String(row.variant_id || ''));
    const productId = String(row.product_id || variant?.product_id || '');
    const product = productMap.get(productId);
    const onHand = Number(row.quantity_on_hand ?? 0);
    const reserved = Number(row.reserved_qty ?? 0);
    const available = Math.max(0, onHand - reserved);
    const minAlert = Math.max(0, Number(row.min_stock_alert ?? 3));
    return {
      id: String(row.id || ''),
      warehouseId: String(row.warehouse_id || ''),
      warehouseCode: String(wh?.code || row.warehouse_code || ''),
      warehouseNameFa: String(wh?.name_fa || row.warehouse_name_fa || ''),
      variantId: String(row.variant_id || ''),
      sku: String(variant?.sku || row.sku || ''),
      productId,
      productNameFa: product?.name_fa ? String(product.name_fa) : undefined,
      partNumber: variant?.part_number ? String(variant.part_number) : null,
      shelfLocation: row.shelf_location ? String(row.shelf_location) : null,
      quantityOnHand: onHand,
      reservedQty: reserved,
      availableQty: available,
      minStockAlert: minAlert,
      isLowStock: available <= minAlert,
      updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    };
  };

  const mapStockMovementRow = (
    row: any,
    whMap: Map<string, any>,
    variantMap: Map<string, any>,
    productMap: Map<string, any>
  ) => {
    const wh = whMap.get(String(row.warehouse_id || ''));
    const variant = variantMap.get(String(row.variant_id || ''));
    const productId = String(row.product_id || variant?.product_id || '');
    const product = productMap.get(productId);
    return {
      id: String(row.id || ''),
      warehouseId: String(row.warehouse_id || ''),
      warehouseCode: wh?.code ? String(wh.code) : undefined,
      warehouseNameFa: wh?.name_fa ? String(wh.name_fa) : undefined,
      variantId: String(row.variant_id || ''),
      sku: variant?.sku ? String(variant.sku) : undefined,
      productId: productId || undefined,
      productNameFa: product?.name_fa ? String(product.name_fa) : undefined,
      movementType: String(row.movement_type || 'inventory_adjustment'),
      quantityChange: Math.trunc(Number(row.quantity_change ?? 0)),
      balanceAfter:
        row.balance_after !== null && row.balance_after !== undefined
          ? Number(row.balance_after)
          : null,
      shelfLocation: row.shelf_location ? String(row.shelf_location) : null,
      minStockAlert:
        row.min_stock_alert !== null && row.min_stock_alert !== undefined
          ? Number(row.min_stock_alert)
          : null,
      referenceType: row.reference_type ? String(row.reference_type) : null,
      referenceId: row.reference_id ? String(row.reference_id) : null,
      noteFa: row.note_fa ? String(row.note_fa) : null,
      idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
      adminEmail: row.admin_email ? String(row.admin_email) : null,
      createdAt: String(row.created_at || new Date().toISOString()),
    };
  };

  const loadInventoryJoinMaps = async (warehouseIds: string[], variantIds: string[]) => {
    const cleanWhIds = Array.from(new Set(warehouseIds.filter(Boolean)));
    const cleanVarIds = Array.from(new Set(variantIds.filter(Boolean)));
    const [whRes, varRes] = await Promise.all([
      cleanWhIds.length > 0
        ? supabase.from('warehouses').select('id, code, name_fa').in('id', cleanWhIds)
        : Promise.resolve({ data: [] as any[] }),
      cleanVarIds.length > 0
        ? supabase.from('product_variants').select('id, product_id, sku, part_number').in('id', cleanVarIds)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const whMap = new Map<string, any>((whRes.data || []).map((w: any) => [String(w.id), w]));
    const variantMap = new Map<string, any>((varRes.data || []).map((v: any) => [String(v.id), v]));
    const productIds = Array.from(
      new Set((varRes.data || []).map((v: any) => String(v.product_id || '')).filter(Boolean))
    );
    const prodRes =
      productIds.length > 0
        ? await supabase.from('products').select('id, name_fa').in('id', productIds)
        : { data: [] as any[] };
    const productMap = new Map<string, any>((prodRes.data || []).map((p: any) => [String(p.id), p]));
    return { whMap, variantMap, productMap };
  };

  const applyStockMovementResilient = async (params: {
    warehouseId: string;
    variantId: string;
    movementType: string;
    quantityChange: number;
    shelfLocation?: string | null;
    minStockAlert?: number | null;
    referenceType?: string | null;
    referenceId?: string | null;
    noteFa?: string | null;
    idempotencyKey?: string | null;
    adminUserId?: string | null;
    adminEmail?: string | null;
  }) => {
    const cleanIdemp = params.idempotencyKey ? String(params.idempotencyKey).trim() : '';

    if (cleanIdemp) {
      const { data: existingMov } = await supabase
        .from('stock_movements')
        .select('*')
        .eq('idempotency_key', cleanIdemp)
        .maybeSingle();
      if (existingMov) {
        const { data: existingStock } = await supabase
          .from('warehouse_stock')
          .select('*')
          .eq('warehouse_id', params.warehouseId)
          .eq('variant_id', params.variantId)
          .maybeSingle();
        const maps = await loadInventoryJoinMaps([params.warehouseId], [params.variantId]);
        return {
          deduplicated: true,
          movement: mapStockMovementRow(existingMov, maps.whMap, maps.variantMap, maps.productMap),
          stock: existingStock
            ? mapWarehouseStockRow(existingStock, maps.whMap, maps.variantMap, maps.productMap)
            : {
                id: '',
                warehouseId: params.warehouseId,
                warehouseCode: '',
                warehouseNameFa: '',
                variantId: params.variantId,
                sku: '',
                productId: '',
                quantityOnHand: 0,
                reservedQty: 0,
                availableQty: 0,
                minStockAlert: 3,
                isLowStock: false,
              },
        };
      }
    }

    const [{ data: warehouse, error: whErr }, { data: variant, error: varErr }] = await Promise.all([
      supabase.from('warehouses').select('id, code, name_fa').eq('id', params.warehouseId).maybeSingle(),
      supabase
        .from('product_variants')
        .select('id, product_id, sku, part_number, available_stock')
        .eq('id', params.variantId)
        .maybeSingle(),
    ]);
    if (whErr) throw whErr;
    if (varErr) throw varErr;
    if (!warehouse) {
      return { errorStatus: 404, errorMessage: 'انبار انتخاب‌شده در پایگاه داده یافت نشد.' };
    }
    if (!variant) {
      return { errorStatus: 404, errorMessage: 'تنوع کالای انتخاب‌شده یافت نشد.' };
    }

    const productId = String(variant.product_id || '');
    const cleanShelf =
      params.shelfLocation && String(params.shelfLocation).trim() && String(params.shelfLocation).trim() !== 'null'
        ? String(params.shelfLocation).trim()
        : null;
    const cleanMinAlert =
      params.minStockAlert !== undefined &&
      params.minStockAlert !== null &&
      Number.isFinite(Number(params.minStockAlert))
        ? Math.max(0, Math.floor(Number(params.minStockAlert)))
        : undefined;

    const { data: existingStockRow, error: stockFetchErr } = await supabase
      .from('warehouse_stock')
      .select('*')
      .eq('warehouse_id', params.warehouseId)
      .eq('variant_id', params.variantId)
      .maybeSingle();
    if (stockFetchErr) throw stockFetchErr;

    const currentOnHand = Number(existingStockRow?.quantity_on_hand ?? 0);
    const reservedQty = Number(existingStockRow?.reserved_qty ?? 0);
    const nextOnHand = currentOnHand + params.quantityChange;
    if (nextOnHand < 0 || nextOnHand < reservedQty) {
      return {
        errorStatus: 409,
        errorMessage: `موجودی قابل فروش انبار کافی نیست (موجودی فعلی: ${currentOnHand}، رزروشده: ${reservedQty}).`,
      };
    }

    const nowIso = new Date().toISOString();
    let savedStockRow: any = null;
    if (existingStockRow) {
      const updatePayload: Record<string, unknown> = {
        quantity_on_hand: nextOnHand,
        updated_at: nowIso,
      };
      if (cleanShelf !== null) updatePayload.shelf_location = cleanShelf;
      if (cleanMinAlert !== undefined) updatePayload.min_stock_alert = cleanMinAlert;
      const { data: updatedStock, error: updateErr } = await supabase
        .from('warehouse_stock')
        .update(updatePayload)
        .eq('id', existingStockRow.id)
        .select('*')
        .single();
      if (updateErr) throw updateErr;
      savedStockRow = updatedStock;
    } else {
      const insertStockPayload: Record<string, unknown> = {
        warehouse_id: params.warehouseId,
        variant_id: params.variantId,
        product_id: productId || null,
        quantity_on_hand: nextOnHand,
        reserved_qty: 0,
        shelf_location: cleanShelf,
        min_stock_alert: cleanMinAlert ?? 3,
      };
      let insertRes = await supabase
        .from('warehouse_stock')
        .insert(insertStockPayload)
        .select('*')
        .single();
      if (
        insertRes.error &&
        /product_id|invalid input syntax|foreign key|violates|schema cache/i.test(
          insertRes.error.message || ''
        )
      ) {
        const { product_id: _omit, ...withoutProduct } = insertStockPayload;
        insertRes = await supabase
          .from('warehouse_stock')
          .insert(withoutProduct)
          .select('*')
          .single();
      }
      if (insertRes.error) throw insertRes.error;
      savedStockRow = insertRes.data;
    }

    const movementPayload: Record<string, unknown> = {
      warehouse_id: params.warehouseId,
      variant_id: params.variantId,
      product_id: productId || null,
      movement_type: params.movementType,
      quantity_change: params.quantityChange,
      balance_after: nextOnHand,
      ...(cleanShelf !== null ? { shelf_location: cleanShelf } : {}),
      ...(cleanMinAlert !== undefined ? { min_stock_alert: cleanMinAlert } : {}),
      reference_type: params.referenceType || null,
      reference_id: params.referenceId || null,
      note_fa: params.noteFa || null,
      idempotency_key: cleanIdemp || null,
      admin_email: params.adminEmail || null,
      created_by: params.adminUserId || null,
    };

    let movInsert = await supabase
      .from('stock_movements')
      .insert(movementPayload)
      .select('*')
      .single();

    if (
      movInsert.error &&
      /column .* does not exist|schema cache|foreign key|invalid input syntax|violates/i.test(
        movInsert.error.message || ''
      )
    ) {
      const minimalPayload: Record<string, unknown> = {
        warehouse_id: params.warehouseId,
        variant_id: params.variantId,
        movement_type: params.movementType,
        quantity_change: params.quantityChange,
        balance_after: nextOnHand,
        reference_type: params.referenceType || null,
        reference_id: params.referenceId || null,
        note_fa: params.noteFa || null,
        idempotency_key: cleanIdemp || null,
      };
      movInsert = await supabase
        .from('stock_movements')
        .insert(minimalPayload)
        .select('*')
        .single();
    }
    if (movInsert.error) throw movInsert.error;

    // Sync product_variants.available_stock & products.stock_count / in_stock (non-fatal if columns differ)
    try {
      const { data: variantStockRows } = await supabase
        .from('warehouse_stock')
        .select('quantity_on_hand, reserved_qty')
        .eq('variant_id', params.variantId);
      const totalVariantAvail = (variantStockRows || []).reduce(
        (sum: number, r: any) =>
          sum + Math.max(0, Number(r.quantity_on_hand ?? 0) - Number(r.reserved_qty ?? 0)),
        0
      );
      await supabase
        .from('product_variants')
        .update({ available_stock: totalVariantAvail, updated_at: nowIso })
        .eq('id', params.variantId);

      if (productId) {
        const { data: prodVariants } = await supabase
          .from('product_variants')
          .select('id, available_stock')
          .eq('product_id', productId);
        const totalProductStock = (prodVariants || []).reduce(
          (sum: number, pv: any) => sum + Math.max(0, Number(pv.available_stock ?? 0)),
          0
        );
        await supabase
          .from('products')
          .update({
            stock_count: totalProductStock,
            in_stock: totalProductStock > 0,
            updated_at: nowIso,
          })
          .eq('id', productId);
      }
    } catch {
      // Do not fail stock movement if aggregate sync encounters schema differences
    }

    const maps = await loadInventoryJoinMaps([params.warehouseId], [params.variantId]);
    return {
      deduplicated: false,
      movement: mapStockMovementRow(movInsert.data, maps.whMap, maps.variantMap, maps.productMap),
      stock: mapWarehouseStockRow(savedStockRow, maps.whMap, maps.variantMap, maps.productMap),
    };
  };

  router.get('/warehouse-stock', async (req: AuthenticatedRequest, res, next) => {
    try {
      const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId.trim() : '';
      const variantId = typeof req.query.variantId === 'string' ? req.query.variantId.trim() : '';
      const productId = typeof req.query.productId === 'string' ? req.query.productId.trim() : '';
      const lowStockOnly = req.query.lowStockOnly === 'true';

      let variantIdsFilter: string[] | null = null;
      if (productId) {
        const { data: prodVars } = await supabase
          .from('product_variants')
          .select('id')
          .eq('product_id', productId);
        variantIdsFilter = (prodVars || []).map((v: any) => String(v.id));
        if (variantIdsFilter.length === 0) {
          res.json({ stock: [], total: 0 });
          return;
        }
      }

      let query = supabase.from('warehouse_stock').select('*');
      if (warehouseId) query = query.eq('warehouse_id', warehouseId);
      if (variantId) query = query.eq('variant_id', variantId);
      if (variantIdsFilter) query = query.in('variant_id', variantIdsFilter);

      const { data: rows, error } = await query;
      if (error) throw error;
      const list = rows || [];
      const maps = await loadInventoryJoinMaps(
        list.map((r: any) => String(r.warehouse_id || '')),
        list.map((r: any) => String(r.variant_id || ''))
      );
      let mapped = list.map((r: any) =>
        mapWarehouseStockRow(r, maps.whMap, maps.variantMap, maps.productMap)
      );
      if (lowStockOnly) {
        mapped = mapped.filter((item) => item.isLowStock);
      }
      res.json({ stock: mapped, total: mapped.length });
    } catch (err) {
      next(err);
    }
  });

  router.get('/stock-movements', async (req: AuthenticatedRequest, res, next) => {
    try {
      const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId.trim() : '';
      const variantId = typeof req.query.variantId === 'string' ? req.query.variantId.trim() : '';
      const movementType =
        typeof req.query.movementType === 'string' ? req.query.movementType.trim() : '';
      const limit = Math.min(200, Math.max(1, Math.floor(Number(req.query.limit || 50))));

      let query = supabase
        .from('stock_movements')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (warehouseId) query = query.eq('warehouse_id', warehouseId);
      if (variantId) query = query.eq('variant_id', variantId);
      if (movementType && movementType !== 'all') query = query.eq('movement_type', movementType);

      const { data: rows, error } = await query;
      if (error) throw error;
      const list = rows || [];
      const maps = await loadInventoryJoinMaps(
        list.map((r: any) => String(r.warehouse_id || '')),
        list.map((r: any) => String(r.variant_id || ''))
      );
      const movements = list.map((r: any) =>
        mapStockMovementRow(r, maps.whMap, maps.variantMap, maps.productMap)
      );
      res.json({ movements, total: movements.length });
    } catch (err) {
      next(err);
    }
  });

  router.post('/stock-movements', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const warehouseId = String(b.warehouseId || b.warehouse_id || '').trim();
      const variantId = String(b.variantId || b.variant_id || '').trim();
      const movementType = String(b.movementType || b.movement_type || '').trim();
      const quantityChange = Math.trunc(Number(b.quantityChange ?? b.quantity_change));

      if (!warehouseId || !variantId) {
        res.status(400).json({ error: 'شناسه انبار (warehouseId) و تنوع کالا (variantId) الزامی است.' });
        return;
      }
      if (!VALID_MOVEMENT_TYPES.has(movementType)) {
        res.status(400).json({ error: 'نوع تراکنش انبار (movementType) معتبر نیست.' });
        return;
      }
      if (!Number.isFinite(quantityChange) || quantityChange === 0) {
        res.status(400).json({ error: 'مقدار تغییر موجودی (quantityChange) باید عدد صحیح غیرصفر باشد.' });
        return;
      }

      const outcome: any = await applyStockMovementResilient({
        warehouseId,
        variantId,
        movementType,
        quantityChange,
        shelfLocation:
          b.shelfLocation !== undefined && b.shelfLocation !== null ? String(b.shelfLocation).trim() : null,
        minStockAlert:
          b.minStockAlert !== undefined && b.minStockAlert !== null && Number.isFinite(Number(b.minStockAlert))
            ? Number(b.minStockAlert)
            : null,
        referenceType: b.referenceType ? String(b.referenceType).trim() : null,
        referenceId: b.referenceId ? String(b.referenceId).trim() : null,
        noteFa: b.noteFa ? String(b.noteFa).trim() : null,
        idempotencyKey: b.idempotencyKey ? String(b.idempotencyKey).trim() : null,
        adminUserId: req.authUser?.id ?? null,
        adminEmail: req.authUser?.email ?? null,
      });

      if (outcome.errorStatus) {
        res.status(outcome.errorStatus).json({ error: outcome.errorMessage });
        return;
      }

      if (!outcome.deduplicated) {
        await logAction(
          req,
          'inventory.stock_movement',
          'warehouse_stock',
          outcome.stock?.id || variantId,
          {
            warehouseId,
            variantId,
            movementType,
            quantityChange,
            balanceAfter: outcome.movement?.balanceAfter,
            idempotencyKey: outcome.movement?.idempotencyKey,
          }
        );
      }

      res.status(outcome.deduplicated ? 200 : 201).json(outcome);
    } catch (err) {
      next(err);
    }
  });

  router.post('/warehouse-transfers', async (req: AuthenticatedRequest, res, next) => {
    try {
      const b = req.body || {};
      const fromWarehouseId = String(b.fromWarehouseId || b.from_warehouse_id || '').trim();
      const toWarehouseId = String(b.toWarehouseId || b.to_warehouse_id || '').trim();
      const variantId = String(b.variantId || b.variant_id || '').trim();
      const quantity = Math.trunc(Number(b.quantity));
      const baseKey = b.idempotencyKey ? String(b.idempotencyKey).trim() : '';

      if (!fromWarehouseId || !toWarehouseId || !variantId) {
        res.status(400).json({ error: 'انبار مبدا، انبار مقصد و تنوع کالا الزامی است.' });
        return;
      }
      if (fromWarehouseId === toWarehouseId) {
        res.status(400).json({ error: 'انبار مبدا و مقصد نمی‌توانند یکسان باشند.' });
        return;
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        res.status(400).json({ error: 'تعداد انتقال باید عدد صحیح بزرگ‌تر از صفر باشد.' });
        return;
      }

      const outOutcome: any = await applyStockMovementResilient({
        warehouseId: fromWarehouseId,
        variantId,
        movementType: 'transfer_out',
        quantityChange: -quantity,
        referenceType: 'warehouse_transfer',
        referenceId: b.referenceId ? String(b.referenceId).trim() : null,
        noteFa: b.noteFa ? String(b.noteFa).trim() : 'انتقال بین انبارها (خروج از مبدا)',
        idempotencyKey: baseKey ? `${baseKey}:out` : null,
        adminUserId: req.authUser?.id ?? null,
        adminEmail: req.authUser?.email ?? null,
      });
      if (outOutcome.errorStatus) {
        res.status(outOutcome.errorStatus).json({ error: outOutcome.errorMessage });
        return;
      }

      const inOutcome: any = await applyStockMovementResilient({
        warehouseId: toWarehouseId,
        variantId,
        movementType: 'transfer_in',
        quantityChange: quantity,
        referenceType: 'warehouse_transfer',
        referenceId: b.referenceId ? String(b.referenceId).trim() : null,
        noteFa: b.noteFa ? String(b.noteFa).trim() : 'انتقال بین انبارها (ورود به مقصد)',
        idempotencyKey: baseKey ? `${baseKey}:in` : null,
        adminUserId: req.authUser?.id ?? null,
        adminEmail: req.authUser?.email ?? null,
      });
      if (inOutcome.errorStatus) {
        res.status(inOutcome.errorStatus).json({ error: inOutcome.errorMessage });
        return;
      }

      await logAction(req, 'inventory.warehouse_transfer', 'warehouse_stock', variantId, {
        fromWarehouseId,
        toWarehouseId,
        variantId,
        quantity,
      });

      res.status(201).json({
        outboundMovementId: outOutcome.movement?.id,
        inboundMovementId: inOutcome.movement?.id,
        fromBalanceAfter: outOutcome.movement?.balanceAfter,
        toBalanceAfter: inOutcome.movement?.balanceAfter,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
