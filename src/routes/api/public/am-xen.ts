import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";
import { nfQuotaExceededMessage } from "@/lib/reseller-rules";

/**
 * Alight Motion Auto Create server proxy (upstream: am.izzxd.my.id / IzzXd).
 * Paid subscribers: unlimited. Free/Trial users: up to 10 accounts/day (WIB reset).
 * Customer session headers are never forwarded to the upstream provider.
 */
const AM_BASE = "https://am.izzxd.my.id";
const EMAILQU_API = "https://emailqu.com/api/public/emails";
const UPSTREAM_HEADERS = {
  "Content-Type": "application/json",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Referer: AM_BASE,
};

function randomEmailquAddress(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `xen${hex}@emailqu.com`;
}

function extractAlightMagicLink(emails: unknown): string | null {
  if (!Array.isArray(emails)) return null;
  for (const item of emails) {
    const r = (item ?? {}) as Record<string, unknown>;
    const body = `${typeof r["body_text"] === "string" ? r["body_text"] : ""} ${typeof r["body_html"] === "string" ? r["body_html"] : ""}`;
    const direct = body.match(/https:\/\/alight-creative\.firebaseapp\.com\/[^\s"'<>]+/i)?.[0];
    if (direct) return direct.replace(/&amp;/g, "&");
    const fallback = body.match(/https:\/\/[^\s"'<>]*oobCode=[^\s"'<>]+/i)?.[0];
    if (fallback) return fallback.replace(/&amp;/g, "&");
  }
  return null;
}

async function waitForAlightLink(email: string, maxAttempts = 12, intervalMs = 1500): Promise<string | null> {
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    try {
      const res = await fetch(`${EMAILQU_API}/${encodeURIComponent(email)}?limit=5`, {
        headers: { "User-Agent": UPSTREAM_HEADERS["User-Agent"], Accept: "application/json" },
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) continue;
      const data = (await res.json().catch(() => null)) as { emails?: unknown } | null;
      const link = extractAlightLinkFromData(data);
      if (link) return link;
    } catch {
      // Retry on transient poll error.
    }
  }
  return null;
}

function extractAlightLinkFromData(data: { emails?: unknown } | null): string | null {
  return data ? extractAlightMagicLink(data.emails) : null;
}

const reqSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("auto") }),
  z.object({ mode: z.literal("send"), email: z.string().trim().email("Format email tidak valid.").max(200) }),
  z.object({
    mode: z.literal("verify"),
    email: z.string().trim().email("Format email tidak valid.").max(200),
    link: z.string().trim().url("Format link verifikasi tidak valid.").max(4000),
  }),
]);

export const Route = createFileRoute("/api/public/am-xen")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      GET: async ({ request }) => {
        const reply = (body: unknown, status = 200) => withLocalCors(request, Response.json(body, { status }));
        const { getCustomer } = await import("@/lib/customer-api.server");
        const { getNfQuotaState, membershipState } = await import("@/lib/reseller-api.server");
        const me = await getCustomer(request);
        if (!me) {
          return reply({ ok: false, error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." }, 401);
        }
        const gate = await membershipState(me.id, "tools", "auto_create");
        if (!gate.allowed) {
          const status = gate.code === "FEATURE_MAINTENANCE" ? 503 : 403;
          return reply({ ok: false, error: gate.message }, status);
        }
        const quota = await getNfQuotaState(me.id).catch(() => ({ used: 0, limit: null, remaining: null }));
        return reply({ ok: true, subscribed: quota.limit === null, quota });
      },

      POST: async ({ request }) => {
        const reply = (body: unknown, status = 200) => withLocalCors(request, Response.json(body, { status }));
        const { getCustomer } = await import("@/lib/customer-api.server");
        const { getNfQuotaState, membershipState, refundNfQuota, reserveNfQuota } = await import("@/lib/reseller-api.server");
        const me = await getCustomer(request);
        if (!me) {
          return reply({ ok: false, error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." }, 401);
        }

        const raw = await request.json().catch(() => null);
        const parsed = reqSchema.safeParse(raw);
        if (!parsed.success) {
          const msg = parsed.error.issues[0]?.message || "Permintaan tidak valid.";
          return reply({ ok: false, error: msg }, 400);
        }

        const gate = await membershipState(me.id, "tools", "auto_create");
        if (!gate.allowed) {
          const status = gate.code === "FEATURE_MAINTENANCE" ? 503 : 403;
          return reply({ ok: false, error: gate.message }, status);
        }

        const input = parsed.data;
        let consumedQuota = false;
        let quota: { used: number; limit: number | null; remaining: number | null } = {
          used: 0,
          limit: null,
          remaining: null,
        };

        if (input.mode === "send") {
          quota = await getNfQuotaState(me.id).catch(() => quota);
          if (quota.limit !== null && quota.remaining === 0) {
            return reply({ ok: false, code: "QUOTA_EXCEEDED", error: nfQuotaExceededMessage(quota.limit), quota }, 429);
          }
        } else {
          const reserved = await reserveNfQuota(me.id);
          quota = { used: reserved.used, limit: reserved.limit, remaining: reserved.remaining };
          if (!reserved.ok) {
            return reply({ ok: false, code: "QUOTA_EXCEEDED", error: nfQuotaExceededMessage(reserved.limit), quota }, 429);
          }
          consumedQuota = reserved.limit !== null;
        }
        const refundIfNeeded = async () => { if (consumedQuota) await refundNfQuota(me.id); };

        try {
          if (input.mode === "auto") {
            // Self-orchestrated fast pipeline: fresh @emailqu.com -> send magic link -> poll EmailQu (~2-4s) -> verify & activate Pro.
            const email = randomEmailquAddress();
            const sendRes = await fetch(`${AM_BASE}/api/prem/send`, {
              method: "POST",
              headers: UPSTREAM_HEADERS,
              body: JSON.stringify({ email }),
              signal: AbortSignal.timeout(15_000),
            });
            const sendData = (await sendRes.json().catch(() => null)) as {
              status?: boolean;
              error?: string;
              message?: string;
            } | null;

            if (!sendRes.ok || !sendData || sendData.status === false) {
              await refundIfNeeded();
              const errMsg = sendData?.error || sendData?.message || "Gagal memulai pembuatan akun Alight Motion. Coba lagi sebentar.";
              return reply({ ok: false, error: String(errMsg).slice(0, 200), quota }, 502);
            }

            const magicLink = await waitForAlightLink(email, 12, 1500);
            if (!magicLink) {
              await refundIfNeeded();
              return reply(
                { ok: false, error: "Link verifikasi belum masuk ke inbox. Silakan coba klik ulang.", quota },
                504,
              );
            }

            const verifyRes = await fetch(`${AM_BASE}/api/prem/verify`, {
              method: "POST",
              headers: UPSTREAM_HEADERS,
              body: JSON.stringify({ email, link: magicLink }),
              signal: AbortSignal.timeout(25_000),
            });
            const verifyData = (await verifyRes.json().catch(() => null)) as {
              status?: boolean;
              error?: string;
              message?: string;
              uid?: string;
              membershipStatus?: string;
              planName?: string;
              orderId?: string;
              validUntil?: string;
            } | null;

            if (!verifyRes.ok || !verifyData || verifyData.status === false) {
              await refundIfNeeded();
              const errMsg = verifyData?.error || verifyData?.message || "Aktivasi Pro gagal. Silakan coba lagi.";
              return reply({ ok: false, error: String(errMsg).slice(0, 200), quota }, 502);
            }

            return reply({
              ok: true,
              mode: "auto",
              account: {
                email,
                paket: verifyData.planName || "Alight Motion Pro (Annual)",
                status_akun: verifyData.membershipStatus || "PREMIUM_ACTIVE",
                berlaku_sampai: verifyData.validUntil ? String(verifyData.validUntil).slice(0, 10) : "1 Tahun",
                cara_login: "Login di Alight Motion pakai email ini, lalu ambil link login di Tools → EmailQu.",
              },
              quota,
            });
          }

          if (input.mode === "send") {
            const res = await fetch(`${AM_BASE}/api/prem/send`, {
              method: "POST",
              headers: UPSTREAM_HEADERS,
              body: JSON.stringify({ email: input.email.toLowerCase() }),
              signal: AbortSignal.timeout(25_000),
            });
            const data = (await res.json().catch(() => null)) as {
              status?: boolean;
              error?: string;
              message?: string;
            } | null;

            if (!res.ok || !data || data.status === false) {
              const errMsg = data?.error || data?.message || "Gagal mengirim link verifikasi ke email.";
              return reply({ ok: false, error: String(errMsg).slice(0, 200), quota }, 502);
            }

            return reply({
              ok: true,
              mode: "send",
              email: input.email.toLowerCase(),
              message: data.message || "Link verifikasi berhasil dikirim. Cek inbox email kamu lalu tempel link di langkah 2.",
              quota,
            });
          }

          // mode === "verify"
          const res = await fetch(`${AM_BASE}/api/prem/verify`, {
            method: "POST",
            headers: UPSTREAM_HEADERS,
            body: JSON.stringify({ email: input.email.toLowerCase(), link: input.link }),
            signal: AbortSignal.timeout(30_000),
          });
          const data = (await res.json().catch(() => null)) as {
            status?: boolean;
            error?: string;
            message?: string;
            uid?: string;
            membershipStatus?: string;
            planName?: string;
            orderId?: string;
            validUntil?: string;
            valid?: boolean;
          } | null;

          if (!res.ok || !data || data.status === false) {
            await refundIfNeeded();
            const errMsg = data?.error || data?.message || "Verifikasi atau aktivasi Pro gagal. Pastikan link masih baru.";
            return reply({ ok: false, error: String(errMsg).slice(0, 200), quota }, 502);
          }

          return reply({
            ok: true,
            mode: "verify",
            result: {
              email: input.email.toLowerCase(),
              uid: data.uid ?? null,
              membershipStatus: data.membershipStatus || "PREMIUM_ACTIVE",
              planName: data.planName || "Alight Motion Pro (Annual)",
              orderId: data.orderId ?? null,
              validUntil: data.validUntil ?? null,
            },
            quota,
          });
        } catch {
          await refundIfNeeded();
          return reply(
            { ok: false, error: "Layanan Alight Motion sedang tidak tersedia. Coba lagi sebentar.", quota },
            502,
          );
        }
      },
    },
  },
});
