import { createFileRoute } from "@tanstack/react-router";
import { AmXen } from "@/components/am-xen";

export const Route = createFileRoute("/tools/am-xen")({
  head: () => ({
    meta: [
      { title: "AM XEN — Auto Create Alight Motion Xensyisme" },
      { name: "description", content: "Auto Create akun Alight Motion Pro instan di Xensyisme." },
      { property: "og:title", content: "AM XEN — Auto Create Alight Motion Xensyisme" },
      { property: "og:description", content: "Buat akun Alight Motion Pro otomatis dari Xensyisme." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AmXen,
});
