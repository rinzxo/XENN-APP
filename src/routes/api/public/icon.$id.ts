import { createFileRoute } from "@tanstack/react-router";

const ICONS: Record<string, string> = {
  "1": "https://cdn.phototourl.com/member/2026-11-02-1600fc38-f234-4fda-858f-c909fab02c14.jpg",
  "2": "https://cdn.phototourl.com/member/2026-11-02-79b25496-280a-4949-ab04-375e87a2bb59.jpg",
  "3": "https://cdn.phototourl.com/member/2026-11-02-6ed973e9-563d-48a1-b0ee-9065f63a91a9.jpg",
};

export const Route = createFileRoute("/api/public/icon/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const url = ICONS[params.id];
        if (!url) return new Response("Not found", { status: 404 });
        const r = await fetch(url);
        if (!r.ok) return new Response("Upstream error", { status: 502 });
        return new Response(r.body, {
          headers: {
            "content-type": r.headers.get("content-type") ?? "image/jpeg",
            "cache-control": "public, max-age=86400",
          },
        });
      },
    },
  },
});
