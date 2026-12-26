import { createFileRoute } from "@tanstack/react-router";
import { aiCorsHeaders, authenticateAiKey, executeChatCompletion } from "@/lib/ai-gateway.server";

/**
 * OpenAI-compatible Chat Completions endpoint: POST /api/v1/chat/completions
 * Authenticates `Authorization: Bearer xensyi-...`, enforces rate limits & quotas,
 * and forwards requests (including SSE streaming) to upstream without exposing upstream details.
 */
export const Route = createFileRoute("/api/v1/chat/completions")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: aiCorsHeaders() }),
      POST: async ({ request }) => {
        const auth = await authenticateAiKey(request);
        if (!auth.ok) return auth.response;
        const rawBodyText = await request.text().catch(() => "");
        return executeChatCompletion({
          customerId: auth.customerId,
          keyId: auth.keyId,
          keyDailyQuota: auth.keyDailyQuota,
          rawBodyText,
        });
      },
    },
  },
});
