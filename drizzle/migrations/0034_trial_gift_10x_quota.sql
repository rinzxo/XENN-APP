-- Unified 10x/day Auto Create quota (WIB reset) for Trial & Gift Pass across ALL tools;
-- all paid subscriptions (including existing 10-day, 1-month, 150k Lifetime, 300k VIP) have NO create limit.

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
  has_paid boolean := false;
  has_trial_or_gift boolean := false;
  today_wib date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  cur_used integer := 0;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.reseller_memberships
    WHERE customer_id = _customer
      AND status = 'active'
      AND source NOT IN ('trial', 'gift_pass')
      AND (expires_at IS NULL OR expires_at > now())
  ) INTO has_paid;

  IF NOT has_paid THEN
    SELECT EXISTS (
      SELECT 1 FROM public.reseller_memberships
      WHERE customer_id = _customer
        AND status = 'active'
        AND source IN ('trial', 'gift_pass')
        AND (expires_at IS NULL OR expires_at > now())
    ) INTO has_trial_or_gift;

    IF NOT has_trial_or_gift THEN
      RAISE EXCEPTION 'NOT_RESELLER';
    END IF;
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

  -- Enforce shared 10x/day limit ONLY for Trial & Gift Pass (paid plans have no limit)
  IF NOT has_paid THEN
    PERFORM pg_advisory_xact_lock(hashtext('nf_quota:' || _customer::text));
    SELECT used_count INTO cur_used
      FROM public.nf_create_daily_usage
      WHERE customer_id = _customer AND usage_date = today_wib
      FOR UPDATE;
    cur_used := coalesce(cur_used, 0);
    IF cur_used >= 10 THEN
      RAISE EXCEPTION 'TRIAL_LIMIT';
    END IF;
    INSERT INTO public.nf_create_daily_usage(customer_id, usage_date, used_count, updated_at)
    VALUES (_customer, today_wib, 1, now())
    ON CONFLICT (customer_id, usage_date)
    DO UPDATE SET used_count = public.nf_create_daily_usage.used_count + 1, updated_at = now();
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
