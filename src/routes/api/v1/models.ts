import { createFileRoute } from "@tanstack/react-router";
import { aiCorsHeaders, getCatalogModels } from "@/lib/ai-gateway.server";

/**
 * OpenAI-compatible model catalog endpoint: GET /api/v1/models
 * Cached server-side with automatic fallback allowlist if upstream is unavailable.
 */
export const Route = createFileRoute("/api/v1/models")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: aiCorsHeaders() }),
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const forceRefresh = url.searchParams.get("refresh") === "1";
        const { status, defaultModel, models } = await getCatalogModels(forceRefresh);
        return new Response(
          JSON.stringify({
            object: "list",
            data: models,
            service_status: status,
            default_model: defaultModel,
            total: models.length,
          }),
          {
            status: 200,
            headers: aiCorsHeaders({ "Content-Type": "application/json; charset=utf-8" }),
          },
        );
      },
    },
  },
});
