-- =============================================================================
-- AMIR MOBILE STORE — Migration 012: Inventory Stock Movements & Warehouse Stock Fix
-- Fixes HTTP 500 errors on POST /api/admin/stock-movements and POST /api/admin/warehouse-transfers
-- Safe to run multiple times (idempotent & additive) in Supabase Dashboard -> SQL Editor.
-- =============================================================================

-- 1. Ensure product_variants has available_stock column for fast catalog/admin reads
ALTER TABLE IF EXISTS public.product_variants
  ADD COLUMN IF NOT EXISTS available_stock integer NOT NULL DEFAULT 0;

-- 2. Ensure warehouses table & required columns exist
CREATE TABLE IF NOT EXISTS public.warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name_fa text NOT NULL,
  city text NOT NULL DEFAULT 'تهران',
  address_fa text NOT NULL DEFAULT '',
  postal_code text,
  phone text,
  manager_name text,
  is_central boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Ensure warehouse_stock table & all columns/constraints exist
CREATE TABLE IF NOT EXISTS public.warehouse_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  product_id text,
  shelf_location text,
  quantity_on_hand integer NOT NULL DEFAULT 0,
  reserved_qty integer NOT NULL DEFAULT 0,
  min_stock_alert integer NOT NULL DEFAULT 3,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.warehouse_stock
  ADD COLUMN IF NOT EXISTS product_id text,
  ADD COLUMN IF NOT EXISTS shelf_location text,
  ADD COLUMN IF NOT EXISTS quantity_on_hand integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reserved_qty integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS min_stock_alert integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Backfill product_id on warehouse_stock only when compatible with column type
DO $$
DECLARE
  v_ws_type text;
BEGIN
  SELECT data_type INTO v_ws_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'warehouse_stock' AND column_name = 'product_id';

  IF v_ws_type IN ('text', 'character varying') THEN
    UPDATE public.warehouse_stock ws
    SET product_id = pv.product_id::text
    FROM public.product_variants pv
    WHERE ws.variant_id = pv.id
      AND (ws.product_id IS NULL OR btrim(ws.product_id::text) = '');
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- Ensure UNIQUE (warehouse_id, variant_id) exists for ON CONFLICT upserts
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'warehouse_stock'
      AND c.contype IN ('u', 'p')
      AND pg_get_constraintdef(c.oid) ILIKE '%warehouse_id%variant_id%'
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_warehouse_stock_wh_variant_unique
      ON public.warehouse_stock (warehouse_id, variant_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_warehouse_stock_variant_id
  ON public.warehouse_stock (variant_id);

CREATE INDEX IF NOT EXISTS idx_warehouse_stock_product_id
  ON public.warehouse_stock (product_id);

ALTER TABLE public.warehouse_stock ENABLE ROW LEVEL SECURITY;

-- 4. Ensure stock_movements table & all columns/constraints exist
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  product_id text,
  movement_type text NOT NULL,
  quantity_change integer NOT NULL,
  balance_after integer NOT NULL DEFAULT 0,
  shelf_location text,
  min_stock_alert integer,
  reference_type text,
  reference_id text,
  note_fa text,
  idempotency_key text,
  admin_email text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stock_movements
  ADD COLUMN IF NOT EXISTS product_id text,
  ADD COLUMN IF NOT EXISTS balance_after integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shelf_location text,
  ADD COLUMN IF NOT EXISTS min_stock_alert integer,
  ADD COLUMN IF NOT EXISTS reference_type text,
  ADD COLUMN IF NOT EXISTS reference_id text,
  ADD COLUMN IF NOT EXISTS note_fa text,
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS admin_email text,
  ADD COLUMN IF NOT EXISTS created_by uuid,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.stock_movements
  DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;

ALTER TABLE public.stock_movements
  ADD CONSTRAINT stock_movements_movement_type_check
  CHECK (
    movement_type IN (
      'opening_balance',
      'purchase_inflow',
      'order_sale',
      'customer_return',
      'transfer_out',
      'transfer_in',
      'inventory_adjustment'
    )
  );

-- Drop restrictive NOT NULL constraints & stale auth.users FKs (admin.id comes from public.app_users)
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (
        (table_name = 'warehouse_stock' AND column_name IN ('product_id', 'shelf_location'))
        OR (
          table_name = 'stock_movements'
          AND column_name IN (
            'product_id', 'shelf_location', 'min_stock_alert',
            'reference_type', 'reference_id', 'note_fa',
            'idempotency_key', 'admin_email', 'created_by'
          )
        )
      )
      AND is_nullable = 'NO'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', r.table_name, r.column_name);
  END LOOP;

  -- Drop any FK on stock_movements.created_by (e.g. referencing auth.users instead of app_users)
  FOR r IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'stock_movements'
      AND c.contype = 'f'
      AND pg_get_constraintdef(c.oid) ILIKE '%created_by%'
  LOOP
    EXECUTE format('ALTER TABLE public.stock_movements DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_movements_idempotency_unique
  ON public.stock_movements (idempotency_key)
  WHERE idempotency_key IS NOT NULL AND btrim(idempotency_key) <> '';

CREATE INDEX IF NOT EXISTS idx_stock_movements_variant_created
  ON public.stock_movements (variant_id, created_at DESC);

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- 5. Safe, type-resilient auto-populate trigger for product_id (never fails inserts)
CREATE OR REPLACE FUNCTION public.ams_fill_inventory_product_id()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_prod_id text;
  v_col_type text;
BEGIN
  IF NEW.product_id IS NULL OR btrim(NEW.product_id::text) = '' THEN
    SELECT pv.product_id::text
    INTO v_prod_id
    FROM public.product_variants pv
    WHERE pv.id = NEW.variant_id
    LIMIT 1;

    IF v_prod_id IS NOT NULL AND btrim(v_prod_id) <> '' THEN
      SELECT data_type INTO v_col_type
      FROM information_schema.columns
      WHERE table_schema = TG_TABLE_SCHEMA
        AND table_name = TG_TABLE_NAME
        AND column_name = 'product_id';

      IF v_col_type = 'uuid' THEN
        IF v_prod_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
          NEW.product_id := v_prod_id::uuid;
        END IF;
      ELSE
        NEW.product_id := v_prod_id;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_warehouse_stock_fill_product_id ON public.warehouse_stock;
CREATE TRIGGER trg_warehouse_stock_fill_product_id
  BEFORE INSERT OR UPDATE ON public.warehouse_stock
  FOR EACH ROW
  EXECUTE FUNCTION public.ams_fill_inventory_product_id();

DROP TRIGGER IF EXISTS trg_stock_movements_fill_product_id ON public.stock_movements;
CREATE TRIGGER trg_stock_movements_fill_product_id
  BEFORE INSERT ON public.stock_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.ams_fill_inventory_product_id();

-- 6. Hardened atomic stock movement RPC (type-safe & syncs variant/product totals)
CREATE OR REPLACE FUNCTION public.ams_apply_stock_movement(
  p_warehouse_id uuid,
  p_variant_id uuid,
  p_movement_type text,
  p_quantity_change integer,
  p_shelf_location text DEFAULT NULL,
  p_min_stock_alert integer DEFAULT NULL,
  p_reference_type text DEFAULT NULL,
  p_reference_id text DEFAULT NULL,
  p_note_fa text DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL,
  p_admin_email text DEFAULT NULL
) RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.stock_movements;
  v_stock public.warehouse_stock;
  v_product_id text;
  v_new_qty integer;
  v_variant_avail integer;
  v_product_stock integer;
  v_movement public.stock_movements;
BEGIN
  IF p_quantity_change = 0 THEN
    RAISE EXCEPTION 'تغییر تعداد تراکنش نمی‌تواند صفر باشد.';
  END IF;

  IF p_idempotency_key IS NOT NULL AND btrim(p_idempotency_key) <> '' THEN
    SELECT * INTO v_existing
    FROM public.stock_movements
    WHERE idempotency_key = p_idempotency_key
    LIMIT 1;
    IF FOUND THEN
      RETURN v_existing;
    END IF;
  END IF;

  SELECT pv.product_id::text INTO v_product_id
  FROM public.product_variants pv
  WHERE pv.id = p_variant_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'تنوع کالا یافت نشد.' USING errcode = 'P0002';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.warehouses w WHERE w.id = p_warehouse_id) THEN
    RAISE EXCEPTION 'انبار انتخاب‌شده یافت نشد.' USING errcode = 'P0002';
  END IF;

  -- Omit product_id here so trigger trg_warehouse_stock_fill_product_id handles uuid/text safely
  INSERT INTO public.warehouse_stock (
    warehouse_id, variant_id, quantity_on_hand, reserved_qty, shelf_location, min_stock_alert
  ) VALUES (
    p_warehouse_id,
    p_variant_id,
    0,
    0,
    NULLIF(btrim(coalesce(p_shelf_location, '')), ''),
    coalesce(p_min_stock_alert, 3)
  )
  ON CONFLICT (warehouse_id, variant_id) DO NOTHING;

  SELECT * INTO v_stock
  FROM public.warehouse_stock
  WHERE warehouse_id = p_warehouse_id AND variant_id = p_variant_id
  FOR UPDATE;

  v_new_qty := v_stock.quantity_on_hand + p_quantity_change;
  IF v_new_qty < v_stock.reserved_qty OR v_new_qty < 0 THEN
    RAISE EXCEPTION 'موجودی قابل فروش انبار کافی نیست (موجودی فعلی: %، رزروشده: %).', v_stock.quantity_on_hand, v_stock.reserved_qty
      USING errcode = 'P0001';
  END IF;

  UPDATE public.warehouse_stock
  SET quantity_on_hand = v_new_qty,
      shelf_location = coalesce(NULLIF(btrim(coalesce(p_shelf_location, '')), ''), shelf_location),
      min_stock_alert = coalesce(p_min_stock_alert, min_stock_alert),
      updated_at = now()
  WHERE id = v_stock.id;

  -- Omit product_id here so trigger trg_stock_movements_fill_product_id handles uuid/text safely
  INSERT INTO public.stock_movements (
    warehouse_id, variant_id, movement_type, quantity_change, balance_after,
    shelf_location, min_stock_alert, reference_type, reference_id, note_fa, idempotency_key, admin_email
  ) VALUES (
    p_warehouse_id,
    p_variant_id,
    p_movement_type,
    p_quantity_change,
    v_new_qty,
    NULLIF(btrim(coalesce(p_shelf_location, '')), ''),
    p_min_stock_alert,
    p_reference_type,
    p_reference_id,
    p_note_fa,
    NULLIF(btrim(coalesce(p_idempotency_key, '')), ''),
    p_admin_email
  )
  RETURNING * INTO v_movement;

  BEGIN
    SELECT coalesce(sum(greatest(0, ws.quantity_on_hand - ws.reserved_qty)), 0)::integer
    INTO v_variant_avail
    FROM public.warehouse_stock ws
    WHERE ws.variant_id = p_variant_id;

    UPDATE public.product_variants
    SET available_stock = v_variant_avail,
        updated_at = now()
    WHERE id = p_variant_id;

    IF v_product_id IS NOT NULL AND btrim(v_product_id) <> '' THEN
      SELECT coalesce(sum(greatest(0, pv.available_stock)), 0)::integer
      INTO v_product_stock
      FROM public.product_variants pv
      WHERE pv.product_id::text = v_product_id;

      UPDATE public.products
      SET stock_count = v_product_stock,
          in_stock = (v_product_stock > 0),
          updated_at = now()
      WHERE id::text = v_product_id;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN v_movement;
END;
$$;

GRANT EXECUTE ON FUNCTION public.ams_apply_stock_movement(
  uuid, uuid, text, integer, text, integer, text, text, text, text, text
) TO service_role;

NOTIFY pgrst, 'reload schema';
