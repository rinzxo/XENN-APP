import { createFileRoute } from "@tanstack/react-router";
import { SuntikXen } from "@/components/suntik-xen";

export const Route = createFileRoute("/tools/suntik-xen")({
  head: () => ({
    meta: [
      { title: "Suntik Xen — Auto Create Xensyisme" },
      { name: "description", content: "Kirim pesanan SMM gratis TikTok, Instagram dan lainnya langsung dari Xensyisme." },
      { property: "og:title", content: "Suntik Xen — Auto Create Xensyisme" },
      { property: "og:description", content: "SMM gratis langsung di Xensyisme." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SuntikXen,
});
