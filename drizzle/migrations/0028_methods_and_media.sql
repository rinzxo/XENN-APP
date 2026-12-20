CREATE TABLE IF NOT EXISTS public.methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.method_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  method_id uuid NOT NULL REFERENCES public.methods(id) ON DELETE CASCADE,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  storage_provider text NOT NULL DEFAULT 'r2' CHECK (storage_provider IN ('r2', 'supabase')),
  storage_path text NOT NULL,
  mime_type text NOT NULL DEFAULT '',
  size_bytes bigint NOT NULL DEFAULT 0,
  caption text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_method_media_method_order ON public.method_media (method_id, display_order, created_at);
--> statement-breakpoint
ALTER TABLE public.methods ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.method_media ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.methods FROM anon, authenticated;
--> statement-breakpoint
REVOKE ALL ON public.method_media FROM anon, authenticated;
--> statement-breakpoint
GRANT ALL ON public.methods TO service_role;
--> statement-breakpoint
GRANT ALL ON public.method_media TO service_role;

