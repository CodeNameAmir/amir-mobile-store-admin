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
