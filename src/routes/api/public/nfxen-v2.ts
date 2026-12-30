import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { decryptText } from "@/lib/security.server";
import { nfQuotaExceededMessage } from "@/lib/reseller-rules";

const reqSchema = z.object({
  country_id: z.string().uuid("Negara tidak valid."),
});

/**
 * NF XEN V2 (Country Stock Pool) customer endpoint.
 * GET  -> lists active countries with live SQL stock counts (available_count > 0) + quota state.
 * POST -> atomically dispenses 1 encrypted stock item for the selected country.
 */
export const Route = createFileRoute("/api/public/nfxen-v2")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),

      GET: async ({ request }) => {
        const reply = (body: unknown, status = 200) => withLocalCors(request, Response.json(body, { status }));
        try {
          const { getCustomer } = await import("@/lib/customer-api.server");
          const { getNfQuotaState, membershipState } = await import("@/lib/reseller-api.server");

          const me = await getCustomer(request);
          if (!me) return reply({ ok: false, error: "Silakan masuk terlebih dahulu." }, 401);

          const gate = await membershipState(me.id, "tools", "auto_create");
          if (!gate.allowed) {
            return reply({ ok: false, error: gate.message, code: gate.code }, gate.code === "FEATURE_MAINTENANCE" ? 503 : 403);
          }

          const [{ data, error }, quota] = await Promise.all([
            (supabaseAdmin as any).rpc("nfxen_v2_country_summary"),
            getNfQuotaState(me.id).catch(() => ({ used: 0, limit: null, remaining: null })),
          ]);
          if (error) throw error;

          const countries = (Array.isArray(data) ? data : [])
            .filter((r: any) => r.is_active)
            .map((r: any) => {
              const available = Number(r.available_count ?? 0);
              return {
                id: r.id as string,
                code: r.code as string,
                name: r.name as string,
                flag: (r.flag as string) || "",
                available_count: available,
                in_stock: available > 0,
              };
            });

          return reply({ ok: true, countries, quota });
        } catch (err) {
          console.error("[nfxen-v2] GET failed", err);
          return reply({ ok: false, error: "Gagal memuat daftar negara NF XEN V2." }, 500);
        }
      },

      POST: async ({ request }) => {
        const reply = (body: unknown, status = 200) => withLocalCors(request, Response.json(body, { status }));
        try {
          const { getCustomer } = await import("@/lib/customer-api.server");
          const { getNfQuotaState, membershipState } = await import("@/lib/reseller-api.server");

          const me = await getCustomer(request);
          if (!me) return reply({ ok: false, error: "Silakan masuk terlebih dahulu." }, 401);

          const gate = await membershipState(me.id, "tools", "auto_create");
          if (!gate.allowed) {
            return reply({ ok: false, error: gate.message, code: gate.code }, gate.code === "FEATURE_MAINTENANCE" ? 503 : 403);
          }

          const parsed = reqSchema.safeParse(await request.json().catch(() => null));
          if (!parsed.success) return reply({ ok: false, error: "Pilih negara terlebih dahulu." }, 400);

          const { data: dispensed, error } = await (supabaseAdmin as any).rpc("dispense_nfxen_v2_stock", {
            _customer: me.id,
            _country_id: parsed.data.country_id,
          });

          if (error) {
            const m = String(error.message || "");
            if (m.includes("NOT_RESELLER")) return reply({ ok: false, error: "Langganan aktif diperlukan." }, 403);
            if (m.includes("TRIAL_LIMIT")) {
              return reply({ ok: false, error: nfQuotaExceededMessage(10), code: "TRIAL_LIMIT" }, 429);
            }
            if (m.includes("OUT_OF_STOCK")) {
              return reply(
                {
                  ok: false,
                  code: "PROCESSING",
                  error: "Akun negara ini sedang diproses oleh sistem. Silakan pilih negara lain atau coba lagi nanti.",
                },
                200,
              );
            }
            if (m.includes("COUNTRY_NOT_FOUND")) {
              return reply({ ok: false, error: "Negara tidak tersedia." }, 404);
            }
            throw error;
          }

          const d = dispensed as {
            id: string;
            country_code: string;
            country_name: string;
            country_flag: string;
            stock_type: "link" | "email_password" | "cookies";
            email: string | null;
            enc_password: string | null;
            enc_cookies: string | null;
            enc_link: string | null;
            notes: string;
          };

          const [password, cookies, link, quota] = await Promise.all([
            decryptText(d.enc_password),
            decryptText(d.enc_cookies),
            decryptText(d.enc_link),
            getNfQuotaState(me.id).catch(() => ({ used: 0, limit: null, remaining: null })),
          ]);

          return reply({
            ok: true,
            quota,
            result: {
              id: d.id,
              country_code: d.country_code,
              country_name: d.country_name,
              country_flag: d.country_flag,
              stock_type: d.stock_type,
              email: d.email,
              password,
              cookies,
              link,
              notes: d.notes || "",
            },
          });
        } catch (err) {
          console.error("[nfxen-v2] POST failed", err);
          return reply({ ok: false, error: "Gagal mengambil akun NF XEN V2. Coba lagi." }, 500);
        }
      },
    },
  },
});
