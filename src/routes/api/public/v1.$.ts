import { createFileRoute } from "@tanstack/react-router";

// Reseller API (server-to-server). Authenticated by the reseller's API key in the handler.
const handle = async ({ request, params }: { request: Request; params: { _splat?: string } }) => {
  const { handleResellerApi } = await import("@/lib/reseller-api.server");
  return handleResellerApi((params._splat || "").replace(/^\/+|\/+$/g, ""), request);
};

export const Route = createFileRoute("/api/public/v1/$")({
  server: { handlers: { GET: handle, POST: handle } },
});
