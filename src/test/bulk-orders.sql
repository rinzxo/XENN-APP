-- Run against test-only fixtures; the inner block rolls back all changes.
DO $$
DECLARE c uuid; p uuid := 'd814b716-d65b-4e08-b970-c886f99ef001'; o uuid; r text; n integer;
BEGIN
 SELECT id INTO c FROM public.customers WHERE display_name='Uji Kasera Bulk 20261107';
 IF c IS NULL THEN RAISE EXCEPTION 'MISSING_TEST_FIXTURE'; END IF;
 BEGIN
  BEGIN
   PERFORM public.create_bulk_product_order(c,p,'UJI-MINIMUM',65,9);
   RAISE EXCEPTION 'MINIMUM_WAS_NOT_ENFORCED';
  EXCEPTION WHEN OTHERS THEN
   IF SQLERRM NOT LIKE 'MINIMUM_TOTAL:%' THEN RAISE; END IF;
  END;
  BEGIN
   PERFORM public.create_bulk_product_order(c,p,'UJI-OVERSOLD',65,13);
   RAISE EXCEPTION 'STOCK_WAS_NOT_ENFORCED';
  EXCEPTION WHEN OTHERS THEN
   IF SQLERRM <> 'OUT_OF_STOCK' THEN RAISE; END IF;
  END;
  -- Free only this fixture's unpaid reservation for the independent SQL test.
  FOR o IN SELECT id FROM public.orders WHERE customer_id=c AND payment_status='pending' LOOP
   PERFORM public.expire_order(o,'expired');
  END LOOP;
  o := public.create_bulk_product_order(c,p,'UJI-ATOMIC-BULK',65,10);
  SELECT count(*) INTO n FROM public.product_stock WHERE reserved_order_id=o AND status='reserved';
  IF n<>10 THEN RAISE EXCEPTION 'RESERVATION_COUNT:%',n; END IF;
  SELECT count(*) INTO n FROM public.orders WHERE id=o AND price_snapshot=1000 AND quantity=10;
  IF n<>1 THEN RAISE EXCEPTION 'TOTAL_OR_QUANTITY_WRONG'; END IF;
  BEGIN
   PERFORM public.finalize_paid_order(o,999);
   RAISE EXCEPTION 'AMOUNT_WAS_NOT_ENFORCED';
  EXCEPTION WHEN OTHERS THEN
   IF SQLERRM <> 'AMOUNT_MISMATCH' THEN RAISE; END IF;
  END;
  r := public.finalize_paid_order(o,1000);
  IF r<>'paid' THEN RAISE EXCEPTION 'FULFILLMENT_FAILED:%',r; END IF;
  r := public.finalize_paid_order(o,1000);
  IF r<>'already' THEN RAISE EXCEPTION 'NOT_IDEMPOTENT'; END IF;
  PERFORM public.expire_order(o,'expired');
  SELECT count(*) INTO n FROM public.product_stock WHERE sold_order_id=o AND status='sold';
  IF n<>10 THEN RAISE EXCEPTION 'SOLD_COUNT:%',n; END IF;
  SELECT count(*) INTO n FROM public.library_items WHERE order_id=o;
  IF n<>1 THEN RAISE EXCEPTION 'DUPLICATE_OR_MISSING_LIBRARY'; END IF;
  SELECT count(*) INTO n FROM public.order_stock_items WHERE order_id=o;
  IF n<>10 THEN RAISE EXCEPTION 'MISSING_ALLOCATIONS'; END IF;
  RAISE EXCEPTION 'BULK_TEST_ROLLBACK';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM <> 'BULK_TEST_ROLLBACK' THEN RAISE; END IF;
 END;
END $$;