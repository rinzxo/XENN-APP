CREATE TABLE public.ppob_catalog_cache (id text PRIMARY KEY CHECK (id='kios_mitu'), payload jsonb, refreshed_at timestamptz, next_refresh_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.ppob_catalog_cache TO service_role;
ALTER TABLE public.ppob_catalog_cache ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ppob_catalog_cache FROM anon, authenticated;
CREATE FUNCTION public.ppob_acquire_sync() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE acquired boolean;
BEGIN
 INSERT INTO public.ppob_catalog_cache(id) VALUES('kios_mitu') ON CONFLICT DO NOTHING;
 UPDATE public.ppob_catalog_cache SET next_refresh_at=now()+interval '31 minutes' WHERE id='kios_mitu' AND next_refresh_at<=now();
 acquired := FOUND;
 RETURN acquired;
END; $$;
REVOKE ALL ON FUNCTION public.ppob_acquire_sync() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ppob_acquire_sync() TO service_role;
CREATE TABLE public.ppob_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES public.customers(id), request_id uuid NOT NULL,
 order_code text UNIQUE NOT NULL, game_id integer NOT NULL, denom_id integer NOT NULL, product_name text NOT NULL,
 target_id text NOT NULL CHECK(length(target_id) BETWEEN 3 AND 80), server_id text NOT NULL DEFAULT '', cost integer NOT NULL CHECK(cost>0),
 total integer NOT NULL CHECK(total>=1000), payment_status text NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending','paid','expired','failed')),
 fulfillment_status text NOT NULL DEFAULT 'waiting' CHECK(fulfillment_status IN ('waiting','sending','processing','success','failed','review')),
 payment_provider_id text, qris_image text, expires_at timestamptz, provider_trx_id text, voucher text, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(customer_id,request_id)
);
GRANT ALL ON public.ppob_orders TO service_role;
ALTER TABLE public.ppob_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ppob_orders FROM anon, authenticated;
CREATE INDEX ppob_orders_customer_created ON public.ppob_orders(customer_id,created_at DESC);
CREATE FUNCTION public.ppob_claim_fulfillment(_order uuid,_customer uuid,_amount integer) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.ppob_orders SET payment_status='paid',fulfillment_status='sending',updated_at=now()
 WHERE id=_order AND customer_id=_customer AND total=_amount AND payment_status='pending' AND fulfillment_status='waiting';
 RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.ppob_claim_fulfillment(uuid,uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ppob_claim_fulfillment(uuid,uuid,integer) TO service_role;