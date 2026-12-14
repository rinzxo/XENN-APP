import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/referral")({
  server: { handlers: { POST: async ({ request }) => {
    const { handleReferral } = await import("@/lib/referral.server");
    return handleReferral(request);
  } } },
});
