import { createFileRoute } from "@tanstack/react-router";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";

// Customer JSON API for the anonymous storefront. Each action validates the
// customer's random session token server-side.
export const Route = createFileRoute("/api/public/c/$action")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      POST: async ({ request, params }) => {
        const { handleCustomerAction } = await import("@/lib/customer-api.server");
        return withLocalCors(request, await handleCustomerAction(params.action, request));
      },
    },
  },
});
