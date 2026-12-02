-- ============================================================================
-- Amir Mobile Store (AMS) — Migration 007 (Phase 5):
-- Coupon Targeting (First Purchase + Specific Users), Back-in-Stock Alerts,
-- and Customer/Q&A Schema Hardening
-- Target: Shared Supabase PostgreSQL database (Storefront + Admin Panel)
-- Additive & idempotent (safe to re-run in Supabase SQL Editor).
-- ============================================================================

-- 1. Ensure customer moderation columns exist on public.app_users
ALTER TABLE public.app_users
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_blocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS internal_note text;

CREATE INDEX IF NOT EXISTS idx_app_users_active_blocked
  ON public.app_users (is_active, is_blocked);

-- 2. Coupon Targeting: first-purchase-only and specific allowed user IDs
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS first_purchase_only boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS allowed_user_ids text[] NOT NULL DEFAULT '{}'::text[];

CREATE INDEX IF NOT EXISTS idx_coupons_first_purchase
  ON public.coupons (first_purchase_only);

CREATE INDEX IF NOT EXISTS idx_coupons_allowed_user_ids
  ON public.coupons USING gin (allowed_user_ids);

-- 3. Ensure Product Q&A table & columns exist cleanly (fixes GET /api/admin/questions 500)
CREATE TABLE IF NOT EXISTS public.product_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id text NOT NULL,
  author_name text NOT NULL,
  author_user_id uuid,
  question text NOT NULL,
  answer text,
  is_published boolean NOT NULL DEFAULT false,
  answered_by text,
  answered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.product_questions
  ADD COLUMN IF NOT EXISTS author_user_id uuid,
  ADD COLUMN IF NOT EXISTS answer text,
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS answered_by text,
  ADD COLUMN IF NOT EXISTS answered_at timestamptz,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_product_questions_created_at
  ON public.product_questions (created_at DESC);

-- 4. Back-in-Stock Notifications (اطلاع‌رسانی موجود شدن محصول)
CREATE TABLE IF NOT EXISTS public.product_stock_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id text NOT NULL,
  variant_id text,
  variant_label text,
  user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
  customer_name text,
  email text,
  phone text,
  channel text NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'sms', 'both')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'notified', 'cancelled')),
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.product_stock_notifications
  ADD COLUMN IF NOT EXISTS variant_id text,
  ADD COLUMN IF NOT EXISTS variant_label text,
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_name text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'email',
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS notified_at timestamptz,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_stock_notifications_product_status
  ON public.product_stock_notifications (product_id, status);

CREATE INDEX IF NOT EXISTS idx_stock_notifications_created_at
  ON public.product_stock_notifications (created_at DESC);

ALTER TABLE public.product_stock_notifications ENABLE ROW LEVEL SECURITY;
