CREATE OR REPLACE FUNCTION public.product_stock_summary()
RETURNS TABLE(product_id uuid, available bigint, sold bigint, reserved bigint, email bigint, cookies bigint, link bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    s.product_id,
    count(*) FILTER (WHERE s.status = 'available'),
    count(*) FILTER (WHERE s.status = 'sold'),
    count(*) FILTER (WHERE s.status = 'reserved'),
    count(*) FILTER (WHERE s.status = 'available' AND s.stock_type = 'email_password'),
    count(*) FILTER (WHERE s.status = 'available' AND s.stock_type = 'cookies'),
    count(*) FILTER (WHERE s.status = 'available' AND s.stock_type = 'link')
  FROM public.product_stock s
  GROUP BY s.product_id;
$$;

REVOKE EXECUTE ON FUNCTION public.product_stock_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.product_stock_summary() TO service_role;