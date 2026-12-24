import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { normalizeFoundAt, parseClaudeReferralUrl, verifyWebhookSecret } from "@/lib/claude-reff";

const payloadSchema = z.object({
  url: z.string().min(1).max(500),
  source: z.string().trim().max(80).optional(),
  found_at: z.string().trim().max(80).optional(),
  note: z.string().trim().max(300).optional(),
});

/**
 * Webhook receiver for external real-time Claude referral link monitor (Muse).
 *
 * POST /api/public/webhook/claude-link
 * Header: X-Webhook-Secret: <CLAUDE_WEBHOOK_SECRET>
 * Body: { "url": "https://claude.ai/referral/xxxx", "source": "Facebook", "found_at": "..." }
 */
export const Route = createFileRoute("/api/public/webhook/claude-link")({
  server: {
    handlers: {
      GET: async () =>
        Response.json({
          ok: true,
          endpoint: "claude-link-webhook",
          configured: Boolean((process.env["CLAUDE_WEBHOOK_SECRET"] || "").trim()),
        }),

      POST: async ({ request }) => {
        const expectedSecret = process.env["CLAUDE_WEBHOOK_SECRET"] || "";
        if (!expectedSecret.trim()) {
          return Response.json(
            { ok: false, error: "WEBHOOK_NOT_CONFIGURED", message: "CLAUDE_WEBHOOK_SECRET belum diatur di server." },
            { status: 503 },
          );
        }

        const headerSecret =
          request.headers.get("x-webhook-secret") ||
          (request.headers.get("authorization") || "").replace(/^bearer\s+/i, "");

        if (!verifyWebhookSecret(headerSecret, expectedSecret)) {
          return Response.json({ ok: false, error: "UNAUTHORIZED", message: "Webhook secret tidak valid." }, { status: 401 });
        }

        const raw = await request.json().catch(() => null);
        const parsed = payloadSchema.safeParse(raw);
        if (!parsed.success) {
          return Response.json({ ok: false, error: "INVALID_PAYLOAD", message: "Body JSON harus berisi field url." }, { status: 400 });
        }

        const cleanUrl = parseClaudeReferralUrl(parsed.data.url);
        if (!cleanUrl) {
          return Response.json(
            { ok: false, error: "INVALID_URL", message: "URL harus HTTPS dengan domain claude.ai." },
            { status: 400 },
          );
        }

        const source = (parsed.data.source || "Public").slice(0, 80);
        const note = (parsed.data.note || "").slice(0, 300);
        const foundAt = normalizeFoundAt(parsed.data.found_at);

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: inserted, error } = await (supabaseAdmin as any)
          .from("claude_referral_links")
          .insert({ url: cleanUrl, source, note, found_at: foundAt })
          .select("id, url, source, note, found_at, created_at")
          .single();

        if (error) {
          if (error.code === "23505" || String(error.message || "").toLowerCase().includes("duplicate")) {
            return Response.json({ ok: true, duplicate: true, url: cleanUrl });
          }
          console.error("[claude-webhook] insert failed", error);
          return Response.json({ ok: false, error: "DB_ERROR", message: "Gagal menyimpan link." }, { status: 500 });
        }

        const { pushToAll } = await import("@/lib/push.server");
        void pushToAll(
          "Auto Hash Claude — Link Baru!",
          `Link referral baru masuk dari ${source}. Tap untuk langsung buka menu Auto Hash Claude.`,
          "/tool-claude-reff",
        );

        return Response.json({ ok: true, duplicate: false, item: inserted }, { status: 200 });
      },
    },
  },
});
