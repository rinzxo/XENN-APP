import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";
import { normalizeNfV3Result, parseNetscapeCookies } from "@/lib/nf-convert-v3";

const NF_V3_ORIGIN = "https://nftoken.zone.id";

const reqSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("netscape"),
    netscape: z.string().trim().min(1, "Tempel cookie format Netscape terlebih dahulu.").max(200_000),
  }),
  z.object({
    mode: z.literal("convert"),
    cookie: z.string().trim().min(1, "Tempel cookie Netflix terlebih dahulu.").max(200_000),
  }),
  z.object({
    mode: z.literal("netscape_convert"),
    netscape: z.string().trim().min(1, "Tempel cookie format Netscape terlebih dahulu.").max(200_000),
  }),
]);

/**
 * Cookie Convert V3 (Netscape + NFToken Converter) proxy.
 * Member-gated, rate-limited, never stores/logs cookies or tokens, and never sends Xensyisme headers upstream.
 */
export const Route = createFileRoute("/api/public/nf-convert-v3")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),

      POST: async ({ request }) => {
        const reply = (body: unknown, status = 200) => withLocalCors(request, Response.json(body, { status }));
        try {
          const { getCustomer } = await import("@/lib/customer-api.server");
          const { membershipState } = await import("@/lib/reseller-api.server");
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          const me = await getCustomer(request);
          if (!me) return reply({ ok: false, error: "Silakan masuk terlebih dahulu." }, 401);

          const gate = await membershipState(me.id, "tools", "auto_create");
          if (!gate.allowed) {
            return reply({ ok: false, error: gate.message, code: gate.code }, gate.code === "FEATURE_MAINTENANCE" ? 503 : 403);
          }

          const { data: rpmOk } = await supabaseAdmin.rpc("hit_rate_limit", {
            _bucket: `nfv3:${me.id}`,
            _max: 20,
            _window_seconds: 60,
          });
          if (rpmOk === false) {
            return reply({ ok: false, error: "Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi." }, 429);
          }

          const parsed = reqSchema.safeParse(await request.json().catch(() => null));
          if (!parsed.success) {
            return reply({ ok: false, error: parsed.error.issues[0]?.message || "Input tidak valid." }, 400);
          }

          const body = parsed.data;

          // Step A: Parse Netscape (fast local parser first, upstream fallback if needed).
          let rawCookie = "";
          if (body.mode === "netscape" || body.mode === "netscape_convert") {
            rawCookie = parseNetscapeCookies(body.netscape);
            if (!rawCookie) {
              const parseRes = await fetch(`${NF_V3_ORIGIN}/api/parse-netscape`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                body: JSON.stringify({ netscape: body.netscape }),
                signal: AbortSignal.timeout(15_000),
              });
              const parseJson = (await parseRes.json().catch(() => null)) as { rawCookie?: string; error?: string } | null;
              if (!parseRes.ok || !parseJson?.rawCookie?.trim()) {
                return reply({ ok: false, error: parseJson?.error || "Format Netscape tidak valid atau kosong." }, 400);
              }
              rawCookie = parseJson.rawCookie.trim();
            }
            if (body.mode === "netscape") {
              return reply({ ok: true, rawCookie });
            }
          } else {
            rawCookie = body.cookie;
          }

          // Step B: Convert raw cookie -> NFToken links (never sends Xensyisme headers).
          const convRes = await fetch(`${NF_V3_ORIGIN}/api/convert`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ cookie: rawCookie }),
            signal: AbortSignal.timeout(25_000),
          });
          const convJson = (await convRes.json().catch(() => null)) as Record<string, unknown> | null;
          if (!convRes.ok || !convJson) {
            const msg = typeof convJson?.["error"] === "string" ? convJson["error"] : "Konversi gagal. Pastikan cookie masih aktif.";
            return reply({ ok: false, error: msg }, convRes.status >= 400 && convRes.status < 500 ? 400 : 502);
          }

          const result = normalizeNfV3Result(convJson);
          if (!result.token && !result.links.pc) {
            return reply({ ok: false, error: "Cookie tidak valid atau sudah kedaluwarsa." }, 400);
          }

          return reply({
            ok: true,
            ...(body.mode === "netscape_convert" ? { rawCookie } : {}),
            token: result.token,
            links: result.links,
          });
        } catch {
          return reply({ ok: false, error: "Layanan converter sedang sibuk. Coba lagi sebentar." }, 502);
        }
      },
    },
  },
});
