ALTER TABLE public.customers ADD COLUMN creator_slug text UNIQUE;
CREATE INDEX balance_ledger_creator_market_order_idx ON public.balance_ledger(creator_market_order_id);
CREATE INDEX creator_audit_actor_idx ON public.creator_market_audit_logs(actor_customer_id);
CREATE INDEX creator_download_deliverable_idx ON public.creator_market_download_logs(deliverable_id);
CREATE INDEX creator_download_entitlement_idx ON public.creator_market_download_logs(entitlement_id);
CREATE INDEX creator_entitlement_product_idx ON public.creator_market_entitlements(product_id);
CREATE INDEX creator_order_item_product_idx ON public.creator_market_order_items(product_id);
CREATE INDEX creator_payment_order_idx ON public.creator_market_payments(order_id);
CREATE INDEX creator_revenue_ledger_idx ON public.creator_market_revenue_shares(ledger_id);
CREATE INDEX creator_report_product_idx ON public.creator_product_reports(product_id);
CREATE INDEX creator_report_reporter_idx ON public.creator_product_reports(reporter_id);
CREATE INDEX creator_review_buyer_idx ON public.creator_product_reviews(buyer_id);
ALTER FUNCTION public.creator_market_audit_immutable() SET search_path = public;

CREATE OR REPLACE FUNCTION public.creator_market_create_order(_buyer uuid, _product uuid, _idempotency text, _creator_percent integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.creator_products%ROWTYPE; o uuid; c integer; existing uuid;
BEGIN
  SELECT id INTO existing FROM public.creator_market_orders WHERE buyer_id=_buyer AND idempotency_key=_idempotency;
  IF FOUND THEN RETURN existing; END IF;
  SELECT * INTO p FROM public.creator_products WHERE id=_product AND status='published';
  IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCT_NOT_AVAILABLE'; END IF;
  IF p.creator_id=_buyer THEN RAISE EXCEPTION 'OWN_PRODUCT_PURCHASE'; END IF;
  c:=FLOOR(p.price*_creator_percent/100);
  INSERT INTO public.creator_market_orders(order_code,buyer_id,idempotency_key,subtotal,total,expires_at)
    VALUES('CM-'||UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text,'-','') FROM 1 FOR 16)),_buyer,_idempotency,p.price,p.price,now()+interval '65 minutes') RETURNING id INTO o;
  INSERT INTO public.creator_market_order_items(order_id,product_id,creator_id,title_snapshot,price_snapshot,creator_share_percent,creator_amount,platform_amount)
    VALUES(o,p.id,p.creator_id,p.title,p.price,_creator_percent,c,p.price-c);
  RETURN o;
END;
$$;
REVOKE ALL ON FUNCTION public.creator_market_create_order(uuid,uuid,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.creator_market_create_order(uuid,uuid,text,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.creator_market_finalize_paid(_order uuid, _provider_amount integer, _provider_order_id text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.creator_market_orders%ROWTYPE; i RECORD; l uuid; b integer;
BEGIN
  SELECT * INTO o FROM public.creator_market_orders WHERE id=_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF o.status='paid' THEN RETURN 'already_processed'; END IF;
  IF o.status NOT IN ('pending','expired') THEN RAISE EXCEPTION 'ORDER_NOT_PENDING'; END IF;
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