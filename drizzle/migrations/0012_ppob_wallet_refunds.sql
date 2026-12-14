ALTER TABLE public.ppob_orders ADD COLUMN payment_method text NOT NULL DEFAULT 'qris', ADD COLUMN refunded_at timestamptz;
ALTER TABLE public.balance_ledger ADD COLUMN ppob_order_id uuid REFERENCES public.ppob_orders(id);
CREATE UNIQUE INDEX balance_ledger_ppob_kind ON public.balance_ledger(ppob_order_id,kind) WHERE ppob_order_id IS NOT NULL;
CREATE FUNCTION public.ppob_refund_failed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE nb integer;
BEGIN
 IF TG_OP='UPDATE' AND OLD.refunded_at IS NOT NULL THEN
  NEW.fulfillment_status := 'failed'; NEW.refunded_at := OLD.refunded_at;
 ELSIF NEW.fulfillment_status='failed' AND NEW.payment_status='paid' AND NEW.refunded_at IS NULL THEN
  UPDATE public.customers SET balance=balance+NEW.total,updated_at=now() WHERE id=NEW.customer_id RETURNING balance INTO nb;
  INSERT INTO public.balance_ledger(customer_id,amount,kind,balance_after,ppob_order_id) VALUES(NEW.customer_id,NEW.total,'ppob_refund',nb,NEW.id);
  NEW.refunded_at := now();
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER ppob_refund_failed BEFORE UPDATE ON public.ppob_orders FOR EACH ROW EXECUTE FUNCTION public.ppob_refund_failed();
REVOKE ALL ON FUNCTION public.ppob_refund_failed() FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.ppob_balance_create(_customer uuid,_request uuid,_code text,_game integer,_denom integer,_product text,_name text,_target text,_server text,_cost integer,_total integer) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE oid uuid; nb integer;
BEGIN
 IF _total<1000 OR _total>1000000 OR _cost<=0 THEN RAISE EXCEPTION 'INVALID_AMOUNT'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('ppob-request:'||_customer::text||':'||_request::text));
 SELECT id INTO oid FROM public.ppob_orders WHERE customer_id=_customer AND request_id=_request;
 IF FOUND THEN RETURN oid; END IF;
 UPDATE public.customers SET balance=balance-_total,updated_at=now() WHERE id=_customer AND balance>=_total RETURNING balance INTO nb;
 IF NOT FOUND THEN RAISE EXCEPTION 'INSUFFICIENT_BALANCE'; END IF;
 INSERT INTO public.ppob_orders(customer_id,request_id,order_code,game_id,denom_id,product_code,product_name,target_id,server_id,cost,total,payment_status,payment_method)
 VALUES(_customer,_request,_code,_game,_denom,_product,_name,_target,_server,_cost,_total,'paid','balance') RETURNING id INTO oid;
 INSERT INTO public.balance_ledger(customer_id,amount,kind,balance_after,ppob_order_id) VALUES(_customer,-_total,'ppob_purchase',nb,oid);
 RETURN oid;
END; $$;
REVOKE ALL ON FUNCTION public.ppob_balance_create(uuid,uuid,text,integer,integer,text,text,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ppob_balance_create(uuid,uuid,text,integer,integer,text,text,text,text,integer,integer) TO service_role;