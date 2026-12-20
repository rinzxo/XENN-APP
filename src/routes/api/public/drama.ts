import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";
import { meloloDetail, meloloHome, meloloSearch } from "@/lib/drama.server";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("home"), lang: z.enum(["id", "en"]).default("id") }),
  z.object({
    action: z.literal("search"),
    query: z.string().trim().min(1).max(120),
    lang: z.enum(["id", "en"]).default("id"),
  }),
  z.object({
    action: z.literal("detail"),
    slug: z.string().trim().min(1).max(200),
    lang: z.enum(["id", "en"]).default("id"),
  }),
]);

export const Route = createFileRoute("/api/public/drama")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      POST: async ({ request }) =>
        withLocalCors(
          request,
          await (async () => {
            const headers = { "Cache-Control": "private, no-store" };
            const { getCustomer } = await import("@/lib/customer-api.server");
            const { membershipState } = await import("@/lib/reseller-api.server");
            const me = await getCustomer(request);
            const gate = me ? await membershipState(me.id, "drama") : null;
            if (!gate?.allowed) {
              return Response.json(
                { ok: false, error: gate?.message || "Fitur Nonton Drama hanya untuk member berlangganan." },
                { status: gate?.code === "FEATURE_MAINTENANCE" ? 503 : 403, headers },
              );
            }

            const parsed = bodySchema.safeParse(await request.json().catch(() => null));
            if (!parsed.success) {
              return Response.json({ ok: false, error: "Permintaan drama tidak valid." }, { status: 400, headers });
            }

            try {
              const req = parsed.data;
              if (req.action === "home") {
                const dramas = await meloloHome(req.lang);
                return Response.json({ ok: true, dramas }, { headers });
              }
              if (req.action === "search") {
                const dramas = await meloloSearch(req.query, req.lang);
                return Response.json({ ok: true, dramas }, { headers });
              }
              const detail = await meloloDetail(req.slug, req.lang);
              if (!detail) {
                return Response.json({ ok: false, error: "Drama tidak ditemukan." }, { status: 404, headers });
              }
              return Response.json({ ok: true, detail }, { headers });
            } catch (err) {
              console.warn("[drama] upstream failed:", err instanceof Error ? err.message : "unknown");
              return Response.json(
                { ok: false, error: "Server drama sedang sibuk. Coba muat ulang sebentar lagi." },
                { status: 502, headers },
              );
            }
          })(),
        ),
    },
  },
});
