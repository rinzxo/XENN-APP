import { createFileRoute } from "@tanstack/react-router";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";

export const Route = createFileRoute("/api/public/referral")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      POST: async ({ request }) => {
        const { handleReferral } = await import("@/lib/referral.server");
        return withLocalCors(request, await handleReferral(request));
      },
    },
  },
});
