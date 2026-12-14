import { createFileRoute } from "@tanstack/react-router";
import { AiImage } from "@/components/ai-image";

export const Route = createFileRoute("/tools/ai-image")({
  head: () => ({
    meta: [
      { title: "AI Generate Gambar — Tools Xensyisme" },
      { name: "description", content: "Buat dan edit gambar dari teks dengan AI di Tools Xensyisme." },
      { property: "og:title", content: "AI Generate Gambar — Tools Xensyisme" },
      { property: "og:description", content: "Tulis deskripsi, pilih ukuran, dan dapatkan gambar AI langsung." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AiImage,
});
