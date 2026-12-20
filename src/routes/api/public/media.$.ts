import { createFileRoute } from "@tanstack/react-router";

type CachedMedia = { bytes: ArrayBuffer; contentType: string };
const MAX_CACHE_ITEMS = 40;
const MAX_CACHE_BYTES = 1_000_000;
const mediaCache = new Map<string, CachedMedia>();
const inFlight = new Map<string, Promise<CachedMedia | null>>();

function putCache(path: string, entry: CachedMedia) {
  if (entry.bytes.byteLength > MAX_CACHE_BYTES) return;
  if (mediaCache.has(path)) mediaCache.delete(path);
  while (mediaCache.size >= MAX_CACHE_ITEMS) {
    const oldest = mediaCache.keys().next().value;
    if (!oldest) break;
    mediaCache.delete(oldest);
  }
  mediaCache.set(path, entry);
}

async function fetchMedia(path: string): Promise<CachedMedia | null> {
  const hit = mediaCache.get(path);
  if (hit) {
    mediaCache.delete(path);
    mediaCache.set(path, hit);
    return hit;
  }
  const existing = inFlight.get(path);
  if (existing) return existing;

  const job = (async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.storage.from("media").download(path);
    if (error || !data) return null;
    const entry: CachedMedia = {
      bytes: await data.arrayBuffer(),
      contentType: data.type || "image/png",
    };
    putCache(path, entry);
    return entry;
  })().finally(() => {
    inFlight.delete(path);
  });

  inFlight.set(path, job);
  return job;
}

// Serves uploaded catalog / popup / avatar images from the private media bucket with CDN + single-flight RAM cache.
export const Route = createFileRoute("/api/public/media/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = String(params._splat || "");
        const legacyMedia = /^(logos|popups|avatars)\/[A-Za-z0-9._-]+$/.test(path);
        if (!legacyMedia) return new Response("not found", { status: 404 });
        const item = await fetchMedia(path);
        if (!item) return new Response("not found", { status: 404 });
        return new Response(item.bytes, {
          headers: {
            "content-type": item.contentType,
            "cache-control": "public, max-age=31536000, immutable",
            "cdn-cache-control": "public, max-age=31536000, immutable",
            "vercel-cdn-cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
