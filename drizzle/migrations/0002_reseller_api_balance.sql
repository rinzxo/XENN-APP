ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0);
ALTER TABLE public.orders DROP CONSTRAINT orders_order_type_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_order_type_check CHECK (order_type = ANY (ARRAY['product','reseller_access','balance_topup']));
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS via_api boolean NOT NULL DEFAULT false;

CREATE TABLE public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL UNIQUE REFERENCES public.customers(id) ON DELETE CASCADE,
  key_hash text NOT NULL UNIQUE,
  key_prefix text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);
GRANT ALL ON public.api_keys TO service_role;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.balance_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  amount integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('topup','purchase','adjust')),
  order_id uuid REFERENCES public.orders(id),
  balance_after integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX balance_ledger_topup_once ON public.balance_ledger(order_id) WHERE kind='topup';
GRANT ALL ON public.balance_ledger TO service_role;
ALTER TABLE public.balance_ledger ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.finalize_topup(_order uuid, _provider_amount integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o public.orders; nb integer;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_order AND order_type='balance_topup' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
 IF o.payment_status='paid' THEN RETURN 'already'; END IF;
 IF _provider_amount IS NULL OR _provider_amount <> coalesce(o.provider_amount,o.price_snapshot) THEN RAISE EXCEPTION 'AMOUNT_MISMATCH'; END IF;
 UPDATE public.orders SET payment_status='paid',fulfillment_status='delivered',paid_at=now(),updated_at=now() WHERE id=o.id;
 UPDATE public.customers SET balance=balance+o.price_snapshot,updated_at=now() WHERE id=o.customer_id RETURNING balance INTO nb;
 INSERT INTO public.balance_ledger(customer_id,amount,kind,order_id,balance_after) VALUES(o.customer_id,o.price_snapshot,'topup',o.id,nb);
 RETURN 'paid';
END $$;

CREATE OR REPLACE FUNCTION public.balance_purchase(_customer uuid, _product uuid, _order_code text, _quantity integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p public.products; c public.customers; stock_ids uuid[]; o_id uuid; total bigint;
BEGIN
 IF _quantity IS NULL OR _quantity < 1 OR _quantity > 1000 THEN RAISE EXCEPTION 'INVALID_QUANTITY'; END IF;
 SELECT * INTO c FROM public.customers WHERE id=_customer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CUSTOMER_NOT_FOUND'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.reseller_memberships WHERE customer_id=_customer AND status='active' AND (expires_at IS NULL OR expires_at>now())) THEN RAISE EXCEPTION 'NOT_RESELLER'; END IF;
 SELECT * INTO p FROM public.products WHERE id=_product AND archived_at IS NULL FOR SHARE;
 IF NOT FOUND OR NOT p.is_active THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;
 total := p.price::bigint * _quantity;
 IF total > c.balance THEN RAISE EXCEPTION 'INSUFFICIENT_BALANCE'; END IF;
 SELECT array_agg(id ORDER BY created_at,id) INTO stock_ids FROM (
  SELECT id,created_at FROM public.product_stock WHERE product_id=_product AND status='available' ORDER BY created_at,id LIMIT _quantity FOR UPDATE SKIP LOCKED) l;
 IF coalesce(cardinality(stock_ids),0) <> _quantity THEN RAISE EXCEPTION 'OUT_OF_STOCK'; END IF;
 INSERT INTO public.orders(order_code,customer_id,order_type,product_id,product_name_snapshot,duration_snapshot,logo_snapshot,price_snapshot,unit_price_snapshot,quantity,reserved_stock_id,provider,provider_amount,payment_status,fulfillment_status,paid_at,via_api)
 VALUES(_order_code,_customer,'product',p.id,p.name || CASE WHEN p.package_label<>'' THEN ' ('||p.package_label||')' ELSE '' END,p.duration_label,p.logo_url,total,p.price,_quantity,stock_ids[1],'balance',total,'paid','delivered',now(),true) RETURNING id INTO o_id;
 INSERT INTO public.order_stock_items(order_id,product_stock_id,unit_index) SELECT o_id,id,ordinality FROM unnest(stock_ids) WITH ORDINALITY t(id,ordinality);
 UPDATE public.product_stock SET status='sold',sold_order_id=o_id,reserved_order_id=o_id,reserved_until=NULL,updated_at=now() WHERE id=ANY(stock_ids);
 INSERT INTO public.library_items(customer_id,order_id,item_type,product_id,product_stock_id,product_name_snapshot,duration_snapshot,logo_snapshot)
  VALUES(_customer,o_id,'product',p.id,stock_ids[1],p.name,p.duration_label,p.logo_url);
 UPDATE public.customers SET balance=balance-total::integer,updated_at=now() WHERE id=_customer;
 INSERT INTO public.balance_ledger(customer_id,amount,kind,order_id,balance_after) VALUES(_customer,-total::integer,'purchase',o_id,c.balance-total::integer);
 RETURN o_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.finalize_topup(uuid,integer), public.balance_purchase(uuid,uuid,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_topup(uuid,integer), public.balance_purchase(uuid,uuid,text,integer) TO service_role;