-- Daily Netflix Auto Create quota tracking (WIB) + 3x 7-day Gift Pass links for 1-Year/Lifetime plans.

CREATE TABLE IF NOT EXISTS public.nf_create_daily_usage (
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  usage_date date NOT NULL,
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, usage_date)
);

ALTER TABLE public.nf_create_daily_usage ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.nf_create_daily_usage TO service_role;

CREATE OR REPLACE FUNCTION public.consume_nf_create_quota(_customer uuid, _limit integer)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  today_wib date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  cur_used integer := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('nf_quota:' || _customer::text));
  SELECT used_count INTO cur_used
    FROM public.nf_create_daily_usage
    WHERE customer_id = _customer AND usage_date = today_wib
    FOR UPDATE;
  cur_used := coalesce(cur_used, 0);

  IF _limit IS NOT NULL AND cur_used >= _limit THEN
    RETURN json_build_object('ok', false, 'used', cur_used, 'limit', _limit, 'remaining', 0);
  END IF;

  INSERT INTO public.nf_create_daily_usage(customer_id, usage_date, used_count, updated_at)
  VALUES (_customer, today_wib, 1, now())
  ON CONFLICT (customer_id, usage_date)
  DO UPDATE SET used_count = public.nf_create_daily_usage.used_count + 1, updated_at = now()
  RETURNING used_count INTO cur_used;

  RETURN json_build_object(
    'ok', true,
    'used', cur_used,
    'limit', _limit,
    'remaining', CASE WHEN _limit IS NULL THEN NULL ELSE greatest(0, _limit - cur_used) END
  );
END $$;

CREATE OR REPLACE FUNCTION public.refund_nf_create_quota(_customer uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  today_wib date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('nf_quota:' || _customer::text));
  UPDATE public.nf_create_daily_usage
    SET used_count = greatest(0, used_count - 1), updated_at = now()
    WHERE customer_id = _customer AND usage_date = today_wib;
END $$;

CREATE TABLE IF NOT EXISTS public.subscription_gift_passes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  source_membership_id uuid NOT NULL REFERENCES public.reseller_memberships(id) ON DELETE CASCADE,
  slot_index smallint NOT NULL CHECK (slot_index BETWEEN 1 AND 3),
  code text NOT NULL UNIQUE,
  duration_days integer NOT NULL DEFAULT 7 CHECK (duration_days > 0 AND duration_days <= 30),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'claimed', 'revoked')),
  claimed_by_customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  claimed_membership_id uuid REFERENCES public.reseller_memberships(id) ON DELETE SET NULL,
  claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_membership_id, slot_index)
);

CREATE INDEX IF NOT EXISTS idx_subscription_gift_passes_owner
  ON public.subscription_gift_passes (owner_customer_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscription_gift_passes_claimed_once
  ON public.subscription_gift_passes (claimed_by_customer_id)
  WHERE claimed_by_customer_id IS NOT NULL;

ALTER TABLE public.subscription_gift_passes ENABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.subscription_gift_passes TO service_role;

CREATE OR REPLACE FUNCTION public.ensure_gift_passes(_customer uuid, _membership uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  m public.reseller_memberships;
  created_n integer := 0;
  i integer;
  new_code text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('gift_gen:' || _membership::text));
  SELECT * INTO m FROM public.reseller_memberships WHERE id = _membership AND customer_id = _customer;
  IF NOT FOUND THEN RETURN 0; END IF;
  IF m.status <> 'active' OR m.source IN ('trial', 'gift_pass') THEN RETURN 0; END IF;
  IF m.expires_at IS NOT NULL AND m.expires_at <= now() THEN RETURN 0; END IF;
  IF m.duration_days IS NOT NULL AND m.duration_days < 365 THEN RETURN 0; END IF;

  FOR i IN 1..3 LOOP
    new_code := 'GIFT-' || upper(encode(extensions.gen_random_bytes(6), 'hex'));
    INSERT INTO public.subscription_gift_passes(owner_customer_id, source_membership_id, slot_index, code, duration_days)
    VALUES (_customer, _membership, i, new_code, 7)
    ON CONFLICT (source_membership_id, slot_index) DO NOTHING;
    IF FOUND THEN created_n := created_n + 1; END IF;
  END LOOP;
  RETURN created_n;
END $$;

CREATE OR REPLACE FUNCTION public.claim_gift_pass(_customer uuid, _code text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  pass public.subscription_gift_passes;
  cust public.customers;
  exp timestamptz;
  m_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('gift_claim:' || _customer::text));
  SELECT * INTO cust FROM public.customers WHERE id = _customer FOR SHARE;
  IF NOT FOUND THEN RETURN json_build_object('ok', false, 'error', 'CUSTOMER_NOT_FOUND'); END IF;
  IF cust.email IS NULL OR cust.auth_user_id IS NULL THEN
    RETURN json_build_object('ok', false, 'error', 'EMAIL_ACCOUNT_REQUIRED');
  END IF;

  SELECT * INTO pass
    FROM public.subscription_gift_passes
    WHERE code = upper(trim(_code))
    FOR UPDATE;
  IF NOT FOUND THEN RETURN json_build_object('ok', false, 'error', 'NOT_FOUND'); END IF;
  IF pass.status <> 'available' THEN RETURN json_build_object('ok', false, 'error', 'ALREADY_USED'); END IF;
  IF pass.owner_customer_id = _customer THEN RETURN json_build_object('ok', false, 'error', 'SELF_CLAIM'); END IF;

  IF EXISTS (
    SELECT 1 FROM public.subscription_gift_passes WHERE claimed_by_customer_id = _customer
  ) THEN
    RETURN json_build_object('ok', false, 'error', 'ALREADY_CLAIMED_BEFORE');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.reseller_memberships
    WHERE customer_id = _customer AND status = 'active' AND source <> 'trial'
      AND (expires_at IS NULL OR expires_at > now())
  ) THEN
    RETURN json_build_object('ok', false, 'error', 'ALREADY_SUBSCRIBED');
  END IF;

  exp := now() + make_interval(days => pass.duration_days);
  INSERT INTO public.reseller_memberships(
    customer_id, plan_name_snapshot, duration_days, source, status, starts_at, expires_at
  )
  VALUES (
    _customer,
    'Gift Pass ' || pass.duration_days || ' Hari',
    pass.duration_days,
    'gift_pass',
    'active',
    now(),
    exp
  )
  RETURNING id INTO m_id;

  UPDATE public.subscription_gift_passes
    SET status = 'claimed',
        claimed_by_customer_id = _customer,
        claimed_membership_id = m_id,
        claimed_at = now()
    WHERE id = pass.id;

  INSERT INTO public.reseller_status_history(membership_id, action, reason)
  VALUES (m_id, 'gift_pass_claimed', 'gift_from:' || pass.owner_customer_id::text);

  RETURN json_build_object('ok', true, 'days', pass.duration_days, 'expires_at', exp);
END $$;

-- Update finalize_subscription_order to auto-create 3 gift passes for 1-Year / Lifetime subscriptions while keeping referral rewards intact.
CREATE OR REPLACE FUNCTION public.finalize_subscription_order(_order uuid, _provider_amount integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o public.orders; pl public.reseller_plans; cur public.reseller_memberships; base timestamptz; exp timestamptz; m_id uuid;
BEGIN
  SELECT * INTO o FROM public.orders WHERE id=_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF o.payment_status='paid' THEN RETURN 'already'; END IF;
  IF _provider_amount IS NULL OR _provider_amount <> coalesce(o.provider_amount, o.price_snapshot) THEN RAISE EXCEPTION 'AMOUNT_MISMATCH'; END IF;
  SELECT * INTO pl FROM public.reseller_plans WHERE id=o.plan_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'PLAN_NOT_FOUND'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('trial:' || o.customer_id::text));
  UPDATE public.orders SET payment_status='paid', paid_at=now(), provider_amount=_provider_amount, updated_at=now() WHERE id=o.id;
  UPDATE public.reseller_memberships SET status='expired', updated_at=now() WHERE customer_id=o.customer_id AND status='active' AND expires_at IS NOT NULL AND expires_at<now();
  SELECT * INTO cur FROM public.reseller_memberships WHERE customer_id=o.customer_id AND status='active' AND source<>'trial' ORDER BY expires_at DESC NULLS FIRST LIMIT 1 FOR UPDATE;
  base := greatest(now(), coalesce(cur.expires_at, now()));
  IF pl.duration_days IS NULL OR (cur.id IS NOT NULL AND cur.expires_at IS NULL) THEN exp := NULL;
  ELSE exp := base + make_interval(days => pl.duration_days); END IF;
  INSERT INTO public.reseller_memberships(customer_id, plan_id, plan_name_snapshot, duration_days, source, status, starts_at, expires_at)
  VALUES (o.customer_id, pl.id, pl.name, pl.duration_days, 'subscription', 'active', now(), exp) RETURNING id INTO m_id;
  UPDATE public.reseller_memberships SET status='expired', updated_at=now() WHERE customer_id=o.customer_id AND status='active' AND id<>m_id;
  INSERT INTO public.reseller_status_history(membership_id, action) VALUES (m_id, 'subscribed');
  UPDATE public.orders SET fulfillment_status='delivered', updated_at=now() WHERE id=o.id;
  PERFORM public.referral_reward_membership(m_id,'membership:'||m_id::text);
  IF pl.duration_days IS NULL OR pl.duration_days >= 365 THEN
    PERFORM public.ensure_gift_passes(o.customer_id, m_id);
  END IF;
  RETURN 'paid';
END $$;

REVOKE EXECUTE ON FUNCTION public.consume_nf_create_quota(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.refund_nf_create_quota(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_gift_passes(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.claim_gift_pass(uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.consume_nf_create_quota(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_nf_create_quota(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.ensure_gift_passes(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_gift_pass(uuid, text) TO service_role;
