import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getPpobApiProducts, createPpobBalanceOrderForApi, getPpobOrderStatusForApi } from "./ppob.server";
import { developerFeatureBlocked } from "./developer-features";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
function err(code: string, message: string, status: number) {
  return json({ ok: false, error: code, message }, status);
}
async function balanceOf(customerId: string) {
  const { data } = await supabaseAdmin.from("customers").select("balance").eq("id", customerId).single();
  return data?.balance ?? 0;
}

const ppobOrderSchema = z.object({
  product_code: z.string().trim().min(1).max(80),
  target_id: z.string().trim().min(3).max(64),
  server_id: z.string().trim().max(32).optional(),
  request_id: z.string().trim().min(4).max(80).optional(),
});

export async function handleResellerExtendedApi(path: string, request: Request, customerId: string): Promise<Response | null> {
  const method = request.method;
  const url = new URL(request.url);

  if (developerFeatureBlocked(path)) {
    return err("FORBIDDEN_FEATURE", "Jaspay dan seluruh layanan Auto Create tidak tersedia melalui API Developer. Gunakan menu toko.", 403);
  }

  // --- PPOB / TOP UP ---
  if (method === "GET" && path === "ppob/products") {
    const category = (url.searchParams.get("category") || "").trim().toLowerCase();
    const search = (url.searchParams.get("search") || "").trim().toLowerCase();
    const list = await getPpobApiProducts();
    const filtered = list.filter(
      (p) => (!category || p.category.toLowerCase() === category) && (!search || p.name.toLowerCase().includes(search) || p.game_name.toLowerCase().includes(search) || p.product_code.toLowerCase().includes(search)),
    );
    return json({ ok: true, count: filtered.length, products: filtered });
  }

  if (method === "POST" && path === "ppob/orders") {
    const parsed = ppobOrderSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return err("INVALID_REQUEST", "Body harus berisi product_code dan target_id.", 400);
    try {
      const order = await createPpobBalanceOrderForApi(customerId, parsed.data);
      return json({ ok: true, order, balance: await balanceOf(customerId) }, 201);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Gagal membuat pesanan PPOB.";
      if (msg.includes("INSUFFICIENT_BALANCE")) return json({ ok: false, error: "INSUFFICIENT_BALANCE", message: "Saldo tidak cukup.", balance: await balanceOf(customerId) }, 402);
      return err("PPOB_ERROR", msg, 400);
    }
  }

  if (method === "GET" && path.startsWith("ppob/orders/")) {
    const idOrCode = decodeURIComponent(path.slice("ppob/orders/".length)).trim();
    if (!idOrCode || idOrCode.length > 80) return err("INVALID_REQUEST", "ID pesanan PPOB tidak valid.", 400);
    const order = await getPpobOrderStatusForApi(customerId, idOrCode);
    return order ? json({ ok: true, order }) : err("ORDER_NOT_FOUND", "Pesanan PPOB tidak ditemukan.", 404);
  }

  return null;
}
