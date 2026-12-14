CREATE OR REPLACE FUNCTION public.creator_market_refund(_order uuid, _admin uuid, _reason text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.creator_market_orders%ROWTYPE; r RECORD; b integer; old_balance integer; deducted integer;
BEGIN
  SELECT * INTO o FROM public.creator_market_orders WHERE id=_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF o.status='refunded' THEN RETURN 'already_processed'; END IF;
  IF o.status<>'paid' THEN RAISE EXCEPTION 'ORDER_NOT_PAID'; END IF;
  UPDATE public.customers SET balance=balance+o.total,updated_at=now() WHERE id=o.buyer_id RETURNING balance INTO b;
  INSERT INTO public.balance_ledger(customer_id,amount,kind,balance_after,creator_market_order_id) VALUES(o.buyer_id,o.total,'creator_market_refund',b,o.id);
  FOR r IN SELECT rs.id,rs.order_item_id,rs.creator_id,rs.creator_amount FROM public.creator_market_revenue_shares rs JOIN public.creator_market_order_items oi ON oi.id=rs.order_item_id WHERE oi.order_id=o.id AND rs.status='settled' FOR UPDATE OF rs LOOP
    SELECT balance INTO old_balance FROM public.customers WHERE id=r.creator_id FOR UPDATE;
    deducted:=LEAST(old_balance,r.creator_amount);
    UPDATE public.customers SET balance=old_balance-deducted,updated_at=now() WHERE id=r.creator_id RETURNING balance INTO b;
    IF deducted>0 THEN
      INSERT INTO public.balance_ledger(customer_id,amount,kind,balance_after,creator_market_order_id) VALUES(r.creator_id,-deducted,'creator_market_reversal',b,o.id);
    END IF;
    UPDATE public.creator_market_revenue_shares SET status='reversed',reversed_at=now() WHERE id=r.id;
  END LOOP;
  UPDATE public.creator_market_entitlements SET status='refunded',revoked_at=now() WHERE id IN (SELECT e.id FROM public.creator_market_entitlements e JOIN public.creator_market_order_items i ON i.id=e.order_item_id WHERE i.order_id=o.id);
  UPDATE public.creator_market_orders SET status='refunded',updated_at=now() WHERE id=o.id;
  INSERT INTO public.creator_market_refunds(order_id,admin_id,amount,reason) VALUES(o.id,_admin,o.total,COALESCE(NULLIF(_reason,''),'Refund admin'));
  RETURN 'processed';
END;
$$;
REVOKE ALL ON FUNCTION public.creator_market_refund(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.creator_market_refund(uuid,uuid,text) TO service_role;