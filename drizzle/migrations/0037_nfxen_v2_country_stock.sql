-- NF XEN V2: Country-based encrypted stock pool (Bulk Link, Email:Password, Cookies)
-- Server-only tables (RLS on, no anon/authenticated grants).

CREATE TABLE IF NOT EXISTS public.nfxen_v2_countries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  flag text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.nfxen_v2_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_id uuid NOT NULL REFERENCES public.nfxen_v2_countries(id) ON DELETE CASCADE,
  stock_type text NOT NULL DEFAULT 'link' CHECK (stock_type IN ('link', 'email_password', 'cookies')),
  email_or_username text,
  enc_password text,
  enc_cookies text,
  enc_link text,
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'sold')),
  sold_to_customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  sold_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS nfxen_v2_stock_country_status_idx
  ON public.nfxen_v2_stock (country_id, status, created_at);

ALTER TABLE public.nfxen_v2_countries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nfxen_v2_stock ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.nfxen_v2_countries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.nfxen_v2_stock FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.nfxen_v2_countries TO service_role;
GRANT ALL ON TABLE public.nfxen_v2_stock TO service_role;

-- SQL aggregation for exact stock totals per country (never capped at 1000 rows).
CREATE OR REPLACE FUNCTION public.nfxen_v2_country_summary()
RETURNS TABLE (
  id uuid,
  code text,
  name text,
  flag text,
  is_active boolean,
  display_order integer,
  available_count bigint,
  sold_count bigint,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    c.id,
    c.code,
    c.name,
    c.flag,
    c.is_active,
    c.display_order,
    COUNT(s.id) FILTER (WHERE s.status = 'available') AS available_count,
    COUNT(s.id) FILTER (WHERE s.status = 'sold') AS sold_count,
    c.created_at
  FROM public.nfxen_v2_countries c
  LEFT JOIN public.nfxen_v2_stock s ON s.country_id = c.id
  GROUP BY c.id
  ORDER BY c.display_order ASC, c.created_at ASC;
$$;

-- Locking dispense for NF XEN V2 by country:
-- Enforces active membership, shared 10x/day WIB limit for Trial & Gift Pass (unlimited for paid),
-- and FOR UPDATE SKIP LOCKED so a stock item can never be given to two customers.
CREATE OR REPLACE FUNCTION public.dispense_nfxen_v2_stock(
  _customer uuid,
  _country_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  c public.nfxen_v2_countries;
  s public.nfxen_v2_stock;
  has_paid boolean := false;
  has_trial_or_gift boolean := false;
  today_wib date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  cur_used integer := 0;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.reseller_memberships
    WHERE customer_id = _customer
      AND status = 'active'
      AND source NOT IN ('trial', 'gift_pass')
      AND (expires_at IS NULL OR expires_at > now())
  ) INTO has_paid;

  IF NOT has_paid THEN
    SELECT EXISTS (
      SELECT 1 FROM public.reseller_memberships
      WHERE customer_id = _customer
        AND status = 'active'
        AND source IN ('trial', 'gift_pass')
        AND (expires_at IS NULL OR expires_at > now())
    ) INTO has_trial_or_gift;

    IF NOT has_trial_or_gift THEN
      RAISE EXCEPTION 'NOT_RESELLER';
    END IF;
  END IF;

  SELECT * INTO c FROM public.nfxen_v2_countries WHERE id = _country_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'COUNTRY_NOT_FOUND';
  END IF;

  SELECT * INTO s
  FROM public.nfxen_v2_stock
  WHERE country_id = _country_id AND status = 'available'
  ORDER BY created_at ASC, id ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'OUT_OF_STOCK';
  END IF;

  IF NOT has_paid THEN
    PERFORM pg_advisory_xact_lock(hashtext('nf_quota:' || _customer::text));
    SELECT used_count INTO cur_used
      FROM public.nf_create_daily_usage
      WHERE customer_id = _customer AND usage_date = today_wib
      FOR UPDATE;
    cur_used := coalesce(cur_used, 0);
    IF cur_used >= 10 THEN
      RAISE EXCEPTION 'TRIAL_LIMIT';
    END IF;
    INSERT INTO public.nf_create_daily_usage(customer_id, usage_date, used_count, updated_at)
    VALUES (_customer, today_wib, 1, now())
    ON CONFLICT (customer_id, usage_date)
    DO UPDATE SET used_count = public.nf_create_daily_usage.used_count + 1, updated_at = now();
  END IF;

  UPDATE public.nfxen_v2_stock
  SET status = 'sold',
      sold_to_customer_id = _customer,
      sold_at = now()
  WHERE id = s.id;

  RETURN json_build_object(
    'id', s.id,
    'country_code', c.code,
    'country_name', c.name,
    'country_flag', c.flag,
    'stock_type', s.stock_type,
    'email', s.email_or_username,
    'enc_password', s.enc_password,
    'enc_cookies', s.enc_cookies,
    'enc_link', s.enc_link,
    'notes', s.notes
  );
END
$function$;

REVOKE EXECUTE ON FUNCTION public.nfxen_v2_country_summary() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.dispense_nfxen_v2_stock(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nfxen_v2_country_summary() TO service_role;
GRANT EXECUTE ON FUNCTION public.dispense_nfxen_v2_stock(uuid, uuid) TO service_role;
