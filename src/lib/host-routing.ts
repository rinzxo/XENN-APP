import { renderAppLandingHtml } from "./app-landing";

const DEFAULT_ROOT_HOST = "xensyismesupply.web.id";
const DEFAULT_ADMIN_HOST = "admin.xensyismesupply.web.id";
const DEFAULT_DOWNLOAD_HOST = "download.xensyismesupply.web.id";
const DEFAULT_APP_HOST = "app.xensyismesupply.web.id";

function cleanHost(raw: string | null | undefined): string {
  return (raw || "").split(",")[0]!.trim().toLowerCase().replace(/:\d+$/, "");
}

export function isAppPwaHost(request: Request): boolean {
  const url = new URL(request.url);
  const host = requestHost(request, url);
  if (!host) return false;
  const appHost = cleanHost(process.env["APP_HOST"] || DEFAULT_APP_HOST);
  if (host === appHost) return true;
  const iosUrl = (process.env["IOS_PWA_URL"] || "").trim();
  if (iosUrl) {
    try {
      if (cleanHost(new URL(iosUrl).host) === host) return true;
    } catch {
      // ignore invalid IOS_PWA_URL
    }
  }
  return false;
}

function requestHost(request: Request, url: URL): string {
  return cleanHost(request.headers.get("x-forwarded-host") || request.headers.get("host") || url.host);
}

function isStaticOrInternalPath(pathname: string): boolean {
  return (
    pathname.startsWith("/_serverFn") ||
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/__") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/manifest.json" ||
    /\.(?:js|mjs|css|png|jpe?g|webp|svg|ico|woff2?|ttf|map)$/i.test(pathname)
  );
}

/**
 * Enforces subdomain separation in production:
 * - admin.xensyismesupply.web.id    -> Admin panel only (/ -> /admin)
 * - download.xensyismesupply.web.id -> APK/iOS download landing page (/admin -> 404)
 * - xensyismesupply.web.id          -> API, WebView tools (/tools/*), /gift/*, /masuk only; / and /admin -> 404
 */
export function resolveHostRouting(request: Request): Response | null {
  const url = new URL(request.url);
  const host = requestHost(request, url);
  const pathname = url.pathname;

  if (!host || host === "localhost" || host === "127.0.0.1" || host.endsWith(".vercel.app")) {
    return null;
  }

  const rootHost = cleanHost(process.env["ROOT_HOST"] || DEFAULT_ROOT_HOST);
  const adminHost = cleanHost(process.env["ADMIN_HOST"] || DEFAULT_ADMIN_HOST);
  const downloadHost = cleanHost(process.env["DOWNLOAD_HOST"] || DEFAULT_DOWNLOAD_HOST);

  // 1. Admin subdomain
  if (host === adminHost) {
    if (pathname === "/" || pathname === "") {
      return Response.redirect(new URL("/admin", url.origin), 302);
    }
    if (
      pathname === "/admin" ||
      pathname.startsWith("/admin/") ||
      pathname.startsWith("/api/") ||
      isStaticOrInternalPath(pathname)
    ) {
      return null;
    }
    return Response.redirect(new URL("/admin", url.origin), 302);
  }

  // 2. Download landing subdomain
  if (host === downloadHost) {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      return new Response("Not Found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    if (pathname === "/" || pathname === "") {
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
    }
    if (pathname === "/privacy" || pathname === "/docs" || isStaticOrInternalPath(pathname)) {
      return null;
    }
    return Response.redirect(new URL("/", url.origin), 302);
  }

  // 2b. App PWA subdomain (iOS / Add to Home Screen) — block /admin, allow storefront + API + tools
  if (isAppPwaHost(request)) {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      return new Response("Not Found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    return null;
  }

  // 3. Root API/app backend domain (block casual browser access to / and /admin)
  if (host === rootHost || host === `www.${rootHost}`) {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      return new Response("Not Found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    if (pathname === "/" || pathname === "") {
      const gift = (url.searchParams.get("gift") || "").trim().toUpperCase();
      if (/^GIFT-[A-F0-9]{12}$/.test(gift)) {
        return Response.redirect(new URL(`/gift/${gift}`, url.origin), 302);
      }
      if (process.env["WEB_STOREFRONT_ENABLED"] === "true") {
        return null;
      }
      return new Response("Not Found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    // Keep /api/*, /tools/* (APK WebViews), /gift/*, /masuk, /privacy, /docs, /support* reachable
    return null;
  }

  return null;
}
