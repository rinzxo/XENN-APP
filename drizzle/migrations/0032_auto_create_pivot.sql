-- Auto Create pivot: allow Rp0 free-tool products, atomic dispense_free_account RPC,
-- daily AM Free User quota (10/day WIB reset), seed 9 manual-stock apps, and Lifetime promo Rp300k -> Rp150k.

-- 1. Allow price = 0 on products (free Auto Create tools)
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_price_check;
ALTER TABLE public.products ADD CONSTRAINT products_price_check CHECK (price >= 0);

-- 2. Atomic stock dispense for active official subscribers (no checkout, instant delivery)
CREATE OR REPLACE FUNCTION public.dispense_free_account(
  _customer uuid,
  _product uuid,
  _order_code text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  p public.products;
  s_id uuid;
  o_id uuid;
  li_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.reseller_memberships
    WHERE customer_id = _customer
      AND status = 'active'
      AND source <> 'trial'
      AND (expires_at IS NULL OR expires_at > now())
  ) THEN
    RAISE EXCEPTION 'NOT_RESELLER';
  END IF;

  SELECT * INTO p FROM public.products
  WHERE id = _product AND archived_at IS NULL
  FOR SHARE;
  IF NOT FOUND OR NOT p.is_active THEN
    RAISE EXCEPTION 'PRODUCT_NOT_FOUND';
  END IF;

  SELECT id INTO s_id
  FROM public.product_stock
  WHERE product_id = _product AND status = 'available'
  ORDER BY created_at, id
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'OUT_OF_STOCK';
  END IF;

  INSERT INTO public.orders(
    order_code, customer_id, order_type, product_id, product_name_snapshot,
    duration_snapshot, logo_snapshot, price_snapshot, unit_price_snapshot,
    quantity, reserved_stock_id, provider, provider_amount,
    payment_status, fulfillment_status, paid_at
  )
  VALUES(
    _order_code, _customer, 'product', p.id,
    p.name || CASE WHEN p.package_label <> '' THEN ' (' || p.package_label || ')' ELSE '' END,
    p.duration_label, p.logo_url, 0, 0,
    1, s_id, 'auto_create', 0,
    'paid', 'delivered', now()
  )
  RETURNING id INTO o_id;

  INSERT INTO public.order_stock_items(order_id, product_stock_id, unit_index)
  VALUES (o_id, s_id, 1);

  UPDATE public.product_stock
  SET status = 'sold',
      sold_order_id = o_id,
      reserved_order_id = o_id,
      reserved_until = NULL,
      updated_at = now()
  WHERE id = s_id;

  INSERT INTO public.library_items(
    customer_id, order_id, item_type, product_id, product_stock_id,
    product_name_snapshot, duration_snapshot, logo_snapshot
  )
  VALUES (
    _customer, o_id, 'product', p.id, s_id,
    p.name, p.duration_label, p.logo_url
  )
  RETURNING id INTO li_id;

  RETURN json_build_object(
    'order_id', o_id,
    'library_item_id', li_id,
    'product_stock_id', s_id,
    'order_code', _order_code,
    'product_name', p.name,
    'duration', p.duration_label,
    'logo', p.logo_url
  );
END
$function$;

REVOKE EXECUTE ON FUNCTION public.dispense_free_account(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispense_free_account(uuid, uuid, text) TO service_role;

-- 3. Daily Free User quota tracking for Alight Motion Auto Create (10/day, reset 00:00 WIB)
CREATE TABLE IF NOT EXISTS public.am_free_daily_usage (
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  usage_date date NOT NULL,
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, usage_date)
);

ALTER TABLE public.am_free_daily_usage ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.am_free_daily_usage TO service_role;

CREATE OR REPLACE FUNCTION public.consume_am_free_quota(_customer uuid, _limit integer DEFAULT 10)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  today_wib date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  cur_used integer := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('am_free_quota:' || _customer::text));
  SELECT used_count INTO cur_used
    FROM public.am_free_daily_usage
    WHERE customer_id = _customer AND usage_date = today_wib
    FOR UPDATE;
  cur_used := coalesce(cur_used, 0);

  IF _limit IS NOT NULL AND cur_used >= _limit THEN
    RETURN json_build_object('ok', false, 'used', cur_used, 'limit', _limit, 'remaining', 0);
  END IF;

  INSERT INTO public.am_free_daily_usage(customer_id, usage_date, used_count, updated_at)
  VALUES (_customer, today_wib, 1, now())
  ON CONFLICT (customer_id, usage_date)
  DO UPDATE SET used_count = public.am_free_daily_usage.used_count + 1, updated_at = now()
  RETURNING used_count INTO cur_used;

  RETURN json_build_object(
    'ok', true,
    'used', cur_used,
    'limit', _limit,
    'remaining', CASE WHEN _limit IS NULL THEN NULL ELSE greatest(0, _limit - cur_used) END
  );
END $$;

CREATE OR REPLACE FUNCTION public.refund_am_free_quota(_customer uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  today_wib date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('am_free_quota:' || _customer::text));
  UPDATE public.am_free_daily_usage
    SET used_count = greatest(0, used_count - 1), updated_at = now()
    WHERE customer_id = _customer AND usage_date = today_wib;
END $$;

REVOKE EXECUTE ON FUNCTION public.consume_am_free_quota(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.refund_am_free_quota(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_am_free_quota(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_am_free_quota(uuid) TO service_role;

-- 4. Seed / update the 9 manual-stock Auto Create apps and deactivate legacy paid products (preserving history)
DO $$
DECLARE
  app record;
  existing_id uuid;
BEGIN
  -- Deactivate old catalog items first (never delete, keeps Library/order history intact)
  UPDATE public.products SET is_active = false, updated_at = now() WHERE archived_at IS NULL;

  FOR app IN
    SELECT * FROM (VALUES
      ('Disney+', 'Auto Create', 'Gratis Member', 'Buat akun Disney+ Premium instan langsung dikirim.', '/logos/apps/disney-plus.svg', '#113CCF', 10),
      ('Crunchyroll', 'Auto Create', 'Gratis Member', 'Buat akun Crunchyroll Mega Fan instan langsung dikirim.', '/logos/apps/crunchyroll.svg', '#F47521', 20),
      ('Prime Video', 'Auto Create', 'Gratis Member', 'Buat akun Amazon Prime Video instan langsung dikirim.', '/logos/apps/prime-video.svg', '#00A8E1', 30),
      ('HBO Max', 'Auto Create', 'Gratis Member', 'Buat akun HBO Max / Max Premium instan langsung dikirim.', '/logos/apps/hbo-max.svg', '#5822B4', 40),
      ('Deezer', 'Auto Create', 'Gratis Member', 'Buat akun Deezer HiFi Premium instan langsung dikirim.', '/logos/apps/deezer.svg', '#A238FF', 50),
      ('Spotify', 'Auto Create', 'Gratis Member', 'Buat akun Spotify Premium instan langsung dikirim.', '/logos/apps/spotify.svg', '#1DB954', 60),
      ('Manus', 'Auto Create', 'Gratis Member', 'Buat akun Manus AI instan langsung dikirim.', '/logos/apps/manus.svg', '#FFFFFF', 70),
      ('PIA VPN', 'Auto Create', 'Gratis Member', 'Buat akun Private Internet Access VPN instan langsung dikirim.', '/logos/apps/pia-vpn.svg', '#4BB749', 80),
      ('PopVPN', 'Auto Create', 'Gratis Member', 'Buat akun PopVPN Premium instan langsung dikirim.', '/logos/apps/popvpn.svg', '#FF5E3A', 90)
    ) AS t(name, package_label, duration_label, description, logo_url, accent_color, display_order)
  LOOP
    SELECT id INTO existing_id
    FROM public.products
    WHERE archived_at IS NULL AND lower(trim(name)) = lower(trim(app.name))
    ORDER BY created_at ASC
    LIMIT 1;

    IF existing_id IS NOT NULL THEN
      UPDATE public.products
      SET package_label = app.package_label,
          duration_label = app.duration_label,
          description = app.description,
          logo_url = app.logo_url,
          accent_color = app.accent_color,
          price = 0,
          is_active = true,
          display_order = app.display_order,
          updated_at = now()
      WHERE id = existing_id;
    ELSE
      INSERT INTO public.products (
        name, package_label, duration_label, description,
        logo_url, accent_color, price, is_active, display_order
      ) VALUES (
        app.name, app.package_label, app.duration_label, app.description,
        app.logo_url, app.accent_color, 0, true, app.display_order
      );
    END IF;
  END LOOP;
END $$;

-- 5. Update/insert Lifetime subscription promo: Rp300.000 -> Rp150.000 (keep other plans intact)
DO $$
DECLARE
  lt_id uuid;
BEGIN
  SELECT id INTO lt_id
  FROM public.reseller_plans
  WHERE duration_days IS NULL
  ORDER BY created_at ASC
  LIMIT 1;

  IF lt_id IS NOT NULL THEN
    UPDATE public.reseller_plans
    SET name = 'Lifetime',
        price = 300000,
        promo_price = 150000,
        is_active = true,
        updated_at = now()
    WHERE id = lt_id;
  ELSE
    INSERT INTO public.reseller_plans (name, duration_days, price, promo_price, is_active)
    VALUES ('Lifetime', NULL, 300000, 150000, true);
  END IF;
END $$;
