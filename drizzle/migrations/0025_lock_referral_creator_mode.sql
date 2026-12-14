-- Referral mode becomes a permanent, server-side choice.
-- Once a customer picks "Kreator Preset", they can never go back to "Member Biasa".
ALTER TABLE public.referral_accounts
  ADD COLUMN IF NOT EXISTS referral_mode text CHECK (referral_mode IN ('member','creator'));

-- Customers who already applied for the creator program keep the creator mode.
UPDATE public.referral_accounts
SET referral_mode = 'creator'
WHERE referral_mode IS NULL AND creator_status <> 'member';

CREATE OR REPLACE FUNCTION public.referral_set_mode(_customer uuid, _mode text)
RETURNS public.referral_accounts
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.referral_accounts;
BEGIN
  IF _mode IS NULL OR _mode NOT IN ('member','creator') THEN
    RAISE EXCEPTION 'REFERRAL_MODE_INVALID';
  END IF;

  PERFORM public.referral_ensure_account(_customer);
  SELECT * INTO a FROM public.referral_accounts WHERE customer_id = _customer;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CUSTOMER_NOT_FOUND';
  END IF;

  IF a.referral_mode = 'creator' THEN
    RAISE EXCEPTION 'REFERRAL_MODE_LOCKED';
  END IF;

  IF a.referral_mode IS DISTINCT FROM _mode THEN
    UPDATE public.referral_accounts
    SET referral_mode = _mode, updated_at = now()
    WHERE customer_id = _customer;
    SELECT * INTO a FROM public.referral_accounts WHERE customer_id = _customer;
  END IF;

  RETURN a;
END $$;

REVOKE ALL ON FUNCTION public.referral_set_mode(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.referral_set_mode(uuid, text) TO service_role;
