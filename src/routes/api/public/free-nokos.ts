import { createFileRoute } from "@tanstack/react-router";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";
import { countriesFor, messagesFor, nokosRequest, numberFeed, numbersFor, numbersFromOtps, smsFeed } from "@/lib/free-nokos";

const BASE = "https://weak-deloris-nothing672434-fe85179d.koyeb.app";
const cache = new Map<string, { expires: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();
async function read(path: string, ttl: number): Promise<unknown> {
  const cached = cache.get(path);
  if (cached && cached.expires > Date.now()) return cached.data;
  const existing = inflight.get(path);
  if (existing) return existing;
  const task = (async () => {
    const response = await fetch(`${BASE}${path}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000), redirect: "manual" });
    if (!response.ok) throw new Error("upstream unavailable");
    const data: unknown = await response.json();
    cache.set(path, { data, expires: Date.now() + ttl });
    return data;
  })();
  inflight.set(path, task);
  try { return await task; } finally { inflight.delete(path); }
}

export const Route = createFileRoute("/api/public/free-nokos")({
  server: { handlers: {
    OPTIONS: async ({ request }) => localCorsPreflight(request),
    POST: async ({ request }) => withLocalCors(request, await (async () => {
    const headers = { "Cache-Control": "no-store" };
    const { getCustomer } = await import("@/lib/customer-api.server");
    const { membershipState } = await import("@/lib/reseller-api.server");
    const me = await getCustomer(request);
    const gate = me ? await membershipState(me.id, "tools", "auto_create") : null;
    if (!gate?.allowed) return Response.json({ error: gate?.message || "Silakan join Reseller untuk menggunakan Free Nokos Xen." }, { status: 403, headers });
    const parsed = nokosRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Pilihan negara atau nomor tidak valid." }, { status: 400, headers });
    try {
      const [numRaw, otpRaw] = await Promise.all([
        read("/api/numbers", 60000).catch(() => ({ success: true, numbers: [] })),
        read("/api/otps?limit=500", 5000),
      ]);
      const feed = smsFeed.parse(otpRaw);
      const fromInventory = numberFeed.safeParse(numRaw).success ? numberFeed.parse(numRaw).numbers : [];
      const mergedMap = new Map(fromInventory.map((n) => [n.number, n]));
      for (const n of numbersFromOtps(feed)) {
        if (!mergedMap.has(n.number)) mergedMap.set(n.number, n);
      }
      const numbers = [...mergedMap.values()];
      const body = parsed.data;
      if (body.action === "countries") return Response.json({ countries: countriesFor(numbers) }, { headers });
      const available = numbersFor(numbers, body.country);
      if (body.action === "numbers") return Response.json({ numbers: available }, { headers });
      if (!available.includes(body.number)) return Response.json({ error: "Nomor sudah tidak tersedia. Pilih nomor lain." }, { status: 400, headers });
      return Response.json({ messages: messagesFor(feed, body.number) }, { headers });
    } catch (error) {
      console.warn("Free Nokos provider read failed", error instanceof Error ? error.name : "UnknownError");
      return Response.json({ error: "FreeNumber sedang tidak bisa dihubungi. Coba muat ulang nanti." }, { status: 502, headers });
    }
  })()) } },
});