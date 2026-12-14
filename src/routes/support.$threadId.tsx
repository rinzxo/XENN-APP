import { createFileRoute } from "@tanstack/react-router";
import { SupportChat } from "@/components/support-chat";
export const Route = createFileRoute("/support/$threadId")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { view?: "cs" } =>
    search["view"] === "cs" ? { view: "cs" } : {},
  head: () => ({
    meta: [
      { title: "Percakapan — Xensyisme Ai" },
      {
        name: "description",
        content:
          "Tanya panduan beli, reseller, dan fitur Xensyisme atau hubungi CS Admin melalui Telegram.",
      },
      { property: "og:title", content: "Percakapan — Xensyisme Ai" },
      { property: "og:description", content: "Asisten panduan toko dan CS Telegram Xensyisme." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ThreadPage,
});
function ThreadPage() {
  const { threadId } = Route.useParams();
  return <SupportChat key={threadId} threadId={threadId} />;
}
