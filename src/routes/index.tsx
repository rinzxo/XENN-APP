import { createFileRoute } from "@tanstack/react-router";
import customerHtml from "@/customer/app.html?raw";

// The customer storefront is the user's original HTML/CSS design, served
// verbatim. Its script talks to /api/public/c/* for all data.
export const Route = createFileRoute("/")({
  server: {
    handlers: {
      GET: async () =>
        new Response(customerHtml, {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
        }),
    },
  },
  head: () => ({
    meta: [
      { title: "Xensyisme — Aplikasi Premium & Top Up" },
      { name: "description", content: "Katalog aplikasi premium, pulsa, kuota dan pilihan top up game di Xensyisme." },
      { property: "og:title", content: "Xensyisme — Aplikasi Premium & Top Up" },
      { property: "og:description", content: "Katalog aplikasi premium, pulsa, kuota dan pilihan top up game di Xensyisme." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => null,
});
