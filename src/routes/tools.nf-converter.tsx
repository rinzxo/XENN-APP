import { createFileRoute } from "@tanstack/react-router";
import { NfConverter } from "@/components/nf-converter";

export const Route = createFileRoute("/tools/nf-converter")({
  head: () => ({
    meta: [
      { title: "NF Converter — Tools Xensyisme" },
      { name: "description", content: "NF Converter Cookie to Token di Tools Xensyisme." },
      { property: "og:title", content: "NF Converter — Tools Xensyisme" },
      { property: "og:description", content: "Konversi cookie akun milikmu melalui layanan NF Converter." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NfConverter,
});