-- Server-only storage for real-time Claude referral links pushed by Muse webhook.
-- RLS enabled with no anon/authenticated grants (accessed exclusively via service_role).

CREATE TABLE IF NOT EXISTS public.claude_referral_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url text NOT NULL UNIQUE,
  source text NOT NULL DEFAULT 'Public',
  note text NOT NULL DEFAULT '',
  found_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS claude_referral_links_created_at_idx
  ON public.claude_referral_links (created_at DESC);

ALTER TABLE public.claude_referral_links ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.claude_referral_links FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.claude_referral_links TO service_role;
