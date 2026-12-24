import { createFileRoute } from "@tanstack/react-router";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";

/**
 * Member-only endpoint for Claude AI Live Referral feed (Hybrid Mode).
 * GET / POST returns latest stored links from Muse webhook and confirms background monitor status.
 */
async function handleMemberFeed(request: Request) {
  const reply = (body: unknown, status = 200) => withLocalCors(request, Response.json(body, { status }));
  const { getCustomer } = await import("@/lib/customer-api.server");
  const { membershipState } = await import("@/lib/reseller-api.server");

  const me = await getCustomer(request);
  if (!me) {
    return reply({ ok: false, error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." }, 401);
  }
  const gate = await membershipState(me.id, "tools", "auto_create");
  if (!gate.allowed) {
    const status = gate.code === "FEATURE_MAINTENANCE" ? 503 : 403;
    return reply({ ok: false, error: gate.message }, status);
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as any)
    .from("claude_referral_links")
    .select("id, url, source, note, found_at, created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("[claude-reff] query failed", error);
    return reply({ ok: false, error: "Gagal memuat daftar link Claude." }, 500);
  }

  const links = Array.isArray(data) ? data : [];
  return reply({
    ok: true,
    watching: true,
    checked_at: new Date().toISOString(),
    links,
  });
}

export const Route = createFileRoute("/api/public/claude-reff")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      GET: async ({ request }) => handleMemberFeed(request),
      POST: async ({ request }) => handleMemberFeed(request),
    },
  },
});
