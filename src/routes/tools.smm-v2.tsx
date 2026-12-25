import { createFileRoute } from "@tanstack/react-router";
import { SuntikXen } from "@/components/suntik-xen";

export const Route = createFileRoute("/tools/smm-v2")({
  head: () => ({
    meta: [
      { title: "SMM V2 — Auto Create Xensyisme" },
      { name: "description", content: "Kirim pesanan SMM V2 langsung dari perangkat kamu di Xensyisme." },
    ],
  }),
  component: () => <SuntikXen title="SMM V2" />,
});
