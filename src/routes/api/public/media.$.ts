import { createFileRoute } from "@tanstack/react-router";

// Serves uploaded catalog / popup images from the private media bucket.
export const Route = createFileRoute("/api/public/media/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = String(params._splat || "");
        const legacyMedia = /^(logos|popups|avatars)\/[A-Za-z0-9._-]+$/.test(path);
        if (!legacyMedia) return new Response("not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage.from("media").download(path);
        if (error || !data) return new Response("not found", { status: 404 });
        return new Response(data, {
          headers: {
            "content-type": data.type || "image/png",
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
