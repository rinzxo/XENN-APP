ALTER TABLE public.product_stock ADD COLUMN enc_link text;
ALTER TABLE public.product_stock DROP CONSTRAINT product_stock_stock_type_check;
ALTER TABLE public.product_stock ADD CONSTRAINT product_stock_stock_type_check CHECK (stock_type IN ('email_password','cookies','link'));
CREATE OR REPLACE FUNCTION public.referral_apply_creator(_customer uuid,_full_name text,_tiktok_name text,_tiktok_url text,_instagram_url text,_youtube_url text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.referral_accounts;
BEGIN
  PERFORM public.referral_ensure_account(_customer);
  SELECT * INTO a FROM public.referral_accounts WHERE customer_id=_customer FOR UPDATE;
  IF a.creator_status='approved' THEN RAISE EXCEPTION 'CREATOR_ALREADY_APPROVED'; END IF;
  IF a.creator_status='pending' THEN RAISE EXCEPTION 'CREATOR_ALREADY_PENDING'; END IF;
  UPDATE public.referral_accounts SET creator_status='pending',full_name=_full_name,tiktok_name=_tiktok_name,tiktok_url=_tiktok_url,instagram_url=nullif(_instagram_url,''),youtube_url=nullif(_youtube_url,''),creator_submitted_at=now(),creator_reviewed_at=NULL,creator_review_note=NULL,updated_at=now() WHERE customer_id=_customer;
END $$;
REVOKE ALL ON FUNCTION public.referral_apply_creator(uuid,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.referral_apply_creator(uuid,text,text,text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.available_stock_counts(_products uuid[])
RETURNS TABLE(product_id uuid,stock bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT s.product_id,count(*) FROM public.product_stock s WHERE s.product_id=ANY(_products) AND s.status='available' GROUP BY s.product_id;
$$;
REVOKE ALL ON FUNCTION public.available_stock_counts(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.available_stock_counts(uuid[]) TO service_role;