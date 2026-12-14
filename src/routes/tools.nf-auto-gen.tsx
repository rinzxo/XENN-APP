import { createFileRoute } from "@tanstack/react-router";
import { NfAutoGen } from "@/components/nf-auto-gen";

export const Route = createFileRoute("/tools/nf-auto-gen")({
  head: () => ({
    meta: [
      { title: "NF XEN V2 — Auto Create Xensyisme" },
      { name: "description", content: "Buat link NF XEN V2 dengan pilihan negara dan CAPTCHA manual langsung di Xensyisme." },
      { property: "og:title", content: "NF XEN V2 — Auto Create Xensyisme" },
      { property: "og:description", content: "NF XEN V2 dengan pilihan negara dan verifikasi CAPTCHA oleh pengguna." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NfAutoGen,
});
