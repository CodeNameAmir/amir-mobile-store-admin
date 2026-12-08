-- ============================================================================
-- Amir Mobile Store (AMS) — Migration 010:
-- Product-Specific Discount Coupons (کد تخفیف مخصوص یک یا چند کالا)
-- Target: Shared Supabase PostgreSQL database (Storefront + Admin Panel)
-- Additive & idempotent (safe to re-run in Supabase SQL Editor).
-- ============================================================================

ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS allowed_product_ids text[] NOT NULL DEFAULT '{}'::text[];

CREATE INDEX IF NOT EXISTS idx_coupons_allowed_product_ids
  ON public.coupons USING gin (allowed_product_ids);

COMMENT ON COLUMN public.coupons.allowed_product_ids IS
  'Optional list of product IDs this coupon applies to. Empty array means valid for all products.';

-- Server-side / RPC per-product coupon evaluation helper.
-- Enforces that product-specific coupons (allowed_product_ids) ONLY discount matching items,
-- never non-eligible products in the same cart.
CREATE OR REPLACE FUNCTION public.ams_calculate_coupon_discount(
  p_code text,
  p_user_id uuid DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb
)
RETURNS TABLE (
  valid boolean,
  error_message text,
  cart_subtotal bigint,
  eligible_subtotal bigint,
  discount_amount bigint,
  is_product_restricted boolean,
  matched_product_ids text[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coupon record;
  v_now timestamptz := now();
  v_allowed_products text[];
  v_allowed_users text[];
  v_is_restricted boolean := false;
  v_cart_subtotal bigint := 0;
  v_eligible_subtotal bigint := 0;
  v_matched_ids text[] := '{}'::text[];
  v_item jsonb;
  v_pid text;
  v_slug text;
  v_resolved_pid text;
  v_qty integer;
  v_unit_price bigint;
  v_line_total bigint;
  v_line_eligible boolean;
  v_discount bigint := 0;
  v_prior_orders integer := 0;
  v_user_uses integer := 0;
BEGIN
  SELECT *
  INTO v_coupon
  FROM public.coupons
  WHERE upper(trim(code)) = upper(trim(coalesce(p_code, '')))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'کد تخفیف واردشده معتبر نیست.', 0::bigint, 0::bigint, 0::bigint, false, '{}'::text[];
    RETURN;
  END IF;

  v_allowed_products := coalesce(v_coupon.allowed_product_ids, '{}'::text[]);
  v_is_restricted := coalesce(array_length(v_allowed_products, 1), 0) > 0;
  v_allowed_users := coalesce(v_coupon.allowed_user_ids, '{}'::text[]);

  -- Compute cart subtotal and eligible subtotal (strictly per-product when restricted)
  FOR v_item IN SELECT * FROM jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  LOOP
    v_pid := trim(coalesce(v_item->>'productId', v_item->>'product_id', v_item->>'id', ''));
    v_slug := trim(coalesce(v_item->>'slug', ''));
    v_qty := greatest(1, coalesce((v_item->>'qty')::integer, (v_item->>'quantity')::integer, 1));
    v_unit_price := greatest(0, coalesce((v_item->>'unitPrice')::bigint, (v_item->>'unit_price')::bigint, (v_item->>'price')::bigint, 0));
    v_line_total := v_unit_price * v_qty;
    v_cart_subtotal := v_cart_subtotal + v_line_total;

    IF NOT v_is_restricted THEN
      v_line_eligible := true;
    ELSE
      v_resolved_pid := NULL;
      IF v_pid <> '' AND EXISTS (SELECT 1 FROM unnest(v_allowed_products) ap WHERE lower(trim(ap)) = lower(v_pid)) THEN
        v_resolved_pid := v_pid;
      ELSIF v_slug <> '' AND EXISTS (SELECT 1 FROM unnest(v_allowed_products) ap WHERE lower(trim(ap)) = lower(v_slug)) THEN
        v_resolved_pid := v_slug;
      ELSE
        SELECT p.id INTO v_resolved_pid
        FROM public.products p
        WHERE (lower(p.id) = lower(v_pid) OR (v_slug <> '' AND lower(p.slug) = lower(v_slug)))
          AND EXISTS (
            SELECT 1 FROM unnest(v_allowed_products) ap
            WHERE lower(trim(ap)) = lower(p.id) OR lower(trim(ap)) = lower(p.slug)
          )
        LIMIT 1;
      END IF;
      v_line_eligible := v_resolved_pid IS NOT NULL;
    END IF;

    IF v_line_eligible THEN
      v_eligible_subtotal := v_eligible_subtotal + v_line_total;
      IF v_pid <> '' AND NOT (v_pid = ANY(v_matched_ids)) THEN
        v_matched_ids := array_append(v_matched_ids, v_pid);
      END IF;
    END IF;
  END LOOP;

  IF NOT coalesce(v_coupon.is_active, false) THEN
    RETURN QUERY SELECT false, 'این کد تخفیف غیرفعال است.', v_cart_subtotal, 0::bigint, 0::bigint, v_is_restricted, '{}'::text[];
    RETURN;
  END IF;

  IF v_coupon.starts_at IS NOT NULL AND v_now < v_coupon.starts_at THEN
    RETURN QUERY SELECT false, 'زمان شروع اعتبار این کد تخفیف هنوز نرسیده است.', v_cart_subtotal, 0::bigint, 0::bigint, v_is_restricted, '{}'::text[];
    RETURN;
  END IF;

  IF v_coupon.expires_at IS NOT NULL AND v_now > v_coupon.expires_at THEN
    RETURN QUERY SELECT false, 'مهلت استفاده از این کد تخفیف به پایان رسیده است.', v_cart_subtotal, 0::bigint, 0::bigint, v_is_restricted, '{}'::text[];
    RETURN;
  END IF;

  IF v_coupon.usage_limit IS NOT NULL AND v_coupon.usage_limit > 0 AND coalesce(v_coupon.used_count, 0) >= v_coupon.usage_limit THEN
    RETURN QUERY SELECT false, 'سقف مجاز استفاده از این کد تخفیف تکمیل شده است.', v_cart_subtotal, 0::bigint, 0::bigint, v_is_restricted, '{}'::text[];
    RETURN;
  END IF;

  IF coalesce(array_length(v_allowed_users, 1), 0) > 0 THEN
    IF p_user_id IS NULL OR NOT (p_user_id::text = ANY(v_allowed_users)) THEN
      RETURN QUERY SELECT false, 'این کد تخفیف برای حساب کاربری شما مجاز نیست.', v_cart_subtotal, 0::bigint, 0::bigint, v_is_restricted, '{}'::text[];
      RETURN;
    END IF;
  END IF;

  IF coalesce(v_coupon.first_purchase_only, false) THEN
    IF p_user_id IS NULL THEN
      RETURN QUERY SELECT false, 'این کد تخفیف ویژه اولین خرید است؛ ابتدا وارد حساب کاربری شوید.', v_cart_subtotal, 0::bigint, 0::bigint, v_is_restricted, '{}'::text[];
      RETURN;
    END IF;
    SELECT count(*) INTO v_prior_orders
    FROM public.orders o
    WHERE o.user_id = p_user_id AND o.status NOT IN ('cancelled', 'expired', 'failed');
    IF v_prior_orders > 0 THEN
      RETURN QUERY SELECT false, 'این کد تخفیف فقط برای اولین خرید معتبر است.', v_cart_subtotal, 0::bigint, 0::bigint, v_is_restricted, '{}'::text[];
      RETURN;
    END IF;
  END IF;

  IF v_coupon.per_user_limit IS NOT NULL AND v_coupon.per_user_limit > 0 AND p_user_id IS NOT NULL THEN
    SELECT count(*) INTO v_user_uses
    FROM public.coupon_redemptions cr
    WHERE upper(cr.coupon_code) = upper(v_coupon.code) AND cr.user_id = p_user_id;
    IF v_user_uses >= v_coupon.per_user_limit THEN
      RETURN QUERY SELECT false, 'سقف استفاده شما از این کد تخفیف تکمیل شده است.', v_cart_subtotal, 0::bigint, 0::bigint, v_is_restricted, '{}'::text[];
      RETURN;
    END IF;
  END IF;

  IF v_is_restricted AND v_eligible_subtotal <= 0 THEN
    RETURN QUERY SELECT false, 'این کد تخفیف فقط برای محصولات منتخب معتبر است و هیچ‌کدام در سبد خرید شما نیستند.', v_cart_subtotal, 0::bigint, 0::bigint, true, '{}'::text[];
    RETURN;
  END IF;

  IF coalesce(v_coupon.min_order_amount, 0) > 0 AND v_cart_subtotal < v_coupon.min_order_amount THEN
    RETURN QUERY SELECT false, 'مبلغ سبد خرید به حداقل نصاب لازم برای این کد تخفیف نرسیده است.', v_cart_subtotal, v_eligible_subtotal, 0::bigint, v_is_restricted, v_matched_ids;
    RETURN;
  END IF;

  IF v_coupon.discount_type = 'percent' THEN
    v_discount := round((v_eligible_subtotal * greatest(0, least(100, coalesce(v_coupon.discount_value, 0)))) / 100.0)::bigint;
    IF v_coupon.max_discount IS NOT NULL AND v_coupon.max_discount > 0 THEN
      v_discount := least(v_discount, v_coupon.max_discount::bigint);
    END IF;
  ELSE
    v_discount := greatest(0, coalesce(v_coupon.discount_value, 0)::bigint);
  END IF;

  v_discount := greatest(0::bigint, least(v_discount, v_eligible_subtotal));

  RETURN QUERY SELECT true, NULL::text, v_cart_subtotal, v_eligible_subtotal, v_discount, v_is_restricted, v_matched_ids;
END;
$$;
