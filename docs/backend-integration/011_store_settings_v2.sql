-- =============================================================================
-- AMIR MOBILE STORE — SECTION 26 STORE SETTINGS, BANNERS & ORDER TAX (IDEMPOTENT)
-- Target: Supabase PostgreSQL (public.*)
-- Note: Review before applying in production. Statements are additive/idempotent.
-- =============================================================================

-- 1. Ensure public.store_settings exists & enforce RLS protecting admin_notification_settings
CREATE TABLE IF NOT EXISTS public.store_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read store_settings" ON public.store_settings;
DROP POLICY IF EXISTS "Anyone can read store settings" ON public.store_settings;
DROP POLICY IF EXISTS "Anon read public store_settings" ON public.store_settings;

-- CRITICAL: Never allow anon role to read 'admin_notification_settings'
CREATE POLICY "Anon read public store_settings"
  ON public.store_settings
  FOR SELECT
  TO anon, authenticated
  USING (key <> 'admin_notification_settings');

-- 2. Extend public.cms_banners for Section 26 CTA/Badge fields & active-only anon RLS
CREATE TABLE IF NOT EXISTS public.cms_banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title_fa text NOT NULL,
  subtitle_fa text,
  image_url text NOT NULL,
  link_url text,
  cta_label text DEFAULT '',
  badge_text text DEFAULT '',
  placement text NOT NULL DEFAULT 'home_middle',
  sort_order integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  starts_at timestamp with time zone,
  ends_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.cms_banners
  ADD COLUMN IF NOT EXISTS cta_label text DEFAULT '',
  ADD COLUMN IF NOT EXISTS badge_text text DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_cms_banners_placement_active
  ON public.cms_banners (placement, is_active, sort_order);

ALTER TABLE public.cms_banners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anon read active cms_banners" ON public.cms_banners;
CREATE POLICY "Anon read active cms_banners"
  ON public.cms_banners
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- 3. Seed/ensure Section 26 standard shipping methods (tehran_courier, tipax, pishtaz)
INSERT INTO public.shipping_methods (
  code,
  name_fa,
  carrier,
  description_fa,
  base_cost_toman,
  free_above_toman,
  estimated_days,
  supported_cities,
  is_express,
  is_active,
  sort_order
)
SELECT
  v.code,
  v.name_fa,
  v.carrier,
  v.description_fa,
  v.base_cost_toman,
  v.free_above_toman,
  v.estimated_days,
  v.supported_cities,
  v.is_express,
  true,
  v.sort_order
FROM (
  VALUES
    (
      'tehran_courier',
      'پیک اکسپرس اختصاصی تهران',
      'amir_courier',
      'تحویل سریع همان‌روز با هماهنگی تلفنی در مناطق ۲۲ گانه تهران',
      120000::bigint,
      10000000::bigint,
      'تحویل همان‌روز (۳ تا ۶ ساعت)',
      '["تهران"]'::jsonb,
      true,
      1
    ),
    (
      'tipax',
      'ارسال سریع تیپاکس',
      'tipax',
      'تحویل درب منزل ویژه مراکز استان‌ها و شهرهای بزرگ با بیمه کامل',
      145000::bigint,
      15000000::bigint,
      '۱ تا ۲ روز کاری',
      '[]'::jsonb,
      false,
      2
    ),
    (
      'pishtaz',
      'پست پیشتاز سراسر کشور',
      'post_pishtaz',
      'ارسال بیمه‌شده به تمام شهرها و روستاهای ایران با کد رهگیری پستی',
      85000::bigint,
      5000000::bigint,
      '۲ تا ۴ روز کاری',
      '[]'::jsonb,
      false,
      3
    )
) AS v(
  code,
  name_fa,
  carrier,
  description_fa,
  base_cost_toman,
  free_above_toman,
  estimated_days,
  supported_cities,
  is_express,
  sort_order
)
WHERE NOT EXISTS (
  SELECT 1 FROM public.shipping_methods sm WHERE sm.code = v.code
);

-- 4. Orders tax_amount column for recording calculated order tax (Toman)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS tax_amount bigint NOT NULL DEFAULT 0;
