import { createFileRoute } from "@tanstack/react-router";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";

export const Route = createFileRoute("/api/public/support-chat")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      POST: async ({ request }) => {
        const { handleSupportChat } = await import("@/lib/support-chat.server");
        return withLocalCors(request, await handleSupportChat(request));
      },
    },
  },
});
