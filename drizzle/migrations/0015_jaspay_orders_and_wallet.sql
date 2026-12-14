CREATE TABLE public.jaspay_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL,
  provider_order_id text,
  product_key text NOT NULL,
  product_name text NOT NULL,
  qty integer NOT NULL CHECK (qty >= 1 AND qty <= 20),
  cost integer NOT NULL CHECK (cost > 0),
  total integer NOT NULL CHECK (total >= cost),
  status text NOT NULL DEFAULT 'pending',
  refunded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, idempotency_key)
);

GRANT ALL ON public.jaspay_orders TO service_role;
ALTER TABLE public.jaspay_orders ENABLE ROW LEVEL SECURITY;

CREATE INDEX jaspay_orders_customer_created_idx ON public.jaspay_orders (customer_id, created_at DESC);
CREATE UNIQUE INDEX jaspay_orders_provider_id_idx ON public.jaspay_orders (provider_order_id) WHERE provider_order_id IS NOT NULL;

ALTER TABLE public.balance_ledger ADD COLUMN jaspay_order_id uuid REFERENCES public.jaspay_orders(id);
CREATE UNIQUE INDEX balance_ledger_jaspay_kind ON public.balance_ledger (jaspay_order_id, kind) WHERE jaspay_order_id IS NOT NULL;

ALTER TABLE public.balance_ledger DROP CONSTRAINT balance_ledger_kind_check;
ALTER TABLE public.balance_ledger ADD CONSTRAINT balance_ledger_kind_check
  CHECK (kind IN ('topup','purchase','adjust','ppob_purchase','ppob_refund','jaspay_purchase','jaspay_refund'));

CREATE FUNCTION public.jaspay_balance_create(
  _customer uuid,
  _idempotency text,
  _product text,
  _name text,
  _qty integer,
  _cost integer,
  _total integer
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE oid uuid; nb integer;
BEGIN
  IF _qty < 1 OR _qty > 20 OR _cost <= 0 OR _total < _cost OR _total > 10000000 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('jaspay-req:' || _customer::text || ':' || _idempotency));
  SELECT id INTO oid FROM public.jaspay_orders WHERE customer_id = _customer AND idempotency_key = _idempotency;
  IF FOUND THEN RETURN oid; END IF;
  UPDATE public.customers SET balance = balance - _total, updated_at = now()
    WHERE id = _customer AND balance >= _total RETURNING balance INTO nb;
  IF NOT FOUND THEN RAISE EXCEPTION 'INSUFFICIENT_BALANCE'; END IF;
  INSERT INTO public.jaspay_orders (customer_id, idempotency_key, product_key, product_name, qty, cost, total, status)
    VALUES (_customer, _idempotency, _product, _name, _qty, _cost, _total, 'pending') RETURNING id INTO oid;
  INSERT INTO public.balance_ledger (customer_id, amount, kind, balance_after, jaspay_order_id)
    VALUES (_customer, -_total, 'jaspay_purchase', nb, oid);
  RETURN oid;
END;
$$;
REVOKE ALL ON FUNCTION public.jaspay_balance_create(uuid, text, text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jaspay_balance_create(uuid, text, text, text, integer, integer, integer) TO service_role;

CREATE FUNCTION public.jaspay_refund_order(_order_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.jaspay_orders%ROWTYPE; nb integer;
BEGIN
  SELECT * INTO r FROM public.jaspay_orders WHERE id = _order_id FOR UPDATE;
  IF NOT FOUND OR r.refunded_at IS NOT NULL THEN RETURN false; END IF;
  UPDATE public.customers SET balance = balance + r.total, updated_at = now()
    WHERE id = r.customer_id RETURNING balance INTO nb;
  INSERT INTO public.balance_ledger (customer_id, amount, kind, balance_after, jaspay_order_id)
    VALUES (r.customer_id, r.total, 'jaspay_refund', nb, r.id);
  UPDATE public.jaspay_orders SET status = 'failed', refunded_at = now(), updated_at = now() WHERE id = r.id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.jaspay_refund_order(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.jaspay_refund_order(uuid) TO service_role;