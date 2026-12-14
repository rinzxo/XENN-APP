CREATE TABLE public.creator_product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text UNIQUE NOT NULL, name text NOT NULL,
  description text NOT NULL DEFAULT '', display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.creator_product_categories TO service_role;
ALTER TABLE public.creator_product_categories ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), creator_id uuid NOT NULL REFERENCES public.customers(id),
  category_id uuid NOT NULL REFERENCES public.creator_product_categories(id),
  title text NOT NULL, slug text UNIQUE NOT NULL, description text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}', price integer NOT NULL CHECK (price >= 1000),
  currency text NOT NULL DEFAULT 'IDR' CHECK (currency = 'IDR'),
  compatibility text NOT NULL DEFAULT '', version text NOT NULL DEFAULT '1.0.0',
  install_guide text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','pending_review','approved','published','rejected','archived','suspended')),
  thumbnail_path text, cover_path text, video_url text,
  submitted_at timestamptz, published_at timestamptz, archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.creator_products TO service_role;
ALTER TABLE public.creator_products ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_product_previews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES public.creator_products(id) ON DELETE CASCADE,
  storage_path text NOT NULL, mime_type text NOT NULL, display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.creator_product_previews TO service_role;
ALTER TABLE public.creator_product_previews ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_product_deliverables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES public.creator_products(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('file','external')), storage_path text, external_url text,
  file_name text, mime_type text, size_bytes bigint CHECK (size_bytes IS NULL OR size_bytes >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'file' AND storage_path IS NOT NULL AND external_url IS NULL) OR (kind = 'external' AND external_url IS NOT NULL AND storage_path IS NULL))
);
GRANT ALL ON public.creator_product_deliverables TO service_role;
ALTER TABLE public.creator_product_deliverables ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES public.creator_products(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.customers(id), rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(product_id,buyer_id)
);
GRANT ALL ON public.creator_product_reviews TO service_role;
ALTER TABLE public.creator_product_reviews ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_product_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES public.creator_products(id) ON DELETE CASCADE,
  reporter_id uuid REFERENCES public.customers(id), reason text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.creator_product_reports TO service_role;
ALTER TABLE public.creator_product_reports ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_market_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_code text UNIQUE NOT NULL,
  buyer_id uuid NOT NULL REFERENCES public.customers(id), idempotency_key text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','expired','refunded')),
  subtotal integer NOT NULL CHECK (subtotal >= 1000), total integer NOT NULL CHECK (total = subtotal),
  currency text NOT NULL DEFAULT 'IDR', payment_method text NOT NULL DEFAULT 'qris',
  provider text NOT NULL DEFAULT 'kasera', provider_order_id text, qris_image text, qris_url text,
  expires_at timestamptz, paid_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(buyer_id,idempotency_key)
);
GRANT ALL ON public.creator_market_orders TO service_role;
ALTER TABLE public.creator_market_orders ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_market_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES public.creator_market_orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.creator_products(id), creator_id uuid NOT NULL REFERENCES public.customers(id),
  title_snapshot text NOT NULL, price_snapshot integer NOT NULL CHECK (price_snapshot >= 1000),
  creator_share_percent integer NOT NULL CHECK (creator_share_percent BETWEEN 0 AND 100),
  creator_amount integer NOT NULL CHECK (creator_amount >= 0), platform_amount integer NOT NULL CHECK (platform_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(order_id,product_id)
);
GRANT ALL ON public.creator_market_order_items TO service_role;
ALTER TABLE public.creator_market_order_items ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_market_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES public.creator_market_orders(id) ON DELETE CASCADE,
  provider text NOT NULL, provider_payment_id text, source text NOT NULL, event_status text,
  signature_valid boolean, payload_safe jsonb NOT NULL DEFAULT '{}', received_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz,
  UNIQUE(provider,provider_payment_id)
);
GRANT ALL ON public.creator_market_payments TO service_role;
ALTER TABLE public.creator_market_payments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_market_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_item_id uuid UNIQUE NOT NULL REFERENCES public.creator_market_order_items(id),
  buyer_id uuid NOT NULL REFERENCES public.customers(id), product_id uuid NOT NULL REFERENCES public.creator_products(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','restricted','refunded','revoked','suspended')),
  granted_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz
);
GRANT ALL ON public.creator_market_entitlements TO service_role;
ALTER TABLE public.creator_market_entitlements ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_market_download_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entitlement_id uuid NOT NULL REFERENCES public.creator_market_entitlements(id),
  deliverable_id uuid NOT NULL REFERENCES public.creator_product_deliverables(id), buyer_id uuid NOT NULL REFERENCES public.customers(id),
  action text NOT NULL CHECK (action IN ('download','external_link')), ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.creator_market_download_logs TO service_role;
ALTER TABLE public.creator_market_download_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_market_revenue_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_item_id uuid UNIQUE NOT NULL REFERENCES public.creator_market_order_items(id),
  creator_id uuid NOT NULL REFERENCES public.customers(id), gross_amount integer NOT NULL,
  creator_amount integer NOT NULL, platform_amount integer NOT NULL,
  status text NOT NULL DEFAULT 'settled' CHECK (status IN ('settled','reversed')),
  ledger_id uuid REFERENCES public.balance_ledger(id), settled_at timestamptz NOT NULL DEFAULT now(), reversed_at timestamptz
);
GRANT ALL ON public.creator_market_revenue_shares TO service_role;
ALTER TABLE public.creator_market_revenue_shares ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_market_moderation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES public.creator_products(id) ON DELETE CASCADE,
  admin_id uuid, action text NOT NULL CHECK (action IN ('submit','approve','reject','request_changes','suspend','archive')),
  reason text, feedback text, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.creator_market_moderation TO service_role;
ALTER TABLE public.creator_market_moderation ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_market_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid UNIQUE NOT NULL REFERENCES public.creator_market_orders(id),
  admin_id uuid, amount integer NOT NULL CHECK (amount > 0), reason text NOT NULL,
  status text NOT NULL DEFAULT 'processed' CHECK (status IN ('processed','failed')), created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.creator_market_refunds TO service_role;
ALTER TABLE public.creator_market_refunds ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.creator_market_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), admin_id uuid, actor_customer_id uuid REFERENCES public.customers(id),
  action text NOT NULL, entity_type text, entity_id text, safe_metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.creator_market_audit_logs TO service_role;
ALTER TABLE public.creator_market_audit_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.balance_ledger ADD COLUMN creator_market_order_id uuid REFERENCES public.creator_market_orders(id);
ALTER TABLE public.balance_ledger DROP CONSTRAINT balance_ledger_kind_check;
ALTER TABLE public.balance_ledger ADD CONSTRAINT balance_ledger_kind_check CHECK (kind = ANY (ARRAY['topup','purchase','adjust','ppob_purchase','ppob_refund','jaspay_purchase','jaspay_refund','creator_market_revenue','creator_market_refund','creator_market_reversal']));

CREATE INDEX creator_products_public_idx ON public.creator_products(status,published_at DESC);
CREATE INDEX creator_products_owner_idx ON public.creator_products(creator_id,updated_at DESC);
CREATE INDEX creator_products_category_idx ON public.creator_products(category_id,status);
CREATE INDEX creator_products_search_idx ON public.creator_products USING gin(to_tsvector('simple',title || ' ' || description));
CREATE INDEX creator_previews_product_idx ON public.creator_product_previews(product_id,display_order);
CREATE INDEX creator_deliverables_product_idx ON public.creator_product_deliverables(product_id);
CREATE INDEX creator_orders_buyer_idx ON public.creator_market_orders(buyer_id,created_at DESC);
CREATE INDEX creator_orders_provider_idx ON public.creator_market_orders(provider_order_id);
CREATE INDEX creator_order_items_creator_idx ON public.creator_market_order_items(creator_id,created_at DESC);
CREATE INDEX creator_entitlements_buyer_idx ON public.creator_market_entitlements(buyer_id,granted_at DESC);
CREATE INDEX creator_download_logs_buyer_idx ON public.creator_market_download_logs(buyer_id,created_at DESC);
CREATE INDEX creator_revenue_creator_idx ON public.creator_market_revenue_shares(creator_id,settled_at DESC);
CREATE INDEX creator_moderation_product_idx ON public.creator_market_moderation(product_id,created_at DESC);
CREATE INDEX creator_audit_created_idx ON public.creator_market_audit_logs(created_at DESC);

CREATE OR REPLACE FUNCTION public.creator_market_audit_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Creator Market audit logs are immutable'; END;
$$;
CREATE TRIGGER creator_market_audit_immutable_trigger BEFORE UPDATE OR DELETE ON public.creator_market_audit_logs
FOR EACH ROW EXECUTE FUNCTION public.creator_market_audit_immutable();

CREATE OR REPLACE FUNCTION public.creator_market_finalize_paid(_order uuid, _provider_amount integer, _provider_order_id text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.creator_market_orders%ROWTYPE; i RECORD; e uuid; l uuid; b integer;
BEGIN
  SELECT * INTO o FROM public.creator_market_orders WHERE id=_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF o.status='paid' THEN RETURN 'already_processed'; END IF;
  IF o.status<>'pending' THEN RAISE EXCEPTION 'ORDER_NOT_PENDING'; END IF;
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

CREATE OR REPLACE FUNCTION public.creator_market_refund(_order uuid, _admin uuid, _reason text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.creator_market_orders%ROWTYPE; r RECORD; b integer; deducted integer;
BEGIN
  SELECT * INTO o FROM public.creator_market_orders WHERE id=_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF o.status='refunded' THEN RETURN 'already_processed'; END IF;
  IF o.status<>'paid' THEN RAISE EXCEPTION 'ORDER_NOT_PAID'; END IF;
  UPDATE public.customers SET balance=balance+o.total,updated_at=now() WHERE id=o.buyer_id RETURNING balance INTO b;
  INSERT INTO public.balance_ledger(customer_id,amount,kind,balance_after,creator_market_order_id) VALUES(o.buyer_id,o.total,'creator_market_refund',b,o.id);
  FOR r IN SELECT * FROM public.creator_market_revenue_shares rs JOIN public.creator_market_order_items oi ON oi.id=rs.order_item_id WHERE oi.order_id=o.id AND rs.status='settled' FOR UPDATE OF rs LOOP
    UPDATE public.customers SET balance=GREATEST(0,balance-r.creator_amount),updated_at=now() WHERE id=r.creator_id RETURNING balance INTO b;
    deducted:=LEAST(b+r.creator_amount,r.creator_amount)-b;
    deducted:=r.creator_amount-LEAST(b,r.creator_amount);
    deducted:=LEAST(r.creator_amount, GREATEST(0,r.creator_amount-b));
    INSERT INTO public.balance_ledger(customer_id,amount,kind,balance_after,creator_market_order_id) VALUES(r.creator_id,-LEAST(r.creator_amount,GREATEST(0,r.creator_amount-b)),'creator_market_reversal',b,o.id);
    UPDATE public.creator_market_revenue_shares SET status='reversed',reversed_at=now() WHERE id=r.id;
  END LOOP;
  UPDATE public.creator_market_entitlements SET status='refunded',revoked_at=now() WHERE id IN (SELECT e.id FROM public.creator_market_entitlements e JOIN public.creator_market_order_items i ON i.id=e.order_item_id WHERE i.order_id=o.id);
  UPDATE public.creator_market_orders SET status='refunded',updated_at=now() WHERE id=o.id;
  INSERT INTO public.creator_market_refunds(order_id,admin_id,amount,reason) VALUES(o.id,_admin,o.total,COALESCE(NULLIF(_reason,''),'Refund admin'));
  RETURN 'processed';
END;
$$;
REVOKE ALL ON FUNCTION public.creator_market_refund(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.creator_market_refund(uuid,uuid,text) TO service_role;

INSERT INTO public.creator_product_categories(slug,name,description,display_order) VALUES
 ('preset','Preset','Preset warna dan pengeditan foto atau video.',1),
 ('template','Template','Template desain dan konten siap pakai.',2),
 ('xml','XML','Berkas XML dan konfigurasi proyek.',3),
 ('asset-pack','Asset Pack','Paket aset digital ZIP untuk kreator.',4),
 ('font-grafis','Font & Grafis','Aset visual, ikon, dan grafis digital.',5),
 ('lainnya','Lainnya','Produk digital kreator lainnya.',6);

INSERT INTO public.site_settings(setting_key,setting_value) VALUES
 ('creator_market', '{"creator_share_percent":80,"max_upload_mb":100,"allowed_preview_types":["image/jpeg","image/png","image/webp"],"allowed_deliverable_types":["application/zip","application/x-zip-compressed","application/xml","text/xml","application/pdf","application/json","text/plain"]}')
 ON CONFLICT(setting_key) DO NOTHING;

CREATE POLICY "Service role manages market deliverables" ON storage.objects FOR ALL TO service_role
USING (bucket_id='market-deliverables-private') WITH CHECK (bucket_id='market-deliverables-private');
