import { createFileRoute } from "@tanstack/react-router";
import { FreeNokos } from "@/components/free-nokos";

export const Route = createFileRoute("/tools/free-nokos")({
  head: () => ({ meta: [
    { title: "Free Nokos Xen — Xensyisme" },
    { name: "description", content: "Pilih negara dan nomor sementara publik untuk membaca SMS di Xensyisme." },
    { property: "og:title", content: "Free Nokos Xen — Xensyisme" },
    { property: "og:description", content: "Nomor sementara publik dan inbox SMS Free Nokos Xen." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: FreeNokos,
});