-- 2-plan model (150k Lifetime Basic vs 300k Lifetime VIP + 3 Gift Links + Method),
-- hourly Trial campaigns (e.g., 2 hours) with full feature access, and no free-user bypass.

-- 1. Support hourly duration on trial_campaigns
ALTER TABLE public.trial_campaigns
  ADD COLUMN IF NOT EXISTS duration_hours integer CHECK (duration_hours IS NULL OR (duration_hours >= 1 AND duration_hours <= 720));

-- 2. Update claim_trial to support duration_hours (e.g. 2 Jam) or duration_days
CREATE OR REPLACE FUNCTION public.claim_trial(_customer uuid, _ip_hash text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  camp public.trial_campaigns;
  m_id uuid;
  exp timestamptz;
  snap text;
  lbl text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('trial:' || _customer::text));
  IF EXISTS (
    SELECT 1 FROM public.reseller_memberships
    WHERE customer_id = _customer
      AND status = 'active'
      AND (expires_at IS NULL OR expires_at > now())
  ) THEN
    RETURN json_build_object('ok', false, 'error', 'ALREADY_SUBSCRIBED');
  END IF;
  IF EXISTS (SELECT 1 FROM public.trial_claims WHERE customer_id = _customer) THEN
    RETURN json_build_object('ok', false, 'error', 'ALREADY_CLAIMED');
  END IF;
  SELECT * INTO camp FROM public.trial_campaigns
  WHERE is_active AND claimed_count < max_claims
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;
  IF NOT FOUND THEN RETURN json_build_object('ok', false, 'error', 'NO_TRIAL'); END IF;
  IF EXISTS (SELECT 1 FROM public.trial_claims WHERE campaign_id = camp.id AND ip_hash = _ip_hash) THEN
    RETURN json_build_object('ok', false, 'error', 'DEVICE_USED');
  END IF;

  IF camp.duration_hours IS NOT NULL AND camp.duration_hours > 0 THEN
    exp := now() + make_interval(hours => camp.duration_hours);
    lbl := camp.duration_hours || ' Jam';
    snap := 'Trial ' || lbl;
  ELSE
    exp := now() + make_interval(days => greatest(1, camp.duration_days));
    lbl := greatest(1, camp.duration_days) || ' Hari';
    snap := 'Trial ' || lbl;
  END IF;

  INSERT INTO public.reseller_memberships(customer_id, plan_name_snapshot, duration_days, source, status, starts_at, expires_at)
  VALUES (_customer, snap, CASE WHEN camp.duration_hours IS NOT NULL THEN 0 ELSE camp.duration_days END, 'trial', 'active', now(), exp)
  RETURNING id INTO m_id;
  INSERT INTO public.reseller_status_history(membership_id, action) VALUES (m_id, 'trial_started');
  INSERT INTO public.trial_claims(campaign_id, customer_id, ip_hash, membership_id) VALUES (camp.id, _customer, _ip_hash, m_id);
  UPDATE public.trial_campaigns SET claimed_count = claimed_count + 1 WHERE id = camp.id;

  RETURN json_build_object(
    'ok', true,
    'expires_at', exp,
    'days', camp.duration_days,
    'hours', camp.duration_hours,
    'label', lbl
  );
END $$;

-- 3. Allow active Trial (and active paid subscriptions) to dispense free accounts from stock; block non-members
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

-- 4. Only Lifetime VIP (300k) or owner gets 3x Gift Pass links (not 150k Basic, not trial)
CREATE OR REPLACE FUNCTION public.ensure_gift_passes(_customer uuid, _membership uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  m public.reseller_memberships;
  pl_price integer := 0;
  created_n integer := 0;
  i integer;
  new_code text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('gift_gen:' || _membership::text));
  SELECT * INTO m FROM public.reseller_memberships WHERE id = _membership AND customer_id = _customer;
  IF NOT FOUND THEN RETURN 0; END IF;
  IF m.status <> 'active' OR m.source IN ('trial', 'gift_pass') THEN RETURN 0; END IF;
  IF m.expires_at IS NOT NULL AND m.expires_at <= now() THEN RETURN 0; END IF;

  IF m.source <> 'owner' THEN
    IF m.plan_id IS NOT NULL THEN
      SELECT coalesce(price, 0) INTO pl_price FROM public.reseller_plans WHERE id = m.plan_id;
    END IF;
    IF pl_price < 300000 AND m.plan_name_snapshot !~* '(vip|full|bonus|method)' THEN
      RETURN 0;
    END IF;
  END IF;

  FOR i IN 1..3 LOOP
    new_code := 'GIFT-' || upper(encode(extensions.gen_random_bytes(6), 'hex'));
    INSERT INTO public.subscription_gift_passes(owner_customer_id, source_membership_id, slot_index, code, duration_days)
    VALUES (_customer, _membership, i, new_code, 7)
    ON CONFLICT (source_membership_id, slot_index) DO NOTHING;
    IF FOUND THEN created_n := created_n + 1; END IF;
  END LOOP;
  RETURN created_n;
END $$;

REVOKE EXECUTE ON FUNCTION public.claim_trial(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.dispense_free_account(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_gift_passes(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_trial(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.dispense_free_account(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.ensure_gift_passes(uuid, uuid) TO service_role;

-- 5. Keep ONLY 2 active subscription plans:
--    1) Lifetime (Rp150.000) — full Auto Create, no bonus links, no method
--    2) Lifetime VIP (Rp300.000) — full Auto Create + 3 bonus Gift links + Method
DO $$
DECLARE
  basic_id uuid;
  vip_id uuid;
BEGIN
  UPDATE public.reseller_plans SET is_active = false, updated_at = now();

  SELECT id INTO basic_id FROM public.reseller_plans
  WHERE duration_days IS NULL AND lower(trim(name)) IN ('lifetime', 'lifetime basic')
  ORDER BY created_at ASC LIMIT 1;

  IF basic_id IS NOT NULL THEN
    UPDATE public.reseller_plans
    SET name = 'Lifetime', price = 150000, promo_price = NULL, is_active = true, updated_at = now()
    WHERE id = basic_id;
  ELSE
    INSERT INTO public.reseller_plans (name, duration_days, price, promo_price, is_active)
    VALUES ('Lifetime', NULL, 150000, NULL, true);
  END IF;

  SELECT id INTO vip_id FROM public.reseller_plans
  WHERE duration_days IS NULL AND lower(trim(name)) IN ('lifetime vip', 'lifetime full', 'lifetime + method')
  ORDER BY created_at ASC LIMIT 1;

  IF vip_id IS NOT NULL THEN
    UPDATE public.reseller_plans
    SET name = 'Lifetime VIP', price = 300000, promo_price = NULL, is_active = true, updated_at = now()
    WHERE id = vip_id;
  ELSE
    INSERT INTO public.reseller_plans (name, duration_days, price, promo_price, is_active)
    VALUES ('Lifetime VIP', NULL, 300000, NULL, true);
  END IF;
END $$;
