import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
export const Route = createFileRoute("/support/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Bantuan — Xensyisme Ai" },
      { name: "description", content: "Panduan dan CS Telegram Xensyisme." },
      { property: "og:title", content: "Bantuan — Xensyisme Ai" },
      { property: "og:description", content: "Panduan dan kontak CS Xensyisme." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SupportStart,
});
function SupportStart() {
  const navigate = useNavigate();
  useEffect(() => {
    navigate({
      to: "/support/$threadId",
      params: { threadId: crypto.randomUUID() },
      search: window.location.search.includes("view=cs") ? { view: "cs" } : {},
      replace: true,
    });
  }, [navigate]);
  return <div className="bg-background p-5 text-foreground">Memuat bantuan...</div>;
}
