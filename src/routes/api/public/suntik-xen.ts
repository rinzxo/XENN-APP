import { createFileRoute } from "@tanstack/react-router";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";
import { z } from "zod";
import { SUNTIK_ORIGIN, readSmmOrder, readSmmServices, validSmmLink } from "@/lib/suntik-xen";

const hits = new Map<string, number[]>();
const headers = { "Cache-Control": "private, no-store" };
const input = z.object({ serviceId: z.number().int().positive().max(999999999), link: z.string().trim().max(500).refine(validSmmLink) }).strict();

async function checkAccess(request: Request) {
  try {
    const { getCustomer } = await import("@/lib/customer-api.server");
    const { membershipState } = await import("@/lib/reseller-api.server");
    const me = await getCustomer(request);
    const gate = me ? await membershipState(me.id, "tools", "auto_create") : null;
    return gate?.allowed ? null : Response.json({ error: gate?.message ?? "Khusus Reseller. Silahkan join Reseller." }, { status: 403, headers });
  } catch (error) {
    console.error("[suntik-xen] access check failed", error);
    return Response.json({ error: "Pemeriksaan akses sedang terganggu. Coba lagi." }, { status: 503, headers });
  }
}

export const Route = createFileRoute("/api/public/suntik-xen")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      GET: async ({ request }) => withLocalCors(request, await (async () => {
        const denied = await checkAccess(request); if (denied) return denied;
        try {
          const res = await fetch(`${SUNTIK_ORIGIN}/api/smm/services`, { signal: AbortSignal.timeout(15000), redirect: "manual" });
          if (!res.ok) throw new Error(`status ${res.status}`);
          const services = readSmmServices(await res.json());
          if (!services.length) throw new Error("empty");
          return Response.json({ services }, { headers });
        } catch {
          return Response.json({ services: [], error: "Daftar layanan belum dapat dimuat." }, { status: 502, headers });
        }
      })()),
      POST: async ({ request }) => withLocalCors(request, await (async () => {
        const denied = await checkAccess(request); if (denied) return denied;
        const parsed = input.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Pilih layanan dan isi link https yang benar." }, { status: 400, headers });
        const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "anon";
        const now = Date.now();
        const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
        if (recent.length >= 5) return Response.json({ error: "Terlalu sering. Tunggu 1 menit lalu coba lagi." }, { status: 429, headers });
        recent.push(now); hits.set(ip, recent);
        try {
          const res = await fetch(`${SUNTIK_ORIGIN}/api/smm/order`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
            body: JSON.stringify({ serviceId: parsed.data.serviceId, link: parsed.data.link, stream: true }),
            signal: AbortSignal.timeout(90_000), redirect: "manual",
          });
          if (!res.ok || !res.body) return Response.json({ error: "Layanan menolak permintaan." }, { status: 502, headers });
          const reader = res.body.getReader(); const decoder = new TextDecoder();
          let body = "", size = 0;
          try {
            while (true) {
              const { done, value } = await reader.read(); if (done) break;
              size += value.byteLength; if (size > 256000) { await reader.cancel(); break; }
              body += decoder.decode(value, { stream: true });
            }
            body += decoder.decode();
          } finally { reader.releaseLock(); }
          return Response.json({ result: readSmmOrder(body) }, { headers });
        } catch {
          return Response.json({ error: "Layanan sedang tidak tersedia." }, { status: 502, headers });
        }
      })()),
    },
  },
});
