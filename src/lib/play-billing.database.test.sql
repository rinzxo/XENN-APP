-- Run with a privileged database test connection; all fixtures are rolled back.
BEGIN;
DO $$
DECLARE c uuid := gen_random_uuid(); other_c uuid := gen_random_uuid(); result boolean; n integer; owner_rejected boolean:=false;
BEGIN
 INSERT INTO public.customers(id,token_hash,display_name) VALUES(c,'play-test-'||c,'Play test'),(other_c,'play-test-'||other_c,'Other test');
 INSERT INTO public.google_play_entitlements(customer_id,account_id) VALUES(c,'test-account-'||c),(other_c,'test-account-'||other_c);
 result:=public.sync_google_play_purchase(c,'test-account-'||c,'test-token-'||c,'test-only','reseller-monthly',NULL,'SUBSCRIPTION_STATE_ACTIVE','2099-12-23',true,now(),'test-event-'||c,'verify');
 IF result IS NOT TRUE THEN RAISE EXCEPTION 'TEST_FAILED_ACTIVE'; END IF;
 PERFORM public.sync_google_play_purchase(c,'test-account-'||c,'test-token-'||c,'test-only','reseller-monthly',NULL,'SUBSCRIPTION_STATE_ACTIVE','2099-12-23',true,now(),'test-event-'||c,'verify');
 SELECT count(*) INTO n FROM public.google_play_purchase_history WHERE customer_id=c;
 IF n<>1 THEN RAISE EXCEPTION 'TEST_FAILED_IDEMPOTENT'; END IF;
 BEGIN
  PERFORM public.sync_google_play_purchase(other_c,'test-account-'||other_c,'test-token-'||c,'test-only','reseller-monthly',NULL,'SUBSCRIPTION_STATE_ACTIVE','2099-12-23',true,now(),'test-other-'||c,'restore');
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM='PURCHASE_OWNER_MISMATCH' THEN owner_rejected:=true; ELSE RAISE; END IF;
 END;
 IF NOT owner_rejected THEN RAISE EXCEPTION 'TEST_FAILED_OWNER'; END IF;
 result:=public.sync_google_play_purchase(c,'test-account-'||c,'test-topup-'||c,'test-only','reseller-quarterly','test-token-'||c,'SUBSCRIPTION_STATE_ACTIVE','2100-03-23',true,now(),'test-topup-event-'||c,'verify');
 IF result IS NOT TRUE THEN RAISE EXCEPTION 'TEST_FAILED_MANUAL_TOPUP'; END IF;
 result:=public.sync_google_play_purchase(c,'test-account-'||c,'test-topup-'||c,'test-only','reseller-quarterly','test-token-'||c,'SUBSCRIPTION_STATE_EXPIRED','2100-03-23',false,now(),'test-revoked-'||c,'rtdn');
 IF result IS NOT FALSE THEN RAISE EXCEPTION 'TEST_FAILED_REVOKED'; END IF;
 result:=public.sync_google_play_purchase(c,'test-account-'||c,'test-token-'||c,'test-only','reseller-monthly',NULL,'SUBSCRIPTION_STATE_ACTIVE','2099-12-23',true,now(),'test-old-event-'||c,'rtdn');
 IF result IS NOT FALSE THEN RAISE EXCEPTION 'TEST_FAILED_SUPERSEDED_TOKEN'; END IF;
 IF EXISTS(SELECT 1 FROM public.google_play_entitlements WHERE customer_id=c AND status='active') THEN RAISE EXCEPTION 'TEST_FAILED_ENTITLEMENT'; END IF;
 IF has_table_privilege('anon','public.google_play_purchases','SELECT') OR has_table_privilege('authenticated','public.google_play_entitlements','UPDATE') THEN RAISE EXCEPTION 'TEST_FAILED_GRANTS'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class WHERE relname IN ('google_play_entitlements','google_play_purchases','google_play_purchase_history') AND NOT relrowsecurity) THEN RAISE EXCEPTION 'TEST_FAILED_RLS'; END IF;
END $$;
ROLLBACK;
