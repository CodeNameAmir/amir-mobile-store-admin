-- 009_seo_and_brand_metadata.sql
-- Optional SEO, Open Graph, Twitter Card, Image Alt, and Brand Page columns for Storefront & Admin Panel

ALTER TABLE IF EXISTS public.products
  ADD COLUMN IF NOT EXISTS canonical_url TEXT,
  ADD COLUMN IF NOT EXISTS image_alt TEXT,
  ADD COLUMN IF NOT EXISTS image_alts JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS og_title TEXT,
  ADD COLUMN IF NOT EXISTS og_description TEXT,
  ADD COLUMN IF NOT EXISTS og_image TEXT,
  ADD COLUMN IF NOT EXISTS twitter_title TEXT,
  ADD COLUMN IF NOT EXISTS twitter_description TEXT,
  ADD COLUMN IF NOT EXISTS seo_content_fa TEXT,
  ADD COLUMN IF NOT EXISTS no_index BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE IF EXISTS public.categories
  ADD COLUMN IF NOT EXISTS image_alt TEXT,
  ADD COLUMN IF NOT EXISTS canonical_url TEXT,
  ADD COLUMN IF NOT EXISTS seo_content_fa TEXT,
  ADD COLUMN IF NOT EXISTS no_index BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE IF EXISTS public.brands
  ADD COLUMN IF NOT EXISTS logo_alt TEXT,
  ADD COLUMN IF NOT EXISTS description_fa TEXT,
  ADD COLUMN IF NOT EXISTS seo_title TEXT,
  ADD COLUMN IF NOT EXISTS seo_description TEXT,
  ADD COLUMN IF NOT EXISTS canonical_url TEXT,
  ADD COLUMN IF NOT EXISTS seo_content_fa TEXT,
  ADD COLUMN IF NOT EXISTS no_index BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE IF EXISTS public.blog_posts
  ADD COLUMN IF NOT EXISTS cover_image_alt TEXT,
  ADD COLUMN IF NOT EXISTS canonical_url TEXT;

-- Global SEO Config & Redirects are stored in public.store_settings under keys:
-- 'seo_global_config' and 'seo_redirects'
