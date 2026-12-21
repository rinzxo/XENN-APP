CREATE OR REPLACE FUNCTION public.create_bulk_product_order(
  _customer uuid,
  _product uuid,
  _order_code text,
  _reserve_minutes integer,
  _quantity integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  p public.products;
  stock_ids uuid[];
  o_id uuid;
  total bigint;
  used integer;
BEGIN
  IF _quantity IS NULL OR _quantity < 1 THEN RAISE EXCEPTION 'INVALID_QUANTITY'; END IF;
  IF _reserve_minutes < 1 OR _reserve_minutes > 1440 THEN RAISE EXCEPTION 'INVALID_EXPIRY'; END IF;
  SELECT * INTO p FROM public.products WHERE id = _product AND archived_at IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;
  IF NOT p.is_active THEN RAISE EXCEPTION 'PRODUCT_INACTIVE'; END IF;
  total := p.price::bigint * _quantity;
  IF total < 1000 THEN RAISE EXCEPTION 'MINIMUM_TOTAL:%', ceil(1000.0 / p.price); END IF;
  IF total > 1000000 THEN RAISE EXCEPTION 'TOTAL_TOO_LARGE'; END IF;

  -- Non-subscribed Free Users can purchase Alight Motion up to 10 units/day (WIB reset);
  -- all other catalog products require an active official/gift subscription.
  IF NOT EXISTS (
    SELECT 1 FROM public.reseller_memberships
    WHERE customer_id = _customer
      AND status = 'active'
      AND source <> 'trial'
      AND (expires_at IS NULL OR expires_at > now())
  ) THEN
    IF p.name !~* 'alight\s*motion' THEN
      RAISE EXCEPTION 'NOT_RESELLER';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('trial:' || _customer::text));
    SELECT coalesce(sum(quantity), 0) INTO used
    FROM public.orders o
    JOIN public.products pr ON pr.id = o.product_id
    WHERE o.customer_id = _customer
      AND o.order_type = 'product'
      AND o.payment_status IN ('paid', 'pending')
      AND pr.name ~* 'alight\s*motion'
      AND o.created_at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta');
    IF used + _quantity > 10 THEN
      RAISE EXCEPTION 'TRIAL_LIMIT:%', greatest(0, 10 - used);
    END IF;
  END IF;

  SELECT array_agg(id ORDER BY created_at, id) INTO stock_ids
  FROM (
    SELECT id, created_at
    FROM public.product_stock
    WHERE product_id = _product AND status = 'available'
    ORDER BY created_at, id
    LIMIT _quantity
    FOR UPDATE SKIP LOCKED
  ) locked;
  IF coalesce(cardinality(stock_ids), 0) <> _quantity THEN RAISE EXCEPTION 'OUT_OF_STOCK'; END IF;

  INSERT INTO public.orders(
    order_code, customer_id, order_type, product_id, product_name_snapshot,
    duration_snapshot, logo_snapshot, price_snapshot, unit_price_snapshot,
    quantity, reserved_stock_id, provider, expires_at
  )
  VALUES(
    _order_code, _customer, 'product', p.id,
    p.name || CASE WHEN p.package_label <> '' THEN ' (' || p.package_label || ')' ELSE '' END,
    p.duration_label, p.logo_url, total, p.price, _quantity, stock_ids[1],
    'kasera', now() + make_interval(mins => _reserve_minutes)
  )
  RETURNING id INTO o_id;

  INSERT INTO public.order_stock_items(order_id, product_stock_id, unit_index)
  SELECT o_id, id, ordinality FROM unnest(stock_ids) WITH ORDINALITY t(id, ordinality);

  UPDATE public.product_stock
  SET status = 'reserved', reserved_order_id = o_id,
      reserved_until = now() + make_interval(mins => _reserve_minutes),
      updated_at = now()
  WHERE id = ANY(stock_ids);

  RETURN o_id;
END
$function$;
