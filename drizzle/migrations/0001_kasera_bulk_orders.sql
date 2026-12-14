ALTER TABLE public.orders ADD COLUMN quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0), ADD COLUMN unit_price_snapshot integer;
UPDATE public.orders SET unit_price_snapshot = price_snapshot;
COMMENT ON COLUMN public.orders.price_snapshot IS 'Order total in rupiah; unit price is unit_price_snapshot.';
CREATE TABLE public.order_stock_items (
 order_id uuid NOT NULL REFERENCES public.orders(id),
 product_stock_id uuid NOT NULL REFERENCES public.product_stock(id),
 unit_index integer NOT NULL CHECK (unit_index > 0),
 PRIMARY KEY (order_id, product_stock_id), UNIQUE (order_id, unit_index)
);
GRANT ALL ON public.order_stock_items TO service_role;
REVOKE ALL ON public.order_stock_items FROM anon, authenticated;
ALTER TABLE public.order_stock_items ENABLE ROW LEVEL SECURITY;
INSERT INTO public.order_stock_items(order_id, product_stock_id, unit_index) SELECT order_id, product_stock_id, 1 FROM public.library_items WHERE item_type='product' AND product_stock_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.create_bulk_product_order(_customer uuid, _product uuid, _order_code text, _reserve_minutes integer, _quantity integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.products; stock_ids uuid[]; o_id uuid; total bigint;
BEGIN
 IF _quantity IS NULL OR _quantity < 1 THEN RAISE EXCEPTION 'INVALID_QUANTITY'; END IF;
 IF _reserve_minutes < 1 OR _reserve_minutes > 1440 THEN RAISE EXCEPTION 'INVALID_EXPIRY'; END IF;
 SELECT * INTO p FROM public.products WHERE id=_product AND archived_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PRODUCT_NOT_FOUND'; END IF;
 IF NOT p.is_active THEN RAISE EXCEPTION 'PRODUCT_INACTIVE'; END IF;
 total := p.price::bigint * _quantity;
 IF total < 1000 THEN RAISE EXCEPTION 'MINIMUM_TOTAL:%', ceil(1000.0/p.price); END IF;
 IF total > 1000000 THEN RAISE EXCEPTION 'TOTAL_TOO_LARGE'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.reseller_memberships WHERE customer_id=_customer AND status='active' AND (expires_at IS NULL OR expires_at>now())) THEN RAISE EXCEPTION 'NOT_RESELLER'; END IF;
 SELECT array_agg(id ORDER BY created_at,id) INTO stock_ids FROM (
 SELECT id,created_at FROM public.product_stock WHERE product_id=_product AND status='available' ORDER BY created_at,id LIMIT _quantity FOR UPDATE SKIP LOCKED
 ) locked;
 IF coalesce(cardinality(stock_ids),0) <> _quantity THEN RAISE EXCEPTION 'OUT_OF_STOCK'; END IF;
 INSERT INTO public.orders(order_code,customer_id,order_type,product_id,product_name_snapshot,duration_snapshot,logo_snapshot,price_snapshot,unit_price_snapshot,quantity,reserved_stock_id,provider,expires_at)
 VALUES(_order_code,_customer,'product',p.id,p.name || CASE WHEN p.package_label<>'' THEN ' ('||p.package_label||')' ELSE '' END,p.duration_label,p.logo_url,total,p.price,_quantity,stock_ids[1],'kasera',now()+make_interval(mins=>_reserve_minutes)) RETURNING id INTO o_id;
 INSERT INTO public.order_stock_items(order_id,product_stock_id,unit_index) SELECT o_id,id,ordinality FROM unnest(stock_ids) WITH ORDINALITY t(id,ordinality);
 UPDATE public.product_stock SET status='reserved',reserved_order_id=o_id,reserved_until=now()+make_interval(mins=>_reserve_minutes),updated_at=now() WHERE id=ANY(stock_ids);
 RETURN o_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_bulk_product_order(uuid,uuid,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_bulk_product_order(uuid,uuid,text,integer,integer) TO service_role;
CREATE OR REPLACE FUNCTION public.finalize_paid_order(_order uuid, _provider_amount integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders; ids uuid[]; extra uuid[]; need integer;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
 IF o.payment_status='paid' AND o.fulfillment_status='delivered' THEN RETURN 'already'; END IF;
 IF _provider_amount IS NULL OR _provider_amount <> coalesce(o.provider_amount,o.price_snapshot) THEN RAISE EXCEPTION 'AMOUNT_MISMATCH'; END IF;
 SELECT array_agg(id) INTO ids FROM (SELECT id FROM public.product_stock WHERE product_id=o.product_id AND ((status='reserved' AND reserved_order_id=o.id) OR (status='sold' AND sold_order_id=o.id)) ORDER BY created_at,id FOR UPDATE) owned;
 need:=o.quantity-coalesce(cardinality(ids),0);
 IF need>0 THEN
 SELECT array_agg(id) INTO extra FROM (SELECT id FROM public.product_stock WHERE product_id=o.product_id AND status='available' ORDER BY created_at,id LIMIT need FOR UPDATE SKIP LOCKED) available;
 ids:=coalesce(ids,ARRAY[]::uuid[])||coalesce(extra,ARRAY[]::uuid[]);
 END IF;
 UPDATE public.orders SET payment_status='paid',paid_at=coalesce(paid_at,now()),provider_amount=_provider_amount,updated_at=now() WHERE id=o.id;
 IF coalesce(cardinality(ids),0)<>o.quantity THEN
 UPDATE public.orders SET fulfillment_status='failed',updated_at=now() WHERE id=o.id;
 RETURN 'paid_no_stock';
 END IF;
 DELETE FROM public.order_stock_items WHERE order_id=o.id;
 INSERT INTO public.order_stock_items(order_id,product_stock_id,unit_index) SELECT o.id,id,ordinality FROM unnest(ids) WITH ORDINALITY t(id,ordinality);
 UPDATE public.product_stock SET status='sold',sold_order_id=o.id,reserved_order_id=o.id,reserved_until=NULL,updated_at=now() WHERE id=ANY(ids);
 INSERT INTO public.library_items(customer_id,order_id,item_type,product_id,product_stock_id,product_name_snapshot,duration_snapshot,logo_snapshot)
 VALUES(o.customer_id,o.id,'product',o.product_id,ids[1],o.product_name_snapshot,o.duration_snapshot,o.logo_snapshot) ON CONFLICT(order_id) DO NOTHING;
 UPDATE public.orders SET fulfillment_status='delivered',reserved_stock_id=ids[1],updated_at=now() WHERE id=o.id;
 RETURN 'paid';
END $$;
CREATE OR REPLACE FUNCTION public.expire_order(_order uuid,_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders;
BEGIN
 IF _status NOT IN ('expired','failed') THEN RAISE EXCEPTION 'INVALID_STATUS'; END IF;
 SELECT * INTO o FROM public.orders WHERE id=_order FOR UPDATE;
 IF NOT FOUND OR o.payment_status<>'pending' THEN RETURN; END IF;
 UPDATE public.orders SET payment_status=_status,fulfillment_status='cancelled',updated_at=now() WHERE id=_order;
 UPDATE public.product_stock SET status='available',reserved_order_id=NULL,reserved_until=NULL,updated_at=now() WHERE reserved_order_id=_order AND status='reserved';
END $$;
CREATE OR REPLACE FUNCTION public.release_stale_reservations()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r record;
BEGIN
 -- Kasera stock is released only after a provider-confirmed terminal status.
 FOR r IN SELECT id FROM public.orders WHERE payment_status='pending' AND provider<>'kasera' AND expires_at<now()-interval '10 minutes' ORDER BY id FOR UPDATE SKIP LOCKED LOOP
 PERFORM public.expire_order(r.id,'expired');
 END LOOP;
END $$;