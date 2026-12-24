import { createFileRoute } from "@tanstack/react-router";
import { localCorsPreflight, withLocalCors } from "@/lib/cors.server";
import { z } from "zod";
import { buildJaspayAccountOptions, supportsOwnJaspayAccount } from "@/lib/jaspay-account-options";

const orderSchema = z.object({
  product: z.string().trim().min(1).max(60),
  qty: z.number().int().min(1).max(20),
  idempotencyKey: z.string().trim().min(4).max(100),
  paymentMethod: z.enum(["qris", "balance"]).default("balance"),
  variant: z.string().trim().max(40).optional(),
  mode: z.enum(["sendiri", "baru"]).optional(),
  duration: z.number().int().min(1).max(365).optional(),
  login: z.string().trim().max(40).optional(),
  password: z.string().trim().max(120).optional(),
  accounts: z.array(z.string().trim().min(3).max(200)).max(20).optional(),
  garansi: z.enum(["none", "backfree"]).optional(),
  expected_total: z.number().nonnegative().optional(),
});

import { isStaleProcessing } from "@/lib/ppob-rules";

const FAILED_STATUSES = new Set(["failed", "cancelled", "canceled", "refunded", "expired", "error"]);
const SUCCESS_STATUSES = new Set(["completed", "complete", "success", "succeeded", "done", "delivered", "sukses"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveUnitCost(
  product: { unit_price: number; options?: Record<string, unknown> },
  opts: { mode?: "sendiri" | "baru"; duration?: number; garansi?: "none" | "backfree" },
): number {
  let base = product.unit_price;
  const durOpt = product.options?.["duration"] as Record<string, unknown> | undefined;
  if (durOpt && typeof opts.duration === "number") {
    const perMode = durOpt["harga_per_mode"] as Record<string, Record<string, number>> | undefined;
    const modeKey = opts.mode ?? "sendiri";
    const modePrice = perMode?.[String(opts.duration)]?.[modeKey];
    if (typeof modePrice === "number" && modePrice > 0) {
      base = modePrice;
    } else {
      const harga = durOpt["harga"] as Record<string, number> | undefined;
      const durPrice = harga?.[String(opts.duration)];
      if (typeof durPrice === "number" && durPrice > 0) base = durPrice;
    }
  }
  const garOpt = product.options?.["garansi"] as Record<string, unknown> | undefined;
  if (garOpt && opts.garansi) {
    const garHarga = garOpt["harga_per_akun"] as Record<string, number> | undefined;
    const add = garHarga?.[opts.garansi];
    if (typeof add === "number" && add > 0) base += add;
  }
  return base;
}

export const Route = createFileRoute("/api/public/jaspay")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => localCorsPreflight(request),
      GET: async ({ request }) => withLocalCors(request, await (async () => {
        const url = new URL(request.url);
        const orderId = url.searchParams.get("orderId");
        const listOrders = url.searchParams.get("list");
        const { listJaspayProducts, getJaspayOrder, createJaspayOrder } = await import("@/lib/jaspay.server");
        try {
          if (listOrders === "1") {
            const { getCustomer } = await import("@/lib/customer-api.server");
            const me = await getCustomer(request);
            if (!me) return Response.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { data: rows } = await supabaseAdmin
              .from("jaspay_orders")
              .select("id, product_key, product_name, qty, total, status, payment_method, payment_status, provider_order_id, refunded_at, created_at")
              .eq("customer_id", me.id)
              .order("created_at", { ascending: false })
              .limit(20);
            const list = rows ?? [];
            for (const item of list) {
              const st = (item.status || "").toLowerCase();
              if (
                item.payment_status === "paid" &&
                !item.refunded_at &&
                !SUCCESS_STATUSES.has(st) &&
                !FAILED_STATUSES.has(st) &&
                isStaleProcessing(item.created_at)
              ) {
                let resolvedStatus = "failed";
                if (item.provider_order_id) {
                  try {
                    const live = await getJaspayOrder(item.provider_order_id);
                    const liveSt = typeof live["status"] === "string" ? live["status"].toLowerCase() : "";
                    if (SUCCESS_STATUSES.has(liveSt)) resolvedStatus = liveSt;
                  } catch {
                    // Provider unreachable after 20+ min stuck processing: auto-refund to wallet.
                  }
                }
                if (SUCCESS_STATUSES.has(resolvedStatus)) {
                  await supabaseAdmin
                    .from("jaspay_orders")
                    .update({ status: resolvedStatus, updated_at: new Date().toISOString() })
                    .eq("id", item.id);
                  item.status = resolvedStatus;
                } else {
                  const { data: refunded } = await supabaseAdmin.rpc("jaspay_refund_order", { _order_id: item.id });
                  if (refunded) {
                    item.status = "failed";
                    item.refunded_at = new Date().toISOString();
                  }
                }
              }
            }
            return Response.json({ orders: list });
          }
          if (orderId) {
            const { getCustomer } = await import("@/lib/customer-api.server");
            const me = await getCustomer(request);
            if (!me) return Response.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const clean = orderId.trim();
            const query = supabaseAdmin
              .from("jaspay_orders")
              .select("id, idempotency_key, product_key, qty, cost, total, provider_order_id, status, payment_method, payment_status, kasera_id, qr_image, expires_at, order_payload, refunded_at, created_at")
              .eq("customer_id", me.id);
            const { data: row } = await (UUID_RE.test(clean)
              ? query.eq("id", clean)
              : query.eq("provider_order_id", clean)
            ).maybeSingle();
            if (!row) {
              return Response.json({ error: "Pesanan Jaspay tidak ditemukan." }, { status: 404 });
            }
            if (row.payment_method === "qris" && row.payment_status === "pending" && row.kasera_id) {
              const { payStatus } = await import("@/lib/kasera.server");
              const { isPaidStatus, isExpiredStatus, isFailedStatus } = await import("@/lib/payinaja.server");
              const st = await payStatus(row.kasera_id);
              if (st && isPaidStatus(st.status)) {
                const { data: claimed } = await supabaseAdmin.rpc("jaspay_claim_qris_fulfill", { _order_id: row.id });
                if (claimed) {
                  const payload = (row.order_payload ?? {}) as Record<string, unknown>;
                  try {
                    const created = await createJaspayOrder({
                      product: row.product_key,
                      qty: row.qty,
                      idempotencyKey: row.idempotency_key,
                      ...(typeof payload["variant"] === "string" ? { variant: payload["variant"] } : {}),
                      ...(payload["mode"] === "sendiri" || payload["mode"] === "baru" ? { mode: payload["mode"] } : {}),
                      ...(typeof payload["duration"] === "number" ? { duration: payload["duration"] } : {}),
                      ...(typeof payload["login"] === "string" ? { login: payload["login"] } : {}),
                      ...(typeof payload["password"] === "string" ? { password: payload["password"] } : {}),
                      ...(Array.isArray(payload["accounts"]) ? { accounts: payload["accounts"] as string[] } : {}),
                      ...(payload["garansi"] === "none" || payload["garansi"] === "backfree" ? { garansi: payload["garansi"] } : {}),
                      expected_total: row.cost,
                    });
                    await supabaseAdmin
                      .from("jaspay_orders")
                      .update({ provider_order_id: created.id, status: created.status, updated_at: new Date().toISOString() })
                      .eq("id", row.id);
                    return Response.json({ id: row.id, status: created.status, payment_method: "qris", payment_status: "paid", total: row.total });
                  } catch (providerErr) {
                    const msg = providerErr instanceof Error ? providerErr.message : "Pesanan gagal diproses.";
                    console.error("[jaspay] QRIS fulfill failed:", row.id, msg);
                    await supabaseAdmin.rpc("jaspay_refund_order", { _order_id: row.id });
                    return Response.json({ id: row.id, status: "failed", payment_method: "qris", payment_status: "paid", total: row.total, refunded_to_wallet: true, error: msg });
                  }
                }
              } else if (st && (isExpiredStatus(st.status) || isFailedStatus(st.status))) {
                const nextPay = isExpiredStatus(st.status) ? "expired" : "failed";
                await supabaseAdmin
                  .from("jaspay_orders")
                  .update({ payment_status: nextPay, status: nextPay, updated_at: new Date().toISOString() })
                  .eq("id", row.id);
                return Response.json({ id: row.id, status: nextPay, payment_method: "qris", payment_status: nextPay, total: row.total });
              }
              return Response.json({
                id: row.id, status: "waiting_payment", payment_method: "qris", payment_status: "pending",
                qr: row.qr_image, expires_at: row.expires_at, total: row.total,
              });
            }
            if (!row.provider_order_id) {
              let refundedToWallet = Boolean(row.refunded_at);
              let finalStatus = row.status;
              if (
                row.payment_status === "paid" &&
                !row.refunded_at &&
                !SUCCESS_STATUSES.has((row.status || "").toLowerCase()) &&
                isStaleProcessing(row.created_at)
              ) {
                const { data: refunded } = await supabaseAdmin.rpc("jaspay_refund_order", { _order_id: row.id });
                if (refunded) {
                  refundedToWallet = true;
                  finalStatus = "failed";
                }
              }
              return Response.json({
                id: row.id, status: finalStatus, payment_method: row.payment_method,
                payment_status: row.payment_status, total: row.total, refunded_to_wallet: refundedToWallet,
              });
            }
            const live = await getJaspayOrder(row.provider_order_id);
            const liveStatus = typeof live["status"] === "string" ? live["status"].toLowerCase() : row.status;
            let refundedToWallet = Boolean(row.refunded_at);
            let finalStatus = liveStatus;
            const stale =
              row.payment_status === "paid" &&
              !row.refunded_at &&
              !SUCCESS_STATUSES.has(liveStatus) &&
              isStaleProcessing(row.created_at);
            if ((FAILED_STATUSES.has(liveStatus) || stale) && !row.refunded_at) {
              const { data: refunded } = await supabaseAdmin.rpc("jaspay_refund_order", { _order_id: row.id });
              if (refunded) {
                refundedToWallet = true;
                finalStatus = "failed";
              }
            } else if (liveStatus !== row.status) {
              await supabaseAdmin
                .from("jaspay_orders")
                .update({ status: liveStatus, updated_at: new Date().toISOString() })
                .eq("id", row.id);
            }
            return Response.json({ ...live, id: row.id, status: finalStatus, payment_method: row.payment_method, payment_status: row.payment_status, total: row.total, refunded_to_wallet: refundedToWallet });
          }
          const data = await listJaspayProducts();
          return Response.json(data);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Gagal memuat layanan Jaspay.";
          const status = msg.includes("Maintance") ? 503 : 400;
          return Response.json({ error: msg }, { status });
        }
      })()),
      POST: async ({ request }) => withLocalCors(request, await (async () => {
        const { getCustomer } = await import("@/lib/customer-api.server");
        const me = await getCustomer(request);
        if (!me) return Response.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
        const raw = await request.json().catch(() => null);
        const parsed = orderSchema.safeParse(raw);
        if (!parsed.success) {
          return Response.json({ error: "Data pesanan Jaspay tidak valid." }, { status: 400 });
        }
        const { listRawJaspayProducts, applyJaspayMarkup, createJaspayOrder } = await import("@/lib/jaspay.server");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        try {
          const catalog = await listRawJaspayProducts();
          const product = catalog.find((p) => p.key === parsed.data.product);
          if (!product) {
            return Response.json({ error: "Produk Jaspay tidak ditemukan." }, { status: 404 });
          }
          if (parsed.data.qty > (product.qty_max || 20)) {
            return Response.json({ error: `Maksimal pembelian ${product.qty_max} akun.` }, { status: 400 });
          }
          const supportsMode = supportsOwnJaspayAccount(product.options);
          if (!supportsMode && (parsed.data.mode === "sendiri" || parsed.data.accounts?.length)) {
            return Response.json({ error: "Produk ini hanya mendukung Akun Baru." }, { status: 400 });
          }
          if (parsed.data.mode === "sendiri" && parsed.data.accounts?.length !== parsed.data.qty) {
            return Response.json({ error: "Jumlah email dan password harus sesuai jumlah akun." }, { status: 400 });
          }
          const accountOptions = buildJaspayAccountOptions({
            supportsMode,
            mode: parsed.data.mode ?? null,
            accounts: (parsed.data.accounts ?? []).map((account) => {
              const colon = account.indexOf(":");
              return { email: colon < 0 ? "" : account.slice(0, colon), password: colon < 0 ? "" : account.slice(colon + 1) };
            }),
            password: parsed.data.password ?? "",
            hasPassword: Boolean(product.options?.["password"]),
          });
          const defaultGaransi = product.options?.["garansi"] ? (parsed.data.garansi ?? "none") : undefined;
          const unitCost = resolveUnitCost(product, {
            ...(parsed.data.mode ? { mode: parsed.data.mode } : {}),
            ...(typeof parsed.data.duration === "number" ? { duration: parsed.data.duration } : {}),
            ...(defaultGaransi ? { garansi: defaultGaransi } : {}),
          });
          const totalCost = Math.round(unitCost) * parsed.data.qty;
          const totalSell = applyJaspayMarkup(unitCost) * parsed.data.qty;
          if (parsed.data.paymentMethod === "qris") {
            if (totalSell < 1000) {
              return Response.json({ error: "Minimal pembayaran QRIS Rp1.000. Gunakan Saldo Xensyisme atau tambah jumlah." }, { status: 400 });
            }
            const { payCreate } = await import("@/lib/kasera.server");
            const orderCode = `JSP-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
            const pay = await payCreate(orderCode, totalSell, "Customer");
            const payload: Record<string, string | number | string[]> = {};
            if (parsed.data.variant) payload["variant"] = parsed.data.variant;
            if (accountOptions.mode) payload["mode"] = accountOptions.mode;
            if (typeof parsed.data.duration === "number") payload["duration"] = parsed.data.duration;
            if (parsed.data.login) payload["login"] = parsed.data.login;
            if (accountOptions.password) payload["password"] = accountOptions.password;
            if (accountOptions.accounts?.length) payload["accounts"] = accountOptions.accounts;
            if (defaultGaransi) payload["garansi"] = defaultGaransi;
            const { data: createdRow, error: insErr } = await supabaseAdmin
              .from("jaspay_orders")
              .insert({
                customer_id: me.id,
                idempotency_key: parsed.data.idempotencyKey,
                product_key: product.key,
                product_name: product.name,
                qty: parsed.data.qty,
                cost: totalCost,
                total: totalSell,
                status: "waiting_payment",
                payment_method: "qris",
                payment_status: "pending",
                order_code: orderCode,
                kasera_id: pay.provider_id ?? null,
                qr_image: pay.qris_image ?? null,
                expires_at: pay.expires_at ?? null,
                order_payload: payload,
              })
              .select("id")
              .single();
            if (insErr || !createdRow) {
              return Response.json({ error: "Gagal menyimpan pesanan QRIS Jaspay." }, { status: 500 });
            }
            return Response.json({
              id: createdRow.id,
              status: "waiting_payment",
              payment_method: "qris",
              payment_status: "pending",
              qr: pay.qris_image ?? null,
              expires_at: pay.expires_at ?? null,
              total: totalSell,
            });
          }
          const { data: localId, error: payErr } = await supabaseAdmin.rpc("jaspay_balance_create", {
            _customer: me.id,
            _idempotency: parsed.data.idempotencyKey,
            _product: product.key,
            _name: product.name,
            _qty: parsed.data.qty,
            _cost: totalCost,
            _total: totalSell,
          });
          if (payErr || !localId) {
            const msg = payErr?.message ?? "";
            if (msg.includes("INSUFFICIENT_BALANCE")) {
              return Response.json({ error: `Saldo Xensyisme tidak cukup. Total Rp${totalSell.toLocaleString("id-ID")}.` }, { status: 402 });
            }
            return Response.json({ error: "Gagal memproses pembayaran Saldo Xensyisme." }, { status: 400 });
          }
          try {
            const created = await createJaspayOrder({
              product: product.key,
              qty: parsed.data.qty,
              idempotencyKey: parsed.data.idempotencyKey,
              ...(parsed.data.variant ? { variant: parsed.data.variant } : {}),
              ...accountOptions,
              ...(typeof parsed.data.duration === "number" ? { duration: parsed.data.duration } : {}),
              ...(parsed.data.login ? { login: parsed.data.login } : {}),
              ...(defaultGaransi ? { garansi: defaultGaransi } : {}),
              expected_total: totalCost,
            });
            await supabaseAdmin
              .from("jaspay_orders")
              .update({ provider_order_id: created.id, status: created.status, updated_at: new Date().toISOString() })
              .eq("id", localId);
            return Response.json({ id: localId, status: created.status, payment_method: "balance", payment_status: "paid", total: totalSell });
          } catch (providerErr) {
            await supabaseAdmin.rpc("jaspay_refund_order", { _order_id: localId });
            const msg = providerErr instanceof Error ? providerErr.message : "Pesanan gagal diproses.";
            return Response.json({ error: `${msg} Saldo Xensyisme telah dikembalikan.` }, { status: 502 });
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Gagal memproses pesanan Jaspay.";
          const status = msg.includes("Maintance") ? 503 : 400;
          return Response.json({ error: msg }, { status });
        }
      })()),
    },
  },
});