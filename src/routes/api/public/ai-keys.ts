import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sha256Hex } from "@/lib/security.server";
import { generateAiApiKey, keyPrefixOf } from "@/lib/ai-gateway-rules";
import { aiGatewayConfig, executeChatCompletion, todayWibDate } from "@/lib/ai-gateway.server";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("create"), name: z.string().trim().min(1).max(60).optional() }),
  z.object({ action: z.literal("revoke"), id: z.string().uuid() }),
  z.object({ action: z.literal("regenerate"), id: z.string().uuid() }),
  z.object({
    action: z.literal("test_chat"),
    model: z.string().trim().min(1).max(120),
    message: z.string().trim().min(1).max(4000),
  }),
]);

async function fetchUserKeyState(customerId: string) {
  const cfg = aiGatewayConfig();
  const today = todayWibDate();
  const { data: rows, error } = await (supabaseAdmin as any)
    .from("ai_api_keys")
    .select("id, key_prefix, name, daily_quota, used_today, usage_date, is_active, created_at, last_used_at")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) throw error;
  const list = Array.isArray(rows) ? rows : [];
  let usedTodayTotal = 0;
  const keys = list.map((r: any) => {
    const used = r.usage_date === today ? Number(r.used_today ?? 0) : 0;
    usedTodayTotal += used;
    return {
      id: r.id as string,
      key_prefix: r.key_prefix as string,
      name: r.name as string,
      is_active: Boolean(r.is_active),
      used_today: used,
      created_at: r.created_at as string,
      last_used_at: (r.last_used_at as string | null) ?? null,
    };
  });

  return {
    keys,
    quota: {
      daily_limit: cfg.dailyQuota,
      used_today: usedTodayTotal,
      remaining_today: Math.max(0, cfg.dailyQuota - usedTodayTotal),
      rpm_limit: cfg.rpmLimit,
      max_keys: cfg.maxKeysPerUser,
    },
  };
}

/**
 * Authenticated API AI key management & in-app model test endpoint.
 * Strictly requires logged-in customer + active subscription/Trial.
 * Never returns previously generated full keys (prefix only after creation).
 */
export const Route = createFileRoute("/api/public/ai-keys")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      POST: async ({ request }) => {
        const reply = (body: unknown, status = 200) => withLocalCors(request, Response.json(body, { status }));
        try {
          const { getCustomer } = await import("@/lib/customer-api.server");
          const { membershipState } = await import("@/lib/reseller-api.server");

          const me = await getCustomer(request);
          if (!me) {
            return reply({ ok: false, error: "Silakan masuk terlebih dahulu." }, 401);
          }

          const gate = await membershipState(me.id, "tools", "auto_create");
          if (!gate.allowed) {
            const status = gate.code === "FEATURE_MAINTENANCE" ? 503 : 403;
            return reply({ ok: false, error: gate.message, code: gate.code }, status);
          }

          const raw = await request.json().catch(() => null);
          const parsed = actionSchema.safeParse(raw);
          if (!parsed.success) {
            return reply({ ok: false, error: "Permintaan tidak valid." }, 400);
          }

          const cfg = aiGatewayConfig();
          const data = parsed.data;

          if (data.action === "list") {
            const state = await fetchUserKeyState(me.id);
            return reply({ ok: true, ...state });
          }

          if (data.action === "create") {
            const state = await fetchUserKeyState(me.id);
            const activeCount = state.keys.filter((k) => k.is_active).length;
            if (activeCount >= cfg.maxKeysPerUser) {
              return reply(
                { ok: false, error: `Maksimal ${cfg.maxKeysPerUser} API key aktif per akun. Cabut salah satu key lama terlebih dahulu.` },
                400,
              );
            }
            const rawKey = generateAiApiKey();
            const keyHash = await sha256Hex(rawKey);
            const keyPrefix = keyPrefixOf(rawKey);
            const name = data.name || `Key #${state.keys.length + 1}`;

            const { error: insErr } = await (supabaseAdmin as any).from("ai_api_keys").insert({
              customer_id: me.id,
              key_hash: keyHash,
              key_prefix: keyPrefix,
              name,
              is_active: true,
            });
            if (insErr) throw insErr;

            const updated = await fetchUserKeyState(me.id);
            return reply({ ok: true, api_key: rawKey, key_prefix: keyPrefix, ...updated }, 201);
          }

          if (data.action === "revoke") {
            const { error: updErr } = await (supabaseAdmin as any)
              .from("ai_api_keys")
              .update({ is_active: false })
              .eq("id", data.id)
              .eq("customer_id", me.id);
            if (updErr) throw updErr;
            const updated = await fetchUserKeyState(me.id);
            return reply({ ok: true, ...updated });
          }

          if (data.action === "regenerate") {
            const rawKey = generateAiApiKey();
            const keyHash = await sha256Hex(rawKey);
            const keyPrefix = keyPrefixOf(rawKey);

            const { data: row, error: updErr } = await (supabaseAdmin as any)
              .from("ai_api_keys")
              .update({ key_hash: keyHash, key_prefix: keyPrefix, is_active: true })
              .eq("id", data.id)
              .eq("customer_id", me.id)
              .select("id")
              .maybeSingle();

            if (updErr) throw updErr;
            if (!row) return reply({ ok: false, error: "API key tidak ditemukan." }, 404);

            const updated = await fetchUserKeyState(me.id);
            return reply({ ok: true, api_key: rawKey, key_prefix: keyPrefix, ...updated });
          }

          if (data.action === "test_chat") {
            // Require at least one active API key owned by the logged-in user so test chat uses their real key & quota.
            const { data: activeKey } = await (supabaseAdmin as any)
              .from("ai_api_keys")
              .select("id, daily_quota")
              .eq("customer_id", me.id)
              .eq("is_active", true)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();

            if (!activeKey) {
              return reply(
                { ok: false, error: "Buat API Key terlebih dahulu di tab Akses & API Key sebelum mengetes model." },
                400,
              );
            }

            const chatRes = await executeChatCompletion({
              customerId: me.id,
              keyId: activeKey.id as string,
              keyDailyQuota: typeof activeKey.daily_quota === "number" ? activeKey.daily_quota : null,
              rawBodyText: JSON.stringify({
                model: data.model,
                messages: [{ role: "user", content: data.message }],
                stream: false,
                max_tokens: 1024,
              }),
            });

            const chatJson = (await chatRes.json().catch(() => null)) as any;
            if (!chatRes.ok) {
              const msg = chatJson?.error?.message || "Gagal mengetes model. Coba lagi.";
              return reply({ ok: false, error: msg }, chatRes.status);
            }

            const answer =
              chatJson?.choices?.[0]?.message?.content ??
              chatJson?.choices?.[0]?.text ??
              "";
            const state = await fetchUserKeyState(me.id);
            return reply({ ok: true, answer: String(answer), usage: chatJson?.usage ?? null, quota: state.quota });
          }

          return reply({ ok: false, error: "Aksi tidak dikenal." }, 400);
        } catch (err) {
          console.error("[ai-keys]", err);
          return reply({ ok: false, error: "Terjadi gangguan sementara pada layanan API AI." }, 500);
        }
      },
    },
  },
});
