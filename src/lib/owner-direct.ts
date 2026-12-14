import { SUNTIK_ORIGIN } from "./suntik-xen";

/** Browser-only fallback to the owner's public API after our adapter returns 502. Never sends cookies or Xensyisme session headers. */
export async function ownerDirect(path: string, init?: { method?: "GET" | "POST"; body?: unknown; timeoutMs?: number }) {
  const res = await fetch(`${SUNTIK_ORIGIN}${path}`, {
    method: init?.method ?? "GET",
    mode: "cors",
    credentials: "omit",
    headers: init?.body !== undefined ? { "Content-Type": "application/json", Accept: "text/event-stream, application/json" } : { Accept: "application/json" },
    ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    signal: AbortSignal.timeout(init?.timeoutMs ?? 20000),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}
