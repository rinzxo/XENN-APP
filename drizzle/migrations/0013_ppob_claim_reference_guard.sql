CREATE OR REPLACE FUNCTION public.ppob_claim_fulfillment(_order uuid,_customer uuid,_amount integer) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.ppob_orders SET payment_status='paid',fulfillment_status='sending',provider_trx_id=order_code,updated_at=now()
 WHERE id=_order AND customer_id=_customer AND total=_amount AND payment_status='pending' AND fulfillment_status='waiting';
 RETURN FOUND;
END; $$;
CREATE OR REPLACE FUNCTION public.ppob_refund_failed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE nb integer;
BEGIN
 IF OLD.refunded_at IS NOT NULL THEN
  NEW.fulfillment_status := 'failed'; NEW.refunded_at := OLD.refunded_at; NEW.payment_status := OLD.payment_status;
 ELSIF OLD.fulfillment_status='success' THEN
  NEW.fulfillment_status := OLD.fulfillment_status; NEW.payment_status := OLD.payment_status;
 ELSIF NEW.fulfillment_status='failed' AND NEW.payment_status='paid' AND NEW.refunded_at IS NULL THEN
  UPDATE public.customers SET balance=balance+NEW.total,updated_at=now() WHERE id=NEW.customer_id RETURNING balance INTO nb;
  INSERT INTO public.balance_ledger(customer_id,amount,kind,balance_after,ppob_order_id) VALUES(NEW.customer_id,NEW.total,'ppob_refund',nb,NEW.id);
  NEW.refunded_at := now();
 END IF;
 RETURN NEW;
END; $$;