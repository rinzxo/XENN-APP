ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE, ADD COLUMN IF NOT EXISTS email text;
CREATE INDEX IF NOT EXISTS customers_email_idx ON public.customers (lower(email));