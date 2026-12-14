import { createFileRoute } from "@tanstack/react-router";
import { EmailQu } from "@/components/emailqu";

export const Route = createFileRoute("/tools/emailqu")({
  head: () => ({
    meta: [
      { title: "EmailQu — Tools Xensyisme" },
      { name: "description", content: "Buka inbox EmailQu, terima kode verifikasi, dan baca inbox Outlook langsung di Tools Xensyisme." },
      { property: "og:title", content: "EmailQu — Tools Xensyisme" },
      { property: "og:description", content: "Inbox EmailQu dan Outlook Reader dengan kode verifikasi yang mudah disalin." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EmailQu,
});
