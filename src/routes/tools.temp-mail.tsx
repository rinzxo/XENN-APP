import { createFileRoute } from "@tanstack/react-router";
import { TempMail } from "@/components/temp-mail";

export const Route = createFileRoute("/tools/temp-mail")({
  head: () => ({
    meta: [
      { title: "Generator Email — Tools Xensyisme" },
      { name: "description", content: "Buka inbox Generator Email dan terima kode verifikasi langsung di Tools Xensyisme." },
      { property: "og:title", content: "Generator Email — Tools Xensyisme" },
      { property: "og:description", content: "Terima kode dan inbox email lengkap dari link akses Generator Email." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TempMail,
});
