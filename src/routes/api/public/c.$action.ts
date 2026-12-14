import { createFileRoute } from "@tanstack/react-router";

// Customer JSON API for the anonymous storefront. Each action validates the
// customer's random session token server-side.
export const Route = createFileRoute("/api/public/c/$action")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const { handleCustomerAction } = await import("@/lib/customer-api.server");
        return handleCustomerAction(params.action, request);
      },
    },
  },
});
