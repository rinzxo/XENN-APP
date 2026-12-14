import { createFileRoute } from "@tanstack/react-router";
import { NfXen } from "@/components/nf-xen";

export const Route = createFileRoute("/tools/nf-xen")({
  head: () => ({ meta: [
    { title: "NF XEN V1 — Auto Create Xensyisme" },
    { name: "description", content: "NF XEN untuk Reseller Xensyisme dengan CAPTCHA manual dari layanan asal." },
    { property: "og:title", content: "NF XEN V1 — Auto Create Xensyisme" },
    { property: "og:description", content: "Akses NF XEN V1 dari Auto Create Xensyisme." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: NfXen,
});