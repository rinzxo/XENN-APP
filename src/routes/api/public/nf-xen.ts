import { createFileRoute } from "@tanstack/react-router";
import { nfQuotaExceededMessage } from "@/lib/reseller-rules";

// NF XEN: the customer solves the owner's hCaptcha manually in our UI; we pass that one token to the owner's
// generator to open a session, then request one link. Reseller-only, daily tier quota enforced, account details are not returned.
const ORIGIN = "https://yogaxd-netflix.vercel.app";
const hits = new Map<string, number[]>();

export const Route = createFileRoute("/api/public/nf-xen")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "anon";
        const now = Date.now();
        const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
        if (recent.length >= 5) return Response.json({ error: "Terlalu sering. Tunggu 1 menit lalu coba lagi." }, { status: 429 });
        const body = (await request.json().catch(() => null)) as { htoken?: unknown } | null;
        const htoken = typeof body?.htoken === "string" ? body.htoken.trim() : "";
        if (!htoken || htoken.length > 8000) return Response.json({ error: "Selesaikan CAPTCHA dulu." }, { status: 400 });
        const { getCustomer } = await import("@/lib/customer-api.server");
        const { membershipState, refundNfQuota, reserveNfQuota } = await import("@/lib/reseller-api.server");
        const me = await getCustomer(request);
        const gate = me ? await membershipState(me.id, "tools", "auto_create") : null;
        if (!me || !gate?.allowed) return Response.json({ error: gate && !gate.allowed ? gate.message : "Khusus Reseller. Silahkan join Reseller." }, { status: 403 });

        const quota = await reserveNfQuota(me.id);
        if (!quota.ok) {
          return Response.json(
            {
              error: nfQuotaExceededMessage(quota.limit),
              code: "NF_QUOTA_EXCEEDED",
              nf_quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
            },
            { status: 429 },
          );
        }

        recent.push(now);
        hits.set(ip, recent);
        const headers = { "Content-Type": "application/json", Origin: ORIGIN, Referer: `${ORIGIN}/` };
        try {
          const s = await fetch(`${ORIGIN}/api/session`, { method: "POST", headers, body: JSON.stringify({ htoken }), signal: AbortSignal.timeout(20_000) });
          const session = (await s.json().catch(() => null)) as { token?: unknown; message?: unknown } | null;
          if (!s.ok || typeof session?.token !== "string") {
            await refundNfQuota(me.id);
            return Response.json({ error: typeof session?.message === "string" ? `CAPTCHA ditolak: ${session.message.slice(0, 150)}` : "CAPTCHA ditolak. Coba selesaikan ulang." }, { status: 502 });
          }
          const g = await fetch(`${ORIGIN}/api/proxy?action=generate&device=desktop&pool=cloud`, {
            headers: { ...headers, "X-Session-Token": session.token },
            signal: AbortSignal.timeout(30_000),
          });
          const data = (await g.json().catch(() => null)) as { url?: unknown; message?: unknown; expires?: unknown; details?: Record<string, unknown> } | null;
          const match = typeof data?.url === "string" ? data.url.match(/[?&]nftoken=([^&]+)/) : null;
          if (!g.ok || !match?.[1]) {
            await refundNfQuota(me.id);
            return Response.json({ error: typeof data?.message === "string" ? data.message.slice(0, 200) : "Gagal generate link. Coba lagi." }, { status: 502 });
          }
          const t = match[1];
          const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 60) : null);
          return Response.json({
            links: { pc: `https://netflix.com/?nftoken=${t}`, android: `https://netflix.com/unsupported?nftoken=${t}`, tv: `https://netflix.com/tv2?nftoken=${t}` },
            expiry: text(data?.expires),
            plan: text(data?.details?.["Plan"]),
            country: text(data?.details?.["Country"]),
            nf_quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
          });
        } catch {
          await refundNfQuota(me.id);
          return Response.json({ error: "Layanan NF XEN sedang tidak tersedia. Coba lagi nanti." }, { status: 502 });
        }
      },
    },
  },
});
