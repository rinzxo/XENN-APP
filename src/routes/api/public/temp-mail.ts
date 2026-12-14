import { createFileRoute } from "@tanstack/react-router";
import { isMailId, parseAccessLink, parseInbox } from "@/lib/generator-email";

// Reads a Generator Email inbox server-side (the site has no CORS). Reseller-only, rate limited per IP.
const hits = new Map<string, number[]>();
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

// The site redirects /domain/user to /inboxN/ and keeps the mailbox in cookies, so follow redirects by hand.
async function fetchInbox(path: string) {
  let url = `https://generator.email/${path}`;
  const jar = new Map<string, string>();
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html", Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") },
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const pair = c.split(";")[0] ?? "";
      const eq = pair.indexOf("=");
      if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) {
      url = new URL(next, url).toString().split("#")[0] ?? url;
      continue;
    }
    if (!res.ok) throw new Error(String(res.status));
    return res.text();
  }
  throw new Error("redirect loop");
}

export const Route = createFileRoute("/api/public/temp-mail")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "anon";
        const now = Date.now();
        const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
        if (recent.length >= 30) return Response.json({ error: "Terlalu sering. Tunggu sebentar lalu coba lagi." }, { status: 429 });
        const body = (await request.json().catch(() => null)) as { link?: unknown; id?: unknown } | null;
        const access = typeof body?.link === "string" ? parseAccessLink(body.link.slice(0, 300)) : null;
        if (!access) return Response.json({ error: "Link akses tidak valid. Contoh: https://generator.email/nama@domain.com" }, { status: 400 });
        const { getCustomer } = await import("@/lib/customer-api.server");
        const { membershipState } = await import("@/lib/reseller-api.server");
        const me = await getCustomer(request);
        const gate = me ? await membershipState(me.id, "tools") : null;
        if (!gate?.allowed) return Response.json({ error: gate && !gate.allowed ? gate.message : "Khusus Reseller. Silahkan join Reseller." }, { status: 403 });
        recent.push(now);
        hits.set(ip, recent);
        const path = `${access.domain}/${access.user}${isMailId(body?.id) ? `/${body.id}` : ""}`;
        try {
          const inbox = parseInbox(await fetchInbox(path));
          return Response.json({ email: `${access.user}@${access.domain}`, ...inbox });
        } catch {
          return Response.json({ error: "Generator Email sedang tidak bisa dihubungi. Coba lagi nanti." }, { status: 502 });
        }
      },
    },
  },
});
