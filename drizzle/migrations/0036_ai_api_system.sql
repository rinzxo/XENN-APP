-- Xensyisme AI API System (OpenAI-compatible proxy)
-- Separate from reseller `api_keys` to avoid any collision.
-- Never stores raw API keys (SHA-256 hash + prefix only) and never stores prompt/chat contents.

CREATE TABLE IF NOT EXISTS public.ai_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  key_hash text NOT NULL UNIQUE,
  key_prefix text NOT NULL,
  name text NOT NULL DEFAULT 'Default Key',
  daily_quota integer,
  used_today integer NOT NULL DEFAULT 0,
  usage_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Jakarta')::date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);

CREATE INDEX IF NOT EXISTS ai_api_keys_customer_idx ON public.ai_api_keys (customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  api_key_id uuid REFERENCES public.ai_api_keys(id) ON DELETE SET NULL,
  model text NOT NULL,
  status text NOT NULL CHECK (status IN ('success', 'error')),
  http_status integer NOT NULL DEFAULT 200,
  duration_ms integer NOT NULL DEFAULT 0,
  prompt_tokens integer,
  completion_tokens integer,
  total_tokens integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_usage_logs_customer_created_idx ON public.ai_usage_logs (customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.ai_concurrency_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  api_key_id uuid REFERENCES public.ai_api_keys(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_concurrency_slots_expires_idx ON public.ai_concurrency_slots (expires_at);
CREATE INDEX IF NOT EXISTS ai_concurrency_slots_customer_idx ON public.ai_concurrency_slots (customer_id);

ALTER TABLE public.ai_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_concurrency_slots ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ai_api_keys FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.ai_usage_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.ai_concurrency_slots FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.ai_api_keys TO service_role;
GRANT ALL ON TABLE public.ai_usage_logs TO service_role;
GRANT ALL ON TABLE public.ai_concurrency_slots TO service_role;

-- Atomically checks daily quota (WIB reset), per-user concurrency, and global concurrency,
-- then acquires a TTL-bounded slot so crashed/timed-out serverless invocations self-heal.
CREATE OR REPLACE FUNCTION public.ai_acquire_slot(
  _customer uuid,
  _key_id uuid,
  _daily_quota integer,
  _max_user_conc integer,
  _max_global_conc integer,
  _ttl_seconds integer DEFAULT 120
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  today_wib date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  global_active integer := 0;
  user_active integer := 0;
  user_used_today integer := 0;
  slot_uuid uuid;
BEGIN
  -- Serialize slot acquisition across serverless instances.
  PERFORM pg_advisory_xact_lock(hashtext('xensy_ai_global_slots'));

  -- Purge expired slots first.
  DELETE FROM public.ai_concurrency_slots WHERE expires_at <= now();

  SELECT count(*) INTO global_active FROM public.ai_concurrency_slots;
  IF global_active >= _max_global_conc THEN
    RETURN json_build_object(
      'ok', false,
      'reason', 'GLOBAL_BUSY',
      'retry_after', 5,
      'global_active', global_active
    );
  END IF;

  SELECT count(*) INTO user_active FROM public.ai_concurrency_slots WHERE customer_id = _customer;
  IF user_active >= _max_user_conc THEN
    RETURN json_build_object(
      'ok', false,
      'reason', 'USER_CONCURRENT_LIMIT',
      'retry_after', 3,
      'user_active', user_active
    );
  END IF;

  -- Sum today's usage across all keys belonging to this customer (WIB reset).
  SELECT COALESCE(SUM(CASE WHEN usage_date = today_wib THEN used_today ELSE 0 END), 0)
    INTO user_used_today
    FROM public.ai_api_keys
    WHERE customer_id = _customer;

  IF _daily_quota > 0 AND user_used_today >= _daily_quota THEN
    RETURN json_build_object(
      'ok', false,
      'reason', 'DAILY_QUOTA_EXCEEDED',
      'retry_after', 3600,
      'used_today', user_used_today,
      'daily_quota', _daily_quota
    );
  END IF;

  -- Increment usage counter on the active key (or skip if test_chat without a specific key).
  IF _key_id IS NOT NULL THEN
    UPDATE public.ai_api_keys
    SET used_today = CASE WHEN usage_date = today_wib THEN used_today + 1 ELSE 1 END,
        usage_date = today_wib,
        last_used_at = now()
    WHERE id = _key_id AND customer_id = _customer AND is_active = true;
  END IF;

  INSERT INTO public.ai_concurrency_slots (customer_id, api_key_id, expires_at)
  VALUES (_customer, _key_id, now() + make_interval(secs => GREATEST(15, LEAST(_ttl_seconds, 360))))
  RETURNING id INTO slot_uuid;

  RETURN json_build_object(
    'ok', true,
    'slot_id', slot_uuid,
    'used_today', user_used_today + 1,
    'daily_quota', _daily_quota
  );
END
$function$;

CREATE OR REPLACE FUNCTION public.ai_release_slot(_slot_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  DELETE FROM public.ai_concurrency_slots WHERE id = _slot_id;
END
$function$;

REVOKE EXECUTE ON FUNCTION public.ai_acquire_slot(uuid, uuid, integer, integer, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ai_release_slot(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_acquire_slot(uuid, uuid, integer, integer, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.ai_release_slot(uuid) TO service_role;
