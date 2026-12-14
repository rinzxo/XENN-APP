CREATE TABLE public.referral_accounts (
  customer_id uuid PRIMARY KEY REFERENCES public.customers(id) ON DELETE CASCADE,
  code text UNIQUE NOT NULL CHECK (code ~ '^XEN[A-F0-9]{8}$'),
  available_balance integer NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  total_earned bigint NOT NULL DEFAULT 0 CHECK (total_earned >= 0),
  total_withdrawn bigint NOT NULL DEFAULT 0 CHECK (total_withdrawn >= 0),
  creator_status text NOT NULL DEFAULT 'member' CHECK (creator_status IN ('member','pending','approved','rejected')),
  full_name text,
  tiktok_name text,
  tiktok_url text,
  instagram_url text,
  youtube_url text,
  creator_submitted_at timestamptz,
  creator_reviewed_at timestamptz,
  creator_review_note text,
  creator_trial_granted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.referral_accounts TO service_role;
REVOKE ALL ON public.referral_accounts FROM anon, authenticated;
ALTER TABLE public.referral_accounts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.referral_attributions (
  invitee_customer_id uuid PRIMARY KEY REFERENCES public.customers(id) ON DELETE CASCADE,
  referrer_customer_id uuid NOT NULL REFERENCES public.referral_accounts(customer_id) ON DELETE CASCADE,
  referral_code_snapshot text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (invitee_customer_id <> referrer_customer_id)
);
GRANT ALL ON public.referral_attributions TO service_role;
REVOKE ALL ON public.referral_attributions FROM anon, authenticated;
ALTER TABLE public.referral_attributions ENABLE ROW LEVEL SECURITY;
CREATE INDEX ON public.referral_attributions(referrer_customer_id, created_at DESC);

CREATE TABLE public.referral_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text UNIQUE NOT NULL,
  membership_id uuid NOT NULL REFERENCES public.reseller_memberships(id),
  referrer_customer_id uuid NOT NULL REFERENCES public.referral_accounts(customer_id),
  invitee_customer_id uuid NOT NULL REFERENCES public.customers(id),
  amount integer NOT NULL CHECK (amount IN (1000,2000)),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.referral_rewards TO service_role;
REVOKE ALL ON public.referral_rewards FROM anon, authenticated;
ALTER TABLE public.referral_rewards ENABLE ROW LEVEL SECURITY;
CREATE INDEX ON public.referral_rewards(referrer_customer_id, created_at DESC);
CREATE INDEX ON public.referral_rewards(invitee_customer_id, created_at DESC);

CREATE TABLE public.referral_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.referral_accounts(customer_id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount >= 10000),
  method text NOT NULL CHECK (method IN ('bank','dana','gopay','ovo','shopeepay')),
  destination_name text NOT NULL,
  destination_number text NOT NULL,
  bank_name text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','rejected','cancelled')),
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
GRANT ALL ON public.referral_withdrawals TO service_role;
REVOKE ALL ON public.referral_withdrawals FROM anon, authenticated;
ALTER TABLE public.referral_withdrawals ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX ON public.referral_withdrawals(customer_id) WHERE status='pending';
CREATE INDEX ON public.referral_withdrawals(status, created_at DESC);

CREATE OR REPLACE FUNCTION public.referral_ensure_account(_customer uuid)
RETURNS public.referral_accounts LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.referral_accounts; new_code text;
BEGIN
  SELECT * INTO a FROM public.referral_accounts WHERE customer_id=_customer;
  IF FOUND THEN RETURN a; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.customers WHERE id=_customer) THEN RAISE EXCEPTION 'CUSTOMER_NOT_FOUND'; END IF;
  LOOP
    new_code := 'XEN' || upper(substr(encode(gen_random_bytes(5),'hex'),1,8));
    EXIT WHEN NOT EXISTS(SELECT 1 FROM public.referral_accounts WHERE code=new_code);
  END LOOP;
  INSERT INTO public.referral_accounts(customer_id,code) VALUES(_customer,new_code) RETURNING * INTO a;
  RETURN a;
END $$;

CREATE OR REPLACE FUNCTION public.referral_bind(_invitee uuid,_code text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.referral_accounts; existing public.referral_attributions;
BEGIN
  SELECT * INTO a FROM public.referral_accounts WHERE code=upper(trim(_code));
  IF NOT FOUND THEN RAISE EXCEPTION 'REFERRAL_NOT_FOUND'; END IF;
  IF a.customer_id=_invitee THEN RAISE EXCEPTION 'SELF_REFERRAL'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.customers WHERE id=_invitee) THEN RAISE EXCEPTION 'CUSTOMER_NOT_FOUND'; END IF;
  SELECT * INTO existing FROM public.referral_attributions WHERE invitee_customer_id=_invitee;
  IF FOUND THEN RETURN 'already'; END IF;
  INSERT INTO public.referral_attributions(invitee_customer_id,referrer_customer_id,referral_code_snapshot)
  VALUES(_invitee,a.customer_id,a.code) ON CONFLICT(invitee_customer_id) DO NOTHING;
  RETURN 'bound';
END $$;

CREATE OR REPLACE FUNCTION public.referral_apply_creator(_customer uuid,_full_name text,_tiktok_name text,_tiktok_url text,_instagram_url text,_youtube_url text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.referral_accounts;
BEGIN
  PERFORM public.referral_ensure_account(_customer);
  IF NOT EXISTS(SELECT 1 FROM public.reseller_memberships WHERE customer_id=_customer AND status='active' AND source<>'trial' AND (expires_at IS NULL OR expires_at>now())) THEN RAISE EXCEPTION 'SUBSCRIPTION_REQUIRED'; END IF;
  SELECT * INTO a FROM public.referral_accounts WHERE customer_id=_customer FOR UPDATE;
  IF a.creator_status='approved' THEN RAISE EXCEPTION 'CREATOR_ALREADY_APPROVED'; END IF;
  IF a.creator_status='pending' THEN RAISE EXCEPTION 'CREATOR_ALREADY_PENDING'; END IF;
  UPDATE public.referral_accounts SET creator_status='pending',full_name=_full_name,tiktok_name=_tiktok_name,tiktok_url=_tiktok_url,instagram_url=nullif(_instagram_url,''),youtube_url=nullif(_youtube_url,''),creator_submitted_at=now(),creator_reviewed_at=NULL,creator_review_note=NULL,updated_at=now() WHERE customer_id=_customer;
END $$;

CREATE OR REPLACE FUNCTION public.referral_review_creator(_customer uuid,_approve boolean,_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.referral_accounts; mid uuid;
BEGIN
  SELECT * INTO a FROM public.referral_accounts WHERE customer_id=_customer FOR UPDATE;
  IF NOT FOUND OR a.creator_status<>'pending' THEN RAISE EXCEPTION 'CREATOR_NOT_PENDING'; END IF;
  IF NOT _approve THEN
    UPDATE public.referral_accounts SET creator_status='rejected',creator_reviewed_at=now(),creator_review_note=nullif(trim(_note),''),updated_at=now() WHERE customer_id=_customer;
    RETURN;
  END IF;
  UPDATE public.referral_accounts SET creator_status='approved',creator_reviewed_at=now(),creator_review_note=nullif(trim(_note),''),updated_at=now() WHERE customer_id=_customer;
  IF a.creator_trial_granted_at IS NULL THEN
    INSERT INTO public.reseller_memberships(customer_id,plan_name_snapshot,duration_days,source,status,starts_at,expires_at)
    VALUES(_customer,'Kreator Preset — Semua Akses',7,'creator_trial','active',now(),now()+interval '7 days') RETURNING id INTO mid;
    INSERT INTO public.reseller_status_history(membership_id,action) VALUES(mid,'creator_trial');
    UPDATE public.referral_accounts SET creator_trial_granted_at=now(),updated_at=now() WHERE customer_id=_customer;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.referral_reward_membership(_membership uuid,_event text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.reseller_memberships; link public.referral_attributions; a public.referral_accounts; rid uuid; reward integer;
BEGIN
  SELECT * INTO m FROM public.reseller_memberships WHERE id=_membership;
  IF NOT FOUND OR m.source IN ('trial','creator_trial','gift','owner') THEN RETURN 0; END IF;
  SELECT * INTO link FROM public.referral_attributions WHERE invitee_customer_id=m.customer_id;
  IF NOT FOUND THEN RETURN 0; END IF;
  SELECT * INTO a FROM public.referral_accounts WHERE customer_id=link.referrer_customer_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 0; END IF;
  reward := CASE WHEN a.creator_status='approved' THEN 2000 ELSE 1000 END;
  INSERT INTO public.referral_rewards(event_key,membership_id,referrer_customer_id,invitee_customer_id,amount)
  VALUES(_event,m.id,a.customer_id,m.customer_id,reward) ON CONFLICT(event_key) DO NOTHING RETURNING id INTO rid;
  IF rid IS NULL THEN RETURN 0; END IF;
  UPDATE public.referral_accounts SET available_balance=available_balance+reward,total_earned=total_earned+reward,updated_at=now() WHERE customer_id=a.customer_id;
  RETURN reward;
END $$;

CREATE OR REPLACE FUNCTION public.referral_request_withdrawal(_customer uuid,_amount integer,_method text,_destination_name text,_destination_number text,_bank_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.referral_accounts; wid uuid;
BEGIN
  IF _amount IS NULL OR _amount<10000 THEN RAISE EXCEPTION 'MIN_WITHDRAWAL'; END IF;
  SELECT * INTO a FROM public.referral_accounts WHERE customer_id=_customer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'REFERRAL_NOT_FOUND'; END IF;
  IF EXISTS(SELECT 1 FROM public.referral_withdrawals WHERE customer_id=_customer AND status='pending') THEN RAISE EXCEPTION 'WITHDRAWAL_PENDING'; END IF;
  IF _amount>a.available_balance THEN RAISE EXCEPTION 'INSUFFICIENT_REFERRAL_BALANCE'; END IF;
  UPDATE public.referral_accounts SET available_balance=available_balance-_amount,updated_at=now() WHERE customer_id=_customer;
  INSERT INTO public.referral_withdrawals(customer_id,amount,method,destination_name,destination_number,bank_name)
  VALUES(_customer,_amount,_method,trim(_destination_name),trim(_destination_number),nullif(trim(_bank_name),'')) RETURNING id INTO wid;
  RETURN wid;
END $$;

CREATE OR REPLACE FUNCTION public.referral_cancel_withdrawal(_customer uuid,_withdrawal uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE w public.referral_withdrawals;
BEGIN
  SELECT * INTO w FROM public.referral_withdrawals WHERE id=_withdrawal AND customer_id=_customer FOR UPDATE;
  IF NOT FOUND OR w.status<>'pending' THEN RAISE EXCEPTION 'WITHDRAWAL_NOT_PENDING'; END IF;
  UPDATE public.referral_withdrawals SET status='cancelled',reviewed_at=now() WHERE id=w.id;
  UPDATE public.referral_accounts SET available_balance=available_balance+w.amount,updated_at=now() WHERE customer_id=_customer;
END $$;

CREATE OR REPLACE FUNCTION public.referral_review_withdrawal(_withdrawal uuid,_status text,_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE w public.referral_withdrawals;
BEGIN
  IF _status NOT IN ('paid','rejected') THEN RAISE EXCEPTION 'INVALID_WITHDRAWAL_STATUS'; END IF;
  SELECT * INTO w FROM public.referral_withdrawals WHERE id=_withdrawal FOR UPDATE;
  IF NOT FOUND OR w.status<>'pending' THEN RAISE EXCEPTION 'WITHDRAWAL_NOT_PENDING'; END IF;
  UPDATE public.referral_withdrawals SET status=_status,admin_note=nullif(trim(_note),''),reviewed_at=now() WHERE id=w.id;
  IF _status='rejected' THEN
    UPDATE public.referral_accounts SET available_balance=available_balance+w.amount,updated_at=now() WHERE customer_id=w.customer_id;
  ELSE
    UPDATE public.referral_accounts SET total_withdrawn=total_withdrawn+w.amount,updated_at=now() WHERE customer_id=w.customer_id;
  END IF;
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
  PERFORM public.referral_reward_membership(m_id,'membership:'||m_id::text);
  RETURN 'paid';
END $$;

CREATE OR REPLACE FUNCTION public.sync_google_play_purchase(_customer uuid,_account text,_hash text,_encrypted text,_plan text,_linked text,_state text,_expiry timestamptz,_active boolean,_observed timestamptz,_event text,_source text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.google_play_entitlements; p public.google_play_purchases; max_exp timestamptz; old_exp timestamptz; mid uuid;
BEGIN
PERFORM pg_advisory_xact_lock(hashtext('google-play-owner:'||_customer::text));
PERFORM pg_advisory_xact_lock(hashtext('google-play-token:'||_hash));
SELECT * INTO e FROM public.google_play_entitlements WHERE customer_id=_customer FOR UPDATE;
IF NOT FOUND OR e.account_id<>_account THEN RAISE EXCEPTION 'PURCHASE_OWNER_MISMATCH'; END IF;
old_exp:=e.expires_at;
SELECT * INTO p FROM public.google_play_purchases WHERE token_hash=_hash FOR UPDATE;
IF FOUND AND p.customer_id<>_customer THEN RAISE EXCEPTION 'PURCHASE_OWNER_MISMATCH'; END IF;
IF _linked IS NOT NULL AND EXISTS(SELECT 1 FROM public.google_play_purchases WHERE token_hash=_linked AND customer_id<>_customer) THEN RAISE EXCEPTION 'PURCHASE_OWNER_MISMATCH'; END IF;
IF p.observed_at IS NOT NULL AND p.observed_at>_observed THEN RETURN false; END IF;
INSERT INTO public.google_play_purchases(token_hash,customer_id,encrypted_token,product_id,base_plan_id,linked_token_hash,state,expires_at,active,observed_at) VALUES(_hash,_customer,_encrypted,'xensy_reseller',_plan,_linked,_state,_expiry,_active,_observed) ON CONFLICT(token_hash) DO UPDATE SET state=_state,expires_at=_expiry,active=_active,base_plan_id=_plan,linked_token_hash=_linked,observed_at=_observed,updated_at=now();
IF _linked IS NOT NULL THEN UPDATE public.google_play_purchases SET active=false,updated_at=now() WHERE token_hash=_linked AND customer_id=_customer; END IF;
INSERT INTO public.google_play_purchase_history(event_key,token_hash,customer_id,state,expires_at,source) VALUES(_event,_hash,_customer,_state,_expiry,_source) ON CONFLICT(event_key) DO NOTHING;
SELECT max(g.expires_at) INTO max_exp FROM public.google_play_purchases g WHERE g.customer_id=_customer AND g.active AND g.expires_at>now() AND NOT EXISTS(SELECT 1 FROM public.google_play_purchases newer WHERE newer.linked_token_hash=g.token_hash);
mid:=e.membership_id;
IF mid IS NULL AND max_exp IS NOT NULL THEN INSERT INTO public.reseller_memberships(customer_id,plan_name_snapshot,duration_days,source,status,expires_at) VALUES(_customer,'Google Play Reseller',NULL,'google_play','active',max_exp) RETURNING id INTO mid; END IF;
IF mid IS NOT NULL THEN UPDATE public.reseller_memberships SET expires_at=coalesce(max_exp,_expiry),status=CASE WHEN max_exp IS NULL THEN 'expired' ELSE 'active' END,updated_at=now() WHERE id=mid AND source='google_play'; END IF;
UPDATE public.google_play_entitlements SET membership_id=mid,expires_at=coalesce(max_exp,_expiry),status=CASE WHEN max_exp IS NULL THEN 'inactive' ELSE 'active' END,updated_at=now() WHERE customer_id=_customer;
IF mid IS NOT NULL AND max_exp IS NOT NULL AND (old_exp IS NULL OR max_exp>old_exp+interval '1 minute') THEN PERFORM public.referral_reward_membership(mid,'google-play:'||_event); END IF;
RETURN max_exp IS NOT NULL;
END; $$;

REVOKE ALL ON FUNCTION public.referral_ensure_account(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.referral_bind(uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.referral_apply_creator(uuid,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.referral_review_creator(uuid,boolean,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.referral_reward_membership(uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.referral_request_withdrawal(uuid,integer,text,text,text,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.referral_cancel_withdrawal(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.referral_review_withdrawal(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.referral_ensure_account(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.referral_bind(uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.referral_apply_creator(uuid,text,text,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.referral_review_creator(uuid,boolean,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.referral_reward_membership(uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.referral_request_withdrawal(uuid,integer,text,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.referral_cancel_withdrawal(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.referral_review_withdrawal(uuid,text,text) TO service_role;
