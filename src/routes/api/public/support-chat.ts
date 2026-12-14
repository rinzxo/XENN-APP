import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/support-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleSupportChat } = await import("@/lib/support-chat.server");
        return handleSupportChat(request);
      },
    },
  },
});
