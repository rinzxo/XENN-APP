import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { NF_V2_ORIGIN, NF_V2_SITEKEY, readCountries, readGeneratedLinks } from "@/lib/nf-v2";
import { nfQuotaExceededMessage } from "@/lib/reseller-rules";

const hits = new Map<string, number[]>();
const input = z.object({ country: z.string().regex(/^(RANDOM|[A-Z]{2})$/), hcaptchaToken: z.string().trim().min(1).max(16000) }).strict();
const privateHeaders = { "Cache-Control": "private, no-store" };

async function checkAccess(request: Request) {
  try {
    const { getCustomer } = await import("@/lib/customer-api.server");
    const { membershipState } = await import("@/lib/reseller-api.server");
    const me = await getCustomer(request);
    const gate = me ? await membershipState(me.id, "tools", "auto_create") : null;
    if (!me || !gate?.allowed) {
      return {
        denied: Response.json({ error: gate && !gate.allowed ? gate.message : "Khusus Reseller. Silahkan join Reseller." }, { status: 403, headers: privateHeaders }),
        customerId: null as string | null,
      };
    }
    return { denied: null, customerId: me.id };
  } catch (error) {
    console.error("[nf-v2] access check failed", error);
    return {
      denied: Response.json({ error: "Pemeriksaan akses sedang terganggu. Coba lagi." }, { status: 503, headers: privateHeaders }),
      customerId: null as string | null,
    };
  }
}

export const Route = createFileRoute("/api/public/nf-auto-gen")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { denied, customerId } = await checkAccess(request);
        if (denied || !customerId) return denied!;
        const { getNfQuotaState } = await import("@/lib/reseller-api.server");
        const nfQuota = await getNfQuotaState(customerId).catch(() => null);
        try {
          const response = await fetch(`${NF_V2_ORIGIN}/api/countries?limit=250`, { signal: AbortSignal.timeout(15000), redirect: "manual" });
          if (!response.ok) throw new Error("Provider unavailable");
          const countries = readCountries(await response.json());
          if (!countries.length) throw new Error("Invalid country list");
          return Response.json({ countries, siteKey: NF_V2_SITEKEY, nf_quota: nfQuota }, { headers: privateHeaders });
        } catch {
          return Response.json({ countries: [], siteKey: NF_V2_SITEKEY, nf_quota: nfQuota, error: "Daftar negara belum dapat dimuat dari layanan. Coba muat ulang; pilihan Acak tetap tersedia." }, { status: 502, headers: privateHeaders });
        }
      },
      POST: async ({ request }) => {
        const { denied, customerId } = await checkAccess(request);
        if (denied || !customerId) return denied!;
        const parsed = input.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Pilih negara dan selesaikan CAPTCHA dulu." }, { status: 400, headers: privateHeaders });
        const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "anon";
        const now = Date.now();
        const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
        if (recent.length >= 5) return Response.json({ error: "Terlalu sering. Tunggu 1 menit lalu coba lagi." }, { status: 429 });

        const { refundNfQuota, reserveNfQuota } = await import("@/lib/reseller-api.server");
        const quota = await reserveNfQuota(customerId);
        if (!quota.ok) {
          return Response.json(
            {
              error: nfQuotaExceededMessage(quota.limit),
              code: "NF_QUOTA_EXCEEDED",
              nf_quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining },
            },
            { status: 429, headers: privateHeaders },
          );
        }

        recent.push(now);
        hits.set(ip, recent);
        try {
          const res = await fetch(`${NF_V2_ORIGIN}/api/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
            body: JSON.stringify({ count: 1, country: parsed.data.country, stream: true, excludeEmails: [], hcaptchaToken: parsed.data.hcaptchaToken }),
            signal: AbortSignal.timeout(60_000),
            redirect: "manual",
          });
          if (!res.ok || !res.body) {
            await refundNfQuota(customerId);
            return Response.json({ error: res.status === 400 || res.status === 401 ? "CAPTCHA ditolak layanan. Selesaikan ulang CAPTCHA." : "Layanan NF V2 menolak permintaan. Coba lagi nanti." }, { status: 502, headers: privateHeaders });
          }
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let text = "", size = 0;
          try {
            while (true) {
              const { done, value } = await reader.read(); if (done) break;
              size += value.byteLength;
              if (size > 512000) { await reader.cancel(); throw new Error("Response too large"); }
              text += decoder.decode(value, { stream: true });
            }
            text += decoder.decode();
          } finally { reader.releaseLock(); }
          const links = readGeneratedLinks(text);
          if (!links) {
            await refundNfQuota(customerId);
            return Response.json({ error: "Layanan belum mengembalikan link NFToken yang dapat dibaca. Coba ulang CAPTCHA; bila berulang, format hasil layanan perlu diperiksa." }, { status: 502, headers: privateHeaders });
          }
          return Response.json(
            { links, nf_quota: { used: quota.used, limit: quota.limit, remaining: quota.remaining } },
            { headers: privateHeaders },
          );
        } catch {
          await refundNfQuota(customerId);
          return Response.json({ error: "Layanan NF V2 sedang tidak tersedia. Coba lagi nanti." }, { status: 502, headers: privateHeaders });
        }
      },
    },
  },
});
