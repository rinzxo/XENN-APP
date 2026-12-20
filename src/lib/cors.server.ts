const STATIC_ALLOWED_ORIGINS = new Set([
  "http://localhost:8081",
  "http://127.0.0.1:8081",
  "https://ios.xensyismesupply.web.id",
]);

function allowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (STATIC_ALLOWED_ORIGINS.has(origin)) return true;
  const configured = (process.env["IOS_PWA_URL"] || "").trim();
  if (!configured) return false;
  try {
    return new URL(configured).origin === origin;
  } catch {
    return false;
  }
}

export function isLocalDevOrigin(origin: string | null): boolean {
  return allowedOrigin(origin);
}

export function localCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin") || "";
  if (!allowedOrigin(origin)) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization, x-api-key, x-customer-token",
    vary: "Origin",
  };
}

export function localCorsPreflight(request: Request): Response {
  return new Response(null, { status: 204, headers: localCorsHeaders(request) });
}

export function withLocalCors(request: Request, res: Response): Response {
  const cors = localCorsHeaders(request);
  if (!Object.keys(cors).length) return res;
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(cors)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
