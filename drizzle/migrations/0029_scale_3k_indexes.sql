-- Targeted indexes for 3,000+ concurrent user spikes on Supabase Free Tier.
-- All indexes are safe/idempotent (IF NOT EXISTS) and match hot bootstrap/login/checkout queries.

CREATE INDEX IF NOT EXISTS idx_orders_customer_pending_created
  ON public.orders (customer_id, created_at DESC)
  WHERE payment_status = 'pending';

CREATE INDEX IF NOT EXISTS idx_orders_customer_product_active_created
  ON public.orders (customer_id, created_at DESC)
  WHERE order_type = 'product' AND payment_status IN ('paid', 'pending');

CREATE INDEX IF NOT EXISTS idx_reseller_memberships_customer_created
  ON public.reseller_memberships (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_library_items_customer_delivered
  ON public.library_items (customer_id, delivered_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_add_stock_created
  ON public.admin_audit_logs (created_at DESC)
  WHERE action = 'add_stock';

CREATE INDEX IF NOT EXISTS idx_product_stock_sold_order_created
  ON public.product_stock (sold_order_id, created_at, id)
  WHERE status = 'sold';
