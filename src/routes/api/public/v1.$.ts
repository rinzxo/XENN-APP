import { createFileRoute } from "@tanstack/react-router";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";

// Reseller API (server-to-server). Authenticated by the reseller's API key in the handler.
const handle = async ({ request, params }: { request: Request; params: { _splat?: string } }) => {
  const { handleResellerApi } = await import("@/lib/reseller-api.server");
  return withLocalCors(request, await handleResellerApi((params._splat || "").replace(/^\/+|\/+$/g, ""), request));
};

export const Route = createFileRoute("/api/public/v1/$")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      GET: handle,
      POST: handle,
    },
  },
});
