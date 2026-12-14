ALTER TABLE public.jaspay_orders
  ADD COLUMN payment_method text NOT NULL DEFAULT 'balance',
  ADD COLUMN payment_status text NOT NULL DEFAULT 'paid',
  ADD COLUMN order_code text,
  ADD COLUMN kasera_id text,
  ADD COLUMN qr_image text,
  ADD COLUMN expires_at timestamptz,
  ADD COLUMN order_payload jsonb;

CREATE FUNCTION public.jaspay_claim_qris_fulfill(_order_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.jaspay_orders%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.jaspay_orders WHERE id = _order_id FOR UPDATE;
  IF NOT FOUND OR r.payment_method <> 'qris' OR r.payment_status <> 'pending' OR r.provider_order_id IS NOT NULL THEN
    RETURN false;
  END IF;
  UPDATE public.jaspay_orders
    SET payment_status = 'paid', status = 'processing', updated_at = now()
    WHERE id = r.id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.jaspay_claim_qris_fulfill(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jaspay_claim_qris_fulfill(uuid) TO service_role;