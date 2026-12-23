import { createFileRoute } from "@tanstack/react-router";
import customerHtml from "@/customer/app.html?raw";
import { renderAppLandingHtml } from "@/lib/app-landing";
import { isAppPwaHost } from "@/lib/host-routing";

// Serves the App-Only download landing page by default while preserving the full
// web storefront (src/customer/app.html) behind WEB_STOREFRONT_ENABLED=true.
export const Route = createFileRoute("/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const gift = (url.searchParams.get("gift") || "").trim().toUpperCase();
        if (/^GIFT-[A-F0-9]{12}$/.test(gift)) {
          return Response.redirect(new URL(`/gift/${gift}`, url.origin), 302);
        }

        const webOpen = process.env["WEB_STOREFRONT_ENABLED"] === "true" || isAppPwaHost(request);
        if (webOpen) {
          return new Response(customerHtml, {
            headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
          });
        }

        const html = renderAppLandingHtml({
          apkUrl: process.env["APK_DOWNLOAD_URL"],
          iosUrl: process.env["IOS_PWA_URL"],
          versionLabel: process.env["APK_VERSION_LABEL"] || "v1.2",
        });
        return new Response(html, {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "public, max-age=60, s-maxage=300",
          },
        });
      },
    },
  },
  head: () => ({
    meta: [
      { title: "Xensyisme | Unduh Aplikasi Resmi" },
      { name: "description", content: "Unduh aplikasi resmi Xensyisme untuk Auto Create akun aplikasi premium instan, Method eksklusif, dan PPOB." },
      { property: "og:title", content: "Xensyisme | Unduh Aplikasi Resmi" },
      { property: "og:description", content: "Unduh aplikasi resmi Xensyisme untuk Android." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => null,
});
