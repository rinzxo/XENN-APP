CREATE OR REPLACE FUNCTION public.referral_ensure_account(_customer uuid)
RETURNS public.referral_accounts LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.referral_accounts; new_code text;
BEGIN
  SELECT * INTO a FROM public.referral_accounts WHERE customer_id=_customer;
  IF FOUND THEN RETURN a; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.customers WHERE id=_customer) THEN RAISE EXCEPTION 'CUSTOMER_NOT_FOUND'; END IF;
  LOOP
    new_code := 'XEN' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
    EXIT WHEN NOT EXISTS(SELECT 1 FROM public.referral_accounts WHERE code=new_code);
  END LOOP;
  INSERT INTO public.referral_accounts(customer_id,code) VALUES(_customer,new_code) RETURNING * INTO a;
  RETURN a;
END $$;
REVOKE ALL ON FUNCTION public.referral_ensure_account(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.referral_ensure_account(uuid) TO service_role;