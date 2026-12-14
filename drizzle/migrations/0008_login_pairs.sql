CREATE TABLE public.login_pairs (pair_hash text PRIMARY KEY, enc_token text NOT NULL, is_new boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.login_pairs TO service_role;
ALTER TABLE public.login_pairs ENABLE ROW LEVEL SECURITY;