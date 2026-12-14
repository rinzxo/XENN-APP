import { createFileRoute } from "@tanstack/react-router";
import { mapQuMails, parseEmailquAddress, parseOutlookCombo } from "@/lib/emailqu";

// Reads EmailQu inboxes server-side (no CORS). Reseller-only, rate limited per IP. Outlook combos are never stored or logged.
const hits = new Map<string, number[]>();
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

function friendly(raw: string) {
  const text = raw.toLowerCase();
  if (/auth|aadsts|grant|token|password|login/.test(text)) return "Combo Outlook tidak bisa dipakai login. Periksa email, password, dan token.";
  return "Inbox Outlook belum bisa dibaca. Coba lagi nanti.";
}

export const Route = createFileRoute("/api/public/emailqu")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "anon";
        const now = Date.now();
        const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
        if (recent.length >= 30) return Response.json({ error: "Terlalu sering. Tunggu sebentar lalu coba lagi." }, { status: 429 });
        const body = (await request.json().catch(() => null)) as { mode?: unknown; address?: unknown; combo?: unknown } | null;
        const outlook = body?.mode === "outlook";
        const address = !outlook && typeof body?.address === "string" ? parseEmailquAddress(body.address.slice(0, 400)) : null;
        const combo = outlook && typeof body?.combo === "string" ? parseOutlookCombo(body.combo) : null;
        if (outlook && !combo) return Response.json({ error: "Format combo tidak valid. Contoh: email@outlook.com|password|token" }, { status: 400 });
        if (!outlook && !address) return Response.json({ error: "Alamat email tidak valid. Contoh: nama@domain.com" }, { status: 400 });

        const { getCustomer } = await import("@/lib/customer-api.server");
        const { membershipState } = await import("@/lib/reseller-api.server");
        const me = await getCustomer(request);
        const gate = me ? await membershipState(me.id, "tools") : null;
        if (!gate?.allowed) return Response.json({ error: gate && !gate.allowed ? gate.message : "Khusus Reseller. Silahkan join Reseller." }, { status: 403 });
        recent.push(now);
        hits.set(ip, recent);

        try {
          if (outlook) {
            const res = await fetch("https://emailqu.com/api/outlook/read-inbox", {
              method: "POST",
              headers: { "User-Agent": UA, "Content-Type": "application/json" },
              body: JSON.stringify({ combo }),
              signal: AbortSignal.timeout(45_000),
            });
            const json = (await res.json().catch(() => ({}))) as { email?: unknown; emails?: unknown; error?: unknown };
            if (!res.ok) return Response.json({ error: friendly(String(json.error ?? "")) }, { status: 422 });
            const mails = mapQuMails(json.emails);
            return Response.json({ email: typeof json.email === "string" ? json.email : String(combo).split("|")[0], mails });
          }
          const res = await fetch(`https://emailqu.com/api/public/emails/${encodeURIComponent(address!)}?limit=50`, {
            headers: { "User-Agent": UA, Accept: "application/json" },
            signal: AbortSignal.timeout(20_000),
          });
          if (!res.ok) throw new Error(String(res.status));
          const json = (await res.json()) as { emails?: unknown };
          return Response.json({ email: address, mails: mapQuMails(json.emails) });
        } catch {
          return Response.json({ error: "EmailQu sedang tidak bisa dihubungi. Coba lagi nanti." }, { status: 502 });
        }
      },
    },
  },
});
