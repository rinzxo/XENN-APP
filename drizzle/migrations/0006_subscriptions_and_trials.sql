ALTER TABLE public.reseller_plans ADD COLUMN IF NOT EXISTS promo_price integer;

CREATE TABLE public.trial_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  duration_days integer NOT NULL,
  max_claims integer NOT NULL,
  claimed_count integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  note text NOT NULL DEFAULT '',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.trial_campaigns TO service_role;
ALTER TABLE public.trial_campaigns ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.trial_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.trial_campaigns(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL UNIQUE REFERENCES public.customers(id) ON DELETE CASCADE,
  ip_hash text NOT NULL,
  membership_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, ip_hash)
);
GRANT ALL ON public.trial_claims TO service_role;
ALTER TABLE public.trial_claims ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.claim_trial(_customer uuid, _ip_hash text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE camp public.trial_campaigns; m_id uuid; exp timestamptz;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('trial:' || _customer::text));
  IF EXISTS (SELECT 1 FROM public.reseller_memberships WHERE customer_id=_customer AND status='active' AND source<>'trial' AND (expires_at IS NULL OR expires_at>now())) THEN
    RETURN json_build_object('ok', false, 'error', 'ALREADY_SUBSCRIBED'); END IF;
  IF EXISTS (SELECT 1 FROM public.trial_claims WHERE customer_id=_customer) THEN
    RETURN json_build_object('ok', false, 'error', 'ALREADY_CLAIMED'); END IF;
  SELECT * INTO camp FROM public.trial_campaigns WHERE is_active AND claimed_count < max_claims ORDER BY created_at LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN json_build_object('ok', false, 'error', 'NO_TRIAL'); END IF;
  IF EXISTS (SELECT 1 FROM public.trial_claims WHERE campaign_id=camp.id AND ip_hash=_ip_hash) THEN
    RETURN json_build_object('ok', false, 'error', 'DEVICE_USED'); END IF;
  exp := now() + make_interval(days => camp.duration_days);
  INSERT INTO public.reseller_memberships(customer_id, plan_name_snapshot, duration_days, source, status, starts_at, expires_at)
  VALUES (_customer, 'Trial ' || camp.duration_days || ' Hari', camp.duration_days, 'trial', 'active', now(), exp) RETURNING id INTO m_id;
  INSERT INTO public.reseller_status_history(membership_id, action) VALUES (m_id, 'trial_started');
  INSERT INTO public.trial_claims(campaign_id, customer_id, ip_hash, membership_id) VALUES (camp.id, _customer, _ip_hash, m_id);
  UPDATE public.trial_campaigns SET claimed_count = claimed_count + 1 WHERE id = camp.id;
  RETURN json_build_object('ok', true, 'expires_at', exp, 'days', camp.duration_days);
END $$;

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
  RETURN 'paid';
END $$;

CREATE OR REPLACE FUNCTION public.create_bulk_product_order(_customer uuid, _product uuid, _order_code text, _reserve_minutes integer, _quantity integer)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.products; stock_ids uuid[]; o_id uuid; total bigint; used integer;
BEGIN
 IF _quantity IS NULL OR _quantity < 1 THEN RAISE EXCEPTION 'INVALID_QUANTITY'; END IF;
 IF _reserve_minutes < 1 OR _reserve_minutes > 1440 THEN RAISE EXCEPTION 'INVALID_EXPIRY'; END IF;
 SELECT * INTO p FROM public.products WHERE id=_product AND archived_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;
 IF NOT p.is_active THEN RAISE EXCEPTION 'PRODUCT_INACTIVE'; END IF;
 total := p.price::bigint * _quantity;
 IF total < 1000 THEN RAISE EXCEPTION 'MINIMUM_TOTAL:%', ceil(1000.0/p.price); END IF;
 IF total > 1000000 THEN RAISE EXCEPTION 'TOTAL_TOO_LARGE'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.reseller_memberships WHERE customer_id=_customer AND status='active' AND source<>'trial' AND (expires_at IS NULL OR expires_at>now())) THEN
   IF NOT EXISTS (SELECT 1 FROM public.reseller_memberships WHERE customer_id=_customer AND status='active' AND source='trial' AND expires_at>now()) THEN
     RAISE EXCEPTION 'NOT_RESELLER'; END IF;
   IF p.name !~* 'alight\s*motion' THEN RAISE EXCEPTION 'TRIAL_PRODUCT_ONLY'; END IF;
   PERFORM pg_advisory_xact_lock(hashtext('trial:' || _customer::text));
   SELECT coalesce(sum(quantity),0) INTO used FROM public.orders o JOIN public.products pr ON pr.id=o.product_id
    WHERE o.customer_id=_customer AND o.order_type='product' AND o.payment_status IN ('paid','pending') AND pr.name ~* 'alight\s*motion'
      AND o.created_at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta');
   IF used + _quantity > 10 THEN RAISE EXCEPTION 'TRIAL_LIMIT:%', greatest(0, 10-used); END IF;
 END IF;
 SELECT array_agg(id ORDER BY created_at,id) INTO stock_ids FROM (
 SELECT id,created_at FROM public.product_stock WHERE product_id=_product AND status='available' ORDER BY created_at,id LIMIT _quantity FOR UPDATE SKIP LOCKED
 ) locked;
 IF coalesce(cardinality(stock_ids),0) <> _quantity THEN RAISE EXCEPTION 'OUT_OF_STOCK'; END IF;
 INSERT INTO public.orders(order_code,customer_id,order_type,product_id,product_name_snapshot,duration_snapshot,logo_snapshot,price_snapshot,unit_price_snapshot,quantity,reserved_stock_id,provider,expires_at)
 VALUES(_order_code,_customer,'product',p.id,p.name || CASE WHEN p.package_label<>'' THEN ' ('||p.package_label||')' ELSE '' END,p.duration_label,p.logo_url,total,p.price,_quantity,stock_ids[1],'kasera',now()+make_interval(mins=>_reserve_minutes)) RETURNING id INTO o_id;
 INSERT INTO public.order_stock_items(order_id,product_stock_id,unit_index) SELECT o_id,id,ordinality FROM unnest(stock_ids) WITH ORDINALITY t(id,ordinality);
 UPDATE public.product_stock SET status='reserved',reserved_order_id=o_id,reserved_until=now()+make_interval(mins=>_reserve_minutes),updated_at=now() WHERE id=ANY(stock_ids);
 RETURN o_id;
END $function$;

CREATE OR REPLACE FUNCTION public.balance_purchase(_customer uuid, _product uuid, _order_code text, _quantity integer)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p public.products; c public.customers; stock_ids uuid[]; o_id uuid; total bigint;
BEGIN
 IF _quantity IS NULL OR _quantity < 1 OR _quantity > 1000 THEN RAISE EXCEPTION 'INVALID_QUANTITY'; END IF;
 SELECT * INTO c FROM public.customers WHERE id=_customer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CUSTOMER_NOT_FOUND'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.reseller_memberships WHERE customer_id=_customer AND status='active' AND source<>'trial' AND (expires_at IS NULL OR expires_at>now())) THEN RAISE EXCEPTION 'NOT_RESELLER'; END IF;
 SELECT * INTO p FROM public.products WHERE id=_product AND archived_at IS NULL FOR SHARE;
 IF NOT FOUND OR NOT p.is_active THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;
 total := p.price::bigint * _quantity;
 IF total > c.balance THEN RAISE EXCEPTION 'INSUFFICIENT_BALANCE'; END IF;
 SELECT array_agg(id ORDER BY created_at,id) INTO stock_ids FROM (
  SELECT id,created_at FROM public.product_stock WHERE product_id=_product AND status='available' ORDER BY created_at,id LIMIT _quantity FOR UPDATE SKIP LOCKED) l;
 IF coalesce(cardinality(stock_ids),0) <> _quantity THEN RAISE EXCEPTION 'OUT_OF_STOCK'; END IF;
 INSERT INTO public.orders(order_code,customer_id,order_type,product_id,product_name_snapshot,duration_snapshot,logo_snapshot,price_snapshot,unit_price_snapshot,quantity,reserved_stock_id,provider,provider_amount,payment_status,fulfillment_status,paid_at,via_api)
 VALUES(_order_code,_customer,'product',p.id,p.name || CASE WHEN p.package_label<>'' THEN ' ('||p.package_label||')' ELSE '' END,p.duration_label,p.logo_url,total,p.price,_quantity,stock_ids[1],'balance',total,'paid','delivered',now(),true) RETURNING id INTO o_id;
 INSERT INTO public.order_stock_items(order_id,product_stock_id,unit_index) SELECT o_id,id,ordinality FROM unnest(stock_ids) WITH ORDINALITY t(id,ordinality);
 UPDATE public.product_stock SET status='sold',sold_order_id=o_id,reserved_order_id=o_id,reserved_until=NULL,updated_at=now() WHERE id=ANY(stock_ids);
 INSERT INTO public.library_items(customer_id,order_id,item_type,product_id,product_stock_id,product_name_snapshot,duration_snapshot,logo_snapshot)
  VALUES(_customer,o_id,'product',p.id,stock_ids[1],p.name,p.duration_label,p.logo_url);
 UPDATE public.customers SET balance=balance-total::integer,updated_at=now() WHERE id=_customer;
 INSERT INTO public.balance_ledger(customer_id,amount,kind,order_id,balance_after) VALUES(_customer,-total::integer,'purchase',o_id,c.balance-total::integer);
 RETURN o_id;
END $function$;

DROP FUNCTION IF EXISTS public.create_product_order(uuid, uuid, text, integer);
DROP FUNCTION IF EXISTS public.redeem_access_code(uuid, text);

REVOKE EXECUTE ON FUNCTION public.claim_trial(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.finalize_subscription_order(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_bulk_product_order(uuid, uuid, text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.balance_purchase(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_trial(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_subscription_order(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_bulk_product_order(uuid, uuid, text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.balance_purchase(uuid, uuid, text, integer) TO service_role;