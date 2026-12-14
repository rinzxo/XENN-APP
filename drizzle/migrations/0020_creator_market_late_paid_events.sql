CREATE OR REPLACE FUNCTION public.creator_market_finalize_paid(_order uuid, _provider_amount integer, _provider_order_id text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.creator_market_orders%ROWTYPE; i RECORD; l uuid; b integer;
BEGIN
  SELECT * INTO o FROM public.creator_market_orders WHERE id=_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF o.status='paid' THEN RETURN 'already_processed'; END IF;
  IF o.status NOT IN ('pending','expired','failed') THEN RAISE EXCEPTION 'ORDER_NOT_PENDING'; END IF;
  IF _provider_amount IS NULL OR _provider_amount<>o.total THEN RAISE EXCEPTION 'AMOUNT_MISMATCH'; END IF;
  UPDATE public.creator_market_orders SET status='paid',paid_at=now(),provider_order_id=COALESCE(_provider_order_id,provider_order_id),updated_at=now() WHERE id=o.id;
  FOR i IN SELECT * FROM public.creator_market_order_items WHERE order_id=o.id LOOP
    INSERT INTO public.creator_market_entitlements(order_item_id,buyer_id,product_id) VALUES(i.id,o.buyer_id,i.product_id) ON CONFLICT(order_item_id) DO NOTHING;
    UPDATE public.customers SET balance=balance+i.creator_amount,updated_at=now() WHERE id=i.creator_id RETURNING balance INTO b;
    INSERT INTO public.balance_ledger(customer_id,amount,kind,balance_after,creator_market_order_id) VALUES(i.creator_id,i.creator_amount,'creator_market_revenue',b,o.id) RETURNING id INTO l;
    INSERT INTO public.creator_market_revenue_shares(order_item_id,creator_id,gross_amount,creator_amount,platform_amount,ledger_id)
      VALUES(i.id,i.creator_id,i.price_snapshot,i.creator_amount,i.platform_amount,l) ON CONFLICT(order_item_id) DO NOTHING;
  END LOOP;
  RETURN 'processed';
END;
$$;
REVOKE ALL ON FUNCTION public.creator_market_finalize_paid(uuid,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.creator_market_finalize_paid(uuid,integer,text) TO service_role;