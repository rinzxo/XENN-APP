import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { decryptText, randomChars, randomToken, sha256Hex } from "./security.server";
import { currentPaidMembership, membershipCapabilities, planCapabilities, resellerGate, type MembershipCapability } from "./reseller-rules";
import { assertFeatureOpen } from "./feature-maintenance.server";
import type { Feature } from "./feature-rules";
import { handleResellerExtendedApi } from "./reseller-extended.server";

// Public JSON API for resellers' own web stores. Auth: `Authorization: Bearer XENSY_...`.
// Every request re-checks that the reseller membership is still active.

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
function err(code: string, message: string, status: number) {
  return json({ ok: false, error: code, message }, status);
}

export function newApiKey() {
  return `XENSY_${randomToken()}`;
}

export async function membershipState(customerId: string, feature?: Feature, cap?: MembershipCapability) {
  if (feature) {
    try { await assertFeatureOpen(feature); }
    catch (error) { return { allowed: false as const, code: "FEATURE_MAINTENANCE", message: error instanceof Error ? error.message : "Fitur belum tersedia." }; }
  }
  const { data } = await supabaseAdmin
    .from("reseller_memberships")
    .select("status, expires_at, duration_days, source")
    .eq("customer_id", customerId)
    .neq("source", "trial")
    .order("created_at", { ascending: false });
  const now = new Date();
  return resellerGate(currentPaidMembership(data ?? [], now), now, cap);
}

export type NfQuotaState = {
  used: number;
  limit: number | null;
  remaining: number | null;
};

function todayWibDate(): string {
  const wib = new Date(Date.now() + 7 * 3600_000);
  return wib.toISOString().slice(0, 10);
}

export async function getNfQuotaState(
  customerId: string,
  durationDays?: number | null,
  source?: string | null,
): Promise<NfQuotaState> {
  let limit: number | null;
  if (durationDays !== undefined) {
    limit = planCapabilities(durationDays, source).nf_daily_limit;
  } else {
    const { data } = await supabaseAdmin
      .from("reseller_memberships")
      .select("status, expires_at, duration_days, source")
      .eq("customer_id", customerId)
      .neq("source", "trial")
      .order("created_at", { ascending: false });
    const now = new Date();
    const caps = membershipCapabilities(currentPaidMembership(data ?? [], now), now);
    limit = caps.auto_create ? caps.nf_daily_limit : 0;
  }
  const { data: row } = await (supabaseAdmin as any)
    .from("nf_create_daily_usage")
    .select("used_count")
    .eq("customer_id", customerId)
    .eq("usage_date", todayWibDate())
    .maybeSingle();
  const used = Number(row?.used_count ?? 0);
  return {
    used,
    limit,
    remaining: limit === null ? null : Math.max(0, limit - used),
  };
}

export async function reserveNfQuota(customerId: string): Promise<{ ok: boolean } & NfQuotaState> {
  const { data } = await supabaseAdmin
    .from("reseller_memberships")
    .select("status, expires_at, duration_days, source")
    .eq("customer_id", customerId)
    .neq("source", "trial")
    .order("created_at", { ascending: false });
  const now = new Date();
  const m = currentPaidMembership(data ?? [], now);
  const caps = membershipCapabilities(m, now);
  if (!caps.auto_create) return { ok: false, used: 0, limit: 0, remaining: 0 };

  const { data: rpcRes, error } = await (supabaseAdmin as any).rpc("consume_nf_create_quota", {
    _customer: customerId,
    _limit: caps.nf_daily_limit,
  });
  if (error || !rpcRes) throw error ?? new Error("QUOTA_CHECK_FAILED");
  return {
    ok: Boolean(rpcRes.ok),
    used: Number(rpcRes.used ?? 0),
    limit: rpcRes.limit === null || rpcRes.limit === undefined ? null : Number(rpcRes.limit),
    remaining: rpcRes.remaining === null || rpcRes.remaining === undefined ? null : Number(rpcRes.remaining),
  };
}

export async function refundNfQuota(customerId: string): Promise<void> {
  await (supabaseAdmin as any).rpc("refund_nf_create_quota", { _customer: customerId }).catch(() => {});
}

async function authenticate(request: Request) {
  const h = request.headers.get("authorization") || "";
  const key = /^bearer\s+/i.test(h) ? h.replace(/^bearer\s+/i, "").trim() : (request.headers.get("x-api-key") || "").trim();
  if (!(key.startsWith("XENSY_") || key.startsWith("xsk_")) || key.length > 200) return { res: err("INVALID_API_KEY", "API key tidak valid.", 401) };
  const { data: k } = await supabaseAdmin.from("api_keys").select("id, customer_id").eq("key_hash", await sha256Hex(key)).maybeSingle();
  if (!k) return { res: err("INVALID_API_KEY", "API key tidak valid.", 401) };
  const { data: ok } = await supabaseAdmin.rpc("hit_rate_limit", { _bucket: `api:${k.id}`, _max: 60, _window_seconds: 60 });
  if (ok === false) return { res: err("RATE_LIMITED", "Terlalu banyak permintaan. Maksimal 60 per menit.", 429) };
  const gate = await membershipState(k.customer_id, "developer");
  if (!gate.allowed) return { res: err(gate.code, gate.message, 403) };
  await supabaseAdmin.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", k.id);
  return { customerId: k.customer_id };
}

async function balanceOf(customerId: string) {
  const { data } = await supabaseAdmin.from("customers").select("balance").eq("id", customerId).single();
  return data?.balance ?? 0;
}

async function orderDetail(orderCode: string, customerId: string) {
  const { data: o } = await supabaseAdmin
    .from("orders")
    .select("id, order_code, product_id, product_name_snapshot, quantity, unit_price_snapshot, price_snapshot, payment_status, fulfillment_status, created_at")
    .eq("order_code", orderCode).eq("customer_id", customerId).eq("order_type", "product").maybeSingle();
  if (!o) return null;
  let accounts: { email: string | null; password: string | null; cookies: string | null; link: string | null; notes: string }[] = [];
  if (o.payment_status === "paid") {
    const { data: stocks } = await supabaseAdmin.from("product_stock")
      .select("email_or_username, enc_password, enc_cookies, enc_link, notes").eq("sold_order_id", o.id).eq("status", "sold").order("created_at").order("id");
    accounts = await Promise.all((stocks ?? []).map(async (s) => ({
      email: s.email_or_username, password: await decryptText(s.enc_password), cookies: await decryptText(s.enc_cookies), link: await decryptText(s.enc_link), notes: s.notes || "",
    })));
  }
  return {
    order_code: o.order_code, product_id: o.product_id, product_name: o.product_name_snapshot, quantity: o.quantity,
    unit_price: o.unit_price_snapshot, total: o.price_snapshot, status: o.payment_status === "paid" ? o.fulfillment_status : o.payment_status,
    created_at: o.created_at, accounts,
  };
}

export async function handleResellerApi(path: string, request: Request): Promise<Response> {
  try {
    const auth = await authenticate(request);
    if (auth.res) return auth.res;
    const me = auth.customerId;
    if (!me) return err("INVALID_API_KEY", "API key tidak valid.", 401);
    const method = request.method;

    if (method === "GET" && path === "balance") return json({ ok: true, balance: await balanceOf(me), currency: "IDR" });

    if (method === "GET" && path === "products") {
      const query = new URL(request.url).searchParams;
      const parsed = z.object({ limit: z.coerce.number().int().min(1).max(200).default(200), offset: z.coerce.number().int().min(0).max(100000).default(0) }).safeParse({ ...(query.has("limit") ? { limit: query.get("limit") } : {}), ...(query.has("offset") ? { offset: query.get("offset") } : {}) });
      if (!parsed.success) return err("INVALID_REQUEST", "limit harus 1–200 dan offset harus bilangan bulat 0–100000.", 400);
      const { limit, offset } = parsed.data;
      const { data: products, error: productError, count } = await supabaseAdmin.from("products")
        .select("id, name, description, package_label, duration_label, logo_url, price", { count: "exact" })
        .eq("is_active", true).is("archived_at", null).order("display_order").order("created_at").order("id").range(offset, offset + limit - 1);
      if (productError) throw productError;
      const ids = (products ?? []).map((p) => p.id);
      const counts: Record<string, number> = {};
      if (ids.length) {
        const { data: stocks, error: countError } = await supabaseAdmin.rpc("available_stock_counts", { _products: ids });
        if (countError) throw countError;
        for (const stock of stocks ?? []) counts[stock.product_id] = Number(stock.stock);
      }
      const total = count ?? 0;
      const origin = new URL(request.url).origin;
      return json({ ok: true, products: (products ?? []).map((p) => ({ ...p, logo_url: p.logo_url ? new URL(p.logo_url, origin).href : null, stock: counts[p.id] ?? 0 })), total, limit, offset, has_more: offset + (products?.length ?? 0) < total });
    }

    if (method === "POST" && path === "orders") {
      const p = z.object({ product_id: z.string().uuid(), quantity: z.number().int().min(1).max(1000).default(1) })
        .safeParse(await request.json().catch(() => null));
      if (!p.success) return err("INVALID_REQUEST", "Body harus berisi product_id (uuid) dan quantity (1-1000).", 400);
      const code = `API-${Date.now().toString(36).toUpperCase()}-${randomChars(5)}`;
      const { error } = await supabaseAdmin.rpc("balance_purchase", { _customer: me, _product: p.data.product_id, _order_code: code, _quantity: p.data.quantity });
      if (error) {
        const m = String(error.message);
        if (m.includes("INSUFFICIENT_BALANCE")) return json({ ok: false, error: "INSUFFICIENT_BALANCE", message: "Saldo tidak cukup. Silahkan top up saldo terlebih dahulu.", balance: await balanceOf(me) }, 402);
        if (m.includes("OUT_OF_STOCK")) return err("OUT_OF_STOCK", "Stok tidak cukup.", 409);
        if (m.includes("PRODUCT_NOT_FOUND")) return err("PRODUCT_NOT_FOUND", "Produk tidak tersedia.", 404);
        if (m.includes("NOT_RESELLER")) return err("RESELLER_EXPIRED", "Masa Reseller habis, silahkan join ulang.", 403);
        throw error;
      }
      return json({ ok: true, order: await orderDetail(code, me), balance: await balanceOf(me) }, 201);
    }

    if (method === "GET" && path.startsWith("orders/")) {
      const code = path.slice(7);
      if (!/^[A-Z0-9-]{5,60}$/i.test(code)) return err("INVALID_REQUEST", "Kode order tidak valid.", 400);
      const o = await orderDetail(code, me);
      return o ? json({ ok: true, order: o }) : err("ORDER_NOT_FOUND", "Order tidak ditemukan.", 404);
    }

    const extended = await handleResellerExtendedApi(path, request, me);
    if (extended) return extended;

    return err("NOT_FOUND", "Endpoint tidak dikenal.", 404);
  } catch (e) {
    console.error("[reseller-api]", path, e);
    return err("SERVER_ERROR", "Terjadi kesalahan. Coba lagi.", 500);
  }
}
