ALTER TABLE public.balance_ledger DROP CONSTRAINT IF EXISTS balance_ledger_kind_check;
ALTER TABLE public.balance_ledger ADD CONSTRAINT balance_ledger_kind_check CHECK (kind = ANY (ARRAY[
  'topup'::text,
  'purchase'::text,
  'adjust'::text,
  'ppob_purchase'::text,
  'ppob_refund'::text,
  'jaspay_purchase'::text,
  'jaspay_refund'::text,
  'creator_market_revenue'::text,
  'creator_market_refund'::text,
  'creator_market_reversal'::text,
  'referral_signup_bonus'::text
]));

CREATE OR REPLACE FUNCTION public.referral_bind_signup(_invitee uuid, _code text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  a public.referral_accounts;
  inserted integer := 0;
  nb integer;
BEGIN
  SELECT * INTO a FROM public.referral_accounts WHERE code = upper(trim(_code));
  IF NOT FOUND THEN RAISE EXCEPTION 'REFERRAL_NOT_FOUND'; END IF;
  IF a.customer_id = _invitee THEN RAISE EXCEPTION 'SELF_REFERRAL'; END IF;
  PERFORM 1 FROM public.customers WHERE id = _invitee FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CUSTOMER_NOT_FOUND'; END IF;
  IF EXISTS (SELECT 1 FROM public.referral_attributions WHERE invitee_customer_id = _invitee) THEN
    RETURN 'already';
  END IF;
  INSERT INTO public.referral_attributions(invitee_customer_id, referrer_customer_id, referral_code_snapshot)
  VALUES (_invitee, a.customer_id, a.code)
  ON CONFLICT (invitee_customer_id) DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted = 1 THEN
    UPDATE public.customers SET balance = balance + 800, updated_at = now() WHERE id = _invitee RETURNING balance INTO nb;
    INSERT INTO public.balance_ledger(customer_id, amount, kind, balance_after)
    VALUES (_invitee, 800, 'referral_signup_bonus', nb);
    RETURN 'bound_with_bonus';
  END IF;
  RETURN 'already';
END $$;

REVOKE ALL ON FUNCTION public.referral_bind_signup(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.referral_bind_signup(uuid, text) TO service_role;