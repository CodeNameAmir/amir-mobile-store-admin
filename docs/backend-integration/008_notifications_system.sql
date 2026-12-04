-- ============================================================================
-- Amir Mobile Store (AMS) — Migration 008:
-- Complete Notification & Multi-Channel Messaging System
-- (In-Site, SMS, Email, Web Push, User Preferences & Bulk Broadcast Logs)
-- Target: Shared Supabase PostgreSQL database (Storefront + Admin Panel)
-- Additive & idempotent (safe to re-run in Supabase SQL Editor).
-- ============================================================================

-- 1. User & Storefront Notifications (اعلان‌های درون‌سایتی و تاریخچه پیام‌ها)
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
  event_type text NOT NULL DEFAULT 'in_site',
  channel text NOT NULL DEFAULT 'in_site' CHECK (channel IN ('in_site', 'sms', 'email', 'push')),
  channels text[] NOT NULL DEFAULT ARRAY['in_site']::text[],
  title text NOT NULL,
  description text,
  link text,
  target_user_name text,
  target_email text,
  target_phone text,
  audience_scope text NOT NULL DEFAULT 'user' CHECK (audience_scope IN ('user', 'admin', 'broadcast')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_notifications
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS event_type text NOT NULL DEFAULT 'in_site',
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'in_site',
  ADD COLUMN IF NOT EXISTS channels text[] NOT NULL DEFAULT ARRAY['in_site']::text[],
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS link text,
  ADD COLUMN IF NOT EXISTS target_user_name text,
  ADD COLUMN IF NOT EXISTS target_email text,
  ADD COLUMN IF NOT EXISTS target_phone text,
  ADD COLUMN IF NOT EXISTS audience_scope text NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_read boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS read_at timestamptz,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_read_created
  ON public.user_notifications (user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_notifications_event_type
  ON public.user_notifications (event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_notifications_scope_created
  ON public.user_notifications (audience_scope, created_at DESC);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

-- 2. User Notification Preferences (تنظیمات ترجیحات دریافت اعلان)
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.app_users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  channels jsonb NOT NULL DEFAULT '{"inSite":true,"sms":true,"email":true,"push":true}'::jsonb,
  events jsonb NOT NULL DEFAULT '{}'::jsonb,
  quiet_hours_enabled boolean NOT NULL DEFAULT false,
  quiet_hours_start text NOT NULL DEFAULT '23:00',
  quiet_hours_end text NOT NULL DEFAULT '08:00',
  browser_push_subscribed boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS channels jsonb NOT NULL DEFAULT '{"inSite":true,"sms":true,"email":true,"push":true}'::jsonb,
  ADD COLUMN IF NOT EXISTS events jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS quiet_hours_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS quiet_hours_start text NOT NULL DEFAULT '23:00',
  ADD COLUMN IF NOT EXISTS quiet_hours_end text NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS browser_push_subscribed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

-- 3. Web Push Subscriptions (اشتراک‌های اعلان Push مرورگر)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
  endpoint text NOT NULL UNIQUE,
  keys jsonb NOT NULL DEFAULT '{}'::jsonb,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON public.push_subscriptions (user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- 4. Notification Dispatch & Bulk Broadcast Logs (گزارش ارسال پیام‌های فردی و گروهی)
CREATE TABLE IF NOT EXISTS public.notification_dispatch_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL DEFAULT 'in_site',
  channels text[] NOT NULL DEFAULT ARRAY['in_site']::text[],
  audience_mode text NOT NULL DEFAULT 'single' CHECK (audience_mode IN ('single', 'all_customers', 'selected_users', 'newsletter', 'custom_contacts')),
  title text NOT NULL,
  message text NOT NULL,
  recipient_count integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_dispatch_logs_created_at
  ON public.notification_dispatch_logs (created_at DESC);

ALTER TABLE public.notification_dispatch_logs ENABLE ROW LEVEL SECURITY;
